// SPDX-License-Identifier: Apache-2.0
// What the halls share in the page: things made by the workshop (engine/craft.js) that move, words on boards and walls, and clear things (water, panes,
// beams of light) that are laid over the picture. A hall is a class of hall/<id>.js: new Hall(s, q, group), s: what main.js has, q: the floor of the plan,
// group: where it draws, its ground at height 0; update(dt, camera) in every picture in which one can see it.
import * as T from 'three/webgpu'
import { attribute, float, mix, positionWorld, step, texture, vec3, vec4 } from 'three/tsl'
import { craft } from '../../engine/craft.js'
import { squash } from '../../engine/light.js'
const { ceil, max, min, round } = Math, SANS = '"Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", Roboto, system-ui, sans-serif'
/** Laid over what is there: the colour as it comes (how much it hides, `a`, is already in it), and the distance in the picture stays. */
export const over = (o = {}) => Object.assign(new T.MeshBasicNodeMaterial(), { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, ...o })
/** colour (light as it is), how much it hides, and more light that it gives by itself */
export const laid = (light, c, a, glow = vec3(0)) => vec4(squash(c.mul(light.exposure)).mul(a).add(squash(glow.mul(light.exposure))), a)
/** From the workshop to a shape for the card: make(k) works on an empty bench. */
export function shape(make, o) {
  const k = craft(o); make(k); const { S } = k, n = S.pos.length / 3, g = new T.BufferGeometry(), col = new Uint8Array(n * 4), surf = new Uint8Array(n * 4)
  for (let i = 0; i < n * 4; i++) { col[i] = round(min(1, max(0, i % 4 === 3 ? S.col[i] : S.col[i] ** 0.5)) * 255); surf[i] = round(min(1, max(0, S.surf[i])) * 255) }
  g.setAttribute('position', new T.BufferAttribute(Float32Array.from(S.pos), 3)); g.setAttribute('normal', new T.BufferAttribute(Float32Array.from(S.nrm), 3)); g.setAttribute('tint', new T.BufferAttribute(col, 4, true)); g.setAttribute('surf', new T.BufferAttribute(surf, 4, true)); g.setIndex(new T.BufferAttribute(n > 65535 ? Uint32Array.from(S.idx) : Uint16Array.from(S.idx), 1)); return g
}
/** What the workshop's things are painted with when they move: lit by the light in the air, with the sun's shadow. own: so much light of their own */
export const painted = (light, own = 0) => light.mover(new T.MeshBasicNodeMaterial(), ({ N }) => { const t = attribute('tint', 'vec4'), s = attribute('surf', 'vec4'), c = t.rgb.mul(t.rgb), glow = step(0.97, s.x); return { normal: N, albedo: c.mul(glow.oneMinus()), rough: t.a, metal: s.y, coat: s.z, glow: c.mul(t.a.mul(12).mul(glow).add(glow.oneMinus().mul(own))).mul(light.lamps) } })
export const mesh = (g, m, order = 0) => Object.assign(new T.Mesh(g, m), { renderOrder: order })
/**
 * Words and drawings on boards and walls: one picture for all of them, drawn with the letters of the page, and a hair before what they stand on.
 * list: [{ at: [x, y, z], turn, lean, w, h, draw(c, W, H), glow }]   at: the middle. draw: on a canvas of W x H points. glow: it shines by itself (so much). lit: so many times the light of the air, close to the ground or in a corner
 */
