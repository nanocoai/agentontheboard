// SPDX-License-Identifier: Apache-2.0
// Runs in the page (tools/house/cards.mjs puts it there): a floor for its card, seen like the model of the house from outside, by day, with people in it.
// The picture is taken from the canvas in the moment in which it has been drawn.
import * as T from 'three/webgpu'
const seats = (what, ...l) => l.map(i => [what, i])
// to: where one looks (x, y, z in that floor); a, b, r: from which side, how high, how far away. who: [which kind of place, which one of these, what they do there]
const SEEN = {
  pool: { to: [2.0, 0.95, 0.7], a: 0.3, b: 0.37, r: 31.5, who: [...seats('float', 0, 1, 2, 3), ...seats('edge', 2, 5), ...seats('lounge', 1, 2), ['bar', 0], ['stand', 0, 'cheer'], ['stand', 1, 'wave'], ['steps', 1]] },
  cinema: { to: [2.2, 1.35, -0.2], a: 0.36, b: 0.42, r: 31, who: [...seats('film', 1, 2, 4, 5, 10, 11, 14, 17, 19, 20, 22, 25, 28, 29), ['corn', 0], ['stand', 0], ...seats('sofa', 1, 4)] },
  arcade: { to: [0.9, 0.85, 0.5], a: 0.38, b: 0.42, r: 28, who: [...seats('machine', 0, 2, 3, 6, 9), ['whack', 0, 'cheer'], ['watch', 0, 'cheer'], ['dance', 0, 'dance'], ['dance', 1, 'dance'], ['collector', 0], ...seats('pit', 0, 1, 2), ['hockey', 0], ['hockey', 1]] },
  canteen: { to: [1.4, 1.0, 0.7], a: 0.34, b: 0.42, r: 30, who: [...seats('lunch', 2, 3, 5, 6, 8, 9, 11, 13, 14, 17, 18), ['cook', 0], ['soup', 0], ['stand', 0, 'cheer'], ['coffee', 0], ['menu', 1]] }
}
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (is, what, s = 30) => { for (let i = 0; i < s * 20; i++) { const v = is(); if (v) return v; await wait(50) } throw new Error(`no ${what}`) }
let want = null
export async function show(id) {
  const s = globalThis.game, office = globalThis.demoOffice, seen = SEEN[id], { staff } = s.people, floor = () => s.plan.floors.findIndex(q => q.hall === id)
  if (floor() < 0) { const n = office.built.length + 1, b = { n, hall: id }; office.built = [...office.built, { ...b, at: new Date().toISOString(), by: 'ben' }]; office.tell(['flight']); s.launch.what = b; await s.launch.still(); await s.launch.settled } const f = await until(() => max(0, floor()), 'floor'), [x, y, z] = seen.to // (built without the crane)
  for (const e of document.body.children) if (e.id !== 'view' && !['SCRIPT', 'TEMPLATE'].includes(e.tagName)) e.style.display = 'none'
  s.game.go(f, { bring: false }); await wait(2500) // (its near shapes come)
  s.eye.go('shot', { long: 0.05, shot: { floor: f, to: new T.Vector3(x, f * s.house.rise + y, z), a: seen.a, b: seen.b, r: seen.r, lens: 30, wide: 1.6 } })
  // the people of that office go where they look good, and stay there
  const [place] = staff.rooms(f), spots = staff.spots(place), folk = [...staff.by.values()].filter(p => !p.remote && p.soul.id !== s.link.me); staff.aim = () => {}
  for (const p of folk) if (p.goal?.place === place) { p.goal = null; staff.leave(p); p.robot && (p.robot.visible = false) }
  seen.who.forEach(([what, n, clip], k) => { const i = spots.map((q, j) => [q, j]).filter(([q]) => (q.what ?? 'stand') === what)[n][1], p = folk[(k * 7 + 3) % folk.length]; p.goal = { key: `card ${i}`, place, i, clip: clip ?? spots[i].clip ?? 'idle', speed: 1, mood: ['joy', 'happy', 'excited'][k % 3] }; staff.hold(p, place, i); staff.put(p) })
  if (id === 'cinema') { const h = await until(() => s.halls?.on(f), 'film'); h.t = h.film.from('load') + 4 } // (its title says which build it is: the card is for every one. The bar stays at 99 %)
  const frame = s.frame.bind(s); s.frame = (...a) => { frame(...a); taken() }; await wait(2200); return 'ready'
}
const { max } = Math
const taken = () => { if (!want) return; const done = want, c = document.createElement('canvas'); want = null; c.width = 640; c.height = 400; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(document.getElementById('view'), 0, 0, 640, 400); done(c.toDataURL('image/png')) }
export const take = () => new Promise(done => { want = done })
