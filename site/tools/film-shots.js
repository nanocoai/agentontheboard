// SPDX-License-Identifier: Apache-2.0
// Runs in the demo while the launch film is taken (site/tools/film.mjs puts it there): the demo stands still (house/?still), and every
// step is made by hand. The clocks, the waiting, the dice and the moves of the page's own panels belong to the film, so the same shot is
// the same film each time, on a slow computer too. What one hears is what the page plays in these seconds: it plays onto a tape.
//   film.take(name, { tall, fps, draft })   → { n: pictures, secs, notes }; for each picture the page calls snap(i), which film.mjs makes
const s = globalThis.game, O = globalThis.demoOffice, { picture, house, eye, people, light, grow, names } = s, G = s.game, { staff } = people, { me } = G
const { min, max, round, floor, abs, sin, cos, tan, exp, log, PI, atan2, hypot, sqrt } = Math, real = setTimeout.bind(window), rest = (ms) => new Promise((r) => real(r, ms)), p0 = performance.now.bind(performance), raf0 = requestAnimationFrame.bind(window)
const turn = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); }), notes = [], T3 = await import('three/webgpu'), V = (x = 0, y = 0, z = 0) => new T3.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, k) => a + (b - a) * k, soft = (t, a = 0, b = 1) => { const k = clamp((t - a) / (b - a)); return k * k * k * (k * (6 * k - 15) + 10); }, ease = (t, a = 0, b = 1) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const { MID, X0, X1, Z0, Z1 } = await import('/world/office/plan.js'), tall = innerHeight > innerWidth, RISE = house.rise;

// ---- time. now: the world's clock. out: the film's (they part where the film leaves something out)
let now = 0, idle = 0, out = 0, rolling = false, shows = true, waiting = []; const later = [], moves = new Map(), draw = picture.render.bind(picture); picture.render = () => { if (shows) draw(); };
function clock() {
  const t0 = Date.now(), t1 = p0(); let n = 20261230, id = 0;
  Date.now = () => t0 + now * 1000; performance.now = () => t1 + now * 1000; Math.random = () => (n = n * 48271 % 2147483647) / 2147483647;
  window.setTimeout = (f, ms = 0, ...a) => { if (!(ms >= 30)) return real(f, ms, ...a); const l = { at: now + idle + ms / 1000, f: () => f(...a) }; later.push(l); return l; };
  const clear = window.clearTimeout.bind(window); window.clearTimeout = (l) => { if (l && typeof l === 'object') { const i = later.indexOf(l); if (i >= 0) later.splice(i, 1); } else clear(l); };
  window.requestAnimationFrame = (f) => { waiting.push([++id, f]); return id; }; window.cancelAnimationFrame = (i) => { waiting = waiting.filter((w) => w[0] !== i); };
}
// what the page moves by itself (el.animate, transitions) goes with the film's clock too
function moved() { for (const a of document.getAnimations()) { if (!moves.has(a)) { a.pause(); moves.set(a, now - (a.currentTime ?? 0) / 1000); } const t = (now - moves.get(a)) * 1000, end = a.effect?.getComputedTiming().endTime ?? 0; if (t >= end && end !== Infinity) { moves.delete(a); a.finish(); } else a.currentTime = t; } }
const due = () => { for (const l of later.filter((l) => l.at <= now + idle)) { const i = later.indexOf(l); if (i >= 0) { later.splice(i, 1); l.f(); } } const w = waiting; waiting = []; for (const [, f] of w) f(performance.now()); };
const each = [], after = []; // what this scene does before and after every step
const step = (dt, input = {}) => { shows = false; try { for (const f of each) f(dt); s.frame(dt, input); for (const f of after) f(dt); } finally { shows = true; } };
let T = 0; // the seconds of the scene that is taken, step by step
async function go(steps, input) { for (let k = 0; k < steps; k++) { now += 1 / 60; if (rolling) T += 1 / 60; due(); await turn(); step(1 / 60, input); moved(); } }
const secs = (t) => go(round(t * 60));
/** Until something real is there (files, shapes): the clocks of the office stand still, and whoever only waits goes on. */
async function hold(is, most = 120) { const t = p0() + most * 1000; while (!is()) { if (p0() > t) throw new Error(`it did not come: ${is}`); idle += 1 / 60; due(); await rest(12); step(0); moved(); } }

// ---- what one hears: the page's own instrument plays onto a tape, at the film's time
let tape = null;
function record(long) {
  const n = s.noise; if (!n) return; const own = window.AudioContext; window.AudioContext = function () { const c = new OfflineAudioContext(2, round(48000 * (long + 3)), 48000); c.resume = () => Promise.resolve(); return c; };
  try { n.ctx = null; n.on = false; n.wake(); } finally { window.AudioContext = own; } n.level = 1.7; n.out.gain.value = 1.7; Object.defineProperty(n, 'now', { get: () => out, configurable: true }); s.muted = false; n.next = 1e9; n.play_ = () => {}; tape = { n, was: true }; hear(false);
}
// (what the film leaves out is not heard either)
function hear(on) { if (tape) tape.n.on = on; }
async function wav() { if (!tape) return null; const b = await tape.n.ctx.startRendering(), [l, r] = [b.getChannelData(0), b.getChannelData(1)], o = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { o[2 * i] = l[i]; o[2 * i + 1] = r[i]; } return new Uint8Array(o.buffer); }

// ---- the picture
let fps = 60, count = 0, every = 1, only = null; // only: just these pictures
async function show() { picture.renderer._nodes?.nodeFrame?.update(); light.near.shadow.needsUpdate = true; const r = globalThis.homes_?.room; if (r) r.draw(); else draw(); await new Promise((r) => raf0(() => r())); }
async function shoot() { await show(); await globalThis.snap(count++); }
/** So many seconds of film. fn(t, dt): before each picture, t from 0. */
async function roll(long, fn, { fast = 1 } = {}) {
  const n = round(long * fps), one = 60 / fps * fast; rolling = true; hear(true);
  for (let i = 0; i < n; i++) { fn?.(i / fps, i); await go(round((i + 1) * one) - round(i * one)); if (only ? only.includes(count) : count % every === 0) await shoot(); else count++; out += 1 / fps; }
  hear(false); rolling = false;
}
const once = () => { const did = new Set(); return (t, at, f) => { if (t >= at - 1e-6 && !did.has(f.toString() + at)) { did.add(f.toString() + at); f(); } }; };

