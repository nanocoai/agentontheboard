// SPDX-License-Identifier: Apache-2.0
// Builds one shop item in the bake page: runs the item module's build(THREE, k), gives every part creased normals,
// merges the parts into one primitive per material, moves the model onto its slot's anchor, and hands back plain
// arrays (positions, normals, indices per material) for Node to write as a GLB (lib/glb.mjs). Geometry added with
// { part: name } goes into a node of its own (k.part names it and sets its pivot), so the item's motion can move it.
import { makeShapes, noise3, rng } from './shapes.mjs';
import { toB64 } from './util.mjs';

export const PALETTE = {
  ink: 0x1d2433, cream: 0xf4f1ea, white: 0xf7f5f0, mint: 0x3fcf9f, blue: 0x3b7cf5, sky: 0x4cc3f7, violet: 0x8d5cf6, coral: 0xff6a5c,
  gold: 0xe7b13d, orange: 0xff8a3d, rubber: 0x2b2e35, steel: 0xc8ccd3, walnut: 0x7a4a2a, oak: 0xc8925a, leaf: 0x3f9b5a, red: 0xe5483f,
};

// Materials by kind: plain PBR numbers (base colour, roughness, metalness, emission), no textures. A name gives one
// material: asking for the same name again returns the same material, so a name is one primitive in the GLB.
export function makeMaterials(THREE) {
  const made = new Map();
  const mk = (name, o) => {
    if (made.has(name)) return made.get(name);
    const m = new THREE.MeshStandardMaterial(o); m.name = name; made.set(name, m); return m;
  };
  return {
    list: () => [...made.values()],
    plastic: (name, color, o = {}) => mk(name, { color, roughness: 0.3, metalness: 0, ...o }),
    gloss: (name, color, o = {}) => mk(name, { color, roughness: 0.16, metalness: 0, ...o }),
    satin: (name, color, o = {}) => mk(name, { color, roughness: 0.5, metalness: 0, ...o }),
    matte: (name, color, o = {}) => mk(name, { color, roughness: 0.72, metalness: 0, ...o }),
    fabric: (name, color, o = {}) => mk(name, { color, roughness: 0.9, metalness: 0, ...o }),
    rubber: (name, color = PALETTE.rubber, o = {}) => mk(name, { color, roughness: 0.82, metalness: 0, ...o }),
    ceramic: (name, color, o = {}) => mk(name, { color, roughness: 0.22, metalness: 0, ...o }),
    wood: (name, color = PALETTE.oak, o = {}) => mk(name, { color, roughness: 0.58, metalness: 0, ...o }),
    metal: (name, color = PALETTE.steel, o = {}) => mk(name, { color, roughness: 0.32, metalness: 1, ...o }),
    chrome: (name, color = 0xe6e9ee, o = {}) => mk(name, { color, roughness: 0.1, metalness: 1, ...o }),
    gold: (name = 'gold', color = 0xf5c451, o = {}) => mk(name, { color, roughness: 0.22, metalness: 1, ...o }),
    glow: (name, color, intensity = 2.2, o = {}) => mk(name, { color, emissive: color, emissiveIntensity: intensity, roughness: 0.3, metalness: 0, ...o }),
    glass: (name, color = 0xdff3ff, opacity = 0.3, o = {}) => mk(name, { color, transparent: true, opacity, roughness: 0.05, metalness: 0, depthWrite: false, ...o }),
  };
}

// The kit handed to an item's build(THREE, k): shapes, materials, k.add(material, geometry, { crease, part }) and
// helpers. k.part(name, pivot) makes a moving part: a node of its own, turning and scaling about pivot (item space).
// plain names: a scene importer reads some endings as orders (Godot: _col, _noimp, _wheel, ...; check.mjs, importOrder)
export const PART_NAME = /^[a-z][a-z0-9_]*$/;
const IMPORT_ORDER = /[-_$](noimp|col|convcol|colonly|convcolonly|rigid|occ|occonly|navmesh|vehicle|wheel)[\d_\s]*$/i;
export function itemKit(THREE) {
  const parts = [], pivots = new Map(), S = makeShapes(THREE), mat = makeMaterials(THREE);
  const k = { THREE, ...S, mat, rng, noise3, P: PALETTE, parts, pivots,
    add(material, geometry, o = {}) {
      if (!material || !material.isMaterial) throw new Error('k.add(material, geometry): no material');
      if (o.part != null && !pivots.has(o.part)) throw new Error(`k.add: part "${o.part}" is not made yet (k.part(name, pivot) first)`);
      parts.push({ material, geometry, crease: o.crease ?? 40, part: o.part ?? '' }); return geometry;
    },
    part(name, pivot = [0, 0, 0]) {
      if (!PART_NAME.test(name)) throw new Error(`k.part: name "${name}" must match ${PART_NAME}`);
      if (IMPORT_ORDER.test(name)) throw new Error(`k.part: name "${name}" ends in an import order (such as _col or _wheel): choose another`);
      if (pivots.has(name)) throw new Error(`k.part: two parts named ${name}`);
      if (!Array.isArray(pivot) || pivot.length !== 3 || !pivot.every(Number.isFinite)) throw new Error(`k.part ${name}: pivot must be [x, y, z]`);
      pivots.set(name, pivot.slice()); return name;
    },
    // the same geometry once more, mirrored in x (left and right pairs)
    mirrorX(g) { const c = g.clone(); c.scale(-1, 1, 1); flipWinding(c); return c; },
  };
  return k;
}

