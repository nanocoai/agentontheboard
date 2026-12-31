// SPDX-License-Identifier: Apache-2.0
// The panels over the house: where one can go in it, with a few floors and with a hundred, and that no word speaks of the Tower, of
// what only the Tower has, or of a flight. (What comes after a build: build.test.mjs. The patch of a flight is the Tower's.)
//   node --test web/test/house-panels.test.mjs
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { planOf } from '../public/house/plan.js'
import { Landing } from '../public/screens/flight.js'
import { Hud } from '../public/screens/hud.js'
import { WORDS } from '../public/screens/looks.js'
import { Folk } from '../public/screens/people.js'
import { Places } from '../public/screens/person.js'
import { Toasts } from '../public/screens/toasts.js'
import { WaitCard } from '../public/screens/waits.js'
import { speak } from '../public/screens/words.js'
import { all, paper, press, says } from './dom.mjs'
const ONLY_TOWER = /\b(tower|lobby|slide|dome|market floor|ball pit|podium)\b/i, NAMES = ['Ana', 'Bo', 'Cai', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'], TEAMS = ['Accounts', 'Billing', 'Brand', 'Data', 'Events', 'Finance', 'Growth', 'Hardware', 'Insight', 'Journeys', 'Kitchen', 'Legal', 'Mobile', 'Nordics', 'Operations', 'People', 'Quality', 'Research', 'Security', 'Travel']
// what the Tower says about its flights, and the words of that story
const FLIGHT = ['flies', 'can', 'wall', 'space', 'join', 'up', 'after', 'ready', 'hold'], OLD = /\b(rockets?|lit(?:er|re)s?|tanks?|fuel|planets?|flights?|fly|flies|patch(?:es)?|launch)\b/i
let free; before(() => { speak('en'); free = paper('house') }); after(() => free())

// an office with so many teams of eight, "Research" and "Research 2" among them, and whoever looks at it sits on the second floor
function office(teams, { shop = true, me = 'p1-0' } = {}) {
  const wings = Array.from({ length: teams }, (_, i) => ({ id: `w${i}`, name: TEAMS[i % TEAMS.length] + (i >= TEAMS.length ? ` ${Math.floor(i / TEAMS.length) + 1}` : '') })), people = wings.flatMap((w, i) => NAMES.map((n, k) => ({ id: `p${i}-${k}`, kind: k === 7 ? 'agent' : 'human', ...(k === 7 && { owner: `p${i}-0` }), name: `${n} ${i + 1}`, wing: w.id, joined_at: new Date(Date.UTC(2026, 0, 1 + k)).toISOString() })))
  const feed = { office: { name: 'Test Office', layout: { wings }, rules: { flight: { gift: 15 } } }, people, presence: Object.fromEntries(people.map((p, i) => [p.id, { state: i % 2 ? 'working' : 'offline' }])), events: [], scores: {}, shop: shop ? { catalog: [{ id: 'cap', slot: 'hat', price: 5 }] } : null, flight: { number: 3, fuel: 5, goal: 60, flown: [] } }
  const link = { feed, me, now: Date.UTC(2026, 5, 17), person: id => people.find(p => p.id === id), has: () => shop, can: () => true, score: () => null }, went = [], s = { link, folk: new Folk(link), office: { stage: { plan: planOf(feed) }, where: { floor: 1 }, go: to => went.push(to) }, went, stack: [], waitCard: {}, sound() {}, soon() {}, redraw() {}, shut() {}, seeAll: () => went.push('all'), canSeeAll: true, toast: t => went.push(t), moment: m => went.push(m), moments: { check() {} }, toasts: { drop() {} } }; return s
}
const places = (s, find = '') => { const p = new Places(s); p.find = find; const l = p.draw(); return { l, rows: all(l, 'button.row').map(e => ({ e, says: says(e), here: e.classList.contains('here') })), box: all(l, 'input')[0], none: all(l, 'p.empty')[0], faces: all(l, 'span.face').length } }
const floors = rows => rows.map(r => /^(\d+) (.+?) \d+ (?:person|people)/.exec(r.says)?.slice(1, 3).join(' ')).filter(Boolean)

// my points and my place, beside my coins
const corner = (week, { me = 'p0-0', ranks, tv } = {}) => { const s = office(1, { me }), opened = []; s.tv = tv; s.link.feed.scores = Object.fromEntries(week.map((n, i) => [`p0-${i}`, { week: n }])); if (ranks !== undefined) s.link.feed.office.features = { ranks }; s.show = (...a) => opened.push(a); const el = Hud.prototype.week.call({ s, left: { querySelector: () => null } }); return { el, opened, says: el && says(el), label: el?.getAttribute('aria-label') } }

test('my points of the last seven days and my place are always in sight, and a press shows everybody', () => {
  const a = corner([69, 86, 99, 86]); assert.match(a.says, /points\s*4th$/); assert.equal(a.label, 'My score of the last seven days: 69 points, place 4 of 4. See everybody.'); assert.ok(!['p1', 'p2', 'p3'].some(c => all(a.el, '.nth')[0].classList.contains(c))); press(a.el); assert.deepEqual(a.opened, [['score', { tab: 'week' }, { root: true }]])
  const first = corner([99, 86]); assert.match(first.label, /99 points, place 1 of 2\./); assert.ok(all(first.el, '.nth')[0].classList.contains('p1')); assert.match(corner([1, 0]).label, /: 1 point, place 1 of 2\./)
})
test('no place where there is none: nobody else, no points of mine, or an office that wants no order', () => {
  for (const [c, label] of [[corner([12]), /: 12 points\. See everybody\./], [corner([0, 5]), /: 0 points\. See everybody\./], [corner([12, 5], { ranks: false }), /: 12 points\. See what paid\./]]) { assert.match(c.label, label); assert.equal(all(c.el, '.nth').length, 0) }
  const own = corner([12, 5], { ranks: false }); press(own.el); assert.deepEqual(own.opened, [['score', { tab: 'paid' }, { root: true }]], 'my own receipt, not a list of people')
  for (const none of [corner([]), corner([0, 0]), corner([5], { me: 'p0-7' }), corner([5, 6], { tv: true })]) assert.equal(none.el, null, 'nothing to say yet, or nobody it belongs to')
})

test('where one can go: my desk, the whole house, the roof, the mirror, and then the floors as they stand, from the roof down', () => {
  const s = office(3), { rows, box, l } = places(s); assert.equal(box, undefined, 'three floors need no search')
  assert.deepEqual(rows.slice(0, 4).map(r => r.says), ['My desk Floor 2, Billing', 'The whole house From outside: tap a floor to go in', 'Roof Garden A garden, and a wide view', 'Dress up The mirror, and the shop beside it']); assert.deepEqual(floors(rows), ['3 Brand', '2 Billing', '1 Accounts'])
  assert.deepEqual(rows.filter(r => r.here).map(r => r.says), ['2 Billing 7 people, 4 here now You']); assert.doesNotMatch(says(l), ONLY_TOWER); for (const r of rows) press(r.e); assert.deepEqual(s.went, ['desk', 'all', 'roof', 'market', { floor: 2 }, { floor: 1 }, { floor: 0 }])
  assert.equal(places(office(3, { shop: false })).rows.length, 6, 'an office without a shop has no mirror to dress up at'); assert.ok(!places(office(3, { me: null })).rows.some(r => r.says.startsWith('My desk')), 'a guest has no desk')
})
test('a hundred floors: one looks for a number, a team or a name, and what one means stands first', () => {
  const s = office(100), whole = places(s); assert.ok(whole.box, 'there is a search'); assert.deepEqual(floors(whole.rows).slice(0, 2), ['100 Travel 5', '99 Security 5']); assert.equal(floors(whole.rows).length, 100); assert.equal(whole.faces, 0, 'a hundred rows come without faces')
  const first = find => { const p = places(s, find); return p.rows.slice(0, 3).map(r => r.says.replace(/ \d+ (person|people).*/, '')) }
  assert.deepEqual(first('38'), ['38 Research 2', 'Ana 38 Floor 38, Research 2', 'Bo 38 Floor 38, Research 2'], 'the floor with that number, then who has it in their name'); assert.deepEqual(first(' Floor 100 '), ['100 Travel 5']); assert.deepEqual(first('resea'), ['18 Research', '38 Research 2', '58 Research 3'], 'from below, as they are counted')
  assert.deepEqual(first('gus 7').slice(0, 2), ['Gus 7 Floor 7, Growth', 'Gus 70 Floor 70, Journeys 4']); press(places(s, 'gus 7').rows[0].e); press(places(s, '38').rows[0].e); assert.deepEqual(s.went, [{ person: 'p6-6' }, { floor: 37 }]); assert.ok(places(s, 'research').faces > 0, 'a few rows have faces again')
  const none = places(s, 'nobody at all'); assert.equal(none.rows.length, 0); assert.equal(says(none.none), 'Nothing here is called “ nobody at all ”.'); assert.equal(says(places(s, '<b>').none), 'Nothing here is called “ <b> ”.', 'what somebody types is only text'); assert.equal(places(office(9)).box, undefined); assert.ok(places(office(10)).box)
})
test('Enter in the search takes the first one, and an empty search takes nobody anywhere', () => {
  const s = office(24), panel = new Places(s), key = (find, k = 'Enter') => { panel.find = find; const l = panel.draw(), [box] = all(l, 'input'); s.body = { querySelector: q => (assert.equal(q, '.rows button'), { click: () => press(all(l, 'button.row')[0]) }) }; box._on.keydown.call(box, { key: k, currentTarget: box }) }
  key('12'); key(''); key('  '); key('12', 'a'); assert.deepEqual(s.went, [{ floor: 11 }])
})
test('after a flight (the Tower) one gets the patch once: who flew, or who saw it start; not who comes later', () => {
  const v = { id: 'f3', number: 3, at: '2026-06-17T00:00:00Z', crew: ['p1-0', 'p0-1'], crew_count: 2 }, fly = (me, seen) => { const s = office(3, { me }), l = new Landing(s); for (const phase of seen) { if (phase === 'home') { s.link.feed.flight = { ...s.link.feed.flight, number: 4, flown: [v] }; l.look({ phase: 'join', number: 4 }); l.look({ phase: 'filling', number: 4 }); continue } l.look({ phase, number: 3 }) } return s.went }
  const mine = fly('p1-0', ['filling', 'countdown', 'film', 'home', 'home']); assert.equal(mine.length, 1); assert.match(mine[0].title, /^You flew to /); assert.equal(says(mine[0].more), '+15 for the crew'); assert.doesNotMatch(says([mine[0].title, mine[0].text, mine[0].act.name]), ONLY_TOWER)
  assert.equal(fly('p2-1', ['countdown', 'film', 'home']).length, 1, 'who saw it start and did not fly'); assert.equal(fly('p2-1', ['filling', 'home']).length, 0, 'who was away'); const s = office(3); s.link.feed.flight.flown = [v]; new Landing(s).look({ phase: 'filling', number: 4 }); assert.equal(s.went.length, 0, 'a flight from before is no news')
})
test('a line of news has the name of who did it once: "You", a first name, or the whole one where two are called the same', () => {
  const line = (teams, who, text) => says(new Toasts(office(teams)).line({ id: 1, tone: '', who, text })); assert.equal(line(2, 'p1-0', 'You pressed the red button. Hold on!'), 'You pressed the red button. Hold on!'); assert.equal(line(1, 'p0-1', 'Bo 1 waves at you'), 'Bo waves at you'); assert.equal(line(2, 'p0-1', 'Bo 1 waves at you'), 'Bo 1 waves at you')
})
test('a review that a tool asks for: its title once, its number, and one button that leads there', () => {
  const s = office(2), of = more => { s.office.waits = { mine: [{ id: 'r', from: 'p0-1', to: ['p1-0'], title: 'Fix the login page', text: 'Review web#7: Fix the login page', ref: 'web#7', since: new Date(s.link.now).toISOString(), kind: 'review', cost: { now: 0, cap: 0, late: false, left: 14_400, share: 0 }, thread: null, url: 'https://github.com/acme/web/pull/7', choices: [], pings: [], ...more }], asked: [] }; const card = new WaitCard(s); card.id = 'r'; card.draw(); return { text: says(card.el), links: all(card.el, 'a').map(a => [says(a), a.href ?? a.getAttribute('href')]) } }
  const { text, links } = of({}); assert.match(text, /^Bo 1 waits for you A review · just now .*Fix the login page web#7 /); assert.equal(text.split('Fix the login page').length, 2, text); assert.deepEqual(links, [['Review it on GitHub', 'https://github.com/acme/web/pull/7']])
  assert.deepEqual(of({ url: 'https://git.example.com/7' }).links.map(l => l[0]), ['Review it']); assert.deepEqual(of({ kind: 'question', text: 'Which one?' }).links.map(l => l[0]), ['Answer it on GitHub']); assert.deepEqual(of({ url: null }).links, []); assert.deepEqual(of({ choices: ['yes', 'no'] }).links.map(l => l[0]), ['Open it'], 'what one can answer here has a small link')
})
test('whoever has just answered has nothing more to write: "Write" does nothing while the answer goes, and while the card says "Yes!"', () => {
  const s = Object.assign(office(2), { once: new Set() }), w = { id: 'q', from: 'p0-1', to: ['p1-0'], title: 'Can I merge?', text: '', since: new Date(s.link.now).toISOString(), kind: 'question', cost: { now: 0, cap: 0, late: false, left: 14_400, share: 0 }, thread: null, url: null, choices: ['yes', 'no', 'message'], pings: [] }; s.office.waits = { mine: [w], asked: [] }
  const card = new WaitCard(s); let there = 0; card.draw = () => { card.el.replaceChildren(); WaitCard.prototype.draw.call(card) }; /* (this page cannot change what is there) */ card.el.querySelector = () => { const [e] = all(card.el, 'textarea'); return e ? { focus: () => there++ } : null }; card.id = 'q'; card.draw(); const button = all(card.el, 'button').find(b => /^Write/.test(says(b))); assert.ok(button)
  card.stamped = 'q'; press(button); assert.deepEqual([card.writing ?? false, there], [false, 0]); card.stamped = null; s.once.add('wait q'); press(button); assert.deepEqual([card.writing ?? false, there], [false, 0]); s.once.clear(); press(button); assert.deepEqual([card.writing, there], [true, 1])
})
test('what somebody without a robot here did has a sentence of its own, and not only a number', () => {
  const s = Object.assign(office(2), { settings: { toasts: 'all' }, hud: { paid() {} } }), t = new Toasts(s), merged = (id, n) => t.happened({ id, kind: 'merged', at: new Date(s.link.now).toISOString(), text: `Merged web#${n}`, subject: { kind: 'pull_request', ref: `web#${n}` } }), read = () => { clearInterval(t.timer); return t.list.map(q => says(t.line(q))) }
  merged(1, 7); assert.deepEqual(read(), ['Somebody who is not here yet merged web#7']); merged(2, 8); assert.deepEqual(read(), ['2 merges by people who are not here yet']); t.list = []; s.link.feed.office = { ...s.link.feed.office, features: { joined: false } }; merged(3, 9); assert.deepEqual(read(), ['Somebody merged web#9'], 'where nobody has joined it says nothing about who is here')
})
test('while one furnishes, or picks the next floor, the news of others wait for the end; an answer to me does not wait', () => {
  const s = Object.assign(office(2), { settings: { toasts: 'all' }, hud: { paid() {} } }), t = new Toasts(s), tell = (kind, targets = []) => t.happened({ id: 1, kind, actor: 'p0-1', at: new Date(s.link.now).toISOString(), text: 'said something', targets, subject: {} }), said = () => { const l = t.list.map(says1), n = t.late.length; t.list = []; t.late = []; clearInterval(t.timer); clearTimeout(t.catching); return [l, n] }, says1 = q => q.text
  for (const [ui, panel, waits] of [[{ furnishing: true }, null, 1], [{}, { look: 'pick-floor' }, 1], [{ furnishing: false }, { look: 'wide' }, 0]]) { Object.assign(s, { ui, panel }); tell('merged'); assert.deepEqual(said(), waits ? [[], 1] : [['said something'], 0]); tell('answer', ['p1-0']); assert.deepEqual(said(), [['answered you'], 0]); tell('answer', ['p1-3']); assert.equal(said()[1], waits, 'an answer to somebody else is news like all other') }
})
test('no word in the house speaks of the Tower, of what only the Tower has, or of a flight; all else that one look says, the other says too', () => {
  assert.deepEqual(Object.keys(WORDS.house), Object.keys(WORDS.tower).filter(k => !FLIGHT.includes(k)), 'only a flight has words of its own'); const flat = o => Object.values(o).flat(3); for (const [k, v] of Object.entries(WORDS.house)) { assert.equal([v].flat().length, [WORDS.tower[k]].flat().length, k); if (k !== 'icon') for (const t of [v].flat()) { assert.doesNotMatch(t, ONLY_TOWER, k); assert.doesNotMatch(t, OLD, k) } } assert.ok(flat(WORDS.tower).some(t => ONLY_TOWER.test(t)))
  // whatever else a panel says stands in its own file, in both looks. A sentence there that names the Tower is for the Tower alone, and there are few
  const at = new URL('../public/screens/', import.meta.url), said = []; for (const f of readdirSync(at)) if (f.endsWith('.js') && f !== 'looks.js') for (const line of readFileSync(new URL(f, at), 'utf8').split('\n')) { if (/^\s*\/\//.test(line)) continue; for (const [, , t] of line.replace(/\/\*.*?\*\//g, '').replace(/\/\/ .*$/, '').matchAll(/(['`"])((?:\\.|(?!\1).)*)\1/g)) if (/[A-Z ]/.test(t) && ONLY_TOWER.test(t)) said.push(`${f}: ${t}`) }
  assert.deepEqual(said.filter(t => !KNOWN.includes(t)), [])
})
// the two looks by their names, what an office of 13 floors and more is called, what the Tower's own list of floors says, and what one can do or buy
const KNOWN = ['prefs.js: The Tower', "prefs.js: ${count(office.floors.length, 'floor')}: that is a tower. Only you see this choice, for yourself.", 'size.js: The Tower', 'screens.js: Your office has a new look. The Tower is still there, in the settings.', 'prefs.js: Tower', 'prefs.js: Slide to another floor', 'person.js: the podium', 'hud.js: Slide down', 'goods.js: Score, run to the corner, slide on your knees.', 'goods.js: On the podium. That counts.']
test('news about others never push away a message that is for me: on a phone one stands at a time, on a computer three', () => {
  for (const [phone, most] of [[true, 1], [false, 3]]) {
    const s = Object.assign(office(2), { phone, settings: { toasts: 'all' }, hud: { paid() {} }, soon() {} }), t = new Toasts(s), other = (id, n = id) => t.happened({ id, kind: 'merged', at: new Date(s.link.now).toISOString(), text: `Merged ${n}`, actor: `p${id % 2}-1` }), mine = text => t.add({ now: true, mine: true, icon: 'close', text }), stands = () => t.list.map(q => q.last ?? q.text)
    for (let i = 0; i < most; i++) mine(`for me ${i}`); const all = stands(); assert.equal(all.length, most); other(1); assert.deepEqual(stands(), all, `${phone}: the news wait in the list of news`); mine('for me, newer'); assert.equal(stands().at(-1), 'for me, newer'); assert.equal(stands().length, most)
    t.list = []; for (let i = 1; i <= most; i++) t.add({ kind: 'merged', who: `x${i}`, icon: 'check', text: `news ${i}` }); mine('for me'); assert.equal(stands().at(-1), 'for me', `${phone}: and it always finds a place`); assert.equal(stands().length, most)
    const now = new Date(s.link.now).toISOString(); for (const e of [{ kind: 'penalty', targets: ['p1-0'], text: 'Lost 1 point: it waits for you', score: { person: 'p1-0', xp: -1 } }, { kind: 'answer', actor: 'p0-1', targets: ['p1-0'], text: 'answered', subject: { title: 'the plan' } }]) { t.list = []; for (let i = 0; i < most; i++) mine(`for me ${i}`); t.happened({ id: e.kind, at: now, ...e }); assert.equal(t.list.length, most); assert.equal(t.list.at(-1).text, e.kind === 'penalty' ? e.text : 'answered you: “the plan”', `${phone}: ${e.kind} is for me, too`) } clearInterval(t.timer)
  }
})