// ---- the eye: { to: [x, y, z], a (from the side), b (from above), high (metres of the picture), wide (at least), lens, at: [x, y] where `to` is in the picture }
let look = null; const own = eye.view.bind(eye);
const view = (q) => { const k = innerWidth / innerHeight, lens = q.lens ?? 20, high = max(q.high, (q.wide ?? 0) / k), r = high / 2 / tan(lens * PI / 360), [u, v] = q.at ?? [0.5, 0.5], x = (0.5 - u) * high * k, y = (v - 0.5) * high, { a, b } = q; return { to: V(q.to[0] + cos(a) * x - sin(a) * sin(b) * y, q.to[1] + cos(b) * y, q.to[2] - sin(a) * x - cos(a) * sin(b) * y), a, b, r, lens, roll: q.roll ?? 0 }; };
eye.view = (mode = eye.mode) => look ? view(typeof look === 'function' ? look(now) : look) : own(mode);
/** From one view to another, straight: the size of things goes evenly, and the place goes with the size (else one flies past everything in the middle of the way). */
const between = (p, q, k) => { const m = (n, d) => mix(p[n] ?? d, q[n] ?? d, k), at = (i) => mix((p.at ?? [0.5, 0.5])[i], (q.at ?? [0.5, 0.5])[i], k), aspect = innerWidth / innerHeight, h = (z) => max(z.high, (z.wide ?? 0) / aspect), a = h(p), b = h(q), high = exp(mix(log(a), log(b), k)), w = abs(a - b) < 0.02 * b ? k : (high - a) / (b - a); return { to: p.to.map((v, i) => mix(v, q.to[i], w)), a: m('a'), b: m('b'), high, lens: exp(mix(log(p.lens ?? 20), log(q.lens ?? 20), k)), at: [at(0), at(1)], roll: m('roll', 0) }; };
/** One calm move between two seconds, slowly in and slowly out. Before and after it the eye never quite stands still: push: so much nearer in a second, turn: so far round. */
const move = (p, q, t0, t1, { push = 0.006, turn = 0.004 } = {}) => (t) => { const v = between(p, q, soft(t, t0, t1)); return { ...v, high: v.high * exp(-push * t), a: v.a + turn * (t - t1) }; };
/** The jolt of something heavy that has just come down, `u` seconds ago: how far the picture moves, in parts of it. */
const jolt = (u, k = 1) => u < 0 || u > 0.9 ? [0, 0] : [0.0045 * k * sin(u * 61) * exp(-u * 7), 0.013 * k * sin(u * 47) * exp(-u * 6.5)];
const shaken = (q, u, k) => { const [x, y] = jolt(u, k), [a, b] = q.at ?? [0.5, 0.5]; return { ...q, at: [a + x, b + y] }; };
/** A way through several views: [[t, view], …], without a stop at those in the middle. */
function path(keys) {
  const pick = (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; return i; }, aspect = innerWidth / innerHeight, L = keys.map(([t, q]) => ({ t, v: [...q.to, q.a, q.b, log(max(q.high, (q.wide ?? 0) / aspect)), log(q.lens ?? 20), ...(q.at ?? [0.5, 0.5]), q.roll ?? 0] })), slope = (i, j) => i === 0 || i === L.length - 1 ? 0 : (L[i + 1].v[j] - L[i - 1].v[j]) / (L[i + 1].t - L[i - 1].t);
  return (t) => { t = clamp(t, L[0].t, L.at(-1).t); const i = pick(t), p = L[i], q = L[i + 1], d = q.t - p.t, u = (t - p.t) / d, v = p.v.map((a, j) => { const b = q.v[j], m0 = slope(i, j) * d, m1 = slope(i + 1, j) * d; const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b + (u3 - u2) * m1; }); return { to: v.slice(0, 3), a: v[3], b: v[4], high: exp(v[5]), lens: exp(v[6]), at: [v[7], v[8]], roll: v[9] }; };
}

// ---- people and places
const who = (id) => staff.by.get(id), place = (f) => house.byFloor[f][0];
function there(p, to) { staff.aim(p, true); if (to !== undefined) p.turn = p.face = to; p.robot?.place(p.at.x, p.at.z, p.turn, p.at.y); p.robot?.play(p.clip, { speed: p.speed, again: true, fade: 0 }); }
/** Somebody stands at x, z of a floor and looks at a point there. */
function stands(id, f, x, z, [ax, az], clip = 'idle', mood = 'happy', speed_ = 1) { const p = who(id), to = atan2(ax - x, az - z); p.visit = { key: `film ${id} ${x} ${z} ${clip}`, place: place(f), x, z: z + MID, turn: to, clip, speed: speed_, mood }; there(p, to); p.robot?.feel(mood, 60); return p; }
/** Nobody has a sign but those in `who` (and with `words` what they say and earn rises over them). near: with the line of what they do. */
const signs = { who: [], words: false, more: [] };
const quiet = ({ words = false, who: l = [], near = 1 } = {}) => {
  Object.assign(signs, { words, who: l }); if (signs.on) return; signs.on = true;
  // (nobody goes up a level in the film: neither the words nor the fanfare)
  { const { noise } = s, say = names.say.bind(names), fan = noise.fanfare?.bind(noise); let skip = false; names.say = (q, text, ...r) => { if (/^Level \d/.test(text)) { skip = true; return; } return say(q, text, ...r); }; if (fan) noise.fanfare = (...r) => { if (skip) skip = false; else fan(...r); }; } names.want = () => signs.who.map((id) => staff.by.get(id)).filter(Boolean); const put = names.labels.put.bind(names.labels), up = names.labels.update.bind(names.labels), of = new Map();
  names.labels.put = (o) => { if (signs.free || (o.key.startsWith('s ') ? signs.words : signs.who.length)) put(o); }; names.labels.update = (camera) => { for (const f of signs.more) f(put); up(camera); }; Object.defineProperty(eye, 'in', { get: () => near, set() {}, configurable: true });
};
/** The whole house from outside, with everything that lives in its halls: the neon, the screens, the water. */
async function outside() { G.whole(true); const l = s.plan.floors.filter((q) => q.kind === 'hall'); for (let i = 0; i < 400 && !l.every((q) => s.halls?.on(q.f)); i++) { await go(2); await rest(20); } if (!l.every((q) => s.halls?.on(q.f))) throw new Error('a hall did not come'); }
/** The fine shapes of a floor, whatever the eye does. */
async function fine(...floors) { for (const f of floors) await house.fetch(f); Object.defineProperty(house, 'close', { get: () => floors, set() {}, configurable: true }); for (let i = 0; i < 400 && !(s.items.here && s.items.grow.value >= 1); i++) { await go(2); await rest(15); } }
const css = (text) => { const e = document.createElement('style'); e.textContent = text; document.head.append(e); return e; };
// nothing of the page lies over the picture but what the film wants to show
const bare = (more = '') => css(`#floors, #madeup, #first, .first, #hint, #nub, .hud .front, .hud .left, .hud .middle, .hud .low, .hud .dock, .toasts, .news, .feed, .sign, #curtain, .flights-list, .ladder, .fx > .fly:not(.plank), .fx > .rise:not(.plank) { display: none !important } * { cursor: none !important } ${more}`);

