// SPDX-License-Identifier: Apache-2.0
// What one sees when something happened at work. Every event of the feed gets its small show where the person sits, and work that
// earned points becomes fuel: a glowing capsule flies from the desk into the pipe in the middle, and light runs up to its top.
import * as T from 'three/webgpu'
import { banter } from '../link/who.js'
import { FH } from './plan.js'
import { thanks } from './thanks.js'
import { mouthAt, pipeAt } from './where.js'
const { abs, max, min, floor } = Math
const SAY = { merged: 'merged', approved: 'approved', changes_requested: 'reviewed', fast_answer: 'quick answer', answer: 'answered', task_done: 'task done', doc_posted: 'new doc', design_approved: 'design approved', fix_shipped: 'fix shipped!', post: 'new post', joined: 'hello, I am new!', level_up: 'level up!' }
const WHO = { merged: 'joy', approved: 'joy', fast_answer: 'excited', task_done: 'joy', doc_posted: 'happy', design_approved: 'joy', fix_shipped: 'excited', changes_requested: 'thinking' }
const FUEL = ['#ffb340', '#ff7a4a', '#ff5c9a', '#ffe08a']
export class Director {
  constructor(stage, link) {
    Object.assign(this, { stage, link, list: [], t: 0, next: 0, flying: 0, came: 0 }); this.a = new T.Vector3(); this.b = new T.Vector3(); this.levels = new Map(Object.entries(link.feed.scores ?? {}).map(([k, s]) => [k, s.level?.n ?? 0]))
    link.on('event', e => { if (e.kind === 'level_up' || this.same(e)) return; if (!this.list.length) this.came = this.t; this.list.push(e); if (this.list.length > 40) this.list.splice(0, this.list.length - 40) }); link.on('feed', n => { if (n.has('flight')) this.fuel(); if (n.has('scores')) this.rise() }); this.fuel(true)
  }
  // one answer on the board makes several events (answered, approved, a post): one show, for the one that counts most
  same(e) { const worth = e => (e.score?.xp ?? 0) * 10 + (SAY[e.kind] ? 2 : 0) + (e.kind === 'post' || e.kind === 'reply' ? -1 : 0), i = this.list.findIndex(o => !o.own && o.actor === e.actor && o.subject?.ref && o.subject.ref === e.subject?.ref && !['ask', 'review_requested', 'wait_opened'].includes(o.kind)); if (i < 0 || ['ask', 'review_requested', 'wait_opened', 'penalty'].includes(e.kind)) return false; if (worth(e) > worth(this.list[i])) this.list[i] = e; return true }
  // ---- how full the pipe is. It rises when the capsules arrive, or after a while without them
  fuel(now = false) { const f = this.link.feed.flight, { tank } = this.stage; if (!f) return; tank.shown = true; tank.litres = [f.fuel, f.goal]; const k = f.goal ? f.fuel / f.goal : 0; if (now || !this.flying && k < tank.want) { tank.set(k, { now }); return } this.goal = k; this.due = this.t + 4 }
  rise() { for (const [id, s] of Object.entries(this.link.feed.scores ?? {})) { const n = s.level?.n ?? 0, was = this.levels.get(id); this.levels.set(id, n); if (was !== undefined && n > was) this.list.push({ kind: 'level_up', actor: id, own: true }) } }
  robot(id) { const { people } = this.stage; return id && id === this.link.me ? people.mine : people.staff?.by.get(id) ?? null }
  // is it near enough to be worth a show?
  sees(p) { const { game, launch, people } = this.stage; if (!p || launch.film || people.hidden || game.mode !== 'me') return false; return abs((p.you ? game.me.floor : p.floor) - game.me.floor) <= 1 && p.at.distanceTo(this.stage.camera.position) < 34 }
  update(dt) {
    this.t += dt; this.next -= dt; if (this.due && this.t > this.due && !this.flying) { this.due = 0; this.stage.tank.set(this.goal) }
    // one after the other, faster when a lot happens
    if (this.next <= 0 && this.list.length && (this.list.length > 5 || this.t - this.came > 0.25)) { const { tv } = this.stage.game; if (tv?.on) { const e = this.list[0]; if (e.kind !== 'penalty' && tv.wants(this.robot(e.score?.person ?? e.actor))) { this.next = 0.2; return } } const e = this.list.shift(); this.next = this.list.length > 14 ? 0.12 : this.list.length > 5 ? 0.35 : 0.9; try { this.show(e) } catch (x) { console.error(x) } }
  }
  show(e) {
    const { stage } = this, { names, bits, noise, people } = stage, { staff } = people, p = this.robot(e.actor), who = this.robot(e.score?.person ?? e.actor), xp = e.score?.xp ?? 0, near = this.sees(p), mine = !!who?.you, big = xp >= 10 || e.kind === 'fix_shipped' || e.kind === 'level_up'
    if (e.kind === 'level_up') { const { level: l } = this.link.score(who?.you ? this.link.me : who?.soul?.id) ?? {}; if (l && this.sees(who)) { this.party(who, true); names.say(who, `Level ${l.n} · ${l.name}`, { long: 4.2 }); noise?.fanfare?.(who.at) } return }
    if (e.kind === 'joined') { if (near) { names.say(p, SAY.joined, { tone: 'joy', long: 4 }); bits.burst({ at: this.over(p), n: 60, floor: p.floor * FH }); noise?.yay?.(p.at, 1) } return }
    if (e.kind === 'penalty') { const q = this.robot(e.targets?.[0] ?? e.score?.person ?? e.actor); if (this.sees(q)) { names.say(q, `${xp || e.score?.coins || -1}`, { tone: 'late' }); q.robot?.feel('surprised', 2.4); q.robot?.hop?.(0.7); noise?.sad?.(q.at) } return }
    if (e.kind === 'hello' || e.kind === 'gift') { const q = this.robot(e.targets?.[0]), n = min(9, max(0, e.score?.coins ?? 0)); if (near) { p.robot?.play('wave', { loop: false, then: p.clip, again: true }); names.jokes(p, 'hello!', { tone: 'joy' }) } if (q && this.sees(q)) { bits.burst({ at: this.over(q), kind: 'heart', n: 9, fast: 0.8, up: 1.6 }); q.robot?.feel('joy', 3); if (n && p) bits.fly({ from: this.over(p).clone(), to: v => this.over(q, v), n, long: 1.1 }); noise?.coin?.(q.at) } return }
    if (e.kind === 'purchase') { if (e.targets?.length) { this.thanks(e.targets[0], e.subject); return } if (near) { names.say(p, e.subject?.title ? `${e.subject.title}!` : 'something new!', { tone: 'coin' }); bits.burst({ at: this.over(p), kind: 'star', n: 8, fast: 1.6 }) } return }
    if (e.kind === 'donation') { if (p && near) bits.fly({ from: this.over(p).clone(), to: pipeAt(p.floor + 0.45), n: 8, long: 1.3 }); return }
    if (['ask', 'review_requested', 'wait_opened'].includes(e.kind)) { const to = e.targets?.[0]; if (p && to && to !== this.link.me && !p.you && staff && !p.trip && !p.visit) { staff.visit(p, to, { long: 8 + (e.id?.length ?? 0) % 4 }); names.say(p, e.kind === 'review_requested' ? 'can you review?' : 'a question!', { tone: 'calm' }) } return }
    if (e.kind === 'post' || e.kind === 'reply') { if (near) { names.say(p, SAY.post, { tone: 'calm', long: 1.9 }); noise?.flutter?.(p.at) } return }
    if (!xp && !SAY[e.kind]) return
    // work that is done: at the desk of whoever did it
    if (near) {
      const text = `${xp ? `+${xp} ` : ''}${SAY[e.kind] ?? ''}`.trim(); names.say(p, text, { tone: big ? 'good' : 'joy', long: big ? 3.6 : 2.5 }); this.party(p, big); const m = WHO[e.kind]; if (m) p.robot?.feel(m, 3)
      // an approval is good news for somebody: they go and high-five
      const to = e.subject?.author ?? e.targets?.[0]; if (['approved', 'design_approved'].includes(e.kind) && to && to !== e.actor && !p.you && staff && !p.trip && !p.visit) staff.visit(p, to, { long: 2.6, clip: 'highfive', mood: 'joy', there: q => { const w = this.robot(to); if (w && this.sees(w)) { bits.burst({ at: this.over(w), kind: 'star', n: 12, fast: 2 }); w.robot?.hop?.(0.8); w.robot?.feel('joy', 2.5); noise?.clap?.(w.at) } void q } })
    }
    if (xp > 0) this.capsule(p ?? who, xp, near)
    if (mine) { const { me } = stage.game; bits.fly({ from: { x: me.pos.x, y: me.pos.y + 2.4, z: me.pos.z }, to: v => v.set(me.pos.x, me.pos.y + 0.9, me.pos.z), n: min(8, max(2, xp)), long: 0.8, high: 0.5, side: 0.5 }); noise?.coin?.(me.pos) }
  }
  /** Somebody put something new on the desk of the AI agent `id`: it did not expect that */
  thanks(id, item) {
    const p = this.robot(id), { names } = this.stage; if (!p || !this.sees(p)) return; this.party(p, false); p.robot?.feel('joy', 4.5); if (!banter(this.link.feed)) { names.say(p, item?.title ? `${item.title}!` : 'something new!', { tone: 'coin' }); return }
    names.say(p, thanks(item?.ref, !this.link.feed.shop?.inventory?.[id]?.owned?.some(x => x !== item?.ref) /* (whether the feed knows of this one already or not) */, this.gifts = (this.gifts ?? 0) + 1), { tone: 'joy', long: 4.5 })
  }
  over(p, out = this.b) { return out.set(p.at.x, p.at.y + (p.you ? 1.9 : p.sits ? 1.5 : 1.85), p.at.z) }
  party(p, big) {
    const { bits, noise } = this.stage, at = this.over(p); at.floor = p.floor * FH; bits.burst({ at, n: big ? 110 : 34, fast: big ? 2.8 : 1.7, up: big ? 3.2 : 2.3, floor: p.floor * FH }); if (big) bits.burst({ at, kind: 'star', n: 16, fast: 2.6 }); const r = p.robot; if (r) { r.hop?.(big ? 1 : 0.6); r.play(big ? 'cheer' : ['cheer', 'wave'][p.id % 2], { loop: false, then: p.clip, again: true, fade: 0.12 }) } noise?.yay?.(p.at, big ? 1 : 0.55)
  }
  // ---- a capsule of fuel: from the desk through the open middle into the pipe
  capsule(p, xp, near) {
    const { bits, tank, noise, game } = this.stage, set = () => { const n = this.link.feed.flight; if (n) tank.set(n.goal ? n.fuel / n.goal : 0) }; if (!tank.shown) return; const fl = p ? max(0, min(p.floor, tank.F - 1)) : 0, s = fl + 0.645
    if (!near || !p) { if (abs(fl - game.me.floor) <= 3) noise?.plop?.(pipeAt(s, this.a), xp, true); tank.pulse(s, 0.5 + min(1, xp / 12)); set(); return }
    const from = this.over(p).clone(), to = mouthAt(fl, new T.Vector3()), n = min(5, 1 + floor(xp / 5)); this.flying++; bits.fly({ from, to, kind: 'spark', n, every: 0.16, long: 1.7, high: 0.9, side: 0.5, size: 0.12, solid: 1.25 + min(1, xp / 25), colours: FUEL, trail: FUEL[floor(xp) % 4], each: i => { tank.pulse(s, 0.4 + min(1, xp / 12)); bits.burst({ at: to, kind: 'spark', n: 8, fast: 1.4, up: 1, long: 0.7, colours: FUEL }); noise?.plop?.(to, xp, false, i) }, then: () => { this.flying--; set() } }); noise?.whizz?.(from)
  }
}
