// Rate limits.
//   WindowLimiter - HTTP: hits per key (a person, an address, a webhook source) in fixed one-minute windows. Idle keys
//                   are forgotten once a window, and the number of keys has a cap (the least recently used key goes
//                   first), so a stream of new addresses cannot grow the server's memory without end.
//   OpenLimiter   - HTTP: how many are open at once per key (a body that still comes in, a file that still goes out).
//                   Each holds memory until it ends, and one that never ends is no hit of the window after it.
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

/** What a place counts for: each key, and how many of it may be open at once. */
export type PlaceKeys = ReadonlyArray<readonly [key: string, most: number]>;
/** Gives a place back; a second time does nothing. */
export type Place = () => void;
interface Open { keys: PlaceKeys; at: number; stop?: () => void }
interface Waits { who: string; ask(now: number): void }

export class OpenLimiter {
  private open = new Map<string, Set<Open>>(); // by key, the one that is open longest first
  private line = new Set<Waits>(); // who waits for a place, in the order they came
  private again: ReturnType<typeof setTimeout> | undefined; // when the next one that is open becomes late, if somebody waits
  private lateMs: number;
  private perPlace: number;
  private now: () => number;
  /** `lateMs`: from when on a place may be taken back (take: `stop`). `line`: how many may wait for each place. */
  constructor(o: { lateMs?: number; line?: number; now?: () => number } = {}) { this.lateMs = o.lateMs ?? 1_000; this.perPlace = o.line ?? 20; this.now = o.now ?? Date.now; }

  /** How many are open for the key. */
  count(key: string): number { return this.open.get(key)?.size ?? 0; }

  /** A place for all the keys, or null when one of them has none left. A place with a `stop` can be taken back: when
   *  none is left, the one that has been open longest ends for the newcomer, if it is late (lateMs). So nobody keeps the
   *  others out with a few slow ones that never end: an honest one is done long before. */
  take(keys: PlaceKeys, stop?: () => void, now = this.now()): Place | null {
    const one = this.enter(keys, stop, now);
    return one && (() => { if (this.leave(one)) this.serve(); });
  }

  /** The same, but when there is none left it waits for one, at most `ms`: many small ones that come at the same moment all
   *  get their turn. The first key is who asks: of those who wait, the one with the fewest open goes first, then the one
   *  who came first. So whoever sends many waits behind who sends one. Null: none came in time, or the line is full. */
  wait(keys: PlaceKeys, ms: number, stop?: () => void): Promise<Place | null> {
    const now = this.take(keys, stop);
    const spot = now ? null : this.enter(keys.map(([key, most]) => [`${key} (line)`, most * this.perPlace] as const));
    if (!spot) return Promise.resolve(now);
    return new Promise((resolve) => {
      const done = (p: Place | null): void => { clearTimeout(timer); this.line.delete(me); this.leave(spot); resolve(p); };
      const me: Waits = { who: keys[0][0], ask: (at) => { const p = this.take(keys, stop, at); if (p) done(p); } };
      const timer = setTimeout(() => done(this.take(keys, stop)), ms);
      (timer as { unref?: () => void }).unref?.();
      this.line.add(me);
      this.serve();
    });
  }

  /** Who waits gets a place if there is one; and again when the next one that is open becomes late. */
  private serve(): void {
    const now = this.now(), has = new Map<string, number>(); // open, and in line before this one
    const line = [...this.line].map((w) => { const n = has.get(w.who) ?? this.count(w.who); has.set(w.who, n + 1); return { w, n }; });
    for (const { w } of line.sort((a, b) => a.n - b.n)) w.ask(now);
    clearTimeout(this.again);
    if (!this.line.size) return;
    const late = [...this.open.values()].map(([x]) => (x.stop ? x.at + this.lateMs - now : 0)).filter((ms) => ms > 0);
    if (!late.length) return;
    this.again = setTimeout(() => this.serve(), Math.min(...late));
    (this.again as { unref?: () => void }).unref?.();
  }

  private enter(keys: PlaceKeys, stop?: () => void, now = this.now()): Open | null {
    const late = new Set<Open>();
    for (const [key, most] of keys) {
      const all = [...(this.open.get(key) ?? [])].filter((x) => !late.has(x));
      if (all.length < most) continue;
      if (!all[0]?.stop || now - all[0].at < this.lateMs) return null;
      late.add(all[0]);
    }
    for (const x of late) { this.leave(x); x.stop!(); }
    const one: Open = { keys, at: now, stop };
    for (const [key] of keys) { const all = this.open.get(key); if (all) all.add(one); else this.open.set(key, new Set([one])); }
    return one;
  }
  /** False when it had left already. */
  private leave(one: Open): boolean {
    let was = false;
    for (const [key] of one.keys) { const all = this.open.get(key); if (all?.delete(one)) { was = true; if (!all.size) this.open.delete(key); } }
    return was;
  }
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
