// The board page of a club (a soccer or padel world: board.ts isClub): its first screen and its look. Someone with an iPhone has no app
// yet and lives in this page, so it starts with what the app shows first, in the app's words (client/app/worlds/
// world_hud.gd, world_feed.gd): the level, the coins, the minutes and the streak. Then the forms, two buttons until they
// are pressed; the proofs that wait for this person's Approve; the match (match-card.ts; on its day it is the first
// thing on the page); how everybody's week goes (week-card.ts); the week's challenges and how far they are
// (challenges-card.ts); what became of their own proofs; then the threads.
import type { Office } from '../office.ts';
import type { Viewer } from '../types.ts';
import { esc, nameHtml } from '../web.ts';
import { oneLineText } from '../one-line.ts';
import { activityOn, type Summary } from '../activity/activity.ts';
import { proofTag } from '../activity/page.ts';
import { countedMinutes, dayName, kindWords, minutesWords } from '../activity/sport.ts';
import { say } from '../words.ts';

/** Over the pages' light look (pages.ts, look 'site'): the same family as the hub's, the invite and the sign-in pages.
 *  On a phone the page starts as far from the top as from the sides, the club's name gives way to the two links on its
 *  line (it ends in "…" where they need the room), and the match's card speaks a size smaller: on a match's day the
 *  forms' two buttons stay on a small iPhone's first screen, also in a wider font than the iPhone's, where a team's
 *  names take a line more. */
