// The Office Feed for one viewer (spec/v0/feed.schema.json): a snapshot with a cursor, and deltas since a cursor.
// Privacy (spec/docs/privacy.md): every event, wait, task title and history line carries its source's visibility;
// for a viewer without access the item is sent with redacted=true and without text, full_text, summary, refs,
// follow_ups, links, subject.title, subject.url and subject.ref. Ids sent to clients are opaque, so they never carry
// a ref either.
import { createHash } from 'node:crypto';
import type { Office } from './office.ts';
import { SPEC, hasPullRequests, type CatalogItem, type OfficeConfig } from './config.ts';
import { SECTIONS, type Section } from './store.ts';
import { FEED_KINDS, type StoredEvent, type Viewer, type Subject } from './types.ts';
import { DAY, HOUR, iso, ms, localDate, officeClock } from './time.ts';
import { levelOf } from './rules/balances.ts';
import { packList } from './packs.ts';
import { activityOn } from './activity/activity.ts';
import { GAME_MASTER } from './board/board.ts';
import { DIP_PRICES, SQUISHY_ACTIONS, SQUISHY_COUNT, SQUISHY_PRICE, shelfFor } from './squishies.ts';
import { TASK_ACTIONS } from './class-tasks.ts';
import { HOME_ACTIONS, ROOM } from './homes.ts';
import { worldDoc, sportDoc, activityDoc } from './activity/feed.ts';
import { nameIn, sentenceLineText, sentenceLinesText } from './one-line.ts';
import { velocityOf } from './velocity.ts';
import { counts, theirWords, told } from './outside.ts';

type Doc = Record<string, unknown>;
export interface FeedCtx { office: Office; viewer: Viewer; base: string; now: number }

const FEED_SET = new Set<string>(FEED_KINDS);
export const ACTIONS_BY_FEATURE: Record<string, string[]> = {
  shop: ['buy', 'wear', 'unwear', 'show', 'hide', 'give', 'donate', ...SQUISHY_ACTIONS],
  collectibles: ['buy_collectible'],
  focus_rooms: ['rent_room'],
  hello: ['hello'],
  claps: ['clap'],
  replies: ['reply'],
  pings: ['ping'],
  whats_new: ['request'],
  ask_why: ['ask_why'],
  matches: ['challenge', 'accept', 'decline', 'match_result', 'practice', 'play_now'],
  flight: ['launch'],
  tasks: [...TASK_ACTIONS],
  homes: [...HOME_ACTIONS],
  looks: ['look'],
};
/** Actions that spend coins: an agent viewer never does them (agents watch the office; only people buy). */
export const SPEND_ACTIONS = new Set(['buy', 'buy_squishy', 'dip_squishy', 'buy_collectible', 'donate', 'rent_room', 'hello', 'challenge', 'accept', 'buy_home']);
/** Actions an agent viewer is not offered: those that spend coins or give things away, the flight's button (only people
 *  fly), a class's tasks, and a room of one's own with its stars. */
const PEOPLE_ACTIONS: ReadonlySet<string> = new Set([...SPEND_ACTIONS, 'give', 'launch', ...TASK_ACTIONS, ...HOME_ACTIONS]);
export const FEATURES = ['shop', 'collectibles', 'matches', 'focus_rooms', 'smack', 'hello', 'claps', 'replies', 'pings', 'whats_new', 'ask_why', 'flight', 'walk', 'tasks', 'homes', 'looks'] as const;
/** Features a sport world (the sport preset) has off unless its office.yaml turns them on: Ask why answers about work
 *  (rules/why.ts: merges, reviews, tasks); a sport world's own answers are still to come. */
const SPORT_OFF: ReadonlySet<string> = new Set(['ask_why']);
/** Features off in every office unless its office.yaml turns them on (`true`): messages between people, which no action
 *  here offers yet (spec/docs/transport.md, "Messages": off by default). Whoever adds them gets this rule with them,
 *  not the other features' "on unless office.yaml turns it off". */
const OFF_UNLESS_NAMED: ReadonlySet<string> = new Set(['messages']);
/** Features a classroom (the school) has off unless its office.yaml turns them on, as its demo has them
 *  (client/demo/school.json): cards to collect, games between people, focus rooms, smacks and Ask why are an office's or
 *  a club's, not a class's. */
const SCHOOL_OFF: ReadonlySet<string> = new Set(['collectibles', 'matches', 'focus_rooms', 'smack', 'ask_why']);
/** What only an office has: a room of one's own, a face of one's own with the files that people send for it, and a tap on
 *  the shoulder of who keeps one waiting. In a club and in a classroom these are off whatever their office.yaml says (and
 *  so is the world table: world-table.ts), so no child sends a picture or a file to anybody. */
export const OFFICE_ONLY: ReadonlySet<string> = new Set(['homes', 'looks', 'pings']);
/** Themes whose page in a browser has floors to walk on: only there people walk together (walk.ts), unless office.yaml
 *  says otherwise. In a club's page the eye goes from place to place, and people meet on the court (court.ts). */
