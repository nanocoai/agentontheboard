// SPDX-License-Identifier: Apache-2.0
// Sport shades: wraparound sport sunglasses with one mirrored shield lens, pushed up on top of the head.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'sport-shades', name: 'Sport shades', kind: 'wearable', slot: 'hat', rarity: 'rare', colour: '#3fa9f5', order: 22, themes: ['padel'],
  description: 'Wraparound shades with a mirror lens. For the sunny court.',
  icon: { yaw: 22, pitch: 26 },
  build(THREE, k) {
    const C = -0.25, frame = k.mat.gloss('frame', 0xf4f6f8, { roughness: 0.22 }), lens = k.mat.gloss('lens', 0x3fa9f5, { roughness: 0.03, metalness: 0.85 }), tip = k.mat.rubber('tips', 0xff5a1f);
    // the shield lens: one wide curved piece, a little deeper at the outer sides; the frame along its top
    const shield = new THREE.Shape(), n = 40, Wd = 0.3, top = 0.036;
    for (let i = 0; i <= n; i++) { const x = -Wd / 2 + (Wd * i) / n, e = Math.abs(x) / (Wd / 2); i ? shield.lineTo(x, top) : shield.moveTo(x, top); }
    for (let i = n; i >= 0; i--) { const x = -Wd / 2 + (Wd * i) / n, e = Math.abs(x) / (Wd / 2), nose = Math.exp(-((x / 0.022) ** 2)) * 0.03; shield.lineTo(x, -0.034 - 0.012 * e * e + nose * (1 - e) + 0.03 * e ** 6); }
    const parts = [[lens, k.extrude(shield, 0.005, { bevel: 0.0015, curveSeg: 4 })], [frame, k.box([Wd + 0.012, 0.014, 0.016], { r: 0.006, seg: 2, at: [0, top + 0.002, -0.003] })]];
    for (const s of [-1, 1]) parts.push([frame, k.box([0.016, 0.03, 0.016], { r: 0.005, at: [s * (Wd / 2 + 0.004), top - 0.01, -0.006] })]);
    // on the head: wrapped round the front, then turned up onto the top of the head
    const e = (60 * Math.PI) / 180, tilt = (52 * Math.PI) / 180, P = new THREE.Vector3(0, C + 0.262 * Math.sin(e), 0.262 * Math.cos(e));
    const toHead = (v) => { v.z -= 1.5 * v.x * v.x; return v.applyAxisAngle(new THREE.Vector3(1, 0, 0), -tilt).add(P); };
    for (const [m, g] of parts) { k.warp(g, (x, y, z) => toHead(new THREE.Vector3(x, y, z)).toArray()); k.add(m, g, { crease: 40 }); }
    // the arms back over the head, with rubber tips
    for (const s of [-1, 1]) {
      const pts = [toHead(new THREE.Vector3(s * (Wd / 2 + 0.004), top - 0.01, -0.008)).toArray()];
      for (let i = 1; i <= 8; i++) { const b = e + 0.2 + (i / 8) * 0.95, x = s * (0.15 - i * 0.004), rr = Math.sqrt(0.258 * 0.258 - x * x); pts.push([x, C + rr * Math.sin(b), rr * Math.cos(b)]); }
      k.add(frame, k.sweep(pts.slice(0, 7), 0.0058, { seg: 22, radial: 8 }));
      k.add(tip, k.sweep(pts.slice(6), 0.0075, { seg: 8, radial: 8 }));
    }
  },
};
