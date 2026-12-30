// SPDX-License-Identifier: Apache-2.0
// Runs in the page (tools/home/cards.mjs puts it there): the still pictures on the cards. The Container is shown from outside, in the garden: it is small, and something huge looks out.
// The Monolith and The Cloud are rooms of the made-up people, with a robot in them. The picture stands on the canvas until somebody takes it.
const at = p => import('/world' + p)
export async function outside({ dye = '#2c8f8a', eye = [8.9, 2.0, 12.4], to = [3.78, 1.2, 4.4], fov = 23, who = 1, power = 0.66 } = {}) {
  const T = await import('three/webgpu'), { Room } = await at('/home/room.js'), { FLOORS } = await at('/home/paint.js'), { CAST } = await at('/office/crowd.js'), stage = globalThis.game, room = new Room(stage, 'container', { dye }); room.calm = true
  await room.load(['crate', 'duck-xl', 'cone', 'plant', 'cactus'], CAST); const { parts, view, place, light } = room, own = place.lamps; place.lamps = () => []
  for (const n of ['frame', 'backOwn', 'back', 'leftOwn', 'left']) if (parts[n]) { parts[n].visible = false; parts[n].layers.disableAll() } room.setHour('day'); light.sunFrom([0.75, 0.9, 0.62], [4.4, 3.7, 2.8]); light.exposure.value = power; room.sky.top.value.set('#4f9fe0'); room.sky.low.value.set('#cfe6f3')
  // a meadow as far as one sees
  const { floor } = parts, p = floor.geometry.attributes.position; for (let i = 0; i < p.count; i++) { p.setX(i, p.getX(i) > 0.01 ? 48 : -40); p.setZ(i, p.getZ(i) > 0.01 ? 46 : -40) } p.needsUpdate = true; room.floorKind.value = FLOORS.indexOf('grass'); room.floor = 'grass'
  const crate = room.bring('crate', [15, 11, 0]), duck = room.bring('duck-xl', [15, 17, 0]); room.bring('plant', [23, 15, 1]); room.bring('cactus', [6, 19, 1]); room.bring('cone', [24, 19, 1]); crate.parts.left.r[1] = -1.62; crate.parts.right.r[1] = 2.2
  const w = room.join(room.kit.make(CAST[who]), { id: 'who' }); w.at(2.5, 6.3, 1.75).feel('wonder'); w.acts = true; room.settle({ times: 4 }); duck.at[1] = 0.14
  const picture = room.pictures(), done = await picture.ready(light); await light.first; room.update(1); picture.blur.value = 0
  const { camera } = view; camera.fov = fov; view.update = () => {}; stage.picture.lit.setSize(8, 8); stage.frame = dt => { camera.aspect = innerWidth / innerHeight; camera.view = null; camera.position.set(...eye); camera.up.set(0, 1, 0); camera.lookAt(...to); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); view.is.far = Math.hypot(...eye.map((v, i) => v - to[i])); room.update(dt); w.update?.(dt, [0, 0], false); room.draw(); taken() }; done(); picture.size(); room.ball(); place.lamps = own; alone(); globalThis.still = { room, crate, duck, w, camera, eye, to, T }; return 'ready'
}
// what stands on the canvas right now, smaller (webp)
let want = null
export const taken = () => { if (!want) return; const { w, h, q, type, done } = want, c = document.createElement('canvas'); want = null; c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(document.getElementById('view'), 0, 0, w, h); done(c.toDataURL(type, q)) }
export const take = (w = 800, h = 500, q = 0.86, type = 'image/webp') => new Promise(done => { want = { w, h, q, type, done } })
// only the picture
const alone = () => { document.body.classList.add('in-room'); for (const e of document.body.children) if (e.id !== 'view' && !['SCRIPT', 'TEMPLATE'].includes(e.tagName)) e.style.display = 'none' }
// one of the made-up rooms, as one sees it from the front: who lives there, and somebody who is glad to be there
const SHOWN = { monolith: { home: 'ada', people: [[6, 7.6, 6.3, 0.75, 'wave', 'joy'], [3, 9.4, 6.9, 0.1, null, 'happy']], near: 0 }, cloud: { home: 'eve', people: [[4, 9.6, 8.4, 0.75, 'cheer', 'joy'], [0, 12.2, 9.2, 0.2, null, 'happy']], near: 0 } }
export async function inside(id) {
  const { Room } = await at('/home/room.js'), { CAST } = await at('/office/crowd.js'), stage = globalThis.game, { home, people } = SHOWN[id], h = stage.link.feed.homes[home], room = new Room(stage, id, { dye: stage.link.person(home)?.color ?? '#4f8f8a' }); room.calm = true; await room.load([...new Set(h.things.map(t => t[0]))], CAST.slice(0, 8)); room.setHour('day'); await room.set(h)
  const all = people.map(([n, x, z, turn, what, mood], i) => { const w = room.join(room.kit.make(CAST[n]), { id: 'p' + i }); w.at(...room.ways.nearest(x, z), turn).feel(mood); w.acts = true; w.what = what; return w }), picture = room.pictures(), done = await picture.ready(room.light); await room.light.first; room.update(1); picture.blur.value = 0.12; Object.assign(room.view.free, { left: -0.03, right: -0.03, top: 0.02, bottom: 0.03 })
  stage.picture.lit.setSize(8, 8); let t = 0; stage.frame = dt => { t += dt; room.update(dt); for (const w of all) { if (w.what && t > 1.6) { w.do(w.what, 3, 'joy'); w.what = null } w.update?.(dt, [0, 0], false) } room.view.update(dt); room.draw(); taken() }; done(); picture.size(); room.view.cut(); room.ball(); alone(); globalThis.still = { room, all }; return 'ready'
}
// A party in a container: what one can have there, and what people wear. For the front page, and for films: it goes on by itself, `still.play()` begins it again.
// who: [which body, x, z, looks to, what they wear, what they do one after the other: a move and for how many seconds]; at: a thing they use
const GUESTS = [
  { n: 0, x: 4.35, z: 2.3, turn: 0.72, wears: { outfit: 'container-suit' }, does: [['idle', 0.8], ['wave', 1.6], ['idle', 1.4], ['dance', 3]] },
  { n: 5, x: 1.45, z: 3.3, turn: 0.8, wears: { outfit: 'burger' }, does: [['dance', 3.4], ['idle', 1.2], ['cheer', 2]] },
  { n: 2, uses: 'mug-tub', wears: { outfit: 'wizard' }, does: [] },
  { n: 3, uses: 'enter', wears: { hat: 'shades' }, does: [] },
  { n: 1, x: 0.8, z: 4.95, turn: 0.95, wears: { outfit: 'ghost' }, does: [['wave', 2.2], ['idle', 1.4], ['dance', 3]] },
  { n: 4, x: 5.05, z: 5.2, turn: 0.55, wears: { hat: 'crown', back: 'cape' }, does: [['cheer', 1.9], ['idle', 0.5], ['dance', 4]] }
], PARTY = [['duck-xl', 6, 6, 1], ['mug-tub', 26, 7, 0], ['pizza-table', 10, 16, 0], ['enter', 28, 17, 1], ['duck', 20, 12, 1], ['sudo', 19, 2, 0], ['paper', 15, 21, 1]]
export async function party({ hour = 'day', near = 0, dye = '#2b8d84' } = {}) {
  const { Room } = await at('/home/room.js'), { CAST } = await at('/office/crowd.js'), { wardrobe } = await at('/home/worn.js'), stage = globalThis.game, room = new Room(stage, 'container', { dye }); room.calm = true; room.hush = true; await room.load(PARTY.map(t => t[0]), CAST.slice(0, 8)); room.setHour(hour); await room.set({ wall: 'own', floor: 'own', things: PARTY })
  const all = GUESTS.map((g, i) => { const w = room.join(room.kit.make(CAST[g.n]), { id: 'p' + i }), p = g.uses && room.many.all.find(p => p.id === g.uses); w.acts = true; w.wears = g.wears; w.feel(g.mood ?? 'joy', 1e6); if (p) { const [x, , z] = room.onto(p, p.thing.head.seats[0].at); w.at(...room.ways.nearest(x, z + 1.4), 0); w.take(p, p.thing.head.seats[0], 0) } else w.at(g.x, g.z, g.turn); return w }), picture = room.pictures(), dressed = wardrobe(room), done = await picture.ready(room.light); await room.light.first; room.rail = await dressed; room.update(1); picture.blur.value = 0.1; Object.assign(room.view.free, { left: -0.03, right: -0.03, top: 0.02, bottom: 0.03 })
  let t = 0; const play = () => { t = 0; for (const w of all) { w.next = 0; w.nth = -1 } }; stage.picture.lit.setSize(8, 8); stage.frame = dt => { t += dt; room.update(dt); all.forEach((w, i) => { const l = GUESTS[i].does; if (l.length && t >= (w.next ?? 0)) { w.nth = ((w.nth ?? -1) + 1) % l.length; const [what, long] = l[w.nth]; w.next = t + long; if (what !== 'idle') w.do(what, long, 'joy') } w.update?.(dt, [0, 0], false); w.use?.each?.(dt) }); room.view.near = near; room.view.update(dt); room.draw(); taken() }
  done(); picture.size(); room.view.near = near; room.view.cut(); room.ball(); alone(); globalThis.still = { room, all, play }; return 'ready'
}