const WALKED: ReadonlySet<string> = new Set(['office', 'school']);
export function featureOn(office: Office, f: string): boolean {
  const set = office.cfg.office.features?.[f];
  // a class's tasks: they need a teacher, which only a classroom has
  if (f === 'tasks') return office.cfg.world.theme === 'school' && !!office.cfg.world.teacher && set !== false;
  if (OFFICE_ONLY.has(f) && office.cfg.world.theme !== 'office') return false;
  // the furniture of a room comes from the shop; looks have a switch of their own too
  if (f === 'homes') return set !== false && featureOn(office, 'shop');
  if (f === 'looks') return set !== false && office.cfg.office.looks?.on !== false;
  if (OFF_UNLESS_NAMED.has(f)) return set === true;
  if (set !== undefined) return set !== false;
  if (f === 'walk') return WALKED.has(office.cfg.world.theme);
  if (SPORT_OFF.has(f) && office.cfg.rules.preset === 'sport') return false;
  return !(SCHOOL_OFF.has(f) && office.cfg.world.theme === 'school');
}

/** Opaque client ids: events by sequence number, waits by a hash of their source id. */
export const eventIdOf = (e: { seq: number }): string => 'e' + e.seq;
export const waitIdOf = (id: string): string => 'w_' + createHash('sha256').update(id).digest('hex').slice(0, 16);

export function viewerDoc(ctx: FeedCtx): Doc | undefined {
  const v = ctx.viewer;
  if (!v.person) return undefined;
  const agent = ctx.office.cfg.people.find((p) => p.id === v.person)?.kind === 'agent';
  const can = v.member ? Object.entries(ACTIONS_BY_FEATURE).filter(([f]) => featureOn(ctx.office, f)).flatMap(([, a]) => a).filter((a) => !(agent && PEOPLE_ACTIONS.has(a)))
    .filter(a => !SQUISHY_ACTIONS.includes(a) || (ctx.office.cfg.world.theme === 'school' && !agent))
    // things for the desks of one's agents (agent-desks.ts): only an office has such desks
    .filter((a) => a !== 'give' || ctx.office.cfg.world.theme === 'office')
    // the teacher sets and checks, a child hands in; in a class the teacher rings the bell for the flight
    .filter((a) => !TASK_ACTIONS.includes(a) || (a === 'send_task' ? ctx.office.tasks.child(v.person) : ctx.office.tasks.teaches(v.person, v.admin)))
    .filter((a) => a !== 'launch' || ctx.office.cfg.world.theme !== 'school' || ctx.office.tasks.teaches(v.person, v.admin))
    .filter((a) => ctx.office.worldMatches.can(a, v.person!, v.admin)) : [];
  return { person: v.person, roles: [v.member ? 'member' : 'guest', ...(v.admin ? ['admin'] : [])], can };
}

function officeDoc(ctx: FeedCtx): Doc {
  const o = ctx.office.cfg.office, cfg = ctx.office.cfg;
  const features: Record<string, boolean> = {};
  for (const f of FEATURES) features[f] = featureOn(ctx.office, f);
  // an office (or a classroom, on the office's rules) without pull requests says so: the apps leave their words out
  if ((cfg.world.theme === 'office' || cfg.world.theme === 'school') && !hasPullRequests(cfg)) features.pull_requests = false;
  // the flags that only the apps know (idle_trips, …) as the config has them; the others as featureOn answers
  for (const [k, v] of Object.entries(o.features || {})) if (!(FEATURES as readonly string[]).includes(k)) features[k] = v;
  return clean({
    id: o.id, name: o.name, timezone: o.timezone, ...officeClock(ctx.now, o.timezone), work_hours: o.work_hours,
    theme: o.theme, world: worldDoc(ctx.office),
    // A pre-Skyline client draws an empty floor for an unknown office. Both offices have identical
    // seat and floor IDs, so the original Studio is always a usable fallback. Sports already fall back.
    layout: cfg.world.theme === 'office' && o.layout.ref === 'default:skyline'
      ? { ...o.layout, ref: 'default:studio', preferred_ref: o.layout.ref } : o.layout,
    packs: packList(cfg, ctx.base),
    levels: cfg.rules.levels.map((l) => ({ xp: l.xp, name: l.name })),
    currency: o.currency, features, looks: features.looks ? { models: ctx.office.looks.models(), logos: ctx.office.looks.logos() } : undefined, links: cfg.world.theme === 'office' || !o.links ? o.links : clean({ ...o.links, world: undefined }), rules: rulesDoc(cfg, features.flight),
  });
}

/** office.rules: what pays, what waiting costs, the gifts, the office levels, the presence windows and, where the office
 * flies, the flight's numbers, in the words of the config. */
export function rulesDoc(cfg: OfficeConfig, flight = false): Doc {
  const r = cfg.rules;
  const earn = Object.entries(r.earn).filter(([, e]) => e.enabled !== false).map(([id, e]) => clean({
    id, on: e.on, to: e.to === 'author' ? 'author' : undefined,
    xp: e.xp_from ? undefined : e.xp, coins: e.coins || undefined, variable: e.xp_from ? true : undefined,
    // a cap for some sources only (the office board's approvals) is no cap on the rule as a whole
    max_per_day: e.max_per_day && !e.max_per_day.source_types ? e.max_per_day.n : undefined,
  }));
  const w = r.waits;
  return clean({
    earn,
    waits: clean({ clock: w.clock, grace_hours: w.grace_hours, per_hour: w.per_hour, cap: w.cap, cap_shared: w.cap_shared, shared_from: w.shared_from, expire_hours: w.expire_hours }),
    gifts: clean({
      welcome: r.gifts.welcome?.coins ?? 0, weekly: r.gifts.weekly?.coins ?? 0, weekly_day: r.gifts.weekly?.day,
      hello_max: cfg.shop.hello.max_coins, new_days: cfg.shop.hello.new_days,
    }),
    office_levels: r.office_levels.levels.map((l) => ({ score: l.score, name: l.name })),
    presence: { working_minutes: r.presence.working_minutes, around_minutes: r.presence.around_minutes, away_hours: r.presence.away_hours },
    sport: sportDoc(cfg),
    flight: flight ? { ...r.flight } : undefined,
  });
}