function flipWinding(g) {
  if (g.index) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.index.needsUpdate = true; return g; }
  const P = g.attributes.position; for (let i = 0; i < P.count; i += 3) { const x = P.getX(i + 1), y = P.getY(i + 1), z = P.getZ(i + 1); P.setXYZ(i + 1, P.getX(i + 2), P.getY(i + 2), P.getZ(i + 2)); P.setXYZ(i + 2, x, y, z); } return g;
}

// triangle soup (Float32Array, 9 numbers a triangle) of a geometry, without zero-area triangles
function soup(g) {
  const P = g.attributes.position, I = g.index ? g.index.array : null, n = I ? I.length : P.count, out = new Float32Array(n * 3);
  let o = 0;
  for (let i = 0; i < n; i += 3) {
    const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2;
    const ax = P.getX(a), ay = P.getY(a), az = P.getZ(a), bx = P.getX(b), by = P.getY(b), bz = P.getZ(b), cx = P.getX(c), cy = P.getY(c), cz = P.getZ(c);
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (!(Math.hypot(nx, ny, nz) > 1e-12)) continue; // a zero-area triangle (a pole, a seam)
    out.set([ax, ay, az, bx, by, bz, cx, cy, cz], o); o += 9;
  }
  return out.subarray(0, o);
}

// normals for a triangle soup: each corner averages the faces at its position (weighted by the corner's angle) that
// turn less than `crease` degrees from its own face; sharper edges stay sharp
function creased(T, crease) {
  const nt = T.length / 9, fn = new Float32Array(nt * 3), ang = new Float32Array(nt * 3), cos = Math.cos((Math.max(0.01, crease) * Math.PI) / 180);
  const key = (i) => `${Math.round(T[i] * 1e6)},${Math.round(T[i + 1] * 1e6)},${Math.round(T[i + 2] * 1e6)}`, at = new Map();
  for (let t = 0; t < nt; t++) {
    const o = t * 9, p = [0, 1, 2].map((c) => [T[o + c * 3], T[o + c * 3 + 1], T[o + c * 3 + 2]]);
    const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], v = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0]; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    fn.set([nx, ny, nz], t * 3);
    for (let c = 0; c < 3; c++) {
      const a = p[c], b = p[(c + 1) % 3], d = p[(c + 2) % 3], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const cc = (e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2]) / (Math.hypot(...e1) * Math.hypot(...e2) || 1);
      ang[t * 3 + c] = Math.acos(Math.max(-1, Math.min(1, cc)));
      const k = key(o + c * 3); let list = at.get(k); if (!list) at.set(k, (list = [])); list.push(t * 3 + c);
    }
  }
  const N = new Float32Array(nt * 9);
  for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) {
    const list = at.get(key(t * 9 + c * 3)), f = t * 3; let x = 0, y = 0, z = 0;
    for (const q of list) { const g = Math.floor(q / 3) * 3; if (fn[f] * fn[g] + fn[f + 1] * fn[g + 1] + fn[f + 2] * fn[g + 2] >= cos) { const w = ang[q]; x += fn[g] * w; y += fn[g + 1] * w; z += fn[g + 2] * w; } }
    const l = Math.hypot(x, y, z) || 1; N.set([x / l, y / l, z / l], t * 9 + c * 3);
  }
  return N;
}

