// The one-line rule (the schemas' $defs/oneLine, the same in office.yaml's schema and the feed's): no control
// character, no line break and no direction control. Names follow it, and so do the words a theme sets. The rule is
// read from office.yaml's schema, so the server's check of a document (the generated validators) and its cleaning of a
// name it is given are one rule. A service that writes a server's config (a hosting service) imports this file to
// clean the names it writes by the same rule.
//
// Clean on input, strict on output: a name a person cannot fix (a sign-in's name claim, a GitHub profile, a name typed
// in a form, where an invisible mark cannot be seen) is cleaned (oneLineName), never refused; a name a person writes in
// office.yaml is refused in words (config.ts oneLineError).
//
// A name inside a sentence is isolated (nameIn: FSI before it, PDI after it), so a right-to-left name does not turn the
// words and numbers around it ("Ana beat <Hebrew name> 6–4" would show "4–6"). The feed's one-line sentences (an
// event's text, a wait's, a ledger line's, a commentary line, a title) follow the sentence rule (the feed schema's
// $defs/sentenceLine: oneLine, but with the three direction marks and the isolates FSI and PDI): the feed cleans each
// on its way out (sentenceLineText), and so does a refusal.
import officeSchema from '../schema/office.schema.json' with { type: 'json' };

/** The rule's pattern, as the schemas write it. */
export const ONE_LINE_PATTERN: string = officeSchema.$defs.oneLine.pattern;
const FITS = new RegExp(ONE_LINE_PATTERN, 'u');
/** The direction controls the rule refuses: the embeddings and overrides (U+202A-202E), the isolates (U+2066-2069) and
 *  the marks (LRM U+200E, RLM U+200F, ALM U+061C). Each is invisible. */
export const DIRECTION = /[\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c]/u;

/** The sentence rule's pattern, as the feed schema writes it ($defs/sentenceLine; test/one-line.test.ts keeps the two
 *  the same): oneLine, but a sentence may hold the three direction marks (LRM U+200E, RLM U+200F, ALM U+061C) and the
 *  isolates around a name (FSI U+2068, PDI U+2069). It still refuses the embeddings and overrides (U+202A-202E) and the
 *  other isolates (LRI U+2066, RLI U+2067). */
export const SENTENCE_LINE_PATTERN = '^[^\\u0000-\\u001f\\u007f-\\u009f\\u2028-\\u202e\\u2066\\u2067]*$';
const SENTENCE_FITS = new RegExp(SENTENCE_LINE_PATTERN, 'u');
/** The first strong isolate (FSI) and the isolate's end (PDI): a name in a sentence stands between them (nameIn). */
export const FSI = '\u2068', PDI = '\u2069';
const LRM = '\u200e', RLM = '\u200f', ALM = '\u061c', LRI = '\u2066', RLI = '\u2067';
/** The most isolates a sentence holds one inside another (a name is one); sentenceLineText drops deeper ones. The apps
 *  keep the same (WorldWords.ISOLATE_DEPTH). */
export const ISOLATE_DEPTH = 4;
/** A letter of a script written from right to left: Hebrew, Arabic, Syriac, Thaana, N'Ko, Samaritan, Mandaic and the
 *  Arabic supplements (U+0590 to U+08FF), the Hebrew and Arabic presentation forms, and the blocks of the other planes
 *  that hold only right-to-left scripts (U+10800 to U+10FFF: Hanifi Rohingya and others; U+1E800 to U+1EFFF: Adlam
 *  and others). The same ranges as the apps' (WorldWords._rtl_letter). */
const RTL_LETTER = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;
/** The characters that give a text its direction, as first and last code points in hex: the letters of every script,
 *  and the signs that count as letters (a flag, a Roman numeral, a circled or a squared letter, the digits of the Indic
 *  and other scripts, the Hebrew maqaf, geresh and gershayim, the Arabic question mark): Unicode's bidirectional
 *  classes L, R and AL, as Godot's text server reads them (a pattern here has no name for them). Which way one reads:
 *  RTL_LETTER. A range may go over code points that no character has yet, and over marks that combine with its script's
 *  letters: no text starts with those. The same list as the apps' (WorldWords.STRONG; test/one-line.test.ts compares
 *  the two). */
