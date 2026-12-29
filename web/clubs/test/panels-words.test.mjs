// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/panels-words.test.mjs : what the panels say and count, and the borders between them and the worlds
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync } from 'node:zlib'
import { own } from './panels-page.mjs'
import { STATES, line, made } from '../tools/panels-feeds.js'
const [{ Club }, { SIDES }, { offers, lift }, { told, pile }, { PINS }, { Prefs }, words, { rules: padel }, { rules: soccer }] = await Promise.all(['club/club.js', 'panels/court.js', 'panels/next.js', 'panels/me.js', 'panels/signs.js', 'panels/prefs.js', 'panels/words.js', 'play/padel.js', 'play/soccer.js'].map(own)); void Prefs
const root = fileURLToPath(new URL('../', import.meta.url)), dir = `${root}public/panels/`, files = readdirSync(dir), read = f => readFileSync(dir + f, 'utf8'), code = files.filter(f => f.endsWith('.js')), styles = files.filter(f => f.endsWith('.css'))

test('the places on the court are those of the rules', () => { assert.deepEqual(SIDES.padel, padel.sides); assert.deepEqual(SIDES.soccer, soccer.sides) })
test('home has always one thing worth doing, and each of them leads somewhere', async () => {
  const { PANELS } = await own('panels/rest.js'); for (const sport of ['padel', 'soccer']) for (const state of STATES) {
    const club = new Club(line(made(sport, state))), l = offers(club, { place: { game: null } }); assert.ok(l.length, `${sport} ${state}`); assert.equal(new Set(l.map(o => o.id)).size, l.length, 'each once')
    for (const o of l) { assert.ok(typeof o.go === 'function' || PANELS[o.go[0]], `${o.id} opens ${o.go}`); assert.ok(o.who ? club.person(o.who) : PINS[o.sign], `${o.id} has a picture`); assert.ok(o.act && o.line.length); const text = o.line.map(x => typeof x === 'string' ? x : x.said ?? x.team ?? club.person(x.person)?.first).join(''); assert.doesNotMatch(text, /undefined|null|NaN|\u2014/); assert.match(text, /[.!?”]$/, text) }
    const [first, ...rest] = l; assert.deepEqual(offers(club, { place: { game: null }, put: new Set([first.id]) }).map(o => o.id), rest.map(o => o.id), 'whoever puts one away sees the next')
  }
})
test('what cannot wait comes first', () => {
  const first = state => offers(new Club(line(made('padel', state))), { place: { game: null } })[0].id; assert.match(first('live'), /^live/); assert.match(first('ready'), /^ready/); assert.match(first('waits'), /^in /)
})
test('the first one in a club gets a card that lets friends in, after the first steps; nobody else does', () => {
  const at = (feed, more) => offers(new Club(line(feed)), { place: { game: null }, ...more }).map(o => o.id), one = sport => { const f = made(sport, 'fresh'); return { ...f, people: f.people.filter(p => p.id === f.viewer.person || p.kind === 'agent') } }
  for (const sport of ['padel', 'soccer']) {
    const l = at(one(sport), { invite: '/join', steps: [{ id: 'step look' }] }); assert.ok(l.indexOf('invite') === l.indexOf('step look') + 1 && !l.slice(0, l.indexOf('step look')).includes('invite')); assert.ok(l.indexOf('today') < 0 || l.indexOf('today') > l.indexOf('invite'))
    assert.ok(!at(one(sport), {}).includes('invite'), 'who is no admin has no such door'); assert.ok(!at(made(sport, 'fresh'), { invite: '/join' }).includes('invite'), 'friends are here')
  }
})
test('the seconds to the lift-off never go over what the club counts', () => { const club = new Club(line(made('padel', 'countdown'))), n = lift(club); assert.ok(n >= 0 && n <= 12); assert.equal(lift(new Club(line(made('padel', 'full')))), 0) })
test('every line of the history has a sign and a friendly text, also one that nobody knows yet', () => {
  const RULES = ['sport_day', 'sport_week', 'sport_month', 'gm_challenge', 'match_win', 'match_draw', 'match_play', 'match_best', 'match_won', 'match_lost', 'hello', 'hello_got', 'hello_given', 'buy', 'buy_collectible', 'welcome', 'flight_gift', 'opening', 'something_new']
  for (const sport of ['padel', 'soccer']) for (const rule of RULES) for (const text of [undefined, '', 'Padel: beat Ben 6–3', 'Bought Cap', 'Flight 2: crew bonus']) { const t = told({ rule, text, xp: 3, coins: 0, at: new Date().toISOString() }, sport); assert.ok(PINS[t.sign], `${rule}: ${t.sign}`); assert.ok(t.text && !/undefined|null/.test(`${t.text}${t.small ?? ''}`), rule); assert.equal(t.n, 3) }
})
test('a pile of coins is as high as one is rich, and never a wall', () => { let was = 0; for (const n of [0, 1, 4, 27, 28, 29, 283, 999, 5000, 28_000, 1_000_000]) { const { unit, stacks } = pile(n), all = stacks.reduce((a, b) => a + b, 0); assert.ok(all <= 36 && stacks.every(s => s >= 0), `${n}: ${stacks}`); if (n) assert.ok(all >= 1); assert.ok(unit >= was); was = unit } })
test('when the club says no, one sentence says why', () => {
  for (const code of ['not_enough_coins', 'level_too_low', 'locked', 'already_owned', 'forbidden', 'invalid', 'not_found', 'rate_limited', 'too_large', 'unauthorized', 'no_answer', 'server_error', 'anything']) for (const message of [undefined, 'It is closed']) { const t = words.why({ code, message }); assert.match(t, /^[A-Z].*[.!?]$/, code); assert.ok(t.length < 110) } assert.match(words.why(undefined), /again/)
})
test('a note on the board is a note, and what somebody moved is none', () => {
  const e = (title, more = {}) => ({ kind: 'post', source: 'board', actor: 'ben', subject: { ref: 'board:t_1', title }, ...more }); assert.ok(words.isNote(e('Who plays?'))); assert.ok(!words.isNote(e('45 min of padel'))); assert.ok(!words.isNote(e('This week', { actor: '_game_master' }))); assert.ok(!words.isNote(e('Who?', { kind: 'reply' })))
})

