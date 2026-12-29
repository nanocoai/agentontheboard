// SPDX-License-Identifier: Apache-2.0
// Some things are made long after the page has opened: a Cup Night, the morning after it. The card builds its programs for them ahead,
// while nobody waits, so that nothing is drawn for the first time in the middle of something. The promise is kept when all of it is ready.
export function ahead({ picture, camera, scene }, group, meshes) {
  const { renderer, lit } = picture, was = meshes.map(o => o.visible); if (!lit?.renderTarget) return Promise.resolve(); meshes.forEach(o => { o.visible = true }); const to = renderer.getRenderTarget(), mrt = renderer.getMRT?.() ?? null; let made
  renderer.setRenderTarget(lit.renderTarget); renderer.setMRT?.(lit.getMRT?.() ?? null); try { made = renderer.compileAsync(group, camera, scene).catch(() => {}) } finally { renderer.setRenderTarget(to); renderer.setMRT?.(mrt); meshes.forEach((o, i) => { o.visible = was[i] }) } return made
}
