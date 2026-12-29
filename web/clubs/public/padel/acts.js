// SPDX-License-Identifier: Apache-2.0
// What somebody does at the court while nobody plays: small scenes for one robot (member.js). Each has
//   begin(m)            once
//   run(m, t, dt)       before the body moves; false: it is over
//   hands(m, t, dt)     after the body moved: arms that reach for something
//   end(m)
import * as T from 'three/webgpu'
import { reach } from './cast.js'
import { clamp, mix, smooth } from '../play/padel.js'
const { PI, abs, floor, max, min, random, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), G = 9.8, R = (a, b) => a + (b - a) * random()
const p = V(), q = V(), X = V(), Y = V(), Z = V(), M = new T.Matrix4(), qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion()
// a place in front of the robot (x to its left, y up, z ahead, in its own metres) and a way there, in the world
const at = (m, x, y, z, out = V()) => m.b.group.localToWorld(out.set(x, y, z)), way = (m, x, y, z, out = V()) => out.set(x, y, z).transformDirection(m.b.group.matrixWorld)
// the racket (a robot of the club holds it in the left hand, club/things-fit.js): where its handle ends, and where its face looks
function racket(m, ahead, face, much) { const c = m.b.bone.hand; Y.copy(ahead).normalize(); X.crossVectors(Y, face).normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); qa.setFromRotationMatrix(M); c.parent.getWorldQuaternion(qb).invert(); c.quaternion.slerp(qb.multiply(qa), much); c.updateWorldMatrix(false, true) }
// the upper body bends: ahead, to the side (both in radians)
export const bend = (m, ahead, side) => { const { body } = m.b.bone; qc.setFromEuler(new T.Euler(ahead, 0, side)); body.quaternion.premultiply(qc); body.updateWorldMatrix(false, true) }
const arm = (m, right, x, y, z, much, out) => { const { bone } = m.b; reach(...(right ? [bone.cardS, bone.cardE, bone.cards] : [bone.armS, bone.armE, bone.hand]), at(m, x, y, z), way(m, ...(out ?? [right ? -1 : 1, -0.3, -0.4]), q), much, 1.25) }
const ease = (t, long, a = 0.35) => smooth(0, a, t) * (1 - smooth(long - a, long, t))

// how far it turns to show its back, and for the look over its shoulder; when it looks, when it comes home, and how long all of it takes; how high it hops
export const BACK = { behind: 2.9, over: 2.05, look: 1.5, home: 2.75, long: 3.4, hop: 0.1 }
const up = m => { m.leap(BACK.hop); m.swish() }, down = m => m.home.step(m, 1), BEATS = [[0.02, up], [0.32, down], [BACK.look + 0.1, m => m.b.feel('wink', 1.1)], [BACK.home + 0.02, up], [BACK.home + 0.32, down]]

