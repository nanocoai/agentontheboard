// SPDX-License-Identifier: Apache-2.0
// The one thing worth doing now: a friendly line with one button, never a list. What cannot wait comes first. Whoever puts one
// away sees the next. Nothing in here touches the page, so node tests it.
//   offers(club, { place, put, steps, invite }) → [{ id, who, sign, line, act, go: [panel, data] | () => … | court: its room | href: a page beside this one, live: the match that one sees at once, hot, once: a press puts it away }]     line: texts and people
import { dayOf } from '../screens/words.js'
import { MIN, count, did, goal, isNote, soon } from './words.js'
const mins = t => (Date.parse(t) || 0) / MIN
// the other one of my match stands on the court already and waits for me: { id, other, stake, room } or null
export const calls = (club, place = null) => club.bets.find(b => b.way === 'on' && place?.game?.room !== b.room && club.courts.some(c => c.id === b.room && c.waiting && c.people.some(p => p.id === b.other))) ?? null
export const callsYou = b => `waits for you on the court${b.stake ? `, for ${count(b.stake, 'coin')}` : ''}.`
export function offers(club, { place = null, put = new Set(), steps = [], seen = () => false, invite = null } = {}) {
  const l = [], { fixture, tank, bets, waiting, purse, sport, guest } = club, FOR_ALL = true, add = (o, all) => { if ((all || !guest) && !put.has(o.id)) l.push(o) } /* (a guest is asked for nothing that only the people of the club can do) */, now = club.now, name = m => [m.home.name, m.away.name], court = sport === 'soccer' ? 'pitch' : 'court'
  // a friend waits: before everything else. (An id of its own: whoever put the quieter card away sees this one)
  const call = calls(club, place); if (call) add({ id: `calls ${call.id}`, who: call.other, sign: 'padel', line: [{ person: call.other }, ` ${callsYou(call)}`], act: 'Play', court: call.room, hot: true })
  // a match runs, or begins in a moment
  if (fixture.live) { const [a, b] = name(fixture.live); add({ id: `live ${fixture.live.id}`, sign: 'match', line: [{ team: a, side: 'home' }, ' play ', { team: b, side: 'away' }, ' right now.'], act: 'Watch', live: fixture.live.id, go: ['match', { id: fixture.live.id }], hot: true }, FOR_ALL) }
  // somebody said yes to me: the court waits. Somebody asks me
  for (const b of bets.filter(b => b.way === 'on' && b !== call)) add({ id: `on ${b.id}`, who: b.other, sign: 'padel', line: [{ person: b.other }, ` is ready. The court is yours.`], act: 'Play', go: ['play', { bet: b.id }], hot: true })
  for (const b of bets.filter(b => b.way === 'in')) add({ id: `in ${b.id}`, who: b.other, sign: 'padel', line: [{ person: b.other }, b.stake ? ` asks for a match. ${count(b.stake, 'coin')} each.` : ' asks for a match, just for fun.'], act: 'Answer', go: ['play', { bet: b.id }], hot: true })
  const n = fixture.next, left = n ? mins(n.at) - now / MIN : Infinity; if (!fixture.live && n && left < 15) { const [a, b] = name(n); add({ id: `soon ${n.id}`, sign: 'match', line: [{ team: a, side: 'home' }, ' play ', { team: b, side: 'away' }, ` ${left < 1 ? 'in a moment' : soon(n.at, now, club.office, dayOf)}.`], act: fixture.playing ? 'You play!' : 'Take a seat', go: ['match', { id: n.id }], hot: true }, FOR_ALL) }
  // a guest reads once why nobody here asks for anything, and has robots to play with
  if (guest) add({ id: 'guest', sign: 'hello', line: ['You are a guest here. Only the people of this club play together.'], act: 'Try a game', go: ['play', {}], once: true }, FOR_ALL)
  if (tank.on && tank.ready && !tank.next) add({ id: `ready ${tank.number}`, sign: sport === 'soccer' ? 'whistle' : 'bell', line: [sport === 'soccer' ? 'Sold out! Every seat is taken.' : 'The whale is awake. The bell is ready.'], act: sport === 'soccer' ? 'Whistle' : 'Ring it', go: ['journey', {}], hot: true })
  // a teammate moved and waits for a yes
  for (const w of waiting) add({ id: `waits ${w.thread}`, who: w.person, sign: 'photo', line: [{ person: w.person }, ` told us of ${did(w.minutes, w.kind)}. Do you believe it?`], act: 'Have a look', go: ['believe', { thread: w.thread }] })
  for (const s of steps) add(s)
  // nobody else is here yet, and I am the one who can let them in (invite: the page where friends get in; who may not let them in has none)
  if (club.alone && invite) add({ id: 'invite', sign: 'hello', line: ['You are the first one here. A club needs friends.'], act: 'Invite them', href: invite })
  // somebody new; nobody has to come in alone
  for (const p of club.players) if (p.fresh && !p.me) add({ id: `new ${p.id}`, who: p.id, sign: 'hello', line: [{ person: p.id }, ' is new here.'], act: 'Say hello', go: ['person', { id: p.id }] })
  // somebody pinned up a note
  const note = (club.feed.events ?? []).filter(e => isNote(e) && e.actor !== club.me && now - Date.parse(e.at) < 30 * 60 * MIN).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0], paper = note?.subject.ref.replace(/^board:/, ''); if (note) add({ id: `note ${paper}`, who: note.actor, sign: 'board', line: [{ person: note.actor }, ' wrote: ', { said: note.subject.title }], act: 'Answer', go: ['talk', { id: paper }] })
  // what happened while one was away: the club's match, when it is over and one has not seen it (never its score)
  const last = fixture.last; if (last && now - Date.parse(last.ends_at ?? last.at) < 36 * 60 * MIN && last.kind !== 'practice' && !seen(last)) add({ id: `seen ${last.id}`, sign: 'match', line: [{ team: last.home.name, side: 'home' }, ' played ', { team: last.away.name, side: 'away' }, '.'], act: 'See how it went', go: ['match', { id: last.id }] }, FOR_ALL)
  // somebody plays right now, and there is a place
  const on = place?.game === null && club.courts.find(c => !c.bet && !c.mine && c.people.length && c.seats.includes(null)); if (on) { const [a, b, ...more] = on.people; add({ id: `court ${a.id}`, who: a.id, sign: sport, line: [{ person: a.id }, ...b ? more.length ? [`, `, { person: b.id }, ` and ${more.length > 1 ? 'others' : 'one more'} play. Join them!`] : [' and ', { person: b.id }, ' play. Join them!'] : [` is on the ${court}. Join in!`]], act: 'Play too', go: ['play', {}] }) }
  const w = club.weekly.filter(c => !c.done && c.share >= 0.7).sort((a, b) => b.share - a.share)[0]; if (w) add({ id: `week ${w.id}`, sign: 'medal', line: [`${w.title}: ${count(w.goal - w.mine, 'more')} to go, then ${count(w.coins, 'coin')} are yours.`.replace(/ mores? to go/, ' to go')], act: 'Show me', go: ['me', { tab: 'week' }] })
  const { things } = club.shop, dream = things.filter(t => t.can === 'buy' && t.price >= 30 && t.slot !== 'shelf').sort((a, b) => b.price - a.price)[0]; if (dream && purse.coins >= 60) add({ id: `can ${dream.id}`, sign: 'shop', line: [`You can afford the ${dream.name} now.`], act: 'Look at it', go: ['shop', { id: dream.id }] })
  if (!club.moved().today.counted) add({ id: `today ${club.day()}`, sign: 'moved', line: ['Did you move today? Everything counts, a walk too.'], act: 'Tell the club', go: ['moved', {}] })
  if (n && left < 60 * 36) add({ id: `next ${n.id}`, sign: 'match', line: [{ team: n.home.name, side: 'home' }, ' play ', { team: n.away.name, side: 'away' }, ` ${soon(n.at, now, club.office, dayOf)}.`], act: fixture.playing ? 'You play!' : 'Have a look', go: ['match', { id: n.id }] }, FOR_ALL)
  add({ id: 'play', sign: sport, line: [!guest ? `The ${court} is free.` : `${sport === 'soccer' ? 'Seven robots look for number eight' : 'Three robots look for a fourth'}.`], act: 'Play', go: ['play', {}] }, FOR_ALL)
  return l
}
// the seconds to the lift-off, 0 when nobody rang. Never more than the club counts: a page may know the club's clock a little wrong
export const lift = club => { const n = club.tank.next; return n ? Math.max(0, Math.min(Math.ceil(n.left / 1000), club.office.rules?.flight?.countdown_seconds ?? 12)) : 0 }
// what one hears of the tank: "43 more to the Moon"
export const tankSays = ({ tank, sport }, short = false) => { const g = goal(sport, tank.number), left = Math.max(0, tank.goal - tank.fuel), full = tank.phase === 'ready'; return sport === 'soccer' ? full ? ['Sold out', short ? 'Who whistles?' : 'Somebody has to whistle'] : [left, short ? g.to.replace('until', 'to') : `more ${g.to}`] : full ? ['Full of light', short ? 'Who rings?' : 'Somebody has to ring'] : [left, short ? g.to : `more ${g.to}`] }
