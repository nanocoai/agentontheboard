// SPDX-License-Identifier: Apache-2.0
// The film of the journey, shot by shot. Each one: how long it is; way(story, tall): where the eye is at each of its seconds (tall: an
// upright window); begin and end; run(story, second, real, dt, at): what goes on, at(name, second, deed) does something once.
//   out: from the sea      on: the club is far out already and goes further      calm: for whoever asked for less motion
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { SEA } from './build.js'
import { SPEED } from './drift.js'
import { Rain } from './rain.js'
import { clamp, mix, smooth } from '../play/padel.js'
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { abs, exp, max, min, random, sin } = Math, near = (a, b, k, dt) => a + (b - a) * (1 - exp(-dt * k)), R = (a, b) => a + (b - a) * random()
export const WAYS = { out: ['heart', 'eye', 'sea', 'deck', 'clouds', 'stars', 'there', 'gift', 'back'], on: ['heart', 'eye', 'off', 'stars', 'there', 'gift', 'back'], calm: ['calm'] }
// how far the sea is below the club, second by second after the whale begins to rise
const high = t => { const u = max(0, t - 0.2); return t < 4.4 ? 58 * (u / 4.2) ** 2.3 : 58 + (t - 4.4) * 60 + (t - 4.4) ** 2 * 70 }, own = f => t => ({ own: true, ...f(t) }), far = f => t => ({ own: true, wide: true, ...f(t) }) // wide: a very narrow window sees it with a wider eye
const cap = v => v[0].toUpperCase() + v.slice(1), el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e }
export const SHOTS = {
  // over the heads of the friends, down to the glass. The lamps go out; what shines is the heart, and its gold runs into every vein
  heart: { long: 1.95, glides: true,
    way(q, tall) { const top = tall ? [V(0.2, 9.4, 8.2), V(0.2, -1, 0.6), 60] : [V(0.3, 8.4, 6.2), V(0.3, -1.4, -0.4), 54], f = q.from ?? { at: top[0], to: top[1], fov: top[2] }; return own(q.track([[0, f.at, f.to, f.fov], [0.3, f.at.clone().add(V(0.05, 0.12, -0.1)), f.to, f.fov], [2, ...top]])) },
    begin(q) { const { s } = q, { song, heart, court } = s, o = heart.at.value; s.wantDim = 0.07; s.behind(false); heart.beat(1.7); heart.glad = 1.6; court.answer(o.x, o.z, 2.1, [1, 0.62, 0.22]); song.heart(); song.tick(1); s.cast.gasp(); s.cast.watch = V(0, 0, 0); q.stir = max(q.stir, 0.4); q.wave(2); song.voyage(0) },
    run(q, t, real, dt, at) { const { s } = q, { heart, court, song, whale } = s, o = heart.at.value; if (s.aloft) court.under.value = near(court.under.value, 0.06, 3.2, real); else { s.sea.sea.value = near(s.sea.sea.value, 0.05, 2.5, real); s.waters(near(s.watered ?? 1, 0, 3.2, real)) } at('beat', 0.8, () => { heart.beat(1.8); court.answer(o.x, o.z, 2.3, [1, 0.62, 0.22]); song.heart(); q.wave(2.6) }); at('back', 1.05, () => { if (!s.aloft) { s.lagoon.visible = false; whale.shade.visible = true } song.whale(0.6) }) }
  },
  // it is awake
  eye: { long: 1.45, way: () => own(t => ({ at: V(mix(23.4, 21.6, t / 1.5), mix(-10.2, -10.5, t / 1.5), mix(18.8, 16.8, t / 1.5)), to: V(14.3, -11.2, 12.3), fov: mix(30, 28, t / 1.5) })),
    begin(q) { const { s } = q; s.cast.watch = null; q.lid = 0.5; q.wave(2.8); q.pulse = 1; s.song.whale(1); q.wink = 0.01; s.outside(true); s.behind(true) }, run(q, t, real, dt, at) { q.lid = t < 0.5 ? 0.42 : 0.95; at('wave', 0.55, () => q.wave(2.4)); at('shake', 1.2, () => q.s.song.rumble(5.4, 1)) }
  },
  // out of the sea, seen from the water: the club goes up with all its lamps, and the sea runs off the whale's sides
  sea: { long: 4.4,
    way: (q, tall) => far(t => { const u = clamp(t / 4.4), y = SEA - high(t); return tall ? { at: V(mix(44, 38, u), y + mix(3.2, 2, u), mix(84, 92, u)), to: V(mix(0, 1, u), mix(-6, 0, smooth(0, 0.7, u)) - smooth(0.55, 1, u) * 3, mix(0, 2, u)), fov: mix(56, 53, u) } : { at: V(mix(66, 58, u), y + mix(3.4, 1.9, u), mix(40, 52, u)), to: V(mix(-4, 0, u), mix(-9, -1.5, smooth(0, 0.7, u)) - smooth(0.55, 1, u) * 2, mix(-4, 1, u)), fov: mix(49, 46, u) } }),
    begin(q) { const { s } = q; s.hands.rumble(0.7, 1200); s.home.all('ride') },
    run(q, t, real, dt, at) {
      const { s } = q, { ride, sea, song } = s; s.height(high(t)); sea.sea.value = near(sea.sea.value, 0.5, 2.5, real); sea.edgeOn.value = clamp(1 - s.high / 14); ride.nose = near(ride.nose, 0.24, 0.9, real); ride.swim = near(ride.swim, 0.5, 0.8, real); s.cam.shake = 0; q.stir = near(q.stir, 0.85, 2, real); s.wantDim = t < 0.9 ? 0.07 : 1; q.sound.sea = clamp(1 - s.high / 60); q.sound.wind = clamp((t - 1.5) / 3)
      at('out', 0.25, () => { song.rush(0.55, 5, 160, 1.6); q.ring(0.7); s.cast.cheer(1, 2.4); song.voyage(1) }); at('lamps', 0.9, () => { s.bell.strike(1); q.wave(2.6) }); at('push', 1.0, () => q.slap(1)); if (t > 0.4) q.pour(dt, clamp((5.1 - t) / 2.6)); at('leave', 2.05, () => { q.ring(1.5); song.rush(0.7, 3.4, 1200, 0.2); song.joy(1, true) }); at('wind', 3.7, () => song.rush(0.6, 3.6, 260, 5))
    }
  },
  // on the deck, with everybody: hands up, and the sea falls away
  deck: { long: 1.9,
    way(q, tall) { return own(q.track(tall ? [[0, V(-1.3, 0.8, 16.4), V(-0.4, 1.9, 9), 64], [2, V(-1.2, 0.6, 15.7), V(-0.4, 2.5, 9), 70]] : [[0, V(-2.9, 0.8, 15.5), V(0.1, 1.45, 8), 58], [2, V(-2.3, 0.62, 14.7), V(0.1, 2.1, 8), 66]])) },
    begin(q) { const { s } = q; s.outside(false); s.behind(false, true); s.home.all('ride'); s.cast.cheer(1, 3); s.song.joy(1, true); s.hands.rumble(0.5, 600) },
    run(q, t, real, dt) { const { s } = q; s.height(high(4.4 + t)); s.sky.space.value = 0.5 * smooth(0.6, 1.9, t); for (let i = 0; i < (phone ? 1 : 3); i++) q.spray.puff([R(-26, 26), R(20, 34), R(-34, 12)], [0, R(-60, -44), 0], R(5, 12), [0.34, 0.42, 0.56], 1.3); if (random() < real * 30) s.sparks.put(V(R(-6, 6), R(4, 8), R(2, 13)), [0, R(-26, -16), 0], 0.012, [0.5, 0.75, 0.9], 0.6, 0, 0.1, 0); s.cam.shake = 0.03; s.veil(smooth(1.25, 1.85, t), 'night'); q.sound.wind = 1 }
  },
  // it jumps out of a sea of clouds, and there is the moon
  clouds: { long: 3.0,
    way: (q, tall) => far(t => { const u = clamp(t / 3), l = q.cloud(t); return { at: V(mix(-46, -36, u), l + mix(9, 13, u), mix(74, 82, u)), to: V(mix(4, 6, u), max(l + 6, -13 + 13 * u), -12), fov: tall ? 62 : mix(46, 42, u), roll: 0.03 * sin(t * 1.1) } }),
    begin(q) { const { s } = q, { song, ride } = s; q.place = 'sky'; s.hour = s.sky.hour.value = 2; s.heaven(true); s.waters(0.12); s.whale.shade.visible = false; s.lagoon.visible = true; s.sky.flare.value = 0.35; song.mode = 'sky'; q.stir = 0.9; ride.nose = 0.3; ride.swim = 0.7; s.fish.sky = 1; s.outside(true); s.behind(true, true); q.surf.clear(); q.spray.clear(); s.height(0); q.wave(2.6); song.rush(0.6, 2.8, 500, 3); song.voyage(2) },
    run(q, t, real, dt, at) { const { s } = q, l = q.cloud(t); s.clouds.level.value = l; s.veil(1 - smooth(0, 0.75, t), 'night'); s.sky.flare.value = near(s.sky.flare.value, 1, 0.8, real); s.ride.nose = near(s.ride.nose, -0.02, 0.7, real); q.vapour(dt, l, clamp(1 - abs(l + 14) / 26)); at('sing', 0.9, () => { s.song.whale(1); s.song.wonder(0.8); q.slap(0.01) }) },
    end(q) { q.s.clouds.level.value = -20 }
  },
  // the club is far out already: a beat of the tail, and what lay below it falls back
  off: { long: 3.6,
    way: (q, tall) => far(t => { const u = clamp(t / 3.6), a = u * u; return tall ? { at: V(mix(-22, -18, u), 6 - a * 14, mix(74, 70, u)), to: V(2, 2 + a * 5, -12), fov: 60 } : { at: V(mix(-46, -40, u), mix(5, -9, a), mix(50, 56, u)), to: V(2, mix(0, 4, u), -10), fov: mix(46, 43, u) } }),
    begin(q) { const { s } = q; s.wantDim = 1; q.wave(2.6); s.song.rush(0.6, 3.6, 260, 5); s.song.whale(1); s.song.voyage(2); s.home.all('ride') }, run(q, t, real, dt, at) { const { ride, far, clouds } = q.s, k = (t / 3.6) ** 2.4; ride.nose = near(ride.nose, 0.3, 0.9, real); ride.swim = near(ride.swim, 0.8, 0.9, real); at('push', 0.4, () => q.slap(0.01)); q.fell = 70 * k; clouds.level.value = -20 - q.fell; far.level.value = (q.ground ??= far.level.value) - q.fell; q.sound.wind = clamp(t / 2) }
  },
  // so fast that the stars become lines
  stars: { long: 1.9,
    way: (q, tall) => own(t => { const u = clamp(t / 1.9); return { at: V(mix(5, 1.5, u), mix(15, 11, u), mix(-86, -96, u * u)), to: V(0, mix(-1, 1, u), 30), fov: (tall ? 66 : 52) + 46 * u ** 3, roll: 0.12 * u * u } }),
    begin(q) { const { s } = q; s.outside(true); s.behind(true, true); s.home.all('ride'); s.ride.nose = 0.02; s.ride.swim = 0.9; s.song.ascend(1.9); q.wave(3); q.lightHue = s.sky.lune.value }, run(q, t, real, dt) { const { s } = q, k = smooth(0, 1.1, t); s.rush.set(0.25 + 0.75 * k, dt, [0.55, 0.78, 1.1]); s.clouds.level.value = -20 - 420 * smooth(0, 1.2, t) ** 2; if (s.away) s.far.level.value = (q.ground ??= s.far.level.value) - 70 - 900 * smooth(0, 1.5, t) ** 2; s.drift.speed = SPEED + 420 * k; if (!s.away) s.sky.lune.value = s.sky.power.value = 1 - smooth(0.2, 1, t); s.veil(smooth(1.45, 1.86, t), 'white'); q.sound.wind = 1; s.hands.rumble(0.3, 60) }, end(q) { q.s.rush.set(0, 0); q.s.clouds.level.value = -20; q.s.drift.speed = SPEED; if (q.ground !== undefined) { q.s.far.level.value = q.ground; q.ground = undefined } }
  },
  // silence. There it is
  there: { long: 5.0,
    way: (q, tall) => far(q.track(tall ? [[0, V(-13, 1.5, 88), V(9, 9, -14), 50], [2.6, V(-15, 2.5, 80), V(8, 8, -14), 49], [5.2, V(-17, 4, 70), V(6, 6, -14), 48]] : [[0, V(-39, 1.2, 68), V(4, 5.6, -14), 48], [2.6, V(-35.5, 2.6, 62), V(3.6, 5, -14), 46], [5.2, V(-29, 5, 53), V(3, 4, -14), 45]])),
    begin(q) { const { s } = q; q.toAway(q.base); s.outside(true); s.behind(true, true); s.song.full = 0; q.sound.wind = 0; const way = this.way(q, s.view.camera.aspect < 0.9); s.drift.clear([0.5, 1.8, 3.1, 4.4].map(t => ({ p: way(t).at.clone(), t }))) },
    run(q, t, real, dt, at) { const { s } = q; s.veil(1 - smooth(0.02, 0.9, t), 'white'); at('sing', 0.95, () => { s.song.glory(); s.song.voyage(3); q.wave(2.2) }); q.title(smooth(1.3, 2, t) * (1 - smooth(4.55, 5, t)), smooth(1.3, 2.6, t)); at('whale', 2.4, () => s.song.whale(0.9)); at('wonder', 3.2, () => { s.song.wonder(0.8); s.cast.gasp() }) },
    end(q) { q.s.song.full = 1; q.title(0) }
  },
  // nobody weighs anything, and it rains gold
  gift: { long: 3.9,
    way(q, tall) { const { me } = q.s.home, p = me ? me.at : V(-0.95, 0, 11.55); return own(q.track(tall ? [[0, V(p.x - 0.5, 0.75, p.z + 5.4), V(p.x + 0.9, 2.15, p.z), 58], [4, V(p.x - 0.1, 1.15, p.z + 4.9), V(p.x + 0.7, 1.95, p.z), 56]] : [[0, V(p.x - 2.4, 0.62, p.z + 3.9), V(p.x + 1.25, 2.0, p.z - 1), 50], [4, V(p.x - 1.7, 1.0, p.z + 3.9), V(p.x + 1.2, 1.75, p.z - 1), 47]])) },
    begin(q) { const { s } = q, { home } = s; s.outside(false); s.behind(false, true); s.sky.space.value = 1; (q.rain ??= new Rain(s)).start(q.gift()); home.light = 1; home.all('catch'); home.toward = null; s.cast.cheer(0.8, 4); s.song.joy(0.8, true) },
    run(q, t, real, dt) { const { s } = q; s.cast.float = near(s.cast.float ?? 0, 1, 1.6, real); q.rain.update(dt, !s.song.on && s.input?.by === undefined) }
  },
  // down again, softly, to where one stands
  back: { long: 2.5, glides: true,
    way(q) { const { s } = q, h = s.place.stay('home'), a = q.last ?? h; return own(q.track([[0, a.at.clone(), a.to.clone(), a.fov], [1.1, a.at.clone().lerp(h.at, 0.55).add(V(-0.3, 0.25, 0.5)), a.to.clone().lerp(h.to, 0.5), mix(a.fov, h.fov, 0.5)], [2.5, h.at.clone(), h.to.clone(), h.fov]])) },
    begin(q) { const { s } = q, { home } = s; if (s.away !== q.base || !s.aloft) q.toAway(q.base); s.outside(false); s.behind(false); home.light = 0; if (!q.rain?.on) (q.rain ??= new Rain(s)).start(0); home.all('cheer'); q.remember() },
    run(q, t, real, dt) { const { s } = q; s.cast.float = near(s.cast.float ?? 0, 0, 1.5, real); q.rain.update(dt); q.lens = mix(9, s.place.stay('home').lens, smooth(0, 2, t)) }, end(q) { q.rain.stop(); q.s.cast.float = 0; q.s.home.light = 0; q.s.home.all('greet') }
  },
  // less motion: a cloud goes by, and the club is there
  calm: { long: 3.4, glides: true, way(q) { const h = q.s.place.stay('home'); return own(() => ({ at: h.at.clone(), to: h.to.clone(), fov: h.fov, lens: h.lens })) }, begin(q) { q.s.song.voyage(1) }, run(q, t, real, dt, at) { const { s } = q; s.veil(t < 1.3 ? smooth(0, 1.2, t) : 1 - smooth(1.5, 3.2, t), 'night'); at('sky', 1.3, () => { q.toAway(q.base); q.remember(); s.song.glory() }); q.title(smooth(1.6, 2.2, t) * (1 - smooth(3, 3.4, t)), 1) }, end(q) { q.title(0) } }
}

