// SPDX-License-Identifier: Apache-2.0
// corgi: a short-legged herding dog. A long ginger body with a white chest, belly and fluffy white rump, a fox-like
// head with a white blaze and muzzle, big upright ears pink inside, a black nose, glossy eyes and a little pink tongue,
// white socks, a stubby tail, and a blue collar with a gold tag. Model units: 1.0 = its height (0.44 m), feet at
// y = 0, +x = front, +z = its right.

export default {
  id: 'corgi',
  kind: 'pet',
  colour: '#e8803a',
  scale: 0.44,
  rig: { body: [0, 0.34], head: [0.38, 0.5], tail: [-0.46, 0.44], legTop: 0.2, legFront: 0.26, legBack: -0.3, legSide: 0.11 },
  build(THREE, kit) {
    const { mat, rig: R } = kit, parts = [], rigid = kit.rigid, V = (a) => new THREE.Vector3(...a);
    const fur = mat.satin('fur', 0xe8843c, { roughness: 0.82 }), white = mat.satin('white', 0xfdf7ee, { roughness: 0.82 }), pink = mat.satin('pink', 0xff8fa3, { roughness: 0.55 });
    const ink = mat.plastic('nose', 0x1b1f2a, { roughness: 0.12 }), shine = mat.satin('shine', 0xffffff, { roughness: 0.3 });
    const collar = mat.plastic('collar', 0x3b7cf5, { roughness: 0.3 }), gold = mat.plastic('tag', 0xf3c451, { roughness: 0.2 });
    const neckW = (y0, y1) => (x, y) => { const w = kit.smooth(y0, y1, y); return [['body', 1 - w], ['head', w]]; };
    const cone = (a, b, r0, flat = 1, seg = 16) => { const A = V(a), B = V(b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r0 * 0.14, r0, L, seg, 1); // a round tip
      g.scale(flat, 1, 1); g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), B.clone().sub(A).normalize())); g.translate(A.x, A.y, A.z); return g; };

    // the body: a long ginger capsule, white underneath, a white bib in front and a fluffy white rump behind
    parts.push(rigid(kit.capsule(THREE, [-0.34, 0.37, 0], [0.24, 0.39, 0], 0.165, { cap: 10, radial: 32, rings: 6 }), fur, 'body'));
    parts.push(rigid(kit.capsule(THREE, [-0.28, 0.325, 0], [0.24, 0.335, 0], 0.148, { cap: 8, radial: 28, rings: 4 }), white, 'body'));
    parts.push(rigid(kit.sphere(THREE, [0.33, 0.41, 0], 0.15, { w: 26, h: 18, scale: [0.9, 1.05, 0.95] }), white, 'body'));
    for (const s of [-1, 1]) parts.push(rigid(kit.sphere(THREE, [-0.44, 0.35, s * 0.064], 0.078, { w: 20, h: 14 }), white, 'body'));

    // the neck up into the head, with the collar and its tag
    parts.push({ geometry: kit.capsule(THREE, [0.27, 0.42, 0], [0.42, 0.59, 0], 0.115, { cap: 6, radial: 24, rings: 6 }), material: fur, weights: neckW(0.46, 0.56) });
    const band = new THREE.TorusGeometry(0.118, 0.02, 8, 40); band.rotateX(Math.PI / 2); band.rotateZ(-0.72); band.translate(0.383, 0.548, 0); // round the neck, above the bib
    parts.push({ geometry: band, material: collar, weights: neckW(0.46, 0.56) });
    parts.push({ geometry: kit.cylinder(THREE, [0.487, 0.436, 0], 0.03, 0.03, 0.008, { radial: 20, axis: 'x' }), material: gold, weights: neckW(0.46, 0.56) });

    // the head: ginger, a white blaze and muzzle, nose, eyes, tongue
    const HC = [0.5, 0.67, 0], HR = 0.158, HS = [1.05, 0.95, 1];
    const onHead = (d, k = 1) => { const u = V(d).normalize(); return [HC[0] + HR * HS[0] * u.x * k, HC[1] + HR * HS[1] * u.y * k, HC[2] + HR * HS[2] * u.z * k]; };
    parts.push(rigid(kit.sphere(THREE, HC, HR, { w: 32, h: 22, scale: HS }), fur, 'head'));
    const M = [0.635, 0.61, 0], MR = [0.12, 0.078, 0.09];
    parts.push(rigid(kit.sphere(THREE, M, 1, { w: 26, h: 16, scale: MR }), white, 'head'));
    parts.push(rigid(kit.capsule(THREE, onHead([0.9, 0.2, 0], 0.93), onHead([0.45, 0.88, 0], 0.93), 0.034, { cap: 5, radial: 12, rings: 2 }), white, 'head'));
    parts.push(rigid(kit.sphere(THREE, [M[0] + MR[0] - 0.004, M[1] + 0.03, 0], 0.033, { w: 16, h: 12, scale: [0.8, 0.72, 1.15] }), ink, 'head'));
    const tongue = kit.capsule(THREE, [M[0] + 0.06, M[1] - 0.06, 0], [M[0] + 0.085, M[1] - 0.1, 0], 0.026, { cap: 5, radial: 12, rings: 2 });
    parts.push(rigid(tongue, pink, 'head'));
    for (const s of [-1, 1]) {
      const E = onHead([0.78, 0.36, s * 0.5], 0.92), hl = V([0.6, 0.6, s * 0.5]).normalize().multiplyScalar(0.025);
      parts.push(rigid(kit.sphere(THREE, E, 0.032, { w: 16, h: 12 }), ink, 'head'));
      parts.push(rigid(kit.sphere(THREE, [E[0] + hl.x, E[1] + hl.y, E[2] + hl.z], 0.01, { w: 10, h: 8 }), shine, 'head'));
      // big upright ears, flat front to back, pink inside, leaning out
      const base = onHead([-0.15, 0.8, s * 0.55], 0.82), tip = [base[0] - 0.02, base[1] + 0.2, base[2] + s * 0.075];
      parts.push(rigid(cone(base, tip, 0.09, 0.42, 18), fur, 'head'));
      const ib = [base[0] + 0.035, base[1] + 0.03, base[2]], it = [tip[0] + 0.02, tip[1] - 0.05, tip[2] - s * 0.008];
      parts.push(rigid(cone(ib, it, 0.058, 0.25, 14), pink, 'head'));
    }

    // short legs: ginger on top, white socks and paws
    for (const [bone, x, z] of [['legFL', R.legFront, -R.legSide], ['legFR', R.legFront, R.legSide], ['legBL', R.legBack, -R.legSide], ['legBR', R.legBack, R.legSide]]) {
      parts.push(rigid(kit.capsule(THREE, [x, R.legTop + 0.02, z], [x, 0.13, z], 0.066, { cap: 6, radial: 18, rings: 2 }), fur, bone));
      parts.push(rigid(kit.capsule(THREE, [x, 0.135, z], [x + 0.01, 0.065, z], 0.067, { cap: 6, radial: 18, rings: 2 }), white, bone));
      parts.push(rigid(kit.sphere(THREE, [x + 0.035, 0.04, z], 0.072, { w: 18, h: 10, scale: [1.3, 0.56, 1.0] }), white, bone));
    }
    // a stubby ginger tail with a white tip
    parts.push(rigid(kit.sphere(THREE, [-0.53, 0.48, 0], 0.068, { w: 18, h: 12, scale: [1.25, 0.9, 0.9] }), fur, 'tail'));
    parts.push(rigid(kit.sphere(THREE, [-0.6, 0.495, 0], 0.045, { w: 14, h: 10 }), white, 'tail'));
    return { parts };
  },
};
