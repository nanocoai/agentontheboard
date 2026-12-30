// The gentle ping (spec/docs/transport.md, Pings): who waits for somebody taps their shoulder, once in two hours for each
// wait. The two of them see it on the wait itself, so whoever was away finds it there. Outside of the office's work hours it
// rings when work begins: nobody is woken up for a review.
import type { Office } from './office.ts';
import { clean, featureOn, waitIdOf } from './feed.ts';
import { HOUR, MINUTE, iso, ms, workCrossing } from './time.ts';
import type { Viewer, WaitRecord } from './types.ts';
import { nameIn } from './one-line.ts';

const KEY = 'pings', SENT = 'pings:sent';
/** One ping in so long for each wait and person. */
export const EVERY = 2 * HOUR;
/** And whatever one waits for: one in so long from the same person to the same person, and so many in a day. */
export const PAIR_EVERY = 10 * MINUTE, PAIR_DAY = 6;
/** by: who pinged; to: whom; at: when it rings, which may be the next morning; rung: they have heard it. */
interface Ping { wait: string; by: string; to: string; at: string; rung?: true }
interface Sent { by: string; to: string; at: string }
type Wait = WaitRecord & { fromIdentity: string | null; toIdentities: string[] };

export class Pings {
  private readonly o: Office;
  constructor(office: Office) { this.o = office; }

  on(): boolean { return featureOn(this.o, 'pings'); }
  private list(): Ping[] { return this.o.store.kv<Ping[]>(KEY, []); }
  /** Keeps the pings of the waits that are still open: an answer ends them. */
  private keep(list: Ping[], open = new Set(this.o.openWaits().map((w) => w.id))): void { this.o.store.setKv(KEY, list.filter((p) => open.has(p.wait))); }
  private asker(w: Wait): string | null { return this.o.ids.resolve(w.fromIdentity, w.source) ?? w.from ?? null; }

  /** Somebody pings a person they wait for (`wait`: its id in the feed). Refused with a code and words. */
  ping(me: string, person: string, wait: string, now: number): { refused: [code: string, message: string] } | { at: string } {
    const o = this.o, { ids } = o, name = (p: string): string => nameIn(ids.firstName(p)), open = o.openWaits();
    const w = open.find((x) => waitIdOf(x.id) === wait);
    if (!w || w.data?.exempt) return { refused: ['not_found', 'That wait is over.'] };
    // what my agent waits for, I wait for
    const from = this.asker(w);
    if (from !== me && ids.payee(from) !== me) return { refused: ['forbidden', 'This is not your wait.'] };
    const to = w.toIdentities.slice(0, o.cfg.rules.waits.max_targets).map((t) => ids.resolve(t, w.source));
    if (!to.some((t) => t === person || ids.payee(t) === person)) return { refused: ['invalid', ids.people.has(person) ? `You do not wait for ${name(person)}.` : 'There is no such person here.'] };
    if (ids.payee(person) === me) return { refused: ['invalid', 'That is you. A coffee helps more than a ping.'] };
    const list = this.list(), last = list.find((p) => p.wait === w.id && p.to === person), ago = last ? now - ms(last.at) : EVERY;
    // (it may have been my agent, or I before my agent)
    const who = (by: string): string => (by === me ? 'You' : ids.payee(by) === me ? `${name(by)}, your agent,` : name(by));
    if (ago < 0) return { refused: ['rate_limited', `${name(person)} is off now and gets ${last!.by === me ? 'your' : `${name(last!.by)}'s`} ping when work begins.`] };
    if (ago < EVERY) { const n = Math.floor(ago / MINUTE); return { refused: ['rate_limited', `${who(last!.by)} pinged ${name(person)} ${n < 1 ? 'just now' : n < 60 ? `${n} minute${n > 1 ? 's' : ''} ago` : 'an hour ago'}. Once in two hours is enough.`] }; }
    // fifty waits are not fifty pings: nobody makes somebody else's page noisy. An agent counts as the person it works for
    const side = (p: string): string => ids.payee(p) ?? p, sent = o.store.kv<Sent[]>(SENT, []).filter((p) => now - ms(p.at) < 24 * HOUR), pair = sent.filter((p) => side(p.by) === side(me) && side(p.to) === side(person)), fresh = pair.find((p) => now - ms(p.at) < PAIR_EVERY);
    if (fresh) return { refused: ['rate_limited', `${who(fresh.by)} just pinged ${name(fresh.to)}. Give the duck a minute.`] };
    if (pair.length >= PAIR_DAY) return { refused: ['rate_limited', `${PAIR_DAY} pings for ${name(person)} in one day are enough. Try a call.`] };
    o.store.setKv(SENT, [...sent, { by: me, to: person, at: iso(now) }].slice(-5000));
    // the next moment of work: now, or the morning
    const next = workCrossing(now, 1, o.cfg.office.work_hours, o.cfg.office.timezone) - 1, at = Number.isFinite(next) && next > now ? next : now;
    this.keep([...list.filter((p) => p !== last), { wait: w.id, by: me, to: person, at: iso(at), ...(at > now ? {} : { rung: true }) }], new Set(open.map((x) => x.id)));
    return { at: iso(at) };
  }

  /** A wait's pings as the feed has them: the one who pings reads them all, the one who is pinged theirs, once it rang. */
  doc(wait: string, v: Viewer): Array<Record<string, unknown>> | undefined {
    const me = v.person, { ids } = this.o;
    if (!me || !v.member || !this.on()) return undefined;
    const mine = this.list().filter((p) => p.wait === wait && ids.people.has(p.by) && ids.people.has(p.to) && (p.by === me || (p.rung && (p.to === me || ids.payee(p.to) === me))));
    return mine.length ? mine.map((p) => clean({ by: p.by, to: p.to, at: p.at })) : undefined;
  }

  /** When the next ping that waits for the morning rings (ms), or null. */
  nextDue(): number | null {
    const l = this.on() ? this.list().filter((p) => !p.rung).map((p) => ms(p.at)) : [];
    return l.length ? Math.min(...l) : null;
  }
  /** Rings what is due by `now`. True when somebody hears one: the feed's waits changed. */
  ring(now: number): boolean {
    const due = this.nextDue();
    if (due === null || due > now) return false;
    this.keep(this.list().map((p) => (!p.rung && ms(p.at) <= now ? { ...p, rung: true } : p)));
    return true;
  }
}
