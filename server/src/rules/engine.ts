// The rules engine: normalized events + time → ledger entries. Declarative rules (rules/default.yaml merged with
// office.yaml) decide who gets paid and how much. Every entry has an idempotency key, so scoring the same events
// again never pays twice, and the ledger only grows. Same events + same evaluation time → same ledger.
import type { OfficeConfig, Rules, EarnRule } from '../config.ts';
import type { Store } from '../store.ts';
import type { IdentityMap } from '../identity.ts';
import type { LedgerEntry, StoredEvent, WaitRecord } from '../types.ts';
import { DAY, HOUR, iso, ms, localDate, weeklyBoundaries, weekKey, clockMs, clockCrossing, type WaitClock } from '../time.ts';
import { nameIn, wordsIn } from '../one-line.ts';
import { given } from '../agent-desks.ts';

export interface PenaltyStep { k: number; at: number; points: number }
/** Why a rule does not pay an event, as a code (the words are in `why`). */
export type JudgeCode = 'time' | 'season' | 'old' | 'future' | 'when' | 'unlinked' | 'not_player' | 'self' | 'short' | 'paid' | 'skip_if_paid' | 'max_per_day';
export interface Judged { entry?: LedgerEntry; code?: JudgeCode; why?: string; payee?: string }

export class RulesEngine {
  private cfg: OfficeConfig;
  private store: Store;
  private ids: IdentityMap;
  /** Each source's type: as office.yaml says, else as it was when the office last had the source (kept for good). */
  private sourceTypes: Map<string, string>;

  constructor(cfg: OfficeConfig, store: Store, ids: IdentityMap) {
    this.cfg = cfg; this.store = store; this.ids = ids;
    // A source's type outlives its place in office.yaml: turning the board off (office.features.board: false) takes the
    // board's source out of the config, and its events in the store must still count as the board's when the office
    // scores the window again.
    const known = store.kv<Record<string, string>>('source_types', {});
    const types = { ...known, ...Object.fromEntries(cfg.sources.map((s) => [s.id, s.type])) };
    if (cfg.sources.some((s) => known[s.id] !== s.type)) store.setKv('source_types', types);
    this.sourceTypes = new Map(Object.entries(types));
  }
  get rules(): Rules { return this.cfg.rules; }
  clock(): WaitClock { return { kind: this.rules.waits.clock, hours: this.cfg.office.work_hours, tz: this.cfg.office.timezone }; }
  /** Credits, penalties and weekly gifts before this time are inside the opening balances. */
  openingAt(): number { return this.cfg.opening ? ms(this.cfg.opening.at) : -Infinity; }
  private payFrom(): number {
    const s = this.rules.season.start ? ms(this.rules.season.start) : -Infinity;
    return Math.max(s, this.openingAt());
  }

  /** Writes the opening balances once (idempotent). */
  applyOpening(): Set<string> {
    const changed = new Set<string>();
    const O = this.cfg.opening;
    if (!O) return changed;
    const at = iso(ms(O.at));
    // what somebody has given to an agent of theirs since (agent-desks.ts) does not come a second time
    const away = new Set(given(this.store).map((g) => `${g.payer} ${g.item}`)), here = (p: string, item: string): boolean => !away.has(`${p} ${item}`);
    for (const [p, b] of Object.entries(O.balances)) {
      const pen = b.penalties ?? Math.max(0, (b.earned ?? b.xp ?? 0) - (b.xp ?? b.earned ?? 0));
      const earned = b.earned ?? (b.xp ?? 0) + pen;
      const put = (e: LedgerEntry) => { if (this.store.appendLedger(e)) changed.add(p); };
      if (earned) put({ id: `opening:earned:${p}`, person: p, at, rule: 'opening', kind: 'earn', xp: earned, coins: 0, text: 'Carried over: XP earned before', group_key: null });
      if (pen) put({ id: `opening:penalties:${p}`, person: p, at, rule: 'opening', kind: 'penalty', xp: -pen, coins: 0, text: 'Carried over: waiting penalties before', group_key: null });
      if (b.gifts) put({ id: `opening:gifts:${p}`, person: p, at, rule: 'opening', kind: 'gift', xp: 0, coins: b.gifts, text: 'Carried over: gifts before', group_key: null });
      if (b.spent) put({ id: `opening:spent:${p}`, person: p, at, rule: 'opening', kind: 'spend', xp: 0, coins: -b.spent, text: 'Carried over: coins spent before (not on items)', group_key: null });
      for (const item of b.owned || []) {
        if (!here(p, item)) continue;
        const paid = b.paid?.[item] ?? this.cfg.shop.items.find((x) => x.id === item)?.price ?? this.cfg.shop.collectibles.cards.find((c) => c.id === item)?.price ?? 0;
        const card = this.cfg.shop.collectibles.cards.some((c) => c.id === item);
        const r = this.store.run('INSERT OR IGNORE INTO inventory (person, item, at, paid, via) VALUES (?,?,?,?,?)', p, item, at, paid, card ? 'opening-collectible' : 'opening');
        if (Number(r.changes)) changed.add(p);
      }
      for (const [slot, item] of Object.entries(b.worn || {})) if (here(p, item)) this.store.run('INSERT OR IGNORE INTO worn (person, slot, item) VALUES (?,?,?)', p, slot, item);
      (b.shown || []).forEach((item, i) => here(p, item) && this.store.run('INSERT OR IGNORE INTO shown (person, item, pos) VALUES (?,?,?)', p, item, i));
    }
    return changed;
  }

