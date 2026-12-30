// SPDX-License-Identifier: Apache-2.0
// A logo is a round sticker on a robot: on the chest, the back or the head. Whatever picture comes in gets a ground of its own and is cut
// round here, so no robot has a hole. The sticker lies on the body like a real one, over buttons and belts; it hangs on the same bone and is
// drawn by the shaders that are there anyway. This file comes with the first logo that somebody wears (looks.js), not before.
//   compose(image)          any picture → a square one of 256 points: what is on it, in the middle of its ground (this is what is kept)
//   letters(text, colours)  one or two letters, or an emoji → the same
//   Stickers                id of a file → its sticker, as soon as it has come
//   near(model, at), far(mesh, body, at, plate)    the shape, for a robot with bones and for the crowd
import * as T from 'three/webgpu'
import { geometry } from '../engine/load.js'
import { pack } from '../office/crowd.js'
import { endless, harmless } from './drawing.js'
import { Wrong, sized } from './glb.js'
import { bright, code, linear, PART } from './parts.js'
const { abs, cos, floor, hypot, max, min, round, sin, PI } = Math
export const SIZE = 256
const RIM = 0.075, CELLS = 16, CELL = 64 /* the crowd's sheet: 256 logos, 64 points each */
const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = c => c.getContext('2d', { willReadFrequently: true }), hexOf = d => '#' + [0, 1, 2].map(k => d[k].toString(16).padStart(2, '0')).join('')
// ---- pictures
/** What stands on a picture and on which ground: { ground: '#…' or null (a photo: it fills the circle), x, y, r: the middle and the size of what is on it, 0 to 1 } */
export function read(d, w, h) {
  const at = (x, y) => (y * w + x) * 4, corner = [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].map(([x, y]) => at(x, y)), clear = corner.filter(i => d[i + 3] < 40).length > 2, g = corner[0], flat = !clear && corner.every(i => [0, 1, 2].every(k => abs(d[i + k] - d[g + k]) < 16)); if (!clear && !flat) return { ground: null }
  const on = i => clear ? d[i + 3] > 50 : abs(d[i] - d[g]) + abs(d[i + 1] - d[g + 1]) + abs(d[i + 2] - d[g + 2]) > 42; let lo = [w, h], hi = [-1, -1], light = 0, n = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at(x, y); if (!on(i)) continue; if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; light += bright(linear(hexOf([d[i], d[i + 1], d[i + 2]]))); n++ } if (!n) return { ground: null }
  const x = (lo[0] + hi[0] + 1) / 2, y = (lo[1] + hi[1] + 1) / 2; let r = 0; for (let v = lo[1]; v <= hi[1]; v++) for (let u = lo[0]; u <= hi[0]; u++) if (on(at(u, v))) r = max(r, hypot(u + 0.5 - x, v + 0.5 - y))
  // on nothing: a light drawing gets a dark ground, every other a white one
  return { ground: clear ? (light / n > 0.55 ? '#20262e' : '#ffffff') : hexOf([d[g], d[g + 1], d[g + 2]]), x: x / w, y: y / h, r: r / max(w, h) }
}
export function compose(image) {
  const w = image.naturalWidth || image.width || SIZE, h = image.naturalHeight || image.height || SIZE, k = 160 / max(w, h), small = canvas(max(3, round(w * k)), max(3, round(h * k))), p = pen(small); p.drawImage(image, 0, 0, small.width, small.height)
  const s = read(p.getImageData(0, 0, small.width, small.height).data, small.width, small.height), out = canvas(SIZE), c = pen(out); c.imageSmoothingQuality = 'high'
  if (!s.ground) { const m = SIZE / min(w, h); c.fillStyle = '#ffffff'; c.fillRect(0, 0, SIZE, SIZE); c.drawImage(image, (SIZE - w * m) / 2, (SIZE - h * m) / 2, w * m, h * m); return out }
  const m = SIZE * 0.385 / (s.r * max(w, h)); c.fillStyle = s.ground; c.fillRect(0, 0, SIZE, SIZE); c.drawImage(image, SIZE / 2 - s.x * w * m, SIZE / 2 - s.y * h * m, w * m, h * m); return out
}
export const isEmoji = t => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(t)
/** The first two letters, or the first emoji, of what somebody typed. */
export function initials(text) { const l = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text.trim())].map(s => s.segment).filter(s => s.trim()); return l.length && isEmoji(l[0]) ? l[0] : l.filter(s => !isEmoji(s)).slice(0, 2).join('') }
export function letters(text, { ground = '#ffffff', ink = '#20262e' } = {}) {
  const out = canvas(SIZE), c = pen(out), face = isEmoji(text); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = face ? '#ffffff' : ground; c.fillRect(0, 0, SIZE, SIZE); let size = face ? 150 : text.length > 1 ? 128 : 168; const font = () => { c.font = face ? `${size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif` : `800 ${size}px ${getComputedStyle(document.body).fontFamily || 'sans-serif'}` }
  font(); let m = c.measureText(text); const wide = SIZE * (face ? 0.7 : 0.66); if (m.width > wide) { size *= wide / m.width; font(); m = c.measureText(text) } c.fillStyle = ink; c.fillText(text, SIZE / 2 - ((m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 || 0), SIZE / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); return out
}
/** A file as a picture that one can draw. Drawings (SVG) are only ever shown through <img>: nothing in them runs. ours: from this computer; what comes from others is small, and has 3 seconds. */
export async function seen(blob, ours = false) {
  if (!/svg/.test(blob.type)) { const size = sized(new Uint8Array(await blob.arrayBuffer())), most = ours ? 8192 : 2048; if (!size && !ours) throw Error('a picture of another kind'); if (size && !(size[0] > 0 && size[1] > 0 && max(...size) <= most)) throw new Wrong(`This picture has ${size.join(' x ')} points. ${most} on a side is the most: a smaller one works.`) } else if (!ours && !harmless(await blob.text())) throw Error('a drawing that the office did not write')
  if (/svg/.test(blob.type)) { const x = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml').documentElement; if (ours && endless(x)) throw new Wrong('This drawing is too much for a small logo. Export it as PNG, then it works.'); const box = (x.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number), n = v => { const f = parseFloat(v); return f > 0 && !/%/.test(v) ? f : 0 }, w = n(x.getAttribute('width')) || box[2] || 256, h = n(x.getAttribute('height')) || box[3] || 256, k = 512 / max(w, h); if (box.length !== 4) x.setAttribute('viewBox', `0 0 ${w} ${h}`); x.setAttribute('width', w * k); x.setAttribute('height', h * k); blob = new Blob([new XMLSerializer().serializeToString(x)], { type: 'image/svg+xml' }) }
  const url = URL.createObjectURL(blob), i = new Image(); try { i.src = url; let t; await Promise.race([i.decode(), new Promise((_, no) => { t = setTimeout(() => no(Error('it takes too long')), ours ? 20_000 : 3000) })]).finally(() => clearTimeout(t)); return i } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
}
// the white rim of a sticker, and nothing but white outside of it
function rimmed(square, size) { const out = canvas(size), c = pen(out); c.imageSmoothingQuality = 'high'; c.drawImage(square, 0, 0, size, size); c.beginPath(); c.rect(0, 0, size, size); c.arc(size / 2, size / 2, size * (0.5 - RIM), 0, 2 * PI, true); c.fillStyle = '#ffffff'; c.fill('evenodd'); return out }
const printed = c => Object.assign(new T.CanvasTexture(c), { flipY: false, colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 8 })
export class Stickers {
  constructor(file, told) { this.file = file; this.told = told; this.known = new Map(); this.sheet = printed(canvas(CELLS * CELL)) }
  /** The sticker of a file: { id, cell, square, picture }, or null as long as it has not come. */
  of(id) { const s = this.known.get(id); if (s !== undefined) return s; this.known.set(id, null); this.bring(id); return null }
  async bring(id) { try { const blob = await this.file(id); if (blob) this.add(id, compose(await seen(blob))) } catch (e) { console.warn('looks: a logo did not come:', e.message) } }
  add(id, square) {
    const old = this.known.get(id); if (old) return old; let picture, url; const taken = new Set([...this.known.values()].map(s => s?.cell)); let cell = 0; while (taken.has(cell + 1)) cell++
    const s = { id, square, cell: cell < CELLS * CELLS ? cell + 1 : 0, get picture() { return picture ??= printed(rimmed(square, SIZE)) }, get url() { return url ??= square.toDataURL() } }
    if (s.cell) { pen(this.sheet.image).drawImage(rimmed(square, CELL), cell % CELLS * CELL, floor(cell / CELLS) * CELL); this.sheet.needsUpdate = true } this.known.set(id, s); this.told?.(); return s
  }
  /** One that was only tried on: its place on the sheet is free again. */
  drop(id) { this.known.get(id)?.picture.dispose(); this.known.delete(id) }
}
// ---- the shape: a round piece of the plane, laid over a body from one side
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l) }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** P: places of the corners, I: triangles, on(i): is this corner part of the body. where: { at, to (from where one looks at it), r }.
 *  → { pos, nrm, uv, idx } */
