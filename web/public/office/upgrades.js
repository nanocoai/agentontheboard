// SPDX-License-Identifier: Apache-2.0
// What the office bought together stands in the tower for everybody: the espresso bar in every kitchen, a wall of plants and a neon
// skyline in the rooms of the teams, an aquarium in the garden, more games in the play hall, a corner to sit in front of the board,
// the disco ball under the dome with its light on everything, and the board with the names of those who gave. What is still being
// paid for stands in the lobby as a ghost of light that fills up from the ground, as high as the coins reach; a small sign in front
// of it says how many are missing, and there one can give some.
//   upgrades.update(dt, camera)      once in every frame, before items.draw
//   upgrades.set(list)               from feed.shop.upgrades; it does so by itself whenever the feed has something new
//   upgrades.party(seconds)          the ball turns faster and its light is brighter
//   upgrades.where(id) → { place, at: Vector3, turn, box } or null: the first place of it, to walk there or to show it
// The rooms of a kind are all alike, so a thing has one place in each kind; where it stands nobody can walk (tower.kinds[…].info.hard).
import * as T from 'three/webgpu'
import { Fn, attribute, float, mix, normalize, positionGeometry, positionWorld, step, texture, varying, vec2, vec4 } from 'three/tsl'
import { MOVES } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { disco } from './disco.js'
import { Herd, Stock } from './herd.js'
import { lighten } from './items.js'
import { FH, KINDS, MID, SEG, gateAngle } from './plan.js'
import { FONT } from './sheets.js'
import { inTower, turnInTower } from './where.js'
import { MIRROR } from './many.js'
const { sin, cos, min, max, abs, exp, atan2, hypot, round, PI } = Math, V = new T.Vector3(), W = new T.Vector3(), BALL = new T.Sphere(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), TILT = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.62)
// two ways to say where something stands in a room, both for the middle of its back: on a ring around the open middle (metres from
// it, angle from the middle of the room, how much it turns away from looking to the middle), or along a side wall (-1 the left one,
// 1 the right one as one comes in; along the left wall x counts outwards from its middle, along the right one inwards)
const ring = (r, a, turn = 0, more = {}) => () => ({ x: r * sin(a), z: MID - r * cos(a), turn: turn - a, ...more }), wall = (q, x, y = 0, off = 0.085, more = {}) => kind => { const h = KINDS[kind].size * SEG / 2, n = [-q * cos(h), -sin(h)]; return { x: q * sin(h) * MID + n[0] * off + n[1] * x, y, z: MID - cos(h) * MID + n[1] * off - n[0] * x, turn: atan2(n[0], n[1]), ...more } }
const PLACES = {
  'upgrade-espresso-bar': { kitchen: ring(7.74, -0.2) },
  'upgrade-snack-bar': { play: ring(11.2, 0.3) },
  'upgrade-arcade-corner': { play: wall(1, 1.93) },
  'upgrade-aquarium': { garden: wall(1, 0.7) },
  'upgrade-living-wall': { meet: wall(-1, -3.12), desks: wall(1, 2.25) },
  'upgrade-skyline': { garden: wall(-1, 0.35, 1.72), desks: wall(-1, -0.2, 1.75, 0.13) },
  'upgrade-lounge': { bigboard: ring(9.15, -0.23) },
  'upgrade-donor-wall': { bigboard: wall(1, 3.86) }
}
// where these stand in a made-up tower that has no lobby, and where something stands that this page does not know (a present)
const ELSE = { 'upgrade-lounge': { play: ring(8.6, 0.02) }, 'upgrade-donor-wall': { theatre: ring(7.6, -0.42, 0.5) } }, SPARE = [{ bigboard: ring(13.7, -0.42) }, { bigboard: ring(13.7, 0.42) }, { meet: ring(13.9, -0.17) }]
// where its sign stands, in the frame of the thing (without a word here: at its right front corner)
const SIGNS = { 'upgrade-arcade-corner': [-0.98, 0.85], 'upgrade-snack-bar': [-1.24, 0.86], 'upgrade-donor-wall': [-0.92, 0.6], 'upgrade-living-wall': [0.95, 0.68], 'upgrade-skyline': [0.95, 1.05], 'upgrade-aquarium': [-0.5, 1.2] }
const DISCO = 'upgrade-disco', BOARD = 'upgrade-donor-wall', NAMES = { at: [0, 1.765, 0.07], w: 0.94, h: 0.68, lines: 8, title: 'Thank you!' }
export class Upgrades {
  constructor(stage) {
    Object.assign(this, { stage, items: stage.items, all: new Map(), by: new Map(), solid: new Set(), ghosts: [], fun: 0, turned: 0, bright: 0, pace: 0.05, changed: true, quiet: true }); this.board = this.names()
    stage.link?.on('feed', n => { if (['shop', 'people', 'full'].some(k => n.has(k))) this.changed = true })
  }
  names() { return new Board(this.stage) }
  // ---- what there is
  set(list) {
    const { items } = this, seen = new Set(); let spare = 0, again = false; for (const u of list ?? []) {
      const name = items.find(u.item ?? u.id) ?? 'present', to = u.done ? 1 : u.goal > 0 ? min(0.97, max(0, (u.funded ?? 0) / u.goal)) : 0; let o = this.all.get(u.id); seen.add(u.id); if (!o || o.name !== name) { this.all.set(u.id, o = { id: u.id, name, part: this.quiet ? to : 0, to, shine: 0, is: 'none', places: name === DISCO ? null : PLACES[name] ?? SPARE[spare++ % SPARE.length] }); again = true }
      if (to > o.to + 1e-4 && !this.quiet) o.gift = true; Object.assign(o, { to, say: u.name ?? u.id, have: u.funded ?? 0, goal: u.goal ?? 0 })
    }
    for (const id of this.all.keys()) if (!seen.has(id)) { this.all.delete(id); again = true }
    // everybody who gave for anything is on the board, whoever gave most first
    const gave = new Map(), { link } = this.stage; for (const u of list ?? []) for (const [id, n] of Object.entries(u.donors ?? {})) gave.set(id, (gave.get(id) ?? 0) + n); this.board.write([...gave].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id, n]) => [link?.person?.(id)?.name ?? id, n])); this.quiet = false; if (again) this.lay()
  }
  spots(name, places) { const { tower } = this.stage, has = k => tower.byFloor.some(l => l.some(p => p.room && p.kind === k)), out = []; let l = Object.entries(places ?? {}).filter(([k]) => has(k)); if (!l.length) l = Object.entries(ELSE[name] ?? {}).filter(([k]) => has(k)); for (const [kind, f] of l) for (const p of tower.byFloor.flat()) if (p.room && p.kind === kind) out.push([p, f(kind)]); return out.sort((a, b) => a[0].floor - b[0].floor) }
  // every thing gets its places: one that is there stands in every room of its kind, one that is being paid for only in the first
  lay() {
    const { items, stage: { tower } } = this; this.by = new Map(); this.shown = null; this.ghosts = []; for (const o of this.all.values()) {
      o.is = this.now(o); o.first = null; if (o.is === 'none') continue; const there = o.is === 'there', size = items.size(o.name); if (o.name === DISCO) { if (!there) this.sign(o, null, (a => ({ x: cos(a) * 5.25, y: tower.floors * FH, z: sin(a) * 5.25, turn: atan2(cos(a), sin(a)) }))(gateAngle(tower.floors) + 2.1)); continue }
      for (const [p, s] of this.spots(o.name, o.places).slice(0, there ? 1e4 : 1)) {
        const { info } = tower.kinds[p.kind], deep = size.d / 2, cs = cos(s.turn), sn = sin(s.turn), mx = s.x + sn * deep, mz = s.z + cs * deep, on = (x, z) => [s.x + cs * x + sn * z, s.z - sn * x + cs * z]; let y = s.y ?? 0; if (info.ground && !y) { y = 1e3; for (const a of [-1, 0, 1]) for (const b of [0, 1, 2]) y = min(y, info.ground(...on(a * size.w / 2, b * deep))); y = max(0, y) }
        const at = inTower(p.A, p.floor, s.x, y, s.z, new T.Vector3()), turn = turnInTower(p.A, s.turn), t = { o, q: items.fixed(o.name, { at, turn, place: p }), c: inTower(p.A, p.floor, mx, y + size.h / 2, mz, new T.Vector3()), r: size.r }; (this.by.get(p.id) ?? this.by.set(p.id, []).get(p.id)).push(t); o.first ??= { place: p, at, turn, box: [mx, mz, size.w / 2, deep, s.turn] }
        if (o.name === BOARD && !this.shown) this.shown = { at, turn, t }
        if (there) this.hard(p.kind, o.name, [mx, mz, size.w / 2, deep, s.turn, size.h], y); else { const [x, z] = on(...(SIGNS[o.name] ?? [size.w / 2 + 0.3, size.d - 0.08])); V.copy(at); inTower(p.A, p.floor, x, info.ground?.(x, z) ?? 0, z, W); this.sign(o, p, { x: W.x, y: W.y, z: W.z, turn }) }
      }
    }
  }
  now(o) { return o.part >= 1 ? 'there' : o.part > 0 || o.to > 0 ? 'ghost' : 'none' }
  sign(o, place, { x, y, z, turn }) { const at = new T.Vector3(x, y, z), q = new T.Quaternion().setFromAxisAngle(Y, turn); this.ghosts.push(o.sign = { o, at, place, q: q.clone().multiply(TILT), t: this.items.fixed('sign-stand', { at, turn, place }), top: new T.Vector3(x, y + 1.0, z), room: Array.from(this.items.within(at, place)) }) }
  hard(kind, name, box, y) {
    const key = `${kind} ${name}`; if (this.solid.has(key) || y > 0.9) return; this.solid.add(key); const { tower, people } = this.stage; tower.kinds[kind].info.hard.push(box); for (const w of [people?.staff?.ways, this.items.pets.ways_]) w?.nets.delete(kind)
  }
  where(id) { const o = this.all.get(id); return o?.first ?? (o?.sign && o.is === 'ghost' ? { place: null, at: o.sign.at, turn: 0, box: null } : null) }
  party(seconds = 20) { this.fun = max(this.fun, seconds) }
  // what one can do here: give coins, at the sign or beside the ghost itself
  find(see, me) {
    for (const g of this.ghosts) { const { o, at } = g, f = o.first; if (o.is !== 'ghost' || at.distanceTo(me.pos) > 6) continue; const say = `Give coins: ${o.say}`; see('upgrade', o.id, at, 1.9, say, { up: 1.15, bias: -0.1 }); if (!f?.box) continue
      const [, , hx, hz] = f.box, ct = cos(f.turn), st = sin(f.turn), dx = me.pos.x - f.at.x - st * hz, dz = me.pos.z - f.at.z - ct * hz, u = max(-hx, min(hx, dx * ct - dz * st)), v = max(-hz, min(hz, dx * st + dz * ct)), e = g.edge ??= new T.Vector3(); e.set(f.at.x + st * hz + u * ct + v * st, at.y, f.at.z + ct * hz - u * st + v * ct); see('upgrade', o.id, e, 1.3, say, { up: 1.15 }) }
  }
  // what somebody gives comes in: it grows as far as the coins reach
  grow(dt) {
    const { items } = this; let again = false; for (const o of this.all.values()) {
      if (o.gift) { o.gift = false; this.coins(o) } if (o.part < o.to) { o.part = min(o.to, o.part + dt * (0.1 + 0.25 * (o.to - o.part))); if (o.part >= 1) { o.shine = 1; this.ready(o) } } else if (o.part > o.to) o.part = o.to; if (o.shine > 0) o.shine = max(0, o.shine - dt * 0.45); if (o.is !== this.now(o)) again = true; o.code = o.part < 1 ? items.upTo(o.name, o.part) : o.shine * o.shine
    } if (again) this.lay()
  }
  // ---- in every frame
  update(dt, camera) {
    const { link, office, tower, market } = this.stage, { items } = this; if (this.changed && link?.feed?.shop) { this.changed = false; this.set(link.feed.shop.upgrades) } if (office && !this.told) { this.told = true; office.add((see, me) => this.find(see, me)) }
    const c = camera.position, free = tower.bent.value > 1e-4 || tower.apart.value > 0, k = phone ? 0.6 : 1; this.grow(dt)
    if (this.by.size) for (const p of tower.near) { const l = this.by.get(p.id); if (l) for (const t of l) { const d = (tower.apart.value ? tower.driftNow(p.floor, V.copy(t.c)) : t.c).distanceTo(c); if (!free && !this.seen(t.c, t.r * 1.1)) continue; t.q.R[11] = t.o.code; items.put(t.q, d < 5.5 * k && !tower.quick && !phone ? 0 : d < 17 * k ? 1 : 2, d < 20 && t.o.part > 0.1, camera); if (t === this.shown?.t && t.o.part >= 1 && d < 16) this.board.show(this.shown, t.q.R) } }
    if (!free) for (const g of this.ghosts) { const { o } = g, d = g.top.distanceTo(c); if (o.is !== 'ghost' || d > 15 * k || !this.seen(g.top, 1.1)) continue; items.put(g.t, d < 5 * k ? 0 : 1, d < 12, camera); if (market?.on) market.prints?.put('sign', { at: g.top, q: g.q, size: 2.15, room: g.room, glow: office?.near?.id === o.id && office.near.kind === 'upgrade' ? 0.5 : 0.12, ...(o.label?.is === `${o.have} ${o.goal} ${o.say}` ? o.label : o.label = this.label(o)) }, camera) }
    this.push(); this.dance(dt, camera); this.board.draw()
  }
  seen(at, r) { const { frustum } = this.stage.tower; if (!frustum) return true; BALL.center.copy(at); BALL.radius = r; return frustum.intersectsSphere(BALL) }
  // what is written on the sign: its name, the coins, a bar
  label({ say, have, goal }) {
    return { is: `${have} ${goal} ${say}`, key: `fund ${have} ${goal} ${say}`, draw: (g, w, h) => {
      const text = (t, x, y, size, c, most) => { let s = size; do g.font = `800 ${s}px ${FONT}`; while (g.measureText(t).width > most && --s > 10); g.fillStyle = c; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(t, x, y); return g.measureText(t).width }
      g.fillStyle = '#12242e'; g.fillRect(0, 0, w, h); text(say, 18, 25, 27, '#e2f8ff', w - 36); g.fillStyle = '#f5b733'; g.beginPath(); g.arc(29, 55, 10, 0, 7); g.fill(); g.fillStyle = '#b96f0a'; g.beginPath(); g.arc(29, 55, 4.6, 0, 7); g.fill(); text(`${have} / ${goal}`, 47, 56, 24, '#ffe9b8', w - 64)
      g.fillStyle = '#081318'; g.beginPath(); g.roundRect(18, 72, w - 36, 12, 6); g.fill(); g.fillStyle = '#62dcff'; g.beginPath(); g.roundRect(18, 72, max(12, (w - 36) * min(1, have / max(1, goal))), 12, 6); g.fill()
    } }
  }
  // nobody walks through what is half built (the boxes of the rooms are for all rooms of a kind, a ghost stands in one only)
  push() {
    const { game } = this.stage, me = game?.me; if (game?.mode !== 'me' || me?.mode !== 'walk' || !this.ghosts.length) return; for (const { o, place } of this.ghosts) {
      const f = o.first; if (!f?.box || !place || o.is !== 'ghost' || me.floor !== place.floor || f.at.y - place.floor * FH > 0.9) continue; const [, , hx, hz] = f.box, t = f.turn, ct = cos(t), st = sin(t), cx = f.at.x + st * hz, cz = f.at.z + ct * hz, dx = me.pos.x - cx, dz = me.pos.z - cz, u = dx * ct - dz * st, v = dx * st + dz * ct, ex = hx + 0.3, ez = hz + 0.3; if (abs(u) >= ex || abs(v) >= ez) continue
      let nu = u, nv = v; if (ex - abs(u) < ez - abs(v)) nu = (u < 0 ? -1 : 1) * ex; else nv = (v < 0 ? -1 : 1) * ez; me.pos.x = cx + nu * ct + nv * st; me.pos.z = cz - nu * st + nv * ct
    }
  }
  // somebody gave: coins jump out of it, and it grows; when nothing is missing any more it is there with stars
  near(o, far) { const at = o.first?.at ?? o.sign?.at, { me } = this.stage.game ?? {}; return at && me && at.distanceTo(me.pos) < far ? at : null }
  coins(o) { const at = this.near(o, 14), { bits, noise } = this.stage; if (!at) return; const s = this.items.size(o.name); bits?.burst({ at: V.set(at.x, at.y + max(0.5, s.h * o.part), at.z), kind: 'coin', n: 12, fast: 1.5, up: 3 }); noise?.coin?.(at) }
  ready(o) { const at = this.near(o, 26), { bits, noise } = this.stage; if (o.name === DISCO) this.party(40); if (!at) return; const s = this.items.size(o.name); for (const kind of ['star', 'paper']) bits?.burst({ at: V.set(at.x, at.y + min(2, s.h * 0.8), at.z), kind, n: kind === 'star' ? 30 : 60, fast: 3, up: 4 }); noise?.fanfare?.(at) }
  // the disco ball under the dome, and its light
  dance(dt, camera) {
    const { tower, items } = this.stage, k = 1 - exp(-dt * 1.6), fun = this.fun > 0 ? 1 : 0; let ball = null; for (const o of this.all.values()) if (o.name === DISCO) ball = o; if (ball && ball.is !== 'none') items.add(DISCO, { at: V.set(0, tower.floors * FH + 5.16 - items.size(DISCO).hi[1], 0), turn: this.turned * 0.4, built: ball.part, glow: ball.shine }, camera)
    this.fun = max(0, this.fun - dt); this.bright += ((ball?.is === 'there' && tower.bent.value <= 1e-4 && !tower.apart.value ? 2.6 + fun * 3.4 : 0) - this.bright) * k; this.pace += ((fun ? 0.4 : 0.05) - this.pace) * k; this.turned += dt * this.pace; disco.turn.value = this.turned; disco.power.value = this.bright < 0.01 ? 0 : this.bright
  }
}
// The names of those who gave: a picture written once, on the board over the cups
export class Board {
  // most: how many of them can hang in the picture at once
  constructor(stage, most = 2) {
    this.stage = stage; const { w, h } = NAMES, c = this.paper = document.createElement('canvas'), k = phone ? 1 : 2; c.width = 384 * k; c.height = round(384 * k * h / w); this.k = k; const t = this.ink = new T.CanvasTexture(c); Object.assign(t, { colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: phone ? 4 : 10 })
    const one = [0, 0, 127, 0], stock = new Stock().add('names', { a: { position: new T.BufferAttribute(new Float32Array([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0]), 3), normal: new T.BufferAttribute(new Int8Array([...one, ...one, ...one, ...one]), 4, true) }, index: new T.BufferAttribute(new Uint32Array([0, 1, 2, 0, 2, 3]), 1) }).seal(); this.herd = new Herd(stage.picture.renderer, stock, this.paint(), most, 'names of those who gave').set(m => { m.layers.enable(MOVES); m.layers.enable(MIRROR) }); this.part = this.herd.part('names'); stage.tower.group.add(this.herd.group); this.R = new Float32Array(16); this.herd.begin(); lighten(this.herd); this.write([])
  }
  paint() {
    const { tower, light } = this.stage, m = new T.NodeMaterial(), P0 = tower.set(positionGeometry, attribute('normal', 'vec4').xyz), v = tower.common(m, null, 'thing', { ...P0, i1: vec4(1) }), at = varying(positionGeometry.xy.div(vec2(NAMES.w, NAMES.h)).add(0.5)), E = v.E(0)
    m.fragmentNode = Fn(() => { const P = positionWorld, V = v.V(), N = normalize(v.N), ink = texture(this.ink, at).rgb, lit = step(0.09, ink.g); return tower.finish(tower.shade({ N, V, albedo: ink, rough: float(0.4), metal: float(0), held: float(1.5), coat: float(0.7), coatRough: float(0.12), light: E, sun: tower.sunSeen(v.Q, v.w, N, true), shine: float(1), see: (R, r) => tower.sees(v.Q, R, r, v.w, v.tone, v.hallTone) }).add(ink.mul(mix(float(0.25), float(1.5), lit)).mul(light.lamps)), P) })(); return m
  }
  write(names) {
    const key = JSON.stringify(names.slice(0, NAMES.lines + 1)) + names.length; if (key === this.key) return; this.key = key; const g = this.paper.getContext('2d'), { k } = this, w = 384, h = this.paper.height / k, line = (text, x, y, size, c, align, most, weight = 800) => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = c; g.textAlign = align; let t = text; if (g.measureText(t).width > most) { while (t.length > 1 && g.measureText(t + '…').width > most) t = t.slice(0, -1); t = t.trimEnd() + '…' } g.fillText(t, x, y) }
    g.setTransform(k, 0, 0, k, 0, 0); g.textBaseline = 'middle'; g.fillStyle = '#ffd98a'; g.fillRect(0, 0, w, h); g.fillStyle = '#0d1528'; g.fillRect(6, 6, w - 12, h - 12); line(NAMES.title, w / 2, 38, 34, '#ffd98a', 'center', w - 60, 900); g.fillStyle = 'rgba(255,217,138,.35)'; g.fillRect(w / 2 - 60, 61, 120, 2)
    // (one line less when there are more than fit: the last one says how many)
    const many = names.length > NAMES.lines ? NAMES.lines - 1 : names.length, y = i => 84 + i * 23.5; if (!names.length) line('Whoever gives is written here', w / 2, 150, 20, '#8fa3c7', 'center', w - 50, 700); for (let i = 0; i < many; i++) { const [name, n] = names[i], c = i < 3 ? ['#ffe08a', '#e3e8f2', '#f0b48a'][i] : '#eafffa'; line(`${i + 1}`, 48, y(i), 18, c, 'right', 40); line(name, 62, y(i), 19, c, 'left', 216); line(String(n), w - 52, y(i), 19, c, 'right', 70); g.fillStyle = '#f5b733'; g.beginPath(); g.arc(w - 36, y(i), 7.5, 0, 7); g.fill(); g.fillStyle = '#b96f0a'; g.beginPath(); g.arc(w - 36, y(i), 3.6, 0, 7); g.fill() } if (many < names.length) line(`and ${names.length - many} more`, w / 2, y(many), 18, '#8fa3c7', 'center', w - 60, 700); this.ink.needsUpdate = true
  }
  show({ at, turn }, own) { const { R } = this, [x, y, z] = NAMES.at; Q.setFromAxisAngle(Y, turn); V.set(x, y, z).applyQuaternion(Q); R.set(own); R[0] = at.x + V.x; R[1] = at.y + V.y; R[2] = at.z + V.z; R[3] = 1; R[8] = R[9] = R[10] = R[11] = 0; this.part.add(R, 1) }
  draw() { this.herd.end(true); this.herd.begin() }
}
