// SPDX-License-Identifier: Apache-2.0
// The office of "Walk in" with 24 teams of 16 made-up people, for the very tall picture of the web page (house-strip.js).
// shoot.sh opens it as work/house-many.html: the same page, only its people are more. The lift of the web page says these names.
import { FOLK, TEAMS } from '/world/demo/folk.js'
const NAMES = ['Product', 'Design', 'Support', 'Research', 'Mobile', 'Payments', 'Growth', 'Data', 'Security', 'Platform', 'Brand', 'People', 'Finance', 'Legal', 'Search', 'Maps', 'Video', 'Games', 'Health', 'Quality', 'Hardware', 'Cloud', 'Partners', 'Travel'], EACH = 16
const CAST = ['bot-mint', 'bot-coral', 'bot-violet', 'bot-gold', 'bot-blue', 'bot-sky'], HATS = ['cap', 'beanie', 'headphones', 'shades', 'top-hat', 'wizard-hat', 'crown'], BACKS = ['backpack', 'cape', 'jetpack', 'wings'], PETS = ['turtle', 'hamster', 'corgi', 'robot-dog', 'dragon'], THINGS = ['rubber-duck', 'lava-lamp', 'book-stack', 'bonsai', 'espresso', 'trophy', 'monstera']
let n = 41; const luck = () => (n = n * 48271 % 2147483647) / 2147483647, pick = l => l[Math.floor(luck() * l.length)]
TEAMS.splice(0, 99, ...NAMES.map(name => [name.toLowerCase(), name]))
for (const [team] of TEAMS) {
  const souls = []; for (let i = FOLK.filter(p => p.team === team).length; i < EACH; i++) {
    const id = `${team}-${i}`, agent = i > 10 && souls.length, r = luck(), worn = {}; if (!agent) { if (luck() < 0.62) worn.hat = pick(HATS); if (luck() < 0.18) worn.back = pick(BACKS); if (luck() < 0.16) worn.pet = pick(PETS) }
    FOLK.push({ id, name: id, team, title: '', cast: pick(CAST), colour: '#4a7dff', state: agent || r < 0.56 ? 'working' : r < 0.93 ? 'around' : 'offline', worn, doing: 'Something good', shown: luck() < 0.6 ? [pick(THINGS)] : [], coins: 50, ...(agent && { owner: pick(souls) }) }); if (!agent) souls.push(id)
  }
}
await import('/world/demo/start.js')
