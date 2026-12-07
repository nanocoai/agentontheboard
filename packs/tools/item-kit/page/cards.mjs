// SPDX-License-Identifier: Apache-2.0
// Collectible card faces, 512 x 768: the card's own picture (its module's art(g, A), drawn into the art window with the
// toolkit below, plus an optional 3D emblem built with the item kit), a foil frame, the name, the number ("#3/8"), the
// season mark and a "one of one" line. Everything is drawn by code: no fonts of the machine, no outside pictures.
import { drawText } from './font.mjs';
import { renderCanvas } from './render.mjs';
import { noise3, rng } from './shapes.mjs';

export const CARD = { w: 512, h: 768, art: { x: 30, y: 30, w: 452, h: 500, r: 20 } };
export const SEASONS = { 1: { colour: '#3fcf9f', deep: '#0f5f4a' }, 2: { colour: '#a77bff', deep: '#3b1f7a' } };

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const seedOf = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const hex = (c, a = 1) => { const n = parseInt(c.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const mix = (a, b, t) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), ch = (s) => Math.round(((p >> s) & 255) * (1 - t) + ((q >> s) & 255) * t);
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join(''); };

// The art toolkit handed to a card's art(g, A): the art window is A.W x A.H pixels, A.rnd() is the card's own random.
export function artKit(g, W, H, seed) {
  const rnd = rng(seed), A = { W, H, rnd, hex, mix, rrect: (x, y, w, h, r) => rrect(g, x, y, w, h, r), text: (t, x, y, o) => drawText(g, t, x, y, o) };
  const grad = (lin, stops) => { stops.forEach(([t, c]) => lin.addColorStop(t, c)); return lin; };
  // vertical sky: stops [[0, '#top'], ..., [1, '#bottom']]
  A.sky = (stops) => { g.fillStyle = grad(g.createLinearGradient(0, 0, 0, H), stops); g.fillRect(0, 0, W, H); };
  A.linear = (x0, y0, x1, y1, stops) => grad(g.createLinearGradient(x0, y0, x1, y1), stops);
  A.radial = (x, y, r, stops) => grad(g.createRadialGradient(x, y, 0, x, y, r), stops);
  // a soft light (added on top)
  A.glow = (x, y, r, color, a = 0.8) => { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = A.radial(x, y, r, [[0, hex(color, a)], [0.35, hex(color, a * 0.45)], [1, hex(color, 0)]]); g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); };
  A.circle = (x, y, r, fill, stroke, lw = 2) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
  A.poly = (pts, fill, stroke, lw = 2) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); } };
  A.line = (pts, stroke, lw = 2, cap = 'round') => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = stroke; g.lineWidth = lw; g.lineCap = cap; g.lineJoin = 'round'; g.stroke(); };
  // an SVG path (string), filled and/or stroked, moved by (x, y) and scaled by s
  A.path = (d, x, y, s, fill, stroke, lw = 2) => { g.save(); g.translate(x, y); g.scale(s, s); const p = new Path2D(d); if (fill) { g.fillStyle = fill; g.fill(p); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw / s; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(p); } g.restore(); };
  // stars: n points in [y0, y1], radius r0..r1, some with a cross sparkle
  A.stars = (n, o = {}) => {
    const y0 = o.y0 ?? 0, y1 = o.y1 ?? H, c = o.color ?? '#ffffff';
    for (let i = 0; i < n; i++) {
      const x = rnd() * W, y = y0 + rnd() * (y1 - y0), r = (o.r0 ?? 0.6) + rnd() ** 3 * ((o.r1 ?? 2.2) - (o.r0 ?? 0.6)), a = 0.35 + rnd() * 0.65;
      A.circle(x, y, r, hex(c, a));
      if (r > (o.sparkle ?? 1.7)) { A.glow(x, y, r * 6, c, 0.35 * a); A.line([[x - r * 4, y], [x + r * 4, y]], hex(c, 0.5 * a), r * 0.5); A.line([[x, y - r * 4], [x, y + r * 4]], hex(c, 0.5 * a), r * 0.5); }
    }
  };
  // a four-point sparkle
  A.sparkle = (x, y, r, color, a = 1) => { const k = r * 0.22; A.poly([[x, y - r], [x + k, y - k], [x + r, y], [x + k, y + k], [x, y + r], [x - k, y + k], [x - r, y], [x - k, y - k]], hex(color, a)); A.glow(x, y, r * 1.6, color, 0.4 * a); };
  // rays from (x, y): n wedges of the given colour
  A.rays = (x, y, n, color, a = 0.18, spin = 0, R = Math.hypot(W, H)) => {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) { const t0 = spin + (i / n) * Math.PI * 2, t1 = t0 + (Math.PI / n) * 0.9; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, t0, t1); g.closePath();
      g.fillStyle = A.radial(x, y, R, [[0, hex(color, a)], [1, hex(color, 0)]]); g.fill(); }
    g.restore();
  };
  // a filled band below a wavy line at height y (amp px, `waves` crests across), optional crest highlight
  A.wave = (y, amp, waves, phase, fill, crest) => {
    const pts = []; for (let i = 0; i <= 64; i++) { const x = (i / 64) * W, t = (i / 64) * waves * Math.PI * 2 + phase; pts.push([x, y + Math.sin(t) * amp + Math.sin(t * 2.3 + 1) * amp * 0.25]); }
    A.poly([...pts, [W, H], [0, H]], fill); if (crest) A.line(pts, crest, 2.5);
  };
  // rolling hills: noise ridge at height y
  A.hills = (y, amp, fill, scale = 1) => { const n3 = noise3(seed + Math.round(y)); const pts = []; for (let i = 0; i <= 80; i++) { const x = (i / 80) * W; pts.push([x, y - (n3((x / W) * 3 * scale, 0.5, 0.5) - 0.5) * 2 * amp]); } A.poly([...pts, [W, H], [0, H]], fill); };
  // a perspective floor grid from the horizon down
  A.grid = (horizon, color, a = 0.5, cols = 14, rows = 9) => {
    g.save(); g.strokeStyle = hex(color, a); g.lineWidth = 1.5; const vx = W / 2;
    for (let i = -cols; i <= cols; i++) { g.beginPath(); g.moveTo(vx, horizon); g.lineTo(vx + (i / cols) * W * 2.2, H); g.stroke(); }
    for (let j = 1; j <= rows; j++) { const t = (j / rows) ** 2.2, y = horizon + (H - horizon) * t; g.globalAlpha = 0.3 + 0.7 * t; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.restore();
  };
  // a picture (the 3D emblem) centred at (x, y), `w` wide, with a soft contact shadow and an optional glow
  A.put = (pic, x, y, w, o = {}) => {
    if (!pic) return; const h = (w * pic.height) / pic.width;
    if (o.shadow !== false) { g.save(); g.fillStyle = A.radial(x, y + h * 0.46, w * 0.42, [[0, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']]); g.translate(x, y + h * 0.46); g.scale(1, 0.22); g.translate(-x, -(y + h * 0.46)); g.fillRect(x - w, y + h * 0.46 - w, 2 * w, 2 * w); g.restore(); }
    if (o.glow) A.glow(x, y, w * 0.7, o.glow, 0.5);
    g.drawImage(pic, x - w / 2, y - h / 2, w, h);
  };
  // fine grain and a vignette: the finish every card gets
  A.finish = (grain = 0.05, vignette = 0.45) => {
    const img = g.getImageData(0, 0, W, H), d = img.data; for (let i = 0; i < d.length; i += 4) { const v = (rnd() - 0.5) * 255 * grain; d[i] += v; d[i + 1] += v; d[i + 2] += v; } g.putImageData(img, 0, 0);
    g.fillStyle = A.radial(W / 2, H * 0.45, Math.hypot(W, H) * 0.62, [[0.55, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${vignette})`]]); g.fillRect(0, 0, W, H);
  };
  return A;
}

// def: { id, name, season, number, of, accent, art(g, A) }; o.emblem: a canvas key in window.__IN rendered for the
// card (o.emblemView: the view of the model)
export async function drawCard(THREE, GLTFLoader, RoomEnvironment, def, o = {}) {
  const { w: W, h: H, art: R } = CARD, c = canvas(W, H), g = c.getContext('2d'), S = SEASONS[def.season] || SEASONS[1], accent = def.accent || S.colour;
  let emblem = null;
  if (o.emblem) emblem = (await renderCanvas(THREE, GLTFLoader, RoomEnvironment, { glb: o.emblem, size: o.emblemSize || 512, view: { yaw: 24, pitch: 14, fill: 0.9, ...(o.emblemView || {}) } })).canvas;

  // the card body: deep ink with a fine diagonal weave
  rrect(g, 0, 0, W, H, 34); g.save(); g.clip();
  g.fillStyle = '#141a2b'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,0.035)'; g.lineWidth = 2; for (let x = -H; x < W; x += 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); }
  // the art window
  const art = canvas(R.w, R.h), ag = art.getContext('2d'), A = artKit(ag, R.w, R.h, seedOf(def.id));
  A.emblem = emblem;
  def.art(ag, A);
  g.save(); rrect(g, R.x, R.y, R.w, R.h, R.r); g.clip(); g.drawImage(art, R.x, R.y); g.restore();
  // foil frame: gold, with a light rainbow sheen
  const foil = g.createLinearGradient(0, 0, W, H);
  [['#f9e7a6', 0], ['#d9a73e', 0.22], ['#fff4cf', 0.42], ['#b9822a', 0.62], ['#f6dc8e', 0.82], ['#c8902f', 1]].forEach(([col, t]) => foil.addColorStop(t, col));
  g.lineWidth = 12; g.strokeStyle = foil; rrect(g, 7, 7, W - 14, H - 14, 28); g.stroke();
  g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.55; const sheen = g.createLinearGradient(0, H, W, 0);
  ['#ff6a8a', '#ffd166', '#5ff0a8', '#59c3ff', '#b28bff', '#ff6a8a'].forEach((col, i) => sheen.addColorStop(i / 5, col)); g.strokeStyle = sheen; g.lineWidth = 12; rrect(g, 7, 7, W - 14, H - 14, 28); g.stroke(); g.restore();
  g.lineWidth = 4; g.strokeStyle = foil; rrect(g, R.x - 6, R.y - 6, R.w + 12, R.h + 12, R.r + 5); g.stroke();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,0.5)'; rrect(g, R.x - 0.5, R.y - 0.5, R.w + 1, R.h + 1, R.r); g.stroke();
  // corner gems on the art window
  for (const [x, y] of [[R.x - 6, R.y - 6], [R.x + R.w + 6, R.y - 6], [R.x - 6, R.y + R.h + 6], [R.x + R.w + 6, R.y + R.h + 6]]) {
    g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = foil; g.fillRect(-9, -9, 18, 18); g.fillStyle = accent; g.fillRect(-5, -5, 10, 10); g.restore();
  }
  // the name plate
  const ny = R.y + R.h + 20, nh = 84;
  const plate = g.createLinearGradient(0, ny, 0, ny + nh); plate.addColorStop(0, '#222b46'); plate.addColorStop(1, '#161c30'); g.fillStyle = plate;
  rrect(g, 34, ny, W - 68, nh, 16); g.fill(); g.lineWidth = 2; g.strokeStyle = hex(accent, 0.75); g.stroke();
  drawText(g, def.name, W / 2, ny + nh / 2 + 15, { size: 30, align: 'center', color: '#fbf6e9', weight: 1.9, track: 1.6, maxWidth: W - 110, shadow: { color: 'rgba(0,0,0,0.6)', blur: 6, dy: 2 } });
  // number, one of one, season
  const by = ny + nh + 24, bh = 50;
  const pill = (x, w, fill, stroke) => { rrect(g, x, by, w, bh, bh / 2); g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = stroke; g.stroke(); };
  pill(34, 140, '#1b2238', hex('#e7c06a', 0.9));
  drawText(g, `#${def.number}/${def.of}`, 34 + 70, by + bh / 2 + 10, { size: 20, align: 'center', color: '#f6dc8e', weight: 1.9, track: 1.2 });
  pill(W - 34 - 112, 112, S.deep, S.colour);
  drawText(g, `S${def.season}`, W - 34 - 56, by + bh / 2 + 10, { size: 20, align: 'center', color: '#ffffff', weight: 2, track: 1.4 });
  drawText(g, 'ONE OF ONE', W / 2 - 4, by + bh / 2 + 6, { size: 12, align: 'center', color: 'rgba(246,220,142,0.85)', weight: 1.6, track: 2.2 });
  g.restore();
  return c;
}

// the shop icon of a card: its face, a little turned, on a clear 256 x 256
export function cardIcon(face) {
  const c = canvas(256, 256), g = c.getContext('2d'), h = 220, w = (h * face.width) / face.height; // with its shadow it stays clear of the edges
  g.save(); g.translate(128, 128); g.rotate(-0.07);
  g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(face, -w / 2, -h / 2, w, h); g.restore();
  return c;
}
