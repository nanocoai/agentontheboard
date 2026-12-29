// SPDX-License-Identifier: Apache-2.0
// The same shapes with few triangles, for phones. A tool (tools/padel-thin.mjs) chooses two lists of triangles or more over the same corners:
// the first for the eye, the last for what is far away, small or blurred: the picture in a glass floor, a shadow. All lists of a shape lie
// in one index, one behind the other, and just before each drawing the shape is told which part of it counts.
//   keep(S, lists)               a set of craft.js with only the corners that the lists name. S.levels: where each list lies
//   mesh.onBeforeRender = soft   the first list for the eye, the last one for a camera that says `soft`
//   net(o, sides, rows, by)      the triangles of a net of corners that begins at corner o and has `sides` + 1 of them in each row: between
//                                these rows only, and at every by-th side (rows the other way round: the triangles look to the other side)
//   dome([3, 20], [2, 10])       the half of a ball that looks along z, for a ball that turns to the eye: rings and sides of each list
const WIDE = { pos: 3, nrm: 3, col: 4, uv: 2, surf: 4, grow: 4, more: 4 }
export const soft = (_, __, camera, g) => { const [from, many] = camera.soft ? g.levels.at(-1) : g.levels[0]; g.setDrawRange(from, many) }
// the corners that these lists name, in their old order
export function named(n, lists) { const on = new Uint8Array(n); for (const l of lists) for (const v of l) on[v] = 1; let k = 0; for (const x of on) k += x; const all = new Uint32Array(k); for (let i = 0, j = 0; i < n; i++) if (on[i]) all[j++] = i; return all }
// lists one behind the other, and where each lies. to: the new number of each corner
export function chain(lists, to = null) { const idx = new Uint32Array(lists.reduce((n, l) => n + l.length, 0)), levels = []; let at = 0; for (const l of lists) { levels.push([at, l.length]); for (const v of l) idx[at++] = to ? to[v] : v } return { idx, levels } }
export function keep(S, lists) {
  const from = named(S.pos.length / 3, lists), to = new Uint32Array(S.pos.length / 3); from.forEach((v, i) => { to[v] = i }); const out = { ...S, ...chain(lists, to) }
  for (const [k, w] of Object.entries(WIDE)) if (S[k]) { const a = out[k] = new Float32Array(from.length * w), b = S[k]; for (let i = 0; i < from.length; i++) for (let c = 0; c < w; c++) a[i * w + c] = b[from[i] * w + c] } return out
}
export function net(o, sides, rows, by = 1) { const l = []; for (let r = 1; r < rows.length; r++) for (let j = 0; j < sides; j += by) { const a = o + rows[r - 1] * (sides + 1) + j, b = o + rows[r] * (sides + 1) + j; l.push(a, b, a + by, a + by, b, b + by) } return l }
export function dome(...nets) {
  const pos = [], lists = nets.map(([rings, sides]) => {
    const o = pos.length / 3, l = []; pos.push(0, 0, 1); for (let r = 1; r <= rings; r++) for (let j = 0; j < sides; j++) { const a = r / rings * Math.PI / 2, b = (j + r % 2 / 2) / sides * Math.PI * 2; pos.push(Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)) }
    const at = (r, j) => r ? o + 1 + (r - 1) * sides + (j + sides) % sides : o; for (let r = 0; r < rings; r++) for (let j = 0; j < sides; j++) { const k = r % 2; if (r) l.push(at(r, j), at(r + 1, j + k - 1), at(r, j + 1), at(r, j + 1), at(r + 1, j + k - 1), at(r + 1, j + k)); else l.push(o, at(1, j), at(1, j + 1)) } return l
  }); return { pos: new Float32Array(pos), lists }
}
