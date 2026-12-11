// SPDX-License-Identifier: Apache-2.0
// Shared pieces for the robot players (parts route): small, funny robots that wear the sport worlds' kit. They keep
// the athletes' material contract (athletes/body.mjs), so the client dresses them as it dresses the athletes:
//   - the shell is its own material `body` (painted plastic in the client), in the robot's own neutral colour;
//   - the kit is on the palette material `athlete` (the athletes' CELLS: shirt trims, shorts, socks, boots, hands,
//     wrists, ...), one cell per part, so club_kit, wear_kit, match kits and keeper gloves colour it; the robot's
//     own parts are cells of it too (its screen; steel: metal; rubber; accent: the lights, glowing), so a robot draws
//     few surfaces (its shell, the shirt, the palette and the face);
//   - the shirt is its own material `shirt` with ShirtArt's UVs (u round the body from the front, 0.25 toward the
//     wearer's left; v from 1 at the hem to 0 at the top), so the number and the match kits show;
//   - the face is the kit's live face atlas.
// The robot's own colours for the palette's skin, hands and wrists cells are in the bake's palette; `looks.robot`
// tells a client that those cells keep the bake's colours (a robot has no skin tone).
// Model units: 1.0 = the robot's height (scale = metres per unit), feet at y = 0, +x = front, +z = the viewer's left.
import { CELLS as ATHLETE_CELLS, PALETTE } from '../athletes/body.mjs';

const TAU = Math.PI * 2;
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- the palette: the athletes' cells (the robot's own colours for skin, hands and wrists), and the robot's own parts:
// its face screen, its steel (metal: metalness in the palette's roughness picture), the rubber round its screen, and
// its accent lights (the palette's glow picture lights that cell alone; a client colours it per person) ----
export const CELLS = [...ATHLETE_CELLS, 'screen', 'steel', 'rubber', 'accent'];
if (CELLS.length > PALETTE.columns * Math.floor(PALETTE.size_px / PALETTE.cell_px)) throw new Error('the palette has no room for the robot cells');
export function cellUV(name) {
  const k = CELLS.indexOf(name); if (k < 0) throw new Error('unknown palette cell ' + name);
  return [((k % PALETTE.columns) + 0.5) / PALETTE.columns, (Math.floor(k / PALETTE.columns) + 0.5) / PALETTE.columns];
}
export const KIT_COLOURS = { collar: '#f4f4f2', sleeve_p: '#2f6fd6', sleeve_n: '#2f6fd6', cuff_p: '#f4f4f2', cuff_n: '#f4f4f2',
  shorts: '#f4f4f2', shorts_trim: '#2f6fd6', socks: '#2f6fd6', sock_trim: '#f4f4f2', ankle: '#2f6fd6', boots: '#22262f',
  soles: '#e9e9e4', boot_trim: '#f0c14b', band: '#f4f4f2', studs: '#d9d9d4' };
export const ROUGHNESS = { skin: 0.4, collar: 0.8, sleeve_p: 0.8, sleeve_n: 0.8, cuff_p: 0.8, cuff_n: 0.8, shorts: 0.72,
  shorts_trim: 0.72, socks: 0.86, sock_trim: 0.86, ankle: 0.86, boots: 0.3, soles: 0.6, boot_trim: 0.38, hands: 0.45,
  band: 0.8, studs: 0.45, wrists: 0.5, screen: 0.35, steel: 0.3, rubber: 0.86, accent: 0.25 };
export const METALNESS = { steel: 1 };
export const SHIRT_COLOUR = '#2f6fd6';
export { PALETTE };

