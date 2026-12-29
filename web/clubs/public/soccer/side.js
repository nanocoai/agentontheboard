// SPDX-License-Identifier: Apache-2.0
// What stands round the pitch and shines: boards of light, a line of light under every step, the glass, the windows in the floor, the
// roof of glass over the last rows, and the wall up in the air: nobody sees it until something flies into it.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, cos, dot, exp, float, floor, fract, fwidth, length, max, mix, normalize, positionGeometry, positionWorld, pow, reflect as bounce, sign, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform, uniformArray } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { BLOCKS, EYE, GATE, GLASS, RIB, RING, ROWS, TIP, WINDOW, place, rowH, rowW } from './build.js'
const { PI } = Math, TAU = PI * 2, COLS = 4096, HIGH = 32
export const added = m => Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
// Light that runs through the whole station: it starts at an angle and goes round both ways. Boards, steps and the crowd ask for it.
export class Wave {
  constructor() { this.from = uniform(0); this.far = uniform(9); this.hue = uniform(new T.Vector3(1, 1, 1)); this.strong = uniform(0); this.long = 4; this.fall = 0.7; this.time = uniform(0); this.mood = uniform(new T.Vector3(1, 0.62, 0.3)); this.dim = uniform(1); this.age = 99 }
  // from where, in which colour, so many seconds, and how fast it is gone then
  run(from, hue, long = 4, fall = 0.7) { this.from.value = from / TAU; this.hue.value.set(...hue); this.age = 0; this.long = long; this.fall = fall }
  update(dt) { this.time.value += dt; this.age += dt; const a = this.age; this.far.value = Math.min(1, a * 0.55); this.strong.value = a < (this.long ?? 4) ? 1 : Math.max(0, 1 - (a - this.long) * this.fall) }
  // turn: -0.5 to 0.5. How much of the wave is here, 0 to 1 (its front is brighter)
  at(turn) { const d = abs(fract(turn.sub(this.from).add(0.5)).sub(0.5)), front = this.far.mul(0.56).sub(d); return smoothstep(0, 0.015, front).mul(this.strong).mul(exp(front.max(0).mul(-26)).mul(1.6).add(0.75)) }
}
const mesh = (pos, idx, extra = {}) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); for (const [k, [a, n]] of Object.entries(extra)) g.setAttribute(k, new T.Float32BufferAttribute(a, n)); g.setIndex(idx); return g }
// a band along the ring between two points of a cross-section, with (angle in turns, 0 to 1 across) on it
function band(lines, step = phone ? 0.03 : 0.018) { const pos = [], at = [], nrm = [], idx = []; for (const [a0, a1, w0, h0, w1, h1, k = 0] of lines) { const n = Math.max(1, Math.ceil((a1 - a0) / step)), b = pos.length / 3; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, dw = w1 - w0, dh = h1 - h0, l = Math.hypot(dw, dh), N = [Math.sin(a) * dw / l, -Math.cos(a) * dw / l, dh / l].map(x => x * (w0 > 0 ? -1 : 1)); pos.push(...place(a, h0, w0), ...place(a, h1, w1)); at.push(a / TAU, 0, k, a / TAU, 1, k); nrm.push(...N, ...N) } for (let i = 0; i < n; i++) { const p = b + i * 2; idx.push(...(w0 > 0 ? [p, p + 1, p + 2, p + 1, p + 3, p + 2] : [p, p + 2, p + 1, p + 1, p + 2, p + 3])) } } return mesh(pos, idx, { at: [at, 3], nor: [nrm, 3] }) }

