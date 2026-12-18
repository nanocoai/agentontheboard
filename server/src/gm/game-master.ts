// The Game Master (spec/docs/game-master.md; docs/worlds.md, Game Master). In a world that counts real activity and
// has a board, it posts one thread a week (Monday at 09:00 world time, or at the first tick after it): the summary of
// the week before, then the week's challenges. At each tick (Office.tick, about every 30 seconds) it checks the
// challenges against the records (week.ts), pays each person once and replies on the week's thread. A week's row,
// its challenges and its thread are written in one transaction, so a restart or a config reload never posts a week
// twice. With an AI service (OFFICE_AI_URL), the summary's text comes from it (texts.ts) and the thread waits for the
// answer in the background, at most CHECK_TIMEOUT_MS (an answer that comes after the week ended posts nothing);
// without one, or when the text fails its checks, the template writes it. A world with a manager (an admin's own AI
// agent: manager/) asks it instead, never the AI service: its task opens on Monday at 06:00, and the thread posts at
// 09:00 with its text that passed (the first one that passes: after it, no text of the manager's replaces it),
// checked again on the facts then, and a fixed line that names it (creditLine); else with the template's. Each week
// keeps its facts and each reply its list, so "Delete all my activity" can take a person out of the posts (forget).
// The summary's facts, its text and the AI's answer are never logged.
import { createHash } from 'node:crypto';
import type { Office } from '../office.ts';
import type { Section } from '../store.ts';
import { Board, GAME_MASTER, LIMITS } from '../board/board.ts';
import { activityOn } from '../activity/activity.ts';
import { deleteMarks, isDeletedLine } from '../activity/deleted.ts';
import { postTitle } from '../board/rules.ts';
import type { CheckerConfig } from '../activity/checker.ts';
import { aiService } from '../runtime.ts';
import { addDays, dayName, mondayOf } from '../activity/sport.ts';
import { titleOf } from '../matches/world.ts';
import type { MatchRow } from '../matches/store.ts';
import { iso, localDate, localToUtc, ms } from '../time.ts';
import { random } from '../web.ts';
import { log, errMsg } from '../log.ts';
import { challengeText, weekChallenges, type Challenge, type ChallengeKind } from './challenges.ts';
import { coinsEarned, midnight, progressOf, readWeek, weekPlayers, type Week } from './week.ts';
import { askSummary, checkText, creditLine, doneReply, factsOf, summaryRequest, templateSummary, weeklyThread, type SummaryRequest, type WeekFacts } from './texts.ts';
import { plain, shortNames } from './names.ts';
import { nameIn, sentenceLineText, withoutIsolates } from '../one-line.ts';
import { Commentary } from './commentary.ts';
import { speaksAsClub } from '../brand.ts';
import type { ManagerRow } from '../manager/manager.ts';

/** The weekly thread's time: Monday at 09:00, world time. */
export const POST_AT = { hour: 9, minute: 0 } as const;
/** The world's manager's summary task opens on the thread's Monday at this time, world time. */
export const AGENT_OPENS = { hour: 6, minute: 0 } as const;
/** The texts the world's manager may send for a week's summary. */
export const SUMMARY_TRIES = 3;
/** The answer to an id that is no summary that waits for the manager now. */
export const NO_SUMMARY = 'No summary with this id waits for you: see manager_waiting.';
/** The kv row of the world's manager's text for the next weekly thread (Draft). It goes when a week's thread posts, and
 *  "Delete all my activity" by a player of its facts drops its text (forget). */
const DRAFT = 'gm:agent_text';
/** The world's manager's work on the next thread's summary: its week, the manager (its token's id), its text that
 *  passed the checks (null: none yet; the first that passes, and then it takes no other), the players of the facts
 *  that text was checked with (their ids: forget), the texts it sent, and whether the week went back to the template
 *  (the manager handed it back, or a player of those facts deleted all their activity). */
interface Draft { week: string; manager: string; text: string | null; players: string[]; tries: number; back: boolean }
// A week's row keeps the facts and the text of its summary, and a reply its list, as long as the posts are there:
// "Delete all my activity" writes them again without the person (forget).
const SCHEMA = `
CREATE TABLE IF NOT EXISTS gm_weeks (week TEXT PRIMARY KEY, thread TEXT NOT NULL, summary TEXT NOT NULL, posted_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS gm_challenges (
  week TEXT NOT NULL, id TEXT NOT NULL, pos INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, goal INTEGER NOT NULL, coins INTEGER NOT NULL,
  PRIMARY KEY (week, id)
);
CREATE TABLE IF NOT EXISTS gm_replies (id TEXT PRIMARY KEY, week TEXT NOT NULL, thread TEXT NOT NULL, done TEXT NOT NULL);
`;
/** Columns added to gm_weeks since its first version: the summary's facts (JSON) and text, and the name of the world's
 *  manager that wrote the text (its line names it). */
const WEEK_COLUMNS = ['facts', 'text', 'agent'];
/** A completion as a reply keeps it: who (and the name the reply gave them) and the challenge. */
interface Done { person: string; name: string; challenge: Challenge }