export const ACTS = {
  // a ball that hops on the racket. Every now and then a high one, and the eyes go after it
  bounce: {
    begin(m) { m.b.play('idle'); m.b.feel('focus'); m.long = R(9, 17); m.ball = { y: 0.02, v: 0, n: 0, hit: 0 }; m.ready = 0 },
    run(m, t, dt) { const o = m.ball, k = smooth(0.3, 0.7, t); m.show(o && t > 0.45 && t < m.long - 0.3); if (t > 0.6) { o.v -= G * dt; o.y += o.v * dt; o.hit = max(0, o.hit - dt * 7); if (o.y < 0 && o.v < 0) { o.n++; const high = o.n % 7 === 5; o.y = 0; o.v = t > m.long - 0.9 ? 0 : high ? 5.1 : R(2.7, 3.1); if (o.v) { o.hit = high ? 1.6 : 1; m.tick(high ? 1 : 0.5) } if (high) m.b.feel('wonder', 1.2) } } m.b.lookAt(m.balls ?? null); m.ready = k; return t < m.long },
    hands(m, t) {
      const o = m.ball, k = ease(t, m.long, 0.5), up = o.hit * 0.07 - 0.03 * smooth(0.5, 0, o.y) * (1 - o.hit); arm(m, false, 0.6, 0.72 + up, 0.3, k, [1, -0.5, -0.6]); racket(m, way(m, -0.2, 0.06, 1, p), way(m, 0, 1, -0.05, q), k); arm(m, true, -0.6, 0.62, 0.16, k * 0.7)
      m.b.bone.hand.localToWorld((m.balls ??= V()).set(0, 0.3, 0)); m.balls.y += 0.035 + o.y
    },
    end(m) { m.show(false); m.balls = null; m.b.feel('proud', 1.6) }
  },
  // up with both arms, to the left, to the right, and loose again
  stretch: {
    begin(m) { m.b.play('idle'); m.long = 6.4; m.b.feel('content') },
    run(m, t) { m.b.lookAt(null); if (t > 5.6 && m.b.now !== 'happy') m.b.feel('happy'); return t < m.long },
    hands(m, t) { const k = smooth(0.1, 0.9, t) * (1 - smooth(5.3, 6.1, t)), side = 0.34 * (smooth(1, 2, t) - 2 * smooth(2.8, 3.9, t) + smooth(4.7, 5.4, t)), wob = sin(t * 9) * 0.006; bend(m, -0.1 * k, side * k); const s = -side * 0.9; arm(m, true, -0.62 + s * 0.8, 1.36 + wob, 0.1, k, [-1, -0.2, 0.1]); arm(m, false, 0.62 + s * 0.8, 1.36 - wob, 0.1, k, [1, -0.2, 0.1]) }
  },
  // turns the hips with the arms wide
  twist: {
    begin(m) { m.b.play('idle'); m.long = 5.2; m.b.feel('happy') },
    run(m, t) { m.b.lookAt(null); m.sway = sin((t - 0.5) * 3.1) * 0.62 * ease(t, m.long, 0.6); return t < m.long },
    hands(m, t) { const k = ease(t, m.long, 0.6); arm(m, true, -0.62, 0.86, 0.05, k, [-0.2, -1, -0.3]); arm(m, false, 0.62, 0.86, 0.05, k, [0.2, -1, -0.3]) },
    end(m) { m.sway = 0 }
  },
  // a swing without a ball
  swing: { begin(m) { m.b.play('idle'); m.long = 4.6; m.b.feel('focus'); m.did = 0 }, run(m, t) { m.b.lookAt(null); const n = floor((t - 0.4) / 1.35); if (t > 0.4 && n >= m.did && m.did < 3) { m.did++; m.b.play('pong', { fade: 0.12, loop: false, then: 'idle', again: true }); m.swish() } return t < m.long } },
  // a word with somebody near. Both do it at the same time (home.js brings them together)
  talk: { begin(m) { m.b.play('talk', { fade: 0.3 }); m.long = R(8, 15); m.b.feel('happy') }, run(m, t) { const o = m.mate; if (!o || o.state !== 'here' || !m.talks(o)) return false; m.b.lookAt(o.head); if (floor(t / 2.6 + m.seed) !== m.word) { m.word = floor(t / 2.6 + m.seed); m.b.feel(['happy', 'joy', 'wonder', 'excited', 'wink', 'happy'][floor(random() * 6)], 1.8); m.b.play(m.word % 2 ? 'talk' : 'idle'); if (m.word % 2) m.babble() } return t < m.long }, end(m) { m.mate = null } },
  // the music is good
  dance: { begin(m) { m.b.play('dance'); m.long = R(4, 7); m.b.feel('joy') }, run(m, t) { m.b.lookAt(null); return t < m.long } },
  // looks at what goes on: the sea, the others, whoever looks at the picture
  look: { begin(m) { m.b.play('idle'); m.long = R(3, 6); m.b.feel(['happy', 'content', 'wonder'][floor(random() * 3)]) }, run(m, t) { if (floor(t / 1.9) !== m.word) { m.word = floor(t / 1.9); m.b.lookAt(m.home.something(m)) } return t < m.long }, end(m) { m.word = -1 } },
  // sees somebody and waves. My own robot looks back at me after a moment
  greet: { begin(m) { m.b.play('wave', { fade: 0.18, again: true }); m.long = 2.3; m.b.feel('joy', 2.2); m.b.hop(0.8) }, run(m, t) { m.b.lookAt(m.person.me && t > 1.2 ? m.home.eye : m.toward ?? m.home.eye); return t < m.long }, end(m) { m.toward = null } },
  // something far away: everybody turns their head
  gaze: { begin(m) { m.b.play('idle', { fade: 0.2 }); m.b.feel('wonder', 1.8); m.long = 1.7; m.b.hop(0.5) }, run(m, t) { m.b.lookAt(m.s.bell.at); return t < m.long } },
  // hands up, and hold on: the whale goes up like nothing one has ever sat on
  ride: { begin(m) { m.b.play('idle', { fade: 0.2 }); m.long = 9; m.b.feel(m.i % 3 === 1 ? 'surprised' : 'excited'); m.b.hop(0.6) }, run(m, t) { m.b.lookAt(null); if (floor(t / 1.3 + m.seed) !== m.word) { m.word = floor(t / 1.3 + m.seed); m.b.feel(['excited', 'joy', 'surprised', 'joy'][(m.word + m.i) % 4]) } m.sway = sin(t * 5 + m.i * 2) * 0.07; return t < m.long && (m.s.story.film || m.s.story.left > 0) }, hands(m, t) { const k = smooth(0, 0.45, t), w = side => sin(t * 11 + m.i * 2 + side) * 0.05; bend(m, -0.2 * k + sin(t * 9 + m.i) * 0.025, sin(t * 3.1 + m.i * 1.3) * 0.07); arm(m, true, -0.7 + w(1), 1.5 + w(2) * 0.6, 0.02, k, [-1, 0.1, 0.1]); arm(m, false, 0.7 + w(3), 1.5 + w(0) * 0.6, 0.02, k, [1, 0.1, 0.1]) }, end(m) { m.sway = 0 } },
  // coins come down: each hand takes the next one (rain.js)
  catch: { begin(m) { m.b.play('idle', { fade: 0.3 }); m.b.feel('wonder', 1.1); m.long = 6 }, run(m, t) { const { rain } = m.s.story, a = rain?.next(m, 1), b = rain?.next(m, -1), o = a && (!b || a.k > b.k) ? a : b; m.b.lookAt(o?.p ?? m.home.eye); if (t > 1.1 && m.b.now === 'wonder') m.b.feel('joy'); return t < m.long && !!rain?.on }, hands(m, t) { const { rain } = m.s.story; for (const side of [1, -1]) { const o = rain?.next(m, side), k = m['held' + side] = mix(m['held' + side] ?? 0, o?.k ?? 0, 0.3), p = m['to' + side] ??= V(); if (o) p.copy(o.p); arm(m, side < 0, side * 0.55, 0.95 + sin(t * 1.7 + side) * 0.06, 0.2, smooth(0, 0.6, t) * 0.75, [side, -0.4, -0.2]); if (k > 0.02) { const { bone } = m.b; reach(...(side < 0 ? [bone.cardS, bone.cardE, bone.cards] : [bone.armS, bone.armE, bone.hand]), p, way(m, side, -0.3, -0.4, q), k, 1.35) } } } },
  cheer: { begin(m) { m.b.play('cheer', { fade: 0.14, again: true }); m.long = R(1.8, 2.4); m.b.feel(['joy', 'excited', 'proud'][floor(random() * 3)], 2.2); m.b.hop(1); m.leaps = 0.1 }, run(m, t) { m.b.lookAt(m.toward ?? null); if (t > m.leaps && t < m.long - 0.5) { m.leaps = t + R(0.45, 0.7); m.leap(0.14 + random() * 0.14) } return t < m.long }, end(m) { m.toward = null } },
  // what sits on its back is not to be seen from the front: a hop and round, there it stands in the light; then a look over the shoulder, and round again. (The
  // racket goes round on the far side.) With less motion it stands turned, for as long as somebody looks at the thing (shop.js)
  back: {
    begin(m) { m.b.play('idle'); m.b.feel('proud'); m.long = m.s.place.still ? 1e9 : BACK.long; m.beat = 0 },
    run(m, t) {
      if (m.s.place.still) { m.round = BACK.behind; m.b.lookAt(null); return true } const { behind, over, look, home } = BACK; m.round = behind * smooth(0, 0.46, t) - (behind - over) * smooth(look, look + 0.4, t) - over * smooth(home, home + 0.44, t)
      m.sway = sin((t - 0.5) * 8.5) * 0.09 * smooth(0.45, 0.65, t) * (1 - smooth(1.1, 1.5, t)); m.b.lookAt(t > look ? m.home.eye : null)
      while (t > (BEATS[m.beat]?.[0] ?? Infinity)) BEATS[m.beat++][1](m); return t < m.long
    },
    end(m) { m.sway = 0; if (m.s.place.still) m.turn -= m.rounded; m.round = m.rounded = 0 }
  },
  // my own robot: it has eyes for me only
  attend: { begin(m) { m.b.play('idle'); m.long = 1e9; m.b.feel('happy') }, run(m, t) { m.b.lookAt(m.home.pointer); if (floor(t / 7) !== m.word) { m.word = floor(t / 7); if (t > 5) m.b.feel(['happy', 'content', 'wink', 'happy', 'excited'][floor(random() * 5)], 2.4) } return true } }
}
export { arm, at, racket, way, abs, clamp, min, mix, PI }
