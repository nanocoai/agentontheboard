// SPDX-License-Identifier: Apache-2.0
// Shared pieces for the default pack's six bots (parts route): rig numbers, face colours, rubber-hose arms with mitten
// hands, legs with boots, and a smooth radius profile for bodies of revolution. Each bot file adds its body, face panel,
// colours and details. Model units: 1.0 = 1.56 m, feet at y = 0, +x = front, +z = the viewer's left.

// the rig: the same pelvis, legs and shoulder height for every bot; the shoulders sit on the body's side (sh) and the
// arm keeps one length (elbow at sh + 0.13, hand at sh + 0.27), so desk typing and hugs reach the same spots
export function rigFor(sh, extra = {}) {
  return { pelvis: [0, 0.22, 0], hipZ: 0.09, kneeY: 0.11, armX: 0, armY: 0.5, sh, el: +(sh + 0.13).toFixed(3), hand: +(sh + 0.27).toFixed(3), rest: 1.25, propBend: 0, ...extra };
}
export const FACE_INK = { ink: '#1d2433', lip: '#5a1d2a', tongue: '#ee7a8a' };

// A face layout for a square decal of half-size h centred at height c: eyes above, mouth below. It leaves room inside the
// decal for the widest expressions (a big open grin while talking, raised brows) and a clean gap between eyes and mouth,
// so the atlas splits every expression into an eye half and a mouth half. Keep h >= 0.12 when the face has brows.
export function faceLayout(c, h, o = {}) {
  const k = (v) => +v.toFixed(4);
  return { area: [k(c - h), k(c + h), k(h)], eyeZ: k(0.5 * h), eyeY: k(c + 0.31 * h), eyeW: k(0.32 * h), eyeH: k(0.6 * h), mouthY: k(c - 0.36 * h), mouthW: k(0.58 * h), ...o };
}

// r(y) through (r, y) points (y increasing): Catmull-Rom in y, clamped at 0
export function profile(points) {
  const P = points.map(([r, y]) => ({ r, y }));
  return (y) => {
    if (y <= P[0].y) return P[0].r; if (y >= P[P.length - 1].y) return P[P.length - 1].r;
    let i = 0; while (i < P.length - 2 && y > P[i + 1].y) i++;
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)], t = (y - p1.y) / (p2.y - p1.y);
    const m1 = ((p2.r - p0.r) / (p2.y - p0.y || 1)) * (p2.y - p1.y), m2 = ((p3.r - p1.r) / (p3.y - p1.y || 1)) * (p2.y - p1.y);
    const t2 = t * t, t3 = t2 * t;
    return Math.max(0, (2 * t3 - 3 * t2 + 1) * p1.r + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2.r + (t3 - t2) * m2);
  };
}

// Arms and legs. M: { limb, joint?, hand, cuff?, boot, sole? } materials. o: { armR, legR }
export function limbs(kit, M, o = {}) {
  const { THREE, rig: R } = kit, parts = [], ar = o.armR || 0.026, lr = o.legR || 0.03;
  for (const s of [-1, 1]) { // -1: the free arm (armS, armE); +1: the prop arm (cardS, cardE)
    const [S, E] = s < 0 ? ['armS', 'armE'] : ['cardS', 'cardE'], x = R.armX, y = R.armY;
    const arm = kit.uvScale(kit.capsule(THREE, [x, y, s * (R.sh - 0.03)], [x, y, s * (R.hand - 0.03)], ar, { radial: 16, rings: 20 }), 2, 3);
    parts.push({ geometry: arm, material: M.limb, weights: kit.armWeights(S, E, R.el, 0.045) }); // one hose, bending smoothly at the elbow
    parts.push(kit.rigid(kit.sphere(THREE, [x, y, s * R.sh], 0.042, { w: 20, h: 14 }), M.joint || M.limb, S)); // shoulder ball
    parts.push(kit.rigid(kit.sphere(THREE, [x, y, s * (R.hand + 0.012)], 0.05, { scale: [0.95, 1.08, 0.9], w: 24, h: 16 }), M.hand, E)); // mitten
    parts.push(kit.rigid(kit.sphere(THREE, [x + 0.036, y + 0.014, s * (R.hand - 0.006)], 0.022, { w: 16, h: 12 }), M.hand, E)); // thumb
    if (M.cuff) parts.push(kit.rigid(kit.cylinder(THREE, [x, y, s * (R.hand - 0.042)], 0.033, 0.033, 0.024, { radial: 28, axis: 'z' }), M.cuff, E));
  }
  for (const s of [-1, 1]) {
    const [Hb, K] = s > 0 ? ['hipL', 'kneeL'] : ['hipR', 'kneeR'], z = s * R.hipZ;
    const leg = kit.uvScale(kit.capsule(THREE, [0, R.pelvis[1] + 0.03, z], [0, 0.06, z], lr, { radial: 16, rings: 16 }), 2, 3);
    parts.push({ geometry: leg, material: M.limb, weights: kit.legWeights(Hb, K, R.kneeY, 0.035) });
    parts.push(kit.rigid(kit.roundedBox(THREE, [0.15, 0.075, 0.105], 0.034, [0.028, 0.046, z], 3), M.boot, K)); // boot
    if (M.sole) parts.push(kit.rigid(kit.roundedBox(THREE, [0.158, 0.024, 0.112], 0.011, [0.028, 0.012, z], 2), M.sole, K));
  }
  return parts;
}

// a ring of small glowing dots on a surface (status lights): n dots at height y across z in [z0, z1]
export function dots(kit, surf, mat, { y, z0, z1, n = 3, r = 0.014, lift = 0.004 }) {
  const out = [];
  for (let i = 0; i < n; i++) { const z = n === 1 ? (z0 + z1) / 2 : z0 + ((z1 - z0) * i) / (n - 1), x = surf(y, z) + lift;
    out.push(kit.rigid(kit.sphere(kit.THREE, [x, y, z], r, { scale: [0.55, 1, 1], w: 16, h: 12 }), mat, 'body')); }
  return out;
}
