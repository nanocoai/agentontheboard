// SPDX-License-Identifier: Apache-2.0
// Runs in the demo while its pictures are taken (site/tools/pictures.mjs puts it there): the demo stands still (house/?still&film), and
// every step is made by hand. From clock() on the clocks, the waiting and the dice belong to the film, so the same shot is the same film
// each time, on a slow computer too. What happens is what the page's terminal can do: the deeds of web/demo/stage.js.
//   shots.take(name, { to, wide, high, points, fps, draft })   → { n: how many pictures, fps, notes }; each picture goes to <to>/<name>/0000.jpg …
const s = globalThis.game, T = globalThis.theatre, O = globalThis.demoOffice, { picture, house, eye, people, light, grow } = s, G = s.game, { staff } = people;
const real = setTimeout.bind(window), rest = (ms) => new Promise((r) => real(r, ms)), turn = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const p0 = performance.now.bind(performance), { min, max, round } = Math, notes = [];

// ---- time
let now = 0, idle = 0, shows = true; const later = [], draw = picture.render.bind(picture); picture.render = () => { if (shows) draw(); };
function clock() {
  const t0 = Date.now(), t1 = p0(); let n = 20261229;
  Date.now = () => t0 + now * 1000; performance.now = () => t1 + now * 1000; Math.random = () => (n = n * 48271 % 2147483647) / 2147483647;
  window.setTimeout = (f, ms = 0, ...a) => { if (!(ms >= 30)) return real(f, ms, ...a); const l = { at: now + idle + ms / 1000, f: () => f(...a) }; later.push(l); return l; };
  const clear = window.clearTimeout.bind(window); window.clearTimeout = (l) => { if (l && typeof l === 'object') { const i = later.indexOf(l); if (i >= 0) later.splice(i, 1); } else clear(l); };
}
const due = () => { for (const l of later.filter((l) => l.at <= now + idle)) { const i = later.indexOf(l); if (i >= 0) { later.splice(i, 1); l.f(); } } };
const step = (dt) => { shows = false; try { s.frame(dt, {}); } finally { shows = true; } };
/** So many steps of a sixtieth of a second. */
async function go(steps) { for (let k = 0; k < steps; k++) { now += 1 / 60; due(); await turn(); step(1 / 60); } }
/** Until something real is there (files, shapes): the clocks of the office stand still, and whoever only waits goes on. */
async function hold(is, most = 90) { const t = p0() + most * 1000; while (!is()) { if (p0() > t) throw new Error('it did not come'); idle += 1 / 60; due(); await rest(12); step(0); } }
const secs = (t) => go(round(t * 60));
/** One of the terminal's deeds, to its end. */
async function deed(name, m = {}) { let over = false; T.does[name](m).catch((e) => notes.push(`${name}: ${e.message}`)).finally(() => { over = true; }); for (let i = 0; i < 60 * 70 && !over; i++) await go(1); }

