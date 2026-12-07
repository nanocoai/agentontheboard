// SPDX-License-Identifier: Apache-2.0
// The mesh route: one mesh (any skin texture) in a T-pose or an A-pose becomes a skinned character.
// The mesh is normalized to 1.0 tall (feet at y = 0, centred in x and z, facing +x), arms modelled hanging are swung up
// to the T-pose (rig.droop), and every vertex is skinned to one or two bones by region. A painted face can be flattened
// (face.erase / face.fit) so the live face decal lies on a smooth surface.
// Region numbers (model units, in def.rig as well): legTop, legHalf (the leg box), legR / legX / shoeTop (only what lies
// near the leg axis is leg: for capes and coats), armBand [y0, y1] (arm rods beyond |z| > sh), root0 / root1 (the arm's
// blend into the body), rod (arm rod radius near the root), droop (see straightenArms).
import { smooth } from './moves.mjs';
import { makeFace } from './face.mjs';
import { makeSkeleton, rigWith } from './skeleton.mjs';

// least-squares cubic surface x = f(y, z) over the front of the face (used to flatten sculpted features and to lay the decal)
const basis = (y, z) => { const Y = (y - 0.57) * 10, Z = z * 10; return [1, Y, Z, Y * Y, Z * Z, Y * Z, Y * Y * Z, Y * Z * Z, Y * Y * Y, Z * Z * Z]; };
function fitSurface(samples) {
  const K = 10, M = Array.from({ length: K }, () => new Float64Array(K + 1));
  for (const [y, z, x] of samples) { const a = basis(y, z); for (let p = 0; p < K; p++) { for (let q = 0; q < K; q++) M[p][q] += a[p] * a[q]; M[p][K] += a[p] * x; } }
  for (let p = 0; p < K; p++) { let m = p; for (let r = p + 1; r < K; r++) if (Math.abs(M[r][p]) > Math.abs(M[m][p])) m = r; [M[p], M[m]] = [M[m], M[p]];
    for (let r = 0; r < K; r++) { if (r === p) continue; const f = M[r][p] / M[p][p]; for (let c = p; c <= K; c++) M[r][c] -= f * M[p][c]; } }
  const C = M.map((r, p) => r[K] / r[p]);
  return (y, z) => { const a = basis(y, z); let s = 0; for (let k = 0; k < K; k++) s += C[k] * a[k]; return s; };
}
function flattenFace(geometry, F) {
  const pos = geometry.attributes.position, n = pos.count, FE = 0.012;
  const boxW = (y, z, [y0, y1, z0, z1]) => Math.min(smooth(y0 - FE, y0, y), 1 - smooth(y1, y1 + FE, y), smooth(z0 - FE, z0, z), 1 - smooth(z1, z1 + FE, z));
  const wFace = (y, z) => Math.max(...F.erase.map((b) => boxW(y, z, b)));
  const S = [];
  for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (x > F.front && y > F.fit[0] && y < F.fit[1] && Math.abs(z) < F.fit[2] && wFace(y, z) === 0 && !(F.skip && Math.abs(z) > F.skip[0] && y < F.skip[1])) S.push([y, z, x]); }
  const f = fitSurface(S);
  const W = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (x < F.front) continue;
    const w = wFace(y, z); if (w > 0) { pos.setX(i, x * (1 - w) + f(y, z) * w); W[i] = w; } }
  pos.needsUpdate = true; geometry.computeVertexNormals();
  // the flattened patch takes its normals from the smooth surface (the collapsed eye bumps and mouth cavity would shade as facets)
  const nr = geometry.attributes.normal, d = 1e-3;
  for (let i = 0; i < n; i++) { const w = Math.min(1, W[i] * 1.5); if (!w) continue; const y = pos.getY(i), z = pos.getZ(i);
    const dy = (f(y + d, z) - f(y - d, z)) / (2 * d), dz = (f(y, z + d) - f(y, z - d)) / (2 * d), l = Math.hypot(1, dy, dz);
    const nx = nr.getX(i) * (1 - w) + w / l, ny = nr.getY(i) * (1 - w) - w * dy / l, nz = nr.getZ(i) * (1 - w) - w * dz / l, m = Math.hypot(nx, ny, nz) || 1;
    nr.setXYZ(i, nx / m, ny / m, nz / m); }
  nr.needsUpdate = true;
  return f;
}

