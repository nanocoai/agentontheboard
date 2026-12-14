// World matches (spec/docs/matches.md): the settings, the teams and bots, the calendar in the world's time zone,
// Play now and practice, the results in the ledger, the feed, and the admin page's Teams card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice, specErrors } from './helpers.ts';
import { startServer } from '../src/http.ts';
import { iso } from '../src/time.ts';
import { Actions } from '../src/actions.ts';
import { snapshot, delta } from '../src/feed.ts';
import { adminEdit, adminState } from '../src/admin.ts';
import { setActivityReader } from '../src/matches/activity.ts';
import { addDays, type DayActivity } from '../src/matches/stats.ts';
import { matchSettings } from '../src/matches/settings.ts';
import { slotTimes } from '../src/matches/calendar.ts';
import { getMatch, insertMatch } from '../src/matches/store.ts';
import { balance, fixed, planTeams, lineupOf } from '../src/matches/teams.ts';
import { simulateSoccer, type SoccerRole } from '../src/matches/soccer.ts';
import type { OfficeConfig } from '../src/config.ts';
import type { Office } from '../src/office.ts';

const SPEC = 'agent-office-feed/0.1';
const NAMES = ['alice', 'bob', 'carol', 'dana', 'eli', 'fay', 'gus', 'hal', 'ivy', 'jon'];
let n = 0;
const rid = () => `wm-action-${String(++n).padStart(6, '0')}`;
const st = (o: number) => ({ stamina: o, speed: o, power: o, form: o, overall: o });

/** Made-up activity: each person their own habit, steady from day to day (so their stats differ). */
function activity(person: string, from: string, to: string): DayActivity[] {
  const i = Math.max(0, NAMES.indexOf(person));
  const out: DayActivity[] = [];
  for (let d = from, k = 0; d <= to; d = addDays(d, 1), k++) {
    if ((k + i) % 3 === 0) continue;
    const minutes = 10 + 9 * i;
    out.push({ date: d, minutes, sessions: [{ kind: ['running', 'strength', 'walking', 'padel'][i % 4], minutes }] });
  }
  return out;
}

function world(opts: { people?: number; theme?: string; world?: Record<string, unknown>; tz?: string; at?: string; auth?: Record<string, unknown> } = {}) {
  const people = NAMES.slice(0, opts.people ?? 8).map((id) => ({ id, kind: 'human', name: id[0].toUpperCase() + id.slice(1) + ' Example' }));
  const t = testOffice({ people: [...people, { id: 'pal-bot', kind: 'agent', name: 'Pal', identities: { demo: 'pal' } }], admins: ['alice'], office: { timezone: opts.tz ?? 'UTC' }, ...(opts.auth ? { auth: opts.auth } : {}) }, opts.at ?? '2030-01-07T09:00:00Z');
  // the theme where the world server's loader puts it (cfg.world.theme), with the world block
  (t.office.cfg as unknown as Record<string, unknown>).world = { theme: opts.theme ?? 'soccer', ...opts.world };
  setActivityReader(t.office, activity);
  const A = new Actions(t.office);
  const go = async (p: string, body: Record<string, unknown>) => {
    const r = await A.apply({ person: p, member: true, admin: p === 'alice' }, { spec: SPEC, id: rid(), ...body } as never);
    assert.deepEqual(specErrors('actions', r), []);
    return r;
  };
  const feed = (p = 'alice') => {
    const f = snapshot({ office: t.office, viewer: { person: p, member: true, admin: p === 'alice' }, base: 'http://localhost', now: t.office.now() }) as any;
    assert.deepEqual(specErrors('feed', f), []);
    return f;
  };
  const tick = (iso?: string) => { if (iso) t.clock.set(iso); t.office.tick(); };
  return { ...t, go, feed, tick };
}
const ledgerOf = (o: Office, like = 'wm:%') => o.store.all('SELECT * FROM ledger WHERE id LIKE ? ORDER BY seq', like);

test('settings: the office plays no matches; the sport themes take their defaults; the world block names the rest', () => {
  const { office, feed } = world();
  (office.cfg as unknown as Record<string, unknown>).world = { theme: 'office' };
  assert.equal(office.worldMatches.settings(), null);
  const f = feed();
  assert.equal(f.matches.world, undefined);
  assert.equal(f.scores.alice.stats, undefined);
  assert.ok(!f.viewer.can.includes('practice') && !f.viewer.can.includes('play_now'));
  // the theme and the world block where the loader puts them (cfg.world; matches-config.test.ts loads real files)
  const cfg = (w: Record<string, unknown>, theme = 'soccer') => ({ office: office.cfg.office, world: { theme, ...w } }) as unknown as OfficeConfig;
  const s = matchSettings(cfg({}))!;
  assert.deepEqual([s.sport, s.team_size, s.fill, s.mode, s.bot_level], ['soccer', 5, true, 'balance', 'normal']);
  assert.deepEqual(s.teams, [{ id: 'home', name: 'Home', colour: '#d64541' }, { id: 'away', name: 'Away', colour: '#2e6fd8' }]);
  assert.deepEqual(s.calendar, [{ day: 'sat', time: '10:00' }]);
  assert.equal(matchSettings(cfg({}, 'padel'))!.team_size, 2);
  assert.equal(matchSettings(cfg({}, 'office')), null);
  const w = matchSettings(cfg({
    teams: { mode: 'split', list: [{ id: 'reds', name: 'Reds', colour: '#aa0000' }, { id: 'blues', name: 'Blues', colour: '#0000aa' }] },
    bots: { fill_to: 7, level: 'hard' },
    calendar: [{ day: 'wed', time: '19:30' }, { day: 'sat', time: '10:00' }, { day: 'sat', time: '10:00' }, { day: 'xyz', time: '10:00' }],
  }))!;
  assert.deepEqual([w.team_size, w.mode, w.bot_level, w.teams[1].name], [7, 'split', 'hard', 'Blues']);
  assert.deepEqual(w.calendar, [{ day: 'wed', time: '19:30' }, { day: 'sat', time: '10:00' }]);
  assert.deepEqual(matchSettings(cfg({ calendar: [] }))!.calendar, [], 'an empty calendar: no weekly match');
  const none = matchSettings(cfg({ bots: { fill_to: 0 } }))!;
  assert.equal(none.fill, false, 'fill_to 0: bots fill no places');
  assert.equal(matchSettings(cfg({ bots: { fill_to: 2 } }))!.team_size, 3, 'soccer plays 3 a side at least');
  assert.equal(matchSettings({ ...cfg({}), office: { ...office.cfg.office, features: { matches: false } } } as unknown as OfficeConfig), null, 'matches off');
});

