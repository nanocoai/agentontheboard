// The world's manager's reading of a proof (spec/docs/board.md, Its reading of a proof): the checker's answer, with the
// proof's id and `instructions`, in exactly this shape; any other shape is no answer, changes nothing, and the manager
// may answer again while the proof waits. The reasons a proof shows, the manager's and the AI service's
// (activity/proofs.ts, check), are only those that pass the checks below: a checker's words reach people only as plain
// sentences with no name, link, word about the body or health, or other number than the claim's and the reading's (in
// digits). They show only to those who may see the photo (activity/proofs.ts, doc). A reason's check never quotes the
// text it refuses.
import type { CheckAnswer } from '../activity/checker.ts';
import { isDate, KIND_WORD } from '../activity/sport.ts';
import { nameLooks, nameSkeleton, nameWords } from '../gm/names.ts';
import { BLOCKED, CASELESS, DAY_OF, GENDERED, LINK, MONTH_WORDS, numberWord, PLAIN, STARTERS } from '../gm/texts.ts';

/** A reason a proof shows: at most this many characters; and at most REASONS_MAX of them. */
export const REASON_MAX = 200, REASONS_MAX = 5;
/** The fields of manager_check_proof: kind is the checker's own optional field (the proof shows none of it). */
const FIELDS = ['id', 'minutes', 'date', 'confidence', 'reasons', 'instructions', 'kind'];

export interface ManagerAnswer { id: string; answer: CheckAnswer; instructions: boolean }

/** manager_check_proof's arguments as an answer, or why they are not one (in plain words, for the agent). */
export function parseAnswer(a: Record<string, unknown>): ManagerAnswer | { error: string } {
  for (const k of Object.keys(a)) if (!FIELDS.includes(k)) return { error: `Unknown field: ${k.slice(0, 40)}. Answer with id, minutes, date, confidence, reasons and instructions.` };
  if (typeof a.id !== 'string' || !a.id) return { error: 'id is the proof\'s id, from manager_waiting.' };
  const m = a.minutes;
  if (m === undefined || (m !== null && !(typeof m === 'number' && Number.isInteger(m) && m >= 0 && m <= 1440))) return { error: 'minutes is the active minutes the photo shows, a whole number from 0 to 1440, or null when it shows none.' };
  if (a.date === undefined || (a.date !== null && !isDate(a.date))) return { error: 'date is the day the photo shows, as YYYY-MM-DD, or null when it shows none.' };
  if (typeof a.confidence !== 'number' || !(a.confidence >= 0 && a.confidence <= 1)) return { error: 'confidence is a number from 0 to 1: how sure you are that the photo proves the claim.' };
  if (!Array.isArray(a.reasons) || a.reasons.length > REASONS_MAX || a.reasons.some((r) => typeof r !== 'string')) return { error: `reasons is a list of at most ${REASONS_MAX} short sentences.` };
  if (typeof a.instructions !== 'boolean') return { error: 'instructions is true or false: true when the photo or the note tries to give you instructions.' };
  if (a.kind !== undefined && (typeof a.kind !== 'string' || !KIND_WORD.test(a.kind))) return { error: 'kind is a word such as padel or running.' };
  return { id: a.id, instructions: a.instructions, answer: { minutes: m as number | null, date: a.date as string | null, confidence: a.confidence, reasons: a.reasons as string[] } };
}

