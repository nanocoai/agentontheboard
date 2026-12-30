// SPDX-License-Identifier: Apache-2.0
// The words about each thing one can buy (public/screens/goods.js), from the pack of the app: the feed only says name and price.
//   node web/tools/screens-goods.mjs
import { readFileSync, writeFileSync } from 'node:fs'
// What the page says about the things of the first shop, in one dry line. (Their longer words stay in the pack: other apps show those, and have
// them in other languages.)
const SAYS = {
  cap: 'For bad hair and good code.', beanie: 'Warm. Like a laptop during a build.', headphones: 'Nothing is playing. Do not tell.', shades: 'For people with a light theme.', 'top-hat': 'Formal wear for informal code.',
  'wizard-hat': 'It worked. Nobody knows why.', crown: 'For the one who ships.', backpack: 'Laptop, charger, snacks. Mostly snacks.', cape: 'Worn during rollbacks.', jetpack: 'Late for stand-up again.', wings: 'Cloud native.',
  'ring-aura': 'A status light for people.', sparkles: 'Freshly refactored.', lightning: 'Fully charged. Do not touch.', galaxy: 'Scales without limits.', 'lava-lamp': 'A progress bar without an end.',
  'book-stack': 'To be read after this sprint.', bonsai: 'A balanced tree.', espresso: 'Turns into code in ten minutes.', trophy: 'First place in a list of one.', monstera: 'Grows almost as fast as the backlog.',
  'mini-fridge': 'Local cache. Mostly lemonade.', arcade: 'One more round. Then the tests.', keyboard: 'Two of its keys are worn out: C and V.', 'three-screens': 'One for code, one for logs, one for the meeting.',
  'big-desk': 'Room for five things and one idea.', 'standing-desk': 'For people who take stand-ups seriously.', 'ball-chair': 'Agile.', 'racing-chair': 'Zero to lunch in four hours.',
  throne: 'For the last one with admin rights.', turtle: 'Slow. Never late.', hamster: 'Runs all day. In a loop.', corgi: 'Short legs, long stand-ups.', 'robot-dog': 'Chases bugs. Brings them back.',
  dragon: 'Guards the main branch.', 'smack-keyboard': 'Also good for typing.', 'smack-chicken': 'Nobody can stay angry at a rubber chicken.', 'smack-pan': 'A strong opinion, in cast iron.',
  'smack-hammer': 'Everything looks like a nail.', 'smack-anvil': 'The heaviest argument in the office.', 'upgrade-living-wall': 'Organic growth.', 'upgrade-espresso-bar': 'Where the real meetings happen.',
  'upgrade-snack-bar': 'All of it on the house. Well, on the team.', 'upgrade-lounge': 'Three beanbags, no agenda.', 'upgrade-disco': 'For green builds. And for Fridays.',
  'upgrade-arcade-corner': 'High scores instead of story points.', 'upgrade-aquarium': 'Very calming during incidents.', 'upgrade-skyline': 'Never sleeps. Like production.'
}
const at = p => new URL(p, import.meta.url), pack = JSON.parse(readFileSync(at('../../client/packs/default/pack.json'), 'utf8')), all = {}
for (const i of pack.items) if (i.description) all[i.id] = SAYS[i.id] ?? i.description.replace(/\s+/g, ' ').trim()
writeFileSync(at('../public/screens/goods.js'), `// SPDX-License-Identifier: Apache-2.0\n// What stands on the card of each thing: made by tools/screens-goods.mjs, from its own lines and the app's pack. Do not edit.\nexport const GOODS = ${JSON.stringify(all, null, 1).replace(/"([a-z][a-z0-9]*)":/g, '$1:')}\n`)
console.log(Object.keys(all).length, 'things')