test('teams: even teams by stats, at most one apart, few moves from the last split', () => {
  const s = matchSettings({ office: {}, world: { theme: 'soccer' } } as unknown as OfficeConfig)!;
  const m = (id: string, o: number) => ({ id, stats: st(o) });
  const people = [m('a', 80), m('b', 70), m('c', 60), m('d', 50), m('e', 45), m('f', 40), m('g', 35), m('h', 30)];
  const [x, y] = balance(s, people, {});
  assert.equal(x.length, 4);
  const sum = (ids: string[]) => ids.reduce((t, id) => t + people.find((p) => p.id === id)!.stats.overall, 0);
  assert.ok(Math.abs(sum(x) - sum(y)) <= 2, `${sum(x)} vs ${sum(y)}`);
  // the last split stays when it is still about even: a move costs 3 points
  const prev: Record<string, string> = {};
  for (const id of x) prev[id] = 'home';
  for (const id of y) prev[id] = 'away';
  const tweaked = people.map((p) => (p.id === 'a' ? m('a', 82) : p));
  assert.deepEqual(balance(s, tweaked, prev), [x, y]);
  // odd numbers: sizes one apart, and the team of fewer people gets the extra bot
  const plan = planTeams(s, 'fc', people.slice(0, 7), {}, {});
  assert.deepEqual(plan.teams.map((t) => t.people.length).sort(), [3, 4]);
  assert.deepEqual(plan.teams.map((t) => t.people.length + t.bots.length), [5, 5]);
  // many people: a greedy split and swaps, still close
  const many = Array.from({ length: 30 }, (_, i) => m('p' + String(i).padStart(2, '0'), 20 + ((i * 37) % 70)));
  const [ma, mb] = balance(s, many, {});
  const msum = (ids: string[]) => ids.reduce((t, id) => t + many.find((p) => p.id === id)!.stats.overall, 0) / ids.length;
  assert.equal(ma.length, 15);
  assert.ok(Math.abs(msum(ma) - msum(mb)) < 2);
});

test('teams: a small world plays against bots; fixed teams keep people, and somebody new joins the smaller team', () => {
  const s = matchSettings({ office: {}, world: { theme: 'soccer' } } as unknown as OfficeConfig)!;
  const people = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, stats: st(40 + 5 * i) }));
  const plan = planTeams(s, 'fc', people, {}, {});
  assert.equal(plan.vs_bots, true, 'fewer than 6 people at 5 a side');
  assert.deepEqual(plan.teams[0].people, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual([plan.teams[1].name, plan.teams[1].bots_only, plan.teams[1].bots.length], ['Bots', true, 5]);
  assert.equal(planTeams(s, 'fc', [...people, { id: 'f', stats: st(50) }], {}, {}).vs_bots, false);
  const padel = matchSettings({ office: {}, world: { theme: 'padel' } } as unknown as OfficeConfig)!;
  assert.equal(planTeams(padel, 'fc', people.slice(0, 1), {}, {}).vs_bots, true);
  assert.deepEqual(planTeams(padel, 'fc', people.slice(0, 2), {}, {}).teams.map((t) => [t.people.length, t.bots.length]), [[1, 1], [1, 1]]);
  // fixed: as assigned; the new ones fill the smaller team
  const split = { ...s, mode: 'split' as const };
  assert.deepEqual(fixed(split, people, { a: 'home', b: 'home', c: 'home', d: 'away' }), [['a', 'b', 'c'], ['d', 'e']]);
  assert.deepEqual(fixed(split, people, { a: 'away' }), [['b', 'd'], ['a', 'c', 'e']]);
});

