// SPDX-License-Identifier: Apache-2.0
// Read a baked GLB back with glTF-Transform and check it: counts, names, hierarchy, skin maths, clips, normals, bounds.
import { getBounds } from '@gltf-transform/core';
import { readFileSync } from 'node:fs';
import { io } from './source.mjs';

const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

// expect: { bones: [names in order], clips: [names] (exact list) or requiredClips: [names], attachments: [{node, bone}], face: bool }
export async function validateGLB(file, expect) {
  const doc = await (await io()).read(file), r = doc.getRoot(), problems = [];
  const nodes = r.listNodes(), skins = r.listSkins(), anims = r.listAnimations(), meshes = r.listMeshes();
  if (skins.length !== 1) problems.push(`skins: ${skins.length} (want 1)`);
  const skin = skins[0], joints = skin ? skin.listJoints() : [], jn = joints.map((j) => j.getName());
  if (jn.join() !== expect.bones.join()) problems.push(`joints ${jn.join()} != ${expect.bones.join()}`);
  // every joint's world matrix x its inverse bind matrix = identity (the bind pose is the node pose)
  const ibm = skin && skin.getInverseBindMatrices(); let ibmErr = 0;
  if (ibm) joints.forEach((j, i) => { const m = mul(j.getWorldMatrix(), Array.from(ibm.getElement(i, new Array(16)))); for (let k = 0; k < 16; k++) ibmErr = Math.max(ibmErr, Math.abs(m[k] - (k % 5 === 0 ? 1 : 0))); });
  if (ibmErr > 1e-4) problems.push(`inverse bind error ${ibmErr}`);
  // the skinned body: weights sum to 1, joints in range, no joint index on a zero weight; its bind-pose bounds
  const body = nodes.find((n) => n.getSkin());
  if (!body || !body.getMesh()) { problems.push('no skinned mesh node'); return { file, problems }; }
  let wErr = 0, jMax = 0, zeroJ = 0, vertices = 0, triangles = 0; const w = [0, 0, 0, 0], jj = [0, 0, 0, 0], bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
  for (const bp of body.getMesh().listPrimitives()) {
    const P = bp.getAttribute('POSITION'), W = bp.getAttribute('WEIGHTS_0'), J = bp.getAttribute('JOINTS_0');
    if (!W || !J) { problems.push('body primitive without skin attributes'); continue; }
    for (let i = 0; i < W.getCount(); i++) { W.getElement(i, w); J.getElement(i, jj); wErr = Math.max(wErr, Math.abs(w[0] + w[1] + w[2] + w[3] - 1)); jMax = Math.max(jMax, ...jj); for (let c = 0; c < 4; c++) if (w[c] === 0 && jj[c] !== 0) zeroJ++; }
    const mn = P.getMin([]), mx = P.getMax([]); for (let k = 0; k < 3; k++) { bmin[k] = Math.min(bmin[k], mn[k]); bmax[k] = Math.max(bmax[k], mx[k]); }
    vertices += P.getCount(); triangles += (bp.getIndices() ? bp.getIndices().getCount() : P.getCount()) / 3;
  }
  if (wErr > 1e-5) problems.push(`weights off by ${wErr}`); if (jMax >= joints.length) problems.push(`joint index ${jMax}`);
  if (zeroJ) problems.push(`${zeroJ} joint slots with weight 0 but a joint index (glTF wants 0)`);
  // every NORMAL of every primitive has unit length (glTF requires it)
  let nBad = 0; const nv = [0, 0, 0];
  for (const m of meshes) for (const pr of m.listPrimitives()) { const N = pr.getAttribute('NORMAL'); if (N) for (let i = 0; i < N.getCount(); i++) { N.getElement(i, nv); if (Math.abs(Math.hypot(...nv) - 1) > 5e-4) nBad++; } }
  if (nBad) problems.push(`${nBad} normals not of unit length`);
  // a normal-mapped primitive carries TANGENT: unit xyz, w = +1 or -1
  let tMiss = 0, tBad = 0; const tv = [0, 0, 0, 0];
  for (const m of meshes) for (const pr of m.listPrimitives()) { if (!pr.getMaterial() || !pr.getMaterial().getNormalTexture()) continue; const T = pr.getAttribute('TANGENT'); if (!T) { tMiss++; continue; }
    for (let i = 0; i < T.getCount(); i++) { T.getElement(i, tv); if (Math.abs(Math.hypot(tv[0], tv[1], tv[2]) - 1) > 5e-4 || Math.abs(Math.abs(tv[3]) - 1) > 1e-6) tBad++; } }
  if (tMiss) problems.push(`${tMiss} normal-mapped primitives without TANGENT`); if (tBad) problems.push(`${tBad} tangents not unit length or w not +-1`);
  // attachments under the right bone; the face decal under body
  for (const a of expect.attachments || []) { const nd = nodes.find((n) => n.getName() === a.node); const par = nd && nd.getParentNode(); if (!nd || !par || par.getName() !== a.bone) problems.push(`${a.node} not under ${a.bone}`); }
  if (expect.face && !nodes.some((n) => n.getName() === 'face' && n.getParentNode() && n.getParentNode().getName() === 'body')) problems.push('no face node under body');
  const mats = r.listMaterials().map((m) => m.getName());
  if (expect.face && !mats.includes('face')) problems.push('no face material');
  // clips: names, one channel per bone (except root) + pelvis translation (+ the school's skirt translation), keys at 30 fps
  const clips = anims.map((a) => { const ch = a.listChannels(), inp = ch[0].getSampler().getInput(); return { name: a.getName(), channels: ch.length, keys: inp.getCount(), duration: +inp.getMax([])[0].toFixed(4) }; });
  const cn = clips.map((c) => c.name);
  if (expect.clips && cn.join() !== expect.clips.join()) problems.push(`clips ${cn.join()} != ${expect.clips.join()}`);
  for (const need of expect.requiredClips || []) if (!cn.includes(need)) problems.push(`missing clip ${need}`);
  const perClip = expect.bones.length - 1 + 1 + (expect.bones.includes('skirt') ? 1 : 0); // a rotation per bone except root, plus pelvis translation (and skirt's)
  for (const c of clips) if (c.channels !== perClip) problems.push(`${c.name}: ${c.channels} channels (want ${perClip})`);
  // the whole model's size, for the budgets in check.mjs: every mesh (attachments too), every embedded picture
  let allVertices = 0, allTriangles = 0;
  for (const m of meshes) for (const pr of m.listPrimitives()) { const P = pr.getAttribute('POSITION'), I = pr.getIndices(); if (!P) continue;
    allVertices += P.getCount(); allTriangles += (I ? I.getCount() : P.getCount()) / 3; }
  // per mesh node, for a character whose looks group nodes it shows one at a time (check.mjs, drawnAtOnce)
  const perNode = nodes.filter((n) => n.getMesh()).map((n) => { let v = 0, t = 0; const ps = n.getMesh().listPrimitives();
    for (const pr of ps) { const P = pr.getAttribute('POSITION'), I = pr.getIndices(); if (P) { v += P.getCount(); t += (I ? I.getCount() : P.getCount()) / 3; } }
    const nb = getBounds(n); // in the scene's frame at the bind pose (an attachment under its bone)
    return { node: n.getName(), vertices: v, triangles: t, primitives: ps.length, min: nb.min.map((x) => +x.toFixed(4)), max: nb.max.map((x) => +x.toFixed(4)) }; });
  const textureSizes = r.listTextures().map((t) => { const sz = t.getSize(); return { name: t.getName() || t.getURI() || '(unnamed)', mime: t.getMimeType(), width: sz ? sz[0] : null, height: sz ? sz[1] : null }; });
  const b = getBounds(r.listScenes()[0]);
  return {
    file, bytes: readFileSync(file).length, nodes: nodes.length, meshes: meshes.length, primitives: meshes.reduce((s, m) => s + m.listPrimitives().length, 0),
    materials: mats, textures: r.listTextures().length, skins: skins.length, joints: jn.length, jointNames: jn, animations: clips.length, clips,
    vertices, triangles, allVertices, allTriangles, perNode, textureSizes, bounds: { min: b.min.map((v) => +v.toFixed(4)), max: b.max.map((v) => +v.toFixed(4)) },
    body: { min: bmin.map((v) => +v.toFixed(4)), max: bmax.map((v) => +v.toFixed(4)), height: +(bmax[1] - bmin[1]).toFixed(4) },
    ibmError: ibmErr, weightError: wErr, problems,
  };
}
