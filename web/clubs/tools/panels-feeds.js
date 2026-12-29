// SPDX-License-Identifier: Apache-2.0
// Made-up feeds for the panels, whole ones, as the server of a club sends them (spec/docs/): the same club at different moments. The
// test page (panels.html?fake=filling) and the tests (test/panels*.test.mjs) use them. Nobody in here exists.
//   made('padel', 'filling', { now })      states: fresh filling full closed ready countdown soon live over waits empty one long crowd
//   line(feed)                             a line to a server that does not exist: it answers every deed with yes, and changes its feed
const MIN = 60_000, DAY = 86_400_000, iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z')
export const STATES = ['fresh', 'filling', 'full', 'closed', 'ready', 'countdown', 'soon', 'live', 'over', 'waits', 'empty', 'one', 'long', 'crowd']
const FOLK = [['ada', 'Ada'], ['ben', 'Ben'], ['cleo', 'Cleo'], ['dora', 'Dora'], ['eve', 'Eve'], ['finn', 'Finn'], ['gia', 'Gia'], ['hugo', 'Hugo'], ['iris', 'Iris'], ['jon', 'Jon'], ['kai', 'Kai']], CAST = ['mint', 'coral', 'sky', 'gold', 'violet', 'blue'], HUE = { mint: '#3fcf9f', coral: '#ff6a5c', sky: '#4cc3f7', gold: '#e7b13d', violet: '#9a7bff', blue: '#4a7dff' }
const LONG = ['Maximiliana-Alexandrina von und zu Hohenbergstein-Wolkenstein', 'Bartholomäus Wolfeschlegelsteinhausenbergerdorff', 'שירה לדוגמה־בן־דוד', 'عبد الرحمن المثالي', '王小明', 'A', 'Dr. Ingeborg Example-Example', 'x'.repeat(60)]
const LEVELS = [[0, 'Rookie'], [150, 'Amateur'], [500, 'Regular'], [1200, 'Semi-pro'], [2500, 'Pro'], [4500, 'Star'], [8000, 'Legend']].map(([xp, name]) => ({ xp, name }))
// id name tab price rarity slot level sport
const SHOP = `cap|Cap|wear|25|common|hat|1
beanie|Beanie|wear|30|common|hat|1
headphones|Studio headphones|wear|45|rare|hat|1
shades|Shades|wear|50|rare|hat|1
top-hat|Top hat|wear|85|rare|hat|2
wizard-hat|Wizard hat|wear|140|epic|hat|3
crown|Crown|wear|240|legendary|hat|4
backpack|Backpack|wear|40|common|back|1
cape|Cape|wear|95|rare|back|2
jetpack|Jetpack|wear|175|epic|back|3
wings|Wings|wear|260|legendary|back|4
ring-aura|Ring aura|wear|35|common|aura|1
sparkles|Sparkles|wear|75|rare|aura|2
lightning|Lightning|wear|150|epic|aura|3
galaxy|Galaxy|wear|260|legendary|aura|4
turtle|Turtle|pets|35|common|pet|1
hamster|Hamster|pets|40|common|pet|1
corgi|Corgi|pets|60|rare|pet|2
robot-dog|Robot dog|pets|150|epic|pet|3
dragon|Dragon|pets|280|legendary|pet|4
rk-basic|Basic One|racket|30|common||1|padel
rk-soft|Soft Touch|racket|55|common||1|padel
rk-control|Control Nine|racket|95|rare||2|padel
rk-carbon|Carbon Bolt|racket|140|rare||2|padel
rk-tour|Tour Pro|racket|190|epic||3|padel
rk-golden|Golden Ace|racket|260|legendary||4|padel
headband|Headband|kit|15|common|hat|1
wristbands|Wristbands|kit|20|common|hands|1
court-shoes|Court shoes|kit|35|common|feet|1|padel
court-shoes-pro|Pro court shoes|kit|110|epic|feet|3|padel
sport-shades|Sport shades|kit|50|rare|hat|1|padel
padel-bag|Padel bag|kit|40|common|back|1|padel
tour-bag|Tour bag|kit|95|rare|back|2|padel
medal-bronze|Bronze medal|trophies|20|common|shelf|1
medal-silver|Silver medal|trophies|50|rare|shelf|2
medal-gold|Gold medal|trophies|110|epic|shelf|3
padel-trophy|Padel trophy|trophies|150|epic|shelf|3|padel
move-airplane|Airplane|moves|70|rare|celebration|2
move-backflip|Backflip|moves|160|epic|celebration|3
move-knee-slide|Knee slide|moves|45|rare|celebration|1|soccer
shirt-classic|Classic shirt|kit|30|common|shirt|1|soccer
shirt-stripes|Striped shirt|kit|55|rare|shirt|1|soccer
shirt-hoops|Hooped shirt|kit|65|rare|shirt|2|soccer
shirt-sash|Sash shirt|kit|85|rare|shirt|2|soccer
shirt-halves|Halves shirt|kit|120|epic|shirt|3|soccer
shirt-keeper|Keeper shirt|kit|50|rare|shirt|1|soccer
boots-classic|Classic boots|kit|30|common|feet|1|soccer
boots-blaze|Blaze boots|kit|75|rare|feet|2|soccer
boots-gold|Golden boots|kit|240|legendary|feet|4|soccer
keeper-gloves|Keeper gloves|kit|45|rare|hands|1|soccer
scarf-stripes|Club scarf|fans|25|common|neck|1|soccer
scarf-blocks|Block scarf|fans|45|rare|neck|1|soccer
flag-cape|Flag cape|fans|35|common|back|1|soccer
flag-pole|Big flag|fans|90|rare|back|2|soccer
match-ball|Match ball|trophies|25|common|shelf|1|soccer
golden-ball|Golden ball|trophies|160|epic|shelf|3|soccer
club-cup|Club cup|trophies|250|legendary|shelf|4|soccer`.split('\n').map(l => { const [id, name, tab, price, rarity, slot, level_min, only] = l.split('|'); return { id, item: `default:${id}`, name, tab, price: +price, rarity, ...(slot && { slot }), level_min: +level_min, only } })
const TABS = [['racket', 'Rackets'], ['kit', 'Kit'], ['fans', 'Fan gear'], ['wear', 'Wear'], ['moves', 'Moves'], ['trophies', 'Trophies'], ['pets', 'Pets'], ['desk', 'Desk']].map(([id, name]) => ({ id, name }))
// numbers that look like chance and are always the same
const dice = seed => () => (seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0, ((seed ^ seed >>> 13) >>> 0) / 2 ** 32)

