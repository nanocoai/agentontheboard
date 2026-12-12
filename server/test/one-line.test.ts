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
import { ONE_LINE_PATTERN, DIRECTION, fitsOneLine, oneLineName, oneLineText } from '../src/one-line.ts';
import { loadConfig, ConfigError } from '../src/config.ts';
import { nameFromClaims } from '../src/auth.ts';
import { AgentTokens } from '../src/board/tokens.ts';
import { adminEdit } from '../src/admin.ts';
import { officeDoc } from '../src/setup.ts';
import { snapshot } from '../src/feed.ts';
import { discovery } from '../src/http.ts';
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
    // a direction control and half of a surrogate pair go; another refused character or a space is one space
    const want = (cp >= 0xd800 && cp <= 0xdfff) || DIRECTION.test(c) ? 'ab' : !fits || /\s/.test(c) ? 'a b' : name;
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

/** The documents the apps read, checked by the spec: the feed (as alice, an admin) and the discovery document. */
function documentsFit(office: Office): void {
  assert.deepEqual(specErrors('feed', snapshot({ office, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: office.now() })), []);
  assert.deepEqual(specErrors('discovery', discovery(office, 'http://localhost')), []);
}

test('every way a name comes in cleans it, and none refuses it for a mark: the admin page, an agent\'s token, a GitHub member, a sign-in', () => {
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
  documentsFit(office);
  office.close();
});

test('names the overrides file kept from before names were one line are made one line when it loads: the config and the documents fit', () => {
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
  documentsFit(office);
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
