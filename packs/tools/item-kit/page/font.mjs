// SPDX-License-Identifier: Apache-2.0
// A small stroke font for card faces, so a bake draws the same letters on every machine (no system fonts): capital
// letters, digits and # / - . ' and space. Each glyph is an SVG path on a 10-unit cap height (y down, 0 = top,
// 10 = baseline) drawn with round caps and joins; `w` is the glyph's width in units.
const G = {
  A: [6.4, 'M0 10 L3.2 0 L6.4 10 M1.15 6.6 L5.25 6.6'],
  B: [6, 'M0 5 L3.5 5 A2.5 2.5 0 0 0 3.5 0 L0 0 L0 10 L3.5 10 A2.5 2.5 0 0 0 3.5 5'],
  C: [6, 'M6 3 A3 3 0 0 0 0 3 L0 7 A3 3 0 0 0 6 7'],
  D: [6, 'M0 0 L3 0 A3 3 0 0 1 6 3 L6 7 A3 3 0 0 1 3 10 L0 10 Z'],
  E: [5.6, 'M5.6 0 L0 0 L0 10 L5.6 10 M0 5 L4.4 5'],
  F: [5.6, 'M5.6 0 L0 0 L0 10 M0 5 L4.4 5'],
  G: [6, 'M6 3 A3 3 0 0 0 0 3 L0 7 A3 3 0 0 0 6 7 L6 5.2 L3.4 5.2'],
  H: [6, 'M0 0 L0 10 M6 0 L6 10 M0 5 L6 5'],
  I: [0, 'M0 0 L0 10'],
  J: [5.4, 'M5.4 0 L5.4 7.3 A2.7 2.7 0 0 1 0 7.3'],
  K: [5.8, 'M0 0 L0 10 M5.6 0 L0 6.2 M2 4 L5.8 10'],
  L: [5.2, 'M0 0 L0 10 L5.2 10'],
  M: [7.4, 'M0 10 L0 0 L3.7 6.2 L7.4 0 L7.4 10'],
  N: [6, 'M0 10 L0 0 L6 10 L6 0'],
  O: [6.4, 'M3.2 0 A3.2 3.2 0 0 1 6.4 3.2 L6.4 6.8 A3.2 3.2 0 0 1 3.2 10 A3.2 3.2 0 0 1 0 6.8 L0 3.2 A3.2 3.2 0 0 1 3.2 0 Z'],
  P: [6, 'M0 10 L0 0 L3.5 0 A2.5 2.5 0 0 1 3.5 5 L0 5'],
  Q: [6.6, 'M3.2 0 A3.2 3.2 0 0 1 6.4 3.2 L6.4 6.8 A3.2 3.2 0 0 1 3.2 10 A3.2 3.2 0 0 1 0 6.8 L0 3.2 A3.2 3.2 0 0 1 3.2 0 Z M4 7.4 L6.6 10.4'],
  R: [6, 'M0 10 L0 0 L3.5 0 A2.5 2.5 0 0 1 3.5 5 L0 5 M3.2 5 L6 10'],
  S: [6, 'M6 2.5 A2.5 2.5 0 0 0 3.5 0 L2.5 0 A2.5 2.5 0 0 0 2.5 5 L3.5 5 A2.5 2.5 0 0 1 3.5 10 L2.5 10 A2.5 2.5 0 0 1 0 7.5'],
  T: [6, 'M0 0 L6 0 M3 0 L3 10'],
  U: [6, 'M0 0 L0 7 A3 3 0 0 0 6 7 L6 0'],
  V: [6.4, 'M0 0 L3.2 10 L6.4 0'],
  W: [8.6, 'M0 0 L2.1 10 L4.3 3.2 L6.5 10 L8.6 0'],
  X: [6, 'M0 0 L6 10 M6 0 L0 10'],
  Y: [6, 'M0 0 L3 5 L6 0 M3 5 L3 10'],
  Z: [6, 'M0 0 L6 0 L0 10 L6 10'],
  0: [6, 'M3 0 A3 3 0 0 1 6 3 L6 7 A3 3 0 0 1 3 10 A3 3 0 0 1 0 7 L0 3 A3 3 0 0 1 3 0 Z'],
  1: [3.2, 'M0 2.2 L3.2 0 L3.2 10'],
  2: [6, 'M0 2.9 A3 2.9 0 0 1 6 2.9 Q6 4.7 3.4 6.4 L0 10 L6 10'],
  3: [6, 'M0 0 L3.5 0 A2.5 2.5 0 0 1 3.5 5 L1.6 5 M3.5 5 A2.5 2.5 0 0 1 3.5 10 L0 10'],
  4: [6.2, 'M4.6 10 L4.6 0 L0 7 L6.2 7'],
  5: [6, 'M5.6 0 L0.5 0 L0 4.6 L3.3 4.6 A2.7 2.7 0 0 1 3.3 10 L0 10'],
  6: [6, 'M4.8 0 L0.9 5.2 M0 7 A3 3 0 1 0 6 7 A3 3 0 1 0 0 7'],
  7: [6, 'M0 0 L6 0 L2 10'],
  8: [6, 'M3 4.6 A2.3 2.3 0 1 1 3 0 A2.3 2.3 0 1 1 3 4.6 Z M3 4.6 A2.7 2.7 0 1 0 3 10 A2.7 2.7 0 1 0 3 4.6 Z'],
  9: [6, 'M1.2 10 L5.1 4.8 M6 3 A3 3 0 1 0 0 3 A3 3 0 1 0 6 3'],
  '#': [6.4, 'M2.3 0.6 L1.4 9.4 M5.2 0.6 L4.3 9.4 M0.2 3.4 L6.4 3.4 M0 6.6 L6.2 6.6'],
  '/': [4.4, 'M4.4 0 L0 10'],
  '-': [3.6, 'M0 5.4 L3.6 5.4'],
  '.': [0, 'M0 10 L0 10'],
  "'": [0, 'M0 0 L0 2.6'],
  ' ': [3.4, ''],
};
const PATHS = new Map();
const path = (ch) => { if (!PATHS.has(ch)) PATHS.set(ch, new Path2D(G[ch][1])); return PATHS.get(ch); };

