// SPDX-License-Identifier: Apache-2.0
// A football shirt for the shop's picture (slot shirt): a jersey with short sleeves (long for a keeper), a collar and
// cuffs in the second colour, its pattern in stretches of the two colours, a crest on the chest and the number on the
// back in the kit's block digits. A worn shirt is drawn by the apps on the wearer's body from the same look (the
// item's `shirt`): client/app/shop/shirt_art.gd uses the same digits and the same pattern rule as `secondAt` here.
// The origin is the middle of the hem.
import { numberRects } from './digits.mjs';
import { onSurface, hex } from './cloth.mjs';

// whether the pattern shows the second colour at a point of the shirt: u round it (0 the front, 0.25 the wearer's left
// at +X), v up it (0 the hem, 1 the shoulders)
export function secondAt(pattern, u, v) {
  const s = Math.sin(u * 2 * Math.PI), c = Math.cos(u * 2 * Math.PI);
  switch (pattern) {
    case 'stripes': return Math.floor(u * 16 + 0.5) % 2 === 1; // eight of each round, the main colour down the front
    case 'hoops': return Math.floor(v * 6) % 2 === 1;
    case 'sash': return c > 0.05 && Math.abs(s - (1.9 * v - 0.95)) < 0.26; // the wearer's left shoulder to the right hip
    case 'halves': return s < 0; // the wearer's right half
    default: return false;
  }
}

const SH = 0.78, Y_SH = 0.5, Y_NECK = 0.595; // the share of v below the shoulder line, its height, the neck's height
// the torso's v at a height share h (0 the hem, 1 the neck)
export function vOfH(h) {
  const y = Math.min(1, Math.max(0, h)) * Y_NECK;
  return y <= Y_SH ? (y / Y_SH) * SH : SH + (1 - SH) * (Math.asin(Math.min(1, (y - Y_SH) / (Y_NECK - Y_SH))) / (Math.PI / 2));
}
// the body's colour stretches, which tile it exactly (each its own piece of the shell, so no colour lies on another):
// [u0(v), u1(v), v0, v1, second]: u round from the front between u0 and u1 at the height v, v from v0 to v1; the same
// stretches as secondAt (the sash: the share of the height h = y / the neck's height)
const hOfV = (v) => (v <= SH ? (v / SH) * Y_SH : Y_SH + (Y_NECK - Y_SH) * Math.sin(((v - SH) / (1 - SH)) * Math.PI / 2)) / Y_NECK;
const sashAt = (v, side) => Math.asin(Math.min(0.985, Math.max(-0.985, 1.9 * hOfV(v) - 0.95 + side * 0.26))) / (2 * Math.PI);
export function stretches(pattern) {
  const k = (x) => () => x;
  if (pattern === 'stripes') return Array.from({ length: 16 }, (_, i) => [k((i - 0.5) / 16), k((i + 0.5) / 16), 0, 1, i % 2 === 1]);
  if (pattern === 'halves') return [[k(0), k(0.5), 0, 1, false], [k(0.5), k(1), 0, 1, true]];
  if (pattern === 'hoops') return Array.from({ length: 6 }, (_, i) => [k(0), k(1), vOfH(i / 6), vOfH((i + 1) / 6), i % 2 === 1]);
  if (pattern === 'sash') return [[(v) => sashAt(v, -1), (v) => sashAt(v, 1), 0, 1, true], [(v) => sashAt(v, 1), (v) => 1 + sashAt(v, -1), 0, 1, false]];
  return [[k(0), k(1), 0, 1, false]];
}
// the colour of the panel behind the number on a busy pattern (stripes, hoops): the one of the main and second
// colours that is not the number's (the second when the number has its own)
export const panelIsMain = (look) => (look.pattern === 'stripes' || look.pattern === 'hoops') && String(look.colours[2] ?? look.colours[1]).toLowerCase() === String(look.colours[1]).toLowerCase();
// the torso's half-width and half-depth at height y (below the shoulder line)
const halfW = (y) => 0.235 + 0.03 * Math.sin(Math.min(1, y / Y_SH) * Math.PI / 2), halfD = (y) => 0.13 + 0.018 * Math.sin(Math.min(1, y / Y_SH) * Math.PI / 2);
// u round, v up: the body to the shoulder line, then the shoulders round in to the neck
export function torso(u, v) {
  const phi = u * 2 * Math.PI;
  if (v <= SH) { const y = (v / SH) * Y_SH; return [halfW(y) * Math.sin(phi), y, halfD(y) * Math.cos(phi)]; }
  const t = (v - SH) / (1 - SH), c = Math.cos(t * Math.PI / 2), a = 0.118 + (halfW(Y_SH) - 0.118) * c, b = 0.098 + (halfD(Y_SH) - 0.098) * c;
  return [a * Math.sin(phi), Y_SH + (Y_NECK - Y_SH) * Math.sin(t * Math.PI / 2), b * Math.cos(phi)];
}

