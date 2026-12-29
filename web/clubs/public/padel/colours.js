// SPDX-License-Identifier: Apache-2.0
// Two colours do all the work, and they are the teams' own. One colour has several uses: light in the air, paint on a shirt, paper
// that is thrown, a word on dark glass (where a deep blue has to be lighter to be read).
const { abs, max, min, round, pow } = Math, TEAMS = [{ id: 'home', name: 'Home', colour: '#ff9d4d' }, { id: 'away', name: 'Away', colour: '#4a8dff' }]
const bytes = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), hexOf = l => '#' + l.map(v => round(max(0, min(255, v))).toString(16).padStart(2, '0')).join(''), lin = v => pow(v / 255, 2.2)
export const mixed = (a, b, k) => { const A = bytes(a), B = bytes(b); return hexOf(A.map((v, i) => v + (B[i] - v) * k)) }
// how bright a colour is to the eye, 0 to 1
export const bright = hex => { const [r, g, b] = bytes(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
// light of this colour: its strongest part is 1, and none of it is quite black, or it would look like a hole
export const light = hex => { const l = bytes(hex).map(lin), m = max(...l, 0.02); return l.map(v => max(0.05, v / m)) }
const word = hex => { let c = hex; for (let k = 0; bright(c) < 0.3 && k < 12; k++) c = mixed(c, '#ffffff', 0.12); return c } // 5 to 1 on the glass of the page
// Cloth of this colour, as it is still that colour in the light of the evening: full, and not too bright
export const cloth = hex => { const [r, g, b] = bytes(hex).map(v => v / 255), hi = max(r, g, b), lo = min(r, g, b), d = hi - lo, l = (hi + lo) / 2; if (d < 0.08) return mixed(hex, '#141a24', 0.12); const h = (hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6, S = max(0.86, d / (1 - abs(2 * l - 1))), L = min(l, 0.47), c = (1 - abs(2 * L - 1)) * S, x = c * (1 - abs(h % 2 - 1)), m = L - c / 2; return hexOf([[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h)].map(v => (v + m) * 255)) }
export function tint(team) {
  const hex = /^#[0-9a-f]{6}$/i.test(team?.colour ?? '') ? team.colour : TEAMS[0].colour, l = light(hex), pale = light(mixed(hex, '#ffffff', 0.45)), deep = light(mixed(hex, '#000000', 0.35)).map(v => v * 0.6)
  return { id: team.id, name: team.name, hex, colour: cloth(hex), lit: l, paper: [l, pale, deep], word: word(hex), pale: mixed(hex, '#ffffff', 0.55), deep: mixed(hex, '#0b1220', 0.55), second: bright(hex) > 0.55 ? mixed(hex, '#14202e', 0.82) : '#f7f3ea' }
}
// Shoes for glass: white, their edge and sole in the colour of the team. They are painted into the colours of a player's body, whose
// shoes are black in its file (and black is also the frame of its face: so only what lies this low)
const SHOE = [['#22262f', '#f6f6f2'], ['#f0c14b'], ['#e9e9e4'], ['#d9d9d4']], LOW = 0.105
export function shod(tint, place, colour) { const pairs = SHOE.map(([a, b]) => [bytes(a), bytes(b ?? colour)]); for (let i = 0; i < place.count; i++) if (place.getY(i) < LOW) for (const [a, b] of pairs) if (a.every((v, k) => abs(v - tint[i * 4 + k]) < 2)) { tint.set(b, i * 4); break } return tint }
// The suit of a robot that fills a place: the team's shirt with a number that belongs to this place on the court, and lights as white as its head
const NUMBERS = [7, 12, 23, 31]
export const paler = (team, seat = 0) => { const { colour } = team, second = '#f4f4f2'; return { colour, second, number: NUMBERS[seat % 4], seed: seat, dress: { '#2f6fd6': colour, '#f4f4f2': second, '#56e3ff': '#f4fbff', '#f0c14b': '#f4fbff' } } }
// whose the two sides of the net are: near is ours, on this side. The page's words have the same colours
export const flags = (s, near, far) => { s.sides = { 1: near, [-1]: far }; const css = document.documentElement.style; css.setProperty('--ours', near.word); css.setProperty('--theirs', far.word) }
// [the team at home, the other one]
export const teamsOf = club => { const l = club?.teams ?? []; return [0, 1].map(i => tint(l[i] ?? TEAMS[i])) }
