// The board page of a club (src/board/club.ts, match-card.ts and page.ts). Someone with an iPhone has no app yet, so for
// them this page is the whole club: it starts with their own numbers (the app's, from the same feed), then the two forms,
// closed until they are pressed, the proofs that wait for their Approve, the match (on its day it is the first thing) and
// their own proofs, then the threads. A proof's page has Approve as a button of its own. First over HTTP, then people on
// a phone in headless Chrome, with the page's script and without one. An office's page has none of it
// (board-page.test.ts is about that one).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE_CONFIG, testOffice, type TestClock } from './helpers.ts';
import { findChrome, launch, type Chrome, type Tab } from './chrome.ts';
import { startServer } from '../src/http.ts';
import { minutesWords } from '../src/activity/sport.ts';
import { matchTime } from '../src/board/match-card.ts';
import { liveScore } from '../src/matches/live.ts';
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
/** The words of the match's card. */
const theMatch = (html: string): string => words(part(html, '<section class="card match"', '</section>')).replace(/ ([,.]) /g, '$1 ');
/** The club's match that is on, or the last one, as the feed has it, with its timeline. */
const inFeed = async (c: Club): Promise<any> => { const w = (await c.get('alice', '/v0/feed')).json.matches.world; return w.live ?? w.played[0]; };
/** Asserts that a page has all of these, each after the one before. */
function inOrder(html: string, ...what: string[]): void {
  const at = what.map((w) => html.indexOf(w));
  assert.ok(at.every((x, i) => x > (i ? at[i - 1] : -1)), what.map((w, i) => `${at[i]}: ${w}`).join('\n'));
}

