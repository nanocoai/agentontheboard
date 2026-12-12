// The one-line rule (the schemas' $defs/oneLine, the same in office.yaml's schema and the feed's): no control
// character, no line break and no direction control. Names follow it, and so do the words a theme sets. The rule is
// read from office.yaml's schema, so the server's check of a document (the generated validators) and its cleaning of a
// name it is given are one rule. A service that writes a server's config (a hosting service) imports this file to
// clean the names it writes by the same rule.
//
// Clean on input, strict on output: a name a person cannot fix (a sign-in's name claim, a GitHub profile, a name typed
// in a form, where an invisible mark cannot be seen) is cleaned (oneLineName), never refused; a name a person writes in
// office.yaml is refused in words (config.ts oneLineError).
import officeSchema from '../schema/office.schema.json' with { type: 'json' };

/** The rule's pattern, as the schemas write it. */
export const ONE_LINE_PATTERN: string = officeSchema.$defs.oneLine.pattern;
const FITS = new RegExp(ONE_LINE_PATTERN, 'u');
/** The direction controls the rule refuses: the embeddings and overrides (U+202A-202E), the isolates (U+2066-2069) and
 *  the marks (LRM U+200E, RLM U+200F, ALM U+061C). Each is invisible. */
export const DIRECTION = /[\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c]/u;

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

/** A name as people see it, from text a person cannot fix: on one line (oneLineText), without half of a surrogate
 *  pair, spaces made one, none at either end, and at most `max` UTF-16 code units when given, cut between whole
 *  characters as people see them (an emoji with its joiners stays whole or goes). '' when nothing is left. */
export function oneLineName(v: unknown, max?: number): string {
  if (typeof v !== 'string') return '';
  const s = oneLineText(v).replace(/[\ud800-\udfff]/gu, '').replace(/\s+/g, ' ').trim();
  if (max === undefined || s.length <= max) return s;
  let out = '';
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)) {
    if (out.length + segment.length > max) break;
    out += segment;
  }
  return out.trim();
}
