// SPDX-License-Identifier: Apache-2.0
// The bug lab: a glass that one should not open, a magnifier, and the hotel for bugs. (The room: tools/house/rooms/lab.js)
import { Gaze } from './kit.js'
import { Room } from './play.js'
const { PI, abs, floor, hypot, random, sin, cos } = Math, GLASS = [13.15, 0.98, -3.35], HOTEL = [12.85, 1.45, -6.3]
export class Hall extends Room {
  constructor(s, q, group) {
    super(s, q, group); this.gaze = new Gaze(this); this.thing('bug', k => { const r = k.P('plain', '#cf3324', { rough: 0.2, coat: 1 }), b = k.P('plain', '#1b1a1e', { rough: 0.35, coat: 0.6 }), w = k.P('plain', '#ffffff', { rough: 0.3 }); k.at({ p: [0, 0.02, -0.01] }, () => k.ball([0.085, 0.062, 0.1], r, { sides: 14, rows: 9 })); k.at({ p: [0, 0.02, 0.085] }, () => k.ball([0.05, 0.045, 0.045], b, { sides: 10, rows: 7 })); for (const e of [-1, 1]) { k.at({ p: [e * 0.022, 0.045, 0.118] }, () => k.ball(0.015, w, { sides: 7, rows: 5 })); for (const [x, z] of [[0.045, 0.02], [0.035, -0.045]]) k.at({ p: [e * x, 0.066, z] }, () => k.ball([0.016, 0.007, 0.016], b, { sides: 7, rows: 4 })); k.at({ p: [e * 0.1, 0.075, -0.02], rz: e * 0.5, ry: e * 0.4 }, () => k.ball([0.085, 0.004, 0.04], k.P('plain', '#e9eef0', { rough: 0.2, coat: 0.8 }), { sides: 8, rows: 4 })) } k.at({ p: [0, 0.083, -0.012] }, () => k.board(0.006, 0.003, 0.17, b, { soft: 0.001 })) }, 9)
    this.acts = [
      { id: 'free', say: 'Open the glass', at: [13.15, 1.1, -2.95], far: 1.35, wide: 0.7, also: [[13.15, 1.1, -3.35], [11.95, 1.1, -3.35], [14.3, 1.1, -3.35], [10.75, 1.1, -3.35]], to: { x: 13.18, z: -2.42, turn: PI }, does: p => this.free(p), they: [[13.2, -2.3, 0.5], [11.95, -2.3, 0.5]] },
      { id: 'zoom', say: 'Look at the bug', at: [12.0, 1.4, 1.4], far: 1.6, wide: 0.9, also: [[12.35, 1.5, 0.8]], to: { x: 11.35, z: 2.05, turn: 2.45 }, does: p => this.zoom(p), they: [[10.4, 1.9, 0.6], [13.6, 2.2, 0.6]] },
      { id: 'hotel', say: 'Knock at the bug hotel', at: [12.85, 1.4, -6.0], far: 1.3, wide: 1.2, also: [HOTEL], to: { x: 12.85, z: -5.62, turn: PI }, does: p => this.knock(p) }
    ]
  }
  // they get out. They look around, sit down on somebody's head, and come home for supper
  free(p) {
    if (this.out > this.t) return; this.out = this.t + 11; this.does(p, 'poke', 0.9, { mood: 'happy', loop: false }); this.sound(0.12, 0.4, (n, b, t) => { n.tone(b, 'sine', 1500, t + 0.3, 0.5, 0.5, { slide: 1.02 }); n.tone(b, 'sine', 2300, t + 0.32, 0.35, 0.3); n.hiss(b, t + 0.35, 0.3, 0.5, 900, 0.6, 'bandpass', 2) })
    this.after(0.6, () => { this.gasp(...GLASS, { words: ['Who opened that?', 'It is in production!', 'Not my ticket.', 'Rollback! Rollback!'].sort(() => random() - 0.5), some: 3, long: 6 }); for (let i = 0; i < 9; i++) this.after(i * 0.16, () => this.roam(GLASS, 3 + floor(random() * 2))) }); this.after(1.5, () => { this.say(p, this.next('free', ['It escaped to production!', 'Oh. It was a test environment.', 'Now they are features.', 'I only looked!']), { long: 3.2 }); this.body(p)?.feel('oops', 3) })
  }
  roam(from, left) {
    const heads = this.here.filter(o => !o.trip), o = random() < 0.62 && heads.length ? heads[floor(random() * heads.length)] : null, to = left <= 0 ? GLASS : o ? [o.at.x + (random() - 0.5) * 0.3, o.sits ? 1.42 : 1.58, o.at.z + (random() - 0.5) * 0.24] : [4 + random() * 10, 1.4 + random() * 1.4, -4 + random() * 10], far = hypot(to[0] - from[0], to[2] - from[2])
    this.sound(0.018, 0.2, (n, b, t) => n.tone(b, 'sawtooth', 190 + 60 * random(), t, 0.35 + far * 0.09, 0.5, { slide: 1.1, attack: 0.1 })); this.fly('bug', from, to, { high: 0.35 + random() * 0.5, long: 0.55 + far * 0.13, spin: 0, stays: o && left > 0 ? 1.1 : 0, then: () => { if (left > 0) this.after(o ? 1.05 : 0, () => this.roam(to, left - 1)) } })
  }
  zoom(p) { if (this.sees > this.t) return; this.sees = this.t + 5; this.does(p, 'poke', 1.2, { mood: 'wonder', loop: false }); if (p.you) this.gaze.to([11.85, 1.45, 1.05], { a: 0.36, b: 0.1, r: 4.3, lens: 34, wide: 1.9, long: 5 }); this.after(0.8, () => this.say(p, this.next('zoom', ['It is not a bug. It is Susan.', 'Cannot reproduce. Luckily.', 'It looks back.', 'A feature with six legs.']), { tone: 'calm', long: 3.4 })) }
  knock(p) {
    if (this.rings_ > this.t) return; this.rings_ = this.t + 4.4; this.does(p, 'poke', 0.9, { mood: 'happy', loop: false }); this.sound(0.16, 0.4, (n, b, t) => { for (const w of [0.2, 0.4, 0.6]) { n.tone(b, 'triangle', 260, t + w, 0.07, 1, { slide: 0.6 }); n.hiss(b, t + w, 0.02, 0.6, 1300, 0.8) } }); const [x, y] = HOTEL
    this.after(1.1, () => { for (const [dx, dy] of [[-0.95, 0.3], [0.9, -0.45], [0.2, 0.8]]) this.fly('bug', [x + dx, y + dy, -6.55], [x + dx * 1.05, y + dy, -6.1], { high: 0.05, long: 0.25, spin: 0, stays: 1.9 }); this.say(p, this.next('hotel', ['Room 404: not found.', 'They check in. They never check out.', 'Fully booked since version 1.']), { long: 3.2 }) })
  }
  update(dt) { super.update(dt); this.gaze.step(dt) }
}
void abs; void sin; void cos
