// SPDX-License-Identifier: Apache-2.0
// The page's payload (model space) -> a self-contained skinned GLB in glTF conventions (metres, +Y up, the character faces
// +Z, feet at y = 0), ready for Godot's importer: plain float attributes, no compression.
import { Document } from '@gltf-transform/core';
import { KHRMaterialsClearcoat, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions';

// model space (1.0 = height, +x front, +y up, +z the viewer's left) -> glTF: a -90 degree turn about Y and the scale.
// The turn maps (x, y, z) -> (-z, y, x); a rotation quaternion turns with it: (qx, qy, qz, qw) -> (-qz, qy, qx, qw).
export function frame(s) {
  return { p: (x, y, z) => [-z * s, y * s, x * s], n: (x, y, z) => [-z, y, x], q: (x, y, z, w) => [-z, y, x, w] };
}
const CLAMP = 33071, REPEAT = 10497, b64 = (s, T) => { const u8 = Buffer.from(s, 'base64'); return new T(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)); };
const map3 = (a, f) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) o.set(f(a[i], a[i + 1], a[i + 2]), i); return o; };
// unit normals; a zero normal (a vertex that only sits in zero-area triangles) becomes +Y: glTF requires unit length
const unit = (a) => { for (let i = 0; i < a.length; i += 3) { const l = Math.hypot(a[i], a[i + 1], a[i + 2]); if (l > 1e-12 && Number.isFinite(l)) { a[i] /= l; a[i + 1] /= l; a[i + 2] /= l; } else a.set([0, 1, 0], i); } return a; };
const indices = (a, n) => (n <= 65535 ? Uint16Array.from(a) : Uint32Array.from(a));
// TANGENT for a normal-mapped primitive (glTF frame, unit normals): xyz along +u, at right angles to the normal; w = +-1 so
// that cross(normal, tangent) * w points up the image (towards smaller v, glTF's UV origin is the top left). Per-triangle
// directions summed per vertex (Lengyel); a vertex with no usable uv direction gets any tangent at right angles.
function tangents(P, N, U, I) {
  const n = P.length / 3, t1 = new Float64Array(n * 3), t2 = new Float64Array(n * 3);
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k], b = I[k + 1], c = I[k + 2], du1 = U[b * 2] - U[a * 2], dv1 = U[a * 2 + 1] - U[b * 2 + 1], du2 = U[c * 2] - U[a * 2], dv2 = U[a * 2 + 1] - U[c * 2 + 1];
    const d = du1 * dv2 - du2 * dv1; if (!(Math.abs(d) > 1e-20)) continue;
    for (let j = 0; j < 3; j++) {
      const e1 = P[b * 3 + j] - P[a * 3 + j], e2 = P[c * 3 + j] - P[a * 3 + j], sd = (e1 * dv2 - e2 * dv1) / d, td = (e2 * du1 - e1 * du2) / d;
      for (const v of [a, b, c]) { t1[v * 3 + j] += sd; t2[v * 3 + j] += td; }
    }
  }
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; let tx = t1[i * 3], ty = t1[i * 3 + 1], tz = t1[i * 3 + 2];
    const dn = nx * tx + ny * ty + nz * tz; tx -= nx * dn; ty -= ny * dn; tz -= nz * dn;
    let l = Math.hypot(tx, ty, tz);
    if (!(l > 1e-9)) { [tx, ty, tz] = Math.abs(nx) < 0.9 ? [0, nz, -ny] : [-nz, 0, nx]; l = Math.hypot(tx, ty, tz); }
    tx /= l; ty /= l; tz /= l;
    const w = (ny * tz - nz * ty) * t2[i * 3] + (nz * tx - nx * tz) * t2[i * 3 + 1] + (nx * ty - ny * tx) * t2[i * 3 + 2] < 0 ? -1 : 1;
    out[i * 4] = tx; out[i * 4 + 1] = ty; out[i * 4 + 2] = tz; out[i * 4 + 3] = w;
  }
  return out;
}
// skin: renormalized, heaviest slot first, an unused slot is joint 0 with weight 0 (glTF)
function skin(joints16, weights) {
  const n = weights.length / 4, jt = Uint8Array.from(joints16), w = weights;
  for (let i = 0; i < n; i++) {
    const o = i * 4, s = w[o] + w[o + 1] + w[o + 2] + w[o + 3] || 1, sl = [0, 1, 2, 3].map((c) => [jt[o + c], w[o + c] / s]).sort((x, y) => y[1] - x[1]);
    sl.forEach(([j, v], c) => { jt[o + c] = v > 0 ? j : 0; w[o + c] = v; });
  }
  return { jt, w };
}

