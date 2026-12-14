// The Game Master's match commentary (spec/docs/game-master.md, Match commentary): a line for each key moment of a
// world match, which the apps show as the moment plays. When a match starts, its lines are made and kept with it:
// each states its moment's facts from the template, and with an AI service (OFFICE_AI_URL) while the Game Master is
// on, a short colour sentence from the AI's may follow (commentary-texts.ts). They never change after, but for an
// admin's clear of the colour, which takes it out of every kept match's lines (clearColour). The AI service
// writes its colour sentences ahead of any match, on the Game Master's tick, once a world day: it gets the sport and
// the kinds of moment, never a name or a fact of a match. A world with a manager (an admin's own AI agent: manager/)
// asks it instead, never the AI service, and only while the server's owner turned its colour on for the sport
// (runtime.ts managerColour): its task opens at the start of the world day, with the same request and checks. Until a
// colour passes, the colour before stays. Neither the sentences nor the lines are logged.
import type { Office } from '../office.ts';
import { CHECK_TIMEOUT_MS, type CheckerConfig } from '../activity/checker.ts';
import type { MatchRow } from '../matches/store.ts';
import { iso, localDate, ms, nextMidnight } from '../time.ts';
import { managerColour } from '../runtime.ts';
import type { ManagerRow } from '../manager/manager.ts';
import { log, errMsg } from '../log.ts';
import { plain, shortNames } from './names.ts';
import { sentenceLineText } from '../one-line.ts';
import { askColours, checkColours, colourRequest, commentaryFacts, commentaryLines, templateCommentary, type ColourPool, type ColourRequest, type CommentaryFacts, type Line, type Sport } from './commentary-texts.ts';

// A match's lines, made when it starts: `coloured` of them have a colour sentence.
const SCHEMA = `CREATE TABLE IF NOT EXISTS gm_match_lines (match TEXT PRIMARY KEY, lines TEXT NOT NULL, coloured INTEGER NOT NULL, made_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS gm_match_lines_made ON gm_match_lines (made_at);`;
/** A match's lines are kept this many days (the feed and the admin page show the newest matches only). */
export const KEEP_DAYS = 60;
/** The Game Master's tick forgets older lines at most this often. */
const SWEEP_EVERY = 3_600_000;
/** Template lines kept ready, for matches with no lines kept (the feed asks for the same few again and again). */
const CACHED = 16;
/** The answers the world's manager may send for a day's colour. */
export const COLOUR_TRIES = 3;
/** The answer to an id that is no colour that waits for the manager now. */
export const NO_COLOUR = 'No colour with this id waits for you: see manager_waiting.';
/** The kv row of the world's manager's work on the day's colour (Day). */
const AGENT_COLOUR = 'gm:agent_colour';
/** The world's manager's work on a day's colour: the world day, the manager (its token's id), the answers it sent,
 *  and whether the day's colour is done (one passed, it handed the day back, or an admin cleared the day's colour). */
interface Day { day: string; manager: string; tries: number; done: boolean }

export class Commentary {
  /** How long the colour may take to come (tests make it short). */
  timeoutMs = CHECK_TIMEOUT_MS;
  private o: Office;
  private aiConfig: () => CheckerConfig | null;
  private gmOn: () => boolean;
  private job: Promise<void> | null = null;
  private swept = -Infinity;
  private cache = new Map<string, { key: string; lines: Line[] }>();

  constructor(o: Office, aiConfig: () => CheckerConfig | null, gmOn: () => boolean) {
    this.o = o;
    this.aiConfig = aiConfig;
    this.gmOn = gmOn;
    o.store.exec(SCHEMA);
  }

  /** Resolves once the colour asked for has come (or not). */
  async settled(): Promise<void> { while (this.job) await this.job; }

