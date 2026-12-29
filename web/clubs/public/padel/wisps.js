// SPDX-License-Identifier: Apache-2.0
// Somebody moved, and their minutes fly: a light goes out of the chest, makes a turn in the air, dives through the glass, runs along a
// vein and into the heart of the whale, which answers with a beat and a ring of light over the whole court. A small "+25" stays where
// it left. What came in while this page was closed comes as one shower when it opens. While a ball is in play only the heart answers.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, exp, float, length, mix, normalize, positionGeometry, smoothstep, step, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { light as lit } from './colours.js'
import { add, quads } from './lamps.js'
import { clamp, mix as lerp, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, abs, cos, hypot, max, min, random, round, sin } = Math
const MOST = phone ? 14 : 26, TAIL = phone ? 12 : 22, STEPS = 150, AIR = 1.55, VEIN = 0.85, SHOWER = 6 // lights at once, dots of one, places of a way; seconds in the air and in the vein; seconds for all that came in meanwhile

export class Wisps {
  constructor(s) { Object.assign(this, { s, club: s.club, list: [], wait: [], late: 0, came: 0, signs: [] }); this.cut = uniform(0) }
  build() {
    const { s, club } = this, n = MOST * TAIL, g = quads(n, { at: new Float32Array(n * 4).fill(-50), hue: new Float32Array(n * 4) }); this.at = g.attributes.at; this.hue = g.attributes.hue; for (const a of [this.at, this.hue]) a.setUsage(T.DynamicDrawUsage)
    // one set of dots in two pictures: over the glass, and in the deep under it
    const make = under => {
      const m = new T.NodeMaterial(), A = attribute('at', 'vec4'), H = attribute('hue', 'vec4'), Q = varying(positionGeometry.xy), here = under ? step(A.y, 0) : step(this.cut, A.y), C = varying(H.xyz.mul(H.w).mul(under ? s.heart.dim(A.xyz) : float(1))), hot = varying(H.w); Object.assign(m, add, { blendDst: T.OneMinusSrcAlphaFactor }) // it lights up what is dark, and stands before what is bright
      m.vertexNode = Fn(() => { const v = cameraViewMatrix.mul(vec4(A.xyz.add(normalize(cameraPosition.sub(A.xyz)).mul(0.1)), 1)); return cameraProjectionMatrix.mul(vec4(v.xy.add(positionGeometry.xy.mul(A.w).mul(here)), v.zw)) })()
      m.fragmentNode = Fn(() => { const r = length(Q), k = r.oneMinus().max(0), core = exp(r.mul(r).mul(-70)).mul(smoothstep(0.7, 1, hot)), glow = k.mul(k).mul(float(0.045).div(r.mul(r).add(0.04))).add(k.mul(k).mul(k).mul(0.2)); return vec4(squash(C.mul(glow.min(0.95)).mul(1.9).add(vec3(1, 0.94, 0.82).mul(core).mul(3)).mul(under ? 1.5 : 1)), under ? 0 : glow.mul(hot).mul(0.8).add(core).min(0.95)) })()
      const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = under ? 4 : 12; mesh.name = under ? 'lights in the veins' : 'lights that fly'; return mesh
    }
    this.mesh = make(false); s.scene.add(this.mesh); s.twice.below.add(make(true)); this.box = document.createElement('div'); this.box.id = 'plus'; this.box.setAttribute('aria-hidden', 'true'); document.body.insertBefore(this.box, document.getElementById('words'))
    club.on('spark', o => this.moved(o.person, o.minutes)); document.addEventListener('visibilitychange', () => { if (!document.hidden && this.kept && s.place.mode === 'home') this.shower() }); return this
  }

  // ---- who moved
  moved(person, minutes) {
    const { s } = this; if (document.hidden || s.place.mode === 'film') { this.keep(person, minutes); return } if (s.on || s.watching) { s.heart.beat(1); s.heart.glad = 1; const o = s.heart.at.value; s.court.answer(o.x, o.z, 0.35); this.know(); return }
    this.give(person, minutes, 0, clamp(round(minutes / 15), 1, 5)); this.know()
  }
  // n lights for so many minutes, the first one after `wait` seconds
  give(person, minutes, wait, n, gap = 0.13) { this.late += minutes; for (let i = 0; i < n; i++) this.wait.push({ person, minutes: minutes / n, wait: wait + i * gap, sign: i ? 0 : minutes }) }
  // where somebody's light comes out: the chest of their robot, or somewhere on the steps
  chest(id) { const m = this.s.home.member(id), o = this.s.others.at(id); if (o) return V(o.x, 1.3, o.z); if (m && m.state !== 'off') return V(m.at.x, m.at.y + m.up + m.tall * 0.52, m.at.z).add(V(sin(m.turn), 0, cos(m.turn)).multiplyScalar(0.42)); const s = random() < 0.5 ? 1 : -1; return V(s * (6.2 + random()), 1.3, 9 - random() * 12) }