  /** Pays the earn rules for these events (in time order). Returns the people whose ledger changed. */
  scoreEvents(events: StoredEvent[], now: number): Set<string> {
    const changed = new Set<string>();
    const sorted = [...events].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
    for (const e of sorted) for (const [ruleId, rule] of Object.entries(this.rules.earn)) {
      if (rule.on !== e.kind || rule.enabled === false) continue;
      const entry = this.evaluate(ruleId, rule, e, now);
      if (entry && this.store.appendLedger(entry)) changed.add(entry.person);
    }
    return changed;
  }

  private payeeOf(identity: string | undefined | null, source: string): string | null {
    return this.ids.payee(this.ids.resolve(identity, source));
  }

  /** One earn rule on one event → a ledger entry, or null with no pay. Pure apart from ledger lookups. */
  evaluate(ruleId: string, rule: EarnRule, e: StoredEvent, now: number): LedgerEntry | null {
    return this.judge(ruleId, rule, e, now).entry ?? null;
  }

  /** What evaluate decides, with the reason in plain words when it does not pay (Ask why, Not paid). `payee` is the
   *  person the rule would pay, when the event names one this office knows. */
  judge(ruleId: string, rule: EarnRule, e: StoredEvent, now: number): Judged {
    const at = ms(e.at);
    const who = rule.to === 'author' ? (e.subject?.author ?? e.actor) : e.actor;
    const payee = this.payeeOf(who, e.source);
    const no = (code: JudgeCode, why: string): Judged => (payee ? { code, why, payee } : { code, why });
    if (!Number.isFinite(at)) return no('time', 'it has no valid time');
    if (at < this.payFrom()) return no('season', 'it happened before this season started paying');
    if (at < now - this.rules.window_days * DAY) return no('old', `it is older than the ${this.rules.window_days} days the office pays for`);
    if (at > now + 5 * 60_000) return no('future', 'its time is in the future');
    if (rule.when) for (const [k, v] of Object.entries(rule.when)) if (e.data?.[k] !== v) return no('when', `the rule pays only when ${k} is ${String(v)}`);
    if (!payee) return no('unlinked', rule.to === 'author' ? 'its author is not linked to anyone in this office' : 'the account that did it is not linked to anyone in this office');
    if (!this.ids.isPlayer(payee)) return no('not_player', 'it pays only people who play in this office');
    if (rule.not_self) {
      const other = rule.not_self === true ? e.subject?.author : (e.data?.[rule.not_self] as string | undefined);
      const op = other ? this.payeeOf(other, e.source) : null;
      if (op && op === payee) return no('self', rule.not_self === true ? 'it was on your own work, and the rule pays only for others\' work' : `you asked for it yourself (${rule.not_self}), and the rule pays only for others' asks`);
    }
    if (rule.min_length && Number(e.data?.length ?? 0) < rule.min_length) return no('short', `it is shorter than the ${rule.min_length} characters the rule needs`);
    const part = (p: string): string => {
      switch (p) {
        case 'person': return payee;
        case 'subject': return String(e.subject?.ref ?? e.data?.key ?? e.id);
        case 'thread': return String(e.data?.thread ?? e.subject?.ref ?? e.id);
        case 'task': return String(e.data?.task ?? e.subject?.ref ?? e.id);
        case 'event': return e.id;
        default: return String(e.data?.[p] ?? '');
      }
    };
    const key = `${ruleId}:${(rule.key && rule.key.length ? rule.key : ['event']).map(part).join('@')}`;
    let xp = rule.xp ?? 0;
    if (rule.xp_from) xp = Math.max(0, Math.min(10_000, Math.trunc(Number(e.data?.[rule.xp_from] ?? 0)) || 0));
    let id = key, group: string | null = null;
    if (rule.topup) {
      group = key;
      id = `${key}@${xp}`;
      const paid = Number(this.store.get('SELECT COALESCE(SUM(xp), 0) AS n FROM ledger WHERE group_key = ?', group)?.n || 0);
      xp -= paid;
      if (xp <= 0 || this.store.hasLedger(id)) return no('paid', 'it was paid already');
    } else if (this.store.hasLedger(id)) return no('paid', 'it was paid already');
    if (rule.skip_if_paid) {
      const refs = Array.isArray(e.data?.refs) ? (e.data!.refs as string[]) : [];
      const skipRule = this.rules.earn[rule.skip_if_paid.rule];
      for (const r of refs) {
        const row = this.store.get('SELECT person FROM ledger WHERE id = ?', `${rule.skip_if_paid.rule}:${r}`);
        const paidBy = `${r} already paid you through the ${rule.skip_if_paid.rule} rule, and the same work pays once`;
        if (row && row.person === payee) return no('skip_if_paid', paidBy);
        // the paying event may be newer than this one and not scored yet: look at the events too
        if (skipRule) for (const ev of this.store.all("SELECT source, actor, subject FROM events WHERE kind = ? AND json_extract(subject, '$.ref') = ?", skipRule.on, r)) {
          const subj = ev.subject ? JSON.parse(String(ev.subject)) as { author?: string } : {};
          const w = skipRule.to === 'author' ? (subj.author ?? (ev.actor as string)) : (ev.actor as string);
          if (this.payeeOf(w, String(ev.source)) === payee) return no('skip_if_paid', paidBy);
        }
      }
    }
    if (rule.max_per_day && this.capped(rule.max_per_day, e.source)) {
      const by = rule.max_per_day.by.map((p) => (p === 'person' ? payee : p === 'asker' ? (this.payeeOf(String(e.data?.asker ?? e.targets?.[0] ?? ''), e.source) ?? String(e.data?.asker ?? ''))
        : p === 'author' ? (this.payeeOf(e.subject?.author, e.source) ?? String(e.subject?.author ?? '')) : part(p)));
      group = `${ruleId}:${by.join('>')}@${localDate(at, this.cfg.office.timezone)}`;
      if (this.store.countGroup(group) >= rule.max_per_day.n) {
        const only = rule.max_per_day.source_types, where = !only ? '' : only.length === 1 && only[0] === 'board' ? ' on the office board' : ` from ${only.join(' and ')} sources`;
        return no('max_per_day', `the rule pays at most ${rule.max_per_day.n} a day${rule.max_per_day.by.length > 1 ? ` for each ${rule.max_per_day.by.join(' and ')}` : ''}${where}, and that day was full`);
      }
    }
    return {
      payee,
      entry: {
        id, person: payee, at: iso(at), rule: ruleId, kind: 'earn', xp, coins: rule.coins ?? 0,
        event: e.id, text: this.textOf(ruleId, rule, e), source: e.source, scope: e.scope ?? null, group_key: group,
        meta: { ref: e.subject?.ref ?? null },
      },
    };
  }

