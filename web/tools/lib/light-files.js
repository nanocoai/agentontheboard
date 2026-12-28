// Puts the worked out light into the files that the page loads (public/office/shape.js reads them): for every kind of room one for
// what is seen from far, one for what a computer shows near, one for what a phone shows near. rooms.json says what is in them.
import { packAir, packCorners } from '../../public/office/light-pack.js'
// how much each part of the light counts in a room on a usual evening, for red, green and blue (sky, sun, lamps, low sky)
const TINT = { sky: [1.4, 0.93, 1.18], sun: [1.6, 1.2, 0.85], lamps: [1.1, 0.95, 0.9], low: [0.7, 0.46, 0.67] }
// how exactly it is told: see light-pack.js. A leaf may be a little further off than a wall
export const HOW = { walls: { share: 0.014, own: 0.055 }, leaves: { share: 0.03, own: 0.08 }, air: { share: 0.03, own: 0.08, colour: 2 }, open: 6 }
// A small leaf has one light on each of its sides, not one at each corner: nobody sees the difference, and it is a third of the
// bytes. pos: the corners' places, idx: the triangles. A leaf's corners follow each other
function calmLeaves(bytes, { pos, idx }, count, parts, most) {
  const W = parts * 8, first = new Uint8Array(count + 1), out = bytes.slice(), sum = new Float64Array(W); first[count] = 1; for (let i = 0; i < idx.length;) { let low = idx[i], top = Math.max(idx[i], idx[i + 1], idx[i + 2]); i += 3; while (i < idx.length && Math.min(idx[i], idx[i + 1], idx[i + 2]) <= top) { top = Math.max(top, idx[i], idx[i + 1], idx[i + 2]); i += 3 } first[low] = 1 }
  for (let a = 0, b; a < count; a = b) {
    b = a + 1; while (!first[b]) b++; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = a; i < b; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i * 3 + k]); hi[k] = Math.max(hi[k], pos[i * 3 + k]) } if (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) > most) continue
    sum.fill(0); for (let i = a; i < b; i++) for (let k = 0; k < W; k++) { const v = bytes[i * W + k]; sum[k] += (k & 3) === 3 ? v : v * v } for (let k = 0; k < W; k++) { const v = sum[k] / (b - a); sum[k] = Math.round((k & 3) === 3 ? v : Math.sqrt(v)) } for (let i = a; i < b; i++) out.set(sum, i * W)
  } return out
}
/** parts: [{ name, top, middle }]   air: { n: [x, y, z], zones: [{ from, step }], points: for each part one picture, all zones side by side }
 *  sets: [{ kind, level, sides, count, pos, idx, bytes }]: the corners of one kind at one level, solid (1 side) or leaves (2) */
export function lightFiles({ order, parts, air, sets }, how = HOW) {
  const files = {}, kinds = {}, [X, Y, Z] = air.n, W = X * order.length, weights = parts.map(p => (TINT[p.name] ?? [1, 1, 1]).map(t => t * p.top / 65025))
  for (const kind of order) for (const what of ['far', 'near', 'phone']) {
    const own = sets.filter(s => s.kind === kind && (s.level === 0 ? 'near' : s.level === 4 ? 'phone' : 'far') === what), all = [], e = { file: `${what}/${kind}.bin`, open: how.open, sets: [] }; let at = 0; const put = b => { all.push(b); at += b.length }; if (!own.length) continue
    if (what === 'far') { const q = order.indexOf(kind); e.air = { from: 0, colour: how.air.colour }; const blocks = air.points.map(points => { const b = new Uint8Array(X * Y * 6 * Z * 4); for (let z = 0; z < Z; z++) for (let y = 0; y < Y * 6; y++) { const o = ((z * Y * 6 + y) * W + q * X) * 4; b.set(points.subarray(o, o + X * 4), (z * Y * 6 + y) * X * 4) } return b }); for (const b of packAir(blocks, X, Y * 6, Z, X, Y, { ...how.air, weights })) put(b) }
    for (const { level, sides, count, pos, idx, bytes } of own) { e.sets.push({ level, sides, count, order: idx.length, from: at }); put(packCorners(sides === 2 && how.leaves.calm !== false ? calmLeaves(bytes, { pos, idx }, count, parts.length, level === 0 || level === 4 ? 0.34 : 1.2) : bytes, count, sides, parts.length, { ...(sides === 2 ? how.leaves : how.walls), open: how.open, weights })) }
    const b = files[e.file] = new Uint8Array(at); at = 0; for (const q of all) { b.set(q, at); at += q.length } (kinds[kind] ??= {})[what] = e
  }
  files['rooms.json'] = JSON.stringify({ parts, air: { n: air.n, zones: air.zones }, order, kinds }); return files
}