const B = 0.6, SCENES = {}; // B: a beat of the film, in seconds. What comes down comes down on one
globalThis.film = {
  async take(name, o = {}) {
    notes.length = 0; O.calm = true; /* (no story and no life of its own: the film says what happens) */ fps = o.fps ?? 60; every = o.every ?? 1; only = o.at?.map((t) => round(t * fps)) ?? null; count = 0; out = 0; T = 0; picture.want = 'fine'; picture.share = 1; picture.size(); clock(); if (o.sound) record(o.long ?? 20);
    // (a number that rises out of something the film hides comes up in the corner of the window)
    after.push(() => { for (const e of document.querySelectorAll('.fx > .rise')) { const r = e.getBoundingClientRect(); if (r.left + r.width / 2 < 40) e.remove(); } });
    await SCENES[name](o); return { n: count, secs: count / fps, notes: [...notes] };
  },
  sound: wav, SCENES, s, go, secs, hold, roll, view, path, look: (q) => { look = q; }, who, stands, there, notes, fine, quiet, bare, each, rest, show, clock, path, css
};

/** Everybody whom one sees from these views has their clothes on: they are sewn when somebody looks, one after the other. far: from so many metres away */
async function dressed(views = [look], far = 75) {
  const was = look, { wear } = s; wear.far = far; for (const v of views) { look = v; for (let i = 0, still = 0; i < 6000 && still < 6; i++) { await go(1); await rest(6); const o = wear.outfits; still = o === null || o && !(o.can && !o.jobs.size && !o.want.size) ? 0 : still + 1; } } look = was; const o = wear.outfits; if (o) notes.push(`${o.made.size} costumes`);
}
/** The floor on the hook has its lamps on, and what lives in it is there already: the words in light, the screens. */
async function awake(id) { grow.floor.lamps = () => {}; const q = grow.floor.floor, { Hall } = await import(`/world/house/hall/${id}.js`), g = new T3.Group(), hall = Object.assign(new Hall(s, q, g), { q, group: g }), list = []; g.position.y = q.f * RISE; g.traverse((o) => { if (o.isMesh) list.push(o); }); grow.floor.group.add(g); await until(house.prepare(list)); return hall; }
/** While the crane works the page lets the halls of the house rest. Not here: the neon stays on, and the water moves. */
function stay(dt) { if (grow.film) for (const h of s.halls?.all.values() ?? []) { h.group.visible = true; h.update(dt, s.camera); } }
// ---- the page's own show with the crane, by the film's clock
/** keys: [a second of the film, that of the show]. Evenly from one to the next, never back: fast where nothing happens, as it is where the floor comes down. */
function times(keys) {
  const slope = keys.map((k, i) => i === 0 || i === keys.length - 1 ? 1 : (() => { const a = (k[1] - keys[i - 1][1]) / (k[0] - keys[i - 1][0]), b = (keys[i + 1][1] - k[1]) / (keys[i + 1][0] - k[0]); return 2 * a * b / (a + b); })());
  return (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [a, b] = [keys[i], keys[i + 1]], d = b[0] - a[0], u = clamp((t - a[0]) / d), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * slope[i] * d + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * slope[i + 1] * d; };
}
/** From now on the show is where at(T) says. */
function runs(at) { let was = at(T); each.push((dt) => { if (!grow.film) return; const x = at(T); grow.quietly = x - was > 0.2; was = x; grow.at = x - dt; }); after.push(() => { grow.quietly = false; }); }
/** The show's own eye jumps when it begins with another view. Here it goes there, in so many seconds: { shot: seconds }. The last one goes to the whole house. */
async function glides(long) {
  const { between: from_to } = await import('/world/house/eye.js'), own = grow.look.bind(grow); let shot_ = null, from = null, t1 = 0;
  grow.look = (shot, t, fresh) => { if (shot !== shot_) { from = shot_ && long[shot] ? eye.reel : null; t1 = T; shot_ = shot; } own(shot, t, fresh); if (!from) return; let to = eye.reel; if (shot === 'light') { to = { ...eye.view('house') }; to.to = to.to.clone(); if (!tall) to.to.y += RISE; /* (the trees on the roof are in the picture, too) */ } eye.reel = from_to(from, to, soft(T, t1, t1 + long[shot])); };
}
async function show_(what, from, at, { high = 1 } = {}) {
  const { office } = s, tell = office.tell.bind(office); office.tell = (x, ...l) => x === 'built' ? undefined : tell(x, ...l); /* (no card about it afterwards) */ await until(grow.prepare(what)); grow.rally = () => {}; /* (they go on working) */
  if (!grow.set || !grow.begin(from)) throw new Error('the crane did not come'); document.body.classList.remove('film'); const hops = grow.hops.bind(grow); grow.hops = () => { hops(); if (grow.high) for (const p of people.all) p.up *= high; };
  // its lamps stay on, and what lives in it is there already: the words in light, the screens
  const hall = await awake(what.hall);
  runs(at); after.push((dt) => { if (!grow.film) return; hall.update(dt, s.camera); stay(dt); });
}

// ---- 1. A floor hangs from the crane and comes down on the house. Then down to a desk at which an agent works
const HOUSE = { a: 0.27, b: 0.2, lens: 9 };
const bar = (n) => { const f = O.flight; f.fuel = f.goal - n; O.tell(['flight']); };
// (the bar comes in only when somebody has earned something: until then the picture is the house alone)
const site = () => document.querySelector('.hud .right');
SCENES.open = async () => {
  const BUMP = 2 * B, D = staff.desk('ticket'), f = 4, X = D.spot.x, Y = f * RISE, Z = D.spot.z - MID, top = house.n * RISE;
  bare('.build-log { display: none !important } .hud .right { transition: transform .7s cubic-bezier(.3,1.4,.5,1), opacity .4s } .hud .right.out { transform: translateY(-90px); opacity: 0 } body.film-no-bar .fx { opacity: 0 }'); document.body.classList.add('film-no-bar'); quiet({ words: true }); look = null; await outside(); bar(64); await fine(f); site().classList.add('out');
  const start = tall ? { to: [2.5, top - 1, 1], ...HOUSE, high: 60, wide: 34, at: [0.5, 0.67] } : { to: [2.5, top - 2, 1], ...HOUSE, high: 38, at: [0.72, 0.5] };
  const end = tall ? { to: [X + 0.2, Y + 1.2, Z], a: 0.42, b: 0.16, high: 5.4, lens: 22, at: [0.5, 0.6] } : { to: [X + 0.2, Y + 1.2, Z], a: 0.42, b: 0.16, high: 3.6, lens: 22, at: [0.62, 0.6] };
  // the show's clock: it hangs and sinks a little; it falls (so far over its place: the same sums as in house/grow.js); one edge is down, and the other one slams
  const FALLS = BUMP - 0.5, EDGE = BUMP - 0.11, over = (x) => 3.3 * (1 - ease(x, 4.7, 6.7)) + 3 * (1 - soft(x, 6.6, 7.35)), hangs = (t) => 5.95 + 0.4 * t / FALLS, from = over(hangs(FALLS)), when = (h) => { let a = 5.9, b = 7.36; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (over(c) > h) a = c; else b = c; } return (a + b) / 2; };
  const shows_ = (t) => t < FALLS ? hangs(t) : t < EDGE ? when(from * (1 - ((t - FALLS) / (EDGE - FALLS)) ** 2)) : min(15.8, 9 + t - EDGE);
  const way = move(start, end, 3.2 * B, 9.8 * B); look = way(0); await dressed([way(13 * B), way(8 * B), way(6 * B), way(0)], 300); await secs(1.2); await show_({ n: 2, hall: 'arcade' }, shows_(0), shows_, { high: 4 });
  const at = once(), done = (id, title) => () => O.done('merged', id, { work: { at: 'web', title } });
  await roll(13 * B, (t) => { look = shaken(way(t), t - BUMP, 1.7); at(t, BUMP, () => grow.dust.ring({ x: 2.5, z: 1.5, w: 26, d: 18, y: top - 0.3 }, 1.5, 80)); at(t, 0.05, done('kai', 'a')); at(t, 0.4, done('vera', 'b')); at(t, 0.75, done('juno', 'c')); at(t, 4.6, () => { grow.end(); signs.who = ['ticket']; }); at(t, 8.6 * B, () => site().classList.remove('out')); at(t, 9.95 * B, () => document.body.classList.remove('film-no-bar')); at(t, 10 * B, done('ticket', 'e')); at(t, 11.5 * B, done('ticket', 'f')); });
};