  // ---- what came in while nobody looked here
  // The page remembers what everybody has moved in this week, and not what lies in the tank: a new tank takes over what the old one had left,
  // and nobody moved that. So a light is always a minute that somebody moved.
  get counted() { const { club } = this, all = club.players.map(p => [p.id, club.moved(p.id).week]); return { week: all.find(([, w]) => w.start)?.[1].start ?? null, by: Object.fromEntries(all.map(([id, w]) => [id, w.counted])) } }
  know() { this.s.place.memory.set({ moved: this.counted }) }
  keep(person, minutes) { const l = this.kept ??= [], o = l.find(o => o[0] === person); if (o) o[1] += minutes; else l.push([person, minutes]) }
  // [who, minutes]: what is new since the page looked last. In a new week everything is; a page without a memory has only what it kept itself
  get fresh() { const was = this.s.place.memory.get().moved, now = this.counted; return !was?.by ? this.kept ?? [] : Object.entries(now.by).map(([id, n]) => [id, n - (was.week === now.week ? was.by[id] ?? 0 : 0)]).filter(o => o[1] > 0) }
  // The page opens, or is looked at again: the lights that came in since then, the friends' and mine, one after the other
  shower() {
    const { club, s } = this, l = club.tank.on === false ? [] : this.fresh; this.kept = null; this.know(); if (!l.length || s.on || s.watching) return
    const all = l.reduce((a, o) => a + o[1], 0), most = clamp(round(all / 10), l.length, MOST), room = SHOWER - AIR - VEIN - 0.3; let k = 0; for (const [person, n] of l.sort((a, b) => b[1] - a[1]).slice(0, MOST)) { const m = clamp(round(n / all * most), 1, 9); this.give(person, n, 0.2 + k / most * room, m, room / most); k += m }
  }

  // does the eye see this place on the glass, or does somebody stand before it?
  seen(at) {
    const { s } = this, { camera } = s.view, p = V().copy(at).project(camera); if (abs(p.x) > 0.94 || abs(p.y) > 0.94 || p.z > 1) return false
    return !s.home.list.some(m => { if (m.state === 'off' || m.at.distanceTo(camera.position) > at.distanceTo(camera.position)) return false; const lo = V().copy(m.at).project(camera), hi = V(m.at.x, m.at.y + 1.6, m.at.z).project(camera), half = (hi.y - lo.y) * 0.36 / camera.aspect; return abs(p.x - lo.x) < half && p.y > lo.y && p.y < hi.y })
  }
  // ---- the way of one light, worked out once: places at even times
  way(from) {
    const { ends, at } = this.s.heart, seen = new Map(ends.map(o => [o, this.seen(o.at)])), near = o => hypot(o.at.x - from.x, o.at.z - from.z) * 0.3 + (seen.get(o) ? 0 : 20) + random() * 2.5, end = ends.reduce((a, b) => near(b) < near(a) ? b : a), E = end.at, over = abs(from.x) > 5.2, high = over ? 4.4 : from.y + 0.9
    // the turn: round the place over the heart, lower and lower
    const C = V(at.value.x, over ? 2.3 : 1.7, at.value.z + 3.2), side = from.x > C.x ? 1 : -1, a0 = Math.atan2(from.z - C.z, from.x - C.x), R = 1.15 + random() * 0.5, l = [from, from.clone().lerp(C, 0.1).setY(from.y + 0.3), from.clone().lerp(C, 0.36).setY(high)]; for (let i = 1; i <= 7; i++) { const a = a0 - side * i / 7 * PI * 1.9; l.push(V(C.x + cos(a) * R, C.y + 0.35 * (1 - i / 7), C.z + sin(a) * R)) } l.push(E.clone().lerp(C, 0.3).setY(1.25), E.clone().setY(0)); const air = new T.CatmullRomCurve3(l, false, 'centripetal'); air.arcLengthDivisions = 90
    const pts = new Float32Array((STEPS + 1) * 3), p = V(), n = end.way.length - 1, middle = this.s.heart.world(0, -0.1, 0); for (let i = 0; i <= STEPS; i++) { const t = i / STEPS * (AIR + VEIN); if (t < AIR) air.getPointAt((t / AIR) ** 1.7, p); else { const u = clamp((t - AIR) / VEIN) * 1.12, j = (1 - min(1, u)) * n, k = min(n - 1, Math.floor(j)); if (u < 1) p.copy(end.way[k]).lerp(end.way[k + 1], j - k); else p.copy(end.way[0]).lerp(middle, (u - 1) / 0.12) } p.toArray(pts, i * 3) } return { pts, E, at }
  }
  start(o) {
    const { s } = this, from = this.chest(o.person), hue = lit(this.club.person(o.person)?.colour ?? '#ffb75e').map(v => v * 1.05 + 0.08), m = s.home.member(o.person); this.list.push({ ...this.way(from), t: 0, hue, minutes: o.minutes, size: clamp(0.7 + o.minutes / 40, 0.75, 1.3), in: false }); s.sparks.burst(from, V(0, 0.6, 0), phone ? 5 : 12, 1.2, hue, 0.012); s.sparks.flash(from, 0.8, hue, 0.4); s.song.wisp(this.came++ % 6, clamp(from.x / 7, -0.7, 0.7)); if (o.sign) { this.sign(o.person, from, o.sign); if (m?.state === 'here' && !m.move) s.home.does(m, 'cheer') }
  }
  // "+25", for a moment, over who gave it
  sign(person, at, n) { const e = document.createElement('b'); e.textContent = `+${n}`; this.box.append(e); this.signs.push({ e, at: V(at.x, at.y + 0.95, at.z), t: 0 }); if (this.signs.length > 6) this.signs.shift().e.remove() }

