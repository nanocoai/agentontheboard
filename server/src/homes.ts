// A room of one's own (spec/docs/homes.md): "Everybody gets a container." One buys it with coins, puts furniture in it,
// and everybody of the office may walk in, give it a star and take its furniture as an example (a fork). What there is to
// buy is the catalogue's (config.ts HomesCatalog); what somebody owns is in the inventory, with everything else they own.
//
// People drag their furniture around, and a page sends the whole room each time. So a change says whose room it is
// (store.touch with a ref), and those who have the office open get that one room and not all of them (feed.ts delta).
import type { Office } from './office.ts';
import type { CatalogItem, HomePut, HomeSize, HomeStyle, HomeThing, HomesCatalog } from './config.ts';
import type { Viewer } from './types.ts';
import { clean, featureOn } from './feed.ts';
import { Kits, type Parts } from './kits.ts';
import { iso, ms } from './time.ts';
import { oneLineName } from './one-line.ts';

export const HOME_ACTIONS: readonly string[] = Object.freeze(['buy_home', 'arrange', 'star']);
/** The slot of the furniture in the feed. */
export const ROOM = 'room';
/** The star that the office hears of. */
export const TENTH = 10;

interface Kept { size: string; since: string; at: string; wall: string; floor: string; readme: string; things: HomePut[]; from: string | null }
type No = [code: string, message: string];
type Doc = Record<string, unknown>;
type Row = Record<string, unknown>;

const kept = (r: Row): Kept => ({ size: String(r.size), since: String(r.since), at: String(r.at), wall: String(r.wall), floor: String(r.floor), readme: String(r.readme),
  things: JSON.parse(String(r.things)) as HomePut[], from: r.from_p == null ? null : String(r.from_p) });

export class Homes {
  private readonly o: Office;
  /** What people still put together. */
  readonly kits: Kits;
  constructor(office: Office) { this.o = office; this.kits = new Kits(office); }

  on(): boolean { return featureOn(this.o, 'homes'); }
  private get cat(): HomesCatalog { return this.o.cfg.shop.homes; }
  of(person: string): Kept | null { const r = this.o.store.get('SELECT * FROM homes WHERE person = ?', person); return r ? kept(r) : null; }
  /** The size of a room (one that the catalogue has no more: the smallest). */
  size(id: string | undefined): HomeSize { return this.cat.sizes.find((s) => s.id === id) ?? this.cat.sizes[0]; }
  thing(id: unknown): HomeThing | undefined { return this.cat.things.find((t) => t.id === id && !t.hidden); }
  /** What may stand in a room: its furniture, and what one can own for a desk. */
  private fits(id: unknown): CatalogItem | undefined { return this.thing(id) ?? this.o.cfg.shop.items.find((i) => i.id === id && !i.hidden && (i.place === 'desk' || i.place === 'floor')); }

  /** Whether `me` may move into this size, for how much, or why not. What they paid for a room before counts. */
  price(me: string, id: unknown, level: number): { size: HomeSize; price: number; had: HomeSize | null } | { refused: No } {
    const size = this.cat.sizes.find((s) => s.id === id), mine = this.of(me), had = mine && this.size(mine.size);
    if (!size) return { refused: ['not_found', 'There is no such room.'] };
    if (had && this.cat.sizes.indexOf(size) <= this.cat.sizes.indexOf(had)) return { refused: ['already_owned', had === size ? 'You live there already.' : 'You have a bigger one already.'] };
    if ((size.level_min || 1) > level) return { refused: ['level_too_low', `You need level ${size.level_min}.`] };
    return { size, price: Math.max(0, size.price - Math.max(had?.price ?? 0, this.paid(me))), had };
  }
  /** What somebody has paid for rooms so far. It counts for the next one, also when they left the office and came back, and
   *  have no room any more. (By the range of ids that `buy_home` gives these lines: a page asks for it with every shop.) */
  paid(me: string): number {
    const n = Number(this.o.store.get('SELECT SUM(coins) AS n FROM ledger WHERE id >= ? AND id < ? AND +person = ?', `spend:home:${me}:`, `spend:home:${me};`, me)?.n || 0);
    return Math.max(0, -n);
  }

  /** Moves in, or on to a bigger one with everything that stands there. */
  move(me: string, size: HomeSize, now: number): void {
    const H = this.cat;
    this.o.store.run('INSERT INTO homes (person, size, since, at, wall, floor, readme, things) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(person) DO UPDATE SET size = excluded.size, at = excluded.at',
      me, size.id, iso(now), iso(now), H.walls[0].id, H.floors[0].id, H.readme, JSON.stringify(H.start));
  }

