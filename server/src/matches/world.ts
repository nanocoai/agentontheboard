// World matches (spec/docs/matches.md): the weekly calendar, Play now and practice, the line-ups, the engines'
// timelines, the results and what they pay, and what the feed and the admin page show of them. One per office;
// nothing here runs in a world that plays no matches (the office theme), but a match that is on still ends.
import type { Office } from '../office.ts';
import type { Section } from '../store.ts';
import { DAY, MINUTE, dayStart, iso, ms, localDate, localParts } from '../time.ts';
import { slotTimes } from './calendar.ts';
import { log, errMsg } from '../log.ts';
import { fitsOneLine, nameIn, oneLineName } from '../one-line.ts';
import { hash32 } from './rng.ts';
import { matchSettings, LEVELS, type Level, type MatchSettings, type PadelFormat, type Reward, type TeamMode } from './settings.ts';
import { computeStats, statsFrom, addDays, core, STATS_RULES, type PlayerStats, type StatsRules } from './stats.ts';
import { activityOf } from './activity.ts';
import { planTeams, sidesOf, type Plan } from './teams.ts';
import { LEVEL_BASE } from './bots.ts';
import { simulateSoccer, SOCCER_ENGINE, type SoccerMoment, type SoccerRole } from './soccer.ts';
import { simulatePadel, PADEL_ENGINE, type PadelMoment, type PadelRole } from './padel.ts';
import { checkSoccer, checkPadel, soccerPoints, padelPoints } from './referee.ts';
import { ensureMatchTables, getMatch, liveMatches, playedMatches, matchesBetween, practicesBy, insertMatch, finishMatch, type MatchKind, type MatchRow, type MatchSide } from './store.ts';

type Doc = Record<string, unknown>;
export interface Refusal { code: string; message: string }
/** A match turns done this long after its timeline ends (the 5-second poll does it). */
const END_GRACE = 2_000;
/** At most this many missed weekly matches are played when a stopped server starts again (of the last 7 days). */
const MISSED_MAX = 3;
const PLAYED_MAX = 20, PRACTICE_SHOWN = 5, TIMELINES_SHOWN = 3;
const STATS_CHECK = 10 * MINUTE;

const clean = (o: Doc): Doc => { for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o; };
const secCeil = (t: number): number => Math.ceil(t / 1000) * 1000;
/** A weekly match's id, from its calendar time: the same before it starts (scheduled) and after. */
export const weeklyId = (slot: number): string => 'wk_' + iso(slot).replace(/[-:]/g, '').replace(/00Z$/, 'Z');
type SideName = 'home' | 'away';
const SIDES: readonly SideName[] = ['home', 'away'];

export class WorldMatches {
  private o: Office;
  private statsCache = new Map<string, PlayerStats>();
  private statsKey = '';
  private planCache: { key: string; plan: Plan } | null = null;
  private lastStatsCheck = 0;
  private lastFailure = { msg: '', at: 0 };

  constructor(o: Office) { this.o = o; ensureMatchTables(o.store); }

  /** The world's settings, with the admin page's choice of fixed or even teams. Null: no matches here. */
  settings(): MatchSettings | null {
    const s = matchSettings(this.o.cfg);
    if (!s) return null;
    const mode = this.o.store.kv<string>('wm:mode', '');
    return mode === 'split' || mode === 'balance' ? { ...s, mode: mode as TeamMode } : s;
  }
  private get tz(): string { return this.o.cfg.office.timezone; }
  private get world(): string { return this.o.cfg.office.id; }

  /** The people who play matches: humans who are players and shown, by id. */
  people(): string[] {
    return this.o.ids.players().filter((p) => { const c = this.o.ids.people.get(p); return !!c && c.kind === 'human' && c.shown !== false; }).sort();
  }

