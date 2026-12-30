// SPDX-License-Identifier: Apache-2.0
// The Cinema: the film on its screen and the light it throws, the beam, the reels, bulbs that run round a sign, popcorn, and the garbage collector that sweeps
// it up. (The room: tools/house/halls/cinema.js. Its measures: ../halls.js. What is on: film.js.)
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, float, fract, max, min, mix, positionWorld, select, sin, step, texture, uv, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../../engine/uniform.js'
import { MID } from '../../office/plan.js'
import { CINEMA } from '../halls.js'
import { H, Z0 } from '../measures.js'
import { Film } from './film.js'
import { laid, mesh, over, painted, shape, signs, tube, word } from './kit.js'
import { notice } from './notices.js'
const { cos, PI, floor, hypot, random, exp, abs, atan2 } = Math, M = Math, TAU = PI * 2, { screen: S, block: B, rows, ahead, xs, projector: R, cart, round: O, booth, door, sweet, posters, sign: G } = CINEMA, LENS = { x: R.x, y: R.y, z: R.z - 0.72 }
const GOLD = '#e2ab52', RED = '#a3202b', CREAM = '#f3ead8', INK = '#1a1310', HALF = [S.w / 2, S.h / 2], FAR = LENS.z - S.z - 0.03, KERNELS = 72, CORN = 9 // so many of them are always in the air over the cart
const paper = (c, W, H, a, b) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, W, H) }
// what else is on. Drawn, not printed: three evenings nobody forgets
const POSTERS = [
  (c, W, H) => { paper(c, W, H, '#3b0d12', '#c2312a'); c.fillStyle = '#f6d9a0'; c.beginPath(); c.arc(W * 0.62, H * 0.32, W * 0.27, 0, 7); c.fill(); c.fillStyle = '#17090b'; c.beginPath(); c.moveTo(0, H * 0.66); c.quadraticCurveTo(W * 0.5, H * 0.52, W, H * 0.68); c.lineTo(W, H); c.lineTo(0, H); c.fill(); c.fillRect(W * 0.3, H * 0.3, W * 0.2, H * 0.32); for (let i = 0; i < 7; i++) { c.fillStyle = i === 3 ? '#ff4b32' : '#5d2a22'; c.fillRect(W * 0.33, H * (0.325 + i * 0.038), W * (i === 3 ? 0.14 : 0.1), H * 0.012) } word(c, 'DEPLOY', W, 0, { y: H * 0.735, px: H * 0.098, colour: '#fff1d6', weight: 800 }); word(c, 'ON FRIDAY', W, 0, { y: H * 0.815, px: H * 0.072, colour: '#ff6a48', weight: 800 }); word(c, 'What could go wrong?', W, 0, { y: H * 0.905, px: H * 0.036, colour: '#e8bfa2', weight: 500 }); word(c, 'HORROR', W, 0, { y: H * 0.055, px: H * 0.026, colour: '#e8bfa2', weight: 700, space: 0.4 }) },
  (c, W, H) => { paper(c, W, H, '#f7c7b6', '#e58d8f'); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#8b2f4b'; c.lineWidth = W * 0.035; c.beginPath(); c.moveTo(W * 0.14, H * 0.4); c.lineTo(W * 0.46, H * 0.4); c.moveTo(W * 0.37, H * 0.35); c.lineTo(W * 0.46, H * 0.4); c.lineTo(W * 0.37, H * 0.45); c.moveTo(W * 0.5, H * 0.33); c.lineTo(W * 0.5, H * 0.47); c.stroke(); c.fillStyle = '#fff4e6'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(W * (0.6 + i * 0.09), H * 0.4, W * 0.026, 0, 7); c.fill() } c.fillStyle = '#c73f55'; c.save(); c.translate(W * 0.5, H * 0.2); c.scale(W / 420, W / 420); c.beginPath(); c.moveTo(0, 34); c.bezierCurveTo(-72, -14, -34, -62, 0, -26); c.bezierCurveTo(34, -62, 72, -14, 0, 34); c.fill(); c.restore(); word(c, 'TABS', W, 0, { y: H * 0.625, px: H * 0.105, colour: '#8b2f4b', weight: 800 }); word(c, '& SPACES', W, 0, { y: H * 0.72, px: H * 0.084, colour: '#fff4e6', weight: 800 }); word(c, 'They were never meant', W, 0, { y: H * 0.835, px: H * 0.036, colour: '#7a2f3f', weight: 500 }); word(c, 'to be in one file.', W, 0, { y: H * 0.885, px: H * 0.036, colour: '#7a2f3f', weight: 500 }); word(c, 'A LOVE STORY', W, 0, { y: H * 0.055, px: H * 0.026, colour: '#8b2f4b', weight: 700, space: 0.34 }) },
  (c, W, H) => { paper(c, W, H, '#f2ead9', '#e2d6bd'); word(c, '404', W, 0, { y: H * 0.43, px: H * 0.25, colour: INK, weight: 800 }); c.fillStyle = '#c0392b'; c.fillRect(W * 0.1, H * 0.565, W * 0.8, H * 0.008); word(c, 'The sequel', W, 0, { y: H * 0.655, px: H * 0.05, colour: INK, weight: 600 }); word(c, 'was not found.', W, 0, { y: H * 0.715, px: H * 0.05, colour: INK, weight: 600 }); word(c, 'SCIENCE FICTION', W, 0, { y: H * 0.055, px: H * 0.026, colour: '#8a7a62', weight: 700, space: 0.3 }) }
]
export class Hall {
  constructor(s, q, group) {
    const { light } = s; Object.assign(this, { s, q, t: 0, clock: 0, drawn: -1, show: 0, glow: [0.5, 0.45, 0.4], sat: null, kernels: [], pop: 0, version: '' }); const film = this.film = new Film(this.story()), skin = painted(light)
    // ---- the screen. Its picture has smaller and smaller copies of itself: the beam is made of the smallest
    const map = this.map = new T.CanvasTexture(film.canvas); Object.assign(map, { colorSpace: T.SRGBColorSpace, anisotropy: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); film.draw(5); const strong = this.strong = uniform(1), time = this.time = uniform(0), m = over(); m.fragmentNode = laid(light, vec3(0), float(1), texture(map, uv()).rgb.mul(strong).mul(1.5).add(0.012)); const plane = new T.PlaneGeometry(S.w, S.h); const canvas = this.screen = mesh(plane, m, 1); canvas.position.set(S.x, S.y, S.z - 0.008)
    group.add(canvas, this.beam = beam(light, map, strong, time), this.words = signs(light, this.signs(), { wide: 2048 }), this.bulbs = bulbs(light, time))
    // a dark ceiling, for whoever sits under it. (From above one looks right through it)
    const top = new T.MeshBasicNodeMaterial(); top.fragmentNode = light.finish(vec3(0.02, 0.011, 0.012)); const lid = mesh(new T.PlaneGeometry(27, 13), top); lid.rotation.x = PI / 2; lid.position.set(1.6, H - 0.03, -0.55); lid.castShadow = false; group.add(lid)
    // ---- the two reels: a wide wheel with holes, the film wound on it
    const reel = shape(k => { const steel = k.P('plain', '#c9ccd2', { rough: 0.3, metal: 0.9 }), dark = k.P('plain', '#2a2320', { rough: 0.5 }); for (const e of [-1, 1]) { k.at({ p: [e * 0.05, 0, 0], rz: PI / 2 }, () => { k.turned([[0.4, -0.008], [0.4, 0.008], [0.35, 0.008], [0.35, -0.008], [0.4, -0.008]], steel, { sides: 34, per: 1 }); k.turned([[0.1, -0.012], [0.1, 0.012], [0, 0.014]], steel, { sides: 16, per: 1 }); k.turned([[0, -0.014], [0.1, -0.012]], steel, { sides: 16, per: 1 }) }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.at({ p: [e * 0.05, cos(a) * 0.22, M.sin(a) * 0.22], rx: a }, () => k.board(0.014, 0.28, 0.07, steel, { soft: 0.004 })) } } k.at({ rz: PI / 2 }, () => { k.turned([[0.3, -0.042], [0.3, 0.042]], dark, { sides: 30, per: 1 }) }) }, { seed: 4 })
    this.reels = [[R.x, R.y + 0.92, R.z - 0.38, 1], [R.x, R.y - 0.36, R.z + 0.86, 0.8]].map(([x, y, z, k]) => { const o = mesh(reel, skin); o.position.set(x, y, z); o.scale.setScalar(k); o.castShadow = true; o.layers.enable(2); group.add(o); return o })
    // ---- popcorn: some always jumps in the cart, the rest is thrown
    const kernel = shape(k => { const c = k.P('plain', '#f7e6b2', { rough: 0.85 }), d = k.P('plain', '#eec468', { rough: 0.8 }); k.ball([0.026, 0.021, 0.024], c, { sides: 7, rows: 5 }); k.at({ p: [0.017, 0.011, 0.004] }, () => k.ball(0.017, c, { sides: 6, rows: 4 })); k.at({ p: [-0.014, 0.012, 0.012] }, () => k.ball(0.016, d, { sides: 6, rows: 4 })) }, { seed: 6 }), corn = this.corn = new T.InstancedMesh(kernel, skin, KERNELS); corn.frustumCulled = false; corn.layers.enable(2); this.kernels = Array.from({ length: KERNELS }, (_, i) => ({ on: false, i, x: 0, y: 0, z: 0, v: [0, 0, 0], a: i * 1.7 })); for (let i = 0; i < KERNELS; i++) corn.setMatrixAt(i, NONE); group.add(corn)
    // ---- the garbage collector: it runs when it wants
    const gc = this.gc = mesh(shape(k => { const white = k.P('plain', '#eceef0', { rough: 0.3, coat: 0.6 }), dark = k.P('plain', '#23262b', { rough: 0.35, coat: 0.5 }); k.turned([[0.19, 0.012], [0.2, 0.03], [0.2, 0.062], [0.185, 0.078], [0.1, 0.084], [0, 0.085]], white, { sides: 30, per: 1 }); k.turned([[0.075, 0.086], [0.07, 0.1], [0, 0.102]], dark, { sides: 18, per: 1 }); k.at({ p: [0, 0.045, 0.19] }, () => k.board(0.2, 0.035, 0.03, dark, { soft: 0.01 })); for (const e of [-1, 1]) k.at({ p: [e * 0.045, 0.047, 0.207] }, () => k.ball(0.011, k.P('glow', '#5ff0c8', { rough: 0.6 }), { sides: 8, rows: 6 })) }, { seed: 8 }), skin); gc.castShadow = true; gc.layers.enable(2); this.way = { x: -3.7, z: 6.8, turn: 0, to: null, rest: 2 }; group.add(gc)
    const V = (x, y, z) => new T.Vector3(x, y, z)
    this.acts = [
      { id: 'seat', say: 'Sit down and watch', at: [xs[3], 0.9, rows[2]], far: 0, wide: 0.75, also: rows.flatMap((z, r) => xs.map(x => [x, 0.75 + r * B.rise, z])), run: (me, p) => this.seat(p) },
      { id: 'play', say: 'Play the film', at: [R.x, R.y - 0.6, R.z + 0.4], far: 1.7, up: -0.6, wide: 0.7, also: [[R.x, R.y + 0.2, R.z]], to: { x: R.x + 1.0, z: R.z + 1.15, turn: PI + 0.65 }, run: me => { me.robot.play('cheer', { then: 'idle', again: true }); me.busy = 1.4; this.begin() } },
      { id: 'corn', say: 'Get popcorn', at: [cart.x, 1.2, cart.z], far: 1.75, wide: 1.0, to: { x: cart.x - 0.5, z: cart.z + 1.15, turn: 2.9 }, run: me => { this.pop = 1.6; me.robot.play('sip', { then: 'idle', again: true, speed: 0.85 }); me.busy = 3; me.feel('joy', 4) } },
      { id: 'cookies', say: 'Accept all cookies', at: [sweet.x + 0.2, 1.25, sweet.z - 0.5], far: 1.9, wide: 1.1, also: [[sweet.x + 0.2, 1.1, sweet.z + 0.9]], to: { x: sweet.x + 1.3, z: sweet.z - 0.6, turn: -PI / 2 }, run: me => { const at = V(sweet.x + 0.75, this.group.position.y + 1.05, sweet.z - 0.6); me.robot.play('sip', { then: 'idle', again: true, speed: 1.2 }); me.busy = 2.6; me.feel('joy', 5); s.bits?.burst({ at, kind: 'paper', n: 34, fast: 1.2, up: 1.8, wide: 0.7, long: 1.6, colours: ['#c98f4e', '#6b4027', '#e6c38c'], size: 0.022, fall: 6 }); s.noise?.hop?.(me) } },
      { id: 'throw', say: 'Throw popcorn', at: [S.x, S.y, S.z], sits: true, wide: 3.2, run: me => this.toss(me) }
    ]
  }
  // ---- what is on: the newest build of this office, and who worked on it
  story() {
    const { s: { plan, link }, q } = this, f = link?.feed?.flight ?? {}, last = f.built?.at(-1), n = last?.n ?? q.n ?? 1, hall = plan.floors.find(o => o.kind === 'hall' && o.n === n) ?? q, people = link?.feed?.people ?? [], name = id => people.find(p => p.id === id)?.name, was = (f.flown ?? []).find(o => o.number === n), crew = (was?.crew ?? []).map(name).filter(Boolean)
    return { n, name: hall.name, hall: hall.hall, crew: crew.length ? crew : people.map(p => p.name).slice(0, 12), floors: [...plan.floors.filter(o => o !== hall).map(o => ({ hall: o.hall, name: o.name })), { hall: hall.hall, name: hall.name }] }
  }
  signs() {
    const { film: f } = this, edge = Z0 + 0.2515; return [
      this.on = { at: [G.x, G.y, edge], w: G.w, h: G.h, dense: 210, glow: 0, draw: (c, W, H) => { word(c, 'NOW SHOWING', W, 0, { y: H * 0.27, px: H * 0.25, colour: RED, weight: 700, space: 0.22 }); word(c, `BUILD ${f.n}: ${f.name.toUpperCase()}`, W, 0, { y: H * 0.68, px: H * (f.name.length > 14 ? 0.36 : 0.43), colour: INK, weight: 800, space: 0.03 }) } },
      notice('cinema'),
      ...posters.map((x, i) => ({ at: [x, 2.3, Z0 + 0.1155], w: 1.3, h: 1.96, dense: 300, draw: POSTERS[i] })),
      { at: [door.x, 2.95, Z0 + 0.1465], w: 1.1, h: 0.36, dense: 260, glow: 2.2, draw: (c, W, H) => tube(c, 'EXIT 0', W, H, '#3df08c', { size: H * 0.72, space: 0.06, weight: 600 }) },
      ...[0.2, 1.05].map(a => ({ at: [booth.x + cos(a) * booth.r * 1.105, 2.31, booth.z + M.sin(a) * booth.r * 1.105], turn: PI / 2 - a, w: 0.78, h: 0.24, dense: 320, draw: (c, W, H) => word(c, 'TICKETS', W, H, { share: 0.82, colour: '#fff1d6', weight: 800, space: 0.1 }) })),
      { at: [booth.x + cos(0.78) * booth.r * 1.02, 0.7, booth.z + M.sin(0.78) * booth.r * 1.02], turn: PI / 2 - 0.78, w: 0.66, h: 0.4, dense: 420, lit: 1.8, draw: (c, W, H) => { c.fillStyle = CREAM; c.beginPath(); c.roundRect(2, 2, W - 4, H - 4, 14); c.fill(); word(c, 'No refunds.', W, 0, { y: H * 0.35, px: H * 0.24, colour: RED, weight: 700 }); word(c, 'Only rollbacks.', W, 0, { y: H * 0.67, px: H * 0.2, colour: INK, weight: 600 }) } },
      { at: [cart.x - 0.26, 0.82, cart.z + 0.4312], w: 0.72, h: 0.28, dense: 420, draw: (c, W, H) => { word(c, 'pop()corn', W, 0, { y: H * 0.38, px: H * 0.52, colour: RED, weight: 800 }); word(c, 'last in, first eaten', W, 0, { y: H * 0.8, px: H * 0.21, colour: INK, weight: 500 }) } },
      { at: [sweet.x + 0.36 + 0.0155, 0.54, sweet.z], turn: PI / 2, w: 2.3, h: 0.56, dense: 260, lit: 2, draw: (c, W, H) => { c.fillStyle = CREAM; c.beginPath(); c.roundRect(2, 2, W - 4, H - 4, 16); c.fill(); word(c, 'COOKIES', W * 0.52, 0, { x: W * 0.27, y: H * 0.52, px: H * 0.4, colour: RED, weight: 800, space: 0.05 }); c.fillStyle = RED; c.beginPath(); c.roundRect(W * 0.56, H * 0.14, W * 0.4, H * 0.36, 12); c.fill(); word(c, 'Accept all', W * 0.4, 0, { x: W * 0.76, y: H * 0.325, px: H * 0.22, colour: '#fff', weight: 700 }); word(c, 'Reject all (sold out)', W * 0.4, 0, { x: W * 0.76, y: H * 0.72, px: H * 0.17, colour: '#6b5a4a', weight: 500 }) } },
      // whoever counts rows begins at 0
      ...rows.map((z, i) => ({ at: [B.x0 + 0.58, i * B.rise + 0.018, z - (i ? ahead - 0.24 : 0.55)], lean: -PI / 2, w: 0.86, h: 0.2, dense: 260, draw: (c, W, H) => word(c, `ROW ${i}`, W, H, { share: 0.9, colour: GOLD, weight: 700, space: 0.12 }) }))
    ]
  }
  // ---- what one does here
  /** The film from its beginning, and the light goes down. */
  begin() { this.t = 0; this.drawn = -1; this.show = this.film.long; this.sound('count') }
  // to a seat: the one tapped on, or the free one that is nearest to it
  seat(p) {
    const { s, q } = this, { game, house, office: { staff } } = s, { me } = game, place = house.byFloor[q.f][0], l = staff.spots(place).map((o, i) => ({ o, i, d: hypot(o.x - p[0], o.z - MID - p[2]) })).filter(({ o, i }) => o.what === 'film' && staff.free(place, i, null)).sort((a, b) => a.d - b.d)[0]; if (!l) return; const { at, turn } = staff.spot({ place, i: l.i }), sit = () => { if (me.mode === 'walk' && me.floor === q.f) me.sit(at.clone(), turn, 'sit') }
    if (me.mode === 'sit' && me.floor === q.f && hypot(me.pos.x - at.x, me.pos.z - at.z) < 0.2) return; if (me.mode === 'walk' && me.floor === q.f && hypot(me.pos.x - at.x, me.pos.z - at.z) < 1.2) { sit(); return } game.visit({ floor: q.f, x: at.x, z: at.z, turn }, sit)
  }
  toss(me) { const y = me.robot.at.y - this.group.position.y + 1.15; me.robot.play('cheer', { then: 'sit', again: true, speed: 1.5 }); me.busy = 0.9; this.fly(me.pos.x, y, me.pos.z - 0.25, 14, 5.4, 4.8, 1.7); me.feel('joy', 2); this.sound('toss') }
  /** n pieces from x, y, z: forward (to the screen) and up so many metres in a second. */
  fly(x, y, z, n, ahead, up, wide) { for (const k of this.kernels.slice(CORN).sort((a, b) => (a.on - b.on) || a.old - b.old).slice(0, n)) Object.assign(k, { on: true, old: this.clock, rest: false, x, y, z, v: [(random() - 0.5) * wide, up * (0.7 + random() * 0.5), -ahead * (0.5 + random() * 0.7)] }) }
  sound(what) {
    const { noise: n, game, eye } = this.s; if (!n?.on || !n.now) return; const loud = game.mode === 'me' && eye.floor === this.q.f ? 1 : 0; if (!loud) return; const t = n.now
    if (what === 'count') for (let i = 0; i < 4; i++) { const b = n.bus(0.07, 0, 0.25); n.tone(b, 'sine', i < 3 ? 660 : 1320, t + i * 1.1 + 0.02, i < 3 ? 0.09 : 0.3, 0.8, {}) }
    if (what === 'land') { const b = n.bus(0.16, 0, 0.3); n.tone(b, 'sine', 90, t, 0.4, 1, { slide: 0.5 }); n.hiss(b, t, 0.35, 0.4, 500, 0.6, 'lowpass', 0.5) }
    if (what === 'toss') { const b = n.bus(0.06, 0.1, 0.2); for (let i = 0; i < 6; i++) n.tone(b, 'sine', 900 + 900 * random(), t + 0.35 + i * 0.05 * (1 + random()), 0.03, 0.6, { slide: 0.7 }) }
    if (what === 'pop') { const b = n.bus(0.045, -0.4, 0.2); n.tone(b, 'triangle', 700 + 800 * random(), t, 0.03, 0.8, { slide: 0.6 }) }
    if (what === 'end') { const b = n.bus(0.07, 0, 0.6); [262, 330, 392, 523].forEach((hz, i) => n.tone(b, 'triangle', hz, t + i * 0.09, 1.6, 0.5, { attack: 0.02 })) }
  }
  // whoever sits in the rows; in a scene they have something to say
  crowd() { const { s, q } = this; return s.people.all.filter(p => !p.you && p.floor === q.f && !p.trip && p.spot?.what === 'film') }
  scene(q) {
    if (this.now === q.id) return; const was = this.now; this.now = q.id; this.landed = false; if (!was) return; if (q.id === 'count') this.sound('count'); if (q.id === 'end') this.sound('end')
    const l = this.crowd(); if (q.id === 'load') for (const p of l) if (random() < 0.6) p.robot?.feel?.('meh', 5); if (q.id === 'end') for (const p of l) { p.robot?.feel?.('joy', 4); if (random() < 0.6) p.robot?.play?.('cheer', { then: 'sit', again: true }) } if (q.id === 'credits') { this.show = Math.min(this.show, 18) }
  }
  update(dt) {
    const { s, film } = this, { house, game, eye, light } = s, { me } = game, calm = document.documentElement.classList.contains('calm'), here = eye.floor === this.q.f && eye.mode !== 'house'; this.clock += dt; this.t += dt; this.time.value = this.clock % 1000
    // ---- somebody new, a new build: the film is about that one now
    if ((this.look = (this.look ?? 0) - dt) < 0) { this.look = 3; const o = this.story(), v = `${o.n} ${o.name} ${o.crew.join()} ${o.floors.length}`; if (v !== this.version) { const first = !this.version; this.version = v; if (!first) { film.tell(o); this.rewrite() } else film.tell(o) } }
    // ---- 24 pictures a second; from far away 8 are enough, with less motion 2
    const fps = calm ? 2 : here ? 24 : 8, n = floor(this.t * fps); if (n !== this.drawn) { this.drawn = n; const q = film.draw(this.t, calm); this.map.needsUpdate = true; this.scene(q); const [, at] = film.at(this.t); if (q.id === 'build' && at > 7.3 && !this.landed) { this.landed = true; this.sound('land'); for (const p of this.crowd()) if (random() < 0.7) { p.robot?.play?.('cheer', { then: 'sit', again: true }); p.robot?.feel?.('joy', 3) } } }
    // ---- one sits down: the light goes down, and the eye goes to the last row
    const seated = me.mode === 'sit' && me.floor === this.q.f && rows.some(z => abs(z - 0.2 - me.chair.at.z) < 0.25) && me.chair.at.x > B.x0 && me.chair.at.x < B.x1; if (seated && !this.sat) { this.sat = { was: eye.inTo }; this.begin(); const x = S.x - 0.3 + (me.chair.at.x - S.x) * 0.12; eye.go('shot', { long: 2.2, shot: { floor: this.q.f, to: new T.Vector3(x, this.q.f * house.rise + 2.2, S.z), a: 0.19, b: 0.06, r: 11.6, lens: 33, wide: 1.62, cinema: true } }) }
    if (!seated && this.sat) { if (eye.mode === 'shot' && eye.shot?.cinema) eye.go('floor', { floor: this.q.f, near: this.sat.was, long: 1.4 }); this.sat = null; this.show = 0 } this.show = M.max(0, this.show - dt); const dark = this.sat || this.show > 0 ? 1 : 0, k = 1 - exp(-dt * 1.3); house.hush.value += ((dark ? 0.16 : 0.9) - house.hush.value) * k
    // ---- the light of the film on the seats and the people: softly after it, never a flash
    const [q] = film.at(this.t), day = M.min(1, light.sun.value.x / 5.1), power = (dark ? 0.62 : 0.8) * (1.25 - 0.35 * day), beat = calm ? 1 : 1 + 0.035 * M.sin(this.clock * 21) * M.sin(this.clock * 13.7); this.glow.forEach((v, i) => { this.glow[i] = v + (q.light[i] * power - v) * (1 - exp(-dt * 3.2)) }); house.film.value.set(...this.glow).multiplyScalar(beat); this.strong.value += ((dark ? 1.12 : 0.92) * (0.72 + 0.28 * day + (1 - day) * 0.22) - this.strong.value) * k
    if (!calm) for (const [i, o] of this.reels.entries()) o.rotation.x = -this.clock * (i ? 2.5 : 2)
    if (eye.mode !== 'house') { this.fall(dt, calm); this.sweep(dt, calm) }
  }
  // popcorn in the air
  fall(dt, calm) {
    const { kernels, corn } = this; this.pop = M.max(0, this.pop - dt); for (const k of kernels) {
      if (k.i < CORN) { const long = 0.75 + (k.i * 0.37 % 1) * 0.5, busy = this.pop > 0 ? 1 : 0.4, t = (this.clock * (calm ? 0.3 : 1) + k.i * 0.61) % (long / busy); k.on = t < long; if (k.on) { const u = t / long; if (u < 0.05 && !k.heard && this.pop > 0) { k.heard = true; this.sound('pop') } if (u > 0.5) k.heard = false; k.x = cart.x - 0.18 + M.sin(k.i * 2.4) * 0.34 * u; k.z = cart.z + cos(k.i * 1.9) * 0.24 * u; k.y = 1.74 + 0.1 * M.sin(u * PI) * 1.2 - 0.42 * u * u; k.a += dt * 6 } }
      else if (k.on && !k.rest) { k.v[1] -= 9.8 * dt; const drag = exp(-dt * 0.9); k.v[0] *= drag; k.v[2] *= drag; k.x += k.v[0] * dt; k.y += k.v[1] * dt; k.z += k.v[2] * dt; k.a += dt * 9; const y = ground(k.x, k.z) + 0.02; if (k.z < S.z + 0.08) { k.z = S.z + 0.08; k.v[2] *= -0.25 } if (k.y < y) { k.y = y; if (k.v[1] < -1.2) { k.v[1] *= -0.3; k.v[0] *= 0.6; k.v[2] *= 0.6 } else k.rest = true } }
      const z = k.i >= CORN && k.gone ? M.max(0, 1 - (this.clock - k.gone) * 5) : 1; if (!z) { k.on = false; k.gone = 0 } if (k.on) { E.set(k.a, k.a * 0.7, 0); MX.compose(P.set(k.x, k.y, k.z), QT.setFromEuler(E), SC.setScalar(z * (k.i < CORN ? 1.3 : 1.9))); corn.setMatrixAt(k.i, MX); k.shown = true } else if (k.shown !== false) { corn.setMatrixAt(k.i, NONE); k.shown = false }
    } corn.instanceMatrix.needsUpdate = true
  }
  // it goes from one thing on the floor to the next, and has a rest in between. (It does not climb steps: what lies there lies there until the next release)
  sweep(dt, calm) {
    const { way: w, gc, kernels } = this; if (w.rest > 0) { w.rest -= dt; } else {
      if (!w.to) { const lost = kernels.find(k => k.i >= CORN && k.on && k.rest && !k.gone && ground(k.x, k.z) < 0.01 && k.z > -5.2 && (k.x < B.x0 - 0.5 || k.x > B.x1 + 0.5 || k.z > 4.3)); w.to = lost ? { x: lost.x, z: lost.z, k: lost } : { x: [-3.7, -3.7, -8, 7, 10, -1.6][floor(random() * 6)], z: [6.4, 8.8, 7.8][floor(random() * 3)] } }
      let dx = w.to.x - w.x, dz = w.to.z - w.z; const round = hypot(w.x - O.x, w.z - O.z), d = hypot(dx, dz), post = hypot(w.x - R.x, w.z - R.z); if (round < O.r + 0.55 && d > 0.4) { dx += (w.x - O.x) * 3; dz += (w.z - O.z) * 3 } if (post < 0.95 && d > 0.4) { dx += (w.x - R.x) * 3; dz += (w.z - R.z) * 3 } if (d < 0.1) { if (w.to.k) w.to.k.gone = this.clock; w.to = null; w.rest = random() < 0.4 ? 1 + random() * 5 : 0.2 }
      else { const to = atan2(dx, dz), a = to - w.turn, turn = a - floor(a / TAU + 0.5) * TAU; w.turn += M.max(-dt * 3, M.min(dt * 3, turn)); if (abs(turn) < 0.6) { const v = (calm ? 0.2 : 0.42) * dt; w.x += M.sin(w.turn) * v; w.z += cos(w.turn) * v } }
    } gc.position.set(w.x, 0.016, w.z); gc.rotation.y = w.turn
  }
  // the box of light over the posters gets other letters
  rewrite() { const { canvas: { c, map, cells } } = this.words.userData, q = cells.get(this.on); if (!q) return; c.save(); c.clearRect(q.x - 1, q.y - 1, q.W + 2, q.H + 2); c.translate(q.x, q.y); this.on.draw(c, q.W, q.H); c.restore(); map.needsUpdate = true }
}
const NONE = new T.Matrix4().makeScale(0, 0, 0), MX = new T.Matrix4(), P = new T.Vector3(), SC = new T.Vector3(), QT = new T.Quaternion(), E = new T.Euler(), ground = (x, z) => { if (x < B.x0 || x > B.x1 || z > CINEMA.end) return z < CINEMA.stage.z1 && x > CINEMA.stage.x0 && x < CINEMA.stage.x1 ? CINEMA.stage.y : 0; if (z < CINEMA.stage.z1) return CINEMA.stage.y; let i = 0; while (i < 3 && z > rows[i + 1] - ahead) i++; return i * B.rise }
// The beam: how long the way of a look through it is, worked out, and on that way the colours of the film as they fly to the screen
function beam(light, map, strong, time) {
  const g = new T.BufferGeometry(), A = [LENS.x, LENS.y, LENS.z], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [S.x + a * HALF[0], S.y + b * HALF[1], S.z + 0.03]); g.setAttribute('position', new T.Float32BufferAttribute([...A, ...c.flat()], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1])
  const m = over({ side: T.FrontSide }), base = uniform(0), kx = HALF[0] / FAR, ky = HALF[1] / FAR, cx = (S.x - LENS.x) / FAR, cy = (S.y - LENS.y) / FAR
  m.fragmentNode = Fn(() => {
    const apex = vec3(LENS.x, base.add(LENS.y), LENS.z), O = cameraPosition.sub(apex), way = positionWorld.sub(cameraPosition), long = way.length(), D = way.div(long).toVar(), d0 = O.z.negate(), d1 = D.z.negate() // (how far from the lens: d0 + t d1)
    const leave = (a, b) => select(b.greaterThan(1e-4), a.negate().div(b.max(1e-4)), float(1e3)), t1 = min(min(min(leave(O.x.sub(d0.mul(cx + kx)), D.x.sub(d1.mul(cx + kx))), leave(O.x.negate().add(d0.mul(cx - kx)), D.x.negate().add(d1.mul(cx - kx)))), min(leave(O.y.sub(d0.mul(cy + ky)), D.y.sub(d1.mul(cy + ky))), leave(O.y.negate().add(d0.mul(cy - ky)), D.y.negate().add(d1.mul(cy - ky))))), leave(d0.sub(FAR), d1)).toVar(), chord = max(t1.sub(long), 0).min(30).toVar(), sum = vec3(0).toVar()
    for (let i = 0; i < 5; i++) { const t = long.add(chord.mul((i + 0.5) / 5)), p = O.add(D.mul(t)), d = max(p.z.negate(), 0.05), at = vec2(p.x.div(d).sub(cx).div(kx).mul(0.5).add(0.5), p.y.div(d).sub(cy).div(ky).mul(0.5).add(0.5)), smoke = sin(p.x.mul(1.7).add(sin(p.y.mul(2.3).add(time.mul(0.31)))).add(time.mul(0.23))).mul(sin(p.y.mul(2.9).sub(p.z.mul(0.8)).add(time.mul(0.19)))).mul(0.45).add(0.8); sum.addAssign(texture(map, at.clamp(0.04, 0.96)).level(float(6.4)).rgb.mul(smoke).div(d.mul(0.34).add(0.55))) }
    return laid(light, vec3(0), float(0), sum.div(5).mul(chord.min(4)).mul(strong).mul(0.15))
  })(); const o = mesh(g, m, 3); o.frustumCulled = false; o.onBeforeRender = () => { base.value = o.matrixWorld.elements[13] }; o.userData.base = base; return o
}
// bulbs round the sign over the posters: two of three are on, and it runs
function bulbs(light, time) {
  const pos = [], idx = [], nrm = [], at = [], put = (x, y, n) => { const from = pos.length / 3, r = 0.042, k = 8; pos.push(x, y, Z0 + 0.235 + r * 1.5); at.push(n); nrm.push(0, 0, 1); for (const [q, z] of [[0.75, 1.05], [1, 0.2]]) for (let i = 0; i < k; i++) { const a = i / k * TAU; pos.push(x + cos(a) * r * q, y + M.sin(a) * r * q, Z0 + 0.235 + r * z); nrm.push(cos(a), M.sin(a), 0.4); at.push(n) } for (let i = 0; i < k; i++) { const a = from + 1 + i, b = from + 1 + (i + 1) % k; idx.push(from, a, b, a, a + k, b, b, a + k, b + k) } }
  const w = G.w / 2 + 0.09, h = G.h / 2 + 0.09, nx = 24, ny = 4; let n = 0; for (let i = 0; i < nx; i++) put(G.x - w + 2 * w * i / nx, G.y + h, n++); for (let i = 0; i < ny; i++) put(G.x + w, G.y + h - 2 * h * i / ny, n++); for (let i = 0; i < nx; i++) put(G.x + w - 2 * w * i / nx, G.y - h, n++); for (let i = 0; i < ny; i++) put(G.x - w, G.y - h + 2 * h * i / ny, n++)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('nth', new T.Float32BufferAttribute(at, 1)); g.setIndex(idx); const m = new T.MeshBasicNodeMaterial(), on = step(0.34, fract(attribute('nth', 'float').div(3).sub(time.mul(0.55)))); m.fragmentNode = light.finish(mix(vec3(0.32, 0.19, 0.08), vec3(5.6, 3.7, 1.7), on).mul(light.lamps)); const o = mesh(g, m); o.name = 'bulbs'; return o
}
