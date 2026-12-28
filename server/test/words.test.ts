// A club's words (src/words.ts). Its app says "Add activity" where an office's says "Post a proof" (client/app/worlds/
// world_words.gd, CLUB), and the server says what the app says: on the board page, on the admin page, in its answers
// and in the Game Master's posts. Here the two lists are held together, and a club's people read all of that without
// the word "proof" in it. An office that counts activity keeps its words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, testOffice } from './helpers.ts';
import { startServer } from '../src/http.ts';
import { CLUB, say, type Shared } from '../src/words.ts';
import { kindName, KINDS, NOTE_EXAMPLES } from '../src/activity/sport.ts';
import type { Office } from '../src/office.ts';

const TUESDAY = '2026-12-08T10:00:00Z', DAY = '2026-12-08';
const photo = (name: string): string => readFileSync(new URL(`./fixtures/proofs/${name}`, import.meta.url)).toString('base64');
const read = (...path: string[]): string => readFileSync(join(ROOT, '..', ...path), 'utf8');

/** The app's club words that are one text for every club: its office text -> the club's, with the values as {0} {1} …
 *  in both, and "%" for a "%%". */
function appWords(): Map<string, string> {
  const gd = read('client', 'app', 'worlds', 'world_words.gd'), from = gd.indexOf('\nconst CLUB := {');
  assert.ok(from > 0, 'the app\'s list');
  const list = gd.slice(from, gd.indexOf('\n}', from)), out = new Map<string, string>();
  for (const [, key, text] of list.matchAll(/^\t("(?:[^"\\]|\\.)*"):\s*("(?:[^"\\]|\\.)*"),/gm)) {
    let i = 0;
    out.set((JSON.parse(key) as string).replace(/%[ds%]/g, (v) => (v === '%%' ? '%' : `{${i++}}`)), JSON.parse(text) as string);
  }
  return out;
}

