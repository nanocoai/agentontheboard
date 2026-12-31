// SPDX-License-Identifier: Apache-2.0
// Where things stand in a room of one's own. The office keeps only [thing, x, z, turn] (quarter metres, eighths of a turn); how high something stands, and that
// pictures hang on a wall, follows from what is around it, the same for everybody who looks. Pure numbers: test/home-plan.test.mjs
const { abs, cos, floor, hypot, max, min, PI, round, sign, sin } = Math
export const Q = 0.25
// what a new room is like (the office says the same: server/catalog/default.yaml)
export const NEW = { wall: 'own', floor: 'own', readme: 'There is no place like 127.0.0.1', things: [['box-desk', 16, 11, 0], ['folding-chair', 16, 8, 0], ['todo', 21, 0, 0]] }
// where a place in the room is, seen from a thing that stands there turned
export const into = (p, x, z) => { const c = cos(p.turn), s = sin(p.turn), a = x - p.at[0], b = z - p.at[2]; return [a * c - b * s, a * s + b * c] }
// what a small thing stands on: the highest top that is under its middle. (0: the floor)
export function under(p, others) { let y = 0; for (const o of others) { if (o === p || o.small) continue; const tops = o.thing.head.tops; if (!tops) continue; const [x, z] = into(o, p.at[0], p.at[2]); for (const [x0, z0, x1, z1, h] of tops) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) y = max(y, h + o.at[1]) } return y }
// on: 'wall' (it hangs), 'small' (it stands on what is there), 'flat' (a rug), or nothing: on the floor
export function stand(all, { walls = true } = {}) { for (const p of all) { p.small = p.on === 'small'; if (!p.held) p.at[1] = p.on === 'wall' ? 0 : 0 } for (const p of all) if (p.small && !p.held) p.at[1] = under(p, all); void walls }
// the nearest wall for something that hangs: [x, z, turn] in quarters. The Cloud has none: there it hangs at the back
export function toWall(x, z, { wide, deep, walls }, half = 0) { const X = wide / Q, Z = deep / Q, w = half / Q, back = [min(X - w, max(w, x)), 0, 0], left = [0, min(Z - w, max(w, z)), 2]; return !walls || z <= x ? back.map(round) : left.map(round) }
// how far a thing reaches to each side of its middle once it is turned (eighths), in metres: [left, right, back, front]
export function around({ lo, hi }, turn = 0) { const c = cos(turn * PI / 4), s = sin(turn * PI / 4), l = [lo[0], hi[0]].flatMap(x => [lo[2], hi[2]].map(z => [x * c + z * s, z * c - x * s])), X = l.map(p => p[0]), Z = l.map(p => p[1]); return [-min(...X), max(...X), -min(...Z), max(...Z)] }
// inside the room, on the grid: all of it, up to the walls at the back and at the left and up to the edge of the open sides. (Something larger than the room stands against the wall)
export function inside(x, z, { wide, deep }, box = null) { const [l, r, b, f] = box ?? [0, 0, 0, 0], steps = v => Math.ceil(v / Q - 0.3), at = (v, lo, hi, all) => { const from = min(all, steps(lo)); return min(max(from, all - steps(hi)), max(from, round(v))) }; return [at(x, l, r, wide / Q), at(z, b, f, deep / Q)] }
// Somebody's furniture in my room: what I own of it, on the same places (closer together when my room is smaller), and what is missing. things: the shop's list
export function fork(theirs, { from, to, owns, things }) {
  const kx = min(1, to.wide / from.wide), kz = min(1, to.deep / from.deep), mine = [], gone = new Set(); for (const [id, x, z, turn] of theirs.things) { if (!owns(id)) { gone.add(id); continue } if (mine.length < to.things) mine.push([id, min(to.wide / Q - 1, max(0, round(x * kx))), min(to.deep / Q - 1, max(0, round(z * kz))), turn]) }
  const missing = [...gone].map(id => things.find(t => t.id === id)).filter(Boolean).sort((a, b) => a.price - b.price); return { wall: theirs.wall, floor: theirs.floor, things: mine, missing, cost: missing.reduce((s, t) => s + (t.locked ? 0 : t.price), 0), locked: missing.filter(t => t.locked).length }
}
// Where the box stands of a thing that is still being put together (kits.js): at one of its corners, the front right one first, where there is room for it. R: half of its width with
// its flaps open. In metres
export function corner(p, others, { wide, deep }, R = 0.5) {
  const [l, r, b, f] = around(p.thing, p.q[2]), X = p.q[0] * Q, Z = p.q[1] * Q; let best = [X, Z], most = -1e9
  for (const [x, z] of [[r + R, f * 0.7], [r * 0.6, f + R], [-l * 0.6, f + R], [-l - R, f * 0.7], [r + R, -b * 0.6], [-l - R, -b * 0.6], [0, -b - R]]) {
    const a = X + x, c = Z + z; let free = min(a - R, wide - R - a, c - R, deep - R - c); for (const o of others) { if (o === p || o.of === p || o.gone || o.over || o.on === 'wall' || o.on === 'flat' || o.at[1] > 0.3) continue; const [ol, or, ob, of] = around(o.thing, o.q?.[2]), [ox, oz] = o.q ? [o.q[0] * Q, o.q[1] * Q] : [o.at[0], o.at[2]]; free = min(free, max(ox - ol - a, a - ox - or, oz - ob - c, c - oz - of) - R * 0.9) }
    if (free > 0) return [a, c]; if (free > most) { most = free; best = [min(wide - R, max(R, a)), min(deep - R, max(R, c))] }
  } return best
}
export const formOf = p => [p.id, ...p.q]
// two lists of furniture that become one another: which piece stays (moves), which goes, which is new. pieces: { id, q }, want: [[id, x, z, turn]]
export function change(pieces, want) {
  const left = [...pieces], stay = [], fresh = []; const same = (p, w) => p.id === w[0] && p.q[0] === w[1] && p.q[1] === w[2] && p.q[2] === w[3], later = []
  for (const w of want) { const i = left.findIndex(p => same(p, w)); if (i >= 0) stay.push([left.splice(i, 1)[0], w]); else later.push(w) }
  for (const w of later) { let best = -1, far = 1e9; left.forEach((p, i) => { if (p.id !== w[0]) return; const d = hypot(p.q[0] - w[1], p.q[1] - w[2]) + abs(p.q[2] - w[3]) * 0.1; if (d < far) { far = d; best = i } }); if (best >= 0) stay.push([left.splice(best, 1)[0], w]); else fresh.push(w) } return { stay, fresh, gone: left }
}
// ---- the containers of everybody in the garden beside the house (yard.js): where each of n stands, the first one on top of them all. [x, layer, z, turn] in metres, from the
// middle of the stack: full rows of two, then one across the joint when there is one over, and on top the best one, turned to whoever looks
export const LONG = 5.2
const LEAN = [[0.1, 0, 0.012], [-0.16, 0.12, -0.02], [0.2, -0.08, 0.018], [-0.06, 0.06, -0.012]]
export function stack(n) {
  if (n < 1) return []; const lean = i => LEAN[i % 4]
  const rows = floor((n - 1) / 2), across = n % 2 ? 0 : 1, l = [n === 1 ? [0, 0, 0, -0.16] : [across ? 0.35 : -1.5, rows + across, 0.15, -0.44]]; if (across) l.push([-0.45, rows, 0, 0.035])
  for (let r = rows - 1; r >= 0; r--) for (const s of [-1, 1]) { const [x, z, t] = lean(r * 2 + (s + 1) / 2); l.push([s * (LONG / 2 + 0.24) + x * 0.6, r, z, t]) } return l
}
// or in one low row before the house, on both sides of its path, which stays free: the first one at the path
const PATH = 2.2
export const ROW = [1, -1, 2, -2, 3, -3, 4, 5].map((k, i) => [sign(k) * (PATH + 0.15 + LONG / 2 + (abs(k) - 1) * (LONG + 0.14)), 0, LEAN[i % 4][1] * 1.5, LEAN[i % 4][2] * 1.4])
