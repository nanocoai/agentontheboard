// Ask why (the score's fourth tab): a person asks about their own coins and XP, and the office answers in plain
// words from the same data the score shows: their own lines, the events they took part in, and the rules. What a
// named item paid and when, or why it did not pay (the rules engine's own checks: RulesEngine.judge). No outside
// service is called, and nothing the person could not read on the board is quoted.
import type { Office } from '../office.ts';
import type { EarnRule } from '../config.ts';
import type { StoredEvent, Viewer } from '../types.ts';
import { DAY, ms } from '../time.ts';
import { nameIn, wordsIn } from '../one-line.ts';

const MAX_CHARS = 900;
const MAX_ITEMS = 3;

/** What a rule's event is, in plain words. */
const ON_WORDS: Record<string, string> = {
  merged: 'a merged pull request', approved: 'an approval', changes_requested: 'a review that asks for changes',
  fast_answer: "a fast answer to someone's ask", task_done: 'a finished board task', doc_posted: 'a posted doc',
  design_approved: 'an approved design', fix_shipped: 'a shipped customer fix', post: 'a post',
};
/** The same, many of them (the week's summary). */
const ON_MANY: Record<string, string> = {
  merged: 'merged pull requests', approved: 'approvals', changes_requested: 'reviews that ask for changes',
  fast_answer: 'fast answers', task_done: 'finished tasks', doc_posted: 'posted docs', design_approved: 'approved designs',
  fix_shipped: 'shipped customer fixes', post: 'posts',
};
const TOPICS: Array<[RegExp, string]> = [
  [/merg|pull request|\bpr\b/, 'merged'], [/approv|review/, 'approved'], [/answer|fast|reply|replied/, 'fast_answer'],
  [/task|ticket|card/, 'task_done'], [/\bdoc|document/, 'doc_posted'], [/design/, 'design_approved'],
];

