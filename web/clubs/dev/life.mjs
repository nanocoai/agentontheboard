// SPDX-License-Identifier: Apache-2.0
// Makes something happen in a test club, over the same doors as a phone or a page (tools/club.sh must run):
//   node web/clubs/dev/life.mjs padel week                    everybody moved this week: minutes, coins, stats, a tank that fills
//   node web/clubs/dev/life.mjs padel move ada 25             Ada moved 25 minutes more today: a spark
//   node web/clubs/dev/life.mjs padel tell ben 40 [running]   Ben tells the club, without a photo: somebody has to approve it
//   node web/clubs/dev/life.mjs padel approve cleo            Cleo approves everything that waits for her
//   node web/clubs/dev/life.mjs padel match | practice ada    the club's match now | Ada's team against robots
//   node web/clubs/dev/life.mjs padel bet ben ada 20          Ben challenges Ada for 20 coins    … yes ada: she takes it
//   node web/clubs/dev/life.mjs padel launch ada              the bell, the whistle (the tank must be full: `full` moves everybody until it is)
//   node web/clubs/dev/life.mjs padel loop [seconds]          all of it, one thing after the other, until it is stopped
const [club = 'padel', what = 'week', ...more] = process.argv.slice(2), base = process.env.OFFICE ?? `http://127.0.0.1:${club === 'soccer' ? 8495 : 8494}`, DAY = 86_400_000
const ask = async (as, path, body) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-office-as': as, ...(body && { 'content-type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) }), t = await r.text(); let v; try { v = JSON.parse(t) } catch { v = t.slice(0, 200) } if (!r.ok) throw Error(`${path} ${r.status}: ${v?.error?.message ?? v?.message ?? t.slice(0, 200)}`); return v }
const act = (as, type, fields = {}) => ask(as, '/v0/actions', { spec: 'agent-office-feed/0.1', id: crypto.randomUUID(), type, ...fields }).then(r => { if (r.ok === false) throw Error(r.error?.message); return r })
const feed = () => ask('ada', '/v0/feed'), zone = (await feed()).office.timezone, day = (n = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(Date.now() - n * DAY), dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647, sleep = s => new Promise(r => setTimeout(r, s * 1000))
const people = async () => (await feed()).people.filter(p => p.kind !== 'agent').map(p => p.id), kinds = club === 'soccer' ? ['soccer', 'running', 'cycling', 'strength'] : ['padel', 'tennis', 'running', 'swimming']
const moved = async (who, n, minutes, kind) => ask(who, '/v0/activity', { source: 'health_connect', days: [{ date: day(n), active_minutes: Math.max(0, Math.round(minutes)), sessions: minutes >= 1 ? [{ kind, minutes: Math.max(1, Math.round(minutes * 0.8)) }] : [] }] })
const today = async who => (await ask(who, `/v0/activity?from=${day()}&to=${day()}`)).days.filter(d => d.source === 'health_connect').reduce((a, d) => a + d.active_minutes, 0)
const do_ = {
  async week() { const r = dice(41); for (const [i, p] of (await people()).entries()) for (let n = 6; n >= 0; n--) if (r() < 0.82 - i * 0.05) await moved(p, n, 14 + r() * 62, kinds[r() * 4 | 0]); console.log('a week of movement for', (await people()).length) },
  async move(who = 'ada', minutes = 20, kind = kinds[0]) { const was = await today(who); await moved(who, 0, was + +minutes, kind); console.log(who, 'today', was, '→', was + +minutes) },
  async tell(who = 'ben', minutes = 40, kind = kinds[0]) { const t = await ask(who, '/v0/board/proofs', { date: day(), minutes: +minutes, kind, text: 'That was fun!' }); console.log(who, 'told the club:', t.id, t.proof?.state) },
  async approve(who = 'cleo') { const f = await ask(who, '/v0/feed'), l = f.activity?.[who]?.proofs?.approve ?? []; for (const p of l) await ask(who, `/v0/board/threads/${p.thread}/replies`, { body: 'Well done!', approve: true }); console.log(who, 'approved', l.length) },
  async match(who = 'ada') { await act(who, 'play_now'); console.log('the match is on') }, async practice(who = 'ada', level = 'normal') { await act(who, 'practice', { level }); console.log('practice is on') },
  async bet(from = 'ben', to = 'ada', stake = 0) { await act(from, 'challenge', { person: to, stake: +stake }); console.log(from, 'challenged', to, 'for', stake) },
  async yes(who = 'ada') { const c = (await feed()).matches.challenges.find(c => c.to === who && c.state === 'open'); if (!c) throw Error('nobody asked'); await act(who, 'accept', { challenge: c.id }); console.log(who, 'takes it:', c.id) },
  async full() { for (let k = 0; k < 40; k++) { const f = (await feed()).flight; if (!f || f.ready) return console.log(f ? `full: ${f.fuel} of ${f.goal}` : 'this club has no tank'); for (const p of await people()) for (let n = 0; n < 7; n++) await moved(p, n, 20 + k * 12, kinds[0]).catch(() => {}) } },
  async launch(who = 'ada') { await act(who, 'launch'); console.log('the countdown runs') },
  async loop(s = 9) { const r = dice(Date.now() % 2147483646 || 7), l = await people(), one = () => l[r() * l.length | 0]; for (;;) { const d = r(); await (d < 0.62 ? do_.move(one(), 4 + r() * 18) : d < 0.74 ? do_.tell(one(), 20 + r() * 40 | 0) : d < 0.86 ? do_.approve(one()) : d < 0.92 ? do_.match() : do_.bet(one(), one(), r() < 0.5 ? 0 : 10)).catch(e => console.log('(no:', e.message + ')')); await sleep(+s) } }
}
if (!do_[what]) { console.error('what?', Object.keys(do_).join(' ')); process.exit(2) } try { await do_[what](...more) } catch (e) { console.error(e.message); process.exit(1) }
