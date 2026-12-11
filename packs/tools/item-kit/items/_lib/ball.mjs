// SPDX-License-Identifier: Apache-2.0
// A football: a sphere with the twelve pentagons of a truncated icosahedron laid on it (the classic ball). Each
// pentagon's corners sit a third of the way along the icosahedron's edges, so the pattern is the real one.
export function ball(THREE, k, { r, at, skin, patches, seg = 40 }) {
  const C = new THREE.Vector3(...at);
  k.add(skin, k.sphere(r, { w: seg, h: Math.round(seg * 0.7), at }));
  const phi = (1 + Math.sqrt(5)) / 2, V = [];
  for (const [a, b] of [[1, phi], [-1, phi], [1, -phi], [-1, -phi]]) V.push([0, a, b], [a, b, 0], [b, 0, a]);
  const P = V.map((v) => new THREE.Vector3(...v).normalize()), edge = Math.min(...P.slice(1).map((p) => P[0].distanceTo(p)));
  const pos = [], R = r * 1.0025;
  for (const c of P) {
    const nb = P.filter((p) => p !== c && Math.abs(p.distanceTo(c) - edge) < 1e-6);
    const e1 = new THREE.Vector3().subVectors(nb[0], c).projectOnPlane(c).normalize(), e2 = new THREE.Vector3().crossVectors(c, e1);
    nb.sort((a, b) => Math.atan2(a.clone().sub(c).dot(e2), a.clone().sub(c).dot(e1)) - Math.atan2(b.clone().sub(c).dot(e2), b.clone().sub(c).dot(e1)));
    const corners = nb.map((p) => c.clone().lerp(p, 1 / 3).normalize());
    // a fan of 5 triangles, each cut into 9 so it follows the ball
    for (let i = 0; i < 5; i++) {
      const A = c, B = corners[i], D = corners[(i + 1) % 5], n = 3, pt = (a, b) => A.clone().multiplyScalar(1 - a - b).addScaledVector(B, a).addScaledVector(D, b).normalize().multiplyScalar(R).add(C);
      for (let a = 0; a < n; a++) for (let b = 0; b < n - a; b++) {
        const p0 = pt(a / n, b / n), p1 = pt((a + 1) / n, b / n), p2 = pt(a / n, (b + 1) / n);
        pos.push(...p0.toArray(), ...p1.toArray(), ...p2.toArray());
        if (b < n - a - 1) { const p3 = pt((a + 1) / n, (b + 1) / n); pos.push(...p1.toArray(), ...p3.toArray(), ...p2.toArray()); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // faces out: test one triangle
  const a = new THREE.Vector3(pos[0], pos[1], pos[2]), b = new THREE.Vector3(pos[3], pos[4], pos[5]), d = new THREE.Vector3(pos[6], pos[7], pos[8]);
  if (new THREE.Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a)).dot(a.clone().sub(C)) < 0) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1); p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, x, y, z); } }
  k.add(patches, g, { crease: 30 });
}
