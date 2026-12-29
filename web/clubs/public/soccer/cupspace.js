// SPDX-License-Identifier: Apache-2.0
// A Cup Night on its clock (seconds since the ring stopped turning), and the directions of the show in the middle of the ring: up is
// where up is at home, so that everybody who has just left the grass there still knows which way he looks.
import * as T from 'three/webgpu'
import { A0 } from './home.js'
const { PI, cos, max, min, sin } = Math
// COUNT: so long the light races round. FREE: everything lets go. GATHER: a light leaves every seat. GOLD: the cup is there. ROUND: the
// eye goes round it. COINS: the gift. BACK: the ring turns again. LAND: feet in the grass. LONG: the eye is at home
export const COUNT = 12, FREE = 0.5, GATHER = 6.6, GOLD = 9.8, ROUND = [10.4, 23.4], COINS = 18.6, BACK = 23.6, LAND = 26.4, LONG = 31
export const Q0 = { X: [cos(A0), sin(A0), 0], U: [-sin(A0), cos(A0), 0] }, UP = new T.Vector3(...Q0.U), ALONG = new T.Vector3(...Q0.X)
// x: along the ring at home, u: up from the axis, w: across. side: 1 or -1, on which side of the pitch home lies
export const at = (x, u, w, side, out = new T.Vector3()) => out.set(Q0.X[0] * x + Q0.U[0] * u, Q0.X[1] * x + Q0.U[1] * u, w * side)
export const soft = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10) }, mix = (a, b, k) => a + (b - a) * k
// where the eye is on its way round the cup: 0 on the far side of home, once round
export const angle = t => { const u = min(1, max(0, (t - ROUND[0]) / (ROUND[1] - ROUND[0]))); return PI * 2 * mix(u, u * u * (3 - 2 * u), 0.75) }
