// SPDX-License-Identifier: Apache-2.0
// The face atlas: the character's live face (rig/face.mjs) drawn for every expression in four states. The states come
// from the face's own update(dt) with chosen steps (Math.random is stubbed by the caller), never from a re-implementation:
//   open   eyes open, mouth at rest (talk offset 0)
//   blink  eyes fully shut, mouth at rest (a 6 s step always lands inside a blink; closed-eye faces never blink, as live)
//   talk1  eyes open, mouth mid-open  (talk offset TALK.talk1)
//   talk2  eyes open, mouth wide-open (talk offset TALK.talk2; the talk cycle peaks at 0.45)
// A blink while talking is the blink tile above the split line and the talk tile below it. An expression where no line works
// (its eyes reach below the top of its mouth) also gets blink_talk1 and blink_talk2 tiles, after the four-state grid.
// The talk offset is what makeFace's talk animation adds to the mouth opening: |sin 11t|·0.55 + |sin 4.3t|·0.25 − 0.35.
export const STATES = ['open', 'blink', 'talk1', 'talk2'];
export const TALK = { open: 0, talk1: 0.22, talk2: 0.44, min: -0.35, max: 0.45 };
const talkF = (t) => Math.abs(Math.sin(t * 11)) * 0.55 + Math.abs(Math.sin(t * 4.3)) * 0.25 - 0.35; // makeFace update(): only used to pick the step

// the first time ≥ from where the talk offset equals target (bisection on the first crossing)
function nextT(from, target) {
  const h = 0.0005; let a = from, fa = talkF(a) - target;
  for (let i = 0; i < 4e6; i++) {
    if (fa === 0) return a;
    const b = a + h, fb = talkF(b) - target;
    if (fa * fb < 0) { let lo = a, hi = b, flo = fa; for (let k = 0; k < 90; k++) { const m = (lo + hi) / 2, fm = talkF(m) - target; if (fm === 0) return m; if ((fm < 0) === (flo < 0)) { lo = m; flo = fm; } else hi = m; } return (lo + hi) / 2; }
    a = b; fa = fb;
  }
  throw new Error('talk offset ' + target + ' never reached');
}

// where the eyes/brows end and the mouth begins (model y, from eyeY/eyeH/eyeW/mouthY/mouthW and every expression's numbers),
// as a tile-space v (0 top .. 1 bottom). Follows the canvas maths of makeFace's eye() and mouth().
export function analyticSplit(F, FX) {
  const [ay0, ay1, az] = F.area, span = Math.max(ay1 - ay0, 2 * az), hgt = F.mouthW * 0.75;
  let eyeBottom = Infinity, mouthTop = -Infinity;
  for (const p of Object.values(FX)) {
    const yc = F.eyeY + p.browY * 0.3; // eye centre
    eyeBottom = Math.min(eyeBottom, yc - Math.max(F.eyeH * p.eye / 2 + 0.05 * F.eyeW, 0.17 * F.eyeH * p.eye + 0.25 * F.eyeW)); // open eye (any shape) or closed arc + stroke
    if (p.o > 0.5) { mouthTop = Math.max(mouthTop, F.mouthY + hgt * (0.42 * (0.5 + 0.5 * Math.max(0, p.open + TALK.max)) + 0.05)); continue; } // round "O" at its widest
    const s = p.smile, corner = F.mouthY + s * 0.16 * hgt, lip = F.mouthY - s * 0.06 * hgt + (s < 0 ? -s * 0.1 * hgt : 0), shut = F.mouthY - s * 0.32 * hgt;
    mouthTop = Math.max(mouthTop, Math.max(corner, (corner + lip) / 2) + 0.05 * hgt, Math.max(corner, (corner + shut) / 2) + 0.06 * hgt); // open lips or the shut line + stroke
  }
  const y = (eyeBottom + mouthTop) / 2, v = (yy) => (ay1 - yy) / span;
  return { y, v: v(y), eyeBottom, mouthTop, vEyeBottom: v(eyeBottom), vMouthTop: v(mouthTop), clean: eyeBottom > mouthTop };
}