export const CLUB_CSS = `
main{max-width:640px;padding:28px 20px 64px}
.brand{margin-bottom:10px}
.brandrow .brand{margin:0}
.top h1{margin:0}
.me a,.me button.link{font-weight:650}
.me button.link{padding:8px 0;margin:-8px 0;box-shadow:none}
textarea,.prooff input[type=number]{font-size:16px;padding:12px 14px;border:1.5px solid var(--field);border-radius:14px;background:#fff;box-shadow:inset 0 1px 2px rgba(28,31,44,.05)}
textarea:focus-visible,.prooff input[type=number]:focus-visible{outline:none;border-color:var(--accent);box-shadow:0 0 0 4px rgba(90,65,209,.22)}
.prooff input::file-selector-button{font:inherit;font-weight:750;margin:2px 12px 5px 2px;padding:.6em 1.1em;border:0;border-radius:999px;background:var(--card);color:var(--fg);box-shadow:inset 0 0 0 1.5px var(--line),0 3px 0 var(--line);cursor:pointer}
.chips{margin-top:8px}
.card{padding:18px}
.my{margin-top:16px}
.my p{margin:0}
.my .score{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-weight:650;color:var(--ink-2)}
.my .score b{font-size:min(1.45rem,6.2vw);font-weight:850;letter-spacing:-.02em;color:var(--fg);margin-right:3px}
.my progress,.challenges progress{display:block;width:100%;height:9px;margin:8px 0 5px;appearance:none;-webkit-appearance:none;border:0;border-radius:99px;overflow:hidden;background:var(--sand-2)}
.my progress::-webkit-progress-bar,.challenges progress::-webkit-progress-bar{background:var(--sand-2)}
.my progress::-webkit-progress-value,.challenges progress::-webkit-progress-value{background:var(--mint-2);border-radius:99px}
.my progress::-moz-progress-bar,.challenges progress::-moz-progress-bar{background:var(--mint-2);border-radius:99px}
.challenges progress{height:7px;margin:7px 0 4px}
.my dl{display:flex;gap:8px;margin:14px 0 0}
.my dl div{flex:1 1 0;min-width:0;padding:8px 2px 9px;border-radius:14px;background:var(--sand-2);text-align:center}
.my dt{font-size:.8rem;font-weight:650;color:var(--ink-2)}
.my dd{margin:0;font-size:min(1rem,3.9vw);font-weight:800}
.my .why{margin-top:8px}
.coin{width:1.02em;height:1.02em;vertical-align:-.14em}
.top+.match{margin-top:16px}
.match p,.week p{margin:8px 0 0}
.match .when{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:0}
.match .when span{font-size:.8rem;font-weight:800;letter-spacing:.08em;color:#7a5600}
.match .when small{margin-left:4px;font-size:.8rem;font-weight:650;letter-spacing:0;color:var(--muted)}
.match .when.live span{color:var(--bad)}
.match .when b{font-size:1.2rem;font-weight:850;letter-spacing:-.01em;white-space:nowrap;font-variant-numeric:tabular-nums}
.match .side{display:flex;align-items:baseline;gap:8px;margin-top:6px}
.match .side svg{flex:none;width:11px;height:11px}
.match .side>span{min-width:0;color:var(--ink-2)}
.match .side b{color:var(--fg)}
.goals{display:block;font-weight:650;color:var(--fg)}
.story{list-style:none;margin:10px 0 0;padding:0}
.story li{padding:7px 0;border-top:1px solid var(--line)}
.more-of{margin:10px 0 -8px;border-top:1px solid var(--line)}
.more-of+.more-of{margin-top:8px}
.more-of summary{padding:11px 0;font-weight:700;cursor:pointer;-webkit-tap-highlight-color:transparent}
.more-of[open]{padding-bottom:10px}
.more-of .story{margin:0}
.asks{border-color:#f0d58c;background:#fff6dc}
.week ol{list-style:none;margin:6px 0 0;padding:0}
.week li{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:5px 0}
.week li span:first-child{min-width:0;font-weight:650}
.week li span:last-child{flex:none;color:var(--ink-2);font-variant-numeric:tabular-nums}
.week .me span{font-weight:800;color:var(--fg)}
.asks h2,.own h2,.week h2,.challenges h2{font-size:1.06rem;margin:0}
.challenges>.muted{margin:6px 0 0}
.challenges ol{list-style:none;margin:4px 0 0;padding:0}
.challenges li{padding:10px 0 2px}
.challenges li+li{border-top:1px solid var(--line)}
.challenges p{margin:0}
.challenges .what{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
.challenges .what>span:first-child{min-width:0}
.challenges .what>span:last-child{flex:none;font-weight:650;color:var(--ink-2)}
.challenges .tag{margin-left:4px}
.asks ul,.own ul{list-style:none;margin:0;padding:0}
.asks li,.own li{position:relative;padding:9px 0 3px}
.asks li a,.own li a{color:var(--fg)}
.asks li a::after,.own li a::after{content:"";position:absolute;inset:0}
.own li{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:2px 10px}
.forms{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;margin:16px 0 24px}
.forms>details{flex:1 1 150px;min-width:0;margin:0}
.forms>details[open]{flex-basis:100%}
.forms summary{list-style:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.forms summary::-webkit-details-marker{display:none}
.forms summary h2{display:flex;align-items:center;margin:0}
.forms [open]>summary{margin:-18px -18px 0;padding:16px 18px 12px}
.forms [open]>summary h2::after{content:"\\2212";margin-left:auto;font-weight:400;color:var(--muted)}
.forms>:not([open]){padding:0;border:0;background:none;box-shadow:none}
.forms>:not([open])>summary{padding:.95em 10px;border-radius:999px;background:var(--card);box-shadow:inset 0 0 0 1.5px var(--line),0 4px 0 var(--line);transition:transform .15s ease}
.forms>:not([open])>summary h2{justify-content:center;font-size:1rem;line-height:1.2}
.forms>:not([open])>summary h2::after{content:none}
.forms>.prooff:not([open])>summary{background:var(--mint);color:var(--mint-ink);box-shadow:0 4px 0 var(--mint-2),0 12px 26px -6px rgba(36,212,168,.55)}
.forms>:not([open])>summary:active{transform:translateY(3px)}
.tabs{gap:7px;margin:0 0 14px}
.top+.tabs{margin-top:16px}
.tabs a{padding:8px 13px;font-weight:650}
.tabs a.now{background:var(--fg);border-color:var(--fg);color:#fff}
.threads li,.post{position:relative;border-radius:16px;padding:14px 16px;box-shadow:0 1px 2px rgba(28,31,44,.05)}
.threads li{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
.threads a.t::after{content:"";position:absolute;inset:0;border-radius:16px}
.threads .meta{flex:1 1 100%;margin:0}
.tag{margin-left:0;background:var(--sand-2);border-color:transparent;color:var(--ink-2)}
.tag.ok{background:#d9f7ec;border-color:transparent;color:#07614c}
.tag.wait{background:#ffe0e4;border-color:transparent;color:#7d1d2c}
.tag.you{background:#ffe7a3;border-color:transparent;color:#5c4100}
.post{padding:18px}
.post h1{font-size:clamp(1.45rem,5.6vw,1.9rem);margin-bottom:6px;text-wrap:wrap}
.post .meta .tag{margin-left:6px}
.back{margin:14px 0 12px}
.actions{align-items:flex-start}
@media (max-width:480px){main{padding-top:20px}.brandrow{flex-wrap:nowrap}.brandrow .brand{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.brandrow .brand::before{display:inline-block;margin-right:9px;vertical-align:middle}.host{flex:none}.match{font-size:15px}}
@media (prefers-reduced-motion:reduce){.forms summary{transition:none}}
`;

/** The most proofs each list of the first screen names. */
const SHOWN = 3;
/** The app's gold coin: some phones draw 🪙 in silver, which looks like a moon at this size. */
const COIN = '<svg class="coin" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="#d99a00"/><circle cx="10" cy="10" r="8" fill="#ffc928"/><circle cx="10" cy="10" r="5" fill="#eeab00"/></svg>';
const number = (n: number): string => n.toLocaleString('en-US');
const link = (thread: string, html: string): string => `<a href="/board/t/${encodeURIComponent(thread)}">${html}</a>`;
/** A name as it stands on the page; a match keeps its names as they were, so each is made one line first. */
export const named = (s: string): string => nameHtml(oneLineText(s));
/** The reader in a club's page: a person in it. Null for anyone else (an agent, a guest): they have the threads alone. */
export function clubPerson(o: Office, v: Viewer): string | null {
  return v.person && v.member && o.ids.people.get(v.person)?.kind === 'human' ? v.person : null;
}
/** A part of a card that is a press away. */
export const more = (what: string, html: string): string => `<details class="more-of"><summary>${what}</summary>${html}</details>`;
/** A number of coins in a sentence, by the world's own name for them. */
export const coins = (o: Office, n: number): string => `${number(n)} ${esc(o.cfg.office.currency?.name || 'coins')}`;

