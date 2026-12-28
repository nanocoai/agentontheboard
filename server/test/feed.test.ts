// Feed deltas: a cursor close behind gets what changed; a cursor far behind (or made up) gets the snapshot, so a
// delta never reads the whole history. The change log is pruned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_CONFIG, SPEC_V0, testOffice, specErrors } from './helpers.ts';
import { delta, snapshot } from '../src/feed.ts';
import type { Viewer } from '../src/types.ts';
import { Store } from '../src/store.ts';
import { openNodeSqlite } from '../src/db/node-sqlite.ts';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const bob: Viewer = { person: 'bob', member: true, admin: false };
const posts = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `p${from + i}`, kind: 'post', at: '2026-12-02T11:00:00Z', actor: 'demo:carol', scope: 'open-room', text: `post ${from + i}` }));

test('a cursor far behind gets the snapshot; a near one gets what changed', () => {
  const { office } = testOffice();
  const ctx = () => ({ office, viewer: bob, base: 'http://localhost', now: office.now() });
  const start = office.cursor();
  office.ingest('hook', { events: posts(600) });
  const far = delta(ctx(), start)!;
  assert.ok('full' in far, 'more new events than a snapshot holds: the snapshot');
  assert.deepEqual(specErrors('live', far), []);
  // a made-up cursor: today's change version, event 0
  const forged = delta(ctx(), office.cursor().split('.')[0] + '.0')!;
  assert.ok('full' in forged, 'event 0 does not make the server read every event');
  // the change log, too
  const old = office.cursor();
  office.store.tx(() => { for (let i = 0; i < 2500; i++) office.changed(['live']); });
  const behind = delta(ctx(), old.split('.')[0] + '.' + office.store.eventSeq())!;
  assert.ok('full' in behind, 'thousands of changes behind: the snapshot');
  // close behind: a delta with the new event only
  const near = office.cursor();
  office.ingest('hook', { events: posts(1, 1000) });
  const d = delta(ctx(), near)!;
  assert.ok(!('full' in d));
  assert.equal((d.events as unknown[]).length, 1);
  assert.deepEqual(specErrors('live', d), []);
});

test("what's new: a roadmap item comes next or later, an idea can be building, the viewer's own ideas are mine", () => {
  const { office } = testOffice({ whats_new: [
    { id: 'r1', at: '2026-12-01T09:00:00Z', kind: 'roadmap', title: 'Padel matches', horizon: 'next' },
    { id: 'r2', at: '2026-12-01T09:00:00Z', kind: 'roadmap', title: 'A phone app', horizon: 'later' },
    { id: 'q1', at: '2026-12-01T10:00:00Z', kind: 'request', title: 'Dark mode', by: 'carol', state: 'building' },
  ] });
  office.store.run('INSERT INTO news (id, at, kind, title, by, state) VALUES (?,?,?,?,?,?)', 'req:x', '2026-12-02T11:00:00Z', 'request', 'Bigger names', 'bob', 'open');
  const f = snapshot({ office, viewer: bob, base: 'http://localhost', now: office.now() }) as any;
  assert.deepEqual(specErrors('feed', f), []);
  const by = (id: string) => f.whats_new.find((n: Record<string, unknown>) => n.id === id);
  assert.equal(by('r1').horizon, 'next');
  assert.equal(by('r2').horizon, 'later');
  assert.equal(by('q1').state, 'building');
  assert.equal(by('req:x').mine, true, "bob's own idea, in bob's feed");
  assert.equal(by('q1').mine, undefined);
  const alice = snapshot({ office, viewer: { person: 'alice', member: true, admin: false }, base: 'http://localhost', now: office.now() }) as any;
  assert.equal(alice.whats_new.find((n: Record<string, unknown>) => n.id === 'req:x').mine, undefined, 'not in anyone else\'s');
});

test('an office file made before a column was added gets it when it opens', () => {
  const dir = mkdtempSync(join(tmpdir(), 'office-store-'));
  const old = new DatabaseSync(join(dir, 'office.db'));
  old.exec('CREATE TABLE news (id TEXT PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, by TEXT, state TEXT)');
  old.exec("INSERT INTO news (id, at, kind, title) VALUES ('n1', '2026-12-01T09:00:00Z', 'new', 'Kept')");
  old.close();
  const s = new Store(openNodeSqlite(join(dir, 'office.db')));
  assert.ok(s.all('PRAGMA table_info(news)').some((c) => c.name === 'horizon'));
  assert.equal(s.get('SELECT title FROM news WHERE id = ?', 'n1')?.title, 'Kept', 'what was there stays');
  s.close();
  const again = new Store(openNodeSqlite(join(dir, 'office.db')));
  assert.equal(again.all('PRAGMA table_info(news)').filter((c) => c.name === 'horizon').length, 1, 'opening it again adds nothing');
  again.close();
});