export function answerWhy(o: Office, viewer: Viewer, question: string, now: number): string {
  const me = viewer.person;
  if (!me) return 'Sign in to ask about your own score.';
  const cfg = o.cfg, R = cfg.rules, q = question.toLowerCase();
  const out: string[] = [];
  const day = (t: number): string => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: cfg.office.timezone });
  const b = o.balances(now).get(me);

  // 1. what the question names: "#123", "web#123", a pull request or issue URL
  const named = new Set<string>();
  for (const m of question.matchAll(/(?:([\w.-]+(?:\/[\w.-]+)?)?#|\/(?:pull|issues|merge_requests)\/)(\d+)/g)) named.add((m[1] ? m[1] + '#' : '#') + m[2]);
  if (named.size) {
    const since = now - Math.max(R.window_days, 30) * DAY;
    const evs = o.store.eventsSince(new Date(since).toISOString()).filter((e) => matches(e, named)).reverse();
    if (!evs.length) {
      out.push(`I found nothing about ${[...named].join(', ')} in the work the office has read in the last ${Math.max(R.window_days, 30)} days. Work pays only when one of the office's sources reports it, and only for the last ${R.window_days} days.`);
    }
    const seen = new Set<string>();
    for (const e of evs) {
      if (seen.size >= MAX_ITEMS) break;
      const line = explainEvent(o, viewer, me, e, now, day);
      if (line && !seen.has(line)) { seen.add(line); out.push(line); }
    }
  }

  // 2. what the question is about, when it names nothing
  if (!out.length) {
    if (/wait|penalt|minus|lost|lose|losing|negative|−|-\d/.test(q)) out.push(waitsLine(o, me, now));
    else if (/coin|spent|spend|buy|bought|shop|gift|wallet/.test(q) && b) {
      out.push(`You have ${b.coins} coins: your ${b.xp} XP plus ${b.gifts} coins from gifts, minus ${b.spent} spent in the shop. Spending never lowers your XP or your level.`);
    } else if (/level|xp\b|next/.test(q) && b) {
      out.push(`You have ${b.xp} XP: level ${b.level.n}, ${nameIn(b.level.name)}.` + (b.level.next_xp != null ? ` The next level is at ${b.level.next_xp} XP (${b.level.next_xp - b.xp} to go).` : ' That is the top level.'));
    } else {
      const topic = TOPICS.find(([re]) => re.test(q))?.[1];
      const rules = Object.entries(R.earn).filter(([, r]) => r.enabled !== false && topic && r.on === topic);
      for (const [id, r] of rules.slice(0, 2)) {
        const mine = (b?.history || []).filter((h) => h.rule === id);
        out.push(ruleWords(r) + (mine.length ? ` You got it ${mine.length} time${mine.length > 1 ? 's' : ''} lately, the last on ${day(ms(mine[0].at))}.` : ' You have no line for it lately.'));
      }
    }
  }

  // 3. else: a short summary of the last week
  if (!out.length && b) {
    // work only: the opening carry-over and gifts are not this week's work
    const lines = b.history.filter((h) => !h.open && (h.xp ?? 0) > 0 && R.earn[h.rule] && ms(h.at) >= now - R.window_days * DAY);
    const by = new Map<string, number>();
    for (const h of lines) by.set(h.rule, (by.get(h.rule) || 0) + (h.xp ?? 0));
    const top = [...by.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([r, xp]) => `${xp} XP from ${ON_MANY[R.earn[r]?.on ?? ''] ?? r.replace(/_/g, ' ')}`);
    out.push(`In the last ${R.window_days} days you earned ${lines.reduce((n, h) => n + (h.xp ?? 0), 0)} XP` + (top.length ? ` (${top.join(', ')})` : '') + `, and waiting cost you ${b.penalties} XP this season.`);
    out.push('Name one pull request or task (for example #123) and I will say what it paid, or why it did not.');
  }
  const text = out.join('\n\n');
  return text.length > MAX_CHARS ? text.slice(0, MAX_CHARS - 1).trimEnd() + '…' : text;
}

function matches(e: StoredEvent, named: Set<string>): boolean {
  const ref = String(e.subject?.ref ?? '').toLowerCase(), url = String(e.subject?.url ?? '').toLowerCase();
  for (const n of named) {
    const k = n.toLowerCase();
    if (k.startsWith('#') ? ref.endsWith(k) || /\/(pull|issues|merge_requests)\/(\d+)$/.exec(url)?.[2] === k.slice(1) : ref === k || ref.endsWith('/' + k)) return true;
  }
  return false;
}

/** One event: what it paid this person, or why it did not, rule by rule. */
function explainEvent(o: Office, viewer: Viewer, me: string, e: StoredEvent, now: number, day: (t: number) => string): string | null {
  const R = o.cfg.rules;
  const readable = o.canRead(viewer, e.source, e.scope);
  const what = readable ? `${wordsIn(e.subject?.ref ?? '')}${e.subject?.title ? ` (${wordsIn(e.subject.title)})` : ''}`.trim() || 'It' : 'A private item';
  const rules = Object.entries(R.earn).filter(([, r]) => r.enabled !== false && r.on === e.kind);
  const kind = ON_WORDS[e.kind] ?? e.kind.replace(/_/g, ' ');
  if (!rules.length) return `${what}: nothing in this office's rules pays for ${kind}s.`;
  const parts: string[] = [];
  for (const [id, r] of rules) {
    const paid = o.store.all('SELECT person, xp, coins, at FROM ledger WHERE event = ? AND rule = ?', e.id, id);
    const mine = paid.filter((p) => p.person === me);
    if (mine.length) {
      const xp = mine.reduce((n, p) => n + Number(p.xp || 0), 0), coins = mine.reduce((n, p) => n + Number(p.coins || 0), 0);
      parts.push(`${cap(kind)}: it paid you ${xp ? `+${xp} XP` : ''}${xp && coins ? ' and ' : ''}${coins ? `+${coins} coins` : ''} on ${day(ms(String(mine[0].at)))}.`);
      continue;
    }
    if (paid.length) {
      const who = paid.map((p) => nameIn(o.ids.firstName(String(p.person)))).join(', ');
      parts.push(`${cap(kind)}: it paid ${who}, not you (the rule pays ${r.to === 'author' ? "the work's author" : 'the person who did it'}).`);
      continue;
    }
    const j = o.engine.judge(id, r, e, now);
    if (j.entry && j.entry.person === me) parts.push(`${cap(kind)}: it will pay you +${j.entry.xp} XP the next time the office scores (in a minute or two).`);
    else if (j.entry) parts.push(`${cap(kind)}: it pays ${nameIn(o.ids.firstName(j.entry.person))}, not you.`);
    else if (j.payee && j.payee !== me) parts.push(`${cap(kind)}: it is ${nameIn(o.ids.firstName(j.payee))}'s, not yours.`);
    else parts.push(`${cap(kind)}: it did not pay because ${j.why ?? 'no rule matched it'}.`);
  }
  return `${what}, ${day(ms(e.at))}. ${parts.join(' ')}`;
}

function waitsLine(o: Office, me: string, now: number): string {
  const W = o.cfg.rules.waits;
  const open = (o.balances(now).get(me)?.history || []).filter((h) => h.open && (h.xp ?? 0) < 0);
  const cost = open.reduce((n, h) => n + (h.xp ?? 0), 0);
  return `Keeping someone waiting costs ${W.per_hour} XP an hour after ${W.grace_hours} free ${W.clock === 'work_hours' ? 'work ' : ''}hours, at most ${W.cap} a wait (${W.cap_shared} when ${W.shared_from} or more people were asked)` +
    (W.max_per_pair_day != null ? `, and the asks of one person cost you at most ${W.max_per_pair_day} XP a day.` : '.') +
    (open.length ? ` Right now ${open.length} open wait${open.length > 1 ? 's cost' : ' costs'} you ${-cost} XP; answering stops it.` : ' Nobody is waiting on you right now in a way that costs.');
}

/** A rule in plain words: what pays, whom, how much, and its limits. */
function ruleWords(r: EarnRule): string {
  const kind = ON_WORDS[r.on] ?? r.on.replace(/_/g, ' ');
  const amount = r.xp_from ? 'the points its source states' : `+${r.xp ?? 0} XP${r.coins ? ` and +${r.coins} coins` : ''}`;
  const limits: string[] = [];
  if (r.key?.includes('subject')) limits.push('once per item');
  if (r.not_self) limits.push(r.not_self === true ? 'not for your own work' : 'not when you asked for it yourself');
  if (r.max_per_day) {
    const only = r.max_per_day.source_types;
    const where = !only ? '' : only.length === 1 && only[0] === 'board' ? ' on the office board' : ` from ${only.join(' and ')} sources`;
    limits.push(`at most ${r.max_per_day.n} a day${r.max_per_day.by.length > 1 ? ` per ${r.max_per_day.by.join(' and ')}` : ''}${where}`);
  }
  if (r.min_length) limits.push(`at least ${r.min_length} characters`);
  if (r.skip_if_paid) limits.push(`not when the same work already paid through ${r.skip_if_paid.rule}`);
  return `${cap(kind)} pays ${r.to === 'author' ? "the work's author" : 'the person who did it'} ${amount}${limits.length ? ` (${limits.join(', ')})` : ''}.`;
}

const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);
