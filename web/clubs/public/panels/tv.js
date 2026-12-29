// SPDX-License-Identifier: Apache-2.0
// The club's match as television shows it: the score above, the voice of the club below, and when one sees it again a track that one
// can drag. Nothing in here is ever ahead of the ball: the world says which moment is to be seen (place 'match' { i }), and only
// that and what was before it is told. A match one has not seen has no marks on what is still to come.
import { bdi, fill, h, icon, leave, listen, move } from '../screens/dom.js'
import { body, head } from './card.js'
import { known, tell } from './match.js'
import { pin } from './signs.js'
import { mmss, num, over } from './words.js'
const POINT = ['0', '15', '30', '40'], STEPS = { ArrowLeft: -5, ArrowRight: 5, PageDown: -20, PageUp: 20, Home: -1e4, End: 1e4 }, { max, min } = Math
// What stands large above the line, and then not at its beginning once more. The soccer world calls the goal, half time and the end
// itself, in the middle of the picture: when its GOAL! has gone, there is the name of who it was
const large = (m, o, p) => m.sport === 'soccer' ? o.kind === 'goal' && p ? [bdi(p.first), h('small', `${num(o.minute)}′`)] : null : { set: 'The set!', end: over(m.sport) }[o.kind] ?? null, rest = text => text.replace(/^(Goal!|Game, set and match:)\s*/, '')
// the line comes when the ball has done what it tells of
const late = o => o.kind === 'point' ? o.d * 0.92 : o.kind === 'goal' ? 1.1 : 0
// a line in two rows leaves no empty room beside it
const hug = p => { const r = document.createRange?.(); if (!r) return; let w = 0; for (const c of p.children) { r.selectNodeContents(c); w = max(w, r.getBoundingClientRect().width) } if (w) p.style.width = `${Math.ceil(w) + 1}px` }
export class Tv {
  constructor(s) { this.s = s; this.i = -1; this.id = null; this.el = h('div.tv', this.top = h('div.tv-top'), this.bug = h('div.bug.plate', { role: 'group', 'aria-label': 'The score' /* (the voice says each goal; the minutes would be told without an end) */ }), this.third = h('div.third', { 'aria-live': 'polite' }), this.deck = h('div.deck')); this.track() }
  get o() { return this.s.place.match } get m() { const { o } = this; return o && this.s.club.match(o.id) }
  // the time up to which things may be told: the world's own time of the match, and never past the moment it named last
  time(m, o) { const next = m.timeline?.[this.i + 1]; return next && o.t >= next.t ? next.t - 0.001 : o.t }
  // the world shows the next moment
  moment({ i }) { const { m, s } = this; if (!m) return; this.i = i; if (m.timeline?.[i]?.kind === 'end') { tell(s, m); clearTimeout(this.after); this.after = setTimeout(() => { if (s.mode === 'watch' && this.o?.id === m.id && !s.panel) s.show('match', { id: m.id }, { root: true }) }, 5200) } this.draw() }
  moded(mode) { if (mode === 'watch') { clearInterval(this.beat); this.beat = setInterval(() => { if (!document.hidden) this.s.part(() => this.draw()) }, 250) } else { clearInterval(this.beat); clearTimeout(this.after) } this.draw() }
  draw() {
    const { s, m, o } = this, on = s.mode === 'watch' && !!m; this.el.classList.toggle('on', on); if (!on) { this.id = null; this.i = -1; return } if (this.id !== o.id) { this.id = o.id; this.i = s.club.shown(m, o.t).i; this.said = this.marked = null; this.quick = false; this.third.replaceChildren(); this.deck.replaceChildren() }
    const t = this.time(m, o), now = s.club.shown(m, t); fill(this.top, h('button.knob.plate', { key: 'out', 'aria-label': 'Back to the club', title: 'Back to the club', onclick: () => s.place.leave() }, icon('close')), o.live && !now.over && h('span.on-air.plate', { key: 'live' }, 'LIVE'), h('button.knob.plate', { key: 'line', class: s.panel ? 'open' : '', 'aria-label': 'Who plays', title: 'Who plays', onclick: e => s.toggle('match', { from: e.currentTarget }) }, icon('people')))
    fill(this.bug, this.score(m, now)); this.voice(m, t); this.el.classList.toggle('live', !!o.live); if (!o.live) this.controls(m, o)
  }
  // ---- the score. Padel: games, and the points of this game between them
  score(m, { score, moment, over }) {
    const padel = !Array.isArray(score), serve = moment?.serve && (m.home.players.some(p => p.id === moment.serve) ? 'h' : 'a'), side = (k, i) => h('span.bug-team', { key: k, class: `${k === 'home' ? 'h' : 'a'} ${serve === (i ? 'a' : 'h') ? 'serves' : ''}` }, h('b', bdi(m[k].name)), h('i', num(padel ? score.games[i] : score[i])))
    const [a, b] = padel ? score.points : [], say = n => moment?.tiebreak ? num(n) : POINT[n] ?? '40', won = padel && !moment?.tiebreak && (a > 3 || b > 3); return [side('home', 0), h('span.bug-mid', { key: 'mid' }, over ? 'End' : padel ? won ? 'Game' : `${say(a)} : ${say(b)}` : `${num(moment?.minute ?? 0)}′`, padel && score.sets[0] + score.sets[1] > 0 && !over ? h('small', `Sets ${score.sets.join(':')}`) : null), side('away', 1)]
  }
  // ---- the voice of the club, with the face it speaks of. What is said of a rally comes after its last ball. A goal is said large
  voice(m, t) {
    const l = m.timeline ?? []; let line = null; for (const c of m.commentary?.lines ?? []) { const o = l[c.moment]; if (o && t >= o.t + late(o)) line = c; else break } const o = line && l[line.moment], old = o ? t - o.t - (o.d ?? 0) : 0, p = o?.by && this.s.club.person(o.by), great = o && old < 6 ? large(m, o, p) : null, key = !o || old > 10 && o.kind !== 'end' || o.kind === 'end' && this.s.panel?.name === 'match' /* it says it all */ ? '' : `${line.moment}${great ? '!' : ''}`
    if (key === this.said) return; this.said = key; for (const c of [...this.third.children]) leave(c, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-2rem)' }], 220); if (!key) return; const side = o.side === 'away' ? 'a' : o.side === 'home' ? 'h' : ''
    const el = h('div.voice.plate', { class: `${side} ${great ? 'great-one' : ''}` }, h('span.stripes', { 'aria-hidden': 'true' }, h('i.a'), h('i.b'), h('i.c')), great ? h('span.voice-art', p ? body(p, { mood: 'joy' }) : pin('trophy')) : p ? head(p, { mood: o.how === 'smash' ? 'joy' : 'happy' }) : pin(m.sport !== 'soccer' ? 'padel' : ['half_time', 'end'].includes(o.kind) ? 'whistle' : 'soccer'), h('p', great && h('b.big', { style: { '--n': max(...String(p && m.sport === 'soccer' ? p.first : great).split(/[\s-]/).map(w => w.length + 1)) } }, great), h('span', { dir: 'auto' }, (great ? rest(line.text) : line.text).replace(/(\d)–(?=\d)/g, '$1\u2060–\u2060')))); this.third.append(el); hug(el.querySelector('p')); move(el, [{ opacity: 0, transform: 'translateX(-5rem)' }, { opacity: 1, transform: 'none' }], { ms: 640 }); const art = el.querySelector('.voice-art > *'); if (art) move(art, [{ transform: 'translateY(60%)' }, { transform: 'none' }], { ms: 760, wait: 160 })
  }
  // ---- seeing it again: to and fro, faster, still. (Live everybody sees the same second, so there is nothing to turn)
  track() {
    const line = this.line = h('div.tl', { role: 'slider', tabindex: '0', 'aria-label': 'Where in the match', 'aria-valuemin': '0', 'data-keys': true }, h('span.tl-way', this.at = h('i')), this.marks = h('span.tl-marks'), this.ball = h('i.tl-ball')); let on = false; const to = e => { const r = line.getBoundingClientRect(); this.jump((e.clientX - r.left) / r.width * this.o.long) }
    listen(line, 'pointerdown', e => { on = true; line.setPointerCapture?.(e.pointerId); to(e) }); listen(line, 'pointermove', e => { if (on && this.o) to(e) }); for (const t of ['pointerup', 'pointercancel']) listen(line, t, () => { on = false }); listen(line, 'keydown', e => { if (e.key !== ' ' && this.key(e.key)) { e.preventDefault(); e.stopPropagation() } })
    this.play = h('button.knob.plate', { onclick: () => { const { place, panel } = this.s; if (this.played) { if (panel?.name === 'match') this.s.shut(true); this.jump(0); place.pause?.(false) } else place.pause?.(!this.o.paused); this.s.sound('tick'); this.draw() } }); this.fast = h('button.knob.plate.fast', { onclick: () => { this.quick = !this.quick; this.s.place.speed?.(this.quick ? 2 : 1); this.s.sound('tick'); this.draw() } }); this.clock = h('span.tl-clock')
  }
  // the keys of a television, also without going to its buttons. → whether it was one
  key(k) { const { o } = this, d = STEPS[k]; if (!o || o.live || !d && k !== ' ') return false; if (d) this.jump(o.t + d); else this.play.click(); return true }
  get played() { const { o } = this; return !!o && !o.live && o.t >= o.long - 0.05 }
  jump(t) { const { place, club } = this.s, { m, o } = this; clearTimeout(this.after); t = max(0, min(o.long, t)); place.seek?.(t); this.moment({ i: club.shown(m, t).i }) } // (a world need not name the moment one jumped to)
  controls(m, o) {
    const k = min(1, o.t / max(1, o.long)); if (!this.line.isConnected) this.deck.replaceChildren(this.play, this.line, this.clock, this.fast); const does = this.played ? 'From the start' : o.paused ? 'Go on' : 'Stop'; if (this.play._is !== does) { this.play._is = does; this.play.setAttribute('aria-label', does); this.play.replaceChildren(this.played ? icon('redo') : o.paused ? h('i.tri') : h('i.two-bars')) } this.fast.textContent = this.quick ? '2×' : '1×'; this.fast.setAttribute('aria-label', this.quick ? 'Normal speed' : 'Twice as fast'); this.clock.textContent = mmss(o.t)
    this.at.style.transform = `scaleX(${k})`; this.ball.style.left = `${k * 100}%`; for (const [a, v] of [['now', Math.round(o.t)], ['max', Math.round(o.long)], ['text', mmss(o.t)]]) this.line.setAttribute(`aria-value${a}`, v)
    // a mark for each goal | game: only for what was, unless one has seen the whole match
    const all = known(this.s, m), l = (m.timeline ?? []).filter((x, i) => (all || i <= this.i) && ['goal', 'game'].includes(x.kind)), key = l.map(x => x.t).join(); if (key !== this.marked) { this.marked = key; this.marks.replaceChildren(...l.map(x => h('i', { class: x.side === 'away' ? 'a' : 'h', style: { left: `${x.t / max(1, o.long) * 100}%` } }))) }
  }
}