export function paletteTexture(THREE, doc, fill, name, srgb) {
  const cv = doc.createElement('canvas'), n = PALETTE.size_px, c = PALETTE.cell_px; cv.width = cv.height = n; const g = cv.getContext('2d');
  CELLS.forEach((cell, k) => { g.fillStyle = fill(cell); g.fillRect((k % PALETTE.columns) * c, Math.floor(k / PALETTE.columns) * c, c, c); });
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.name = name; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t;
}
// every vertex of a part samples its cell
export function paint(THREE, g, cell) {
  const [u, v] = cellUV(cell), n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { uv[i * 2] = u; uv[i * 2 + 1] = v; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

// The shirt's knit (athletes/body.mjs), a normal map in its UVs: fine dimples, the side seams, the hem's and the collar's
// stitching
export const KNIT = { w: 512, h: 256, cell: 4 };
export function knitNormal(THREE, doc) {
  const { w: W, h: H, cell: C } = KNIT, hf = new Float32Array(W * H), g = (x, s) => Math.exp(-(x * x) / (s * s));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ox = (Math.floor(y / C) % 2) * (C / 2), dx = ((x - ox + W) % C) - (C - 1) / 2, dy = (y % C) - (C - 1) / 2;
    let v = -0.5 * g(Math.hypot(dx, dy), 1.1);
    for (const u of [0.25, 0.75]) { let sx = x - u * W; sx -= W * Math.round(sx / W); v += -1.5 * g(sx, 0.9) + 0.8 * g(sx - 2.6, 1.3) - 0.5 * g(sx - 3.4, 0.7) * (y % 4 < 2 ? 1 : 0); }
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

// The kit's materials: the palette (`athlete`) with the robot's colours for skin, hands and wrists and its own parts
// (screen, steel, rubber, accent: `glow` is the accent's strength), and the shirt (`shirt`): a knit (cloth) or a smooth
// paint (a tin toy's painted-on kit: { knit: false, roughness }).
export function kitMaterials(THREE, kit, { skin = '#eef0f2', hands = '#f6f6f4', wrists = '#c9ced6', screen = '#f6fbfc', steel = '#c9ced6',
  rubber = '#30343c', accent = '#56e3ff', glow = 2.4, shirt = {}, rough: own = {} } = {}) {
  const { mat, doc } = kit, colours = { ...KIT_COLOURS, skin, hands, wrists, screen, steel, rubber, accent }, R = { ...ROUGHNESS, ...own };
  const palette = paletteTexture(THREE, doc, (c) => colours[c], 'palette', true);
  // roughness in G, metalness in B (glTF's metallic-roughness picture), and the glow: the accent cell alone
  const rough = paletteTexture(THREE, doc, (c) => `rgb(255,${Math.round(R[c] * 255)},${Math.round((METALNESS[c] || 0) * 255)})`, 'palette_rough', false);
  const lights = paletteTexture(THREE, doc, (c) => (c === 'accent' ? colours.accent : '#000000'), 'palette_glow', true);
  const shirtTex = (() => { const cv = doc.createElement('canvas'); cv.width = 64; cv.height = 32; const g = cv.getContext('2d'); g.fillStyle = SHIRT_COLOUR; g.fillRect(0, 0, 64, 32);
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.name = 'shirt'; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const knit = shirt.knit !== false;
  return {
    colours,
    palette: mat.satin('athlete', 0xffffff, { map: palette, roughnessMap: rough, metalnessMap: rough, roughness: 1, metalness: 1,
      emissive: 0xffffff, emissiveMap: lights, emissiveIntensity: glow }),
    shirt: mat.satin('shirt', 0xffffff, { map: shirtTex, roughness: shirt.roughness ?? 0.8, ...(knit ? { normalMap: knitNormal(THREE, doc), normalScale: new THREE.Vector2(0.7, 0.7) } : {}) }),
  };
}

// ---- geometry helpers (as athletes/body.mjs) ----
// weld by position, drop collapsed triangles, smooth normals
export function smoothed(THREE, g) {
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
export function blob(THREE, c, r, { w = 40, h = 28, post } = {}) {
  const g = new THREE.SphereGeometry(1, w, h), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), l = Math.hypot(x, y, z) || 1, d = [x / l, y / l, z / l], k = r(d);
    let p = [c[0] + d[0] * k, c[1] + d[1] * k, c[2] + d[2] * k]; if (post) p = post(p, d); P.setXYZ(i, p[0], p[1], p[2]);
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); return smoothed(THREE, g);
}
export const ellR = (rx, ry, rz) => ([x, y, z]) => 1 / Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2);
export function ellipsoid(THREE, c, [rx, ry, rz], o = {}) { return blob(THREE, c, ellR(rx, ry, rz), o); }
// a superellipsoid's radius toward a direction: half-axes [a, b, c], exponent n (2 = an ellipsoid, higher = boxier)
export const superR = ([a, b, c], n) => ([x, y, z]) => 1 / ((Math.abs(x / a) ** n + Math.abs(y / b) ** n + Math.abs(z / c) ** n) ** (1 / n));
// a body of revolution along a straight axis a -> b: prof [[r, q]] with q the distance from a (increasing)
export function along(THREE, a, b, prof, { seg = 28 } = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const g = new THREE.LatheGeometry(prof.map(([r, q]) => new THREE.Vector2(Math.max(0, r), q)), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  g.translate(A.x, A.y, A.z); return g;
}
// sample a radius function into a lathe profile from q0 to q1 (n steps), optionally closing either end
export function prof(r, q0, q1, n, { close0 = false, close1 = false } = {}) {
  const out = []; if (close0) out.push([0, q0]);
  for (let i = 0; i <= n; i++) { const q = q0 + ((q1 - q0) * i) / n; out.push([r(q), q]); }
  if (close1) out.push([0, q1]); return out;
}
// rings of superellipse sections: w(y) half-width (z), d(y) half-depth (x), cx(y) the centre (x). u by arc length from
// the front (0.25 toward -z), v = 1 at y0 up to 0 at uvTop (y1, or the highest top) (glTF UV). Normals from the surface
// itself. topAt(ph): a top that changes round the body (ph from the front, toward -z), for a neckline lower in front.
export function loft(THREE, { y0, y1, w, d, cx = () => 0, n = 2.3, segY = 26, segA = 56, uvTop, topAt }) {
  const e = 2 / n, yTop = topAt || (() => y1);
  let hi = -Infinity; for (let j = 0; j <= segA; j++) hi = Math.max(hi, yTop((j / segA) * TAU));
  const top = uvTop ?? hi;
  const at = (y, ph) => { const c = Math.cos(ph), s = Math.sin(ph); return [cx(y) + d(y) * Math.sign(c) * Math.abs(c) ** e, y, -w(y) * Math.sign(s) * Math.abs(s) ** e]; };
  const P = [], N = [], UV = [], I = [], h = 1e-4;
  for (let i = 0; i <= segY; i++) {
    const t = i / segY, ys = [], pts = [], L = [0];
    for (let j = 0; j <= segA; j++) { const ph = (j / segA) * TAU; ys.push(y0 + (yTop(ph) - y0) * t); pts.push(at(topAt ? y0 : ys[j], ph)); }
    for (let j = 1; j <= segA; j++) L.push(L[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][2] - pts[j - 1][2]));
    for (let j = 0; j <= segA; j++) {
      const ph = (j / segA) * TAU, y = ys[j], p = at(y, ph), a1 = at(y, ph + h), a0 = at(y, ph - h), b1 = at(y + h, ph), b0 = at(y - h, ph);
      const ta = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], tb = [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]];
      const nx = ta[1] * tb[2] - ta[2] * tb[1], ny = ta[2] * tb[0] - ta[0] * tb[2], nz = ta[0] * tb[1] - ta[1] * tb[0], l = Math.hypot(nx, ny, nz) || 1;
      P.push(...p); N.push(nx / l, ny / l, nz / l); UV.push(L[j] / L[segA], 1 - (y - y0) / (top - y0));
    }
  }
  for (let i = 0; i < segY; i++) for (let j = 0; j < segA; j++) { const a = i * (segA + 1) + j, b = a + 1, c = a + segA + 1, dd = c + 1; I.push(a, b, c, b, dd, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  const perimeter = (y) => { let L = 0, q = at(y, 0); for (let j = 1; j <= 256; j++) { const p = at(y, (j / 256) * TAU); L += Math.hypot(p[0] - q[0], p[2] - q[2]); q = p; } return L; };
  return { geometry: g, perimeter, at };
}
// a ring that closes a loft's open end: from the section at y in to `k` of it, facing `down` or up
export function annulus(THREE, y, w, d, cx, k, down, { n = 2.3, segA = 56, uv } = {}) {
  const e = 2 / n, P = [], I = [], at = (s, ph) => { const c = Math.cos(ph), q = Math.sin(ph); return [cx + s * d * Math.sign(c) * Math.abs(c) ** e, y, -s * w * Math.sign(q) * Math.abs(q) ** e]; };
  for (let j = 0; j <= segA; j++) { const ph = (j / segA) * TAU; P.push(...at(1, ph), ...at(k, ph)); }
  for (let j = 0; j < segA; j++) { const a = j * 2, b = a + 1, c = a + 2, dd = a + 3; if (down) I.push(a, b, c, b, dd, c); else I.push(a, c, b, b, c, dd); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  if (uv) { const U = new Float32Array((P.length / 3) * 2); for (let i = 0; i < P.length / 3; i++) { U[i * 2] = uv(i % 2 === 0 ? 0 : 1, Math.floor(i / 2) / segA)[0]; U[i * 2 + 1] = uv(0, 0)[1]; } g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); }
  return g;
}
// a round tube (radius r; ry tall) along the superellipse section at y (half-depth D, half-width W, centre cx)
export function sectionRing(THREE, y, D, W, cx, r, { n = 2.3, segA = 56, segT = 10, ry = r } = {}) {
  const e = 2 / n, at = (ph) => { const c = Math.cos(ph), q = Math.sin(ph); return [cx + D * Math.sign(c) * Math.abs(c) ** e, -W * Math.sign(q) * Math.abs(q) ** e]; };
  const P = [], I = [];
  for (let j = 0; j <= segA; j++) {
    const ph = (j / segA) * TAU, p = at(ph), p1 = at(ph + 1e-4), p0 = at(ph - 1e-4), tx = p1[0] - p0[0], tz = p1[1] - p0[1], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
    for (let k = 0; k <= segT; k++) { const a = (k / segT) * TAU; P.push(p[0] + r * Math.cos(a) * nx, y + ry * Math.sin(a), p[1] + r * Math.cos(a) * nz); }
  }
  for (let j = 0; j < segA; j++) for (let k = 0; k < segT; k++) { const a = j * (segT + 1) + k, b = a + 1, c = a + segT + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return outward(THREE, smoothed(THREE, g), [cx, y, 0]);
}
// a tube swept along points, radius r(t) for t 0..1
export function sweep(THREE, points, r, { segs = 24, radial = 12 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), F = curve.computeFrenetFrames(segs, false), P = [], I = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = curve.getPointAt(t), rr = r(t);
    for (let j = 0; j <= radial; j++) { const a = (j / radial) * TAU, n = F.normals[i].clone().multiplyScalar(Math.cos(a)).add(F.binormals[i].clone().multiplyScalar(Math.sin(a))); P.push(c.x + n.x * rr, c.y + n.y * rr, c.z + n.z * rr); }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + 1, c = a + radial + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  return outward(THREE, smoothed(THREE, g), points[0]);
}
// make the winding face away from `inside`, so back-face culling keeps the outside
export function outward(THREE, g, inside) {
  const P = g.attributes.position, I = g.index.array; let s = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(P, I[i]), b = new THREE.Vector3().fromBufferAttribute(P, I[i + 1]), c = new THREE.Vector3().fromBufferAttribute(P, I[i + 2]);
    const n = b.clone().sub(a).cross(c.clone().sub(a)), m = a.add(b).add(c).multiplyScalar(1 / 3).sub(new THREE.Vector3(...inside)); s += n.dot(m);
  }
  if (s < 0) { const J = Array.from(I); for (let i = 0; i < J.length; i += 3) [J[i + 1], J[i + 2]] = [J[i + 2], J[i + 1]]; g.setIndex(J); g.computeVertexNormals(); }
  return g;
}
export function merge(THREE, list) {
  let nv = 0, ni = 0; const gs = list.map((g) => (g.index ? g : smoothed(THREE, g)));
  for (const g of gs) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), I = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of gs) { if (!g.attributes.normal) g.computeVertexNormals(); P.set(g.attributes.position.array, ov * 3); N.set(g.attributes.normal.array, ov * 3); const J = g.index.array; for (let i = 0; i < J.length; i++) I[oi + i] = J[i] + ov; ov += g.attributes.position.count; oi += J.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}
// the front surface x of a closed shape at (y, z), by bisection along +x from x0 (inside) to x1 (outside); `miss` when
// the line misses the shape
export function frontSurf(inside, x0, x1, miss) {
  return (y, z) => { let lo = x0, hi = x1; if (!inside(lo, y, z)) return miss; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (inside(m, y, z)) lo = m; else hi = m; } return lo; };
}

// ---- the kit ----
// The shirt: a loft with ShirtArt's UVs, its lower part with the pelvis and its upper part with the body bone (blended
// over `waist`), the hem's inner lip, and a ribbed collar (the collar cell). T: { y0 (hem), y1 (neckline), w, d, cx, n }.
export function shirt(THREE, kit, M, parts, T, { waist, collar = true, collarR = 0.0075, collarRy = 0.012, segY = 18, segA = 48, hemBone = 'pelvis' } = {}) {
  const torso = loft(THREE, { y0: T.y0, y1: T.y1, w: T.w, d: T.d, cx: T.cx || (() => 0), n: T.n || 2.3, segY, segA, topAt: T.topAt });
  const [wa, wb] = waist; const weights = (x, y) => { const k = sm(wa, wb, y); return [['pelvis', 1 - k], ['body', k]]; };
  parts.push({ geometry: torso.geometry, material: M.shirt, weights });
  const cx = T.cx || (() => 0);
  parts.push(kit.rigid(annulus(THREE, T.y0, T.w(T.y0), T.d(T.y0), cx(T.y0), 0.86, true, { n: T.n || 2.3, segA, uv: () => [0, 1] }), M.shirt, hemBone));
  if (collar && T.topAt) { // a ribbed collar along the neckline: a tube just over the shirt's top edge
    const pts = [], N = 96;
    for (let j = 0; j < N; j++) { const ph = (j / N) * TAU, y = T.topAt(ph), p = torso.at(y, ph), c = cx(y), l = Math.hypot(p[0] - c, p[2]) || 1, k = 0.002; pts.push([p[0] + ((p[0] - c) / l) * k, y + 0.002, p[2] + (p[2] / l) * k]); }
    parts.push(kit.rigid(paint(THREE, kit.tube(THREE, pts, collarR, { segs: 128, radial: 8, closed: true }), 'collar'), M.palette, 'body'));
  } else if (collar) parts.push(kit.rigid(paint(THREE, sectionRing(THREE, T.y1 + 0.004, T.d(T.y1) + 0.001, T.w(T.y1) + 0.001, cx(T.y1), collarR, { n: T.n || 2.3, segA: 40, segT: 8, ry: collarRy }), 'collar'), M.palette, 'body'));
  return torso;
}

// A short sleeve (sleeve cell) from z0 to z1 out along the arm with a ribbed cuff (cuff cell) and a shoulder cap; on
// each side. r: the sleeve's radius.
export function sleeves(THREE, kit, M, parts, { z0, z1, r, cap = r * 1.04, y, x = 0 }) {
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'armS' : 'cardS', side = s < 0 ? 'p' : 'n';
    parts.push(kit.rigid(paint(THREE, along(THREE, [x, y, s * z0], [x, y, s * z1], prof((q) => r * (1 + 0.05 * Math.sin((q / (z1 - z0)) * Math.PI)), 0, z1 - z0, 4), { seg: 20 }), 'sleeve_' + side), M.palette, S));
    const c0 = z1 - 0.012, c1 = z1 + 0.0015, k = r / 0.055;
    parts.push(kit.rigid(paint(THREE, along(THREE, [x, y, s * c0], [x, y, s * c1], [[0.0556 * k, 0], [0.0584 * k, 0.0035], [0.0584 * k, 0.009], [0.0558 * k, 0.0133], [0.0455 * k, 0.0135]], { seg: 20 }), 'cuff_' + side), M.palette, S));
    parts.push(kit.rigid(paint(THREE, kit.sphere(THREE, [x, y, s * kit.rig.sh], cap, { w: 18, h: 12 }), 'sleeve_' + side), M.palette, S));
  }
}

