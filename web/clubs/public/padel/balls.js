// SPDX-License-Identifier: Apache-2.0
// The two balls, and what they leave behind: a tail of light, light on the floor, a mark where they will come down on our side.
import * as T from 'three/webgpu'
import { Fn, dot, mix, normalize, positionWorld, smoothstep, vec3 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { MOVES } from '../engine/light.js'
import { MIRROR, mirrored } from '../engine/built.js'
import { Comet } from './feel.js'
import { clamp, mix as lerp } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { abs, exp, hypot, max, min } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k)), FIRE = [1.5, 0.55, 0.12], BLUE = [0.3, 0.8, 1.7]
export const balls = {
  // The two balls look alike but for their light: the first glows as the rally does, the second one is violet.
  makeBall(i) {
    const { light, sea, scene } = this, m = new T.NodeMaterial(), glow = uniform(0.35), at = uniform(V(0, 1, 0)), dye = uniform(new T.Vector4(0, 0, 0, 0))
    m.fragmentNode = Fn(() => { const P = positionWorld, N = normalize(P.sub(at)), all = light.air(P, N), seam = smoothstep(0.1, 0.05, N.x.mul(N.x).sub(N.y.mul(N.z).mul(0.9)).abs()), felt = mix(vec3(0.62, 0.78, 0.06), vec3(0.85, 0.86, 0.78), seam), own = mix(vec3(0.3, 0.34, 0.05), dye.xyz, dye.w); return light.finish(felt.mul(all.add(light.sun.mul(dot(N, light.to).clamp()).mul(2.2)).add(glow)).add(own.mul(glow))) })()
    const b = new T.Mesh(new T.SphereGeometry(0.07, 24, 16), m), comet = new Comet(light, sea); b.name = 'ball'; m.shadowSide = T.DoubleSide; b.castShadow = true; b.layers.enable(MOVES); mirrored(b); scene.add(b, comet.build()); comet.mesh.layers.enable(MIRROR); return { i, mesh: b, comet, glow, at, dye, flat: 0, hue: [1, 0.85, 0.35] }
  },
  // One ball: long when it is fast, flat for a moment when it is hit. Its tail of light, its light on the floor, and a mark
  // where it will come down on our side.
  orb(o, real, dt) {
    const m = this.match, b = m.balls[o.i], { court } = this, h = this.heat, ball = o.mesh, coming = o.i && !b.live ? this.wild.thrownIn(m) : null, on = b.live && b.y > -8, fly = hypot(b.vx, b.vy, b.vz), hot = b.fire, tint = o.i ? [lerp(0.62, 0.8, h), lerp(0.26, 0.36, h), 1.3] : null; o.hue = hot ? hot > 1 ? BLUE : FIRE : tint ?? this.hue(h)
    if (coming) ball.position.copy(coming); else ball.position.set(b.x, max(b.y, -9), b.z); const p = ball.position; o.at.value.copy(p); ball.visible = on || !!coming; if (fly > 0.5) ball.quaternion.setFromUnitVectors(V(0, 0, 1), V(b.vx / fly, b.vy / fly, b.vz / fly)); o.flat = near(o.flat, 0, m.held ? 0 : 26, real); const long = 1 + clamp((fly - 6) * 0.03, 0, 0.55) - o.flat * 0.5, far = coming ? p.distanceTo(this.view.camera.position) / 11 : 1, big = (hot ? 1.35 : 1) * max(1, far); ball.scale.set(big / Math.sqrt(long), big / Math.sqrt(long), long * big)
    o.glow.value = 0.35 + h * 0.75 + (hot ? 2.2 : o.i ? 0.7 : 0); o.dye.value.set(...o.hue, hot || o.i ? 1 : 0); const c = o.comet; c.heat.value = max(h, o.i ? 0.45 : 0, coming ? 1 : 0); if (tint) c.dye.value.set(...tint, 1); c.wide = max(1, far * 1.6); c.fire.value = hot; const vel = (this.vel ??= V()).set(b.vx, b.vy, b.vz), tail = (this.tail ??= V()).copy(p).addScaledVector(vel, -0.24 / max(1, fly)); if (hot && dt > 0 && on && m.state === 'play' && o.was) this.sparks.flames(o.was, tail, vel, hot > 1 ? 0.36 : 0.27, o.hue); (o.was ??= V()).copy(tail); c.update(dt, p, coming || b.live && (m.state === 'play' || m.since < 0.6), this.view.camera.position)
    court.balls.array[o.i].set(p.x, max(0.05, p.y), p.z, on && p.y > 0 && abs(p.x) < 5 && abs(p.z) < 10 ? 1 : 0); court.ballHues.array[o.i].set(...o.hue, hot ? 0.05 : o.i ? 0.012 : 0)
    const next = b.live && b.by < 0 && b.land.on && b.land.z > 0 ? b.land : null, land = court.lands.array[o.i]; if (next) { land.x = next.x; land.y = next.z; land.z = 0.3 + next.t * 0.42 } land.w = near(land.w, next ? 0.85 : 0, next ? 9 : 5, real)
  },
  // the light of a rally: gold, orange, rose, at last blue-white
  hue(h) { const c = [[1, 0.82, 0.34], [1, 0.52, 0.16], [1, 0.3, 0.3], [0.5, 0.82, 1.25]], u = clamp(h) * 2.999, i = Math.floor(u), f = u - i; return c[i].map((v, k) => lerp(v, c[min(3, i + 1)][k], f)) },
}
