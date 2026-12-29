// SPDX-License-Identifier: Apache-2.0
// Where the club has been. Every journey leaves a ball of glass with its place in it: a small moon, a planet with its rings, a comet, a
// lake full of lights. They hang from the arches over the near end of the court, the newest one nearest; when a ball is in play they are
// pulled up out of its way.
import * as T from 'three/webgpu'
import { Fn, If, abs, atan, attribute, cameraPosition, dot, exp, float, floor, fract, length, mix, normalize, positionGeometry, positionWorld, pow, reflect, refract, select, sin, smoothstep, sqrt, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { mirrored } from '../engine/built.js'
import { squash } from '../engine/light.js'
import { placeOf } from './places.js'
import { ball, listed } from './shape.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { PI, exp: fade, sin: si } = Math, TAU = PI * 2, near = (a, b, k, dt) => a + (b - a) * (1 - fade(-dt * k)), HIGH = 9.1
const MOST = 8, SPOTS = { wide: [[3.7, 3.45, 7.7], [-4.35, 3.55, 6.9], [5.3, 3.75, 5.0], [-4.9, 2.95, 3.5], [6.0, 3.5, 2.3], [-5.2, 4.2, 0.2], [6.2, 3.8, -0.4], [-5.3, 3.1, -3]], tall: [[1.62, 4.05, 7.4], [-1.95, 4.2, 6.2], [2.35, 3.6, 4.2], [-2.5, 3.6, 2.6], [2.9, 4.1, 0.8], [-3.0, 4.2, -0.8], [3.4, 3.7, -2.4], [-3.6, 3.6, -4]] }
// what is in the ball: 0 rock 1 bands 2 sea and land 3 ice 4 embers (as in places.js), 5 a comet, 6 clouds and young stars, 7 lanterns over a lake
const looks = n => { const p = placeOf(n), g = p.keep ?? p.globe, kind = g ? g.kind : p.comet ? 5 : p.drift.kind === 'lantern' ? 7 : 6; return { kind, ring: p.rings ? 1 : 0, hues: g?.hues ?? p.hues, gas: p.hues.map(h => h.map(v => v * 0.6)), glow: p.comet?.hue ?? p.drift.hues[0] } }

export class Keepsakes {
  constructor(s) { Object.assign(this, { s, list: [], told: '', time: 0 }); this.clock = uniform(0); this.power = uniform(1) }
  build() {
    const { s } = this, { light, sea, sky } = s, { g, turn, ready } = ball([36, 24], [4, 24], [2, 12]), rope = new T.CylinderGeometry(1, 1, 1, phone ? 4 : 6, 1, true).translate(0, 0.5, 0), cap = new T.SphereGeometry(1, phone ? 10 : 14, phone ? 3 : 8, 0, TAU, 0, 0.42), pos = [], nrm = [], part = []
    const put = (o, k, n = o.attributes.normal) => { const from = pos.length / 3; pos.push(...o.attributes.position.array); nrm.push(...n.array); part.push(...Array(o.attributes.position.count).fill(k)); return o.index.array.map(i => i + from) }, round = put(g, 0, g.attributes.position), rest = [...put(cap, 1), ...put(rope, 2)]
    listed(g, g.levels.map(([at, many]) => [...round.subarray(at, at + many), ...rest])); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('part', new T.Float32BufferAttribute(part, 1)); for (const k of ['at', 'one', 'two', 'three']) { const a = this[k] = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a) } g.instanceCount = MOST
    const m = new T.NodeMaterial(), A = attribute('at', 'vec4'), p = positionGeometry, R = A.w, which = attribute('part', 'float'), t = this.clock, one = varying(attribute('one', 'vec4')), two = varying(attribute('two', 'vec4')), three = varying(attribute('three', 'vec4')), kindOf = varying(which), own = v => select(which.lessThan(0.5), turn(v, A.xyz), v), N0 = varying(own(attribute('normal', 'vec3'))), along = varying(p.y)
    m.positionNode = select(which.greaterThan(1.5), vec3(A.x.add(p.x.mul(0.008)), mix(A.y.add(R), float(HIGH), p.y), A.z.add(p.z.mul(0.008))), A.xyz.add(own(p).mul(R).mul(which.mul(0.035).add(1)))).mul(step(0.001, R))
    const pat = (x, y) => texture(sea.pattern, vec2(x, y)).level(0)
    m.fragmentNode = Fn(() => {
      const P = positionWorld, N = normalize(N0), D = normalize(P.sub(cameraPosition)), nv = dot(N, D).negate().clamp(0.01, 1), air = light.air(P, N).toVar(), c = vec3(0).toVar(), far = length(P.sub(cameraPosition))
      If(kindOf.greaterThan(0.5), () => { c.assign(mix(vec3(0.75, 0.48, 0.18), vec3(0.42, 0.34, 0.24).mul(sin(along.mul(900)).mul(0.2).add(0.8)), step(1.5, kindOf)).mul(air.mul(1.1).add(0.05))) }).Else(() => {
        // the ray goes on inside: past stars and clouds, and on what floats in the middle
        const d = normalize(refract(D, N, float(0.86))).toVar(), o = N, kind = one.w, seed = three.w, L = normalize(vec3(-0.62, 0.5, 0.62)), spin = t.mul(0.16).add(seed.mul(9)), end = o.add(d.mul(dot(o, d).mul(-2))).toVar(), veil = pat(end.x.mul(0.21).add(seed), end.y.mul(0.21).add(end.z.mul(0.13)).add(t.mul(0.004))), dust = pat(end.z.mul(0.34).add(seed.mul(3)), end.y.mul(0.3).sub(t.mul(0.003)))
        c.assign(vec3(0.004, 0.006, 0.02).add(three.xyz.mul(pow(veil.b, 2.2)).mul(0.55)).add(two.xyz.mul(pow(dust.b, 3)).mul(0.22))); const cell = floor(end.mul(9)), star = fract(sin(dot(cell, vec3(12.7, 78.2, 37.7))).mul(43758.5)), off = length(fract(end.mul(9)).sub(0.5)); c.addAssign(vec3(0.8, 0.9, 1).mul(step(0.9, star)).mul(smoothstep(0.3, 0.05, off)).mul(0.8))
        // a body in the middle; its size and its skin
        const size = select(kind.lessThan(4.5), select(two.w.greaterThan(0.5), float(0.4), float(0.56)), select(kind.lessThan(5.5), float(0.13), float(0.0))), b = dot(o, d).negate(), h2 = b.mul(b).sub(1).add(size.mul(size)).toVar(), hit = step(0, h2).mul(step(0.001, size)).toVar(), back = b.sub(sqrt(h2.max(0))).toVar(), n = o.add(d.mul(back)).div(size.max(0.001)).toVar(), deep = select(hit.greaterThan(0.5), back, float(9)).toVar()
        const axis = normalize(vec3(0.34, 0.92, 0.1)), side = normalize(vec3(0.92, -0.34, 0)), up = dot(n, axis), lon = atan(dot(n, side), dot(n, axis.cross(side))).div(TAU).add(spin.div(TAU)), f1 = pat(lon.mul(2).add(seed), up.mul(0.42).add(seed.mul(2))), f2 = pat(lon.mul(5).add(seed.mul(4)), up.mul(0.95)), rough = f1.b.mul(0.65).add(f2.b.mul(0.4)), band = sin(up.mul(15).add(f1.b.mul(2.4)).add(seed.mul(5))).mul(0.5).add(0.5)
        const skin = select(kind.lessThan(0.5), mix(one.xyz, two.xyz, smoothstep(0.42, 0.62, rough)), select(kind.lessThan(1.5), mix(mix(one.xyz, two.xyz, band), one.xyz.mul(1.35), smoothstep(0.55, 0.8, rough)), select(kind.lessThan(2.5), mix(mix(one.xyz, two.xyz, smoothstep(0.5, 0.56, rough)), vec3(0.95), smoothstep(0.5, 0.75, f2.b).mul(0.8)), select(kind.lessThan(3.5), mix(vec3(0.85, 0.95, 1), one.xyz, smoothstep(0.35, 0.7, rough)), one.xyz))))
        const day = dot(n, L).mul(1.25).add(0.12).clamp(), hot = select(kind.greaterThan(3.5).and(kind.lessThan(4.5)), vec3(1.6, 0.55, 0.14).mul(smoothstep(0.1, 0, abs(rough.sub(0.52)))), vec3(0)), rim = pow(dot(n, d).negate().clamp().oneMinus(), 3); c.assign(mix(c, skin.mul(day.mul(1.5).add(0.05)).add(hot).add(three.xyz.mul(rim).mul(day.add(0.2)).mul(1.4)).add(vec3(0.5, 0.75, 1).mul(rim).mul(day).mul(0.35)), hit))
        // rings: a thin plate round it; the ball stands before one half of it
        If(two.w.greaterThan(0.5), () => { const flat = normalize(vec3(-0.24, 0.93, 0.36)), tp = dot(o, flat).negate().div(dot(d, flat)), q = o.add(d.mul(tp)), r = length(q), seen = smoothstep(0.5, 0.53, r).mul(smoothstep(0.93, 0.9, r)).mul(step(0, tp)).mul(step(tp, deep)), rows = sin(r.mul(75)).mul(0.24).add(sin(r.mul(31).add(1)).mul(0.24)).add(0.72).mul(smoothstep(0.012, 0.03, abs(r.sub(0.75)))); c.assign(mix(c, vec3(1, 0.82, 0.6).mul(rows).mul(1.05), seen.mul(rows.mul(0.6).add(0.4)).mul(0.92))) })
        // a comet's tail
        If(kind.greaterThan(4.5).and(kind.lessThan(5.5)), () => { const way = normalize(vec3(-0.86, 0.42, -0.1)), w = o.sub(way.mul(dot(o, way))), e = d.sub(way.mul(dot(d, way))), s1 = dot(w, e).negate().div(dot(e, e).max(1e-4)), q = o.add(d.mul(s1)), l = dot(q, way), r = length(q.sub(way.mul(l))), wide = l.max(0).mul(0.3).add(0.05), g = exp(r.div(wide).pow(2).mul(-2.4)).mul(smoothstep(-0.02, 0.08, l)).mul(smoothstep(1, 0.1, l)); c.addAssign(two.xyz.mul(g).mul(1.15)); const head = length(o.add(d.mul(dot(o, d).negate()))); c.addAssign(vec3(0.8, 1, 1).mul(exp(head.mul(head).mul(-60))).mul(1.6)) })
        // clouds with young stars in them
        If(kind.greaterThan(5.5).and(kind.lessThan(6.5)), () => { const mid = o.add(d.mul(dot(o, d).negate())), k = exp(dot(mid, mid).mul(-2.6)), a = pat(mid.x.mul(0.33).add(seed), mid.y.mul(0.33).add(mid.z.mul(0.2)).add(t.mul(0.006))), e = pat(mid.y.mul(0.6).add(seed), mid.x.mul(0.6).sub(t.mul(0.005))); c.addAssign(one.xyz.mul(pow(a.b, 1.7)).add(two.xyz.mul(pow(e.b, 1.8)).mul(0.9)).mul(k).mul(1.6)); for (const [x, y, z, w] of [[0.1, 0.05, 0.1, 1], [-0.28, 0.2, 0, 0.6], [0.3, -0.24, 0.1, 0.6], [-0.1, -0.3, -0.2, 0.4], [0.24, 0.34, -0.1, 0.4]]) { const v = vec3(x, y, z).sub(o), r = length(v.sub(d.mul(dot(v, d)))); c.addAssign(vec3(1, 0.9, 0.85).mul(exp(r.mul(r).mul(-500)).mul(2).add(exp(r.mul(-16)).mul(0.35))).mul(w)) } })
        // a lake, and lanterns over it
        If(kind.greaterThan(6.5), () => { const tp = float(-0.22).sub(o.y).div(d.y), q = o.add(d.mul(tp)), wet = step(0, tp).mul(step(length(q), 1)), glow = vec3(0).toVar(); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.18 + (i * 0.618 % 1) * 0.55, y = 0.02 + (i * 0.37 % 1) * 0.55, at = vec3(Math.cos(a) * r, sin(t.mul(0.4).add(i * 1.7)).mul(0.03).add(y), Math.sin(a) * r); for (const m of [1, -1]) { const v = (m > 0 ? at : vec3(at.x, at.y.add(0.22).mul(-1).sub(0.22), at.z)).sub(o), l = length(v.sub(d.mul(dot(v, d)))), k = exp(l.mul(l).mul(-900)).mul(1.8).add(exp(l.mul(-15)).mul(0.3)); glow.addAssign(vec3(1.5, 0.72, 0.24).mul(k).mul(m > 0 ? 1 : wet.mul(0.55))) } } c.assign(mix(c, c.mul(0.5).add(vec3(0.02, 0.02, 0.05)), wet)); c.addAssign(glow) })
        // the glass round it: a bright edge, the sky in it, and the lamps as small windows
        const Rf = reflect(D, N), f = pow(nv.oneMinus(), 4); c.mulAssign(smoothstep(0, 0.35, nv).mul(0.75).add(0.25)); c.addAssign(sky.at(normalize(vec3(Rf.x, abs(Rf.y), Rf.z)), float(0.06)).mul(f.mul(0.9).add(0.03))); c.addAssign(vec3(0.6, 0.8, 1).mul(f).mul(air).mul(0.9)); c.addAssign(vec3(1, 0.95, 0.85).mul(pow(dot(Rf, normalize(vec3(-0.35, 0.85, 0.4))).clamp(), 160).mul(1.6).add(pow(dot(Rf, normalize(vec3(0.5, 0.7, 0.5))).clamp(), 90).mul(0.7)))); c.mulAssign(this.power)
      }); return vec4(squash(c.mul(light.exposure)), far.add(1))
    })(); const mesh = this.mesh = ready(new T.Mesh(g, m)); mesh.frustumCulled = false; mesh.name = 'where the club has been'; mirrored(mesh); s.scene.add(mesh); return this
  }
  // which journeys there were, the newest first. now: they hang there already; else a new one comes down
  set(l, now = false) {
    const key = l.join(); if (key === this.told) return; const old = this.list; this.told = key; this.list = l.slice(0, MOST).map((n, i) => { const was = old.find(o => o.n === n); return was ?? { n, low: now ? 1 : 0, fresh: !now, turn: n * 0.618 % 1, p: V() } })
    this.list.forEach((o, i) => { const k = looks(o.n), [a, b] = k.hues; this.one.setXYZW(i, ...a, k.kind); this.two.setXYZW(i, ...(k.kind === 5 ? k.glow : b), k.ring); this.three.setXYZW(i, ...k.gas[0], o.turn) }); for (const a of [this.one, this.two, this.three]) a.needsUpdate = true
  }
  // a finger gives it a push
  nudge(o) { o.push = 1; this.s.song.bell?.(1174, { loud: 0.05, long: 1.6 }) }
  update(dt, away) {
    const { s } = this, spots = SPOTS[s.place?.narrow ? 'tall' : 'wide']; this.time += dt; this.clock.value = this.time; let i = 0
    for (; i < this.list.length; i++) { const o = this.list[i], [x, y, z] = spots[i]; o.low = near(o.low, away ? 0 : 1, away ? 2.6 : 0.9, dt); if (o.fresh && o.low > 0.93) { o.fresh = false; o.push = 0.6; s.song.landed(); s.sparks.flash(o.p, 0.9, [1, 0.8, 0.45], 0.5) } const h = y + (1 - o.low) * 4.4, w = this.time * 0.6 + i * 2.1; o.p.lerp(V(x, h, z), o.at ? 1 - fade(-dt * 2) : 1); o.at = true; o.push = near(o.push ?? 0, 0, 1.1, dt); this.at.setXYZW(i, o.p.x + si(w) * 0.03 + si(this.time * 4.2) * 0.22 * o.push, o.p.y, o.p.z + si(w * 0.8 + 1) * 0.03, 0.27) } for (; i < MOST; i++) this.at.setXYZW(i, 0, -50, 0, 0); this.at.needsUpdate = true; this.mesh.visible = this.list.length > 0
  }
}
