// SPDX-License-Identifier: Apache-2.0
// The page's payload -> a GLB: one node named after the item holding one mesh, one primitive per material (POSITION,
// NORMAL, indices; no UVs, no textures), plain PBR materials (base colour, roughness, metalness, emission with
// KHR_materials_emissive_strength above 1, BLEND for see-through ones), and under it a node per moving part (its name,
// at its pivot, with a mesh of its own). A material is written once and shared by every mesh that uses it, so a move
// of a material changes it everywhere. No animation clips: the item's motion moves the parts (spec/docs/packs.md,
// "Moving parts"). Metres, +Y up, +Z the front; the origin is the slot's anchor (spec/docs/packs.md, "Items").
// Written by glTF-Transform from the character kit's dependencies.
import { load } from './deps.mjs';

export const ITEM_KIT_VERSION = 'agent-office-item-kit/0.1';

const b64 = (s, T) => { const u8 = Buffer.from(s, 'base64'); return new T(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)); };
// unit normals; a zero normal becomes +Y (glTF requires unit length)
const unit = (a) => { for (let i = 0; i < a.length; i += 3) { const l = Math.hypot(a[i], a[i + 1], a[i + 2]); if (l > 1e-12 && Number.isFinite(l)) { a[i] /= l; a[i + 1] /= l; a[i + 2] /= l; } else a.set([0, 1, 0], i); } return a; };

// payload: { id, prims: [{ material, count, pos, nrm, idx }], parts: [{ name, translation, prims }] }; extras: written on
// the item's node
export async function itemDocument(payload, extras = {}) {
  const { Document } = await load('@gltf-transform/core'), { KHRMaterialsEmissiveStrength } = await load('@gltf-transform/extensions');
  const doc = new Document(), buf = doc.createBuffer('bin'), root = doc.getRoot();
  root.getAsset().generator = 'Agent Office item kit (three.js, glTF-Transform)';
  const acc = (name, type, array) => doc.createAccessor(name).setType(type).setArray(array).setBuffer(buf);
  const strength = doc.createExtension(KHRMaterialsEmissiveStrength); let usedStrength = false;
  const mats = new Map(); // name -> material: one per name, shared by the still model and the parts
  const material = (m) => {
    if (mats.has(m.name)) return mats.get(m.name);
    const mat = doc.createMaterial(m.name).setBaseColorFactor([...m.color, m.opacity]).setMetallicFactor(m.metalness).setRoughnessFactor(m.roughness)
      .setAlphaMode(m.transparent ? 'BLEND' : 'OPAQUE').setDoubleSided(m.doubleSided);
    const I = m.emissiveIntensity, E = m.emissive;
    if (E.some((v) => v > 0) && I > 0) {
      mat.setEmissiveFactor(I > 1 ? E : E.map((v) => v * I));
      if (I > 1) { mat.setExtension('KHR_materials_emissive_strength', strength.createEmissiveStrength().setEmissiveStrength(I)); usedStrength = true; }
    }
    mats.set(m.name, mat); return mat;
  };
  const meshOf = (name, prims) => {
    const mesh = doc.createMesh(name);
    prims.forEach((p, k) => {
      const idx = b64(p.idx, Uint32Array), tag = `${name}_${k}`;
      mesh.addPrimitive(doc.createPrimitive().setMaterial(material(p.material))
        .setAttribute('POSITION', acc(`${tag}_position`, 'VEC3', b64(p.pos, Float32Array)))
        .setAttribute('NORMAL', acc(`${tag}_normal`, 'VEC3', unit(b64(p.nrm, Float32Array))))
        .setIndices(acc(`${tag}_indices`, 'SCALAR', p.count <= 65535 ? Uint16Array.from(idx) : idx)));
    });
    return mesh;
  };
  const scene = doc.createScene(payload.id);
  root.setDefaultScene(scene);
  const top = doc.createNode(payload.id).setExtras({ ...extras, kit: ITEM_KIT_VERSION });
  if (payload.prims.length) top.setMesh(meshOf(payload.id, payload.prims));
  for (const part of payload.parts || []) top.addChild(doc.createNode(part.name).setTranslation(part.translation).setMesh(meshOf(`${payload.id}_${part.name}`, part.prims)));
  scene.addChild(top);
  if (!usedStrength) strength.dispose();
  return doc;
}

// GLB bytes (a Uint8Array) for a payload
export async function itemGLB(payload, extras) {
  const { io } = await import('../../character-kit/bake/source.mjs');
  return (await io()).writeBinary(await itemDocument(payload, extras));
}