export function drape({ P, I, on = () => true }, { at, to, r }, { rings = 6, sides = 32, lift = 0.007 } = {}) {
  to = unit(to); const right = unit(cross(abs(to[1]) > 0.93 ? [0, 0, -1] : [0, 1, 0], to)), up = cross(to, right), near = [], n = P.length / 3, U = new Float32Array(n), V = new Float32Array(n), D = new Float32Array(n)
  for (let i = 0; i < n; i++) { const p = [P[i * 3] - at[0], P[i * 3 + 1] - at[1], P[i * 3 + 2] - at[2]]; U[i] = dot(p, right); V[i] = dot(p, up); D[i] = dot(p, to) }
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (!on(a) || min(U[a], U[b], U[c]) > r || max(U[a], U[b], U[c]) < -r || min(V[a], V[b], V[c]) > r || max(V[a], V[b], V[c]) < -r) continue; const area = (U[b] - U[a]) * (V[c] - V[a]) - (U[c] - U[a]) * (V[b] - V[a]); if (area > 1e-9) near.push([a, b, c, area]) }
  const deep = (u, v) => { let d = -Infinity; for (const [a, b, c, area] of near) { const p = ((U[b] - u) * (V[c] - v) - (U[c] - u) * (V[b] - v)) / area, q = ((U[c] - u) * (V[a] - v) - (U[a] - u) * (V[c] - v)) / area, s = 1 - p - q; if (p < -1e-4 || q < -1e-4 || s < -1e-4) continue; d = max(d, p * D[a] + q * D[b] + s * D[c]) } return d }
  // the middle, then ring by ring; where there is no body under it (a round one ends before the sticker does) it goes on as it began
  const h = [], uvs = [], ring = (i, j) => i ? 1 + (i - 1) * sides + (j + sides) % sides : 0, put = (u, v, back) => { const d = deep(u, v); uvs.push([u, v]); h.push(d > -9 ? d : back) }; put(0, 0, 0); for (let i = 1; i <= rings; i++) for (let j = 0; j < sides; j++) { const a = j / sides * 2 * PI, q = r * i / rings, one = h[ring(i - 1, j)], two = i > 1 ? h[ring(i - 2, j)] : one; put(cos(a) * q, sin(a) * q, one + min(0, one - two)) }
  // it is stiff: small bumps under it do not show, and nothing comes through
  const soft = h.slice(); for (let k = 0; k < 4; k++) { const was = soft.slice(); soft[0] = max(h[0], (was[0] + Array.from({ length: sides }, (_, j) => was[ring(1, j)]).reduce((s, v) => s + v, 0) / sides) / 2); for (let i = 1; i <= rings; i++) for (let j = 0; j < sides; j++) { const l = [was[ring(i - 1, j)], was[ring(i, j - 1)], was[ring(i, j + 1)], was[ring(min(rings, i + 1), j)]], q = ring(i, j); soft[q] = max(h[q], (was[q] + (l[0] + l[1] + l[2] + l[3]) / 4) / 2) } }
  const place = (i, more, k = 1) => { const [u, v] = uvs[i], d = soft[i] + more; return [0, 1, 2].map(a => at[a] + right[a] * u * k + up[a] * v * k + to[a] * d) }, pos = [], nrm = [], uv = [], idx = [], add = (p, m, [u, v]) => { pos.push(...p); nrm.push(...m); uv.push(0.5 + u / r / 2, 0.5 - v / r / 2) }
  const slope = i => { const [u, v] = uvs[i], e = r / rings * 0.7, near_ = (x, y) => { const q = min(r * 0.999, hypot(x, y)), a = Math.atan2(y, x) / (2 * PI) * sides, f = q / r * rings, i0 = min(rings - 1, floor(f)), j0 = floor(a), t = f - i0, s = a - j0, one = k => soft[ring(k, j0)] * (1 - s) + soft[ring(k, j0 + 1)] * s; return one(i0) * (1 - t) + one(i0 + 1) * t }, dx = (near_(u + e, v) - near_(u - e, v)) / 2 / e, dy = (near_(u, v + e) - near_(u, v - e)) / 2 / e; return unit([0, 1, 2].map(a => to[a] - right[a] * dx - up[a] * dy)) }
  uvs.forEach((q, i) => add(place(i, lift), slope(i), q)); for (let j = 0; j < sides; j++) idx.push(0, ring(1, j), ring(1, j + 1)); for (let i = 1; i < rings; i++) for (let j = 0; j < sides; j++) idx.push(ring(i, j), ring(i + 1, j), ring(i + 1, j + 1), ring(i, j), ring(i + 1, j + 1), ring(i, j + 1))
  // its edge goes down into the body
  const base = pos.length / 3; for (const [more, k] of [[lift, 1], [-0.012, 1.015]]) for (let j = 0; j < sides; j++) { const i = ring(rings, j), a = j / sides * 2 * PI; add(place(i, more, k), unit([0, 1, 2].map(b => right[b] * cos(a) + up[b] * sin(a) + to[b] * 0.5)), uvs[i]) } for (let j = 0; j < sides; j++) { const a = base + j, b = base + (j + 1) % sides; idx.push(a, a + sides, b + sides, a, b + sides, b) } return { pos, nrm, uv, idx }
}
// ---- where it lies on a body. plate: [lowest, highest] corner of the plate behind the face, or null
export function place(at, plate, tall = 1.2) {
  const low = plate ? plate[0][1] : 0.8, high = plate ? plate[1][1] : 1.15; if (at === 'back') return { at: [0, (low + high) / 2 - 0.03, 0], to: [0, 0.04, -1], r: 0.2 }
  if (at === 'head') return { at: [0, high - 0.12, 0], to: [0, 0.82, 0.57], r: 0.105 }
  return { at: [0, max(0.43, low - 0.2), 0], to: [0, 0.06, 1], r: low < 0.62 ? 0.1 : 0.118 }
}
export function box(P) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = min(lo[i % 3], P[i]); hi[i % 3] = max(hi[i % 3], P[i]) } return [lo, hi] }
const SURF = [88, 90, 0, 255], shapes = new WeakMap() // rather smooth, a little lacquer, no metal, nothing dark on it
/** The sticker for a robot with bones: the corners have the same fields as those of its body, so the same program draws both. */
export function near(model, at) {
  let of = shapes.get(model.g); if (!of) shapes.set(model.g, of = {}); if (of[at]) return of[at]
  const { position, skinIndex: J, skinWeight: W } = model.g.attributes, body = model.bones.findIndex(b => b.name === 'body'), main = i => { let m = 0; for (let k = 1; k < 4; k++) if (W.array[i * 4 + k] > W.array[i * 4 + m]) m = k; return J.array[i * 4 + m] }; let up = [0, 0, 0]; for (let i = body; i >= 0; i = model.bones[i].up) up = up.map((v, k) => v + model.bones[i].at[k])
  const plate = model.f && box(model.f.attributes.position.array).map(p => p.map((v, k) => v + up[k])), s = drape({ P: position.array, I: model.g.index.array, on: i => main(i) === body }, place(at, plate)), n = s.pos.length / 3, four = f => Uint8Array.from({ length: n * 4 }, (_, i) => f[i % 4])
  const g = geometry({ position: [Float32Array.from(s.pos), 3], normal: [Int8Array.from({ length: n * 4 }, (_, i) => i % 4 === 3 ? code(PART.picture) : round(s.nrm[floor(i / 4) * 3 + i % 4] * 127)), 4, true], skinIndex: [four([body, body, body, body]), 4], skinWeight: [four([255, 0, 0, 0]), 4, true], tint: [four([255, 255, 255, 0]), 4, true], surf: [four(SURF), 4, true], uv: [Uint16Array.from(s.uv, v => round(min(1, max(0, v)) * 65535)), 2, true] }, Uint16Array.from(s.idx))
  g.boundingSphere = model.g.boundingSphere; return of[at] = g
}
/** The same for the crowd: laid over the shape that is drawn there, which has fewer corners. */
export function far(mesh, body, at, plate, fine) {
  const { position, bones } = mesh.geometry.attributes, { array, offset } = { array: bones.data.array, offset: bones.offset }, s = drape({ P: position.array, I: mesh.geometry.index.array, on: i => array[i * bones.data.stride + offset] === body }, place(at, plate), fine ? { rings: 4, sides: 20, lift: 0.01 } : { rings: 2, sides: 12, lift: 0.016 })
  return pack(s.pos.length / 3, i => { const [u, v] = [0, 1].map(k => round(min(1, max(0, s.uv[i * 2 + k])) * 65535)); return { p: s.pos.slice(i * 3, i * 3 + 3), n: s.nrm.slice(i * 3, i * 3 + 3), j: [body, body], w: 1, c: [u >> 8, u & 255, v >> 8, v & 255], s: SURF, part: code(PART.logo) } }, s.idx)
}
