// SPDX-License-Identifier: Apache-2.0
// A shelf belongs to one person in one world. Its order is also the order of opening.
// No prize exists while the bag is sealed, so even a reconnect cannot spoil the surprise.
import type { Store } from './store.ts';

export const SQUISHY_PRICE = 5;
export const SQUISHY_COUNT = 24;
/** What a toy can be dipped into, one after the other: jelly, rainbow, moonlight, gold, galaxy. What each step costs. */
export const DIP_PRICES: readonly number[] = Object.freeze([3, 4, 5, 6, 8]);
export const SQUISHY_ACTIONS: readonly string[] = Object.freeze(['buy_squishy', 'open_squishy', 'dip_squishy']);
/** dips: how many steps a toy has had, by its number. A toy that was never dipped is not in it. */
interface Shelf { sealed: boolean; owned: number[]; dips?: Record<string, number> }

export const shelfKey = (person: string) => 'school:squishies:' + person;
export const shelfFor = (store: Store, person: string) =>
  store.kv<Shelf>(shelfKey(person), { sealed: false, owned: [] });

/** Choose once from the missing designs. Each player can complete the set in exactly 24 packs. */
export function unseal(shelf: Shelf): void {
  const missing = Array.from({ length: SQUISHY_COUNT }, (_, i) => i).filter(i => !shelf.owned.includes(i));
  shelf.owned.push(missing[Math.floor(Math.random() * missing.length)]);
  shelf.sealed = false;
}