  // ---- stats ----
  private statsRules(): StatsRules {
    const sport = (this.o.cfg.rules as unknown as { sport?: { active_day_minutes?: unknown; weekly?: { days?: unknown } } }).sport;
    const active = Number(sport?.active_day_minutes), days = Number(sport?.weekly?.days);
    return { day_cap: STATS_RULES.day_cap, active_minutes: active >= 1 && active <= 240 ? active : STATS_RULES.active_minutes, week_days: days >= 1 && days <= 7 ? days : STATS_RULES.week_days };
  }
  /** The stats cache's key: stats are kept for 10 minutes, or until the ledger or the config moves. */
  private freshStats(): string {
    // a delete of someone's activity (activity.deletes) takes their stats at once
    const key = `${this.o.store.ledgerSeq()}|${this.o.activity.deletes}|${this.o.cfg.hash}|${Math.floor(this.o.now() / STATS_CHECK)}`;
    if (key !== this.statsKey) { this.statsCache.clear(); this.statsKey = key; }
    return key;
  }
  /** A person's stats for an office day (from the days before it). */
  statsOf(person: string, asOf: string): PlayerStats {
    this.freshStats();
    const k = person + '|' + asOf;
    let st = this.statsCache.get(k);
    if (!st) {
      st = computeStats(activityOf(this.o, person, statsFrom(asOf), addDays(asOf, -1)), asOf, this.statsRules());
      this.statsCache.set(k, st);
    }
    return st;
  }
  /** scores.<person>.stats: today's stats of each person who plays (none in a world without matches). The feed's
   *  parts never throw: a failure is logged and leaves the part out, so a match bug cannot stop the feed. */
  statsAll(now: number): Map<string, PlayerStats> {
    try { return this.allStats(now); } catch (e) { this.failed('stats', e); return new Map(); }
  }
  private allStats(now: number): Map<string, PlayerStats> {
    const out = new Map<string, PlayerStats>();
    if (!this.settings()) return out;
    const asOf = localDate(now, this.tz);
    for (const p of this.people()) out.set(p, this.statsOf(p, asOf));
    return out;
  }
  /** True when today's stats changed since the last look (the feed's scores then need a refresh). */
  private statsChanged(now: number): boolean {
    if (!this.settings()) return false;
    const asOf = localDate(now, this.tz);
    const sig = String(hash32(JSON.stringify(this.people().map((p) => [p, this.statsOf(p, asOf)]))));
    if (this.o.store.kv('wm:stats', '') === sig) return false;
    this.o.store.setKv('wm:stats', sig);
    return true;
  }

  // ---- teams ----
  /** The teams for a match on the office day asOf (cached until anything they come from changes). */
  plan(s: MatchSettings, asOf: string): Plan {
    const people = this.people();
    const prev = this.o.store.kv<Record<string, string>>('wm:split', {}), assigned = this.o.store.kv<Record<string, string>>('wm:teams', {});
    const key = JSON.stringify([asOf, this.freshStats(), s, people, prev, assigned]);
    if (this.planCache?.key === key) return this.planCache.plan;
    const plan = planTeams(s, this.world, people.map((id) => ({ id, stats: core(this.statsOf(id, asOf)) })), prev, assigned);
    this.planCache = { key, plan };
    return plan;
  }
  /** Who played how many weekly and Play now matches in the 4 weeks before t. */
  private playedCounts(t: number): Map<string, number> {
    const n = new Map<string, number>();
    for (const m of matchesBetween(this.o.store, iso(t - 28 * DAY), iso(t))) for (const side of [m.home, m.away]) for (const p of side.players || []) if (!p.bot) n.set(p.id, (n.get(p.id) || 0) + 1);
    return n;
  }
  private sidesFor(s: MatchSettings, plan: Plan, at: number, kind: MatchKind, by?: string | null, level?: Level): { home: MatchSide; away: MatchSide } | null {
    const asOf = localDate(at, this.tz);
    return sidesOf(s, this.world, plan, (p) => core(this.statsOf(p, asOf)), this.playedCounts(at), kind === 'practice' ? { by: by || '', level: level || 'normal' } : undefined);
  }
  private formatOf(s: MatchSettings, home: MatchSide, away: MatchSide): Doc {
    return s.sport === 'padel' ? { ...s.padel } : { team_size: Math.max(home.players.length, away.players.length) };
  }

