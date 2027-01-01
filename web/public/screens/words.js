// SPDX-License-Identifier: Apache-2.0
// Words for numbers, times and things. Nothing in here touches the page, so node can test it (web/test/screens.test.mjs).
export const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR
const FEW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

// ---- the language of numbers and dates: the browser's own, or what the settings say
let lang, made = new Map()
export const speak = l => { lang = l || undefined; made.clear() }
const format = (Kind, how) => { const k = Kind.name + JSON.stringify(how); let f = made.get(k); if (!f) { try { f = new Kind(lang, how) } catch { f = new Kind(undefined, { ...how, timeZone: undefined }) } made.set(k, f) } return f }
export const num = (n, how) => format(Intl.NumberFormat, { numberingSystem: 'latn', maximumFractionDigits: 0, ...how }).format(n)
export const signed = n => n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : '0'
// 1 coin, 40 coins
const ORDER = new Intl.PluralRules('en', { type: 'ordinal' }), END = { one: 'st', two: 'nd', few: 'rd', other: 'th' }
/** 1st, 2nd, 3rd, 4th, 11th, 21st */
export const nth = n => `${num(n)}${END[ORDER.select(n)]}`
export const count = (n, one, more = `${one}s`) => `${num(n)} ${Math.abs(n) === 1 ? one : more}`
// one, two … twelve, then figures
export const few = n => FEW[n] ?? num(n)
export const list = (l, and = 'and') => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${and} ${l.at(-1)}`
// a sentence ends with one mark, never with two
export const full = s => /[.!?…。！？]\s*$/.test(s) ? s : `${s}.`
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s
// Beep's desk, Team reviews' desk
export const whose = name => `${name}'${/s$/i.test(name) ? '' : 's'}`
// an error in words for people: what the office (or the line to it) said, never what the browser or the program calls it
export const said = (e, other = 'That did not work. Try again in a moment.') => { if (typeof e?.status === 'number' && e.message) return e.message; if (e) console.error(e); return other }

// ---- times. `zone` is the office: { timezone, utc_offset_minutes, utc_offset_change }
const at = t => typeof t === 'number' ? t : t instanceof Date ? +t : Date.parse(t ?? '')
// How far the clock of the office is from UTC at a moment, in minutes. The browser knows the rules of its time zone, also the ones
// of last spring; if it does not know that zone, the feed says how far it is now and when that changes next.
const known = new Map()
export function offsetOf(t, zone) {
  if (!zone) return 0; const name = zone.timezone, quarter = Math.floor(t / (15 * MIN)); if (name && known.get(name) !== null) {
    let l = known.get(name); if (!l || l.size > 5000) known.set(name, l = new Map()); let m = l.get(quarter); if (m !== undefined) return m
    try { const said = new Intl.DateTimeFormat('en-US', { timeZone: name, timeZoneName: 'longOffset' }).formatToParts(quarter * 15 * MIN).find(p => p.type === 'timeZoneName').value, q = /^GMT(?:([+-])(\d\d):(\d\d))?/.exec(said); m = q[1] ? (q[1] === '-' ? -1 : 1) * (q[2] * 60 + +q[3]) : 0; l.set(quarter, m); return m } catch { known.set(name, null) }
  }
  const next = zone.utc_offset_change; return next && t >= at(next.at) ? next.utc_offset_minutes : zone.utc_offset_minutes ?? 0
}
const shift = (t, zone) => { t = at(t); return Number.isFinite(t) ? t + offsetOf(t, zone) * MIN : t }
// the number of a day in the office's own time: two moments of one day have the same
export const dayOf = (t, zone) => Math.floor(shift(t, zone) / DAY)
const date = (t, zone, how) => format(Intl.DateTimeFormat, { ...how, timeZone: 'UTC', calendar: 'gregory', numberingSystem: 'latn' }).format(shift(t, zone))
export const clock = (t, zone) => date(t, zone, { hour: 'numeric', minute: '2-digit' })
export const day = (t, zone, now) => { const d = dayOf(t, zone), n = dayOf(now, zone); return d === n ? 'Today' : d === n - 1 ? 'Yesterday' : d === n + 1 ? 'Tomorrow' : date(t, zone, { weekday: 'short', day: 'numeric', month: 'short' }) }
export const weekday = (n, how = 'short') => format(Intl.DateTimeFormat, { weekday: how, timeZone: 'UTC' }).format(n * DAY + HOUR)
export const when = (t, zone, now) => `${day(t, zone, now)}, ${clock(t, zone)}`
// how long ago, in as few words as possible
export function ago(t, now) {
  const s = Math.max(0, now - at(t)); if (Number.isNaN(s)) return ''
  if (s < 45_000) return 'just now'; if (s < 59.5 * MIN) return `${num(Math.max(1, Math.round(s / MIN)))} min ago`; if (s < 23.5 * HOUR) return `${num(Math.round(s / HOUR))} h ago`
  const d = Math.max(1, Math.round(s / DAY)); if (d < 14) return `${count(d, 'day')} ago`; return `${num(Math.round(d / 7))} weeks ago`
}
// a length of time: 45 min, 2 h 10 min, 3 days
export function long(ms) {
  const m = Math.max(0, Math.round(ms / MIN)); if (m < 1) return 'less than a minute'; if (m < 60) return `${num(m)} min`
  const h = Math.floor(m / 60); if (h < 10 && m % 60) return `${num(h)} h ${num(m % 60)} min`; if (h < 48) return `${num(Math.round(m / 60))} h`; return count(Math.round(h / 24), 'day')
}

