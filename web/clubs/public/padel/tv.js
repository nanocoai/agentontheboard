// SPDX-License-Identifier: Apache-2.0
// The cameras of the club's match: which of them is on the air, and how whoever holds it follows the ball. The order is made from the clips
// alone, so everybody sees the same pictures: mostly the high camera behind the court, now and then one from the corner, from the post of
// the net or over a shoulder; a great point gets its last ball from close by, and a game a look at those who won it.
import * as T from 'three/webgpu'
import { FIRST } from './scenes.js'
import { clamp, mix } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, abs, atan, exp, max, sin, tan } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k))
const wider = (fov, aspect, made) => 2 * atan(tan(fov * PI / 360) * max(1, made / aspect)) * 180 / PI // a narrower window than the picture was made for shows more above and below, never less at the sides

// o: { x, z: the ball, softly; p: the one it is about, softly; t: seconds of this shot; tall; aspect; side: 1 | -1; pair: [two places] }
const CAMS = {
  // behind the end, high, with a long lens: everything at once
  main: o => o.tall ? { at: [o.x * 0.3, 10.2, 15.9], to: [o.x * 0.42, 0, -0.25], fov: 60 } : { at: [o.x * 0.22, 7.6, 20], to: [o.x * 0.34, 0.25, -0.95 + o.z * 0.07], fov: wider(27, o.aspect, 1.62) },
  // ... from so far away that nobody leaves the picture of a camera that does not move
  whole: o => o.tall ? { at: [0, 15.6, 23], to: [0, 0, -0.4], fov: 60 } : CAMS.main(o),
  // the corner of the hall, on a slow crane
  corner: o => { const s = o.side; return o.tall ? { at: [s * (5.6 - o.t * 0.16), 8.4, 14.6], to: [s * 0.1 + o.x * 0.4, 0.1, 0.2 + o.z * 0.1], fov: 60 } : { at: [s * (7.3 - o.t * 0.22), 6.3 + o.t * 0.05, 13.4], to: [-s * 0.3 + o.x * 0.3, 0.35, -0.9 + o.z * 0.12], fov: wider(37, o.aspect, 1.62) } },
  // close to whoever has the ball next. On our side of the net over the shoulder and running along, on the other side from the front: so one
  // always looks to where the tail is, and the evening behind it
  low: o => {
    const { p } = o, d = o.side; if (p.team < 0) return { at: [clamp(p.x * 0.5 + d * 1.1, -4.3, 4.3), 1.34, p.z + 3.9 - o.t * 0.12], to: [mix(p.x, o.x, 0.12), 1.06 + p.y * 0.5, p.z], fov: o.tall ? 58 : wider(40, o.aspect, 1.5), wall: true, hand: 0.5, lens: 3.8, soft: 0.14 }
    return { at: [clamp(p.x * 0.86 + d * (o.tall ? 0.5 : 0.95), -4.3, 4.3), 1.62, p.z + 3.25], to: [o.tall ? p.x * 0.94 : mix(p.x, o.x, 0.3) - d * 0.3, 1.05, p.z - 4.4], fov: o.tall ? 68 : wider(47, o.aspect, 1.5), wall: p.z < 6.7, hand: 0.5, lens: 3.4, soft: 0.12 }
  },
  // on the post of the net: the ball flies past one's head
  net: o => { const s = o.side; return { at: [s * 4.72, 1.42, 1.15], to: [o.x * 0.5 - s * 0.6, 0.95, clamp(o.z * 0.5, -4.5, 0) - 2.4], fov: o.tall ? 78 : 58, wall: true, hand: 0.35, lens: 5 } },
  // straight from above: a picture of lines and light
  top: o => ({ at: [0.02, 18.6 - o.t * 0.25, 0.5], to: [0, 0, 0], fov: o.tall ? 60 : 62, wall: true }),
  // the whole club on its whale
  wide: o => ({ at: [30 - o.t * 0.9, 13.6 - o.t * 0.3, 44 - o.t * 0.7], to: [0, o.tall ? -1 : -1.6, 0], fov: o.tall ? 62 : 38, wall: true, out: true }),
  // along the four who stand in a row: they have just come in
  row: o => { const u = clamp(o.t / 1.6), k = mix(u, u * u * (3 - 2 * u), 0.6), x = mix(-1, 1, k) * (o.tall ? 1.9 : 1.05); return { at: [x * 1.06, 1.2, 1.45 + (o.tall ? 3.1 : 3.2)], to: [x, o.tall ? 1.0 : 0.98, 1.45], fov: o.tall ? 50 : wider(39, o.aspect, 1.5), hand: 0.3, lens: 3, soft: 0.14 } },
  // ... all four at once, for a camera that stands still
  four: o => ({ at: [0, 1.5, o.tall ? 9.4 : 7.4], to: [0, 0.96, 1.45], fov: o.tall ? 60 : wider(40, o.aspect, 1.5) }),
  // on the net, along it: behind the post they pass each other
  post: o => ({ at: [1.3 + o.t * 0.18, 1.22, 0.02], to: [6, 0.98, 0], fov: o.tall ? 62 : 41, wall: true, hand: 0.35, lens: 4.6, soft: 0.1 }),
  // the winners, with everybody who is glad behind them
  glory: o => { const a = mix(-0.42, 0.3, clamp(o.t / 4.2)), far = o.tall ? 4.8 : 5.2; return { at: [Math.sin(a) * far, 0.72 + o.t * 0.12, 2.3 + Math.cos(a) * far], to: [0, 1.08, 2.2], fov: o.tall ? 62 : wider(36, o.aspect, 1.4), wall: true, hand: 0.5, lens: far, soft: 0.1 } },
  // the two who won, from the front (scenes.js turns them to us)
  pair: o => { const [a, b] = o.pair, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, w = max(1, abs(a.x - b.x) + abs(a.z - b.z) * 0.6), far = (o.tall ? 3.3 : 2.65) + w * 0.45; return { at: [clamp(x + o.side * (1.0 - o.t * 0.16), -4.6, 4.6), 1.2 + o.t * 0.05, z + far], to: [x, 0.98, z], fov: o.tall ? 54 : 40, wall: z + far < 9.9, hand: 0.4, lens: far, soft: 0.16 } }
}

