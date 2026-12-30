// SPDX-License-Identifier: Apache-2.0
// Follows the light through a floor of the house, ray by ray, on the graphics chip.
//   bake.html?what=side0&rays=400       what: side0 to side3 (a floor with that right side), a style of rooms.js, a hall (hall-...), top, ground, and what moves: cap, cabin
// Each world gives { sets: { room: {...}, plants: {..., two: true} }, light: { parts: [...], grid } }. parts, each kept apart
// so that the page can mix them while it runs (at most four):
//   { name, sky: 'wgsl that returns the colour in direction d' }     light from outside
//   { name, sun: [x, y, z], colour: [r, g, b], disc }                 what the sun gives after its first bounce (the page adds its direct light live)
//   { name, lamps: [{ at, colour, power, size, to, cone }] }          lamps, with their direct light and soft shadows; `to`: it shines that way only, as wide as `cone` (the cosine at the edge of its light)
// The result goes to work/house-light/<what>.bin and .json; pack.mjs reads it there.
const ask = new URLSearchParams(location.search), rays = +(ask.get('rays') ?? 96), what = ask.get('what'), name = 'house-light/' + what
const say = globalThis.said = [], log = (...a) => { say.push(a.join(' ')); document.getElementById('log').textContent = say.join('\n') }
globalThis.addEventListener('error', e => { log('ERROR', e.message); globalThis.failed = true }); globalThis.addEventListener('unhandledrejection', e => { log('ERROR', e.reason?.stack ?? e.reason); globalThis.failed = true })
const own = { ...await import('./top.js'), ...await import('./moving.js') }[what], made = own ? own() : (await import('./build.js')).build(/^side\d$/.test(what) ? { side: +what.slice(4) } : { room: what }), sets = Object.entries(made.sets), { parts, grid } = made.light, PN = parts.length
// ---- everything in one heap of triangles
let C = 0, N = 0; for (const [, s] of sets) { C += s.pos.length / 3; N += s.idx.length / 3 }
const pos = new Float32Array(C * 3), nrm = new Float32Array(C * 3), col = new Float32Array(C * 4), thin = new Float32Array(C), two = new Uint8Array(C), idx = new Uint32Array(N * 3); { let c = 0, t = 0; for (const [, s] of sets) { const n = s.pos.length / 3; pos.set(s.pos, c * 3); nrm.set(s.nrm, c * 3); col.set(s.col, c * 4); if (s.two) for (let i = 0; i < n; i++) { thin[c + i] = s.more[i * 4]; two[c + i] = 1 } for (let i = 0; i < s.idx.length; i++) idx[t + i] = s.idx[i] + c; s.from = c; c += n; t += s.idx.length } }
for (const [name, s] of sets) for (const part of ['pos', 'nrm']) { const at = s[part].findIndex(v => !Number.isFinite(v)); if (at >= 0) throw Error(`${name}: ${part} ${at} is not a number. One such corner spoils the light of the whole place.`) }
// ---- a tree of boxes over the triangles
const mid = new Float32Array(N * 3), box = new Float32Array(N * 6), order = Uint32Array.from({ length: N }, (_, i) => i)
for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const a = pos[idx[i * 3] * 3 + k], b = pos[idx[i * 3 + 1] * 3 + k], c = pos[idx[i * 3 + 2] * 3 + k]; box[i * 6 + k] = Math.min(a, b, c); box[i * 6 + 3 + k] = Math.max(a, b, c); mid[i * 3 + k] = (box[i * 6 + k] + box[i * 6 + 3 + k]) / 2 }
const nodes = new Float32Array(N * 2 * 8), links = new Uint32Array(nodes.buffer); let used = 1
const BINS = 12, bn = new Int32Array(BINS), bb = new Float32Array(BINS * 6), area = (b, o = 0) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x < 0 ? 0 : x * y + y * z + z * x }
for (const work = [[0, 0, N]]; work.length;) {
  const [at, a, b] = work.pop(); let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (let i = a; i < b; i++) { const o = order[i] * 6, m = order[i] * 3; x0 = Math.min(x0, box[o]); y0 = Math.min(y0, box[o + 1]); z0 = Math.min(z0, box[o + 2]); x1 = Math.max(x1, box[o + 3]); y1 = Math.max(y1, box[o + 4]); z1 = Math.max(z1, box[o + 5]); for (let k = 0; k < 3; k++) { const v = mid[m + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v } }
  nodes.set([x0, y0, z0, 0, x1, y1, z1, 0], at * 8)
  if (b - a <= 3) { links[at * 8 + 3] = a; links[at * 8 + 7] = b - a; continue }
  let best = 1e30, axis = -1, cut = 0
  for (let k = 0; k < 3; k++) {
    const w = hi[k] - lo[k]; if (w < 1e-6) continue; bn.fill(0); for (let i = 0; i < BINS; i++) { bb[i * 6] = bb[i * 6 + 1] = bb[i * 6 + 2] = 1e9; bb[i * 6 + 3] = bb[i * 6 + 4] = bb[i * 6 + 5] = -1e9 }
    for (let i = a; i < b; i++) { const t = order[i], q = Math.min(BINS - 1, (mid[t * 3 + k] - lo[k]) / w * BINS | 0), o = q * 6; bn[q]++; for (let j = 0; j < 3; j++) { if (box[t * 6 + j] < bb[o + j]) bb[o + j] = box[t * 6 + j]; if (box[t * 6 + 3 + j] > bb[o + 3 + j]) bb[o + 3 + j] = box[t * 6 + 3 + j] } }
    const right = []; const c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], join = o => { for (let j = 0; j < 3; j++) { c[j] = Math.min(c[j], bb[o + j]); c[j + 3] = Math.max(c[j + 3], bb[o + 3 + j]) } }; let n = 0; for (let i = BINS - 1; i > 0; i--) { n += bn[i]; join(i * 6); right[i] = [n, area(c)] }
    n = 0; c.splice(0, 6, 1e9, 1e9, 1e9, -1e9, -1e9, -1e9); for (let i = 1; i < BINS; i++) { n += bn[i - 1]; join((i - 1) * 6); if (!n || !right[i][0]) continue; const cost = n * area(c) + right[i][0] * right[i][1]; if (cost < best) { best = cost; axis = k; cut = i } }
  }
  let m = (a + b) >> 1
  if (axis >= 0) { const l = lo[axis], w = hi[axis] - l; m = a; for (let i = a; i < b; i++) { const t = order[i]; if (Math.min(BINS - 1, (mid[t * 3 + axis] - l) / w * BINS | 0) < cut) { order[i] = order[m]; order[m++] = t } } if (m === a || m === b) m = (a + b) >> 1 }
  const l = used; used += 2; links[at * 8 + 3] = l; links[at * 8 + 7] = 0; work.push([l, a, m], [l + 1, m, b])
}
const tris = new Float32Array(N * 12), tint = new Uint32Array(tris.buffer), code = (i, f) => [0, 1, 2].reduce((s, k) => s | Math.round(Math.sqrt(Math.min(1, Math.max(0, col[i * 4 + k]))) * 255) << (k * 8), 0) | f << 24
for (let i = 0; i < N; i++) { const t = order[i], a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2]; for (let k = 0; k < 3; k++) { tris[i * 12 + k] = pos[a * 3 + k]; tris[i * 12 + 4 + k] = pos[b * 3 + k] - pos[a * 3 + k]; tris[i * 12 + 8 + k] = pos[c * 3 + k] - pos[a * 3 + k] } tint[i * 12 + 3] = code(a, Math.round(thin[a] * 200)); tint[i * 12 + 7] = code(b, 0); tint[i * 12 + 11] = code(c, 0) }
log('tree of', N, 'triangles,', used, 'boxes', (performance.now() / 1000).toFixed(1), 's')
// ---- who catches light: every corner, both sides of leaves and petals, and a grid of points in the air
const air = grid.n[0] * grid.n[1] * grid.n[2] * 6, M = C * 2 + air, place = new Float32Array(M * 4), face = new Float32Array(M * 4), off = made.light.start ?? 0.012
for (let i = 0; i < C; i++) for (let s = 0; s < 2; s++) { const o = (i * 2 + s) * 4; for (let k = 0; k < 3; k++) { place[o + k] = pos[i * 3 + k]; face[o + k] = nrm[i * 3 + k] * (s ? -1 : 1) } place[o + 3] = s && !(two[i] && thin[i] >= 0.3) ? -1 : 0 }
let at = C * 2; for (let y = 0; y < grid.n[1]; y++) for (let z = 0; z < grid.n[2]; z++) for (let x = 0; x < grid.n[0]; x++) for (let d = 0; d < 6; d++, at++) { place.set([grid.from[0] + x * grid.step[0], grid.from[1] + y * grid.step[1], grid.from[2] + z * grid.step[2], 2], at * 4); face[at * 4 + (d >> 1)] = d & 1 ? -1 : 1 }
const some = []; for (let i = 0; i < M; i++) if (place[i * 4 + 3] >= 0) some.push(i)
const list = Uint32Array.from(some); log(C, 'corners,', list.length, 'places that catch light')
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), L = adapter.limits, gpu = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: L.maxStorageBufferBindingSize, maxBufferSize: L.maxBufferSize } })
gpu.addEventListener('uncapturederror', e => { log('ERROR', e.error.message.slice(0, 900)); globalThis.failed = true })
const buffer = data => { const b = gpu.createBuffer({ size: Math.max(16, data.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); gpu.queue.writeBuffer(b, 0, data); return b }, unit = v => { const l = Math.hypot(...v); return v.map(x => x / l) }
const out = gpu.createBuffer({ size: M * 16 * PN, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), f1 = x => Number(x).toFixed(6), f3 = a => `vec3f(${a.map(f1).join(',')})`
const lamps = parts.map((p, k) => p.lamps ? `
const LN${k} = ${p.lamps.length}u; const LA${k} = array<vec4f, ${p.lamps.length}>(${p.lamps.map(l => `vec4f(${[...l.at, l.size ?? 0.05].map(f1).join(',')})`).join(',')}); const LC${k} = array<vec3f, ${p.lamps.length}>(${p.lamps.map(l => f3(l.colour.map(c => c * (l.power ?? 1)))).join(',')}); const LD${k} = array<vec4f, ${p.lamps.length}>(${p.lamps.map(l => `vec4f(${[...l.to ? unit(l.to) : [0, 0, 0], l.to ? l.cone ?? 0.7 : -3].map(f1).join(',')})`).join(',')});
// every corner asks each lamp equally often, one after the other: with a lamp by chance most of the grain would be who was asked how often
fn turn${k}(spin: u32, turn: u32) -> vec2f { let t = turn % LN${k}; return vec2f(f32((t + spin % LN${k}) % LN${k}), ${f1(rays)} / f32((${rays - 1}u - t) / LN${k} + 1u)); }
fn lamp${k}(p: vec3f, n: vec3f, i: u32) -> vec3f { var a = LA${k}; var b = LC${k}; var e = LD${k}; let L = a[i]; let q = L.xyz + (vec3f(dice(), dice(), dice()) * 2.0 - 1.0) * L.w; let d = q - p; let r = length(d); let w = dot(n, d) / r; if (w <= 0.0) { return vec3f(0.0); } let beam = smoothstep(e[i].w, mix(e[i].w, 1.0, 0.6), -dot(d, e[i].xyz) / r); if (beam <= 0.0) { return vec3f(0.0); } var t = vec3f(1.0); let h = shoot(p, d / r, r - 0.02 - L.w, true, &t); if (h.tri != 0xffffffffu) { return vec3f(0.0); } return b[i] * t * w * beam / max(r * r, 0.04); }
fn any${k}(p: vec3f, n: vec3f) -> vec3f { return lamp${k}(p, n, min(u32(dice() * f32(LN${k})), LN${k} - 1u)) * f32(LN${k}); }` : p.sun ? `
const S${k} = ${f3(unit(p.sun))}; const SC${k} = ${f3(p.colour)};
fn sunny${k}(p: vec3f) -> vec3f { let r = sqrt(dice()) * ${f1(p.disc ?? 0.02)}; let w = 6.2831853 * dice(); var t = vec3f(1.0); let h = shoot(p, frame(S${k}, vec3f(r * cos(w), r * sin(w), 1.0)), 300.0, true, &t); return select(vec3f(0.0), t, h.tri == 0xffffffffu); }` : `
fn sky${k}(d: vec3f) -> vec3f { ${p.sky} }`).join('\n')
const wgsl = /* wgsl */`
struct Box { lo: vec3f, link: u32, hi: vec3f, count: u32 }
struct Tri { a: vec3f, c0: u32, e: vec3f, c1: u32, f: vec3f, c2: u32 }
struct Ask { start: u32, count: u32, turn: u32, none: u32 }
@group(0) @binding(0) var<storage, read> boxes: array<Box>;
@group(0) @binding(1) var<storage, read> tris: array<Tri>;
@group(0) @binding(2) var<storage, read> place: array<vec4f>;
@group(0) @binding(3) var<storage, read> face: array<vec4f>;
@group(0) @binding(4) var<storage, read> list: array<u32>;
@group(0) @binding(5) var<storage, read_write> sum: array<vec4f>;
@group(0) @binding(6) var<uniform> q: Ask;
var<private> seed: u32;
fn dice() -> f32 { seed = seed * 747796405u + 2891336453u; let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return f32(((w >> 22u) ^ w) >> 8u) / 16777216.0; }
fn mixed(a: u32) -> u32 { var x = a; x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
struct Hit { t: f32, tri: u32, u: f32, v: f32 }
fn into(o: vec3f, inv: vec3f, i: u32, far: f32) -> f32 { let a = (boxes[i].lo - o) * inv; let b = (boxes[i].hi - o) * inv; let n = min(a, b); let m = max(a, b); let t0 = max(max(n.x, n.y), max(n.z, 0.0)); let t1 = min(min(m.x, m.y), min(m.z, far)); return select(1e30, t0, t0 <= t1); }
// any: how much sun gets through on this way (petals take most of it, not all)
fn shoot(o: vec3f, d: vec3f, far: f32, any: bool, through: ptr<function, vec3f>) -> Hit {
  var hit = Hit(far, 0xffffffffu, 0.0, 0.0); var todo: array<u32, 44>; var top = 0u; var at = 0u; let inv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9));
  if (into(o, inv, 0u, far) > 1e29) { return hit; }
  loop {
    let n = boxes[at].count;
    if (n > 0u) {
      for (var i = boxes[at].link; i < boxes[at].link + n; i++) {
        let e = tris[i].e; let f = tris[i].f; let p = cross(d, f); let det = dot(e, p); if (abs(det) < 1e-12) { continue; }
        let s = (o - tris[i].a) / det; let u = dot(s, p); if (u < 0.0 || u > 1.0) { continue; }
        let r = cross(s, e); let v = dot(d, r); if (v < 0.0 || u + v > 1.0) { continue; }
        let t = dot(f, r); if (t <= 1e-3 || t >= hit.t) { continue; }
        if (any) { let thin = f32(tris[i].c0 >> 24u) / 200.0; if (thin < 0.3) { hit.tri = i; return hit; } *through *= paint(tris[i].c0) * 0.3 * thin; if (max((*through).x, max((*through).y, (*through).z)) < 0.02) { hit.tri = i; return hit; } continue; }
        hit = Hit(t, i, u, v);
      }
    } else {
      let l = boxes[at].link; let a = into(o, inv, l, hit.t); let b = into(o, inv, l + 1u, hit.t);
      if (a < 1e29 && b < 1e29) { if (top < 43u) { todo[top] = select(l, l + 1u, a <= b); top++; } at = select(l + 1u, l, a <= b); continue; }
      if (a < 1e29) { at = l; continue; } if (b < 1e29) { at = l + 1u; continue; }
    }
    if (top == 0u) { break; } top--; at = todo[top];
  }
  return hit;
}
fn frame(n: vec3f, l: vec3f) -> vec3f { let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a; return normalize(l.x * vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x) + l.y * vec3f(b, s + n.y * n.y * a, -n.y) + l.z * n); }
fn over(n: vec3f, a: f32, b: f32) -> vec3f { let r = sqrt(a); let w = 6.2831853 * b; return frame(n, vec3f(r * cos(w), r * sin(w), sqrt(max(0.0, 1.0 - a)))); }
fn paint(c: u32) -> vec3f { let v = vec3f(f32(c & 255u), f32((c >> 8u) & 255u), f32((c >> 16u) & 255u)) / 255.0; return v * v; }
${lamps}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= q.count) { return; }
  let me = list[q.start + id.x]; let spin = mixed(me * 3u + 1u); seed = mixed(me ^ mixed(q.turn * 0x9e3779b9u + 77u));
  let n = face[me].xyz; let start = place[me].xyz + n * select(${f1(off)}, 0.0, place[me].w == 2.0); var c: array<vec3f, ${PN}>; var open = 0.0; var none = vec3f(1.0);
  ${parts.map((p, k) => p.lamps ? `{ let who = turn${k}(spin, q.turn); c[${k}] += min(lamp${k}(start, n, u32(who.x)), vec3f(${f1(made.light.most ?? 30 / p.lamps.length)})) * who.y; }` : '').join(' ')}
  let g = vec2f(fract(f32(spin & 0xffffu) / 65536.0 + f32(q.turn) * 0.7548776662), fract(f32(spin >> 16u) / 65536.0 + f32(q.turn) * 0.5698402910));
  var d = over(n, g.x, g.y); var p = start; var w = vec3f(1.0);
  for (var bounce = 0u; bounce < 7u; bounce++) {
    let h = shoot(p, d, 1e4, false, &none);
    if (h.tri == 0xffffffffu) { ${parts.map((p, k) => p.sky ? `c[${k}] += min(w * sky${k}(d), vec3f(12.0));` : '').join(' ')} if (bounce == 0u) { open = 1.0; } break; }
    if (bounce == 0u) { open = smoothstep(0.1, ${f1(made.light.open ?? 3)}, h.t); }
    let t = tris[h.tri]; var m = normalize(cross(t.e, t.f)); let thin = f32(t.c0 >> 24u) / 200.0; let inside = dot(m, d) > 0.0;
    if (inside && thin < 0.3) { break; } if (inside) { m = -m; }
    let paper = paint(t.c0) * (1.0 - h.u - h.v) + paint(t.c1) * h.u + paint(t.c2) * h.v; let at = p + d * h.t; let share = 0.42 * step(0.3, thin) * thin; let deep = paper * sqrt(paper) * 1.1; let up = at + m * ${f1(off)};
    ${parts.map((p, k) => p.sun ? `{ let k = dot(m, S${k}); if (k > 0.0) { c[${k}] += min(w * paper * (1.0 - share) * SC${k} * k * sunny${k}(up), vec3f(8.0)); } else if (share > 0.0) { c[${k}] += min(w * deep * share * 1.6 * SC${k} * -k * sunny${k}(at - m * ${f1(off)}), vec3f(8.0)); } }` : p.lamps ? `c[${k}] += min(w * paper * any${k}(up, m), vec3f(8.0));` : '').join('\n    ')}
    if (dice() < share) { w *= deep; m = -m; } else { w *= paper; }
    p = at + m * ${f1(off)}; if (bounce > 1u) { let z = max(w.x, max(w.y, w.z)); if (dice() > z) { break; } w /= z; }
    d = over(m, dice(), dice());
  }
  for (var k = 0u; k < ${PN}u; k++) { sum[me * ${PN}u + k] += vec4f(c[k], open); }
}`
const module = gpu.createShaderModule({ code: wgsl }); for (const m of (await module.getCompilationInfo()).messages) log(m.type, m.lineNum, m.message)
const pipe = await gpu.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' } }), CHUNK = 1 << 17, asks = gpu.createBuffer({ size: 256 * 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), fixed = [buffer(new Uint8Array(nodes.buffer, 0, used * 32)), buffer(tris), buffer(place), buffer(face), buffer(list), out]
const bind = Array.from({ length: 64 }, (_, i) => gpu.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [...fixed.map((b, k) => ({ binding: k, resource: { buffer: b } })), { binding: 6, resource: { buffer: asks, offset: i * 256, size: 16 } }] })), t0 = performance.now(); let slot = 0; const waiting = []
for (let turn = 0; turn < rays; turn++) {
  for (let start = 0; start < list.length; start += CHUNK) { const n = Math.min(CHUNK, list.length - start), enc = gpu.createCommandEncoder(); gpu.queue.writeBuffer(asks, slot * 256, new Uint32Array([start, n, turn, 0])); const p = enc.beginComputePass(); p.setPipeline(pipe); p.setBindGroup(0, bind[slot]); p.dispatchWorkgroups(Math.ceil(n / 64)); p.end(); gpu.queue.submit([enc.finish()]); if (++slot === 64) slot = 0; if (slot % 4 === 0) { waiting.push(gpu.queue.onSubmittedWorkDone()); if (waiting.length > 2) await waiting.shift() } }
  if (turn % 16 === 15) { log('ray', turn + 1, 'of', rays, ((performance.now() - t0) / 1000).toFixed(1) + ' s'); await new Promise(r => setTimeout(r)) }
}
await gpu.queue.onSubmittedWorkDone()
const back = gpu.createBuffer({ size: M * 16 * PN, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), enc = gpu.createCommandEncoder(); enc.copyBufferToBuffer(out, 0, back, 0, M * 16 * PN); gpu.queue.submit([enc.finish()]); await back.mapAsync(GPUMapMode.READ); const got = new Float32Array(back.getMappedRange()).slice(); for (let i = 0; i < got.length; i++) got[i] /= rays
const K = PN * 4; for (let i = 0; i < C; i++) if (place[(i * 2 + 1) * 4 + 3] < 0) for (let k = 0; k < K; k++) got[(i * 2 + 1) * K + k] = got[i * 2 * K + k]
// Calm the last grain: every corner takes a share from its neighbours on the same sheet, twice.
for (let round = 0; round < (made.light.calm ?? 2); round++) { const J = K * 2, acc = new Float32Array(C * J), n = new Float32Array(C); for (let i = 0; i < N; i++) for (let e = 0; e < 3; e++) { const a = idx[i * 3 + e], b = idx[i * 3 + (e + 1) % 3]; for (let k = 0; k < J; k++) { acc[a * J + k] += got[b * J + k]; acc[b * J + k] += got[a * J + k] } n[a]++; n[b]++ } for (let i = 0; i < C; i++) if (n[i]) for (let k = 0; k < J; k++) got[i * J + k] = got[i * J + k] * 0.45 + acc[i * J + k] / n[i] * 0.55 }
const tops = parts.map((_, k) => { const t = []; for (let i = 0; i < M; i += 41) t.push(Math.max(got[(i * PN + k) * 4], got[(i * PN + k) * 4 + 1], got[(i * PN + k) * 4 + 2])); t.sort((a, b) => a - b); return { top: Math.max(1e-3, t[Math.floor(t.length * 0.9985)] * 1.1), middle: t[t.length >> 1] } })
const files = [], where = []; let long = 0; const byte = (i, k, o, to) => { const g = (i * PN + k) * 4; for (let j = 0; j < 3; j++) to[o + j] = Math.round(Math.sqrt(Math.min(1, Math.max(0, got[g + j]) / tops[k].top)) * 255); to[o + 3] = Math.round(Math.min(1, got[g + 3]) * 255) }
for (const [name, s] of sets) { const n = s.pos.length / 3, sides = s.two ? 2 : 1, b = new Uint8Array(n * sides * K); for (let i = 0; i < n; i++) for (let e = 0; e < sides; e++) for (let k = 0; k < PN; k++) byte((s.from + i) * 2 + e, k, ((i * sides + e) * PN + k) * 4, b); where.push({ name, count: n, sides, from: long }); files.push(b); long += b.length }
{ const b = new Uint8Array(air * K); for (let i = 0; i < air; i++) for (let k = 0; k < PN; k++) byte(C * 2 + i, k, (i * PN + k) * 4, b); where.push({ name: 'air', count: air, sides: 1, from: long }); files.push(b); long += b.length }
await fetch(`/${name}.bin`, { method: 'PUT', body: new Blob(files) }); await fetch(`/${name}.json`, { method: 'PUT', body: JSON.stringify({ parts: parts.map((p, k) => ({ name: p.name, top: tops[k].top, middle: tops[k].middle, ...(p.sun ? { to: p.sun, sun: p.colour } : {}) })), sets: where, grid }) })
log(where.map(w => w.name + ' ' + w.count).join(', '), '|', parts.map((p, k) => p.name + ' top ' + tops[k].top.toFixed(2) + ' middle ' + tops[k].middle.toFixed(3)).join(', '), '| done in', ((performance.now() - t0) / 1000).toFixed(1), 's,', (long / 1e6).toFixed(1), 'MB'); globalThis.done = true
