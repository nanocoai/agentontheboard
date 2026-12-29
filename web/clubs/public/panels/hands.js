// SPDX-License-Identifier: Apache-2.0
// What one's hands do in a game, as a picture: the keys and the mouse, two thumbs on a phone, the controller. Every deed has one
// colour, in the picture and in the words below it. (The worlds read the hands themselves: padel/wish.js, soccer/game.js. A key that
// changes there changes here: DEEDS.)
import { draw, h } from '../screens/dom.js'
// deed: [name, { how it is done with the keys, a finger, the controller }, when it helps]
export const DEEDS = {
  padel: {
    run: ['Run', { keys: 'W A S D, the arrows, or the mouse leads', touch: 'Left thumb, anywhere', pad: 'Left stick' }, 'Lean to a side while you hit, and the ball goes there.'],
    hit: ['Hit', { keys: 'Click, or Space', touch: 'Tap', pad: 'A' }, 'Press just before the ball is there.'],
    lob: ['Lob', { keys: 'Right button, or E', touch: 'Pull down', pad: 'X' }, 'High over both of them.'],
    jump: ['Jump', { keys: 'Shift', touch: 'Flick up', pad: 'B' }, 'For the balls that fly too high.'],
    fire: ['Pearl', { keys: 'Q, or click twice', touch: 'Tap twice', pad: 'LB or RB' }, 'Great hits fill your ring. Then the ball burns, or you give the pearl to your partner.']
  },
  soccer: {
    run: ['Run', { keys: 'W A S D, or the arrows', touch: 'Left thumb, anywhere', pad: 'Left stick' }, 'Up the shell too: the ring has no end.'],
    hit: ['Kick', { keys: 'Click, or J', touch: 'Kick', pad: 'X' }, 'A tap is a pass. Hold it, and it is a shot.'],
    jump: ['Fly', { keys: 'Space', touch: 'Fly', pad: 'A' }, 'A tap is a jump. Hold it, and you fly over the sky.'],
    lob: ['Dash', { keys: 'Shift', touch: 'Dash', pad: 'B' }, 'Quicker for a moment. At the ball it is a slide.'],
    fire: ['Power', { keys: 'E, or right button', touch: 'Power', pad: 'Y' }, 'When you have caught one.']
  }
}
// and at the club's match, seen again
export const REMOTE = { keys: 'When you see a match again: Space stops it, the arrows go to and fro, Escape brings you home.', pad: 'When you see a match again: A stops it, left and right go to and fro, B brings you home.' }
export const WAYS = [{ id: 'keys', name: 'Keys' }, { id: 'touch', name: 'Fingers' }, { id: 'pad', name: 'Controller' }]
const g = (cls, ...inside) => draw('g', { class: cls }, inside), rect = (x, y, w, h, r, cls) => draw('rect', { x, y, width: w, height: h, rx: r, class: cls }), dot = (x, y, r, cls) => draw('circle', { cx: x, cy: y, r, class: cls }), path = (d, cls) => draw('path', { d, class: cls }), word = (x, y, t, cls = 'k-name') => draw('text', { x, y, class: cls }, t)
// a key has a side, so one sees that it can be pressed
const key = (x, y, w, name = '', deed = '') => g(`kcap ${deed}`, rect(x, y + 4, w, 28, 8, 'k-side'), rect(x, y, w, 28, 8, 'k-top'), deed && path(`M${x + 8} ${y + 2.500}h${w - 16}`, 'k-shine'), name && word(x + w / 2, y + 19, name))
const round = (x, y, r, name, deed) => g(`kcap ${deed}`, dot(x, y + 3, r, 'k-side'), dot(x, y, r, 'k-top'), name && word(x, y + 4.500, name))
const PICTURE = {
  keys(sport) {
    const soccer = sport === 'soccer', row = (x, y, names, w = 28) => [...names].map((n, i) => key(x + i * 32, y, w, n === '.' ? '' : n, { W: 'run', A: 'run', S: 'run', D: 'run', E: soccer ? 'fire' : 'lob', Q: soccer ? '' : 'fire' }[n] ?? ''))
    return [row(44, 8, soccer ? '.WE...' : 'QWE...'), key(4, 8, 36), row(52, 42, 'ASD...'), key(4, 42, 44), key(4, 76, 58, 'Shift', soccer ? 'lob' : 'jump'), row(66, 76, '.....'), key(4, 110, 32), key(40, 110, 28), key(72, 110, 128, 'Space', soccer ? 'jump' : 'hit'), key(204, 110, 28), mouse(soccer)]
  },
  touch(sport) {
    const soccer = sport === 'soccer', mid = [240, 74]
    return [rect(12, 4, 316, 144, 20, 'k-phone'), rect(20, 11, 300, 130, 14, 'k-glass'), path(soccer ? 'M20 76h300M170 11v130M170 50a26 26 0 1 1 0 52a26 26 0 1 1 0-52' : 'M170 11v130M62 11v130M278 11v130M62 76h216', 'k-lawn'),
      g('kcap run', dot(82, 84, 34, 'k-ring'), path('M82 58l-6 8h12zM82 110l-6-8h12zM56 84l8-6v12zM108 84l-8-6v12z', 'k-top')), thumb(82, 84, 1),
      soccer ? [[0, -34, 'Fly', 'jump'], [35, 0, 'Kick', 'hit'], [0, 34, 'Dash', 'lob'], [-35, 0, 'Power', 'fire']].map(([x, y, n, d]) => round(mid[0] + 18 + x, mid[1] + 1 + y, 20, n, d)) : [g('kcap jump', path(`M${mid[0]} 22l-11 15h7v14h8v-14h7z`, 'k-top')), g('kcap lob', path(`M${mid[0]} 136l-11-15h7v-14h8v14h7z`, 'k-top')), g('kcap hit', dot(...mid, 25, 'k-ring'), dot(...mid, 15, 'k-top')), g('kcap fire', dot(mid[0] + 46, mid[1], 14, 'k-ring'), word(mid[0] + 46, mid[1] + 4.500, '2x', 'k-name lit')), thumb(mid[0], mid[1], -1)]]
  },
  pad(sport) {
    const soccer = sport === 'soccer', [A, B, X, Y] = soccer ? ['jump', 'lob', 'hit', 'fire'] : ['hit', 'jump', 'lob', ''], top = soccer ? '' : 'fire'
    return [g(`kcap ${top}`, path('M66 30c4-14 14-18 30-18s22 6 24 18z', 'k-top'), top && word(94, 26, 'LB')), g(`kcap ${top}`, path('M274 30c-4-14-14-18-30-18s-22 6-24 18z', 'k-top'), top && word(246, 26, 'RB')),
      path('M92 26h156c28 0 42 18 50 46l14 48c8 28-18 42-38 22l-28-28H94l-28 28c-20 20-46 6-38-22l14-48c8-28 22-46 50-46z', 'k-body'), path('M92 27.500h156c27 0 40 17 48 44', 'k-shine'), g('kcap run', dot(92, 66, 24, 'k-ring'), dot(92, 69, 16, 'k-side'), dot(92, 66, 16, 'k-top'), dot(92, 66, 9, 'k-dip')), g('kcap', dot(208, 100, 19, 'k-ring'), dot(208, 100, 12, 'k-top')), path('M125 87h12v9h9v12h-9v9h-12v-9h-9v-12h9z', 'k-cross'), dot(154, 60, 4, 'k-cross'), dot(186, 60, 4, 'k-cross'),
      round(248, 86, 11.500, 'A', A), round(270, 65, 11.500, 'B', B), round(226, 65, 11.500, 'X', X), round(248, 44, 11.500, 'Y', Y)]
  }
}
function mouse(soccer) { return [path('M290 22c0-12 10-14 18-20', 'k-wire'), g('kcap', rect(256, 28, 68, 112, 34, 'k-side'), rect(256, 24, 68, 112, 34, 'k-top')), g('kcap hit', path('M288 24v42h-32v-8c0-20 13-34 32-34z', 'k-top')), g(`kcap ${soccer ? 'fire' : 'lob'}`, path('M292 24v42h32v-8c0-20-13-34-32-34z', 'k-top')), rect(286, 36, 8, 18, 4, 'k-wheel')] }
// a robot's hand on the glass: round and white, at the end of a dark arm
const thumb = (x, y, side) => g('k-thumb', path(`M${x - side * 74} ${y + 86}Q${x - side * 46} ${y + 26} ${x} ${y}`, 'arm'), dot(x, y, 15, 'palm'), path(`M${x - 8} ${y - 5}a10 10 0 0 1 9-5`, 'k-gleam'))

export const picture = (way, sport) => h('div.hands', { key: `${way} ${sport}`, class: way === 'touch' ? 'touching' : '' }, draw('svg', { viewBox: '0 0 340 152', 'aria-hidden': 'true' }, PICTURE[way](sport)))
export const legend = (way, sport) => h('dl.deeds-of', { key: 'deeds' }, Object.entries(DEEDS[sport]).map(([id, [name, how, why]]) => h('div', { key: id, class: id }, h('dt', name), h('dd', h('b', how[way]), h('small', why)))))
