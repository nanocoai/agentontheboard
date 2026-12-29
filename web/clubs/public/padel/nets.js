// SPDX-License-Identifier: Apache-2.0
// Forms that are given as numbers get a skin here: f(x, y, z) says how far a place is outside (below 0: inside), and out comes an even
// net of triangles with soft normals. And tubes along a way, for veins and ropes.
import * as T from 'three/webgpu'
const { abs, ceil, hypot, max, min, sqrt } = Math
// two forms that grow into each other; k: how far the seam is rounded
export const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
// an egg with three radii, turned by a round z
export const egg = (x, y, z, { c, r, a = 0 }) => { const X = x - c[0], Y = y - c[1], Z = z - c[2], C = Math.cos(a), S = Math.sin(a), u = X * C + Y * S, v = Y * C - X * S, k = hypot(u / r[0], v / r[1], Z / r[2]), q = hypot(u / r[0] ** 2, v / r[1] ** 2, Z / r[2] ** 2); return q > 1e-6 ? k * (k - 1) / q : -min(...r) }
// a stem from a to b that grows thinner from ra to rb
export const stem = (x, y, z, [ax, ay, az, bx, by, bz, ra, rb]) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az, t = max(0, min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz))); return hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t) }

export function skin(f, lo, hi, step) {
  const [nx, ny, nz] = lo.map((v, i) => ceil((hi[i] - v) / step) + 1), at = (i, j, k) => i + nx * (j + ny * k), v = new Float32Array(nx * ny * nz), cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = []
  // blocks of 6 x 6 x 6: where the middle is far from the skin, the whole block is, and one look is enough
  const B = 6, far = B * step * 1.25; for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) { const h = (B - 1) / 2, m = f(lo[0] + (I + h) * step, lo[1] + (J + h) * step, lo[2] + (K + h) * step), all = abs(m) > far; for (let k = K; k < min(nz, K + B); k++) for (let j = J; j < min(ny, J + B); j++) for (let i = I; i < min(nx, I + B); i++) v[at(i, j, k)] = all ? m : f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step) }
  // one corner in each cell that the skin passes, in the middle of where it cuts the edges of the cell
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, X = 0, Y = 0, Z = 0; const cut = (a, b, c, d, e, g) => { const p = v[at(i + a, j + b, k + c)], q = v[at(i + d, j + e, k + g)]; if (p < 0 === q < 0) return; const t = p / (p - q); n++; X += a + (d - a) * t; Y += b + (e - b) * t; Z += c + (g - c) * t }
    for (const a of [0, 1]) for (const b of [0, 1]) { cut(0, a, b, 1, a, b); cut(a, 0, b, a, 1, b); cut(a, b, 0, a, b, 1) } if (n) { cell[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + X / n) * step, lo[1] + (j + Y / n) * step, lo[2] + (k + Z / n) * step) }
  }
  const face = (a, b, c, d, turn) => { if (min(a, b, c, d) < 0) return; if (turn) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const p = v[at(i, j, k)] < 0; if (p !== v[at(i + 1, j, k)] < 0) face(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j - 1, k)], cell[at(i, j, k)], !p); if (p !== v[at(i, j + 1, k)] < 0) face(cell[at(i - 1, j, k - 1)], cell[at(i, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], p); if (p !== v[at(i, j, k + 1)] < 0) face(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i - 1, j, k)], cell[at(i, j, k)], !p) }
  // every corner goes exactly onto the skin, and looks away from it
  const n = pos.length / 3, P = new Float32Array(pos), N = new Float32Array(n * 3), e = step * 0.4; for (let i = 0; i < n; i++) for (let pass = 0; pass < 3; pass++) { const o = i * 3, x = P[o], y = P[o + 1], z = P[o + 2], X = f(x + e, y, z) - f(x - e, y, z), Y = f(x, y + e, z) - f(x, y - e, z), Z = f(x, y, z + e) - f(x, y, z - e), l = sqrt(X * X + Y * Y + Z * Z) || 1; if (pass < 2) { const d = max(-step, min(step, f(x, y, z))); P[o] -= X / l * d; P[o + 1] -= Y / l * d; P[o + 2] -= Z / l * d } else { N[o] = X / l; N[o + 1] = Y / l; N[o + 2] = Z / l } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setIndex(n > 65535 ? new T.BufferAttribute(new Uint32Array(idx), 1) : new T.BufferAttribute(new Uint16Array(idx), 1)); return g
}

// Tubes in one net. ways: [{ points: [V…] close together, wide: s → metres (s: 0 to 1), tag: any number }]. Each corner knows how: metres from
// the beginning, 0 to 1 along, how thick it is there, the tag.
export function tubes(ways, sides = 7) {
  const pos = [], nrm = [], how = [], idx = [], X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), N = new T.Vector3()
  for (const { points: p, wide, tag = 0 } of ways) {
    let far = 0; const n = p.length, first = pos.length / 3; X.set(0.31, 0.2, 0.93)
    for (let i = 0; i < n; i++) { Z.copy(p[min(n - 1, i + 1)]).sub(p[max(0, i - 1)]).normalize(); X.addScaledVector(Z, -X.dot(Z)).normalize(); Y.crossVectors(Z, X); if (i) far += p[i].distanceTo(p[i - 1]); const u = i / (n - 1), r = wide(u); for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2; N.copy(X).multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)); pos.push(p[i].x + N.x * r, p[i].y + N.y * r, p[i].z + N.z * r); nrm.push(N.x, N.y, N.z); how.push(far, u, r, tag) } }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = first + i * (sides + 1) + k, b = a + sides + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('how', new T.Float32BufferAttribute(how, 4)); g.setIndex(idx); return g
}
