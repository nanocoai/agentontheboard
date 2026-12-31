// SPDX-License-Identifier: Apache-2.0
// The building site on the roof garden: what everybody's work has brought so far. Every point that somebody earns becomes a bit of a
// plank, and the pile says how much of the next floor is there (the office counts). Beside it stands the red button: is the pile
// complete, it shines and wants to be pressed.
//   pile.set(0 to 1), pile.pulse()    so much of the next floor is there; something just came
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { MOVES } from '../engine/light.js'
import { pill } from '../office/labels.js'
import { num } from '../screens/words.js'
import { Shape, painted } from './bench.js'
import { calm } from './game.js'
import { BUTTON, MARK } from './moves.js'
import { PAD } from './plan.js'
const { exp, max, min, round, sin, floor } = Math, ROWS = 6, EACH = 5, ALL = ROWS * EACH, THICK = 0.13, CORNERS = 36 /* of a box */
// a soft round light: (g, w, h) as a sign is painted (office/labels.js)
const glow = (g, w, h) => { const r = h / 2, c = g.createRadialGradient(w / 2, r, 0, w / 2, r, r); for (const [at, a] of [[0, 1], [0.2, 0.72], [0.45, 0.3], [0.7, 0.09], [1, 0]]) c.addColorStop(at, `rgba(255,58,30,${a})`); g.fillStyle = c; g.fillRect(w / 2 - r, 0, h, h); return h / w }
const WOOD = ['#d2a670', '#c4935c', '#dbb381', '#cb9c66', '#bd8b55']
// plank i of the pile: each row lies across the one below it, and none of them quite straight
const plank = i => { const row = floor(i / EACH), k = i % EACH, off = (i * 37 % 11 - 5) * 0.012, a = (k - (EACH - 1) / 2) * 0.47, turned = row % 2, wide = 0.4, long = 2.5; return { x: turned ? a : off * 3, y: 0.2 + row * (THICK + 0.012) + THICK / 2, z: turned ? off * 3 : a, w: turned ? wide : long, d: turned ? long : wide, turn: off, dye: WOOD[i * 7 % 5] } }
const planks = () => { const s = new Shape(); for (let i = 0; i < ALL; i++) { const p = plank(i); s.at(p.x, p.y, p.z, [0, p.turn, 0], q => q.box(0, 0, 0, p.w, THICK, p.d, p.dye, [0.72])) } return s.done() }
// what stands there anyway: the pallet, a cone, two buckets, a drawing in a roll
const things = () => {
  const s = new Shape(); for (const z of [-1.05, 0, 1.05]) s.box(0, 0.05, z, 2.5, 0.1, 0.2, '#a97f4d', [0.85]); for (let i = 0; i < 6; i++) s.box(-1.1 + i * 0.44, 0.14, 0, 0.3, 0.05, 2.4, '#b88d59', [0.85])
  s.box(2.25, 0.025, 1.35, 0.62, 0.05, 0.62, '#e2632f', [0.6]); s.at(2.25, 0.05, 1.35, [0, 0, 0], q => q.turned([[0.24, 0], [0.165, 0.27]], '#e2632f', [0.6]).turned([[0.165, 0.27], [0.12, 0.42]], '#f7f1e6', [0.5]).turned([[0.12, 0.42], [0.045, 0.68], [0, 0.69]], '#e2632f', [0.6]))
  for (const [x, z, c] of [[-1.75, 1.0, '#e9e2d4'], [-2.05, 0.45, '#c4572f']]) s.at(x, 0, z, [0, 0, 0], q => q.turned([[0, 0.01], [0.21, 0.01], [0.25, 0.44], [0.225, 0.44], [0.215, 0.36]], '#9aa1a8', [0.35, 0.8]).turned([[0.215, 0.36], [0, 0.36]], c, [0.25]))
  s.at(-1.9, 0.08, -0.5, [0, 0.5, Math.PI / 2], q => q.turned([[0, -0.6], [0.075, -0.6], [0.075, 0.6], [0, 0.6]], '#5d86b8', [0.7], 14)); return s.done()
}
export class Pile {
  constructor(stage) {
    Object.assign(this, { stage, shown: false, litres: null, want: 0, now: 0, v: 0, down: 0, seen: 0 }); this.at = new T.Vector3(); const { house, scene, light } = stage, g = this.group = new T.Group(), paint = this.paint = painted(light), make = (shape, name) => { const m = new T.Mesh(shape, paint); Object.assign(m, { name, frustumCulled: false, castShadow: true }); m.layers.enable(MOVES); g.add(m); return m }; g.name = 'the building site'; scene.add(g)
    this.wood = make(planks(), 'planks'); make(things(), 'things'); this.wood.geometry.setDrawRange(0, 0); this.wood.visible = false; const p = plank(0); this.last = make(new Shape().box(0, 0, 0, p.w, THICK, p.d, p.dye, [0.72]).done(), 'the plank that comes'); this.last.visible = false; for (const m of g.children) m.position.set(PAD.x, 0, PAD.z)
    // the cap of the button: it has a number of its own, by which its paint knows that it can shine (paint.js)
    const cap = house.shapes.cap.solid, n = cap.getAttribute('normal'); for (let i = 0; i < n.count; i++) n.setW(i, MARK.cap / 127); n.needsUpdate = true; this.cap = new T.Mesh(cap, house.paint.moving()); Object.assign(this.cap, { name: 'the red button', frustumCulled: false }); g.add(this.cap); this.update(0)
  }
  get F() { return this.stage.house.n }
  set(share, { now = false } = {}) { this.want = max(0, min(1, share)); if (now) { this.now = this.want; this.v = 0 } }
  pulse(_, force = 1) { this.v += 0.12 * force }
  get full() { const l = this.litres; return this.now > 0.997 && (!l || l[0] >= l[1]) }
  /** Over the pile: here comes what somebody brings. */
  mouth(out = this.at) { const { house } = this.stage; return out.set(PAD.x, house.y(house.n) + 0.5 + this.now * ROWS * THICK, PAD.z) }
  press(k) { this.down = max(0, min(1, k)) }
  update(dt) {
    const { stage, litres, group, wood, last, cap } = this, { names, game, launch, eye, house } = stage, d = this.want - this.now; this.v += (d * 26 - this.v * 7.5) * dt; this.now = max(0, min(1, this.now + this.v * dt)); const there = !house.seen || house.seen.includes(house.n) || !!launch?.film
    // the planks: the newest one falls onto the pile
    const n = this.shown ? round(this.now * ALL) : 0; if (n > this.seen && dt > 0 && there && n - this.seen < 4) { this.fall = 0; stage.noise?.plank?.(eye?.floor >= house.n) } this.seen = n; this.fall = min(1, (this.fall ?? 1) + dt / 0.34); const falls = this.fall < 1 && n > 0; const lie = falls ? n - 1 : n; wood.geometry.setDrawRange(0, lie * CORNERS); wood.visible = lie > 0; last.visible = falls && there; if (falls) { const p = plank(n - 1); last.position.set(PAD.x + p.x, p.y + 2.6 * (1 - this.fall ** 2), PAD.z + p.z); last.rotation.set(0, p.turn + ((n - 1) % 10 >= EACH ? Math.PI / 2 : 0) + (1 - this.fall) * 0.5, (1 - this.fall) * 0.35) }
    group.visible = there; if (!launch?.film) { group.position.set(0, house.y(house.n), 0); group.quaternion.identity() } cap.position.set(BUTTON.x, BUTTON.y + BUTTON.cap - this.down * BUTTON.way, BUTTON.z)
    const on = this.shown && this.full && !launch?.film ? 1 : 0; this.wants = (this.wants ?? 0) + (on - (this.wants ?? 0)) * (1 - exp(-dt * 5)); house.lit.value = this.wants < 0.004 ? 0 : this.wants * (calm() ? 1.5 : 1.5 + 0.7 * sin(stage.time * 3.3)); if (!names || launch?.film) return
    // how much is there, in words: on the roof, and in the picture of the whole house when it is all there
    const near = game.mode === 'me' && eye.floor >= house.n && eye.k > 0.7 && eye.in < 0.6, far = game.mode === 'tower' && this.full && house.seen?.includes(house.n), say = this.shown && litres && (near || far); this.much = max(0, min(1, (this.much ?? 0) + (say ? dt : -dt) * 4)); if (this.much <= 0 || !litres) return
    const at = this.mouth(), px = 1 / eye.fine, evening = names.hour === 'evening', text = this.full ? 'The bar is full. Press Build' : `${num(round(litres[0]))} of ${num(litres[1])} points`; names.labels.put({ key: `pile ${evening} ${text}`, draw: pill({ text, dot: this.full ? '#ff5a4a' : '#ffa62b', ink: evening ? '#fff4e2' : '#3a3128', paper: evening ? 'rgba(48,38,30,.86)' : 'rgba(255,252,246,.93)', line: 'rgba(96,74,46,.2)' }), x: at.x, y: at.y + 0.5, z: at.z, high: (phone ? 26 : 30) * px, side: 0, up: 26 * px, alpha: this.much, front: 2 })
    if (this.full) names.labels.put({ key: 'the glow of the button', draw: glow, x: BUTTON.x, y: house.y(house.n) + BUTTON.y + BUTTON.cap + 0.04, z: BUTTON.z, high: 0.8, alpha: this.much * (evening ? 0.36 : 0.12) * (0.45 + house.lit.value * 0.5), front: 0.12 })
  }
}
