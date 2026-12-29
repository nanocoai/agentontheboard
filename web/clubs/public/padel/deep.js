// SPDX-License-Identifier: Apache-2.0
// The whale that carries the club: dark wet skin with old scratches and barnacles, a friendly eye, and, the more it wakes,
// a night full of stars inside. And water that flies.
import * as T from 'three/webgpu'
import { Fn, If, Loop, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, cross, dot, exp, float, floor, fract, length, max, min, mix, normalLocal, normalize, positionGeometry, positionLocal, positionWorld, pow, reflect, screenSize, screenUV, sin, smoothstep, sqrt, step, texture, transformNormal, varying, vec2, vec3, vec4, Discard } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { MOVES, squash, unsquash } from '../engine/light.js'
import { MIRROR } from './twice.js'
import { cells, heap, named, paint } from './heaven.js'
import { moved } from './lean.js'

// Fine drops and threads, painted once: for white water, and as stars inside the whale.
export function splatter(renderer) {
  // R: drops of every size, B: the same, others. G: a web of threads. A: soft clouds
  const drops = named('padelDrops', 'float', { q: 'vec2', n: 'float', k: 'float' }, ([q, n, k]) => { const p = q.mul(n), i = floor(p).toVar(), f = fract(p).toVar(), v = float(0).toVar(); Loop(9, ({ i: j }) => { const o = vec2(float(j.mod(3)), float(j.div(3))).sub(1).toVar(), c = i.add(o).mod(n).add(k).toVar(), h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))).mul(43758.5453)).toVar(), r = pow(h.z, 2.5).mul(0.42).add(0.07); v.assign(max(v, float(1).sub(length(o.add(h.xy).sub(f)).div(r)).mul(h.z.mul(0.4).add(0.6)))) }); return v })
  const web = (q, n) => { const c = cells(q, n); return smoothstep(0.34, 0.0, c.y.sub(c.x)) }
  return paint(renderer, 1024, 1024, q0 => { const q = q0.toVar(), w = q.add(vec2(heap(q, 7, 4), heap(q.add(0.37), 7, 4)).sub(0.5).mul(0.09)).toVar(); return vec4(max(drops(w, 19, 3), max(drops(w.add(0.21), 43, 5).mul(0.9), drops(q.add(0.4), 91, 9).mul(0.8))), max(web(w, 11), web(w.add(0.3), 27).mul(0.8)), max(drops(w.add(0.7), 31, 21), drops(q.add(0.13), 71, 33).mul(0.85)), heap(q, 5, 5, 0.56)) }, { type: T.UnsignedByteType, sharp: 12 })
}

