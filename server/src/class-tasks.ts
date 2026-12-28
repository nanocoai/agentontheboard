// SPDX-License-Identifier: Apache-2.0
// Today's tasks of a class (theme school; spec/docs/model.md, "A class's tasks"). The teacher sets them. A child does one
// away from the screen and says so, and the teacher looks at it: only then there are stars. A star is a point, so it is a
// coin of the child's and a drop in the class's tank too (rules.earn.task_done, world.ts classEarn).
//
// Nothing here has a clock and nobody loses anything. A child's feed has their own part only: who else did what, and who
// has not, stays between that child and the teacher.
//
// Two kinds of values of the store keep it (kv, no table): the teacher's list with what was handed in (KEPT), and each
// child's stars by day (starsKey), for as long as the feed counts them.
import type { Office } from './office.ts';
import type { StoredEvent, Viewer } from './types.ts';
import { clean, featureOn } from './feed.ts';
import { DAY, iso, localDate, ms } from './time.ts';
import { nameIn } from './one-line.ts';

export const TASK_ACTIONS: readonly string[] = Object.freeze(['set_task', 'remove_task', 'send_task', 'check_task']);
export const TASK_LIMITS = { title: 80, text: 200, stars: 3, a_day: 12 } as const;
/** once: open for a week, or until the teacher checked it. daily: new every day. school_days: on the class's days. */
export const REPEATS = ['once', 'daily', 'school_days'] as const;
export type Repeat = (typeof REPEATS)[number];

interface Task { id: string; title: string; icon?: string; stars: number; repeat: Repeat; /** the class's day it is first there */ from: string }
/** What a child handed in: sent waits for the teacher, again came back for one more try, checked gave its stars. */
interface Hand { at: string; state: 'sent' | 'again' | 'checked'; text?: string }
/** hands: by slot, then by person. A task that repeats has a slot for each day, one that does not has one. */
interface Kept { tasks: Task[]; hands: Record<string, Record<string, Hand>> }
interface Stars { total: number; days: Record<string, number> }
type Doc = Record<string, unknown>;

const KEPT = 'school:tasks';
export const starsKey = (person: string): string => 'school:stars:' + person;
/** Days a task that does not repeat stays open; days a slot is kept; days of stars that are kept. */
const OPEN_DAYS = 7, KEEP_DAYS = 14, STAR_DAYS = 70;
const WEEK_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** A day of the calendar and one some days later, as the feed writes them (YYYY-MM-DD). */
const plus = (day: string, n: number): string => iso(ms(day + 'T12:00:00Z') + n * DAY).slice(0, 10);
const weekDay = (day: string): string => WEEK_DAYS[new Date(ms(day + 'T12:00:00Z')).getUTCDay()];
const slotOf = (t: Task, day: string): string => (t.repeat === 'once' ? t.id : `${t.id}@${day}`);

export class ClassTasks {
  private readonly o: Office;
  constructor(office: Office) { this.o = office; }

  on(): boolean { return featureOn(this.o, 'tasks'); }
  day(now: number): string { return localDate(now, this.o.cfg.office.timezone); }
  /** The teacher, and who runs the world with them. */
  teaches(person: string | null, admin: boolean): boolean { return !!person && (admin || person === this.o.cfg.world.teacher); }
  /** The class's children: its people but the teacher. Agents only watch. */
  child(person: string | null): boolean { return !!person && person !== this.o.cfg.world.teacher && this.o.ids.people.get(person)?.kind === 'human'; }

  private kept(): Kept { return this.o.store.kv<Kept>(KEPT, { tasks: [], hands: {} }); }
  private keep(k: Kept, today: string): void {
    const old = plus(today, -KEEP_DAYS);
    // a task that does not repeat goes two weeks after it was set, a day's slot two weeks after its day
    k.tasks = k.tasks.filter((t) => t.repeat !== 'once' || t.from >= old);
    const once = new Set(k.tasks.filter((t) => t.repeat === 'once').map((t) => t.id));
    for (const slot of Object.keys(k.hands)) {
      const day = slot.split('@')[1];
      if (day ? day < old : !once.has(slot)) delete k.hands[slot];
    }
    this.o.store.setKv(KEPT, k);
  }
  private open(t: Task, day: string): boolean {
    if (day < t.from) return false;
    if (t.repeat === 'once') return day < plus(t.from, OPEN_DAYS);
    return t.repeat === 'daily' || (this.o.cfg.office.work_hours.days as readonly string[]).includes(weekDay(day));
  }

