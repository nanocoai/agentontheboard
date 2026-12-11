// Feed deltas: a cursor close behind gets what changed; a cursor far behind (or made up) gets the snapshot, so a
// delta never reads the whole history. The change log is pruned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_CONFIG, testOffice, specErrors } from './helpers.ts';
import { delta, snapshot } from '../src/feed.ts';
import type { Viewer } from '../src/types.ts';
import { Store } from '../src/store.ts';
import { openNodeSqlite } from '../src/db/node-sqlite.ts';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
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
