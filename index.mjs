// @academe/pocket-tts — Kyutai Pocket TTS wrapper
// Implements the Academe TTS contract: synthesize() → { buffer, duration, sampleRate }
export { synthesize } from './src/client.mjs';
export { startServer, stopServer, stopAll, ensureServer, isRunning, DEFAULT_PORT } from './src/server.mjs';
export { VOICES, CATALOG_VOICES, VOICE_PAIRS, DEFAULT_VOICE, pickVoicePair } from './src/voices.mjs';
