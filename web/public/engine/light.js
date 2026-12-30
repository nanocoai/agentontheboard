// Light. Everything that stands still carries traced light (tools/bake.js): soft, coloured, and the same in every frame,
// so it cannot flicker. Things that move take their light from a grid of points in the air, and throw live shadows.
import * as T from 'three/webgpu'
import { Fn, Loop, abs, attribute, cameraPosition, clamp, dFdx, dFdy, dot, exp, exp2, float, length, max, min, mix, normalLocal, normalize, pmremTexture, positionWorld, pow, reflect as bounce, select, shadow, smoothstep, sqrt, step, texture, texture3D, transformNormal, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uniform, uniformArray } from './uniform.js'
import { bytes, json, phone, picture } from './load.js'

const BULBS = 1.7 // the light before the mirror
export const STILL = 1, MOVES = 2 // layers: who is drawn into which shadow picture
export const top3 = c => max(c.r, max(c.g, c.b)), lum = c => dot(c, vec3(0.2126, 0.7152, 0.0722))
// Bright and dark meet softly at an edge only if they are squeezed before the edge is averaged. The last step stretches them again.
export const squash = c => c.div(top3(c).add(1)), unsquash = c => c.div(top3(c).min(0.985).oneMinus())
const vec = (x = 0, y = 0, z = 0) => uniform(new T.Vector3(x, y, z))
const WINDOWS = 5, BLOBS = phone ? 14 : 22