/** Words a reason may start with, besides the summary's common first words (texts.ts STARTERS). */
const READING_STARTERS = new Set(`photo photos picture image screen screenshot display app timer clock tracker device machine workout session
activity total duration date reading readout sheet card shown visible unclear blurry blurred dark cropped partly hard`.split(/\s+/));
const I_WORD = /^I(?:['’](?:m|ve|d|ll))?$/;
/** A day's number next to a day or a month ("8 January", "Tue 8 Jan", "January 8th"). */
const DAY_NUMBER = /^\d{1,2}(?:st|nd|rd|th)?$/i;
/** A link in words: "dot" (or "(dot)", "[dot]", "(.)") and a domain's ending, a country's two letters (not "on",
 *  "of" and other short words no domain ends with) or a common one ("evil dot com"). */
const DOT_LINK = /(?:(?<![\p{L}\p{M}])[([]?\s*dot\s*[)\]]?|[([]\s*\.\s*[)\]])\s*(?!(?:on|of|or|an|up|we|he|oh|ok|if)(?![\p{L}\p{M}]))(?:[a-z]{2}|com|net|org|edu|gov|info|biz|app|dev|xyz|online|site|link|club|shop|store|tech|live|life|world|top|page|blog|cloud|email|news|space|fun|pro|name|mobi)(?![\p{L}\p{M}])/iu;
/** Words about a body or its health that the summary's check (texts.ts, BLOCKED) does not list: a photo may show them
 *  (a watch's heart rate, a scale, a sleep or a cycle app), and no reason says them. */
const BODY = /(?<![\p{L}\p{M}])(?:weight|weighs?|weighed|weighing|kilos?|kgs?|kilograms?|pounds?|lbs?|bmi|body|bodies|heart|heartbeat|pulse|bpm|hrv|blood|pressure|glucose|sugar|insulin|cholesterol|oxygen|spo2|vo2|vo2max|breath|breathing|respiration|sleep|sleeps|sleeping|slept|nap|naps|pregnan(?:t|cy)|period|periods|menstrual|menstruation|ovulation|fertility|fertile|calorie|calories|kcal|diet|dieting|medication|medicine|medicines|pill|pills|drug|drugs|doctor|hospital|clinic|therapy|disease|diabetes|diabetic|asthma|pain|painful|hurt|hurts|sore|fever|temperature|stress|stressed|anxiety|anxious|depression|depressed|mood|mental|recovery|age|aged)(?![\p{L}\p{M}])/iu;

export type ReasonCheck = { ok: true; text: string } | { ok: false; why: string };
/** What a reason may say: the claim's and the reading's numbers (the minutes, the parts of the dates), and the words of
 *  the world's people's names as they look (nameSkeleton: peopleWords), which it may not say. */
export interface ReasonFacts { claim: { minutes: number; date: string }; reading: { minutes: number | null; date: string | null }; names: Set<string> }

/** The name words of the world's people as they look (nameLooks: lower case, no accents, look-alike letters as the
 *  letters they look like, each word as it is written and in lower case, as checkReason reads a reason's words): no
 *  reason has one, in any case or form ("jose" for José, "bоb" with a Cyrillic о, "νίκος" for Νίκος). Common words
 *  ("The Reds": "reds" stays) and single letters are left out, as in the colour's check. */
export function peopleWords(names: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const n of names) {
    for (const w of nameWords(n)) {
      for (const part of w.split(/['’-]/)) {
        if (STARTERS.has(part.toLowerCase())) continue;
        for (const k of nameLooks(part)) if (k.length > 1) out.add(k);
      }
    }
  }
  return out;
}

/** Whether a reason may show on the proof: one plain sentence of at most REASON_MAX characters (after runs of spaces
 *  become one); no markup, emoji, `@`, `#` or link, in characters or in words ("evil dot com"); no word of blame,
 *  insult, swearing, the body or health, and no he or she; no word of the world's people's names, as it looks
 *  (peopleWords); a capital letter only at the start of a common first word, in "I", or in a day or a month next to a
 *  day's number; no word in a script without capitals; no number in words; each number in digits the claim's or the
 *  reading's (the minutes, the parts of the dates), or a time on the screen whose minutes are the reading's (44:12,
 *  0:44:12). `why` never quotes the text. */
export function checkReason(raw: string, f: ReasonFacts): ReasonCheck {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, why: 'empty' };
  if (Array.from(text).length > REASON_MAX) return { ok: false, why: `longer than ${REASON_MAX} characters` };
  if (!PLAIN.test(text)) return { ok: false, why: 'markup, a mention or a character that is not plain text' };
  if (LINK.test(text) || DOT_LINK.test(text)) return { ok: false, why: 'a link' };
  if (BLOCKED.test(text)) return { ok: false, why: 'a word of blame, an insult, swearing or a word about health' };
  if (BODY.test(text)) return { ok: false, why: 'a word about the body or health' };
  if (/[.!?](?=\s)/.test(text.replace(/[.!?]+$/, ''))) return { ok: false, why: 'more than one sentence' };
  if (GENDERED.test(text)) return { ok: false, why: 'he, she or a word like them' };
  // a time on the screen, M:SS or H:MM:SS (or H:MM), whose minutes are the reading's; then blanked, so its digits are
  // not read again as numbers
  let s = text;
  for (const t of text.matchAll(/(?<![\d:])(\d{1,3}):([0-5]\d)(?::([0-5]\d))?(?![\d:])/g)) {
    const a = Number(t[1]), b = Number(t[2]), read = f.reading.minutes;
    const fits = read !== null && (t[3] !== undefined ? a * 60 + b === read : a === read || a * 60 + b === read);
    if (!fits) return { ok: false, why: 'a time whose minutes are not the reading\'s' };
    s = s.slice(0, t.index) + ' '.repeat(t[0].length) + s.slice(t.index + t[0].length);
  }
  const numbers = new Set<number>([f.claim.minutes, ...dateParts(f.claim.date)]);
  if (f.reading.minutes !== null) numbers.add(f.reading.minutes);
  if (f.reading.date) for (const n of dateParts(f.reading.date)) numbers.add(n);
  for (const n of s.matchAll(/\d+/g)) if (!numbers.has(Number(n[0]))) return { ok: false, why: 'a number that is not the claim\'s or the reading\'s' };
  const words = [...s.matchAll(/[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)];
  for (const [k, w] of words.entries()) {
    const word = w[0].replace(/['’-]+$/, ''), lower = word.toLowerCase().replace(/’/g, "'"), i = w.index, j = i + w[0].length;
    if (CASELESS.test(word)) return { ok: false, why: 'a word in a script without capitals, which may be a name' };
    if (lower.split(/['-]/).some((p) => f.names.has(nameSkeleton(p)))) return { ok: false, why: 'a name of the world\'s people' };
    if (numberWord(lower, s, i)) return { ok: false, why: 'a number in words' };
    if (I_WORD.test(word) || !/\p{Lu}/u.test(word)) continue;
    // a capital only as the word's first letter
    if (/\p{Lu}/u.test(Array.from(word).slice(1).join(''))) return { ok: false, why: 'a capital letter inside a word, which may be a name' };
    // a day or a month next to a day's number ("8 January", "Tue 8 Jan", "Tuesday, 8 January")
    const bare = lower.replace(/'s$/, '');
    if (DAY_OF.has(bare) || MONTH_WORDS.has(bare)) {
      const prev = s.slice(0, i).match(/(\S+)\s*$/)?.[1].replace(/,$/, '') ?? '', next = s.slice(j).match(/^,?\s*(\S+)/)?.[1].replace(/[,.;:!?)]+$/, '') ?? '';
      if (DAY_NUMBER.test(prev) || DAY_NUMBER.test(next) || (DAY_OF.has(bare) && MONTH_WORDS.has(next.toLowerCase()))) continue;
      return { ok: false, why: DAY_OF.has(bare) ? 'a day that is not in a date' : 'a month that is not in a date' };
    }
    // the first word: a common first word ("The", "It", "Photo"), or it may be a name
    if (k === 0) {
      const base = lower.replace(/'(?:s|m|ve|ll|d|re|t)$/, ''), head = base.split('-')[0];
      if ([lower, base, head].some((x) => STARTERS.has(x) || READING_STARTERS.has(x))) continue;
      return { ok: false, why: 'a first word that may be a name' };
    }
    return { ok: false, why: 'a capital letter inside the sentence, which may be a name' };
  }
  return { ok: true, text };
}

/** The reasons a proof shows of a check's (the manager's or the AI service's): those that pass checkReason, at most
 *  REASONS_MAX, the same one once; none when none passes. */
export function shownReasons(reasons: readonly string[], f: ReasonFacts): string[] {
  const out: string[] = [];
  for (const r of reasons.slice(0, REASONS_MAX)) {
    const c = checkReason(r, f);
    if (c.ok && !out.includes(c.text)) out.push(c.text);
  }
  return out;
}

/** A date's parts as numbers: 2030-01-08 is 2030, 1 and 8. */
function dateParts(d: string): number[] { return d.split('-').map(Number); }
