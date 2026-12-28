// The glow of three.js with one change: its five blurs share one shader (their numbers are uniforms), so a first visit
// waits for one of them, not for five.
import * as T from 'three/webgpu'
import { Fn, Loop, int, nodeObject, texture, uv, vec4 } from 'three/tsl'
import { uniform, uniformArray } from './uniform.js'
import BloomNode from 'three/addons/tsl/display/BloomNode.js'
const MOST = 11
class Glow extends BloomNode {
  static get type() { return 'GlowNode' }
  _getSeparableBlurMaterial(sharedContext, wide) {
    const sigma = wide / 3, k = Array.from({ length: wide }, (_, i) => 0.39894 * Math.exp(-0.5 * i * i / (sigma * sigma)) / sigma), taps = []
    for (let i = 1; i < wide; i += 2) { const a = k[i], b = i + 1 < wide ? k[i + 1] : 0; taps.push(new T.Vector2((i * a + (i + 1) * b) / (a + b), a + b)) }
    const count = uniform(taps.length, 'int'), middle = uniform(k[0]), list = uniformArray(Array.from({ length: MOST }, (_, i) => taps[i] ?? new T.Vector2()), 'vec2'), from = texture(null), size = uniform(new T.Vector2()), way = uniform(new T.Vector2(0.5, 0.5)), m = new T.NodeMaterial()
    m.contextNode = sharedContext; m.name = 'Bloom_separable'
    m.fragmentNode = Fn(() => { const at = uv(), sum = from.sample(at).rgb.mul(middle).toVar(); Loop({ start: int(0), end: count, type: 'int', condition: '<' }, ({ i }) => { const t = list.element(i), d = way.mul(size).mul(t.x); sum.addAssign(from.sample(at.add(d)).rgb.add(from.sample(at.sub(d)).rgb).mul(t.y)) }); return vec4(sum, 1) })()
    return Object.assign(m, { needsUpdate: true, colorTexture: from, direction: way, invSize: size })
  }
}
export const glow = (node, strong, radius, from) => new Glow(nodeObject(node), strong, radius, from)
