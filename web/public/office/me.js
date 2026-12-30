// You: one of the office robots. Walking on a floor, over a bridge, into the lift, down the slide. Where one may stand is
// worked out from the plan: a ring to walk on, rooms like slices of a cake, their furniture, the bridge and the gate of the slide.
import { Back } from './back.js'
import * as T from 'three/webgpu'
import { CEIL, EDGE, FH, KINDS, MID, OPEN, POST, RAIL, SEG, SLIDE, VOID, WALK, bridgeAngle, gateAngle, postAt } from './plan.js'
import { SIT } from './rooms.js'
const { sin, cos, atan2, hypot, abs, max, min, PI, floor, round, sqrt, exp, sign } = Math, TAU = PI * 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, clamp = (x, a, b) => max(a, min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t)
const WIDE = 0.36, G = 9.8
export class Me {
  constructor(stage, id = 'bot-mint', f = 13) {
    this.stage = stage; this.tower = stage.tower; this.lift = stage.lift; const r = this.robot = stage.kit.make(id); stage.scene.add(r.group); const pack = this.pack = stage.kit.thing('jetpack'); r.bone.body.add(pack); pack.position.set(0, 0.56, -0.4); try { this.back = new Back(this) } catch (e) { console.error(e) } r.group.traverse(o => o.layers.enable(6)); this.floors = this.tower.floors; r.mesh.pack = true; this.pos = new T.Vector3(); this.v = [0, 0]; this.turn = 0; this.mode = 'walk'; this.jump = 0; this.rise = 0; this.speed = 0; this.steps = 0
    this.at(f, gateAngle(f) - 0.62, 5.35); this.feel('happy')
  }
  feel(m, long) { this.robot.feel(m, long) }
  // another body: the pack and the small things on the back move over (people.js, become)
  became() { const { robot: r, pack, back } = this; r.bone.body.add(pack); r.mesh.pack = pack.visible; if (!back) return; const { visible } = back.group; back.group.removeFromParent(); this.back = new Back(this); this.back.group.visible = visible; r.group.traverse(o => o.layers.enable(6)) }
  // stand on floor f at the angle a, r metres from the axis, looking to the open middle
  at(f, a, r = 5.5, turn = null) { this.floor = f; this.pos.set(-cos(a) * r, f * FH, -sin(a) * r); this.turn = turn ?? atan2(cos(a), sin(a)); this.v = [0, 0]; this.up = undefined; this.mode = 'walk'; this.on = 'walk'; this.robot.place(this.pos.x, this.pos.z, this.turn, this.pos.y); return this }
  // the room (a place of the tower) on floor f at the angle a
  room(f, a) { const i = floor(((a / TAU) % 1 + 1) % 1 * 12) % 12; return (this.rings ??= this.tower.byFloor.map(l => { const o = Array(12); for (const p of l) if (p.room) for (let k = 0; k < p.room.size; k++) o[(p.room.from + k) % 12] = p; else if (p.title) o[floor(p.A / SEG)] = p; return o }))[f][i] }
  // push a point that is `wide` wide out of everything that is hard on floor f. Says what it touches.
  settle(f, x, z, wide = WIDE, was = null) {
    let r = hypot(x, z), a = atan2(-z, -x), on = 'walk'; const out = [0, 0], along = g => [-(x * cos(g) + z * sin(g)), x * sin(g) - z * cos(g)], back = (g, u, v) => [-u * cos(g) + v * sin(g), -u * sin(g) - v * cos(g)]
    // through an opening: whoever is more to the side than in front of it stays outside, the others are kept in the middle
    const door = (u, v, half, line) => { const dv = abs(v) - half; return u >= line || dv <= 0 ? [u, v] : line - u < dv ? [line, v] : [u, sign(v) * half] }
    if (r < WALK) {
      const b = bridgeAngle(f), s = gateAngle(f), [bu, bv] = along(b), [su, sv] = along(s), line = VOID + 0.08 + wide
      if (r < 1.2 && this.lift.here(f)) { on = 'lift'; const k = min(1, 0.5 / max(r, 1e-3)); x *= k; z *= k }
      else if (bu > 0 && abs(bv) < 0.86 && bu < line + 0.1) { on = 'bridge'; let [u, v] = door(bu, bv, 0.4, line); if (!this.lift.here(f)) u = max(u, 1.8); [x, z] = back(b, u, v); if (u < 1.25) on = 'lift' }
      else if (f > 0 && su > 0 && abs(sv) < 0.86 && su < line + 0.1) { on = 'gate'; const [u, v] = door(su, sv, 0.32, line); [x, z] = back(s, max(u, 3.7), v); if (u < 4.15) on = 'slide' }
      else if (r < line) { const k = line / max(r, 1e-3); x *= k; z *= k; on = 'rail' }
      // the post with the red button
      { const p = postAt(f), dx = x + cos(p) * POST, dz = z + sin(p) * POST, d = hypot(dx, dz), room = 0.17 + wide; if (d < room) { const k = room / max(d, 1e-3); x += dx * (k - 1); z += dz * (k - 1) } }
      r = hypot(x, z); a = atan2(-z, -x)
    }
    if (r > WALK - wide * 0.8) {
      const p = this.room(f, a), half = p.data[8] - (0.1 + wide) / r, glass = OPEN.has(p.kind), roof = f === this.floors, near = WALK - wide * 0.8, deep = WALK + 0.12 + wide; let d = wrap(a - p.A)
      if (glass && r < deep && abs(d) > 0.062) { const dv = (abs(d) - 0.062) * r, inside = was && hypot(...was) > WALK + 0.05, du = inside ? deep - r : r - near; if (du < dv) r = inside ? deep : near; else d = sign(d) * 0.062 }
      if (!roof && abs(d) > half) { if (r - near < (abs(d) - half) * r && r < WALK + 0.5) r = near; else d = clamp(d, -half, half) }
      r = min(r, EDGE - (roof ? 0.4 : 0.28) - wide); if (r > WALK + 0.02) on = p
      a = p.A + d; x = -cos(a) * r; z = -sin(a) * r
      if (on === p) {
        // the furniture, in the frame of the room
        const c = cos(p.A), s = sin(p.A); let X = x * s - z * c, Z = x * c + z * s + MID
        for (const [bx, bz, hx, hz, t = 0, high = 1] of this.tower.kinds[p.kind].info.hard) { if (high < 0.2) continue; const ct = cos(t), st = sin(t), dx = X - bx, dz = Z - bz, u = dx * ct - dz * st, v = dx * st + dz * ct, ex = hx + wide * 0.85, ez = hz + wide * 0.85; if (abs(u) < ex && abs(v) < ez) { let nu = u, nv = v; if (ex - abs(u) < ez - abs(v)) nu = sign(u || 1) * ex; else nv = sign(v || 1) * ez; X = bx + nu * ct + nv * st; Z = bz - nu * st + nv * ct } }
        const w = Z - MID; x = w * c + X * s; z = -X * c + w * s
      }
    }
    out[0] = x; out[1] = z; this.on = on; return out
  }
  // where somebody else has room on floor f
  free(f, x, z, wide = 0.27) { const { on } = this, q = this.settle(f, x, z, wide); this.on = on; return q }
  ground(x, z) { const p = this.on, g = typeof p === 'object' && p ? this.tower.kinds[p.kind].info.ground : null; if (!g) return 0; const c = cos(p.A), s = sin(p.A); return g(x * s - z * c, x * c + z * s + MID) }
  // may something small (the camera) be here? 'glass' means: it may pass, but not stay
  clear(x, y, z, f) {
    const r = hypot(x, z), h = y - f * FH; if (f === this.floors) return h > 0.2 && !(h > 2.05 && h < 3.2 && min(abs(r - 7.5), abs(r - 14.4)) < 0.4); if (r < VOID - 0.1) return true; if (h < 0.12 || h > CEIL - 0.12) return false; if (r > EDGE - 0.35) return false; if (r <= WALK - 0.22) return true
    const a = atan2(-z, -x), p = this.room(f, a), pane = OPEN.has(p.kind); if (r < WALK + 0.26) return pane && r > WALK - 0.2 ? 'glass' : r <= WALK + 0.1 || this.beside(p, a, r); if (this.inRoom && p !== this.inRoom) return false; if (!this.beside(p, a, r)) return false
    // not inside a shelf, a cupboard or a screen
    const c = cos(p.A), s = sin(p.A), X = x * s - z * c, Z = x * c + z * s + MID; for (const [bx, bz, hx, hz, t = 0, high = 1] of this.tower.kinds[p.kind].info.hard) { if (h > high + 0.12) continue; const ct = cos(t), st = sin(t), dx = X - bx, dz = Z - bz; if (abs(dx * ct - dz * st) < hx + 0.12 && abs(dx * st + dz * ct) < hz + 0.12) return false } return true
  }
  beside(p, a, r) { return (p.data[8] - abs(wrap(a - p.A))) * r >= (this.inRoom ? 0.24 : 0.3 + min(1.2, (r - WALK) * 0.4)) }
  // go: where to, x and z of the world, 0 to 1 long. Returns true when something new began.
  walk(dt, go, run) {
    const { pos } = this, l = hypot(...go), fast = run ? 5.4 : 2.9, k = 1 - exp(-dt * (l > 0.05 ? 9 : 12)); this.v[0] += (go[0] * fast - this.v[0]) * k; this.v[1] += (go[1] * fast - this.v[1]) * k; const s = this.speed = hypot(...this.v), was = [pos.x, pos.z]
    if (s > 0.02) { let nx = pos.x + this.v[0] * dt, nz = pos.z + this.v[1] * dt, tight = false; for (const p of this.stage.people.all) { if (p.floor !== this.floor || p.pet || p.lean || p.you) continue; const dx = nx - p.at.x, dz = nz - p.at.z, d = hypot(dx, dz), room = p.sits ? 0.6 : 0.82 * (1 - 0.44 * (this.press ?? 0)); if (d < room && d > 1e-3) { tight ||= !p.sits; nx = p.at.x + dx / d * room; nz = p.at.z + dz / d * room } } const [x, z] = this.settle(this.floor, nx, nz, WIDE, was); const real = hypot(x - pos.x, z - pos.z) / max(dt, 1e-4); this.press = clamp((this.press ?? 0) + (tight && real < s * 0.4 ? dt * 2.4 : -dt * 1.6), 0, 1); // (between two colleagues one squeezes through)
      pos.x = x; pos.z = z; this.real = real; if (l > 0.05) this.turn += wrap(atan2(this.v[0], this.v[1]) - this.turn) * (1 - exp(-dt * 11)); this.steps += min(s, real) * dt; if (this.steps > 0.78) { this.steps = 0; this.stage.noise?.step(this) } } else this.real = 0
    this.inRoom = typeof this.on === 'object' ? this.on : null
    if (this.jump > 0 || this.rise) { this.rise -= G * 1.6 * dt; this.jump = max(0, this.jump + this.rise * dt); if (!this.jump) { this.rise = 0; this.robot.hop(-0.7); this.stage.noise?.land(this) } }
    const r = this.robot; if (this.busy > 0) this.busy -= dt; else this.act = null; if (this.busy > 0) {} else if (s > 0.35 && this.real > 0.15) r.play(this.load ? 'smackwalk' : 'walk', { speed: clamp(s / 1.75, 0.6, 2.4) }); else r.play(this.load ? 'pongready' : 'idle')
    // moss, steps, a stage: the ground of some rooms is not flat
    { const y = this.ground(pos.x, pos.z); this.up = this.up === undefined ? y : mix(this.up, y, 1 - exp(-dt * 13)) }
    r.at.set(pos.x, pos.y + this.jump + this.up, pos.z); r.group.rotation.set(0, this.turn, 0); r.tiltTo = clamp(wrap(atan2(this.v[0], this.v[1]) - this.turn) * -0.12, -0.12, 0.12) * (s > 0.5 ? 1 : 0)
    if (this.on === 'lift' && !this.lift.busy) { this.mode = 'lift'; this.rideFrom = this.floor; this.v = [0, 0]; r.play('idle'); return 'lift' }
    if (this.on === 'slide') { this.enter(this.floor); return 'slide' }
  }
  // ---- on one's own chair, at work
  sit(at, turn) { this.mode = 'sit'; this.chair = { at: at.clone(), turn, from: this.pos.clone(), t: 0 }; this.v = [0, 0]; this.speed = this.real = 0; this.jump = this.rise = 0; this.robot.hop(0.5); this.feel('happy', 3); this.stage.noise?.hop(this) }
  work(dt) { const c = this.chair, { robot: r } = this, was = c.t; c.t = min(1, c.t + dt / 0.55); r.at.lerpVectors(c.from, c.at, smooth(c.t)); r.at.y += sin(c.t * PI) * 0.32; this.turn += wrap(c.turn - this.turn) * (1 - exp(-dt * 9)); r.group.rotation.set(0, this.turn, 0); r.tiltTo = 0; this.pos.set(r.at.x, this.floor * FH, r.at.z); if (was < 1 && c.t >= 1) { r.hop(-0.7); this.stage.noise?.land(this) } if (this.busy > 0) this.busy -= dt; else { this.act = null; r.play(c.t < 0.7 ? 'idle' : 'type', { speed: 1, fade: 0.2 }) } }
  stand() { const c = this.chair; this.path = { from: [this.pos.x, this.pos.z], to: [c.from.x, c.from.z], t: 0, long: 0.45, f: this.floor }; this.mode = 'path'; this.robot.hop(0.6); this.stage.noise?.hop(this) }
  // on its own way (way.js): running, and flying through the open middle with the pack on its back
  journey(dt) {
    const t = this.trip, { pos, robot: r } = this; t.step(dt); pos.copy(t.at); if (t.turn !== null) this.turn = t.turn; const fly = t.how === 'fly'; if (fly !== this.flies) { this.flies = fly; if (fly) { this.stage.noise?.lighter?.(); r.hop(1) } else { r.hop(-0.8); r.group.quaternion.identity() } } this.speed = t.v; this.floor = clamp(floor((pos.y + 0.9) / FH), 0, this.floors); this.inRoom = t.place ?? null; this.on = t.place ?? 'walk'
    r.at.copy(pos); if (fly) { r.group.rotation.set(0, this.turn, 0); r.group.rotateX(clamp(0.95 - t.climb * 0.75, -0.2, 1.3)) } else { r.group.rotation.set(0, this.turn, 0); this.steps += t.v * dt; if (this.steps > 0.95) { this.steps = 0; this.stage.noise?.step(this) } } r.play(fly ? 'airplane' : 'run', { speed: fly ? 1.1 : clamp(t.v / 3.4, 0.5, 1.8), fade: 0.12 }); r.tiltTo = 0
    if (t.over) { const { to } = this; this.trip = null; this.flies = false; this.mode = 'walk'; this.floor = to.floor; this.up = undefined; pos.y = to.floor * FH; this.v = [0, 0]; const [x, z] = this.settle(to.floor, pos.x, pos.z); pos.x = x; pos.z = z; this.inRoom = typeof this.on === 'object' ? this.on : null; this.face = to.turn; return true }
  }
  hop() { if (this.jump || this.mode !== 'walk') return; this.rise = 4.4; this.jump = 0.001; this.robot.hop(0.6); this.stage.noise?.hop(this) }
  // ---- in the lift: one stands a little to the side and looks out
  ride(dt, face) { const { pos, robot: r, lift } = this, t = 1 - exp(-dt * 6), a = face + 2.35, x = sin(a) * -0.42, z = cos(a) * -0.42; pos.x += (x - pos.x) * t; pos.z += (z - pos.z) * t; pos.y = lift.y + 0.012; this.floor = clamp(round(lift.y / FH), 0, this.floors); this.turn += wrap(face + PI - this.turn) * t; r.at.copy(pos); r.group.rotation.set(0, this.turn, 0); r.play(abs(lift.v) > 5 ? 'cheer' : 'idle'); r.tiltTo = 0 }
  // out of the lift: over the bridge to the walk, by itself
  leave() { const f = this.floor, b = bridgeAngle(f); this.path = { from: [this.pos.x, this.pos.z], to: [-cos(b) * 5.45, -sin(b) * 5.45], t: 0, long: 1.75, f }; this.mode = 'path' }
  follow(dt) { const p = this.path, { pos, robot: r } = this; p.t = min(1, p.t + dt / p.long); const k = p.t, x = mix(p.from[0], p.to[0], k), z = mix(p.from[1], p.to[1], k); this.turn += wrap(atan2(p.to[0] - p.from[0], p.to[1] - p.from[1]) - this.turn) * (1 - exp(-dt * 9)); pos.set(x, p.f * FH, z); r.at.copy(pos); r.group.rotation.set(0, this.turn, 0); r.play('walk', { speed: 1.7 }); if (k >= 1) { this.mode = 'walk'; this.on = 'walk'; this.floor = p.f; this.v = [(p.to[0] - p.from[0]) / p.long, (p.to[1] - p.from[1]) / p.long] } }
  // ---- the slide. s: height on it in metres; it always leads down
  enter(f) { this.mode = 'slide'; this.s = f * FH; this.fast = 1.6; this.lean = 0; this.leanV = 0; this.stop = null; this.rings = this.rings; this.last = f; this.robot.play('sit', { speed: 0.7 }); this.feel('excited'); this.since = 0 }
  // the middle line at the height s: its place, and which way it goes (down)
  static line(s, out = new T.Vector3()) { const a = gateAngle(0) + s / FH * SLIDE.turn; return out.set(-cos(a) * SLIDE.r, s + SLIDE.lift, -sin(a) * SLIDE.r) }
  slide(dt, steer) {
    this.since += dt; const { r: R, bore, turn } = SLIDE, slope = atan2(FH, R * turn), way = hypot(FH, R * turn) / FH; let done = null
    this.fast += (G * sin(slope) * 1.15 - 0.052 * this.fast * this.fast) * dt; const end = this.stop === null ? 0 : this.stop * FH; const left = (this.s - end) * way; if (left < 9) this.fast = min(this.fast, max(1.8, sqrt(max(0, left) * 2 * 6.5))); this.s = max(end, this.s - this.fast * dt / way)
    // pressed to the outer wall by the speed, pulled down by the weight, and one can lean
    const push = this.fast * this.fast * cos(slope) ** 2 / (R + sin(this.lean) * bore) * cos(this.lean) - G * cos(slope) * sin(this.lean) + steer * 26; this.leanV += (push / 0.52 * 0.5 - this.leanV * 4.2) * dt; this.lean = clamp(this.lean + this.leanV * dt, -1.0, 1.55); if (abs(this.lean) >= 1.0 && (this.lean > 1.54 || this.lean < -0.99)) this.leanV *= -0.2
    const a = gateAngle(0) + this.s / FH * turn, c = cos(a), n = sin(a), up = [sin(this.lean) * c, cos(this.lean), sin(this.lean) * n], b = bore - 0.05, q = R + sin(this.lean) * b, y = this.s + SLIDE.lift - cos(this.lean) * b, { robot: r, pos } = this; pos.set(-c * q, y, -n * q)
    // which way it goes: down means the angle gets smaller
    const f = [-n * R * turn, -FH, c * R * turn], l = hypot(...f), F = this.F ??= new T.Vector3(), U = this.U ??= new T.Vector3(), X = this.X ??= new T.Vector3(), M = this.M ??= new T.Matrix4(); F.set(f[0] / l, f[1] / l, f[2] / l); U.set(...up); X.crossVectors(U, F).normalize(); U.crossVectors(F, X).normalize(); M.makeBasis(X, U, F); r.at.copy(pos); r.group.quaternion.setFromRotationMatrix(M); this.a = a
    const at = floor((this.s - 0.75) / FH) + 1; if (at < this.last) { this.last = at; done = 'ring' } this.floor = clamp(round(this.s / FH), 0, this.floors); r.play(this.fast > 6 ? 'cheer' : 'sit', { speed: this.fast > 6 ? 1.3 : 0.7 }); r.tiltTo = clamp(-steer * 0.25, -0.3, 0.3)
    if (this.s <= end + 0.02) { this.floor = round(end / FH); const g = gateAngle(this.floor); this.leap = { from: pos.clone(), to: new T.Vector3(-cos(g) * 5.5, this.floor * FH, -sin(g) * 5.5), t: 0, long: 0.62 }; this.mode = 'leap'; return 'out' }
    return done
  }
  get ending() { return this.s / FH < 1.4 }
  // the hop from the slide to the walk
  land(dt) { const p = this.leap, { robot: r, pos } = this; p.t = min(1, p.t + dt / p.long); pos.lerpVectors(p.from, p.to, p.t); const h = sin(p.t * PI) * 0.55; this.turn = atan2(p.to.x - p.from.x, p.to.z - p.from.z); r.group.rotation.set(0, this.turn, 0); r.at.set(pos.x, pos.y + h, pos.z); r.play('cheer'); if (p.t >= 1) { this.mode = 'walk'; this.on = 'walk'; pos.y = this.floor * FH; this.v = [0, 0]; r.hop(-1); this.stage.noise?.land(this); r.play('cheer', { loop: false, then: 'idle', again: true }); this.busy = 0.9; this.feel('joy', 3); return true } }
}
export { OPEN, SIT, RAIL, SEG, KINDS, clamp, mix, smooth, wrap }
