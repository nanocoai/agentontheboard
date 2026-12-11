// SPDX-License-Identifier: Apache-2.0
// A padel racket (slot racket): the end of the grip at the origin, the head up (+Y), the face to +Z; 0.46 m long like
// the apps' racket made by code (client/app/padel/padel_racket.gd: the head's middle 0.3 m up, the grip below 0.14 m).
// The head's shape is round (control), a teardrop (all-round) or a diamond (power); a solid face with holes through it
// (dark pins), a frame round it, a throat, a grip with an overgrip, and the face's art on both sides.
import { hex } from './cloth.mjs';

const Y = 0.305;
// the head's outline round its middle (x, y), from the top, clockwise seen from the front
export function outline(shape, n = 72) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, s = Math.sin(t), c = Math.cos(t);
    if (shape === 'diamond') pts.push([0.13 * s * (1 - 0.3 * Math.max(0, c) ** 2) * (1 + 0.04 * c), (c > 0 ? 0.152 : 0.13) * c + 0.008 * (1 - c * c)]);
    else if (shape === 'teardrop') pts.push([0.129 * s * (1 + 0.07 * c), (c > 0 ? 0.146 : 0.133) * c]);
    else pts.push([0.128 * s, 0.14 * c]);
  }
  return pts;
}
const inside = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const shrink = (pts, f) => pts.map(([x, y]) => [x * f, y * f]);

// o: { shape, face, rim, art (colour), art2 (colour), design: fn(k, THREE, side) adding the art's shapes for one side, grip, wrap }
export function buildRacket(THREE, k, o) {
  const face = k.mat.satin('face', hex(o.face), { roughness: o.carbon ? 0.32 : 0.5, metalness: o.carbon ? 0.15 : 0 }), rim = k.mat.gloss('rim', hex(o.rim), { roughness: 0.24 }),
    grip = k.mat.rubber('grip', hex(o.grip ?? 0x16181d)), wrap = k.mat.fabric('wrap', hex(o.wrap ?? 0xf4f1ea), { roughness: 0.85 }), pins = k.mat.matte('holes', 0x0c0d10, { roughness: 0.95 });
  const pts = outline(o.shape), T = 0.036;
  // the face, and the holes through it (dark pins a little longer than it is thick)
  k.add(face, k.extrude(k.poly(pts), T, { bevel: 0.004, curveSeg: 8, at: [0, Y, 0] }), { crease: 50 });
  const inner = shrink(pts, 0.8);
  for (let y = -0.115; y <= 0.125; y += 0.029) for (let x = -0.105; x <= 0.106; x += 0.03) {
    const xx = x + (Math.round((y + 0.115) / 0.029) % 2 ? 0.015 : 0); if (!inside(inner, xx, y)) continue;
    k.add(pins, k.cyl(0.0062, T + 0.002, { axis: 'z', seg: 6, bevel: 0, at: [xx, Y + y, 0] }));
  }
  // the frame: a tube round the outline, narrow in the face's plane and a little thicker than the face (the sweep's
  // squash stretches it across the plane, along Z)
  k.add(rim, k.sweep(pts.map(([x, y]) => [x * 1.015, Y + y * 1.015, 0]), 0.012, { closed: true, seg: 90, radial: 8, squash: 1.75 }), { crease: 60 });
  // the throat: two arms from the head's lower sides down into the handle, and the handle's neck
  for (const s of [-1, 1]) k.add(rim, k.sweep([[s * 0.075, Y - 0.115, 0], [s * 0.045, Y - 0.15, 0], [s * 0.019, 0.153, 0], [s * 0.016, 0.135, 0]], 0.011, { seg: 20, radial: 8, squash: 1.7 }), { crease: 60 });
  k.add(rim, k.box([0.04, 0.03, 0.03], { r: 0.008, seg: 2, at: [0, 0.145, 0] }), { crease: 40 });
  // the grip, its overgrip wound round it, and the end cap
  k.add(grip, k.cyl(0.0175, 0.128, { rTop: 0.0165, seg: 14, bevel: 0.002, at: [0, 0.074, 0] }), { crease: 40 });
  const helix = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 2 * 6.5; helix.push([Math.cos(a) * 0.0182, 0.016 + t * 0.112, Math.sin(a) * 0.0182]); }
  k.add(wrap, k.sweep(helix, 0.0032, { seg: 90, radial: 4, squash: 0.45 }), { crease: 70 });
  k.add(rim, k.cyl(0.021, 0.014, { seg: 16, bevel: 0.003, at: [0, 0.007, 0] }), { crease: 40 });
  // the art on both faces
  if (o.design) for (const side of [1, -1]) o.design(k, THREE, { side, z: side * (T / 2 + 0.0004), Y, art: k.mat.gloss('art', hex(o.art), { roughness: 0.25 }), art2: o.art2 != null ? k.mat.gloss('art2', hex(o.art2), { roughness: 0.25 }) : null });
}

// a flat shape for the art, laid on one face (side 1: +Z, -1: -Z), mirrored on the back so it reads the same from there
export function art(k, shape, at, { side, z }, mat, depth = 0.0012) {
  let g = k.extrude(shape, depth, { bevel: 0, curveSeg: 10 });
  if (side < 0) g = k.mirrorX(g);
  g.translate(at[0] * side, at[1], z);
  k.add(mat, g, { crease: 30 });
}