// for whoever asked for less motion: only cameras that see everything from where they stand
const QUIET = { main: 'whole', corner: 'whole', low: 'whole', net: 'whole', post: 'whole', row: 'four' }
const SCENES = { row: [[0, 'wide'], [FIRST, 'row']], ends: [[0, 'post']], glory: [[0, 'glory']], cup: [[0, 'cup']] }, NAMED = new Set(['main', 'whole', 'corner', 'row', 'four', 'pair', 'glory', 'cup'])
export class Tv {
  constructor(s, watch) { Object.assign(this, { s, watch, first: null, list: [], on: null, ball: V(), who: { x: 0, y: 0, z: 0, team: 1 } }) }
  // the look with which one came: the first camera takes it over softly
  from(o) { this.first = this.s.place.still ? null : { ...o, t: 0, long: 0.95 } }
  stop() { const { s } = this; this.first = this.on = null; this.list = []; s.behind(false, true); if (s.isOutside) s.outside(false) }

  // ---- the running order of a scene: [{ t: from this second of the match, cam, who, side }]
  plan(scene, c, from) {
    if (scene) return SCENES[scene].map(([t, cam]) => ({ t: from + t, cam, who: 0, side: 1 }))
    const { clips } = this.watch, l = [], n = c.i, next = clips.list[n + 1], { told } = c, last = clips.time(c, told.hits.at(-1)), { by, how } = told.o, won = how === 'error' ? by < 2 ? 2 : 0 : by < 2 ? 0 : 2, seed = Math.imul(clips.seed ^ n * 7919, 0x2C1B3C6D) >>> 0, side = seed & 16 ? 1 : -1, first = clips.list[n - 1]?.kind !== 'point', add = (t, cam, who = by, d = side) => l.push({ t, cam, who, side: d })
    // which one for the rally: a game begins behind the server; a quick exchange at the net from its post; else mostly the one that sees all
    const r = seed % 100, close = told.hits.length > 3 && told.close; add(c.start, c.first === 0 && first && !c.great ? 'low' : close && r < 60 ? 'net' : r < 20 && !this.odd(n - 1) ? 'corner' : r > 94 ? 'top' : 'main', c.first === 0 ? told.o.serve : by); if (l[0].cam === 'low') add(clips.time(c, told.hits[0]) + 0.5, 'main')
    if (c.great) { add(last - 0.55, 'low', by); const wide = clips.time(c, told.hits.at(-1) + 25); if (c.end - wide > 0.5) add(wide, 'main') } const joy = c.end + (c.great ? 0.35 : 0.42); if (next?.kind !== 'point') clips.ends(n) || add(joy, 'pair', won); else if (c.great) add(joy, 'pair', won); return l
  }
  // was there another camera than the usual one just before?
  odd(n) { return ((Math.imul(this.watch.clips.seed ^ n * 7919, 0x2C1B3C6D) >>> 0) % 100) < 20 }
  cut(scene, clip, from, sharp) { this.list = this.plan(scene, clip, from); if (this.s.place.still) this.list = this.list.map(o => ({ ...o, cam: QUIET[o.cam] ?? o.cam })).filter((o, i, l) => o.cam !== l[i - 1]?.cam); this.on = null; if (sharp) this.first = null }
  // are the names over the heads? Not where one is so close that one sees who it is, and not where they would hide the ball
  get names() { return NAMED.has(this.on?.cam) && !this.first }

