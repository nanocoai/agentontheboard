// SPDX-License-Identifier: Apache-2.0
// Cap: a six-panel cap with piped seams, a top button, a curved visor and a star badge.
// Hat anchor: the origin is the top of a 0.5 m head (a sphere of radius 0.25 centred 0.25 m below the origin).
export default {
  id: 'cap', name: 'Cap', kind: 'wearable', slot: 'hat', rarity: 'common', colour: '#3b7cf5', order: 1,
  description: 'A soft six-panel cap with a curved visor.',
  build(THREE, k) {
    const C = -0.25, RX = 0.272, RY = 0.3, YB = -0.13; // dome: an ellipsoid around the head's centre, open below YB
    const fabric = k.mat.fabric('cap', k.P.blue, { roughness: 0.78 }), visor = k.mat.satin('visor', 0x1f3f8f), piping = k.mat.satin('piping', 0x2a5fd0), badge = k.mat.plastic('badge', k.P.white);
    const sb = Math.asin((YB - C) / RY), dome = (ro, ry) => { const out = []; for (let i = 0; i <= 13; i++) { const s = sb + ((Math.PI / 2 - sb) * i) / 13; out.push([ro * Math.cos(s), C + ry * Math.sin(s)]); } return out; };
    const outer = dome(RX, RY), inner = dome(RX - 0.014, RY - 0.014).reverse();
    k.add(fabric, k.lathe([...outer, ...inner, outer[0]], { seg: 48 }), { crease: 60 });
    k.add(fabric, k.sphere(0.024, { w: 16, h: 8, at: [0, C + RY - 0.004, 0], scale: [1, 0.55, 1] }));
    // the sweatband edge and the six seams
    k.add(visor, k.band(RX * Math.cos(sb) - 0.016, RX * Math.cos(sb) + 0.004, 0.02, { at: [0, YB + 0.006, 0], seg: 48 }));
    for (let i = 0; i < 6; i++) {
      const phi = ((i + 0.5) / 6) * Math.PI * 2, pts = [];
      for (let j = 0; j <= 8; j++) { const s = sb + 0.05 + ((Math.PI / 2 - sb - 0.12) * j) / 8, r = (RX + 0.002) * Math.cos(s); pts.push([Math.sin(phi) * r, C + (RY + 0.002) * Math.sin(s), Math.cos(phi) * r]); }
      k.add(piping, k.sweep(pts, 0.0035, { seg: 12, radial: 5, capSteps: 2 }));
    }
    // the visor: a crescent in the XZ plane, curved down at the sides and the front
    const shape = new THREE.Shape(), n = 24;
    for (let i = 0; i <= n; i++) { const t = Math.PI * (i / n); const p = [0.262 * Math.cos(t), 0.035 + 0.385 * Math.sin(t)]; i ? shape.lineTo(p[0], p[1]) : shape.moveTo(p[0], p[1]); }
    for (let i = n; i >= 0; i--) { const t = Math.PI * (i / n); shape.lineTo(0.25 * Math.cos(t), 0.25 * Math.sin(t) - 0.004); }
    const v = k.extrude(shape, 0.012, { bevel: 0.004, curveSeg: 4 });
    v.rotateX(Math.PI / 2); // the shape's y (forward) -> +z, its thickness -> y
    // the inner edge stays on the rim; towards its outer edge the visor bends down, more at the sides
    k.warp(v, (x, y, z) => { const t = Math.min(1, Math.max(0, (z - Math.sqrt(Math.max(0, 0.0625 - x * x))) / 0.17)); return [x, YB - 0.004 + y - (0.5 * x * x + 0.03) * t, z]; });
    k.add(visor, v, { crease: 50 });
    // the badge: a star on the front panel, on the dome's surface
    const s0 = Math.asin((-0.055 - C) / RY), pz = RX * Math.cos(s0), ny = Math.sin(s0) / RY, nz = Math.cos(s0) / RX, tilt = Math.atan2(ny, nz);
    k.add(badge, k.extrude(k.star(5, 0.042, 0.019), 0.008, { bevel: 0.002, rot: [-tilt, 0, 0], at: [0, -0.055 + Math.sin(tilt) * 0.004, pz + Math.cos(tilt) * 0.004] }), { crease: 30 });
  },
};
