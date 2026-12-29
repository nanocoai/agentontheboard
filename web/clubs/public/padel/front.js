// SPDX-License-Identifier: Apache-2.0
// From which side one looks at somebody at home. The eye goes round them until nobody else hides them: each of the others is a pillar as wide
// as a body with its arms, and what counts is how much of the one we look at it covers in the picture.
import { clamp } from '../play/padel.js'
const { abs, atan2, cos, hypot, max, min, sin } = Math, WIDE = 0.5, TALL = 1.55, LEGS = 0.35
// how much of whoever is at p is hidden from an eye there, from the knees up: 0 nothing, 1 all
export function hidden([x, y, z], p, others) {
  const dx = p.x - x, dz = p.z - z, far = hypot(dx, dz), ux = dx / far, uz = dz / far; let sum = 0
  for (const o of others) {
    const ox = o.x - x, oz = o.z - z, a = ox * ux + oz * uz; if (a < 0.15 || a > far - 0.1) continue // behind the eye, or behind them
    const k = far / a, c = (ox * uz - oz * ux) * k, w = WIDE * k, top = y + (o.y + TALL - y) * k; sum += max(0, min(WIDE, c + w) - max(-WIDE, c - w)) / WIDE / 2 * clamp((top - p.y - LEGS) / (TALL - LEGS))
  }
  return min(1, sum)
}
// The ways round somebody: [radians from where one would like to stand, how high the eye is over their feet]. At the court one likes to stand on
// the side of the picture. On the steps it is the court, and there a sleeping face is nicer a little from the side; over the heads of those
// who sit before them the eye is higher
const SIDES = [0.89, -0.89, 0.6, -0.6, 0.3, -0.3, 0], WAYS = { deck: [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4].map(a => [a, 1.42]), steps: [1.45, 2.3].flatMap(h => SIDES.map(a => [a, h])) }, LIKE = { deck: 0, steps: 0.6 }
// The glass and its steel: an eye close to it sees nothing else, and through it one sees less well
const inside = (x, z) => abs(x) < 5 && abs(z) < 10, walls = (x, z, p) => (abs(z) < 10.3 && abs(abs(x) - 5) < 0.3 || abs(x) < 5.3 && abs(abs(z) - 10) < 0.3 ? 0.6 : 0) + (inside(x, z) !== inside(p.x, p.z) ? 0.12 : 0)
// up: they sit on the steps. last: the way of the picture before; the eye stays there as long as one sees them well
export function front(p, up, others, last = -1) {
  const name = up ? 'steps' : 'deck', ways = WAYS[name], far = up ? 3.34 : 3.1, mid = up ? atan2(-p.x, 0) : atan2(-2.8 - p.x, 16.6 - p.z), eye = ([a, h]) => [p.x + sin(mid + a) * far, p.y + h, p.z + cos(mid + a) * far]
  const cost = way => { const at = eye(way); return hidden(at, p, others) * 2 + (up ? 0 : walls(at[0], at[2], p)) + abs(abs(way[0]) - LIKE[name]) * 0.16 + (way[1] - ways[0][1]) * 0.1 }
  let i = last; if (!ways[i] || hidden(eye(ways[i]), p, others) > 0.25) { let least = ways[i] ? cost(ways[i]) - 0.2 : Infinity; ways.forEach((way, k) => { const c = cost(way); if (c < least) { least = c; i = k } }) }
  return { way: i, name, at: eye(ways[i]), to: [p.x, p.y + (up ? 0.82 : 0.86), p.z], fov: 38, lens: far }
}