  /** The teacher sets a task, or changes one (`task`). What was handed in for it stays. */
  set(r: { task?: unknown; title: string; icon?: string; stars: number; repeat: Repeat }, id: string, now: number): { refused?: [string, string]; task?: { id: string; title: string } } {
    const k = this.kept(), today = this.day(now), is = r.task == null ? null : k.tasks.find((t) => t.id === r.task);
    if (is === undefined) return { refused: ['not_found', 'This task is no longer on the list.'] };
    if (!is && k.tasks.filter((t) => this.open(t, today)).length >= TASK_LIMITS.a_day) return { refused: ['invalid', `A day has room for ${TASK_LIMITS.a_day} tasks. Take one off the list first.`] };
    const t: Task = clean({ id: is?.id ?? id, title: r.title, icon: r.icon || undefined, stars: r.stars, repeat: r.repeat, from: is?.from ?? today });
    // a task that starts or stops to repeat has other slots: what waits in the old ones can still be checked
    if (is) k.tasks[k.tasks.indexOf(is)] = t; else k.tasks.push(t);
    this.keep(k, today);
    return is ? {} : { task: { id: t.id, title: t.title } };
  }

  remove(task: unknown, now: number): boolean {
    const k = this.kept(), i = k.tasks.findIndex((t) => t.id === task);
    if (i < 0) return false;
    const [t] = k.tasks.splice(i, 1);
    for (const slot of Object.keys(k.hands)) if (slot.split('@')[0] === t.id) delete k.hands[slot];
    this.keep(k, this.day(now));
    return true;
  }

  /** A child says that a task of today is done (with a line for the teacher, if they like), or takes it back. */
  send(person: string, task: unknown, done: boolean, text: string, now: number): [string, string] | null {
    const k = this.kept(), today = this.day(now), t = k.tasks.find((x) => x.id === task && this.open(x, today));
    if (!t) return ['not_found', 'This task is not for today.'];
    const slot = slotOf(t, today), mine = k.hands[slot]?.[person];
    if (mine?.state === 'checked') return ['invalid', 'Your teacher has checked this one already.'];
    if (done) (k.hands[slot] ??= {})[person] = clean({ at: iso(now), state: 'sent' as const, text: text || undefined });
    else if (mine?.state === 'sent') delete k.hands[slot][person];
    else return ['invalid', 'There is nothing to take back.'];
    this.keep(k, today);
    return null;
  }

  /** The teacher looks at what a child handed in: its stars, or one more try. */
  check(hand: unknown, ok: boolean, now: number): { refused?: [string, string]; events?: StoredEvent[] } {
    const [slot, person] = String(hand).split('|'), k = this.kept(), h = k.hands[slot]?.[person], t = k.tasks.find((x) => x.id === slot.split('@')[0]);
    if (!h || !t || !this.child(person)) return { refused: ['not_found', 'This is no longer there.'] };
    if (h.state !== 'sent') return { refused: ['invalid', h.state === 'checked' ? 'You have checked this already.' : 'It waits for one more try.'] };
    k.hands[slot][person] = ok ? { at: h.at, state: 'checked' } : { at: h.at, state: 'again' };
    this.keep(k, this.day(now));
    if (!ok) return {};
    const day = slot.split('@')[1] ?? this.day(ms(h.at)), s = this.o.store.kv<Stars>(starsKey(person), { total: 0, days: {} }), old = plus(day, -STAR_DAYS);
    s.total += t.stars; s.days[day] = (s.days[day] || 0) + t.stars;
    for (const d of Object.keys(s.days)) if (d < old) delete s.days[d];
    this.o.store.setKv(starsKey(person), s);
    // the rules pay for this event, once (its key is the task and the child): the star is a point like all others
    const e = this.o.gameEvent({
      id: `task:${slot}:${person}`, kind: 'task_done', at: iso(now), actor: person, subject: { kind: 'task', ref: t.id, title: t.title },
      data: { task: slot, stars: t.stars }, text: `${nameIn(this.o.ids.firstName(person))} did it: ${nameIn(t.title)}`,
    });
    if (e) this.o.engine.scoreEvents([e], now);
    return { events: e ? [e] : [] };
  }

