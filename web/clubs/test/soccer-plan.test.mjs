// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/soccer-plan.test.mjs : the club's match on the grass. The server sends its great moments; plan.js works out
// what lies between them. Nobody may jump or run faster than a robot can, the ball flies like a ball, everything happens where and when the
// server has said it, and nothing is shown before it has happened.
import test from 'node:test'
import assert from 'node:assert/strict'
import { simulateSoccer } from '../../../server/src/matches/soccer.ts'
import { Plan } from '../public/soccer/plan.js'
import { LONG, SIDE } from '../public/soccer/story.js'
import { page } from './things-room.mjs'
const { abs, hypot } = Math, dt = 1 / 60, FIELD = { 3: [['gk', 0.04, 0.5], ['def', 0.2, 0.5], ['fwd', 0.42, 0.5]], 5: [['gk', 0.04, 0.5], ['def', 0.19, 0.33], ['def', 0.19, 0.67], ['mid', 0.31, 0.5], ['fwd', 0.43, 0.5]], 8: [['gk', 0.04, 0.5], ['def', 0.19, 0.25], ['def', 0.19, 0.5], ['def', 0.19, 0.75], ['mid', 0.31, 0.33], ['mid', 0.31, 0.66], ['fwd', 0.43, 0.33], ['fwd', 0.43, 0.66]] }
const made = (seed, many = 5) => { const team = k => ({ players: FIELD[many].map(([role, x, y], i) => ({ id: k + i, role, spot: [x, y], stats: { speed: 40 + (seed * 7 + i * 13) % 45, power: 40 + (seed * 11 + i * 5) % 45, stamina: 50, form: 40 + (seed * 3 + i * 17) % 45 } })) }), home = team('h'), away = team('a'), r = simulateSoccer({ home: home.players, away: away.players, seed }); return { id: 'm' + seed, seed, home, away, timeline: r.timeline, score: r.score, duration: r.duration } }
const all = [[977, 5], [1954, 5], [4885, 5], [7816, 5], [2931, 3], [5862, 8]].map(a => made(...a)), plans = all.map(m => new Plan(m)), place = ([x, y]) => [x * LONG, (y - 0.5) * 2 * SIDE]

