// SPDX-License-Identifier: Apache-2.0
// The rocket on the roof, the glass on it that says how much fuel the week has brought, and the red button in front of its pad.
//   const ship = new Ship(stage, house)          it stands on its pad, and goes up with the roof when a floor below is open
//   ship.at(position, quaternion, scale)         it is somewhere else now (its foot, in the world). ship.at() : back on the pad
//   ship.fuel(k), ship.press(k)                  0 to 1: how full the glass is; how far the button is down
//   ship.burn(k)                                 0 to 1: how strong the fire under it is
//   ship.update()                                once in a picture, after house.see() and after the round shadows of this picture were cleared
import * as T from 'three/webgpu'
import { Fn, cameraPosition, cos, dot, float, mix, modelWorldMatrix, normalize, positionGeometry, positionWorld, pow, sin, smoothstep, sqrt, varying, vec3, vec4 } from 'three/tsl'
import { MOVES, STILL, squash } from '../engine/light.js'
import { uniform } from '../engine/uniform.js'
import { calm } from './game.js'
import { BUTTON, MARK, SHIP } from './moves.js'
import { RISE } from './plan.js'
const { min, max, exp } = Math, held = k => min(1, max(0, k))
export class Ship {
  constructor(stage, house) {
    Object.assign(this, { stage, house, free: false, down: 0, place: new T.Vector3() }); const { shapes, paint, group } = house, mine = paint.moving(), make = (shape, name) => { const m = new T.Mesh(shape, mine); m.name = name; m.frustumCulled = false; group.add(m); return m }; mine.shadowSide = T.DoubleSide
    this.mesh = make(shapes.ship.solid, 'the rocket'); this.cap = make(shapes.cap.solid, 'the red button'); const n = shapes.cap.solid.getAttribute('normal'); for (let i = 0; i < n.count; i++) n.setW(i, MARK.cap / 127); n.needsUpdate = true; this.mesh.add(this.flame())
    // while it stands, its shadow is in the picture of all that stands still; while it flies, in the picture of what moves
    const s = this.still = new T.Mesh(shapes.ship.solid, paint.caster()); s.position.set(SHIP.x, RISE + SHIP.y, SHIP.z); s.castShadow = true; s.frustumCulled = false; s.layers.set(STILL); group.add(s); this.update()
  }
  // the fire: a hot thin flame in a wide soft one. Each is a skin of light, brightest where one looks straight at it: so it looks full
  flame() {
    const U = 20, V = 18, pos = [], idx = []; for (const soft of [0, 1]) { const o = pos.length / 3; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) pos.push(i / U, j / V, soft); for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = o + j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const on = this.power = uniform(0), t = this.clock = uniform(0), p = positionGeometry, soft = p.z, v = p.y, a = p.x.mul(Math.PI * 2), beat = sin(t.mul(31).add(soft.mul(4))).mul(0.04).add(sin(t.mul(17.3).add(soft.mul(9))).mul(0.05)).add(1), long = mix(float(2.7), float(4.3), soft).mul(on.mul(0.75).add(0.25)).mul(beat), wide = mix(float(0.27), float(0.5), soft).mul(sin(pow(v, 0.62).mul(2.6)).mul(0.5).add(1)).mul(sqrt(v.oneMinus().max(0)).mul(0.75).add(0.25)).mul(v.pow(5).oneMinus()).mul(on.mul(0.6).add(0.4)), sway = v.mul(v).mul(0.1)
    m.positionNode = vec3(cos(a).mul(wide).add(sin(t.mul(23).add(v.mul(8))).mul(sway)), float(0.22).sub(v.mul(long)), sin(a).mul(wide).add(sin(t.mul(19).add(v.mul(7))).mul(sway)))
    const N = varying(normalize(modelWorldMatrix.mul(vec4(cos(a), v.sub(0.3).mul(-0.25), sin(a), 0)).xyz)), k = varying(vec3(v, soft, p.x)), { light } = this.stage
    m.fragmentNode = Fn(() => {
      const V0 = normalize(cameraPosition.sub(positionWorld)), full = smoothstep(0.02, 0.92, dot(normalize(N), V0).abs()), w = k.z.mul(Math.PI * 2), rush = sin(w.mul(5).add(sin(k.x.mul(13).sub(t.mul(38))).mul(0.9))).mul(sin(k.x.mul(9).sub(t.mul(29)).add(w.mul(2)))).mul(0.22).add(0.9)
      // colour and how much it covers are two things: so one sees it before a bright sky as well
      const hot = mix(mix(vec3(3.6, 3.0, 1.9), vec3(3.4, 1.7, 0.32), smoothstep(0, 0.3, k.x)), vec3(2.2, 0.5, 0.07), smoothstep(0.3, 0.95, k.x)), wide1 = mix(vec3(2.3, 0.85, 0.12), vec3(1.3, 0.24, 0.04), smoothstep(0.1, 1, k.x)), cover = mix(pow(full, 1.3), pow(full, 1.5).mul(0.72), k.y).mul(rush).mul(pow(k.x.oneMinus().max(0), 0.6)).mul(on).clamp(); return vec4(squash(mix(hot, wide1, k.y).mul(light.exposure)).mul(cover), cover)
    })()
    const f = this.fire = new T.Mesh(g, m); Object.assign(f, { name: 'the fire of the rocket', frustumCulled: false, renderOrder: 8, visible: false }); return f
  }
  at(position = null, quaternion = null, scale = 1) {
    const { mesh, still, stage } = this, flies = !!position; if (flies) { this.place.copy(position); if (quaternion) mesh.quaternion.copy(quaternion); else mesh.quaternion.identity(); mesh.scale.setScalar(scale) } else { mesh.quaternion.identity(); mesh.scale.setScalar(1) }
    if (flies === this.free) return; this.free = flies; mesh.castShadow = flies; if (flies) mesh.layers.enable(MOVES); else mesh.layers.disable(MOVES); still.visible = !flies; stage.light.still.shadow.needsUpdate = true
  }
  fuel(k) { this.house.fuel.value = held(k) }
  press(k) { this.down = held(k) }
  burn(k) { this.power.value = held(k); this.fire.visible = k > 0.002 }
  update() {
    const { house, mesh, cap, place, stage } = this, y = house.y(house.n), seen = !house.seen || house.seen.includes(house.n); if (!this.free) place.set(SHIP.x, y + SHIP.y, SHIP.z); mesh.position.copy(place); mesh.visible = this.free || seen; cap.position.set(BUTTON.x, y + BUTTON.y + BUTTON.cap - this.down * BUTTON.way, BUTTON.z); cap.visible = seen; this.clock.value = stage.time % 600
    // is the glass full, the red button shines: it wants to be pressed, and breathes slowly
    const on = !this.free && stage.tank?.shown && stage.tank.full ? 1 : 0, dt = min(0.1, max(0, stage.time - (this.was ?? stage.time))); this.was = stage.time; this.wants = (this.wants ?? 0) + (on - (this.wants ?? 0)) * (1 - exp(-dt * 5)); house.lit.value = this.wants < 0.004 ? 0 : this.wants * (calm() ? 1.5 : 1.5 + 0.7 * Math.sin(stage.time * 3.3))
    // under it the pad is a little darker
    if (mesh.visible && stage.light.blobbed) { const s = mesh.scale.x, near = held(1 - (place.y - y) / 9); if (near > 0) stage.light.blob(place.x, place.y + 1.15 * s, place.z, 1.15 * s * near) }
  }
}
