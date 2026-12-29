// SPDX-License-Identifier: Apache-2.0
// A club that lives in the page: for "Try it" on the web page (site/), where somebody looks around with no server and no
// sign-in. The line to the club (web/public/link/link.js) takes this club's fetch and its WebSocket, so the world does not know the
// difference. It answers as the Office Server does, by the same rules and in the same words, for one visitor and only as long as
// the page is open. Its people are made up; its matches were played by the real engine. Nothing leaves the browser.
//
//   const club = new MadeUp(HOUSE); const link = new Link({ fetch: club.fetch, WebSocket: club.WebSocket }); … club.begin()
//
// The story of a visit (story()): a friend has moved and asks "do you believe me?". The visitor's yes sends the friend's minutes
// into the tank, and now it is nearly full. The visitor tells the club what they moved, somebody believes it, the last sparks
// fly, and the bell rings (the whistle blows). After the journey the club goes on by itself (life()). On the court friends come and
// play with the visitor (court.js), and in padel one can play one of them for coins.
import { Courts, RIVAL } from './court.js'
const { ceil, floor, max, min, round } = Math, SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR, ME = 'you', WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const iso = t => new Date(floor(t / SEC) * SEC).toISOString().replace('.000Z', 'Z'), copy = o => JSON.parse(JSON.stringify(o)), two = n => String(n).padStart(2, '0'), B = s => `\u2068${s}\u2069`
const day = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }, says = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''), monday = t => (new Date(t).getDay() + 6) % 7
const luck = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32, KINDS = { strength: 'strength training', other: 'something else', martial_arts: 'martial arts' }, kindName = k => KINDS[k] ?? k
class No extends Error { constructor(code, message) { super(message); this.code = code } }
const no = (code, message) => { throw new No(code, message) }
export class MadeUp {
  // now, later, seed: for tests, which hold the clock themselves. calm: the past and the rules, but no story and no life
  // play: { rules, line } of the game (play/), for the court; without it the visitor plays with robots only
  constructor(house, { now = () => Date.now(), later = (s, f) => setTimeout(f, s * SEC), seed = 11, calm = false, play = null } = {}) {
    Object.assign(this, { house, now, later, calm, turn: 1, n: 200, me: ME, lines: new Set(), begun: false, events: [], proofs: [], claps: 7, live: null, played: [], bets: [], results: [] }); this.courts = new Courts(this, play); this.dice = luck(seed); this.first = now(); this.sport = house.sport; this.R = house.office.rules; this.pets = new Set(house.shop.catalog.filter(i => i.tab === 'pets').map(i => i.id))
    this.people = house.folk.map(p => ({ ...p, worn: { ...p.worn }, days: [...p.days], raw: p.days[0], owned: [...new Set(Object.values(p.worn))], shown: [], books: { xp: 0, coins: 0, gifts: 0, spent: 0, week: 0, lines: [] } })); this.by = new Map(this.people.map(p => [p.id, p]))
    this.past(this.first); this.tank(this.first); this.words(this.first); this.bind()
  }
  // ---- what was before the visitor came
  past(t) {
    for (const p of this.people) { const sum = p.days.reduce((a, m) => a + this.counts(m), 0), { books } = p; books.xp = round(sum * (p.id === ME ? 1.2 : p.fresh ? 1 : 3.4)); books.coins = p.coins ?? 30 + sum % 140; for (let k = 0; k < 7; k++) { const m = this.counts(p.days[k]); if (!m) continue; books.week += m; books.lines.push({ at: iso(t - k * DAY - 2 * HOUR), rule: 'sport_day', xp: m, text: `Active ${m} min, ${says(t - k * DAY)}` }) } }
    const slot = back => this.slot(t, -back); this.played = [[1, slot(1)], [0, slot(2)]].map(([i, at]) => this.over(this.match(i, at)))
  }
  counts(minutes) { return min(this.R.sport.daily_cap_minutes, floor(minutes)) }
  // the club's hours in the calendar: the n-th after this moment (1: the next one), or before it (-1: the last one)
  slot(t, n) { const l = []; for (let k = -21; k <= 21; k++) { const d = new Date(t + k * DAY), w = WEEK[(d.getDay() + 6) % 7]; for (const c of this.house.calendar) if (c.day === w) { const [h, m] = c.time.split(':'); d.setHours(+h, +m, 0, 0); l.push(d.getTime()) } } l.sort((a, b) => a - b); const i = l.findIndex(x => x > t); return l[n > 0 ? i + n - 1 : i + n] }
  // the first tank: what everybody moved since the last journey. The friend's minutes, and then a few more, are still missing
  tank(t) { const by = {}; for (const p of this.people) { const m = [0, 1, 2, 3, 4].reduce((a, k) => a + this.counts(p.days[k]), 0); if (m) by[p.id] = m } const fuel = Object.values(by).reduce((a, b) => a + b, 0), { ask } = this.house, since = t - 4.6 * DAY, crew = this.people.filter(p => !p.fresh).map(p => p.id); this.flight = { number: 3, goal: fuel + this.told(ask.minutes) + 8, fuel, by, since: iso(since), next: null, flown: [2, 1].map((n, i) => ({ id: `flight-${n}`, number: n, at: iso(since - i * 9.7 * DAY), by: ['cleo', 'ben'][i], crew: crew.filter(p => p !== ME || !i), crew_count: 0, fuel: [430, 390][i] })).map(f => ({ ...f, crew_count: f.crew.length })) } }
  told(minutes) { return floor(minutes * this.R.sport.percent.peer / 100) }
  words(t) { this.threads = this.house.posts.map(([by, title, body, answers], i) => ({ id: `t_${i + 1}`, title, body, by, at: t - (i + 1) * 5.3 * HOUR, answers: answers.map(([who, text], k) => ({ id: `r_${i}${k}`, by: who, body: text, at: t - (i + 1) * 5.3 * HOUR + (k + 1) * 11 * MIN })) })) }
  // ---- the feed, as the server writes it
  feed() { return copy({ spec: 'agent-office-feed/0.1', generated_at: iso(this.now()), cursor: this.cursor, ...Object.fromEntries(Object.keys(this.parts).map(k => [k, this.parts[k]()])) }) }
  get cursor() { return `${this.turn}.${this.n}` }
  parts = {
    viewer: () => ({ person: ME, roles: ['member'], can: ['buy', 'wear', 'unwear', 'show', 'hide', 'hello', 'clap', 'reply', 'request', 'practice', 'launch', ...(this.sport === 'padel' ? ['challenge', 'accept', 'decline'] : [])] }),
    office: () => { const { house: h } = this; return { ...h.office, id: 'try-it', name: h.name, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', utc_offset_minutes: -new Date(this.now()).getTimezoneOffset(), work_hours: { days: WEEK, start: '00:00', end: '23:59' }, packs: [], world: { theme: h.sport, max_players: 12, players: this.people.length, full: false, activity: true, teams: { mode: 'balance', list: h.teams }, bots: { fill_to: h.sport === 'soccer' ? 5 : 2, level: 'easy' }, calendar: h.calendar } } },
    people: () => this.people.map(p => { const { pet, ...worn } = p.worn; return { id: p.id, kind: 'human', name: p.name, avatar: { cast: `default:${p.cast}`, colour: p.colour, ...(pet && { companion: `default:${pet}` }), worn: p.worn }, joined_at: iso(this.first - (p.fresh ? DAY : p.id === ME ? 40 * DAY : 200 * DAY)), ...(p.fresh && { new_until: iso(this.first + 6 * DAY) }) } }),
    events: () => this.events.slice(-120), presence: () => Object.fromEntries(this.people.map(p => [p.id, { state: p.here ? 'around' : 'offline', since: iso(this.first - 20 * MIN) }])), waits: () => [],
    scores: () => Object.fromEntries(this.people.map(p => { const { xp, coins, gifts, spent, week, lines } = p.books; return [p.id, { xp, coins, level: this.level(xp), earned: xp, penalties: 0, gifts, spent, week, stats: { ...p.stats, streak: p.weeks, minutes: p.days.reduce((a, m) => a + this.counts(m), 0), active_days: p.days.filter(m => m >= 20).length, as_of: day(this.now()) }, history: lines.slice(0, 40) }] })),
    shop: () => ({ ...this.house.shop, inventory: Object.fromEntries(this.people.map(p => [p.id, { owned: p.owned, worn: p.worn, shown: p.shown }])), upgrades: [] }),
    matches: () => { const last = this.results.find(q => q.stake), until = last && Date.parse(last.at) + this.house.rules.champion_hours * HOUR; return { game: this.sport, challenges: this.bets, results: this.results, ...(until > this.now() && { champion: last.winner, champion_until: iso(until) }), rules: this.house.rules, world: this.world() } }, activity: () => Object.fromEntries(this.people.map(p => [p.id, this.activity(p)])), game_master: () => { const t = this.now(), d = new Date(t - monday(t) * DAY); d.setHours(7, 0, 0, 0); return { week: { start: day(d.getTime()), end: day(d.getTime() + 6 * DAY + HOUR) }, next_post: iso(d.getTime() + 7 * DAY), challenges: this.weekly() } },
    whats_new: () => this.played.filter(m => m.kind !== 'practice').map(m => ({ id: `match:${m.id}`, at: m.ends_at, kind: 'match', title: this.line(m) + (m.best ? `. Player of the match: ${B(this.by.get(m.best)?.name ?? '')}` : '') })), live: () => ({ watchers: this.people.filter(p => p.here).map(p => p.id), shoppers: [], claps: this.claps, ...(this.courts.room && { courts: this.courts.doc }) }),
    flight: () => { const { next, ...f } = this.flight; return { ...f, ready: f.fuel >= f.goal, next: next && { id: next.id, number: next.number, at: next.at, left_ms: max(0, Date.parse(next.at) - this.now()), by: next.by } } }
  }
  level(xp) { const L = this.house.office.levels; let n = 0; while (L[n + 1] && xp >= L[n + 1].xp) n++; const a = L[n], b = L[n + 1]; return { n: n + 1, name: a.name, progress: b ? round((xp - a.xp) / (b.xp - a.xp) * 1000) / 1000 : 1, next_xp: b?.xp ?? null } }
  activity(p) {
    const t = this.now(), S = this.R.sport, on = k => this.counts(p.days[k] ?? 0) >= S.active_day_minutes, w = monday(t), c = this.counts(p.days[0]); let counted = 0, active = 0, run = 0; for (let k = 0; k <= w; k++) { counted += this.counts(p.days[k]); active += on(k) ? 1 : 0 } for (let k = on(0) ? 0 : 1; k < 28 && on(k); k++) run++
    const mine = p.id === ME && { approve: this.proofs.filter(q => q.person !== ME && q.state === 'held').map(q => ({ thread: q.id, person: q.person, minutes: q.minutes, kind: q.kind, date: q.date, source: q.source, at: iso(q.at) })), mine: this.proofs.filter(q => q.person === ME).map(q => ({ thread: q.id, state: q.state, minutes: q.minutes, kind: q.kind, date: q.date, source: q.source, at: iso(q.at) })) }
    return { today: { date: day(t), minutes: round(p.raw), counted: c, active: on(0), xp: c }, week: { start: day(t - w * DAY), minutes: counted, counted, active_days: active, goal_days: S.weekly.days, bonus: active >= S.weekly.days }, streak: { days: run, weeks: p.weeks }, ...(mine && { proofs: mine }) }
  }
  // the Game Master's three of this week
  weekly() {
    const w = monday(this.now()), sum = p => { let a = 0; for (let k = 0; k <= w; k++) a += this.counts(p.days[k]); return a }, days = p => { let a = 0; for (let k = 0; k <= w; k++) a += p.days[k] >= 20 ? 1 : 0; return a }, told = p => this.proofs.filter(q => q.person === p.id && q.state === 'approved').length
    return [{ id: 'court_time', kind: 'active_minutes', title: this.sport === 'soccer' ? 'Training week' : 'Court time', text: '120 active minutes', goal: 120, coins: 25, of: sum }, { id: 'steady', kind: 'active_days', title: 'Steady', text: '4 active days', goal: 4, coins: 30, of: days }, { id: 'show', kind: 'proofs', title: 'Tell the club', text: '1 approved activity', goal: 1, coins: 15, of: told }].map(({ of, ...c }) => ({ ...c, progress: Object.fromEntries(this.people.map(p => [p.id, of(p)])), done: this.people.filter(p => of(p) >= c.goal).map(p => p.id) }))
  }
  // ---- matches: played by the real engine before, shown now
  match(i, at) { const m = this.house.matches[i]; return { ...m, id: `${m.id}-${floor(at / 1000)}`, state: 'live', at: iso(at), ends_at: iso(at + ceil(m.duration) * SEC) } }
  shown(m) { const { score, sets, winner, draw, best, ...live } = m; return m.state === 'done' ? m : live }
  over(m) { const r = this.house.rewards, rewards = {}; for (const k of ['home', 'away']) for (const p of m[k].players) if (!p.id.startsWith('bot:')) { const won = m.winner === k, o = rewards[p.id] = { xp: r.play.xp + (won ? r.win.xp : m.draw ? r.draw.xp : 0), coins: r.play.coins + (won ? r.win.coins : m.draw ? r.draw.coins : 0) }; if (m.best === p.id) { o.xp += r.best.xp; o.coins += r.best.coins } } return { ...m, state: 'done', rewards } }
  line(m) { const s = m.sets ? m.sets[0] : m.score; return m.draw ? `${B(m.home.name)} and ${B(m.away.name)} drew ${s[0]}\u2013${s[1]}` : m.winner === 'home' ? `${B(m.home.name)} beat ${B(m.away.name)} ${s[0]}\u2013${s[1]}` : `${B(m.away.name)} beat ${B(m.home.name)} ${s[1]}\u2013${s[0]}` }
  world() {
    const { house: h } = this, at = this.slot(this.now(), 1), next = this.match(0, at), { timeline, commentary, score, sets, winner, draw, best, seed, engine, duration, ends_at, ...plan } = next
    return { sport: h.sport, format: h.format, mode: 'balance', teams: h.teams.map(t => ({ ...t, people: h.sides[t.id], bots: [] })), bots: [], calendar: h.calendar, rewards: h.rewards, next: { ...plan, id: `wk_${floor(at / 1000)}`, kind: 'weekly', state: 'scheduled' }, ...(this.live && { live: this.shown(this.live) }), played: this.played.slice(0, 8).map((m, i) => { if (i < 3) return m; const { timeline, commentary, ...short } = m; return short }) }
  }
  // A match begins now; when it is over, everybody who played gets what the club pays.
  plays(i, at = this.now() + 3 * SEC) {
    const m = this.live = this.match(i, at); this.later((Date.parse(m.ends_at) - this.now()) / SEC, () => {
      const done = this.over(m); this.live = null; this.played.unshift(done); if (m.kind !== 'practice') for (const [id, r] of Object.entries(done.rewards)) { const p = this.by.get(id); if (p) { p.books.xp += r.xp; p.books.coins += r.coins; p.books.lines.unshift({ at: m.ends_at, rule: 'match_play', xp: r.xp, text: this.line(m) }) } }
      const [star, ...rest] = [m.best, ...Object.keys(done.rewards).filter(id => id !== m.best)].filter(Boolean); this.tell(['matches', 'scores', 'whats_new'], this.said('match_result', star ?? ME, this.line(m), { targets: rest, subject: { kind: 'other', ref: m.id, title: this.line(m) } }))
    }); return m
  }
  // ---- two people against each other, for coins or for fun
  can(id) { const { stamina, speed, power, form } = this.by.get(id).stats; return { stamina, speed, power, form } }
  asks(from, to, stake, id = ++this.n) { const b = { id: `m_${id}`, from, to, at: iso(this.now()), stake, state: 'open' }; this.bets.unshift(b); this.bets.length = min(this.bets.length, 12); this.later(600, () => { if (b.state !== 'open') return; b.state = 'expired'; this.tell(['matches']) }); return [b, this.said('match_challenge', from, `${B(this.by.get(from).name)} challenged ${B(this.by.get(to).name)}`, { targets: [to] })] }
  answers(b, yes) { if (b.state !== 'open') return; b.state = yes ? 'accepted' : 'declined'; b.answered_at = iso(this.now()) }
  // The match is over: the coins go from one to the other, once. Answers what the visitor won or lost
  settles(b, winner, score) {
    const loser = winner === b.from ? b.to : b.from, [W, L] = [winner, loser].map(p => this.by.get(p)), pot = min(b.stake, L.books.coins), points = `${max(...score)}\u2013${min(...score)}`, at = iso(this.now()), game = this.sport === 'soccer' ? 'Soccer' : 'Padel'; b.state = 'played'
    if (pot) { W.books.coins += pot; W.books.lines.unshift({ at, rule: 'match_won', coins: pot, text: `${game}: beat ${B(L.name)} ${points}` }); L.books.coins -= pot; L.books.lines.unshift({ at, rule: 'match_lost', coins: -pot, text: `${game}: lost to ${B(W.name)}` }) }
    this.results.unshift({ id: `r_${b.id}`, match: b.id, at, winner, loser, score: points, live: true, stake: b.stake, pot }); this.results.length = min(this.results.length, 12); queueMicrotask(() => this.tell(['matches', 'scores'], this.said('match_result', winner, `${B(W.name)} beat ${B(L.name)} ${points}`, { targets: [loser] }))); return winner === ME ? pot : 0 - pot
  }
  // ---- somebody moved: minutes become points, coins and sparks
  moved(id, minutes, { counted = minutes } = {}) {
    const p = this.by.get(id), was = this.counts(p.days[0]); p.raw += minutes; p.days[0] += counted; const now = this.counts(p.days[0]), more = now - was, { books } = p, date = says(this.now()); if (!more) return 0
    books.xp += more; books.coins += more; books.week += more; const l = books.lines.find(l => l.rule === 'sport_day' && l.text.endsWith(date)); if (l) Object.assign(l, { xp: now, text: `Active ${now} min, ${date}`, at: iso(this.now()) }); else books.lines.unshift({ at: iso(this.now()), rule: 'sport_day', xp: now, text: `Active ${now} min, ${date}` })
    const f = this.flight; f.fuel += more; f.by[id] = (f.by[id] ?? 0) + more; return more
  }
  // They tell the club; it counts when somebody believes it.
  tells(id, { minutes, kind, date = day(this.now()), text = '', image = null }) { const q = { id: `t_p${++this.n}`, person: id, minutes, kind, date, text, image, source: image ? 'photo' : 'peer', state: 'held', at: this.now(), answers: [] }; this.proofs.unshift(q); return [q, this.said('post', id, this.about(q), { subject: { kind: 'thread', ref: `board:${q.id}`, title: this.about(q) }, source: 'board' })] }
  about(q) { return `${q.minutes} min of ${kindName(q.kind)}, ${says(Date.parse(q.date + 'T12:00:00'))}` }
  believes(q, id, text = 'Well done!') {
    if (q.state !== 'held') return; q.state = 'approved'; q.counted = this.told(q.minutes); q.approved = id; q.answers.push({ id: `r_${++this.n}`, by: id, body: text, approve: true, at: this.now() })
    const k = round((Date.parse(day(this.now()) + 'T12:00:00') - Date.parse(q.date + 'T12:00:00')) / DAY); if (k > 0) { const p = this.by.get(q.person), was = this.counts(p.days[k]); p.days[k] += q.counted; const more = this.counts(p.days[k]) - was; p.books.xp += more; p.books.coins += more; this.flight.fuel += more; this.flight.by[q.person] = (this.flight.by[q.person] ?? 0) + more } else this.moved(q.person, q.minutes, { counted: q.counted })
    this.tell(['activity', 'scores', 'flight', 'game_master'], this.said('answer', id, `Answered ${this.about(q)}`, { targets: [q.person], subject: { kind: 'thread', ref: `board:${q.id}`, title: this.about(q) }, source: 'board' }))
  }
  said(kind, id, text, more = {}) { const e = { id: `e${++this.n}`, at: iso(this.now()), kind, actor: id, text, source: 'office', visibility: 'public', ...more }; this.events.push(e); if (this.events.length > 300) this.events.splice(0, 150); return e }
  // ---- the two ways the world talks to its club
  bind() {
    const club = this, say = (status, b) => new Response(b === undefined ? null : JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } })
    this.fetch = async (url, { method = 'GET', body } = {}) => {
      const u = new URL(url, 'http://club.invalid'), at = u.pathname, m = body ? JSON.parse(body) : null; try {
        if (at === '/.well-known/agent-office') return say(200, { spec_versions: ['agent-office-feed/0.1'], server: { name: 'try-it', version: '0' }, office: { name: this.house.name, world: { theme: this.sport } }, auth: { type: 'none' }, endpoints: { feed: '/v0/feed', actions: '/v0/actions', live: '/v0/live', board: '/v0/board' } })
        if (at === '/v0/feed') return u.searchParams.get('since') === this.cursor ? say(304) : say(200, this.feed()); if (at === '/v0/actions' && method === 'POST') { const r = this.act(m); return say(r.ok ? 200 : 409, r) } if (at === '/v0/activity') return say(200, this.mine(u.searchParams)); if (at.startsWith('/v0/board')) return this.board(at.slice(9), method, m, say)
      } catch (e) { if (e instanceof No) return say(409, { error: { code: e.code, message: e.message } }); throw e } return say(404, { error: { code: 'not_found', message: 'There is nothing here.' } })
    }
    this.WebSocket = class { constructor() { this.readyState = 0; setTimeout(() => { if (this.readyState) return; this.readyState = 1; club.lines.add(this); this.onopen?.({}) }, 0) } send(m) { club.hear(JSON.parse(m), this) } tell(m) { if (this.readyState === 1) this.onmessage?.({ data: JSON.stringify(m) }) } close() { if (this.readyState === 3) return; this.readyState = 3; club.lines.delete(this); this.onclose?.({ code: 1000 }) } }
  }
  hear(m, line) { if (m.t === 'hello') { line.tell({ t: 'welcome', cursor: this.cursor }); if (m.cursor !== this.cursor) line.tell({ t: 'feed', cursor: this.cursor, full: this.feed() }) } else if (m.t === 'ping') line.tell({ t: 'pong' }); else if (m.t === 'play') this.courts.hear(m, line) }
  // my own days, as the server keeps them
  mine(q) { const { days } = this.by.get(ME), t = this.now(), from = q.get('from') ?? '', to = q.get('to') ?? '9'; return { days: days.map((m, k) => ({ date: day(t - k * DAY), source: 'health_connect', active_minutes: this.counts(m), sessions: [], updated_at: iso(t - k * DAY) })).filter(d => d.active_minutes && d.date >= from && d.date <= to).reverse() } }
  who(id) { return { id, name: this.by.get(id)?.name ?? '', kind: 'human' } }
  // the board: a few threads, and one for each activity somebody told of
  thread(t, whole) {
    const q = t.person ? t : null, author = q?.person ?? t.by, at = t.at, last = t.answers.at(-1)?.at ?? at, head = { id: t.id, title: q ? this.about(q) : t.title, state: 'open', author: this.who(author), ask: [], waiting_on: [], replies: t.answers.length, created_at: iso(at), updated_at: iso(last), url: `/board/t/${t.id}`, ...(q && { proof: { person: q.person, date: q.date, minutes: q.minutes, kind: q.kind, source: q.source, state: q.state, ...(q.state === 'held' ? { held_reason: 'It counts when a teammate approves it.' } : { counted_minutes: q.counted, approved_by: this.who(q.approved) }) } }) }
    return whole ? { ...head, body: q ? q.text : t.body, posts: t.answers.map(a => ({ id: a.id, author: this.who(a.by), body: a.body, ...(a.approve && { approve: true }), created_at: iso(a.at) })), can: { reply: true, approve: !!q && q.person !== ME && q.state === 'held', resolve: author === ME } } : head
  }
  board(path, method, m, say) {
    const all = () => [...this.proofs, ...this.threads].sort((a, b) => b.at - a.at), [, what, id, more] = path.split('/'), text = s => String(s ?? '').trim()
    if (what === 'proofs' && method === 'POST') { const minutes = round(Number(m.minutes)); if (!(minutes >= 1 && minutes <= 300)) no('invalid', 'Tell us 1 to 300 minutes.'); const [q, e] = this.tells(ME, { minutes, kind: String(m.kind ?? this.sport), date: m.date, text: text(m.text), image: m.image ?? null }); queueMicrotask(() => this.tell(['activity'], e)); this.later(3.2, () => this.believes(q, this.house.believes, ['Well done!', 'Yes! I saw you.', 'Strong.'][this.n % 3])); return say(201, this.thread(q, true)) }
    if (what === 'proofs' && more === 'image') { const q = this.proofs.find(q => q.id === id); if (!q?.image) return say(404, { error: { code: 'not_found', message: 'There is no photo.' } }); if (q.image.startsWith('./')) return fetch(new URL(q.image, import.meta.url)); return new Response(Uint8Array.from(atob(q.image), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg' } }) }
    if (what === 'threads' && !id && method === 'GET') return say(200, { threads: all().map(t => this.thread(t)), next: null })
    if (what === 'threads' && !id) { const t = { id: `t_n${++this.n}`, title: text(m.title), body: text(m.body), by: ME, at: this.now(), answers: [] }; if (!t.title) no('invalid', 'Write a title.'); this.threads.unshift(t); queueMicrotask(() => this.tell([], this.said('post', ME, t.title, { subject: { kind: 'thread', ref: `board:${t.id}`, title: t.title }, source: 'board' }))); return say(201, this.thread(t, true)) }
    const t = all().find(t => t.id === id) ?? no('not_found', 'There is no such thread.'); if (method === 'GET') return say(200, this.thread(t, true)); if (more === 'replies') { if (m.approve) { if (t.person === ME || t.state !== 'held') no('invalid', 'There is nothing to approve.'); this.believes(t, ME, text(m.body) || 'Well done!'); this.onapproved?.(t) } else { if (!text(m.body)) no('invalid', 'Write something.'); t.answers.push({ id: `r_${++this.n}`, by: ME, body: text(m.body), at: this.now() }) } return say(201, this.thread(t, true)) } return say(200, this.thread(t, true))
  }
  // these parts are new: whoever has the club open hears it
  tell(parts, ...events) { this.turn++; const m = copy({ t: 'feed', cursor: this.cursor, replace: Object.fromEntries(parts.map(k => [k, this.parts[k]()])), events: events.filter(Boolean) }); for (const l of [...this.lines]) l.tell(m) }
  // ---- what the visitor does
  act({ id, type, ...r }) { const base = { spec: 'agent-office-feed/0.1', id }; try { const [parts = [], ...events] = this.does[type]?.(r, id) ?? no('invalid', 'Unknown action.'); if (parts.length || events.length) queueMicrotask(() => this.tell(parts, ...events)); return { ...base, ok: true, coins: this.by.get(ME).books.coins } } catch (e) { if (!(e instanceof No)) throw e; return { ...base, ok: false, error: { code: e.code, message: e.message } } } }
  item(id) { return this.house.shop.catalog.find(i => i.id === id) ?? no('not_found', 'There is no such item.') }
  // where one wears it: rackets and moves have their tab as a place
  place(it) { return it.slot === 'shelf' || it.tab === 'trophies' ? 'shelf' : it.slot ?? { racket: 'racket', moves: 'celebration', pets: 'pet' }[it.tab] ?? it.tab }
  spend(id, coins, text, rule) { const { books } = this.by.get(id); if (books.coins < coins) no('not_enough_coins', `You need ${coins} coins.`); books.coins -= coins; books.spent += coins; if (coins) books.lines.unshift({ at: iso(this.now()), rule, coins: -coins, text }) }
  gift(id, coins, text, at = this.now(), rule = 'gift') { const { books } = this.by.get(id); books.coins += coins; books.gifts += coins; books.lines.unshift({ at: iso(at), rule, coins, text }) }
  buys(who, id) { const p = this.by.get(who), it = this.item(id), at = this.place(it); if (!it.price || p.owned.includes(id)) no('already_owned', 'You already have this.'); if ((it.level_min ?? 1) > this.level(p.books.xp).n) no('level_too_low', `You need level ${it.level_min}.`); this.spend(who, it.price, `Bought ${it.name}`, 'buy'); p.owned.push(id); if (at !== 'shelf') p.worn[at] = id; else if (p.shown.length < 5) p.shown.push(id); return [['shop', 'scores', 'people'], this.said('purchase', who, `${p.name} bought ${it.name}`, { subject: { kind: 'other', ref: id, title: it.name } })] }
  mineToo(id) { const p = this.by.get(ME), it = this.item(id); if (it.price && !p.owned.includes(id)) no('forbidden', 'You do not own this item.'); return [p, it, this.place(it)] }
  does = {
    buy: r => this.buys(ME, r.item), wear: r => { const [p, it, at] = this.mineToo(r.item); if (at === 'shelf') no('invalid', 'This item is not worn.'); p.worn[at] = it.id; return [['shop', 'people']] }, unwear: r => { delete this.by.get(ME).worn[r.slot]; return [['shop', 'people']] },
    show: r => { const [p, it, at] = this.mineToo(r.item); if (at !== 'shelf') no('invalid', 'This item does not go on the shelf.'); if (!p.shown.includes(it.id)) p.shown.push(it.id); return [['shop']] }, hide: r => { const p = this.by.get(ME); p.shown = p.shown.filter(i => i !== r.item); return [['shop']] },
    hello: r => { const p = this.by.get(r.person) ?? no('not_found', 'There is no such person here.'), coins = Number(r.coins ?? 0); if (!p.fresh) no('invalid', `${p.name} is not new any more.`); if (p.hello) no('invalid', `You already said hello to ${p.name}.`); if (!(coins >= 0 && coins <= this.R.gifts.hello_max)) no('invalid', `Give 0 to ${this.R.gifts.hello_max} coins.`); this.spend(ME, coins, `Said hello to ${p.name}`, 'hello_given'); p.hello = true; if (coins) this.gift(p.id, coins, 'You said hello', this.now(), 'hello'); return [['scores'], this.said('hello', ME, `You said hello to ${p.name}`, { targets: [p.id] })] },
    clap: r => { this.claps++; const e = this.said('clap', ME, 'You clapped', r.person ? { targets: [r.person] } : {}); for (const l of this.lines) l.tell({ t: 'clap', from: ME, ...(r.person && { to: r.person }) }); return [['live'], e] }, request: () => [],
    // a friend says yes after a moment; whoever is out comes for it
    challenge: (r, id) => {
      const p = this.by.get(r.person) ?? no('not_found', 'There is no such person here.'), stake = Number(r.stake ?? 0), { stake_max } = this.house.rules, busy = q => this.bets.some(b => (b.state === 'open' || b.state === 'accepted') && (b.from === q || b.to === q)); if (this.sport !== 'padel') no('invalid', 'In soccer you play in teams.'); if (p.id === ME) no('invalid', 'Pick someone else.'); if (!(Number.isInteger(stake) && stake >= 0 && stake <= stake_max)) no('invalid', `Bet 1 to ${stake_max} coins.`)
      if (this.by.get(ME).books.coins < stake) no('not_enough_coins', `You need ${stake} coins.`); if (p.books.coins < stake) no('not_enough_coins', `${p.name} does not have ${stake} coins.`); if (busy(ME)) no('invalid', 'You are already in a match.'); const [b, e] = this.asks(ME, p.id, stake, id); this.later(p.here ? 2.6 : 6, () => { if (b.state !== 'open') return; const out = !p.here; p.here = true; this.answers(b, true); this.tell(['matches', ...(out ? ['live', 'presence'] : [])]) }); return [['matches'], e]
    },
    accept: r => this.answered(r, true), decline: r => this.answered(r, false),
    practice: () => { if (this.live) no('locked', 'A match is being played. Wait for its end.'); this.plays(3); return [['matches']] },
    launch: () => { const f = this.flight; if (f.next) return []; if (f.fuel < f.goal) no('locked', `The tank is not full yet: ${f.fuel} of ${f.goal}.`); const at = ceil(this.now() / SEC) * SEC + this.R.flight.countdown_seconds * SEC; f.next = { id: `flight-${f.number}`, number: f.number, at: iso(at), by: ME, crew: this.people.map(p => p.id) }; this.later((at - this.now()) / SEC, () => this.takeOff()); return [['flight']] }
  }
  answered(r, yes) { const b = this.bets.find(b => b.id === r.challenge) ?? no('not_found', 'There is no such challenge.'); if (b.to !== ME) no('forbidden', 'This challenge is not for you.'); if (b.state !== 'open') no('invalid', 'This challenge is not open.'); this.answers(b, yes); return [['matches']] }
  // the journey: the goal burns, everybody gets the gift, what is above it stays for the next one
  takeOff() {
    const f = this.flight, { next } = f, left = f.fuel - f.goal, { gift } = this.R.flight, name = this.sport === 'soccer' ? 'Cup Night' : 'Journey'; for (const p of next.crew) this.gift(p, gift, `${name} ${f.number}`, Date.parse(next.at), 'flight_gift')
    f.flown.unshift({ id: next.id, number: next.number, at: next.at, by: next.by, crew: next.crew, crew_count: next.crew.length, fuel: f.goal }); Object.assign(f, { number: f.number + 1, goal: 160, fuel: left, by: left ? { [ME]: left } : {}, since: next.at, next: null }); this.tell(['flight', 'scores'], this.said('launched', next.by, `${name} ${next.number}`, { subject: { kind: 'other', ref: next.id, title: `${name} ${next.number}` } })); this.onflown?.(next.number)
    // and now that they know each other: somebody wants to play the visitor
    if (this.sport === 'padel' && !this.calm && !this.bets.length) this.later(38, () => { const stake = min(10, this.by.get(ME).books.coins, this.by.get(RIVAL).books.coins); if (this.bets.length || !stake) return; const [, e] = this.asks(RIVAL, ME, stake); this.tell(['matches'], e) })
  }
  // ---- what happens by itself. begin(): the visitor stands in the club, the story can start
  begin() { if (this.begun) return; this.begun = true; if (!this.calm) this.story() }
  story() {
    const { ask, last: [who, minutes] } = this.house, spark = (id, n) => { if (this.moved(id, n)) this.tell(['activity', 'scores', 'flight', 'game_master']) }; let full = false
    this.later(1.2, () => { const [q, e] = this.tells(ask.by, { minutes: ask.minutes, kind: ask.kind, text: ask.text, image: ask.image ?? `./${this.sport}-selfie.webp` }); this.tell(['activity'], e); this.later(75, () => this.believes(q, this.house.believes)) }) // (whoever does not want to look at it: a teammate says yes)
    const lack = () => this.flight.goal - this.flight.fuel, help = () => { if (full || this.flight.number !== 3 || this.flight.next) return; if (lack() > 0) spark(who, max(minutes, lack())); full = true }
    this.later(150, help); this.later(26, () => this.life())
  }
  life() {
    const R = this.dice, pick = l => l[floor(R() * l.length)], here = this.people.filter(p => p.id !== ME), r = R(), f = this.flight, near = f.goal - f.fuel; this.later(9 + R() * 11, () => this.life()); if (f.next) return
    if (!this.live && this.flight.number > 3 && this.now() - (this.lastMatch ?? 0) > 9 * MIN) { this.lastMatch = this.now(); this.plays(2, this.now() + 45 * SEC); return this.tell(['matches']) }
    if (r < 0.12) { const p = pick(here), it = pick(this.house.shop.catalog.filter(i => !p.owned.includes(i.id) && this.place(i) !== 'shelf' && i.price <= p.books.coins && (i.level_min ?? 1) <= this.level(p.books.xp).n)); if (it) return this.tell(...this.buys(p.id, it.id)) }
    if (r < 0.24) { const p = pick(here); p.here = !p.here; return this.tell(['live', 'presence']) } if (r < 0.34) { this.claps++; for (const l of this.lines) l.tell({ t: 'clap', from: pick(here).id }); return this.tell(['live']) }
    // the first tank waits for the visitor: others move only a little until it has flown
    const n = 3 + floor(R() * 14); if (this.flight.number === 3 && n >= near) return; const p = pick(here.filter(p => this.counts(p.days[0]) < 80)); if (p && this.moved(p.id, n)) this.tell(['activity', 'scores', 'flight', 'game_master'])
  }
}
