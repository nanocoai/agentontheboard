// The match on a club's board page (club.ts), for someone who has no app to watch it in: the one that is on, with its
// score and the Game Master's lines; the last one, with who scored, the reader's own part in it and what it brought them;
// the next one, with who plays. The words are the app's (client/app/worlds/world_hud.gd, match_sheet.gd), and so is the
// rule for a match that is on: never a goal before its moment, and nothing says "live" from the final whistle on.
import type { Office } from '../office.ts';
import type { LineupPlayer, MatchRow, MatchSide } from '../matches/store.ts';
import type { SoccerMoment } from '../matches/soccer.ts';
import type { PadelMoment } from '../matches/padel.ts';
import { lineAt, liveSteps, result } from '../matches/live.ts';
import { dayName, daysBetween } from '../activity/sport.ts';
import { localDate, localParts, ms } from '../time.ts';
import { esc } from '../web.ts';
import { coins, more, named } from './club.ts';

/** What the page's script (pageScript) needs to keep the card true, in seconds from now: what the card says of a match
 *  that is on, each from its time on (the last one is the result); the lines that still come; and when the server has
 *  something new, a match that started or ended (null: it does not know). */
export interface Follow { steps: Array<[at: number, says: string]>; lines: Array<[at: number, text: string]>; due: number | null }
/** `first`: the card is the first thing on the page, on the day of the match that it is about. */
export interface MatchCard { html: string; first: boolean; follow: Follow }

/** The lines of a match that is on that stand in the card, the newest first. */
const LINES = 3;
/** The server starts and ends a match within some seconds (its 5-second look: matches/world.ts). A page that asks this
 *  long after the time finds it done. */
const LOOKED = 8;

/** The card for a person of a club; null where no match is on, played or planned. */
export function matchCard(o: Office, me: string, now: number): MatchCard | null {
  const { live, last, next } = o.worldMatches.forPage(now);
  if (live) return liveCard(o, live, me, now);
  const tz = o.cfg.office.timezone, today = localDate(now, tz), follow: Follow = { steps: [], lines: [], due: next && (next.at - now) / 1000 + LOOKED };
  const ahead = next && { when: matchTime(next.at, now, tz), today: localDate(next.at, tz) === today, html: sides(o, next, me) + (onBench(next, me) ? '<p>You are on the bench this time: your team takes turns.</p>' : '') };
  if (!last) return ahead && { html: card(head('NEXT MATCH', ahead.when), ahead.html), first: ahead.today, follow };
  const ago = daysBetween(localDate(ms(last.at), tz), today), day = ago === 0 ? 'today' : ago === 1 ? 'yesterday' : dayName(localDate(ms(last.at), tz));
  const played = sides(o, last, me) + whatItBrought(o, last, me);
  // the nearer one stands open, and the other one is a press away
  return next && ahead && next.at - now <= now - ms(last.ends_at)
    ? { html: card(head('NEXT MATCH', ahead.when), ahead.html, more(`Last match: ${named(last.home.name)} ${result(last)} ${named(last.away.name)}`, played)), first: ahead.today, follow }
    : { html: card(head('LAST MATCH', result(last), day), played, ahead ? more(`Next match: ${ahead.when}`, ahead.html) : ''), first: ago === 0, follow };
}

const card = (...parts: string[]): string => `<section class="card match" aria-label="The match">${parts.join('\n')}</section>`;
const head = (what: string, says: string, day = ''): string => `<p class="when"><span>${what}${day ? ` <small>${day}</small>` : ''}</span> <b>${says}</b></p>`;

/** The match that is on: what is true now, and the rest for the script. Its timeline may be over while the server has not
 *  ended it yet: then it says so, as the app does. */