/** A week the Game Master posted: its thread, and where the summary's text came from (none: no summary; agent: the
 *  world's manager, by the name it had then). */
export interface WeekRow { week: string; thread: string; summary: 'ai' | 'agent' | 'template' | 'none'; agent?: string; posted_at: string }
/** A challenge as the feed has it: its words, what it pays, each player's count (progressOf) and who it paid. */
export interface ChallengeDoc { id: string; kind: ChallengeKind; title: string; text: string; goal: number; coins: number; progress: Record<string, number>; done: string[] }
/** The feed's game_master section (spec/v0/feed.schema.json). */
export interface GameMasterDoc { week?: { start: string; end: string }; thread?: string; summary?: { by: string; agent?: string }; next_post: string; challenges: ChallengeDoc[] }
/** A week's thread before it posts: the week's challenges, and the facts of the week before (null: no summary). */
interface Plan { week: string; challenges: Challenge[]; facts: WeekFacts | null }

/** The ledger group of a week's challenges; a line's id adds the challenge and the person. */
export const challengeGroup = (week: string): string => `gm_challenge:${week}`;

export class GameMaster {
  /** The AI service's address and token; undefined: the runtime's (runtime.ts aiService: on Node from the environment,
   *  OFFICE_AI_URL and OFFICE_AI_TOKEN). Tests set it. */
  ai: CheckerConfig | null | undefined = undefined;
  /** The match commentary (commentary.ts): in every world that plays matches, with the same AI service. */
  readonly commentary: Commentary;
  private o: Office;
  private board: Board;
  private job: Promise<void> | null = null;
  /** Weeks whose text this process asked the AI service for: a week asks once, a second try takes the template. */
  private asked = new Set<string>();
  /** People who deleted their activity while a thread waits for its text: it leaves them out (forget). */
  private left = new Set<string>();
  private cache: { key: string; week: Week } | null = null;

  constructor(o: Office) {
    this.o = o;
    this.board = new Board(o);
    this.commentary = new Commentary(o, () => this.aiConfig(), () => this.on());
    o.store.exec(SCHEMA);
    o.store.addColumns('gm_weeks', WEEK_COLUMNS.map((c) => [c, 'TEXT'] as const));
  }

  /** It runs in a world that counts real activity and has a board. */
  on(): boolean { return activityOn(this.o) && !!this.board.source(); }
  private tz(): string { return this.o.cfg.office.timezone || 'UTC'; }
  private theme(): string { return this.o.cfg.world.theme; }
  /** The AI service the texts may come from: none while an admin chose No AI (manager/manager.ts noAi). */
  private aiConfig(): CheckerConfig | null {
    if (this.o.manager?.noAi()) return null;
    return this.ai === undefined ? aiService(this.o.runtime) : this.ai;
  }
  /** A week's thread time: its Monday at POST_AT, world time. */
  postTime(monday: string): number { return localToUtc(+monday.slice(0, 4), +monday.slice(5, 7), +monday.slice(8, 10), POST_AT.hour, POST_AT.minute, this.tz()); }
  /** The next week's thread time after `now` (Office.nextDue: a thread due now is the tick's), or null while the Game
   *  Master is off. */
  nextPost(now = this.o.now()): number | null { return this.on() ? this.postTime(addDays(this.dueWeek(now), 7)) : null; }
  /** The week whose thread is due: this week once its Monday's post time has come, else the week before. */
  dueWeek(now = this.o.now()): string {
    const monday = mondayOf(localDate(now, this.tz()));
    return now >= this.postTime(monday) ? monday : addDays(monday, -7);
  }
  /** Whether a week's thread is still to post: it has none, its week is not over (on a Monday before the post time
   *  the week before is over, and waits for nothing), and it has players. */
  private pending(week: string, now: number): boolean {
    return !this.weekRow(week) && now < midnight(addDays(week, 7), this.tz()) && weekPlayers(this.o, week, now).length > 0;
  }
  weekRow(week: string): WeekRow | null { const r = this.o.store.get('SELECT * FROM gm_weeks WHERE week = ?', week); return r ? rowOf(r) : null; }
  /** The latest week with a thread: its challenges are the ones that count now. */
  current(): WeekRow | null { const r = this.o.store.get('SELECT * FROM gm_weeks ORDER BY week DESC LIMIT 1'); return r ? rowOf(r) : null; }
  challengesOf(week: string): Challenge[] {
    return this.o.store.all('SELECT * FROM gm_challenges WHERE week = ? ORDER BY pos', week).map((r) => ({
      id: String(r.id), kind: String(r.kind) as ChallengeKind, title: String(r.title), goal: Number(r.goal), coins: Number(r.coins),
    }));
  }
  /** Resolves once a thread that waits for the AI's text is posted (at once when none waits). */
  settled(): Promise<void> { return this.job ?? Promise.resolve(); }

