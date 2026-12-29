// SPDX-License-Identifier: Apache-2.0
// The court | the ring from above, with everybody on their place. A place that a robot keeps warm is free, and one can take it.
//   court({ sport, seats: [person | null…], mine: 2, pick(i), names })     sides: which side each seat of the rules belongs to
import { bdi, draw, h, icon } from '../screens/dom.js'
import { head } from './card.js'
// (a test compares this with the rules of the two games)
export const SIDES = { padel: [0, 0, 1, 1], soccer: [0, 0, 0, 0, 1, 1, 1, 1] }
const AT = { padel: [[26, 30], [26, 71], [74, 30], [74, 71]], soccer: [[38, 50], [25, 23], [25, 77], [11, 50], [62, 50], [75, 23], [75, 77], [89, 50]] }
const floor = {
  padel: () => [['M6 5H194V103H6Z', 'floor'], ['M6 5H100V103H6Z', 'h'], ['M100 5H194V103H100Z', 'a'], ['M44 5V103M156 5V103M44 54H156', 'mark'], ['M100 0V108', 'net'], ['M44 5H6V103H44M156 5H194V103H156', 'glass']],
  soccer: () => [['M100 2C152 2 196 24 196 54S152 106 100 106 4 84 4 54 48 2 100 2Z', 'floor'], ['M100 2C48 2 4 24 4 54S48 106 100 106Z', 'h'], ['M100 2C152 2 196 24 196 54S152 106 100 106Z', 'a'], ['M100 2V106M86 54a14 14 0 1 0 28 0 14 14 0 1 0-28 0', 'mark'], ['M5.500 40C16 41 16 67 5.500 68M194.500 40C184 41 184 67 194.500 68', 'glass']]
}
export function court({ sport, seats, mine = -1, pick = null, me = null, cls = '' }) {
  const sides = SIDES[sport]; return h('div.court', { key: 'court', class: `${sport} ${cls}`, role: 'group', 'aria-label': 'Who plays where' }, draw('svg', { viewBox: '0 0 200 108', 'aria-hidden': 'true' }, draw('defs', {}, ...[['h', 0, 1, 's0'], ['a', 1, 0, 's1']].map(([id, x1, x2, cls]) => draw('linearGradient', { id: `court-${id}`, x1, x2, y1: 0, y2: 0 }, draw('stop', { offset: 0, class: cls, 'stop-opacity': 0.85 }), draw('stop', { offset: 0.55, class: cls, 'stop-opacity': 0.1 }), draw('stop', { offset: 1, class: cls, 'stop-opacity': 0 })))), ...floor[sport]().map(([d, c]) => draw('path', { d, class: c }))),
    seats.map((p, i) => { const [x, y] = AT[sport][i], my = i === mine, who = my ? me : p, free = !who, say = my ? 'You' : who ? who.first : 'Free', inside = [free ? h('span.place-free', icon('plus')) : head(who, { mood: my ? 'joy' : 'happy' }), h('b', my ? 'You' : who ? bdi(who.first) : '')]
      return h(free && pick ? 'button.place' : 'span.place', { key: String(i), class: `${'ha'[sides[i]]} ${my ? 'mine' : free ? 'free' : ''}`, style: { left: `${x}%`, top: `${y}%` }, 'aria-label': free && pick ? `Take place ${i + 1}${mine < 0 ? '' : sides[i] === sides[mine] ? ', on your side' : ', on the other side'}` : say, onclick: free && pick ? () => pick(i) : null }, inside) }))
}