// Robot arms: a hose from q0 (abs z) to the wrist (`hose` material), bending at the elbow; a wrist ring (wrists cell:
// a wristband or a glove's cuff colours it); a round mitten with a thumb (hands cell: a keeper's gloves colour it).
// o: { q0, r0, r1 (the hose's radius at the shoulder and the wrist), wristR, wristW, hand: [rx, ry, rz], thumb }; `hose`:
// the hose's palette cell (steel)
export function arms(THREE, kit, M, parts, hose, o) {
  const R = kit.rig, y = R.armY, x = R.armX;
  for (const s of [-1, 1]) {
    const [S, E] = s < 0 ? ['armS', 'armE'] : ['cardS', 'cardE'];
    const wrist = R.hand - o.wristBack, L = wrist - o.q0, AW = kit.armWeights(S, E, R.el, o.blend ?? 0.035);
    parts.push({ geometry: paint(THREE, along(THREE, [x, y, s * o.q0], [x, y, s * wrist], prof((q) => o.r0 + (o.r1 - o.r0) * (q / L), 0, L, 12, { close0: true }), { seg: 16 }), hose), material: M.palette, weights: AW });
    // the wrist ring: a short round band
    const w0 = wrist - o.wristW * 0.5, w1 = wrist + o.wristW * 0.5, wr = o.wristR;
    parts.push(kit.rigid(paint(THREE, along(THREE, [x, y, s * w0], [x, y, s * w1], prof((q) => wr * (0.9 + 0.1 * Math.sin((q / (w1 - w0)) * Math.PI)), 0, w1 - w0, 4, { close0: true, close1: true }), { seg: 18 }), 'wrists'), M.palette, E));
    // the mitten: a rounded ball a little flat across the palm, and a thumb out to the front
    const [hx, hy, hz] = o.hand, hc = [x + 0.004, y - 0.002, s * (R.hand + o.handOut)];
    parts.push(kit.rigid(paint(THREE, blob(THREE, hc, superR([hx, hy, hz], 2.3), { w: 24, h: 16 }), 'hands'), M.palette, E));
    const tr = o.thumb, tc = [hc[0] + hx * 0.78, hc[1] + hy * 0.25, hc[2] - s * hz * 0.35];
    parts.push(kit.rigid(paint(THREE, ellipsoid(THREE, tc, [tr * 1.05, tr, tr * 1.25], { w: 14, h: 10 }), 'hands'), M.palette, E));
  }
}

