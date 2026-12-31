// The robots: one mesh each, all moves shared, and a face drawn by formulas, so it is sharp at any size and every part
// of it moves by itself: lids, brows, eyes that look at things, a mouth that sings.
import * as T from 'three/webgpu'
import { Fn, If, abs, atan, attribute, clamp, cos, dot, float, floor, fract, fwidth, length, max, min, mix, normalLocal, normalize, positionWorld, sin, smoothstep, sqrt, step, texture, transformNormal, uv, varying, vec2, vec3, vec4, cameraPosition, select, sign, pow } from 'three/tsl'
import { four, own, uniform } from './uniform.js'
import { geometry, json, pack, phone, picture } from './load.js'
import { MOVES, lum, squash } from './light.js'
import { HELD, PAINTS, PART, code, linear } from '../looks/parts.js'

//            open L, R   lids  arc    brow up, tilt   mouth open wide curve round   blush star heart
const looks = {
  neutral:   [1, 1,       0, 0.6,      0, 0,           0.34, 0.42, 0.75, 0,          0.5, 0, 0],
  happy:     [1.04, 1.04, 0.1, -1,     0.35, 0,        0.72, 0.68, 0.95, 0,          0.8, 0, 0],
  joy:       [0, 0,       0.4, -1,     0.6, 0,         1.0, 0.8, 1, 0,               1, 0, 0],
  excited:   [1.16, 1.16, 0, -1,       0.8, 0,         0.95, 0.74, 1, 0,             0.95, 0, 0],
  wink:      [1, 0,       0.1, -1,     0.5, 0,         0.6, 0.66, 1, 0,              0.85, 0, 0],
  surprised: [1.22, 1.22, 0, 0,        1, -0.1,        0.6, 0.2, 0, 1,               0.6, 0, 0],
  wonder:    [1.18, 1.18, 0, 0,        0.85, -0.15,    0.4, 0.3, 0.3, 0.75,          0.75, 0, 0],
  content:   [0, 0,       0, 1,        0.15, 0,        0.05, 0.4, 0.9, 0,            0.8, 0, 0],
  asleep:    [0, 0,       0, 1,        -0.1, -0.1,     0.16, 0.12, 0, 0.9,           0.6, 0, 0],
  focus:     [0.82, 0.82, 0.12, 0.6,   -0.15, 0.25,    0.02, 0.24, 0.5, 0,           0.5, 0, 0],
  thinking:  [0.92, 0.8,  0, 0.6,      0.35, 0.1,      0.02, 0.2, -0.1, 0,           0.45, 0, 0],
  shy:       [0.7, 0.7,   0.2, 1,      0.2, -0.45,     0.03, 0.25, 0.7, 0,           1.2, 0, 0],
  oops:      [0.9, 0.9,   0, 0.6,      0.4, -0.7,      0.05, 0.36, -0.6, 0,          0.7, 0, 0],
  proud:     [1, 1,       0, 0,        0.6, 0,         0.8, 0.74, 1, 0,              0.9, 1, 0],
  love:      [1, 1,       0, 0,        0.6, 0,         0.7, 0.66, 1, 0,              1.1, 0, 1],
  sing:      [1, 1,       0.1, -1,     0.6, 0,         0.8, 0.3, 0.2, 0.85,          0.9, 0, 0]
}
export const faces = Object.keys(looks)
// How a face is built: [eye from the middle, height of the eyes, half its width, half its height], [corner of the eye: 2 round, 6 a pill,
// lashes, mouth below the eyes, size of the mouth], [brow above, its size, there or not, dark eyes], [white of the eye, -, -, -]
const plates = {
  child: [[0.234, 0.458, 0.126, 0.147], [2, 1, 0.272, 1], [-0.215, 1, 1, 0], [0, 0, 0, 0]],
  oval: [[0.25, 0.36, 0.088, 0.142], [2, 0, 0.318, 1.75], [-0.195, 1.9, 1, 1], [0, 0, 0, 0]],
  pill: [[0.234, 0.345, 0.078, 0.15], [5, 0, 0.33, 1.75], [-0.2, 1.9, 1, 1], [0, 0, 0, 0]],
  round: [[0.27, 0.36, 0.112, 0.132], [2, 0, 0.31, 1.75], [-0.195, 1.9, 1, 1], [1, 0, 0, 0]]
}
// The eyes one can choose (looks/looks.js), on every body. The last four numbers: white of the eye, kind (3 made of blocks, 4 a cat's, 5 a visor
// with a running light, 6 signs of code), how plain (1: nothing but ink, no gem and no tongue), -
export const EYES = {
  oval: plates.oval, pill: plates.pill, round: plates.round,
  dots: [[0.2, 0.4, 0.046, 0.066], [2, 0, 0.245, 1.5], [-0.15, 1.7, 0, 1], [0, 2, 1, 0]],
  pixel: [[0.21, 0.4, 0.062, 0.1], [9, 0, 0.27, 1.9], [-0.2, 1.9, 0, 1], [0, 3, 1, 0]],
  cat: [[0.245, 0.38, 0.118, 0.112], [2.1, 0, 0.27, 1.25], [-0.195, 1.9, 0, 1], [0, 4, 0, 0]],
  visor: [[0.22, 0.4, 0.07, 0.07], [3, 0, 0.27, 1.5], [-0.195, 1.9, 0, 1], [0, 5, 1, 0]],
  code: [[0.228, 0.4, 0.118, 0.142], [3, 0, 0.285, 1.3], [-0.195, 1.9, 0, 1], [0, 6, 1, 0]]
}
// ---- the face. q: place on the plate, right and down. e: what this robot feels, four times four numbers.
const feel = i => own(new T.Vector4()).onObjectUpdate(({ object }, self) => { if (object.feel) self.value.copy(object.feel[i]) }), dye = k => own(new T.Vector3()).onObjectUpdate(({ object }, self) => { if (object.dye) self.value.copy(object.dye[k]) }), built = k => own(new T.Vector4()).onObjectUpdate(({ object }, self) => { if (object.plate) self.value.set(...object.plate[k]) })
const BLOCKS = 25 // how many blocks a face made of blocks has from side to side
const inkOver = (under, colour, cover) => vec4(mix(under.rgb, colour, cover), cover.add(under.a.mul(cover.oneMinus())))
const stroke = (p, a, b, r0, r1) => { const d = b.sub(a), h = clamp(dot(p.sub(a), d).div(dot(d, d)), 0, 1); return length(p.sub(a).sub(d.mul(h))).sub(mix(float(r0), float(r1), h)) }
// Two kinds that are no eyes at all. A visor: a band of dark glass with a light that runs from side to side; it bends when somebody is happy and
// is a thin line in their sleep. And signs of code: { } as a rule, > < when they laugh, x x for a mistake, 0 0 of surprise, * * and <3
function odd({ q, px, eye, visor, look, lids, mouth, more, ink, clock }) {
  const x = q.x, a = abs(x), s = sign(x), cover = (d, unit = 1) => smoothstep(px.mul(unit), px.mul(unit).negate(), d), gone = step(more.y.add(more.z), 0.03)
  const open = mix(look.z, look.w, smoothstep(-0.035, 0.035, x)), glad = lids.y.negate().clamp()
  // the band
  const mid = lids.y.mul(x.mul(x)).mul(-0.5).add(lids.y.mul(0.018)).sub(a.sub(0.17).mul(lids.w).mul(0.2)), high = max(open.min(1.25), glad.mul(0.55)).max(0).mul(0.074).add(0.011), y = q.y.sub(mid).add(look.y.mul(0.012)), band = length(vec2(max(a.sub(0.345).add(high), 0), y)).sub(high).toVar(), glass = cover(band).mul(gone), inner = cover(band.add(0.014))
  const at = sin(clock.mul(1.3)).mul(0.17).add(look.x.mul(0.1)), far = abs(x.sub(at)), run = far.mul(far).mul(-420).exp().add(far.mul(-13).exp().mul(0.34)), whole = glad.mul(smoothstep(0.05, 0.5, open).oneMinus()).add(smoothstep(1.08, 1.2, open)).clamp(), sleep = smoothstep(0.05, 0.35, open).oneMinus().mul(glad.oneMinus()), parts = smoothstep(0.38, 0.5, abs(fract(x.div(0.0345).add(0.5)).sub(0.5))).oneMinus(), light = max(run.mul(sleep.mul(0.7).oneMinus()), whole).mul(parts).mul(inner).clamp()
  // (with dark ink the glass is dark anyway: then the light has a colour of its own)
  const ray = mix(vec3(0.16, 0.85, 1), ink, smoothstep(0.06, 0.2, lum(ink))), bandInk = mix(ink.mul(0.07).add(0.004), ray, light)
  // the signs. All are the same left and right, so one half is worked out; two of them point to the middle of the face or away from it
  const size = eye.zw, p = q.sub(vec2(s.mul(eye.x).add(look.x.mul(0.02)), look.y.mul(-0.016))).div(size), wink = select(x.lessThan(0), look.z, look.w), tall = wink.min(1.15).max(0.35), u = float(1).div(size.x), b = vec2(abs(p.x), abs(p.y).div(tall)), out = p.x.mul(s), R = 0.215
  const laugh = step(0.5, glad), oops = step(lids.w, -0.35).mul(step(mouth.z, 0)), round = step(0.7, lids.z).mul(step(0.5, mouth.w)), tip = vec2(select(laugh.greaterThan(0.5), out.negate(), out), b.y), curl = laugh.oneMinus()
  const P = [vec2(-0.5, 0.92), mix(vec2(-0.13, 0.61), vec2(-0.03, 0.8), curl), mix(vec2(0.24, 0.31), vec2(0.0, 0.26), curl), vec2(0.58, 0)], brace = min(stroke(tip, P[0], P[1], R, R), min(stroke(tip, P[1], P[2], R, R), stroke(tip, P[2], P[3], R, R)))
  const rise = max(glad, lids.y.max(0).mul(-0.3)), line = stroke(vec2(b.x, p.y), vec2(0, rise.mul(-0.34)), vec2(0.78, rise.mul(0.36)), R, R), ring = min(abs(length(b.div(vec2(0.62, 0.86))).sub(1)).mul(0.66).sub(R), length(b).sub(0.2)), cross = stroke(b, vec2(0, 0), vec2(0.6, 0.68), R, R), star = min(stroke(b, vec2(0, 0), vec2(0, 0.8), R, R), stroke(b, vec2(0, 0), vec2(0.7, 0.42), R, R))
  // <3: the left one is the sign, the right one the number
  const v = vec2(p.x.add(0.08), b.y.sub(0.43)), three = min(select(v.x.greaterThan(0), abs(length(v).sub(0.43)), min(length(v.sub(vec2(0, 0.43))), length(v.add(vec2(0, 0.43))))).sub(R), stroke(vec2(p.x, b.y), vec2(-0.5, 0.86), vec2(-0.08, 0.86), R, R)), less = stroke(vec2(p.x, b.y), vec2(0.5, 0.75), vec2(-0.5, 0), R, R)
  const awake = select(more.z.greaterThan(0.4), select(x.lessThan(0), less, three), select(more.y.greaterThan(0.4), star, select(round.greaterThan(0.5), ring, select(oops.greaterThan(0.5), cross, brace)))), sign_ = cover(select(wink.lessThan(0.3), line, awake), u)
  return { cover: mix(sign_, glass, visor), colour: mix(ink, bandInk, visor), light: mix(ink.mul(sign_).mul(1.2), ray.mul(light).mul(glass).mul(1.8), visor), glass: glass.mul(visor).mul(0.5) }
}
function drawFace() {
  const E = [0, 1, 2, 3].map(feel), ink = dye('ink'), lip = dye('lip'), tongue = dye('tongue'), brow = dye('brow'), [eye, eyeKind, browKind, ball] = [0, 1, 2, 3].map(built)
  const clock = own(0).onObjectUpdate(({ object }, self) => { self.value = object.clock ?? 0 }), [look, lids, mouth, more] = E // look: gaze x y, open L R | lids: raised, arc, brow up, tilt | mouth: open wide curve round | more: blush star heart twinkle
  {
    // (made of blocks: the whole face is looked up in the middle of its block, so eyes, mouth and cheeks are blocks by themselves)
    const at = uv(), blocks = step(abs(ball.y.sub(3)), 0.5), fine = at.sub(vec2(0.5, eye.y)), cell = fine.mul(BLOCKS).sub(vec2(0, 0.5)), q = mix(fine, floor(cell).add(vec2(0.5, 1)).div(BLOCKS), blocks).toVar(), plain = ball.z, px = mix(fwidth(at.x).add(fwidth(at.y)).mul(0.62), 0.002, blocks).toVar(), paint = vec4(0, 0, 0, 0).toVar(), wet = float(0).toVar(), lit = vec3(0).toVar(), bulge = vec2(0).toVar()
    const cover = (d, unit = 1) => smoothstep(px.mul(unit), px.mul(unit).negate(), d)
    const s = sign(q.x), m = vec2(abs(q.x), q.y)
    // cheeks
    const c = m.sub(vec2(eye.x.add(0.118), 0.186)).div(vec2(0.082, 0.05)), cheek = dot(c, c).mul(-1.15).exp().mul(more.x).mul(0.78).clamp()
    paint.assign(vec4(vec3(1, 0.2, 0.26), cheek))
    // brows
    { const x = m.x.sub(eye.x.add(0.011)), y = q.y.sub(browKind.x).add(lids.z.mul(0.036)).add(x.mul(lids.w).mul(-0.5)).sub(x.mul(x).mul(3.4)), end = smoothstep(0.03, 0.098, abs(x)).oneMinus(), d = max(abs(y).sub(end.mul(0.0075).add(0.0025).mul(browKind.y)), abs(x).sub(0.092)); paint.assign(inkOver(paint, brow, cover(d).mul(0.92).mul(browKind.z))) }
    // eyes: both are worked out as the right one; light falls on both from the same side
    // (a cat's are slanted: the outer corner stands higher)
    If(ball.y.lessThan(4.5), () => { const open = select(q.x.lessThan(0), look.z, look.w).toVar(), wide = max(open.sub(1), 0).mul(0.55).add(1), big = more.y.add(more.z).clamp()
      const mid = vec2(s.mul(eye.x).add(look.x.mul(0.023)), look.y.mul(-0.018)), size = eye.zw.mul(wide).mul(vec2(s.mul(look.x).mul(-0.07).add(1), 1)), p = q.sub(mid).div(size).toVar(), u = float(1).div(size.x); p.y.addAssign(p.x.mul(s).mul(0.24).mul(step(abs(ball.y.sub(4)), 0.5))); const o = vec2(p.x.mul(s), p.y)
      const r = pow(pow(abs(p.x).max(1e-4), eyeKind.x).add(pow(abs(p.y).max(1e-4), eyeKind.x)), float(1).div(eyeKind.x)), x2 = p.x.mul(p.x), shut = smoothstep(0.06, 0.3, open).oneMinus().toVar(), upper = mix(float(0.24), float(-1.22), open.min(1)).add(x2.mul(0.26)), lower = mix(float(0.3), mix(float(1.2), float(0.42), lids.x), smoothstep(0, 0.55, open)).add(x2.mul(0.24).mul(lids.x))
      const d = max(r.sub(1), max(upper.sub(p.y), p.y.sub(lower)).mul(0.85)).toVar(), thick = smoothstep(-0.85, 0.35, p.y).oneMinus().mul(0.13).add(0.055).mul(blocks.oneMinus())
      const f = lids.y.mul(x2.oneMinus().mul(0.36).sub(0.08)).add(0.08), slope = lids.y.mul(p.x).mul(-0.72), dy = p.y.sub(f).div(sqrt(slope.mul(slope).add(1))), dx = max(abs(p.x).sub(0.9), 0), line = length(vec2(dx, dy)).sub(x2.mul(-0.05).add(0.105))
      const body = mix(d.sub(thick), line, shut), lash = min(stroke(o, vec2(0.8, mix(float(0.02), float(-0.62), open.min(1))), vec2(1.2, mix(float(-0.2), float(-0.94), open.min(1))), 0.07, 0.008), min(stroke(o, vec2(0.93, mix(float(0.1), float(-0.36), open.min(1))), vec2(1.37, mix(float(-0.04), float(-0.58), open.min(1))), 0.065, 0.008), stroke(o, vec2(0.99, mix(float(0.14), float(-0.08), open.min(1))), vec2(1.36, mix(float(0.14), float(-0.2), open.min(1))), 0.055, 0.008)))
      const there = big.oneMinus()
      paint.assign(inkOver(paint, ink, cover(min(body, lash.add(eyeKind.y.oneMinus().mul(9))), u).mul(there)))
      // the gem: dark above, light gathers below, a deep pupil that moves more than the eye does
      const g = p.sub(vec2(look.x.mul(0.16), look.y.mul(-0.12))), t = p.y.mul(0.5).add(0.5).clamp(), ring = smoothstep(0.7, 1.02, r), pit = smoothstep(0.3, 0.62, length(g.mul(vec2(1.06, 0.94)).add(vec2(0, 0.06)))).oneMinus(), pool = smoothstep(0.35, 0.98, length(p.sub(vec2(0, 0.5)).mul(vec2(1.02, 1.45)))).oneMinus(), spokes = sin(atan(g.x, g.y).mul(22)).mul(0.5).add(0.5).mul(smoothstep(0.3, 0.75, r)).mul(smoothstep(0.008, 0.03, px).oneMinus()).mul(0.13)
      const gem = mix(mix(vec3(0.035, 0.012, 0.075), vec3(0.15, 0.045, 0.31), smoothstep(0.12, 0.62, t)), vec3(0.62, 0.23, 0.74), pow(t, 2.1)).toVar()
      gem.addAssign(vec3(0.62, 0.2, 0.48).mul(pool).mul(0.55)); gem.mulAssign(spokes.oneMinus()); gem.assign(mix(gem, vec3(0.02, 0.006, 0.05), pit.mul(0.78))); gem.mulAssign(ring.mul(0.5).oneMinus()); gem.mulAssign(smoothstep(0, 0.42, p.y.sub(upper)).mul(0.6).add(0.4))
      gem.assign(mix(gem, vec3(0.013, 0.018, 0.036).add(vec3(0.035, 0.07, 0.15).mul(pool)), browKind.w)); { const w = p.sub(vec2(look.x.mul(0.3), look.y.mul(-0.28).add(0.06))), pupil = smoothstep(0.5, 0.56, length(w)).oneMinus(); gem.assign(mix(gem, mix(vec3(0.93, 0.92, 0.88).mul(smoothstep(-0.1, 0.55, p.y.sub(upper)).mul(0.45).add(0.55)), vec3(0.013, 0.018, 0.036).add(vec3(0.03, 0.06, 0.13).mul(pool)), pupil), ball.x)) }
      { const slit = p.sub(vec2(look.x.mul(0.2), 0)), iris = mix(ink.mul(0.55), ink.add(0.06).mul(2.6), pow(t, 1.6)).mul(ring.mul(0.45).oneMinus()), hole = smoothstep(-0.03, 0.03, abs(slit.x).sub(slit.y.mul(slit.y).oneMinus().max(0).mul(more.w.mul(0.2).add(0.15)))).oneMinus(); gem.assign(mix(gem, mix(iris, vec3(0.012, 0.01, 0.018), hole), step(abs(ball.y.sub(4)), 0.5))) }
      gem.assign(mix(gem, ink, plain))
      const inside = cover(d.add(0.012), u).mul(shut.oneMinus()).mul(there).toVar()
      paint.assign(inkOver(paint, gem, inside)); wet.assign(inside); bulge.assign(p.mul(vec2(0.55, -0.5)))
      const h = p.add(vec2(0.36, 0.42)).sub(vec2(look.x.mul(-0.05), look.y.mul(0.05))), shine = cover(length(vec2(h.x.mul(0.92).add(h.y.mul(0.35)), h.y.mul(1.12).sub(h.x.mul(0.3)))).sub(0.275), u), dot2 = cover(length(p.sub(vec2(0.36, 0.5))).sub(0.125), u).mul(0.95), dot3 = cover(length(p.sub(vec2(0.06, 0.72))).sub(0.06), u).mul(0.8)
      const w = p.sub(vec2(0.36, -0.02)).div(more.w.mul(0.34).add(0.02)), spark = cover(sqrt(abs(w.x)).add(sqrt(abs(w.y))).sub(0.98).mul(0.35), u.mul(1.4)).mul(step(0.02, more.w))
      const white = mix(max(shine, max(dot2, max(dot3, spark))), cover(length(p.add(vec2(0.3, 0.4))).sub(0.2), u).mul(blocks.oneMinus()), plain).mul(inside).mul(mix(1, smoothstep(0.1, 0.35, lum(ink)).oneMinus(), plain))
      paint.assign(inkOver(paint, vec3(1), white)); lit.assign(vec3(white))
    }).Else(() => { const o = odd({ q, px, eye, visor: step(ball.y, 5.5), look, lids, mouth, more, ink, clock }); paint.assign(inkOver(paint, o.colour, o.cover)); lit.assign(o.light); wet.assign(o.glass) })
    // eyes full of stars, eyes full of hearts (code has signs of its own for that)
    { const big = more.y.add(more.z).clamp().mul(step(ball.y, 5.5)), k = q.sub(vec2(s.mul(eye.x), 0)).div(0.15), a = atan(k.x, k.y.negate()), star = length(k).sub(cos(a.mul(5)).mul(0.24).add(0.76).mul(more.y)).mul(0.62), z = k.div(more.z.max(0.01)).mul(1.02).add(vec2(0, 0.05)), hx = abs(z.x), hy = z.y.negate().add(0.42), heart = select(hx.add(hy).greaterThan(1), length(vec2(hx.sub(0.25), hy.sub(0.75))).sub(0.354), min(length(vec2(hx, hy.sub(1))), length(vec2(hx, hy).sub(max(hx.add(hy), 0).mul(0.5)))).mul(sign(hx.sub(hy)))).mul(more.z), kind = step(more.y, more.z), special = mix(star, heart.mul(0.95), kind), hue = mix(mix(vec3(1, 0.5, 0.04), vec3(1, 0.82, 0.2), k.y.mul(-0.5).add(0.5)), mix(vec3(0.85, 0.03, 0.14), vec3(1, 0.24, 0.36), k.y.mul(-0.5).add(0.5)), kind), on = step(0.03, big)
      paint.assign(inkOver(paint, ink, cover(special.sub(0.1), 6.7).mul(on))); paint.assign(inkOver(paint, hue, cover(special, 6.7).mul(on))); const gl = cover(length(k.add(vec2(0.26, 0.24))).sub(0.12), 6.7).mul(on).mul(cover(special, 6.7)); paint.assign(inkOver(paint, vec3(1), gl)); lit.addAssign(vec3(gl)); lit.addAssign(hue.mul(cover(special, 6.7)).mul(on).mul(0.25)) }
    // mouth (a cat has two small bows as long as it does not open it)
    { const w = mix(float(0.034), float(0.112), mouth.y).mul(eyeKind.w), p = q.sub(vec2(look.x.mul(0.012), eyeKind.z.sub(mouth.z.mul(0.004)))).div(w).toVar(), purr = step(abs(ball.y.sub(4)), 0.5).mul(smoothstep(0.36, 0.5, mouth.x).oneMinus()).mul(step(0.1, mouth.z)).toVar(), u = float(1).div(w); p.x.assign(mix(p.x, abs(p.x).mul(1.7).sub(0.85), purr)); const wide_ = mouth.x.mul(purr.oneMinus()), x2 = min(p.x.mul(p.x), 1), over = mouth.z.mul(x2.oneMinus().mul(0.4).sub(0.24)), deep = wide_.mul(1.42).mul(sqrt(x2.oneMinus())), under = over.add(deep), slope = mouth.z.mul(p.x).mul(-0.8), d = max(max(over.sub(p.y), p.y.sub(under)).div(sqrt(slope.mul(slope).add(1))), length(vec2(max(abs(p.x).sub(0.96), 0), min(p.y.sub(over), 0))).sub(0.02)), oval = length(p.sub(vec2(0, 0.12)).div(vec2(0.62, mouth.x.mul(0.85).add(0.3)))).sub(1).mul(0.55), shape = mix(d, oval, mouth.w).toVar(), line = float(0.0085).mul(u)
      paint.assign(inkOver(paint, mix(ink, lip, 0.25), cover(shape.sub(line), u)))
      const inner = cover(shape.add(float(0.0015).mul(u)), u).mul(smoothstep(0.02, 0.12, wide_)), low = mix(under, float(0.12).add(mouth.x.mul(0.85).add(0.3)), mouth.w), back = mix(lip.mul(0.55), lip, smoothstep(0, 0.9, p.y.sub(over))), lick = cover(length(p.sub(vec2(0, low.add(0.02))).div(vec2(0.6, mouth.x.mul(0.62).add(0.02)))).sub(1).mul(0.5), u), teeth = cover(max(p.y.sub(over).sub(0.2), abs(p.x).sub(0.66)), u).mul(smoothstep(0.55, 0.8, mouth.x)).mul(mouth.w.oneMinus())
      paint.assign(inkOver(paint, mix(mix(mix(back, tongue, lick), vec3(0.98, 0.95, 0.93), teeth), ink, plain), inner)) }
    // blocks of light, and near by a dark line between them
    { const e = fract(cell).sub(0.5).abs(); paint.a.mulAssign(mix(1, smoothstep(0.42, 0.5, max(e.x, e.y)).oneMinus(), blocks.mul(smoothstep(0.004, 0.0075, fwidth(at.x)).oneMinus()))) }
    return { paint, wet, lit, bulge }
  }
}
// A colour out of the picture of a character, with another shell. hue: the colour that its shell has there: which way it goes from grey, and how
// bright it is; to: the new one, and how much of it. Black, white and all other colours stay (looks/parts.js, shellIn, does the same sum)
export const painted = (c, to, hue) => { const top = max(c.r, max(c.g, c.b)).max(1e-4), low = min(c.r, min(c.g, c.b)), way = normalize(c.sub(low).add(1e-5)), own = smoothstep(0.8, 0.95, dot(way, hue.xyz)).mul(smoothstep(0.12, 0.34, top.sub(low).div(top))), light = dot(c, vec3(0.2126, 0.7152, 0.0722)); return mix(c, to.rgb.mul(light.div(hue.w.max(1e-3)).min(1.9)), own.mul(to.a)) }
// ---- a skirt is closed from below: a soft cushion of cloth that hangs on its hem and moves with it. So whoever floats
// over one's head, falls or somersaults shows a cushion and two shoes, and nobody ever looks into the clothes.
function lining(e, pos, jnt, wgt, paint) {
  const at = n => e.bones.findIndex(b => b.name === n), S = at('skirt'), P = at('pelvis'), of = [S, at('hipL'), at('hipR')], hem = [], M = 48; let real = 0; const rings = [1, 0.9, 0.72, 0.48, 0.24, 0], out = { pos: [], nrm: [], jnt: [], wgt: [], paint: [], idx: [] }; if (S < 0) return null
  for (let i = 0; i < e.feeler; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; if (y < 0.12 || y > 0.156 || Math.hypot(x, z) < 0.115) continue; let best = 0; for (let k = 1; k < 4; k++) if (wgt[i * 4 + k] > wgt[i * 4 + best]) best = k; if (of.includes(jnt[i * 4 + best])) hem.push([Math.atan2(z, x), Math.hypot(x, z), i]); if (jnt[i * 4 + best] === S) real++ } if (real < 40) return null
  const mid = hem.map(h => h[2]).reduce((s, i) => [0, 1, 2].map(k => s[k] + paint[i * 4 + k] / hem.length), [0, 0, 0]), hue = mid.map(c => Math.round(c + (255 - c) * 0.42)), base = e.count
  rings.forEach((f, ri) => { for (let j = 0; j < M; j++) {
    const a = j / M * Math.PI * 2 - Math.PI, near = hem.map(h => [Math.abs(Math.atan2(Math.sin(h[0] - a), Math.cos(h[0] - a))), h]).sort((p, q) => p[0] - q[0]).slice(0, 8), r = Math.min(...near.map(n => n[1][1])) - 0.004, i = near[0][1][2], fold = 0.0022 * Math.cos(j * Math.PI) * f, puff = 0.148 - 0.017 * Math.sqrt(1 - f * f * 0.98) + fold
    out.pos.push(Math.cos(a) * r * f, puff, Math.sin(a) * r * f); const s = 0.75 * f ** 3; out.nrm.push(Math.round(Math.cos(a) * s * 110), Math.round(-Math.sqrt(1 - s * s) * 124), Math.round(Math.sin(a) * s * 110), 0); for (let k = 0; k < 3; k++) out.paint.push(Math.min(255, Math.round(hue[k] * (j % 2 ? 1 : 0.94)))); out.paint.push(0)
    // at the hem it hangs on the same bones as the hem, in the middle on the hips
    const hold = f > 0.85 ? 1 : f > 0.6 ? 0.6 : f > 0.4 ? 0.25 : 0, own = [0, 1, 2, 3].map(k => [jnt[i * 4 + k], wgt[i * 4 + k] / 255 * hold]).sort((p, q) => q[1] - p[1]).slice(0, 3), left = 1 - own.reduce((n, o) => n + o[1], 0), all = [...own, [P, left]].map(o => [o[0], Math.round(o[1] * 255)]); all[3][1] += 255 - all.reduce((n, o) => n + o[1], 0); for (const o of all) { out.jnt.push(o[0]); out.wgt.push(o[1]) }
    if (ri) { const p = base + (ri - 1) * M + j, q = base + (ri - 1) * M + (j + 1) % M; out.idx.push(p, q, p + M, q, q + M, p + M) } } })
  return out
}
// ---- models
export class Robots {
  constructor(light) { this.light = light; this.all = [] }
  // names of robots: poppy, clover, willow, teacher, student-*; bot-mint, bot-blue, bot-gold, bot-violet, bot-coral, bot-sky; player-bot; corgi, robo-pup
  async load(...names) {
    names = [...new Set(names)]; const club = n => /^(bot-|player-|corgi|robo-)/.test(n); this.models ??= {}; this.props ??= {}; this.moves ??= {}; this.bones ??= {}; this.books ??= {}; this.plain ??= this.skin(); this.face ??= this.plate()
    await Promise.all([...new Set(names.map(n => club(n) ? 'club' : 'robots'))].map(b => this.open(b)))
    await Promise.all(names.filter(id => !this.models[id]).map(async id => {
      const { book, file } = this.books[club(id) ? 'club' : 'robots'], e = book.robots[id], joints = file.corners(e.jnt, Uint8Array), pos = file.places(e, e.pos), wgt = file.corners(e.wgt, Uint8Array), tint = file.corners(e.paint, Uint8Array), order = file.order(phone ? e.few : e.idx), lined = lining(e, pos, joints, wgt, tint); let low = 9, x = 0, z = 0, n = 0
      for (let i = e.feeler; i < e.count; i++) { low = Math.min(low, pos[i * 3 + 1]); x += pos[i * 3]; z += pos[i * 3 + 2]; n++; joints[i * 4] = e.bones.length }
      const more = (a, b) => { if (!lined) return a; const out = new a.constructor(a.length + b.length); out.set(a); out.set(b, a.length); return out }, N = lined ? lined.pos.length / 3 : 0
      const g = geometry({ position: [more(pos, lined?.pos), 3], normal: [more(file.corners(e.nrm, Int8Array), lined?.nrm), 4, true], skinIndex: [more(joints, lined?.jnt), 4], skinWeight: [more(wgt, lined?.wgt), 4, true], tint: [more(tint, lined?.paint), 4, true], surf: [more(file.corners(e.surf, Uint8Array), Array.from({ length: N }, () => [235, 0, 0, 205]).flat()), 4, true], uv: [more(e.uv ? file.corners(e.uv, Uint16Array) : new Uint16Array(e.count * 2), new Array(N * 2).fill(0)), 2, true] }, more(order, lined?.idx))
      const f = e.face && geometry({ position: [file.places(e.face, e.face.pos), 3], normal: [file.corners(e.face.nrm, Int8Array), 4, true], uv: [file.corners(e.face.uv, Uint16Array), 2, true] }, file.order(e.face.idx))
      g.boundingSphere = new T.Sphere(new T.Vector3(0, e.tall * 0.55, 0), e.tall * 0.95)
      const plate = plates[e.eyes ?? 'child']?.map(r => r.slice()) ?? plates.child; if (e.brows === false) plate[2][2] = 0
      if (e.uv) { const N = g.attributes.normal.array, S = g.attributes.surf.array; for (let i = 0; i < N.length; i += 4) if (S[i + 2] > 127) { N[i + 3] = code(PART.picture); S[i + 2] = 0 } }
      // which corner is shell, trim or plate: so whoever has colours of their own needs no other shape
      if (PAINTS[id]) {
        const N = g.attributes.normal.array, C = g.attributes.tint.array, S = g.attributes.surf.array, trunk = e.bones.findIndex(b => b.name === 'body'), of = new Map(Object.entries(PAINTS[id]).map(([key, [part, much]]) => { const [hex, rough = 0] = key.split('/'); return [parseInt(hex.slice(1), 16) * 256 + +rough, code(part, much)] }))
        for (let i = 0; i < N.length; i += 4) { const c = (C[i] << 16 | C[i + 1] << 8 | C[i + 2]) * 256, p = of.get(c + S[i]) ?? of.get(c); if (p === undefined) continue; let main = 0; for (let k = 1; k < 4; k++) if (wgt[i + k] > wgt[i + main]) main = k; if (p >> 4 !== PART.plate || joints[i + main] === trunk) N[i + 3] = p }
      }
      this.models[id] = { ...e, g, f, plate, lined: !!lined, root: n ? [x / n, low, z / n] : [0, e.tall, 0], material: this.plain, picture: e.uv ? await picture(`robots/${id}.webp`, { srgb: true }) : null, set: e.pet ? id : id === 'player-bot' ? 'player' : club(id) ? 'office' : e.tall > 1.2 ? 'teacher' : 'child' }
    })); return this
  }
  async open(name) {
    if (this.books[name]) return; const [book, file] = await Promise.all([json(`robots/${name}.json`), pack(`robots/${name}.bin`)]); this.books[name] = { book, file }
    const from = { child: 'student-bow', teacher: 'teacher', office: 'bot-mint', player: 'player-bot', corgi: 'corgi', 'robo-pup': 'robo-pup' }
    for (const [set, all] of Object.entries(book.moves)) { this.moves[set] = {}; this.bones[set] = book.robots[from[set]].bones; for (const [name, m] of Object.entries(all)) this.moves[set][name] = { ...m, turn: file.corners(m.turn, Int16Array), pelvis: new Float32Array(file.raw.slice(m.pelvis[0], m.pelvis[0] + m.pelvis[1] * 4)) } }
    const shape = p => { const pos = file.corners(p.pos, Float32Array); return geometry({ uv: [new Uint16Array(pos.length / 3 * 2), 2, true], position: [pos, 3], normal: [file.corners(p.nrm, Int8Array), 4, true], tint: [file.corners(p.paint, Uint8Array), 4, true], surf: [file.corners(p.surf, Uint8Array), 4, true] }, file.order(p.idx)) }
    for (const [k, p] of [...Object.entries(book.props), ...Object.entries(book.items ?? {})]) { let g; this.props[k] = { bone: p.bone, lo: p.lo, hi: p.hi, get g() { return g ??= shape(p) } } }
  }
  // One shader for all robots and their things: what makes somebody look like somebody are a few numbers and a picture, and those hang on
  // the mesh (what is not there changes nothing). mesh.shell, trim, plateDye: own colours, [red, green, blue, 1], for the parts of its
  // corners (looks/parts.js); picture: for the corners that have their colour from one; hue: which colour of that picture is the shell.
  // more(o, { N }): the same again with something laid over it (the cloth of an outfit).
  skin(more = null) {
    this.white ??= Object.assign(new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), { colorSpace: T.SRGBColorSpace, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, needsUpdate: true })
    const none = new T.Vector4(0, 0, 0, 0), of = name => own(new T.Vector4(0, 0, 0, 0)).onObjectUpdate(({ object }, self) => { self.value.copy(object[name] ?? none) }), shell = of('shell'), hue = of('hue')
    // whose colour: worked out for each corner. All corners of a triangle belong to one part
    const kind = floor(four('normal').w.mul(127).add(0.5)), part = floor(kind.div(16)), much = kind.sub(part.mul(16)).div(10), is = k => step(abs(part.sub(k)), 0.5), raw = attribute('tint', 'vec4'), dyed = [[PART.shell, shell], [PART.trim, of('trim')], [PART.plate, of('plateDye')]].reduce((c, [k, d]) => mix(c, d.rgb.mul(much), is(k).mul(d.a)), pow(raw.rgb, vec3(2.2)))
    const tint = varying(vec4(dyed, raw.a)), surf = varying(attribute('surf', 'vec4')), at = varying(vec3(uv(), is(PART.picture))), lamp = this.lamp ??= uniform(1), seen = texture(this.white, at.xy).onObjectUpdate(({ object }) => object.picture ?? this.white), material = new T.NodeMaterial(); seen.mergeable = false
    return this.light.mover(material, ({ N }) => {
      const albedo = mix(tint.rgb, painted(seen.rgb, shell, hue), at.z), ao = surf.w.mul(0.86).add(0.14), cloth = smoothstep(0.7, 0.85, surf.x), o = { albedo, normal: N, metal: surf.z, rough: surf.x.max(0.2), coat: surf.y, coatRough: float(0.1), wrap: vec3(0.24, 0.13, 0.1), sheen: mix(vec3(0.1), albedo.mul(0.7).add(0.1), cloth), glow: albedo.mul(tint.a).mul(1.7).mul(lamp), shade: ao.mul(vec3(1, 0.97, 0.98)), sunShade: smoothstep(0.1, 0.5, surf.w) }
      return more ? more(o, { N }) : o
    })
  }
  plate() {
    const { light } = this, material = new T.NodeMaterial(), N0 = varying(normalize(transformNormal(normalLocal))), amb = varying(light.air(positionWorld, normalize(transformNormal(normalLocal)))), right = varying(normalize(transformNormal(vec3(1, 0, 0)))), up = varying(normalize(transformNormal(vec3(0, 1, 0)))), glow = this.screen = uniform(0.1)
    Object.assign(material, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    material.fragmentNode = Fn(() => {
      const { paint, wet, lit, bulge } = drawFace(), P = positionWorld, N = normalize(N0), B = normalize(N.add(right.mul(bulge.x)).add(up.mul(bulge.y))), V = normalize(cameraPosition.sub(P)), sun = light.sunOnMover().toVar(), L = light.to, day = light.sun.mul(sun), all = amb.add(light.soft(sun).mul(dot(N, V).clamp()))
      const flat = paint.rgb.mul(all.add(day.mul(dot(N, L).clamp())).add(glow)).add(lit.mul(0.35))
      // the eyes are wet: they mirror the windows
      const nv = dot(B, V).clamp(), f = pow(nv.oneMinus(), 5).mul(0.9).add(0.045), R = B.mul(nv.mul(2)).sub(V), H = normalize(L.add(V)), spot = pow(dot(B, H).clamp(), 260).mul(5)
      const c = flat.add(light.seen(P, R, float(0.08)).mul(f).add(day.mul(spot)).mul(wet)), out = light.finish(c, {})
      return vec4(out.rgb.mul(paint.a), paint.a)
    })()
    return material
  }
  // dress: other colours for some of its paints, { '#2f6fd6': '#e2574c' } (the player: #2f6fd6 its team, #f4f4f2 the second colour, #56e3ff its lights). hips: { ... } the same, only for what hangs on the hips, legs: { ... } only for the legs
  make(id, { dress = null } = {}) { const m = this.models[id], r = new (m.pet ? Pet : Robot)(this, dress ? { ...m, g: this.dressed(m, dress) } : m, id); this.all.push(r); return r }
  dressed(m, dress) { const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), was = m.g.attributes.tint, a = was.array.slice(), all = l => l.map(([k, v]) => [rgb(k), rgb(v)]), pairs = all(Object.entries(dress).filter(([k]) => k[0] === '#')), low = all(Object.entries(dress.hips ?? {})).concat(pairs), leg = all(Object.entries(dress.legs ?? {})).concat(low), hip = m.bones.map(b => /^hip/.test(b.name) ? 2 : +(b.name === 'pelvis')), J = m.g.attributes.skinIndex.array, G = m.g.attributes.skinWeight.array; for (let i = 0; i < a.length; i += 4) for (const [k, v] of [pairs, low, leg][Math.max(...[0, 1, 2, 3].map(n => G[i + n] > 100 ? hip[J[i + n]] | 0 : 0))]) if (Math.abs(a[i] - k[0]) + Math.abs(a[i + 1] - k[1]) + Math.abs(a[i + 2] - k[2]) < 7) { a.set(v, i); break } const g = new T.BufferGeometry(); for (const [n, x] of Object.entries(m.g.attributes)) g.setAttribute(n, n === 'tint' ? new T.BufferAttribute(a, 4, true) : x); g.setIndex(m.g.index); g.boundingSphere = m.g.boundingSphere; return g }
  // A thing to hold or to put down: pencil, book, brush, can, fx_heart, mug (class); after a club robot was loaded or open('club'): skirt, rk-tour, rubber-duck, smack-chicken, ... Its .bone says where it belongs.
  thing(name) { const p = this.props[name], m = new T.Mesh(p.g, this.plain); m.castShadow = true; m.layers.enable(MOVES); m.bone = p.bone; return m }
}
const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion(), va = new T.Vector3(), eul = new T.Euler()
const spring = (s, to, dt, stiff, damp) => { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * stiff - s.v * damp) * h; s.x += s.v * h } return s.x }
export { spring }
// the moves, one over the other
// An arm so that its hand is at `to` (in the world): shoulder and elbow turn, the elbow goes out, to the front and round the body. For that it becomes longer, as far as it needs. k: 0 not at all, 1 all the way
const ARMS = [['armS', 'armE', 'hand'], ['cardS', 'cardE', 'cards']], [vd, ve, vf, vg, vh, vi, vj] = Array.from({ length: 7 }, () => new T.Vector3()), [q1, q2, q3, q4, q5] = Array.from({ length: 5 }, () => new T.Quaternion())
function bend([S, E, H], to, group, side, k) {
  S.updateWorldMatrix(true, true); const a = ve.setFromMatrixPosition(S.matrixWorld), b = vf.setFromMatrixPosition(E.matrixWorld), c = vg.setFromMatrixPosition(H.matrixWorld); let l = b.distanceTo(a), m = c.distanceTo(b); const far = to.distanceTo(a), long = 1 + (Math.max(1, Math.min(1.65, far / (l + m) * 1.27)) - 1) * k; E.position.multiplyScalar(long); H.position.multiplyScalar(long)
  const up = vh.copy(b).sub(a).divideScalar(l), low = vi.copy(c).sub(b).divideScalar(m); l *= long; m *= long; const d = Math.max(Math.abs(l - m) * 1.02 + 1e-4, Math.min(far, (l + m) * 0.999)), dir = vj.copy(to).sub(a).divideScalar(far || 1), x = (l * l - m * m + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l * l - x * x))
  const out = b.set(side * 0.75, -0.34, 0.56).applyQuaternion(q5.setFromRotationMatrix(group.matrixWorld)); out.addScaledVector(dir, -out.dot(dir)).normalize(); const elbow = c.copy(dir).multiplyScalar(x).addScaledVector(out, h)
  // (S and E turn in the world first, then as seen from what they hang on)
  S.parent.getWorldQuaternion(q3); E.getWorldQuaternion(q4); q1.setFromUnitVectors(up, out.copy(elbow).normalize()); low.applyQuaternion(q1); q2.setFromUnitVectors(low, out.copy(dir).multiplyScalar(d).sub(elbow).normalize()); const s = q5.copy(q1).multiply(q3).multiply(S.quaternion) /* where S is then */; q4.premultiply(q1).premultiply(q2); q2.copy(s).invert().multiply(q4); E.quaternion.slerp(q2, k); q3.invert().multiply(s); S.quaternion.slerp(q3, k)
}
function moveBones(me, dt, order, pelvisBone) {
    const { bones } = me, n = order.length
    let first = true
    for (const c of me.clips) {
      c.t += dt * c.speed; const { long, frames, turn, pelvis } = c.m; if (c.loop) c.t = ((c.t % long) + long) % long; else if (c.t >= long) { c.t = long; if (c.then) { const to = c.then; c.then = null; me.next = to } }
      if (c === me.clips.at(-1)) c.w = Math.min(1, c.w + dt / c.in)
      const w = c.w * c.w * (3 - 2 * c.w), f = c.t / long * (frames - 1), i = Math.min(frames - 2, Math.floor(f)), k = f - i
      for (let b = 0; b < n; b++) { const o = (i * n + b) * 4, p = o + n * 4, B = bones[order[b]].quaternion; qa.set(turn[o], turn[o + 1], turn[o + 2], turn[o + 3]); qb.set(turn[p], turn[p + 1], turn[p + 2], turn[p + 3]); qa.normalize(); qb.normalize(); qa.slerp(qb, k); if (first) B.copy(qa); else B.slerp(qa, w) }
      // (a thing without legs bends its whole body: looks/toy.js)
      const s = c.m.press ? c.m.press[i] * (1 - k) + c.m.press[i + 1] * k : 1; me.press = first ? s : me.press + (s - me.press) * w
      va.set(...[0, 1, 2].map(a => pelvis[i * 3 + a] * (1 - k) + pelvis[i * 3 + 3 + a] * k)); if (first) pelvisBone.position.copy(va); else pelvisBone.position.lerp(va, w)
      first = false
    }
    if (me.clips.length > 1 && me.clips.at(-1).w >= 1) me.clips.splice(0, me.clips.length - 1)
    if (me.next) { const to = me.next; me.next = null; me.play(to) }
}
let born = 0
// What a character holds (a cup, a book, a sign) is in its hands while they have nothing else to do; for everything else it is put away
export const HOLDS = new Set(['idle', 'walk', 'run', 'talk', 'wave', 'cheer', 'dance', 'complain', 'sit'])
const NOBODY = { ink: '#1d2433', lip: '#5a1d2a', tongue: '#ee7a8a' }, UP = new T.Vector3(0, 1, 0)
export const dyes = c => Object.fromEntries(['ink', 'lip', 'tongue', 'brow'].map(k => [k, new T.Vector3(...linear(c[k] ?? c.ink))]))
export class Robot {
  constructor(kit, model, id) {
    Object.assign(this, { kit, model, id, moves: kit.moves[model.set], order: kit.bones[model.set].map(b => model.bones.findIndex(c => c.name === b.name)) })
    this.seed = ++born * 1.618; this.time = this.seed * 3
    this.group = new T.Group(); this.group.name = id
    const bones = model.bones.map(b => { const o = new T.Bone(); o.name = b.name; o.position.set(...b.at); return o }); model.bones.forEach((b, i) => { if (b.up >= 0) bones[b.up].add(bones[i]) })
    this.bone = Object.fromEntries(bones.map(b => [b.name, b]))
    const body = this.bone.body; let at = [0, 0, 0]; for (let i = model.bones.findIndex(b => b.name === 'body'); i >= 0; i = model.bones[i].up) at = at.map((v, k) => v + model.bones[i].at[k])
    const feeler = this.feeler = new T.Bone(); feeler.name = 'feeler'; feeler.position.set(...model.root.map((v, k) => v - at[k])); body.add(feeler); bones.push(feeler)
    // (the skeletons of all robots have the bones for things in their hands: with another number of them they would need another shader.
    // `robot.bones` are those of the body and the feeler: others hang things on them, and count)
    this.bones = bones.slice(); const hands = Object.keys(HELD).filter(n => this.bone[n]).map(n => { const o = new T.Bone(); o.name = `held ${n}`; this.bone[n].add(o); bones.push(o); return o }); this.hands = model.held?.length ? hands : null; this.grip = { x: 1, v: 0 }
    const mesh = this.mesh = new T.SkinnedMesh(model.g, model.material); mesh.castShadow = true; mesh.layers.enable(MOVES); mesh.add(bones[model.bones.findIndex(b => b.up < 0)]); mesh.bind(new T.Skeleton(bones)); mesh.boundingSphere = model.g.boundingSphere.clone(); mesh.picture = model.picture; mesh.hue = model.hue
    this.group.add(mesh)
    // (some characters have their face in their picture: then there is no live one)
    const face = this.face = new T.Mesh(model.f ?? (kit.bare ??= new T.BufferGeometry()), kit.face); face.visible = !!model.f; face.renderOrder = 3; body.add(face); face.plate = model.plate
    face.feel = [0, 1, 2, 3].map(() => new T.Vector4()); face.dye = dyes(model.colours ?? NOBODY)
    this.clips = []; this.mood = looks.neutral.map(x => ({ x, v: 0 })); this.want = looks.neutral.slice(); this.gaze = [0, 0]; this.turned = [0, 0]; this.aim = null; this.blink = 1 + Math.random() * 2; this.lid = 1; this.voice = 0; this.puff = { x: 0, v: 0 }; this.tilt = { x: 0, v: 0 }; this.tiltTo = 0; this.sway = [{ x: 0, v: 0 }, { x: 0, v: 0 }]; this.was = new T.Vector3(); this.speed = new T.Vector3(); this.twinkle = 0.8; this.lookable = 1; this.breath = 1
    this.play('idle', { fade: 0, from: (this.seed * 0.7) % 1 }); this.feel('neutral')
  }
  get at() { return this.group.position }
  place(x, z, turn = 0, y = 0) { this.group.position.set(x, y, z); this.group.rotation.y = turn; this.was.set(x, y, z); return this }
  // the colours of whoever this is now (looks/looks.js: style), or none: as it was made
  paint(style) { const { mesh, face, model } = this; this.style = style ?? null; for (const k of ['shell', 'trim', 'plateDye']) mesh[k] = style?.[k] ?? null; face.dye = style?.ink ? { ...dyes(model.colours ?? NOBODY), ink: style.ink, brow: style.ink } : dyes(model.colours ?? NOBODY); face.plate = style?.built?.(model) ?? model.plate; this.stick(style?.logo); return this }
  // a sticker with a logo (looks/logo.js), or none: on the bones of the body, with the fields of the body, so it needs no program of its own
  stick(logo) {
    const { mesh, sticker: old } = this, g = logo?.shape(this.model); if (old && old.geometry !== g) { old.removeFromParent(); this.sticker = null } if (!g) return
    if (!this.sticker) { const s = this.sticker = new T.SkinnedMesh(g, mesh.material); s.layers.mask = mesh.layers.mask; s.bind(mesh.skeleton, mesh.bindMatrix); s.boundingSphere = mesh.boundingSphere; this.group.add(s) } this.sticker.picture = logo.picture
  }
  // from: 0 to 1, where in the move to begin. loop false: holds its last picture, then goes back to `then`.
  play(name, { fade = 0.28, speed = 1, loop = true, from = 0, then = null, again = false } = {}) {
    const m = this.moves[name]; if (!m) return this; const on = this.clips.at(-1)
    if (on?.name === name && !again) { on.speed = speed; on.loop = loop; on.then = then; return this }
    for (const c of this.clips) { c.fade = fade || 1e-3 }
    this.clips.push({ name, m, t: from * m.long, speed, loop, then, w: this.clips.length && fade ? 0 : 1, in: fade || 1e-3 }); if (!fade) this.clips.splice(0, this.clips.length - 1)
    return this
  }
  get doing() { return this.clips.at(-1).name }
  // A feeling: one of `faces`. `long` seconds, then back to what it was before.
  feel(name, long = 0) { name = this.model.moods?.[name] ?? name; if (looks[name]) { if (long) this.back = { at: this.time + long, name: this.back?.name ?? this.now }; else this.back = null; this.now = name; this.want = looks[name].slice() } return this }
  lookAt(v) { this.aim = v; return this }
  hop(force = 1) { this.puff.v += 5 * force; return this }
  sing(open) { this.voice = Math.max(this.voice, open) }
  // the elbow bends to hold a thing up; put away it is so small that nobody sees it
  hold(dt) { const k = Math.max(0, Math.min(1, spring(this.grip, HOLDS.has(this.doing) ? 1 : 0, dt, 160, 22))); if (this.model.bend) this.bone.cardE.quaternion.multiply(qc.setFromAxisAngle(UP, this.model.bend * k)); for (const h of this.hands) h.scale.setScalar(Math.max(k, 1e-3)) }
  // Where a bone is in the world (hand: left hand, cards: right hand, feeler: the tip on the head).
  point(name, out = new T.Vector3()) { return (name === 'feeler' ? this.feeler : this.bone[name]).getWorldPosition(out) }
  // Both hands at a thing (a steering wheel): reach = [left, right], two places as seen from the robot's own spot (Vector3), or null: the arms are free again
  grabs(dt) {
    const h = this.holds ??= { k: 0, at: null, long: ARMS.map(a => a.slice(1).map(n => this.bone[n].position.clone())) }; if (this.reach) h.at = this.reach; h.k += ((this.reach ? 1 : 0) - h.k) * (1 - Math.exp(-dt * 9)); const off = !this.reach && h.k < 0.01
    ARMS.forEach((names, i) => { const l = names.map(n => this.bone[n]); l[1].position.copy(h.long[i][0]); l[2].position.copy(h.long[i][1]); if (!off) bend(l, vd.copy(h.at[i]).applyMatrix4(this.group.matrixWorld), this.group, i ? -1 : 1, h.k) }); if (off) this.holds = null
  }
  update(dt) {
    this.time += dt; const { order } = this
    moveBones(this, dt, order, this.bone.pelvis); if (this.model.low) this.bone.pelvis.position.y += this.model.low; if (this.hands) this.hold(dt)
    const body = this.bone.body
    // eyes first, then the head after them
    let yaw = 0, pitch = 0
    if (this.aim) { va.copy(this.aim).sub(this.group.position); va.y -= this.model.tall * 0.62; va.applyQuaternion(qa.copy(this.group.quaternion).invert()); yaw = Math.atan2(va.x, va.z); pitch = Math.atan2(va.y, Math.hypot(va.x, va.z)); const back = !this.owl && Math.abs(yaw) > 2.2, far = this.owl ? 3 : 1.25; yaw = back ? 0 : Math.max(-far, Math.min(far, yaw)); pitch = back ? 0 : Math.max(-0.5, Math.min(0.75, pitch)) }
    else { this.idleAt ??= 0; if (this.time > this.idleAt) { this.idleAt = this.time + 0.8 + Math.random() * 2.6; this.idle = [(Math.random() - 0.5) * 0.7, (Math.random() - 0.4) * 0.3] } yaw = this.idle[0]; pitch = this.idle[1] }
    yaw *= this.lookable; pitch *= this.lookable
    const e = 1 - Math.exp(-dt * 5), q = 1 - Math.exp(-dt * 26); this.turned[0] += (yaw * (this.owl ? 0.95 : 0.62) - this.turned[0]) * e; // owl: may turn all the way round to look behind
    this.turned[1] += (pitch * 0.62 - this.turned[1]) * e
    const gx = Math.max(-1, Math.min(1, (yaw - this.turned[0]) * 2.1)), gy = Math.max(-1, Math.min(1, (pitch - this.turned[1]) * 2.4)); this.gaze[0] += (gx - this.gaze[0]) * q; this.gaze[1] += (gy - this.gaze[1]) * q
    spring(this.tilt, this.tiltTo, dt, 70, 9)
    eul.set(-this.turned[1] * 0.75, this.turned[0], this.tilt.x + Math.sin(this.time * 0.9 + this.seed) * 0.012, 'YXZ'); body.quaternion.premultiply(qc.setFromEuler(eul))
    const br = Math.sin(this.time * 1.9 + this.seed) * 0.006 * this.breath, flat = 1 / Math.sqrt(this.press); body.scale.set((1 - br * 0.5) * flat, (1 + br) * this.press, (1 - br * 0.5) * flat)
    // the spring in the step, and the feeler that is always a little late
    const p = Math.max(-0.4, Math.min(0.4, spring(this.puff, 0, dt, 190, 13))); this.mesh.scale.set(1 - p * 0.4, 1 + p * 0.75, 1 - p * 0.4)
    this.group.updateWorldMatrix(true, false); if (dt > 0) { this.feeler.parent.getWorldPosition(va); this.speed.copy(va).sub(this.was).divideScalar(dt); this.was.copy(va); this.speed.applyQuaternion(qa.copy(this.group.quaternion).invert()).clampLength(0, 4) }
    if (this.reach || this.holds) this.grabs(dt)
    const fx = spring(this.sway[0], -this.speed.z * 0.2 - this.turned[1] * 0.3, dt, 120, 5.5), fz = spring(this.sway[1], this.speed.x * 0.2 - this.turned[0] * 0.25, dt, 120, 5.5); this.feeler.quaternion.setFromEuler(eul.set(fx, 0, fz, 'XYZ'))
    // the face
    if (this.back && this.time > this.back.at) { const to = this.back.name; this.back = null; this.now = to; this.want = looks[to].slice() }
    this.blink -= dt; if (this.blink < 0) this.blink = Math.random() < 0.18 ? 0.3 : 1.6 + Math.random() * 3.6
    const lid = this.blink < 0.15 ? Math.abs(this.blink - 0.075) / 0.075 : 1, m = this.mood; this.want.forEach((v, i) => spring(m[i], v, dt, i < 2 ? 420 : 210, i < 2 ? 30 : 19)); this.voice *= Math.exp(-dt * 9)
    this.face.clock = this.time; const o = i => Math.max(0, Math.min(1.35, m[i].x)) * lid, F = this.face.feel, v = Math.min(1, this.voice)
    F[0].set(this.gaze[0], this.gaze[1], o(0), o(1)); F[1].set(m[2].x, m[3].x, m[4].x + (1 - lid) * -0.2, m[5].x); F[2].set(Math.min(1.1, Math.max(0, m[6].x) * (1 - v * 0.3) + v * 0.8), Math.max(0, m[7].x), m[8].x, Math.max(0, Math.min(1, m[9].x))); F[3].set(m[10].x, Math.max(0, m[11].x), Math.max(0, m[12].x), this.twinkle * (0.72 + 0.28 * Math.sin(this.time * 3.1 + this.seed)))
  }
}
// A small animal: idle, walk, sit, jump, snap. Its head looks at things, its tail is glad.
export class Pet {
  constructor(kit, model, id) {
    Object.assign(this, { kit, model, id, moves: kit.moves[model.set], clips: [], aim: null, turned: [0, 0], glad: 0 }); this.time = ++born * 2.3; this.seed = born * 1.618
    this.group = new T.Group(); this.group.name = id; const bones = this.bones = model.bones.map(b => { const o = new T.Bone(); o.name = b.name; o.position.set(...b.at); return o }); model.bones.forEach((b, i) => { if (b.up >= 0) bones[b.up].add(bones[i]) }); this.bone = Object.fromEntries(bones.map(b => [b.name, b]))
    const mesh = this.mesh = new T.SkinnedMesh(model.g, model.material); mesh.castShadow = true; mesh.layers.enable(MOVES); mesh.add(bones[model.bones.findIndex(b => b.up < 0)]); mesh.bind(new T.Skeleton(bones)); mesh.boundingSphere = model.g.boundingSphere?.clone() ?? null; this.group.add(mesh); this.play('idle', { fade: 0 })
  }
  get at() { return this.group.position }
  get doing() { return this.clips.at(-1).name }
  place(x, z, turn = 0, y = 0) { this.group.position.set(x, y, z); this.group.rotation.y = turn; return this }
  play(name, how = {}) { return Robot.prototype.play.call(this, name, how) }
  lookAt(v) { this.aim = v; return this }
  point(name, out = new T.Vector3()) { return this.bone[name].getWorldPosition(out) }
  feel() { return this } hop() { return this } sing() {}
  update(dt) {
    this.time += dt; moveBones(this, dt, this.bones.map((_, i) => i), this.bone.body); let yaw = Math.sin(this.time * 0.4 + this.seed) * 0.3, pitch = 0
    if (this.aim) { va.copy(this.aim).sub(this.group.position); va.y -= this.model.tall * 0.8; va.applyQuaternion(qa.copy(this.group.quaternion).invert()); yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(va.x, va.z))); pitch = Math.max(-0.5, Math.min(0.7, Math.atan2(va.y, Math.hypot(va.x, va.z)))) }
    const e = 1 - Math.exp(-dt * 6); this.turned[0] += (yaw - this.turned[0]) * e; this.turned[1] += (pitch - this.turned[1]) * e; this.bone.head.quaternion.premultiply(qc.setFromEuler(eul.set(-this.turned[1], this.turned[0], 0, 'YXZ'))); this.glad *= Math.exp(-dt * 0.5); this.bone.tail.quaternion.premultiply(qc.setFromEuler(eul.set(0, Math.sin(this.time * 17) * 0.5 * Math.min(1, 0.25 + this.glad), 0)))
  }
}
export { squash, fract, min }
// for crowds that are drawn from pictures of these faces
export { drawFace, looks }