test('the change log is pruned', () => {
  const { office } = testOffice();
  office.store.tx(() => { for (let i = 0; i < 25_000; i++) office.changed(['live']); });
  office.tick();
  const n = Number(office.store.get('SELECT COUNT(*) AS n FROM changes')!.n);
  assert.ok(n <= 20_100, `kept ${n} change rows`);
  const c = office.cursor();
  office.changed(['presence']);
  assert.ok(!('full' in delta({ office, viewer: bob, base: 'http://localhost', now: office.now() }, c)!), 'recent cursors still get deltas');
});

test("a person's pet is in the feed (avatar.companion)", () => {
  const { office } = testOffice({ people: [
    { id: 'alice', kind: 'human', name: 'Alice', avatar: { cast: 'default:bot-mint', companion: 'default:robo-pup' } },
    { id: 'bob', kind: 'human', name: 'Bob', avatar: { cast: 'default:bot-coral' } },
  ] });
  const doc = snapshot({ office, viewer: bob, base: 'http://localhost', now: office.now() });
  const people = doc.people as Array<{ id: string; avatar?: { companion?: string } }>;
  assert.equal(people.find((p) => p.id === 'alice')!.avatar!.companion, 'default:robo-pup');
  assert.equal(people.find((p) => p.id === 'bob')!.avatar!.companion, undefined);
  assert.deepEqual(specErrors('feed', doc), []);
});

test("the office's rules are in the feed (office.rules), as the config says", () => {
  const { office } = testOffice();
  const snap = snapshot({ office, viewer: bob, base: 'http://localhost', now: office.now() });
  assert.deepEqual(specErrors('feed', snap), []);
  const rules = (snap.office as Record<string, unknown>).rules as Record<string, any>;
  const cfg = office.cfg.rules;
  const merge = rules.earn.find((e: Record<string, unknown>) => e.id === 'merge');
  assert.deepEqual(merge, { id: 'merge', on: 'merged', to: 'author', xp: cfg.earn.merge.xp });
  const fast = rules.earn.find((e: Record<string, unknown>) => e.id === 'fast_answer');
  assert.equal(fast.max_per_day, cfg.earn.fast_answer.max_per_day!.n);
  const review = rules.earn.find((e: Record<string, unknown>) => e.id === 'review_approved');
  assert.equal(review.max_per_day, undefined, 'a cap on the office board\'s approvals only is no cap on the rule');
  const claim = rules.earn.find((e: Record<string, unknown>) => e.id === 'claim');
  assert.equal(claim.variable, true, 'a rule whose source states the XP says so');
  assert.equal(claim.xp, undefined);
  assert.equal(rules.waits.grace_hours, cfg.waits.grace_hours);
  assert.equal(rules.waits.cap, cfg.waits.cap);
  assert.equal(rules.gifts.weekly, cfg.gifts.weekly?.coins ?? 0);
  assert.equal(rules.gifts.hello_max, office.cfg.shop.hello.max_coins);
  assert.equal(rules.office_levels.length, cfg.office_levels.levels.length);
  assert.deepEqual(rules.presence, cfg.presence, 'the presence windows, for the pills\' hover words');
});

