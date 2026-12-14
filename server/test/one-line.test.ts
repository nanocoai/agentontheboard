// Names on one line (src/one-line.ts, the schemas' oneLine: no control character, line break or direction control).
// Clean on input, strict on output: a name nobody can fix (a sign-in's name claim, a GitHub profile, a name typed in
// the admin page or the setup, the overrides file kept from before) is cleaned and never refused; a name office.yaml
// writes is refused in plain words. Whatever comes in, the config and the documents the apps read carry names that fit
// the spec. The tests write their invisible and right-to-left characters as escapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as validators from '../src/generated/validators.js';
import { ONE_LINE_PATTERN, SENTENCE_LINE_PATTERN, DIRECTION, FSI, PDI, ISOLATE_DEPTH, STRONG, fitsOneLine, nameIn, oneLineName, oneLineText, sentenceLineText, wordsIn } from '../src/one-line.ts';
import { loadConfig, ConfigError } from '../src/config.ts';
import { nameFromClaims } from '../src/auth.ts';
import { AgentTokens } from '../src/board/tokens.ts';
import { adminEdit } from '../src/admin.ts';
import { officeDoc } from '../src/setup.ts';
import { snapshot } from '../src/feed.ts';
import { discovery } from '../src/http.ts';
import { Board, type Ctx } from '../src/board/board.ts';
import { leagueDoc } from '../src/activity/league.ts';
import type { Office } from '../src/office.ts';
import { BASE_CONFIG, ROOT, SPEC_V0, specErrors, tempConfig, testOffice } from './helpers.ts';

const HEBREW = '\u05d3\u05e0\u05d4', ARABIC = '\u0633\u0627\u0631\u0629', SCIENTIST = '\u{1f469}\u200d\u{1f52c}';
/** Names a sign-in, a profile or a form can bring, and what is kept of each: the marks nobody sees go, a line break or
 *  another control character is a space, and joiners stay (a Persian ZWNJ, an emoji's ZWJ). */
const HOSTILE: Array<[string, string]> = [
  ['Dana\u200f', 'Dana'],
  [`${HEBREW}!\u200f`, `${HEBREW}!`],
  [`${ARABIC}\u061c 2`, `${ARABIC} 2`],
  ['\u202eEvil\u202c name', 'Evil name'],
  ['\u2067Ann\u2069 Example\u200e', 'Ann Example'],
  ['Line\nbreak', 'Line break'],
  ['Win\r\ndows', 'Win dows'],
  ['tab\there', 'tab here'],
  ['para\u2029graph\u2028line', 'para graph line'],
  ['bell\u0007 and \u0085next', 'bell and next'],
  ['  spaces   all \u00a0 over  ', 'spaces all over'],
  ['\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645', '\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645'],
  ['Ann\u200dBo', 'Ann\u200dBo'],
  [`${SCIENTIST} Lab`, `${SCIENTIST} Lab`],
  ['\u{1f3f3}\ufe0f\u200d\u{1f308} Pride', '\u{1f3f3}\ufe0f\u200d\u{1f308} Pride'],
  ['half\ud800 pair', 'half pair'],
];

test('one rule: one-line.ts reads office.yaml\'s oneLine, and every spec schema with names has the same, word for word', () => {
  const office = JSON.parse(readFileSync(join(ROOT, 'schema', 'office.schema.json'), 'utf8'));
  assert.equal(ONE_LINE_PATTERN, office.$defs.oneLine.pattern);
  const withRule = readdirSync(SPEC_V0).filter((f) => f.endsWith('.schema.json') && JSON.parse(readFileSync(join(SPEC_V0, f), 'utf8')).$defs?.oneLine);
  assert.deepEqual(withRule.sort(), ['board.schema.json', 'discovery.schema.json', 'feed.schema.json', 'league.schema.json']);
  for (const f of withRule) assert.deepEqual(JSON.parse(readFileSync(join(SPEC_V0, f), 'utf8')).$defs.oneLine, office.$defs.oneLine, f);
});