// ---- 2. A container of one's own: nearly nothing in it, and then more and more
const HOME = '.r-top, .r-back, .r-bar, .r-shelf, .r-tool, .r-buy, .r-spot, .hud, .tip, .toast, .toasts, .moment, .fx { display: none !important } .r-say { font-size: 21px !important; max-width: 420px !important; padding: 9px 17px 11px !important; border-radius: 19px 19px 19px 5px !important }';
const roomEye = (room, q) => { const { view: v, camera } = room; const f = () => { const w = view(q(T)), { a, b, r } = w; camera.fov = w.lens; camera.aspect = innerWidth / innerHeight; camera.view = null; camera.position.set(w.to.x + sin(a) * cos(b) * r, w.to.y + sin(b) * r, w.to.z + cos(a) * cos(b) * r); camera.up.set(0, 1, 0); camera.lookAt(w.to); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); v.is.far = r; v.is.a = a; v.is.b = b; v.a = a; v.b = b; }; v.update = f; v.cut = f; v.put = f; f(); };
/** Until this is over: the film's time goes on, and so does the real one (something loads). */
async function until(job, most = 120) { let over = false, bad = null, got; Promise.resolve(job).then((v) => { over = true; got = v; }, (e) => { over = true; bad = e; }); const t = p0() + most * 1000; while (!over) { if (p0() > t) throw new Error('it did not end'); await go(2); await rest(6); } if (bad) throw bad; return got; }
/** Something falls from above and lands at the second `at` of the scene, with all of its weight. */
const FALL = 0.62;
function falls(room, id, q, { heavy = 1, done = null } = {}) {
  const from = 13 * FALL * FALL, p = room.bring(id, q); p.at[1] = from; p.air = true; room.play.run(p, FALL, (k) => { p.at[1] = from - from * k * k; }, { key: 'fall', done: () => { p.at[1] = 0; p.air = false; room.play.sound('put', p, 0.35 + 0.65 * heavy); room.play.squash(p, 0.12 + 0.12 * heavy, 0.6); room.dust(p, 0.5 + 0.8 * heavy); room.settle(); room.play.wave?.(p, 0.16 * heavy); landed.push(T); done?.(p); } }); return p;
}
const landed = [];
SCENES.room = async () => {
  bare(HOME); const S = s.office.screens; await s.link.act('buy_home', { size: 'container' }); await secs(0.3); const { enter } = await import('/world/screens/home.js'); await until(enter(S, 'you', {})); const { ui } = S, { homes } = ui, { room } = homes, { me } = room; globalThis.homes_ = homes; await until(room.light.first); await until((await import('/world/home/things.js')).fetchAll(['duck-xl', 'mug-tub', 'pizza-table', 'enter']));
  const box = room.many.all.find((p) => p.id === 'box-desk'); homes.use(box); await secs(4); const near = tall ? { to: [4.0, 0.95, 2.6], a: 0.5, b: 0.3, high: 7.2, lens: 24, at: [0.5, 0.6] } : { to: [4.0, 0.95, 2.6], a: 0.5, b: 0.32, high: 4.7, lens: 24, at: [0.56, 0.53] }, far = tall ? { to: [4.2, 1.1, 3.0], a: 0.5, b: 0.42, high: 11.4, lens: 24, at: [0.5, 0.6] } : { to: [4.0, 1.2, 3.0], a: 0.52, b: 0.4, high: 6.6, lens: 24, at: [0.54, 0.52] };
  const way = move(near, far, 3 * B, 7 * B, { push: 0, turn: 0 }); landed.length = 0; roomEye(room, (t) => landed.reduce((q, l) => shaken(q, t - l, 0.6), way(t))); await until(ui.shutDoors()); ui.doorLine.textContent = 'Waking up the duck…'; await secs(0.2); homes.ui.say(me, ' ', 0.01); const at = once(), feels = (m, x) => () => { me.feel(m, x); me.robot?.hop?.(0.5); };
  await roll(9 * B, (t) => { at(t, 1.35 * B, () => ui.openDoors()); at(t, 2.4 * B, () => { homes.ui.say(me, 'It is not much. But it runs.', 1.6); me.feel('proud', 2.2); });
    at(t, 5 * B - FALL, () => falls(room, 'duck-xl', [6, 6, 1], { done: feels('surprised', 1.2) })); at(t, 6 * B - FALL, () => falls(room, 'mug-tub', [26, 7, 0], { done: feels('surprised', 0.8) })); at(t, 7 * B - FALL, () => falls(room, 'pizza-table', [10, 17, 0], { heavy: 0.8, done: feels('joy', 3) })); at(t, 8 * B - FALL, () => falls(room, 'enter', [27, 17, 1], { heavy: 0.6, done: feels('joy', 3) })); });
};
// everybody in what they have bought
SCENES.party = async () => {
  bare(HOME); const m = await import('/home/cards-page.js'); await until(m.party({ hour: 'day' })); const { room, play } = globalThis.still; globalThis.homes_ = { room }; await until(room.light.first); for (let i = 0; i < 60; i++) { await go(10); await rest(40); }
  const a = tall ? { to: [4.25, 1.0, 3.2], a: 0.54, b: 0.4, high: 10.6, lens: 24, at: [0.5, 0.52] } : { to: [3.9, 1.15, 3.1], a: 0.54, b: 0.36, high: 6.2, lens: 24 }, way = move(a, { ...a, a: 0.44, b: a.b - 0.03, high: a.high * 0.88 }, -0.6, 4 * B + 0.6, { push: 0, turn: 0 }); roomEye(room, way); play(); await secs(3.6); await roll(4 * B);
};