// ---- the picture: more points than the film has, to both sides, so that thin lines stay calm
let card, pen, out;
function size({ wide, high, points = 1.5 }) {
  card = new OffscreenCanvas(wide, high); pen = card.getContext('2d'); pen.imageSmoothingQuality = 'high'; picture.want = 'fine'; picture.share = 1; picture.size();
  picture.share = points * (wide / innerWidth) / picture.renderer.getPixelRatio(); picture.size();
}
/** The word of a hit is a drawing of the page over the picture (web/public/office/boom.js): it comes into the picture as it stands there at this moment. (loud: so much larger) */
let loud = 1;
function word() {
  for (const { e, t } of s.smacks.boom?.all ?? []) {
    const svg = e.firstChild, move = svg.getAnimations()[0], W = 420, H = W * 266 / 436; if (!move) continue; move.pause(); move.currentTime = t * 1000; const css = getComputedStyle(svg), k = card.width / innerWidth;
    pen.save(); pen.globalAlpha = Number(css.opacity); pen.lineJoin = 'round'; pen.textAlign = 'center';
    pen.setTransform(new DOMMatrix().scale(k).translate(-W / 2, -125).translate(W / 2, H / 2).multiply(new DOMMatrix(e.style.transform)).multiply(new DOMMatrix(css.transform)).scale(loud).translate(-W / 2, -H / 2).scale(W / 436).translate(8, 8));
    for (const q of svg.children) {
      const at = (name) => q.getAttribute(name), line = Number(at('stroke-width')); pen.fillStyle = at('fill'); pen.strokeStyle = at('stroke') ?? 'none'; pen.lineWidth = line;
      if (q.tagName === 'polygon') { const way = new Path2D(`M${at('points').split(' ').join('L')}Z`); pen.fill(way); if (line) pen.stroke(way); continue; }
      const [turn_, x, y] = at('transform').match(/-?[\d.]+/g).map(Number); pen.save(); pen.translate(x, y); pen.rotate(turn_ * Math.PI / 180); pen.font = `900 ${at('font-size')}px ${getComputedStyle(q).fontFamily}`; pen.letterSpacing = '-0.01em'; const at_ = [q.textContent, at('x') - x, at('y') - y]; if (line) pen.strokeText(...at_); pen.fillText(...at_); pen.restore();
    }
    pen.restore();
  }
}
const jobs = new Set();
async function save(i, kind = 'jpeg') {
  picture.renderer._nodes?.nodeFrame?.update(); light.near.shadow.needsUpdate = true; draw(); pen.drawImage(picture.renderer.domElement, 0, 0, card.width, card.height); word();
  const job = card.convertToBlob({ type: `image/${kind}`, quality: 0.96 }).then((b) => fetch(`${out}/${String(i).padStart(4, '0')}.${kind === 'png' ? 'png' : 'jpg'}`, { method: 'PUT', body: b }));
  jobs.add(job); job.finally(() => jobs.delete(job)); while (jobs.size > 2) await Promise.race(jobs);
}
/** A film: so many seconds, while the deed goes on. speed: so much faster than in the office. */
async function film(long, run, { speed = 1, fps = 30, draft = 0, when = null } = {}) {
  let n = 0, made = 0, over = !run; const step = 60 / fps * speed; if (run) Promise.resolve(run()).catch((e) => notes.push(`film: ${e.message}`)).finally(() => { over = true; });
  for (let i = 0; when ? !over || i < 2 : i < round(long * fps); i++) {
    if (i > 100 * fps) break; await go(round((i + 1) * step) - round(i * step)); if (when && !when()) continue;
    if (!draft || n % round(draft * fps) === 0) await save(made++); n++;
  }
  await Promise.all(jobs); while (!over) await go(4); return { n: made, secs: n / fps };
}
const still = async () => { await save(0, 'png'); await Promise.all(jobs); return { n: 1 }; };