// what happened in the club: the names stand in isolates, as the server writes them
function happened(ids, now, sport) {
  const n = i => `\u2068${(ids[i % ids.length])[0].toUpperCase()}${ids[i % ids.length].slice(1)}\u2069`, e = (h, kind, actor, text, more) => ({ id: `e${Math.round(1000 - h)}`, at: iso(now - h * 3600_000), kind, actor: ids[actor % ids.length], text, source: 'office', ...more }), l = [
    e(1, 'purchase', 2, `${n(2)} bought Top hat`), e(3, 'post', 1, 'x', { source: 'board', subject: { ref: 'board:t_a', title: sport === 'soccer' ? 'Who comes to the park on Sunday morning?' : 'I have a court on Sunday at ten. Who plays?' } }), e(5, 'level_up', 3, `${n(3)} reached level 3`), e(26, 'match_result', 1, `${n(1)} beat ${n(4)} 5–3`, { targets: [ids[4 % ids.length]] }), e(50, 'launched', 1, `${n(1)} launched flight 2`, { subject: { kind: 'other', ref: 'flight-2' } }), e(75, 'joined', 7, `${n(7)} joined the club`), e(76, 'hello', 2, `${n(2)} said hello to ${n(7)}`), e(190, 'launched', 2, `${n(2)} launched flight 1`, { subject: { kind: 'other', ref: 'flight-1' } })
  ]; return ids.length > 1 ? l.reverse() : []
}