export const STRONG = '41-5a 61-7a aa b5 ba c0-d6 d8-f6 f8-2b8 2bb-2c1 2d0-2d1 2e0-2e4 2ee 370-373 376-37d 37f 386 '
  + '388-3f5 3f7-589 5be-5f4 608 60b 60d 61b-64a 66d-6d5 6e5-6e6 6ee-6ef 6fa-7f5 7fa-88f 8a0-8c9 904-9f1 9f4-9fa '
  + '9fc-af0 af9-bf2 c05-c77 c7f-e33 e40-f38 f40-138f 13a0-13fd 1401-167f 1681-169a 16a0-17da 17dc-17e9 1810-191e '
  + '1946-19da 1a00-1fbc 1fbe 1fc2-1fcc 1fd0-1fdb 1fe0-1fec 1ff2-1ffc 2071 207f 2090-209c 2102 2107 210a-2113 2115 '
  + '2119-211d 2124 2126 2128 212a-212d 212f-2139 213c-213f 2145-2149 214e-214f 2160-2188 2336-237a 2395 249c-24e9 '
  + '26ac 2800-28ff 2c00-2ce4 2ceb-2cf3 2d00-2dde 3005-3007 3021-3029 3031-3035 3038-303c 3041-3096 309d-309f '
  + '30a1-30fa 30fc-31bf 31f0-321c 3220-324f 3260-327b 327f-32b0 32c0-32cb 32d0-3376 337b-33dd 33e0-33fe 3400-4dbf '
  + '4e00-a48c a4d0-a60c a610-a66e a680-a6f7 a722-a787 a789-a822 a830-a837 a840-a873 a882-ab69 ab70-fb28 fb2a-fbc2 '
  + 'fbd3-fd3d fd50-fd8f fd92-fdc7 fdf0-fdfc fe70-fefc ff21-ff3a ff41-ff5a ff66-ffdc 10000-10100 10102-1013f '
  + '1018d-1018e 101d0-102d0 10300-1091b 10920-10b35 10b40-10d23 10d4a-10d65 10d6f-10d8f 10e80-10ecf 10ed9-1104d '
  + '11066-11659 11680-11fd4 11fff-16fe1 16fe3-1bc9f 1ccd6-1ccef 1cf50-1d16c 1d183-1d1e8 1d2c0-1d2f3 1d360-1d6c0 '
  + '1d6c2-1d6da 1d6dc-1d6fa 1d6fc-1d714 1d716-1d734 1d736-1d74e 1d750-1d76e 1d770-1d788 1d78a-1d7a8 1d7aa-1d7c2 '
  + '1d7c4-1d7cb 1d800-1e2f9 1e4d0-1eebb 1f110-1f12e 1f130-1f169 1f170-1f1ac 1f1e6-1f251 20000-33479';
const STRONG_CHAR = new RegExp(`[${STRONG.split(' ').map((r) => r.split('-').map((h) => `\\u{${h}}`).join('-')).join('')}]`, 'u');

/** Whether a text fits the rule. */
export function fitsOneLine(s: string): boolean { return FITS.test(s); }

/** A text made to fit the rule, and nothing else changed: a direction control goes (it is invisible), any other
 *  character the rule refuses (a new line, a tab, another control character) becomes a space. */
export function oneLineText(s: string): string {
  if (FITS.test(s)) return s;
  let out = '';
  for (const c of s) out += FITS.test(c) ? c : DIRECTION.test(c) ? '' : ' ';
  return out;
}

/** A name with nothing to see in it: only characters that show nothing (the default-ignorable ones: the joiners, the
 *  zero-width space, the word joiner, the soft hyphen, the variation selectors, the Hangul fillers...), the braille
 *  blank (U+2800) and spaces. */
const NOTHING_TO_SEE = /^[\p{Default_Ignorable_Code_Point}\p{White_Space}\u2800]*$/u;

/** A name as people see it, from text a person cannot fix: on one line (oneLineText), without half of a surrogate
 *  pair, spaces made one (a narrow no-break space, U+202F in Mongolian, and the ideographic space, U+3000 in Chinese
 *  and Japanese, stay as they are), none at either end, and at most `max` UTF-16 code units when given, cut between
 *  whole characters as people see them (an emoji with its joiners stays whole or goes). '' when nothing is left, or
 *  nothing anyone can see (NOTHING_TO_SEE): the caller's fallback for an empty name then stands. */
export function oneLineName(v: unknown, max?: number): string {
  if (typeof v !== 'string') return '';
  const s = oneLineText(v).replace(/[\ud800-\udfff]/gu, '').replace(/[^\S\u202f\u3000]+/gu, ' ').trim();
  if (max === undefined || s.length <= max) return NOTHING_TO_SEE.test(s) ? '' : s;
  let out = '';
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)) {
    if (out.length + segment.length > max) break;
    out += segment;
  }
  out = out.trim();
  return NOTHING_TO_SEE.test(out) ? '' : out;
}

/** A name inside a sentence: isolated, FSI before it and PDI after it, so a right-to-left name (Hebrew, Arabic) does
 *  not turn the words and numbers around it (a score after it, a "!" at the sentence's end). The name is made one line
 *  first (oneLineText): it holds no direction control of its own, so the isolate stays whole. A name alone (a name tag,
 *  a list row, a form) needs none. A sentence that holds one goes out through sentenceLineText. */
export function nameIn(name: string): string {
  return FSI + oneLineText(name) + PDI;
}

/** People's own words inside a sentence of the server's (a thread's title, a change's reference): isolated as a name is,
 *  their own marks and isolates kept (sentenceLineText), where the two can read in two directions: when the words, or
 *  the sentence (`around`: a rule's text, which an office writes), have a letter of a right-to-left script. Any other
 *  words stay as they are. */
export function wordsIn(words: string, around = ''): string {
  return words && (RTL_LETTER.test(words) || RTL_LETTER.test(around)) ? FSI + sentenceLineText(words) + PDI : words;
}

