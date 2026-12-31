// SPDX-License-Identifier: Apache-2.0
// What people wear: a hat on the head, something on the back, a light around them. Everybody shows what the feed says
// (p.worn = { hat, back, aura, outfit }, see people.js), the robots near the eye and those in the crowd; you also show what you try on.
//   wear.update(dt, camera)      once in every frame: after people.draw, before items.draw
//   p.hatUp                      how many metres somebody is taller than without a hat (for the sign with the name)
// One hat fits six very different heads: it is stretched to the outline of the head at the height where it sits (fit.js), so it never
// floats and never cuts through a face. A cape lies around the back and swings, wings beat, a feeler comes out through a brass ring.
// Clothes for the whole body are sewn for it (outfits.js): under them a hat sits a little further out, and so does what is on the back.
import * as T from 'three/webgpu'
import { again, phone } from '../engine/load.js'
import { CAST } from './crowd.js'
import { BACK, CAPE, FEELERS, FIT, HAT, PHONES, SHADES, clamp, fits, kin, mix, sits, topOf, wide } from './fit.js'
import { FH } from './plan.js'
const { sin, cos, abs, min, max, floor, hypot, exp, PI } = Math, BOTS = Object.keys(BACK), REST = 0.343, SIT = 0.25
const M = new T.Matrix4(), N = new T.Matrix4(), P = new T.Vector3(), P2 = new T.Vector3(), V = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), QB = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), Y = new T.Vector3(0, 1, 0), BALL = new T.Sphere(new T.Vector3(), 1.5)
// a spring that is never faster than the frame allows
const swing = (s, to, dt, stiff, damp) => { const n = dt > 0.012 ? 2 : 1, h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * stiff - s.v * damp) * h; s.x += s.v * h } return s.x }
export class Wear {
  constructor(stage) {
    this.stage = stage; this.far = phone ? 40 : 75; this.time = 0; this.found = new Map(); const { array } = stage.items.fits
    BOTS.forEach((id, i) => { const [long, flat, round, hem, tall] = CAPE[id]; for (const [k, short, slim] of [[1, 1, 1], [7, 0.68, 0.84]]) { array[(i + k) * 2].set((long - 0.063) / 0.165, hem / 0.42 * slim, tall * short, round); array[(i + k) * 2 + 1].set(flat, 0.5, k > 1 ? 0.85 : 0, 0) } }) /* the second six are for a chair with a high back: there it ends at the seat and has hardly a fold */
  }
  // where the body of somebody is now: a matrix from the frame of the standing robot into the tower. The real ones have a bone, the others a row in the table of all poses
  frame(p) {
    const r = p.robot; if (r) { if (!r.group.visible) return false; const b = r.bone.body; b.updateWorldMatrix(true, false); M.copy(b.matrixWorld).multiply(N.makeTranslation(0, -(r.model.rest?.[2][1] ?? REST), 0)); return true }
    this.stage.people.crowd.body(p, N); M.compose(p.at, p.lean ?? Q.setFromAxisAngle(Y, p.turn), S.setScalar(p.size ?? 1)).multiply(N); return true
  }
  update(dt, camera) {
    const { people, tower, link } = this.stage, c = camera.position, F = tower.bent.value > 1e-4 || tower.apart.value ? null : tower.frustum; this.time += dt; for (const p of people.all) {
      let w = p.you ? p.worn ?? link?.person?.(link.me)?.avatar?.worn : p.worn; if (p.bare && w?.hat) w = { ...w, hat: null }; if (!w?.hat) p.hatUp = 0; const on = p.clothes = w?.outfit ? this.clothes(p, w, c) : null; if (p.you) this.own(p, w); if (on && !w.hat) p.hatUp = max(0, on.top - (this.stage.kit.models[CAST[p.cast]]?.tall ?? 1.56)) * (p.size ?? 1); if (!w || !(w.hat || w.back || w.aura) || p.pet === true || !fits(CAST[p.cast]) || !tower.looks[p.floor] && !p.you) continue; const d = p.at.distanceTo(c); if (d > this.far) continue; if (F && !p.you) { BALL.center.set(p.at.x, p.at.y + 0.9, p.at.z); if (!F.intersectsSphere(BALL)) continue } this.dress(p, w, dt, camera, d)
    } this.outfits?.end(); this.stage.smacks?.draw(camera)
  }
  // Clothes for the whole body. The tailor comes when the first of them is in sight, and until something is sewn one goes as one is
  clothes(p, w, c) {
    const far = p.at.distanceTo(c); if (this.outfits) return this.outfits.wears(p, w.outfit, { bare: !!w.hat, far }); if (this.outfits === undefined && far < this.far) this.tailor(); return null
  }
  /** Whoever wants clothes sewn for somebody who is not in sight asks here (looks/portrait.js) */
  tailor() { return this.sews ??= (this.outfits = null, again(() => import('./outfits.js'))).then(m => this.outfits = new m.Outfits(this.stage)).catch(e => { console.warn('outfits:', e.message); return null }) }
  dress(p, w, dt, camera, d = 0) {
    const { items } = this.stage; if (!this.frame(p)) return; const id = CAST[p.cast], e = M.elements, size = (hypot(e[0], e[1], e[2]) + hypot(e[4], e[5], e[6]) + hypot(e[8], e[9], e[10])) / 3, o = p.wearing ??= { at: new T.Vector3(0, -999, 0), v: new T.Vector3(), t: 0, back: { x: 0.1, v: 0 }, side: { x: 0, v: 0 }, hat: { x: 0, v: 0 }, beat: 0, up: 0 }; M.decompose(P, QB, S)
    // how the shoulders move, in the frame of the body
    V.set(0, 1, 0).applyMatrix4(M); if (this.time - o.t > 0.2 || dt <= 0 || V.distanceToSquared(o.at) > 2) { o.at.copy(V); o.v.set(0, 0, 0); o.up = 0 } else { const k = 1 - exp(-dt * 14), was = o.v.y; o.v.x += ((V.x - o.at.x) / dt - o.v.x) * k; o.v.y += ((V.y - o.at.y) / dt - o.v.y) * k; o.v.z += ((V.z - o.at.z) / dt - o.v.z) * k; o.up = (o.v.y - was) / dt; o.at.copy(V) } o.t = this.time
    if (w.hat) this.hat(p, items.find(w.hat) ?? 'present', id, size, dt, camera, d, o); if (w.back && !p.clothes?.full && BACK[id]) this.back(p, items.find(w.back) ?? 'present', id, size, dt, camera, o); if (w.aura) items.add(w.aura, { at: this.feet(p), size: p.size ?? 1, place: p, turn: p.turn, who: p }, camera)
  }
  // where somebody stands, for the light around them
  feet(p) { return p.at }
  // puts one thing on: at x, y, z in the frame of the standing robot, turned by Q2
  put(p, name, x, y, z, size, camera, more) { this.stage.items.add(name, { at: P.set(x, y, z).applyMatrix4(M), spin: Q.copy(QB).multiply(Q2), size, place: p, spot: false, ...more }, camera) }
  // what somebody has in the hand for a moment (smacks.js), turned like grip.js says
  held(p, hand, name, turn, size, camera) { hand.updateWorldMatrix(true, false); N.copy(hand.matrixWorld); N.elements[13] -= this.lifted(p); N.decompose(P, Q, S); this.stage.items.add(name, { at: P, spin: Q.multiply(Q2.fromArray(turn)), size: size * (p.size ?? 1), place: p, spot: false }, camera) }
  // how much higher than its place somebody is drawn (house/wear.js)
  lifted() { return 0 }
  tilt(back = 0, side = 0, turn = 0) { return Q2.setFromEuler(E.set(-back, turn, side)) }
  // ---- heads
  hat(p, name, id, size, dt, camera, d, o) {
    const { items } = this.stage; p.hatUp = 0
    if (!(name === 'headphones' ? PHONES : name === 'shades' || name === 'vr-headset' ? SHADES : FIT)[id]) return // (somebody's own model has no ears that we know of)
    if (name === 'headphones') { const [w, y, top, k, broad] = PHONES[id], tall = ((top - y) / k - 0.085) / 0.212; this.tilt(); return this.put(p, name, 0, y + k * (0.19 * tall + 0.085), 0, size * k, camera, { stretch: [(w / k - 0.004) / 0.25, tall, broad] }) }
    if (name === 'shades') { const [y, z, k, broad, high] = SHADES[id]; this.tilt(-0.5); P2.set(0, -0.038 * high, 0.118).multiplyScalar(k).applyQuaternion(Q2); return this.put(p, name, 0, y - P2.y, z + 0.035 - P2.z, size * k, camera, { stretch: [broad, high, 1] }) }
    // two straps: one round the head at the height of the eyes, one over the top. Before the face it stands as far out as the face does
    if (name === 'vr-headset') { const [y, z] = SHADES[id], [a, b] = wide(id, y).map(v => v + (p.clothes?.hood ?? 0)), k = (z + b) / 0.493, tall = (topOf(id) + (p.clothes?.hood ?? 0) - y + 0.02) / 0.236; this.tilt(); return this.put(p, name, 0, y + 0.22 * tall, z - 0.241 * k, size, camera, { stretch: [a / 0.254, tall, k] }) }
    // it hops up a little when its wearer comes down from a jump
    if (d < 13 && dt > 0) { swing(o.hat, 0, dt, 170, 15); o.hat.v -= clamp(o.up, -30, 30) * 0.5 * dt; if (o.hat.x < 0) { o.hat.x = 0; o.hat.v = abs(o.hat.v) * 0.25 } else if (o.hat.x > 0.09) { o.hat.x = 0.09; o.hat.v = 0 } } else o.hat.x = 0
    const h = HAT[name], f = h && sits(id, name); if (!f) { this.tilt(); return this.put(p, name, 0, 1.4 + o.hat.x, 0, size * 0.9, camera) }
    const on = p.clothes, [at, tall, back = 0, side = 0, own, [ox, oz] = [0, 0]] = f, [a, b] = wide(id, at).map(v => v + (on?.hood ?? 0)), y = on?.box || at + (on?.hood ?? 0) * 0.7, kx = own?.[0] ?? a / h[0], kz = own?.[1] ?? b / h[0]; this.tilt(back, side); P2.set(0, h[1] * tall, 0).applyQuaternion(Q2); const x = P2.x + ox, Y1 = y + P2.y, z = P2.z + oz; this.put(p, name, x, Y1 + o.hat.x, z, size, camera, { stretch: [kx, tall, kz] }); p.hatUp = max(0, Y1 + items.size(name).hi[1] * tall - (this.stage.kit.models[id]?.tall ?? 1.56)) * size
    if (FEELERS[id] && name !== 'halo' && !on?.hood && !on?.box && d < (phone ? 7 : 14)) for (const r of this.rings(id, name, x, Y1, z, [kx, tall, kz])) { Q2.copy(r.q); this.put(p, 'eyelet', r.at[0], r.at[1] + o.hat.x, r.at[2], size * 0.021, camera) }
  }
  // where the feelers of a head come out of a hat: the last place where their lines go through its cloth, and which way the cloth looks there
  rings(id, name, x, y, z, k) {
    const key = id + name, done = this.found.get(key); if (done) return done; const { cpu } = this.stage.items.book[name] ?? {}; if (!cpu) return []; const { pos, idx } = cpu, out = [], A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), ray = new T.Ray(), hit = new T.Vector3(), corner = i => new T.Vector3(pos[i * 3] * k[0], pos[i * 3 + 1] * k[1], pos[i * 3 + 2] * k[2]).applyQuaternion(Q2).add(new T.Vector3(x, y, z)), tri = []; for (let i = 0; i < idx.length; i += 3) if (name !== 'crown' || pos[idx[i] * 3 + 1] < 0.085) tri.push([corner(idx[i]), corner(idx[i + 1]), corner(idx[i + 2])])
    for (const line of FEELERS[id]) { let last = null; for (let i = 1; i < line.length; i++) { B.fromArray(line[i - 1]); C.fromArray(line[i]).sub(B); const long = C.length(); ray.set(B, C.divideScalar(long)); let far = -1; for (const [a, b, c] of tri) { if (!ray.intersectTriangle(a, b, c, false, hit)) continue; const l = hit.distanceTo(ray.origin); if (l < long && l > far) { far = l; const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); if (n.dot(ray.direction) < 0) n.negate(); last = { at: hit.toArray(), q: new T.Quaternion().setFromUnitVectors(Y, n) } } } } if (last && A.fromArray(line.at(-1)).distanceTo(B.fromArray(last.at)) > 0.05) out.push(last) }
    this.found.set(key, out); return out
  }
  // ---- backs
  back(p, name, id, size, dt, camera, o) {
    const [y, k, out] = BACK[id], z = wide(id, y)[1] + (p.clothes?.back ?? 0), sits = p.you ? this.stage.game.me.mode === 'sit' : p.sits && !p.fly, lies = !!p.spot?.lie && !p.trip && !p.fly, e = M.elements, vx = (o.v.x * e[0] + o.v.y * e[1] + o.v.z * e[2]) / size, vz = (o.v.x * e[8] + o.v.y * e[9] + o.v.z * e[10]) / size, free = p.fly || p.you && this.stage.game.me.mode === 'float', t = this.time + p.phase * 17, seat = sits && !p.trip ? this.stage.desk?.under(p) : null
    if (name === 'cape') {
      // it flows behind whoever runs, flies up when one falls, and hangs over the back of a chair
      const fast = hypot(vx, vz), high = !!seat?.chair?.high, to = lies ? 0 : free ? 0.75 + 0.35 * sin(t * 0.7) : (sits && !high ? 0.2 : -out * 1.1 - 0.08) + clamp(vz, -0.2, 4) * 0.33 + clamp(-o.v.y, -0.6, 6) * 0.24; swing(o.back, clamp(to, -0.2, 1.7), dt, 42, 7); swing(o.side, clamp(-vx * 0.22, -0.7, 0.7) + (free ? 0.2 * sin(t * 0.5) : 0), dt, 34, 6)
      const lean = lies ? 0 : out + (sits && !high ? max(0.05, 0.22 - out) : 0) + max(0, e[9] / size) * 0.7; this.tilt(-lean); return this.put(p, name, 0, y, -z - 0.022, size, camera, { swing: [clamp(o.back.x, -0.35, 1.9), clamp(o.side.x, -0.8, 0.8), (high ? 0.04 : min(1.5, 0.18 + fast * 0.3 + (free ? 0.4 : 0))) + 4 * (BOTS.indexOf(kin(id)) + (high ? 7 : 1))] })
    }
    if (name === 'wings') {
      // they beat when one jumps, falls or flies, else they breathe
      const want = free || p.trip && p.lean ? 0.55 : clamp(abs(o.v.y) * 0.8 - 0.4, 0, 1); o.beat += (want - o.beat) * (1 - exp(-dt * (want > o.beat ? 14 : 2.6))); const w = t * mix(1.5, 13, min(1, o.beat * 2)), a = o.wing = (o.wing ?? 0) + dt * mix(1.5, 14, min(1, o.beat * 1.6)), rest = sits || lies ? 0.85 : 0.42 + clamp(vz, 0, 4) * 0.1, b = o.beat; void w
      this.tilt(); return this.put(p, name, 0, y - 0.05, -z + 0.01, size * 1.1, camera, { swing: [rest + sin(a) * mix(0.05, 0.42, b) - 0.12 * b, rest + sin(a - 0.8) * mix(0.05, 0.62, b) - 0.12 * b, sin(a + 0.6) * mix(0.03, 0.42, b)] })
    }
    // whoever sits puts the pack down beside the chair. (Both fly when the crane carries the garden: then the floor is as high as its people are)
    if ((sits || lies) && !p.trip) { if (lies) return; const u = p.turn, desk = !p.spot || p.spot.move === 'type', behind = seat && !seat.bag, a = behind ? 0.12 : desk ? 0.62 + (seat?.wide ?? 0) : 0.52, f = behind ? -0.72 - (seat.chair?.back ?? 0.4) + 0.4 : desk ? -0.06 : 0.42, tall = name === 'jetpack' ? 0.471 : name === 'guitar' ? 0.538 : 0.435; P.set(p.at.x + (cos(u) * a + sin(u) * f) * size, (p.lift === undefined ? p.floor * FH : p.at.y - (p.spot?.y ?? 0)) + tall * k * size, p.at.z + (-sin(u) * a + cos(u) * f) * size); return this.stage.items.add(name, { at: P, spin: Q.setFromEuler(E.set(-0.1, u + (behind ? 0.2 : 2.6), 0.05, 'YXZ')), size: size * k, place: p, spot: false }, camera) }
    this.tilt(); this.put(p, name, 0, y - 0.03, -z - 0.005, size * k, camera); if (name !== 'present' && !p.clothes) this.put(p, 'straps-' + kin(id), 0, 0, 0, size, camera)
  }
  // you have a pack and small things of your own on your back: they make room for what you bought. The two flames stay, but not for a cape or wings
  own(p, w) {
    const { me } = this.stage.game, { items, weight } = this.stage, name = w?.back && !p.clothes?.full ? items.find(w.back) ?? 'present' : p.clothes ? 'clothes' : null, sat = name && me.mode === 'sit', bare = !!me.robot.model.own /* (a 3D model of one's own has no back that we know of) */, key = name + (sat ? ' down' : '') + (bare ? ' bare' : ''); if (this.mine === key) return; this.mine = key; me.pack.visible = me.back.group.visible = me.robot.mesh.pack = !name && !bare; const { flame } = weight ?? {}; if (!flame) return
    const pack = (name === 'jetpack' || name === 'backpack') && !!BACK[me.robot.id]; if (!pack) { flame.visible = !name; me.pack.add(flame); return } const id = me.robot.id, [y, k] = BACK[id], h = this.holder ??= new T.Group(); h.position.set(0, y - 0.03 - REST, -wide(id, y)[1] - 0.005); h.scale.setScalar(k); me.robot.bone.body.add(h); h.add(flame); flame.visible = !sat
  }
}
export { M as BODY } // where the one stands who is being dressed just now (house/wear.js)
