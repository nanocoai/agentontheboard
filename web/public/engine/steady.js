// steady.js: how sharp the picture may be, from nothing but the time between two frames.
// Late for about a second: fewer points. Good for long: more again, more carefully after every failure.
// Fewest points and still no faster: a phone that saves power (30 frames a second), or work elsewhere. Then the points
// are not the cause (busy): the full sharpness comes back and stays, and the next try waits twice as long.
export class Steady {
  constructor() { this.n = this.late = this.sum = this.good = this.hold = this.held = 0; this.wait = 3; this.rest = 40; this.from = null; this.busy = false /* it was not the points */ }
  next(dt, share) {
    if (dt > 0.0215) this.late++; this.sum += dt; if (++this.n < 75 && (this.sum < 1.6 || this.n < 12)) return share // (a very slow one does not wait for 75 pictures)
    const late = this.late / this.n, mean = this.sum / this.n; this.n = this.late = this.sum = 0
    if (this.hold > 0 && mean < this.held * 1.2) { this.hold--; return share }
    this.hold = 0
    if (late > 0.18) {
      const good = this.good; this.good = 0
      if (share > 0.55) { if (good < 6) this.wait = Math.min(60, this.wait * 2); this.from ??= { share, mean }; return Math.max(0.55, share * 0.86) }
      if (this.from && mean > this.from.mean * 0.9) { const back = this.from.share; this.from = null; this.busy = true; this.hold = this.rest; this.rest = Math.min(640, this.rest * 2); this.held = mean; return back }
    } else if (late < 0.03) { this.from = null; if (++this.good >= this.wait && share < 1) { this.good = 0; return Math.min(1, share * 1.12) } }
    return share
  }
}
// Fast screens ask 90 to 240 times a second. A card that is late now and then gives short and long steps in turn, and that looks like
// stumbling. Then every second (at 240: up to every fourth) picture is left out and the others come evenly, never fewer than 54 a second.
// It needs a real screen (the same beat in two windows) and it must help: if the steps stay uneven, all pictures are drawn again.
export class Beat {
  constructor() { this.k = 1; this.found = this.beat = this.bad = this.hold = 0; this.wait = 45; this.raw = []; this.clear() }
  clear() { this.n = this.sum = this.late = this.drawn = this.raw.length = 0 }
  all() { this.k = 1; this.bad = 0; this.hold = this.wait; this.wait = Math.min(720, this.wait * 2); this.clear() } // draw all, and leave it so for a while
  // dt: seconds since the screen asked the last time. The answer: draw now, or leave this one out
  next(dt) {
    if (this.hold > 0) this.hold -= dt
    if (this.k > 1 && dt > 0.03) this.all() // something is slow now
    this.raw.push(dt); this.sum += dt; const draw = ++this.n >= this.k
    if (draw) { this.drawn++; if (this.beat && this.sum > this.beat * (this.k + 0.45)) this.late++; this.n = this.sum = 0 }
    if (this.raw.length < 90) return draw
    const late = this.late / this.drawn, mean = this.raw.reduce((a, b) => a + b) / 90, l = this.raw.sort((a, b) => a - b), was = this.found; this.found = l[13]
    const same = Math.abs(this.found - was) < was * 0.05 && l[18] - l[3] < this.found * 0.12; this.beat = same && this.found > 1 / 260 && this.found < 1 / 85 ? this.found : 0; this.clear()
    const more = this.beat * (this.k + 1) < 1 / 54
    if (this.k > 1) { if (!this.beat || late > 0.15 && !more) this.all(); else if (late > 0.15) this.k++; else if (this.hold <= 0) { this.k = this.bad = 1; this.hold = 0; this.again = true } }
    else if (!this.beat || late < 0.07 || !more || mean > this.beat * 1.85 || this.hold > 0) { this.bad = 0; if (this.again && this.beat && late < 0.07) { this.again = false; this.wait = 45 } }
    else if (++this.bad > 1) { this.k = 2; this.bad = 0; this.hold = this.wait; this.wait = Math.min(720, this.wait * 2) }
    return draw
  }
}
