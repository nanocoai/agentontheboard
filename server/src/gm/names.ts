// The names the Game Master writes (spec/docs/game-master.md, The week's facts): short and plain, for the AI service
// and the board. A display name is the person's own text, so only its letters count: an emoji, a digit, a symbol
// or a long sentence in it never reaches the AI service or a post. And the name nobody else may have: "Game Master"
// (a person or an agent named so could pass as it).

/** A name's word, at most (characters). */
export const NAME_CHARS = 20;
/** The word the texts use for someone whose name has no letters (never their id). */
export const NO_NAME = 'Player';

/** Words from the config (names, teams, the world) as the texts take them: no markup, no mention, no link. */
export const plain = (s: string): string => s.replace(/[^\p{L}\p{M}0-9 .,'’&–-]+/gu, ' ').replace(/\s+/g, ' ').trim();

/** A display name's words: letters (any script) with the hyphens and apostrophes inside them. Everything else
 *  (emoji, digits, symbols, punctuation, invisible characters and letters that draw as a blank, U+3164) parts words. */
export function nameWords(s: string): string[] {
  return s.normalize('NFC').replace(/(?=\p{M})\p{Default_Ignorable_Code_Point}/gu, '').replace(/[^\p{L}\p{M}'’-]+|\p{Default_Ignorable_Code_Point}+/gu, ' ').split(' ')
    .map((w) => w.replace(/^[\p{M}'’-]+|['’-]+$/gu, ''))
    .filter((w) => /\p{L}/u.test(w));
}
const cap = (w: string): string => Array.from(w).slice(0, NAME_CHARS).join('');
const initial = (w: string): string => (Array.from(w)[0] || '').toLocaleUpperCase();

/** Short names of people, one each and all different: the first word of each one's name ("Ana"); with the initial
 *  of the last word when another has the same first word ("Ana S."); numbered after that ("Ana S. 2", by id). A
 *  name with no letters is "Player". Never an id. */
export function shortNames(people: Array<{ id: string; name: string }>): Map<string, string> {
  const words = new Map(people.map((p) => [p.id, nameWords(p.name)]));
  const first = (id: string): string => cap(words.get(id)![0] ?? NO_NAME);
  const out = new Map<string, string>();
  const byFirst = new Map<string, string[]>();
  for (const p of [...people].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const k = first(p.id).toLocaleLowerCase();
    byFirst.set(k, [...(byFirst.get(k) || []), p.id]);
  }
  for (const ids of byFirst.values()) {
    if (ids.length === 1) { out.set(ids[0], first(ids[0])); continue; }
    const seen = new Map<string, number>();
    for (const id of ids) {
      const w = words.get(id)!;
      const name = w.length > 1 ? `${first(id)} ${initial(w[w.length - 1])}.` : first(id);
      const n = (seen.get(name.toLocaleLowerCase()) || 0) + 1;
      seen.set(name.toLocaleLowerCase(), n);
      out.set(id, n === 1 ? name : `${name} ${n}`);
    }
  }
  return out;
}

/** Letters that look like Latin letters, as they are in lower case and without marks: those of Unicode's confusables
 *  (UTS #39: Cyrillic а and о, Greek Μ and ρ, Armenian, Cherokee, Lisu, ɡ...), the small capitals, and a few that
 *  fancy-text tools use. */
const LOOK_ALIKES: Record<string, string> = {
  g: 'ƍɡɢԍցᏻᶃꓖꮐᘜ',
  a: 'ɑαаᗅᴀꓮꭤꭺ𐊠𖽀ᗩ',
  m: 'μϻмᗰᛖᴍⲙꓟꮇ𐊰𐌑𐰡',
  e: 'εеҽᴇⴹꓰꗋꬲꭼ𐊆𑣆𑣎ᗴ',
  s: 'ƽѕտടჽⴝꓢꕶꜱꮥꮪ𐊖𐑈𑣁𖫖𖼺ᔕ',
  t: 'τтߠᴛⲧㄒ丅ꓔꔋꭲ𐊗𐊱𐌕𑣜𖼊𝍳',
  r: 'ɍʀгᖇᴦⲅꓣꭇꭈꭱꮁꮢ𐓜𖨙𖼵',
  b: 'ƅьʙꮟᑲᖯвβ',
  c: 'ςсᴄⲥ',
  d: 'ԁᑯ',
  f: 'ꜰ',
  h: 'һհʜн',
  i: 'іιɩıɪ',
  j: 'јϳᴊ',
  k: 'κкᴋ',
  l: 'ӏʟǀ',
  n: 'ɴпոη',
  o: 'оοօᴏσⲟ',
  p: 'рρᴘⲣ',
  q: 'ԛզ',
  u: 'υսᴜ',
  v: 'νѵᴠ',
  w: 'ԝѡᴡω',
  x: 'хχ',
  y: 'уүγʏ',
  z: 'ᴢζ',
};
const LATIN_OF = new Map(Object.entries(LOOK_ALIKES).flatMap(([l, xs]) => Array.from(xs, (x) => [x, l] as const)));
/** The letter a boxed or circled letter shows (🅰, 🅐), else null. */
const boxed = (c: string): string | null => {
  const cp = c.codePointAt(0)!, base = cp >= 0x1f170 && cp <= 0x1f189 ? 0x1f170 : cp >= 0x1f150 && cp <= 0x1f169 ? 0x1f150 : 0;
  return base ? String.fromCharCode(97 + cp - base) : null;
};
/** A name as it looks, to compare names (the reserved name; a person's name with a manager's or an agent's, or with a
 *  word of a proof's reason): other forms of a letter (full-width, bold, circled) as the letter, lower case, without
 *  accents, without invisible characters and letters that draw as a blank (U+3164), look-alikes as the letters they
 *  look like, and only its letters and digits. */
export function nameSkeleton(s: string): string {
  // the capitals whose small letter looks like another letter go first: Greek Η, Ν and Υ look like H, N and Y, their
  // η, ν and υ like n, v and u
  const capitals = s.normalize('NFKD').replace(/[ΗΝΥ]/gu, (c) => (c === 'Η' ? 'h' : c === 'Ν' ? 'n' : 'y'));
  return Array.from(capitals.toLowerCase().replace(/[\p{M}\p{Default_Ignorable_Code_Point}]/gu, ''), (c) => LATIN_OF.get(c) ?? boxed(c) ?? c)
    .join('').replace(/[^\p{L}\p{N}]+/gu, '');
}
/** A text as it looks, for the word checks of a text (texts.ts checkText): each letter as the Latin letter it looks
 *  like, in its case ("pаssword" with a Cyrillic а, full-width "ｐａｓｓｗｏｒｄ", "PАSSWORD" with a Cyrillic А), other
 *  forms of a letter (bold, circled) as the letter, without accents and invisible characters. The rest stays as it is;
 *  the length may change. */
export function latinLooks(s: string): string {
  const capitals = s.normalize('NFKD').replace(/[ΗΝΥ]/gu, (c) => (c === 'Η' ? 'H' : c === 'Ν' ? 'N' : 'Y'));
  return Array.from(capitals.replace(/[\p{M}\p{Default_Ignorable_Code_Point}]/gu, ''), (c) => {
    const low = c.toLowerCase(), l = LATIN_OF.get(low) ?? boxed(c);
    return l == null ? c : low === c ? l : l.toUpperCase();
  }).join('');
}
/** A name's forms as it looks (nameSkeleton), as it is written and in lower case: a Greek capital may look like
 *  another letter than its small letter (Ν like N, ν like v), and "νίκος" is Νίκος in another case. None for a name
 *  with no letters or digits. */
export function nameLooks(s: string): string[] {
  return [...new Set([nameSkeleton(s), nameSkeleton(s.toLowerCase())])].filter(Boolean);
}
const sameLook = (a: readonly string[], b: readonly string[]): boolean => a.some((x) => b.includes(x));
/** Whether `name` is a person's of `people` as it looks (nameLooks), in any case, whole or as the texts shorten it
 *  (its first word: shortNames): an agent or the world's manager never takes a person's name ("Checked by Bob
 *  Example", "Checked by Bоb" with a Cyrillic о). A name with no letters or digits is nobody's. */
export function isPersonName(name: string, people: ReadonlyArray<{ kind: string; name: string }>): boolean {
  const k = nameLooks(name);
  return k.length > 0 && people.some((p) => p.kind === 'human' && (sameLook(k, nameLooks(p.name)) || sameLook(k, nameLooks(nameWords(p.name)[0] ?? ''))));
}
/** Whether `name` is an agent's of `people`, whole, as it looks (nameLooks), in any case: the world's manager never
 *  takes an agent's name ("Checked by Mint" would read as the work of the agent Mint). */
export function isAgentName(name: string, people: ReadonlyArray<{ kind: string; name: string }>): boolean {
  const k = nameLooks(name);
  return k.length > 0 && people.some((p) => p.kind === 'agent' && sameLook(k, nameLooks(p.name)));
}
/** The Game Master's own name, as nobody else may have it: any case, any spaces, hyphens, dots, emoji or symbols
 *  around or inside it ("game  master", "GAME-MASTER", "🎲 Game Master"), any accents, invisible characters and
 *  look-alike letters ("Gаmе Mаstеr" with Cyrillic а and е, "ɡame Master", "GameㅤMaster"). */
export function isGameMasterName(s: unknown): boolean {
  return typeof s === 'string' && nameSkeleton(s) === 'gamemaster';
}
/** The first of the names given that someone may have (not empty, not the Game Master's), else "Player". */
export function allowedName(...names: Array<string | null | undefined>): string {
  for (const n of names) if (n && n.trim() && !isGameMasterName(n)) return n;
  return NO_NAME;
}
