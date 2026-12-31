// SPDX-License-Identifier: Apache-2.0
// Who is that? In a floor everybody has a small sign: the name, a dot (green: works, yellow: around, blue: away, grey: offline),
// "AI" for an agent ("BOT" for a bot); from near, or under the pointer, also what they do (on a narrow window only who waits for you and who
// stands beside you: else it is a wall of words). In the picture of the whole house only you, and whoever
// waits for you. All signs are as big as text on a page, however far away the eye is. Who waits has an hourglass over the head.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { chipOf } from '../link/who.js'
import { inside, leaves } from '../office/frame.js'
import { pill, shout } from '../office/labels.js'
import { Names as Signs } from '../office/names.js'
const { max, min, abs, sign, exp, sin, tan, hypot, PI, round } = Math, clamp = (x, a, b) => max(a, min(b, x)), smooth = t => t * t * (3 - 2 * t), MOST = phone ? 16 : 34
export const LOOK = { day: { ink: '#3a3128', paper: 'rgba(255,252,246,.93)', line: 'rgba(96,74,46,.2)', soft: '#6b5d4c' }, evening: { ink: '#fff4e2', paper: 'rgba(48,38,30,.86)', line: 'rgba(255,240,214,.2)', soft: '#d9cdb9' } }
// the words that rise over somebody ("+5 merged"): letters cut out of paper, a sticker by day, a lit one in the evening
const CUT = { day: { edge: '#fffaf0', good: '#93370f', coin: '#764a02', late: '#a0221a', calm: '#3a3128', joy: '#1c5f3b' }, evening: { edge: 'rgba(48,36,27,.94)', good: '#ffd394', coin: '#ffd06b', late: '#ffab98', calm: '#fff4e2', joy: '#b9e8c6' } }
// what of the page lies over the picture
const CARDS = '.scr .left > *, .scr .right > *, .scr .low > *, #hint.on'
export class Names extends Signs {
  constructor(stage) { super(stage); this.v = new T.Vector3() }
  get hour() { return document.body.dataset.hour === 'evening' ? 'evening' : 'day' }
  top(p, out = this.v) { super.top(p, out); if (!p.robot) out.y += this.stage.house.raised(p.lift ?? p.floor); return out }
  // The page's cards, as places in the picture (its boxes are read twice a second: that is not free). A sign under one steps out of its way.
  // The faces of those who wait for you take more room to their right: somebody else's name there would look like theirs
  cards(dt, half) { this.read = (this.read ?? 0) - dt; if (this.read <= 0 || !this.boxes) { this.read = 0.5; this.boxes = [...document.querySelectorAll(CARDS)].map(e => [e.getBoundingClientRect(), e.classList.contains('queue') ? 44 : 0]).filter(([b]) => b.width > 8 && b.height > 8) } const u = 2 * half / innerHeight; return this.boxes.map(([b, more]) => ({ faces: more > 0, x: (b.x + (b.width + more) / 2 - innerWidth / 2) * u, w: ((b.width + more) / 2 + 5) * u, y: (innerHeight / 2 - b.bottom - 5) * u, h: (b.height + 10) * u })) }
  // [ points up, points aside ], or null: there is no room beside it. Under the upper cards a sign may cover a head, but never more
  beside(r, cards, px) {
    const at = (x, y) => cards.find(q => abs(q.x - x) < q.w + r.w && y < q.y + q.h && y + r.h > q.y + 0.01 * px), c = at(r.x, r.y); if (!c) return [0, 0]; if (c.y < 0) { const up = c.y + c.h - r.y; return at(r.x, r.y + up + px * 0.1) ? null : [up / px, 0] }
    const down = (r.y + r.h - c.y) / px, side = ((c.x < 0 ? 1 : -1) * (c.w + r.w) - (r.x - c.x)) / px; return down < min(46, r.tall * 0.5) ? [-down, 0] : !c.faces && abs(side) < 90 && !at(r.x + (side + sign(side)) * px, r.y) ? [0, side] : null
  }
  // who has a sign now
  want() {
    const { stage } = this, { people, game, eye, launch } = stage; if (launch?.film || game?.opens || eye.mode === 'shot') return []; const { hover } = game, whole = game.mode !== 'me', still = eye.k >= 0.86, l = []; if (!still) return l
    for (const p of people.all) { if (!p.soul && !p.you) continue; if (p.you) { if (game.me.robot.group.visible && (whole || p.floor === eye.floor) && eye.in < 0.72 && !game.tv?.on) l.push([-2, p]); continue } if (this.star && p !== this.star && p !== hover || (whole ? !p.queue && p !== hover : p.floor !== eye.floor || p.lift !== undefined)) continue; /* (star: one of them has a show just now: then the others have no sign, blood.js) */ l.push([(p.queue ? -1 : 0) + (p === hover ? -3 : 0) + p.at.distanceTo(eye.at) * 0.01, p]) } return l.sort((a, b) => a[0] - b[0]).slice(0, MOST).map(q => q[1])
  }
  update(dt, camera) {
    this.t += dt; this.soft = 1 - exp(-dt * 7); const { stage, labels } = this, { people, game, launch, eye } = stage, c = camera.position, e = camera.matrixWorld.elements, half = tan(camera.fov * PI / 360), show = !launch?.film, look = LOOK[this.hour]
    this.wait -= dt; if (this.wait <= 0) { this.wait = 0.1; const on = new Set(this.want()); for (const p of this.order) p.named = on.has(p); for (const p of on) if (!this.order.includes(p)) { p.named = true; this.order.push(p) } } if (!show) for (const p of this.order) p.named = false
    this.order = this.order.filter(p => { p.tag = clamp((p.tag ?? 0) + (p.named ? dt : -dt) * 5, 0, 1); return p.tag > 0 || p.named })
    // one: how many metres one point of the screen is there. All sizes below are points
    const one = at => 2 * half * max(0.5, -((at.x - c.x) * e[8] + (at.y - c.y) * e[9] + (at.z - c.z) * e[10])) / innerHeight, near = smooth(clamp((eye.in - 0.3) / 0.35, 0, 1)), whole = game.mode !== 'me', high = (phone ? 24 : 26) + 8 * near, edge = camera.aspect * half, rects = [], l = this.order, few = innerWidth < 640 && !game.tv?.on
    for (const p of l) {
      const at = this.top(p, p.sign ??= new T.Vector3()), s = p.signS = one(at), you = !!p.you, { soul } = p, state = you ? 'you' : p.remote ? 'working' : p.state, doing = you ? '' : this.doing(p), close = !few || p.queue || !you && p.floor === game.me.floor && hypot(p.at.x - game.me.pos.x, p.at.z - game.me.pos.z) < 2.4 ? 1 : 0, k = p.near = doing ? max(near * (p.close_ = p.close_ === undefined ? close : p.close_ + (close - p.close_) * this.soft), p === game.hover ? 1 : 0) : 0, name = you ? 'You' : soul.name, chip = chipOf(soul?.person), dot = this.dot(state); p.keyN = `h ${this.hour} ${name} ${chip ?? ''} ${dot}`; p.keyD = k > 0 ? `i ${this.hour} ${doing}` : null
      p.pillN = you ? () => pill({ text: name, ink: '#fff', paper: '#c4572f', line: 'rgba(255,255,255,.5)' }) : () => pill({ text: name, dot, chip, ink: look.ink, paper: look.paper, line: look.line }); p.pillD = () => pill({ text: doing, size: 27, weight: 600, ink: look.soft, paper: look.paper, line: null, high: 42 })
      const x = at.x - c.x, y = at.y - c.y, z = at.z - c.z, deep = max(0.5, -(x * e[8] + y * e[9] + z * e[10])), r = p.rect = { x: (x * e[0] + y * e[1] + z * e[2]) / deep, y: (x * e[4] + y * e[5] + z * e[6]) / deep, w: max(labels.wide(p.keyN) * high, p.keyD ? labels.wide(p.keyD) * high * 0.9 * k : 0) * s / 2 / deep, h: high * (0.94 + 0.76 * k) * s / deep, deep, tall: 1.25 / s, order: (you ? 0 : p.queue ? 1 : 2) + deep * 0.01 + (p.lift_ > 2 ? 0.05 : 0) }, to = inside(r.x, r.w, edge); p.stays = leaves(r.x, edge); r.x += to; p.aside = to * deep
    }
    // the first ones keep their place, the others move up out of their way
    const cards = this.cards(dt, half), soon = 1 - exp(-dt * 7)
    for (const p of [...l].sort((a, b) => a.rect.order - b.rect.order)) { const r = p.rect, px = p.signS / r.deep, room = this.beside(r, cards, px), [by, side] = room ?? [0, 0]; r.y += by * px; r.x += side * px; p.by_ = (p.by_ ?? side) + (side - (p.by_ ?? side)) * soon; p.aside += p.by_ * p.signS; let up = 0; for (let i = 0; i < 5; i++) { const hit = rects.find(q => abs(q.x - r.x) < (q.w + r.w) * 0.96 && r.y + up < q.y + q.h && r.y + up + r.h > q.y); if (!hit) break; up = hit.y + hit.h + 2 * px - r.y } r.y += up; const to = up / px + by, most = 74, lost = !room || to > most + 2 || up > 0 && cards.some(q => abs(q.x - r.x) < q.w + r.w && r.y < q.y + q.h && r.y + r.h > q.y) /* the signs below it pushed it under a card */; if (!lost) rects.push(r); p.lift_ = p.lift_ === undefined ? min(to, most) : p.lift_ + (min(to, most) - p.lift_) * soon; p.full = clamp((p.full ?? 1) + (lost ? -dt : dt) * 4, 0, 1) }
    for (const p of l) {
      const at = p.sign, s = p.signS, a = smooth(p.tag) * (p.full ?? 1) * p.stays * (1 - (p.robot?.gone ?? 0)), { near: k, aside } = p, front = whole ? 40 /* before every floor */ : 1.6 + 26 * s; let up = (high * 0.5 + 2 + p.lift_) * s
      if (p.keyD) { labels.put({ key: p.keyD, draw: p.pillD(), x: at.x, y: at.y, z: at.z, high: high * 0.9 * s, side: aside, up, alpha: a * k, front }); up += high * 0.8 * k * s } labels.put({ key: p.keyN, draw: p.pillN(), x: at.x, y: at.y, z: at.z, high: high * s, side: aside, up, alpha: a, front }); up += high * 0.5 * s; p.over = up
      if (p.queue && !p.trip) { const w = p.queue.waits[0], big = 46 + 4 * sin(this.t * 2.4); this.glass(at, w.cost, up + (big * 0.5 + 3) * s, big * s, aside, a, front) }
    }
    // a colleague somebody else waits for
    if (show && !whole && eye.k >= 1) for (const o of stage.queue?.more ?? []) { const p = people.staff?.by.get(o.to); if (!p || p.trip || p.floor !== eye.floor || p.queue) continue; const at = this.top(p), s = one(at); this.glass(at, o.cost, (p.tag ? p.over : 0) + 17 * s, 28 * s, p.aside ?? 0, 0.92, 1.6 + 26 * s) }
    const said = [...rects]; for (const w of this.says) { w.t += dt; if (w.t < 0 || !show) continue; const { p } = w; if (!whole && p.floor !== eye.floor) continue; const at = this.top(p), s = one(at), k = clamp(w.t / w.long, 0, 1), a = smooth(clamp(w.t / 0.18, 0, 1)) * (1 - smooth(clamp((k - 0.7) / 0.3, 0, 1))), pop = 1 + 0.35 * exp(-w.t * 7) * sin(w.t * 18 + 1.2), cut = CUT[this.hour], key = `s ${this.hour} ${w.tone} ${w.text}`, tall = (whole ? 30 : 37) * s, end = (p.tag ? p.over : 6 * s) + (62 + w.n * 40) * s
      // where it comes to rest there may be names: then that is over them, and it starts just below that
      const x = at.x - c.x, y = at.y - c.y, z = at.z - c.z, deep = max(0.5, -(x * e[8] + y * e[9] + z * e[10])), X = (x * e[0] + y * e[1] + z * e[2]) / deep, Y = (x * e[4] + y * e[5] + z * e[6]) / deep, W = labels.wide(key) * tall / 2 / deep; let over = 0; for (let i = 0; i < 4; i++) { const low = Y + (end + over - tall * 0.35) / deep, hit = said.find(q => q !== p.rect && abs(q.x - X) < q.w + W && low < q.y + q.h && low + tall * 0.7 / deep > q.y); if (!hit) break; over += (hit.y + hit.h - low) * deep + 2 * s } if (Y < half) over = min(over, max((half - Y) * deep - 58 * s - tall * 0.5, tall * 0.6) - end) /* (never under the page's upper row: there one cannot read it) */; said.push({ x: X, w: W, y: Y + (end + over - tall * 0.35) / deep, h: tall * 0.8 / deep }) /* (and what is said there is over what was said before it) */; w.over = w.over === undefined ? over : w.over + (over - w.over) * soon
      labels.put({ key, draw: shout({ text: w.text, ink: cut[w.tone] ?? cut.calm, edge: cut.edge, weight: 800, wide: 13, size: 44 }), x: at.x, y: at.y, z: at.z, high: tall * pop, up: end + w.over - (w.over > s ? 12 : 40) * exp(-w.t * 1.7) * s, alpha: a, front: whole ? 40 : 1.6 + 40 * s }) }
    this.says = this.says.filter(w => w.t < w.long); labels.update(camera)
  }
  // an hourglass on a white disc. Its sand falls in twelve steps; too late: it is red and shakes
  glass(at, cost, up, high, side, alpha, front) { const n = cost.late ? 12 : round(clamp(cost.share, 0, 1) * 12), shake = cost.late ? sin(this.t * 31) * high * 0.05 * max(0, sin(this.t * 2.1)) : 0; this.labels.put({ key: `g ${n}`, draw: hourglass(n / 12, n === 12), x: at.x, y: at.y, z: at.z, high, side: side + shake, up, alpha, front }) }
}
const hourglass = (gone, late) => (g, w, h) => {
  const x = w / 2, y = h / 2, R = h * 0.46; g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = late ? '#ffe1da' : '#fffaf0'; g.fill(); g.lineWidth = 3.4; g.strokeStyle = 'rgba(80,56,30,.16)'; g.stroke(); g.beginPath(); g.arc(x, y, R - 1.5, -PI / 2, -PI / 2 + PI * 2 * max(0.02, 1 - gone)); g.strokeStyle = late ? '#e0492f' : '#e39a2d'; g.lineWidth = 4; g.lineCap = 'round'; g.stroke()
  const a = h * 0.145, b = h * 0.235, bulb = d => { g.beginPath(); g.moveTo(x - a, y + d * b); g.lineTo(x + a, y + d * b); g.quadraticCurveTo(x + a, y + d * b * 0.36, x + 1.6, y); g.lineTo(x - 1.6, y); g.quadraticCurveTo(x - a, y + d * b * 0.36, x - a, y + d * b); g.closePath() }, sand = late ? '#e0492f' : '#eda83a'
  for (const [d, k] of [[-1, 1 - gone], [1, gone]]) { g.save(); bulb(d); g.fillStyle = '#efe3cd'; g.fill(); g.clip(); g.fillStyle = sand; if (d < 0) g.fillRect(x - a, y - b * 0.9 * k, a * 2, b); else g.fillRect(x - a, y + b - b * 0.86 * k, a * 2, b); g.restore() }
  g.strokeStyle = '#5b4630'; g.lineWidth = 4; g.lineCap = 'round'; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x - a - 2.5, y + d * b); g.lineTo(x + a + 2.5, y + d * b); g.stroke() } return min(1, (h + 4) / w)
}