  // ---- the calendar ----
  /** The weekly matches' start times in (a, b] (a time the spring clock change skips plays just after it). */
  slots(s: MatchSettings, a: number, b: number): number[] {
    const out = new Set<number>();
    for (const c of s.calendar) for (const t of slotTimes(a, b, c.day, c.time, this.tz)) out.add(t);
    return [...out].sort((x, y) => x - y);
  }
  nextSlot(s: MatchSettings, now: number): number | null { return this.slots(s, now, now + 8 * DAY)[0] ?? null; }
  /** When the match work is next due (Office.nextDue): the end of a match that is on, plus its grace, or the next
   *  weekly match (a world with a calendar and people), whichever comes first; null when neither. */
  nextDue(now: number): number | null {
    const times = liveMatches(this.o.store).map((m) => ms(m.ends_at) + END_GRACE), s = this.settings();
    const slot = s && s.calendar.length && this.people().length ? this.nextSlot(s, now) : null;
    if (slot !== null) times.push(slot);
    return times.length ? Math.min(...times) : null;
  }

  // ---- making a match ----
  /** Plays a match through: the line-ups, the engine's timeline (checked by the referee) and its times. */
  private build(s: MatchSettings, kind: MatchKind, id: string, at: number, now: number, opts: { by?: string | null; level?: Level } = {}): MatchRow | null {
    const asOf = localDate(at, this.tz);
    const plan = this.plan(s, asOf);
    const sides = this.sidesFor(s, plan, at, kind, opts.by, opts.level);
    if (!sides) return null;
    const { home, away } = sides;
    const seed0 = hash32(`${this.world}:${id}`);
    for (let i = 0; i < 4; i++) {
      const seed = i ? hash32(`${seed0}:${i}`) : seed0;
      const out = s.sport === 'soccer' ? this.soccer(home, away, seed) : this.padel(home, away, seed, s.padel);
      if (!out) continue;
      return {
        id, kind, sport: s.sport, state: 'live', at: iso(at), ends_at: iso(at + Math.ceil(out.duration) * 1000), duration: out.duration, engine: out.engine, seed,
        format: this.formatOf(s, home, away), home, away, score: null, sets: null, winner: null, draw: false, best: null, rewards: null, timeline: out.timeline,
        by: opts.by ?? null, created_at: iso(now),
      };
    }
    throw new Error('the match engine made no valid timeline');
  }
  private soccer(home: MatchSide, away: MatchSide, seed: number): { timeline: unknown[]; duration: number; engine: number } | null {
    const side = (x: MatchSide) => x.players.map((p) => ({ id: p.id, role: p.role as SoccerRole, stats: p.stats }));
    const out = simulateSoccer({ home: side(home), away: side(away), seed });
    const v = checkSoccer(out.timeline, home.players.map((p) => p.id), away.players.map((p) => p.id));
    if (v.errors.length || v.score[0] !== out.score[0] || v.score[1] !== out.score[1]) { log.warn('soccer timeline refused', { seed, errors: v.errors.slice(0, 3) }); return null; }
    return { timeline: out.timeline, duration: out.duration, engine: SOCCER_ENGINE };
  }
  private padel(home: MatchSide, away: MatchSide, seed: number, format: PadelFormat): { timeline: unknown[]; duration: number; engine: number } | null {
    const pair = (x: MatchSide) => x.players.map((p) => ({ id: p.id, role: p.role as PadelRole, stats: p.stats }));
    const out = simulatePadel({ home: pair(home), away: pair(away), seed, format });
    const v = checkPadel(out.timeline, pair(home), pair(away), format);
    if (v.errors.length || v.score[0] !== out.score[0] || v.score[1] !== out.score[1]) { log.warn('padel timeline refused', { seed, errors: v.errors.slice(0, 3) }); return null; }
    return { timeline: out.timeline, duration: out.duration, engine: PADEL_ENGINE };
  }
  /** Keeps the teams the match was made with: the split for the next balance, new people's teams when fixed. */
  private keepTeams(s: MatchSettings, at: number): void {
    const plan = this.plan(s, localDate(at, this.tz));
    if (s.mode === 'split') this.o.store.setKv('wm:teams', plan.of);
    else if (!plan.vs_bots) this.o.store.setKv('wm:split', plan.of);
  }