test("the spec's beats and an event's speech: one line each, no words when redacted, no other field on a beat, 100 beats at most", () => {
  const { office } = testOffice();
  const doc = snapshot({ office, viewer: bob, base: 'http://localhost', now: office.now() }) as Record<string, any>;
  const at = '2026-12-02T12:00:00Z';
  const beat = (i: number) => ({ id: `b-${i}`, play_at: at, scene: 'talk', actor: 'alice', target: 'bob', lines: ['Coffee?', 'Sure.'],
    topic: 'Release day', visibility: 'public' });
  doc.events = [{ id: 'e-1', at, kind: 'ask', actor: 'alice', targets: ['bob'], speech: ['Got a minute?', 'Sure.'] },
    { id: 'e-2', at, kind: 'approved', actor: 'bob', targets: ['alice'], visibility: 'restricted', redacted: true }];
  doc.beats = [...Array.from({ length: 99 }, (_, i) => beat(i)),
    { id: 'b-99', play_at: at, scene: 'meeting', actor: 'alice', target: 'bob', visibility: 'restricted', redacted: true }];
  assert.deepEqual(specErrors('feed', doc), [], 'lines and a topic on one line, a redacted beat without words, 100 beats');
  const paths = (d: unknown) => [...new Set(specErrors('feed', d).map((e) => e.split(' ')[0]))].sort();
  // a line of more than one line: a new line, a tab, a line separator
  const rows = structuredClone(doc);
  rows.events[0].speech[1] = 'Sure,\nnow.';
  rows.beats[0].lines[0] = 'Coffee\tlater?';
  rows.beats[1].topic = 'Release\u2028day';
  assert.deepEqual(paths(rows), ['/beats/0/lines/0', '/beats/1/topic', '/events/0/speech/1']);
  // words of something redacted: an event's speech, a beat's lines and topic
  const told = structuredClone(doc);
  told.events[1].speech = ['The launch plan'];
  told.beats[99].lines = ['The launch plan'];
  told.beats[99].topic = 'The launch plan';
  assert.deepEqual(paths(told), ['/beats/99', '/beats/99/lines', '/beats/99/topic', '/events/1', '/events/1/speech']);
  // a field a beat does not have (its source), and a 101st beat
  const more = structuredClone(doc);
  more.beats[2].source_ref = 'thread-123';
  more.beats.push(beat(100));
  assert.deepEqual(paths(more), ['/beats', '/beats/2']);
});

// A sentence (an event's text and speech, a beat's lines and its topic...: sentenceLine) may hold the three direction
// marks a Hebrew or Arabic sentence with a Latin word in it often needs, and the isolate around a name in it (FSI ...
// PDI); a name (oneLine: an office's own words, a wing's name) holds none. Both refuse the embeddings, the overrides and
// the other isolates (LRI, RLI).
test("a sentence may hold a direction mark and a name's isolate, a name none; neither an embedding, an override or another isolate", () => {
  const { office } = testOffice();
  const doc = snapshot({ office, viewer: bob, base: 'http://localhost', now: office.now() }) as Record<string, any>;
  const at = '2026-12-02T12:00:00Z';
  const hebrew = 'מיזגתי את ה-PR\u200f!';   // "I merged the PR!": the right-to-left mark keeps the "!" at its end
  doc.events = [{ id: 'e-1', at, kind: 'approved', actor: 'alice', targets: ['bob'], speech: [hebrew, '\u200eOK, merged'] }];
  doc.beats = [{ id: 'b-1', play_at: at, scene: 'meeting', actor: 'alice', target: 'bob', lines: ['تم الدمج\u061c 2', hebrew],
    topic: 'תוכנית Q3\u200f', visibility: 'public' }];
  assert.deepEqual(specErrors('feed', doc), [], 'a right-to-left mark, a left-to-right mark and an Arabic letter mark');
  const paths = (d: unknown) => [...new Set(specErrors('feed', d).map((e) => e.split(' ')[0]))].sort();
  for (const u of [0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069]) {
    const turned = structuredClone(doc);
    const c = String.fromCodePoint(u);
    turned.events[0].speech[0] = `Shipped ${c}the fix`;
    turned.beats[0].lines[1] = `${c}${hebrew}`;
    turned.beats[0].topic = `The plan${c}`;
    const isolate = u === 0x2068 || u === 0x2069;
    assert.deepEqual(paths(turned), isolate ? [] : ['/beats/0/lines/1', '/beats/0/topic', '/events/0/speech/0'], `U+${u.toString(16)} in a sentence`);
  }
  // a name isolated in a sentence: the score after a right-to-left loser stays as it is
  const isolated = structuredClone(doc);
  isolated.events[0].speech[0] = 'Ana beat \u2068דנה\u2069 6–4';
  assert.deepEqual(specErrors('feed', isolated), []);
  // a name with a right-to-left mark: a wing's name, the office's word for itself
  const named = structuredClone(doc);
  named.office.layout = { ref: 'default:studio', ...named.office.layout, wings: [{ id: 'south', name: '\u200fדרום' }] };
  named.office.theme = { ...named.office.theme, place: 'מעבדה\u200f' };
  assert.deepEqual(paths(named), ['/office/layout/wings/0/name', '/office/theme/place']);
  // the two rules differ in the three marks and the name's isolate (FSI, PDI) only
  const marks = [0x200e, 0x200f, 0x061c, 0x2068, 0x2069];
  const differ: string[] = [];
  for (let u = 0; u < 0x3100; u++) {
    if (u >= 0xd800 && u < 0xe000) continue;
    const t = `a${String.fromCodePoint(u)}b`;
    const name = specErrors('feed', t, 'oneLine').length === 0;
    const sentence = specErrors('feed', t, 'sentenceLine').length === 0;
    if (sentence !== (name || marks.includes(u)) || (name && marks.includes(u))) differ.push(`U+${u.toString(16)}`);
  }
  assert.deepEqual(differ, [], 'sentenceLine takes what oneLine takes, the three marks, FSI and PDI');
});

