// Pocket TTS voice registry. All voices are English unless noted.
// Full list: https://huggingface.co/kyutai/pocket-tts — each has a license page.
export const VOICES = [
  'alba', 'anna', 'azelma', 'bill_boerst', 'caro_davy', 'charles',
  'cosette', 'eponine', 'eve', 'fantine', 'george', 'jane', 'jean',
  'javert', 'marius', 'mary', 'michael', 'paul', 'peter_yearsley',
  'stuart_bell', 'vera',
];

export const DEFAULT_VOICE = 'george';

// Male/female voice pairs for dual-narrator alternation — mirrors Kokoro's VOICE_PAIRS pattern.
// First pair is the default; capsuleId hash selects which pair is used so the same capsule
// always gets the same narrator voices.
export const VOICE_PAIRS = [
  ['george', 'alba'],    // warm British male + clear female
  ['paul', 'mary'],      // authoritative male + natural female
  ['charles', 'anna'],   // classic male + crisp female
  ['michael', 'vera'],   // calm male + expressive female
];

export function pickVoicePair(capsuleId) {
  const n = Number(capsuleId) || 0;
  return VOICE_PAIRS[Math.abs(n) % VOICE_PAIRS.length];
}
