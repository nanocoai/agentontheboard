// SPDX-License-Identifier: Apache-2.0
// The Arcade: the games on its screens, the words in light, the collector that drops most of its ducks, the arrows one dances on, and the machine with nine holes: ten
// seconds, as many bugs as one can hit. (The room: tools/house/halls/arcade.js. Its measures: ../halls.js. The small games: games.js, the big one: whack.js)
import * as T from 'three/webgpu'
import { attribute, float, fract, mix, step, texture, uv, vec3 } from 'three/tsl'
import { uniform } from '../../engine/uniform.js'
import { ARCADE, HALLS } from '../halls.js'
import { Loose, feetOn } from '../loose.js'
import { X0, Z0 } from '../measures.js'
import { BUG, CELLS, CYAN, Games, GOLD, LILA, LIME, PINK, SHEET, pixels } from './games.js'
import { Gaze, duckly, laid, mesh, over, painted, shape, signs, tube, word } from './kit.js'
import { notice } from './notices.js'
import { Whack } from './whack.js'
const { PI, abs, cos, exp, floor, hypot, max, min, random, sin } = Math, TAU = PI * 2, { row: R, games: NAMES, whack: W, collector: C, dance: D, pins: P, hockey: A, change: G, scores: S, neon: N, stick: J, pit: B } = ARCADE, INK = '#17131f'
const MARQUEE = ['#1f7a4d', '#a8241d', '#4a2a9c', '#c23a1a', '#1c5fa8', '#a0245f', INK, '#1a49c4'], PINS = ['BOUNCE RATE', 'EVENT LOOP', 'CALLBACK'], ARROW = [PINK, CYAN, GOLD, LIME], SCREEN = { x: 0.68, y: 1.342, z: -0.028, h: 0.5 }
const glass = (y, z, lean, turn = 0) => new T.Matrix4().makeRotationFromEuler(new T.Euler(lean, turn, 0, 'YXZ')).setPosition(0, y, z), move = (x, y, z, m) => new T.Matrix4().makeTranslation(x, y, z).multiply(m)
export class Hall {
  constructor(s, q, group) {
    const { light } = s, skin = this.skin = painted(light), time = this.time = uniform(0); Object.assign(this, { s, q, group, clock: 0, drawn: -1, match: 0, gaze: new Gaze(this), puck: { x: 0, z: 0, t: 0 } })
    // ---- all screens: one picture, cut into pieces
    const games = this.games = new Games(), map = this.map = new T.CanvasTexture(games.canvas); Object.assign(map, { colorSpace: T.SRGBColorSpace, anisotropy: 4 }); this.whack = new Whack(this); games.draw(3, { whack: this.whack.told }); const strong = this.strong = uniform(1), m = over({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.fragmentNode = laid(light, vec3(0), float(1), texture(map, uv()).rgb.mul(strong).mul(1.45).add(0.012))
    const list = [...R.xs.map((x, i) => [move(x, 0, R.z, glass(SCREEN.y, SCREEN.z, -0.225)), SCREEN.x, SCREEN.h, `game${i}`]), [glass(1.95, W.z - W.d / 2 + 0.248, 0).premultiply(move(W.x, 0, 0, new T.Matrix4())), W.w - 0.26, 1.165, 'whack'], [move(C.x, C.h - 0.2, C.z + C.d / 2 + 0.034, new T.Matrix4()), C.w - 0.08, 0.368, 'collector'], [move(D.x, 1.95, D.z - D.d / 2 - 0.42 + 0.374, new T.Matrix4()), 1.84, 1.18, 'dance'], [move(G.x, 1.42, G.z + 0.3255, new T.Matrix4()), 0.74, 0.6, 'change'],
      ...P.zs.map(z => [new T.Matrix4().makeRotationY(PI / 2).setPosition(P.x, 0, z).multiply(new T.Matrix4().makeRotationX(0.085).setPosition(0, 0.8, 0)).multiply(new T.Matrix4().makeRotationX(-PI / 2).setPosition(0, 0.1885, 0.02)), 0.67, 1.48, 'pin'])]
    group.add(this.screens = mesh(sheet(list), m, 1), this.words = signs(light, this.signs(), { wide: 2048 }), this.arrows = arrows(light, time))
    // ---- the garbage collector: a carriage on its rail, a cable, three fingers; and the ducks that somebody got
    const steel = k => k.P('plain', '#d5d8df', { rough: 0.24, metal: 1 }), top = C.h - 0.46; this.cart = mesh(shape(k => { k.board(0.24, 0.1, 0.2, k.P('plain', '#2a2650', { rough: 0.4, coat: 0.5 }), { soft: 0.02 }) }, { seed: 2 }), skin); this.cable = mesh(shape(k => k.tube([[0, 0, 0], [0, 1, 0]], 0.008, steel(k), { sides: 6 }), { seed: 2 }), skin); this.hub = mesh(shape(k => { k.turned([[0.03, 0.1], [0.075, 0.07], [0.085, 0.02], [0.06, -0.01], [0, -0.015]], steel(k), { sides: 16, per: 1 }) }, { seed: 2 }), skin)
    const finger = shape(k => k.tube([[0.055, 0.01, 0], [0.17, -0.06, 0], [0.15, -0.2, 0], [0.045, -0.27, 0]], 0.014, steel(k), { sides: 6, smoothBy: 3 }), { seed: 2 }); this.fingers = [0, 1, 2].map(i => { const o = mesh(finger, skin); o.rotation.order = 'YXZ'; o.rotation.y = i / 3 * TAU + 0.4; this.hub.add(o); return o }); this.cart.position.set(C.x, top, C.z); this.arm = { x: 0, z: 0, y: 1.98, open: 1, go: null, tries: 0, won: 0, says: null, long: 0 }
    const duck = this.duckling = shape(k => duckly(k), { seed: 5 }); this.prey = mesh(duck, skin); this.prey.visible = false; this.shelf = new T.InstancedMesh(duck, skin, 9); this.shelf.count = 0; this.shelf.frustumCulled = false; group.add(this.cart, this.cable, this.hub, this.prey, this.shelf)
    // ---- a puck and two hands for it
    const hand = c => shape(k => k.turned([[0.115, 0], [0.12, 0.02], [0.11, 0.045], [0.05, 0.05], [0.04, 0.1], [0.05, 0.13], [0, 0.14]], k.P('plain', c, { rough: 0.3, coat: 0.8 }), { sides: 22, per: 1 }), { seed: 3 }); this.hands = [mesh(hand('#38b6e8'), skin), mesh(hand('#ff4f94'), skin)]; this.disc = mesh(shape(k => k.turned([[0.075, 0], [0.08, 0.01], [0.075, 0.022], [0, 0.024]], k.P('glow', '#ffd42e', { rough: 0.35 }), { sides: 22, per: 1 }), { seed: 3 }), skin); group.add(...this.hands, this.disc)
    for (const o of [this.cart, this.hub, ...this.fingers, this.prey, this.shelf, ...this.hands, this.disc]) { o.castShadow = true; o.layers.enable(2) } group.add(...this.whack.make(painted(light, 0.3)))
    // ---- the balls that fly up when somebody jumps into the buffer
    this.flying = [PINK, CYAN, GOLD, LILA].map(c => { const o = new T.InstancedMesh(shape(k => k.ball(B.r * 0.94, k.P('plain', c, { rough: 0.3, coat: 0.7 }), { sides: 10, rows: 7 }), { seed: 1 }), skin, 12); o.frustumCulled = false; o.castShadow = true; o.layers.enable(2); o.visible = false; group.add(o); return o }); this.balls = Array.from({ length: 48 }, (_, i) => ({ o: this.flying[i % 4], i: i >> 2, x: 0, y: -9, z: 0, v: [0, 0, 0] }))
    // ---- and those that lie about since somebody did (loose.js)
    this.loose = new Loose(B.out.map(([x, z]) => [B.x + x, B.z + z]), B.r, { wall: (x, z, r) => s.game.me.settle(q.f, x, z, r), floor: (x, z) => HALLS.arcade.ground(x, z) }); const dyes = [PINK, CYAN, GOLD, LILA, '#ffffff', LIME], ball = c => { const o = new T.InstancedMesh(shape(k => k.ball(B.r, k.P('plain', c, { rough: 0.3, coat: 0.7 }), { sides: 16, rows: 11 }), { seed: 1 }), skin, 3); o.count = 0; o.frustumCulled = false; o.castShadow = true; o.layers.enable(2); group.add(o); return o }, sorts = dyes.map(ball)
    this.rolls = this.loose.all.map((b, i) => { const o = sorts[i % 6]; return { b, o, i: o.count++ } }); this.lay()
    this.acts = [
      { id: 'buffer', say: 'Jump into the buffer', at: [B.x, 0.6, B.z], far: 2.9, up: 0.9, wide: 1.5, run: me => this.dive(me) },
      { id: 'whack', say: 'Whack a bug', at: [W.x, 1.15, W.z + 0.1], far: 2.2, up: 0.5, wide: 1.45, also: [[W.x, 1.9, W.z - W.d / 2 + 0.2]], to: { x: W.x - W.w / 2 - 0.55, z: W.z + 0.1, turn: PI / 2 }, run: me => me.play(this.whack.begin()), again: () => this.whack.again() },
      { id: 'collector', say: 'Run the garbage collector', at: [C.x, 1.4, C.z + 0.3], far: 1.9, up: 0.5, wide: 1.0, to: { x: C.x - 0.1, z: C.z + C.d / 2 + 0.62, turn: PI }, run: me => this.grab(me) },
      { id: 'dance', say: 'Dance', at: [D.pads[0], 0.4, D.z + 0.15], far: 1.35, up: 0.9, wide: 0.9, also: [[D.pads[1], 0.4, D.z + 0.15], [D.x, 1.9, D.z - 1.1]], run: (me, p) => this.go(me, { x: p[0] > D.x + 0.3 ? D.pads[1] : D.pads[0], z: D.z + 0.15, turn: 0 }, () => { me.robot.play('dance', { again: true }); me.busy = 8; me.act = 'dance'; me.feel('joy', 8); this.sound('dance') }) },
      { id: 'hockey', say: 'Play', at: [A.x, 0.9, A.z], far: 2.3, up: 0.4, wide: 1.2, to: { x: A.x - A.w / 2 - 0.5, z: A.z, turn: PI / 2 }, run: me => { this.match = 9; me.robot.play('pong', { again: true }); me.busy = 9; me.feel('excited', 9) } },
      ...R.xs.map((x, i) => ({ id: `machine ${i}`, say: `Play ${NAMES[i]}`, at: [x, 1.25, R.z + 0.5], far: 1.35, up: 0.8, wide: 0.52, to: { x, z: R.z + 1.02, turn: PI }, run: me => this.play(me, [x, 1.28, R.z + 0.35], 0.62) })),
      ...P.zs.map((z, i) => ({ id: `pin ${i}`, say: `Play ${PINS[i]}`, at: [P.x + 0.2, 1.0, z], far: 1.75, up: 0.7, wide: 0.7, to: { x: P.x + 1.4, z, turn: -PI / 2 }, run: me => this.play(me, [P.x + 0.35, 1.05, z], 0.95, 0.75) }))
    ]
  }
  // ---- the words
  signs() {
    const lean = 0.115, plain = (t, colour, share = 0.8) => (c, W1, H) => word(c, t, W1, H, { share, colour, weight: 800, space: 0.03 })
    return [
      notice('arcade', 1.7),
      ...R.xs.map((x, i) => ({ at: [x, 1.792, R.z + 0.2365], lean, w: R.w - 0.16, h: 0.21, dense: 420, draw: plain(NAMES[i].toUpperCase(), MARQUEE[i], 0.66) })),
      { at: [N.x, N.y, Z0 + 0.075], w: 7.4, h: 1.35, dense: 130, glow: 3.1, draw: (c, w, h) => tube(c, 'LOAD TESTING', w, h, PINK, { size: h * 0.66, space: 0.07 }) }, { at: [N.x + 2.35, N.y - 0.78, Z0 + 0.075], w: 2.4, h: 0.42, dense: 180, glow: 2.8, draw: (c, w, h) => tube(c, 'in progress', w, h, CYAN, { size: h * 0.68, space: 0.05, core: '#f2fdff' }) },
      { at: [X0 + 0.0985, 2.52, -2.28], turn: PI / 2, w: 9.1, h: 4.7, dense: 74, glow: 1.5, draw: mural },
      { at: [D.x, 2.56, D.z - D.d / 2 - 0.42 + 0.3535], w: 2.5, h: 0.3, dense: 260, glow: 2.6, draw: (c, w, h) => tube(c, 'STEP DEBUGGER', w, h, CYAN, { size: h * 0.72, space: 0.06, core: '#f2fdff' }) },
      ...P.zs.map((z, i) => ({ at: [P.x - 1.62 / 2 + 0.05 + 0.1445, 1.5, z], turn: PI / 2, w: 0.74, h: 0.64, dense: 380, draw: (c, w, h) => { const [a, b] = PINS[i].split(' '), dye = ['#8a1f16', '#134a80', '#1f5c30'][i]; if (b) { word(c, a, w, 0, { y: h * 0.32, px: h * 0.27, colour: dye, weight: 800 }); word(c, b, w, 0, { y: h * 0.62, px: h * 0.27, colour: dye, weight: 800 }) } else word(c, a, w, 0, { y: h * 0.46, px: h * 0.24, colour: dye, weight: 800 }); word(c, ['94 %', 'no exit', 'it comes back'][i], w, 0, { y: h * 0.86, px: h * 0.13, colour: INK, weight: 600 }) } })),
      ...[['PUSH', -1], ['PULL', 1]].map(([t, e]) => ({ at: [A.x + e * 0.72, A.y - 0.0255, A.z], lean: -PI / 2, w: 0.95, h: 0.34, dense: 260, draw: plain(t, e < 0 ? '#8fc6e6' : '#f0a5c4', 0.95) })),
      { at: [J.x + 0.62, 0.17, J.z + J.d / 2 + 0.0015], w: 1.1, h: 0.2, dense: 300, lit: 2.4, draw: plain('PRESS ANY KEY', '#cfc8ff', 0.72) }, { at: [G.x, 0.98 + 0.12, G.z + 0.3125], w: 0.6, h: 0.1, dense: 420, draw: plain('coins, no bills', INK, 0.8) },
      // what everybody says about it, on a piece of paper
      { at: [R.xs[7] - 0.02, 0.66, R.z + 0.3645], w: 0.42, h: 0.3, dense: 460, lit: 1.7, draw: (c, w, h) => { c.translate(w / 2, h / 2); c.rotate(-0.05); c.fillStyle = '#fff6c9'; c.fillRect(-w * 0.45, -h * 0.42, w * 0.9, h * 0.84); word(c, 'works on', w, 0, { x: 0, y: -h * 0.16, px: h * 0.24, colour: '#2f3a5c', weight: 600 }); word(c, 'my machine', w, 0, { x: 0, y: h * 0.13, px: h * 0.24, colour: '#2f3a5c', weight: 600 }) } },
      { at: [C.x - 0.44, 0.42, C.z + C.d / 2 + 0.0015], w: 0.84, h: 0.46, dense: 420, lit: 1.5, draw: (c, w, h) => { word(c, 'Takes only what', w, 0, { y: h * 0.2, px: h * 0.19, colour: '#ffe9f0', weight: 600 }); word(c, 'nobody points at.', w, 0, { y: h * 0.45, px: h * 0.19, colour: '#ffe9f0', weight: 600 }); word(c, 'Usually.', w, 0, { y: h * 0.77, px: h * 0.24, colour: '#ffd42e', weight: 800 }) } },
      { at: [B.x, 0.24, B.z + B.d / 2 + 0.262], w: 2.3, h: 0.3, dense: 220, lit: 1.6, draw: plain('BUFFER', '#ffffff', 1) }, { at: [B.x + 2.75 + 0.006, 1.45, B.z - 1.55 + 0.0545], turn: 0.12, w: 0.86, h: 0.5, dense: 420, draw: (c, w, h) => { word(c, 'BUFFER', w, 0, { y: h * 0.27, px: h * 0.27, colour: '#c2215f', weight: 800, space: 0.06 }); word(c, 'Please do not', w, 0, { y: h * 0.57, px: h * 0.17, colour: INK, weight: 600 }); word(c, 'overflow.', w, 0, { y: h * 0.78, px: h * 0.17, colour: INK, weight: 600 }) } },
      this.board = { at: [S.x, S.y, Z0 + 0.2045], w: S.w - 0.1, h: S.h - 0.1, dense: 190, glow: 1.7, draw: (c, w, h) => this.scores(c, w, h) }
    ]
  }
  // the real points of the week
  scores(c, w, h) {
    const { people = [], scores = {} } = this.s.link?.feed ?? {}, l = people.map(p => [p.name, scores[p.id]?.week ?? 0]).filter(q => q[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 8), px = h * 0.075, dye = [GOLD, '#ffffff', '#ffb38a']; word(c, 'HIGH SCORES', w, 0, { y: h * 0.085, px: h * 0.1, colour: PINK, weight: 800, space: 0.05 }); word(c, 'this week, for real', w, 0, { y: h * 0.17, px: h * 0.046, colour: '#a99fe0', weight: 500 })
    if (!l.length) { word(c, 'nobody yet', w, 0, { y: h * 0.5, px: h * 0.09, colour: '#ffffff', weight: 700 }); word(c, 'go and ship something', w, 0, { y: h * 0.6, px: h * 0.055, colour: '#a99fe0', weight: 500 }); return } const cut = (t, px) => { word(c, '', w, 0, { px }); let a = t.toUpperCase(); while (a.length > 3 && c.measureText(a).width > w * 0.52) a = a.slice(0, -1); return a }
    l.forEach(([name, n], i) => { const y = h * (0.275 + i * 0.092), colour = dye[i] ?? '#9fd8ff'; word(c, String(i), w, 0, { x: w * 0.09, y, px, colour, weight: 800 }); word(c, cut(name, px), w, 0, { x: w * 0.17, y, px, colour, weight: 700, align: 'left' }); word(c, n.toLocaleString('en-US'), w, 0, { x: w * 0.95, y, px, colour, weight: 800, align: 'right' }) })
  }
  rewrite() { const { canvas: { c, map, cells } } = this.words.userData, q = cells.get(this.board); if (!q) return; c.save(); c.clearRect(q.x - 1, q.y - 1, q.W + 2, q.H + 2); c.translate(q.x, q.y); this.board.draw(c, q.W, q.H); c.restore(); map.needsUpdate = true }
  // ---- what one does here
  go(me, to, then) { if (me.mode === 'walk' && me.floor === this.q.f && hypot(me.pos.x - to.x, me.pos.z - to.z) < 0.4) { me.turn = to.turn; then(); return } this.s.game.visit({ floor: this.q.f, ...to }, () => { if (me.floor === this.q.f) { me.turn = to.turn; then() } }) }
  look(at, how) { this.gaze.to(at, how) }
  back(long) { this.gaze.back(long) }
  // into the balls: to the edge that is nearest, one leap, and there one sits until one wants to get out
  dive(me) {
    const { q, s: { house, game, people } } = this, taken = people.all.filter(p => !p.you && p.floor === q.f && p.spot?.what === 'pit').map(p => [p.at.x, p.at.z]), [sx, sz, turn] = B.seats.find(([x, z]) => taken.every(t => hypot(t[0] - B.x - x, t[1] - B.z - z) > 0.6)) ?? B.seats[1], x = B.x + sx, z = B.z + sz, edge = me.floor === q.f && me.mode === 'walk' && me.pos.x < B.x - 1 ? [B.x - B.w / 2 - 0.7, B.z] : [B.x + B.w / 2 + 0.72, B.z - 0.1]
    game.visit({ floor: q.f, x: edge[0], z: edge[1], turn: Math.atan2(x - edge[0], z - edge[1]) }, () => {
      if (me.floor !== q.f) return; const from = me.pos.clone(), y0 = house.y(q.f), face = Math.atan2(x - from.x, z - from.z); let t = 0; me.robot.hop(0.8); this.s.noise?.hop?.(me); me.play({ step: (dt, me) => { t = min(1, t + dt / 0.72); me.turn = face; me.pos.set(from.x + (x - from.x) * t, q.f * house.rise, from.z + (z - from.z) * t); me.robot.play('airplane', { fade: 0.1 }); me.show(me.pos.y + 0.24 * t + sin(t * PI) * 1.25); if (t < 1) return
        me.sit(new T.Vector3(x, q.f * house.rise + 0.24, z), turn, 'sit', from); me.robot.hop(-1.1); me.robot.play('cheer', { then: 'sit', again: true }); me.busy = 1.4; me.feel('joy', 5); this.splash(x, z, y0) } })
    })
  }
  splash(x, z) { this.sound('balls'); this.s.input?.rumble?.(0.6, 120); this.air = 3; for (const o of this.flying) o.visible = true; for (const b of this.balls) { const a = random() * TAU, w = 0.6 + random() * 2.1; Object.assign(b, { x: x + cos(a) * 0.3, y: B.y, z: z + sin(a) * 0.3, v: [cos(a) * w, 2.6 + random() * 2.9, sin(a) * w], in: false }) } }
  // where the loose ones lie now
  lay() { for (const { b, o, i } of this.rolls) { MX.makeRotationFromQuaternion(Q.set(...b.q)).setPosition(b.x, b.y, b.z); o.setMatrixAt(i, MX); o.instanceMatrix.needsUpdate = true } }
  kicks(dt) { const l = this.loose; if (l.step(min(dt, 0.04), feetOn(this.s, this.q.f))) this.lay(); if (l.hit > 0.9 && this.clock - (this.rang ?? 0) > 0.09) { this.rang = this.clock; this.sound('ball', clamp(l.at.x / 12, -0.8, 0.8), min(1, l.hit / 5)) } }
  // they fall, and lie in the buffer as if nothing had been
  falls(dt) {
    if (!(this.air > 0)) return; this.air -= dt; for (const b of this.balls) { b.v[1] -= 9.8 * dt; b.x += b.v[0] * dt; b.y += b.v[1] * dt; b.z += b.v[2] * dt; const dx = abs(b.x - B.x) - B.w / 2 + 0.25, dz = abs(b.z - B.z) - B.d / 2 + 0.25; if (b.y < B.y + 0.45 && b.v[1] < 0) { if (dx > 0) { b.x -= Math.sign(b.x - B.x) * dx; b.v[0] *= -0.4 } if (dz > 0) { b.z -= Math.sign(b.z - B.z) * dz; b.v[2] *= -0.4 } } if (b.y < B.y - 0.1) { b.y = B.y - 0.1; b.v = b.v[1] < -2 ? [b.v[0] * 0.4, -b.v[1] * 0.3, b.v[2] * 0.4] : [0, 0, 0] } MX.makeTranslation(b.x, b.y, b.z); b.o.setMatrixAt(b.i, MX) } for (const o of this.flying) { o.instanceMatrix.needsUpdate = true; if (this.air <= 0) o.visible = false }
  }
  play(me, at, a, b = 0.5) { me.robot.play('type', { again: true, speed: 1.5 }); me.busy = 6.4; me.feel('excited', 6); this.look(at, { a: at[0] < -5 ? 1.02 : a, b, r: 3.7, lens: 32, long: 6.2 }); this.sound('coin') }
  grab(me) { const c = this.arm; if (c.go) return; const i = floor(random() * 9), a = i * 2.39996, q = 0.55 * ((i + 0.6) / 9) ** 0.5; c.tries++; c.go = { t: 0, x: cos(a) * q - 0.12, z: sin(a) * q * 0.8 - 0.06, x0: c.x, z0: c.z, wins: random() < 0.3 || c.tries % 3 === 0, me, lost: false }; me.robot.play('type', { again: true }); me.busy = 5.6; me.feel('thinking', 3); this.look([C.x + 0.1, 1.35, C.z + 0.1], { a: 0.3, b: 0.36, r: 5.2, lens: 32, wide: 1.2, long: 6.6 }); this.sound('coin') }
  sound(what, pan = 0, k = 1) {
    const { noise: n, game, eye } = this.s; if (!n?.on || !n.now || game.mode !== 'me' || eye.floor !== this.q.f) return; const t = n.now
    if (what === 'coin') { const b = n.bus(0.05, pan, 0.2); n.tone(b, 'square', 988, t, 0.07, 0.4, {}); n.tone(b, 'square', 1319, t + 0.07, 0.24, 0.4, {}) }
    if (what === 'dance') { const b = n.bus(0.05, 0.2, 0.25), l = [392, 0, 523, 392, 587, 0, 523, 659]; for (let i = 0; i < 24; i++) if (l[i % 8]) n.tone(b, 'square', l[i % 8], t + i * 0.23, 0.12, 0.22, {}); for (let i = 0; i < 12; i++) n.tone(b, 'sine', 120, t + i * 0.46, 0.16, 1, { slide: 0.4 }) }
    if (what === 'won') { const b = n.bus(0.06, 0.3, 0.35); [523, 659, 784, 1047].forEach((hz, i) => n.tone(b, 'square', hz, t + i * 0.09, i > 2 ? 0.5 : 0.1, 0.35, {})) }
    if (what === 'balls') { const b = n.bus(0.11, -0.3, 0.2); n.tone(b, 'sine', 150, t, 0.2, 0.9, { slide: 0.5 }); for (let i = 0; i < 26; i++) n.tone(b, 'triangle', 420 + 900 * random(), t + 0.02 + random() ** 2 * 1.3, 0.035, 0.5, { slide: 0.8 }) }
    if (what === 'quack') { const b = n.bus(0.09, 0.2, 0.2); n.tone(b, 'sawtooth', 330, t, 0.13, 0.5, { slide: 0.72 }); n.tone(b, 'sawtooth', 300, t + 0.16, 0.16, 0.5, { slide: 0.7 }) }
    if (what === 'bonk') { const b = n.bus(0.17, pan, 0.15); n.tone(b, 'sine', 210, t, 0.12, 1, { slide: 0.45 }); n.tone(b, 'square', 620 + 260 * random(), t, 0.05, 0.25, { slide: 1.5 }); n.hiss(b, t, 0.05, 0.4, 1800, 0.8, 'bandpass', 0.6) }
    if (what === 'tock') { const b = n.bus(0.09, pan, 0.15); n.tone(b, 'sine', 130, t, 0.09, 1, { slide: 0.6 }) }
    if (what === 'ball') { const b = n.bus(0.1 * k, pan, 0.12); n.tone(b, 'sine', 240 + 60 * random(), t, 0.09, 1, { slide: 0.55 }); n.tone(b, 'triangle', 700, t, 0.02, 0.25, { slide: 0.6 }) }
    if (what === 'pop') { const b = n.bus(0.028, pan, 0.1); n.tone(b, 'triangle', 420, t, 0.07, 0.7, { slide: 1.9 }) }
    if (what === 'tick') { const b = n.bus(0.04, 0, 0.1); n.tone(b, 'square', 880, t, 0.04, 0.4, {}) }
    if (what === 'over') { const b = n.bus(0.06, 0, 0.3); [784, 659, 523, 1047].forEach((hz, i) => n.tone(b, 'square', hz, t + i * 0.13, i > 2 ? 0.6 : 0.11, 0.34, {})) }
  }
  update(dt, camera) {
    const { s, games } = this, { eye, game: { me }, light } = s, calm = document.documentElement.classList.contains('calm'), here = eye.floor === this.q.f && eye.mode !== 'house', day = min(1, light.sun.value.x / 5.1); this.clock += dt; this.time.value = calm ? 0 : this.clock % 1000; this.strong.value = 0.78 + 0.3 * day
    if ((this.asks = (this.asks ?? 0) - dt) < 0) { this.asks = 4; const { people = [], scores = {} } = s.link?.feed ?? {}, v = people.map(p => p.name + (scores[p.id]?.week ?? 0)).join(); if (v !== this.version) { const first = this.version === undefined; this.version = v; if (!first) this.rewrite() } }
    const fps = this.whack.on ? 20 : calm ? 1 : here ? 12 : 5, n = floor(this.clock * fps); if (n !== this.drawn) { this.drawn = n; games.draw(this.clock, { whack: this.whack.told, collector: this.arm.says }); this.map.needsUpdate = true } if (this.arm.long > 0 && (this.arm.long -= dt) <= 0) this.arm.says = null
    this.gaze.step(dt, this.whack.on)
    this.whack.update(dt, camera); if (eye.mode !== 'house') { this.reach(dt, calm); this.slide(dt, calm); this.falls(dt); this.kicks(dt) }
  }
  // there, down, close, up, to the hole. It takes only what nobody points at; mostly somebody still does, and the duck jumps out again
  reach(dt, calm) {
    const { arm: c, cart, cable, hub, prey } = this, top = C.h - 0.46, low = 1.33, g = c.go, e = k => k * k * (3 - 2 * k), part = (a, b) => max(0, min(1, (g.t - a) / (b - a)))
    if (g) {
      const was = g.t; g.t += dt; const u = e(part(0.2, 1.3)), v = e(part(3.1, 4.5)); c.x = v > 0 ? g.x + (0.62 - g.x) * v : g.x0 + (g.x - g.x0) * u; c.z = v > 0 ? g.z + (0.53 - g.z) * v : g.z0 + (g.z - g.z0) * u; c.y = 1.98 - (1.98 - low) * (e(part(1.35, 2.1)) - e(part(2.4, 3.1))); c.open = 1 - e(part(2.1, 2.35)) * 0.72 + e(part(4.6, 4.8)) * 0.72
      if (!g.lost && g.t > 2.3 && g.t < (g.wins ? 4.7 : 3.55)) { prey.visible = true; prey.position.set(C.x + c.x, c.y - 0.36, C.z + c.z); prey.rotation.set(0.2 * sin(g.t * 5), g.x * 9, 0.16 * sin(g.t * 6)) } else if (g.t > 2.3 && !g.lost) { g.lost = true; g.v = g.wins ? 0 : -2.7; this.says(g.wins ? 'COLLECTED' : 'STILL REFERENCED'); if (!g.wins) { this.sound('quack'); g.me.feel('meh', 3); if (g.me.mode === 'walk') { g.me.robot.play('complain', { then: 'idle', again: true }); g.me.busy = 2.2 } } } else if (g.lost && prey.visible) { g.v += 9.8 * dt; prey.position.y -= g.v * dt; if (!g.wins) prey.position.x -= dt * 0.5; prey.rotation.x += dt * 7; if (prey.position.y < (g.wins ? 0.9 : 1.2)) { prey.visible = false; if (g.wins) this.won(g.me) } }
      if (was < 2.1 && g.t >= 2.1) this.sound('tock', 0.3); if (g.t > 6) { c.go = null; prey.visible = false }
    } else { const t = calm ? 0 : this.clock; c.x += (0.34 * sin(t * 0.37) - 0.1 - c.x) * (1 - exp(-dt * 0.8)); c.z += (0.26 * sin(t * 0.53 + 1) - 0.08 - c.z) * (1 - exp(-dt * 0.8)); c.y += (1.98 - c.y) * (1 - exp(-dt * 2)); c.open += (1 - c.open) * (1 - exp(-dt * 3)) }
    cart.position.set(C.x + c.x, top, C.z + c.z); hub.position.set(C.x + c.x, c.y, C.z + c.z); cable.position.set(C.x + c.x, c.y + 0.09, C.z + c.z); cable.scale.y = max(0.01, top - c.y - 0.1); for (const f of this.fingers) f.rotation.z = (c.open - 0.28) * 0.55
  }
  says(t) { this.arm.says = t; this.arm.long = 3 }
  // whoever gets one puts it on top of the machine, for all to see
  won(me) { const { s, shelf } = this, c = this.arm, i = min(8, c.won++); MX.makeRotationY(random() * 1.2 - 0.5).setPosition(C.x - 0.72 + (i % 5) * 0.36, C.h + 0.085, C.z + (i < 5 ? 0.42 : 0.02)); shelf.setMatrixAt(i, MX); shelf.count = min(9, c.won); shelf.instanceMatrix.needsUpdate = true; s.bits?.burst({ at: V.set(C.x, this.group.position.y + C.h + 0.2, C.z + 0.4), kind: 'star', n: 30, fast: 2.6, up: 2.6, wide: 1, long: 1.6, colours: [GOLD, PINK, CYAN, '#fff'], size: 0.07 }); me.feel('joy', 5); if (me.mode === 'walk') { me.robot.play('cheer', { then: 'idle', again: true }); me.busy = 2.4 } this.sound('won') }
  // a puck that hovers: it moves only when somebody plays
  slide(dt, calm) {
    const { puck: p, hands, disc } = this, w = A.w / 2 - 0.24, h = A.d / 2 - 0.22, some = this.match > 0 || this.s.people.all.some(o => !o.you && o.floor === this.q.f && !o.trip && o.spot?.what === 'hockey'); this.match = max(0, this.match - dt); p.k = (p.k ?? 0) + ((some && !calm ? 1 : 0) - (p.k ?? 0)) * (1 - exp(-dt * 2)); p.t += dt * p.k
    const x = tri(p.t * 1.35), z = tri(p.t * 0.83 + 0.5), X = x * w * 0.93, Z = z * h; disc.position.set(A.x + X, A.y - 0.018, A.z + Z); hands.forEach((o, i) => { const e = i ? 1 : -1, near = max(0, e * x), a = e * (w + 0.02 - 0.14 * max(0, near - 0.75) * 4 * p.k), b = Z * (0.25 + 0.75 * near); o.position.set(A.x + a, A.y - 0.022, A.z + b * p.k) }); if (this.match > 0 && abs(x) > 0.985 && !p.hit) { p.hit = true; this.sound('tock', 0.3 * x) } else if (abs(x) < 0.9) p.hit = false
  }
}
const MX = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), clamp = (x, a, b) => max(a, min(b, x)), tri = t => abs(((t % 2) + 2) % 2 - 1) * 2 - 1
// pieces of the one picture: [where (a matrix), how wide, how high, which piece]
function sheet(list) {
  const pos = [], at = [], idx = [], v = new T.Vector3(), [w, h] = SHEET; for (const [m, a, b, cell] of list) { const [x, y, cw, ch] = CELLS[cell], from = pos.length / 3; for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { v.set((i - 0.5) * a, (j - 0.5) * b, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); at.push((x + 0.4 + i * (cw - 0.8)) / w, 1 - (y + 0.4 + (1 - j) * (ch - 0.8)) / h) } idx.push(from, from + 1, from + 2, from, from + 2, from + 3) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(at, 2)); g.setIndex(idx); return g
}
// four arrows on each pad: out, into, over, go. Each lights up when it is its turn
function arrows(light, time) {
  const pos = [], idx = [], nth = [], dye = [], c = new T.Color(); let n = 0; for (const X of D.pads) ARROW.forEach((colour, k) => { const [dx, dz, turn] = [[-1, 0, PI / 2], [1, 0, -PI / 2], [0, -1, 0], [0, 1, PI]][k], from = pos.length / 3; c.set(colour); for (const [a, b] of [[0, -0.15], [0.15, 0.01], [0.065, 0.01], [0.065, 0.14], [-0.065, 0.14], [-0.065, 0.01], [-0.15, 0.01]]) { pos.push(X + dx * 0.46 + a * cos(turn) + b * sin(turn), D.y + 0.021, D.z + 0.15 + dz * 0.46 - a * sin(turn) + b * cos(turn)); nth.push(n * 0.25 + (n > 3 ? 0.125 : 0)); dye.push(c.r, c.g, c.b) } idx.push(from, from + 6, from + 1, from + 2, from + 5, from + 4, from + 2, from + 4, from + 3); n++ })
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('dye', new T.Float32BufferAttribute(dye, 3)); g.setAttribute('nth', new T.Float32BufferAttribute(nth, 1)); g.setIndex(idx); const m = over({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: T.DoubleSide }), on = step(0.62, fract(attribute('nth', 'float').add(time.mul(0.72)))); m.fragmentNode = laid(light, vec3(0), float(1), attribute('dye', 'vec3').mul(mix(float(0.42), float(2.4), on))); return mesh(g, m, 1)
}
// what hangs on the wall of the picture: the bug of the house, one that everybody knows
function mural(c, w, h) {
  const u = w / 68, big = BUG[1], x0 = w * 0.5 - 5.5 * u * 3.3, y0 = h * 0.13, s = u * 3.3; for (let i = 0; i < 40; i++) { c.fillStyle = ['#5a48b0', '#3d3578', '#8f82c9'][i % 3]; const z = i % 4 ? u * 0.35 : u * 0.6; c.fillRect((i * 97 % 100) / 100 * w, (i * 61 % 97) / 97 * h, z, z) }
  c.globalAlpha = 0.35; pixels(c, big, x0 + s * 0.35, y0 + s * 0.35, s, LILA); c.globalAlpha = 1; pixels(c, big, x0, y0, s, PINK); for (const [a, b, k, d, r] of [[0.06, 0.16, 0.9, CYAN, 0], [0.145, 0.42, 0.7, GOLD, 1], [0.05, 0.63, 0.8, LIME, 1], [0.8, 0.13, 0.8, GOLD, 1], [0.86, 0.4, 0.95, CYAN, 0], [0.785, 0.64, 0.7, LILA, 1]]) pixels(c, BUG[r], a * w, b * h, u * k, d)
  word(c, 'KNOWN ISSUE', w, 0, { y: h * 0.86, px: h * 0.17, colour: '#ffffff', weight: 800, space: 0.1 })
}