// The feed's one-line sentences (spec/docs/model.md, Names): each field a name can be in that an app shows on one line
// follows the sentence rule; the texts on more lines (a wait's whole ask and summary, a news item's body, a challenge's
// text) stay plain text. The server cleans each one-line sentence on its way out (one-line.ts sentenceLineText).
test("the one-line sentences a name can be in follow sentenceLine; the texts on more lines stay plain", () => {
  const schema = JSON.parse(readFileSync(join(SPEC_V0, 'feed.schema.json'), 'utf8'));
  const d = schema.$defs, score = d.score.properties;
  const sentences: Record<string, Record<string, unknown>> = {
    'event text': d.event.properties.text, 'event speech': d.event.properties.speech.items, 'subject title': d.subject.properties.title,
    'wait text': d.wait.properties.text, 'history text': score.history.items.properties.text, 'not paid text': score.not_paid.items.properties.text,
    'not paid why': score.not_paid.items.properties.why, 'commentary line': d.worldMatch.properties.commentary.properties.lines.items.properties.text,
    'news title': d.newsItem.properties.title, 'challenge title': d.challenge.properties.title, 'lock reason': d.shopItem.properties.lock_reason,
    'beat line': d.beat.properties.lines.items, 'beat topic': d.beat.properties.topic,
  };
  for (const [what, s] of Object.entries(sentences)) assert.deepEqual([s.$ref, s.type], ['#/$defs/sentenceLine', 'string'], what);
  const plain: Record<string, Record<string, unknown>> = { 'wait full_text': d.wait.properties.full_text, 'wait summary': d.wait.properties.summary,
    'news body': d.newsItem.properties.body, 'challenge text': d.challenge.properties.text };
  for (const [what, s] of Object.entries(plain)) assert.deepEqual([s.$ref, s.type], [undefined, 'string'], what);
  // in a document: an isolated name and a mark pass; a new line, an override and LRI do not
  const { office } = testOffice();
  const doc = snapshot({ office, viewer: bob, base: 'http://localhost', now: office.now() }) as Record<string, any>;
  const at = '2026-12-02T12:00:00Z';
  const put = (text: string) => {
    const x = structuredClone(doc);
    x.events = [{ id: 'e-1', at, kind: 'merged', actor: 'alice', text, subject: { kind: 'pull_request', ref: 'web#1', title: text } }];
    x.waits = [{ id: 'w-1', from: 'alice', to: ['bob'], since: at, text, full_text: `${text}\n\nMore`, summary: `${text}\nMore` }];
    x.whats_new = [{ id: 'n-1', at, kind: 'new', title: text, body: `${text}\n\nMore` }];
    return [...new Set(specErrors('feed', x).map((e) => e.split(' ')[0]))].sort();
  };
  assert.deepEqual(put('\u200eAna beat \u2068דנה\u2069 6–4'), []);
  for (const bad of ['Merged\nthe fix', 'Merged \u202ethe fix', 'Merged \u2066the fix\u2069']) {
    assert.deepEqual(put(bad), ['/events/0/subject/title', '/events/0/text', '/waits/0/text', '/whats_new/0/title'], JSON.stringify(bad));
  }
});

test('presence follows the windows of the rules: working, around, away, offline', () => {
  const { office } = testOffice();
  const P = office.cfg.rules.presence, now = office.now(), M = 60_000;
  office.ingest('hook', { events: [], presence: [
    { identity: 'demo:alice', lastSeen: now - M, lastActive: now - (P.working_minutes - 1) * M },
    { identity: 'demo:bob', lastSeen: now - (P.around_minutes - 1) * M },
    { identity: 'demo:carol', lastSeen: now - (P.around_minutes + 1) * M },
  ] } as never);
  const st = office.presence(now);
  assert.deepEqual(['alice', 'bob', 'carol'].map((p) => st.get(p)?.state), ['working', 'around', 'away']);
  assert.equal(office.presence(now + P.away_hours * 60 * M).get('carol')?.state, 'offline', 'not seen in away_hours: offline');
});

