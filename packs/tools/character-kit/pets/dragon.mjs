// SPDX-License-Identifier: Apache-2.0
// dragon: a baby dragon. A chubby violet body with a gold belly, a big round head with a wide snout, big glossy eyes,
// cream horns and lilac ear fins, lilac bat wings on violet wing bones, gold spikes down the back and the tail, stubby
// legs with round haunches and cream claws, and a long curling tail with a gold spade at its tip. Model units:
// 1.0 = its height (0.48 m), feet at y = 0, +x = front, +z = its right.

export default {
  id: 'dragon',
  kind: 'pet',
  colour: '#8d5cf6',
  scale: 0.48,
  rig: { body: [0, 0.38], head: [0.22, 0.62], tail: [-0.28, 0.36], legTop: 0.24, legFront: 0.17, legBack: -0.16, legSide: 0.15 },
  build(THREE, kit) {
    const { mat, rig: R } = kit, parts = [], rigid = kit.rigid, V = (a) => new THREE.Vector3(...a);
    const body = mat.plastic('body', 0x7d4fe0, { roughness: 0.34 }), belly = mat.satin('belly', 0xffd98a, { roughness: 0.45 }), spike = mat.plastic('spikes', 0xf5c451, { roughness: 0.25 });
    const wing = mat.satin('wings', 0xc8a8ff, { roughness: 0.5, side: THREE.DoubleSide }), horn = mat.satin('horns', 0xfff0c8, { roughness: 0.4 });
    const ink = mat.plastic('eyes', 0x1b1f2a, { roughness: 0.1 }), shine = mat.satin('shine', 0xffffff, { roughness: 0.3 });
    const neckW = (y0, y1) => (x, y) => { const w = kit.smooth(y0, y1, y); return [['body', 1 - w], ['head', w]]; };
    const cone = (a, b, r0, r1 = 0.002, seg = 12, flat = 1) => { const A = V(a), B = V(b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r1, r0, L, seg, 1);
      g.scale(flat, 1, 1); g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V([0, 1, 0]), B.clone().sub(A).normalize())); g.translate(A.x, A.y, A.z); return g; };
    // a smooth tube along a curve whose radius runs from r0 to r1 (open ends)
    const taper = (curve, r0, r1, segs = 40, radial = 18) => {
      const fr = curve.computeFrenetFrames(segs, false), P = [], I = [];
      for (let i = 0; i <= segs; i++) { const t = i / segs, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t, N = fr.normals[i], B = fr.binormals[i];
        for (let j = 0; j < radial; j++) { const a = (j / radial) * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r; P.push(c.x + ca * N.x + sa * B.x, c.y + ca * N.y + sa * B.y, c.z + ca * N.z + sa * B.z); } }
      for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * radial + j, b = i * radial + ((j + 1) % radial); I.push(a, b, a + radial, b, b + radial, a + radial); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
    };

    // the body: a chubby violet egg with a gold belly in front
    const BC = [0, 0.42, 0], BS = [0.32, 0.29, 0.25];
    parts.push(rigid(kit.sphere(THREE, BC, 1, { w: 36, h: 24, scale: BS }), body, 'body'));
    parts.push(rigid(kit.sphere(THREE, [0.085, 0.39, 0], 1, { w: 30, h: 20, scale: [0.25, 0.235, 0.19] }), belly, 'body'));
    // spikes down the back, leaning back
    const topAt = (x) => BC[1] + BS[1] * Math.sqrt(Math.max(0, 1 - (x / BS[0]) ** 2));
    for (const [x, h] of [[0.06, 0.08], [-0.05, 0.09], [-0.15, 0.08], [-0.24, 0.065]]) { const y = topAt(x) - 0.012; parts.push(rigid(cone([x, y, 0], [x - 0.035, y + h, 0], 0.034, 0.003, 12, 0.6), spike, 'body')); }

    // bat wings: an arm to the wrist, three finger bones, a lilac membrane scalloped between them; raised and swept back
    const W = { root: [0, 0.02], wrist: [0.15, 0.19], fingers: [[0.37, 0.26], [0.36, 0.07], [0.22, -0.03]] };
    const edge = [W.root, W.wrist, W.fingers[0], [0.3, 0.16], W.fingers[1], [0.27, 0.07], W.fingers[2], [0.12, 0.03], [0.03, -0.04]];
    for (const s of [-1, 1]) {
      const T = new THREE.Matrix4().makeTranslation(-0.03, 0.6, s * 0.12)
        .multiply(new THREE.Matrix4().makeRotationY(-s * 0.62)).multiply(new THREE.Matrix4().makeRotationX(-s * 0.32)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
      const mem = new THREE.ExtrudeGeometry(new THREE.Shape(edge.map(([u, v]) => new THREE.Vector2(s * u, v))), { depth: 0.01, bevelEnabled: false, curveSegments: 1 });
      mem.translate(0, 0, -0.005); mem.applyMatrix4(T); parts.push(rigid(mem, wing, 'body'));
      const at = (p) => V([s * p[0], p[1], 0]).applyMatrix4(T).toArray();
      parts.push(rigid(kit.capsule(THREE, at(W.root), at(W.wrist), 0.022, { cap: 4, radial: 10, rings: 1 }), body, 'body'));
      W.fingers.forEach((f, i) => parts.push(rigid(kit.capsule(THREE, at(W.wrist), at(f), 0.012 - i * 0.002, { cap: 3, radial: 8, rings: 1 }), body, 'body')));
      const w = V(at(W.wrist)), up = w.clone().sub(V(at(W.root))).normalize(); parts.push(rigid(cone(w.toArray(), w.clone().addScaledVector(up, 0.05).toArray(), 0.014, 0.002, 8), horn, 'body'));
    }

    // a short neck into a big head: a wide snout, nostrils, a smile, big eyes, horns, ear fins
    parts.push({ geometry: kit.capsule(THREE, [0.13, 0.54, 0], [0.27, 0.72, 0], 0.11, { cap: 6, radial: 24, rings: 6 }), material: body, weights: neckW(0.6, 0.7) });
    parts.push({ geometry: kit.capsule(THREE, [0.19, 0.54, 0], [0.31, 0.68, 0], 0.07, { cap: 4, radial: 16, rings: 4 }), material: belly, weights: neckW(0.6, 0.7) });
    const HC = [0.34, 0.82, 0], HR = 0.19, HS = [1.05, 0.95, 1];
    const onHead = (d, k = 1) => { const u = V(d).normalize(); return [HC[0] + HR * HS[0] * u.x * k, HC[1] + HR * HS[1] * u.y * k, HC[2] + HR * HS[2] * u.z * k]; };
    parts.push(rigid(kit.sphere(THREE, HC, HR, { w: 34, h: 24, scale: HS }), body, 'head'));
    const M = [0.52, 0.765, 0], MR = [0.13, 0.09, 0.115];
    parts.push(rigid(kit.sphere(THREE, M, 1, { w: 28, h: 18, scale: MR }), body, 'head'));
    const onSnout = (y, z, out = 0) => [M[0] + MR[0] * Math.sqrt(Math.max(0, 1 - ((y - M[1]) / MR[1]) ** 2 - (z / MR[2]) ** 2)) + out, y, z];
    for (const s of [-1, 1]) parts.push(rigid(kit.sphere(THREE, onSnout(M[1] + 0.04, s * 0.036, -0.006), 0.015, { w: 10, h: 8 }), ink, 'head'));
    const smile = []; for (let i = 0; i <= 10; i++) { const t = i / 5 - 1; smile.push(onSnout(M[1] - 0.03 - 0.022 * (1 - t * t), 0.055 * t, -0.002)); }
    parts.push(rigid(kit.tube(THREE, smile, 0.0065, { segs: 20, radial: 6 }), ink, 'head'));
    for (const s of [-1, 1]) {
      const E = onHead([0.66, 0.44, s * 0.6], 0.86), hl = V([0.6, 0.6, s * 0.5]).normalize().multiplyScalar(0.041);
      parts.push(rigid(kit.sphere(THREE, E, 0.054, { w: 18, h: 14 }), ink, 'head'));
      parts.push(rigid(kit.sphere(THREE, [E[0] + hl.x, E[1] + hl.y, E[2] + hl.z], 0.017, { w: 10, h: 8 }), shine, 'head'));
      const hb = onHead([-0.25, 0.8, s * 0.42], 0.8); parts.push(rigid(cone(hb, [hb[0] - 0.13, hb[1] + 0.14, hb[2] + s * 0.035], 0.036, 0.004, 14), horn, 'head'));
      // an ear fin: three soft points sweeping back from the side of the head
      const fb = onHead([-0.3, 0.25, s * 0.9], 0.9), fin = new THREE.ExtrudeGeometry(new THREE.Shape([[0.02, 0.035], [-0.13, 0.075], [-0.09, 0.022], [-0.15, 0.0], [-0.09, -0.02], [-0.12, -0.055], [0.02, -0.03]].map(([u, v]) => new THREE.Vector2(u, v))),
        { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 1 });
      fin.translate(0, 0, -0.006); fin.rotateY(s * 0.55); fin.translate(...fb); parts.push(rigid(fin, wing, 'head'));
    }
    parts.push(rigid(cone(onHead([-0.6, 0.7, 0], 0.9), onHead([-0.95, 0.95, 0], 1.25), 0.028, 0.003, 10, 0.6), spike, 'head'));

    // stubby legs: a round haunch at the back, a short leg, a round foot with three cream claws
    for (const [bone, x, z] of [['legFL', R.legFront, -R.legSide], ['legFR', R.legFront, R.legSide], ['legBL', R.legBack, -R.legSide], ['legBR', R.legBack, R.legSide]]) {
      const back = x < 0, r = back ? 0.068 : 0.058;
      if (back) parts.push(rigid(kit.sphere(THREE, [x - 0.01, R.legTop + 0.03, z * 1.05], 0.1, { w: 20, h: 14, scale: [1.2, 1.1, 0.75] }), body, bone)); // a round haunch
      parts.push(rigid(kit.capsule(THREE, [x, R.legTop, z], [x + 0.01, 0.07, z], r, { cap: 6, radial: 16, rings: 2 }), body, bone));
      parts.push(rigid(kit.sphere(THREE, [x + 0.03, 0.042, z], r + 0.012, { w: 16, h: 10, scale: [1.3, 0.58, 1.05] }), body, bone));
      for (const k of [-1, 0, 1]) parts.push(rigid(cone([x + 0.1, 0.03, z + k * 0.034], [x + 0.145, 0.018, z + k * 0.04], 0.014, 0.002, 8), horn, bone));
    }

    // the tail: one smooth tapering curve that curls up at the end, spikes along its top, a gold spade at the tip
    const tail = new THREE.CatmullRomCurve3([[-0.2, 0.38, 0], [-0.38, 0.3, 0], [-0.55, 0.26, 0], [-0.68, 0.29, 0], [-0.77, 0.37, 0], [-0.81, 0.46, 0]].map((p) => V(p)));
    const TR = [0.1, 0.03];
    parts.push(rigid(taper(tail, TR[0], TR[1]), body, 'tail'));
    const end = tail.getPointAt(1), dir = tail.getTangentAt(1);
    parts.push(rigid(kit.sphere(THREE, end.toArray(), TR[1], { w: 12, h: 8 }), body, 'tail'));
    for (const t of [0.3, 0.48, 0.66]) { const p = tail.getPointAt(t), d = tail.getTangentAt(t), up = V([d.y, -d.x, 0]).normalize(); if (up.y < 0) up.negate();
      const b = p.clone().addScaledVector(up, TR[0] + (TR[1] - TR[0]) * t - 0.01), tip = b.clone().addScaledVector(up, 0.055).addScaledVector(d, 0.02);
      parts.push(rigid(cone(b.toArray(), tip.toArray(), 0.026, 0.003, 10, 0.6), spike, 'tail')); }
    const spade = new THREE.ExtrudeGeometry(new THREE.Shape([[0, -0.02], [0.05, -0.06], [0.13, 0], [0.05, 0.06], [0, 0.02]].map(([u, v]) => new THREE.Vector2(u, v))), { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 1 });
    spade.translate(0, 0, -0.011); spade.rotateZ(Math.atan2(dir.y, dir.x)); spade.translate(end.x, end.y, 0);
    parts.push(rigid(spade, spike, 'tail'));
    return { parts };
  },
};