function liveCard(o: Office, m: MatchRow, me: string, now: number): MatchCard {
  const t = (now - ms(m.at)) / 1000, [[, says], ...steps] = liveSteps(m, t), on = steps.length > 0, ended = (now - ms(m.ends_at)) / 1000;
  const lines = (o.gm.commentary.doc(m)?.lines ?? []).map((l): [number, string] => [lineAt(m, l.moment) - t, l.text]);
  const over = m.sport === 'padel' ? 'MATCH OVER' : 'FULL TIME';
  return {
    html: card(`<p class="when${on ? ' live' : ''}"><span id="m-head" data-over="${over}">${on ? 'LIVE NOW' : over}</span> <b id="m-says">${says}</b></p>`, sides(o, m, me),
      `<ol class="story" id="m-lines" aria-live="polite">${lines.filter(([at]) => at <= 0).slice(-LINES).reverse().map(([, text]) => `<li>${esc(text)}</li>`).join('')}</ol>`,
      on ? '<p class="muted" id="m-how">Both teams play by themselves. The score here follows the match.</p>' : ''),
    first: true,
    // (a page asks for no more than a minute for a match that the server does not end)
    follow: { steps: steps.map(([at, text]) => [at - t, text]), lines: lines.filter(([at]) => at > 0), due: ended < 60 ? Math.max(5, LOOKED - ended) : null },
  };
}

/** A player in a sentence, by their first name: "you" for the reader, a bot with its mark. */
function who(o: Office, p: LineupPlayer | undefined, me: string): string {
  const name = p?.name || (p && o.ids.people.get(p.id)?.name) || 'Someone';
  return p?.id === me ? 'you' : `${p?.bot ? '🤖 ' : ''}${named(name.split(/\s+/)[0])}`;
}
const onBench = (m: { home: MatchSide; away: MatchSide }, me: string): boolean => [m.home, m.away].some((s) => s.bench?.includes(me));

/** The two teams, each with its colour and who plays: four names of a team, the reader's always one of them. In a played
 *  match who won, and under each team who scored and when. */
function sides(o: Office, m: { home: MatchSide; away: MatchSide; state?: string; winner?: string | null; timeline?: unknown[] }, me: string): string {
  return (['home', 'away'] as const).map((which) => {
    const s = m[which], mine = s.players.findIndex((p) => p.id === me), scored = new Map<string, string[]>();
    const names = (mine > 3 ? [...s.players.slice(0, 3), s.players[mine]] : s.players.slice(0, 4)).map((p) => who(o, p, me));
    if (s.players.length > 4) names.push(`+${s.players.length - 4}`);
    if (m.state === 'done') for (const x of m.timeline as SoccerMoment[]) if (x.kind === 'goal' && x.side === which) scored.set(x.by!, [...scored.get(x.by!) ?? [], `${x.minute}'`]);
    const goals = [...scored].map(([id, at]) => `${who(o, s.players.find((p) => p.id === id), me)} ${at.join(', ')}`).join(' · ');
    return `<p class="side"><svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="${/^#[0-9a-f]{3,8}$/i.test(s.colour || '') ? s.colour : '#8a8f9f'}"/></svg><span><b>${named(s.name)}</b> ${m.state === 'done' && m.winner === s.team ? '<span class="tag ok">won</span> ' : ''}${names.join(', ')}${goals ? `<span class="goals">⚽ ${goals}</span>` : ''}</span></p>`;
  }).join('');
}

/** Under a played match: what the reader did in it, what it brought them and who was its best player; and the whole
 *  match in the Game Master's lines. */
function whatItBrought(o: Office, m: MatchRow, me: string): string {
  const got = m.rewards?.[me]?.coins, best = [...m.home.players, ...m.away.players].find((p) => p.id === m.best);
  const line = [ownPart(m, me), got ? `You got ${coins(o, got)}.` : '', best ? `Player of the match: ${who(o, best, me)}.` : ''].filter(Boolean).join(' ');
  const minute = (i: number): string => (m.sport === 'soccer' ? `<b>${(m.timeline[i] as SoccerMoment | undefined)?.minute ?? 0}'</b> ` : '');
  const story = (o.gm.commentary.doc(m)?.lines ?? []).map((l) => `<li>${minute(l.moment)}${esc(l.text)}</li>`).join('');
  return `${line ? `<p>${line}</p>` : ''}${story ? more('How it went', `<ol class="story">${story}</ol>`) : ''}`;
}

