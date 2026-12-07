// SPDX-License-Identifier: Apache-2.0
// The monitor and keyboard a desk set brings (it hides the standard desk's). They stand where the standard ones
// stand, so the desk's spots for shop items stay free: in a desk set's frame (+Z towards the person) the keyboard is
// in front of the middle and the monitor to the right of it, turned towards the person.
export const KEYBOARD_AT = [0.04, 0.24];
export const MONITOR_AT = [0.5, -0.12];

// A monitor on a foot, or on an arm clamped to the back edge (o.arm). M: { body, face, code, stand }
export function monitor(k, THREE, M, o = {}) {
  const [x, z] = o.at || MONITOR_AT, top = o.top ?? 0.78, yaw = o.yaw ?? -0.38, W = o.w ?? 0.78, H = o.h ?? 0.46, cy = o.cy ?? 0.5, rnd = k.rng(o.seed ?? 7);
  const parts = [];
  parts.push([M.body, k.box([W, H, 0.032], { r: 0.014, seg: 2, at: [0, cy, 0] })]);
  parts.push([M.body, k.box([W * 0.5, H * 0.46, 0.05], { r: 0.02, seg: 2, at: [0, cy, -0.03] })]); // the back
  parts.push([M.face, k.box([W - 0.03, H - 0.03, 0.002], { at: [0, cy, 0.0165] })]);
  // a dark editor: a tab bar, then indented lines of code
  parts.push([M.code, k.box([0.12, 0.012, 0.002], { at: [-W / 2 + 0.085, cy + H / 2 - 0.035, 0.0175] })]);
  let indent = 0;
  for (let i = 0; i < 13; i++) {
    const y = cy + H / 2 - 0.07 - i * 0.026; if (rnd() < 0.12) { indent = Math.max(0, indent - 1); continue; }
    let lx = -W / 2 + 0.04 + indent * 0.03; const n = 1 + Math.floor(rnd() * 3);
    for (let t = 0; t < n; t++) { const w = 0.03 + rnd() * 0.11; if (lx + w > W / 2 - 0.04) break; parts.push([M.code, k.box([w, 0.011, 0.002], { at: [lx + w / 2, y, 0.0175] })]); lx += w + 0.016; }
    if (rnd() < 0.3) indent = Math.min(3, indent + 1);
  }
  if (o.arm) { // an arm from a clamp at the back edge
    const back = o.arm.back; // the clamp's z (in the monitor's own frame after the turn it is behind the screen)
    parts.push([M.stand, k.box([0.07, 0.05, 0.08], { r: 0.01, at: [0, 0.025, back] })]);
    parts.push([M.stand, k.cyl(0.018, cy, { seg: 16, at: [0, cy / 2, back] })]);
    parts.push([M.stand, k.sweep([[0, cy - 0.04, back], [0, cy - 0.01, (back - 0.06) / 2], [0, cy, -0.06]], 0.016, { seg: 10, radial: 8 })]);
  } else { // a neck on a flat foot
    parts.push([M.stand, k.cyl(0.13, 0.012, { seg: 28, scale: [1, 1, 0.72], at: [0, 0.006, -0.03] })]);
    parts.push([M.stand, k.box([0.06, cy - H * 0.2, 0.024], { r: 0.008, at: [0, (cy - H * 0.2) / 2 + 0.01, -0.05] })]);
  }
  for (const [m, g] of parts) { g.rotateY(yaw); g.translate(x, top, z); k.add(m, g, { crease: 40 }); }
}

// A low keyboard: a slim case and a grid of keys. M: { case, keys }
export function keyboard(k, THREE, M, o = {}) {
  const [x, z] = o.at || KEYBOARD_AT, top = o.top ?? 0.78, P = 0.029, rows = [14, 14, 13, 12];
  k.add(M.case, k.box([0.45, 0.016, 0.155], { r: 0.006, seg: 1, at: [x, top + 0.008, z] }), { crease: 40 });
  rows.forEach((n, r) => {
    const kz = z - 0.054 + r * P;
    for (let i = 0; i < n; i++) k.add(M.keys, k.box([P - 0.006, 0.008, P - 0.006], { at: [x - ((n - 1) * P) / 2 + i * P, top + 0.019, kz] }));
  });
  k.add(M.keys, k.box([0.17, 0.008, P - 0.006], { at: [x, top + 0.019, z - 0.054 + 4 * P] })); // the space bar
}
