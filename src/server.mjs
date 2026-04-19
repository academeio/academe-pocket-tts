// Pocket TTS server lifecycle manager. Spawns `pocket-tts serve` once per
// process so the 100M model stays warm across all scene synthesis calls.
import { spawn } from 'node:child_process';

export const DEFAULT_PORT = 8020;
const POLL_INTERVAL_MS = 500;
const STARTUP_TIMEOUT_MS = 90_000; // model download on first run can be slow

let _proc = null;
let _port = DEFAULT_PORT;
let _startPromise = null;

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

export async function startServer({ port = DEFAULT_PORT, log } = {}) {
  // If already running on this port, do nothing.
  if (_proc) {
    try {
      const res = await fetch(`http://localhost:${port}/health`);
      if (res.ok) {
        log?.info?.({ port }, 'pocket-tts server: already healthy, reusing');
        return;
      }
    } catch {}
    // process exists but server is unhealthy — fall through to restart
    _proc.kill('SIGTERM');
    _proc = null;
    _startPromise = null;
  }

  _port = port;
  const uv = process.env.POCKET_TTS_UV ?? 'uv';

  log?.info?.({ port, uv }, 'pocket-tts server: starting');

  _proc = spawn(uv, ['run', 'pocket-tts', 'serve', '--host', 'localhost', '--port', String(port)], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false,
  });

  _proc.stderr?.on('data', (d) => {
    const line = d.toString().trim();
    if (line) log?.debug?.({ line }, 'pocket-tts server stderr');
  });

  _proc.on('error', (err) => {
    log?.error?.({ err }, 'pocket-tts server: process error');
    _proc = null;
    _startPromise = null;
  });

  _proc.on('exit', (code, signal) => {
    if (code !== 0 && signal !== 'SIGTERM') {
      log?.warn?.({ code, signal }, 'pocket-tts server: exited unexpectedly');
    }
    _proc = null;
    _startPromise = null;
  });

  const ready = await pollHealth(port, STARTUP_TIMEOUT_MS);
  if (!ready) {
    _proc?.kill('SIGTERM');
    _proc = null;
    throw new Error(`pocket-tts server: failed to become healthy on port ${port} within ${STARTUP_TIMEOUT_MS}ms`);
  }

  log?.info?.({ port }, 'pocket-tts server: ready');

  // Register cleanup on process exit once.
  if (!_cleanupRegistered) {
    _cleanupRegistered = true;
    process.on('exit', stopServer);
    process.on('SIGINT', () => { stopServer(); process.exit(130); });
    process.on('SIGTERM', () => { stopServer(); process.exit(143); });
  }
}

let _cleanupRegistered = false;

export function stopServer() {
  if (_proc) {
    _proc.kill('SIGTERM');
    _proc = null;
    _startPromise = null;
  }
}

export function isRunning() {
  return _proc != null;
}

export function getServerUrl(portOverride) {
  return `http://localhost:${portOverride ?? _port}`;
}

// Lazy-start: ensures server is up before first synthesis call.
// Subsequent calls are a no-op while the server is healthy.
let _ensurePromise = null;
export function ensureServer(opts) {
  if (!_ensurePromise) {
    _ensurePromise = startServer(opts).catch((err) => {
      _ensurePromise = null;
      throw err;
    });
  }
  return _ensurePromise;
}
