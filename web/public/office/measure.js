// SPDX-License-Identifier: Apache-2.0
// The measure of a body that is not one of the six robots: a character of a pack (looks/cast.js). Nobody measured it by hand, so it is done
// here, once, out of its own corners: the outline all round, where its arms and legs are and how thick, and the window of its face.
// The tailor (tailor.js) then sews on this outline, with arms and legs as a robot holds them; before the suit is closed, its sleeves, trousers,
// boots and gloves move over to where this body has them (move). Only numbers in here, as in tailor.js.
//   const made = measure(b)      b: the corners of the body, { pos, jnt, wgt, idx, names, made: { bones, face, plate, window } }
//     bones: [{ name, up, at }]. face: the corners of the plate of its face, in the frame of the bone `body`, plate: where the eyes are on it
//     (looks/cast.js); null: its face is painted on. window: [half width, from, to] of the face, by hand
//   new Suit(id, { made })       and its finish(b) asks: made.move(suit, names of its bones), made.part(i, suit)
const { abs, atan2, cos, floor, hypot, max, min, pow, round, sin, sqrt, PI } = Math, TAU = PI * 2, STEP = 0.02, ROWS = 84, COLS = 64
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
// a line through points [from, to], straight between them and straight on behind the last ones; back: the other way round
const line = P => v => { let i = 1; while (i < P.length - 1 && v > P[i][0]) i++; const [a, b] = P[i - 1], [c, d] = P[i]; return b + (v - a) * (d - b) / (c - a || 1e-6) }, back = P => line(P.map(([a, b]) => [b, a]))
// so much room a body has at a height, to the side and to the front. What stands out further is a cape, a brim or a bow: clothes go under it, and it
// is not to be seen while they are on. (For a character about as slim as a six-cornered badge. A rounder one brings its own: made.room)
const ROOM = [[0.3, 0.25, 0.18], [0.4, 0.25, 0.2], [0.45, 0.26, 0.26], [0.5, 0.3, 0.295], [0.55, 0.385, 0.315], [0.6, 0.46, 0.325], [0.65, 0.49, 0.335], [0.75, 0.505, 0.35], [1.2, 0.505, 0.345], [1.35, 0.475, 0.325], [1.42, 0.4, 0.3], [1.5, 0.26, 0.28], [1.6, 0.16, 0.2]]
// a head ends at HIGH: what is above it is a hat of its own
const HIGH = 1.52
// where a robot has what is sewn on arms and legs (tailor.js): along the arm from the shoulder: the elbow, the wrist, the end of the hand; the height of
// the ankle and the hip; the middle of a leg; its shoe, [left, right, behind, in front]
const ARM = [0, 0.2028, 0.3685, 0.52], ARM_Y = 0.78, LEG = [0, 0.13, 0.3432], LEG_X = 0.14, SHOE = [-0.09, 0.09, -0.08, 0.17], HAND = 0.088, HIPS = [0.25, 0.18]
const SIDES = [[1, ['armS', 'armE'], ['hipR', 'kneeR']], [-1, ['cardS', 'cardE'], ['hipL', 'kneeL']]]
const oval = (a, b, n, az) => pow(pow(abs(sin(az)) / a, n) + pow(abs(cos(az)) / b, n), -1 / n)

