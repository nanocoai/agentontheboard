// SPDX-License-Identifier: Apache-2.0
// A public repository, as people and their work: what GitHub shows to everybody, asked by this browser itself, without a sign-in.
//
//   repoIn('https://github.com/acme/rocket/pulls')  'acme/rocket'        from a word, an address, or the path of this page
//   await look('acme/rocket')                       { name, about, people, deeds, waits, open, titles, known, at, left, resets }
//     people  [{ id, name, agent, ai, owner, core, door, wrote, code, open, asked, did, last, seen }]      id: the login in small letters
//       ai: an AI agent, no other bot. owner: whose helper it is. core: they belong to the project. door: here with an open pull request, the first one
//       wrote: merges and commits. code: wrote a commit. asked: when the newest pull request was opened that they are asked to review
//       did: what else they did here ('Commented'). last: when something of theirs happened
//       seen: when they did something here themselves, and only where GitHub's list shows that nothing came after it
//     deeds   [{ id, kind, by, at, title, ref, direct }]   oldest first      kind: merged, approved, changes_requested. direct: a commit, no pull request
//     waits   [{ id, from, to, since, title, ref }]        an open pull request, and who was asked to review it. since: when it was opened
//     open    { ada: 'Fix the parser' }                    of everybody the open pull request that moved last
//     titles  { '#12': 'Fix the parser' }                  known: ['m#12', …]      what these answers told already
//   await news('acme/rocket')                       { deeds, over, left, resets }   what happened last, the oldest first: one question more. over: ['#12', …], pull requests that are closed now
//                                                   among the deeds: commented, a review without a yes or a no. It is no work that counts, but it is an answer
//
// Whose work a merge is, GitHub's search knows: it has the author of every merged pull request. A commit does not say it: a merge has the name
// of whoever pressed the button. What we cannot find out belongs to nobody here.
//
// Four questions for a repository, and one for the search, which GitHub counts apart. It answers sixty an hour to one address that has not
// signed in, and says each time how many are left. So the answers stay in this tab: for four minutes, and for an hour when only a few
// questions are left, or when GitHub does not answer. Only the commits have to come: without the others the office opens, too, with fewer
// people in it.
const API = 'https://api.github.com/', HOUR = 3_600_000, DAY = 24 * HOUR, KEY = 'aob.repo ', MOST = 60, SLOW = 5000, FRESH = 240_000, FEW = 20
export class Closed extends Error { constructor(why, more = {}) { super(why); Object.assign(this, { why }, more) } }

