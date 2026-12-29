// SPDX-License-Identifier: Apache-2.0
// The cabin of the lift with a robot in it, and nothing around it: for the small lift that rides along the very tall picture
// (house-strip.js: the same eye, the same number of points for a metre). It is taken on black and on white: what is the same on
// both is solid.
const PX = 1120 / 34.6, BIG = 4
try {
  quiet(); rich(); both(); near(6); fuel(0.86); G.whole(true); await dressed(); people.all.splice(0, 1e9, rider('beep', () => 0)); who('beep').worn = {}; clock(); go(40)
  const keepers = new Set(); s.lift.mesh.traverse(o => keepers.add(o)); for (const l of people.crowd.lots) for (const q of l) for (const m of q.meshes ?? [q.mesh ?? q]) m?.traverse?.(o => keepers.add(o)); s.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine) && !keepers.has(o)) o.layers.mask = 0 })
  view(() => ({ to: V(CABIN.x, 1.3, CABIN.z), a: 0.27, b: 0.24, r: 60, lens: atan2(H / (PX * BIG) / 2, 60) * 360 / PI }))
  for (const h of ['day', 'evening']) {
    const shot = c => { hour(h); s.scene.background.setRGB(c, c, c); picture.edge.value = 0; picture.glow.value = 0; for (let i = 0; i < 3; i++) look(); return rg.getImageData(0, 0, W, H).data }; go(1); const w = shot(1), b = shot(0), n = W * H, o = new ImageData(W, H), d = o.data, W0 = w[0], B0 = b[0]; let x0 = W, x1 = 0, y0 = H, y1 = 0
    for (let i = 0; i < n; i++) { const k = i * 4, a = clamp(1 - ((w[k] - b[k]) + (w[k + 1] - b[k + 1]) + (w[k + 2] - b[k + 2])) / 3 / (W0 - B0)); if (a > 0.02) { const x = i % W, y = (i / W) | 0; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) } for (let c = 0; c < 3; c++) d[k + c] = a > 0.02 ? min(255, (b[k + c] - B0 * (1 - a)) / a) : 0; d[k + 3] = a > 0.02 ? round(a * 255) : 0 }
    const big = new OffscreenCanvas(W, H); big.getContext('2d').putImageData(o, 0, 0); const cw = 80, ch = 100, X = (x0 + x1 + 1) / 2 - cw * BIG / 2, Y = y1 + 1 - (ch - 2) * BIG
    for (const k of [1, 2]) { const out_ = new OffscreenCanvas(cw * k, ch * k), g = out_.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, X, Y, cw * BIG, ch * BIG, 0, 0, cw * k, ch * k); await send(`rec/house-strip/cabin-${h}${k > 1 ? '-2x' : ''}.png`, out_.convertToBlob({ type: 'image/png' })) }
    const show = new OffscreenCanvas(480, 270), g = show.getContext('2d'); g.fillStyle = h === 'day' ? '#fcf3e5' : '#35457b'; g.fillRect(0, 0, 480, 270); g.drawImage(big, 0, 0, W, H, 0, 0, W * 270 / H, 270); keep.push([h, show]); out.push(`${h}: the cabin is ${((x1 - x0 + 1) / BIG).toFixed(1)} x ${((y1 - y0 + 1) / BIG).toFixed(1)} points; plain colours ${W0} ${B0}`)
    // its floor in the picture, and how far its middle is from the middle of the shaft
    const f = at_(V(CABIN.x, 0, CABIN.z)); out.push(`the middle of its floor: ${((f[0] * W - X) / BIG).toFixed(1)}, ${((f[1] * H - Y) / BIG).toFixed(1)} of ${cw} x ${ch}`)
  }
} catch (e) { out.push('ERR ' + e.stack) }
await end('trailer-house-cabin')
