// SPDX-License-Identifier: Apache-2.0
// Runs in headless Chrome. Builds one character with the kit (parts route: def.build; mesh route: the mesh arrays sent by
// Node) and hands back plain arrays in model space (1.0 = height, feet at y = 0, +x = front): the skinned body (one entry
// per material), the bones at bind (a person's T-pose, a pet standing square), every attachment and the face decal in its
// bone's frame, every clip, and the face atlas. Node turns that into the GLB (bake/glb.mjs).
import { facesOf, makeFace } from '../rig/face.mjs';
import { buildFromMesh } from '../rig/mesh.mjs';
import { MOVE_NAMES, makeClip, mirroredFor, movesOf, smooth } from '../rig/moves.mjs';
import * as PARTS from '../rig/parts.mjs';
import { PET_BONE_NAMES, PET_MOVE_NAMES, buildPetFromMesh, makePetClip, makePetSkeleton, petRigWith } from '../rig/pet.mjs';
import { boneNamesOf, makeSkeleton, rigWith } from '../rig/skeleton.mjs';
import { renderFaceAtlas } from './atlas.mjs';

export function toB64(a) { const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
export function fromB64(s, T) { const bin = atob(s), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new T(u8.buffer); }

// lossless weld: vertices with bit-identical position, normal and uv become one; triangles that collapse are dropped
function weld(pos, nrm, uv, idx) {
  const n = pos.length / 3, seen = new Map(), P = [], N = [], U = [], remap = new Uint32Array(n), f = new Float32Array(8), k = new Uint32Array(f.buffer);
  for (let i = 0; i < n; i++) {
    f[0] = pos[i * 3]; f[1] = pos[i * 3 + 1]; f[2] = pos[i * 3 + 2]; f[3] = nrm[i * 3]; f[4] = nrm[i * 3 + 1]; f[5] = nrm[i * 3 + 2]; f[6] = uv[i * 2]; f[7] = uv[i * 2 + 1];
    const key = k.join(','); let j = seen.get(key);
    if (j === undefined) { j = P.length / 3; seen.set(key, j); P.push(f[0], f[1], f[2]); N.push(f[3], f[4], f[5]); U.push(f[6], f[7]); }
    remap[i] = j;
  }
  const I = []; for (let i = 0; i < idx.length; i += 3) { const a = remap[idx[i]], b = remap[idx[i + 1]], c = remap[idx[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  return { pos: Float32Array.from(P), nrm: Float32Array.from(N), uv: Float32Array.from(U), idx: I };
}

// material → plain numbers (+ texture ids); textures go out as PNG data URLs (keyed by the texture object: with
// Math.random stubbed, three's uuids all repeat)
function matInfo(THREE, m, textures, key) {
  const texRef = (t) => {
    if (!t) return null;
    if (!textures.has(t)) textures.set(t, { id: 't' + textures.size, name: t.name || key, png: t.image && t.image.toDataURL ? t.image.toDataURL('image/png') : null, repeat: t.wrapS === THREE.RepeatWrapping });
    return textures.get(t).id;
  };
  return { name: m.name || key, color: m.color.toArray(), opacity: m.opacity, transparent: !!m.transparent, depthWrite: m.depthWrite !== false, doubleSided: m.side === THREE.DoubleSide,
    roughness: m.roughness, metalness: m.metalness, emissive: m.emissive.toArray(), emissiveIntensity: m.emissiveIntensity,
    clearcoat: m.clearcoat || 0, clearcoatRoughness: m.clearcoatRoughness || 0,
    map: texRef(m.map), emissiveMap: texRef(m.emissiveMap), normalMap: texRef(m.normalMap), normalScale: m.normalMap ? m.normalScale.x : 1,
    roughnessMap: texRef(m.roughnessMap),
    polygonOffset: m.polygonOffset ? [m.polygonOffsetFactor, m.polygonOffsetUnits] : null };
}

// one attachment (a prop, a worn item, the face decal): every mesh under `root`, moved into the bone's bind frame and
// merged per material (flipY textures: v is flipped to glTF's top-left origin)
function collect(THREE, bone, root, node, key, textures) {
  root.updateMatrixWorld(true);
  const inv = bone.matrixWorld.clone().invert(), groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const m = o.material, rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const info = { ...matInfo(THREE, m, textures, key), renderOrder: o.renderOrder || 0 }; delete info.name;
    const flipV = !!((m.map && m.map.flipY) || (m.emissiveMap && m.emissiveMap.flipY));
    const sig = JSON.stringify(info); if (!groups.has(sig)) groups.set(sig, { info, label: m.name, parts: [] });
    const g = o.geometry.clone(); if (!g.attributes.normal) g.computeVertexNormals(); g.applyMatrix4(rel);
    const P = g.attributes.position, U = g.attributes.uv, n = P.count;
    const idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
    if (rel.determinant() < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    const uv = new Float32Array(n * 2); if (U) for (let i = 0; i < n; i++) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = flipV ? 1 - U.getY(i) : U.getY(i); }
    groups.get(sig).parts.push(weld(P.array, g.attributes.normal.array, uv, idx));
  });
  const list = [...groups.values()], materials = list.map((gr, i) => ({ name: gr.label || (list.length === 1 ? key : `${key}_${i + 1}`), ...gr.info }));
  const prims = list.map((gr, mi) => {
    let nv = 0, ni = 0; for (const p of gr.parts) { nv += p.pos.length / 3; ni += p.idx.length; }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni); let ov = 0, oi = 0;
    for (const p of gr.parts) { pos.set(p.pos, ov * 3); nrm.set(p.nrm, ov * 3); uv.set(p.uv, ov * 2); for (let i = 0; i < p.idx.length; i++) idx[oi + i] = p.idx[i] + ov; ov += p.pos.length / 3; oi += p.idx.length; }
    return { material: mi, count: nv, pos: toB64(pos), nrm: toB64(nrm), uv: toB64(uv), idx: toB64(idx) };
  });
  return { node, bone: bone.name, key, materials, prims };
}

// the kit handed to a character's build(THREE, kit): shapes, bindings, materials, its rig numbers
function partsKit(THREE, R, doc) {
  const k = { THREE, rig: R, doc, mat: PARTS.materials(THREE, doc), smooth };
  for (const [name, f] of Object.entries(PARTS)) if (typeof f === 'function' && !(name in k)) k[name] = f;
  return k;
}

// The two kinds of character: a person (the 13-bone rig, the classroom's with its skirt bone, the 35 moves, a live face)
// and a pet (8 bones, 5 moves, no face).
const PERSON = { names: boneNamesOf, moves: MOVE_NAMES, rigWith, skeleton: makeSkeleton, clip: makeClip };
const PET = { names: () => PET_BONE_NAMES, moves: PET_MOVE_NAMES, rigWith: petRigWith, skeleton: makePetSkeleton, clip: makePetClip };

// def: the character module's default export. input: { mesh: {pos, uv, idx} (mesh route, base64), faceRes, fps }
export function bakeCharacter(THREE, def, input) {
  const rnd = Math.random; Math.random = () => 0.5; // the face seeds its blink timer from Math.random: keep the bake deterministic
  try {
    const pet = def.kind === 'pet', K = pet ? PET : PERSON;
    let R = K.rigWith(def.rig);
    const doc = document, textures = new Map(), res = input.faceRes || 256;
    let bones, list, face = null, bodyPrims = [], attach = [];
    if (typeof def.build === 'function') { // ---- parts route ----
      ({ bones, list } = K.skeleton(THREE, R));
      const built = def.build(THREE, partsKit(THREE, R, doc));
      bodyPrims = PARTS.mergeParts(THREE, built.parts, K.names(R));
      if (!pet && def.face && built.faceSurface) { face = makeFace(THREE, built.faceSurface, def.face, { document: doc, res }); face.mesh.position.set(-R.pelvis[0], -R.pelvis[1], -R.pelvis[2]); bones.body.add(face.mesh); }
      attach = built.attach || [];
    } else { // ---- mesh route ----
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(fromB64(input.mesh.pos, Float32Array), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(fromB64(input.mesh.uv, Float32Array), 2));
      g.setIndex(new THREE.BufferAttribute(fromB64(input.mesh.idx, Uint32Array), 1));
      const r = pet ? buildPetFromMesh(THREE, g, def) : buildFromMesh(THREE, g, def, { document: doc, res });
      ({ bones, list } = r); if (!pet) face = r.face; else R = r.rig; // a pet's leg pivots come from its mesh
      const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, ...(def.material || {}) }); m.name = (pet && def.materialName) || 'body';
      bodyPrims = [{ material: m, geometry: r.geometry, source: true }];
      attach = typeof def.attach === 'function' ? def.attach(THREE, partsKit(THREE, R, doc)) : [];
    }
    const top = new THREE.Group(); top.add(bones.root);
    const world = {}; top.updateMatrixWorld(true); for (const b of list) world[b.name] = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).toArray();
    // attachments come in model space at bind: hang them under their bone
    const att = [];
    for (const a of attach) { const w = world[a.bone]; if (!w) throw new Error(`${def.id}: attachment ${a.name} on unknown bone ${a.bone}`);
      const holder = new THREE.Group(); holder.position.set(-w[0], -w[1], -w[2]); holder.add(a.object); bones[a.bone].add(holder); }
    top.updateMatrixWorld(true);
    for (const a of attach) att.push(collect(THREE, bones[a.bone], a.object, a.name, a.name, textures));
    if (face) { const fa = collect(THREE, bones.body, face.mesh, 'face', 'face', textures); fa.materials[0].name = 'face'; att.push(fa); }

    // the skinned body: one entry per material
    let bb = new THREE.Box3();
    const body = bodyPrims.map((p, i) => { const g = p.geometry, A = g.attributes; bb.expandByObject(new THREE.Mesh(g));
      const mi = matInfo(THREE, p.material, textures, 'body_' + i); if (p.source) mi.source = true;
      return { material: mi, count: A.position.count, pos: toB64(A.position.array), nrm: toB64(A.normal.array), uv: A.uv ? toB64(A.uv.array) : null,
        joints: toB64(Uint16Array.from(A.skinIndex.array)), weights: toB64(Float32Array.from(A.skinWeight.array)), idx: toB64(Uint32Array.from(g.index.array)) }; });
    const bonesOut = list.map((b) => ({ name: b.name, parent: b.parent && b.parent.isBone ? b.parent.name : null, t: b.position.toArray(), world: world[b.name] }));
    if (bonesOut.map((b) => b.name).join() !== K.names(R).join()) throw new Error('bone order');

    let atlas = null;
    if (face) {
      atlas = renderFaceAtlas(THREE, facesOf(def.face), face, def.face, { res }); // the vocabulary and the extras the character lists
      const ft = textures.get(face.mesh.material.map); ft.png = atlas.glbTile; ft.name = 'face'; // the GLB's own face texture: the resting face (neutral, open)
      delete atlas.glbTile;
    }
    for (const a of att) for (const p of a.prims) { const P = fromB64(p.pos, Float32Array); for (let i = 0; i < P.length; i += 3) bb.expandByPoint(new THREE.Vector3(P[i], P[i + 1], P[i + 2]).add(new THREE.Vector3(...world[a.bone]))); }

    const clips = (pet ? K.moves : movesOf(def)).map((name) => {
      const c = K.clip(THREE, bones, R, name, input.fps || 30, !pet && mirroredFor(def, name)); // a right-handed racket: its racket moves mirrored
      return { name, duration: c.duration, times: toB64(c.tracks[0].times),
        tracks: c.tracks.map((tr) => { const [node, prop] = tr.name.split('.'); return { node, path: prop === 'quaternion' ? 'rotation' : 'translation', values: toB64(tr.values) }; }) };
    });
    return { id: def.id, kind: pet ? 'pet' : 'person', route: typeof def.build === 'function' ? 'parts' : 'mesh', rig: R, body, bones: bonesOut, attachments: att, textures: [...textures.values()], clips, face: atlas,
      bounds: { min: bb.min.toArray(), max: bb.max.toArray() } };
  } finally { Math.random = rnd; }
}