  /** A rule's line for an event, from its text template ("Merged {ref}", "Answered {asker}'s ask in {minutes} min"). A
   *  person's name in it is isolated (one-line.ts nameIn), and so is a right-to-left title or reference (wordsIn); a
   *  line that is only one of those is it as written. */
  textOf(ruleId: string, rule: EarnRule, e: StoredEvent): string {
    const line = rule.text || ruleId, alone = /^\{(?:ref|title)\}$/.test(line.trim());
    const words = (s: string): string => (alone ? s : wordsIn(s, line));
    const asker = e.data?.asker ? nameIn(this.ids.firstName(this.payeeOf(String(e.data.asker), e.source) || String(e.data.asker))) : 'someone';
    const by = e.data?.by ? nameIn(this.ids.firstName(this.payeeOf(String(e.data.by), e.source) || String(e.data.by))) : 'a teammate';
    // functions: a title's $& or $' stays as it is (a string would be read for them)
    return line
      .replace('{ref}', () => words(String(e.subject?.ref ?? e.subject?.title ?? '')))
      .replace('{title}', () => words(String(e.subject?.title ?? e.text ?? e.subject?.ref ?? '')))
      .replace('{asker}', () => asker).replace('{by}', () => by)
      .replace('{minutes}', () => String(e.data?.minutes ?? '<15')).trim();
  }

