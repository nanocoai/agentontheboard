// SPDX-License-Identifier: Apache-2.0
// What somebody chose for themselves, kept on this device only: sound, less motion, the language of numbers and dates, how fine
// the picture is, which look the office has (house or tower: index.html reads it before the first picture), and what they have seen
// already. The world reads `screens.settings` too: settings.on(name => …) says what changed.
import { speak } from './words.js'
const KEY = 'aob.tower.screens', BASE = { sound: true, loud: 80, calm: 'auto', lang: '', quality: 'auto', building: '', toasts: 'all', seen: {}, done: {} }
export class Settings {
  constructor(s, store = null) { this.s = s; this.ears = new Set(); try { this.store = store ?? globalThis.localStorage } catch { this.store = null } let old = {}; try { const was = this.store?.getItem(KEY); this.known = !!was /* somebody who was here before */; old = JSON.parse(was ?? '{}') } catch {} this.all = { ...BASE, ...old, seen: { ...old.seen }, done: { ...old.done } }; for (const k of Object.keys(BASE)) if (k !== 'seen' && k !== 'done') Object.defineProperty(this, k, { get: () => this.all[k], set: v => this.set(k, v) }) }
  start() { this.still = matchMedia('(prefers-reduced-motion: reduce)'); this.still.addEventListener?.('change', () => this.use()); this.use() }
  on(fn) { this.ears.add(fn); return () => this.ears.delete(fn) }
  get quiet() { return this.calm === 'on' || this.calm === 'auto' && !!this.still?.matches }
  use() { document.documentElement.classList.toggle('calm', this.quiet); speak(this.lang) }
  save() { try { this.store.setItem(KEY, JSON.stringify(this.all)); this.kept = true } catch { this.kept = false } }
  set(k, v) { if (this.all[k] === v) return; this.all[k] = v; this.save(); this.use(); for (const f of this.ears) f(k, v); this.s?.soon() }
  /** The first time on this device? Whatever the office. */
  once(what) { if (this.all.seen[what]) return false; this.all.seen[what] = 1; this.save(); return true }
  // things that only count once, for each office: seen('news', id), did('hat')
  get place() { return this.s?.link?.feed?.office?.id ?? '' }
  seen(what) { return this.all.seen[`${this.place} ${what}`] } see(what, value = true) { const k = `${this.place} ${what}`; if (this.all.seen[k] === value) return; this.all.seen[k] = value; this.save(); this.s?.soon() }
  did(what) { return !!this.all.done[`${this.place} ${this.s?.link?.me} ${what}`] } do(what) { const k = `${this.place} ${this.s?.link?.me} ${what}`; if (this.all.done[k]) return false; this.all.done[k] = 1; this.save(); return true }
}
