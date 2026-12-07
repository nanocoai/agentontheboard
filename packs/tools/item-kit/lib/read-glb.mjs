// SPDX-License-Identifier: Apache-2.0
// A small glTF binary reader with no dependencies (the checks run in CI before any install): the JSON, the meshes'
// positions and normals in scene space (node transforms applied), triangle and primitive counts, materials, pictures.
import { readFileSync } from 'node:fs';

const COMPONENTS = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function parseGLB(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glTF binary (no glTF magic)');
  if (buf.readUInt32LE(4) !== 2) throw new Error(`glTF version ${buf.readUInt32LE(4)}, not 2`);
  let o = 12, json = null, bin = null;
  while (o + 8 <= buf.length) {
    const len = buf.readUInt32LE(o), type = buf.readUInt32LE(o + 4), body = buf.subarray(o + 8, o + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(body.toString('utf8')); else if (type === 0x004e4942) bin = body;
    o += 8 + len;
  }
  if (!json) throw new Error('no JSON chunk');
  return { json, bin };
}

// an accessor as a plain array of numbers (byteStride and normalized integers handled)
export function accessor(g, i) {
  const { json, bin } = g, a = json.accessors[i], [, bytes] = COMPONENTS[a.componentType], n = SIZES[a.type], out = new Float64Array(a.count * n);
  if (a.bufferView == null) return out; // all zero (sparse accessors are not used by the kits)
  const bv = json.bufferViews[a.bufferView], stride = bv.byteStride || n * bytes, base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const read = { 5120: (p) => dv.getInt8(p), 5121: (p) => dv.getUint8(p), 5122: (p) => dv.getInt16(p, true), 5123: (p) => dv.getUint16(p, true), 5125: (p) => dv.getUint32(p, true), 5126: (p) => dv.getFloat32(p, true) }[a.componentType];
  const norm = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 0;
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { let v = read(base + k * stride + c * bytes); if (norm) v = Math.max(v / norm, -1); out[k * n + c] = v; }
  return out;
}

const mul = (a, b) => { const o = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function local(n) {
  if (n.matrix) return n.matrix.slice();
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}

// The model: { json, nodes, meshes, primitives, triangles, vertices, materials: [names], nodeNames, emissive: { material
// name: whether it glows }, images: [{ mime, width, height }],
// points: Float64Array (every vertex in scene space), tris: Float64Array (every triangle in scene space, 9 numbers each),
// normalsOk, skins, animations, bounds: { min, max }, extensions }
export function readModel(file) {
  const buf = readFileSync(file), g = parseGLB(buf), J = g.json, scene = J.scenes ? J.scenes[J.scene ?? 0] : null;
  const out = { bytes: buf.length, json: J, nodes: (J.nodes || []).length, meshes: (J.meshes || []).length, primitives: 0, triangles: 0, vertices: 0,
    materials: (J.materials || []).map((m) => m.name || ''), nodeNames: (J.nodes || []).map((n) => n.name || ''),
    emissive: Object.fromEntries((J.materials || []).map((m) => [m.name || '', (m.emissiveFactor || [0, 0, 0]).some((v) => v > 0)])),
    skins: (J.skins || []).length, animations: (J.animations || []).length,
    extensions: J.extensionsUsed || [], images: [], normalsOk: true, problems: [] };
  const pts = [], tris = [];
  const visit = (ni, parent) => {
    const n = J.nodes[ni], M = mul(parent, local(n));
    if (n.mesh != null) for (const p of J.meshes[n.mesh].primitives) {
      out.primitives++;
      if ((p.mode ?? 4) !== 4) out.problems.push(`mesh ${J.meshes[n.mesh].name}: primitive mode ${p.mode} (only triangles)`);
      const P = accessor(g, p.attributes.POSITION), N = p.attributes.NORMAL != null ? accessor(g, p.attributes.NORMAL) : null, nv = P.length / 3;
      out.vertices += nv; out.triangles += (p.indices != null ? J.accessors[p.indices].count : nv) / 3;
      if (!N) out.normalsOk = false;
      const first = pts.length / 3, idx = p.indices != null ? accessor(g, p.indices) : null, ni3 = idx ? idx.length : nv;
      for (let i = 0; i < nv; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        pts.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
        if (N && Math.abs(Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) - 1) > 0.01) out.normalsOk = false;
      }
      for (let i = 0; i + 2 < ni3; i += 3) for (let c = 0; c < 3; c++) { const v = (first + (idx ? idx[i + c] : i + c)) * 3; tris.push(pts[v], pts[v + 1], pts[v + 2]); }
    }
    for (const c of n.children || []) visit(c, M);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of scene ? scene.nodes || [] : []) visit(r, I);
  out.points = Float64Array.from(pts); out.tris = Float64Array.from(tris);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 3) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], pts[i + c]); max[c] = Math.max(max[c], pts[i + c]); }
  out.bounds = { min, max };
  for (const im of J.images || []) {
    const bv = im.bufferView != null ? J.bufferViews[im.bufferView] : null, data = bv ? g.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength) : null;
    const png = data && data.length > 24 && data.toString('latin1', 1, 4) === 'PNG', jpg = data && data[0] === 0xff && data[1] === 0xd8;
    let width = null, height = null;
    if (png) { width = data.readUInt32BE(16); height = data.readUInt32BE(20); }
    else if (jpg) for (let o = 2; o + 9 < data.length;) { if (data[o] !== 0xff) break; const m = data[o + 1], len = data.readUInt16BE(o + 2); if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { height = data.readUInt16BE(o + 5); width = data.readUInt16BE(o + 7); break; } o += 2 + len; }
    out.images.push({ name: im.name || '', mime: im.mimeType || (im.uri ? 'uri' : ''), width, height });
  }
  return out;
}