  // ---- each tick ----
  tick(now = this.o.now()): Section[] {
    // the match commentary forgets old lines, also while the Game Master is off, and asks for the day's colour while
    // it is on (it never throws)
    this.commentary.tick(now);
    if (!this.on()) return [];
    // the office's tick goes on whatever happens here
    try { return this.step(now); } catch (e) { log.warn('game master: the tick failed', { error: errMsg(e) }); return []; }
  }
  private step(now: number): Section[] {
    const S = this.o.store, out = new Set<Section>();
    if (!S.kv('gm:since', '')) S.setKv('gm:since', iso(now));
    if (!this.job) {
      const due = this.dueWeek(now);
      if (this.pending(due, now) && S.boardPostCount() < LIMITS.total) {
        // the week before's challenges close now: their last completions first, so the summary counts them
        const last = this.current();
        if (last && last.week < due && this.checkWeek(last.week, now)) out.add('scores');
        const plan = this.plan(due, now);
        // a world with a manager has its text, never the AI service's (one way at a time, and no back-up for it)
        const m = plan.facts ? this.o.manager.current() : null;
        const ai = plan.facts && !m && !this.asked.has(due) ? this.aiConfig() : null;
        if (m) {
          const text = this.agentText(due, m, plan.facts!);
          if (this.post(plan, text ?? templateSummary(plan.facts!), text ? 'agent' : 'template', now, text ? m.name : null)) out.add('game_master');
        }
        // nothing in production waits for the job (only tests, by settled()): its error is caught and logged here, and
        // the next tick posts the week's thread with the template's text
        else if (ai) {
          this.asked.add(due); this.left.clear();
          this.job = this.write(plan, ai).catch((e) => { log.warn('game master: the weekly thread with the AI\'s text failed', { week: due, error: errMsg(e) }); }).finally(() => { this.job = null; });
        }
        else if (this.post(plan, plan.facts ? templateSummary(plan.facts) : null, plan.facts ? 'template' : 'none', now)) out.add('game_master');
      }
      const cur = this.current();
      if (!this.job && cur && this.checkWeek(cur.week, now)) out.add('scores');
    }
    // the section changes when what it shows does (the records move the players' progress)
    const sig = createHash('sha1').update(JSON.stringify(this.doc(now))).digest('hex');
    if (sig !== S.kv('gm:doc', '')) { S.setKv('gm:doc', sig); out.add('game_master'); }
    return [...out];
  }

  /** The thread of a week: its challenges, and the summary of the week that just ended unless the Game Master started
   *  after it ended. */
  private plan(week: string, now: number): Plan {
    const since = ms(this.o.store.kv('gm:since', iso(now)));
    const facts = since < midnight(week, this.tz()) ? this.facts(addDays(week, -7), now) : null;
    const challenges = weekChallenges(this.o.cfg.world.theme, week, this.o.activity.rules, !!this.o.worldMatches.settings());
    return { week, challenges, facts };
  }
  /** Waits for the AI's text, checks it, and posts the thread with it or with the template's. */
  private async write(plan: Plan, ai: CheckerConfig): Promise<void> {
    const t0 = Date.now(), req = summaryRequest(plan.facts!);
    let text: string | null = null, why = '', facts = plan.facts!;
    try {
      const c = checkText(await askSummary(ai, req), req);
      if (c.ok) text = c.text; else why = c.why;
    } catch (e) { why = errMsg(e); }
    // someone who deleted their activity while the text was on its way is left out, as forget does for posts
    const gone = facts.players.filter((p) => this.left.has(p.id));
    if (gone.length) {
      facts = factsOf(facts.world, facts.week, facts.players.filter((p) => !this.left.has(p.id)), facts.matches);
      plan = { ...plan, facts };
      if (text && (gone.some((p) => mentions(text!, p.name)) || !checkText(text, summaryRequest(facts)).ok)) { text = null; why = 'a player deleted their activity'; }
    }
    try {
      const now = this.o.now();
      if (!this.post(plan, text ?? templateSummary(facts), text ? 'ai' : 'template', now)) {
        if (this.over(plan.week, now)) log.info('game master: the week ended before its text came; no thread for it', { week: plan.week, ms: Date.now() - t0 });
        return;
      }
      if (why) log.info('game master: the template wrote the summary', { week: plan.week, why, ms: Date.now() - t0 });
      this.o.changed(['game_master']);
    } catch (e) { log.warn('game master: the weekly thread was not posted', { week: plan.week, error: errMsg(e) }); }
  }
  /** Whether a week is over (its Sunday has ended, world time). */
  private over(week: string, now: number): boolean { return now >= midnight(addDays(week, 7), this.tz()); }
  /** Posts a week's thread, once, while the week runs: false when the week has one already, is over (an AI's text
   *  that came after its Sunday: nothing posts, so nothing pays for it) or the board is full. `agent`: the name of the
   *  world's manager that wrote the text (its line goes under the text). The manager's work on the summary goes. */
  private post(plan: Plan, text: string | null, summary: WeekRow['summary'], now: number, agent: string | null = null): boolean {
    const S = this.o.store, at = iso(now);
    if (S.boardPostCount() >= LIMITS.total) return false;
    const sum = plan.facts && text !== null ? { facts: plan.facts, text, ...(agent ? { credit: this.credit(agent) } : {}) } : null;
    const th = weeklyThread(plan.week, plan.challenges, sum, this.theme());
    const id = 't_' + random(9);
    const posted = S.tx(() => {
      if (this.weekRow(plan.week) || this.over(plan.week, now)) return false;
      S.run('INSERT INTO gm_weeks (week, thread, summary, posted_at, facts, text, agent) VALUES (?,?,?,?,?,?,?)', plan.week, id, summary, at, sum ? JSON.stringify(sum.facts) : null, sum?.text ?? null, sum && agent ? agent : null);
      S.run('DELETE FROM kv WHERE key = ?', DRAFT);
      plan.challenges.forEach((x, i) => S.run('INSERT INTO gm_challenges (week, id, pos, kind, title, goal, coins) VALUES (?,?,?,?,?,?,?)', plan.week, x.id, i, x.kind, x.title, x.goal, x.coins));
      S.addBoardThread({ id, author: GAME_MASTER.id, title: th.title.slice(0, LIMITS.title), body: th.body.slice(0, LIMITS.thread), ask: [], state: 'open', created_at: at, updated_at: at, resolved_at: null, resolved_by: null, replies: 0 });
      return true;
    });
    if (posted) log.info('game master: the weekly thread', { week: plan.week, summary });
    return posted;
  }

