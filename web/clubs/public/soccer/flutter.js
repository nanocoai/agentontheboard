// SPDX-License-Identifier: Apache-2.0
// A few butterflies in the morning sun. Each goes its own crooked way over the grass, rests on the boards for a while, and goes on. One of
// them loves the daisy of the second gardener: it follows it round the pitch, and sits down on it as soon as they stand still.
// Places are told as in mowers.js: x metres to the right as one sees it from home, y from the middle of the pitch to the boards, h over the grass.
import * as T from 'three/webgpu'
import { Fn, abs, atan, cameraProjectionMatrix, cameraViewMatrix, cos, cross, float, fwidth, instanceIndex, length, max, min, mix, normalize, positionGeometry, sin, smoothstep, varying, vec2, vec3, vec4 } from 'three/tsl'
import { squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { uniformArray } from '../engine/uniform.js'
import { RING } from './build.js'
import { A0 } from './home.js'
import { ringAt } from './world.js'
const { PI, atan2, cos: co, exp: ex, hypot, max: most, min: least, random, sin: si } = Math, TAU = PI * 2, MANY = phone ? 4 : 7, clamp = (x, a = 0, b = 1) => least(b, most(a, x)), wrap = a => atan2(si(a), co(a)), between = (a, b) => a + random() * (b - a), light = c => new T.Color(c).toArray(), DAISY = new T.Vector3(0, 0.142, 0.034), EDGE = [11.13, 0.83] // EDGE: the top of the boards
export class Flutter {
  constructor(stage, mowers, k) {
    Object.assign(this, { stage, mowers, k, P: new T.Vector3() }); const { all } = stage.teams, dyes = [light('#ffd23f'), [...all[0].dye], light('#fff3dc'), [...all[1].dye], light('#ff8fb3'), light('#ffd23f'), light('#8fd0ff')]
    this.at = uniformArray(Array.from({ length: MANY }, () => new T.Vector4(0, 0, 0, 0)), 'vec4'); this.way = uniformArray(Array.from({ length: MANY }, () => new T.Vector4(1, 0, 0, 0)), 'vec4'); this.dye = uniformArray(dyes.slice(0, MANY).map(c => new T.Vector4(...c, 1)), 'vec4')
    this.list = Array.from({ length: MANY }, (_, i) => ({ i, seed: i * 2.4, x: between(-4, 4), y: between(6, 10), h: between(1, 2), yaw: random() * TAU, vh: 0, t: random() * 9, ph: 0, flap: 0.5, sit: 0, size: between(0.115, 0.15) * (i ? 1 : 1.08), to: null }))
  }
  // two wings each. A wing is one thin sheet; its outline and what is painted on it are worked out for every pixel, and the sun shines through it
  build() {
    const { light: L, station } = this.stage, quad = new T.PlaneGeometry(1, 2, 3, 1).translate(0.5, 0, 0), g = new T.InstancedBufferGeometry(), m = new T.NodeMaterial(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = MANY * 2
    const i = instanceIndex.div(2), hand = float(instanceIndex.mod(2)).mul(2).sub(1), C = this.at.element(i), W = this.way.element(i), F = W.xyz, X = normalize(cross(ringAt(C.xyz).up, F)), U = cross(F, X), p = positionGeometry, turn = C.w.add(p.x.mul(p.x).mul(-0.22)), size = W.w
    const P = C.xyz.add(F.mul(p.y.mul(0.92).add(0.06).mul(size))).add(X.mul(hand).mul(cos(turn)).add(U.mul(sin(turn))).mul(p.x.mul(size))); m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(P, 1))); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const q = varying(p.xy), D = varying(this.dye.element(i).xyz), E = varying(L.air(C.xyz, U)), sun = varying(station.rim(C.xyz))
    m.fragmentNode = Fn(() => {
      const lobe = (x, y, a, b, r) => { const o = q.sub(vec2(x, y)), c = Math.cos(r), s = Math.sin(r); return length(vec2(o.x.mul(c).add(o.y.mul(s)).div(a), o.y.mul(c).sub(o.x.mul(s)).div(b))).sub(1) }, up = lobe(0.5, 0.44, 0.6, 0.36, 0.62), low = lobe(0.36, -0.42, 0.42, 0.36, -0.7), d = min(up, low), soft = fwidth(d).max(0.03), body = length(vec2(q.x.div(0.075), q.y.sub(0.08).div(0.56))).sub(1), dark = smoothstep(-0.3, -0.16, d), ray = abs(sin(atan(q.y, q.x.add(0.06)).mul(7))), vein = smoothstep(0.16, 0.02, ray).mul(0.4).mul(smoothstep(0.1, 0.4, q.x))
      const spot = (x, y, r) => smoothstep(r, r * 0.55, length(q.sub(vec2(x, y)))), pale = max(max(spot(0.86, 0.74, 0.075), spot(0.93, 0.5, 0.06)), max(spot(0.62, -0.64, 0.06), spot(0.7, -0.42, 0.05))), paint = mix(mix(mix(D, vec3(1, 0.96, 0.86), smoothstep(0.42, 0.02, q.x).mul(0.45)), D.mul(0.3), vein), vec3(0.03, 0.022, 0.03), max(dark, smoothstep(0.1, -0.1, body))), S = mix(paint, vec3(0.95, 0.9, 0.78), pale.mul(dark)), cover = max(smoothstep(soft, soft.negate(), d), smoothstep(0.1, -0.1, body)).mul(this.k.smoothstep(0.02, 0.25))
      return vec4(squash(S.mul(E.mul(0.75).add(vec3(1.5, 1.12, 0.7).mul(sun).mul(0.62))).mul(L.exposure)).mul(cover), cover)
    })(); const o = new T.Mesh(g, m); Object.assign(o, { name: 'butterflies', renderOrder: 8, frustumCulled: false, matrixAutoUpdate: false }); return o
  }
  // the daisy, when one can fly to it
  daisy() { const m = this.mowers.men?.[1], { S } = this.stage.home; if (!m?.frame.visible || Math.abs(m.x) > 9) return null; const { P } = this; m.hat.updateWorldMatrix(true, false); P.copy(DAISY).applyMatrix4(m.hat.matrixWorld); return { x: -S * wrap(atan2(P.x, -P.y) - A0) * RING, y: S * P.z, h: RING - hypot(P.x, P.y), still: Math.abs(m.v) < 0.12 && m.h <= 0 } }
  // the next place: over the grass before the eye, or on the boards
  next(b) { const far = this.mowers.side(7), rest = random() < 0.34; b.to = rest ? { x: between(-far, far) * 0.95, y: EDGE[0], h: EDGE[1] + 0.03, still: true, long: between(4, 9) } : { x: between(-far, far) * 0.9, y: between(5.6, 10.2), h: between(0.7, 2.3) } }
  update(dt) {
    if (!dt) return; const { stage, list } = this, { S } = stage.home, calm = stage.look.calm.matches, daisy = this.daisy(), friends = [...stage.home.friends.values()].filter(f => f.here && f.body.frame.visible)
    for (const b of list) {
      const loves = b.i === 0 && daisy; b.t += dt; if (!b.to) { this.next(b); if (calm) Object.assign(b, b.to = { ...b.to, y: EDGE[0], h: EDGE[1] + 0.03, still: true, long: 1e9 }) } const to = loves ? daisy : b.to, dx = to.x - b.x, dy = to.y - b.y, dh = to.h + (to.still ? 0 : loves ? 0.3 : 0) - b.h, d = hypot(dx, dy, dh)
      if (to.still && (d < 0.05 || b.sit > 0 && d < 0.3)) { // it sits, and the wings open and close as slowly as it breathes
        b.sit += dt; const k = 1 - ex(-dt * 14); b.x += dx * k; b.y += dy * k; b.h += dh * k; b.vh = 0; b.flap += (1.02 + 0.42 * si(b.t * 1.7 + b.seed) - b.flap) * (1 - ex(-dt * 6)); if (!loves && b.sit > (to.long ?? 6)) { b.sit = 0; b.to = null; b.vh = 0.9 }
      } else {
        b.sit = 0; if (!loves && !to.still && d < 0.5) b.to = null; const near = clamp(d / 0.9), straight = to.still ? 1 - near : 0, wild = (0.9 * si(b.t * 2.3 + b.seed) + 0.7 * si(b.t * 5.3 + b.seed * 2.1)) * near, fast = (loves ? clamp(d * 1.6, 0.8, 3) : 1.15) * (0.3 + 0.7 * near); b.yaw += clamp(wrap(atan2(dy, dx) + wild - b.yaw), -7 * dt, 7 * dt)
        b.x += co(b.yaw) * fast * dt * (1 - straight) + dx * straight * (1 - ex(-dt * 4)); b.y += si(b.yaw) * fast * dt * (1 - straight) + dy * straight * (1 - ex(-dt * 4)); b.vh += (clamp(dh * 1.6, -0.9, 1.2) + 0.75 * si(b.t * 3.1 + b.seed) * near - b.vh) * (1 - ex(-dt * 5)); b.h = most(0.14, b.h + b.vh * dt)
        // over whoever stands there, not through him
        for (const f of friends) if (b.h < 2.15 && hypot(-S * wrap(f.walk.a - A0) * RING - b.x, S * f.walk.w - b.y) < 0.75) b.h += dt * 1.6
        // it beats its wings, and now and then it lets itself be carried for a moment
        const glide = si(b.t * 1.1 + b.seed) > 0.72 && b.vh < 0.2; b.ph += dt * TAU * (8.6 + 2.5 * clamp(b.vh)); b.flap += ((glide ? 0.42 : 0.38 + 0.98 * si(b.ph)) - b.flap) * (1 - ex(-dt * (glide ? 8 : 60)))
      }
      const a = A0 - S * b.x / RING, l = RING - b.h - (b.sit ? 0 : 0.028 * si(b.ph - 0.7)), sa = si(a), ca = co(a), up = b.sit ? 0 : clamp(b.vh * 0.35, -0.3, 0.45), along = -S * co(b.yaw), across = S * si(b.yaw), n = hypot(1, up); this.at.array[b.i].set(sa * l, -ca * l, S * b.y, b.flap); this.way.array[b.i].set((ca * along - sa * up) / n, (sa * along + ca * up) / n, across / n, b.size)
    }
  }
}
