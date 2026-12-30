// SPDX-License-Identifier: Apache-2.0
// The pictures on the cards of the rooms: public/assets/home/{container,monolith,cloud}.webp, 800 x 500. Photographed in the page itself (cards-page.js), as tools/home/shots.mjs does it for the shelf.
//   node web/tools/home/pack.mjs crate   (first: the container from outside, tools/home/outside.js. Take public/assets/home/crate.bin away afterwards: the page does not need it)
//   VIA=<address of a browser that is open already and runs what it gets at /eval> node web/tools/home/cards.mjs http://localhost:4377 [container monolith cloud party]
// party: a party in a container, for the front page: docs/images/container.jpg, 1600 x 1000. For a film: open the page with ?bare, import('/home/cards-page.js').then(m => m.party())
import { writeFileSync } from 'node:fs'
const HERE = new URL('../../public/assets/home/', import.meta.url), [at = 'http://localhost:4377', ...which] = process.argv.slice(2), ask = (what, body) => fetch(`${process.env.VIA}/${what}`, { method: 'POST', body }).then(r => r.text()), wait = ms => new Promise(r => setTimeout(r, ms))
for (const id of which.length ? which : ['container', 'monolith', 'cloud']) {
  await ask('open', JSON.stringify({ url: `${at}/house/?bare&calm&hour=day`, w: id === 'party' ? 1600 : 1280, h: id === 'party' ? 1000 : 800, p: 's' })); const ok = await ask('eval?p=s', `import('/home/cards-page.js').then(async m => { globalThis.cards = m; return m.${id === 'container' ? 'outside()' : id === 'party' ? 'party()' : `inside('${id}')`} }).catch(e => String(e.stack))`); await wait(id === 'party' ? 12000 : 2600)
  const data = JSON.parse(await ask('eval?p=s', id === 'party' ? "(async () => { still.play(); await new Promise(r => setTimeout(r, 1150)); return cards.take(1600, 1000, 0.9, 'image/jpeg') })()" : 'cards.take()')), bytes = Buffer.from(data.split(',')[1], 'base64'); writeFileSync(id === 'party' ? new URL('../../../docs/images/container.jpg', import.meta.url) : new URL(`${id}.webp`, HERE), bytes); console.log(id, ok, Math.round(bytes.length / 1024), 'kB'); await ask('drop', '{"p":"s"}')
}
