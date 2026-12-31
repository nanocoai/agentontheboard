// SPDX-License-Identifier: Apache-2.0
// node --test web/test/screens.test.mjs : what the screens work out for themselves, without a page.
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { children } from '../public/screens/dom.js'
import { castOf } from '../public/screens/face.js'
import { greet, three, todo } from '../public/screens/first.js'
import { inline, markdown, plain, safeUrl } from '../public/screens/markdown.js'
import { fresh, sorted } from '../public/screens/news.js'
import { Settings } from '../public/screens/settings.js'
import { shelves } from '../public/screens/shelves.js'
import { Once, before, bookOf, contrast, crew, daily, feeds, grouped, inkOn, missed, pace, ranking, room, rowsOf, saying, stalls, stand, standing, streak, threadOf, toll, told, until, ways, weekOf } from '../public/screens/sums.js'
import { KINDS, several } from '../public/screens/toasts.js'
import { ago, clock, count, day, dayOf, few, first, full, list, long, nth, num, offsetOf, placed, said, signed, speak, verbs, wearable, when } from '../public/screens/words.js'
const H = 3_600_000, D = 24 * H, iso = t => new Date(t).toISOString(), NOW = Date.parse('2026-06-17T10:00:00Z') // a Wednesday
const row = (back, xp, more = {}) => ({ at: iso(NOW - back), rule: 'merge', xp, text: 'merged', event: `e${back}`, ...more })
speak('en')

describe('words for numbers and times', () => {
  it('counts one and many', () => { assert.equal(count(1, 'coin'), '1 coin'); assert.equal(count(0, 'coin'), '0 coins'); assert.equal(count(1240, 'person', 'people'), '1,240 people'); assert.equal(few(3), 'three'); assert.equal(few(13), '13') })
  it('says plus and minus, and nothing as 0', () => { assert.equal(signed(5), '+5'); assert.equal(signed(-2), '−2'); assert.equal(signed(0), '0') })
  it('puts "and" only before the last one', () => { assert.equal(list([]), ''); assert.equal(list(['a']), 'a'); assert.equal(list(['a', 'b']), 'a and b'); assert.equal(list(['a', 'b', 'c'], 'or'), 'a, b or c') })
  it('says how long ago', () => { for (const [ms, text] of [[0, 'just now'], [44_000, 'just now'], [60_000, '1 min ago'], [59 * 60_000, '59 min ago'], [H, '1 h ago'], [23 * H, '23 h ago'], [25 * H, '1 day ago'], [5 * D, '5 days ago'], [21 * D, '3 weeks ago']]) assert.equal(ago(iso(NOW - ms), NOW), text); assert.equal(ago(iso(NOW + 9000), NOW), 'just now', 'a clock that is a little ahead is no future'); assert.equal(ago(undefined, NOW), '') })
  it('says a length', () => { assert.equal(long(30_000), '1 min'); assert.equal(long(20_000), 'less than a minute'); assert.equal(long(130 * 60_000), '2 h 10 min'); assert.equal(long(2 * H), '2 h'); assert.equal(long(26 * H), '26 h'); assert.equal(long(4 * D), '4 days') })
  it('keeps to the time of the office, not of this computer', () => {
    const tokyo = { utc_offset_minutes: 540 }, night = Date.parse('2026-06-16T16:30:00Z') // 01:30 on the 17th there
    assert.equal(dayOf(night, tokyo), dayOf(NOW, tokyo)); assert.notEqual(dayOf(night), dayOf(NOW)); assert.match(clock(night, tokyo), /^1:30/); assert.equal(day(night, tokyo, NOW), 'Today'); assert.equal(day(night, null, NOW), 'Yesterday'); assert.match(when(night, tokyo, NOW), /^Today, 1:30/); assert.equal(day(NOW - 5 * D, null, NOW), 'Fri, Jun 12')
  })
  it('follows the language that somebody chose, with figures everybody can read', () => { speak('de'); assert.equal(num(1240), '1.240'); speak('ar'); assert.match(num(12), /^12$/); speak('no-such-language-at-all'); assert.equal(num(5), '5'); speak('en') })
  it('takes the first name, but never a title or one letter', () => { assert.equal(first('Ada Example'), 'Ada'); assert.equal(first('Dr. Ada Example'), 'Dr. Ada Example'); assert.equal(first(' '), ' '); assert.equal(first('עדה לדוגמה'), 'עדה') })
  it('knows what is worn, what stands and what is only owned', () => { assert.ok(wearable({ slot: 'hat' }) && !placed({ slot: 'hat' })); assert.ok(placed({ slot: 'desk' }) && !wearable({ slot: 'desk' })); assert.ok(!wearable({ slot: 'gear' }) && !placed({ slot: 'gear' }) && !wearable({})); assert.equal(verbs({ slot: 'desk' }).on, 'Put on my desk'); assert.equal(verbs({ slot: 'pet' }).on, 'Come with me') })
})

