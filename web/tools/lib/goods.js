// SPDX-License-Identifier: Apache-2.0
// For the test pictures of things one can buy: puts the classes of items.js, wear.js … into a page that runs without them yet.
//   const s = await (await import('/lib/goods.js')).hook(game)      (in a film script; safe when main.js has them already)
//   s.items.shelf = camera => { items.add('cap', { at, turn }, camera) … }          called in every frame before the things are drawn
import { Items } from '/world/office/items.js'
const more = async name => { try { return await import(`/world/office/${name}.js`) } catch (e) { if (!/fetch|import/i.test(e.message)) throw e; return null } }
export async function hook(s) {
  const own = !s.items, mine = []; if (own) { s.items = new Items(s); await s.items.load(); s.items.build() }
  for (const [name, Class] of [['wear', 'Wear'], ['desk', 'Desk'], ['pets', 'Pets'], ['upgrades', 'Upgrades']]) if (!s[name]) { const m = await more(name); if (m) { s[name] = new m[Class](s); await s[name].load?.(); s[name].build?.(); mine.push(s[name]) } }
  const { items } = s, draw = items.draw.bind(items); items.draw = (dt, camera) => { for (const x of mine) x.update(dt, camera); items.shelf?.(camera); draw(dt, camera) }
  if (own) { const was = s.things.update.bind(s.things); s.things.update = (dt, near, camera, extra) => { was(dt, near, camera, extra); items.draw(dt, camera) } }
  return s
}