test('line-ups: who played least plays first, the rest on the bench; bots fill; a bot keeps goal; padel left and right', () => {
  const s = matchSettings({ office: {}, world: { theme: 'soccer' } } as unknown as OfficeConfig)!;
  const team = { id: 'home', name: 'Home', colour: '#d64541', people: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], bots: [], group: 'a' as const };
  const stats = (p: string) => st(40 + 'abcdefg'.indexOf(p) * 5);
  const side = lineupOf(s, team, stats, new Map([['g', 3], ['f', 2], ['a', 0]]));
  assert.equal(side.players.length, 5);
  assert.deepEqual(side.bench.sort(), ['f', 'g'], 'who played most sits out');
  assert.deepEqual(side.players.map((p) => p.role).sort(), ['def', 'def', 'fwd', 'gk', 'mid']);
  for (const p of side.players) assert.ok(p.spot && p.spot.every((v) => v >= 0 && v <= 1));
  const plan = planTeams(s, 'fc', ['a', 'b', 'c'].map((id) => ({ id, stats: stats(id) })), {}, {});
  const withBots = lineupOf(s, plan.teams[0], stats, new Map());
  const gk = withBots.players.find((p) => p.role === 'gk')!;
  assert.equal(gk.bot, true, 'a bot keeps goal');
  assert.ok(withBots.players.filter((p) => p.role === 'fwd' || p.role === 'mid').every((p) => !p.bot), 'people take the forward and middle places');
  const must = lineupOf(s, team, stats, new Map([['g', 3]]), 'g');
  assert.ok(must.players.some((p) => p.id === 'g'), 'practice: the one who asked plays');
  const padel = matchSettings({ office: {}, world: { theme: 'padel' } } as unknown as OfficeConfig)!;
  const pair = lineupOf(padel, { ...team, people: ['a', 'b'] }, (p) => (p === 'a' ? { ...st(50), power: 80 } : st(60)), new Map());
  assert.deepEqual(pair.players.map((p) => [p.id, p.role]), [['b', 'right'], ['a', 'left']], 'the stronger smasher plays left');
  for (const n of [3, 4, 5, 6, 7, 8, 9, 10, 11]) {
    const big = lineupOf({ ...s, team_size: n }, { ...team, people: [], bots: planTeams({ ...s, team_size: n }, 'fc', [{ id: 'z', stats: st(50) }], {}, {}).teams[1].bots }, stats, new Map());
    assert.equal(big.players.filter((p) => p.role === 'gk').length, 1, `${n} a side: one keeper`);
  }
});

test('calendar: the weekly match starts on time in the world\'s time zone, plays live, then turns done and pays', () => {
  const { office, feed, tick } = world({ tz: 'America/New_York' });
  tick();
  let f = feed();
  const next = f.matches.world.next;
  assert.equal(next.state, 'scheduled');
  assert.equal(next.at, '2030-01-12T15:00:00Z', 'Saturday 10:00 in New York');
  assert.equal(next.id, 'wk_20300112T1500Z');
  assert.equal(next.home.players.length, 5);
  assert.equal(f.matches.world.mode, 'balance');
  assert.ok(f.scores.alice.stats.overall >= 15 && f.scores.alice.stats.as_of === '2030-01-07');
  assert.equal((f.scores['pal-bot'] || {}).stats, undefined, 'agents have no stats');
  tick('2030-01-12T14:59:58Z');
  assert.equal(feed().matches.world.live, undefined);
  tick('2030-01-12T15:00:01Z');
  f = feed();
  const live = f.matches.world.live;
  assert.equal(live.id, next.id, 'the same id as when it was next');
  assert.deepEqual([live.state, live.kind, live.at], ['live', 'weekly', '2030-01-12T15:00:00Z']);
  assert.ok(live.timeline.length > 50 && live.score === undefined && live.winner === undefined, 'live: the timeline, not the result');
  assert.equal(f.matches.world.next.at, '2030-01-19T15:00:00Z');
  assert.equal(Date.parse(live.ends_at), Date.parse(live.at) + Math.ceil(live.duration) * 1000);
  // still on just before its end; done a little after
  tick(new Date(Date.parse(live.ends_at) - 1000).toISOString());
  assert.equal(feed().matches.world.live?.id, live.id);
  tick(new Date(Date.parse(live.ends_at) + 3000).toISOString());
  f = feed();
  assert.equal(f.matches.world.live, undefined);
  const done = f.matches.world.played[0];
  assert.equal(done.state, 'done');
  assert.ok(done.timeline.length === live.timeline.length && done.score.length === 2);
  const goals = done.timeline.filter((m: any) => m.kind === 'goal');
  assert.deepEqual([goals.filter((m: any) => m.side === 'home').length, goals.filter((m: any) => m.side === 'away').length], done.score);
  if (done.draw) assert.equal(done.winner, undefined); else assert.equal(done.winner, done.score[0] > done.score[1] ? done.home.team : done.away.team);
  assert.ok(done.best && !done.best.startsWith('bot:'));
  // the pay: every person who played, by the rules; the event; the result next to the challenges'
  const played = [...done.home.players, ...done.away.players].filter((p: any) => !p.bot).map((p: any) => p.id);
  assert.deepEqual(Object.keys(done.rewards).sort(), [...played].sort());
  const rows = ledgerOf(office);
  for (const p of played) {
    const mine = rows.filter((r) => r.person === p);
    assert.equal(done.rewards[p].xp, mine.reduce((t, r) => t + Number(r.xp), 0));
    assert.equal(done.rewards[p].coins, mine.reduce((t, r) => t + Number(r.xp) + Number(r.coins), 0));
    assert.ok(mine.some((r) => r.rule === 'match_play'));
    assert.equal(mine.some((r) => r.rule === 'match_best'), p === done.best);
  }
  assert.equal(f.scores[done.best].xp >= 20, true);
  const ev = office.store.event('office:wresult:' + done.id)!;
  assert.equal(ev.kind, 'match_result');
  assert.equal(ev.actor, done.best);
  assert.match(String(ev.text), done.draw ? /drew \d+–\d+$/ : /beat .+ \d+–\d+$/);
  assert.ok(f.events.some((e: any) => e.kind === 'match_result' && e.subject.ref === done.id), 'the apps know it as the world\'s match by its subject');
  const r = office.store.get("SELECT * FROM match_results WHERE kind = 'world'")!;
  assert.equal(r.fixture, done.id);
  assert.deepEqual([f.matches.results, f.matches.champion], [[], undefined], 'the challenges\' results and champion stay theirs');
  // the same line-ups and seed give the same timeline
  const again = simulateSoccer({ home: done.home.players.map((p: any) => ({ id: p.id, role: p.role as SoccerRole, stats: p.stats })), away: done.away.players.map((p: any) => ({ id: p.id, role: p.role as SoccerRole, stats: p.stats })), seed: done.seed });
  assert.deepEqual(again.timeline, done.timeline);
});

