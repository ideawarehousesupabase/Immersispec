// Small, synchronous, non-cryptographic hash (cyrb53). Used for simulated parameter hashes and the
// prototype receipt fingerprint. It is NOT a cryptographic signature and provides no tamper-proofing.

export function cyrb53(input: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

export function shortHash(input: string, length = 12): string {
  return cyrb53(input).toString(16).padStart(14, '0').slice(0, length);
}

/** 64-character hex digest made of four seeded cyrb53 rounds (prototype only). */
export function digest64(input: string): string {
  return [0, 1, 2, 3, 4]
    .map((seed) => cyrb53(input, seed).toString(16).padStart(14, '0'))
    .join('')
    .slice(0, 64);
}
