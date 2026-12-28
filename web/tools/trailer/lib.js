// SPDX-License-Identifier: Apache-2.0
// What every shot has at hand (shoot.sh puts this before the shot). The page stands still and the shot moves it: step(n)
// goes on by n steps of the world, 60 to a second (tools/lib/film.js).
const out = [], sleep = ms => new Promise(r => setTimeout(r, ms)), g = game.game, me = g.me, L = game.link, S = game.people.staff, FHt = 4.2, H = game.tower.floors * 4.2, C = Math.cos, N = Math.sin
const smooth = (t, a = 0, b = 1) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t) }, mix = (a, b, k) => a + (b - a) * k
const Wd = innerWidth, Hd = innerHeight, rc = new OffscreenCanvas(Wd, Hd), rg = rc.getContext('2d'); rg.imageSmoothingQuality = 'high'
// one picture of the film, as a file
const grab = async (name, i) => { fresh(); step(1); rg.drawImage(game.picture.renderer.domElement, 0, 0, Wd, Hd); const b = await rc.convertToBlob({ type: 'image/jpeg', quality: 0.96 }); await fetch(`/rec/${name}/${String(i).padStart(4, '0')}.jpg`, { method: 'PUT', body: b }) }
// secs of film: fn(t, i) moves things before each picture; 30 pictures a second, two steps of the world each
const rec = async (name, secs, fn, input) => { const n = Math.round(secs * 30), t0 = performance.now(); for (let i = 0; i < n; i++) { fn?.(i / 30, i); step(1, input); await grab(name, i); if (i % 45 === 20) { const o = new OffscreenCanvas(480, 270); o.getContext('2d').drawImage(rc, 0, 0, 480, 270); keep.push([`${name} ${(i / 30).toFixed(1)}`, o]) } } out.push(`${name}: ${n} pictures, ${((performance.now() - t0) / n).toFixed(0)} ms each`) }
const camera = (f, fov = 40) => { game.view.own = c => { const [at, to, z = fov, roll = 0] = f(); c.position.set(...at); c.up.set(N(roll), C(roll), 0); c.lookAt(...to); if (Math.abs(c.fov - z) > 0.01) { c.fov = z; c.updateProjectionMatrix() } } }
const ready = async () => { g.greet = null; if (L) { for (const p of L.feed.people) p.name = p.name.replace(' Example', ''); S.sync() } await game.tower.all(); step(30); await sleep(400); step(30) }
const tell = (o = {}) => { L.feed.flight = { number: 4, goal: 480, fuel: 316, ready: false, since: new Date().toISOString(), by: {}, next: null, flown: [], ...o }; L.tell('feed', new Set(['flight'])) }
// who waits for ada: one question with a friendly title. Only on this page: nothing is told to the server
const wait = (from, title, mins = 3) => ({ id: 'w_film_' + from, from, to: ['ada'], since: new Date(Date.now() - mins * 60000).toISOString(), kind: 'question', subject: { kind: 'thread', ref: 't-film-' + from, title }, text: title, visibility: 'public', penalty: { now: 0, cap: 6, clock_seconds: mins * 60, grace_seconds: 14400 } })
const waits = l => { L.feed.waits = l; L.tell('feed', new Set(['waits'])) }
