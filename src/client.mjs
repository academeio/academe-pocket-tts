// Pocket TTS HTTP client. Calls POST /tts on the warm server, buffers the
// streamed WAV, parses the header for duration/sampleRate.
import { ensureServer, getServerUrl } from './server.mjs';
import { parseWavDuration } from './wav-duration.mjs';

const DEFAULT_TIMEOUT_MS = 120_000;

/**
 * Synthesize text to WAV using the Pocket TTS local server.
 * Auto-starts the server on the first call.
 *
 * @param {object} opts
 * @param {string} opts.text - narration text
 * @param {string} [opts.voice='george'] - built-in voice name or path to .wav/.safetensors
 * @param {number} [opts.timeout=120000] - per-request timeout ms
 * @param {number} [opts.port] - override server port (default: 8020)
 * @param {{info?:Function,warn?:Function,error?:Function}} [opts.log]
 * @returns {Promise<{ buffer: Buffer, duration: number, sampleRate: number }>}
 */
export async function synthesize({
  text,
  voice = 'george',
  timeout = DEFAULT_TIMEOUT_MS,
  port,
  log,
} = {}) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new Error('pocket-tts: text is required');
  }

  await ensureServer({ port, log });

  const baseUrl = getServerUrl(port);
  const form = new FormData();
  form.append('text', text);
  // /tts accepts `voice_url` for built-in names and huggingface paths
  form.append('voice_url', voice);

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
  const buffer = Buffer.from(arrayBuffer);

  const { durationSeconds, sampleRate } = parseWavDuration(buffer);
  log?.info?.({ duration: durationSeconds.toFixed(2), sampleRate }, 'pocket-tts: done');

  return { buffer, duration: durationSeconds, sampleRate };
}
