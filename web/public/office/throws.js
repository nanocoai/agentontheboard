// With weight: what lies about can be taken and thrown. It falls, bounces, rolls and stays where it ends. A colleague who stands
// there catches it and throws it back; the others jump. Whoever is here themselves (together.js) really gets it: it flies on
// their page too, they catch it and can throw it back.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { clamp, wrap } from './me.js'
import { FH, VOID, WALK } from './plan.js'
const { sin, cos, atan2, hypot, abs, max, min, exp, PI, floor } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = V(0, 1, 0), FALL = 9.8, BIG = 0.25
export class Throws {
  constructor(s) { Object.assign(this, { s, list: [], held: null, extra: [], games: [], t: 0, many: 0, row: 0, a: V(), b: V(), d: V(), o: V(), q: new T.Quaternion(), one: new T.Quaternion(), M: new T.Matrix4() }) }
  size(what) { return this.s.things.size[what] }
  // ---- what is near enough. ray: from the eye through the mouse or the finger; without it what lies in front counts
  find(eye, ray, ahead) {
    const { s } = this, { me } = s.game, P = me.pos; let best = null, most = 1e9
    const see = q => {
      if (q.hang || q.fly || q === this.held?.thing || q.loose?.gone) return; const z = this.size(q.what), dx = q.at.x - P.x, dz = q.at.z - P.z, d = hypot(dx, dz), y = q.at.y + z.y - P.y; if (d > (ray ? 2.6 : 1.5) + z.r || y > 2.2 || y < -0.3) return; let bad
      if (ray) { const o = this.a.set(q.at.x, q.at.y + z.y, q.at.z).sub(eye), t = o.dot(ray); if (t < 0.4) return; const off = o.addScaledVector(ray, -t).length() - z.r * 0.8; if (off > 0.1) return; bad = max(0, off) * 5 + t * 0.06 + z.r * 0.3 } else { const c = d > 1e-3 ? (dx * ahead.x + dz * ahead.z) / d : 1; if (c < 0.2 && d > 0.6) return; bad = d * (1 + 1.5 * (1 - c)) + (z.r > BIG ? 0.5 : 0) }
      if (bad < most && !this.taken(q, z)) { most = bad; best = q }
    }
    for (const p of s.tower.near) if (p.floor === me.floor && p.room) for (const q of s.things.of(p)) if (!q.loose) see(q); for (const b of this.list) if (b.lies || b.v.lengthSq() < 9) see(b.thing); return best
  }
  // somebody sits on it
  taken(q, z) { return z.r > BIG && this.s.people.all.some(p => p.floor === q.place.floor && !p.walks && hypot(p.at.x - q.at.x, p.at.z - q.at.z) < 0.55) }
  // whom one looks at
  whom(eye, ray) {
    const { s } = this, { me } = s.game; let best = null, most = 0.12; for (const p of s.people.all) { if (p.floor !== me.floor || p.you || p.lean || p.old) continue; const c = this.a.set(p.at.x, p.at.y + (p.pet ? 0.3 : 0.85), p.at.z).sub(eye), t = c.dot(ray); if (t < 1.4 || t > 17) continue; const off = max(0, c.addScaledVector(ray, -t).length() - 0.5) / t; if (off < most && this.free(me.pos, p)) { most = off; best = p } } if (best) this.want(best); return best
  }
  // whoever plays along has to be a robot with bones, however many are nearer to the eye
  want(p) { if (this.wanted === p) return; if (this.wanted) this.wanted.wanted = this.games.some(g => g.p === this.wanted); this.wanted = p; if (p) p.wanted = true }
  // is nothing between a place where somebody stands and p?
  free(from, p) { const a = this.o.set(from.x, from.y + 1.15, from.z), b = this.to ??= { c: V() }; b.c.set(p.at.x, p.at.y + (p.pet ? 0.45 : 1.05), p.at.z); return this.s.weight.sees(a, b) }
  // ---- in the hand
  take(q) {
    const { s } = this, { me } = s.game, z = this.size(q.what); let b = q.loose; if (!b) { b = q.loose = { thing: q, z, m: z.r, c: V(), v: V(), w: V(), q: q.spin, record: new Float32Array(16), still: 0, heard: 0 }; b.c.copy(q.at).add(this.a.set(0, z.y, 0).applyQuaternion(b.q)); this.list.push(b) }
    b.lies = false; b.from = null; b.sure = 0; b.far = false; b.gone = 0; this.held = b; this.since = 0; me.load = true; me.busy = 0; s.noise?.grab?.(b); me.robot.hop(0.35); me.feel('happy', 1.4); this.many++
    // the oldest one goes home when nobody looks
    if (this.list.length > (phone ? 14 : 40)) { const i = this.list.findIndex(o => o.lies && o !== b); if (i >= 0) this.home(this.list.splice(i, 1)[0].thing) }
  }
  home(q) { q.loose = null; q.at.copy(q.home); q.spin.copy(q.rest) }
  drop() { const b = this.held, { me } = this.s.game; this.held = null; me.load = false; if (b) { b.v.set(me.v[0], 0.6, me.v[1]); b.still = 0; b.from = 'me'; b.since = 0 } return b }
  // from a to b in a bow, so that it arrives: how fast it has to start
  bow(b, to, fast) { const d = this.d.copy(to).sub(b.c), t = max(0.24, hypot(d.x, d.z) / fast); b.v.set(d.x / t, d.y / t + FALL * t / 2, d.z / t); return t }
  toss(eye, ray, who) {
    const b = this.drop(), { s } = this, { me } = s.game; if (!b) return; const fast = 10.5 / (1 + b.z.r * 1.4), to = this.b; if (who) to.set(who.at.x, who.at.y + (who.pet ? 0.3 : 0.9), who.at.z); else { to.copy(eye).addScaledVector(ray, 9); to.y = max(to.y, me.pos.y + 0.4) } b.sure = 0; const t = this.bow(b, to, fast); if (who) b.sure = t; else b.v.clampLength(0, 15)
    b.w.set(sin(this.t * 91) * 7, sin(this.t * 57) * 5, sin(this.t * 73) * 7); me.turn = atan2(b.v.x, b.v.z); me.robot.play('throw', { loop: false, then: 'idle', again: true, speed: 1.7, fade: 0.08 }); me.busy = 0.42; s.noise?.toss?.({}); me.feel('joy', 1.2); this.threw = (this.threw ?? 0) + 1; s.together?.threw(b, who)
  }
  // somebody else threw something: it flies here as well. mine: at me, so it arrives, and I catch it
  came(p, what, v, mine) {
    const z = this.size(what); if (!z || this.list.length > 50 || p.at.distanceTo(this.s.camera.position) > 40) return; const { me } = this.s.game, at = p.at.clone(), q = { what, at, home: at.clone(), spin: new T.Quaternion(), rest: new T.Quaternion(), hue: [0.95, 0.9, 0.84], place: { floor: p.floor }, seed: 0.5 }
    const b = q.loose = { thing: q, z, m: z.r, c: V(at.x + sin(p.turn) * 0.3, at.y + 1.35, at.z + cos(p.turn) * 0.3), v: V(...v).clampLength(0, 16), w: V(5, 3, -4), q: q.spin, record: new Float32Array(16), still: 0, heard: 0, since: 0, from: p, sure: 0, ghost: true, far: !mine, toMe: mine }; this.list.push(b)
    if (mine && me.mode === 'walk' && me.floor === p.floor) { const to = this.b.set(me.pos.x, me.pos.y + 1, me.pos.z), d = hypot(to.x - at.x, to.z - at.z); if (d < 16) b.sure = this.bow(b, to, clamp(d * 1.5, 4.6, 9)) }
    this.s.noise?.toss?.({ p })
  }
  // it reached a person who is here themselves: now they have it
  given(b, p) { const r = p.robot; r?.play('catch', { loop: false, then: 'idle', again: true, speed: 1.5, fade: 0.08 }); r?.feel('excited', 3); r?.hop(0.5); this.s.noise?.grab?.({ p }); b.gone = 1; b.v.set(0, 0, 0) }
  // ---- once in every picture, after all robots have moved
  update(dt) {
    const { s, list } = this, { me, mode } = s.game; this.t += dt; this.extra.length = 0; if (s.weight.on || s.launch.film) { if (list.length) { for (const b of list) b.thing.loose = null; list.length = this.games.length = 0; this.held = null; me.load = false; this.want(null) } return }
    if (this.held && (me.mode !== 'walk' || mode !== 'me')) this.drop(); if (!list.length) return; const step = min(dt, 1 / 30)
    if (this.wanted && !this.held && !this.games.length && list.every(b => b.lies)) this.want(null)
    for (const g of this.games) this.back(g, dt); this.games = this.games.filter(g => !g.done)
    for (const b of list) {
      if (b === this.held) this.carry(b, me.robot, dt); else if (b.gone) b.gone = max(1e-3, b.gone - dt * 5); else if (!b.lies && !b.hand) this.fall(b, step); else if (b.lies && b.ghost && (b.old = (b.old ?? 0) + dt) > 9) b.gone = 1
      const q = b.thing, { c } = b; q.at.copy(c).sub(this.a.set(0, b.z.y, 0).applyQuaternion(b.q)); const d = c.distanceTo(s.camera.position); if (d > 34) continue
      const f = clamp(floor((c.y + 0.35) / FH), 0, s.tower.floors), inside = hypot(c.x, c.z) > WALK, p = inside ? me.room(f, atan2(-c.z, -c.x)) : null; b.record.set([q.at.x, q.at.y, q.at.z, b.gone || 1, b.q.x, b.q.y, b.q.z, b.q.w, ...q.hue, 1, p ? p.A : 0, p ? p.data[8] : PI, p ? p.y : f * FH, p ? p.data[11] : s.tower.hall]); this.extra.push({ what: q.what, level: d < 6 ? 0 : d < 15 ? 1 : 2, record: b.record })
    }
    if (list.some(b => b.gone && b.gone < 0.01)) this.list = list.filter(b => { if (!b.gone || b.gone >= 0.01) return true; if (!b.ghost) this.home(b.thing); return false })
  }
  // it hangs in the raised hand of robot r
  carry(b, r, dt) {
    this.since += dt; const h = r.point('hand', this.a), out = this.b.copy(h).sub(r.at); out.y = 0; out.normalize(); const to = this.d.copy(h).addScaledVector(out, b.z.r * 0.45); to.y += 0.03 + b.z.h[1] * 0.8 + (b.z.r > BIG ? 0.12 : 0); b.c.lerp(to, 1 - exp(-dt * (this.since < 0.25 ? 16 : 60))); b.v.set(0, 0, 0)
    // upright, and it turns with whoever holds it
    this.q.setFromAxisAngle(UP, r.group.rotation.y); b.q.slerp(this.q, 1 - exp(-dt * 12))
  }
  fall(b, dt) {
    const { s } = this, { weight } = s, { v, w, c, z } = b, ball = b.thing.what === 'ball', half = dt / 2; let ground = false; b.since = (b.since ?? 0) + dt; b.heard -= dt
    for (let k = 0; k < 2; k++) {
      v.y -= FALL * half; c.addScaledVector(v, half); const e = this.M.makeRotationFromQuaternion(b.q).elements, R = clamp(abs(e[1]) * z.h[0] + abs(e[5]) * z.h[1] + abs(e[9]) * z.h[2], 0.012, z.r), f = clamp(floor((c.y + 0.5) / FH), 0, s.tower.floors)
      // the balls at the foot of the slide are soft
      if (f === 0 && hypot(c.x, c.z) < VOID && c.y < 0.3) { v.multiplyScalar(exp(-half * 9)); c.y = max(c.y, 0.16); if (c.y < 0.2) ground = true; continue }
      // (a throw to somebody whom one sees arrives)
      if (b.since > (b.sure ?? 0)) for (let i = 0; i < 2; i++) if (weight.solid(c, R, f)) { const { n } = weight, a = v.dot(n); if (n.y > 0.6) ground = true; if (a < 0) { v.addScaledVector(n, -a * (1 + (a < -0.7 ? ball ? 0.68 : 0.34 : 0))); const flat = this.a.copy(v).addScaledVector(n, -v.dot(n)); v.addScaledVector(flat, -(ball ? 0.02 : n.y > 0.6 ? 1 - exp(-half * 9) : 0.1)); if (a < -0.8) { w.multiplyScalar(0.55).add(this.b.set(sin(this.t * 77), sin(this.t * 41), sin(this.t * 63)).multiplyScalar(min(5, -a))); if (b.heard <= 0) { b.heard = 0.09; s.noise?.bump(-a * (0.5 + z.r), c) } } } }
    }
    const fast = v.length(); if (ball && ground) { w.crossVectors(UP, v).divideScalar(z.r) } else if (ground) w.multiplyScalar(exp(-dt * 7)); { const l = w.length(); if (l > 1e-3) b.q.premultiply(this.q.setFromAxisAngle(this.a.copy(w).divideScalar(l), l * dt)) }
    // it comes down on the side that is nearest
    if (ground && !ball && fast < 2.6) { const e = this.M.makeRotationFromQuaternion(b.q).elements, up = [e[1], e[5], e[9]], i = up.map(abs).indexOf(max(...up.map(abs))), k = up[i] < 0 ? -1 : 1; b.q.premultiply(this.q.setFromUnitVectors(this.a.set(e[i * 4] * k, e[i * 4 + 1] * k, e[i * 4 + 2] * k), UP).slerp(this.one, exp(-dt * 11))) }
    b.still = ground && fast < 0.4 ? b.still + dt : 0; if (b.still > 0.5 || b.since > 14) { b.lies = true; v.set(0, 0, 0); w.set(0, 0, 0) }
    this.meets(b)
  }
  // somebody is in the way
  meets(b) {
    const { s } = this, { me, mode } = s.game, { c, v } = b, fast = v.length(); if (fast < 1.2 || b.lies) return
    if (b.gone) return; if (b.toMe && !this.held && me.mode === 'walk' && mode === 'me' && hypot(c.x - me.pos.x, (c.y - me.pos.y - 0.9) * 0.7, c.z - me.pos.z) < 0.85) { b.toMe = false; this.row++; this.take(b.thing); me.robot.play('catch', { loop: false, then: 'idle', again: true, speed: 1.6, fade: 0.08 }); me.busy = 0.3; me.act = 'catch'; me.feel('joy', 2); s.noise?.ring?.(this.row, 7); return }
    for (const r of s.people.pool) {
      const p = r.who; if (!p || p.lean || p === b.from && b.since < 0.6) continue; const tall = p.pet ? 0.6 : 1.5, h = c.y - p.at.y, dx = c.x - p.at.x, dz = c.z - p.at.z, d = hypot(dx, dz), W = (p.pet ? 0.24 : 0.42) + b.z.r * 0.7; if (h < -0.1 || h > tall + b.z.r || d > W || d < 1e-4) continue; if (p.remote && b.from === 'me') { this.given(b, p); return }
      if (!p.sits && !p.pet && p.load === undefined && !p.old && !b.far && !p.remote && !this.games.some(g => g.p === p) && b.z.r < 0.5) { this.games.push({ p, b, t: 0, turn: p.turn, was: r.group.rotation.y }); p.wanted = true; b.hand = p; b.toMe = false; r.play('catch', { loop: false, then: 'hold', again: true, speed: 1.5, fade: 0.08 }); r.feel('excited', 3); r.hop(0.6); s.noise?.grab?.({ p }); return }
      const n = this.a.set(dx / d, 0, dz / d), a = v.dot(n); c.addScaledVector(n, W - d); if (a < 0) { v.addScaledVector(n, -a * 1.4); v.multiplyScalar(0.6); v.y += 1.6; r.feel('surprised', 2.4); r.hop(1.1); if (p.pet) p.robot.play('jump', { loop: false, then: p.clip, again: true }); s.noise?.bump(max(2.5, -a), c, p) } return
    }
  }
  // a colleague has it: turns to you and throws it back
  back(g, dt) {
    const { p, b } = g, r = p.robot, { me } = this.s.game; g.t += dt; const end = () => { g.done = true; p.wanted = p === this.wanted; b.hand = null; b.since = 0; b.still = 0; p.held = g.stood; if (r && !p.walks) { r.play(p.clip, { speed: p.speed }) } }; if (!r || p.old) { b.v.set(0, 0.5, 0); end(); return } if (g.stood === undefined) { g.stood = p.held ?? false; if (p.walks) p.held = true }
    const want = atan2(me.pos.x - p.at.x, me.pos.z - p.at.z), a = r.group.rotation.y + wrap(want - r.group.rotation.y) * (1 - exp(-dt * 9)); r.group.rotation.set(0, a, 0); p.turn = a
    if (g.t < 1.05) { r.point('hand', this.a).add(r.point('cards', this.b)).multiplyScalar(0.5); b.c.lerp(this.a.set(this.a.x + sin(a) * b.z.r * 0.6, this.a.y + b.z.h[1] * 0.5, this.a.z + cos(a) * b.z.r * 0.6), 1 - exp(-dt * 26)); b.q.slerp(this.q.setFromAxisAngle(UP, a), 1 - exp(-dt * 10)); if (g.t > 0.8 && !g.swung) { g.swung = true; r.play('throw', { loop: false, then: p.walks ? 'idle' : p.clip, again: true, speed: 1.6, fade: 0.08 }) } return }
    const near = me.floor === p.floor && me.mode === 'walk', to = this.b.set(me.pos.x, me.pos.y + 1.0, me.pos.z), d = hypot(to.x - p.at.x, to.z - p.at.z); b.sure = 0; if (near && d < 15 && !this.held) { b.sure = this.bow(b, to, clamp(d * 1.5, 4.6, 9)) * (this.free(p.at, { at: me.pos }) ? 1 : 0); b.toMe = true } else b.v.set(sin(a) * 4, 3, cos(a) * 4); b.w.set(5, 3, -4); b.from = p; this.s.noise?.toss?.({}); r.feel('joy', 2.4); end()
  }
}
