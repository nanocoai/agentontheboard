// The board page of a club (src/board/club.ts and page.ts). Someone with an iPhone has no app yet, so for them this page
// is the whole club: it starts with their own numbers (the app's, from the same feed) and the next match, then the two
// forms, closed until they are pressed, the proofs that wait for their Approve and their own, then the threads. A
// proof's page has Approve as a button of its own. First over HTTP, then two people on a phone in headless Chrome, with the page's
// script and without one. An office's page has none of it (board-page.test.ts is about that one).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE_CONFIG, testOffice, type TestClock } from './helpers.ts';
import { findChrome, launch, type Chrome, type Tab } from './chrome.ts';
import { startServer } from '../src/http.ts';
import { minutesWords } from '../src/activity/sport.ts';
import { matchTime } from '../src/board/club.ts';
import type { Office } from '../src/office.ts';

const TUESDAY = '2026-12-08T10:00:00Z', DAY = '2026-12-08';
const DAVE = { id: 'dave', kind: 'human', name: 'דנה לוי', joined_at: '2026-01-01T00:00:00Z', identities: { demo: 'dave' } };
const fixture = (name: string): string => new URL(`./fixtures/proofs/${name}`, import.meta.url).pathname;

interface Answer { status: number; text: string; json: any; to: string | null }
interface Club { url: string; office: Office; clock: TestClock; get(as: string, path: string): Promise<Answer>; send(as: string, path: string, body: unknown): Promise<Answer>; press(as: string, path: string, fields?: Record<string, string>): Promise<Answer>; close(): Promise<void> }
/** A club on this computer (no photo check in it, as in a world without an AI key): Alice its admin, Bob, Carol, Dana and
 *  Alice's agent. `as`: who asks. `press`: a button of a page, as a browser sends its form. */
async function club(over: Record<string, unknown> = {}): Promise<Club> {
  const t = testOffice({ office: { name: 'Padel Pals', theme: 'padel' }, people: [...BASE_CONFIG.people, DAVE], server: { port: 0 }, ...over }, TUESDAY);
  t.office.activity.proofs.checker = null;
  const s = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  const csrf = 'a'.repeat(24);
  const ask = async (as: string, path: string, o: RequestInit = {}): Promise<Answer> => {
    const r = await fetch(s.url + path, { redirect: 'manual', ...o, headers: { ...(as ? { 'x-office-as': as } : {}), cookie: `ao_board_csrf=${csrf}`, ...o.headers } });
    const text = await r.text();
    return { status: r.status, text, json: r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null, to: r.headers.get('location') };
  };
  return {
    url: s.url, office: t.office, clock: t.clock, get: ask,
    send: (as, path, body) => ask(as, path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    press: (as, path, fields = {}) => ask(as, path, { method: 'POST', body: new URLSearchParams({ csrf, ...fields }) }),
    close: async () => { await s.close(); t.office.close(); },
  };
}
/** A proof of `as`, with a photo when one is named; its thread's id. */
async function proof(c: Club, as: string, minutes: number, image = '', over: Record<string, unknown> = {}): Promise<string> {
  const r = await c.send(as, '/v0/board/proofs', { date: DAY, minutes, kind: 'padel', ...(image ? { image: readFileSync(fixture(image)).toString('base64') } : {}), ...over });
  assert.equal(r.status, 201, r.text);
  return r.json.id;
}
const approve = async (c: Club, as: string, id: string): Promise<void> => assert.equal((await c.send(as, `/v0/board/threads/${id}/replies`, { approve: true })).status, 201);
/** The words of a piece of a page, without its tags. */
const words = (html: string): string => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const part = (html: string, from: string, to: string): string => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, `${from} … ${to}`); return html.slice(a, b); };
/** Asserts that a page has all of these, each after the one before. */
function inOrder(html: string, ...what: string[]): void {
  const at = what.map((w) => html.indexOf(w));
  assert.ok(at.every((x, i) => x > (i ? at[i - 1] : -1)), what.map((w, i) => `${at[i]}: ${w}`).join('\n'));
}

