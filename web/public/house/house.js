// SPDX-License-Identifier: Apache-2.0
// The house: one floor for each team, one over the other, open to the front and to the right, a garden with the rocket on the roof.
// All floors are drawn from the same shapes and have the same traced light, so a house of a hundred floors costs no more than the
// few that one sees at a time.
//   const house = new House(stage, plan); await house.load(); house.build(); …   house.see(camera) in every picture
//   house.lid({ lo, hi, mid, up })    what is over floor hi goes up like a lid, so many metres; while one goes from floor to floor those between the two have a height of their own
//   house.hour('day' | 'evening')    at once.   house.change('evening', seconds)    softly
import * as T from 'three/webgpu'
import { floor as down, positionWorld, select, smoothstep, step, texture3D, clamp, vec3, mix } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { ask, picture, phone } from '../engine/load.js'
import { STILL, mirror, reflect } from '../engine/light.js'
import { weave } from '../engine/weave.js'
import { Between } from './dusk.js'
import { air, few, guide, near, times } from './mesh.js'
import { MOVING } from './moves.js'
import { ROW, ROWS, desksOf, paints } from './paint.js'
import { Polish } from './polish.js'
import { H, LOOKS, RISE, SIDES, SUN, X0, X1, Z0, Z1, levelY } from './plan.js'
import { skins } from './skins.js'
import { SLOTS, Words, told } from './texts.js'
import { NX, NZ, woven } from './rug.js'
const { ceil, max, min, abs, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), lin = h => { const c = new T.Color(h); return [c.r, c.g, c.b, 1] }
export const BASE = -0.86 // the band of a floor begins so far under its boards
const CELLS = { WIDE: 2048, HIGH: 1664 } // tools/house/print.js
// what the house looks like by day and in the evening: the three kinds of traced light, what glows, the picture. back: exactly the colour the land has where nothing stands near
const HOURS = {
  day: { sky: [1, [1, 1, 1]], sun: [1, [1, 1, 1]], lamps: [0.42, [1, 1, 1]], glow: 0.62, exposure: 0.92, front: [0.12, 0.115, 0.11], back: '#dbcbb6', shine: 0.42, rich: 1.0, screen: 0.12, around: 0 },
  evening: { sky: [0.13, [0.5, 0.66, 1.25]], sun: [0, [1, 1, 1]], lamps: [1.18, [1, 0.94, 0.86]], glow: 0.95, exposure: 1.12, front: [0.05, 0.048, 0.05], back: '#354060', shine: 0.75, rich: 1.06, screen: 0.2, around: 0.6 }
}
// What throws no shadow of the sun: the trees on the balconies, and the plaster of the left wall (the steel of its window does). So a third of every
// floor lies in the sun, and one sees from far away that it is a fine day.
const sunny = g => { const o = new T.BufferGeometry(), { position: P, tint } = g.attributes, i = g.index.array, l = []; o.setAttribute('position', P); for (let k = 0; k < i.length; k += 3) if (max(P.getX(i[k]), P.getX(i[k + 1]), P.getX(i[k + 2])) > X0 + 0.03 || tint.getW(i[k]) < 0.94) l.push(i[k], i[k + 1], i[k + 2]); o.setIndex(l); return o }
const within = g => { const o = new T.BufferGeometry(), P = g.attributes.position, l = []; o.setAttribute('position', P); const i = g.index.array; for (let k = 0; k < i.length; k += 3) if (P.getX(i[k]) > X0) l.push(i[k], i[k + 1], i[k + 2]); o.setIndex(l); return o }
const SUNLIGHT = [5.1, 4.2, 3.05], PAINTS = ['floor', 'solid', 'print', 'leaf'], MOST = 24 // floors at once: that many has the narrowest window
// from one number to another, so far on the way. Bright and dark are told by how much, not by how many more: so the way is as even for the eye
const way = (x, y, k) => x > 0 && y > 0 ? x * (y / x) ** k : x * (1 - k) ** 2 + y * k ** 2
export class House {
  constructor(stage, plan) {
    Object.assign(this, { stage, light: stage.light, plan, group: new T.Group(), n: plan.floors.length, lo: Infinity, hi: Infinity, mid: 0, up: 0, jobs: new Map(), sets: { few: {}, tiny: {}, near: {} } }); this.group.name = 'house'
    this.lids = uniform(new T.Vector4(1e6, 1e6, 0, 0)); this.clock = uniform(new T.Vector2()); this.fuel = uniform(1); this.lit = uniform(0) /* the red button: the glass is full */; this.flame = uniform(1); this.desks = uniformArray(desksOf(), 'vec4'); this.weights = [0, 1, 2].map(() => uniform(V(1, 1, 1)))
    this.away = false; this.space = uniform(0); this.sides = uniformArray(Array.from({ length: 6 }, () => V(0.1, 0.1, 0.12)), 'vec3') // away (voyage.js): the house is not there; whatever flies is this much higher than it is drawn, and its light comes from six sides (+x, -x, +y, -y, +z, -z)
    // the facts of all floors
    const w = this.wide = max(1, this.n); this.numbers = new Float32Array(w * ROWS * 4); this.facts = new T.DataTexture(this.numbers, w, ROWS, T.RGBAFormat, T.FloatType); this.facts.needsUpdate = true
    plan.floors.forEach(({ f, look }) => { const l = LOOKS[look]; [[ROW.panel, l.panel], [ROW.rugA, l.rugs[0]], [ROW.rugB, l.rugs[1]], [ROW.dotA, l.dots[0]], [ROW.dotB, l.dots[1]]].forEach(([r, c]) => this.numbers.set(lin(c), (r * w + f) * 4)) })
    this.balls = {}; this.now = 'day'; this.words = new Words(min(MOST, plan.floors.length)); this.skin = skins(); this.slots = SLOTS; this.cells = CELLS; this.sayings = new Map()
    this.wool = new T.DataTexture(woven(), NX, NZ, T.RGBAFormat); Object.assign(this.wool, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 4 : 12, needsUpdate: true })
  }
  async load() {
    const [shapes, sky, prints, { tops }] = await Promise.all([few(), air(), picture('house/prints.webp', { srgb: true }), guide()]); Object.assign(this, { shapes, sky, prints, tops }); this.shine()
  }
  // ---- the light. Every floor has the sun, the air and the reflections of the first one: what is asked at a place of the fourth floor is answered for the same place of the first
  high(P) { return P.y.add(this.space) }
  /** The light of the place where the rocket is, on something that faces N. */
  outside = N => { const n = N.mul(N), one = (k, x) => mix(this.sides.element(k * 2 + 1), this.sides.element(k * 2), step(0, x)); return one(0, N.x).mul(n.x).add(one(1, N.y).mul(n.y)).add(one(2, N.z).mul(n.z)) }
  base(P) { const up = this.liftAt(P); return down(this.high(P).sub(up).sub(BASE).div(RISE)).clamp(0, this.n).mul(RISE).add(up) }
  // how far the lid has taken a place of the world up; and a floor (between two of them: the lift, on its way through the gap)
  liftAt(P) { const { x: lo, y: hi, z: mid, w: up } = this.lids, more = up.sub(mid), Y = this.high(P); return step(lo.add(1).mul(RISE).add(BASE).add(mid.mul(0.5)), Y).mul(mid).add(step(hi.add(1).mul(RISE).add(BASE).add(mid).add(more.mul(0.5)), Y).mul(more)) }
  lifted(floor) { const { x: lo, y: hi, z: mid, w: up } = this.lids; return smoothstep(0.12, 0.95, floor.sub(lo)).mul(mid).add(smoothstep(0.12, 0.95, floor.sub(hi)).mul(up.sub(mid))) }
  raised(f) { const s = x => { const t = min(1, max(0, (x - 0.12) / 0.83)); return t * t * (3 - 2 * t) }; return Number.isFinite(this.lo) ? s(f - this.lo) * this.mid + s(f - this.hi) * (this.up - this.mid) : 0 }
  shine() {
    const { light, sky, weights } = this, { n, zones, pictures } = sky, seen = light.seen, onRoof = P => this.liftAt(P).add(this.n * RISE + BASE).lessThan(this.high(P)).select(1, 0), own = P => vec3(P.x, this.high(P).sub(this.base(P)), P.z)
    light.around = uniform(0); light.box = [V(X0, 0, Z0), V(X1, H + 0.5, Z1)]; light.centre.set(2.2, 1.8, 2.2); light.level.value = 0.4; light.kind.value = 1.6; light.middle = [2.5, 1.2, 1.5]; light.farAt.set(4000, 9000); light.weights = weights; light.hours = pictures.map((p, k) => ({ name: ['sky', 'sun', 'lamps'][k], air: p.picture, gain: uniform(p.top), grid: { n, ...zones[0] } }))
    light.air = (P, N) => {
      const Q = own(P), roof = onRoof(P), of = (a, b) => mix(vec3(...a), vec3(...b), roof), u = Q.sub(of(zones[0].from, zones[1].from)).div(of(zones[0].step, zones[1].step)).add(0.5), x = clamp(u.x, 0.5, n[0] - 0.5).add(roof.mul(n[0])), y = clamp(u.y, 0.5, n[1] - 0.5), nn = N.mul(N), pick = (t, d) => { const c = texture3D(t, vec3(x.div(n[0] * 2), y.add(d.mul(n[1])).div(n[1] * 6), u.z.div(n[2]))).level(0).rgb; return c.mul(c) }
      return select(this.space.greaterThan(0), this.outside(N), light.hours.map((h, i) => pick(h.air, step(0, N.x).oneMinus()).mul(nn.x).add(pick(h.air, step(0, N.y).oneMinus().add(2)).mul(nn.y)).add(pick(h.air, step(0, N.z).oneMinus().add(4)).mul(nn.z)).mul(h.gain).mul(weights[i])).reduce((a, b) => a.add(b))).mul(light.fill)
    }
    light.seen = (P, R, r) => seen.call(light, own(P), R, r)
    // (the garden on the roof throws its shadows too: in the shadow picture it stands on the one floor that is there)
    const cast = positionWorld; light.stillShade = light.stillShade.context({ shadowPositionWorld: own(cast).add(vec3(0, onRoof(cast).mul(RISE), 0)) }); light.sunFrom(SUN, SUNLIGHT)
  }
  // ---- what is drawn
  build() {
    const { group, light, stage } = this; this.most = MOST; this.leaves = weave(stage.picture.renderer); this.polish = !phone && !ask.has('plain') && new Polish(this); const p = this.paint = paints(this), P = this.paper = { few: { floor: p.solid(), solid: null, print: p.print(), leaf: p.leaf(), land: p.solid({ fades: true }) }, near: { floor: p.solid({ rich: true, ground: true }), solid: p.solid({ rich: true }), print: p.print({ rich: true }), leaf: p.leaf({ rich: true }) } }; P.few.solid = P.few.floor; if (this.polish) this.polish.build()
    for (const part of Object.keys(this.shapes)) if (!MOVING.includes(part)) for (const way of ['few', 'tiny']) this.add(way, part, this.shapes[part])
    // what the sun sees: one floor with its first kind of right side, and the garden over it
    const m = p.caster(), casts = (g, y, on = true) => { const o = new T.Mesh(g, m); o.position.y = y; o.castShadow = true; o.frustumCulled = false; o.layers.set(STILL); o.visible = on; group.add(o); return o }, side = this.plan.floors[0].side; this.casts = { base: [...PAINTS, 'roof'].filter(k => this.shapes.base[k] && k !== 'floor').map(k => casts(k === 'leaf' ? within(this.shapes.base[k]) : k === 'solid' ? sunny(this.shapes.base[k]) : this.shapes.base[k], 0)), sides: SIDES.map((_, k) => PAINTS.filter(q => q !== 'floor' && this.shapes['side' + k][q]).map(q => casts(this.shapes['side' + k][q], 0, k === side))), top: ['solid', 'leaf'].map(k => casts(this.shapes.top[k], RISE)) }
    stage.scene.add(group); return this
  }
  add(way, part, lists) {
    const out = this.sets[way][part] = []; for (const k of PAINTS) { if (!lists[k]) continue; const g = times(lists[k], part === 'top' || part === 'ground' ? 1 : this.most, way === 'tiny' ? lists[k].tiny : undefined), land = part === 'ground' && k === 'solid', m = new T.Mesh(g, this.paper[way === 'near' ? way : 'few'][land ? 'land' : k]); if (land) m.renderOrder = -12; m.name = `${way} ${part} ${k}`; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.sign = ''; this.group.add(m); out.push(m) } return out
  }
  put(way, part, list) { for (const m of this.sets[way][part] ?? []) { const s = list.map(f => f + ':' + this.y(f).toFixed(3)).join(), a = m.geometry.attributes.spot; m.visible = list.length > 0; if (s === m.sign) continue; m.sign = s; list.forEach((f, i) => a.setXYZW(i, part === 'ground' ? 0 : this.y(f), min(f, this.n - 1), 0, 0)); m.geometry.instanceCount = list.length; a.needsUpdate = true } }
  /** How high the boards of floor f stand now (n: the roof). */
  y(f) { return f * RISE + this.raised(f) }
  /** Floors up to lo stay where they are, those up to hi go up by mid, all others by up. */
  lid({ lo = Infinity, hi = lo, mid = 0, up = 0 } = {}) { Object.assign(this, { lo, hi, mid, up }); this.lids.value.set(Number.isFinite(lo) ? lo : 1e6, Number.isFinite(hi) ? hi : 1e6, mid, up) }
  // ---- which floors one sees, and how: from close by those in `close`, the others from far away; and where a metre has few points on the screen, with half the triangles
  see(camera, close = this.close ?? []) {
    const a = this.eyes ??= { m: new T.Matrix4(), f: new T.Frustum(), b: new T.Box3() }; a.f.setFromProjectionMatrix(a.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem); const seen = [], small = this.small ??= new Set(), points = this.stage.picture.renderer.domElement.height * camera.projectionMatrix.elements[5] / 2
    if (!this.away) for (let f = 0; f <= this.n; f++) { const y = this.y(f); a.b.min.set(X0 - 3.4, y + BASE, Z0 - 1); a.b.max.set(X1 + 0.6, y + (f === this.n ? 11 : RISE), Z1 + 0.6); if (!a.f.intersectsBox(a.b)) continue; seen.push(f); if (points / max(1, a.b.distanceToPoint(camera.position)) < (small.has(f) ? 47 : 43)) small.add(f); else small.delete(f) } if (seen.length > this.most) { const c = camera.position.y, mid = this.look ?? c; seen.sort((p, q) => abs(this.y(p) - mid) - abs(this.y(q) - mid)); seen.length = this.most; seen.sort((p, q) => p - q) } this.seen = seen
    if (this.turning) this.turn()
    // the fire in the stoves is never quite still, but for whoever wants a quiet picture
    const t = this.stage.time; this.flame.value = ask.has('calm') || document.documentElement.classList.contains('calm') ? 1 : 1 + 0.1 * sin(t * 6.1) * sin(t * 2.3 + 1) + 0.06 * sin(t * 13.7 + sin(t * 3.1) * 2)
    const floors = seen.filter(f => f < this.n), fine = part => floors.filter(f => close.includes(f) && this.ready(part)), coarse = part => floors.filter(f => !(close.includes(f) && this.ready(part))), far = (part, l) => { this.put('few', part, l.filter(f => !small.has(f))); this.put('tiny', part, l.filter(f => small.has(f))) }
    far('base', coarse('base')); this.put('near', 'base', fine('base')); SIDES.forEach((_, k) => { const mine = l => l.filter(f => this.plan.floors[f].side === k), part = 'side' + k; far(part, mine(coarse(part))); this.put('near', part, mine(fine(part))) })
    const top = seen.includes(this.n), topNear = top && close.includes(this.n) && this.ready('top'); far('top', top && !topNear ? [this.n] : []); this.put('near', 'top', topNear ? [this.n] : []); far('ground', !this.away && (seen.includes(0) || !floors.length) ? [0] : [])
    for (const f of floors) { const i = (ROW.words * this.wide + f) * 4, l = this.words.of(f, () => this.sayings.get(f) ?? told(this.feed ?? {}, this.plan.floors[f])); if (this.numbers[i] !== l) { this.numbers[i] = l; this.facts.needsUpdate = true } } return seen
  }
  // After everybody has moved and everything has its place: the picture in the polished boards. (Not earlier. The bones of a robot are read once in each
  // picture, by whoever draws it first: the bodies would stay where they were a picture ago, while their faces and hats are already here.)
  varnish(camera) { if (this.polish) this.polish.see(camera, this.lo === this.hi && this.up > 3 ? this.lo : -1) }
  ready(part) { return !!this.sets.near[part] }
  /** Brings what one needs to see floor f from close by (f = n: the roof). Resolves when it is on the graphics card. */
  async fetch(f) {
    const parts = f >= this.n ? ['top'] : ['base', 'side' + this.plan.floors[f].side], { renderer } = this.stage.picture
    await Promise.all([this.skin.fill(renderer), this.others ??= this.prepare(['few', 'tiny'].flatMap(way => Object.values(this.sets[way]).flat()).filter(m => !m.visible)), ...parts.map(p => { let job = this.jobs.get(p); if (!job) this.jobs.set(p, job = (async () => { const lists = await near(p), made = this.add('near', p, lists); this.sets.near[p] = null; await this.prepare(made); if (p === 'base' && this.polish) await this.polish.warm(); this.sets.near[p] = made })().catch(e => { this.jobs.delete(p); throw e })); return job })])
  }
  // The first picture of anything is slow: its shader, its corners. Here it gets them before, one after the other, and the page goes on in between
  async prepare(meshes, target = this.stage.picture.lit.renderTarget, eye = this.stage.camera) { const { scene, picture: { renderer } } = this.stage; for (const m of meshes) { const was = renderer.getRenderTarget(), { visible } = m; m.visible = true; renderer.setRenderTarget(target); let made; try { made = renderer.compileAsync(m, eye, scene) } finally { renderer.setRenderTarget(was); m.visible = visible } await made.catch(() => {}); await new Promise(r => setTimeout(r)) } }
  // ---- what the office says
  /** New numbers for the boards of all floors. */
  tell(feed) { this.feed = feed; this.sayings = new Map(this.plan.floors.map(p => [p.f, told(feed, p)])) }
  /** What the screen of desk i on floor f shows (0: off, 1 to 8), and its chair: 0 it stands there, 1 somebody sits on it, 2 it is gone. */
  desk(f, i, screen, chair) { const o = ((ROW.desk + i) * this.wide + f) * 4; if (this.numbers[o] === screen && this.numbers[o + 1] === chair) return; this.numbers[o] = screen; this.numbers[o + 1] = chair; this.facts.needsUpdate = true }
  /** What is taken away from desk i on floor f because its owner put something else there, added up: 1 mug and lamp, 2 keyboard and mouse, 4 the screen, 8 the table itself, 16 the books, 32 the plant at the left, 64 the photo. */
  bare(f, i, bits) { const o = ((ROW.desk + i) * this.wide + f) * 4 + 2; if (this.numbers[o] === bits) return; this.numbers[o] = bits; this.facts.needsUpdate = true }
  time(date = new Date()) { const m = date.getMinutes() + date.getSeconds() / 60, h = date.getHours() % 12 + m / 60; this.clock.value.set(h / 12 * Math.PI * 2, m / 60 * Math.PI * 2) }
  /** The light of an hour, or of the way from one to the other. */
  hour(name, k = 1, from = name) {
    const a = HOURS[from], b = HOURS[name], m = (x, y) => way(x, y, k), { light, stage } = this, low = from === name ? 0 : 4 * k * (1 - k) /* the sun is low on the way: its light turns to gold */
    const gold = { sky: [1 + 0.1 * low, 1 - 0.03 * low, 1 - 0.1 * low], sun: [1 + 0.1 * low, 1 - 0.24 * low, 1 - 0.5 * low], lamps: [1, 1, 1] }; ['sky', 'sun', 'lamps'].forEach((p, i) => this.weights[i].value.set(...[0, 1, 2].map(c => m(a[p][0] * a[p][1][c], b[p][0] * b[p][1][c]) * gold[p][c]))); light.sun.value.set(...SUNLIGHT).multiply(this.weights[1].value)
    light.lamps.value = m(a.glow, b.glow); light.exposure.value = m(a.exposure, b.exposure); light.front.value.set(...[0, 1, 2].map(c => m(a.front[c], b.front[c]))); stage.picture.glow.value = m(a.shine, b.shine); stage.picture.edge.value = 0.1; stage.picture.rich.value = m(a.rich, b.rich); this.screen = m(a.screen, b.screen); light.around.value = m(a.around, b.around)
    const p = new T.Color(a.back), q = new T.Color(b.back), c = ['r', 'g', 'b'].map((x, i) => m(p[x], q[x]) * (1 + [0.42, 0.02, -0.2][i] * low)); (stage.scene.background ??= new T.Color()).setRGB(...c); document.body.dataset.hour = k > 0.5 ? name : from; if (from === name) { this.now = name; this.stale = true }
  }
  /** Softly from the hour that is now to another one, in so many seconds. Called again on the way it turns round. */
  change(name, long = 8) {
    const t = this.turning; if (name === (t ? t.to : this.now)) return; if (t) { Object.assign(t, { from: t.to, to: t.from, k: 1 - t.k, long }); return }
    const from = this.now, { light, stage: { picture: { renderer } } } = this; if (!this.balls[name]) { const was = light.ball; this.hour(name); this.ball(); this.hour(from); reflect(light, was); this.stale = false }
    this.both ??= new Between(renderer); this.turning = { from, to: name, k: 0, at: this.stage.time, long, new: true }
  }
  turn() {
    const t = this.turning, now = this.stage.time; if (t.new) { t.new = false; t.at = now; this.both.from(this.balls[t.from], this.balls[t.to]); reflect(this.light, this.both.picture); return } // (one after the other: each of them takes a moment)
    t.k = min(1, t.k + (now - t.at) / t.long); t.at = now; const k = t.k * t.k * (3 - 2 * t.k); this.hour(t.to, k, t.from)
    // so much of the one and so much of the other that the sky and the lamps in it are as bright as they are now
    const a = HOURS[t.from], b = HOURS[t.to], sky = way(a.sky[0], b.sky[0], k), lamps = way(a.lamps[0], b.lamps[0], k), all = a.sky[0] * b.lamps[0] - b.sky[0] * a.lamps[0]; this.both.mix(this.balls[t.from], this.balls[t.to], (sky * b.lamps[0] - lamps * b.sky[0]) / all, (a.sky[0] * lamps - a.lamps[0] * sky) / all)
    if (t.k === 1) { this.turning = null; this.now = t.to; reflect(this.light, this.balls[t.to]) }
  }
  /** The room as the shiny things see it, with the floor above as its ceiling: under the open sky all wood would be pale. Once after the start, and when the hour has changed. */
  ball() {
    const { stage, light } = this, { lo, hi, mid, up, close } = this, all = Object.values(this.sets).flatMap(s => Object.values(s).flat().filter(Boolean)), shown = all.map(m => m.visible); this.lid(); this.stale = false
    for (const m of all) m.visible = false; const f = this.plan.floors.find(p => p.side === 0)?.f ?? 0, eye = light.centre.clone(); light.centre.y = 1.8; for (const part of ['base', 'side' + this.plan.floors[f].side]) for (const m of this.sets.few[part]) { m.visible = true; m.geometry.instanceCount = 2; for (const i of [0, 1]) m.geometry.attributes.spot.setXYZW(i, i * RISE, f, 0, 0); m.geometry.attributes.spot.needsUpdate = true; m.sign = '' }
    const others = stage.scene.children.filter(o => o !== this.group && o.visible && !o.isLight); for (const o of others) o.visible = false; const old = this.balls[this.now]; reflect(light, this.balls[this.now] = mirror(stage.picture.renderer, stage.scene, light)); old?.userData.free(); for (const o of others) o.visible = true; light.centre.copy(eye); all.forEach((m, i) => { m.visible = shown[i] }); this.close = close; this.lid({ lo, hi, mid, up }); light.still.shadow.needsUpdate = true
  }
  // which right side throws its shadows: that of the floor one looks at
  casting(f) { const k = this.plan.floors[min(f, this.n - 1)].side; if (this.casts.now === k) return; this.casts.now = k; this.casts.sides.forEach((l, i) => l.forEach(m => { m.visible = i === k })); this.light.still.shadow.needsUpdate = true }
}
export { ceil, ask, levelY }