  // ---- the end of a match ----
  /** Turns a live match done: its result from the timeline, the player of the match, the pay, the event. */
  private finish(m: MatchRow, s: MatchSettings | null): void {
    const S = this.o.store;
    let score: [number, number], sets: Array<[number, number]> | null = null;
    if (m.sport === 'soccer') score = checkSoccer(m.timeline as SoccerMoment[], m.home.players.map((p) => p.id), m.away.players.map((p) => p.id)).score;
    else {
      const pair = (x: MatchSide) => x.players.map((p) => ({ id: p.id, role: p.role as PadelRole, stats: p.stats }));
      const v = checkPadel(m.timeline as PadelMoment[], pair(m.home), pair(m.away), m.format as unknown as PadelFormat);
      score = v.score; sets = v.sets || [];
    }
    const won: SideName | null = score[0] === score[1] ? null : score[0] > score[1] ? 'home' : 'away';
    m.score = score; m.sets = sets; m.draw = !won; m.winner = won ? m[won].team : null; m.state = 'done';
    m.best = this.bestOf(m, won);
    m.rewards = m.kind === 'practice' || !s ? {} : this.pay(m, s, won);
    finishMatch(S, m);
    if (m.kind === 'practice') return;
    const lost: SideName | null = won ? (won === 'home' ? 'away' : 'home') : null;
    S.run('INSERT OR IGNORE INTO match_results (id, challenge, at, winner, loser, score, ghost, live, pot, kind, fixture, draw, best, sport) VALUES (?,NULL,?,?,?,?,0,0,0,?,?,?,?,?)',
      'wr_' + m.id, m.ends_at, m[won || 'home'].team, m[lost || 'away'].team, scoreText(m), 'world', m.id, m.draw ? 1 : 0, m.best, m.sport);
    const people = SIDES.flatMap((x) => m[x].players.filter((p) => !p.bot).map((p) => p.id));
    const actor = m.best || people[0];
    if (!actor) return;
    this.o.gameEvent({ id: 'wresult:' + m.id, kind: 'match_result', at: m.ends_at, actor, targets: people.filter((p) => p !== actor), subject: { kind: 'other', ref: m.id, title: titleOf(m) }, text: resultLine(m) });
  }
  /** The player of the match: a person (never a bot), by what they did, the winners a little ahead. Not after a clear
   *  loss in practice (soccer, by two goals or more), unless they scored or set up a goal: who practises alone is the
   *  only person in the match, and the title would sound like a joke. Null then, when nobody else has it. */
  private bestOf(m: MatchRow, won: SideName | null): string | null {
    const pts = m.sport === 'soccer' ? soccerPoints(m.timeline as SoccerMoment[]) : padelPoints(m.timeline as PadelMoment[]);
    const bonus = m.sport === 'soccer' ? 2 : 3;
    const beaten = m.kind === 'practice' && m.sport === 'soccer' && Math.abs(m.score![0] - m.score![1]) >= 2;
    const inGoals = new Set((m.timeline as SoccerMoment[]).flatMap((g) => (g.kind === 'goal' ? [g.by, g.assist] : [])));
    let best: string | null = null, top = -Infinity;
    for (const x of SIDES) for (const p of m[x].players) {
      if (p.bot || (beaten && x !== won && !inGoals.has(p.id))) continue;
      const v = (pts.get(p.id) || 0) + (x === won ? bonus : 0);
      if (v > top + 1e-9 || (Math.abs(v - top) <= 1e-9 && best !== null && p.id < best)) { top = v; best = p.id; }
    }
    return best;
  }
  /** Pays the people who played (the day's limit on paid matches holds): playing, winning or a draw, the best. */
  private pay(m: MatchRow, s: MatchSettings, won: SideName | null): Record<string, Reward> {
    const R = s.rewards, day = localDate(ms(m.ends_at), this.tz), title = titleOf(m), out: Record<string, Reward> = {};
    for (const x of SIDES) for (const p of m[x].players) {
      if (p.bot || this.paidMatches(p.id, day, m.id) >= R.per_day) continue;
      const lines: Array<[string, string, Reward, string]> = [['play', 'match_play', R.play, `Played ${title}`]];
      // a win and a draw as their player says them: their side's score first
      const other = nameIn(m[x === 'home' ? 'away' : 'home'].name);
      if (!won) lines.push(['draw', 'match_draw', R.draw, `Drew ${scoreText(m)} with ${other}`]);
      else if (x === won) lines.push(['win', 'match_win', R.win, `Won ${scoreText(m, won)} against ${other}`]);
      if (m.best === p.id) lines.push(['best', 'match_best', R.best, `Player of the match, ${title}`]);
      let xp = 0, coins = 0;
      for (const [k, rule, r, text] of lines) {
        if (!r.xp && !r.coins) continue;
        this.o.store.appendLedger({ id: `wm:${m.id}:${p.id}:${k}`, person: p.id, at: m.ends_at, rule, kind: 'earn', xp: r.xp, coins: r.coins, text, group_key: null, meta: { match: m.id, day } });
        xp += r.xp; coins += r.xp + r.coins;
      }
      if (xp || coins) out[p.id] = { xp, coins };
    }
    return out;
  }
  private paidMatches(person: string, day: string, except: string): number {
    return Number(this.o.store.get("SELECT COUNT(DISTINCT json_extract(meta, '$.match')) AS n FROM ledger WHERE person = ? AND rule IN ('match_play','match_win','match_draw','match_best') AND json_extract(meta, '$.day') = ? AND json_extract(meta, '$.match') != ?", person, day, except)?.n || 0);
  }

