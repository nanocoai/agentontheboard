// SPDX-License-Identifier: Apache-2.0
// Shapes for shop items. Runs in the bake page, with three.js. Every shape is a BufferGeometry in metres in the glTF
// frame: +Y up, +Z the front. Most shapes take an options object `o` with at ([x, y, z]), rot ([x, y, z] radians,
// Euler order XYZ unless o.order) and scale (a number or [x, y, z]), applied in that order: scale, turn, move.
// Normals are not needed: the kit gives every part creased normals when it merges them (page/build.mjs).
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function makeShapes(THREE) {
  const S = {}, V2 = (p) => new THREE.Vector2(p[0], p[1]), V3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);

  S.place = (g, o = {}) => {
    if (o.scale != null) { const s = Array.isArray(o.scale) ? o.scale : [o.scale, o.scale, o.scale]; g.scale(s[0], s[1], s[2]); }
    if (o.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rot[0], o.rot[1], o.rot[2], o.order || 'XYZ')));
    if (o.at) g.translate(o.at[0], o.at[1], o.at[2]);
    return g;
  };
  // turn a shape made along +Y so that its axis is X or Z (o.axis), then place it
  const axis = (g, a) => { if (a === 'x') g.rotateZ(-Math.PI / 2); else if (a === 'z') g.rotateX(Math.PI / 2); else if (a === '-x') g.rotateZ(Math.PI / 2); else if (a === '-z') g.rotateX(-Math.PI / 2); return g; };
  S.axis = axis;

  // ---- profiles (2D [r, y] or [x, y] point lists) ----
  // round the corners of a polyline: a point [x, y, radius] gets a soft corner of that radius (quadratic, `steps` segments)
  S.round = (pts, steps = 4) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], rad = p[2] || 0;
      if (!rad || i === 0 || i === pts.length - 1) { out.push([p[0], p[1]]); continue; }
      const a = pts[i - 1], b = pts[i + 1], d1 = [p[0] - a[0], p[1] - a[1]], d2 = [b[0] - p[0], b[1] - p[1]];
      const l1 = Math.hypot(d1[0], d1[1]), l2 = Math.hypot(d2[0], d2[1]), t1 = Math.min(rad, l1 / 2), t2 = Math.min(rad, l2 / 2);
      const s = [p[0] - (d1[0] / l1) * t1, p[1] - (d1[1] / l1) * t1], e = [p[0] + (d2[0] / l2) * t2, p[1] + (d2[1] / l2) * t2];
      for (let k = 0; k <= steps; k++) { const t = k / steps, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
    }
    return out;
  };
  // a smooth curve through the points (centripetal Catmull-Rom), n + 1 points
  S.spline = (pts, n = 32) => new THREE.SplineCurve(pts.map(V2)).getPoints(n).map((v) => [v.x, v.y]);
  // a quarter or half ellipse as profile points: centre, radii, angles in degrees
  S.arc = (cx, cy, rx, ry, a0, a1, n = 8) => { const out = []; for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return out; };

  // ---- solids ----
  // a body of revolution about +Y. Points [r, y] in order up the outside (bottom centre -> out -> up -> in -> top
  // centre) so the faces point out; o.seg segments round, o.phi0/o.phi for a part turn
  S.lathe = (pts, o = {}) => S.place(axis(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(0, p[0]), p[1])), o.seg ?? 48, o.phi0 ?? 0, o.phi ?? Math.PI * 2), o.axis), o);
  // a box (w along x, h along y, d along z), with rounded edges when o.r > 0 (o.seg 1..4 steps per edge)
  S.box = (size, o = {}) => {
    const [w, h, d] = size, r = Math.min(o.r ?? 0, w / 2 - 1e-5, h / 2 - 1e-5, d / 2 - 1e-5);
    return S.place(r > 0 ? new RoundedBoxGeometry(w, h, d, o.seg ?? 2, r) : new THREE.BoxGeometry(w, h, d), o);
  };
  // a cylinder (radius r, height h, centred, axis Y unless o.axis) with soft edges of radius o.bevel; o.rTop tapers it
  S.cyl = (r, h, o = {}) => {
    const rt = o.rTop ?? r, b = Math.max(0, Math.min(o.bevel ?? Math.min(r, rt, h) * 0.12, r * 0.98, rt * 0.98, h * 0.49));
    const pts = b > 0 ? S.round([[0, -h / 2], [r, -h / 2, b], [rt, h / 2, b], [0, h / 2]], o.steps ?? 3) : [[0, -h / 2], [r, -h / 2], [rt, h / 2], [0, h / 2]];
    return S.place(axis(S.lathe(pts, { seg: o.seg ?? 32 }), o.axis), o);
  };
  // a ring of square-ish cross-section (a band): inner and outer radius, height, soft edges
  S.band = (r0, r1, h, o = {}) => {
    const b = Math.min(o.bevel ?? (r1 - r0) * 0.3, (r1 - r0) * 0.49, h * 0.49), m = (r0 + r1) / 2; // a closed loop, round the corners
    const pts = S.round([[m, -h / 2], [r1, -h / 2, b], [r1, h / 2, b], [r0, h / 2, b], [r0, -h / 2, b], [m, -h / 2]], o.steps ?? 2);
    return S.place(axis(S.lathe(pts, { seg: o.seg ?? 48 }), o.axis), o);
  };
  S.sphere = (r, o = {}) => S.place(new THREE.SphereGeometry(r, o.w ?? 24, o.h ?? 16, o.phi0 ?? 0, o.phi ?? Math.PI * 2, o.theta0 ?? 0, o.theta ?? Math.PI), o);
  // a capsule from point a to point b
  S.capsule = (a, b, r, o = {}) => {
    const A = V3(a), B = V3(b), L = A.distanceTo(B), g = new THREE.CapsuleGeometry(r, Math.max(L, 1e-5), o.cap ?? 6, o.radial ?? 16, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g;
  };
  // a torus: ring radius R, tube radius r, in the XZ plane (axis Y) unless o.axis ('x', 'z'); o.arc for part of it
  S.torus = (R, r, o = {}) => {
    const g = new THREE.TorusGeometry(R, r, o.radial ?? 10, o.tubular ?? 48, o.arc ?? Math.PI * 2); // in the XY plane, axis Z
    if (!o.axis || o.axis === 'y') g.rotateX(Math.PI / 2); else if (o.axis === 'x') g.rotateY(Math.PI / 2);
    return S.place(g, o);
  };
  // a cone or pyramid frustum by lathe with few sides (o.sides 4 = square), turned by o.phi0
  S.frustum = (r0, r1, h, o = {}) => S.place(axis(new THREE.LatheGeometry([V2([0, 0]), V2([r0, 0]), V2([r1, h]), V2([0, h])], o.sides ?? 4, o.phi0 ?? Math.PI / 4), o.axis), o);
  // a cut gem (flat facets): girdle radius r, height h; faceted when the part's crease is small
  S.gem = (r, h, o = {}) => S.place(new THREE.LatheGeometry([V2([0, -h * 0.62]), V2([r, 0]), V2([r * 0.92, h * 0.12]), V2([r * 0.58, h * 0.38]), V2([0, h * 0.38])], o.facets ?? 8, Math.PI / 8), o);
  // a keycap: a square frustum with a soft top, w x d at the base, h tall
  S.keycap = (w, d, h, o = {}) => {
    const k = Math.SQRT2, t = o.taper ?? 0.8, pts = [[0, 0], [0.5 * k, 0], [0.5 * k * t, h * 0.86], [0.5 * k * t * 0.86, h], [0, h - (o.dish ?? 0) ]];
    const g = new THREE.LatheGeometry(pts.map(V2), 4, Math.PI / 4); g.scale(w, 1, d); return S.place(g, o);
  };

  // ---- tubes ----
  // a tube along a smooth curve through `points` (or a three.js curve), radius r or r(t) for t in 0..1. o.seg along,
  // o.radial round, o.caps 'round' (default), 'flat' or 'none', o.squash flattens the section (ratio of the normal axis)
  S.sweep = (points, radius, o = {}) => {
    const closed = !!o.closed, curve = points.isCurve ? points : new THREE.CatmullRomCurve3(points.map(V3), closed, o.curve || 'centripetal');
    const segs = o.seg ?? 32, radial = o.radial ?? 10, rf = typeof radius === 'function' ? radius : () => radius, sq = o.squash ?? 1;
    const fr = curve.computeFrenetFrames(segs, closed), pos = [], idx = [], ring = radial + 1;
    const twist = o.up ? V3(o.up) : null;
    const ringAt = (P, N, B, r) => { for (let j = 0; j <= radial; j++) { const a = (j / radial) * Math.PI * 2, c = Math.cos(a) * r * sq, s = Math.sin(a) * r;
      pos.push(P.x + c * N.x + s * B.x, P.y + c * N.y + s * B.y, P.z + c * N.z + s * B.z); } };
    const frame = (i) => { let N = fr.normals[i].clone(), B = fr.binormals[i].clone(); if (twist) { const T = fr.tangents[i]; B = new THREE.Vector3().crossVectors(T, twist).normalize(); if (B.lengthSq() < 1e-8) B = fr.binormals[i].clone(); N = new THREE.Vector3().crossVectors(B, T).normalize(); } return [N, B]; };
    const caps = closed ? 'none' : o.caps || 'round', capN = caps === 'round' ? o.capSteps ?? 4 : caps === 'flat' ? 1 : 0;
    const rings = [];
    if (capN) { const P = curve.getPointAt(0), T = fr.tangents[0], [N, B] = frame(0), r = rf(0);
      for (let k = capN; k >= 1; k--) { const ph = caps === 'round' ? (k / capN) * Math.PI / 2 : Math.PI / 2, rr = r * Math.cos(ph), back = caps === 'round' ? r * Math.sin(ph) : 0;
        rings.push([P.clone().addScaledVector(T, -back), N, B, k === capN ? 0 : rr]); } }
    for (let i = 0; i <= segs; i++) { const t = i / segs, [N, B] = frame(i); rings.push([curve.getPointAt(t), N, B, rf(t)]); }
    if (capN) { const P = curve.getPointAt(1), T = fr.tangents[segs], [N, B] = frame(segs), r = rf(1);
      for (let k = 1; k <= capN; k++) { const ph = caps === 'round' ? (k / capN) * Math.PI / 2 : Math.PI / 2, rr = r * Math.cos(ph), fwd = caps === 'round' ? r * Math.sin(ph) : 0;
        rings.push([P.clone().addScaledVector(T, fwd), N, B, k === capN ? 0 : rr]); } }
    for (const [P, N, B, r] of rings) ringAt(P, N, B, r);
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < radial; j++) { const a = i * ring + j, b = (i + 1) * ring + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    // faces must point out: test one face against the curve
    const mid = Math.floor(rings.length / 2) * ring, P0 = V3(pos.slice(mid * 3, mid * 3 + 3)), P1 = V3(pos.slice((mid + 1) * 3, mid * 3 + 6)), P2 = V3(pos.slice((mid + ring) * 3, (mid + ring) * 3 + 3));
    const n = new THREE.Vector3().crossVectors(P1.clone().sub(P0), P2.clone().sub(P0)), out = P0.clone().sub(rings[Math.floor(rings.length / 2)][0]);
    if (n.dot(out) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); }
    return S.place(g, o);
  };

  // ---- flat shapes, extruded ----
  S.rrect = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false); s.lineTo(x + w, y + h - r);
    s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false); return s; };
  S.circle = (r, cx = 0, cy = 0) => { const s = new THREE.Shape(); s.absarc(cx, cy, r, 0, Math.PI * 2, false); return s; };
  S.poly = (pts) => new THREE.Shape(pts.map(V2));
  S.hole = (shape) => { const p = new THREE.Path(); p.setFromPoints(shape.getPoints()); return p; };
  // a star with n points (outer radius r1, inner r0), point up
  S.star = (n, r1, r0) => { const pts = []; for (let i = 0; i < n * 2; i++) { const a = Math.PI / 2 + (i * Math.PI) / n, r = i % 2 ? r0 : r1; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return S.poly(pts); };
  S.heart = (s) => { const h = new THREE.Shape(); h.moveTo(0, -0.5 * s); h.bezierCurveTo(-0.15 * s, -0.32 * s, -0.55 * s, -0.08 * s, -0.5 * s, 0.18 * s);
    h.bezierCurveTo(-0.45 * s, 0.46 * s, -0.08 * s, 0.52 * s, 0, 0.28 * s); h.bezierCurveTo(0.08 * s, 0.52 * s, 0.45 * s, 0.46 * s, 0.5 * s, 0.18 * s);
    h.bezierCurveTo(0.55 * s, -0.08 * s, 0.15 * s, -0.32 * s, 0, -0.5 * s); return h; };
  // extrude a shape (in its XY plane) to depth d along Z, centred on z = 0, with a soft edge (o.bevel): the outline stays
  // the shape's own and the total depth stays d
  S.extrude = (shape, d, o = {}) => {
    const b = Math.min(o.bevel ?? 0, d * 0.49), g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-5, d - 2 * b), bevelEnabled: b > 0, bevelThickness: b,
      bevelSize: b, bevelOffset: -b, bevelSegments: o.bevelSeg ?? 2, curveSegments: o.curveSeg ?? 8, steps: o.steps ?? 1 });
    g.translate(0, 0, -(d - 2 * b) / 2); return S.place(g, o);
  };

  // ---- surfaces ----
  // a grid surface fn(u, v) -> [x, y, z], u and v in 0..1; o.flip turns the faces round
  S.surface = (fn, nu, nv, o = {}) => {
    const pos = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...fn(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (o.flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return S.place(g, o);
  };
  // a thin slab along a surface: { front, back, edge } at +-t/2 along the surface normal (front: the side the normal of
  // fn's (u, v) order points to), with closed edges
  S.slab = (fn, nu, nv, t, o = {}) => {
    const e = 1e-3, nrm = (u, v) => { const p = fn(u, v), pu = fn(Math.min(1, u + e), v), pu0 = fn(Math.max(0, u - e), v), pv = fn(u, Math.min(1, v + e)), pv0 = fn(u, Math.max(0, v - e));
      const du = V3(pu).sub(V3(pu0)), dv = V3(pv).sub(V3(pv0)), n = new THREE.Vector3().crossVectors(du, dv).normalize(); return [p, n]; };
    const off = (s) => (u, v) => { const [p, n] = nrm(u, v), th = (typeof t === 'function' ? t(u, v) : t) / 2; return [p[0] + n.x * th * s, p[1] + n.y * th * s, p[2] + n.z * th * s]; };
    const front = S.surface(off(1), nu, nv), back = S.surface(off(-1), nu, nv, { flip: true });
    // the rim: four strips joining front and back
    const rim = [], add = (list) => { for (let i = 0; i < list.length - 1; i++) { const [u0, v0] = list[i], [u1, v1] = list[i + 1];
      const a = off(1)(u0, v0), b = off(1)(u1, v1), c = off(-1)(u0, v0), d = off(-1)(u1, v1); rim.push(...a, ...c, ...b, ...b, ...c, ...d); } };
    const side = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    add(side(nu, (s) => [s, 0])); add(side(nv, (s) => [1, s])); add(side(nu, (s) => [1 - s, 1])); add(side(nv, (s) => [0, 1 - s]));
    const edge = new THREE.BufferGeometry(); edge.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3));
    return { front: S.place(front, o), back: S.place(back, o), edge: S.place(edge, o) };
  };

  // ---- deforms ----
  // move every vertex: f(x, y, z) -> [x, y, z]
  S.warp = (g, f) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = f(P.getX(i), P.getY(i), P.getZ(i)); P.setXYZ(i, v[0], v[1], v[2]); } P.needsUpdate = true; g.deleteAttribute('normal'); return g; };
  S.clone = (g) => g.clone();
  return S;
}

// a small seeded random generator (mulberry32): the same seed gives the same item on every bake
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// smooth value noise in 3D (0..1), seeded: for lumps, knit and leaves
export function noise3(seed = 1) {
  const h = (x, y, z) => { let n = (x * 374761393 + y * 668265263 + z * 1274126177 + seed * 974711) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const s = (t) => t * t * (3 - 2 * t), L = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = s(x - X), fy = s(y - Y), fz = s(z - Z);
    return L(L(L(h(X, Y, Z), h(X + 1, Y, Z), fx), L(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), fx), fy), L(L(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), fx), L(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), fx), fy), fz); };
}
