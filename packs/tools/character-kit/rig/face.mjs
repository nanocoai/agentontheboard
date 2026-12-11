// SPDX-License-Identifier: Apache-2.0
// The live face: eyes, brows and mouth drawn into a canvas from a few numbers per expression, shown on a decal mesh.
// The face blends between expressions, blinks and talks; the bake samples it into an atlas (bake/atlas.mjs).
// F (the character's face settings, model units; z = left/right of the nose line, y = up):
//   area [y0, y1, halfWidth] the decal rectangle; eyeZ, eyeY, eyeW, eyeH; mouthY, mouthW
//   ink, lip, tongue (colours), browInk (the brows' colour, default ink); eyes: 'oval' (default) | 'pill' | 'round' |
//   'block'; lid (round eyes: lid colour)
//   pupil, look, lookY (round eyes); brows (false = none); cock (raise one brow); moustache {y, w}; over {face: {...}}
//   extra: [names] more expressions from EXTRA_FACES (thinking, proud: a character opts in; the atlas adds their tiles)
//   blush (a CSS colour: soft round cheeks under the eyes, the same in every expression); star (the colour of star eyes)
//   cheek { z, y, rx, ry } (the blush's place and size, shares of eyeW and eyeH; default under the eyes, out to the side),
//   freckles (a CSS colour: three dots on each cheek)
//   'gem' eyes (opt-in): a big oval in a soft gradient, dark at the top and lighter at the bottom (iris: [top, bottom];
//   rim: its edge, default top), a big highlight and a small sparkle; closed, a soft arc; lashes: small lashes at the
//   outer top; the blush goes under the eyes. browW: the brows' width (a share of eyeW, default 0.24); browLen (default
//   1.25); browA: { expression: 0..1, default: 1 } how much of the brows each expression shows (0 = none)
// surf(y, z) gives the face surface's x (the front); the decal is laid 1.5 mm proud of it.

