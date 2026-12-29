// SPDX-License-Identifier: Apache-2.0
// Where every thing sits on every body. A thing is made once, for a body that does not exist; here each of its corners finds its
// place on a real one: a cap is pulled over the outline of the head, a shoe takes the length of the foot, a scarf goes around whatever
// is under the face. What is worn is laid on the standing robot (arms out) and hangs on its bones from then on.
//   places(body, id, thing) → [{ at: ([x, y, z], which part) → [x, y, z], bone, joint?: ([x, y, z], placed) → [[bone, weight] …], flip }]
//   lay(place, pos, nrm, part, order) → { pos, nrm }     all corners, and which way they look now
// The six club robots were measured by hand for the Tower (office/fit.js); the player measures itself.
import { BACK, FEELERS, FIT, HAT, PHONES, skinAt, wide } from '../office/fit.js'
import { BONE, TAU, clamp, faces, mix, smooth } from './things-body.js'
const { PI, abs, atan2, cos, hypot, max, min, sign, sin } = Math
export const EXTRA = ['hat', 'back1', 'back2', 'back3', 'wingR', 'wingL', 'flag', 'endR', 'endL'] // the bones that only things have: they swing (things.js)
export const player = id => id === 'player-bot'
// ---- how wide a body is in direction a (0: +z, a quarter turn: +x) at a height, without ears, knobs and feelers
export function skin(body, y, a) {
  if (!player(body.id)) { const p = skinAt(body.id, PI - a, y); return hypot(p[0], p[2]) }
  const r = body.skin(y, a), ear = y > 0.82 && y < 1.02 ? smooth((abs(sin(a)) - 0.955) / 0.02) : 0; return ear ? mix(r, min(r, 0.29), ear) : r
}
export const top = body => player(body.id) ? 1.2 : { 'bot-mint': 1.446, 'bot-blue': 1.5, 'bot-gold': 1.29, 'bot-violet': 1.557, 'bot-coral': 1.452, 'bot-sky': 1.446 }[body.id]
// a turn: tipped back, to the side
const tilt = (back, side = 0) => { const cb = cos(-back), sb = sin(-back), cs = cos(side), ss = sin(side); return ([x, y, z]) => { const x1 = x * cs - y * ss, y1 = x * ss + y * cs; return [x1, y1 * cb - z * sb, y1 * sb + z * cb] } }
// ---- hats. [height of the rim, how tall, tipped back, to the side, [its width by hand]]; how tall 0: until it rests on the head
const HATS = { ...FIT, 'bot-mint': { ...FIT['bot-mint'], crown: [1.414, 1.35, 0.04, 0.05, [1.32, 1.22]], 'top-hat': [1.408, 1.3, 0.03, 0.05, [1.45, 1.25]] }, 'player-bot': { cap: [1.072, 0, 0.17], beanie: [1.05, 0, 0.12], crown: [1.115, 1.12, 0.06, 0.09], 'top-hat': [1.122, 1.05, 0.06, 0.1], 'wizard-hat': [1.1, 1.12, 0.07] } }
const SOFT = { cap: 1, beanie: 1 }
function hat(body, id) {
  const [h0, deep] = HAT[id], [rim, tall0, back = 0, side = 0, own] = HATS[body.id][id], tall = tall0 || (top(body) - rim + 0.012) / deep, R = tilt(back, side), up = R([0, deep * tall, 0]), soft = SOFT[id] && !own, a0 = skin(body, rim, PI / 2) / h0, b0 = skin(body, rim, PI) / h0, wider = player(body.id) && !soft ? 1.045 : 1, kx = own?.[0] ?? a0 * wider, kz = own?.[1] ?? b0 * wider
  const at = p => {
    let [x, y, z] = p; if (soft) { // cloth follows the outline of the head all around its edge, further up it is round again
      const a = atan2(x, z), r = hypot(x, z), low = smooth((-y - 0.02) / (deep * 0.7)), k = mix(1 / hypot(sin(a) / kx, cos(a) / kz), skin(body, rim, a) / h0, low), out = max(r - h0 * 1.12, 0), R1 = (r - out) * k + out * mix(1, k, 0.5); x = sin(a) * R1; z = cos(a) * R1
    } else { x *= kx; z *= kz }
    const q = R([x, y * tall, z]); q[0] += up[0]; q[1] += rim + up[1]; q[2] += up[2]; return player(body.id) ? outside(body, q) : q
  }
  return [{ at, bone: 'hat' }]
}
// a place that would be under the skin of the head comes out the shortest way: up on the crown, to the side below it
function outside(body, q) {
  const r = hypot(q[0], q[2]), a = atan2(q[0], q[2]), y = q[1], high = top(body) - 0.001; if (y > high) return q; const dr = skin(body, y, a) + 0.004 - r; if (dr <= 0) return q
  let lo = y, hi = high; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (skin(body, m, a) + 0.004 > r) lo = m; else hi = m } const dy = hi - y + 0.002, l = dr * dr + dy * dy, k = dr * dy / l, g = r > 1e-4 ? (r + k * dy) / r : 1; q[0] *= g; q[2] *= g; q[1] += k * dr; return q
}
// ---- headphones: the band grows with the head, the cups keep their size. [half the distance of the cups, their height, height of the band inside, size of a cup, width of the band, tipped back]
const PHONE = { ...PHONES, 'player-bot': [0.318, 0.918, 1.212, 0.92, 1.0, 0.2] }
function phones(body) {
  const [w, y0, over0, k, broad, back = 0] = PHONE[body.id], high = player(body.id) ? over0 : max(over0, top(body) + 0.014), tall = ((high - y0) / k - 0.085) / 0.212, wideK = (w / k - 0.004) / 0.25, R = tilt(back)
  // (the band is a round arch, but a square head pushes it out at its corners. How far, in each direction from the cups upwards)
  const N = 32, out = body.keep('arch', () => Float32Array.from({ length: N + 1 }, (_, i) => { if (player(body.id)) return 0; const t = i / N * PI / 2, c = cos(t), s = sin(t); let lo = 0, hi = 1.2; for (let j = 0; j < 18; j++) { const r = (lo + hi) / 2, y = y0 + r * s; if (y < top(body) && r * c < skin(body, y, PI / 2)) lo = r; else hi = r } const d = lo + 0.014 - w * (high - y0) / hypot((high - y0) * c, w * s), q = 0.03; return d > q ? d : d < -q ? 0 : (d + q) ** 2 / 4 / q }))
  const push = p => { const r = hypot(p[0], p[1]), f = clamp(atan2(max(p[1], 0), abs(p[0])) / (PI / 2), 0, 1) * N, i = min(N - 1, f | 0), g = 1 + mix(out[i], out[i + 1], f - i) / max(r, 0.05); p[0] *= g; p[1] *= g; return p }
  return [{ bone: 'body', at: ([x, y, z]) => { const hx = abs(x), over = y >= -0.19, q = R([sign(x) * (min(hx, 0.25) * wideK + max(hx - 0.25, 0)) * k, (max(y, -0.19) * tall + min(y + 0.19, 0) + 0.19 * tall + 0.085) * k, z * (over ? broad : 1) * k]); if (over) push(q); return [q[0], q[1] + y0, q[2]] } }]
}
// ---- glasses. The front stands before the plate of the face: as wide as the plate, as high as the eyes, and it leans and bends as the plate
// does. The arms run from its two ends around the head like a tight string. [height of the eyes, half their height, where the arms end (radians from the front)]
const EYES = { 'player-bot': [0.987, 0.045, 1.5], 'bot-mint': [0.972, 0.06, 1.35], 'bot-blue': [1.041, 0.056, 1.35], 'bot-gold': [0.835, 0.052, 1.35], 'bot-violet': [0.993, 0.057, 1.35], 'bot-coral': [0.937, 0.061, 1.3], 'bot-sky': [0.993, 0.054, 1.35] }
// the shapes (things-hats.mjs has the same numbers): how the front bends back, half the height of a lens, what stands behind it; where an arm
// starts: [x, z], how long it is, how high, how thick
export const GLASS = { 'sport-shades': { bend: 1.55, half: 0.0345, deep: 0.006, hinge: [0.166, -0.0427], long: 0.235, high: 0.024, thick: 0.0046 }, shades: { bend: 1, half: 0.043, deep: 0.0075, hinge: [0.168, -0.0282], long: 0.235, high: 0.028, thick: 0.006 } }
function glasses(body, id) {
  const m = GLASS[id], [y0, eye, end] = EYES[body.id], [X, Z] = m.hinge, plate = body.plate(y0), kx = (plate.half + 0.006) / X, ky = eye * 1.12 / m.half, gap = 0.004 + m.deep * kx, high = y0 + m.high * ky
  const front = (x, y, z) => { const dy = y * ky; return [x * kx, y0 + dy, plate.z(abs(x * kx)) + plate.lean * dy + gap + (z + m.bend * x * x) * kx] }
  const string = body.keep(`string ${id}`, () => { const [hx, , hz] = front(X, m.high, Z); return pulled(body, high, [hx - m.thick * kx, hz], end) }), arm = (x, y, z) => { const q = clamp((Z - z) / m.long, 0, 1.03), b = mix(string.from, end, q), hook = 0.036 * smooth((min(q, 1) - 0.68) / 0.32), dx = abs(x) - (X - 0.012 * q - 0.03 * q ** 3), dy = y - (m.high - hook), r = string.at(b) + 0.004 + (dx + m.thick) * kx; return [sign(x) * sin(b) * r, high - hook * kx * 0.8 + dy * mix(ky, kx, min(1, q * 5)), cos(b) * r] }
  return [{ bone: 'body', at: ([x, y, z]) => { const w = abs(x) < X * 0.8 && z > -0.08 ? 0 : smooth((Z + 0.004 - z) / 0.03); if (w <= 0) return front(x, y, z); const q = arm(x, y, z); if (w >= 1) return q; const p = front(x, y, z); return p.map((v, i) => mix(v, q[i], w)) } }]
}
// a string from a point before the head around the outline of the head to where it ends: how far it is from the axis in each direction
function pulled(body, y, [hx, hz], end) {
  const n = 40, from = atan2(hx, hz), R = Array.from({ length: n + 1 }, (_, i) => skin(body, y, mix(from, end, i / n))), out = Float32Array.from(R), P = R.map((r, i) => { const a = mix(from, end, i / n); return [sin(a) * r, cos(a) * r] }); P[0] = [hx, hz]; out[0] = hypot(hx, hz)
  for (let i = 0; i < n; i++) for (let j = i + 2; j <= n; j++) for (let k = i + 1; k < j; k++) { const a = mix(from, end, k / n), dx = sin(a), dz = cos(a), [x, z] = P[i], ex = P[j][0] - x, ez = P[j][1] - z, den = dx * ez - dz * ex; if (abs(den) > 1e-9) out[k] = max(out[k], (x * ez - z * ex) / den) }
  return { from, at: a => { const f = clamp((a - from) / (end - from), 0, 1) * n, i = min(n - 1, f | 0); return mix(out[i], out[i + 1], f - i) } }
}
// ---- a headband, pulled tight around the head above the face. The model: rows of [height under the crown, radius]
export const BAND = [[-0.165, 0.2355], [-0.13, 0.2205], [-0.095, 0.196]]
const BROW = { 'player-bot': [1.1, 0.95, 0.09], 'bot-mint': [1.21, 1.2, 0.04], 'bot-blue': [1.215, 1.15, 0.06], 'bot-gold': [1.0, 1.25, 0.05], 'bot-violet': [1.19, 1.2, 0.06], 'bot-coral': [1.14, 1.2, 0.05], 'bot-sky': [1.18, 1.25, 0.06] }
const between = (rows, y) => { if (y <= rows[0][0]) return rows[0][1]; for (let i = 1; i < rows.length; i++) if (y <= rows[i][0]) return mix(rows[i - 1][1], rows[i][1], (y - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0])); return rows.at(-1)[1] }
function band(body) {
  // how wide the head is there and how it leans, in 64 directions, evened out: a line before the skin at every height of the band
  const [y0, k, back] = BROW[body.id], N = 64, H = 0.036 * k, tip = back * skin(body, y0, PI / 2), R = [], S = [], at = (l, a) => { const f = ((a / TAU) % 1 + 1) % 1 * N, i = f | 0, u = f - i; return mix(l[i % N], l[(i + 1) % N], u * u * (3 - 2 * u)) }, even = l => l.map((v, i) => (l[(i + N - 2) % N] + 4 * l[(i + N - 1) % N] + 6 * v + 4 * l[(i + 1) % N] + l[(i + 2) % N]) / 16)
  for (let i = 0; i < N; i++) { const a = i / N * TAU, q = y0 + cos(a) * tip, w = [-1, -0.67, -0.33, 0, 0.33, 0.67, 1].map(h => [h * H, skin(body, q + h * H, a)]), s = w.reduce((t, [h, r]) => t + h * r, 0) / w.reduce((t, [h]) => t + h * h, 0); S.push(s); R.push(max(...w.map(([h, r]) => r - s * h))) }
  const r1 = even(even(R)), s1 = even(even(S)); return [{ bone: 'body', at: ([x, y, z]) => { const a = atan2(x, z), h = (y + 0.13) * k, t = 0.0045 + max(hypot(x, z) - between(BAND, y), -0.004) * k, s = at(s1, a), l = hypot(1, s), r = at(r1, a) + (s * h + t) / l; return [sin(a) * r, y0 + cos(a) * tip + (h - s * t) / l, cos(a) * r] } }]
}
// ---- packs and jets. [height of the shoulders, size]
export const SHOULDER = { ...BACK, 'player-bot': [0.578, 0.86, 0] }
const backAt = (body, y) => player(body.id) ? body.wide(y).back : -wide(body.id, y)[1]
// where on the back a thing begins that is carried there
export function backOf(body, id) { const [y] = SHOULDER[body.id], small = player(body.id); return id === 'flag-pole' ? backAt(body, y - (small ? 0.1 : 0.15)) - 0.004 : small ? min(backAt(body, y - 0.06), backAt(body, y - 0.14)) - 0.004 : backAt(body, y) - 0.005 }
function pack(body, id) { const [y, k] = SHOULDER[body.id], small = player(body.id), z = backOf(body, id), kx = small ? 0.8 : 1; return [{ bone: 'body', skip: ['strap'], at: ([x, yy, zz]) => [x * k * kx, y - 0.03 + (yy) * k * (small ? 0.92 : 1), z + zz * k * (small ? 0.8 : 1)] }] }
// ---- capes and flags worn as capes: around the shoulders, then down the back. The model hangs from y 0.1 down to -0.87, 0.42 to each side
// [half its length around the shoulders, half its width at the hem, how long, height of its collar, how far it stands off]. The player's neck
// is much thinner than what the cloth falls over, so there it is said how far around it goes (radians from the back), above and below
const CLOTH = { 'player-bot': [2.2, 2.0, 0.6, 0.6, 0.012], 'bot-mint': [0.569, 0.66, 1.04, 1.12, 0.022], 'bot-blue': [0.521, 0.6, 1.04, 1.12, 0.022], 'bot-gold': [0.732, 0.74, 0.92, 1.0, 0.031], 'bot-violet': [0.608, 0.68, 1.0, 1.08, 0.022], 'bot-coral': [0.637, 0.76, 0.94, 1.02, 0.022], 'bot-sky': [0.748, 0.74, 0.98, 1.06, 0.022] }
function cape(body, id, e) {
  const [round, hem, long, y0, off] = CLOTH[body.id], small = player(body.id), wideAt = id === 'cape' ? 0.42 : 0.4, deep = id === 'cape' ? 0.87 : 0.8, k = small ? 0.62 : 1.15, pins = (e.parts ?? []).map(p => p.name === 'pin' ? p.at : null), star = (e.parts ?? []).findIndex(p => p.name === 'star')
  // it falls straight from where the back is widest (a body is the same on both sides; between two directions of the list it is even)
  const N = 48, FAR = 2.2, wide = Array.from({ length: N + 1 }, (_, i) => { let r = 0; for (let y = y0; y > y0 - 0.5 * long; y -= 0.05) r = max(r, skin(body, max(y, body.low + 0.02), PI - i / N * FAR)); return r }), widest = t => { const f = min(abs(t) / FAR, 1) * N, i = min(N - 1, f | 0); return mix(wide[i], wide[i + 1], f - i) }
  const fall = (t, low) => mix(skin(body, y0, PI - t), widest(t), smooth(low * 2.2)), over = (a, b, q) => { const h = clamp(0.5 + (a - b) / q / 2, 0, 1); return mix(b, a, h) + q * h * (1 - h) }, R0 = skin(body, y0, PI), turn = low => mix(round, hem, low) / (small ? 1 : max(R0 * 1.05, 0.05))
  const cloth = ([x, y, z], more = 0) => { const low = clamp(-y / deep, 0, 1), yy = y0 + y * long * (y > 0 && small ? 0.7 : 1), t = clamp(x / wideAt * turn(low), -FAR, FAR), r = over(skin(body, clamp(yy, body.low + 0.03, top(body) - 0.05), PI - t), fall(t, low) * mix(0.985, 0.98, low), 0.02) + off - z * mix(0.3, 0.8, low) + more; return [sin(t) * r, yy, -cos(t) * r] }
  // (the star lies on top, and stays as wide as it is high however wide the cloth gets)
  const s0 = e.parts?.[star]?.at, thin = s0 ? long * wideAt / turn(clamp(-s0[1] / deep, 0, 1)) / hypot(...cloth(s0).filter((_, i) => i !== 1)) : 1
  const at = (p, part = 0) => { const c = pins[part]; if (!c) return part && part === star ? cloth([s0[0] + (p[0] - s0[0]) * thin, p[1], p[2]], 0.005) : cloth(p); const o = cloth(c), l = hypot(o[0], o[2]), nx = o[0] / l, nz = o[2] / l, x = (p[0] - c[0]) * k, z = (c[2] - p[2]) * k; return [o[0] - nz * x + nx * z, o[1] + (p[1] - c[1]) * k, o[2] + nx * x + nz * z] }
  return [{ bone: 'body', at, joint: ([, y]) => { const low = clamp(-y / deep, 0, 1) * 3; return low <= 0.35 ? [['body', 1]] : low < 1 ? [['body', 1 - (low - 0.35) / 0.65], ['back1', (low - 0.35) / 0.65]] : low < 2 ? [['back1', 2 - low], ['back2', low - 1]] : [['back2', 3 - low], ['back3', low - 2]] }, hinges: [0, 1 / 3, 2 / 3].map(k => [0, y0 - deep * long * mix(0.1, 1, k), backAt(body, max(y0 - deep * long * k * 0.6, body.low + 0.05)) - off]) }]
}
// ---- wings: they turn about their roots
function wings(body) { const [y] = SHOULDER[body.id], small = player(body.id), k = small ? 0.62 : 1.1, z = backAt(body, small ? y - 0.08 : y - 0.05) + 0.01 * k, root = [0.05 * k, y - 0.05, z - 0.12 * k]; return [{ bone: 'body', at: ([x, yy, zz]) => [x * k, y - (small ? 0.03 : 0.05) + yy * k, z + zz * k], joint: ([x]) => { const w = clamp((abs(x) - 0.03) / 0.06, 0, 1); return w ? [[x > 0 ? 'wingR' : 'wingL', w], ['body', 1 - w]] : [['body', 1]] }, hinges: [root, [-root[0], root[1], root[2]]] }] }
// ---- a flag on a pole
function pole(body, e) { const [y] = SHOULDER[body.id], small = player(body.id), k = small ? 0.78 : 1.15, z = backOf(body, 'flag-pole'), flag = (e.parts ?? []).findIndex(p => p.name === 'flag'), hinge = e.parts?.[flag]?.at ?? [0, 1, 0]; return [{ bone: 'body', at: ([x, yy, zz]) => [x * k, y - 0.03 + yy * k, z + zz * k], part: n => n === flag ? 'flag' : 'body', hinges: [[hinge[0] * k, y - 0.03 + hinge[1] * k, z + hinge[2] * k]] }] }
// ---- shoes. They are made for the feet of the club's robots, which all have the same; the player has short, narrow ones: [wide, high, long]
const LAST = { 'player-bot': [0.84, 0.74, 0.88] }
function shoes(body) { const [kx, ky, kz] = LAST[body.id] ?? [1, 1, 1]; return [1, -1].map(s => { const x0 = body.at[BONE.foot[s]][0], y0 = body.foot[s].lo[1]; return { bone: BONE.foot[s], flip: s < 0, at: ([x, y, z]) => [x0 + s * x * kx, y0 + y * ky, z * kz] } }) }
// The places of a body whose feet are in shoes and whose hands are in gloves: a foot gets as thin as its leg, a hand as thin as its arm.
// Then nothing can come through, whatever a body does, and nothing is missing where one looks into a shoe.
export function tucked(body, feet, hands) {
  const small = player(body.id), top = small ? 0.092 : 0.122, thin = small ? 0.044 : 0.0455, { bones, bone, side } = body, out = Float32Array.from(body.pos), n = side.length
  for (let i = 0; i < n; i++) {
    const s = side[i], name = s && bones[bone[i]]?.name, k = i * 3; if (!s) continue
    if (feet && name === BONE.foot[s]) { const x0 = body.at[name][0], x = out[k] - x0, z = out[k + 2], r = hypot(x, z); if (out[k + 1] > top) continue; if (r > thin - 0.004) { const R = thin - 0.004 / (1 + (r - thin + 0.004) / 0.004); out[k] = x0 + x / r * R; out[k + 2] = z / r * R } out[k + 1] = max(out[k + 1], body.foot[s].lo[1] + 0.034) } // (what was farther out stays farther out)
    else if (hands && (name === BONE.arm[s] || name === BONE.hand[s])) { const end = fist(body, s).wrist + 0.012, y0 = body.at[BONE.hand[s]][1], z0 = body.at[BONE.hand[s]][2], over = abs(out[k]) - end; if (over > 0) { const y = out[k + 1] - y0, z = out[k + 2] - z0, r = hypot(y, z) || 1, f = min(1, 0.02 / r); out[k] = s * (end + min(over, 0.02)); out[k + 1] = y0 + y * f; out[k + 2] = z0 + z * f } }
  } return out
}
// ---- gloves, and bands around the wrist. A hand hangs on the bone of the forearm.
const HAND = 0.168
function fist(body, s) { const { lo, hi } = body.hand[s], high = hi[1] - lo[1]; return { mid: [s > 0 ? hi[0] - high * 0.52 : lo[0] + high * 0.52, (lo[1] + hi[1]) / 2, lo[2] + high / 2], high, wrist: s > 0 ? lo[0] : -hi[0] } }
function gloves(body) { return [1, -1].map(s => { const f = fist(body, s), k = f.high / HAND * 1.04; return { bone: BONE.arm[s], flip: s < 0, at: ([x, y, z]) => [f.mid[0] + s * x * k, f.mid[1] + y * k, f.mid[2] + z * k] } }) }
function wrists(body) { return [1, -1].map(s => { const f = fist(body, s), r = player(body.id) ? 0.0385 : 0.0525, k = r / 0.0385, x0 = f.wrist - (player(body.id) ? 0.022 : 0.03); return { bone: BONE.arm[s], flip: s < 0, at: ([x, y, z]) => [s * (x0 + (x + 0.11) * k), f.mid[1] + y * k, z * k] } }) }
// ---- a scarf: around the neck, or under the face of somebody who has none; two ends hang down in front
const NECK = { 'player-bot': [0.608, 0.62] }
function scarf(body) {
  const small = player(body.id), y0 = small ? NECK['player-bot'][0] : body.face.lo[1] - 0.052, ky = small ? 0.6 : 1, IN = 0.337
  // (what is in front and below the ring hangs before the body; between the two one runs into the other, downwards and to both sides)
  // (the ends are as long as there is room, and fall straight from where the belly is widest)
  const LONG = 0.447, drop = small ? 1 : clamp((y0 - 0.1 - body.low + 0.05) / LONG, 0.5, 1), WIDE = 8, DEEP = 28, front = small ? null : body.keep('front of the scarf', () => { const F = new Float32Array((WIDE + 1) * (DEEP + 1)); for (let i = 0; i <= WIDE; i++) { const x = i / WIDE * 0.24; let far = 0; for (let j = 0; j <= DEEP; j++) { far = max(far, skin(body, max(y0 - j / DEEP * 0.6, body.low + 0.012), atan2(x, 0.4)) * 0.4 / hypot(x, 0.4)); F[i * (DEEP + 1) + j] = far } } return F })
  const belly = (x, y) => { const u = clamp(abs(x) / 0.24, 0, 1) * WIDE, v = clamp((y0 - y) / 0.6, 0, 1) * DEEP, i = min(WIDE - 1, u | 0), j = min(DEEP - 1, v | 0), q = (i, j) => front[i * (DEEP + 1) + j]; return mix(mix(q(i, j), q(i + 1, j), u - i), mix(q(i, j + 1), q(i + 1, j + 1), u - i), v - j) }
  const at = ([x, y, z]) => {
    const a = atan2(x, z), r = hypot(x, z), low = y0 + (y < -0.1 ? -0.1 + (y + 0.1) * drop : y) * ky, k = small ? 0.62 : 1, hangs = smooth((-y - 0.035) / 0.05) * smooth((0.6 - abs(a)) / 0.17), deep = mix(z, r, smooth((abs(a) - 0.2) / 0.12) * smooth((y + 0.13) / 0.03)), s = small ? mix(0.098, 0.108, smooth((0.03 - y) / 0.09)) : skin(body, max(low, body.low + 0.012), a), R = s + (small ? 0.004 : 0.006) + (r - IN) * k, ring = [sin(a) * R, low, cos(a) * R]; if (!hangs) return ring
    const t = smooth((-y - 0.065) / 0.06), before = small ? 0.108 : skin(body, y0 - 0.05, a), face = max(small ? (body.skinZ(x * 0.62, clamp(low, 0.3, 0.57), 1) ?? 0.135) : belly(x, low), before * cos(a) * (1 - t)), hang = [x * (small ? 0.62 : 1), low, face + (small ? 0.012 : 0.01) + (deep - 0.373) * k]; return ring.map((v, i) => mix(v, hang[i], hangs))
  }
  return [{ bone: 'body', at, joint: ([x, y, z]) => { if (z < 0.28 || y > -0.14) return [['body', 1]]; const w = smooth((-y - 0.14) / 0.2), e = x > 0 ? 'endR' : 'endL'; return [[e, w], ['body', 1 - w]] }, hinges: [1, -1].map(s => { const p = at([0.16 * s, -0.14, 0.373]); return p }) }]
}
// ---- a racket: the player holds it in the right hand, as its strokes were made for; a club robot in the left, as its games were
export function grip(body) { const small = player(body.id), s = small ? -1 : 1, f = fist(body, s); return { bone: small ? 'cards' : 'hand', at: small ? body.at.cards : body.at.hand, mid: f.mid } }
function racket(body) { const { bone, at } = grip(body); return [{ bone, at: ([x, y, z]) => [at[0] + x, at[1] + y, at[2] + z] }] }
// ---- everything
export function places(body, id, e) {
  switch (e.slot) {
    case 'hat': return id === 'headphones' ? phones(body) : id === 'shades' || id === 'sport-shades' ? glasses(body, id) : id === 'headband' ? band(body) : hat(body, id)
    case 'back': return id === 'cape' || id === 'flag-cape' ? cape(body, id, e) : id === 'wings' ? wings(body) : id === 'flag-pole' ? pole(body, e) : pack(body, id)
    case 'feet': return shoes(body)
    case 'hands': return id === 'wristbands' ? wrists(body) : gloves(body)
    case 'neck': return scarf(body)
    case 'racket': return racket(body)
    default: return null
  }
}
// what each of the swinging bones turns about, for a thing on a body: { back1: [x, y, z] … }
export function hinges(id, list) { const h = list[0].hinges; if (!h) return {}; return id === 'wings' ? { wingR: h[0], wingL: h[1] } : id === 'flag-pole' ? { flag: h[0] } : id === 'cape' || id === 'flag-cape' ? { back1: h[0], back2: h[1], back3: h[2] } : { endR: h[0], endL: h[1] } }
// all corners in their place. Which way they look: what happens to a tiny cross that lies on each
export function lay(place, pos, nrm, part = [], order = null) {
  const n = pos.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), e = 8e-4, p = [0, 0, 0], f = place.flip ? -1 : 1
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nrm[i * 3], b = nrm[i * 3 + 1], c = nrm[i * 3 + 2], l = hypot(a, b, c) || 1, nx = a / l, ny = b / l, nz = c / l; p[0] = x; p[1] = y; p[2] = z; const own = part[i], o = place.at(p, own); P[i * 3] = o[0]; P[i * 3 + 1] = o[1]; P[i * 3 + 2] = o[2]
    // two directions in the surface, and where they go
    const ux = abs(nx) < 0.7 ? 0 : -nz, uy = abs(nx) < 0.7 ? nz : 0, uz = abs(nx) < 0.7 ? -ny : nx, ul = hypot(ux, uy, uz) || 1, u = [ux / ul, uy / ul, uz / ul], v = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]]
    const q = place.at([x + u[0] * e, y + u[1] * e, z + u[2] * e], own), r = place.at([x + v[0] * e, y + v[1] * e, z + v[2] * e], own), ax = q[0] - o[0], ay = q[1] - o[1], az = q[2] - o[2], bx = r[0] - o[0], by = r[1] - o[1], bz = r[2] - o[2], cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, cl = hypot(cx, cy, cz) || 1; N[i * 3] = cx / cl * f; N[i * 3 + 1] = cy / cl * f; N[i * 3 + 2] = cz / cl * f
  }
  // (where a fit makes a step, the cross says nothing: such a corner looks where its triangles look)
  if (order) { const was = faces(pos, order), is = faces(P, order), dot = (A, B, i) => A[i] * B[i] + A[i + 1] * B[i + 1] + A[i + 2] * B[i + 2]; for (let i = 0; i < n * 3; i += 3) if (dot(is, N, i) * f < min(0.3, dot(was, nrm, i) - 0.4)) { N[i] = is[i] * f; N[i + 1] = is[i + 1] * f; N[i + 2] = is[i + 2] * f } }
  return { pos: P, nrm: N }
}
export { FEELERS, TAU }