test('for every character of the BMP and some astral ones: the rule is the schema\'s, and a name made one line is one the schema takes', () => {
  const takes = (name: string): boolean => validators.office({ office: { id: 'x', name }, people: [], auth: { type: 'none' } }) === true;
  assert.ok(takes('Plain'));
  const astral = [0x10000, 0x1d11e, 0x1f3f3, 0x1f469, 0x1f52c, 0x1f600, 0x1f9ea, 0xe0001, 0xe0067, 0xe007f, 0xf0000, 0x10fffd, 0x10ffff];
  let refused = 0;
  for (const cp of [...Array.from({ length: 0x10000 }, (_, i) => i), ...astral]) {
    const c = String.fromCodePoint(cp), name = `a${c}b`, fits = fitsOneLine(name);
    assert.equal(fits, takes(name), `U+${cp.toString(16)}: the schema's rule`);
    if (!fits) refused++;
    const kept = oneLineName(name);
    assert.ok(takes(kept), `U+${cp.toString(16)}: made one line`);
    // a direction control and half of a surrogate pair go; another refused character or a space is one space, but a
    // narrow no-break space (U+202F) and the ideographic space (U+3000) stay
    const want = (cp >= 0xd800 && cp <= 0xdfff) || DIRECTION.test(c) ? 'ab' : !fits || (/\s/.test(c) && cp !== 0x202f && cp !== 0x3000) ? 'a b' : name;
    assert.equal(kept, want, `U+${cp.toString(16)}`);
    assert.equal(fitsOneLine(oneLineText(name)), true);
  }
  // C0 and C1 with DEL (65), the line and paragraph separators (2), and the 12 direction controls
  assert.equal(refused, 79);
});

test('a name nobody can fix is cleaned, never refused: a person sees the same name, without the marks nobody sees', () => {
  for (const [given, kept] of HOSTILE) {
    assert.equal(oneLineName(given), kept, JSON.stringify(given));
    assert.equal(nameFromClaims({ name: given }), kept, JSON.stringify(given));
  }
  // a name of marks only: the email address's first part, else Player
  assert.equal(nameFromClaims({ name: '\u200f\u200e\n', email: 'dana.k@example.com' }), 'dana.k');
  assert.equal(nameFromClaims({ name: '\u200f' }), 'Player');
  assert.equal(nameFromClaims({ email: 'ann\u200f@example.com' }), 'ann');
  // at most 80 code units, cut between whole characters: an emoji with its joiner stays whole or goes
  const long = `Ann ${SCIENTIST.repeat(30)}`;
  assert.equal(nameFromClaims({ name: long }), `Ann ${SCIENTIST.repeat(15)}`);
  assert.equal(oneLineName(`${'x'.repeat(59)}\u{1f600}`, 60), 'x'.repeat(59));
  assert.equal(oneLineName(`${'x'.repeat(58)}\u{1f600}`, 60), `${'x'.repeat(58)}\u{1f600}`);
});

test('a name office.yaml writes is refused in plain words: the office\'s, a person\'s, a character\'s, the currency\'s, a team\'s, a level\'s and the shop\'s', () => {
  const why = (over: Record<string, unknown>): string => {
    try { loadConfig(tempConfig(over)); } catch (e) { if (e instanceof ConfigError) return e.message; throw e; }
    return 'loaded';
  };
  const RULE = 'no new line, tab or other control character, and no direction control';
  const alice = (name: string, avatar: Record<string, unknown> = {}) => ({ people: [{ ...BASE_CONFIG.people[0], name, avatar: { cast: 'default:bot-mint', ...avatar } }, ...BASE_CONFIG.people.slice(1)] });
  assert.equal(why({ office: { name: 'Test\u200f Office' } }), `office.yaml is not valid:\n  /office/name must be one line, but it has a direction control (U+200F) at character 5: ${RULE}`);
  assert.equal(why(alice('Alice\nExample')), `office.yaml is not valid:\n  /people/0/name must be one line, but it has a new line (U+000A) at character 6: ${RULE}`);
  assert.match(why(alice('Alice', { name: 'Mint\u202e' })), /\/people\/0\/avatar\/name must be one line, but it has a direction control \(U\+202E\) at character 5/);
  assert.match(why({ office: { currency: { name: 'Beans\t' } } }), /\/office\/currency\/name must be one line, but it has a tab \(U\+0009\) at character 6/);
  const teams = { mode: 'split', list: [{ id: 'reds', name: 'Reds\u2066', colour: '#d64541' }, { id: 'blues', name: 'Blues', colour: '#2e6fd8' }] };
  assert.match(why({ office: { theme: 'soccer' }, world: { teams } }), /\/world\/teams\/list\/0\/name must be one line, but it has a direction control \(U\+2066\) at character 5/);
  assert.equal(why({ rules: { levels: [{ xp: 0, name: 'Intern\n' }, { xp: 100, name: 'Senior' }] } }),
    '/rules/levels/0/name must be one line, but it ends with a new line: a YAML block (key: | or key: >) keeps its last new line. Write the text on one line, or start the block with |- or >- to drop it');
  assert.match(why({ shop: { items: [{ id: 'mug', name: 'Mug\u200e', price: 5 }] } }),
    new RegExp(`^the shop's catalogue is not valid:\\n  item mug: its name must be one line, but it has a direction control \\(U\\+200E\\) at character 4: ${RULE}$`));
  assert.match(why({ shop: { collectibles: { name: 'Cards\u2028' } } }), /collectibles: their name must be one line, but it has a line break \(U\+2028\) at character 6/);
  // a shop item's name in a YAML block (office.yaml writes 'Mug\n' as one): the block's words, as for office.yaml's own
  assert.match(why({ shop: { items: [{ id: 'mug', name: 'Mug\n', price: 5 }] } }),
    /item mug: its name must be one line, but it ends with a new line: a YAML block \(key: \| or key: >\) keeps its last new line/);
  // the same names on one line load
  assert.equal(why({ office: { name: `${HEBREW} ${SCIENTIST}` }, ...alice(`${ARABIC}\u200d`, { name: 'Mint' }) }), 'loaded');
});