export function renderFaceAtlas(THREE, FACES, face, F, { res = 256, cols = 8 } = {}) {
  const names = Object.keys(FACES), FX = Object.fromEntries(names.map((n) => [n, { ...FACES[n], ...((F.over || {})[n] || {}) }]));
  const rows = Math.ceil(names.length * STATES.length / cols);
  const atlas = document.createElement('canvas'); atlas.width = cols * res; atlas.height = rows * res; const A = atlas.getContext('2d');
  const gtC = document.createElement('canvas'); gtC.width = 2 * res; gtC.height = names.length * res; const G = gtC.getContext('2d'); // blink+talk ground truth
  let talkT = 0, talking = false; const log = [];
  const set = (n, o = {}) => { face.set(n, o); talking = n === 'talk' || !!o.talk; };
  const step = (dt) => { face.update(dt); if (talking) talkT += dt; };
  const go = (minDt, target) => { if (!talking) return step(minDt); const t = nextT(talkT + minDt, target); step(t - talkT); };
  const snap = (i) => A.drawImage(face.canvas, (i % cols) * res, Math.floor(i / cols) * res);
  const map = {};
  names.forEach((n, e) => {
    const base = e * STATES.length; map[n] = Object.fromEntries(STATES.map((s, i) => [s, base + i]));
    face.blinks = false; set(n, { force: true }); go(0.1, TALK.open); snap(base);          // open (dt ≥ 1/12: the face lands on the expression at once)
    face.blinks = undefined; go(6, TALK.open); snap(base + 1); face.blinks = false;         // blink
    set(n, { talk: true }); go(0.05, TALK.talk1); snap(base + 2);                           // talk1
    go(0.05, TALK.talk2); snap(base + 3);                                                    // talk2
    face.blinks = undefined; go(6, TALK.talk1); G.drawImage(face.canvas, 0, e * res);       // check only: blink and talk1 at once
    go(6, TALK.talk2); G.drawImage(face.canvas, res, e * res); face.blinks = false;         // check only: blink and talk2 at once
    log.push(n);
  });
  // the resting face for the GLB's own face texture
  const one = document.createElement('canvas'); one.width = one.height = res;
  const ni = map.neutral.open; one.getContext('2d').drawImage(atlas, (ni % cols) * res, Math.floor(ni / cols) * res, res, res, 0, 0, res, res);

  // split check: composite (eyes from the blink tile above the line, mouth from the talk tile below it) must equal the
  // real blink+talk render. Valid rows r: every row where the eyes differ lies above r, every row where the mouth differs at or below.
  const px = (ctx, x, y) => ctx.getImageData(x, y, res, res).data;
  const rowsDiff = (a, b) => { const out = []; for (let y = 0; y < res; y++) { let d = false; for (let x = 0; x < res * 4 && !d; x++) if (Math.abs(a[y * res * 4 + x] - b[y * res * 4 + x]) > 3) d = true; if (d) out.push(y); } return out; };
  const perFace = {};
  names.forEach((n, e) => {
    const tile = (s) => { const i = map[n][s]; return px(A, (i % cols) * res, Math.floor(i / cols) * res); };
    const blink = tile('blink'); let eyeLow = -1, mouthHigh = res;
    for (const [k, s] of [[0, 'talk1'], [1, 'talk2']]) {
      const gt = px(G, k * res, e * res), talk = tile(s);
      const eyes = rowsDiff(talk, gt), mouth = rowsDiff(blink, gt); // talk tile vs truth: only the eyes differ; blink tile vs truth: only the mouth
      if (eyes.length) eyeLow = Math.max(eyeLow, eyes[eyes.length - 1]); if (mouth.length) mouthHigh = Math.min(mouthHigh, mouth[0]);
    }
    perFace[n] = [eyeLow + 1, mouthHigh];
  });
  // An expression whose own eye rows reach below the top of its own mouth (big surprised eyes over a tall O mouth) has no line.
  // It gets two extra whole tiles, blink_talk1 and blink_talk2 (the real blink+talk renders), and the line is fitted to the rest.
  const noClean = names.filter((n) => perFace[n][0] > perFace[n][1]);
  let lo = 0, hi = res; for (const n of names) if (!noClean.includes(n)) { lo = Math.max(lo, perFace[n][0]); hi = Math.min(hi, perFace[n][1]); }
  let count = names.length * STATES.length; const extra = [];
  for (const n of noClean) { const e = names.indexOf(n); [0, 1].forEach((k) => { map[n][`blink_${STATES[2 + k]}`] = count; extra.push([count++, k, e]); }); }
  const rowsOut = Math.ceil(count / cols); let out = atlas;
  if (rowsOut > rows) { out = document.createElement('canvas'); out.width = atlas.width; out.height = rowsOut * res; out.getContext('2d').drawImage(atlas, 0, 0); }
  const O = out.getContext('2d'); for (const [i, k, e] of extra) O.drawImage(gtC, k * res, e * res, res, res, (i % cols) * res, Math.floor(i / cols) * res, res, res);
  // tiles whose outermost pixel ring carries ink (they can bleed into a neighbour with linear filtering or mipmaps)
  const edgeInk = [];
  for (let i = 0; i < count; i++) { const d = px(O, (i % cols) * res, Math.floor(i / cols) * res); let hit = false;
    for (let k = 0; k < res && !hit; k++) for (const [x, y] of [[k, 0], [k, res - 1], [0, k], [res - 1, k]]) if (d[(y * res + x) * 4 + 3] > 0) { hit = true; break; }
    if (hit) edgeInk.push(i); }
  const an = analyticSplit(F, Object.fromEntries(Object.entries(FX).filter(([n]) => !noClean.includes(n))));
  const row = Math.round(an.v * res), ok = an.clean && row >= lo && row <= hi;
  const split = ok ? an.v : lo <= hi ? ((lo + hi) / 2) / res : an.v;
  return { atlas: out.toDataURL('image/png'), glbTile: one.toDataURL('image/png'), tile: res, cols, rows: rowsOut, width: out.width, height: out.height,
    states: STATES, map, talk: TALK, edgeInk, split: { v: +split.toFixed(4), from: ok ? 'profile' : lo <= hi ? 'measured' : 'profile (unverified)',
      noClean, ...(noClean.length ? { noCleanNote: 'no line splits these expressions (the eyes reach below the top of the mouth): when they blink while talking, show map[expression].blink_talk1 / blink_talk2 whole instead of compositing' } : {}),
      profile: { v: +an.v.toFixed(4), y: +an.y.toFixed(4), eyeBottomY: +an.eyeBottom.toFixed(4), mouthTopY: +an.mouthTop.toFixed(4), clean: an.clean, ...(noClean.length ? { without: noClean } : {}) },
      validRows: [lo, hi], perFace }, order: log };
}
