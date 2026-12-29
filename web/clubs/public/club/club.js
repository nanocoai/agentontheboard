// SPDX-License-Identifier: Apache-2.0
// The club as a page knows it: people, minutes, coins, stats, the tank, the matches. All of it comes over the line to the
// server (link/link.js). Nothing in here draws, so node tests it (web/clubs/test/club.test.mjs), and both the world and the
// panels read the same numbers. What a person does answers { ok, error: { code, message } }, and never throws.
//
//   const club = new Club(link)          the line is open already
//   club.on('change', names => …)        something is new: a Set of 'people' 'moved' 'purse' 'tank' 'matches' 'bets' 'shop' 'weekly' 'here' 'courts'
//   club.on('event', e => …)             it happened just now: { kind, actor, targets, … } as in the feed
//   club.on('spark', s => …)             somebody moved: { person, minutes } counted since the last time we knew
//   club.on('state' | 'line' | 'clap' | 'play', …)   as the line tells it
import { kits, slots } from './slots.js'
const { max, min, floor, ceil, round } = Math, MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR
const SECTIONS = { people: ['people'], here: ['live', 'presence'], courts: ['live'], moved: ['activity'], purse: ['scores'], tank: ['flight'], matches: ['matches', 'office'], bets: ['matches'], shop: ['shop', 'people', 'scores'], weekly: ['game_master'], news: ['whats_new'] }
const no = (code, message) => ({ ok: false, error: { code, message } })
export const first = name => String(name ?? '').trim().split(/\s+/)[0] ?? ''
// Whose robot is it? The apps know more figures than these pages: somebody with one of those gets one of the six, always the same one, and the
// court, the cards and the small heads all ask here
const SIX = ['bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky'], sum = id => { let n = 7; for (const c of String(id ?? '')) n = (n * 31 + c.codePointAt(0)) >>> 0; return n }
export const robotOf = (cast, id) => { const c = String(cast ?? '').replace(/^.*:/, ''); return SIX.includes(c) ? c : SIX[sum(id) % 6] }
// the kinds of activity somebody can tell of, the club's own sport first
export const KINDS = { padel: 'Padel', soccer: 'Soccer', running: 'Running', walking: 'Walking', cycling: 'Cycling', swimming: 'Swimming', strength: 'Strength', tennis: 'Tennis', basketball: 'Basketball', volleyball: 'Volleyball', badminton: 'Badminton', squash: 'Squash', hiking: 'Hiking', yoga: 'Yoga', pilates: 'Pilates', dancing: 'Dancing', climbing: 'Climbing', martial_arts: 'Martial arts', rowing: 'Rowing', skiing: 'Skiing', other: 'Something else' }
export const STATS = { stamina: 'Stamina', speed: 'Speed', power: 'Power', form: 'Form' }

export class Club {
  constructor(link) {
    this.link = link; this.ears = new Map(); this.tick = 0
    link.on('feed', names => { this.tick++; const l = new Set(); for (const [name, of] of Object.entries(SECTIONS)) if (of.some(s => names.has(s))) l.add(name); if (names.has('activity')) this.sparks(); if (l.size) this.tell('change', l) })
    for (const n of ['event', 'state', 'line', 'clap', 'play', 'refused']) link.on(n, m => this.tell(n, m)); this.knew = new Map(this.players.map(p => [p.id, this.moved(p.id).week.counted]))
  }
  on(name, fn) { let l = this.ears.get(name); if (!l) this.ears.set(name, l = new Set()); l.add(fn); return () => l.delete(fn) }
  tell(name, what) { for (const fn of this.ears.get(name) ?? []) try { fn(what) } catch (e) { console.error(e) } }
  // what is worked out of the feed once and kept until the feed changes
  keep(name, make) { const k = this.kept ??= new Map(), o = k.get(name); if (o?.tick === this.tick) return o.v; const v = make(); k.set(name, { tick: this.tick, v }); return v }

