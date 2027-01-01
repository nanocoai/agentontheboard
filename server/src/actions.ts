// Actions (spec/v0/actions.schema.json): the viewer asks, the server checks and applies once (by id), and answers
// with a result. Refusals are results too (ok: false) with a code and a plain-language message.
import type { Office } from './office.ts';
import { SPEC, schemaErrors, type CatalogItem } from './config.ts';
import type { Section } from './store.ts';
import type { StoredEvent, Viewer } from './types.ts';
import { DAY, HOUR, MINUTE, iso, ms, localDate } from './time.ts';
import { levelOf } from './rules/balances.ts';
import { featureOn, ACTIONS_BY_FEATURE, SPEND_ACTIONS, waitIdOf, seasonOpen, asksLeft } from './feed.ts';
import { answerWhy } from './rules/why.ts';
import { log, errMsg } from './log.ts';
import { text as postText } from './board/board.ts';
import { nameIn, sentenceLineText } from './one-line.ts';
import { friendlyGame } from './shop-themes.ts';
import { settleChallenge } from './challenges.ts';
import { DIP_PRICES, SQUISHY_COUNT, SQUISHY_PRICE, shelfFor, shelfKey, unseal } from './squishies.ts';
import { TASK_LIMITS, type Repeat } from './class-tasks.ts';
import { HOME_ACTIONS, TENTH } from './homes.ts';
import { deskSlot, forDesk, hand, paidBy, viaOf } from './agent-desks.ts';

type Req = Record<string, unknown> & { spec: string; id: string; type: string };
export interface ActionResult { spec: string; id: string; ok: boolean; duplicate?: boolean; error?: { code: string; message?: string }; coins?: number; cursor?: string }
export const REPLY_TEXT = { yes: '👍 Yes, go ahead.', no: '👎 Not now.' };

class Refuse extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}
/** A refusal, said as a sentence on one line (one-line.ts sentenceLineText): a name in it is isolated (nameIn). */
const refuse = (code: string, message: string): never => { throw new Refuse(code, sentenceLineText(message)); };

/** The slot that an item is worn in. A racket (gear with `play`) has the slot `racket`. The feed's catalogue does not say
 *  so: apps from before the clubs' page would offer to "use" one, and their own padel takes the best one somebody owns. */
const wornIn = (it: CatalogItem): string | undefined => it.slot ?? (it.play ? 'racket' : undefined);

/** `rooms`: whose rooms of their own changed (Office.changed). */
interface Done { sections: Section[]; events?: StoredEvent[]; coinsChanged?: boolean; rooms?: string[] }

export function validateRequest(req: unknown): string[] {
  if (!req || typeof req !== 'object' || !('type' in req) || 'ok' in req) return ['not an action request'];
  return schemaErrors('actions', req);
}

export class Actions {
  private o: Office;
  private lastClap = new Map<string, number>();
  private replyTimes = new Map<string, number[]>();
  /** When the old answers to `arrange` were last removed. */
  private forgotAt = 0;
  /** Actions being applied right now (a reply waits for its source), by id: a retry meanwhile gets the same result. */
  private running = new Map<string, { person: string | null; result: Promise<ActionResult> }>();
  constructor(office: Office) { this.o = office; }

  async apply(viewer: Viewer, req: Req): Promise<ActionResult> {
    const base = { spec: SPEC, id: String(req?.id ?? '') };
    const errs = validateRequest(req);
    if (errs.length) {
      return { ...base, ok: false, error: { code: 'invalid', message: 'The request is not valid: ' + errs.slice(0, 2).join('; ') } };
    }
    const used = { ...base, ok: false, error: { code: 'invalid', message: 'This action id was already used.' } };
    const running = this.running.get(base.id);
    if (running) {
      if (running.person !== viewer.person) return used;
      const first = await running.result;
      return retryable(first) ? first : { ...first, duplicate: true };
    }
    const prev = this.o.store.actionResult(base.id);
    if (prev) {
      if (prev.person !== viewer.person) return used;
      return { ...(prev.result as unknown as ActionResult), duplicate: true };
    }
    const result = this.run(viewer, req, base);
    this.running.set(base.id, { person: viewer.person, result });
    try { return await result; } finally { this.running.delete(base.id); }
  }

  private async run(viewer: Viewer, req: Req, base: { spec: string; id: string }): Promise<ActionResult> {
    if (!viewer.person || !viewer.member) return { ...base, ok: false, error: { code: 'forbidden', message: 'Sign in as a member of this office to do that.' } };
    const feature = Object.entries(ACTIONS_BY_FEATURE).find(([, list]) => list.includes(req.type))?.[0];
    if (feature && !featureOn(this.o, feature)) return { ...base, ok: false, error: { code: 'forbidden', message: 'This office turned that off.' } };
    if (!this.o.ids.people.has(viewer.person)) return { ...base, ok: false, error: { code: 'forbidden', message: 'You are not in this office.' } };
    if (SPEND_ACTIONS.has(req.type) && this.isAgent(viewer.person)) return { ...base, ok: false, error: { code: 'forbidden', message: 'Agents watch the office; only people spend coins.' } };
    if (req.type === 'give' && this.isAgent(viewer.person)) return { ...base, ok: false, error: { code: 'forbidden', message: 'Agents watch the office; only people give things away.' } };
    if (HOME_ACTIONS.includes(req.type) && this.isAgent(viewer.person)) return { ...base, ok: false, error: { code: 'forbidden', message: 'Agents watch the office; only people have rooms of their own.' } };
    if (req.type === 'launch' && this.isAgent(viewer.person)) return { ...base, ok: false, error: { code: 'forbidden', message: this.o.cfg.world.theme === 'office' ? 'Agents fill the bar; only people press Build.' : 'Agents watch the office; only people fly.' } };
    const person = viewer.person;
    /** The result of an applied action, with its feed change, kept under its id. */
    const finish = (done: Done): ActionResult => {
      const r: ActionResult = { ...base, ok: true };
      if (done.coinsChanged) r.coins = this.coinsOf(person);
      this.o.changed(done.sections, done.events || [], done.rooms);
      r.cursor = this.o.cursor();
      this.o.store.putAction(base.id, person, req.type, iso(this.o.now()), redactReq(req), r);
      return r;
    };
    try {
      // a flight whose time came is gone before the next one is pressed (on its own: a refusal undoes nothing of it)
      if (req.type === 'launch') this.o.flight.settle();
      // a reply's effect is a post in another system, which no transaction here can undo: its result is kept after
      // the post (two calls with one id at once still post once: see `running`)
      if (req.type === 'reply') { const done = await this.reply(person, req); return this.o.store.tx(() => finish(done)); }
      // every other action commits with its stored result: no crash or error can leave an applied action without
      // the result that makes a retry with the same id answer `duplicate` instead of applying it again
      return this.o.store.tx(() => finish(this.applySync(person, req, viewer.admin)));
    } catch (e) {
      let result: ActionResult;
      if (e instanceof Refuse) result = { ...base, ok: false, error: { code: e.code, message: e.message } };
      else { log.error('action failed', { id: base.id, type: req.type, error: errMsg(e) }); result = { ...base, ok: false, error: { code: 'server_error', message: 'Something went wrong on the server.' } }; }
      result.cursor = this.o.cursor();
      // rate limits and server errors may be retried with the same id; other refusals are final (nothing was applied)
      if (!retryable(result)) this.o.store.putAction(base.id, person, req.type, iso(this.o.now()), redactReq(req), result);
      return result;
    }
  }