// Arms modelled hanging (an A-pose) are swung up to the T-pose the moves are written for, before skinning.
// droop = [angle below horizontal (rad), pivot y, pivot |z| where the rod leaves the body, fist centre |z|, fist centre y].
// A vertex is arm when it lies near the pivot→fist line (rod radius 0.035, fist radius 0.085) beyond the pivot; returns that mask.
function straightenArms(pos, [ang, py, pz, fz, fy]) {
  const L = Math.hypot(fz - pz, fy - py), ux = (fz - pz) / L, uy = (fy - py) / L, mask = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), z = pos.getZ(i), sd = Math.sign(z) || 1, dz = Math.abs(z) - pz, dy = y - py;
    const t = dz * ux + dy * uy, perp = Math.abs(dz * uy - dy * ux);
    if (t < -0.01 || t > L + 0.12 || perp > 0.035 + 0.05 * smooth(L - 0.09, L - 0.05, t)) continue;
    mask[i] = 1; const a = ang * smooth(-0.01, 0.03, t), c = Math.cos(a), s = Math.sin(a);
    pos.setXYZ(i, pos.getX(i), py + dz * s + dy * c, sd * (pz + dz * c - dy * s));
  }
  pos.needsUpdate = true; return mask;
}
// The same in 3D, for arms that also reach forward or back: droop = { p: [x, y, |z|] pivot, f: [x, y, |z|] fist centre, r, fist }.
// The arm is swung about the pivot until pivot→fist lies along z; then armX/armY = the pivot's x/y and hand = pivot z + its length.
function straightenArms3(pos, { p, f, r = 0.035, fist = 0.05 }) {
  const d = [f[0] - p[0], f[1] - p[1], f[2] - p[2]], L = Math.hypot(...d), u = d.map(v => v / L), mask = new Uint8Array(pos.count);
  const kn = Math.hypot(u[0], u[1]) || 1, k = [u[1] / kn, -u[0] / kn, 0], A = Math.acos(u[2]); // axis u × z, angle between u and z
  for (let i = 0; i < pos.count; i++) {
    const sd = Math.sign(pos.getZ(i)) || 1, v = [pos.getX(i) - p[0], pos.getY(i) - p[1], Math.abs(pos.getZ(i)) - p[2]];
    const t = v[0] * u[0] + v[1] * u[1] + v[2] * u[2], perp = Math.hypot(v[0] - t * u[0], v[1] - t * u[1], v[2] - t * u[2]);
    if (t < -0.01 || t > L + 0.12 || perp > r + fist * smooth(L - 0.09, L - 0.05, t)) continue;
    mask[i] = 1; const a = A * smooth(-0.01, 0.03, t), c = Math.cos(a), s = Math.sin(a), kd = (k[0] * v[0] + k[1] * v[1]) * (1 - c);
    const kx = k[1] * v[2], ky = -k[0] * v[2], kz = k[0] * v[1] - k[1] * v[0]; // k × v (k.z = 0)
    pos.setXYZ(i, p[0] + v[0] * c + kx * s + k[0] * kd, p[1] + v[1] * c + ky * s + k[1] * kd, sd * (p[2] + v[2] * c + kz * s));
  }
  pos.needsUpdate = true; return mask;
}

export const MESH_DEFAULTS = { legTop: 0.22, legHalf: 0.2, armBand: [0.42, 0.62], root0: 0.28, root1: 0.31, rod: 0.04 };

