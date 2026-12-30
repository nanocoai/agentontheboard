// SPDX-License-Identifier: Apache-2.0
// The Canteen: what comes out of the fire and rides down the table, who takes it from there, the soup, all words, and the bell. One ring, and whoever is on
// a break comes and eats. (The room: tools/house/halls/canteen.js. Its measures: ../halls.js. Who comes: ../staff.js, lunch)
import * as T from 'three/webgpu'
import { attribute, float, fract, mix, positionWorld, sin, smoothstep, uv, vec3 } from 'three/tsl'
import { uniform } from '../../engine/uniform.js'
import { MID } from '../../office/plan.js'
import { CANTEEN } from '../halls.js'
import { Z0 } from '../measures.js'
import { Gaze, duckly, laid, mesh, over, painted, shape, signs, tube, word } from './kit.js'
import { notice } from './notices.js'
const { PI, abs, atan2, ceil, cos, exp, floor, hypot, max, min, random } = Math, S_ = Math.sin, TAU = PI * 2
const { oven: O, table: B, belt: L, seats: E, end: Q, pot: P, fridge: F, menu: M, neon: N, java: J, bell: D, stack: K, salt, round: R, kitchen } = CANTEEN, INK = '#2a2622', CHALK = '#f4efe2', AMBER = '#f2b13c', RED = '#b5332a'
export const LUNCH = 120 // so long everybody stays, in seconds
const GAP = 1.12, FROM = O.x + 0.86, LONG = 10.3 - FROM, TOP = L.y - 0.026, MOST = 34, BITES = 4, MENU = ['pizza', 'donut', 'soup', 'pizza', 'burger', 'salad', 'pizza', 'cake'], KINDS = [...new Set(MENU), 'duck'], kindOf = n => n % 23 === 11 ? 'duck' : MENU[(n % 8 + 8) % 8]
// ---- what there is to eat. Each stands on something of its own, about 0.4 wide
const plate = (k, r = 0.2, c = '#f3ecdd') => k.turned([[r * 0.55, 0], [r, 0.02], [r * 1.02, 0.026], [r * 0.6, 0.014], [0, 0.012]], k.P('plain', c, { rough: 0.3, coat: 0.6 }), { sides: 20, per: 1 }), dots = (k, n, make) => { for (let i = 0; i < n; i++) make(i, i * 2.39996, ((i + 0.6) / n) ** 0.5) }
const FOOD = {
  pizza(k) {
    k.turned([[0.235, 0], [0.24, 0.008], [0.235, 0.018], [0, 0.018]], k.P('plain', '#b98350', { rough: 0.5, coat: 0.3 }), { sides: 24, per: 1 }); k.turned([[0.19, 0.018], [0.215, 0.03], [0.208, 0.052], [0.182, 0.05], [0.172, 0.04]], k.P('plain', '#d08a45', { rough: 0.8 }), { sides: 24, per: 1 }); k.turned([[0.18, 0.042], [0, 0.046]], k.P('plain', '#f1bd43', { rough: 0.45, coat: 0.3 }), { sides: 20, per: 1 })
    dots(k, 7, (i, a, r) => k.at({ p: [cos(a) * r * 0.145, 0.047, S_(a) * r * 0.145] }, () => k.ball([0.034, 0.009, 0.034], k.P('plain', RED, { rough: 0.4, coat: 0.4 }), { sides: 10, rows: 4 }))); dots(k, 5, (i, a, r) => k.at({ p: [cos(a + 1) * r * 0.14, 0.055, S_(a + 1) * r * 0.14], ry: a }, () => k.ball([0.026, 0.005, 0.013], k.P('plain', '#3f8a35', { rough: 0.6 }), { sides: 7, rows: 3 })))
  },
  donut(k) {
    plate(k, 0.17, '#dfe8dc'); const ring = (r, y, x, p) => k.tube(Array.from({ length: 21 }, (_, i) => [cos(i / 20 * TAU) * r, y, S_(i / 20 * TAU) * r]), x, p, { sides: 9 }); ring(0.092, 0.066, 0.052, k.P('plain', '#d9984e', { rough: 0.7 })); ring(0.092, 0.08, 0.05, k.P('plain', '#ff86b0', { rough: 0.25, coat: 0.8 }))
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.092 + ((i * 0.37) % 1 - 0.5) * 0.06; k.at({ p: [cos(a) * r, 0.128 - abs(r - 0.092) * 0.35, S_(a) * r], ry: a * 3 }, () => k.board(0.022, 0.008, 0.008, k.P('plain', ['#fff6e0', '#3fb8e8', '#ffd42e', '#7a5cff'][i % 4], { rough: 0.4 }), { soft: 0.002 })) }
  },
  burger(k) {
    plate(k, 0.18); const bun = k.P('plain', '#c9853f', { rough: 0.55, coat: 0.25 }); k.turned([[0.1, 0.014], [0.118, 0.03], [0.118, 0.052], [0, 0.056]], bun, { sides: 18, per: 1 }); k.at({ p: [0, 0.062, 0] }, () => k.turned([[0.132, -0.004], [0.14, 0.004], [0.1, 0.01], [0, 0.012]], k.P('plain', '#6aa83c', { rough: 0.6 }), { sides: 14, per: 1 })); k.turned([[0.118, 0.07], [0.126, 0.084], [0.116, 0.1], [0, 0.102]], k.P('plain', '#5a2f1e', { rough: 0.7 }), { sides: 18, per: 1 }); k.at({ p: [0, 0.105, 0], ry: 0.5 }, () => k.board(0.21, 0.008, 0.21, k.P('plain', '#f6b32c', { rough: 0.4, coat: 0.4 }), { soft: 0.003 }))
    k.turned([[0.116, 0.112], [0.124, 0.128], [0.112, 0.168], [0.072, 0.2], [0.03, 0.212], [0, 0.213]], bun, { sides: 18, per: 1 }); dots(k, 9, (i, a, r) => k.at({ p: [cos(a) * r * 0.08, 0.212 - r * r * 0.022, S_(a) * r * 0.08], ry: a }, () => k.ball([0.009, 0.004, 0.006], k.P('plain', '#fff0cf', { rough: 0.6 }), { sides: 6, rows: 3 })))
  },
  soup(k) { k.turned([[0.075, 0], [0.085, 0.012], [0.15, 0.06], [0.17, 0.112], [0.162, 0.116], [0.146, 0.086]], k.P('plain', '#c05f3a', { rough: 0.3, coat: 0.7 }), { sides: 22, per: 1 }); k.turned([[0.153, 0.094], [0, 0.096]], k.P('plain', '#7f9f24', { rough: 0.2, coat: 0.9 }), { sides: 20, per: 1 }); k.tube(Array.from({ length: 16 }, (_, i) => [cos(i * 0.62) * (0.018 + i * 0.006), 0.098, S_(i * 0.62) * (0.018 + i * 0.006)]), 0.007, k.P('plain', '#f3f2dc', { rough: 0.3 }), { sides: 5 }); k.tube([[0.05, 0.1, 0.04], [0.15, 0.13, 0.1], [0.24, 0.19, 0.15]], 0.009, k.P('plain', '#d5d8df', { rough: 0.25, metal: 1 }), { sides: 6, smoothBy: 2 }) },
  salad(k) { k.turned([[0.07, 0], [0.09, 0.012], [0.16, 0.07], [0.172, 0.108], [0.164, 0.11], [0.14, 0.074]], k.P('plain', '#f3ecdd', { rough: 0.3, coat: 0.6 }), { sides: 22, per: 1 }); dots(k, 13, (i, a, r) => k.at({ p: [cos(a) * r * 0.12, 0.1 + (1 - r) * 0.045, S_(a) * r * 0.12], ry: a, rx: 0.5 }, () => k.ball([0.055, 0.02, 0.04], k.P('plain', ['#5f9f3a', '#86bb4a', '#3f7d33'][i % 3], { rough: 0.6 }), { sides: 8, rows: 5 }))); for (const [x, z] of [[0.05, 0.05], [-0.07, 0.03], [0.01, -0.08]]) k.at({ p: [x, 0.145, z] }, () => k.ball(0.03, k.P('plain', '#d8392a', { rough: 0.15, coat: 0.9 }), { sides: 10, rows: 7 })) },
  cake(k) { plate(k, 0.16, '#dfe8dc'); k.turned([[0.07, 0.014], [0.092, 0.09], [0.07, 0.092]], k.P('plain', '#7a4a2c', { rough: 0.8 }), { sides: 16, per: 1 }); const cream = k.P('plain', '#fff1dc', { rough: 0.35, coat: 0.4 }); for (const [r, y] of [[0.092, 0.1], [0.066, 0.135], [0.036, 0.164]]) k.at({ p: [0, y, 0] }, () => k.ball([r, 0.03, r], cream, { sides: 14, rows: 7 })); k.at({ p: [0, 0.2, 0] }, () => k.ball(0.026, k.P('plain', '#d8263a', { rough: 0.12, coat: 1 }), { sides: 10, rows: 7 })) },
  duck(k) { plate(k, 0.2); k.at({ p: [0, 0.098, 0], s: 1.0 }, () => duckly(k)) }
}
export class Hall {
  constructor(s, q, group) {
    const { light } = s, skin = painted(light), time = this.time = uniform(0), run = this.run_ = uniform(0), fire = this.fire = uniform(1); Object.assign(this, { s, q, group, clock: 0, run: 100, fast: 0, hit: 9, sat: null, gone: new Set(), guests: new Map(), later: [], cache: null, gaze: new Gaze(this) })
    group.add(this.words = signs(light, this.signs(), { wide: 2048 }), belt(light, run, fire), flames(light, time), soup(light, time), steam(light, time))
    // ---- what rides, and what stands before somebody: one shape for each kind
    this.food = Object.fromEntries(KINDS.map(id => { const o = new T.InstancedMesh(shape(FOOD[id], { seed: 3 }), skin, MOST); o.count = 0; o.frustumCulled = false; o.castShadow = true; o.layers.enable(2); group.add(o); return [id, o] }))
    // ---- the bell: as on a counter, but for everybody
    const brass = k => k.P('plain', '#e8b85c', { rough: 0.16, metal: 1, coat: 0.6 }), r = D.r; this.dome = mesh(shape(k => { k.turned([[r, 0], [r * 1.02, 0.03], [r * 0.98, 0.07], [r * 0.9, 0.075]], k.P('plain', '#26221f', { rough: 0.4, coat: 0.5 }), { sides: 44, per: 1 }); k.turned([[r * 0.93, 0.085], [r * 0.95, 0.12], [r * 0.93, 0.2], [r * 0.85, 0.32], [r * 0.7, 0.43], [r * 0.48, 0.51], [r * 0.24, 0.548], [r * 0.12, 0.556], [0, 0.557]], brass(k), { sides: 44, per: 3 }) }, { seed: 2 }), skin); this.dome.position.set(D.x, D.y, D.z)
    this.knob = mesh(shape(k => { k.turned([[0.05, 0], [0.05, 0.1], [0.13, 0.115], [0.155, 0.14], [0.14, 0.175], [0.07, 0.195], [0, 0.198]], brass(k), { sides: 24, per: 2 }) }, { seed: 2 }), skin); group.add(this.dome, this.knob); for (const o of [this.dome, this.knob]) { o.castShadow = true; o.layers.enable(2) }
    this.drops = new T.InstancedMesh(shape(k => k.ball(1, k.P('plain', '#8fb52c', { rough: 0.15, coat: 1 }), { sides: 10, rows: 7 }), { seed: 1 }), painted(light, 0.12), 6); this.drops.frustumCulled = false; group.add(this.drops)
    const sit = { say: 'Sit down and eat', run: (me, p) => this.seat(p) }, front = B.z + E.off
    this.acts = [
      { id: 'bell', say: 'Ring the lunch bell', at: [D.x, D.y + 0.45, D.z], far: 2.4, up: 0.75, wide: 1.05, to: { x: D.x - 1.28, z: D.z + 0.35, turn: PI / 2 + 0.25 }, run: me => this.press(me) },
      ...E.xs.map((x, i) => ({ id: `seat ${i}`, ...sit, at: [x, 0.7, front], far: 1.15, up: 0.75, wide: 0.72, also: [[x, 0.9, B.z], [x, 0.7, B.z - E.off]] })), { id: 'box', ...sit, say: 'Sit down', at: [R.x, 0.8, R.z], far: 1.9, up: 0.5, wide: 1.1 },
      { id: 'more', say: 'Take another one', at: [0, 1, B.z], sits: true, wide: 0.01, run: () => { const g = this.guests.get('me'); if (g) this.done(g, true) } },
      { id: 'stack', say: 'Climb the full stack', at: [K.x, K.y * 0.7, K.z], far: 2.7, up: 1.1, wide: 1.5, run: me => this.climb(me) },
      { id: 'soup', say: 'Taste the soup', at: [P.x, P.y, P.z + 0.2], far: 1.5, up: 0.45, wide: 0.75, to: { x: P.x, z: kitchen.z + 1.12, turn: PI }, run: me => this.taste(me) },
      { id: 'fridge', say: 'Look into the cache', at: [F.x, 1.4, F.z + 0.5], far: 1.6, up: 0.6, wide: 1.0, to: { x: F.x + 0.1, z: F.z + 1.25, turn: PI }, run: me => this.ask(me) }
    ]
  }
  // ---- the words
  signs() {
    const chalk = (c, w) => (t, x, y, px, colour = CHALK, o = {}) => word(c, t, w, 0, { x: x * w, y, px, colour, weight: 600, align: 'left', ...o }), face = F.z + F.d / 2 - 0.0085, paper = (c, w, h, dye = '#fff6d8') => { c.translate(w / 2, h / 2); c.rotate(-0.04); c.translate(-w / 2, -h / 2); c.fillStyle = dye; c.fillRect(w * 0.05, h * 0.06, w * 0.9, h * 0.88) }
    return [
      notice('canteen'),
      { at: [N.x, N.y, Z0 + 0.075], w: 6.7, h: 0.95, dense: 140, glow: 3.0, draw: (c, w, h) => tube(c, 'CONTINUOUS DELIVERY', w, h, '#ff7a35', { size: h * 0.62, space: 0.07 }) },
      { at: [M.x, M.y, Z0 + 0.0775], w: M.w - 0.1, h: M.h - 0.1, dense: 190, lit: 1.15, draw: (c, w, h) => {
        const t = chalk(c, w), y = i => h * (0.32 + i * 0.105); t('TODAY', 0.05, h * 0.12, h * 0.13, AMBER, { weight: 800, space: 0.06 }); t('served until it works', 0.95, h * 0.13, h * 0.055, '#b9c7bb', { align: 'right', weight: 500 }); c.strokeStyle = '#b9c7bb'; c.lineWidth = h * 0.006; c.beginPath(); c.moveTo(w * 0.05, h * 0.215); c.lineTo(w * 0.95, h * 0.225); c.stroke()
        ;[['Soup of the day', 'technical debt', '#a9d04a'], ['', '(yesterday\'s, too)', '#b9c7bb'], ['Spaghetti code', 'hand-written'], ['Copy pasta', 'the same everywhere'], ['Hash browns', 'not reversible'], ['Chef\'s special', 'undefined', '#ff8f6a'], ['Forks', 'free. Keep them up to date']].forEach(([a, b, dye = CHALK], i) => { const at = y(i) - (i > 1 ? h * 0.03 : 0); let from = w; if (a) { t(a, 0.05, at, h * 0.072, CHALK, { weight: 700 }); from = w * 0.07 + c.measureText(a).width } t(b, 0.95, at, h * (a ? 0.066 : 0.048), dye, { align: 'right', weight: a ? 600 : 500 }); const to = w * 0.93 - c.measureText(b).width; c.fillStyle = '#6f7f75'; for (let x = from; x < to; x += h * 0.03) { c.beginPath(); c.arc(x, at + h * 0.022, h * 0.0045, 0, 7); c.fill() } })
      } },
      { at: [Q.x, 1.13, B.z + Q.d / 2 + 0.0015], w: 0.92, h: 0.42, dense: 360, lit: 1.2, draw: (c, w, h) => { word(c, '/dev/null', w, 0, { y: h * 0.36, px: h * 0.46, colour: INK, weight: 800 }); word(c, 'it never complains', w, 0, { y: h * 0.76, px: h * 0.2, colour: '#4a4a46', weight: 500 }) } },
      { at: [F.x - 0.12, 1.93, face], w: 1.2, h: 0.36, dense: 260, draw: (c, w, h) => word(c, 'CACHE', w, h, { share: 0.86, colour: '#1f5a4b', weight: 800, space: 0.14 }) }, { at: [F.x - 0.4, 1.19, face], w: 0.6, h: 0.36, dense: 420, draw: (c, w, h) => { paper(c, w, h); word(c, 'Best before', w, 0, { y: h * 0.33, px: h * 0.2, colour: INK, weight: 500 }); word(c, '1970-01-01', w, 0, { y: h * 0.63, px: h * 0.27, colour: RED, weight: 800 }) } },
      this.state = { at: [F.x + 0.12, 0.86, face], w: 0.92, h: 0.34, dense: 300, draw: (c, w, h) => { const t = this.cache; if (!t) return; c.fillStyle = t === 'HIT' ? '#1f7a4d' : RED; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, h * 0.2); c.fill(); word(c, `CACHE ${t}`, w, h, { share: 0.56, colour: '#fff', weight: 800, space: 0.04 }) } },
      { at: [J.x, 0.56, J.z + 0.512], w: 2.1, h: 0.62, dense: 220, lit: 1.5, draw: (c, w, h) => { c.fillStyle = '#f3ecdd'; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, h * 0.14); c.fill(); word(c, 'COFFEE', w, 0, { y: h * 0.38, px: h * 0.46, colour: '#7a2f1d', weight: 800, space: 0.12 }); word(c, 'strongly typed', w, 0, { y: h * 0.79, px: h * 0.2, colour: INK, weight: 500, space: 0.04 }) } },
      { at: board(1.0, 0.0268), turn: 0.3, lean: -0.12, w: 0.88, h: 0.46, dense: 420, lit: 1.2, draw: (c, w, h) => { word(c, 'LUNCH', w, 0, { y: h * 0.27, px: h * 0.36, colour: AMBER, weight: 800, space: 0.1 }); word(c, 'Ring once.', w, 0, { y: h * 0.58, px: h * 0.18, colour: CHALK, weight: 600 }); word(c, 'It is an interrupt.', w, 0, { y: h * 0.8, px: h * 0.15, colour: '#b9c7bb', weight: 500 }) } },
      { at: [K.x - 0.28 + 0.45, K.y - 0.078 + 0.68, K.z - 0.2 + 0.0115], w: 0.82, h: 0.29, dense: 420, draw: (c, w, h) => word(c, 'FULL STACK', w, h, { share: 0.56, colour: RED, weight: 800, space: 0.05 }) },
      { at: [R.x + 0.02, B.y + 0.0715, R.z - 0.02], turn: 0.35, lean: -PI / 2, w: 0.56, h: 0.4, dense: 420, draw: (c, w, h) => ['margherita', 'final', 'v2_final_really'].forEach((t, i) => word(c, t, w, 0, { y: h * (0.24 + i * 0.27), px: h * [0.24, 0.2, 0.15][i], colour: i ? INK : RED, weight: i ? 600 : 800 })) },
      // letters that go round something
      ...round('TECHNICAL DEBT', P.x, 1.22, P.z, P.r + 0.004, 0.125, 0.068, '#fff1d6'), ...salt.flatMap(([x, z], i) => round(['SALT', 'HASH'][i], x, 0.66, z, 0.353, 0.2, 0.135, i ? CHALK : INK, 0.1)), ...round('HOT RELOAD', O.x, 0.38, O.z, O.r + 0.024, 0.27, 0.165, '#8a3d22', 1.07)
    ]
  }
  rewrite(sign) { const { canvas: { c, map, cells } } = this.words.userData, q = cells.get(sign); if (!q) return; c.save(); c.clearRect(q.x - 1, q.y - 1, q.W + 2, q.H + 2); c.translate(q.x, q.y); sign.draw(c, q.W, q.H); c.restore(); map.needsUpdate = true }
  // ---- the bell
  soon(t, run) { this.later.push({ t, run }) }
  press(me) { me.robot.play('smack', { then: 'idle', again: true }); me.busy = 1.3; me.feel('excited', 5); this.soon(0.34, () => this.ring()) }
  /** Everybody who is on a break comes and eats; and the oven knows it, too. */
  ring() {
    const { s, q, group } = this; this.hit = 0; this.fast = 7; this.sound('ding'); s.input?.rumble?.(0.5, 160); s.office?.staff?.lunch?.(q.f, LUNCH); s.bits?.burst({ at: V.set(D.x, group.position.y + D.y + 0.75, D.z), kind: 'star', n: 26, fast: 3, up: 2.4, wide: 1, long: 1.2, colours: ['#ffd98a', '#fff4d8', '#ff9a4a'], size: 0.06 })
    for (const p of s.people.all) if (!p.you && p.floor === q.f && !p.trip) { p.robot?.feel?.('excited', 3); if (p.sits) p.robot?.play?.('cheer', { then: 'sit', again: true }) }
  }
  // ---- to a seat: the free one that is nearest to where one tapped
  seat(p) {
    const { s, q } = this, { game, house, office: { staff } } = s, { me } = game, place = house.byFloor[q.f][0], l = staff.spots(place).map((o, i) => ({ o, i, d: hypot(o.x - p[0], o.z - MID - p[2]) })).filter(({ o, i }) => o.what === 'lunch' && staff.free(place, i, null)).sort((a, b) => a.d - b.d)[0]; if (!l) return; const { at, turn } = staff.spot({ place, i: l.i }), to = at.clone(), sit = () => { if (me.mode === 'walk' && me.floor === q.f) me.sit(to, turn, 'sit') }
    if (me.mode === 'sit' && me.floor === q.f && hypot(me.pos.x - to.x, me.pos.z - to.z) < 0.2) return; if (me.mode === 'walk' && me.floor === q.f && hypot(me.pos.x - to.x, me.pos.z - to.z) < 1.3) { sit(); return } game.visit({ floor: q.f, x: to.x, z: to.z, turn }, sit)
  }
  // to the top, with one leap; there one sits and has a good view
  climb(me) {
    const { q, s: { house, game, noise } } = this, x = K.x - 0.12, z = K.z + 0.72, edge = [K.x - 0.5, K.z + 2.0]; game.visit({ floor: q.f, x: edge[0], z: edge[1], turn: atan2(x - edge[0], z - edge[1]) }, () => {
      if (me.floor !== q.f) return; const from = me.pos.clone(), face = atan2(x - from.x, z - from.z), y = q.f * house.rise; let t = 0; me.robot.hop(0.8); noise?.hop?.(me); me.play({ step: (dt, me) => { t = min(1, t + dt / 0.78); me.turn = face; me.pos.set(from.x + (x - from.x) * t, y, from.z + (z - from.z) * t); me.robot.play('airplane', { fade: 0.1 }); me.show(y + (K.y - 0.05) * t + S_(t * PI) * 1.05); if (t < 1) return
        me.sit(new T.Vector3(x, y + K.y - 0.03, z), -0.25, 'sit'); me.chair.t = 1; me.chair.from.set(from.x, y, from.z); me.robot.hop(-0.9); me.robot.play('cheer', { then: 'sit', again: true }); me.busy = 1.4; me.feel('joy', 5); this.sound('soft'); this.s.bits?.burst({ at: V.set(x, y + K.y, z), kind: 'paper', n: 22, fast: 1.6, up: 1.6, wide: 1, long: 1.3, colours: ['#c98a45', '#f0cf8d', '#ffe08a'], size: 0.03, fall: 6 }) } })
    })
  }
  taste(me) {
    me.robot.play('sip', { then: 'idle', again: true }); me.busy = 4.2; this.gaze.to([P.x + 0.1, 1.35, P.z + 0.5], { a: 0.85, b: 0.36, r: 5.2, lens: 32, long: 4.6 }); this.soon(1.7, () => { if (me.mode !== 'walk') return; me.feel('meh', 3); me.robot.play('complain', { then: 'idle', again: true }); this.sound('glug'); this.s.bits?.burst({ at: V.set(P.x, this.group.position.y + P.y + 0.1, P.z), kind: 'heart', n: 14, fast: 0.8, up: 1.5, wide: 0.8, long: 1.5, colours: ['#a9d04a', '#7f9f24', '#d6ea8a'], size: 0.05 }) })
  }
  ask(me) {
    const hit = random() < 0.4; this.cache = hit ? 'HIT' : 'MISS'; this.rewrite(this.state); this.sound(hit ? 'hit' : 'miss'); me.feel(hit ? 'joy' : 'meh', 4); me.robot.play(hit ? 'cheer' : 'complain', { then: 'idle', again: true }); me.busy = 3.4; this.gaze.to([F.x + 0.15, 1.2, F.z + 0.7], { a: 1.0, b: 0.3, r: 4.8, lens: 32, long: 3.8 }); if (hit) this.s.bits?.burst({ at: V.set(F.x, this.group.position.y + 1.6, F.z + 0.8), kind: 'star', n: 22, fast: 2, up: 2, wide: 1, long: 1.3, colours: ['#a9d3bf', '#fff', '#ffd42e'], size: 0.06 })
    this.later = this.later.filter(l => !l.shuts); this.later.push({ t: 5, shuts: true, run: () => { this.cache = null; this.rewrite(this.state) } })
  }
  sound(what) {
    const { noise: n, game, eye } = this.s; if (!n?.on || !n.now || game.mode !== 'me' || eye.floor !== this.q.f) return; const t = n.now
    if (what === 'ding') { const b = n.bus(0.16, 0, 0.5); for (const [hz, l, a] of [[1568, 2.6, 0.8], [3136, 1.6, 0.32], [4240, 0.9, 0.22], [2093, 2.0, 0.3]]) n.tone(b, 'sine', hz, t, l, a, { attack: 0.002 }); n.tone(b, 'triangle', 240, t, 0.06, 0.4, { slide: 0.5 }) }
    if (what === 'soft') { const b = n.bus(0.12, 0.3, 0.1); n.tone(b, 'sine', 140, t, 0.22, 1, { slide: 0.5 }); n.hiss(b, t, 0.16, 0.3, 500, 0.6, 'lowpass', 0.5) }
    if (what === 'glug') { const b = n.bus(0.12, -0.1, 0.15); for (let i = 0; i < 3; i++) n.tone(b, 'sine', 210 + i * 70, t + i * 0.13, 0.1, 0.9, { slide: 1.9 }) }
    if (what === 'hit') { const b = n.bus(0.06, -0.3, 0.3); [784, 988, 1319].forEach((hz, i) => n.tone(b, 'triangle', hz, t + i * 0.07, 0.22, 0.6, {})) }
    if (what === 'miss') { const b = n.bus(0.07, -0.3, 0.2); [330, 247].forEach((hz, i) => n.tone(b, 'triangle', hz, t + i * 0.16, 0.24, 0.7, { slide: 0.9 })) }
    if (what === 'bite') { const b = n.bus(0.06, 0, 0.05); n.hiss(b, t, 0.07, 0.5, 1500, 0.9, 'bandpass', 0.5); n.hiss(b, t + 0.12, 0.06, 0.4, 1100, 0.9, 'bandpass', 0.5) }
  }
  update(dt) {
    const { eye, game: { me } } = this.s, calm = document.documentElement.classList.contains('calm'), slow = calm ? 0 : 1; this.clock += dt; this.time.value = calm ? 1.3 : this.clock % 1000; this.fast = max(0, this.fast - dt); this.pace = (this.pace ?? 1) + ((this.fast > 0 ? 3.4 : 1) - (this.pace ?? 1)) * (1 - exp(-dt * 3)); this.run += dt * slow * L.speed * this.pace; this.run_.value = this.run % 1.2; this.fire.value = 1 + slow * (0.13 * S_(this.clock * 11) * S_(this.clock * 7.3) + 0.08 * S_(this.clock * 23))
    for (const l of this.later) l.t -= dt; const due = this.later.filter(l => l.t <= 0); if (due.length) { this.later = this.later.filter(l => l.t > 0); for (const l of due) l.run() }
    // the bell shakes, its knob is down for a moment
    this.hit += dt; const h = this.hit, down = h < 0.07 ? h / 0.07 : exp(-(h - 0.07) * 14), ring = calm ? 0 : exp(-h * 3.2); this.knob.position.set(D.x, D.y + 0.55 - 0.075 * (h < 2 ? down : 0), D.z); this.dome.rotation.set(0.022 * S_(h * 61) * ring, 0, 0.03 * S_(h * 53) * ring); this.dome.scale.set(1 + 0.02 * S_(h * 47) * ring, 1 - 0.035 * S_(h * 47) * ring, 1 + 0.02 * S_(h * 47) * ring)
    this.gaze.step(dt); this.bubbles(calm); if (eye.mode === 'house') return; this.eats(dt, me); this.serve()
  }
  // ---- whoever sits at the table takes what comes by, eats it, and takes the next
  eats(dt, me) {
    const { s, q, guests } = this, y0 = this.group.position.y, { staff } = s.office ?? {}, here = (x, z) => abs(abs(z - B.z) - E.off) < 0.3 && x > B.x0 && x < B.x1, seen = new Set(), look = (key, robot, x, z, mine) => { seen.add(key); let g = guests.get(key); if (!g || abs(g.x - x) > 0.3 || g.side !== (z > B.z ? 1 : -1)) guests.set(key, g = { key, x, side: z > B.z ? 1 : -1, wait: mine ? 0.5 : 0.8 + random() * 5, food: null, t: 0, left: 0 }); g.robot = robot; this.guest(g, dt, mine) }
    for (const p of s.people.all) if (!p.you && p.floor === q.f && !p.trip && p.sits && here(p.at.x, p.at.z)) look(p, p.robot, p.at.x, p.at.z, false)
    // (somebody comes to the seat on which you sit? Not while you sit there)
    const c = me.mode === 'sit' && me.floor === q.f && me.chair.at, mine = c && here(c.x, c.z) && c.y - y0 < 0.9; if (mine) look('me', me.robot, c.x, c.z, true); if (!!mine !== !!this.sat) { const place = s.house.byFloor[q.f][0], i = mine ? staff.spots(place).findIndex(o => o.what === 'lunch' && hypot(o.x - c.x, o.z - MID - c.z) < 0.2) : -1; if (this.sat?.key && staff.taken.get(this.sat.key) === me) staff.taken.delete(this.sat.key); this.sat = mine ? { key: i < 0 ? null : place.id * 64 + i } : null; if (i >= 0) staff.taken.set(this.sat.key, me) }
    if (mine) { const more = this.acts.find(a => a.id === 'more'); more.at[0] = c.x; more.at[2] = B.z } for (const key of guests.keys()) if (!seen.has(key)) guests.delete(key)
  }
  guest(g, dt, mine) {
    g.t += dt; if (!g.food) {
      if (g.t < g.wait) return; let best = null, far = mine ? 1.4 : 0.5; for (const [n, x] of this.riding()) { const d = abs(x + (mine ? 0 : 0.15) - g.x); if (d < far && (mine || kindOf(n) !== 'duck') /* (they leave the duck alone) */) { far = d; best = [n, x] } } if (!best) return
      this.gone.add(best[0]); Object.assign(g, { food: kindOf(best[0]), from: best[1], n: best[0], left: BITES, t: 0, next: 1.1 + random() * (mine ? 0 : 2) }); g.robot?.play?.('sip', { then: 'sit', again: true, speed: 1.3 }); if (mine) g.robot?.feel?.('joy', 4); return
    }
    if (g.t < g.next) return; g.next = g.t + (mine ? 1.5 : 2.2 + random() * 3); g.left--; g.robot?.play?.('sip', { then: 'sit', again: true, speed: 1.2 }); if (mine) this.sound('bite'); const y = this.group.position.y, z = B.z + g.side * 0.72
    if (g.food !== 'duck') this.s.bits?.burst({ at: V.set(g.x, y + B.y + 0.12, z), kind: 'paper', n: mine ? 9 : 4, fast: 0.7, up: 1.1, wide: 0.7, long: 0.8, colours: ['#e6c38c', '#c98a45', '#f1bd43'], size: 0.018, fall: 6 }); if (g.left <= 0) this.done(g, mine)
  }
  done(g, soon) { g.food = null; g.t = 0; g.wait = soon ? 0.35 : 3 + random() * 7 }
  // what is on the belt now: [its number, where]
  *riding() { const { run, gone } = this; for (let n = ceil((run - LONG) / GAP); n <= floor(run / GAP); n++) if (!gone.has(n)) yield [n, FROM + run - n * GAP] }
  serve() {
    const { food, guests, gone, run } = this, count = {}, put = (kind, x, y, z, turn, size = 1) => { const o = food[kind], i = count[kind] = (count[kind] ?? -1) + 1; if (i < MOST) o.setMatrixAt(i, MX.compose(AT.set(x, y, z), QT.setFromAxisAngle(UP, turn), SC.setScalar(size))) }; if (gone.size > 40) for (const n of gone) if (n < (run - LONG) / GAP - 1) gone.delete(n)
    for (const [n, x] of this.riding()) put(kindOf(n), x, TOP, B.z, n * 2.4)
    for (const g of guests.values()) if (g.food) { const k = min(1, g.t / 0.55), e = k * k * (3 - 2 * k), z1 = B.z + g.side * (B.d / 2 - 0.25); put(g.food, g.from + (g.x - g.from) * e, TOP + (B.y + 0.012 - TOP) * e + 0.3 * S_(k * PI), B.z + (z1 - B.z) * e, g.n * 2.4 + e, g.food === 'duck' ? 1 : 0.46 + 0.54 * g.left / BITES) }
    for (const kind of KINDS) { const o = food[kind]; o.count = min(MOST, (count[kind] ?? -1) + 1); o.instanceMatrix.needsUpdate = true }
  }
  bubbles(calm) { const { drops } = this, t = calm ? 0.4 : this.clock; for (let i = 0; i < 6; i++) { const u = t * 0.55 + i * 0.39, n = floor(u), k = u - n, a = n * 2.4 + i * 1.9, r = 0.3 * ((n * 0.37 + i * 0.29) % 1), size = 0.055 * S_(min(1, k * 1.25) * PI) * (0.6 + 0.4 * ((n * 0.61) % 1)); drops.setMatrixAt(i, MX.compose(AT.set(P.x + cos(a) * r, P.y - 0.095, P.z + S_(a) * r), QT.identity(), SC.setScalar(max(0.0001, size)))) } drops.instanceMatrix.needsUpdate = true }
}
const MX = new T.Matrix4(), V = new T.Vector3(), AT = new T.Vector3(), SC = new T.Vector3(), QT = new T.Quaternion(), UP = new T.Vector3(0, 1, 0)
// the board beside the bell stands turned and leans back: a point so high and so far before its face
const board = (y, out) => { const n = [S_(0.3) * cos(-0.12), -S_(-0.12), cos(0.3) * cos(-0.12)]; return [D.x + 1.22 + S_(0.3) * 0.02 + n[0] * out, y + n[1] * out, D.z + 0.35 + cos(0.3) * 0.02 + n[2] * out] }
// a word letter by letter on something round. to: where its middle looks
const round = (t, x, y, z, r, h, step, colour, to = 0) => [...t].map((ch, i) => { const a = to + (i - (t.length - 1) / 2) * step / r; return { at: [x + S_(a) * r, y, z + cos(a) * r], turn: a, w: step * 1.15, h, dense: 300, lit: 1.15, draw: (c, w, H) => word(c, ch, w, H, { share: 0.9, colour, weight: 800 }) } })
const quads = list => { const pos = [], uvs = [], seed = [], idx = []; for (const [x, y, z, w, h, turn, n = 0] of list) { const from = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x + cos(turn) * (a - 0.5) * w, y + b * h, z - S_(turn) * (a - 0.5) * w); uvs.push(a, b); seed.push(n) } idx.push(from, from + 1, from + 2, from, from + 2, from + 3) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setAttribute('seed', new T.Float32BufferAttribute(seed, 1)); g.setIndex(idx); return g }
// the belt: dark rubber with ribs that run, and near the oven the light of the fire on it
function belt(light, run, fire) {
  const g = new T.PlaneGeometry(L.x1 - L.x0, L.w - 0.01).rotateX(-PI / 2).translate((L.x0 + L.x1) / 2, TOP - 0.0005, B.z), m = over({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), x = positionWorld.x, rib = fract(x.sub(run).div(0.12)), c = mix(vec3(0.02, 0.019, 0.02), vec3(0.075, 0.07, 0.068), smoothstep(0.0, 0.12, rib).mul(smoothstep(0.3, 0.42, rib).oneMinus())), up = vec3(0, 1, 0)
  m.fragmentNode = laid(light, c.mul(light.air(positionWorld.add(vec3(0, 0.4, 0)), up)), float(1), vec3(1, 0.3, 0.06).mul(smoothstep(-5.5, -4.3, x).oneMinus()).mul(c.x.mul(9)).mul(fire)); return mesh(g, m, 1)
}
// fire at both sides of what comes out: tongues whose edge is eaten away by waves that run up
function flames(light, time) {
  const list = []; for (const [x, z, w, h] of [[1.5, -0.45, 0.24, 0.46], [1.22, -0.42, 0.34, 0.6], [0.85, -0.34, 0.42, 0.62], [1.46, 0.46, 0.22, 0.38], [1.16, 0.42, 0.34, 0.55], [0.8, 0.32, 0.42, 0.6], [0.5, 0, 0.7, 0.62]]) for (const turn of [PI / 2, 0.35]) list.push([O.x + x, O.base + 0.02, O.z + z, w, h, turn, x * 7 + z * 3])
  const m = over({ side: T.DoubleSide }), y = uv().y, x = uv().x.sub(0.5).mul(2), t = time.mul(1.7).add(attribute('seed', 'float').mul(5)), sway = sin(y.mul(5).sub(t.mul(3))).mul(0.16).add(sin(y.mul(11).sub(t.mul(5.3))).mul(0.07)).mul(y), d = x.add(sway).abs(), edge = y.oneMinus().max(0).pow(0.7).mul(0.85).mul(smoothstep(0, 0.12, y).mul(0.4).add(0.6)), eaten = sin(x.mul(7).add(t)).mul(sin(y.mul(13).sub(t.mul(4)))).mul(0.16).mul(y.add(0.25)), body = smoothstep(0, 0.42, edge.sub(d).add(eaten)), hot = mix(vec3(1, 0.16, 0.02), vec3(1, 0.72, 0.26), smoothstep(0.15, 0.85, body.mul(y.oneMinus().mul(0.7).add(0.45))))
  m.fragmentNode = laid(light, vec3(0), body.mul(0.3), hot.mul(body).mul(2.1)); return mesh(quads(list), m, 2)
}
// the soup: it turns slowly, and shines a little by itself. Nobody asks why
function soup(light, time) {
  const g = new T.CircleGeometry(P.r - 0.025, 40).rotateX(-PI / 2).translate(P.x, P.y - 0.094, P.z), m = over({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), p = uv().sub(0.5), r = p.length().mul(2), a = p.y.atan(p.x), v = sin(a.mul(2).add(r.mul(9)).sub(time.mul(0.8))).mul(0.5).add(0.5), w = sin(a.mul(5).sub(r.mul(6)).add(time.mul(0.5))).mul(0.5).add(0.5), c = mix(vec3(0.13, 0.24, 0.02), vec3(0.42, 0.56, 0.08), v.mul(0.6).add(w.mul(0.25)))
  m.fragmentNode = laid(light, c.mul(light.air(positionWorld.add(vec3(0, 0.35, 0.2)), vec3(0, 1, 0))), float(1), c.mul(0.16)); return mesh(g, m, 1)
}
function steam(light, time) {
  const m = over({ side: T.DoubleSide }), y = uv().y, x = uv().x.sub(0.5).mul(2), t = time.mul(0.55).add(attribute('seed', 'float')), bend = sin(y.mul(4.2).sub(t.mul(1.6))).mul(0.3).mul(y), body = smoothstep(0, 0.75, x.add(bend).abs()).oneMinus().mul(sin(y.mul(6).sub(t.mul(2.6)).add(x.mul(1.7))).mul(0.35).add(0.65)), a = body.mul(smoothstep(0, 0.2, y)).mul(smoothstep(0.35, 1, y).oneMinus()).mul(0.17)
  m.fragmentNode = laid(light, light.air(positionWorld, vec3(0, 1, 0)).mul(0.9), a); return mesh(quads([[P.x - 0.1, P.y - 0.05, P.z + 0.05, 0.62, 1.05, 0, 0], [P.x + 0.14, P.y - 0.05, P.z - 0.06, 0.55, 0.9, 0.25, 4]]), m, 2)
}
