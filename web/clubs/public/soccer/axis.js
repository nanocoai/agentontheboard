// SPDX-License-Identifier: Apache-2.0
// What floats round the middle of the wheel: at each open side a round board that shows the score to everybody who flies, always the
// right way up for the one who looks, and three small cameras that follow the ball along the glass.
import * as T from 'three/webgpu'
import { Fn, cameraPosition, dot, float, floor, fract, fwidth, length, mix, normalize, positionLocal, positionWorld, pow, reflect as bounce, smoothstep, texture, vec2, vec3 } from 'three/tsl'
import { phone } from '../engine/load.js'
import { MOVES } from '../engine/light.js'
import { R } from '../play/soccer.js'
import { moved, solid } from './wild.js'
const { PI, abs, atan2, cos, exp, hypot, max, min, sin } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), wrap = a => atan2(sin(a), cos(a)), FACE = 1.62, FAR = 13.6, DOTS = 116, SIZE = 512
const A = V(), B = V(), C = V(), U = V(), M = new T.Matrix4(), Q = new T.Quaternion()
export class Axis {
  constructor(stage) { this.stage = stage; this.group = new T.Group(); this.group.name = 'axis'; this.up = V(0, 1); this.text = ''; this.hue = '#ffffff'; this.left = 0; this.told = ''; this.time = 0 }
  mesh(g, name) { const m = new T.Mesh(g, this.stage.kit.plain); m.name = name; m.castShadow = true; m.layers.enable(MOVES); return m }
  build() { this.boards(); this.cameras(); return this.group }
  boards() {
    const { light } = this.stage, n = phone ? 48 : 96, turned = (list, k = n) => moved(new T.LatheGeometry(list.map(q => new T.Vector2(...q)), k), 0, 0, 0, PI / 2), shell = turned([[0, -0.66], [0.5, -0.64], [1.15, -0.54], [1.7, -0.32], [1.9, -0.06], [1.93, 0.1], [1.88, 0.26], [1.78, 0.33], [1.68, 0.31], [FACE, 0.24]]), ring = (r, t, z) => moved(new T.TorusGeometry(r, t, 10, n), 0, 0, z)
    const pods = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU, x = cos(a) * 1.42, y = sin(a) * 1.42; return [[moved(new T.CylinderGeometry(0.13, 0.17, 0.26, 20), x, y, -0.56, PI / 2), '#33394a', { rough: 0.35, metal: 0.4 }], [moved(new T.SphereGeometry(0.105, 16, 10), x, y, -0.66), '#8fd6ff', { glow: 1.7 }]] }).flat()
    const g = solid([[shell, '#f1f3f7', { rough: 0.24, coat: 1, metal: 0.05 }], [ring(1.935, 0.045, 0.06), '#e0a94a', { metal: 0.25, rough: 0.22, coat: 1 }], [ring(1.73, 0.026, 0.335), '#ffe2b0', { glow: 2.4 }], [ring(0.62, 0.03, -0.655), '#e0a94a', { metal: 0.25, rough: 0.22, coat: 1 }], ...pods])
    const c = this.canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), t = this.picture = new T.CanvasTexture(c); Object.assign(t, { colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4 }); this.draw({ score: [0, 0], clock: 10800, phase: 'home' })
    const m = new T.NodeMaterial(); m.fragmentNode = Fn(() => {
      const at = positionLocal.xy.div(FACE), p = at.mul(0.5).add(0.5).mul(DOTS), fine = fwidth(p).length(), lamp = mix(smoothstep(0.52, 0.28, length(fract(p).sub(0.5))).mul(1.75), float(1), smoothstep(0.25, 0.8, fine)), cell = mix(floor(p).add(0.5), p, smoothstep(0.3, 0.9, fine)).div(DOTS), pic = texture(this.picture, vec2(cell.x, cell.y)).rgb
      const P = positionWorld, N = normalize(vec3(0, 0, P.z.negate())), Vw = normalize(cameraPosition.sub(P)), gloss = light.seen(P, bounce(Vw.negate(), N), float(0.2)).mul(pow(dot(N, Vw).clamp().oneMinus(), 5).mul(0.6).add(0.035)); return light.finish(pic.mul(lamp).mul(1.7).add(vec3(0.006, 0.008, 0.014)).add(gloss))
    })()
    const disc = new T.CircleGeometry(FACE, n); this.list = [1, -1].map(s => { const o = new T.Group(), body = this.mesh(g, 'round board'), face = new T.Mesh(disc, m); face.position.z = 0.24; o.position.z = s * FAR; o.add(body, face); this.group.add(o); return { o, s } })
  }
  // one picture for both: the score, how long the round still lasts, and what happens at this moment. While nobody plays: whose ring it is
  draw(game) {
    const { teams, club } = this.stage, x = this.canvas.getContext('2d'), H = SIZE / 2, [a, b] = teams.all, cream = '#fff0d2', words = (t, X, Y, size, hue, wide = SIZE) => { x.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = hue; x.fillText(t, X, Y, wide) }, home = game.phase === 'home'; x.fillStyle = '#04060e'; x.fillRect(0, 0, SIZE, SIZE)
    // the round as a ring that empties; at home it shows how full the stands are
    const part = max(0, min(1, home ? this.share ?? 0 : game.clock / 10800)); x.lineWidth = 20; x.lineCap = 'butt'; for (let i = 0; i < 60; i++) { const q = -PI / 2 + (i + 0.12) / 60 * TAU, on = i / 60 < part; x.strokeStyle = on ? (i < 30 ? b.ink : a.ink) : '#141a2c'; x.beginPath(); x.arc(H, H, H - 22, q, q + TAU / 60 * 0.76); x.stroke() }
    if (this.text) { x.fillStyle = this.hue; x.fillRect(0, H - 74, SIZE, 148); words(this.text, H, H + 6, 118, '#05060c', SIZE - 92); this.picture.needsUpdate = true; return }
    if (home) { const [one, two] = this.title ?? [club?.name ?? '', '']; words(one, H, H - (two ? 26 : 0), 84, cream, SIZE - 90); if (two) words(two, H, H + 66, 52, a.ink, SIZE - 130); this.picture.needsUpdate = true; return }
    words(game.score[0], H - 104, H + 4, 190, a.ink); words(game.score[1], H + 104, H + 4, 190, b.ink); words(':', H, H - 8, 130, cream); const s = max(0, Math.ceil(game.clock / 60)); words(game.golden ? 'GOLDEN' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, H, H + 146, 66, cream, 260)
    // the first letter of each team over its number
    for (const [t, X] of [[a, H - 104], [b, H + 104]]) { x.fillStyle = t.ink; x.beginPath(); x.arc(X, H - 146, 34, 0, TAU); x.fill(); words([...t.name][0]?.toUpperCase() ?? '', X, H - 142, 44, '#04060e', 60) } this.picture.needsUpdate = true
  }
  // a word instead of the score, so many seconds long
  say(text, hue, long) { this.text = text; this.hue = hue; this.left = long }
  cameras() {
    const ball = (r, x = 0, y = 0, z = 0, s = [1, 1, 1]) => { const g = new T.SphereGeometry(r, phone ? 16 : 28, phone ? 10 : 18); g.scale(...s); return moved(g, x, y, z) }, tube = (r0, r1, l, x, y, z) => moved(new T.CylinderGeometry(r0, r1, l, phone ? 16 : 28), x, y, z, PI / 2), hoop = s => [[moved(new T.TorusGeometry(0.15, 0.026, 10, phone ? 20 : 36), s * 0.36, 0.05, -0.02, PI / 2), '#f1f3f7', { rough: 0.24, coat: 1 }], [moved(new T.TorusGeometry(0.118, 0.012, 8, phone ? 20 : 36), s * 0.36, 0.05, -0.02, PI / 2), '#8fd6ff', { glow: 2.2 }], [moved(new T.CylinderGeometry(0.02, 0.026, 0.12, 10), s * 0.215, 0.04, -0.02, 0, 0, PI / 2), '#33394a', { metal: 0.4, rough: 0.35 }]]
    const g = solid([[ball(0.19, 0, 0, 0, [1, 0.9, 1.12]), '#f1f3f7', { rough: 0.22, coat: 1 }], [tube(0.115, 0.125, 0.12, 0, -0.01, 0.2), '#22262f', { rough: 0.3, coat: 1 }], [tube(0.085, 0.085, 0.02, 0, -0.01, 0.262), '#1a4a78', { rough: 0.06, coat: 1, glow: 0.35 }], [moved(new T.TorusGeometry(0.1, 0.012, 8, 32), 0, -0.01, 0.265), '#e0a94a', { metal: 0.3, rough: 0.2, coat: 1 }], [ball(0.028, 0, 0.165, 0.1), '#ff2a1a', { glow: 2.6 }], [moved(new T.CylinderGeometry(0.008, 0.008, 0.16, 6), -0.07, 0.22, -0.1), '#33394a'], ...hoop(1), ...hoop(-1)])
    this.flies = [[-0.62, 8.9, 3.9], [0.5, -9.1, 4.7], [1.25, 8.4, 5.6]].map(([off, w, h], i) => { const o = this.mesh(g, 'camera'); o.scale.setScalar(1.5); this.group.add(o); return { o, off, w, h, a: off, y: h, z: w, va: 0, vy: 0, vz: 0, i } })
  }
  update(dt, game, eye, ball) {
    this.time += dt; if (this.left > 0 && (this.left -= dt) <= 0) this.text = ''; const told = `${game.phase === 'home' ? `${this.title} ${(this.share ?? 0).toFixed(2)}` : `${game.score} ${Math.ceil(game.clock / 60)}`} ${this.text} ${game.golden} ${this.stage.teams.key}`; if (told !== this.told) { this.told = told; this.draw(game) }
    // the right way up for whoever looks
    A.copy(eye.up).setZ(0); if (A.lengthSq() > 0.05) { A.normalize(); if (this.up.dot(A) < -0.95) this.up.x += 0.2; this.up.lerp(A, dt ? 1 - exp(-dt * 2.6) : 1).setZ(0).normalize() }
    for (const b of this.list) { C.set(0, 0, -b.s); U.copy(this.up); B.copy(C).negate().cross(U); b.o.quaternion.setFromRotationMatrix(M.makeBasis(B, U, C)) }
    // the cameras hurry after the ball, each at its own distance; who comes too near is looked at from higher up
    const b = atan2(ball.x, -ball.y), h = min(0.05, dt), far = this.stage.live.tv; for (const f of this.flies) { const side = far ? -abs(f.w) : f.w // the great camera of a match looks from the home stand: these keep out of its way
      f.o.position.set(sin(f.a) * (R - f.y), -cos(f.a) * (R - f.y), f.z); const close = f.o.position.distanceTo(eye.at) < 4 ? 2.2 : 0, da = wrap(b + f.off * (0.85 + 0.15 * sin(this.time * 0.31 + f.i)) - f.a), k = 5.5, d = 3.6; f.va += (da * k - f.va * d) * h; f.vy += ((f.h + close + 0.35 * sin(this.time * 0.8 + f.i * 2)) - f.y) * k * h - f.vy * d * h; f.vz += ((side + ball.z * 0.12) - f.z) * k * h - f.vz * d * h; f.va = max(-1.1, min(1.1, f.va)); f.a = wrap(f.a + f.va * h); f.y += f.vy * h; f.z += f.vz * h
      U.set(-sin(f.a), cos(f.a), 0); C.copy(ball).sub(f.o.position).normalize(); A.set(cos(f.a), sin(f.a), 0); U.addScaledVector(A, max(-0.5, min(0.5, f.va * 0.55))).normalize(); B.crossVectors(U, C).normalize(); U.crossVectors(C, B); Q.setFromRotationMatrix(M.makeBasis(B, U, C)); f.o.quaternion.slerp(Q, dt ? 1 - exp(-dt * 7) : 1)
    }
  }
}
