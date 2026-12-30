// SPDX-License-Identifier: Apache-2.0
// A few things of the pack have colours that one knows from somewhere else: the cap, the signs that rain, the dragon, the guitar. This page has
// its own for them: the name of the paint in the model and its colour here (light: of the light that the thing gives). The packer
// (pack_items.mjs), the small pictures in own/ (own_pictures.mjs) and the film of the site (site/tools/film.mjs) all take them from here.
// When the pack has other colours itself, all this can go
export const OURS = {
  'propeller-cap': { red: '#e8743b', yellow: '#f6e7cd', blue: '#2a9088', green: '#74457f', blade: '#e5ab3c', blade2: '#e5ab3c' },
  'code-rain': { light: '#ffb03a' },
  dragon: { body: '#52bda2', belly: '#fff1d6', spikes: '#ff7f64', wings: '#ffcca6', horns: '#fff3dc', light: '#52bda2' },
  guitar: { body: '#8fd6c0', guard: '#4a2e20', light: '#8fd6c0' },
}
const linear = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
/** The model of a thing (the bytes of its GLB file) in this page's own paints. Without any it is the same file. */
export function ours(id, glb) {
  const paints = OURS[id]; if (!paints) return glb; const n = glb.readUInt32LE(12), book = JSON.parse(glb.subarray(20, 20 + n)); let did = false
  for (const m of book.materials ?? []) if (paints[m.name]) { const p = m.pbrMetallicRoughness ??= {}; p.baseColorFactor = [...linear(paints[m.name]), p.baseColorFactor?.[3] ?? 1]; did = true } if (!did) return glb
  let text = Buffer.from(JSON.stringify(book)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, ' ')]); const head = Buffer.from(glb.subarray(0, 20)), rest = glb.subarray(20 + n); head.writeUInt32LE(20 + text.length + rest.length, 8); head.writeUInt32LE(text.length, 12); return Buffer.concat([head, text, rest])
}
