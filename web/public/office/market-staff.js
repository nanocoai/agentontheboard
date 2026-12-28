// SPDX-License-Identifier: Apache-2.0
// The shopkeepers: one robot of the house behind every counter. They have no name pill and no row in any list of people; one sees by
// the apron, the badge of their shop and what they wear that they belong to it. They look at whoever comes near, say hello, know
// something about every thing, and cheer when it is sold.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { CAST } from './crowd.js'
import { skinAt } from './fit.js'
import { TAU, clamp, mix, smooth } from './kit.js'
import { FONT } from './sheets.js'
import { FH } from './plan.js'
import { inTower, turnInTower } from './things.js'
import { badge } from './prints.js'
const { sin, cos, PI, abs, max, min, floor, exp, atan2, hypot } = Math, wrap = a => a - floor(a / TAU + 0.5) * TAU, Y = new T.Vector3(0, 1, 0), M = new T.Matrix4(), N = new T.Matrix4(), Q = new T.Quaternion(), QB = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), V = new T.Vector3(), REST = 0.343
// ---- how far out the front of each body is, in millimetres: at 0.35, 0.4 … 0.75 m, and 0 (the face), 15 … 90 degrees (the side)
const FRONT = {
  'bot-mint': [[279, 289, 322, 395, 463, 434, 420], [321, 333, 371, 454, 505, 478, 462], [340, 352, 392, 477, 524, 497, 480], [358, 371, 396, 482, 527, 501, 484], [343, 355, 396, 482, 527, 501, 484], [343, 355, 396, 482, 527, 501, 484], [374, 385, 396, 482, 527, 501, 484], [400, 411, 445, 482, 527, 501, 484], [410, 421, 453, 482, 527, 501, 484]],
  'bot-blue': [[193, 192, 192, 193, 192, 192, 193], [258, 258, 258, 258, 258, 258, 258], [302, 302, 302, 302, 302, 302, 302], [333, 333, 333, 333, 333, 333, 333], [354, 354, 354, 354, 354, 354, 354], [368, 367, 367, 368, 367, 367, 368], [378, 373, 373, 374, 373, 373, 374], [374, 374, 374, 374, 374, 374, 374], [378, 374, 374, 374, 374, 374, 374]],
  'bot-gold': [[403, 407, 421, 441, 464, 484, 492], [406, 410, 424, 444, 468, 487, 495], [427, 431, 446, 467, 492, 512, 521], [438, 443, 458, 479, 505, 526, 535], [445, 449, 464, 486, 512, 533, 542], [465, 469, 473, 489, 515, 537, 546], [466, 471, 482, 491, 517, 539, 548], [467, 472, 483, 492, 518, 540, 549], [467, 472, 484, 492, 518, 540, 549]],
  'bot-violet': [[257, 259, 265, 275, 286, 295, 298], [311, 314, 322, 334, 347, 358, 362], [351, 354, 362, 376, 391, 403, 408], [383, 383, 392, 407, 423, 436, 441], [401, 404, 414, 429, 447, 461, 466], [416, 419, 430, 446, 464, 478, 484], [426, 430, 440, 457, 475, 490, 496], [438, 439, 446, 463, 481, 496, 502], [451, 454, 448, 465, 484, 498, 504]],
  'bot-coral': [[493, 496, 507, 522, 540, 554, 560], [496, 499, 510, 526, 544, 558, 563], [496, 499, 510, 526, 544, 558, 563], [492, 495, 506, 522, 539, 553, 559], [487, 490, 501, 516, 534, 548, 553], [481, 484, 495, 510, 528, 541, 547], [483, 485, 488, 503, 520, 534, 539], [484, 487, 488, 495, 512, 526, 531], [477, 480, 486, 487, 504, 517, 522]],
  'bot-sky': [[182, 183, 187, 191, 197, 201, 203], [271, 273, 278, 285, 293, 299, 301], [332, 333, 340, 348, 358, 366, 368], [377, 379, 386, 396, 407, 416, 419], [413, 415, 423, 434, 446, 455, 459], [459, 462, 470, 483, 496, 506, 511], [464, 466, 475, 487, 500, 511, 515], [481, 483, 492, 505, 519, 530, 534], [510, 513, 505, 517, 532, 543, 548]]
}
// an apron: the height of its band, its hem, how far around it goes
const CUT = { 'bot-mint': [0.655, 0.335, 0.92], 'bot-blue': [0.735, 0.33, 1.08], 'bot-gold': [0.545, 0.285, 1.02], 'bot-violet': [0.68, 0.33, 1.04], 'bot-coral': [0.63, 0.315, 1.02], 'bot-sky': [0.675, 0.33, 1.04] }
const skin = (id, a, y) => { const t = FRONT[id], h = clamp((y - 0.35) / 0.05, 0, 7.999), i = floor(h), d = clamp(abs(a) / (PI / 12), 0, 5.999), j = floor(d), row = r => mix(t[r][j], t[r][j + 1], d - j); return mix(row(i), row(i + 1), h - i) / 1000 }
// cloth hangs straight down from the widest place above it
const hang = (id, a, y, top) => { let r = 0; for (let h = y; h < top + 0.024; h += 0.025) r = max(r, skin(id, a, min(h, top))); return r }
const around = (id, a, y) => { const b = abs(wrap(a)); return b < PI / 2 ? skin(id, b, y) : (q => hypot(q[0], q[2]))(skinAt(id, PI - b, y)) }
function apron(k, p, id) {
  const [top, hem, W] = CUT[id], cloth = k.P('linen', '#ffffff', { rough: 0.8, soft: 0.5, dye: 1, tile: 0.22 }), trim = k.P('leather', '#f0dcb8', { rough: 0.6, coat: 0.2 }), low = v => hem + 0.07 * abs(v) ** 5 * (top - hem) / 0.3, wave = (a, t) => 0.011 * t * t * sin(a * 11 + 0.7), out = (a, y) => hang(id, a, y, top) + 0.013 + wave(a, (top - y) / (top - hem)), at = (a, y, more = 0) => { const r = out(a, y) + more; return [sin(a) * r, y, cos(a) * r] }
  for (const back of [false, true]) k.sheet((u, v) => { const s = v * 2 - 1, y = mix(top, low(s), u); return at(s * W, y, back ? -0.006 : 0) }, 12, 30, cloth, { back: !back, keep: true })
  // the hem, the band and its bow
  const edge = []; for (let i = 0; i <= 30; i++) { const s = i / 15 - 1; edge.push(at(s * W, low(s), 0.002)) } k.tube(edge, 0.0065, trim, { sides: 6, keep: k.few > 0.3 }); for (const e of [-1, 1]) k.tube(Array.from({ length: 9 }, (_, i) => at(e * W, mix(top, low(1), i / 8), 0.002)), 0.0065, trim, { sides: 6, keep: k.few > 0.3 })
  k.sheet((u, v) => { const a = -(v * 2 - 1) * PI, r = around(id, a, top) + 0.02 - 0.006 * (2 * u - 1) ** 2; return [sin(a) * r, top + 0.03 - 0.056 * u, cos(a) * r] }, 4, 64, trim, { wrapV: true, keep: true, back: true })
  const b = around(id, PI, top) + 0.03; k.at({ p: [0, top, -b], ry: PI }, () => { k.ball([0.028, 0.026, 0.022], trim, { sides: 12, rows: 8, keep: true }); for (const e of [-1, 1]) { for (const back of [false, true]) k.sheet((u, v) => { const a = v * TAU, c = 0.5 - 0.5 * cos(a); return [e * (0.012 + 0.115 * c), 0.045 * sin(a) * (0.35 + 0.65 * c) + 0.012, (u - 0.5) * 0.036 * (1 + c) + 0.008] }, 2, 20, trim, { back, keep: true }); for (const back of [false, true]) k.sheet((u, v) => [e * (0.012 + 0.05 * u) + (v - 0.5) * 0.034, -0.02 - 0.15 * u, 0.006 + 0.02 * sin(u * 3)], 6, 2, trim, { back: back === e > 0, keep: k.few > 0.15 }) } })
  // a pocket with what one needs in a shop: a pencil and a rule
  const pt = mix(top, hem, 0.42), pb = mix(top, hem, 0.82), pw = 0.3; for (const back of [false, true]) k.sheet((u, v) => { const s = v * 2 - 1, y = mix(pt, pb + 0.012 * abs(s) ** 6, u); return at(s * pw, y, (back ? 0.004 : 0.012) + 0.008 * (1 - u) * (1 - s * s)) }, 5, 12, cloth, { back: !back, keep: k.few > 0.15 }); k.tube(Array.from({ length: 13 }, (_, i) => { const s = i / 6 - 1; return at(s * pw, pt, 0.013 + 0.008 * (1 - s * s)) }), 0.006, trim, { sides: 6, keep: k.few > 0.15 })
  const q = at(0.13, pt, 0.01); k.at({ p: q, ry: 0.13, rz: -0.12 }, () => { k.rod([0, -0.05, 0], [0, 0.075, 0], 0.0075, k.P('plain', '#f2b21d', { rough: 0.4, coat: 0.4 }), 6); k.turned([[0.0075, 0.075], [0.0015, 0.097], [0, 0.099]], k.P('oak', '#e9cfa2', { rough: 0.6 }), { sides: 6, per: 1 }) }); const w = at(-0.1, pt, 0.01); k.at({ p: [w[0], w[1] + 0.02, w[2]], ry: -0.1, rz: 0.1 }, () => k.board(0.034, 0.13, 0.005, k.P('oak', '#e2c096', { rough: 0.5, coat: 0.3 }), { soft: 0.002 }))
}
export const APRONS = Object.fromEntries(Object.keys(CUT).map(id => ['apron-' + id, (k, p) => apron(k, p, id)]))
// ---- who works where. cast: which robot (crowd.js), worn: things of the catalogue, cloth: the colour of the apron, badge: [enamel, picture], pitch comes from the robot
const rgb = h => new T.Color(h).toArray(), HOSTS = {
  hats: { cast: 'bot-violet', worn: { hat: 'top-hat' }, cloth: '#7a2145', sign: ['#2a1626', '#f3c969'], acts: ['cheer', 'dance'] },
  wings: { cast: 'bot-sky', worn: { hat: 'shades', back: 'cape' }, cloth: '#e8dcc2', sign: ['#1f4f86', '#ffffff'], acts: ['cheer', 'dance'] },
  petshop: { cast: 'bot-coral', worn: {}, cloth: '#5d8f3a', sign: ['#fff3d8', '#5d8f3a'], acts: ['hug', 'cheer'] },
  depot: { cast: 'bot-blue', worn: { hat: 'cap' }, cloth: '#e8871a', sign: ['#1f2a33', '#ffb52e'], acts: ['complain', 'cheer'] },
  smackbar: { cast: 'bot-mint', worn: { hat: 'beanie' }, cloth: '#b3261f', sign: ['#fff0d8', '#b3261f'], acts: ['smack', 'cheer'] },
  workshop: { cast: 'bot-gold', worn: { hat: 'shades' }, cloth: '#6b4024', sign: ['#1c3a40', '#e8b45a'], acts: ['complain', 'cheer'] },
  gallery: { cast: 'bot-violet', worn: { hat: 'wizard-hat' }, cloth: '#1f5a48', sign: ['#123a2e', '#f3c969'], acts: ['dance', 'cheer'] },
  scoredesk: { cast: 'bot-mint', worn: { hat: 'top-hat' }, cloth: '#24302c', sign: ['#1f5a48', '#f3c969'], acts: ['type', 'cheer'] }
}
// ---- what they say. Short, and never about people
const HELLO = {
  hats: ['Come in! Your head looks cold.', 'Hats left, hats right, hats on trees!', 'A new hat is a new day.'], wings: ['Welcome! Mind the propeller.', 'Everything here goes on your back.', 'Step into the wind. I dare you.'], petshop: ['Hello! Please do not wake the eggs.', 'They all want to go home with you.', 'Careful, the grass is somebody.'], depot: ['Hello! It fits in a box. Everything does.', 'Chairs, desks, dragons. No, no dragons.', 'Take a seat. Then buy the seat.'],
  smackbar: ['Hello, champ! Pick something soft.', 'No robots were hurt. Not really.', 'Everything here squeaks. I checked.'], workshop: ['Here we build things together.', 'One coin from everybody, and it grows.', 'Watch your fingers. And the wheels.'], gallery: ['Psst. There is only one of each.', 'Behind this glass sleep legends.', 'The gripper chooses. You only pay.'], scoredesk: ['Shall I print your score? It is long.', 'Every point is written down here.', 'I love numbers. Yours the most.']
}
// an office can do without shops, or without cards
const CLOSED = { all: ['Sorry, the shops are closed in this office.', 'Still closed. But I like the company.', 'Closed. I only dust the shelves.'], gallery: ['Sorry, there are no cards in this office.', 'Closed. The frames are dreaming.', 'Still closed. Nice of you to look in.'], workshop: ['Nothing to build here at the moment.', 'Closed. The wheels need a rest too.', 'Still closed. The coffee is warm, though.'] }
const ABOUT = {
  cap: 'People who ship wear this one.', beanie: 'Warm. Also good for sad builds.', headphones: 'Nobody will ask you anything.', shades: 'For very bright ideas.', 'top-hat': 'I have one too. Good taste!', 'wizard-hat': 'Careful. It knows things.', crown: 'For somebody who really earned it.',
  backpack: 'Holds one laptop and nine snacks.', cape: 'It does nothing. It does it well.', jetpack: 'Please do not ask about landing.', wings: 'Yes, they really flap.', 'ring-aura': 'You will glow in meetings.', sparkles: 'They never come out of the carpet.', lightning: 'Not near the server room, please.', galaxy: 'Some stars are included.',
  'rubber-duck': 'Explain your bug to it.', 'lava-lamp': 'I can watch mine for hours.', 'book-stack': 'I have read the top one.', bonsai: 'Speak softly. It listens.', espresso: 'One more cup. The last one.', trophy: 'First place in owning a trophy.', keyboard: 'Click. Click. Clack.', 'three-screens': 'One for work, two for charts.', monstera: 'It grows when you merge.', 'mini-fridge': 'Cold drinks, warm heart.', arcade: 'The high score is mine.', 'big-desk': 'Room for all your elbows.', 'standing-desk': 'It goes up. You stay up.', 'ball-chair': 'Good for the back. Bouncy.', 'racing-chair': 'Zero to lunch in four seconds.', throne: 'Now every meeting is yours.',
  turtle: 'Slow. But never late.', hamster: 'It runs more than all of us.', corgi: 'Short legs, big plans.', 'robot-dog': 'No walks needed. Only power.', dragon: 'It is house trained. Mostly.', 'smack-keyboard': 'For when words are not enough.', 'smack-chicken': 'It squeaks. That is the point.', 'smack-pan': 'It also makes eggs.', 'smack-hammer': 'Soft. I tested it on me.', 'smack-anvil': 'Lift it with your knees.'
}
const RARE = { rare: ['Good eye. Not many have it.', 'That one is rare.'], epic: ['Ooh. That one makes heads turn.', 'Epic. I polish it every day.'], legendary: ['Legendary. I bow a little when I pass it.', 'You found the best thing I have.'], unique: ['There is only one of these. One!'] }, BUILD = ['Everybody puts a little in.', 'When it is full, we build it.', 'It will stand in the office for all.'], SOLD = ['Sold! It was made for you.', 'Yes! Great choice!', 'Take good care of it!', 'It suits you so well!'], THANKS = ['Thank you! It grows!', 'Clink! I love that sound.'], one = (l, n) => l[((n % l.length) + l.length) % l.length]
// a bubble in a cell of the labels: one or two lines, a small tail to the head below
export const bubble = text => (g, w, h) => {
  const size = 25; g.font = `800 ${size}px ${FONT}`; const most = w - 40, words = text.split(' '); let lines = [text]; if (g.measureText(text).width > 330 && words.length > 3) { let best = 1e9; for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), l = max(g.measureText(a).width, g.measureText(b).width); if (l < best) { best = l; lines = [a, b] } } } const two = lines.length > 1, s = two ? 21.5 : size; g.font = `800 ${s}px ${FONT}`; const l = min(most, max(...lines.map(t => g.measureText(t).width))), W = l + 34, H = two ? 53 : 42, x = (w - W) / 2, y = two ? 1.5 : 8
  g.beginPath(); g.roundRect(x, y, W, H, two ? 17 : 19); g.moveTo(w / 2 - 10, y + H - 1); g.lineTo(w / 2 + 1, h - 1.5); g.lineTo(w / 2 + 12, y + H - 1); g.fillStyle = '#fffaf0'; g.fill(); g.fillStyle = '#2b1f1a'; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((t, i) => g.fillText(t, w / 2, two ? 16.5 + i * 24 : y + H / 2 + 1.5, most)); return min(1, (W + 6) / w)
}
export class Keeper {
  constructor(shop) {
    const { market, info, place, id } = shop, { stage } = market, h = this.host = HOSTS[id] ?? HOSTS.hats, k = info.keeper; Object.assign(this, { shop, stage, id, words: [], t: 0, said: 0, next: 5 + (place.id ?? 0) % 7, base: turnInTower(place.A, k.turn), here: false })
    // behind a counter they stand on a step, so that one sees their face
    this.turn = this.base; this.step = (k.y ? 0 : max(0, (info.counter?.y ?? 0) - 0.7)) + (k.up ?? 0); const at = inTower(place.A, place.floor, k.x, (k.y || 0) + this.step, k.z, new T.Vector3()); this.p = stage.people.add({ cast: max(0, CAST.indexOf(h.cast)), at, turn: this.base, clip: 'idle', speed: 0.95, phase: market.shops.indexOf(shop) * 0.37 % 1, mood: 'happy', A: place.A, half: place.data[8], zone: place.data[11], floor: place.floor, place, worn: h.worn, remote: true, staff: id }) /* remote: they stand and turn as I say */
    this.home = at.clone(); this.cloth = rgb(h.cloth); this.sign = badge(id, ...h.sign); this.bot = h.cast
  }
  // where the body is now (as wear.js does it): a matrix from the frame of the standing robot into the tower
  frame() {
    const { p, stage } = this, r = p.robot; if (r) { if (!r.group.visible) return false; const b = r.bone.body; b.updateWorldMatrix(true, false); M.copy(b.matrixWorld).multiply(N.makeTranslation(0, -REST, 0)); return true }
    const { crowd } = stage.people, rows = crowd.rows[p.cast], clip = rows[p.clip] ?? rows.idle, { data: D, width } = crowd.tex.image, x = crowd.time.value * p.speed / clip.long + p.phase, f = (x - floor(x)) * (clip.frames - 1), i = floor(f), t = f - i, o = ((clip.from + i) * width + 6) * 4, q = o + width * 4, v = n => D[o + n] + (D[q + n] - D[o + n]) * t
    N.set(v(0), v(1), v(2), v(3), v(4), v(5), v(6), v(7), v(8), v(9), v(10), v(11), 0, 0, 0, 1); M.compose(p.at, Q.setFromAxisAngle(Y, p.turn), S.setScalar(p.size ?? 1)).multiply(N); return true
  }
  // ---- words. tone: how it looks while saying it
  say(text, { long = 0, mood = 'happy', clip = null, soon = 0 } = {}) { if (!text) return; this.words = [{ text, t: -soon, long: long || 1.7 + text.length * 0.052, mood, clip, new: true }]; this.said = this.t }
  play(clip, more = {}) { this.p.robot?.play(clip, { loop: false, then: 'idle', again: true, fade: 0.15, ...more }) }
  cheer(text = one(SOLD, this.n = (this.n ?? this.shop.place.id ?? 0) + 1)) { const { p } = this; this.play('cheer'); p.robot?.hop?.(1); this.say(text, { mood: 'excited', long: 2.8 }); this.next = this.t + 7 }
  // to another place with one jump (up on the counter, for a show), and with nothing given back to where they belong
  leap(to = null) { const { p } = this; const b = (to ?? this.home).clone(); this.move = { a: p.at.clone(), b, t: 0, long: 0.42 + 0.13 * p.at.distanceTo(b) }; this.play('jump', { fade: 0.08 }); p.robot?.hop?.(0.7) }
  thanks() { this.cheer(one(THANKS, this.m = (this.m ?? 0) + 1)) }
  // somebody stands in front of a thing for the first time
  about(e) {
    if (this.t - this.said < 2.4 || this.told === e) return; this.told = e; const { data } = e, n = this.words_ = (this.words_ ?? 0) + 1; let text = null, mood = 'happy'; if (e.kind === 'upgrade') text = data.done ? 'Look! We built it together.' : one(BUILD, n); else if (e.mine) text = 'That one is yours already.'; else if (e.level) { text = `Come back at level ${e.level}. I will wait.`; mood = 'content' } else { const own = ABOUT[e.name], r = RARE[data.rarity]; text = r && (!own || n % 3 === 0) ? one(r, n) : own ?? (e.kind === 'card' ? one(RARE.unique, 0) : r ? one(r, n) : null); if (['epic', 'legendary', 'unique'].includes(data.rarity)) mood = 'love' } this.say(text, { mood, soon: 0.35 })
  }
  update(dt, camera) {
    const { p, stage, shop, id } = this, { game, people, noise, names } = stage, { me } = game, r = p.robot; this.t += dt; const dx = me.pos.x - p.at.x, dz = me.pos.z - p.at.z, d = hypot(dx, dz), same = me.floor === shop.place.floor && game.mode === 'me', inside = same && me.inRoom === shop.place, close = same && (inside || d < 5.2)
    const m = this.move; if (m) { m.t = min(1, m.t + dt / m.long); const k = m.t * m.t * (3 - 2 * m.t); p.at.lerpVectors(m.a, m.b, k); p.at.y += 4 * (0.3 + 0.16 * m.a.distanceTo(m.b)) * m.t * (1 - m.t); if (m.t >= 1) { this.move = null; p.robot?.hop?.(-0.6) } }
    // they turn to whoever is near, but stay behind their counter
    const want = close ? this.base + clamp(wrap(atan2(dx, dz) - this.base), -1.25, 1.25) : this.base; this.turn += wrap(want - this.turn) * (1 - exp(-dt * 5)); p.turn = this.turn; p.wanted = inside; if (close) p.met = people.now
    if (inside && !this.here && this.t - (this.hi ?? -99) > 22) { this.hi = this.t; this.say(shop.closed ? one(CLOSED[id] ?? CLOSED.all, this.k = (this.k ?? -1) + 1) : one(HELLO[id] ?? HELLO.hats, this.k = (this.k ?? (Date.now() / 60000 | 0)) + 1), { soon: 0.45, mood: shop.closed ? 'content' : 'happy' }); if (r) { this.play('wave'); r.feel('joy', 2.6) } noise?.hello(p) } this.here = inside
    // in a closed shop they sleep until somebody comes
    const naps = shop.closed && !close; p.mood = naps ? 'asleep' : 'happy'; if (r && (naps !== !!this.naps || naps && this.t > this.wake)) { r.feel(naps ? 'asleep' : 'surprised', naps ? 9 : 1.1); this.wake = this.t + 7 } this.naps = naps
    // something to do when nobody talks
    if (this.t > this.next && !shop.closed) { this.next = this.t + 9 + (shop.place.id ?? 0) % 5; if (r && d < 14 && !this.words.length && !shop.market.show_) { const a = this.host.acts, c = a[(this.acts = (this.acts ?? 0) + 1) % a.length]; this.play(c); r.feel(['content', 'happy', 'wink'][this.acts % 3], 2.4) } }
    for (const w of this.words) { w.t += dt; if (w.t < 0) continue; if (w.new) { w.new = false; r?.feel(w.mood, w.long); if (w.clip) this.play(w.clip); if (d < 9) noise?.babble?.(PITCH[p.cast] ?? 1, { ...this.ear(noise), n: min(7, 2 + (w.text.length / 9 | 0)) }) }
      const top = names.top(p, V), far = top.distanceTo(camera.position); if (far > 17) continue; const s = clamp(far / 4.2, 0.78, 2.2), a = smooth(0, 0.16, w.t) * (1 - smooth(w.long - 0.25, w.long, w.t)), pop = 1 + 0.32 * exp(-w.t * 8) * sin(w.t * 19 + 1.2); stage.names.labels.put({ key: 'k ' + w.text, draw: bubble(w.text), x: top.x, y: top.y, z: top.z, high: 0.33 * s * pop, up: 0.2 * s, alpha: a, front: max(1.4, far * 0.4) }) }
    this.words = this.words.filter(w => w.t < w.long)
  }
  ear(noise) { const { at } = this.p, q = noise.at?.(at.x, at.y + 1, at.z, 5) ?? { loud: 1, pan: 0 }; return { loud: 0.075 * q.loud, pan: q.pan } }
  // the apron and its badge
  draw(camera) {
    const { p, shop } = this, { things, prints } = shop.market; if (p.at.distanceTo(camera.position) > (phone ? 22 : 38)) return; if (this.step > 0.04) things.put('step', { at: this.home, turn: this.base, room: shop.room }, camera); if (!this.frame()) return; M.decompose(P, QB, S); const size = S.x; things.put('apron-' + this.bot, { at: P, q: QB, size, dye: this.cloth, room: shop.room }, camera)
    const [top, hem] = CUT[this.bot], a = -0.62, y = mix(top, hem, 0.27), r = hang(this.bot, a, y, top) + 0.02; V.set(sin(a) * r, y, cos(a) * r).multiplyScalar(size).applyQuaternion(QB).add(P); prints.put('badge', { at: V, q: Q.copy(QB).multiply(TILT.setFromAxisAngle(Y, a)), size: 1.05 * size, room: shop.room, key: 'badge ' + this.id, draw: this.sign }, camera)
  }
}
const TILT = new T.Quaternion(), PITCH = [1, 1.26, 0.84, 1.5, 0.94, 1.12]
export { FH, HOSTS }