  /** The Game Master's tick (also while it is off). Forgets old lines, at most once an hour; while the Game Master
   *  is on, asks the AI service for the day's colour when there is one, the world plays matches, and it was not asked
   *  yet this world day for this sport. Never throws. */
  tick(now: number): void {
    try {
      if (now - this.swept >= SWEEP_EVERY) { this.swept = now; this.forget(now); }
      const s = this.o.worldMatches.settings();
      // a world with a manager never asks the AI service (its task: colourFor)
      const ai = s && !this.o.manager.current() ? this.aiConfig() : null;
      if (this.job || !s || !ai || !this.gmOn()) return;
      const S = this.o.store, key = `${localDate(now, this.tz())} ${s.sport}`;
      if (S.kv('gm:colour_asked', '') === key) return;
      S.setKv('gm:colour_asked', key);
      this.job = this.ask(s.sport as Sport, ai).finally(() => { this.job = null; });
    } catch (e) { log.warn('commentary: the tick failed', { error: errMsg(e) }); }
  }
  /** Forgets the lines of matches older than KEEP_DAYS. */
  private forget(now: number): void {
    const n = Number(this.o.store.run('DELETE FROM gm_match_lines WHERE made_at < ?', iso(now - KEEP_DAYS * 86_400_000)).changes);
    if (n) log.info('commentary: old matches\' lines forgotten', { matches: n });
  }
  /** Asks for the colour and keeps what passes the checks; the colour before stays when none does. */
  private async ask(sport: Sport, ai: CheckerConfig): Promise<void> {
    const t0 = Date.now();
    let pool: ColourPool | null = null, why = '', kept = 0;
    try {
      const c = checkColours(await askColours(ai, colourRequest(sport), this.timeoutMs), sport);
      if (c.ok) { pool = c.pool; kept = c.kept; why = c.why; } else why = c.why;
    } catch (e) { why = errMsg(e); }
    try {
      if (!pool) { log.info('commentary: no new colour from the AI service', { sport, why, ms: Date.now() - t0 }); return; }
      // an admin cleared the day's colour while the answer was on its way
      if (this.cleared(localDate(this.o.now(), this.tz()))) return;
      this.o.store.setKv('gm:colour', pool);
      log.info('commentary: the AI service wrote the day\'s colour', { sport, sentences: kept, ms: Date.now() - t0, ...(why ? { why } : {}) });
    } catch (e) { log.warn('commentary: the colour was not kept', { error: errMsg(e) }); }
  }
  /** The colour a match may take now: the day's for its sport, while the Game Master is on and someone may write it:
   *  the world's manager while its colour is on for the sport, else the AI service. */
  private pool(sport: string): ColourPool | null {
    if (!this.gmOn()) return null;
    if (this.o.manager.current() ? !managerColour(this.o.runtime, sport) : !this.aiConfig()) return null;
    const p = this.o.store.kv<ColourPool | null>('gm:colour', null);
    return p && p.sport === sport && p.slots && typeof p.slots === 'object' ? p : null;
  }

