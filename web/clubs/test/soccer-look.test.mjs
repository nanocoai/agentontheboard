// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-look.test.mjs : over an open sheet one sees whom it is about, from head to foot, on every phone: my robot
// at home and in front of the shop, somebody else at least down to the knees. A gap that is too low for a picture moves nothing.
import test from 'node:test'
import assert from 'node:assert/strict'
import { page, stage } from './things-room.mjs'
const { T } = await stage(), { Look } = await page('soccer/look.js'), { Shop } = await page('soccer/shop.js'), { Home } = await page('soccer/home.js'), { person } = await page('soccer/views.js'), { spot } = await page('soccer/walk.js'), { GATE } = await page('soccer/tram.js')
document.documentElement = { classList: { contains: () => true } }; const V = () => new T.Vector3(), R = 17, HOME = 0.86, TALL = 1.5
// the eye of the page in a window of this size: what is so high over the grass there, how many points under the top of the window is it?
const eye = (W, H, high) => {
  Object.assign(globalThis, { innerWidth: W, innerHeight: H }); const cam = new T.PerspectiveCamera(60, W / H, 0.1, 200), s = { time: 0, view: { over() { const [x, y] = this.free; cam.view = x || y ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: x, offsetY: y, width: 1, height: 1 } : null } } }, look = s.look = new Look(s), home = s.home = Object.assign(Object.create(Home.prototype), { stage: s }); Object.defineProperty(home, 'S', { value: 1 })
  return { s, look, home, to(view) { look.source = view; look.room({ x: 0, y: 0, w: W, h: high }); for (let k = 0; k < 90; k++) look.update(1 / 30); look.put(cam); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); return (a, w, h) => (1 - spot(a, h, w, V()).project(cam).y) / 2 * H } }
}
for (const [W, H, high] of [[390, 844, 287], [390, 844, 200], [375, 667, 133], [375, 553, 99], [320, 568, 102]]) test(`${W} x ${H}, ${high} points are free over the sheet`, () => {
  const { s, look, home, to } = eye(W, H, high), whole = (y, a, w, what) => { const head = y(a, w, TALL), feet = y(a, w, 0); assert.ok(head > 4 && feet < high, `${what}: head at ${head.toFixed(0)}, feet at ${feet.toFixed(0)}`); assert.ok(feet - head > high * 0.36, `${what}: only ${(feet - head).toFixed(0)} points tall`) }
  const shop = new Shop(s); whole(to(shop.view), GATE + 0.74 / R, 9.1, 'in front of the shop'); shop.far = 1; whole(to(shop.view), GATE + 0.3 / R, 9.1, 'a celebration there'); whole(to((dt, out) => home.pose(out)), HOME + home.how.me[0] / R, home.how.me[1], 'at home')
  const c = spot(HOME, 0.86, 8, V()), body = { c, u: V().set(-c.x, -c.y, 0).normalize(), a: HOME, player: true }; home.person = () => ({ body, here: true }); home.bodies = () => [body]; const y = to(person(s, 'x')); assert.ok(y(HOME, 8, TALL) > 4 && y(HOME, 8, 0.3) < high, `somebody else: head at ${y(HOME, 8, TALL).toFixed(0)}, knees at ${y(HOME, 8, 0.3).toFixed(0)}`); assert.equal(look.low > 0, high < H * 0.3)
})
test('a gap that is too low for a picture moves nothing', () => { const { look } = eye(375, 553, 0); look.source = (dt, out) => out; look.room({ x: 0, y: 0, w: 375, h: 200 }); const was = { ...look.goal }; look.room({ x: 0, y: 0, w: 375, h: 60 }); assert.deepEqual(look.goal, was); look.room(); assert.equal(look.goal.h, 1) })
