// SPDX-License-Identifier: Apache-2.0
// Makes a place ready: loads its code, paints its pictures and compiles its shaders, all of it in small pieces beside the game.
// Only this file and what it asks for is heavy, and it is loaded when the first flight comes near, never when the page opens.
import * as T from 'three/webgpu'
import { Heavens, Painter } from './heavens.js'
import { placeOf } from './places.js'
import { Rush } from './rush.js'
const HOUSES = { orbit: () => import('./planets.js').then(m => m.Orbit), moon: () => import('./planets.js').then(m => m.Moon), mars: () => import('./mars.js').then(m => m.Mars), comet: () => import('./comet.js').then(m => m.Comet), nebula: () => import('./nebula.js').then(m => m.Nebula), hole: () => import('./hole.js').then(m => m.Hole), galaxy: () => import('./galaxy.js').then(m => m.Galaxy), saturn: () => import('./rings.js').then(m => m.Saturn) }
// only the code of all places. A page may stay open for days, and after a new version of the tower nobody sends it the files of its own any more
export const all = () => Promise.all(Object.values(HOUSES).map(f => f()))
export async function get(journey, number) {
  const { picture, scene, camera } = journey.s, { renderer } = picture, painter = journey.painter ??= new Painter(renderer), heavens = journey.heavens ??= new Heavens(painter), spec = placeOf(number), begin = performance.now()
  const House = await (HOUSES[spec.kind] ?? HOUSES.orbit)(); await heavens.make(); const rush = journey.rush ??= new Rush(journey), place = new House(journey, spec, heavens, painter); place.number = number; place.group ??= new T.Group()
  try {
    await place.make(); place.group.visible = true
    // the shaders, one mesh after the other: for the picture itself, and for the small one that the glass mirrors
    const lit = picture.lit.renderTarget, one = async (what, target, eye) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); const made = renderer.compileAsync(what, eye, scene); renderer.setRenderTarget(was); await made }
    if (!rush.mesh.parent) { rush.mesh.visible = true; const made = one(rush.mesh, lit, camera); rush.mesh.visible = false; await made; journey.group.add(rush.mesh) }
    const hidden = []; place.group.traverse(o => { hidden.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false }); const jobs = one(place.group, lit, camera); for (const [o, v, c] of hidden) { o.visible = v; o.frustumCulled = c } await jobs; await one(place.group, journey.look, journey.eye.children[0]); await journey.learn(place); place.group.visible = false; journey.group.add(place.group); place.took = performance.now() - begin; return place
  } catch (e) { try { place.dispose() } catch {} throw e } // what was made up to there is given back
}
