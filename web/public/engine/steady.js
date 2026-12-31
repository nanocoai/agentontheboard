// steady.js: how sharp the picture may be, from nothing but the time between two frames.
// Late for about a second: fewer points. Good for long: more again, more carefully after every failure.
// Fewest points and still late, or a little late for long: are the points the cause at all? Then one round is drawn with all of them and one with few again, right after each other
// (a time from half a minute ago says nothing: a computer that builds, or that woke up a moment ago, gets quicker by itself, and that is no help of fewer points).
// Slower by a quarter or more with all of them: it is the card. Few points stay, and one asks again later, after twice the time. Not slower: a phone that saves power (30 frames a second), or
// work elsewhere (busy). The full sharpness comes back and stays, and the next try waits twice as long.
export class Steady {
  constructor() { this.n = this.late = this.sum = this.good = this.hold = this.held = this.slow = 0; this.wait = 3; this.rest = 40; this.ask = 1; this.raised = false; this.few = this.all = null; this.busy = false /* it was not the points */ }
  next(dt, share) {
    const { few, all } = this, trying = few && !all; if (dt > 0.0215) this.late++; this.sum += dt
    if (++this.n < 75 && (this.sum < 1.6 || this.n < 12) /* (a very slow one does not wait for 75 pictures) */ && !(trying && this.n > 7 && this.sum / this.n > few.mean * 1.5) /* (much slower: seen at once) */) return share
    const late = this.late / this.n, mean = this.sum / this.n; this.n = this.late = this.sum = 0
    if (trying) { if (mean < few.mean * 1.25) return this.free(mean, share); this.all = mean; return few.share }
    if (all) { this.few = this.all = null; this.slow = 0; if (mean * 1.25 > all) return this.free(mean, 1) /* (as slow with few again: the work went up at that moment) */; this.ask = Math.min(320, Math.max(20, this.ask * 2)) }
    if (this.hold > 0 && mean < this.held * 1.2) { this.hold--; return share }
    this.hold = 0
    if (late < 0.03) { this.slow = 0; if (++this.good >= this.wait && share < 1) { this.good = 0; this.raised = true; return Math.min(1, share * 1.12) } return share }
    if (late > 0.18 && share > 0.55) { if (this.raised && this.good < 6) this.wait = Math.min(60, this.wait * 2); this.raised = false; this.good = this.slow = 0; return Math.max(0.55, share * 0.86) }
    if (share < 1 && ++this.slow >= (share > 0.55 ? Math.max(20, this.ask) : this.ask)) { this.few = { share, mean }; return 1 }
    return share
  }
  free(mean, share) { this.few = this.all = null; this.slow = this.good = 0; this.busy = true; this.ask = 1; this.wait = 3; this.hold = this.rest; this.rest = Math.min(640, this.rest * 2); this.held = mean; return share }
}
// Something beautiful that takes a second look at the room (the varnish on the floors: house/polish.js). It goes as soon as the card has too much to do, and it comes back when all
// points have been there again for a minute; the next time one waits three times as long. When it was not the card but work elsewhere, it is soon back.
export class Extra {
  constructor() { this.on = true; this.wait = 60; this.t = 0 }
  next(dt, { share, pace }) {
    if (share < 0.8) { this.on = false; this.t = 0 } else if (!this.on) { const work = pace.hold > 0; if (share < 1) this.t = 0; else if ((this.t += dt) > (work ? 20 : this.wait)) { this.on = true; if (!work) this.wait *= 3 } }
    return this.on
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