// width in pixels of `text` at cap height `size` (stroke `weight` units, letter gap `track` units)
export function measure(text, size, o = {}) {
  const wt = o.weight ?? 1.7, tr = o.track ?? 1.5, s = size / 10; let w = 0, n = 0;
  for (const ch of text.toUpperCase()) { const g = G[ch] || G[' ']; w += g[0] + (ch === ' ' ? 0 : wt) + tr; n++; }
  return n ? (w - tr) * s : 0;
}

// draws `text` (made upper case) with its baseline at y; o: { size, align: left|center|right, color, weight, track,
// maxWidth (shrinks to fit), outline: { color, width }, shadow: { color, blur, dy } }. Returns the drawn width.
export function drawText(g, text, x, y, o = {}) {
  let size = o.size ?? 24; const wt = o.weight ?? 1.7, tr = o.track ?? 1.5;
  let w = measure(text, size, o);
  if (o.maxWidth && w > o.maxWidth) { size *= o.maxWidth / w; w = o.maxWidth; }
  const s = size / 10, x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  const pass = (color, extra) => {
    g.save(); g.translate(x0 + (wt * s) / 2, y - 10 * s); g.scale(s, s);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = wt + extra; g.strokeStyle = color;
    let cx = 0;
    for (const ch of text.toUpperCase()) { const gl = G[ch] || G[' ']; if (gl[1]) { g.save(); g.translate(cx, 0); g.stroke(path(G[ch] ? ch : ' ')); g.restore(); } cx += gl[0] + (ch === ' ' ? 0 : wt) + tr; }
    g.restore();
  };
  if (o.shadow) { g.save(); g.shadowColor = o.shadow.color; g.shadowBlur = o.shadow.blur ?? 8; g.shadowOffsetY = o.shadow.dy ?? 2; pass(o.shadow.color, (o.outline ? o.outline.width / s : 0)); g.restore(); }
  if (o.outline) pass(o.outline.color, o.outline.width / s);
  pass(o.color ?? '#ffffff', 0);
  return w;
}