/** The documents the apps read, checked by the spec: the feed (as alice, an admin), the discovery document, the League
 *  and the board (its list and a thread, with a post by each of `posters`, so their names are in it). */
async function documentsFit(office: Office, posters: string[] = []): Promise<void> {
  const as = (person: string, admin = false): Ctx => ({ viewer: { person, member: true, admin }, base: 'http://localhost' });
  const board = new Board(office);
  const threads: string[] = [];
  for (const p of posters) threads.push((await board.post(as(p), { title: 'Is the build green?', body: 'Asking for the demo.' })).id);
  assert.deepEqual(specErrors('feed', snapshot({ office, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: office.now() })), []);
  assert.deepEqual(specErrors('discovery', discovery(office, 'http://localhost')), []);
  assert.deepEqual(specErrors('league', leagueDoc(office)), []);
  assert.deepEqual(specErrors('board', board.list(as('alice', true), 'all'), 'list'), []);
  for (const id of threads) assert.deepEqual(specErrors('board', board.thread(as('alice', true), id), 'thread'), []);
}

test('every way a name comes in cleans it, and none refuses it for a mark: the admin page, an agent\'s token, a GitHub member, a sign-in', async () => {
  const { office } = testOffice({ server: { port: 0 } });
  assert.equal(adminEdit(office, 'settings', { name: 'North\u200f Studio\n', timezone: 'UTC', days: ['mon', 'tue'], start: '09:00', end: '17:00' }), null);
  assert.equal(office.cfg.office.name, 'North Studio');
  const made = new AgentTokens(office).add('Scout\u202e 2', 'alice', 'alice');
  assert.ok(!('error' in made));
  assert.equal(office.ids.name(made.agent), 'Scout 2');
  const gh = office.addMember({ login: 'ana-gh', id: 77, name: 'Ana\u2066\nExample' } as never);
  assert.equal(office.ids.name(gh), 'Ana Example');
  const signed = office.addSignedIn('oidc', 'sub-dee', nameFromClaims({ name: `${HEBREW}!\u200f\r\n` }));
  assert.equal(office.ids.name(signed), `${HEBREW}!`);
  await documentsFit(office, [gh, signed]);
  office.close();
});