  // ---- the world's manager's colour (manager/tools.ts; spec/docs/board.md, Its texts) ----
  /** The day's colour task now: the world day's, from its start to its end, while the Game Master is on, the world
   *  plays matches and the manager's colour is on for its sport; null otherwise. */
  colourTask(now = this.o.now()): { id: string; day: string; sport: Sport; until: number } | null {
    const s = this.o.worldMatches.settings();
    if (!s || !this.gmOn() || !managerColour(this.o.runtime, s.sport)) return null;
    const day = localDate(now, this.tz());
    return { id: `colour:${day}`, day, sport: s.sport as Sport, until: nextMidnight(now, this.tz()) };
  }
  /** The manager's work on a day's colour: a new one when there is none, or it is another day's or manager's. */
  private day(day: string, m: ManagerRow): Day {
    const d = this.o.store.kv<Day | null>(AGENT_COLOUR, null);
    return d && d.day === day && d.manager === m.id ? d : { day, manager: m.id, tries: 0, done: false };
  }
  /** The colour as an item that waits for the manager (manager_waiting): while its task is open, until one of its
   *  answers passes, its tries end, it hands the day back, or an admin cleared the day's colour. */
  colourFor(m: ManagerRow, now = this.o.now()): { id: string; until: number } | null {
    const t = this.colourTask(now);
    if (!t) return null;
    const d = this.day(t.day, m);
    return d.done || d.tries >= COLOUR_TRIES || this.cleared(t.day) ? null : t;
  }
  /** What the manager reads of the colour (manager_read), while it waits: the AI service's request. */
  colourRead(m: ManagerRow, id: string, now = this.o.now()): { id: string; kind: 'colour'; until: string; request: ColourRequest } | { error: string } {
    const t = this.colourFor(m, now);
    if (!t || t.id !== id) return { error: NO_COLOUR };
    return { id, kind: 'colour', until: iso(t.until), request: colourRequest(this.colourTask(now)!.sport) };
  }
  /** The manager's colour for the day (manager_write_colour): the AI service's answer's shape, checked sentence by
   *  sentence (commentary-texts.ts checkColours), with the world's names too; when it passes, it is the day's colour.
   *  Each answer counts as one of its COLOUR_TRIES; a refused one says which check refused it and changes nothing
   *  else. */
  writeColour(m: ManagerRow, id: string, answer: { lines: Array<{ slot: string; text: string }> }, now = this.o.now()): { id: string; state: 'kept'; sentences: number } | { error: string } {
    const t = this.colourTask(now);
    if (!t || t.id !== id || this.cleared(t.day)) return { error: NO_COLOUR };
    const d = this.day(t.day, m);
    if (d.done) return { error: NO_COLOUR };
    const before = 'the colour before stays for the day';
    if (d.tries >= COLOUR_TRIES) return { error: `You sent ${COLOUR_TRIES} answers for this colour already: ${before}.` };
    // it may know the world's names (the summary's facts have its people's, and its teams' in the matches' results):
    // none of them, in any case ("The reds hit it hard!" in a world with a team called Reds). Each match checks its
    // sentences again with its own names, its bots' too (commentaryLines)
    const names = [this.o.cfg.office.name, ...this.o.cfg.people.map((p) => p.name), ...(this.o.cfg.world.teams?.list ?? []).map((x) => x.name)];
    const c = checkColours(answer, t.sport, names), left = COLOUR_TRIES - d.tries - 1;
    this.o.store.tx(() => {
      this.o.store.setKv(AGENT_COLOUR, { ...d, tries: d.tries + 1, done: c.ok });
      if (c.ok) this.o.store.setKv('gm:colour', c.pool);
    });
    log.info('commentary: the manager sent the day\'s colour', { sport: t.sport, passed: c.ok, ...(c.ok ? { sentences: c.kept } : { why: c.why }) });
    if (c.ok) return { id, state: 'kept', sentences: c.kept };
    return { error: `The checks refused it: ${c.why}. ${left ? `You may send ${left} more for this colour.` : `That was your last answer for this colour: ${before}.`}` };
  }
  /** The manager hands the day's colour back (manager_give_back): the colour before stays. */
  giveBackColour(m: ManagerRow, id: string, now = this.o.now()): { id: string; state: 'kept_before' } | { error: string } {
    const t = this.colourFor(m, now);
    if (!t || t.id !== id) return { error: NO_COLOUR };
    this.o.store.setKv(AGENT_COLOUR, { ...this.day(this.colourTask(now)!.day, m), done: true });
    log.info('commentary: the manager handed the day\'s colour back', {});
    return { id, state: 'kept_before' };
  }
  /** Whether an admin cleared this world day's colour (clearColour). */
  private cleared(day: string): boolean { return this.o.store.kv('gm:colour_cleared', '') === day; }
  /** An admin clears the colour (the admin page's AI card): the day's colour goes, so matches that start from now have
   *  template lines; every kept match whose lines have colour (running now or played, up to KEEP_DAYS) loses its
   *  lines, and so has the template's with the names of now (lines()); and no new colour comes before the next world
   *  day. False when there was no colour anywhere. */
  clearColour(now = this.o.now()): boolean {
    const S = this.o.store, day = localDate(now, this.tz());
    let had = false, matches = 0;
    S.tx(() => {
      had = !!S.kv<ColourPool | null>('gm:colour', null);
      S.run('DELETE FROM kv WHERE key = ?', 'gm:colour');
      matches = Number(S.run('DELETE FROM gm_match_lines WHERE coloured > 0').changes);
      S.setKv('gm:colour_cleared', day);
      // the AI service is not asked again this world day either
      const s = this.o.worldMatches.settings();
      if (s) S.setKv('gm:colour_asked', `${day} ${s.sport}`);
    });
    log.info('commentary: an admin cleared the colour', { had, matches });
    // the apps read the matches' lines again
    if (matches) this.o.changed(['matches']);
    return had || matches > 0;
  }
  /** The admin page's view of the colour: whether one is used now (`on`), whether there is a day's colour (`has`),
   *  whether an admin cleared it this world day, how many kept matches' lines have colour (`lines`), whether the world
   *  plays matches, who writes the colour (`by`: the world's manager while the server's owner turned its colour on for
   *  the sport, else the AI service; null: nobody, and match lines are the template's), and whether the server's owner
   *  turned the manager's colour on for the sport (`agents`). */
  colourState(now = this.o.now()): { on: boolean; has: boolean; cleared: boolean; lines: number; matches: boolean; by: 'agent' | 'ai' | null; agents: boolean } {
    const s = this.o.worldMatches.settings(), agents = !!s && managerColour(this.o.runtime, s.sport);
    const by = !s ? null : this.o.manager.current() ? (agents ? 'agent' : null) : this.aiConfig() ? 'ai' : null;
    return {
      on: !!s && !!this.pool(s.sport), has: !!this.o.store.kv<ColourPool | null>('gm:colour', null), cleared: this.cleared(localDate(now, this.tz())),
      lines: Number(this.o.store.get('SELECT COUNT(*) AS n FROM gm_match_lines WHERE coloured > 0')?.n ?? 0), matches: !!s, by, agents,
    };
  }

