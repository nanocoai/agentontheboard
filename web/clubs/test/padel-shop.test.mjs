// SPDX-License-Identifier: Apache-2.0
// The shop (padel/shop.js): whoever tries something on sees all of it. Once the bar of the page hid the shoes, and in the airplane the robot
// ran out of the picture. Here real robots stand and move before the eye, in the four windows, and every corner of them is looked for.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { page, stage } from './things-room.mjs'
const T = await import('three/webgpu'), { Shop, room, fit } = await page('padel/shop.js'), { Home } = await page('padel/home.js'), { armed } = await page('padel/cast.js'), { Member } = await page('padel/member.js'), { celebrate } = await page('club/moves.js'), { abs, max, min } = Math
// the windows, and the part of each that the open shop leaves (panels/panels.js, covers)
const WINDOWS = [[1440, 810, 974, 810], [1000, 600, 612, 600], [844, 390, 344, 390], [390, 844, 390, 287]].map(([W, H, w, h]) => ({ W, H, free: { x: 0, y: 0, w, h } }))
const MOVES = ['move-airplane', 'move-backflip', 'move-knee-slide', 'cheer', 'wave', 'heart', 'robot', 'bow'], SIZE = 0.96, MINE = { x: -0.95, z: 11.55, turn: -0.36 }, s = await stage(), v = new T.Vector3()
const into = ({ W, H }) => { globalThis.innerWidth = W; globalThis.innerHeight = H }

// me in front of the shop in all four windows
function me(cast, worn) {
  const b = s.kit.make(cast), m = { id: cast, cast, b, spot: MINE, move: null }; b.group.scale.setScalar(SIZE); s.scene.add(b.group); s.things.dress(b, armed(worn)); b.play('idle')
  m.shops = WINDOWS.map(w => new Shop({ things: s.things, home: { me: m }, place: { where: 'shop', free: w.free, narrow: w.W / w.H < 0.86, still: false } }))
  m.step = dt => { b.update(dt); b.group.position.set(MINE.x, 0, MINE.z); b.group.rotation.set(0, MINE.turn, 0); if (m.move && !m.move.update(dt)) m.move = null; s.things.update(dt); m.shops.forEach((shop, i) => { into(WINDOWS[i]); shop.update(dt) }) }
  m.gone = () => { s.things.undress(b); b.group.removeFromParent() }; for (let i = 0; i < 20; i++) m.step(1 / 30); return m
}
// how far (in points) this body lies outside of what is free in each window, and how high it is
function seen(m) {
  const { b } = m, points = []; b.group.updateMatrixWorld(true); for (const mesh of [b.mesh, s.things.dressed.get(b).mesh]) { const { position } = mesh.geometry.attributes; for (let i = 0; i < position.count; i += 7) points.push(mesh.applyBoneTransform(i, v.fromBufferAttribute(position, i)).applyMatrix4(mesh.matrixWorld).clone()) }
  return WINDOWS.map((w, i) => {
    into(w); const { eye: { at, to, fov } } = m.shops[i].stand(), { free: r, W, H } = w, cam = new T.PerspectiveCamera(fov, W / H, 0.1, 200), R = room(r, W, H); cam.position.copy(at); cam.lookAt(to); cam.updateMatrixWorld(true); let out = 0, top = 1e9, low = -1e9
    for (const p of points) { v.copy(p).project(cam); const x = r.x + r.w / 2 + v.x * W / 2, y = r.y + r.h / 2 - v.y * H / 2, [L, Q] = R.sides(y); out = max(out, R.top - y, y - R.low, L - x, x - Q); top = min(top, y); low = max(low, y) } return { out, high: (low - top) / (R.low - R.top), far: cam.position.distanceTo(to) }
  })
}

