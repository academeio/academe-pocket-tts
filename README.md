# @academe/pocket-tts

Wrapper for [Kyutai Pocket TTS](https://github.com/kyutai-labs/pocket-tts) — 100M param CPU-based TTS with strong English prosody.

## Why

- Better prosody than Kokoro 82M for medical education narration
- Runs fully on CPU (no GPU needed), ~6× real-time on M-series
- 20+ built-in voices + voice cloning from any audio file
- Voice cloning potential: faculty can narrate their own lectures

## Installation

Requires `uv` on PATH and Python ≥ 3.10.

```bash
# In the consuming project
npm install file:../../academe-tools/pocket-tts
```

The Python side is installed automatically on first run via `uv run pocket-tts serve`.

## Usage

```javascript
import { synthesize, VOICE_PAIRS } from '@academe/pocket-tts';

const { buffer, duration, sampleRate } = await synthesize({
  text: 'The brachial plexus originates from C5 through T1.',
  voice: 'george',       // built-in name, or path to .wav/.safetensors for cloning
  log: console,
});
// buffer: WAV Buffer — write to file or upload
// duration: seconds (float)
// sampleRate: Hz (typically 24000)
```

### Dual-narrator usage

```javascript
import { synthesize, pickVoicePair } from '@academe/pocket-tts';

const pair = pickVoicePair(capsuleId); // deterministic per capsule
for (const [i, scene] of scenes.entries()) {
  const voice = pair[i % pair.length]; // alternates narrator
  const { buffer } = await synthesize({ text: scene.narration, voice });
}
```

## Available Voices

`alba`, `anna`, `azelma`, `bill_boerst`, `caro_davy`, `charles`, `cosette`, `eponine`, `eve`, `fantine`, `george`, `jane`, `jean`, `javert`, `marius`, `mary`, `michael`, `paul`, `peter_yearsley`, `stuart_bell`, `vera`

Default pairs: george/alba, paul/mary, charles/anna, michael/vera

## Voice Cloning

```javascript
await synthesize({
  text: '...',
  voice: './faculty-recording.wav', // any audio file
});
```

## Environment Variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `POCKET_TTS_UV` | `uvx` | Path to uvx executable (override if uvx is not on PATH) |

## Architecture

Uses `pocket-tts serve` mode — the model is loaded once into a warm server process on the first `synthesize()` call, then all subsequent calls POST to `http://localhost:8020/tts`. The server is automatically stopped when the Node process exits.

Implements the Academe TTS contract: `synthesize() → { buffer: Buffer, duration: number, sampleRate: number }`.
