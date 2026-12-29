// SPDX-License-Identifier: Apache-2.0
// For a screen on the office's wall (?tv): the house shows itself. The whole house, then one floor after the other, and from near
// whoever works there; whoever just finished something is on the screen first. Any key ends it.
const { random, sin, floor } = Math
export class Tv {
  constructor(s) { Object.assign(this, { s, on: false, t: 0, long: 0, n: 0 }) }
  start() { const { s } = this; if (this.on) return; s.office?.leave(); this.on = true; s.game.greet = s.game.opens = null; s.hint(''); s.link?.walk(false); document.body.classList.add('tv'); s.game.me.robot.group.visible = false; this.awake ??= () => { if (this.on && !document.hidden) navigator.wakeLock?.request('screen').then(l => { if (this.on) this.lock = l; else l.release() }).catch(() => {}) }; this.awake(); document.addEventListener('visibilitychange', this.awake); this.next() }
  stop() { const { s } = this; if (!this.on) return; this.on = false; document.removeEventListener('visibilitychange', this.awake); this.lock?.release().catch(() => {}); this.lock = null; document.body.classList.remove('tv'); s.game.me.robot.group.visible = true; s.link?.walk(true); s.eye.who = () => s.game.me.robot.at; s.game.go(s.game.me.floor); s.eye.turn = 0; s.eye.inTo = s.eye.start }
  // floors on which somebody is, the ones with most of them first
  get floors() { const { s } = this, l = new Map(); for (const p of s.people.all) if (p.soul && !p.you && ['working', 'around'].includes(p.state)) l.set(p.floor, (l.get(p.floor) ?? 0) + 1); return [...l].sort((a, b) => b[1] - a[1]).map(q => q[0]) }
  /** Somebody finished something: shall they be on the screen now? (director.js) */
  wants(p) { if (!p || p.floor === undefined || this.t < 3 || this.s.launch?.film) return false; if (this.p === p) return false; this.look(p); return true }
  // (on another floor: first the whole floor, then near. From near to near one would look through the boards between them)
  look(p) { const { s } = this, { eye } = s, near = eye.mode === 'floor' && p.floor !== eye.floor ? 0 : 0.85; this.p = p; this.t = 0; this.long = 11; eye.who = () => p.robot?.at ?? p.at; eye.go('floor', { floor: p.floor, near }); eye.inTo = near; s.game.mode = 'me' }
  next() {
    const { s } = this, k = this.n++, l = this.floors; this.t = 0; this.p = null; if (k % 4 === 0 || !l.length) { this.long = 14; s.eye.go('house', { floor: l[0] ?? 0 }); s.game.mode = 'tower'; return } const f = l[floor(k / 4 + k) % l.length]
    if (k % 4 === 2) { const who = s.people.all.filter(p => p.soul && !p.you && !p.trip && p.floor === f && p.state === 'working'), p = who[floor(random() * who.length)]; if (p) { this.look(p); return } } this.long = 13; s.eye.go('floor', { floor: f, near: 0 }); s.eye.inTo = 0; s.game.mode = 'me'
  }
  update(dt, any) { const { s } = this, { eye } = s; if (any) { s.game.show_(false); return } this.t += dt; if (eye.mode === 'house') { eye.a = 0.27 + sin(this.t * 0.2) * 0.12; if (eye.slides) eye.levelTo = (0.5 - 0.5 * Math.cos(this.t / this.long * Math.PI * 2)) * s.house.n } else { eye.turn = sin(this.t * 0.16) * 0.3; if (this.p && this.t > 1 && eye.mode === 'floor') eye.inTo = 0.85 } if (this.t > this.long && !s.launch?.film) this.next() }
}
