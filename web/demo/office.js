// SPDX-License-Identifier: Apache-2.0
// An office that lives in the page: for "Walk in" on the web page (site/), where somebody looks around with no server and no
// sign-in. The line to the office (public/link/link.js) takes this office's fetch and its WebSocket, so the tower does not know
// the difference. It answers as the Office Server does, by the same rules and in the same words (server/src/actions.ts and
// flight.ts), for one visitor and only as long as the page is open. Its people are made up. Nothing leaves the browser.
//
//   const office = new Office(); const link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket })
//
// The story of a visit (story()): the tank is nearly full, and a colleague waits at the visitor's desk with a question. The
// answer earns the first points, the colleague's work brings the last litres, and the red button lights up. After the flight
// the office goes on by itself (life()): somebody finishes something every few seconds, buys a hat, or asks.
import { HOUSE } from './house.js'
import { ASKS, FOLK, MINE, NEWS, TEAMS, WORK } from './folk.js'
const { ceil, floor, max, min, round } = Math, SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR, ME = 'you'
const iso = t => new Date(floor(t / SEC) * SEC).toISOString().replace('.000Z', 'Z'), copy = o => JSON.parse(JSON.stringify(o))
// the same luck in every visit: the office has one past, whoever comes in
const luck = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
// in the feed an item's slot is where one wears it (hat, back, pet) or the place it stands in (desk, floor)
const PLACES = ['desk', 'floor', 'shelf'], placeOf = it => PLACES.includes(it.slot) ? it.slot : null, wornAt = it => it.slot && !placeOf(it) ? it.slot : null
class No extends Error { constructor(code, message) { super(message); this.code = code } }
const no = (code, message) => { throw new No(code, message) }
const RULES = HOUSE.office.rules, PAYS = Object.fromEntries(RULES.earn.filter(r => r.xp).map(r => [r.on, r])), LEVELS = HOUSE.office.levels
// how a tool tells it, by the kind of the work: [what it is about, the words]
const SAYS = {
  merged: (w, n) => [{ kind: 'pull_request', ref: `${w.at}#${n}`, title: w.title }, `Merged ${w.title}`], approved: (w, n) => [{ kind: 'pull_request', ref: `${w.at}#${n}`, title: w.title }, `Approved ${w.title}`],
  changes_requested: (w, n) => [{ kind: 'pull_request', ref: `${w.at}#${n}`, title: w.title }, `Asked for changes on ${w.title}`], task_done: (w, n) => [{ kind: 'task', ref: `task-${n}`, title: w.title }, `Completed task: ${w.title}`],
  doc_posted: (w, n) => [{ kind: 'doc', ref: `docs/${n}`, title: `Plan: ${w.title}` }, `Wrote the plan for ${w.title}`], design_approved: (w, n) => [{ kind: 'design', ref: `design-${n}`, title: `Design: ${w.title}` }, `Approved the design of ${w.title}`],
  fast_answer: (w, n) => [{ kind: 'thread', ref: `t-${n}`, title: w.title }, `Answered in ${w.minutes ?? 1 + n % 9} min`], fix_shipped: (w, n) => [{ kind: 'pull_request', ref: `${w.at}#${n}`, title: w.title }, `Shipped the fix for ${w.title}`]
}
export class Office {
  // now, later, seed: for tests, which hold the clock themselves. calm: the past and the rules, but no story and no life
  // house: which look the visitor sees, for the news: what they tell has to be there
  constructor({ now = () => Date.now(), later = (s, f) => setTimeout(f, s * SEC), seed = 11, calm = false, house = false } = {}) {
    Object.assign(this, { now, later, calm, turn: 1, n: 200, lines: new Set(), begun: false, asked: 0 }); this.dice = luck(seed); const t = now()
    this.people = FOLK.map(p => ({ ...p, worn: { ...p.worn }, owned: [...new Set([...Object.values(p.worn ?? {}), ...(p.shown ?? []), ...(p.owned ?? [])])], shown: [...(p.shown ?? [])], books: { xp: 0, coins: p.coins ?? 0, gifts: 0, spent: 0, week: 0, lines: [] } })); this.by = new Map(this.people.map(p => [p.id, p]))
    this.events = []; this.waits = []; this.claps = 13; this.news = NEWS.map(({ days, house: own, ...n }) => ({ ...n, ...(house && own), at: iso(t - days * DAY) })); this.upgrades = copy(HOUSE.shop.upgrades).map(u => ({ ...u, funded: 0, donors: {} })); this.cards = copy(HOUSE.collectibles.cards)
    this.past(t); this.tank(t); this.bind()
  }
  // ---- two weeks of work before the visitor came: everybody a few things a day, in the hours of the day
  past(t) {
    const works = this.people.filter(p => p.id !== ME && p.owner !== ME && !p.fresh), R = this.dice, pace = 820 * MIN / works.length // one thing in 820 minutes, each of them
    for (let at = t - 13.6 * DAY; at < t - 9 * MIN; at += (0.35 + R() * 1.3) * pace) { if (new Date(at).getHours() < 8 || new Date(at).getHours() > 19) continue; const p = works[floor(R() * works.length)]; this.did(this.kind(), p.id, { at }) }
    const u = this.upgrades; Object.assign(u.find(u => u.id === 'espresso-bar') ?? u[0], { name: (u.find(u => u.id === 'espresso-bar') ?? u[0]).name }); const near = u.find(u => u.id === 'espresso-bar') ?? u[0]; near.donors = { ben: 60, cleo: 45, ada: near.goal - 60 - 45 - 20 }; near.funded = near.goal - 20
    // the visitor has been here for a few days: enough for level 2 and for something from the shops
    this.gift(ME, RULES.gifts.welcome, 'Welcome to the office', t - 3.2 * DAY); MINE.forEach(([kind, hours, work]) => this.did(kind, ME, { at: t - hours * HOUR, work }))
    this.events.sort((a, b) => a.at < b.at ? -1 : 1).splice(0, max(0, this.events.length - 160)); for (const p of this.people) p.books.lines.sort((a, b) => a.at < b.at ? 1 : -1)
  }
  kind() { const r = this.dice(); return r < 0.3 ? 'merged' : r < 0.52 ? 'approved' : r < 0.6 ? 'changes_requested' : r < 0.8 ? 'task_done' : r < 0.86 ? 'design_approved' : r < 0.9 ? 'doc_posted' : 'fast_answer' }
  work() { this.last = [...(this.last ?? []).slice(-14)]; let w; for (let i = 0; i < 9; i++) { w = WORK[floor(this.dice() * WORK.length)]; if (!this.last.includes(w)) break } this.last.push(w); return w }
  // the first tank: its fuel is the work since the last flight, and all but the story's last litres are in it
  tank(t) {
    const since = t - 6.2 * DAY, by = {}; for (const p of this.people) for (const l of p.books.lines) if (l.xp > 0 && Date.parse(l.at) > since) by[p.id] = (by[p.id] ?? 0) + l.xp; const fuel = Object.values(by).reduce((a, b) => a + b, 0), crew = this.crew()
    this.flight = { number: 4, goal: fuel + 4 + PAYS.fast_answer.xp + PAYS.merged.xp, fuel, by, since: iso(since), next: null, flown: [3, 2, 1].map((n, i) => ({ id: `flight-${n}`, number: n, at: iso(since - i * 6.9 * DAY), by: ['cleo', 'ben', 'ada'][i], crew: crew.filter((p, k) => p !== ME && (k + i) % (3 + i) !== 1), fuel: round(fuel * [0.87, 0.79, 0.67][i] / 10) * 10 })).map(f => ({ ...f, crew_count: f.crew.length })) }
  }
  crew() { return this.people.filter(p => !p.owner && p.state !== 'offline').map(p => p.id) }
  // as in the server: a flight names fifty of its crew, the visitor first, and counts everybody
  named(crew) { return (crew.length > 50 ? [ME, ...crew.filter(p => p !== ME)] : crew).slice(0, 50) }
  // ---- what the rules pay
  // somebody did something: its event, its points and its litres
  did(kind, id, { at = this.now(), work = this.work(), to } = {}) {
    const p = this.by.get(id), pays = PAYS[kind], xp = pays?.xp ?? 0, payee = this.by.get(p.owner ?? id), n = ++this.n, [subject, text] = SAYS[kind](work, n), e = { id: `e${n}`, at: iso(at), kind, actor: id, ...(to && { targets: [to] }), subject, text, source: 'demo', visibility: 'public', ...(xp && { score: { person: payee.id, xp, rule: pays.id } }) }
    if (xp) { payee.books.xp += xp; payee.books.coins += xp; if (at > this.now() - 7 * DAY) payee.books.week += xp; payee.books.lines.unshift({ at: e.at, rule: pays.id, xp, text: payee === p ? text : `${p.name}: ${text}`, event: e.id }); if (this.flight) { this.flight.fuel += xp; this.flight.by[payee.id] = (this.flight.by[payee.id] ?? 0) + xp } }
    this.keep(e); return e
  }
  // a page may stay open for days: what nobody sees any more goes
  keep(e) { this.events.push(e); if (this.begun && this.events.length > 400) this.events.splice(0, 200); if (this.begun) for (const { books: { lines } } of this.people) if (lines.length > 120) lines.length = 80 }
  gift(id, coins, text, at = this.now(), rule = 'gift') { const { books } = this.by.get(id); books.coins += coins; books.gifts += coins; books.lines.unshift({ at: iso(at), rule, coins, text }) }
  spend(id, coins, text, rule) { const { books } = this.by.get(id); if (books.coins < coins) no('not_enough_coins', `You need ${coins} coins.`); books.coins -= coins; books.spent += coins; if (coins) books.lines.unshift({ at: iso(this.now()), rule, coins: -coins, text }) }
  said(kind, id, text, more = {}) { const e = { id: `e${++this.n}`, at: iso(this.now()), kind, actor: id, text, source: 'office', visibility: 'public', ...more }; this.keep(e); return e }
  level(xp) { let n = 0; while (LEVELS[n + 1] && xp >= LEVELS[n + 1].xp) n++; const a = LEVELS[n], b = LEVELS[n + 1]; return { n: n + 1, name: a.name, progress: b ? round((xp - a.xp) / (b.xp - a.xp) * 100) / 100 : 1, next_xp: b?.xp ?? null } }
  // ---- the feed, as the server writes it
  feed() { return copy({ spec: 'agent-office-feed/0.1', generated_at: iso(this.now()), cursor: this.cursor, ...Object.fromEntries(Object.keys(this.parts).map(k => [k, this.parts[k]()])) }) }
  get cursor() { return `${this.turn}.${this.n}` }
  parts = {
    viewer: () => ({ person: ME, roles: ['member'], can: ['buy', 'wear', 'unwear', 'show', 'hide', 'donate', 'buy_collectible', 'rent_room', 'hello', 'clap', 'reply', 'request', 'ask_why', 'launch'] }),
    office: () => ({ ...HOUSE.office, id: 'walk-in', name: 'Paperplane Works', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', utc_offset_minutes: -new Date(this.now()).getTimezoneOffset(), work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], start: '00:00', end: '23:59' }, theme: { sign_text: 'PAPERPLANE', accent: '#ff7a4a' }, world: { theme: 'office', players: this.crew().length, full: false, activity: false }, packs: [], layout: { ref: 'default:studio', wings: TEAMS.map(([id, name]) => ({ id, name })) }, features: { shop: true, collectibles: true, matches: false, focus_rooms: true, smack: true, hello: true, claps: true, replies: true, whats_new: true, ask_why: true, flight: true, walk: true, board: false } }),
    people: () => this.people.map(p => ({ id: p.id, kind: p.owner ? 'agent' : 'human', name: p.name, ...(p.owner && { owner: p.owner }), avatar: { cast: `default:${p.cast}`, colour: p.colour, ...(p.worn.pet && { companion: `default:${p.worn.pet}` }), worn: p.worn }, wing: p.team, title: p.title, joined_at: iso(this.first - (p.fresh ? DAY : 90 * DAY)), ...(p.fresh && { new_until: iso(this.first + 6 * DAY) }) })),
    events: () => this.events.slice(-160), waits: () => this.waits,
    presence: () => Object.fromEntries(this.people.map(p => [p.id, { state: p.id === ME ? 'working' : p.state, since: iso(this.first - 40 * MIN), last_active_at: iso(p.state === 'offline' ? this.first - 9 * HOUR : this.now() - 2 * MIN), ...(p.state === 'working' && p.doing && { task: { title: p.doing }, activity: p.doing }) }])),
    scores: () => Object.fromEntries(this.people.filter(p => !p.owner).map(p => { const { xp, coins, gifts, spent, week, lines, asks = [] } = p.books; return [p.id, { xp, coins, level: this.level(xp), earned: xp, penalties: 0, gifts, spent, week, history: lines.slice(0, 50), ...(p.id === ME && { not_paid: [], asks: asks.slice(-5), asks_left: max(0, 5 - asks.length) }) }] })),
    team: () => { const day = k => iso(this.now() - k * DAY).slice(0, 10), week = this.events.filter(e => Date.parse(e.at) > this.now() - 7 * DAY), count = (l, ...k) => l.filter(e => k.includes(e.kind)).length, sum = this.people.reduce((a, p) => a + p.books.week, 0), L = RULES.office_levels; let n = 0; while (L[n + 1] && sum >= L[n + 1].score) n++; return { window_seconds: 604800, totals: { messages: week.length, approvals: count(week, 'approved'), merges: count(week, 'merged'), asks: 9, median_first_answer_seconds: 540, people: this.crew().length }, daily: [6, 5, 4, 3, 2, 1, 0].map(day).map(date => { const l = week.filter(e => e.at.startsWith(date)); return { date, messages: l.length, approvals: count(l, 'approved'), merges: count(l, 'merged'), asks: 0 } }), office_level: { n: n + 1, name: L[n].name, score: sum } } },
    shop: () => ({ ...HOUSE.shop, inventory: Object.fromEntries(this.people.filter(p => !p.owner).map(p => [p.id, { owned: p.owned, worn: p.worn, shown: p.shown }])), upgrades: this.upgrades }), rooms: () => HOUSE.rooms, collectibles: () => ({ ...HOUSE.collectibles, cards: this.cards }),
    whats_new: () => this.news, live: () => ({ watchers: [], shoppers: [], claps: this.claps }),
    flight: () => { const { next, ...f } = this.flight; return { ...f, ready: f.fuel >= f.goal, next: next && { id: next.id, number: next.number, at: next.at, left_ms: max(0, Date.parse(next.at) - this.now()), by: next.by } } }
  }
  // ---- the two ways the tower talks to its office
  bind() {
    const office = this; this.first = this.now(); const say = (status, b) => new Response(b === undefined ? null : JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } })
    this.fetch = async (url, { method = 'GET', body } = {}) => {
      const u = new URL(url, 'http://office.invalid'), at = u.pathname
      if (at === '/.well-known/agent-office') return say(200, { spec_versions: ['agent-office-feed/0.1'], server: { name: 'walk-in', version: '0' }, office: { name: 'Paperplane Works', world: { theme: 'office' } }, auth: { type: 'none' }, endpoints: { feed: '/v0/feed', actions: '/v0/actions', live: '/v0/live' } })
      if (at === '/v0/feed') return u.searchParams.get('since') === this.cursor ? say(304) : say(200, this.feed()); if (at === '/v0/actions' && method === 'POST') { const r = this.act(JSON.parse(body)); return say(r.ok ? 200 : 409, r) } return say(404, { error: { code: 'not_found', message: 'There is nothing here.' } })
    }
    this.WebSocket = class { constructor() { this.readyState = 0; setTimeout(() => { if (this.readyState) return; this.readyState = 1; office.lines.add(this); this.onopen?.({}) }, 0) } send(m) { office.hear(JSON.parse(m), this) } tell(m) { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }) } close() { if (this.readyState === 3) return; this.readyState = 3; office.lines.delete(this); this.onclose?.({ code: 1000 }) } }
  }
  hear(m, line) {
    if (m.t === 'hello') { line.tell({ t: 'welcome', cursor: this.cursor }); if (m.cursor !== this.cursor) line.tell({ t: 'feed', cursor: this.cursor, full: this.feed() }) } else if (m.t === 'ping') line.tell({ t: 'pong' })
    // the first step on their own feet: the visitor is in, and the story begins
    else if (m.t === 'walk' && m.p && !this.begun) { this.begun = true; if (!this.calm) this.story() }
  }
  // these parts are new: whoever has the tower open hears it
  tell(parts, ...events) { this.turn++; const m = copy({ t: 'feed', cursor: this.cursor, replace: Object.fromEntries(parts.map(k => [k, this.parts[k]()])), events: events.filter(Boolean) }); for (const l of [...this.lines]) l.tell(m) }
  // somebody finished something, now
  done(kind, id, more) { const e = this.did(kind, id, more), p = this.by.get(id); if (p.state !== 'working' && id !== ME) p.state = 'working'; this.tell(['scores', 'flight', 'team', 'presence'], e); return e }
  // ---- what the visitor does
  act({ id, type, ...r }) {
    const base = { spec: 'agent-office-feed/0.1', id }; try { const [parts = [], ...events] = this.does[type]?.(r, id) ?? no('invalid', 'Unknown action.'); if (parts.length || events.length) queueMicrotask(() => this.tell(parts, ...events)); return { ...base, ok: true, coins: this.by.get(ME).books.coins } } catch (e) { if (!(e instanceof No)) throw e; return { ...base, ok: false, error: { code: e.code, message: e.message } } }
  }
  item(id) { return HOUSE.shop.catalog.find(i => i.id === id) ?? no('not_found', 'There is no such item.') }
  buys(who, id) {
    const p = this.by.get(who), it = this.item(id); if (!it.price || p.owned.includes(id)) no('already_owned', 'You already have this.'); if ((it.level_min ?? 1) > this.level(p.books.xp).n) no('level_too_low', `You need level ${it.level_min}.`)
    this.spend(who, it.price, `Bought ${it.name}`, 'buy'); p.owned.push(id); if (wornAt(it) && (it.auto_wear || !p.worn[it.slot])) p.worn[it.slot] = id; return [['shop', 'scores', 'people'], this.said('purchase', who, `${p.name} bought ${it.name}`, { subject: { kind: 'other', ref: id, title: it.name } })]
  }
  does = {
    buy: r => this.buys(ME, r.item), wear: r => { const p = this.by.get(ME), it = this.item(r.item); if (!wornAt(it)) no('invalid', 'This item is not worn.'); if (it.price && !p.owned.includes(it.id)) no('forbidden', 'You do not own this item.'); p.worn[it.slot] = it.id; return [['shop', 'people']] }, unwear: r => { delete this.by.get(ME).worn[r.slot]; return [['shop', 'people']] },
    show: r => {
      const p = this.by.get(ME), it = this.item(r.item), D = HOUSE.shop.desk, place = placeOf(it); if (!place) no('invalid', 'This item does not go on a desk.'); if (!p.owned.includes(it.id)) no('forbidden', 'You do not own this item.'); if (p.shown.includes(it.id)) return []
      const there = p.shown.filter(i => placeOf(this.item(i)) === place).length, big = D.big_desks.some(b => p.owned.includes(b)); if (place === 'desk' && there >= (big ? D.big_spots : D.spots)) no('invalid', 'Your desk is full.'); if (place === 'floor' && there >= D.floor_spots) no('invalid', 'There is no more floor space at your desk.'); p.shown.push(it.id); return [['shop']]
    },
    hide: r => { const p = this.by.get(ME); p.shown = p.shown.filter(i => i !== r.item); return [['shop']] },
    donate: r => { const u = this.upgrades.find(u => u.id === r.upgrade) ?? no('not_found', 'There is no such upgrade.'), coins = min(Number(r.coins), u.goal - u.funded); if (u.funded >= u.goal) no('invalid', 'This upgrade is already done.'); if (!(coins >= 1)) no('invalid', 'Give at least 1 coin.'); this.spend(ME, coins, `Gave ${coins} to ${u.name}`, 'donate'); return this.gives(ME, u, coins) },
    rent_room: () => no('level_too_low', `Rooms open at level ${HOUSE.rooms[0]?.level_min ?? 6}.`),
    hello: r => { const p = this.by.get(r.person) ?? no('not_found', 'There is no such person here.'), me = this.by.get(ME), coins = Number(r.coins ?? 0); if (!p.fresh) no('invalid', `${p.name} is not new any more.`); if (p.hello) no('invalid', `You already said hello to ${p.name}.`); if (!(coins >= 0 && coins <= RULES.gifts.hello_max)) no('invalid', `Give 0 to ${RULES.gifts.hello_max} coins.`); this.spend(ME, coins, `Said hello to ${p.name}`, 'hello_given'); p.hello = true; if (coins) this.gift(p.id, coins, `${me.name} said hello`, this.now(), 'hello'); return [['scores'], this.said('hello', ME, `${me.name} said hello to ${p.name}`, { targets: [p.id] })] },
    clap: () => { this.claps++; return [['live']] },
    request: (r, id) => { const text = String(r.text ?? '').trim(); if (!text || text.length > 280) no('invalid', 'Write 1 to 280 characters.'); this.news.unshift({ id: `req:${id}`, at: iso(this.now()), kind: 'request', title: text.slice(0, 120), body: text, by: 'You', state: 'open', mine: true }); return [['whats_new']] },
    ask_why: (r, id) => { const { books } = this.by.get(ME), question = String(r.text ?? '').replace(/\s+/g, ' ').trim(), at = iso(this.now()); if (!question || question.length > 300) no('invalid', 'Write 1 to 300 characters.'); books.asks ??= []; if (books.asks.length >= 5) no('rate_limited', 'You can ask 5 questions a day. Ask again tomorrow.'); const l = books.lines.find(l => l.xp > 0); books.asks.push({ id: `wy:${id}`, at, question, state: 'answered', answered_at: at, answer: `Points come from finished work: ${RULES.earn.filter(r => r.xp).slice(0, 4).map(r => `${r.id.replace(/_/g, ' ')} +${r.xp}`).join(', ')}.${l ? ` Your newest line is "${l.text}", +${l.xp}.` : ''} Being online earns nothing.` }); return [['scores']] },
    reply: r => { const w = this.waits.find(w => w.id === r.wait && w.to.includes(ME)) ?? no('not_found', 'This ask is closed or unknown.'); this.waits = this.waits.filter(q => q !== w); const e = this.did('fast_answer', ME, { to: w.from, work: { title: w.subject.title, minutes: max(1, round((this.now() - Date.parse(w.since)) / MIN)) } }); this.later(0.1, () => w.then?.(r.choice === 'yes' ? 'yes' : r.choice === 'no' ? 'no' : 'message')); return [['waits', 'scores', 'flight'], e] },
    launch: () => {
      const f = this.flight; if (f.next) return []; if (f.fuel < f.goal) no('locked', `The tank is not full yet: ${f.fuel} of ${f.goal}.`); const at = ceil(this.now() / SEC) * SEC + RULES.flight.countdown_seconds * SEC; f.next = { id: `flight-${f.number}`, number: f.number, at: iso(at), by: ME, crew: this.crew() }; this.later((at - this.now()) / SEC, () => this.takeOff()); return [['flight']]
    },
    buy_collectible: r => { const c = this.cards.find(c => c.id === r.card) ?? no('not_found', 'There is no such card.'); if (c.locked) no('season_locked', c.lock_reason); this.spend(ME, c.price, `Collected ${c.name}`, 'buy_collectible'); c.owner = ME; return [['collectibles', 'scores', 'shop'], this.said('collectible_bought', ME, `You collected ${c.name}`, { subject: { kind: 'other', ref: c.id, title: c.name } })] }
  }
  gives(who, u, coins) { u.funded += coins; u.donors[who] = (u.donors[who] ?? 0) + coins; const { name } = this.by.get(who), done = u.funded >= u.goal; if (done) u.done = true; return [['shop', 'scores'], this.said('donation', who, done ? `${name} gave ${coins} coins and unlocked ${u.name} for the office!` : `${name} gave ${coins} coins to ${u.name}`, { subject: { kind: 'other', ref: u.id, title: u.name } })] }
  // the lift-off: the goal burns, everybody aboard gets the gift, what is above it stays for the next flight
  takeOff() {
    const f = this.flight, { next } = f, left = f.fuel - f.goal, { gift } = RULES.flight; for (const p of next.crew) this.gift(p, gift, `Flight ${f.number}: crew bonus`, Date.parse(next.at), 'flight_gift')
    f.flown.unshift({ id: next.id, number: next.number, at: next.at, by: next.by, crew: this.named(next.crew), crew_count: next.crew.length, fuel: f.goal }); Object.assign(f, { number: f.number + 1, goal: 90, fuel: left, by: left ? { [ME]: left } : {}, since: next.at, next: null })
    this.tell(['flight', 'scores'], this.said('launched', next.by, `You launched flight ${next.number} with ${next.crew.length} aboard`, { subject: { kind: 'other', ref: next.id, title: `Flight ${next.number}` } }))
  }
  // ---- what happens by itself
  // somebody walks over with a question. then(choice): what they do with the answer
  asks({ from, title, text, minutes = 0.2, then }) { const w = { id: `w_${++this.n}`, from, to: [ME], since: iso(this.now() - minutes * MIN), kind: 'question', subject: { kind: 'thread', ref: `t-${this.n}`, title }, text, visibility: 'public', penalty: { now: 0, cap: RULES.waits.cap, clock_seconds: round(minutes * 60), grace_seconds: RULES.waits.grace_hours * 3600 }, reply: { options: ['yes', 'no', 'message'] } }; Object.defineProperty(w, 'then', { value: then, enumerable: false }); this.waits = [...this.waits, w]; return w }
  story() {
    const { fuel, goal } = this.flight, last = { at: 'web', title: 'Checkout in one step' }; let went = false
    // the last litres: the work that the visitor said yes to (or, after a no, a few words or no answer at all, somebody else's)
    const full = (kind, who, work) => { if (went) return; went = true; this.done(kind, who, { work }); const lack = this.flight.goal - this.flight.fuel; if (lack > 0) this.later(3, () => this.done('fast_answer', 'cleo', { to: 'finn' })); this.askedAt = this.now(); this.later(8, () => this.life()) }
    this.later(1.5, () => { const w = this.asks({ from: 'ben', minutes: 2, title: 'Shall we ship the new checkout today?', text: 'It is tested and ready. I only need your yes.', then: choice => { this.later(2.6, () => { if (choice !== 'yes') return full('design_approved', 'cleo', { title: 'A calmer start page' }); if (went) this.done('merged', 'ben', { work: last }); else full('merged', 'ben', last) }) } }); this.tell(['waits']); return w })
    this.later(5, () => this.done('approved', 'dora', { work: { at: 'api', title: 'Faster search' } })); this.later(100, () => full('design_approved', 'cleo', { title: 'A calmer start page' })); return { fuel, goal }
  }
  life() {
    const R = this.dice, f = this.flight, pick = l => l[floor(R() * l.length)], here = this.people.filter(p => p.id !== ME && !['offline', 'away'].includes(p.state)), r = R(); this.later(6 + R() * 6, () => this.life())
    if (f.next) return
    if (!this.waits.some(w => w.to.includes(ME)) && this.now() - (this.askedAt ?? 0) > 70 * SEC && this.asked < ASKS.length) { const { yes, no: nope, ...a } = ASKS[this.asked++]; this.askedAt = this.now(); this.asks({ ...a, then: c => { const d = c === 'no' ? nope : yes; if (d) this.later(4, () => this.done(d[0], d[1], { work: { at: 'web', title: d[2] } })) } }); return this.tell(['waits']) }
    if (r < 0.1) { const p = pick(here.filter(p => !p.owner)), it = pick(HOUSE.shop.catalog.filter(i => i.slot && i.tab === 'wear' && !p.owned.includes(i.id) && i.price <= p.books.coins && (i.level_min ?? 1) <= this.level(p.books.xp).n)); if (it) { delete p.worn[it.slot]; return this.tell(...this.buys(p.id, it.id)) } }
    if (r < 0.17) { this.claps++; return this.tell(['live']) }
    if (r < 0.3) { const p = pick(here); if (p.state === 'working') p.state = 'around'; else { p.state = 'working'; p.doing = this.work().title } return this.tell(['presence']) }
    if (r < 0.36) { const u = this.upgrades.find(u => u.funded < u.goal && u.id !== 'espresso-bar'), p = pick(here.filter(p => !p.owner && p.books.coins > 30)); if (u && p) { const c = min(5 + floor(R() * 4) * 5, u.goal - u.funded); this.spend(p.id, c, `Gave ${c} to ${u.name}`, 'donate'); return this.tell(...this.gives(p.id, u, c)) } }
    this.done(this.kind(), pick(here).id)
  }
}