function peopleDoc(ctx: FeedCtx): Doc[] {
  const { office, now } = ctx, cfg = office.cfg;
  const worn = new Map<string, Record<string, string>>();
  for (const r of office.store.all('SELECT person, slot, item FROM worn')) {
    const m = worn.get(String(r.person)) || {};
    m[String(r.slot)] = String(r.item);
    worn.set(String(r.person), m);
  }
  return cfg.people.map((p) => {
    const joined = office.engine.joinedAt(p.id, now);
    const newUntil = p.new_until ? ms(p.new_until) : joined + cfg.shop.hello.new_days * DAY;
    const look = office.looks.of(p.id), a = look ? { ...p.avatar, ...office.looks.avatar(p, look) } : p.avatar;
    return clean({
      id: p.id, kind: p.kind, name: p.name, owner: p.owner, shown: p.shown,
      avatar: a ? clean({ cast: a.cast, name: a.name, colour: a.colour, companion: a.companion, worn: worn.get(p.id), look: look ?? undefined }) : undefined,
      seat: p.seat, wing: p.wing, title: p.title, tagline: p.tagline, joined_at: iso(joined), new_until: iso(newUntil),
    });
  });
}

function presenceDoc(ctx: FeedCtx): Doc {
  const out: Doc = {};
  const watching = ctx.office.watchers;
  for (const [p, s] of ctx.office.presence(ctx.now)) {
    let task: Doc | undefined;
    if (s.task) task = ctx.office.canRead(ctx.viewer, s.task.source, s.task.scope) ? clean({ title: s.task.title, until: s.task.until }) : clean({ until: s.task.until, redacted: true });
    out[p] = clean({ state: s.state, since: s.since, last_active_at: s.last_active_at, task, activity: s.activity, watching: (watching.get(p) || 0) > 0 || undefined });
  }
  return out;
}

/** A one-line sentence of the feed (an event's text, a subject's title, a wait's text, a score line's text and why, a
 *  news item's title), as the spec's sentenceLine has it (one-line.ts sentenceLineText): on one line, each name's
 *  isolate whole, and the direction mark in front where the apps need it. */
function line(s: string | undefined): string | undefined {
  return typeof s === 'string' ? sentenceLineText(s) : undefined;
}

function subjectDoc(s: Subject | undefined, readable: boolean): Doc | undefined {
  if (!s) return undefined;
  if (!readable) return clean({ kind: s.kind, redacted: true });
  return clean({ kind: s.kind, ref: s.ref, title: line(s.title), url: validUrl(s.url) });
}

/** Ledger entries that came from events: event id → first score delta. */
function scoreByEvent(ctx: FeedCtx, since: string): Map<string, Doc> {
  const m = new Map<string, Doc>();
  for (const r of ctx.office.store.all('SELECT event, person, xp, coins, rule FROM ledger WHERE event IS NOT NULL AND at >= ? ORDER BY seq', since)) {
    const k = String(r.event);
    if (!m.has(k)) m.set(k, clean({ person: String(r.person), xp: Number(r.xp) || undefined, coins: Number(r.coins) || undefined, rule: String(r.rule) }));
  }
  return m;
}

export function eventDoc(ctx: FeedCtx, e: StoredEvent, scores: Map<string, Doc>): Doc {
  const o = ctx.office;
  const readable = o.canRead(ctx.viewer, e.source, e.scope);
  const person = (x: string | undefined) => (x ? o.ids.resolve(x, e.source) : null);
  // the Game Master's posts and replies (gm/): the board's events name it by its own id, which no person has
  const gm = e.actor === GAME_MASTER.id && o.cfg.sources.some((s) => s.id === e.source && s.type === 'board');
  const targets = [...new Set((e.targets || []).map((t) => person(t)).filter((x): x is string => !!x))];
  return clean({
    id: eventIdOf(e), at: iso(ms(e.at)), kind: e.kind,
    actor: gm ? GAME_MASTER.id : person(e.actor) ?? undefined, targets: targets.length ? targets : undefined,
    subject: subjectDoc(theirWords(o.ids, e) ? { ...e.subject, title: undefined } : e.subject, readable),
    text: readable ? line(e.text) : undefined,
    source: e.source, visibility: o.visibility(e.source, e.scope), redacted: readable ? undefined : true,
    score: scores.get(e.id),
  });
}

function eventsDoc(ctx: FeedCtx): Doc[] {
  const since = iso(ctx.now - ctx.office.cfg.rules.window_days * DAY);
  const list = ctx.office.store.eventsSince(since).filter((e) => FEED_SET.has(e.kind) && told(ctx.office.ids, e)).slice(-500);
  const scores = scoreByEvent(ctx, since);
  return list.map((e) => eventDoc(ctx, e, scores));
}