/** 'L' for a strong left-to-right character or mark, 'R' for a right-to-left one, null for any other (a digit, a
 *  space, most punctuation, an emoji that is no flag and no letter). */
function strong(c: string): 'L' | 'R' | null {
  if (c === LRM) return 'L';
  if (c === RLM || c === ALM) return 'R';
  if (!STRONG_CHAR.test(c)) return null;
  return RTL_LETTER.test(c) ? 'R' : 'L';
}

/** A text's direction by its first strong character: the Unicode rule (`outside`: those inside an isolate do not
 *  count, and none at all gives left to right), or Godot's (ICU's ubidi_getBaseDirection: every one counts, also one
 *  inside an isolate; none gives the app's own direction, left to right). */
function firstStrong(s: string, outside: boolean): 'L' | 'R' {
  let depth = 0;
  for (const c of s) {
    if (c === FSI || c === LRI || c === RLI) depth++;
    else if (c === PDI) depth = Math.max(0, depth - 1);
    else if (!outside || depth === 0) {
      const d = strong(c);
      if (d) return d;
    }
  }
  return 'L';
}

/** Whether a sentence needs a direction mark in front: its first strong letter outside the isolates (the Unicode
 *  rule) and its first strong letter overall (Godot's rule) give two directions. A sentence that starts with a
 *  right-to-left name ("<FSI>Dana in Hebrew<PDI> joined 2 days ago.") is then laid out from right to left as a whole,
 *  also in an app that keeps the isolate. */
function needsMark(s: string): boolean {
  return firstStrong(s, true) !== firstStrong(s, false);
}

/** A sentence for the feed's one-line texts (an event's text, a subject's title, a wait's text, a ledger line's text
 *  and why, a commentary line, a news item's title, a challenge's title, a shop item's lock reason) and for a refusal,
 *  made to fit the sentence
 *  rule (SENTENCE_LINE_PATTERN), and nothing else changed:
 *  - a new line, a tab or another control character becomes a space, as in oneLineText; an embedding, an override and
 *    an isolate other than FSI ... PDI go (each is invisible), and so does half of a surrogate pair;
 *  - the isolates are balanced: a PDI with no open isolate goes, an isolate still open at the end is closed, and one
 *    deeper than ISOLATE_DEPTH goes with its PDI;
 *  - the three marks stay, and when the sentence needs it (needsMark), the mark of its own direction goes in front: LRM
 *    for a left-to-right sentence, RLM for a right-to-left one;
 *  - with `max`: at most `max` characters (code points, as the schema counts them) with the closing PDIs and the mark,
 *    cut after a whole character as people see it, never with an isolate left open. */
export function sentenceLineText(s: string, max?: number): string {
  let kept = '', depth = 0, deeper = 0;
  for (const c of s) {
    if (c === FSI) {
      if (depth >= ISOLATE_DEPTH) deeper++;
      else { depth++; kept += c; }
    } else if (c === PDI) {
      if (deeper > 0) deeper--;
      else if (depth > 0) { depth--; kept += c; }
    } else if (c.length === 1 && c >= '\ud800' && c <= '\udfff') {
      // half of a surrogate pair goes
    } else if (SENTENCE_FITS.test(c)) kept += c;
    else if (!DIRECTION.test(c)) kept += ' ';
  }
  kept += PDI.repeat(depth);
  const marked = (t: string): string => (needsMark(t) ? (firstStrong(t, true) === 'L' ? LRM : RLM) + t : t);
  const whole = marked(kept);
  if (max === undefined || [...whole].length <= max) return whole;
  let out = '', open = 0, size = 0;
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(kept)) {
    const next = segment === FSI ? open + 1 : segment === PDI ? open - 1 : open;
    const grown = size + [...segment].length;
    const closed = out + segment + PDI.repeat(next);
    if (grown + next + (needsMark(closed) ? 1 : 0) > max) break;
    out += segment;
    open = next;
    size = grown;
  }
  return marked(out + PDI.repeat(open));
}

/** A text of more lines the server writes with names in it (a board post of the Game Master's): each line as
 *  sentenceLineText makes it, so a line that starts with a right-to-left name gets its direction mark too. */
export function sentenceLinesText(s: string): string {
  return s.split('\n').map((l) => sentenceLineText(l)).join('\n');
}

/** A text as plain words, for a reader that takes them so (an AI: the AI service, an agent's tools): without the
 *  isolates around its names, or a person's own (U+2066 and U+2067 end with the same U+2069), and without the direction
 *  mark that sentenceLineText puts in front of a line. */
export function withoutIsolates(s: string): string {
  return s.replace(/[\u2066-\u2069]/g, '').replace(/^[\u200e\u200f]/gm, '');
}

/** JSON data with each text in it as plain words (withoutIsolates): what an agent gets (board/tool-result.ts). */
export function plainWords<T>(v: T): T {
  if (typeof v === 'string') return withoutIsolates(v) as T;
  if (Array.isArray(v)) return v.map(plainWords) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plainWords(x)])) as T;
  return v;
}
