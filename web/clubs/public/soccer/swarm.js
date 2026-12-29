// SPDX-License-Identifier: Apache-2.0
// Many small things that let go of the ground when the ring stops, hang in the air, and come down again when it turns: balls, paper,
// lanterns, drops, flowers, snow. Where each of them is follows from the clock alone: the card works it out for every corner, so
// everybody sees the same, and one can look at any second of it.
import * as T from 'three/webgpu'
import { attribute, cameraPosition, cameraViewMatrix, cos, cross, dot, exp, float, length, max, mix, normalize, select, sin, smoothstep, sqrt, step, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { RING, STEP } from './build.js'
import { A0 } from './home.js'
const { PI, floor } = Math, FALL = 5.2 // so softly everything comes down
// the same luck on every page
export const lucky = (seed = 7) => { let s = seed * 48271 % 2147483647 || 1; return () => (s = s * 16807 % 2147483647) / 2147483647 }
export class Clock {
  // t: seconds since everything let go. b: seconds since the ring turns again. Below 0: not yet. free: so many metres before the eye
  // the middle of the picture stays free, so that nothing ever hangs in front of my robot or of the cup
  constructor() { this.t = uniform(-1); this.b = uniform(-1); this.free = uniform(3.2) }
}
// how high the steps are at a place across
const floorAt = w => { const k = w.abs().sub(STEP[0]).div(STEP[1]); return k.floor().clamp(0, 7).mul(STEP[3]).add(STEP[2] + 0.1).mul(step(-0.6, k)) }
// v turned round `axis` by an angle
export const turned = (v, axis, by) => { const c = cos(by), s = sin(by); return v.mul(c).add(cross(axis, v).mul(s)).add(axis.mul(dot(axis, v)).mul(c.oneMinus())) }
// The way of one of them. from: how low and how high over the grass they hang; soft: falls like paper, else like a ball, and jumps up
// again; late: over so many seconds they leave; wide: so far they drift; spin: how fast they turn; upright: 0 to 1;
// sky: they do not leave the ground, they come out of the middle of the ring
export function aloft({ t, b, free }, { high = [1.5, 12], soft = false, late = 2.4, wide = 4, spin = 1, upright = 0, near = 1.5, sky = false } = {}) {
  const S = attribute('seat', 'vec4'), Q = attribute('luck', 'vec4'), go = t.sub(Q.x.mul(late)).max(0), up = exp(go.mul(-0.4)).oneMinus(), back = b.sub(Q.x.mul(0.8)).max(0), aim = mix(float(high[0]), float(high[1]), Q.y), bob = sin(go.mul(0.6).add(Q.w.mul(40))).mul(0.14).mul(up)
  const w = S.z.add(Q.z.sub(0.5).mul(wide).mul(up)).clamp(-19, 19), low = floorAt(w).add(S.y), from = sky ? float(16.4) : floorAt(S.z).add(S.y), H = max(mix(from, max(aim, low.add(0.6)), up).add(bob).sub(low), 0.02), T1 = sqrt(H.mul(2 / FALL)), q = 0.32, r = Math.sqrt(q)
  let h; if (soft) h = H.sub(back.mul(1.55).mul(exp(back.mul(-1.6)).oneMinus())).max(0)
  else { const T2 = T1.mul(1 + 2 * r), u2 = back.sub(T1.mul(1 + r)), u3 = back.sub(T1.mul(1 + 2 * r + q)), arc = (top, u) => top.sub(u.mul(u).mul(FALL / 2)); h = select(back.lessThan(T1), arc(H, back), select(back.lessThan(T2), arc(H.mul(q), u2), arc(H.mul(q * q), u3))).max(0) }
  // the ring turns away under what falls: all of it comes down in the same soft arc
  const lie = h.div(H).oneMinus().clamp().mul(step(0.001, back)), a = S.x.add(Q.w.sub(0.5).mul(wide / 17).mul(up)).sub(exp(back.mul(-0.7)).oneMinus().mul(0.2)), R = float(RING).sub(h.add(low)), U = vec3(sin(a).negate(), cos(a), 0), L = vec3(cos(a), sin(a), 0), P = vec3(sin(a).mul(R), cos(a).mul(R).negate(), w)
  const axis = normalize(vec3(Q.y.sub(0.5), Q.z.sub(0.5), Q.w.sub(0.5)).add(0.001)), by = S.w.mul(6.3).add(go.mul(Q.x.sub(0.5)).mul(2 * spin)).add(back.mul(soft ? 3.4 : 5).mul(h.div(H).clamp())).mul(1 - upright), c = cameraViewMatrix.mul(vec4(P, 1)).xyz, z = c.z.negate(), clear = smoothstep(near * 0.35, near, length(P.sub(cameraPosition))).mul(smoothstep(0.62, 0.4, length(c.xy).div(max(z, 0.1))).mul(smoothstep(free, free.sub(1), z)).mul(step(0, z)).oneMinus())
  return { P, U, L, up, go, back, h, lie, clear, axis, by, S, Q, put: v => { const o = turned(v, axis, by); return L.mul(o.x).add(U.mul(o.y)).add(vec3(0, 0, 1).mul(o.z)) } }
}
// so many of them: from the grass, from the rows, or out of the air (then they grow where they are). A third of them round home, where
// the eye stands when they rise and when they come down
export class Swarm {
  // paint: a list of colours (as light); make: aloft(…) => a material
  constructor(name, geometry, n, { from = 'all', size = [0.8, 1.2], paint = [[1, 1, 1]], seed = 7, lift = 0.1 }, material) {
    const g = new T.InstancedBufferGeometry(); g.index = geometry.index; for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a); const seat = new Float32Array(n * 4), luck = new Float32Array(n * 4), dye = new Float32Array(n * 4), r = lucky(seed)
    for (let i = 0; i < n; i++) { const grass = from === 'grass' || from === 'all' && r() < 0.62, side = r() < 0.5 ? 1 : -1, w = grass ? (r() * 2 - 1) * 10.4 : side * (STEP[0] + 0.3 + r() * 5.9); seat.set([r() < 0.34 ? A0 + (r() - 0.5) * 1.3 : (r() * 2 - 1) * PI, lift, w, r()], i * 4); luck.set([r(), r(), r(), r()], i * 4); dye.set([...paint[floor(r() * paint.length) % paint.length], size[0] + (size[1] - size[0]) * r()], i * 4) }
    for (const [k, a] of [['seat', seat], ['luck', luck], ['dye', dye]]) g.setAttribute(k, new T.InstancedBufferAttribute(a, 4)); g.instanceCount = n; const m = this.mesh = new T.Mesh(g, material); m.name = name; m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false
  }
  free() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
// ---- a surface that lies in the light of the stadium. o: { P, N (both of the corner), paint, rough, metal, coat, glow }
export function lit(stage, P, N, more, { side = T.FrontSide } = {}) {
  const { light } = stage, m = new T.NodeMaterial(); m.side = side; m.positionNode = P; const E = varying(light.air(P, N)), NN = varying(N); m.fragmentNode = more({ light, E, N: normalize(NN), shade: o => light.finish(light.shade({ normal: normalize(NN), rough: float(0.4), light: E.add(light.front.mul(0.25)), sun: float(light.stillShade), ...o }).add(o.glow ?? vec3(0))) }); return m
}
