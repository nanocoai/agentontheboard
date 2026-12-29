// SPDX-License-Identifier: Apache-2.0
// What is of gold: the great cup that comes out of the middle of the ring on Cup Night, the whistle that calls it, and the coins of the
// gift. All of it is turned and bent here, no file is loaded.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { moved, solid } from './wild.js'
const { PI, cos, sin } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), fine = phone ? 0.5 : 1, n = k => Math.round(k * fine)
const GOLD = ['#ffcf58', { metal: 0.9, rough: 0.13, coat: 1, glow: 0.05 }], DEEP = ['#e79a2c', { metal: 0.85, rough: 0.24, coat: 1, glow: 0.03 }], SHINE = ['#ffe08a', { glow: 1.5 }]
const lathe = (list, k = 72, soft = 90) => new T.LatheGeometry(soft ? new T.SplineCurve(list.map(q => new T.Vector2(...q))).getPoints(n(soft)) : list.map(q => new T.Vector2(...q)), n(k)), tube = (list, r, k = 40, closed = false) => new T.TubeGeometry(new T.CatmullRomCurve3(list.map(q => V(...q)), closed), n(k), r, n(14), closed), hoop = (r, t, y, k = 80) => moved(new T.TorusGeometry(r, t, n(12), n(k)), 0, y, 0, PI / 2), ball = (r, x = 0, y = 0, z = 0, k = 28) => moved(new T.SphereGeometry(r, n(k), n(k * 0.7)), x, y, z)
// The cup of the ring: a bowl on a slender foot, two ears, a belt of stones in the colours of both teams, and over it a ball with a ring
// round it, which is the club's own world. About 3.4 m high; its middle lies in the middle.
export function cup(hues) {
  const bowl = [[0.13, 1.02], [0.34, 1.1], [0.62, 1.28], [0.82, 1.58], [0.9, 1.95], [0.95, 2.18], [1.04, 2.32], [1.06, 2.36], [1.0, 2.37], [0.93, 2.2], [0.84, 1.92], [0.72, 1.6], [0.5, 1.36], [0.001, 1.24]], foot = [[0.001, 0], [0.66, 0], [0.7, 0.05], [0.66, 0.11], [0.52, 0.16], [0.4, 0.27], [0.24, 0.42], [0.13, 0.58], [0.11, 0.7]], stem = [[0.11, 0.7], [0.19, 0.76], [0.23, 0.84], [0.19, 0.92], [0.1, 0.97], [0.12, 1.03]]
  const ear = s => [[s * 0.8, 1.5, 0], [s * 1.12, 1.46, 0], [s * 1.36, 1.66, 0], [s * 1.4, 1.95, 0], [s * 1.22, 2.16, 0], [s * 1.0, 2.14, 0]], curl = s => [[s * 1.36, 1.66, 0], [s * 1.5, 1.52, 0], [s * 1.46, 1.38, 0], [s * 1.35, 1.42, 0]], stones = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [ball(0.055, cos(a) * 0.905, 1.9, sin(a) * 0.905, 14), hues[i % 2], { glow: 1.1, coat: 1, rough: 0.12 }] })
  const parts = [[lathe(bowl), ...GOLD], [lathe(foot, 72, 60), ...GOLD], [lathe(stem, 48, 50), ...DEEP], [hoop(0.67, 0.028, 0.055), ...DEEP], [hoop(0.885, 0.018, 1.8), ...DEEP], [hoop(0.925, 0.018, 2.0), ...DEEP], [moved(new T.CircleGeometry(0.86, n(48)), 0, 2.02, 0, -PI / 2), '#ffd98a', { glow: 1.15 }], ...[1, -1].flatMap(s => [[tube(ear(s), 0.055), ...GOLD], [tube(curl(s), 0.034, 20), ...GOLD], [ball(0.075, s * 1.35, 1.42, 0, 16), ...DEEP]]), ...stones]
  return solid(parts.map(([g, c, o]) => [moved(g, 0, -1.45, 0), c, o]))
}
// what stands over the bowl and turns by itself
export function star() { return solid([[ball(0.36), '#ffcf58', { metal: 0.8, rough: 0.12, coat: 1, glow: 0.3 }], [moved(new T.TorusGeometry(0.62, 0.045, n(14), n(90)), 0, 0, 0, PI / 2), ...SHINE], [moved(new T.TorusGeometry(0.74, 0.02, n(10), n(90)), 0, 0, 0, PI / 2), ...GOLD]]) }
// the whistle, 1.9 m long. It looks to -x, one blows from there
export function whistle(hues) {
  const R0 = 0.46, wide = 0.52, drum = moved(new T.CylinderGeometry(R0, R0, wide, n(64), 1, true), 0, 0, 0, PI / 2), lids = [1, -1].flatMap(s => [[moved(lathe([[0.001, 0.045], [0.2, 0.04], [0.38, 0.02], [R0, -0.01]], 64, 20), 0, 0, s * wide / 2, s * PI / 2), ...GOLD], [moved(new T.TorusGeometry(R0, 0.03, n(12), n(64)), 0, 0, s * wide / 2), ...DEEP], [moved(new T.TorusGeometry(0.2, 0.014, n(8), n(48)), 0, 0, s * (wide / 2 + 0.04)), ...DEEP]])
  const mouth = new T.Shape(); mouth.moveTo(0.05, 0.46); mouth.lineTo(-1.18, 0.46); mouth.quadraticCurveTo(-1.26, 0.45, -1.26, 0.38); mouth.lineTo(-1.24, 0.2); mouth.quadraticCurveTo(-1.22, 0.14, -1.12, 0.13); mouth.lineTo(-0.36, 0.02); mouth.lineTo(0.05, 0.02); mouth.closePath(); const beak = new T.ExtrudeGeometry(mouth, { depth: wide - 0.08, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: phone ? 2 : 4, curveSegments: n(8) })
  return solid([[drum, ...GOLD], ...lids, [moved(beak, 0, 0, -wide / 2 + 0.04), ...GOLD], [moved(new T.BoxGeometry(0.3, 0.05, wide - 0.12), 0.02, 0.485, 0, 0, 0, -0.16), '#2b1a05', { rough: 0.6 }], [ball(0.13, 0.12, 0.35, 0.03, 20), hues[0], { glow: 0.5, coat: 1 }], [moved(new T.TorusGeometry(0.13, 0.028, n(10), n(32)), 0.56, -0.12, 0), ...DEEP],
    ...[0, 1].map(i => [tube([[0.6, -0.24, 0], [0.7 + i * 0.12, -0.62, 0.06 - i * 0.12], [0.62 + i * 0.2, -1.0, i * 0.1], [0.74 + i * 0.18, -1.36, 0.05]], 0.03, 30), hues[i], { glow: 0.6, rough: 0.6 }])])
}
// a coin of the club, as large as a face, so that one sees it fly
export function coin() { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, r = i % 2 ? 0.045 : 0.105; s[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r) } s.closePath(); const face = new T.ExtrudeGeometry(s, { depth: 0.058, bevelEnabled: false }); return solid([[moved(new T.CylinderGeometry(0.165, 0.165, 0.036, n(44)), 0, 0, 0, PI / 2), '#ffb52e', { metal: 0.6, rough: 0.2, coat: 1, glow: 0.25 }], [new T.TorusGeometry(0.16, 0.021, n(10), n(44)), '#ffcf5a', { metal: 0.55, rough: 0.18, coat: 1, glow: 0.3 }], [moved(face, 0, 0, -0.029), '#fff0b0', { glow: 0.7, rough: 0.3 }]]) }
