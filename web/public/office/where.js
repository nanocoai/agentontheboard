// SPDX-License-Identifier: Apache-2.0
// From the frame of a room (its middle at the angle A, on a floor) to the standing building.
import * as T from 'three/webgpu'
import { FH, MID, SLIDE, gateAngle } from './plan.js'
export const inTower = (A, floor, x, y, z, out = new T.Vector3()) => { const c = Math.cos(A), s = Math.sin(A), w = z - MID; return out.set(w * c + x * s, y + floor * FH, -x * c + w * s) }
// a turn in the room (0 looks to the open middle, +z) as a turn of the world: there 0 looks to +z
export const turnInTower = (A, turn) => turn + Math.PI / 2 - A
// The pipe with the fuel (tank.js), beside the slide: s in floors. mouthAt: the mouth of the funnel of floor f, there the capsules go in
export const PIPE = { r: 1.72, wide: 0.235, inner: 0.205 }, DOOR = 0.645
export const pipeAngle = s => gateAngle(0) + Math.PI / 2 + s * SLIDE.turn
export const pipeAt = (s, out = new T.Vector3(), r = PIPE.r) => { const a = pipeAngle(s); return out.set(-Math.cos(a) * r, s * FH, -Math.sin(a) * r) }
export const mouthAt = (f, out = new T.Vector3(), more = 0.24) => { const s = f + DOOR, a = pipeAngle(s), q = PIPE.r + PIPE.wide - 0.03 + 0.8 * more; return out.set(-Math.cos(a) * q, s * FH + 0.6 * more, -Math.sin(a) * q) }
