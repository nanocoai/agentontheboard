// SPDX-License-Identifier: Apache-2.0
// The screens with a controller, and with the arrow keys: go to the button that lies in that direction. A presses, B goes back,
// LB and RB turn the tabs, the right stick scrolls, View (the small button on the left) reaches the row of round buttons.
// The world has the controller whenever no panel holds it (screens.busy). Both read it in the same frame, so a press belongs to who
// had the controller before it: B on a person opens the card and does not close it, B in the card closes it and opens nothing.
const FOCUS = 'a[href], button:not([disabled]), input, textarea, select, [tabindex="0"]'
export class Pad {
  constructor(s) { this.s = s; this.on = false; this.was = []; this.held = 0; this.dir = null; this.had = this.took = false; this.here = () => this.look(); addEventListener('gamepadconnected', this.here); if ([...navigator.getGamepads?.() ?? []].some(Boolean)) this.look() }
  close() { removeEventListener('gamepadconnected', this.here); cancelAnimationFrame(this.id); this.id = null }
  look() { if (this.id) return; const step = () => { this.id = requestAnimationFrame(step); this.read() }; this.id = requestAnimationFrame(step) }
  read() {
    const g = [...navigator.getGamepads?.() ?? []].find(g => g?.connected && g.mapping === 'standard') ?? [...navigator.getGamepads?.() ?? []].find(Boolean); if (!g) { if (this.id) { cancelAnimationFrame(this.id); this.id = null } return }
    const { s } = this, now = performance.now(), b = g.buttons.map(b => b.pressed), hit = i => b[i] && !this.was[i] && (this.took = true), [x = 0, y = 0, , ry = 0] = g.axes, { had } = this; if (b.some(Boolean) || Math.hypot(x, y) > 0.5) s.by('pad'); if (!b.some(Boolean)) this.took = false
    if (hit(8)) { if (this.on || s.panel) { this.on = false; s.panel ? s.shut() : s.home() } else { this.on = true; this.row.querySelector('button')?.focus() } }
    if (s.moments.holds) { if (hit(0) || hit(1)) s.moments.skip() } else if (had && s.busy && s.input === 'pad') {
      const box = this.box(); if (box && !box.contains(document.activeElement)) this.first(box); const d = b[14] ? [-1, 0] : b[15] ? [1, 0] : b[12] ? [0, -1] : b[13] ? [0, 1] : Math.hypot(x, y) > 0.55 ? Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)] : null, k = d ? d.join() : ''; if (!k) this.free = true
      // whoever walked up to somebody still holds the stick: it counts again once it was let go
      if (d && this.free && (k !== this.dir || now > this.held)) { this.go(d); this.held = now + (k !== this.dir ? 380 : 130) } this.dir = k; if (Math.abs(ry) > 0.2 && s.body) s.body.scrollTop += ry * 16
      if (hit(0)) { const a = document.activeElement; if (a && s.el.contains(a)) a.click(); if (s.panel) this.on = false /* the row did its work: when the panel closes, one walks again */ } if (hit(1)) { if (this.on && !s.panel) { this.on = false; s.home() } else if (s.waitCard.shown) s.waitCard.hide(); else if (s.panel) s.back(); else if (s.itemCard.held) s.itemCard.letGo() } if (hit(4) || hit(5)) this.turn(hit(5) ? 1 : -1)
    } this.was = b; this.had = s.busy && s.input === 'pad'; if (!this.had) this.free = false
  }
  // the round buttons; in a room of one's own those of the room
  get row() { const { ui, hud } = this.s; return ui?.homes.on ? ui.el : hud.dock }
  box() { const { s } = this; return s.ended.holds ? s.ended.el : s.waitCard.shown ? s.waitCard.el : s.side ?? (this.on ? this.row : s.itemCard.held ? s.itemCard.el : null) }
  first(box) { (box.querySelector('[data-first]') ?? box.querySelector('.body button:not([disabled]), .body a[href]') ?? box.querySelector(FOCUS))?.focus() }
  turn(way) { const l = [...this.s.side?.querySelectorAll('[role=tab]') ?? []]; if (!l.length) return; const i = l.findIndex(t => t.getAttribute('aria-selected') === 'true'), t = l[(i + way + l.length) % l.length]; t.click(); this.s.side.querySelector('[role=tab][aria-selected=true]')?.focus() }
  // to the left and to the right a slider and a list of choices change what they say
  slide(a, way) { const list = a.localName === 'select'; if (list) a.selectedIndex = Math.max(0, Math.min(a.options.length - 1, a.selectedIndex + way)); else way > 0 ? a.stepUp(2) : a.stepDown(2); a.dispatchEvent(new Event(list ? 'change' : 'input', { bubbles: true })) }
  // the nearest button in a direction: near counts, and to be in line counts more. → true when it went there
  go([dx, dy]) {
    const box = this.box() ?? this.s.el, a = document.activeElement; if (dx && a?.matches?.('input[type=range], select')) { this.slide(a, dx); return true } if (dx && a?.matches?.('[role=tab]')) { this.turn(dx); return true } const from = a && box.contains(a) && a !== box ? a.getBoundingClientRect() : null; if (!from) { this.first(box); return true } const cx = from.x + from.width / 2, cy = from.y + from.height / 2; let best = null, least = 1e9
    for (const e of box.querySelectorAll(FOCUS)) { if (e === a || e.tabIndex < 0 && e.getAttribute('role') !== 'tab' || e.offsetParent === null || e.closest('[inert]')) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; const gx = r.x > from.right ? r.x - from.right : r.right < from.x ? from.x - r.right : 0, gy = r.y > from.bottom ? r.y - from.bottom : r.bottom < from.y ? from.y - r.bottom : 0, ahead = dx ? (r.x + r.width / 2 - cx) * dx : (r.y + r.height / 2 - cy) * dy; if (ahead <= 4) continue; const along = dx ? gx : gy, aside = dx ? gy : gx, off = dx ? Math.abs(r.y + r.height / 2 - cy) : Math.abs(r.x + r.width / 2 - cx), far = along + aside * 4 + off * 0.35; if (far < least) { least = far; best = e } }
    if (!best) { const { body } = this.s; if (dy && body?.contains(a)) { body.scrollTop += dy * 90; return true } return false } best.focus({ preventScroll: true }); best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); this.s.sound('tick'); return true
  }
}
