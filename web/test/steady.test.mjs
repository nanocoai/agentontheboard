// SPDX-License-Identifier: Apache-2.0
// How the page finds out what a slow device can do (public/engine/steady.js): with made-up devices, no browser.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Extra, Steady } from '../public/engine/steady.js'

// a device draws for `long` seconds; slow(share) says how long one picture takes there. The screen shows 60 a second.
function play(slow, long) { const s = new Steady(); let share = 1, t = 0, busy = null; while (t < long) { const dt = Math.max(1 / 60, slow(share)); t += dt; share = s.next(dt, share); if (s.busy && busy === null) busy = t } return { share, busy } }

test('a fast device keeps all its points', () => assert.deepEqual(play(() => 0.008, 60), { share: 1, busy: null }))
test('a weak graphics card gets fewer points, and that is all', () => { const { share, busy } = play(share => 0.024 * share * share, 60); assert.ok(share < 0.95 && share >= 0.55, `${share}`); assert.equal(busy, null) })
test('a weak processor keeps its points, and the page knows that it is the work', () => { const { share, busy } = play(() => 0.045, 60); assert.equal(share, 1); assert.ok(busy < 14, `after ${busy} s`) })
test('a very slow one does not wait for minutes', () => { const { busy } = play(() => 0.2, 60); assert.ok(busy < 24, `after ${busy} s`) })
test('a phone that saves power shows 30 pictures a second, sharp', () => { const { share } = play(() => 1 / 30, 90); assert.equal(share, 1) })

// The same with a machine that changes while one looks: real(t, share) is the time between two pictures. A picture waits for the screen (60 a second), and no two take equally long.
// most: what the stage tells the measure at most (stage.js). Back: how much of the time it was soft, how often the size changed, when it was below all points for the last time
const F = 1 / 60, dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647, screen = s => Math.max(1, Math.ceil(s / F - 0.04)) * F
function watch(real, long, most = 0.1) { const s = new Steady(); let share = 1, t = 0, soft = 0, turns = 0, low = 0, all = 0; while (t < long) { const dt = real(t, share); t += dt; if (share < 0.8) soft += dt; if (share < 1) low = t; else all += dt; const n = s.next(Math.min(most, dt), share); if (n !== share) turns++; share = n } return { soft: soft / t, all: all / t, turns, low, share, busy: s.busy } }
const noisy = (die, ms) => screen(ms * Math.exp((die() + die() + die() - 1.5) * 0.12) / 1000)
// work elsewhere: a build, many programs. It goes up and down by itself, whatever the page draws
const work = (die, lo, hi, step) => { let v = (lo + hi) / 2.4, next = 0; return t => { while (t > next) { next += 2; v = Math.min(hi, Math.max(lo, v * Math.exp((die() - 0.5) * step))) } return noisy(die, v) } }

test('a computer that works hard elsewhere shows a sharp picture, whatever its work does meanwhile', () => {
  for (const [lo, hi, step, most] of [[19, 70, 0.35, 0.1], [14, 45, 0.35, 0.1], [14, 60, 0.9, 0.2]]) for (let seed = 1; seed < 9; seed++) { const r = watch(work(dice(seed * 77), lo, hi, step), 900); assert.ok(r.soft < most, `${lo} to ${hi} ms, ${seed}: soft for ${(r.soft * 100).toFixed(0)}% of a quarter of an hour`) }
})
test('after a rush all points are back within half a minute: the computer woke up, a build ended', () => {
  for (const [to, tau] of [[12, 3], [12, 8], [24, 10], [32, 10], [32, 30]]) for (let seed = 1; seed < 6; seed++) { const die = dice(seed * 91), r = watch(t => noisy(die, to + (60 - to) * Math.exp(-t / tau)), to < 20 ? 300 : 60); assert.equal(r.share, 1, `60 to ${to} ms`); assert.ok(r.low < 30, `60 to ${to} ms in ${tau} s: sharp after ${r.low.toFixed(0)} s`) }
})
test('every tenth picture is late: that is no reason to stay soft for good', () => {
  for (let seed = 1; seed < 6; seed++) { const die = dice(seed * 13), late = () => die() < 0.1 ? 2 * F : noisy(die, 12), r = watch(t => Math.max(late(), noisy(die, 12 + 50 * Math.exp(-t / 6))), 900); assert.ok(r.soft < 0.1, `soft for ${(r.soft * 100).toFixed(0)}% of the time`) }
})
test('a very weak card is told from a busy computer: few points, and seldom a look with all of them', () => {
  for (const full of [50, 80, 120]) { const die = dice(full), r = watch((t, share) => noisy(die, 3 + full * share * share), 1800); assert.ok(r.share < 0.6, `${full}: ${r.share}`); assert.equal(r.busy, false, `${full}`); assert.ok(r.all < 0.02, `${full}: with all points for ${(r.all * 100).toFixed(1)}% of the time`); assert.ok(r.turns < 30, `${full}: changed ${r.turns} times in half an hour`) }
})
test('what is only beautiful goes when the card has too much to do, and comes back: soon after work elsewhere, later and later when it was the card', () => {
  const e = new Extra(), pace = { hold: 0 }, run = (long, share) => { let t = 0; while (t < long) { t += 0.05; if (e.next(0.05, { share, pace })) return t } return null }
  assert.equal(e.next(0.05, { share: 1, pace }), true); assert.equal(e.next(0.05, { share: 0.86, pace }), true, 'a little less is no reason'); assert.equal(e.next(0.05, { share: 0.74, pace }), false); assert.equal(run(300, 0.93), null, 'not before all points are there')
  for (const long of [60, 180, 540]) { const t = run(700, 1); assert.ok(Math.abs(t - long) < 1, `${t}, not ${long}`); assert.equal(e.next(0.05, { share: 0.74, pace }), false) }
  pace.hold = 12; const soon = run(700, 1); assert.ok(soon < 21, `${soon}`); e.next(0.05, { share: 0.6, pace }); assert.ok(run(700, 1) < 21, 'and work elsewhere does not make one wait longer')
})
