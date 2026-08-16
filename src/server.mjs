// Pocket TTS server lifecycle manager. Spawns one `pocket-tts serve` process
// per voice so dual-narrator builds keep both models warm across all scenes.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { DEFAULT_VOICE } from './voices.mjs';

export const DEFAULT_PORT = 8020;
const POLL_INTERVAL_MS = 500;
const STARTUP_TIMEOUT_MS = 180_000; // model download on first run can take 60–90s

// voice → { proc, port, startPromise }
const _instances = new Map();
// Skip ahead by 10 each voice to avoid uvicorn multi-worker port collisions.
let _nextPort = DEFAULT_PORT;
let _cleanupRegistered = false;

function findFreePort(startAt = DEFAULT_PORT) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', () => {
      resolve(findFreePort(startAt + 1));
    });
    server.listen(startAt, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function pollHealth(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://localhost:${port}/health`);
      if (res.ok) return true;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }
  return false;
}

export async function startServer({ voice = DEFAULT_VOICE, port, log } = {}) {
  const inst = _instances.get(voice);

  // Reuse if already healthy.
  if (inst) {
    try {
      const res = await fetch(`http://localhost:${inst.port}/health`);
      if (res.ok) {
        log?.info?.({ voice, port: inst.port }, 'pocket-tts server: already healthy, reusing');
        return inst.port;
      }
    } catch {}
    // unhealthy — kill and restart
    inst.proc?.kill('SIGTERM');
    _instances.delete(voice);
  }

  // Find a free port starting at _nextPort, then jump ahead by 10 to leave
  // room for uvicorn's internal worker process ports.
  const assignedPort = port ?? await findFreePort(_nextPort);
  if (!port) _nextPort = assignedPort + 10;
  const uvx = process.env.POCKET_TTS_UV ?? 'uvx';

  log?.info?.({ voice, port: assignedPort, uvx }, 'pocket-tts server: starting');

  const proc = spawn(
    uvx,
    ['pocket-tts', 'serve', '--host', 'localhost', '--port', String(assignedPort), '--voice', voice],
    { stdio: ['ignore', 'pipe', 'pipe'], detached: false },
  );

  const entry = { proc, port: assignedPort };
  _instances.set(voice, entry);

  proc.stderr?.on('data', (d) => {
    const line = d.toString().trim();
    if (line) log?.info?.({ voice, line }, 'pocket-tts server stderr');
  });

  proc.on('error', (err) => {
    log?.error?.({ voice, err }, 'pocket-tts server: process error');
    _instances.delete(voice);
  });

  proc.on('exit', (code, signal) => {
    if (code !== 0 && signal !== 'SIGTERM') {
      log?.warn?.({ voice, code, signal }, 'pocket-tts server: exited unexpectedly');
    }
    _instances.delete(voice);
  });

  const ready = await pollHealth(assignedPort, STARTUP_TIMEOUT_MS);
  if (!ready) {
    proc.kill('SIGTERM');
    _instances.delete(voice);
    throw new Error(
      `pocket-tts server: voice "${voice}" failed to become healthy on port ${assignedPort} within ${STARTUP_TIMEOUT_MS}ms`,
    );
  }

  log?.info?.({ voice, port: assignedPort }, 'pocket-tts server: ready');
  registerCleanup();
  return assignedPort;
}

function registerCleanup() {
  if (_cleanupRegistered) return;
  _cleanupRegistered = true;
  const cleanup = () => stopAll();
  process.on('exit', cleanup);
  process.on('SIGINT', () => { cleanup(); process.exit(130); });
  process.on('SIGTERM', () => { cleanup(); process.exit(143); });
}

export function stopServer(voice = DEFAULT_VOICE) {
  const inst = _instances.get(voice);
  if (inst) {
    inst.proc.kill('SIGTERM');
    _instances.delete(voice);
  }
}

export function stopAll() {
  for (const [, inst] of _instances) {
    inst.proc.kill('SIGTERM');
  }
  _instances.clear();
}

export function isRunning(voice = DEFAULT_VOICE) {
  return _instances.has(voice);
}

export function getServerUrl(voice = DEFAULT_VOICE, portOverride) {
  const port = portOverride ?? _instances.get(voice)?.port ?? DEFAULT_PORT;
  return `http://localhost:${port}`;
}

// Per-voice promise dedup — multiple concurrent calls for same voice coalesce.
const _ensurePromises = new Map();

export function ensureServer({ voice = DEFAULT_VOICE, port, log } = {}) {
  if (_ensurePromises.has(voice)) return _ensurePromises.get(voice);

  const p = startServer({ voice, port, log }).then((assignedPort) => {
    // keep promise cached (server stays up); only clear on failure
    return assignedPort;
  }).catch((err) => {
    _ensurePromises.delete(voice);
    throw err;
  });

  _ensurePromises.set(voice, p);
  return p;
}
