// SPDX-License-Identifier: Apache-2.0
// An office that lives in the page: for the demo on the web page (site/), where somebody looks around with no server and no
// sign-in. The line to the office (public/link/link.js) takes this office's fetch and its WebSocket, so the house does not know
// the difference. It answers as the Office Server does, by the same rules and in the same words (server/src/actions.ts and
// flight.ts), for one visitor and only as long as the page is open. Its people are made up. Nothing leaves the browser.
//
//   const office = new Office(); const link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket })
//
// The story of a visit (story()): the bar for the next floor is nearly full, and a colleague waits at the visitor's desk with a
// question. The answer earns the first points, the colleague's work brings the last ones, and the button lights up. After that
// the office goes on by itself (life()): somebody finishes something every few seconds, buys a hat, or asks. And whoever buys big
// furniture puts it together (hurry()): what takes days in an office of one's own takes a minute here.
import { BUILT, EVERY, choicesFor, hallName, steeper, velocityOf, worldOf } from './builds.js'
import { HOUSE } from './house.js'
import { ASKS, BEN, FOLK, MINE, NEWS, TEAMS, WORK } from './folk.js'
import { HOMES, arranged, moved, moving } from './homes.js'
import { FACES, LOGOS, kind, look } from './faces.js'
const { ceil, floor, max, min, round } = Math, SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR, ME = 'you'
const iso = t => new Date(floor(t / SEC) * SEC).toISOString().replace('.000Z', 'Z'), copy = o => JSON.parse(JSON.stringify(o))
// the same luck in every visit: the office has one past, whoever comes in
const luck = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
// in the feed an item's slot is where one wears it (hat, back, pet) or the place it stands in (desk, floor)
const PLACES = ['desk', 'floor', 'shelf'], placeOf = it => PLACES.includes(it.slot) ? it.slot : null, wornAt = it => it.slot && !placeOf(it) ? it.slot : null
// what the desk of an agent takes
const forDesk = it => ['desk', 'floor', 'deskset', 'chair'].includes(it.slot)
// what is on sale, as the shop shows it to somebody of this level
const sale = (list, level) => list.map(i => (i.level_min ?? 1) > level ? { ...i, locked: true, lock_reason: `Level ${i.level_min} needed` } : i)
class No extends Error { constructor(code, message) { super(message); this.code = code } }
export const no = (code, message) => { throw new No(code, message) }
const ROOMS = HOUSE.shop.homes, RULES = HOUSE.office.rules, PAYS = Object.fromEntries(RULES.earn.filter(r => r.xp).map(r => [r.on, r])), LEVELS = HOUSE.office.levels
// how a tool tells it, by the kind of the work: [what it is about, the words]
const SAYS = {
  merged: (w, n) => [{ kind: 'pull_request', ref: `${w.at}#${n}`, title: w.title }, `Merged ${w.title}`], approved: (w, n) => [{ kind: 'pull_request', ref: `${w.at}#${n}`, title: w.title }, `Approved ${w.title}`],
  changes_requested: (w, n) => [{ kind: 'pull_request', ref: `${w.at}#${n}`, title: w.title }, `Asked for changes on ${w.title}`], task_done: (w, n) => [{ kind: 'task', ref: `task-${n}`, title: w.title }, `Completed task: ${w.title}`],
  doc_posted: (w, n) => [{ kind: 'doc', ref: `docs/${n}`, title: `Plan: ${w.title}` }, `Wrote the plan for ${w.title}`], design_approved: (w, n) => [{ kind: 'design', ref: `design-${n}`, title: w.title }, `Design approved: ${w.title}`],
  fast_answer: (w, n) => [{ kind: 'thread', ref: `t-${n}`, title: w.title }, `Answered in ${w.minutes ?? 1 + n % 9} min`], fix_shipped: (w, n) => [{ kind: 'pull_request', ref: `${w.at}#${n}`, title: w.title }, `Shipped the fix for ${w.title}`]
}
// what an office begins with: its name, its floors, its people. These are made up; repo-office.js takes them from a public repository
const MADE_UP = { id: 'walk-in', name: 'Paperplane Works', sign: 'PAPERPLANE', teams: TEAMS, folk: FOLK, homes: HOMES, faces: FACES, news: NEWS, links: { world: 'https://world.invalid/table' }, features: {} }
export class Office {
  // now, later, seed: for tests, which hold the clock themselves. calm: the past and the rules, but no story and no life
  // house: which look the visitor sees, for the news: what they tell has to be there. blood: the one who writes Blood is the first who waits for the visitor, and not Ben. countdown: its seconds, for a page that has less time
  constructor({ now = () => Date.now(), later = (s, f) => setTimeout(f, s * SEC), seed = 11, calm = false, house = false, blood = false, countdown = RULES.flight.countdown_seconds, world = MADE_UP } = {}) {
    Object.assign(this, { now, later, calm, countdown, world, turn: 1, n: 200, lines: new Set(), begun: false, asked: 0, kits: [] /* what the visitor still puts together, as in server/src/kits.ts: [thing, parts in it, parts it has] */, things: world.whole ? ROOMS.things.map(({ parts, ...t }) => t) : ROOMS.things }); this.dice = luck(seed); this.list = blood ? [ASKS[0], BEN, ...ASKS.slice(1)] : [BEN, ...ASKS]; const t = now()
    this.people = world.folk.map(p => ({ ...p, worn: { ...p.worn }, owned: [...new Set([...Object.values(p.worn ?? {}), ...(p.shown ?? []), ...(p.owned ?? [])])], shown: [...(p.shown ?? [])], books: { xp: 0, coins: p.coins ?? 0, gifts: 0, spent: 0, week: 0, lines: [] } })); this.by = new Map(this.people.map(p => [p.id, p]))
    this.events = []; this.waits = []; this.claps = 13; this.news = world.news.map(({ days, house: own, ...n }) => ({ ...n, ...(house && own), at: iso(t - days * DAY) })); this.upgrades = copy(HOUSE.shop.upgrades).map(u => ({ ...u, funded: 0, donors: {} })); this.cards = copy(HOUSE.collectibles.cards)
    // the rooms of their own: what stands in one has been bought, with what they had earned before
    this.homes = Object.fromEntries(Object.entries(world.homes).map(([id, { days, xp, ...h }]) => { const p = this.by.get(id), at = iso(t - days * DAY); p.books.xp += xp; p.books.spent += xp; p.owned.push(...new Set(h.things.map(l => l[0]).filter(i => !p.owned.includes(i) && !ROOMS.things.find(t => t.id === i)?.free))); return [id, { since: at, at, forks: 0, ...copy(h) }] }))
    // the files of looks, for as long as the page is open: the logos of the agents who drew one, and what the visitor sends
    this.files = new Map(); for (const [id, face] of Object.entries(world.faces)) this.by.get(id).look = { ...face, ...(face.logo && { logo: this.file(new TextEncoder().encode(LOGOS[face.logo])).id }) }
    this.past(t); this.tank(t); this.waiting(t); this.bind()
  }
  // the visitor waits for somebody too: a review, since this morning
  waiting(t) {
    this.waits.push({ id: 'w_mine', from: ME, to: ['hugo'], since: iso(t - 5.2 * HOUR), kind: 'review', subject: { kind: 'pull_request', ref: 'web#482', title: 'Dark mode, but nicer' }, text: 'Eleven lines. Two of them are comments.', visibility: 'public', penalty: { now: 1, cap: RULES.waits.cap, clock_seconds: 5.2 * 3600, grace_seconds: RULES.waits.grace_hours * 3600 } })
  }
  // ---- two weeks of work before the visitor came: everybody a few things a day, in the hours of the day
  past(t) {
    const works = this.people.filter(p => p.id !== ME && p.owner !== ME && !p.fresh && !p.late), R = this.dice, pace = 820 * MIN / works.length // one thing in 820 minutes, each of them
    for (let at = t - 13.6 * DAY; at < t - 9 * MIN; at += (0.35 + R() * 1.3) * pace) { if (new Date(at).getHours() < 8 || new Date(at).getHours() > 19) continue; const p = works[floor(R() * works.length)]; this.did(this.kind(), p.id, { at }) }
    const u = this.upgrades; Object.assign(u.find(u => u.id === 'espresso-bar') ?? u[0], { name: (u.find(u => u.id === 'espresso-bar') ?? u[0]).name }); const near = u.find(u => u.id === 'espresso-bar') ?? u[0]; near.donors = { ben: 60, cleo: 45, [ME]: 30, ada: near.goal - 60 - 45 - 30 - 20 }; near.funded = near.goal - 20
    // the visitor has been here for two weeks: enough for level 3, for a first room of their own and for a few things in it
    this.gift(ME, RULES.gifts.welcome, 'Welcome to the office', t - 13.4 * DAY); this.gift(ME, 350, 'Play money, to try the shop', t - 13.3 * DAY); const more = 182 - MINE.reduce((sum, [kind]) => sum + PAYS[kind].xp, 0), me = this.by.get(ME); for (let i = 0; me.books.xp < more; i++) this.did(this.kind(), ME, { at: t - (13.2 - i * 0.21) * DAY })
    this.spend(ME, 30, `Gave 30 to ${near.name}`, 'donate', t - 5 * DAY); MINE.forEach(([kind, hours, work]) => this.did(kind, ME, { at: t - hours * HOUR, work }))
    this.events.sort((a, b) => a.at < b.at ? -1 : 1).splice(0, max(0, this.events.length - 160)); for (const p of this.people) p.books.lines.sort((a, b) => a.at < b.at ? 1 : -1)
  }
  kind() { const r = this.dice(); return r < 0.3 ? 'merged' : r < 0.52 ? 'approved' : r < 0.6 ? 'changes_requested' : r < 0.8 ? 'task_done' : r < 0.86 ? 'design_approved' : r < 0.9 ? 'doc_posted' : 'fast_answer' }
  work() { this.last = [...(this.last ?? []).slice(-14)]; let w; for (let i = 0; i < 9; i++) { w = WORK[floor(this.dice() * WORK.length)]; if (!this.last.includes(w)) break } this.last.push(w); return w }
  // the build that fills now: 380 points, and all but the story's last ones are in it, the newest first (as the server begins one). So the visitor sees that their own few count
  tank(t) {
    const crew = this.crew(), lack = 4 + PAYS.fast_answer.xp + PAYS.merged.xp, fuel = 380 - lack, { by, since } = this.newest(fuel, t)
    this.flight = { number: BUILT.length + 1, goal: fuel + lack, fuel, by, since: iso(since), next: null, flown: BUILT.map(([, who], i) => { const c = crew.filter((p, k) => p !== ME && (k + i) % (3 + i) !== 1); return { id: `flight-${i + 1}`, number: i + 1, at: iso(since - (BUILT.length - 1 - i) * 6.9 * DAY), by: who, crew: c, crew_count: c.length, fuel: 350 - 40 * (BUILT.length - 1 - i) } }).reverse() }; this.built = BUILT.map(([hall, by], i) => ({ n: i + 1, hall, at: iso(since - (BUILT.length - 1 - i) * 6.9 * DAY), by }))
  }
  crew() { return this.people.filter(p => !p.owner && p.state !== 'offline').map(p => p.id) }
  // as in the server: a flight names fifty of its crew, the visitor first, and counts everybody
  named(crew) { return (crew.length > 50 ? [ME, ...crew.filter(p => p !== ME)] : crew).slice(0, 50) }
  // ---- what the rules pay
  // somebody did something: its event, its points and its litres
  did(kind, id, { at = this.now(), work = this.work(), to, free = false, rule = PAYS[kind]?.id } = {}) {
    const p = this.by.get(id), pays = PAYS[kind], xp = free ? 0 : pays?.xp ?? 0, payee = this.by.get(p.owner ?? id), n = ++this.n, [subject, text] = work.says ?? SAYS[kind](work, n), e = { id: `e${n}`, at: iso(at), kind, actor: id, ...(to && { targets: [to] }), subject, text, source: 'demo', visibility: 'public', ...(xp && { score: { person: payee.id, xp, rule } }) }
    if (xp) { payee.books.xp += xp; payee.books.coins += xp; if (at > this.now() - 7 * DAY) payee.books.week += xp; payee.books.lines.unshift({ at: e.at, rule, xp, text: payee === p ? text : `${p.name}: ${text}`, event: e.id }); if (this.flight) { this.flight.fuel += xp; this.flight.by[payee.id] = (this.flight.by[payee.id] ?? 0) + xp } const [kit] = this.kits; if (kit && payee.id === ME && ++kit[1] >= kit[2]) this.kits.shift() }
    this.keep(e); return e
  }
  // a page may stay open for days: what nobody sees any more goes
  keep(e) { this.events.push(e); if (this.begun && this.events.length > 400) this.events.splice(0, 200); if (this.begun) for (const { books: { lines } } of this.people) if (lines.length > 120) lines.length = 80 }
  gift(id, coins, text, at = this.now(), rule = 'gift') { const { books } = this.by.get(id); books.coins += coins; books.gifts += coins; books.lines.unshift({ at: iso(at), rule, coins, text }) }
  spend(id, coins, text, rule, at = this.now()) { const { books } = this.by.get(id); if (books.coins < coins) no('not_enough_coins', `You need ${coins} coins.`); books.coins -= coins; books.spent += coins; if (coins) books.lines.unshift({ at: iso(at), rule, coins: -coins, text }) }
  said(kind, id, text, more = {}) { const e = { id: `e${++this.n}`, at: iso(this.now()), kind, actor: id, text, source: 'office', visibility: 'public', ...more }; this.keep(e); return e }
  level(xp) { let n = 0; while (LEVELS[n + 1] && xp >= LEVELS[n + 1].xp) n++; const a = LEVELS[n], b = LEVELS[n + 1]; return { n: n + 1, name: a.name, progress: b ? round((xp - a.xp) / (b.xp - a.xp) * 100) / 100 : 1, next_xp: b?.xp ?? null } }
  // ---- the feed, as the server writes it
  feed() { return copy({ spec: 'agent-office-feed/0.1', generated_at: iso(this.now()), cursor: this.cursor, ...Object.fromEntries(Object.keys(this.parts).map(k => [k, this.parts[k]()])) }) }
  get cursor() { return `${this.turn}.${this.n}` }
  parts = {
    viewer: () => ({ person: ME, roles: ['member'], can: ['buy', 'wear', 'unwear', 'show', 'hide', 'donate', 'buy_collectible', 'rent_room', 'hello', 'clap', 'reply', 'request', 'ask_why', 'launch', 'ping', 'buy_home', 'arrange', 'star', 'look', 'give'] }),
    office: () => ({ ...HOUSE.office, id: this.world.id, name: this.world.name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', utc_offset_minutes: -new Date(this.now()).getTimezoneOffset(), work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], start: '00:00', end: '23:59' }, theme: { sign_text: this.world.sign, accent: '#ff7a4a' }, world: { theme: 'office', players: this.crew().length, full: false, activity: false }, packs: [], layout: { ref: 'default:studio', wings: this.world.teams.map(([id, name]) => ({ id, name })) }, features: { shop: true, collectibles: true, matches: false, focus_rooms: true, smack: true, hello: true, claps: true, replies: true, whats_new: true, ask_why: true, flight: true, walk: true, homes: true, looks: true, pings: true, board: false, ...this.world.features }, looks: { models: true }, links: { ...HOUSE.office.links, ...this.world.links } }),
    people: () => this.people.map(p => ({ id: p.id, kind: p.owner || p.agent ? 'agent' : 'human', name: p.name, ...(p.owner && { owner: p.owner }), avatar: { cast: `default:${p.look?.body ?? p.cast}`, colour: p.look?.paint ?? p.colour, ...(p.worn.pet && { companion: `default:${p.worn.pet}` }), worn: p.worn, ...(p.look && { look: p.look }) }, wing: p.team, title: p.title, joined_at: iso(p.joined ?? this.first - (p.fresh ? DAY : 90 * DAY)), ...(p.fresh && { new_until: iso(this.first + 6 * DAY) }) })),
    events: () => this.events.slice(-160), waits: () => this.waits,
    presence: () => Object.fromEntries(this.people.map(p => [p.id, { state: p.id === ME ? 'working' : p.state, since: iso(this.first - 40 * MIN), last_active_at: iso(p.last ?? (p.state === 'offline' ? this.first - 9 * HOUR : this.now() - 2 * MIN)), ...(p.state === 'working' && p.doing && { task: { title: p.doing }, activity: p.doing }) }])),
    scores: () => Object.fromEntries(this.people.filter(p => !p.owner).map(p => { const { xp, coins, gifts, spent, week, lines, asks = [] } = p.books; return [p.id, { xp, coins, level: this.level(xp), earned: xp, penalties: 0, gifts, spent, week, history: lines.slice(0, 50), ...(p.id === ME && { not_paid: [], asks: asks.slice(-5), asks_left: max(0, 5 - asks.length) }) }] })),
    team: () => { const day = k => iso(this.now() - k * DAY).slice(0, 10), week = this.events.filter(e => Date.parse(e.at) > this.now() - 7 * DAY), count = (l, ...k) => l.filter(e => k.includes(e.kind)).length, sum = this.people.reduce((a, p) => a + p.books.week, 0), L = RULES.office_levels; let n = 0; while (L[n + 1] && sum >= L[n + 1].score) n++; return { window_seconds: 604800, totals: { messages: week.length, approvals: count(week, 'approved'), merges: count(week, 'merged'), asks: 9, median_first_answer_seconds: 540, people: this.crew().length }, daily: [6, 5, 4, 3, 2, 1, 0].map(day).map(date => { const l = week.filter(e => e.at.startsWith(date)); return { date, messages: l.length, approvals: count(l, 'approved'), merges: count(l, 'merged'), asks: 0 } }), office_level: { n: n + 1, name: L[n].name, score: sum }, velocity: this.speed } },
    shop: () => ({ ...HOUSE.shop, catalog: sale(HOUSE.shop.catalog, this.mine), homes: { ...ROOMS, things: sale(this.things, this.mine) }, inventory: Object.fromEntries(this.people.filter(p => !p.owner || p.owner === ME).map(p => [p.id, { owned: p.owned, worn: p.worn, shown: p.shown }])), upgrades: this.upgrades }), rooms: () => HOUSE.rooms, collectibles: () => ({ ...HOUSE.collectibles, cards: this.cards }),
    homes: () => Object.fromEntries(Object.entries(this.homes).map(([id, h]) => [id, { ...h, forks: h.forks + Object.values(this.homes).filter(o => o.from === id).length, ...(id === ME && this.kits.length && { kits: Object.fromEntries(this.kits.map(([thing, ...n]) => [thing, n])) }) }])),
    whats_new: () => this.news, live: () => ({ watchers: [], shoppers: [], claps: this.claps }),
    flight: () => { const { next, ...f } = this.flight; return { ...f, ready: f.fuel >= f.goal, next: next && { id: next.id, number: next.number, at: next.at, left_ms: max(0, Date.parse(next.at) - this.now()), by: next.by, hall: next.hall }, choices: choicesFor(f.number, this.halls), built: this.built } }
  }
  get halls() { return this.built.map(b => b.hall) }
  // how fast this office ships: worked out once for each change of the books
  get speed() { const key = `${this.n} ${this.built.length}`; if (this.fast?.key !== key) this.fast = { key, v: velocityOf(this.people, this.world.teams, this.built.length, this.now()) }; return this.fast.v }
  // keeps a file for a look; it is there again under its id
  file(b) { const type = kind(b, no), id = `f_${(this.files.size + 1).toString(16).padStart(40, '0')}`; this.files.set(id, { type, b }); return { id, size: b.length, type } }
  // the visitor's level
  get mine() { return this.level(this.by.get(ME).books.xp).n }
  // ---- the two ways the tower talks to its office
  bind() {
    const office = this; this.first = this.now(); const say = (status, b) => new Response(b === undefined ? null : JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } })
    this.fetch = async (url, { method = 'GET', body } = {}) => {
      const u = new URL(url, 'http://office.invalid'), at = u.pathname
      if (at === '/.well-known/agent-office') return say(200, { spec_versions: ['agent-office-feed/0.1'], server: { name: 'walk-in', version: '0' }, office: { name: this.world.name, world: { theme: 'office' } }, auth: { type: 'none' }, endpoints: { feed: '/v0/feed', actions: '/v0/actions', live: '/v0/live', files: '/v0/files' } })
      if (at === '/v0/feed') return u.searchParams.get('since') === this.cursor ? say(304) : say(200, this.feed()); if (at === '/v0/actions' && method === 'POST') { const r = this.act(JSON.parse(body)); return say(r.ok ? 200 : 409, r) }
      if (at === '/v0/files' && method === 'POST') try { return say(200, this.file(new Uint8Array(await new Response(body).arrayBuffer()))) } catch (e) { if (!(e instanceof No)) throw e; return say(e.code === 'too_large' ? 413 : 415, { error: { code: e.code, message: e.message } }) }
      if (at === '/v0/world-table') { const { people, velocity, before, floors } = this.speed; return say(200, worldOf({ name: this.world.name, floors, people, velocity, before }, iso(this.now()))) }
      const f = at.startsWith('/v0/files/') && this.files.get(at.slice(10)); if (f) return new Response(f.b, { headers: { 'content-type': f.type } }); return say(404, { error: { code: 'not_found', message: 'There is nothing here.' } })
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
  done(kind, id, more) { const e = this.did(kind, id, more), p = this.by.get(id); if (p.state !== 'working' && id !== ME) p.state = 'working'; this.tell(['scores', 'flight', 'team', 'presence', ...(p.owner ?? id) === ME ? ['homes'] : []], e); return e }
  // ---- what the visitor does
  act({ id, type, ...r }) {
    const base = { spec: 'agent-office-feed/0.1', id }; try { const [parts = [], ...events] = this.does[type]?.(r, id) ?? no('invalid', 'Unknown action.'); if (parts.length || events.length) queueMicrotask(() => this.tell(parts, ...events)); return { ...base, ok: true, coins: this.by.get(ME).books.coins } } catch (e) { if (!(e instanceof No)) throw e; return { ...base, ok: false, error: { code: e.code, message: e.message } } }
  }
  item(id) { return HOUSE.shop.catalog.find(i => i.id === id) ?? no('not_found', 'There is no such item.') }
  // to: whose it is then. For an agent of the visitor, who pays, and the agent uses it at once
  buys(who, id, to = who) {
    const p = this.by.get(who), q = this.by.get(to), mine = p === q, thing = this.things.find(t => t.id === id), it = thing ?? this.item(id), forIt = mine ? '' : ` for ${q.name}`; if (!it.price || q.owned.includes(id)) no('already_owned', `${mine ? 'You already have' : `${q.name} already has`} this.`); if ((it.level_min ?? 1) > this.level(p.books.xp).n) no('level_too_low', `You need level ${it.level_min}.`); if (!mine) this.hasRoom(q, it)
    this.spend(who, it.price, `Bought ${it.name}${forIt}`, 'buy'); q.owned.push(id); if (thing) { if (thing.parts && who === ME) { this.kits.push([id, 0, thing.parts]); this.hurry() } return [['shop', 'scores', 'homes']] } if (!mine) this.uses(q, it); else if (wornAt(it) && (it.auto_wear || !p.worn[it.slot])) p.worn[it.slot] = id; return [['shop', 'scores', 'people'], this.said('purchase', who, `${p.name} bought ${it.name}${forIt}`, { subject: { kind: 'other', ref: id, title: it.name }, ...(!mine && { targets: [to] }) })]
  }
  // ---- the desks: the visitor's own, and with `for` the one of an agent of theirs (server/src/agent-desks.ts has the rules)
  deskOf(id, it) { if (id === undefined || id === ME) return this.by.get(ME); const p = this.by.get(id) ?? no('not_found', 'There is no such agent here.'); if (p.owner !== ME) no('forbidden', `You build your own desk and those of your agents, not ${p.name}'s.`); if (it && !forDesk(it)) no('invalid', 'An agent only needs things for its desk.'); return p }
  stands(p, place) { return p.shown.filter(i => placeOf(this.item(i)) === place) } spots(p) { const D = HOUSE.shop.desk; return D.big_desks.some(b => p.owned.includes(b)) ? D.big_spots : D.spots }
  hasRoom(p, it) { const place = placeOf(it), there = place && this.stands(p, place).length, whose = p.id === ME ? 'your' : `${p.name}'s`; if (place === 'desk' && there >= this.spots(p)) no('invalid', `${whose[0].toUpperCase()}${whose.slice(1)} desk is full.`); if (place === 'floor' && there >= HOUSE.shop.desk.floor_spots) no('invalid', `There is no more floor space at ${whose} desk.`) }
  has(p, it) { if (it.price && !p.owned.includes(it.id)) no('forbidden', p.id === ME ? 'You do not own this item.' : `${p.name} does not have this.`) }
  uses(p, it) { if (placeOf(it)) p.shown.push(it.id); else p.worn[it.slot] = it.id }
  does = {
    buy: r => this.buys(ME, r.item, this.deskOf(r.for, this.things.find(t => t.id === r.item) ?? this.item(r.item)).id), wear: r => { const it = this.item(r.item), p = this.deskOf(r.for, it); if (!wornAt(it)) no('invalid', 'This item is not worn.'); this.has(p, it); this.uses(p, it); return [['shop', 'people']] }, unwear: r => { const p = this.deskOf(r.for, { slot: r.slot }); delete p.worn[r.slot]; return [['shop', 'people']] },
    show: r => { const it = this.item(r.item), p = this.deskOf(r.for, it); if (!placeOf(it)) no('invalid', 'This item does not go on a desk.'); this.has(p, it); if (p.shown.includes(it.id)) return []; this.hasRoom(p, it); this.uses(p, it); return [['shop']] },
    hide: r => { const p = this.deskOf(r.for); p.shown = p.shown.filter(i => i !== r.item); return [['shop']] },
    // a thing of the visitor's for an agent of theirs, or (back) the other way. Without a big desk there is less room: what came last is put away
    give: r => {
      const it = this.item(r.item), me = this.by.get(ME), p = this.deskOf(r.for, it), [from, to] = r.back ? [p, me] : [me, p]; if (p === me) no('invalid', 'Things go to an agent of yours, or back to you.'); this.has(from, it); if (to.owned.includes(it.id)) no('already_owned', r.back ? 'You have another one already.' : `${p.name} already has this.`); if (!r.back) this.hasRoom(p, it)
      from.owned = from.owned.filter(i => i !== it.id); from.shown = from.shown.filter(i => i !== it.id); if (from.worn[it.slot] === it.id) delete from.worn[it.slot]; const less = this.stands(from, 'desk').slice(this.spots(from)); from.shown = from.shown.filter(i => !less.includes(i)); to.owned.push(it.id); if (!r.back) this.uses(to, it); return [['shop', 'people']]
    },
    donate: r => { const u = this.upgrades.find(u => u.id === r.upgrade) ?? no('not_found', 'There is no such upgrade.'), coins = min(Number(r.coins), u.goal - u.funded); if (u.funded >= u.goal) no('invalid', 'This upgrade is already done.'); if (!(coins >= 1)) no('invalid', 'Give at least 1 coin.'); this.spend(ME, coins, `Gave ${coins} to ${u.name}`, 'donate'); return this.gives(ME, u, coins) },
    // a room of one's own, by the rules at the end of homes.js
    buy_home: r => { const { [ME]: mine } = this.homes, { size, had, price } = moving(mine, r.size, this.mine, no); this.spend(ME, price, size.name, 'buy_home'); this.homes[ME] = { stars: 0, forks: 0, ...moved(mine, size, iso(this.now())) }; return [['homes', 'scores'], this.said('home', ME, `You ${had ? 'scaled up to' : 'moved into'} ${size.name}`, { subject: { kind: 'other', ref: size.id, title: size.name } })] },
    arrange: r => { const { owned } = this.by.get(ME); this.homes[ME] = arranged(this.homes[ME], r.home, { level: this.mine, owns: id => owned.includes(id), lives: p => p !== ME && !!this.homes[p], at: iso(this.now()) }, no); return [['homes']] },
    star: r => { const h = this.homes[r.person] ?? no('not_found', 'There is no such room.'); if (r.person === ME) no('invalid', 'You cannot star your own room.'); if (!!h.starred === r.on) return []; h.stars += r.on ? 1 : -1; if (r.on) h.starred = true; else delete h.starred; return [['homes'], ...(r.on && h.stars === 10 && !h.told ? [this.said('home', r.person, `${this.by.get(r.person).name}'s room has 10 stars`, { subject: { kind: 'other', ref: 'stars' } })] : [])] },
    // a face of one's own, or of one's agent, as in server/src/looks/looks.ts
    look: r => { const p = this.by.get(r.person ?? ME) ?? no('not_found', 'There is no such person here.'); if (p.id !== ME && p.owner !== ME) no('forbidden', `Only ${p.owner ? 'the owner of ' : ''}${p.name} or an admin can change this look.`); const next = look(r.look, id => this.files.get(id)?.type, no); if (JSON.stringify(next) === JSON.stringify(p.look ?? null)) return []; if (next) p.look = next; else delete p.look; return [['people']] },
    rent_room: () => no('level_too_low', `Rooms open at level ${HOUSE.rooms[0]?.level_min ?? 6}.`),
    hello: r => { const p = this.by.get(r.person) ?? no('not_found', 'There is no such person here.'), me = this.by.get(ME), coins = Number(r.coins ?? 0); if (!p.fresh) no('invalid', `${p.name} is not new any more.`); if (p.hello) no('invalid', `You already said hello to ${p.name}.`); if (!(coins >= 0 && coins <= RULES.gifts.hello_max)) no('invalid', `Give 0 to ${RULES.gifts.hello_max} coins.`); this.spend(ME, coins, `Said hello to ${p.name}`, 'hello_given'); p.hello = true; if (coins) this.gift(p.id, coins, `${me.name} said hello`, this.now(), 'hello'); return [['scores'], this.said('hello', ME, `${me.name} said hello to ${p.name}`, { targets: [p.id] })] },
    clap: () => { this.claps++; return [['live']] },
    request: (r, id) => { const text = String(r.text ?? '').trim(); if (!text || text.length > 280) no('invalid', 'Write 1 to 280 characters.'); this.news.unshift({ id: `req:${id}`, at: iso(this.now()), kind: 'request', title: text.slice(0, 120), body: text, by: 'You', state: 'open', mine: true }); return [['whats_new']] },
    ask_why: (r, id) => { const { books } = this.by.get(ME), question = String(r.text ?? '').replace(/\s+/g, ' ').trim(), at = iso(this.now()); if (!question || question.length > 300) no('invalid', 'Write 1 to 300 characters.'); books.asks ??= []; if (books.asks.length >= 5) no('rate_limited', 'You can ask 5 questions a day. Ask again tomorrow.'); const l = books.lines.find(l => l.xp > 0); books.asks.push({ id: `wy:${id}`, at, question, state: 'answered', answered_at: at, answer: `Points come from finished work: ${RULES.earn.filter(r => r.xp).slice(0, 4).map(r => `${r.id.replace(/_/g, ' ')} +${r.xp}`).join(', ')}.${l ? ` Your newest line is "${l.text}", +${l.xp}.` : ''} Being online earns nothing.` }); return [['scores']] },
    reply: r => { const w = this.waits.find(w => w.id === r.wait && w.to.includes(ME)) ?? no('not_found', 'This ask is closed or unknown.'); this.waits = this.waits.filter(q => q !== w); const e = this.did('fast_answer', ME, { to: w.from, work: { title: w.subject.title, minutes: max(1, round((this.now() - Date.parse(w.since)) / MIN)) } }); this.later(0.1, () => w.then?.(r.choice === 'yes' ? 'yes' : r.choice === 'no' ? 'no' : 'message')); return [['waits', 'scores', 'flight', 'homes'], e] },
    launch: r => {
      const f = this.flight, all = choicesFor(f.number, this.halls); if (f.next) return []; if (f.fuel < f.goal) no('locked', `Not enough points to build yet: ${f.fuel} of ${f.goal}.`); if (r.hall !== undefined && !all.includes(r.hall)) no('invalid', `Pick one of these: ${all.map(h => hallName(h, this.halls)).join(', ')}.`)
      const at = ceil(this.now() / SEC) * SEC + this.countdown * SEC; f.next = { id: `flight-${f.number}`, number: f.number, at: iso(at), by: ME, crew: this.crew(), hall: r.hall ?? all[0] }; this.later((at - this.now()) / SEC, () => this.takeOff()); return [['flight']]
    },
    // the shoulder of somebody one waits for. They answer soon after: it is that kind of office
    ping: r => {
      const w = this.waits.find(w => w.id === r.wait && w.from === ME) ?? no('not_found', 'That wait is over.'), p = this.by.get(r.person); if (!p || !w.to.includes(r.person)) no('invalid', p ? `You do not wait for ${p.name}.` : 'There is no such person here.')
      const last = (w.pings ?? []).find(q => q.to === r.person), ago = last ? this.now() - Date.parse(last.at) : EVERY, m = floor(ago / MIN); if (ago < EVERY) no('rate_limited', `You pinged ${p.name} ${m < 1 ? 'just now' : m < 60 ? `${m} minute${m > 1 ? 's' : ''} ago` : 'an hour ago'}. Once in two hours is enough.`)
      w.pings = [{ by: ME, to: r.person, at: iso(this.now()) }]; this.later(6, () => this.does_it(w, r.person)); return [['waits']]
    },
    buy_collectible: r => { const c = this.cards.find(c => c.id === r.card) ?? no('not_found', 'There is no such card.'); if (c.locked) no('season_locked', c.lock_reason); this.spend(ME, c.price, `Collected ${c.name}`, 'buy_collectible'); c.owner = ME; return [['collectibles', 'scores', 'shop'], this.said('collectible_bought', ME, `You collected ${c.name}`, { subject: { kind: 'other', ref: c.id, title: c.name } })] }
  }
  gives(who, u, coins) { u.funded += coins; u.donors[who] = (u.donors[who] ?? 0) + coins; const { name } = this.by.get(who), done = u.funded >= u.goal; if (done) u.done = true; return [['shop', 'scores'], this.said('donation', who, done ? `${name} gave ${coins} coins and unlocked ${u.name} for the office!` : `${name} gave ${coins} coins to ${u.name}`, { subject: { kind: 'other', ref: u.id, title: u.name } })] }
  // whoever was pinged does it, and the wait is over
  does_it(w, who) { if (!this.waits.includes(w)) return; this.waits = this.waits.filter(q => q !== w); const e = this.did('approved', who, { to: ME, work: { at: 'web', title: w.subject.title } }); this.tell(['waits', 'scores', 'flight', 'team'], e) }
  // whose the newest n points are, and since when they came
  newest(n, since = this.now()) { const by = {}; for (const [p, l] of this.people.flatMap(p => p.books.lines.filter(l => l.xp > 0).map(l => [p, l])).sort((a, b) => a[1].at < b[1].at ? 1 : -1)) { if (!n) break; const m = min(n, l.xp); n -= m; by[p.id] = (by[p.id] ?? 0) + m; since = Date.parse(l.at) } return { by, since } }
  // the build is over: the goal is used up, everybody who was here gets the bonus, what is above it stays for the next one, and the office has one more floor
  takeOff() {
    const f = this.flight, { next } = f, left = f.fuel - f.goal, { gift } = RULES.flight, what = hallName(next.hall, this.halls); for (const p of next.crew) this.gift(p, gift, `Build ${f.number}: team bonus`, Date.parse(next.at), 'flight_gift'); this.built = [...this.built, { n: next.number, hall: next.hall, at: next.at, by: next.by }]
    f.flown.unshift({ id: next.id, number: next.number, at: next.at, by: next.by, crew: this.named(next.crew), crew_count: next.crew.length, fuel: f.goal }); Object.assign(f, { number: f.number + 1, goal: this.then, fuel: left, by: this.newest(left).by, since: next.at, next: null })
    this.tell(['flight', 'scores', 'team'], this.said('launched', next.by, `You started build ${next.number}: ${what}. It passed.`, { subject: { kind: 'other', ref: next.id, title: `Build ${next.number}: ${what}` } }))
  }
  // what the build after this one takes. (In the story it is small: whoever stays sees a second one)
  get then() { return steeper(90, this.built.length) }
  // The visitor has something to put together: until it stands, their agents finish something every few seconds
  hurry() { if (this.calm || this.hurries) return; this.hurries = true; const mine = this.people.filter(p => p.owner === ME), next = s => this.later(s, () => { if (!this.kits.length || !mine.length) { this.hurries = false; return } this.done(this.kind(), mine[floor(this.dice() * mine.length)].id); next(4.4 + this.dice() * 2) }); next(3) }
  // ---- what happens by itself
  // somebody walks over with a question. then(choice): what they do with the answer
  asks({ from, title, text, minutes = 0.2, then }) { const w = { id: `w_${++this.n}`, from, to: [ME], since: iso(this.now() - minutes * MIN), kind: 'question', subject: { kind: 'thread', ref: `t-${this.n}`, title }, text, visibility: 'public', penalty: { now: 0, cap: RULES.waits.cap, clock_seconds: round(minutes * 60), grace_seconds: RULES.waits.grace_hours * 3600 }, reply: { options: ['yes', 'no', 'message'] } }; Object.defineProperty(w, 'then', { value: then, enumerable: false }); this.waits = [...this.waits, w]; return w }
  // one of folk.js. Whoever hears a no and has another word for it comes back once
  asking({ yes, no: nope, soon = 4, again, ...a }, then = d => d && this.done(d[0], d[1], { work: { at: 'web', title: d[2] } })) { return this.asks({ ...a, then: c => { if (c === 'no' && again) this.later(24, () => { this.asking({ ...a, text: again, yes, no: nope, soon }); this.tell(['waits']) }); this.later(soon, () => then(c === 'no' ? nope : yes, c)) } }) }
  story() {
    const { fuel, goal } = this.flight, first = this.list[this.asked++], { from, yes: [, who, title] } = first, last = { at: 'web', title }; let went = false
    // the last litres: the work that the visitor said yes to (or, after a no, a few words or no answer at all, somebody else's)
    const full = (kind, who, work) => { if (went) return; went = true; this.done(kind, who, { work }); const lack = this.flight.goal - this.flight.fuel; if (lack > 0) this.later(3, () => this.done('fast_answer', 'cleo', { to: 'finn' })); this.askedAt = this.now(); this.later(8, () => this.life()) }
    this.later(1.5, () => { const w = this.asking({ soon: 2.6, ...first, minutes: 2 }, (_, choice) => { if (choice !== 'yes') return full('design_approved', 'cleo', { title: 'One pixel to the left' }); if (went) this.done('merged', who, { work: last }); else full('merged', who, last) }); this.tell(['waits']); /* no answer: they tap your shoulder, gently */ this.later(40, () => { if (!this.waits.includes(w)) return; w.pings = [{ by: from, to: ME, at: iso(this.now()) }]; this.tell(['waits']) }); return w })
    this.later(5, () => this.done('approved', 'dora', { work: { at: 'api', title: 'Search, now in O(log n)' } })); this.later(100, () => full('design_approved', 'cleo', { title: 'One pixel to the left' })); return { fuel, goal }
  }
  life() {
    const R = this.dice, f = this.flight, pick = l => l[floor(R() * l.length)], here = this.people.filter(p => p.id !== ME && !['offline', 'away'].includes(p.state)), r = R(); this.later(6 + R() * 6, () => this.life())
    if (f.next) return
    if (!this.waits.some(w => w.to.includes(ME)) && this.now() - (this.askedAt ?? 0) > 70 * SEC && this.asked < this.list.length) { this.askedAt = this.now(); this.asking(this.list[this.asked++]); return this.tell(['waits']) }
    if (r < 0.1) { const p = pick(here.filter(p => !p.owner)), it = pick(HOUSE.shop.catalog.filter(i => i.slot && i.tab === 'wear' && !p.owned.includes(i.id) && i.price <= p.books.coins && (i.level_min ?? 1) <= this.level(p.books.xp).n)); if (it) { delete p.worn[it.slot]; return this.tell(...this.buys(p.id, it.id)) } }
    if (r < 0.17) { this.claps++; return this.tell(['live']) }
    if (r < 0.3) { const p = pick(here); if (p.state === 'working') p.state = 'around'; else { p.state = 'working'; p.doing = this.work().title } return this.tell(['presence']) }
    if (r < 0.36) { const u = this.upgrades.find(u => u.funded < u.goal && u.id !== 'espresso-bar'), p = pick(here.filter(p => !p.owner && p.books.coins > 30)); if (u && p) { const c = min(5 + floor(R() * 4) * 5, u.goal - u.funded); this.spend(p.id, c, `Gave ${c} to ${u.name}`, 'donate'); return this.tell(...this.gives(p.id, u, c)) } }
    this.done(this.kind(), pick(here).id)
  }
}