const OWNER = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i, REPO = /^[\w.-]{1,100}$/
/** 'owner/repo' from what somebody typed or pasted; null when there is none in it. */
export function repoIn(text) {
  let t = String(text ?? '').trim().replace(/^git@github\.com:/i, '').replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^\/+/, ''); if (/^https?:/i.test(t)) return null
  t = t.split(/[?#]/)[0]; const [owner, repo = ''] = t.split('/'), name = repo.replace(/\.git$/i, ''); return OWNER.test(owner) && REPO.test(name) && !/^\.+$/.test(name) ? `${owner}/${name}` : null
}

/** Where that repository is an office: at its own address, and at the page's for an owner who is called like one of our folders (site/build.mjs). */
export const wayTo = name => /^(?:house|tower|clubs|padel|soccer|repo|start|media)\//i.test(name) ? `/repo/?repo=${name}` : `/${name}`

// ---- asking
async function ask(path, fetch) {
  let r; try { r = await fetch(API + path, { headers: { accept: 'application/vnd.github+json' }, credentials: 'omit', referrerPolicy: 'no-referrer' }) } catch { throw new Closed('unreachable') }
  const left = Number(r.headers.get('x-ratelimit-remaining') ?? 1), resets = Number(r.headers.get('x-ratelimit-reset') ?? 0) * 1000
  // (too many questions at once: then it says so only in words)
  if (r.status === 403 || r.status === 429) throw left === 0 || r.status === 429 || r.headers.has('retry-after') || /rate limit/i.test(await r.text().catch(() => '')) ? new Closed('used-up', { resets: left === 0 ? resets : 0 }) : new Closed('not-public')
  if (r.status === 404 || r.status === 451) throw new Closed('not-public'); if (r.status === 409) return { body: [], left, resets } /* (a repository without a single commit) */; if (!r.ok) throw new Closed('unreachable')
  try { return { body: await r.json(), left, resets } } catch { throw new Closed('unreachable') }
}
const soon = (answer, ms) => new Promise(done => { const t = setTimeout(done, ms, null); answer.then(a => { clearTimeout(t); done(a) }) }), list = a => Array.isArray(a) ? a.filter(Boolean) : []
/** Everything that the office needs of a repository. now: the visitor's clock, for tests. slow: how long (ms) it waits for the search. */
export async function look(name, { fetch = globalThis.fetch.bind(globalThis), now = Date.now(), keep = box(), slow = SLOW } = {}) {
  const key = KEY + name.toLowerCase(), had = keep.read(key), old = had ? now - had.at : Infinity; if (old < (had?.left < FEW && now < had.resets ? HOUR : FRESH)) return had
  const or = p => p.catch(() => null), of = path => ask(`repos/${name}${path}`, fetch)
  const about = or(of('')), find = n => ask(`search/issues?q=repo:${n}+is:pr+is:merged&sort=updated&order=desc&per_page=100`, fetch)
  // (the search does not know a repository by the name that it had before)
  const merged = or(find(name).catch(async e => { const is = (await about)?.body?.full_name; if (!is || is.toLowerCase() === name.toLowerCase()) throw e; return find(is) }))
  const [commits, repo, pulls, events, found] = await Promise.all([of('/commits?per_page=100').catch(e => { if (old < HOUR && e.why !== 'not-public') return null; throw e }), about, or(of('/pulls?state=open&sort=updated&direction=desc&per_page=20')), or(of('/events?per_page=100')), soon(merged, slow)]), got = [commits, repo, pulls, events]; if (!commits) return had // (no answer now: the ones from before are better than none)
  const all = { at: now, ...read({ repo: repo?.body ?? { full_name: name }, commits: commits.body, pulls: pulls?.body, events: events?.body, merged: found?.body?.items }, now), left: Math.min(...got.map(a => a?.left ?? 0)), resets: commits.resets }; if (got.every(Boolean)) keep.write(key, all); return all
}
/** What happened last: merged pull requests and reviews, the oldest first. The office knows which of them are new. */
export async function news(name, { fetch = globalThis.fetch.bind(globalThis) } = {}) {
  const { body, left, resets } = await ask(`repos/${name}/events?per_page=50`, fetch), l = list(body), last = new Map(); for (const { type, payload: p } of l) if (type === 'PullRequestEvent' && ['opened', 'reopened', 'closed', 'merged'].includes(p?.action) && !last.has(p.number)) last.set(p.number, p.action)
  return { deeds: [...heard(l), ...remarks(l)].sort((a, b) => a.at - b.at), over: [...last].filter(([, a]) => a === 'closed' || a === 'merged').map(([n]) => `#${n}`), left, resets }
}
// (a browser that keeps nothing asks again)
const box = () => ({ read: k => { try { return JSON.parse(sessionStorage.getItem(k) ?? 'null') } catch { return null } }, write: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)) } catch { /* then the next visit asks again */ } } })