  // ---- time ----
  /** Due work (inside the office's transaction): matches that ended, weekly matches that start, a new day's stats.
   *  It never throws: a failure undoes only its own writes (store.nested: a savepoint) and is logged, so a match bug
   *  cannot stop the office's tick or its start. */
  tick(now: number): Set<Section> {
    try { return this.o.store.nested(() => this.due(now)); }
    catch (e) {
      this.failed('tick', e);
      return new Set();
    }
  }
  /** Logs a failure, the same one at most every 10 minutes (the 5-second poll would repeat it). */
  private failed(what: string, e: unknown): void {
    const msg = `${what}: ${errMsg(e)}`, now = this.o.now();
    if (msg === this.lastFailure.msg && now - this.lastFailure.at < 10 * MINUTE) return;
    this.lastFailure = { msg, at: now };
    log.error('world matches failed', { what, error: errMsg(e) });
  }
  private due(now: number): Set<Section> {
    const out = new Set<Section>(), S = this.o.store;
    const s = this.settings();
    for (const m of liveMatches(S)) {
      if (ms(m.ends_at) + END_GRACE > now) continue;
      this.finish(m, s);
      out.add('matches');
      if (m.kind !== 'practice') out.add('scores').add('whats_new');
    }
    if (!s) {
      // matches are off: forget the calendar's place, so turning them on again later plays no missed matches
      if (S.kv<number>('wm:checked', 0)) S.setKv('wm:checked', 0);
      if (S.kv<number>('wm:held', 0)) S.setKv('wm:held', 0);
      return out;
    }
    const checked = S.kv<number>('wm:checked', 0);
    if (!checked) S.setKv('wm:checked', now);
    else if (now > checked) {
      let upTo = now;
      if (s.calendar.length && this.people().length) {
        // a server that was stopped plays the matches it missed (the last few of the last 7 days), as done
        const due = this.slots(s, Math.max(checked, now - 7 * DAY), now).slice(-MISSED_MAX);
        for (const slot of due) {
          if (getMatch(S, weeklyId(slot))) continue;
          // one match at a time: a weekly match whose time comes while another is on starts right after it
          if (liveMatches(S).length) { upTo = slot - 1; S.setKv('wm:held', slot); break; }
          const at = S.kv<number>('wm:held', 0) === slot ? Math.max(slot, secCeil(now)) : slot;
          S.setKv('wm:held', 0);
          const m = this.build(s, 'weekly', weeklyId(slot), at, now);
          if (!m) continue;
          this.keepTeams(s, at);
          this.start(m, now);
          out.add('matches');
          if (ms(m.ends_at) + END_GRACE <= now) { this.finish(m, s); out.add('scores').add('whats_new'); }
        }
      }
      S.setKv('wm:checked', upTo);
    }
    const day = localDate(now, this.tz);
    if (S.kv('wm:day', '') !== day) { S.setKv('wm:day', day); out.add('scores'); out.add('matches'); }
    return out;
  }
  /** The 5-second timer: ends matches on time, starts weekly ones, and looks at the stats every 10 minutes. */
  poll(): void {
    try {
      const now = this.o.now();
      if (!this.settings() && !liveMatches(this.o.store).length) return;
      const sections = this.o.store.tx(() => this.tick(now));
      if (now - this.lastStatsCheck >= STATS_CHECK) { this.lastStatsCheck = now; if (this.statsChanged(now)) { sections.add('scores'); sections.add('matches'); } }
      if (sections.size) this.o.changed(sections);
    } catch (e) { this.failed('poll', e); }
  }