function waitsDoc(ctx: FeedCtx): Doc[] {
  const o = ctx.office, now = ctx.now;
  const out: Doc[] = [];
  for (const w of o.openWaits()) {
    if (w.data?.exempt) continue;
    const from = o.ids.resolve(w.fromIdentity, w.source) ?? w.from;
    if (!from) continue;
    const to = [...new Set(w.toIdentities.slice(0, o.cfg.rules.waits.max_targets).map((t) => o.ids.resolve(t, w.source)).filter((x): x is string => !!x))];
    if (!to.length) continue;
    const readable = o.canRead(ctx.viewer, w.source, w.scope);
    const st = o.engine.waitStatus(w, w.toIdentities.slice(0, o.cfg.rules.waits.max_targets).length, now);
    const payees = new Set(to.map((t) => o.ids.payee(t)));
    const c = o.connectors.get(w.source);
    const canReply = readable && featureOn(o, 'replies') && !!ctx.viewer.person && ctx.viewer.member && payees.has(ctx.viewer.person) && !!w.data?.reply_to && !!c?.write;
    out.push(clean({
      id: waitIdOf(w.id), from, to, since: iso(ms(w.since)), kind: w.kind,
      subject: subjectDoc(w.subject, readable),
      text: readable ? line(w.text) : undefined, full_text: readable ? w.full_text : undefined, summary: readable ? w.summary : undefined,
      refs: readable && w.refs?.length ? w.refs : undefined,
      follow_ups: readable ? followUpsDoc(w.data?.follow_ups) : undefined,
      links: readable ? linksDoc(w.data?.links) : undefined,
      visibility: o.visibility(w.source, w.scope), redacted: readable ? undefined : true,
      penalty: st,
      reply: canReply ? clean({ options: ['yes', 'no', 'message'], thread_url: validUrl(w.subject?.url) }) : undefined,
      pings: o.pings.doc(w.id, ctx.viewer),
    }));
  }
  return out.slice(0, 200);
}

function scoresDoc(ctx: FeedCtx): Doc {
  const o = ctx.office, out: Doc = {};
  const seqOf = new Map<string, number>();
  for (const r of o.store.all('SELECT id, seq FROM events WHERE at >= ?', iso(ctx.now - 30 * DAY))) seqOf.set(String(r.id), Number(r.seq));
  const notPaid = o.notPaid(ctx.now);
  const stats = o.worldMatches.statsAll(ctx.now);
  for (const [p, b] of o.balances(ctx.now)) {
    out[p] = clean({
      xp: b.xp, coins: b.coins, level: b.level, earned: b.earned, penalties: b.penalties, gifts: Math.max(0, b.gifts), spent: b.spent, week: b.week, stats: stats.get(p),
      history: b.history.map((h) => {
        const readable = !h.source || o.canRead(ctx.viewer, h.source, h.scope);
        const ev = h.event && seqOf.has(h.event) ? 'e' + seqOf.get(h.event) : undefined;
        return clean({ at: iso(ms(h.at)), rule: h.rule, xp: h.xp, coins: h.coins, text: readable ? line(h.text) : undefined, event: ev, open: h.open, redacted: readable ? undefined : true });
      }),
      not_paid: notPaid.get(p)?.map((l) => {
        if (l.count != null) return clean({ text: line(l.text), why: line(l.why), count: l.count });
        const readable = !l.source || o.canRead(ctx.viewer, l.source, l.scope);
        const ev = l.event && seqOf.has(l.event) ? 'e' + seqOf.get(l.event) : undefined;
        return readable ? clean({ at: l.at ? iso(ms(l.at)) : undefined, rule: l.rule, text: line(l.text), why: line(l.why), event: ev })
          : clean({ at: l.at ? iso(ms(l.at)) : undefined, rule: l.rule, why: line(l.why_private ?? l.why), redacted: true });
      }),
    });
  }
  // the viewer's own questions (Ask why): in their own score only
  const me = ctx.viewer.person;
  if (me && out[me] && ctx.viewer.member && featureOn(o, 'ask_why')) {
    const asks = asksOf(o, me);
    (out[me] as Doc).asks = asks.map((a) => clean({ id: a.id, at: a.at, question: a.question, state: a.state, answer: a.answer == null ? undefined : sentenceLinesText(a.answer), answered_at: a.answered_at ?? undefined }));
    (out[me] as Doc).asks_left = asksLeft(o, me, ctx.now);
  }
  // a class's stars: a child sees their own, the teacher every child's
  if (me && ctx.viewer.member && o.tasks.on()) {
    const all = o.tasks.teaches(me, ctx.viewer.admin);
    for (const p of Object.keys(out)) if (o.tasks.child(p) && (all || p === me)) (out[p] as Doc).stars = o.tasks.stars(p, ctx.now);
  }
  return out;
}

/** A person's latest questions about their score, oldest first (at most 5). */
export function asksOf(o: Office, person: string): Array<{ id: string; at: string; question: string; state: string; answer: string | null; answered_at: string | null }> {
  return o.store.all('SELECT id, at, question, state, answer, answered_at FROM asks WHERE person = ? ORDER BY at DESC, id DESC LIMIT 5', person)
    .reverse().map((r) => ({ id: String(r.id), at: String(r.at), question: String(r.question), state: String(r.state), answer: r.answer == null ? null : String(r.answer), answered_at: r.answered_at == null ? null : String(r.answered_at) }));
}