test('a club\'s first screen: my numbers as the app has them, the next match, two closed forms, the proofs that wait for me and my own, then the threads', async () => {
  const c = await club();
  try {
    for (const id of [await proof(c, 'bob', 45, 'a.jpg'), await proof(c, 'bob', 45, 'c.jpg', { date: '2026-12-07' })]) await approve(c, 'alice', id);
    const tennis = await proof(c, 'carol', 60, 'b.jpg', { kind: 'tennis' }), claim = await proof(c, 'dave', 30);
    const { text: page } = await c.get('bob', '/board'), feed = (await c.get('bob', '/v0/feed')).json;
    inOrder(page, '<h1>Board</h1>', '<section class="card my"', '<summary><h2>Add activity</h2>', '<summary><h2>Start a thread</h2>', '<section class="card asks">', '<section class="card own">', '<nav class="tabs">', '<ul class="threads">');
    assert.match(page, /<title>\u2068?Padel Pals\u2069? · Board<\/title>/);
    // the numbers are the feed's, which the app shows
    const me = feed.scores.bob, a = feed.activity.bob, mine = words(part(page, '<section class="card my"', '</section>'));
    assert.deepEqual([me.xp, me.coins, a.week.minutes, a.week.counted, a.streak.days], [62, 62, 90, 62, 2]);
    assert.ok(mine.startsWith(`Lv ${me.level.n} ${me.level.name} ${me.coins} coins ${me.xp} XP · ${me.level.next_xp - me.xp} to ${feed.office.levels[me.level.n].name} today ${minutesWords(a.today.minutes)} this week ${minutesWords(a.week.minutes)} streak 🔥 ${a.streak.days} days `), mine);
    assert.ok(mine.includes(`${a.week.minutes} min this week, counted as ${a.week.counted}: a photo's minutes count at 70 %. NEXT MATCH`), mine);
    assert.match(page, new RegExp(`<progress max="1" value="${me.level.progress}"`));
    // the match, with its time in the world's own, and who plays
    const next = feed.matches.world.next, first = (p: { id: string }): string => (p.id === 'bob' ? 'you' : c.office.ids.name(p.id).split(' ')[0]);
    assert.equal(next.at, '2026-12-12T10:00:00Z');
    assert.equal(mine.slice(mine.indexOf('NEXT MATCH')).replaceAll(' , ', ', '), `NEXT MATCH Sat 10:00 ${[next.home, next.away].map((s) => `${s.name} ${s.players.map(first).join(', ')}`).join(' ')}`);
    // what waits for Bob, the first posted first, each a link to its page
    assert.deepEqual([...part(page, '<section class="card asks">', '</section>').matchAll(/<a href="([^"]+)">(.*?)<\/a>/g)].map((m) => [m[1], words(m[2])]), [
      [`/board/t/${tennis}`, "Carol Example 's 60 min of tennis: look and approve"], [`/board/t/${claim}`, "דנה לוי 's 30 min of padel, no photo: can you confirm it?"],
    ]);
    assert.match(page, /<h2>2 activities to approve<\/h2>/);
    // what became of his own, the last posted first
    const own = part(page, '<section class="card own">', '</section>');
    assert.equal(words(own), 'Activity you added 45 min of padel, Mon 7 Dec counts 45 min of padel, Tue 8 Dec counts');
    assert.deepEqual([...own.matchAll(/href="\/board\/t\/([\w-]+)"/g)].map((m) => m[1]), a.proofs.mine.map((p: any) => p.thread));
    // Open marks those that wait, and has no proof that is decided: those are in All
    const tags = (html: string): string[] => [...part(html, '<ul class="threads">', '</ul>').matchAll(/<span class="tag [^"]*">([^<]+)<\/span>/g)].map((m) => m[1]);
    assert.deepEqual(tags(page), Array(2).fill('activity · waits for your approval'));
    assert.deepEqual(tags((await c.get('bob', '/board?filter=all')).text).sort(), [...Array(2).fill('activity · counts'), ...Array(2).fill('activity · waits for your approval')]);
    // Carol's own proof waits for somebody else: she has one to approve, and reads what hers waits for
    const carol = (await c.get('carol', '/board')).text;
    assert.match(carol, /<h2>1 activity to approve<\/h2>/);
    assert.match(part(carol, '<ul class="threads">', '</ul>'), /60 min of tennis, Tue 8 Dec<\/a><span class="tag wait">activity · waits for approval<\/span>/);
    // more than three: the rest is a list away
    for (const minutes of [10, 11]) await proof(c, 'dave', minutes);
    assert.match((await c.get('bob', '/board')).text, /<h2>4 activities to approve<\/h2>[\s\S]*?<li><a href="\/board\?filter=waiting">All 4<\/a><\/li><\/ul>/);
    // and her own last three, a rejected one too
    await c.press('alice', `/board/t/${claim}/reject`);
    const dana = words(part((await c.get('dave', '/board')).text, '<section class="card own">', '</section>'));
    assert.equal(dana, 'Activity you added 11 min of padel, Tue 8 Dec waits for approval 10 min of padel, Tue 8 Dec waits for approval 30 min of padel, Tue 8 Dec rejected');
  } finally { await c.close(); }
});