// ---- a match, told moment by moment
function story(sport, home, away, r) {
  const T = [], C = [], say = text => C.push({ moment: T.length - 1, text }), n = id => `\u2068${id.replace('bot:', '')[0].toUpperCase()}${id.replace('bot:', '').slice(1)}\u2069`, H = `\u2068${home.name}\u2069`, A = `\u2068${away.name}\u2069`, pick = l => l[Math.floor(r() * l.length)]; let t = 0; const at = v => +v.toFixed(1)
  if (sport === 'soccer') {
    const score = [0, 0]; T.push({ t: 0, minute: 0, kind: 'kickoff', side: 'home', by: home.players.at(-1).id, to: home.players[0].id, at: [0.5, 0.5], end: [0.42, 0.38] }); say(`We are under way: ${H} against ${A}.`); t = 2; const long = 200, goals = new Set([9, 27, 41])
    for (let i = 1; t < long - 4; i++) { const minute = Math.floor(t / long * 90), side = r() < 0.55 ? 'home' : 'away', S = side === 'home' ? home : away, by = pick(S.players).id, p = [+(0.2 + r() * 0.6).toFixed(3), +(0.1 + r() * 0.8).toFixed(3)]
      if (Math.abs(t - long / 2) < 3 && !T.some(m => m.kind === 'half_time')) { T.push({ t: at(t), minute: 45, kind: 'half_time', score: [...score] }); say(`Half time. ${H} ${score[0]}–${score[1]} ${A}.`); t += 6; continue }
      if (goals.has(i)) { const k = i === 27 ? 1 : 0, G = k ? away : home, who = G.players.at(-1).id, by2 = G.players.at(-2).id; T.push({ t: at(t), minute, kind: 'shot', side: k ? 'away' : 'home', by: who, at: p, end: [k ? 0 : 1, 0.5], result: 'goal' }); t += 1; score[k]++; T.push({ t: at(t), minute, kind: 'goal', side: k ? 'away' : 'home', by: who, assist: by2, at: [k ? 0 : 1, 0.5], score: [...score] }); say(`Goal! ${n(by2)} sets up ${n(who)}: ${score[0]}–${score[1]}. What a finish!`); t += 5; continue }
      const kind = pick(['pass', 'pass', 'dribble', 'tackle', 'shot', 'save']); T.push({ t: at(t), minute, kind, side, by, ...(kind === 'pass' && { to: pick(S.players).id }), at: p, end: p, ...(kind === 'shot' && { result: 'wide' }) }); if (kind === 'save') say(`What a save from ${n(by)}!`); else if (kind === 'shot' && r() < 0.5) say(`${n(by)} tries it from far. Just wide.`); t += 1.6 + r() * 1.6 }
    T.push({ t: long, minute: 90, kind: 'end', score: [...score] }); say(`That is it: ${H} ${score[0]}–${score[1]} ${A}. ${n(home.players.at(-1).id)} was everywhere.`); return { timeline: T, lines: C, duration: long, score }
  }
  const s = { sets: [0, 0], games: [0, 0], points: [0, 0] }, copy = () => structuredClone(s), P = ['0', '15', '30', '40']; T.push({ t: 0, d: 3, kind: 'start', score: copy() }); say(`Play! ${H} against ${A}, one set to 6 games.`); t = 3; const all = [home, away]
  for (let g = 1; s.games[0] < 6 && s.games[1] < 6 && g < 11; g++) { s.points = [0, 0]; for (;;) { const k = r() < (g % 3 === 0 ? 0.38 : 0.57) ? 0 : 1, how = pick(['winner', 'smash', 'volley', 'error']), by = pick(all[how === 'error' ? 1 - k : k].players).id, shots = 2 + Math.floor(r() * 9), d = 1 + 0.5 * shots; s.points[k]++; const over = s.points[k] > 3; T.push({ t: at(t), d: at(d), kind: 'point', set: 1, game: g, serve: pick(all).players[0].id, side: k ? 'away' : 'home', how, by, shots, ...(shots > 7 && { highlight: true }), score: copy() }); if (how === 'smash') say(`Smash from ${n(by)}! ${over ? '' : `${H} ${P[s.points[0]]}–${P[s.points[1]]} ${A}.`}`); else if (shots > 8) say(`What a rally: ${shots} shots, and ${how === 'error' ? `${n(by)} puts it in the net` : `${n(by)} ends it`}.`); t += d; if (over) { s.games[k]++; s.points = [0, 0]; T.push({ t: at(t), d: 1.5, kind: 'game', set: 1, game: g, side: k ? 'away' : 'home', score: copy() }); say(`Game to ${k ? A : H}: ${H} ${s.games[0]}–${s.games[1]} ${A}.`); t += 1.5; break } } }
  const k = s.games[0] > s.games[1] ? 0 : 1, sets = [[...s.games]]; s.sets[k]++; T.push({ t: at(t), d: 4, kind: 'set', set: 1, side: k ? 'away' : 'home', score: copy() }); t += 4; T.push({ t: at(t), d: 0, kind: 'end', side: k ? 'away' : 'home', score: copy() }); say(`Set and match: ${k ? A : H}, ${sets[0][k]}–${sets[0][1 - k]}.`); return { timeline: T, lines: C, duration: at(t), score: [...s.sets], sets }
}