/** Questions a person may still ask today, in the office's time. */
export function asksLeft(o: Office, person: string, now: number): number {
  const perDay = o.cfg.shop.asks?.per_day ?? 5, tz = o.cfg.office.timezone, today = localDate(now, tz);
  const used = o.store.all('SELECT at FROM asks WHERE person = ? AND at >= ?', person, iso(now - 2 * DAY)).filter((r) => localDate(ms(String(r.at)), tz) === today).length;
  return Math.max(0, perDay - used);
}

export function teamDoc(ctx: FeedCtx): Doc {
  const o = ctx.office, now = ctx.now, tz = o.cfg.office.timezone, W = 7 * DAY;
  const evs = o.store.eventsSince(iso(now - W)).filter((e) => FEED_SET.has(e.kind) && counts(o.ids, e));
  const isMsg = (k: string) => k === 'post' || k === 'reply' || k === 'ask';
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) days.push(localDate(now - i * DAY, tz));
  const daily = new Map(days.map((d) => [d, { date: d, messages: 0, approvals: 0, merges: 0, asks: 0 }]));
  const hourly = new Array(168).fill(0);
  const answers: number[] = [];
  const people = new Set<string>();
  const totals = { messages: 0, approvals: 0, merges: 0, asks: 0 };
  for (const e of evs) {
    const t = ms(e.at), d = daily.get(localDate(t, tz));
    if (e.actor) { const p = o.ids.payee(o.ids.resolve(e.actor, e.source)); if (p) people.add(p); }
    if (isMsg(e.kind)) { totals.messages++; if (d) d.messages++; hourly[Math.min(167, Math.max(0, Math.floor((t - (now - W)) / HOUR)))]++; }
    if (e.kind === 'approved') { totals.approvals++; if (d) d.approvals++; }
    if (e.kind === 'merged') { totals.merges++; if (d) d.merges++; }
    if (e.kind === 'ask') { totals.asks++; if (d) d.asks++; }
    if (e.kind === 'answer' && typeof e.data?.seconds === 'number') answers.push(e.data.seconds as number);
  }
  const med = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  // office level: recent approvals and merges per day, plus a bonus for fast first answers
  const L = o.cfg.rules.office_levels, since = now - L.window_days * DAY;
  const recent = evs.filter((e) => ms(e.at) >= since);
  const act = recent.filter((e) => e.kind === 'approved' || e.kind === 'merged').length / Math.max(1, L.window_days);
  const recentMed = med(recent.filter((e) => e.kind === 'answer' && typeof e.data?.seconds === 'number').map((e) => e.data!.seconds as number));
  const score = Math.round(act * L.per_activity + (recentMed == null ? 0 : Math.max(0, L.answer_bonus_seconds - recentMed)));
  let li = 0;
  while (li + 1 < L.levels.length && score >= L.levels[li + 1].score) li++;
  const queues = o.cfg.sources.map((s) => o.store.kv<Record<string, number> | null>(`queue:${s.id}`, null)).filter((q): q is Record<string, number> => !!q);
  const queue = queues.length ? ['open', 'assigned', 'done', 'done_today', 'done_week'].reduce((acc, k) => ({ ...acc, [k]: queues.reduce((n, q) => n + (q[k] || 0), 0) }), {} as Record<string, number>) : undefined;
  return clean({
    window_seconds: W / 1000,
    totals: { ...totals, median_first_answer_seconds: med(answers), people: people.size },
    daily: [...daily.values()], hourly,
    office_level: { n: li + 1, name: L.levels[li].name, score },
    queue,
    stars: o.tasks.on() ? o.tasks.classStars(now) : undefined,
    velocity: o.cfg.world.theme === 'office' ? velocityOf(o, now) : undefined,
  });
}