export function signs(light, list, { wide = 1024, dense = 220 } = {}) {
  const cells = list.map(s => { const k = s.dense ?? dense; return { s, W: min(wide - 4, ceil(s.w * k)), H: ceil(s.h * min(k, (wide - 4) / s.w)) } }).sort((a, b) => b.H - a.H); let x = 2, y = 2, row = 0
  for (const c of cells) { if (x + c.W + 2 > wide) { x = 2; y += row + 4; row = 0 } c.x = x; c.y = y; x += c.W + 4; row = max(row, c.H) } const high = 2 ** ceil(Math.log2(y + row + 2)), e = document.createElement('canvas'), c = e.getContext('2d'); e.width = wide; e.height = high
  const pos = [], uv = [], nrm = [], shine = [], lit = [], idx = [], M = new T.Matrix4(), v = new T.Vector3(), turn = new T.Euler(0, 0, 0, 'YXZ')
  for (const { s, W, H, x, y } of cells) {
    c.save(); c.beginPath(); c.rect(x - 1, y - 1, W + 2, H + 2); c.clip(); c.translate(x, y); s.draw(c, W, H); c.restore(); M.makeRotationFromEuler(turn.set(s.lean ?? 0, s.turn ?? 0, 0)); const from = pos.length / 3
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { v.set((a - 0.5) * s.w, (b - 0.5) * s.h, 0).applyMatrix4(M); pos.push(v.x + s.at[0], v.y + s.at[1], v.z + s.at[2]); uv.push((x + a * W) / wide, 1 - (y + (1 - b) * H) / high); v.set(0, 0, 1).applyMatrix4(M); nrm.push(v.x, v.y, v.z); shine.push(s.glow ?? 0); lit.push(s.lit ?? 1) } idx.push(from, from + 1, from + 2, from, from + 2, from + 3)
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('shine', new T.Float32BufferAttribute(shine, 1)); g.setAttribute('lit', new T.Float32BufferAttribute(lit, 1)); g.setIndex(idx)
  const map = new T.CanvasTexture(e); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; const m = over({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), t = texture(map), k = attribute('shine', 'float'), N = attribute('normal', 'vec3')
  m.fragmentNode = laid(light, t.rgb.mul(light.air(positionWorld.add(N.mul(0.55)), N) /* (not from the points of the air that are inside of what it stands on) */.mul(attribute('lit', 'float'))), t.a.mul(step(k, 0.001)), t.rgb.mul(t.a).mul(k).mul(light.lamps)); const all = mesh(g, m, 1); all.userData.canvas = { e, c, map, cells: new Map(cells.map(q => [q.s, q])) }; return all
}
/** A plate of w x h that shines by itself and shows what one draws: show(draw), draw(c, W, H) on a canvas of W x H points. Only when it changes. */
export function screen(light, w, h, { W = 320, H = 240, glow = 2.2, order = 1, side = null } = {}) {
  const e = document.createElement('canvas'), c = e.getContext('2d'), map = new T.CanvasTexture(e), m = over({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), t = texture(map); e.width = W; e.height = H; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; m.fragmentNode = side ? laid(light, t.rgb.mul(light.air(positionWorld.add(vec3(...side).mul(0.55)), vec3(...side))), t.a) /* (it is lit like what it lies on; side: where it looks to) */ : laid(light, vec3(0), t.a, t.rgb.mul(t.a).mul(glow).mul(light.lamps))
  return Object.assign(mesh(new T.PlaneGeometry(w, h), m, order), { show(draw) { c.clearRect(0, 0, W, H); draw(c, W, H); map.needsUpdate = true } })
}
/** Letters for draw(): the biggest size in which `t` fits into W x H, in the middle. */
export function word(c, t, W, H, { x = W / 2, y = H / 2, colour = '#2a2622', weight = 600, share = 0.9, align = 'center', space = 0, px = 0 } = {}) {
  c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = colour; if ('letterSpacing' in c) c.letterSpacing = '0px'; let size = px || H * share; const set = s => { c.font = `${weight} ${s}px ${SANS}`; if ('letterSpacing' in c) c.letterSpacing = `${space * s}px` }; set(size); const w = c.measureText(t).width; if (!px && w > W * 0.94) set(size *= W * 0.94 / w); c.fillText(t, x, y + size * 0.04); return size
}
/** A sign bent from glass tube, on a canvas: a bright line in the middle, light around it. */
export function tube(c, t, W, H, colour, { core = '#fff4ea', weight = 500, size = H * 0.62, space = 0.09, y = H / 2 } = {}) {
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${weight} ${size}px ${SANS}`; if ('letterSpacing' in c) c.letterSpacing = `${space * size}px`; const w = c.measureText(t).width, k = min(1, W * 0.93 / w); c.save(); c.translate(W / 2, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = colour
  for (const [blur, line, a] of [[size * 0.5, size * 0.1, 0.5], [size * 0.22, size * 0.09, 0.7], [size * 0.07, size * 0.075, 1]]) { c.shadowColor = colour; c.shadowBlur = blur; c.globalAlpha = a; c.lineWidth = line; c.strokeText(t, 0, 0) } c.shadowBlur = 0; c.globalAlpha = 1; c.strokeStyle = core; c.lineWidth = size * 0.036; c.strokeText(t, 0, 0); c.restore()
}
/** Does one look at this floor just now? (My robot may still be here, or on its way here, while one looks at another floor or at the whole house. Then nothing here takes the eye) */
export const seen = hall => { const { s: { game, eye }, q } = hall; return game.mode === 'me' && eye.floor === q.f }
/** The eye looks at something in the hall for a while, and then back to the floor: when the time is over, or as soon as one walks away. */
export class Gaze {
  constructor(hall) { this.hall = hall; this.on = false; this.left = 0 }
  to(at, { a = 0.4, b = 0.4, r = 4, lens = 30, wide = 1.4, long = 6 } = {}) { if (!seen(this.hall)) return; const { s: { eye, house, game: { me } }, q } = this.hall; if (!this.on) this.was = eye.inTo; Object.assign(this, { on: true, left: long, x: me.pos.x, z: me.pos.z }); eye.go('shot', { long: 1.1, shot: { floor: q.f, to: new T.Vector3(at[0], q.f * house.rise + at[1], at[2]), a, b, r, lens, wide, hall: this } }) }
  back(long = 1.1) { const { eye } = this.hall.s; if (!this.on) return; this.on = false; if (eye.mode === 'shot' && eye.shot?.hall === this) eye.go('floor', { floor: this.hall.q.f, near: this.was, long }) }
  /** stays: it does not matter where one stands (somebody plays) */
  step(dt, stays = false) { if (!this.on) return; const { me } = this.hall.s.game; this.left -= dt; if (this.left >= 0 && (stays || me.floor === this.hall.q.f && ['walk', 'play'].includes(me.mode) && Math.hypot(me.pos.x - this.x, me.pos.z - this.z) <= 0.12)) return; if (me.mode === 'walk' && this.left > 0) me.busy = 0; this.back() }
}
/** A rubber duck. */
export function duckly(k, colour = '#ffd42e') { const c = k.P('plain', colour, { rough: 0.32, coat: 0.6 }); k.ball([0.12, 0.085, 0.14], c, { sides: 14, rows: 9 }); k.at({ p: [0, 0.045, -0.13], rx: -0.7 }, () => k.ball([0.05, 0.03, 0.06], c, { sides: 8, rows: 6 })); k.at({ p: [0, 0.13, 0.075] }, () => { k.ball(0.075, c, { sides: 12, rows: 9 }); k.at({ p: [0, -0.008, 0.078] }, () => k.ball([0.034, 0.015, 0.034], k.P('plain', '#ff8a1f', { rough: 0.4, coat: 0.4 }), { sides: 8, rows: 5 })); for (const e of [-1, 1]) k.at({ p: [e * 0.034, 0.022, 0.058] }, () => k.ball(0.012, k.P('plain', '#17120f', { rough: 0.2 }), { sides: 7, rows: 5 })) }) }
export { float, mix }
