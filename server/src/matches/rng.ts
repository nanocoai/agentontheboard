// Seeded randomness for the match engines and the bots: the same seed gives the same numbers on every machine
// (32-bit integer math only: sfc32, seeded through a string hash).

/** A 32-bit hash of a string (FNV-1a, then a final mix). */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

export class Rng {
  private a: number; private b: number; private c: number; private d: number;
  constructor(seed: number) {
    this.a = 0x9e3779b9; this.b = 0x243f6a88; this.c = 0xb7e15162; this.d = seed >>> 0;
    for (let i = 0; i < 15; i++) this.next();
  }
  /** A number in [0, 1). */
  next(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }
  /** A number in [lo, hi). */
  range(lo: number, hi: number): number { return lo + (hi - lo) * this.next(); }
  /** An integer in [lo, hi]. */
  int(lo: number, hi: number): number { return lo + Math.floor(this.next() * (hi - lo + 1)); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)]; }
  /** One item, each as likely as its weight (weights at or below 0 never). */
  weighted<T>(list: readonly T[], weight: (x: T) => number): T {
    const w = list.map((x) => Math.max(0, weight(x) || 0));
    const sum = w.reduce((a, b) => a + b, 0);
    if (!(sum > 0)) return list[0];
    let r = this.next() * sum;
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r < 0) return list[i]; }
    return list[list.length - 1];
  }
  /** A rough bell curve around mean (the sum of three uniforms). */
  bell(mean: number, spread: number): number { return mean + spread * (this.next() + this.next() + this.next() - 1.5) / 0.5; }
}
