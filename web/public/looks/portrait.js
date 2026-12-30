// SPDX-License-Identifier: Apache-2.0
// The small pictures of somebody in the panels (screens/face.js). The six robots bring theirs as files (screens/faces, made by
// tools/screens-faces.sh); whoever looks like nobody else is photographed here, once, the first time a panel shows them: five moods in
// one strip, as in those files. A studio of its own, with its own light: the picture is the same at noon and at night, in the house and in
// the Tower. The graphics card draws it beside the picture of the office and hands it over when it has time, so nothing stops.
import * as T from 'three/webgpu'
import { dot, float, max, mix, pow, smoothstep, vec3, vec4 } from 'three/tsl'
import { Light, lum } from '../engine/light.js'
import { Robots } from '../engine/robots.js'
import { uniform } from '../engine/uniform.js'
const MOODS = ['neutral', 'happy', 'joy', 'oops', 'asleep'], SIDE = 320, FAR = 40, TURN = 0.24
const vec = (...v) => uniform(new T.Vector3(...v)), curve = x => x.mul(x.mul(2.51).add(0.03)).div(x.mul(x.mul(2.43).add(0.59)).add(0.14)).clamp()
// A big soft lamp at the left above, a white wall at the right, and a light from behind for the edge. (The parts of engine/light.js that a robot asks for.)
export const studio = () => Object.assign(Object.create(Light.prototype), {
  to: vec(-0.48, 0.62, 0.62), sun: vec(1.5, 1.44, 1.34), front: vec(0.2, 0.2, 0.21), kind: uniform(0), open: uniform(0), level: uniform(0.2), balls: [],
  air: (P, N) => mix(vec3(0.42, 0.38, 0.4), vec3(0.98, 1.02, 1.1), smoothstep(-1, 0.9, N.y)).add(vec3(0.34, 0.33, 0.36).mul(smoothstep(-0.2, 1, N.x))).add(vec3(0.5, 0.52, 0.6).mul(smoothstep(0.1, 1, N.z.negate()))),
  seen: (P, R, rough) => { const box = (x, y, z, wide) => { const l = Math.hypot(x, y, z), d = dot(R, vec3(x / l, y / l, z / l)), soft = float(rough).mul(0.5).add(0.02); return smoothstep(float(wide).sub(soft), float(wide).add(soft), d) }; return mix(vec3(0.2, 0.19, 0.2), vec3(0.62, 0.66, 0.74), smoothstep(-0.6, 0.9, R.y)).add(vec3(1.9, 1.85, 1.75).mul(box(-0.6, 0.7, 0.5, 0.86))).add(vec3(0.7, 0.72, 0.8).mul(box(0.9, 0.35, 0.2, 0.88))) },
  sunOnMover: () => float(1),
  finish: c => { const top = max(c.r, max(c.g, c.b)).max(1e-4), shown = mix(c.div(top).mul(curve(top)), curve(c), 0.62), l = lum(shown), g = pow(mix(vec3(l), shown, 1.1).clamp(), vec3(1 / 2.2)); return vec4(mix(g, g.mul(g).mul(vec3(3).sub(g.mul(2))), 0.2), 1) }
})
export class Portraits {
  constructor(looks) { this.looks = looks; this.done = new Map(); this.line = []; this.told = null; this.warm = new Set() }
  /** The strip of five moods of a person: { url, at: [x, y, how near one goes for a round picture] }, or null as long as it is not made. `told` is called when there is a new one. */
  of(person) { const key = this.looks.key(person); if (!key) return null; const p = this.done.get(key); if (p !== undefined) return p; this.done.set(key, null); this.line.push([key, person]); this.next(); return null }
  // a picture that is wanted while the office still opens has to wait
  async next() {
    if (this.busy || !this.looks.on || !this.line.length) return; this.busy = true
    try { while (this.line.length) { const [key, person] = this.line.shift(); try { const p = await this.take(person); if (p) { this.done.set(key, p); this.told?.() } } catch (e) { console.warn('looks: no portrait:', e.message) } await new Promise(r => setTimeout(r, 120)) } } finally { this.busy = false }
  }
  async open() {
    const { stage } = this.looks, { kit } = stage, { renderer } = stage.picture, own = this.kit = new Robots(studio()); Object.assign(own, { models: {}, moves: kit.moves, bones: kit.bones, books: kit.books, props: {} }); own.plain = own.skin(); own.face = own.plate(); own.screen.value = 0.1
    this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(10, MOODS.length, 1, 80); this.target = new T.RenderTarget(SIDE * MOODS.length, SIDE, { samples: 4, type: T.UnsignedByteType, generateMipmaps: false }); this.renderer = renderer
  }
  async take(person) {
    if (!this.kit) await (this.opens ??= this.open()); const { scene, camera, target, renderer, looks, kit } = this, suit = looks.suit(person), worn = suit && await this.sewn(suit); if (suit && !worn && !looks.key({ ...person, avatar: { ...person.avatar, worn: null } })) return null /* (nobody can sew that: the picture of the robot is a file) */
    const all = MOODS.map(() => looks.make(person, { kit })), kind = worn ? 'cloth' : 'plain', first = !this.warm.has(kind); let [y, tall] = all[0].model.frame ?? [1.56 * 0.66, 1.56] /* an own model: from its own size */; const plain = tall
    if (worn) { kit.cloth ??= kit.skin((await import('../office/cloth.js')).clothing()) /* (only where somebody wears an outfit) */; for (const { mesh } of all) { mesh.geometry = worn.g; mesh.material = kit.cloth } const low = y - tall / 2; tall = Math.max(tall, worn.top + 0.06 - low) /* (ears and crowns stay in the picture) */; y = low + tall / 2 }
    camera.fov = 2 * Math.atan(tall * 0.5 / FAR) * 180 / Math.PI; camera.position.set(Math.sin(TURN) * FAR, y + FAR * 0.07, Math.cos(TURN) * FAR); camera.lookAt(0, y, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    all.forEach((r, i) => { const x = (i - (MOODS.length - 1) / 2) * tall; scene.add(r.group); r.place(Math.cos(TURN) * x, -Math.sin(TURN) * x, Math.atan2(x, FAR)); r.play('idle', { fade: 0 }); r.feel(MOODS[i]); r.lookAt(null); for (let k = 0; k < 90; k++) { r.idleAt = 1e9; r.idle = [0, 0]; r.blink = 9; r.update(1 / 60) } })
    // its two programs are made beside the picture, before the first portrait
    if (first) { const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); const ready = renderer.compileAsync(scene, camera); renderer.setRenderTarget(was); await ready; this.warm.add(kind) }
    const was = renderer.getRenderTarget(), colour = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(was); renderer.setClearColor(colour, alpha)
    for (const r of all) looks.free(r); return this.develop(await renderer.readRenderTargetPixelsAsync(target, 0, 0, target.width, target.height), all[0].model, worn ? tall / plain : 0)
  }
  // Whoever is in sight has clothes that fit already. For the others they are sewn now, after everybody who is in sight
  async sewn({ what, id, bare, key }) {
    const tailor = await this.looks.stage.wear?.tailor(), end = performance.now() + 20_000; while (tailor && !tailor.closed && !(tailor.can && !tailor.can[what]) && performance.now() < end) { const m = tailor.made.get(key); if (m?.sorry) break; if (m && tailor.ready) return m; if (!m && !tailor.want.has(key)) tailor.want.set(key, { what, id, bare, far: 1e3 }); await new Promise(r => setTimeout(r, 60)) } return null
  }
  // from the graphics card into a picture of the page. (At the edges its colours are already mixed with nothing.)
  async develop(data, model, dressed) {
    const { width: w, height: h } = this.target, step = data.length / h, flip = !this.renderer.backend.isWebGPUBackend, out = new ImageData(w, h), O = out.data; for (let y = 0; y < h; y++) { const from = (flip ? h - 1 - y : y) * step; for (let x = 0; x < w * 4; x += 4) { const a = data[from + x + 3]; if (!a) continue; const o = y * w * 4 + x; for (let k = 0; k < 3; k++) O[o + k] = Math.min(255, data[from + x + k] * 255 / a); O[o + 3] = a } }
    const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(out, 0, 0); return { url: URL.createObjectURL(await c.convertToBlob({ type: 'image/webp', quality: 0.9 })), at: model.frame ? [0.5, 0.5, dressed || 1] : model.pack ? [0.485, 0.47, 1.34 * (dressed || 1)] : dressed ? [0.47, 0.5, 1.32 * dressed] /* (a round picture shows the hood too) */ : null }
  }
}
