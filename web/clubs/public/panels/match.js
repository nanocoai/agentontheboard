// SPDX-License-Identifier: Apache-2.0
// The club's match. Before: the title card, when it is, the two teams head to head, and everybody who plays. While it runs, tv.js
// has the picture. After it: first the question whether one wants to see it, because the score is the best of it; then who won, who
// was the best, what it was worth, and each great moment to look at again. The season: what comes, and what was.
import { bdi, h, icon } from '../screens/dom.js'
import { price } from '../screens/money.js'
import { dayOf } from '../screens/words.js'
import { Card, body, head } from './card.js'
import { poster } from './poster.js'
import { pin } from './signs.js'
import { see } from './way.js'
import { DAY, MIN, clock, count, dayName, few, list, mmss, num, over, soon, weekday } from './words.js'
const FOUR = [['stamina', 'Stamina'], ['speed', 'Speed'], ['power', 'Power'], ['form', 'Form']], DAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }
// the score one reads: goals; or the games, when there was one set; or the sets
export const final = m => m.sets?.length === 1 ? m.sets[0] : m.score ?? null
// who has seen how it ended? Kept on this device; nobody else tells it before
export const known = (s, m) => s.settings.did(`match ${m.id}`)
export const tell = (s, m) => s.settings.do(`match ${m.id}`)
export class Match extends Card {
  static at = 'stands'
  constructor(s, data) { super(s, data); this.tab = data.tab ?? 'one' }
  again(data) { this.id = data.id ?? null; this.tab = data.tab ?? 'one' }
  // the one it is about: asked for by name, or the one that runs, or the last one that I have not seen, or the next
  get m() { const { club, s } = this, { live, next, last } = club.fixture; return this.id && club.match(this.id) || live || (last && last.kind !== 'practice' && !known(s, last) && club.now - Date.parse(last.at) < 36 * 60 * MIN ? last : next ?? last) }
  get state() { const { m, club } = this; return !m ? 'none' : m === club.fixture.live || m.state === 'live' ? 'live' : m.score ? 'done' : 'next' }
  get told() { return this.state === 'done' && known(this.s, this.m) }
  get left() { return this.state === 'next' ? (Date.parse(this.m.at) - this.club.now) / 1000 : Infinity }
  get title() { return this.tab === 'all' ? 'The season' : { none: 'The match', next: 'Match day', live: 'Right now', done: this.told ? over(this.club.sport) : 'It is played' }[this.state] } get sign() { return this.tab === 'all' ? 'calendar' : 'match' }
  tabs() { return [{ id: 'one', name: 'The match' }, { id: 'all', name: 'The season' }] }
  // the last hour is counted; and when it begins, whoever sits here is there
  tick() { if (this.tab === 'one' && this.left < 3600) this.s.redraw(); const { live } = this.club.fixture; if (this.waits && live) { this.waits = false; this.watch(live, true) } }
  close() { this.waits = false }
  draw() {
    const { m, state } = this; if (this.tab === 'all') return this.season(); if (!m) return [h('div.empty', { key: 'none' }, pin('match'), h('b', 'No match is planned.'), h('span', `An admin of the club sets the days.${this.club.guest ? '' : ' A practice match can begin at any time: look at the season.'}`))]
    return [this.card(m), ...state !== 'done' ? this.before(m) : this.told ? this.after(m) : [h('p.lead', { key: 'ask' }, h('b', m.kind === 'practice' ? 'A practice match.' : this.club.guest ? 'The club has played.' : 'You were away.'), h('br'), 'Three minutes, and you have seen it all.')]]
  }

  // ---- the title card. Whoever reads this stands in front, if they play
  card(m) {
    const { club, state, told } = this, win = told && !m.draw ? m.winner : null, folk = t => { const l = t.players.map(p => club.person(p.id)), i = l.findIndex(p => p.me); if (i > 0) l.unshift(...l.splice(i, 1)); return l.slice(0, l.length > 2 ? 3 : 2) }
    const one = (t, flip) => ({ art: folk(t).map(p => body(p, { mood: win && win !== t.team ? 'neutral' : win ? 'joy' : 'happy', flip })), name: bdi(t.name), sub: t.players.some(p => p.id === club.me) ? 'You play' : club.sideOf(m, club.me) ? '\u00a0' : null }), r = told ? final(m) : null, at = Date.parse(m.at)
    return poster({ left: one(m.home), right: one(m.away, true), cls: `teams ${r ? 'told' : ''}`, mid: r ? h('b.big', h('span', num(r[0])), h('i', ':'), h('span', num(r[1]))) : state === 'live' ? h('b.on-air', 'LIVE') : state === 'done' ? pin('match') : this.left < 3600 ? [h('small', 'in'), h('b.big', mmss(this.left))] : [h('b.big', clock(at, club.office)), h('small', this.day(m))] })
  }
  day(m) { const { club } = this, d = dayOf(Date.parse(m.at), club.office) - dayOf(club.now, club.office); return d === 0 ? 'today' : d === 1 ? 'tomorrow' : weekday(dayOf(Date.parse(m.at), club.office), 'long') }

