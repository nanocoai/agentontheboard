// SPDX-License-Identifier: Apache-2.0
// Cloth: the skin of the robots with a pattern over it. Which pattern, its second colour and where it lies comes with each corner
// (tailor.js: PAT), so one shader does all clothes at once. A pattern fades before its threads are finer than the points of the
// screen, so nothing shimmers.
import { Fn, If, abs, attribute, cos, dFdx, dFdy, dot, float, floor, fract, fwidth, length, max, mix, mod, normalize, positionWorld, pow, sign, sin, smoothstep, step, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { PAT } from './tailor.js'
const PI = Math.PI, spot = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), line = (d, px) => smoothstep(px.mul(0.6), px.mul(-0.6), d)
// what a pattern does: k = how much of the second colour, dark = shade, slope = how the surface leans, shiny = more or less rough
export const weave = Fn(([kind, at, px]) => {
  const k = float(0).toVar(), dark = float(1).toVar(), slope = vec2(0).toVar(), fine = smoothstep(0.25, 0.75, px).oneMinus().toVar(), is = n => kind.equal(PAT[n])
  If(is('weave').or(is('gauze')), () => { const u = at.mul(2 * PI), s = sin(u.x), t = sin(u.y); slope.assign(vec2(cos(u.x).mul(t), s.mul(cos(u.y))).mul(0.5)); dark.assign(mix(0.8, 1.06, abs(s.mul(t)))) })
    .ElseIf(is('knit'), () => { const x = fract(at.x).sub(0.5), y = at.y.add(abs(x).mul(0.9)), r = fract(y), gap = smoothstep(0.36, 0.5, abs(x)).oneMinus().mul(smoothstep(0, 0.09, abs(x))), h = sin(r.mul(PI)); dark.assign(mix(0.52, 1.08, h.mul(gap))); slope.assign(vec2(sign(x).mul(0.9), 1).mul(cos(r.mul(PI))).mul(0.9)) })
    .ElseIf(is('plush'), () => { const a = at.mul(4.1), b = sin(a.x.add(sin(a.y.mul(1.3)).mul(1.4))), c = sin(a.y.mul(1.17).add(sin(a.x.mul(0.83)).mul(1.6))); dark.assign(b.mul(c).mul(0.16).add(0.95)); slope.assign(vec2(b, c).mul(0.42)) })
    .ElseIf(is('bands'), () => { const y = abs(fract(at.y).sub(0.5)).sub(0.25); k.assign(line(y, px)); fine.assign(1) })
    .ElseIf(is('pins'), () => { const x = abs(fract(at.x).sub(0.5)).sub(0.045); k.assign(line(x, px).mul(smoothstep(0.5, 1.4, px).oneMinus())); const u = at.mul(8 * PI); dark.assign(sin(u.x.add(u.y)).mul(0.05).add(0.98)); fine.assign(smoothstep(0.06, 0.2, px).oneMinus()) })
    .ElseIf(is('plaid'), () => { const f = abs(fract(at).sub(0.5)), a = line(f.x.sub(0.2), px), b = line(f.y.sub(0.2), px), t = max(line(abs(f.x.sub(0.36)).sub(0.022), px), line(abs(f.y.sub(0.36)).sub(0.022), px)), u = at.mul(16 * PI), w = sin(u.x.add(u.y)).mul(smoothstep(0.03, 0.1, px).oneMinus()); k.assign(a.add(b).mul(0.5)); dark.assign(t.mul(-0.4).add(1).add(w.mul(0.09))); fine.assign(1) })
    .ElseIf(is('scales'), () => { const r = floor(at.y), x = fract(at.x.add(mod(r, 2).mul(0.5))).sub(0.5), y = fract(at.y), d = length(vec2(x.mul(1.9), y.mul(0.94))), on = step(d, 1), x2 = fract(at.x.add(mod(r.add(1), 2).mul(0.5))).sub(0.5), e = mix(length(vec2(x2.mul(1.9), y.add(1).mul(0.94))), d, on), lip = smoothstep(0.62, 0.98, mix(e.sub(0.62), e, on)); dark.assign(mix(1.08, 0.5, mix(smoothstep(0.05, 0.35, y).oneMinus().mul(0.8), lip.mul(0.75), on))); slope.assign(vec2(x.mul(1.4), y.mul(0.8)).mul(on)); k.assign(smoothstep(0.2, 0.9, d).oneMinus().mul(on).mul(0.6)) })
    .ElseIf(is('tiles'), () => { const c = floor(at), f = abs(fract(at).sub(0.5)), a = spot(c), b = spot(c.add(17.3)); slope.assign(vec2(a, b).sub(0.5).mul(0.85)); dark.assign(mix(0.35, 1, smoothstep(0.42, 0.5, max(f.x, f.y)).oneMinus()).mul(a.mul(0.35).add(0.8))); k.assign(b.mul(0.55)) })
    .ElseIf(is('card'), () => { const s = spot(floor(at.mul(vec2(2.2, 7)))), u = at.x.mul(PI * 0.8); dark.assign(sin(u).mul(0.045).add(0.985).sub(step(0.93, s).mul(0.13)).add(step(s, 0.06).mul(0.06))); slope.assign(vec2(cos(u).mul(0.1), 0)) })
    .ElseIf(is('quilt'), () => { const q = vec2(at.x.add(at.y), at.x.sub(at.y)).mul(0.5), f = fract(q).sub(0.5), s = f.mul(2), p = pow(abs(s), vec2(3)).mul(sign(s)); slope.assign(vec2(p.x.add(p.y), p.x.sub(p.y)).mul(0.62)); dark.assign(mix(0.62, 1.03, smoothstep(0.4, 0.5, max(abs(f.x), abs(f.y))).oneMinus())); fine.assign(smoothstep(0.15, 0.5, px).oneMinus()) })
    .ElseIf(is('dots'), () => { const r = floor(at.y), q = vec2(fract(at.x.add(mod(r, 2).mul(0.5))), fract(at.y)).sub(0.5); k.assign(line(length(q).sub(0.27), px)); fine.assign(1) })
    .ElseIf(is('tweed'), () => { const c = floor(at.x), y = fract(at.x), d = mix(y, y.oneMinus(), mod(c, 2)), f = abs(fract(at.y.mul(2).add(d)).sub(0.5)).sub(0.25); k.assign(line(f, px.mul(2)).mul(0.85)); dark.assign(0.97) })
    .ElseIf(is('hazard'), () => { const f = abs(fract(at.x.add(at.y).mul(0.5)).sub(0.5)).sub(0.25); k.assign(line(f, px)); fine.assign(1) })
    .ElseIf(is('stars'), () => { const c = floor(at), a = spot(c), b = spot(c.add(7.7)), q = fract(at).sub(0.5).sub(vec2(a, b).sub(0.5).mul(0.5)), g = q.x.atan(q.y).add(a.mul(6)), n = 2 * PI / 5, w = abs(mod(g.add(n / 2), n).sub(n / 2)), r = length(q), d = r.mul(cos(w.sub(0.94))).sub(b.mul(0.045).add(0.045)); k.assign(line(d, px).mul(step(0.22, a))); fine.assign(1) })
    .ElseIf(is('hide'), () => { const a = at.mul(5.3), b = sin(a.x.add(sin(a.y.mul(1.9)).mul(1.8))), c = sin(a.y.mul(1.6).add(sin(a.x.mul(1.4)).mul(2.1))); dark.assign(b.mul(c).mul(0.09).add(0.97)); slope.assign(vec2(b, c).mul(0.16)) })
    .ElseIf(is('ribs'), () => { const f = fract(at.x), a = step(f, 0.13), b = step(0.5, f).mul(step(f, 0.63)); slope.assign(vec2(a.sub(b).mul(1.5), 0)); dark.assign(step(f, 0.5).mul(-0.13).add(1)); fine.assign(smoothstep(0.1, 0.3, px).oneMinus()) })
  return mix(vec4(0, 1, 0, 0), vec4(0, dark, slope.x, slope.y), fine).add(vec4(k, 0, 0, 0))
})
// `more` for the skin of the robots (engine/robots.js): takes what the skin is, and lays the pattern over it
export function clothing() {
  const pat = varying(attribute('pat', 'vec4')), where = varying(uv())
  return (o, { N }) => {
    const at = where.mul(256).sub(128).toVar(), px = max(fwidth(at.x), fwidth(at.y)).toVar(), w = weave(floor(pat.x.mul(255).add(0.5)).toInt(), at, px).toVar(), P = positionWorld, dx = dFdx(P), dy = dFdy(P), ux = dFdx(at), uy = dFdy(at), turn = sign(ux.x.mul(uy.y).sub(ux.y.mul(uy.x))), t = dx.mul(uy.y).sub(dy.mul(ux.y)).mul(turn), b = dy.mul(ux.x).sub(dx.mul(uy.x)).mul(turn), T = t.div(length(t).max(1e-9)), B = b.div(length(b).max(1e-9)), second = pow(pat.yzw, vec3(2.2)), was = o.albedo, albedo = mix(was, second, w.x).mul(w.y)
    const lean = T.mul(w.z).add(B.mul(w.w)), normal = normalize(N.sub(lean.mul(0.62)))
    return { ...o, albedo, normal, sheen: o.sheen && mix(o.sheen, o.sheen.mul(albedo.div(was.max(0.02)).clamp(0, 2)), 0.7) }
  }
}
