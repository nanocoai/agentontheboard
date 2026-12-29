// SPDX-License-Identifier: Apache-2.0
// The journey: where each flight of the tower goes. The first one stays close to home, the second goes to the moon, and every
// flight after that further than the one before. A place is worked out from the number of its flight, so everybody who flies
// sees the same one. Nothing of a place is loaded or made while the page opens: prepare() does it quietly beside the game.
//
//   to(number)           this is the flight we get ready for (feed.flight.number)
//   prepare()            make its place now; a promise. It also starts by itself when the tank is over 60 % full. What the flight
//                        before used is given back as soon as nobody can fly there any more
//   name(number)         { id, name, line }: what the place is called, and one short sentence about it
//   first                { al, yaw }: where to float and look first when the film is over, null when no place is ready
//   shot(t)              where the eye is in the film that shows the arrival: { at, to, fov, roll, long }
//   update(dt, camera)   every frame, after launch.before()
import * as T from 'three/webgpu'
import { cubeTexture, dot, exp, float, max, mix, smoothstep, step, vec3 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { unsquash } from '../engine/light.js'
import { FH, EDGE, SUN } from './plan.js'
import { nameOf } from './places.js'
// how much of the rush of stars it takes to get there
const HOWFAR = { orbit: 0.9, moon: 0.75, mars: 0.88 }
const LOOK = 7, S = new T.Vector3(...SUN).normalize(), sun = vec3(S.x, S.y, S.z), { max: most, hypot } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export class Journey {
  constructor(s) {
    Object.assign(this, { s, number: 1, there: null, home: null, making: null, stage: 'ground', t: 0, face: 0, wait: 0, old: 0, late: 0, missed: 0 })
    this.group = new T.Group(); this.group.name = 'journey'; s.scene.add(this.group)
    // what the glass, the floors and the robots mirror of a place: a small picture of it in all directions
    this.look = new T.CubeRenderTarget(phone ? 64 : 128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter }); this.eye = new T.CubeCamera(1, 12000, this.look); this.eye.layers.set(LOOK)
    // the light of a place on bodies that float outside: one colour for each of the six sides (+x, -x, +y, -y, +z, -z); and how its sun shines in a mirror
    this.sides = uniformArray(Array.from({ length: 6 }, () => V(0.1, 0.12, 0.2)), 'vec3'); this.shine = uniform(V(7, 6.4, 5.4)); this.flash = uniform(0); this.takeOver()
  }
  // The tower asks the city what is outside. Up there it is asked here instead. (Before the materials are built.)
  takeOver() {
    const { city, tower } = this.s, { sides } = this
    city.night0 = (D, stars, o) => vec3(0.004, 0.006, 0.016).add(vec3(1.3, 1.35, 1.5).mul(stars(o, 0.86, float(6)))) // only seen when somebody is faster than the painter
    city.mirror = (d, rough) => {
      const e = rough.mul(rough).mul(0.7).add(0.02), shine = exp(dot(d, sun).sub(1).mul(float(2).div(rough.mul(rough).add(0.006)))), here = mix(city.below(d), city.sky(d, rough.mul(7).add(1.5)).add(vec3(7, 3.6, 1.8).mul(shine)), smoothstep(e.negate(), e, d.y))
      const there = unsquash(cubeTexture(this.look.texture, d).level(rough.sqrt().mul(phone ? 5 : 6)).rgb).div(0.372).add(this.shine.mul(shine)); return mix(here, there, city.space).mul(0.62)
    }
    // outside the glass: the light of the place from its six sides, and the warm windows of the tower
    tower.around = N => { const n = N.mul(N), one = (k, x) => mix(sides.element(k * 2 + 1), sides.element(k * 2), step(0, x)); return one(0, N.x).mul(n.x).add(one(1, N.y).mul(n.y)).add(one(2, N.z).mul(n.z)) }
    tower.voidLight = (Q, N) => { const r = Q.xz.length().max(1), face = dot(N.xz, Q.xz.div(r)).mul(-0.5).add(0.5), wide = r.sub(EDGE).max(0); return tower.around(N).add(vec3(1.25, 0.82, 0.46).mul(face.mul(face)).mul(exp(wide.div(-7))).mul(0.85)) }
  }
  // ---- which flight
  name(number = this.number) { return nameOf(number) }
  to(number) { this.number = number }
  // everything that takes time, quietly: files, pictures, shaders, one place after the other. Asked again it gives back the same promise
  prepare(number = this.number) {
    this.number = number; if (this.making?.number === number) return this.making; if (this.ready) return Promise.resolve()
    const last = this.making, work = (async () => {
      try { await last } catch {} if (this.number !== number || this.ready) return; this.tidy(); const { get } = await import('./far.js'); if (this.homeFor(number)) this.home ??= await get(this, 1); if (this.number !== number) return
      const there = number === 1 ? this.home : await get(this, number); if (this.number === number) { this.tidy(); this.there = there; this.missed = 0 } else if (there !== this.home) there.dispose() // by now somebody wants another flight
    })()
    const over = e => { if (this.making === work) this.making = null; if (e) { console.error(e); this.wait = 5 * 2 ** Math.min(6, this.missed++) } }; work.number = number; work.then(() => over(), over); return this.making = work
  }
  // does this place need the one that is home? (Here always: one sees it on the way.)
  homeFor() { return true }
  // the place of another flight is of no use any more: the graphics card gets its room back
  tidy() { const { there } = this; if (!there || this.ready) return; this.there = null; if (there !== this.home) there.dispose() }
  get ready() { return !!this.there && this.there.number === this.number }
  // what one sees up there: the place of this flight. As long as that is not ready it is the sky over home, and nothing before that is ready
  get here() { return this.ready ? this.there : this.home }
  // ---- every frame
  update(dt, camera) {
    const { s } = this, { launch } = s, shot = launch.film ? launch.film[launch.i] : '', up = launch.k > 0.5 && shot !== 'touch' && shot !== 'welcome'; this.camera = camera; this.watch(dt)
    const was = this.stage, stage = !up ? 'ground' : shot === 'climb' ? 'rise' : shot === 'burnBack' ? 'back' : 'there'; this.stage = stage
    if (!up) { if (was !== 'ground') { this.show(null); this.flash.value = this.late = 0; if (this.rush) this.rush.mesh.visible = false } return }
    if (stage === 'rise') this.t = launch.t - 7; else if (was !== 'there' && stage === 'there') this.t = shot ? 0 : most(this.t, 12); else this.t += dt; const { here } = this, far = this.ready && here !== this.home; if (this.rush) this.rush.update(dt, stage, stage === 'there' ? (shot ? this.t : 9) : launch.t, far ? HOWFAR[here.spec.kind] ?? 1 : 0)
    const place = stage === 'rise' || stage === 'back' && launch.t > 1.7 ? this.home : here, changed = this.place !== place; this.late = most(0, this.late - dt * 1.4)
    if (changed) { if (place && stage === 'there' && was === 'there') this.late = 1; this.show(place) } if (this.late) this.flash.value = most(this.flash.value, this.late ** 2) // faster than the painter: one flash, and one is there after all
    if (!place) return; this.fall = far && place === this.home ? this.rush.fall : 0; place.update(dt, this.t, this); this.lights(place); this.mirror(changed || was !== stage ? 6 : 1)
  }
  // Which flight is the next one here: the one that counts down, the one whose crew one can still fly after, or the one whose tank fills. And when
  // it is time to get ready: the tank is over 60 % full, or somebody has pressed the button
  watch(dt) {
    this.old += dt; if ((this.wait -= dt) > 0) return; this.wait = 1; const { launch, link, together } = this.s, f = link?.feed?.flight
    if (f && !launch.film && launch.state === 'ground') { this.to(together?.going?.number ?? ((!f.ready && together?.up?.number) || f.number || 1)); this.tidy() }
    const soon = !!(launch.film || together?.going); if (this.painter) this.painter.least = soon ? 0.6 : 0.12; if (soon || this.old > 8 && f && f.fuel > 0.6 * f.goal) this.prepare() // (a page that has just been opened has enough to do)
    if (this.old > 25 && !this.code) this.code = import('./far.js').then(m => m.all()).catch(() => { this.code = null; this.wait = 60 }) // the files of all places, long before a flight: 70 kB, and nothing is made of them yet
  }
  show(place) { for (const p of new Set([this.home, this.there])) if (p) p.group.visible = p === place; this.place = place; this.s.city.dome.visible = !place; this.fresh = true; if (place?.first) this.known = place.first }
  // ---- the light of the place: worked out from the same small picture that the glass mirrors
  mirror(faces) { const { place } = this; if (this.fresh) faces = 6; else if (faces < 6 && (this.beat = (this.beat ?? 0) + 1) % 5) return; this.fresh = false; this.turn(place, faces); this.measure(place, faces) }
  // looks around: the next sides of the small picture
  turn(place, faces) {
    const { renderer } = this.s.picture, { eye, look } = this; if (eye.coordinateSystem !== renderer.coordinateSystem) { eye.coordinateSystem = renderer.coordinateSystem; eye.updateCoordinateSystem() } eye.position.set(0, this.s.tower.home * FH + 2, 0); eye.updateMatrixWorld()
    const was = renderer.getRenderTarget(), side = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel(), t = look.texture, white = this.flash.value; this.flash.value = 0; for (let i = 0; i < faces; i++) { const f = this.face = (this.face + 1) % 6; t.mipmapsAutoUpdate = i === faces - 1; renderer.setRenderTarget(look, f); renderer.render(place.group, eye.children[f]) } renderer.setRenderTarget(was, side, level); this.flash.value = white
  }
  // known before anybody is there: looked at once while the place is made. (Somebody may be up there and look at another one meanwhile.)
  async learn(place) {
    while (this.reading) await new Promise(r => setTimeout(r, 8)); const { city } = this.s, mist = city.mist.value; place.group.visible = true; this.fall = 0; place.update(0, 10, this); city.mist.value = 0; this.turn(place, 6); city.mist.value = mist; place.group.visible = false; this.fresh = true
    try { place.first = this.sums(await Promise.all([0, 1, 2, 3, 4, 5].map(f => this.share(f)))) } catch (e) { this.blind = true; console.warn('the light of a place cannot be read here', e) }
  }
  async measure(place, faces) {
    if (this.blind) return; if (this.reading) { if (faces === 6) this.all = true; return } this.reading = true; const all = faces === 6 || this.all, list = all ? [0, 1, 2, 3, 4, 5] : [this.face]; this.all = false
    try { const l = await Promise.all(list.map(f => this.share(f))); this.shares ??= []; list.forEach((f, i) => { this.shares[f] = l[i] }); if (place === this.place) this.known = this.sums(this.shares) } catch { this.blind = true } finally { this.reading = false; if (place !== this.place) this.all = true }
  }
  // From one side of the picture: its share of the light that falls on each of six sides (the first six), and of what comes in at the windows of the
  // west and the east side, from above and from below. Four numbers for each: red, green, blue, and how much of all light that could be
  async share(side) {
    const { look, s } = this, { renderer } = s.picture, N = look.width, e = this.eye.children[side].matrixWorld.elements, gl = renderer.coordinateSystem !== T.WebGPUCoordinateSystem, k = 1 / (0.6 * s.light.exposure.value), from = T.DataUtils.fromHalfFloat, sum = new Float64Array(40)
    const d = await renderer.readRenderTargetPixelsAsync(look, 0, 0, N, N, 0, side), step = d.length / N / N, add = (o, n, r, g, b) => { sum[o] += r * n; sum[o + 1] += g * n; sum[o + 2] += b * n; sum[o + 3] += n }
    for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 2) {
      const i = (y * N + x) * step, r = from(d[i]), g = from(d[i + 1]), b = from(d[i + 2]), q = k / most(1 - most(r, g, b), 0.012), R = r * q, G = g * q, B = b * q, u = (x + 0.5) / N * 2 - 1, v = (1 - (y + 0.5) / N * 2) * (gl ? -1 : 1), l = 1 / hypot(u, v, 1), w = l * l * l
      const X = (e[0] * u + e[4] * v - e[8]) * l, Y = (e[1] * u + e[5] * v - e[9]) * l, Z = (e[2] * u + e[6] * v - e[10]) * l; add(X > 0 ? 0 : 4, Math.abs(X) * w, R, G, B); add(Y > 0 ? 8 : 12, Math.abs(Y) * w, R, G, B); add(Z > 0 ? 16 : 20, Math.abs(Z) * w, R, G, B)
      const o = X > 0 ? 28 : 24, up = most(0, Y + 0.1), low = most(0, 0.1 - Y); if (up) add(o, Math.abs(X) * up * w, R, G, B); if (low) add(o + 8, Math.abs(X) * low * w, R, G, B)
    }
    return sum
  }
  sums(shares) { const all = new Float64Array(40); for (const l of shares) l.forEach((v, i) => { all[i] += v }); const l = Array.from({ length: 10 }, (_, k) => V(all[k * 4], all[k * 4 + 1], all[k * 4 + 2]).divideScalar(all[k * 4 + 3])); return { sides: l.slice(0, 6), win: l.slice(6) } }
  lights(place) {
    const { tower, light } = this.s; const white = this.flash.value, k = this.rush?.k.value ?? 0; light.sun.value.copy(place.sun).multiplyScalar(1 - 0.75 * k); this.shine.value.copy(light.sun.value).multiplyScalar(1.2); if (!this.known) return
    const { sides, win: [w, e, lw, le] } = this.known, base = place.base, set = (u, v, k) => { u.value.copy(v).multiplyScalar(k).add(base); u.value.x += white * 2.6; u.value.y += white * 3.2; u.value.z += white * 4.6 }; sides.forEach((v, k) => this.sides.array[k].copy(v).multiplyScalar(place.fill).add(base)); set(tower.skyWest, w, 1.3); set(tower.skyEast, e, 1.3); set(tower.lowWest, lw, 1.3); set(tower.lowEast, le, 1.3)
  }
  // the first look when the film is over: on which side of the open middle one floats (al, for me.at) and where the eye looks (yaw,
  // for game.yaw), so that what this place is about stands behind the middle, in the gap over the floor and in the windows. Or null
  get first() { const f = this.here?.face; return f ? { al: Math.atan2(f.z, f.x), yaw: Math.atan2(-f.x, -f.z) } : null }
  // how fast the stars run past, 0 to 1 (for the eye of the film: it may open and shake with it), and how white the flash is
  get speed() { return this.rush?.k.value ?? 0 }
  shot(t) {
    const q = this.here?.shot?.(t) ?? null, { width: w, height: h } = this.s.picture.renderer.domElement; if (!q || w >= h) return q
    // An upright screen shows only a narrow strip: the eye opens wider. Later in the film it also goes a little around the tower, so that
    // what the place is about stands closer beside it, and looks no further past the tower than that all of it stays in the picture
    const k = Math.min(1, (1 - w / h) / 0.5), x = Math.min(1, Math.max(0, (t - 3) / 4.5)), late = x * x * (3 - 2 * x) * k, z = Math.min(1, Math.max(0, (t - 2.6) / 2.4)), soon = z * z * (3 - 2 * z) * k, f = this.here.face, { at, to } = q, off = Math.atan2(at.x * f.z - at.z * f.x, -at.x * f.x - at.z * f.z), turn = Math.min(0.24, Math.max(-0.24, off * 0.4)) * late, c = Math.cos(turn), s = Math.sin(turn), go = v => v.set(v.x * c + v.z * s, v.y, v.z * c - v.x * s); to.x *= 1 - 0.4 * late; to.z *= 1 - 0.4 * late
    go(at); go(to); at.x *= 1 + 0.12 * late; at.z *= 1 + 0.12 * late; const wide = Math.tan(q.fov * Math.PI / 360) * (1 + 0.8 * k); q.fov = Math.atan(wide) * 360 / Math.PI
    const home = Math.atan2(-at.z, -at.x), look = Math.atan2(to.z - at.z, to.x - at.x), past = Math.atan2(Math.sin(look - home), Math.cos(look - home)), room = Math.max(0, Math.atan(wide * w / h) - Math.asin(Math.min(1, EDGE * 1.12 / Math.hypot(at.x, at.z)))), a = home + past + (Math.min(room, Math.max(-room, past)) - past) * soon, l = Math.hypot(to.x - at.x, to.z - at.z)
    to.x = at.x + Math.cos(a) * l; to.z = at.z + Math.sin(a) * l; return q
  }
}