test('the lens takes the largest picture that is free, with the feet on the lower edge', () => {
  const l = [[-0.8, 0], [1.1, 0.4], [0.3, 1.8], [-0.3, 1.8]].map(([x, y]) => ({ x, y, z: 0 }))
  for (const { W, H, free: r } of WINDOWS) { const R = room(r, W, H), c = [r.x + r.w / 2, r.y + r.h / 2], { f, a, b } = fit(l, 4.2, c, R), at = k => l.map(p => [c[0] + (p.x - a) * k / 4.2, c[1] - (p.y - b) * k / 4.2]), fits = l => l.every(([x, y]) => { const [L, Q] = R.sides(y); return y > R.top - 0.5 && y < R.low + 0.5 && x > L - 0.5 && x < Q + 0.5 }); assert.ok(fits(at(f)), `${W}x${H}`); assert.ok(abs(max(...at(f).map(p => p[1])) - R.low) < 0.5, 'the feet'); assert.ok(R.top < R.low - 200, 'there is room at all') }
})
test('my robot stands whole and free in every window, and large, with whatever it wears', () => {
  for (const [cast, worn] of [['bot-mint', { hat: 'cap', feet: 'court-shoes' }], ['bot-gold', { hat: 'wizard-hat', back: 'wings' }], ['bot-violet', { hat: 'crown', back: 'tour-bag', racket: 'rk-golden' }]]) { const m = me(cast, worn); seen(m).forEach(({ out, high, far }, i) => { const { W, H } = WINDOWS[i]; assert.ok(out < 3, `${cast} at ${W}x${H}: ${out.toFixed(1)} points outside`); assert.ok(high > 0.6, `${cast} at ${W}x${H}: only ${high.toFixed(2)} of the height`); assert.ok(far > 4, 'no part of a body comes near to the eye') }); m.gone() }
})
test('... and stays so in every move, from its first moment to its last', () => {
  const m = me('bot-mint', { hat: 'cap', feet: 'court-shoes' }); for (const id of MOVES) { m.move = celebrate(m.b, id, { room: 3 }); let n = 0; while (m.move && n < 200) { m.step(1 / 30); if (n++ % 4 === 0) seen(m).forEach(({ out }, i) => assert.ok(out < 7, `${id} at ${WINDOWS[i].W}x${WINDOWS[i].H}, ${(n / 30).toFixed(1)} s: ${out.toFixed(1)} points outside`)) } assert.ok(n > 40 && n < 200, `${id} ends`); m.b.props?.off?.(); for (let i = 0; i < 30; i++) m.step(1 / 30) } m.gone()
})
test('with less motion the eye is there at once, and does not travel', () => {
  const m = me('bot-mint', {}), [shop] = m.shops; into(WINDOWS[0]); shop.s.place.still = true; m.move = celebrate(m.b, 'move-airplane', { room: 3 }); shop.update(1 / 60); const a = shop.stand().eye.at.clone(); for (let i = 0; i < 20; i++) shop.update(1 / 60); assert.ok(a.distanceTo(shop.stand().eye.at) < 1e-6); m.move.end(); m.gone()
})
// The real one of the page (padel/member.js) with a thing for its back in the shop. n: which window; f: called in every picture with how far its body looks away from the eye
// (0: into it), how far it looks over its shoulder with its eyes, and how many points of it lie outside of what is free
function shows(id, n, { still = false, long = 12, after = null } = {}, f) {
  const w = WINDOWS[n], on = { [id]: { id, slot: 'back' } }, place = { where: 'shop', free: w.free, narrow: w.W / w.H < 0.86, still, flight: { t: 0 } }, st = { kit: s.kit, things: s.things, scene: s.scene, place, story: {} }, eye = new T.Vector3(), none = () => {}, home = { s: st, club: { thing: k => on[k] ?? null }, eye, pointer: eye, person: () => ({ id: 'ana', me: true, cast: 'bot-mint', worn: { hat: 'cap' }, colour: '#ff9d4d' }), airy: () => 0, next: () => 'attend', show: none, step: none, swish: none }, m = new Member(home, home.person(), 0); m.spot = MINE; home.me = m; st.home = home; into(w)
  const shop = st.shop = new Shop(st), v0 = new T.Vector3(), q = new T.Quaternion(), dt = 1 / 60; m.want('here', true); m.start('attend'); const wear = k => { m.trial = k ? { back: k } : null; m.wear(); shop.show(k) }
  for (let t = -0.6; t < long; t += dt) { if (t < 0) wear(null); else if (abs(t) < dt) wear(id); if (t > 0.3) place.flight = null; if (after && abs(t - after) < dt / 2) wear(null); const was = m.turn; into(w); shop.update(dt); eye.copy(shop.stand().eye.at); m.update(dt); s.things.update(dt); if (t < 0) continue
    m.b.bone.body.getWorldQuaternion(q); v0.set(0, 0, 1).applyQuaternion(q); const to = eye.clone().sub(m.at), away = abs(Math.atan2(Math.sin(Math.atan2(v0.x, v0.z) - Math.atan2(to.x, to.z)), Math.cos(Math.atan2(v0.x, v0.z) - Math.atan2(to.x, to.z)))); f({ t, away, speed: abs(m.turn - was) / dt, m, shop, out: () => seen({ b: m.b, shops: WINDOWS.map(() => shop) })[n].out }) }
  s.things.undress(m.b); m.b.group.removeFromParent()
}
test('what sits on the back is shown: half round when the eye is there, a look over the shoulder, to the front, and again after a while', () => {
  let behind = 0, over = 0, front = 0, first = null, times = 0, was = false; shows('backpack', 0, { long: 15 }, ({ t, away, speed, m }) => { assert.ok(t > 0.3 || away < 0.4, 'not before the eye is there'); assert.ok(speed < 13, `it turns with ${speed.toFixed(1)} rad/s`); const back = away > 2.4; if (back && first === null) first = t; if (back && !was) times++; was = back; behind += back / 60; over += (away > 0.9 && away < 1.55 && abs(m.b.gaze[0]) > 0.8) / 60; front += (away < 0.35) / 60 })
  assert.ok(first < 1.1, `at once (${first})`); assert.equal(times, 2); assert.ok(behind > 1.8 && over > 1.2 && front > 6, `${behind.toFixed(1)} s from behind, ${over.toFixed(1)} s over the shoulder, ${front.toFixed(1)} s to the front`)
})
test('... whole and free in every window, from the first moment to the last', () => {
  for (const id of ['backpack', 'cape', 'wings']) WINDOWS.forEach((w, n) => { let i = 0, most = 0; shows(id, n, { long: 5 }, ({ t, out }) => { if (t > 1.2 && i++ % 5 === 0) most = max(most, out()) }); assert.ok(most < 7, `${id} at ${w.W}x${w.H}: ${most.toFixed(1)} points outside`) })
})
test('... with less motion it simply stands turned; and when nothing is looked at any more, it looks to the front', () => {
  shows('cape', 0, { still: true, long: 4, after: 3 }, ({ t, away, speed }) => { if (t > 0.6 && t < 2.95) { assert.ok(away > 2.4, `${t.toFixed(2)} s: ${away.toFixed(2)}`); assert.equal(speed, 0) } if (t > 3.6) assert.ok(away < 0.4, `${t.toFixed(2)} s: ${away.toFixed(2)}`) })
  shows('cape', 0, { long: 3, after: 1.2 }, ({ t, away }) => { if (t > 2.4) assert.ok(away < 0.4, `${t.toFixed(2)} s: ${away.toFixed(2)}`) })
})
test('those beside me step aside when the shop opens, however it closes they come back, and nobody shares a place', () => {
  for (const [narrow, on] of [[false, false], [true, false], [false, true], [true, true]]) {
    const place = { where: 'home', narrow }, home = new Home({ club: { players: [] }, others: { on }, place }), l = ['ana', 'bo', 'cy'].map(id => ({ id, person: { id }, at: {}, state: 'here', spot: null, seat: { side: 1 } })), put = () => { for (const m of l) { home.placed(m, m.person, 'here'); Object.assign(m.at, { x: m.spot.x, z: m.spot.z }) } return l.map(m => m.spot) }; home.list = l; home.tall = narrow
    const before = put(), shop = new Shop({ place, home }), told = () => { const was = home.fresh; home.fresh = false; return was }; shop.aim = () => [1, 1, 0, 0]; told(); shop.update(0.02); assert.equal(told(), false); place.where = 'shop'; shop.update(0.02); assert.equal(told(), true); const aside = put(); assert.equal(new Set(aside).size, 3); assert.ok(aside.some((p, i) => p !== before[i]))
    for (const p of aside) assert.ok(Math.hypot(p.x - (narrow ? -1.05 : -0.95), p.z - (narrow ? 11.9 : 11.55)) > 2.4, 'two and a half steps from me'); for (const where of ['court', 'stands', 'home']) { place.where = 'shop'; shop.update(0.02); told(); place.where = where; shop.update(0.02); assert.equal(told(), true, where) } const back = put(), own = aside.filter(p => !before.includes(p)); assert.equal(new Set(back).size, 3); assert.ok(!back.some(p => own.includes(p)), 'the places of the shop are empty again')
  }
})
