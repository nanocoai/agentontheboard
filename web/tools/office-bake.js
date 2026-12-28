// Follows light through every kind of room of the tower at once: the kinds stand side by side, each in its own zone with its
// own lamps, and the evening comes in through its glass side. A changed copy of tools/world-bake.js; what is different:
//   things that can be moved (chairs, cups) only throw shade, they are not lit here; each zone picks lamps of its own, the
//   strong ones more often; four levels of detail get their light from the finest one; every zone has its own points in the air.
//   office-bake.html?rays=128
import { lightFiles } from './lib/light-files.js'
import { ORDER, PARTS, isOut, make, piece, place as placeOf } from '/office/build.js'
import { CEIL, EDGE, MID, SEG, bench, clamp, hex, mix } from '/office/kit.js'
import { FH, KINDS } from '/office/plan.js'
const ask = new URLSearchParams(location.search), rays = +(ask.get('rays') ?? 96), WIDE = 40, zones = ORDER.length
const say = globalThis.said = [], log = (...a) => { say.push(a.join(' ')); document.getElementById('log').textContent = say.join('\n') }
globalThis.addEventListener('error', e => { log('ERROR', e.message); globalThis.failed = true }); globalThis.addEventListener('unhandledrejection', e => { log('ERROR', e.reason?.stack ?? e.reason); globalThis.failed = true })
const e = 7 * Math.PI / 180, SUNNY = [0, Math.sin(e), -Math.cos(e)], isPart = name => !!PARTS[name]
// what comes from outside: 0 above the horizon, 1 the sun after its first bounce, 2 lamps and the glow of the open middle, 3 below the horizon.
// d.z < 0: out of the glass side. d.z > 0: into the open middle (there it is dim, and warm from all the other floors).
// way: 0 a room, 1 a piece of the open middle, 2 a piece in the open air (roof, engines, launch pad)
const parts = [
  { name: 'sky', sky: 'let out = select(0.13, 1.0, d.z < 0.0); if (way == 2u) { return vec3f(select(0.0, mix(1.25, 0.75, clamp(d.y * 1.6, 0.0, 1.0)), d.y > -0.004)); } if (way == 1u) { let up = smoothstep(0.75, 0.95, d.y); return vec3f(select(0.0, 0.34, d.y > -0.03 && d.y < 0.36) + up * 0.5); } return vec3f(select(0.0, out * mix(1.25, 0.75, clamp(d.y * 1.6, 0.0, 1.0)), d.y > -0.004));' },
  { name: 'sun', sun: SUNNY, colour: [1, 1, 1], disc: 0.05 },
  { name: 'lamps', lamps: true, sky: 'if (way == 2u) { return vec3f(0.0); } if (way == 1u) { return vec3f(0.62, 0.45, 0.29) * select(0.55, 1.0, abs(d.y) < 0.4); } return select(vec3f(0.0), vec3f(0.5, 0.37, 0.25) * mix(0.75, 0.3, abs(d.y)), d.z > 0.0);' },
  { name: 'low', sky: 'if (way == 2u) { return vec3f(select(0.0, 1.0, d.y < 0.0)); } if (way == 1u) { return vec3f(select(0.0, 0.25, d.y < 0.0)); } return vec3f(select(0.0, select(0.12, 1.0, d.z < 0.0), d.y < 0.0));' }
], PN = parts.length
const dyeOf = name => { const l = (KINDS[name]?.hues ?? ['#b0a090']).map(hex), m = [0, 1, 2].map(i => l.reduce((a, c) => a + c[i], 0) / l.length); return m.map(v => v * 0.8 + 0.06) }
// sets that catch light and stand in the way; ghosts only stand in the way
const solids = [], lampList = [], table = []; let C = 0, N = 0
const addSet = (o, zone, how) => { const n = o.pos.length / 3, dyed = o.surf && dyeOf(ORDER[zone]), pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 4), { move = null, two = !!o.two } = how; for (let i = 0; i < n; i++) { let [x, y, z] = [o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]], [a, b, c] = [o.nrm[i * 3], o.nrm[i * 3 + 1], o.nrm[i * 3 + 2]]; if (move) { [x, y, z, a, b, c] = move(x, y, z, a, b, c) } pos.set([x + zone * WIDE, y, z], i * 3); nrm.set([a, b, c], i * 3); const d = dyed && Math.floor(Math.round(o.surf[i * 4] * 63) / 16) > 0; for (let k = 0; k < 3; k++) col[i * 4 + k] = o.col[i * 4 + k] * (d ? dyed[k] : 1) } solids.push({ ...how, zone, two, n, pos, nrm, col, idx: o.idx, more: o.more, from: C }); C += n; N += o.idx.length / 3 }
const T0 = performance.now(), rooms = ORDER.map(name => make(name, 0))
const hallLamp = make('walk0', 3).info.lamps[0], bridgeLamp = make('bridge', 3).info.lamps[0], shaftLamp = make('shaft', 3).info.lamps[0]
rooms.forEach((r, zone) => {
  const { name, info } = r, turnedBy = (l, t, y) => { const c = Math.cos(t), s = Math.sin(t), x = l.at[0], w = l.at[2] - MID; return { ...l, at: [x * c + w * s, l.at[1] + y, MID - x * s + w * c] } }, mine = isPart(name) ? [] : [...info.lamps]
  const around = (from, skip = []) => { for (let i = 0; i < 12; i++) if (!skip.includes(i)) for (const l of from) mine.push(turnedBy(l, i * SEG, 0)) }, lampsOf = n => rooms[placeOf(n)].info.lamps
  if (isOut(name)) { if (name === 'dome') { mine.push(...info.lamps); around(lampsOf('roof0').slice(0, 1)) } else if (name === 'foot') around(info.lamps); else if (name === 'stand') { around(info.lamps); around(lampsOf('foot')) } else { mine.push(...info.lamps, ...lampsOf('dome')); around(lampsOf('roof0').slice(0, 2), [0]) } }
  else if (name === 'pit') { mine.push(...info.lamps); for (let f = 0; f < 2; f++) for (let i = 0; i < 12; i++) mine.push(turnedBy(hallLamp, i * SEG, f * FH)) }
  else if (isPart(name)) for (let f = -2; f <= 2; f++) { for (let i = 0; i < 12; i++) mine.push(turnedBy(hallLamp, i * SEG, f * FH)); mine.push(turnedBy(bridgeLamp, (f * 5 + (name === 'bridge' ? 0 : 3)) * SEG, f * FH), turnedBy(shaftLamp, 0, f * FH)) } else for (let i = 0; i < KINDS[name].size + 2; i++) mine.push(turnedBy(hallLamp, (i - (KINDS[name].size + 1) / 2) * SEG, 0))
  table.push([lampList.length, mine.length]); lampList.push(...mine.map(l => ({ ...l, at: [l.at[0] + zone * WIDE, l.at[1], l.at[2]] })))
  if (r.S.pos.length) addSet(r.S, zone, { name, leaf: 0, lit: true }); if (r.G.pos.length) addSet(r.G, zone, { name, leaf: 1, lit: true, two: true })
  for (const q of info.props) { if (q.hang) continue; const g = piece(q.what, 1).S, c = Math.cos(q.turn), s = Math.sin(q.turn); addSet(g, zone, { name: q.what, ghost: true, move: (x, y, z, a, b, d) => [x * c + z * s + q.x, y + q.y, -x * s + z * c + q.z, a * c + d * s, b, -a * s + d * c] }) }
  const spin = t => { const c = Math.cos(t), s = Math.sin(t); return (x, y, z, a, b, d) => { const w = z - MID; return [x * c + w * s, y, MID - x * s + w * c, a * c + d * s, b, -a * s + d * c] } }, up = (f, y) => (...a) => { const o = f(...a); o[1] += y; return o }
  const stands = (n, i, f = 0, level = 2) => { const w = make(n, level), m = up(spin(i * SEG), f * FH); if (w.S.pos.length) addSet(w.S, zone, { ghost: true, move: m }); if (w.G.pos.length) addSet(w.G, zone, { ghost: true, two: true, move: m }) }, ring = [...Array(12).keys()], roofs = i => stands('roof' + [0, 1, 0, 1, 2, 0, 3, 1, 0, 1, 0, 1][i], i)
  if (isOut(name) || name === 'pit') { if (name.startsWith('roof')) { ring.slice(1).forEach(roofs); stands('dome', 0) } else if (name === 'dome') ring.forEach(roofs); else if (name === 'foot' || name === 'stand') { for (const n of ['foot', 'stand']) for (const i of ring) if (i || n !== name) stands(n, i); stands('pit', 0) } else { for (let f = 0; f < 3; f++) { for (const i of ring) stands('walk' + (i + f) % 3, i, f); stands('shaft', 0, f) } stands('bridge', 0) } }
  else if (isPart(name)) { for (let i = 0; i < 12; i++) for (let f = -3; f <= 3; f++) { const ring = name.startsWith('walk') || name === 'gate'; if (ring && !f && !i) continue; const w = make('walk' + (i + f + 30) % 3, f || !ring ? 2 : 1), m = up(spin(i * SEG), f * FH); addSet(w.S, zone, { ghost: true, move: m }); if (w.G.pos.length) addSet(w.G, zone, { ghost: true, two: true, move: m }) } for (let f = -3; f <= 3; f++) { if (name !== 'bridge' || f) addSet(make('bridge', 1).S, zone, { ghost: true, move: up(spin((f * 5 + (name === 'bridge' ? 0 : 3)) * SEG), f * FH) }); if (name !== 'shaft' || f) addSet(make('shaft', 2).S, zone, { ghost: true, move: up(spin(0), f * FH) }) } }
  else { const h = KINDS[name].size; for (let i = 0; i < h + 2; i++) for (const f of [0, 1]) { const w = make('walk' + i % 3, 2), m = up(spin((i - (h + 1) / 2) * SEG), f * FH); addSet(w.S, zone, { ghost: true, move: m }); if (w.G.pos.length) addSet(w.G, zone, { ghost: true, two: true, move: m }) } }
})
log('made', rooms.length, 'kinds,', solids.length, 'sets,', C, 'corners,', N, 'triangles in', ((performance.now() - T0) / 1000).toFixed(1), 's')
const pos = new Float32Array(C * 3), nrm = new Float32Array(C * 3), col = new Float32Array(C * 4), thin = new Float32Array(C), two = new Uint8Array(C), lit = new Uint8Array(C), idx = new Uint32Array(N * 3); { let t = 0; for (const s of solids) { pos.set(s.pos, s.from * 3); nrm.set(s.nrm, s.from * 3); col.set(s.col, s.from * 4); if (s.two) for (let i = 0; i < s.n; i++) { thin[s.from + i] = s.more[i * 4]; two[s.from + i] = 1 } if (s.lit) lit.fill(1, s.from, s.from + s.n); for (let i = 0; i < s.idx.length; i++) idx[t + i] = s.idx[i] + s.from; t += s.idx.length } }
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
// ---- who catches light: every corner of the kinds, both sides of leaves, and points in the air of every zone
const AIR = [20, 6, 16], boxOf = name => isPart(name) ? { from: [-6.3, -0.45, MID - 6.3], to: [6.3, 3.75, MID + 6.3] } : { from: [-(KINDS[name].size === 2 ? 7.5 : 3.75), 0.12, -4.25], to: [KINDS[name].size === 2 ? 7.5 : 3.75, 3.4, 5.4] }, boxes3 = ORDER.map(boxOf).map(b => ({ from: b.from, step: b.from.map((v, i) => (b.to[i] - v) / (AIR[i] - 1)) }))
const perZone = AIR[0] * AIR[1] * AIR[2] * 6, air = perZone * zones, M = C * 2 + air, place = new Float32Array(M * 4), face = new Float32Array(M * 4), off = 0.012
for (let i = 0; i < C; i++) for (let s = 0; s < 2; s++) { const o = (i * 2 + s) * 4; for (let k = 0; k < 3; k++) { place[o + k] = pos[i * 3 + k]; face[o + k] = nrm[i * 3 + k] * (s ? -1 : 1) } place[o + 3] = !lit[i] || s && !(two[i] && thin[i] >= 0.3) ? -1 : 0 }
{ let at = C * 2; for (let q = 0; q < zones; q++) for (let y = 0; y < AIR[1]; y++) for (let z = 0; z < AIR[2]; z++) for (let x = 0; x < AIR[0]; x++) for (let d = 0; d < 6; d++, at++) { const b = boxes3[q]; place.set([b.from[0] + x * b.step[0] + q * WIDE, b.from[1] + y * b.step[1], b.from[2] + z * b.step[2], 2], at * 4); face[at * 4 + (d >> 1)] = d & 1 ? -1 : 1 } }
const some = []; for (let i = 0; i < M; i++) if (place[i * 4 + 3] >= 0) some.push(i)
const list = Uint32Array.from(some); log(C, 'corners,', list.length, 'places that catch light,', lampList.length, 'lamps')
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), L = adapter.limits, gpu = await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: L.maxStorageBufferBindingSize, maxBufferSize: L.maxBufferSize, maxStorageBuffersPerShaderStage: Math.min(10, L.maxStorageBuffersPerShaderStage) } })
gpu.addEventListener('uncapturederror', e => { log('ERROR', e.error.message.slice(0, 900)); globalThis.failed = true })
const buffer = data => { const b = gpu.createBuffer({ size: Math.max(16, data.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); gpu.queue.writeBuffer(b, 0, data); return b }, unit = v => { const l = Math.hypot(...v); return v.map(x => x / l) }
const out = gpu.createBuffer({ size: M * 16 * PN, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), f1 = x => Number(x).toFixed(6), f3 = a => `vec3f(${a.map(f1).join(',')})`
const lampData = new Float32Array(lampList.length * 8); lampList.forEach((l, i) => lampData.set([...l.at, l.size ?? 0.05, ...l.colour.map(c => c * (l.power ?? 1)), 0], i * 8)); const tableData = new Uint32Array(zones * 2); table.forEach((t, i) => tableData.set(t, i * 2))
const lamps = parts.map((p, k) => (p.lamps ? `
fn lamp${k}(p: vec3f, n: vec3f) -> vec3f {
  let z = u32(clamp(floor(p.x / ${f1(WIDE)} + 0.5), 0.0, ${f1(zones - 1)})); let a = zone[z].x; let m = zone[z].y; var sum = 0.0; var pick = 0xffffffffu; var mine = 0.0; var way = vec3f(0.0); var far = 0.0;
  for (var i = a; i < a + m; i++) { let L = glow[i]; let q = L.at.xyz + (vec3f(dice(), dice(), dice()) * 2.0 - 1.0) * L.at.w; let d = q - p; let r = length(d); let c = dot(n, d) / r; if (c <= 0.0) { continue; } let w = c / max(r * r, 0.04) * dot(L.hue.xyz, vec3f(0.33)); sum += w; if (dice() * sum < w) { pick = i; mine = w; way = d / r; far = r; } }
  if (pick == 0xffffffffu) { return vec3f(0.0); } var t = vec3f(1.0); let h = shoot(p, way, far - 0.02 - glow[pick].at.w, true, &t); if (h.tri != 0xffffffffu) { return vec3f(0.0); }
  return glow[pick].hue.xyz * t * max(dot(n, way), 0.0) / max(far * far, 0.04) * sum / mine; }` : '') + (p.sun ? `
const S${k} = ${f3(unit(p.sun))}; const SC${k} = ${f3(p.colour)};
fn sunny${k}(p: vec3f) -> vec3f { let r = sqrt(dice()) * ${f1(p.disc ?? 0.02)}; let w = 6.2831853 * dice(); var t = vec3f(1.0); let h = shoot(p, frame(S${k}, vec3f(r * cos(w), r * sin(w), 1.0)), 300.0, true, &t); return select(vec3f(0.0), t, h.tri == 0xffffffffu); }` : '') + (p.sky ? `
fn sky${k}(d: vec3f, way: u32) -> vec3f { ${p.sky} }` : '')).join('\n')
const wgsl = /* wgsl */`
struct Box { lo: vec3f, link: u32, hi: vec3f, count: u32 }
struct Tri { a: vec3f, c0: u32, e: vec3f, c1: u32, f: vec3f, c2: u32 }
struct Ask { start: u32, count: u32, turn: u32, none: u32 }
struct Lamp { at: vec4f, hue: vec4f }
@group(0) @binding(7) var<storage, read> glow: array<Lamp>;
@group(0) @binding(8) var<storage, read> zone: array<vec2u>;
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
  let n = face[me].xyz; let start = place[me].xyz + n * select(${f1(off)}, 0.0, place[me].w == 2.0); var c: array<vec3f, ${PN}>; var open = 0.0; var none = vec3f(1.0); let way = select(0u, 1u, place[me].x > ${f1(placeOf('walk0') * WIDE - WIDE / 2)}) + select(0u, 1u, place[me].x > ${f1(placeOf('dome') * WIDE - WIDE / 2)});
  ${parts.map((p, k) => p.lamps ? `c[${k}] += min(lamp${k}(start, n), vec3f(30.0));` : '').join(' ')}
  let g = vec2f(fract(f32(spin & 0xffffu) / 65536.0 + f32(q.turn) * 0.7548776662), fract(f32(spin >> 16u) / 65536.0 + f32(q.turn) * 0.5698402910));
  var d = over(n, g.x, g.y); var p = start; var w = vec3f(1.0);
  for (var bounce = 0u; bounce < 7u; bounce++) {
    let h = shoot(p, d, 1e4, false, &none);
    if (h.tri == 0xffffffffu) { ${parts.map((p, k) => p.sky ? `c[${k}] += min(w * sky${k}(d, way), vec3f(12.0));` : '').join(' ')} if (bounce == 0u) { open = 1.0; } break; }
    if (bounce == 0u) { open = smoothstep(0.1, ${f1(3)}, h.t); }
    let t = tris[h.tri]; var m = normalize(cross(t.e, t.f)); let thin = f32(t.c0 >> 24u) / 200.0; let inside = dot(m, d) > 0.0;
    if (inside && thin < 0.3) { break; } if (inside) { m = -m; }
    let paper = paint(t.c0) * (1.0 - h.u - h.v) + paint(t.c1) * h.u + paint(t.c2) * h.v; let at = p + d * h.t; let share = 0.42 * step(0.3, thin) * thin; let deep = paper * sqrt(paper) * 1.1; let up = at + m * ${f1(off)};
    ${parts.map((p, k) => p.sun ? `{ let k = dot(m, S${k}); if (k > 0.0) { c[${k}] += min(w * paper * (1.0 - share) * SC${k} * k * sunny${k}(up), vec3f(8.0)); } else if (share > 0.0) { c[${k}] += min(w * deep * share * 1.6 * SC${k} * -k * sunny${k}(at - m * ${f1(off)}), vec3f(8.0)); } }` : p.lamps ? `c[${k}] += min(w * paper * lamp${k}(up, m), vec3f(8.0));` : '').join('\n    ')}
    if (dice() < share) { w *= deep; m = -m; } else { w *= paper; }
    p = at + m * ${f1(off)}; if (bounce > 1u) { let z = max(w.x, max(w.y, w.z)); if (dice() > z) { break; } w /= z; }
    d = over(m, dice(), dice());
  }
  for (var k = 0u; k < ${PN}u; k++) { sum[me * ${PN}u + k] += vec4f(c[k], open); }
}`
const lampBuffer = buffer(lampData), tableBuffer = buffer(tableData)
const module = gpu.createShaderModule({ code: wgsl }); for (const m of (await module.getCompilationInfo()).messages) log(m.type, m.lineNum, m.message)
const pipe = await gpu.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' } }), CHUNK = 1 << 17, asks = gpu.createBuffer({ size: 256 * 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), fixed = [buffer(new Uint8Array(nodes.buffer, 0, used * 32)), buffer(tris), buffer(place), buffer(face), buffer(list), out]
const bind = Array.from({ length: 64 }, (_, i) => gpu.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [...fixed.map((b, k) => ({ binding: k, resource: { buffer: b } })), { binding: 6, resource: { buffer: asks, offset: i * 256, size: 16 } }, { binding: 7, resource: { buffer: lampBuffer } }, { binding: 8, resource: { buffer: tableBuffer } }] })), t0 = performance.now(); let slot = 0; const waiting = []
for (let turn = 0; turn < rays; turn++) {
  for (let start = 0; start < list.length; start += CHUNK) { const n = Math.min(CHUNK, list.length - start), enc = gpu.createCommandEncoder(); gpu.queue.writeBuffer(asks, slot * 256, new Uint32Array([start, n, turn, 0])); const p = enc.beginComputePass(); p.setPipeline(pipe); p.setBindGroup(0, bind[slot]); p.dispatchWorkgroups(Math.ceil(n / 64)); p.end(); gpu.queue.submit([enc.finish()]); if (++slot === 64) slot = 0; if (slot % 4 === 0) { waiting.push(gpu.queue.onSubmittedWorkDone()); if (waiting.length > 2) await waiting.shift() } }
  if (turn % 16 === 15) { log('ray', turn + 1, 'of', rays, ((performance.now() - t0) / 1000).toFixed(1) + ' s'); await new Promise(r => setTimeout(r)) }
}
await gpu.queue.onSubmittedWorkDone()
const back = gpu.createBuffer({ size: M * 16 * PN, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), enc = gpu.createCommandEncoder(); enc.copyBufferToBuffer(out, 0, back, 0, M * 16 * PN); gpu.queue.submit([enc.finish()]); await back.mapAsync(GPUMapMode.READ); const got = new Float32Array(back.getMappedRange()).slice(); for (let i = 0; i < got.length; i++) got[i] /= rays
const K = PN * 4; for (let i = 0; i < C; i++) if (place[(i * 2 + 1) * 4 + 3] < 0) for (let k = 0; k < K; k++) got[(i * 2 + 1) * K + k] = got[i * 2 * K + k]
// Calm the last grain: every corner takes a share from its neighbours on the same sheet, twice.
for (let round = 0; round < 2; round++) { const J = K * 2, acc = new Float32Array(C * J), n = new Float32Array(C); for (let i = 0; i < N; i++) { if (!lit[idx[i * 3]]) continue; for (let e = 0; e < 3; e++) { const a = idx[i * 3 + e], b = idx[i * 3 + (e + 1) % 3]; for (let k = 0; k < J; k++) { acc[a * J + k] += got[b * J + k]; acc[b * J + k] += got[a * J + k] } n[a]++; n[b]++ } } for (let i = 0; i < C; i++) if (n[i]) for (let k = 0; k < J; k++) got[i * J + k] = got[i * J + k] * 0.45 + acc[i * J + k] / n[i] * 0.55 }
// how bright 255 is, for each part of the light. Lamps: right beside a bulb it is fifty times brighter than anywhere else, and all that is white on the screen anyway; with that at the top the dark ceilings had steps
const tops = parts.map((_, k) => { const t = []; for (let i = 0; i < M; i += 7) if (place[i * 4 + 3] >= 0) t.push(Math.max(got[(i * PN + k) * 4], got[(i * PN + k) * 4 + 1], got[(i * PN + k) * 4 + 2])); t.sort((a, b) => a - b); return { top: Math.min(parts[k].lamps ? 9 : Infinity, Math.max(1e-3, t[Math.floor(t.length * 0.9985)] * 1.1)), middle: t[t.length >> 1] } })
const byte = (g, k, o, to) => { for (let j = 0; j < 3; j++) to[o + j] = Math.round(Math.sqrt(Math.min(1, Math.max(0, g[k * 4 + j]) / tops[k].top)) * 255); to[o + 3] = Math.round(Math.min(1, g[k * 4 + 3]) * 255) }
// what goes into the files (lib/light-files.js): the light at the corners of every kind and level, and in the air
const sets = [], points = []
const areas = new Float32Array(C); for (let i = 0; i < N; i++) { const [a, b, c] = [idx[i * 3], idx[i * 3 + 1], idx[i * 3 + 2]], q = [0, 1, 2].map(k => pos[b * 3 + k] - pos[a * 3 + k]), r = [0, 1, 2].map(k => pos[c * 3 + k] - pos[a * 3 + k]), s = Math.hypot(q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]) / 6; areas[a] += s; areas[b] += s; areas[c] += s }
for (const s of solids) {
  if (!s.lit) continue; const sides = s.two ? 2 : 1, b = new Uint8Array(s.n * sides * K); for (let i = 0; i < s.n; i++) for (let e = 0; e < sides; e++) { const g = got.subarray(((s.from + i) * 2 + e) * K, ((s.from + i) * 2 + e) * K + K); for (let k = 0; k < PN; k++) byte(g, k, ((i * sides + e) * PN + k) * 4, b) } sets.push({ kind: s.name, level: 0, sides, count: s.n, pos: s.pos, idx: s.idx, bytes: b })
  // the coarser levels ask the finest one: near corners that look the same way, by their share of the surface
  for (const level of [1, 2, 3, 4]) {
    const m = make(s.name, level), o = s.leaf ? m.G : m.S, n = o.pos.length / 3; if (!n) continue; const cell = [0, 0.16, 0.4, 0.8, 0.12][level], grid = new Map(), key = (x, y, z) => (x + 64) * 262144 + (y + 64) * 512 + z + 256, out = new Uint8Array(n * sides * K), g = new Float32Array(K)
    for (let i = 0; i < s.n; i++) { const q = key(Math.floor((s.pos[i * 3] - s.zone * WIDE) / cell), Math.floor(s.pos[i * 3 + 1] / cell), Math.floor(s.pos[i * 3 + 2] / cell)); let l = grid.get(q); if (!l) grid.set(q, l = []); l.push(i) }
    for (let i = 0; i < n; i++) for (let e = 0; e < sides; e++) {
      const p = [o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]], w = e ? -1 : 1, d = [o.nrm[i * 3] * w, o.nrm[i * 3 + 1] * w, o.nrm[i * 3 + 2] * w]; let sum = 0, best = 0; g.fill(0)
      for (let r = 1; r <= 4 && !sum; r++) { const c = p.map(v => Math.floor(v / cell)), R = cell * r; for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) { const l = grid.get(key(c[0] + x, c[1] + y, c[2] + z)); if (!l) continue; for (const j of l) { const dx = s.pos[j * 3] - s.zone * WIDE - p[0], dy = s.pos[j * 3 + 1] - p[1], dz = s.pos[j * 3 + 2] - p[2], q = dx * dx + dy * dy + dz * dz; if (q > R * R) continue; const f = s.nrm[j * 3] * d[0] + s.nrm[j * 3 + 1] * d[1] + s.nrm[j * 3 + 2] * d[2], side = s.two && f < 0 ? 1 : 0, u = s.two ? Math.abs(f) : f; if (u <= 0.15) continue; const h = u * u * Math.exp(-q / (R * R) * 3) * (areas[s.from + j] + 1e-5), at = ((s.from + j) * 2 + side) * K; for (let k = 0; k < K; k++) g[k] += got[at + k] * h; sum += h } } }
      if (sum) for (let k = 0; k < K; k++) g[k] /= sum; for (let k = 0; k < PN; k++) byte(g, k, ((i * sides + e) * PN + k) * 4, out)
    }
    sets.push({ kind: s.name, level, sides, count: n, pos: o.pos, idx: o.idx, bytes: out })
  }
}
// a point in the air that lies inside a step, a table or a wall sees nothing at all: it takes the light of the open points around it
let buried = 0; for (let q = 0; q < zones; q++) {
  const [X, Y, Z] = AIR, at = (x, y, z) => C * 2 + q * perZone + ((y * Z + z) * X + x) * 6, all = []; for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) { let s = 0; for (let j = at(x, y, z) * K, e = j + 6 * K; j < e; j++) s += got[j]; all.push(s) }
  const middle = all.slice().sort((a, b) => a - b)[all.length >> 1], n = (x, y, z) => (y * Z + z) * X + x, good = new Uint8Array(all.length)
  // much darker than the points around it: inside a chair, or right against something
  for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) { const l = []; for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) { const i = x + a, j = y + b, k = z + c; if ((a || b || c) && i >= 0 && j >= 0 && k >= 0 && i < X && j < Y && k < Z) l.push(all[n(i, j, k)]) } l.sort((p, q) => p - q); good[n(x, y, z)] = all[n(x, y, z)] > Math.max(middle * 0.09, l[Math.floor(l.length * 0.6)] * 0.55) ? 1 : 0 }
  for (let round = 0; round < 6; round++) { const now = good.slice(); for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) { if (now[n(x, y, z)]) continue; const sum = new Float32Array(6 * K); let w = 0; for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) { const i = x + a, j = y + b, l = z + c; if (i < 0 || j < 0 || l < 0 || i >= X || j >= Y || l >= Z || !now[n(i, j, l)]) continue; const h = 1 / (a * a + b * b + c * c), o = at(i, j, l) * K; for (let k = 0; k < 6 * K; k++) sum[k] += got[o + k] * h; w += h } if (!w) continue; for (let k = 0, o = at(x, y, z) * K; k < 6 * K; k++) got[o + k] = sum[k] / w; good[n(x, y, z)] = 1; buried++ } }
}
log(buried, 'points of the air were inside something')
// Calmer air: each point takes a part from its neighbours in the same room that look the same way.
{ const [X, Y, Z] = AIR, one = 6 * K, was = new Float32Array(perZone * K); for (let q = 0; q < zones; q++) { const o = (C * 2 + q * perZone) * K, at = (x, y, z) => ((y * Z + z) * X + x) * one; was.set(got.subarray(o, o + was.length)); for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) { const me = at(x, y, z), near = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter(([a, b, c]) => x + a >= 0 && x + a < X && y + b >= 0 && y + b < Y && z + c >= 0 && z + c < Z).map(([a, b, c]) => at(x + a, y + b, z + c)); for (let k = 0; k < one; k++) { let sum = was[me + k] * 6; for (const n of near) sum += was[n + k]; got[o + me + k] = sum / (6 + near.length) } } } }
// points in the air, one picture for each part: all zones side by side
for (let k = 0; k < PN; k++) { const W = AIR[0] * zones, H = AIR[1] * 6, b = new Uint8Array(W * H * AIR[2] * 4); for (let q = 0; q < zones; q++) for (let y = 0; y < AIR[1]; y++) for (let z = 0; z < AIR[2]; z++) for (let x = 0; x < AIR[0]; x++) for (let d = 0; d < 6; d++) { const i = C * 2 + q * perZone + (((y * AIR[2] + z) * AIR[0] + x) * 6 + d), g = got.subarray(i * K, i * K + K), t = new Uint8Array(4), o = ((z * H + y + d * AIR[1]) * W + q * AIR[0] + x) * 4; byte(g, k, 0, t); b.set(t, o) } points.push(b) }
const files = lightFiles({ order: ORDER, parts: parts.map((p, k) => ({ name: p.name, top: tops[k].top, middle: tops[k].middle })), air: { n: AIR, zones: boxes3, points }, sets }), long = Object.values(files).reduce((a, b) => a + b.length, 0)
for (const [name, b] of Object.entries(files)) await fetch(`/light/${name}`, { method: 'PUT', body: typeof b === 'string' ? b : new Blob([b]) })
log(parts.map((p, k) => p.name + ' top ' + tops[k].top.toFixed(2) + ' middle ' + tops[k].middle.toFixed(3)).join(', '), '| done in', ((performance.now() - T0) / 1000).toFixed(1), 's,', Object.keys(files).length, 'files,', (long / 1e6).toFixed(1), 'MB'); globalThis.done = true