test('names the overrides file kept from before names were one line are made one line when it loads: the config and the documents fit', async () => {
  const { office } = testOffice();
  // the file as older code may have written it (saveOverrides writes what it is given)
  office.saveOverrides({
    office: { name: 'Studio\u200f\tNorth' },
    people: [
      { id: 'dana', kind: 'human', name: `${HEBREW}!\u200f\n`, avatar: { cast: 'default:bot-mint', name: 'Pal\u202e' }, joined_at: '2026-01-01T00:00:00Z' },
      { id: 'marks', kind: 'agent', name: '\u200f\u200e', owner: 'alice' },
    ],
  });
  assert.equal(office.cfg.office.name, 'Studio North');
  assert.deepEqual([office.ids.name('dana'), office.cfg.people.find((p) => p.id === 'dana')?.avatar?.name, office.ids.name('marks')], [`${HEBREW}!`, 'Pal', 'Player']);
  await documentsFit(office, ['dana', 'marks']);
  office.close();
});

test('the setup wizard writes GitHub names and the office\'s on one line: its office.yaml is valid', () => {
  const doc = officeDoc(
    { v: 1, code: '', csrf_key: 'k', sessions: [], office: { name: 'Example\u200f Works', timezone: 'Europe/Lisbon', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '18:00' },
      github: { account: 'example-works', account_type: 'org', account_id: 4242 }, people: [{ login: 'ana-example', id: 7, name: 'Ana\u202e\nExample', kind: 'human', cast: 'default:bot-mint' }], add_members: false } as never,
    { login: 'admin-example', id: 1, name: 'Admin\u2067 Example' } as never, 'https://office.example.com', { api: 'https://api.github.com', hooks: true, webhookSecret: true } as never) as { office: { name: string }; people: Array<{ name: string }> };
  assert.equal(validators.office(doc), true);
  assert.deepEqual([doc.office.name, ...doc.people.map((p) => p.name)], ['Example Works', 'Admin Example', 'Ana Example']);
});

test('a name with nothing to see in it is an empty name, and the fallback for one stands: joiners, fillers, blanks', () => {
  // the zero-width space, ZWNJ, ZWJ, the word joiner, the Hangul filler, the braille blank, the soft hyphen, VS16, CGJ
  const nothing = ['\u200b', '\u200c', '\u200d', '\u2060', '\u3164', '\u2800', '\u00ad', '\ufe0f', '\u034f', '\u200b \u2060\u3164', '\u115f\u1160\uffa0'];
  for (const n of nothing) {
    assert.equal(oneLineName(n), '', JSON.stringify(n));
    assert.equal(nameFromClaims({ name: n }), 'Player', JSON.stringify(n));
    assert.equal(nameFromClaims({ name: n, email: 'dana.k@example.com' }), 'dana.k', JSON.stringify(n));
  }
  // a name with something to see keeps its joiners and fillers (a Persian ZWNJ, an emoji's ZWJ)
  assert.equal(oneLineName('\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645'), '\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645');
  assert.equal(oneLineName(`\u200b${SCIENTIST}`), `\u200b${SCIENTIST}`);
  // a cut that leaves nothing to see: empty too
  assert.equal(oneLineName(`${'\u200b'.repeat(5)}Ann`, 4), '');
});

test('a narrow no-break space (Mongolian) and the ideographic space (Chinese, Japanese) stay in a name; other spaces are one plain space', () => {
  assert.equal(oneLineName('\u182e\u1823\u1829\u202f\u1820'), '\u182e\u1823\u1829\u202f\u1820');
  assert.equal(oneLineName('\u5c71\u7530\u3000\u592a\u90ce'), '\u5c71\u7530\u3000\u592a\u90ce');
  assert.equal(oneLineName('Ann\u00a0\u2003 Bo\t\ufeffCy'), 'Ann Bo Cy');
  assert.equal(oneLineName('\u3000Ann\u202f'), 'Ann', 'none at either end');
});

