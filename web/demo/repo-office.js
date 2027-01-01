// SPDX-License-Identifier: Apache-2.0
// The office of a public repository: the people who work on it and their last work, as GitHub shows them to everybody (github.js), by
// the rules of a real office (repo.js opens it). It lives in the page, as the demo does (office.js), and nothing leaves the browser but the questions to GitHub.
//
//   new RepoOffice(await look('acme/rocket'), { as: 'ada' })      as: the visitor is one of them, and sees who waits for them. Else a guest
//
// Nobody in here is made up, and nobody in here has joined this office (features.joined). So nothing is made up about them: nothing says that
// they are here or at work, they say nothing and answer nothing, and a number is only as sure as GitHub's lists, which have the last things and
// not all of them. A pull request that waits for a review costs nobody a point here. What is play: their robots, what those wear and what
// they do all day, and what the visitor builds and buys.
import { steeper } from './builds.js'
import { Office, no } from './office.js'
import { news } from './github.js'
import { HOUSE } from './house.js'
const { ceil, max, min } = Math, SEC = 1000, HOUR = 3_600_000, DAY = 24 * HOUR, ME = 'you', RULES = HOUSE.office.rules, iso = t => new Date(Math.floor(t / 1000) * 1000).toISOString().replace('.000Z', 'Z')
// the floors, from the ground up
const TEAMS = { machines: 'Machine room', door: 'First pull request', before: 'Active earlier', week: 'Recently active' }
const CASTS = [['bot-mint', '#3fcf9f'], ['bot-coral', '#ff6a5c'], ['bot-violet', '#9a7bff'], ['bot-gold', '#e7b13d'], ['bot-blue', '#4a7dff'], ['bot-sky', '#4cc3f7']]
// what the robots wear, by lot: friendly things only
const WEAR = [{ hat: 'cap' }, { hat: 'headphones' }, { outfit: 'hoodie' }, { hat: 'beanie' }, { back: 'backpack' }, { hat: 'shades' }, {}, { outfit: 'astronaut' }, { hat: 'cowboy-hat' }, { back: 'jetpack' }, { outfit: 'wizard' }, { hat: 'propeller-cap' }, { back: 'cape' }, { outfit: 'detective' }, { hat: 'vr-headset' }, { outfit: 'builder' }, {}, { hat: 'chef-hat' }, { outfit: 'diver' }, { hat: 'top-hat' }]
const PETS = ['corgi', 'turtle', 'hamster', 'robot-dog'], DESK = ['rubber-duck', 'espresso', 'bonsai', 'book-stack', 'lava-lamp', 'monstera', 'globe', 'terrarium', 'lucky-cat']
const HELPER = { Claude: '#d9805f', Copilot: '#8f7bf0', Codex: '#dfe7e4', Cursor: '#4b5563', Gemini: '#6fa3ff' }
const lot = (id, salt = '') => { let n = 2166136261; for (const c of `${id}/${salt}`) n = Math.imul(n ^ c.codePointAt(0), 16777619); return ((n ^ n >>> 15) >>> 0) }, times = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, month = t => new Date(t).toLocaleDateString('en', { month: 'long', year: 'numeric' })
// what one did, in a few words, and what these words are after one more merge or review. The first of KINDS that somebody did is the one that is said
const KINDS = ['merge', 'commit', 'review'], after = (title, what) => { const [, n = 0, kind] = /^(?:(\d+)|Last) (merge|commit|review)s? /.exec(title) ?? []; return kind && KINDS.indexOf(kind) < KINDS.indexOf(what) ? title : `${times(kind === what ? Number(n) + 1 : 1, what)} lately` }, openly = n => n > 1 ? 'Open pull requests' : n ? 'An open pull request' : ''