function shopDoc(ctx: FeedCtx): Doc {
  const o = ctx.office, cfg = o.cfg, me = ctx.viewer.person;
  const myXp = me ? o.balances(ctx.now).get(me)?.xp ?? 0 : 0;
  const myLevel = levelOf(cfg, myXp).n;
  const owned = new Map<string, Set<string>>();
  for (const r of o.store.all('SELECT person, item FROM inventory ORDER BY person, at, rowid')) { const s = owned.get(String(r.person)) || new Set(); s.add(String(r.item)); owned.set(String(r.person), s); }
  const mine = me ? owned.get(me) || new Set<string>() : new Set<string>();
  const onSale = (i: CatalogItem, slot: string | undefined): Doc => {
    let lock: string | undefined;
    if (i.only_for && me && !i.only_for.includes(me)) lock = 'Only for ' + i.only_for.map((p) => nameIn(o.ids.firstName(p))).join(', ');
    else if (i.requires && i.requires.some((r) => !mine.has(r))) lock = 'Needs ' + i.requires.map((r) => nameIn([...cfg.shop.items, ...cfg.shop.homes.things].find((x) => x.id === r)?.name || r)).join(', ') + ' first';
    else if ((i.level_min || 1) > myLevel) lock = `Level ${i.level_min} needed`;
    return clean({ id: i.id, item: i.item, name: i.name, tab: i.tab, price: i.free ? 0 : i.price, rarity: i.rarity, slot, level_min: i.level_min, locked: lock ? true : undefined, lock_reason: line(lock), play: i.play, brand: i.brand, colors: i.colors, themes: i.themes });
  };
  const catalog = cfg.shop.items.filter((i) => !i.hidden).map((i) => onSale(i, i.slot ?? i.place));
  // the furniture of a room of one's own is not in the catalogue: an app from before it would offer what it cannot show
  const H = cfg.shop.homes, homes = o.homes.on() ? {
    sizes: H.sizes, walls: H.walls, floors: H.floors, paid: (me && o.homes.paid(me)) || undefined,
    things: H.things.filter((t) => !t.hidden).map((t) => clean({ ...onSale(t, ROOM), about: t.about, group: t.group, big: t.big, on: t.on, free: t.free || undefined, parts: o.homes.kits.parts(t) || undefined })),
  } : undefined;
  const inventory: Doc = {};
  const worn = new Map<string, Record<string, string>>();
  for (const r of o.store.all('SELECT person, slot, item FROM worn')) { const m = worn.get(String(r.person)) || {}; m[String(r.slot)] = String(r.item); worn.set(String(r.person), m); }
  const shown = new Map<string, string[]>();
  for (const r of o.store.all('SELECT person, item FROM shown ORDER BY person, pos')) { const l = shown.get(String(r.person)) || []; l.push(String(r.item)); shown.set(String(r.person), l); }
  for (const p of new Set([...owned.keys(), ...worn.keys(), ...shown.keys()])) inventory[p] = clean({ owned: [...(owned.get(p) || [])], worn: worn.get(p), shown: shown.get(p) });
  const funded = new Map(o.store.all('SELECT id, funded, done_at FROM upgrades').map((r) => [String(r.id), r]));
  const donors = new Map<string, Record<string, number>>();
  for (const r of o.store.all("SELECT person, coins, meta FROM ledger WHERE rule = 'donate'")) {
    const up = String(JSON.parse(String(r.meta || '{}')).upgrade || '');
    const m = donors.get(up) || {};
    m[String(r.person)] = (m[String(r.person)] || 0) - Number(r.coins);
    donors.set(up, m);
  }
  const upgrades = cfg.shop.upgrades.map((u) => {
    const f = funded.get(u.id);
    return clean({ id: u.id, item: u.item, name: u.name, goal: u.goal, funded: Number(f?.funded || 0), done: f?.done_at ? true : undefined, donors: donors.get(u.id) });
  });
  const d = cfg.shop.desk;
  const toys = cfg.world.theme === 'school' && me && ctx.viewer.member && featureOn(o, 'shop')
    && cfg.people.some(p => p.id === me && p.kind !== 'agent');
  return {
    ...(homes ? { homes: clean(homes) } : {}),
    ...(toys ? { squishies: { price: SQUISHY_PRICE, size: SQUISHY_COUNT, dip_prices: DIP_PRICES, ...shelfFor(o.store, me) } } : {}),
    tabs: cfg.shop.tabs.map((t) => clean({ id: t.id, name: t.name, icon: t.icon })), catalog, inventory, upgrades,
    desk: clean({ spots: d.spots, big_spots: d.big_spots, big_desks: d.big_desks, floor_spots: d.floor_spots, shelf_spots: d.shelf_spots }), room_days_max: cfg.shop.rooms.max_days_ahead,
  };
}

function roomsDoc(ctx: FeedCtx): Doc[] {
  const o = ctx.office, R = o.cfg.shop.rooms;
  const held = new Map(o.store.all('SELECT * FROM rooms').map((r) => [String(r.room), r]));
  const queue = o.store.kv<string[]>('rooms:queue', []);
  return R.list.map((r) => {
    const h = held.get(r.id);
    return clean({ id: r.id, holder: h ? String(h.holder) : undefined, until: h && h.until && !Number(h.permanent) ? iso(ms(String(h.until))) : undefined, permanent: h && Number(h.permanent) ? true : undefined, price_per_day: r.price_per_day, level_min: r.level_min, queue: queue.length ? queue : undefined });
  });
}

export function seasonOpen(office: Office, season: number): boolean {
  const owners = new Set(office.store.all("SELECT item FROM inventory WHERE via IN ('collectible','opening-collectible')").map((r) => String(r.item)));
  return office.cfg.shop.collectibles.cards.filter((c) => c.season < season).every((c) => owners.has(c.id));
}

function collectiblesDoc(ctx: FeedCtx): Doc {
  const o = ctx.office, C = o.cfg.shop.collectibles;
  const owner = new Map(o.store.all("SELECT person, item, paid FROM inventory WHERE via IN ('collectible','opening-collectible')").map((r) => [String(r.item), r]));
  return clean({
    name: C.name, icon: C.icon,
    cards: C.cards.map((c) => {
      const w = owner.get(c.id);
      const locked = !w && !seasonOpen(o, c.season);
      return clean({ id: c.id, item: c.item, name: c.name, season: c.season, number: c.number, price: c.price, owner: w ? String(w.person) : undefined, paid: w ? Number(w.paid) : undefined, locked: locked || undefined, lock_reason: locked ? `Season ${c.season - 1} is not complete` : undefined });
    }),
    rules: { room_for_cards: C.room_for_cards },
  });
}

