// SPDX-License-Identifier: Apache-2.0
// What stands there: the sky and the sea, the court on its deck, the whale under it, lamps, fish, the crowd on the steps. Built once
// behind the curtain; what it looks like at an hour is in airs.js.
import * as T from 'three/webgpu'
import { cameraPosition, dot, mix, normalize, pow, smoothstep, vec2 } from 'three/tsl'
import { uniform } from '../engine/uniform.js'
import { phone } from '../engine/load.js'
import { MIRROR, raise } from '../engine/built.js'
import { FIRES, FLOOD, SEA, build } from './build.js'
import { DUSK, MOON } from './airs.js'
import { Bell } from './bell.js'
import { Cast } from './cast.js'
import { Clouds } from './clouds.js'
import { Coins } from './coins.js'
import { Court } from './court.js'
import { makeCup } from './cup.js'
import { Paper, Sparks } from './feel.js'
import { Heart } from './heart.js'
import { Keepsakes } from './keep.js'
import { Heaven } from './heaven.js'
import { Wisps } from './wisps.js'
import { Coast, Fire, Floats, Haze } from './lamps.js'
import { Drift } from './drift.js'
import { Far } from './far.js'
import { Fish, Jellies, Mantas } from './life.js'
import { Ride } from './ride.js'
import { Rush } from './rush.js'
import { Story } from './story.js'
import { Bolts, Sweep } from './strike.js'
import { Towers } from './towers.js'
import { Twice } from './twice.js'
import { Water } from './water.js'
import { Wild } from './wild.js'
import { Within } from './within.js'
import { TO } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { abs } = Math
export async function stand(s) {
  const { light, scene, picture, whale } = s, r = picture.renderer; s.real = s.dt = 0
  light.lampAt = uniform(V(0, 6, 0)); light.lampHue = uniform(V(0, 0, 0)); light.emberTo = uniform(V(...DUSK).normalize()); light.ember = uniform(V(1.7, 0.72, 0.3))
  // the mist of the great splash (crash.js): how thick, how high the sea stands. Without it the whale would show as black holes in white water.
  light.spray = uniform(V(0, 0, 0)); light.veil = (c, P, far) => { const w = normalize(P.sub(cameraPosition)), mist = light.above.mul(0.62).add(light.ember.mul(pow(dot(w, light.emberTo).clamp(), 6).mul(0.5).add(0.1))), round = vec2(P.x.div(36), P.z.add(1).div(74)).length(), k = light.spray.x.mul(P.y.sub(light.spray.y).max(0).div(-17).exp()).mul(smoothstep(-0.8, 0.3, P.y.sub(light.spray.y))).mul(smoothstep(1.25, 0.6, round)); return mix(mix(c, light.far, smoothstep(light.farRange.x, light.farRange.y, far).mul(0.85)).add(light.inAir(P)), mist, k) }
  light.exposure.value = 1; light.level.value = 0.1; light.far.value.set(0.075, 0.1, 0.18); light.farRange.value.set(60, 700)
  s.sky = new Heaven(light, DUSK, MOON); s.dusk = DUSK; s.hour = s.sky.hour.value = 1.32; scene.add(...s.sky.build(r)); const sea = s.sea = new Water(light, s.sky); s.seaMesh = sea.build(r); scene.add(s.seaMesh); sea.sea.value = 0.34; sea.level.value = SEA; sea.moonlight.value.set(0, 0, 0); s.shore(); s.clouds = new Clouds(light, s.sky).build(r, sea); scene.add(s.clouds.back); s.towers = new Towers(light, s.sky, s.clouds); scene.add(s.towers.build(r)); s.towers.mesh.layers.enable(MIRROR); s.far = new Far(light, s.sky).build(r); s.drift = new Drift(light, s.far).build(); scene.add(s.far.mesh, s.far.dots, s.drift.group); s.high = 0; s.dimmed = 1; s.wantDim = 1
  const house = s.house = await raise(s, 'padel', build, { cell: 1e3, wet: 0.95, few: s.few?.sets }); scene.add(house.group); house.group.traverse(m => { m.castShadow = false }); if (house.mirror) house.mirror.target.samples = 4
  // Twenty-four lamps are one wide, soft light: most of it is in the traced air, only a third comes as a beam that throws
  // shadows. A frame of darkness above lets that beam fall only inside the walls.
  s.roof(); light.sunFrom(FLOOD, [0.6, 0.49, 0.38], 1, [0, 0.6, 0]); light.near.shadow.normalBias = 0.05; light.near.shadow.bias = -0.0016; light.near.shadow.camera.soft = phone
  house.mix('sky', 0.5, [0.86, 0.95, 1.14]); house.mix('lamps', 1); house.mix('flood', 1.05); house.mix('court', 1); const parts = Object.fromEntries(house.made.light.parts.map(p => [p.name, p])), pair = parts.flood.lamps.filter(l => l.at[0] > 0 && abs(l.at[2] - 1.8) < 0.1).map(l => l.at).sort((a, b) => b[0] - a[0])
  s.court = new Court(light, sea, s.sky); scene.add(s.court.build()); s.wall = 1; s.dissolve(); for (const m of s.court.group.children) if (/net|mesh/.test(m.name)) m.layers.enable(MIRROR); s.court.lampsHigh.value.set(pair[0][0], pair[0][1], pair[1][0], pair[1][1])
  // the whale: once in the air, once for the picture of the deep
  Object.assign(whale, { light, sea, heaven: s.sky }).build(); s.ride = new Ride(whale); scene.add(whale.mesh); s.twice = new Twice(r, scene, sea, house.mirror)
  s.fish = new Fish(); s.jellies = new Jellies(); s.jellies.build(); s.lanterns = new Jellies(phone ? 8 : 16); s.lanterns.build(); s.hang(); s.mantas = new Mantas(); s.lagoon = new T.Group(); s.lagoon.add(s.fish.build(), s.mantas.build(), s.jellies.shade); s.lagoon.scale.y = 0.78; s.twice.below.add(s.far.under, s.far.dotsUnder, s.drift.under, s.clouds.mesh, s.lagoon, whale.shade); s.heart = new Heart(s).build(); s.wisps = new Wisps(s).build(); s.within = new Within(s).build()
  s.floats = new Floats(light, sea, s.sky, house.made.floats); s.fire = new Fire(light, sea, FIRES); s.coast = new Coast(light, 560); s.coast.rise.value = SEA
  // the score: a row of glass floats on the far wall, five for each side; one more burns after every point
  s.score = new Floats(light, sea, s.sky, [1, -1].flatMap(side => Array.from({ length: TO }, (_, i) => [side * -(0.85 + i * 0.62), 4.3, -10.09, 0.17, 0])))
  const hazy = []; for (const l of parts.flood.lamps) hazy.push({ at: [l.at[0], l.at[1] + 0.12, l.at[2]], size: 1.5, hue: [1, 0.82, 0.62], strong: 1.1, part: 1 }); for (const [x, y, z, q] of house.made.floats) if (y !== 'sea') hazy.push({ at: [x, y, z], size: 0.35 + q * 3, hue: [1, 0.55, 0.24], strong: 0.55, part: 0 }); for (const [x, z, b] of FIRES) hazy.push({ at: [x, 0.8, z], size: 2.6 * b, hue: [1, 0.42, 0.13], strong: 0.9, part: 2 })
  s.haze = new Haze(light, hazy); s.lanterns.mesh.layers.enable(MIRROR); s.fish.air.layers.enable(MIRROR); scene.add(s.lanterns.mesh, s.fish.air, s.floats.build(), s.score.build(), s.haze.build(), s.fire.build(), s.coast.build()); for (const o of [s.floats, s.score, s.fire, s.haze]) o.mesh.layers.enable(MIRROR)
  s.cast = await new Cast(s.kit).build(scene, r); s.cast.stagehand = s; s.orbs = [0, 1].map(i => s.makeBall(i)); s.sparks = new Sparks(light, sea); s.paper = new Paper(light); scene.add(s.sparks.build(), s.paper.build()); s.sparks.mesh.layers.enable(MIRROR)
  s.sweep = new Sweep(light, sea); s.bolts = new Bolts(light); scene.add(s.sweep.build(s.cast.players), s.bolts.build()); s.sweep.mesh.layers.enable(MIRROR); s.bolts.mesh.layers.enable(MIRROR); s.flash = 0
  s.view.camera.far = 3000; s.view.camera.near = 0.1; picture.glow.value = 0.5; picture.edge.value = 0.42; picture.rich.value = 1.06; picture.focus.value = 13; picture.blur.value = 0.05
  s.kit.screen.value = 0.16; s.time0 = 0; s.heat = 0; s.wantHeat = 0; s.hold = 0; s.lag = { left: 0, k: 1 }; s.slow = 1; s.held = {}; s.idle = 0; s.great = 0; s.cam = { x: 0, z: 0, lean: 0, kick: V(), shake: 0, push: 0, far: 0, pushAt: V(), pushTo: V() }; s.lit = new Float32Array(TO * 2)
  s.bell = new Bell(s).build(); s.keep = new Keepsakes(s).build(); s.rush = new Rush(s).build(); s.coins = new Coins(s); scene.add(s.coins.build())
  s.story = new Story(s); s.outside(false); s.ride.update(0)
  s.story.cup = makeCup(s); s.scene.add(s.story.cup); s.story.cup.position.set(0, 1, 14.6)
  s.wild = new Wild(s).build(); s.cast.fly = (b, p, dt) => s.wild.pose(b, p, dt); s.cast.balls = s.orbs.map(o => o.mesh.position)
}