// ---- people
export const first = name => { const w = String(name ?? '').trim().split(/\s+/); return w[0] && !/^\p{L}{1,3}\.$/u.test(w[0]) ? w[0] : String(name ?? '') }
export const STATE = { working: 'Working', around: 'Around', away: 'Away', offline: 'Offline' }

// ---- what pays: what one did, for one and for many
export const DID = {
  merged: ['merge', 'merges', 'A pull request of yours is merged'], approved: ['approval', 'approvals', 'You approve somebody’s change'], changes_requested: ['review that asks for changes', 'reviews that ask for changes', 'You ask for changes in a review'],
  fast_answer: ['quick answer', 'quick answers', 'You answer somebody’s question within 15 minutes'], task_done: ['finished task', 'finished tasks', 'You finish a task'], doc_posted: ['document', 'documents', 'You post a document'], design_approved: ['approved design', 'approved designs', 'A design of yours is approved'],
  fix_shipped: ['shipped fix', 'shipped fixes', 'A fix of yours ships'], post: ['claim', 'claims', 'You claim points for something special'], released: ['release', 'releases', 'A release of yours goes out'], closed: ['closed issue', 'closed issues', 'You close an issue'], answer: ['answer', 'answers', 'You answer a question'], commit: ['commit', 'commits', 'You commit something without a pull request']
}
export const did = (kind, n = 1) => { const w = DID[kind]; return w ? w[n === 1 ? 0 : 1] : String(kind).replace(/_/g, ' ') }

// ---- things
export const RARITY = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', unique: 'One of one' }
export const SLOT = {
  hat: 'Worn on the head', back: 'Worn on the back', aura: 'A glow around you', outfit: 'An outfit', deskset: 'Your desk', chair: 'Your chair', pet: 'Follows you around', smack: 'What you tap late people with', desk: 'Stands on your desk', floor: 'Stands beside your desk', gear: 'Always at your desk',
  shirt: 'Worn on the body', feet: 'Worn on your feet', hands: 'Worn on your hands', neck: 'Worn around your neck', celebration: 'What you do when you win', shelf: 'Stands on the trophy shelf', racket: 'What you play padel with'
}
// where a thing goes: worn by somebody, put down at a desk, or simply there
export const wearable = i => !!i?.slot && !['desk', 'floor', 'gear', 'shelf'].includes(i.slot)
export const placed = i => ['desk', 'floor', 'shelf'].includes(i?.slot)
export const verbs = i => placed(i) ? { buy: 'Buy and place', on: i.slot === 'desk' ? 'Put on my desk' : i.slot === 'floor' ? 'Put beside my desk' : 'Put on the shelf', off: 'Put it away' } : wearable(i) ? i.slot === 'pet' ? { buy: 'Take it home', on: 'Come with me', off: 'Stay at home' } : ['chair', 'deskset', 'smack', 'racket'].includes(i.slot) ? { buy: 'Buy and use', on: 'Use it', off: 'Stop using it' } : { buy: 'Buy and wear', on: 'Wear it', off: 'Take it off' } : { buy: 'Buy it', on: '', off: '' }
