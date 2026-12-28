// SPDX-License-Identifier: Apache-2.0
// The words about each thing one can buy (public/screens/goods.js), from the pack of the app: the feed only says name and price.
//   node web/tools/screens-goods.mjs
import { readFileSync, writeFileSync } from 'node:fs'
const at = p => new URL(p, import.meta.url), pack = JSON.parse(readFileSync(at('../../client/packs/default/pack.json'), 'utf8')), all = {}
for (const i of pack.items) if (i.description) all[i.id] = i.description.replace(/\s+/g, ' ').trim()
writeFileSync(at('../public/screens/goods.js'), `// SPDX-License-Identifier: Apache-2.0\n// What stands on the card of each thing: made by tools/screens-goods.mjs from the app's pack. Do not edit.\nexport const GOODS = ${JSON.stringify(all, null, 1).replace(/"([a-z][a-z0-9]*)":/g, '$1:')}\n`)
console.log(Object.keys(all).length, 'things')
