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
const jobs = new Set();
async function save(i, kind = 'jpeg') {
  picture.renderer._nodes?.nodeFrame?.update(); light.near.shadow.needsUpdate = true; draw(); pen.drawImage(picture.renderer.domElement, 0, 0, card.width, card.height);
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
const FRONT = { wide: { to: [1.55, 0.74, 0.85], a: -0.38, b: 0.4, high: 5.6, wide: 9.4, lens: 22 }, tall: { to: [0.1, 1.1, 1.5], a: 0.28, b: 0.3, high: 4.3, wide: 6.0, lens: 22 } };
async function meet(o) {
  const { who: id = 'scout', names = ['scout', 'beep', 'wrench', 'sprout'] } = o; s.names.say = () => {}; s.names.glass = () => {}; await deed('push', { who: id });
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
/** Nobody has the eyes closed in this picture. */
const awake = async () => { for (const p of [...people.all, G.me]) if (p.robot) { p.robot.blink = 1; p.robot.lid = 1; } await go(12); };

// ---- the shots
const FLOOR = { // how one looks at a floor that the team has built: { to, from the side, from above, so many metres high and wide }
  pool: { to: [4.6, 1.7, 0.4], a: 0.34, b: 0.36, high: 13.4, wide: 20.6, lens: 20 }, cinema: { to: [2.6, 1.3, 0.6], a: 0.42, b: 0.42, high: 12, wide: 19, lens: 20 }, any: { to: [2.4, 1.2, 0.8], a: 0.4, b: 0.42, high: 12, wide: 19, lens: 20 },
};
const CUTS = [[0.9, 4.65], [6.6, 9.8], [12.22, 15.42]]; // the best seconds of the crane, for a phone that waits for them. (Each part lies in one of the show's own shots, house/grow.js: a cut of mine just before one of its own looks like a jerk)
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
  // the first screen: a colleague's AI agent needs me and has come over; and the moment after its merge. The words are the page's own, so nobody says any here
  nudge: async (o) => { await meet(o); await awake(); return still(); },
  merged: async (o) => { cheer(await meet(o)); await secs(o.at ?? 0.2); await awake(); return still(); },
  desk: async (o) => { quiet(); away(2); const f = o.f ?? 0; late(f); await look({ to: [-6.0, 0.95, -3.6], a: 0.5, b: 0.17, high: 3.1, wide: o.tall ? 3.3 : 6.4, lens: 26, ...o.view }, f); return still(); },
};

globalThis.shots = {
  async take(name, o = {}) {
    notes.length = 0; out = o.to; size(o); if (!globalThis.filming) { globalThis.filming = true; clock(); } T.room(o.left ?? 0); T.close = o.close ?? 1; T.long = 1; await dressed(); // (long: the eye does not go home by itself after a while)
    return { ...await SHOTS[name](o), notes: [...notes] };
  },
  names: Object.keys(SHOTS),
};