// how: { beams: light through windows, box: reflections know the walls of a room, spots: how many round things darken the ground,
//        reach: half the width of the shadow pictures in metres, deep: how far they look }
export class Light {
  constructor({ beams = false, box = false, blobs = false, reach = 8, deep = 44, bias = 1 } = {}) {
    Object.assign(this, { beams, boxed: box, blobbed: blobs, reach, deep, bias })
    // the open sky, for worlds that are not traced: light from above, from the side of the sun, from below
    this.above = vec(0.5, 0.6, 0.9); this.below = vec(0.2, 0.18, 0.15); this.side = vec(0, 0, 0)
    this.eye = cameraPosition
    this.to = vec(0, 1, 0)             // towards the sun
    this.sun = vec()                   // what a white wall in the full sun shows
    this.a = uniform(1); this.b = uniform(0) // how much of the two traced hours
    this.fill = vec(1, 1, 1)           // tints everything traced (a cloud, a dimmed room)
    this.lamps = uniform(1); this.front = vec(0, 0, 0); this.kind = uniform(0) // front: a soft light from the eye, for whatever moves; kind: how much more of it in the shade, like the white screens of film people
    this.exposure = uniform(1)
    this.level = uniform(0.2)          // the usual light in the room: reflections fade in places darker than this
    this.haze = uniform(0.0105); this.hazeTint = vec(1, 0.9, 0.7)
    this.far = vec(0.7, 0.8, 0.9); this.farAt = new T.Vector2(26, 90); this.farRange = uniform(this.farAt)
    this.windows = uniformArray(Array.from({ length: WINDOWS * 2 }, () => new T.Vector4()), 'vec4')
    this.blobs = uniformArray(Array.from({ length: BLOBS }, () => new T.Vector4(0, -99, 0, 0.001)), 'vec4'); this.blobCount = 0
    this.mirror = uniform(0); this.balls = []; this.ball = blank()
    this.box = [new T.Vector3(-6, 0, -4.5), new T.Vector3(6, 3, 4.5)]
    this.centre = new T.Vector3(0.4, 1.35, 0.6)
    this.still = this.lamp('still', phone ? 1536 : 2560, STILL, reach * 1.08); this.near = this.lamp('near', phone ? 1024 : 2048, MOVES, reach * 0.93)
    // drawn when told: `still` when the sun moves, `near` once in a frame (stage.js), not once for every mirror and window
    this.still.shadow.autoUpdate = this.near.shadow.autoUpdate = false; this.near.shadow.needsUpdate = true
    const [stillShade, nearShade] = [this.still, this.near].map(l => shadow(l))
    this.stillShade = stillShade; this.nearShade = nearShade; this.open = uniform(0)
  }
  lamp(name, size, layer, reach) {
    const l = new T.DirectionalLight(0xffffff, 0)
    // On every layer: a camera that does not see the lamps counts as another scene, and three.js then builds everything
    // anew each time that camera and another one take turns (9 ms of script in every frame).
    l.name = name; l.castShadow = true; l.layers.enableAll()
    l.shadow.mapSize.set(size, size); l.shadow.bias = (layer === STILL ? -0.0012 : -0.0008) * this.bias; l.shadow.normalBias = (layer === STILL ? 0.03 : 0.012) * this.bias
    Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: this.deep })
    l.shadow.camera.layers.set(layer)
    const wide = (layer === STILL ? 1.5 : 1.7) / size, spots = phone ? [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]] : [-1.5, -0.5, 0.5, 1.5].flatMap(y => [-1.5, -0.5, 0.5, 1.5].map(x => [x, y]))
    // An even pattern, not a random one: random soft shadows crawl.
    l.shadow.filterNode = Fn(({ depthTexture, shadowCoord }) => spots.map(([x, y]) => texture(depthTexture, shadowCoord.xy.add(vec2(x * wide, y * wide))).compare(shadowCoord.z)).reduce((a, b) => a.add(b)).div(spots.length))
    return l
  }
  // The programs that draw shadows, one for each kind of thing that can throw one, also for what nobody sees yet: else the picture
  // stops when the first of its kind comes along (0.4 s for a pet). three.js makes them only while it draws; here each thing gets for
  // a moment the material it has in a shadow picture. The same text of a program is made once, so the real one is there at once.
  async shades(renderer, scene, still = () => false, only = null) {
    const jobs = []; for (const l of [this.near, this.still]) {
      const until = performance.now() + 4000; while (!l.shadow.map) { if (still() || performance.now() > until) return; await new Promise(r => setTimeout(r, 4)) } const eye = l.shadow.camera, seen = new Set(), was = renderer.getRenderTarget()
      const all = []; (only ? { traverse: f => only.forEach(f) } : scene).traverse(o => { if (o.castShadow && o.geometry && o.material?.isNodeMaterial && o.layers.test(eye.layers)) all.push(o) })
      for (const o of all) {
        const { material: m, geometry: g } = o, { colorNode, depthNode, positionNode } = renderer._getShadowNodes(m), key = [o.isSkinnedMesh, o.isInstancedMesh, (positionNode ?? { id: 0 }).id, colorNode?.id, m.shadowSide, ...Object.entries(g.attributes).map(([k, a]) => k + a.itemSize + (a.isInterleavedBufferAttribute ? 'i' + a.offset + '/' + a.data.stride : '') + (a.array ?? a.data.array).constructor.name)].join(); if (seen.has(key)) continue; seen.add(key)
        const shade = Object.assign(new T.NodeMaterial(), { name: 'ShadowMaterial', colorNode: colorNode ?? vec4(0, 0, 0, 1), depthNode, positionNode, isShadowPassMaterial: true, blending: T.NoBlending, fog: false, side: m.shadowSide ?? { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide }[m.side], transparent: m.transparent }); (this.tried ??= []).push(shade)
        const { visible, frustumCulled } = o; Object.assign(o, { material: shade, visible: true, frustumCulled: false }); renderer.setRenderTarget(l.shadow.map); try { jobs.push(renderer.compileAsync(o, eye, scene)) } finally { renderer.setRenderTarget(was); Object.assign(o, { material: m, visible, frustumCulled }) }
      }
    }
    await Promise.all(jobs); if (this.over) this.free()
  }
  // For a light that was made for a while only (a room of one's own): its shadow pictures, its mirror picture and the programs of `shades` go back
  free() { this.over = true; for (const m of this.tried ?? []) m.dispose(); for (const n of [this.stillShade, this.nearShade, this.still, this.near]) n.dispose(); gone(this.ball) }
  // hours: one or two names of traced hours, such as ['morning', 'golden'].
  async load(room, hours) {
    const small = phone ? '-small' : '', at = `light/${room}-`
    this.hours = await Promise.all(hours.map(async h => { const [info, raw, map, seen] = await Promise.all([json(`${at}${h}.json`), bytes(`${at}${h}.bin`), picture(`${at}${h}${small}.webp`), picture(`${at}${h}-sun${small}.webp`)]); return { ...info, name: h, raw, map, seen } }))
    for (const h of this.hours) {
      const { n } = h.grid, from = new Uint8Array(h.raw, h.cornerBytes), out = new Uint8Array(n[0] * n[1] * 6 * n[2] * 4)
      for (let y = 0; y < n[1]; y++) for (let z = 0; z < n[2]; z++) for (let x = 0; x < n[0]; x++) for (let d = 0; d < 6; d++) { const a = (((y * n[2] + z) * n[0] + x) * 6 + d) * 4, b = ((z * n[1] * 6 + y + d * n[1]) * n[0] + x) * 4; for (let k = 0; k < 4; k++) out[b + k] = from[a + k] }
      const t = h.air = new T.Data3DTexture(out, n[0], n[1] * 6, n[2]); Object.assign(t, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true })
      h.gain = uniform(h.top)
    }
    this.weights = [this.a, this.b]
    this.shine(0)
  }
  // The sun of one traced hour: direction, colour, strength (0 to 1).
  shine(i, share = 1) {
    const h = this.hours[i], turned = this.now !== i
    this.now = i; this.sunFrom(h.to, h.sun, share); if (turned) this.still.shadow.needsUpdate = true
  }
  // Towards the sun, its colour, and the place in the middle of the shadow pictures.
  sunFrom(to, colour, share = 1, middle = this.middle ?? [0, 0.6, 0]) {
    this.to.value.set(...to).normalize(); this.sun.value.set(...colour).multiplyScalar(share)
    for (const l of [this.still, this.near]) this.centreOn(l, ...middle)
  }
  // Moves a shadow picture, only by whole points of it, so that no edge crawls.
  centreOn(l, x, y, z) {
    const L = this.to.value, side = new T.Vector3(0, 1, 0).cross(L).normalize(), up = L.clone().cross(side), step = l.shadow.camera.right * 2 / l.shadow.mapSize.x, c = new T.Vector3(x, y, z), a = Math.round(c.dot(side) / step) * step - c.dot(side), b = Math.round(c.dot(up) / step) * step - c.dot(up)
    c.addScaledVector(side, a).addScaledVector(up, b); l.target.position.copy(c); l.position.copy(L).multiplyScalar(this.deep * 0.46).add(c); l.updateMatrixWorld(); l.target.updateMatrixWorld()
  }
  // Windows the sun comes through (needs beams: true): [axis 'z' or 'x', where the wall is, middle along it, middle height, half width, half height, strength]
  windowsAt(list) { for (let i = 0; i < WINDOWS; i++) { const w = list[i]; this.windows.array[i * 2].set(...(w ? [w[2], w[3], w[4], w[5]] : [0, -50, 0.001, 0.001])); this.windows.array[i * 2 + 1].set(...(w ? [w[1], w[0] === 'x' ? 1 : 0, w[6] ?? 1, 0] : [0, 0, 0, 0])) } }
  // Round things that darken the ground near them. Called every frame: clear, then one call for each.
  clearBlobs() { for (let i = 0; i < this.blobCount; i++) this.blobs.array[i].set(0, -99, 0, 0.001); this.blobCount = 0 }
  blob(x, y, z, r) { if (this.blobCount < BLOBS) this.blobs.array[this.blobCount++].set(x, y, z, r) }

  // ---- parts of the shader
  // traced light for a surface with a place in the light picture
  map(at) { const all = this.hours.map((h, i) => { const c = texture(h.map, at).rgb; return c.mul(c).mul(h.gain).mul(this.weights[i]) }); return all.reduce((a, b) => a.add(b)).mul(this.fill) }
  mapSun(at) { return this.hours.map((h, i) => texture(h.seen, at).r.mul(step(0.5, this.is(i)))).reduce((a, b) => a.add(b)) }
  is(i) { this.isNow ??= this.hours.map((_, k) => uniform(0).onRenderUpdate(() => this.now === k ? 1 : 0)); return this.isNow[i] }
  // ... for corners with their own traced light (attributes bake0, bake1)
  corner() { const all = this.hours.map((h, i) => { const c = attribute('bake' + i, 'vec4').rgb; return c.mul(c).mul(h.gain).mul(this.weights[i]) }); return varying(all.reduce((a, b) => a.add(b)).mul(this.fill)) }
  cornerSun() { return varying(this.hours.map((h, i) => attribute('bake' + i, 'vec4').a.mul(this.is(i))).reduce((a, b) => a.add(b))) }
  // ... for things that move: six directions at the nearest points of the grid
  air(P, N) {
    if (!this.hours) return mix(mix(this.below, this.side, smoothstep(-1, 0.1, N.y)), this.above, smoothstep(-0.25, 1, N.y)).add(this.side.mul(dot(N, normalize(vec3(this.to.x, 0.15, this.to.z))).clamp())).mul(this.fill)
    const { grid: g } = this.hours[0], n = g.n, u = P.sub(vec3(...g.from)).div(vec3(...g.step)).add(0.5), y = clamp(u.y, 0.5, n[1] - 0.5), nn = N.mul(N)
    const pick = (t, d) => { const c = texture3D(t, vec3(u.x.div(n[0]), y.add(d.mul(n[1])).div(n[1] * 6), u.z.div(n[2]))).level(0).rgb; return c.mul(c) }
    return this.hours.map((h, i) => pick(h.air, step(0, N.x).oneMinus()).mul(nn.x).add(pick(h.air, step(0, N.y).oneMinus().add(2)).mul(nn.y)).add(pick(h.air, step(0, N.z).oneMinus().add(4)).mul(nn.z)).mul(h.gain).mul(this.weights[i])).reduce((a, b) => a.add(b)).mul(this.fill)
  }
  blobShade(P, N) { if (!this.blobbed) return float(1); return Fn(() => { const s = float(1).toVar(); Loop(BLOBS, ({ i }) => { const b = this.blobs.element(i), d = b.xyz.sub(P), l2 = dot(d, d).max(1e-5), c = dot(N, d).div(sqrt(l2)); s.mulAssign(smoothstep(-0.35, 1, c).mul(b.w.mul(b.w).div(l2.max(b.w.mul(b.w)))).mul(0.82).oneMinus()) }); return s })() }
  // What the room looks like from here in direction R.
  seen(P, R, rough) { if (!this.boxed) { const n = pmremTexture(this.ball, R, rough); this.balls.push(n); return unsquash(vec3(n)).mul(this.mirror) } const inv = vec3(1).div(select(abs(R).lessThan(1e-4), vec3(1e-4), R)), a = vec3(...this.box[1]).sub(P).mul(inv), b = vec3(...this.box[0]).sub(P).mul(inv), f = max(a, b), t = min(f.x, min(f.y, f.z)).max(0.2), inside = step(this.box[0].x - 0.05, P.x).mul(step(P.x, this.box[1].x + 0.05)).mul(step(this.box[0].z - 0.05, P.z)).mul(step(P.z, this.box[1].z + 0.05)), hit = mix(R, P.add(R.mul(t)).sub(vec3(...this.centre)), inside); const n = pmremTexture(this.ball, normalize(hit), rough); this.balls.push(n); return unsquash(vec3(n)).mul(this.mirror) }
  // Sunlight hanging in the air of the room, worked out exactly for the way from the eye to the point: no steps, no grain.
  inAir(P) {
    if (!this.beams) return vec3(0)
    return Fn(() => {
      const C = cameraPosition, way = P.sub(C), long = length(way), sum = float(0).toVar(), L = this.to
      Loop(WINDOWS, ({ i }) => {
        const w = this.windows.element(i.mul(2)), q = this.windows.element(i.mul(2).add(1)), side = q.y
        // seen along the sun: every point of the way slides onto the window's wall
        const on = p => { const d = mix(p.z, p.x, side).sub(q.x), l = mix(L.z, L.x, side), t = d.negate().div(l); return vec3(mix(p.x, p.z, side).add(mix(L.x, L.z, side).mul(t)), p.y.add(L.y.mul(t)), t) }
        const a = on(C), b = on(P), d = b.sub(a), safe = select(abs(d).lessThan(1e-4), vec3(1e-4), d), lo = vec3(w.x.sub(w.z), w.y.sub(w.w), 0), hi = vec3(w.x.add(w.z), w.y.add(w.w), 14), p = lo.sub(a).div(safe), r = hi.sub(a).div(safe), near = min(p, r), far = max(p, r)
        const s0 = max(max(near.x, near.y), max(near.z, 0)).min(1), s1 = min(min(far.x, far.y), min(far.z, 1)).max(0), run = max(s1.sub(s0), 0)
        // the bars of the window: one soft wave across the beam, added up exactly
        const k = float(6.2831853).div(w.z.mul(0.66)), u0 = a.x.add(d.x.mul(s0)), u1 = a.x.add(d.x.mul(s1)), du = u1.sub(u0), wave = select(abs(du).lessThan(1e-3), u0.sub(w.x).mul(k).cos(), u1.sub(w.x).mul(k).sin().sub(u0.sub(w.x).mul(k).sin()).div(k.mul(select(abs(du).lessThan(1e-3), float(1), du))))
        const deep = a.z.add(d.z.mul(s0.add(s1).mul(0.5))).clamp(0, 30)
        sum.addAssign(run.mul(long).mul(wave.mul(-0.28).add(1)).mul(exp(deep.mul(-0.13))).mul(q.z))
      })
      // brighter towards the sun
      const c = dot(way.div(long.max(1e-4)), L), g = 0.55, ph = float(1 - g * g).div(pow(float(1 + g * g).sub(c.mul(2 * g)), 1.5)).mul(0.42).add(0.35)
      return this.sun.mul(this.hazeTint).mul(sum.mul(ph).mul(this.haze))
    })()
  }
  // The whole surface. o: albedo, normal, light (traced), sun (0 to 1 seen); rough, metal, coat, sheen, wrap, back, glow.
  shade(o) {
    const P = o.at ?? positionWorld, N = o.normal, V = normalize(cameraPosition.sub(P)), L = this.to, nv = dot(N, V).clamp(1e-3, 1), nl = dot(N, L)
    const albedo = o.albedo, metal = o.metal ?? float(0), f0 = mix(vec3(o.f0 ?? 0.04), albedo, metal), body = albedo.mul(metal.oneMinus()), A = this.sun.mul(o.sun)
    // Fine bumps far away would sparkle: where the surface turns inside one pixel it counts as rougher.
    const dx = dFdx(N), dy = dFdy(N), turn = dot(dx, dx).add(dot(dy, dy)).mul(0.5).min(0.2), soft = r => sqrt(sqrt(clamp(r.mul(r).mul(r.mul(r)).add(turn), 0.0004, 1)))
    const rough = soft(o.rough ?? float(0.5))
    const spot = (r, f) => { const H = normalize(L.add(V)), a = r.mul(r), a2 = a.mul(a), nh = dot(N, H).clamp(), lh = dot(L, H).clamp(), d = nh.mul(nh).mul(a2.sub(1)).add(1), l = nl.clamp(), vis = float(0.5).div(mix(l.mul(nv).mul(2), l.add(nv), a).max(1e-3)); return f.add(vec3(1).sub(f).mul(pow(lh.oneMinus(), 5))).mul(a2.div(d.mul(d)).mul(vis).mul(l).min(14)) }
    const round = (r, f) => { const c = r.mul(vec4(-1, -0.0275, -0.572, 0.022)).add(vec4(1, 0.0425, 1.04, -0.04)), k = min(c.x.mul(c.x), exp2(nv.mul(-9.28))).mul(c.x).add(c.y); return f.mul(k.mul(-1.04).add(c.z)).add(k.mul(1.04).add(c.w)) }
    // skin, vinyl, wax: light goes round the edge a little, and red goes farthest
    const direct = o.wrap ? clamp(vec3(nl).add(o.wrap).div(vec3(1).add(o.wrap)), 0, 1).mul(clamp(vec3(nl).add(o.wrap).div(vec3(1).add(o.wrap)), 0, 1)).mul(0.6).add(clamp(nl, 0, 1).mul(0.4)) : vec3(clamp(nl, 0, 1))
    const amb = this.party /* light that wanders over everything (office/disco.js) */ ? o.light.add(this.party(P, N)) : o.light, held = smoothstep(0, 1.1, lum(amb).div(this.level)).mul(0.92).add(0.08), R = bounce(V.negate(), N)
    let c = body.mul(A.mul(direct).add(amb)).add(A.mul(spot(rough, f0)).mul(o.coatSun ?? 1))
    if (o.back) c = c.add(body.mul(vec3(1.25, 1.1, 0.55)).mul(A).mul(clamp(nl.negate(), 0, 1).mul(0.55).add(pow(clamp(dot(V, L).negate(), 0, 1), 4).mul(0.5))).mul(o.back))
    c = c.add(this.seen(P, R, rough).mul(round(rough, f0)).mul(held).mul(o.shine ?? 1))
    // (a room with many lamps: all places share one picture of it, and that is dark. So metal gives back a part of the light that falls on it: else gold is black in the evening)
    if (this.around && o.metal) c = c.add(albedo.mul(metal).mul(amb).mul(this.around))
    if (o.sheen) c = c.add(o.sheen.mul(pow(nv.oneMinus(), 3)).mul(amb.add(A.mul(clamp(nl.mul(0.5).add(0.5), 0, 1)).mul(0.35))))
    if (o.coat) { const r = soft(o.coatRough ?? float(0.12)), cn = o.coatNormal ?? N, cv = o.coatNormal ? dot(cn, V).clamp(1e-3, 1) : nv, f = pow(cv.oneMinus(), 5).mul(0.96).add(0.04).mul(o.coat); c = c.mul(f.oneMinus()).add((o.coatSeen ?? this.seen(P, o.coatNormal ? bounce(V.negate(), cn) : R, r)).mul(f).mul(o.coatSeen ? 1 : held)).add(A.mul(spot(o.coatSunRough ? soft(o.coatSunRough) : r, vec3(0.04))).mul(o.coat).mul(o.coatSun ?? 1)) }
    if (o.glow) c = c.add(o.glow)
    return c
  }
  // Air, exposure, and how far away it is (for the blur of the distance), all in one pixel. `cover`: for leaves, how much of the pixel is leaf.
  finish(c, { P = positionWorld, cover = null, clear = null } = {}) {
    const far = length(P.sub(cameraPosition)), f = smoothstep(this.farRange.x, this.farRange.y, far).mul(0.85), seen = this.veil ? this.veil(c, P, far) : mix(c, this.far, f).add(this.inAir(P)), out = squash(seen.mul(this.exposure).max(0))
    return vec4(out, clear ?? (cover ? select(cover.greaterThan(0.996), far.add(1), cover) : far.add(1)))
  }
  // (open, 0 to 1: before the mirror. The clothes on the rail throw no hard stripes on whoever stands there, and there is light from the front, so that a colour looks like itself)
  sunOnMover() { return max(float(this.stillShade), this.open).mul(float(this.nearShade)) }
  soft(sun, share = 1) { return this.front.mul(sun.oneMinus().mul(this.kind.mul(share)).add(1).add(this.open.mul(BULBS))) }
  // For everything that moves: smooth normal, traced light from the air, shadows of the room and of others.
  mover(material, make) {
    // both sides throw the shadow: with the back alone, light leaks in just where a thing touches the ground, and it seems to float
    material.shadowSide = T.DoubleSide
    const N0 = varying(normalize(transformNormal(normalLocal))), P = positionWorld, amb = varying(this.air(P, normalize(transformNormal(normalLocal))))
    material.fragmentNode = Fn(() => { const N = normalize(N0), o = make({ N, P }); const sun = this.sunOnMover().toVar(); o.light = amb.add(this.soft(sun, 0.38 /* the full of it is for faces: bodies would lose their round shape */).mul(dot(N, normalize(cameraPosition.sub(P))).mul(0.5).add(0.5).clamp())).mul(o.shade ?? 1); o.sun = sun.mul(o.sunShade ?? 1); return this.finish(this.shade(o), o) })()
    return material
  }
}
const blank = () => { const t = new T.CubeTexture(Array.from({ length: 6 }, () => { const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').fillRect(0, 0, 16, 16); return c })); t.needsUpdate = true; return t }
const makers = new WeakMap() // one for all of them: each has a picture of its own in the memory of the graphics card
// The room as a mirror ball in its middle would show it. Is it not needed any more: ball.userData.free(). Four samples like the main picture: with another number every
// shader would have to be made a second time, and a first visit would take nearly twice as long.
export function mirror(renderer, scene, light, size = phone ? 128 : 256) {
  const target = new T.CubeRenderTarget(size, { type: T.HalfFloatType, generateMipmaps: false, samples: renderer.backend.isWebGPUBackend ? 4 : 0 /* WebGL cannot read a cube that was drawn with samples */ }), eye = new T.CubeCamera(0.05, 200, target)
  eye.position.copy(light.centre); scene.add(eye); light.mirror.value = 0; eye.update(renderer, scene); scene.remove(eye)
  if (!makers.has(renderer)) makers.set(renderer, new T.PMREMGenerator(renderer)); const made = makers.get(renderer).fromCubemap(target.texture)
  light.mirror.value = 1; target.dispose(); made.texture.userData.free = () => made.dispose()
  return made.texture
}
export const reflect = (light, ball) => { light.ball = ball; for (const n of light.balls) n.value = ball }
// a mirror picture that nobody looks into any more, also the empty one that every light begins with (three.js makes 4 MB of that one, too)
export const gone = ball => { if (ball.userData.free) ball.userData.free(); else ball.dispose() }