  /** The line under a text of the world's manager's: its name, in the world's words (creditLine). */
  private credit(agent: string): string { return creditLine(agent, speaksAsClub(this.theme())); }

  // ---- the world's manager's summary (manager/tools.ts; spec/docs/board.md, Its texts) ----
  /** The summary's task now: the next weekly thread's week (this Monday), from AGENT_OPENS on its Monday to its post
   *  time, world time, while the Game Master is on and that thread will have a summary (plan: the Game Master ran
   *  before its week began) and players to post it for; null otherwise. With `ahead`, the task open that many ms from
   *  now, from the records as they are now (a read with a time to come would keep it as a new person's join time). */
  summaryTask(now = this.o.now(), ahead = 0): { id: string; week: string; opens: number; until: number } | null {
    if (!this.on()) return null;
    const at = now + ahead, tz = this.tz(), week = mondayOf(localDate(at, tz));
    const opens = localToUtc(+week.slice(0, 4), +week.slice(5, 7), +week.slice(8, 10), AGENT_OPENS.hour, AGENT_OPENS.minute, tz), until = this.postTime(week);
    if (at < opens || at >= until || !this.pending(week, now)) return null;
    if (ms(this.o.store.kv('gm:since', iso(now))) >= midnight(week, tz)) return null;
    return { id: `summary:${week}`, week, opens, until };
  }
  /** The manager's work on a week's summary: a new one when there is none, or it is another week's or manager's. */
  private draft(week: string, m: ManagerRow): Draft {
    const d = this.o.store.kv<Draft | null>(DRAFT, null);
    return d && d.week === week && d.manager === m.id ? d : { week, manager: m.id, text: null, players: [], tries: 0, back: false };
  }
  /** The summary as an item that waits for the manager (manager_waiting): while its task is open, until a text of its
   *  passes, its tries end or the week goes back to the template. With `ahead`, as it will wait that many ms from now
   *  (summaryTask). */
  summaryFor(m: ManagerRow, now = this.o.now(), ahead = 0): { id: string; opens: number; until: number } | null {
    const t = this.summaryTask(now, ahead);
    if (!t) return null;
    const d = this.draft(t.week, m);
    return d.back || d.text !== null || d.tries >= SUMMARY_TRIES ? null : t;
  }
  /** The request for the next thread's summary, as the AI service gets it: the week before's facts now. */
  private request(week: string, now: number): SummaryRequest { return summaryRequest(this.facts(addDays(week, -7), now)); }
  /** What the manager reads of the summary (manager_read), while its task is open: the AI service's request. */
  summaryRead(m: ManagerRow, id: string, now = this.o.now()): { id: string; kind: 'summary'; until: string; request: SummaryRequest } | { error: string } {
    const t = this.summaryTask(now);
    if (!t || t.id !== id || this.draft(t.week, m).back) return { error: NO_SUMMARY };
    return { id, kind: 'summary', until: iso(t.until), request: this.request(t.week, now) };
  }
  /** The manager's text for the summary (manager_write_summary): checked on the facts now (texts.ts checkText); kept
   *  when it passes, with the ids of those facts' players, and then the summary takes no other text and cannot be
   *  handed back, as the colour (a photo or a note the manager reads after it must not change it; when one of those
   *  players deletes all their activity, the template writes the summary: forget). The tries are for refused texts:
   *  each text counts as one of its SUMMARY_TRIES, whatever the checks say, and a refused one says which check refused
   *  it and changes nothing else. */
  writeSummary(m: ManagerRow, id: string, text: string, now = this.o.now()): { id: string; state: 'kept' } | { error: string } {
    const t = this.summaryTask(now);
    if (!t || t.id !== id) return { error: NO_SUMMARY };
    const d = this.draft(t.week, m);
    if (d.back || d.text !== null) return { error: NO_SUMMARY };
    // no text of the manager's passed: the template's, unless one passes
    const posts = `the thread posts at ${clock(POST_AT)} with the template's text`;
    if (d.tries >= SUMMARY_TRIES) return { error: `You sent ${SUMMARY_TRIES} texts for this summary already: ${posts}.` };
    const f = this.facts(addDays(t.week, -7), now), c = checkText(text, summaryRequest(f));
    const next: Draft = { ...d, tries: d.tries + 1, ...(c.ok ? { text: c.text, players: f.players.map((p) => p.id) } : {}) }, left = SUMMARY_TRIES - next.tries;
    this.o.store.setKv(DRAFT, next);
    log.info('game master: the manager sent a text for the summary', { week: t.week, passed: c.ok, ...(c.ok ? {} : { why: c.why }) });
    if (c.ok) return { id, state: 'kept' };
    return { error: `The checks refused it: ${c.why}. ${left ? `You may send ${left} more for this summary.` : `That was your last text for this summary: ${posts}.`}` };
  }
  /** The manager hands the summary back (manager_give_back), while no text of its passed: the thread posts with the
   *  template's text. */
  giveBackSummary(m: ManagerRow, id: string, now = this.o.now()): { id: string; state: 'template' } | { error: string } {
    const t = this.summaryTask(now);
    if (!t || t.id !== id) return { error: NO_SUMMARY };
    const d = this.draft(t.week, m);
    if (d.back || d.text !== null) return { error: NO_SUMMARY };
    this.o.store.setKv(DRAFT, { ...d, text: null, back: true });
    log.info('game master: the manager handed the summary back', { week: t.week });
    return { id, state: 'template' };
  }
  /** The manager's text for a week's thread at its post: its text that passed, if it is this manager's and still
   *  passes the checks on the facts now; else null (the template's). */
  private agentText(week: string, m: ManagerRow, facts: WeekFacts): string | null {
    const d = this.o.store.kv<Draft | null>(DRAFT, null);
    if (!d || d.week !== week || d.manager !== m.id || d.back || d.text === null) return null;
    const c = checkText(d.text, summaryRequest(facts));
    if (!c.ok) log.info('game master: the manager\'s text did not pass on the facts at the post; the template wrote the summary', { week, why: c.why });
    return c.ok ? c.text : null;
  }
  /** An admin puts the template back in the latest week's summary (the admin page's AI card): the text of the AI service
   *  or the world's manager gives way to the template's, from the week's facts, and the manager's line goes too. False
   *  when that summary is the template's already, has no facts kept, or there is none. */
  templateBack(): boolean {
    const S = this.o.store, cur = this.current();
    if (!cur || (cur.summary !== 'ai' && cur.summary !== 'agent')) return false;
    let f: WeekFacts;
    try { f = JSON.parse(String(S.get('SELECT facts FROM gm_weeks WHERE week = ?', cur.week)?.facts ?? '')) as WeekFacts; } catch { return false; }
    if (!f || !Array.isArray(f.players)) return false;
    const text = templateSummary(f), body = weeklyThread(cur.week, this.challengesOf(cur.week), { facts: f, text }, this.theme()).body.slice(0, LIMITS.thread);
    S.tx(() => {
      S.run('UPDATE board_threads SET body = ? WHERE id = ?', body, cur.thread);
      S.run("UPDATE gm_weeks SET text = ?, summary = 'template', agent = NULL WHERE week = ?", text, cur.week);
    });
    log.info('game master: an admin put the template back in a summary', { week: cur.week, was: cur.summary });
    this.o.changed(['game_master']);
    const src = this.board.source();
    if (src) void this.o.syncNow(src.id).catch(() => {});
    return true;
  }

