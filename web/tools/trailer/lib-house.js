// SPDX-License-Identifier: Apache-2.0
// What every shot of the house has at hand (shoot.sh puts this before a shot whose name begins with "house-"). The page is
// "Walk in" with its made-up office; it stands still and the shot moves it, two steps of the world for each picture.
//   AT=6.2 (shoot.sh): a draft, only the picture of this second, as work/rec/draft/<name>.jpg; AT=[0,3,6.2]: several, as <name>-3.0.jpg
const out = [], s = game, G = s.game, { me } = G, { house, eye, tank, light, picture, people, names } = s, S = people.staff, top = house.n, RISE = house.rise, O = globalThis.demoOffice
const { PI, sin, cos, tan, atan2, hypot, min, max, abs, round, ceil } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (t, a = 0, b = 1) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t) }, mix = (a, b, k) => a + (b - a) * k, V = (x = 0, y = 0, z = 0) => me.pos.clone().set(x, y, z)
const W = innerWidth, H = innerHeight, tall = W < H, wait = setTimeout.bind(window), sleep = ms => new Promise(r => wait(r, ms)), named = name => name + (tall ? '-tall' : '')
const { reflect } = await import('/world/engine/light.js'), { MID } = await import('/world/office/plan.js'), { BUTTON, CABIN } = await import('/world/house/moves.js'); O.calm = true // (no story and no life of its own: the shot says what happens)
// more points than the film has, to both sides: thin lines stay calm
const points = k => { picture.share *= k / picture.renderer.getPixelRatio(); picture.size() }; points(globalThis.FINE ?? 2)
const rc = new OffscreenCanvas(W, H), rg = rc.getContext('2d'); rg.imageSmoothingQuality = 'high'
// ---- time. From clock() on the clocks, the waiting and the dice belong to the film: the same shot is the same film each time
let now = 0, runs = false; const later = [], draw = picture.render.bind(picture); let shows = true; picture.render = () => { if (shows) draw() }
const clock = () => { const t0 = Date.now(); let n = 20261229; runs = true; now = 0; Date.now = () => t0 + now * 1000; Math.random = () => (n = n * 48271 % 2147483647) / 2147483647; window.setTimeout = (f, ms = 0, ...a) => ms < 30 ? wait(f, ms, ...a) : (later.push({ at: now + ms / 1000, f: () => f(...a) }), 0) }
const go = (n, input) => { for (let k = 0; k < n; k++) { now += 1 / 60; if (runs) for (const l of later.filter(l => l.at <= now)) { later.splice(later.indexOf(l), 1); l.f() } shows = false; step(1, input) } shows = true }
const look = () => { fresh(); light.near.shadow.needsUpdate = true; draw(); rg.drawImage(picture.renderer.domElement, 0, 0, W, H) }
const jobs = new Set(), send = (path, b) => { const job = Promise.resolve(b).then(b => fetch('/' + path, { method: 'PUT', body: b })); jobs.add(job); job.finally(() => jobs.delete(job)); return job }, save = async (path, type = 'image/jpeg', quality = 0.96) => { send(path, rc.convertToBlob({ type, quality })); while (jobs.size > 3) await Promise.race(jobs) }
const small = (name, from = rc, w = 480, h = 270) => { const o = new OffscreenCanvas(w, h), k = min(w / from.width, h / from.height); o.getContext('2d').drawImage(from, (w - from.width * k) / 2, (h - from.height * k) / 2, from.width * k, from.height * k); keep.push([name, o]) }
// secs of film. fn(t, i) moves things before each picture. hours: every picture in each of these lights, as <name> and <name>-evening: two films of the same seconds
const rec = async (name, secs, fn, { hours = [null], input } = {}) => {
  const n = round(secs * 30), cuts = AT === null ? null : [AT].flat().map(t => min(n - 1, round(t * 30))), last = cuts ? max(...cuts) : n - 1, t0 = performance.now(); let i = 0
  for (; i <= last; i++) {
    fn?.(i / 30, i); go(2, input); if (i % 10 === 0) apart(); if (cuts && !cuts.includes(i)) { if (i % 3 === 0) await sleep(1); continue }
    for (const h of hours) { if (h) hour(h); const own = named(name + (h === 'evening' && hours.length > 1 ? '-evening' : '')); look(); if (cuts || i % 45 === 20) small(`${own} ${(i / 30).toFixed(1)}`); await save(cuts ? `rec/draft/${own}${cuts.length > 1 ? '-' + (i / 30).toFixed(1) : ''}.jpg` : `rec/${own}/${String(i).padStart(4, '0')}.jpg`) }
  }
  await Promise.all(jobs); out.push(`somebody in somebody: ${[...inside].join(', ') || 'nobody'}`); out.push(`${named(name)}: ${i} pictures, ${((performance.now() - t0) / max(1, i)).toFixed(0)} ms each`)
}
// nobody stands in somebody else: whoever does is named at the end
const inside = new Set(), apart = () => { const l = [...S.by.values()].filter(p => p.state !== 'away' && p.lift === undefined && !(p.trip?.how === 'lift')).map(p => [p.soul.id, p.floor, p.at.x, p.at.z, !!p.trip]).concat([['you', me.floor, me.pos.x, me.pos.z, me.mode === 'walk' && me.speed > 0.2]]); for (let i = 0; i < l.length; i++) for (let k = 0; k < i; k++) { const [a, f, x, z, w] = l[i], [b, g, u, v, q] = l[k]; if (f === g && a !== b && hypot(x - u, z - v) < (w || q ? 0.35 : 0.6)) inside.add(`${b} in ${a}`) } }
const once = () => { const did = new Set(); return (t, at, f) => { const key = at.toFixed(2) + f; if (t >= at && !did.has(key)) { did.add(key); f() } } }
// ---- light and view
const flat = { on: false } // on: no darker corners, so that the picture goes over into the web page
const hour = h => { if (house.now !== h || house.stale) { house.hour(h); if (house.balls[h]) { house.stale = false; reflect(light, house.balls[h]) } else house.ball() } if (flat.on) picture.edge.value = 0 }
const both = () => { hour('evening'); hour('day') }
const view = f => { eye.view = () => f(now) }
// a view in which a metre has `fine` points and the place P of the world is at x, y of the picture (0 to 1)
const frame = (P, x, y, fine, { a = 0.27, b = 0.24, lens = 9 } = {}) => { const u = (0.5 - x) * W / fine, v = (y - 0.5) * H / fine; return { to: V(P[0] + cos(a) * u - sin(a) * sin(b) * v, P[1] + cos(b) * v, P[2] - sin(a) * u - cos(a) * sin(b) * v), a, b, lens, r: H / fine / 2 / tan(lens * PI / 360) } }
const at_ = p => { const v = p.clone().project(s.camera); return [(v.x + 1) / 2, (1 - v.y) / 2] }, where = p => { const [x, y] = at_(p); return `${(x * 100).toFixed(1)} % from the left, ${(y * 100).toFixed(1)} % from the top` }
// the whole house: the tip of the rocket and the lowest corner of the ground floor at these heights of the picture (0 to 1), its right edge there, or its middle in the middle
const fit = async ({ from, to, right = null }) => {
  const P = [9.6, top * RISE + 6.96, 1.4]; let f = H * (to - from) / 41.5, x = 0.8, y = from, now_; const put = () => { const v = frame(P, x, y, f); eye.view = () => v; shows = false; game.frame(0); shows = true; now_ = { tip: at_(V(...P)), low: at_(V(15.25, -0.86, 10)), r: at_(V(15.35, RISE, -6.9)), l: at_(V(-12.55, 0, 8.6)) } }
  for (let i = 0; i < 14; i++) { put(); f *= (to - from) / (now_.low[1] - now_.tip[1]); y += from - now_.tip[1]; x += right === null ? 0.5 - (now_.l[0] + now_.r[0]) / 2 : right - now_.r[0] } put(); const pc = v => (v * 100).toFixed(1)
  out.push(`the house: from ${pc(now_.l[0])} to ${pc(now_.r[0])} % of the width, tip ${pc(now_.tip[1])} %, lowest corner ${pc(now_.low[1])} %, ${f.toFixed(2)} points for a metre`)
}
// all corners, also of the floors that are far away; and the fine shapes of these floors, before the first picture
const rich = () => { house.small = { has: () => false, add() {}, delete() {} } }
const fine = async (...floors) => { for (const f of floors) { eye.go('floor', { floor: f, now: true }); G.mode = 'me'; const t = performance.now(); while (!house.close?.includes(f) && performance.now() - t < 25000) { go(3); await sleep(50) } if (!house.close?.includes(f)) out.push(`floor ${f} has not come from near`) } }
// whoever measures how far away somebody is (hats, soft shadows, how many corners a robot has) gets this answer in metres
const near = m => { const u = eye.update.bind(eye); eye.update = dt => { u(dt); eye.eyes.position.copy(eye.at).addScaledVector(s.camera.position.clone().sub(eye.at).normalize(), m) } }
// until everybody has the hat and the things that are theirs (they come later than the house)
const dressed = async () => { const here = () => s.items.here && s.items.grow.value >= 1, t = performance.now(); while (!here() && performance.now() - t < 25000) { go(6); await sleep(30) } for (let i = 0; i < 20; i++) { go(6); await sleep(4) } if (!here()) out.push('the hats have not come') }
// the land without the lawn and the trees on the left side of the house: there the words of the web page stand. right: also without those on the right, and the lawn in front ends there (tools/house/top.js: lawn, crown)
const land = on => { for (const way of ['few', 'tiny']) for (const m of house.sets[way].ground ?? []) m.layers.mask = on ? 1 : 0 }, mow = ({ left = -9.2, right = null } = {}) => {
  const Y = -0.88, trees = [[-16.4, 18.0], ...(right === null ? [] : [[21.4, 18.2]])], off = (x, y, z) => y > Y + 0.004 && (x < -18.2 || right !== null && x > 21.2 && z < 14 || y > Y + 0.3 && trees.some(([a, b]) => hypot(x - a, z - b) < 2.6)), done = new Set()
  for (const way of ['few', 'tiny']) for (const m of house.sets[way].ground ?? []) {
    const P = m.geometry.attributes.position, I = m.geometry.index, l = I.array, leaf = m.name.endsWith('leaf'), out_ = i => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); return off(x, y, z) || leaf && z > 13.8 && y < Y + 0.4 && (x < left || right !== null && x > right) }
    for (let i = 0; i < l.length; i += 3) if (out_(l[i]) || out_(l[i + 1]) || out_(l[i + 2])) l[i + 1] = l[i + 2] = l[i]; I.needsUpdate = true
    if (leaf || done.has(P)) continue; done.add(P); for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i), x = P.getX(i); if (z < 13.8 || abs(y - Y) < 0.003 || y < Y - 0.06 || y > Y + 0.16) continue; if (x < left) P.setX(i, left); else if (right !== null && x > right) P.setX(i, right) } P.needsUpdate = true
    // the ground is dark where a lawn lay on it: there it gets the light of the nearest place beside the lawns
    const { data } = m.geometry.attributes.bake00, B = data.array, wide = data.stride, lawns = [[-27.5, -18.5, -9.5, 13.5], [-17.85, -1.35, 14.15, 20.65], [6.35, 22.85, 14.15, 20.65], [21.5, 30.5, -11, 13]], on = (x, z) => lawns.some(([a, b, c, d]) => x > a - 0.9 && x < b + 0.9 && z > c - 0.9 && z < d + 0.9), bare = (x, z) => x < left || right !== null && x > right, flat = [], dark = []
    for (let i = 0; i < P.count; i++) { if (abs(P.getY(i) - Y) > 0.003) continue; const x = P.getX(i), z = P.getZ(i); if (!on(x, z)) flat.push(i); else if (bare(x, z)) dark.push(i) } const was = B.slice()
    for (const i of dark) { const x = P.getX(i), z = P.getZ(i); let best = flat[0], far = 1e9; for (const k of flat) { const d = hypot(P.getX(k) - x, P.getZ(k) - z); if (d < far) { far = d; best = k } } for (let c = 8; c < wide; c++) B[i * wide + c] = was[best * wide + c] }
    // and left of the house it is soon as plain as far away
    const plain = flat.reduce((a, i) => P.getX(i) < P.getX(a) ? i : a, flat[0]); for (let i = 0; i < P.count; i++) { if (abs(P.getY(i) - Y) > 0.003) continue; const x = P.getX(i), z = P.getZ(i); if (x > left) continue; const k = smooth(hypot(max(0, -13 - x), max(0, z - 13.8, -7 - z)), 0, 5); for (let c = 8; c < wide; c++) B[i * wide + c] = round(mix(B[i * wide + c], was[plain * wide + c], k)) } data.needsUpdate = true
  }
}
// every move of the crowd goes a whole number of times into so many seconds: after them everybody looks as before
const even = secs => { const { crowd } = people, own = crowd.record.bind(crowd); crowd.record = p => { const r = own(p); r[11] = max(1, round(r[11] * secs)) / secs; return r } }
// the small signs over what the office is saving up for are for whoever plays, not for a film
{ const put = names.labels.put.bind(names.labels); names.labels.put = l => { if (!l.key.startsWith('fund ')) put(l) } }
const quiet = () => { names.want = () => []; names.say = () => {}; names.labels.put = () => {} } // no names, no words, no signs
// ---- people. In a break chance says where somebody goes; here the film does
const does = { sip: ['sip', 0.8, 'content'], sit: ['sit', 0.7, 'content'], idle: ['idle', 1, 'happy'], talk: ['talk', 0.85, 'happy'], cheer: ['cheer', 0.8, 'joy'], pong: ['pong', 1, 'excited'], type: ['type', 1, 'focus'] }, plan = new Map(), calm_ = new Map(), own = S.goal.bind(S), who = id => S.by.get(id); S.goal = (p, t) => p.visit ?? plan.get(p.soul.id) ?? (calm_.get(p)?.[0] === p.state ? calm_.get(p)[1] : own(p, t))
// id goes to the k-th place on floor f where one can do this (house/plan.js: SPOTS), or is there at once
const goes = (id, f, what, k = 0, { at = false, clip, mood, hurry } = {}) => { const place = house.byFloor[f][0], [q, i] = S.spots(place).map((q, i) => [q, i]).filter(([q]) => q.what === what)[k], [c, speed, m] = does[clip ?? q.clip] ?? does.idle; for (const p of S.by.values()) if (p !== who(id) && p.goal?.place === place && p.goal.i === i) desk(p.soul.id) /* (whoever sat there goes to work) */; plan.set(id, { key: `film ${f} ${what} ${k} ${clip}`, place, i, clip: c, speed, mood: mood ?? m, hurry }); S.aim(who(id), at) }
// id stands at x, z of floor f and looks at a place
const stands = (id, f, x, z, [ax, az], { at = true, clip = 'idle', mood = 'wonder', hurry } = {}) => { plan.set(id, { key: `film ${f} ${x} ${z} ${clip}`, place: house.byFloor[f][0], x, z: z + MID, turn: atan2(ax - x, az - z), clip, speed: 1, mood, hurry }); S.aim(who(id), at) }
// from now on nobody has a new idea of their own
const settled = () => { for (const p of S.by.values()) if (!plan.has(p.soul.id) && !p.visit && p.goal) calm_.set(p, [p.state, p.goal]) }
// nor is there any news about them: whoever works goes on working. Only the film can say something else, about the ones it names
const still = (...but) => { for (const p of S.by.values()) if (!plan.has(p.soul.id) && !but.includes(p.soul.id)) { const { state } = p; Object.defineProperty(p, 'state', { get: () => state, set() {}, configurable: true }) } }
// whoever is on the way is there now
const arrived = () => { for (const p of S.by.values()) if (p.trip) S.aim(p, true) }
// one sits at one's own desk and works
const seated = () => { const d = S.desk(s.link.me); me.at(d.place.floor, d.spot.x, d.spot.z - MID, d.spot.turn); s.office.sit() }
const desk = id => { plan.delete(id); who(id).state = 'working'; S.aim(who(id)) }
// id rides in the cabin of the lift, and where the lift is, path says: a number of floors
const rider = (id, path, open = () => 0) => { const p = who(id), { cabin } = house, trip = { at: V(CABIN.x, 0, CABIN.z), turn: 0.35, how: 'lift', leg: 'ride', waited: 0, over: false, floor: 0, from: { inside: true }, to: { floor: 0 }, drop() {}, step() { this.floor = cabin.y; this.at.y = cabin.y * RISE + 0.02 } }; cabin.step = () => { cabin.y = path(now); cabin.door = open(now) }; cabin.step(); p.goal ??= {}; p.state = 'around'; plan.set(id, p.goal); p.trip = trip; p.place = null; S.trips.add(p); trip.step(); return p }
const fuel = k => { const f = O.flight; f.fuel = round(f.goal * k); O.tell(['flight']); tank.shown = true; tank.litres = [f.fuel, f.goal]; tank.set(k, { now: true }) }
const end = async file => { window.setTimeout = wait; globalThis.notes = out; await done(file) }