// ---- 3. The bar is full: Build, a floor, the log, the crane
// a hand, as large as in a cartoon
const HAND = '<svg viewBox="0 0 64 72" width="58" height="65"><path d="M23 6c3.6 0 6 2.6 6 6v17l3-.4c3-.4 5.400 1.200 6 3.600 1.200-.6 5.400-1 6.800 2.700 2.600-1.100 7.200.1 7.200 5.300v11C52 62 45 69 34.500 69c-8.500 0-13.200-3.200-17.500-9.500L6.800 45.200c-1.900-2.900-1-6 1.300-7.500 2.400-1.500 5.500-.9 7.400 1.300L17 40.700V12c0-3.400 2.400-6 6-6z" fill="#fffaf2" stroke="#33261b" stroke-width="3.400" stroke-linejoin="round"/><path d="M29.500 30v11M38 33v9M45 36v7" stroke="#33261b" stroke-width="2.600" stroke-linecap="round" fill="none"/></svg>';
function hand() { const e = document.createElement('div'); e.innerHTML = HAND; e.style.cssText = 'position:fixed;left:0;top:0;z-index:999;pointer-events:none;filter:drop-shadow(0 6px 6px rgba(50,30,10,.35));transform-origin:36% 10%'; document.body.append(e); const o = { x: innerWidth * 0.62, y: innerHeight * 1.15, press: 0, set() { e.style.transform = `translate(${o.x - 21}px, ${o.y - 7}px) rotate(${-8 + 4 * o.press}deg) scale(${1 - 0.16 * o.press})`; }, free: () => e.remove() }; o.set(); return o; }
const centre = (e, x = 0.5, y = 0.6) => { const b = e.getBoundingClientRect(); return [b.x + b.width * x, b.y + b.height * y]; };
/** The hand goes to a place between two seconds and presses there. */
const reach = (h, t, from, to, [x, y]) => { const k = soft(t, from, to), a = h.from ??= [h.x, h.y]; h.x = mix(a[0], x, k); h.y = mix(a[1], y, k) - 30 * sin(k * PI); h.press = ease(t, to, to + 0.09) * (1 - ease(t, to + 0.14, to + 0.26)); h.set(); };
SCENES.build = async () => {
  bare(`.build-log .window { zoom: ${tall ? 1.3 : 1.4}; left: ${tall ? 50 : 28}% !important; } .build-log.big .window { zoom: 1; left: calc(2.6vw + 0px) !important; font-size: ${tall ? 17 : 17}px !important; max-width: 30vw !important } .upright .build-log.big .window { left: 50% !important; bottom: 118px !important; max-width: none !important; width: 412px; font-size: 21px !important } .site { zoom: 1.4 } body.film-done .sides { display: none !important } body.film-cab .build-log, body.film-pressed .fx { visibility: hidden }`);
  let t1 = null; Object.defineProperty(s.together, 'log', { get: () => { const g = s.together.going; return !g ? [] : grow.film ? g.film : t1 === null ? [] : g.log.filter((l) => l[0] <= (T - t1) / 1.25).map((l) => l[1]); } });
  quiet({ words: true }); look = null; await outside(); bar(9); O.countdown = 2; const top = house.n * RISE; await secs(1.5);
  const a = tall ? { to: [2.5, top - 1, 1], ...HOUSE, high: 60, wide: 34, at: [0.5, 0.6] } : { to: [2.5, top - 1, 1], ...HOUSE, high: 40, at: [0.7, 0.55] }, eyes = move(a, { ...a, high: a.high * 0.92 }, -1, 9 * B + 1, { push: 0, turn: 0 }); look = eyes(0); const at = once(), h = hand(), q = (x) => document.querySelector(x), card = () => [...document.querySelectorAll('.halls .hall')].find((e) => /Cinema/.test(e.textContent)); let press = null, there_ = null;
  await roll(5 * B, (t) => { look = eyes(t); at(t, 0, () => O.done('merged', 'juno', { work: { at: 'web', title: 'x' } })); at(t, 0.3, () => O.done('merged', 'kai', { work: { at: 'web', title: 'y' } }));
    if (t < 2.75 * B) { press ??= centre(q('.site')); reach(h, t, 0.35, 2.3 * B, press); at(t, 2.5 * B, () => { q('.site').click(); document.body.classList.add('film-pressed'); }); } else if (card()) { if (!there_) { h.from = null; there_ = centre(card(), 0.5, 0.86); } reach(h, t, 2.8 * B, 4.1 * B, there_); if (t < 3.6 * B) document.activeElement?.blur?.(); else at(t, 3.6 * B, () => card().focus({ focusVisible: true })); /* (the ring is where the hand is) */ at(t, 4.35 * B, () => { card().click(); document.body.classList.add('film-done'); }); }
    if (t > 4.6 * B) { h.y += 26; h.set(); } });
  h.free(); for (let i = 0; i < 1500 && !(grow.set && s.together.going); i++) { await go(1); await rest(10); if (s.together.going && s.together.left < 1.2 && !grow.set) s.together.going.at += 1000 / 60; }
  // the log: what it writes in some seconds, here in one and a half, and then one can read it
  const g = s.together.going; t1 = T; g.at = s.link.now + 3 * B * 1000 + 700; await secs(0.45); const { office } = s, tell = office.tell.bind(office); office.tell = (x, ...l) => x === 'built' ? undefined : tell(x, ...l); await roll(3 * B, (t) => { look = eyes(5 * B + t); });
  // the crane, its best seconds, with its own eye. Between them the show goes on where nobody looks
  look = null; const frame = grow.frame.bind(grow); if (!tall) grow.frame = (lo, hi, w, o = {}) => frame(lo, hi, w, { ...o, left: (o.left ?? 0.26) + 0.06 }); for (let i = 0; i < 600 && !grow.film; i++) await go(1); if (!grow.film) throw new Error('the crane did not come');
  const cinema = await awake('cinema'); after.push((dt) => { if (grow.film) { cinema.update(dt, s.camera); stay(dt); } });
  const to = async (x) => { while (grow.film && grow.at < x) await go(1); }; for (const [x, long] of [[1.4, 4 * B], [4.95, 1.5 * B]]) { await to(x); document.body.classList.toggle('film-cab', x > 4.7); await roll(long); }
  // from the kick on in one piece: once the floor lies the show runs faster, but nothing of it is left out, and its eye goes where it would jump
  const down = 9.1 - 2.5 * B; await to(down); document.body.classList.remove('film-cab'); await glides({ lid: 0.9, light: 1.85 }); const t0 = T, at_ = times([[0, down], [1.6, down + 1.6], [1.9, down + 1.9], [8.5 * B, 14.9]]); runs((t) => at_(t - t0)); await roll(8.5 * B);
};

