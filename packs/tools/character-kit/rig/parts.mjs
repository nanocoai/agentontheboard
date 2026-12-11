// SPDX-License-Identifier: Apache-2.0
// The parts route: a character built from three.js shapes in model space (1.0 = its height, feet at y = 0, facing +x,
// T-pose). Each part is a geometry with a material and a binding: rigid to one bone, or a weight function (limbs that
// bend smoothly at elbow and knee). mergeParts() joins everything into one skinned body, one primitive per material.
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { smooth } from './moves.mjs';
import { BONE_NAMES } from './skeleton.mjs';

// a small seeded random generator (mulberry32): the same seed gives the same textures on every bake
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A tangent-space normal map of fine brush streaks along u (canvas, size x size, tiles in both directions).
export function brushedNormalMap(THREE, doc, { seed = 7, size = 256, strength = 1.6 } = {}) {
  const r = rng(seed), h = new Float32Array(size);
  for (let k = 0; k < 90; k++) { const c = r() * size, w = 0.6 + r() * 2.4, a = (r() - 0.5) * 2; for (let y = 0; y < size; y++) { let d = Math.abs(y - c); d = Math.min(d, size - d); h[y] += a * Math.exp(-(d * d) / (w * w)); } }
  for (let y = 0; y < size; y++) h[y] += (r() - 0.5) * 0.6;
  const cv = doc.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const dv = (h[(y + 1) % size] - h[(y + size - 1) % size]) * 0.5 * strength / 4, l = Math.hypot(dv, 1);
    for (let x = 0; x < size; x++) { const j = (y * size + x) * 4, wob = Math.sin((x / size) * Math.PI * 2 * 3 + y * 0.7) * 0.02;
      img.data[j] = 128; img.data[j + 1] = Math.round(128 + 127 * ((-dv + wob) / l)); img.data[j + 2] = Math.round(255 * (0.5 + 0.5 / l)); img.data[j + 3] = 255; }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.name = 'brushed';
  return tex;
}

// Good default materials (MeshPhysicalMaterial; the bake writes them as glTF metallic-roughness + clearcoat + emissive strength).
export function materials(THREE, doc) {
  let brushed = null;
  const named = (m, name) => { m.name = name; return m; };
  return {
    plastic: (name, color, o = {}) => named(new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.07, ...o }), name),
    satin: (name, color, o = {}) => named(new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0, ...o }), name),
    rubber: (name, color = 0x2b2e35, o = {}) => named(new THREE.MeshPhysicalMaterial({ color, roughness: 0.86, metalness: 0, ...o }), name),
    metal: (name, color = 0xc8ccd3, o = {}) => { brushed = brushed || brushedNormalMap(THREE, doc);
      return named(new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 1, normalMap: brushed, normalScale: new THREE.Vector2(0.45, 0.45), ...o }), name); },
    chrome: (name, color = 0xe6e9ee, o = {}) => named(new THREE.MeshPhysicalMaterial({ color, roughness: 0.12, metalness: 1, ...o }), name),
    glow: (name, color, intensity = 2.5, o = {}) => named(new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.25, metalness: 0, ...o }), name),
  };
}