const BONES = 30, HEAD = 5.45, TAIL = -6.9, LONG = HEAD - TAIL
const spin = (q, p) => p.add(cross(q.xyz, cross(q.xyz, p).add(p.mul(q.w))).mul(2))
export class Whale {
  constructor(light, sea, heaven) { Object.assign(this, { light, sea, heaven }); this.fog = uniform(new T.Vector2(-999, 0)); this.waves = uniformArray(Array.from({ length: 3 }, () => new T.Vector4(99, 0, 0, 0)), 'vec4'); this.rim = uniform(new T.Vector3(0.5, 0.62, 0.6)); this.night = uniform(0); this.size = 1; this.time = 0; this.flap = 0; this.head = new T.Vector3(0, -40, 0); this.bones = Array.from({ length: BONES }, () => ({ p: new T.Vector3(0, -60, 0), q: new T.Quaternion(), v: new T.Vector3() })) }
  async load() { this.raw = await fetch(new URL('./whale.bin', import.meta.url)).then(r => { if (!r.ok) throw Error('The whale did not arrive.'); return r.arrayBuffer() }) }
  build() {
    const head = new Uint32Array(this.raw, 0, 4), pick = phone ? 1 : 0; let at = 16; for (let i = 0; i < pick; i++) at += head[i * 2] * 12 + head[i * 2 + 1] * 4
    const n = head[pick * 2], m = head[pick * 2 + 1], P = new Uint16Array(this.raw, at, n * 4), Q = new Int8Array(this.raw, at + n * 8, n * 4), I = new Uint32Array(this.raw.slice(at + n * 12, at + n * 12 + m * 4)), pos = new Float32Array(n * 3), fin = new Float32Array(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = P[i * 4 + k] / 65535 * 16 - 8; fin[i] = P[i * 4 + 3] / 65535 }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(Q, 4, true)); g.setAttribute('fin', new T.BufferAttribute(fin, 1)); g.setIndex(new T.BufferAttribute(I, 1))
    this.place = uniformArray(Array.from({ length: BONES }, () => new T.Vector4(0, -60, 0, 0)), 'vec4'); this.turns = uniformArray(Array.from({ length: BONES }, () => new T.Vector4(0, 0, 0, 1)), 'vec4'); this.beat = uniform(0); this.clock = uniform(0); this.glow = uniform(1); this.water = uniform(0); this.joy = uniform(0); this.lid = uniform(0.62); this.fan = uniform(0.05); this.pour = uniform(new T.Vector2(0, 0)) // white water that runs off it: how much, since when
    this.hue1 = uniform(new T.Vector3(0.02, 0.2, 0.62)); this.hue2 = uniform(new T.Vector3(0.3, 0.07, 0.62)); this.hue3 = uniform(new T.Vector3(0.05, 0.8, 0.78))
    const material = this.material = new T.NodeMaterial(), p0 = positionGeometry, fin0 = attribute('fin', 'float'), nn = attribute('normal', 'vec4'), s = p0.z.negate().add(HEAD).div(LONG).mul(BONES - 1).clamp(0, BONES - 1.001), i = s.floor().toInt(), f = s.fract(), { light, heaven, sea } = this
    const q = Fn(() => { const a = this.turns.element(i), b = this.turns.element(i.add(1)); return normalize(mix(a, b.mul(step(0, dot(a, b)).mul(2).sub(1)), f)) })(), spot = Fn(() => { const a = this.place.element(i), b = this.place.element(i.add(1)); return mix(a, b, f) })()
    material.positionNode = Fn(() => {
      const wing = smoothstep(1.2, 1.9, abs(p0.x)).mul(step(-3, p0.z)), out = abs(p0.x).sub(1.2).max(0), a = this.beat.mul(wing), wide = abs(p0.x).sub(0.2).max(0), fluke = smoothstep(-4.5, -5.6, p0.z), wag = this.clock.mul(1.12).sub(wide.mul(1.35)), much = fluke.mul(pow(wide, 1.7)).mul(this.fan), y = p0.y.add(out.mul(sin(a.mul(0.75)))).add(out.mul(out).mul(sin(this.beat.mul(0.9).sub(0.6))).mul(0.045).mul(wing)).add(much.mul(sin(wag).add(sin(this.clock.mul(0.47).add(1)).mul(0.5)))), x = p0.x.sub(p0.x.sign().mul(out).mul(cos(a.mul(0.75)).oneMinus()))
      const turn = q.toVar(), bow = much.mul(sin(wag).add(sin(this.clock.mul(0.47).add(1)).mul(0.5)).mul(1.7).div(wide.max(0.1)).sub(cos(wag).mul(1.35))), flat = nn.xyz.add(vec3(p0.x.sign().mul(sin(a.mul(0.75)).add(bow)).mul(nn.y).negate(), 0, 0)); normalLocal.assign(spin(turn, normalize(flat))); return spot.xyz.add(spin(turn, vec3(x, y, 0)).mul(spot.w))
    })()
    const R = varying(p0), N0 = varying(normalLocal), NR = varying(nn.xyz), K = varying(nn.w), Fin = varying(fin0), way = cameraPosition.sub(positionWorld), back = varying(spin(vec4(q.xyz.negate(), q.w), way)), t = this.clock
    const skin = (behindIt, fog) => Fn(() => {
      const P = positionWorld, far = length(way), V = way.div(far), N = normalize(N0).toVar(), nv0 = dot(N, V), nv = nv0.clamp(0.02, 1).toVar(), W = normalize(back)
      // in the mirror of the sea nothing of it may be seen that is under the water
      Discard(cameraPosition.y.lessThan(this.water).and(P.y.lessThan(this.water.sub(0.02))))
      const thin = Fin.mul(0.85).add(smoothstep(-4.2, -6, R.z).mul(0.5)).clamp(0, 1), flat = smoothstep(0.25, 0.7, Fin), round = d => { const q = R.sub(W.mul(d)); return vec2(q.y.sub(0.1).atan(abs(q.x).add(0.001)).mul(0.62), q.z.mul(0.42)) }
      // a night inside: three depths of stars that slide against each other, clouds of light between them. A star: a small hard core in a soft glow.
      const star = (d, size, k, c) => { const v = texture(sea.splat, round(d).mul(size).add(k))[c].mul(flat.oneMinus()).toVar(); return pow(v, 6).mul(3.2).add(pow(v, 2.2).mul(0.3)) }, cloud = (d, size, k) => texture(sea.pattern, round(d).mul(size).add(vec2(t.mul(0.004), k))).b
      const c1 = cloud(0.25, 0.16, 0.1), c2 = cloud(0.8, 0.09, 0.4), mist = c1.mul(0.5).add(c2.mul(0.65)), silk = cloud(0.45, 0.47, 0.9), dust = smoothstep(0.35, 0.8, mist).mul(silk.mul(0.95).add(0.35)), core = smoothstep(0.62, 1.0, mist.mul(silk.mul(0.5).add(0.66))), crowd = smoothstep(0.25, 0.8, c1.mul(0.6).add(c2.mul(0.5))).mul(1.15).add(0.12)
      const shimmer = sin(t.mul(1.9).add(R.z.mul(2.1)).add(c1.mul(9))).mul(0.25).add(0.75), wing = pow(texture(sea.splat, vec2(R.x, R.z).mul(0.3)).b, 5).mul(1.6).mul(flat)
      const s1 = star(0.1, 0.62, 0.2, 'r').mul(shimmer), s2 = star(0.55, 0.5, 0.55, 'b'), s3 = star(1.15, 0.8, 0.83, 'r')
      // light that runs out from the court after every hit, to the head and to the tail
      const from = abs(R.z.sub(0.67)), waves = float(0).toVar(); for (let i = 0; i < 3; i++) { const o = this.waves.element(i), d = from.sub(o.x); waves.addAssign(exp(d.mul(d).mul(-3.2)).add(exp(min(d, 0).mul(1.1)).mul(step(d, 0)).mul(0.22)).mul(o.y)) }
      const night = mix(this.hue1, this.hue2, smoothstep(0.3, 0.75, c2.add(R.z.mul(-0.035)))), sky = vec3(0.75, 0.95, 1).mul(s1).add(mix(vec3(0.45, 0.8, 1), vec3(0.95, 0.6, 1), smoothstep(0.35, 0.65, c1)).mul(s2).mul(0.95)).add(vec3(0.35, 0.75, 1).mul(s3).mul(0.6)).mul(crowd).add(vec3(0.5, 0.95, 1).mul(wing)), inner = night.mul(dust.mul(dust).mul(0.72).add(0.02)).add(this.hue3.mul(core).mul(0.3)).mul(thin.mul(0.45).oneMinus()).add(sky).toVar()
      // a wave of light runs from the head to the tail
      const beat = fract(t.mul(0.23)), run = exp(pow(abs(R.z.sub(float(7).sub(beat.mul(17))).mul(0.8)), 2).negate()); inner.mulAssign(run.mul(0.8).add(1)); inner.mulAssign(this.glow.add(waves.mul(0.75))); const wake = this.glow.add(waves.mul(0.4)).toVar()
      // lines on the throat, dots on the head, the edge of the fins
      const low = smoothstep(-0.12, -0.5, N.y).mul(smoothstep(-1.4, 0.2, R.z)).mul(smoothstep(5.2, 4.5, R.z)).mul(smoothstep(1.5, 1.2, abs(R.x))).mul(Fin.oneMinus()), pleat = abs(fract(R.x.mul(4.2).add(0.5)).sub(0.5)).mul(2), groove = smoothstep(0.2, 0.02, pleat).mul(low).mul(smoothstep(0.3, 0.62, c1).mul(0.85).add(0.15))
      inner.addAssign(this.hue3.mul(groove).mul(0.6).mul(run.mul(1.5).add(0.55)).mul(wake)); inner.addAssign(vec3(0.5, 1, 0.95).mul(smoothstep(0.5, 0.95, K)).mul(shimmer).mul(0.9).mul(wake.sub(0.12).max(0))); N.assign(normalize(N.add(vec3(sin(R.x.mul(26.4)).mul(low).mul(0.16), 0, 0))))
      // clear skin: what is behind it, bent; more of its own light where one looks along it
      const refr = normalize(V.negate().sub(N.mul(0.42))), behind = mix(vec3(0.005, 0.05, 0.075), heaven.at(normalize(vec3(refr.x, abs(refr.y).add(0.03), refr.z)), float(0.12)), smoothstep(-0.2, 0.15, refr.y)), edge = pow(nv.oneMinus(), 2.2), veil = this.hue3.mul(edge).mul(0.85).add(this.hue2.mul(pow(nv.oneMinus(), 5)).mul(1.1)).add(this.hue1.mul(0.35).mul(nv.oneMinus())).mul(this.glow.mul(0.8).add(0.2))
      // the outside, as a photograph would show it: slate skin, paler below, scratches of a long life, barnacles
      const onSide = smoothstep(0.42, 0.72, abs(NR.x)), skinAt = mix(R.xz, R.yz.mul(vec2(1.15, 1)), onSide), m1 = texture(sea.pattern, skinAt.mul(0.19)).b, m2 = texture(sea.pattern, skinAt.mul(vec2(1.1, 0.8)).add(0.31)).b, m3 = texture(sea.pattern, skinAt.mul(5.3)).a, scar = smoothstep(0.55, 0.9, texture(sea.splat, skinAt.mul(vec2(0.55, 0.1)).add(vec2(0.2, 0.6))).g).mul(m2.mul(1.4).sub(0.25).clamp()), pale = smoothstep(-0.22, -0.95, R.y.add(m1.sub(0.5).mul(0.55))).mul(smoothstep(-2.8, 0.1, R.z)).mul(flat.mul(0.6).oneMinus()).mul(smoothstep(-3.4, -1.6, R.z))
      const crust = smoothstep(0.5, 0.75, m1.add(m2.mul(0.3)).sub(0.18)).mul(smoothstep(2.6, 4.2, R.z).mul(smoothstep(0.35, -0.3, R.y)).add(smoothstep(0.55, 0.95, Fin).mul(0.7))).clamp(), shell = texture(sea.splat, skinAt.mul(1.9)).r, barn = smoothstep(0.32, 0.62, shell).mul(crust)
      const slate = mix(mix(vec3(0.02, 0.031, 0.042), vec3(0.05, 0.068, 0.08), m2.mul(0.7).add(m1.mul(0.3))), vec3(0.24, 0.27, 0.28), pale.mul(0.8)).mul(m3.mul(0.4).add(0.8)).mul(m1.mul(0.7).add(0.62)), folds0 = texture(sea.pattern, skinAt.mul(vec2(0.95, 2.1)).add(m1.mul(0.12))).r.mul(0.62).add(texture(sea.pattern, skinAt.mul(vec2(2.7, 5.2))).r.mul(0.38)).toVar(), skin = mix(slate.mul(folds0.mul(0.75).oneMinus()).mul(1.12).add(vec3(0.075, 0.085, 0.09).mul(scar)), vec3(0.36, 0.34, 0.29).mul(shell.mul(0.8).add(0.35)), barn.mul(0.85)).toVar()
      // small folds and the film of water on it
      const film = texture(sea.fine, skinAt.mul(0.62)).xy.mul(0.5).add(texture(sea.fine, skinAt.yx.mul(1.9)).xy.mul(0.34)).add(texture(sea.fine, skinAt.mul(6.3)).xy.mul(0.42)), bumpy = normalize(N.add(mix(vec3(film.x, 0, film.y), vec3(0, film.x, film.y), onSide).mul(barn.mul(1.5).add(0.62)))).toVar()
      // the light of the evening on it: the wide sky, the embers, the water below; the lamps along the rim of the deck
      const sky0 = heaven.at(normalize(vec3(bumpy.x, max(bumpy.y, 0).add(0.22), bumpy.z)), float(1.15)), lee = mix(vec3(0.008, 0.03, 0.042), sky0, smoothstep(-0.55, 0.35, bumpy.y)), ell = length(vec2(P.x.div(13.3), P.z.sub(2.5).div(18.8))).max(0.05).toVar(), under = mix(float(1), smoothstep(0.62, 1.22, ell), smoothstep(-20, -4, P.y).mul(smoothstep(1.5, -0.5, P.y))), rimP = vec3(P.x.div(ell), -0.4, P.z.sub(2.5).div(ell).add(2.5)), rv0 = rimP.sub(P), rd2 = dot(rv0, rv0), rL = rv0.div(sqrt(rd2)), rn = dot(bumpy, rL).mul(0.7).add(0.3).clamp(), lamp = this.rim.mul(rn).div(rd2.mul(0.05).add(sqrt(rd2).mul(0.5)).add(0.5)).mul(mix(vec3(1.15, 0.85, 0.6), vec3(0.55, 1, 1.15), smoothstep(1, 5, sqrt(rd2))))
      // far from the deck the whole club is one warm lamp: it lies as a golden sheen on the wet flukes
      const toClub = vec3(0, 4, -4).sub(P), cd = length(toClub), cL = toClub.div(cd), club = vec3(1, 0.66, 0.36).mul(smoothstep(16, 30, cd).mul(smoothstep(110, 40, cd))).toVar()
      const lw = light.lampAt.sub(P), ld = dot(lw, lw).toVar(), LL = lw.div(sqrt(ld)).toVar(), lantern = light.lampHue.div(ld.add(6)).mul(dot(bumpy, LL).clamp().mul(0.92).add(0.04)), // The evening stands behind the raised tail: its light comes through the thin upper edge of the flukes, and lies on the edge itself
      // (how far this place is from the edge, in the measure of the resting body: the edge as numbers taken from the net)
      wideR = abs(R.x), brink = R.z.add(5.9).add(smoothstep(0, 0.75, wideR).mul(0.4)).add(pow(wideR.sub(1.2).max(0), 1.9).mul(0.28)).max(0).add(m1.sub(0.5).mul(0.05)).max(0), toEve = pow(dot(V.negate(), light.emberTo).clamp(), 3).toVar(),
      through = light.ember.mul(toEve).mul(pow(dot(N, V).abs().oneMinus(), 5).mul(Fin).mul(0.5).add(exp(brink.mul(-26)).mul(0.42).add(exp(brink.mul(-5.5)).mul(0.075).mul(folds0.oneMinus().mul(1.3))).mul(smoothstep(-5.2, -5.9, R.z)))), outside = skin.mul(lee.mul(under.mul(0.92).add(0.08)).add(lamp).add(club.mul(dot(bumpy, cL).clamp()).mul(0.34)).add(lantern)).add(through).toVar()
      const clearer = smoothstep(0.35, 1.5, wake).mul(barn.oneMinus()).mul(0.14).toVar(), c = mix(outside, behind.mul(0.3).add(veil).add(outside.mul(0.35)), clearer).add(inner.mul(mix(float(0.8), float(1), clearer))).add(this.hue3.mul(thin).mul(pow(dot(N, V).abs().oneMinus(), 2.5).mul(0.13).add(0.008)).mul(wake)).toVar()
      // mouth and eye
      const zf = smoothstep(5.3, 2.9, R.z), my = zf.mul(-0.44).add(0.02).add(smoothstep(2.9, 2.35, R.z).mul(0.2)), lip = smoothstep(0.085, 0.0, abs(R.y.sub(my))).mul(smoothstep(2.15, 2.5, R.z)); c.mulAssign(lip.mul(0.7).oneMinus()); c.addAssign(this.hue3.mul(smoothstep(0.06, 0, abs(R.y.sub(my).add(0.09)))).mul(smoothstep(2.2, 2.6, R.z)).mul(0.22).mul(wake))
      // the eye: a dark wet ball under two heavy lids with folds round them; amber, with an oval pupil; the lamps of the club shine in it
      const e = vec3(abs(R.x), R.y, R.z).sub(vec3(1.56, 0.02, 2.05)), ez = e.z.div(0.225), ey = e.y.div(0.2), er = length(vec2(ez, ey)).add(step(abs(R.x), 1.15).mul(9)).toVar(), ray = ey.atan(ez), wob = m2.sub(0.5).mul(0.16), lower = ez.mul(ez).mul(0.42).sub(0.8).add(ez.mul(0.05)).toVar(), lifted = this.lid.mul(1.12).add(0.05).sub(ez.mul(ez).mul(0.5)).sub(ez.mul(0.08)), upper = max(lifted, lower).toVar(), open = smoothstep(0.035, -0.035, ey.sub(upper)).mul(smoothstep(-0.035, 0.035, ey.sub(lower))).mul(smoothstep(0, 0.07, lifted.sub(lower))), ball = smoothstep(1.06, 1.0, er).mul(open).toVar(), socket = smoothstep(2.3, 0.9, er)
      const crease = r => { const d = er.add(wob).sub(r); return exp(d.mul(d).mul(-520)).sub(exp(d.sub(0.055).mul(d.sub(0.055)).mul(-420)).mul(0.7)) }, folds = crease(1.2).add(crease(1.42).mul(0.7)).add(crease(1.72).mul(0.42)).mul(smoothstep(2.1, 1.1, er)), lidLine = min(abs(ey.sub(upper)), abs(ey.sub(lower))), brim = smoothstep(0.1, 0.02, lidLine).mul(smoothstep(1.12, 1.0, er)).mul(open.oneMinus())
      c.addAssign(vec3(0.3, 0.32, 0.33).mul(lee.mul(under).mul(0.6).add(lantern).add(lamp.mul(0.5))).mul(smoothstep(3.1, 1.1, er)).mul(folds0.mul(1.1).oneMinus().max(0.1)).mul(m2.mul(0.8).add(0.5)).mul(barn.oneMinus())); c.mulAssign(socket.mul(0.4).oneMinus()); c.mulAssign(folds.mul(0.8).oneMinus().clamp(0.12, 1.7)); c.addAssign(vec3(0.05, 0.062, 0.07).mul(lee.add(lamp.mul(0.5)).add(lantern)).mul(brim).mul(3)); c.addAssign(this.hue3.mul(smoothstep(1.5, 1.0, er)).mul(brim).mul(0.16).mul(wake))
      const irisR = er.div(0.86), pr = length(vec2(ez.mul(0.82), ey.mul(1.2))).div(0.86), wide = mix(float(0.5), float(0.36), wake.min(1)), pupil = smoothstep(wide.add(0.045), wide.sub(0.02), pr), fib = texture(sea.pattern, vec2(ray.mul(1.2), irisR.mul(0.09).add(0.3))).b.mul(0.7).add(texture(sea.pattern, vec2(ray.mul(3.1), irisR.mul(0.16))).b.mul(0.55)), gather = smoothstep(0.75, -0.85, ey).mul(0.85).add(0.16), limb = smoothstep(1.0, 0.8, irisR)
      const amber = mix(vec3(0.42, 0.17, 0.035), vec3(0.95, 0.56, 0.17), smoothstep(0.75, 0.42, irisR).mul(0.8).add(fib.mul(0.35)).clamp()), iris = amber.mul(fib.mul(1.1).add(0.12)).mul(gather).mul(limb.mul(0.9).add(0.03)).mul(wake.mul(0.7).add(0.34)), glass = mix(iris, vec3(0.002, 0.003, 0.005), pupil).add(vec3(0.004, 0.01, 0.016)).add(this.hue3.mul(smoothstep(0.12, 0.0, abs(irisR.sub(0.93)))).mul(0.09).mul(wake.add(0.35))).toVar()
      const Nb = normalize(N.add(vec3(0, ey, ez).mul(0.8))), rb = reflect(V.negate(), Nb), fb = pow(dot(Nb, V).clamp(0.02, 1).oneMinus(), 4).mul(0.6).add(0.05); glass.addAssign(mix(vec3(0.01, 0.03, 0.045), heaven.at(normalize(vec3(rb.x, abs(rb.y).add(0.02), rb.z)), float(0.05)), smoothstep(-0.12, 0.05, rb.y)).mul(fb.mul(2.2)))
      for (let i = 0; i < 6; i++) { const u = i - 2.5, d = length(vec2(ez.sub(u * 0.083 + 0.2), ey.sub(0.37 - u * u * 0.012))), w = 0.03 - Math.abs(u) * 0.0022; glass.addAssign(vec3(1.5, 1.2, 0.85).mul(smoothstep(w, w * 0.45, d).add(exp(d.mul(d).mul(-260)).mul(0.16)))) }
      const shadeLid = smoothstep(0, 0.3, upper.sub(ey)).mul(0.8).add(0.2), tear = smoothstep(0.045, 0.01, ey.sub(lower).sub(0.03).abs()); glass.mulAssign(shadeLid); glass.addAssign(lee.mul(0.7).add(0.02).mul(tear)); c.assign(mix(c, glass, ball))
      // wet: sky and moon on it, the small lamp too
      const wetN = mix(normalize(N.add(bumpy).add(N)), N, ball), rv = reflect(V.negate(), wetN), fr = pow(dot(wetN, V).clamp(0.02, 1).oneMinus(), 5).mul(0.9).add(0.045).mul(barn.mul(0.8).oneMinus()).mul(under.mul(0.8).add(0.2)), mirror = mix(vec3(0.006, 0.035, 0.05), heaven.at(normalize(vec3(rv.x, abs(rv.y).add(0.02), rv.z)), float(0.09)), smoothstep(-0.15, 0.05, rv.y)); c.assign(c.mul(fr.oneMinus()).add(mirror.mul(fr))); // the line of light under the deck's rim, mirrored as a line: where does the mirrored ray pass the height of the rim?
      const rt = float(-0.4).sub(P.y).div(max(rv.y, 0.03)), hit = P.xz.add(rv.xz.mul(rt)), off = length(vec2(hit.x.div(13.3), hit.y.sub(2.5).div(18.8))).sub(1).mul(15), wideL = rt.mul(0.11).add(0.2); c.addAssign(vec3(0.42, 0.9, 1).mul(exp(off.mul(off).div(wideL.mul(wideL)).negate())).mul(float(0.2).div(wideL)).mul(fr.mul(2.4).add(0.05)).mul(m2.mul(0.9).add(0.4)).mul(step(0.03, rv.y)).mul(step(P.y, -0.5)).mul(smoothstep(30, 8, rt)).mul(barn.oneMinus()))
      const H = normalize(light.emberTo.add(V)), nh = dot(wetN, H).clamp(); c.addAssign(light.ember.mul(pow(nh, 120).mul(0.42).add(pow(nh, 18).mul(0.02))).mul(smoothstep(-0.1, 0.25, dot(N, light.emberTo))).mul(barn.oneMinus()).mul(ball.oneMinus())); const h2 = dot(wetN, normalize(LL.add(V))).clamp(); c.addAssign(club.mul(pow(dot(wetN, normalize(cL.add(V))).clamp(), 22).mul(0.1).add(pow(dot(wetN, normalize(cL.add(V))).clamp(), 190).mul(0.42)))); c.addAssign(light.lampHue.div(ld.add(6)).mul(pow(h2, 90).mul(0.5).add(pow(h2, 14).mul(0.03))).mul(barn.oneMinus()).mul(ball.oneMinus()))
      // the sea runs off it in white streams: the white climbs up its sides as fast as the sheets of the splash rise (crash.js), then the streams tear and the skin comes out
      If(this.pour.x.greaterThan(0.004), () => {
        const run = skinAt.mul(vec2(0.2, 0.3)).add(vec2(this.pour.y.mul(0.07), 0)), a = texture(sea.splat, run).toVar(), b = texture(sea.splat, run.mul(2.7).add(vec2(this.pour.y.mul(0.13), 0.4))).toVar(), thick = a.a.mul(0.95).add(a.g.mul(0.36)).add(b.g.mul(0.26)).add(b.a.mul(0.2)).toVar(), high = P.y.sub(this.water), cut = this.pour.x.mul(-1.6).add(1.42).add(smoothstep(-3, 4, high.sub(this.pour.y.mul(14))).mul(1.9)), cover = smoothstep(cut, cut.add(0.26), thick).mul(smoothstep(-0.4, 1.2, high))
        const toSun = pow(dot(V.negate(), light.emberTo).clamp(), 8).mul(0.94).add(0.06), side = dot(N, light.emberTo).mul(0.5).add(0.5), white = light.above.mul(0.5).mul(N.y.mul(0.25).add(0.75)).add(light.ember.mul(toSun.mul(1.1).add(side.mul(side).mul(0.35)))), dark = vec3(0.025, 0.03, 0.1).add(light.above.mul(vec3(0.13, 0.16, 0.34)))
        c.assign(mix(c, mix(dark, white, smoothstep(0.62, 1.02, thick)), cover.mul(0.96))) })
      // in the sky its belly sinks into the clouds: there it takes the colour of the picture behind it
      c.assign(mix(c, unsquash(behindIt.sample(screenUV).level(1).rgb), smoothstep(fog.x.add(4), fog.x.sub(7), moved(P).y.add(m1.sub(0.5).mul(11))).mul(fog.y)))
      return light.finish(c, { P })
    })()
    material.fragmentNode = skin(sea.under, this.fog); const plain = new T.NodeMaterial(); plain.positionNode = material.positionNode; plain.fragmentNode = skin(texture(new T.Texture()), uniform(new T.Vector2(-999, 0)))
    const make = q => { const m = new T.Mesh(g, q); m.frustumCulled = false; m.name = 'whale'; return m }
    this.mesh = make(material); this.mesh.layers.enable(MIRROR); this.shade = make(plain); return this
  }
  // The body follows the way of the head: every bone stands where the head was before it.
  // way(d): place on the path, d metres from its beginning. at: how far the head is. roll(d): how far it lies on its side there.
  swim(dt, way, at, { roll = () => 0, tail = 0.35, speed = 1, rate = 2.2, flap = null } = {}) {
    this.time += dt; this.clock.value = this.time; this.phase = (this.phase ?? 0) + dt * rate; const k = this.size, up = new T.Vector3(0, 1, 0), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), M = new T.Matrix4(), a = new T.Vector3(), b = new T.Vector3(), step = LONG * k / (BONES - 1)
    for (let i = 0; i < BONES; i++) {
      const o = this.bones[i], d = at - i * step, u = i / (BONES - 1); way(d + 0.4, a); way(d - 0.4, b); Z.copy(a).sub(b).normalize(); way(d, a); X.crossVectors(up, Z); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Y.crossVectors(Z, X)
      const r = roll(d); if (r) { const c = Math.cos(r), s = Math.sin(r), x = X.clone(); X.multiplyScalar(c).addScaledVector(Y, s); Y.multiplyScalar(c).addScaledVector(x, -s) }
      const wave = Math.sin(this.phase - u * 3.4) * tail * k * u ** 2.2; a.addScaledVector(Y, wave); const tilt = Math.cos(this.phase - u * 3.4) * tail * 0.42 * u ** 1.6; Z.addScaledVector(Y, tilt).normalize(); Y.crossVectors(Z, X)
      if (dt > 0) o.v.copy(a).sub(o.p).divideScalar(dt); o.p.copy(a); o.q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); this.place.array[i].set(a.x, a.y, a.z, k); this.turns.array[i].set(o.q.x, o.q.y, o.q.z, o.q.w)
    }
    this.beat.value = flap ?? Math.sin(this.phase * 0.5) * 0.55
  }
  // how far a place is from the skin, in metres: the body as an ellipsoid that hangs on the bone in its chest, good to about a metre
  gap(P) { const at = this.place.element(10), q = this.turns.element(10), o = spin(vec4(q.xyz.negate(), q.w), P.sub(at.xyz)).div(at.w.max(1)).add(vec3(0, 0.2, 0)), r = vec3(1.66, 1.46, 4.4), k = length(o.div(r)); return k.mul(k.sub(1)).div(length(o.div(r.mul(r))).max(1e-3)).mul(at.w) }
  hide() { for (let i = 0; i < BONES; i++) { this.place.array[i].y = -90; this.bones[i].p.y = -90 } }
  // where a point of the rest shape is now
  out(x, y, z, to = new T.Vector3()) { const s = Math.min(BONES - 1.001, Math.max(0, (HEAD - z) / LONG * (BONES - 1))), i = Math.floor(s), f = s - i, a = this.bones[i], b = this.bones[i + 1]; return to.set(x, y, 0).multiplyScalar(this.size).applyQuaternion(a.q.clone().slerp(b.q, f)).add(a.p.clone().lerp(b.p, f)) }
  turnAt(z) { const s = Math.min(BONES - 1.001, Math.max(0, (HEAD - z) / LONG * (BONES - 1))), i = Math.floor(s); return this.bones[i].q.clone().slerp(this.bones[i + 1].q, s - i) }
}