test('nobody jumps from one place to another, and nobody runs faster than a robot can', () => {
  for (const [q, p] of plans.entries()) { const was = [], dt = 1 / 30; let fast = 0, n = 0; for (let t = p.from; t < p.to; t += dt) { const o = p.at(t), torn = p.story.cuts.some(c => abs(c.t - t) < 0.06); o.men.forEach((m, i) => { if (!Number.isFinite(m.s + m.w + m.h + m.yaw)) assert.fail(`match ${q}, player ${i}, second ${t}`); const w = was[i] ??= { s: m.s, w: m.w, new: true }; if (!w.new && !torn) { const v = hypot(m.s - w.s, m.w - w.w) / dt; n++; if (v > 9.5) fast++; if (v > 14) assert.fail(`match ${q}: player ${i} with ${v.toFixed(1)} m/s at ${t.toFixed(2)}`) } w.s = m.s; w.w = m.w; w.new = false }) } assert.ok(fast / n < 0.002, `match ${q}: too often too fast`) }
})
test('the ball goes from place to place as a ball does', () => {
  for (const [q, p] of plans.entries()) { const b = {}, w = {}; let known = false; for (let t = 0; t < p.end; t += dt) { p.ball(t, b); if (b.on) { assert.ok(Number.isFinite(b.s + b.w + b.h), `match ${q}, second ${t}`); assert.ok(b.h > 0.1, `match ${q}: under the grass at ${t.toFixed(2)}`); if (known && w.how !== 'gone' && b.how !== 'drop' && !p.story.cuts.some(c => abs(c.t - t) < 0.06)) { const v = hypot(b.s - w.s, b.w - w.w, b.h - w.h) / dt; assert.ok(v < 46, `match ${q}: the ball with ${v.toFixed(0)} m/s at ${t.toFixed(2)}, ${w.how} then ${b.how}`) } } known = !!b.on; Object.assign(w, b) } }
})
test('who passes and who shoots stands where the server has him, with the ball at his foot', () => {
  for (const [q, p] of plans.entries()) { const b = {}, m = {}, ids = p.story.men.map(o => o.id); let n = 0, off = 0; for (const o of all[q].timeline) { if (!['pass', 'shot'].includes(o.kind) || !(o.from ?? o.at)) continue; const [s, w] = place(o.from ?? o.at), i = ids.indexOf(o.by); assert.ok(i >= 0); p.body(i, o.t, m); p.ball(o.t, b); n++; if (hypot(m.s - s, m.w - w) > 3.4 || hypot(b.s - m.s, b.w - m.w) > 1.7) off++ } assert.ok(n > 20 && off / n < 0.06, `match ${q}: ${off} of ${n} passes and shots from somewhere else`) }
})
test('a goal is told when the ball is over the line, not before', () => {
  let n = 0; for (const [q, p] of plans.entries()) for (const o of all[q].timeline.filter(o => o.kind === 'goal')) { const b = {}; n++; p.ball(o.t - 0.25, b); const s0 = b.s; p.ball(o.t + 0.12, b); const line = v => abs(((v + LONG / 2) % LONG) - LONG / 2); assert.ok(line(b.s) < 0.9, `match ${q}, goal at ${o.t}: the ball is ${line(b.s).toFixed(2)} m from the line`); assert.ok(line(s0) > 0.5 || line(s0) >= line(b.s), `match ${q}, goal at ${o.t}`); assert.ok(p.events.some(e => e.type === 'goal' && abs(e.t - o.t) < 0.06), 'and it is an event') } assert.ok(n > 5)
})
test('any second looks the same whichever way one comes to it', () => {
  const [m] = all, a = new Plan(m), b = new Plan(m), seen = t => p => { const { men, ball } = p.at(t); return JSON.stringify([men.map(o => [o.s, o.w, o.h, o.yaw]), ball.on ? ball : null]) }, l = [150, 3, 88.2, -4, 61, 60.98, 200]; const first = new Map(l.map(t => [t, seen(t)(a)])); for (const t of [...l].sort((x, y) => x - y)) assert.equal(seen(t)(b), first.get(t), `second ${t}`)
})
test('the cameras: each goal once more, and never anything that has not happened yet', async () => {
  const { Pictures } = await page('soccer/pictures.js'); for (const [q, p] of plans.entries()) { const c = new Pictures(p, { aspect: 1.78, fit: (x, y) => [x, y] }), goals = p.events.filter(e => e.type === 'goal'); assert.equal(c.list.filter(s => s.kind === 'again').length, goals.length); for (let k = 1; k < c.list.length; k++) assert.ok(c.list[k].t >= c.list[k - 1].t)
    for (let t = p.from; t < p.to; t += 0.05) { const s = c.at(t); assert.ok(s.show <= t + 1e-9, `match ${q}: at ${t} one sees ${s.show}`); if (s.again) { assert.ok(goals.includes(s.shot.e)); assert.ok(s.next.t < (p.story.L.find(m => m.t > s.shot.e.t + 1)?.t ?? 1e9), 'the ball is in play again and one sees the last goal') } } for (const g of goals) { const s = c.list.find(s => s.kind === 'again' && s.e === g), last = c.at(s.t + (c.list[c.list.indexOf(s) + 1].t - s.t) - 0.02).show; assert.ok(s.a < g.t && last > g.t + 0.2, `match ${q}: the film of the goal at ${g.t} ends at ${last}`) } }
})
// A tackle without a height was a loudness that is no number, and with the sound on the picture stood still from there on
test('whatever is told has a place and a strength', () => {
  const kinds = new Set(); for (const [q, p] of plans.entries()) for (const e of p.events) { kinds.add(e.type); if (e.at) assert.ok([...e.at, e.h].every(Number.isFinite), `match ${q}: a ${e.type} at ${e.t}`); if (['touch', 'land', 'tumble', 'bounce'].includes(e.type)) assert.ok(Number.isFinite(e.v), `match ${q}: a ${e.type} at ${e.t}`) } for (const k of ['tackle', 'steal', 'save', 'goal', 'wide', 'bounce']) assert.ok(kinds.has(k), k)
})
test('something that goes wrong while it is told does not stop the picture', async () => {
  const { Match } = await page('soccer/match.js'), { Pictures } = await page('soccer/pictures.js'), look = { aspect: 1.78, fit: (x, y) => [x, y], cut() {}, flying: false }, [plan] = plans, told = []
  const m = Object.assign(Object.create(Match.prototype), { stage: { look, place: { tell() {} }, signs: { wipe() {} } }, plan, pictures: new Pictures(plan, look), t: 0.5, i: -1, rate: 1, settle: 0, put() {}, happen(e) { told.push(e); throw new Error('a loudness that is no number') } }); let wrong = 0; document.body ??= {}; document.body.classList ??= { add() {}, remove() {}, toggle() {} }
  for (let k = 0; k < 40 * 60; k++) try { m.step(1 / 60) } catch { wrong++ } assert.ok(m.seen.show > 30, `it stands at ${m.seen.show}`); assert.ok(wrong > 5 && told.every((e, i) => e !== told[i - 1]), 'and nothing is told in every picture again')
})
