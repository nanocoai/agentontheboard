// SPDX-License-Identifier: Apache-2.0
// The show of a purchase. The office has already said yes when it starts, so nothing in here can go wrong for the buyer: the thing jumps
// off its shelf and turns in the light, coins fly to the counter, the keeper cheers, and then every shop has its own way to give it to you:
// a cannon shoots the hat on your head, a storm carries you while your wings unfold, an egg cracks, a drone brings it to your desk, you ring
// the gong, a gripper takes out a golden capsule. Coins for something the whole office wants roll down a funnel of glass, and the printer of
// the score desk prints your whole week.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { rowsOf, worth } from '../screens/sums.js'
import { Bells } from './market-sounds.js'
import { Eye, Scene, TAU, UP, all, back, clamp, die, home, lift, mix, once, open, over, pays, site, soft, way, wrap } from './market-stage.js'
import { receipt } from './prints.js'
const { sin, cos, PI, min, max, exp, atan2, hypot, floor, round } = Math, A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), Z = new T.Vector3(0, 0, 1), rgb = h => new T.Color(h).toArray(), GOLD = rgb('#ffbe2e')
// what every shop can do: it flies to me. What one wears lands on its place, everything else is held up high, with rays behind it
function* plain(S) { yield* open(S); yield* home(S) }
// ---- HATTERY: into the cannon, and on my head
function* hats(S) {
  yield* open(S); const { hero: h, shop, me, bells, eye, stage: { bits } } = S, { alive } = S.market, L = shop.life, c = shop.info.cannon; if (S.slot !== 'hat' || !c || !L) { yield* home(S); return }
  const turn = atan2(S.set.me[0] - c.x, S.set.me[1] - c.z), at = S.P(c.x, 0.7, c.z), r = me.robot; S.after(() => { L.aim = null; L.fat = 0 })
  L.aim = { turn, rise: 1.28 }; bells.servo(at, 1, true); eye.shot(S.P(-0.3, 1.72, 6.75), S.P(0.38, 1.12, 2.2), { fov: 48, wide: 54, long: 0.7 })
  yield* all(S.fly(o => alive.muzzle(shop, o, 0.85), 0.62, { high: 0.5, size: min(h.size, 0.4 / S.big), turns: 1.5 }), over(0.5, k => { S.beam = 1 - k })); yield* over(0.09, k => { alive.muzzle(shop, h.at, mix(0.85, 0.15, k)) }); h.on = false; bells.gulp(at)
  let t = 0; S.each(dt => { t += dt; L.fat = 0.17 * exp(-t * 5) * cos(t * 16) })
  // it looks at me
  L.aim = { turn, rise: 0.6 }; bells.servo(at, 1.35, true); shop.keeper.say('Hold still!', { mood: 'excited', long: 1.3 }); r.lookAt(alive.muzzle(shop, new T.Vector3())); r.feel('surprised', 2.2); yield* all(S.face(S.to(at), 0.3), over(0.42))
  bells.fuse(at, 0.7); let n = 0; yield* over(0.72, (k, s) => { while (n < s * 45) { n++; bits.burst({ at: alive.fuse(shop, A), kind: 'spark', n: 2, fast: 0.9, up: 1.2, long: 0.4, size: 0.045 }) } L.fat = 0.05 * k * sin(s * 70) })
  // boom
  alive.muzzle(shop, A, 0.8); B.copy(A).sub(alive.muzzle(shop, C, 0)).normalize(); L.vk = 12; t = 0; eye.kick = 0.075; bells.boom(A); S.smoke(A, { n: 18, dir: B, fast: 1.7, size: 0.25, long: 0.95 }); bits.burst({ at: A, kind: 'paper', n: 34, fast: 2.6, up: 2.6, long: 2, floor: me.pos.y }); bits.burst({ at: A, kind: 'spark', n: 26, fast: 3.4, up: 1.6, long: 0.5 })
  const face = S.to(S.P(0.9, 0, 6.3)); h.on = true; h.at.copy(A); h.tip = 0; h.size = 0.55; h.glow = 0; eye.shot(S.P(0.75, 1.55, 6.25), () => C.lerpVectors(h.at, S.head(B), 0.6), { fov: 46, wide: 38, long: 0.55 })
  yield* S.fly(o => S.worn(o), 0.58, { high: 0.72, size: 1.15, turns: 2, end: face, ease: k => k }); h.on = false; S.wear(); r.hop(-1.6); r.feel('surprised', 0.5); bells.plop(me.pos); eye.kick = 0.02
  yield* S.face(face, 0.16); bells.tada(me.pos); S.party(S.worn()); yield* S.pose()
}
// ---- WINGS & CAPES: the storm of the tunnel carries me, and they unfold
function* wings(S) {
  yield* open(S); const { hero: h, shop, me, bells, eye, stage: { bits } } = S, L = shop.life, t = shop.info.tunnel; if (!['back', 'aura'].includes(S.slot) || !t || !L) { yield* home(S); return }
  const mid = S.P(t.x, 0, t.z), r = me.robot, front = shop.turn(0), s1 = S.slot === 'aura' ? 1 : 1.15; S.after(() => { L.want = undefined }); L.want = 0.25
  eye.shot(S.P(0.5, 1.35, 3.25), () => C.set(mid.x, S.place.y + 1.08 + (me.up ?? 0) * 0.5, mid.z), { fov: 52, wide: 40, long: 0.95 }); bells.whoosh(h.at, 0.7)
  yield* all(S.jump(t.x, t.z, 0, { long: 0.85, high: 0.5, up: t.y }), S.fly(o => S.P(t.x, 1.25, t.z - 0.62, o), 0.95, { high: 0.95, turns: 1, end: front, size: 0.5 }), over(0.9, k => { S.beam = 1 - k }))
  // up, up, and once around
  L.want = 1; bells.storm(mid, 3.4); r.play('airplane', { fade: 0.25 }); r.feel('wonder', 2.4); let on = false, blown = 0
  yield* over(2.1, (k, s) => {
    const up = t.y + 0.76 * soft(s / 1.0) + 0.035 * sin(s * 6.4), turn = front + TAU * soft((s - 0.2) / 1.8), g = clamp((s - 0.95) / 0.42, 0, 1); S.put(mid.x + 0.05 * sin(s * 4.3), mid.z + 0.04 * sin(s * 5.1), turn, up)
    if (!on) { S.worn(h.at); h.turn = turn; h.size = g > 0 ? mix(0.5, s1, back(g)) : 0.5; S.shine = 0.9 * g; if (g > 0 && !blown++) { bells.unfold(mid); r.feel('excited', 4) } if (s > 1.42) { on = true; h.on = false; S.wear(); bells.tada(me.pos); S.party(S.worn(B)) } } else S.shine = max(0, 1 - (s - 1.42) * 2)
    if (die(floor(s * 60)) > 0.8) bits.trail(A.set(mid.x + 0.6 * sin(s * 37), S.place.y + 0.3 + 1.7 * die(s * 91), mid.z + 0.6 * cos(s * 37)), '#e8f6ff', 0.05, 0.5)
  })
  // and down again, out of the glass
  L.want = 0; bells.whoosh(me.pos, 0.8, 0.5); eye.shot(S.P(0.75, 1.5, 6.1), () => S.head(C).setY(C.y - 0.15), { fov: 47, wide: 36, long: 0.8 }); const u0 = me.up, x0 = me.pos.x, z0 = me.pos.z, to = S.P(0.15, 0, 2.7)
  yield* over(0.85, k => { const e = soft(k); S.put(mix(x0, to.x, e), mix(z0, to.z, e), front, u0 * (1 - k * k) + 0.25 * k * (1 - k)) }); r.hop(-0.8); S.stage.noise?.land?.(me); r.play('idle'); S.smoke(A.set(me.pos.x, S.place.y + 0.06, me.pos.z), { n: 9, fast: 1.1, size: 0.11, long: 0.5, wide: 0.3 })
  yield* S.pose({ behind: S.slot === 'back' && S.e.name !== 'wings', aside: S.e.name === 'wings' ? -0.5 : 0, long: 1.4 })
}
// ---- PET MEADOW: nobody carries an animal through the air. Its stars fly into an egg, and out of it comes mine
function* petshop(S) {
  const { shop, shelf, me, eye, bells, stage } = S, { bits, items: { pets }, people } = stage, { alive } = S.market, L = shop.life, n = shop.info.nest, c = shop.info.counter, kind = pets.kind(S.id); if (!kind || !L || !n) { yield* plain(S); return }
  S.begin(); const r = me.robot, i = 0, from = shelf ? shop.middleOf(shelf, new T.Vector3()) : S.P(0, 1.2, 0), sold = shelf && pets.sitting?.(kind, from), desk = S.P(c.x, c.y + 0.06, c.z), star = S.colour; S.after(() => { L.hatch = undefined; L.lid = undefined })
  if (sold) { sold.trick = { what: 'jump', t: 0, long: 0.66 }; sold.joy = 1 } eye.shot(S.P(...S.set.eye), () => C.lerpVectors(S.look, from, 0.3), { long: 1 }); bells.hop(from); r.lookAt(from); bits.burst({ at: from, kind: 'heart', n: 10, fast: 1.2, up: 2, long: 1.2 })
  yield* S.jump(S.set.me[0], S.set.me[1], atan2(c.x - S.set.me[0], c.z - S.set.me[1])); yield* pays(S, desk, null, 0.9)
  // its stars
  const egg = { x: n.x + sin(i / 3 * TAU + 0.5) * 0.19, y: n.y + 0.02, z: n.z + cos(i / 3 * TAU + 0.5) * 0.19, size: 1, k: 0, up: 0, on: true, top: null }, E = S.P(egg.x, egg.y + 0.16, egg.z), many = phone ? 7 : 10, own = [star, '#fff1a8', '#ffffff']
  eye.shot(S.P(-0.55, 1.5, 3.05), E.clone(), { fov: 40, wide: 26, long: 0.85 }); r.lookAt(E); bits.fly({ from: () => A.copy(from), to: E.clone(), kind: 'star', n: many, every: 0.05, long: 0.6, high: 0.9, side: 0.3, size: 0.075, colours: own, each: j => { bells.star(E, j); bits.burst({ at: E, kind: 'spark', n: 4, fast: 0.8, up: 0.9, long: 0.5, colours: own }) } })
  L.hatch = i; S.each(dt => { const e = egg; if (e.on) alive.egg(shop, L, e.x, e.y, e.z, i, e.k, e.up, e.size); else if (e.half > 0) alive.put(shop, 'egglow', e.x, e.y, e.z, i, null, { dye: EGG, size: e.size * e.half }); const q = e.top; if (q) { q.v.y -= 7 * dt; q.at.addScaledVector(q.v, dt); q.t += dt; if (q.at.y > S.place.y - 0.4) S.market.things.put('eggtop', { at: q.at, q: Q.setFromAxisAngle(q.axis, q.t * 7), size: e.size, dye: EGG, room: S.room }, stage.camera) } if (e.light > 0) S.market.beams.rays({ at: S.P(e.x, e.y + 0.2 * e.size, e.z, B), size: 0.75 + 0.5 * e.light, colour: star, loud: 0.55 * e.light, room: S.room }, stage.camera) }); egg.light = 0
  L.lid = 1; yield* over(0.62 + many * 0.05, (k, s) => { egg.light = soft((s - 0.6) / 0.45) * 0.7; egg.k = egg.light * 0.09 * sin(s * 33); L.lid = 1 - soft((s - 0.35) / 0.35) })
  // out of the nest, into the grass before me
  const G = [0.42, 0, 4.02], FRONT = [0.95, 1.0, 6.55], g = S.P(G[0], 0, G[2]), low = S.ground(g.x, g.z), a = [egg.x, egg.y, egg.z]; eye.cut(S.P(...FRONT), S.P(0.3, 0.66, 3.6), { fov: 44, wide: 32 }); bells.boing(E, 1.2, true); r.lookAt(g)
  yield* all(S.face(S.to(g), 0.4), over(0.7, k => { egg.x = mix(a[0], G[0], k); egg.z = mix(a[2], G[2], k); egg.y = mix(a[1], low, k) + 4 * 0.72 * k * (1 - k); egg.size = mix(1, 2.15, soft(k)); egg.k = 0.5 * sin(k * PI * 2) })); bells.thud(g, true); r.hop(0.4); S.smoke(A.copy(g).setY(S.place.y + low + 0.05), { n: 8, fast: 0.9, size: 0.09, long: 0.45, wide: 0.22, dye: [0.55, 0.7, 0.3] })
  for (let j = 0; j < 3; j++) { bells.crack(g, j); if (j) bits.burst({ at: A.copy(g).setY(g.y + low + 0.42), kind: 'paper', n: 7 * j, fast: 1, up: 1.4, long: 0.9, size: 0.018, colours: ['#a8e0c8', '#ffffff'], floor: S.place.y + low }); yield* over(0.3, (k, s) => { egg.k = (0.09 + 0.05 * j) * sin(s * 46) * (1 - k); egg.y = low + 0.05 * (j + 1) * sin(k * PI); egg.up = 0.012 * (j + 1) * soft(k * 4) + 0.006 * j; egg.light = 0.35 + 0.3 * (j + k) }) }
  // there it is
  const b = alive.pet(kind, 'mine'), at = S.P(G[0], 0, G[2], new T.Vector3()); let given = false; S.after(() => { if (!given) pets.leave(b) }); egg.on = false; egg.half = 1; egg.top = { at: S.P(egg.x, egg.y, egg.z, new T.Vector3()), v: new T.Vector3(0.7, 3.6, 0).applyAxisAngle(UP, shop.turn(0.9)), axis: new T.Vector3(cos(shop.turn(0.5)), 0, -sin(shop.turn(0.5))).normalize(), t: 0 }; bells.hatch(g, kind); bits.burst({ at: A.copy(g).setY(g.y + 0.45), kind: 'star', n: 22, fast: 2.6, up: 2.6, long: 0.9, colours: own }); bits.burst({ at: A, kind: 'spark', n: 26, fast: 2.6, up: 2, long: 0.7 }); eye.kick = 0.02; r.feel('love', 6); r.hop(1)
  let y = 0, px = at.x, pz = at.z; b.at.copy(at); const alive_ = S.each(dt => { if (dt > 0) { const v = min(3.6, hypot(b.at.x - px, b.at.z - pz) / dt); b.v += ((v > 0.25 ? v : 0) - b.v) * (1 - exp(-dt * 16)) } px = b.at.x; pz = b.at.z; b.at.y = S.place.y + S.ground(b.at.x, b.at.z) + y; b.joy = 1; alive.live(b, shop, dt) }), R = 0.86, a0 = atan2(at.x - me.pos.x, at.z - me.pos.z), rest = ((S.to(S.P(...FRONT)) - 0.72 - a0) % TAU + TAU) % TAU, a1 = a0 + rest + (rest < 2.4 ? TAU : 0); b.turn = a0 + PI * 0.62
  b.trick = { what: 'jump', t: 0, long: 0.66 }; yield* over(0.62, k => { egg.light = 1.25 * (1 - k); y = 0.3 * (1 - k) + 4 * 0.58 * k * (1 - k); const q = k * k, e = a0 + 0.42 * q, d = mix(hypot(at.x - me.pos.x, at.z - me.pos.z), R, q); b.turn = a0 + PI * (1 - 0.38 * q); b.at.x = me.pos.x + sin(e) * d; b.at.z = me.pos.z + cos(e) * d; egg.half = 1 }); y = 0; r.play('cheer', { loop: false, then: 'idle', again: true })
  // once around me, as fast as four legs can
  let hearts = 0; const long = (a1 - a0 - 0.42) * R / 3.7; yield* over(long, (k, s) => { const e = mix(a0 + 0.42, a1, 1 - (1 - k) ** 1.35); b.at.x = me.pos.x + sin(e) * R; b.at.z = me.pos.z + cos(e) * R; b.turn = e + PI / 2; egg.half = 1 - soft((s - 0.3) / 0.4); r.lookAt(A.copy(b.at).setY(b.at.y + 0.25)); if (s > hearts * 0.35) { hearts++; bits.burst({ at: B.copy(b.at).setY(b.at.y + 0.4), kind: 'heart', n: 3, fast: 0.5, up: 1.2, long: 1 }) } }); egg.half = 0
  const see = (b.eye ??= new T.Vector3()); b.sees = see; S.each(() => see.copy(eye.at)); const t0 = b.turn, d = wrap(atan2(eye.at.x - b.at.x, eye.at.z - b.at.z) - t0); bells.tada(me.pos)
  yield* all(over(0.3, k => { b.turn = t0 + d * soft(k) }), once(0.35, () => { b.trick = { what: kind === 'dragon' ? 'flutter' : kind === 'hamster' ? 'beg' : 'jump', t: 0, long: kind === 'dragon' ? 2.4 : kind === 'hamster' ? 2.6 : 0.66 } }), S.pose({ far: 2.6, up: 0.92, look: 0.55, side: -0.35, long: 1.7 }))
  // from now on it is mine, without a jump in the picture
  alive_(); const { mine } = people; if (mine) { const old = pets.of.get(mine); if (old && old !== b) pets.leave(old); Object.assign(b, { id: S.id, act: 'home', home: null, tick: 0, still: 0, late: 0, vo: 0, sees: null, fresh: false }); b.plan.length = 0; b.o.copy(me.pos); b.trail.start(me.pos); pets.of.set(mine, b); given = true; mine.pet_ = S.id; S.pal = true; S.force = 2 }
}
const EGG = rgb('#a8e0c8')
// ---- DESK DEPOT: in a box, up and away, and on my desk
// the drone flies where D.at says (frame of D.s) and looks where it goes
const pilot = (S, s, at) => { const { alive } = S.market, D = { s, at, was: at, turn: 0, spin: 0, rev: 1, lean: 0, runs: 1, box: null, size: 1, on: true }; S.each(dt => { if (!D.on || dt <= 0) return; const vx = (D.at[0] - D.was[0]) / dt, vz = (D.at[2] - D.was[2]) / dt, v = hypot(vx, vz); D.was = D.at; if (v > 0.35) D.turn += wrap(atan2(vx, vz) - D.turn) * (1 - exp(-dt * 7)); D.lean += (min(0.42, v * 0.085) - D.lean) * (1 - exp(-dt * 5)); alive.flying(D.s, dt, D, D.at, D.turn, D.lean, D.runs, D.box, D.size) }); return D }
// my desk, and the place on it (or beside it) where this thing will stand. The feed may know it before the box is open: then it waits, unseen
function mine(S) {
  const { stage } = S, { people, link, tower } = stage, d = stage.desk && people.staff?.desk(link?.me), info = d && tower.kinds[d.place.kind].info.desks?.[d.i]; if (!info) return null; const F = stage.desk.frame(d.place, info), laid = stage.desk.room(d.place).seats[d.i]?.list.filter(q => q.R) ?? [], free = [[0.72, -0.16], [1.13, -0.17], [0.94, 0.17], [0.6, -0.48], [0.97, -0.42]].find(([x, z]) => { const p = F.at(x, 0, z); return !laid.some(q => hypot(q.R[0] - p.x, q.R[2] - p.z) < 0.16) }) ?? [0.72, -0.16], [x, y, z, t] = { floor: [0.8, -0.745, 0.95, -0.25], chair: [0, -0.745, 0.85, PI], deskset: [0, -0.745, -0.14, 0] }[S.data.slot] ?? [free[0], 0, free[1], -0.5], s = { ...site(d.place), F, at: F.at(x, y, z), turn_: F.way + t, size: 1 }, sizes = new Map()
  s.local = p => { const { A: a, floor: f } = d.place, c = cos(a), n = sin(a); return [p.x * n - p.z * c, p.y - f * 4.2, p.x * c + p.z * n + 11] }
  s.real = () => stage.desk.room(d.place).seats[d.i]?.list.find(q => q.R && q.name === S.e.name) ?? null
  s.hide = () => { const q = s.real(); if (!q || sizes.has(q)) return; const { R } = q; sizes.set(q, [R[3], q.S?.[3]]); s.at.set(R[0], R[1], R[2]); s.turn_ = atan2(2 * (R[7] * R[5] + R[4] * R[6]), 1 - 2 * (R[5] * R[5] + R[4] * R[4])); s.size = R[3]; R[3] = 0; if (q.S) q.S[3] = 0 }
  // from where one sees that place well: nobody and nothing stands between (whoever waits for me stands at my desk)
  s.eye = at => {
    const list = stage.desk.room(d.place).seats.flatMap(q => q?.list ?? []).filter(q => q.R && q.R[3] > 0), folk = [...people.all.filter(p => p.at && Math.abs(p.at.y - d.place.y) < 1 && p.at.distanceToSquared(at) < 16).map(p => p.at), ...(people.staff.queue ?? []).map(q => s.point(q.at[0], 0, q.at[1]))], dir = new T.Vector3(), W = new T.Vector3(); let best = null, least = 1e9
    for (const [i, [x, y, z]] of [[-1.15, 0.98, 2.1], [1.9, 0.95, 1.75], [0.25, 1.05, 2.45], [-1.6, 0.9, 0.9], [2.3, 0.95, 0.45], [0.15, 1.0, -1.85], [1.75, 1.0, -1.6], [-1.3, 1.0, -1.5]].entries()) {
      const e = F.at(x, y, z), [lx, , lz] = s.local(e), half = (11 - lz) * 0.268 - 0.3; let bad = i * 0.12; if (Math.abs(lx) > half || lz < -4 || lz > 6) bad += 6; dir.copy(at).sub(e); const long = dir.length(); dir.divideScalar(long)
      const off = (px, py, pz, r, tall) => { W.set(px - e.x, 0, pz - e.z); const k = clamp((W.x * dir.x + W.z * dir.z) / (dir.x ** 2 + dir.z ** 2), 0, long - 0.12), q = hypot(W.x - dir.x * k, W.z - dir.z * k), h = e.y + dir.y * k - py; return q < r && h < tall && h > -tall ? (1 - q / r) * 3 + 1 : 0 }
      for (const p of folk) bad += off(p.x, p.y + 1, p.z, 0.5, 1.4); for (const q of list) if (Math.abs(q.R[0] - at.x) + Math.abs(q.R[2] - at.z) > 0.1) bad += off(q.R[0], q.R[1] + (q.r ?? 0.2) * q.R[3], q.R[2], (q.r ?? 0.2) * q.R[3] * 0.8, (q.r ?? 0.2) * q.R[3]) * 0.8; if (bad < least) { least = bad; best = e }
    } return best
  }
  s.show = () => { for (const [q, [a, b]] of sizes) { q.R[3] = a; if (q.S) q.S[3] = b } const any = sizes.size > 0; sizes.clear(); return any }; return s
}
function* depot(S) {
  const seat = mine(S); yield* open(S); const { hero: h, shop, me, bells, eye, stage } = S, { bits } = stage, { alive, things } = S.market, L = shop.life; if (!seat || !L?.fly) { yield* home(S); return }
  const r = me.robot, dye = rgb(S.colour), big = clamp(S.big * h.size * 1.12 / 0.33, 1, 2), size = clamp(big * 0.85, 1, 1.5), box = { size: big / size, dye }, foot = h.at.y - S.place.y - 0.15 * big, [lx, , lz] = S.light, over_ = [lx, foot + (0.155 + 0.276 * box.size) * size, lz], own = L.fly; let k0 = 0, held = false; S.after(() => { own.taken = false; if (own.state !== 'pad') { own.state = 'away'; own.t = 0; own.wait = 3; own.box = null } seat.show() })
  // a box around it
  bells.pack(h.at); S.smoke(h.at, { n: 14, fast: 1.2, size: 0.2 * big, long: 0.6 }); const stop = S.each(() => { if (!held && k0 > 0) things.put('parcel', { at: S.P(lx, foot, lz, A), turn: shop.turn(0.3), size: 0.92 * big * k0, dye, room: S.room }, stage.camera) }), s0 = h.size
  yield* over(0.3, k => { h.size = s0 * (1 - soft(k * 1.6)); k0 = max(0.01, back(k)); S.beam = 1 - k }); h.on = false; S.beam = 0
  // the drone takes it
  const start = own.state === 'pad' ? [...own.at] : [2.4, 2.7, 5.2]; own.taken = true; const D = pilot(S, shop, start); D.turn = own.turn ?? 0; D.rev = own.state === 'pad' ? 0.2 : 1; D.size = size; bells.rotors(h.at, 2.8, true); r.lookAt(S.P(...over_)); r.feel('wonder', 2)
  yield* over(0.75, k => { D.at = way([start, [mix(start[0], lx, 0.35), 2.35, mix(start[2], lz, 0.35)], [lx, over_[1] + 0.3, lz], over_], soft(k)) }); held = true; stop(); D.box = box; bells.clack(h.at, true)
  // out, and up through the open middle
  const o = alive.shaft(shop), at = (R, y) => [sin(o) * R, y, 11 - cos(o) * R], high = min(3.4, (stage.tower.floors - shop.place.floor) * 4.2 - 1.6), W = [over_, [lx * 0.8, over_[1] + 0.22, lz + 0.8], [lx * 0.5, 2.45, 6.0], at(3.2, 2.9), at(2.2, 2.6 + high * 0.6), at(2.1, 2.6 + high * 1.6)]; bells.whoosh(h.at, 1); eye.cut(S.P(0.15, 1.72, 2.4), () => S.P(D.at[0] * 0.6 - 0.15, min(3.0, D.at[1] - 0.15), D.at[2], C), { fov: 57, wide: 44 }); const f = S.P(0, 0, 9); r.lookAt(f.setY(f.y + 2.6)); yield* all(S.face(S.to(f), 0.3), once(0.2, () => { r.play('wave', { loop: false, then: 'idle', again: true }); r.feel('excited', 3) }), over(1.35, k => { D.at = way(W, 0.35 * k + 0.65 * k * k) }))
  // my desk
  seat.hide(); S.place = seat.place; S.room = seat.room; const [tx, ty, tz] = seat.local(seat.at), up = (0.155 + 0.276 * box.size) * size, spot = seat.at.clone(), down = [tx, ty + up, tz], from = [tx * 0.35, 2.5, 6.4]; D.s = seat; D.at = D.was = from; D.turn = PI; const look = seat.at.clone(); look.y += 0.2; eye.cut(seat.eye(look), () => C.lerpVectors(look, seat.point(...D.at, B), D.away ? 0 : 0.3), { fov: 50, wide: 38 }); bells.rotors(look, 1.6, true)
  yield* over(1.05, k => { seat.hide(); D.at = way([from, [mix(from[0], tx, 0.5), 2.35, mix(6.4, tz, 0.5)], [tx, ty + up + 0.5, tz], down], 1 - (1 - k) ** 1.7) }); D.box = null; bells.thud(spot, true); let y = 1; const drop = S.each(() => { seat.hide(); if (y > 0.02) things.put('parcel', { at: spot, turn: seat.turn_ + 0.2, size: 0.92 * big * y, dye, room: seat.room }, stage.camera) })
  const off = S.each(dt => { D.away = (D.away ?? 0) + dt; const k = min(1, D.away / 1.3); D.at = way([down, [tx, ty + up + 0.7, tz + 0.2], [tx * 0.6, 2.4, 3.2], [0, 2.6, 7.5]], k * k); if (k >= 1) D.on = false }); yield* over(0.32, k => { y = 1 + 0.08 * sin(k * PI) })
  // open
  A.copy(spot).setY(spot.y + 0.15 * big); S.smoke(A, { n: 14, fast: 1.3, size: 0.17 * big, long: 0.7 }); bits.burst({ at: A, kind: 'paper', n: 44, fast: 2, up: 3, long: 2 }); bits.burst({ at: A, kind: 'star', n: 16, fast: 2, up: 2.2, long: 1 }); bells.tada(seat.at); y = 0; drop(); const real = seat.show(), s1 = real ? 1 : seat.size; h.size = 0.01; h.tip = h.roll = 0; h.turn = seat.turn_; h.on = !real; h.glow = 0.8
  const M = S.mid.y * s1; yield* over(1.35, k => { const g = back(min(1, k * 4)); h.size = max(0.01, s1 * g); h.at.copy(seat.at).setY(seat.at.y + M * g); if (real) h.at.copy(seat.at).setY(seat.at.y + 0.2); h.glow = 0.8 * (1 - k); S.shine = 0.7 * (1 - soft((k - 0.6) / 0.4)) }); off()
  // and back to me
  h.on = false; S.place = shop.place; S.room = shop.room; S.puffs.length = 0; D.on = false; shop.keeper.say('Delivered!', { mood: 'joy', long: 1.6 }); eye.cut(S.P(0.5, 1.45, 6.6), S.head(C).clone(), { fov: 46, wide: 34 }); yield; yield* S.pose({ far: 2.5, long: 1.3, cut: true })
}
// ---- SMACK BAR: in my hand, and on the striker, as hard as I can. While I swing it, it grows as long as the way to the pad.
// From the side one sees all three: the scale up to the bell, me, and the keeper, who jumps on the box to see it better
const HIT = 0.66
// force: how fast the puck starts (6.9 rings the bell); gives back whether it did
function* hammer(S, force) {
  const { hero: h, shop, me, bells, eye, stage: { bits } } = S, L = shop.life, { striker: k, counter: c } = shop.info, r = me.robot, st = k.stand, turn = atan2(k.hit.x - st.x, k.hit.z - st.z), top = S.P(k.bell.x, k.bell.y, k.bell.z), pad = S.P(k.hit.x, k.hit.y + 0.09, k.hit.z), { keeper } = shop, small = clamp(0.62 / S.big, 0.5, 1.15)
  const dir = new T.Vector3(), low = new T.Vector3(), go = new T.Vector3(), hand = new T.Vector3(), own = new T.Quaternion(); let size = small, swing = 0, over_ = 0, hit = 0
  // out of my hand, away from my body; for the blow from far behind me over my head to the pad
  const hold = o => {
    r.point('hand', hand); dir.copy(hand).sub(A.set(me.pos.x, me.pos.y + (me.up ?? 0) + 0.62, me.pos.z)); dir.y += 0.42; dir.normalize(); low.copy(pad).sub(hand); const long = low.length(); if (swing > 0) { go.set(low.x, 0, low.z).normalize(); const down = atan2(low.y, hypot(low.x, low.z)), a = mix(2.0, down, over_); go.multiplyScalar(cos(a)); go.y = sin(a); dir.lerp(go, swing).normalize() }
    size = mix(small, long / S.high, hit); own.setFromUnitVectors(UP, dir).multiply(Q.setFromAxisAngle(UP, me.turn)); return o.copy(hand).addScaledVector(dir, S.high * size * (0.36 + 0.14 * hit))
  }
  if (h.on) { yield* all(S.fly(o => hold(o), 0.4, { high: 0.35, size: small, turns: 1, end: me.turn }), over(0.4, q => { S.beam = 1 - q })); bells.clack(h.at, true) } else h.on = true
  h.glow = 0; const stop = S.each(() => { hold(h.at); h.size = size }); h.own = own; keeper.leap(S.P(c.x, c.y + 0.01, c.z)); S.after(() => keeper.leap()); eye.shot(S.P(-1.85, 1.4, 0.1), S.P(1.45, 1.56, 1.25), { fov: 52, wide: 44, long: 0.8 })
  yield* S.jump(st.x, st.z, turn, { long: 0.75, high: 0.6 }); r.lookAt(top); yield* over(0.3); r.lookAt(pad); r.feel('focus', 1)
  // now
  r.play('smack', { loop: false, then: 'idle', again: true, fade: 0.08, speed: 1.05 }); bells.grow(me.pos, HIT); yield* over(HIT, q => { S.put(me.pos.x, me.pos.z, me.turn, 4 * 0.5 * q * (1 - q)); swing = soft(q * 3); hit = back(clamp((q - 0.1) / 0.6, 0, 1)); over_ = clamp((q - 0.76) / 0.24, 0, 1) ** 1.8 })
  S.put(me.pos.x, me.pos.z, me.turn, 0); r.hop(-1.5); over_ = hit = 1; L.pv = force; L.puck = max(L.puck ?? 0, 0.001); eye.kick = 0.075; bells.slam(pad); bits.burst({ at: pad, kind: 'star', n: 18, fast: 3, up: 2.4, long: 0.8 }); S.smoke(pad, { n: 12, fast: 1.7, size: 0.15, long: 0.55 }); r.lookAt(top)
  let t = 0; S.each(dt => { t += dt; if (t > 0.22) { hit = 1 - soft((t - 0.22) / 0.25); swing = 1 - soft((t - 0.3) / 0.3) } }); while ((L.rung ?? 0) < 0.9 && t < 0.9) yield; const won = (L.rung ?? 0) > 0.5
  if (won) { eye.kick = 0.05; r.feel('surprised', 0.6); r.hop(1.2); for (const [n, kind] of [[60, 'paper'], [26, 'star'], [20, 'spark']]) bits.burst({ at: top, kind, n, fast: 3, up: 2.4, long: kind === 'paper' ? 2.6 : 1.2, floor: me.pos.y }) } return [won, stop]
}
function* smackbar(S) {
  yield* open(S); if (!S.shop.info.striker || !S.shop.life) { yield* home(S); return }
  const [, stop] = yield* hammer(S, 6.9), { hero: h, me } = S; S.shop.keeper.cheer('Ding ding ding! We have a champion!'); yield* over(0.75); stop(); h.own = null; h.turn = me.turn; yield* lift(S, { long: 1.4, side: -0.6 })
}
// anybody may try it, with the hammer of the house
function* strike(S) {
  const { me, shop: { keeper } } = S, r = me.robot; S.begin(); r.feel('happy', 1); const [won] = yield* hammer(S, 4.7 + 2.2 * Math.sqrt(Math.random()))
  if (won) { r.feel('joy', 3); r.play('cheer', { loop: false, then: 'idle', again: true }); keeper.cheer('Ding! What a hit!') } else { r.feel('oops', 2); r.play('complain', { loop: false, then: 'idle', again: true }); keeper.say(['So close! Once more?', 'The bell felt a breeze.', 'Breathe in. Then hit it.'][floor(S.market.t) % 3], { mood: 'content' }) } yield* all(S.face(S.toEye(), 0.4), over(1.4))
}
// ---- CARD GALLERY: it is somewhere in the machine now. The gripper finds it
function* gallery(S) {
  yield* open(S); const { hero: h, shop, me, bells, eye, stage: { bits } } = S, { alive } = S.market, L = shop.life, m = shop.info.gripper, G = L?.grip, r = me.robot; if (!m || !G) { yield* home(S); return }
  const pod = { x: -0.17, y: 0.35, z: 0.08, dye: GOLD, a: 0.6, b: 0.25, size: 0.01 }, P = (p, o = new T.Vector3()) => S.P(m.x + p.x, m.y + p.y, m.z + p.z, o), away = () => { L.pods = L.pods.filter(p => p !== pod); if (G.pod === pod) G.pod = null }; L.taken = true; if (G.pod) { G.pod.y = 0.29; G.pod = null } S.after(() => { away(); L.taken = false; Object.assign(G, { state: 'roam', to: [0.2, -0.1] }) }); const g0 = [G.x, G.z, G.down, G.shut]
  eye.shot(S.P(-1.15, 1.66, 1.55), S.P(m.x, m.y + 0.5, m.z), { fov: 48, wide: 32, long: 0.9 }); r.lookAt(P(pod)); bells.whoosh(h.at, 0.6)
  yield* all(S.jump(1.02, 0.28, atan2(m.x - 1.02, m.z - 0.28), { long: 0.8 }), S.fly(P(pod), 0.62, { size: 0.05 / S.big, high: 0.45, turns: 3 }), over(0.6, k => { S.beam = 1 - k; bits.trail(h.at, S.colour, 0.05) }), over(0.6, k => { G.down = g0[2] * (1 - k); G.shut = mix(g0[3], 0, k) })); h.on = false; bits.burst({ at: P(pod), kind: 'star', n: 16, fast: 0.9, up: 1.1, long: 0.7, colours: [S.colour, '#fff1a8'] }); bells.star(P(pod), 9); L.pods.push(pod); yield* over(0.28, k => { pod.size = max(0.01, back(k)); pod.b = 0.25 + 0.4 * sin(k * 20) * (1 - k) })
  // over it, down, shut, up, to the way out
  const x0 = G.x, z0 = G.z, low = 1.0 - pod.y; bells.motor(P(pod), 1.75); r.lookAt(P(pod)); r.feel('focus', 2); yield* over(0.42, k => { const e = soft(k); G.x = mix(x0, pod.x, e); G.z = mix(z0, pod.z, e); G.t += 0.02 }); yield* over(0.34, k => { G.down = low * soft(k) }); yield* over(0.16, k => { G.shut = 0.72 * k }); bells.clack(P(pod), true); G.pod = pod; pod.b = 0.1
  yield* over(0.4, k => { G.down = low * (1 - soft(k)); pod.a += 0.01 }); const OUT = [m.exit.x - m.x, 0.27]; yield* over(0.36, k => { const e = soft(k); G.x = mix(pod.x, OUT[0], e); G.z = mix(pod.z, OUT[1], e) }); G.pod = null; Object.assign(pod, { x: OUT[0], z: OUT[1], y: 0.94 }); r.feel('excited', 4)
  yield* over(0.24, k => { G.shut = 0.72 * (1 - k); pod.y = 0.94 * (1 - k * k) }); bells.rattle(P(pod), true); pod.size = 0.01; yield* over(0.16)
  // out it comes
  const a = S.P(m.exit.x, m.exit.y, m.exit.z), H = S.P(-0.1, 1.38, 1.05), at = a.clone(), q = new T.Quaternion(), { things } = S.market; let s = 0.9, open_ = 0, lidUp = 0; pod.gone = true; L.pods = L.pods.filter(p => p !== pod); const shell = S.each(() => { if (s <= 0.02) return; Q.copy(q); things.put('pod', { at: A.copy(at).setY(at.y - 0.75 * open_), q: Q, size: s, dye: GOLD, room: S.room }, S.stage.camera); things.put('lid', { at: B.copy(at).setY(at.y + 0.9 * lidUp), q: Q, size: s * (1 - 0.7 * lidUp), room: S.room }, S.stage.camera) })
  bells.pop(a); eye.shot(S.P(-1.05, 1.5, 3.05), H.clone(), { fov: 42, wide: 26, long: 0.6 }); r.lookAt(H); yield* all(S.face(S.to(H), 0.4), over(0.58, k => { at.lerpVectors(a, H, soft(k)); at.y += 4 * 0.28 * k * (1 - k); s = mix(0.9, 2.4, soft(k)); q.setFromAxisAngle(A.set(0.4, 1, 0.2).normalize(), k * 9) })); yield* over(0.42, (k, t) => { q.setFromAxisAngle(Z, 0.22 * sin(t * 42) * k); S.shine = 0; h.at.copy(H); S.wide = 0.5; S.shine = 0.5 * k })
  bells.capsule(H); bits.burst({ at: H, kind: 'star', n: 30, fast: 2.4, up: 2, long: 1.1, colours: [S.colour, '#fff1a8', '#ffffff'] }); bits.burst({ at: H, kind: 'spark', n: 34, fast: 2.8, up: 1.6, long: 0.8 }); S.smoke(H, { n: 10, fast: 1.3, size: 0.13, long: 0.5, dye: [1, 0.86, 0.5] }); h.on = true; h.own = null; h.tip = h.roll = 0; h.glow = 0.6; const face = atan2(eye.at.x - H.x, eye.at.z - H.z), big = 1.35; r.feel('love', 5); r.hop(1)
  yield* over(1.25, (k, t) => { h.at.copy(H); h.at.y += 0.04 * sin(t * 5); h.size = max(0.01, big * back(min(1, k * 3))); h.turn = face - (1 - k) ** 2.2 * TAU * 2; open_ = k * k * 2; lidUp = min(1, k * 2.2); s = 2.4 * (1 - soft((k - 0.15) / 0.35)); S.wide = 1; S.shine = min(1.5, k * 9) }); shell(); yield* lift(S, { long: 1.4 })
}
// ---- WORKSHOP: coins for something the whole office wants. They run down the funnel, and what they buy gets more and more real
function* gift(S, coins) {
  const { shop, me, eye, bells, stage, market } = S, { bits } = stage, L = shop.life, f = shop.info.funnel, r = me.robot, e = S.e, done = e.data.done || (e.data.funded ?? 0) >= e.data.goal; S.begin(); L.show = e.id; const base = L.since < 2.5 && L.sum - L.old === coins ? L.old : L.sum ?? 0; L.have = base; L.keep = 0; const was = L.now ?? 0, goal = done ? 1 : clamp(max((e.data.funded ?? 0) / e.data.goal, was + coins / e.data.goal), 0, 1); L.part = was; const n = clamp(round(coins / 2), 8, phone ? 14 : 26); S.after(() => { L.keep = 3 }); const mouth = S.P(f.x, f.top, f.z), T0 = S.P(0, 1.35, -0.75); eye.shot(S.P(0.62, 1.98, 4.85), S.P(1.0, 1.6, 1.9), { fov: 50, wide: 36, long: 0.8 }); r.lookAt(mouth); yield* S.jump(S.set.me[0] - 0.1, S.set.me[1], atan2(f.x - S.set.me[0], f.z - S.set.me[1])); r.play('throw', { loop: false, then: 'idle', again: true, fade: 0.1, speed: 1.2 }); r.feel('excited', 5); bells.toss(me.pos)
  // each coin: a bow to the rim, round and round, faster and faster, and down
  const gap = min(0.07, 1.1 / n), list = Array.from({ length: n }, (_, i) => ({ t: -i * gap, a: die(i) * TAU, from: null, spin: die(i + 9) * 6 })), FLY = 0.55, RUN = 1.25, FALL = 0.22; let fell = 0
  S.each(dt => { for (const c of list) { if (c.end) continue; c.t += dt; if (c.t < 0) continue; const q = c.q ??= new T.Quaternion()
    if (c.t < FLY) { c.from ??= S.chest(new T.Vector3()); const k = c.t / FLY; A.copy(mouth).add(B.set(sin(c.a) * 0.42, -0.05, cos(c.a) * 0.42)); C.lerpVectors(c.from, A, k); C.y += 4 * 0.85 * k * (1 - k); q.setFromAxisAngle(B.set(sin(c.a), 0.3, cos(c.a)).normalize(), c.t * 13 + c.spin) } else if (c.t < FLY + RUN) { if (!c.ran) { c.ran = true; bells.ring(mouth, floor(c.spin * 3)) } const p = (c.t - FLY) / RUN, R = 0.43 * (1 - p) ** 0.75 + 0.022, a = c.a + 2.6 * p + 17 * p ** 2.6; C.copy(mouth).add(B.set(sin(a) * R, -0.05 - 0.62 * p ** 1.35, cos(a) * R)); q.setFromAxisAngle(UP, a).multiply(Q2.setFromAxisAngle(A.set(1, 0, 0), -0.75 - 0.6 * p)) } else if (c.t < FLY + RUN + FALL) { const p = (c.t - FLY - RUN) / FALL; C.copy(mouth); C.y -= 0.67 + (f.top - 0.67 - f.jar.y - 0.12) * p * p; q.setFromAxisAngle(A.set(1, 0, 0), p * 5) } else { c.end = true; fell++; L.have = base + round(coins * fell / n); L.fast = min(11, L.fast + 1.4); bells.coin(S.P(f.x, 0.4, f.z, A), fell, n); bits.burst({ at: S.P(f.x, f.jar.y + 0.25, f.z, A), kind: 'spark', n: 3, fast: 0.5, up: 0.9, long: 0.4 }); continue }
    market.things.put('coin', { at: C, q, size: 0.72, room: S.room }, stage.camera) } })
  yield* over(FLY + RUN * 0.62 + n * gap * 0.5, (k, s) => { if (s > 0.7) r.lookAt(S.P(f.x, 1.7, f.z, A)) }); shop.keeper.thanks()
  // what it is for
  eye.shot(S.P(-0.3, 1.62, 1.95), () => C.copy(T0).setY(T0.y - 0.12), { fov: 50, wide: 34, long: 0.9 }); L.part = goal; bells.shine(T0); r.lookAt(T0); const dust = (k, s) => { if (die(floor(s * 60) + 3) > 0.75) bits.trail(A.copy(T0).add(B.set(0.5 * sin(s * 31), -0.45 + 0.9 * die(s * 57), 0.5 * cos(s * 31))), '#8fe4ff', 0.05, 0.7) }; yield* over(1.4, dust); if (done) { stage.upgrades?.party?.(9); stage.noise?.fanfare?.(T0); for (const d of [-0.6, 0, 0.6]) S.party(A.copy(T0).setX(T0.x + d), 1.2) } else S.party(T0, 0.5); bells.tada(T0, done ? 1 : 0.4); if (done) yield* over(1.3, dust)
  while (fell < n) yield; yield* S.pose({ far: 2.45, side: -0.3, long: done ? 1.8 : 1.2, behind: false })
}
// ---- SCORE DESK: everything I did in these days, on paper. A lot of paper
function* prints(S) {
  const { shop, me, eye, bells, stage, market } = S, { link } = stage, p = shop.info.printer, r = me.robot, rows = rowsOf(link.feed, link.me).slice(0, 40), sc = link.score?.(), L = [['MY SCORE', null, { weight: 900, size: 46 }], [link.person?.(link.me)?.name ?? '', null, { size: 34 }], ...rows.map(q => [q.text ?? '', (n => (n > 0 ? '+' : '') + n)(worth(q))]), ['* * *', null, {}], ['points', String(sc?.xp ?? 0)], ['coins', String(link.coins ?? 0)], ['Thank you!', null, { cut: true, weight: 900 }]]
  S.begin(); const STEP = 0.0885, N = phone ? 96 : 164, me0 = S.P(-0.95, 0, 3.55), keys = L.map(([a, b, o], i) => [`receipt ${i} ${a} ${b}`, receipt(a, b, o)]); for (const [k, d] of keys) market.prints.cell(k, d)
  eye.shot(S.P(0.75, 1.7, 6.5), S.P(-0.2, 1.15, 2.8), { fov: 50, wide: 40, long: 0.9 }); r.lookAt(S.P(p.x, p.y, p.z)); yield* S.jump(-0.95, 3.55, 0.75); shop.keeper.say('One moment. It is long.', { mood: 'content', long: 1.6 }); shop.keeper.play?.('type')
  // the way of the paper: out of the slot, over the counter, to the floor, and around me, higher and higher
  const x0 = p.x, y0 = p.y, z0 = p.z + 0.1, HOP = 2.3, R = 0.74, mid_ = [-0.95, 3.55], raw = s => { if (s < HOP) { const k = s / HOP, x = mix(x0, -0.05, k * k), z = mix(z0, 3.62, k ** 0.8); return [x, y0 + 0.1 + 1.0 * k * (1 - k) * 4 * 0.42 - 1.02 * k ** 1.7, z] } const u = s - HOP, a = 1.55 + u / R, up = 0.3 + 0.115 * u; return [mid_[0] + sin(a) * R * (1 + 0.05 * sin(u * 5)), min(1.95, up) + 0.03 * sin(u * 3), mid_[1] + cos(a) * R] }
  // the same way, measured: the lines lie one behind the other without a gap
  const FINE = 0.03, table = [raw(0)]; let bow = 0; for (let u = 0, last = table[0], left = FINE; table.length < N * STEP / FINE + 8;) { u += 0.004; let q = raw(u), d = hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]); while (d >= left) { const k = left / d; last = [0, 1, 2].map(j => mix(last[j], q[j], k)); table.push(last); d -= left; left = FINE } left -= d; last = q; if (!bow && u >= HOP) bow = table.length * FINE }
  const path = s => { const q = clamp(s / FINE, 0, table.length - 1.001), i = floor(q), a = table[i], b = table[i + 1]; return [0, 1, 2].map(j => mix(a[j], b[j], q - i)) }
  let len = 0, fade = 1; const X_ = new T.Vector3(), Y_ = new T.Vector3(), N_ = new T.Vector3(), M4 = new T.Matrix4(), put = () => { const n = min(N, floor(len / STEP)); for (let i = 0; i < n; i++) { const s = len - i * STEP, a = path(max(0, s - 0.03)), b = path(s + 0.03); S.P(a[0], a[1], a[2], A); S.P(b[0], b[1], b[2], B); Y_.copy(B).sub(A).normalize(); const mid = C.lerpVectors(A, B, 0.5); if (s < bow) { N_.copy(S.P(0, 1, 0, X_)).sub(S.P(0, 0, 0, B)); N_.addScaledVector(Y_, -N_.dot(Y_)).normalize() } else { N_.set(mid.x - me0.x, 0, mid.z - me0.z).normalize(); N_.addScaledVector(Y_, -N_.dot(Y_)).normalize() } X_.crossVectors(Y_, N_); M4.makeBasis(X_, Y_, N_); const [key, draw] = keys[i % keys.length]; market.prints.put('strip', { at: mid, q: Q.setFromRotationMatrix(M4), size: fade, room: S.room, glow: 0.12, key, draw }, stage.camera) } }
  S.each(put); bells.printer(S.P(p.x, p.y, p.z), 2.5); r.feel('wonder', 2.5); let spun = 0; yield* over(2.7, (k, s) => { len = N * STEP * (0.12 * k + 0.88 * k ** 1.6); if (len > bow + 1 && !spun++) { r.feel('excited', 5); r.play('dance', { fade: 0.2 }) } r.lookAt(S.P(...path(min(len, bow + 2 + s)), A)) }); bells.tada(me.pos, 0.4); S.party(S.head(new T.Vector3()), 0.6)
  yield* all(S.pose({ far: 2.9, up: 1.45, look: 0.95, long: 1.7, clip: 'cheer' }), function* () { yield* over(1.5); yield* over(0.4, k => { fade = max(0.01, 1 - k) }) }())
}
// bought somewhere else: a drone finds me, wherever I am, and I can go on with what I do
function* sent(S) {
  S.held = !!S.slot; const { me, bells, stage, hero: h, data } = S, { items, bits, camera } = stage, { alive, things } = S.market, a = atan2(camera.position.x - me.pos.x, camera.position.z - me.pos.z), sa = sin(a), ca = cos(a), pet = !!items.pets.kind(S.id), dye = rgb(S.colour), here = () => items.within(me.pos, me.inRoom ?? null), room = here().slice(), tall = 1.55 + (stage.people.mine?.hatUp ?? 0)
  const s = { place: me.inRoom ?? null, room, point: (x, y, z, o = new T.Vector3()) => o.set(me.pos.x + x * ca + z * sa, me.pos.y + (me.up ?? 0) + y, me.pos.z - x * sa + z * ca), turn: t => t + a }, big = clamp(S.big * 1.05 / 0.33, 0.85, 1.25), size = 0.85, box = { size: big / size, dye }, up = (0.155 + 0.276 * box.size) * size, D = pilot(S, s, [1.9, 3.0, -0.4]); S.room = room; S.place = me.inRoom ?? null; S.each(() => { const w = here(); for (let i = 0; i < 4; i++) room[i] = w[i]; S.place = me.inRoom ?? null }); D.box = box; D.size = 0.01; bells.rotors(me.pos, 2, true); me.robot.lookAt(s.point(0.6, 2.4, 0.4))
  const y = tall + 0.12; yield* over(1.05, k => { D.size = size * min(1, k * 5); D.at = way([[1.9, 3.0, -0.4], [1.2, 2.75, 0.5], [0.2, y + up + 0.3, 0.25], [0, y + up, 0.1]], 1 - (1 - k) ** 1.6) }); D.box = null; let k0 = 1; const box_ = S.each(() => { things.put('parcel', { at: s.point(0, y, 0.1, A), turn: a, size: 0.92 * big * k0, dye, room }, camera) }); S.each(dt => { D.away = (D.away ?? 0) + dt; const k = min(1, D.away / 0.9); D.at = way([[0, y + up, 0.1], [-0.4, y + up + 0.35, 0.3], [-1.6, 3.1, -0.2], [-2.3, 3.4, -0.9]], k * k); D.size = size * (1 - soft((k - 0.6) / 0.4)); if (k >= 1) D.on = false }); bells.clack(me.pos, true); yield* over(0.3, k => { k0 = 1 + 0.1 * sin(k * PI * 3) * (1 - k) })
  // open
  box_(); s.point(0, y + 0.15 * big, 0.1, B); S.smoke(B.clone(), { n: 12, fast: 1.2, size: 0.15 * big, long: 0.6 }); bells.tada(me.pos); S.party(B.clone(), 0.8); me.feel('joy', 3); if (me.mode === 'walk' && !me.busy) { me.robot.play('cheer', { loop: false, then: 'idle', again: true }); me.busy = 1.2 } if (pet || S.e.kind === 'upgrade') { yield* over(0.8); return } const s1 = clamp(0.5 / S.big, 0.16, 1.2), mid = o => s.point(0, y + S.high * s1 / 2 + 0.03 * sin(S.time * 4), 0.1, o); h.on = true; h.turn = a - 2; h.glow = 0.5; S.wide = 0.7
  yield* over(S.slot ? 0.6 : 1.35, (k, t) => { h.size = max(0.01, s1 * back(min(1, k * (S.slot ? 2 : 4)))); mid(h.at); h.turn = a - 2 + t * 3.2; S.shine = 0.9 }); if (S.slot) { yield* S.fly(o => S.worn(o), 0.35, { high: 0.2, size: S.slot === 'aura' ? 1 : 1.15, turns: 0, end: me.turn }); S.wear(); bells.plop(me.pos); me.robot.hop(-0.8) } else { const p = h.at.clone(); yield* over(0.25, k => { h.at.lerpVectors(p, B.set(me.pos.x, me.pos.y + 0.8, me.pos.z), k * k); h.size = s1 * (1 - 0.95 * k) }) } h.on = false; yield* over(0.3)
}
// somebody gives coins while they are somewhere else: a few of them fly up and away
function* given(S, coins) { const { me, bells, stage: { bits } } = S, n = clamp(round(coins / 3), 5, 14), at = new T.Vector3(me.pos.x, me.pos.y + 2.5, me.pos.z); bells.toss(me.pos); bits?.fly({ from: () => S.chest(A), to: at, kind: 'coin', n, long: 0.6, high: 0.3, every: 0.05, size: 0.06, each: i => { bells.coin(at, i, n); bits.burst({ at, kind: 'spark', n: 4, fast: 0.9, up: 1, long: 0.5 }) } }); me.feel('love', 3); yield* over(0.7 + n * 0.05); bells.tada(me.pos, 0.3) }
const SHOWS = { hats, wings, petshop, depot, smackbar, gallery, workshop: plain, scoredesk: plain }, NOTHING = { id: 'present', name: 'present', kind: 'none', price: 0, data: {} }
export class Shows {
  constructor(market) {
    this.market = market; this.stage = market.stage; this.eye = new Eye(this.stage); this.bells = new Bells(this.stage); this.now = null; const go = e => { if (e.isTrusted === false && !globalThis.filming) return; if (this.now && this.now.S.time > 0.5) this.now.S.hurry = true }; addEventListener('keydown', go); addEventListener('pointerdown', go)
  }
  // may I play with me and the eye now? Else the show is a small one, and I go on with what I do
  free(shop) { const { market, stage } = this, { game } = stage; return !!shop && market.here === shop && game.me.mode === 'walk' && game.mode === 'me' && !stage.launch?.film && !game.greet }
  // returns a promise that ends when it is over
  run(S, gen) { return new Promise(done => { this.now = { S, gen, done }; this.market.show_ = S; let r; try { r = gen.next() } catch (e) { console.error(e); r = { done: true } } if (r.done) this.finish() }) }
  start(item, me = this.stage.game.me) {
    if (this.now) this.finish(); const { market } = this, id = item?.id ?? item, [shop, shelf] = market.where(id), e = market.all?.find(e => e.id === id); if (!e) return Promise.resolve(); market.mirror(false); const S = new Scene(this, shop, shelf, e, me); return this.run(S, this.free(shop) ? (SHOWS[shop.id] ?? plain)(S) : sent(S))
  }
  // somebody put coins into something the whole office wants
  donated({ upgrade: u, coins = 10 } = {}) { const { market, stage: { game: { me } } } = this, e = market.all?.find(e => e.id === (u?.id ?? u)), shop = market.shops.find(s => s.id === 'workshop'); if (!e) return Promise.resolve(); if (this.now) this.finish(); const S = new Scene(this, shop, null, e, me); return this.run(S, this.free(shop) && shop.life ? gift(S, coins) : given(S, coins)) }
  // my score, on paper
  print() { const { market, stage: { game: { me }, link } } = this, shop = market.shops.find(s => s.id === 'scoredesk'); if (this.now || !link?.me || !this.free(shop)) return Promise.resolve(); const S = new Scene(this, shop, null, NOTHING, me); return this.run(S, prints(S)) }
  // how strong am I?
  strike() { const { market, stage: { game: { me } } } = this, shop = market.shops.find(s => s.id === 'smackbar'); if (this.now || !this.free(shop) || !shop.life) return Promise.resolve(); const S = new Scene(this, shop, null, market.all?.find(e => e.name === 'smack-hammer') ?? NOTHING, me); return this.run(S, strike(S)) }
  finish() { const n = this.now; if (!n) return; this.now = null; this.market.show_ = null; try { n.gen.return?.() } catch (e) { console.error(e) } n.S.end(); this.last = n.S.force > 0 ? n.S : null; n.done?.() }
  step(dt) {
    const n = this.now; let fast = 1; if (n) { const { S } = n; if (S.time > 0.8 && this.stage.hands?.pad?.buttons.some(b => b.pressed)) S.hurry = true; fast = S.hurry ? 3.5 : 1; const d = min(0.05, dt) * fast; let r; try { r = n.gen.next(d) } catch (e) { console.error(e); r = { done: true } } S.draw(d); if (r.done) this.finish() }
    // the feed may be a moment late: until then I keep on what I bought
    const l = this.last; if (l) { l.force -= dt; if (l.force <= 0) { this.last = null; this.stage.office?.dress?.() } else l.draw(dt) } this.eye.step(dt * fast)
  }
}
