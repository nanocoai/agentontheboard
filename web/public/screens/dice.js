// SPDX-License-Identifier: Apache-2.0
// "Dress me": a whole set by chance, out of what one has and what one can pay for. Mostly an outfit, which brings its own hat; else a hat
// and what goes with it. Whoever can pay for nothing yet still sees themselves in something, and what it costs.
//   dice(shop, { coins, level, inventory }, { rnd, last }) → { set: [things], price: of those one does not have yet } or null
import { stand } from './sums.js'
const WITH = { outfit: [['smack', 0.65], ['pet', 0.5], ['aura', 0.2]], hat: [['back', 0.7], ['smack', 0.5], ['pet', 0.5], ['aura', 0.4]] }
export function dice(shop, who, { rnd = Math.random, last = [] } = {}) {
  const is = i => stand(i, who).is, have = i => ['mine', 'free'].includes(is(i)), all = (shop?.catalog ?? []).filter(i => i.slot in WITH || WITH.hat.some(([s]) => s === i.slot)), open = all.filter(i => !['level', 'locked'].includes(is(i)))
  const pays = open.filter(i => have(i) || is(i) === 'buy'), dream = pays.filter(i => i.slot in WITH).length < 2, from = dream ? open : pays; let left = dream ? Infinity : who.coins ?? 0; const set = []
  // (not the same thing twice in a row, when there is another one)
  const take = slot => { const l = from.filter(i => i.slot === slot && (have(i) || i.price <= left)), other = l.filter(i => !last.includes(i.id)), of = other.length ? other : l; if (!of.length) return null; const i = of[Math.floor(rnd() * of.length)]; if (!have(i)) left -= i.price; set.push(i); return i }
  const first = (rnd() < 0.8 ? take('outfit') ?? take('hat') : take('hat') ?? take('outfit'))?.slot; if (!first) return null; for (const [slot, often] of WITH[first]) if (rnd() < often) take(slot)
  return { set, price: set.reduce((sum, i) => sum + (have(i) ? 0 : i.price), 0) }
}
