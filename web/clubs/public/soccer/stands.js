// SPDX-License-Identifier: Apache-2.0
// The stands are the club's minutes. Every minute that somebody of the club moved has its seats, and in them sit fans of theirs, on the
// side of their team; mine carry a lamp in my colour. When somebody moves, lights leave the chest of their robot, fly in a great arc
// through the middle of the ring, over the axis, and come down in free seats: somebody new sits there and is glad. What came while I
// was away flows in as one stream when I open the page.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { hueOf } from './dress.js'
import { A0 } from './home.js'
import { memory } from './place.js'
const { PI, abs, atan2, cos, floor, max, min, random, round, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), wrap = a => atan2(sin(a), cos(a)), R = 17, A = V(), C = V()
const MOST = phone ? 10 : 26, STREAM = phone ? 36 : 130, TAIL = phone ? 5 : 9, FLIGHT = 1.75
const seed = id => { let n = 7; for (const c of String(id)) n = (n * 31 + c.codePointAt(0)) >>> 0; return n }, part = (i, k) => { const x = sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - floor(x) }
// a colour as light: its strongest part is 1
const light = hex => { const c = new T.Color(hex), m = max(c.r, c.g, c.b, 1e-3); return [c.r, c.g, c.b].map(x => (x / m) * 0.92 + 0.08) }
export class Stands {
  constructor(stage) { Object.assign(this, { stage, lights: [], queue: [], have: new Map(), many: 0, share: 0, notes: 0, open: false }) }
  get club() { return this.stage.club }
  // ---- which seat is taken next: near where one stands at home, low rows first, and a little by chance
  build() { this.fans = this.stage.crowd.fans; this.fans.forEach((f, i) => { f.on = false; f.grow = 1; f.of = null; f.mine = f.guest = false; f.next = abs(wrap(f.a - A0)) / PI * 0.95 + f.row / 8 * 0.42 + part(i, 1) * 0.34 }); this.free = [0, 1].map(k => this.fans.filter(f => f.team0 === k).sort((a, b) => a.next - b.next)); return this }
  teamOf(id) { return this.stage.teams.of(id) ?? seed(id) % 2 }
  // so many seats belong to whom. Every minute is worth the same; whole seats, and all of them together are the share of the tank
  want(tank = this.club.tank, by = tank.by) {
    const N = this.fans.length, all = max(tank.goal, tank.fuel, 1), named = by.reduce((s, [, n]) => s + n, 0), l = [...by, ...(tank.fuel > named ? [['', tank.fuel - named]] : [])].map(([id, n]) => ({ id, x: n / all * N })); let have = 0; for (const o of l) { o.n = floor(o.x + 1e-6); have += o.n }
    let left = round(clamp(tank.fuel / max(1, tank.goal)) * N) - have; for (const o of [...l].sort((a, b) => (b.x - b.n) - (a.x - a.n))) { if (left <= 0) break; o.n++; left-- } return new Map(l.map(o => [o.id, o.n]))
  }
  // a free seat on the side of a team; is that side full, then with the others, in the own colours
  seat(T0) { for (const k of [T0, 1 - T0]) { const l = this.free[k]; while (l.length) { const f = l.shift(); if (!f.on) { f.guest = k !== T0; f.team = T0; return f } } } return null }
  sit(f, id, grow = 1) { f.on = true; f.of = id; f.mine = id === this.club.me; f.grow = grow; this.have.set(id, (this.have.get(id) ?? 0) + 1); this.many++; this.share = this.many / this.fans.length }
  // seats for all of these at once, one after the other in turn, so that the fans of somebody sit everywhere
  give(want) { const l = [...want].map(([id, n]) => ({ id, n: n - (this.have.get(id) ?? 0), all: n, got: 0, T: this.teamOf(id) })).filter(o => o.n > 0), out = []; let left = l.reduce((s, o) => s + o.n, 0); while (left-- > 0) { let best = null, most = -1e9; for (const o of l) { if (o.got >= o.n) continue; const k = (o.got + 0.5 + part(seed(o.id), 3) * 0.4) / -o.n; if (k > most) { most = k; best = o } } if (!best) break; best.got++; const f = this.seat(best.T); if (!f) break; out.push([f, best.id]) } return out }
  // ---- the page opens: who was here at my last visit sits already, the others come as a stream
  begin(calm) {
    this.mine(); const { tank } = this.club, old = memory.all.stands, same = old && old.number === tank.number, was = !old ? null : same ? tank.by.map(([id, n]) => [id, min(n, old.by?.[id] ?? 0)]).filter(e => e[1] > 0) : []; let now = this.want(); if (!tank.on) return this.fair()
    if (was) { const all = this.want({ ...tank }), first = new Map(was.map(([id, n]) => [id, floor((all.get(id) ?? 0) * n / max(1, tank.by.find(e => e[0] === id)?.[1] ?? 1))])); if (tank.fuel > tank.by.reduce((s, e) => s + e[1], 0)) first.set('', all.get('') ?? 0); now = first } for (const [f, id] of this.give(now)) this.sit(f, id); this.come = was ? this.give(this.want()) : []; if (calm || this.come.length < 1) { for (const [f, id] of this.come) this.sit(f, id); this.come = [] } this.open = true; this.keep()
  }
  // a club that keeps no count of its minutes: its stands are as full as on a good day
  fair() { this.fans.forEach((f, i) => { if (part(i, 5) < 0.62) this.sit(f, '') }) }
  // the eye has arrived: they stream in from both open sides, along the axis, and spread out over the ring. Never longer than six seconds
  stream() { const l = this.come ?? []; this.come = []; if (!l.length) return; const n = min(STREAM, l.length), long = min(4.1, 0.6 + n * 0.05), hue = new Map(); for (let i = 0; i < n; i++) { const mine = l.filter((_, k) => k % n === i), [, id] = mine[0]; if (!hue.has(id)) hue.set(id, this.hue(id)); const z = (i % 2 ? 1 : -1) * 21; this.fly(V((random() - 0.5) * 3, (random() - 0.5) * 3, z), mine, hue.get(id), i / n * long, i, true) } this.stage.sound.flock(long) }
  // the lamps of my fans have my colour
  mine() { this.stage.crowd.my.value.set(...light(hueOf(this.club.person(this.club.me)))) }
  hue(id) { const p = id && this.club.person(id); return light(p ? hueOf(p) : '#ffd9a0') }
  // ---- somebody moved: glad at once, a small sign over the head, and a moment later the lights leave (then the tank knows it too)
  spark({ person, minutes }) {
    const { home, signs, club, sound, warming } = this.stage; if (!this.open || warming || this.stage.cup?.on) return; if (document.hidden) { this.missed = true; return } const f = home.person(person), p = f?.body.frame.visible ? A.copy(f.body.over) : A.copy(home.middle); signs.rise(p, `+${minutes}`, club.person(person)); if (f?.here) f.cheer(1.6); else f?.meet(); sound.leave(this.near(p)); this.queue.push({ person, minutes, t: 0.28 })
  }
  leave({ person, minutes }) {
    const { home } = this.stage, f = home.person(person), b = f?.body, from = b?.frame.visible ? V().copy(b.c).addScaledVector(b.u, 0.12).addScaledVector(b.f, 0.32) : V().copy(home.middle), hue = this.hue(person), l = this.give(new Map([[person, this.want().get(person) ?? 0]])), n = clamp(l.length, 1, min(MOST, max(1, minutes)))
    this.stage.sparks.flash(from, 0.9, hue, 0.4); for (let i = 0; i < n; i++) this.fly(from.clone(), l.filter((_, k) => k % n === i), hue, i * 0.07, i, false); this.keep() // no seat is free: then it goes to the middle, where the whistle hangs
  }
  // one light on its way: over the axis, and down to its seats. seats: [[fan, person]…]
  fly(p0, seats, hue, wait, i, stream) {
    for (const [f] of seats) f.on = 'soon'; const f = seats[0]?.[0], p1 = f ? this.head(f, V()) : V(0, 0, 0.001), c1 = V(), c2 = V(), z = stream ? p0.z * 0.4 : p0.z * 0.55; if (stream) c1.set(p0.x * 0.6, p0.y * 0.6, p0.z * 0.45); else c1.copy(p0).multiplyScalar(0.3).setZ(z); c2.copy(p1).multiplyScalar(stream ? 0.35 : 0.2).setZ(p1.z * (stream ? 0.4 : 0.55)); c1.x += (random() - 0.5) * 3; c1.y += (random() - 0.5) * 3; c2.x += (random() - 0.5) * 2.4; c2.y += (random() - 0.5) * 2.4
    this.lights.push({ p0, c1, c2, p1, seats, hue, t: -wait, long: FLIGHT * (0.86 + random() * 0.3) * (stream ? 1.12 : 1.05), i, tail: [], at: p0.clone(), size: (stream ? 0.4 : 0.3) + min(0.22, seats.length * 0.012) })
  }
  head(f, out) { const h = f.h + 0.78 * f.size, r = R - h; return out.set(sin(f.a) * r, -cos(f.a) * r, f.w) }
  land(l) {
    const { sparks, sound, crowd } = this.stage; sparks.flash(l.p1, 0.55, l.hue, 0.34); A.set(-l.p1.x, -l.p1.y, 0).normalize(); sparks.burst(l.p1, A, phone ? 3 : 7, 2.2, l.hue, 0.016); sound.seat?.(this.notes++, this.near(l.p1)); if (!l.seats.length) return crowd.surge(0.12); l.seats.forEach(([f, id], k) => { this.sit(f, id, -k * 0.045 - random() * 0.05); f.clip = 'cheer'; f.left = 1.6 + random() * 1.6; f.mood = crowd.moodOf(random() < 0.6 ? 'joy' : 'excited'); f.speed = 1.2; f.hop = 0.12; f.phase = 0 })
  }
  near(p) { return this.stage.trace?.near(p) ?? 0.5 }
  // ---- every frame
  update(dt, lights) {
    for (const q of this.queue) if ((q.t -= dt) <= 0) this.leave(q); this.queue = this.queue.filter(q => q.t > 0); const busy = this.lights.length
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i]; l.t += dt; if (l.t < 0) continue; const u = min(1, l.t / l.long), k = u * u * (3 - 2 * u) * 0.75 + u * 0.25, q = 1 - k; if (dt > 0) { l.tail.unshift(l.at.clone()); if (l.tail.length > TAIL) l.tail.pop() } l.at.copy(l.p0).multiplyScalar(q * q * q).addScaledVector(l.c1, 3 * q * q * k).addScaledVector(l.c2, 3 * q * k * k).addScaledVector(l.p1, k * k * k)
      const big = l.size * min(1, l.t * 7) * (0.92 + 0.08 * sin(l.t * 31 + i)); lights.one(l.at, big, l.hue, 1); l.tail.forEach((p, n) => { const w = 1 - (n + 1) / (TAIL + 1); lights.one(p, big * (0.25 + 0.55 * w), l.hue, 0.5 * w * w) }); if (dt > 0 && random() < dt * 40) { C.copy(l.at).sub(l.tail[1] ?? l.at).multiplyScalar(4); C.x += random() - 0.5; C.y += random() - 0.5; C.z += random() - 0.5; this.stage.sparks.one(l.at, C, 0.012, l.hue, 0.5 + random() * 0.5, 0, 1.6, 0.02) }
      if (u >= 1) { this.lights.splice(i, 1); this.land(l) }
    }
    if (busy && !this.lights.length) this.sync(); for (const f of this.fans) if (f.grow < 1 && f.on === true) f.grow = min(1, f.grow + dt * 2.4)
  }
  // somebody looks at this page again: what came meanwhile flows in as one stream, like at the beginning. Is a ball in play, or with less motion: they sit there already
  seen() { const { stage: s } = this; if (!this.missed) return; this.missed = false; if (s.cup?.on || !this.club.tank.on) return; this.come = this.give(this.want()); if (s.place.mode === 'home' && !s.look.calm.matches) this.stream(); else { for (const [f, id] of this.come) this.sit(f, id, 0); this.come = [] } this.keep() }
  // the club changed without a spark (another tank began, somebody left): the seats follow quietly
  sync() { if (!this.open || !this.club.tank.on) return; const { tank } = this.club; if (this.number !== undefined && this.number !== tank.number) { this.number = tank.number; return this.stage.cup?.on ? null : this.renew() } this.number = tank.number; if (this.lights.length || this.queue.length) return; if (document.hidden) { this.missed = true; return } for (const [f, id] of this.give(this.want())) this.sit(f, id, 0) }
  // everybody goes home; who already belongs to the next tank stays
  renew() { this.have.clear(); this.many = 0; for (const f of this.fans) { f.on = false; f.of = null; f.mine = false; f.team = f.team0 } this.free = [0, 1].map(k => this.fans.filter(f => f.team0 === k).sort((a, b) => a.next - b.next)); this.lights.length = 0; for (const [f, id] of this.give(this.want())) this.sit(f, id); this.keep() }
  // what I have seen
  keep() { const { tank } = this.club; this.number = tank.number; memory.set({ stands: { number: tank.number, by: Object.fromEntries(tank.by) } }) }
}
