// SPDX-License-Identifier: Apache-2.0
// glTF I/O and the mesh route's source model (first mesh, world transform applied).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

let IO = null;
export async function io() { // every extension, meshopt for packed sources
  if (IO) return IO;
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  IO = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return IO;
}

// The source's front in its own file (glTF frame, +Y up). Most glTF models face +Z; the kit's model space faces +x with
// +z on the viewer's left. Each entry turns (x, z) about the y axis so the front lands on +x (a rotation: winding is kept).
export const FACINGS = { '+z': (x, z) => [z, -x], '+x': (x, z) => [x, z], '-z': (x, z) => [-z, x], '-x': (x, z) => [-x, -z] };
export function toModelSpace(pos, facing = '+z') {
  const f = FACINGS[facing]; if (!f) throw new Error(`facing "${facing}": use one of ${Object.keys(FACINGS).join(', ')}`);
  for (let i = 0; i < pos.length; i += 3) { const [x, z] = f(pos[i], pos[i + 2]); pos[i] = x; pos[i + 2] = z; }
  return pos;
}

// The character's first mesh as plain arrays: world-space positions (KHR_mesh_quantization ints -> floats, the node's
// world matrix applied), UVs, indices, and the base colour image (kept byte for byte for the GLB).
export async function readSourceMesh(file) {
  const doc = await (await io()).read(file);
  const node = doc.getRoot().listNodes().find((n) => n.getMesh());
  if (!node) throw new Error(`${file}: no mesh`);
  const prim = node.getMesh().listPrimitives()[0], M = node.getWorldMatrix();
  const P = prim.getAttribute('POSITION'), U = prim.getAttribute('TEXCOORD_0'), n = P.getCount();
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), t = [0, 0, 0], u = [0, 0];
  for (let i = 0; i < n; i++) {
    P.getElement(i, t); const [x, y, z] = t;
    pos[i * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[i * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[i * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
    U.getElement(i, u); uv[i * 2] = u[0]; uv[i * 2 + 1] = u[1];
  }
  const mat = prim.getMaterial(), tex = mat && mat.getBaseColorTexture(), info = mat && mat.getBaseColorTextureInfo();
  if (!tex) throw new Error(`${file}: no base colour texture`);
  return {
    pos, uv, idx: Uint32Array.from(prim.getIndices().getArray()), count: n,
    image: tex.getImage(), mime: tex.getMimeType(), size: tex.getSize(),
    sampler: info ? { wrapS: info.getWrapS(), wrapT: info.getWrapT(), minFilter: info.getMinFilter(), magFilter: info.getMagFilter() } : null,
  };
}