function matchesDoc(ctx: FeedCtx): Doc {
  const o = ctx.office, M = o.cfg.shop.matches, now = ctx.now;
  const challenges = o.store.all('SELECT * FROM challenges WHERE at >= ? ORDER BY at DESC LIMIT 40', iso(now - 3 * DAY)).map((c) => clean({ id: String(c.id), from: String(c.from_p), to: String(c.to_p), at: iso(ms(String(c.at))), stake: Number(c.stake), state: String(c.state) === 'disputed' ? 'played' : String(c.state), answered_at: c.answered_at ? iso(ms(String(c.answered_at))) : undefined }));
  // the challenges' results (a world's team matches are in world, below)
  const res = o.store.all('SELECT r.*, c.stake AS stake FROM match_results r LEFT JOIN challenges c ON c.id = r.challenge WHERE r.kind IS NULL ORDER BY r.at DESC LIMIT 20');
  const results = res.map((r) => clean({
    id: String(r.id), match: r.challenge ? String(r.challenge) : undefined, at: iso(ms(String(r.at))), winner: String(r.winner), loser: String(r.loser),
    score: r.score ? String(r.score) : undefined, live: Number(r.live) ? true : undefined, ghost: Number(r.ghost) ? true : undefined,
    stake: r.stake === null || r.stake === undefined ? undefined : Number(r.stake), pot: Number(r.pot || 0),
  }));
  // the crown is for a match with a bet: a friendly game crowns nobody, and takes nobody's crown
  const last = M.friendly ? o.store.get('SELECT r.at AS at, r.winner AS winner FROM match_results r LEFT JOIN challenges c ON c.id = r.challenge WHERE r.kind IS NULL AND COALESCE(c.stake, 1) > 0 ORDER BY r.at DESC LIMIT 1') : res[0];
  const until = last ? ms(String(last.at)) + M.champion_hours * HOUR : 0;
  const champion = last && until > now ? String(last.winner) : undefined;
  // review debts: who owes whom a review after a lost match, newest first; the winner's pull request as the reader may see it
  const owes = o.store.all('SELECT * FROM owes ORDER BY at DESC LIMIT 20').map((d) => {
    const e = d.pr_event ? o.store.event(String(d.pr_event)) : null;
    return clean({
      id: String(d.id), match: String(d.id).replace(/^o_/, ''), person: String(d.person), to: String(d.to_p), at: iso(ms(String(d.at))), until: iso(ms(String(d.until))),
      state: String(d.state), pr: e ? subjectDoc(e.subject, o.canRead(ctx.viewer, e.source, e.scope)) : undefined,
    });
  });
  const rules = clean({
    stake_min: M.stake_min, stake_max: M.stake_max, clean_desk: M.clean_desk, challenge_expires_hours: M.challenge_expires_hours,
    ghost_after_minutes: M.ghost_after_minutes, away_minutes: M.away_minutes, champion_hours: M.champion_hours,
    review_owed_hours: M.review_owed_hours, review_reward_coins: M.review_reward_coins, friendly: M.friendly || undefined,
  });
  return clean({ game: M.game, challenges, results, champion, champion_until: champion ? iso(until) : undefined, owes, world: o.worldMatches.feedDoc(now), rules });
}

/** whats_new, newest first: the office's news (config whats_new), its people's ideas (the viewer's own are mine) and a
 *  line for each of the world's matches that ended (matches/world.ts). */
function newsDoc(ctx: FeedCtx): Doc[] {
  const me = ctx.viewer.person;
  const kept = ctx.office.store.all('SELECT * FROM news ORDER BY at DESC LIMIT 50').map((n) => clean({
    id: String(n.id), at: iso(ms(String(n.at))), kind: String(n.kind), title: sentenceLineText(String(n.title)), body: n.body ? String(n.body) : undefined,
    by: n.by ? ctx.office.ids.firstName(String(n.by)) : undefined, state: n.state ? String(n.state) : undefined,
    horizon: n.kind === 'roadmap' && (n.horizon === 'next' || n.horizon === 'later') ? n.horizon : undefined,
    mine: me && n.kind === 'request' && n.by === me ? true : undefined,
  }));
  return [...kept, ...ctx.office.worldMatches.newsDoc()].sort((a, b) => ms(String(b.at)) - ms(String(a.at)));
}

function liveDoc(ctx: FeedCtx): Doc {
  const ids = (m: Map<string, number>) => [...m].filter(([, n]) => n > 0).map(([p]) => p);
  const { courts } = ctx.office;
  return { watchers: ids(ctx.office.watchers), shoppers: ids(ctx.office.shoppers), claps: ctx.office.claps, ...(courts.length ? { courts } : {}) };
}

export function section(ctx: FeedCtx, s: Section): unknown {
  switch (s) {
    case 'office': return officeDoc(ctx);
    case 'people': return peopleDoc(ctx);
    case 'presence': return presenceDoc(ctx);
    case 'waits': return waitsDoc(ctx);
    case 'scores': return scoresDoc(ctx);
    case 'team': return teamDoc(ctx);
    case 'shop': return shopDoc(ctx);
    case 'rooms': return roomsDoc(ctx);
    case 'collectibles': return collectiblesDoc(ctx);
    case 'matches': return matchesDoc(ctx);
    case 'whats_new': return newsDoc(ctx);
    case 'live': return liveDoc(ctx);
    case 'activity': return activityDoc(ctx.office, ctx.now, ctx.viewer);
    case 'game_master': return ctx.office.gm.doc(ctx.now);
    case 'flight': return ctx.office.flight.doc(ctx.viewer, ctx.now);
    case 'tasks': return ctx.office.tasks.doc(ctx.viewer, ctx.now);
    case 'homes': return ctx.office.homes.doc(ctx.viewer);
  }
}

