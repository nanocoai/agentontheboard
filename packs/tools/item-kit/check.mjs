#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Checks a pack's shop items (spec/docs/packs.md, "Items"): each item's files, its model's budgets and its anchor
// rules by slot, its moves (the nodes and materials they name are in the model), the icon (256 x 256, clear
// background), the card face (512 x 768), aura effects and pets. No dependencies, so CI runs it before any install.
// Exit code 1 when anything is wrong.
//   node packs/tools/item-kit/check.mjs [<pack dir>]        (default: packs/default)
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readPNG } from './lib/png.mjs';
import { readModel } from './lib/read-glb.mjs';

// Real-time budgets (spec/docs/packs.md): one per person for worn items, desk items and furniture, one per office
// for fixtures. A fixture with moving parts may have more primitives, because each moving part is a mesh of its own.
export const ITEM_BUDGETS = {
  item: { primitives: 8, triangles: 8000 },
  fixture: { primitives: 16, triangles: 40000 },
  movingFixture: { primitives: 24, triangles: 40000 },
  pictureSide: 1024,
};
export const AURA_FX = ['ring', 'sparkles', 'lightning', 'galaxy', 'hearts', 'code', 'flames', 'rainbow'];
// a smacker's hit (spec/docs/packs.md): what flies off, and the client's hit sounds
export const HIT = { debris: ['keys', 'feathers', 'crumbs', 'sparks', 'glass', 'water', 'bubbles'], sound: ['clack', 'squeak', 'crunch', 'boing', 'splat', 'clang', 'zap', 'thud'], grabs: ['keyboard'] };
export const HEAD = { centre: [0, -0.25, 0], radius: 0.25 }; // the reference head under a hat's anchor
export const DESK_PARTS = ['monitor', 'keyboard']; // standard parts of a desk that gear replaces or a desk set hides
// Worlds (spec/docs/packs.md "Themes" and "Sport gear"): the themes phase 1 knows, a shirt's patterns, the client's
// celebrations
export const THEMES = ['office', 'soccer', 'padel'];
export const SHIRT_PATTERNS = ['plain', 'stripes', 'hoops', 'sash', 'halves'];
export const CELEBRATIONS = ['knee-slide', 'airplane', 'backflip'];
export const SHELF = { width: 0.45, height: 0.6 }; // a trophy on the world's trophy shelf
const MM = 0.002; // 2 mm: how close "at the origin" must be

const r3 = (v) => +v.toFixed(3);
// the shortest distance from point p to the model's surface (m.tris)
export function distanceTo(m, p) {
  const T = m.tris, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let best = Infinity;
  for (let i = 0; i < T.length; i += 9) { // closest point on a triangle (Ericson, Real-Time Collision Detection 5.1.5)
    const a = [T[i], T[i + 1], T[i + 2]], b = [T[i + 3], T[i + 4], T[i + 5]], c = [T[i + 6], T[i + 7], T[i + 8]], ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
    const d1 = dot(ab, ap), d2 = dot(ac, ap); let q;
    if (d1 <= 0 && d2 <= 0) q = a;
    else { const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
      if (d3 >= 0 && d4 <= d3) q = b;
      else { const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); q = [a[0] + v * ab[0], a[1] + v * ab[1], a[2] + v * ab[2]]; }
        else { const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
          if (d6 >= 0 && d5 <= d6) q = c;
          else { const vb = d5 * d2 - d1 * d6;
            if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); q = [a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]]; }
            else { const va = d3 * d6 - d5 * d4;
              if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); q = [b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])]; }
              else { const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; q = [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]; } } } } } }
    const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < best) best = d;
  }
  return best;
}
// the heights where a vertical line at (x, z) meets the model's surface (m.tris)
export function heightsAt(m, x, z) {
  const T = m.tris, out = [];
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i], az = T[i + 2], bx = T[i + 3], bz = T[i + 5], cx = T[i + 6], cz = T[i + 8];
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-12) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v;
    if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
    out.push(u * T[i + 1] + v * T[i + 4] + w * T[i + 7]);
  }
  return out.sort((a, b) => a - b);
}
const isFixture = (item) => item.kind === 'office';

