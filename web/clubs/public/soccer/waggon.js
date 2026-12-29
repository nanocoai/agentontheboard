// SPDX-License-Identifier: Apache-2.0
// How the tram of the shop is made (tram.js lets it run, goods.js fills its window): a body in cream with a belt in the colour of the
// club, slim posts of gold, a roof with a lantern on it, a striped awning with a row of bulbs, glass, and a shirt of light that turns.
//   x: along the tram, y: up from the walk, z: across, less is nearer to the pitch. It is straight; the ring bends under it by a hand.
import * as T from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, exp, fract, mix, normalize, positionWorld, pow, reflect as bounce, select, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { squash } from '../engine/light.js'
import { phone } from '../engine/load.js'
import { moved, solid } from './wild.js'
const { PI, floor, max, min, round } = Math, V = (x, y, z) => new T.Vector3(x, y, z), n = k => max(4, round(k * (phone ? 0.55 : 1))), between = (a, b, t) => a + (b - a) * t
// half its length and depth; how high the counter, the bar for the hangers and the roof are
export const LONG = 1.52, DEEP = 0.35, SHELF = 0.9, RAIL = 1.99, ROOF = 2.12
export const CREAM = '#f4ecdc', GOLD = ['#eebb57', { metal: 0.85, rough: 0.2, coat: 1 }], WOOD = ['#b57a45', { rough: 0.45, coat: 0.6 }], ENAMEL = { rough: 0.3, coat: 1 }
// ---- shapes. slab: a plate with round corners seen from above, from the height y0 to y1
const outline = (x, z, r) => { const s = new T.Shape(); s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.absarc(x - r, r - z, r, -PI / 2, 0); s.lineTo(x, z - r); s.absarc(x - r, z - r, r, 0, PI / 2); s.lineTo(r - x, z); s.absarc(r - x, z - r, r, PI / 2, PI); s.lineTo(-x, r - z); s.absarc(r - x, r - z, r, PI, PI * 1.5); return s }
const slab = (x, z, r, y0, y1, soft = 0.012) => { const b = min(soft, (y1 - y0) / 2 - 1e-3); return moved(new T.ExtrudeGeometry(outline(x - b, z - b, max(0.004, r - b)), { depth: y1 - y0 - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: phone ? 2 : 4, curveSegments: n(12) }), 0, y0 + b, 0, -PI / 2) }
const rod = (r, ...list) => new T.TubeGeometry(new T.CatmullRomCurve3(list.map(p => V(...p))), 2, r, n(9)), bulb = (r, x, y, z) => moved(new T.SphereGeometry(r, n(14), n(10)), x, y, z), hoop = (r, t, x, y, z, ry = 0) => moved(new T.TorusGeometry(r, t, n(10), n(44)), x, y, z, 0, ry)
// a sheet of cloth with two sides: at(u, v) for u, v from 0 to 1
const cloth = (at, a, b) => { const g = new T.BufferGeometry(), pos = [], idx = [], w = b + 1; for (const back of [0, 1]) { const o = pos.length / 3; for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) pos.push(...at(i / a, j / b)); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const p = o + i * w + j, q = p + w; idx.push(...(back ? [p, p + 1, q, p + 1, q + 1, q] : [p, q, p + 1, p + 1, q, q + 1])) } } g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g }
// hue: the colour of the club's own team; dark: a deeper tone of it, for the awning, which gets a lot of light
function body(hue, dark) {
  const parts = [], put = (g, c, o) => parts.push([g, c, o]), z = DEEP, belt = (y0, y1, out, c, o) => put(slab(LONG + out, z + out, 0.3 + out, y0, y1, 0.006), c, o)
  put(slab(LONG - 0.1, z - 0.05, 0.24, 0.02, 0.2), '#20242c', { rough: 0.5, metal: 0.4 }); put(slab(LONG, z, 0.3, 0.17, SHELF - 0.03, 0.03), CREAM, ENAMEL); belt(0.62, 0.8, 0.006, hue, ENAMEL); belt(0.594, 0.616, 0.012, ...GOLD); belt(0.806, 0.828, 0.012, ...GOLD); put(slab(LONG + 0.035, z + 0.035, 0.33, SHELF - 0.04, SHELF, 0.016), ...WOOD)
  // posts, the bar for the hangers, a step of wood for what stands in the window; the roof, and the lantern on it
  for (const x of [-1, 1]) for (const s of [-1, 1]) put(rod(0.021, [x * (LONG - 0.12), SHELF, s * (z - 0.03)], [x * (LONG - 0.12), ROOF, s * (z - 0.03)]), ...GOLD); for (const x of [-0.5, 0.5]) put(rod(0.014, [x, SHELF, z - 0.03], [x, ROOF, z - 0.03]), ...GOLD); put(rod(0.012, [-LONG + 0.13, RAIL, 0], [LONG - 0.13, RAIL, 0]), ...GOLD); put(slab(LONG - 0.24, 0.1, 0.03, SHELF, SHELF + 0.09, 0.01), ...WOOD)
  put(slab(LONG, z, 0.3, ROOF - 0.03, ROOF + 0.1, 0.01), hue, ENAMEL); put(slab(LONG + 0.05, z + 0.05, 0.34, ROOF + 0.09, ROOF + 0.17, 0.038), CREAM, ENAMEL); put(slab(LONG - 0.42, z - 0.15, 0.17, ROOF + 0.16, ROOF + 0.26, 0.006), '#ffe2b0', { glow: 1.1 }); put(slab(LONG - 0.36, z - 0.1, 0.22, ROOF + 0.255, ROOF + 0.32, 0.03), CREAM, ENAMEL)
  // the awning: stripes, each ends in a round tongue; bulbs along its edge
  const many = 13, wide = (LONG * 2 - 0.1) / many, line = [[-z + 0.02, 0.06], [-z - 0.13, 0.045], [-z - 0.3, -0.03], [-z - 0.42, -0.15], [-z - 0.435, -0.2]]
  for (let i = 0; i < many; i++) put(cloth((u, v) => { const k = v * (line.length - 1), j = min(line.length - 2, floor(k)), [z0, y0] = line[j], [z1, y1] = line[j + 1], round = 1 - (2 * u - 1) ** 2, end = max(0, v - 0.8) / 0.2; return [-LONG + 0.05 + (i + u) * wide, ROOF + between(y0, y1, k - j) + round * (0.012 - 0.05 * end), between(z0, z1, k - j)] }, n(8), n(16)), i % 2 ? '#f6dfb4' : dark, { rough: 0.85 })
  for (let i = 0; i <= many; i++) put(bulb(0.019, -LONG + 0.05 + i * wide, ROOF - 0.155, -z - 0.45), '#ffe9b8', { glow: 2.2 })
  // a lamp at both ends, and the bell
  for (const x of [-1, 1]) { put(hoop(0.085, 0.018, x * (LONG + 0.01), 0.42, 0, PI / 2), ...GOLD); put(bulb(0.076, x * (LONG - 0.012), 0.42, 0), '#fff2cf', { glow: 2 }) } put(moved(new T.LatheGeometry([[0.001, 0.09], [0.035, 0.085], [0.045, 0.05], [0.052, 0.02], [0.07, 0]].map(q => new T.Vector2(...q)), n(24)), LONG - 0.22, ROOF + 0.17, 0), ...GOLD); return solid(parts)
}
// what turns on the roof: a shirt of light in a ring
const SHIRT = [[-0.09, 0.5], [-0.2, 0.46], [-0.46, 0.27], [-0.34, 0.06], [-0.235, 0.13], [-0.235, -0.46], [0.235, -0.46], [0.235, 0.13], [0.34, 0.06], [0.46, 0.27], [0.2, 0.46], [0.09, 0.5], [0, 0.4]]
function sign(hue) { const s = new T.Shape(), k = 0.34; SHIRT.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x * k, y * k)); s.closePath(); return solid([[moved(new T.CylinderGeometry(0.27, 0.27, 0.05, n(56)), 0, 0.34, 0, PI / 2), hue, ENAMEL], [hoop(0.275, 0.026, 0, 0.34, 0), ...GOLD], [rod(0.022, [0, 0, 0], [0, 0.1, 0]), ...GOLD], ...[0, PI].map(turn => [moved(moved(new T.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), 0, 0.34, 0.026), 0, 0, 0, 0, turn), '#fff3da', { glow: 1.25 }])]) }
// both in the colours of a team
export const painted = team => [body(team.hex, '#' + new T.Color(team.deep).lerp(new T.Color(team.hex), 0.4).getHexString()), sign(team.hex)]
// the two rails, all the way round; they lie on the walk and never move
export const rails = r => solid([-0.24, 0.24].map(z => [moved(new T.TorusGeometry(r, 0.016, 5, phone ? 120 : 240), 0, 0, z), '#c9ccd2', { metal: 1, rough: 0.25 }]))
// Glass has no shape of its own: a warm wall of light behind the things, and in front of them what the pane mirrors. lit: how bright
export function panes(lit) {
  const pos = [], at = [], idx = [], X = LONG - 0.12, wall = (z, kind) => { const b = pos.length / 3; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { pos.push(between(-X, X, u), between(SHELF, ROOF - 0.03, v), z); at.push(u, v, kind) } idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3) }
  wall(DEEP - 0.035, 0); wall(-DEEP + 0.03, 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('at', new T.Float32BufferAttribute(at, 3)); g.setIndex(idx)
  const m = new T.NodeMaterial(), q = varying(attribute('at', 'vec3')); Object.assign(m, { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
  m.fragmentNode = Fn(() => {
    const x = q.x.mul(2).sub(1).mul(LONG), y = q.y, pool = exp(pow(abs(fract(x.mul(1.43).add(0.5)).sub(0.5)), 2).mul(-9)), warm = mix(vec3(0.16, 0.055, 0.1), vec3(1.25, 0.72, 0.36), pow(y, 1.6)).mul(pool.mul(0.75).add(0.4)).mul(lit), D = normalize(cameraPosition.sub(positionWorld)), r = bounce(D.negate(), normalize(vec3(positionWorld.xy.negate().mul(0.02), -1)))
    const streak = smoothstep(0.035, 0, abs(fract(x.mul(0.5).add(y.mul(0.32)).add(r.x.mul(0.7)).add(r.y.mul(0.5))).sub(0.5)).sub(0.05)).mul(smoothstep(0, 0.12, y)).mul(smoothstep(1, 0.86, y)); return select(q.z.lessThan(0.5), vec4(squash(warm), 0.93), vec4(vec3(0.62, 0.72, 0.85).mul(streak.mul(0.1).add(0.012)), 0.02))
  })(); const o = new T.Mesh(g, m); o.name = 'panes of the tram'; o.renderOrder = 6; return o
}