// ---- shapes (all return BufferGeometry in model space) ----
// A body of revolution about the y axis: r(y) for y in [y0, y1] (r may be 0 at the ends to close them), optionally
// squashed front to back (kx < 1). Returns { geometry, surf } where surf(y, z) is the front surface's x.
export function lathe(THREE, r, y0, y1, { segY = 72, segA = 72, kx = 1, x0 = 0 } = {}) {
  const pts = []; for (let i = 0; i <= segY; i++) { const t = i / segY, y = y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos(Math.PI * t)); pts.push(new THREE.Vector2(Math.max(0, r(y)), y)); }
  const geometry = new THREE.LatheGeometry(pts, segA); geometry.scale(kx, 1, 1); geometry.translate(x0, 0, 0);
  const surf = (y, z) => x0 + kx * Math.sqrt(Math.max(0, r(y) ** 2 - z * z));
  return { geometry, surf };
}
export function roundedBox(THREE, [w, h, d], radius, at = [0, 0, 0], segments = 4) { // w along x (depth), h along y, d along z (width)
  const g = new RoundedBoxGeometry(w, h, d, segments, radius); g.translate(...at); return g;
}
// A capsule from point a to point b (radius r): its long axis runs a -> b; v runs a -> b, u around.
export function capsule(THREE, a, b, r, { cap = 8, radial = 20, rings = 16 } = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const g = new THREE.CapsuleGeometry(r, L, cap, radial, rings); // along +y, centred
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyQuaternion(q); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g;
}
export function sphere(THREE, at, r, { w = 28, h = 18, scale = [1, 1, 1] } = {}) { const g = new THREE.SphereGeometry(r, w, h); g.scale(...scale); g.translate(...at); return g; }
export function cylinder(THREE, at, rTop, rBottom, h, { radial = 40, axis = 'y', open = false } = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, radial, 1, open);
  if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(...at); return g;
}
export function torus(THREE, at, R, r, { radial = 20, tubular = 96, axis = 'y', arc = Math.PI * 2 } = {}) {
  const g = new THREE.TorusGeometry(R, r, radial, tubular, arc); // in the xy plane
  if (axis === 'y') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateY(Math.PI / 2);
  g.translate(...at); return g;
}
export function tube(THREE, points, r, { segs = 64, radial = 14, closed = false } = {}) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed); return new THREE.TubeGeometry(c, segs, r, radial, closed);
}
// scale a geometry's uv (to tile a texture such as the brushed normal map)
export function uvScale(g, su, sv) { const u = g.attributes.uv; if (u) for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return g; }

// A raised face panel that hugs a surface: superellipse outline (corner: 2 = ellipse, 4+ = squarer) centred at (yc, zc),
// lifted `lift` above surf with a soft rounded edge, and a skirt that runs `depth` into the body. Returns
// { geometry, surf } where surf is the panel's own front (lay the face decal on it).
export function facePlate(THREE, surf, { yc, zc = 0, h, w, corner = 4, lift = 0.012, depth = 0.03, seg = 96, rings = 18 }) {
  const P = [], I = [], hh = h / 2, hw = w / 2, e = 2 / corner, sg = (v) => (v < 0 ? -1 : 1);
  const at = (rho, th) => { const s = Math.sin(th), c = Math.cos(th); return [yc + hh * rho * sg(s) * Math.abs(s) ** e, zc + hw * rho * sg(c) * Math.abs(c) ** e]; };
  const prof = (rho) => (rho <= 0.82 ? 1 : Math.cos(((rho - 0.82) / 0.18) * Math.PI * 0.5) ** 0.6); // the soft edge
  const ringsAll = []; // [rho, liftFactor] from the centre out, then the skirt
  for (let k = 0; k <= rings; k++) { const rho = k / rings; ringsAll.push([rho, k === rings ? 0.18 : prof(rho)]); }
  ringsAll.push([1.0, -depth / lift]);
  P.push(surf(yc, zc) + lift, yc, zc); // centre
  for (let k = 1; k < ringsAll.length; k++) { const [rho, f] = ringsAll[k];
    for (let j = 0; j < seg; j++) { const th = (j / seg) * Math.PI * 2, [y, z] = at(rho, th); P.push(surf(y, z) + lift * f, y, z); } }
  for (let j = 0; j < seg; j++) I.push(0, 1 + ((j + 1) % seg), 1 + j);
  for (let k = 1; k < ringsAll.length - 1; k++) { const a = 1 + (k - 1) * seg, b = 1 + k * seg;
    for (let j = 0; j < seg; j++) { const j1 = (j + 1) % seg; I.push(a + j, a + j1, b + j1, a + j, b + j1, b + j); } }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geometry.setIndex(I); geometry.computeVertexNormals();
  // keep the winding facing out (+x)
  const n = geometry.attributes.normal; if (n.getX(0) < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; geometry.setIndex(I); geometry.computeVertexNormals(); }
  return { geometry, surf: (y, z) => surf(y, z) + lift };
}

