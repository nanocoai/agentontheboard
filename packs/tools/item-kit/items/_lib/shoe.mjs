// SPDX-License-Identifier: Apache-2.0
// A sport shoe (slot feet): the one for the foot at +X (`kneeR`; the apps mirror it for the other foot), the origin on
// the floor under the ankle, the toes to +Z. Made around the default cast's foot: 0.175 m wide, 0.25 m long and 0.13
// m tall, from 0.08 m behind the ankle to 0.17 m in front of it. The upper is a rounded box bent into a shoe: narrow at
// the heel, low at the toe.
import { hex } from './cloth.mjs';

const W = 0.19, L = 0.272, Z0 = -0.095, H = 0.128;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const widthAt = (t) => 0.8 + 0.2 * smooth(0.05, 0.55, t), heightAt = (t) => 1 - 0.46 * smooth(0.42, 1.0, t);

// o: { upper, accent, sole, laces, studs (boots), metal (a gold upper), outsole (a court shoe's), toecap (colour) }
export function buildShoe(THREE, k, o) {
  const lift = o.studs ? 0.012 : 0, soleH = o.outsole ? 0.03 : 0.022, base = lift + soleH;
  const upper = o.metal ? k.mat.gold('upper', hex(o.upper), { roughness: 0.18 }) : k.mat.satin('upper', hex(o.upper), { roughness: 0.42 }),
    accent = k.mat.gloss('accent', hex(o.accent), { roughness: 0.3 }), sole = k.mat.plastic('sole', hex(o.sole), { roughness: 0.55 }),
    laces = k.mat.fabric('laces', hex(o.laces), { roughness: 0.8 }), dark = k.mat.rubber('opening', 0x17191e);
  const tOf = (z) => (z - Z0) / L, topAt = (z) => base + H * heightAt(tOf(z));
  // the upper
  const up = k.box([W * 0.94, H, L], { r: 0.052, seg: 4 });
  k.warp(up, (x, y, z) => { const zz = z + Z0 + L / 2, t = tOf(zz), yy = (y + H / 2) * (y > -H / 2 + 0.02 ? heightAt(t) : 1); return [x * widthAt(t), base + yy, zz]; });
  k.add(upper, up, { crease: 55 });
  // the sole (and a court shoe's outsole in its own colour)
  const so = k.box([W, soleH, L + 0.012], { r: 0.009, seg: 2 });
  k.warp(so, (x, y, z) => { const zz = z + Z0 + L / 2, t = tOf(zz); return [x * widthAt(t) * 1.02, lift + soleH / 2 + y + 0.01 * smooth(0.86, 1.02, t) * (y > 0 ? 1 : 0.5), zz]; });
  k.add(sole, so, { crease: 45 });
  if (o.outsole) { const os = k.box([W * 1.005, 0.008, L + 0.014], { r: 0.003, seg: 1 }); k.warp(os, (x, y, z) => { const zz = z + Z0 + L / 2; return [x * widthAt(tOf(zz)) * 1.025, 0.004 + y, zz]; }); k.add(accent, os, { crease: 45 }); }
  // studs under a boot's sole
  if (o.studs) for (const [x, z] of [[0.045, 0.13], [-0.045, 0.13], [0.05, 0.055], [-0.05, 0.055], [0.04, -0.06], [-0.04, -0.06]]) k.add(o.metal ? upper : sole, k.cyl(0.012, lift + 0.004, { rTop: 0.014, seg: 10, bevel: 0.002, at: [x * widthAt(tOf(z)), (lift + 0.004) / 2, z] }), { crease: 40 });
  // the ankle opening, where the leg goes in
  k.add(dark, k.cyl(0.05, 0.01, { seg: 24, bevel: 0.002, scale: [1, 1, 1.2], at: [0, topAt(-0.03) - 0.003, -0.03] }), { crease: 40 });
  // laces across the instep, following its slope
  for (let i = 0; i < 4; i++) { const z = 0.03 + i * 0.026, y = topAt(z), slope = Math.atan2(topAt(z + 0.01) - topAt(z - 0.01), 0.02);
    k.add(laces, k.box([0.07 - i * 0.004, 0.008, 0.011], { r: 0.0035, seg: 2, rot: [-slope, 0, 0], at: [0, y + 0.001, z] }), { crease: 40 }); }
  // a stripe along the outer side (+X) and a heel tab; a court shoe's toe cap
  const side = (t, y) => [W * 0.47 * widthAt(t) + 0.003, base + y, Z0 + L * t];
  k.add(accent, k.sweep([side(0.14, 0.085), side(0.3, 0.07), side(0.48, 0.052), side(0.62, 0.04)], 0.009, { seg: 20, radial: 8, squash: 0.35, up: [1, 0, 0] }), { crease: 60 });
  k.add(accent, k.sweep([side(0.2, 0.05), side(0.36, 0.035), side(0.52, 0.025)], 0.0065, { seg: 16, radial: 8, squash: 0.35, up: [1, 0, 0] }), { crease: 60 });
  k.add(accent, k.box([0.05, 0.06, 0.012], { r: 0.008, seg: 2, at: [0, base + 0.07, Z0 - 0.002] }), { crease: 40 });
  if (o.toecap) { const tc = k.sphere(0.1, { w: 24, h: 12, theta: Math.PI / 2, scale: [0.95, 0.5, 0.75] }); k.warp(tc, (x, y, z) => [x * 0.93, base + 0.002 + y * 0.9, 0.118 + Math.max(0, z) * 0.75 + Math.min(0, z) * 0.2]); k.add(accent, tc, { crease: 50 }); }
}
