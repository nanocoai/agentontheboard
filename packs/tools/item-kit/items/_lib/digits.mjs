// SPDX-License-Identifier: Apache-2.0
// Block numbers for shirts: seven bars on a cell 5 wide and 9 tall (strokes 1.7 thick), "1" as one bar with a flag.
// The apps paint the same bars on a person's shirt (client/app/shop/shirt_art.gd), so the shop's picture and the shirt
// on the person have the same number. Rectangles are [x, y, w, h] in cell units, y up from the baseline.
const W = 5, H = 9, S = 1.7, M = (H - S) / 2;
const BAR = { a: [0, H - S, W, S], b: [W - S, M, S, H - M], c: [W - S, 0, S, M + S], d: [0, 0, W, S], e: [0, 0, S, M + S], f: [0, M, S, H - M], g: [0, M, W, S] };
const ON = { 0: 'abcdef', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
export const CELL = { w: W, h: H, gap: 1.1 };

// the bars of one digit
export function digitRects(ch) {
  if (ch === '1') return [[1.9, 0, S, H], [0.5, H - S, 1.6, S]];
  return [...(ON[ch] || '')].map((b) => BAR[b]);
}

// the bars of a whole number, centred on x = 0 with the baseline at y = 0; returns { rects, width }
export function numberRects(n) {
  const s = String(n), width = s.length * W + (s.length - 1) * CELL.gap, rects = [];
  [...s].forEach((ch, i) => { const x0 = -width / 2 + i * (W + CELL.gap); for (const [x, y, w, h] of digitRects(ch)) rects.push([x0 + x, y, w, h]); });
  return { rects, width };
}