  // ---- asking for a match ----
  /** Refused when a match is on, or when this one would still be on when the next weekly match starts. */
  private busy(s: MatchSettings, now: number, duration: number): Refusal | null {
    if (liveMatches(this.o.store).length) return { code: 'invalid', message: 'A match is on now. Watch it, and try again after it.' };
    const next = this.nextSlot(s, now);
    if (next !== null && now + duration * 1000 + MINUTE > next) {
      const p = localParts(next, this.tz);
      return { code: 'invalid', message: `The weekly match starts at ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}. Try again after it.` };
    }
    return null;
  }
  /** practice: a player's team, with them in it, against bots at a level. Pays nothing. */
  practice(person: string, level: unknown, now: number): Refusal | null {
    const s = this.settings();
    if (!s) return { code: 'forbidden', message: 'This world plays no team matches.' };
    if (!this.people().includes(person)) return { code: 'forbidden', message: 'Only the world\'s players can practise.' };
    const lv: Level = LEVELS.includes(level as Level) ? level as Level : 'normal';
    const today = dayStart(localDate(now, this.tz), this.tz);
    if (practicesBy(this.o.store, person, iso(today)) >= s.practice_per_day) return { code: 'rate_limited', message: `You played your ${s.practice_per_day} practice matches today. Come back tomorrow.` };
    const at = secCeil(now);
    const m = this.build(s, 'practice', `pr_${at.toString(36)}`, at, now, { by: person, level: lv });
    if (!m) return { code: 'forbidden', message: 'Only the world\'s players can practise.' };
    const busy = this.busy(s, now, m.duration);
    if (busy) return busy;
    this.start(m, now);
    return null;
  }
  /** play_now: the world's match, now (an admin asks; the caller checks that). by: who asked, if known. */
  playNow(by: string | null, now: number): Refusal | null {
    const s = this.settings();
    if (!s) return { code: 'forbidden', message: 'This world plays no team matches.' };
    if (!this.people().length) return { code: 'invalid', message: 'Nobody plays in this world yet.' };
    const at = secCeil(now);
    const m = this.build(s, 'now', `now_${at.toString(36)}`, at, now, { by });
    if (!m) return { code: 'invalid', message: 'Nobody plays in this world yet.' };
    const busy = this.busy(s, now, m.duration);
    if (busy) return busy;
    this.keepTeams(s, at);
    this.start(m, now);
    return null;
  }
  /** Keeps a match that starts, and tells the Game Master's commentary (gm/commentary.ts: it makes and keeps the
   *  match's lines, from the template and the day's colour, with no call to the AI service; it never throws). */
  private start(m: MatchRow, now: number): void {
    insertMatch(this.o.store, m);
    this.o.gm.commentary.started(m, now);
  }
  /** May this viewer do this action (viewer.can)? Only the world matches' own actions are asked about. */
  can(action: string, person: string, admin: boolean): boolean {
    if (action !== 'practice' && action !== 'play_now') return true;
    if (!this.settings()) return false;
    return action === 'play_now' ? admin : this.people().includes(person);
  }

