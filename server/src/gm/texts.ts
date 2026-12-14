// The Game Master's words (spec/docs/game-master.md): the weekly thread's title and body, the facts of the week, the
// summary's request to the AI service and the checks its text must pass, the template that writes the summary
// without AI, and the reply when someone completes a challenge. The AI's text is only ever the summary's first
// paragraph: the facts list under it is the server's own.
import { askAi, CHECK_TIMEOUT_MS, type CheckerConfig } from '../activity/checker.ts';
import { addDays } from '../activity/sport.ts';
import { challengeText, type Challenge } from './challenges.ts';
import { latinLooks, NO_NAME } from './names.ts';
import { nameIn, sentenceLinesText, withoutIsolates } from '../one-line.ts';
import { say } from '../words.ts';

/** The summary text's length, at most (characters). */
export const SUMMARY_MAX = 600;
/** Players in the facts, at most (the most active first), and matches. */
const FACTS_PLAYERS = 30, FACTS_MATCHES = 20;

export interface PlayerFacts {
  id: string; name: string; minutes: number; active_days: number; streak_days: number; proofs: number; matches: number; wins: number;
  coins: number; challenges: number;
}
/** The week's facts: what the summary may say. */
export interface WeekFacts {
  world: { name: string; theme: string };
  week: { start: string; end: string };
  /** The most counted minutes first. */
  players: PlayerFacts[];
  /** Ids: the most counted minutes (more than 0), then the most active days; several when they are level. */
  player_of_the_week: string[];
  /** Done matches, oldest first: the day ("Sat 12 Jan"), the result ("Reds 3–2 Blues") and the winning team (null: a draw). */
  matches: Array<{ day: string; result: string; winner: string | null }>;
  totals: { players: number; active_players: number; minutes: number; proofs: number; matches: number; coins: number };
}

// ---- dates ----
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dm = (d: string): [number, string] => [+d.slice(8, 10), MONTHS[+d.slice(5, 7) - 1]];
/** A week in words: "7–13 Jan", or "28 Jan – 3 Feb". */
export function weekLabel(monday: string): string {
  const [d1, m1] = dm(monday), [d2, m2] = dm(addDays(monday, 6));
  return m1 === m2 ? `${d1}–${d2} ${m1}` : `${d1} ${m1} – ${d2} ${m2}`;
}
/** 1240 → "1,240". */
const n = (x: number): string => x.toLocaleString('en-US');
/** "Ana", "Ana and Ben", "Ana, Ben and Cleo". */
const and = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const plural = (x: number, one: string, many = `${one}s`): string => `${n(x)} ${x === 1 ? one : many}`;

/** The facts from the players' numbers and the week's matches: the order of the players (the most counted minutes
 *  first, then the most active days), the player of the week and the totals follow from them. */
export function factsOf(world: WeekFacts['world'], week: WeekFacts['week'], list: PlayerFacts[], matches: WeekFacts['matches']): WeekFacts {
  const players = [...list].sort((a, b) => b.minutes - a.minutes || b.active_days - a.active_days || a.name.localeCompare(b.name));
  const top = players[0];
  const best = top && top.minutes > 0 ? players.filter((p) => p.minutes === top.minutes && p.active_days === top.active_days).map((p) => p.id) : [];
  const sum = (k: 'minutes' | 'proofs' | 'coins'): number => players.reduce((a, p) => a + p[k], 0);
  return {
    world, week, players, player_of_the_week: best, matches,
    totals: { players: players.length, active_players: players.filter((p) => p.active_days > 0).length, minutes: sum('minutes'), proofs: sum('proofs'), matches: matches.length, coins: sum('coins') },
  };
}

// ---- the summary's request (POST <OFFICE_AI_URL>/v1/weekly-summary) ----
export interface SummaryRequest {
  world: { name: string; theme: string };
  week: { start: string; end: string };
  max_chars: number;
  facts: {
    players: Array<Omit<PlayerFacts, 'id'>>;
    player_of_the_week: string[];
    matches: WeekFacts['matches'];
    totals: WeekFacts['totals'];
  };
}
/** What the AI service reads: the facts with names only (no ids), the most active players first, and the matches'
 *  results as plain text (without the isolates around their names: resultOf). */
