// SPDX-License-Identifier: Apache-2.0
// A public repository as an office (web/demo: github.js reads it, repo-office.js is the office, page.mjs its page). Everybody and
// everything in here is made up: no test asks GitHub.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { goesOn, look, news, read, repoIn } from '../demo/github.js'
import { page } from '../demo/page.mjs'
import { RepoOffice } from '../demo/repo-office.js'
import { planOf } from '../public/house/plan.js'
import { agentsAre, banter, chipOf, crowd, joined } from '../public/link/who.js'
import { Link } from '../public/link/link.js'
import { Waits } from '../public/link/waits.js'
import { Steps } from '../public/screens/first.js'
import { asked } from '../public/screens/ping.js'
import { Folk } from '../public/screens/people.js'
import { People, Person, Places } from '../public/screens/person.js'
import { ranks } from '../public/screens/sums.js'
import { WaitCard } from '../public/screens/waits.js'
import { World } from '../public/screens/world.js'
import { did, speak } from '../public/screens/words.js'
import { all, paper, says } from './dom.mjs'
import { fits } from './fits.mjs'
const at = path => new URL(path, import.meta.url), SPEC = JSON.parse(readFileSync(at('../../spec/v0/feed.schema.json'), 'utf8')), HTML = readFileSync(at('../public/index.html'), 'utf8')
const NOW = Date.parse('2026-05-06T12:00:00Z'), HOUR = 3_600_000, DAY = 24 * HOUR, iso = t => new Date(t).toISOString(), user = (login, type = 'User') => ({ login, type })

// ---- a made-up GitHub
let count = 0; const sha = () => (++count).toString(16).padStart(7, '0').padEnd(40, 'a') /* (the first seven are its short name) */
const commit = (login, message, ago, more = {}) => ({ sha: sha(), commit: { message, author: { date: iso(NOW - ago) }, committer: { date: iso(NOW - ago) } }, author: login && user(login, more.type), parents: [], ...more })
// the main line, the newest first: each commit gets the next one as its first parent
const line = (...l) => { l.forEach((c, i) => { if (l[i + 1]) c.parents = [{ sha: l[i + 1].sha }, ...c.parents] }); return l }
const pull = (number, login, title, ago, more = {}) => ({ number, title, user: user(login), draft: false, created_at: iso(NOW - ago), updated_at: iso(NOW - ago), author_association: 'NONE', requested_reviewers: [], ...more })
// (an event of a pull request has its number, but neither its title nor whose it is)
const event = (type, login, ago, payload = {}) => ({ id: String(++count), type, actor: { login }, created_at: iso(NOW - ago), payload }), happened = (login, number, action, ago) => event('PullRequestEvent', login, ago, { action, number, pull_request: { number } })
const review = (login, number, state, ago, more = {}) => event('PullRequestReviewEvent', login, ago, { action: 'created', pull_request: { number }, review: { state, user: user(login) }, ...more })
const merged = (number, login, title, ago, more = {}) => ({ number, title, user: user(login, more.type), author_association: 'CONTRIBUTOR', pull_request: { merged_at: iso(NOW - ago) }, ...more })
const REPO = { full_name: 'acme/rocket', description: 'It flies.\nMostly.', owner: user('acme', 'Organization') }
function rocket() {
  const inside = commit('Cleo', 'Paint it red', 30 * HOUR), merge = commit('ada', 'Merge pull request #7 from cleo/red\n\nPaint the rocket red', 28 * HOUR, { parents: [{ sha: inside.sha }] })
  const main = line(commit('ada', 'Fix the parser (#12)\n\nCo-authored-by: Claude Opus <noreply@anthropic.com>', 2 * HOUR), commit('ben', 'Count to ten (#11)', 20 * HOUR), merge, commit('dependabot[bot]', 'Bump left-pad (#9)', 40 * HOUR, { type: 'Bot' }), commit('ada', 'Say hello', 12 * DAY), commit('dora', 'First stone (#1)', 40 * DAY))
  return {
    repo: REPO, commits: [...main.slice(0, 3), inside, ...main.slice(3)],
    pulls: [pull(14, 'eve', 'A window', 30 * HOUR, { requested_reviewers: [user('ada'), user('copilot', 'Bot')] }), pull(13, 'finn', 'Not ready', 5 * HOUR, { draft: true, requested_reviewers: [user('ada')] }), pull(10, 'dependabot[bot]', 'Bump x', 3 * HOUR, { user: user('dependabot[bot]', 'Bot'), requested_reviewers: [user('ben')] })],
    events: [event('WatchEvent', 'stranger', HOUR), review('ben', 12, 'approved', 3 * HOUR), event('IssueCommentEvent', 'gus', 4 * HOUR, { action: 'created', comment: { user: user('gus') } }), review('ada', 14, 'commented', 25 * HOUR), review('Cleo', 14, 'changes_requested', 26 * HOUR)]
  }
}
const by = (data, id) => data.people.find(p => p.id === id), deeds = (data, id) => data.deeds.filter(d => d.by === id).map(d => `${d.kind} ${d.ref} ${d.title}`)
// a browser that has answers for some paths. asked: every path that it was asked for
const github = (answers, { left = 50, status = 200 } = {}) => {
  const asked = [], fetch = async (url, init) => { const path = url.replace('https://api.github.com/', ''); asked.push(path); assert.equal(init.credentials, 'omit'); const a = answers(path), { code = status, body = a, headers = {} } = a?.code ? a : {}; return new Response(JSON.stringify(body), { status: code, headers: { 'x-ratelimit-remaining': String(left), 'x-ratelimit-reset': String(NOW / 1000 + 600), ...headers } }) }
  return { fetch, asked }
}
// (the search says with each commit what the repository is)
const of = d => path => /^search\/commits/.test(path) ? { items: d.commits.map(c => ({ ...c, repository: d.repo })) } : /\/commits\?/.test(path) ? d.commits : /\/pulls\?/.test(path) ? d.pulls : /\/events\?/.test(path) ? d.events : /^search.*is:open/.test(path) ? { items: d.pulls.map(({ requested_reviewers: _, ...p }) => p) } : /^search/.test(path) ? { items: d.merged ?? [] } : d.repo, shelf = () => { const m = new Map(); return { read: k => m.get(k) ?? null, write: (k, v) => m.set(k, v), m } }
// an office with a clock that the test holds
async function visit(data, { as } = {}) {
  let t = NOW; const due = [], office = new RepoOffice(data, { as, now: () => t, later: (s, f) => due.push([t + s * 1000, f]) }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: 'http://localhost' }), rest = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); for (let i = 0; i < 200 && link.feed && link.feed.cursor !== office.cursor; i++) await new Promise(r => setTimeout(r, 1)) } /* (until the page has what the office has said) */
  const run = async s => { const end = t + s * 1000; for (;;) { due.sort((a, b) => a[0] - b[0]); if (!due.length || due[0][0] > end) break; const [when, f] = due.shift(); t = Math.max(t, when); f(); await rest() } t = end }
  await link.open(); for (let i = 0; i < 400 && link.state !== 'live'; i++) await new Promise(r => setTimeout(r, 1)); assert.equal(link.state, 'live'); await rest(); link.walk(true); link.step({ f: 1, p: [0, 0, 0, 0], do: 'stand' }); await rest(); return { office, link, run, rest, due, act: async (type, more) => { const r = await link.act(type, more); await rest(); return r } }
}
const right = feed => assert.deepEqual(fits(feed, SPEC), []), floors = feed => feed.office.layout.wings.map(w => w.name)

