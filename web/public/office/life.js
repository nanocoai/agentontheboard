// The small life of the tower: letters folded into planes that spiral from floor to floor, table tennis with a real ball, and
// fireflies in the gardens.
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, cross, dot, exp, float, length, normalize, positionWorld, sin, cos, step, varying, vec3, vec4 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { squash } from '../engine/light.js'
import { hex } from './kit.js'
import { FH, SLIDE, bridgeAngle } from './plan.js'
import { inTower } from './things.js'
const { sin: S, cos: C, PI, floor, atan2, hypot, max, min, abs } = Math, TAU = PI * 2, mod = (a, n) => a - floor(a / n) * n
const PAPER = ['#fbf6ea', '#ffd9a8', '#ffc2c8', '#c9e8ff', '#d7f2cf', '#e4d6ff'].map(hex)
const RED = hex('#c8242e'), BLUE = hex('#2456c8')
export class Life {
  constructor(stage) {
    this.stage = stage; this.t = 0; this.extra = []; this.rallies = new Map(); let s = 41; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647
    // letters: they fly on two free spirals between the slide and the bridges
    this.planes = Array.from({ length: phone ? 14 : 30 }, (_, i) => ({ what: 'plane', side: i % 2 ? 1 : -1, way: rnd() < 0.62 ? 1 : -1, from: rnd() * 14, fast: 0.17 + rnd() * 0.1, r: 2.35 + rnd() * 1.5, wob: rnd() * 6, big: 1.15 + rnd() * 0.5, record: new Float32Array(16), hue: PAPER[floor(rnd() * PAPER.length)] }))
    this.M = new T.Matrix4(); this.Q = new T.Quaternion(); this.F = new T.Vector3(); this.U = new T.Vector3(); this.X = new T.Vector3(); this.A = new T.Vector3(); this.B = new T.Vector3(); this.flies()
  }
  // where a letter is on its spiral. s: height in floors
  spiral(p, s, out) { const a = bridgeAngle(0) + p.side * PI / 2 + s * SLIDE.turn + S(this.t * 0.7 + p.wob) * 0.16, r = p.r + S(this.t * 0.9 + p.wob * 3) * 0.28; return out.set(-C(a) * r, s * FH + S(this.t * 1.6 + p.wob * 5) * 0.12, -S(a) * r) }
  letters(camera) {
    const { floors, hall } = this.stage.tower, W = min(14, floors + 1), mid = max(0, min(floors + 1 - W, camera.position.y / FH - W / 2)); for (const p of this.planes) {
      const s = mod(p.from + p.way * p.fast * this.t * (p.way < 0 ? 1.25 : 1) - mid, W) + mid, A = this.spiral(p, s, this.A), B = this.spiral(p, s + p.way * 0.05, this.B), { F, U, X, M, Q } = this, c = PAPER, r = p.record; F.subVectors(B, A).normalize(); const l = hypot(A.x, A.z), bank = 0.5; U.set(-A.x / l * bank, 1, -A.z / l * bank).normalize(); X.crossVectors(U, F).normalize(); U.crossVectors(F, X); Q.setFromRotationMatrix(M.makeBasis(X, U, F))
      // none flies into the lens: near the eye they make way around it
      { const c = camera.position, x = A.x - c.x, y = A.y - c.y, z = A.z - c.z, d = Math.hypot(x, y, z) || 1; if (d < 2.6) { const k = (1.7 + 0.9 * (d / 2.6) ** 2) / d; A.set(c.x + x * k, c.y + y * k, c.z + z * k) } }
      const edge = min(1, min(s - mid, mid + W - s) * 4) * p.big; r.set([A.x, A.y, A.z, max(0.001, edge), Q.x, Q.y, Q.z, Q.w, ...p.hue, 1, 0, PI, floor(s) * FH, hall]); p.at = A; this.extra.push({ what: 'plane', level: A.distanceTo(camera.position) < 7 ? 0 : 1, record: r }); void c
    }
  }
  // one ball between two bats: it falls on his side of the table and jumps
  rally(place, dt) {
    let g = this.rallies.get(place); if (!g) this.rallies.set(place, g = { two: null, look: 0, t: 0, to: 0, record: new Float32Array(16), long: 0.78, off: 0, was: 0 }); const plays = p => p.place === place && p.spot?.move === 'pong'
    // whoever leaves the table ends the game; two others begin a new one
    if (!g.two?.every(plays)) { g.two = null; if ((g.look -= dt) > 0) return; g.look = 0.7; const l = this.stage.people.all.filter(plays); if (l.length < 2) return; g.two = l.slice(0, 2); g.t = 0 }
    g.t += dt / g.long; if (g.t >= 1) { g.t -= 1; g.to = 1 - g.to; g.was = g.off; g.off = S(this.t * 7.3 + place.id) * 0.32; g.long = 0.7 + 0.14 * (S(this.t * 3.1) + 1); this.stage.noise?.tock(place, g.to) }
    const him = g.two[g.to]; if (g.t > 0.72 && g.hit !== g.to) { g.hit = g.to; if (him.robot && !(this.stage.people.now - him.met < 1.6)) him.robot.play('pong', { loop: false, then: 'pongready', fade: 0.08, speed: 0.9, again: true }) }
    const c = C(0.5), s = S(0.5), k = g.t, q = g.to ? 1 : -1, a = -q * 1.42, b = q * 1.42, u = a + (b - a) * k, side = g.was + (g.off - g.was) * k, hop = k < 0.7 ? S(k / 0.7 * PI) * 0.36 + (1 - k / 0.7) * 0.2 : S((k - 0.7) / 0.3 * PI * 0.62) * 0.26, x = u * c + side * s, z = 0.3 - u * s + side * c, [i, j] = [g.two[0].spot.x, g.two[1].spot.x], flip = i > j ? -1 : 1; void flip
    inTower(place.A, place.floor, x, 0.785 + hop, z, this.A); g.record.set([this.A.x, this.A.y, this.A.z, 0.27, 0, 0, 0, 1, 1, 0.95, 0.8, 1, place.A, place.data[8], place.y, place.data[11]]); this.extra.push({ what: 'ball', level: 1, record: g.record })
    // the bats, in the hands of the two
    g.two.forEach((p, i) => { const r = p.robot; if (!r) return; const e = (g.bats ??= [new Float32Array(16), new Float32Array(16)])[i], h = r.bone.hand; h.getWorldPosition(this.A); h.getWorldQuaternion(this.Q); this.B.set(0, -0.1, 0.06).applyQuaternion(this.Q); this.Q.multiply(this.tilt ??= new T.Quaternion().setFromEuler(new T.Euler(1.2, 0, 1.57))); this.A.add(this.B); e.set([this.A.x, this.A.y, this.A.z, 1.5, this.Q.x, this.Q.y, this.Q.z, this.Q.w, ...(i ? BLUE : RED), 1, place.A, place.data[8], place.y, place.data[11]]); this.extra.push({ what: 'bat', level: 0, record: e }) })
  }
  // ---- fireflies: soft dots of light, their ways are worked out in the graphics card
  flies() {
    const N = this.most = phone ? 60 : 180, g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.spots = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.spots.setUsage(T.DynamicDrawUsage); g.setAttribute('spot', this.spots); g.instanceCount = N
    const { light, city, tower } = this.stage, m = new T.NodeMaterial(), t = this.time = uniform(0), on = this.shown = uniform(1), a = attribute('spot', 'vec4'), p = attribute('position', 'vec3'), w = a.w, turn = (f, o) => sin(t.mul(f).add(w.mul(o)))
    const at = a.xyz.add(vec3(turn(0.31, 71).mul(0.7).add(turn(0.83, 13).mul(0.22)), turn(0.43, 37).mul(0.42).add(turn(1.1, 91).mul(0.1)), turn(0.27, 53).mul(0.7).add(turn(0.71, 29).mul(0.25)))), blink = sin(t.mul(w.mul(0.7).add(0.9)).add(w.mul(200))).mul(0.5).add(0.5), bright = blink.mul(blink).mul(on), d = at.sub(cameraPosition), far = length(d), X = normalize(cross(d, vec3(0, 1, 0))), Y = normalize(cross(X, d)), size = far.mul(0.0016).max(0.05).mul(step(0.001, a.w))
    m.positionNode = at.add(X.mul(p.x).mul(size)).add(Y.mul(p.y).mul(size)); const c = varying(vec3(p.x, p.y, bright)); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    m.fragmentNode = Fn(() => { const r = dot(c.xy, c.xy), heart = exp(r.mul(-26)), halo = exp(r.mul(-4.5)).sub(0.011).max(0), glow = heart.mul(9).add(halo.mul(0.55)).mul(c.z); return vec4(squash(vec3(1.0, 0.86, 0.32).mul(glow).mul(light.exposure)), heart.mul(c.z).mul(0.8)) })()
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.name = 'fireflies'; tower.group.add(this.mesh); void city; void float; void cos; void positionWorld
  }
  // the gardens near the eye get them
  swarm(camera, bent) {
    const { tower } = this.stage, F = tower.floors, c = camera.position, all = this.gardens ??= tower.places.filter(p => p.kind === 'garden' || p.title), near = all.filter(p => !tower.apart.value || p.floor === tower.home).map(p => [Math.abs(p.y + 1.5 - c.y) > (p.title ? 9 : 5) ? 99 : hypot(p.x - c.x, p.z - c.z), p]).filter(q => q[0] < 30).sort((a, b) => a[0] - b[0]).slice(0, phone ? 3 : 7), sign = near.map(q => q[1].id).join(); this.shown.value = bent ? 0 : 1; if (sign === this.sign) return; this.sign = sign; const l = this.spots.array; l.fill(0); let i = 0; const each = floor(this.most / max(1, near.length)); for (const [, p] of near) for (let k = 0; k < min(26, each); k++) { const u = mod(k * 0.618 + p.id * 0.37, 1), v = mod(k * 0.7549 + p.id * 0.11, 1), q = inTower(p.A, p.floor, (u - 0.5) * (p.room ? 9 : 6), 0.75 + mod(k * 0.5698, 1) * 1.5, (v - 0.5) * 6.4 - 0.2, this.A), o = i++ * 4; l[o] = q.x; l[o + 1] = q.y; l[o + 2] = q.z; l[o + 3] = 0.05 + mod(k * 0.4142 + 0.07 * p.id, 0.95) } this.spots.needsUpdate = true; void F
  }
  update(dt, camera) {
    this.t += dt; this.time.value += dt; this.extra.length = 0; const bent = this.stage.tower.bent.value > 1e-4; this.swarm(camera, bent); if (bent || this.stage.weight.on) return this.extra; this.letters(camera); for (const p of this.stage.tower.near) if (p.kind === 'play') this.rally(p, dt); return this.extra
  }
}
export { abs, atan2 }