// ---- 4. The floors in use
/** Somebody goes along a line of [x, y, z, metres a second] on a floor, from the second `from` of the scene. */
function rides(p, f, line, from = 0) {
  const at_ = [0]; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]]; at_.push(at_.at(-1) + hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / ((a[3] + b[3]) / 2)); } const y0 = f * RISE;
  const put = (t) => { let i = 0; while (i < line.length - 2 && t > at_[i + 1]) i++; const a = line[i], b = line[i + 1], k = clamp((t - at_[i]) / (at_[i + 1] - at_[i])), q = [0, 1, 2].map((n) => mix(a[n], b[n], k)); p.at.set(q[0], y0 + q[1], q[2]); const to = atan2(b[0] - a[0], b[2] - a[2]), d = atan2(sin(to - p.turn), cos(to - p.turn)); p.turn += d * 0.16; p.robot?.place(p.at.x, p.at.z, p.turn, p.at.y); }; p.turn = PI / 2; put(0);
  return Object.assign((t) => put(max(0, t - from)), { long: at_.at(-1), marks: at_ });
}
const hallOf = (id) => [...s.halls.all.values()].find((h) => h.q.hall === id);
/** Into a hall: the eye of its floor, its fine shapes, and what moves in it. */
async function into(id) { const f = s.plan.floors.findIndex((q) => q.hall === id); await fine(f); G.mode = 'me'; me.at(0, 9, 5); eye.go('floor', { floor: f, now: true }); await secs(0.5); for (let i = 0; i < 400 && !hallOf(id); i++) { await go(2); await rest(20); } if (!hallOf(id)) throw new Error(`${id} did not come`); return { f, y: f * RISE, P: place(f), h: hallOf(id) }; }
/** Only these people are on a floor, in every take the same. Whoever else comes there for a break is on another floor: two would sit in one seat, and swim to one place. */
function nobodyElse(f, mine) { let n = 0; const all = () => { for (const q of people.all) if (!q.you && q.floor === f && !mine.has(q)) { q.visit = { key: 'film elsewhere', place: place(0), x: 1 + n++ % 9, z: -5 + MID, turn: 0, clip: 'idle', speed: 1, mood: 'happy' }; there(q, 0); } }; all(); each.push(all); }
SCENES.pool = async () => {
  bare('.hud .right { display: none }'); quiet(); look = null; const { f, y, P, h } = await into('pool'), { HALLS } = await import('/world/house/halls.js'), duck = h.floats[0], SPLASH = 2.4 * B;
  const a = tall ? { to: [6.3, y + 1.4, 4.9], a: 1.12, b: 0.3, high: 11.6, lens: 24 } : { to: [7.0, y + 2.0, 1.9], a: 0.36, b: 0.28, high: 9.3, lens: 24 }, way = move(a, { ...a, to: tall ? [6.8, y + 1.2, 5.0] : [7.15, y + 1.8, 2.5], high: a.high * (tall ? 0.86 : 0.91) }, -0.5, 4 * B + 0.5, { push: 0, turn: -0.02 }); look = way(0);
  const p = who('finn'), i = staff.spots(P).findIndex((q) => q.what === 'float'); p.visit = { key: 'film pool', place: P, i, clip: 'sit', speed: 0.8, mood: 'joy' }; there(p); const line = HALLS.pool.tail(6.4, 6.0).line, wet = line.findIndex((q) => q[1] < 1), go_ = rides(p, f, line, 0); let from = 0; from = SPLASH - go_.marks[wet];
  const r = who('alma'); r.visit = { key: 'film duck', place: P, x: 0, z: MID, turn: 0, clip: 'sit', speed: 0.6, mood: 'content' }; there(r, 0);
  const cast = { abel: 15, lena: 2, rio: 21, hugo: 10, ...(!tall && { luca: 17, wren: 18 }) }, mine = new Set([p, r]);
  for (const [id, k] of Object.entries(cast)) { const q = who(id); mine.add(q); q.visit = { key: `film pool ${k}`, place: P, i: k, clip: staff.spots(P)[k].clip ?? 'idle', speed: 0.8, mood: 'joy' }; there(q); }
  nobodyElse(f, mine);
  if (tall) { const q = who('abel'); each.push(() => { q.at.x = 10.1; q.at.z = 7.8; q.turn = q.face = 1.6; q.robot?.place(q.at.x, q.at.z, q.turn, q.at.y); }); } // (in front, with the face to us)
  each.push(() => go_(max(0, T - from))); each.push(() => { const { x, z, m } = duck; r.at.set(x + 0.06, y + m.position.y + 0.62, z); r.turn = r.face = m.rotation.y + 0.5; r.robot?.place(r.at.x, r.at.z, r.turn, r.at.y); }); notes.push(`slide ${go_.long.toFixed(1)}, water after ${go_.marks[wet].toFixed(1)}`); await dressed(); await secs(2.5); const at = once();
  await roll(4 * B, (t) => { look = way(t); at(t, SPLASH, () => { h.splash(p.at.x, p.at.z, 1.3); const o = { at: { x: p.at.x, y: y + 0.1, z: p.at.z, floor: y - 0.1 }, kind: 'spark', colours: ['#ffffff', '#e4fbff', '#a9ecf7'], fall: 9.8, drag: 0.3 }; s.bits.burst({ ...o, n: 90, fast: 3.4, up: 5.6, wide: 1.1, long: 1.3, size: 0.12 }); s.bits.burst({ ...o, n: 40, fast: 1.3, up: 8, wide: 0.6, long: 1.6, size: 0.16 }); }); });
};
SCENES.cinema = async () => {
  bare('.hud .right { display: none }'); quiet(); look = null; const { f, y, P, h } = await into('cinema'), mine = new Set(), l = staff.spots(P).map((q, i) => [q, i]).filter(([q]) => q.what === 'film');
  ['ben', 'dora', 'juno', 'cleo', 'kai', 'gia', 'finn', 'uma', 'vera', 'eve', 'tess', 'ravi', 'pia', 'otis', 'noor', 'ivy'].forEach((id, k) => { const p = who(id), i = l[[9, 10, 12, 14, 18, 19, 21, 22, 11, 13, 20, 16, 1, 3, 4, 6][k]]?.[1]; if (i === undefined) return; mine.add(p); p.visit = { key: `film seat ${i}`, place: P, i, clip: 'sit', speed: 0.7, mood: 'joy' }; there(p); }); nobodyElse(f, mine);
  const a = tall ? { to: [3.8, y + 2.5, -3], a: -0.14, b: 0.12, high: 8.8, lens: 36, at: [0.5, 0.47] } : { to: [3.6, y + 2.2, -2.5], a: -0.16, b: 0.2, high: 6.4, lens: 34 }, way = move(a, { ...a, to: [a.to[0] + 0.2, a.to[1] + 0.15, a.to[2] - 0.5], a: -0.1, high: a.high * 0.9 }, -0.5, 3 * B + 0.5, { push: 0, turn: 0 });
  const c = tall ? { to: [2.9, y + 1.45, 0.2], a: 2.95, b: 0.24, high: 4.7, lens: 34 } : { to: [3.4, y + 1.2, 0.6], a: 2.95, b: 0.2, high: 3.2, lens: 34 }, faces = move(c, { ...c, high: c.high * 0.9 }, 2 * B, 4.5 * B, { push: 0, turn: 0 }); look = way(0); await dressed([faces(3 * B), way(0)]); await secs(1); h.begin(); await secs(3.3 + 4.6 + 7.3 - 1 * B); const at = once(), crowd = h.crowd();
  const all = (k) => crowd.forEach((p, i) => { if ((i + k) % 2 && k) return; p.robot?.play('cheer', { again: true, speed: 1.1 + 0.05 * (i % 4) }); p.robot?.hop(0.9 + 0.3 * (i % 3)); p.robot?.feel('joy', 3); }), corn = (k) => crowd.forEach((p, i) => { if (i % 3 === k) h.fly(p.at.x, p.at.y - h.group.position.y + 1.15, p.at.z - 0.25, 14, 5.4, 4.8, 1.7); });
  await roll(4 * B, (t) => { look = t < 2.5 * B - 1e-6 ? way(t) : faces(t); at(t, 1 * B + 0.05, () => { all(0); corn(0); }); at(t, 2 * B, () => all(1)); at(t, 2.6 * B, () => { all(0); corn(1); }); at(t, 3.3 * B, () => { all(1); corn(2); }); });
};

