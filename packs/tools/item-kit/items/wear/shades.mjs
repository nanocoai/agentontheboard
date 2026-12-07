// SPDX-License-Identifier: Apache-2.0
// Shades: bold sunglasses pushed up on top of the head, the arms resting back over the head.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'shades', name: 'Shades', kind: 'wearable', slot: 'hat', rarity: 'rare', colour: '#1d2433', order: 4,
  description: 'Sunglasses, pushed up. Too cool for the screen glare.',
  icon: { yaw: 22, pitch: 26 },
  build(THREE, k) {
    const C = -0.25, frame = k.mat.gloss('frame', 0x1d2030, { roughness: 0.2 }), lens = k.mat.gloss('lens', 0x3a2a6e, { roughness: 0.04, metalness: 0.55 }), hinge = k.mat.gold('hinge');
    // a lens outline: a soft rounded rectangle, a little deeper on the outer side; grow > 0 for the rim around it
    const L = 0.083, W = 0.135, H = 0.092;
    const outline = (cx, grow = 0) => { const pts = [];
      for (let i = 0; i < 44; i++) { const t = (i / 44) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t), out = Math.sign(cx) * c > 0 ? 1.06 : 1;
        pts.push(new THREE.Vector2(cx + Math.sign(c) * Math.abs(c) ** 0.5 * (W / 2 + grow), Math.sign(sn) * Math.abs(sn) ** 0.6 * (H / 2 + grow) * (sn < 0 ? out : 1))); }
      return new THREE.Shape(pts); };
    // the front, built flat (in x and y, facing +Z): two rims with their lenses, a bridge, gold hinges
    const parts = [];
    for (const cx of [-L, L]) {
      const rim = outline(cx, 0.015); rim.holes.push(k.hole(outline(cx)));
      parts.push([frame, k.extrude(rim, 0.016, { bevel: 0.005, curveSeg: 6 })], [lens, k.extrude(outline(cx), 0.006, { bevel: 0.002, curveSeg: 6 })]);
      parts.push([hinge, k.box([0.016, 0.022, 0.012], { r: 0.004, at: [Math.sign(cx) * 0.164, 0.02, -0.012] })]);
    }
    parts.push([frame, k.sweep([[-0.03, 0.024, 0.002], [0, 0.031, 0.006], [0.03, 0.024, 0.002]], 0.0065, { seg: 10, radial: 8 })]); // the bridge
    // on the head: the middle of the front on the head at 62 degrees up, the lenses turned to face up and forward
    const e = (62 * Math.PI) / 180, tilt = (50 * Math.PI) / 180, P = new THREE.Vector3(0, C + 0.262 * Math.sin(e), 0.262 * Math.cos(e));
    const toHead = (v) => { v.z -= 0.75 * v.x * v.x; return v.applyAxisAngle(new THREE.Vector3(1, 0, 0), -tilt).add(P); }; // a slight wrap, then on the head
    for (const [m, g] of parts) { k.warp(g, (x, y, z) => toHead(new THREE.Vector3(x, y, z)).toArray()); k.add(m, g, { crease: 38 }); }
    // the arms: from the hinges back over the head, ending in soft tips
    for (const s of [-1, 1]) {
      const pts = [toHead(new THREE.Vector3(s * 0.166, 0.02, -0.014)).toArray()];
      for (let i = 1; i <= 8; i++) { const b = e + 0.16 + (i / 8) * 1.0, x = s * (0.158 - i * 0.004), rr = Math.sqrt(0.258 * 0.258 - x * x); pts.push([x, C + rr * Math.sin(b), rr * Math.cos(b)]); }
      k.add(frame, k.sweep(pts, (t) => 0.0062 * (t > 0.85 ? 1.3 : 1), { seg: 28, radial: 8 }));
    }
  },
};