test('each match that ended leaves one line in What\'s new, with the result and the best player; practice leaves none', async () => {
  const { office, feed, go, tick } = world({ world: { calendar: [] } });
  const ctx = () => ({ office, viewer: { person: 'bob', member: true, admin: false }, base: 'http://localhost', now: office.now() });
  tick('2030-01-08T09:00:00Z');
  assert.equal((await go('bob', { type: 'practice' })).ok, true);
  tick('2030-01-08T09:30:00Z');
  assert.deepEqual([feed().matches.world.played.length, feed().whats_new], [1, []], 'a practice match is nobody\'s news');
  office.store.run('INSERT INTO news (id, at, kind, title) VALUES (?,?,?,?)', 'n-old', '2030-01-08T09:40:00Z', 'new', 'A new pitch');
  tick('2030-01-08T10:00:00Z');
  assert.equal((await go('alice', { type: 'play_now' })).ok, true);
  const live = feed().matches.world.live, before = office.cursor();
  tick(new Date(Date.parse(live.ends_at) - 1000).toISOString());
  assert.deepEqual(feed().whats_new.map((n: any) => n.id), ['n-old'], 'nothing before its end');
  tick(new Date(Date.parse(live.ends_at) + 3000).toISOString());
  const done = feed().matches.world.played[0], line = feed().whats_new[0];
  const [home, away] = done.score, name = (s: string) => `\u2068${s}\u2069`;
  const said = done.draw ? `${name(done.home.name)} and ${name(done.away.name)} drew ${home}–${away}`
    : home > away ? `${name(done.home.name)} beat ${name(done.away.name)} ${home}–${away}` : `${name(done.away.name)} beat ${name(done.home.name)} ${away}–${home}`;
  const best = done.best[0].toUpperCase() + done.best.slice(1);
  assert.deepEqual(line, { id: 'match:' + done.id, at: done.ends_at, kind: 'match', title: `${said}. Player of the match: ${name(best)}` });
  assert.equal(office.store.event('office:wresult:' + done.id)!.text, said, 'the event says the same');
  assert.deepEqual(feed().whats_new.map((n: any) => n.id), [line.id, 'n-old'], 'the newest first, with the office\'s own news');
  // an app that is open gets the line with the match's end
  const change = delta(ctx(), before)! as any;
  assert.deepEqual(specErrors('live', change), []);
  assert.deepEqual(change.replace.whats_new[0], line);
  assert.equal(change.replace.matches.world.played[0].id, done.id);
  // someone who left is in no line
  office.ids.people.delete(done.best);
  assert.equal(feed().whats_new[0].title, said);
  // What's new turned off: neither the feed nor a change has it
  (office.cfg.office as unknown as Record<string, unknown>).features = { whats_new: false };
  assert.equal(feed().whats_new, undefined);
  const off = delta(ctx(), before)! as any;
  assert.ok(off.replace.matches && !('whats_new' in off.replace));
});

test('the ledger says a win and a draw from the player\'s own side', async () => {
  const { office, feed, go, tick } = world({ world: { calendar: [] } });
  const seen = { home: 0, away: 0, draw: 0 };
  for (let day = 8; day < 31 && !(seen.home && seen.away && seen.draw); day++) {
    const d = String(day).padStart(2, '0');
    tick(`2030-01-${d}T10:00:00Z`);
    assert.equal((await go('alice', { type: 'play_now' })).ok, true);
    tick(`2030-01-${d}T10:30:00Z`);
    const m = feed().matches.world.played[0], [home, away] = m.score;
    seen[m.draw ? 'draw' : home > away ? 'home' : 'away']++;
    for (const side of ['home', 'away'] as const) for (const p of m[side].players) {
      if (p.bot) continue;
      const other = `\u2068${m[side === 'home' ? 'away' : 'home'].name}\u2069`, mine = side === 'home' ? `${home}–${away}` : `${away}–${home}`;
      const said = ledgerOf(office, `wm:${m.id}:${p.id}:%`).filter((r) => ['match_win', 'match_draw'].includes(String(r.rule))).map((r) => r.text);
      assert.deepEqual(said, m.draw ? [`Drew ${mine} with ${other}`] : m.winner === m[side].team ? [`Won ${mine} against ${other}`] : []);
    }
  }
  assert.ok(seen.home && seen.away && seen.draw, `a win of each side and a draw: ${JSON.stringify(seen)}`);
});

test('a stopped server plays the weekly match it missed at once, as done, and pays it; a first start plays none', () => {
  const { office, feed, tick } = world();
  tick('2030-01-03T12:00:00Z');   // a Thursday: the first look plays nothing before it
  assert.equal(feed().matches.world.played.length, 0);
  tick('2030-01-13T08:00:00Z');   // stopped over Saturday 5 and 12 January: only the last 7 days count
  const played = feed().matches.world.played;
  assert.deepEqual(played.map((m: any) => [m.id, m.state]), [['wk_20300112T1000Z', 'done']]);
  assert.ok(ledgerOf(office).length > 0, 'it pays as usual');
  tick('2030-01-13T08:00:05Z');
  assert.equal(feed().matches.world.played.length, 1, 'once');
});