// Things that are thrown once and then fly by themselves: where each one is now is worked out on the card. A ring of n of them.
class Thrown {
  constructor(light, sea, heaven, most) { Object.assign(this, { light, sea, heaven, most, next: 0, time: 0 }); this.clock = uniform(0); this.shutter = uniform(0.016); this.level = uniform(0) }
  net() { const n = this.most, g = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(2, 2); g.index = quad.index; g.setAttribute('position', quad.attributes.position); this.data = ['begin', 'fling', 'dye'].map(k => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }); g.instanceCount = n; for (let i = 0; i < n; i++) this.data[0].array[i * 4 + 3] = -99; return g }
  // the flight: slowed by the air, pulled down
  flight(age, drag, g0) { const begin = attribute('begin', 'vec4'), fling = attribute('fling', 'vec4'), damp = exp(age.mul(drag).negate()), k = damp.oneMinus().div(drag); return { pos: begin.xyz.add(fling.xyz.mul(k)).add(vec3(0, g0, 0).mul(age.sub(k).div(drag))), vel: fling.xyz.mul(damp).add(vec3(0, g0, 0).mul(k)) } }
  show(g, material, order, name) { Object.assign(material, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const mesh = this.mesh = new T.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.name = name; return mesh }
  put(x, y, z, vx, vy, vz, size, r, g, b, w) { const i = this.next * 4, [A, B, C] = this.data; A.array[i] = x; A.array[i + 1] = y; A.array[i + 2] = z; A.array[i + 3] = this.time; B.array[i] = vx; B.array[i + 1] = vy; B.array[i + 2] = vz; B.array[i + 3] = size; C.array[i] = r; C.array[i + 1] = g; C.array[i + 2] = b; C.array[i + 3] = w; this.next = (this.next + 1) % this.most; this.fresh = true }
  clear() { for (let i = 0; i < this.most; i++) this.data[0].array[i * 4 + 3] = -99; this.fresh = true }
  update(dt, slow = 1) { this.time += dt; this.clock.value = this.time; this.shutter.value = 0.02 * slow; if (this.fresh) { for (const a of this.data) a.needsUpdate = true; this.fresh = false } }
}
const rand = () => Math.random() - 0.5

