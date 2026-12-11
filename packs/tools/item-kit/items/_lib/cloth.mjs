// SPDX-License-Identifier: Apache-2.0
// Cloth helpers for sport gear: a patch is the part of a surface fn(u, v) where keep(u, v) says so, lifted off it along
// its normal (the side the normal of fn's (u, v) order points to), so a pattern lies on a garment as panels of a
// second colour. Colours only, no textures (docs/item-kit.md).

// the point and unit normal of fn at (u, v), by small differences (as k.slab does)
export function frameAt(THREE, fn, u, v) {
  const e = 1e-3, p = fn(u, v), a = fn(Math.min(1, u + e), v), b = fn(Math.max(0, u - e), v), c = fn(u, Math.min(1, v + e)), d = fn(u, Math.max(0, v - e));
  const du = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]), dv = new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
  return { p, n: new THREE.Vector3().crossVectors(du, dv).normalize() };
}

// the quads of an nu x nv grid over fn whose middles keep() keeps, `lift` metres off the surface (one-sided, facing out)
export function patch(THREE, fn, nu, nv, keep, lift) {
  const pos = [], at = (u, v) => { const { p, n } = frameAt(THREE, fn, u, v); return [p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift]; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv;
    if (!keep((u0 + u1) / 2, (v0 + v1) / 2)) continue;
    const a = at(u0, v0), b = at(u1, v0), c = at(u0, v1), d = at(u1, v1);
    pos.push(...a, ...b, ...c, ...b, ...d, ...c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}

// a rectangle [x0, x1] x [y0, y1] laid on a surface: map(x, y) -> { p, n } gives the surface point and its outward
// normal; the slab stands `lift` off it and is `t` thick (for numbers, crests and badges on a curved garment)
export function onSurface(k, map, x0, x1, y0, y1, lift, t, nu = 4, nv = 4) {
  const fn = (u, v) => { const { p, n } = map(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v); return [p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift]; };
  return k.slab(fn, nu, nv, t);
}

export const hex = (c) => (typeof c === 'number' ? c : parseInt(String(c).slice(1), 16));