// the model of an item against its slot's rules; m from readModel()
export function modelRules(item, m) {
  const P = [], W = [], b = m.bounds, [x0, y0, z0] = b.min, [x1, y1, z1] = b.max, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, pts = m.points;
  const moves = Array.isArray(item.motion) && item.motion.length > 0;
  const budget = isFixture(item) ? (moves ? ITEM_BUDGETS.movingFixture : ITEM_BUDGETS.fixture) : ITEM_BUDGETS.item;
  if (m.primitives > budget.primitives) P.push(`${m.primitives} mesh primitives, over the budget of ${budget.primitives}`);
  if (m.triangles > budget.triangles) P.push(`${m.triangles} triangles, over the budget of ${budget.triangles}`);
  if (m.skins || m.animations) P.push('a model has no skin and no animation clips (its motion moves its parts)');
  if (!m.normalsOk) P.push('every primitive needs unit normals');
  for (const im of m.images) if (Math.max(im.width || 0, im.height || 0) > ITEM_BUDGETS.pictureSide) P.push(`picture ${im.name}: over ${ITEM_BUDGETS.pictureSide} px`);
  const near = (fn) => { for (let i = 0; i < pts.length; i += 3) if (fn(pts[i], pts[i + 1], pts[i + 2])) return true; return false; };
  const centredX = () => { if (Math.abs(cx) > 0.01) P.push(`the anchor must be in the middle: the model's middle is ${r3(cx)} m off in x`); };
  const onFloor = (what) => { if (Math.abs(y0) > MM) P.push(`the lowest point must be at y = 0 (${what}), it is at ${r3(y0)} m`); };
  const slot = item.slot, kind = item.kind;
  if (slot === 'hat') {
    centredX();
    // it rests on the head: something above the top of the head (a band goes round it instead: something on the head's
    // side), nothing deep inside the reference head
    if (item.band) { if (!near((x, y, z) => y < -0.02 && y > -0.2 && Math.abs(Math.hypot(x, y - HEAD.centre[1], z) - HEAD.radius) < 0.03)) P.push('a band goes round the head: nothing lies on the reference head below the top'); }
    else if (!near((x, y, z) => Math.hypot(x, z) < 0.12 && y > -0.03)) P.push('nothing rests on the top of the head (around the origin)');
    let deep = 0; for (let i = 0; i < pts.length; i += 3) { const d = Math.hypot(pts[i] - HEAD.centre[0], pts[i + 1] - HEAD.centre[1], pts[i + 2] - HEAD.centre[2]); deep = Math.max(deep, HEAD.radius - d); }
    if (deep > 0.015) P.push(`${r3(deep)} m inside the reference head (a 0.5 m head under the origin): it must rest on it`);
    if (y0 < -0.42) P.push(`it reaches ${r3(y0)} m below the top of the head`);
    if (x1 - x0 > 0.9) P.push(`${r3(x1 - x0)} m wide: too wide for a 0.5 m head`);
  } else if (slot === 'back') {
    centredX();
    if (z1 > 0.03) P.push(`the item must go out behind (to -Z): it reaches ${r3(z1)} m in front of the back`);
    if (z1 < -0.04) P.push(`the item must touch the back (z = 0): its front is at ${r3(z1)} m`);
  } else if (slot === 'smack') {
    const grip = distanceTo(m, [0, 0, 0]); if (grip > 0.035) P.push(`no handle at the grip: the model is ${r3(grip)} m from the origin`);
    if (y1 < 0.15) P.push(`the striking end must be up: the top is at ${r3(y1)} m`);
    if (y0 < -0.25) P.push(`the handle goes ${r3(-y0)} m below the grip (at most 0.25)`);
    const w = item.stats && item.stats.weight, len = item.stats && item.stats.length;
    if (!Number.isInteger(w) || w < 1 || w > 5) P.push('stats.weight must be a whole number from 1 to 5');
    if (len != null && !(len >= 0.2 && len <= 1.6)) P.push(`stats.length ${len} must be 0.2 to 1.6 m (the grip to the striking end, as swung)`);
    else if (len != null && len > (y1 + 0.05) * 1.15) P.push(`stats.length ${len} m reaches past the model's striking end (${r3(y1 * 1.15)} m as swung, 1.15 x)`);
  } else if (slot === 'feet') { // the shoe for the foot at +X: the origin on the floor under the ankle, the toes to +Z
    onFloor('the sole on the floor');
    if (Math.abs(cx) > 0.025) P.push(`the ankle must be over the middle of the sole: the model's middle is ${r3(cx)} m off in x`);
    if (cz < -0.01 || cz > 0.1) P.push(`the toes go to +Z: the model's middle is ${r3(cz)} m from the ankle in z (0 to 0.1)`);
    if (z1 - z0 < 0.18 || z1 - z0 > 0.34) P.push(`${r3(z1 - z0)} m long: a shoe for the default cast is 0.18 to 0.34 m long`);
    if (x1 - x0 > 0.24) P.push(`${r3(x1 - x0)} m wide, over 0.24 m for a shoe`);
    if (y1 > 0.3) P.push(`${r3(y1)} m tall, over 0.3 m for a shoe`);
  } else if (slot === 'hands') { // the glove or band for the hand at +X: the origin in the middle of the hand, the forearm to -X
    if (distanceTo(m, [0, 0, 0]) > 0.12) P.push('nothing near the hand (the origin)');
    if (x1 > 0.15) P.push(`it reaches ${r3(x1)} m past the hand's middle (at most 0.15): the forearm is at -X`);
    if (Math.max(x1 - x0, y1 - y0, z1 - z0) > 0.36) P.push('over 0.36 m: too big for a hand');
  } else if (slot === 'neck') { // round the body at the origin's height (a body 0.66 m across), ends that hang down
    centredX();
    let inside = 0; for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i + 1]) < 0.05 && Math.hypot(pts[i] / 1.08, pts[i + 2]) < 0.3) inside++;
    if (inside) P.push('it goes through the body: nothing within 0.3 m of the middle at the origin\'s height');
    if (!(y0 < 0 && y1 > 0)) P.push(`the origin must be at its height (it spans ${r3(y0)} to ${r3(y1)} m in y)`);
    if (x1 - x0 > 1.0) P.push(`${r3(x1 - x0)} m wide, over 1 m`);
  } else if (slot === 'shirt') { // the shop's picture of a shirt (the client draws the shirt on the person from `shirt`)
    centredX(); onFloor('the hem');
    if (x1 - x0 > 1.2 || y1 > 0.9) P.push('a shirt for the default cast is at most 1.2 m across with its sleeves and 0.9 m tall');
  } else if (slot === 'racket') { // a padel racket: the grip's end at the origin, the head up, the face to +Z
    if (distanceTo(m, [0, 0, 0]) > 0.02) P.push('the end of the grip must be at the origin');
    centredX();
    if (y0 < -0.01) P.push(`the racket goes ${r3(-y0)} m below the end of its grip`);
    if (y1 < 0.4 || y1 > 0.5) P.push(`${r3(y1)} m long: a padel racket is 0.4 to 0.5 m long (the head up, +Y)`);
    if (x1 - x0 > 0.3) P.push(`${r3(x1 - x0)} m wide, over 0.3 m for a racket's head`);
    if (z1 - z0 > 0.08) P.push(`${r3(z1 - z0)} m thick, over 0.08 m: the face is to +Z`);
  } else if (kind === 'desk') {
    onFloor('it stands on its bottom'); centredX();
    if (Math.abs(cz) > 0.01) P.push(`the anchor must be in the middle: the model's middle is ${r3(cz)} m off in z`);
    if (item.place === 'shelf') { // a trophy on the world's trophy shelf
      if (x1 - x0 > SHELF.width + 1e-3) P.push(`${r3(x1 - x0)} m wide, over ${SHELF.width} m for the trophy shelf`);
      if (y1 > SHELF.height + 1e-3) P.push(`${r3(y1)} m tall, over ${SHELF.height} m for the trophy shelf`);
    } else {
      if (item.replaces != null && !DESK_PARTS.includes(item.replaces)) P.push(`replaces "${item.replaces}" must be one of ${DESK_PARTS.join(', ')}`);
      if ((item.place || 'desk') === 'desk') {
        const gear = item.replaces != null, maxW = gear ? 1.2 : 0.45; // gear stands in place of the monitor or keyboard
        if (x1 - x0 > maxW + 1e-3) P.push(`${r3(x1 - x0)} m wide, over ${maxW} m for a desk item${gear ? ' (gear)' : ''}`);
      } else if (y1 > 1.2 + 1e-3) P.push(`${r3(y1)} m tall, over 1.2 m for a floor item`);
    }
  } else if (slot === 'deskset') {
    onFloor('the desk stands on the floor'); centredX();
    if (Math.abs(cz) > 0.03) P.push(`the anchor must be the middle of the desk: the model's middle is ${r3(cz)} m off in z`);
    const top = item.top ?? 0.78; // desk items stand on the top: something must be there, nothing much above it but the parts it brings
    if (typeof top !== 'number' || top < 0.5 || top > 1.3) P.push('top must be the height of the desk top in metres (0.5 to 1.3)');
    else if (![-0.5, 0, 0.5].every((x) => heightsAt(m, x, 0).some((y) => Math.abs(y - top) < 0.006))) P.push(`no desk top at y = ${top} m (top) across the middle`);
    for (const h of item.hides || []) if (!DESK_PARTS.includes(h)) P.push(`hides "${h}" must be among ${DESK_PARTS.join(', ')}`);
    if (item.floor_x != null && !(typeof item.floor_x === 'number' && item.floor_x >= (x1 - x0) / 2)) P.push(`floor_x must be a number of metres at least half the desk's width (${r3((x1 - x0) / 2)})`);
  } else if (slot === 'chair') {
    onFloor('the chair stands on the floor'); centredX();
    if (!heightsAt(m, 0, 0).some((y) => y > 0.3 && y < 0.75)) P.push('no seat above the origin (0.3 to 0.75 m up)');
  } else if (kind === 'office') {
    if (typeof item.fixture !== 'string' || !item.fixture) P.push('an office item names its place in the layout (fixture)');
    centredX();
    if (item.hangs) { // it hangs in the air: the origin is the point the layout names (a disco ball's middle)
      if (!(y0 < 0 && y1 > 0)) P.push(`a hanging item's origin must be inside it (it spans ${r3(y0)} to ${r3(y1)} m in y)`);
      if (Math.abs(cz) > 0.01) P.push(`a hanging item's anchor must be in the middle: the model's middle is ${r3(cz)} m off in z`);
    } else {
      onFloor('the bottom of its back face');
      if (Math.abs(z0) > MM) P.push(`the back face must be at z = 0, the model's back is at ${r3(z0)} m`);
    }
    if (item.board != null) { // a donor list on the front: inside the model's width and height, just in front of a face
      const p = item.board.position, lines = item.board.lines;
      if (!Array.isArray(p) || p.length !== 3 || !p.every((v) => typeof v === 'number')) P.push('board.position must be [x, y, z] in metres');
      else if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1 || p[2] < z0 || p[2] > z1 + 0.05) P.push(`board.position ${JSON.stringify(p)} is outside the model`);
      if (lines != null && (!Number.isInteger(lines) || lines < 1 || lines > 20)) P.push('board.lines must be a whole number from 1 to 20');
    }
  } else W.push('no anchor rule for this kind of item');
  return { problems: P, warnings: W };
}

