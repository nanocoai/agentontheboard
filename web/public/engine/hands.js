// Mouse, keys, fingers, controller: one answer for all of them.
//   move  x right, z towards the viewer, -1 to 1        look  how far the view was turned (radians-ish)
//   act   held: space, left button, tap, A              calm  held: shift or E, right button, X or B
//   pointers: every finger or the mouse, with its place (-1 to 1), whether it is down, and `fresh` on the first frame
//   wheel: how many steps it turned; the same as scroll (points of the page) and squeeze (two fingers on a trackpad that go apart: more than 0)
import { phone } from './load.js'
// Two people at one screen (`two = true`): with two controllers everybody has one. With one, it belongs to the second person, and
// the first has the keys and the mouse. Without any, the second has these keys, and the first all others. -> out.second
const SECOND = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'ShiftRight', 'Period', 'Slash', 'NumpadEnter', 'Numpad0']), dead = v => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84
const grip = (pad, was = []) => { const on = i => !!pad.buttons[i]?.pressed; return { on, fresh: i => on(i) && !was[i], axes: pad.axes, value: i => pad.buttons[i]?.value ?? 0 } }
// somebody writes in a field, or a panel has the keys: then they are not for the world
const typing = e => !!e.target?.closest?.('input, textarea, select, [contenteditable], [data-keys]')
// Firefox opens its quick search with these two, and the search then has all other keys: not in the middle of a game (playing: is there one?).
// It goes by what a key writes, not by where the key is: on a Hebrew keyboard they are W and Q
const SEARCH = new Set(['/', "'"])
export class Hands {
  constructor(canvas, { stick = false, drag = true } = {}) {
    Object.assign(this, { canvas, stick, drag, keys: new Set(), hit: new Set(), pointers: new Map(), turn: [0, 0], last: phone ? 'touch' : 'mouse', wheel: 0, scroll: 0, squeeze: 0 })
    const place = e => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return; if (/^(Arrow|Space|Tab)/.test(e.code) || SEARCH.has(e.key) && this.playing?.()) e.preventDefault(); if (e.repeat) return; this.wake?.(); this.last = 'keys'; this.keys.add(e.code); this.hit.add(e.code) })
    addEventListener('keyup', e => this.keys.delete(e.code))
    addEventListener('blur', () => this.let())
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.let(); this.lost?.() } })
    canvas.addEventListener('contextmenu', e => e.preventDefault())
    canvas.addEventListener('pointerdown', e => {
      this.wake?.(); this.last = e.pointerType === 'touch' ? 'touch' : 'mouse'
      const [x, y] = place(e), p = { id: e.pointerId, x, y, x0: x, y0: y, down: true, fresh: true, button: e.button, touch: e.pointerType === 'touch', force: e.pressure || 0.5, since: performance.now(), far: 0, dx: 0, dy: 0 }
      // On a phone the left thumb walks, wherever it lands.
      if (p.touch && this.stick && x < -0.1 && y < 0.35 && ![...this.pointers.values()].some(q => q.walks)) p.walks = true
      this.pointers.set(e.pointerId, p); try { canvas.setPointerCapture(e.pointerId) } catch {}
    })
    canvas.addEventListener('pointermove', e => {
      const [x, y] = place(e), p = this.pointers.get(e.pointerId)
      if (!p) { if (e.pointerType !== 'touch') { this.last = 'mouse'; this.pointers.set(e.pointerId, { id: e.pointerId, x, y, x0: x, y0: y, down: false, far: 0, dx: 0, dy: 0 }) } return }
      p.dx += x - p.x; p.dy += y - p.y; p.far += Math.hypot(x - p.x, y - p.y); p.x = x; p.y = y; if (e.pressure) p.force = e.pressure
    })
    const up = e => { const p = this.pointers.get(e.pointerId); if (!p) return; p.down = false; p.ended = true; if (p.touch) p.gone = true }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1); if (e.ctrlKey) this.squeeze -= d; else this.scroll += d }, { passive: false })
    addEventListener('gamepadconnected', () => { this.last = 'pad' }); addEventListener('gamepaddisconnected', () => { this.padWas = null; this.lost?.() })
    this.padWas = null
  }
  let() { this.keys.clear(); for (const p of this.pointers.values()) if (p.down) { p.down = false; p.ended = true; if (p.touch) p.gone = true } }
  rumble(strong = 0.3, ms = 60) { const g = this.pad; g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong * 0.7, weakMagnitude: strong }).catch?.(() => {}); if (this.last === 'touch') navigator.vibrate?.(Math.min(18, ms * 0.25)) }
  read(dt) {
    const pads = [...(navigator.getGamepads?.() ?? [])].filter(g => g?.connected && g.mapping === 'standard'), shared = this.two && !pads.length, k = shared ? new Set([...this.keys].filter(c => !SECOND.has(c))) : this.keys, fresh1 = shared ? new Set([...this.hit].filter(c => !SECOND.has(c))) : this.hit
    const on = (...c) => c.some(x => k.has(x)), hit = (...c) => c.some(x => fresh1.has(x)), out = { move: [on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp')], look: [0, 0], act: on('Space', 'Enter'), calm: on('KeyE', 'ShiftLeft', 'ShiftRight'), press: hit('Space', 'Enter'), pause: hit('Escape', 'KeyP'), next: hit('KeyR'), up: on('Space', 'KeyE') - on('ShiftLeft', 'KeyQ'), run: on('ShiftLeft', 'ShiftRight'), codes: new Set(k), hits: new Set(fresh1), pointers: [], wheel: this.wheel, scroll: this.scroll, squeeze: this.squeeze, by: this.last, pad: null }
    if (this.two) out.second = this.other(pads.length > 1 ? pads[1] : pads[0])
    const pad = this.pad = this.two && pads.length < 2 ? null : pads[0]
    if (pad) {
      const g = grip(pad, this.padWas ?? []), b = g.on, fresh = g.fresh
      if (pad.buttons.some(x => x.pressed) || pad.axes.some(a => Math.abs(a) > 0.3)) { if (this.last !== 'pad') this.wake?.(); this.last = out.by = 'pad' }
      out.move[0] += dead(pad.axes[0]) + b(15) - b(14); out.move[1] += dead(pad.axes[1]) + b(13) - b(12)
      out.look[0] += dead(pad.axes[2] ?? 0) * dt * 2.6; out.look[1] += dead(pad.axes[3] ?? 0) * dt * 1.8
      out.act ||= b(0) || b(7); out.calm ||= b(2) || b(1) || b(6); out.press ||= fresh(0) || fresh(7); out.pause ||= fresh(9); out.next ||= fresh(3)
      out.up += (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0); out.pad = g
      this.padWas = pad.buttons.map(x => x.pressed)
    }
    for (const p of this.pointers.values()) {
      out.pointers.push({ ...p })
      if (p.walks) { const s = innerWidth / innerHeight, x = (p.x - p.x0) * s, y = p.y - p.y0, l = Math.hypot(x, y), m = Math.min(1, l / 0.26); if (l > 0.03) { out.move[0] += x / l * m; out.move[1] -= y / l * m } p.nub = [x, y, l] }
      else if (this.drag && p.down && (p.touch ? p.far > 0.03 : true)) { out.look[0] += p.dx * 1.7; out.look[1] -= p.dy * 1.1 }
      p.dx = p.dy = 0; p.fresh = p.ended = false; if (p.gone) this.pointers.delete(p.id)
    }
    const l = Math.hypot(...out.move); if (l > 1) { out.move[0] /= l; out.move[1] /= l }
    out.walks = [...this.pointers.values()].find(p => p.walks)
    // a second controller that is touched wants to play too
    if (!this.two && pads.length > 1 && pads[1].buttons.some(x => x.pressed)) out.knock = true
    this.hit.clear(); this.wheel = this.scroll = this.squeeze = 0
    return out
  }
  other(pad) {
    if (pad) { const g = grip(pad, this.padWas2 ?? []), m = [dead(pad.axes[0]) + g.on(15) - g.on(14), dead(pad.axes[1]) + g.on(13) - g.on(12)], l = Math.hypot(...m), out = { move: l > 1 ? m.map(v => v / l) : m, act: g.on(0) || g.on(7), press: g.fresh(0) || g.fresh(7), hits: new Set(), codes: new Set(), pad: g }; this.padWas2 = pad.buttons.map(x => x.pressed); return out }
    const on = (...c) => c.some(x => this.keys.has(x)), m = [on('ArrowRight') - on('ArrowLeft'), on('ArrowDown') - on('ArrowUp')], l = Math.hypot(...m) || 1; return { move: m.map(v => v / l), act: on('Enter', 'NumpadEnter'), press: this.hit.has('Enter') || this.hit.has('NumpadEnter'), hits: new Set([...this.hit].filter(c => SECOND.has(c))), codes: new Set([...this.keys].filter(c => SECOND.has(c))), pad: null }
  }
}
export { phone }
