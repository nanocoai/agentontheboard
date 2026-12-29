// SPDX-License-Identifier: Apache-2.0
// Everybody is a card, as fans collect them: the portrait looks over the edge, the colour is the team's, and the metal of the frame
// says the level: wood, bronze, silver, gold, emerald, violet, and the seventh has them all.
//   sticker(club, p, { onclick })       a small one, for the album            playerCard(club, p, { mood })     one, large
import { bdi, calm, draw, h, listen } from '../screens/dom.js'
import { body } from './card.js'
import { pin } from './signs.js'
import { num } from './words.js'
export const FOUR = [['stamina', 'Stamina'], ['speed', 'Speed'], ['power', 'Power'], ['form', 'Form']]
export const sideOf = (club, p) => ['h', 'a'][club.teams.findIndex(t => t.id === p.team)] ?? ''
export const METAL = [null, 'wooden', 'bronze', 'silver', 'golden', 'emerald', 'violet', 'rainbow']
const metal = n => `m${Math.max(1, Math.min(7, n))}`, lanes = () => h('span.lanes3', { 'aria-hidden': 'true' }, h('i.a'), h('i.b'), h('i.c'))
export function sticker(club, p, { onclick = null } = {}) {
  const { n, name } = club.level(p.id); return h('button.stk', { class: `${sideOf(club, p)} ${metal(n)} ${p.here ? 'in' : ''}`, 'aria-label': `${p.me ? 'You' : p.name}: level ${num(n)}, ${name}${p.here && !p.me ? ', here now' : ''}`, onclick },
    h('span.stk-in', lanes(), body(p, { mood: p.me ? 'joy' : p.here ? 'happy' : 'neutral' })), h('b.stk-name', p.me ? 'You' : bdi(p.first)), h('i.stk-n', num(n)), p.id === club.champion && h('span.champ', pin('trophy')))
}
const frame = h => `M34 28C92 22 122 8 150 8s58 14 116 20q12 1.500 12 14v${h - 118}q0 13-13 18l-101 38q-14 5-28 0L35 ${h - 58}q-13-5-13-18V42q0-12.500 12-14Z`
// light that comes from behind the head
const RAYS = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 2 * Math.PI, at = (b, r) => `${(150 + Math.cos(b) * r).toFixed(1)} ${(168 + Math.sin(b) * r).toFixed(1)}`; return `M150 168L${at(a - 0.11, 320)}L${at(a + 0.11, 320)}Z` }).join('')
const stops = l => l.map(([offset, cls]) => draw('stop', { offset, class: cls }))
export function playerCard(club, p, { mood = 'joy', four = true } = {}) {
  const s = club.stats(p.id), { n, name } = club.level(p.id), team = club.team(p.team), H = four ? 424 : 330, FRAME = frame(H); return h('div.pcard', { key: `card ${p.id}`, class: `${sideOf(club, p)} ${metal(n)} ${four ? '' : 'short'}` },
    draw('svg', { viewBox: `0 0 300 ${H}`, 'aria-hidden': 'true' }, draw('defs', {}, draw('linearGradient', { id: 'pc-metal', x1: 0, y1: 0, x2: 0.9, y2: 1 }, ...stops([[0, 's0'], [0.28, 's1'], [0.46, 's0'], [0.66, 's2'], [0.84, 's1'], [1, 's0']])), draw('linearGradient', { id: 'pc-team', x1: 0, y1: 0, x2: 0, y2: 1 }, ...stops([[0, 't0'], [0.62, 't1'], [1, 't2']])), draw('clipPath', { id: 'pc-clip' }, draw('path', { d: FRAME })), draw('linearGradient', { id: 'pc-gloss', x1: 0, y1: 0, x2: 1, y2: 0 }, ...stops([[0, 'g0'], [0.5, 'g1'], [1, 'g0']]))),
      draw('path', { d: FRAME, class: 'pc-back' }), draw('g', { 'clip-path': 'url(#pc-clip)' }, draw('path', { d: RAYS, class: 'pc-rays' }), ...[['a', 0], ['b', 12], ['c', 24]].map(([c, y]) => draw('path', { d: `M-10 ${196 + y}L312 ${64 + y}`, class: `pc-${c}` })), draw('rect', { x: 0, y: -20, width: 130, height: 460, class: 'pc-gloss' })), draw('path', { d: FRAME, class: 'pc-frame' })),
    h('span.pc-n', h('b', { 'aria-label': `Overall ${num(s.overall)}` }, num(s.overall)), pin(`crest${club.sport}`)), h('span.pc-art', body(p, { mood })), p.id === club.champion && h('span.champ', pin('trophy')),
    h('b.pc-name', bdi(p.first)), four && h('p.pc-say', p.bot ? 'Robot of the club' : p.gone ? 'Was here before' : name || 'Rookie', team ? [', ', bdi(team.name)] : null), four && h('ul.pc-four', FOUR.map(([k, name]) => h('li', { key: k }, h('b', num(s[k])), h('span', name)))))
}
// under the mouse the card turns a little, as one does with a good card
export function turns(el) {
  const c = el.querySelector('.pcard'); if (!c || c._turns || calm()) return; c._turns = true
  listen(c, 'pointermove', e => { if (e.pointerType !== 'mouse') return; const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; c.classList.add('held'); c.style.transform = `perspective(60rem) rotateY(${(x * 16).toFixed(1)}deg) rotateX(${(-y * 12).toFixed(1)}deg)` }); listen(c, 'pointerleave', () => { c.classList.remove('held'); c.style.transform = '' })
}