// ---- bindings ----
export const rigid = (geometry, material, bone) => ({ geometry, material, weights: () => [[bone, 1]] });
// a limb along z (an arm): bone a up to |z| = joint, bone b beyond, blended over +-blend
export const armWeights = (a, b, joint, blend = 0.035) => (x, y, z) => { const w = smooth(joint - blend, joint + blend, Math.abs(z)); return [[a, 1 - w], [b, w]]; };
// a limb along y (a leg): bone a above y = joint, bone b below
export const legWeights = (a, b, joint, blend = 0.03) => (x, y) => { const w = smooth(joint + blend, joint - blend, y); return [[a, 1 - w], [b, w]]; };

// Lossless weld: vertices with bit-identical position and normal (and uv when kept) become one vertex; triangles that
// collapse are dropped. Returns an indexed copy with normals.
export function weldGeometry(THREE, geometry, keepUv) {
  const g = geometry; if (!g.attributes.normal) g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count, f = new Float32Array(8), k = new Uint32Array(f.buffer);
  const seen = new Map(), pos = [], nrm = [], uv = [], remap = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    f[0] = P.getX(i); f[1] = P.getY(i); f[2] = P.getZ(i); f[3] = N.getX(i); f[4] = N.getY(i); f[5] = N.getZ(i); f[6] = keepUv && U ? U.getX(i) : 0; f[7] = keepUv && U ? U.getY(i) : 0;
    const key = k.join(','); let j = seen.get(key);
    if (j === undefined) { j = pos.length / 3; seen.set(key, j); pos.push(f[0], f[1], f[2]); nrm.push(f[3], f[4], f[5]); uv.push(f[6], f[7]); }
    remap[i] = j;
  }
  const src = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i), I = [];
  for (let i = 0; i < src.length; i += 3) { const a = remap[src[i]], b = remap[src[i + 1]], c = remap[src[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  if (keepUv && U) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(I); return out;
}

// Join the parts into skinned primitives, one per material (in first-use order). Parts keep uv only when their material
// samples a texture. Returns [{ material, geometry }] with skinIndex / skinWeight attributes (bone order: `names`, a
// person's BONE_NAMES unless given, e.g. a pet's PET_BONE_NAMES).
export function mergeParts(THREE, parts, names = BONE_NAMES) {
  const idx = Object.fromEntries(names.map((n, i) => [n, i])), groups = new Map();
  for (const p of parts) { if (!groups.has(p.material)) groups.set(p.material, []); groups.get(p.material).push(p); }
  const out = [];
  for (const [material, list] of groups) {
    const textured = !!(material.map || material.normalMap || material.emissiveMap || material.roughnessMap);
    const geos = list.map((p) => weldGeometry(THREE, p.geometry, textured)); // three's RoundedBoxGeometry (and others) come unindexed
    let nv = 0, ni = 0; for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = textured ? new Float32Array(nv * 2) : null, si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), ix = new Uint32Array(ni);
    let ov = 0, oi = 0;
    list.forEach((p, pi) => {
      const g = geos[pi], P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count;
      for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), j = ov + i;
        pos.set([x, y, z], j * 3); nrm.set([N.getX(i), N.getY(i), N.getZ(i)], j * 3); if (uv) uv.set(U ? [U.getX(i), U.getY(i)] : [0, 0], j * 2);
        const ws = p.weights(x, y, z).filter(([, w]) => w > 1e-6).sort((a, b) => b[1] - a[1]).slice(0, 4), tot = ws.reduce((s, [, w]) => s + w, 0) || 1;
        ws.forEach(([bn, w], k) => { if (!(bn in idx)) throw new Error('unknown bone ' + bn); si[j * 4 + k] = idx[bn]; sw[j * 4 + k] = w / tot; });
      }
      const I = g.index.array;
      for (let i = 0; i < I.length; i++) ix[oi + i] = I[i] + ov;
      ov += n; oi += I.length;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    if (uv) geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    geometry.setIndex(new THREE.BufferAttribute(ix, 1));
    out.push({ material, geometry });
  }
  return out;
}