// geometry: BufferGeometry with position, uv, index (normals are recomputed). def: { rig, face }.
// Returns { geometry (skinIndex / skinWeight added), bones, list, face (makeFace api or null), surf }.
export function buildFromMesh(THREE, geometry, def, opts = {}) {
  const R = { ...MESH_DEFAULTS, ...rigWith(def.rig) }, F = def.face || null, PELVIS = R.pelvis, SH = R.sh, EL = R.el, ARMX = R.armX, ARMY = R.armY;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox(); const bb = geometry.boundingBox, s = 1 / (bb.max.y - bb.min.y);
  geometry.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); geometry.scale(s, s, s);
  const pos = geometry.attributes.position, n = pos.count;
  // arms modelled hanging swing up first, so the normals recomputed below cover them too
  const armMask = R.droop ? (Array.isArray(R.droop) ? straightenArms : straightenArms3)(pos, R.droop) : null;
  let surf = null;
  if (F && F.erase) surf = flattenFace(geometry, F); // recomputes the normals
  else if (armMask) geometry.computeVertexNormals();
  if (!surf && F && F.fit) { // no painted features to flatten: fit the face surface only
    const S = [];
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (x > F.front && y > F.fit[0] && y < F.fit[1] && Math.abs(z) < F.fit[2]) S.push([y, z, x]); }
    surf = fitSurface(S);
  }
  const { bones, list } = makeSkeleton(THREE, R), idx = Object.fromEntries(list.map((b, i) => [b.name, i]));
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const set = (i, a, b, wb) => { si[i * 4] = idx[a]; si[i * 4 + 1] = idx[b]; sw[i * 4] = 1 - wb; sw[i * 4 + 1] = wb; };
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), az = Math.abs(z), rc = Math.hypot(x - ARMX, y - ARMY);
    if (y < R.legTop && az < R.legHalf && (!R.legR || y < (R.shoeTop ?? 0.07) || Math.hypot(x - (R.legX || 0), az - R.hipZ) < R.legR)) { // legs
      const sd = z > 0 ? 'L' : 'R';
      if (y > R.legTop - 0.05) set(i, 'hip' + sd, 'body', smooth(R.legTop - 0.04, R.legTop + 0.01, y)); else set(i, 'hip' + sd, 'knee' + sd, smooth(R.kneeY + 0.015, R.kneeY - 0.015, y));
    } else if (armMask ? armMask[i] : y > R.armBand[0] && y < R.armBand[1] && (az > SH + 0.0015 || (rc < R.rod && az > R.root0))) { // arms: the rod and fist beyond the body edge, eased in at the root
      const [S, E] = z < 0 ? ['armS', 'armE'] : ['cardS', 'cardE'];
      if (az < R.root1) set(i, 'body', S, smooth(R.root0, R.root1, az)); else set(i, S, E, smooth(EL - 0.04, EL + 0.04, az)); // a soft elbow, no pinch at the wrist
    } else set(i, 'body', 'pelvis', 0);
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  let face = null;
  if (surf && F && F.area && opts.face !== false) {
    // where the real surface still rises above the fitted one (a frame edge, above the flattened area), lift the decal over it
    const C = 0.01, hi = new Map(), key = (y, z) => Math.round(y / C) + ':' + Math.round(z / C);
    for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (x < F.front || y < F.area[0] - 0.02 || y > F.area[1] + 0.02 || Math.abs(z) > F.area[2] + 0.02) continue;
      const k = key(y, z), dh = x - surf(y, z); if (dh > (hi.get(k) || 0)) hi.set(k, dh); }
    const above = (y, z) => { let m = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m = Math.max(m, hi.get(key(y + a * C, z + b * C)) || 0); return m; };
    face = makeFace(THREE, surf, F, { ...opts, above }); face.mesh.position.set(-PELVIS[0], -PELVIS[1], -PELVIS[2]); bones.body.add(face.mesh); // the body bone binds at the pelvis
  }
  return { geometry, bones, list, face, surf, rig: R };
}
