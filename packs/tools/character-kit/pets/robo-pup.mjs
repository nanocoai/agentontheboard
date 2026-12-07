// SPDX-License-Identifier: Apache-2.0
// robo-pup: the default pack's pet. A small robot dog in the bots' style: a glossy cream shell, orange floppy ears and
// collar, a dark visor with two glowing eyes over a short muzzle, brushed steel legs on rubber paws, and a steel tail
// with a glowing tip. Model units: 1.0 = its height (0.6 m), feet at y = 0, +x = front, +z = its right.

const ACCENT = 0xff8a3d;

export default {
  id: 'robo-pup',
  kind: 'pet',
  colour: '#ff8a3d',
  scale: 0.68,
  rig: { body: [0, 0.4], head: [0.22, 0.54], tail: [-0.28, 0.46], legTop: 0.3, legFront: 0.17, legBack: -0.19, legSide: 0.1 },
  build(THREE, kit) {
    const { mat, rig: R } = kit, parts = [];
    const shell = mat.plastic('body', 0xf4f1ea), accent = mat.plastic('accent', ACCENT), steel = mat.metal('steel');
    const visor = mat.satin('visor', 0x1d2433, { roughness: 0.28 }), glow = mat.glow('glow', 0x5ee7ff, 2.4);
    const rubber = mat.rubber('rubber', 0x262a33), gold = mat.metal('tag', 0xe7b13d, { roughness: 0.22 });
    const rigid = kit.rigid, neckBlend = (y0, y1) => (x, y) => { const w = kit.smooth(y0, y1, y); return [['body', 1 - w], ['head', w]]; };
    const turned = (g, rx, rz, at) => { g.rotateX(rx); g.rotateZ(rz); g.translate(...at); return g; };

    // the trunk: a capsule along x, a steel band round its middle and a light strip along the spine
    parts.push(rigid(kit.capsule(THREE, [-0.17, 0.4, 0], [0.15, 0.4, 0], 0.13, { cap: 10, radial: 36, rings: 4 }), shell, 'body'));
    parts.push(rigid(kit.uvScale(kit.torus(THREE, [-0.02, 0.4, 0], 0.131, 0.011, { axis: 'x', radial: 8, tubular: 56 }), 6, 1), steel, 'body'));
    parts.push(rigid(kit.capsule(THREE, [-0.12, 0.528, 0], [0.06, 0.528, 0], 0.012, { cap: 4, radial: 10, rings: 2 }), glow, 'body'));

    // the neck and the collar bend between trunk and head
    parts.push({ geometry: kit.capsule(THREE, [0.16, 0.47, 0], [0.25, 0.62, 0], 0.07, { cap: 6, radial: 24, rings: 6 }), material: shell, weights: neckBlend(0.5, 0.6) });
    parts.push({ geometry: turned(kit.torus(THREE, [0, 0, 0], 0.078, 0.02, { axis: 'y', radial: 10, tubular: 48 }), 0, -0.55, [0.205, 0.545, 0]), material: accent, weights: neckBlend(0.5, 0.6) });
    parts.push({ geometry: kit.uvScale(kit.cylinder(THREE, [0.272, 0.5, 0], 0.024, 0.024, 0.008, { radial: 24, axis: 'x' }), 1, 1), material: gold, weights: neckBlend(0.5, 0.6) });

    // the head: a rounded block, the visor with two eye pills, a muzzle and a nose, floppy ears
    parts.push(rigid(kit.roundedBox(THREE, [0.3, 0.27, 0.32], 0.1, [0.3, 0.72, 0], 4), shell, 'head'));
    parts.push(rigid(kit.roundedBox(THREE, [0.04, 0.1, 0.25], 0.02, [0.44, 0.765, 0], 3), visor, 'head'));
    for (const s of [-1, 1]) parts.push(rigid(kit.capsule(THREE, [0.462, 0.75, s * 0.062], [0.462, 0.782, s * 0.062], 0.02, { cap: 5, radial: 12, rings: 2 }), glow, 'head'));
    parts.push(rigid(kit.roundedBox(THREE, [0.13, 0.1, 0.17], 0.045, [0.465, 0.64, 0], 4), shell, 'head'));
    parts.push(rigid(kit.sphere(THREE, [0.532, 0.672, 0], 0.03, { scale: [0.8, 0.75, 1.15], w: 18, h: 12 }), rubber, 'head'));
    for (const s of [-1, 1]) parts.push(rigid(turned(kit.sphere(THREE, [0, -0.07, 0], 0.1, { scale: [0.55, 1, 0.2], w: 24, h: 16 }), -s * 0.38, 0.12, [0.27, 0.83, s * 0.17]), accent, 'head'));

    // four legs: an accent ball at the trunk, a steel leg, a rubber paw
    for (const [bone, x, z] of [['legFL', R.legFront, -R.legSide], ['legFR', R.legFront, R.legSide], ['legBL', R.legBack, -R.legSide], ['legBR', R.legBack, R.legSide]]) {
      parts.push(rigid(kit.sphere(THREE, [x, R.legTop + 0.01, z], 0.058, { w: 20, h: 14 }), accent, bone));
      parts.push(rigid(kit.uvScale(kit.capsule(THREE, [x, R.legTop - 0.02, z], [x, 0.07, z], 0.036, { cap: 6, radial: 16, rings: 6 }), 2, 3), steel, bone));
      parts.push(rigid(kit.roundedBox(THREE, [0.115, 0.06, 0.09], 0.028, [x + 0.018, 0.03, z], 3), rubber, bone));
    }

    // the tail: a steel rod up and back with a glowing ball at its tip
    parts.push(rigid(kit.capsule(THREE, [-0.27, 0.46, 0], [-0.39, 0.6, 0], 0.018, { cap: 4, radial: 10, rings: 4 }), steel, 'tail'));
    parts.push(rigid(kit.sphere(THREE, [-0.4, 0.615, 0], 0.036, { w: 18, h: 12 }), glow, 'tail'));
    return { parts };
  },
};