// ---- 5. Somebody keeps you waiting
SCENES.ping = async () => {
  bare('.hud .right { display: none }'); quiet({ words: true }); look = null; await fine(0); G.mode = 'me'; eye.go('floor', { floor: 0, now: true }); const S = [-8.55, -3.65], M = [-7.1, -3.3], face = (a, b, k) => atan2(b[0] - a[0], b[1] - a[1] + k), p = who('ben'), { smacks } = s;
  s.items.need?.('smack-rack'); for (let i = 0; i < 400 && !s.items.ready('smack-rack'); i++) { await go(1); await rest(25); } const what = smacks.what.bind(smacks); smacks.what = (q) => q.you && s.items.ready('smack-rack') ? s.items.find('smack-rack') : what(q); notes.push(`rack ${s.items.ready('smack-rack')}`);
  p.visit = { key: 'film bar', place: place(0), x: S[0], z: S[1] + MID, turn: face(S, M, 1.5), clip: 'sip', speed: 0.8, mood: 'content' }; there(p, face(S, M, 1.5)); me.at(0, ...M, face(M, S, 1.7)); me.busy = 0; me.robot.play('idle', { again: true }); me.feel('neutral', 9);
  let k_ = 0; for (const q of people.all) if (q !== p && !q.you && q.floor === 0 && hypot(q.at.x + 7.6, q.at.z + 3.4) < 3.4) { const x = 1 + k_++ * 1.3; q.visit = { key: `film away ${x}`, place: place(0), x, z: -5 + MID, turn: 0, clip: 'idle', speed: 1, mood: 'happy' }; there(q, 0); }
  // the hourglass over whoever waits: its sand is nearly through, and then it is. (All of its pictures are painted before the first second)
  let warm = true; signs.more.push(() => { if (warm) { signs.free = true; try { for (let n = 0; n < 13; n++) names.glass(V(-7.8, 1, -3.5), { share: n / 12, late: n > 11 }, 0, 0.3, 0, 1, 1); } finally { signs.free = false; } return; } const u = T < 2.2 * B ? clamp(0.25 + T / (2 * B) * 0.75) : 1, on = 1 - ease(T, 3.2 * B, 3.6 * B); if (on <= 0) return; const q = names.top(people.mine, V()), { camera } = s, e = camera.matrixWorld.elements, c = camera.position, one = 2 * tan(camera.fov * PI / 360) * max(0.5, -((q.x - c.x) * e[8] + (q.y - c.y) * e[9] + (q.z - c.z) * e[10])) / innerHeight; signs.free = true; try { names.glass(q, { share: u, late: u >= 1 }, 58 * one, 100 * one, 0, on, 40); } finally { signs.free = false; } });
  const q = tall ? { to: [-7.95, 1.05, -3.6], a: 0.42, b: 0.22, high: 5.7, lens: 24, at: [0.575, 0.62] } : { to: [-7.85, 1.05, -3.6], a: 0.42, b: 0.24, high: 3.9, lens: 24, at: [0.58, 0.54] }, way = move(q, { ...q, a: 0.34, high: q.high * (tall ? 0.94 : 0.84) }, 0, 8 * B, { push: 0, turn: 0 }), HIT = 6 * B, wait = face(M, S, 2.6); look = way(0); await dressed(); /* (whoever stands about for long looks at the camera: so again) */ G.rest = 0; me.robot.lookAt(null); me.at(0, ...M, wait); me.busy = 0; me.robot.play('idle', { again: true }); me.feel('neutral', 9); await secs(2.5); warm = false; after.push(() => { G.rest = 0; if (T < 2 * B - 0.2) me.turn = me.robot.group.rotation.y = wait; }); await secs(0.2); const at = once();
  await roll(8 * B, (t) => { look = shaken(way(t), t - HIT, 0.8); at(t, 2 * B - 0.17, () => { smacks.poke(people.mine, p); }); at(t, HIT - 0.75, () => { for (const w of names.says) w.t = max(w.t, w.long * 0.86); }); at(t, HIT - 0.57, () => { const say = names.say.bind(names); names.say = (q, ...l) => q === p ? say(q, ...l) : undefined; me.turn = atan2(p.at.x - me.pos.x, p.at.z - me.pos.z); smacks.tap(people.mine, p); me.busy = 1.6; me.feel('excited', 1.5); }); at(t, 7 * B, () => names.say(p, 'that was prod!', { tone: 'late', long: 2.2 })); });
};