// ---- people and places
const who = (id) => T.who(id), place = (f) => house.byFloor[f][0], { MID } = await import('/world/office/plan.js'), { HALLS } = await import('/world/house/halls.js');
/** Somebody stands at x, z of a floor and looks at a point there. */
function stands(id, f, x, z, [ax, az], clip = 'idle', mood = 'happy') { const p = who(id), to = Math.atan2(ax - x, az - z); p.visit = { key: `shot ${id}`, place: place(f), x, z: z + MID, turn: to, clip, speed: 1, mood }; T.there(p, to); p.robot?.feel(mood, 60); return p; }
const on = (f) => [...staff.by.values()].filter((p) => staff.desk(p.soul.id)?.place === place(f) || p.floor === f);
/** Whoever has a break on this floor goes back to work. */
const busy = (f) => { for (const p of on(f)) O.people.find((q) => q.id === p.soul.id).state = 'working'; O.tell(['presence']); for (const p of on(f)) staff.aim(p, true); };
/** It is late: everybody has gone. (To another floor, where nobody looks) */
const late = (f) => { for (const p of on(f)) { p.visit = { key: 'shot gone', place: place(f + 2), x: 9, z: 5 + MID, turn: 0, clip: 'idle', speed: 1, mood: 'content' }; T.there(p); } };
/** A hall as after work: people sit, float and play wherever it has a place for that, those with the best clothes first. */
function after(f, n) {
  const l = staff.spots(place(f)).map((q, i) => ({ q, i })), best = [...l.filter(({ q }) => q.what !== 'stand' && q.desk === undefined), ...l.filter(({ q }) => q.what === 'stand')], step = max(1, best.length / n), all = [...staff.by.values()].filter((p) => !p.you && p.soul), smart = all.filter((p) => O.people.find((q) => q.id === p.soul.id)?.worn?.outfit);
  [...smart, ...all.filter((p) => !smart.includes(p))].slice(0, min(n, best.length)).forEach((p, k) => { const { q, i } = best[Math.floor(k * step)]; p.visit = { key: `shot after ${i}`, place: place(f), i, clip: q.clip ?? 'idle', speed: 0.8, mood: 'content' }; T.there(p); p.robot?.feel(k % 3 ? 'content' : 'joy', 60); });
}
/** Nobody, the visitor least of all, stands between the eye and what it looks at. */
const away = (f = 3) => { G.me.at(f, 9, 5.5, 0); };
/** Until the fine shapes of a floor are there, and everybody has the hats and things that are theirs. */
async function near(f) { for (let i = 0; i < 400 && !(house.close?.includes(f) && s.items.here && s.items.grow.value >= 1); i++) { await go(2); await rest(20); } if (!house.close?.includes(f)) notes.push(`floor ${f} has not come from near`); await secs(1.5); }
/** Until everybody's clothes are sewn (office/outfits.js: one after the other). */
async function dressed() {
  s.wear.far = Infinity;
  for (let i = 0, calm = 0; i < 900 && calm < 8; i++) { await go(1); await rest(20); const o = s.wear.outfits, all = s.items.here && s.items.grow.value >= 1; calm = all && (o === undefined || o && (o.closed || o.can && !o.jobs.size && !o.want.size)) ? calm + 1 : 0; }
}
async function look(shot, f) { T.cast = new Set(); T.look(`shot ${JSON.stringify(shot.to)}`, shot, f); await near(f); await secs(2); await dressed(); }
/** What moves and shines in a hall is a file of its own (house/hall/all.js). A hall without one stands still. */
async function alive(f) { await hold(() => s.halls?.on(f), 12).catch(() => notes.push(`nothing moves on floor ${f}`)); await secs(4); }
const quiet = () => { s.names.want = () => []; s.names.say = () => {}; s.names.labels.put = () => {}; };
/** The build, to the moment in which the crane comes. What it needs is fetched first: film time stands still meanwhile. */
async function crane(hall) {
  // (whatever the page cannot show yet counts as built: then the office offers what is really there)
  const { halls } = O; Object.defineProperty(O, 'halls', { value: [...halls, ...['garden', 'canteen', 'quiet'].filter((h) => !HALLS[h]?.made)] });
  let over = false; T.does.build({ hall }).finally(() => { over = true; }); while (!grow.film && !over) { await hold(() => !grow.what || grow.set || over); await go(1); } if (!grow.film) throw new Error(`the crane did not come: ${JSON.stringify({ phase: grow.phase, set: grow.set, what: grow.what, key: grow.key, left: s.together?.left, bar: O.flight, over })}`); return () => over; }
