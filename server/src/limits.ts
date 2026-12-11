// Rate limits.
//   WindowLimiter - HTTP: hits per key (a person, an address, a webhook source) in fixed one-minute windows. Idle keys
//                   are forgotten once a window, and the number of keys has a cap (the least recently used key goes
//                   first), so a stream of new addresses cannot grow the server's memory without end.
//   TokenBucket   - the live socket's relays (watch, match): a burst, then a steady rate.

export class WindowLimiter {
  private buckets = new Map<string, { n: number; at: number }>();
  private prunedAt = 0;
  readonly windowMs: number;
  readonly maxKeys: number;
  constructor(windowMs = 60_000, maxKeys = 10_000) { this.windowMs = windowMs; this.maxKeys = maxKeys; }

  /** Counts one hit for the key. True when the key is over `max` hits in its current window. */
  limited(key: string, max: number, now = Date.now()): boolean {
    if (now - this.prunedAt >= this.windowMs) this.prune(now);
    const old = this.buckets.get(key);
    // delete and set again: the map keeps its keys in order of last use
    this.buckets.delete(key);
    const b = old && now - old.at < this.windowMs ? old : { n: 0, at: now };
    b.n++;
    this.buckets.set(key, b);
    if (this.buckets.size > this.maxKeys) this.buckets.delete(this.buckets.keys().next().value as string);
    return b.n > max;
  }

  /** True when the key already has `max` hits in its current window (counts nothing). */
  over(key: string, max: number, now = Date.now()): boolean {
    const b = this.buckets.get(key);
    return !!b && now - b.at < this.windowMs && b.n >= max;
  }

  /** Forgets the keys whose window has ended. */
  prune(now = Date.now()): void {
    this.prunedAt = now;
    for (const [k, b] of this.buckets) if (now - b.at >= this.windowMs) this.buckets.delete(k);
  }

  get size(): number { return this.buckets.size; }
}

/** A token bucket: up to `burst` tokens, refilled at `perSecond`. Each message spends one. */
export class TokenBucket {
  private tokens: number;
  private at: number;
  readonly burst: number;
  readonly perSecond: number;
  constructor(limit: { burst: number; perSecond: number }, now: number) {
    this.burst = limit.burst; this.perSecond = limit.perSecond; this.tokens = limit.burst; this.at = now;
  }
  private refill(now: number): void {
    if (now > this.at) { this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.perSecond); this.at = now; }
  }
  /** Spends a token. False when there is none (the message is over the limit). */
  take(now: number): boolean {
    this.refill(now);
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
  /** True when the bucket is full again (it can be forgotten: a new one would be the same). */
  full(now: number): boolean { this.refill(now); return this.tokens >= this.burst; }
}