test('a match kept with names from before names were one line shows them on one line (one-line.ts): the feed fits', () => {
  const { office, feed, tick } = world();
  tick('2030-01-03T12:00:00Z');
  tick('2030-01-13T08:00:00Z');
  const m = getMatch(office.store, 'wk_20300112T1000Z')!;
  const marked = (s: string): string => `${s}\u200f\n`;
  const bots = m.home.players.filter((p) => p.name !== undefined);
  assert.ok(bots.length, 'a side with a bot, which has a name');
  insertMatch(office.store, { ...m, id: 'wk_old', home: { ...m.home, name: marked(m.home.name), players: m.home.players.map((p) => (p.name === undefined ? p : { ...p, name: marked(p.name) })) } });
  const old = feed().matches.world.played.find((x: any) => x.id === 'wk_old');
  assert.equal(old.home.name, m.home.name);
  assert.deepEqual(old.home.players.filter((p: any) => p.name !== undefined).map((p: any) => p.name), bots.map((p) => p.name));
});

test('Play now and practice: who may, one match at a time, 10 practices a day, practice pays nothing, one paid match a day', async () => {
  const { office, feed, go, tick, clock } = world();
  tick();
  assert.ok(feed('alice').viewer.can.includes('play_now') && feed('alice').viewer.can.includes('practice'));
  assert.ok(!feed('bob').viewer.can.includes('play_now') && feed('bob').viewer.can.includes('practice'));
  assert.ok(!feed('pal-bot').viewer.can.includes('practice'), 'agents do not play');
  assert.equal((await go('bob', { type: 'play_now' })).error?.code, 'forbidden');
  assert.equal((await go('pal-bot', { type: 'practice' })).error?.code, 'forbidden');
  assert.equal((await go('bob', { type: 'practice', level: 'hard' })).ok, true);
  const p = feed().matches.world.live;
  assert.equal(p.kind, 'practice');
  const mine = [p.home, p.away].find((x: any) => x.players.some((y: any) => y.id === 'bob'));
  const bots = [p.home, p.away].find((x: any) => x !== mine);
  assert.deepEqual([bots.team, bots.bots_only, bots.players.every((y: any) => y.bot && y.level === 'hard')], ['bots', true, true]);
  assert.equal((await go('alice', { type: 'play_now' })).error?.code, 'invalid', 'a match is on');
  assert.equal((await go('carol', { type: 'practice' })).error?.code, 'invalid');
  clock.add(8 * 60_000);
  tick();
  const done = feed().matches.world.played[0];
  assert.deepEqual([done.kind, done.state, done.rewards], ['practice', 'done', {}]);
  assert.equal(ledgerOf(office).length, 0, 'practice pays nothing');
  assert.equal(office.store.get("SELECT COUNT(*) AS n FROM match_results WHERE kind = 'world'")!.n, 0);
  assert.equal(office.store.get("SELECT COUNT(*) AS n FROM events WHERE kind = 'match_result'")!.n, 0, 'no event for practice');
  for (let i = 0; i < 9; i++) { assert.equal((await go('bob', { type: 'practice' })).ok, true); clock.add(8 * 60_000); tick(); }
  const more = await go('bob', { type: 'practice' });
  assert.deepEqual(more.error, { code: 'rate_limited', message: 'You played your 10 practice matches today. Come back tomorrow.' });
  // Play now pays; a second paid match the same day pays nobody twice
  assert.equal((await go('alice', { type: 'play_now' })).ok, true);
  assert.equal(feed().matches.world.live.kind, 'now');
  clock.add(8 * 60_000); tick();
  const first = feed().matches.world.played[0];
  assert.equal(first.kind, 'now');
  assert.ok(Object.keys(first.rewards).length >= 8);
  assert.equal((await go('alice', { type: 'play_now' })).ok, true);
  clock.add(8 * 60_000); tick();
  assert.deepEqual(feed().matches.world.played[0].rewards, {}, 'one paid match a person a day');
  // nothing may start when it would still be on at the weekly match
  clock.set('2030-01-12T09:58:00Z');
  tick();
  const near = await go('bob', { type: 'practice' });
  assert.deepEqual([near.error?.code, /10:00/.test(String(near.error?.message))], ['invalid', true]);
});

test('practice: after a clear loss nobody is the player of the match who had no part in a goal', async () => {
  // who practises alone is the only person in the match: after 0–3 that title would sound like a joke
  const { office, feed, go, tick, clock } = world({ people: 1 });
  tick();
  /** How a match of alice and eight bots ends when it goes like this: [the side that scored, by, assist] for each goal. */
  const ends = async (type: 'practice' | 'play_now', goals: Array<['mine' | 'theirs', string?, string?]>) => {
    assert.equal((await go('alice', { type })).ok, true);
    const m = feed().matches.world.live;
    const mine = m.home.players.some((p: any) => p.id === 'alice') ? 'home' : 'away', theirs = mine === 'home' ? 'away' : 'home';
    const bots = { mine: m[mine].players.filter((p: any) => p.bot).map((p: any) => p.id), theirs: m[theirs].players.map((p: any) => p.id) };
    const row = getMatch(office.store, m.id)!;
    const made = goals.map(([who, by, assist], i) => ({ t: 10 + i, minute: 10 + i, kind: 'goal', side: who === 'mine' ? mine : theirs, by: by ?? bots[who][0], ...(assist ? { assist } : {}) }));
    const timeline = [row.timeline[0], { t: 5, minute: 5, kind: 'save', side: mine, by: 'alice' }, ...made, row.timeline.at(-1)];
    office.store.run('UPDATE world_matches SET timeline = ? WHERE id = ?', JSON.stringify(timeline), m.id);
    clock.add(8 * 60_000); tick();
    const done = feed().matches.world.played.find((x: any) => x.id === m.id);
    return [done.score[mine === 'home' ? 0 : 1], done.score[mine === 'home' ? 1 : 0], done.best ?? null];
  };
  const alice = 'alice';
  assert.deepEqual(await ends('practice', [['theirs'], ['theirs'], ['theirs']]), [0, 3, null], 'a clear loss, and no part in a goal: nobody');
  assert.deepEqual(await ends('practice', [['theirs'], ['mine'], ['theirs'], ['theirs']]), [1, 3, null], 'also when a bot scored for them');
  assert.deepEqual(await ends('practice', [['theirs'], ['mine', alice], ['theirs'], ['theirs']]), [1, 3, alice], 'who scored has it');
  assert.deepEqual(await ends('practice', [['theirs'], ['mine', undefined, alice], ['theirs'], ['theirs']]), [1, 3, alice], 'and who set up a goal');
  assert.deepEqual(await ends('practice', [['theirs']]), [0, 1, alice], 'a close loss: as before');
  assert.deepEqual(await ends('practice', [['mine'], ['mine']]), [2, 0, alice], 'a win: as before');
  assert.deepEqual(await ends('play_now', [['theirs'], ['theirs'], ['theirs']]), [0, 3, alice], 'the world\'s own match: as before');
});

