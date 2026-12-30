// SPDX-License-Identifier: Apache-2.0
// Little signs that stand in the world and always look at you: names over the heads, what somebody does, words that fly up when
// something happens. All of them are one mesh; what is written on them lives in one picture, in which each text has a cell and
// the text nobody has seen for the longest time makes room for a new one.
//   labels.put({ key, draw, x, y, z, high, side, up, alpha, front })      in every frame in which the sign should be seen
//   front: it looks as if it hung so many metres nearer: a lamp or a rope just before it does not cut it
//   draw: (g, w, h) => how much of the cell is used (0 to 1); called once for each key
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, float, length, positionGeometry, smoothstep, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { FONT } from './sheets.js'
const CW = 512, CH = 64, COLS = phone ? 2 : 4, ROWS = phone ? 24 : 24, MOST = COLS * ROWS, { max, min, round } = Math
export class Labels {
  constructor(stage) {
    this.stage = stage; this.cells = new Map(); this.free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i); this.now = 0; this.n = 0; this.wait = []
    const w = CW * COLS, h = CH * ROWS, sheet = this.sheet = new T.DataTexture(new Uint8Array(w * h * 4), w, h, T.RGBAFormat, T.UnsignedByteType); Object.assign(sheet, { colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 2 : 4, flipY: false, needsUpdate: true })
    const c = this.pen = document.createElement('canvas'); c.width = CW; c.height = CH; this.g = c.getContext('2d'); const one = this.one = new T.CanvasTexture(c); Object.assign(one, { colorSpace: T.SRGBColorSpace, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, flipY: false })
    // a sign: where (x y z) and how strong; its cell, how much of it is used, how high it is; how far beside and over its place
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); this.data = new Float32Array(MOST * 12); const b = this.buffer = new T.InstancedInterleavedBuffer(this.data, 12, 1); b.setUsage(T.DynamicDrawUsage); for (let i = 0; i < 3; i++) g.setAttribute('s' + i, new T.InterleavedBufferAttribute(b, 4, i * 4)); g.instanceCount = 0; this.shape = g
    const X = this.X = uniform(new T.Vector3(1, 0, 0)), Y = this.Y = uniform(new T.Vector3(0, 1, 0)), p = positionGeometry, a = attribute('s0', 'vec4'), k = attribute('s1', 'vec4'), o = attribute('s2', 'vec4'), P0 = a.xyz.add(X.mul(p.x.mul(k.z).mul(k.w).mul(CW / CH).add(o.x))).add(Y.mul(p.y.mul(k.w).add(o.y))), away = length(a.xyz.sub(cameraPosition)), closer = float(1).sub(away.mul(0.3).min(o.z).div(away.max(0.1))), P = cameraPosition.add(P0.sub(cameraPosition).mul(closer)), real = varying(length(P0.sub(cameraPosition))), at = varying(vec2(k.x.add(p.x.mul(k.z).add(0.5).div(COLS)), k.y.add(p.y.oneMinus().sub(0.5).div(ROWS)))), much = varying(a.w), seen = () => texture(sheet, at).bias(-0.35)
    const mesh = (order, more, f) => { const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, ...more }); m.positionNode = P; m.fragmentNode = f(); const q = new T.Mesh(g, m); q.frustumCulled = false; q.renderOrder = order; q.visible = false; q.name = 'signs'; stage.scene.add(q); return q }
    this.meshes = [mesh(24, { blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }, () => Fn(() => { const c = seen(), a = c.a.mul(much); return vec4(squash(c.rgb.mul(1.5)).mul(a), a) })()),
      // the same once more, only for how far away it is: else the lens would blur a sign as much as what stands behind it. A sign that
      // hangs nearer than what the eye looks at is sharp, too: one wants to read it
      mesh(25, { blendSrc: T.ZeroFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.ZeroFactor }, () => Fn(() => { seen().a.mul(much).lessThan(0.35).discard(); return vec4(vec3(0), real.max(stage.picture.focus).add(1)) })())]
    void smoothstep; void step
  }
  cell(key, draw) {
    let c = this.cells.get(key); if (c) { c.used = this.now; return c }
    if (!this.free.length) { let old = null; for (const q of this.cells.values()) if (q.used < this.now - 1 && (!old || q.used < old.used)) old = q; if (!old) return null; this.cells.delete(old.key); const w = this.wait.indexOf(old); if (w >= 0) this.wait.splice(w, 1); this.free.push(old.i) }
    c = { key, draw, i: this.free.pop(), used: this.now, wide: 1, ready: 0 }; this.cells.set(key, c); this.wait.push(c); return c
  }
  put({ key, draw, x, y, z, high = 0.15, side = 0, up = 0, alpha = 1, front = 1.5 }) {
    if (alpha <= 0.01 || this.n >= MOST) return; const c = this.cell(key, draw); if (!c || !c.ready) return; c.ready = min(1, c.ready + 0.12); const o = this.n++ * 12; this.data.set([x, y, z, alpha * c.ready, (c.i % COLS) / COLS, Math.floor(c.i / COLS) / ROWS, c.wide, high, side, up, front, 0], o)
  }
  // how wide a sign is, in heights
  wide(key) { return (this.cells.get(key)?.wide ?? 0.5) * CW / CH }
  // after all signs of this frame were put
  update(camera) {
    const e = camera.matrixWorld.elements; this.X.value.set(e[0], e[1], e[2]).normalize(); this.Y.value.set(e[4], e[5], e[6]).normalize()
    // a few new texts in each frame: painting is quick, but not free
    const { renderer } = this.stage.picture; for (let k = 0; k < 3 && this.wait.length; k++) { const c = this.wait.shift(), { g } = this; g.clearRect(0, 0, CW, CH); g.save(); c.wide = max(0.05, min(1, c.draw(g, CW, CH) ?? 1)); g.restore(); this.one.needsUpdate = true; renderer.copyTextureToTexture(this.one, this.sheet, null, new T.Vector2((c.i % COLS) * CW, Math.floor(c.i / COLS) * CH)); c.ready = 0.01 }
    // the far ones first, so that a near one lies over them
    const { data, n } = this, c = camera.position; if (n > 1) { const l = Array.from({ length: n }, (_, i) => { const o = i * 12; return [(data[o] - c.x) ** 2 + (data[o + 1] - c.y) ** 2 + (data[o + 2] - c.z) ** 2, data.slice(o, o + 12)] }).sort((a, b) => b[0] - a[0]); l.forEach(([, r], i) => data.set(r, i * 12)) }
    this.shape.instanceCount = n; for (const m of this.meshes) m.visible = n > 0; if (n) { this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * 12); this.buffer.needsUpdate = true } this.n = 0; this.now++
  }
}
// ---- how they are painted. A pill in the middle of the cell; gives back how much of the cell it takes
const STATES = { working: '#63e892', around: '#ffd166', away: '#a9b6ff', offline: '#8f959e' }
const fit = (g, text, size, weight, most) => { g.font = `${weight} ${size}px ${FONT}`; let t = text; if (g.measureText(t).width > most) { while (t.length > 1 && g.measureText(t + '…').width > most) t = t.slice(0, -1); t = t.trimEnd() + '…' } return [t, g.measureText(t).width] }
export const pill = ({ text, dot = null, chip = null, size = 34, weight = 700, ink = '#ffffff', paper = 'rgba(17,20,30,.74)', line = 'rgba(255,255,255,.16)', high = 52 }) => (g, w, h) => {
  g.textBaseline = 'middle'; const pad = high * 0.42, d = dot ? 24 : 0; let c = 0; if (chip) { g.font = `800 22px ${FONT}`; c = g.measureText(chip).width + 30 } const [t, l] = fit(g, text, size, weight, w - 2 * pad - d - c - 8), W = l + 2 * pad + d + c, x0 = (w - W) / 2, y = h / 2; g.beginPath(); g.roundRect(x0 + 1.5, y - high / 2 + 1.5, W - 3, high - 3, high / 2); g.fillStyle = paper; g.fill(); if (line) { g.lineWidth = 2; g.strokeStyle = line; g.stroke() }
  let x = x0 + pad; if (dot) { g.fillStyle = STATES[dot] ?? dot; g.beginPath(); g.arc(x + 6, y + 1, 8, 0, 7); g.fill(); x += d } g.fillStyle = ink; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'left'; g.fillText(t, x, y + 2); x += l; if (chip) { g.fillStyle = '#6fd3ff'; g.beginPath(); g.roundRect(x + 10, y - 15, c - 10, 30, 9); g.fill(); g.fillStyle = '#08202c'; g.font = `800 21px ${FONT}`; g.fillText(chip, x + 20, y + 1.5) } return min(1, (W + 4) / w)
}
// big letters without a pill, for what flies up: +5, thank you
export const shout = ({ text, ink = '#ffe28a', edge = 'rgba(40,16,4,.9)', size = 46, weight = 900, wide = 10 }) => (g, w, h) => { g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `${weight} ${size}px ${FONT}`; const long = g.measureText(text).width /* (more words: smaller letters, and only then a cut) */, [t, l] = fit(g, text, size * min(1, max(0.62, (w - 32) / long)), weight, w - 30); g.lineJoin = 'round'; g.lineWidth = wide; g.strokeStyle = edge; g.strokeText(t, w / 2, h / 2 + 2); g.fillStyle = ink; g.fillText(t, w / 2, h / 2 + 2); return min(1, (l + 24) / w) }
export { round }