// Moves (spec/docs/packs.md "Moving parts"): what a move may change, its waves and bounds
export const MOTION = {
  nodeProps: ['rotation.x', 'rotation.y', 'rotation.z', 'position.x', 'position.y', 'position.z', 'scale', 'scale.x', 'scale.y', 'scale.z'],
  materialProps: ['glow', 'hue', 'colour_hue', 'brightness', 'alpha'],
  waves: ['sine', 'half', 'saw', 'square', 'line'],
  fields: ['node', 'material', 'prop', 'wave', 'base', 'amp', 'freq', 'phase', 'power', 'threshold'],
  max: 64, maxFreq: 60,
};
// A moving part's name: plain, and not one that a client's scene importer reads as an order. Godot's importer reads a
// name that ends in one of these (after a '-' or '_', with any number after it) as an order: a collision shape, no
// import, a vehicle wheel, ...; the part would not come in as a plain node.
export const PART_NAME = /^[a-z][a-z0-9_]*$/;
export const IMPORT_ORDERS = ['noimp', 'col', 'convcol', 'colonly', 'convcolonly', 'rigid', 'occ', 'occonly', 'navmesh', 'vehicle', 'wheel'];
export function importOrder(name) {
  const w = String(name).replace(/[\d_\s]+$/, '').toLowerCase();
  return IMPORT_ORDERS.find((o) => w.includes('$' + o) || w.endsWith('-' + o) || w.endsWith('_' + o)) || null;
}
const moves = (item) => item.kind === 'desk' || item.kind === 'office' || item.kind === 'collectible' || ['deskset', 'chair', 'hat', 'back', 'neck'].includes(item.slot);