// ---- reading
const text = (s, most = 110) => { const t = String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > most ? `${t.slice(0, most - 1).trimEnd()}…` : t }
const idOf = login => login.toLowerCase(), plain = login => login.replace(/\[bot\]$/i, ''), isBot = u => u?.type === 'Bot' || /\[bot\]$|-(?:ro)?bot$|^(?:copilot|copilot-swe-agent|cursoragent|bors|rustbot|googlebot)$/i.test(u?.login ?? '')
// The AI agents that sign a commit together with somebody: "Co-authored-by: Claude <noreply@anthropic.com>". Name and address have to say it both: there are people called Claude, Devin and Jules
const HELPERS = [[/\bclaude\b/i, 'Claude'], [/\bcopilot\b/i, 'Copilot'], [/\bcodex\b/i, 'Codex'], [/\bcursor(?:agent)?\b/i, 'Cursor'], [/\bdevin\b/i, 'Devin'], [/\bgemini\b/i, 'Gemini'], [/\bjules\b/i, 'Jules'], [/\baider\b/i, 'Aider'], [/\bamp\b/i, 'Amp'], [/\bwindsurf\b/i, 'Windsurf'], [/\bopencode\b/i, 'OpenCode']]
const MACHINE = /^(?:(?:no-?reply|claude|codex|cursoragent|agent|bot|amp|aider|opencode|windsurf)@(?:anthropic\.com|openai\.com|cursor\.com|devin\.ai|cognition\.ai|ampcode\.com|aider\.chat|opencode\.ai|windsurf\.com|codeium\.com)|(?:gemini|jules)[\w-]*@google\.com|copilot@github\.com|(?:\d+\+)?(?:copilot|[\w-]+\[bot\])@users\.noreply\.github\.com)$/i
const helperIn = name => HELPERS.find(([sign]) => sign.test(name))?.[1], helpersOf = message => [...new Set([...message.matchAll(/^co-authored-by:([^<\n]*)<([^>\n]*)>/gim)].map(([, who, mail]) => MACHINE.test(mail.trim()) && helperIn(who)).filter(Boolean))]
// A commit of the main line. "Fix it (#12)" is a pull request, and so is "Merge pull request #12 from ada/fix". fork: whose copy it came from
const MERGE = /^(?:Merge pull request|(?:Auto|Rollup) merge of|Merge) #(\d+)\b(?:(?: from| -) ([^/:\s]+)[/:])?/i
function step(c) { const [first, , third = ''] = String(c.commit?.message ?? '').split('\n'), m = MERGE.exec(first), s = m ? null : /\(#(\d+)\)\s*$/.exec(first); return { c, n: (m ?? s)?.[1], fork: m?.[2], two: !!m || c.parents?.length > 1, at: Date.parse(c.commit?.committer?.date ?? c.commit?.author?.date), says: m ? third : s ? first.slice(0, s.index) : first } }
// What arrived one by one: from the newest commit back, always along the first parent. A merge with a number is one pull request, and what came with it is inside it. One without a number only brings two lines together
function arrived(commits, by) { const out = [], seen = new Set(), next = [commits[0]]; while (next.length) { const c = next.pop(); if (!c || seen.has(c.sha)) continue; seen.add(c.sha); const s = step(c); out.push(s); next.push(...(c.parents ?? []).slice(0, s.n ? 1 : 9).map(p => by.get(p?.sha))) } return out }
// Reviews and merges, from the list of what happened. (In a "merged" the actor is whose pull request it was, not whoever pressed the button. A review that is written again is no second one)
const REVIEWS = ['approved', 'changes_requested']
function heard(events) {
  const out = []; for (const e of events) {
    const p = e.payload ?? {}, pull = p.pull_request, who = e.actor?.login, n = pull?.number ?? p.number; if (!who || !n) continue; const ref = `#${n}`, at = Date.parse(e.created_at), title = text(pull?.title)
    if (e.type === 'PullRequestReviewEvent' && (p.action ?? 'created') === 'created' && REVIEWS.includes(p.review?.state)) out.push({ id: `r${e.id}`, kind: p.review.state, by: idOf(who), login: who, at, title, ref })
    else if (e.type === 'PullRequestEvent' && (p.action === 'merged' || p.action === 'closed' && pull?.merged)) { const login = pull?.user?.login ?? who; out.push({ id: `m${ref}`, kind: 'merged', by: idOf(login), login, at, title, ref }) }
  } return out
}
const remarks = events => events.filter(e => e.type === 'PullRequestReviewEvent' && (e.payload?.action ?? 'created') === 'created' && e.actor?.login && e.payload.pull_request?.number && !REVIEWS.includes(e.payload.review?.state)).map(e => ({ id: `r${e.id}`, kind: 'commented', by: idOf(e.actor.login), at: Date.parse(e.created_at), title: '', ref: `#${e.payload.pull_request.number}` }))
// What else one can do here. A label or a new title is no reason to have a desk
const DID = { 'IssueCommentEvent created': 'Commented', 'PullRequestReviewCommentEvent created': 'Commented', 'CommitCommentEvent created': 'Commented', 'PullRequestReviewEvent created': 'Commented', PushEvent: 'Pushed', CreateEvent: 'Pushed', 'ReleaseEvent published': 'Published a release', 'IssuesEvent opened': 'Opened an issue', 'IssuesEvent closed': 'Closed an issue', 'PullRequestEvent opened': 'Opened a pull request' }
const CORE = ['OWNER', 'MEMBER', 'COLLABORATOR'], MAY_PUSH = ['PushEvent', 'CreateEvent', 'ReleaseEvent']
export function read({ repo, ...answers }, now) {
  const [commits, pulls, events, merged] = [answers.commits, answers.pulls, answers.events, answers.merged].map(list), people = new Map(), titles = new Map(), deeds = new Map(), own = idOf(repo.owner?.login ?? String(repo.full_name).split('/')[0]), lately = heard(events)
  // somebody is in it. at: when something of theirs happened. does: they did it themselves. (An organization is nobody, and "ghost" is whoever has left GitHub)
  const meet = (u, at = 0) => { if (!u?.login || u.type === 'Organization' || u.login === 'ghost') return null; const id = idOf(u.login), p = people.get(id) ?? { id, name: plain(u.login), agent: false, ai: false, owner: null, core: false, door: false, wrote: 0, code: false, open: 0, asked: 0, did: null, last: 0, seen: 0 }; people.set(id, p); if (isBot(u)) { p.agent = true; p.ai = !!helperIn(u.login) } if (at > p.last && at <= now) p.last = at; return p }
  const does = (u, at) => { const p = meet(u, at); if (p && at > p.seen && at <= now) p.seen = at; return p }
  const deed = (p, kind, ref, at, title, more = {}) => { const d = { id: `m${ref}`, kind, by: p.id, at, title: title || `Pull request ${ref}`, ref, direct: false, ...more }; deeds.set(more.id ?? ref, d); if (kind === 'merged') p.wrote++; return d }
  const by = new Map(commits.map(c => [c.sha, c])), line = arrived(commits, by), main = new Set(line.map(s => s.c.sha)), from = Math.min(now - 30 * DAY, ...line.map(s => s.at).filter(Number.isFinite))
  // whose the merged ones are: of the last thirty days, and as far back as the commits go
  for (const p of pulls) titles.set(`#${p.number}`, text(p.title))
  for (const m of merged) { const at = Date.parse(m.pull_request?.merged_at ?? ''), ref = `#${m.number}`; titles.set(ref, text(m.title)); const p = at >= from && at <= now ? meet(m.user, at) : null; if (!p) continue; if (CORE.includes(m.author_association)) p.core = true; deed(p, 'merged', ref, at, titles.get(ref)) }
  // what a merge brought, along the branch's own line. (A branch that was brought up to date has a merge in it, too.) whole: nothing of it is older than these commits
  const inside = c => { const l = []; for (let q = by.get(c.parents?.[1]?.sha); q && !main.has(q.sha) && l.length < 100; q = by.get(q.parents?.[0]?.sha)) { if (!(q.parents?.length > 1)) l.push(q); l.whole = !q.parents?.length || by.has(q.parents[0].sha) } return l }
  // Whose a merge is that the search did not name: GitHub's list of what happened says it, or the branch, or whose copy it came from (that can be a company's: only somebody who did something here, too)
  const told = new Map(lately.filter(d => d.kind === 'merged').map(d => [d.ref, { login: d.login }])), seen = new Set([...commits.map(c => c.author), ...pulls.map(p => p.user), ...events.map(e => e.actor)].filter(u => u?.login).map(u => idOf(u.login)))
  const writer = ({ n, fork }, l) => { const x = fork && idOf(fork) !== own ? idOf(fork) : null, wrote = l.map(q => q.author).filter(u => u?.login), often = u => wrote.filter(w => w.login === u.login).length; return told.get(`#${n}`) ?? wrote.find(u => idOf(u.login) === x) ?? (l.whole ? wrote.sort((a, b) => often(b) - often(a))[0] : null) ?? (seen.has(x) ? { login: fork } : null) }
  // (a pull request can also arrive as the commits that it had, one by one. Then those are not counted again)
  const landed = [...merged.map(m => [idOf(m.user?.login ?? ''), Date.parse(m.pull_request?.merged_at ?? '')]), ...lately.filter(d => d.kind === 'merged').map(d => [d.by, d.at])], isPart = (u, at) => landed.some(([who, t]) => who === idOf(u.login) && Math.abs(t - at) < 20_000)
  for (const s of line) {
    const { c, n, two, at } = s; if (two && !n) continue; const ref = n ? `#${n}` : String(c.sha).slice(0, 7), l = two ? inside(c) : []; let d = deeds.get(ref)
    if (!d) { const u = two ? writer(s, l) : c.author?.login ? c.author : told.get(ref); if (!u || !n && isPart(u, at)) continue; const p = meet(u, at); if (!p) continue; const title = titles.get(ref) || text(s.says) || text(l[0]?.commit?.message?.split('\n')[0]); if (n && title) titles.set(ref, title); d = deed(p, 'merged', ref, at, title || (n ? '' : ref), { direct: !n }) }
    // whoever pressed the button belongs to the project
    if (two && c.author?.login && idOf(c.author.login) !== d.by) { const p = does(c.author, at); if (p) { p.core = true; p.did ??= 'Merged for others' } }
    // the agents who wrote it with them sit beside them
    const boss = people.get(d.by); if (!boss.agent) for (const name of helpersOf([c, ...l].map(q => q.commit?.message ?? '').join('\n'))) { const id = `${name.toLowerCase()}@${boss.id}`, h = people.get(id) ?? { id, name, agent: true, ai: true, owner: boss.id, core: false, door: false, wrote: 0, code: true, open: 0, asked: 0, did: null, last: 0, seen: 0 }; h.wrote++; h.last = Math.max(h.last, d.at); people.set(id, h) }
  }
  // whoever wrote a commit wrote code. (A pull request in one commit has the time of its merge, and somebody else may have pressed the button)
  const pressed = new Set(line.filter(s => s.n).map(s => s.c.sha)); for (const c of commits) if (c.author?.login && !(c.parents?.length > 1)) { const p = (pressed.has(c.sha) ? meet : does)(c.author, Date.parse(c.commit?.author?.date)); if (p) p.code = true }
  // open pull requests: whose they are, and who was asked to look. (When it "moved" last says nothing of these two: anybody can write to it)
  const waits = [], open = new Map(); for (const p of pulls) {
    const at = Date.parse(p.created_at), a = does(p.user, at); if (!a) continue; a.open++; if (!open.has(a.id)) open.set(a.id, text(p.title)); if (CORE.includes(p.author_association)) a.core = true; else if (p.author_association !== 'CONTRIBUTOR') a.door = true
    const to = list(p.requested_reviewers).filter(r => !isBot(r) && r.login !== p.user.login).map(r => meet(r)).filter(Boolean); for (const q of to) { q.core = true; q.asked = Math.max(q.asked, at) } if (to.length && !p.draft && !a.agent) waits.push({ id: `w${p.number}`, from: a.id, to: to.slice(0, 3).map(q => q.id), since: at, title: text(p.title), ref: `#${p.number}` })
  }
  // what happened lately, the newest first: talk, reviews, and who may push here
  for (const e of events) { const { payload: { action, review, comment } = {}, actor } = e, word = DID[`${e.type} ${action}`] ?? DID[e.type]; if (!word || !actor?.login) continue; const p = does({ login: actor.login, type: [review, comment].some(q => isBot(q?.user)) ? 'Bot' : 'User' }, Date.parse(e.created_at)); if (!p) continue; p.did ??= word; if (MAY_PUSH.includes(e.type)) p.core = true }
  for (const { login, id, kind, ref, at, title } of lately) if (kind !== 'merged' || !deeds.has(ref)) { const p = meet({ login }, at); if (p) deed(p, kind, ref, at, titles.get(ref) || title, { id: kind === 'merged' ? undefined : id }) }
  // a label, a deleted branch: no work, but whoever is here anyway did something then. (Of a merge GitHub names somebody else)
  for (const { actor, payload, created_at } of events) if (actor?.login && payload?.action !== 'merged' && people.has(idOf(actor.login))) does(actor, Date.parse(created_at))
  if (repo.owner?.type === 'User') { const p = meet(repo.owner); p.core = true; p.did ??= 'Owner' }
  // GitHub's list has no gap: whoever did something in its time did nothing after that. What came before it, we do not know
  const since = Math.min(...events.map(e => Date.parse(e.created_at)).filter(Number.isFinite)); for (const p of people.values()) { if (!(p.seen >= since)) p.seen = 0; if (p.core || p.wrote || p.code || p.agent) p.door = false }
  // a floor has sixteen desks. In a very large repository those stay who did most, and most lately; whoever somebody waits for stays too
  const shown = waits.slice(0, 12), needed = new Set(shown.flatMap(w => [w.from, ...w.to])), worth = p => (needed.has(p.id) ? 1e6 : 0) + (p.core ? 40 : 0) + p.wrote * 10 + p.open * 6 + Math.max(0, 30 - (now - p.last) / DAY), some = [...people.values()].filter(p => !p.owner).sort((a, b) => worth(b) - worth(a) || (a.id < b.id ? -1 : 1)).slice(0, MOST), here = new Set(some.map(p => p.id))
  const helpers = [...people.values()].filter(p => here.has(p.owner)).sort((a, b) => b.wrote - a.wrote || (a.id < b.id ? -1 : 1)).slice(0, 14)
  return { name: repo.full_name, about: text(repo.description, 140), people: [...some, ...helpers], deeds: [...deeds.values()].filter(d => here.has(d.by) && d.at <= now).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)), waits: shown, open: Object.fromEntries(open), titles: Object.fromEntries(titles), known: [...new Set([...deeds.values(), ...lately, ...remarks(events)].map(d => d.id))] }
}