export function measure(b) {
  const { pos, jnt, wgt, idx, names, made: { bones, face, plate, window, room = ROOM } } = b, [WIDE, DEEP] = [1, 2].map(k => line(room.map(r => [r[0], r[k]]))), n = pos.length / 3, at = new Map(), P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; { const all = []; bones.forEach((q, i) => { all[i] = q.up < 0 ? q.at : q.at.map((v, k) => v + all[q.up][k]); at.set(q.name, all[i]) }) }
  const lead = new Array(n); for (let i = 0; i < n; i++) { let m = 0; for (let k = 1; k < 4; k++) if (wgt[i * 4 + k] > wgt[i * 4 + m]) m = k; lead[i] = names[jnt[i * 4 + m]] ?? 'held' }
  // ---- arms and legs, in slices of two centimetres: the middle of each, and how thick
  const slices = (list, along, other) => { const S = []; for (const i of list) { const p = P(i), k = floor(along(p) / STEP), s = S[k] ??= [9, -9, 9, -9]; if (k < 0) continue; other.forEach((a, q) => { s[q * 2] = min(s[q * 2], p[a]); s[q * 2 + 1] = max(s[q * 2 + 1], p[a]) }) } return S }, mid = (S, from, to) => { let a = 0, c = 0, w = 0; for (let k = max(0, from); k < min(S.length, to); k++) { const s = S[k]; if (s) { a += s[0] + s[1]; c += s[2] + s[3]; w += 2 } } return w ? [a / w, c / w] : null }, thick = s => s ? max(s[1] - s[0], s[3] - s[2]) / 2 : 0
  const A = at.get('armS')[0], hip = at.get('hipR')[1], limbs = SIDES.map(([s, arm, leg]) => {
    const mine = []; for (let i = 0; i < n; i++) if (arm.includes(lead[i]) && pos[i * 3] * s > A) mine.push(i); const S = slices(mine, p => p[0] * s - A, [1, 2]), end = S.length * STEP, elbow = at.get(arm[1])[0] * s - A
    // the hand is what is thickest towards the end, the wrist the thin place before it
    let h = 0; for (let k = max(0, S.length - 14); k < S.length; k++) if (thick(S[k]) > thick(S[h])) h = k; const thin = min(...Array.from(S.slice(round(elbow / STEP), h + 1), q => thick(q) || 9)); let w = h; while (w > 1 && !(thick(S[w - 1]) < thin * 1.3)) w--; const wrist = clamp(w * STEP, elbow + 0.02, end - 0.04), hand = mid(S, round(wrist / STEP), S.length) ?? at.get(arm[1]).slice(1), sleeve = mid(S, 1, round(wrist / STEP)) ?? hand
    const legs = []; for (let i = 0; i < n; i++) { const p = P(i); if (leg.includes(lead[i]) && p[0] * s > 0 && abs(p[0] - at.get(leg[0])[0]) < 0.24 && p[2] > -0.2 && p[1] < hip) legs.push(i) } const L = slices(legs, p => p[1], [0, 2]), low = [0, 1, 2, 3].map(k => (k % 2 ? max : min)(...L.slice(0, 4).filter(Boolean).map(q => q[k]))), long = low[3] - low[2]
    let e = 1; while (e < L.length - 2 && (!L[e] || L[e][3] - L[e][2] > long * 0.62)) e++; const ankle = clamp(e * STEP, 0.06, hip * 0.65), calf = mid(L, e, L.length) ?? [at.get(leg[0])[0], 0]
    const along = [[ARM[0], 0], [ARM[1], elbow], [ARM[2], wrist], [ARM[3], max(end, wrist + 0.03)]], up = [[LEG[0], 0], [LEG[1], ankle], [LEG[2], max(hip, 0.34)]]
    return { s, along: line(along), reach: back(along), up: line(up), down: back(up), sleeve, hand, thick: clamp(thick(S[h]) / HAND, 0.95, 1.3), calf, ankle, shoe: low, wide: clamp((low[1] - low[0]) / (SHOE[1] - SHOE[0]), 0.95, 1.25), leg: max(...Array.from(L.slice(e, max(e + 1, round(hip / STEP) - 2)), thick), 0.04) }
  }), limb = s => limbs[s > 0 ? 0 : 1]
  // ---- the outline of the rest: at each height and all round, how far its skin is from the line in the middle
  const trunk = at.get('body'); let box = null; if (face) { box = [9, -9, 9, -9]; for (let i = 0; i < face.length; i += 3) { const [x, y] = [face[i] + trunk[0], face[i + 1] + trunk[1]]; box = [min(box[0], x), max(box[1], x), min(box[2], y), max(box[3], y)] } }
  // the window of the face: a little more than its live part, or as somebody measured it
  const [w, y0, y1] = window ?? (box ? [max(0.235, (box[1] - box[0]) / 2 + 0.045), box[2] - 0.035, box[3] + 0.075] : [0.25, 0.84, 1.24]), eye = plate && box ? { x: plate[0][0] * (box[1] - box[0]), y: box[3] - plate[0][1] * (box[3] - box[2]), w: plate[0][2] * (box[1] - box[0]), h: plate[0][3] * (box[3] - box[2]) } : { x: w * 0.44, y: mix(y0, y1, 0.6), w: 0.055, h: 0.07 }
  const nose = (() => { const l = []; for (let i = 0; i < n; i++) if (lead[i] === 'body' && abs(pos[i * 3]) < w * 0.8 && pos[i * 3 + 1] > y0 && pos[i * 3 + 1] < y1 && pos[i * 3 + 2] > 0) l.push(pos[i * 3 + 2]); l.sort((a, b) => a - b); return l.length ? l[floor(l.length * 0.9)] + 0.02 : 0 })()
  const R = new Float32Array(ROWS * COLS), put = (x, y, z) => { const az = atan2(x, z), r = min(hypot(x, z), oval(WIDE(y), z > 0 && y > 0.55 ? max(DEEP(y), min(nose, DEEP(y) + 0.12)) : DEEP(y), 3, az)), k = clamp(round(y / STEP), 0, ROWS - 1) * COLS + (round(az / TAU * COLS) + COLS) % COLS; if (r > R[k]) R[k] = r }
  for (let t = 0; t < idx.length; t += 3) { const T = [idx[t], idx[t + 1], idx[t + 2]]; if (T.some(i => lead[i] !== 'body')) continue; const [p, q, r] = T.map(P); for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3 - i; j++) { const u = i / 3, v = j / 3, w = 1 - u - v; put(p[0] * w + q[0] * u + r[0] * v, p[1] * w + q[1] * u + r[1] * v, p[2] * w + q[2] * u + r[2] * v) } }
  for (let i = 0; face && i < face.length; i += 3) put(face[i] + trunk[0], face[i + 1] + trunk[1], face[i + 2] + trunk[2])
  // (hips, so that trousers and the seat of a suit have something to hang on: some bodies end in a point there)
  const LOW = min(0.335, hip); for (let k = round(LOW / STEP); k * STEP < 0.56; k++) for (let c = 0; c < COLS; c++) R[k * COLS + c] = max(R[k * COLS + c], oval(...HIPS, 2.4, c / COLS * TAU))
  let top = ROWS - 1; const some = k => { let c = 0; for (let j = 0; j < COLS; j++) c += R[k * COLS + j] > 0; return c }; while (top > 1 && some(top) < 6) top--; top = min(top, round(HIGH / STEP))
  // what no corner lies in gets the middle of its neighbours all round, and then all of it is made a little softer
  for (let k = round(LOW / STEP); k <= top; k++) { const row = R.subarray(k * COLS, (k + 1) * COLS), has = [...row.keys()].filter(j => row[j] > 0); if (!has.length) { row.set(R.subarray((k - 1) * COLS, k * COLS)); continue } for (let j = 0; j < COLS; j++) if (!row[j]) { let a = 1, c = 1; while (!has.includes((j - a + COLS) % COLS)) a++; while (!has.includes((j + c) % COLS)) c++; row[j] = mix(row[(j - a + COLS) % COLS], row[(j + c) % COLS], a / (a + c)) } }
  // above the face the brim of a hat does not count, and a head is a dome: no waist between it and the crown on it, and round on top
  { const K = round((y1 - 0.02) / STEP); for (let j = 0; j < COLS; j++) { for (let k = K + 1; k <= top; k++) R[k * COLS + j] = min(R[k * COLS + j], R[K * COLS + j] + 0.012); let m = round(0.95 / STEP); for (let k = m; k <= top; k++) if (R[k * COLS + j] >= R[m * COLS + j]) m = k
    const H = []; for (let k = m; k <= top + 1; k++) { const r = k > top ? 0 : R[k * COLS + j]; while (H.length > 1 && (H.at(-1)[1] - H.at(-2)[1]) * (k - H.at(-2)[0]) <= (r - H.at(-2)[1]) * (H.at(-1)[0] - H.at(-2)[0])) H.pop(); H.push([k, r]) } for (let i = 1; i < H.length; i++) for (let k = H[i - 1][0]; k < H[i][0]; k++) R[k * COLS + j] = mix(H[i - 1][1], H[i][1], (k - H[i - 1][0]) / (H[i][0] - H[i - 1][0])); const T = top - 7; for (let k = T + 1; k <= top; k++) R[k * COLS + j] = min(R[k * COLS + j], R[T * COLS + j] * sqrt(1 - ((k - T) / 7.6) ** 2)) } }
  for (let turn = 0; turn < 3; turn++) { const was = R.slice(), low = round(LOW / STEP); for (let k = low; k <= top; k++) for (let j = 0; j < COLS; j++) { let s = 0, w = 0; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { const K = clamp(k + a, low, top), q = (a ? 1 : 2) * (c ? 1 : 2); s += was[K * COLS + (j + c + COLS) % COLS] * q; w += q } R[k * COLS + j] = s / w } }
  const TOP = top * STEP, skin = (az, y) => { const f = clamp(y, LOW, TOP) / STEP, k = min(top - 1, floor(f)), u = f - k, g = ((az / TAU) % 1 + 1) % 1 * COLS, j = floor(g) % COLS, v = g - floor(g), J = (j + 1) % COLS; return mix(mix(R[k * COLS + j], R[k * COLS + J], v), mix(R[(k + 1) * COLS + j], R[(k + 1) * COLS + J], v), u) }
  // the same as a line from the lowest point to the highest, as the tailor wants it: height, half width, half depth, and how much of the outline (it closes below and above)
  const y = [], x = [], z = [], full = [], add = (h, k) => { y.push(h); x.push(max(skin(PI / 2, h), skin(-PI / 2, h)) * k); z.push(max(skin(0, h), skin(PI, h)) * k); full.push(k) }, N = 10
  for (let i = 0; i < N; i++) add(LOW + 0.001 * i / N, i / N); const M = 48; for (let i = 0; i <= M; i++) add(mix(LOW + 0.001, TOP - 0.001, i / M), 1); for (let i = N - 1; i >= 0; i--) add(TOP - 0.001 * i / N, i / N)
  const made = {
    n: 3, arm: A, y, x, z, full, skin, plate: [w, y0, y1, 4], eye, bump: 0.012, limbs,
    // the corners of the clothes, from where a robot has its arms and legs to where this body has them. A thing in front of a leg belongs to the shoe
    move(t, NAMES) {
      const K = t.jnt.length / 4, mids = []; for (let i = 0; i < K; i++) { const q = mids[t.piece[i]] ??= [0, 0]; q[0] += t.pos[i * 3 + 2]; q[1]++ }
      for (let i = 0; i < K; i++) {
        const p = [t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2]], N = [t.nrm[i * 3], t.nrm[i * 3 + 1], t.nrm[i * 3 + 2]], out = [0, 0, 0], way = [0, 0, 0]; let any = false
        for (let k = 0; k < 4; k++) {
          const g = t.wgt[i * 4 + k], name = NAMES[t.jnt[i * 4 + k]]; if (!g) continue; const s = /^(arm|hand|hipR|kneeR)/.test(name) ? 1 : -1, l = limb(s); let q = p, S = [1, 1, 1]
          if (/^(arm|card|hand)/.test(name)) { const u = p[0] * s - A, f = ease(0.33, 0.4, u), v = u < ARM[1] ? 0 : 1, e = l.thick; q = [s * (A + l.along(u)), mix(l.sleeve[0], l.hand[0], f) + (p[1] - ARM_Y) * e, mix(l.sleeve[1], l.hand[1], f) + p[2] * e]; S = [v ? (l.along(ARM[2]) - l.along(ARM[1])) / (ARM[2] - ARM[1]) : l.along(ARM[1]) / ARM[1], e, e]; any = true }
          else if (/^(hip|knee)/.test(name)) {
            const m = mids[t.piece[i]], dx = p[0] - s * LEG_X, shoe = m[0] / m[1] > 0.05, [x0, x1, z0, z1] = l.shoe, e = l.wide; q = shoe ? [mix(x0, x1, (dx - SHOE[0]) / (SHOE[1] - SHOE[0])), l.up(p[1]), mix(z0, z1, (p[2] - SHOE[2]) / (SHOE[3] - SHOE[2]))] : [mix(l.calf[0], (x0 + x1) / 2, ease(0.2, 0.06, p[1]) * 0.6) + dx * e, l.up(p[1]), l.calf[1] + p[2] * e]
            // (long cloth goes with the legs only a little: that part of it stays where it hangs)
            if (g < 0.5 && t.jnt[i * 4] === 2) q = p; else { S = [e, 1, e]; any = true }
          }
          for (let a = 0; a < 3; a++) { out[a] += q[a] * g; way[a] += N[a] / max(0.2, S[a]) * g }
        }
        if (!any) continue; const l = hypot(...way) || 1; for (let a = 0; a < 3; a++) { t.pos[i * 3 + a] = out[a]; t.nrm[i * 3 + a] = way[a] / l }
      }
    },
    // what a corner of the body is under this suit: 0 to be seen, 1 hidden, 2 hand, 3 shoe, 4 sole, 5 the face in its window, 6 a bare arm or
    // leg (its upper end goes into the suit, and is there)
    part(i, { off, dye, body: B }) {
      const [X, Y, Z] = P(i), j = lead[i], s = X < 0 ? -1 : 1, l = limb(s); if (j === 'held' || j === 'hand' || j === 'cards') return 0
      if (/^(arm|card)/.test(j)) { const u = l.reach(abs(X) - A); return u > ARM[2] ? 2 : u < off.arms || u > 0.33 && (off.arms > 0.3 || dye.hand) ? 1 : 6 }
      // (whichever bone leads it: some shoes and the upper ends of some legs hang on the body)
      const [x0, x1, z0, z1] = l.shoe; if (Y < l.ankle + 0.02 && X > x0 - 0.04 && X < x1 + 0.04 && Z > z0 - 0.04 && Z < z1 + 0.04) return off.feet ? 1 : Y < 0.03 ? 4 : 3; if (Y < hip + 0.06 && hypot(X - l.calf[0], Z - l.calf[1]) < l.leg + 0.05) return off.legs ? 1 : 6
      const { plate: p } = B, near = pow(pow(abs(X) / (p.w + 0.055), p.n) + pow(abs(Y - p.y) / (p.h + 0.055), p.n), 1 / p.n); if (Z > 0.06 && near < 1) return 5
      if (off.head) return off.peep && Z > 0 && Z < off.wall - 0.03 && abs(X) < off.peep && abs(Y - p.y) < p.h + off.peep - p.w ? 0 : 1; const az = atan2(X, Z); return off.torso?.(az, Y + 0.03) || off.under?.(az, Y - 0.03) || Y < 0.76 && hypot(X, Z) > skin(az, Y) + 0.02 ? 1 : 0
    }
  }
  return made
}
