// SPDX-License-Identifier: Apache-2.0
// What never stands still in the shops: a propeller and the wind of the tunnel, a hamster in its wheel, eggs that dream, parcels on a
// belt with an arm that looks at them and a drone that takes them away, a bag that swings when you walk into it, wheels, a clock that is
// right, a gripper that tries its luck, and an abacus that shows how many coins you have.
//   alive.draw(shop, dt, camera)       in every frame while the shop is in the picture        alive.rest(shop)  when it no longer is
// Every shop keeps what it knows in shop.life. The show of a purchase (market-shows.js) takes over single parts of it: life.wind, life.hatch,
// life.drone … Nothing in here knows what a purchase is.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { ranking, ranks } from '../screens/sums.js'
import { FH, SLIDE, bridgeAngle, gateAngle } from './plan.js'
import { PLATES } from './prints.js'
const { sin, cos, PI, abs, max, min, exp, hypot, atan2, acos, floor, round, sqrt } = Math, TAU = PI * 2, Y = new T.Vector3(0, 1, 0), X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), V = new T.Vector3(), W = new T.Vector3(), Q = new T.Quaternion(), QA = new T.Quaternion(), QB = new T.Quaternion(), clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }, near = (dt, fast) => 1 - exp(-dt * fast), die = n => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - floor(x) }
const rgb = h => new T.Color(h).toArray(), wrap = a => a - floor(a / TAU + 0.5) * TAU, DYES = ['#ff6f5e', '#ffc23d', '#3fb8a8', '#5a8dee', '#b57cf0', '#ff9ac6'].map(rgb), EGGS = ['#a8e0c8', '#ffd9a0', '#d9b8f5'].map(rgb), CARD = [rgb('#c23a2f'), rgb('#2f6fb0')], BEADS = ['#d9472b', '#e8862a', '#f2b632', '#4fae6a', '#2f9fae', '#4a6fd0', '#8a5cc8'].map(rgb)
export class Alive {
  constructor(market) { this.market = market; this.stage = market.stage; this.t = 0 }
  get bells() { return this.market.shows.bells }
  draw(s, dt, camera) { this.camera = camera; const f = this[s.id]; if (f) { s.life ??= { t: 0 }; s.life.t += dt; s.life.seen = true; f.call(this, s, s.life, dt, s.info) } }
  rest(s) { if (!s.life?.seen) return; s.life.seen = false; for (const b of Object.values(s.life.pets ?? {})) this.stage.items.pets.leave(b) }
  // a thing in the room: at x, y, z, turned by t (0 looks to the open middle), then by q in its own frame
  put(s, name, x, y, z, t = 0, q = null, more = {}) { QB.setFromAxisAngle(Y, s.turn(t)); if (q) QB.multiply(q); this.market.things.put(name, { at: s.point(x, y, z, V), q: QB, room: s.room, ...more }, this.camera) }
  // where I am, in the frame of the room, or null
  me(s) { const { game } = this.stage, { me } = game; if (game.mode !== 'me' || me.floor !== s.place.floor) return null; const p = s.place, c = cos(p.A), n = sin(p.A), x = me.pos.x * n - me.pos.z * c, z = me.pos.x * c + me.pos.z * n + 11; return abs(x) < 6 && z > -5 && z < 6 ? [x, z] : null }
  // ---- HATTERY: a gun with a temper. at rest it looks around; `aim`: { turn, rise } where it should look, `kick`: how far it was thrown back
  hats(s, L, dt, { cannon: c }) {
    if (!c) return; const a = L.aim ?? { turn: c.turn + 0.3 * sin(L.t * 0.31) * sin(L.t * 0.13 + 1), rise: 0.62 + 0.14 * sin(L.t * 0.42) }, k = near(dt, L.aim ? 7 : 1.6); L.turn = (L.turn ?? c.turn) + (a.turn - (L.turn ?? c.turn)) * k; L.rise = (L.rise ?? 0.6) + (a.rise - (L.rise ?? 0.6)) * k
    L.vk = ((L.vk ?? 0) - (L.kick ?? 0) * 190 * dt) * exp(-dt * 11); L.kick = (L.kick ?? 0) + L.vk * dt; const back = -0.34 * (L.kick ?? 0), sx = sin(L.turn) * back, sz = cos(L.turn) * back, fat = 1 + (L.fat ?? 0)
    this.put(s, 'carriage', c.x + sx, c.y, c.z + sz, L.turn); this.put(s, 'cannon', c.x + sx, c.y, c.z + sz, L.turn, QA.setFromAxisAngle(X, -L.rise - 0.25 * (L.kick ?? 0)), { size: fat })
  }
  // where its mouth is, and the way it looks
  muzzle(s, out, far = 0.62) { const { cannon: c } = s.info, L = s.life, b = -0.34 * (L.kick ?? 0), r = cos(L.rise) * far + b; return s.point(c.x + sin(L.turn) * r, c.y + sin(L.rise) * far, c.z + cos(L.turn) * r, out) }
  fuse(s, out) { return this.muzzle(s, out, -0.36) }
  // ---- WINGS & CAPES. wind: 0 calm, 1 a storm in the tunnel (want: where it goes)
  wings(s, L, dt, { prop: o, tunnel: t }) {
    // whoever steps in gets a light wind
    const m = this.me(s), inside = m && hypot(m[0] - t.x, m[1] - t.z) < 0.85; L.wind = (L.wind ?? 0) + ((L.want ?? (inside ? 0.4 : 0)) - (L.wind ?? 0)) * near(dt, 1.9); L.spin = ((L.spin ?? 0) + dt * (0.8 + 23 * L.wind)) % TAU; L.run = (L.run ?? 0) + dt * (0.35 + 1.5 * L.wind); this.put(s, 'prop', o.x, o.y, o.z, o.turn, QA.setFromAxisAngle(Z, L.spin), { size: o.r / 0.95 })
    this.put(s, 'tunnel', t.x, t.y, t.z, 0, null, { far: 26 }); if (L.wind > 0.03) for (let i = 0; i < (phone ? 14 : 26); i++) { const p = (die(i) + L.run * (0.8 + 0.4 * die(i + 50))) % 1, a = i * 2.4 + L.run * 1.1, r = 0.22 + 0.74 * sqrt(die(i + 9)); this.put(s, 'streak', t.x + sin(a) * r, t.y + 0.2 + p * 2.2, t.z + cos(a) * r, 0, null, { size: (0.6 + die(i + 3)) * sin(PI * p) * min(1, L.wind * 1.6), far: 14 }) }
  }
  // ---- PET MEADOW. hatch: the number of the egg that the show has now
  petshop(s, L, dt, { wheel: w, nest: n }) {
    const { items } = this.stage, { pets } = items, P = L.pets ??= {}
    // the hamster runs, gets tired, looks at you, runs again
    const c = L.t % 15, runs = c < 10 ? 2.3 * min(1, (10 - c) * 0.9) : 0; L.v = (L.v ?? 0) + (runs - (L.v ?? 0)) * near(dt, 2.2); L.spin = ((L.spin ?? 0) - L.v * dt / w.r) % TAU; this.put(s, 'wheel', w.x, w.y, w.z, w.turn, QA.setFromAxisAngle(Z, L.spin), { dye: DYES[0] })
    if (pets.herd) { const b = P.wheel ??= this.pet('hamster', 'wheel'), far = s.point(w.x, w.y, w.z, V).distanceTo(this.camera.position); if (far < (phone ? 9 : 16)) { b.at.copy(s.point(w.x, w.y - w.r + 0.035, w.z, W)); b.turn = s.turn(w.turn) + PI / 2; b.v = L.v; b.pose = L.v > 0.3 ? 'stand' : 'sit'; b.sees = L.v < 0.2 && far < 5 ? (b.eye ??= new T.Vector3()).copy(this.camera.position) : null; this.live(b, s, dt) } else if (b.row >= 0) pets.leave(b) }
    // three eggs under glass: now and then one of them dreams
    for (let i = 0; i < 3; i++) { if (L.hatch === i) continue; const a = i / 3 * TAU + 0.5, q = (L.t * 0.13 + i / 3) % 1, k = q < 0.12 ? sin(q / 0.12 * PI) * sin(L.t * 31) * 0.17 : 0; this.egg(s, L, n.x + sin(a) * 0.19, n.y + 0.02, n.z + cos(a) * 0.19, i, k) } if (L.hatch === undefined || L.lid !== 0) this.put(s, 'dome', n.x, n.y + (L.lid === undefined ? 0 : 0.9 * (1 - L.lid)), n.z, 0, null, { size: n.r / 0.5 * (L.lid ?? 1), far: 18 })
  }
  egg(s, L, x, y, z, i, k = 0, up = 0, size = 1) { QA.setFromAxisAngle(Z, k); this.put(s, 'egglow', x, y, z, i, QA, { dye: EGGS[i], size }); this.put(s, 'eggtop', x, y + up, z, i, QA, { dye: EGGS[i], size }) }
  // an animal that belongs to nobody (pets.js draws it); I say where it is and how fast it runs
  pet(name, key) { const b = this.stage.items.pets.make(name, key); b.act = 'show'; b.fresh = false; return b }
  live(b, s, dt, size = 1) { const { pets } = this.stage.items; b.place = s?.place ?? null; b.floor = s ? s.place.floor : b.floor; pets.where(b); pets.draw(b, dt, this.camera, size) }
  // ---- DESK DEPOT
  depot(s, L, dt, { belt, arm, pad }) {
    if (!L.long) { const l = belt.line; L.at = [0]; for (let i = 1; i < l.length; i++) L.at.push(L.at[i - 1] + hypot(l[i][0] - l[i - 1][0], l[i][2] - l[i - 1][2])); L.long = L.at.at(-1); L.n = 0; L.list = [2.62, 1.9, 1.2, 0.5].map(at => this.parcel(L, at)); L.look = { state: 'rest', t: 0, wait: 3 }; L.pick = L.at[12] }
    // the belt: whoever is first waits at the end, the others behind it. While the arm looks at one of them everything stands
    const { look, list } = L, stop = look.state !== 'rest'; let end = L.long - 0.16; for (const p of list) { const was = p.at; if (!stop) p.at = min(end, p.at + dt * 0.36); p.v = (p.at - was) / max(dt, 1e-3); p.size = min(1, p.size + dt * 3); end = min(end, p.at - 0.5) } if (list.length < 9 && (list.at(-1)?.at ?? 9) > 0.55 + 0.35 * die(L.n)) list.push(this.parcel(L, 0.02))
    for (const p of list) if (p !== look.p) { const [x, y, z, t] = this.along(L, belt.line, p.at); this.put(s, 'parcel', x, y, z, t + p.turn, QA.setFromAxisAngle(X, p.v ? 0.006 * sin(L.t * 23 + p.id) : 0), { dye: p.dye, size: 0.92 * p.size }) }
    this.robotArm(s, L, dt, arm, belt); this.drone(s, L, dt, pad, belt)
  }
  parcel(L, at) { const id = L.n++; return { id, at, dye: DYES[id * 7 % 6], turn: (die(id) - 0.5) * 0.3, size: at < 0.1 ? 0.01 : 1 } }
  // [x, y, z, turn] at s metres of the belt
  along(L, line, at) { let i = 1; while (i < line.length - 1 && L.at[i] < at) i++; const a = line[i - 1], b = line[i], k = clamp((at - L.at[i - 1]) / (L.at[i] - L.at[i - 1] || 1), 0, 1); return [mix(a[0], b[0], k), a[1] + 0.012, mix(a[2], b[2], k), atan2(b[0] - a[0], b[2] - a[2])] }
  // it takes a parcel, holds it to where its ear would be, shakes it and puts it back
  robotArm(s, L, dt, o, belt) {
    const { look } = L, K = 1.27, y0 = o.y + 0.38 * K, [px, py, pz] = this.along(L, belt.line, L.pick), top = py + 0.276, REST = [o.x + 0.75, o.y + 1.45, o.z + 0.85], T_ = look.to ??= [...REST]; look.t += dt; let goal = REST, turn = 0, tilt = 0
    if (look.state === 'rest') { goal = [REST[0] + 0.12 * sin(L.t * 0.7), REST[1] + 0.07 * sin(L.t * 1.1), REST[2] + 0.1 * cos(L.t * 0.6)]; if (look.t > look.wait) { const p = L.list.find(p => abs(p.at - L.pick) < 0.03 && p.size === 1); if (p) { look.p = p; p.at = L.pick; look.state = 'reach'; look.t = 0; this.bells.servo(s.point(o.x, 1.2, o.z, W)) } } }
    const p = look.p; let hold = null; if (look.state === 'reach') { goal = [px, top + 0.14, pz]; const [x, y, z, t] = this.along(L, belt.line, L.pick); hold = [x, y, z, t + p.turn]; if (look.t > 0.9) { look.state = 'up'; look.t = 0; this.bells.servo(s.point(o.x, 1.2, o.z, W), 1.3) } }
    else if (look.state === 'up') { const k = soft(look.t / 0.8); goal = [mix(px, o.x + 0.95, k), top + 0.14 + 0.62 * k, mix(pz, o.z + 0.9, k)]; if (look.t > 0.95) { look.state = 'shake'; look.t = 0 } }
    else if (look.state === 'shake') { goal = [o.x + 0.95, top + 0.76, o.z + 0.9]; const w = look.t; turn = 1.6 * soft(w / 0.5) * (1 - soft((w - 1.7) / 0.5)); const r = w > 0.6 && w < 1.5 ? 1 : 0; tilt = r * 0.24 * sin(w * 27); if (r && floor(w * 5) !== look.beat) { look.beat = floor(w * 5); this.bells.rattle(s.point(o.x, 1.2, o.z, W)) } if (w > 2.2) { look.state = 'down'; look.t = 0; this.bells.servo(s.point(o.x, 1.2, o.z, W), 0.8) } }
    else if (look.state === 'down') { const k = soft(look.t / 0.8); goal = [mix(o.x + 0.95, px, k), top + 0.76 - 0.62 * k, mix(o.z + 0.9, pz, k)]; if (look.t > 0.95) { look.state = 'rest'; look.t = 0; look.wait = 9 + 7 * die(L.t); look.p = null } }
    for (let i = 0; i < 3; i++) T_[i] += (goal[i] - T_[i]) * near(dt, look.state === 'rest' ? 3 : 9)
    // two beams that reach the point: the elbow is above
    const dx = T_[0] - o.x, dz = T_[2] - o.z, d = hypot(dx, dz), h = T_[1] - y0, A = 0.78 * K, B = 0.66 * K, D = clamp(hypot(d, h), 0.3, (A + B) * 0.998), base = atan2(dx, dz), rise = atan2(h, d), a = rise + acos(clamp((A * A + D * D - B * B) / (2 * A * D), -1, 1)), ex = cos(a) * A, ey = sin(a) * A, b = atan2(h - ey, d - ex), S = sin(base), C = cos(base), put = (n, x, y, z, q) => this.put(s, n, x, y, z, base, q, { size: K })
    put('armfoot', o.x, o.y, o.z, null); put('armlow', o.x, y0, o.z, QA.setFromAxisAngle(X, PI / 2 - a)); put('armtop', o.x + S * ex, y0 + ey, o.z + C * ex, QA.setFromAxisAngle(X, PI / 2 - b)); const gy = y0 + h - 0.07 * K; put('grip', o.x + S * d, gy, o.z + C * d, QA.setFromAxisAngle(Y, turn));
    if (p && look.state !== 'reach') { const [, , , t] = this.along(L, belt.line, L.pick), low = 0.276 + 0.04; this.put(s, 'parcel', o.x + S * d - sin(tilt) * 0.1, gy - 0.075 - low, o.z + C * d, t + p.turn + turn * 1.1, QA.setFromAxisAngle(Z, tilt), { dye: p.dye, size: 0.92 }) } else if (hold) this.put(s, 'parcel', hold[0], hold[1], hold[2], hold[3], null, { dye: p.dye, size: 0.92 })
  }
  // the drone: sleeps on its pad, takes the first parcel, and off it goes, out over the walk and up through the open middle
  drone(s, L, dt, pad, belt) {
    const D = L.fly ??= { state: 'pad', t: 0, wait: 6, at: [pad.x, pad.y + 0.165, pad.z], turn: 0, spin: 0, rev: 0, lean: 0, eyes: 1 }; if (D.taken) return; D.t += dt; const home = [pad.x, pad.y + 0.165, pad.z], first = L.list[0], ready = first && first.at > L.long - 0.17, [ex, ey, ez] = this.along(L, belt.line, L.long - 0.16), up = ey + 0.276 + 0.155, o = this.shaft(s), tall = min(15, (this.stage.tower.floors - s.place.floor) * FH - 2.4), mid = (R, y) => [sin(o) * R, y, 11 - cos(o) * R], GO = [[ex, up, ez], [ex, 1.75, ez + 0.1], [1.5, 1.95, 4.2], mid(4.9, 2.0), mid(3.2, 2.2), mid(2.1, 2.1 + 0.3 * tall), mid(2.1, tall)]
    const way = (l, k) => { const n = l.length - 1, u = clamp(k, 0, 1) * n, i = min(n - 1, floor(u)), t = u - i, p = [l[max(0, i - 1)], l[i], l[i + 1], l[min(n, i + 2)]]; return [0, 1, 2].map(j => 0.5 * (2 * p[1][j] + (p[2][j] - p[0][j]) * t + (2 * p[0][j] - 5 * p[1][j] + 4 * p[2][j] - p[3][j]) * t * t + (3 * p[1][j] - p[0][j] - 3 * p[2][j] + p[3][j]) * t * t * t)) }, was = D.at; let at = home, runs = 1
    if (D.state === 'pad') { runs = 0; if (D.t > D.wait - 0.9 && ready && D.t > 0.5) { runs = 1; if (!D.woke) { D.woke = true; D.t = D.wait - 0.9; this.bells.rotors(s.point(pad.x, 1, pad.z, W), 2.4) } if (D.t > D.wait) { D.state = 'take'; D.t = 0 } } }
    if (D.state === 'take') { const k = D.t / 1.9; at = way([home, [pad.x, 1.55, pad.z], [ex, 1.5, ez], [ex, up, ez]], soft(k)); if (k >= 1 && ready) { D.box = first; L.list.shift(); D.state = 'go'; D.t = 0; this.bells.whoosh(s.point(...at, W), 0.8) } }
    if (D.state === 'go') { const k = D.t / 5.2; at = way(GO, k * k * (1.6 - 0.6 * k)); if (k >= 1) { D.state = 'away'; D.t = 0; D.box = null; D.wait = 5 + 6 * die(L.t) } } if (D.state === 'away') { if (D.t > D.wait) { D.state = 'back'; D.t = 0 } return } if (D.state === 'back') { const k = D.t / 4.6; at = way([...GO.slice(2).reverse(), [pad.x, 1.4, pad.z], home], 1 - (1 - min(1, k)) ** 1.5); if (k >= 1) { D.state = 'pad'; D.t = 0; D.woke = false; D.wait = 9 + 10 * die(L.t + 3) } }
    const vx = (at[0] - was[0]) / max(dt, 1e-3), vz = (at[2] - was[2]) / max(dt, 1e-3), v = hypot(vx, vz); D.at = at; if (v > 0.25 && D.state !== 'pad') D.turn += (a => a - round(a / TAU) * TAU)(atan2(vx, vz) - D.turn) * near(dt, 4); else if (D.state === 'pad') D.turn += (a => a - round(a / TAU) * TAU)(0.35 * sin(L.t * 0.4) - D.turn) * near(dt, 2); D.lean += (min(0.35, v * 0.09) - D.lean) * near(dt, 5)
    this.flying(s, dt, D, at, D.turn, D.lean, runs, D.box, D.state === 'go' ? 1 - soft((D.t / 5.2 - 0.86) / 0.14) + 0.01 : D.state === 'back' ? soft(D.t / 0.6) + 0.01 : 1)
  }
  // the way up through the open middle before a shop: how far to its side no bridge of the next floors and not the slide is in the way
  shaft(s) {
    if (s.shaft !== undefined) return s.shaft; const { floor: f, A } = s.place, { floors } = this.stage.tower, tube = gateAngle(f) + SLIDE.turn * 0.55; let best = 0, most = -1; for (const o of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6, 0.8, -0.8]) { let room = abs(wrap(tube - A - o)) * 1.6; for (let i = 1; i <= 4; i++) if (f + i <= floors) room = min(room, abs(wrap(bridgeAngle(f + i) - A - o))); if (room > 0.62) return s.shaft = o; if (room > most) { most = room; best = o } } return s.shaft = best
  }
  // a drone somewhere: its four rotors, and a parcel under it. at in the frame of the room
  flying(s, dt, D, at, turn, lean, runs = 1, box = null, size = 1) {
    D.rev += (runs - D.rev) * near(dt, 3.5); D.spin = (D.spin + dt * (2 + 38 * D.rev) * D.rev) % TAU; const y = at[1] + 0.012 * D.rev * sin(this.market.t * 7), q = (D.q ??= new T.Quaternion()).setFromAxisAngle(Y, s.turn(turn)).multiply(QA.setFromAxisAngle(X, lean)), c = (D.c ??= new T.Vector3()).copy(s.point(at[0], y, at[2], V)), { things } = this.market
    things.put('drone', { at: c, q, room: s.room, size, far: 60 }, this.camera); for (const [x, z, w] of [[-1, -1, 1], [1, -1, -1], [1, 1, 1], [-1, 1, -1]]) { const p = W.set(x * 0.31, 0.105, z * 0.31).multiplyScalar(size).applyQuaternion(q).add(c); if (D.rev > 0.55) things.put('whirl', { at: p, q, room: s.room, size, far: 18 }, this.camera); things.put('rotor', { at: p, q: QB.copy(q).multiply(QA.setFromAxisAngle(Y, D.spin * w + x)), room: s.room, size, far: 16 }, this.camera) }
    if (box) things.put('parcel', { at: W.set(0, -0.155 - 0.276 * (box.size ?? 1), -lean * 0.2).multiplyScalar(size).applyQuaternion(q).add(c), q, dye: box.dye, size: 0.92 * size * (box.size ?? 1), room: s.room, far: 60 }, this.camera)
  }
  // ---- SMACK BAR. strike: { v } the slide flies up; what swings gets out of your way
  smackbar(s, L, dt, { striker: k, bag, dummy: d }) {
    const m = this.me(s), g = 9.8; L.puck = L.puck ?? 0; if (L.puck > 0 || L.pv) { L.pv = (L.pv ?? 0) - 7.5 * dt; L.puck += L.pv * dt; if (L.puck >= k.high && L.pv > 0) { L.puck = k.high; L.pv = -0.6; L.rung = 1; this.bells.gong(s.point(k.bell.x, k.bell.y, k.bell.z, W)); this.stage.bits?.burst({ at: s.point(k.bell.x, k.bell.y, k.bell.z + 0.1, W), kind: 'star', n: 18, fast: 2.4, up: 1.6, long: 1 }) } if (L.puck <= 0) { L.puck = 0; L.pv = L.pv < -1.4 ? -L.pv * 0.22 : 0 } } L.rung = max(0, (L.rung ?? 0) - dt * 0.7)
    const f = 0.085; this.put(s, 'puck', k.x + sin(k.turn) * f, k.y + 0.1 + L.puck, k.z + cos(k.turn) * f, k.turn); this.put(s, 'gong', k.bell.x, k.bell.y, k.bell.z, k.turn, QA.setFromAxisAngle(X, 0.16 * L.rung * sin(L.t * 41)))
    // the bag: a pendulum with somebody in the way
    const B = L.bag ??= { x: 0.02, z: 0, vx: 0, vz: 0, w: 0 }, reach = 1.32; if (m) { const bx = bag.x + B.x * reach - m[0], bz = bag.z + B.z * reach - m[1], l = hypot(bx, bz), in_ = 0.6 - l; if (in_ > 0) { const n = l || 1; B.vx += bx / n * in_ * 34 * dt; B.vz += bz / n * in_ * 34 * dt; if (!B.hit && in_ > 0.05) { B.hit = true; this.bells.thud(s.point(bag.x, 1.2, bag.z, W)) } } else if (in_ < -0.12) B.hit = false } B.vx += (-g / reach * B.x - 0.5 * B.vx) * dt; B.vz += (-g / reach * B.z - 0.5 * B.vz) * dt; B.x = clamp(B.x + B.vx * dt, -0.7, 0.7); B.z = clamp(B.z + B.vz * dt, -0.7, 0.7); B.w += dt * 0.15 * sin(L.t * 0.3); Q.setFromUnitVectors(Y, V.set(-B.x, 1, -B.z).normalize()); this.put(s, 'bag', bag.x, bag.y, bag.z, 0, QA.copy(Q).multiply(QB.setFromAxisAngle(Y, B.w)))
    // the dummy on its spring
    const D = L.dummy ??= { x: 0, z: 0, vx: 0, vz: 0 }; if (m) { const dx = d.x + D.x * 0.8 - m[0], dz = d.z + D.z * 0.8 - m[1], l = hypot(dx, dz), in_ = 0.62 - l; if (in_ > 0) { const n = l || 1; D.vx += dx / n * in_ * 60 * dt; D.vz += dz / n * in_ * 60 * dt; if (!D.hit && in_ > 0.04) { D.hit = true; this.bells.boing(s.point(d.x, 1, d.z, W)) } } else if (in_ < -0.12) D.hit = false } D.vx += (-90 * D.x - 2.1 * D.vx) * dt; D.vz += (-90 * D.z - 2.1 * D.vz) * dt; D.x += D.vx * dt; D.z += D.vz * dt; this.put(s, 'coil', d.x, d.y, d.z, d.turn); this.put(s, 'dummy', d.x + D.x * 0.18, d.y, d.z + D.z * 0.18, d.turn, QA.setFromUnitVectors(Y, V.set(D.x, 1, D.z).normalize()), { dye: CARD[0] })
  }
  // ---- WORKSHOP
  workshop(s, L, dt, { clock: c, gears, funnel: f, count }) {
    const { link } = this.stage, { market } = this; L.fast = max(1, (L.fast ?? 1) - dt * 2.2); L.spin = ((L.spin ?? 0) + dt * 0.55 * L.fast) % (TAU * 60)
    // wheels that touch: the first of each wall drives the others, tooth into gap
    for (let i = 0; i < gears.length; i++) { const o = gears[i], a = gears[i < 3 ? 0 : 3]; let t = L.spin * (i < 3 ? 1 : -0.8); if (o !== a) { const phi = L['g' + i] ??= atan2(o.y - a.y, ((o.x - a.x) * cos(o.turn) - (o.z - a.z) * sin(o.turn))); t = -t * a.n / o.n + phi + PI + phi * a.n / o.n - PI / o.n } this.put(s, 'gear' + o.n, o.x, o.y, o.z, o.turn, QA.setFromAxisAngle(Z, t), { size: o.r }) }
    // the time of the office
    const now = (link?.now ?? Date.now()) / 1000 + (link?.feed?.office?.utc_offset_minutes ?? -new Date().getTimezoneOffset()) * 60, day = ((now % 86400) + 86400) % 86400, sec = day % 60, jump = floor(sec) + min(1, (sec % 1) * 9) - 1; this.put(s, 'hourhand', c.x, c.y, c.z, c.turn, QA.setFromAxisAngle(Z, -day / 43200 * TAU), { size: c.r / 0.37 }); this.put(s, 'minutehand', c.x, c.y, c.z, c.turn, QA.setFromAxisAngle(Z, -day / 3600 * TAU), { size: c.r / 0.37 }); this.put(s, 'secondhand', c.x, c.y, c.z, c.turn, QA.setFromAxisAngle(Z, -jump / 60 * TAU), { size: c.r / 0.37, far: 9 })
    // a funnel of glass for the coins of all, the jar below, and how many there are
    const all = s.entries.reduce((a, e) => a + (e.data.funded ?? 0), 0), goal = s.entries.reduce((a, e) => a + (e.data.goal ?? 0), 0) || 1; L.since = (L.since ?? 9) + dt; if (L.sum !== all) { L.old = L.sum ?? all; L.sum = all; L.since = L.old === all ? 9 : 0 } if (L.keep > 0 && (L.keep -= dt) <= 0) { L.have = L.part = L.show = undefined } const have = L.have === undefined ? all : L.have; L.level = (L.level ?? min(1, all / goal * 2.2)) + (min(1, have / goal * 2.2) - (L.level ?? 0)) * near(dt, 2); this.put(s, 'funnelrim', f.x, f.top, f.z); this.put(s, 'funnel', f.x, f.top, f.z, 0, null, { far: 22 }); this.put(s, 'jar', f.x, f.jar.y, f.z, 0, null, { far: 20 })
    const high = 0.52 * sqrt(L.level); if (have > 0) for (let i = 0; i < 6 && i * 0.095 <= high; i++) this.put(s, 'heap', f.x, f.jar.y + 0.012 + min(i * 0.095, high), f.z, i * 1.9, null, { size: 0.97 }); if (!s.closed) { this.dream(s, L, dt, s.info); const n = round(have), key = 'count ' + n; market.prints.put('panel', { at: s.point(count.x, count.y, count.z, V), q: Q.setFromAxisAngle(Y, s.turn(count.turn)), room: s.room, glow: 0.9, key, draw: PLATES.count(n) }, this.camera) }
  }
  // over the round table stands what the office saves for: real as far as the coins reach, above that a ghost of light
  dream(s, L, dt, { holo: h }) {
    const { items } = this.stage, near_ = this.market.near?.q, l = s.entries, left = l.filter(e => !e.data.done), of = e => e.data.done ? 1 : clamp((e.data.funded ?? 0) / (e.data.goal || 1), 0, 0.97); if (!l.length) return; let e = l.find(e => e.id === L.show) ?? (near_?.e?.kind === 'upgrade' && s.shelves.includes(near_) ? near_.e : null) ?? left.reduce((a, b) => !a || of(b) > of(a) ? b : a, null) ?? l[floor(L.t / 12) % l.length]
    if (L.dream !== e) { L.gone = (L.gone ?? 1) + dt * 4; if (L.gone >= 1) { L.dream = e; L.now = L.part ?? of(e); L.gone = 1 } } if (L.dream === e) L.gone = max(0, (L.gone ?? 1) - dt * 2.4); e = L.dream; if (!e) return
    const to = L.part ?? of(e); L.now += (to - L.now) * near(dt, 2.2); const z = items.size(e.id), size = min(1.12 / max(z.w, z.d, 0.2), 1.05 / max(z.h, 0.2)) * (1 - 0.95 * soft(L.gone)), y = h.y + 0.16, at = s.point(h.x, y - z.lo[1] * size, h.z, W); L.spin2 = ((L.spin2 ?? 0) + dt * 0.45) % TAU; const turn = L.spin2, cx = (z.lo[0] + z.hi[0]) / 2 * size, cz = (z.lo[2] + z.hi[2]) / 2 * size; at.x -= cx * cos(turn) + cz * sin(turn); at.z -= -cx * sin(turn) + cz * cos(turn)
    items.add(e.id, { at, turn, size, place: s.place, built: L.now > 0.985 ? 1 : max(0.01, L.now), spot: false }, this.camera); this.market.beams.put({ at: s.point(h.x, h.y - 0.35, h.z, V), to: s.point(h.x, h.y + 1.35, h.z, W), wide: 0.95, colour: '#4fb8ff', loud: 0.1 + 0.02 * sin(L.t * 9), room: s.room })
  }
  // ---- CARD GALLERY: a machine that tries its luck. grip: { x, z, down, shut, pod } when the show has it
  gallery(s, L, dt, { gripper: m }) {
    const N = phone ? 16 : 26, H = m.y + m.high - 0.05; if (!L.pods) { L.pods = []; for (let i = 0; i < N; i++) { const low = i < N * 0.62, a = i * 2.39996, r = (low ? 0.42 : 0.27) * sqrt((low ? i + 0.5 : i - N * 0.62 + 0.5) / (low ? N * 0.62 : N * 0.38)), x = clamp(cos(a) * r, -0.38, 0.38), z = clamp(sin(a) * r, -0.33, 0.33); L.pods.push({ x, y: low ? 0.125 : 0.29, z, dye: DYES[i * 5 % 6], a: i * 1.7, b: (die(i) - 0.5) * 1.6 }) } }
    const G = L.grip ??= { x: 0, z: 0, down: 0, shut: 0.25, t: 0, state: 'roam', to: [0.2, -0.1] }; if (!L.taken) this.tries(s, L, G, dt)
    for (const p of L.pods) { if (p === G.pod) continue; if (p.fall) { p.v = (p.v ?? 0) + 7 * dt; p.y = max(p.rest, p.y - p.v * dt); if (p.y === p.rest) { p.fall = false; p.v = 0; this.bells.clack(s.point(m.x, m.y + p.y, m.z, W)) } } this.pod(s, m.x + p.x, m.y + p.y, m.z + p.z, p) }
    const y = H - 0.1 - G.down; this.put(s, 'crab', m.x + G.x, H - 0.045, m.z + G.z); for (let i = 0; i < 9 && i * 0.1 < G.down + 0.06; i++) this.put(s, 'link', m.x + G.x, max(y + 0.1, H - i * 0.1), m.z + G.z, 0, null, { far: 9 }); this.put(s, 'palm', m.x + G.x, y, m.z + G.z, G.t * 0.2); for (let i = 0; i < 3; i++) this.put(s, 'finger', m.x + G.x, y, m.z + G.z, G.t * 0.2 + i / 3 * TAU, QA.setFromAxisAngle(X, mix(-0.62, 0.06, G.shut))); if (G.pod) this.pod(s, m.x + G.x, y - 0.13, m.z + G.z, G.pod, true)
    this.put(s, 'tank', m.x, m.y, m.z, m.turn, null, { far: 22 })
  }
  pod(s, x, y, z, p, still = false) { QA.setFromAxisAngle(Y, p.a).multiply(QB.setFromAxisAngle(X, still ? 0.1 : p.b)); const q = (p.q ??= new T.Quaternion()).copy(QA); this.put(s, 'pod', x, y, z, 0, q, { dye: p.dye, size: p.size ?? 1 }); this.put(s, 'lid', x, y, z, 0, q, { size: p.size ?? 1, far: 9 }) }
  // it roams, thinks, goes down, takes one, and loses it on the way up
  tries(s, L, G, dt) {
    G.t += dt; const go = (x, z, v = 0.32) => { const dx = x - G.x, dz = z - G.z, l = hypot(dx, dz), k = min(1, v * dt / (l || 1)); G.x += dx * k; G.z += dz * k; return l < 0.012 }; const DOWN = m => 1.0 - m
    if (G.state === 'roam') { G.shut += (0.25 - G.shut) * near(dt, 4); if (go(...G.to)) { G.n = (G.n ?? 0) + 1; if (G.n % 4 === 0) { const l = L.pods.filter(p => p.y > 0.2 && !p.fall); G.want = l[floor(die(G.t) * l.length)] ?? L.pods[0]; G.state = 'aim' } else { G.to = [(die(G.t) - 0.5) * 0.72, (die(G.t + 5) - 0.5) * 0.6] } } }
    else if (G.state === 'aim') { if (go(G.want.x, G.want.z, 0.25)) { G.state = 'down'; G.s = 0 } } else if (G.state === 'down') { G.s += dt; G.shut += (0 - G.shut) * near(dt, 5); const to = DOWN(G.want.y); G.down = min(to, G.down + dt * 0.5); if (G.down >= to && G.s > 0.4) { G.state = 'shut'; G.s = 0 } }
    else if (G.state === 'shut') { G.s += dt; G.shut += (0.72 - G.shut) * near(dt, 7); if (G.s > 0.5) { G.state = 'up'; G.pod = G.want; G.s = 0 } } else if (G.state === 'up') { G.s += dt; G.down = max(0, G.down - dt * 0.42); if (G.pod && (G.down < 0.3 || G.s > 1.1)) { const p = G.pod; p.y = 1.22 - 0.05 - 0.1 - G.down - 0.13; p.rest = 0.29; p.fall = true; p.v = 0; G.pod = null; G.shut = 0.3 } if (G.down <= 0) { G.state = 'roam'; G.to = [(die(G.t) - 0.5) * 0.72, (die(G.t + 5) - 0.5) * 0.6] } }
  }
  // ---- SCORE DESK
  scoredesk(s, L, dt, { vault: v, abacus: a }) {
    const { link } = this.stage, feed = link?.feed; L.turn = (L.turn ?? 0) + (((floor(L.t / 7) % 4) * 0.9 - 1.2) - (L.turn ?? 0)) * near(dt, 1.3); this.put(s, 'helm', v.x, v.y, v.z, v.turn, QA.setFromAxisAngle(Z, L.turn), { size: v.r / 0.42 })
    // my coins on seven wires, ones below. Beads that count are pushed to the left
    const coins = max(0, round(link?.coins ?? 0)); L.beads ??= new Float32Array(a.wires * a.beads); const step = 0.098, all = s.point(a.x, a.y, a.z, V).distanceTo(this.camera.position) < (phone ? 9 : 17), S = sin(a.turn), C = cos(a.turn); if (all) for (let i = 0; i < a.wires; i++) { const n = floor(coins / 10 ** (a.wires - 1 - i)) % 10, y = a.y + a.top - i * a.step; for (let j = 0; j < a.beads; j++) { const o = i * a.beads + j, to = j < n ? 1 : 0; L.beads[o] += (to - L.beads[o]) * near(dt, 7 + j * 0.5); const left = -a.w / 2 + 0.05 + j * step, right = a.w / 2 - 0.05 - (a.beads - 1 - j) * step, x = mix(right, left, L.beads[o]); this.put(s, 'bead', a.x + x * C, y, a.z - x * S, a.turn, null, { dye: BEADS[i % 7] }) } }
    // the open boxes belong to the best of the week: a pile of coins for what each of them earned
    if (feed && (L.feed !== feed.cursor || !L.best)) { L.feed = feed.cursor; const l = !ranks(feed) ? [] : ranking(feed, link.now).filter(r => r.xp > 0).slice(0, 6), most = l[0]?.xp || 1; L.best = l.map(r => ({ name: r.name, xp: r.xp, n: clamp(round(r.xp / most * 9), 1, 9) })) }
    s.shelves.forEach((q, i) => { const b = L.best?.[i]; if (!b || q.at.distanceTo(this.camera.position) > (phone ? 8 : 14)) return; const { x, y, z, turn } = q.s, S = sin(turn), C = cos(turn); for (let j = 0; j < b.n; j++) { const u = (j % 3 - 1) * 0.115 + (floor(j / 3) & 1 ? 0.03 : -0.02), w = 0.09 - floor(j / 3) * 0.105; this.put(s, 'stack', x + u * C + w * S, y, z - u * S + w * C, turn + j) } tag(this, s, b, x, y, z, turn) })
  }
}
// whose box it is
const tag = (a, s, b, x, y, z, turn) => { const { prints } = a.market; prints.put('sign', { at: s.point(x + sin(turn) * 0.2, y - 0.045, z + cos(turn) * 0.2, V), q: Q.setFromAxisAngle(Y, s.turn(turn)), size: 1, room: s.room, glow: 0.12, key: `best ${b.name} ${b.xp}`, draw: PLATES.best(b.name, b.xp) }, a.camera) }
