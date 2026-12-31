// SPDX-License-Identifier: Apache-2.0
// What the made-up office of "Walk in" builds, how fast it ships, and the pings: by the rules of the server and in its words
// (server/src/halls.ts, flight.ts, velocity.ts, pings.ts; test/demo.test.mjs holds the two against each other).
import { HOUSE } from './house.js'
const { min, round, ceil } = Math, HOUR = 3_600_000, DAY = 24 * HOUR, RULES = HOUSE.office.rules.flight
export const HALLS = [['arcade', 'The Arcade'], ['canteen', 'The Canteen'], ['cinema', 'The Cinema'], ['pool', 'The Pool']]
/** The three floors to pick from for build n: those that the office has fewest of. */
export function choicesFor(n, built) {
  const times = id => built.filter(x => x === id).length, out = []; for (let k = min(...HALLS.map(([id]) => times(id))); out.length < 3; k++) { const left = HALLS.filter(([id]) => times(id) === k); for (let i = 0; i < left.length && out.length < 3; i++) out.push(left[((n - 1) * 2 + i) % left.length][0]) } return out
}
/** What the next floor takes: a bit more for each one that they have built, up to twice as much. */
export const steeper = (goal, floors) => floors ? min(RULES.max, round(goal * min(2, 1 + floors * RULES.steeper / 100) / 10) * 10) : goal
export const hallName = (id, before = []) => { const v = before.filter(x => x === id).length + 1; return (HALLS.find(h => h[0] === id)?.[1] ?? 'A new floor') + (v > 1 ? ` v${v}` : '') }
// what they had built before the visitor came: [hall, who pressed]. Only one: every hall is something more to load
export const BUILT = [['pool', 'ada']]
/** team.velocity: points for each person who earned some in the last seven days, and in the seven before. people: with their books. */
export function velocityOf(people, teams, built, now) {
  const each = {}; for (const p of people) { const e = [0, 0]; for (const l of p.books.lines) if (l.xp > 0) { const ago = now - Date.parse(l.at); if (ago < 7 * DAY) e[0] += l.xp; else if (ago < 14 * DAY) e[1] += l.xp } if (e[0] || e[1]) each[p.id] = e }
  const pace = l => { const sum = [0, 0], busy = [0, 0], per = k => busy[k] ? round(sum[k] / busy[k] * 10) / 10 : 0; for (const e of l) for (const k of [0, 1]) if (e[k]) { sum[k] += e[k]; busy[k]++ } return { people: busy[0], velocity: per(0), before: per(1) } }, of = id => people.filter(p => p.team === id)
  return { ...pace(Object.values(each)), floors: teams.reduce((n, [id]) => n + ceil(of(id).length / 16), 0) + built, teams: teams.map(([id]) => ({ id, ...pace(of(id).flatMap(p => each[p.id] ? [each[p.id]] : [])) })), each }
}
// the offices next door: made up, like this one. [name, floors, people, how fast against this office, and the week before]
const NEXT = [['Null Island Ltd.', 9, 41, 1.31, 1.24], ['Semicolon and Sons', 3, 12, 1.12, 1.19], ['Tabs United', 14, 96, 0.94, 0.9], ['Spaces Anonymous', 6, 33, 0.88, 0.93], ['Works on My Machine Inc.', 2, 5, 0.79, 0.61], ['Page Not Found', 4, 17, 0.71, 0.71], ['Merge & Conflict', 5, 24, 0.63, 0.7], ['Tuesday Deploys', 1, 3, 0.52, 0.33]]
/** GET /v0/world-table. me: this office as one of its lines */
export const worldOf = (me, at) => ({ at, offices: [me, ...NEXT.map(([name, floors, people, now, was]) => ({ name, floors, people, velocity: round(me.velocity * now * 10) / 10, before: round(me.velocity * was * 10) / 10 }))].sort((a, b) => b.velocity - a.velocity) })
/** One ping in so long for each wait. */
export const EVERY = 2 * HOUR
