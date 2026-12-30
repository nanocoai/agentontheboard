// SPDX-License-Identifier: Apache-2.0
// The line to one Office Server: where things are, who we are, the feed as one whole that keeps itself new, what a
// person does, and the board. The rules are in spec/docs/transport.md; nothing in here draws anything.
//
//   const link = new Link(); await link.open()
//   link.feed                         the newest snapshot, always whole
//   link.me                           the person who is signed in, or null (a guest)
//   link.on('feed', names => …)       these sections are new (a Set of their names)
//   link.on('event', e => …)          something happened just now (never the past: that is link.feed.events)
//   link.on('state', s => …)          live | polling | offline | signed-out | forbidden | gone
//   link.on('walk' | 'shop' | 'clap' | 'watch', m => …)   what the others do at this moment
//   link.on('line', on => …)          the live line is there (again), or it broke
//   await link.act('clap', { person })      → { ok, error: { code, message }, coins }
//   link.board                        threads: list, get, post, reply, resolve, reopen
//   await link.upload(blob, type)     → { id, size, type }: a picture or a 3D model for a look   await link.file(id)   → the Blob
const DAY = 86_400_000, PING = 25_000, DEAD = 70_000, WAITS = [1, 2, 4, 8, 15, 30], POLL = 15_000
const uuid = () => globalThis.crypto?.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16))
const sleep = ms => new Promise(r => setTimeout(r, ms)), same = (a, b) => (a ?? '').replace(/\s+/g, ' ').trim() === (b ?? '').replace(/\s+/g, ' ').trim()
// nobody knows whether the office heard: the line broke, or it took too long
export class NoAnswer extends Error { constructor() { super('The office did not answer. Try again in a moment.'); this.status = 0; this.code = 'no_answer' } }
export class Refused extends Error { constructor(status, body) { super(body?.message ?? body?.error?.message ?? `The office answered ${status}.`); this.status = status; this.code = body?.error?.code ?? body?.error ?? '' } }