// an item's motion against its model; m from readModel() (null: no model)
export function motionRules(item, m) {
  const P = [], W = [], list = item.motion, num = (v) => typeof v === 'number' && Number.isFinite(v);
  if (list == null) return { problems: P, warnings: W };
  if (!Array.isArray(list)) return { problems: ['motion must be a list of moves'], warnings: W };
  if (!moves(item)) P.push('only hats, back items, desk items, desk sets, chairs, card figures and office items move');
  if (!m) P.push('motion needs a model');
  if (list.length > MOTION.max) P.push(`${list.length} moves, at most ${MOTION.max}`);
  list.forEach((mv, i) => {
    const at = `motion[${i}]`;
    if (!mv || typeof mv !== 'object' || Array.isArray(mv)) { P.push(`${at} must be an object`); return; }
    for (const key of Object.keys(mv)) if (!MOTION.fields.includes(key)) P.push(`${at}.${key} is not a field of a move`);
    const isNode = mv.node != null, isMat = mv.material != null;
    if (isNode === isMat) { P.push(`${at} must name a node or a material (one of the two)`); return; }
    if (isNode) {
      if (typeof mv.node !== 'string' || (m && !m.nodeNames.includes(mv.node))) P.push(`${at}: no node "${mv.node}" in the model`);
      else if (!PART_NAME.test(mv.node) || importOrder(mv.node)) P.push(`${at}: the node's name "${mv.node}" must match ${PART_NAME} and not end in an import order (${IMPORT_ORDERS.map((o) => '_' + o).join(', ')})`);
      if (!MOTION.nodeProps.includes(mv.prop)) P.push(`${at}.prop "${mv.prop}" must be one of ${MOTION.nodeProps.join(', ')}`);
    } else {
      if (typeof mv.material !== 'string' || (m && !m.materials.includes(mv.material))) P.push(`${at}: no material "${mv.material}" in the model`);
      else if (m && (mv.prop === 'glow' || mv.prop === 'hue') && !m.emissive[mv.material]) W.push(`${at}: material ${mv.material} does not glow, so its ${mv.prop} shows nothing`);
      if (!MOTION.materialProps.includes(mv.prop)) P.push(`${at}.prop "${mv.prop}" must be one of ${MOTION.materialProps.join(', ')}`);
    }
    if (!MOTION.waves.includes(mv.wave)) P.push(`${at}.wave "${mv.wave}" must be one of ${MOTION.waves.join(', ')}`);
    if (!num(mv.freq) || Math.abs(mv.freq) > MOTION.maxFreq) P.push(`${at}.freq must be a number from -${MOTION.maxFreq} to ${MOTION.maxFreq} (radians a second)`);
    for (const k of ['base', 'amp', 'phase']) if (mv[k] != null && !num(mv[k])) P.push(`${at}.${k} must be a number`);
    if (mv.power != null && !(num(mv.power) && mv.power >= 1 && mv.power <= 8)) P.push(`${at}.power must be a number from 1 to 8`);
    if (mv.threshold != null && !(num(mv.threshold) && mv.threshold >= -1 && mv.threshold <= 1)) P.push(`${at}.threshold must be a number from -1 to 1`);
  });
  return { problems: P, warnings: W };
}