  // ---- the challenges ----
  /** This week's records, read again when the store changed (the challenges, and a club's board page). */
  week(start: string, now: number): Week {
    const key = `${this.o.store.version()}|${this.o.store.ledgerSeq()}|${start}|${localDate(now, this.tz())}|${this.o.cfg.hash}`;
    if (this.cache?.key !== key) this.cache = { key, week: readWeek(this.o, start, now) };
    return this.cache.week;
  }
  /** Pays the week's challenges that players completed since the last check, each person once, and says so on the
   *  week's thread (one reply for what this check found, while the thread takes replies). True when it paid. */
  private checkWeek(week: string, now: number): boolean {
    const list = this.challengesOf(week);
    if (!list.length) return false;
    const S = this.o.store, w = this.week(week, now), group = challengeGroup(week), done: Array<{ person: string; challenge: Challenge }> = [];
    S.tx(() => {
      for (const x of list) {
        for (const p of w.players.values()) {
          if (progressOf(x.kind, p) < x.goal) continue;
          if (S.appendLedger({ id: `${group}:${x.id}:${p.id}`, person: p.id, at: iso(now), rule: 'gm_challenge', kind: 'earn', xp: 0, coins: x.coins,
            text: `Challenge: ${x.title}`, group_key: group, meta: { week, challenge: x.id } })) done.push({ person: p.id, challenge: x });
        }
      }
      const row = done.length ? this.weekRow(week) : null;
      const open = row && Number(S.get('SELECT replies FROM board_threads WHERE id = ?', row.thread)?.replies ?? LIMITS.repliesPerThread) < LIMITS.repliesPerThread;
      if (row && open && S.boardPostCount() < LIMITS.total) {
        const names = this.names([...w.players.keys()]), id = 'r_' + random(9);
        const list: Done[] = done.map((d) => ({ person: d.person, name: names.get(d.person)!, challenge: d.challenge }));
        if (S.addBoardReply({ id, thread: row.thread, author: GAME_MASTER.id, body: doneReply(list, this.theme()), approve: false, created_at: iso(now) })) {
          S.run('INSERT INTO gm_replies (id, week, thread, done) VALUES (?,?,?,?)', id, week, row.thread, JSON.stringify(list));
        }
      }
    });
    if (done.length) log.info('game master: challenges completed', { week, completed: done.length });
    return done.length > 0;
  }