/** Whether the office sends this section: those it has off are left out, of a snapshot and of a change alike. */
function sends(o: Office, s: Section): boolean {
  switch (s) {
    case 'activity': return activityOn(o);
    case 'game_master': return o.gm.on();
    case 'flight': return o.flight.shows();
    case 'tasks': return o.tasks.on();
    case 'homes': return o.homes.on();
    case 'shop': case 'collectibles': case 'matches': case 'whats_new': return featureOn(o, s);
    case 'rooms': return featureOn(o, 'focus_rooms');
    default: return true;
  }
}

/** The whole feed. As before every read, a flight whose time came takes off first (flight.ts settle), so that what is
 *  sent has it, and its cursor too. */
export function snapshot(ctx: FeedCtx): Doc {
  const o = ctx.office;
  o.flight.settle(ctx.now);
  // to the millisecond: a page sets its clock by it, and a countdown or a match is the same moment on every screen
  const doc: Doc = { spec: SPEC, generated_at: new Date(ctx.now).toISOString(), cursor: o.cursor() };
  const v = viewerDoc(ctx);
  if (v) doc.viewer = v;
  for (const s of SECTIONS) {
    if (!sends(o, s)) continue;
    doc[s] = section(ctx, s);
    if (s === 'people') doc.events = eventsDoc(ctx);
  }
  return doc;
}

export function parseCursor(c: string | null | undefined): { v: number; e: number } | null {
  const m = /^(\d+)\.(\d+)$/.exec(c || '');
  return m ? { v: Number(m[1]), e: Number(m[2]) } : null;
}

/** A delta carries at most this many new events (a snapshot's limit) and spans at most this many change-log entries. */
const DELTA_MAX_EVENTS = 500, DELTA_MAX_CHANGES = 2000;

/** What changed since a cursor, as a live `feed` message; null when nothing did; `full` when the cursor is too old. */
export function delta(ctx: FeedCtx, cursor: string): Doc | null {
  ctx.office.flight.settle(ctx.now);
  const o = ctx.office, c = parseCursor(cursor), now = o.cursor();
  if (!c) return { t: 'feed', cursor: now, full: snapshot(ctx) };
  // a cursor from the future, or too far behind to be worth a delta (or made up, like "<v>.0"): the snapshot, so a
  // delta never reads the whole history
  const v = o.store.version(), e = o.store.eventSeq();
  if (c.e > e || c.v > v || e - c.e > DELTA_MAX_EVENTS || v - c.v > DELTA_MAX_CHANGES) return { t: 'feed', cursor: now, full: snapshot(ctx) };
  const { sections, parts, oldest } = o.store.changesSince(c.v);
  if (c.v < oldest - 1) return { t: 'feed', cursor: now, full: snapshot(ctx) };
  const evs = o.store.eventsAfterSeq(c.e).filter((e) => FEED_SET.has(e.kind) && told(o.ids, e));
  if (!sections.size && !parts.size && !evs.length) return null;
  const replace: Doc = {}, rooms = o.homes.on() ? parts.get('homes') : undefined;
  for (const s of sections) if ((SECTIONS as readonly string[]).includes(s) && sends(o, s as Section)) replace[s] = section(ctx, s as Section);
  const scores = scoreByEvent(ctx, iso(ctx.now - 30 * DAY));
  const msg: Doc = { t: 'feed', cursor: now };
  if (Object.keys(replace).length) msg.replace = replace;
  if (rooms) msg.patch = { homes: o.homes.doc(ctx.viewer, rooms) };
  if (evs.length) msg.events = evs.slice(-500).map((e) => eventDoc(ctx, e, scores));
  return msg;
}

export function etag(ctx: FeedCtx): string {
  ctx.office.flight.settle(ctx.now);
  return '"' + createHash('sha1').update(`${ctx.viewer.person}|${ctx.viewer.admin}|${ctx.office.cursor()}|${ctx.office.cfg.hash}|${ctx.base}`).digest('hex').slice(0, 24) + '"';
}

/** wait.follow_ups: the asker's later words, oldest first, the last three. */
function followUpsDoc(v: unknown): Doc[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.filter((f) => f && typeof f.text === 'string' && f.text.trim() && Number.isFinite(f.at))
    .slice(-3).map((f) => ({ at: iso(f.at), text: String(f.text).slice(0, 1000) }));
  return out.length ? out : undefined;
}

/** wait.links: where refs go; web addresses only. */
function linksDoc(v: unknown): Doc[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.flatMap((l) => {
    const url = l && typeof l.ref === 'string' && typeof l.url === 'string' ? validUrl(l.url) : undefined;
    return url ? [{ ref: l.ref, url }] : [];
  }).slice(0, 10);
  return out.length ? out : undefined;
}

function validUrl(u: string | undefined): string | undefined {
  if (!u) return undefined;
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? u : undefined; } catch { return undefined; }
}
/** Drops undefined fields (the schemas do not allow nulls in most places). */
export function clean<T extends Record<string, unknown>>(o: T): T {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}
