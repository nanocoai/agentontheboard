// SPDX-License-Identifier: Apache-2.0
// A picture that is painted once over a whole target (a sky, a map, a wall): its program is made beside the page.
// three.js draws such a quad with other corners than it prepares it with, so what compileAsync made was never used, and the picture
// of the page stood still (half a second for the milky way) until the real program was there. Here it is prepared with the real ones.
import * as T from 'three/webgpu'
let corners; const real = () => { if (!corners) { const q = new T.QuadMesh(new T.NodeMaterial()); q.render({ render() { corners = q.material.vertexNode } }) } return corners }
export async function prepared(renderer, quad, target = renderer.getRenderTarget()) {
  quad.material.vertexNode = real(); const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); let made; try { made = renderer.compileAsync(quad, quad.camera) } finally { renderer.setRenderTarget(was) } try { await made } catch {} return quad
}