  // ---- the feed ----
  private matchDoc(m: MatchRow, timeline: boolean): Doc {
    const done = m.state === 'done';
    return clean({
      id: m.id, kind: m.kind, sport: m.sport, state: m.state, at: m.at, ends_at: m.ends_at, duration: m.duration, engine: m.engine, seed: m.seed,
      format: m.format, home: sideDoc(m.home), away: sideDoc(m.away),
      score: done ? m.score : undefined, sets: done && m.sport === 'padel' ? m.sets : undefined,
      winner: done && m.winner ? m.winner : undefined, draw: done && m.draw ? true : undefined, best: done && m.best ? m.best : undefined,
      rewards: done ? m.rewards || {} : undefined, timeline: timeline ? m.timeline : undefined,
      // the Game Master's lines, with the moments they are about (gm/commentary.ts)
      commentary: timeline ? this.o.gm.commentary.doc(m) : undefined,
    });
  }
  /** matches.world: the teams, their bots, the calendar and the next, live and played matches. Undefined: none here. */
  feedDoc(now: number): Doc | undefined {
    try { return this.worldDoc(now); } catch (e) { this.failed('feed', e); return undefined; }
  }
  private worldDoc(now: number): Doc | undefined {
    const s = this.settings();
    if (!s) return undefined;
    const S = this.o.store, asOf = localDate(now, this.tz);
    const plan = this.plan(s, asOf);
    const live = liveMatches(S)[0];
    const n = this.nextWeekly(s, plan, now);
    const next = n ? { id: weeklyId(n.at), kind: 'weekly', sport: s.sport, state: 'scheduled', at: iso(n.at), format: this.formatOf(s, n.home, n.away), home: sideDoc(n.home), away: sideDoc(n.away) } : undefined;
    // the played ones: practice only from the last day (5 at most); the newest 3 with their timelines
    const played = playedMatches(S, PLAYED_MAX, TIMELINES_SHOWN, { since: iso(now - DAY), limit: PRACTICE_SHOWN });
    const bots = [...plan.teams[0].bots, ...plan.teams[1].bots];
    return clean({
      sport: s.sport, format: s.sport === 'padel' ? { ...s.padel } : s.fill ? { team_size: s.team_size } : {}, mode: s.mode,
      teams: plan.teams.map((t) => clean({ id: t.id, name: t.name, colour: t.colour, people: t.people, bots: t.bots.map((b) => b.id), bots_only: t.bots_only ? true : undefined })),
      bots: bots.map((b) => ({ id: b.id, name: b.name, cast: b.cast, level: b.level, stats: b.stats })),
      calendar: s.calendar, rewards: s.rewards, next, live: live ? this.matchDoc(live, true) : undefined,
      played: played.map((m, i) => this.matchDoc(m, i < TIMELINES_SHOWN)),
    });
  }
  /** What's new of the matches (whats_new, kind match): one line for each weekly and Play now match that ended, newest
   *  first, at its end. Made from the matches, not kept with the office's news: a name in it is the world's of now, and
   *  a person who left is in none. */
  newsDoc(): Doc[] {
    try {
      if (!this.settings()) return [];
      const people = this.o.ids.people;
      return playedMatches(this.o.store, PLAYED_MAX, 0, { since: '', limit: 0 }).map((m) => ({
        id: 'match:' + m.id, at: m.ends_at, kind: 'match',
        title: resultLine(m) + (m.best && people.has(m.best) ? `. Player of the match: ${nameIn(this.o.ids.firstName(m.best))}` : ''),
      }));
    } catch (e) { this.failed('news', e); return []; }
  }

  /** The calendar's next match with today's line-ups; null without one, or without people. */
  private nextWeekly(s: MatchSettings, plan: Plan, now: number): { at: number; home: MatchSide; away: MatchSide } | null {
    const slot = this.nextSlot(s, now), sides = slot === null ? null : this.sidesFor(s, plan, now, 'weekly');
    return slot !== null && sides ? { at: slot, ...sides } : null;
  }
  /** What the board page of a club shows of its matches (board/match-card.ts): the one that is on; the last one played
   *  (weekly or Play now: a practice is the matter of who played it), both with their timelines; and the calendar's next
   *  with today's line-ups. All null in a world that plays none. */
  forPage(now: number): { live: MatchRow | null; last: MatchRow | null; next: { at: number; home: MatchSide; away: MatchSide } | null } {
    try {
      const s = this.settings(), S = this.o.store;
      if (s) return { live: liveMatches(S)[0] ?? null, last: playedMatches(S, 1, 1, { since: '', limit: 0 })[0] ?? null, next: this.nextWeekly(s, this.plan(s, localDate(now, this.tz)), now) };
    } catch (e) { this.failed('board page', e); }
    return { live: null, last: null, next: null };
  }