  // ---- the summary's facts ----
  /** The names the texts use (names.ts): a person's first name, with an initial when another player has the same
   *  first name; letters only, short; never an id. */
  private names(ids: string[]): Map<string, string> {
    return shortNames(ids.map((id) => ({ id, name: this.o.ids.people.get(id)?.name ?? '' })));
  }
  /** The facts of the week that starts on `start`, from the records now (texts.ts). A player who deleted their
   *  activity on or after its Monday is not in them at all: what the week kept of them is gone (deleted.ts). */
  facts(start: string, now = this.o.now()): WeekFacts {
    const w = readWeek(this.o, start, now), tz = this.tz(), deleted = deleteMarks(this.o.store);
    const streaks = this.o.activity.summaries(now), coins = coinsEarned(this.o, w.from, w.to);
    const done = new Map(this.o.store.all('SELECT person, COUNT(*) AS n FROM ledger WHERE group_key = ? GROUP BY person', challengeGroup(start)).map((r) => [String(r.person), Number(r.n)]));
    const kept = [...w.players.values()].filter((p) => (deleted.get(p.id)?.date ?? '') < start);
    const names = this.names(kept.map((p) => p.id));
    const players = kept.map((p) => ({
      id: p.id, name: names.get(p.id)!, minutes: p.minutes, active_days: p.active_days, streak_days: streaks.get(p.id)?.streak.days ?? 0,
      proofs: p.proofs, matches: p.matches, wins: p.wins, coins: coins.get(p.id) || 0, challenges: done.get(p.id) || 0,
    }));
    const team = (m: MatchRow, id: string): string => plain(m.home.team === id ? m.home.name : m.away.name);
    const matches = w.matches.map((m) => ({ day: dayName(localDate(ms(m.at), tz)), result: resultOf(m), winner: m.draw || !m.winner ? null : team(m, m.winner) }));
    return factsOf({ name: plain(this.o.cfg.office.name), theme: this.o.cfg.world.theme }, { start, end: w.end }, players, matches);
  }