  // ---- once a frame
  look(real, v) {
    const { s, watch, list } = this, m = s.match, b = m.ball, { t } = watch, aspect = v.camera.aspect; let on = list[0]; for (const o of list) if (o.t <= t) on = o; if (!on) return
    const fresh = on !== this.on, who = m.players[on.who] ?? m.players[0], pair = m.players.filter(p => p.team === who.team), q = this.who; this.on = on; const shot = Math.max(0, t - on.t)
    // whoever holds the camera is a little behind the ball, and never looks where it lies when it is dead
    const k = fresh ? 1e9 : 1; this.ball.x = near(this.ball.x, clamp(b.x, -4.6, 4.6), 3.2, real * k); this.ball.z = near(this.ball.z, clamp(b.z, -9, 9), 2.8, real * k); q.team = who.team; q.x = near(q.x, who.x, 5, real * k); q.y = near(q.y, who.y * 0.8, 6, real * k); q.z = near(q.z, who.z, 5, real * k)
    // with less motion it stands where it stood when its shot began, a little way into the shot, and lets the ball go by
    const { still } = s.place; if (fresh) this.pair = pair.map(p => ({ x: p.x, z: p.z }))
    const o = on.cam === 'cup' ? this.cup() : CAMS[on.cam]({ x: still ? 0 : this.ball.x, z: still ? 0 : this.ball.z, p: q, t: still ? 1.8 : shot, tall: aspect < 0.86, aspect, side: on.side, pair: still ? this.pair : pair }), at = V(...o.at), to = V(...o.to); let { fov } = o; const { roll = 0 } = o; if (fresh) { s.behind(!!o.wall, true); if (!!o.out !== !!s.isOutside) s.outside(!!o.out) }
    if (o.hand && !still) { const h = o.hand, a = s.time0; at.x += sin(a * 1.3) * 0.02 * h; at.y += sin(a * 1.7 + 1) * 0.02 * h; to.x += sin(a * 1.1 + 2) * 0.03 * h; to.y += sin(a * 1.9) * 0.025 * h }
    if (this.first) { const f = this.first; f.t += real; const u = clamp(f.t / f.long), e = u * u * u * (u * (u * 6 - 15) + 10); at.lerpVectors(f.at, at, e); to.lerpVectors(f.to, to, e); fov = mix(f.fov, fov, e); if (u >= 1) this.first = null }
    v.at.copy(at); v.to.copy(to); v.fov = fov; v.roll = roll; const cut = fresh && !this.first; v.go(real, 0); if (cut) v.cut(); if (o.own) return; s.lens(o.lens ?? at.distanceTo(V(this.ball.x, 0.8, this.ball.z))); if (o.soft) s.picture.blur.value = o.soft
  }
  // round the cup goes the same eye as in a game (podium.js), which looks after the lens too
  cup() { const { story, view } = this.s, o = story.round(this.s.place.still ? 20 : 14 + story.u); return { at: o.at.toArray(), to: o.to.toArray(), fov: view.camera.aspect < 0.8 ? o.fov * 1.45 : o.fov, roll: o.roll, own: true } }
}
