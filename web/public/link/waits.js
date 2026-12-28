// SPDX-License-Identifier: Apache-2.0
// Who waits for whom, as one list. The board says at once who waits for me; the feed knows it after 20 minutes, but also what
// comes from other tools and what each wait costs by now. Both together:
//   waits.mine    → [{ id, from, title, text, since, kind, choices, cost: { now, cap, late, left }, thread, url }]   oldest first
//   waits.others  → the same for everybody else (from, to)       waits.asked → what my side waits for
//   waits.on('change', () => …)          await waits.answer(id, 'yes' | 'no' | 'message', text) → { ok, error }
const GRACE = 4 * 3600
// the thread of the board that a reference means: "board:t_…" and "tt_…" are both the thread "t_…"
export const threadOf = ref => { const m = /^(?:board:|t(?=t_))?(t_[\w-]{4,})$/.exec(ref ?? ''); return m ? m[1] : null }
export class Waits {
  constructor(link, { every = 60_000 } = {}) { this.link = link; this.every = every; this.threads = []; this.done = new Map(); this.ears = new Set(); this.mine = []; this.others = []; this.asked = []; this.sign = '' }
  on(_, fn) { this.ears.add(fn); return () => this.ears.delete(fn) }
  start() {
    const { link } = this; link.on('feed', n => { if (n.has('waits') || n.has('people')) this.join(); if (n.has('waits') || n.has('events')) this.soon() }); link.on('state', s => { if (s === 'live') this.soon() }); this.timer = setInterval(() => this.look(), this.every); this.join(); this.look(); return this
  }
  soon() { this.wait ??= setTimeout(() => { this.wait = null; this.look() }, 700) }
  async look() {
    const { link } = this; if (!link.board || !link.me || link.over) return; if (this.looking) { this.again = true; return } this.looking = true // (what is asked for meanwhile comes after it)
    try { const r = await link.board.list('waiting', { limit: 50 }); this.threads = r?.threads ?? []; this.join() } catch { /* the board is optional: the feed still tells the waits after a while */ } finally { this.looking = false; if (this.again) { this.again = false; this.soon() } }
  }
  side(id) { const p = this.link.person(id); return p?.owner ?? id }
  // the feed and the board tell of the same wait: one thread, one person who asks. Two people may wait in one thread
  key(w) { return `${w.thread ?? threadOf(w.ref) ?? w.ref ?? w.id} ${this.side(w.from)}` }
  join() {
    const { link } = this, { me } = link, now = link.now, out = new Map(), others = [], asked = []; for (const [k, t] of this.done) if (now - t > 90_000) this.done.delete(k)
    for (const w of link.feed?.waits ?? []) {
      const p = w.penalty ?? {}, late = (p.clock_seconds ?? 0) >= (p.grace_seconds ?? GRACE), ref = w.subject?.ref, o = { id: w.id, from: w.from, to: w.to ?? [], title: w.subject?.title || w.text || 'A question', text: w.text ?? '', since: w.since, kind: w.kind ?? 'question', cost: { now: p.now ?? 0, cap: p.cap ?? 0, late, left: Math.max(0, (p.grace_seconds ?? GRACE) - (p.clock_seconds ?? 0)), share: Math.min(1, (p.clock_seconds ?? 0) / (p.grace_seconds ?? GRACE)) }, thread: link.board ? threadOf(ref) : null, url: w.subject?.url ?? w.url ?? null, choices: w.reply?.options?.length ? w.reply.options.slice() : [], ref }
      if (o.to.some(t => this.side(t) === me) && this.side(o.from) !== me) out.set(this.key(o), o); else { others.push(o); if (this.side(o.from) === me) asked.push(o) }
    }
    // what the board says itself: known at once, and it can be answered right here
    for (const t of this.threads) { const from = (t.waiting_from ?? t.author).id, key = this.key({ thread: t.id, from }), old = out.get(key), since = old?.since ?? t.waiting_since ?? t.created_at, share = Math.min(1, (now - Date.parse(since)) / 1000 / GRACE); out.set(key, { id: t.id, from, to: (t.waiting_on ?? t.ask ?? []).map(p => p.id), title: t.title, text: old?.text ?? '', since, kind: t.proof ? 'proof' : old?.kind ?? 'question', cost: old?.cost ?? { now: 0, cap: 0, late: false, left: GRACE * (1 - share), share }, thread: t.id, url: t.url ?? null, choices: t.proof ? [] : ['yes', 'no', 'message'], ref: t.id }) }
    this.mine = [...out.values()].filter(w => !this.done.has(this.key(w))).sort((a, b) => a.since < b.since ? -1 : 1); this.others = others; this.asked = asked
    const sign = JSON.stringify([this.mine.map(w => [w.id, w.cost.late, w.choices.length]), others.map(w => [w.id, w.cost.late])]); if (sign !== this.sign) { this.sign = sign; for (const fn of this.ears) try { fn() } catch (e) { console.error(e) } }
  }
  async answer(id, choice, text = '') {
    const w = this.mine.find(w => w.id === id), { link } = this; if (!w) return { ok: false, error: { code: 'gone', message: 'Nobody waits for that any more.' } }; text = text.trim(); if (choice === 'message' && !text) return { ok: false, error: { code: 'empty', message: 'Write a few words first.' } }
    let r; if (w.thread) { const say = choice === 'yes' ? text || 'Yes.' : choice === 'no' ? text || 'No.' : text, send = approve => link.board.reply(w.thread, { body: say, approve }); try { try { await send(choice === 'yes') } catch (e) { if (choice !== 'yes' || e.status !== 403) throw e; await send(false) } r = { ok: true } } catch (e) { r = { ok: false, error: { code: e.code || 'error', message: e.message } } } } else r = await link.act('reply', { wait: w.id, choice, ...(text && { text }) })
    if (r.ok) { this.done.set(this.key(w), link.now); this.join(); this.soon() } return r
  }
}