  // ---- who and where
  get feed() { return this.link.feed }
  get office() { return this.feed.office ?? {} }
  get sport() { return (this.feed.matches?.world?.sport ?? this.office.world?.theme) === 'soccer' ? 'soccer' : 'padel' }
  get name() { return this.office.name ?? '' }
  get me() { return this.link.me }
  get admin() { return this.link.admin }
  // whoever only looks around: nobody is signed in, or it is somebody whom the club has not taken in
  get guest() { return !this.me || !!this.feed.viewer?.roles?.includes('guest') }
  // nobody else has joined yet
  get alone() { return !this.players.some(p => !p.me) }
  get now() { return this.link.now } // the server's clock, in milliseconds
  get zone() { return this.office.timezone }
  can(action) { return this.link.can(action) }
  get state() { return this.link.state }
  // Everybody who plays here: { id, name, first, cast, colour, worn, pet, me, here, fresh, team, owner? }. AI agents that belong to somebody are not players.
  get players() { return this.keep('players', () => (this.feed.people ?? []).filter(p => p.kind !== 'agent').map(p => this.shape(p))) }
  // one of them, an agent, or a robot of the club ('bot:pixel')
  person(id) { if (!id) return null; const all = this.keep('all', () => new Map([...(this.feed.people ?? []).map(p => [p.id, this.shape(p)]), ...this.robots.map(b => [b.id, b])])); return all.get(id) ?? this.stranger(id) }
  shape(p) { const a = p.avatar ?? {}, name = p.name ?? p.id; return { id: p.id, name, first: first(name), cast: robotOf(a.cast, p.id), colour: a.colour ?? null, worn: a.worn ?? {}, pet: a.companion ?? null, me: p.id === this.me, here: this.here.has(p.id), fresh: !!p.new_until && Date.parse(p.new_until) > this.now, team: this.teamOf(p.id), bot: false, human: p.kind !== 'agent', owner: p.owner ?? null } }
  get robots() { return this.keep('robots', () => { const w = this.world, seen = new Map(); for (const b of [...(w?.bots ?? []), ...[w?.next, w?.live, ...(w?.played ?? [])].flatMap(m => m ? [...(m.home?.players ?? []), ...(m.away?.players ?? [])] : []).filter(p => p.bot)]) if (!seen.has(b.id)) seen.set(b.id, { id: b.id, name: b.name ?? 'Robot', first: b.name ?? 'Robot', cast: robotOf(b.cast, b.id), colour: null, worn: {}, pet: null, me: false, here: false, fresh: false, team: this.teamOf(b.id), bot: true, human: false, owner: null }); return [...seen.values()] }) }
  // somebody who has left the club, in an old match
  stranger(id) { return { id, name: 'Somebody', first: 'Somebody', cast: 'bot-sky', colour: null, worn: {}, pet: null, me: false, here: false, fresh: false, team: null, bot: false, human: true, owner: null, gone: true } }
  // who has the club open at this moment
  get here() { return this.keep('here', () => { const l = this.feed.live?.watchers ?? []; return new Set(l.map(w => w?.person ?? w)) }) }

  // Who plays together at this moment (coarse: a new score every few seconds): { id: 'open' | 'open-2' … | 'bet:…', seats: [person | null: a robot],
  // people: the persons once each, score: [side 0, side 1], waiting: a bet whose other player is not here yet, bet, mine: I am in it }
  get courts() { return this.keep('courts', () => (this.feed.live?.courts ?? []).map(c => { const seats = c.seats.map(id => this.person(id)), people = [...new Map(seats.filter(Boolean).map(p => [p.id, p])).values()]; return { id: c.id, seats, people, score: c.score, waiting: !!c.waiting, bet: c.id.startsWith('bet:'), mine: people.some(p => p.me) } })) }