// a PNG: size, and (icons) a clear background at the edges
export function pictureRules(file, w, h, clearEdges) {
  const P = [];
  let png; try { png = readPNG(file, { pixels: clearEdges }); } catch (e) { return [`${e.message}`]; }
  if (png.width !== w || png.height !== h) P.push(`${png.width} x ${png.height}, must be ${w} x ${h}`);
  if (clearEdges) {
    if (!png.alpha) P.push('no alpha channel: the background must be clear');
    else if (png.rgba) {
      const A = (x, y) => png.rgba[(y * png.width + x) * 4 + 3];
      let edge = 0, hit = 0;
      for (let x = 0; x < png.width; x++) for (const y of [0, 1, png.height - 2, png.height - 1]) { edge++; if (A(x, y) > 8) hit++; }
      for (let y = 2; y < png.height - 2; y++) for (const x of [0, 1, png.width - 2, png.width - 1]) { edge++; if (A(x, y) > 8) hit++; }
      for (const [x, y] of [[0, 0], [png.width - 1, 0], [0, png.height - 1], [png.width - 1, png.height - 1]]) if (A(x, y) > 0) { P.push('the corners must be clear'); break; }
      if (hit / edge > 0.05) P.push(`${Math.round((100 * hit) / edge)}% of the edge is not clear: leave a clear margin`);
      let solid = 0; for (let i = 3; i < png.rgba.length; i += 4) if (png.rgba[i] > 128) solid++;
      if (solid < png.width * png.height * 0.04) P.push('almost empty: the item must fill the icon');
    }
  }
  return P;
}