const done = async (over) => { while (!over()) await rest(15); };
/** Somebody's AI agent stands at my desk and waits for my OK. The agents have their names in the picture, and I have mine: nobody else. */
const FRONT = { wide: { to: [0.3, 0.92, 1.7], a: -0.12, b: 0.31, high: 4.5, wide: 7.4, lens: 22 }, tall: { to: [0.1, 1.0, 1.7], a: -0.1, b: 0.31, high: 4.0, wide: 5.4, lens: 22 } };
async function meet(o) {
  const { who: id = 'scout', names = ['scout', 'beep'] } = o; s.names.say = () => {}; s.names.glass = () => {}; await deed('push', { who: id });
  for (const p of ['tess', 'hugo'].map(who)) if (p) { p.visit = { key: 'shot gone', place: place(2), x: 9, z: 5 + MID, turn: 0, clip: 'idle', speed: 1, mood: 'content' }; T.there(p); } // (they walk about, and would be cut by the picture's edge)
  T.look('shot front', { ...FRONT[o.tall ? 'tall' : 'wide'], ...o.view }, 0); T.cast = new Set(names); await near(0); await secs(2); await dressed();
  for (const p of on(0)) if (p.sits && p.robot && p.mood !== 'happy') p.robot.feel('focus', 9); // (whoever is content closes the eyes)
  await secs(1); return who(id);
}
/** Both are glad, and paper flies. */
function cheer(p) {
  const { me } = G; me.busy = 4; me.act = null; for (const r of [p.robot, me.robot]) { r.play('cheer', { loop: false, then: 'idle', again: true, fade: 0.05 }); r.feel('joy', 5); r.hop?.(0.8); }
  for (const at of [p.at, me.pos]) s.bits.burst({ at: { x: at.x, y: at.y + 1.5, z: at.z }, kind: 'paper', n: 46, fast: 3.4, up: 3.2, long: 2.4, size: 0.075, fall: 3 });
}
// The first screen: three films that follow each other like one (the third is the crane). One sees the whole house, then the eye comes down to my floor: somebody's
// agent walks up to me and waits for my OK. I let it wait, so it hits me with what it carries, a server rack; the page does that itself when the hourglass is red.
// Then I say yes: it is merged, both are glad, and from outside one sees that it goes like this on every floor. What happens at which second:
const TALE = { down: 0.45, near: 1.75, taps: 3.5, cut: 5.1, merged: 5.55, glad: 5.8, out: 7.3, end: 10.1 }, FROM = [-3.9, 2.5]; // (from: where it comes from)
/** The whole house with so many floors, from the ground to the flag, as high as the picture. */
const outside = (n = house.n, x = 1.5) => { const b = 0.24, low = -2.6, top = n * house.rise + 5.5; return T.frame({ f: 0, to: [x, (low + top) / 2, 1], a: 0.27, b, high: ((top - low) * Math.cos(b) + 17 * Math.sin(b)) / 0.97, wide: 34, lens: 9 }); };
/** From one view to another as with one long pull at a zoom: what one goes to stays where it is in the picture (house/eye.js goes there in a bow). */
const EASE = (t, a, long) => { const k = min(1, max(0, (t - a) / long)); return k * k * k * (k * (6 * k - 15) + 10); };
function pull(f, g, k) {
  const half = (q) => Math.tan(q.lens * Math.PI / 360), mix = (a, b) => a + (b - a) * k, even = (a, b) => Math.exp(mix(Math.log(a), Math.log(b))), F = f.r * half(f), G_ = g.r * half(g), w = even(F, G_), lens = even(f.lens, g.lens), q = F === G_ ? k : (w - F) / (G_ - F);
  return { to: f.to.clone().lerp(g.to, q), a: mix(f.a, g.a), b: mix(f.b, g.b), lens, r: w / half({ lens }) };
}
async function tale(o, [from, to]) {
  const p = await meet(o), { me } = G, view = { ...FRONT[o.tall ? 'tall' : 'wide'], ...o.view }, { cast } = T, did = new Map(), side = view.a; await hold(() => s.items.ready('smack-rack'), 30);
  // on this stage one always sees the faces: I look past whoever waits, and then a little to us
  const { faces, round: turns } = s.smacks; s.smacks.faces = (q, ...a) => { if (!q.you) faces.call(s.smacks, q, ...a); }; s.smacks.round = (q, ...a) => { if (!q.you) turns.call(s.smacks, q, ...a); };
  const { labels } = s.names, put = labels.put.bind(labels); labels.put = (l) => { if (!l.key.startsWith('pile ')) put(l); }; // (what is written over the roof stands beside the picture on the page)
  const own = eye.view.bind(eye); people.hide = () => {}; T.look('shot floor', null, 0); await secs(3); await dressed(); const three = [outside(), own('floor'), T.frame({ ...view, f: 0 })]; three[1].r *= o.tall ? 1.3 : 1.2; loud = o.tall ? 1.5 : 1.25; // (from wall to wall)
  T.house(); await secs(2);
  p.at.set(FROM[0], p.at.y, FROM[1]); p.robot?.place(p.at.x, p.at.z, 1.4, p.at.y); await secs(0.5); const start = now, others = [1, 3, 2, 4, 1, 3, 2, 4].map((f, i) => on(f).filter((q) => q.sits && !q.you)[i * 3 % 7]).filter(Boolean); let over;
  // the eye: the whole house, the whole floor, the two of us, and out again
  eye.view = () => { eye.k = 1; const t = now - start, [H, F, N] = three; return t < TALE.near ? pull(H, F, EASE(t, TALE.down, 1.3)) : t < TALE.out ? pull(F, N, EASE(t, TALE.near, 1.05)) : pull(N, H, EASE(t, TALE.out, 1.4)); };
  const once = (at, name, f) => { if (now - start >= at - 1e-6 && !did.has(name)) { did.set(name, now); f(); } }, stay = () => { p.visit = { key: 'shot stays', place: place(0), x: p.at.x, z: p.at.z + MID, turn: p.turn, clip: 'idle', speed: 1, mood: 'joy' }; p.goal = null; staff.aim(p, true); };
  return film(0, () => new Promise((r) => { over = r; }), { ...o, when: () => {
    const t = now - start; G.rest = 0; p.worn = { ...p.worn, smack: 'smack-rack' }; me.turn = side + (t < TALE.taps + 0.5 ? 0.5 : -0.35);
    if (p.trip) did.set('walks', t); else if (did.has('walks') && t > TALE.down + 0.2) once(0, 'there', () => { p.turn = p.face = side + 0.75; p.robot.feel('excited', 1.2); notes.push(`there at ${t.toFixed(2)}`); });
    once(TALE.down, 'down', () => { T.look('shot floor', null, 0); T.cast = cast; staff.send(p); }); once(TALE.near, 'near', () => me.robot.feel('content', TALE.taps - TALE.near + 0.5)); once(TALE.taps, 'taps', () => s.smacks.tap(p, people.mine));
    once(TALE.merged, 'merged', () => { stay(); O.waits = O.waits.filter((w) => w.from !== p.soul.id); O.done('merged', p.soul.id, { work: { at: 'web', title: 'Search, 40 times faster' } }); }); once(TALE.glad, 'glad', () => cheer(p)); once(TALE.out, 'out', () => people.excite(true));
    // (the floors above come down when the eye is far enough away)
    once(TALE.out + 0.55, 'shut', () => { T.house(); T.cast = cast; for (const q of others) O.done('merged', q.soul.id, { work: { at: 'web', title: 'One more' } }); });
    if (t >= to) over(); return t >= from && t < to;
  } });
}