/** What the reader did in a match: "You played for Reds: 1 goal, 2 tackles, 7 passes."; '' when they were not in it. */
function ownPart(m: MatchRow, me: string): string {
  const side = [m.home, m.away].find((s) => s.players.some((p) => p.id === me));
  if (!side) return onBench(m, me) ? 'You were on the bench this time: your team takes turns.' : '';
  const count = (n: number, one: string, many = `${one}s`): string => (n ? `${n} ${n === 1 ? one : many}` : '');
  const T = m.timeline as Array<SoccerMoment | PadelMoment>, of = (kind: string): typeof T => T.filter((x) => x.kind === kind && x.by === me);
  const won = (of('point') as PadelMoment[]).filter((x) => x.how !== 'error'), smashes = count(won.filter((x) => x.how === 'smash').length, 'smash', 'smashes');
  const set = (T as SoccerMoment[]).filter((x) => x.kind === 'goal' && x.assist === me).length;
  const did = m.sport === 'padel' ? [count(won.length, 'winning shot') + (smashes && ` (${smashes})`)]
    : [count(of('goal').length, 'goal'), count(set, 'goal set up', 'goals set up'), count(of('save').length, 'save'), count(of('tackle').length, 'tackle'), count(of('pass').length, 'pass', 'passes')];
  const list = did.filter(Boolean).join(', ');
  return `You played for ${named(side.name)}${list ? `: ${list}` : ''}.`;
}

/** When a match is, in the world's time: "Today 18:00", "Tomorrow 18:30", "Sat 10:00". */
export function matchTime(at: number, now: number, tz: string): string {
  const p = localParts(at, tz), days = daysBetween(localDate(now, tz), localDate(at, tz));
  return `${days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : p.wd[0].toUpperCase() + p.wd.slice(1)} ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
}

/** The first screen's script. The match that is on goes on in its card, each word at its time, with no question to the
 *  server. And the page loads itself again when the server has something new (a match started or ended), and when
 *  somebody comes back to it after five minutes or more (a phone's browser shows yesterday's page as it was): never while
 *  a form is open or has something in it, and only when the server answers, as an old page is better than none. */
export const pageScript = ({ steps, lines, due }: Follow = { steps: [], lines: [], due: null }): string => `(() => {
  const born = Date.now(), since = () => (Date.now() - born) / 1000, $ = (id) => document.getElementById(id);
  const steps = ${json(steps)}, lines = ${json(lines)}, due = ${due ?? 'Infinity'};
  const follow = () => {
    let says = '';
    while (steps.length && steps[0][0] <= since()) says = steps.shift()[1];
    if (says) $('m-says').textContent = says;
    for (const all = $('m-lines'); lines.length && lines[0][0] <= since();) {
      const line = document.createElement('li');
      line.textContent = lines.shift()[1];
      all.prepend(line);
      while (all.children.length > ${LINES}) all.lastChild.remove();
    }
    if (steps.length) return setTimeout(follow, Math.max(50, Math.min(1000, (steps[0][0] - since()) * 1000)));
    $('m-head').textContent = $('m-head').dataset.over;
    $('m-head').parentNode.classList.remove('live');
    $('m-how').remove();
  };
  if (steps.length) follow();
  const written = () => document.querySelector('.forms [open]') || [...document.querySelectorAll('.forms :is(textarea, input:not([type=hidden]))')].some((e) => e.value !== e.defaultValue);
  let asked = false;
  const look = (back) => {
    if (asked || document.hidden || since() < (back ? Math.min(due, 300) : due) || written()) return;
    asked = true;
    fetch('/healthz', { cache: 'no-store' }).then((r) => { if (r.ok) location.reload(); else asked = false; }, () => { asked = false; });
  };
  if (due !== Infinity) setInterval(look, 5000, false);
  document.addEventListener('visibilitychange', () => look(true));
  addEventListener('pageshow', () => look(true));
})();`;
/** A value as a page's script may hold it: no "<", which could end the script. */
const json = (v: unknown): string => JSON.stringify(v).replace(/</g, '\\u003c');
