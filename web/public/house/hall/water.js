// SPDX-License-Identifier: Apache-2.0
// Water in a basin with a glass front. Nothing is traced or copied: the tiles under it are drawn where the bent ray would meet them, so
// their lines swim; the net of light on them, the skin of the water and the panes are laid over the picture (kit.js: over).
//   const w = new Water(light, { x0, x1, z0, z1, y, floor })     w.tiles, w.skin, w.panes: meshes in the measure of the floor; w.step(dt)
//   w.at(x, z)            how high the water is there just now     w.touch(i, x, z, much)   rings around whoever moves in it (i below 8)
import * as T from 'three/webgpu'
import { Fn, Loop, abs, attribute, cameraPosition, cos, dot, exp, float, floor, fract, fwidth, length, max, min, mix, normalize, positionWorld, pow, select, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { phone } from '../../engine/load.js'
import { squash } from '../../engine/light.js'
import { uniform, uniformArray } from '../../engine/uniform.js'
import { mesh, over } from './kit.js'
const { PI, hypot } = Math, TAU = PI * 2, TOUCH = 8, INK = [0.012, 0.13, 0.17], WATER = [0.03, 0.5, 0.56], cos_ = Math.cos, sin_ = Math.sin, clip = x => Math.max(-1, Math.min(1, x))
/** One small picture that fits to itself on all sides: rg the slope of the water, b its height, a the net of light that it throws on the ground. */
let picture = null
function ripples(n = 256) {
  if (picture) return picture; const d = new Uint8Array(n * n * 4), h = new Float32Array(n * n), waves = []; let s = 9; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < 26; i++) { const a = rnd() * TAU, f = 1.5 + 9 * rnd() ** 1.6; waves.push([Math.round(cos_(a) * f), Math.round(sin_(a) * f), rnd() * TAU, 1 / (1 + f * 0.75)]) }
  // each wave is one row times one column: sin(a + b) from four short lists
  for (const [kx, ky, p, a] of waves) { if (!kx && !ky) continue; const sx = [], cx = []; for (let i = 0; i < n; i++) { sx.push(sin_(i / n * TAU * kx + p)); cx.push(cos_(i / n * TAU * kx + p)) } for (let j = 0; j < n; j++) { const q = j / n * TAU * ky, S = sin_(q) * a, C = cos_(q) * a; for (let i = 0; i < n; i++) h[j * n + i] += sx[i] * C + cx[i] * S } }
  const at = (i, j) => h[((j + n) % n) * n + (i + n) % n]
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = (j * n + i) * 4; d[o] = 127.5 + clip((at(i + 1, j) - at(i - 1, j)) * 5.2) * 127; d[o + 1] = 127.5 + clip((at(i, j + 1) - at(i, j - 1)) * 5.2) * 127; d[o + 2] = 127.5 + clip(h[o / 4] * 0.35) * 127
    // the net: light bent five times (a pattern many swimming pools on a screen are made of)
    const X = i / n * TAU - 250, Y = j / n * TAU - 250; let x = X, y = Y, c = 1; for (let k = 0; k < 5; k++) { const t = 23 * (1 - 3.5 / (k + 1)), a = X + cos_(t - x) + sin_(t + y), b = Y + sin_(t - y) + cos_(t + x); x = a; y = b; c += 1 / hypot(X / (sin_(x + t) / 0.005), Y / (cos_(y + t) / 0.005)) } c = 1.17 - (c / 5) ** 1.4; d[o + 3] = 255 * Math.min(1, Math.abs(c) ** 8)
  }
  const t = picture = new T.DataTexture(d, n, n, T.RGBAFormat); Object.assign(t, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: phone ? 4 : 12, needsUpdate: true }); return t
}
const quads = list => { const pos = [], nrm = [], kind = [], idx = []; for (const [P, N, k] of list) { const n = pos.length / 3; for (const p of P) { pos.push(...p); nrm.push(...N); kind.push(k) } idx.push(n, n + 1, n + 2, n, n + 2, n + 3) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('kind', new T.Float32BufferAttribute(kind, 1)); g.setIndex(idx); return g }
export class Water {
  constructor(light, { x0, x1, z0, z1, y, floor: y0 = 0.03, wall = null }) {
    Object.assign(this, { light, x0, x1, z0, z1, y, t: 0 }); const now = this.now = uniform(0), base = this.base = uniform(0) /* how high the floor of the house lies just now */, day = this.day = uniform(1), touches = this.touches = uniformArray(Array.from({ length: TOUCH }, () => new T.Vector4(0, 0, 0, 0)), 'vec4'), map = ripples(), tex = p => texture(map, p)
    const lo = vec3(x0, y0, z0), hi = vec3(x1, y, z1), place = positionWorld.sub(vec3(0, base, 0)), eye = cameraPosition.sub(vec3(0, base, 0)), clock = now
    // the slope of the water at a place
    const slope = p => { const a = tex(p.mul(0.19).add(vec2(clock.mul(0.017), clock.mul(0.011)))).rg.sub(0.5), b = tex(p.yx.mul(0.31).add(vec2(clock.mul(-0.019), clock.mul(0.023)))).gr.sub(0.5); return a.mul(0.62).add(b.mul(0.5)) }
    const rings = p => Fn(() => { const s = vec2(0).toVar(); Loop(TOUCH, ({ i }) => { const q = touches.element(i), d = p.sub(q.xy), r = length(d).max(0.05); s.addAssign(d.div(r).mul(sin(r.mul(13).sub(clock.mul(5.2))).mul(exp(r.mul(-1.15))).mul(q.z).mul(0.34))) }); return s })()
    // the net of light: two of them over each other, and only where both are bright
    const net = (p, k = 1) => { const a = tex(p.mul(0.27 * k).add(vec2(clock.mul(0.016), clock.mul(0.012)))).a, b = tex(p.mul(0.33 * k).add(vec2(clock.mul(-0.013), clock.mul(0.017)).add(0.37))).a; return pow(min(a, b).mul(1.9), 1.5) }
    const lines = (q, size, wide) => { const c = q.div(size), w = fwidth(c).max(1e-4), f = abs(fract(c.sub(0.5)).sub(0.5)), l = f.mul(-1).add(wide / 2).div(w).add(0.5).clamp(), fade = smoothstep(0.12, 0.42, max(w.x, w.y)).oneMinus(); return max(l.x, l.y).mul(fade).add(float(wide * 1.7).mul(fade.oneMinus())) }, tone = (q, size) => { const c = floor(q.div(size)), f = smoothstep(0.1, 0.35, max(fwidth(q.x), fwidth(q.y)).div(size)).oneMinus(); return fract(sin(dot(c, vec2(12.99, 78.23))).mul(43758.55)).sub(0.5).mul(f) }

    // ---- what is under the water: tiles, the lines to swim along, the net of light. kind 0: the ground, 1: the back, 2: the left side, 3: the wall of the room
    this.tiles = mesh(quads([[[[x0, y0 + 0.004, z1], [x1, y0 + 0.004, z1], [x1, y0 + 0.004, z0], [x0, y0 + 0.004, z0]], [0, 1, 0], 0], [[[x0, y0, z0 + 0.004], [x1, y0, z0 + 0.004], [x1, y + 0.02, z0 + 0.004], [x0, y + 0.02, z0 + 0.004]], [0, 0, 1], 1], [[[x0 + 0.004, y0, z1], [x0 + 0.004, y0, z0], [x0 + 0.004, y + 0.02, z0], [x0 + 0.004, y + 0.02, z1]], [1, 0, 0], 2], ...(wall ? [[[[wall.x0, wall.y0, wall.z], [wall.x1, wall.y0, wall.z], [wall.x1, wall.y1, wall.z], [wall.x0, wall.y1, wall.z]], [0, 0, 1], 3]] : [])]), over({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 1)
    this.tiles.material.fragmentNode = Fn(() => {
      const kind = varying(attribute('kind', 'float')), N = varying(attribute('normal', 'vec3')), P = place.toVar(), dry = step(2.5, kind), V = P.sub(eye), s = float(y).sub(eye.y).div(P.y.sub(eye.y)), S = mix(eye, P, s).xz.toVar(), through = step(x0, S.x).mul(step(S.x, x1)).mul(step(z0, S.y)).mul(step(S.y, z1 - 0.02)).mul(step(y, eye.y)).mul(dry.oneMinus())
      const deep = float(y).sub(P.y).max(0), bend = slope(S).add(rings(S).mul(0.8)).mul(deep.mul(0.62)).mul(through).toVar(), ground = step(kind, 0.5), back = step(0.5, kind).mul(step(kind, 1.5)).add(dry), q = mix(mix(vec2(P.z.add(bend.y), P.y.add(bend.x)), vec2(P.x.add(bend.x), P.y.add(bend.y)), back), P.xz.add(bend), ground).toVar()
      const L = light.air(positionWorld.add(N.mul(0.35)), N).toVar(), size = mix(float(0.25), float(0.151), dry), joint = lines(q, size, 0.055).mul(mix(float(0.5), float(0.34), dry)), t = tone(q, size)
      // dark lines on the ground to swim along, with a cross at both ends
      const px = fwidth(q.y).max(0.002), band = (v, c, w) => abs(v.sub(c)).mul(-1).add(w).div(px).add(0.5).clamp(), run = band(q.x, (x0 + x1) / 2, (x1 - x0) / 2 - 1.3), lane = [0.25, 0.75].map(k => z0 + (z1 - z0) * k).map(z => max(band(q.y, z, 0.13).mul(run), max(band(q.x, x0 + 1.3, 0.13), band(q.x, x1 - 1.3, 0.13)).mul(band(q.y, z, 0.5)))).reduce((a, b) => max(a, b)).mul(ground).mul(0.62)
      const dark = max(lane, t.negate().max(0).mul(mix(float(0.22), float(0.5), dry))), light_ = max(joint, t.max(0).mul(mix(float(0.16), float(0.12), dry))).mul(lane.oneMinus()), a = dark.add(light_).clamp()
      const over_ = squash(vec3(...INK).mul(L).mul(light.exposure)).mul(dark).add(squash(mix(vec3(0.86, 0.97, 0.95), vec3(0.6, 0.86, 0.84), dry).mul(L).mul(light.exposure)).mul(light_))
      // the light that the water throws: strong on the ground, softer on the wall behind it, there only low
      const n = mix(net(q.add(bend.mul(1.5))), net(vec2(P.x.mul(0.8), P.y.mul(0.8).add(P.x.mul(0.13))), 0.8), dry), much = mix(mix(float(0.55), float(0.95), ground), smoothstep(y + 1.9, y + 0.1, P.y).mul(0.16), dry), glow = mix(vec3(0.22, 0.95, 1).mul(0.5), vec3(1, 0.98, 0.86), day).mul(L.add(0.06))
      return vec4(over_.add(squash(glow.mul(n).mul(much).mul(light.exposure))), a)
    })()

    // ---- its skin: what is mirrored in it, the sun's sparks, and how much the water below takes away
    this.skin = mesh(quads([[[[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], 0]]), over(), 3)
    this.skin.material.fragmentNode = Fn(() => {
      const P = place, V = normalize(eye.sub(P)), s = slope(P.xz).add(rings(P.xz)).toVar(), N = normalize(vec3(s.x.mul(-0.42), 1, s.y.mul(-0.42))), nv = dot(N, V).clamp(0.02, 1), F = pow(nv.oneMinus(), 5).mul(0.97).add(0.03), R0 = V.negate().add(N.mul(nv.mul(2))), R = vec3(R0.x, abs(R0.y), R0.z)
      const D = normalize(vec3(V.x.mul(-0.752), V.y.mul(-1).min(-0.35), V.z.mul(-0.752))), to = select(D.greaterThan(vec3(0)), hi.sub(P), lo.sub(P)).div(select(abs(D).lessThan(vec3(1e-3)), vec3(1e-3), D)), way = min(to.x, min(to.y, to.z)).max(0), L = light.air(positionWorld.add(vec3(0, 0.5, 0)), vec3(0, 1, 0)), a = exp(way.mul(-0.62)).oneMinus().mul(0.78)
      const H = normalize(V.add(light.to)), spark = pow(dot(N, H).max(0), 900).mul(5).add(pow(dot(N, H).max(0), 90).mul(0.22)), sun = phone ? float(0.35) : float(light.stillShade), glint = vec3(...WATER).mul(L).mul(tex(P.xz.mul(0.19).add(vec2(clock.mul(0.017), clock.mul(0.011)))).b.sub(0.5).mul(0.5))
      const body = vec3(...WATER).mul(L.add(vec3(0.02, 0.1, 0.12).mul(light.lamps))).add(glint)
      return vec4(squash(body.mul(light.exposure)).mul(a).add(squash(light.seen(positionWorld, R, float(0.06)).mul(F).add(light.sun.mul(spark).mul(sun)).mul(light.exposure))), a.add(F.mul(0.6)).clamp())
    })()

    // ---- the panes in front and at the right. Below the line of the water one looks into it, above it there is only a breath of glass
    const top = this.top = 1.35; this.panes = mesh(quads([[[[x0, y0 + 0.03, z1], [x1, y0 + 0.03, z1], [x1, top, z1], [x0, top, z1]], [0, 0, 1], 0], [[[x1, y0 + 0.03, z1], [x1, y0 + 0.03, z0], [x1, top, z0], [x1, top, z1]], [1, 0, 0], 1]]), over(), 4)
    this.panes.material.fragmentNode = Fn(() => {
      const P = place, N = varying(attribute('normal', 'vec3')), V = normalize(eye.sub(P)), nv = dot(N, V).clamp(0.02, 1), F = pow(nv.oneMinus(), 5).mul(0.96).add(0.04), along = mix(P.x, P.z, N.x), wave = tex(vec2(along.mul(0.21).add(clock.mul(0.03)), clock.mul(0.021))).b.sub(0.5).mul(0.05), line = P.y.sub(y).sub(wave), px = fwidth(P.y).max(0.002), under = line.negate().div(px).add(0.5).clamp()
      const D = normalize(V.negate().add(N.mul(nv.mul(0.42)))), to = select(D.greaterThan(vec3(0)), hi.sub(P), lo.sub(P)).div(select(abs(D).lessThan(vec3(1e-3)), vec3(1e-3), D)), way = min(to.x, min(select(D.y.greaterThan(0), float(20), to.y), to.z)).clamp(0, 9), L = light.air(positionWorld.add(N.mul(-0.6)).add(vec3(0, 0.3, 0)), vec3(0, 1, 0)), a = exp(way.mul(-0.36)).oneMinus().mul(0.8).mul(under)
      // light falls through it in slow curtains, more of it near the skin
      const q = along.sub(P.y.mul(0.5)), fall = tex(vec2(q.mul(0.31).add(clock.mul(0.011)), clock.mul(0.017))).b.mul(tex(vec2(q.mul(0.57).sub(clock.mul(0.014)), clock.mul(0.013).add(0.4))).b).sub(0.2).max(0).mul(2.2), high = smoothstep(y0, y, P.y), body = vec3(...WATER).mul(L.add(vec3(0.02, 0.12, 0.14).mul(light.lamps))).mul(high.mul(0.35).add(0.8)).add(vec3(0.3, 0.9, 0.9).mul(L).mul(fall).mul(high).mul(0.3))
      const skin = smoothstep(0, 0.03, abs(line.add(0.012))).oneMinus().mul(0.55), edge = vec3(0.75, 1, 0.98).mul(L).mul(skin)
      return vec4(squash(body.mul(light.exposure)).mul(a).add(squash(edge.add(light.seen(positionWorld, V.negate().add(N.mul(nv.mul(2))), float(0.05)).mul(F).mul(0.8)).mul(light.exposure))), a.add(F.mul(0.15)).clamp())
    })()
  }
  step(dt) { this.now.value = (this.t += dt) }
  at(x, z) { const t = this.t; return this.y + 0.012 * sin_(x * 1.3 + t * 1.1) + 0.012 * sin_(z * 1.7 - t * 0.9 + x * 0.4) }
  touch(i, x, z, much) { this.touches.array[i].set(x, z, much, 0) }
}
export { TOUCH }