export class Link {
  // base: the office's address ('' = the page's own). as: who one is in a test office that lets everybody choose.
  // window, fetch and WebSocket can be given for tests without a page.
  constructor({ base = '', as = null, fetch: f, WebSocket: W, origin } = {}) {
    this.base = base.replace(/\/$/, ''); this.as = as; this.fetch = f ?? globalThis.fetch.bind(globalThis); this.Socket = W ?? globalThis.WebSocket
    this.origin = origin ?? (this.base || globalThis.location?.origin); this.ears = new Map(); this.state = 'offline'; this.feed = null; this.skew = 0; this.fails = 0; this.since = 0; this.watching = true; this.walking = false; this.unsure = new Map()
  }
  // ---- who listens
  on(name, fn) { let l = this.ears.get(name); if (!l) this.ears.set(name, l = new Set()); l.add(fn); return () => l.delete(fn) }
  tell(name, what) { for (const fn of this.ears.get(name) ?? []) try { fn(what) } catch (e) { console.error(e) } }
  be(state) { if (this.state === state) return; this.state = state; this.tell('state', state) }
  // ---- simple questions
  get me() { return this.feed?.viewer?.person ?? null }
  get now() { return Date.now() + this.skew }
  get admin() { return !!this.feed?.viewer?.roles?.includes('admin') }
  can(action) { return !!this.feed?.viewer?.can?.includes(action) }
  has(feature) { return !!this.feed?.office?.features?.[feature] }
  person(id) { return this.people?.get(id) ?? null }
  score(id = this.me) { return this.feed?.scores?.[id] ?? null }
  get coins() { return this.score()?.coins ?? 0 }
  // who waits for this person's side: a wait of one's agent is one's own too
  waitsFor(id = this.me) { const mine = new Set([id, ...(this.feed?.people ?? []).filter(p => p.owner === id).map(p => p.id)]); return (this.feed?.waits ?? []).filter(w => w.to?.some(p => mine.has(p))) }
  // ---- the start
  async open() {
    await this.discover(); await this.snapshot(); this.connect()
    globalThis.document?.addEventListener('visibilitychange', () => { this.watch(!document.hidden); if (!document.hidden) this.wake() }); globalThis.addEventListener?.('online', () => this.wake())
    return this
  }
  // an address from discovery: on the office's own page always the page's own address (a workbench may stand in between)
  at(path) { if (!/^[a-z]+:\/\//.test(path)) return this.base + path; if (this.base) return path; const u = new URL(path); return u.pathname + u.search }
  async discover() {
    const r = await this.fetch(this.at('/.well-known/agent-office'), { cache: 'no-store' }); if (r.status === 404) { this.end('gone'); throw new Refused(404, { message: 'This office is gone.' }) }
    if (!r.ok) throw new Refused(r.status); this.about = await r.json(); this.ends = { feed: '/v0/feed', actions: '/v0/actions', live: '/v0/live', ...this.about.endpoints }; this.open_ = this.about.auth?.type === 'none'; return this.about
  }
  // an access token of the page's own sign-in (server/src/play.ts): kept here only, renewed a minute before it ends
  async token(fresh = false) {
    if (this.open_) return this.as ?? 'guest'; if (!fresh && this.key && Date.now() < this.keyEnds - 60_000) return this.key
    return this.asking ??= (async () => {
      try {
        const r = await this.fetch(this.at('/play/token'), { method: 'POST', credentials: 'same-origin', headers: { 'x-agent-office': 'play' } }), b = await r.json().catch(() => ({}))
        if (r.status === 401) { this.end('signed-out'); throw new Refused(401, b) } if (!r.ok) throw new Refused(r.status, b); this.key = b.access_token; this.keyEnds = Date.now() + (b.expires_in ?? 600) * 1000; return this.key
      } finally { this.asking = null }
    })()
  }
  async headers(fresh) { const t = await this.token(fresh); return this.open_ ? (this.as ? { 'x-office-as': this.as } : {}) : { authorization: `Bearer ${t}` } }
  // one request with the sign-in; an old token is renewed once. The feed of a large office may take its time on a slow line
  // (type: the body goes as it is, not as JSON. blob: so does the answer, and it may come from the browser's own store)
  async ask(path, { method = 'GET', body, type, blob = false } = {}) {
    for (let again = false; ; again = true) {
      let r, b = null; const signal = globalThis.AbortSignal?.timeout?.(path.startsWith(this.ends.feed) || type || blob ? 90_000 : 20_000)
      try {
        r = await this.fetch(this.at(path), { method, cache: blob ? 'default' : 'no-store', headers: { ...await this.headers(again), ...(body !== undefined && { 'content-type': type ?? 'application/json' }) }, ...(body !== undefined && { body: type ? body : JSON.stringify(body) }), ...(signal && { signal }) })
        if (r.status !== 304 && r.status !== 204) b = await (!r.ok ? r.json().catch(() => null) : blob ? r.blob() : r.json())
      } catch (e) { throw e instanceof Refused ? e : new NoAnswer() }
      if (r.status === 401 && !again && !this.open_) continue; if (r.status === 304) return null
      if (r.status === 403 && path.startsWith(this.ends.feed)) this.end('forbidden'); if (!r.ok) throw new Refused(r.status, b); return b
    }
  }
  // ---- the feed
  async snapshot() { const f = await this.ask(this.ends.feed); this.take({ cursor: f.cursor, full: f }); return this.feed }
  take(m) {
    const names = new Set(), first = !this.feed; let news = m.events ?? []
    if (m.full) { const old = this.seen; this.feed = { events: [], waits: [], people: [], scores: {}, presence: {}, ...m.full }; for (const k of Object.keys(m.full)) names.add(k); this.seen = new Set(this.feed.events.map(e => e.id)); news = first ? [] : this.feed.events.filter(e => !old.has(e.id)); if (m.full.generated_at) this.skew = Date.parse(m.full.generated_at) - Date.now() }
    else {
      for (const [k, v] of Object.entries(m.replace ?? {})) { this.feed[k] = v; names.add(k) }
      // only these of a section, each whole (null: it is gone). What did not change stays the same object
      for (const [k, part] of Object.entries(m.patch ?? {})) { const all = { ...this.feed[k] }; for (const [id, v] of Object.entries(part)) if (v) all[id] = v; else delete all[id]; this.feed[k] = all; names.add(k) }
      news = news.filter(e => !this.seen.has(e.id)); if (news.length) { names.add('events'); for (const e of news) this.seen.add(e.id); const from = this.now - 7 * DAY; this.feed.events = [...this.feed.events, ...news].filter(e => Date.parse(e.at) > from).slice(-500) }
    }
    if (m.cursor) this.feed.cursor = m.cursor; if (names.has('people') || !this.people) this.people = new Map(this.feed.people.map(p => [p.id, p]))
    this.heard = Date.now(); if (names.size) this.tell('feed', names); for (const e of news.sort((a, b) => a.at < b.at ? -1 : 1)) this.tell('event', e)
  }
  // (the live line may have brought something newer while this was under way: then this answer is old)
  async poll() { const from = this.feed.cursor, m = await this.ask(`${this.ends.feed}?since=${encodeURIComponent(from ?? '')}`); if (m && this.feed.cursor === from) this.take(m) }
  // ---- the live line
  async connect() {
    clearTimeout(this.next); if (this.over || this.sock) return; let token; try { token = await this.token() } catch { return this.later() } if (this.over || this.sock) return
    const url = new URL(this.at(this.ends.live), this.origin); url.protocol = url.protocol.replace('http', 'ws'); let sock; try { sock = new this.Socket(url) } catch { return this.later() } this.sock = sock; let up = false
    const slow = setTimeout(() => { if (!up) sock.close() }, 20_000), beat = setInterval(() => { if (Date.now() - this.last > DEAD) return this.lost(sock, 0); this.say({ t: 'ping' }) }, PING); this.last = Date.now(); this.stop = () => { clearTimeout(slow); clearInterval(beat) }
    sock.onopen = () => sock.send(JSON.stringify({ t: 'hello', token, cursor: this.feed?.cursor, watching: this.watching }))
    sock.onmessage = e => { this.last = Date.now(); let m; try { m = JSON.parse(e.data) } catch { return } if (m.t === 'welcome') { up = true; clearTimeout(slow); this.fails = 0; this.since = Date.now(); this.be('live'); this.tell('line', true); if (this.walking) this.walk(true) } else if (m.t === 'feed') this.take(m); else if (m.t === 'error') this.tell('refused', m); else if (m.t !== 'pong') this.tell(m.t, m) }
    sock.onclose = e => this.lost(sock, e.code); sock.onerror = () => {}
  }
  lost(sock, code) {
    if (this.sock !== sock) return; const { since } = this; this.sock = null; this.since = 0; this.stop?.(); sock.onclose = sock.onmessage = null; try { sock.close() } catch {} if (since) this.tell('line', false)
    if (code === 4403) return this.end('forbidden'); if (code === 4429) this.fails = WAITS.length
    // The sign-in of a line ends every ten minutes, also in the middle of a game. Nothing is wrong then, so the next line begins at once. (Is the
    // new sign-in refused too, or does a line end as soon as it is there? Then it waits, as after everything that breaks)
    if (code === 4401) { this.key = null; if (since && Date.now() - since > 5000) { this.fails = 1; return this.connect() } } this.later()
  }
  later() {
    if (this.over) return; const s = WAITS[Math.min(this.fails++, WAITS.length - 1)] * 1000 * (1 + Math.random() * 0.25); clearTimeout(this.next); this.next = setTimeout(() => this.connect(), s); if (this.fails < 2 && this.state === 'live') return
    this.be(this.heard && Date.now() - this.heard < 45_000 ? 'polling' : 'offline'); this.polling ??= setInterval(() => this.look(), POLL); this.look()
  }
  // while there is no live line: ask now and then
  async look() {
    if (this.state === 'live' || this.over) { clearInterval(this.polling); this.polling = null; return } if (this.looking) return; this.looking = true
    try { if (this.feed) await this.poll(); else await this.snapshot(); if (this.state !== 'live') this.be('polling') } catch (e) { if (e.status === 404) await this.discover().catch(() => {}); if (this.state !== 'live' && !this.over) this.be('offline') } finally { this.looking = false }
  }
  wake() { if (!this.sock && !this.over && this.feed) { this.fails = 0; this.connect() } }
  end(state) { this.over = true; clearTimeout(this.next); clearInterval(this.polling); this.polling = null; const s = this.sock; this.sock = null; this.stop?.(); try { s?.close() } catch {} this.be(state) }
  say(m) { if (this.sock?.readyState !== 1 || this.state !== 'live') return false; this.sock.send(JSON.stringify(m)); return true }
  watch(on) { if (this.watching === on) return; this.watching = on; this.say({ t: 'watch', watching: on }) }
  shopping(on, item) { this.say({ t: 'shop', on, ...(on && item && { item }) }) }
  // to see the others walk, and be seen: on first, then a step whenever something changed (the server passes on 8 a second)
  walk(on) { this.walking = on; if (this.has('walk')) this.say({ t: 'walk', on }) }
  step(m) { if (this.walking && this.has('walk')) this.say({ t: 'walk', ...m }) }
  // ---- what a person does. The same id never counts twice, so a request that got lost is simply sent again. That is also
  // so when the person does it: without an answer nobody knows whether it counted, so the next try has the same id
  async act(type, fields = {}) {
    const key = JSON.stringify([type, fields]), id = this.open_deed(key)?.id ?? uuid(), body = { spec: 'agent-office-feed/0.1', id, type, ...fields }
    for (let n = 0; ; n++) try { const r = await this.ask(this.ends.actions, { method: 'POST', body }); this.unsure.delete(key); return r } catch (e) { const sure = e instanceof Refused && e.status < 500; if (sure) this.unsure.delete(key); else if (n > 1) this.unsure.set(key, { id, at: Date.now() }); if (sure || n > 1) return { ok: false, error: { code: e.code || 'server_error', message: e.message } }; await sleep(600 * (n + 1)) }
  }
  open_deed(key) { const q = this.unsure.get(key); if (q && Date.now() - q.at < 600_000) return q; this.unsure.delete(key); return null }
  // a post on the board has no id of its own: when its answer got lost, look whether it is there before it goes out again
  async once(key, send, look) {
    const old = this.open_deed(key), from = old?.at ?? Date.now(), there = async () => { const r = await look(from + this.skew - 90_000).catch(() => null); if (r) this.unsure.delete(key); return r }
    if (old) { const r = await there(); if (r) return r } try { const r = await send(); this.unsure.delete(key); return r } catch (e) { if (e instanceof Refused && e.status < 500) { this.unsure.delete(key); throw e } this.unsure.set(key, { at: from }); await sleep(900); const r = await there(); if (r) return r; throw e }
  }
  get board() {
    const at = this.ends?.board; if (!at) return null; const post = (path, body) => this.ask(at + path, { method: 'POST', body })
    return this.boards ??= {
      about: () => this.ask(at), list: (filter = 'open', { limit = 30, before } = {}) => this.ask(`${at}/threads?filter=${filter}&limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`), get: id => this.ask(`${at}/threads/${encodeURIComponent(id)}`),
      post: ({ title, body, ask = [] }) => this.once(JSON.stringify(['post', title, body, ask]), () => post('/threads', { title, body, ...(ask.length && { ask }) }), async from => { const { threads } = await this.boards.list('open', { limit: 30 }), t = threads.find(t => t.author?.id === this.me && same(t.title, title) && Date.parse(t.created_at) >= from); return t && this.boards.get(t.id) }),
      reply: (id, { body, approve }) => this.once(JSON.stringify(['reply', id, body, !!approve]), () => post(`/threads/${encodeURIComponent(id)}/replies`, { body, ...(approve && { approve: true }) }), async from => { const t = await this.boards.get(id); return t.posts?.some(p => p.author?.id === this.me && same(p.body, body) && Date.parse(p.created_at) >= from) ? t : null }),
      resolve: id => post(`/threads/${encodeURIComponent(id)}/resolve`, {}), reopen: id => post(`/threads/${encodeURIComponent(id)}/reopen`, {})
    }
  }
  // ---- the files of looks (spec/docs/looks.md). What is wrong with one the office says in a sentence (Refused); its size is checked before it
  // is sent. A file never changes, so each is fetched once, however many ask for it
  async upload(bytes, type = bytes.type || 'application/octet-stream') { const size = bytes.size ?? bytes.byteLength; if (size > 4 * 1024 * 1024) throw new Refused(413, { error: { code: 'too_large', message: 'A file is at most 4 MB.' } }); return this.ask(this.ends.files ?? '/v0/files', { method: 'POST', body: bytes, type }) }
  file(id) { const kept = this.files ??= new Map(); let f = kept.get(id); if (!f) { kept.set(id, f = this.ask(`${this.ends.files ?? '/v0/files'}/${encodeURIComponent(id)}`, { blob: true })); f.catch(() => kept.delete(id)) } return f }
  // ---- the page's sign-in
  signIn() { const q = new URLSearchParams(globalThis.location?.search); q.set('go', 'world'); globalThis.location?.assign(this.at(`/play/signin?${q}`)) }
  async signOut() { await this.fetch(this.at('/play/signout'), { method: 'POST', credentials: 'same-origin', headers: { 'x-agent-office': 'play' } }).catch(() => {}); this.end('signed-out') }
}