  /** The whole room as it is now. `owns`: whether they have bought it. A new `from` is a fork; without one it stays what it
   *  was. Null: nothing changed. */
  arrange(me: string, home: Doc, level: number, owns: (item: string) => boolean, now: number): { rooms: string[] } | { refused: No } {
    const no = (code: string, message: string): { refused: No } => ({ refused: [code, message] }), was = this.of(me), S = this.o.store;
    if (!was) return no('not_found', 'You have no room yet.');
    const size = this.size(was.size), things = home.things as HomePut[], from = typeof home.from === 'string' ? home.from : was.from;
    // (a wall that is there already may stay, whatever the level is today: a level can go down)
    for (const [what, list, had] of [['wall', this.cat.walls, was.wall], ['floor', this.cat.floors, was.floor]] as Array<[string, HomeStyle[], string]>) {
      const s = list.find((x) => x.id === home[what]);
      if (!s) return no('not_found', `There is no such ${what}.`);
      if (s.id !== had && (s.level_min || 1) > level) return no('level_too_low', `${s.name} needs level ${s.level_min}.`);
    }
    if (things.length > size.things) return no('invalid', `${size.name} holds ${size.things} things.`);
    const seen = new Set<string>();
    for (const [id, x, z] of things) {
      if (x > size.wide * 4 || z > size.deep * 4) return no('invalid', 'That stands outside of the room.');
      if (seen.has(id)) continue;
      seen.add(id);
      const it = this.fits(id);
      if (!it) return no('not_found', 'There is no such thing.');
      // (what stands there already may stay: a thing that was free can become something of the office's own shop)
      if (!it.free && !owns(id) && !was.things.some(([t]) => t === id)) return no('forbidden', `${it.name} is not yours yet.`);
    }
    if (from !== was.from && (from === me || !this.o.ids.people.has(from!) || !this.of(from!))) return no('not_found', 'There is no such room.');
    const readme = oneLineName(home.readme) || this.cat.readme, text = JSON.stringify(things);
    if (readme === was.readme && home.wall === was.wall && home.floor === was.floor && from === was.from && text === JSON.stringify(was.things)) return { rooms: [] };
    S.run('UPDATE homes SET at = ?, wall = ?, floor = ?, readme = ?, things = ?, from_p = ? WHERE person = ?', iso(now), String(home.wall), String(home.floor), readme, text, from, me);
    // a fork counts for whose room it is, and no more for the one from before
    return { rooms: [me, ...(from !== was.from ? [from, was.from].filter((x): x is string => !!x) : [])] };
  }

  /** A star given or taken back; `tenth`: the room has just got the star that the office hears of. */
  star(me: string, person: string, on: boolean, now: number): { rooms: string[]; tenth?: boolean } | { refused: No } {
    const S = this.o.store;
    if (!this.o.ids.people.has(person) || !this.of(person)) return { refused: ['not_found', 'There is no such room.'] };
    if (person === me) return { refused: ['invalid', 'You cannot star your own room.'] };
    const { changes } = on ? S.run('INSERT OR IGNORE INTO home_stars (person, home, at) VALUES (?,?,?)', me, person, iso(now)) : S.run('DELETE FROM home_stars WHERE person = ? AND home = ?', me, person);
    return changes ? { rooms: [person], tenth: on && this.stars(person) === TENTH } : { rooms: [] };
  }
  private stars(person: string): number { return Number(this.o.store.get('SELECT COUNT(*) AS n FROM home_stars WHERE home = ?', person)?.n || 0); }

  /** Nothing of somebody stays (Office.clean): their room with its stars, the stars they gave, and that a room is a fork of
   *  theirs. Returns the rooms of others that have fewer now. */
  forget(person: string): string[] {
    const S = this.o.store, less = S.all('SELECT home AS p FROM home_stars WHERE person = ? UNION SELECT from_p FROM homes WHERE person = ? AND from_p IS NOT NULL', person, person).map((r) => String(r.p));
    S.run('DELETE FROM home_stars WHERE person = ? OR home = ?', person, person);
    S.run('UPDATE homes SET from_p = NULL WHERE from_p = ?', person);
    S.run('DELETE FROM homes WHERE person = ?', person);
    return less;
  }

  /** The feed's rooms, by person; `only`: those of these people (null: they have none any more). */
  doc(viewer: Viewer, only?: ReadonlySet<string>): Doc {
    const S = this.o.store, out: Doc = {}, here = this.o.ids.people, one = (sql: string, p: string): Row | undefined => S.get(sql, p);
    if (only) for (const p of only) { const r = here.has(p) ? one('SELECT * FROM homes WHERE person = ?', p) : undefined; out[p] = r ? this.room(kept(r), this.stars(p), Number(one('SELECT COUNT(*) AS n FROM homes WHERE from_p = ?', p)?.n || 0), !!viewer.person && !!S.get('SELECT 1 FROM home_stars WHERE person = ? AND home = ?', viewer.person, p), this.kits.of(p)) : null; }
    else {
      const count = (sql: string): Map<string, number> => new Map(S.all(sql).map((r) => [String(r.p), Number(r.n)]));
      const stars = count('SELECT home AS p, COUNT(*) AS n FROM home_stars GROUP BY home'), forks = count('SELECT from_p AS p, COUNT(*) AS n FROM homes WHERE from_p IS NOT NULL GROUP BY from_p');
      const mine = new Set(viewer.person ? S.all('SELECT home FROM home_stars WHERE person = ?', viewer.person).map((r) => String(r.home)) : []);
      for (const r of S.all('SELECT * FROM homes ORDER BY since, person')) { const p = String(r.person); if (here.has(p)) out[p] = this.room(kept(r), stars.get(p) || 0, forks.get(p) || 0, mine.has(p), this.kits.of(p)); }
    }
    return out;
  }
  /** What the catalogue has no more is left out: nobody could draw it. */
  private room(h: Kept, stars: number, forks: number, starred: boolean, kits: Parts | undefined): Doc {
    const { walls, floors } = this.cat, style = (list: HomeStyle[], id: string): string => (list.find((s) => s.id === id) ?? list[0]).id;
    return clean({ size: this.size(h.size).id, since: iso(ms(h.since)), at: iso(ms(h.at)), wall: style(walls, h.wall), floor: style(floors, h.floor), readme: h.readme,
      things: h.things.filter(([id]) => this.fits(id)), kits, stars, starred: starred || undefined, forks, from: h.from && this.o.ids.people.has(h.from) ? h.from : undefined });
  }
}
