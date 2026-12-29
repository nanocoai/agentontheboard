// SPDX-License-Identifier: Apache-2.0
// Pictures that are painted once while the page opens, and the noise they are made of. Their shaders are built side by side while
// the rest of the station is made: a shader that is asked for and used at once stops the whole card until it is there.
import * as T from 'three/webgpu'
import { Fn, Loop, abs, dot, float, floor, fract, int, length, max, min, mix, positionGeometry, screenUV, sin, vec2, vec3, vec4 } from 'three/tsl'
import { phone } from '../engine/load.js'
// Real functions of the shader language: written once in a program, however often they are called. That is ten times less to build.
export const named = (name, type, inputs, f) => Fn(f).setLayout({ name, type, inputs: Object.entries(inputs).map(([name, type]) => ({ name, type })) })
const dice = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453))
const lattice = named('ringLattice', 'float', { p: 'vec2', n: 'float' }, ([p, n]) => { const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar(), at = (x, y) => dice(i.add(vec2(x, y)).mod(n)); return mix(mix(at(0, 0), at(1, 0), u.x), mix(at(0, 1), at(1, 1), u.x), u.y) })
const heapOf = named('ringHeap', 'float', { q: 'vec2', n: 'float', octaves: 'int', gain: 'float' }, ([q, n, octaves, gain]) => { const s = float(0).toVar(), a = float(1).toVar(), all = float(0).toVar(), m = n.toVar(); Loop({ start: int(0), end: octaves, type: 'int', condition: '<' }, () => { s.addAssign(lattice(q.mul(m), m).mul(a)); all.addAssign(a); a.mulAssign(gain); m.mulAssign(2) }); return s.div(all) })
// clouds of noise, 0 to 1, that repeat over the picture: n cells, so many octaves
export const heap = (q, n, octaves, gain = 0.5) => heapOf(q, float(n), int(octaves), float(gain))
// noise in space, for round things: no seam and no poles
const dice3 = p => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453))
const lattice3 = named('ringLattice3', 'float', { p: 'vec3' }, ([p]) => { const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar(), at = (x, y, z) => dice3(i.add(vec3(x, y, z))); return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u.x), mix(at(0, 1, 0), at(1, 1, 0), u.x), u.y), mix(mix(at(0, 0, 1), at(1, 0, 1), u.x), mix(at(0, 1, 1), at(1, 1, 1), u.x), u.y), u.z) })
const cloudOf = named('ringCloud', 'float', { p: 'vec3', octaves: 'int', gain: 'float' }, ([p, octaves, gain]) => { const s = float(0).toVar(), a = float(1).toVar(), all = float(0).toVar(), q = p.toVar(); Loop({ start: int(0), end: octaves, type: 'int', condition: '<' }, () => { s.addAssign(lattice3(q).mul(a)); all.addAssign(a); a.mulAssign(gain); q.assign(q.mul(2.03).add(vec3(17.3, 5.1, 9.7))) }); return s.div(all) })
export const cloud = (p, octaves, gain = 0.5) => cloudOf(p, int(octaves), float(gain))
export const cells = named('ringCells', 'vec2', { q: 'vec2', n: 'float' }, ([q, n]) => { const p = q.mul(n), i = floor(p).toVar(), f = fract(p).toVar(), a = float(9).toVar(), b = float(9).toVar(); Loop(9, ({ i: j }) => { const o = vec2(float(j.mod(3)), float(j.div(3))).sub(1).toVar(), c = i.add(o).mod(n).toVar(), h = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))).mul(43758.5453)), d = length(o.add(h).sub(f)).toVar(); b.assign(min(b, max(a, d))); a.assign(min(a, d)) }); return vec2(a, b) })

const easel = [], sheet = new T.BufferGeometry(), front = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); sheet.setAttribute('position', new T.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3))
// One picture over the whole target. (T.QuadMesh exchanges the vertex shader while it draws, so what was built ahead is never used.)
export class Sheet extends T.Mesh { constructor(material) { super(sheet, material); material.vertexNode = vec4(positionGeometry.xy, 0, 1); material.depthTest = material.depthWrite = false; this.frustumCulled = false; this.camera = front } render(renderer) { renderer.render(this, front) } }
export const early = (renderer, target, quad) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); const { depth } = renderer; renderer.depth = target.depthBuffer; const made = renderer.compileAsync(quad, quad.camera); renderer.depth = depth; renderer.setRenderTarget(was); easel.push({ made }); return quad }
export async function painted(renderer) { await Promise.all(easel.map(o => o.made)); const was = renderer.getRenderTarget(); for (const { target, quad } of easel) if (target) { renderer.setRenderTarget(target); quad.render(renderer); quad.material.dispose() } renderer.setRenderTarget(was); easel.length = 0 }
export function paint(renderer, w, h, make, { type = T.HalfFloatType, repeat = true, sharp = 8, mips = true } = {}) {
  const target = new T.RenderTarget(w, h, { type, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 4 : sharp }), material = new T.NodeMaterial()
  if (repeat) target.texture.wrapS = target.texture.wrapT = T.RepeatWrapping
  material.fragmentNode = Fn(() => make(screenUV))()
  const quad = early(renderer, target, new Sheet(material)); Object.assign(easel.at(-1), { target, quad })
  return target.texture
}
