// SPDX-License-Identifier: Apache-2.0
// A room to look at outfits in: every body in everything, in every pose, as a grid. For the builder, never for an office. wardrobe.mjs
// opens it and takes the pictures. It sews with the files as they are now, so a change is seen without opening the page again.
//   look({ wear: 'dino,king', from: 'bot-mint,bot-gold', pose: 'idle,sit,walk:0.2', views: '0,0.8,3.6' })    columns: bodies x outfits, rows: poses x sides (radians)
//   look({ pic: 'dino', from: 'bot-mint' }), then ground('white')                                          one, as the shop's small picture shows it
import * as T from 'three/webgpu'
import { Fn, float, mix, normalWorld, positionWorld, smoothstep, vec3, vec4 } from 'three/tsl'
import { STILL, mirror, reflect, squash } from './engine/light.js'
import { geometry } from './engine/load.js'
import { Robots } from './engine/robots.js'
import { open } from './engine/stage.js'
import { clothing } from './office/cloth.js'
export const BODIES = ['bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky']
const ask = Object.fromEntries(new URLSearchParams(location.search)), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), few = (v, or) => (v ?? or).split(',').filter(Boolean)
const base = m => { const a = m.g.attributes; return { pos: a.position.array, nrm: a.normal.array, jnt: a.skinIndex.array, wgt: a.skinWeight.array, tint: a.tint.array, surf: a.surf.array, idx: m.g.index.array, names: [...m.bones.map(b => b.name), 'feeler'] } }
const demo = {
  light: { reach: 9, deep: 40, blobs: true }, hands: { stick: false, drag: false }, picture: { far: false }, stays: true,
  async load(s) { s.kit = new Robots(s.light); await s.kit.load(...BODIES) },
  async build(s) {
    const { light, scene, picture } = s; globalThis.T = T; globalThis.room = s
    // a studio by day: a high soft window on one side, a bright room around
    light.exposure.value = 1; light.level.value = 0.3; light.above.value.set(0.62, 0.66, 0.74); light.side.value.set(0.2, 0.17, 0.13); light.below.value.set(0.34, 0.29, 0.24); light.far.value.set(0.5, 0.55, 0.6); light.farRange.value.set(60, 400)
    const room = new T.NodeMaterial(); room.side = T.BackSide; room.fragmentNode = Fn(() => { const d = positionWorld.normalize(), sky = mix(vec3(0.3, 0.26, 0.22), vec3(0.5, 0.55, 0.62), smoothstep(-0.3, 0.6, d.y)), lamp = (x, y, z, w, h) => smoothstep(w, w * 0.8, d.dot(vec3(x, y, z).normalize()).acos()).mul(h); return vec4(squash(sky.add(vec3(1, 0.9, 0.75).mul(lamp(0.8, 1.1, 0.6, 0.34, 4))).add(vec3(0.8, 0.9, 1).mul(lamp(-1, 0.7, 0.5, 0.3, 2.2))).add(vec3(1, 0.95, 0.88).mul(lamp(0.1, 0.5, -1, 0.24, 2)))), 1e3) })()
    const dome = this.dome = new T.Mesh(new T.SphereGeometry(80, 48, 24), room); dome.layers.enable(STILL); scene.add(dome)
    const ground = new T.NodeMaterial(); ground.fragmentNode = Fn(() => { const N = normalWorld; return light.finish(light.shade({ albedo: vec3(0.5, 0.46, 0.41), normal: N, light: light.air(positionWorld, N).mul(light.blobShade(positionWorld, N)), sun: light.sunOnMover(), rough: float(0.6) })) })(); const floor = this.floor = new T.Mesh(new T.CircleGeometry(60, 64).rotateX(-Math.PI / 2), ground); floor.layers.enable(STILL); scene.add(floor)
    light.sunFrom([0.55, 0.8, 0.5], [1.7, 1.45, 1.15], 1, [0, 1, 0]); light.still.shadow.needsUpdate = true; s.kit.screen.value = 0.12; picture.blur.value = 0
    await picture.renderer.compileAsync(scene, s.camera); reflect(light, mirror(picture.renderer, scene, Object.assign(light, { centre: V(0, 1.2, 0) }))); s.clothes = s.kit.skin(clothing())
    globalThis.look = async o => { for (const k of Object.keys(ask)) delete ask[k]; Object.assign(ask, o); return show(s) }; globalThis.ground = c => picture.renderer.setClearColor(c, 1); if (ask.wear || ask.pic) await show(s)
  },
  pass(dt, input, s) { s.each?.(dt); s.light.clearBlobs(); for (const r of s.crew ?? []) if (r.group.visible) s.light.blob(r.at.x, 0.12, r.at.z, 0.3) }
}
// the tailor and the costumes as they are on the disk now
let turn = 0
async function tailor() {
  const at = { 'tailor.js': `${location.origin}/office/tailor.js?${turn++}` }; for (const f of ['cuts.js', 'costumes-more.js', 'costumes.js']) { let src = await (await fetch(`./office/${f}`)).text(); for (const [k, url] of Object.entries(at)) src = src.replaceAll(`'./${k}'`, `'${url}'`); at[f] = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })) }
  return { ...await import(at['tailor.js']), ...await import(at['costumes.js']) }
}
async function show(s) {
  const { Suit, COSTUMES } = await tailor(), made = new Map(), notes = []; for (const r of s.crew ?? []) r.group.removeFromParent(); s.crew = []
  const sewn = (id, w) => { const key = id + w; if (made.has(key) || w === 'nothing') return made.get(key); const m = s.kit.models[id], t = performance.now(), suit = new Suit(id, { fine: +(ask.fine ?? 1) }); suit.bare = !!ask.bare; COSTUMES[w].make(suit); const o = suit.finish(base(m)), g = geometry({ position: [o.pos, 3], normal: [o.nrm, 4, true], skinIndex: [o.jnt, 4], skinWeight: [o.wgt, 4, true], tint: [o.tint, 4, true], surf: [o.surf, 4, true], uv: [o.uv, 2, true], pat: [o.pat, 4, true] }, o.idx); g.boundingSphere = m.g.boundingSphere; made.set(key, g); notes.push(`${id} ${w} ${(o.idx.length / 3000).toFixed(1)}k ${Math.round(performance.now() - t)}ms`); return g }
  const robot = (id, w, x, y, view, pose, at = 0) => { const r = s.kit.make(id), g = sewn(id, w); if (g) { r.mesh.geometry = g; r.mesh.material = s.clothes } s.scene.add(r.group); r.place(x, 0, view, y); if (pose === 'bind') r.update = () => {}; else r.play(pose, { fade: 0, from: +at }); r.lookAt(null); r.lookable = 0; r.feel(ask.face ?? 'happy'); s.crew.push(r); return r }
  const pic = !!ask.pic; demo.dome.visible = !pic; s.picture.glow.value = pic ? 0 : 0.2; s.picture.edge.value = pic ? 0 : 0.1
  if (pic) {
    // one robot, a little from the side and from above, as large as the picture
    const [pose, at] = (ask.pose ?? 'idle').split(':'), r = robot(ask.from ?? 'bot-mint', ask.pic, 0, 0, +(ask.view ?? 0.42), pose, at), P = [], n = r.mesh.geometry.attributes.position.count; for (let k = 0; k < 60; k++) { r.blink = 9; r.update(1e-4) } r.group.updateMatrixWorld(true); r.mesh.skeleton.update(); for (let i = 0; i < n; i += 3) P.push(r.mesh.localToWorld(r.mesh.getVertexPosition(i, V())))
    const box = new T.Box3().setFromPoints(P), size = box.getSize(V()), mid = box.getCenter(V()), fov = 12, far = Math.max(size.x, size.y) * 0.53 / Math.tan(fov * Math.PI / 360) + size.z / 2, up = +(ask.high ?? 0.16); s.view.own = c => { c.position.set(mid.x, mid.y + Math.sin(up) * far, mid.z + Math.cos(up) * far); c.up.set(0, 1, 0); c.lookAt(mid); c.fov = fov; c.far = 1000; c.updateProjectionMatrix() }; demo.floor.visible = false; s.each = () => { r.blink = 9; r.update(0) }; return notes
  }
  const ids = few(ask.from, BODIES.join()), wears = few(ask.wear, Object.keys(COSTUMES).join()), poses = few(ask.pose, 'idle').map(p => p.split(':')), views = few(ask.views, '0').map(Number), wide = +(ask.wide ?? 1.62), tall = +(ask.tall ?? 2.0), cols = ask.one ? wears.map((w, i) => [ids[i % ids.length], w]) : ids.flatMap(id => wears.map(w => [id, w])), rows = poses.flatMap(p => views.map(v => [p, v])), per = +(ask.cols ?? cols.length), R = Math.ceil(cols.length / per), W = Math.min(per, cols.length) * wide, H = rows.length * R * tall
  cols.forEach(([id, w], c) => rows.forEach(([[pose, at], view], q) => robot(id, w, (c % per + 0.5) * wide - W / 2, (R * rows.length - 1 - Math.floor(c / per) * rows.length - q) * tall, view, pose, at ?? ask.at)))
  const fov = 14, zoom = +(ask.zoom ?? 1), [mx, my] = few(ask.mid, '0,0').map(Number), far = Math.max(H, W / (innerWidth / innerHeight)) * 0.52 / Math.tan(fov * Math.PI / 360) / zoom, up = +(ask.high ?? 0.03); s.view.own = c => { const y = H / 2 + my; c.position.set(mx, y + far * up, far * Math.sqrt(Math.max(0.05, 1 - up * up))); c.up.set(0, 1, 0); c.lookAt(mx, y - 0.1 / zoom, 0); c.fov = fov; c.far = 1000; c.updateProjectionMatrix() }; demo.floor.visible = rows.length * R === 1
  s.each = dt => { for (const r of s.crew) { r.blink = 9; r.update(ask.still ? 0 : dt) } }; for (const r of s.crew) for (let k = 0; k < 40; k++) r.update(ask.still ? 1e-4 : 1 / 60); return notes
}
open(demo)