// Shorts: the seat (rigid on the pelvis, a loft) and a wide leg on each thigh with a hem band and a stripe down its
// outer side, and the leg's inner lip. o: { y0, y1 (the seat), SW, SD (the seat's half-width and half-depth by
// height), legY0, legY1, legR (radius by q from legY0), legZ (abs z of the legs' axis) }
export function shorts(THREE, kit, M, parts, o) {
  parts.push(kit.rigid(paint(THREE, loft(THREE, { y0: o.y0, y1: o.y1, w: o.SW, d: o.SD, n: o.n ?? 2.3, segY: o.segY ?? 8, segA: 36 }).geometry, 'shorts'), M.palette, o.seatBone ?? 'pelvis'));
  const LL = o.legY1 - o.legY0;
  for (const s of [-1, 1]) {
    const H = s > 0 ? 'hipL' : 'hipR', z = s * o.legZ;
    parts.push(kit.rigid(paint(THREE, along(THREE, [0, o.legY0, z], [0, o.legY1, z], prof(o.legR, 0, LL, 3), { seg: 22 }), 'shorts'), M.palette, H));
    const stripe = new THREE.LatheGeometry(prof((q) => o.legR(q) + 0.0009, 0, LL, 3).map(([r, q]) => new THREE.Vector2(r, q)), 4, (s > 0 ? 0 : Math.PI) - 0.17, 0.34);
    stripe.translate(0, o.legY0, z); parts.push(kit.rigid(paint(THREE, stripe, 'shorts_trim'), M.palette, H));
    const r0 = o.legR(0), hem = new THREE.TorusGeometry(r0, o.hemR ?? 0.0048, 6, 22); hem.rotateX(Math.PI / 2); hem.translate(0, o.legY0 + 0.001, z); parts.push(kit.rigid(paint(THREE, hem, 'shorts_trim'), M.palette, H));
    const lip = annulus(THREE, o.legY0 + 0.0025, r0, r0, 0, 0.68, true, { n: 2, segA: 22 }); lip.translate(0, 0, z); parts.push(kit.rigid(paint(THREE, lip, 'shorts'), M.palette, H));
  }
}

