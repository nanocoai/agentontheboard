// SPDX-License-Identifier: Apache-2.0
// The very tall picture: a house with 24 floors, from the tip of the rocket down to the grass, by day and in the evening. One eye
// far away looks at all of it, so every floor is as high as the others and the shaft of the lift is straight (the page lets a small
// lift ride in it: so there is none in the picture). It is made in tiles that lie on each other to the point, and between the two
// lights nothing moves, not a leaf. A tile is taken with EDGE more points on every side than it keeps: what glows near its edge
// glows on both sides of it. All around the house is the plain colour of the web page.
const WIDE = 1120, TILE = 1100, TILES = 5, ACROSS = 34.6, EDGE = 160, FAR = 20000, PLAIN = { day: [0xfc, 0xf3, 0xe5], evening: [0x35, 0x45, 0x7b] }
try {
  quiet(); rich(); mow({ right: 18.6 }); both(); near(20); fuel(0.86); light.farAt.set(4e5, 9e5); s.lift.mesh.visible = false; s.lift.update = () => {}; s.office.go('desk'); G.whole(true); await dressed()
  for (let i = 0; i < 50; i++) { go(30); await sleep(4) } arrived(); go(40); arrived(); go(2); out.push(`${top} floors, ${people.all.filter(p => p.cast < 6).length + 1} people, ${[...S.by.values()].filter(p => p.trip).length} on their way`); clock()
  const px = WIDE / ACROSS, HIGH = TILE * TILES, a = 0.27, b = 0.24, lens = atan2(HIGH / px / 2, FAR) * 360 / PI, tip = V(9.6, top * RISE + 6.96, 1.4), right = V(cos(a), 0, -sin(a)), up = V(-sin(a) * sin(b), cos(b), -cos(a) * sin(b)), back = V(sin(a) * cos(b), sin(b), cos(a) * cos(b))
  // the middle of the picture: from left to right the middle of the house (it goes from -15.4 to 16.7), the tip of the rocket 78 points under the upper edge
  const mid = V().addScaledVector(right, 0.65).addScaledVector(up, tip.dot(up) - (HIGH / 2 - 78) / px)
  let from = 0; s.view.own = c => { c.position.copy(mid).addScaledVector(back, FAR); c.up.set(0, 1, 0); c.lookAt(mid); c.fov = lens; c.near = FAR - 160; c.far = FAR + 260; c.setViewOffset(WIDE, HIGH, -EDGE, from - EDGE, W, H) }
  const one = new OffscreenCanvas(WIDE, TILE), og = one.getContext('2d', { willReadFrequently: true }), all = new OffscreenCanvas(WIDE, HIGH), ag = all.getContext('2d')
  const tile = (h, k) => { from = k * TILE; const y = mid.y + (HIGH / 2 - from - TILE / 2) / px / cos(b); eye.view = () => ({ to: V(2.2, y, 1), a, b, lens: 9, r: TILE / px / 2 / tan(9 * PI / 360) }); for (let i = 0; i < 6; i++) { shows = false; game.frame(0); shows = true; hour(h); picture.edge.value = 0; if (i > 3) look(); else { fresh(); draw() } } og.drawImage(rc, EDGE, EDGE, WIDE, TILE, 0, 0, WIDE, TILE); return og.getImageData(0, 0, WIDE, TILE) }
  for (const h of ['day', 'evening']) { for (let k = 0; k < TILES; k++) {
    const q = tile(h, k), d = q.data, last = k === TILES - 1
    if (last) { land(false); const o = tile(h, k).data; land(true); for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < WIDE; x++, i += 4) { const m = smooth(x, 0, 150) * smooth(WIDE - 1 - x, 0, 86), n = smooth(TILE - 1 - y, 0, 90); for (let c = 0; c < 3; c++) { const v = o[i + c] + (d[i + c] - o[i + c]) * m, p = d[(y * WIDE + 1) * 4 + c]; d[i + c] = x < 2 ? o[i + c] : p + (v - p) * n } } }
    // the colour around the house is a little different from height to height: here it is the same everywhere
    const rows = [0, 1, 2].map(c => Array.from({ length: TILE }, (_, y) => { let n = 0; for (let x = 0; x < 8; x++) n += d[(y * WIDE + x) * 4 + c]; return n / 8 })), soft = rows.map(r => r.map((_, y) => { let n = 0, m = 0; for (let i = max(0, y - 40); i < min(TILE, y + 41); i++) { n += r[i]; m++ } return n / m }))
    for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < WIDE; x++, i += 4) { const edge = min(x, WIDE - 1 - x, k ? 99 : y, last ? TILE - 1 - y : 99), m = smooth(edge, 1, 14); for (let c = 0; c < 3; c++) { const P = PLAIN[h][c], v = d[i + c] + P - soft[c][y]; d[i + c] = round(P + (v - P) * m) } }
    og.putImageData(q, 0, 0); ag.drawImage(one, 0, k * TILE); await send(`rec/house-strip/${h}-${k + 1}.png`, one.convertToBlob({ type: 'image/png' }))
  } await send(`rec/house-strip/${h}.jpg`, all.convertToBlob({ type: 'image/jpeg', quality: 0.9 })); small(h, all) }
  out.push(`${px.toFixed(3)} points for a metre`)
  // where things are, in per cent of the whole picture
  from = 0; s.view.put(); const c = s.camera; c.setViewOffset(WIDE, HIGH, 0, 0, WIDE, HIGH); c.updateMatrixWorld(); const { LIFT } = await import('/world/house/plan.js'), z = LIFT.z + LIFT.d / 2, pc = (x, y, z) => at_(V(x, y, z)).map(v => (v * 100).toFixed(2)), l = LIFT.x - LIFT.w / 2, r = LIFT.x + LIFT.w / 2
  out.push(`boards of the roof, front edge, left and right: ${pc(-10, top * RISE, 10)} ${pc(15, top * RISE, 10)}`, `the ground at the front wall, left and right: ${pc(-10, -0.86, 10)} ${pc(15, -0.86, 10)}`, `one floor: ${(pc(0, 0, 0)[1] - pc(0, RISE, 0)[1]).toFixed(3)}`, ...[0, 1, 12, 23, 24].map(f => `floor ${f}: front edge at the left ${pc(-10, f * RISE, 10)}; the shaft, front: ${pc(l, f * RISE, z)} to ${pc(r, f * RISE, z)}, back: ${pc(l, f * RISE, LIFT.z - LIFT.d / 2)} to ${pc(r, f * RISE, LIFT.z - LIFT.d / 2)}`))
} catch (e) { out.push('ERR ' + e.stack) }
await end('trailer-house-strip')