// ---- white water: clumps of it, torn into lace, then into fine drops, then gone. The moon shines through from behind.
export class Surf extends Thrown {
  constructor(light, sea, heaven) { super(light, sea, heaven, phone ? 260 : 1100) }
  build(renderer) {
    this.splat = this.sea.splat
    const { light, heaven } = this, g = this.net(), material = new T.NodeMaterial(), begin = attribute('begin', 'vec4'), fling = attribute('fling', 'vec4'), dye = attribute('dye', 'vec4'), age = this.clock.sub(begin.w), life = dye.w.max(0.05), { pos, vel } = this.flight(age, float(0.75), float(-9.4)), seed = begin.x.mul(7.7).add(begin.z.mul(3.3)).add(fling.x).fract(), on = step(0, age).mul(step(age, life)), at = varying(positionGeometry.xy), S = varying(seed), A = varying(age.div(life)), D = varying(dye.xyz), Y = varying(pos), Q = varying(vec2(0)), big = varying(fling.w)
    material.vertexNode = Fn(() => {
      const c = cameraViewMatrix.mul(vec4(pos, 1)), v = cameraViewMatrix.mul(vec4(vel, 0)).xy, l = length(v), turn = seed.mul(50), any = vec2(cos(turn), sin(turn)), along = normalize(mix(any, v.div(l.max(1e-3)), smoothstep(0.6, 3, l))), side = vec2(along.y, along.x.negate()), size = fling.w.mul(age.mul(1.25).add(0.55).min(2.2)).mul(on), p = positionGeometry.xy, long = smoothstep(1, 9, l).mul(0.75).add(1); Q.assign(p.mul(vec2(1, long)))
      return cameraProjectionMatrix.mul(c.add(vec4(side.mul(p.x).add(along.mul(p.y.mul(long))).mul(size), size.mul(0.4), 0)))
    })()
    material.fragmentNode = Fn(() => {
      const r2 = dot(at, at), uv = Q.mul(big.mul(0.17).add(0.07)).add(vec2(S.mul(7.13), S.mul(3.71))), K = texture(this.splat, uv), fine = texture(this.splat, uv.mul(2.3).add(0.37)), round = r2.oneMinus().max(0), thick = round.mul(K.a.sub(0.5).mul(3.2).add(0.9)).toVar()
      // full at first, then a web, then single drops
      const a = A.toVar(), solid = smoothstep(0.5, 1.15, thick.mul(1.35).sub(a.mul(1.9))), web = smoothstep(0.62, 0.95, K.g.mul(0.62).add(fine.g.mul(0.3)).add(thick.mul(0.62)).sub(a.mul(0.95))), dots = smoothstep(a.mul(0.5).add(0.24), a.mul(0.5).add(0.4), max(K.r, fine.b.mul(0.85)).mul(round.sqrt().mul(0.9).add(0.2)))
      const cover = max(solid.mul(0.5), max(web.mul(0.62), dots.mul(0.8))).mul(smoothstep(0, 0.3, round)).mul(smoothstep(1, 0.75, a)).mul(smoothstep(0, 0.06, a)).mul(smoothstep(-0.25, 0.2, Y.y.sub(this.level))).mul(smoothstep(1.4, 4.2, length(cameraPosition.sub(Y)).div(big.mul(1.6).add(0.5)))).toVar(); Discard(cover.lessThan(0.012))
      const V = normalize(cameraPosition.sub(Y)), against = pow(dot(V.negate(), light.emberTo).clamp(), 9), young = a.oneMinus(), foot = exp(Y.y.sub(this.level).max(0).mul(-0.62)), lw = light.lampAt.sub(Y), warm = light.lampHue.div(dot(lw, lw).add(0.6)), edge = dots.mul(0.9).add(web.mul(0.5)).add(0.08)
      // the living light is strongest where the water has just left the sea; the moon only lines the edges
      const glow = D.mul(foot.mul(young).mul(1.5).add(dots.mul(young).mul(0.9)).add(web.mul(young).mul(0.35)).add(0.07)).add(vec3(0.1, 0.5, 0.5).mul(foot.mul(foot)).mul(young).mul(solid.mul(0.6).add(web.mul(0.4))))
      const c = light.ember.mul(against.mul(1.3).add(0.13)).mul(edge).add(light.above.mul(at.y.mul(0.2).add(0.42))).add(glow).add(warm.mul(0.4))
      return vec4(squash(c.mul(light.exposure)).mul(cover), cover)
    })()
    return this.show(g, material, 7.5, 'surf')
  }
  clump(p, v, size, dye, life) { this.put(p[0], p[1], p[2], v[0], v[1], v[2], size, dye[0], dye[1], dye[2], life) }
}