test('practice: a day\'s practices (here 3) count from its first minute, also where a clock change skips midnight (Santiago, Sunday 8 September 2030)', async () => {
  // Chile's summer time began at that midnight: the Sunday started at 01:00 (04:00 UTC). Practices in Saturday's last
  // hour (23:00 to 23:59, 03:00 to 03:59 UTC) are Saturday's, not Sunday's.
  const { go, tick, clock } = world({ world: { practice_per_day: 3 }, tz: 'America/Santiago', at: '2030-09-08T03:00:00Z' });
  tick();
  for (let i = 0; i < 3; i++) { assert.equal((await go('bob', { type: 'practice' })).ok, true); clock.add(8 * 60_000); tick(); }
  assert.equal((await go('bob', { type: 'practice' })).error?.code, 'rate_limited', 'Saturday 23:24: three played today');
  tick('2030-09-08T04:05:00Z');
  assert.equal((await go('bob', { type: 'practice' })).ok, true, 'Sunday 01:05: none played today');
});

test('one match at a time: a weekly match whose time comes while another is on starts right after it', async () => {
  const { office, feed, go, tick } = world({ world: { calendar: [] }, at: '2030-01-12T09:57:30Z' });
  tick();
  assert.equal((await go('alice', { type: 'play_now' })).ok, true);
  const now = feed().matches.world.live;
  (office.cfg as unknown as Record<string, unknown>).world = { theme: 'soccer', calendar: [{ day: 'sat', time: '10:00' }] };
  tick('2030-01-12T10:00:05Z');
  assert.equal(feed().matches.world.live.id, now.id, 'the weekly match waits');
  const after = new Date(Date.parse(now.ends_at) + 4000).toISOString();
  tick(after);
  const live = feed().matches.world.live;
  assert.deepEqual([live.id, live.at], ['wk_20300112T1000Z', after.replace(/\.\d{3}Z$/, 'Z')]);
  assert.equal(feed().matches.world.played[0].id, now.id);
});

test('the feed: stats on the score cards; the line-ups carry stats; bots carry their name and character', () => {
  const { feed, tick } = world({ people: 3 });
  tick();
  const f = feed('bob');
  const w = f.matches.world;
  assert.equal(w.teams[1].bots_only, true, 'three people play against bots');
  assert.equal(w.teams[1].name, 'Bots');
  assert.deepEqual(w.teams[0].people, ['alice', 'bob', 'carol']);
  assert.equal(w.bots.length, w.teams[0].bots.length + w.teams[1].bots.length);
  for (const b of w.bots) assert.match(b.cast, /^default:bot-/);
  const away = w.next.away.players;
  assert.ok(away.every((p: any) => p.bot && p.name && p.cast && p.level === 'normal' && p.stats.overall));
  // the stats are the activity's: carol (more minutes) above alice
  assert.ok(f.scores.carol.stats.stamina > f.scores.alice.stats.stamina);
});

test('a club of new people: the bots are at their level, in the list, the next match and a practice', async () => {
  const { office, feed, go, tick, clock } = world({ people: 3 });
  setActivityReader(office, () => []);   // nobody has done anything yet: 15 in every stat
  tick();
  const mean = (players: any[]): number => players.reduce((a, p) => a + p.stats.overall, 0) / players.length;
  const f = feed(), w = f.matches.world, bots = (x: any): any[] => [x.home, x.away].find((y: any) => y.bots_only).players;
  assert.deepEqual(['alice', 'bob', 'carol'].map((p) => f.scores[p].stats.overall), [15, 15, 15]);
  for (const x of [w.bots, bots(w.next)]) assert.ok(Math.abs(mean(x) - 15) <= 2, `about 15, like the people: ${mean(x)}`);
  for (const [level, base] of [['hard', 25], ['easy', 9], [undefined, 15]] as const) {
    assert.equal((await go('bob', { type: 'practice', ...(level ? { level } : {}) })).ok, true);
    const x = bots(feed().matches.world.live);
    assert.ok(x.every((b: any) => b.level === (level ?? 'normal')) && Math.abs(mean(x) - base) <= 3, `practice, ${level ?? 'no level'}: about ${base}: ${mean(x)}`);
    clock.add(8 * 60_000);
    tick();
  }
});