export class Side {
  constructor(stage, wave) { this.stage = stage; this.wave = wave; this.group = new T.Group(); this.group.name = 'side'; this.hits = uniformArray(Array.from({ length: 6 }, () => new T.Vector4(0, 0, 99, 9)), 'vec4'); this.hue = uniformArray(Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)), 'vec4'); this.next = 0; this.ages = Array(6).fill(9); this.hush = uniform(new T.Vector3(0.25, 0, 1)); this.hushed = uniform(new T.Vector3(0.1, 0.05, 0.02)) } // hush: at this turn of the ring the boards say nothing for a while (so much, which side): somebody looks at the things of the shop there
  // ---- the picture on the boards: once round the ring, every point of it one lamp of the board. Eight parts; each says something, or
  // { score: [a, b], names } (null: the two teams without a score; names: when it was not those two). hue: the same word on all of them, light and dark by turns
  draw(parts, hue = '') {
    const { teams } = this.stage, c = this.canvas ??= Object.assign(document.createElement('canvas'), { width: COLS, height: HIGH }), x = c.getContext('2d', { willReadFrequently: true }), w = COLS / parts.length; x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, COLS, HIGH)
    const grade = (i, A, B, from = 0, to = 1) => { const g = x.createLinearGradient((i + from) * w, 0, (i + to) * w, 0); g.addColorStop(0, A); g.addColorStop(1, B); return g }, words = (t, X, wide) => { x.font = '900 italic 28px "Arial Black", "Helvetica Neue", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, X, HIGH / 2 + 2, wide) }, [A, B] = teams.all
    parts.forEach((t, i) => {
      if (t.score !== undefined) { x.fillStyle = grade(i, A.deep, A.hex, 0, 0.5); x.fillRect(i * w, 0, w / 2 - 34, HIGH); x.fillStyle = grade(i, B.hex, B.deep, 0.5, 1); x.fillRect((i + 0.5) * w + 34, 0, w / 2 - 34, HIGH); x.fillStyle = '#ffffff'; for (const k of [0, 1]) words((t.names?.[k] || teams.name(k)).toUpperCase(), (i + 0.23 + 0.54 * k) * w, 190); words(t.score ? `${t.score[0]} : ${t.score[1]}` : 'v', (i + 0.5) * w, 90); return }
      if (hue && i % 2) { x.fillStyle = hue; x.fillRect(i * w, 0, w, HIGH); x.fillStyle = '#05060c' } else { if (!hue) { x.fillStyle = grade(i, ...[[A.deep, A.hex], [B.deep, B.hex], ['#5a1f98', '#b0246f'], ['#0b6a78', B.hex], [A.hex, A.deep]][i % 5]); x.fillRect(i * w, 0, w, HIGH) } x.fillStyle = hue || '#fff3d6' } words(t, (i + 0.5) * w + 8, w - 70)
      x.fillStyle = hue ? i % 2 ? '#05060c' : hue : i % 2 ? B.pale : A.pale; for (let k = 0; k < 3; k++) { x.beginPath(); const X = i * w + 8 + k * 8; x.moveTo(X, 4); x.lineTo(X + 9, HIGH / 2); x.lineTo(X, HIGH - 4); x.lineTo(X + 3, HIGH - 4); x.lineTo(X + 12, HIGH / 2); x.lineTo(X + 3, 4); x.fill() } })
    if (!this.led) { this.led = new T.CanvasTexture(c); Object.assign(this.led, { colorSpace: T.SRGBColorSpace, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping, magFilter: T.NearestFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, flipY: false }) } this.led.needsUpdate = true
    // the same picture as a soft row of light: this is what falls on the grass
    const soft = this.softer ??= Object.assign(document.createElement('canvas'), { width: 256, height: 1 }), y = soft.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, COLS, HIGH, 0, 0, 256, 1); if (!this.spill) { this.spill = new T.CanvasTexture(soft); Object.assign(this.spill, { colorSpace: T.SRGBColorSpace, wrapS: T.RepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, flipY: false }) } this.spill.needsUpdate = true
  }
  // the score and the calls of the club; one word, everywhere; what the club has to say while nobody plays
  score(score = [0, 0]) { const n = this.stage.club?.name?.toUpperCase() || 'THE SOCCER CLUB', S = { score }; this.draw([S, n, 'FLY OVER THE SKY', S, 'NO UP  NO DOWN', n, S, 'RUN  JUMP  SHOOT']) }
  loud(word, hue = '#ffffff', many = 8) { this.draw(Array(many).fill(word), hue) }
  tell(lines) { this.draw(Array.from({ length: 8 }, (_, i) => lines[i % lines.length])) }
  // the light a board gives at an angle: its picture, the softer the further away (metres). side: 1 or -1
  glow(turn, side, far = 1) { const { wave } = this, u = turn.mul(side).negate().add(wave.time.mul(0.0045)); return mix(texture(this.spill, vec2(u, 0.5)).level(float(far).max(0).mul(3.2).add(0.8).log2().clamp(0, 5)).rgb.mul(1.45), wave.hue.mul(1.6), wave.at(turn).min(1)).mul(wave.dim) }
  boards() {
    const { light } = this.stage, { wave } = this, m = new T.NodeMaterial(), at = varying(attribute('at', 'vec3')), g = band([[0, TAU, 11.032, 0.035, 11.032, 0.765, 1], [0, TAU, -11.032, 0.035, -11.032, 0.765, -1]])
    m.fragmentNode = Fn(() => {
      const side = at.z, u = at.x.mul(side).negate().add(wave.time.mul(0.0045)), v = at.y.oneMinus(), p = vec2(u.mul(COLS), v.mul(HIGH - 2).add(1)), fine = fwidth(p).length(), dot2 = length(fract(p).sub(0.5)), lamp = mix(smoothstep(0.5, 0.3, dot2).mul(1.9), float(1), smoothstep(0.25, 0.8, fine)), cell = floor(p), pic = texture(this.led, vec2(cell.x.add(0.5).div(COLS), cell.y.add(0.5).div(HIGH))).grad(vec2(fwidth(p.x).div(COLS), 0), vec2(0, fwidth(p.y).div(HIGH))).rgb
      const w = wave.at(at.x), run = fract(at.x.mul(26).mul(sign(fract(at.x.sub(wave.from).add(0.5)).sub(0.5))).sub(wave.time.mul(2.2)).add(abs(at.y.sub(0.5)).mul(0.9))), bars = step(0.45, run), c = mix(pic.mul(1.5).add(0.012), wave.hue.mul(bars.mul(2.2).add(0.015)), w.min(1)).toVar(), still = smoothstep(0.045, 0.032, abs(at.x.sub(this.hush.x))).mul(this.hush.y).mul(step(0.5, side.mul(this.hush.z))); c.assign(mix(c, this.hushed.mul(at.y.mul(0.9).add(0.35)), still)); c.mulAssign(lamp.mul(wave.dim))
      const P = positionWorld, N = vec3(0, 0, side.negate()), V = normalize(cameraPosition.sub(P)), gloss = light.seen(P, bounce(V.negate(), N), float(0.35)).mul(pow(dot(N, V).clamp().oneMinus(), 5).mul(0.5).add(0.03)); return light.finish(c.add(gloss))
    })(); const b = new T.Mesh(g, m); b.name = 'boards'; b.frustumCulled = false; this.group.add(b)
  }
  steps() {
    const { light } = this.stage, { wave } = this, list = []; for (const s of [1, -1]) for (const [a0, a1] of BLOCKS) for (let i = 0; i < ROWS; i++) list.push([a0 + 0.002, a1 - 0.002, s * (rowW(i) - 0.006), rowH(i) - 0.062, s * (rowW(i) - 0.006), rowH(i) - 0.026, i])
    for (const s of [1, -1]) list.push([0, TAU, s * (TIP[0] - 0.062), TIP[1] + 0.012, s * (TIP[0] - 0.044), TIP[1] - 0.026, ROWS + 4])
    const m = new T.NodeMaterial(), at = varying(attribute('at', 'vec3')); m.side = T.DoubleSide
    m.fragmentNode = Fn(() => { const w = wave.at(at.x.sub(at.z.mul(0.0016))), c = mix(wave.mood.mul(1.7), wave.hue.mul(3.2), w.min(1)).mul(wave.dim); return light.finish(c) })(); const b = new T.Mesh(band(list), m); b.name = 'steps'; b.frustumCulled = false; this.group.add(b)
  }
  // ---- glass: what it mirrors, a faint veil of breath and fingers, edges that catch the light
  glass(tint = [0.72, 0.88, 0.86]) {
    const { light } = this.stage, m = new T.NodeMaterial(), at = varying(attribute('at', 'vec3')), N0 = varying(attribute('nor', 'vec3')); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const P = positionWorld, V = normalize(cameraPosition.sub(P)), N1 = normalize(N0), N = N1.mul(sign(dot(N1, V))), nv = dot(N, V).clamp(), f = nv.oneMinus().pow(5).mul(0.9).add(0.045), R = bounce(V.negate(), N), shine = light.seen(P, R, float(0.06)).mul(f), H = normalize(light.to.add(V)), spot = pow(dot(N, H).clamp(), 900).mul(6).add(pow(dot(N, H).clamp(), 40).mul(0.05)).mul(light.sun).mul(float(light.stillShade)); const lip = smoothstep(0.978, 0.992, at.y).mul(step(0.5, at.z)).mul(step(at.z, 1.5)), c = shine.add(spot).add(this.patch(P).mul(0.35)).add(vec3(...tint).mul(lip).mul(0.5)); return vec4(squash(c.mul(light.exposure)).add(vec3(...tint).mul(0.003)), f.mul(0.75).add(0.02).add(lip.mul(0.35))) })()
    return m
  }
  panes() {
    const pane = this.glass(), list = []; for (const s of [1, -1]) list.push([0, TAU, s * 11.12, GLASS[0], s * 11.12, GLASS[1], 1]); const wall = new T.Mesh(band(list, 0.03), pane); wall.name = 'glass'; wall.renderOrder = 6; wall.frustumCulled = false; this.group.add(wall)
    // the windows in the floor
    const floor = []; for (const s of [1, -1]) for (let g = 0; g < 4; g++) { const c = g * PI / 2, h = g % 2 ? GATE : WINDOW; floor.push([c - h, c + h, s * 11.24, -0.02, s * 18.98, -0.02]) } const f = new T.Mesh(band(floor, 0.03), pane); f.name = 'windows'; f.renderOrder = 4; f.frustumCulled = false; this.group.add(f)
    const pos = [], nrm = [], at = [], idx = [], n = phone ? 28 : 56, m = 7; for (const c of [PI / 2, PI * 1.5]) { const b = pos.length / 3; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const q = j / n * TAU, r = i / m * (EYE - 0.05), a = c + Math.sin(q) * r / RING; pos.push(...place(a, -0.035, Math.cos(q) * r)); nrm.push(-Math.sin(a), Math.cos(a), 0); at.push(a / TAU, i / m, 0) } for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const p = b + i * (n + 1) + j, q = p + n + 1; idx.push(p, q, p + 1, p + 1, q, q + 1) } } const e = new T.Mesh(mesh(pos, idx, { at: [at, 3], nor: [nrm, 3] }), pane); e.name = 'eyes'; e.renderOrder = 4; e.frustumCulled = false; this.group.add(e)
  }
  // ---- the roof: panes of glass between the ribs, all the way round
  roof() { const list = [], q = phone ? 5 : 3; for (const s of [1, -1]) for (let i = 0; i + q < RIB.length; i += q) { const [w0, h0] = RIB[i], [w1, h1] = RIB[Math.min(RIB.length - 1, i + q)]; list.push([0, TAU, s * (w0 - 0.02), h0, s * (w1 - 0.02), h1]) } const r = new T.Mesh(band(list, 0.035), this.glass([0.7, 0.85, 1])); r.name = 'roof'; r.renderOrder = 3; r.frustumCulled = false; this.group.add(r) }
  // light of the last hits, at a point of the wall
  patch(P) { const c = vec3(0).toVar(); for (let i = 0; i < 6; i++) { const h = this.hits.element(i), q = this.hue.element(i), d = length(P.sub(h.xyz)), a = h.w; c.addAssign(q.rgb.mul(exp(d.mul(d).negate().div(a.mul(9).add(0.35)))).mul(exp(a.mul(-3.4))).mul(q.w)) } return c }
  // the wall up in the air, a net of light: nobody sees it until something flies into it
  net() {
    const { light } = this.stage, m = added(new T.NodeMaterial()), g = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(2, 2); g.setAttribute('position', quad.attributes.position); g.setIndex(quad.index); g.setAttribute('which', new T.InstancedBufferAttribute(new Float32Array([0, 1, 2, 3, 4, 5]), 1)); g.instanceCount = 6; m.side = T.DoubleSide
    const i = attribute('which', 'float').add(0.5).toInt(), h = this.hits.element(i), q = this.hue.element(i), wide = 2.6, p = positionGeometry.xy.mul(wide), at = varying(p), age = varying(h.w), hue = varying(q); m.positionNode = vec3(h.x.add(p.x), h.y.add(p.y), h.z.sub(sign(h.z).mul(exp(age.mul(-5)).mul(cos(age.mul(26))).mul(exp(dot(p, p).mul(-0.7))).mul(-0.32))))
    m.fragmentNode = Fn(() => { const P = positionWorld, r = length(P.xy), a = P.x.atan(P.y).mul(26), k = vec2(a, r.mul(3.2)), f = abs(fract(k).sub(0.5)), w = fwidth(k).max(1e-4), line = max(smoothstep(w.x.mul(1.2).add(0.03), float(0), f.x), smoothstep(w.y.mul(1.2).add(0.03), float(0), f.y)), d = dot(at, at), near = exp(d.negate().div(age.mul(7).add(0.25))).mul(smoothstep(6.7, 4, d)), c = hue.rgb.mul(line.mul(1.6).add(0.05)).mul(near).mul(exp(age.mul(-3.1))).mul(hue.w).mul(step(age, 4)); return vec4(squash(c.mul(light.exposure)), 0) })()
    const n = new T.Mesh(g, m); n.name = 'net of light'; n.frustumCulled = false; n.renderOrder = 7; this.group.add(n)
  }
  // something hit the wall at p: strong 0 to 1
  hit(p, strong = 1, hue = [0.55, 0.85, 1]) { const i = this.next++ % 6; this.ages[i] = 0; this.hits.array[i].set(p.x, p.y, Math.sign(p.z) * 11.08, 0); this.hue.array[i].set(...hue, 0.4 + strong * 1.6) }
  build() { this.score(); this.boards(); this.steps(); this.panes(); this.roof(); this.net(); return this.group }
  update(dt) { for (let i = 0; i < 6; i++) { this.ages[i] += dt; this.hits.array[i].w = this.ages[i] } }
}