// lossless weld: corners with bit-identical position and normal become one vertex
function weld(T, N) {
  const n = T.length / 3, seen = new Map(), P = [], NN = [], I = new Uint32Array(n), f = new Float32Array(6), k = new Uint32Array(f.buffer);
  for (let i = 0; i < n; i++) {
    f[0] = T[i * 3]; f[1] = T[i * 3 + 1]; f[2] = T[i * 3 + 2]; f[3] = N[i * 3]; f[4] = N[i * 3 + 1]; f[5] = N[i * 3 + 2];
    const key = k.join(','); let j = seen.get(key);
    if (j === undefined) { j = P.length / 3; seen.set(key, j); P.push(f[0], f[1], f[2]); NN.push(f[3], f[4], f[5]); }
    I[i] = j;
  }
  return { pos: Float32Array.from(P), nrm: Float32Array.from(NN), idx: I };
}

function matInfo(m) {
  return { name: m.name, color: m.color.toArray(), opacity: m.opacity, transparent: !!m.transparent, doubleSided: m.side === 2, roughness: m.roughness, metalness: m.metalness,
    emissive: m.emissive.toArray(), emissiveIntensity: m.emissiveIntensity };
}

// def: the item module's default export. Returns the payload: { id, prims: [{ material, count, pos, nrm, idx }],
// parts: [{ name, translation, prims }] (moving parts: vertices about the pivot, the node at the pivot), bounds, triangles }
export function buildItem(THREE, def) {
  const rnd = Math.random; Math.random = () => 0.5; // keep a bake repeatable even if a shape draws on Math.random
  try {
    const k = itemKit(THREE);
    def.build(THREE, k);
    if (!k.parts.length) throw new Error(`${def.id}: build() added no parts`);
    const groups = new Map(); // part name ('' for the still model) -> material -> parts
    for (const p of k.parts) {
      const T = soup(p.geometry);
      if (!T.length) continue;
      if (!groups.has(p.part)) groups.set(p.part, new Map());
      const byMat = groups.get(p.part);
      if (!byMat.has(p.material)) byMat.set(p.material, []);
      byMat.get(p.material).push({ T, N: creased(T, p.crease) });
    }
    // the anchor: 'bottom' puts the middle of the bottom on the origin, 'back' the middle of the bottom of the back face,
    // 'top' the middle of the top (a thing that hangs from the ceiling); moving parts count as they rest
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const byMat of groups.values()) for (const list of byMat.values()) for (const { T } of list) for (let i = 0; i < T.length; i += 3) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], T[i + c]); max[c] = Math.max(max[c], T[i + c]); }
    const shift = [0, 0, 0];
    if (def.anchor === 'bottom') { shift[0] = -(min[0] + max[0]) / 2; shift[1] = -min[1]; shift[2] = -(min[2] + max[2]) / 2; }
    else if (def.anchor === 'back') { shift[0] = -(min[0] + max[0]) / 2; shift[1] = -min[1]; shift[2] = -min[2]; }
    else if (def.anchor === 'top') { shift[0] = -(min[0] + max[0]) / 2; shift[1] = -max[1]; shift[2] = -(min[2] + max[2]) / 2; }
    let triangles = 0;
    // one primitive per material; `at` is where the vertices' origin is in item space (a part's pivot), after the shift
    const primsOf = (byMat, at) => {
      const prims = [];
      for (const [m, list] of byMat) {
        let nt = 0; for (const { T } of list) nt += T.length;
        const T = new Float32Array(nt), N = new Float32Array(nt); let o = 0;
        for (const p of list) { T.set(p.T, o); N.set(p.N, o); o += p.T.length; }
        for (let i = 0; i < T.length; i += 3) for (let c = 0; c < 3; c++) T[i + c] += shift[c] - at[c];
        const w = weld(T, N);
        triangles += w.idx.length / 3;
        prims.push({ material: matInfo(m), count: w.pos.length / 3, pos: toB64(w.pos), nrm: toB64(w.nrm), idx: toB64(w.idx) });
      }
      return prims;
    };
    const prims = groups.has('') ? primsOf(groups.get(''), [0, 0, 0]) : [];
    const parts = [];
    for (const [name, pivot] of k.pivots) {
      if (!groups.has(name)) throw new Error(`${def.id}: part ${name} has no geometry`);
      const at = pivot.map((v, c) => v + shift[c]);
      parts.push({ name, translation: at, prims: primsOf(groups.get(name), at) });
    }
    for (let c = 0; c < 3; c++) { min[c] += shift[c]; max[c] += shift[c]; }
    return { id: def.id, prims, parts, triangles, bounds: { min, max } };
  } finally { Math.random = rnd; }
}