test('admin page: the Teams card shows the teams; moving a person fixes them; even teams again; Play now', () => {
  const { office, feed, tick } = world();
  tick();
  const s = adminState(office, { person: 'alice', member: true, admin: true }).matches as any;
  assert.deepEqual([s.mode, s.bot_level, s.bot_most], ['balance', 'normal', 50], 'the card says how good the bots are, and the most they can be');
  assert.equal(s.teams.length, 2);
  assert.ok(s.teams[0].people[0].name.endsWith('Example') && typeof s.teams[0].people[0].overall === 'number');
  const who = s.teams[0].people[0].id, other = s.teams[1].id;
  assert.equal(adminEdit(office, 'teams', { person: who, team: other }), null);
  let w = feed().matches.world;
  assert.equal(w.mode, 'split');
  assert.ok(w.teams[1].people.includes(who));
  assert.equal(adminEdit(office, 'teams', { person: 'nobody', team: other }), 'There is no such player.');
  assert.equal(adminEdit(office, 'teams', { mode: 'balance' }), null);
  assert.equal(feed().matches.world.mode, 'balance');
  assert.equal(adminEdit(office, 'playnow', {}), null);
  w = feed().matches.world;
  assert.equal(w.live.kind, 'now');
  assert.match(String(adminEdit(office, 'playnow', {})), /match is on/);
  // an office has no Teams card
  (office.cfg as unknown as Record<string, unknown>).world = { theme: 'office' };
  assert.equal(adminState(office, { person: 'alice', member: true, admin: true }).matches, null);
  assert.equal(adminEdit(office, 'playnow', {}), 'This world plays no team matches.');
});

test('padel: a weekly match is two against two, left and right, with sets; it pays', () => {
  const { office, feed, tick } = world({ theme: 'padel', people: 4 });
  tick();
  const next = feed().matches.world.next;
  assert.deepEqual(next.format, { sets: 1, games: 6, tiebreak_at: 6, golden_point: true });
  assert.deepEqual(next.home.players.map((p: any) => p.role), ['right', 'left']);
  tick('2030-01-12T10:00:01Z');
  tick('2030-01-12T10:20:00Z');
  const done = feed().matches.world.played[0];
  assert.equal(done.sport, 'padel');
  assert.equal(done.sets.length, 1);
  assert.equal(Math.max(...done.score), 1);
  const sets = done.timeline.filter((m: any) => m.kind === 'set');
  assert.deepEqual(sets.at(-1).score.sets, done.score);
  assert.ok(ledgerOf(office).length >= 4);
  // one set: its games, the winner's first, in What's new and in the ledger
  const games = done.winner === done.home.team ? done.sets[0] : [...done.sets[0]].reverse(), of = (side: 'home' | 'away') => `\u2068${done[side].name}\u2069`;
  const [won, lost] = done.winner === done.home.team ? [of('home'), of('away')] : [of('away'), of('home')];
  assert.ok(games[0] > games[1]);
  assert.ok(feed().whats_new[0].title.startsWith(`${won} beat ${lost} ${games.join('–')}. Player of the match: `), feed().whats_new[0].title);
  assert.ok(ledgerOf(office).some((r) => r.rule === 'match_win' && r.text === `Won ${games.join('–')} against ${lost}`));
});

test('Play now: an admin as the feed says, also one made by the sign-in\'s admin claim (not in office.yaml)', async () => {
  const { office, tick } = world();
  tick();
  const A = new Actions(office);
  const ask = (admin: boolean) => A.apply({ person: 'bob', member: true, admin }, { spec: SPEC, id: rid(), type: 'play_now' } as never);
  assert.equal((await ask(false)).error?.code, 'forbidden');
  const f = snapshot({ office, viewer: { person: 'bob', member: true, admin: true }, base: 'http://localhost', now: office.now() }) as any;
  assert.ok(f.viewer.can.includes('play_now'));
  assert.equal((await ask(true)).ok, true, 'what viewer.can offers works');
});

test('matches off for weeks, then on again: no missed match plays; the calendar goes on from now', () => {
  const { office, feed, tick } = world({ at: '2030-01-03T12:00:00Z' });
  tick();
  const cfg = office.cfg as unknown as Record<string, unknown>;
  cfg.world = { theme: 'office' };
  tick('2030-01-04T12:00:00Z');
  cfg.world = { theme: 'soccer' };
  tick('2030-01-27T12:00:00Z');   // three Saturdays went by while matches were off
  assert.deepEqual(feed().matches.world.played, []);
  assert.deepEqual(ledgerOf(office), []);
  tick('2030-02-02T10:00:01Z');
  assert.equal(feed().matches.world.live.id, 'wk_20300202T1000Z', 'the next weekly match plays');
});

test('the feed\'s played matches: practice matches never push the weekly ones out', () => {
  const { office, feed, tick } = world({ at: '2030-01-12T09:00:00Z' });
  tick(); tick('2030-01-12T10:00:01Z'); tick('2030-01-12T10:05:00Z');
  const weekly = getMatch(office.store, 'wk_20300112T1000Z')!;
  assert.equal(weekly.state, 'done');
  // 70 practice matches after it, the last 8 of them in the last day
  for (let i = 0; i < 70; i++) {
    const at = Date.parse('2030-01-12T11:00:00Z') + i * 2 * 3_600_000;
    insertMatch(office.store, { ...weekly, id: `pr_test${i}`, kind: 'practice', at: iso(at), ends_at: iso(at + 200_000), created_at: iso(at) });
  }
  tick('2030-01-18T09:00:00Z');
  const played = feed().matches.world.played;
  assert.ok(played.some((m: any) => m.id === 'wk_20300112T1000Z'), 'the weekly result is still there');
  assert.equal(played.filter((m: any) => m.kind === 'practice').length, 5, 'practice: the last day only, 5 at most');
  assert.ok(played.slice(0, 3).every((m: any) => Array.isArray(m.timeline)) && played.slice(3).every((m: any) => !('timeline' in m)));
});