/** What an office begins with (office.js, world), from a repository. */
function worldOf(data, as, now) {
  const all = data.people, by = new Map(all.map(p => [p.id, p])), me = as && by.get(as.toLowerCase()), id = q => me && q === me.id ? ME : q, open = new Map(Object.entries(data.open))
  // What one did, in a few words. GitHub's lists end somewhere: so it is "lately", or when the last one was, and never how many there are in all
  const did = new Map(); for (const d of data.deeds) { const what = d.direct ? 'commit' : d.kind === 'merged' ? 'merge' : 'review', c = did.get(d.by) ?? {}; (c[what] ??= []).push(d.at); did.set(d.by, c) }
  const bare = p => p.asked ? 'Has a review to do' : p.code ? 'Wrote code' : p.did ?? '', title = p => { if (p.owner) return `Writes with ${by.get(p.owner).name}`; if (p.agent) return p.ai ? 'AI agent' : 'Bot'; const c = did.get(p.id) ?? {}; for (const what of KINDS) if (c[what]) { const last = max(...c[what]), l = c[what].filter(t => now - t < 30 * DAY); return l.length ? `${times(l.length, what)} lately` : `Last ${what} in ${month(last)}` } return openly(p.open) || bare(p) }
  // The floors say when, and never who counts more: something of theirs happened this week (or somebody asked them for a review), or before that; the first pull request of those at the door is still open; and the bots. A handful gets no floor of its own
  const crew = all.filter(p => !p.owner), when = p => now - max(p.last, p.asked) < 7 * DAY ? 'week' : 'before', group = new Map(crew.map(p => [p.id, p.agent ? 'machines' : p.door ? 'door' : when(p)])), size = g => [...group.values()].filter(q => q === g).length
  for (const g of ['door', 'machines']) if (size(g) < 4) for (const p of crew) if (group.get(p.id) === g) group.set(p.id, when(p))
  const names = { ...TEAMS }; if (size('week') < 5 || size('before') < 4) { if (size('before')) names.week = 'Contributors'; for (const [k, g] of group) if (g === 'before') group.set(k, 'week') }
  const teams = Object.entries(names).filter(([g]) => g === 'week' || size(g)).map(([g, name], _, l) => [g, l.length === 1 ? data.name.split('/')[1] : name]), faces = {}, folk = all.map((p, i) => {
    const n = lot(p.id), [cast, colour] = CASTS[n % CASTS.length]; if (p.agent) faces[id(p.id)] = { body: 'bot-mint', paint: HELPER[p.name] ?? ['#5f6f82', '#7d8f6b', '#8a6f9b'][n % 3], face: '#141a20', ink: '#ffb454', eyes: p.owner ? 'code' : 'visor', logo: p.owner ? 'prompt' : 'found', logo_at: 'chest' }
    const worn = p.agent ? {} : { ...WEAR[lot(p.id, 'wear') % WEAR.length] }; if (!p.agent && lot(p.id, 'pet') % 5 === 0) worn.pet = PETS[lot(p.id, 'which') % PETS.length]
    return { id: id(p.id), name: p.name, team: group.get(p.owner ?? p.id) ?? 'week', title: title(p), cast, colour, state: 'around', worn, shown: p.agent ? [] : [...new Set([DESK[lot(p.id, 'a') % DESK.length], ...(n % 3 ? [DESK[lot(p.id, 'b') % DESK.length]] : [])])], coins: 0, joined: now - 400 * DAY + (p.owner ? all.length + i : i) * HOUR, last: p.last, seen: p.seen, open: open.get(p.id) ?? [], bare: bare(p), ...(p.owner && { owner: id(p.owner) }), ...(p.agent && { agent: true }) }
  })
  if (!me) folk.unshift({ id: ME, name: 'You', team: 'week', title: 'Guest', cast: 'bot-mint', colour: '#3fcf9f', state: 'working', worn: {}, shown: [], coins: 0, joined: now - 401 * DAY })
  return { id: `repo-${data.name.toLowerCase().replace('/', '--')}`, name: data.name, sign: data.name.split('/')[1].toUpperCase().slice(0, 16), teams, folk, homes: {}, whole: true /* nobody works for the visitor here, so what they buy comes in one piece */, faces, news: [], links: {}, features: { joined: false, ranks: false, ambient_banter: false, smack: false, hello: false, whats_new: false, ask_why: false, collectibles: false }, data, called: id }
}
export class RepoOffice extends Office {
  constructor(data, { as = null, now = () => Date.now(), ...more } = {}) { super({ ...more, now, house: true, world: worldOf(data, as, now()) }); this.known = new Set(data.known); this.titles = new Map(Object.entries(data.titles)); this.desks() }
  /** What an event says about a deed, with the way to it. */
  says({ kind, title, ref, direct }) { const url = `https://github.com/${this.world.name}/${direct ? 'commit' : 'pull'}/${ref.replace('#', '')}`; return [{ kind: direct ? 'other' : 'pull_request', ref, title, url }, `${{ merged: direct ? 'Committed' : 'Merged', approved: 'Approved', changes_requested: 'Asked for changes on' }[kind]} ${title}`] }
  past(t) {
    const { data, called } = this.world; this.claps = 0; for (const d of data.deeds) this.did(d.kind, called(d.by), { at: min(d.at, t), work: { says: this.says(d) }, free: this.by.get(called(d.by)).agent, ...(d.direct && { rule: 'commit' }) })
    this.gift(ME, RULES.gifts.welcome, 'Welcome to the office', t - HOUR); this.gift(ME, 400, 'Play money, to try the shop', t - HOUR); for (const p of this.people) p.books.lines.sort((a, b) => a.at < b.at ? 1 : -1)
  }
  // Which robots sit at their desk and type: of whoever did something in the last day, or belongs to the third that did something last, in this week. The others have a break. (That is play: the page says of nobody that they are at work.) → did something change?
  desks() {
    const now = this.now(), l = this.people.filter(p => !p.owner && p.id !== ME).map(p => p.last).sort((a, b) => b - a), third = l[max(4, ceil(l.length / 3))] ?? 0; let changed = false
    for (const p of this.people) { const { id, last } = this.by.get(p.owner) ?? p, state = id === ME || now - last < DAY || last > third && now - last < 7 * DAY ? 'working' : 'around'; if (p.state !== state) { p.state = state; changed = true } } return changed
  }
  // what a build takes: half of what they earned in the last two weeks, as in every office. Nobody has pressed the button yet, so all their points are in the bar
  get then() { const from = iso(this.first - 14 * DAY); this.takes ??= min(RULES.flight.max, max(RULES.flight.min, ceil(this.people.reduce((a, p) => a + p.books.lines.reduce((b, l) => b + (l.xp > 0 && l.at > from ? l.xp : 0), 0), 0) / 2))); return steeper(this.takes, this.built?.length) }
  // (a small or a quiet one has fewer than any build takes: there, all of them are the first floor)
  tank(t) { this.first = t; const fuel = this.people.reduce((a, p) => a + p.books.xp, 0), { by, since } = this.newest(fuel, t); this.flight = { number: 1, goal: fuel ? min(this.then, fuel) : this.then, fuel, by, since: iso(since), next: null, flown: [] }; this.built = [] }
  waiting(t) { const { data, called } = this.world; this.waits = data.waits.map(w => ({ id: w.id, from: called(w.from), to: w.to.map(called), since: iso(min(w.since, t)), kind: 'review', subject: { kind: 'pull_request', ref: w.ref, title: w.title, url: `https://github.com/${this.world.name}/pull/${w.ref.slice(1)}` }, visibility: 'public', penalty: { now: 0, cap: 0, clock_seconds: 0, grace_seconds: RULES.waits.grace_hours * 3600 } })) }
  // No story: they are at work. While somebody looks, the page asks GitHub every four minutes what has happened, after a quarter of an hour every ten, and that happens here.
  // The last questions of the hour are for opening another repository: then it waits until there are new ones
  // (answers that are more than a minute old were kept from before: then it asks at once)
  story() { const { at, left, resets } = this.world.data, now = this.now(); this.listen(left < 12 && now < resets ? this.until(resets) : now - at > 60 * SEC ? 2 : 240) } life() {}
  until(resets) { return resets ? min(3600, max(240, (resets - this.now()) / SEC + 5)) : 900 }
  listen(wait = 240) {
    this.later(wait, async () => { let next = this.now() - this.first < 900 * SEC ? 240 : 600, was = false; try { if (!globalThis.document?.hidden) { const { deeds, over = [], seen = [], left, resets } = await this.asks_(this.world.name); for (const d of deeds) this.comes(d); this.closes(over); was = this.were(seen); if (left < 12) next = this.until(resets) } } catch (e) { if (e.why === 'used-up') next = this.until(e.resets) } if (this.desks() || was) this.tell(['presence']); this.listen(next) })
  }
  asks_ = news
  // these waits are over
  ends(which) { const l = this.waits.filter(w => !which(w)); if (l.length === this.waits.length) return; this.waits = l; this.tell(['waits']) }
  // these pull requests are closed now: nobody waits for them, and they are nobody's open ones
  closes(refs) {
    this.ends(w => refs.includes(w.subject.ref)); let changed = false
    for (const p of this.people) if (p.open?.some(r => refs.includes(r))) { const said = openly(p.open.length); p.open = p.open.filter(r => !refs.includes(r)); if (p.title === said) p.title = openly(p.open.length) || p.bare; changed = true }
    if (changed) this.tell(['people', 'presence'])
  }
  // whoever did anything else here, a comment or a label, was here, too → did something change?
  were(seen) { let changed = false; for (const [login, at] of seen) { const p = this.by.get(this.world.called(login)); if (p && at > (p.seen ?? 0) && at <= this.now()) { p.seen = at; p.last = max(p.last ?? 0, at); changed = true } } return changed }
  comes(d) {
    const { data, called } = this.world, p = this.by.get(called(d.by)), at = min(d.at, this.now()); if (this.known.has(d.id)) return; this.known.add(d.id)
    // (GitHub's list did not come at first: what it has from before that is no news)
    if (!data.told && d.at < data.at) return; const title = d.title || this.titles.get(d.ref) || `Pull request ${d.ref}`
    // a review is an answer, also one that only comments: whoever gave it is not asked any more
    if (d.kind === 'merged') this.closes([d.ref]); else if (p && this.waits.some(w => w.subject.ref === d.ref && w.to.includes(p.id))) { this.waits = this.waits.map(w => w.subject.ref === d.ref ? { ...w, to: w.to.filter(q => q !== p.id) } : w).filter(w => w.to.length); this.tell(['waits']) }
    if (!p) return; p.last = max(p.last ?? 0, at); if (d.kind !== 'merged') p.seen = max(p.seen ?? 0, at)
    if (d.kind === 'commented') return this.tell(['presence']); const says = p.agent ? p.title : after(p.title, d.kind === 'merged' ? 'merge' : 'review'); if (says !== p.title) { p.title = says; this.tell(['people']) }
    return this.done(d.kind, p.id, { at, work: { says: this.says({ ...d, title }) }, free: p.agent })
  }
  // The same parts as in every office, but what the demo makes up. Nobody gets a rank: only the visitor has a level
  parts = (all => ({
    ...all,
    viewer: () => { const v = all.viewer(); return { ...v, can: v.can.filter(a => a !== 'give') } },
    office: () => { const o = all.office(); return { ...o, rules: { ...o.rules, waits: { ...o.rules.waits, cap: 0 } } } },
    presence: () => Object.fromEntries(this.people.map(({ id, state, seen, open }) => { const title = this.world.data.titles[open?.[0]]; return [id, { state, ...(id === ME ? { last_active_at: iso(this.now()) } : { ...(seen && { last_active_at: iso(seen) }), ...(title && { task: { title }, activity: title }) }) }] })),
    scores: () => Object.fromEntries(Object.entries(all.scores()).filter(([id]) => !this.by.get(id).agent).map(([id, { level, ...s }]) => [id, id === ME ? { ...s, level } : s])),
    team: () => { const { totals: { asks, median_first_answer_seconds: _, ...totals }, ...t } = all.team(); return { ...t, totals, velocity: { ...t.velocity, before: 0, teams: [] } } }
  }))(this.parts)
  // (the agents here are real ones of real people: nobody builds their desks)
  deskOf(id, it) { return id === undefined || id === ME ? super.deskOf(id, it) : no('not_found', 'There is no such agent here.') }
  does = { ...this.does, ping: r => no('invalid', `${this.by.get(r.person)?.name ?? 'They'} cannot hear it: this is only a look at the repository. In your own office it rings at their desk.`) }
}
