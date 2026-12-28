// SPDX-License-Identifier: Apache-2.0
// The patch of a flight as a picture. The sewing itself (sew.js) is done by a worker, so nobody waits for it; what was sewn once
// is kept for a while. No three.js in here: the panels use it too. The wall of the room FLIGHTS is in patchwall.js.
//   patchCanvas(number, { at, crew }, size)   a canvas, at once; the picture comes a moment later (canvas.ready is a promise).
//                                             at: when it was flown, crew: who was aboard or how many. Both empty: not flown yet
//   sewn(number, info, size, lit)             the pictures themselves: a promise of [colours, relief]
import { facts, ground, paint, relief, stitches } from './sew.js'
const waiting = new Map(), kept = new Map(), MOST = 9e6 /* points */; let hand, last = 0, queue = Promise.resolve()
const rest = ms => new Promise(r => setTimeout(r, ms))
// without a worker the page sews itself: four thousandths of a second, then a pause
const alone = ({ number, info, size, lit }) => queue = queue.then(async () => {
  const l = stitches(number, info), made = []; for (const [how, n, colour] of [[paint, size, l.edge], ...(lit ? [[relief, lit, 'rgb(127,127,127)']] : [])]) { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), work = how(g, l, n, 250); for (let end = performance.now() + 4; !work.next().done;) if (performance.now() > end) { await rest(12); end = performance.now() + 4 } if (lit) ground(g, colour, n); made.push(c) } return made
})
const give = job => { if (!hand) return alone(job).then(job.done); waiting.set(job.id, job); const { id, number, info, size, lit } = job; hand.postMessage({ id, number, info, size, lit }) }
function tailor() {
  if (hand !== undefined) return; hand = null; if (typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext?.('2d')) return
  try { const w = new Worker(new URL('./sew.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data: { id, made } }) => { const j = waiting.get(id); waiting.delete(id); j?.done(made) }; w.onerror = () => { hand = null; const l = [...waiting.values()]; waiting.clear(); l.forEach(give) }; hand = w } catch { /* then the page does it */ }
}
export function sewn(number, info, size, lit = 0) {
  tailor(); const { day, many } = info?.day === undefined ? facts(info) : info, key = [number, day, many, size, lit].join('|'), old = kept.get(key); if (old) { kept.delete(key); kept.set(key, old); return old.ready }
  const one = { made: null, points: size * size }; one.ready = new Promise(done => give({ id: ++last, number, info: { day, many }, size, lit, done: made => { one.made = made; done(made) } })); if (lit) return one.ready
  kept.set(key, one); let sum = 0; for (const [k, q] of [...kept].reverse()) { sum += q.points; if (sum > MOST && q !== one && q.made) { kept.delete(k); q.made.forEach(m => m.close?.()) } } return one.ready
}
export function patchCanvas(number, info = {}, size = 256) {
  const fine = size <= 256 ? 256 : size <= 512 ? 512 : 1024, c = document.createElement('canvas'), { day, many } = facts(info), n = Math.round(Math.min(1024, size)); c.width = c.height = n; c.className = 'sewn'
  const put = ([picture]) => { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, n, n); g.drawImage(picture, 0, 0, n, n) }, ready = sewn(number, { day, many }, fine), now = kept.get([number, day, many, fine, 0].join('|'))?.made; if (now) put(now); c.ready = now ? ready : ready.then(put); return c
}