  /** A child's stars: of today, of the last seven days, all, and the days in a row (a day off does not end the row, and
   *  today does not either while it is not over). */
  stars(person: string, now: number): { today: number; week: number; streak: number; total: number } {
    const s = this.o.store.kv<Stars>(starsKey(person), { total: 0, days: {} }), today = this.day(now), off = (d: string): boolean => !(this.o.cfg.office.work_hours.days as readonly string[]).includes(weekDay(d));
    let week = 0, streak = 0;
    for (let i = 0; i < 7; i++) week += s.days[plus(today, -i)] || 0;
    for (let i = 0; i < STAR_DAYS; i++) { const d = plus(today, -i); if (s.days[d]) streak++; else if (i && !off(d)) break; }
    return { today: s.days[today] || 0, week, streak, total: s.total };
  }
  /** The whole class's stars, of today and of the last seven days: a sum, never by child. */
  classStars(now: number): { today: number; week: number } {
    const out = { today: 0, week: 0 };
    for (const p of this.o.cfg.people) if (this.child(p.id)) { const s = this.stars(p.id, now); out.today += s.today; out.week += s.week; }
    return out;
  }

  /** The feed's section for one viewer: the teacher sees every hand, a child only their own. */
  doc(v: Viewer, now: number): Doc {
    const k = this.kept(), today = this.day(now), all = v.member && this.teaches(v.person, v.admin), here = (p: string): boolean => this.child(p);
    const list = k.tasks.filter((t) => this.open(t, today)).flatMap((t) => {
      const hands = Object.entries(k.hands[slotOf(t, today)] || {}).filter(([p]) => here(p) && (all || (v.member && p === v.person)));
      // a task that does not repeat is done with once it was checked on an earlier day
      const past = (h: Hand): boolean => t.repeat === 'once' && h.state === 'checked' && this.day(ms(h.at)) < today;
      if (!all && hands.some(([, h]) => past(h))) return [];
      const of = (state: Hand['state']): string[] => hands.filter(([, h]) => h.state === state).map(([p]) => p), again = of('again');
      return [clean({ id: t.id, title: t.title, icon: t.icon, stars: t.stars, repeat: t.repeat, checked: of('checked'), sent: of('sent'), again: again.length ? again : undefined })];
    });
    const waiting = !all ? undefined : Object.entries(k.hands).flatMap(([slot, by]) => {
      const t = k.tasks.find((x) => x.id === slot.split('@')[0]);
      return !t ? [] : Object.entries(by).filter(([p, h]) => h.state === 'sent' && here(p)).map(([p, h]) => clean({ id: `${slot}|${p}`, task: t.id, title: t.title, icon: t.icon, stars: t.stars, person: p, at: h.at, text: h.text }));
    }).sort((a, b) => (String(a.at) < String(b.at) ? -1 : 1));
    return clean({ date: today, today: list, waiting });
  }

  /** Whether a new day of the class began since the class's people last heard: it brings new tasks without anybody doing
   *  anything. (Kept in the store: a world that slept over midnight still notices.) */
  moved(now: number): boolean {
    if (!this.on()) return false;
    const day = this.day(now), was = this.o.store.kv<string>('tick:day', '');
    if (day !== was) this.o.store.setKv('tick:day', day);
    return !!was && was !== day;
  }
}
