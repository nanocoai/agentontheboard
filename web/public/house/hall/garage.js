// SPDX-License-Identifier: Apache-2.0
// The garage: one gets into the racer and starts its engine, and the old computer answers. (The room: tools/house/rooms/garage.js)
import { Dust, rnd } from '../dust.js'
import { Gaze, mesh, screen, shape } from './kit.js'
import { Arc, Beam, Room, land } from './play.js'
const { PI, exp, floor, hypot, max, min, random, sin, cos } = Math, wrap = a => a - floor(a / (PI * 2) + 0.5) * PI * 2, CAR = [12.62, 1.35], SEAT = [12.6, 0.62, 0.98], PC = [9.443, 1.285, -4.155]
// what one types, and what it says to that
const TALK = [['whoami', 'Good question.'], ['git blame', 'It was you.'], ['npm start', 'Works on my machine.'], ['make coffee', 'No rule to make coffee.'], ['sudo make coffee', 'Okay.'], ['exit vim', 'Nice try.'], ['deploy', 'It is Friday.'], ['fix bug', 'Which one of the 31?'], ['ping hugo', 'Request timed out.'], ['ls docs', '0 files'], ['undo 2019', 'Permission denied.'], ['rm -rf /', 'No.']]
export class Hall extends Room {
  constructor(s, q, group) {
    super(s, q, group); this.gaze = new Gaze(this); this.heat = 0; this.gas = 0; this.lit = 0; this.dust = new Dust(s); group.add(this.dust.mesh); this.beam = new Beam(this, [-0.31, 0.31].map(x => [CAR[0] + x + 0.1, 0.78, CAR[1] + 1.76]), { long: 4.6, wide: [0.11, 0.62], colour: [1, 0.93, 0.74] })
    // its pipes: what comes out of them one sees
    const pipes = mesh(shape(k => { const c = k.P('plain', '#c9cccf', { rough: 0.18, metal: 0.9 }); for (const e of [-1, 1]) { k.tube([[e * 0.5, 0.62, 0.95], [e * 0.6, 0.5, 0.7], [e * 0.63, 0.44, 0.3], [e * 0.64, 0.44, -0.2], [e * 0.72, 0.46, -0.42], [e * 0.86, 0.48, -0.5]], 0.055, c, { sides: 12, smoothBy: 5 }); k.at({ p: [e * 0.87, 0.48, -0.505], rz: e * PI / 2, ry: e * 0.5 }, () => k.turned([[0.03, 0.0], [0.062, 0.005], [0.066, -0.02], [0.056, -0.03]], c, { sides: 14, per: 1 })) } }), this.skin); pipes.position.set(CAR[0], 0, CAR[1]); pipes.rotation.y = 0.06; pipes.castShadow = true; pipes.layers.enable(2); group.add(pipes)
    const o = this.tube = screen(s.light, 0.36, 0.27, { W: 360, H: 270, glow: 1.7 }); o.position.set(...PC); o.rotation.y = -0.5; group.add(o); this.lines = ['READY.']; this.draw()
    this.acts = [
      { id: 'drive', say: 'Get into the racer', at: [11.7, 0.8, 1.25], far: 1.45, wide: 0.9, also: [[...SEAT.slice(0, 1), 1.0, 1.0], [12.62, 0.8, 2.6]], to: { x: 11.02, z: 1.2, turn: PI / 2 }, again: me => { if (!(me.how instanceof Drive)) return false; me.how.press(me); return true }, run: me => me.play(new Arc(me, SEAT, { high: 0.75, then: () => me.play(new Drive(this, me)) })) },
      { id: 'type', say: 'Ask the old computer', at: [PC[0], 1.0, PC[2]], far: 1.5, wide: 0.55, to: { x: 8.66, z: -3.72, turn: 1.95 }, does: p => this.type(p), they: [9.2, -3.1, 0.7] }
    ]
  }
  // ---- the old computer
  draw(cursor = true) { this.tube.show((c, W, H) => { c.fillStyle = '#062012'; c.fillRect(0, 0, W, H); c.font = '600 27px ui-monospace, Menlo, Consolas, monospace'; c.textBaseline = 'top'; const l = this.lines.slice(-7); l.forEach((t, i) => { c.fillStyle = t.startsWith('>') ? '#8dffa8' : '#d8ffd0'; c.fillText(t + (cursor && i === l.length - 1 ? '\u2588' : ''), 14, 14 + i * 35, W - 28) }); c.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < H; y += 6) c.fillRect(0, y, W, 2) }) }
  type(p) {
    if (this.busy > this.t) return; const [say, back] = this.next('talk', TALK), each = 0.075, long = say.length * each; this.busy = this.t + long + 2.4; this.does(p, 'stype', long + 1.1, { mood: 'thinking', speed: 1.3 }); if (p.you) this.gaze.to([PC[0] - 0.05, PC[1] - 0.06, PC[2]], { a: 0.12, b: 0.2, r: 2.5, lens: 30, wide: 1.1, long: long + 3.4 }); this.lines.push('> ')
    for (let i = 0; i < say.length; i++) this.after(0.45 + i * each, () => { this.lines[this.lines.length - 1] = `> ${say.slice(0, i + 1)}`; this.draw(); this.sound(0.05, 0.3, (n, b, t) => { n.hiss(b, t, 0.014, 0.8, 1700 + 900 * random(), 1.6); n.tone(b, 'square', 170 + 60 * random(), t, 0.02, 0.2) }) })
    this.after(0.45 + long + 0.5, () => { this.lines.push(back, '> '); this.lines = this.lines.slice(-8); this.draw(); this.sound(0.06, 0.3, (n, b, t) => { for (const [i, hz] of [620, 930].entries()) n.tone(b, 'square', hz, t + i * 0.09, 0.07, 0.35) }); this.body(p)?.feel(random() < 0.5 ? 'joy' : 'surprised', 2) })
  }
  // ---- the racer: every press of the key more gas. After three it bangs
  rev(me) {
    if (this.gas > 0.55) return; this.gas = 1; this.heat += 1; const bang = this.heat >= 3, k = min(3, this.heat); me.robot.hop(-0.4); me.feel(bang ? 'surprised' : 'joy', 2)
    this.sound(0.2, 0.35, (n, b, t) => { for (const [hz, a] of [[46, 0.5], [69, 0.4], [92, 0.3], [139, 0.16]]) n.tone(b, 'sawtooth', hz * (1 + k * 0.12), t, 0.95, a * 0.5, { slide: 2.1 + k * 0.2, attack: 0.05 }); n.hiss(b, t, 0.9, 0.35, 320 + k * 90, 0.7, 'bandpass', 1.9); if (bang) { n.hiss(b, t + 0.8, 0.28, 1, 240, 0.6, 'lowpass', 0.4); n.tone(b, 'sine', 90, t + 0.8, 0.3, 1, { slide: 0.4 }) } }, 0.5)
    for (let i = 0; i < 7 + k * 3; i++) this.after(0.05 + i * 0.05, () => this.puff(0.8 + k * 0.25)); if (!bang) return; this.heat = 0
    this.after(0.8, () => { for (const e of [-1, 1]) for (const r of [0.1, 0.35, 0.65]) this.burst(CAR[0] + e * (0.9 + r), 0.48, CAR[1] - 0.52 - r * 0.4, { kind: 'spark', n: 22, fast: 1.5 - r, up: 0.8, wide: 0.6, long: 0.4 + r * 0.4, colours: ['#fff3c4', '#ffb43a', '#ff6a2a', '#ff8a3a'], size: 0.17 - r * 0.1, fall: 0.4, drag: 2.5 }); for (let i = 0; i < 14; i++) this.puff(1.6); if (!this.calm) this.s.smacks.kick = 0.9; this.gasp(CAR[0], 0.8, CAR[1], { words: ['I am on a call!', 'It only needs one more wheel.', 'Is that the build?', 'Smells like production.'].sort(() => random() - 0.5) }) })
    this.after(1.7, () => { if (me.how instanceof Drive) this.say(this.s.people.mine, this.next('drive', ['From 0 to 0 in 3 seconds.', 'New record: 0 km/h.', 'Fast. We did not move, but fast.']), { long: 3.2 }) })
  }
  puff(k = 1) { const e = rnd() < 0.62 ? -1 : 1, v = (1.3 + rnd() * 0.6) * k; this.dust.add({ x: CAR[0] + e * 0.92, y: 0.48, z: CAR[1] - 0.55, vx: e * v, vy: 0.2 + rnd() * 0.55, vz: -0.5 * v * rnd(), from: 0.16, to: 0.75 * k + rnd() * 0.5, long: 1.6 + rnd() * 1.3, thick: 0.72, drag: 1.6, floor: 0 }) }
  update(dt, camera) {
    super.update(dt); const { me } = this.s.game, drives = me.mode === 'play' && me.how instanceof Drive && me.floor === this.q.f; this.gaze.step(dt); this.gas = max(0, this.gas - dt * 1.1); if (!drives) this.heat = 0
    this.lit += ((drives ? 1 : 0) - this.lit) * (1 - exp(-dt * 5)); const day = min(1, this.s.light.sun.value.x / 5.1); this.beam.shine(this.lit * (0.62 - 0.3 * day) * (1 + 0.4 * this.gas), [0.06, -0.04, 1], camera)
    // it runs: a puff now and then, and it trembles
    if (drives) { if ((this.putt = (this.putt ?? 0) - dt) < 0) { this.putt = 0.115 - 0.05 * this.gas; this.sound(0.05, 0.35, (n, b, t) => { n.tone(b, 'sawtooth', 52 + 60 * this.gas + 4 * random(), t, 0.075, 0.6, { slide: 0.8 }); n.hiss(b, t, 0.04, 0.3, 260, 0.8) }, 0.25); if (random() < 0.16) this.puff(0.55) } }
    if ((this.blink = (this.blink ?? 0) + dt) > 0.55 && !(this.busy > this.t)) { this.blink = 0; this.shows = !this.shows; this.draw(this.shows) } this.dust.tone.value.setScalar(0.3 + 0.28 * day); this.dust.update(dt, camera)
  }
}
/** You, behind its wheel: the key gives gas, and as soon as one wants to walk one climbs out. */
class Drive {
  constructor(hall, me) { Object.assign(this, { hall, t: 0, out: 0, say: 'Give it gas' }); me.turn = 0.06; me.feel('joy', 3); hall.sound(0.12, 0.35, (n, b, t) => { for (let i = 0; i < 4; i++) n.tone(b, 'sawtooth', 60 + i * 3, t + i * 0.12, 0.09, 0.5, { slide: 0.7 }) }) }
  press(me) { this.hall.rev(me) }
  step(dt, me, go) {
    this.t += dt; this.out = hypot(...go) > 0.5 ? this.out + dt : 0; const { hall } = this, { gas } = hall; if (this.out > 0.16) { me.robot.group.rotation.order = 'XYZ'; me.play(new Arc(me, [11.0, 0, 1.2], { high: 0.55, then: () => land(me, 11.0, 1.2) })); return }
    me.pos.set(SEAT[0], me.floor * me.house.rise, SEAT[2]); me.turn += wrap(0.06 - me.turn) * (1 - exp(-dt * 9)); me.speed = me.real = 0; if (me.busy > 0) me.busy -= dt; else me.robot.play('sit', { fade: 0.2 }); const k = hall.calm ? 0 : 0.004 + 0.012 * gas; me.show(me.pos.y + SEAT[1] + k * sin(this.t * 61)); me.robot.tiltTo = k * 2 * sin(this.t * 47)
  }
}