// Legs: a short robot shin hose (`hose`: its palette cell) from under the shorts to the sock, a sock with a turned-down band (socks,
// sock_trim) and an ankle (ankle cell), and a boot: an upper, a collar with a trim, a sole with studs and a stripe on
// each side. o: { top (the hose's top), sockTop, bandH, ankleY, legR(y) the sock's radius by height, hoseR, boot:
// { len, w, h, x } }
export function legs(THREE, kit, M, parts, hose, o) {
  const R = kit.rig;
  for (const s of [-1, 1]) {
    const [H, K] = s > 0 ? ['hipL', 'kneeL'] : ['hipR', 'kneeR'], z = s * R.hipZ, LW = kit.legWeights(H, K, R.kneeY, o.blend ?? 0.03);
    const seg = (y0, y1, cell, n, opt = {}) => parts.push({ geometry: paint(THREE, along(THREE, [0, y0, z], [0, y1, z], prof((q) => o.legR(y0 + q) + (opt.bulge ? opt.bulge * Math.sin((q / (y1 - y0)) * Math.PI) : 0), 0, y1 - y0, n, opt), { seg: 18 }), cell), material: M.palette, weights: LW });
    // the hose: from inside the shorts down into the sock
    parts.push({ geometry: paint(THREE, along(THREE, [0, o.top, z], [0, o.sockTop - 0.01, z], prof(() => o.hoseR, 0, o.top - o.sockTop + 0.01, 6, { close0: true }), { seg: 16 }), hose), material: M.palette, weights: LW });
    seg(o.ankleY0, o.ankleY1, 'ankle', 2, { close0: true }); seg(o.ankleY1, o.sockTop - o.bandH, 'socks', 4); seg(o.sockTop - o.bandH, o.sockTop, 'sock_trim', 2, { bulge: 0.0025, close1: true });
    boot(THREE, kit, M, parts, z, K, o.boot);
  }
}

