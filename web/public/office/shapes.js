// Who makes the rooms: a few workers beside the page, so that the page never stands still for it. Where a browser gives none (or a
// worker does not start), the page does it itself, one room after the other.
import { shape } from './shape.js'
export class Shapes {
  constructor(hands) { this.open = []; this.asked = new Map(); this.id = 0; this.hands = []; this.alone = false; for (let i = 0; i < hands; i++) this.hire() }
  hire() {
    let w; try { w = new Worker(new URL('./shape-worker.js', import.meta.url), { type: 'module' }) } catch { this.alone = true; return } const h = { w, job: null, here: false }; this.hands.push(h)
    w.onmessage = ({ data }) => { if (data.here) { h.here = true; return } const { job } = h; h.job = null; if (job?.id === data.id) { this.asked.delete(job.id); data.wrong ? job.no(Error(data.wrong)) : job.yes(data.made) } this.next() }
    w.onerror = e => { e.preventDefault?.(); this.lost(h) }
  }
  // a worker that is gone: another one does its work, and without any the page does
  lost(h) { h.w.terminate(); this.hands = this.hands.filter(q => q !== h); if (h.job) this.open.unshift(h.job); h.job = null; if (!this.hands.length) this.alone = true; this.next() }
  /** One kind of room, as shape.js makes it. */
  ask(kind, what) { return new Promise((yes, no) => { const job = { id: ++this.id, kind, what, yes, no }; this.asked.set(job.id, job); this.open.push(job); this.next() }) }
  next() {
    for (const h of this.hands) if (!h.job && this.open.length) { h.job = this.open.shift(); h.w.postMessage({ id: h.job.id, kind: h.job.kind, what: h.job.what }) }
    if (this.alone && !this.hands.length && !this.busy && this.open.length) { this.busy = true; const job = this.open.shift(); setTimeout(() => shape(job.kind, job.what).then(job.yes, job.no).finally(() => { this.asked.delete(job.id); this.busy = false; this.next() })) }
  }
  // nothing more to make
  end() { for (const h of this.hands) h.w.terminate(); this.hands = []; this.alone = true }
}