// ---- the borders
test('the panels ask only the club: no server of their own, nothing written into the page as HTML, no loose ends', () => {
  for (const f of code) { const s = read(f); assert.match(s, /^\/\/ SPDX-License-Identifier: Apache-2\.0\n/, f); for (const no of [/(?<![.\w])fetch\(/, /innerHTML\s*=/, /insertAdjacentHTML|document\.write|\beval\(/, /['"`]\/v0\//, /console\.log/, /[\u2014]/, /[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/, /\p{Extended_Pictographic}/u, /https?:\/\/(?!www\.w3\.org)/]) assert.doesNotMatch(s, no, f) }
  for (const f of styles) { const s = read(f); assert.match(s, /^\/\* SPDX/, f); assert.doesNotMatch(s, /backdrop-filter|@import|https?:\/\/(?!www\.w3\.org)/, f) }
})
test('home never waits for the rooms behind it', () => {
  const seen = new Set(), go = f => { if (seen.has(f)) return; seen.add(f); for (const [, to] of read(f).matchAll(/^(?:import|export)\b[^'"\n]*from '\.\/([\w-]+\.js)'/gm)) go(to) }; go('panels.js'); for (const f of ['shop.js', 'journey.js', 'moved.js', 'believe.js', 'play.js', 'match.js', 'tv.js', 'people.js', 'me.js', 'board.js', 'prefs.js', 'rest.js']) assert.ok(!seen.has(f), `${f} comes with home`)
  const size = l => l.reduce((n, f) => n + brotliCompressSync(readFileSync(dir + f)).length, 0) / 1024; assert.ok(size([...seen, 'look.css', 'home.css']) < 60, `home: ${size([...seen, 'look.css', 'home.css']).toFixed(1)} KB`); assert.ok(size([...code, ...styles]) < 128, `all: ${size([...code, ...styles]).toFixed(1)} KB`)
})
test('no rule of my styles reaches what a world puts on the page', () => {
  const bare = css => css.replace(/\/\*[\s\S]*?\*\//g, ''), names = new Set(); for (const f of styles) for (const [, sel] of bare(read(f)).matchAll(/([^{}]+)\{/g)) for (const one of sel.split(/,(?![^(]*\))/)) { const s = one.trim(); if (/^(@|from|to$|\d|:root)/.test(s) || !s) continue; if (!/^(\.club|#club)\b/.test(s)) for (const [, id] of s.matchAll(/#([\w-]+)/g)) names.add(id) }
  for (const id of ['first', 'view', 'meter', 'nub', 'words', 'hint', 'curtain', 'whose', 'bar', 'oops', 'stopped', 'home', 'board', 'call', 'thumbs', 'score', 'play', 'way', 'own', 'pads', 'cap', 'faces', 'talk']) assert.ok(!names.has(id), `#${id} belongs to a world`)
})