test('a match the server played does not make its player of the match look busy (presence)', () => {
  const { feed, tick } = world({ at: '2030-01-12T09:00:00Z' });
  tick();
  const before = feed().presence;
  tick('2030-01-12T10:00:01Z'); tick('2030-01-12T10:05:00Z');
  const f = feed();
  const best = f.matches.world.played[0].best;
  assert.ok(best);
  assert.equal(f.presence[best].state, before[best].state);
  assert.ok(f.events.some((e: any) => e.kind === 'match_result' && e.actor === best), 'the result is still in the feed');
});

test('the Teams card\'s edits never come from a page of another site (auth none with an open admin page)', async () => {
  const { office, feed, tick } = world({ auth: { type: 'none', admin_open: true, viewer: 'alice' } });
  tick();
  const s = await startServer(office, { port: 0, host: '127.0.0.1' });
  try {
    const post = (path: string, body: unknown, origin: string) => fetch(`${s.url}/admin/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });
    for (const [path, body] of [['playnow', {}], ['teams', { person: 'bob', team: 'away' }], ['teams', { mode: 'split' }]] as const) {
      assert.equal((await post(path, body, 'https://elsewhere.example')).status, 403, `${path} from another site`);
    }
    assert.equal(feed().matches.world.live, undefined, 'no match started');
    assert.equal(feed().matches.world.mode, 'balance', 'nobody moved');
    // from the office's own page
    assert.equal((await post('teams', { person: 'bob', team: 'away' }, new URL(s.url).origin)).status, 200);
    assert.equal((await post('playnow', {}, new URL(s.url).origin)).status, 200);
    assert.equal(feed().matches.world.live.kind, 'now');
  } finally { await s.close(); }
});

test('a match bug never stops the office: its tick and the feed go on without it, and nothing half done stays', () => {
  const { office, feed, tick } = world({ at: '2030-01-12T09:00:00Z' });
  tick(); tick('2030-01-12T10:00:01Z');
  const wm = office.worldMatches as unknown as Record<string, unknown>;
  const finish = wm.finish;
  wm.finish = function (this: unknown, ...a: unknown[]) { (finish as (...x: unknown[]) => void).apply(this, a); throw new Error('a test failure'); };
  tick('2030-01-12T10:05:00Z');   // the office's tick goes on
  assert.equal(getMatch(office.store, 'wk_20300112T1000Z')!.state, 'live', 'the half-finished match was undone');
  assert.deepEqual(ledgerOf(office), [], 'and paid nothing');
  wm.worldDoc = () => { throw new Error('a feed failure'); };
  const f = feed();
  assert.equal(f.matches.world, undefined, 'the feed leaves the matches out');
  delete wm.finish; delete wm.worldDoc;
  tick('2030-01-12T10:05:05Z');
  assert.equal(feed().matches.world.played[0].id, 'wk_20300112T1000Z', 'fixed: the match ends and pays');
  assert.ok(ledgerOf(office).length > 0);
});

test('calendar: a time the spring clock change skips plays at the first time after it, once; the autumn one once', () => {
  const at = (s: string) => Date.parse(s);
  // New York, Sunday 10 March 2030: 02:00 to 03:00 does not exist
  assert.deepEqual(slotTimes(at('2030-03-09T00:00:00Z'), at('2030-03-11T00:00:00Z'), 'sun', '02:30', 'America/New_York').map(iso), ['2030-03-10T07:00:00Z']);
  assert.deepEqual(slotTimes(at('2030-03-09T00:00:00Z'), at('2030-03-11T00:00:00Z'), 'sun', '01:30', 'America/New_York').map(iso), ['2030-03-10T06:30:00Z']);
  assert.deepEqual(slotTimes(at('2030-03-16T00:00:00Z'), at('2030-03-18T00:00:00Z'), 'sun', '02:30', 'America/New_York').map(iso), ['2030-03-17T06:30:00Z'], 'the week after: as usual');
  // Lisbon, Sunday 31 March 2030: 01:00 to 02:00 does not exist
  assert.deepEqual(slotTimes(at('2030-03-30T00:00:00Z'), at('2030-04-01T00:00:00Z'), 'sun', '01:30', 'Europe/Lisbon').map(iso), ['2030-03-31T01:00:00Z']);
  // a slot just after the start of the range still counts once the skipped time moves it later
  assert.deepEqual(slotTimes(at('2030-03-10T06:45:00Z'), at('2030-03-10T08:00:00Z'), 'sun', '02:30', 'America/New_York').map(iso), ['2030-03-10T07:00:00Z']);
  // New York, Sunday 3 November 2030: 01:30 comes twice; the match plays once
  assert.equal(slotTimes(at('2030-11-02T00:00:00Z'), at('2030-11-04T00:00:00Z'), 'sun', '01:30', 'America/New_York').length, 1);
  // a world on a daily 02:30 in New York plays it on the night of the change too
  const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => ({ day, time: '02:30' }));
  const { office, tick } = world({ tz: 'America/New_York', world: { calendar: days }, at: '2030-03-08T12:00:00Z' });
  tick();
  for (let t = at('2030-03-08T12:00:00Z'); t <= at('2030-03-12T12:00:00Z'); t += 10 * 60_000) tick(iso(t));
  const ids = office.store.all("SELECT id FROM world_matches WHERE kind = 'weekly' ORDER BY at").map((r) => String(r.id));
  assert.deepEqual(ids, ['wk_20300309T0730Z', 'wk_20300310T0700Z', 'wk_20300311T0630Z', 'wk_20300312T0630Z']);
});