export function made(sport = 'padel', state = 'filling', { now = Date.now(), me = 'ada' } = {}) {
  const r = dice(sport === 'soccer' ? 77 : 41), soccer = sport === 'soccer', many = { empty: 1, one: 1, crowd: 60, fresh: 6 }[state] ?? (soccer ? 11 : 8), day = (t = now) => iso(t).slice(0, 10), empty = state === 'empty', fresh = state === 'fresh' || empty
  const folk = Array.from({ length: many }, (_, i) => { const [id, name] = FOLK[i] ?? [`p${i}`, `${['Lu', 'Mo', 'Nia', 'Ola', 'Pia', 'Quin', 'Rob', 'Sue', 'Tim', 'Uma', 'Vic', 'Wes'][i % 12]} ${i}`], cast = CAST[i % 6]; return { id, name: state === 'long' ? LONG[i % 8] : `${name} Example`, kind: 'human', avatar: { cast: `default:bot-${cast}`, colour: HUE[cast], ...(i % 3 === 1 && { worn: { hat: 'cap', ...(soccer ? { neck: 'scarf-stripes' } : { racket: 'rk-soft' }) } }) }, joined_at: iso(now - (fresh ? 0.1 : 30) * DAY), ...((state === 'fresh' ? i === 0 : i === many - 1 && many > 5) && { new_until: iso(now + 5 * DAY) }) } })
  const ids = folk.map(p => p.id), half = Math.ceil(many / 2), T = soccer ? [['home', 'Suns', '#ff8a3d'], ['away', 'Moons', '#3d6bff']] : [['home', 'Lanterns', '#ff9d4d'], ['away', 'Tides', '#4a8dff']], teams = T.map(([id, name, colour], k) => ({ id, name: state === 'long' ? `${name} of the Very Long Harbour Road` : name, colour, people: ids.filter((_, i) => many === 1 ? k === 0 : i % 2 === k), bots: [] })), size = soccer ? 5 : 2, BOTS = ['pixel', 'nova', 'bolt', 'echo', 'zip', 'doodle', 'hex', 'moss', 'juno', 'kit'], bots = []
  const today = Object.fromEntries(folk.map((p, i) => [p.id, i ? fresh ? 0 : [0, 61, 50, 71, 0, 17, 33, 0, 25, 0, 48][i % 11] : { fresh: 0, empty: 0, one: 12, filling: 12, waits: 7, soon: 34, full: 90, closed: 20, over: 46 }[state] ?? 12])), week = Object.fromEntries(folk.map((p, i) => [p.id, fresh ? 0 : today[p.id] + [163, 210, 120, 95, 240, 40, 66, 12, 140, 180, 75][i % 11]])), xp = Object.fromEntries(folk.map((p, i) => [p.id, fresh ? 0 : 203 + week[p.id] * (i % 4) + i * 37]))
  const stat = i => fresh ? { stamina: 15, speed: 15, power: 15, form: 15, overall: 15 } : (([a, b, c, d]) => ({ stamina: a, speed: b, power: c, form: d, overall: Math.round((a + b + c + d) / 4) }))([0, 1, 2, 3].map(k => 24 + Math.floor((Math.sin(i * 7.1 + k * 2.3) + 1) * 30))), level = x => { let n = 1; while (LEVELS[n] && LEVELS[n].xp <= x) n++; const a = LEVELS[n - 1], b = LEVELS[n]; return { n, name: a.name, progress: b ? +((x - a.xp) / (b.xp - a.xp)).toFixed(3) : 1, next_xp: b?.xp ?? null } }
  const side = k => { const t = teams[k], l = t.people.slice(0, size).map(id => ({ id, stats: stat(ids.indexOf(id)) })); while (l.length < size) { const n = BOTS[bots.length % 10], b = { id: `bot:${n}`, bot: true, name: n[0].toUpperCase() + n.slice(1), cast: `default:bot-${CAST[(bots.length + 2) % 6]}`, level: 'normal', stats: stat(bots.length + 3) }; bots.push(b); t.bots.push(b.id); l.push(b) } const roles = soccer ? ['gk', 'def', 'def', 'mid', 'fwd'] : ['right', 'left']; return { team: t.id, name: t.name, colour: t.colour, players: l.map((p, i) => ({ ...p, role: roles[i] })), bench: t.people.slice(size) } }, home = side(0), away = side(1), sat = now + 2 * DAY + 5 * 3600_000
  const match = (id, at, how) => { const o = { id, kind: 'weekly', sport, state: 'scheduled', at: iso(at), format: soccer ? { team_size: 5 } : { sets: 1, games: 6, tiebreak_at: 6, golden_point: true }, home: structuredClone(home), away: structuredClone(away) }; if (how === 'scheduled') return o; const s = story(sport, home, away, dice(id.length * 91 + 5)); Object.assign(o, { state: how, ends_at: iso(at + s.duration * 1000), duration: s.duration, engine: 1, seed: 1, timeline: s.timeline, commentary: { lines: s.lines } }); if (how === 'done') { const [a, b] = s.score; Object.assign(o, { score: s.score, ...(s.sets && { sets: s.sets }), ...(a === b ? { draw: true } : { winner: a > b ? 'home' : 'away' }), best: home.players.at(-1).bot ? undefined : home.players.at(-1).id, rewards: Object.fromEntries([...home.players, ...away.players].filter(p => !p.bot).map(p => [p.id, { xp: 15, coins: 30 }])) }) } return o }
  const live = state === 'live' ? match('wk_live', now - 70_000, 'live') : null, played = fresh || state === 'one' ? [] : [...(state === 'over' ? [match('wk_today', now - 9 * MIN, 'done')] : []), match('wk_last', now - 3 * DAY, 'done'), match('wk_beforeit', now - 7 * DAY, 'done')], goal = { crowd: 2400, one: 60 }[state] ?? 480, fuel = { ready: goal + 14, countdown: goal + 14, fresh: 0, empty: 0, full: 466, one: 23 }[state] ?? Math.round(goal * 0.91)
  const share = ids.map((id, i) => [id, Math.max(1, Math.round(fuel * (1 + (i * 5) % 7) / ids.reduce((n, _, j) => n + 1 + (j * 5) % 7, 0)))]), mine = xp[me] ?? 0, coins = { fresh: 0, empty: 0, full: 341 }[state] ?? 203, own = fresh ? [] : soccer ? ['shirt-classic', 'scarf-stripes', 'move-knee-slide', 'match-ball', 'cap'] : ['rk-basic', 'headband', 'cap', 'medal-bronze'], proof = (i, person, minutes, kind, source = 'peer') => ({ state: 'held', thread: `t_wait${i}`, person, minutes, kind, date: day(), source, at: iso(now - (i + 1) * 9 * MIN) })
  return {
    spec: 'agent-office-feed/0.1', generated_at: iso(now), cursor: '1', viewer: { person: me, roles: ['member', 'admin'], can: ['buy', 'wear', 'unwear', 'show', 'hide', 'hello', 'clap', 'reply', 'request', 'challenge', 'accept', 'decline', 'practice', 'play_now', 'launch'] },
    office: { id: `made-${sport}-${state}`, name: state === 'long' ? 'The Very First Harbour Padel and Soccer Club of 1908' : soccer ? 'Orbit United' : 'Harbour Padel', timezone: 'Europe/Lisbon', utc_offset_minutes: 0, theme: {}, levels: LEVELS, features: { shop: true, matches: true, hello: true, claps: true, whats_new: true, flight: true, board: true }, world: { theme: sport, max_players: 60, players: many, activity: true, teams: { mode: 'balance', list: teams.map(({ id, name, colour }) => ({ id, name, colour })) }, bots: { fill_to: size, level: 'normal' }, calendar: [{ day: 'sat', time: '10:00' }, { day: 'wed', time: '19:30' }] }, rules: { gifts: { hello_max: 50 }, sport: { per_minute: 1, daily_cap_minutes: 90, percent: { health_connect: 100, photo: 70, peer: 70 }, active_day_minutes: 20, weekly: { days: 4, xp: 50 }, pay_days: 7 }, flight: { min: 40, max: 5000, countdown_seconds: 12, gift: 15 } } },
    people: folk, presence: {}, waits: [], team: {}, rooms: [], collectibles: { cards: [] }, whats_new: fresh ? [] : [{ id: 'n1', kind: 'new', at: iso(now - DAY), title: 'The whole club can play on one court now', body: 'Four people, real time. Robots take the free places.' }, { id: 'n2', kind: 'fix', at: iso(now - 3 * DAY), title: 'Photos from a phone stand upright', body: '' }], live: { watchers: [me, ...ids.slice(1, state === 'crowd' ? 18 : fresh ? 1 : 4)].map(person => ({ person })), shoppers: [], claps: 0 },
    scores: Object.fromEntries(folk.map((p, i) => [p.id, { xp: p.id === me && !fresh ? 203 : xp[p.id], coins: p.id === me ? coins : 40 + i * 13, level: level(p.id === me && !fresh ? 203 : xp[p.id]), stats: { ...stat(i), streak: 2, minutes: week[p.id], active_days: 3 }, history: fresh || p.id !== me ? [] : [['sport_day', 40, 'Active 40 min', 0.1], ['match_win', 10, 'Won the club match', 1], ['match_play', 5, 'Played the club match', 1], ['sport_day', 59, 'Active 59 min', 1.2], ['hello_got', 0, 'Hello from Ben', 1.4, 5], ['sport_week', 50, 'Four active days in one week', 2], ['buy', 0, 'Cap', 2.2, -25], ['sport_day', 66, 'Active 66 min', 5], ['sport_day', 38, 'Active 38 min', 6]].map(([rule, x, text, back, c]) => ({ at: iso(now - back * DAY), rule, xp: x, ...(c && { coins: c }), text })) }])),
    shop: { tabs: TABS, catalog: SHOP.filter(i => !i.only || i.only === sport).map(({ only, ...i }) => i.level_min > level(mine && 203).n ? { ...i, locked: true, lock_reason: `Level ${i.level_min} needed` } : i), inventory: { [me]: { owned: own, worn: fresh ? {} : soccer ? { shirt: 'shirt-classic', neck: 'scarf-stripes', celebration: 'move-knee-slide' } : { hat: 'headband', racket: 'rk-basic' }, shown: fresh ? [] : [soccer ? 'match-ball' : 'medal-bronze'] } } },
    matches: { challenges: soccer || fresh || state === 'one' ? [] : state === 'waits' || state === 'filling' ? [{ id: 'm_1', from: 'ben', to: me, at: iso(now - 4 * MIN), stake: state === 'waits' ? 5 : 0, state: 'open' }] : [], results: [], world: { sport, format: { team_size: size }, mode: 'balance', teams, bots, calendar: [{ day: 'sat', time: '10:00' }, { day: 'wed', time: '19:30' }], rewards: { play: { xp: 5, coins: 5 }, win: { xp: 10, coins: 10 }, draw: { xp: 5, coins: 5 }, best: { xp: 5, coins: 10 }, per_day: 1 }, next: match('wk_next', state === 'soon' ? now + 5 * MIN : sat, 'scheduled'), ...(live && { live }), played } },
    activity: Object.fromEntries(folk.map((p, i) => [p.id, { today: { date: day(), minutes: today[p.id], counted: Math.min(90, today[p.id]), active: today[p.id] >= 20, xp: today[p.id] }, week: { start: day(now - 2 * DAY), minutes: week[p.id], counted: week[p.id], active_days: fresh ? 0 : 1 + i % 4, goal_days: 4, bonus: i % 4 === 3 }, streak: { days: fresh ? 0 : 2 + i % 5, weeks: 1 }, ...(p.id === me && { proofs: { approve: state === 'waits' ? [proof(0, 'cleo', 40, 'running'), proof(1, 'ben', 55, sport, 'photo'), proof(2, 'dora', 25, 'yoga')] : [], mine: state === 'full' ? [proof(5, me, 30, 'cycling')] : [] } }) }])),
    game_master: { week: { start: day(now - 2 * DAY), end: day(now + 4 * DAY) }, challenges: fresh ? [] : [['court_time', 'active_minutes', 'Court time', '120 active minutes', 120, 25, 74], ['steady_game', 'active_days', 'Steady game', '4 active days', 4, 30, 3], ['photo_finish', 'proofs', 'Show what you did', '1 approved activity', 1, 15, 1]].map(([id, kind, title, text, g, c, p]) => ({ id, kind, title, text, goal: g, coins: c, progress: { [me]: p }, done: p >= g ? [me, 'ben'].filter(x => ids.includes(x)) : [] })) },
    flight: { number: fresh ? 1 : 3, goal, fuel, ready: fuel >= goal, since: iso(now - 4 * DAY), by: Object.fromEntries(fuel ? share : []), next: state === 'countdown' ? { id: 'flight-3', number: 3, at: iso(now + 11_000), left_ms: 11_000, by: 'ben' } : null, flown: fresh ? [] : [2, 1].map(n => ({ id: `flight-${n}`, number: n, at: iso(now - (4 - n) * 6 * DAY), by: ids[n % many], crew: ids.slice(0, 6), crew_count: Math.min(6, many), fuel: 200 * n })) }, events: fresh ? [] : happened(ids, now, sport)
  }
}