describe('what one earned', () => {
  const zone = { utc_offset_minutes: 0 }, work = ['mon', 'tue', 'wed', 'thu', 'fri']
  it('knows of the days that the receipt does not reach any more, as one number', () => {
    const l = daily([row(H, 5), row(D + H, 4), row(2 * D, 6)], NOW, zone), days = l.findIndex(d => d.xp); assert.deepEqual(before(l, 40), { days, xp: 25 }); assert.equal(before(l, 15), null, 'the lines tell it all'); assert.equal(before(l, undefined), null, 'an older server'); assert.equal(before(daily([row(H, 5), row(6 * D, 1)], NOW, zone), 40), null, 'no empty day before the first line')
  })
  it('gives one number for each of seven days, the oldest first', () => { const l = daily([row(H, 5), row(2 * H, -2), row(D + H, 4), row(9 * D, 50)], NOW, zone); assert.equal(l.length, 7); assert.deepEqual(l.map(d => d.xp), [0, 0, 0, 0, 0, 4, 5]); assert.equal(l[6].lost, 2) })
  it('counts days in a row, and a free weekend does not break them', () => {
    assert.deepEqual(streak([row(H, 5), row(D, 5), row(2 * D, 5)], NOW, zone, work), { days: 3, today: true })
    assert.deepEqual(streak([row(2 * D, 5), row(5 * D, 5)], NOW, zone, work).days, 0, 'yesterday was a work day without points')
    assert.deepEqual(streak([row(D, 5), row(2 * D, 5), row(5 * D, 5)], NOW, zone, work), { days: 3, today: false }, 'Tuesday, Monday and Friday: today can still come')
    assert.equal(streak([row(3 * D, 5), row(2 * D, 1), row(D, 1)], NOW, zone, work).days, 3, 'Sunday counts for whoever worked'); assert.equal(streak([], NOW, zone, work).days, 0); assert.equal(streak([row(H, -3)], NOW, zone, work).days, 0, 'a loss is no point')
  })
  const feed = { people: [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cleo' }, { id: 'bot', name: 'Scout', kind: 'agent' }], scores: { a: { xp: 90, history: [row(H, 5), row(8 * D, 80)] }, b: { xp: 12, history: [row(H, 12)] }, c: { xp: 70, history: [row(H, 5)] } }, events: [] }
  it('ranks the last seven days: the same points share a place, and agents do not stand on it', () => { const l = ranking(feed, NOW); assert.deepEqual(l.map(r => [r.id, r.xp, r.place]), [['b', 12, 1], ['a', 5, 2], ['c', 5, 2]]) })
  it('tells one person their points and their place, as the ranking has them', () => {
    const own = Array.from({ length: 50 }, (_, i) => row(i * 60_000, 1, { event: `y${i}` })), more = { ...feed, scores: { ...feed.scores, a: { xp: 300, week: 140, history: [row(H, 5)] }, b: { xp: 60, history: own } }, events: [{ id: 'older', at: iso(NOW - D), text: 'merged', score: { person: 'b', xp: 7, rule: 'merge' } }] }
    for (const f of [feed, more]) for (const r of ranking(f, NOW)) assert.deepEqual(standing(f, r.id, NOW), { xp: r.xp, place: r.place, of: 3 }, r.id)
    assert.deepEqual(['a', 'b', 'c'].map(id => standing(more, id, NOW).xp), [140, 57, 5]); assert.equal(standing(feed, 'bot', NOW), null, 'who has no score has no place'); assert.equal(standing(feed, undefined, NOW), null); assert.equal(standing(undefined, 'a', NOW), null)
    const quiet = { people: feed.people, scores: { a: { xp: 80, history: [row(8 * D, 80)] }, b: { xp: 9, history: [row(H, 9, { rule: 'opening' })] } } }; assert.equal(standing(quiet, 'a', NOW), null, 'nobody earned anything yet'); assert.deepEqual(standing({ ...quiet, scores: { ...quiet.scores, c: { week: 3 } } }, 'a', NOW), { xp: 0, place: 2, of: 3 }); assert.equal(standing({ people: feed.people, scores: { a: { week: 0, history: [row(H, 5)] }, b: { week: 3 } } }, 'a', NOW).xp, 0, 'the number of the server counts, also when it is 0')
  })
  it('counts places in words', () => assert.deepEqual([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 103, 111, 1500].map(nth), ['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '103rd', '111th', '1,500th']))
  it('takes the events when the receipt is too short for the week', () => { const own = Array.from({ length: 50 }, (_, i) => row(i * 60_000, 1, { event: `x${i}` })), f = { ...feed, scores: { a: { xp: 60, history: own } }, events: [{ id: 'old', at: iso(NOW - D), text: 'merged', score: { person: 'a', xp: 7, rule: 'merge' } }, { id: 'x3', at: iso(NOW - 180_000), score: { person: 'a', xp: 1 } }] }; assert.equal(rowsOf(f, 'a').length, 51); assert.equal(ranking(f, NOW)[0].xp, 57) })
  it('works out coins a day from work alone', () => { assert.equal(pace([row(H, 10), row(4 * D, 10), row(5 * D, 0, { coins: 500, xp: undefined })], NOW), 5); assert.equal(pace([], NOW), 0); assert.equal(pace([row(H, 9)], NOW), 9, 'a first day is a day') })
})

describe('what one can afford', () => {
  const earn = [{ id: 'merge', on: 'merged', xp: 5 }, { id: 'approve', on: 'approved', xp: 4 }, { id: 'fix', on: 'fix_shipped', xp: 25 }, { id: 'fast', on: 'fast_answer', xp: 2, max_per_day: 2 }, { id: 'claim', on: 'post', xp: 10, variable: true }]
  it('says the shortest way, and first what one does anyway', () => { assert.deepEqual(ways(40, earn).map(w => w.text), ['two shipped fixes', 'eight merges']); assert.equal(ways(40, earn, [row(H, 4, { rule: 'approve' })])[0].text, 'ten approvals'); assert.equal(ways(5, earn)[0].text, 'one merge'); assert.deepEqual(ways(0, earn), []); assert.deepEqual(ways(40, []), []) })
  it('never offers what a day does not allow or nobody can count on', () => { const l = ways(6, earn, [row(H, 2, { rule: 'fast' }), row(H, 3, { rule: 'claim' })]); assert.ok(!l.some(w => w.on === 'fast_answer' || w.on === 'post')) })
  const me = { coins: 50, level: 2, inventory: { owned: ['cap', 'lamp'], worn: { hat: 'cap' }, shown: [] } }
  it('knows where one stands with each thing', () => {
    assert.deepEqual(stand({ id: 'cap', slot: 'hat', price: 9 }, me), { is: 'mine', on: true, need: 0 }); assert.deepEqual(stand({ id: 'lamp', slot: 'desk', price: 9 }, me), { is: 'mine', on: false, need: 0 }); assert.equal(stand({ id: 'x', price: 50 }, me).is, 'buy'); assert.deepEqual(stand({ id: 'x', price: 90 }, me), { is: 'poor', on: false, need: 40 })
    assert.equal(stand({ id: 'x', price: 1, level_min: 3 }, me).is, 'level'); assert.equal(stand({ id: 'x', price: 1, locked: true }, me).is, 'locked'); assert.equal(stand({ id: 'x', price: 0, free: true }, me).is, 'free'); assert.equal(stand({ id: 'x', price: 5 }, {}).is, 'poor')
  })
  it('counts the room at a desk, and a big desk has more', () => { const shop = { desk: { spots: 3, big_spots: 5, big_desks: ['big'], floor_spots: 2 }, catalog: [{ id: 'a', slot: 'desk' }, { id: 'b', slot: 'floor' }], inventory: { ada: { owned: ['a', 'b'], shown: ['a', 'b'] }, ben: { owned: ['big'], shown: [] } } }; assert.deepEqual(room(shop, 'ada').desk, [1, 3]); assert.deepEqual(room(shop, 'ada').floor, [1, 2]); assert.deepEqual(room(shop, 'ben').desk, [0, 5]) })
})

describe('what a line on the receipt means', () => {
  it('knows the thread of the board behind a reference', () => { assert.equal(threadOf('board:t_sU-95mGYO4wJ'), 't_sU-95mGYO4wJ'); assert.equal(threadOf('tt_sU-95mGYO4wJ'), 't_sU-95mGYO4wJ'); assert.equal(threadOf('web#447'), null); assert.equal(threadOf('board:x'), null); assert.equal(threadOf(null), null) })
  it('says the title of a request instead of its number', () => {
    const book = bookOf({ events: [{ id: 'e1', subject: { ref: 'tt_sU-95mGYO4wJ', title: 'Which colour?' } }, { id: 'e2', subject: { ref: 'web#7', title: 'Improve the search', url: 'https://example.com/7' } }, { id: 'e3', subject: { ref: 'tt_aaaaaaaa' } }] })
    assert.deepEqual(told({ event: 'e1', text: 'Approved tt_sU-95mGYO4wJ' }, book), { text: 'Approved “Which colour?”', title: '', thread: 't_sU-95mGYO4wJ', url: null }); assert.deepEqual(told({ event: 'e2', text: 'Merged web#7' }, book), { text: 'Merged web#7', title: 'Improve the search', thread: null, url: 'https://example.com/7' })
    assert.equal(told({ event: 'e3', text: 'Approved tt_aaaaaaaa' }, book).text, 'Approved a request'); assert.deepEqual(told({ event: 'gone', text: 'Merged web#1' }, book), { text: 'Merged web#1', title: '', thread: null, url: null })
  })
  it('says what somebody did with its title, not with the number that a tool has in its text', () => {
    const pull = { kind: 'pull_request', ref: 'web#7', title: 'Improve the search' }, thread = { kind: 'thread', ref: 'tt_sU-95mGYO4wJ' }, says = (kind, subject, text = 'Changes requested on web#7') => saying({ kind, subject, text })
    assert.deepEqual(['merged', 'approved', 'changes_requested', 'fix_shipped'].map(k => says(k, pull)), ['merged “Improve the search”', 'approved “Improve the search”', 'asked for changes on “Improve the search”', 'shipped a customer fix: “Improve the search”'])
    assert.equal(says('changes_requested', { ...pull, title: undefined }), 'asked for changes on web#7', 'a title that one may not read'); assert.equal(says('approved', { ...thread, title: 'Which colour?' }), 'said yes to “Which colour?”'); assert.equal(says('approved', thread, 'Approved a request'), 'Approved a request', 'nobody can read the name of a thread')
    assert.equal(says('merged', { ...pull, kind: 'other' }, 'Committed Improve the search'), 'Committed Improve the search'); assert.equal(says('purchase', pull, 'Bo bought Beanie'), 'Bo bought Beanie'); assert.equal(saying({ kind: 'merged' }), ''); assert.equal(says('merged', { ...pull, title: 'x'.repeat(300) }).length, 72 + 'merged “”'.length)
    const hidden = kind => saying({ kind, redacted: true, subject: { kind: 'pull_request', redacted: true } }); assert.deepEqual(['merged', 'changes_requested', 'fix_shipped', 'purchase'].map(hidden), ['merged something private', 'asked for changes on something private', 'shipped a customer fix', ''])
  })
})

describe('the shelves of the market', () => {
  const shop = { tabs: [{ id: 'wear', name: 'Wear' }, { id: 'desk', name: 'Desk' }, { id: 'pets', name: 'Pets' }], catalog: [{ id: 'b', tab: 'wear', slot: 'hat', price: 9 }, { id: 'a', tab: 'wear', slot: 'hat', price: 3 }, { id: 'c', tab: 'wear', slot: 'back', price: 5 }, { id: 'd', tab: 'desk', price: 1 }, { id: 'e', tab: 'new', price: 2 }] }
  it('puts hats apart from wings, the cheapest first, and shows no empty shelf', () => assert.deepEqual(shelves(shop).map(q => [q.name, q.l.map(i => i.id).join('')]), [['Hats', 'ab'], ['Wings and glow', 'c'], ['For the desk', 'd'], ['More', 'e']]))
  it('stands an office without a shop', () => assert.deepEqual(shelves(undefined), []))
})

describe('what waiting costs', () => {
  const rules = { per_hour: 1, cap: 6, grace_hours: 4 }
  it('is free first, then costs, then cannot cost more', () => {
    const a = toll({ now: 0, cap: 6, late: false, left: 3 * 3600, share: 0.25 }, rules); assert.equal(a.phase, 'free'); assert.equal(a.line, 'Free for 3 hours more. Then every hour costs 1 point.'); assert.equal(a.share, 0.25)
    assert.match(toll({ now: 0, cap: 6, late: false, left: 1200, share: 0.9 }, rules).line, /^Free for 20 minutes more/); const b = toll({ now: 2, cap: 6, late: true, left: 0, share: 1 }, rules); assert.equal(b.phase, 'costs'); assert.equal(b.line, 'It has cost you 2 points. Every hour costs 1 point more, up to 6.'); const c = toll({ now: 6, cap: 6, late: true, share: 1 }, rules); assert.equal(c.phase, 'full'); assert.equal(c.hot, 1); assert.match(c.line, /cannot cost more/)
  })
  it('says nothing in an office where waiting is free', () => { assert.deepEqual(toll({ now: 0, cap: 0, late: false, share: 0.5 }, {}), { share: 0.5, hot: 0, phase: 'free', line: '' }); assert.equal(toll(undefined, undefined).phase, 'free') })
})

describe('toasts', () => {
  const t = (id, kind, who, at, xp) => ({ id, kind, who, at, xp, text: `${kind} ${id}` })
  it('makes one line of many of one kind by one person', () => { const l = grouped([t(1, 'merged', 'ben', 0, 5), t(2, 'approved', 'ben', 1000, 4), t(3, 'merged', 'ben', 2000, 5), t(4, 'merged', 'cleo', 3000, 5)]); assert.equal(l.length, 3); assert.equal(l[0].times, 2); assert.equal(l[0].xp, 10); assert.deepEqual(l[0].ids, [1, 3]) })
  it('leaves apart what is long ago, and what has no kind', () => { assert.equal(grouped([t(1, 'merged', 'ben', 0, 5), t(2, 'merged', 'ben', 200_000, 5)]).length, 2); assert.equal(grouped([t(1, undefined, 'ben', 0), t(2, undefined, 'ben', 1)]).length, 2) })
  it('can be grouped again and again', () => { let l = []; for (let i = 0; i < 40; i++) l = grouped([...l, t(i, 'merged', 'ben', i * 100, 5)]); assert.equal(l.length, 1); assert.equal(l[0].times, 40); assert.equal(l[0].xp, 200) })
})

describe('the flight', () => {
  it('names who filled most, and the rest of a big team together', () => { const l = crew({ by: { a: 10, b: 30, c: 5, d: 5, e: 0 } }, 2); assert.deepEqual(l.map(q => [q.id, q.fuel, q.many]), [['b', 30, undefined], ['a', 10, undefined], [null, 10, 2]]); assert.equal(l[0].share, 0.6); assert.deepEqual(crew({}), []) })
  it('counts whoever the office only says as a number', () => { const l = crew({ by: { a: 10 }, others: 30 }, 2); assert.deepEqual(l.map(q => [q.id, q.fuel, q.many]), [['a', 10, undefined], [null, 30, 0]]); assert.equal(l[1].share, 0.75) })
  it('guesses when it is full only when it can', () => { assert.equal(until({ fuel: 50, goal: 100, since: iso(NOW - 5 * D) }, NOW), 5); assert.equal(until({ fuel: 0, goal: 100, since: iso(NOW - D) }, NOW), null); assert.equal(until({ fuel: 5, goal: 100, since: iso(NOW - H) }, NOW), null); assert.equal(until({ ready: true, fuel: 9, goal: 9 }, NOW), null) })
})

describe('what others wrote', () => {
  const flat = t => JSON.stringify(t)
  it('knows only harmless addresses', () => { for (const u of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', ' javascript:x', 'java\nscript:x', '//evil.example/x']) assert.equal(safeUrl(u), null, u); assert.equal(safeUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1'); assert.ok(safeUrl('mailto:a@example.com')) })
  it('makes no element of HTML that somebody typed', () => { const t = markdown('<img src=x onerror=alert(1)> **b** <script>x</script>'); assert.ok(!/"img"|"script"/.test(flat(t).replace(/\\"/g, ''))); assert.match(flat(t), /<img src=x/) })
  it('reads the usual marks', () => { const t = flat(markdown('# Head\n\nOne *two* **three** `four`\n\n- a\n- b\n\n> said\n\n```js\nlet x = 1\n```\n\n[link](https://example.com)')); for (const k of ['"h', '"em"', '"strong"', '"code"', '"ul"', '"li"', '"blockquote"', '"pre"', '"a"']) assert.ok(t.includes(k), k) })
  it('keeps marks inside code as they are', () => assert.ok(flat(inline('`**a**`')).includes('**a**')))
  it('comes to an end, whatever one writes', () => { const t0 = performance.now(); for (const s of ['*'.repeat(20_000), '['.repeat(20_000), '`'.repeat(20_000), '> '.repeat(5000), '- '.repeat(9000), '_a'.repeat(9000), '**a'.repeat(9000)]) markdown(s); assert.ok(performance.now() - t0 < 4000) })
  it('gives a short plain line for lists', () => { const p = plain('# Hi\n\n**Two** [words](https://example.com) and `code`', 40); assert.ok(!/[#*[\]`]/.test(p)); assert.match(p, /Two words and code/); assert.ok(plain('a '.repeat(500), 50).length <= 51) })
})

describe('small things', () => {
  it('gives only the small field at the foot of a panel the width of what is left there', () => { const css = readFileSync(new URL('../public/screens/panels.css', import.meta.url), 'utf8'), rules = [...css.matchAll(/([^{}]*(?:textarea|input)[^{}]*)\{([^}]*)\}/g)].filter(([, , what]) => /(?:^|;)\s*width:\s*0\b/.test(what)); assert.ok(rules.length); for (const [, who] of rules) assert.match(who.trim(), /^\.foot /) })
  it('knows which parts of the market an office has', () => {
    const all = { shop: { catalog: [{}], upgrades: [{}] }, collectibles: { cards: [{}] }, rooms: [{}] }, off = f => stalls({ ...all, office: { features: f } })
    assert.deepEqual(stalls(all), ['things', 'cards', 'upgrades', 'rooms']); assert.deepEqual(off({ shop: false }), ['cards', 'rooms']); assert.deepEqual(off({ shop: true, collectibles: false, focus_rooms: false }), ['things', 'upgrades']); assert.deepEqual(off({ shop: false, collectibles: false, focus_rooms: false }), [])
    for (const nothing of [null, undefined, {}, { shop: {}, collectibles: { cards: [] }, rooms: [] }]) assert.deepEqual(stalls(nothing), [])
  })
  it('gives everybody the same robot as the tower does', () => { const l = ['ada', 'ben', 'cleo', 'dora', 'eve', 'finn'].map(id => castOf({ id })); assert.ok(l.every(c => /^bot-/.test(c))); assert.deepEqual(l, ['ada', 'ben', 'cleo', 'dora', 'eve', 'finn'].map(id => castOf({ id }))) })
  it('writes dark on light colours and light on dark ones', () => { assert.equal(inkOn('#ffd000'), '#2a1208'); assert.equal(inkOn('#1b1464'), '#ffffff'); assert.ok(contrast('#000000', '#ffffff') > 20.9); assert.equal(inkOn('no colour'), '#2a1208') })
  it('keeps what one chose, apart for each office, also when nothing can be stored', () => {
    const box = new Map(), store = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }, s = { link: { me: 'ada', feed: { office: { id: 'one' } } }, soon() {} }, a = new Settings(s, store); globalThis.document ??= { documentElement: { classList: { toggle() {} } } }; a.sound = false; a.see('news', 'n1'); assert.equal(a.do('hat'), true); assert.equal(a.do('hat'), false)
    const b = new Settings(s, store); assert.equal(b.sound, false); assert.equal(b.seen('news'), 'n1'); assert.ok(b.did('hat')); s.link.feed.office.id = 'two'; assert.ok(!b.did('hat') && !b.seen('news')); const broken = new Settings(s, { getItem() { throw Error('no') }, setItem() { throw Error('no') } }); broken.sound = false; assert.equal(broken.sound, false)
  })
})

it('the first day: every step is done when the office knows it, and three of them stand in the small line', () => {
  const person = (id, more) => ({ id, name: id, kind: 'human', ...more }), base = { people: [person('ada')], shop: { catalog: [{}], inventory: {} }, scores: {}, flight: { goal: 40, fuel: 0 }, events: [], presence: {} }, now = Date.parse('2026-03-02T10:00:00Z')
  // alone, and nothing done: the shops instead of a hello, and what only an admin can do is there
  const l = todo({ feed: base, me: 'ada', now, admin: true, invite: '/join' }); assert.deepEqual(l.map(t => t.id), ['desk', 'shop', 'tank', 'invite', 'agent', 'tools']); assert.ok(l.every(t => !t.done && !t.seen)); assert.deepEqual(three(l).map(t => t.id), ['desk', 'shop', 'tank'])
  // in the house whoever runs the office finds what only they can do at the top
  assert.deepEqual(todo({ feed: base, me: 'ada', now, admin: true, invite: '/join', house: true }).map(t => t.id), ['tools', 'invite', 'agent', 'desk', 'shop', 'tank'])
  // an office without shops never sends anybody shopping
  assert.deepEqual(todo({ feed: { ...base, office: { features: { shop: false } } }, me: 'ada', now }).map(t => t.id), ['desk', 'tank'])
  // a member sees nothing that only an admin can do
  assert.deepEqual(todo({ feed: base, me: 'ada', now }).map(t => t.id), ['desk', 'shop', 'tank'])
  // to look at the shop is enough for the small line, but the list waits for the first thing of one's own
  const s = todo({ feed: base, me: 'ada', now, did: w => w === 'shop' }).find(t => t.id === 'shop'); assert.deepEqual([s.seen, s.done], [true, false])
  const own = todo({ feed: { ...base, shop: { catalog: [{}], inventory: { ada: { owned: ['cap'] } } } }, me: 'ada', now }).find(t => t.id === 'shop'); assert.deepEqual([own.seen, own.done], [true, true])
  // somebody is there: say hello, to who is here now, and to new people first
  const feed = { ...base, people: [person('ada'), person('ben'), person('cleo', { new_until: '2026-03-05T00:00:00Z' }), person('dora'), person('bot', { kind: 'agent', owner: 'ada' })], presence: { ben: { state: 'working' }, cleo: { state: 'offline' }, dora: { state: 'offline', watching: true } }, events: [{ source: 'code' }], scores: { ada: { history: [{ rule: 'hello_given' }] } } }
  assert.equal(greet(feed, 'ada', now).id, 'dora'); assert.equal(greet({ ...feed, presence: {} }, 'ada', now).id, 'cleo'); assert.equal(greet(base, 'ada', now), null)
  const m = todo({ feed, me: 'ada', now, admin: true, invite: '/join' }); assert.deepEqual(three(m).map(t => t.id), ['desk', 'hello', 'tank']); assert.deepEqual(m.filter(t => t.done).map(t => t.id), ['hello', 'invite', 'agent', 'tools'])
  // what the office itself writes down is no connected tool
  assert.equal(todo({ feed: { ...feed, events: [{ source: 'board' }, { source: 'office' }] }, me: 'ada', now, admin: true }).find(t => t.id === 'tools').done, false)
})

it('what is new: only what others changed since the last look, and at the first visit the last two days', () => {
  const at = d => new Date(Date.parse('2026-03-10T12:00:00Z') - d * 86_400_000).toISOString(), now = Date.parse('2026-03-10T12:00:00Z'), l = [{ id: 1, kind: 'new', at: at(1) }, { id: 2, kind: 'fix', at: at(5) }, { id: 3, kind: 'request', at: at(0.5), mine: true }, { id: 4, kind: 'note', at: at(0.1) }, { id: 5, kind: 'request', at: at(0.2) }]
  assert.equal(fresh(l, undefined, now), 2); assert.equal(fresh(l, Date.parse(at(6)), now), 3); assert.equal(fresh(l, now, now), 0); assert.equal(fresh(undefined, undefined, now), 0)
  const road = [{ id: 'l', kind: 'roadmap', horizon: 'later', at: at(1) }, { id: 'n', kind: 'roadmap', horizon: 'next', at: at(9) }, { id: 'x', kind: 'roadmap', at: at(3) }]; assert.deepEqual(sorted(road, 'roadmap').map(i => i.id), ['n', 'x', 'l'])
})

it('what fills an empty tank: the best things of the office, each kind once, nothing that has no number', () => {
  const l = feeds([{ on: 'merged', xp: 5 }, { on: 'merged', xp: 2 }, { on: 'fix_shipped', xp: 25 }, { on: 'approved', xp: 0 }, { on: 'doc_posted', xp: 10, variable: true }, { on: 'nobody_knows', xp: 99 }]); assert.deepEqual(l.map(e => [e.on, e.xp]), [['fix_shipped', 25], ['merged', 5]]); assert.ok(l.every(e => e.name)); assert.deepEqual(feeds(undefined), [])
})

// ---- what a reviewer found
// a page as small as possible: elements that know their children, and that lose the keys when they are moved, like the real ones
class Knot {
  constructor(name, key, ...kids) { Object.assign(this, { nodeType: 1, nodeName: name, localName: name, kids: [], parent: null, attributes: [] }); if (key) this._key = key; this.append(...kids) }
  hasAttribute() { return false } get childNodes() { return this.kids } get firstChild() { return this.kids[0] ?? null } get nextSibling() { const l = this.parent?.kids; return l?.[l.indexOf(this) + 1] ?? null }
  contains(n) { for (; n; n = n.parent) if (n === this) return true; return false }
  remove() { if (this.contains(document.activeElement)) document.activeElement = null; const l = this.parent?.kids; if (l) l.splice(l.indexOf(this), 1); this.parent = null }
  insertBefore(n, at) { n.remove(); this.kids.splice(at ? this.kids.indexOf(at) : this.kids.length, 0, n); n.parent = this } append(...l) { for (const n of l) this.insertBefore(n, null) }
}
describe('the page changes under somebody who types', () => {
  const at = (what, fn) => it(what, () => { const was = globalThis.document; globalThis.document = { activeElement: null }; try { fn((name, key, ...kids) => new Knot(name, key, ...kids)) } finally { globalThis.document = was } }), keys = a => a.kids.map(c => c._key ?? c.localName).join()
  at('the box keeps the keys when the names above it go away, and when they come', k => {
    const box = k('textarea'), foot = k('footer', '', k('ul', 'names'), k('div', 'write', box), k('div', 'acts')), write = foot.kids[1]; document.activeElement = box
    children(foot, [k('div', 'write', k('textarea')), k('div', 'acts')]); assert.equal(keys(foot), 'write,acts'); assert.equal(document.activeElement, box); assert.equal(foot.kids[0], write)
    children(foot, [k('p', 'error'), k('ul', 'names'), k('div', 'write', k('textarea')), k('div', 'acts')]); assert.equal(keys(foot), 'error,names,write,acts'); assert.equal(document.activeElement, box)
  })
  at('whatever has the keys stays where it is, and the others go around it', k => {
    const l = ['a', 'b', 'c', 'd', 'e'], all = k('ul', '', ...l.map(n => k('li', n))), [, , c] = all.kids; for (const next of ['e,d,c,b,a', 'c,x,a', 'x,y,a,c', 'c', 'q,c,r', 'c,q,r', 'r,q,c']) { document.activeElement = c; children(all, next.split(',').map(n => k('li', n))); assert.equal(keys(all), next); assert.equal(document.activeElement, c, next); assert.ok(all.kids.includes(c)) }
  })
  at('things without a name keep their order, and a text is no element', k => {
    const p = k('p', '', k('b'), k('i'), k('b')), [b1, i, b2] = p.kids; children(p, [k('b'), k('b')]); assert.deepEqual(p.kids, [b1, b2]); children(p, [k('i'), k('b')]); assert.equal(keys(p), 'i,b'); assert.ok(!p.kids.includes(i)); children(p, []); assert.equal(p.kids.length, 0)
  })
  at('a card that is just leaving is never used again', k => {
    const old = k('section', 'card'), el = k('div', '', old); old._going = true; children(el, [k('section', 'card')]); const now = el.kids.find(c => c !== old); assert.ok(now && el.kids.includes(old)); old.remove(); assert.deepEqual(el.kids, [now]); children(el, [k('section', 'card')]); assert.deepEqual(el.kids, [now])
  })
})

it('who presses twice does it once: until the office has answered, and half a second longer', () => {
  let t = 1000; const once = new Once(500, () => t); assert.ok(once.start('upgrade pool')); assert.ok(!once.start('upgrade pool')); assert.ok(once.start('upgrade grill')); t += 60_000; assert.ok(!once.start('upgrade pool')); once.end('upgrade pool'); t += 130; assert.ok(!once.start('upgrade pool')); assert.ok(once.has('upgrade pool')); t += 400; assert.ok(!once.has('upgrade pool')); assert.ok(once.start('upgrade pool'))
})

it('what one missed is one line', () => {
  assert.equal(missed(34, 120), 'While you were away: 34 things happened, +120 for the tank.'); assert.equal(missed(1, 0), 'While you were away: 1 thing happened.'); assert.equal(missed(2, 7, { away: false, tank: false }), 'In the meantime: 2 things happened, +7 points.')
})

it('several of one kind: in words where there are words, else the newest and how many more', () => {
  const l = (kind, ...texts) => grouped(texts.map((text, i) => ({ id: i + 1, kind, who: 'ben', text, xp: 5, at: i * 1000 })))[0]; assert.equal(several(l('merged', 'Merged web#1', 'Merged web#2')), '2 merges'); assert.equal(several(l('fix_shipped', 'Shipped web#1')), 'Shipped web#1')
  assert.equal(several(l('hello', 'said hello to Ada.', 'said hello to Eve.')), 'said hello to Eve, and 1 more'); assert.equal(several(l('gift', 'a', 'b', 'c')), 'c, and 2 more')
})

it('every kind of event that has a sign is one that the office knows', async () => {
  const { readFile } = await import('node:fs/promises'), schema = JSON.parse(await readFile(new URL('../../spec/v0/feed.schema.json', import.meta.url), 'utf8')), known = schema.$defs.event.properties.kind.enum; for (const k of Object.keys(KINDS)) assert.ok(known.includes(k), k); assert.ok(!KINDS.constructor && !KINDS.toString)
})

it('a robot that is called like something every object has is a robot of ours', () => { for (const cast of ['default:constructor', '__proto__', 'x:toString', 'hasOwnProperty', 7, null]) assert.match(castOf({ id: 'ada', avatar: { cast } }), /^bot-/, String(cast)) })

it('a heading with a long run of spaces takes no time, and closing signs go away', () => {
  const head = s => plain(s), from = performance.now(); for (const gap of [' ', '\t', '\u2003', '# ', ' #', '\u2028']) { markdown(`# a${gap.repeat(20_000)}b`); markdown(`# ${gap.repeat(20_000)}b\u2028c`) } assert.ok(performance.now() - from < 1500, `${performance.now() - from} ms`)
  assert.equal(head('# Plan #'), 'Plan'); assert.equal(head('## Plan ##   '), 'Plan'); assert.equal(head('# C#'), 'C#'); assert.equal(head('# a # b'), 'a # b'); assert.equal(head('# a # b ##'), 'a # b')
})

it('the clock of the office changes with the summer, also on a page that stayed open', () => {
  const change = { at: '2027-03-28T01:00:00Z', utc_offset_minutes: 120 }, berlin = { timezone: 'Europe/Berlin', utc_offset_minutes: 60, utc_offset_change: change }, own = { ...berlin, timezone: 'Mars/Base_One' }, nameless = { utc_offset_minutes: 60, utc_offset_change: change }
  for (const zone of [berlin, own, nameless]) { assert.match(clock('2027-03-26T09:00:00Z', zone), /^10:00/); assert.match(clock('2027-03-28T00:59:00Z', zone), /^1:59/); assert.match(clock('2027-03-28T01:00:00Z', zone), /^3:00/); assert.match(clock('2027-03-29T07:30:00Z', zone), /^9:30/); assert.equal(day('2027-03-29T22:20:00Z', zone, Date.parse('2027-03-29T22:30:00Z')), 'Today'); assert.equal(day('2027-03-29T21:50:00Z', zone, Date.parse('2027-03-29T22:30:00Z')), 'Yesterday') }
  // and what happened in the winter before still happened when it did
  assert.equal(offsetOf(Date.parse('2027-02-01T09:00:00Z'), { timezone: 'Europe/Berlin', utc_offset_minutes: 120 }), 60); assert.equal(offsetOf(0, { timezone: 'Asia/Kolkata' }), 330); assert.equal(offsetOf(0, { timezone: 'UTC' }), 0); assert.equal(offsetOf(0, null), 0); assert.ok(Number.isNaN(dayOf('no time', berlin)))
})

it('an error is told in the words of the office, never in those of the browser', () => {
  const { error } = console; console.error = () => {}; try { assert.equal(said(Object.assign(new Error('Not enough coins.'), { status: 409 })), 'Not enough coins.'); assert.equal(said(Object.assign(new Error('The office did not answer.'), { status: 0 })), 'The office did not answer.'); for (const e of [new TypeError('Failed to fetch'), new DOMException('signal timed out', 'TimeoutError'), undefined]) assert.equal(said(e), 'That did not work. Try again in a moment.'); assert.equal(said(null, 'No board.'), 'No board.') } finally { console.error = error }
})

it('a sentence ends with one mark', () => { assert.equal(full('Ben waits for you'), 'Ben waits for you.'); assert.equal(full('May I ship it?'), 'May I ship it?'); assert.equal(full('Done! '), 'Done! ') })

it('the week is the number of the server, and an older server leaves it to the receipt', () => {
  const people = [{ id: 'ada', name: 'Ada' }, { id: 'ben', name: 'Ben' }, { id: 'eve', name: 'Eve' }], scores = { ada: { xp: 900, week: 140, history: [row(H, 5), row(2 * H, 10)] }, ben: { xp: 50, history: [row(H, 20), row(3 * D, 7), row(D, 300, { rule: 'opening' })] }, eve: { xp: 10, week: -4, history: [row(H, 5)] } }, l = ranking({ people, scores }, NOW)
  assert.deepEqual(l.map(r => [r.id, r.xp, r.place]), [['ada', 140, 1], ['ben', 27, 2], ['eve', -4, 3]]); assert.equal(l[0].best.xp, 10); assert.equal(l[0].kinds.get('merge'), 2); assert.equal(weekOf({ week: 0 }, 9), 0); assert.equal(weekOf(undefined, 9), 9); assert.equal(weekOf({ week: null }, 9), 9)
  assert.equal(daily([row(H, 300, { rule: 'opening' }), row(H, 5)], NOW, {}).at(-1).xp, 5); assert.equal(streak([row(H, 300, { rule: 'opening' })], NOW, {}).days, 0)
})

it('what the screens write on a panel hides no method of it', () => {
  const dir = new URL('../public/screens/', import.meta.url), read = f => readFileSync(new URL(f, dir), 'utf8'), wrong = []
  const set = new Set([...read('screens.js').matchAll(/\b(?:p|was|this\.panel)\.(\w+) = /g)].map(m => m[1])); assert.ok(set.has('name'))
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) for (const [, name, body] of read(f).matchAll(/^export class (\w+) extends Panel \{\n([^]*?)^\}/gm)) for (const [, method] of body.matchAll(/^  (?:async |get |set )*(\w+)\(/gm)) if (set.has(method)) wrong.push(`${name}.${method} in ${f}`)
  assert.deepEqual(wrong, [])
})