// ---- single drops, small as they are, and mist. A puff of mist is a flat card, and the round whale would cut it with a hard line:
// so it gets thinner where it comes near the skin.
export class Spray extends Thrown {
  constructor(light, sea, heaven) { super(light, sea, heaven, phone ? 3000 : 14000) }
  build() {
    const g = this.net(), { light, heaven, sea } = this, begin = attribute('begin', 'vec4'), fling = attribute('fling', 'vec4'), dye = attribute('dye', 'vec4'), shutter = this.shutter, material = new T.NodeMaterial(), age = this.clock.sub(begin.w), soft = step(0, dye.w), drag = mix(float(0.42), float(1.9), soft), life = mix(float(4.2), dye.w.max(0.1), soft), { pos, vel } = this.flight(age, drag, mix(float(-9.81), float(-0.35), soft))
    const far = varying(length(cameraPosition.sub(pos))), on = step(0, age).mul(step(age, life)), px = far.mul(0.00085), grown = mix(float(1), age.mul(1.5).add(0.6).min(2.6), soft), size = fling.w.mul(grown), real = max(size, px.mul(1.15)), thin = varying(size.div(real).mul(size.div(real)).min(1)), F = varying(vec3(0)), axis = i => vec3(cameraViewMatrix[0][i], cameraViewMatrix[1][i], cameraViewMatrix[2][i])
    material.vertexNode = Fn(() => {
      const c = cameraViewMatrix.mul(vec4(pos, 1)), v = cameraViewMatrix.mul(vec4(vel, 0)).xy, l = length(v).max(1e-3), along = mix(v.div(l), vec2(0, 1), soft), side = vec2(along.y, along.x.negate()), long = mix(l.mul(shutter).div(real).mul(0.5).min(4).add(1), float(1), soft), p = positionGeometry.xy, off = side.mul(p.x).add(along.mul(p.y.mul(long))).mul(real).mul(on); F.assign(pos.add(axis('x').mul(off.x)).add(axis('y').mul(off.y)))
      return cameraProjectionMatrix.mul(c.add(vec4(off, 0, 0)))
    })()
    const at = varying(positionGeometry.xy), D = varying(dye), A = varying(age.div(life)), Y = varying(pos), S = varying(begin.x.mul(7.7).add(begin.z.mul(3.3)).fract())
    material.fragmentNode = Fn(() => {
      const r2 = dot(at, at), z = sqrt(r2.oneMinus().max(0)), right = axis('x'), up = axis('y'), V = normalize(cameraPosition.sub(Y)), N = normalize(right.mul(at.x).add(up.mul(at.y)).add(V.mul(z.add(0.02)))), R = reflect(V.negate(), N), f = pow(z.oneMinus(), 3).mul(0.9).add(0.05)
      const H = normalize(light.emberTo.add(V)), glint = pow(dot(N, H).clamp(), 40).mul(3).add(pow(dot(V.negate(), light.emberTo).clamp(), 9).mul(0.8)), mirror = heaven.at(normalize(vec3(R.x, abs(R.y).add(0.02), R.z)), float(0.16)), lw = light.lampAt.sub(Y), warm = light.lampHue.div(dot(lw, lw).add(0.3))
      // a drop is clear: only its rim, its spark and the small life in it are seen
      const life1 = A.oneMinus().mul(0.85).add(0.15), drop = mirror.mul(f.mul(1.4)).add(D.rgb.mul(life1).mul(pow(z.oneMinus(), 2).mul(1.4).add(exp(r2.mul(-7)).mul(1.3)).add(0.12))).add(light.ember.mul(glint)).add(warm.mul(pow(dot(N, normalize(lw)).clamp(), 8).mul(0.7).add(0.08))), cover = smoothstep(1, 0.7, r2).mul(z.oneMinus().mul(0.55).add(0.28))
      const lump = texture(sea.pattern, at.mul(0.11).add(vec2(S, S.mul(3.1)))).b, fog = exp(r2.mul(-3.2)).sub(0.04).max(0).mul(smoothstep(A.mul(0.75), A.mul(0.75).add(0.55), lump.add(0.22))).mul(smoothstep(0, 0.08, A)).mul(A.oneMinus()).mul(0.34).mul(smoothstep(-0.35, 0.5, Y.y.sub(this.level))).mul(smoothstep(0, 5, this.whale.gap(F))), haze = D.rgb.mul(0.4).add(light.ember.mul(pow(dot(V.negate(), light.emberTo).clamp(), 6).mul(0.7).add(0.16))).add(light.above.mul(0.8)).add(warm.mul(0.2))
      const mistK = step(0, D.w), a = mix(cover, fog, mistK), c = squash(mix(drop, haze, mistK).mul(light.exposure)), w = mix(thin, fog, mistK); return vec4(c.mul(mix(smoothstep(1, 0.7, r2).mul(thin), fog, mistK)), a.mul(mix(thin, float(1), mistK)))
    })()
    return this.show(g, material, 7.6, 'spray')
  }
  one(x, y, z, vx, vy, vz, size, dye, mist = -1) { this.put(x, y, z, vx, vy, vz, size, dye[0], dye[1], dye[2], mist) }
  // A thread of water that breaks: its drops leave together, a little apart in speed, never evenly.
  thread(p, v, spread, n, size, dye) { const ex = rand() * spread, ey = rand() * spread, ez = rand() * spread, c = Math.random() * 6.3; for (let i = 0; i < n; i++) { const u = rand() * (0.4 + Math.random() * 0.8), w = Math.sin(u * 7 + c) * spread * 0.12, j = spread * 0.09; this.put(p[0] + u * 0.05, p[1] + rand() * 0.05, p[2] + rand() * 0.05, v[0] + ex * u + w + rand() * j, v[1] + ey * u + rand() * j, v[2] + ez * u - w + rand() * j, size * (0.25 + Math.random() ** 3 * 1.2), dye[0], dye[1], dye[2], -1) } }
  puff(p, v, size, dye, life = 2.4) { this.one(...p, ...v, size, dye, life) }
  // A crown: all around a place. big: metres
  crown(x, y, z, big, up, dye, n = 40, lean = [0, 0]) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = big * (0.7 + Math.random() * 0.35), o = up * (0.35 + Math.random() * 0.75), w = up * (0.16 + Math.random() * 0.3); this.thread([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [Math.cos(a) * w + lean[0], o, Math.sin(a) * w + lean[1]], up * 0.32, 10 + Math.floor(Math.random() * 22), 0.007 + big * 0.007, dye) } }
}