test("an office's own words and its wings reach the feed as the spec has them; an office without them sends none", () => {
  const theme = { sign_text: 'EXAMPLE LAB', accent: '#5ff5d2', place: 'lab', place_icon: '🧪', seat: 'bench', upgrades_label: 'Lab upgrades' };
  const wings = [{ id: 'north', name: 'North wing' }, { id: 'south', name: 'South wing' }];
  const people = BASE_CONFIG.people.map((p) => (p.id === 'alice' ? { ...p, wing: 'north' } : p.id === 'bob' ? { ...p, wing: 'south' } : p));
  const { office } = testOffice({ office: { name: 'Example Lab', theme, layout: { ref: 'default:studio', floors: ['ground'], wings } }, people });
  const doc = snapshot({ office, viewer: bob, base: 'http://localhost', now: office.now() }) as Record<string, any>;
  assert.deepEqual(specErrors('feed', doc), []);
  // the spec refuses what office.yaml refuses: a word or a wing's name on more than one line, a wing's name past 40
  const odd = structuredClone(doc);
  odd.office.theme.place = 'lab\nB';
  odd.office.theme.seat = 'bench\u2028A';
  odd.office.layout.wings[0].name = 'N'.repeat(41);
  odd.office.layout.wings[1].name = 'South\u0007wing';
  assert.deepEqual(specErrors('feed', odd).map((e) => e.split(' ')[0]).sort(),
    ['/office/layout/wings/0/name', '/office/layout/wings/1/name', '/office/theme/place', '/office/theme/seat']);
  assert.deepEqual(doc.office.theme, theme, 'the words go out with the look');
  assert.deepEqual(doc.office.layout, { ref: 'default:studio', floors: ['ground'], wings });
  const wingOf = (id: string) => doc.people.find((p: { id: string }) => p.id === id)?.wing;
  assert.deepEqual(['alice', 'bob', 'carol'].map(wingOf), ['north', 'south', undefined], 'a wing as office.yaml gives it; none: none');
  const plain = testOffice().office;
  const before = snapshot({ office: plain, viewer: bob, base: 'http://localhost', now: plain.now() }) as Record<string, any>;
  assert.deepEqual(specErrors('feed', before), []);
  assert.equal(before.office.theme, undefined, 'no look, no words');
  assert.deepEqual(before.office.layout, { ref: 'default:studio' });
  assert.ok(before.people.every((p: Record<string, unknown>) => !('wing' in p)));
});

test("a score's week is the XP of the last seven days, however many lines there were", () => {
  const { office, clock } = testOffice({ opening: { at: '2026-12-01T00:00:00Z', balances: { bob: { xp: 500 } } } });
  const DAY = 86_400_000, start = clock.now();
  // points a source states, as the flight's tests use them
  const earn = (id: string, points: number): void => { office.ingest('hook', { events: [{ id, kind: 'post', at: new Date(clock.now()).toISOString(), actor: 'demo:bob', data: { claim: 'press', url: id, points }, subject: { kind: 'doc', ref: id, title: id } }] }); };
  const score = (): any => { const f = snapshot({ office, viewer: bob, base: 'http://localhost', now: office.now() }) as any; assert.deepEqual(specErrors('feed', f), []); return f.scores.bob; };
  assert.equal(score().week, 0, 'what the office started with is no work of this week');
  earn('old', 9);
  clock.set(new Date(start + 6 * DAY).toISOString());
  for (let i = 0; i < 60; i++) earn(`new-${i}`, 2);
  const now = score(), lines = now.history.filter((h: any) => h.xp > 0 && h.rule !== 'opening');
  assert.equal(now.week, 9 + 120);
  assert.ok(lines.length <= 50 && lines.reduce((n: number, h: any) => n + h.xp, 0) < now.week, 'the history alone would say less');
  // nothing new happens, and still the first day falls out of the week
  clock.set(new Date(start + 7 * DAY + 3_600_000).toISOString());
  assert.equal(score().week, 120);
  assert.equal(score().xp, 500 + 129, 'the sum of all stays');
});