// A boot (athletes/body.mjs's, sized): an upper with a flat bottom, a collar round the ankle with a trim, a sole with
// studs, a stripe on each side. b: { len (half-length), w (half-width), h (the upper's half-height), x (its centre's x),
// collarR, collarTop }
export function boot(THREE, kit, M, parts, z, K, b) {
  const P = (g, cell) => parts.push(kit.rigid(paint(THREE, g, cell), M.palette, K));
  const uc = [b.x, b.h * 0.88, z], UA = [b.len, b.h, b.w], soleH = b.h * 0.25;
  P(ellipsoid(THREE, uc, UA, { w: 24, h: 14, post: (p) => [p[0], Math.max(p[1], soleH * 1.5), p[2]] }), 'boots');
  for (const side of [-1, 1]) { // a stripe from the toes' side back and up toward the heel
    const Pp = [], I = [], N = 16;
    for (let i = 0; i <= N; i++) {
      const t = i / N, x = uc[0] + UA[0] * (0.58 - 0.95 * t), yc = uc[1] - UA[1] * 0.2 + UA[1] * 0.45 * t;
      for (const e of [-0.1, 0.1]) { const y = yc + e * UA[1], q = 1 - ((x - uc[0]) / UA[0]) ** 2 - ((y - uc[1]) / UA[1]) ** 2; Pp.push(x, y, uc[2] + side * (UA[2] * Math.sqrt(Math.max(0, q)) + 0.0009)); }
    }
    for (let i = 0; i < N; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); g.setIndex(I);
    P(outward(THREE, smoothed(THREE, g), uc), 'boot_trim');
  }
  const cr = b.collarR, ct = b.collarTop;
  P(along(THREE, [0, uc[1] * 0.9, z], [0, ct, z], prof((q) => cr * (1 + 0.06 * Math.sin((q / (ct - uc[1] * 0.9)) * Math.PI)), 0, ct - uc[1] * 0.9, 3), { seg: 18 }), 'boots');
  const trim = new THREE.TorusGeometry(cr * 1.03, b.trimR ?? 0.0045, 6, 18); trim.rotateX(Math.PI / 2); trim.translate(0, ct, z); P(trim, 'boot_trim');
  P(ellipsoid(THREE, [b.x, soleH, z], [b.len * 1.05, soleH, b.w * 1.07], { w: 24, h: 8 }), 'soles');
  const studs = [[0.75, 0.45], [0.75, -0.45], [0.33, 0.6], [0.33, -0.6], [-0.68, 0.42], [-0.68, -0.42]].map(([dx, dz]) => {
    const g = new THREE.CylinderGeometry(b.w * 0.11, b.w * 0.15, soleH, 8); g.translate(b.x + dx * b.len, -soleH * 0.2, z + dz * b.w); return g; });
  P(merge(THREE, studs), 'studs');
}

