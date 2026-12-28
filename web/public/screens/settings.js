// SPDX-License-Identifier: Apache-2.0
// What somebody chose for themselves, kept on this device only: sound, less motion, the language of numbers and dates, how fine
// the picture is, and what they have seen already. The world reads `screens.settings` too: settings.on(name => …) says what changed.
import { speak } from './words.js'
const KEY = 'aob.tower.screens', BASE = { sound: true, loud: 80, calm: 'auto', lang: '', quality: 'auto', toasts: 'all', seen: {}, done: {} }
export class Settings {
  constructor(s, store = null) { this.s = s; this.ears = new Set(); try { this.store = store ?? globalThis.localStorage } catch { this.store = null } let old = {}; try { old = JSON.parse(this.store?.getItem(KEY) ?? '{}') } catch {} this.all = { ...BASE, ...old, seen: { ...old.seen }, done: { ...old.done } }; for (const k of Object.keys(BASE)) if (k !== 'seen' && k !== 'done') Object.defineProperty(this, k, { get: () => this.all[k], set: v => this.set(k, v) }) }
  start() { this.still = matchMedia('(prefers-reduced-motion: reduce)'); this.still.addEventListener?.('change', () => this.use()); this.use() }
  on(fn) { this.ears.add(fn); return () => this.ears.delete(fn) }
  get quiet() { return this.calm === 'on' || this.calm === 'auto' && !!this.still?.matches }
  use() { document.documentElement.classList.toggle('calm', this.quiet); speak(this.lang) }
  save() { try { this.store?.setItem(KEY, JSON.stringify(this.all)) } catch {} }
  set(k, v) { if (this.all[k] === v) return; this.all[k] = v; this.save(); this.use(); for (const f of this.ears) f(k, v); this.s?.soon() }
  // things that only count once, for each office: seen('news', id), did('hat')
  get place() { return this.s?.link?.feed?.office?.id ?? '' }
  seen(what) { return this.all.seen[`${this.place} ${what}`] } see(what, value = true) { const k = `${this.place} ${what}`; if (this.all.seen[k] === value) return; this.all.seen[k] = value; this.save(); this.s?.soon() }
  did(what) { return !!this.all.done[`${this.place} ${this.s?.link?.me} ${what}`] } do(what) { const k = `${this.place} ${this.s?.link?.me} ${what}`; if (this.all.done[k]) return false; this.all.done[k] = 1; this.save(); return true }
}