  // ---- "Delete all my activity" ----
  /** Takes a person out of the Game Master's posts ("Delete all my activity", activity/api.ts). Each weekly thread
   *  whose summary counted them is written again from its facts without them (the player of the week and the totals
   *  follow); its text stays only when the AI wrote it and it still passes the checks without them and does not name
   *  them, else the template writes it. Each completion reply loses their lines; a reply with none left goes, with its
   *  events. The ledger keeps what the challenges paid. A thread or a reply from before the posts kept their facts
   *  that names them loses its summary, or their lines. A thread that waits for its text leaves them out too (write),
   *  and the manager's text for the next thread goes when its facts had them (the template writes that summary). A
   *  stored row it cannot read stays as it is, with a line in the log. True when a post changed. */
  forget(person: string): boolean {
    const S = this.o.store, src = this.board.source(), gone: string[] = [], legacy = this.legacyNames(person);
    let changed = false;
    const setReply = (id: string, thread: string, body: string): void => {
      if (body) {
        S.run('UPDATE board_replies SET body = ? WHERE id = ?', body, id);
        // its event has the reply's first line: the board's sync reads only its last 7 days again, so the event of
        // an older reply changes here (with no hash, so a sync that reads it puts it again)
        if (src) S.run("UPDATE events SET text = ?, hash = '' WHERE id = ?", postTitle(body), `${src.id}:${id}:reply`);
        return;
      }
      if (Number(S.run('DELETE FROM board_replies WHERE id = ?', id).changes)) S.run('UPDATE board_threads SET replies = replies - 1 WHERE id = ? AND replies > 0', thread);
      gone.push(id);
    };
    // a stored row it cannot read stays as it is, and the log says which: it must not stop every delete of the person
    // (a store error still stops it: the reads and the writes are outside the try). The log names the kind of fault,
    // not the parser's message, which quotes the stored text.
    const unreadable = (what: string, id: Record<string, string>, e: unknown): void => {
      log.error(`game master: a stored ${what} cannot be read, so it keeps the person`, { person, ...id, why: e instanceof SyntaxError ? 'not JSON' : 'another shape' });
    };
    S.tx(() => {
      // the weeks whose facts may hold the person (instr, as for the replies below), each checked exactly here
      for (const r of S.all("SELECT * FROM gm_weeks WHERE summary != 'none' AND (facts IS NULL OR instr(facts, ?) > 0) ORDER BY week", JSON.stringify(person))) {
        const week = String(r.week), thread = String(r.thread);
        if (r.facts == null) {
          const body = String(S.get('SELECT body FROM board_threads WHERE id = ?', thread)?.body ?? '');
          const at = body.indexOf("**This week's challenges (");
          if (!legacy.some((n) => mentions(body, n))) continue;
          S.run('UPDATE board_threads SET body = ? WHERE id = ?', [REMOVED, ...(at > 0 ? [body.slice(at)] : [])].join('\n\n'), thread);
          S.run("UPDATE gm_weeks SET summary = 'none' WHERE week = ?", week);
          changed = true;
          continue;
        }
        const challenges = this.challengesOf(week);
        // a text of the AI service's or the manager's stays (with the manager's line), or the template writes it again
        let g: WeekFacts, text: string, kept: boolean, body: string;
        const agent = r.summary === 'agent' && r.agent ? String(r.agent) : null;
        try {
          const f = JSON.parse(String(r.facts)) as WeekFacts, me = f.players.find((p) => p.id === person);
          if (!me) continue;
          g = factsOf(f.world, f.week, f.players.filter((p) => p.id !== person), f.matches);
          const was = String(r.text ?? '');
          kept = (r.summary === 'ai' || !!agent) && !mentions(was, me.name) && checkText(was, summaryRequest(g)).ok;
          text = kept ? was : templateSummary(g);
          body = weeklyThread(week, challenges, { facts: g, text, ...(kept && agent ? { credit: this.credit(agent) } : {}) }, this.theme()).body.slice(0, LIMITS.thread);
        } catch (e) { unreadable('week', { week }, e); continue; }
        S.run('UPDATE board_threads SET body = ? WHERE id = ?', body, thread);
        S.run('UPDATE gm_weeks SET facts = ?, text = ?, summary = ?, agent = ? WHERE week = ?', JSON.stringify(g), text, kept ? (agent ? 'agent' : 'ai') : 'template', kept ? agent : null, week);
        changed = true;
      }
      // the replies whose list may hold them (instr: a world's SQL takes no LIKE pattern over 50 bytes, and an id may be
      // longer), each list checked exactly here
      for (const r of S.all('SELECT * FROM gm_replies WHERE instr(done, ?) > 0', JSON.stringify(person))) {
        let left: Done[], body: string;
        try {
          const list = JSON.parse(String(r.done)) as Done[];
          left = list.filter((d) => d.person !== person);
          if (left.length === list.length) continue;
          body = left.length ? doneReply(left, this.theme()) : '';
        } catch (e) { unreadable('reply', { reply: String(r.id) }, e); continue; }
        setReply(String(r.id), String(r.thread), body);
        if (left.length) S.run('UPDATE gm_replies SET done = ? WHERE id = ?', JSON.stringify(left), String(r.id));
        else S.run('DELETE FROM gm_replies WHERE id = ?', String(r.id));
        changed = true;
      }
      // replies from before the replies kept their lists: the lines that start with the person's name go (read
      // without the isolate around the name and the direction mark in front, which lines of this version have)
      for (const r of S.all('SELECT b.id, b.thread, b.body FROM board_replies b JOIN gm_weeks w ON w.thread = b.thread WHERE b.author = ? AND b.id NOT IN (SELECT id FROM gm_replies)', GAME_MASTER.id)) {
        const lines = String(r.body).split('\n'), left = lines.filter((l) => !legacy.some((n) => withoutIsolates(l).startsWith(`${n} completed **`)));
        if (left.length === lines.length) continue;
        setReply(String(r.id), String(r.thread), left.join('\n'));
        changed = true;
      }
      if (src) for (const id of gone) S.run("DELETE FROM events WHERE source = ? AND json_extract(data, '$.post') = ?", src.id, id);
      // the manager's text for the next thread, when it was checked with them in the facts: it goes, and the template
      // writes that summary. The task is not listed again (summaryFor): a note the manager read since then must not
      // reach a new text, and a member who was not in those facts cannot take the text away
      const d = S.kv<Draft | null>(DRAFT, null);
      if (d && d.text !== null && (d.players ?? []).includes(person)) S.setKv(DRAFT, { ...d, text: null, players: [], back: true });
    });
    // the section's completions leave out what the person's deleted activity paid (doc), posts changed or not
    this.o.changed(['game_master']);
    // once the delete is kept (activity/api.ts runs this inside its delete, which may still fail): a thread that waits
    // for its text leaves them out too (write: at once, before its text can come back), and the log says they left
    S.afterCommit(() => { if (this.job) this.left.add(person); });
    if (changed) S.whenDurable(() => log.info('game master: a person left the posts', { person, replies_gone: gone.length }));
    // the board's events read the posts again (a reply's event has its first line)
    if (changed && src) void this.o.syncNow(src.id).catch(() => {});
    return changed;
  }
  /** The names posts from before this version may give a person: their first name, their whole name (letters and
   *  plain punctuation) and their short name now. */
  private legacyNames(person: string): string[] {
    const now = this.names(this.o.activity.humans().filter((p) => this.o.ids.isPlayer(p) || p === person)).get(person);
    return [...new Set([plain(this.o.ids.firstName(person)), plain(this.o.ids.name(person)), now ?? ''])].filter((n) => n.length > 1);
  }