test('the sentence rule (sentenceLine): one-line.ts has the feed schema\'s pattern, and a sentence made to fit it is one the schema takes', () => {
  const feed = JSON.parse(readFileSync(join(SPEC_V0, 'feed.schema.json'), 'utf8'));
  assert.equal(SENTENCE_LINE_PATTERN, feed.$defs.sentenceLine.pattern);
  const fits = new RegExp(SENTENCE_LINE_PATTERN, 'u');
  const marks = [0x200e, 0x200f, 0x061c];
  for (let cp = 0; cp < 0x10000; cp++) {
    const c = String.fromCodePoint(cp), t = `a${c}b`, made = sentenceLineText(t);
    assert.ok(fits.test(made), `U+${cp.toString(16)}: made to fit`);
    // FSI is closed at the end and a PDI alone goes; a mark stays; the other direction controls and half of a
    // surrogate pair go; another refused character is a space; the rest stays
    const want = cp === 0x2068 ? `a${FSI}b${PDI}` : marks.includes(cp) ? t : (cp >= 0xd800 && cp <= 0xdfff) || DIRECTION.test(c) ? 'ab' : !fits.test(t) ? 'a b' : t;
    assert.equal(made, want, `U+${cp.toString(16)}`);
  }
  // the schema takes FSI and PDI, and no other isolate, embedding or override
  assert.deepEqual(specErrors('feed', `Ana beat ${FSI}\u05d3\u05e0\u05d4${PDI} 6\u20134`, 'sentenceLine'), []);
  for (const u of [0x2066, 0x2067, 0x202a, 0x202e]) assert.notDeepEqual(specErrors('feed', `a${String.fromCodePoint(u)}b`, 'sentenceLine'), [], `U+${u.toString(16)}`);
});

