// SPDX-License-Identifier: Apache-2.0
// Looks at one floor as it comes out of the light oven, before it is packed: its shapes from build.js, its light from work/house-light.
//   see.html?what=hall-pool&hour=evening&view=floor      view: floor, near, house, left, or eye:x,y,z:x,y,z:lens
import * as T from 'three/webgpu'
import { Fn, attribute, cameraPosition, float, max, mix, normalWorld, normalize, positionWorld, pow, reflect, shadow, smoothstep, uniform, vec3, vec4 } from 'three/tsl'
import { build } from './build.js'
import { SUN } from '../../public/house/measures.js'
const ask = new URLSearchParams(location.search), what = ask.get('what') ?? 'hall-pool', hour = ask.get('hour') ?? 'day', say = t => { document.getElementById('log').textContent = t }
const HOURS = { day: { w: [[1, 1, 1], [1, 1, 1], [0.42, 0.42, 0.42]], glow: 0.62, exposure: 0.92, back: '#dbcbb6', sun: 1 }, evening: { w: [[0.065, 0.086, 0.1625], [0, 0, 0], [1.18, 1.11, 1.015]], glow: 0.95, exposure: 1.12, back: '#354060', sun: 0 } }, now = HOURS[hour]
const curve = x => x.mul(x.mul(2.51).add(0.03)).div(x.mul(x.mul(2.43).add(0.59)).add(0.14)).clamp()
globalThis.addEventListener('error', e => { say('ERROR ' + e.message); globalThis.failed = e.message; document.body.className = 'failed' }); globalThis.addEventListener('unhandledrejection', e => { say('ERROR ' + (e.reason?.stack ?? e.reason)); globalThis.failed = String(e.reason?.stack ?? e.reason) })
const made = build(/^side\d$/.test(what) ? { side: +what.slice(4) } : { room: what }), [info, raw] = await Promise.all([fetch(`/house-light/${what}.json`).then(r => r.json()), fetch(`/house-light/${what}.bin`).then(r => r.arrayBuffer())])
const renderer = new T.WebGPURenderer({ antialias: true, forceWebGL: ask.has('gl') }); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.shadowMap.enabled = true; document.body.append(renderer.domElement); await renderer.init()
const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, innerWidth / innerHeight, 0.3, 900); scene.background = new T.Color(now.back)
const sun = new T.DirectionalLight(0xffffff, 0), to = new T.Vector3(...SUN).normalize(); sun.position.copy(to).multiplyScalar(40).add(new T.Vector3(2.5, 1, 1.5)); sun.target.position.set(2.5, 1, 1.5); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 }); sun.shadow.bias = -0.0009; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3; scene.add(sun, sun.target); const shade = shadow(sun)
const out = c => { const e = c.mul(now.exposure).toVar(), top = max(e.r, max(e.g, e.b)).max(1e-4), shown = mix(e.div(top).mul(curve(top)), curve(e), 0.62).toVar(), g = pow(shown.clamp(), vec3(1 / 2.2)); return vec4(mix(g, g.mul(g).mul(vec3(3).sub(g.mul(2))), 0.22), 1) }
const sunC = info.parts[1].sun ?? [5.1, 4.2, 3.05]; let corners = 0
for (const s of info.sets) {
  if (s.name === 'air') continue; const S = made.sets[s.name], n = S.pos.length / 3; if (!n) continue; if (n !== s.count) throw Error(`${s.name}: the light belongs to an older shape`); corners += n; const l = new Uint8Array(raw, s.from, s.count * s.sides * 12), g = new T.BufferGeometry()
  const pick = (k, side) => { const a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) a[i * 4 + c] = l[((i * s.sides + side) * 3 + k) * 4 + c]; return new T.BufferAttribute(a, 4, true) }
  g.setAttribute('position', new T.BufferAttribute(Float32Array.from(S.pos), 3)); g.setAttribute('normal', new T.BufferAttribute(Float32Array.from(S.nrm), 3)); g.setAttribute('tint', new T.BufferAttribute(Float32Array.from(S.col), 4)); if (S.surf) g.setAttribute('surf', new T.BufferAttribute(Float32Array.from(S.surf), 4)); g.setIndex(new T.BufferAttribute(Uint32Array.from(S.idx), 1)); for (let k = 0; k < 3; k++) { g.setAttribute('l' + k, pick(k, 0)) }
  const m = new T.MeshBasicNodeMaterial({ side: s.sides > 1 ? T.DoubleSide : T.FrontSide }), tint = attribute('tint', 'vec4'), light = k => { const a = attribute('l' + k, 'vec4').rgb; return a.mul(a).mul(info.parts[k].top).mul(vec3(...(k === 1 && made.film ? [0.62, 0.72, 0.9] : now.w[k]))) }
  m.outputNode = Fn(() => {
    const N = normalize(normalWorld), V = normalize(cameraPosition.sub(positionWorld)), surf = S.surf ? attribute('surf', 'vec4') : vec4(0, 0, 0, 0), all = light(0).add(light(1)).add(light(2)).toVar(), kind = surf.x.mul(15), glow = smoothstep(14.5, 14.9, kind), metal = surf.y.mul(glow.oneMinus()), direct = shade.mul(max(N.dot(vec3(...to.toArray())), 0)).mul(now.sun * (made.film ? 0 : made.sun ?? 1)).mul(vec3(...sunC)); all.addAssign(direct)
    const R = reflect(V.negate(), N), env = mix(vec3(0.35, 0.28, 0.22), vec3(0.95, 0.95, 1), smoothstep(-0.3, 0.7, R.y)).mul(max(all.r, max(all.g, all.b)).mul(0.55).add(0.02)), F = pow(max(V.dot(N), 0).oneMinus(), 5), rough = tint.a, half_ = normalize(V.add(vec3(...to.toArray()))), spark = pow(max(N.dot(half_), 0), mix(float(400), float(12), rough)).mul(direct).mul(mix(float(2), float(0.15), rough))
    const c = tint.rgb.mul(all).mul(metal.mul(0.85).oneMinus()).add(env.mul(tint.rgb).mul(metal)).add(env.mul(mix(F, float(1), 0.04)).mul(surf.z.add(0.15)).mul(metal.oneMinus())).add(spark.mul(surf.z.add(0.2)))
    return out(mix(c, tint.rgb.mul(rough).mul(12 * now.glow), glow))
  })()
  const mesh = new T.Mesh(g, m); mesh.castShadow = s.name !== 'roof' || true; mesh.receiveShadow = false; mesh.name = s.name; if (s.name === 'roof') { m.colorWrite = false; m.depthWrite = false; mesh.renderOrder = -1 } scene.add(mesh)
}
// the shadow of the roof, but not the roof: the camera does not see it
{ const roof = scene.getObjectByName('roof'); if (roof) { roof.material.outputNode = null; roof.material.colorNode = vec4(0, 0, 0, 0); roof.material.transparent = true; roof.material.opacity = 0 } }
const VIEWS = { floor: { to: [3.387, 1.025, 1.126], a: 0.2685, b: 0.6725, r: 33.6, lens: 26.47 }, near: { to: [4, 1.8, 2], a: 0.36, b: 0.45, r: 7.6, lens: 34 }, house: { to: [2.2, 2.4, 1], a: 0.27, b: 0.24, r: 350, lens: 5 } }, view = ask.get('view') ?? 'floor'
export const look = v => { const q = typeof v === 'string' && VIEWS[v] ? VIEWS[v] : null; if (q) { const cb = Math.cos(q.b); camera.position.set(q.to[0] + Math.sin(q.a) * cb * q.r, q.to[1] + Math.sin(q.b) * q.r, q.to[2] + Math.cos(q.a) * cb * q.r); camera.fov = q.lens; camera.lookAt(...q.to) } else { const [, a, b, lens] = v.split(':'), A = a.split(',').map(Number), B = b.split(',').map(Number); camera.position.set(...A); camera.fov = +(lens ?? 40); camera.lookAt(...B) } camera.updateProjectionMatrix() }
globalThis.see = { scene, camera, renderer, look, T, made, info, now }; look(view); 
await renderer.compileAsync(scene, camera); const t0 = performance.now(); let frames = 0; renderer.setAnimationLoop(() => { globalThis.see.step?.((performance.now() - t0) / 1000); renderer.render(scene, camera); if (++frames === 4) { globalThis.done = true; document.body.className = 'open'; say(`${what} ${hour} ${corners} corners`) } })
