// SPDX-License-Identifier: Apache-2.0
// The bodies of the six robots, measured, and how the things one wears sit on them. All in metres, in the frame of a robot that
// stands at 0, 0, 0 and looks to +z. (wear.js puts the things on; items.js makes the straps, which are cut for each body.)
// ---- outlines: half widths to the side, and to the back, at heights from 0.45 m, every 5 cm (without ears, knobs and feelers)
const BODY = {
  'bot-mint': [[0.48, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.484, 0.482, 0.469, 0.437, 0.348, 0.02, 0.02], [0.34, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.343, 0.342, 0.329, 0.296, 0.207, 0.02, 0.02], 6],
  'bot-blue': [[0.301, 0.332, 0.353, 0.367, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.371, 0.362, 0.345, 0.32, 0.284, 0.232, 0.15, 0.019], [0.301, 0.332, 0.353, 0.367, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.373, 0.371, 0.362, 0.345, 0.32, 0.284, 0.232, 0.15, 0.019], 2],
  'bot-gold': [[0.52, 0.534, 0.541, 0.545, 0.547, 0.548, 0.548, 0.547, 0.546, 0.544, 0.539, 0.53, 0.53, 0.48, 0.41, 0.334, 0.228, 0.02, 0.02, 0.02, 0.02, 0.02], [0.426, 0.438, 0.444, 0.447, 0.449, 0.449, 0.449, 0.449, 0.448, 0.446, 0.442, 0.434, 0.435, 0.394, 0.336, 0.274, 0.187, 0.02, 0.02, 0.02, 0.02, 0.02], 2],
  'bot-violet': [[0.407, 0.44, 0.465, 0.483, 0.494, 0.501, 0.503, 0.502, 0.497, 0.488, 0.476, 0.462, 0.444, 0.424, 0.4, 0.374, 0.344, 0.31, 0.271, 0.225, 0.167, 0.073], [0.35, 0.379, 0.4, 0.415, 0.425, 0.431, 0.433, 0.432, 0.427, 0.42, 0.41, 0.397, 0.382, 0.365, 0.345, 0.322, 0.296, 0.267, 0.234, 0.194, 0.144, 0.064], 2],
  'bot-coral': [[0.562, 0.558, 0.552, 0.546, 0.538, 0.53, 0.521, 0.512, 0.502, 0.491, 0.481, 0.47, 0.459, 0.445, 0.422, 0.401, 0.377, 0.345, 0.302, 0.233, 0.061, 0.02], [0.495, 0.491, 0.486, 0.48, 0.473, 0.466, 0.459, 0.45, 0.442, 0.432, 0.422, 0.411, 0.4, 0.388, 0.371, 0.353, 0.331, 0.304, 0.266, 0.205, 0.055, 0.02], 2],
  'bot-sky': [[0.367, 0.418, 0.458, 0.51, 0.514, 0.533, 0.547, 0.556, 0.56, 0.56, 0.555, 0.553, 0.552, 0.513, 0.488, 0.456, 0.416, 0.364, 0.296, 0.194, 0.02, 0.02], [0.331, 0.376, 0.412, 0.459, 0.463, 0.48, 0.492, 0.5, 0.504, 0.504, 0.5, 0.491, 0.479, 0.461, 0.439, 0.41, 0.374, 0.328, 0.266, 0.175, 0.02, 0.02], 2]
}
const { sin, cos, abs, min, max, floor, hypot, pow, sign, atan2, PI } = Math, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => min(b, max(a, v))
const at = (l, y) => { const f = clamp((y - 0.45) / 0.05, 0, l.length - 1.001), i = floor(f); return mix(l[i], l[i + 1], f - i) }
// how wide a body is at a height: [to the side, to the back]
export const wide = (id, y) => [at(BODY[id][0], y), at(BODY[id][1], y)]
// a place on the body: the way round (0 the middle of the back, PI / 2 the left side, PI the face), the height
export function skinAt(id, round, y, off = 0) { const [a, b] = wide(id, y), n = BODY[id][2], s = sin(round), c = cos(round), r = pow(pow(abs(s) / a, n) + pow(abs(c) / b, n), -1 / n) + off; return [s * r, y, -c * r] }
// ---- hats with an opening: how wide it is inside and how far below the anchor
export const HAT = { cap: [0.236, 0.15], beanie: [0.243, 0.165], crown: [0.194, 0.08], 'top-hat': [0.19, 0.082], 'wizard-hat': [0.2, 0.108], 'chef-hat': [0.196, 0.0875], 'propeller-cap': [0.226, 0.12], 'cowboy-hat': [0.202, 0.108], 'viking-helmet': [0.236, 0.135], halo: [0.178, 0.07], 'party-hat': [0.125, 0.035] }
// how each sits on each head: [height of its rim, how tall it is, tipped back, tipped to the side, [its width by hand]]. The coral one
// has headphones of its own: a cap goes under their band, a crown and a tall hat rest on it. The violet one has a feeler left and right:
// a small top hat stands between them, through all other hats they come out (rings of brass, see wear.js)
export const FIT = {
  'bot-mint': { cap: [1.392, 1.3, 0.08, 0, [1.75, 1.25]], beanie: [1.388, 1.2, 0.08, 0, [1.7, 1.17]], crown: [1.394, 1.35, 0.05, 0.1, [1.7, 1.2]], 'top-hat': [1.415, 1.3, 0.03, 0.1, [1.45, 1.25]], 'wizard-hat': [1.405, 1.3, 0.02, 0, [1.55, 1.2]] },
  'bot-blue': { cap: [1.27, 1.35, 0.1], beanie: [1.26, 1.25, 0.12], crown: [1.38, 1.35, 0.06, 0.1], 'top-hat': [1.36, 1.25, 0.06, 0.12], 'wizard-hat': [1.35, 1.35, 0.08] },
  'bot-gold': { cap: [1.15, 1.35, 0.1], beanie: [1.13, 1.25, 0.12], crown: [1.21, 1.3, 0.06, 0.1], 'top-hat': [1.2, 1.25, 0.06, 0.12], 'wizard-hat': [1.18, 1.35, 0.08] },
  'bot-violet': { cap: [1.27, 1.35, 0.1], beanie: [1.26, 1.25, 0.12], crown: [1.38, 1.35, 0.06], 'top-hat': [1.445, 1.15, 0.04, 0, [0.86, 0.86]], 'wizard-hat': [1.34, 1.35, 0.08] },
  'bot-coral': { cap: [1.25, 1.2, 0.1, 0, [1.66, 1.47]], beanie: [1.24, 1.12, 0.12, 0, [1.63, 1.46]], crown: [1.46, 1.35, 0.06, 0.05, [1.55, 1.32]], 'top-hat': [1.462, 1.3, 0.06, 0.06, [1.6, 1.45]], 'wizard-hat': [1.462, 1.35, 0.08, 0, [1.52, 1.4]] },
  'bot-sky': { cap: [1.24, 1.35, 0.1], beanie: [1.23, 1.25, 0.12], crown: [1.33, 1.35, 0.06, 0.1], 'top-hat': [1.32, 1.25, 0.06, 0.12], 'wizard-hat': [1.3, 1.35, 0.08] }
}
// The hats that came later sit like an older one: [like which, times as tall, how much higher]; the width follows from the two openings.
// So they fit every head that one of the older hats fits, a head of a pack too. A small paper cone sits up where the head is as narrow as it is
const LATER = { 'chef-hat': ['crown', 0.92, -0.01], 'propeller-cap': ['cap', 1.02, 0.045], 'cowboy-hat': ['wizard-hat', 0.95, 0], 'viking-helmet': ['beanie', 1.08, 0.015], halo: ['crown', 1, 0.02] }
export const topOf = id => { let y = 1.52; while (y > 0.8 && wide(id, y)[0] < 0.12) y -= 0.01; return y }
export function sits(id, name) {
  const own = FIT[id]; if (!own || own[name]) return own?.[name]
  if (name === 'party-hat') { let y = topOf(id); while (y > 0.8 && wide(id, y)[1] < 0.15) y -= 0.005; return own[name] = [max(y, (own.crown?.[0] ?? 0) + 0.005), 1.25, 0.03, 0.16, [1.35, 1.35]] }
  const [like, tall, up] = LATER[name] ?? [], f = own[like]; if (!f) return; const k = HAT[like][0] / HAT[name][0]; return own[name] = [f[0] + up, f[1] * tall, f[2], f[3], f[4]?.map(v => v * k)]
}
// the lines of the feelers, from the head to the ball at the end
export const FEELERS = { 'bot-violet': [-1, 1].map(s => [[0.088, 1.43, 0], [0.121, 1.53, 0], [0.15, 1.585, -0.004], [0.187, 1.635, -0.01], [0.254, 1.7, -0.019]].map(([x, y, z]) => [x * s, y, z])), 'bot-sky': [[[0, 1.44, 0], [-0.0055, 1.53, 0], [-0.0165, 1.585, 0], [-0.038, 1.635, 0], [-0.085, 1.69, 0], [-0.212, 1.745, 0]]] }
// headphones: [half the distance of the cups, their height, height of the band inside, size of a cup, how wide the band is]
export const PHONES = { 'bot-mint': [0.548, 1.05, 1.41, 1.25, 1.3], 'bot-blue': [0.374, 1.0, 1.485, 1.2, 1.3], 'bot-gold': [0.545, 0.86, 1.265, 1.25, 1.3], 'bot-violet': [0.465, 1.0, 1.51, 1.25, 1.3], 'bot-coral': [0.55, 1.06, 1.585, 1.7, 1.6], 'bot-sky': [0.6, 1.0, 1.455, 1.3, 1.3] }
// shades: [height of the eyes, where the face is, size, times as wide, times as high]
export const SHADES = { 'bot-mint': [0.978, 0.425, 1.6, 1.05, 1.25], 'bot-blue': [1.045, 0.392, 1.42, 1, 1.35], 'bot-gold': [0.842, 0.469, 1.6, 1.05, 1.2], 'bot-violet': [0.998, 0.422, 1.6, 1.05, 1.25], 'bot-coral': [0.943, 0.445, 1.55, 1.05, 1.3], 'bot-sky': [0.998, 0.513, 1.7, 1.05, 1.2] }
// backs: [height of the shoulders, size of a pack, how far a cape leans out over a round back]
export const BACK = { 'bot-mint': [1.12, 1.35, 0.03], 'bot-blue': [1.12, 1.2, 0.03], 'bot-gold': [1.0, 1.35, 0.06], 'bot-violet': [1.08, 1.3, 0.2], 'bot-coral': [1.02, 1.35, 0.16], 'bot-sky': [1.06, 1.4, 0.14] }
// capes: [half its length around the shoulders, the flat part of the back, how round it is from there (1 / radius), half its width at the hem, how long]
export const CAPE = { 'bot-mint': [0.569, 0.338, 5.4, 0.66, 1.04], 'bot-blue': [0.521, 0, 2.4, 0.6, 1.04], 'bot-gold': [0.732, 0.038, 1.8, 0.74, 0.92], 'bot-violet': [0.608, 0.013, 2.1, 0.68, 1.0], 'bot-coral': [0.637, 0.013, 2.0, 0.76, 0.94], 'bot-sky': [0.748, 0.013, 1.7, 0.74, 0.98] }
// ---- the straps of a pack: a band around each arm, cut for one body. Corners for items.js: { pos, nrm, idx }
export function straps(id, fine = 1) {
  const [y0, k] = BACK[id], pos = [], nrm = [], idx = [], N = 34 * fine | 0, W = 0.034, H = 0.013, root = 0.13 * k, base = atan2(root, wide(id, y0)[1]), low = y0 - 0.4 * k, P = [[base, y0 - 0.02], [0.62, y0 - 0.035], [1.05, 0.955], [PI / 2, 0.922], [1.92, 0.88], [2.09, 0.8], [2.09, 0.71], [1.93, 0.635], [PI / 2, 0.6], [1.05, mix(0.6, low, 0.5)], [atan2(root * 1.15, wide(id, low)[1]), low]]
  const line = t => { const f = t * (P.length - 1), i = min(P.length - 2, floor(f)), u = f - i, p = j => P[clamp(j, 0, P.length - 1)], c = a => { const [q, r, s, v] = [p(i - 1)[a], p(i)[a], p(i + 1)[a], p(i + 2)[a]]; return 0.5 * (2 * r + (s - q) * u + (2 * q - 5 * r + 4 * s - v) * u * u + (3 * r - q - 3 * s + v) * u * u * u) }; return skinAt(id, c(0), c(1), 0.002) }
  const sub = (a, b) => a.map((v, i) => v - b[i]), unit = v => { const l = hypot(...v) || 1; return v.map(x => x / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  // the outline of the band: flat on the body, soft edges outside
  const ring = [[-1, 0, -0.9, 0.1], [-0.94, 0.7, -0.8, 0.6], [-0.7, 1, -0.2, 1], [0.7, 1, 0.2, 1], [0.94, 0.7, 0.8, 0.6], [1, 0, 0.9, 0.1]]
  for (const s of [1, -1]) { const from = pos.length / 3; for (let i = 0; i <= N; i++) { const t = i / N, p = line(t), d = unit(sub(line(min(1, t + 0.012)), line(max(0, t - 0.012)))), a = atan2(p[0], -p[2]), e = 0.02, up = unit(sub(skinAt(id, a, p[1] + e), skinAt(id, a, p[1] - e))), out = unit(cross(sub(skinAt(id, a + e, p[1]), skinAt(id, a - e, p[1])), up)).map(v => -v), n = out[0] * p[0] + out[2] * p[2] < 0 ? out.map(v => -v) : out, b = unit(cross(n, d)); for (const [x, h, nx, nh] of ring) { const q = p.map((v, k) => v + b[k] * x * W + n[k] * h * H), m = unit(n.map((v, k) => v * nh + b[k] * nx)); pos.push(q[0] * s, q[1], q[2]); nrm.push(m[0] * s, m[1], m[2]) } } const R = ring.length; for (let i = 0; i < N; i++) for (let j = 0; j < R - 1; j++) { const a = from + i * R + j, b = a + 1, c = a + R, d = c + 1; s > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c) } }
  return { pos, nrm, idx }
}
// ---- more bodies than the six: characters of a pack, measured when they are packed (web/tools/cast.mjs), join while the office is open
/** Is this body known? Whoever is not wears nothing. */
export const fits = id => !!BODY[id]
/** The one of the six that comes nearest: its cape and its straps fit too. */
export const kin = id => LIKE[id] ?? id
const LIKE = {}
// (only what it has: whoever goes through these tables finds no empty places. An own 3D model wears hats and nothing else)
export function shape(id, { body, hats, phones, shades, back, like = 'bot-mint' }) { for (const [all, one] of [[BODY, body], [FIT, hats], [PHONES, phones], [SHADES, shades], [BACK, back], [LIKE, like]]) if (one) all[id] = one; else delete all[id] }
/** Nobody has this body any more. */
export function unshape(id) { for (const all of [BODY, FIT, PHONES, SHADES, BACK, LIKE]) delete all[id] }
export { mix, clamp }