  /** Penalty steps of one wait for one target up to `now`: one step per counted hour past the grace, up to the cap. */
  penaltySteps(w: WaitRecord, targets: number, now: number): PenaltyStep[] {
    const W = this.rules.waits, c = this.clock();
    const start = this.rules.season.start ? ms(this.rules.season.start) : -Infinity;
    const since = Math.max(ms(w.since), start);
    let end = w.state === 'open' ? now : Math.min(now, ms(w.closed_at || iso(now)));
    if (W.expire_hours != null) end = Math.min(end, clockCrossing(c, since, W.expire_hours * HOUR));
    if (!(end > since)) return [];
    const cap = targets >= W.shared_from ? W.cap_shared : W.cap;
    const counted = clockMs(c, since, end);
    const hours = Math.floor(counted / HOUR) - W.grace_hours;
    const out: PenaltyStep[] = [];
    let total = 0;
    for (let k = 1; k <= hours && total < cap; k++) {
      const pts = Math.min(W.per_hour, cap - total);
      total += pts;
      out.push({ k, at: clockCrossing(c, since, (W.grace_hours + k) * HOUR), points: pts });
    }
    return out;
  }
  /** Points a wait costs each target right now, and the counted seconds so far (for the feed). */
  waitStatus(w: WaitRecord, targets: number, now: number): { now: number; cap: number; clock_seconds: number; grace_seconds: number } {
    const W = this.rules.waits, c = this.clock();
    const start = this.rules.season.start ? ms(this.rules.season.start) : -Infinity;
    const since = Math.max(ms(w.since), start);
    const end = w.state === 'open' ? now : Math.min(now, ms(w.closed_at || iso(now)));
    const steps = !w.from || this.penaltyFree(w, now) ? [] : this.penaltySteps(w, targets, now);
    return {
      now: steps.reduce((n, s) => n + s.points, 0),
      cap: targets >= W.shared_from ? W.cap_shared : W.cap,
      clock_seconds: Math.round(clockMs(c, since, Math.max(since, end)) / 1000),
      grace_seconds: W.grace_hours * 3600,
    };
  }
  /** Exempt waits and waits that came back after closing (inside the lock time) cost nothing. */
  penaltyFree(w: WaitRecord, now: number): boolean {
    const d = w.data || {};
    if (d.exempt) return true;
    if (d.locked_until && ms(String(d.locked_until)) > now) return true;
    return false;
  }

  /** Whether a daily cap applies to an event of this source: always, or only to sources of its `source_types`. The
   *  type is the source's own even when the source is off or gone, so scoring again never pays what the cap refused;
   *  a source of no known type is capped. */
  private capped(cap: { source_types?: string[] }, source: string | null | undefined): boolean {
    if (!cap.source_types) return true;
    const type = source ? this.sourceTypes.get(source) : undefined;
    return !type || cap.source_types.includes(type);
  }

  /** Wait penalties the waits of one asker (`from`) already cost a person on the office day of `at`. */
  private pairDay(from: string, person: string, at: number): number {
    const tz = this.cfg.office.timezone, day = localDate(at, tz);
    let n = 0;
    for (const r of this.store.all("SELECT at, xp FROM ledger WHERE person = ? AND rule = 'wait_penalty' AND at >= ? AND at <= ? AND json_extract(meta, '$.from') = ?", person, iso(at - 2 * DAY), iso(at + 2 * DAY), from))
      if (localDate(ms(String(r.at)), tz) === day) n -= Number(r.xp);
    return n;
  }