// look: { pattern, colours: [main, second, number?], number, long (sleeves), crest (colour) }
export function buildShirt(THREE, k, look) {
  const [c1, c2, c3 = c2] = look.colours.map(hex), main = k.mat.fabric('shirt', c1, { roughness: 0.78 }), second = k.mat.fabric('trim', c2, { roughness: 0.78 }),
    inside = k.mat.fabric('inside', new THREE.Color(c1).multiplyScalar(0.62).getHex(), { roughness: 0.9 }),
    num = c3 === c2 ? second : k.mat.satin('number', c3, { roughness: 0.5 }), crest = k.mat.gold('crest', 0xf0c14b, { roughness: 0.28 });
  // the body: a thin shell made of the pattern's stretches, each in its colour, the inside darker
  for (const [u0, u1, v0, v1, two] of stretches(look.pattern)) {
    const fn = (p, q) => { const v = v0 + (v1 - v0) * q, a = u0(v), b = u1(v); return torso(a + (b - a) * p, v); };
    const span = Math.max(u1(v0) - u0(v0), u1(v1) - u0(v1)), part = k.slab(fn, Math.max(2, Math.round(span * 36)), Math.max(2, Math.ceil((v1 - v0) * 16)), 0.008);
    k.add(two ? second : main, part.front, { crease: 70 }); k.add(inside, part.back, { crease: 70 }); k.add(two ? second : main, part.edge, { crease: 70 });
  }
  // the sleeves: tubes from the shoulders out and down, the cuff in the second colour (halves: the wearer's right
  // sleeve in the second colour, its cuff in the main one)
  const L = look.long ? 0.4 : 0.19;
  for (const s of [-1, 1]) {
    const swap = look.pattern === 'halves' && s < 0, sm = swap ? second : main, sc = swap ? main : second;
    const A = new THREE.Vector3(s * 0.2, 0.455, 0), d = new THREE.Vector3(s * Math.cos(0.6), -Math.sin(0.6), 0), e1 = new THREE.Vector3(0, 0, 1), e2 = new THREE.Vector3().crossVectors(d, e1);
    const sleeve = (u, v) => { const r = 0.09 - 0.016 * v - (look.long ? 0.018 * v : 0), a = u * 2 * Math.PI * s, P = A.clone().addScaledVector(d, L * v).addScaledVector(e1, Math.cos(a) * r).addScaledVector(e2, Math.sin(a) * r * s); return [P.x, P.y, P.z]; };
    for (const [v0, v1, m, nv] of [[0, 0.84, sm, 5], [0.84, 1, sc, 2]]) {
      const sl = k.slab((u, v) => sleeve(u, v0 + (v1 - v0) * v), 18, nv, 0.008);
      k.add(m, sl.front, { crease: 70 }); k.add(inside, sl.back, { crease: 70 }); k.add(m, sl.edge, { crease: 70 });
    }
  }
  // the collar
  k.add(second, k.torus(0.118, 0.015, { radial: 8, tubular: 40, at: [0, Y_NECK + 0.004, 0], scale: [1, 1, 0.83] }));
  // the number on the back, read from behind (the first digit at the wearer's left, +X); on a patterned shirt it stands on
  // a panel of the second colour
  const back = (x, y) => { const a = halfW(y), b = halfD(y), q = Math.max(0, 1 - (x / a) ** 2), z = -b * Math.sqrt(q), n = new THREE.Vector3(x / (a * a), 0, z / (b * b)).normalize(); return { p: [x, y, z], n: [n.x, n.y, n.z] }; };
  const { rects, width } = numberRects(look.number), sc = 0.2 / 9, y0 = 0.165;
  if (look.pattern === 'stripes' || look.pattern === 'hoops') { const w = width * sc / 2 + 0.035, pnl = onSurface(k, back, w, -w, y0 - 0.03, y0 + 0.23, 0.0056, 0.0016, 10, 6); for (const g of [pnl.front, pnl.back, pnl.edge]) k.add(panelIsMain(look) ? main : second, g, { crease: 60 }); }
  for (const [x, y, w, h] of rects) { const d = onSurface(k, back, -x * sc, -(x + w) * sc, y0 + y * sc, y0 + (y + h) * sc, 0.0078, 0.0028, 3, 3); for (const g of [d.front, d.back, d.edge]) k.add(num, g, { crease: 30 }); }
  // a crest on the wearer's left chest
  const cx = 0.1, cy = 0.405, a = halfW(cy), b = halfD(cy), cz = b * Math.sqrt(1 - (cx / a) ** 2), yaw = Math.atan2(cx / (a * a), cz / (b * b));
  const shield = new THREE.Shape(); shield.moveTo(-0.032, 0.036); shield.lineTo(0.032, 0.036); shield.lineTo(0.032, 0.004); shield.quadraticCurveTo(0.03, -0.03, 0, -0.044); shield.quadraticCurveTo(-0.03, -0.03, -0.032, 0.004); shield.lineTo(-0.032, 0.036);
  k.add(crest, k.extrude(shield, 0.006, { bevel: 0.0018, curveSeg: 6, rot: [0, yaw, 0], at: [cx + Math.sin(yaw) * 0.006, cy, cz + Math.cos(yaw) * 0.006] }), { crease: 35 });
  k.add(main, k.extrude(k.star(5, 0.017, 0.0075), 0.004, { bevel: 0.001, rot: [0, yaw, 0], at: [cx + Math.sin(yaw) * 0.0095, cy + 0.002, cz + Math.cos(yaw) * 0.0095] }), { crease: 30 });
}
