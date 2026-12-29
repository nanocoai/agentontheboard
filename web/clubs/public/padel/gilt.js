// SPDX-License-Identifier: Apache-2.0
// Polished gold: the cup, the bell, a coin. Gold is contrast: a dark room in it, narrow bright windows that slide over it when it turns,
// and the sun round its edges.
import { abs, cameraPosition, dot, float, mix, normalize, pow, reflect, smoothstep, vec3 } from 'three/tsl'
export const GOLD = [1, 0.61, 0.17], BRASS = [0.98, 0.6, 0.22]
const lamp = (R, x, y, z, k) => pow(dot(R, normalize(vec3(x, y, z))).clamp(), k)
// what one sees in it at P, where its surface looks along N. rough: how soft its mirror is. open: false for small things, they do without the sky in it. dull: how much of it is colour and no mirror
export function gilt({ light, sky }, P, N, { hue = GOLD, rough = 0.1, open = true, dull = 0.16, air = light.air(P, N) } = {}) {
  const V = normalize(cameraPosition.sub(P)), R = reflect(V.negate(), N), f = pow(dot(N, V).clamp().oneMinus(), 4), seen = light.seen(P, R, float(rough)), room = seen.mul(seen).mul(0.7).add(seen.mul(0.28)), above = open ? sky.at(normalize(vec3(R.x, abs(R.y).add(0.03), R.z)), float(rough * 2)).mul(smoothstep(-0.15, 0.35, R.y)).mul(0.5) : vec3(0)
  const windows = vec3(1.7, 1.45, 1.12).mul(lamp(R, 0.42, 0.22, 0.88, 46).mul(2.6).add(lamp(R, -0.5, 0.3, 0.8, 70).mul(2.4)).add(lamp(R, 0.1, 0.75, 0.6, 26).mul(1.5)).add(lamp(R, -0.8, -0.05, 0.5, 60).mul(0.9))), sun = light.sun.mul(pow(dot(R, light.to).clamp(), 7)).mul(1.5), all = room.add(above)
  return { gold: mix(vec3(...hue), vec3(1, 0.9, 0.7), f).mul(all.add(windows).add(sun).add(air.mul(dull))), room: all, windows, air, f }
}
