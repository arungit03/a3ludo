export function validateDiceValue(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 6;
}

export type RngSource = () => number;

/** Deterministic Mulberry32 PRNG useful for tests and match replay simulations. */
export function createSeededRng(seed: number): RngSource {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Unbiased 1..6 dice roll.
 * Defaults to Web Crypto CSPRNG via rejection sampling when no custom RNG is passed.
 */
export function rollSecureDice(rng?: RngSource): number {
  if (rng) {
    const value = Math.floor(rng() * 6) + 1;
    return Math.max(1, Math.min(6, value));
  }

  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    const maxUnbiased = Math.floor(0x100000000 / 6) * 6;
    while (true) {
      globalThis.crypto.getRandomValues(buf);
      const sample = buf[0] ?? 0;
      if (sample < maxUnbiased) {
        return (sample % 6) + 1;
      }
    }
  }

  return Math.floor(Math.random() * 6) + 1;
}
