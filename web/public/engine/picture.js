// The frame: drawn once with four samples in every pixel, already squeezed so edges stay smooth; then the blur of the
// distance, the glow, the film. No random numbers and no old frames anywhere, so a still picture stands still.
import * as T from 'three/webgpu'
import { Fn, abs, dot, float, floor, fract, length, max, min, mix, pass, pow, rtt, screenCoordinate, screenUV, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl'
import { uniform } from './uniform.js'
import { glow } from './glow.js'
import { ask, phone, webgl } from './load.js'
import { lum, squash, unsquash } from './light.js'
import { Steady } from './steady.js'

export const FINE = 3 // the layer of hair, silk and dust
const curve = x => x.mul(x.mul(2.51).add(0.03)).div(x.mul(x.mul(2.43).add(0.59)).add(0.14)).clamp()
export class Picture {
  // renderer: the one of another world, when two take turns on the same canvas (home/main.js)
  constructor(canvas, renderer = new T.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: webgl })) {
    this.renderer = renderer
    this.renderer.toneMapping = T.NoToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.focus = uniform(6)          // metres from the eye that are sharp
    this.blur = uniform(0)           // how much the rest is not: 0 to 1
    this.glow = uniform(0.5)
    this.dark = uniform(0)           // 0 to 1: the whole picture fades out
    this.edge = uniform(0.32)
    this.shade = uniform(new T.Vector3(0.97, 0.985, 1.05)); this.bright = uniform(new T.Vector3(1.03, 1.005, 0.965))
    this.rich = uniform(1.1); this.gain = uniform(1.0)
    this.share = 1
    this.tall = uniform(1080)       // points from top to bottom
    this.low = uniform(1080)        // what the blur is measured with: the height, on a tall screen the width
    this.seen = texture(new T.Texture()) // what was drawn first: colour, and 1 + how far away
    this.pace = new Steady()
  }
  // far: blur of the distance. deep: a much stronger one, as in photographs of tiny things.
  // fine: hair, silk and dust (layer FINE) are drawn after the blur, on their own; they bring their own blur (thread.js).
  build(scene, camera, { far = !phone, deep = false, fine = false } = {}) {
    Object.assign(this, { scene, camera })
    const lit = this.lit = pass(scene, camera, { samples: 4 }), shot = lit.getTextureNode('output')
    this.seen.value = lit.renderTarget.texture
    let image = c => unsquash(shot.sample(c).rgb)
    const low = size => min(size.y, size.x.mul(1.25)) // on a tall screen the blur follows the width
    if (far && !ask.has('sharp')) {
      // Blur of the distance: every pixel gathers from a fixed spiral of 43 neighbours, each only as far as it is out of focus.
      const size = uniform(new T.Vector2(1, 1)); this.halfSize = size
      const spread = d => abs(float(1).div(this.focus).sub(float(1).div(d))).mul(this.focus).mul(this.blur).mul(low(size).mul(0.05)).min(low(size).mul(0.016))
      const small = this.small = rtt(Fn(() => { const px = vec2(0.5).div(size), a = shot.sample(screenUV.add(px.mul(vec2(-0.5, -0.5)))), b = shot.sample(screenUV.add(px.mul(vec2(0.5, 0.5)))), c = shot.sample(screenUV.add(px.mul(vec2(-0.5, 0.5)))), d = shot.sample(screenUV.add(px.mul(vec2(0.5, -0.5)))); return vec4(a.rgb.add(b.rgb).add(c.rgb).add(d.rgb).div(4), min(min(a.a, b.a), min(c.a, d.a)).sub(1).max(0.05)) })(), 4, 4)
      const dots = []; for (let r = 1.0, i = 0; r < 11.5; i++) { dots.push([Math.cos(i * 2.39996) * r, Math.sin(i * 2.39996) * r, r]); r += (phone ? 2.7 : 1.55) / r }
      const front = deep ? 4 : 0, soft = this.soft = rtt(Fn(() => {
        const me = small.sample(screenUV), depth = me.a.toVar(), mine = spread(depth).toVar(), unit = low(size).mul(0.016).div(11.5), sum = unsquash(me.rgb).toVar(), n = float(1).toVar(), over = float(0).toVar()
        for (const [x, y, r] of dots) { const s = small.sample(screenUV.add(vec2(x, y).mul(unit).div(size))), R = unit.mul(r), his = spread(s.a).toVar(); const reach = mix(his, min(his, mine.mul(1.6)), smoothstep(0, 0.25, s.a.sub(depth))), on = smoothstep(R.sub(unit), R.add(unit), reach); sum.addAssign(mix(sum.div(n), unsquash(s.rgb), on)); n.addAssign(1); over.addAssign(on.mul(smoothstep(0.1, 0.35, float(1).sub(s.a.div(depth))))) }
        return vec4(squash(sum.div(n)), max(mine, over.div(dots.length).mul(front)))
      })(), 4, 4)
      // 43 points leave gaps between them, which show as streaks: four looks at the result, a little apart, close them
      const filled = (c, px) => { const one = smoothstep(1.2, 5.5, px).div(size).toVar(), at = (x, y) => soft.sample(c.add(vec2(x, y).mul(one))); return at(1.5, 0.5).add(at(-0.5, 1.5)).add(at(-1.5, -0.5)).add(at(0.5, -1.5)).mul(0.25) }
      image = c => { const f = shot.sample(c), px = spread(f.a.sub(1).max(0.05)).toVar(), s = filled(c, px); return unsquash(mix(f.rgb, s.rgb, smoothstep(0.35, 1.3, max(px, s.a.mul(0.9))))) }
      if (deep) { // the same once more on a picture of a quarter the size, reaching three times as far
        const size = this.quarterSize = uniform(new T.Vector2(1, 1)), wide = d => abs(float(1).div(this.focus).sub(float(1).div(d))).mul(this.focus).mul(this.blur).mul(low(size).mul(0.05)).min(low(size).mul(0.05)), first = image
        const tiny = this.tiny = rtt(Fn(() => { const px = vec2(0.5).div(size), all = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => small.sample(screenUV.add(px.mul(vec2(x, y))))); return vec4(all.map(a => a.rgb).reduce((a, b) => a.add(b)).div(4), all.map(a => a.a).reduce((a, b) => min(a, b))) })(), 4, 4)
        const blurred = this.blurred = rtt(Fn(() => {
          const me = tiny.sample(screenUV), depth = me.a.toVar(), mine = wide(depth).toVar(), unit = low(size).mul(0.05).div(11.5), sum = unsquash(me.rgb).toVar(), n = float(1).toVar(), over = float(0).toVar()
          for (const [x, y, r] of dots) { const s = tiny.sample(screenUV.add(vec2(x, y).mul(unit).div(size))), R = unit.mul(r), his = wide(s.a).toVar(); const reach = mix(his, min(his, mine.mul(1.6)), smoothstep(0, 0.25, s.a.sub(depth))), on = smoothstep(R.sub(unit), R.add(unit), reach); sum.addAssign(mix(sum.div(n), unsquash(s.rgb), on)); n.addAssign(1); over.addAssign(on.mul(smoothstep(0.1, 0.35, float(1).sub(s.a.div(depth))))) }
          return vec4(squash(sum.div(n)), max(mine.div(low(size).mul(0.05)), smoothstep(0, 0.45, over.div(dots.length)).mul(0.42)))
        })(), 4, 4)
        image = c => { const b = blurred.sample(c), d = shot.sample(c).a.sub(1).max(0.05), far = wide(d).div(low(size).mul(0.05)); return mix(first(c), unsquash(b.rgb), smoothstep(0.2, 0.42, max(far, b.a))) }
      }
    }
    let bright = shot
    if (fine) {
      const only = new T.Layers(); only.set(FINE)
      const thin = this.thin = pass(scene, camera, { samples: 1 }); thin.setLayers(only)
      const over = image, on = thin.getTextureNode('output')
      const whole = this.whole = rtt(Fn(() => { const a = squash(over(screenUV)).toVar(), t = on.sample(screenUV); return vec4(a.mul(t.a.clamp().oneMinus()).add(t.rgb), 1) })(), 4, 4)
      image = c => unsquash(whole.sample(c).rgb); bright = whole
    }
    const halo = this.halo = glow(bright, 1, 0.72, 0.62); halo.smoothWidth.value = 0.3; halo.setResolutionScale(phone ? 0.25 : 0.5)
    const out = Fn(() => {
      const at = screenUV.sub(0.5), c = image(screenUV).add(halo.rgb.mul(this.glow)).mul(this.gain).mul(smoothstep(0.42, 1.0, length(at.mul(vec2(1, 0.92)))).mul(this.edge).oneMinus()).toVar()
      const top = max(c.r, max(c.g, c.b)).max(1e-4), shown = mix(c.div(top).mul(curve(top)), curve(c), 0.62).toVar(), l = lum(shown)
      shown.assign(mix(vec3(l), shown, this.rich).max(0)); shown.mulAssign(mix(this.shade, this.bright, smoothstep(0.05, 0.75, l)))
      const g = pow(shown.clamp(), vec3(1 / 2.2)), s = mix(g, g.mul(g).mul(vec3(3).sub(g.mul(2))), 0.22)
      // a fixed grain finer than one step of the screen, against bands in the sky. It does not move.
      const q = screenCoordinate.xy, grain = fract(float(52.9829189).mul(fract(dot(floor(q), vec2(0.06711056, 0.00583715))))).sub(0.5).div(255)
      return vec4(mix(s.add(grain), vec3(0), this.dark), 1)
    })()
    this.pipeline = new T.RenderPipeline(this.renderer, out); this.pipeline.outputColorTransform = false
    this.size()
  }
  // Up to 1440p worth of points on a computer, up to 1.7 million on a phone; less if the card cannot follow.
  size() {
    const w = innerWidth, h = innerHeight, { renderer, camera } = this, most = phone ? 1.7e6 : 2560 * 1440 * 1.05
    // On a plain screen a fast card draws more points than the screen shows: thin lines flicker two to ten times less (tools/shimmer.js).
    const fast = !phone && /apple|nvidia/i.test(renderer.backend.device?.adapterInfo?.vendor ?? ''), points = fast ? Math.max(1.5, devicePixelRatio) : devicePixelRatio
    renderer.setPixelRatio(Math.min(phone ? 2.2 : 2, points, Math.sqrt(most / (w * h))) * this.share)
    renderer.setSize(w, h, false)
    const { width, height } = renderer.domElement
    this.tall.value = height; this.low.value = Math.min(height, width * 1.25)
    this.whole?.setSize(width, height)
    if (this.tiny) { const a = Math.max(2, width >> 2), b = Math.max(2, height >> 2); this.tiny.setSize(a, b); this.blurred.setSize(a, b); this.quarterSize.value.set(a, b) }
    if (this.small) { const a = Math.max(2, width >> 1), b = Math.max(2, height >> 1); this.small.setSize(a, b); this.soft.setSize(a, b); this.halfSize.value.set(a, b) }
    camera.aspect = w / h; this.shaped?.(camera.aspect); camera.updateProjectionMatrix()
  }
  // What the person chose: 'fine' keeps all points, 'fast' takes few and leaves the card cool, anything else follows the card.
  quality(v) { this.want = v === 'fine' || v === 'fast' ? v : null; this.pace = new Steady(); this.share = v === 'fast' ? 0.6 : 1; this.plain = v === 'fast'; this.size() }
  // Too slow for the card: fewer points (steady.js).
  // Not the points but the many things are too slow, in a browser without WebGPU: no picture in the floor any more (plain).
  steady(dt) { if (this.want) return; const share = this.pace.next(dt, this.share); if (this.pace.busy && !this.renderer.backend.isWebGPUBackend) this.plain = true; if (share !== this.share) { this.share = share; this.size() } }
  // Every shader before the first picture, also of what is hidden or out of sight now.
  // how much of the shader work is done, 0 to 1
  made() { const [all, done] = this.shaders ?? [0, 0]; return all ? done / all : 0 }
  async ready(light) {
    const { renderer, scene } = this, was = [], dev = renderer.backend.device, count = this.shaders = [0, 0]
    if (dev) dev.createRenderPipelineAsync = function (d) { count[0]++; return GPUDevice.prototype.createRenderPipelineAsync.call(this, d).finally(() => { count[1]++ }) }
    scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false })
    const mask = this.camera.layers.mask, jobs = [this.lit.compileAsync(renderer)]; if (this.thin) { this.camera.layers.set(FINE); jobs.push(this.thin.compileAsync(renderer)); this.camera.layers.mask = mask }
    for (const [o, v] of was) o.visible = v
    let over = false; const main = Promise.all(jobs); jobs.push(light?.shades(renderer, scene, () => over).catch(() => {})); await main; over = true; await Promise.all(jobs); if (dev) delete dev.createRenderPipelineAsync
    return () => { for (const [o, , c] of was) o.frustumCulled = c }
  }
  render() { this.pipeline.render() }
  // For a picture that was made for a while only (a room of one's own). The renderer stays: it belongs to the other world
  free() { for (const k of ['lit', 'thin', 'small', 'soft', 'tiny', 'blurred', 'whole', 'halo', 'pipeline']) this[k]?.dispose() }
}