// the same club as somebody sees it who is not signed in: the server names no viewer
export const unknown = ({ viewer, ...feed }) => feed

// ---- the line: what club.js wants of link.js, without a server. Deeds change the feed a little, so that one sees what follows
export function line(feed) {
  const ears = new Map(), tell = (n, m) => { for (const f of ears.get(n) ?? []) f(m) }, me = feed.viewer?.person ?? null, skew = Date.parse(feed.generated_at) - Date.now(), wait = ms => new Promise(ok => setTimeout(ok, link.quick ? 0 : ms)), set = (...names) => tell('feed', new Set(names)), no = (code, message) => ({ ok: false, error: { code, message } })
  const earn = (n, rule, text) => { const s = feed.scores[me]; feed.scores = { ...feed.scores, [me]: { ...s, xp: s.xp + n, coins: s.coins + n, history: [{ at: new Date().toISOString(), rule, xp: n, text }, ...s.history] } }; feed.flight = { ...feed.flight, fuel: feed.flight.fuel + n, ready: feed.flight.fuel + n >= feed.flight.goal } }, moved = n => { const a = feed.activity[me], c = Math.min(90, a.today.counted + n); feed.activity = { ...feed.activity, [me]: { ...a, today: { ...a.today, minutes: a.today.minutes + n, counted: c, active: c >= 20 }, week: { ...a.week, counted: a.week.counted + n, minutes: a.week.minutes + n } } } }, dress = worn => { feed.people = feed.people.map(p => p.id === me ? { ...p, avatar: { ...p.avatar, worn } } : p) }
  const inv = () => feed.shop.inventory[me], keep = o => { feed.shop = { ...feed.shop, inventory: { ...feed.shop.inventory, [me]: { ...inv(), ...o } } } }, deeds = {
    buy: ({ item }) => { const i = feed.shop.catalog.find(t => t.id === item), s = feed.scores[me]; if (!i) return no('not_found', 'There is no such item.'); if (s.coins < i.price) return no('not_enough_coins', `You need ${i.price} coins.`); feed.scores = { ...feed.scores, [me]: { ...s, coins: s.coins - i.price } }; keep({ owned: [...inv().owned, item] }); set('shop', 'scores') }, wear: ({ item }) => { const i = feed.shop.catalog.find(t => t.id === item), worn = { ...inv().worn, [i.slot ?? i.tab]: item }; keep({ worn }); dress(worn); set('shop', 'people') }, unwear: ({ slot }) => { const worn = { ...inv().worn }; delete worn[slot]; keep({ worn }); dress(worn); set('shop', 'people') },
    show: ({ item }) => { keep({ shown: [...inv().shown, item] }); set('shop') }, hide: ({ item }) => { keep({ shown: inv().shown.filter(i => i !== item) }); set('shop') }, hello: () => {}, clap: () => {}, challenge: ({ person, stake }) => { feed.matches = { ...feed.matches, challenges: [...feed.matches.challenges, { id: `m_${Date.now()}`, from: me, to: person, stake, state: 'open', at: new Date().toISOString() }] }; set('matches') },
    accept: ({ challenge }) => { feed.matches = { ...feed.matches, challenges: feed.matches.challenges.map(c => c.id === challenge ? { ...c, state: 'accepted' } : c) }; set('matches') }, decline: ({ challenge }) => { feed.matches = { ...feed.matches, challenges: feed.matches.challenges.filter(c => c.id !== challenge) }; set('matches') }, practice: () => {}, play_now: () => {},
    launch: () => { if (feed.flight.fuel < feed.flight.goal) return no('locked', 'The tank is not full yet.'); feed.flight = { ...feed.flight, next: { id: 'f', number: feed.flight.number, at: new Date(Date.now() + skew + 12_000).toISOString(), by: me } }; set('flight') }
  }
  const link = {
    feed, me, get now() { return Date.now() + skew }, admin: true, state: 'live', ends: { board: '/v0/board', actions: '/v0/actions' }, about: { auth: { type: 'none' } }, can: a => !!feed.viewer?.can.includes(a), has: f => feed.office.features[f] !== false, person: id => feed.people.find(p => p.id === id) ?? null, at: p => p, headers: async () => ({}), score: () => feed.scores[me], get coins() { return feed.scores[me].coins }, waitsFor: () => [],
    on(n, f) { ears.set(n, [...ears.get(n) ?? [], f]); return () => ears.set(n, ears.get(n).filter(g => g !== f)) }, tell, set, earn, moved, say(m) { link.did = [...link.did ?? [], ['say', m]]; return true }, shopping() {}, signIn() { link.asked = 'sign in' }, async signOut() { link.state = 'signed-out'; tell('state', link.state) },
    // the lift-off: what the server does at that moment
    land() { const f = feed.flight, n = f.next; if (!n) return; const crew = [me, ...Object.keys(f.by).filter(id => id !== me)], id = `flight-${n.number}`, s = feed.scores[me]; feed.flight = { ...f, number: n.number + 1, fuel: Math.max(0, f.fuel - f.goal), ready: false, by: {}, next: null, flown: [{ id, number: n.number, at: n.at, by: n.by, crew: crew.slice(0, 50), crew_count: crew.length, fuel: f.goal }, ...f.flown] }; feed.scores = { ...feed.scores, [me]: { ...s, coins: s.coins + 15, history: [{ at: n.at, rule: 'flight_gift', coins: 15, text: `Flight ${n.number}: crew bonus` }, ...s.history] } }; set('flight', 'scores') },
    async act(type, fields = {}) { await wait(link.slow ?? 220); link.did = [...link.did ?? [], [type, fields]]; if (!me) return no('forbidden', 'Sign in as a member of this office to do that.'); if (link.refuse) return no(...link.refuse); return deeds[type]?.(fields) ?? { ok: true } },
    async ask(path, { method = 'GET', body } = {}) {
      await wait(link.slow ?? 220); link.did = [...link.did ?? [], [path, body]]; if (link.refuse) throw Object.assign(new Error(link.refuse[1]), { code: link.refuse[0], status: 409 })
      if (path.startsWith('/v0/activity')) return { days: feed.office.id.match(/fresh|empty/) ? [] : Array.from({ length: 28 }, (_, i) => i).filter(i => i % 7 !== 2 && i % 5 !== 4).map(i => ({ date: iso(Date.parse(feed.generated_at) - (i + 1) * DAY).slice(0, 10), source: i % 3 ? 'health_connect' : 'peer', active_minutes: 12 + (i * 23) % 70 })) }
      if (path.endsWith('/proofs') && method === 'POST') { const sure = !!body.image && link.checker, a = feed.activity[me]; if (sure) { moved(body.minutes); earn(Math.floor(body.minutes * 0.7), 'sport_day', `Active ${body.minutes} min`) } else feed.activity = { ...feed.activity, [me]: { ...a, proofs: { ...a.proofs, mine: [{ state: 'held', thread: `t_${Date.now()}`, minutes: body.minutes, kind: body.kind, date: body.date, source: body.image ? 'photo' : 'peer', at: new Date().toISOString() }, ...a.proofs.mine] } } }; set('activity', 'scores', 'flight'); return { id: `t_${Date.now()}`, proof: { state: sure ? 'approved' : 'held' } } }
      return { threads: [], posts: [] }
    },
    board: null,
    async fetch() { const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 0, 1200); s.addColorStop(0, '#f6b27a'); s.addColorStop(0.55, '#7a5a8c'); s.addColorStop(1, '#1d3a52'); g.fillStyle = s; g.fillRect(0, 0, 900, 1200); g.fillStyle = '#2b1d33'; g.beginPath(); g.moveTo(0, 1200); g.lineTo(380, 640); g.lineTo(520, 640); g.lineTo(900, 1200); g.fill(); g.fillStyle = '#ffe9b8'; g.beginPath(); g.arc(640, 380, 70, 0, 7); g.fill(); return new Response(await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.8))) }
  }
  link.board = wall(link, { feed, me: me ?? 'ada', wait, set }); return link
}
// The board of the example club: some papers on the wall, the diary of who moved, the Game Master's letter; what one writes stays
function wall(link, { feed, me, wait, set }) {
  const now = Date.parse(feed.generated_at), at = h => iso(now - h * 3600_000), has = id => feed.people.some(p => p.id === id), id = feed.office.id, soccer = (feed.matches?.world?.sport ?? feed.office.world?.theme) === 'soccer', post = (id, by, body, h, more) => ({ id, author: { id: by }, body, created_at: at(h), ...more }), thread = (id, by, title, h, posts = [], more = {}) => ({ id, title, body: '', author: { id: by }, ask: [], state: 'open', created_at: at(h), updated_at: posts.at(-1)?.created_at ?? at(h), replies: posts.length, posts, can: { reply: true }, ...more })
  const papers = [
    thread('t_a', 'ben', soccer ? 'Who comes to the park on Sunday morning?' : 'I have a court on Sunday at ten. Who plays?', 3, [post('p1', 'cleo', 'I am in!', 2.5), post('p2', me, 'Me too. I bring the **new balls**.', 2), post('p3', 'ben', 'One more, and we are four.', 0.4)]), thread('t_b', 'dora', 'New balls are in the box', 30), thread('t_c', 'eve', 'What a match! My legs are still running.', 52, [post('p4', 'finn', 'Mine too', 51)]),
    thread('t_gm', '_game_master', 'This week’s challenges', 70, [post('p5', '_game_master', '\u2068Ben\u2069 finished **Court time**. 25 coins!', 20)], { body: '- **Court time**: 120 active minutes, 25 coins\n- **Steady game**: 4 active days, 30 coins' }), thread('t_d', me, 'Thank you for the warm welcome', 100, [post('p6', 'gia', 'So good to have you here!', 99)]), thread('t_e', 'iris', 'Shoes in size 41 to give away. They have run far, and they would like to run on.', 130), thread('t_f', 'gia', 'Rain on Friday? Then we play cards.', 160, [post('p7', 'hugo', 'Not this time', 159)])
  ].filter(t => has(t.author.id) || t.author.id[0] === '_'), moves = ['ben', 'cleo', me, 'dora', 'eve', 'ben', 'gia', me].filter(has).map((by, i) => thread(`t_m${i}`, by, `${25 + i * 7} min of padel`, 2 + i * 9, i % 3 ? [post(`q${i}`, i % 2 ? 'cleo' : 'ben', i % 2 ? 'Well done!' : '', 1 + i * 9, { approve: true })] : [], { proof: { state: i === 1 ? 'held' : 'approved', minutes: 25 + i * 7, kind: ['padel', 'running', 'climbing', 'padel', 'yoga', 'cycling'][i % 6], date: at(2 + i * 9).slice(0, 10), source: 'photo' } }))
  const all = /fresh|empty/.test(id) ? [] : /one/.test(id) ? papers.filter(t => t.author.id === me) : [...papers, ...moves], short = ({ posts, body, can, ...t }) => t, TOLD = ['Along the river, and home before the rain.', 'Two sets with Dora, and we ran for every ball!', '']
  return {
    async list(filter) { await wait(120); if (!link.me) { link.did = [...link.did ?? [], ['list', filter]]; throw Object.assign(new Error('Sign in to read the board.'), { code: 'forbidden', status: 403 }) } return { threads: all.filter(t => filter === 'all' || t.proof?.state !== 'approved').map(short), next: null } },
    async get(id) { await wait(120); return /^t_wait/.test(id) ? { id, title: '', author: { id: 'ben' }, body: TOLD[+id.slice(6)] ?? '', posts: [], created_at: feed.generated_at } : { ...(all.find(t => t.id === id) ?? papers[0]) } },
    async reply(id, { body = '', approve } = {}) {
      await wait(link.slow ?? 220); link.did = [...link.did ?? [], ['reply', id]]; const a = feed.activity[me], w = a.proofs.approve.find(p => p.thread === id), t = all.find(t => t.id === id); if (t) { t.posts = [...t.posts, post(`p${Date.now()}`, me, body, 0, { approve, created_at: new Date().toISOString() })]; t.replies++; t.updated_at = new Date().toISOString() }
      feed.activity = { ...feed.activity, [me]: { ...a, proofs: { ...a.proofs, approve: a.proofs.approve.filter(p => p.thread !== id) } } }; if (w) { const o = feed.activity[w.person]; feed.activity[w.person] = { ...o, week: { ...o.week, counted: o.week.counted + w.minutes } } } set('activity'); return { id, posts: [], ...t }
    },
    async post({ title, body }) { await wait(link.slow ?? 220); link.did = [...link.did ?? [], ['post', title, body]]; const t = thread(`t_${Date.now()}`, me, title, 0, [], { body }); all.unshift(t); return { ...t } }
  }
}
