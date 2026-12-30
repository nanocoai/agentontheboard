// SPDX-License-Identifier: Apache-2.0
// Who is that? The name over the head, with a dot (green: works, yellow: around, blue: away, grey: offline) and "AI" for an agent ("BOT" for a bot);
// from near also what they do right now. And what just happened to somebody rises over them: names.say(p, '+5 XP').
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { banter, chipOf, joined } from '../link/who.js'
import { CAST } from './crowd.js'
import { inside, leaves } from './frame.js'
import { Labels, pill, shout } from './labels.js'
const { max, min, hypot, exp, abs, sin } = Math, clamp = (x, a, b) => max(a, min(b, x)), smooth = t => t * t * (3 - 2 * t), MOST = phone ? 9 : 16, V = new T.Vector3()
export class Names {
  constructor(stage) { this.stage = stage; this.labels = new Labels(stage); this.says = []; this.t = 0; this.order = []; this.wait = 0 }
  // the top of the head of p
  top(p, out = V) {
    if (p.tip) return out.copy(p.tip) // (whoever lies on their back: where their head is)
    const { kit } = this.stage, r = p.robot; if (r) { r.point(r.model.pet ? 'body' : 'feeler', out); if (r.model.pet) out.y += 0.35; else out.y += 0.12 } else out.set(p.at.x, p.at.y + (kit.models[CAST[p.cast]]?.tall ?? 1.56) * (p.size ?? 1) * (p.sits ? 0.86 : 1) + 0.12, p.at.z)
    // softly: the feeler on the head swings, a sign must not
    const h = out.y - p.at.y; p.high = p.high === undefined || abs(h - p.high) > 0.9 ? h : p.high + (h - p.high) * this.soft; out.set(p.at.x + (r ? (out.x - p.at.x) * 0.35 : 0), p.at.y + p.high + (p.hatUp ?? 0), p.at.z + (r ? (out.z - p.at.z) * 0.35 : 0)); return out
  }
  // something flies up over somebody. tone: good, coin, late, calm
  say(p, text, { tone = 'good', long = 2.6, wait = 0 } = {}) { if (!p || this.says.length > 12) return; this.says.push({ p, text, tone, long, t: -wait, n: this.says.filter(s => s.p === p && s.t < s.long).length }) }
  // the lines that nobody said: an office can do without them
  jokes(p, text, o) { if (banter(this.stage.link?.feed)) this.say(p, text, o) }
  // the dot on somebody's sign
  dot(state) { return joined(this.stage.link?.feed) ? state : null }
  update(dt, camera) {
    this.t += dt; this.soft = 1 - exp(-dt * 7); const { stage, labels } = this, { people, game, tower, launch } = stage, c = camera.position, show = !launch?.film && game?.mode === 'me' && !people.hidden
    // who: the nearest ones whom one can see; looked up a few times a second
    this.wait -= dt; if (this.wait <= 0) { this.wait = 0.12; const l = []; if (show) for (const p of people.all) { if (!p.soul || p.you || !tower.looks[p.floor]) continue; const d = hypot(p.at.x - c.x, p.at.y + 0.9 - c.y, p.at.z - c.z), far = p.queue ? 24 : p.floor === game.me.floor ? 13.5 : 8; if (d < far) l.push([d - (p.queue ? 9 : 0) - (p.remote ? 3 : 0) - (p.named ? 0.6 : 0), p]) } l.sort((a, b) => a[0] - b[0]); const on = new Set(l.slice(0, MOST).map(q => q[1])); for (const p of this.order) p.named = on.has(p); for (const p of on) if (!this.order.includes(p)) { p.named = true; this.order.push(p) } }
    if (!show) for (const p of this.order) p.named = false; this.order = this.order.filter(p => { p.tag = clamp((p.tag ?? 0) + (p.named ? dt : -dt) * 4, 0, 1); return p.tag > 0 || p.named })
    // first how big each sign is and where it stands in the picture; the near ones keep their place, the others move up out of their way
    const e = camera.matrixWorld.elements, edge = 1 / camera.projectionMatrix.elements[0], l = this.order, rects = []; for (const p of l) {
      const at = this.top(p, p.sign ??= new T.Vector3()), d = p.signD = at.distanceTo(c), s = p.signS = clamp(d / 4.2, 0.74, 2.3), { soul } = p, state = p.remote ? 'working' : p.state, doing = this.doing(p), near = p.near = doing ? smooth(clamp((7.6 - d) / 1.6, 0, 1)) : 0; const chip = chipOf(soul?.person), dot = this.dot(state); p.keyN = `n ${soul.name} ${chip ?? ''} ${dot}`; p.keyD = near > 0 ? `d ${doing}` : null; p.pillN = () => pill({ text: soul.name, dot, chip }); p.pillD = () => pill({ text: doing, size: 27, weight: 600, ink: '#dfe6f5', paper: 'rgba(17,20,30,.55)', line: null, high: 42 })
      const x = at.x - c.x, y = at.y - c.y, z = at.z - c.z, deep = max(0.3, -(x * e[8] + y * e[9] + z * e[10])), wide = max(labels.wide(p.keyN) * 0.17 * s, p.keyD ? labels.wide(p.keyD) * 0.15 * s * near : 0) / 2 / deep, low = (0.05 * s + 0.02) / deep; p.rect = { x: (x * e[0] + y * e[1] + z * e[2]) / deep, y: (x * e[4] + y * e[5] + z * e[6]) / deep + low, w: wide, h: (0.17 + 0.135 * near) * s / deep, deep, order: d - (p.queue ? 1.5 : 0) + (p.lift_ > 0.03 ? 0.35 : 0) }
      const r = p.rect, to = inside(r.x, r.w, edge); p.stays = leaves(r.x, edge); r.x += to; p.aside = to * deep
    }
    for (const p of [...l].sort((a, b) => a.rect.order - b.rect.order)) { const r = p.rect; let up = 0; for (let k = 0; k < 4; k++) { const hit = rects.find(q => abs(q.x - r.x) < (q.w + r.w) * 0.97 && r.y + up < q.y + q.h && r.y + up + r.h > q.y); if (!hit) break; up = hit.y + hit.h + 0.004 - r.y } r.y += up; rects.push(r); const to = up * r.deep, most = 0.62 * p.signS; p.lift_ = p.lift_ === undefined ? min(to, most) : p.lift_ + (min(to, most) - p.lift_) * (1 - exp(-dt * 6)); p.full = clamp((p.full ?? 1) + (to > most + 0.02 ? -dt : dt) * 3, 0.0, 1) }
    for (const p of l) {
      const at = p.sign, d = p.signD, s = p.signS, a = smooth(p.tag) * smooth(clamp((d - 0.9) / 0.5, 0, 1)) * (1 - (p.robot?.gone ?? 0)) * (p.full ?? 1) * p.stays, { near, aside } = p, front = max(2.4, d * 0.62); p.over = 0.14 * s + 0.02 + p.lift_
      if (p.keyD) { labels.put({ key: p.keyD, draw: p.pillD(), x: at.x, y: at.y, z: at.z, high: 0.15 * s, side: aside, up: p.over, alpha: a * near, front }); p.over += 0.135 * s * near }
      labels.put({ key: p.keyN, draw: p.pillN(), x: at.x, y: at.y, z: at.z, high: 0.17 * s, side: aside, up: p.over, alpha: a, front }); p.over += 0.16 * s
    }
    for (const w of this.says) { w.t += dt; if (w.t < 0 || !show) continue; const { p } = w, at = this.top(p), d = at.distanceTo(c); if (d > 26) continue; const s = clamp(d / 4.2, 0.8, 3), k = clamp(w.t / w.long, 0, 1), a = smooth(clamp(w.t / 0.18, 0, 1)) * (1 - smooth(clamp((k - 0.7) / 0.3, 0, 1))), pop = 1 + 0.35 * exp(-w.t * 7) * sin(w.t * 18 + 1.2), ink = { good: '#ffe28a', coin: '#ffd23f', late: '#ff9a86', calm: '#ffffff', joy: '#9dffd0' }[w.tone] ?? '#ffffff'; labels.put({ key: `s ${w.tone} ${w.text}`, draw: shout({ text: w.text, ink }), x: at.x, y: at.y, z: at.z, high: 0.27 * s * pop, up: (p.tag ? p.over : 0.2 * s) + 0.16 * s + 0.34 * (1 - exp(-w.t * 1.7)) * (1 + s) / 2 + w.n * 0.27 * s, alpha: a }) }
    this.says = this.says.filter(w => w.t < w.long); labels.update(camera)
  }
  // the words under the name: what the feed says, short
  doing(p) { if (p.queue) return p.queue.waits[0]?.title ?? ''; if (p.state === 'working') return p.doing || ''; if (p.visit) return ''; return p.remote ? '' : p.state === 'offline' ? '' : p.state === 'away' ? 'away' : '' }
}
