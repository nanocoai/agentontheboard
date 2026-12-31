// SPDX-License-Identifier: Apache-2.0
// The lift of the house, as numbers: one cabin that goes up and down like a real one. Whoever wants to ride asks for it and gets a
// ticket; the cabin comes, opens, waits until everybody is in, goes, opens again. No page, no drawing (that is lift.js).
//   const t = cabin.ask(from, to)      from and to: floors
//   t.state: 'wait' it is on its way → 'in' one may walk in, and says cabin.inside(t) when one stands in it → 'ride'
//            → 'out' it is there, one walks out and says cabin.gone(t)
//   cabin.y: how high it is (in floors), cabin.door: 0 shut to 1 open
const { abs, max, min } = Math, ROOM = 4, DOOR = 0.38, LATE = 12 /* seconds: whoever is not in or out by then does not come any more, and the lift goes on. Not one's own robot: it stands still while a film is on, and gets the time it needs */, ease = t => t * t * t * (t * (6 * t - 15) + 10)
/** How long a ride of n floors takes, in seconds. */
export const long = n => n ? min(5, 1.15 + 0.42 * abs(n)) : 0
export class Cabin {
  constructor(floor = 0) { Object.assign(this, { at: floor, y: floor, door: 0, tickets: [], ride: null, idle: 0, up: 1 }) }
  // first: this one goes before all others (one's own robot). all: it needs the whole cabin (a car)
  ask(from, to, { first = false, all = false } = {}) { const t = { from, to, first, all, state: 'wait', place: -1 }; this.tickets.push(t); return t }
  inside(t) { if (t.state === 'in') t.state = 'ride' }
  gone(t) { const i = this.tickets.indexOf(t); if (i >= 0) this.tickets.splice(i, 1); t.state = 'done' }
  get full() { const l = this.tickets.filter(t => t.place >= 0); return l.length >= ROOM || l.some(t => t.all) }
  /** Is there no room for this one just now? */
  shut(t) { return this.full || t.all && this.tickets.some(q => q.place >= 0) }
  // where it goes next: who is in it first, the nearest in the way it goes; then to whoever has waited longest
  get next() {
    const l = this.tickets, own = l.find(t => t.first && t.state === 'ride') ?? l.find(t => t.first && t.state === 'wait'); if (own && !(own.state === 'wait' && this.shut(own))) return own.state === 'ride' ? own.to : own.from
    const in_ = l.filter(t => t.state === 'ride').map(t => t.to); if (in_.length) { const ahead = in_.filter(f => (f - this.at) * this.up > 0); return (ahead.length ? ahead : in_).sort((a, b) => abs(a - this.at) - abs(b - this.at))[0] } return l.find(t => t.state === 'wait')?.from ?? null
  }
  step(dt) {
    const r = this.ride; if (r) { r.t = min(1, r.t + dt / r.long); this.y = r.from + (r.to - r.from) * ease(r.t); if (r.t >= 1) { this.at = this.y = r.to; this.ride = null } return }
    for (const t of [...this.tickets]) if ((t.state === 'in' || t.state === 'out') && !t.first) { if ((t.open = (t.open ?? 0) + dt) > LATE) this.gone(t) } else t.open = 0
    const l = this.tickets, busy = l.some(t => t.state === 'in' || t.state === 'out'), out = l.filter(t => t.state === 'ride' && t.to === this.at), wait = l.filter(t => t.state === 'wait' && t.from === this.at && (out.length || !this.shut(t)))
    if (busy || out.length || wait.length) {
      this.idle = 0; this.door = min(1, this.door + dt / DOOR); if (this.door < 1) return; for (const t of out) t.state = 'out'
      // first they come out, then the others go in
      if (!l.some(t => t.state === 'out')) for (const t of wait.sort((a, b) => b.first - a.first)) { if (this.full) break; if (this.shut(t)) continue; const taken = new Set(l.map(q => q.place)); t.place = [0, 1, 2, 3].find(k => !taken.has(k)); t.state = 'in' } return
    }
    const to = this.next; if (to === null || to === this.at) { this.idle += dt; if (this.idle > 1.4) this.door = max(0, this.door - dt / DOOR); return }
    this.door = max(0, this.door - dt / DOOR); if (!this.door) { this.up = Math.sign(to - this.at); this.ride = { from: this.at, to, t: 0, long: long(to - this.at) } }
  }
}