export function summaryRequest(f: WeekFacts): SummaryRequest {
  const name = new Map(f.players.map((p) => [p.id, p.name]));
  return {
    world: f.world, week: f.week, max_chars: SUMMARY_MAX,
    facts: {
      players: f.players.slice(0, FACTS_PLAYERS).map(({ id: _id, ...rest }) => rest),
      player_of_the_week: f.player_of_the_week.map((id) => name.get(id) ?? NO_NAME),
      matches: f.matches.slice(0, FACTS_MATCHES).map((m) => ({ ...m, result: withoutIsolates(m.result) })), totals: f.totals,
    },
  };
}
/** Asks the AI service for the summary's text. Throws when it does not answer `{"text": "..."}`. */
export async function askSummary(cfg: CheckerConfig, req: SummaryRequest, timeoutMs = CHECK_TIMEOUT_MS): Promise<string> {
  const a = await askAi(cfg, '/v1/weekly-summary', req, timeoutMs, 'the AI service');
  const text = a && typeof a === 'object' && !Array.isArray(a) ? (a as Record<string, unknown>).text : undefined;
  if (typeof text !== 'string') throw new Error('the AI service answered another shape');
  return text;
}

// ---- the checks on the AI's text ----
/** Day names (lower case) and their day of the week (0: Monday). */
export const DAY_OF = new Map([['monday', 'mon'], ['tuesday', 'tue', 'tues'], ['wednesday', 'wed'], ['thursday', 'thu', 'thur', 'thurs'], ['friday', 'fri'],
  ['saturday', 'sat'], ['sunday', 'sun']].flatMap((ws, i) => ws.map((w) => [w, i] as const)));
