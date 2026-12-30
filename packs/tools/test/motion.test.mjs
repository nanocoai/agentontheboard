// SPDX-License-Identifier: Apache-2.0
// Moving parts (spec/docs/packs.md "Moving parts"): the item kit's rules for an item's motion, the budget of a fixture
// that moves, and the default pack's moving items in their GLBs. No dependencies: node --test packs/tools/test/
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ITEM_BUDGETS, MOTION, checkPack, importOrder, modelRules, motionRules } from '../item-kit/check.mjs';
import { readModel } from '../item-kit/lib/read-glb.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), PACK = join(ROOT, 'packs', 'default');
const pack = JSON.parse(readFileSync(join(PACK, 'pack.json'), 'utf8'));

// what motionRules reads of a model (readModel gives more)
const model = (o = {}) => ({ nodeNames: ['lamp', 'blob', 'arm'], materials: ['wax', 'base'], emissive: { wax: true, base: false }, ...o });
const desk = (motion) => ({ id: 'lamp', kind: 'desk', place: 'desk', motion });
const problems = (item, m = model()) => motionRules(item, m).problems;
const arm = { node: 'arm', prop: 'rotation.x', wave: 'sine', freq: 1 };

test('a move names a node or a material of the model, one of the two', () => {
  assert.deepEqual(problems(desk([{ node: 'blob', prop: 'position.y', wave: 'sine', amp: 0.03, freq: 0.5 }])), []);
  assert.deepEqual(problems(desk([{ material: 'wax', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1 }])), []);
  assert.match(problems(desk([{ node: 'nope', prop: 'rotation.y', wave: 'line', freq: 1 }])).join(), /no node "nope"/);
  assert.match(problems(desk([{ material: 'nope', prop: 'glow', wave: 'sine', freq: 1 }])).join(), /no material "nope"/);
  assert.match(problems(desk([{ node: 'blob', material: 'wax', prop: 'glow', wave: 'sine', freq: 1 }])).join(), /one of the two/);
  assert.match(problems(desk([{ prop: 'glow', wave: 'sine', freq: 1 }])).join(), /one of the two/);
  assert.match(problems(desk(['spin'])).join(), /must be an object/);
});

test('a node moves by rotation, position and scale; a material by glow, hue, colour_hue, brightness and alpha', () => {
  for (const prop of MOTION.nodeProps) assert.deepEqual(problems(desk([{ ...arm, prop }])), [], prop);
  for (const prop of MOTION.materialProps) assert.deepEqual(problems(desk([{ material: 'wax', prop, wave: 'sine', freq: 1 }])), [], prop);
  assert.match(problems(desk([{ ...arm, prop: 'glow' }])).join(), /prop "glow" must be one of rotation/);
  assert.match(problems(desk([{ material: 'wax', prop: 'rotation.y', wave: 'sine', freq: 1 }])).join(), /prop "rotation.y" must be one of glow/);
});

test('waves and their numbers: freq within 60 radians a second, power 1 to 8, threshold -1 to 1, no other fields', () => {
  const p = (mv) => problems(desk([{ ...arm, ...mv }]));
  for (const wave of MOTION.waves) assert.deepEqual(p({ wave }), [], wave);
  assert.match(p({ wave: 'bounce' }).join(), /wave "bounce"/);
  assert.match(p({ freq: undefined }).join(), /freq must be a number/);
  assert.match(p({ freq: 61 }).join(), /freq must be a number from -60 to 60/);
  assert.deepEqual(p({ freq: -60 }), []);
  assert.match(p({ amp: 'big' }).join(), /amp must be a number/);
  assert.match(p({ wave: 'half', power: 9 }).join(), /power must be a number from 1 to 8/);
  assert.match(p({ wave: 'square', threshold: 2 }).join(), /threshold must be a number from -1 to 1/);
  assert.match(p({ speed: 2 }).join(), /speed is not a field of a move/);
});

test('which items move, how many moves, and the warning for a light that does not glow', () => {
  for (const item of [desk([arm]), { kind: 'office', motion: [arm] }, { kind: 'collectible', motion: [arm] },
    { kind: 'other', slot: 'chair', motion: [arm] }, { kind: 'other', slot: 'deskset', motion: [arm] },
    { kind: 'wearable', slot: 'hat', motion: [arm] }, { kind: 'wearable', slot: 'back', motion: [arm] }]) assert.deepEqual(problems(item), [], JSON.stringify(item));
  for (const slot of ['outfit', 'smack', 'aura']) assert.match(problems({ kind: 'wearable', slot, motion: [arm] }).join(), /only hats, back items, desk items/, slot);
  assert.match(problems(desk(Array(65).fill(arm))).join(), /65 moves, at most 64/);
  assert.deepEqual(problems(desk(Array(64).fill(arm))), []);
  assert.match(problems(desk([arm]), null).join(), /motion needs a model/);
  assert.match(problems(desk({})).join(), /must be a list/);
  assert.equal(motionRules(desk([{ material: 'base', prop: 'glow', wave: 'sine', freq: 1 }]), model()).warnings.length, 1);
  assert.deepEqual(motionRules(desk([{ material: 'base', prop: 'brightness', wave: 'sine', freq: 1 }]), model()).warnings, []);
  assert.deepEqual(motionRules({ kind: 'wearable', slot: 'hat' }, null), { problems: [], warnings: [] }, 'no motion, no rules');
});

