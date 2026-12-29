// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/things.test.mjs : what the clubs sell has a shape and a picture, animals live, moves end. (How things sit: things-fit.test.mjs)
import { GIFTS } from '../public/club/slots.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { packed, sign, sold } from '../tools/things-list.mjs'
import { BODIES, page, stage } from './things-room.mjs'
const s = await stage(), { T, kit, things } = s, { book } = things, all = sold()
test('every shape is as new as what it was made from', () => { const { things: old } = JSON.parse(readFileSync(new URL('../public/assets/things/things.json', import.meta.url))), late = packed().filter(i => old[i.id]?.at && old[i.id].from !== sign(i)).map(i => i.id); assert.deepEqual(late, [], `run: node web/clubs/tools/things-pack.mjs ${late.join(' ')}`); for (const i of packed()) assert.ok(old[i.id], `${i.id} is not in the pack`) })
test('everything the clubs sell has a shape, or is light, an animal or a move', async () => {
  const { MOVES_OF } = await page('club/moves.js'); for (const t of all) { const e = book[t.id]; assert.ok(e, `${t.id} is not in the pack`); if (t.slot === 'celebration') assert.ok(MOVES_OF[t.id], `nobody can do ${t.id}`); else if (t.glb) { const o = things.make(t.id); assert.ok(o.size.length() > 0.03 && o.size.length() < 2.6, `${t.id}: ${o.size.length()}`); assert.ok(o.mesh.geometry.index.count > 300) } }
})
test('the small pictures of the shop: one of each, all of them light', () => {
  assert.deepEqual(packed().map(i => i.id).filter(id => !all.some(t => t.id === id)), GIFTS, 'what is packed and not sold');  const dir = new URL('../public/assets/things/pics/', import.meta.url); for (const t of all) assert.ok(existsSync(new URL(t.id + '.webp', dir)), `no picture of ${t.id}`); assert.ok(readdirSync(dir).reduce((s, f) => s + statSync(new URL(f, dir)).size, 0) < 400e3)
})
test('the animals live: they breathe, stay on the ground, and run when somebody carries them', () => {
  for (const t of all.filter(t => t.slot === 'pet')) {
    const a = things.pet(t.id), p = new T.Vector3(); assert.ok(a, `no animal for ${t.id}`); a.place(1, 2, 0.4); s.scene.add(a.group); const low = () => { a.group.updateMatrixWorld(true); a.mesh.skeleton.update(); let y = 9; for (let i = 0; i < a.mesh.geometry.attributes.position.count; i += 7) y = Math.min(y, a.mesh.localToWorld(a.mesh.getVertexPosition(i, p)).y); return y }
    for (const pose of ['stand', 'sit', 'lie', 'sleep']) { a.play(pose); for (let k = 0; k < 90; k++) a.update(1 / 60); const y = low(); assert.ok(y > -0.035 && y < 0.03, `${t.id} ${pose}: its lowest place is at ${y.toFixed(3)}`) }
    a.play('idle'); for (let k = 0; k < 40; k++) { a.at.x += 1.5 / 60; a.update(1 / 60) } assert.ok(a.v > 1, `${t.id} does not notice that it runs`); a.group.removeFromParent()
  }
})
test('dressed again with others, only what changed', () => {
  const r = kit.make('bot-mint'); things.dress(r, { hat: 'default:cap', back: 'cape' }); const d = things.dressed.get(r), was = d.mesh; things.dress(r, { hat: 'cap', back: 'default:cape' }); assert.equal(d.mesh, was); things.dress(r, { hat: 'crown', back: 'cape' }); assert.notEqual(d.mesh, was); assert.equal(r.group.children.filter(c => c.isSkinnedMesh).length, 2); things.dress(r, {}); assert.equal(d.mesh, null); assert.equal(r.group.children.filter(c => c.isSkinnedMesh).length, 1)
})
test('a player keeps the number and shows the side', () => {
  const team = { colour: '#d8262f' }, a = things.suit({ id: 'p1', colour: '#7ae0c0' }, team), b = things.suit({ id: 'p1', colour: '#7ae0c0' }, team), c = things.suit({ id: 'p2', colour: '#7ae0c0' }, team); assert.deepEqual(a, b); assert.ok(a.number >= 1 && a.number <= 99); assert.notDeepEqual([a.number, a.seed], [c.number, c.seed]); assert.equal(a.dress['#2f6fd6'], '#d8262f'); assert.ok(kit.make('player-bot', { dress: a.dress }))
})
test('the moves end, end where they said, and can be stopped without a jump', async () => {
  const { MOVES_ALL, celebrate } = await page('club/moves.js'); for (const id of BODIES) for (const name of MOVES_ALL) for (const stop of [null, 0.7, 1.5, 2.4]) {
    // where the middle of the body is: it moves like something that has weight, never from one place to another
    const r = kit.make(id); r.place(3, -2, 0.7); r.update(1 / 60); const m = celebrate(r, name), middle = () => new T.Vector3(0, r.model.tall * 0.46, 0).applyQuaternion(r.group.quaternion).add(r.group.position), was = middle(), turn = r.group.quaternion.clone(), v = new T.Vector3(); let n = 0, on = true
    while (on && n < 600) { if (stop && n === Math.round(stop * 60)) m.end(); r.update(1 / 60); on = m.update(1 / 60); const now = middle(), w = now.clone().sub(was), at = `${id} ${name}${stop ? ' stopped' : ''} at ${(n / 60).toFixed(2)} s`; assert.ok(w.length() < 0.14, `${at}: ${w.length().toFixed(3)} m in one picture`); assert.ok(w.distanceTo(v) < 0.1 /* (a flip leaves the ground at five metres a second) */, `${at}: ${w.distanceTo(v).toFixed(3)} m faster`); assert.ok(turn.angleTo(r.group.quaternion) < 0.4, `${at} turns ${turn.angleTo(r.group.quaternion).toFixed(2)}`); was.copy(now); v.copy(w); turn.copy(r.group.quaternion); n++ }
    assert.ok(!on && n < 330, `${name} never ends`); assert.ok(r.group.position.distanceTo(new T.Vector3(3, 0, -2)) < 1e-3, `${name} ends elsewhere: ${r.group.position.toArray()}`); assert.ok(r.group.quaternion.angleTo(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 0.7)) < 1e-3, `${name} ends turned`)
  }
})
test('in a move the feet, or the knees, are on the ground: nobody sinks in, nobody hovers', async () => {
  const { MOVES_ALL, MOVES_OF, celebrate } = await page('club/moves.js'), v = new T.Vector3()
  // every third corner that the legs move, with what is on them
  const legs = mesh => { const { skinIndex: { array: J }, skinWeight: { array: W }, position } = mesh.geometry.attributes, l = []; for (let i = 0; i < position.count; i += 3) for (let a = i * 4; a < i * 4 + 4; a++) if (W[a] > 200 && /^(hip|knee)/.test(mesh.skeleton.bones[J[a]].name)) l.push(i); return l }
  for (const id of BODIES) for (const feet of [undefined, 'boots-gold']) {
    const r = kit.make(id); s.scene.add(r.group); r.place(0, 0, 0.4); things.dress(r, { feet }, {}); const all = r.group.children.filter(c => c.isSkinnedMesh).map(c => [c, legs(c)])
    for (const name of MOVES_ALL) { r.play('idle', { fade: 0 }); r.update(1 / 60); const m = celebrate(r, name), pose = m.how.pose; let p, n = 0, on = true; m.how = { ...m.how, pose(q, ...a) { pose(q, ...a); p = q } }
      while (on) { r.update(1 / 60); on = m.update(1 / 60); if (++n % 7 || n < 10 || m.t > m.long - 0.2) continue; s.scene.updateMatrixWorld(true); let low = 9; for (const [c, l] of all) for (const i of l) { v.fromBufferAttribute(c.geometry.attributes.position, i); c.applyBoneTransform(i, v); low = Math.min(low, v.applyMatrix4(c.matrixWorld).y) }
        const at = `${id}${feet ? ' in ' + feet : ''}, ${name} at ${m.t.toFixed(2)} s: ${(low * 1000).toFixed(0)} mm`; assert.ok(low > -0.02, `${at}, in the ground`); if (!p.air && !p.run) assert.ok(low < 0.02, `${at}, over the ground`) } r.place(0, 0, 0.4) }
    things.undress(r); r.group.removeFromParent()
  }
  assert.ok(MOVES_OF['move-knee-slide'])
})