// The perimeter of a loft's superellipse section at y (as loft's own), for the looks block before the build
export function perimeterOf({ w, d, cx = () => 0, n = 2.3 }) {
  const e = 2 / n;
  return { perimeter: (y) => { let L = 0, q = null; for (let j = 0; j <= 256; j++) { const ph = (j / 256) * TAU, c = Math.cos(ph), s = Math.sin(ph), p = [cx(y) + d(y) * Math.sign(c) * Math.abs(c) ** e, -w(y) * Math.sign(s) * Math.abs(s) ** e]; if (q) L += Math.hypot(p[0] - q[0], p[1] - q[1]); q = p; } return L; } };
}

// The padel skirt (a client shows it for a kit that has one: looks.skirt), as the athletes' (athletes/body.mjs): an
// A-line with 12 pleats from its waist at y0 (half its width w0 and its depth d0) to its hem at y1 (w1, d1), over the
// shorts (a skort). Its lining shows from below, and a band (shorts_trim) runs round its hem. A group for an
// attachment on the pelvis: it turns with the hips, and the legs swing under it.
export function skirt(THREE, M, o) {
  const NA = 48, PLEATS = 12, NY = 5, TRIM = 0.86;
  const fold = (j) => { const x = (j * PLEATS / NA) % 1; return 1 - 4 * Math.abs(x - 0.5); }; // -1 (in) .. 1 (out)
  const at = (t, j, k = 1) => {
    const e = t ** 1.15, w = o.w0 + (o.w1 - o.w0) * e, d = o.d0 + (o.d1 - o.d0) * e, f = (1 + 0.045 * t * fold(j)) * k, ph = (j / NA) * TAU;
    return [d * Math.cos(ph) * f, o.y0 + (o.y1 - o.y0) * t, w * Math.sin(ph) * f];
  };
  const mesh = (P, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const band = (t0, t1, rows, k, inward) => {
    const P = [], I = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j < NA; j++) P.push(...at(t0 + ((t1 - t0) * i) / rows, j, k));
    for (let i = 0; i < rows; i++) for (let j = 0; j < NA; j++) {
      const a = i * NA + j, b = i * NA + ((j + 1) % NA), c = a + NA, d = b + NA;
      if (inward) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
    }
    return mesh(P, I);
  };
  const edge = () => { // the hem's edge: from the outside down round to the lining
    const P = [], I = [];
    for (let j = 0; j < NA; j++) P.push(...at(1, j, 1), ...at(1, j, 0.985));
    for (let j = 0; j < NA; j++) { const a = 2 * j, b = 2 * ((j + 1) % NA); I.push(a, b, a + 1, b, b + 1, a + 1); }
    return mesh(P, I);
  };
  const g = new THREE.Group();
  g.add(new THREE.Mesh(paint(THREE, band(0, TRIM, NY - 1, 1, false), 'shorts'), M.palette));
  g.add(new THREE.Mesh(paint(THREE, band(TRIM, 1, 1, 1, false), 'shorts_trim'), M.palette));
  g.add(new THREE.Mesh(paint(THREE, band(0, 1, NY, 0.985, true), 'shorts'), M.palette));
  g.add(new THREE.Mesh(paint(THREE, edge(), 'shorts_trim'), M.palette));
  return g;
}

