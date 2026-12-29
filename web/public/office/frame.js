// SPDX-License-Identifier: Apache-2.0
// The edges of the picture: what happens to signs and to people that are cut by them.
const { abs, hypot, max, min, sign } = Math, smooth = t => t * t * (3 - 2 * t)
// A sign whose robot stands in the picture is in it as a whole: how far it moves to the side for that. at: where its middle is,
// half: half as wide as it is, edge: half as wide as the picture (0 is the middle of the picture)
export const inside = (at, half, edge) => { const out = abs(at) + half - edge * 0.98; return out > 0 ? -sign(at) * min(out, abs(at)) : 0 }
// ... and how much of it stays when its robot leaves the picture (1: all of it)
export const leaves = (at, edge) => 1 - smooth(max(0, min(1, (abs(at) - edge) / (edge * 0.12))))
// Is somebody at x y z near the eye and cut by the side or the lower edge of the picture, so that one sees only a round back in the
// corner? again: it was so just now, then it is so a little longer (nobody comes and goes in turns)
export function cornered(camera, x, y, z, again = false) {
  const c = camera.position, e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements, k = again ? 1.1 : 1; x -= c.x; y -= c.y; z -= c.z
  const deep = -(x * e[8] + y * e[9] + z * e[10]); return hypot(x, y, z) < 2.6 * k && deep > 0 && (abs(x * e[0] + y * e[1] + z * e[2]) * p[0] > 0.8 / k * deep || (x * e[4] + y * e[5] + z * e[6]) * p[5] < -0.8 / k * deep)
}
