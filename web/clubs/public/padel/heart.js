// SPDX-License-Identifier: Apache-2.0
// The heart of the whale, under the glass: a lantern that lives. Silk between ribs of gold; what the club moved together fills its four
// chambers with light, the minutes of everybody swim in it as small lights, and veins carry it up into the lines of the court. It beats:
// the light goes out with every beat. The same forms stand in two places: in the picture of the deep, and in its own room (within.js).
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, dot, exp, float, fract, fwidth, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { light as lit } from './colours.js'
import { add, quads } from './lamps.js'
import { egg, melt, skin, stem, tubes } from './nets.js'
import { clamp, mix as lerp, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), near = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt * k)), TAU = Math.PI * 2
export const SIZE = 1.34, WIDE = [0.2, -1.95, 0.2], TALL = [0.75, -1.95, -0.8] // metres of one of its own measures; where it lies, in a wide window and in an upright one
// ---- its form, in its own measure: two round shoulders, a notch, a soft point. In it two chambers below that press and two above that fill; stems go up behind it
const SIDES = [[0.03, -1.0, 0.03, 0.52, 0.42, -0.02, 0.1, 0.54], [-0.01, -1.0, 0.03, -0.53, 0.44, 0.02, 0.1, 0.53]], BELLY = { c: [0, -0.2, 0.02], r: [0.66, 0.66, 0.5] }
const ROOMS = [{ c: [0.21, -0.38, 0.02], r: [0.38, 0.6, 0.42], a: -0.42 }, { c: [-0.22, -0.36, 0.06], r: [0.38, 0.57, 0.41], a: 0.44 }, { c: [0.52, 0.44, -0.02], r: [0.44, 0.42, 0.44], a: 0 }, { c: [-0.53, 0.46, 0.02], r: [0.43, 0.41, 0.43], a: 0 }]
const STEMS = [[0.08, 0.3, -0.3, 0.2, 1.3, -0.36, 0.17, 0.1], [-0.1, 0.3, -0.26, -0.24, 1.16, -0.3, 0.14, 0.08], [-0.86, 0.66, -0.08, -1.2, 1.04, -0.16, 0.12, 0.065], [0.86, 0.64, -0.12, 1.2, 1.02, -0.18, 0.12, 0.065]]
const RING = 0.148, LOW = -1.04, HIGH = 1.12 // from one ring of the lantern to the next; where the light stands when the tank is empty, and when it is full
const smoothForm = (x, y, z) => { let d = egg(x, y, z, BELLY); for (const o of SIDES) d = melt(d, stem(x, y, z, o), 0.2); for (const o of STEMS) d = melt(d, stem(x, y, z, o), 0.14); return d }
const form = (x, y, z) => smoothForm(x, y, z) - 0.022 * Math.abs(Math.sin(y * Math.PI / RING)) ** 0.75 * smooth(1.06, 0.8, y) * (0.3 + 0.7 * smooth(-1.0, -0.35, y))
// ---- where the veins come up to the glass: x, z, the line they go into, the stem they come from. None passes in front of the heart
const ENDS = [[-3.7, 6.95, 1, 0, 2], [3.7, 6.95, 1, 0, 3], [-4.93, 2.6, 0, 1, 2], [4.93, 2.6, 0, 1, 3], [-4.93, -2.8, 0, 1, 2], [4.93, -2.8, 0, 1, 3], [-3.1, -6.95, 1, 0, 1], [3.1, -6.95, 1, 0, 0], [0, -4.2, 0, 1, 0], [-1.5, -9.9, 1, 0, 1]]