  private coinsOf(p: string): number { return this.o.balances().get(p)?.coins ?? 0; }
  private xpOf(p: string): number { return this.o.balances().get(p)?.xp ?? 0; }
  private levelOf(p: string): number { return levelOf(this.o.cfg, this.xpOf(p)).n; }
  private owns(p: string, item: string): boolean { return !!this.o.store.get('SELECT 1 FROM inventory WHERE person = ? AND item = ?', p, item); }
  private item(id: unknown): CatalogItem {
    const it = this.o.cfg.shop.items.find((x) => x.id === id && !x.hidden);
    return it || refuse('not_found', 'There is no such item.');
  }
  private need(p: string, coins: number): void { if (this.coinsOf(p) < coins) refuse('not_enough_coins', `You need ${coins} coins.`); }
  private player(id: unknown): string {
    const p = String(id || '');
    if (!this.o.ids.people.has(p) || !this.o.ids.isPlayer(p)) refuse('not_found', 'There is no such person here.');
    return p;
  }
  /** A person's first name as a sentence says it: isolated (one-line.ts nameIn), so a name in another direction keeps
   *  the sentence's order (the score after a Hebrew loser's name still reads "6–4", never "4–6"). */
  private name(p: string): string { return nameIn(this.o.ids.firstName(p)); }
  /** Agents watch the office: they earn and lose coins by the rules, but never spend them (or bet them). */
  private isAgent(p: string): boolean { return this.o.cfg.people.find((x) => x.id === p)?.kind === 'agent'; }
  /** Whose desk it is about (agent-desks.ts): mine, or with `for` the one of an agent of mine, for a thing that goes there. */
  private deskOf(me: string, who: unknown, it?: CatalogItem): string {
    if (who === undefined || who === me) return me;
    const id = String(who), a = this.o.ids.people.get(id);
    if (!a || this.o.cfg.world.theme !== 'office') return refuse('not_found', 'There is no such agent here.');
    if (a.kind !== 'agent' || a.owner !== me) refuse('forbidden', `You build your own desk and those of your agents, not ${this.name(id)}'s.`);
    if (it && !forDesk(it)) refuse('invalid', 'An agent only needs things for its desk.');
    return id;
  }
  /** Refuses a thing that has no room any more at p's desk (or on p's part of the shelf). me: who asks. */
  private hasRoom(p: string, it: CatalogItem, me: string): void {
    const D = this.o.cfg.shop.desk, mine = p === me, have = this.standing(p, it.place!).length;
    if (it.place === 'desk' && have >= this.spots(p)) refuse('invalid', `${mine ? 'Your' : `${this.name(p)}'s`} desk is full.`);
    if (it.place === 'floor' && have >= D.floor_spots) refuse('invalid', `There is no more floor space at ${mine ? 'your' : `${this.name(p)}'s`} desk.`);
    if (it.place === 'shelf' && have >= (D.shelf_spots ?? 3)) refuse('invalid', 'Your part of the trophy shelf is full.');
  }
  /** How many things stand on p's desk at most: more on a big one. */
  private spots(p: string): number { const D = this.o.cfg.shop.desk; return D.big_desks.some((b) => this.owns(p, b)) ? D.big_spots : D.spots; }
  /** What p shows on the desk, beside it or on the shelf: what came first, first. */
  private standing(p: string, place: string): string[] {
    return this.o.store.all('SELECT item FROM shown WHERE person = ? ORDER BY pos, rowid', p).map((x) => String(x.item)).filter((id) => this.o.cfg.shop.items.find((i) => i.id === id)?.place === place);
  }
  private putDown(p: string, item: string): void {
    const S = this.o.store;
    S.run('INSERT INTO shown (person, item, pos) VALUES (?,?,?)', p, item, Number(S.get('SELECT COUNT(*) AS n FROM shown WHERE person = ?', p)?.n || 0));
  }
  private putOn(p: string, slot: string, item: string): void {
    this.o.store.run('INSERT INTO worn (person, slot, item) VALUES (?,?,?) ON CONFLICT(person, slot) DO UPDATE SET item = excluded.item', p, slot, item);
  }
  private gameEvent(kind: string, actor: string, id: string, text: string, extra: Record<string, unknown> = {}): StoredEvent[] {
    const e = this.o.gameEvent({ id, kind, at: iso(this.o.now()), actor, text, ...extra });
    return e ? [e] : [];
  }

  private applySync(me: string, r: Req, admin = false): Done {
    const o = this.o, now = o.now(), cfg = o.cfg, S = o.store;
    switch (r.type) {
      case 'practice':
      case 'play_now': {
        // the world's team matches (spec/docs/matches.md)
        // an admin as the feed's viewer.can says (office.yaml's admins, or the sign-in's admin claim)
        if (r.type === 'play_now' && !admin) refuse('forbidden', 'Only an admin can start a match.');
        const no = r.type === 'practice' ? o.worldMatches.practice(me, r.level, now) : o.worldMatches.playNow(me, now);
        if (no) refuse(no.code, no.message);
        return { sections: ['matches'] };
      }
      case 'buy_squishy':
      case 'open_squishy': {
        if (cfg.world.theme !== 'school' || this.isAgent(me)) refuse('forbidden', 'Only classroom members collect squishies.');
        const shelf = shelfFor(S, me);
        // Verify the position on both actions, even if two devices send different request ids.
        const pack = shelf.owned.length + 1;
        if (pack > SQUISHY_COUNT) refuse('sold_out', 'Your collection is complete.');
        if (r.pack !== pack) refuse('invalid', 'Your collection changed. Check your shelf.');
        if (r.type === 'buy_squishy') {
          if (shelf.sealed) refuse('already_owned', 'You already have an unopened pack.');
          this.need(me, SQUISHY_PRICE);
          if (!S.appendLedger({ id: `spend:squishy:${me}:${pack}`, person: me, at: iso(now), rule: 'buy_squishy',
            kind: 'spend', xp: 0, coins: -SQUISHY_PRICE, text: 'Bought a squishy pack', group_key: null, meta: { pack } }))
            refuse('already_owned', 'This pack is already paid for.');
          shelf.sealed = true;
          S.setKv(shelfKey(me), shelf);
          return { sections: ['shop', 'scores'], coinsChanged: true };
        }
        if (!shelf.sealed) refuse('invalid', 'Buy a pack before opening one.');
        unseal(shelf);
        S.setKv(shelfKey(me), shelf);
        return { sections: ['shop'] };
      }
      case 'dip_squishy': {
        if (cfg.world.theme !== 'school' || this.isAgent(me)) refuse('forbidden', 'Only classroom members collect squishies.');
        const shelf = shelfFor(S, me), toy = Number(r.toy), had = shelf.dips?.[toy] ?? 0, step = Number(r.step);
        if (!shelf.owned.includes(toy)) refuse('not_found', 'This squishy is not on your shelf.');
        if (had >= DIP_PRICES.length) refuse('sold_out', 'This squishy has every look already.');
        // the step is said too: a tap that comes late never buys the one after it
        if (step !== had + 1) refuse('invalid', 'This squishy changed. Check your shelf.');
        const price = DIP_PRICES[had];
        this.need(me, price);
        if (!S.appendLedger({ id: `spend:dip:${me}:${toy}:${step}`, person: me, at: iso(now), rule: 'dip_squishy',
          kind: 'spend', xp: 0, coins: -price, text: 'A new look for a squishy', group_key: null, meta: { toy, step } }))
          refuse('already_owned', 'This look is already paid for.');
        S.setKv(shelfKey(me), { ...shelf, dips: { ...shelf.dips, [toy]: step } });
        return { sections: ['shop', 'scores'], coinsChanged: true };
      }
      case 'set_task': case 'remove_task': case 'check_task': {
        // a class's tasks (class-tasks.ts): the teacher's side
        if (!o.tasks.teaches(me, admin)) refuse('forbidden', 'Only the teacher does this.');
        if (r.type === 'remove_task') { if (!o.tasks.remove(r.task, now)) refuse('not_found', 'This task is no longer on the list.'); return { sections: ['tasks'] }; }
        if (r.type === 'check_task') {
          const done = o.tasks.check(r.hand, r.done === true, now);
          if (done.refused) refuse(...done.refused);
          return r.done === true ? { sections: ['tasks', 'scores', 'team'], events: done.events } : { sections: ['tasks'] };
        }
        const title = postText(r.title).replace(/\s+/g, ' ').trim();
        if (!title || title.length > TASK_LIMITS.title) refuse('invalid', `Write 1 to ${TASK_LIMITS.title} characters.`);
        const icon = typeof r.icon === 'string' && /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200d\ufe0f\p{Emoji_Modifier}]*$/u.test(r.icon) ? r.icon : undefined;
        const set = o.tasks.set({ task: r.task, title, icon, stars: Number(r.stars ?? 1), repeat: (r.repeat ?? 'once') as Repeat }, 't_' + String(r.id).replace(/[^\w-]/g, '').slice(0, 40), now);
        if (set.refused) refuse(...set.refused);
        return { sections: ['tasks'], events: set.task ? this.gameEvent('task_created', me, `task:${set.task.id}`, `${this.name(me)} set a task: ${nameIn(title)}`, { subject: { kind: 'task', ref: set.task.id, title } }) : [] };
      }
      case 'send_task': {
        if (!o.tasks.child(me)) refuse('forbidden', 'Only the children of the class hand in tasks.');
        const text = postText(r.text ?? '').replace(/\s+/g, ' ').trim();
        if (text.length > TASK_LIMITS.text) refuse('invalid', `Write at most ${TASK_LIMITS.text} characters.`);
        const no = o.tasks.send(me, r.task, r.done !== false, text, now);
        if (no) refuse(...no);
        return { sections: ['tasks'] };
      }
      case 'buy': {
        // furniture for a room of one's own is bought like everything else; nobody hears of every chair
        const thing = o.homes.on() ? o.homes.thing(r.item) : undefined, it = thing ?? this.item(r.item);
        const to = this.deskOf(me, r.for, it), mine = to === me;
        if (it.free || this.owns(to, it.id)) refuse('already_owned', mine ? 'You already have this.' : `${this.name(to)} already has this.`);
        if (it.only_for && !it.only_for.includes(me)) refuse('forbidden', `Only ${it.only_for.map((p) => this.name(p)).join(', ')} can buy this.`);
        if (it.requires && it.requires.some((x) => !this.owns(me, x))) refuse('locked', 'You need another item first.');
        if ((it.level_min || 1) > this.levelOf(me)) refuse('level_too_low', `You need level ${it.level_min}.`);
        if (!mine && it.place) this.hasRoom(to, it, me);
        this.need(me, it.price);
        // something big comes in parts (kits.ts): how many, by today's rules
        const parts = thing && o.homes.kits.parts(thing);
        // (somebody who buys a thing a second time, for an agent or because the first one is an agent's now, pays for it again)
        const key = `buy:${me}:${it.id}`, once = mine && !S.hasLedger(`spend:${key}`) ? key : `${key}:${r.id}`;
        S.run('INSERT INTO inventory (person, item, at, paid, via) VALUES (?,?,?,?,?)', to, it.id, iso(now), it.price, mine ? 'shop' : viaOf('shop', me));
        S.appendLedger({ id: `spend:${once}`, person: me, at: iso(now), rule: 'buy', kind: 'spend', xp: 0, coins: -it.price, text: `Bought ${nameIn(it.name)}${mine ? '' : ` for ${this.name(to)}`}`, group_key: null, meta: { item: it.id, ...(parts ? { parts } : {}) } });
        if (thing) return { sections: ['shop', 'scores'], coinsChanged: true };
        const slot = wornIn(it);
        if (slot && (!mine || it.auto_wear || !S.get('SELECT 1 FROM worn WHERE person = ? AND slot = ?', me, slot))) this.putOn(to, slot, it.id);
        if (!mine && it.place) this.putDown(to, it.id);
        return { sections: ['shop', 'scores', 'people'], events: this.gameEvent('purchase', me, once, `${this.name(me)} bought ${nameIn(it.name)}${mine ? '' : ` for ${this.name(to)}`}`, { subject: { kind: 'other', ref: it.id, title: it.name }, ...(mine ? {} : { targets: [to] }) }), coinsChanged: true };
      }
      case 'give': {
        // a thing of mine for the desk of an agent of mine, or (back) mine again: one row that moves (agent-desks.ts)
        const it = this.item(r.item), agent = this.deskOf(me, r.for, it), back = r.back === true, from = back ? agent : me, to = back ? me : agent;
        if (agent === me) refuse('invalid', 'Things go to an agent of yours, or back to you.');
        const row = S.get('SELECT via FROM inventory WHERE person = ? AND item = ?', from, it.id) ?? refuse('forbidden', back ? `${this.name(agent)} does not have this.` : 'You do not own this item.');
        const paid = paidBy(row.via);
        if (back && paid?.payer !== me) refuse('forbidden', `This is ${this.name(agent)}'s own.`);
        if (this.owns(to, it.id)) refuse('already_owned', back ? 'You have another one already.' : `${this.name(agent)} already has this.`);
        if (!back && it.place) this.hasRoom(agent, it, me);
        hand(S, it.id, from, to, back ? paid!.was : viaOf(String(row.via), me));
        // the agent uses it at once; what comes back is put away. And without a big desk there is less room: what came last is put away too
        if (!back && it.place) this.putDown(agent, it.id); else if (!back) this.putOn(agent, it.slot!, it.id);
        for (const id of this.standing(from, 'desk').slice(this.spots(from))) S.run('DELETE FROM shown WHERE person = ? AND item = ?', from, id);
        return { sections: ['shop', 'people'] };
      }
      case 'buy_home': {
        const deal = o.homes.price(me, r.size, this.levelOf(me));
        if ('refused' in deal) return refuse(...deal.refused);
        const { size, price, had } = deal;
        this.need(me, price);
        o.homes.move(me, size, now);
        S.appendLedger({ id: `spend:home:${me}:${size.id}`, person: me, at: iso(now), rule: 'buy_home', kind: 'spend', xp: 0, coins: -price, text: size.name, group_key: null, meta: { size: size.id } });
        return { sections: ['scores'], rooms: [me], coinsChanged: true, events: this.gameEvent('home', me, `home:${me}:${size.id}`, `${this.name(me)} ${had ? 'scaled up to' : 'moved into'} ${nameIn(size.name)}`, { subject: { kind: 'other', ref: size.id, title: size.name } }) };
      }
      case 'arrange': {
        const done = o.homes.arrange(me, r.home as Record<string, unknown>, this.levelOf(me), (item) => this.owns(me, item), now);
        if ('refused' in done) return refuse(...done.refused);
        // a room comes again and again while somebody furnishes it: an answer of an hour ago is asked for by nobody
        if (now - this.forgotAt >= HOUR) { this.forgotAt = now; S.run("DELETE FROM actions WHERE type = 'arrange' AND at <= ?", iso(now - HOUR)); }
        return { sections: [], rooms: done.rooms };
      }
      case 'star': {
        const to = String(r.person), done = o.homes.star(me, to, r.on === true, now);
        if ('refused' in done) return refuse(...done.refused);
        // the tenth star is news, once: whoever takes one back and gives it again tells nobody
        return { sections: [], rooms: done.rooms, events: done.tenth ? this.gameEvent('home', to, `home:${to}:stars`, `${this.name(to)}'s room has ${TENTH} stars`, { subject: { kind: 'other', ref: 'stars' } }) : [] };
      }
      case 'look': {
        const p = String(r.person ?? me);
        if (!o.ids.people.has(p)) refuse('not_found', 'There is no such person here.');
        if (!o.looks.may(me, admin, p)) refuse('forbidden', `Only ${o.ids.people.get(p)?.owner ? 'the owner of ' : ''}${this.name(p)} or an admin can change this look.`);
        const look = r.look === null ? null : o.looks.read(r.look);
        if (look && 'refused' in look) return refuse(...look.refused);
        const done = o.looks.put(p, look, me, now);
        if (typeof done === 'object') return refuse(...done.refused);
        return { sections: done ? ['people'] : [] };
      }
      case 'wear': {
        const it = this.item(r.item), slot = wornIn(it), who = this.deskOf(me, r.for, it);
        // an app from before the trophy shelf offers "Use it" for a trophy (the feed's slot is its place): nothing to do
        if (!slot && it.place === 'shelf') return { sections: [] };
        if (!slot) refuse('invalid', 'This item is not worn.');
        if (r.slot && r.slot !== slot) refuse('invalid', `This item goes in the ${slot} slot.`);
        if (!it.free && !this.owns(who, it.id)) refuse('forbidden', who === me ? 'You do not own this item.' : `${this.name(who)} does not have this.`);
        this.putOn(who, slot!, it.id);
        return { sections: ['shop', 'people'] };
      }
      case 'unwear': {
        const who = this.deskOf(me, r.for);
        if (who !== me && !deskSlot(r.slot)) refuse('invalid', 'An agent only needs things for its desk.');
        S.run('DELETE FROM worn WHERE person = ? AND slot = ?', who, String(r.slot));
        return { sections: ['shop', 'people'] };
      }
      case 'show': {
        const it = this.item(r.item), who = this.deskOf(me, r.for, it);
        if (it.place !== 'desk' && it.place !== 'floor' && it.place !== 'shelf') refuse('invalid', 'This item does not go on a desk.');
        if (!this.owns(who, it.id)) refuse('forbidden', who === me ? 'You do not own this item.' : `${this.name(who)} does not have this.`);
        if (S.get('SELECT 1 FROM shown WHERE person = ? AND item = ?', who, it.id)) return { sections: [] };
        this.hasRoom(who, it, me);
        this.putDown(who, it.id);
        return { sections: ['shop'] };
      }
      case 'hide': {
        S.run('DELETE FROM shown WHERE person = ? AND item = ?', this.deskOf(me, r.for), String(r.item));
        return { sections: ['shop'] };
      }
      case 'donate': {
        const u = cfg.shop.upgrades.find((x) => x.id === r.upgrade) || refuse('not_found', 'There is no such upgrade.');
        const row = S.get('SELECT funded, done_at FROM upgrades WHERE id = ?', u.id);
        const funded = Number(row?.funded || 0);
        if (row?.done_at || funded >= u.goal) refuse('invalid', 'This upgrade is already done.');
        const amt = Math.min(Number(r.coins), u.goal - funded);
        if (!(amt >= 1)) refuse('invalid', 'Give at least 1 coin.');
        this.need(me, amt);
        const total = funded + amt;
        S.run('INSERT INTO upgrades (id, funded, done_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET funded = excluded.funded, done_at = excluded.done_at', u.id, total, total >= u.goal ? iso(now) : null);
        S.appendLedger({ id: `spend:donate:${r.id}`, person: me, at: iso(now), rule: 'donate', kind: 'spend', xp: 0, coins: -amt, text: `Gave ${amt} to ${nameIn(u.name || u.id)}`, group_key: null, meta: { upgrade: u.id } });
        return { sections: ['shop', 'scores'], events: this.gameEvent('donation', me, `donate:${r.id}`, total >= u.goal ? `${this.name(me)} gave ${amt} coins and unlocked ${nameIn(u.name || u.id)} for the office!` : `${this.name(me)} gave ${amt} coins to ${nameIn(u.name || u.id)}`, { subject: { kind: 'other', ref: u.id, title: u.name || u.id } }), coinsChanged: true };
      }
      case 'rent_room': {
        const R = cfg.shop.rooms;
        if (!R.list.length) refuse('not_found', 'There are no focus rooms here.');   // a world that is not an office
        const days = Number(r.days || 1);
        if (!Number.isInteger(days) || days < 1 || days > R.max_days_ahead) refuse('invalid', `Book 1 to ${R.max_days_ahead} days.`);
        const want = String(r.room);
        const mine = S.get('SELECT * FROM rooms WHERE holder = ?', me);
        if (mine && Number(mine.permanent)) refuse('invalid', 'You have a room for good.');
        const room = (want === 'any' ? (mine ? R.list.find((x) => x.id === String(mine.room)) : R.list.find((x) => !S.get('SELECT 1 FROM rooms WHERE room = ?', x.id))) : R.list.find((x) => x.id === want)) || refuse(want === 'any' ? 'room_taken' : 'not_found', want === 'any' ? 'No room is free.' : 'There is no such room.');
        if ((room.level_min || 1) > this.levelOf(me)) refuse('level_too_low', `Rooms open at level ${room.level_min}.`);
        const held = S.get('SELECT * FROM rooms WHERE room = ?', room.id);
        if (held && String(held.holder) !== me) refuse('room_taken', 'Someone holds this room.');
        // while a collector waits, the next room that frees up is theirs: no new rent and no longer rent
        if (S.kv<string[]>('rooms:queue', []).length) refuse('room_taken', 'A collector waits for a free room.');
        if (mine && String(mine.room) !== room.id) refuse('invalid', 'You already hold another room.');
        const start = held ? Math.max(now, ms(String(held.until))) : now;
        const until = start + days * DAY;
        if (until - now > R.max_days_ahead * DAY + MINUTE) refuse('invalid', `You can book at most ${R.max_days_ahead} days ahead.`);
        const price = room.price_per_day * days;
        this.need(me, price);
        S.run('INSERT INTO rooms (room, holder, from_at, until, permanent) VALUES (?,?,?,?,0) ON CONFLICT(room) DO UPDATE SET until = excluded.until', room.id, me, iso(now), iso(until));
        S.appendLedger({ id: `spend:rent:${r.id}`, person: me, at: iso(now), rule: 'rent_room', kind: 'spend', xp: 0, coins: -price, text: `Focus room for ${days} day${days > 1 ? 's' : ''}`, group_key: null, meta: { room: room.id, days } });
        return { sections: ['rooms', 'scores'], events: this.gameEvent('room_rented', me, `rent:${r.id}`, `${this.name(me)} booked a focus room`, { subject: { kind: 'other', ref: room.id } }), coinsChanged: true };
      }
      case 'hello': {
        const H = cfg.shop.hello;
        const to = this.player(r.person);
        if (to === me) refuse('invalid', 'Say hello to someone else.');
        const joined = o.engine.joinedAt(to, now);
        const newUntil = cfg.people.find((p) => p.id === to)?.new_until;
        if (now > (newUntil ? ms(newUntil) : joined + H.new_days * DAY)) refuse('invalid', `${this.name(to)} is not new any more.`);
        const amt = Number(r.coins ?? 0);
        if (!Number.isInteger(amt) || amt < 0 || amt > H.max_coins) refuse('invalid', `Give 0 to ${H.max_coins} coins.`);
        if (S.hasLedger(`hello:${me}>${to}`)) refuse('invalid', `You already said hello to ${this.name(to)}.`);
        if (amt) this.need(me, amt);
        S.appendLedger({ id: `hello:${me}>${to}`, person: me, at: iso(now), rule: 'hello_given', kind: 'spend', xp: 0, coins: -amt, text: `Said hello to ${this.name(to)}`, group_key: null, meta: { to } });
        // the gift names the hello event, so the feed puts the newcomer's coins on it (clients fly them over)
        S.appendLedger({ id: `hello:${me}>${to}:gift`, person: to, at: iso(now), rule: 'hello', kind: 'gift', xp: 0, coins: amt, event: `office:hello:${me}>${to}`, text: `${this.name(me)} said hello`, group_key: null, meta: { from: me } });
        return { sections: ['scores'], events: this.gameEvent('hello', me, `hello:${me}>${to}`, `${this.name(me)} said hello to ${this.name(to)}`, { targets: [to] }), coinsChanged: amt > 0 };
      }
      case 'clap': {
        const last = this.lastClap.get(me) || 0;
        if (now - last < cfg.shop.claps.min_interval_seconds * 1000) refuse('rate_limited', 'Not so fast.');
        this.lastClap.set(me, now);
        o.claps++;
        return { sections: ['live'] };
      }
      case 'request': {
        // free text keeps no control characters, as a post on the board (board.ts, text)
        const text = postText(r.text), R = cfg.shop.requests, max = Math.min(2000, R.max_chars ?? 280), perDay = R.per_day ?? 5;
        if (!text || text.length > max) refuse('invalid', `Write 1 to ${max} characters.`);
        const today = localDate(now, cfg.office.timezone);
        const mineToday = S.all("SELECT at FROM news WHERE kind = 'request' AND by = ?", me).filter((x) => localDate(ms(String(x.at)), cfg.office.timezone) === today).length;
        if (mineToday >= perDay) refuse('rate_limited', `You can send ${perDay} ideas a day.`);
        const open = Number(S.get("SELECT COUNT(*) AS n FROM news WHERE kind = 'request' AND by = ? AND (state IS NULL OR state = 'open')", me)?.n || 0);
        if (open >= cfg.shop.requests.max_open_per_person) refuse('rate_limited', 'You have many open ideas already.');
        S.run('INSERT INTO news (id, at, kind, title, body, by, state) VALUES (?,?,?,?,?,?,?)', `req:${r.id}`, iso(now), 'request', text.slice(0, 120), text, me, 'open');
        return { sections: ['whats_new'] };
      }
      case 'ask_why': {
        const text = postText(r.text).replace(/\s+/g, ' ').trim(), max = Math.min(300, cfg.shop.asks?.max_chars ?? 300);
        if (!text || text.length > max) refuse('invalid', `Write 1 to ${max} characters.`);
        if (asksLeft(o, me, now) <= 0) refuse('rate_limited', `You can ask ${cfg.shop.asks?.per_day ?? 5} questions a day. Ask again tomorrow.`);
        const answer = answerWhy(o, { person: me, member: true, admin: false }, text, now);
        S.run('INSERT INTO asks (id, person, at, question, answer, answered_at, state) VALUES (?,?,?,?,?,?,?)', `wy:${r.id}`, me, iso(now), text, answer, iso(now), 'answered');
        return { sections: ['scores'] };
      }
      case 'challenge': {
        const M = cfg.shop.matches;
        const to = this.player(r.person);
        if (to === me) refuse('invalid', 'Pick someone else.');
        if (this.isAgent(to)) refuse('invalid', `${this.name(to)} is an agent; agents do not bet coins.`);
        const stake = Number(r.stake ?? M.stake_min), friendly = friendlyGame(M, stake);
        if (!friendly && (!Number.isInteger(stake) || stake < M.stake_min || stake > M.stake_max)) refuse('invalid', `Bet ${M.stake_min} to ${M.stake_max} coins.`);
        if (M.clean_desk) {
          const mine = this.waitsOn(me), theirs = this.waitsOn(to);
          if (mine) refuse('locked', `Answer ${mine} wait${mine > 1 ? 's' : ''} to unlock matches.`);
          if (theirs) refuse('locked', `${this.name(to)} has open waits.`);
        }
        if (!friendly) {
          this.need(me, stake);
          if (this.coinsOf(to) < stake) refuse('not_enough_coins', `${this.name(to)} does not have ${stake} coins.`);
        }
        const busy = (p: string): boolean => !!S.get("SELECT 1 FROM challenges WHERE state IN ('open','accepted') AND (from_p = ? OR to_p = ?)", p, p);
        if (busy(me)) refuse('invalid', 'You are already in a match.');
        if (busy(to)) refuse('invalid', `${this.name(to)} is already in a match.`);
        const id = 'm_' + String(r.id).replace(/[^\w-]/g, '').slice(0, 40);
        S.run('INSERT INTO challenges (id, from_p, to_p, stake, at, state) VALUES (?,?,?,?,?,?)', id, me, to, stake, iso(now), 'open');
        return { sections: ['matches'], events: this.gameEvent('match_challenge', me, `challenge:${id}`, `${this.name(me)} challenged ${this.name(to)}`, { targets: [to] }) };
      }
      case 'accept': case 'decline': {
        const c = S.get('SELECT * FROM challenges WHERE id = ?', String(r.challenge)) || refuse('not_found', 'There is no such challenge.');
        if (String(c.to_p) !== me) refuse('forbidden', 'This challenge is not for you.');
        if (String(c.state) !== 'open') refuse('invalid', 'This challenge is not open.');
        S.run('UPDATE challenges SET state = ?, answered_at = ? WHERE id = ?', r.type === 'accept' ? 'accepted' : 'declined', iso(now), String(c.id));
        return { sections: ['matches'] };
      }
      case 'match_result': {
        // the first report settles the match at once (pot, champion, owed review); a
        // ghost match is played by the challenger alone. On top of it, a live match may be disputed (see dispute).
        const M = cfg.shop.matches;
        const c = S.get('SELECT * FROM challenges WHERE id = ?', String(r.match)) || refuse('not_found', 'There is no such match.');
        const a = String(c.from_p), b = String(c.to_p);
        if (me !== a && me !== b) refuse('forbidden', 'You did not play this match.');
        const state = String(c.state);
        if (state === 'declined' || state === 'expired') refuse('invalid', 'This match is over.');
        // the server plays this one itself, and writes its result (court.ts)
        if (o.playing.has(String(c.id))) refuse('invalid', 'This match is on the court now: the server keeps the score.');
        const winner = String(r.winner);
        if (winner !== a && winner !== b) refuse('invalid', 'The winner must be one of the players.');
        // live: both screens showed the same match; ai: the reporter played the other's agent run by the computer (a
        // live match that did not start, or the challenged person's own try); ghost: the challenger's ghost match
        const mode = r.mode === 'live' || r.mode === 'ai' || r.mode === 'ghost' ? String(r.mode) : null;
        if (state === 'played' || state === 'disputed') return this.dispute(c, me, winner, mode, now);
        let ghost = false;
        if (state === 'open') {
          // a ghost match: the challenger plays the opponent's ghost after a short wait, or at once when the opponent
          // is away (neither active nor seen for away_minutes)
          if (me !== a) refuse('invalid', 'Accept the challenge first.');
          const waited = now - ms(String(c.at)) >= M.ghost_after_minutes * MINUTE;
          const seen = o.seenAt(b, now);
          const away = !seen || now - seen >= M.away_minutes * MINUTE;
          if (!waited && !away) refuse('invalid', 'The ghost match is not open yet.');
          ghost = true;
        }
        const score = r.score ? String(r.score).slice(0, 20) : null;
        // a report without a mode keeps the first rule: every match that was not a ghost counts as live
        const live = ghost ? false : mode ? mode === 'live' : true;
        S.run('INSERT INTO match_reports (challenge, person, winner, at, mode) VALUES (?,?,?,?,?)', String(c.id), me, winner, iso(now), ghost ? 'ghost' : mode);
        const { sections, events } = settleChallenge(o, c, winner, { score, ghost, live }, now);
        return { sections, events, coinsChanged: true };
      }
      case 'launch': {
        // in a class the teacher rings the bell, when the class is together: no child misses it because another was first
        if (cfg.world.theme === 'school' && !o.tasks.teaches(me, admin)) refuse('forbidden', 'Your teacher rings the bell.');
        const f = o.flight.launch(me, now, r.hall as string | undefined);
        if (f.refused) refuse(f.code ?? 'locked', f.refused);
        return { sections: f.pressed ? ['flight'] : [] };
      }
      case 'ping': {
        const done = o.pings.ping(me, String(r.person), String(r.wait), now);
        if ('refused' in done) return refuse(...done.refused);
        return { sections: ['waits'] };
      }
      case 'buy_collectible': {
        const C = cfg.shop.collectibles;
        const card = C.cards.find((x) => x.id === r.card) || refuse('not_found', 'There is no such card.');
        if (S.get("SELECT 1 FROM inventory WHERE item = ? AND via IN ('collectible','opening-collectible')", card.id)) refuse('sold_out', 'Someone already owns this card.');
        if (!seasonOpen(o, card.season)) refuse('season_locked', `Season ${card.season} opens when every card of season ${card.season - 1} has an owner.`);
        if ((card.level_min || 1) > this.levelOf(me)) refuse('level_too_low', `You need level ${card.level_min}.`);
        this.need(me, card.price);
        S.run('INSERT INTO inventory (person, item, at, paid, via) VALUES (?,?,?,?,?)', me, card.id, iso(now), card.price, 'collectible');
        S.appendLedger({ id: `spend:card:${card.id}`, person: me, at: iso(now), rule: 'buy_collectible', kind: 'spend', xp: 0, coins: -card.price, text: `Collected ${nameIn(card.name || card.id)}`, group_key: null, meta: { card: card.id } });
        const sections: Section[] = ['collectibles', 'scores', 'shop'];
        if (this.roomForCards(me, now)) sections.push('rooms');
        return { sections, events: this.gameEvent('collectible_bought', me, `card:${card.id}`, `${this.name(me)} collected ${nameIn(card.name || card.id)}`, { subject: { kind: 'other', ref: card.id, title: card.name || card.id } }), coinsChanged: true };
      }
    }
    return refuse('invalid', 'Unknown action.');
  }

  /** The other player's report on a settled live match. The same winner confirms the result. A different winner,
   * within challenge_expires_hours of the first report, means no result and no coins: the pot goes back, the result
   * and its feed line go, and no review is owed. A ghost match (the opponent did not play) cannot be disputed, and
   * neither can a match against the computer: each player may have played their own, and the first report settles
   * it. */
  private dispute(c: Record<string, unknown>, me: string, winner: string, mode: string | null, now: number): Done {
    const S = this.o.store, M = this.o.cfg.shop.matches, id = String(c.id);
    const settled = (): never => refuse('invalid', 'This match is already settled.');
    if (S.get('SELECT 1 FROM match_reports WHERE challenge = ? AND person = ?', id, me)) refuse('invalid', 'You already reported this match.');
    const first = S.get('SELECT winner, at, mode FROM match_reports WHERE challenge = ? ORDER BY at LIMIT 1', id);
    const res = S.get('SELECT * FROM match_results WHERE challenge = ?', id);
    // no first report: settled before reports were kept; no result: disputed already
    if (!first || !res || Number(res.ghost)) settled();
    if (mode === 'ai' || mode === 'ghost' || first!.mode === 'ai') settled();
    if (now - ms(String(first!.at)) > M.challenge_expires_hours * HOUR) settled();
    S.run('INSERT INTO match_reports (challenge, person, winner, at, mode) VALUES (?,?,?,?,?)', id, me, winner, iso(now), mode);
    if (winner === String(res!.winner)) return { sections: [] };
    const w = String(res!.winner), l = String(res!.loser), pot = Number(res!.pot || 0);
    if (pot > 0) {
      const text = 'Match without a result: the players named different winners';
      S.appendLedger({ id: `match:${id}:won:void`, person: w, at: iso(now), rule: 'match_void', kind: 'gift', xp: 0, coins: -pot, text, group_key: null });
      S.appendLedger({ id: `match:${id}:lost:void`, person: l, at: iso(now), rule: 'match_void', kind: 'gift', xp: 0, coins: pot, text, group_key: null });
    }
    S.run('DELETE FROM match_results WHERE challenge = ?', id);
    S.run("UPDATE owes SET state = 'void' WHERE id = ? AND state = 'open'", `o_${id}`);
    S.run("UPDATE challenges SET state = 'disputed' WHERE id = ?", id);
    S.run('DELETE FROM events WHERE id = ?', `office:result:${id}`);
    return { sections: ['matches', 'scores'], coinsChanged: true };
  }

  /** Open waits on a person (the clean-desk rule for matches). A stranger's keeps nobody from a match. */
  private waitsOn(p: string): number {
    return this.o.openWaits().filter((w) => w.from && !w.data?.exempt && this.o.waitTargets(w).includes(p)).length;
  }

  /** Owners of enough cards get a focus room for good: the room they rent, a free room, or the next one that frees
   * up (they join the queue; Office.serveRoomQueue). */
  private roomForCards(p: string, now: number): boolean {
    const C = this.o.cfg.shop.collectibles, S = this.o.store;
    if (!C.room_for_cards || !this.o.cfg.shop.rooms.list.length) return false;
    const n = Number(S.get("SELECT COUNT(*) AS n FROM inventory WHERE person = ? AND via IN ('collectible','opening-collectible')", p)?.n || 0);
    if (n < C.room_for_cards || S.get('SELECT 1 FROM rooms WHERE holder = ? AND permanent = 1', p)) return false;
    const q = S.kv<string[]>('rooms:queue', []);
    if (!q.includes(p)) S.setKv('rooms:queue', [...q, p]);
    this.o.serveRoomQueue(now);
    return true;
  }

  private async reply(me: string, r: Req): Promise<Done> {
    const o = this.o;
    const w = o.openWaits().find((x) => waitIdOf(x.id) === r.wait || x.id === r.wait) || refuse('not_found', 'This ask is closed or unknown.');
    if (!o.canRead({ person: me, member: true, admin: false }, w.source, w.scope)) refuse('forbidden', 'You cannot read this ask.');
    if (!o.waitTargets(w).map((t) => o.ids.payee(t)).includes(me)) refuse('forbidden', 'This ask does not wait on you.');
    const c = o.connectors.get(w.source);
    if (!c?.write || !w.data?.reply_to) refuse('forbidden', 'This ask cannot be answered from the office.');
    const choice = String(r.choice);
    // the text goes to the source as a post on the board keeps it, with no control characters (the board's own write
    // keeps it so too)
    const text = choice === 'yes' ? REPLY_TEXT.yes : choice === 'no' ? REPLY_TEXT.no : postText(r.text);
    const L = o.cfg.shop.replies || {}, max = Math.min(4000, L.max_chars ?? 1000);
    if (!text || text.length > max) refuse('invalid', `Write 1 to ${max} characters.`);
    const now = o.now(), times = (this.replyTimes.get(me) || []).filter((t) => now - t < MINUTE);
    if (times.length >= (L.per_minute ?? 10)) refuse('rate_limited', 'Too many replies in a minute.');
    times.push(now); this.replyTimes.set(me, times);
    const res = await c!.write!({ wait: { id: w.id, reply_to: String(w.data!.reply_to), scope: w.scope }, text, person: me, personName: o.ids.name(me) });
    if (!res.ok) refuse('source_failed', res.error || 'The source did not take the reply.');
    // the reply shows up in the source; the next sync closes the wait the normal way
    void o.syncSource(w.source).catch(() => {});
    return { sections: [] };
  }
}

/** Requests are kept for idempotency; free text is not needed there, nor a whole room each time a chair moves, nor a face. */
function redactReq(r: Req): Record<string, unknown> {
  const { text: _t, home: _h, look: _l, ...rest } = r;
  return rest;
}

/** Refusals that may pass later are not kept, so a retry with the same id is tried again. */
function retryable(r: ActionResult): boolean {
  return !!r.error && (r.error.code === 'rate_limited' || r.error.code === 'server_error' || r.error.code === 'source_failed');
}