test("a moving node's name is plain, and not one a scene importer reads as an order", () => {
  for (const name of ['blob_col', 'arm-col', 'front_wheel', 'lid_noimp', 'pane_occ2', 'base_rigid_', 'hull_convcol']) assert.ok(importOrder(name), name);
  for (const name of ['pool', 'blob_big', 'school_a', 'protocol', 'colour', 'wheelbase', 'ball']) assert.equal(importOrder(name), null, name);
  const m = model({ nodeNames: ['blob_col', 'Blob'] });
  assert.match(problems(desk([{ node: 'blob_col', prop: 'scale', wave: 'sine', freq: 1 }]), m).join(), /import order/);
  assert.match(problems(desk([{ node: 'Blob', prop: 'scale', wave: 'sine', freq: 1 }]), m).join(), /must match/);
});

test('budgets: an office fixture with moving parts may have 24 primitives, one without 16, a desk item 8', () => {
  assert.equal(ITEM_BUDGETS.movingFixture.primitives, 24);
  // a 1 m box with its back on z = 0 and its bottom on the floor: only the budget can be a problem
  const box = (primitives) => ({ primitives, triangles: 12, bounds: { min: [-0.5, 0, 0], max: [0.5, 1, 1] }, points: new Float64Array([-0.5, 0, 0, 0.5, 1, 1]),
    tris: new Float64Array(9), images: [], normalsOk: true, skins: 0, animations: 0 });
  const over = (item, n) => modelRules(item, box(n)).problems.filter((p) => p.includes('mesh primitives'));
  const fixture = { kind: 'office', fixture: 'aquarium' };
  assert.deepEqual(over(fixture, 16), []);
  assert.equal(over(fixture, 17).length, 1);
  assert.deepEqual(over({ ...fixture, motion: [arm] }, 24), []);
  assert.match(over({ ...fixture, motion: [arm] }, 25).join(), /over the budget of 24/);
  assert.match(over({ ...fixture, motion: [] }, 17).join(), /over the budget of 16/, 'an empty motion is no motion');
  assert.match(over(desk([arm]), 9).join(), /over the budget of 8/, 'a desk item that moves keeps 8');
});

const MOVING = ['arcade', 'ball-chair', 'battlestation', 'big-desk', 'cockpit-desk', 'egg-chair', 'espresso', 'fish-tank', 'flag-pole', 'gaming-pc', 'globe', 'halo', 'jukebox', 'keyboard', 'lava-lamp',
  'lucky-cat', 'neon-sign', 'newtons-cradle', 'propeller-cap', 'standing-desk', 'terrarium', 'three-screens', 'throne', 'treehouse-desk', 'upgrade-aquarium', 'upgrade-arcade-corner',
  'upgrade-disco', 'upgrade-lounge', 'upgrade-skyline', 'upgrade-snack-bar', 'vending-machine', 'vr-headset'];

test("the default pack's moving items: each part a node of its own under the item's node, materials that glow, no clips", () => {
  const moving = pack.items.filter((i) => i.motion);
  assert.deepEqual(moving.map((i) => i.id).sort(), MOVING);
  for (const item of moving) {
    const m = readModel(join(PACK, item.model)), J = m.json;
    assert.equal(m.animations, 0, `${item.id}: no animation clips`);
    assert.equal(m.skins, 0, `${item.id}: no skin`);
    assert.equal(new Set(m.materials).size, m.materials.length, `${item.id}: each material once, shared by the still model and the parts`);
    const top = J.nodes[J.scenes[J.scene ?? 0].nodes[0]], parts = (top.children || []).map((c) => J.nodes[c].name);
    assert.equal(top.name, item.id);
    for (const mv of item.motion) {
      if (mv.node) assert.ok(parts.includes(mv.node), `${item.id}: ${mv.node} is a part under the item's node`);
      else if (mv.prop === 'glow' || mv.prop === 'hue') assert.ok(m.emissive[mv.material], `${item.id}: ${mv.material} glows`);
      else assert.ok(m.materials.includes(mv.material), `${item.id}: ${mv.material}`);
    }
  }
  const { results } = checkPack(PACK), ids = new Set(MOVING);
  assert.deepEqual(results.filter((r) => ids.has(r.id)).flatMap((r) => r.warnings.filter((w) => w.startsWith('motion')).map((w) => `${r.id}: ${w}`)), []);
});

test('a part rests at its pivot: the lava lamp\'s blobs are meshes about their own middles', () => {
  const m = readModel(join(PACK, 'items', 'lava-lamp.glb')), J = m.json;
  const node = (name) => J.nodes.find((n) => n.name === name);
  for (const [name, y] of [['pool', 0.148], ['blob_big', 0.205], ['blob_mid', 0.255], ['blob_top', 0.305]]) {
    const n = node(name);
    assert.ok(Math.abs(n.translation[1] - y) < 1e-4, `${name} at its pivot, ${y} m up`);
    const pos = J.accessors[J.meshes[n.mesh].primitives[0].attributes.POSITION];
    for (let c = 0; c < 3; c++) assert.ok(Math.abs((pos.min[c] + pos.max[c]) / 2) < 0.01, `${name}: its vertices are about the pivot`);
  }
  // as the model rests, the parts are where the still lamp had them: inside the glass
  assert.ok(m.bounds.max[1] < 0.373 && m.bounds.min[1] > -1e-6);
});
