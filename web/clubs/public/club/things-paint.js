// SPDX-License-Identifier: Apache-2.0
// What the things are made of: one shader for all of them, on a body and by itself. Woven carbon, knitted wool, terry, velvet, gold;
// all of it is worked out where it is seen, nothing is a picture, and whatever is finer than a point of the screen fades away before it
// can flicker. The shirt is painted here too: its pattern, its colours, its number.
//   solid(light) → material          corners: position, normal, tint (colour, open air), surf (kind, rough, metal, coat; for cloth and satin: how much it flutters)
//   mesh.shirt = [Vector4 × 5]       the look of the shirt on that body (things-shirt.js: look)
import * as T from 'three/webgpu'
import { Fn, If, abs, atan, attribute, cameraPosition, clamp, cos, dot, float, floor, fract, fwidth, int, length, max, min, mix, normalGeometry, normalLocal, normalize, positionGeometry, positionLocal, pow, reflect, select, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { own, uniform } from '../engine/uniform.js'
export const KIND = { plain: 0, cloth: 1, knit: 2, terry: 3, felt: 4, satin: 5, leather: 6, carbon: 7, goldweave: 8, gem: 9, feather: 10, tape: 11, foam: 12, lens: 13, glow: 14, fuzz: 15, shirt: 16, trim: 17 }
const TAU = Math.PI * 2
const hash = p => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453))
const noise = Fn(([p]) => { const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(f.mul(-2).add(3)).toVar(), h = (x, y, z) => hash(i.add(vec3(x, y, z))); return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y), mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y), u.z) }).setLayout({ name: 'thingNoise', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] })
// ---- numbers as on a shirt: seven bars, a cell 5 wide and 9 tall, strokes 1.7 thick (the very digits of the shop's pictures)
const BARS = { a: [0, 7.3, 5, 1.7], b: [3.3, 3.65, 1.7, 5.35], c: [3.3, 0, 1.7, 5.35], d: [0, 0, 5, 1.7], e: [0, 0, 1.7, 5.35], f: [0, 3.65, 1.7, 5.35], g: [0, 3.65, 5, 1.7] }, ON = { 0: 'abcdef', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }
const digit = Fn(([p, n]) => { // how far p is from the digit n, in cells: below 0 inside
  const box = ([x, y, w, h]) => { const q = abs(p.sub(vec2(x + w / 2, y + h / 2))).sub(vec2(w / 2 - 0.35, h / 2 - 0.35)); return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(0.35) }, d = float(9).toVar(), k = int(n)
  for (const [bar, r] of Object.entries(BARS)) { let mask = 0; for (const [i, s] of Object.entries(ON)) if (s.includes(bar)) mask |= 1 << i; d.assign(min(d, select(int(mask).shiftRight(k).bitAnd(int(1)).equal(int(1)), box(r), float(9)))) }
  return select(k.equal(int(1)), min(box([1.9, 0, 1.7, 9]), box([0.5, 7.3, 1.9, 1.7])), d)
}).setLayout({ name: 'thingDigit', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'n', type: 'float' }] })
const number = (p, n) => { const two = step(9.5, n), tens = floor(n.div(10)), ones = n.sub(tens.mul(10)), x = p.x.add(two.mul(5.55).add(two.oneMinus().mul(2.5))), left = two.mul(step(x, 5.55)), q = vec2(select(left.greaterThan(0.5), x, x.sub(two.mul(6.1))), p.y.add(4.5)); return digit(q, select(left.greaterThan(0.5), tens, ones)) }
export const time = uniform(0)
const EMPTY = Array.from({ length: 5 }, () => new T.Vector4())
export function solid(light) {
  const m = new T.NodeMaterial(); m.name = 'things'
  const tint = varying(attribute('tint', 'vec4')), made = attribute('surf', 'vec4'), surf = varying(made), L = varying(positionGeometry), G = varying(normalGeometry), axisN = abs(normalGeometry), sort = floor(made.x.mul(31).add(0.5)), axis = varying(select(axisN.y.greaterThan(max(axisN.x, axisN.z)), float(1), select(axisN.x.greaterThan(axisN.z), float(0), float(2)))).setInterpolation('flat')
  const S = [0, 1, 2, 3, 4].map(i => own(new T.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy((object.shirt ?? EMPTY)[i]) }))
  // cloth that hangs free has waves that run down it. (It has no lacquer, so the place of that number says how much: 128 is none, the two
  // sides of a cloth have the same amount with another sign, so they stay together.)
  const wave = sin(positionGeometry.y.mul(15).add(positionGeometry.x.mul(9)).add(positionGeometry.z.mul(9)).add(time.mul(5.2))).mul(0.6).add(sin(positionGeometry.y.mul(7).sub(positionGeometry.x.mul(17)).add(time.mul(3.4))).mul(0.4)); m.positionNode = positionLocal.add(normalLocal.mul(wave.mul(select(sort.equal(KIND.cloth).or(sort.equal(KIND.satin)), made.w.mul(255).sub(128).div(127), float(0))).mul(0.05)))
  light.mover(m, ({ N, P }) => {
    const kind = floor(surf.x.mul(31).add(0.5)).toVar(), paint = tint.rgb.mul(tint.rgb).toVar(), rough = surf.y.toVar(), metal = surf.z.toVar(), coat = select(kind.equal(KIND.cloth).or(kind.equal(KIND.satin)), float(0), surf.w).toVar(), relief = vec3(0).toVar(), glow = vec3(0).toVar(), sheen = vec3(0).toVar(), ao = tint.a.mul(0.86).add(0.14).toVar(), V = normalize(cameraPosition.sub(P)), nv = dot(N, V).clamp()
    const at = select(axis.lessThan(0.5), L.zy, select(axis.lessThan(1.5), L.xz, L.xy)), fine = fwidth(at.x).add(fwidth(at.y)).toVar(), keep = size => smoothstep(size * 0.75, size * 0.22, fine), is = k => kind.equal(float(k))
    If(is(KIND.shirt).or(is(KIND.trim)), () => {
      const [c1, c2, c3, form, more] = S, a = atan(L.x, L.z).toVar(), v = L.y.sub(form.x).div(form.y).toVar(), pattern = c1.w, back = abs(a).greaterThan(Math.PI / 2), px = fwidth(L.x).add(fwidth(L.y)).add(fwidth(L.z)).mul(0.5).toVar(), one = c1.rgb, two = c2.rgb, edge = (d, w = px) => smoothstep(w, w.negate(), d)
      const round = a.div(TAU), stripes = edge(abs(fract(round.mul(8).add(0.25)).sub(0.5)).sub(0.25).mul(0.12), px), hoops = edge(abs(fract(v.mul(3)).sub(0.75)).sub(0.25).mul(form.y.div(3))), sash = edge(abs(v.mul(1.9).sub(0.95).sub(sin(a))).sub(0.24).mul(0.12)).mul(select(back, float(0), float(1))), halves = edge(L.x)
      const on = select(pattern.lessThan(0.5), float(0), select(pattern.lessThan(1.5), stripes, select(pattern.lessThan(2.5), hoops, select(pattern.lessThan(3.5), sash, halves)))), arm = step(0.5, tint.a.oneMinus().mul(0)), base = mix(one, two, on).toVar()
      // a small pattern of one's own, tone in tone: no two people of a side look the same
      const seed = c3.w, tiny = select(seed.lessThan(0.5), float(0), select(seed.lessThan(1.5), step(0.5, fract(L.y.mul(26))), select(seed.lessThan(2.5), step(0.5, fract(L.x.add(L.y).mul(20))), select(seed.lessThan(3.5), step(0.5, fract(L.x.mul(24))), step(abs(fract(L.x.mul(17)).sub(0.5)).add(abs(fract(L.y.mul(17)).sub(0.5))), 0.32))))); base.mulAssign(tiny.mul(keep(0.03)).mul(-0.13).add(1))
      // the number: big on the back, small on the chest
      const wide = form.z, bx = select(back, L.x.negate(), L.x.add(more.y)), by = L.y.sub(select(back, form.w, more.x)), tall = select(back, wide, more.z), d = number(vec2(bx, by).div(tall.div(9)), c2.w).mul(tall.div(9)), rim = select(back, float(0.007), float(0.003)), torso = step(kind, KIND.shirt + 0.5), facing = smoothstep(0.35, 0.55, abs(G.z)); void arm
      const outer = edge(d.sub(rim)).mul(facing).mul(torso), inner = edge(d).mul(facing).mul(torso); base.assign(mix(base, mix(one, two, 0.0), outer.mul(step(0.5, pattern)))); base.assign(mix(base, c3.rgb, inner)); paint.assign(select(is(KIND.trim), mix(two, one, tint.r), base)); rough.assign(mix(float(0.74), float(0.5), inner))
      // a bought shirt has a crest over the heart: a small shield of gold thread
      const cx = abs(L.x.sub(more.y)).div(more.z), cy = L.y.sub(more.x).div(more.z), shield = max(cx.sub(pow(cy.add(0.62).div(0.75).clamp(), 0.55).mul(0.44)), abs(cy).sub(0.62)).mul(more.z), gold = edge(shield).mul(facing).mul(torso).mul(select(back, float(0), more.w)), line = edge(abs(shield.add(more.z.mul(0.12))).sub(more.z.mul(0.035))).max(edge(abs(cx.sub(cy.mul(0.0))).sub(0.05).mul(more.z).max(shield.add(more.z.mul(0.16))))); paint.assign(mix(paint, mix(vec3(0.86, 0.53, 0.07), vec3(0.2, 0.09, 0.01), line.mul(0.75)), gold)); metal.assign(gold.mul(0.85)); rough.assign(mix(rough, 0.36, gold))
      const knit = sin(L.x.mul(1400)).mul(sin(L.y.mul(1400))).mul(0.5).add(0.5); paint.mulAssign(mix(float(1), knit.mul(0.16).add(0.88), keep(0.0045))); sheen.assign(paint.mul(0.5).add(0.06))
    }).ElseIf(is(KIND.carbon).or(is(KIND.goldweave)), () => {
      // two threads that go over each other, two by two: each of them shines in its own direction
      const q = at.div(0.0065), c = floor(q), way = step(1.5, fract(c.x.add(c.y).div(4)).mul(4)).toVar(), f = fract(q).sub(0.5), t = mix(f.x, f.y, way), round = float(0.25).sub(t.mul(t)).mul(4), dir = mix(vec3(1, 0, 0), vec3(0, 1, 0), way), lit = pow(abs(dot(normalize(V.add(light.to)), dir)).oneMinus(), 2), k = keep(0.013), pat = mix(float(0.66), round.mul(0.35).add(way.mul(is(KIND.goldweave).select(float(0.26), float(0.5)))).add(lit.mul(0.35)).add(is(KIND.goldweave).select(float(0.3), float(0.18))), k); paint.mulAssign(pat.mul(1.5)); If(is(KIND.goldweave), () => { rough.assign(mix(float(0.3), way.mul(0.2).add(0.2), k)) }).Else(() => { metal.assign(k.mul(way).mul(0.35).add(metal)) })
    }).ElseIf(is(KIND.knit), () => {
      // rows of small v's
      const far = length(L.xz), hat = step(far, 0.3), u = atan(L.x, L.z).mul(mix(float(0.37), float(0.26), hat)).div(0.0135), w = mix(L.y, atan(L.y.add(0.1), far.max(0.002)).mul(0.25), hat).div(0.0105), half = abs(fract(u).sub(0.5)), v = fract(w.add(half.mul(1.1))), k = keep(0.026), loop = smoothstep(0, 0.35, v).mul(smoothstep(1, 0.6, v)).mul(smoothstep(0.5, 0.36, half)).mul(smoothstep(-0.02, 0.1, half)); paint.mulAssign(mix(float(0.82), loop.mul(0.62).add(0.5), k)); ao.mulAssign(mix(float(1), loop.mul(0.4).add(0.7), k)); sheen.assign(paint.mul(0.8).add(0.05))
    }).ElseIf(is(KIND.terry).or(is(KIND.fuzz)), () => {
      const g = L.mul(1500), k = keep(0.0042), loops = sin(g.x).mul(sin(g.y)).mul(sin(g.z.add(g.x.mul(0.31)))), n = noise(L.mul(700)); relief.assign(vec3(cos(g.x).mul(sin(g.y)), cos(g.y).mul(sin(g.z)), cos(g.z).mul(sin(g.x))).mul(k.mul(0.42))); paint.mulAssign(mix(float(0.95), loops.mul(0.1).add(n.mul(0.2)).add(0.84), k)); sheen.assign(paint.mul(0.9).add(0.08))
    }).ElseIf(is(KIND.cloth), () => {
      const q = at.div(0.0032), k = keep(0.0075), w = sin(q.x.add(q.y).mul(Math.PI)).mul(0.5).add(0.5), big = noise(L.mul(34)); paint.mulAssign(mix(float(0.93), w.mul(0.2).add(0.83), k).mul(big.mul(0.1).add(0.95))); sheen.assign(paint.mul(0.5).add(0.04))
    }).ElseIf(is(KIND.felt), () => { const n = noise(L.mul(620)), b = noise(L.mul(26)); paint.mulAssign(mix(float(0.97), n.mul(0.16).add(0.9), keep(0.0035)).mul(b.mul(0.08).add(0.96))); sheen.assign(paint.mul(1.3).add(0.05))
    }).ElseIf(is(KIND.satin), () => { const k = keep(0.004), w = sin(at.x.add(at.y).mul(1500)).mul(0.5).add(0.5); paint.mulAssign(mix(float(1), w.mul(0.12).add(0.94), k)); rough.assign(0.34); sheen.assign(paint.mul(0.9).add(0.1))
    }).ElseIf(is(KIND.leather), () => { const g = L.add(sin(L.yzx.mul(230)).mul(0.0011)).mul(1050), k = keep(0.0055); relief.assign(vec3(cos(g.x).mul(sin(g.y)), cos(g.y).mul(sin(g.z)), cos(g.z).mul(sin(g.x))).mul(k.mul(0.13))); paint.mulAssign(mix(float(1), sin(g.x).mul(sin(g.y)).mul(sin(g.z)).mul(0.05).add(0.98), k))
    }).ElseIf(is(KIND.tape), () => { // a band wound around: each turn lies a little over the last
      const t = fract(L.y.div(0.021).add(atan(L.x, L.z).div(TAU))), k = keep(0.02), e = smoothstep(0, 0.12, t).mul(smoothstep(1, 0.94, t)); paint.mulAssign(mix(float(0.92), e.mul(0.42).add(0.6), k)); ao.mulAssign(mix(float(1), e.mul(0.3).add(0.7), k)); const holes = smoothstep(0.18, 0.26, length(fract(vec2(atan(L.x, L.z).mul(3.2), L.y.div(0.007))).sub(0.5))); paint.mulAssign(mix(float(1), holes.mul(0.25).add(0.75), keep(0.007)))
    }).ElseIf(is(KIND.foam), () => { const n = noise(L.mul(520)); paint.mulAssign(mix(float(0.9), n.mul(0.5).add(0.62), keep(0.006)))
    }).ElseIf(is(KIND.feather), () => { // a shaft, and fine barbs that leave it to both sides
      const w = sin(L.x.mul(520).add(L.y.mul(300))).mul(0.5).add(0.5), k = keep(0.012); paint.mulAssign(mix(float(0.96), w.mul(0.14).add(0.87), k)); sheen.assign(vec3(0.5, 0.46, 0.4)); glow.assign(paint.mul(0.05))
    }).ElseIf(is(KIND.lens), () => { // a mirrored visor: another colour from every side
      const f = nv.oneMinus(), hue = vec3(cos(f.mul(5).add(0.2)), cos(f.mul(5).sub(1.7)), cos(f.mul(5).sub(3.6))).mul(0.5).add(0.5); const own = dot(paint, vec3(0.3, 0.6, 0.1)); paint.assign(mix(paint, hue.mul(own.mul(1.9).add(0.12).min(0.8)), smoothstep(0.05, 0.75, f).mul(0.55))); metal.assign(0.85); rough.assign(0.05); coat.assign(1)
    }).ElseIf(is(KIND.gem), () => { const c = pow(nv, 3); glow.assign(paint.mul(c.mul(0.9).add(0.25)))
    }).ElseIf(is(KIND.glow), () => { glow.assign(paint.mul(surf.w).mul(6)); paint.mulAssign(0.3); metal.assign(0); coat.assign(0) })
    // what is gold is alive: now and then a light runs over it, through the whole room from one side to the other
    const golden = step(0.9, metal).mul(smoothstep(0.35, 0.6, paint.r)).mul(smoothstep(1.7, 2.6, paint.r.div(paint.b.add(0.02)))), run = fract(dot(P, vec3(0.3, 0.42, 0.24)).sub(time.mul(0.21)).add(0.5)); glow.addAssign(paint.add(0.16).mul(golden).mul(smoothstep(0, 0.015, run)).mul(smoothstep(0.03, 0.015, run)).mul(nv.mul(1.1).add(0.6)))
    // gold in a dark hall mirrors the dark: a quarter of it is paint, and a long warm lamp of its own is always in its mirror, so that it stays gold
    const M = reflect(V.negate(), N), lamp = smoothstep(0.16, 0.02, abs(M.y.sub(0.42).add(M.x.mul(0.22)))).mul(0.34).add(smoothstep(-0.8, 1, M.y).mul(0.13)).add(0.05); metal.mulAssign(golden.mul(-0.27).add(1)); glow.addAssign(paint.mul(vec3(1.08, 0.88, 0.6)).mul(golden).mul(lamp))
    return { albedo: paint.min(0.96), normal: normalize(N.add(relief)), rough, metal, coat, coatRough: float(0.1), sheen, glow, shade: ao, sunShade: smoothstep(0.06, 0.45, tint.a) }
  })
  return m
}
