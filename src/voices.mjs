// Pocket TTS voice registry. All voices are English unless noted.
// Full list: https://huggingface.co/kyutai/pocket-tts — each has a license page.

// All voices in the full model (requires HuggingFace auth + accepted terms).
export const VOICES = [
  'alba', 'anna', 'azelma', 'bill_boerst', 'caro_davy', 'charles',
  'cosette', 'eponine', 'eve', 'fantine', 'george', 'jane', 'jean',
  'javert', 'marius', 'mary', 'michael', 'paul', 'peter_yearsley',
  'stuart_bell', 'vera',
];

// Voices available without HuggingFace auth (freely downloadable model).
export const CATALOG_VOICES = new Set([
  'alba', 'marius', 'javert', 'jean', 'fantine', 'cosette', 'eponine', 'azelma',
]);

// Curated voices — good prosody for medical education narration.
// User-vetted 19-04-2026: alba, bill_boerst, caro_davy, peter_yearsley, azelma, eponine.
// bill_boerst, caro_davy, peter_yearsley require HF auth (voice cloning model).
// Catalog-only fallbacks (no HF auth): marius, javert (jean excluded — poor prosody).
export const PREFERRED_FEMALE_VOICES = ['alba', 'azelma', 'eponine', 'caro_davy'];
export const PREFERRED_MALE_VOICES   = ['bill_boerst', 'peter_yearsley', 'marius', 'javert'];

export const DEFAULT_VOICE = 'alba';

// Dual-narrator pairs. First entry is the default pair.
// Pairs requiring HF auth are listed first (better prosody); catalog-only pairs follow.
export const VOICE_PAIRS = [
  ['bill_boerst', 'alba'],       // best male + best female (HF auth needed for bill_boerst)
  ['peter_yearsley', 'azelma'],  // alt male + alt female  (HF auth needed for peter_yearsley)
  ['marius', 'eponine'],         // catalog-only pair (no HF auth needed)
  ['javert', 'caro_davy'],       // catalog male + HF female
];

export function pickVoicePair(capsuleId) {
  const n = Number(capsuleId) || 0;
  return VOICE_PAIRS[Math.abs(n) % VOICE_PAIRS.length];
}
