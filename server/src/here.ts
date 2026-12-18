// Who is here, by their open app: in a world that has no other way to know who was seen, a person whose app is open
// counts as seen now, so they look awake while they are in the world and for the rules' around_minutes after they left
// (spec/docs/model.md, Presence). An office may hear it from a source (a chat, the tool its board is on): then its apps
// say nothing. A club has none, and neither has an office whose sources only say what people did (its own board,
// GitHub), as a hosted office: everyone in it looked asleep, the people who were in it at that moment too. It is only
// being seen: never activity (last_active_at, `working`), and it pays nothing.
//
// Open is a live socket after its hello, whatever window is in front, and seen is when the app was last heard on it:
// the apps send a ping every 25 seconds. So a connection that breaks without a close, and an app that its system puts
// to sleep (a browser's tab in the back, a phone in a pocket), need no rule of their own: nothing is heard any more,
// and the person was last seen then. Reading the feed over HTTP is not being here: a program in the menu bar reads it
// all day (companion/mac).
//
// The live hub (live.ts) knows the sockets and answers open(). What outlives them (a person who left, a restart, a
// hosted world that sleeps) is one row with the time of each person, written when someone comes or leaves and every
// KEEP_MS while people are here, not at each tick.
import type { OfficeConfig } from './config.ts';
import { saysWhoWasSeen } from './connectors/types.ts';
import type { Office } from './office.ts';
import { MINUTE } from './time.ts';

/** The row: {person: ms}. No source's presence is kept under this key (a source's id has no colon); it is one of the
 *  values that keep people by id (person-history.ts). */
const KEY = 'presence:here:seen';
/** How often the times are kept while people are here: what a server that stops without a word still knows. */
const KEEP_MS = 10 * MINUTE;
/** When someone comes or leaves, the times are kept unless they are as new as this: a connection that breaks and comes
 *  back over and over writes once a minute. */
const FRESH_MS = MINUTE;

/** Whether an open app counts as being seen in this world: in every club and classroom (a theme that is not office),
 *  and in an office that has no source, or only ones that are off, that says who was seen (a connector's
 *  saysWhoWasSeen). */
export const seenByApp = (cfg: Pick<OfficeConfig, 'world' | 'sources'>): boolean =>
  cfg.world.theme !== 'office' || !cfg.sources.some((s) => s.enabled !== false && saysWhoWasSeen(s.type));

export class Here {
  private o: Office;
  /** When the app of each person with a live connection was last heard (ms): the live hub sets it. */
  open: () => ReadonlyMap<string, number> = () => new Map();

  constructor(o: Office) { this.o = o; }

  /** Whether an open app counts as being seen in this world, as its config is now. */
  get on(): boolean { return seenByApp(this.o.cfg); }

  private kept(): Record<string, number> { return this.o.store.kv<Record<string, number>>(KEY, {}); }

  /** When each person was last here: now, as far as it was heard, for an open app; as kept for the others. */
  seen(): Map<string, number> {
    const out = new Map<string, number>();
    if (!this.on) return out;
    for (const [p, at] of Object.entries(this.kept())) out.set(p, Number(at) || 0);
    for (const [p, at] of this.open()) out.set(p, Math.max(at, out.get(p) || 0));
    return out;
  }

  /** Someone came, or is about to leave (their socket still open here): keeps the times. */
  moved(): void { this.keep(FRESH_MS); }
  /** At each tick: keeps the times now and then. */
  tick(): void { this.keep(KEEP_MS); }

  /** Keeps the times when one of an open app is newer than the one kept by `least` or more, or when someone left the
   *  world, who goes from the row. */
  private keep(least: number): void {
    if (!this.on) return;
    const kept = this.kept(), people = this.o.ids.people;
    if (Object.keys(kept).every((p) => people.has(p))
      && ![...this.open()].some(([p, at]) => people.has(p) && at - (Number(kept[p]) || 0) >= least)) return;
    this.o.store.setKv(KEY, Object.fromEntries([...this.seen()].filter(([p]) => people.has(p))));
  }
}