// ---- torn sheets of water: a crown thrown up around a place. Every point of it goes its own way through the air, holes open
// in it, and what is left hangs in tongues. The living light shines in it where it was just now part of the sea.
export class Crown {
  constructor(light, sea, heaven) { Object.assign(this, { light, sea, heaven }); this.most = phone ? 8 : 20; this.next = 0; this.time = 0 }
  build() {
    const U = phone ? 84 : 192, V = phone ? 14 : 36, n = this.most, pos = new Float32Array((U + 1) * (V + 1) * 3), idx = []; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) pos.set([i / U, j / V, 0], (j * (U + 1) + i) * 3); for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx); this.data = ['seat', 'fling', 'dye', 'drift'].map(k => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a }); g.instanceCount = n; for (let i = 0; i < n; i++) this.data[0].array[i * 4 + 3] = -99
    const { light, sea, heaven } = this, t = this.clock = uniform(0), seat = attribute('seat', 'vec4'), fling = attribute('fling', 'vec4'), dye = attribute('dye', 'vec4'), drift = attribute('drift', 'vec4'), age = t.sub(seat.w), life = fling.w, material = new T.NodeMaterial()
    // u around, h from the foot (slow) to the tip (fast)
    const way = (u, h) => {
      const a = u.mul(Math.PI * 2), c = cos(a), s = sin(a), at = vec2(c, s).mul(fling.x.mul(0.045).add(0.07)).add(vec2(dye.w, dye.w.mul(2.7))), wild = smoothstep(0.2, 0.85, texture(sea.pattern, at).level(1.5).b), fine = texture(sea.pattern, at.mul(2.6).add(0.4)).level(2).b
      const tall = wild.mul(0.5).add(fine.mul(0.4)).add(0.3), up = fling.y.mul(tall).mul(h.mul(0.72).add(0.28)), out = fling.z.mul(h.mul(0.75).add(0.25)).mul(fine.mul(0.5).add(0.75)), slow = float(1).sub(exp(age.mul(-0.55))).div(0.55), r = fling.x.mul(wild.mul(0.16).add(0.92)).add(out.mul(slow))
      const y = up.mul(slow).sub(age.mul(age).mul(4.5)).max(-0.5), side = drift.xy.mul(slow).mul(h.mul(0.8).add(0.2))
      return vec3(seat.x.add(c.mul(r)).add(side.x), seat.y.add(y), seat.z.add(s.mul(r)).add(side.y))
    }
    const uv = positionGeometry.xy, on = step(0, age).mul(step(age, life)), N0 = varying(vec3(0, 1, 0)), Pv = varying(vec3(0))
    material.vertexNode = Fn(() => { const p = way(uv.x, uv.y).toVar(), a = way(uv.x.add(1 / U), uv.y).sub(p), b = way(uv.x, uv.y.add(0.5 / V)).sub(p); N0.assign(normalize(cross(a, b).add(vec3(0, 1e-5, 0)))); Pv.assign(p); return mix(vec4(0, 0, 2, 1), cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p, 1))), on) })()
    const W = varying(uv), D = varying(dye), A = varying(age.div(life)), wide = varying(floor(fling.x.mul(3.4)).add(2)), H0 = varying(fling.y)
    Object.assign(material, { transparent: true, side: T.DoubleSide, forceSinglePass: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    material.fragmentNode = Fn(() => {
      const h = W.y, V = normalize(cameraPosition.sub(Pv)), n1 = normalize(N0), at = vec2(W.x.mul(wide), h.mul(H0.mul(0.13).add(0.2)).add(D.w)), c1 = texture(sea.pattern, at.mul(vec2(1, 1))).b, c2 = texture(sea.pattern, at.mul(vec2(2, 1.7)).add(vec2(0, 0.31))), rip = texture(sea.fine, at.mul(vec2(1, 2.2))).xy
      // where it is torn: first at the tips, then everywhere
      const body = c1.mul(0.62).add(c2.b.mul(0.38)), cut = A.mul(0.78).add(pow(h, 1.7).mul(0.42)).add(0.05).sub(smoothstep(0.16, 0, h).mul(0.25)).toVar(), wet = body.sub(cut), cover = smoothstep(0, 0.035, wet), rim = smoothstep(0.13, 0.012, wet).mul(cover), string = smoothstep(0.35, 0.75, c2.r).mul(smoothstep(-0.16, -0.02, wet)).mul(0.8), seen = max(cover, string).toVar()
      Discard(seen.lessThan(0.01))
      const N = normalize(n1.mul(dot(n1, V).sign()).add(cameraViewMatrix.transpose().mul(vec4(rip.mul(2.4), 0, 0)).xyz)), nv = dot(N, V).clamp(0.02, 1), f = pow(nv.oneMinus(), 4).mul(0.85).add(0.05), R = reflect(V.negate(), N), bent = normalize(V.negate().sub(N.mul(0.35)))
      const mirror = heaven.at(normalize(vec3(R.x, abs(R.y).add(0.02), R.z)), float(0.12)), through = heaven.at(normalize(vec3(bent.x, abs(bent.y).add(0.03), bent.z)), float(0.22)), H = normalize(light.emberTo.add(V)), glint = pow(dot(N, H).clamp(), 70).mul(2.6).add(pow(abs(dot(V, light.emberTo)), 6).mul(0.16)), lw = light.lampAt.sub(Pv), warm = light.lampHue.div(dot(lw, lw).add(0.4))
      const lit = A.oneMinus().mul(0.75).add(0.25), glow = D.rgb.mul(rim.mul(0.75).add(string.mul(0.6)).add(smoothstep(0.55, 0, h).mul(0.7)).add(c2.g.mul(1.4)).add(0.1)).mul(lit)
      const white = smoothstep(0.42, 0.8, c2.b.mul(0.55).add(c2.r.mul(0.5)).add(h.oneMinus().mul(0.22))).toVar(), froth = light.ember.mul(dot(n1, light.emberTo).mul(0.3).add(0.62)).add(light.above.mul(1.3)).add(D.rgb.mul(lit).mul(0.95))
      const c = mix(through.mul(0.55).add(mirror.mul(f.mul(1.6))), froth, white.mul(0.8)).add(glow).add(light.ember.mul(glint)).add(light.above.mul(rim.mul(0.7).add(0.08))).add(warm.mul(abs(dot(N, normalize(lw))).mul(0.35).add(rim.mul(0.3)))), thick = smoothstep(0.0, 0.5, wet).mul(0.24).add(f.mul(0.5)).add(rim.mul(0.4)).add(0.2).add(string.mul(0.25)).add(white.mul(0.42)), alpha = seen.mul(thick.min(0.92)).mul(smoothstep(1, 0.86, A)).mul(smoothstep(-0.12, 0.1, Pv.y.sub(this.level)))
      return vec4(squash(c.mul(light.exposure)).mul(alpha), alpha)
    })()
    this.level = uniform(0); const mesh = this.mesh = new T.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.name = 'crowns'; return mesh
  }
  // big: radius of the foot. up, out: speeds of the tips. dye: its light. go: where the whole crown drifts
  throw(x, y, z, big, up, out, dye, life = 0.35 + up * 0.075, go = [0, 0]) { const i = this.next * 4, [a, b, c, d] = this.data; a.array.set([x, y, z, this.time], i); b.array.set([big, up, out, life], i); c.array.set([dye[0], dye[1], dye[2], Math.random()], i); d.array.set([go[0], go[1], 0, 0], i); this.next = (this.next + 1) % this.most; this.fresh = true }
  update(dt) { this.time += dt; this.clock.value = this.time; if (this.fresh) { for (const a of this.data) a.needsUpdate = true; this.fresh = false } }
}

