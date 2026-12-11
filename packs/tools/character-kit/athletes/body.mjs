// SPDX-License-Identifier: Apache-2.0
// The athletes: stylized people for the sport worlds (parts route), in the bots' chunky, friendly finish: a big round
// head with a live face, ears and a nose, a kit on a sturdy little body, and hair styles to choose from. Every build
// (slim, mid, broad) shares one head, so every hair style fits every body.
//
// Colours come from a palette: one small texture of 5 x 5 cells (8 px each) on the body's one material, `athlete`. A
// client paints a palette per person (skin tone, kit colours) and the shirt's own picture (the shirt material, with
// ShirtArt's UVs: u round the body from the front, 0.25 toward the wearer's left; v from the hem up), so a person is a
// few draw calls: the body, the shirt, the face and the hair. Hair styles are attachments under the body bone (one shown
// at a time); their material is `hair`.
// The athletes pack's players are robots now (robots/player-bot.mjs); the robot kit (robots/robot-kit.mjs) takes this
// file's palette (CELLS, PALETTE, cellUV), so a client dresses a robot as it dresses these people. The people's own
// modules left the kit (git history has them); a module of one line, `export default athlete('mid')`, bakes one again.
// Model units: 1.0 = 1.56 m, feet at y = 0, +x = front, +y = up, +z = the viewer's left (the wearer's right).
import { faceLayout, profile } from '../bots/common.mjs';
import { ATHLETE_MOVES } from '../rig/moves.mjs';

export const SCALE = 1.56; // metres per model unit (the office's standard character height)
const TAU = Math.PI * 2;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrapA = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI; // to -PI..PI

// ---- the palette ----
// sleeve_p / cuff_p are on the free arm (-z: Godot's +X, the wearer's left), sleeve_n / cuff_n on the prop arm: the
// names of ShirtArt's trims, so a match kit's trim colours map straight onto the cells.
// shorts_trim is the shorts' hems and side stripes, sock_trim the socks' band and turned-down top, boot_trim the boots'
// stripes and collar. hands and wrists are skin in the club; a keeper's gloves colour them (the mitten and its cuff),
// and a wristband the wrist.
export const CELLS = ['skin', 'collar', 'sleeve_p', 'sleeve_n', 'cuff_p', 'cuff_n', 'shorts', 'shorts_trim',
  'socks', 'sock_trim', 'ankle', 'boots', 'soles', 'boot_trim', 'hands', 'band', 'studs', 'wrists'];
export const PALETTE = { columns: 5, cell_px: 8, size_px: 40 };
export const COLOURS = { skin: '#e2b08c', collar: '#f4f4f2', sleeve_p: '#2f6fd6', sleeve_n: '#2f6fd6', cuff_p: '#f4f4f2',
  cuff_n: '#f4f4f2', shorts: '#f4f4f2', shorts_trim: '#2f6fd6', socks: '#2f6fd6', sock_trim: '#f4f4f2', ankle: '#2f6fd6',
  boots: '#22262f', soles: '#e9e9e4', boot_trim: '#f0c14b', hands: '#e2b08c', band: '#f4f4f2', studs: '#d9d9d4',
  wrists: '#e2b08c' };
export const ROUGHNESS = { skin: 0.5, collar: 0.8, sleeve_p: 0.8, sleeve_n: 0.8, cuff_p: 0.8, cuff_n: 0.8, shorts: 0.72,
  shorts_trim: 0.72, socks: 0.86, sock_trim: 0.86, ankle: 0.86, boots: 0.3, soles: 0.6, boot_trim: 0.38, hands: 0.5, band: 0.8,
  studs: 0.45, wrists: 0.5 };
