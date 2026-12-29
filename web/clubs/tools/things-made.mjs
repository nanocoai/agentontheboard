// SPDX-License-Identifier: Apache-2.0
// The things that one sees from near, made anew by numbers: what they are called, their colours and how large they are stay those of the
// models in packs/default. Build time only: things-pack.mjs calls MADE[id]() → { parts: [[paint, shape] …], keep, paints, many }.
//   parts   a paint of the model (or one of `paints`), a shape of the workshop (things-model.mjs), and which moving part it belongs to
//   own     the moving parts: [{ name, at: what it turns about }]
//   keep    which triangles of the model stay as they are: (paint, middle, how long it is) → true. Without it nothing of the model stays, only its colours
//   many    so many triangles near, in the middle, far away
//   simple  [near, middle, far], each null or parts: a shape of its own for the middle or for far away, where fewer triangles would be a mess. Or { but, parts }:
//           everything but these paints (or moving parts, by number) gets fewer triangles, and the parts are put in their place: what is thin
//           would vanish, and its colour with it; and the two sides of a cloth would come through each other
//   off     how far the near shape may be from what was made, metres (0.0006)
import { readFileSync } from 'node:fs'
import { HATS } from './things-hats.mjs'
import { KIT } from './things-kit.mjs'
import { PRIZES } from './things-prizes.mjs'
import { SHOES } from './things-shoes.mjs'
import { wings } from './things-wings.mjs'
const MAKERS = { './things-hats.mjs': HATS, './things-kit.mjs': KIT, './things-prizes.mjs': PRIZES, './things-shoes.mjs': SHOES, './things-wings.mjs': { wings } }
export const MADE = Object.assign({}, ...Object.values(MAKERS))
// the files a shape comes from, for its sign: that of its maker, and those which this one uses
export function files(id) { const seen = new Set(), take = f => { if (seen.has(f)) return; seen.add(f); for (const [, g] of readFileSync(new URL(f, import.meta.url), 'utf8').matchAll(/from '(\.\/things-\w+\.mjs)'/g)) take(g) }; take(Object.keys(MAKERS).find(f => MAKERS[f][id])); return [...seen].sort() }
