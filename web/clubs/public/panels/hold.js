// SPDX-License-Identifier: Apache-2.0
// A button one holds for a moment, for what cannot be taken back: buying, ringing the bell. Three lines run through it while it is
// held; whoever lets go early has done nothing. A key and a finger hold it alike. Somebody who cannot hold (a controller, a screen
// reader: they only "click") presses twice.
//   const b = new Hold({ ms: 900, done(el) {…} })     b.say('Hold to buy', price(55))     live(b)     round: the lines run round it
import { draw, h, leave, listen } from '../screens/dom.js'
const AWAY = { flat: { transform: 'translateX(-101%)' }, round: { strokeDashoffset: 100 } }, THERE = { flat: { transform: 'none' }, round: { strokeDashoffset: 0 } }
export class Hold {
  constructor({ ms = 900, done, sound, tell, cls = 'go wide tall', key = 'hold', round = false, twice = 'Press again to do it', short = 'Hold it a little longer' }) {
    Object.assign(this, { ms, done, sound, tell, twice, short, way: round ? 'round' : 'flat' }); this.lines = round ? [47, 43.500, 40].map((r, i) => draw('circle', { cx: 50, cy: 50, r, class: 'abc'[i], pathLength: 100, transform: 'rotate(-90 50 50)' })) : [h('i')]
    this.el = h('button.hold', { own: this, key, class: cls }, round ? draw('svg', { viewBox: '0 0 100 100', class: 'hold-ring', 'aria-hidden': 'true' }, ...this.lines) : h('i.hold-fill', { 'aria-hidden': 'true' }, this.lines), this.words = h('span.hold-say'))
    listen(this.el, 'pointerdown', e => { if (e.button) return; this.el.setPointerCapture?.(e.pointerId); this.start() }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) listen(this.el, t, () => this.stop())
    listen(this.el, 'keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); this.start() } }); listen(this.el, 'keyup', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.stop() } }); listen(this.el, 'contextmenu', e => e.preventDefault())
    listen(this.el, 'click', e => { if (e.detail || this.just && performance.now() - this.just < 700) return; if (this.armed) { this.arm(false); return this.finish() } this.arm(true) })
  }
  say(...words) { if (!this.armed) this.words.replaceChildren(...words.flat()); this.usual = words.flat(); return this }
  arm(on) {
    if (on !== !!this.armed) { const { el } = this, own = on ? this.label = el.getAttribute('aria-label') : this.label; if (own) el.setAttribute('aria-label', on ? this.twice : own); if (on) this.tell?.(this.twice) } // (who listens hears it too)
    this.armed = on; clearTimeout(this.wait); if (on) { this.words.textContent = this.twice; this.wait = setTimeout(() => this.arm(false), 4000) } else if (this.usual) this.words.replaceChildren(...this.usual)
  }
  run(from, to, how) { return this.lines.map(l => l.animate([from, to], how)) }
  start() { if (this.el.getAttribute('aria-disabled') === 'true' || this.anim) return; this.from = performance.now(); this.just = this.from; this.el.classList.add('held'); this.sound?.('hold'); this.anim = this.run(AWAY[this.way], THERE[this.way], { duration: this.ms, easing: 'cubic-bezier(.35,.1,.6,1)', fill: 'forwards' }); this.timer = setTimeout(() => this.finish(), this.ms); navigator.vibrate?.(8) }
  stop() {
    if (!this.anim) return; this.just = performance.now(); clearTimeout(this.timer); this.el.classList.remove('held'); const a = this.anim, k = Math.min(1, (performance.now() - this.from) / this.ms); this.anim = null; for (const l of a) l.cancel(); this.run(this.way === 'round' ? { strokeDashoffset: 100 * (1 - k) } : { transform: `translateX(${-101 * (1 - k)}%)` }, AWAY[this.way], { duration: 260, easing: 'ease-out' })
    if (k < 0.35) { const t = h('span.hold-tip', this.short); this.el.append(t); setTimeout(() => leave(t), 1300) }
  }
  finish() { clearTimeout(this.timer); for (const l of this.anim ?? []) l.cancel(); this.anim = null; this.just = performance.now(); this.el.classList.remove('held'); navigator.vibrate?.([12, 40, 18]); this.done?.(this.el) }
}
