// Pocket TTS HTTP client. Calls POST /tts on the warm server, buffers the
// streamed WAV, then normalises loudness to -16 LUFS via ffmpeg so all
// voices are perceptually equal in volume.
import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ensureServer, getServerUrl } from './server.mjs';
import { DEFAULT_VOICE } from './voices.mjs';
import { parseWavDuration } from './wav-duration.mjs';

const execFileAsync = promisify(execFile);
const DEFAULT_TIMEOUT_MS = 120_000;
const TARGET_LUFS = -16;

async function normaliseLoudness(inputBuffer) {
  const dir = await mkdtemp(join(tmpdir(), 'pocket-tts-'));
  const inPath = join(dir, 'in.wav');
  const outPath = join(dir, 'out.wav');
  try {
    await writeFile(inPath, inputBuffer);
    // Two-pass EBU R128 loudness normalisation to TARGET_LUFS.
    await execFileAsync('ffmpeg', [
      '-y', '-i', inPath,
      '-af', `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11`,
      '-ar', '24000', '-ac', '1',
      outPath,
    ]);
    return await readFile(outPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function synthesize({
  text,
  voice = DEFAULT_VOICE,
  timeout = DEFAULT_TIMEOUT_MS,
  port,
  normalize = true,
  log,
} = {}) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new Error('pocket-tts: text is required');
  }

  // Each voice gets its own server instance (started with --voice <name>).
  // voice_url is only sent for explicit http/hf:// URLs (voice cloning).
  await ensureServer({ voice, port, log });

  const baseUrl = getServerUrl(voice, port);
  const form = new FormData();
  form.append('text', text);
  if (voice && (voice.startsWith('http') || voice.startsWith('hf://'))) {
    form.append('voice_url', voice);
  }

  log?.info?.({ voice, chars: text.length }, 'pocket-tts: synthesizing');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  let response;
  try {
    response = await fetch(`${baseUrl}/tts`, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`pocket-tts: HTTP ${response.status} from /tts: ${body.slice(0, 400)}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  let buffer = Buffer.from(arrayBuffer);

  if (normalize) {
    buffer = await normaliseLoudness(buffer);
  }

  const { durationSeconds, sampleRate } = parseWavDuration(buffer);
  log?.info?.({ duration: durationSeconds.toFixed(2), sampleRate }, 'pocket-tts: done');

  return { buffer, duration: durationSeconds, sampleRate };
}