export class Heart {
  constructor(s) {
    Object.assign(this, { s, time: 0, full: 0, since: 9, strong: 0, next: 1, slosh: 0, told: '', glad: 0, within: false, ends: [] }); this.at = uniform(V(...WIDE)); this.clock = uniform(0); this.level = uniform(LOW); this.pump = uniform(new T.Vector2()); this.glow = uniform(0.5); this.own = uniform(0); this.power = uniform(1); this.share = uniform(0); this.runs = uniform(new T.Vector4(99, 0, 99, 0))
    this.lamps = uniformArray(ROOMS.map(() => new T.Vector4()), 'vec4') // the light in each chamber: its middle, how much
  }
  build() {
    const { s } = this; this.sea = s.sea; const body = new T.Mesh(skin(form, [-1.36, -1.5, -0.86], [1.36, 1.42, 0.86], phone ? 0.074 : 0.05), this.flesh()), veins = this.pipes = new T.Mesh(new T.BufferGeometry(), this.gold()); this.lay(s.place?.narrow ?? innerWidth < innerHeight)
    const vessels = new T.Mesh(this.vessels(), this.gold(true)); this.parts = [this.halo(), veins, body, vessels, this.minutes()]; ['halo', 'veins', 'heart', 'vessels', 'minutes'].forEach((name, i) => Object.assign(this.parts[i], { name, frustumCulled: false })); this.group = new T.Group(); this.group.add(...this.parts); s.twice.below.add(this.group)
    // the same forms once more, for the eye that is down there
    this.near = new T.Group(); this.near.add(...this.parts.map(m => Object.assign(new T.Mesh(m.geometry, m.material), { frustumCulled: false, renderOrder: m.renderOrder, name: m.name + ' near' }))); this.near.visible = false; s.scene.add(this.near); this.club(); s.club.on('change', n => { if (n.has('tank') || n.has('people')) this.club() }); return this
  }
  // the place it lies at, and the veins from there
  lay(narrow) { if (this.narrow === narrow) return; this.narrow = narrow; this.at.value.set(...narrow ? TALL : WIDE); const old = this.pipes.geometry; this.pipes.geometry = this.veins(); if (this.near) this.near.children[1].geometry = this.pipes.geometry; old.dispose() }
  world(x, y, z) { const o = this.at.value; return V(o.x + x * SIZE, o.y + y * SIZE, o.z + z * SIZE) }
  // how much light is lost in the water on the way to the eye: less than for a fish, a heart shines through
  dim(P) { const far = length(P.sub(cameraPosition)), wet = far.mul(P.y.negate().max(0)).div(cameraPosition.y.sub(P.y).max(0.05)).min(far); return exp(vec3(0.05, 0.028, 0.024).mul(wet).negate()) }
  // the beat as a body does it: above first, then below, with a turn, as hands wring a cloth
  beaten(p) { const up = smoothstep(-0.05, 0.45, p.y), a = this.pump.x.mul(up).mul(0.07), b = this.pump.y.mul(up.oneMinus()).mul(0.11), k = float(1).sub(a).sub(b).add(sin(this.clock.mul(0.9)).mul(0.008)), w = this.pump.y.mul(up.oneMinus()).mul(p.y.sub(0.3)).mul(0.16), C = cos(w), S = sin(w); return vec3(p.x.mul(C).add(p.z.mul(S)).mul(k), p.y.add(b.mul(p.y.add(0.3)).mul(-0.4)), p.z.mul(C).sub(p.x.mul(S)).mul(k)) }