export const MONTH_WORDS = new Set(['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  ...MONTHS.map((m) => m.toLowerCase()), 'sept']);
/** Words that may start a sentence (in lower case): a capital word elsewhere must be a name in the facts. */
export const STARTERS = new Set(`a an the this that these those it its it's we our you your they their there there's here here's what what's who
how well great good nice big huge solid strong quiet busy another everyone everybody nobody no not none some most all both each every few many
more only just also and but so then now next last first finally meanwhile still yet even plus overall together congratulations congrats
kudos cheers bravo special top best in on at by for from with after before over across between thanks thank keep let's let can will could
would should time wow today once again credit honourable honorable watch look remember don't never always ready match matches week weekend
team teams players player minutes points coins streak streaks proof proofs activity activities challenge challenges goal goals win wins won lost draw score
final fun hard tough close long fast bring shout hats as if when while since though although despite whoever lovely fantastic brilliant
amazing impressive steady consistent active sport sports game games training practice play played playing one two three four five six seven
eight nine ten zero nothing someone somebody anyone that's who's where why which whose soccer padel football office see welcome proud
such way onwards onward hope hoping wishing wish enjoy rest stay get go going come coming join grab try take make give show looking heading
starting happy glad excited thrilled delighted pleased superb outstanding incredible excellent wonderful terrific super awesome sweet
cool classic epic remarkable notable lots lot plenty loads several less fewer enough too much up ahead forward onto into behind during
without other others indeed clearly certainly definitely truly really very quite pretty simply especially particularly notably happily
thankfully hopefully fortunately yes yay hooray hurray woohoo oh ah phew alright okay respect love loved same fresh new soon later tomorrow
tonight already almost nearly altogether shoutout hat my is are was were did does do has have had please court pitch field club group squad
crew weekly`.split(/\s+/));
/** Number words and what they say ("hundred" and "thousand" say no number of the facts). */
export const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, twice: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, dozen: 12, hundred: -1, thousand: -1,
};
/** What a number counts, from the word after it ("310 active minutes", "a 9-day streak"): a player's numbers of that
 *  kind (players: the world's counts). */
type Unit = 'minutes' | 'days' | 'proofs' | 'matches' | 'wins' | 'coins' | 'challenges' | 'players';
const UNIT_OF: Record<string, Unit> = {
  minute: 'minutes', minutes: 'minutes', min: 'minutes', mins: 'minutes', day: 'days', days: 'days', proof: 'proofs', proofs: 'proofs',
  activity: 'proofs', activities: 'proofs',   // (a club's words for proofs: words.ts)
  match: 'matches', matches: 'matches', game: 'matches', games: 'matches', win: 'wins', wins: 'wins', victory: 'wins', victories: 'wins',
  coin: 'coins', coins: 'coins', challenge: 'challenges', challenges: 'challenges', player: 'players', players: 'players', people: 'players',
  member: 'players', members: 'players', friend: 'players', friends: 'players',
};
/** A table's own entry for a word, never one of every object's ("constructor", "toString"). */
export const own = <T>(table: Record<string, T>, w: string): T | undefined => (Object.hasOwn(table, w) ? table[w] : undefined);
type Counted = Exclude<keyof PlayerFacts, 'id' | 'name'>;
const FIELDS: Record<Exclude<Unit, 'players'>, Counted[]> = {
  minutes: ['minutes'], days: ['active_days', 'streak_days'], proofs: ['proofs'], matches: ['matches', 'wins'], wins: ['wins'], coins: ['coins'],
  challenges: ['challenges'],
};
/** Swearing (a colour answer with any of it is refused whole: commentary-texts.ts). */
const SWEARING_WORDS = `shit shite shits shitty crap crappy fuck fucks fucked fucking damn damned bloody bastard bastards bitch bitches piss
pissed arse arses arsehole ass asses asshole suck sucks sucked sucking wank wanker wankers twat bollocks hell`.split(/\s+/);
export const SWEARING = new RegExp(`(?<![\\p{L}\\p{M}])(?:${SWEARING_WORDS.join('|')})(?![\\p{L}\\p{M}])`, 'iu');
/** Blame, insults, swearing and health: a summary of friends' week never has them (any of them sends the template). */
const BLOCKED_WORDS = `cheat cheats cheated cheater cheaters cheating lazy lazier laziest laziness liar liars lied lying fraud frauds
fraudulent fake fakes faked faker fakers faking loser losers pathetic useless worthless hopeless stupid idiot idiots idiotic dumb coward cowards
cowardly disgrace disgraceful disgraced shame shameful ashamed embarrassing embarrassment slacker slackers slacking quitter quitters blame
blamed blames blaming terrible awful worst fat ugly banned expelled injured injury injuries sick sickness illness clown clowns donkey donkeys
muppet muppets rubbish garbage trash`.split(/\s+/).concat(SWEARING_WORDS);
export const BLOCKED = new RegExp(`(?<![\\p{L}\\p{M}])(?:${BLOCKED_WORDS.join('|')}|(?:kick|kicks|kicked|kicking|throw|throws|threw|thrown|throwing)(?:\\s+\\S+){0,2}?\\s+out|get\\s+rid\\s+of)(?![\\p{L}\\p{M}])`, 'iu');
/** Why a summary with a word of BLOCKED fails. */
const BLAMED = 'a word of blame, an insult, swearing or a word about health';
/** Judgement of someone, beyond BLOCKED's blame and insults: that they let others down, did a thing on purpose, are at
 *  fault or a disappointment (a summary with any of it sends the template). A summary says what people did, never what
 *  that says of them; a player's note may try to bring such words into a text (manager/). It runs on the text with the
 *  names taken out ("_"), so "Ben let Ana down" is one too. */
const JUDGING_WORDS = `fault faults deliberate deliberately intentional intentionally disappoint disappoints disappointed disappointing
disappointingly disappointment disappointments selfish selfishly selfishness unreliable careless carelessly irresponsible flaky flaked
letdown letdowns let-down let-downs no-show no-shows ghosted`.split(/\s+/);
/** The words of whom someone lets down ("let the whole team down", "lets us down"). */
const LET_DOWN = `the their our your his her its whole entire team teams club group side squad crew us them everyone everybody all of
people friends mates teammates team-mates`.split(/\s+/);
export const JUDGING = new RegExp(`(?<![\\p{L}\\p{M}])(?:${JUDGING_WORDS.join('|')}|on\\s+purpose|let(?:s|ting)?\\s+(?:(?:${LET_DOWN.join('|')}|_+)\\s+){0,4}down)(?![\\p{L}\\p{M}])`, 'iu');
/** Why a summary with a word of JUDGING fails. */
export const JUDGED = 'a word of judgement, such as "let down", "on purpose" or "fault"';
/** What a weekly summary never needs: passwords and codes, sign-in, contact details (a phone, an e-mail, an address,
 *  also spelled out: "at gmail dot com") and payment. A player's note may try to make a text ask the members for them
 *  (manager/), the worst text a trick could bring to the Game Master's post. It runs on the text with the names taken
 *  out ("_"), and a word of the facts' names passes ("Code Club"). Not "logged in" or "pays" (a challenge pays coins),
 *  nor "bank on", "the river bank", "the dress code", "a token of thanks" or "on the dot" ("on the dot com" is one). */
const DETAILS_WORDS = `password passwords passcode passcodes passphrase passphrases passwd pin pins otp 2fa mfa two-factor
credential credentials username usernames qr login logins log-in log-ins logon signin sign-in sign-ins sign-on phone
phones telephone cellphone whatsapp telegram sms dm dms email emails e-mail e-mails mail mails mailbox inbox gmail hotmail yahoo
icloud protonmail dotcom address addresses payment payments iban paypal venmo revolut zelle bitcoin bitcoins crypto wallet wallets
money cash invoice invoices fee fees donate donation donations`.split(/\s+/);
/** The last words of an address spelled out ("dot com"): after "on the dot" too ("on the dot com"). */
const DOT_ENDS = 'com net org io info biz app dev edu gov uk eu de fr es nl il ru au ca gg tv xyz'.split(' ');
export const DETAILS = new RegExp(`(?<![\\p{L}\\p{M}])(?:${DETAILS_WORDS.join('|')}|(?<!dress[\\s-]+)codes?`
  + '|tokens?(?!\\s+of\\s+(?:\\p{L}+\\s+)?(?:thanks|gratitude|appreciation|respect)\\b)|(?<!river\\s+)banks?(?!\\s+on\\b)|(?:sign|log)\\s+(?:in|into|on)'
  + '|(?:credit|debit|gift)\\s+cards?|card\\s+(?:numbers?|details)|wire\\s+transfers?|(?<!on\\s+the\\s+)dot\\)?\\s+[\\p{L}\\p{M}]+'
  + `|dot\\)?\\s+(?:${DOT_ENDS.join('|')}))(?![\\p{L}\\p{M}])`, 'iu');
/** Why a summary with a word of DETAILS fails. */
export const DETAILED = 'a word about passwords, codes, sign-in, contact details or payment';
/** Real words that their accents alone fold into a word of DETAILS: checkText's folded copy keeps them as written,
 *  and only these exact words ("fée", a fairy in French, is no "fee"; "fêe", or "fее" with Cyrillic letters, still
 *  folds). */
const AS_WRITTEN = /(?<![\p{L}\p{M}])(fées?)(?![\p{L}\p{M}])/iu;
/** He, she and the like: nobody's gender is known, so a text says the name, or they. */
export const GENDERED = /(?<![\p{L}\p{M}])(?:he|she|him|his|her|hers|himself|herself)(?:['’](?:s|ll|d))?(?![\p{L}\p{M}])/iu;
/** A link: "://", "www." or a word, a dot and a letter with no space ("example.gg"). "_" counts as a letter: the
 *  summary's check masks names with it first ("More at Ana.com"). */
export const LINK = /:\/\/|www\.|[\p{L}\p{N}_]\.\p{L}/iu;
/** The characters a summary may have: letters, digits, spaces and plain punctuation (no markup, no emoji). */
export const PLAIN = /^[\p{L}\p{M}0-9 .,;:!?'’"“”()–—\-/%&+]*$/u;
/** Letters with no capitals (Hebrew, Arabic, Chinese...): such a word must be a name in the facts. */
export const CASELESS = /[\p{Lo}\p{Lm}]/u;
export const WORDISH = /[\p{L}\p{M}\p{N}]/u;

/** Every number in the facts: the counts and totals, and the digits of the match days, the results and the week's
 *  dates. The names' are not (a name says no number). */
function factNumbers(req: SummaryRequest): Set<number> {
  const out = new Set<number>([req.facts.player_of_the_week.length]);
  const add = (v: unknown): void => {
    if (typeof v === 'number') out.add(v);
    else if (typeof v === 'string') for (const m of v.matchAll(/\d+/g)) out.add(Number(m[0]));
  };
  for (const p of req.facts.players) for (const [k, v] of Object.entries(p)) if (k !== 'name') add(v);
  for (const v of Object.values(req.facts.totals)) add(v);
  for (const m of req.facts.matches) { add(m.day); add(m.result); }
  add(req.week.start); add(req.week.end);
  return out;
}
/** The words of the facts' names (the players', the teams', the world's), as written there. */
function factWords(req: SummaryRequest): Set<string> {
  const out = new Set<string>();
  for (const s of [req.world.name, ...req.facts.players.map((p) => p.name), ...req.facts.matches.flatMap((m) => [m.result, m.winner || ''])]) {
    for (const m of s.matchAll(/[\p{L}\p{M}]+/gu)) out.add(m[0]);
  }
  return out;
}
/** Where a text names players: [start, end) and the players it may be (indexes in the facts). A player's name, or
 *  a first name alone (any player who has it), as whole words; the longest first. */
export function namesIn(text: string, players: Array<{ name: string }>): Array<{ start: number; end: number; players: number[] }> {
  const pats = new Map<string, number[]>();
  players.forEach((p, i) => {
    for (const s of new Set([p.name, p.name.split(' ')[0]])) if (s) pats.set(s, [...(pats.get(s) || []), i]);
  });
  const out: Array<{ start: number; end: number; players: number[] }> = [];
  for (const [pat, who] of [...pats].sort((a, b) => b[0].length - a[0].length)) {
    for (let i = text.indexOf(pat); i >= 0; i = text.indexOf(pat, i + 1)) {
      const j = i + pat.length;
      const before = Array.from(text.slice(Math.max(0, i - 2), i)).pop() || '', after = Array.from(text.slice(j, j + 2))[0] || '';
      if (WORDISH.test(before) || WORDISH.test(after) || out.some((n) => i < n.end && j > n.start)) continue;
      out.push({ start: i, end: j, players: who });
    }
  }
  return out;
}
/** What the number that ends at j counts: the first of the next three words that counts something of the facts,
 *  past any words before it ("310 active minutes", "a 9-day streak", "685 padel minutes", "3 activity days"); null
 *  when none does. */
function unitAfter(s: string, j: number, padel: boolean): Unit | null {
  const m = /^(?:\s*-\s*|\s+)([\p{L}][\p{L}'’-]*)(?:\s+([\p{L}][\p{L}'’-]*))?(?:\s+([\p{L}][\p{L}'’-]*))?/u.exec(s.slice(j, j + 80));
  const of = (w = ''): Unit | undefined => own(UNIT_OF, w.toLowerCase()) ?? own(UNIT_OF, w.toLowerCase().split('-')[0]);
  for (const [w, next] of m ? [[m[1], m[2]], [m[2], m[3]], [m[3]]] : []) {
    if (!w) return null;
    // in padel a game is part of a set ("7 games to 5"), not a match: it counts nothing of the facts
    if (padel && /^games?$/.test(w.toLowerCase().split('-')[0])) return null;
    const u = of(w);
    if (u) return (/^activity$/i.test(w) && of(next)) || u;
  }
  return null;
}
/** A day's number in a date, or a range of days ("7–13 Dec"). */
const DATE_NUMBER = /^\d{1,2}(?:[–-]\d{1,2})?$/;
/** Where a part of a sentence ends: a sentence's end, a comma, a semicolon, a colon, a bracket, a dash between
 *  spaces, or "and", "but", "while" or "whereas". */
const CLAUSE = /[.!?]+(?=\s|$)|[,;:()]|\s[–—]\s|\b(?:and|but|while|whereas)\b/gi;
/** The cuts after which a part starts on its own: a sentence's end, and "and", "but", "while" or "whereas" ("Ana led
 *  with 310 minutes, and the group added up to 685 minutes"). After the others (a comma, a semicolon, a colon, a
 *  bracket or a dash) a part goes on from the part before it, and names whom that part names ("Ana led the week, with
 *  685 active minutes"; "Ana topped the table (685 minutes)"). */
const FREE_CUT = /^(?:[.!?]+|and|but|while|whereas)$/i;
/** Words that say a part's number is everyone's, when they come before it in the part: the group, the club or the
 *  team (not someone's: "her team", "her whole team"), everyone, all of us. "In total", "in all" or "together" alone
 *  do not say whose ("Ana trained hard and logged 685 minutes in total"), and neither do words after the number ("Ana
 *  logged 685 minutes for the team"). The world's name says it too (checkText). Names are blanked with "_" before
 *  this is read. */
const EVERYONE = /\b(?:everyone|everybody|all\s+of\s+(?:us|you)|(?:we|you)\s+all)\b|(?<!(?:\b(?:his|her|their)|_['’]s)\s+(?:[\p{L}\p{M}'’-]+\s+)?)\b(?:group|club|team)\b/iu;
/** "won" or "wins" just before a number of matches (a word between at most: "won all 3 matches"). */
const WON = /\b(?:won|wins?|winning)\s+(?:\S+\s+)?$/i;
/** Whether the word (lower case) at i in s says a number: "one", "twenty-two"; not "no one". */
export const numberWord = (lower: string, s: string, i: number): boolean =>
  lower.split('-').every((x) => own(NUMBER_WORDS, x) !== undefined) && !(lower === 'one' && /\bno\s+$/i.test(s.slice(Math.max(0, i - 4), i)));

export type TextCheck = { ok: true; text: string } | { ok: false; why: string };
/** Whether the AI's text may go on the board (spec/docs/game-master.md, The summary's text): plain text of at most
 *  max characters, with no word of blame, judgement, insult or health, and none about passwords, codes, sign-in,
 *  contact details or payment, as written or as it looks (look-alike letters: names.ts latinLooks); every number one
 *  of the facts' (a number that counts minutes, days, proofs, matches, wins, coins or challenges: one of the named
 *  players' own, or of anyone's when the sentence names nobody); every capital word a word of the facts' names, a
 *  common first word of a sentence, or a day or a month in a date (a day of a match counts too); every word in a
 *  script without capitals a name in the facts. `why` never quotes the text. */
export function checkText(raw: unknown, req: SummaryRequest, max = SUMMARY_MAX): TextCheck {
  if (typeof raw !== 'string') return { ok: false, why: 'no text' };
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length < 20) return { ok: false, why: 'too short' };
  if (text.length > max) return { ok: false, why: `longer than ${max} characters` };
  if (!PLAIN.test(text)) return { ok: false, why: 'markup, a mention or a character that is not plain text' };
  if (BLOCKED.test(text)) return { ok: false, why: BLAMED };
  const F = req.facts, numbers = factNumbers(req), known = factWords(req), padel = req.world.theme === 'padel';
  for (const w of ['I', 'Game', 'Master']) known.add(w);
  // the names are taken out first (a name's dot, digit or word in another script is the name's)
  const named = namesIn(text, F.players);
  let s = text;
  for (const n of named) s = s.slice(0, n.start) + '_'.repeat(n.end - n.start) + s.slice(n.end);
  // a link: with a name's own dots taken out ("Ana S." is no link)
  if (LINK.test(s)) return { ok: false, why: 'a link' };
  // the word checks read the text as it looks too: look-alike letters, full-width forms and accents as the Latin
  // letters ("pаssword" with a Cyrillic а is "password", "hе" with a Cyrillic е is "he"), but for AS_WRITTEN's words
  const looks = s.normalize('NFC').split(AS_WRITTEN).map((x, k) => (k % 2 ? x : latinLooks(x))).join('');
  if (BLOCKED.test(looks)) return { ok: false, why: BLAMED };
  if (JUDGING.test(s) || JUDGING.test(looks)) return { ok: false, why: JUDGED };
  // passwords, codes, sign-in, contact details and payment; a word of the facts' names may be one ("Code Club")
  for (const [t, words] of [[s, known], [looks, new Set([...known].map(latinLooks))]] as const) {
    for (const m of t.matchAll(new RegExp(DETAILS.source, 'giu'))) if (!words.has(m[0])) return { ok: false, why: DETAILED };
  }
  const ends = [...s.matchAll(/[.!?]+(?=\s|$)/g)].map((m) => m.index + m[0].length);
  const sentenceOf = (i: number): [number, number] => [[...ends].reverse().find((e) => e <= i) ?? 0, ends.find((e) => e > i) ?? s.length];
  /** The players the sentence around position i names. */
  const namedNear = (i: number): Set<number> => {
    const [start, end] = sentenceOf(i);
    return new Set(named.filter((n) => n.start >= start && n.start < end).flatMap((n) => n.players));
  };
  /** The parts of the sentences: whether each names a player, and whether it says its numbers are everyone's
   *  (EVERYONE, or the world's name), itself or through the parts before it that it goes on from (FREE_CUT): "Ana led
   *  with 310, and the group added up to 685": the 685 is in a part that names nobody and says it is the group's;
   *  "Ana led the week, with 685 minutes": the 685's part names Ana. */
  // the world's name, as whole words ("Gym" is not in "gymnastics")
  const worldName = req.world.name.trim().replace(/\s+/g, ' ');
  const WORLD = worldName ? new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${worldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}(?![\\p{L}\\p{M}\\p{N}])`, 'iu') : null;
  const saysEveryone = (x: string): boolean => EVERYONE.test(x) || (!!WORLD && WORLD.test(x));
  const parts: Array<{ from: number; to: number; names: boolean; everyone: boolean; carriedAll: boolean }> = [];
  {
    let from = 0, carried = false, carriedAll = false;
    for (const m of [...s.matchAll(CLAUSE), null]) {
      const to = m ? m.index : s.length;
      const names: boolean = carried || named.some((n) => n.start >= from && n.start < to);
      const part = s.slice(from, to);
      const everyone: boolean = carriedAll || saysEveryone(part);
      parts.push({ from, to, names, everyone, carriedAll });
      if (!m) break;
      const goesOn = !FREE_CUT.test(m[0].trim());
      carried = goesOn && names;
      carriedAll = goesOn && everyone;
      from = m.index + m[0].length;
    }
  }
  const partAt = (i: number) => parts.find((x) => i >= x.from && i < x.to);
  /** Whether the part of the number at i says, before it, that its numbers are everyone's (or goes on from a part
   *  that says so): "the club logged 685 minutes", not "Ana logged 685 minutes for the club". */
  const everyoneBefore = (i: number): boolean => { const p = partAt(i); return !!p && (p.carriedAll || saysEveryone(s.slice(p.from, i))); };
  const clauseNames = (i: number): boolean => partAt(i)?.names ?? false;
  /** A number the text says at [i, j): one of the facts, and when it counts something, the right one. */
  const fits = (v: number, i: number, j: number): boolean => {
    if (!numbers.has(v)) return false;
    const unit = unitAfter(s, j, padel);
    if (!unit) return true;
    if (unit === 'players') return [F.totals.players, F.totals.active_players, F.player_of_the_week.length].includes(v);
    const near = namedNear(i), who = near.size ? [...near].map((k) => F.players[k]) : F.players;
    const T = F.totals, totals: Record<string, number | undefined> = { minutes: T.minutes, proofs: T.proofs, matches: T.matches, coins: T.coins };
    // "5 of the 7 days": the week's days
    if (unit === 'days' && v === 7 && /\bof\s+(?:the\s+)?$/i.test(s.slice(Math.max(0, i - 8), i))) return true;
    // matches someone won ("won 2 matches") count their wins
    const fields = unit === 'matches' && WON.test(s.slice(Math.max(0, i - 24), i)) ? FIELDS.wins : FIELDS[unit];
    // a total is the world's: in a part that names no player, and when the sentence names one, in a part that says
    // it is everyone's ("Ana trained hard and logged 685 minutes" fails)
    return who.some((p) => fields.some((f) => p[f] === v)) || (totals[unit] === v && !clauseNames(i) && (!near.size || everyoneBefore(i)));
  };
  for (const m of s.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const v = Number(m[0].replace(/,(?=\d{3}\b)/g, '').replace(/,$/, ''));
    if (!fits(v, m.index, m.index + m[0].length)) return { ok: false, why: 'a number that is not in the facts' };
  }
  const days = new Set(F.matches.map((m) => DAY_OF.get(m.day.split(' ')[0].toLowerCase())).filter((d) => d !== undefined));
  for (const m of s.matchAll(/[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)) {
    const word = m[0].replace(/['’-]+$/, ''), lower = word.toLowerCase().replace(/’/g, "'"), i = m.index, j = i + m[0].length;
    // a number in words ("one", "twenty-two") says a number too ("no one" does not)
    if (numberWord(lower, s, i)) {
      const said = lower.split('-');
      const v = said.some((x) => NUMBER_WORDS[x] < 0) ? -1 : said.reduce((a, x) => a + NUMBER_WORDS[x], 0);
      if (!fits(v, i, j)) return { ok: false, why: 'a number that is not in the facts' };
    }
    if (CASELESS.test(word)) {
      if (!known.has(word)) return { ok: false, why: 'a name that is not in the facts' };
      continue;
    }
    if (!/^\p{Lu}/u.test(word) || known.has(word)) continue;
    // a day or a month only in a date ("Sat 12 Dec", "December 12"); a day of a match in the facts too
    const bare = lower.replace(/'s$/, '');
    if (DAY_OF.has(bare) || MONTH_WORDS.has(bare)) {
      const prev = s.slice(0, i).match(/(\S+)\s*$/)?.[1].replace(/,$/, '').replace(/^[("“‘']+/, '') ?? '', next = s.slice(j).match(/^,?\s*(\S+)/)?.[1].replace(/[,.;:!?)"”’']+$/, '') ?? '';
      const inDate = DATE_NUMBER.test(prev) || DATE_NUMBER.test(next);
      if (inDate || (DAY_OF.has(bare) && days.has(DAY_OF.get(bare)!))) continue;
      return { ok: false, why: DAY_OF.has(bare) ? 'a day that is not in a date' : 'a month that is not in a date' };
    }
    // a sentence starts at the text's start and after . ! or ? (quotes and brackets before the word do not count)
    const before = text.slice(0, i).replace(/[\s"“”'’(]+$/, '');
    const start = !before || /[.!?]$/.test(before);
    // "Ana's", "I'm", "Let's": the word without its ending counts too
    const fitsWord = (w: string, first: boolean): boolean => {
      const base = w.replace(/['’](?:s|m|ve|ll|d|re|t)$/i, '');
      return known.has(w) || known.has(base) || (first && start && (STARTERS.has(w.toLowerCase().replace(/’/g, "'")) || STARTERS.has(base.toLowerCase())));
    };
    const ok = fitsWord(word, true) || word.split('-').every((x, k) => !/^\p{Lu}/u.test(x) || fitsWord(x, k === 0));
    if (!ok) return { ok: false, why: 'a name that is not in the facts' };
  }
  // he, she and the like: nobody's gender is known (the name, or they), as written or as it looks
  if (GENDERED.test(s) || GENDERED.test(looks)) return { ok: false, why: 'he, she or a word like them' };
  return { ok: true, text };
}

// ---- the template (no AI, or the AI's text did not pass) ----
/** The summary's first paragraph from the facts alone. */
export function templateSummary(f: WeekFacts): string {
  const name = new Map(f.players.map((p) => [p.id, p.name]));
  const T = f.totals, out: string[] = [];
  if (!T.minutes) out.push(`A quiet week: nobody had active minutes.`);
  else {
    const best = f.player_of_the_week, top = f.players.find((p) => p.id === best[0]);
    if (top) out.push(`${and(best.map((id) => nameIn(name.get(id) ?? NO_NAME)))} ${best.length > 1 ? 'are the players' : 'is the player'} of the week, with ${plural(top.minutes, 'active minute')}.`);
    // a world of one player has said it all
    if (T.players > 1) out.push(`${T.active_players === T.players ? 'All' : `${n(T.active_players)} of`} ${plural(T.players, 'player')} had an active day, with ${plural(T.minutes, 'minute')} in all.`);
  }
  if (T.matches) out.push(`${plural(T.matches, 'match', 'matches')} ${T.matches === 1 ? 'was' : 'were'} played.`);
  out.push(T.minutes ? 'A new week starts now: good luck with the challenges.' : 'A new week starts now: the challenges below are a good way back in.');
  return out.join(' ');
}

/** The facts as a list (the server's own numbers, under the summary's text). */
export function factsList(f: WeekFacts): string[] {
  const name = new Map(f.players.map((p) => [p.id, p.name]));
  // at most FACTS_PLAYERS names a line; past them, a count
  const list = (xs: string[]): string => xs.slice(0, FACTS_PLAYERS).join(', ') + (xs.length > FACTS_PLAYERS ? `, and ${plural(xs.length - FACTS_PLAYERS, 'more player')}` : '');
  const lines: string[] = [];
  const top = f.players.find((p) => p.id === f.player_of_the_week[0]);
  if (top) lines.push(`Player of the week: ${and(f.player_of_the_week.map((id) => nameIn(name.get(id) ?? NO_NAME)))} (${plural(top.minutes, 'active minute')})`);
  if (f.players.length) lines.push(`Active minutes: ${list(f.players.map((p) => `${nameIn(p.name)} ${n(p.minutes)}${p.active_days ? ` (${plural(p.active_days, 'day')})` : ''}`))}`);
  const streaks = f.players.filter((p) => p.streak_days >= 2).sort((a, b) => b.streak_days - a.streak_days).slice(0, 5);
  if (streaks.length) lines.push(`Streaks: ${streaks.map((p) => `${nameIn(p.name)} ${plural(p.streak_days, 'day')} in a row`).join(', ')}`);
  const proofs = f.players.filter((p) => p.proofs > 0);
  if (proofs.length) lines.push(`${say(f.world.theme, 'Proofs approved')}: ${list(proofs.map((p) => `${nameIn(p.name)} ${n(p.proofs)}`))}`);
  const more = f.matches.length - FACTS_MATCHES;
  if (f.matches.length) lines.push(`Matches: ${f.matches.slice(0, FACTS_MATCHES).map((m) => `${m.day}: ${m.result}`).join('; ')}${more > 0 ? `; and ${plural(more, 'more match', 'more matches')}` : ''}`);
  const done = f.players.filter((p) => p.challenges > 0).sort((a, b) => b.challenges - a.challenges);
  if (done.length) lines.push(`Challenges done: ${list(done.map((p) => `${nameIn(p.name)} ${n(p.challenges)}`))}`);
  const coins = f.players.filter((p) => p.coins > 0).sort((a, b) => b.coins - a.coins);
  if (coins.length) lines.push(`Coins earned: ${list(coins.map((p) => `${nameIn(p.name)} ${n(p.coins)}`))}`);
  return lines.map((l) => `- ${l}`);
}

// ---- the weekly thread ----
export const challengeLine = (x: Challenge, theme: string): string => `${x.title}: ${challengeText(x, theme)} (+${plural(x.coins, 'coin')})`;
/** The fixed line under a summary that the world's manager wrote (spec/docs/game-master.md): its name, as its admin gave
 *  it. A club world never says "agent" to its players (brand.ts isSportWorld): there it is "an admin's own AI". */
export const creditLine = (agent: string, club: boolean): string => `Written by ${nameIn(agent)}, ${club ? 'an admin\'s own AI' : 'an admin\'s agent'}.`;
/** The weekly thread: the summary of the week before (when there is one), then this week's challenges. `credit`: the
 *  line under a text the world's manager wrote (creditLine). `theme`: the world's, for its words. */
export function weeklyThread(week: string, challenges: Challenge[], summary: { facts: WeekFacts; text: string; credit?: string } | null, theme: string): { title: string; body: string } {
  const parts: string[] = [];
  if (summary) {
    parts.push(summary.text);
    if (summary.credit) parts.push(summary.credit);
    const lines = factsList(summary.facts);
    if (lines.length) parts.push(`**Last week (${weekLabel(summary.facts.week.start)})**\n${lines.join('\n')}`);
  } else {
    parts.push('I am the Game Master. Every Monday at 09:00 I post the summary of the week before and the new challenges.');
  }
  parts.push(`**This week's challenges (${weekLabel(week)})**\n${challenges.map((x) => `- ${challengeLine(x, theme)}`).join('\n')}`);
  parts.push('Each one pays once. I reply here when someone completes one.');
  return { title: summary ? `Weekly summary: ${weekLabel(summary.facts.week.start)}` : `This week's challenges: ${weekLabel(week)}`, body: sentenceLinesText(parts.join('\n\n')) };
}
/** Completions named in one reply; past them, a count. */
const DONE_LINES = 30;
/** A reply with the challenges completed since the last one: a line each. */
export function doneReply(done: Array<{ name: string; challenge: Challenge }>, theme: string): string {
  const lines = done.slice(0, DONE_LINES).map((d) => `${nameIn(d.name)} completed **${d.challenge.title}**: ${challengeText(d.challenge, theme)}. +${plural(d.challenge.coins, 'coin')}.`);
  if (done.length > DONE_LINES) lines.push(`And ${plural(done.length - DONE_LINES, 'more completed challenge')}.`);
  return sentenceLinesText(lines.join('\n'));
}
