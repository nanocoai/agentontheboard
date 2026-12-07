// SPDX-License-Identifier: Apache-2.0
// hamster: a round golden hamster. A fluffy golden body with a cream belly, a big round head with puffy cream cheeks,
// a pink nose and whiskers, glossy black eyes, round ears pink inside, tiny pink paws and a pink tail nub.
// Model units: 1.0 = its height (0.26 m), feet at y = 0, +x = front, +z = its right.

export default {
  id: 'hamster',
  kind: 'pet',
  colour: '#f5b971',
  scale: 0.26,
  rig: { body: [0, 0.37], head: [0.2, 0.5], tail: [-0.42, 0.3], legTop: 0.15, legFront: 0.14, legBack: -0.18, legSide: 0.15 },
  build(THREE, kit) {
    const { mat, rig: R } = kit, parts = [], rigid = kit.rigid, V = (a) => new THREE.Vector3(...a);
    const fur = mat.satin('fur', 0xf1a95e, { roughness: 0.85 }), cream = mat.satin('cream', 0xfff3e2, { roughness: 0.85 }), pink = mat.satin('pink', 0xffa3b5, { roughness: 0.6 });
    const ink = mat.plastic('eyes', 0x1b1f2a, { roughness: 0.1 }), white = mat.satin('shine', 0xffffff, { roughness: 0.3 }), dark = mat.satin('whiskers', 0x6b5446, { roughness: 0.6 });

    // the body: a round golden ball with a cream belly in front, on the body bone
    parts.push(rigid(kit.sphere(THREE, [-0.06, 0.385, 0], 1, { w: 36, h: 24, scale: [0.42, 0.37, 0.37] }), fur, 'body'));
    parts.push(rigid(kit.sphere(THREE, [0.05, 0.315, 0], 1, { w: 30, h: 20, scale: [0.31, 0.27, 0.3] }), cream, 'body'));

    // the head (it overlaps the body: a hamster has no neck to speak of)
    const HC = [0.29, 0.57, 0], HR = 0.25, HS = [0.95, 0.9, 1];
    const onHead = (d, k = 1) => { const u = V(d).normalize(); return [HC[0] + HR * HS[0] * u.x * k, HC[1] + HR * HS[1] * u.y * k, HC[2] + HR * HS[2] * u.z * k]; };
    parts.push(rigid(kit.sphere(THREE, HC, HR, { w: 34, h: 24, scale: HS }), fur, 'head'));
    // the cream muzzle and two puffy cheeks
    const M = onHead([1, -0.35, 0], 0.62), MR = [0.12, 0.102, 0.132]; // the muzzle's middle and radii
    const onMuzzle = (y, z, out = 0) => [M[0] + MR[0] * Math.sqrt(Math.max(0, 1 - ((y - M[1]) / MR[1]) ** 2 - (z / MR[2]) ** 2)) + out, y, z];
    parts.push(rigid(kit.sphere(THREE, M, 1, { w: 24, h: 16, scale: MR }), cream, 'head'));
    for (const s of [-1, 1]) parts.push(rigid(kit.sphere(THREE, onHead([0.62, -0.5, s * 0.6], 0.72), 0.11, { w: 24, h: 16 }), cream, 'head'));
    // a pink nose on top of the muzzle, a little mouth under it, whiskers
    const nose = onMuzzle(M[1] + 0.058, 0, 0.004);
    parts.push(rigid(kit.sphere(THREE, nose, 0.027, { w: 14, h: 10, scale: [0.8, 0.75, 1.15] }), pink, 'head'));
    for (const s of [-1, 1]) {
      const m = new THREE.TorusGeometry(0.017, 0.0045, 5, 10, Math.PI); m.rotateZ(Math.PI); m.rotateY(Math.PI / 2); m.translate(...onMuzzle(M[1] + 0.012, s * 0.017, -0.002));
      parts.push(rigid(m, dark, 'head'));
      for (const [dy, dz] of [[0.025, 0.0], [0.0, 0.025], [-0.025, 0.035]]) parts.push(rigid(kit.capsule(THREE, [M[0] + 0.06, M[1] + 0.02 + dy * 0.3, s * 0.08], [M[0] + 0.03, M[1] + 0.02 + dy, s * (0.3 + dz)], 0.0035, { cap: 2, radial: 5, rings: 1 }), dark, 'head'));
    }
    // glossy black eyes with a shine
    for (const s of [-1, 1]) {
      const E = onHead([0.75, 0.25, s * 0.6], 0.9), hl = V([0.6, 0.6, s * 0.5]).normalize().multiplyScalar(0.032);
      parts.push(rigid(kit.sphere(THREE, E, 0.042, { w: 18, h: 14 }), ink, 'head'));
      parts.push(rigid(kit.sphere(THREE, [E[0] + hl.x, E[1] + hl.y, E[2] + hl.z], 0.013, { w: 10, h: 8 }), white, 'head'));
    }
    // round ears, pink inside, tipped out a little
    for (const s of [-1, 1]) {
      const at = onHead([-0.1, 0.85, s * 0.55], 0.96), out = new THREE.Quaternion().setFromEuler(new THREE.Euler(s * 0.35, 0, 0.15)); // the tops lean out
      const ear = new THREE.SphereGeometry(0.088, 20, 14); ear.scale(0.32, 1, 1); ear.applyQuaternion(out); ear.translate(...at);
      const inner = new THREE.SphereGeometry(0.062, 18, 12); inner.scale(0.2, 1, 1); inner.translate(0.022, -0.006, 0); inner.applyQuaternion(out); inner.translate(...at);
      parts.push(rigid(ear, fur, 'head'), rigid(inner, pink, 'head'));
    }

    // tiny pink legs and paws, just peeking out under the body
    for (const [bone, x, z] of [['legFL', R.legFront, -R.legSide], ['legFR', R.legFront, R.legSide], ['legBL', R.legBack, -R.legSide], ['legBR', R.legBack, R.legSide]]) {
      parts.push(rigid(kit.capsule(THREE, [x, R.legTop, z], [x + 0.01, 0.04, z], 0.039, { cap: 5, radial: 12, rings: 2 }), x > 0 ? cream : fur, bone));
      parts.push(rigid(kit.sphere(THREE, [x + 0.04, 0.026, z], 0.046, { w: 14, h: 8, scale: [1.45, 0.56, 1.05] }), pink, bone));
    }
    // a pink tail nub
    parts.push(rigid(kit.sphere(THREE, [-0.47, 0.285, 0], 0.04, { w: 14, h: 10, scale: [1.3, 0.9, 0.9] }), pink, 'tail'));
    return { parts };
  },
};
