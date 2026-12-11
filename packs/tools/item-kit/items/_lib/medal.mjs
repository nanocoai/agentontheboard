// SPDX-License-Identifier: Apache-2.0
// A medal on a little stand for the trophy shelf: a dark stand with a crossbar, the ribbon hanging from it in a V down
// to the medal, which has a raised rim, a laurel ring of dots and its place in block digits.
import { numberRects } from './digits.mjs';
import { hex } from './cloth.mjs';

export function buildMedal(THREE, k, { metal, ribbon, stripe, place }) {
  const m = k.mat.gold('metal', hex(metal), { roughness: 0.2 }), stand = k.mat.gloss('stand', 0x23262f, { roughness: 0.3 }), rib = k.mat.satin('ribbon', hex(ribbon), { roughness: 0.55 }),
    str = k.mat.satin('stripe', hex(stripe), { roughness: 0.55 }), deep = k.mat.gold('deep', new THREE.Color(hex(metal)).multiplyScalar(0.6).getHex(), { roughness: 0.35 });
  // the stand: a base, a post on each side and a crossbar
  k.add(stand, k.box([0.2, 0.022, 0.09], { r: 0.008, seg: 2, at: [0, 0.011, 0] }), { crease: 40 });
  for (const s of [-1, 1]) k.add(stand, k.cyl(0.007, 0.27, { seg: 12, at: [s * 0.085, 0.022 + 0.135, -0.02] }));
  k.add(stand, k.cyl(0.007, 0.184, { axis: 'x', seg: 12, at: [0, 0.29, -0.02] }));
  // the ribbon: two bands from the bar down to the medal's ring, each with a stripe down its middle
  const top = 0.288, ring = 0.145;
  for (const s of [-1, 1]) {
    const a = new THREE.Vector3(s * 0.05, top, -0.012), b = new THREE.Vector3(s * 0.008, ring, -0.004), d = b.clone().sub(a), len = d.length(), ang = Math.atan2(d.x, -d.y);
    k.add(rib, k.box([0.034, len, 0.003], { at: a.clone().addScaledVector(d, 0.5).toArray(), rot: [0, 0, ang] }));
    k.add(str, k.box([0.011, len, 0.004], { at: a.clone().addScaledVector(d, 0.5).add(new THREE.Vector3(0, 0, 0.0007)).toArray(), rot: [0, 0, ang] }));
  }
  // the medal
  const R = 0.052, cy = ring - R - 0.006;
  k.add(m, k.torus(0.009, 0.0028, { axis: 'z', radial: 8, tubular: 20, at: [0, ring - 0.002, -0.004] }));
  k.add(m, k.cyl(R, 0.008, { axis: 'z', seg: 40, bevel: 0.0025, at: [0, cy, 0] }), { crease: 35 });
  k.add(m, k.torus(R - 0.004, 0.0035, { axis: 'z', radial: 8, tubular: 48, at: [0, cy, 0.0042] }));
  for (let i = 0; i < 18; i++) { const t = (i / 18) * Math.PI * 2; if (Math.abs(Math.sin(t / 2)) < 0.17) continue; k.add(deep, k.sphere(0.0042, { w: 8, h: 6, scale: [1, 1, 0.6], at: [Math.sin(t) * (R - 0.014), cy + Math.cos(t) * (R - 0.014), 0.0045] })); }
  const { rects } = numberRects(place), sc = 0.042 / 9;
  for (const [x, y, w, h] of rects) k.add(deep, k.box([w * sc, h * sc, 0.003], { at: [(x + w / 2) * sc, cy - 0.021 + (y + h / 2) * sc, 0.0052] }));
}
