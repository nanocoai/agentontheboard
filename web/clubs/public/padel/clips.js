// SPDX-License-Identifier: Apache-2.0
// The club's match, cut for television. The server gives every point its seconds, and they are fewer than a rally needs: so each point is a
// clip that begins in the middle of the rally, just before somebody hits the ball, and always shows its end; a point that counts is longer
// and has a slow last ball. The same match gives the same clips on every page, so everybody sees the same ball at the same second.
import { Told } from './told.js'
import { clamp, smooth } from '../play/padel.js'
const { floor, max } = Math, HZ = 60
const TOLD = 0.92 // so much of a point is over when the score may change (club.shown)
const LEAD = 0.1, JOY = 0.75, PRIDE = 1.4, SERVE = 26, QUICK = [1.22, 1.08] // seconds: from the time of a point to its first picture; after the ball before, and after a great one. Ticks before a serve. How much faster than life at most: a whole rally, a part of one
const TURN = 0.42 // after the last ball of a game one still sees it lie there, then they change ends
const EARLY = { start: -0.62, game: -0.45, set: -0.8 } // after a pause one sees the next serve coming
const SLOW = { from: -5, to: 24, k: 0.3, soft: 5 } // the last ball of a great point: ticks round its hit, how slow, and how soft it begins and ends
const number = text => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }

// the two who play for 'home' or 'away': the right one first
export const pairOf = (m, k) => { const l = m[k].players, r = l.find(p => p.role === 'right') ?? l[0]; return [r, l.find(p => p !== r) ?? r] }

export class Clips {
  constructor(m) {
    this.m = m; this.list = m.timeline ?? []; this.seed = number(`${m.seed ?? ''}${m.id}`); this.long = this.list.at(-1)?.t ?? 0; this.made = new Map(); this.queue = []; let games = 0, points = 0; this.pairs = { home: pairOf(m, 'home'), away: pairOf(m, 'away') }
    // after the first game, and then after every second, they change ends. How many points of this game are over says from which side one serves
    this.of = this.list.map(o => { const a = { flip: floor((games + 1) / 2) % 2 === 1, box: points % 2 ? -1 : 1 }; if (o.kind === 'point') points++; else if (o.kind === 'game') { games++; points = 0 } return a })
  }
  // which moment it is at the second t: the last one that has begun
  at(t) { const l = this.list; let i = -1; while (i + 1 < l.length && l[i + 1].t <= t) i++; return i }
  // the four on their seats at the moment i: home begins on our side of the net
  seats(i) { const { home, away } = this.pairs, flip = this.of[i]?.flip ?? false; return flip ? [away[0], away[1], home[0], home[1]] : [home[0], home[1], away[0], away[1]] }
  get first() { return this.list.findIndex(o => o.kind === 'point') } get last() { return this.list.findLastIndex(o => o.kind === 'point') }
  // do they change ends after the point i?
  ends(i) { const n = this.list.findIndex((o, k) => k > i && o.kind === 'point'); return n > 0 && this.of[n].flip !== this.of[i].flip }
  // what comes after the point i when nobody plays: [scene, from this second on], the last one first
  after(i) { const l = this.list, end = l.at(-1); if (i === this.last) { const set = l.findIndex((o, k) => k > i && o.kind === 'set'); return [['cup', end.t], ...(set > 0 && set < l.length ? [['glory', l[set].t]] : [])] } return this.ends(i) ? [['ends', this.dead(i) + TURN]] : [] }
  // when the ball of the point i is dead
  dead(i) { const o = this.list[i]; return o.t + o.d * TOLD - 0.05 }

  // ---- the clip of the point i. now: at once; else it is looked for a little in every frame, and null until it is there
  clip(i, now = false) {
    const o = this.list[i]; if (o?.kind !== 'point') return null; let c = this.made.get(i); if (c?.ready) return c
    if (!c) { const who = this.seats(i), seat = id => max(0, who.findIndex(p => p.id === id)), s = this.seed; c = { i, ready: false, great: !!o.highlight, told: new Told({ seed: (s ^ Math.imul(i + 1, 0x9E3779B1)) | 0, serve: seat(o.serve), box: this.of[i].box, shots: o.shots, how: o.how, by: seat(o.by), duel: ((s >>> (i % 23)) % 7) / 14, pace: 6, haste: 0.7 }) }; this.made.set(i, c); this.queue.push(c) }
    if (now) { while (!c.told.seek(400)); this.finish(c) } return c.ready ? c : null
  }
  // a few milliseconds of looking
  work(ms = 2) { const end = performance.now() + ms; while (this.queue.length && performance.now() < end) { const c = this.queue[0]; if (c.ready) this.queue.shift(); else if (c.told.seek(12)) { this.finish(c); this.queue.shift() } } }
  finish(c) {
    const { told } = c, { hits, end } = told, n = end + 1, at = c.at = new Float32Array(n + 1), last = hits.at(-1); for (let k = 0; k < n; k++) { const slow = c.great ? smooth(last + SLOW.from - SLOW.soft, last + SLOW.from, k) * smooth(last + SLOW.to + SLOW.soft, last + SLOW.to, k) : 0; at[k + 1] = at[k] + 1 / HZ / (1 - slow * (1 - SLOW.k)) }
    // the whole rally if it fits; else from where it does, only never in the moment of a hit
    const dead = this.dead(c.i), old = this.list[c.i - 1], room = dead - max(this.list[c.i].t + (EARLY[old?.kind] ?? LEAD), old?.kind === 'point' ? this.dead(c.i - 1) + (old.highlight ? PRIDE : JOY) : 0), long = k => at[end] - at[k]; let from = max(0, hits[0] - SERVE), k = long(from) / room; const all = k <= QUICK[0]
    if (all) while (from > 0 && long(from - 1) <= room) from--; else { while (from < last - 6 && long(from) > room * QUICK[1]) from++; const h = hits.find(h => from > h - 12 && from < h + 7 && h < last); if (h) from = h + 7 } k = clamp(long(from) / room, 1, all ? QUICK[0] : QUICK[1]); while (long(from) / k > room + 0.02 && from < end - 6) from++
    Object.assign(c, { from, first: hits.findIndex(h => h > from), fast: k, start: dead - long(from) / k, end: dead, ready: true })
  }
  // the second of the match at which one sees this tick
  time(c, tick) { const { at, told } = c, k = clamp(tick, 0, told.end); return c.end - (at[told.end] - at[floor(k)]) / c.fast }
  // which tick of its rally one sees at the second t; after the dead ball it goes on as in life
  tick(c, t) { const { at, told } = c, x = at[told.end] + (t - c.end) * (t > c.end ? 1 : c.fast); if (t >= c.end) return told.end + (t - c.end) * HZ; let a = 0, b = told.end; while (b - a > 1) { const m = (a + b) >> 1; if (at[m] <= x) a = m; else b = m } return max(0, a + (x - at[a]) / (at[b] - at[a])) }
}