  // ---- moving: minutes, days, stats
  // { today: { minutes, counted, xp, active, goal, cap, share }, week: { counted, days, goal, bonus, start }, streak: { days, weeks } }
  moved(id = this.me) {
    const a = this.feed.activity?.[id], S = this.office.rules?.sport ?? {}, goal = S.active_day_minutes ?? 20, cap = S.daily_cap_minutes ?? 90, counted = a?.today?.counted ?? 0
    return { today: { date: a?.today?.date ?? this.day(), minutes: a?.today?.minutes ?? 0, counted, xp: a?.today?.xp ?? 0, active: !!a?.today?.active, goal, cap, share: min(1, counted / goal) }, week: { start: a?.week?.start ?? null, minutes: a?.week?.minutes ?? 0, counted: a?.week?.counted ?? 0, days: a?.week?.active_days ?? 0, goal: a?.week?.goal_days ?? S.weekly?.days ?? 4, bonus: !!a?.week?.bonus, xp: S.weekly?.xp ?? 50 }, streak: { days: a?.streak?.days ?? 0, weeks: a?.streak?.weeks ?? 0 } }
  }
  // { stamina, speed, power, form, overall } from 1 to 99
  stats(id = this.me) { const s = this.robotStats(id) ?? this.feed.scores?.[id]?.stats; return { stamina: 15, speed: 15, power: 15, form: 15, overall: 15, ...s } }
  robotStats(id) { return this.world?.bots?.find(b => b.id === id)?.stats ?? null }
  // what the whole club moved: today and in this week
  get together() { return this.keep('together', () => { let today = 0, week = 0, active = 0; for (const p of this.players) { const m = this.moved(p.id); today += m.today.counted; week += m.week.counted; active += m.today.active ? 1 : 0 } return { today, week, active, people: this.players.length } }) }
  // Activity that waits for my yes, and my own that waits for somebody's: { thread, person, minutes, kind, date, photo, at, state }
  get waiting() { return this.proofs('approve') }
  get told() { return this.proofs('mine') }
  proofs(which) { return (this.feed.activity?.[this.me]?.proofs?.[which] ?? []).map(p => ({ ...p, person: p.person ?? this.me, photo: p.source === 'photo' })) }
  // my own days, the newest last: [{ date, counted, minutes, active }] with every day of the last `n`. null: the server does not answer
  async days(n = 28) {
    const S = this.office.rules?.sport ?? {}, to = this.day(), from = this.day(this.now - (n - 1) * DAY); let r; try { r = await this.link.ask(`/v0/activity?from=${from}&to=${to}`) } catch { return null }
    const by = new Map(); for (const d of r.days ?? []) { const o = by.get(d.date) ?? { minutes: 0, sum: 0 }; o.minutes += d.active_minutes; o.sum += d.active_minutes * (S.percent?.[d.source] ?? 100) / 100; by.set(d.date, o) }
    return Array.from({ length: n }, (_, i) => { const date = this.day(this.now - (n - 1 - i) * DAY), o = by.get(date), counted = min(S.daily_cap_minutes ?? 90, floor(o?.sum ?? 0)); return { date, minutes: o?.minutes ?? 0, counted, active: counted >= (S.active_day_minutes ?? 20) } })
  }
  // the days somebody can still tell of, the newest first
  get open_days() { const n = this.office.rules?.sport?.pay_days ?? 7, since = this.feed.people?.find(p => p.id === this.me)?.joined_at, from = since ? this.day(Date.parse(since)) : ''; return Array.from({ length: n }, (_, i) => this.day(this.now - i * DAY)).filter(d => d >= from) }
  // the date in the club's time zone
  day(at = this.now) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: this.zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at) } catch { return new Date(at).toISOString().slice(0, 10) } }
  // somebody moved: the difference to what we knew
  sparks() { for (const p of this.players) { const now = this.moved(p.id).week.counted, was = this.knew?.get(p.id); this.knew?.set(p.id, now); if (was !== undefined && now > was) this.tell('spark', { person: p.id, minutes: now - was }) } }

  // ---- coins, level
  get purse() { const s = this.feed.scores?.[this.me] ?? {}, l = s.level ?? {}; return { coins: s.coins ?? 0, xp: s.xp ?? 0, level: { n: l.n ?? 1, name: l.name ?? '', progress: l.progress ?? 0, left: l.next_xp ? max(0, l.next_xp - (s.xp ?? 0)) : 0, next: this.office.levels?.[l.n ?? 1]?.name ?? null }, history: s.history ?? [] } }
  level(id) { return this.feed.scores?.[id]?.level ?? { n: 1, name: '' } }

  // ---- the tank: what the club moved together. Minutes are sparks for the whale's heart, or seats of the ring
  // phase: filling | ready | countdown. next.left: milliseconds to the lift-off
  get tank() {
    const f = this.feed.flight; if (!f) return { on: false, fuel: 0, goal: 1, share: 0, ready: false, number: 1, mine: 0, by: [], next: null, flown: [], phase: 'filling' }
    const next = f.next && Date.parse(f.next.at) > this.now ? { ...f.next, left: Date.parse(f.next.at) - this.now } : null
    return { on: true, fuel: f.fuel, goal: f.goal, share: min(1, f.fuel / max(1, f.goal)), ready: !!f.ready, number: f.number, mine: f.by?.[this.me] ?? 0, by: Object.entries(f.by ?? {}).sort((a, b) => b[1] - a[1]), next, flown: f.flown ?? [], phase: next ? 'countdown' : f.ready ? 'ready' : 'filling' }
  }

  // ---- matches that the club's robots play by the stats of their people
  get world() { return this.feed.matches?.world ?? null }
  get teams() { const l = this.world?.teams ?? []; return l.map(t => ({ id: t.id, name: t.name, colour: t.colour, people: t.people ?? [], bots: t.bots ?? [], bots_only: !!t.bots_only })) }
  team(id) { return this.teams.find(t => t.id === id) ?? null }
  teamOf(id) { return this.world?.teams?.find(t => t.people?.includes(id) || t.bots?.includes(id))?.id ?? null }
  // { next, live, last, side: my side in it ('home' | 'away' | null), playing: I am in the line-up }
  get fixture() { const w = this.world, m = w?.live ?? w?.next ?? null, side = m && this.sideOf(m, this.me); return { next: w?.next ?? null, live: w?.live ?? null, last: w?.played?.find(m => m.kind !== 'practice') ?? w?.played?.[0] ?? null, side, playing: !!m && [...m.home.players, ...m.away.players].some(p => p.id === this.me) } }
  get played() { return this.world?.played ?? [] }
  match(id) { const w = this.world; return [w?.live, w?.next, ...(w?.played ?? [])].find(m => m?.id === id) ?? null }
  sideOf(m, id) { for (const k of ['home', 'away']) if (m[k].players.some(p => p.id === id) || m[k].bench?.some(p => (p.id ?? p) === id) || m[k].team === this.teamOf(id)) return k; return null }
  // how far a match is, in seconds since its start (a live one by the server's clock)
  clock(m) { return m ? (this.now - Date.parse(m.at)) / 1000 : 0 }
  // What everybody may know of a match at the second t: never what comes later.
  // { i: the moment of now (-1: not begun), moment, score: [h, a] or for padel { sets, games, points }, line: what the Game Master said last, over }
  shown(m, t = this.clock(m)) {
    const l = m?.timeline ?? []; let i = -1; while (i + 1 < l.length && l[i + 1].t <= t) i++
    const lines = m?.commentary?.lines ?? []; let line = null; for (const c of lines) if (c.moment <= i) line = c; else break
    // the score of a point is known when the point is over, not when it begins
    let score = null; for (let k = i; k >= 0 && !score; k--) { const o = l[k]; if (!o.score) continue; if (o.kind === 'point' && k === i && t < o.t + o.d * 0.92) continue; score = o.score } const blank = m?.sport === 'soccer' ? [0, 0] : { sets: [0, 0], games: [0, 0], points: [0, 0] }
    return { i, moment: l[i] ?? null, score: score ?? blank, line, over: !!l.length && l[i]?.kind === 'end' }
  }

  // ---- challenges: two people play against each other, for coins or for fun. Only padel has them
  // { id, from, to, other, stake, at, state: 'open' | 'accepted' | …, way: 'in' (they ask me) | 'out' (I asked) | 'on' (both said yes: the court waits) }
  get bets() { return this.keep('bets', () => (this.feed.matches?.challenges ?? []).filter(c => (c.from === this.me || c.to === this.me) && (c.state === 'open' || c.state === 'accepted')).map(c => ({ ...c, other: c.from === this.me ? c.to : c.from, way: c.state === 'accepted' ? 'on' : c.to === this.me ? 'in' : 'out', room: `bet:${c.id}` }))) }
  get results() { return this.feed.matches?.results ?? [] }
  get champion() { const m = this.feed.matches; return m?.champion && (!m.champion_until || Date.parse(m.champion_until) > this.now) ? m.champion : null }
  // the Game Master's challenges of this week: { id, title, text, goal, coins, mine, done, share }
  get weekly() { return (this.feed.game_master?.challenges ?? []).map(c => { const mine = c.progress?.[this.me] ?? 0, done = !!c.done?.includes?.(this.me); return { id: c.id, kind: c.kind, title: c.title, text: c.text, goal: c.goal, coins: c.coins, mine, done, share: done ? 1 : min(1, mine / max(1, c.goal)), others: (c.done ?? []).filter(p => p !== this.me) } }) }
  get news() { return this.feed.whats_new ?? [] }

  // ---- the shop: { tabs: [{ id, name, icon }], things: [thing…] }
  // thing: { id, item, name, tab, slot, price, rarity, level, own, on, can: 'buy' | 'poor' | 'level' | 'locked' | 'mine', need: coins that are missing }
  get shop() {
    return this.keep('shop', () => {
      const S = this.feed.shop ?? {}, inv = S.inventory?.[this.me] ?? {}, { coins, level } = this.purse, kit = kits[this.sport], owned = new Set(inv.owned ?? []), worn = this.feed.people?.find(p => p.id === this.me)?.avatar?.worn ?? inv.worn ?? {}
      const things = (S.catalog ?? []).filter(i => kit.tabs.includes(i.tab)).map(i => { const own = owned.has(i.id) || !!i.free, slot = i.slot ?? slots[i.tab] ?? i.tab, on = worn[slot] === i.id || worn[i.tab] === i.id || !!inv.shown?.includes(i.id), need = max(0, (i.price ?? 0) - coins), low = (i.level_min ?? 1) > level.n; return { id: i.id, item: i.item, name: i.name, tab: i.tab, slot, price: i.price ?? 0, rarity: i.rarity ?? 'common', level: i.level_min ?? 1, own, on, can: own ? 'mine' : low ? 'level' : i.locked ? 'locked' : need ? 'poor' : 'buy', why: i.lock_reason ?? null, need } })
      const names = new Map((S.tabs ?? []).map(t => [t.id, t])); return { tabs: kit.tabs.filter(t => things.some(i => i.tab === t)).map(id => ({ id, name: names.get(id)?.name ?? id, icon: names.get(id)?.icon ?? null })), things }
    })
  }
  thing(id) { return this.shop.things.find(t => t.id === id) ?? null }

  // ---- what a person does
  act(type, fields) { return this.link.act(type, fields) }
  hello(person, coins = 0) { return this.act('hello', { person, ...(coins && { coins }) }) }
  clap(person) { return this.act('clap', person ? { person } : {}) }
  // hands for one person, seen on both robots by everybody who is here. Without the live line they are only counted
  cheer(person) { return this.link.say?.({ t: 'clap', target: person }) ? Promise.resolve({ ok: true }) : this.clap(person) }
  buy(id) { return this.act('buy', { item: id }) }
  // put on, or take off again: a move and a racket are worn too. A trophy stands on the shelf
  wear(id, on = true) { const t = this.thing(id); if (!t) return Promise.resolve(no('not_found', 'The shop does not have this any more.')); return t.slot === 'shelf' ? this.act(on ? 'show' : 'hide', { item: id }) : on ? this.act('wear', { item: id }) : this.act('unwear', { slot: t.slot }) }
  launch() { return this.act('launch') }
  challenge(person, stake = 0) { return this.act('challenge', { person, stake }) }
  answer(bet, yes) { return this.act(yes ? 'accept' : 'decline', { challenge: bet.id ?? bet }) }
  practice(level = 'normal') { return this.act('practice', { level }) }
  playNow() { return this.act('play_now') }
  // I moved: { date, minutes, kind, text, photo: base64 of a JPEG }. The answer has the thread; .state says whether it counts already
  async tellClub({ date = this.day(), minutes, kind = this.sport, text = '', photo = null }) {
    const n = round(+minutes); if (!(n >= 1 && n <= 300)) return no('invalid', 'Tell us how many minutes: 1 to 300.')
    try { const t = await this.link.ask(`${this.link.ends.board}/proofs`, { method: 'POST', body: { date, minutes: n, kind, ...(text.trim() && { text: text.trim() }), ...(photo && { image: photo }) } }); return { ok: true, thread: t.id, state: t.proof?.state ?? 'held', why: t.proof?.held_reason ?? null } } catch (e) { return no(e.code || 'server_error', e.message) }
  }
  // a teammate's activity: yes, I believe it. thread: from `waiting`
  async approve(thread, text = 'Well done!') { try { await this.link.board.reply(thread, { body: text, approve: true }); return { ok: true } } catch (e) { return no(e.code || 'server_error', e.message) } }
  // not sure yet: a word about it, without a yes. It stands on the board
  async word(thread, text) { try { await this.link.board.reply(thread, { body: text }); return { ok: true } } catch (e) { return no(e.code || 'server_error', e.message) } }
  // the photo of an activity, as an address for an <img> (only for its author and those who may approve). Call .free() when it is gone
  async photo(thread) { try { const r = await this.link.fetch(this.link.at(`${this.link.ends.board}/proofs/${encodeURIComponent(thread)}/image`), { headers: await this.link.headers() }); if (!r.ok) return null; const url = URL.createObjectURL(await r.blob()); return { url, free: () => URL.revokeObjectURL(url) } } catch { return null } }
}
export { MIN, HOUR, DAY, ceil }
