// SPDX-License-Identifier: Apache-2.0
// The atelier: paint that one throws at a canvas, a pencil as long as a robot that draws on the floor, and the duck that one tells one's bug. (The room: tools/house/rooms/atelier.js)
import * as T from 'three/webgpu'
import { attribute, dot, length, mx_noise_float, positionGeometry, positionWorld, smoothstep, varying, vec2, vec3 } from 'three/tsl'
import { hex } from '../../engine/craft.js'
import { Gaze, laid, mesh, over, screen, shape } from './kit.js'
import { Room, clamp } from './play.js'
const { PI, atan2, ceil, exp, floor, hypot, max, min, random, sin, cos } = Math, INKS = ['#e0ac3c', '#d4553a', '#3f6f8f', '#3f7466', '#e08a98'], CUP = [12.5, 1.35], DUCK = [6.25, 0.99, -3.75], EASEL = { x: 8.15, z: -5.5, turn: -0.34, y: 1.42, w: 1.04, h: 1.22 }, MOST = 1400, WIDE = 0.055
export class Hall extends Room {
  constructor(s, q, group) {
    super(s, q, group); this.gaze = new Gaze(this); const { turn: a } = EASEL
    // the white canvas: what is on it is only paint
    const o = this.canvas = screen(s.light, EASEL.w - 0.02, EASEL.h - 0.02, { W: 408, H: 480, side: [sin(a) * 0.98, 0.15, cos(a) * 0.98] }), e = new T.Group(), b = new T.Group(); e.position.set(EASEL.x, 0, EASEL.z); e.rotation.y = a; b.position.set(0, EASEL.y, -0.02); b.rotation.x = -0.155; o.position.z = 0.0245; e.add(b); b.add(o); group.add(e); this.marks = []; this.count = 0
    INKS.forEach((c, i) => this.thing(`blob${i}`, k => k.ball([0.075, 0.075, 0.1], k.P('plain', c, { rough: 0.15, coat: 1 }), { sides: 10, rows: 8 }), 5))
    // the pencil in your hand: its tip on the floor is where it is
    this.pens = INKS.map(c => { const m = mesh(shape(k => { const r = 0.07; k.tube([[0, 0.24, 0], [0, 1.0, 0], [0, 1.9, 0]], () => r, k.P('plain', c, { rough: 0.3, coat: 0.7 }), { sides: 8 }); k.turned([[0.012, 0.055], [r * 0.98, 0.245]], k.P('oak', '#d8b283', { rough: 0.7 }), { sides: 14, per: 2 }); k.turned([[0, 0], [0.013, 0.056]], k.P('plain', c, { rough: 0.5 }), { sides: 10, per: 1 }); k.turned([[r * 1.04, 1.88], [r * 1.06, 2.0]], k.P('plain', '#c9cccf', { rough: 0.25, metal: 0.85 }), { sides: 16, per: 1 }); k.turned([[r, 2.0], [r, 2.1], [r * 0.7, 2.14], [0, 2.15]], k.P('plain', '#e59aa6', { rough: 0.8 }), { sides: 16, per: 1 }) }), this.skin); m.castShadow = true; m.visible = false; m.layers.enable(2); m.rotation.order = 'YXZ'; group.add(m); return m }); this.lines(); const self = this
    this.acts = [
      { id: 'paint', say: 'Throw paint', at: [7.9, 1.2, -4.6], far: 1.7, wide: 0.75, also: [[8.15, 1.45, -5.4]], to: { x: 7.3, z: -3.35, turn: 2.79 }, does: p => this.throw(p), they: [[7.7, -4.4, 0.6], [8.6, -4.7, 0.6]] },
      { id: 'pen', get say() { return self.pen ? 'Put the pencil back' : 'Take a giant pencil' }, get at() { const { me } = s.game; return self.pen ? [me.pos.x, 1.2, me.pos.z] : [11.3, 0.9, 1.4] }, get bias() { return self.pen ? 0.9 : 0 }, get to() { return self.pen ? null : { x: 10.8, z: 1.4, turn: PI / 2 } }, far: 1.5, wide: 0.9, also: [[12.5, 2.4, 1.35], [12.5, 0.9, 1.9]], run: me => this.take(me) },
      { id: 'duck', say: 'Tell the duck about it', at: [DUCK[0], 1.1, DUCK[2]], far: 1.3, wide: 0.5, to: { x: 7.12, z: -3.72, turn: -1.5 }, does: p => this.tell(p), they: [6.25, -5.05, 0.6] }
    ]
  }
  // ---- paint. It hits, it runs down, and after a dozen it is art
  throw(p) {
    if (this.next_ > this.t) return; this.next_ = this.t + 0.42; const i = floor(random() * INKS.length), turn = p.you ? this.s.game.me.turn : p.turn, u = 0.14 + random() * 0.72, v = 0.12 + random() * 0.66, x = (u - 0.5) * EASEL.w, y = (0.5 - v) * EASEL.h, { turn: a } = EASEL, z = 0.03 - y * 0.155
    const to = [EASEL.x + x * cos(a) + z * sin(a), EASEL.y + y, EASEL.z - x * sin(a) + z * cos(a)]; this.does(p, 'throw', 0.75, { mood: 'joy', speed: 1.7, loop: false }); if (p.you) this.gaze.to([7.75, 1.2, -4.9], { a: -0.12, b: 0.17, r: 5.0, lens: 34, wide: 1.2, long: 3.2 })
    this.fly(`blob${i}`, [p.at.x + sin(turn) * 0.5, 1.15, p.at.z + cos(turn) * 0.5], to, { high: 0.32, long: 0.34, wait: 0.2, spin: 8, then: () => this.hit(p, i, u, v, to) }); this.sound(0.06, 0, (n, b, t) => n.hiss(b, t + 0.2, 0.3, 0.6, 800, 0.8, 'bandpass', 2.2))
  }
  hit(p, i, u, v, at) {
    if (this.count >= 34) { this.marks = []; this.count = 0 } const R = (a, b) => a + (b - a) * random(), m = { u, v, c: INKS[i], r: R(0.075, 0.15), edge: Array.from({ length: 15 }, () => R(0.72, 1.22)), drops: Array.from({ length: 13 }, () => [R(0, PI * 2), R(1.25, 2.7), R(0.05, 0.2)]), runs: Array.from({ length: 1 + floor(random() * 3) }, () => [R(-0.6, 0.6), R(0.12, 0.42), R(0.07, 0.13)]) }; this.marks.push(m); this.count++; this.wetness = 1.1; this.k0 = this.marks.length - 1
    this.burst(at[0], at[1], at[2] + 0.06, { kind: 'spark', n: 16, fast: 1.3, up: 0.9, wide: 1, long: 0.55, colours: [INKS[i]], size: 0.055, fall: 7 }); this.sound(0.13, 0.1, (n, b, t) => { n.hiss(b, t, 0.09, 0.9, 520, 0.7, 'bandpass', 0.5); n.tone(b, 'sine', 210, t, 0.12, 0.8, { slide: 0.4 }); n.hiss(b, t + 0.05, 0.2, 0.25, 1900, 0.8, 'bandpass', 0.5) })
    if (this.count % 9 === 0) this.after(0.7, () => { this.say(p, this.next('art', ['Final. Final 2. Final 3.', 'I call it "Merge conflict".', 'Can you make the logo bigger?', 'Modern. Do not refactor.']), { long: 3.2 }); this.body(p)?.feel('joy', 2.5) })
  }
  draw() {
    this.canvas.show((c, W, H) => this.marks.forEach((m, j) => {
      const k = j < this.k0 ? 1 : 1 - max(0, this.wetness) / 1.1, x = m.u * W, y = m.v * H, r = m.r * W; c.fillStyle = m.c; c.beginPath(); const n = m.edge.length, at = i => { const a = i / n * PI * 2, q = r * m.edge[(i + n) % n]; return [x + cos(a) * q, y + sin(a) * q] }; for (let i = 0; i < n; i++) { const [ax, ay] = at(i), [bx, by] = at(i + 1); if (!i) c.moveTo((ax + bx) / 2, (ay + by) / 2); const [dx, dy] = at(i + 2); c.quadraticCurveTo(bx, by, (bx + dx) / 2, (by + dy) / 2) } c.fill()
      for (const [a, far, big] of m.drops) { c.beginPath(); c.ellipse(x + cos(a) * r * far, y + sin(a) * r * far, r * big * 1.5, r * big, a, 0, 7); c.fill() } for (const [o, long, w] of m.runs) { const l = long * H * (1 - (1 - k) ** 2), px = x + o * r; c.fillRect(px - w * r, y, w * r * 2, l + r * 0.5); c.beginPath(); c.arc(px, y + l + r * 0.5, w * r * 1.35, 0, 7); c.fill() } c.fillStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.ellipse(x - r * 0.28, y - r * 0.34, r * 0.3, r * 0.14, -0.6, 0, 7); c.fill()
    }))
  }
  // ---- the pencil. As long as one has it, one draws wherever one walks
  lines() {
    const g = new T.InstancedBufferGeometry(), add = (name, n) => { const a = new T.InstancedBufferAttribute(new Float32Array(MOST * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a }; g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.ends = add('ends', 4); this.dye = add('dye', 3); g.instanceCount = 0; this.drawn = 0
    const m = over({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), q = attribute('ends', 'vec4'), a = q.xy, b = q.zw, d = b.sub(a), l = length(d).max(0.0001), n = d.div(l), p = positionGeometry, along = p.x.mul(l.mul(0.5).add(WIDE * 1.5)), side = p.z.mul(WIDE * 1.5), at = a.add(b).mul(0.5).add(n.mul(along)).add(vec2(n.y.negate(), n.x).mul(side)); m.positionNode = vec3(at.x, 0.014, at.y)
    const here = varying(at), A = varying(a), D = varying(b.sub(a)), pa = here.sub(A), far = length(pa.sub(D.mul(dot(pa, D).div(dot(D, D).max(1e-8)).clamp()))), chalk = mx_noise_float(vec3(here.mul(21), 1)).mul(0.5).add(0.5), body = smoothstep(WIDE * 0.55, WIDE, far.add(chalk.mul(WIDE * 0.4))).oneMinus()
    m.fragmentNode = laid(this.s.light, attribute('dye', 'vec3').mul(this.s.light.air(positionWorld.add(vec3(0, 0.55, 0)), vec3(0, 1, 0))), body.mul(0.94)); const o = this.trail = mesh(g, m, 2); o.frustumCulled = false; this.group.add(o)
  }
  line(x, z, X, Z) { const i = this.drawn++ % MOST; this.ends.setXYZW(i, x, z, X, Z); this.dye.setXYZ(i, ...hex(INKS[this.pen.i])); this.ends.needsUpdate = this.dye.needsUpdate = true; this.trail.geometry.instanceCount = min(MOST, this.drawn) }
  take(me) {
    if (this.pen) { this.put(); return } this.ink = ((this.ink ?? floor(random() * INKS.length)) + 1) % INKS.length; this.pen = { i: this.ink, at: null, up: 1 }; me.robot.play('cheer', { loop: false, then: 'idle', again: true }); me.busy = 0.7; me.feel('joy', 3); this.sound(0.1, 0.2, (n, b, t) => { n.tone(b, 'triangle', 330, t, 0.09, 0.6); n.tone(b, 'triangle', 495, t + 0.08, 0.14, 0.6); n.hiss(b, t, 0.18, 0.4, 1500, 0.7, 'bandpass', 1.8) }); this.after(0.8, () => this.say(this.s.people.mine, this.next('pen', ['Walk, and it draws.', 'Now I am a cursor.', 'No undo.']), { long: 2.8 }))
  }
  put() { this.pens[this.pen.i].visible = false; this.pen = null; this.sound(0.08, 0.2, (n, b, t) => { n.tone(b, 'triangle', 440, t, 0.08, 0.6); n.tone(b, 'triangle', 294, t + 0.09, 0.14, 0.6) }) }
  write(dt) {
    const { me } = this.s.game, { pen } = this; if (!pen) return; if (me.floor !== this.q.f || !['walk', 'path', 'trip'].includes(me.mode) || me.mode === 'trip' && me.rides) { this.put(); return }
    // the tip is before you at the right, the other end leans back over your shoulder
    pen.up = max(0, pen.up - dt * 2.2); const jump = max(pen.up * 0.5, me.jump + me.up > 0.05 ? me.jump + me.up : 0), a = me.turn, tip = [me.pos.x + sin(a) * 0.52 - cos(a) * 0.4, me.pos.z + cos(a) * 0.52 + sin(a) * 0.4], m = this.pens[pen.i]; m.visible = true; m.position.set(tip[0], jump, tip[1]); m.rotation.set(-0.36 + 0.03 * sin(this.t * 9) * min(1, me.real ?? 0), a, -0.1)
    if (jump > 0.03) { pen.at = null; return } pen.at ??= tip; const [x, z] = pen.at, d = hypot(tip[0] - x, tip[1] - z); if (d > 1.2) { pen.at = tip; return } if (d > 0.05) { this.line(x, z, ...tip); pen.at = tip; if ((this.scratch = (this.scratch ?? 0) + d) > 0.3) { this.scratch = 0; this.sound(0.035, 0.1, (n, b, t) => n.hiss(b, t, 0.13, 0.5, 2100 + 500 * random(), 1.2)) } }
  }
  // ---- it says nothing. That is what it is for
  tell(p) {
    if (this.told > this.t) return; this.told = this.t + 6; const [a, b] = this.next('duck', [['So first I add one, and...', '...oh. Found it. Thanks!'], ['It works for everybody but me.', '...oh. The cable.'], ['The loop ends when... wait.', '...it never ends. Thanks!'], ['I changed nothing!', '...except this one line.']]); this.does(p, 'talk', 3.4, { mood: 'thinking' }); if (p.you) this.gaze.to([6.75, 0.95, -3.7], { a: 0.12, b: 0.16, r: 4.4, lens: 34, wide: 1.2, long: 5.6 }); this.after(0.3, () => this.say(p, a, { tone: 'calm', long: 2.9 }))
    this.after(2.5, () => { this.sound(0.12, 0.1, (n, b, t) => { for (const w of [0, 0.2]) { n.tone(b, 'square', 780, t + w, 0.1, 0.35, { slide: 1.25 }); n.tone(b, 'sawtooth', 1560, t + w, 0.08, 0.1, { slide: 1.2 }) } }); this.burst(DUCK[0], 1.55, DUCK[2], { kind: 'heart', n: 5, fast: 0.4, up: 0.9, wide: 0.7, long: 1.2, colours: ['#ffd23f', '#ff9a86'], size: 0.13, fall: 0 }) }); this.after(3.4, () => { this.say(p, b, { long: 2.8 }); this.does(p, 'cheer', 1.2, { mood: 'joy' }) })
  }
  update(dt) { super.update(dt); this.gaze.step(dt); this.write(dt); if (this.wetness > 0) { this.wetness -= dt; if ((this.wait_ = (this.wait_ ?? 0) + 1) % 2 === 0 || this.wetness <= 0) this.draw() } }
}
void atan2; void ceil; void exp; void clamp; void CUP