  // ---- the body. Its silk is thin: the lamps in the chambers light it from inside, and the eye's ray goes through and meets the light itself
  flesh() {
    const m = new T.NodeMaterial(), { sea, clock: t, level } = this, pat = (u, v) => texture(sea.pattern, vec2(u, v)); m.positionNode = this.at.add(this.beaten(positionGeometry).mul(SIZE)); const L0 = varying(positionGeometry), N0 = varying(attribute('normal', 'vec3'))
    const warm = e => mix(mix(mix(vec3(0.075, 0.014, 0.04), vec3(0.62, 0.1, 0.05), smoothstep(0, 0.36, e)), vec3(1.55, 0.5, 0.095), smoothstep(0.28, 0.85, e)), vec3(3.0, 1.75, 0.66), smoothstep(0.75, 1.7, e))
    m.fragmentNode = Fn(() => {
      const P = positionWorld, L = L0.toVar(), D = normalize(P.sub(cameraPosition)).toVar(), N = normalize(N0).toVar(), nv = dot(N, D).negate().clamp(0.02, 1).toVar(), far = length(P.sub(cameraPosition)), Dy = D.y.add(D.y.sign().mul(1e-3)).toVar(), beat = this.pump.y, down = step(D.y, 0)
      const inside = float(0).toVar(), deep = float(0).toVar(), first = float(9).toVar(), second = float(9).toVar()
      for (const { c, r, a } of ROOMS) { // the way of the eye's ray through each chamber, below the skin of the light
        const C = Math.cos(a), S = Math.sin(a), R = v => vec3(v.x.mul(C).add(v.y.mul(S)), v.y.mul(C).sub(v.x.mul(S)), v.z).div(vec3(...r)), o = R(L.sub(vec3(...c))).toVar(), d = R(D).toVar(), A = dot(d, d).toVar(), B = dot(o, d).toVar(), oo = dot(o, o).toVar(), q = sqrt(max(B.mul(B).sub(A.mul(oo.sub(1))), 0)).toVar(), t0 = max(B.negate().sub(q).div(A), 0).toVar(), t1 = B.negate().add(q).div(A).max(t0).toVar()
        const tp = level.add(sin(L.x.mul(5).add(t.mul(1.3))).mul(0.014)).sub(L.y).div(Dy).toVar(), from = mix(t0, max(t0, tp), down).toVar(), to = mix(min(t1, tp), t1, down).max(from).toVar(), way = to.sub(from).toVar(), mid = L.add(D.mul(from.add(to).mul(0.5))).toVar(), e = R(mid.sub(vec3(...c)))
        inside.addAssign(exp(way.mul(-1.7)).oneMinus()); deep.addAssign(exp(way.mul(-2.4)).oneMinus().mul(exp(dot(e, e).mul(-2.2)))); const k = sqrt(oo).toVar(); second.assign(min(second, max(first, k))); first.assign(min(first, k))
      }
      // light that falls onto the silk from the lamp in each chamber
      const fall = float(0).toVar(); for (let i = 0; i < 4; i++) { const o = this.lamps.element(i), d = L.sub(o.xyz); fall.addAssign(o.w.div(dot(d, d).mul(3.4).add(0.62))) }
      const an = L.x.atan(L.z).div(TAU), wide = fwidth(L.y).add(1e-4), turn = pat(an.mul(3).add(t.mul(0.018)), L.y.mul(0.3).sub(t.mul(0.03))), curl = turn.b.mul(0.6).add(pat(an.mul(2).sub(t.mul(0.012)), L.y.mul(0.55).sub(t.mul(0.05)).add(0.4)).b.mul(0.6)).toVar()
      const under = smoothstep(0.1, -0.1, L.y.sub(level)).toVar(), e = fall.mul(0.34).mul(under.mul(0.72).add(0.28)).add(inside.mul(curl.mul(0.5).add(0.02))).add(deep.mul(curl.mul(0.7).add(0.22))).mul(this.glow.add(beat.mul(0.45))).toVar()
      // the silk: fine threads, darker where two chambers meet and where it goes in to a ring
      const thread = pat(an.mul(7), L.y.mul(1.9)).r.mul(0.2).add(0.9), seam = smoothstep(0.22, 0, second.sub(first)).mul(smoothstep(0.7, 1.05, first)).toVar(), off = abs(fract(L.y.div(RING).add(0.5)).sub(0.5)).mul(RING).toVar(), rings = smoothstep(1.0, 0.8, L.y).toVar(), valley = exp(off.mul(-30)).mul(rings).toVar(), thick = pow(nv.oneMinus(), 1.7)
      const c = warm(e.mul(thread).mul(valley.mul(-0.3).add(1)).mul(seam.mul(-0.3).add(1)).mul(thick.mul(-0.5).add(1))).toVar(); c.addAssign(vec3(2.7, 1.9, 0.85).mul(exp(abs(L.y.sub(level)).mul(-42))).mul(0.3).mul(smoothstep(0.02, 0.2, this.share))) // the skin of the light shows on the silk as a bright line
      // the rings: thin gold, bright where the light is behind them
      const w = wide.mul(0.75).max(0.0058), ring = smoothstep(w.mul(1.7), w.mul(0.4), off).mul(float(0.0058).div(w)).mul(rings).mul(0.72); c.assign(mix(c, vec3(1.7, 0.85, 0.25).mul(e.mul(0.9).add(0.14)).add(vec3(0.1, 0.16, 0.16).mul(N.y.max(0))), ring.min(1)))
      // the water shines on it from above, its edge is lit, and it is wet
      const wet = normalize(N.add(vec3(turn.r.sub(0.5), 0, curl.sub(0.5)).mul(0.22))), shine = pow(reflect(D, wet).y.max(0), 22); c.addAssign(vec3(0.02, 0.1, 0.13).mul(pow(N.y.mul(0.5).add(0.5), 2))); c.addAssign(mix(vec3(0.12, 0.4, 0.5), vec3(1.35, 0.5, 0.2), this.share.mul(0.75).add(0.1)).mul(pow(nv.oneMinus(), 3)).mul(0.55)); c.addAssign(vec3(0.75, 0.95, 1).mul(shine).mul(0.32))
      return vec4(squash(c.mul(this.power).mul(this.dim(P))), far.add(1))
    })(); return m
  }