// The looks block for face.json: the palette, the shirt's measures for its picture (metres, ShirtArt's metrics),
// robot: true (the skin, hands and wrists cells keep the bake's colours: a robot has no skin tone), and `extra` (a
// robot's own keys: accent, antenna, skirt).
// o: { scale, torso (the shirt loft), hem, top, bigY, smallY, frontRoom (model units), colours, extra }
export function looksOf(o) {
  const m = (v) => +(v * o.scale).toFixed(4);
  return {
    robot: true,
    palette: { material: 'athlete', cells: CELLS, columns: PALETTE.columns, cell_px: PALETTE.cell_px, size_px: PALETTE.size_px, colours: o.colours,
      uv: 'each part samples one cell at its centre; cell k is at column k % columns, row floor(k / columns) from the top left' },
    shirt: { material: 'shirt', hem: m(o.hem), top: m(o.top), big_y: m(o.bigY), small_y: m(o.smallY), back: m(o.torso.perimeter(o.bigY) / TAU), front: m(o.torso.perimeter(o.smallY) / TAU), front_room: m(o.frontRoom),
      uv: 'u round the body by arc length from the front (0.25 toward the wearer\'s left, Godot +X), v from 1 at the hem to 0 at the top' },
    shell: { material: 'body', note: 'the robot\'s own shell: painted plastic, its colour kept (not a kit cell)' },
    ...(o.extra || {}),
  };
}