// payload: from bake/extract.mjs; src: readSourceMesh() for the mesh route (null for parts);
// o: { scale, loops: {clip: bool}, timeScale: {clip: n}, clipFace: {clip: face} (null for a pet), office: {clip: bool}, extras, generator }
export function buildDocument(payload, src, o) {
  const F = frame(o.scale), doc = new Document(), buf = doc.createBuffer('bin'), root = doc.getRoot();
  root.getAsset().generator = o.generator || 'Agent Office character kit (three.js r187, glTF-Transform)';
  const acc = (name, type, array) => doc.createAccessor(name).setType(type).setArray(array).setBuffer(buf);
  const used = new Set(), uname = (n) => { let k = n, i = 2; while (used.has(k)) k = `${n}_${i++}`; used.add(k); return k; };
  const strength = doc.createExtension(KHRMaterialsEmissiveStrength), coat = doc.createExtension(KHRMaterialsClearcoat);
  let usedStrength = false, usedCoat = false;

  const tex = {}, texRepeat = {};
  for (const t of payload.textures) { if (!t.png) continue; tex[t.id] = doc.createTexture(t.name).setImage(Buffer.from(t.png.split(',')[1], 'base64')).setMimeType('image/png'); texRepeat[t.id] = !!t.repeat; }
  let sourceTex = null;
  const wrap = (info, id) => { const w = id && texRepeat[id] ? REPEAT : CLAMP; info.setWrapS(w).setWrapT(w); };
  function material(m) {
    const mat = doc.createMaterial(uname(m.name)).setBaseColorFactor([...m.color, m.opacity]).setMetallicFactor(m.metalness).setRoughnessFactor(m.roughness)
      .setAlphaMode(m.transparent ? 'BLEND' : 'OPAQUE').setDoubleSided(m.doubleSided);
    const I = m.emissiveIntensity, E = m.emissive;
    if (E.some((v) => v > 0) && I > 0) { mat.setEmissiveFactor(I > 1 ? E : E.map((v) => v * I)); if (I > 1) { mat.setExtension('KHR_materials_emissive_strength', strength.createEmissiveStrength().setEmissiveStrength(I)); usedStrength = true; } }
    if (m.clearcoat > 0) { mat.setExtension('KHR_materials_clearcoat', coat.createClearcoat().setClearcoatFactor(m.clearcoat).setClearcoatRoughnessFactor(m.clearcoatRoughness)); usedCoat = true; }
    if (m.source && src) { // the mesh route's skin texture, as shipped
      sourceTex = sourceTex || doc.createTexture('body').setImage(src.image).setMimeType(src.mime);
      mat.setBaseColorTexture(sourceTex); const ti = mat.getBaseColorTextureInfo();
      if (src.sampler) { ti.setWrapS(src.sampler.wrapS).setWrapT(src.sampler.wrapT); if (src.sampler.minFilter) ti.setMinFilter(src.sampler.minFilter); if (src.sampler.magFilter) ti.setMagFilter(src.sampler.magFilter); }
    }
    if (m.map && tex[m.map]) { mat.setBaseColorTexture(tex[m.map]); wrap(mat.getBaseColorTextureInfo(), m.map); }
    if (m.emissiveMap && tex[m.emissiveMap]) { mat.setEmissiveTexture(tex[m.emissiveMap]); wrap(mat.getEmissiveTextureInfo(), m.emissiveMap); }
    if (m.normalMap && tex[m.normalMap]) { mat.setNormalTexture(tex[m.normalMap]).setNormalScale(m.normalScale); wrap(mat.getNormalTextureInfo(), m.normalMap); }
    if (m.roughnessMap && tex[m.roughnessMap]) { mat.setMetallicRoughnessTexture(tex[m.roughnessMap]); wrap(mat.getMetallicRoughnessTextureInfo(), m.roughnessMap); } // roughness in G, metalness in B (glTF)
    const x = {}; if (m.renderOrder) x.renderOrder = m.renderOrder; if (m.polygonOffset) x.polygonOffset = m.polygonOffset; if (!m.depthWrite) x.depthWrite = false;
    if (m.envMapIntensity != null) x.envMapIntensity = m.envMapIntensity; if (m.clearcoat > 0) x.clearcoat = [m.clearcoat, m.clearcoatRoughness]; // Godot's importer skips the clearcoat extension
    if (Object.keys(x).length) mat.setExtras(x);
    return mat;
  }
  const hasTex = (m) => !!(m.source || m.map || m.emissiveMap || m.normalMap || m.roughnessMap);

  // ---- the skinned body: one primitive per material ----
  const bodyMesh = doc.createMesh(payload.id);
  payload.body.forEach((B, k) => {
    const { jt, w } = skin(b64(B.joints, Uint16Array), b64(B.weights, Float32Array)), m = B.material, tag = `body${k}`;
    const prim = doc.createPrimitive().setMaterial(material(m))
      .setAttribute('POSITION', acc(`${tag}_position`, 'VEC3', map3(b64(B.pos, Float32Array), F.p)))
      .setAttribute('NORMAL', acc(`${tag}_normal`, 'VEC3', unit(map3(b64(B.nrm, Float32Array), F.n))))
      .setAttribute('JOINTS_0', acc(`${tag}_joints`, 'VEC4', jt)).setAttribute('WEIGHTS_0', acc(`${tag}_weights`, 'VEC4', w))
      .setIndices(acc(`${tag}_indices`, 'SCALAR', indices(b64(B.idx, Uint32Array), B.count)));
    if (hasTex(m) && B.uv) prim.setAttribute('TEXCOORD_0', acc(`${tag}_uv`, 'VEC2', b64(B.uv, Float32Array)));
    if (m.normalMap && B.uv) prim.setAttribute('TANGENT', acc(`${tag}_tangent`, 'VEC4', tangents(prim.getAttribute('POSITION').getArray(), prim.getAttribute('NORMAL').getArray(), b64(B.uv, Float32Array), b64(B.idx, Uint32Array))));
    bodyMesh.addPrimitive(prim);
  });

  // ---- the skeleton: the 13 bones at bind (T-pose, no rotations) ----
  const nodes = {}, scene = doc.createScene(payload.id), skinNode = doc.createSkin('skeleton'), ibm = new Float32Array(payload.bones.length * 16);
  root.setDefaultScene(scene);
  payload.bones.forEach((b, j) => {
    const nd = doc.createNode(b.name).setTranslation(F.p(...b.t)); nodes[b.name] = nd;
    (b.parent ? nodes[b.parent] : scene).addChild(nd); skinNode.addJoint(nd);
    const [x, y, z] = F.p(...b.world); ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], j * 16);
  });
  skinNode.setSkeleton(nodes[payload.bones[0].name]).setInverseBindMatrices(acc('inverse_bind', 'MAT4', ibm));
  scene.addChild(doc.createNode(payload.id + '_mesh').setMesh(bodyMesh).setSkin(skinNode).setExtras(o.extras || {}));

  // ---- attachments (props, worn items) and the face decal: one node per item under its bone ----
  for (const a of payload.attachments) {
    const mats = a.materials.map(material), mesh = doc.createMesh(a.node);
    for (const p of a.prims) {
      const m = a.materials[p.material], prim = doc.createPrimitive().setMaterial(mats[p.material])
        .setAttribute('POSITION', acc(`${a.node}_position`, 'VEC3', map3(b64(p.pos, Float32Array), F.p)))
        .setAttribute('NORMAL', acc(`${a.node}_normal`, 'VEC3', unit(map3(b64(p.nrm, Float32Array), F.n))))
        .setIndices(acc(`${a.node}_indices`, 'SCALAR', indices(b64(p.idx, Uint32Array), p.count)));
      if (hasTex(m)) prim.setAttribute('TEXCOORD_0', acc(`${a.node}_uv`, 'VEC2', b64(p.uv, Float32Array))); // UVs only where a texture reads them
      if (m.normalMap) prim.setAttribute('TANGENT', acc(`${a.node}_tangent`, 'VEC4', tangents(prim.getAttribute('POSITION').getArray(), prim.getAttribute('NORMAL').getArray(), b64(p.uv, Float32Array), b64(p.idx, Uint32Array))));
      mesh.addPrimitive(prim);
    }
    nodes[a.bone].addChild(doc.createNode(a.node).setMesh(mesh).setExtras({ item: a.key, bone: a.bone }));
  }
  if (!usedStrength) strength.dispose(); if (!usedCoat) coat.dispose();

  // ---- clips: 30 fps keys, LINEAR (quaternion slerp), one shared time track per clip ----
  for (const c of payload.clips) {
    const anim = doc.createAnimation(c.name).setExtras({ loop: o.loops[c.name], timeScale: o.timeScale[c.name] || 1, // a pet's clips have no face
      ...(o.clipFace ? { face: o.clipFace[c.name] || 'neutral', officeOnly: !!(o.office && o.office[c.name]) } : {}) });
    const input = acc(`${c.name}_time`, 'SCALAR', b64(c.times, Float32Array));
    for (const tr of c.tracks) {
      let v = b64(tr.values, Float32Array);
      if (tr.path === 'rotation') {
        const q = new Float32Array(v.length);
        for (let i = 0; i < v.length; i += 4) { q.set(F.q(v[i], v[i + 1], v[i + 2], v[i + 3]), i);
          if (i && q[i] * q[i - 4] + q[i + 1] * q[i - 3] + q[i + 2] * q[i - 2] + q[i + 3] * q[i - 1] < 0) for (let k = 0; k < 4; k++) q[i + k] = -q[i + k]; } // one hemisphere: no long-way slerps
        v = q;
      } else v = map3(v, F.p);
      const smp = doc.createAnimationSampler().setInput(input).setOutput(acc(`${c.name}_${tr.node}_${tr.path}`, tr.path === 'rotation' ? 'VEC4' : 'VEC3', v)).setInterpolation('LINEAR');
      anim.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(nodes[tr.node]).setTargetPath(tr.path).setSampler(smp));
    }
  }
  return doc;
}