test('the characters that give a text its direction are one list, here and in the apps (world_words.gd), in order and with no range twice', () => {
  const gd = readFileSync(join(ROOT, '..', 'client', 'app', 'worlds', 'world_words.gd'), 'utf8');
  const at = gd.indexOf('const STRONG := '), list = gd.slice(at, gd.indexOf('\n#', at));
  assert.ok(at > 0);
  assert.equal([...list.matchAll(/"([^"]*)"/g)].map((m) => m[1]).join(''), STRONG);
  let end = 0;
  for (const r of STRONG.split(' ')) {
    const [first, last = first] = r.split('-').map((h) => parseInt(h, 16));
    assert.ok(first > end && last >= first, r);
    end = last;
  }
});

test('a title or a reference in a sentence is isolated (wordsIn) only where it and the sentence can read in two directions', () => {
  const title = '\u05ea\u05d9\u05e7\u05d5\u05df 2.0 (beta)';
  assert.equal(wordsIn(title), `${FSI}${title}${PDI}`);
  assert.equal(wordsIn('Fix the login page'), 'Fix the login page', 'left to right, as the sentence is');
  assert.equal(wordsIn('Price: 5€ \u{1f389}'), 'Price: 5€ \u{1f389}');
  assert.equal(wordsIn('web#9', '\u05de\u05d5\u05d6\u05d2 {ref}!'), `${FSI}web#9${PDI}`, 'in a right-to-left sentence');
  assert.equal(wordsIn('web#9', 'Merged {ref}!'), 'web#9');
  assert.equal(wordsIn('', '\u05de\u05d5\u05d6\u05d2'), '', 'nothing is no isolate');
  // its own isolates stay (a title can hold a name), balanced, and its own direction controls go
  assert.equal(wordsIn(`\u05ea\u05d5\u05d3\u05d4 ${FSI}Ana`), `${FSI}\u05ea\u05d5\u05d3\u05d4 ${FSI}Ana${PDI}${PDI}`);
  assert.equal(wordsIn('\u202e\u05ea\u05d5\u05d3\u05d4\u202c\n2'), `${FSI}\u05ea\u05d5\u05d3\u05d4 2${PDI}`);
});

test('a name in a sentence is isolated (nameIn), and a sentence goes out balanced, with the direction mark the apps need in front', () => {
  assert.equal(nameIn(HEBREW), `${FSI}${HEBREW}${PDI}`);
  assert.equal(nameIn(`\u200f${HEBREW}\u202e!\u2069\n`), `${FSI}${HEBREW}! ${PDI}`, 'the name\'s own direction controls go first');
  // the three shapes Godot lays out from the first letter of the whole text, also one inside an isolate
  assert.equal(sentenceLineText(`${nameIn(HEBREW)} joined 2 days ago.`), `\u200e${FSI}${HEBREW}${PDI} joined 2 days ago.`);
  assert.equal(sentenceLineText(`\u{1f3c6} ${nameIn(HEBREW)} won`), `\u200e\u{1f3c6} ${FSI}${HEBREW}${PDI} won`);
  assert.equal(sentenceLineText(`${nameIn('Ana')} \u05d0\u05de\u05e8\u05d4 \u05e9\u05dc\u05d5\u05dd`), `\u200f${FSI}Ana${PDI} \u05d0\u05de\u05e8\u05d4 \u05e9\u05dc\u05d5\u05dd`);
  // a name of one rare Han letter (above U+FFFF), and one of a new Arabic letter, count as any other name
  assert.equal(sentenceLineText(`${nameIn('\u{20bb7}')} \u05e0\u05d9\u05e6\u05d7\u05d4`), `\u200f${FSI}\u{20bb7}${PDI} \u05e0\u05d9\u05e6\u05d7\u05d4`);
  assert.equal(sentenceLineText(`${nameIn('\u088f')} won`), `\u200e${FSI}\u088f${PDI} won`);
  // none where the first letter is outside the names, or there is no isolate; once only
  for (const s of [`Ana beat ${nameIn(HEBREW)} 6\u20134`, 'Ana beat Bob 6\u20134', `${HEBREW} joined`, `\u200e${FSI}${HEBREW}${PDI} joined`]) assert.equal(sentenceLineText(s), s);
  // a sign that counts as a letter (a flag, a Roman numeral, a squared VS, a Devanagari digit; the gershayim and the
  // Arabic question mark on the other side) gives the direction under both rules, so no mark is needed; an emoji, a digit
  // and a stress mark (a letter by its category) do not
  for (const first of ['\u{1f1ea}\u{1f1fa}', '\u2163', '\u{1f19a}', '\u0968']) {
    assert.equal(sentenceLineText(`${first} ${nameIn(HEBREW)} won`), `${first} ${nameIn(HEBREW)} won`, first);
    assert.equal(sentenceLineText(`${first} ${nameIn('Ana')} \u05e0\u05d9\u05e6\u05d7\u05d4`), `${first} ${nameIn('Ana')} \u05e0\u05d9\u05e6\u05d7\u05d4`, first);
  }
  for (const first of ['\u05f4', '\u05be', '\u061f']) assert.equal(sentenceLineText(`${first}${nameIn('Ana')} \u05e0\u05d9\u05e6\u05d7\u05d4`), `${first}${nameIn('Ana')} \u05e0\u05d9\u05e6\u05d7\u05d4`, first);
  for (const first of ['\u{1f3be}', '2', '\u2116', '\u02c8', '\u0663']) assert.equal(sentenceLineText(`${first} ${nameIn(HEBREW)} won`), `\u200e${first} ${nameIn(HEBREW)} won`, first);
  // balanced: an open isolate closed, a PDI alone gone, at most ISOLATE_DEPTH one inside another; LRI, RLI, the
  // embeddings and the overrides go
  assert.equal(sentenceLineText(`Thanks ${FSI}${HEBREW}`), `Thanks ${FSI}${HEBREW}${PDI}`);
  assert.equal(sentenceLineText(`Done${PDI} ${PDI}!`), 'Done !');
  assert.equal(sentenceLineText(`${FSI.repeat(6)}x${PDI.repeat(6)}`), `${FSI.repeat(ISOLATE_DEPTH)}x${PDI.repeat(ISOLATE_DEPTH)}`);
  assert.equal(sentenceLineText('\u202eEvil\u202c \u2066x\u2069 \u2067y\u2069 ok\nnow'), 'Evil x y ok now');
  // a cut: at most `max` code points with the PDIs and the mark, after a whole character, no isolate left open
  const long = `Ana beat ${nameIn('\u05e9\u05e8\u05d4 \u05db\u05d4\u05df \u05dc\u05d5\u05d9')} 6\u20134 ${SCIENTIST}`;
  for (let max = 0; max <= [...long].length + 1; max++) {
    const cut = sentenceLineText(long, max), cps = [...cut];
    assert.ok(cps.length <= max, `${max}: ${JSON.stringify(cut)}`);
    let open = 0;
    for (const c of cps) open += c === FSI ? 1 : c === PDI ? -1 : 0;
    assert.equal(open, 0, `${max}: no isolate left open`);
    assert.ok(!cut.endsWith('\u200d') && !cut.includes('\ud83d\u200d'), `${max}: the emoji whole or gone`);
  }
  const first = sentenceLineText(`${nameIn('\u05e9\u05e8\u05d4 \u05db\u05d4\u05df')} joined 2 days ago.`, 8);
  assert.equal(first, `\u200e${FSI}\u05e9\u05e8\u05d4 \u05db${PDI}`, 'the mark and the closing PDI count');
});