  /** Time-driven entries: wait penalties (and refunds of steps charged after a wait closed) and gifts. */
  tick(now: number): Set<string> {
    const changed = new Set<string>();
    const opening = this.openingAt();
    const pairCap = this.rules.waits.max_per_pair_day ?? null;
    this.store.tx(() => {
      // new steps are charged in time order (all waits together), so the daily cap per asker and person takes the
      // earliest ones whatever the order of the waits
      const due: LedgerEntry[] = [];
      for (const w of this.store.waitRows()) {
        const targets = w.toIdentities.slice(0, this.rules.waits.max_targets);
        const persons = [...new Set(targets.map((t) => this.ids.payee(this.ids.resolve(t, w.source))).filter((p): p is string => !!p && this.ids.isPlayer(p)))];
        const fromP = w.from;
        const free = this.penaltyFree(w, now);
        for (const p of persons) {
          if (p === fromP) continue;
          const steps = free ? [] : this.penaltySteps(w, targets.length, now);
          for (const s of steps) {
            // a stranger's wait costs nobody anything: in a public repository anybody may open a pull request, and GitHub
            // asks the owners of the code for a review by itself. Once its asker is of the office it is like any other
            if (!fromP || s.at < opening) continue;
            const id = `penalty:${w.id}@${p}:${s.k}`;
            if (!this.store.hasLedger(id)) due.push({
              id, person: p, at: iso(s.at), rule: 'wait_penalty', kind: 'penalty', xp: -s.points, coins: 0,
              event: null, text: null, source: w.source, scope: w.scope ?? null, group_key: `wait:${w.id}@${p}`,
              meta: { wait: w.id, from: fromP, step: s.k },
            });
          }
          // steps charged for time after the wait closed (it closed earlier than we learned) are refunded
          if (w.state === 'closed' && w.closed_at) {
            const kept = new Set(steps.map((s) => s.k));
            for (const r of this.store.all("SELECT id, at FROM ledger WHERE group_key = ? AND rule = 'wait_penalty'", `wait:${w.id}@${p}`)) {
              const k = Number(String(r.id).split(':').pop());
              if (kept.has(k)) continue;
              const e: LedgerEntry = { id: `refund:${r.id}`, person: p, at: w.closed_at, rule: 'wait_refund', kind: 'penalty', xp: 0, coins: 0, text: null,
                source: w.source, scope: w.scope ?? null, group_key: `wait:${w.id}@${p}`, meta: { wait: w.id, cancels: String(r.id) } };
              if (this.store.appendLedger(e)) changed.add(p);
            }
          }
        }
      }
      due.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      for (const e of due) {
        // one asker's waits cost one person at most max_per_pair_day a day, however many asks they send
        const from = e.meta?.from;
        if (pairCap != null && typeof from === 'string' && from && this.pairDay(from, e.person, ms(e.at)) - e.xp > pairCap) continue;
        if (this.store.appendLedger(e)) changed.add(e.person);
      }
      for (const p of this.gifts(now)) changed.add(p);
    });
    return changed;
  }

  /** When a person joined: office.yaml's joined_at, else the first time this server saw them (kept). */
  joinedAt(person: string, now: number): number {
    const cfgAt = this.ids.people.get(person)?.joined_at;
    if (cfgAt) return ms(cfgAt);
    const key = 'joined:' + person;
    const kept = this.store.meta(key);
    if (kept) return ms(kept);
    this.store.setMeta(key, iso(now));
    return now;
  }

  private gifts(now: number): Set<string> {
    const changed = new Set<string>();
    const G = this.rules.gifts, tz = this.cfg.office.timezone;
    const opening = this.openingAt(), carried = new Set(Object.keys(this.cfg.opening?.balances || {}));
    for (const p of this.ids.players()) {
      const joined = this.joinedAt(p, now);
      if (joined > now) continue;
      if (G.welcome && G.welcome.coins && !carried.has(p) && !(G.welcome.except || []).includes(p)) {
        const e: LedgerEntry = { id: `gift:welcome:${p}`, person: p, at: iso(Math.max(joined, opening === -Infinity ? joined : Math.min(joined, now))), rule: 'welcome', kind: 'gift', xp: 0, coins: G.welcome.coins, text: G.welcome.text || 'Welcome', group_key: null };
        if (this.store.appendLedger(e)) changed.add(p);
      }
      if (G.weekly && G.weekly.coins) {
        const key = 'weekly-checked:' + p;
        const from = Math.max(joined, opening, ms(this.store.meta(key) || iso(joined)));
        for (const b of weeklyBoundaries(from, now, G.weekly.day, G.weekly.at, tz)) {
          const wk = weekKey(b, G.weekly.day, tz);
          const e: LedgerEntry = { id: `gift:weekly:${wk}:${p}`, person: p, at: iso(b), rule: 'weekly', kind: 'gift', xp: 0, coins: G.weekly.coins, text: `${G.weekly.text || 'New week'} ${wk}`, group_key: null };
          if (this.store.appendLedger(e)) changed.add(p);
        }
        this.store.setMeta(key, iso(now));
      }
    }
    return changed;
  }
}