  // ---- the veins: from a stem in a wide bow up to the glass, and a little way along the line
  veins() {
    const rnd = i => (i * 0.618034) % 1, ways = []; this.ends = []
    ENDS.forEach(([x, z, dx, dz, from], i) => {
      const [bx, by, bz, ax, ay, az, , r] = STEMS[from], a = this.world(lerp(bx, ax, 0.72), lerp(by, ay, 0.72), lerp(bz, az, 0.72)), top = this.world(ax, ay, az), e = V(x, -0.09, z), flat = Math.hypot(e.x - a.x, e.z - a.z), side = (rnd(i + 1) - 0.5) * 1.2, nx = -(e.z - a.z) / flat, nz = (e.x - a.x) / flat, on = (u, y, k = 1) => V(lerp(a.x, e.x, u) + nx * side * k, y, lerp(a.z, e.z, u) + nz * side * k), high = Math.min(-0.3, top.y + 0.2)
      const way = new T.CatmullRomCurve3([a, top, top.clone().add(V((ax - bx) * 0.5, 0.14, (az - bz) * 0.5 - 0.1)), on(0.3, high - rnd(i + 5) * 0.2, 0.7), on(0.62, -0.52 - rnd(i + 9) * 0.3), on(0.88, -0.24, 0.45), e], false, 'centripetal').getSpacedPoints(phone ? 26 : 44), thick = r * SIZE * 0.86; ways.push({ points: way, wide: u => lerp(thick, 0.02, u ** 0.4) * (1 + 0.08 * Math.sin(u * 31 + i)), tag: rnd(i) })
      this.ends.push({ at: e, way, long: way.reduce((s, p, k) => k ? s + p.distanceTo(way[k - 1]) : 0, 0) }); for (const q of [1, -1]) { const tip = V(clamp(x + dx * q * 1.6, -4.96, 4.96), -0.075, clamp(z + dz * q * 1.6, -9.96, 9.96)); if (tip.distanceTo(e) > 0.5) ways.push({ points: new T.CatmullRomCurve3([way.at(-3), e, e.clone().lerp(tip, 0.35).setY(-0.08), tip]).getSpacedPoints(12), wide: u => lerp(0.02, 0.006, u), tag: rnd(i) }) }
    }); return tubes(ways, phone ? 5 : 8)
  }
  // ---- golden vessels on the silk: from the notch down to the point, in front and behind, and branches that grow thinner to the sides
  vessels() {
    const ways = [], onto = (x, y, z) => { const p = [x, y, z], e = 0.01; for (let i = 0; i < 14; i++) { const d = smoothForm(...p) - 0.02, g = [0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return smoothForm(...a) - smoothForm(...b) }), l = Math.hypot(...g) || 1; g.forEach((v, k) => { p[k] -= v / l * d * 0.8 }) } return V(...p) }
    const lay = (list, thick, tag) => { const c = new T.CatmullRomCurve3(list.map(p => V(...p))), n = phone ? 16 : 28; ways.push({ points: c.getSpacedPoints(n).map(p => onto(p.x, p.y, p.z)), wide: u => lerp(thick, 0.004, u ** 0.8) * smooth(-0.02, 0.1, u), tag }) }
    for (const f of [1, -1]) { lay([[0.02, 0.72, 0.1 * f], [-0.03, 0.4, 0.5 * f], [0.07, 0.05, 0.7 * f], [-0.02, -0.35, 0.7 * f], [0.05, -0.75, 0.5 * f], [0.02, -1.02, 0.2 * f]], 0.026, 0.1); for (const [x, y, X, Y, b] of [[-0.01, 0.42, 1.0, 0.22, 0.3], [0, 0.4, -1.02, 0.26, 0.28], [0.06, 0.08, 0.86, -0.3, 0.2], [0.05, 0.04, -0.88, -0.26, 0.22], [0, -0.3, 0.52, -0.72, 0.12], [-0.01, -0.36, -0.5, -0.74, 0.12], [0.45, 0.42, 0.62, 0.9, 0.05], [-0.45, 0.42, -0.6, 0.92, 0.05], [0.42, -0.02, 0.98, 0.1, 0.08], [-0.42, -0.02, -0.98, 0.12, 0.08]]) lay([[x, y, 0.6 * f], [lerp(x, X, 0.45), lerp(y, Y, 0.45) + b * 0.5, 0.6 * f], [X, Y, 0.16 * f]], 0.016, (x + 3 + Y) % 1) } return tubes(ways, phone ? 4 : 6)
  }
  // glass threads with light in them: dark at the edge, bright in the middle, and what a beat sends out runs along
  gold(near = false) {
    const m = new T.NodeMaterial(); if (near) m.positionNode = this.at.add(this.beaten(positionGeometry).mul(SIZE)); const H = varying(attribute('how', 'vec4')), N0 = varying(attribute('normal', 'vec3')), t = this.clock, { runs } = this
    m.fragmentNode = Fn(() => {
      const P = positionWorld, D = normalize(P.sub(cameraPosition)), nv = dot(normalize(N0), D).abs().clamp(0, 1), run = (age, k) => { const d = H.x.sub(age.mul(6.4)); return exp(d.mul(d).mul(-1.6)).mul(k).mul(exp(age.mul(-0.55))) }, wave = run(runs.x, runs.y).add(run(runs.z, runs.w)), drift = texture(this.sea.pattern, vec2(H.x.mul(0.09).sub(t.mul(0.03)), H.w)).b, core = pow(nv, 5)
      const c = near ? vec3(1.45, 0.56, 0.13).mul(nv.mul(0.75).add(0.25)).mul(this.share.mul(0.7).add(0.3)).add(vec3(3.0, 1.9, 0.8).mul(run(runs.x.sub(0.1), runs.y)).mul(0.9)) : mix(vec3(0.05, 0.05, 0.055), vec3(0.4, 0.12, 0.045), pow(nv, 1.6)).add(vec3(1.9, 0.92, 0.27).mul(core).mul(this.share.mul(0.85).add(0.1)).mul(smoothstep(0.25, 0.8, drift).mul(0.9).add(0.3))).add(vec3(3.2, 1.9, 0.7).mul(wave).mul(core.add(0.3))); return vec4(squash(c.mul(this.power).mul(this.dim(P))), length(P.sub(cameraPosition)).add(1))
    })(); return m
  }

  // ---- everybody's minutes: small lights that go round in the chambers. Seen from above they are gold; down there each has its own colour, and mine shine
  minutes() {
    const n = this.many = phone ? 120 : 300, seed = new Float32Array(n * 4), who = new Float32Array(n * 4), vol = ROOMS.map(o => o.r[0] * o.r[1] * o.r[2]), all = vol.reduce((a, b) => a + b); for (let i = 0; i < n; i++) { let u = (i * 0.618034) % 1 * all, k = 0; while (k < 3 && (u -= vol[k]) > 0) k++; seed.set([k, (i * 0.7548777) % 1, (i * 0.5698403) % 1, (i * 0.3819) % 1], i * 4) }
    const g = quads(n, { seed, who }), m = new T.NodeMaterial(); Object.assign(m, add, { blendDst: T.OneMinusSrcAlphaFactor }); this.who = g.attributes.who; this.who.setUsage(T.DynamicDrawUsage); const S = attribute('seed', 'vec4'), W = attribute('who', 'vec4'), Q = varying(positionGeometry.xy), t = this.clock, room = f => mix(mix(f(ROOMS[0]), f(ROOMS[1]), step(0.5, S.x)), mix(f(ROOMS[2]), f(ROOMS[3]), step(2.5, S.x)), step(1.5, S.x)), C = room(o => vec3(...o.c)), R = room(o => vec3(...o.r)), lean = room(o => float(o.a))
    const at = Fn(() => { const top = min(C.y.add(R.y), this.level.sub(0.03)), low = C.y.sub(R.y.mul(0.94)), y = mix(low, top, fract(S.z.add(t.mul(S.w.mul(0.018).add(0.006))))).toVar(), h = y.sub(C.y).div(R.y).clamp(-0.98, 0.98), a = S.y.mul(TAU).add(t.mul(S.w.mul(0.4).add(0.18))), rad = sqrt(h.mul(h).oneMinus()).mul(sqrt(S.w).mul(0.86)), p = vec3(sin(a).mul(R.x).mul(rad), y.sub(C.y), cos(a).mul(R.z).mul(rad)); return this.beaten(vec3(C.x.add(p.x.mul(cos(lean))).sub(p.y.mul(sin(lean))), C.y.add(p.y.mul(cos(lean))).add(p.x.mul(sin(lean))), C.z.add(p.z))).mul(SIZE).add(this.at) })()
    const there = varying(smoothstep(-0.02, 0.1, this.level.sub(C.y.sub(R.y))).mul(step(0.001, W.w))), there0 = there, mine = varying(step(1.5, W.w)), hue = varying(mix(vec3(1, 0.74, 0.36), W.xyz.mul(1.15).add(0.06), this.own)), blink = varying(sin(t.mul(S.w.mul(2.2).add(1.1)).add(S.y.mul(40))).mul(0.3).add(0.75))
    // drawn over the silk, though they swim behind it: as far away as its front side
    m.vertexNode = Fn(() => { const p = at.toVar(), toEye = normalize(cameraPosition.sub(p)), big = mix(S.z.mul(0.026).add(0.032).mul(this.own.mul(0.9).add(1)), mix(float(0.05), S.z.mul(0.04).add(0.09), this.own), step(1.5, W.w)).mul(there), v = cameraViewMatrix.mul(vec4(p, 1)), d = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p.add(toEye.mul(1.5)), 1))), o = cameraProjectionMatrix.mul(vec4(v.xy.add(positionGeometry.xy.mul(big)), v.zw)); return vec4(o.xy, d.z.div(d.w).mul(o.w), o.w) })()
    const dimmed = varying(this.dim(at))
    m.fragmentNode = Fn(() => { const r = length(Q), k = r.oneMinus().max(0), star = k.mul(k).mul(float(0.018).div(r.mul(r).add(0.02))).add(k.pow(3).mul(0.14)); // down there it is somebody's colour, not only more light: it stands before the gold behind it
      const here = this.own.mul(k.mul(k)).mul(there0).mul(mix(float(0.55), float(0.92), mine)); return vec4(squash(hue.mul(star.mul(mix(float(0.8), float(2.3), mine.mul(this.own))).add(here.mul(mix(float(0.35), float(0.75), mine)))).mul(blink).mul(this.power).mul(dimmed)), here.min(0.95)) })()
    const mesh = new T.Mesh(g, m); mesh.renderOrder = 3; return mesh
  }
  // the water shines round it
  halo() {
    const g = quads(1, { seed: new Float32Array(4) }), m = new T.NodeMaterial(); Object.assign(m, add); const Q = varying(positionGeometry.xy), away = normalize(this.at.sub(cameraPosition)).mul(1.1)
    m.vertexNode = Fn(() => { const v = cameraViewMatrix.mul(vec4(this.at.add(away), 1)); return cameraProjectionMatrix.mul(vec4(v.xy.add(positionGeometry.xy.mul(4.6)), v.zw)) })(); const dimmed = varying(this.dim(this.at))
    m.fragmentNode = Fn(() => { const r = length(Q), k = r.oneMinus().max(0), wisp = texture(this.sea.pattern, Q.mul(0.33).add(vec2(this.clock.mul(0.008), this.clock.mul(0.013)))).b; return vec4(squash(vec3(1.1, 0.42, 0.1).mul(k.mul(k).mul(exp(r.mul(-2.6)))).mul(wisp.mul(0.8).add(0.6)).mul(this.share.mul(0.85).add(0.1)).mul(this.glow).mul(this.power).mul(dimmed)), 0) })()
    const mesh = new T.Mesh(g, m); mesh.renderOrder = 1; return mesh
  }

  // ---- what the club says: how full it is, and whose the lights are. Shares in whole lights, everybody at least three; spread, so that nobody's stand in one place
  club() {
    const { club } = this.s, l = club.tank.by ?? [], key = JSON.stringify([l, club.players.map(p => p.colour)]); if (key === this.told) return; this.told = key; const all = l.reduce((a, [, n]) => a + n, 0) || 1, { array } = this.who, list = []
    for (const [id, n] of l) { const h = lit(club.person(id)?.colour ?? '#ffb75e'), k = Math.max(3, Math.round(n / all * this.many)); for (let j = 0; j < k; j++) list.push([(j + 0.5) / k, h, id === club.me]) } list.sort((a, b) => a[0] - b[0]); for (let i = 0; i < this.many; i++) { const o = list[i]; array.set(o ? [...o[1], o[2] ? 2 : 1] : [0, 0, 0, 0], i * 4) } this.who.needsUpdate = true
  }
  // ---- a beat. strong: 0.5 at rest, 1 when somebody's light came in
  beat(strong = 0.5) { this.since = 0; this.strong = strong; const r = this.runs.value; r.z = r.x; r.w = r.y; r.x = -0.12; r.y = strong * 1.5; this.next = this.pace }
  // somebody taps it: it answers
  touched() { this.beat(1); this.slosh = 1; this.glad = Math.min(1, this.glad + 0.6); const o = this.at.value; this.s.court.answer(o.x, o.z, 0.8); this.s.song.taken?.(0.5) }
  get pace() { return this.s.club.tank.ready ? 1.25 : lerp(2.3, 1.6, this.full) }
  update(dt) {
    const { s } = this, { tank } = s.club, late = s.wisps?.late ?? 0, share = tank.on === false ? 0.4 : late ? clamp((tank.fuel - late) / tank.goal, 0, 1) : tank.share, { pump, runs } = this; this.time += dt; this.clock.value = this.time % 3600; this.full = near(this.full, share, 1.1, dt); this.share.value = this.full; this.next -= dt; if (this.next <= 0) this.beat(tank.ready ? 0.75 : 0.5); this.lay(s.place?.narrow ?? innerWidth < innerHeight)
    const t = this.since += dt, k = this.strong, one = (at, up, out) => t < at ? 0 : t < at + up ? smooth(0, up, t - at) : Math.exp(-(t - at - up) / out); pump.value.set(one(0, 0.09, 0.12) * k, one(0.17, 0.1, 0.2) * k); for (const a of ['x', 'z']) runs.value[a] += dt
    this.slosh = near(this.slosh, 0, 1.2, dt); const level = this.level.value = lerp(LOW, HIGH, this.full ** 0.85) + Math.sin(this.time * 3.1) * this.slosh * 0.05 + pump.value.y * 0.02; this.glad = near(this.glad, 0, 1.4, dt); this.glow.value = 0.62 + 0.3 * this.full + this.glad * 0.5
    ROOMS.forEach(({ c, r }, i) => { const low = c[1] - r[1], f = clamp((level - low) / r[1] / 2, 0, 1); this.lamps.array[i].set(c[0], low + f * r[1], c[2], f ** 0.7 * (1 + 0.12 * Math.sin(this.time * 1.7 + i * 2.1) + 0.7 * (i < 2 ? pump.value.y : pump.value.x))) })
    this.power.value = near(this.power.value, this.within ? 1 : s.on ? 0.6 : 1.8, 1.5, dt); this.own.value = near(this.own.value, this.within ? 1 : 0, 2.2, dt); const o = this.at.value; s.court.heart.value.set(o.x, o.z, -o.y, (0.1 + 0.9 * this.full) * (this.glow.value + pump.value.y * 0.5) * this.power.value)
  }
}