// ---- stars that fell into the sea: they lie close under the skin of the water and turn
export class Fallen {
  constructor(light, sea) { this.light = light; this.sea = sea; this.list = [] }
  build(below, above) {
    this.above = above; const g = new T.IcosahedronGeometry(1, 24), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.x, v.y), k = 0.47 + 0.53 * Math.max(0, Math.cos(a * 5) * 0.5 + 0.5) ** 1.15, flat = Math.hypot(v.x, v.y); p.setXYZ(i, v.x * k, v.y * k, v.z * 0.42 * (1 - flat * 0.45)) } g.computeVertexNormals()
    this.make = hue => { const m = new T.NodeMaterial(), dye = vec3(...hue), N = varying(normalize(transformNormal(normalLocal))); m.fragmentNode = Fn(() => { const V = normalize(cameraPosition.sub(positionWorld)), nv = dot(normalize(N), V).clamp(); return this.light.finish(mix(dye.mul(dye).mul(1.7).add(dye.mul(0.5)), vec3(3.0, 2.8, 2.4), pow(nv, 5).mul(0.5)).mul(this.burn)) })(); const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.scale.setScalar(0.34); below.add(mesh); return mesh }
    this.burn = uniform(1); this.clock = uniform(0)
    // light that comes up out of the water and stands in the mist over it: one sees a star from far away
    const tall = new T.PlaneGeometry(2, 1, 1, 12).translate(0, 0.5, 0); this.shaft = hue => {
      const m = new T.NodeMaterial(), on = uniform(1), foot = uniform(new T.Vector3()), p = positionGeometry, at = varying(p.xy), dye = vec3(...hue), t = this.clock, { sea } = this
      m.vertexNode = Fn(() => { const to = cameraPosition.sub(foot), side = normalize(vec3(to.z, 0, to.x.negate())), far = length(to), wide = far.mul(0.022).add(1.05); return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(foot.add(side.mul(p.x.mul(wide).mul(p.y.mul(0.7).add(0.55)))).add(vec3(0, p.y.mul(3.4), 0)), 1))) })()
      m.fragmentNode = Fn(() => { const x = at.x, y = at.y, veil = texture(sea.pattern, vec2(x.mul(0.13).add(t.mul(0.011)), y.mul(0.05).sub(t.mul(0.016)))).b, veil2 = texture(sea.pattern, vec2(x.mul(0.3).sub(t.mul(0.017)), y.mul(0.03).add(0.4))).b, a = exp(x.mul(x).mul(-5)).sub(0.007).max(0).mul(exp(y.mul(-3.1))).mul(smoothstep(1, 0.55, y)).mul(smoothstep(0, 0.05, y)).mul(veil.mul(veil2).mul(2.6).add(0.12)); return vec4(squash(dye.mul(a).mul(on).mul(0.5)), 0) })()
      Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); const mesh = new T.Mesh(tall, m); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = 'shaft'; above.add(mesh); return { mesh, on, foot }
    }
  }
  add(x, z, hue) { const s = { x, z, hue, mesh: this.make(hue), shaft: this.shaft(hue), on: 1, want: 1, time: Math.random() * 9, deep: 0.55 }; this.list.push(s); return s }
  update(dt) {
    const { sea } = this; this.clock.value += dt
    for (const [i, s] of this.list.entries()) { s.time += dt; s.on += (s.want - s.on) * Math.min(1, dt * 2.5); const w = sea.at(s.x, s.z), bob = Math.sin(s.time * 1.3) * 0.08; s.mesh.position.set(s.x, w.y - s.deep + bob, s.z); s.mesh.rotation.set(-0.42 + Math.sin(s.time * 0.7) * 0.12, this.eye ? Math.atan2(this.eye.x - s.x, this.eye.z - s.z) : 0, Math.sin(s.time * 0.55) * 0.5, 'YXZ'); s.mesh.scale.setScalar(Math.max(0.001, 0.42 * s.on * (1 + Math.sin(s.time * 2.6) * 0.06))); s.mesh.visible = s.shaft.mesh.visible = s.on > 0.02; s.shaft.on.value = s.on * (0.9 + Math.sin(s.time * 2.6) * 0.12); s.shaft.foot.value.set(s.x, w.y - 0.03, s.z); if (i < 6) { const far = this.eye ? Math.hypot(this.eye.x - s.x, this.eye.z - s.z) : 10; sea.glim.array[i].set(w.qx, w.qz, 1.15 + Math.min(1.6, far * 0.03) + Math.sin(s.time * 2.6) * 0.07, s.on * (1.55 + Math.sin(s.time * 2.6) * 0.15)); sea.glimHue.array[i].set(...s.hue, 0) } }
  }
}