  // ---- before it, and while it runs
  before(m) {
    const { club, state } = this, bench = [...m.home.bench ?? [], ...m.away.bench ?? []].map(p => club.person(p.id ?? p)).filter(p => p.human), there = bench.slice(0, 7).map(p => p.me ? 'You' : p.first), only = bench.length === 1 && bench[0].me
    return [this.tape(m), h('div.squads', { key: 'squads' }, ['home', 'away'].map(k => h('ul.squad', { key: k, class: k === 'home' ? 'h' : 'a', 'aria-label': m[k].name }, m[k].players.map(q => this.player(q))))),
      bench.length ? h('p.bench', { key: 'bench' }, h('span.stack', bench.slice(0, 7).map(p => head(p, { size: 's', mood: 'happy' }))), !only && h('span.vh', bdi(bench.length > 7 ? there.join(', ') : list(there)), ' '), h('span', only ? 'You are on the bench' : bench.length === 1 ? 'is on the bench' : bench.length > 7 ? `and ${few(bench.length - 7)} more are on the bench` : 'are on the bench')) : null, state === 'next' && this.left > 900 ? h('p.lead', { key: 'grow' }, club.fixture.playing ? 'You play! Each minute makes you stronger.' : 'Whoever moves this week plays next time.') : null]
  }
  // head to head: from the middle to both sides, as they stand on the pitch
  tape(m) {
    const mean = (t, k) => Math.round(t.players.reduce((n, p) => n + (p.stats?.[k] ?? 0), 0) / Math.max(1, t.players.length)), row = ([k, name]) => { const a = mean(m.home, k), b = mean(m.away, k), way = (v, c) => h('span.tape-way', { class: c }, h('i', { style: { transform: `scaleX(${Math.max(0.04, v / 99)})` } })); return h('div.tape-row', { key: k }, h('b', { class: a >= b ? 'most' : '' }, num(a)), way(a, 'h'), h('span.tape-name', name), way(b, 'a'), h('b', { class: b >= a ? 'most' : '' }, num(b))) }
    return h('div.tape', { key: 'tape', role: 'group', 'aria-label': 'The two teams head to head' }, FOUR.map(row))
  }
  player(q) { const p = this.club.person(q.id), name = p.me ? 'You' : p.first; return h('li', { key: q.id }, h('button.player', { class: p.me ? 'mine' : '', disabled: !p.human, 'aria-label': `${name}: ${num(q.stats?.overall ?? 0)}`, onclick: e => this.s.show('person', { id: p.id }, { from: e.currentTarget }) }, head(p, { mood: 'happy' }), h('b', p.me ? 'You' : bdi(p.first)), h('i', num(q.stats?.overall ?? 0)))) }

  // ---- after it, for whoever knows how it ended
  after(m) {
    const { club } = this, best = m.best && club.person(m.best), mine = m.rewards?.[club.me], team = m.winner === m.home.team ? m.home : m.away, great = this.moments(m)
    return [h('p.lead', { key: 'won' }, m.draw ? h('b', 'A draw.') : [h('b', bdi(team.name)), ' won.'], m.sets?.length > 1 ? h('span.dim', ` ${m.sets.map(x => x.map(n => num(n)).join(':')).join(', ')}`) : null, mine?.coins ? [' You played: ', price(`+${num(mine.coins)}`)] : null), best && h('p.end-best', { key: 'best' }, head(best, { mood: 'joy' }), h('span', h('small', 'Best one of the match'), h('b', best.me ? 'You!' : bdi(best.first)))),
      great.length ? h('ul.greats', { key: 'greats', 'aria-label': 'The great moments' }, great.map(({ o, text, p, at }, i) => h('li', { key: `${o.t} ${i}` }, h('button.great', { class: o.side === 'away' ? 'a' : 'h', onclick: () => this.watch(m, false, Math.max(0.1, o.t - 5)) }, h('b.great-at', at), head(p, { size: 's', mood: 'joy' }), h('span', text), h('i.tri'))))) : null]
  }
  // Soccer: the goals. Padel has many points: the longest rallies that somebody won, not lost
  moments(m) {
    const { club } = this, l = m.timeline ?? [], who = id => { const p = club.person(id); return h('b', p.me ? 'You' : bdi(p.first)) }; if (m.sport === 'soccer') return l.filter(o => o.kind === 'goal').map(o => ({ o, p: club.person(o.by), at: `${num(o.minute)}′`, text: [who(o.by), o.assist ? h('span.dim', ' from ', bdi(club.person(o.assist).me ? 'you' : club.person(o.assist).first)) : null, h('span.great-now', ` ${o.score.join(':')}`)] }))
    return l.filter(o => o.kind === 'point' && o.how !== 'error').sort((a, b) => b.shots + 4 * !!b.golden - a.shots - 4 * !!a.golden).slice(0, 4).sort((a, b) => a.t - b.t).map(o => ({ o, p: club.person(o.by), at: mmss(o.t), text: [who(o.by), { smash: ' with a smash', volley: ' at the net' }[o.how] ?? (club.person(o.by).me ? ' find the gap' : ' finds the gap'), h('span.dim', o.golden ? ', golden point' : `, ${count(o.shots, 'shot')}`)] }))
  }
  // how it ended, and nothing else: the panel stays with this match, else the next one would stand there now that this one is known
  end(m) { this.id = m.id; tell(this.s, m); this.s.soon() }
  // the world shows it, or says that it cannot yet
  watch(m, live, t = 0) { const { s, place } = this; if (!see(s, m.id, live)) { s.toast({ sign: 'stands', text: live ? 'The match runs. The stands open in a moment: try again.' : 'The film of this one is gone. Here is how it went.' }); if (!live) this.end(m); return false } if (t) place.seek?.(t); return true }

