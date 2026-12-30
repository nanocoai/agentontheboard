// SPDX-License-Identifier: Apache-2.0
// Ten seconds and nine holes. Bugs look out, a hammer comes down. Whoever hits a duck has hit a feature. It is played with a finger, a mouse, the nine keys at
// the left of a keyboard (QWE ASD ZXC) or on its right (789 456 123), or with arrows or a controller and one button.
//   told: what the big display shows: { state: 'wait' | 'on' | 'end', score, left, fresh, best, first }
import * as T from 'three/webgpu'
import { ARCADE, LONG, READY, holeAt, pace, result } from '../halls.js'
import { BUG, CYAN, GOLD, LIME, PINK } from './games.js'
import { mesh, shape } from './kit.js'
const { PI, abs, exp, floor, hypot, max, min, random, sin } = Math, { whack: W } = ARCADE, KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'], PAD = [7, 8, 9, 4, 5, 6, 1, 2, 3], V = new T.Vector3(), Q = new T.Vector3(), wrap = a => a - floor(a / PI / 2 + 0.5) * PI * 2
const KEEP = 'aob-whack' // (the best one of this browser)
export class Whack {
  constructor(hall) { this.hall = hall; this.on = false; this.t = 0; this.wait = 0; this.holes = Array.from({ length: 9 }, (_, i) => ({ i, at: holeAt(i), who: null, up: 0, t: 0, flat: 0 })); this.hammer = { x: W.x + 1.62, y: 1.2, z: W.z + 0.3, a: 0.9, hit: 1, to: null }; this.spot = 4; let best = 0; try { best = +localStorage.getItem(KEEP) || 0 } catch {} this.told = { state: 'wait', score: 0, left: LONG, fresh: 0, best, first: false } }
  make(skin) {
    const kinds = [PINK, CYAN, GOLD].map(c => shape(k => bug(k, c), { seed: 3 })); this.kinds = { bug: kinds, duck: shape(k => k.at({ s: 1.75, p: [0, -0.1, 0] }, () => { const c = k.P('plain', '#ffd42e', { rough: 0.32, coat: 0.6 }); k.ball([0.12, 0.085, 0.14], c, { sides: 14, rows: 9 }); k.at({ p: [0, 0.13, 0.055] }, () => { k.ball(0.082, c, { sides: 14, rows: 10 }); k.at({ p: [0, -0.008, 0.086] }, () => k.ball([0.038, 0.017, 0.036], k.P('plain', '#ff8a1f', { rough: 0.4, coat: 0.4 }), { sides: 9, rows: 6 })); for (const e of [-1, 1]) k.at({ p: [e * 0.036, 0.026, 0.066] }, () => k.ball(0.0125, k.P('plain', '#17120f', { rough: 0.2 }), { sides: 8, rows: 6 })) }) }), { seed: 5 }) }
    this.bugs = this.holes.map(() => mesh(kinds[0], skin)); this.mallet = mesh(shape(hammer, { seed: 6 }), skin); this.mallet.rotation.order = 'YXZ'; for (const o of [...this.bugs, this.mallet]) { o.castShadow = true; o.layers.enable(2) } return [...this.bugs, this.mallet]
  }
  // ---- one round
  begin() {
    const { hall } = this, { q, s: { house } } = hall; Object.assign(this, { on: true, t: -READY, next: 0, score: 0, missed: 0, broken: 0, ducks: 0, over: 0, last: -1 }); this.told = { ...this.told, state: 'on', score: 0, left: LONG }; for (const h of this.holes) Object.assign(h, { who: null, up: 0, flat: 0 })
    hall.look([W.x, 1.2, W.z - 0.12], { a: 0, b: 0.86, r: 5.3, lens: 36, wide: 1.3, long: 99 }); hall.sound('coin'); return this.how ??= { leave: () => this.leave(), own: (dt, input) => this.hands(input), step: (dt, me) => this.stand(dt, me), press: () => {} }
  }
  /** Once more: a tap on it when it is over. */
  again() { if (this.on && this.over > 0.7) { this.begin(); return true } return this.on }
  end() { const r = result(this, this.told.best); this.told = { ...this.told, ...r, state: 'end', left: 0 }; this.over = 0.01; this.wait = 9; try { localStorage.setItem(KEEP, r.best) } catch {} const { hall } = this, { me } = hall.s.game; hall.sound('over'); me.robot.play(r.score > 5 || r.first ? 'cheer' : 'complain', { then: 'idle', again: true }); me.feel(r.score > 5 || r.first ? 'joy' : 'meh', 4); this.smack = 1.6; if (r.first) hall.s.bits?.burst({ at: V.set(W.x, hall.group.position.y + 2.3, W.z - 0.4), kind: 'star', n: 60, fast: 3, up: 3, wide: 1.6, long: 2, colours: [GOLD, PINK, CYAN, LIME, '#fff'], size: 0.07 }) }
  leave() { const { hall } = this, { me } = hall.s.game; this.on = false; if (me.mode === 'play' && me.how === this.how) { me.mode = 'walk'; me.v = [0, 0]; me.face = me.turn } hall.s.picture.renderer.domElement.style.cursor = ''; hall.back() }
  // ---- what the player does
  hands(input) {
    const { hall, hammer: h } = this, { game } = hall.s; if (input.hits.has('Escape') || input.pad?.fresh(1)) { this.leave(); return } const hot = input.pointers.find(p => !p.touch), down = input.pointers.filter(p => p.fresh), hand = hall.s.picture.renderer.domElement.style; if (hand.cursor !== 'none') hand.cursor = 'none'
    for (const p of down) { const at = this.place(game.ray(p)); if (at) this.strike(this.nearest(at), at); else if (this.over > 0.7) this.leave() } if (!down.length && hot && input.by === 'mouse') { const at = this.place(game.ray(hot)); if (at) h.to = at }
    KEYS.forEach((k, i) => { if (input.hits.has(k) || input.hits.has('Numpad' + PAD[i])) this.strike(i) }); const [x, y] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].some(k => input.codes.has(k)) || input.pad ? input.move : [0, 0], n = floor(performance.now() / 150); if (hypot(x, y) < 0.45) this.held = null; else if (this.held !== n && (this.held === null || n - this.held > 1)) { this.held = n; const c = this.spot % 3, r = floor(this.spot / 3); this.spot = max(0, min(2, c + (abs(x) > 0.45 ? Math.sign(x) : 0))) + 3 * max(0, min(2, r + (abs(y) > 0.45 ? Math.sign(y) : 0))); h.to = this.holes[this.spot].at } if (input.press) this.strike(this.spot)
  }
  // where a look meets the table, a hand above it: that is where the bugs are
  place({ origin: o, direction: d }) { const y0 = this.hall.group.position.y + 0.14, a = this.holes[1].at, b = this.holes[7].at, k = (b[1] - a[1]) / (b[2] - a[2]), t = (a[1] + y0 + k * (o.z - a[2]) - o.y) / (d.y - k * d.z), x = o.x + d.x * t, z = o.z + d.z * t; return t > 0 && abs(x - W.x) < W.w / 2 + 0.5 && abs(z - W.z) < W.d / 2 + 0.5 ? [x, a[1] + k * (z - a[2]), z] : null }
  nearest(at) { let best = -1, far = 0.46; for (const h of this.holes) { const d = hypot(h.at[0] - at[0], (h.at[2] - at[2]) * 1.15) - (h.who && h.up > 0.2 ? 0.08 : 0); if (d < far) { far = d; best = h.i } } return best }
  strike(i, at = null) {
    const { hall, hammer: m } = this, h = this.holes[i], [x, y, z] = h?.at ?? at, pan = (x - W.x) * 0.3; if (this.over > 0.7) { this.begin(); return } m.to = [x, y, z]; m.x = x; m.y = y + (h?.who ? 0.12 : 0); m.z = z; m.hit = 0; if (i >= 0) this.spot = i; const { me } = hall.s.game; me.robot.play('smack', { again: true, speed: 2.1, fade: 0.06 }); this.smack = 0.42
    if (!h?.who || h.flat || h.up < 0.18 || this.t < 0 || this.over) { hall.sound('tock', pan); return } h.flat = 0.001; const at3 = V.set(x, y + hall.group.position.y + 0.25, z); if (h.who === 'duck') { this.broken++; this.score = max(0, this.score - 1); hall.sound('quack', pan); me.feel('sad', 1.6); hall.s.bits?.burst({ at: at3, kind: 'paper', n: 12, fast: 1.6, up: 1.6, wide: 0.5, long: 0.9, colours: ['#ffd42e', '#fff3b0'], size: 0.035 }) } else { this.score++; hall.sound('bonk', pan); me.feel('joy', 1.6); hall.s.input?.rumble?.(0.5, 60); hall.s.bits?.burst({ at: at3, kind: 'star', n: 9, fast: 2.2, up: 1.7, wide: 0.5, long: 0.55, colours: ['#fff', [PINK, CYAN, GOLD][h.dye]], size: 0.06, fall: 6 }) }
  }
  // my robot stands beside it
  stand(dt, me) { me.turn += wrap(PI / 2 - me.turn) * (1 - exp(-dt * 8)); me.busy = 0; if ((this.smack = (this.smack ?? 0) - dt) < 0) me.robot.play('idle'); me.show(me.pos.y + (me.up = 0)) }
  update(dt) {
    const { hall, holes, hammer: m } = this, { me } = hall.s.game; if (this.on) {
      if (me.mode !== 'play' || me.how !== this.how) { this.leave(); return } this.t += dt; const { t } = this, k = min(1, max(0, t / LONG)), p = pace(k)
      if (!this.over) { this.told = { ...this.told, score: this.score, left: min(LONG, LONG - t) }; const tick = floor(t); if (t > LONG - 3.05 && tick !== this.last && t < LONG) { this.last = tick; hall.sound('tick') } if (t > 0 && t < LONG - 0.35 && (this.next -= dt) < 0 && holes.filter(h => h.who).length < p.most) { const free = holes.filter(h => !h.who && h.i !== this.just); if (free.length) { const h = free[floor(random() * free.length)], duck = this.ducks < 3 && t > 1.5 && random() < 0.17; if (duck) this.ducks++; Object.assign(h, { who: duck ? 'duck' : 'bug', dye: floor(random() * 3), t: 0, flat: 0, stay: p.stay * (duck ? 1.15 : 1) }); this.just = h.i; this.next = p.next * (0.75 + random() * 0.5); hall.sound('pop', (h.at[0] - W.x) * 0.3) } } if (t >= LONG && holes.every(h => !h.who)) this.end(); else if (t >= LONG + 0.8) this.end() } else if ((this.over += dt) > 4.2) this.leave()
    } else if (this.told.state === 'end' && (this.wait -= dt) < 0) this.told = { ...this.told, state: 'wait' }
    // ---- up, a look around, down; or flat
    holes.forEach((h, i) => { const o = this.bugs[i]; if (h.who) { h.t += dt; if (h.flat) { h.flat += dt; if (h.flat > 0.34) { h.who = null; h.up = 0 } } else { const { t } = h, down = t - h.stay; h.up = down > 0 ? 1 - min(1, down / 0.13) : 1 - (1 - min(1, t / 0.11)) ** 2; if (down > 0.13) { if (h.who === 'bug' && !this.over) this.missed++; h.who = null; h.up = 0 } } } else if (!this.on) { /* nobody plays: now and then one looks out, to see whether it is safe */ const a = (hall.clock * 0.23 + i * 0.317) % 1, b = document.documentElement.classList.contains('calm') ? 0 : max(0, sin((a - 0.86) / 0.14 * PI)); h.up += ((a > 0.86 ? b * 0.62 : 0) - h.up) * (1 - exp(-dt * 12)); h.dye = i % 3 }
      o.visible = h.up > 0.02; if (!o.visible) return; const g = h.who === 'duck' ? this.kinds.duck : this.kinds.bug[h.dye ?? 0]; if (o.geometry !== g) o.geometry = g; const f = h.flat ? max(0.16, 1 - h.flat * 14) : 1, wob = h.who && !h.flat ? sin(h.t * 17) * 0.09 : 0, sink = h.flat > 0.16 ? (h.flat - 0.16) / 0.18 : 0; o.position.set(h.at[0], h.at[1] - 0.42 * (1 - h.up) + 0.2 * f - 0.05 - sink * 0.2, h.at[2] + 0.02); o.scale.set(1 + (1 - f) * 0.42, f, 1 + (1 - f) * 0.3); o.rotation.set(-0.42, 0, wob) })
    // ---- the hammer: it hangs over the place one points at, and comes down fast
    m.hit = min(1, m.hit + dt / 0.24); const rest = !this.on, down = m.hit < 0.22 ? m.hit / 0.22 : 1 - (m.hit - 0.22) / 0.78, k = 1 - exp(-dt * 22); if (m.to && m.hit > 0.5) { m.x += (m.to[0] - m.x) * k; m.y += (m.to[1] - m.y) * k; m.z += (m.to[2] - m.z) * k } if (rest) { m.to = null; const s = 1 - exp(-dt * 4); m.x += (W.x + 1.05 - m.x) * s; m.y += (0.93 - m.y) * s; m.z += (W.z + 0.62 - m.z) * s; m.a += (0.02 - m.a) * s } else m.a = 0.78 * (1 - down); this.mallet.position.set(m.x + 0.06, m.y + 0.17, m.z + 0.95); this.mallet.rotation.set(m.a, rest ? 0.5 : 0.1, 0)
  }
}
// as on the screens and on the wall, only that this one looks back. Its middle is at 0
function bug(k, colour) {
  const s = 0.04, body = k.P('plain', colour, { rough: 0.42, coat: 0.55 }), white = k.P('glow', '#ffffff', { rough: 0.22 }), dark = k.P('plain', '#15101f', { rough: 0.3 }); BUG[1].forEach((r, j) => { const y = (3.5 - j) * s; for (let i = 0; i < r.length;) { if (r[i] !== '#') { i++; continue } let n = i; while (r[n] === '#') n++; k.at({ p: [((i + n) / 2 - 5.5) * s, y, 0] }, () => k.board((n - i) * s, s, 0.15, body, { soft: 0.005 })); i = n } })
  for (const i of [-1.15, 1.15]) { k.at({ p: [i * s, 1.5 * s, 0.03] }, () => k.board(s * 1.25, s * 1.25, 0.14, white, { soft: 0.004 })); k.at({ p: [i * s + 0.005, 1.4 * s, 0.101] }, () => k.board(s * 0.62, s * 0.68, 0.006, dark, { soft: 0.001 })) }
}
// its origin is the end of its handle, about which it turns; the head is 0.95 before that and hits with its lower face
function hammer(k) {
  const wood = k.P('oak', '#d8ab72', { rough: 0.5, coat: 0.3 }), red = k.P('plain', '#e2303a', { rough: 0.3, coat: 0.8 }), pale = k.P('plain', '#f6efe0', { rough: 0.4, coat: 0.5 }); k.tube([[0, 0, 0.12], [0, 0, -0.9]], 0.026, wood, { sides: 10 }); k.at({ p: [0, 0, 0.12] }, () => k.ball(0.034, pale, { sides: 10, rows: 7 })); k.at({ p: [0, -0.17, -0.95] }, () => { k.turned([[0, 0], [0.13, 0], [0.155, 0.02], [0.155, 0.06]], pale, { sides: 24, per: 1 }); k.turned([[0.15, 0.06], [0.142, 0.17], [0.15, 0.28]], red, { sides: 24, per: 2 }); k.turned([[0.155, 0.28], [0.155, 0.32], [0.13, 0.34], [0, 0.34]], pale, { sides: 24, per: 1 }) })
}