  // ---- once a frame
  update(real) {
    const { s, at, hue, list } = this; this.cut.value = s.heart.within ? -99 : 0; for (const o of this.wait) o.wait -= real; while (list.length < MOST) { const i = this.wait.findIndex(o => o.wait <= 0); if (i < 0) break; this.start(this.wait.splice(i, 1)[0]) }
    let k = 0; const long = AIR + VEIN; for (const o of list) {
      const was = o.t; o.t += real; const t = o.t; if (was < AIR && t >= AIR) { s.court.pulse(o.E.x, o.E.z, 0.9, o.hue); s.song.dip(clamp(o.E.x / 6, -0.6, 0.6)); if (!s.heart.within) s.sparks.burst(V(o.E.x, 0.05, o.E.z), V(0, 1.6, 0), phone ? 5 : 11, 1.5, o.hue, 0.012) } if (!o.in && t >= long - 0.03) { o.in = true; this.arrive(o) }
      for (let i = 0; i < TAIL; i++, k++) { const b = t - i * 0.0155, u = b / long; if (u <= 0 || u >= 1) { at.setXYZW(k, 0, -50, 0, 0); continue } const f = u * STEPS, j = min(STEPS - 1, Math.floor(f)), q = f - j, a = o.pts, p = j * 3, tail = 1 - i / TAIL, gold = smooth(AIR, long, b) * 0.6, grow = smooth(0, 0.16, b) * smooth(long + 0.02, long - 0.12, b), h = o.hue; at.setXYZW(k, lerp(a[p], a[p + 3], q), lerp(a[p + 1], a[p + 4], q), lerp(a[p + 2], a[p + 5], q), (i ? 0.24 * tail + 0.05 : 0.46) * o.size * grow); hue.setXYZW(k, lerp(h[0], 1.1, gold), lerp(h[1], 0.66, gold), lerp(h[2], 0.24, gold), (i ? 0.66 * tail ** 1.5 : 1.1) * grow) }
    }
    for (let i = list.length - 1; i >= 0; i--) if (list[i].t > long + TAIL * 0.0155) list.splice(i, 1); if (k || this.drawn) { for (; k < MOST * TAIL; k++) if (at.getY(k) > -40) at.setXYZW(k, 0, -50, 0, 0); at.needsUpdate = hue.needsUpdate = true; this.drawn = list.length > 0 }
    for (const o of this.signs) { o.t += real; const p = (this.p ??= V()).copy(o.at).project(s.view.camera); o.e.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - p.y) / 2 * innerHeight).toFixed(1)}px)`; o.e.classList.toggle('on', p.z < 1 && o.t < 1.7) } while (this.signs[0]?.t > 2.2) this.signs.shift().e.remove()
  }
  // the light is in the heart
  arrive(o) { const { s } = this, { heart, court } = s, a = o.at.value; this.late = max(0, this.late - o.minutes); if (!this.wait.length && this.list.every(q => q.in)) this.late = 0; heart.beat(1); heart.glad = min(1.6, heart.glad + 0.8); heart.slosh = 1; court.answer(a.x, a.z, s.on ? 0.3 : 1.25, [0.6 + o.hue[0] * 0.5, 0.36 + o.hue[1] * 0.3, 0.1 + o.hue[2] * 0.3]); s.song.taken(this.late > 0) }
  // everything of it was drawn once before the first picture
  warm(on) { const { at, hue } = this; for (let i = 0; i < 4; i++) { at.setXYZW(i, 0, on ? i % 2 ? 1 : -1 : -50, 6, on ? 0.2 : 0); hue.setXYZW(i, 1, 1, 1, 1) } at.needsUpdate = hue.needsUpdate = true }
}