test('the app and the pages have one club word for each office word: their title, their buttons, their lists, their tags and their refusals', () => {
  const app = appWords();
  // the page's text, and the app's (its icon stands in front)
  const SAME: Array<[Shared, string]> = [
    ['Post a proof', '📸  Post proof'], ['Post proof', 'Post proof'], ['Your proofs', 'Your proofs'], ['proof · {0}', 'proof · {0}'],
    ['1 proof to approve', '📸  1 proof to approve'], ['{0} proofs to approve', '📸  {0} proofs to approve'],
    ['Only an admin or a teammate can approve a proof.', 'Only an admin or a teammate can approve a proof.'],
    ['Deleted with the proof\'s activity.', 'Deleted with the proof\'s activity.'],
  ];
  for (const [page, its] of SAME) assert.equal(app.get(its)?.replace(/^📸 {2}/, ''), CLUB[page], page);
  // what both lists have, said the same; and the two that go on differently start the same
  for (const [office, club] of Object.entries(CLUB)) if (app.has(office)) assert.equal(app.get(office), club, office);
  const starts = (s: string | undefined, start: string): void => assert.ok(s?.startsWith(start), `${s}: ${start}`);
  starts(app.get('Activity your phone did not record. Your team sees it on the board.'), 'What you did, and for how long. ');
  starts(CLUB['For activity your phone did not record: a photo of a watch, a machine or a match sheet, and the minutes it shows.'], 'What you did, and for how long. ');
  starts(app.get('Here an admin\'s own AI reads proof photos and their text. It checks a photo mostly within 30 minutes.'), CLUB['Here an admin\'s own AI reads proof photos and their text.']);
  // the app's big button, with its icon beside and above the words, and where an activity stands (the same in every world)
  const bar = read('client', 'app', 'worlds', 'club_bar.gd');
  for (const face of [`Ui.button("🏃  ${CLUB['Post a proof']}"`, `"MainButton": ["🏃", "${CLUB['Post a proof']}"]`]) assert.ok(bar.includes(face), face);
  const tags = /const PROOF_TAGS := (\{[\s\S]*?\]\})/.exec(read('client', 'app', 'board', 'board_panel.gd'))![1], words = read('server', 'src', 'activity', 'page.ts');
  const theirs = [...tags.matchAll(/"(\w+)": \["([^"]+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(theirs.map(([state]) => state), ['checking', 'held', 'approved', 'rejected', 'deleted']);
  for (const [state, said] of theirs) assert.ok(words.includes(`${state}: ['${said}', `), `${state}: ${said}`);
  assert.ok(read('client', 'app', 'activity', 'proof_panel.gd').includes('"Sending…"') && read('server', 'src', 'activity', 'photo-fit.ts').includes('\'Sending…\''), 'while it goes');
});

test('the form\'s kinds and the example in its note are the app\'s, in every world', () => {
  const gd = read('client', 'app', 'activity', 'activity_kinds.gd');
  const names = JSON.parse(/const NAMES := (\{[\s\S]*?\})/.exec(gd)![1]) as Record<string, string>;
  assert.deepEqual(Object.fromEntries(KINDS.map((k) => [k, kindName(k)])), names);
  // note_example: a line of kinds and their text each, and the text of every other kind at its end
  const from = gd.slice(gd.indexOf('func note_example')), code = from.slice(0, from.indexOf('\n\n')), examples: Record<string, string> = {};
  // The client translates these examples at display time. Compare the source phrases with the board.
  for (const [, kinds, text] of code.matchAll(/\t\t((?:"\w+"(?:, )?)+):\n\t\t\treturn Hebrew\.say\("([^"]+)"\)/g)) for (const [, k] of kinds.matchAll(/"(\w+)"/g)) examples[k] = text;
  const other = /\n\treturn Hebrew\.say\("([^"]+)"\)$/.exec(code);
  assert.ok(other, 'the default activity example is localized too');
  examples.other = other[1];
  assert.deepEqual(examples, NOTE_EXAMPLES);
});

test('the list: no club text has a "proof" in it, each has its office text\'s values, and each office text stands where it is said', () => {
  const src = join(ROOT, 'src');
  const code = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') && f !== 'words.ts').map((f) => readFileSync(join(src, f), 'utf8')).join('\n');
  const values = (s: string): string => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join('');
  for (const [office, club] of Object.entries(CLUB)) {
    assert.notEqual(club, office);
    assert.doesNotMatch(club, /proof/i, office);
    assert.equal(values(club), values(office), office);
    assert.ok(code.includes(`'${office.replace(/'/g, '\\\'')}'`), `nothing says: ${office}`);
  }
  // a value goes in as it is, also one that looks like a place for another or like a pattern
  assert.deepEqual([say('padel', 'proof · {0}', '{1} $&'), say('soccer', '{0} proofs to approve', 3), say('office', 'A proof\'s minutes count at {0} %.', 70)],
    ['activity · {1} $&', '3 activities to approve', 'A proof\'s minutes count at 70 %.']);
});

interface Answer { status: number; text: string; json: any }
interface World { office: Office; get(as: string, path: string, o?: RequestInit): Promise<Answer>; send(as: string, path: string, body: unknown): Promise<Answer>; close(): Promise<void> }
/** A world on this computer, without a photo check: Alice its admin, Bob, Carol, Alice's agent. `as`: who asks. */
async function world(over: Record<string, unknown>): Promise<World> {
  const t = testOffice({ server: { port: 0 }, ...over }, TUESDAY);
  t.office.activity.proofs.checker = null;
  const s = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  const ask = async (as: string, path: string, o: RequestInit = {}): Promise<Answer> => {
    const r = await fetch(s.url + path, { redirect: 'manual', ...o, headers: { ...(as ? { 'x-office-as': as } : {}), ...o.headers } });
    const text = await r.text();
    return { status: r.status, text, json: r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null };
  };
  return {
    office: t.office, get: ask,
    send: (as, path, body) => ask(as, path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    close: async () => { await s.close(); t.office.close(); },
  };
}
/** What somebody reads on a page or hears read out: its words, and those of its pictures, fields and labels. */
const said = (html: string): string => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
  .replace(/<[^>]+>/g, (tag) => ` ${[...tag.matchAll(/ (?:alt|title|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]).join(' ')} `).replace(/&#39;/g, '\'').replace(/\s+/g, ' ').trim();
/** The sentences and titles in a document: its texts of two words or more. */
const texts = (doc: unknown): string[] => typeof doc === 'string' ? (/\S\s\S/.test(doc) ? [doc] : []) : doc && typeof doc === 'object' ? Object.values(doc).flatMap(texts) : [];

/** Bob, Carol and the admin use a world's board in every way that its words speak of. `read`: each text somebody gets,
 *  with who and where. */
async function use(w: World, read: (what: string, text: string) => void): Promise<void> {
  const post = async (as: string, minutes: number, more: Record<string, unknown> = {}): Promise<string> => {
    const r = await w.send(as, '/v0/board/proofs', { date: DAY, minutes, kind: 'running', ...more });
    assert.equal(r.status, 201, r.text);
    for (const t of texts(r.json)) read(`${as} posts`, t);
    return r.json.id;
  };
  const refused = async (what: string, status: number, r: Promise<Answer>): Promise<void> => { const a = await r; assert.equal(a.status, status, `${what}: ${a.text.slice(0, 300)}`); read(what, a.json ? a.json.error.message : said(a.text)); };
  const pages = async (...more: string[]): Promise<void> => {
    for (const as of ['', 'bob', 'carol', 'alice', 'alice-bot']) {
      for (const path of ['/board', '/board?filter=all', '/board?filter=waiting', ...more]) {
        const r = await w.get(as, path);
        read(`${path} for ${as || 'nobody'}`, said(r.text));
      }
    }
  };
  const image = { image: photo('a.jpg') };
  w.office.tick();   // the Game Master's first post
  const counts = await post('bob', 45, image), waits = await post('bob', 30), again = await post('carol', 20, { image: photo('a-q40.jpg') }), no = await post('carol', 15);
  // what can be refused, in its own words
  const approve = (as: string, id: string): Promise<Answer> => w.send(as, `/v0/board/threads/${id}/replies`, { approve: true, body: 'Well played' });
  const reject = (as: string, id: string): Promise<Answer> => w.send(as, `/v0/board/proofs/${id}/reject`, {});
  assert.equal((await approve('carol', counts)).status, 201);
  assert.equal((await reject('alice', no)).status, 200);
  await refused('approve as an agent', 403, approve('alice-bot', waits));
  await refused('approve what counts', 403, approve('carol', counts));
  await refused('reject as a player', 403, reject('bob', again));
  await refused('reject twice', 409, reject('alice', no));
  await refused('reject nothing', 404, reject('alice', 't_none'));
  await refused('a photo that is not there', 404, w.get('bob', `/v0/board/proofs/${waits}/image`));
  await refused('signed out', 401, w.send('', '/v0/board/proofs', { date: DAY, minutes: 1, kind: 'running' }));
  await refused('an agent', 403, w.send('alice-bot', '/v0/board/proofs', { date: DAY, minutes: 1, kind: 'running' }));
  await refused('a day long ago', 400, w.send('bob', '/v0/board/proofs', { date: '2026-11-01', minutes: 1, kind: 'running' }));
  await refused('a long note', 400, w.send('bob', '/v0/board/proofs', { date: DAY, minutes: 1, kind: 'running', text: 'x '.repeat(4000) }));
  const P = w.office.activity.proofs, one = P.startUpload('alice');
  await refused('two at once', 429, w.send('alice', '/v0/board/proofs', { date: DAY, minutes: 1, kind: 'running' }));
  for (const as of ['bob', 'carol', 'alice', 'alice-bot', 'dave', 'erin', 'finn', 'gil']) { try { P.startUpload(as); } catch { /* the world's most at once */ } }
  assert.throws(() => P.startUpload('hal'), (e: Error) => { read('many at once', e.message); return /on their way/.test(e.message); });
  one();
  await pages(...[counts, waits, again, no].map((id) => `/board/t/${id}`), ...w.office.store.boardThreads('', 50, null, null, '').filter((t) => t.author === '_game_master').map((t) => `/board/t/${t.id}`));
  for (const as of ['bob', 'alice']) for (const t of texts((await w.get(as, '/v0/feed')).json)) read(`${as}'s feed`, t);
  // the admin page: the card about who reads the photos
  const ai = (await w.get('alice', '/admin/api/state')).json.ai;
  for (const t of [ai.photos, ai.news]) read('the admin page', t);
  // Bob deletes all his activity: Carol's photo still looks like one of before, and nobody reads of which day
  assert.equal((await w.get('bob', '/v0/activity', { method: 'DELETE' })).status, 200);
  await pages(`/board/t/${again}`, `/board/t/${counts}`);
  // Carol deletes all hers: her posts stay, with nothing of it
  assert.equal((await w.send('carol', `/v0/board/threads/${again}/replies`, { body: 'Mine, on Sunday' })).status, 201);
  assert.equal((await w.get('carol', '/v0/activity', { method: 'DELETE' })).status, 200);
  await refused('reject a deleted one', 409, reject('alice', again));
  await pages(`/board/t/${again}`);
  // one that an older server deleted has the office's title in the store
  w.office.store.run('UPDATE board_threads SET title = ? WHERE id = ?', 'Deleted proof', again);
  await pages(`/board/t/${again}`);
}

for (const [theme, name] of [['padel', 'Padel Pals'], ['soccer', 'Sunday Soccer']] as const) {
  test(`a ${theme} club: nobody reads "proof", on no page and in no answer; it says what the club's app says`, async () => {
    const w = await world({ office: { theme, name } }), all: string[] = [];
    try {
      await use(w, (what, text) => { all.push(text); assert.doesNotMatch(text, /proof/i, what); });
    } finally { await w.close(); }
    const heard = all.join('\n');
    for (const text of ['Add activity What you did, and for how long.', '2 activities to approve', 'Activity you added', 'activity · waits for approval', 'activity · waits for your approval', 'Only an admin can reject it.',
      'The photo looks like one posted on Tue 8 Dec: it counts when an admin or a teammate approves it.', 'The photo looks like one posted before: it counts when an admin or a teammate approves it.', 'This activity is approved: there is nothing to approve.', 'Deleted activity', 'Deleted with the activity.', 'the photos'])
      assert.ok(heard.includes(text), text);
  });
}

test('an office that counts activity keeps its words', async () => {
  const w = await world({ rules: { preset: 'sport' } }), all: string[] = [];
  try {
    await use(w, (_, text) => { all.push(text); });
  } finally { await w.close(); }
  const heard = all.join('\n');
  for (const text of ['Post a proof For activity your phone did not record:', 'proof · waits for approval', 'proof · waits for your approval', 'Only an admin can reject a proof.',
    'The photo looks like the one of an earlier proof (Tue 8 Dec): it counts when an admin or a teammate approves it.', 'The photo looks like the one of an earlier proof: it counts when an admin or a teammate approves it.', 'This proof is approved: there is nothing to approve.', 'Deleted proof', 'Deleted with the proof\'s activity.', 'proof photos'])
    assert.ok(heard.includes(text), text);
  assert.doesNotMatch(heard, /Add activity|Activity you added|activity ·/);
});