// one item of pack.json; pack: the whole pack.json (for pets); returns { id, problems, warnings, model }
export function checkItem(dir, item, pack) {
  const out = { id: item.id, problems: [], warnings: [], model: null }, P = (m) => out.problems.push(m);
  const file = (rel, what) => { if (typeof rel !== 'string' || !rel) { P(`no ${what}`); return null; } const f = join(dir, rel); if (!existsSync(f)) { P(`${what} ${rel} is missing`); return null; } return f; };
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(item.id || '')) P(`id "${item.id}" must match ^[a-z0-9][a-z0-9_-]*$`);
  if (!item.name) P('no name');
  const icon = file(item.icon, 'icon'); if (icon) for (const p of pictureRules(icon, 256, 256, true)) P('icon: ' + p);
  const needsModel = (item.kind === 'wearable' && item.slot !== 'aura') || item.kind === 'desk' || item.kind === 'office' || item.slot === 'deskset' || item.slot === 'chair' || item.slot === 'racket';
  if (item.themes != null) { // the worlds it is for (spec/docs/packs.md "Themes")
    if (!Array.isArray(item.themes) || !item.themes.length || !item.themes.every((t) => typeof t === 'string' && /^[a-z][a-z0-9_-]*$/.test(t))) P('themes must be a list of theme ids (office, soccer, padel)');
    else for (const t of item.themes) if (!THEMES.includes(t)) out.warnings.push(`theme "${t}" is not one the apps know yet (${THEMES.join(', ')})`);
  }
  if (item.slot === 'shirt') { // how the client draws it on the person
    const sh = item.shirt;
    if (!sh || typeof sh !== 'object') P('a shirt says how it looks: shirt { pattern, colours, number }');
    else {
      if (!SHIRT_PATTERNS.includes(sh.pattern)) P(`shirt.pattern "${sh.pattern}" must be one of ${SHIRT_PATTERNS.join(', ')}`);
      if (!Array.isArray(sh.colours) || sh.colours.length < 2 || sh.colours.length > 3 || !sh.colours.every((c) => /^#[0-9a-fA-F]{6}$/.test(c))) P('shirt.colours must be 2 or 3 colours "#rrggbb" (the main one, the second, the number\'s)');
      if (!Number.isInteger(sh.number) || sh.number < 0 || sh.number > 99) P('shirt.number must be a whole number from 0 to 99');
    }
  }
  if (item.kind === 'emote') {
    if (item.slot !== 'celebration') P('a celebration has slot "celebration"');
    if (!CELEBRATIONS.includes(item.act)) P(`act "${item.act}" must be one of the apps' celebrations (${CELEBRATIONS.join(', ')})`);
  }
  if (item.keeper != null && (item.slot !== 'hands' || typeof item.keeper !== 'boolean')) P('keeper: true is for gloves (slot hands)');
  if (item.band != null && (item.slot !== 'hat' || typeof item.band !== 'boolean')) P('band: true is for a hat that goes round the head');
  if (item.place === 'shelf' && item.kind !== 'desk') P('a trophy for the shelf is kind desk, place shelf');
  if (needsModel) {
    const f = file(item.model, 'model');
    if (f) {
      try {
        const m = readModel(f); out.model = m; out.problems.push(...m.problems);
        const r = modelRules(item, m); out.problems.push(...r.problems); out.warnings.push(...r.warnings);
      } catch (e) { P(`model: ${e.message}`); }
    }
  } else if (item.model) out.warnings.push('this kind of item needs no model');
  if (item.motion != null) {
    let m = out.model;
    if (!m && typeof item.model === 'string' && existsSync(join(dir, item.model))) { try { m = readModel(join(dir, item.model)); } catch { m = null; } }
    const r = motionRules(item, m); out.problems.push(...r.problems); out.warnings.push(...r.warnings);
  }
  if (item.slot === 'aura') {
    if (!AURA_FX.includes(item.fx)) P(`fx "${item.fx}" must be one of ${AURA_FX.join(', ')}`);
    if (!/^#[0-9a-fA-F]{6}$/.test(item.colour || '')) P('an aura needs colour "#rrggbb"');
  }
  if (item.hit != null) {
    const h = item.hit;
    if (item.slot !== 'smack') P('only a smacker has a hit');
    else if (typeof h !== 'object' || Array.isArray(h)) P('hit must be an object');
    else {
      for (const k of Object.keys(h)) if (!['word', 'debris', 'stars', 'sound', 'grabs'].includes(k)) P(`hit.${k} is not a hit field (word, debris, stars, sound, grabs)`);
      if (h.word != null && (typeof h.word !== 'string' || !h.word || h.word.length > 16)) P('hit.word must be 1 to 16 characters');
      for (const k of ['debris', 'sound', 'grabs']) if (h[k] != null && !HIT[k].includes(h[k])) P(`hit.${k} "${h[k]}" must be one of ${HIT[k].join(', ')}`);
      if (h.stars != null && !(Number.isInteger(h.stars) && h.stars >= 1 && h.stars <= 9)) P('hit.stars must be a whole number from 1 to 9');
    }
  }
  if (item.kind === 'collectible') { const f = file(item.card, 'card'); if (f) for (const p of pictureRules(f, 512, 768, false)) P('card: ' + p); }
  if (item.kind === 'pet') {
    const c = (pack.cast || []).find((x) => x.id === item.pet);
    if (!c) P(`pet "${item.pet}" is not in the cast`); else if (c.kind !== 'pet') P(`cast ${item.pet} is not of kind pet`);
    if (item.slot !== 'pet') P('a pet item has slot "pet"');
  }
  if (item.tab && pack.tabs && !pack.tabs.some((t) => t.id === item.tab)) P(`tab "${item.tab}" is not in tabs`);
  return out;
}

export function checkPack(dir) {
  const pack = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8')), items = pack.items || [], seen = new Set(), results = [];
  for (const it of items) { const r = checkItem(dir, it, pack); if (seen.has(it.id)) r.problems.push('two items with this id'); seen.add(it.id); results.push(r); }
  return { pack, results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = resolve(process.argv[2] || join(fileURLToPath(new URL('../../default/', import.meta.url))));
  const { results } = checkPack(dir); let bad = 0;
  for (const r of results) {
    const m = r.model, size = m ? `  (${m.triangles} triangles, ${m.primitives} primitives, ${(m.bytes / 1024).toFixed(0)} KB)` : '';
    console.log(`${r.id}: ${r.problems.length ? 'PROBLEMS' : 'ok'}${size}`);
    for (const p of r.problems) console.log('  problem: ' + p); for (const w of r.warnings) console.log('  note: ' + w);
    if (r.problems.length) bad++;
  }
  console.log(`${results.length} items checked, ${bad} with problems`);
  process.exit(bad || !results.length ? 1 : 0);
}