test('a person at the start, one day of a claim, an agent and a guest; a soccer club; a match that is on', async () => {
  const c = await club({ office: { name: 'Sunday Soccer', theme: 'soccer' } });
  try {
    const start = (await c.get('bob', '/board')).text;
    assert.match(words(part(start, '<section class="card my"', '</section>')), /^Lv 1 Rookie 0 coins 0 XP · 150 to Amateur today 0 min this week 0 min streak 🔥 0 days NEXT MATCH Sat 10:00 /);
    assert.doesNotMatch(start, /class="card asks"|counted as|Activity you added/);
    assert.match(start, / placeholder="Five-a-side with Sam">/);   // the sport's own example, as in the app
    // five a side and four names: whoever reads it is always one of them
    for (const who of ['alice', 'bob', 'carol', 'dave']) assert.match(words(part((await c.get(who, '/board')).text, '<div class="match">', '</div>')), / Home (?:[^,]+, ){0,3}you(?: ,|,).* \+1 Bots .* \+1$/, who);
    await approve(c, 'alice', await proof(c, 'bob', 60));
    assert.match((await c.get('bob', '/board')).text, /60 min this week, counted as 42: minutes without a photo count at 70 %\./);
    await approve(c, 'alice', await proof(c, 'bob', 100, 'a.jpg', { date: '2026-12-07' }));
    await approve(c, 'alice', await proof(c, 'bob', 200, 'c.jpg', { date: '2026-12-07' }));
    assert.match((await c.get('bob', '/board')).text, /360 min this week, counted as 132: minutes you added count at 70 %, and at most 90 min a day count\./);
    // numbers and forms are a person's
    const agent = (await c.get('alice-bot', '/board')).text;
    assert.doesNotMatch(agent, /class="card (my|asks|own)"|Add activity/);
    assert.match(agent, /<summary><h2>Start a thread<\/h2><\/summary>/);
    assert.doesNotMatch((await c.get('', '/board')).text, /class="card my"|<form|class="threads"/);
    // a match that is on
    assert.equal(c.office.worldMatches.playNow('alice', c.office.now()), null);
    assert.match(words((await c.get('bob', '/board')).text), / LIVE NOW on the pitch Home /);
    assert.equal((await c.get('bob', '/v0/feed')).json.matches.world.live.state, 'live');
  } finally { await c.close(); }
  assert.deepEqual(['2026-12-08T23:30:00Z', '2026-12-08T17:30:00Z', '2026-12-12T09:00:00Z'].map((at) => matchTime(Date.parse(at), Date.parse(TUESDAY), 'Europe/Berlin')), ['Tomorrow 00:30', 'Today 18:30', 'Sat 10:00']);
});