test('a repository from what somebody types or pastes', () => {
  for (const t of ['acme/rocket', ' acme/rocket ', '/acme/rocket', 'github.com/acme/rocket', 'www.github.com/acme/rocket', 'https://github.com/acme/rocket', 'http://github.com/acme/rocket/', 'https://github.com/acme/rocket/pull/12/files#diff', 'https://github.com/acme/rocket?tab=readme', 'https://github.com/acme/rocket.git', 'git@github.com:acme/rocket.git']) assert.equal(repoIn(t), 'acme/rocket', t)
  assert.equal(repoIn('Acme-1/rocket.js'), 'Acme-1/rocket.js'); for (const t of ['', null, undefined, 'acme', 'acme/', '/', 'https://example.com/acme/rocket', 'ac me/rocket', '-acme/rocket', 'acme-/rocket', 'acme/..', 'acme/ro cket', '<b>/x', `${'a'.repeat(40)}/x`]) assert.equal(repoIn(t), null, String(t))
})
test('who shipped what: a pull request in one commit, one with a merge, and what went there directly', () => {
  const d = read(rocket(), NOW); assert.equal(d.name, 'acme/rocket'); assert.equal(d.about, 'It flies. Mostly.')
  assert.deepEqual(deeds(d, 'ada'), ['merged ' + d.deeds.find(x => x.title === 'Say hello').ref + ' Say hello', 'merged #12 Fix the parser']); assert.equal(d.deeds.find(x => x.title === 'Say hello').direct, true); assert.equal(d.deeds.find(x => x.id === 'm#12').direct, false)
  assert.deepEqual(deeds(d, 'cleo'), ['merged #7 Paint the rocket red', 'changes_requested #14 A window'], 'a merge is of whoever wrote it, and its commits do not count again'); assert.equal(by(d, 'cleo').name, 'Cleo')
  assert.deepEqual(d.deeds.map(x => x.at), d.deeds.map(x => x.at).sort((a, b) => a - b), 'the oldest first'); assert.equal(new Set(d.deeds.map(x => x.id)).size, d.deeds.length)
})
test('whose a merge is: as GitHub knows it. Never of whoever pressed the button', () => {
  // the main line of a project where a bot and a few people press the button
  const press = (who, message, ago, ...inside) => { const c = commit(who, message, ago); inside.forEach((q, i) => { q.parents = i + 1 < inside.length ? [{ sha: inside[i + 1].sha }] : [] }); c.parents = inside.length ? [{ sha: inside[0].sha }] : [{ sha: 'not in the list' }]; return [c, ...inside] }
  const l = [press('merge-bot', 'Merge pull request #20 from cleo/a\n\nOne', 2 * HOUR, commit('cleo', 'One', 5 * HOUR)), press('ada', 'Merge pull request #21 from finn/b\n\nTwo', 3 * HOUR), press('ada', 'Merge pull request #22 from acme/c\n\nThree', 4 * HOUR, commit('ada', "Merge branch 'main' into c", 5 * HOUR, { parents: [{ sha: 'x' }, { sha: 'y' }] }), commit('eve', 'Three', 6 * HOUR), commit('eve', 'Two and a half', 7 * HOUR), commit('gus', 'A typo', 8 * HOUR)),
    press('ada', 'Four (#23)', 5 * HOUR, commit('hana', 'Four', 9 * HOUR)), press('ada', 'Merge pull request #24 from big-company/d\n\nFive', 6 * HOUR), press('ada', 'Auto merge of #25 - ivo:e, r=ada\n\nSix', 7 * HOUR, commit('ivo', 'Six', 9 * HOUR)), press('ada', 'Merge pull request #26 from june/f\n\nSeven', 8 * HOUR)], main = line(...l.map(q => q[0]))
  l.forEach(q => { if (q.length > 1) q[1].sha = q[0].parents.at(-1).sha }); const all = [main, l.flatMap(q => q.slice(1))].flat(), who = (merged = [], events = []) => Object.fromEntries(read({ repo: REPO, commits: all, pulls: [], events, merged }, NOW).deeds.filter(d => d.kind === 'merged').map(d => [d.ref, d.by]))
  assert.deepEqual(who(), { '#20': 'cleo', '#22': 'eve', '#23': 'hana', '#25': 'ivo' }, 'what nobody says belongs to nobody: finn, june and a company are only names of copies'); assert.deepEqual(who([], [happened('finn', 21, 'merged', 3 * HOUR)])['#21'], 'finn', 'the list of what happened')
  const sure = who([merged(20, 'cleo', 'One', 2 * HOUR), merged(21, 'finn', 'Two', 3 * HOUR), merged(22, 'gus', 'Three', 4 * HOUR), merged(24, 'dora', 'Five', 6 * HOUR), merged(26, 'june', 'Seven', 8 * HOUR), merged(4, 'old', 'Long ago', 300 * DAY)]); assert.deepEqual(sure, { '#20': 'cleo', '#21': 'finn', '#22': 'gus', '#23': 'hana', '#24': 'dora', '#25': 'ivo', '#26': 'june' }, 'the search')
  const d = read({ repo: REPO, commits: all, pulls: [], events: [], merged: [] }, NOW); assert.deepEqual([by(d, 'ada').did, by(d, 'ada').core, by(d, 'ada').wrote, by(d, 'merge-bot').agent, by(d, 'eve').code, by(d, 'gus').code, by(d, 'big-company')], ['Merged for others', true, 0, true, true, true, undefined])
  // a branch that began before these commits: what one sees of it is not all of it, so it is nobody's
  const late = commit('kim', 'The last touch', 10 * HOUR, { parents: [{ sha: 'older' }] }), half = commit('ada', 'Merge pull request #28 from acme/h\n\nEight', 9 * HOUR, { parents: [{ sha: late.sha }] }), old = commit('ben', 'Before', 50 * HOUR); assert.deepEqual(read({ repo: REPO, commits: [...line(half, old), late], pulls: [], events: [] }, NOW).deeds.map(x => [x.by, x.title]), [['ben', 'Before']])
})
test('commits that arrived without a pull request: one by one, by hand, or as the parts of one that is counted already', () => {
  const side = commit('eve', 'From the side', 30 * HOUR), far = commit('finn', 'Far (#31)', 40 * HOUR), hand = commit('ada', "Merge branch 'next'", 20 * HOUR, { parents: [{ sha: side.sha }] }); side.parents = [{ sha: far.sha }]
  const part = commit('gus', 'Step two', 10 * HOUR), main = line(part, hand, commit('ben', 'By itself', 50 * HOUR)), d = read({ repo: REPO, commits: [...main, side, far], pulls: [], events: [], merged: [merged(30, 'gus', 'Two steps', 10 * HOUR - 3000)] }, NOW)
  assert.deepEqual(d.deeds.map(x => [x.by, x.title, x.direct]), [['ben', 'By itself', true], ['finn', 'Far', false], ['eve', 'From the side', true], ['gus', 'Two steps', false]]); assert.equal(by(d, 'ada')?.wrote ?? 0, 0, 'bringing two lines together is no work of its own')
  // without the search, the list of what happened says it
  const steps = line(...['three', 'two', 'one'].map(n => commit('gus', `Step ${n}`, 10 * HOUR))), r = read({ repo: REPO, commits: steps, pulls: [], events: [happened('gus', 30, 'merged', 10 * HOUR - 3000)] }, NOW); assert.deepEqual(r.deeds.map(x => [x.by, x.ref]), [['gus', '#30']]); assert.equal(by(r, 'gus').wrote, 1)
})
test('what somebody did, and when: only what GitHub says that they did themselves', () => {
  const d = read({ repo: { ...REPO, owner: user('ada') }, commits: [], pulls: [pull(1, 'eve', 'Old', 200 * DAY, { updated_at: iso(NOW - HOUR), author_association: 'NONE' }), pull(2, 'gus', 'New', 3 * HOUR, { author_association: 'CONTRIBUTOR', requested_reviewers: [user('r1'), user('r2'), user('r3'), user('r4')] })], events: [happened('hana', 9, 'labeled', HOUR), review('ivo', 2, 'commented', 2 * HOUR, { action: 'updated' }), event('IssuesEvent', 'june', 3 * HOUR, { action: 'closed' }), event('ReleaseEvent', 'dora', 4 * HOUR, { action: 'published' }), event('PushEvent', 'finn', 5 * HOUR), event('WatchEvent', 'kim', 90 * HOUR)] }, NOW), later = read({ repo: REPO, commits: [], pulls: [], events: [event('DeleteEvent', 'finn', HOUR), happened('dora', 8, 'labeled', 2 * HOUR), happened('hana', 9, 'labeled', 3 * HOUR), happened('gus', 8, 'merged', 3 * HOUR), event('PushEvent', 'dora', 4 * HOUR), event('PushEvent', 'finn', 5 * HOUR)] }, NOW)
  assert.deepEqual(later.people.map(p => [p.id, p.did, (NOW - p.seen) / HOUR]).sort(), [['dora', 'Pushed', 2], ['finn', 'Pushed', 1], ['gus', null, NOW / HOUR]], 'a label and a deleted branch say when somebody was here last, but they bring nobody in')
  assert.deepEqual(d.people.map(p => p.id).sort(), ['ada', 'dora', 'eve', 'finn', 'gus', 'june', 'r1', 'r2', 'r3', 'r4']); assert.deepEqual(['ada', 'dora', 'finn', 'june', 'r4'].map(id => by(d, id).did), ['Owner', 'Published a release', 'Pushed', 'Closed an issue', null]); assert.equal(by(d, 'r4').asked, NOW - 3 * HOUR, 'also whoever stands fourth in the list')
  assert.deepEqual([by(d, 'eve').last, by(d, 'eve').seen, by(d, 'eve').door], [NOW - 200 * DAY, 0, true], 'somebody wrote to it an hour ago: that says nothing of her'); assert.deepEqual([by(d, 'gus').seen, by(d, 'gus').door], [NOW - 3 * HOUR, false]); assert.deepEqual(d.waits.map(w => w.to), [['r1', 'r2', 'r3']])
})
test('people called like an AI agent, and like a word of the language', async () => {
  const say = who => `Do\n\nCo-authored-by: ${who}`, names = (...l) => read({ repo: REPO, commits: line(...l.map((w, i) => commit('ada', `${say(w)}`, (i + 1) * HOUR))), pulls: [], events: [] }, NOW).people.filter(p => p.owner).map(p => p.name).sort()
  assert.deepEqual(names('Claude Martin <claude.martin@example.com>', 'Devin <devin@example.com>', 'Jules <12+jules@users.noreply.github.com>', 'Gemini <hi@anthropic.example>'), []); assert.deepEqual(names('Claude <noreply@anthropic.com>', 'Copilot <175728472+Copilot@users.noreply.github.com>', 'Devin AI <158243242+devin-ai-integration[bot]@users.noreply.github.com>', 'Cursor <cursoragent@cursor.com>', 'aider (a model) <noreply@aider.chat>'), ['Aider', 'Claude', 'Copilot', 'Cursor', 'Devin'])
  const v = await visit(read({ repo: { ...REPO, owner: user('constructor') }, commits: line(commit('constructor', 'Build (#1)', HOUR), commit('toString', 'Say (#2)', 2 * HOUR), commit('valueOf', 'Look', 3 * HOUR)), pulls: [pull(3, 'hasOwnProperty', 'Mine', HOUR, { requested_reviewers: [user('constructor')] })], events: [] }, NOW)); right(v.link.feed); assert.deepEqual(['constructor', 'tostring', 'valueof', 'hasownproperty'].map(id => v.link.person(id).title), ['1 merge lately', '1 merge lately', '1 commit lately', 'An open pull request']); assert.equal(v.link.feed.presence.constructor.task, undefined); v.link.end('gone')
})
test('a repository that was called otherwise before, and a search that does not answer', async () => {
  const d = { ...rocket(), merged: [merged(7, 'cleo', 'Paint the rocket red', 28 * HOUR)] }, answers = of({ ...d, repo: { ...REPO, full_name: 'acme/new-name' } }), g = github(p => p.startsWith('search') && !p.includes('acme/new-name') ? { code: 422, body: {} } : answers(p)), keep = shelf(), a = await look('acme/rocket', { fetch: g.fetch, now: NOW, keep }); assert.equal(a.name, 'acme/new-name'); assert.equal(g.asked.length, 7); assert.deepEqual(g.asked.filter(p => p.startsWith('search')).map(p => /repo:([^+]+)/.exec(p)[1]), ['acme/rocket', 'acme/rocket', 'acme/new-name'])
  const slow = github(of(d)), b = await look('acme/rocket', { fetch: (url, o) => url.includes('/search/') ? new Promise(() => {}) : slow.fetch(url, o), now: NOW, keep: shelf(), slow: 20 }); assert.deepEqual(deeds(b, 'cleo'), ['merged #7 Paint the rocket red', 'changes_requested #14 A window'], 'then it opens without the search')
})
test('AI agents: whoever signed a commit with somebody sits beside them, and a bot is a bot', () => {
  const d = read(rocket(), NOW), h = by(d, 'claude@ada'); assert.deepEqual([h.name, h.agent, h.owner, h.wrote], ['Claude', true, 'ada', 1]); assert.deepEqual([by(d, 'dependabot[bot]').name, by(d, 'dependabot[bot]').agent, by(d, 'dependabot[bot]').owner], ['dependabot', true, null]); assert.equal(by(d, 'ada').agent, false); assert.equal(by(d, 'copilot'), undefined, 'a bot that was only asked to look is nobody to wait for')
})
test('who waits for whom: an open pull request and the people who were asked. Not a draft, and not a bot', () => {
  const d = read(rocket(), NOW); assert.deepEqual(d.waits, [{ id: 'w14', from: 'eve', to: ['ada'], since: NOW - 30 * HOUR, title: 'A window', ref: '#14' }]); assert.deepEqual(d.open.eve, ['#14']); assert.equal(by(d, 'stranger'), undefined, 'a star is no work'); assert.ok(by(d, 'gus'), 'a comment is'); assert.equal(by(d, 'finn').open, 1)
})
test('two questions, and two for the search, once: the answers stay for four minutes, or for an hour when few questions are left. What is missing is asked for again', async () => {
  const g = github(of(rocket())), keep = shelf(), one = await look('acme/rocket', { fetch: g.fetch, now: NOW, keep }); assert.deepEqual(g.asked.map(p => p.split('?')[0]), ['search/commits', 'search/issues', 'repos/acme/rocket/pulls', 'repos/acme/rocket/events']); assert.equal(one.left, 50); assert.ok(one.people.length >= 7)
  const M = 60_000, again = (min, { fetch }, keep_ = keep) => look('Acme/Rocket', { fetch, now: NOW + min * M, keep: keep_ }), few = github(of(rocket()), { left: 19 }), last = shelf(); assert.deepEqual(await again(3, g), one); assert.equal(g.asked.length, 4, 'nothing new was asked'); const two = await again(4, g); assert.equal(g.asked.length, 8)
  const three = await again(0, few, last); assert.deepEqual(await again(9, few, last), three); assert.equal(few.asked.length, 4); await again(11, few, last); assert.equal(few.asked.length, 8, 'there are new questions after ten minutes')
  // no answer now: the ones from before are better than none, but only for an hour, and never when it is not public any more
  const none = github(() => ({}), { status: 403, left: 0 }); assert.deepEqual(await again(60, none), { ...two, left: 0 }); await assert.rejects(again(65, none), { why: 'used-up' }); await assert.rejects(again(60, github(() => ({}), { status: 404 })), { why: 'not-public' })
  // how many are left, the newest answer says it, also to a page that opens again. (The search counts apart, and answers do not come in the order of the questions)
  const late = shelf(), much = github(p => p.startsWith('search') ? { code: 200, body: of(rocket())(p), headers: { 'x-ratelimit-remaining': '3' } } : of(rocket())(p)), say = (left, status) => news('acme/rocket', { fetch: github(() => [], { left, status }).fetch, keep: late }), left = async min => (await again(min, much, late)).left; assert.equal(await left(0), 50); await left(5); assert.equal(much.asked.length, 8, 'only the search has few left')
  await say(11); assert.equal(await left(9.5), 11); await say(30); assert.equal(await left(9.5), 11); await assert.rejects(say(0, 403), { why: 'used-up' }); assert.equal(await left(9.5), 0); assert.equal(much.asked.length, 8)
  // the last questions of the hour were used up on the way, and the search does not answer: the office opens with what came, and the next visit asks again
  const d = rocket(), some = github(p => /commits/.test(p) ? d.commits : { code: 403, body: {}, headers: { 'x-ratelimit-remaining': '0' } }), empty = shelf(), part = await look('acme/rocket', { fetch: some.fetch, now: NOW, keep: empty }); assert.equal(part.name, 'acme/rocket'); assert.equal(part.left, 0); assert.deepEqual(deeds(part, 'ben'), ['merged #11 Count to ten']); assert.deepEqual(part.waits, []); assert.deepEqual([...empty.m.keys()], ['aob.left'], 'only how many questions are left')
})
test('no questions left: the search alone opens the office, which knows that it is only a part', async () => {
  const M = 60_000, d = { ...rocket(), merged: [merged(7, 'cleo', 'Paint the rocket red', 28 * HOUR)] }, used = { code: 403, body: {}, headers: { 'x-ratelimit-remaining': '0' } }, half = p => p.startsWith('search') ? of(d)(p) : used, go = (g, keep = shelf(), min = 0) => look('acme/rocket', { fetch: g.fetch, now: NOW + min * M, keep })
  const all = await go(github(of(d))), g = github(half), keep = shelf(), a = await go(g, keep); assert.deepEqual(g.asked.map(p => p.split('&')[0]), ['search/commits?q=repo:acme/rocket+committer-date:%3E2000-01-01', 'search/issues?q=repo:acme/rocket+is:pr+is:merged', 'repos/acme/rocket/pulls?state=open', 'repos/acme/rocket/events?per_page=100', 'search/issues?q=repo:acme/rocket+is:pr+is:open'])
  assert.deepEqual([a.part, a.told, a.waits, a.left, a.resets, all.part, all.told], [true, false, [], 0, NOW + 10 * M, false, true]); const merges = x => x.deeds.filter(d => d.kind === 'merged'); assert.deepEqual([a.name, a.about, a.open, merges(a)], [all.name, all.about, all.open, merges(all)], 'the rest of it is the same'); assert.ok(a.people.every(p => !p.seen || p.code || p.open || p.core))
  const v = await visit(a); right(v.link.feed); assert.deepEqual([v.link.feed.waits, v.link.feed.presence.eve.task.title], [[], 'A window']); v.link.end('gone')
  // it stays until there are new questions. And all of it, from half an hour ago, is better than a part
  await go(g, keep, 9); assert.equal(g.asked.length, 5); const again = github(of(d)); assert.equal((await go(again, keep, 11)).part, false); assert.equal(again.asked.length, 4); assert.deepEqual((await go(github(half), keep, 40)).waits, all.waits); assert.equal((await go(github(half), keep, 75)).part, true)
  // the search has only ten a minute, and it knows no repository that is not there. What became private a moment ago stays private
  const no = async (g, why, soon) => { const e = await go(g).then(() => assert.fail('it opened'), e => e); assert.deepEqual([e.why, !!e.soon], [why, soon]) }, none = { code: 422, body: {} }; await no(github(() => used), 'used-up', true); await no(github(p => p.startsWith('search') ? none : used), 'used-up', false); await no(github(p => p.startsWith('search') ? of(d)(p) : { code: 404, body: {} }), 'not-public', false); for (const what of [/\/pulls/, /\/events/]) await no(github(p => p.startsWith('search') ? of(d)(p) : { code: what.test(p) ? 404 : 502, body: {} }), 'not-public', false)
  // a fork: the search has nothing of it
  const fork = github(p => p.startsWith('search') ? { items: [] } : of(d)(p)), f = await go(fork); assert.deepEqual([f.part, f.name, deeds(f, 'ben')], [false, 'acme/rocket', ['merged #11 Count to ten', 'approved #12 Fix the parser']]); assert.equal(fork.asked.length, 6)
})
test('the search did not finish: its commits can lack the newest ones, so they do not count', async () => {
  // (as it answers for a very large repository: old commits, and a word that it stopped looking)
  const d = rocket(), old = [commit('zed', 'Long ago', 100 * DAY)], half = p => /^search\/commits/.test(p) ? { incomplete_results: true, items: old.map(c => ({ ...c, repository: d.repo })) } : of(d)(p), go = g => look('acme/rocket', { fetch: g.fetch, now: NOW, keep: shelf() }), all = await go(github(of(d))), g = github(half), a = await go(g)
  assert.ok(g.asked.some(p => p.startsWith('repos/acme/rocket/commits?')), 'GitHub is asked for the commits themselves'); assert.deepEqual([a.people, a.deeds, a.about, a.part], [all.people, all.deeds, all.about, false]); assert.equal(by(a, 'zed'), undefined)
  // and with no questions left nobody hears that they did nothing since then
  await assert.rejects(go(github(p => p.startsWith('search') ? half(p) : { code: 403, body: {}, headers: { 'x-ratelimit-remaining': '0' } })), { why: 'used-up', resets: NOW + 600_000 })
})
test('what came with less does not take the place of what is there', async () => {
  const M = 60_000, d = rocket(), keep = shelf(), go = (answers, min, o) => look('acme/rocket', { fetch: github(answers, o).fetch, now: NOW + min * M, keep }), deaf = p => /\/events/.test(p) ? { code: 502, body: {} } : of(d)(p), one = await go(of(d), 0); assert.equal(one.told, true)
  const two = await go(deaf, 10); assert.deepEqual([two.told, two.at, two.people], [true, one.at, one.people], 'the reviews are still there'); assert.equal((await go(deaf, 61)).told, false, 'after an hour it is too old'); assert.equal((await go(of(d), 62)).told, true)
  // the last question went to one of the two: who waits for whom is worth more than the list of what happened
  const box = shelf(), last = no => p => no.test(p) ? { code: 403, body: {}, headers: { 'x-ratelimit-remaining': '0' } } : { code: 200, body: of(d)(p), headers: { 'x-ratelimit-remaining': '0' } }, visit_ = (no, min) => look('acme/rocket', { fetch: github(last(no)).fetch, now: NOW + min * M, keep: box }), was = await visit_(/\/events/, 0); assert.deepEqual([was.part, was.told, was.waits.length > 0], [false, false, true])
  const now = await visit_(/\/pulls/, 11); assert.deepEqual([now.part, now.waits], [false, was.waits])
})
test('when GitHub goes on: on the full minute after it, and only when it is because of the sixty', () => {
  const t = Date.parse('2026-05-06T14:23:58Z'), is = o => goesOn(o, NOW); assert.equal(is({ left: 0, resets: t }), Date.parse('2026-05-06T14:24:00Z')); assert.equal(is({ resets: t - 58_000 }), t - 58_000); assert.equal(is({ left: 57, resets: t }), 0, 'it has answers, only this one did not come'); assert.equal(is({ left: 0, resets: NOW - 1 }), 0); assert.equal(is({}), 0)
})
test('commits that came at the same moment: the newest is the one that nobody follows', () => {
  const one = commit('ada', 'One', HOUR), two = commit('ada', 'Two', HOUR), old = commit('ben', 'Before', DAY); line(two, one, old); assert.deepEqual(read({ repo: REPO, commits: [one, two, old], pulls: [], events: [] }, NOW).deeds.map(d => d.title).sort(), ['Before', 'One', 'Two'])
})
test('what it says when it cannot: not public, no questions left and until when, or no answer', async () => {
  const no = async (g, why) => { try { await look('acme/rocket', { fetch: g.fetch ?? g, now: NOW, keep: shelf() }) } catch (e) { assert.equal(e.why, why); return e } assert.fail(`no ${why}`) }
  await no(github(() => ({}), { status: 404 }), 'not-public'); await no(github(() => ({}), { status: 451 }), 'not-public'); await no(github(() => ({}), { status: 403 }), 'not-public'); await no(github(() => ({}), { status: 502 }), 'unreachable'); await no(async () => { throw new TypeError('no line') }, 'unreachable')
  for (const status of [403, 429]) assert.equal((await no(github(() => ({}), { status, left: 0 }), 'used-up')).resets, NOW + 600_000)
  for (const owner of [REPO.owner, user('ada')]) { const none = await look('acme/rocket', { fetch: github(p => /commits/.test(p) ? { code: 409, body: {} } : p === 'repos/acme/rocket' ? { ...REPO, owner } : p.startsWith('search') ? { code: 422, body: {} } : []).fetch, now: NOW, keep: shelf() }); assert.deepEqual(none.people.map(p => p.id), owner.type === 'User' ? ['ada'] : [], 'a repository without a single commit has its owner, but an organization is no person'); const v = await visit(none); right(v.link.feed); v.link.end('gone') }
  // too many questions at once: GitHub says it only in words
  assert.equal((await no(github(() => ({}), { left: 48, status: 403 }), 'not-public')).resets, undefined); assert.equal((await no(github(() => ({ code: 403, body: { message: 'You have exceeded a secondary rate limit. Please wait a few minutes.' } }), { left: 48 }), 'used-up')).resets, 0)
  await no(async () => new Response('<html>a page of a hotel</html>', { status: 200 }), 'unreachable')
})
test('its feed fits the open spec: for a guest, for one of them, and after a build', async () => {
  const data = read(rocket(), NOW); for (const as of [undefined, 'ada', 'nobody-here']) {
    const v = await visit(data, { as }); try {
      right(v.link.feed); assert.equal(v.link.me, 'you'); const me = v.link.person('you'), mine = v.link.feed.waits.filter(w => w.to.includes('you')); if (as === 'ada') { assert.equal(me.name, 'ada'); assert.equal(v.link.feed.people.length, data.people.length); assert.deepEqual(mine.map(w => w.from), ['eve']); assert.equal(v.link.feed.people.find(p => p.name === 'Claude').owner, 'you', 'their agent is still theirs') } else { assert.equal(me.name, 'You'); assert.equal(me.title, 'Guest'); assert.equal(v.link.feed.people.length, data.people.length + 1); assert.deepEqual(mine, []) }
      const f = v.link.feed.flight; assert.equal(f.ready, true, 'the first floor is theirs already'); assert.equal((await v.act('launch', { hall: f.choices[2] })).ok, true); await v.run(16); assert.deepEqual(v.link.feed.flight.built.map(b => b.hall), [f.choices[2]]); right(v.link.feed)
    } finally { v.link.end('gone') }
  }
})
const SAID = /^(?:\d+ (?:merge|commit|review)s? lately|Last (?:merge|commit|review) in \w+ \d{4}|An open pull request|Open pull requests|Asked for a review|Wrote code|Commented|Pushed|Published a release|Opened an issue|Closed an issue|Opened a pull request|Merged for others|Owner|AI agent|Bot|Writes with \S+)$/
test('these people are real: nobody has a rank, loses a point, says or does anything that GitHub does not tell', async () => {
  const data = read(rocket(), NOW), v = await visit(data); try {
    const { feed } = v.link; assert.equal(ranks(feed), false); assert.equal(ranks({ office: { features: {} } }), true, 'every other office says who did most, unless it switched it off'); assert.equal(feed.office.rules.waits.cap, 0); assert.deepEqual(feed.waits.map(w => [w.penalty.now, w.penalty.cap]), [[0, 0]]); for (const [id, s] of Object.entries(feed.scores)) assert.equal('level' in s, id === 'you', id); assert.equal(feed.team.velocity.before, 0); assert.deepEqual(feed.team.velocity.teams, []); assert.ok(!('median_first_answer_seconds' in feed.team.totals) && !('asks' in feed.team.totals))
    assert.equal(joined(feed), false); assert.equal(banter(feed), false); assert.equal(joined({ office: { features: {} } }) && banter({ office: { features: {} } }), true); assert.equal(v.link.has('smack'), false)
    for (const p of feed.people) if (p.id !== 'you') { const q = by(data, p.id); assert.match(p.title, SAID, p.id); const seen = feed.presence[p.id]?.last_active_at; assert.ok(seen ? Date.parse(seen) === Math.floor(q.seen / 1000) * 1000 : !q.seen, `${p.id} was active when GitHub says it`) }
    assert.deepEqual(['ada', 'cleo', 'eve', 'gus', 'finn', 'dora'].map(id => feed.people.find(p => p.id === id).title), ['1 merge lately', '1 merge lately', 'An open pull request', 'Commented', 'An open pull request', 'Last merge in March 2026']); assert.equal(feed.scores.ada.xp, 10); assert.equal(feed.scores.cleo.xp, 8)
    // whatever is said of them is a title from GitHub: of an open pull request of theirs, and nothing else counts as what they work on
    for (const [id, s] of Object.entries(feed.presence)) if (id !== 'you') assert.equal(s.task?.title, data.titles[data.open[id]?.[0]]); assert.equal(feed.presence.eve.task.title, 'A window'); assert.equal(feed.presence.ada.task, undefined)
    const done = v.office.events.find(e => e.id === feed.scores.ada.history[0].event); assert.deepEqual([done.text, done.subject.url], ['Merged Fix the parser', 'https://github.com/acme/rocket/pull/12'], 'and the way to it'); const direct = v.office.events.find(e => e.text === 'Committed Say hello'); assert.equal(direct.score.rule, 'commit'); assert.equal(did('commit', 2), 'commits', 'and it is counted as one, not as a merge'); assert.match(direct.subject.url, /\/acme\/rocket\/commit\/[0-9a-f]{7}$/); assert.equal((await v.act('ping', { person: 'ada' })).ok, false, 'nobody can be pinged: they are not here'); assert.ok(!feed.people.some(p => p.avatar.worn.outfit === 'king'), 'no crown'); const before = v.office.events.length; await v.run(3 * 60); assert.equal(v.office.events.length, before, 'nothing happens by itself')
  } finally { v.link.end('gone') }
})
test('the floors say when, and never who counts more. A small repository is one floor with its name', async () => {
  let v = await visit(read(rocket(), NOW)); assert.deepEqual(floors(v.link.feed), ['rocket']); v.link.end('gone')
  const names = n => Array.from({ length: n }, (_, i) => `p${i}`), week = names(8).map((n, i) => commit(n, `Work ${i} (#${100 + i})`, (i + 1) * 5 * HOUR)), before = names(6).map((n, i) => commit(`old${i}`, `Old ${i} (#${50 + i})`, (20 + i) * DAY)), bots = names(5).map((n, i) => commit(`bot${i}[bot]`, `Bump ${i} (#${30 + i})`, (60 + i) * DAY, { type: 'Bot' })), door = names(7).map((n, i) => pull(200 + i, `new${i}`, `Try ${i}`, i * DAY, { author_association: i % 2 ? 'NONE' : 'FIRST_TIME_CONTRIBUTOR' })), guests = names(4).map((n, i) => pull(220 + i, `back${i}`, `Again ${i}`, (9 + i) * DAY, { author_association: 'CONTRIBUTOR' })), staff = names(4).map((n, i) => pull(230 + i, `own${i}`, `Plan ${i}`, (9 + i) * DAY, { author_association: 'MEMBER' }))
  const data = read({ repo: REPO, commits: line(...week, ...before, ...bots), pulls: [...door, ...guests, ...staff, pull(300, 'p1', 'Look at it', DAY, { requested_reviewers: [user('zoe')], author_association: 'NONE' })], events: [] }, NOW); v = await visit(data); const { feed } = v.link; assert.deepEqual(floors(feed), ['Machine room', 'First pull request', 'Active earlier', 'Recently active']); right(feed); const plan = planOf(feed), sits = id => plan.floors.find(f => f.seats?.some(s => (s?.id ?? s) === id))?.name; assert.equal(plan.floors.length, 4); const on = id => feed.people.find(p => p.id === id).wing; assert.deepEqual([on('new0'), on('new1'), on('back0'), on('own0'), on('p1'), on('p0'), on('old0')], ['door', 'door', 'before', 'before', 'week', 'week', 'before'], 'at the door is only whose first one is open')
  assert.equal(sits('zoe') ?? 'Recently active', 'Recently active', 'whoever is asked for a review is needed this week'); assert.equal(feed.people.find(p => p.id === 'zoe').title, 'Has a review to do'); assert.equal(feed.flight.goal <= feed.flight.fuel, true); assert.equal(feed.scores['bot0[bot]']?.xp ?? 0, 0, 'a bot earns nothing'); v.link.end('gone')
})
test('nobody types whose last work is more than a week old, and in a repository that sleeps nobody does: they have a break', async () => {
  const data = read({ repo: REPO, commits: line(commit('ada', 'New (#9)', 5 * DAY), commit('ben', 'Old (#8)', 9 * DAY), commit('cleo', 'Older (#7)', 400 * DAY)), pulls: [], events: [] }, NOW), v = await visit(data), is = id => v.link.feed.presence[id].state; assert.deepEqual([is('ada'), is('ben'), is('cleo')], ['working', 'around', 'around']); v.link.end('gone')
  const asleep = await visit(read({ repo: REPO, commits: line(...['ada', 'ben', 'cleo', 'dora', 'eve', 'finn', 'gus', 'hana', 'ivo', 'june'].map((n, i) => commit(n, `Do (#${i + 1})`, (300 + i * 20) * DAY))), pulls: [], events: [] }, NOW)), states = Object.entries(asleep.link.feed.presence).filter(([id]) => id !== 'you').map(([, p]) => p.state); assert.deepEqual([...new Set(states)], ['around']); assert.ok(asleep.link.feed.people.every(p => p.id === 'you' || /^Last merge in \w+ 202\d$/.test(p.title)), 'three years ago is not lately'); right(asleep.link.feed); asleep.link.end('gone')
})
// what the screens say of them: the list, everybody's card, the floors, the week, and who waits. Nothing that only this office could know
const NOT_KNOWN = /\b(?:here now|there now|right now|(?:is|are) (?:not )?here|at work|works? on|working|around|away|offline|asleep|last seen|since|late|costs?|place \d|podium|no points yet|your answer|they go back)\b/i
test('the screens say of real people only what GitHub says, and every title leads there', async () => {
  const free = paper('house'); speak('en'); try {
    for (const as of [undefined, 'ada', 'eve']) {
      const v = await visit(read(rocket(), NOW), { as }); try {
      const { link } = v, waits = new Waits(link), s = { link, folk: new Folk(link), office: { waits, stage: { plan: planOf(link.feed) }, where: { floor: 0 }, go() {} }, stack: [], drafts: {}, sound() {}, soon() {}, redraw() {}, shut() {}, canSeeAll: true, settings: { did: () => false }, moments: { check() {} } }; waits.join(); const card = new WaitCard(s); s.waitCard = card
      const drawn = { steps: new Steps(s).draw(), people: new People(s).draw(), floors: new Places(s).draw(), week: new World(s, { tab: 'week' }).draw(), waits: asked({ s }), ...Object.fromEntries(link.feed.people.filter(p => p.id !== 'you').map(p => [p.id, new Person(s, { id: p.id }).draw()])) }
      for (const w of [...waits.mine, ...waits.asked]) { card.id = w.id; card.asks = waits.asked.includes(w); card.draw(); drawn[`wait ${w.id}`] = [...card.el.childNodes] }
      for (const [what, l] of Object.entries(drawn)) { const text = says(l); assert.doesNotMatch(text.replace('is not in here: this is only a look from outside. In an office of your own, your robot walks over and taps their shoulder.', ''), NOT_KNOWN, `${what}: ${text}`); assert.equal(all(l, 'span.state').length + all(l, 'i.pulse').length, 0, `${what} has no mark for who is here`) }
      const links = [...new Set(Object.values(drawn).flatMap(l => all(l, 'a')).map(a => a.getAttribute('href') ?? a.href))].filter(h => /github/.test(h ?? '')); assert.ok(links.length > 2, String(links)); for (const h of links) assert.match(h, /^https:\/\/github\.com\/acme\/rocket\/(?:pull\/\d+|commit\/[0-9a-f]+)$/)
      if (as === 'ada') { assert.match(says(drawn[`wait ${waits.mine[0].id}`]), /^eve waits for you A review · opened .* Open it Answer it there\./); assert.equal(waits.asked.length, 0) } if (as === 'eve') assert.match(says(drawn[`wait ${waits.asked[0].id}`]), /^You wait for ada For a review · opened .* Open it ada is not in here/)
      if (!as) { assert.match(says(drawn.eve), /An open pull request .*Open pull request: A window/); assert.match(says(drawn.week), /ada 1 merge \+5/); assert.match(says(drawn.gus), /Commented .*Last active 4 h ago .*Nothing finished lately\./); assert.match(says(drawn.steps), /Meet \w+ See what they did lately/); assert.doesNotMatch(says(drawn['claude@ada']), /nothing/i, 'GitHub has no list of what a helper did') }
    } finally { v.link.end('gone') } }
  } finally { free() }
})
test('a bot is called a bot, and an AI agent an AI agent', async () => {
  const ai = { kind: 'agent', owner: 'ada', title: 'Writes with ada' }, bot = { kind: 'agent', title: 'Bot' }; assert.deepEqual([chipOf(ai), chipOf(bot), chipOf({ kind: 'human', title: 'Bot' }), chipOf({ kind: 'agent' }), chipOf(undefined)], ['AI', 'BOT', null, 'AI', null]); assert.deepEqual([agentsAre([ai]), agentsAre([bot, bot]), agentsAre([ai, bot]), agentsAre([])], ['AI agents', 'Bots', 'AI and bots', 'AI agents'])
  const ada = { kind: 'human' }; assert.deepEqual([[], [ada], [ada, ada, bot], [bot], [bot, bot], [ai], [ai, ai], [ai, bot]].map(l => crowd(l).join(' ')), ['0 people', '1 person', '2 people', '1 bot', '2 bots', '1 AI agent', '2 AI agents', '2 AI and bots'], 'on a floor where nobody is there are still bots')
  const v = await visit(read(rocket(), NOW)), l = v.link.feed.people.filter(p => p.kind === 'agent'); assert.ok(l.length > 0); for (const p of l) assert.equal(chipOf(p), p.owner ? 'AI' : 'BOT', p.id); v.link.end('gone')
  const d = read({ repo: REPO, commits: line(commit('Copilot', 'Try (#3)', HOUR, { type: 'Bot' }), commit('ada', 'Do (#2)', 2 * HOUR)), pulls: [], events: [event('PushEvent', 'acme-release-bot', HOUR)] }, NOW), w = await visit(d); assert.deepEqual(['copilot', 'acme-release-bot'].map(id => chipOf(w.link.person(id))), ['AI', 'BOT']); w.link.end('gone')
})
test('one person, only bots, a very large one, and names that try something', async () => {
  const lone = read({ repo: { ...REPO, owner: user('ada') }, commits: line(commit('ada', 'One', DAY)), pulls: [], events: [] }, NOW), v1 = await visit(lone); right(v1.link.feed); assert.equal(v1.link.feed.people.length, 2); assert.equal(v1.link.feed.flight.ready, true); assert.equal((await v1.act('launch', { hall: v1.link.feed.flight.choices[0] })).ok, true); await v1.run(16); right(v1.link.feed); v1.link.end('gone')
  const bots = read({ repo: REPO, commits: line(commit('renovate[bot]', 'Bump (#1)', DAY, { type: 'Bot' })), pulls: [], events: [] }, NOW), v2 = await visit(bots); right(v2.link.feed); assert.equal(v2.link.feed.flight.ready, false, 'bots fill no bar'); v2.link.end('gone')
  const many = read({ repo: REPO, commits: line(...Array.from({ length: 100 }, (_, i) => commit(`c${i}`, `Do ${i} (#${i + 1})\n\nCo-authored-by: Claude <noreply@anthropic.com>`, i * 3 * HOUR))), pulls: Array.from({ length: 20 }, (_, i) => pull(500 + i, `n${i}`, `Try ${i}`, i * DAY, { requested_reviewers: [user(`r${i}`), user(`r${i + 1}`), user(`r${i + 2}`), user(`r${i + 3}`)] })), events: Array.from({ length: 200 }, (_, i) => event('IssuesEvent', `e${i}`, i * HOUR, { action: 'opened' })) }, NOW)
  assert.equal(many.people.filter(p => !p.owner).length, 60); assert.ok(many.people.length <= 74); assert.equal(many.waits.length, 12); for (const w of many.waits) for (const id of [w.from, ...w.to]) assert.ok(by(many, id), `${id} is there`); const v3 = await visit(many); right(v3.link.feed); assert.ok(JSON.stringify(v3.link.feed).length < 500_000); v3.link.end('gone')
  const odd = read({ repo: { ...REPO, description: '\u202Eevil\u0000 <img src=x>' }, commits: line(commit('ada', `${'long '.repeat(80)}(#1)`, DAY), commit('ada', '', 2 * DAY), commit(null, 'By nobody', 3 * DAY), { sha: sha(), commit: null, author: null, parents: null }), pulls: [pull(2, 'eve', '\u202Etxt.exe\u200B', DAY)], events: [{ type: 'PushEvent' }, event('PullRequestReviewEvent', 'ada', HOUR, { pull_request: { number: 2 } }), event('PushEvent', 'ada', -DAY)] }, NOW)
  assert.equal(odd.about, 'evil <img src=x>'); assert.equal(odd.titles[odd.open.eve[0]], 'txt.exe'); assert.ok(odd.deeds.every(d => d.title.length <= 110 && d.at <= NOW)); assert.ok(by(odd, 'ada').last <= NOW, 'nothing comes from tomorrow'); const v4 = await visit(odd); right(v4.link.feed); v4.link.end('gone')
})
test('while somebody looks, it asks for news every four minutes: a review ends a wait, and a merge fills the bar. Once', async () => {
  const v = await visit(read(rocket(), NOW)); try {
    const M = 60_000, old = { id: 'm#12', kind: 'merged', by: 'ada', at: NOW - 2 * HOUR + 90_000, title: '', ref: '#12' }, look_ = { id: 'r1', kind: 'approved', by: 'ada', at: NOW + 7 * M, title: '', ref: '#14' }, fresh = [[old], [old, look_], [old, look_, { id: 'm#14', kind: 'merged', by: 'eve', at: NOW + 11 * M, title: '', ref: '#14' }, { id: 'm#99', kind: 'merged', by: 'ben', at: NOW + 11 * M, title: '', ref: '#99' }]]; let asked = 0, left = 40, fails = null; v.office.asks_ = async name => { assert.equal(name, 'acme/rocket'); asked++; if (fails) throw fails; return { deeds: fresh[Math.min(asked, 3) - 1], left, resets: NOW + 60 * M } }
    const { fuel } = v.link.feed.flight, was = v.link.feed.scores.ada.xp; await v.run(241); assert.equal(asked, 1); assert.equal(v.link.feed.scores.ada.xp, was, 'GitHub tells of a merge a minute later than its commit: it is the same one'); assert.equal(v.link.feed.waits.length, 1); await v.run(240); assert.equal(v.link.feed.waits.length, 0, 'the review came'); assert.equal(v.link.feed.scores.ada.xp, was + 4); assert.equal(v.link.feed.presence.ada.last_active_at, iso(NOW + 7 * M).replace('.000Z', 'Z')); await v.run(240); assert.equal(v.link.feed.scores.eve.xp, 5); assert.equal(v.link.feed.flight.fuel, fuel + 14)
    assert.deepEqual(v.office.events.slice(-3).map(e => [e.actor, e.text]), [['ada', 'Approved A window'], ['eve', 'Merged A window'], ['ben', 'Merged Pull request #99']], 'what GitHub does not say in its list, the page knows from before'); assert.equal(v.link.feed.presence.eve.task, undefined, 'it is not open any more'); assert.deepEqual(['ada', 'eve', 'ben'].map(id => v.link.person(id).title), ['1 merge lately', '1 merge lately', '2 merges lately']); right(v.link.feed)
    // no answer once: it goes on. No questions left: it waits until there are new ones
    fails = Object.assign(new Error('no line'), { why: 'unreachable' }); await v.run(240); assert.equal(asked, 4); fails = null; left = 11; await v.run(590); assert.equal(asked, 4, 'after a quarter of an hour it asks every ten minutes'); await v.run(10); assert.equal(asked, 5); await v.run(30 * 60); assert.equal(asked, 5, 'the last questions of the hour are for opening another one'); left = 58; await v.run(5 * 60); assert.equal(asked, 6); await v.run(600); assert.equal(asked, 7)
  } finally { v.link.end('gone') }
})
test('any review is an answer, also one that only comments. But not one from before they were asked again', async () => {
  const d = rocket(), v = await visit({ ...read(d, NOW), at: NOW - 3 * 60_000 }), waits = () => v.link.feed.waits.map(w => [w.from, w.to]), xp = () => v.link.feed.scores.ada.xp; let l = d.events, asked = 0; v.office.asks_ = name => { asked++; return news(name, { fetch: github(() => l).fetch }) }; try {
    const was = xp(); await v.run(3); assert.equal(asked, 1, 'answers that were kept: it asks at once'); assert.deepEqual(waits(), [['eve', ['ada']]], 'Ada commented yesterday, and then she was asked again')
    l = [review('ada', 14, 'commented', -60_000), ...l]; await v.run(240); assert.deepEqual([asked, waits(), xp()], [2, [], was], 'a comment is no work that counts'); assert.equal(v.link.feed.presence.ada.last_active_at, '2026-05-06T12:01:00Z'); right(v.link.feed)
  } finally { v.link.end('gone') }
})
test('an open page goes on: what is closed is nobody\'s open pull request any more, and whoever comments or sets a label was here, too', async () => {
  const d = rocket(), M = 60_000, z = t => iso(t).replace('.000Z', 'Z'); d.pulls.push(pull(16, 'hana', 'A door', DAY), pull(15, 'hana', 'A roof', 3 * DAY)); d.events.push(happened('hana', 15, 'opened', 3 * DAY)); const v = await visit(read(d, NOW)), is = id => [v.link.person(id).title, v.link.feed.presence[id].task?.title], last = id => v.link.feed.presence[id].last_active_at; let l = d.events; v.office.asks_ = name => news(name, { fetch: github(() => l).fetch }); try {
    assert.deepEqual(is('hana'), ['Open pull requests', 'A door']); l = [happened('ben', 16, 'closed', -M), ...l]; await v.run(241); assert.deepEqual(is('hana'), ['An open pull request', 'A roof']); assert.equal(last('ben'), z(NOW + M)); l = [happened('ben', 15, 'closed', -5 * M), ...l]; await v.run(240); assert.deepEqual(is('hana'), ['Opened a pull request', undefined]); assert.equal(v.link.feed.waits.length, 1)
    assert.deepEqual([last('dora'), v.link.feed.presence.dora.state], [undefined, 'around']); l = [event('IssueCommentEvent', 'dora', -9 * M, { action: 'created' }), happened('gus', 14, 'labeled', -10 * M), happened('eve', 14, 'merged', -11 * M), ...l]; const eve = last('eve'); await v.run(240); assert.deepEqual([last('dora'), v.link.feed.presence.dora.state, last('gus'), last('eve')], [z(NOW + 9 * M), 'working', z(NOW + 10 * M), eve]); assert.deepEqual(is('eve'), ['1 merge lately', undefined])
    // the clock of this visitor is slow: nobody was here tomorrow
    l = [review('ben', 14, 'approved', -DAY), ...l]; await v.run(240); assert.ok(Date.parse(last('ben')) <= NOW + 17 * M); right(v.link.feed)
  } finally { v.link.end('gone') }
})
test('when the list of what happened did not come at first, what it has from before is no news', async () => {
  const d = rocket(), v = await visit({ ...read({ ...d, events: undefined }, NOW), at: NOW }), all = () => [v.link.feed.waits.map(w => w.to), v.link.feed.scores.ben.xp, v.link.feed.scores.ada.xp], was = all(); let l = d.events; v.office.asks_ = name => news(name, { fetch: github(() => l).fetch }); try {
    assert.deepEqual(was[0], [['ada']]); await v.run(241); assert.deepEqual(all(), was); l = [review('ada', 14, 'approved', -5 * 60_000), ...l]; await v.run(240); assert.deepEqual(all(), [[], was[1], was[2] + 4])
  } finally { v.link.end('gone') }
})
test('a page that opens again with few questions left keeps them for another repository', async () => {
  const M = 60_000, v = await visit({ ...read(rocket(), NOW), at: NOW - 3 * M, left: 11, resets: NOW + 20 * M }); let asked = 0; v.office.asks_ = async () => { asked++; return { deeds: [], left: 59, resets: NOW + 80 * M } }; try { await v.run(20 * 60); assert.equal(asked, 0); await v.run(10); assert.equal(asked, 1); await v.run(600); assert.equal(asked, 2) } finally { v.link.end('gone') }
})
test('somebody who has not done anything for a day has a break, also while one looks. A closed pull request keeps nobody waiting', async () => {
  const d = rocket(); d.pulls.push(pull(15, 'hana', 'A door', 3 * DAY, { requested_reviewers: [user('ben'), user('ada')], author_association: 'NONE' })); const v = await visit(read(d, NOW)), is = id => v.link.feed.presence[id].state; try {
    const all = [[], [{ id: 'r7', kind: 'approved', by: 'ben', at: NOW + 20 * HOUR, title: '', ref: '#15' }]]; let asked = 0, over = []; v.office.asks_ = async () => ({ deeds: all[asked++] ?? [], over, left: 40, resets: 0 }); assert.equal(is('gus'), 'working'); assert.deepEqual(v.link.feed.waits.map(w => [w.from, w.to]), [['eve', ['ada']], ['hana', ['ben', 'ada']]])
    await v.run(8 * 60 + 2); assert.deepEqual(v.link.feed.waits.map(w => [w.from, w.to]), [['eve', ['ada']], ['hana', ['ada']]], 'Ben has answered, Ada is still asked'); over = ['#15']; await v.run(240); assert.deepEqual(v.link.feed.waits.map(w => w.from), ['eve']); await v.run(9 * 24 * 3600); assert.equal(is('gus'), 'around'); right(v.link.feed)
  } finally { v.link.end('gone') }
})
test('news: what happened last, with one question. A review that was written again is no second one', async () => {
  const again = review('ben', 14, 'approved', 0.5 * HOUR, { action: 'updated' }), g = github(() => [again, happened('gus', 16, 'reopened', 0), review('ben', 14, 'approved', HOUR), happened('gus', 16, 'closed', 2 * HOUR), happened('eve', 14, 'merged', 3 * HOUR), happened('eve', 15, 'closed', 4 * HOUR), event('PullRequestEvent', 'ada', 5 * HOUR, { action: 'closed', number: 13, pull_request: { number: 13, merged: true, title: 'As before', user: user('finn') } })]), { deeds: l, over, seen, left } = await news('acme/rocket', { fetch: g.fetch }); assert.deepEqual(g.asked, ['repos/acme/rocket/events?per_page=100'], 'in a very busy one fifty do not cover ten minutes'); assert.equal(left, 50)
  assert.deepEqual(l.map(d => [d.kind, d.by, d.ref, d.title]), [['merged', 'finn', '#13', 'As before'], ['merged', 'eve', '#14', ''], ['approved', 'ben', '#14', '']], 'the oldest first'); assert.deepEqual(over.sort(), ['#13', '#14', '#15'], 'what was opened again is not over'); assert.deepEqual(seen.map(([id, at]) => [id, (NOW - at) / HOUR]), [['ben', 0.5], ['gus', 0], ['ben', 1], ['gus', 2], ['eve', 4], ['ada', 5]], 'of a merge GitHub names somebody else')
})
test('its page: it may ask GitHub and nobody else, it is in no search engine, and it says that these people are real', () => {
  const html = page(HTML, { repo: true, files: '/tower/abc/', url: 'https://example.com/repo/' }), policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1]; assert.match(policy, /connect-src 'self' https:\/\/api\.github\.com;/); assert.equal(policy.split('https:').length, 2); assert.ok(html.includes('src="/tower/abc/demo/repo.js"') && existsSync(at('../demo/repo.js'))); assert.ok(html.includes('content="noindex"'))
  assert.match(html, /<title>This repository, as an office<\/title>/); assert.match(html, /These people are real\./); assert.doesNotMatch(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ''), /made up|made-up|\bdemo:|a demo/i); for (const id of ['repo-first', 'repo-first-no', 'repo-next', 'repo-next-no', 'repo-part', 'repo-me', 'madeup', 'madeup-card', 'madeup-what']) assert.equal(html.split(`id="${id}"`).length, 2, id); assert.match(html, /<label for="repo-first">/); assert.ok(!page(HTML).includes('api.github.com') && !page(HTML).includes('repo-first'), 'the demo asks nobody')
})