  /** A match starts (matches/world.ts, maybe inside the tick's transaction): its lines are made, with the names of
   *  now, and kept. Never throws. */
  started(m: MatchRow, now: number): void {
    try {
      if (!m.timeline.length) return;
      this.forget(now);
      const { lines, coloured } = commentaryLines(this.facts(m), this.pool(m.sport));
      this.o.store.run('INSERT OR IGNORE INTO gm_match_lines (match, lines, coloured, made_at) VALUES (?,?,?,?)', m.id, JSON.stringify(lines), coloured, iso(now));
    } catch (e) { log.warn('commentary: the lines were not kept', { match: m.id, error: errMsg(e) }); }
  }

  /** A match's lines (it carries its timeline): those made when it started; for a match with none kept (older than
   *  the commentary, or than KEEP_DAYS), the template's with the names of now. */
  lines(m: MatchRow): { by: 'ai' | 'template'; lines: Line[] } {
    const r = this.o.store.get('SELECT lines, coloured FROM gm_match_lines WHERE match = ?', m.id);
    if (r) {
      try { return { by: Number(r.coloured) > 0 ? 'ai' : 'template', lines: JSON.parse(String(r.lines)) as Line[] }; } catch { /* the template's, below */ }
    }
    const names = this.names(m), key = JSON.stringify([...names]);
    let c = this.cache.get(m.id);
    if (c?.key !== key) {
      c = { key, lines: templateCommentary(commentaryFacts(m, names, this.world())) };
      this.cache.delete(m.id);
      this.cache.set(m.id, c);
      if (this.cache.size > CACHED) this.cache.delete(this.cache.keys().next().value!);
    }
    return { by: 'template', lines: c.lines };
  }
  /** The feed's `commentary` of a match with its timeline (spec/docs/matches.md); none for an empty timeline. Each
   *  line goes out as a sentence on one line (one-line.ts sentenceLineText). */
  doc(m: MatchRow): { lines: Line[] } | undefined {
    if (!m.timeline.length) return undefined;
    try { return { lines: this.lines(m).lines.map((l) => ({ moment: l.moment, text: sentenceLineText(l.text) })) }; } catch (e) { log.warn('commentary: no lines for a match', { match: m.id, error: errMsg(e) }); return undefined; }
  }

  /** The admin page's view of a match's commentary (its Teams card): whether the AI's colour is in it, and each line
   *  with when in the match it shows (soccer: the minute; padel: the set and the game). A live match's lines so far
   *  only, at `now`: none ahead of the match, and not how many are left (the page tells no result before the apps). */
  adminDoc(m: MatchRow, now?: number): { by: 'ai' | 'template'; lines: Array<{ when: string; text: string }> } | undefined {
    if (!m.timeline.length) return undefined;
    try {
      const c = this.lines(m);
      type Moment = { t?: number; kind?: string; minute?: number; set?: number; game?: number } | undefined;
      const at = (i: number): string => {
        const x = m.timeline[i] as Moment;
        if (!x) return '';
        if (m.sport === 'soccer') return `${x.minute ?? 0}'`;
        return x.kind === 'start' ? 'Start' : x.kind === 'end' ? 'End' : x.game ? `Set ${x.set}, game ${x.game}` : `Set ${x.set}`;
      };
      const played = m.state === 'live' && now !== undefined ? (now - ms(m.at)) / 1000 : Infinity;
      const shown = c.lines.filter((l) => ((m.timeline[l.moment] as Moment)?.t ?? 0) <= played);
      return { by: c.by, lines: shown.map((l) => ({ when: at(l.moment), text: l.text })) };
    } catch (e) { log.warn('commentary: no lines for a match', { match: m.id, error: errMsg(e) }); return undefined; }
  }

  // ---- the facts ----
  private tz(): string { return this.o.cfg.office.timezone || 'UTC'; }
  private world(): { name: string; theme: string } { return { name: plain(this.o.cfg.office.name), theme: this.o.cfg.world.theme }; }
  /** The names the lines use (names.ts): the world's players' and the match's (people who left keep theirs as far as
   *  the store knows it), and its bots'. Never an id. */
  private names(m: MatchRow): Map<string, string> {
    const sides = [m.home, m.away].flatMap((s) => s.players);
    const people = new Set([...this.o.worldMatches.people(), ...sides.filter((p) => !p.bot).map((p) => p.id)]);
    return shortNames([
      ...[...people].map((id) => ({ id, name: this.o.ids.people.get(id)?.name ?? '' })),
      ...sides.filter((p) => p.bot).map((p) => ({ id: p.id, name: p.name ?? '' })),
    ]);
  }
  /** A match's commentary facts (commentary-texts.ts), with the names of now. */
  facts(m: MatchRow): CommentaryFacts { return commentaryFacts(m, this.names(m), this.world()); }
}