// ---- faces: a few numbers per expression; the face blends between them and is redrawn only when it changes ----
// eye: 1 open oval, 0 closed; arc: 0 oval -> 1 happy "^" arc (-1 = content "u"); lid: top lid cut (+ angry slant, - sad);
// brow: tilt (+ angry, - worried), browY lift; smile: -1 frown ... 1 grin; open: mouth 0 shut ... 1 wide; o: round "O" mouth;
// wide: mouth width; spark: star highlights in the eyes; wink: right eye shut
export const FACES = {
  focus:     { eye: 1, arc: 0, lid: 0.35, brow: 0.5, browY: 0, smile: 0.35, open: 0.45, o: 0, wide: 1, spark: 0, wink: 0 },
  neutral:   { eye: 1, arc: 0, lid: 0.1, brow: 0.15, browY: 0.004, smile: 0.45, open: 0.2, o: 0, wide: 0.9, spark: 0, wink: 0 },
  happy:     { eye: 1, arc: 1, lid: 0, brow: -0.15, browY: 0.012, smile: 1, open: 0.85, o: 0, wide: 1.25, spark: 0, wink: 0 },
  excited:   { eye: 1.12, arc: 0, lid: 0, brow: -0.3, browY: 0.018, smile: 1, open: 1, o: 0, wide: 1.3, spark: 1, wink: 0 },
  wink:      { eye: 1, arc: 0, lid: 0, brow: -0.1, browY: 0.008, smile: 0.9, open: 0.55, o: 0, wide: 1.1, spark: 0, wink: 1 },
  surprised: { eye: 1.18, arc: 0, lid: 0, brow: -0.25, browY: 0.024, smile: 0, open: 0.6, o: 1, wide: 0.6, spark: 0, wink: 0 },
  grumpy:    { eye: 0.85, arc: 0, lid: 0.85, brow: 0.95, browY: -0.006, smile: -0.9, open: 0, o: 0, wide: 0.85, spark: 0, wink: 0 },
  content:   { eye: 1, arc: -1, lid: 0, brow: -0.2, browY: 0.006, smile: 0.6, open: 0, o: 0.35, wide: 0.6, spark: 0, wink: 0 },
  tired:     { eye: 0.8, arc: 0, lid: -0.55, brow: -0.55, browY: 0.002, smile: -0.2, open: 0.05, o: 0, wide: 0.7, spark: 0, wink: 0 },
  talk:      { eye: 1, arc: 0, lid: 0.15, brow: 0.1, browY: 0.006, smile: 0.5, open: 0.5, o: 0, wide: 1, spark: 0, wink: 0 },
};
// More expressions a character can opt into (face.extra: their names), with the numbers they add (0 for the rest):
// star: star-shaped eyes (proud, a star earned); gx, gy: where the eyes look (a share of the eye's width and height,
// gx + toward the viewer's right, gy + down); mx: the mouth moved to the side (a share of its width, + toward the
// viewer's right); tilt: the mouth turned (radians); cockE: one brow raised (model units, the viewer's right brow).
export const FACE_EXTRA_KEYS = { star: 0, gx: 0, gy: 0, mx: 0, tilt: 0, cockE: 0 };
export const EXTRA_FACES = {
  thinking:  { eye: 0.92, arc: 0, lid: 0.05, brow: -0.1, browY: 0.006, smile: 0.15, open: 0, o: 0, wide: 0.5, spark: 0, wink: 0, gx: 0.2, gy: -0.16, mx: 0.28, tilt: 0.16, cockE: 0.016 },
  proud:     { eye: 1, arc: 0, lid: 0, brow: -0.25, browY: 0.016, smile: 1, open: 0.35, o: 0, wide: 1.1, spark: 0, wink: 0, star: 1 },
};
// a character's expressions: the vocabulary, then the extras it lists (face.extra), each with every number
export function facesOf(F) {
  const names = [...Object.keys(FACES), ...((F && F.extra) || []).filter((n) => EXTRA_FACES[n] && !FACES[n])];
  const extra = names.some((n) => EXTRA_FACES[n]);
  return Object.fromEntries(names.map((n) => [n, extra ? { ...FACE_EXTRA_KEYS, ...(FACES[n] || EXTRA_FACES[n]) } : FACES[n]]));
}
export function makeFace(THREE, surf, F, opts = {}) {
  const R = opts.res || 512, [ay0, ay1, az] = F.area, S = R / Math.max(ay1 - ay0, 2 * az);
  const cv = (opts.document || document).createElement('canvas'); cv.width = cv.height = R; const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // the decal: a fine grid laid on the fitted face surface, 1.5 mm proud of it
  const NY = 28, NZ = 28, P = [], UV = [], I = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NZ; i++) {
    const y = ay0 + (ay1 - ay0) * j / NY, z = az - 2 * az * i / NZ, d = 1e-3;
    const x = surf(y, z) + (opts.above ? opts.above(y, z) : 0), dy = (surf(y + d, z) - surf(y - d, z)) / (2 * d), dz = (surf(y, z + d) - surf(y, z - d)) / (2 * d), l = Math.hypot(1, dy, dz);
    P.push(x + 0.0015 / l, y - 0.0015 * dy / l, z - 0.0015 * dz / l); UV.push(i / NZ, j / NY);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NZ; i++) { const a = j * (NZ + 1) + i, b = a + 1, c = a + NZ + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(I); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2; mesh.name = 'face';
  const px = (z, y) => [(az - z) * S, (ay1 - y) * S]; // model → canvas (viewer's left = +z)
  const FX = Object.fromEntries(Object.entries(facesOf(F)).map(([n, f]) => [n, { ...f, ...((F.over || {})[n] || {}), // a profile can retune any expression
    ...(F.browA ? { browA: F.browA[n] ?? F.browA.default ?? 1 } : {}) }])); // browA (opt-in): how much brow each one shows
  const KEYS = Object.keys(FX.focus);
  const cur = { ...FX.focus }, want = { ...FX.focus }, last = {};
  let name = 'focus', blinkT = 1.5 + Math.random() * 2, blink = 0, talkT = 0, talking = false, hold = 0;
  function eye(sd, p, shut) {
    let [cx, cy] = px(sd * F.eyeZ, F.eyeY + p.browY * 0.3); const w = F.eyeW * S * (0.9 + 0.1 * p.eye), h = F.eyeH * S * p.eye * (1 - shut);
    if (p.gx || p.gy) { cx += p.gx * w; cy += p.gy * F.eyeH * S; } // where the eyes look (extra faces only)
    if (p.star > 0.5 && shut < 0.85) { starEye(cx, cy, w, F.eyeH * S * p.eye, shut); return; }
    if (F.eyes === 'gem') { gemEye(sd, cx, cy, w, h, p, shut); return; }
    const slant = sd; // which way the angry lid slopes (inner corner lower)
    g.fillStyle = F.ink; g.strokeStyle = F.ink; g.lineCap = 'round'; g.lineJoin = 'round';
    const arc = shut > 0.85 ? 1 : p.arc;
    if (Math.abs(arc) > 0.5) { // closed-eye arcs: "^" happy or "u" content (and a shut wink / blink)
      const k = shut > 0.85 && Math.abs(p.arc) <= 0.5 ? 0.25 : Math.sign(arc), rd = F.eyes === 'round', sp = w * (rd ? 0.44 : 0.75), up = F.eyeH * S * (rd ? 0.3 : 0.38); // big round eyes close to a thin arc no wider than the eye
      g.lineWidth = w * (rd ? 0.13 : 0.42); g.beginPath();
      g.moveTo(cx - sp, cy + k * h * 0.12 + (k > 0 ? h * 0.05 : 0)); g.quadraticCurveTo(cx, cy - k * up, cx + sp, cy + k * h * 0.12 + (k > 0 ? h * 0.05 : 0)); g.stroke(); return;
    }
    if (F.eyes === 'block') { // 'block': a flat heavy lid bar over an upright block, the lid sinking with p.lid (the skeptical look)
      const H = F.eyeH * S * p.eye, top = cy - H / 2 + H * 0.38 * Math.max(0, p.lid), bot = cy + H / 2, bw = w * 0.62, lw = w * 1.15, lt = H * 0.2;
      const by = top + (bot - top) * Math.min(1, shut * 1.15); g.beginPath(); g.roundRect(cx - bw / 2, by, bw, Math.max(1, bot - by), bw * 0.18); g.fill();
      g.beginPath(); g.roundRect(cx - lw / 2, by - lt * 0.6, lw, lt, lt * 0.45); g.fill(); return;
    }
    if (F.eyes === 'round') { // 'round': a white eyeball with a dark pupil; the lid is a skin-coloured cap (F.lid) with a dark edge
      const rw = w / 2, rh = Math.max(1, h / 2), e = new Path2D(), pr = w * (F.pupil || 0.27); e.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
      g.fillStyle = '#fbfbf7'; g.fill(e); g.save(); g.clip(e);
      const pxo = cx - (F.look || 0) * w, pyo = cy + h * (F.lookY || 0.05); g.fillStyle = F.ink; g.beginPath(); g.ellipse(pxo, pyo, pr, pr * 1.15, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.arc(pxo - pr * 0.3, pyo - pr * 0.4, pr * 0.32, 0, Math.PI * 2); g.fill();
      if (p.spark > 0.3) { g.fillStyle = `rgba(255,255,255,${p.spark})`; star4(pxo + pr * 0.3, pyo + pr * 0.3, pr * 0.5); }
      const lid = Math.max(Math.abs(p.lid) * 0.6, shut); if (lid > 0.04) { const ly = cy - rh + 2 * rh * lid; g.fillStyle = F.lid || '#58c7a6'; g.fillRect(cx - rw - 2, cy - rh - 2, 2 * rw + 4, ly - (cy - rh) + 2);
        g.strokeStyle = F.ink; g.lineWidth = w * 0.09; g.beginPath(); g.moveTo(cx - rw, ly); g.lineTo(cx + rw, ly); g.stroke(); }
      g.restore(); g.strokeStyle = F.ink; g.lineWidth = w * 0.085; g.stroke(e); return;
    }
    g.save(); g.beginPath(); if (F.eyes === 'pill') g.roundRect(cx - w / 2, cy - Math.max(1, h / 2), w, Math.max(2, h), Math.min(w, h) * 0.42); else g.ellipse(cx, cy, w / 2, Math.max(1, h / 2), 0, 0, Math.PI * 2); // 'pill' = tall rounded-bar eyes
    g.fill(); g.restore();
    if (p.lid) { const lift = Math.abs(p.lid), top = cy - h / 2, ang = Math.sign(p.lid) * slant * lift * 0.9;
      g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.translate(cx, top + h * lift * 0.28); g.rotate(ang); g.rect(-w * 1.1, -h * 2, w * 2.2, h * 2); g.fill(); g.restore(); }
    // gloss: the sculpted eyes of the render catch a highlight
    if (h > w * 0.6 && F.eyes !== 'pill') { g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(cx - w * 0.16, cy - h * 0.18, w * 0.13, h * 0.1, -0.3, 0, Math.PI * 2); g.fill();
      if (p.spark > 0.3) { g.fillStyle = `rgba(255,255,255,${p.spark})`; star4(cx + w * 0.1, cy + h * 0.12, w * 0.28); } }
  }
  // 'gem' eyes: a big oval, dark at the top and lighter at the bottom, a dark rim, a big highlight up to the viewer's left
  // and a small sparkle low on the right (the same light for both eyes); shut or a closed-eye face: a soft arc; lashes
  function gemEye(sd, cx, cy, w, h, p, shut) {
    const H = F.eyeH * S * p.eye, [top, bot] = F.iris || ['#2b1a46', '#8a68c6'], rim = F.rim || top, out = -sd; // out: the outer side (canvas x)
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (shut > 0.85 || Math.abs(p.arc) > 0.5) { // "^" happy, "u" content; a blink is a soft "u"
      const k = Math.abs(p.arc) > 0.5 ? Math.sign(p.arc) : -0.55, sp = w * 0.47, up = H * 0.34, y0 = cy + k * H * 0.1;
      g.strokeStyle = rim; g.lineWidth = w * 0.15; g.beginPath(); g.moveTo(cx - sp, y0); g.quadraticCurveTo(cx, y0 - k * up * 2, cx + sp, y0); g.stroke();
      if (F.lashes) { g.lineWidth = w * 0.075; const x0 = cx + out * sp, L = w * 0.17;
        for (const a of [0.35, 0.95]) { const dy = k > 0 ? -1 : 1; g.beginPath(); g.moveTo(x0 - out * w * 0.03 * a, y0); g.lineTo(x0 + out * L * Math.cos(a * 0.6), y0 + dy * L * Math.sin(a * 0.9) * 0.9); g.stroke(); } }
      return;
    }
    const rw = w / 2, rh = Math.max(1, h / 2), e = new Path2D(); e.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    const gr = g.createLinearGradient(0, cy - rh, 0, cy + rh); gr.addColorStop(0, top); gr.addColorStop(0.5, F.irisMid || top); gr.addColorStop(1, bot);
    g.fillStyle = gr; g.fill(e); g.strokeStyle = rim; g.lineWidth = w * 0.07; g.stroke(e);
    if (p.lid) { const lift = Math.abs(p.lid), t0 = cy - h / 2, ang = Math.sign(p.lid) * sd * lift * 0.9; // the lid cut, as the other eyes'
      g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.translate(cx, t0 + h * lift * 0.28); g.rotate(ang); g.rect(-w * 1.1, -h * 2, w * 2.2, h * 2); g.fill(); g.restore(); }
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,0.95)'; // the highlights stay on the eye
    g.beginPath(); g.ellipse(cx - w * 0.17, cy - h * 0.2, w * 0.21, h * 0.155, -0.45, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + w * 0.17, cy + h * 0.2, w * 0.085, 0, Math.PI * 2); g.fill();
    if (p.spark > 0.3) { g.fillStyle = `rgba(255,255,255,${p.spark})`; star4(cx + w * 0.16, cy - h * 0.02, w * 0.2); }
    g.restore();
    if (F.lashes && !p.lid) { g.strokeStyle = rim; g.lineWidth = w * 0.075; // two small lashes at the outer top
      for (const a of [0.2, 0.55]) { const th = -Math.PI / 2 + out * (Math.PI / 2 - a), x0 = cx + rw * Math.cos(th), y0 = cy + rh * Math.sin(th), L = w * 0.16;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + out * L * 0.9, y0 - L * (0.35 + 0.5 * a)); g.stroke(); } }
  }
  // star eyes (proud): a round five-point star in the star colour with an ink edge and a shine; a blink squashes it
  function starEye(cx, cy, w, h, shut) {
    const r = Math.max(w, h) * 0.62, k = 1 - shut, P = new Path2D();
    for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.5 : r, a = i * Math.PI / 5 - Math.PI / 2; P.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a) * k); }
    P.closePath(); g.lineJoin = 'round'; g.lineCap = 'round';
    g.fillStyle = F.star || '#ffc93c'; g.fill(P); g.strokeStyle = F.ink; g.lineWidth = w * 0.13; g.stroke(P);
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(cx - r * 0.18, cy - r * 0.2 * k, r * 0.16, r * 0.11 * k, -0.4, 0, Math.PI * 2); g.fill();
  }
  function star4(x, y, r) { g.beginPath(); for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.3 : r, a = i * Math.PI / 4 - Math.PI / 2; g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); } g.closePath(); g.fill(); }
  function brow(sd, p) {
    if (p.browA !== undefined && p.browA < 0.02) return; // browA (opt-in): none on this expression
    const [cx, cy] = px(sd * (F.eyeZ + 0.004), F.eyeY + F.eyeH * 0.62 + p.browY + (sd === -1 ? F.cock || 0 : 0) + (sd === -1 && p.cockE ? p.cockE : 0)), w = F.eyeW * S * (F.browLen || 1.25), t = p.brow * 0.42 * -sd;
    if (p.browA !== undefined) g.globalAlpha = Math.min(1, p.browA);
    g.strokeStyle = F.browInk || F.ink; g.lineWidth = F.eyeW * S * (F.browW || 0.24); g.lineCap = 'round'; g.beginPath();
    g.moveTo(cx - w / 2 * Math.cos(t), cy + w / 2 * Math.sin(t)); g.quadraticCurveTo(cx, cy - w * 0.12 * (1 - Math.abs(p.brow) * 0.5), cx + w / 2 * Math.cos(t), cy - w / 2 * Math.sin(t)); g.stroke();
    g.globalAlpha = 1;
  }
  function mouth(p, talk) {
    if (p.tilt) { const [tx, ty] = px(0, F.mouthY); g.save(); g.translate(tx + (p.mx || 0) * F.mouthW * S, ty); g.rotate(p.tilt); g.translate(-tx - (p.mx || 0) * F.mouthW * S, -ty); mouth0(p, talk); g.restore(); return; }
    mouth0(p, talk);
  }
  function mouth0(p, talk) {
    let [cx, cy] = px(0, F.mouthY); const w = F.mouthW * S * p.wide, open = Math.max(0, p.open + talk), hgt = F.mouthW * S * 0.75;
    if (p.mx) cx += p.mx * F.mouthW * S; // the mouth to the side (extra faces only)
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (p.o > 0.5) { // round "O"
      const rx = w * 0.32 * (0.6 + 0.4 * open), ry = hgt * 0.42 * (0.5 + 0.5 * open);
      g.fillStyle = F.lip; g.strokeStyle = F.ink; g.lineWidth = hgt * 0.1; const o = new Path2D(); o.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(o);
      if (open > 0.4) { g.save(); g.clip(o); g.fillStyle = F.tongue; g.beginPath(); g.ellipse(cx, cy + ry * 0.75, rx * 0.8, ry * 0.5, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
      g.stroke(o);
      return;
    }
    const s = p.smile, cornerY = cy - s * hgt * 0.16, topY = cy + s * hgt * 0.06 - (s < 0 ? -s * hgt * 0.1 : 0), botY = cornerY + open * hgt * 0.95 * (0.6 + 0.4 * Math.max(0, s)) + Math.max(0, s) * hgt * 0.1;
    if (open < 0.12) { g.strokeStyle = F.ink; g.lineWidth = hgt * 0.12; g.beginPath(); g.moveTo(cx - w / 2, cornerY); g.quadraticCurveTo(cx, cy + s * hgt * 0.32, cx + w / 2, cornerY); g.stroke(); return; }
    const m = new Path2D(); m.moveTo(cx - w / 2, cornerY); m.quadraticCurveTo(cx, topY, cx + w / 2, cornerY); m.bezierCurveTo(cx + w * 0.36, botY, cx - w * 0.36, botY, cx - w / 2, cornerY); m.closePath();
    g.fillStyle = F.lip; g.fill(m);
    g.save(); g.clip(m); g.fillStyle = F.tongue; g.beginPath(); g.ellipse(cx + w * 0.05, botY + hgt * 0.05, w * 0.3, hgt * 0.3 * (0.4 + open), 0, 0, Math.PI * 2); g.fill();
    if (s > 0.6 && open > 0.6) { g.fillStyle = '#f4f1ea'; g.fillRect(cx - w * 0.5, topY - hgt * 0.3, w, hgt * 0.24); } // a row of teeth on a big grin
    g.restore();
    g.strokeStyle = F.ink; g.lineWidth = hgt * 0.1; g.stroke(m);
  }
  // soft round cheeks under the eyes, out to the side (the same in every expression and state)
  function blush() {
    const C = F.cheek || { z: 0.55, y: 0.62, rx: 0.62, ry: 0.36 }; // cheek (opt-in): the place and size, shares of eyeW / eyeH
    for (const sd of [1, -1]) {
      const [cx, cy] = px(sd * (F.eyeZ + F.eyeW * C.z), F.eyeY - F.eyeH * C.y), rx = F.eyeW * S * C.rx, ry = F.eyeW * S * C.ry;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rx); gr.addColorStop(0, F.blush); gr.addColorStop(0.55, F.blush); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.translate(-cx, -cy); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rx, 0, Math.PI * 2); g.fill(); g.restore();
      if (F.freckles) { g.fillStyle = F.freckles; const r = F.eyeW * S * 0.05; // three small dots over the cheek
        for (const [dx, dy] of [[-0.32, -0.18], [0.02, -0.34], [0.3, -0.1]]) { g.beginPath(); g.arc(cx + sd * -dx * rx, cy + dy * rx, r, 0, Math.PI * 2); g.fill(); } }
    }
  }
  function moustache(M) { // a handlebar: fat in the middle, curling up to two points
    const [cx, cy] = px(0, M.y), w = M.w * S; g.fillStyle = F.ink; g.strokeStyle = F.ink; g.lineCap = 'round';
    for (const sd of [1, -1]) { g.beginPath(); g.moveTo(cx, cy - w * 0.07);
      g.bezierCurveTo(cx + sd * w * 0.16, cy - w * 0.17, cx + sd * w * 0.36, cy + w * 0.06, cx + sd * w * 0.47, cy - w * 0.1);
      g.bezierCurveTo(cx + sd * w * 0.44, cy + w * 0.17, cx + sd * w * 0.14, cy + w * 0.2, cx, cy + w * 0.07); g.closePath(); g.fill();
      g.lineWidth = w * 0.05; g.beginPath(); g.arc(cx + sd * w * 0.425, cy - w * 0.115, w * 0.05, sd > 0 ? Math.PI * 0.2 : Math.PI * 0.8, sd > 0 ? Math.PI * 1.5 : Math.PI * 1.5, sd > 0); g.stroke(); }
  }
  function draw(talk) {
    g.clearRect(0, 0, R, R);
    const p = cur;
    const under = F.eyes === 'gem'; // gem eyes: the blush goes under them
    if (F.blush && under) blush();
    for (const sd of [1, -1]) { const shut = Math.max(blink, sd === -1 ? p.wink : 0); eye(sd, p, shut); if (F.brows !== false) brow(sd, p); }
    if (F.blush && !under) blush();
    mouth(p, talk); if (F.moustache) moustache(F.moustache); tex.needsUpdate = true;
  }
  const api = {
    mesh, canvas: cv, get name() { return name; },
    set(n, opt = {}) { if (!FX[n]) return; if (n !== name || opt.force) { name = n; Object.assign(want, FX[n]); } talking = n === 'talk' || !!opt.talk; hold = opt.hold || 0; },
    update(dt) {
      const k = Math.min(1, dt * 12); let moved = false;
      for (const key of KEYS) { const d = want[key] - cur[key]; if (Math.abs(d) > 1e-3) { cur[key] += d * k; moved = true; } else cur[key] = want[key]; }
      if (Math.abs(cur.arc) > 0.5 !== Math.abs(want.arc) > 0.5) cur.arc = want.arc; // shapes switch at once, numbers glide
      if (Math.abs(cur.o - want.o) > 0) { if ((cur.o > 0.5) !== (want.o > 0.5)) cur.o = want.o; }
      blinkT -= dt; if (blinkT < 0) { blink = Math.min(1, blink + dt * 14); if (blinkT < -0.14) { blinkT = 2 + Math.random() * 3.5; } } else blink = Math.max(0, blink - dt * 14);
      if (Math.abs(cur.arc) > 0.5 || api.blinks === false) blink = 0; // closed-eye faces don't blink (blinks=false: stills)
      let talk = 0; if (talking) { talkT += dt; talk = (Math.abs(Math.sin(talkT * 11)) * 0.55 + Math.abs(Math.sin(talkT * 4.3)) * 0.25) - 0.35; }
      const sig = KEYS.map((q) => cur[q].toFixed(3)).join() + '|' + blink.toFixed(2) + '|' + talk.toFixed(2);
      if (sig !== last.s || moved) { last.s = sig; draw(talk); }
    },
  };
  draw(0);
  return api;
}
