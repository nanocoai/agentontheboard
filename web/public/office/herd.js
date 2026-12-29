// Many shapes in one mesh. What costs script time is not a draw but a mesh: its buffers, its lights, its place in the list, and
// that again for the mirror and for the shadow. So everything that shares a material lies in one set of buffers (a Stock) and is
// one mesh (a Herd): inside it the card draws every shape that is seen as often as its list is long, one after the other.
import * as T from 'three/webgpu'
export const PLACE = 16
// three draws a mesh called BatchedMesh with a list of draws, each with its own share of the instances: just what a herd needs.
// It only has to believe it at the moment of drawing, not when it makes the shader.
const taught = new WeakSet()
const teach = backend => { if (taught.has(backend)) return; taught.add(backend); const draw = backend._draw; backend._draw = function (r, ...rest) { const o = r.object; if (!o.isHerd) return draw.call(this, r, ...rest); o.isBatchedMesh = true; try { return draw.call(this, r, ...rest) } finally { o.isBatchedMesh = false } } }
export class Stock {
  constructor() { this.shapes = new Map(); this.at = new Map(); this.coming = [] }
  add(name, shape) { this.shapes.set(name, shape); return this }
  // all shapes one after the other in the same buffers. later: the names of shapes that come when everything runs already, and
  // room: how many corners and how many ends of triangles are kept free for them
  seal(later = [], room = [0, 0]) {
    let n = 0, m = 0; for (const [name, s] of this.shapes) { this.at.set(name, { from: m, count: s.index.count, base: n, here: true }); n += s.a.position.count; m += s.index.count }
    if (!n) return this; for (const name of later) this.at.set(name, { from: 0, count: 0, base: 0, here: false }); this.free = [n, m]; n += room[0]; m += room[1]; this.most = [n, m]; const I = n < 65536 ? new Uint16Array(m) : new Uint32Array(m), all = [...this.shapes].map(([name, s]) => [s, this.at.get(name)]); for (const [s, q] of all) { const l = s.index.array; for (let i = 0; i < l.length; i++) I[q.from + i] = l[i] + q.base }
    const made = new Map(); this.a = {}; this.index = new T.BufferAttribute(I, 1)
    for (const [k, q] of Object.entries(all[0][0].a)) {
      const own = q.data ?? q, wide = q.data ? own.stride : q.itemSize; let big = made.get(own)
      if (!big) { const A = new own.array.constructor(n * wide); for (const [s, r] of all) A.set((s.a[k].data ?? s.a[k]).array, r.base * wide); made.set(own, big = q.data ? new T.InterleavedBuffer(A, wide) : new T.BufferAttribute(A, wide, q.normalized)) }
      this.a[k] = q.data ? new T.InterleavedBufferAttribute(big, q.itemSize, q.offset, q.normalized) : big
    }
    this.shapes.clear(); return this
  }
  // a shape that comes later takes the next free place. It is copied in small steps (step), so that no picture waits for it.
  bring(name, shape, done) { const n = shape.a.position.count, m = shape.index.count, [a, b] = this.free ?? [0, 0]; if (!this.a || a + n > this.most[0] || b + m > this.most[1]) return false; this.free = [a + n, b + m]; this.coming.push({ name, shape, done, base: a, from: b, count: m, work: this.lists(shape, a, b), at: 0 }); return true }
  lists(shape, base, from) { const made = new Map(); for (const [k, q] of Object.entries(this.a)) { const own = shape.a[k], src = own.data ?? own, to = q.data ?? q; if (!made.has(to)) made.set(to, [src.array, to, base * (q.data ? q.data.stride : q.itemSize), 0]) } return [...made.values(), [shape.index.array, this.index, from, base]] }
  // copies about `bytes` of what is coming. Gives how much it did
  step(bytes) {
    let left = bytes; while (left > 0 && this.coming.length) {
      const c = this.coming[0], [src, to, at, add] = c.work[0], size = src.BYTES_PER_ELEMENT, n = Math.min(src.length - c.at, Math.max(64, Math.floor(left / size) & ~3)); if (add) { const { array } = to; for (let i = 0; i < n; i++) array[at + c.at + i] = src[c.at + i] + add } else to.array.set(src.subarray(c.at, c.at + n), at + c.at)
      if (n) { to.addUpdateRange(at + c.at, n); to.needsUpdate = true } c.at += n; left -= n * size; if (c.at < src.length) continue; c.at = 0; c.work.shift(); if (c.work.length) continue; this.coming.shift(); Object.assign(this.at.get(c.name), { from: c.from, count: c.count, base: c.base, here: true }); c.done?.()
    } return bytes - left
  }
}
class Part {
  constructor(q) { this.q = q; this.list = []; this.n = 0; this.now = 17 }
  get from() { return this.q.from }
  get count() { return this.q.count }
  get here() { return this.q.here }
  begin() { this.n = 0; this.now = 17 }
  add(place, id = 0) { this.list[this.n++] = place; this.now = Math.imul(this.now, 31) + id | 0 }
}
export class Herd {
  // most: how many instances of all its shapes together
  constructor(renderer, stock, material, most, name) { Object.assign(this, { stock, material, most, name, parts: [], sign: null, whole: !!renderer.backend.isWebGPUBackend }); this.group = new T.Group(); this.group.name = name; this.meshes = []; if (this.whole) { teach(renderer.backend); this.mesh = this.make(most); Object.assign(this.mesh, { isHerd: true, isBatchedMesh: false, _multiDrawBytesPerElement: 1, _mergedDrawStarts: [], _mergedDrawCounts: [], _mergedDrawInstanceCounts: [], _mergedDrawCount: 0 }) } }
  make(most) {
    const free = this.spare?.pop(); if (free) return free; const data = new Float32Array(most * PLACE), buffer = new T.InstancedInterleavedBuffer(data, PLACE, 1); buffer.setUsage(T.DynamicDrawUsage)
    const m = new T.Mesh(this.shape(buffer), this.material); Object.assign(m, { name: this.name, frustumCulled: false, matrixAutoUpdate: false, visible: false, data, buffer }); this.setting?.(m); this.meshes.push(m); this.group.add(m); return m
  }
  shape(buffer) { const g = new T.InstancedBufferGeometry(); for (const [k, v] of Object.entries(this.stock.a)) g.setAttribute(k, v); g.setIndex(this.stock.index); for (let i = 0; i < 4; i++) g.setAttribute('at' + i, new T.InterleavedBufferAttribute(buffer, 4, i * 4)); g.instanceCount = 0; g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5) /* three.js would ask a million corners where the middle is */; return g }
  // the shapes come later than the page (house/items.js): its material is ready by then, and the new corners are laid out like the first ones. All parts are asked for anew
  restock(stock) { this.stock = stock; this.parts.length = 0; this.sign = null; for (const m of this.meshes) { const old = m.geometry; m.geometry = this.shape(m.buffer); m.visible = false; old.dispose() } if (!this.whole) this.spare = [...this.meshes]; return this }
  // how its mesh throws shade, who sees it (without WebGPU a herd is as many meshes as it has shapes)
  set(f) { this.setting = f; this.meshes.forEach(f); return this }
  part(name) { const q = this.stock.at.get(name); if (!q) return null; const p = new Part(q); this.parts.push(p); return p }
  begin() { for (const p of this.parts) p.begin() }
  // always: the places may have changed though the list is the same
  end(always = false) {
    let sign = 7, n = 0; for (const p of this.parts) { sign = Math.imul(sign, 31) + p.now + p.n * 977 | 0; n += p.n } if (sign === this.sign && !always) return; this.sign = sign
    // (few: so many new meshes in one picture at most, the others come with the next ones)
    if (!this.whole) { let left = this.few ?? 1e9; for (const p of this.parts) { if (!p.mesh && (!p.n || left-- <= 0)) { if (p.n) this.sign = null; continue } const m = p.mesh ??= this.make(this.most); m.geometry.setDrawRange(p.from, p.count); this.fill(m, [p]) } return }
    this.fill(this.mesh, this.parts)
  }
  fill(m, parts) {
    let at = 0, k = 0; for (const p of parts) { const n = Math.min(p.n, this.most - at); if (n <= 0) continue; for (let i = 0; i < n; i++) m.data.set(p.list[i], (at + i) * PLACE); if (m.isHerd) { m._mergedDrawStarts[k] = p.from; m._mergedDrawCounts[k] = p.count; m._mergedDrawInstanceCounts[k++] = n } at += n }
    if (m.isHerd) m._mergedDrawCount = k; m.geometry.instanceCount = at; m.visible = at > 0; if (!at) return; m.buffer.clearUpdateRanges(); m.buffer.addUpdateRange(0, at * PLACE); m.buffer.needsUpdate = true
  }
}
