// SPDX-License-Identifier: Apache-2.0
// What the panels of a club say: one friendly sentence for each thing, in everyday English. Nothing in here touches the page, so
// node tests it (web/clubs/test/panels.test.mjs). Numbers, times and lists: ../screens/words.js.
import { KINDS } from '../club/club.js'
import { DAY, HOUR, MIN, cap, clock, count, few, list, long, num, weekday } from '../screens/words.js'
export { DAY, HOUR, MIN, cap, clock, count, few, list, long, num, weekday }
const { max, ceil, round } = Math
// what somebody did, after "40 minutes": of padel, of climbing, or nothing more
const LOWER = { strength: 'strength training', martial_arts: 'martial arts', other: '' }
export const kindOf = k => LOWER[k] ?? (KINDS[k] ?? '').toLowerCase()
export const did = (minutes, kind) => { const k = kindOf(kind); return `${count(minutes, 'minute')}${k ? ` of ${k}` : ''}` }
// the signs of these are in signs.js
export const signOf = k => KINDS[k] ? k : 'other'

// ---- what a minute is worth: as the club's rules say it
export const worth = (club, minutes, how = 'peer') => { const S = club.office.rules?.sport ?? {}; return Math.floor(minutes * (S.per_minute ?? 1) * (S.percent?.[how === 'phone' ? 'health_connect' : how] ?? (how === 'phone' ? 100 : 70)) / 100) }
// "35 more coins: that is one evening." A good evening is about 45 minutes that somebody else saw
export function away(coins, sport) { const n = max(1, ceil(coins / 45)), what = sport === 'soccer' ? ['one training', 'trainings'] : ['one evening', 'evenings']; return `${count(coins, 'more coin')}. That is about ${n === 1 ? what[0] : `${few(n)} ${what[1]}`}.` }

// ---- days: "Today", "Yesterday", "Sunday"
export const dayName = (date, today) => { const d = Math.round((Date.parse(today) - Date.parse(date)) / DAY); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : d > 1 && d < 7 ? weekday(Date.parse(date) / DAY, 'long') : `${+date.slice(8)} ${new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(Date.parse(date))}` }
// when something is: "in 5 minutes", "today at 19:30", "Wednesday at 19:30". zone: feed.office
export function soon(at, now, zone, dayOf) { const t = Date.parse(at), left = t - now; if (left < 45_000) return 'now'; if (left < HOUR) return `in ${count(ceil(left / MIN), 'minute')}`; const d = dayOf(t, zone) - dayOf(now, zone), c = clock(t, zone); return d === 0 ? `today at ${c}` : d === 1 ? `tomorrow at ${c}` : d < 7 ? `${weekday(dayOf(t, zone), 'long')} at ${c}` : `${new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(dayOf(t, zone) * DAY)} at ${c}` }
// 0:07, 12:30
export const mmss = s => { s = max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

// ---- the journey. Where the whale carries the club, one flight after the other; the ring stays where it is and has its night
const FAR = [['the Moon', 'moon'], ['the Red Planet', 'mars'], ['the Rings', 'planet'], ['the Comet', 'comet'], ['the Nebula', 'nebula']]
export const goal = (sport, n = 1) => sport === 'soccer' ? { name: n === 1 ? 'Cup Night' : `Cup Night ${n}`, to: 'until Cup Night', sign: 'trophy' } : (([name, sign]) => ({ name, to: `to ${name}`, sign }))(FAR[n - 1] ?? [`the far lights ${n - FAR.length > 1 ? n - FAR.length : ''}`.trim(), 'nebula'])
export const fuel = (sport, n) => sport === 'soccer' ? count(n, 'seat') : count(n, 'spark')

// ---- what makes each of the four grow, and how it feels (spec/docs/matches.md)
export const GROWS = { stamina: 'Every active minute of four weeks', speed: 'Quick sports, like running or tennis', power: 'Your four longest days, and strength', form: 'Your last seven days, nice and steady' }
export const FEELS = { stamina: 'Still fresh at the end of a match', speed: 'First at the ball', power: 'Shots that stay hit', form: 'The little something on match day' }

// ---- when the club says no: why, in one friendly sentence
const WHY = {
  not_enough_coins: ({ need }) => need ? `You need ${count(need, 'more coin')} for this.` : 'You do not have enough coins for this yet.', level_too_low: ({ level }) => level ? `This opens at level ${num(level)}. You are on the way.` : 'This opens at a higher level.', already_owned: () => 'This is yours already.',
  rate_limited: () => 'That was a lot at once. Take a breath, then try again.', no_answer: () => 'The club did not answer. Try again in a moment.', server_error: () => 'Something went wrong at the club. Try again in a moment.', unauthorized: () => 'You are signed out. Open the page again to sign in.', too_large: () => 'This photo is too big. Try another one.'
}
export const why = (error, more = {}) => WHY[error?.code]?.(more) ?? (error?.message ? /[.!?]$/.test(error.message) ? error.message : `${error.message}.` : 'That did not work. Try again in a moment.')

// ---- what a number of minutes means today: said when the ring stands there. Never a reproach
export function today({ counted = 0, goal: g = 20, cap = 90 } = {}) {
  if (!counted) return { head: 'A new day', say: `${count(g, 'minute')} make it an active one.` }
  if (counted < g) return { head: `${count(g - counted, 'more minute')}`, say: 'and today is an active day.' }
  if (counted < cap) return { head: 'An active day', say: `Your ring is closed. Up to ${num(cap)} minutes count.` }
  return { head: 'What a day', say: 'Everything that counts is in. Now rest.' }
}
// somebody pinned up a note on the board (what one moved is told there too, and has its own card)
export const isNote = e => e.kind === 'post' && e.source === 'board' && !!e.subject?.ref && !!e.subject.title && e.actor !== '_game_master' && !/^\d+ min of /.test(e.subject.title)
export const percent = v => `${round(v * 100)} %`