// ---- the shots
const FLOOR = { // how one looks at a floor that the team has built: { to, from the side, from above, so many metres high and wide }
  pool: { to: [4.6, 1.7, 0.4], a: 0.34, b: 0.36, high: 13.4, wide: 20.6, lens: 20 }, cinema: { to: [2.6, 1.3, 0.6], a: 0.42, b: 0.42, high: 12, wide: 19, lens: 20 }, any: { to: [2.4, 1.2, 0.8], a: 0.4, b: 0.42, high: 12, wide: 19, lens: 20 },
};
const CUTS = [[0.9, 4.65], [6.6, 9.8], [12.22, 15.42]]; // the best seconds of the crane, for a phone that waits for them. (Each part lies in one of the show's own shots, house/grow.js: a cut of mine just before one of its own looks like a jerk)
const GROWS = [[0.5, 4.5], [6.7, 9.6], [12.4, 15.8]]; // (and for the first screen)
// The desk of an agent of mine from where one sees it while one builds it (web/public/house/at-desk.js): near at first, and further away the more stands there.
// And what it gets: when, what, and for how long its words stand there
const DESK = [[[6.46, 1.02, -0.22], 2.85], [[6.5, 0.9, -0.06], 3.6]];
const GIFTS = [{ at: 0.9, what: 'rubber-duck', words: 2.3 }, { at: 3.4, what: 'battlestation', words: 1.7 }, { at: 5.2, what: 'neon-sign', words: 0 }, { at: 5.6, what: 'racing-chair', words: 0 }, { at: 6.1, what: 'pizza', words: 1.9 }, { at: 8.2, what: 'arcade', words: 2.4 }];
const SHOTS = {
  // the office, as it stands beside the terminal before anybody types
  house: async (o) => { await deed('house'); if (o.whole) eye.view = () => T.frame({ ...o.whole, f: 0 }); await secs(6); return still(); },
  // a film for each command. They begin where the command begins: at the house, or where the one before it has ended
  push: async (o) => { await secs(3); return film(5.6, () => T.does.push({}), o); },
  approve: async (o) => { await deed('push'); await secs(1.5); return film(5.6, () => T.does.approve({}), o); },
  merge: async (o) => { await deed('push'); await deed('approve'); await secs(4); return film(4.6, () => T.does.merge({}), o); },
  ping: async (o) => { await secs(3); return film(5.2, () => T.does.ping({}), o); },
  smack: async (o) => { await deed('ping'); await secs(2.5); return film(4, () => T.does.smack({}), o); },
  coffee: async (o) => { await secs(3); return film(5, () => T.does.coffee({}), o); },
  dance: async (o) => { await secs(3); return film(6, () => T.does.dance({}), o); },
  blame: async (o) => { await secs(3); return film(6, () => T.does.blame({}), o); },
  me: async (o) => { await secs(3); return film(4.4, () => T.does.me({}), o); },
  build: async (o) => { await secs(2); const over = await crane(o.hall); return film(0, () => done(over), { ...o, speed: 1.2, when: () => CUTS.some(([a, b]) => grow.film && grow.at >= a && grow.at < b) }); },
  // the same for the parts of the page: they go round, so they begin and end alike
  'the crane': async (o) => { quiet(); await secs(2); const over = await crane(o.hall); return film(0, () => done(over), { ...o, when: () => grow.film && grow.at > 0.5 && grow.at < 15.8 }); },
  'the ping': async (o) => { await deed('ping'); await secs(5); return film(4.6, async () => { await new Promise((r) => setTimeout(r, 500)); await T.does.ping({}); }, o); },
  'the chicken': async (o) => { await deed('ping'); await secs(5); return film(4.6, async () => { await new Promise((r) => setTimeout(r, 500)); await T.does.smack({}); }, o); },
  // the crane at one moment: { at, view }: with its own eye, or the whole house
  moment: async (o) => { if (o.quiet) quiet(); await secs(2); await crane(o.hall); if (o.whole) { const own = eye.view; eye.view = (m = eye.mode) => m === 'film' ? T.frame({ ...o.whole, f: 0 }) : own(m); } while (grow.film && grow.at < o.at) await go(1); return still(); },
  // floors, people, and the desk that nobody has yet
  floor: async (o) => { const f = O.built.length ? house.n - O.built.length + max(0, O.built.findIndex((b) => b.hall === o.hall)) : house.n - 1; T.cast = null; away(0); after(f, o.people ?? 12); await look({ ...FLOOR[o.hall] ?? FLOOR.any, ...o.view }, f); quiet(); await alive(f); return still(); },
  agents: async (o) => { quiet(); const { floor: f = 1, at: [x, z] = [9.4, 1.4] } = o, eyes = [x + 0.6, z + 5]; busy(f); stands('scout', f, x - 1.35, z - 0.2, eyes, 'idle', 'happy'); stands('pixel', f, x - 0.2, z + 0.15, eyes, 'wave', 'joy'); stands('wrench', f, x + 1.3, z - 0.35, eyes, 'idle', 'content'); away(f === 0 ? 2 : 0); await look({ to: [x, 1.0, z], a: 0.12, b: 0.16, high: 2.9, wide: 4.0, lens: 42, ...o.view }, f); return still(); }, // (between the easels of Design; the eye stands on the floor, before its posts and its rail)
  // the first screen. The words are the page's own, so nobody says any here
  waits: (o) => tale(o, [0, TALE.cut]), yes: (o) => tale(o, [TALE.cut, TALE.end]),
  // … and the crane: from the whole house to the whole house, which is one floor higher then. (On a phone it stands further to the right at the end: the page says something beside it)
  grows: async (o) => {
    quiet(); await secs(2); const { n } = house, own = eye.view.bind(eye), before = outside(), over = await crane(o.hall);
    eye.view = (m = eye.mode) => m === 'house' ? outside(grow.at > 9 ? n + 1 : n) : m !== 'film' ? own(m) : grow.at < 2 ? pull(before, own(m), EASE(grow.at, 0.5, 1.4)) : grow.at > 12 ? pull(own(m), outside(n + 1, o.tall ? -10 : 1.5), EASE(grow.at, 13, 2)) : own(m);
    return film(0, () => done(over), { ...o, speed: 1.3, when: () => GROWS.some(([a, b]) => grow.film && grow.at >= a && grow.at < b) });
  },
  // my AI agent gets its desk. What happens is what the shop does when one presses Buy (web/public/screens/for-agent.js), one thing after the other, and the agent
  // says what it says then. (A line stays shorter than in the office, so that two are never on top of each other)
  gifts: async (o) => {
    const id = 'beep', p = who(id), f = p.floor ?? 0, { names, director } = s, say = names.say.bind(names), put = names.labels.put.bind(names.labels), thanks = director.thanks.bind(director), of = (x) => s.link.feed.shop.catalog.find((i) => i.id === x); let long = 0;
    director.thanks = (to, thing) => { long = GIFTS.find((g) => g.what === thing?.ref)?.words ?? 0; thanks(to, thing); };
    names.want = () => []; names.glass = () => {}; names.say = (q, text, more) => { if (q === p && long) say(q, text, { ...more, long }); }; names.labels.put = (l) => { if (!l.key.startsWith('pile ')) put(l); };
    away(f ? 0 : 2); busy(f); staff.wanted = id; s.items.bring(); for (const { what } of GIFTS) await hold(() => s.items.ready(of(what).item ?? what), 20).catch(() => notes.push(`${what} did not come`));
    // (from one place: behind it stands a beam of the house. So it does not go away, it only shows more)
    const { secs: most = 11.5 } = o, mix = (a, b, k) => a + (b - a) * k, view = (k) => { const [[A, a], [B, b]] = DESK, high = mix(a, b, k); return { to: A.map((v, i) => mix(v, B[i], k)), a: 0.8, b: 0.33, high, wide: high, air: 0.05, lens: Math.atan(high / 2 / 9) * 360 / Math.PI, ...o.view }; };
    await look(view(0), f); await secs(1); const from = now; eye.view = () => { eye.k = 1; return T.frame({ ...view(EASE(now - from, 2.6, 7.2)), f }); };
    return film(most, async () => { for (const { at, what } of GIFTS) { await new Promise((r) => setTimeout(r, max(30, (at - (now - from)) * 1000))); const r = await s.office.forAgent('buy', of(what), id); if (!r.ok) notes.push(`${what}: ${r.error?.message}`); } }, o);
  },
  desk: async (o) => { quiet(); away(2); const f = o.f ?? 0; late(f); await look({ to: [-6.0, 0.95, -3.6], a: 0.5, b: 0.17, high: 3.1, wide: o.tall ? 3.3 : 6.4, lens: 26, ...o.view }, f); return still(); },
};

globalThis.shots = {
  async take(name, o = {}) {
    notes.length = 0; out = o.to; size(o); if (!globalThis.filming) { globalThis.filming = true; clock(); } T.room(o.left ?? 0); T.close = o.close ?? 1; T.long = 1; await dressed(); // (long: the eye does not go home by itself after a while)
    return { ...await SHOTS[name](o), notes: [...notes] };
  },
  names: Object.keys(SHOTS),
};