// what some of them share
export const tricks = {
  // how many coins are mine: whoever had the club open when it went gets the gift
  gift() { const { club } = this.s, v = club.tank.flown?.[0]; return v?.number === this.base && !this.trip?.hand && !v.crew?.includes(club.me) ? 0 : 15 },
  // the name of the place, in big letters. k: how much of it is there; in: how far it has come in
  title(k, come = 1) { const e = this.stop ??= (() => { const d = document.createElement('div'); d.id = 'stop'; d.append(el('i', ''), el('b', '')); document.body.insertBefore(d, document.getElementById('words')); return d })(), n = this.base; if (this.titled !== n && k > 0) { this.titled = n; e.children[0].textContent = `Journey ${n} of the club`; e.children[1].textContent = cap(this.s.far.place.name) } e.style.opacity = k.toFixed(3); e.style.transform = `translateY(${((1 - come) * 34).toFixed(1)}px)`; e.style.visibility = k > 0 ? 'visible' : 'hidden' },
  // where the clouds stand while the whale jumps through them, in metres of the club
  cloud(t) { const u = clamp(t / 3); return mix(30, -52, 1 - (1 - u) ** 2.1) },
  // white steam that the body pulls out of the clouds
  vapour(dt, level, k) { const { ride } = this.s; this.steamed = (this.steamed ?? 0) + dt * (phone ? 14 : 60) * k; while (this.steamed > 1) { this.steamed--; const z = R(-5.6, 5), side = random() < 0.5 ? -1 : 1, q = ride.point(side * R(0.8, 1.7), R(-0.6, 0.6), z, this.q); this.spray.puff([q.x + side * 2, level + R(-1, 4), q.z], [side * R(1, 7), R(3, 15), R(-3, 3)], R(5, 12), [0.34, 0.44, 0.6], R(1.2, 2.4)) } }
}
