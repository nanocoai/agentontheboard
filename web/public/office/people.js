// Everybody who works in the tower: at desks and bars, on the walk around the open middle, at the rail, in pairs that talk, with
// boxes and trays, and the pets. The nearest ones are real robots with bones, eyes and moods; crowd.js draws all others.
import * as T from 'three/webgpu'
import { ask, phone } from '../engine/load.js'
import { CAST, Crowd, PETS, isBot } from './crowd.js'
import { cornered } from './frame.js'
import { FH, postAt } from './plan.js'
import { DOES, Staff, castOf } from './staff.js'
import { inTower, turnInTower } from './where.js'
import { MIRROR } from './many.js'
const { sin, cos, atan2, hypot, abs, floor, round, PI, min, max, exp } = Math, TAU = PI * 2, wrap = a => a - floor(a / TAU + 0.5) * TAU, X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0)
const rail = (a, r) => [-cos(a) * r, -sin(a) * r], toMiddle = a => atan2(cos(a), sin(a))
export class People {
  constructor(stage) {
    this.stage = stage; const { plan, kit, scene } = stage, all = this.all = []; this.count = 0; this.staff = null
    if (stage.link) this.staff = new (stage.Staff ?? Staff)(this, CAST); else made(this)
    // (room for those who join later, for the pets and for the staff of the house)
    this.crowd = new Crowd(stage); scene.add(this.crowd.build(stage.picture.renderer, max(64, round(all.length * 1.25) + 40)))
    // the real ones
    this.pool = []; this.most = +(ask.get('near') ?? (phone ? 6 : 12)); for (let i = 0; i < this.most + 3; i++) { const r = kit.make(i < this.most ? CAST[i % 6] : CAST[PETS + i % 2]); r.group.visible = false; r.group.traverse(o => o.layers.enable(MIRROR)); scene.add(r.group); this.pool.push(r) }
    this.t = 0; this.now = 0; this.guests = []; this.walk(0)
  }
  // somebody new, or gone
  add(o) { const p = { id: this.count++, cast: 0, at: new T.Vector3(), turn: 0, clip: 'idle', speed: 1, phase: 0, mood: 'happy', size: 1, A: 0, half: PI, zone: this.stage.tower.hall, floor: 0, met: -99, wait: 0, soul: null, worn: {}, ...o }; this.all.push(p); return p }
  drop(p) { if (p.robot) this.free(p.robot); const i = this.all.indexOf(p); if (i >= 0) this.all.splice(i, 1) }
  // you as one of them, for the picture of the whole tower
  you(me) { this.me = me; this.mine = { cast: max(0, CAST.indexOf(me.robot.id)), at: me.pos, turn: 0, clip: 'wave', speed: 1, phase: 0, mood: 'joy', size: 1, A: 0, half: PI, zone: this.stage.tower.hall, floor: 0, robot: me.robot, you: true }; this.all.push(this.mine) }
  walk(dt) {
    if (this.flying) return; const me = this.me, near = me && me.mode === 'walk'
    for (const p of this.all) if (p.walks) {
      if (p.held) continue; if (p.wait > 0) p.wait -= dt; else {
        if (p.pet) { p.next = (p.next ?? 2 + p.phase * 6) - dt; if (p.next < 0) { const on = p.clip === 'walk'; this.does(p, on ? (p.phase * 97 % 1 < 0.6 ? 'sit' : 'idle') : 'walk'); p.next = on ? 3 + (p.phase * 31 % 1) * 5 : 4 + (p.phase * 17 % 1) * 7; if (!on && p.phase * 53 % 1 < 0.4) p.way *= -1 } }
        // nobody walks into you
        if (near && me.floor === p.floor && !p.pet) { const l = hypot(p.at.x - me.pos.x, p.at.z - me.pos.z); if (l < 1.15 && wrap(atan2(-me.pos.z, -me.pos.x) - p.a) * p.way > 0) { p.wait = 0.5; p.jam = (p.jam ?? 0) + 1; if (p.jam > 3) { p.jam = 0; p.way *= -1 } // (or turns round, when you stay)
           if (p.robot && !p.load) p.robot.play('idle'); p.stood = true; continue } } if (p.stood) { p.stood = false; p.jam = 0; p.robot?.play(p.clip, { speed: p.speed }) }
        if (p.clip === 'walk' || p.clip === 'carry') p.a += p.way * dt * p.go / p.r
      }
      p.A = p.a = wrap(p.a); p.at.set(-cos(p.a) * p.r, p.floor * FH, -sin(p.a) * p.r); if (!(p.wait > 0)) p.turn = atan2(sin(p.a) * p.way, -cos(p.a) * p.way)
    }
  }
  // whoever stands in your way hops to the side, and goes back to their place when you have passed
  aside(dt) {
    const { me } = this; if (!me || this.flying) return; const [vx, vz] = me.v ?? [0, 0], s = hypot(vx, vz), on = (me.mode === 'walk' || me.car && !me.rides) && s > 0.5, far = me.car ? 1.3 + s * 0.34 : 1.5, reach = max(2, far), wide = me.car ? 1.02 : 0.96 // (a car comes faster: they see it from farther away)
    for (const p of this.all) {
      if (p.pet || p.sits || p.lean || p.you || p.trip || p.remote || p.visit?.fixed || !p.give?.[0] && !p.give?.[1] && !(on && p.floor === me.floor && abs(p.at.x - me.pos.x) < reach && abs(p.at.z - me.pos.z) < reach)) continue; const b = p.walks ? p.at : p.base ??= p.at.clone(), q = p.give ??= [0, 0]; let x = 0, z = 0
      if (on && p.floor === me.floor) { const dx = b.x - me.pos.x, dz = b.z - me.pos.z, ahead = (dx * vx + dz * vz) / s, side = (dz * vx - dx * vz) / s, nx = -vz / s, nz = vx / s; if (ahead > -0.7 && ahead < far && abs(side) < wide) {
        // to the side where there is room: not into the rail, a wall or a table
        if (!p.to) { const own = side < 0 ? -1 : 1, [X0, Z0] = me.free(p.floor, b.x, b.z), room = w => { const k = wide * w - side, [X, Z] = me.free(p.floor, b.x + nx * k, b.z + nz * k); return ((X - X0) * nx + (Z - Z0) * nz) / k }, a = room(own); p.to = a > 0.6 || a > room(-own) ? own : -own }
        const k = wide * p.to - side; x = nx * k; z = nz * k
      } }
      const away = x || z; if (!away) p.to = 0; const k = 1 - exp(-dt * (away ? me.car ? 14 : 9 : 1.7)); if (!away && hypot(...q) < 0.004) { if (q[0] || q[1]) { q[0] = q[1] = 0; p.hopped = false; if (!p.walks) p.at.copy(b) } continue }
      if (hypot(x, z) > 0.2 && !p.hopped) { p.hopped = true; p.robot?.hop?.(0.6); if (this.now - (this.gave ?? -9) > 0.3) { this.gave = this.now; this.stage.noise?.puff() } }
      q[0] += (x - q[0]) * k; q[1] += (z - q[1]) * k; const [X, Z] = me.free(p.floor, b.x + q[0], b.z + q[1]), [X0, Z0] = me.free(p.floor, b.x, b.z); p.at.x = b.x + X - X0; p.at.z = b.z + Z - Z0
    }
  }
  does(p, clip, speed = 1) { p.clip = clip; p.speed = speed; p.robot?.play(clip, { speed }) }
  // who gets a real body: the nearest ones, and nobody changes while it stays among them
  nearest(camera) {
    const c = camera.position, best = [], you = this.me?.mode === 'walk' ? this.me : null; for (const a of this.all) { if (a.you || this.flying && a.floor !== this.stage.tower.home && this.stage.tower.apart.value) continue; const d = a.at.distanceToSquared(c) - (a.robot ? 5 : 0) - (a.wanted || a.visit?.fixed ? 90 : 0) - (you && a.floor === you.floor && a.at.distanceToSquared(you.pos) < 7 ? 45 : 0) + (abs(a.at.y + 0.8 - c.y) > 3 ? 40 : 0); a.near = d; if (d < 110) best.push(a) } return best.sort((a, b) => a.near - b.near)
  }
  choose(camera) {
    const { pool, crowd } = this, best = this.nearest(camera)
    const quota = CAST.map((id, i) => isBot(i) && this.staff ? 7 : pool.filter(r => r.id === id).length), want = new Set(); let many = 0; for (const a of best) if (quota[a.cast] > 0 && (a.pet || many < this.most)) { quota[a.cast]--; if (!a.pet) many++; want.add(a) }
    for (const r of pool) if (r.who && !want.has(r.who)) this.free(r)
    for (const a of want) if (!a.robot) { const r = pool.find(r => !r.who && r.id === CAST[a.cast]) ?? this.more(CAST[a.cast]); if (!r) continue; r.who = a; a.robot = r; r.paint?.(a.style); a.face = undefined; r.gone = 0; r.group.visible = true; r.place(a.at.x, a.at.z, a.turn, a.at.y); if (a.lean) r.group.quaternion.copy(a.lean); r.group.scale.setScalar(a.size); r.play(a.clip, { fade: 0, speed: a.speed, from: crowd.now(a), again: true }); r.feel(a.mood); r.lookAt(null); r.update(0.01); if (a.load !== undefined) { const m = r.cargo ??= new T.Mesh(undefined, this.stage.kit.plain); this.carry(r, a.load) } else if (r.cargo) r.cargo.visible = false }
  }
  more(id) { const r = this.stage.kit.make(id); r.group.visible = false; r.group.traverse(o => o.layers.enable(MIRROR)); this.stage.scene.add(r.group); this.pool.push(r); return r }
  // nobody has this body any more: its robots go (looks/own.js)
  let(id) { this.pool = this.pool.filter(r => { if (r.id !== id) return true; if (r.who) this.free(r); r.group.removeFromParent(); r.mesh.skeleton.dispose(); const { all } = this.stage.kit, i = all.indexOf(r); if (i >= 0) all.splice(i, 1); return false }) }
  // somebody has another body from now on: another robot of the six, or a character that has arrived
  recast(p, cast) { if (p.cast === cast) return; if (p.you) return this.become(cast); if (p.robot) this.free(p.robot); p.cast = cast; this.t = 0 }
  // you too: the new robot stands where the old one stood, and does what it did
  become(cast) {
    const { me, mine, stage } = this, old = me.robot, r = stage.kit.make(CAST[cast]), on = old.clips.at(-1); mine.cast = cast; r.group.traverse(o => { o.layers.mask = old.group.layers.mask | o.layers.mask }); r.at.copy(old.at); r.group.quaternion.copy(old.group.quaternion); r.group.scale.copy(old.group.scale); r.group.visible = old.group.visible
    if (r.moves[on.name]) r.play(on.name, { fade: 0, speed: on.speed, loop: on.loop, then: on.then, from: Math.min(0.99, on.t / on.m.long) }); r.feel(old.now); r.aim = old.aim; r.paint(mine.style); stage.scene.add(r.group); stage.scene.remove(old.group); old.mesh.skeleton.dispose(); stage.kit.all.splice(stage.kit.all.indexOf(old), 1); me.robot = r; if (mine.robot) mine.robot = r; const i = this.guests.indexOf(old); if (i >= 0) this.guests[i] = r; me.became?.(old); if (stage.wear) stage.wear.mine = undefined; r.update(0.001)
  }
  free(r) { const a = r.who; if (a) { const on = r.clips.at(-1); if (on.name === a.clip) this.crowd.since(a, on.t / on.m.long); a.robot = null } r.who = null; r.group.visible = false }
  // the box, the books or the tray in the arms of a real one
  carry(r, i) { const m = r.cargo; if (!m.parent) { r.bone.body.add(m); const b = r.model.rest[2]; m.position.set(-b[0], -b[1], -b[2]); m.castShadow = true; m.layers.enable(MIRROR); m.layers.enable(2) } const g = this.loads ??= this.crowd.loads.map(l => { const q = l.meshes[0].geometry, n = q.attributes.position.count, o = new T.BufferGeometry(), copy = (a, k) => { const B = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) B[i * 4 + j] = Math.round([a.getX(i), a.getY(i), a.getZ(i), a.getW(i)][j] * k); return B }; o.setAttribute('position', q.attributes.position); const N = q.attributes.normal, nn = new Int8Array(n * 4); for (let i = 0; i < n; i++) { nn[i * 4] = N.getX(i) * 127; nn[i * 4 + 1] = N.getY(i) * 127; nn[i * 4 + 2] = N.getZ(i) * 127 } o.setAttribute('normal', new T.BufferAttribute(nn, 4, true)); o.setAttribute('tint', new T.BufferAttribute(copy(q.attributes.tint, 255), 4, true)); o.setAttribute('surf', new T.BufferAttribute(copy(q.attributes.surf, 255), 4, true)); o.setAttribute('uv', new T.BufferAttribute(new Uint16Array(n * 2), 2, true)); o.setIndex(q.index); return o }); m.geometry = g[i]; m.visible = true }
  hide(on) { if (this.hidden === on) return; this.hidden = on; this.t = 0; if (on) for (const r of this.pool) if (r.who) this.free(r); if (this.mine) { this.mine.robot = on ? null : this.me.robot; if (on) { const { me, mine } = this; mine.floor = me.floor; const p = me.inRoom; mine.A = p ? p.A : atan2(-me.pos.z, -me.pos.x); mine.half = p ? p.data[8] : PI; mine.zone = p ? p.data[11] : this.stage.tower.hall; mine.turn = toMiddle(mine.A) } } }
  update(dt, camera) {
    this.now += dt; this.staff?.update(dt); this.walk(dt); if (!this.hidden) this.aside(dt); if (!this.hidden) { this.t -= dt; if (this.t <= 0) { this.t = 0.2; this.choose(camera) } } const me = this.me
    for (const r of this.pool) if (r.who) try {
      const p = r.who; if (p.fly || p.trip && p.lean) { r.at.copy(p.at); r.group.quaternion.copy(p.lean); p.face = p.turn } else if (p.walks || p.trip || p.remote) { r.at.copy(p.at); p.face = (p.face ?? p.turn) + wrap(p.turn - (p.face ?? p.turn)) * (1 - exp(-dt * 8)); r.group.rotation.set(0, p.face, 0) } else if (p.base) { r.at.x = p.at.x; r.at.z = p.at.z }
      // they notice you: eyes and head first, and a wave from those who have a hand free
      if (me && (!p.lean || p.fly)) { const l = p.at.distanceTo(me.pos), same = abs(p.at.y - me.pos.y) < 1.5, sees = same && l < 6; r.lookAt(sees ? this.eye ??= new T.Vector3() : null); if (sees) { this.eye.copy(me.pos); this.eye.y += 1.15; if (l < 3.5 && this.now - p.met > 16 && (me.mode === 'walk' || me.mode === 'float')) { p.met = this.now; r.feel(['joy', 'excited', 'happy'][p.id % 3], 2.2); this.stage.noise?.hello(p, r); if ((!p.sits || p.fly) && !p.load && !p.pet) { p.wait = p.walks ? 1.5 : 0; if (p.walks) p.turn = atan2(me.pos.x - p.at.x, me.pos.z - p.at.z); r.play('wave', { loop: false, then: p.clip, again: true }) } else r.hop?.(0.5) } } }
      r.update(dt)
      // who stands right in front of the eye makes room for it; and near it, of whom only a round back is in a corner of the picture
      { const c = camera.position, h = r.model.tall * 0.5, d = hypot(r.at.x - c.x, r.at.z - c.z, (r.at.y + h - c.y) * 0.8), o = this.me?.pos, ux = o ? o.x - c.x : 0, uz = o ? o.z - c.z : 0, L = hypot(ux, uz), t = L ? ((r.at.x - c.x) * ux + (r.at.z - c.z) * uz) / L : 0, off = L ? abs((r.at.x - c.x) * uz - (r.at.z - c.z) * ux) / L : 9, want = d < 1.25 || !p.queue && cornered(camera, r.at.x, r.at.y + h, r.at.z, r.gone > 0) || t > 0 && t < L - 0.95 && t < 2.4 && off < 0.62 && abs(r.at.y - o.y) < 1 ? 0 : 1; r.gone = max(0, min(1, (r.gone ?? 0) + (want ? -dt : dt) * 5)); r.group.visible = r.gone < 1; if (r.gone > 0 || r.shrunk) r.group.scale.setScalar((p.size ?? 1) * (1 - r.gone * 0.6)); r.shrunk = r.gone > 0 }
    } catch (e) { const p = r.who; r.who = null; r.group.visible = false; if (p) { p.robot = null; this.staff?.broke(p, e) } } // (the crowd draws them until they have a body again)
    this.shade(camera)
  }
  // everybody stops and looks to the middle: some cheer, some hold on to what they have; and back to work
  excite(on) {
    for (const p of this.all) { if (p.pet || p.you || p.trip || p.remote || p.spot?.lie) continue; if (on && !p.old) { p.old = [p.clip, p.speed, p.mood, p.turn, p.sits]; p.mood = ['surprised', 'excited', 'joy', 'excited'][p.id % 4]; if (p.walks) { p.held = true; p.turn = toMiddle(p.a ?? p.A) } if (!p.sits || !p.spot) { p.clip = p.load !== undefined ? 'hold' : ['cheer', 'hold', 'cheer', 'wave'][p.id % 4]; p.speed = 0.9 + (p.id * 0.37 % 1) * 0.35 } } else if (!on && p.old) { [p.clip, p.speed, p.mood, p.turn] = p.old; p.old = null; p.held = false } else continue; if (p.robot) { p.robot.play(p.clip, { speed: p.speed }); p.robot.feel(p.mood) } }
  }
  // after the tower knows what is in the picture
  draw(dt, camera) { this.crowd.update(dt, this.all, camera, true) }
  // the soft dark under those who are nearest: one for the body, one under each foot. All others have a painted spot.
  shade(camera) { const { light } = this.stage, c = camera.position, l = this.pool.filter(r => r.who && (r.model.tall > 1 || r.model.own)).concat(this.guests.filter(r => r.group.visible)).sort((a, b) => a.at.distanceToSquared(c) - b.at.distanceToSquared(c)); l.forEach((r, i) => { r.blobbed = i < 6; const here = 1 - (r.gone ?? 0); if (!r.blobbed || here <= 0) return; const h = r.model.tall * here; light.blob(r.at.x, r.at.y + h * 0.3, r.at.z, h * 0.22); if (r.bone.kneeL) for (const k of ['kneeL', 'kneeR']) { const p = r.point(k, this.v ??= new T.Vector3()); light.blob(p.x, max(r.at.y + 0.05, p.y - 0.14), p.z, 0.1 * here) } }) }
}
// A made-up crowd for a tower without an office (only ?plan=small, normal or huge: to test big towers).
function made(people) {
  const { stage, all } = people, { tower, plan } = stage; let s = 91; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, pick = l => l[floor(rnd() * l.length)]
    const one = o => people.add({ cast: floor(rnd() * 6), phase: rnd(), size: 0.96 + rnd() * 0.08, ...o })
    for (const place of tower.places) if (place.room || place.title) {
      const { spots } = tower.kinds[place.kind].info, { A, floor: f } = place, room = place.room ?? { people: 2, seed: place.id }, order = spots.map((_, i) => i).sort((a, b) => (a * 7 + room.seed) % 11 - (b * 7 + room.seed) % 11); let last = -1; { const i = order.findIndex(i => spots[i].move === 'pong'), j = order.findLastIndex(i => spots[i].move === 'pong'); if (i >= 0 && j > i) { const [a, b] = [order[i], order[j]]; order.splice(j, 1); order.splice(i, 1); order.unshift(a, b) } } if (order.length && spots[order[0]].move === 'pong') room.people = max(2, room.people); if (place.kind === 'theatre') { order.sort((a, b) => !!spots[b].sing - !!spots[a].sing); room.people = max(6, room.people) }
      for (let i = 0; i < min(room.people, spots.length); i++) {
        const q = spots[order[i]], [clip, speed, moods] = DOES[q.lie ? 'sleep' : q.sing ? 'sing' : q.sit ? 'sit' : q.move] ?? DOES.idle; let cast = floor(rnd() * 6); if (cast === last) cast = (cast + 1) % 6; last = cast; const p = one({ cast, place, spot: q, ...(q.sing && { phase: 0.1 }), floor: f, A, half: place.data[8], zone: place.data[11], turn: turnInTower(A, q.turn), clip, speed: speed * (q.sing ? 1 : 0.92 + rnd() * 0.16), mood: pick(moods), sits: !!q.sit || !!q.lie || ['type', 'sit', 'sip'].includes(q.move) }); inTower(A, f, q.x, q.y ?? 0, q.z, p.at)
        if (q.lie) { p.lean = new T.Quaternion().setFromAxisAngle(Y, p.turn).multiply(new T.Quaternion().setFromAxisAngle(X, -1.18)); const up = new T.Vector3(0, 1, 0).applyQuaternion(p.lean); p.at.addScaledVector(up, -0.62); p.at.y += 0.12 }
      }
    }
    // around the open middle, floor by floor: some walk, some carry, some stand at the rail, some talk in pairs, a pet here and there
    const F = plan.floors.length; let left = plan.walkers, i = 0; const free = plan.floors.map((f, y) => ({ y, taken: [(f.bridge + 0.5) * PI / 6, (f.bridge + 6.5) * PI / 6, postAt(y) - 0.08, postAt(y) + 0.08] })), room = (l, wide) => { for (let k = 0; k < 30; k++) { const a = rnd() * TAU; if (l.taken.every(b => abs(wrap(a - b)) > wide + 0.17)) { l.taken.push(a); return a } } return null }
    while (left > 0) {
      const l = free[(i * 7 + floor(i / F)) % F], y = l.y, kind = ['walk', 'rail', 'carry', 'pair', 'walk', 'rail', 'pet', 'carry', 'wave'][(i + y) % 9]; i++
      if (kind === 'walk' || kind === 'carry') { one({ floor: y, walks: true, a: rnd() * TAU, r: 5.98 + rnd() * 0.1, way: (y + i) % 2 ? 1 : -1, clip: kind, load: kind === 'carry' ? floor(rnd() * 3) : undefined, go: 0.86 + rnd() * 0.12, mood: pick(['happy', 'content', 'wonder', 'excited']) }); left-- } else if (kind === 'pair') { const a = room(l, 0.34); if (a !== null) for (const q of [-1, 1]) { const b = a + q * 0.115, [x, z] = rail(b, 5.12); one({ floor: y, A: b, at: new T.Vector3(x, y * FH, z), turn: atan2(-sin(a) * -q, cos(a) * -q) + q * 0.35, clip: q > 0 ? 'talk' : 'idle', mood: q > 0 ? pick(['excited', 'happy', 'wonder']) : pick(['happy', 'content', 'thinking']) }); left-- } }
      else if (kind === 'pet') { one({ cast: PETS + floor(rnd() * 2), floor: y, walks: true, pet: true, a: rnd() * TAU, r: 5.5, way: rnd() < 0.5 ? 1 : -1, clip: 'walk', go: 0.8, size: 1 }); left -= 0.5 } else { const a = room(l, 0.2); if (a !== null) { const [x, z] = rail(a, 5.02); one({ floor: y, A: a, at: new T.Vector3(x, y * FH, z), turn: toMiddle(a) + (rnd() - 0.5) * 0.5, clip: kind === 'wave' ? 'wave' : pick(['idle', 'sip', 'idle']), speed: kind === 'wave' ? 0.9 : 1, mood: kind === 'wave' ? 'joy' : pick(['wonder', 'happy', 'content']) }) } left-- }
      if (i > 5000) break
    }
}
export { CAST, TAU }