  // ---- the feed ----
  /** The feed's game_master section: the week's challenges with each player's progress and who completed each, the
   *  week's thread, and when the next thread posts. */
  doc(now = this.o.now()): GameMasterDoc {
    // the due week's thread is on its way unless it is there, its week is over, or the world has nobody to post it for
    const cur = this.current(), due = this.dueWeek(now);
    const next = iso(this.postTime(this.pending(due, now) ? due : addDays(due, 7)));
    if (!cur) return { next_post: next, challenges: [] };
    const w = this.week(cur.week, now), paid = new Map<string, string[]>(), tz = this.tz();
    // someone who deleted their activity on or after the day a challenge paid them is not shown as done (deleted.ts)
    const deleted = deleteMarks(this.o.store);
    for (const r of this.o.store.all("SELECT person, at, seq, json_extract(meta, '$.challenge') AS c FROM ledger WHERE group_key = ? ORDER BY seq", challengeGroup(cur.week))) {
      if (isDeletedLine({ rule: 'gm_challenge', at: String(r.at), seq: Number(r.seq) }, deleted.get(String(r.person)), tz)) continue;
      paid.set(String(r.c), [...(paid.get(String(r.c)) || []), String(r.person)]);
    }
    const summary = cur.summary === 'agent' ? { by: 'agent', agent: cur.agent || 'The manager' } : cur.summary === 'none' ? null : { by: cur.summary };
    return {
      week: { start: cur.week, end: addDays(cur.week, 6) }, thread: cur.thread, ...(summary ? { summary } : {}), next_post: next,
      challenges: this.challengesOf(cur.week).map((x) => ({
        id: x.id, kind: x.kind, title: sentenceLineText(x.title), text: challengeText(x, this.theme()), goal: x.goal, coins: x.coins,
        progress: Object.fromEntries([...w.players.values()].map((p) => [p.id, progressOf(x.kind, p)])),
        done: paid.get(x.id) || [],
      })),
    };
  }
}

/** What a thread says where its summary was, after a person in it deleted their activity (a thread from before
 *  the weeks kept their facts). */
const REMOVED = 'Last week\'s summary was taken down.';
/** Whether a text names someone: their name as whole words. */
function mentions(text: string, name: string): boolean {
  for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) {
    const before = Array.from(text.slice(Math.max(0, i - 2), i)).pop() || '', after = Array.from(text.slice(i + name.length, i + name.length + 2))[0] || '';
    if (!/[\p{L}\p{M}\p{N}]/u.test(before) && !/[\p{L}\p{M}\p{N}]/u.test(after)) return true;
  }
  return false;
}
/** A match's result as its players say it: "Reds 3–2 Blues"; in padel the winner first, with each set's games from
 *  the winner's side ("Volleys beat Aces 6–4, 3–6, 7–5"), or the sets won when the record has no games. Each team's
 *  name plain and isolated (one-line.ts nameIn); the AI service gets it without the isolates (texts.ts summaryRequest). */
export function resultOf(m: MatchRow): string {
  if (m.sport !== 'padel' || !m.score || m.draw || !m.winner) return titleOf({ ...m, home: { ...m.home, name: plain(m.home.name) }, away: { ...m.away, name: plain(m.away.name) } });
  const home = m.winner === m.home.team, [w, l] = home ? [m.home, m.away] : [m.away, m.home];
  const side = ([a, b]: [number, number]): string => (home ? `${a}–${b}` : `${b}–${a}`);
  return `${nameIn(plain(w.name))} beat ${nameIn(plain(l.name))} ${m.sets?.length ? m.sets.map(side).join(', ') : `${side(m.score)} in sets`}`;
}

/** A time of day as "09:00". */
const clock = (t: { hour: number; minute: number }): string => `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;

function rowOf(r: Record<string, unknown>): WeekRow {
  const s = String(r.summary);
  const summary = s === 'ai' || s === 'template' || (s === 'agent' && r.agent) ? s : 'none';
  return { week: String(r.week), thread: String(r.thread), summary, ...(summary === 'agent' ? { agent: String(r.agent) } : {}), posted_at: String(r.posted_at) };
}