  // ---- the admin page ----
  adminState(now: number): Doc | null {
    try { return this.adminDoc(now); } catch (e) { this.failed('admin', e); return null; }
  }
  private adminDoc(now: number): Doc | null {
    const s = this.settings();
    if (!s) return null;
    const asOf = localDate(now, this.tz), plan = this.plan(s, asOf);
    const name = (p: string): string => this.o.ids.name(p);
    const slot = this.nextSlot(s, now), live = liveMatches(this.o.store)[0];
    return {
      sport: s.sport, mode: s.mode, team_size: s.fill ? s.team_size : null, vs_bots: plan.vs_bots, bot_level: s.bot_level, bot_most: LEVEL_BASE[s.bot_level], calendar: s.calendar, next_at: slot !== null ? iso(slot) : null,
      teams: plan.teams.map((t) => ({
        id: t.id, name: t.name, colour: t.colour, bots_only: !!t.bots_only,
        people: t.people.map((p) => ({ id: p, name: name(p), overall: this.statsOf(p, asOf).overall })),
        bots: t.bots.map((b) => ({ name: b.name, level: b.level, overall: b.stats.overall })),
      })),
      live: live ? { id: live.id, kind: live.kind, at: live.at, ends_at: live.ends_at, title: `${nameIn(live.home.name)} – ${nameIn(live.away.name)}`, commentary: this.o.gm.commentary.adminDoc(live, now) } : null,
      played: playedMatches(this.o.store, 5, TIMELINES_SHOWN).map((m) => ({ id: m.id, kind: m.kind, at: m.at, title: titleOf(m), best: m.best ? name(m.best) : null, commentary: this.o.gm.commentary.adminDoc(m) })),
    };
  }
  /** The Teams card's edits: move a person (the teams are fixed from then on), even teams again, Play now. */
  adminEdit(action: string, body: Record<string, unknown>, now: number): string | null {
    const s = this.settings();
    if (!s) return 'This world plays no team matches.';
    const S = this.o.store;
    if (action === 'playnow') {
      const r = this.playNow(null, now);
      if (r) return r.message;
    } else if (action === 'teams' && body.mode === 'balance') {
      S.setKv('wm:mode', 'balance');
    } else if (action === 'teams') {
      const person = String(body.person || ''), team = String(body.team || '');
      if (!this.people().includes(person)) return 'There is no such player.';
      if (!s.teams.some((t) => t.id === team)) return 'There is no such team.';
      const plan = this.plan(s, localDate(now, this.tz));
      // from the teams as they are now: in a small world that plays bots, everyone starts in the first team
      S.setKv('wm:teams', { ...plan.of, [person]: team });
      S.setKv('wm:mode', 'split');
    } else return 'unknown edit';
    this.planCache = null;
    this.o.changed(['matches']);
    return null;
  }
}

function sideDoc(x: MatchSide): Doc {
  // a match keeps its sides as they were (store.ts): their names on one line (one-line.ts), whatever rule they were kept by
  const fit = (s: string): string => (fitsOneLine(s) ? s : oneLineName(s));
  const players = x.players?.map((p) => (typeof p.name === 'string' && !fitsOneLine(p.name) ? { ...p, name: oneLineName(p.name) } : p));
  return clean({ team: x.team, name: typeof x.name === 'string' ? fit(x.name) : x.name, colour: x.colour, players, bench: x.bench, bots_only: x.bots_only ? true : undefined });
}
/** The score in words: goals (soccer), the set's games (padel, one set) or sets won. from: whose number first. */
function scoreText(m: MatchRow, from: SideName = 'home'): string {
  const sc = m.score || [0, 0];
  let pair: [number, number] = sc;
  if (m.sport === 'padel' && m.sets && m.sets.length === 1) pair = m.sets[0];
  return from === 'home' ? `${pair[0]}–${pair[1]}` : `${pair[1]}–${pair[0]}`;
}
/** A done match's result in a sentence, the winner first: "Reds beat Blues 3–2", "Reds and Blues drew 2–2". */
function resultLine(m: MatchRow): string {
  const won: SideName | null = m.draw || !m.winner ? null : m.winner === m.home.team ? 'home' : 'away';
  if (!won) return `${nameIn(m.home.name)} and ${nameIn(m.away.name)} drew ${scoreText(m)}`;
  return `${nameIn(m[won].name)} beat ${nameIn(m[won === 'home' ? 'away' : 'home'].name)} ${scoreText(m, won)}`;
}
/** "Reds 3–2 Blues", each team's name isolated (one-line.ts nameIn): the score stays between the right names in
 *  either direction. */
export function titleOf(m: MatchRow): string { return m.score ? `${nameIn(m.home.name)} ${scoreText(m)} ${nameIn(m.away.name)}` : `${nameIn(m.home.name)} – ${nameIn(m.away.name)}`; }
