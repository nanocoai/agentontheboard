// SPDX-License-Identifier: Apache-2.0
// The light of the disco ball: soft dots of many colours that wander over everything around the open middle, over floors, rails,
// walls and people. The ball itself hangs under the dome (upgrades.js); so that every floor has its share, each one is lit as if
// the ball hung a floor and a half over it. A dot is where a little mirror sends the light: a row of them goes around the ball at
// every height, and because the tower is round they glide along its rings.
//   dots(P, N) → light that comes on top of the light of a place (for light.party, see light.js and tower.js)
//   disco.power, disco.turn                    how bright, and how far the ball has turned (upgrades.js sets them)
import { Fn, If, acos, atan, dot, float, floor, fract, length, max, mix, sin, smoothstep, sqrt, step, vec2, vec3 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { CEIL, FH, VOID } from './plan.js'
export const disco = { power: uniform(0), turn: uniform(0) }
const HIGH = 7.2, WIDE = 0.082, TAU = Math.PI * 2
export const dots = (P, N) => Fn(() => {
  const out = vec3(0).toVar(), y = P.y.sub(floor(P.y.div(FH).add(0.17)).mul(FH)), r = sqrt(dot(P.xz, P.xz).max(1e-4)), down = float(HIGH).sub(y), gap = r.mul(HIGH - CEIL).div(down)
  // only what the ball can see through the opening in the floor above
  If(disco.power.greaterThan(0.002).and(gap.lessThan(VOID + 0.15)), () => {
    const l = sqrt(r.mul(r).add(down.mul(down))), th = acos(down.div(l).clamp(-1, 1)), row = floor(th.div(WIDE)), mid = row.add(0.5).mul(WIDE), many = max(floor(sin(mid).mul(TAU / (WIDE * 1.18))), 1), round = atan(P.z, P.x).add(disco.turn).add(row.mul(2.39996)).div(TAU).mul(many), col = floor(fract(round.div(many)).mul(many))
    const h = fract(sin(row.mul(12.9898).add(col.mul(78.233))).mul(43758.5453)), g = fract(h.mul(57.31)), f = fract(g.mul(91.7)), e = vec2(fract(round).sub(0.5).mul(sin(mid)).mul(TAU).div(many), th.sub(mid)).div(WIDE).add(vec2(g, f).sub(0.5).mul(0.42)), size = f.mul(0.09).add(0.2), spot = smoothstep(size, size.mul(0.55), length(e)).mul(step(0.38, h))
    // most are white and warm, some have the colour of a lamp
    const hue = mix(mix(vec3(1, 0.9, 0.74), vec3(1, 0.36, 0.62), step(0.45, g)), mix(vec3(0.3, 0.8, 1), vec3(0.66, 0.42, 1), step(0.86, g)), step(0.72, g)), L = vec3(P.x, down.negate(), P.z).div(l.negate())
    out.assign(hue.mul(spot).mul(dot(N, L).clamp()).mul(smoothstep(VOID + 0.15, VOID - 0.35, gap)).mul(disco.power))
  })
  return out
})()