test('the forms: closed until pressed, or open where the address asks or one was refused; the words fit a club, and speak of a check only where there is one', async () => {
  const c = await club();
  try {
    const page = (await c.get('bob', '/board')).text, forms = part(page, '<div class="forms">', '<nav class="tabs">');
    assert.match(forms, /^<div class="forms"><details class="card prooff"><summary>.*<details class="card" id="post"><summary>/s);
    assert.match(words(forms), /A teammate's Approve makes it count\. The minutes count at 70 %\./);
    assert.match(forms, /<select name="kind"><option value="padel">Padel<\/option><option value="soccer">Soccer<\/option>.*<option value="martial_arts">Martial arts<\/option>.*<option value="other">Other<\/option><\/select>/, 'a padel club starts with padel, not with the first sport of the list');
    assert.match(forms, /placeholder="Two sets with Sam"/, 'the example in the note goes with the sport');
    assert.doesNotMatch(words(forms), /check|Markdown|\bAI\b|asks waiting/, 'no check in this world, no words of an office');
    assert.match(words(forms), /Ask someone The thread waits on them \(at most 3\) until they answer\. After 4 hours, waiting costs them points\./);
    c.office.activity.proofs.checker = { url: 'http://127.0.0.1:9', token: '' };
    assert.match((await c.get('bob', '/board')).text, /A sure photo check counts it at once; else a teammate approves it\. Without a photo, a teammate's Approve makes it count\./);
    c.office.activity.proofs.checker = null;
    // a form that the address asks for is open and at the top, without the numbers; the other filters have a link to it
    for (const [ask, open] of [['proof', /<details class="card prooff" open>/], ['thread', /<details class="card" id="post" open>/]] as const) {
      const asked = (await c.get('bob', `/board?new=${ask}`)).text;
      assert.match(asked, open);
      assert.equal(asked.split(' open>').length - 1, 1, 'only that one');
      assert.doesNotMatch(asked, /class="card (my|asks|own)"/);
    }
    for (const filter of ['waiting', 'mentions', 'resolved', 'all']) {
      const other = (await c.get('bob', `/board?filter=${filter}`)).text;
      assert.doesNotMatch(other, /class="forms"|class="card my"/, filter);
      assert.match(other, /<a class="new" href="\/board\?new=thread#post">New thread<\/a>/, filter);
    }
    // a refused thread: what was typed, why, and no numbers above it
    const refused = await c.press('bob', '/board/post', { title: '', body: 'Court 2, "19:00"' });
    assert.equal(refused.status, 400);
    assert.match(refused.text, /<details class="card" id="post" open><summary><h2>Start a thread<\/h2><\/summary>\s*<form[^>]*>.*?<p class="note bad" role="alert">[^<]+<\/p>.*Court 2, &quot;19:00&quot;<\/textarea>/s);
    assert.doesNotMatch(refused.text, /class="card my"/);
    // the next page of Open is its threads alone
    for (let i = 0; i < 31; i++) c.office.store.addBoardThread({ id: `t_old${i}`, author: 'carol', title: `Old thread ${i}`, body: '', ask: [], state: 'open', created_at: `${DAY}T08:00:00.000Z`, updated_at: `${DAY}T08:00:00.000Z`, resolved_at: null, resolved_by: null, replies: 0 });
    const older = (await c.get('bob', /<p class="more"><a href="([^"]+)">Older threads/.exec((await c.get('bob', '/board')).text)![1].replaceAll('&amp;', '&'))).text;
    inOrder(older, '<nav class="tabs">', '<a class="new" href="/board?new=thread#post">New thread</a>', '<ul class="threads"><li><a class="t" href="/board/t/t_old');
    assert.doesNotMatch(older, /class="forms"|class="card|<details/);
  } finally { await c.close(); }
});

test('a proof\'s page: Approve is a button for who may, next to an admin\'s Reject; a second press changes nothing; the photo\'s words fit', async () => {
  const c = await club();
  try {
    const id = await proof(c, 'bob', 45, 'a.jpg', { text: 'Two sets with Sam' }), path = `/board/t/${id}`;
    const admin = (await c.get('alice', path)).text, main = part(admin, '<main>', '</main>');
    inOrder(main, '<h1>45 min of padel, Tue 8 Dec <span class="tag wait you">waits for your approval</span></h1>', 'Two sets with Sam', `<img src="${path}/image"`,
      '<b>Does the photo show 45 min of padel on Tue 8 Dec?</b> Then approve it: the minutes count at 70 %.', 'Approve: the 45 minutes count</button>', '>Reject</summary>', 'Nobody can take that back.', '>Reject it</button>', '<label for="body">Reply</label>');
    assert.doesNotMatch(main, /type="checkbox"|check it|photo check|>Resolve</, 'no tick under the reply, no check that this world has not, nothing to resolve while it waits');
    assert.match(main, /<button>Reply<\/button>/, 'Approve is the loud one');
    const carol = (await c.get('carol', path)).text;
    assert.match(carol, /Approve: the 45 minutes count<\/button>/);
    assert.doesNotMatch(carol, /Reject/);
    const bob = (await c.get('bob', path)).text;
    assert.match(bob, /<p class="note">It counts when an admin or a teammate approves it\.<\/p>/);
    assert.doesNotMatch(bob, /Approve: the|Reject|Does the photo/);
    // a proof that waited before an update has the reason's older words in the store: it reads as any other
    c.office.store.run("UPDATE proofs SET held_reason = 'This world has no photo check: it counts when an admin or a teammate approves it.' WHERE thread = ?", id);
    assert.deepEqual([(await c.get('bob', path)).text, (await c.get('carol', path)).text].map((x) => words(part(x, '<main>', '</main>'))), [bob, carol].map((x) => words(part(x, '<main>', '</main>'))));
    // a claim has no photo to look at
    const claim = await proof(c, 'bob', 1);
    assert.match((await c.get('carol', `/board/t/${claim}`)).text, /<b>There is no photo to look at\.<\/b> Approve it only if you know that it is right: the minutes then count at 70 %\.<\/p><div class="decide"><form[^>]*>.*Approve: the minute counts<\/button>/);
    // Approve: to the top of the page, where it says that it counts; pressed again, by the same person or another one, the same
    const approved = await c.press('carol', `${path}/reply`, { approve: 'on' });
    assert.deepEqual([approved.status, approved.to], [303, path]);
    for (const who of ['carol', 'alice']) assert.deepEqual([(await c.press(who, `${path}/reply`, { approve: 'on' })).status, c.office.activity.proofs.row(id)?.approved_by], [303, 'carol'], who);
    assert.equal((await c.get('alice', `/v0/board/threads/${id}`)).json.posts.length, 1, 'one approval');
    const counts = (await c.get('bob', path)).text;
    assert.match(counts, /<span class="tag ok">counts<\/span>/);
    assert.doesNotMatch(counts, />Resolve</, 'it is finished, and left Open by itself');
    assert.match(words(counts), /Counts 45 min at 70 % from the photo, approved by Carol Example \./);
    // a reply is a reply, and goes to its place on the page
    assert.match((await c.press('bob', `${path}/reply`, { body: 'Thank you' })).to!, /^\/board\/t\/[\w-]+#r_[\w-]+$/);
    // Reject, twice; who may not read the board learns nothing of it
    assert.equal((await c.press('bob', `/board/t/${claim}/reject`)).status, 403);
    for (let i = 0; i < 2; i++) assert.deepEqual([(await c.press('alice', `/board/t/${claim}/reject`)).to, c.office.activity.proofs.row(claim)?.state], [`/board/t/${claim}`, 'rejected']);
    assert.match(words((await c.get('bob', `/board/t/${claim}`)).text), /rejected .* An admin rejected it: it does not count\./);
    for (const [thread, form] of [[claim, 'reject'], [id, 'reply']]) {
      const no = await c.press('', `/board/t/${thread}/${form}`, { approve: 'on' });
      assert.deepEqual([no.status, no.to], [200, null]);
      assert.match(words(part(no.text, '<main>', '</main>')), /^\S*Padel Pals\S* Board This demo office has no sign-in/);
    }
  } finally { await c.close(); }
});

test('an office\'s page keeps its own look and order', async () => {
  const c = await club({ office: { name: 'Test Office' } });
  try {
    const page = (await c.get('bob', '/board')).text;
    inOrder(page, '<nav class="tabs">', '<form method="post" action="/board/post" class="card" id="post">', 'Markdown: **bold**');
    assert.doesNotMatch(page, /class="card my"|class="forms"|--sand-2|Post a proof|Add activity|<details/);
    assert.match(page, /<title>Board<\/title>/);
  } finally { await c.close(); }
});

const program = findChrome();
const skip = program || process.env.GITHUB_ACTIONS === 'true' ? false : 'Chrome is not installed here (set CHROME_PATH to its program to run these)';
describe('two people on a phone, in a browser', { skip }, () => {
  let chrome: Chrome;
  before(async () => { assert.ok(program, 'Chrome is missing on this runner (set CHROME_PATH)'); chrome = await launch(program); });
  after(async () => { await chrome?.close(); });

  for (const script of [true, false]) test(`${script ? 'with' : 'without'} a script: one posts a proof, the other approves it, and the first one's numbers go up`, async () => {
    const c = await club();
    /** A phone in the hands of `as`; `go` presses something and waits for the page it leads to. */
    const phone = async (as: string): Promise<Tab & { go(selector: string): Promise<void>; says(selector: string): Promise<string> }> => {
      const tab = await chrome.tab();
      await tab.cdp('Network.enable');
      await tab.cdp('Network.setExtraHTTPHeaders', { headers: { 'x-office-as': as } });
      await tab.cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });
      if (!script) await tab.cdp('Emulation.setScriptExecutionDisabled', { value: true });
      await tab.goto(`${c.url}/board`);
      return {
        ...tab, says: (selector) => tab.eval<string>(`document.querySelector(${JSON.stringify(selector)})?.innerText.replace(/\\s+/g, ' ') ?? ''`),
        go: async (selector) => { const page = tab.next('Page.loadEventFired'); await tab.click(selector); await page; },
      };
    };
    /** The page fits the phone: nothing is wider than it, and what is pressed is large enough for a finger. */
    const fits = async (tab: Tab, what: string): Promise<void> => {
      assert.deepEqual(await tab.eval(`[document.scrollingElement.scrollWidth, [...document.querySelectorAll('button:not(.link), summary, .button, .tabs a')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 37).map((e) => e.innerText)]`), [412, []], what);
    };
    try {
      const bob = await phone('bob'), carol = await phone('carol');
      await fits(bob, 'the first screen');
      assert.match(await bob.says('.my'), /0 coins .* today 0 min/);
      // the forms are two buttons side by side in the first screen, also on an iPhone, whose browser leaves about 660 px
      const buttons = (): Promise<unknown> => bob.eval(`[...document.querySelectorAll('.forms > details')].map((d) => [d.open, Math.round(d.getBoundingClientRect().top) === Math.round(document.querySelector('.forms').getBoundingClientRect().top), d.getBoundingClientRect().bottom < 660])`);
      assert.deepEqual(await buttons(), [[false, true, true], [false, true, true]]);
      await bob.click('.prooff > summary');
      await fits(bob, 'the open form');
      await bob.choose('#proof input[type=file]', [fixture('a.jpg')]);
      if (script) await bob.until(`document.getElementById('photo-state').textContent.includes('ready')`, 'the photo');
      await bob.fill('#proof input[name=minutes]', '45');
      await bob.fill('#proof textarea', 'Two sets with Carol');
      await bob.go('#proof button.primary');
      assert.match(await bob.says('.post'), /^45 min of padel, Tue 8 Dec waits for approval Bob Example .* Two sets with Carol It counts when an admin or a teammate approves it\.$/);
      await fits(bob, 'his proof');
      // Carol's page was open: it says so once she loads it again
      await carol.goto(`${c.url}/board`);
      assert.equal(await carol.says('.asks h2'), '1 activity to approve');
      await fits(carol, 'the first screen with a proof to approve');
      // a thread's whole row is its link
      assert.equal(await carol.eval(`(() => { const li = document.querySelector('.threads li'); li.scrollIntoView(); const r = li.getBoundingClientRect(); return document.elementFromPoint(r.right - 12, r.bottom - 8)?.closest('a.t') === li.querySelector('a.t'); })()`), true);
      await carol.go('.asks a');
      await fits(carol, 'the proof to approve');
      assert.equal(await carol.eval(`document.querySelector('.proof img').naturalWidth`), 320, 'she sees the photo');
      assert.equal(await carol.says('.decide .yes button'), 'Approve: the 45 minutes count');
      await carol.go('.decide .yes button');
      assert.match(await carol.says('.post'), /^45 min of padel, Tue 8 Dec counts .* Counts 45 min at 70 % from the photo, approved by Carol Example\./);
      assert.equal(await carol.eval('scrollY'), 0, 'at the top, where it says so');
      await bob.goto(`${c.url}/board`);
      assert.match(await bob.says('.my'), /31 coins 31 XP .* today 45 min this week 45 min streak 🔥 1 day 45 min this week, counted as 31: a photo's minutes count at 70 %\./);
      assert.equal(await bob.says('.own li'), '45 min of padel, Tue 8 Dec counts');
      assert.deepEqual(await buttons(), [[false, true, true], [false, true, true]], 'still in the first screen');
      await fits(bob, 'the first screen with a proof that counts');
      for (const tab of [bob, carol]) assert.deepEqual(tab.problems, []);
    } finally { await c.close(); }
  });

  test('a small phone: long numbers and a word longer than a line stay inside it, and an open form keeps its distance to the title', async () => {
    const LONG = 'Donaudampfschifffahrtselektrizitaetenhauptbetriebswerk', name = 'Maximiliane'.padEnd(50, 'e');
    const c = await club({ office: { name: LONG, theme: 'padel' }, people: [...BASE_CONFIG.people, { ...DAVE, name }] });
    try {
      for (const [minutes, date] of [[285, DAY], [300, '2026-12-07'], [60, '2026-12-07']] as const) await approve(c, 'alice', await proof(c, 'bob', minutes, '', { date }));
      const claim = await proof(c, 'dave', 45, '', { kind: 'martial_arts', text: LONG + LONG });
      const asked = (await c.send('dave', '/v0/board/threads', { title: LONG + LONG, body: LONG + LONG, ask: ['bob'] })).json.id;
      const tab = await chrome.tab();
      await tab.cdp('Network.enable');
      await tab.cdp('Network.setExtraHTTPHeaders', { headers: { 'x-office-as': 'bob' } });
      for (const width of [360, 320]) {
        await tab.cdp('Emulation.setDeviceMetricsOverride', { width, height: 640, deviceScaleFactor: 2, mobile: false });
        for (const path of ['/board', '/board?new=thread', '/board?filter=all', `/board/t/${claim}`, `/board/t/${asked}`]) {
          await tab.goto(c.url + path);
          assert.deepEqual(await tab.eval(`[...document.querySelectorAll('main, main *')].filter((e) => e.checkVisibility() && e.clientWidth && e.scrollWidth > e.clientWidth && getComputedStyle(e).overflowX === 'visible').map((e) => e.tagName + ' ' + e.className + ': ' + e.innerText)`), [], `${path} at ${width}`);
          if (path.includes('new=')) assert.equal(await tab.eval(`document.querySelector('.forms').getBoundingClientRect().top - document.querySelector('.top').getBoundingClientRect().bottom`), 16);
          if (path === '/board') assert.match(await tab.eval(`document.querySelector('.my dl').innerText.replace(/\\s+/g, ' ')`), /today 4 h 45 min this week 10 h 45 min streak 🔥 2 days/);
        }
      }
    } finally { await c.close(); }
  });
});