/** The person's numbers: level, coins, XP, and in a world that counts activity the minutes and the streak: the app's own
 *  (the feed's scores and activity). */
export function clubNumbers(o: Office, me: string, now: number): string {
  const b = o.balances(now).get(me);
  if (!b) return '';
  const c = o.cfg.office.currency, next = b.level.next_xp, name = o.cfg.rules.levels[b.level.n]?.name;
  const xp = `${number(b.xp)} XP${next === null ? '' : ` · ${number(next - b.xp)} to ${name ? named(name) : 'the next level'}`}`;
  const a = activityOn(o) ? o.activity.summary(me, now) : null;
  // (a number stays with its unit: on a narrow phone "10 h 45 min" may break after the h only)
  const cell = (what: string, value: string): string => `<div><dt>${what}</dt><dd>${value.replace(/(\d) /g, '$1\u00a0')}</dd></div>`;
  return `<section class="card my" aria-label="Your numbers"><p class="score"><span><b>Lv ${b.level.n}</b> ${named(b.level.name)}</span><span><b>${c?.symbol && c.symbol !== '🪙' ? esc(c.symbol) : COIN} ${number(b.coins)}</b> ${esc(c?.name || 'coins')}</span></p>
<progress max="1" value="${b.level.progress}" aria-hidden="true"></progress><p class="muted">${xp}</p>`
    + (a ? `<dl>${cell('today', minutesWords(a.today.minutes))}${cell('this week', minutesWords(a.week.minutes))}${cell('streak', `🔥 ${a.streak.days} ${a.streak.days === 1 ? 'day' : 'days'}`)}</dl>${fewer(o, me, a)}` : '') + '</section>';
}

/** Why fewer of this week's minutes count than were done, in one sentence (the XP above is of the counted ones); ''
 *  when all of them count. */
function fewer(o: Office, me: string, { week, today }: Summary): string {
  if (week.counted >= week.minutes) return '';
  const r = o.activity.rules, days = o.activity.days(me, week.start, today.date), { photo, peer } = r.percent;
  const less = (s: 'photo' | 'peer'): boolean => r.percent[s] < 100 && days.some((d) => (d.sources[s] || 0) > 0);
  const why = less('photo') && less('peer') && photo === peer ? [say(o.cfg.world.theme, 'a proof\'s minutes count at {0} %', photo)]
    : [less('photo') ? `a photo's minutes count at ${photo} %` : '', less('peer') ? `minutes without a photo count at ${peer} %` : ''];
  if (days.some((d) => countedMinutes(d.sources, { ...r, daily_cap_minutes: Infinity }) > r.daily_cap_minutes)) why.push(`at most ${r.daily_cap_minutes} min a day count`);
  return `<p class="muted why">${week.minutes} min this week, counted as ${week.counted}: ${why.filter(Boolean).join(', and ')}.</p>`;
}

/** The proofs that wait for this person's Approve, the first posted first: each a link to its page, with the photo and
 *  the button. */
export function toApprove(o: Office, v: Viewer): string {
  const list = activityOn(o) ? o.activity.proofs.toApprove(v) : [];
  if (!list.length) return '';
  const rows = list.slice(0, SHOWN).map((p) => `<li>${link(p.thread, `${nameHtml(o.ids.name(p.person))}'s ${p.minutes} min of ${esc(kindWords(p.kind))}${p.source === 'peer' ? ', no photo: can you confirm it?' : ': look and approve'}`)}</li>`);
  if (list.length > SHOWN) rows.push(`<li><a href="/board?filter=waiting">All ${list.length}</a></li>`);
  const theme = o.cfg.world.theme;
  return `<section class="card asks"><h2>${list.length === 1 ? say(theme, '1 proof to approve') : say(theme, '{0} proofs to approve', list.length)}</h2><ul>${rows.join('')}</ul></section>`;
}

/** This person's own last proofs of the days that still pay, as the app's My activity lists them: each a link to its
 *  page, with where it stands. A decided one is in no other list of the first screen (board.ts, Open). */
export function ownProofs(o: Office, v: Viewer): string {
  const list = activityOn(o) ? o.activity.proofs.mine(v).slice(0, SHOWN) : [];
  if (!list.length) return '';
  const rows = list.map((p) => `<li>${link(p.thread, `${p.minutes} min of ${esc(kindWords(p.kind))}, ${dayName(p.date)}`)}${proofTag(o.cfg.world.theme, { proof: { state: p.state } }, false, true)}</li>`);
  return `<section class="card own"><h2>${say(o.cfg.world.theme, 'Your proofs')}</h2><ul>${rows.join('')}</ul></section>`;
}