  // ---- the season
  season() {
    const { club, s } = this, zone = club.office, { next } = club.fixture, l = club.played, open = m => { this.id = m.id; this.tab = 'one'; s.sound('tap'); s.redraw(); s.body.scrollTop = 0 }, days = (club.world?.calendar ?? []).map(d => { const [h, m] = d.time.split(':'); return `${DAYS[d.day] ?? d.day} at ${clock((h * 60 + +m) * MIN)}` }), n = next && dayOf(Date.parse(next.at), zone), names = m => [bdi(m.home.name), ' and ', bdi(m.away.name)], level = this.level ?? 'normal'
    return [next && h('button.fixture', { key: 'next', onclick: () => open(next) }, h('span.leaf', { 'aria-hidden': 'true' }, h('i', weekday(n)), h('b', num(new Date(n * DAY).getUTCDate()))), h('span.fix-say', h('b', names(next)), h('small', soon(next.at, club.now, zone, dayOf).replace(/^./, c => c.toUpperCase()))), h('i.tri')), days.length ? h('p.lead.dim', { key: 'days' }, `The club plays every ${list(days)}.`) : null,
      l.length ? h('ul.scores', { key: 'scores', 'aria-label': 'What was' }, l.map(m => { const k = known(s, m), r = final(m); return h('li', { key: m.id }, h('button.was', { class: !k ? 'new' : m.draw ? '' : m.winner === m.home.team ? 'h' : 'a', onclick: () => open(m) }, h('small', m.kind === 'practice' ? 'Practice' : dayName(club.day(Date.parse(m.at)), club.day())), h('b.was-h', bdi(m.home.name)), k && r ? h('b.was-n', h('span', num(r[0])), h('i', ':'), h('span', num(r[1]))) : h('em', 'not seen'), h('b.was-a', bdi(m.away.name)))) })) : null,
      club.guest ? null : h('section.train', { key: 'train' }, h('h3', 'A practice match'), h('p.dim', 'The two teams play three minutes. No coins, but everybody can watch.'), h('div.picks', h('div.of', { role: 'radiogroup', 'aria-label': 'How good are the robots?' }, [['easy', 'Easy'], ['normal', 'Fair'], ['hard', 'Hard']].map(([id, name]) => h('button.pick', { key: id, role: 'radio', 'aria-checked': String(level === id), class: level === id ? 'on' : '', onclick: () => { this.level = id; s.sound('tick'); s.redraw() } }, name))), h('button.soft', { key: 'go', onclick: e => this.now('practice', e.currentTarget, () => club.practice(level)) }, 'Start')), club.admin && club.can('play_now') ? h('button.link', { key: 'admin', onclick: e => this.now('play_now', e.currentTarget, () => club.playNow()) }, pin('whistle'), 'Play the club’s match now') : null)]
  }
  async now(id, button, go) { const { s } = this, r = await s.ask(id, button, go); if (!r.ok || !this.atop) return; s.sound('whistle'); this.waits = true; this.id = null; this.tab = 'one'; s.redraw(); this.tick() }

  // ---- what one can do now
  foot() {
    const { m, state, s, place } = this; if (!m || this.tab === 'all') return []; const main = (text, go, key) => h('button.go.wide.tall', { key, 'data-first': true, onclick: go }, text), home = place.mode === 'watch' ? h('button.link', { key: 'home', onclick: () => { s.shut(true); place.leave() } }, icon('exit'), 'Back to the club') : null
    if (state === 'live') return [place.match?.id === m.id ? main('Back to the match', () => s.shut(true), 'on') : main('Watch it live', () => this.watch(m, true), 'live'), home]
    if (state === 'next') return this.waits ? [h('p.foot-say', { key: 'wait' }, 'You have a good seat. It begins by itself.')] : this.left < 900 ? [main('Take a seat', () => { this.waits = true; s.sound('tap'); s.redraw() }, 'seat')] : this.club.guest ? [] : [main('I moved', e => s.show('moved', {}, { root: true, from: e.currentTarget }), 'moved')]
    if (this.told) return [m.timeline && main('See it again', () => this.watch(m, false), 'again'), home]; return [m.timeline && main('Watch it', () => this.watch(m, false), 'watch'), h('button.link', { key: 'tell', onclick: () => { this.end(m); s.sound('paper') } }, 'Only tell me how it ended')]
  }
}