export const SHIRT_COLOUR = '#2f6fd6';
export const HAIR_COLOUR = '#3b2618';
// the cell's centre in glTF UV (origin top left)
export function cellUV(name) {
  const k = CELLS.indexOf(name); if (k < 0) throw new Error('unknown palette cell ' + name);
  return [((k % PALETTE.columns) + 0.5) / PALETTE.columns, (Math.floor(k / PALETTE.columns) + 0.5) / PALETTE.columns];
}
function paletteTexture(THREE, doc, fill, name, srgb) {
  const cv = doc.createElement('canvas'), n = PALETTE.size_px, c = PALETTE.cell_px; cv.width = cv.height = n; const g = cv.getContext('2d');
  CELLS.forEach((cell, k) => { g.fillStyle = fill(cell); g.fillRect((k % PALETTE.columns) * c, Math.floor(k / PALETTE.columns) * c, c, c); });
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.name = name; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t;
}
// every vertex of a part samples its cell
function paint(THREE, g, cell) {
  const [u, v] = cellUV(cell), n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { uv[i * 2] = u; uv[i * 2 + 1] = v; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

// ---- geometry helpers ----
// weld by position (a sphere's seam and poles), drop collapsed triangles, smooth normals
function smoothed(THREE, g) {
  const P = g.attributes.position, n = P.count, seen = new Map(), pos = [], remap = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${P.getX(i).toFixed(6)},${P.getY(i).toFixed(6)},${P.getZ(i).toFixed(6)}`; let j = seen.get(k);
    if (j === undefined) { j = pos.length / 3; seen.set(k, j); pos.push(P.getX(i), P.getY(i), P.getZ(i)); }
    remap[i] = j;
  }
  const src = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i), I = [];
  for (let i = 0; i < src.length; i += 3) { const a = remap[src[i]], b = remap[src[i + 1]], c = remap[src[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setIndex(I); out.computeVertexNormals();
  return out;
}
// a star-shaped blob: a unit sphere's directions pushed out to r(d) around c; `post` may move each point after
function blob(THREE, c, r, { w = 40, h = 28, post } = {}) {
  const g = new THREE.SphereGeometry(1, w, h), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), l = Math.hypot(x, y, z) || 1, d = [x / l, y / l, z / l], k = r(d);
    let p = [c[0] + d[0] * k, c[1] + d[1] * k, c[2] + d[2] * k]; if (post) p = post(p, d); P.setXYZ(i, p[0], p[1], p[2]);
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); return smoothed(THREE, g);
}
const ellR = (rx, ry, rz) => ([x, y, z]) => 1 / Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2);
function ellipsoid(THREE, c, [rx, ry, rz], o = {}) { return blob(THREE, c, ellR(rx, ry, rz), o); }
// a body of revolution along a straight axis a -> b: prof [[r, q]] with q the distance from a (increasing)
function along(THREE, a, b, prof, { seg = 28 } = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const g = new THREE.LatheGeometry(prof.map(([r, q]) => new THREE.Vector2(Math.max(0, r), q)), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  g.translate(A.x, A.y, A.z); return g;
}
// sample a radius function into a lathe profile from q0 to q1 (n steps), optionally closing either end
function prof(r, q0, q1, n, { close0 = false, close1 = false } = {}) {
  const out = []; if (close0) out.push([0, q0]);
  for (let i = 0; i <= n; i++) { const q = q0 + ((q1 - q0) * i) / n; out.push([r(q), q]); }
  if (close1) out.push([0, q1]); return out;
}
// rings of superellipse sections: w(y) half-width (z), d(y) half-depth (x), cx(y) the centre (x). u by arc length from the
// front (0.25 toward -z), v = 1 at y0 up to 0 at y1 (glTF UV). Normals from the surface itself, so the seam is smooth.
function loft(THREE, { y0, y1, w, d, cx = () => 0, n = 2.3, segY = 26, segA = 56, uvTop }) {
  const e = 2 / n, top = uvTop ?? y1;
  const at = (y, ph) => { const c = Math.cos(ph), s = Math.sin(ph); return [cx(y) + d(y) * Math.sign(c) * Math.abs(c) ** e, y, -w(y) * Math.sign(s) * Math.abs(s) ** e]; };
  const P = [], N = [], UV = [], I = [], h = 1e-4;
  for (let i = 0; i <= segY; i++) {
    const t = i / segY, y = y0 + (y1 - y0) * t, pts = [], L = [0];
    for (let j = 0; j <= segA; j++) pts.push(at(y, (j / segA) * TAU));
    for (let j = 1; j <= segA; j++) L.push(L[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][2] - pts[j - 1][2]));
    for (let j = 0; j <= segA; j++) {
      const ph = (j / segA) * TAU, p = pts[j], a1 = at(y, ph + h), a0 = at(y, ph - h), b1 = at(y + h, ph), b0 = at(y - h, ph);
      const ta = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], tb = [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]];
      const nx = ta[1] * tb[2] - ta[2] * tb[1], ny = ta[2] * tb[0] - ta[0] * tb[2], nz = ta[0] * tb[1] - ta[1] * tb[0], l = Math.hypot(nx, ny, nz) || 1;
      P.push(...p); N.push(nx / l, ny / l, nz / l); UV.push(L[j] / L[segA], 1 - (y - y0) / (top - y0));
    }
  }
  for (let i = 0; i < segY; i++) for (let j = 0; j < segA; j++) { const a = i * (segA + 1) + j, b = a + 1, c = a + segA + 1, dd = c + 1; I.push(a, b, c, b, dd, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  return { geometry: g, perimeter: (y) => { let L = 0, q = at(y, 0); for (let j = 1; j <= 256; j++) { const p = at(y, (j / 256) * TAU); L += Math.hypot(p[0] - q[0], p[2] - q[2]); q = p; } return L; } };
}
// a ring that closes a loft's open end: from the section at y (scale 1) in to `k` of it, facing `down` or up
function annulus(THREE, y, w, d, cx, k, down, { n = 2.3, segA = 56, uv } = {}) {
  const e = 2 / n, P = [], I = [], at = (s, ph) => { const c = Math.cos(ph), q = Math.sin(ph); return [cx + s * d * Math.sign(c) * Math.abs(c) ** e, y, -s * w * Math.sign(q) * Math.abs(q) ** e]; };
  for (let j = 0; j <= segA; j++) { const ph = (j / segA) * TAU; P.push(...at(1, ph), ...at(k, ph)); }
  for (let j = 0; j < segA; j++) { const a = j * 2, b = a + 1, c = a + 2, dd = a + 3; if (down) I.push(a, b, c, b, dd, c); else I.push(a, c, b, b, c, dd); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  if (uv) { const U = new Float32Array((P.length / 3) * 2); for (let i = 0; i < P.length / 3; i++) { U[i * 2] = uv(i % 2 === 0 ? 0 : 1, Math.floor(i / 2) / segA)[0]; U[i * 2 + 1] = uv(0, 0)[1]; } g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); }
  return g;
}
// a round tube (radius r; ry tall) along the superellipse section at y (half-depth D, half-width W, centre cx): a collar or a hem
function sectionRing(THREE, y, D, W, cx, r, { n = 2.3, segA = 56, segT = 10, ry = r } = {}) {
  const e = 2 / n, at = (ph) => { const c = Math.cos(ph), q = Math.sin(ph); return [cx + D * Math.sign(c) * Math.abs(c) ** e, -W * Math.sign(q) * Math.abs(q) ** e]; };
  const P = [], I = [];
  for (let j = 0; j <= segA; j++) {
    const ph = (j / segA) * TAU, p = at(ph), p1 = at(ph + 1e-4), p0 = at(ph - 1e-4), tx = p1[0] - p0[0], tz = p1[1] - p0[1], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l; // outward in xz
    for (let k = 0; k <= segT; k++) { const a = (k / segT) * TAU; P.push(p[0] + r * Math.cos(a) * nx, y + ry * Math.sin(a), p[1] + r * Math.cos(a) * nz); }
  }
  for (let j = 0; j < segA; j++) for (let k = 0; k < segT; k++) { const a = j * (segT + 1) + k, b = a + 1, c = a + segT + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return outward(THREE, smoothed(THREE, g), [cx, y, 0]);
}
// a tube swept along points, radius r(t) for t 0..1 (closed at the tip when r(1) = 0)
function sweep(THREE, points, r, { segs = 24, radial = 12 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), F = curve.computeFrenetFrames(segs, false), P = [], I = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = curve.getPointAt(t), rr = r(t);
    for (let j = 0; j <= radial; j++) { const a = (j / radial) * TAU, n = F.normals[i].clone().multiplyScalar(Math.cos(a)).add(F.binormals[i].clone().multiplyScalar(Math.sin(a))); P.push(c.x + n.x * rr, c.y + n.y * rr, c.z + n.z * rr); }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + 1, c = a + radial + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return outward(THREE, smoothed(THREE, g), points[0]);
}
// make the winding face away from `inside` (a point inside the shape), so back-face culling keeps the outside
function outward(THREE, g, inside) {
  const P = g.attributes.position, I = g.index.array; let s = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(P, I[i]), b = new THREE.Vector3().fromBufferAttribute(P, I[i + 1]), c = new THREE.Vector3().fromBufferAttribute(P, I[i + 2]);
    const n = b.clone().sub(a).cross(c.clone().sub(a)), m = a.add(b).add(c).multiplyScalar(1 / 3).sub(new THREE.Vector3(...inside)); s += n.dot(m);
  }
  if (s < 0) { const J = Array.from(I); for (let i = 0; i < J.length; i += 3) [J[i + 1], J[i + 2]] = [J[i + 2], J[i + 1]]; g.setIndex(J); g.computeVertexNormals(); }
  return g;
}

// ---- the look's proportions ----
// Every build shares them: change one and bake the builds again. legs: the legs' length (1: the office
// rig's, hips at 0.22 and knees at 0.11; the boots keep their size); head: the head's size (1: big and friendly, about
// two fifths of the height); taper: the shirt's width at the chest over its width at the waist (1: straight; a little
// over 1 reads as athletic). The rest follows: the hips, the shirt, the arms and the head move up with the legs, the
// face, the ears and the hair grow with the head.
export const STYLE = { legs: 1, head: 1, taper: 1.08 };
const BOOT_TOP = 0.064, PELVIS = 0.22 * STYLE.legs, UP = PELVIS - 0.22, HK = STYLE.head;
// a height on the leg as made for legs 1, on this body (the boot as it is, the leg above it stretched), and back; a
// height over the hips as made for legs 1, on this body (moved up)
const ly = (y) => (y <= BOOT_TOP ? y : BOOT_TOP + ((y - BOOT_TOP) * (PELVIS - BOOT_TOP)) / (0.22 - BOOT_TOP));
const lyInv = (y) => (y <= BOOT_TOP ? y : BOOT_TOP + ((y - BOOT_TOP) * (0.22 - BOOT_TOP)) / (PELVIS - BOOT_TOP));
const ty = (y) => y + UP;
const KNEE = ly(0.11);

// ---- the head (shared by every build) ----
// An egg: a little longer at the back, a fuller crown, the jaw narrowing to a rounded chin, the nape tucked in to the neck.
export const HEAD = { c: [0, ty(0.585) + 0.19 * HK, 0], front: 0.176 * HK, back: 0.186 * HK, side: 0.186 * HK, up: 0.207 * HK, down: 0.19 * HK };
export function headRadius([dx, dy, dz]) {
  const low = sm(-0.1, -0.92, dy), ax = dx > 0 ? HEAD.front * (1 + 0.035 * low) : HEAD.back * (1 - 0.3 * low);
  const ay = dy > 0 ? HEAD.up : HEAD.down, az = HEAD.side * (1 - 0.2 * low);
  return 1 / Math.sqrt((dx / ax) ** 2 + (dy / ay) ** 2 + (dz / az) ** 2);
}
const insideHead = (x, y, z) => { const v = [x - HEAD.c[0], y - HEAD.c[1], z - HEAD.c[2]], l = Math.hypot(...v); return l < 1e-9 || l < headRadius(v.map((q) => q / l)); };
// the face's surface: the head's front x at (y, z) (behind the face plane where the line misses the head: no ink there)
export function headSurf(y, z) {
  let lo = HEAD.c[0] - 0.02, hi = HEAD.c[0] + 0.3;
  if (!insideHead(lo, y, z)) return HEAD.c[0] - 0.05;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (insideHead(m, y, z)) lo = m; else hi = m; }
  return lo;
}
export const FACE = { ...faceLayout(HEAD.c[1] - 0.025 * HK, 0.12 * HK), eyes: 'oval', ink: '#1d2433', lip: '#6a2430', tongue: '#e8848f', browInk: '#3a2a22' };

// ---- hair ----
// The hairline: [azimuth from the front, polar angle from the crown] in degrees, mirrored left and right: the forehead,
// the temples, a short sideburn in front of the ear, over the ear, down behind it to the nape.
const LINE = [[-35, 60], [0, 57], [35, 60], [60, 65], [73, 86], [84, 79], [96, 76], [110, 84], [126, 102], [152, 113], [180, 116], [208, 113]];
const lineFn = (pts, shift = () => 0) => { const f = profile(pts.map(([az, th]) => [th, az])); return (a) => { const d = Math.abs(wrapA(a)) * 180 / Math.PI; return (f(d) + shift(d)) * Math.PI / 180; }; };
const HAIRLINE = lineFn(LINE);
const dirOf = (th, a) => [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)];
const onHead = (d, t) => { const r = headRadius(d) + t; return [HEAD.c[0] + d[0] * r, HEAD.c[1] + d[1] * r, HEAD.c[2] + d[2] * r]; };
const top = (th) => Math.cos(Math.min(th, Math.PI / 2)) ** 2;
const front = (a) => Math.exp(-((wrapA(a) / 0.65) ** 2));
// a cap over the head from the crown to the hairline, pushed out by thick(th, a); its edge thins to `edge` of the
// thickness over the last part (`taper`) and tucks in under the skin. `tips`: locks that reach past the hairline ({n}
// round the head, up to {len} radians, as much as {weight(a)}), so the edge is a row of points and not a line.
// `flow`: combed grooves ({n} of them, {depth} of the thickness deep) from the point the hair grows from or is pulled
// to ({axis}), so it reads as hair and not as a cap
function hairCap(THREE, { line = HAIRLINE, thick, edge = 0.35, taper = 0.24, segA = 60, segT = 18, tips = null, flow = null }) {
  const P = [], I = [];
  const end = (a) => line(a) + (tips ? tips.len * tips.weight(a) * (0.5 + 0.5 * Math.cos(tips.n * a)) ** (tips.p || 1.6) : 0);
  const groove = flow ? grooves(flow) : () => 1;
  for (let i = 0; i <= segT + 1; i++) for (let j = 0; j <= segA; j++) {
    const a = (j / segA) * TAU, th0 = end(a), k = Math.min(i, segT) / segT, th = i <= segT ? th0 * k : th0 + 0.02, d = dirOf(th, a);
    const t = i <= segT ? thick(th, a) * (edge + (1 - edge) * sm(1, 1 - taper, k)) * groove(d) : -0.004;
    P.push(...onHead(d, t));
  }
  for (let i = 0; i <= segT; i++) for (let j = 0; j < segA; j++) { const a = i * (segA + 1) + j, b = a + 1, c = a + segA + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return smoothed(THREE, g);
}
// the grooves' depth at a direction from the head's centre: 1 on a ridge, 1 - depth at the bottom of a groove; none
// near the axis, where they all meet
function grooves({ n, depth, axis }) {
  const u = axis.map((v) => v / Math.hypot(...axis)), t = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]], l1 = Math.hypot(...e1); for (let i = 0; i < 3; i++) e1[i] /= l1;
  const e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  return (d) => { const psi = Math.acos(Math.max(-1, Math.min(1, dot(d, u)))), phi = Math.atan2(dot(d, e2), dot(d, e1));
    return 1 - depth * sm(0.12, 0.5, psi) * (0.5 - 0.5 * Math.cos(n * phi)) ** 2; };
}
// curls: little balls over the cap (a golden-angle spread of directions inside the hairline)
function curls(THREE, rnd, { n, r, base, lift, inset = 0.07, line = HAIRLINE, w = 8, h = 6 }) {
  const out = [], ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, s = Math.sqrt(1 - y * y), ph = i * ga, d = [s * Math.cos(ph), y, s * Math.sin(ph)];
    const th = Math.acos(y), a = Math.atan2(d[2], d[0]); if (th > line(a) - inset) continue;
    const k = r * (0.85 + 0.3 * rnd()), c = onHead(d, base(th, a) + lift);
    const g = new THREE.SphereGeometry(k, w, h); g.translate(...c); out.push(g);
  }
  return out;
}
function merge(THREE, list) {
  let nv = 0, ni = 0; const gs = list.map((g) => (g.index ? g : smoothed(THREE, g)));
  for (const g of gs) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), I = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of gs) { if (!g.attributes.normal) g.computeVertexNormals(); P.set(g.attributes.position.array, ov * 3); N.set(g.attributes.normal.array, ov * 3); const J = g.index.array; for (let i = 0; i < J.length; i++) I[oi + i] = J[i] + ov; ov += g.attributes.position.count; oi += J.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}

// The styles. Each gives the cap's thickness and any extras (balls, a tie and a tail, a bun). top_m is how far the
// style reaches above the head (metres), for a client that places things over the head.
export const HAIR_STYLES = ['buzz', 'short', 'quiff', 'curly', 'afro', 'ponytail', 'bun'];
function hairStyle(THREE, kit, style, M) {
  const { rng } = kit, rnd = rng(17 + HAIR_STYLES.indexOf(style)), hair = [], band = [];
  const slick = (th) => 0.012 + 0.008 * top(th); // pulled back, for the tied styles
  const back = (a) => Math.exp(-((wrapA(a - Math.PI) / 0.8) ** 2));
  const crown = dirOf(0.38, Math.PI); // the whorl the hair grows from, a little behind the top
  if (style === 'buzz') hair.push(hairCap(THREE, { thick: () => 0.0045, edge: 0.55, taper: 0.12 }));
  else if (style === 'short') hair.push(hairCap(THREE, { thick: (th, a) => 0.012 + 0.014 * top(th) + 0.008 * front(a) * sm(0.5, 0.9, th), segA: 112, segT: 20,
    tips: { n: 17, len: 0.13, weight: (a) => front(a) + 0.7 * back(a) }, flow: { n: 30, depth: 0.42, axis: crown } }));
  else if (style === 'quiff') hair.push(hairCap(THREE, { thick: (th, a) => 0.011 + 0.01 * top(th) + 0.042 * front(a) ** 2 * sm(0.12, 0.5, th) * sm(1.02, 0.66, th), taper: 0.3, segA: 112, segT: 22,
    tips: { n: 19, len: 0.1, weight: (a) => (1 - front(a)) * 0.9 }, flow: { n: 26, depth: 0.4, axis: dirOf(1.25, Math.PI) } }));
  else if (style === 'curly') {
    const base = (th) => 0.012 + 0.006 * top(th);
    hair.push(hairCap(THREE, { thick: base, edge: 0.5, segA: 48, segT: 14 }), ...curls(THREE, rnd, { n: 120, r: 0.029, base, lift: 0.004 }));
  } else if (style === 'afro') {
    const line = lineFn(LINE, (d) => 4 + 7 * sm(60, 120, d)); // a little lower over the ears and at the back
    // a round outer shape (an ellipsoid about the head's centre, a little up and back), a soft knobbly surface, thin at
    // the face's edge
    const O = [-0.014, 0.05, 0], S = [0.232, 0.25, 0.246]; // the ball's centre (from the head's) and its half-axes
    const outer = (d) => { let A = 0, B = 0, C = -1; for (let i = 0; i < 3; i++) { A += (d[i] / S[i]) ** 2; B -= (2 * d[i] * O[i]) / S[i] ** 2; C += (O[i] / S[i]) ** 2; }
      return (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A); }; // where a ray from the head's centre leaves the ball
    // puffs of hair, about 7 cm across, all over the outside (a golden-angle spread of centres), so its outline is a
    // cloud's
    const ga = Math.PI * (3 - Math.sqrt(5)), N = 150, puffs = [];
    for (let i = 0; i < N; i++) { const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), ph = i * ga; puffs.push([r * Math.cos(ph), y, r * Math.sin(ph)]); }
    const rho = 0.15;
    const lumps = (th, a) => { const d = dirOf(th, a); let best = 0;
      for (const q of puffs) { const c = d[0] * q[0] + d[1] * q[1] + d[2] * q[2]; if (c < 0.95) continue; const t = Math.acos(Math.min(1, c)) / rho; if (t < 1) best = Math.max(best, (1 - t * t) ** 1.5); }
      return best; };
    const thick = (th, a) => { const d = dirOf(th, a); return Math.max(0.012, outer(d) - headRadius(d)) * (1 - 0.55 * front(a) * sm(0.45, 1.0, th / line(a))) - 0.004 + 0.016 * lumps(th, a) * sm(0.05, 0.45, th / line(a)); };
    hair.push(hairCap(THREE, { line, thick, edge: 0.22, taper: 0.4, segA: 120, segT: 34 }));
  } else if (style === 'ponytail' || style === 'bun') {
    const [th, len] = style === 'bun' ? [0.36, 0] : [1.5, 1], d = dirOf(th, Math.PI), c = onHead(d, slick(th));
    hair.push(hairCap(THREE, { thick: slick, edge: 0.45, segA: 96, segT: 24, flow: { n: 28, depth: 0.5, axis: d } }));
    if (style === 'bun') {
      const b = onHead(d, slick(th) + 0.05); hair.push(ellipsoid(THREE, b, [0.066, 0.06, 0.068], { w: 20, h: 14 }));
      const tie = new THREE.TorusGeometry(0.046, 0.009, 6, 22); tie.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...d))); tie.translate(...onHead(d, slick(th) + 0.008)); band.push(tie);
    } else {
      const p0 = [c[0] - 0.006, c[1], c[2]];
      hair.push(sweep(THREE, [p0, [p0[0] - 0.045, p0[1] - 0.012, 0], [p0[0] - 0.072, p0[1] - 0.075, 0], [p0[0] - 0.066, p0[1] - 0.15, 0], [p0[0] - 0.052, p0[1] - 0.2 * len, 0]],
        (t) => 0.03 * (1 - 0.72 * t) + 0.012 * Math.sin(Math.min(1, t * 2.4) * Math.PI) * (1 - t), { segs: 18, radial: 12 }));
      const tie = new THREE.TorusGeometry(0.026, 0.0085, 6, 18); tie.rotateY(Math.PI / 2); tie.translate(p0[0] - 0.012, p0[1] - 0.002, 0); band.push(tie);
    }
  } else throw new Error('unknown hair style ' + style);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(THREE, hair), M.hair));
  if (band.length) g.add(new THREE.Mesh(paint(THREE, merge(THREE, band), 'band'), M.palette));
  return g;
}

// ---- the builds ----
// The body under the head. At STYLE.legs 1 the legs keep the office rig (pelvis 0.22, knees 0.11), so every move of
// the library reads the same; the arms are a little shorter than a bot's (0.245, the elbow at 0.12) for a person's
// proportions; the shoulders sit at the shirt's side (sh at taper 1, further out with a fuller chest).
export const BUILDS = {
  slim: { w: 0.9, d: 0.93, sh: 0.133, arm: 0.9, leg: 0.92, hipZ: 0.063, neck: 0.92, colour: '#e0864a' },
  mid: { w: 1.0, d: 1.0, sh: 0.143, arm: 1.0, leg: 1.0, hipZ: 0.068, neck: 1.0, colour: '#2f6fd6' },
  broad: { w: 1.13, d: 1.1, sh: 0.158, arm: 1.13, leg: 1.1, hipZ: 0.074, neck: 1.1, colour: '#3aa86b' },
};
const ARM_Y = ty(0.505), HEM = ty(0.204), NECKLINE = ty(0.562), WAIST = 0.141;
const shoulderOf = (B) => +(B.sh + WAIST * (STYLE.taper - 1) * B.w).toFixed(4);
export function rigOf(B) {
  const sh = shoulderOf(B), r4 = (v) => +v.toFixed(4);
  return { pelvis: [0, r4(PELVIS), 0], hipZ: B.hipZ, kneeY: r4(KNEE), armX: 0, armY: r4(ARM_Y), sh, el: +(sh + 0.12).toFixed(3), hand: +(sh + 0.245).toFixed(3), rest: 1.25, propBend: 0 };
}

// the shirt: a jersey that hangs from a fuller chest (STYLE.taper: the chest's width over the waist's), in a little
// at the waist and out again at the hem, which stays wide enough to hang over the shorts all round
function torsoShape(B) {
  const c = WAIST * STYLE.taper, dc = 0.093 * (1 + 0.4 * (STYLE.taper - 1)), at = (pts) => profile(pts.map(([r, y]) => [r, ty(y)]));
  const w = at([[0.148, 0.18], [0.147, 0.2], [0.144, 0.24], [WAIST, 0.3], [WAIST + (c - WAIST) * 0.55, 0.37], [c, 0.43], [c, 0.47], [c * 0.975, 0.5], [c * 0.88, 0.527], [c * 0.69, 0.547], [0.066, 0.562]]);
  const d = at([[0.095, 0.18], [0.094, 0.22], [0.093, 0.29], [0.093 + (dc - 0.093) * 0.6, 0.37], [dc, 0.43], [dc - 0.003, 0.47], [0.086, 0.5], [0.078, 0.527], [0.066, 0.547], [0.053, 0.562]]);
  const cx = at([[0.0, 0.18], [0.0, 0.3], [0.006, 0.42], [0.004, 0.5], [-0.004, 0.562]]);
  // the neckline stays the neck's size on every build; the rest scales
  const k = (y, s) => 1 + (s - 1) * (1 - sm(ty(0.53), ty(0.562), y));
  return { w: (y) => w(y) * k(y, B.w), d: (y) => d(y) * k(y, B.d), cx };
}

// The shirt's knit, a normal map in its UVs (OpenGL's: green up the picture), so it stays under any picture a client
// paints on the shirt: a fine mesh of dimples in staggered rows; the side seams (u 0.25 and 0.75, the wearer's sides,
// from the hem up over the shoulder to the collar): a groove, the felled edge beside it, its stitches; the hem's
// double stitching and the collar's.
export const KNIT = { w: 512, h: 256, cell: 4 };
function knitNormal(THREE, doc) {
  const { w: W, h: H, cell: C } = KNIT, hf = new Float32Array(W * H), g = (x, s) => Math.exp(-(x * x) / (s * s));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ox = (Math.floor(y / C) % 2) * (C / 2), dx = ((x - ox + W) % C) - (C - 1) / 2, dy = (y % C) - (C - 1) / 2;
    let v = -0.5 * g(Math.hypot(dx, dy), 1.1);
    for (const u of [0.25, 0.75]) {
      let sx = x - u * W; sx -= W * Math.round(sx / W);
      v += -1.5 * g(sx, 0.9) + 0.8 * g(sx - 2.6, 1.3) - 0.5 * g(sx - 3.4, 0.7) * (y % 4 < 2 ? 1 : 0);
    }
    for (const r of [H - 6, H - 9, 4]) v += -0.6 * g(y - r, 0.6) * (x % 5 < 3 ? 1 : 0.3);
    hf[y * W + x] = v;
  }
  const cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), at = (x, y) => hf[Math.min(H - 1, Math.max(0, y)) * W + ((x + W) % W)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const nx = -(at(x + 1, y) - at(x - 1, y)) / 2, ny = (at(x, y + 1) - at(x, y - 1)) / 2, l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
    img.data[i] = Math.round((nx / l * 0.5 + 0.5) * 255); img.data[i + 1] = Math.round((ny / l * 0.5 + 0.5) * 255);
    img.data[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.name = 'shirt_knit'; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// A hand: the palm and the fingers together in a mitten's shape (a flattened, rounded slab, thinner and a little
// narrower at the fingers, which curl down past the knuckles) and a thumb out to the front. In the T-pose the arm is
// along z (s: its side) and the palm faces down. o: the palm's middle; a: the build's arm scale.
function mitten(THREE, o, s, a) {
  const L = 0.047 * a, W = 0.034 * a, T = 0.019 * a, K = 0.008 * a, R = 0.085 * a, n = 2.6;
  const r = ([dx, dy, dz]) => {
    const q = Math.max(0, dz * s), w = W * (1 - 0.16 * q * q), t = T * (1.1 - 0.32 * q);
    return 1 / ((Math.abs(dx) / w) ** n + (Math.abs(dy) / t) ** n + (Math.abs(dz) / L) ** n) ** (1 / n);
  };
  const bend = (p) => { // past the knuckles, a bend of radius R: the fingers curl down
    const u = (p[2] - o[2]) * s - K; if (u <= 0) return p;
    const v = p[1] - o[1], ang = u / R;
    return [p[0], o[1] - R + Math.cos(ang) * (R + v), o[2] + s * (K + Math.sin(ang) * (R + v))];
  };
  const palm = blob(THREE, o, r, { w: 24, h: 16, post: bend });
  // the thumb: from the palm's front edge near the wrist, forward, out along the hand and a little down
  const b = [o[0] + 0.55 * W, o[1] - 0.2 * T, o[2] - s * 0.3 * L], dir = [0.62, -0.3, 0.72 * s], dl = Math.hypot(...dir), len = 0.042 * a, R0 = 0.0128 * a;
  const tip = b.map((v, i) => v + (dir[i] / dl) * len);
  const thumb = along(THREE, b, tip, prof((q) => R0 * (1 - 0.12 * (q / len)) * Math.max(0, 1 - ((2 * q) / len - 1) ** 6) ** 0.25, 0, len, 10, { close0: true, close1: true }), { seg: 12 });
  return [palm, thumb];
}

// A boot's stripe on each side of the upper (the upper: an ellipsoid about c with half-axes A), from the toes' side
// back and up toward the heel: no maker's mark
function bootStripes(THREE, c, A) {
  const out = [], N = 16;
  for (const side of [-1, 1]) {
    const P = [], I = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, x = c[0] + A[0] * (0.58 - 0.95 * t), yc = 0.023 + 0.015 * t;
      for (const e of [-0.0034, 0.0034]) {
        const y = yc + e, q = 1 - ((x - c[0]) / A[0]) ** 2 - ((y - c[1]) / A[1]) ** 2;
        P.push(x, y, c[2] + side * (A[2] * Math.sqrt(Math.max(0, q)) + 0.0009));
      }
    }
    for (let i = 0; i < N; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    out.push(outward(THREE, smoothed(THREE, g), c));
  }
  return out;
}

// A shin pad under the sock: a low bulge on the shin's front between the boot and the sock's band, the sock's colour
// (on short socks, the skin's: a shin). r: the leg's radius at a height (as made for legs 1), z: the leg's side.
function shinPad(THREE, z, k, r) {
  const P = [], I = [], NA = 14, NY = 8, y0 = 0.066, y1 = 0.083;
  for (let i = 0; i <= NY; i++) for (let j = 0; j <= NA; j++) {
    const t = i / NY, u = j / NA, y = y0 + (y1 - y0) * t, ph = Math.PI / 2 + 1.0 * (2 * u - 1);
    const bump = (Math.sin(t * Math.PI) * Math.sin(u * Math.PI)) ** 0.6, R = k * r(y) - 0.0006 + 0.0032 * bump;
    P.push(R * Math.sin(ph), ly(y), z + R * Math.cos(ph));
  }
  for (let i = 0; i < NY; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + 1, cc = a + NA + 1, d = cc + 1; I.push(a, b, cc, b, d, cc); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return outward(THREE, smoothed(THREE, g), [0, ly((y0 + y1) / 2), z]);
}

// the leg's radius by height (as made for legs 1): the ankle, the calf, the knee, the thigh
const LEG_R = profile([[0.031, 0.028], [0.034, 0.045], [0.04, 0.065], [0.0432, 0.08], [0.0428, 0.095], [0.0415, 0.11], [0.044, 0.13], [0.049, 0.17], [0.053, 0.21], [0.054, 0.255]]);

export function buildAthlete(THREE, kit, B) {
  const { mat, doc } = kit, R = kit.rig, parts = [];
  const palette = paletteTexture(THREE, doc, (c) => COLOURS[c], 'palette', true), rough = paletteTexture(THREE, doc, (c) => `rgb(255,${Math.round(ROUGHNESS[c] * 255)},0)`, 'palette_rough', false);
  const shirtTex = (() => { const cv = doc.createElement('canvas'); cv.width = 64; cv.height = 32; const g = cv.getContext('2d'); g.fillStyle = SHIRT_COLOUR; g.fillRect(0, 0, 64, 32);
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.name = 'shirt'; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const M = {
    palette: mat.satin('athlete', 0xffffff, { map: palette, roughnessMap: rough, roughness: 1 }),
    shirt: mat.satin('shirt', 0xffffff, { map: shirtTex, normalMap: knitNormal(THREE, doc), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.8 }),
    hair: mat.satin('hair', HAIR_COLOUR, { roughness: 0.46 }),
  };
  const P = (g, cell, bone) => parts.push(kit.rigid(paint(THREE, g, cell), M.palette, bone));
  const W = (g, cell, weights) => parts.push({ geometry: paint(THREE, g, cell), material: M.palette, weights });

  // head, ears, nose, neck: rigid on the body bone (there is no head bone)
  P(blob(THREE, HEAD.c, headRadius, { w: 48, h: 32 }), 'skin', 'body');
  const hy = (dy) => HEAD.c[1] + dy * HK, noseY = hy(-0.033);
  for (const s of [-1, 1]) P(ellipsoid(THREE, [-0.006 * HK, hy(-0.018), s * 0.178 * HK], [0.028 * HK, 0.041 * HK, 0.018 * HK], { w: 12, h: 10 }), 'skin', 'body');
  P(ellipsoid(THREE, [headSurf(noseY, 0) - 0.008 * HK, noseY, 0], [0.019 * HK, 0.021 * HK, 0.024 * HK], { w: 12, h: 10 }), 'skin', 'body');
  P(kit.capsule(THREE, [-0.01, ty(0.49), 0], [-0.01, ty(0.585) + 0.07 * HK, 0], 0.047 * B.neck, { cap: 4, radial: 16, rings: 2 }), 'skin', 'body');

  // the shirt: a lofted torso (its own material, ShirtArt's UVs, the knit), a ribbed collar, the hem's inner lip. Its
  // lower part goes with the pelvis and its upper part with the body bone (which turns and leans the chest, the head
  // and the arms), so a turn or a lean bends the shirt at the waist and its hem stays round the shorts
  const T = torsoShape(B), torso = loft(THREE, { y0: HEM, y1: NECKLINE, ...T, segY: 18, segA: 48 });
  const waist = (x, y) => { const w = sm(ty(0.235), ty(0.36), y); return [['pelvis', 1 - w], ['body', w]]; };
  parts.push({ geometry: torso.geometry, material: M.shirt, weights: waist });
  const hemUV = () => [0, 1];
  parts.push(kit.rigid(annulus(THREE, HEM, T.w(HEM), T.d(HEM), T.cx(HEM), 0.86, true, { segA: 48, uv: hemUV }), M.shirt, 'pelvis'));
  P(sectionRing(THREE, NECKLINE + 0.004, T.d(NECKLINE) + 0.001, T.w(NECKLINE) + 0.001, T.cx(NECKLINE), 0.0075, { segA: 40, segT: 8, ry: 0.0125 }), 'collar', 'body');

  // arms: a skin hose bending at the elbow (its last bit at the wrist its own cell, for a band or a glove's cuff), a
  // sleeve with a ribbed cuff, a shoulder cap, the hand
  for (const s of [-1, 1]) {
    const [S, E] = s < 0 ? ['armS', 'armE'] : ['cardS', 'cardE'], side = s < 0 ? 'p' : 'n', a = B.arm, y = R.armY, x = R.armX;
    const q0 = R.sh - 0.012, wrist = R.hand - 0.03, L = wrist - q0, cuffQ = L - 0.024;
    const qe = R.el - q0, armR = (q) => a * (q < qe ? 0.046 - 0.005 * (q / qe) : 0.041 - 0.007 * ((q - qe) / (L - qe)));
    W(along(THREE, [x, y, s * q0], [x, y, s * (q0 + cuffQ)], prof(armR, 0, cuffQ, 11, { close0: true }), { seg: 16 }), 'skin', kit.armWeights(S, E, R.el, 0.04));
    W(along(THREE, [x, y, s * (q0 + cuffQ)], [x, y, s * wrist], prof((q) => armR(cuffQ + q), 0, L - cuffQ, 3, { close1: true }), { seg: 16 }), 'wrists', kit.armWeights(S, E, R.el, 0.04));
    const sl0 = R.sh - 0.03, sl1 = R.sh + 0.068;
    P(along(THREE, [x, y, s * sl0], [x, y, s * sl1], prof((q) => a * (0.055 + 0.003 * Math.sin((q / (sl1 - sl0)) * Math.PI)), 0, sl1 - sl0, 4), { seg: 20 }), 'sleeve_' + side, S);
    P(along(THREE, [x, y, s * (sl1 - 0.012)], [x, y, s * (sl1 + 0.0015)], [[0.0556 * a, 0], [0.0584 * a, 0.0035], [0.0584 * a, 0.009], [0.0558 * a, 0.0133], [0.0455 * a, 0.0135]], { seg: 20 }), 'cuff_' + side, S);
    P(kit.sphere(THREE, [x, y, s * R.sh], 0.058 * a, { w: 16, h: 12 }), 'sleeve_' + side, S);
    for (const g of mitten(THREE, [x + 0.003, y - 0.002, s * (R.hand + 0.01)], s, a)) P(g, 'hands', E);
  }

  // legs: skin to the knee, the sock's turned-down top, a band, the sock, the ankle (its own cell: a short sock or the
  // long one), a shin pad under the sock. Heights as made for legs 1, stretched above the boot (ly)
  for (const s of [-1, 1]) {
    const [H, K] = s > 0 ? ['hipL', 'kneeL'] : ['hipR', 'kneeR'], z = s * R.hipZ, k = B.leg, LW = kit.legWeights(H, K, R.kneeY, 0.03);
    const seg = (y0, y1, cell, n, o = {}) => { const Y0 = ly(y0), Y1 = ly(y1);
      W(along(THREE, [0, Y0, z], [0, Y1, z], prof((q) => k * LEG_R(lyInv(Y0 + q)) + (o.bulge ? o.bulge * Math.sin((q / (Y1 - Y0)) * Math.PI) : 0), 0, Y1 - Y0, n, o), { seg: 18 }), cell, LW); };
    seg(0.028, 0.052, 'ankle', 2, { close0: true }); seg(0.052, 0.072, 'socks', 2); seg(0.072, 0.0775, 'sock_trim', 1); seg(0.0775, 0.084, 'socks', 1);
    seg(0.084, 0.097, 'sock_trim', 2, { bulge: 0.0025 }); seg(0.097, 0.255, 'skin', 8, { close1: true });
    W(shinPad(THREE, z, k, LEG_R), 'socks', LW);
    // the boot: an upper with a flat bottom, a collar round the ankle, a sole with studs, a stripe on each side, a
    // trim on the collar
    const uc = [0.03, 0.03, z], UA = [0.073 * k, 0.034, 0.039 * k];
    P(ellipsoid(THREE, uc, UA, { w: 22, h: 12, post: (p) => [p[0], Math.max(p[1], 0.013), p[2]] }), 'boots', K);
    for (const g of bootStripes(THREE, uc, UA)) P(g, 'boot_trim', K);
    P(along(THREE, [0, 0.028, z], [0, 0.064, z], prof((q) => (0.0355 + 0.002 * Math.sin((q / 0.036) * Math.PI)) * k, 0, 0.036, 3), { seg: 18 }), 'boots', K);
    const trim = new THREE.TorusGeometry(0.0365 * k, 0.0045, 6, 18); trim.rotateX(Math.PI / 2); trim.translate(0, 0.064, z); P(trim, 'boot_trim', K);
    P(ellipsoid(THREE, [0.03, 0.0085, z], [0.077 * k, 0.0085, 0.042 * k], { w: 24, h: 8 }), 'soles', K);
    const studs = [[0.056, 0.018], [0.056, -0.018], [0.024, 0.025], [0.024, -0.025], [-0.05, 0.017], [-0.05, -0.017]].map(([dx, dz]) => {
      const g = new THREE.CylinderGeometry(0.0042, 0.0058, 0.008, 8); g.translate(0.03 + dx * k, -0.002, z + dz * k); return g; });
    P(merge(THREE, studs), 'studs', K);
  }

  // shorts: the seat (rigid on the pelvis), and a wide leg on each thigh with a hem band and a stripe down its outer
  // side. The shirt hangs loose over them, so above the shirt's hem the seat and the legs' tops stay 7 mm or more
  // inside it (closer, the two fight for the same pixels and the shirt shows through the shorts in patches); below
  // the hem the seat fills the hem's opening and closes between the legs; the seat narrows above the body bone's
  // pivot, so a lean does not push it out
  const SW = profile([[0.004, 0.17], [0.126, 0.18], [0.138, 0.2], [0.138, 0.22], [0.132, 0.245], [0.12, 0.272]]), SD = profile([[0.004, 0.17], [0.08, 0.18], [0.087, 0.2], [0.087, 0.22], [0.082, 0.245], [0.072, 0.272]]);
  P(loft(THREE, { y0: ty(0.17), y1: ty(0.272), w: (y) => SW(y - UP) * B.w, d: (y) => SD(y - UP) * B.d, segY: 8, segA: 36 }).geometry, 'shorts', 'pelvis');
  for (const s of [-1, 1]) {
    const H = s > 0 ? 'hipL' : 'hipR', z = s * (R.hipZ + 0.006), k = B.leg, legR = (q) => (0.0655 + 0.0015 * (q / 0.092)) * k;
    P(along(THREE, [0, ty(0.14), z], [0, ty(0.232), z], prof(legR, 0, 0.092, 3), { seg: 22 }), 'shorts', H);
    const stripe = new THREE.LatheGeometry(prof((q) => legR(q) + 0.0009, 0, 0.092, 3).map(([r, q]) => new THREE.Vector2(r, q)), 4, (s > 0 ? 0 : Math.PI) - 0.17, 0.34);
    stripe.translate(0, ty(0.14), z); P(stripe, 'shorts_trim', H);
    const hem = new THREE.TorusGeometry(0.0655 * k, 0.0048, 6, 22); hem.rotateX(Math.PI / 2); hem.translate(0, ty(0.141), z); P(hem, 'shorts_trim', H);
    // the leg's inner lip, from the hem in to the thigh: seen when the leg points at the camera (sitting, a kick)
    const lip = annulus(THREE, ty(0.1425), 0.0655 * k, 0.0655 * k, 0, 0.68, true, { n: 2, segA: 22 }); lip.translate(0, 0, z); P(lip, 'shorts', H);
  }

  const attach = HAIR_STYLES.map((st) => ({ name: 'hair_' + st, bone: 'body', object: hairStyle(THREE, kit, st, M) }));
  attach.push({ name: 'skirt', bone: 'pelvis', object: skirt(THREE, B, M) });
  return { parts, faceSurface: headSurf, attach, shirt: torso };
}

// The padel skirt (a client shows it for a kit that has one: looks.skirt): an A-line round the hips with 12 pleats,
// from just under the shirt's hem to 2 cm below the shorts' legs, wide enough at its hem for a stride (the shorts
// under it, as a skort). Its lining shows from below, and a band runs round its hem. It is rigid on the pelvis bone:
// it turns with the hips, and the legs swing under it.
function skirt(THREE, B, M) {
  const NA = 48, PLEATS = 12, NY = 5, TRIM = 0.86, y0 = ty(0.207), y1 = ty(0.126);
  const w0 = 0.1405 * B.w, d0 = 0.0895 * B.d, w1 = 0.165 * B.w, d1 = 0.13 * B.d;
  const fold = (j) => { const x = (j * PLEATS / NA) % 1; return 1 - 4 * Math.abs(x - 0.5); }; // -1 (in) .. 1 (out)
  const at = (t, j, k = 1) => {
    const e = t ** 1.15, w = w0 + (w1 - w0) * e, d = d0 + (d1 - d0) * e, f = (1 + 0.045 * t * fold(j)) * k, ph = (j / NA) * TAU;
    return [d * Math.cos(ph) * f, y0 + (y1 - y0) * t, w * Math.sin(ph) * f];
  };
  const band = (t0, t1, rows, k, inward) => {
    const P = [], I = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j < NA; j++) P.push(...at(t0 + ((t1 - t0) * i) / rows, j, k));
    for (let i = 0; i < rows; i++) for (let j = 0; j < NA; j++) {
      const a = i * NA + j, b = i * NA + ((j + 1) % NA), c = a + NA, d = b + NA;
      if (inward) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    return g;
  };
  // the hem's edge: from the outside down round to the lining
  const edge = () => {
    const P = [], I = [];
    for (let j = 0; j < NA; j++) P.push(...at(1, j, 1), ...at(1, j, 0.985));
    for (let j = 0; j < NA; j++) { const a = 2 * j, b = 2 * ((j + 1) % NA); I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    return g;
  };
  const g = new THREE.Group();
  g.add(new THREE.Mesh(paint(THREE, band(0, TRIM, NY - 1, 1, false), 'shorts'), M.palette));
  g.add(new THREE.Mesh(paint(THREE, band(TRIM, 1, 1, 1, false), 'shorts_trim'), M.palette));
  g.add(new THREE.Mesh(paint(THREE, band(0, 1, NY, 0.985, true), 'shorts'), M.palette));
  g.add(new THREE.Mesh(paint(THREE, edge(), 'shorts_trim'), M.palette));
  return g;
}

// The looks block a character carries into face.json: the palette's cells and colours, the shirt's measures for its
// picture (metres, ShirtArt's metrics), the hair styles and their nodes.
export function looksOf(B) {
  const T = torsoShape(B), per = (y) => { const e = 2 / 2.3; let L = 0, q = null; for (let j = 0; j <= 256; j++) { const ph = (j / 256) * TAU, c = Math.cos(ph), s = Math.sin(ph), p = [T.cx(y) + T.d(y) * Math.sign(c) * Math.abs(c) ** e, -T.w(y) * Math.sign(s) * Math.abs(s) ** e]; if (q) L += Math.hypot(p[0] - q[0], p[1] - q[1]); q = p; } return L; };
  const m = (v) => +(v * SCALE).toFixed(4), bigY = HEM + (NECKLINE - HEM) * 0.52, smallY = ty(0.445);
  return {
    palette: { material: 'athlete', cells: CELLS, columns: PALETTE.columns, cell_px: PALETTE.cell_px, size_px: PALETTE.size_px, colours: COLOURS,
      uv: 'each part samples one cell at its centre; cell k is at column k % columns, row floor(k / columns) from the top left' },
    shirt: { material: 'shirt', hem: m(HEM), top: m(NECKLINE), big_y: m(bigY), small_y: m(smallY), back: m(per(bigY) / TAU), front: m(per(smallY) / TAU), front_room: m(ty(0.53) - HEM),
      uv: 'u round the body by arc length from the front (0.25 toward the wearer\'s left, Godot +X), v from 1 at the hem to 0 at the top' },
    hair: { material: 'hair', styles: HAIR_STYLES, nodes: Object.fromEntries(HAIR_STYLES.map((s) => [s, 'hair_' + s])), colour: HAIR_COLOUR },
    groups: { hair: HAIR_STYLES.map((s) => 'hair_' + s) }, // a client shows one node of a group at a time (the budget counts the largest)
    skirt: 'skirt', // the padel skirt's node: hidden unless a kit has one (palette cells shorts and shorts_trim)
    proportions: { ...STYLE, what: 'legs: the hips\' height over the office rig\'s; head: the head\'s size; taper: the chest\'s width over the waist\'s' },
  };
}

// one build's character module (a module's default export: `export default athlete('mid', 'short')`)
export function athlete(build, previewHair = 'short') {
  const B = BUILDS[build];
  return {
    id: 'athlete-' + build,
    colour: B.colour,
    scale: SCALE,
    rig: rigOf(B),
    face: FACE,
    looks: looksOf(B),
    moves: ATHLETE_MOVES,
    racketHand: 'right', // the racket moves played mirrored, the racket in the right hand (rig/moves.mjs RACKET_MOVES)
    previewHide: [...HAIR_STYLES.filter((s) => s !== previewHair).map((s) => 'hair_' + s), 'skirt'],
    build(THREE, kit) { const b = buildAthlete(THREE, kit, B); return { parts: b.parts, faceSurface: b.faceSurface, attach: b.attach }; },
  };
}
