// SPDX-License-Identifier: Apache-2.0
// The two great moments of a room of one's own: the first time one walks into the new container, and the move into something much bigger.
// A scene is a list of steps that wait for one another. A click or a key ends it at once: then everything is as it would have been in the end. Whoever has left
// the room in the meantime needs no end: nothing goes on in a room that is closed.
import { calm } from '../screens/dom.js'
const { min, PI, sin } = Math, soft = t => t * t * (3 - 2 * t), LEFT = Error('nobody is in this room any more')
export function scene(homes, steps) {
  const { room } = homes, waits = []; let t = 0; const s = {
    over: false, room, me: room.me, each: null, wait: long => s.until(long), say: (who, text, long) => { if (!s.over) homes.ui?.say(who, text, long) }, sound: (name, at, k) => { if (!s.over) room.sounds.play(name, at, k) },
    // until something is done (start gets what says so), at the latest after so many seconds
    until: async (long, start) => { if (!s.over) await new Promise(done => { waits.push([t + long, done]); start?.(done) }); if (homes.room !== room) throw LEFT },
    // something goes from one number to another
    slide: (long, step) => s.over ? step(1) : room.play.run(null, long, k => step(s.over ? 1 : soft(k)), { key: step }), end: () => { s.over = true; for (const [, done] of waits.splice(0)) done() }
  }
  homes.scene = dt => { t += dt; s.each?.(dt); for (const w of [...waits]) if (t >= w[0]) { waits.splice(waits.indexOf(w), 1); w[1]() } }
  const stop = e => { if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); s.end() }; for (const k of ['pointerdown', 'keydown']) addEventListener(k, stop, true); document.body.classList.add('in-scene'); room.hush = true // (the things keep quiet meanwhile)
  return steps(s).catch(e => { if (e !== LEFT) console.error('scene:', e) }).finally(() => { s.end(); homes.scene = null; room.hush = false; room.gloom = 0; const home = homes.homeOf(homes.person); if (homes.room === room && home) homes.hand.become(home); /* (whatever went wrong: in the end it is as the office has it) */ for (const k of ['pointerdown', 'keydown']) removeEventListener(k, stop, true); document.body.classList.remove('in-scene') })
}
// ---- the first time: it is dark, somebody is there, and it is not much. But it runs
export const opening = (homes, things) => scene(homes, async s => {
  const { room, me } = s, { view, place } = room, [box_, chair_, todo_] = things, X = box_[1] / 4, Z = box_[2] / 4 - 0.62, quiet = calm(); room.gloom = 0.05; room.light.exposure.value *= 0.05; if (!quiet) { view.near = 0.8; view.look.set(X + 0.35, 0, Z + 1.3); view.cut() }
  me.at(X + 0.35, Z + 1.5, view.is.a); me.feel('neutral'); const box = room.bring(...split(box_)); if (!box) return; const small = box.parts['']; box.held = true; box.carried = true; s.each = () => { if (!box.carried) return; const c = Math.cos(me.turn), n = Math.sin(me.turn), g = me.robot.group.position; box.at = [g.x + n * 0.5, 0.2 + 0.015 * sin(room.time.value * 6), g.z + c * 0.5]; box.turn = me.turn; small.s = 0.74; me.robot.play('carry'); me.busy = 0.2; room.many.dirty = true }; s.each()
  await s.wait(1.1); s.say(me, 'Hello?', 1); me.feel('wonder'); await s.wait(0.95); s.say({ here: [0.4, 1.9, 1.2] }, 'hello?', 0.8); await s.wait(0.5); s.say({ here: [place.wide - 0.6, 2.3, 0.4] }, 'hello…?', 0.7); await s.wait(0.85)
  // the lamp thinks about it
  for (const [k, long, name] of [[0.75, 0.07, 'switch'], [0.06, 0.2, null], [0.9, 0.06, 'buzz'], [0.05, 0.3, null], [0.6, 0.05, 'tick'], [0.12, 0.12, null], [0, 0, 'switch']]) { if (name) s.sound(name, [2.7, 2.7, 0.6], 1); room.gloom = k; room.light.exposure.value = place[room.hour].exposure * (k || 1); await s.wait(long) }
  me.feel('surprised', 1.4); if (!quiet) view.near = 0.4; const at = me.turn; await s.wait(0.4); me.face = at + 1; await s.wait(0.55); me.face = at - 1; await s.wait(0.6); me.face = at; me.feel('joy', 3); s.say(me, 'So much space!', 1.7); await s.wait(1.1)
  // the box comes down, and is a desk. Behind it a chair unfolds, and one has to begin with something: a list
  await s.until(2.2, ok => { me.busy = 0; if (!me.go(X, Z, { turn: 0, then: ok })) ok() }); me.face = 0; view.near = quiet ? 0 : 0.22; await s.wait(0.3); box.carried = false; box.held = false; box.at = [box_[1] / 4, 0, box_[2] / 4]; box.turn = box_[3] * PI / 4; me.busy = 0; s.slide(0.3, k => { small.s = 0.74 + 0.26 * k; room.many.dirty = true }); s.sound('put', box.at, 1); room.settle(); room.play.squash(box, 0.2); room.dust(box, 1); if (!s.over) { me.robot.hop(0.8); me.feel('happy', 2) } await s.wait(0.65)
  for (const [q, name] of [[chair_, 'clang'], [todo_, 'paper']]) { const p = room.bring(...split(q)); if (!p) continue; if (!s.over) { s.sound(name, p.at); if (p.on !== 'wall') { room.play.jump(p, 0.5, 0.36); room.dust(p, 0.4) } else room.play.squash(p, 0.3) } await s.wait(0.5) }
  room.settle(); room.play.settle(); view.near = 0; if (s.over) return void me.at(...room.ways.nearest(...homes.start()), view.is.a); homes.use(box); await s.wait(1.7); s.say(me, 'It is not much. But it runs.', 3.4); me.feel('proud', 3); await s.wait(1.4)
})
const split = ([id, ...q]) => [id, q]
// ---- into something bigger: everything stands as it stood, one is still near to it, and then one sees how much more there is
export const growing = (homes, was) => scene(homes, async s => {
  const { room, me } = s, { view, place } = room, quiet = calm(); me.at(...room.ways.nearest(was.wide * 0.6, was.deep * 0.75), view.is.a); if (!quiet) { view.near = min(0.95, 1 - (was.wide / place.wide) * 0.62); view.look.set(was.wide / 2, 0, was.deep / 2); view.cut() } await s.wait(1.2)
  me.feel('surprised', 2.2); me.robot.hop(1); s.sound('hop', me.pos.toArray()); view.near = 0; await s.wait(1); me.do('cheer', 1.6, 'joy'); s.say(me, place.outside === 'clouds' ? 'So this is where the data lives.' : 'It scales!', 2.6); await s.wait(2.2)
  if (place.outside !== 'clouds') { s.say({ here: [place.wide - 1, 3, 0.4] }, 'scales… scales…', 1.6); await s.wait(1) }
})
