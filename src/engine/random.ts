export type Random = () => number;

export const isSeed = (seed: number): boolean => Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED;

const MAX_SEED = 0xffffffff;

/**
 * Seeded random numbers in [0, 1). Each named stream is separate, so using one never changes another.
 * Seeds are 32-bit: within a stream, every one of them starts the generator differently. Larger ones could repeat a game.
 */
export function seededRandom(seed: number, stream: string): Random {
  if (!isSeed(seed)) throw new RangeError(`seed must be a whole number from 0 to ${MAX_SEED}: ${seed}`);
  // FNV-1a folds the seed and stream name into a starting state, then the sfc32 generator runs from there.
  let hash = 0x811c9dc5;
  for (const char of `${stream}:${seed}`) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
  let a = hash | 0;
  let b = Math.imul(hash, 0x9e3779b1) | 0;
  let c = Math.imul(hash ^ seed, 0x85ebca6b) | 0;
  let counter = 1;
  const next = () => {
    const t = (((a + b) | 0) + counter) | 0;
    counter = (counter + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  return next;
}

/** Fisher-Yates shuffle of a copy. */
export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
