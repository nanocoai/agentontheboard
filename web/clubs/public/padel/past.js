// SPDX-License-Identifier: Apache-2.0
// The eye flies past the people, never through them: a head right before it fills the whole picture. Its way is a bow, a line that is drawn
// to one point beside it (over). Of a few bows, higher ones and ones to the side, the eye takes the one that leaves most room round everybody.
const { hypot, max } = Math
const FREE = 1.35, BODY = 0.7, TALL = 1.9, STEPS = 24 // farther than this nobody is in the way; nearer than this one is inside; over this height one is above the heads
const UP = [0, 1, 2, 3, 4], SIDE = [0, 1.5, -1.5, 3, -3, 4.5, -4.5]
// how much is in the way of the eye from a over o to b: 0 nothing, more than 1: it goes through somebody
export function crowded(a, o, b, bodies) {
  let most = 0, sum = 0
  for (let i = 0; i <= STEPS; i++) {
    const k = i / STEPS, p = a.map((v, j) => v * (1 - k) * (1 - k) + 2 * o[j] * k * (1 - k) + b[j] * k * k); let worst = 0
    for (const q of bodies) { const d = hypot(p[0] - q.x, p[2] - q.z), over = p[1] - q.y - TALL; if (d < FREE && over < 0.5) worst = max(worst, (FREE - d) / (FREE - BODY) * (over > 0 ? 1 - over * 2 : 1)) }
    most = max(most, worst); sum += worst
  }
  return most + sum / STEPS
}
// where the way from a to b is drawn to, or null: it is free, straight on
export function past(a, b, bodies) {
  const mid = a.map((v, i) => (v + b[i]) / 2), dx = b[0] - a[0], dz = b[2] - a[2], d = hypot(dx, dz) || 1, straight = crowded(a, mid, b, bodies); if (straight < 0.3) return null
  let best = null, least = straight * 3
  for (const up of UP) for (const side of SIDE) { const o = [mid[0] - dz / d * side, mid[1] + up, mid[2] + dx / d * side], c = crowded(a, o, b, bodies) * 3 + hypot(up, side) * 0.12; if (c < least) { least = c; best = o } }
  return best
}
