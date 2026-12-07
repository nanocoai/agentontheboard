// SPDX-License-Identifier: Apache-2.0
// turtle: a small cartoon turtle. A high domed shell, deep green with raised light green hex plates and a scalloped
// rim, a cream belly, a round mint head on a short neck with big glossy eyes, pink cheeks and a smile, four stubby legs
// with three cream claws each, and a little pointed tail. Model units: 1.0 = its height (0.3 m), feet at y = 0,
// +x = front, +z = its right.

export default {
  id: 'turtle',
  kind: 'pet',
  colour: '#3fcf9f',
  scale: 0.3,
  rig: { body: [0, 0.36], head: [0.4, 0.42], tail: [-0.42, 0.3], legTop: 0.22, legFront: 0.24, legBack: -0.24, legSide: 0.27 },
  build(THREE, kit) {
    const { mat, rig: R } = kit, parts = [], rigid = kit.rigid, V = (a) => new THREE.Vector3(...a);
    const shell = mat.plastic('body', 0x237a50, { roughness: 0.36 }), plate = mat.plastic('plates', 0x7cd99a, { roughness: 0.34 }), rim = mat.plastic('rim', 0x23784c, { roughness: 0.4 });
    const skin = mat.satin('skin', 0xa9e3a0, { roughness: 0.45 }), belly = mat.satin('belly', 0xf6e6ae, { roughness: 0.5 }), ink = mat.plastic('eyes', 0x1b1f2a, { roughness: 0.12 });
    const white = mat.satin('shine', 0xffffff, { roughness: 0.3 }), blush = mat.satin('cheeks', 0xff9fb2, { roughness: 0.55 });
    const cone = (a, b, r0, r1 = 0.002, seg = 12) => { const A = V(a), B = V(b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r1, r0, L, seg, 1);
      g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), B.clone().sub(A).normalize())); g.translate(A.x, A.y, A.z); return g; };

    // the shell: a dome (half an ellipsoid) on the body bone
    const A = 0.46, H = 0.5, C = 0.38, YB = 0.24;
    const dome = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(A, H, C); dome.translate(0, YB, 0);
    parts.push(rigid(dome, shell, 'body'));
    // a point and its normal on the dome at turn th (about y) and height angle ph
    const onDome = (th, ph, out = 0) => {
      const p = V([A * Math.cos(ph) * Math.cos(th), YB + H * Math.sin(ph), C * Math.cos(ph) * Math.sin(th)]);
      const n = V([p.x / (A * A), (p.y - YB) / (H * H), p.z / (C * C)]).normalize(); return { p: p.addScaledVector(n, out), n };
    };
    // raised hex plates: one on top, a ring of six, a ring of eight
    const hex = (th, ph, r) => { const { p, n } = onDome(th, ph, -0.002), g = new THREE.CylinderGeometry(r, r * 1.1, 0.036, 6, 1);
      g.rotateY(th); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), n)); g.translate(p.x, p.y, p.z); return g; };
    parts.push(rigid(hex(0, Math.PI / 2, 0.11), plate, 'body'));
    for (let i = 0; i < 6; i++) parts.push(rigid(hex((i / 6) * Math.PI * 2, 0.98, 0.1), plate, 'body'));
    for (let i = 0; i < 8; i++) parts.push(rigid(hex(((i + 0.5) / 8) * Math.PI * 2, 0.38, 0.112), plate, 'body'));
    // the rim: a ring of scalloped scutes round the bottom edge
    for (let i = 0; i < 18; i++) { const th = (i / 18) * Math.PI * 2, g = new THREE.SphereGeometry(0.07, 12, 6); g.scale(1.25, 0.5, 1.0); g.rotateY(-th - Math.PI / 2); // long side along the rim
      g.translate((A + 0.012) * Math.cos(th), YB + 0.004, (C + 0.012) * Math.sin(th)); parts.push(rigid(g, rim, 'body')); }
    // the belly under the shell
    parts.push(rigid(kit.sphere(THREE, [0, YB - 0.012, 0], 1, { w: 36, h: 12, scale: [A - 0.025, 0.075, C - 0.025] }), belly, 'body'));

    // the neck from the shell into the head, bending at the neck pivot
    const neck = (x) => { const w = kit.smooth(R.head[0] - 0.05, R.head[0] + 0.06, x); return [['body', 1 - w], ['head', w]]; };
    parts.push({ geometry: kit.capsule(THREE, [0.3, 0.36, 0], [0.5, 0.52, 0], 0.088, { cap: 5, radial: 18, rings: 6 }), material: skin, weights: neck });
    // the head: a round mint head, big glossy eyes with a shine, pink cheeks and a smile
    const HC = [0.57, 0.6, 0], HR = 0.165, HS = [1.05, 0.95, 1];
    parts.push(rigid(kit.sphere(THREE, HC, HR, { w: 30, h: 20, scale: HS }), skin, 'head'));
    const onHead = (d, k = 1) => { const u = V(d).normalize(); return [HC[0] + HR * HS[0] * u.x * k, HC[1] + HR * HS[1] * u.y * k, HC[2] + HR * HS[2] * u.z * k]; };
    for (const s of [-1, 1]) {
      const E = onHead([0.72, 0.33, s * 0.6], 0.86), hl = V([0.62, 0.6, s * 0.5]).normalize().multiplyScalar(0.036);
      parts.push(rigid(kit.sphere(THREE, E, 0.047, { w: 18, h: 14 }), ink, 'head'));
      parts.push(rigid(kit.sphere(THREE, [E[0] + hl.x, E[1] + hl.y, E[2] + hl.z], 0.015, { w: 10, h: 8 }), white, 'head'));
      parts.push(rigid(kit.sphere(THREE, onHead([0.62, -0.22, s * 0.76], 0.97), 0.034, { w: 14, h: 10, scale: [0.7, 0.75, 0.7] }), blush, 'head'));
    }
    const smile = new THREE.TorusGeometry(0.036, 0.0075, 6, 18, Math.PI); smile.rotateZ(Math.PI); smile.rotateY(Math.PI / 2);
    smile.translate(onHead([1, -0.12, 0], 0.985)[0], HC[1] - 0.028, 0); parts.push(rigid(smile, ink, 'head'));

    // four stubby legs with round feet and three claws, splayed out from under the shell
    for (const [bone, x, z] of [['legFL', R.legFront, -R.legSide], ['legFR', R.legFront, R.legSide], ['legBL', R.legBack, -R.legSide], ['legBR', R.legBack, R.legSide]]) {
      const fz = z * 1.14, fx = x + (x > 0 ? 0.03 : -0.01);
      parts.push(rigid(kit.capsule(THREE, [x, R.legTop, z], [fx, 0.075, fz], 0.072, { cap: 6, radial: 16, rings: 2 }), skin, bone));
      parts.push(rigid(kit.sphere(THREE, [fx + 0.025, 0.045, fz], 0.08, { w: 18, h: 10, scale: [1.25, 0.56, 1.05] }), skin, bone));
      for (const k of [-1, 0, 1]) parts.push(rigid(kit.sphere(THREE, [fx + 0.115 - Math.abs(k) * 0.012, 0.03, fz + k * 0.038], 0.019, { w: 10, h: 6, scale: [1.3, 0.8, 1] }), belly, bone));
    }
    // a little pointed tail
    parts.push(rigid(cone([-0.36, 0.29, 0], [-0.58, 0.22, 0], 0.05, 0.006, 14), skin, 'tail'));
    return { parts };
  },
};