// ---- 6. Everybody has a place
/** Floor k (its number from 0; n: the roof) hangs so high over its place, and those above it are far away. */
function hang(k, high) { house.lid = () => {}; const on = k <= house.n; Object.assign(house, { lo: on ? k - 1 : Infinity, hi: on ? k : Infinity, mid: on ? high : 0, up: on ? 400 : 0 }); house.lids.value.set(on ? k - 1 : 1e6, on ? k : 1e6, on ? high : 0, on ? 400 : 0); light.still.shadow.needsUpdate = true; }
// ---- 7. My robot at the mirror: on every beat it is another 3D model. (They are our own files: things of the shop and a pet)
SCENES.robot = async () => {
  bare('.hud, .fx { display: none !important }'); quiet(); const { looks, market: corner, link } = s, wears = [], base_ = link.person(link.me).avatar?.look ?? {}; look = null; G.go(0, { bring: false }); await secs(0.5);
  for (const [name, high, turned, brow] of [['fridge', 1.72, 0], ['duck', 1.55, 0, false], ['dragon', 1.7, 0, false]]) { const file = new File([await until(fetch(`/film/${name}.glb`).then((r) => r.blob()))], `${name}.glb`), { model, base } = await until(looks.model(file)), m = { ...model, tall: high, turn: turned, face: null }; if (brow !== false && !base.face) m.face = looks.own.brow(base, m); if (!await until(looks.own.wear(m))) throw new Error(`${name} is not worn`); wears.push(m); }
  corner.enter(); await secs(4); corner.stay = 1e9; const on = (m) => looks.try(link.me, m ? { ...base_, model: m } : base_); for (const m of [...wears, null]) { on(m); await secs(0.4); }
  // somebody else is there and sees it all
  const f = me.floor, y = f * RISE, { x, z } = me.pos, FACE = 0.66, q = { to: [x, y + 0.98, z], a: 0.7, b: 0.15, lens: 36 }, a = tall ? { ...q, a: 0.98, b: 0.12, high: 4.7, at: [0.69, 0.68] } : { ...q, high: 2.85, at: [0.66, 0.56] }, way = move(a, { ...a, high: a.high * (tall ? 0.95 : 0.9), a: a.a - (tall ? 0.01 : 0.05) }, 0, 4.4 * B, { push: 0, turn: 0 }), at = once(), pal = stands('hugo', f, x + 0.62, z - 1.25, [x, z], 'sip', 'happy', 0.7); let hit = -9;
  after.push(() => { G.rest = 0; me.turn = me.robot.group.rotation.y = FACE; }); look = way(0); await dressed(); await secs(0.6); me.robot.feel('happy', 9); me.robot.play('wave', { again: true, loop: false, then: 'idle' });
  await roll(4 * B, (t) => { look = shaken(way(t), t - hit, 0.35); wears.forEach((m, i) => at(t, (i + 1) * B, () => {
    hit = T; on(m); const r = me.robot; r.feel('joy', 9); r.hop(0.55); r.play(i === 2 ? 'cheer' : 'dance', { again: true, speed: 1.2 }); s.bits?.burst({ at: { x, y: y + 1.1, z }, kind: 'star', n: 16, fast: 2.6, up: 1.4 }); s.noise?.pop?.({ loud: 0.3, hz: 420 + 90 * i });
    pal.robot?.feel(i ? 'joy' : 'surprised', 3); if (i) pal.robot?.hop(0.5); if (i === 1) { pal.visit.clip = 'cheer'; there(pal); }
  })); });
};

// ---- 8. The evening comes, and floor after floor lands on the house
/** So many of the people of the office are in a hall: each at a place of its own there, and busy with it. */
function fill(f, ids) { const P = place(f), l = staff.spots(P), free = l.map((_, i) => i).sort((a, b) => (a * 7 + 3) % l.length - (b * 7 + 3) % l.length || a - b); ids.forEach((id, k) => { const p = who(id), i = free[k]; if (!p || i === undefined) return; const q = l[i]; p.visit = { key: `film ${id} ${f}`, place: P, i, clip: q.clip ?? (k % 2 ? 'cheer' : 'dance'), speed: 0.8 + 0.1 * (k % 4), mood: 'joy' }; there(p); }); }
SCENES.end = async () => {
  bare('.hud, .fx { display: none !important }'); quiet(); look = null; await outside(); const { ROW } = await import('/world/house/paint.js'), n0 = house.n - 3, lands = [1, 2, 3, 4].map((x) => x * B), DOWN = 0.42, HIGH = 46, all = house.n * RISE + 12; await secs(2);
  const those = ['ben', 'dora', 'pia', 'otis', 'noor', 'bruno', 'hugo', 'tess', 'cleo', 'ivy', 'iris', 'suki', 'ines', 'finn', 'luca', 'fay', 'eve', 'nina', 'rosa', 'abel', 'gia', 'wren', 'tomas', 'pippa', 'kai', 'zoe', 'uma', 'ravi', 'elsa', 'koji']; for (let f = 5; f < house.n; f++) fill(f, those.splice(0, 5)); await secs(1);
  const { Dust } = await import('/world/house/dust.js'), dust = new Dust(s); await house.prepare([dust.mesh]); dust.hour(false); let hop = -9; const lamp = (f, k) => { house.numbers[(ROW.room * house.wide + f) * 4 + 2] = k; house.facts.needsUpdate = true; };
  // the rows of windows: while the sun goes down they are dark, and then they light up, one after the other, from below
  const first = tall ? 0 : 3, step_ = tall ? 0.2 * B : 0.27 * B, on = (f) => 2.5 * B + max(0, f - first) * step_, lit = new Set();
  each.push((dt) => {
    const i = lands.findIndex((x) => T < x), k = i < 0 ? 0 : clamp((T - lands[i] + DOWN) / DOWN); if (i < 0) hang(house.n + 1, 0); else hang(n0 + i, HIGH * (1 - k * k)); dust.update?.(dt, s.camera); const u = (T - hop) / 0.42; for (const p of people.all) p.up = p.trip ? 0 : u > 0 && u < 1.4 ? max(0, sin(clamp(u - (p.phase ?? 0) * 0.3) * PI)) * 0.8 : 0;
    for (let f = 0; f < house.n; f++) { const v = T - on(f); lamp(f, v > 0 ? 1.45 + 0.7 * exp(-v * 5) : 1 - ease(T, 0.6 * B, 2 * B)); if (v > 0 && !lit.has(f)) { lit.add(f); if (rolling) s.noise?.lamp?.(f % 6); } }
  });
  const a = tall ? { to: [1.5, n0 * RISE - 6, 1], ...HOUSE, high: 58 } : { to: [2.5, n0 * RISE - 4, 1], ...HOUSE, high: 38, at: [0.72, 0.5] }, b = tall ? { to: [1.5, all * 0.46, 1], ...HOUSE, high: all * 1.42, at: [0.5, 0.64] } : { to: [2.5, all - 31, 1], ...HOUSE, high: 58, at: [0.75, 0.5] }, way = move(a, b, 0.2, 5.6 * B, { push: tall ? -0.002 : 0.004, turn: 0 }); look = way(0); hang(n0, HIGH); await secs(0.5); const at = once();
  house.change('evening', 5 * B); await roll(12 * B, (t) => { look = lands.reduce((q, x) => shaken(q, t - x, 0.7), way(t)); lands.forEach((x, i) => at(t, x, () => { hop = T; const y = (n0 + i) * RISE - 0.3; dust.ring({ x: 2.5, z: 1.5, w: 26, d: 18, y }, 1, 62); s.noise?.thump_?.(1); })); });
};

// ---- And for posts that take no long film: one floor more, and it begins again where it ended (film-join.js lays the end over the beginning)
SCENES.loop = async ({ long }) => {
  bare('.build-log, .hud, .fx { display: none !important }'); quiet(); look = null; await outside(); bar(64); const top = house.n * RISE, BUMP = 7 * B; await secs(1);
  const at = times([[0, 0.12], [0.9, 2.3], [2.2, 6.3], [BUMP - 0.9, 8.13], [BUMP, 9.03], [5, 9.9], [6, 11.55], [7.2, 12.9], [7.8, 13.5]]);
  const way = (t) => ({ to: [2.5, top - 5 + RISE * soft(t, 4.3, 7.1), 1], ...HOUSE, high: 38, at: [0.66, 0.56] }); look = way(0); await show_({ n: 3, hall: 'cinema' }, 0.12, at);
  await roll(long, (t) => { look = shaken(way(t), t - BUMP, 0.9); });
};