test('a club\'s first screen: my numbers as the app has them, two closed forms, the proofs that wait for me, the next match and my own proofs, then the threads', async () => {
  const c = await club();
  try {
    for (const id of [await proof(c, 'bob', 45, 'a.jpg'), await proof(c, 'bob', 45, 'c.jpg', { date: '2026-12-07' })]) await approve(c, 'alice', id);
    const tennis = await proof(c, 'carol', 60, 'b.jpg', { kind: 'tennis' }), claim = await proof(c, 'dave', 30);
    const { text: page } = await c.get('bob', '/board'), feed = (await c.get('bob', '/v0/feed')).json;
    inOrder(page, '<h1>Board</h1>', '<section class="card my"', '<summary><h2>Add activity</h2>', '<summary><h2>Start a thread</h2>', '<section class="card asks">', '<section class="card match"', '<section class="card week">', '<section class="card own">', '<nav class="tabs">', '<ul class="threads">');
    assert.match(page, /<title>\u2068?Padel Pals\u2069? · Board<\/title>/);
    // the numbers are the feed's, which the app shows
    const me = feed.scores.bob, a = feed.activity.bob, mine = words(part(page, '<section class="card my"', '</section>'));
    assert.deepEqual([me.xp, me.coins, a.week.minutes, a.week.counted, a.streak.days], [62, 62, 90, 62, 2]);
    assert.ok(mine.startsWith(`Lv ${me.level.n} ${me.level.name} ${me.coins} coins ${me.xp} XP · ${me.level.next_xp - me.xp} to ${feed.office.levels[me.level.n].name} today ${minutesWords(a.today.minutes)} this week ${minutesWords(a.week.minutes)} streak 🔥 ${a.streak.days} days `), mine);
    assert.ok(mine.includes(`${a.week.minutes} min this week, counted as ${a.week.counted}: a photo's minutes count at 70 %.`), mine);
    assert.match(page, new RegExp(`<progress max="1" value="${me.level.progress}"`));
    // the match, with its time in the world's own, and who plays
    const next = feed.matches.world.next, first = (p: { id: string }): string => (p.id === 'bob' ? 'you' : c.office.ids.name(p.id).split(' ')[0]);
    assert.equal(next.at, '2026-12-12T10:00:00Z');
    assert.equal(theMatch(page), `NEXT MATCH Sat 10:00 ${[next.home, next.away].map((s) => `${s.name} ${s.players.map(first).join(', ')}`).join(' ')}`);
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

test('a person at the start, one day of a claim, an agent and a guest; a soccer club', async () => {
  const c = await club({ office: { name: 'Sunday Soccer', theme: 'soccer' } });
  try {
    const start = (await c.get('bob', '/board')).text;
    assert.match(words(part(start, '<section class="card my"', '</section>')), /^Lv 1 Rookie 0 coins 0 XP · 150 to Amateur today 0 min this week 0 min streak 🔥 0 days$/);
    assert.match(theMatch(start), /^NEXT MATCH Sat 10:00 /);
    assert.doesNotMatch(start, /class="card asks"|counted as|Activity you added/);
    assert.match(start, / placeholder="Five-a-side with Sam">/);   // the sport's own example, as in the app
    // five a side and four names: whoever reads it is always one of them
    for (const who of ['alice', 'bob', 'carol', 'dave']) assert.match(theMatch((await c.get(who, '/board')).text), / Home (?:[^,]+, ){0,3}you,.* \+1 Bots .* \+1$/, who);
    await approve(c, 'alice', await proof(c, 'bob', 60));
    assert.match((await c.get('bob', '/board')).text, /60 min this week, counted as 42: minutes without a photo count at 70 %\./);
    await approve(c, 'alice', await proof(c, 'bob', 100, 'a.jpg', { date: '2026-12-07' }));
    await approve(c, 'alice', await proof(c, 'bob', 200, 'c.jpg', { date: '2026-12-07' }));
    assert.match((await c.get('bob', '/board')).text, /360 min this week, counted as 132: minutes you added count at 70 %, and at most 90 min a day count\./);
    // numbers and forms are a person's
    const agent = (await c.get('alice-bot', '/board')).text;
    assert.doesNotMatch(agent, /class="card (my|asks|own|match)"|Add activity/);
    assert.match(agent, /<summary><h2>Start a thread<\/h2><\/summary>/);
    assert.doesNotMatch((await c.get('', '/board')).text, /class="card (my|match)"|<form|class="threads"/);
  } finally { await c.close(); }
  assert.deepEqual(['2026-12-08T23:30:00Z', '2026-12-08T17:30:00Z', '2026-12-12T09:00:00Z'].map((at) => matchTime(Date.parse(at), Date.parse(TUESDAY), 'Europe/Berlin')), ['Tomorrow 00:30', 'Today 18:30', 'Sat 10:00']);
});

test('the match that is on: its score and its lines are those of its moments so far, never a goal before its moment, and nothing says live from its end on', async () => {
  for (const theme of ['soccer', 'padel']) {
    // (names that would end the page's script, if the page let them)
    const c = await club({ office: { name: 'Sunday Club', theme }, people: [...BASE_CONFIG.people, DAVE].map((p) => ({ ...p, name: `</script><i>${p.name}` })) });
    try {
      assert.equal(c.office.worldMatches.playNow('alice', c.office.now()), null);
      const m = await inFeed(c), start = Date.parse(m.at), T = m.timeline as any[], end = T.at(-1);
      const at = async (t: number): Promise<string> => { c.clock.t = start + t * 1000; return (await c.get('bob', '/board')).text; };
      const page = await at(0.5);
      inOrder(page, '<h1>Board</h1>', '<section class="card match"', '<div class="forms">', '<section class="card my"');
      assert.match(theMatch(page), theme === 'soccer' ? /^LIVE NOW 0 – 0 · 0' Home .*you.* Both teams play by themselves\. The score here follows the match\.$/ : /^LIVE NOW 0 – 0 · 0–0 Home .*you/);
      // what the page's script will say, and when: the same words that the page has when it is asked at that second
      const coming = (html: string): { steps: Array<[number, string]>; lines: Array<[number, string]>; due: number } => {
        const [, steps, lines, due] = /const steps = (\[.*?\]), lines = (\[.*?\]), due = ([\d.]+);/.exec(html)!;
        return { steps: JSON.parse(steps), lines: JSON.parse(lines), due: Number(due) };
      };
      const { steps, lines, due } = coming(page), said = c.office.gm.commentary.doc(c.office.store.tx(() => c.office.worldMatches.forPage(start).live!))!.lines;
      assert.equal(Math.round(due + 0.5 - (Date.parse(m.ends_at) - start) / 1000), 8, 'a page that is open then asks again 8 s after the end');
      assert.deepEqual(lines.map(([, text]) => text), said.map((l) => l.text).slice(said.length - lines.length), 'every line, in its order');
      assert.ok(said.length - lines.length <= 1 && steps.length > 40);
      assert.deepEqual([page.split('</script>').length, page.includes('&lt;/script&gt;'), page.includes('<i>')], [2, true, false]);
      for (const [i, [after, says]] of steps.entries()) {
        if (i % 7 && i < steps.length - 2) continue;   // (each 7th, and the end)
        const then = theMatch(await at(0.5 + after + 0.01)), before = theMatch(await at(0.5 + after - 0.01));
        assert.ok(then.startsWith(`${i < steps.length - 1 ? 'LIVE NOW' : theme === 'soccer' ? 'FULL TIME' : 'MATCH OVER'} ${says} Home`), `${after} s: ${says}, not ${then.slice(0, 60)}`);
        assert.ok(before.startsWith(`LIVE NOW ${i ? steps[i - 1][1] : theMatch(page).split(' Home')[0].slice(9)} Home`), before.slice(0, 60));
      }
      for (const g of T.filter((x) => x.kind === 'goal')) {
        assert.ok((await at(g.t - 0.01)).includes(`<b id="m-says">${g.score[0] - (g.side === 'home' ? 1 : 0)} – ${g.score[1] - (g.side === 'away' ? 1 : 0)} `), `before the goal at ${g.t} s`);
        assert.ok((await at(g.t + 0.01)).includes(`<b id="m-says">${g.score[0]} – ${g.score[1]} `));
      }
      // the newest three lines that were said, the newest first
      const late = await at(end.t - 1), gone = coming(late).lines.length;
      assert.deepEqual([...part(late, '<ol class="story"', '</ol>').matchAll(/<li>(.*?)<\/li>/g)].map((x) => words(x[1])), said.slice(0, said.length - gone).slice(-3).reverse().map((l) => l.text));
      // it is over, and the server has not ended it yet: the result, and no word of a match that is on
      const over = await at(end.t + 1);
      assert.match(theMatch(over), theme === 'soccer' ? /^FULL TIME \d – \d Home/ : /^MATCH OVER \d – \d Home/);
      assert.doesNotMatch(words(part(over, '<main>', '</main>')), /live|follows the match/i);
      assert.equal(coming(over).steps.length, 0);
      // a server that never ends it is not asked for ever
      assert.match(await at(end.t + 90), /, due = Infinity;/);
    } finally { await c.close(); }
  }
});

test('the last match: the result, who scored, what I did in it and what it brought me; the one that is nearer in time stands open', async () => {
  const c = await club({ office: { name: 'Sunday Soccer', theme: 'soccer' } });
  try {
    assert.equal(c.office.worldMatches.playNow('alice', c.office.now()), null);
    const m = await inFeed(c);
    c.clock.t = Date.parse(m.ends_at) + 5000;
    c.office.worldMatches.poll();
    const done = await inFeed(c), T = done.timeline as any[], all = [...done.home.players, ...done.away.players];
    assert.equal(done.state, 'done');
    const first = (id: string, me: string): string => (id === me ? 'you' : (all.find((p) => p.id === id).bot ? '🤖 ' : '') + (all.find((p) => p.id === id).name ?? c.office.ids.name(id)).split(' ')[0]);
    for (const me of ['alice', 'bob', 'carol', 'dave']) {
      const page = (await c.get(me, '/board')).text, says = theMatch(page), mine = (kind: string): number => T.filter((x) => x.kind === kind && x.by === me).length;
      inOrder(page, '<section class="card match"', '<div class="forms">', '<section class="card my"');   // (on its day, it is the first thing)
      assert.equal(says.split(' won ')[0].split(' ').at(-1), [done.home, done.away].find((s) => s.team === done.winner).name);
      assert.ok(says.startsWith(`LAST MATCH today ${done.score.join(' – ')} Home `), says);
      for (const g of T.filter((x) => x.kind === 'goal')) assert.match(says, new RegExp(`${first(g.by, me)} [\\d', ]*\\b${g.minute}'`), `${me}: the goal of the ${g.minute}th minute`);
      const side = done.home.players.some((p: any) => p.id === me) ? done.home : done.away, count = (n: number, one: string, many = `${one}s`): string => (n ? `${n} ${n === 1 ? one : many}` : '');
      const did = [count(mine('goal'), 'goal'), count(T.filter((x) => x.kind === 'goal' && x.assist === me).length, 'goal set up', 'goals set up'), count(mine('save'), 'save'), count(mine('tackle'), 'tackle'), count(mine('pass'), 'pass', 'passes')].filter(Boolean).join(', ');
      assert.ok(says.includes(` You played for ${side.name} : ${did}. You got ${done.rewards[me].coins} coins. Player of the match: ${first(done.best, me)}. How it went `), `${me}: ${did}\n${says}`);
      assert.match(says, / Next match: Sat 10:00 Home /);
    }
    // the whole match in the Game Master's lines, each with its minute
    const story = part((await c.get('bob', '/board')).text, '<summary>How it went</summary>', '</details>');
    assert.deepEqual([...story.matchAll(/<li><b>(\d+)'<\/b> (.*?)<\/li>/g)].map((x) => [Number(x[1]), words(x[2])]), done.commentary.lines.map((l: any) => [Math.floor(T[l.moment].minute), l.text]));
    // the next day it has its day, and stands under the forms; once the next match is nearer, that one stands open
    c.clock.t = Date.parse('2026-12-09T09:00:00Z');
    const wednesday = (await c.get('bob', '/board')).text;
    inOrder(wednesday, '<section class="card my"', '<div class="forms">', '<section class="card match"');
    assert.match(theMatch(wednesday), /^LAST MATCH yesterday /);
    c.clock.t = Date.parse('2026-12-10T07:00:00Z');
    assert.match(theMatch((await c.get('bob', '/board')).text), /^LAST MATCH Tue 8 Dec /);
    c.clock.t = Date.parse('2026-12-11T09:00:00Z');
    const friday = (await c.get('bob', '/board')).text;
    assert.match(theMatch(friday), new RegExp(`^NEXT MATCH Tomorrow 10:00 Home .* Last match: Home ${done.score.join(' – ')} ${done.away.name} Home .* You played for `));
    assert.match(friday, /<details class="more-of"><summary>Last match: /);
    // the page that is open when it starts asks again some seconds later; on its day the next match is the first thing
    assert.match(friday, new RegExp(`, due = ${(Date.parse('2026-12-12T10:00:00Z') - c.clock.t) / 1000 + 8};`));
    c.clock.t = Date.parse('2026-12-12T08:00:00Z');
    inOrder((await c.get('bob', '/board')).text, '<section class="card match"', 'NEXT MATCH', 'Today 10:00', '<div class="forms">', '<section class="card my"');
    // a practice is its player's own: the card keeps the club's last match
    assert.equal(c.office.worldMatches.practice('carol', 'easy', c.office.now()), null);
    const practice = await inFeed(c);
    assert.match(theMatch((await c.get('bob', '/board')).text), /^LIVE NOW 0 – 0 /);
    c.clock.t = Date.parse(practice.ends_at) + 5000;
    c.office.worldMatches.poll();
    assert.match(theMatch((await c.get('bob', '/board')).text), new RegExp(`Last match: Home ${done.score.join(' – ')} ${done.away.name} `));
  } finally { await c.close(); }
});

test('the last match of a padel club: a place on the bench and no place at all, and a world without matches has no card', async () => {
  const more = ['erin', 'finn'].map((id) => ({ ...DAVE, id, name: `${id[0].toUpperCase()}${id.slice(1)} Example`, identities: { demo: id } }));
  const c = await club({ people: [...BASE_CONFIG.people, DAVE, ...more] });
  try {
    assert.match(theMatch((await c.get('alice', '/board')).text), /^NEXT MATCH Sat 10:00 /);
    assert.equal(c.office.worldMatches.playNow('alice', c.office.now()), null);
    c.clock.t = Date.parse((await inFeed(c)).ends_at) + 5000;
    c.office.worldMatches.poll();
    const m = await inFeed(c), T = m.timeline as any[], sides = [m.home, m.away], said = new Map<string, string>();
    for (const me of ['alice', 'bob', 'carol', 'dave', 'erin', 'finn']) said.set(me, theMatch((await c.get(me, '/board')).text));
    assert.equal(sides.flatMap((s) => s.bench).length, 2, 'six people, four places');
    for (const [me, says] of said) {
      assert.ok(says.startsWith(`LAST MATCH today ${m.sets.length === 1 ? m.sets[0].join(' – ') : m.score.join(' – ')} Home `), says);
      const bench = sides.some((s) => s.bench.includes(me)), side = sides.find((s) => s.players.some((p: any) => p.id === me));
      const won = T.filter((x) => x.kind === 'point' && x.by === me && x.how !== 'error'), smash = won.filter((x) => x.how === 'smash').length;
      const did = won.length ? ` : ${won.length} winning shot${won.length === 1 ? '' : 's'}${smash ? ` (${smash} smash${smash === 1 ? '' : 'es'})` : ''}` : ' ';
      if (bench) assert.match(says, / You were on the bench this time: your team takes turns\. Player of the match: /, me);
      else assert.ok(says.includes(` You played for ${side.name}${did}. You got ${m.rewards[me].coins} coins. Player of the match: `), `${me}: ${did}\n${says}`);
      assert.doesNotMatch(says, /⚽/);
    }
    // somebody who joined after it, and one who left: no part of mine, and no id for a name
    const gone = sides.flatMap((s) => s.players).find((p: any) => p.id !== 'alice')!.id;
    c.office.ids.people.delete(gone);
    const left = theMatch((await c.get('alice', '/board')).text);
    assert.match(left, /\bSomeone\b/);
    assert.doesNotMatch(left, new RegExp(`\\b${gone}\\b`));
  } finally { await c.close(); }
  const none = await club({ office: { name: 'Padel Pals', theme: 'padel', features: { matches: false } } });
  try { assert.doesNotMatch((await none.get('bob', '/board')).text, /class="card match"|NEXT MATCH/); } finally { await none.close(); }
});

test('this week in the club: everybody\'s minutes that count and active days, the most first, as the Game Master\'s summary has them; on a quiet Monday the week before', async () => {
  const more = [['sam1', 'Sam Adler'], ['sam2', 'Sam Berg'], ['erin', 'Erin Example'], ['finn', 'Finn Example']].map(([id, name]) => ({ ...DAVE, id, name, identities: { demo: id } }));
  const c = await club({ office: { name: 'Sunday Soccer', theme: 'soccer' }, people: [...BASE_CONFIG.people, DAVE, ...more] });
  const week = async (as: string): Promise<string> => words(part((await c.get(as, '/board')).text, '<section class="card week"', '</section>')).replaceAll(' , ', ', ');
  try {
    c.office.tick();   // (the Game Master starts)
    assert.equal(await week('bob'), 'This week in the club No minutes yet: yours can be the first.');
    const add = async (as: string, minutes: number, date = DAY): Promise<void> => approve(c, as === 'alice' ? 'bob' : 'alice', await proof(c, as, minutes, '', { date }));
    for (const [as, minutes] of [['sam1', 60], ['carol', 30], ['erin', 50], ['alice', 40], ['dave', 20]] as const) await add(as, minutes);
    await add('sam1', 10, '2026-12-07');
    // six of them: everybody with minutes, then who has none, the reader first and no name twice
    await add('finn', 45);
    const six = (me: string): string => `This week in the club 178 min that count, since Monday ${[['sam1', 'Sam A.', '49 min · 1 day'], ['erin', 'Erin', '35 min · 1 day'], ['finn', 'Finn', '31 min · 1 day'], ['alice', 'Alice', '28 min · 1 day'], ['carol', 'Carol', '21 min · 1 day'], ['dave', 'דנה', '14 min']]
      .map(([id, name, did]) => `${id === me ? 'You' : name} ${did}`).join(' ')} No minutes yet: `;
    assert.equal(await week('bob'), `${six('bob')}you, Sam B.`);
    assert.equal(await week('carol'), `${six('carol')}Bob, Sam B.`);
    // seven: the first five stand open, or four and the reader
    await add('bob', 12);
    const rows = async (as: string): Promise<{ open: string[]; more: string; rest: string[] }> => {
      const card = part((await c.get(as, '/board')).text, '<section class="card week"', '</section>'), at = card.indexOf('<details'), names = (html: string): string[] => [...html.matchAll(/<li(?: class="me")?><span>(.*?)<\/span>/g)].map((m) => words(m[1]));
      return { open: names(card.slice(0, at)), more: words(part(card, '<summary>', '</summary>')), rest: names(card.slice(at)) };
    };
    assert.deepEqual(await rows('erin'), { open: ['Sam A.', 'You', 'Finn', 'Alice', 'Carol'], more: '2 more', rest: ['דנה', 'Bob'] });
    assert.deepEqual(await rows('bob'), { open: ['Sam A.', 'Erin', 'Finn', 'Alice', 'You'], more: '2 more', rest: ['Carol', 'דנה'] });
    assert.match((await c.get('erin', '/board')).text, /<li class="me"><span>You<\/span><span>35 min · 1 day<\/span><\/li>/);
    // the numbers are the Game Master's
    const facts = c.office.gm.facts('2026-12-07').players;
    assert.deepEqual(facts.filter((p) => p.minutes).map((p) => [p.name, p.minutes, p.active_days]).sort(), [['Sam A.', 49, 1], ['Erin', 35, 1], ['Finn', 31, 1], ['Alice', 28, 1], ['Carol', 21, 1], ['דנה', 14, 0], ['Bob', 8, 0]].sort());
    // Monday morning: nobody has any yet, so last week's, with the way to its summary; and the first minutes of the week take its place
    c.clock.t = Date.parse('2026-12-14T09:30:00Z');
    c.office.tick();
    const thread = c.office.gm.weekRow('2026-12-14')!.thread;
    assert.match(await week('erin'), /^This week in the club No minutes yet\. Last week: Sam A\. 49 min · 1 day You 35 min · 1 day .* 2 more .* How last week went$/);
    assert.match((await c.get('erin', '/board')).text, new RegExp(`<a href="/board/t/${thread}">How last week went</a>`));
    assert.match(words((await c.get('erin', `/board/t/${thread}`)).text), /Weekly summary: 7–13 Dec .*Sam A\.\S* 49 \(1 day\)/);
    await add('carol', 30, '2026-12-14');
    assert.equal(await week('erin'), 'This week in the club 21 min that count, since Monday Carol 21 min · 1 day No minutes yet: you, Alice, Bob, דנה, Sam A., +2 How last week went');
  } finally { await c.close(); }
  // nobody to compare with, or a club that counts no minutes
  const alone = await club({ people: [BASE_CONFIG.people[0]] }), off = await club({ rules: { ...BASE_CONFIG.rules, preset: 'office' } });
  try { for (const x of [alone, off]) assert.doesNotMatch((await x.get(BASE_CONFIG.people[0].id, '/board')).text, /class="card week"/); } finally { await alone.close(); await off.close(); }
});

test('the week\'s challenges: what each one pays, how far I am and who did it, as the feed has them; on a Monday morning the week before\'s, until the new ones come', async () => {
  const c = await club({ office: { name: 'Sunday Soccer', theme: 'soccer' } });
  const card = async (as: string): Promise<string> => words(part((await c.get(as, '/board')).text, '<section class="card challenges"', '</section>')).replaceAll(' , ', ', ');
  const gm = async (): Promise<any> => (await c.get('bob', '/v0/feed')).json.game_master;
  try {
    assert.doesNotMatch((await c.get('bob', '/board')).text, /class="card challenges"/, 'before the Game Master posts the week\'s');
    c.office.tick();   // (the Game Master starts, and posts the week's)
    assert.deepEqual((await gm()).challenges.map((x: any) => [x.title, x.text, x.goal, x.coins]), [['Training week', '150 active minutes', 150, 30], ['Match fit', '4 active days', 4, 30], ['Show what you did', '1 approved activity', 1, 15]]);
    assert.equal(await card('bob'), 'This week\'s challenges Training week 30 coins 0 of 150 active minutes Match fit 30 coins 0 of 4 active days Show what you did 15 coins 0 of 1 approved activity');
    // minutes and activities; the Game Master pays at its next check
    for (const [as, minutes, date] of [['bob', 90, DAY], ['bob', 60, '2026-12-07'], ['carol', 30, DAY], ['dave', 20, DAY]] as const) await approve(c, as === 'bob' ? 'alice' : 'bob', await proof(c, as, minutes, '', { date }));
    c.office.tick();
    const doc = await gm(), [minutes, days, proofs] = doc.challenges, others = (me: string): string[] => proofs.done.filter((p: string) => p !== me);
    assert.deepEqual([proofs.done.slice().sort(), minutes.progress.bob, days.progress.bob], [['bob', 'carol', 'dave'], minutes.progress.bob, 2]);
    assert.ok(minutes.progress.bob > 0 && minutes.progress.bob < 150, String(minutes.progress.bob));
    const name = (id: string): string => ({ bob: 'Bob', carol: 'Carol', dave: 'דנה' } as Record<string, string>)[id];
    const by = (me: string): string => { const n = others(me).map(name); return `done by ${n.slice(0, -1).join(', ')} and ${n.at(-1)}`; };
    assert.equal(await card('bob'), `This week's challenges Training week 30 coins ${minutes.progress.bob} of 150 active minutes Match fit 30 coins 2 of 4 active days Show what you did done 15 coins 1 of 1 approved activity · ${by('bob')}`);
    assert.equal(await card('carol'), `This week's challenges Training week 30 coins ${minutes.progress.carol} of 150 active minutes Match fit 30 coins 1 of 4 active days Show what you did done 15 coins 1 of 1 approved activity · ${by('carol')}`);
    assert.match((await c.get('bob', '/board')).text, /<p class="what"><span><b>Show what you did<\/b> <span class="tag ok">done<\/span><\/span><span>15 coins<\/span><\/p>\n<progress max="1" value="1" aria-hidden="true"><\/progress>/);
    // in the page's order: the club's week, then the challenges, then my own activities
    inOrder((await c.get('bob', '/board')).text, '<section class="card week">', '<section class="card challenges">', '<section class="card own">');
    // Monday morning, before the new ones: last week's still count, and the card says until when
    c.clock.t = Date.parse('2026-12-14T07:00:00Z');
    c.office.tick();
    assert.equal(await card('bob'), `Last week's challenges Last week's days still count for them until the new ones come: Today 09:00. Training week 30 coins ${minutes.progress.bob} of 150 active minutes Match fit 30 coins 2 of 4 active days Show what you did done 15 coins 1 of 1 approved activity · ${by('bob')}`);
    // and then this week's, from nothing
    c.clock.t = Date.parse('2026-12-14T09:30:00Z');
    c.office.tick();
    assert.match(await card('bob'), /^This week's challenges Extra time 40 coins 0 of 200 active minutes Every day counts 40 coins 0 of 5 active days \S.* 0 of 1 (approved activity|match played)$/);
  } finally { await c.close(); }
  // the club's own time and the app's words for it (WorldFeed.when): in Tokyo it is Monday 08:30 while it is still Sunday
  // in UTC, and the line says today at 09:00 there, whatever time the reader's phone is in
  const tokyo = await club({ office: { name: 'Tokyo Kickers', theme: 'soccer', timezone: 'Asia/Tokyo' } });
  try {
    tokyo.office.tick();
    const head = async (): Promise<string> => words(part((await tokyo.get('bob', '/board')).text, '<section class="card challenges"', '<ol>'));
    assert.equal(await head(), 'This week\'s challenges');
    tokyo.clock.t = Date.parse('2026-12-13T23:30:00Z');
    tokyo.office.tick();
    assert.equal(await head(), 'Last week\'s challenges Last week\'s days still count for them until the new ones come: Today 09:00.');
    // past that time with no new thread yet (as when the board is too full for it): no time that has passed
    tokyo.clock.t = Date.parse('2026-12-14T00:30:00Z');
    assert.equal(await head(), 'Last week\'s challenges');
    tokyo.office.tick();
    assert.equal(await head(), 'This week\'s challenges');
  } finally { await tokyo.close(); }
  // a club that counts no minutes has no Game Master
  const off = await club({ rules: { ...BASE_CONFIG.rules, preset: 'office' } });
  try { off.office.tick(); assert.doesNotMatch((await off.get('alice', '/board')).text, /class="card challenges"/); } finally { await off.close(); }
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
      assert.doesNotMatch(asked, /class="card (my|asks|own|match)"|healthz/);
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

test('a club that a service hosts: its board page leads to the club\'s page there (Invite friends, as the apps\' menu says) and to its League; an office\'s only to its page', async () => {
  for (const theme of ['padel', 'office']) {
    const c = await club({ office: { name: 'Padel Pals', theme } });
    try {
      const R = c.office.runtime as { peoplePage?: () => string | null; leaguePage?: () => string | null };
      const top = async (): Promise<string> => part((await c.get('bob', '/board')).text, '<main>', '<div class="top">');
      assert.doesNotMatch(await top(), /brandrow|href=/, 'one that keeps its own people');
      R.peoplePage = () => 'https://hub.example.test/w/padel-pals';
      R.leaguePage = () => 'https://hub.example.test/league';
      const brand = theme === 'padel' ? 'Padel Pals' : 'Agent Office · \u2068Padel Pals\u2069';
      const league = theme === 'padel' ? '<a href="https://hub.example.test/league">League</a>' : '';
      assert.equal(await top(), `<main><div class="brandrow"><p class="brand">${brand}</p><nav class="host" aria-label="More"><a href="https://hub.example.test/w/padel-pals#invite">Invite friends</a>${league}</nav></div>\n`);
      // only web addresses
      R.peoplePage = () => 'javascript:alert(1)';
      R.leaguePage = () => 'not an address';
      assert.doesNotMatch(await top(), /brandrow|href=/);
    } finally { await c.close(); }
  }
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

  test('a match that is on: the open page follows it by its own clock, says full time at its end, and then shows the result; a form that is being written stays', async () => {
    const c = await club({ office: { name: 'Sunday Soccer', theme: 'soccer' } });
    try {
      // hosted, as the testers' clubs are: the line above the title has its links to the club's page and the League
      const R = c.office.runtime as { peoplePage?: () => string | null; leaguePage?: () => string | null };
      R.peoplePage = () => 'https://hub.example.test/w/sunday-soccer';
      R.leaguePage = () => 'https://hub.example.test/league';
      assert.equal(c.office.worldMatches.playNow('alice', c.office.now()), null);
      const m = await inFeed(c), start = Date.parse(m.at), T = m.timeline as any[], goal = T.find((x) => x.kind === 'goal'), end = T.at(-1), line = m.commentary.lines.find((l: any) => T[l.moment] === goal).text;
      const tab = await chrome.tab();
      await tab.cdp('Network.enable');
      await tab.cdp('Network.setExtraHTTPHeaders', { headers: { 'x-office-as': 'bob' } });
      await tab.cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 560, deviceScaleFactor: 2, mobile: true });
      await tab.cdp('Emulation.setFocusEmulationEnabled', { enabled: true });   // (a page that nobody sees asks for nothing)
      // the page's clock stands still until the test moves it
      await tab.cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'let at = Date.now(); Date.now = () => at; window.later = (s) => { at += s * 1000; };' });
      c.clock.t = start + (goal.t - 20) * 1000;
      await tab.goto(`${c.url}/board`);
      const when = `document.querySelector('.match .when').innerText.replace(/\\s+/g, ' ')`, first = `document.querySelector('#m-lines li')?.innerText`, so = (t: number): string => { const s = liveScore(m, t); return `LIVE NOW ${s.score} · ${s.clock}`; };
      const before = `${goal.score[0] - (goal.side === 'home' ? 1 : 0)} – ${goal.score[1] - (goal.side === 'away' ? 1 : 0)}`, after = goal.score.join(' – ');
      assert.equal(await tab.eval(when), so(goal.t - 20));
      for (const [seconds, score] of [[19.9, before], [20.1, after]] as const) {
        await tab.eval(`later(${seconds} - (window.was ?? 0)); window.was = ${seconds}`);
        await tab.until(`${when} === ${JSON.stringify(so(goal.t - 20 + seconds))}`, `the score ${seconds} s later`);
        assert.ok(so(goal.t - 20 + seconds).startsWith(`LIVE NOW ${score} · `));
        assert.equal(await tab.eval(`${first} === ${JSON.stringify(line)}`), score === after, 'the line of the goal comes with it');
      }
      assert.ok(await tab.eval<number>(`document.querySelectorAll('#m-lines li').length`) <= 3);
      await tab.eval(`later(${end.t} - ${goal.t}); window.was = 'the same page'`);
      await tab.until(`${when} === ${JSON.stringify(`FULL TIME ${m.home.name && T.findLast((x) => x.score).score.join(' – ')}`)}`, 'full time');
      assert.equal(await tab.eval(`/live|follows the match/i.test(document.querySelector('main').innerText) || !!document.querySelector('.live')`), false);
      // the server ended it; a thread that is being written keeps its page, then the page shows the result by itself
      c.clock.t = Date.parse(m.ends_at) + 5000;
      c.office.worldMatches.poll();
      const back = `document.dispatchEvent(new Event('visibilitychange'))`;
      await tab.click('#post > summary');
      await tab.fill('#post input[name=title]', 'Who brings the ball?');
      await tab.eval(`later(30); ${back}`);
      await tab.click('#post > summary');
      await tab.eval(back);
      await new Promise((r) => setTimeout(r, 300));
      assert.deepEqual(await tab.eval(`[window.was, document.querySelector('#post input[name=title]').value]`), ['the same page', 'Who brings the ball?']);
      await tab.fill('#post input[name=title]', '');
      await tab.leave(back);
      await tab.until(`${when} === ${JSON.stringify(`LAST MATCH today ${T.findLast((x) => x.score).score.join(' – ')}`)} && !window.was`, 'the result');
      // coming back within five minutes changes nothing; later it loads the page again
      for (const [seconds, same] of [[290, true], [20, false]] as const) {
        await tab.eval(`window.was = 'the same page'; later(${seconds})`);
        await tab.leave(back);
        if (!same) await tab.until(`!window.was && document.readyState === 'complete'`, 'a new page');
        else { await new Promise((r) => setTimeout(r, 300)); assert.equal(await tab.eval('window.was'), 'the same page'); }
      }
      // under the result, the two buttons are still in the first screen of the smallest iPhone
      assert.ok(await tab.eval<number>(`document.querySelector('.forms').getBoundingClientRect().bottom + scrollY`) < 553);
      // the links above the title: each one as high as a finger, and clear of the title's line
      assert.deepEqual(await tab.eval(`[...document.querySelectorAll('.host a')].map((a) => [a.innerText, a.getBoundingClientRect().height >= 44, a.getBoundingClientRect().bottom <= document.querySelector('.top').getBoundingClientRect().top])`), [['Invite friends', true, true], ['League', true, true]]);
      assert.deepEqual(tab.problems, []);
    } finally { await c.close(); }
  });

  test('on an iPhone: the club\'s own address offers its board first and no app button, and every small link of the board page is a finger high', async () => {
    const c = await club({ office: { name: 'Sunday Soccer', theme: 'soccer' } });
    try {
      const R = c.office.runtime as { peoplePage?: () => string | null; leaguePage?: () => string | null };
      R.peoplePage = () => 'https://hub.example.test/w/sunday-soccer';
      R.leaguePage = () => 'https://hub.example.test/league';
      c.office.tick();   // (the Game Master starts)
      const id = await proof(c, 'bob', 30);
      await approve(c, 'alice', id);
      const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
      const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36';
      const tab = await chrome.tab();
      await tab.cdp('Network.enable');
      await tab.cdp('Network.setExtraHTTPHeaders', { headers: { 'x-office-as': 'bob' } });
      await tab.cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 560, deviceScaleFactor: 2, mobile: true });
      await tab.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      const shown = `[...document.querySelectorAll('main a, main button')].filter((e) => e.checkVisibility()).map((e) => e.innerText.trim())`;
      for (const [agent, want] of [[IPHONE, ['Open the board', 'People and the invite link']], [ANDROID, ['Open in Agent Office', 'Open the board', 'People and the invite link', 'Copy']]] as const) {
        await tab.cdp('Emulation.setUserAgentOverride', { userAgent: agent });
        await tab.goto(`${c.url}/join`);
        assert.deepEqual(await tab.eval(shown), want, agent);
        assert.equal(await tab.eval(`[...document.querySelectorAll('main p.muted')].filter((e) => e.checkVisibility()).some((e) => e.innerText.startsWith('There is no iPhone or iPad app yet: your club is on its board page.'))`), agent === IPHONE);
      }
      // the board page, its thread page: each small link a finger high, and the space each one takes as it was
      await tab.cdp('Emulation.setUserAgentOverride', { userAgent: IPHONE });
      const small = `[...document.querySelectorAll('.tabs a, .host a, .back a, .me button')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).map((e) => e.innerText)`;
      for (const path of ['/board', `/board/t/${id}`]) {
        await tab.goto(c.url + path);
        assert.deepEqual(await tab.eval(small), [], path);
      }
      assert.ok(await tab.eval<number>(`document.querySelector('.back a').getBoundingClientRect().height`) >= 44);
      // a Monday morning: the club's week shows the way to last week's summary, a finger high too, in the place it had
      c.clock.t = Date.parse('2026-12-14T09:30:00Z');
      c.office.tick();
      await tab.goto(`${c.url}/board`);
      const link = `(() => { const a = document.querySelector('.week p > a'), p = a.parentElement.getBoundingClientRect(); return [a.innerText, a.getBoundingClientRect().height >= 44, Math.round(p.height)]; })()`;
      const [text, high, line] = await tab.eval<[string, boolean, number]>(link);
      assert.deepEqual([text, high], ['How last week went', true]);
      await tab.cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
      await tab.goto(`${c.url}/board`);
      assert.deepEqual(await tab.eval(link), ['How last week went', false, line]);
      assert.deepEqual(tab.problems, []);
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
