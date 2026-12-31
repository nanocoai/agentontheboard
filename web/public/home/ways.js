// SPDX-License-Identifier: Apache-2.0
// Where one can walk in a room of one's own, and the way from here to there around the furniture. A map with a point every ten centimetres,
// made from the boxes of the things (their `cells`). Pure numbers: test/home-plan.test.mjs
const { abs, ceil, cos, floor, hypot, max, min, sin } = Math, STEP = 0.1, WIDE = 0.27, LOW = 0.2, HIGH = 1.35, FOOT = 0.06 // (so much lower than the top of a thing one's feet may be, and one is on it)
export class Ways {
  constructor(wide, deep) { Object.assign(this, { wide, deep, nx: ceil(wide / STEP), nz: ceil(deep / STEP) }); this.hard = new Uint8Array(this.nx * this.nz); this.near = new Uint8Array(this.nx * this.nz); this.tall = new Float32Array(this.nx * this.nz) }
  // pieces: { at, turn (radians), thing: { cells: { n, from, data } }, on, kit }. (Nobody stands on a thing that is partly a drawing: kits.js)
  build(pieces) {
    const { hard, near, tall, nx, nz } = this; hard.fill(0); tall.fill(0); for (const p of pieces) { const c = p.thing.cells; if (!c || p.on === 'flat' || p.held) continue; const [w, h, d] = c.n, s = sin(p.turn), k = cos(p.turn); for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) { let is = false, top = 0; for (let y = 0; y < h; y++) { const at = c.from[1] + (y + 0.5) * STEP + p.at[1]; if (at < LOW || !(c.data[(z * h + y) * w + x] > 0)) continue; is ||= at < HIGH; top = p.kit && !p.kit.over ? 99 : at + STEP / 2 } if (!is) continue; const a = c.from[0] + (x + 0.5) * STEP, b = c.from[2] + (z + 0.5) * STEP, i = floor((p.at[0] + a * k + b * s) / STEP), j = floor((p.at[2] - a * s + b * k) / STEP); if (i >= 0 && j >= 0 && i < nx && j < nz) { hard[j * nx + i] = 1; tall[j * nx + i] = max(tall[j * nx + i], top) } } }
    // near: where the middle of a robot cannot be
    const r = ceil(WIDE / STEP); near.fill(0); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (hard[j * nx + i]) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (hypot(a, b) * STEP > WIDE + 0.02) continue; const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < nx && z < nz) near[z * nx + x] = 1 }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (min(i, j, nx - 1 - i, nz - 1 - j) < r - 1) near[j * nx + i] = 1; return this
  }
  // a robot that is pushed out of whatever is hard; feet: how high it is over the floor (in a jump, on a table), and what is lower is not in its way
  settle(x, z, feet = 0) {
    const { hard, tall, nx, nz, wide, deep } = this, r = WIDE + 0.04; for (let k = 0; k < 3; k++) { let hit = false; x = max(WIDE, min(wide - WIDE, x)); z = max(WIDE, min(deep - WIDE, z)); const i0 = max(0, floor((x - r) / STEP)), i1 = min(nx - 1, floor((x + r) / STEP)), j0 = max(0, floor((z - r) / STEP)), j1 = min(nz - 1, floor((z + r) / STEP)); let bx = 0, bz = 0, most = 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (!hard[j * nx + i] || tall[j * nx + i] <= feet + FOOT) continue; const dx = x - (i + 0.5) * STEP, dz = z - (j + 0.5) * STEP, d = hypot(dx, dz), deepIn = r - d; if (deepIn > most && d > 1e-4) { most = deepIn; bx = dx / d * deepIn; bz = dz / d * deepIn; hit = true } } if (!hit) break; x += bx; z += bz } return [x, z]
  }
  /** What is under somebody whose feet are so high: the top of a chair, a table, or 0, the floor. */
  ground(x, z, feet) { const { hard, tall, nx, nz } = this; let y = 0; for (let j = max(0, floor((z - 0.1) / STEP)); j <= min(nz - 1, floor((z + 0.1) / STEP)); j++) for (let i = max(0, floor((x - 0.1) / STEP)); i <= min(nx - 1, floor((x + 0.1) / STEP)); i++) { const t = tall[j * nx + i]; if (hard[j * nx + i] && t <= feet + FOOT && t > y) y = t } return y }
  at(x, z) { return [max(0, min(this.nx - 1, floor(x / STEP))), max(0, min(this.nz - 1, floor(z / STEP)))] }
  free(x, z) { const [i, j] = this.at(x, z); return !this.near[j * this.nx + i] }
  // the nearest place where a robot can stand
  nearest(x, z) { const { near, nx, nz } = this, [i, j] = this.at(x, z); if (!near[j * nx + i]) return [x, z]; for (let r = 1; r < max(nx, nz); r++) { let best = null, far = 1e9; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (max(abs(a), abs(b)) !== r) continue; const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= nx || q >= nz || near[q * nx + p]) continue; const d = hypot(a, b); if (d < far) { far = d; best = [(p + 0.5) * STEP, (q + 0.5) * STEP] } } if (best) return best } return [x, z] }
  // where somebody who stands close to a thing begins to walk: the next free place on their own side of it (the nearest one of all may be behind it)
  begin(x, z) {
    const { hard, near, nx, nz } = this, [i, j] = this.at(x, z), S = j * nx + i, through = !!hard[S] /* on top of it */, seen = new Uint8Array(nx * nz), l = [S]; seen[S] = 1
    for (let k = 0; k < l.length; k++) { const c = l[k], u = c % nx, v = floor(c / nx); if (!near[c]) return k ? [(u + 0.5) * STEP, (v + 0.5) * STEP] : [x, z]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = u + a, q = v + b, n = q * nx + p; if (p < 0 || q < 0 || p >= nx || q >= nz || seen[n] || hard[n] && !through) continue; seen[n] = 1; l.push(n) } } return this.nearest(x, z)
  }
  sees(a, b) { const n = ceil(hypot(b[0] - a[0], b[1] - a[1]) / (STEP * 0.5)); for (let i = 1; i < n; i++) if (!this.free(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true }
  // the way from a to b: a list of points, the last is where it ends. Nothing: there is no way
  way(a, b) {
    const { near, nx, nz } = this, s = this.begin(...a), e = this.nearest(...b), first = s[0] === a[0] && s[1] === a[1] ? [] : [a]; if (this.sees(s, e)) return [...first, s, e]; const [si, sj] = this.at(...s), [ei, ej] = this.at(...e), N = nx * nz, cost = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap = [], h = i => hypot(i % nx - ei, floor(i / nx) - ej)
    const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const u = (k - 1) >> 1; if (heap[u][0] <= heap[k][0]) break; [heap[u], heap[k]] = [heap[k], heap[u]]; k = u } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m } } return top[1] }
    const S = sj * nx + si, E = ej * nx + ei; cost[S] = 0; push(S, h(S)); while (heap.length) { const i = pop(); if (done[i]) continue; done[i] = 1; if (i === E) break; const x = i % nx, z = floor(i / nx); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const p = x + a, q = z + b; if (p < 0 || q < 0 || p >= nx || q >= nz) continue; const j = q * nx + p; if (near[j] || done[j] || a && b && (near[z * nx + p] || near[q * nx + x])) continue; const c = cost[i] + (a && b ? 1.4142 : 1); if (c < cost[j]) { cost[j] = c; from[j] = i; push(j, c + h(j)) } } }
    if (from[E] < 0) return null; const l = []; for (let i = E; i >= 0; i = from[i]) l.push([(i % nx + 0.5) * STEP, (floor(i / nx) + 0.5) * STEP]); l.reverse(); l[0] = s; l[l.length - 1] = e
    // only the corners stay
    const out = [...first, l[0]]; let i = 0; while (i < l.length - 1) { let j = l.length - 1; while (j > i + 1 && !this.sees(l[i], l[j])) j--; out.push(l[j]); i = j } return out
  }
}
