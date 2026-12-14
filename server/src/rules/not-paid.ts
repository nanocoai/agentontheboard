// Not paid (the score's second tab): for each person, this week's work that earned nothing, and why, from the rules
// engine's own checks (RulesEngine.judge). Work that no rule is for is left out, except plain posts and replies: one
// line counts them ("plain posts and replies earn nothing"), as the web's tab does. A line keeps its event's source
// and scope, so the feed can hide what the viewer may not read.
import type { Office } from '../office.ts';
import type { EarnRule } from '../config.ts';
import type { JudgeCode } from './engine.ts';
import { DAY, iso } from '../time.ts';
import { nameIn } from '../one-line.ts';

export interface NotPaidLine {
  at?: string;
  rule?: string;
  text: string;
  why: string;
  /** The reason without the item's own words, for a viewer who may not read the item. */
  why_private?: string;
  source?: string | null;
  scope?: string | null;
  event?: string;
  count?: number;
}

const WEEK = 7 * DAY;
const MAX_LINES = 20;
const PLAIN = new Set(['post', 'reply']);
/** Refusals that say nothing about the person's work: the rule is not for this event, it paid, or nobody plays. */
const NOT_WORK = new Set<JudgeCode>(['when', 'paid', 'unlinked', 'not_player']);

export function notPaidLines(o: Office, now: number): Map<string, NotPaidLine[]> {
  const players = new Set(o.ids.players());
  const byKind = new Map<string, Array<[string, EarnRule]>>();
  for (const [id, r] of Object.entries(o.cfg.rules.earn)) if (r.enabled !== false) byKind.set(r.on, [...(byKind.get(r.on) ?? []), [id, r]]);
  const out = new Map<string, NotPaidLine[]>(), plain = new Map<string, number>();
  const player = (identity: string | null | undefined, source: string): string | null => {
    const p = o.ids.payee(o.ids.resolve(identity, source));
    return p && players.has(p) ? p : null;
  };
  for (const e of o.store.eventsSince(iso(now - WEEK))) {
    const rules = (byKind.get(e.kind) ?? []).filter(([, r]) => !r.when || Object.entries(r.when).every(([k, v]) => e.data?.[k] === v));
    if (!rules.length) {
      const p = PLAIN.has(e.kind) ? player(e.actor, e.source) : null;
      if (p) plain.set(p, (plain.get(p) ?? 0) + 1);
      continue;
    }
    const paid = new Set(o.store.all('SELECT person FROM ledger WHERE event = ?', e.id).map((r) => String(r.person)));
    const lines = new Map<string, NotPaidLine>();   // person -> their line for this event (the first rule's reason)
    for (const [id, r] of rules) {
      const j = o.engine.judge(id, r, e, now);
      const base = { at: e.at, rule: id, text: o.engine.textOf(id, r, e), source: e.source, scope: e.scope ?? null, event: e.id };
      // a rule that pays the work's author: the one who did it (a merge of someone else's work) earned nothing by it
      if (r.to === 'author') {
        const actor = player(e.actor, e.source), author = j.entry?.person ?? j.payee ?? null;
        if (actor && actor !== author && !lines.has(actor)) {
          lines.set(actor, { ...base, why: author ? `the rule pays the work's author (${nameIn(o.ids.firstName(author))})` : "the rule pays the work's author, who is not linked to anyone in this office", why_private: "the rule pays the work's author" });
        }
      }
      if (j.entry) { paid.add(j.entry.person); continue; }   // it pays the next time the office scores
      if (j.payee && players.has(j.payee) && j.code && !NOT_WORK.has(j.code) && !lines.has(j.payee)) {
        lines.set(j.payee, { ...base, why: j.why ?? 'no rule paid it', ...(j.code === 'skip_if_paid' ? { why_private: 'the same work already paid you through another rule, and it pays once' } : {}) });
      }
    }
    for (const [p, l] of lines) if (!paid.has(p)) out.set(p, [...(out.get(p) ?? []), l]);
  }
  for (const [p, list] of out) out.set(p, list.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')).slice(0, MAX_LINES));
  for (const [p, n] of plain) {
    out.set(p, [...(out.get(p) ?? []), { text: n === 1 ? 'One other post or reply this week' : `${n} other posts and replies this week`, why: 'plain posts and replies earn nothing', count: n }]);
  }
  return out;
}
