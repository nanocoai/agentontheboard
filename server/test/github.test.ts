// The github connector on made-up recordings: repos mode (merges, reviews, review requests as waits, private repos)
// and referenced mode on PR references a board source stored (refs.ts). Its tests with a real board source are in
// the board connector's folder (src/connectors/<board connector>/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { testOffice, specErrors } from './helpers.ts';
import { snapshot } from '../src/feed.ts';
import type { Viewer } from '../src/types.ts';

const T = Date.parse('2026-12-02T12:00:00Z');
const H = 3_600_000;
const at = (h: number): string => new Date(T + h * H).toISOString();
const file = (doc: unknown): string => { const d = mkdtempSync(join(tmpdir(), 'office-gh-')); const f = join(d, 'fx.json'); writeFileSync(f, JSON.stringify(doc)); return f; };
const feedFor = (o: ReturnType<typeof testOffice>['office'], v: Viewer): any => snapshot({ office: o, viewer: v, base: 'http://localhost', now: o.now() });
const pull = (n: number, user: string, title: string, extra: Record<string, unknown> = {}) => ({
  number: n, title, html_url: `https://code.example.com/example-org/web/pull/${n}`, state: 'closed', merged_at: null, closed_at: null,
  created_at: at(-8), updated_at: at(-1), user: { login: user }, ...extra,
});

test('repos mode: merges, approvals, review requests and private repos', async () => {
  const fx = file({
    repos: {
      web: {
        private: false,
        pulls: [
          pull(12, 'alice-gh', 'Login page', { merged_at: at(-2), closed_at: at(-2) }),
          pull(13, 'bob-gh', 'Search box', { state: 'open', requested_reviewers: [{ login: 'alice-gh' }] }),
        ],
        reviews: { 12: [{ id: 1, user: { login: 'bob-gh' }, state: 'APPROVED', submitted_at: at(-3) }] },
        requests: { 13: [{ login: 'alice-gh', at: at(-5) }] },
      },
      core: { private: true, pulls: [pull(3, 'bob-gh', 'Secret core change', { merged_at: at(-1), closed_at: at(-1) })] },
    },
  });
  const { office } = testOffice({ sources: [{ id: 'gh', type: 'github', mode: 'recorded', fixture: fx, repos: ['web', 'core'], options: { org: 'example-org' } }] });
  await office.syncAll();
  const b = office.balances();
  assert.equal(b.get('alice')!.xp, 5, 'merged web#12');
  assert.equal(b.get('bob')!.xp, 4 + 5, 'approved web#12, merged core#3');
  const f = feedFor(office, { person: 'alice', member: true, admin: false });
  assert.deepEqual(specErrors('feed', f), []);
  assert.equal(f.waits.length, 1);
  assert.deepEqual([f.waits[0].from, f.waits[0].to, f.waits[0].kind], ['bob', ['alice'], 'review']);
  const core = f.events.find((e: any) => e.kind === 'merged' && e.redacted);
  assert.ok(core, 'a private repo is restricted (no readers named)');
  assert.ok(!JSON.stringify(f).includes('Secret core change'));
});

test('referenced mode: checks the PRs a board source stored (refs.ts) and pays each merge to its author once', async () => {
  const gh = file({ state: { 'web#12': { merged: true, login: 'bob-gh', mt: T - 1 * H, st: 'merged', r: 'web', at: T } } });
  const { office } = testOffice({
    sources: [
      // any source can be the board: here a webhook source, with the references a board connector would store
      { id: 'boards', type: 'webhook', secret_env: 'TEST_HOOK_SECRET', privacy: 'members' },
      { id: 'gh', type: 'github', mode: 'recorded', fixture: gh, options: { mode: 'referenced', refs_from: 'boards', org: 'example-org' } },
    ],
  });
  office.store.setKv('refs:boards', [{ key: 'web#12', n: '12', repos: ['web'], board: 'team', private: false, last: T - 2 * H, wantReviews: false }]);
  await office.syncAll();
  await office.syncAll();
  assert.equal(office.balances().get('bob')!.xp, 5, 'one merge payment for web#12');
  const merges = office.store.all("SELECT source FROM events WHERE kind = 'merged'").map((r) => r.source);
  assert.deepEqual(merges, ['gh']);
  const f = feedFor(office, { person: 'alice', member: true, admin: false });
  assert.deepEqual(specErrors('feed', f), []);
  const ev = (f.events as any[]).find((e) => e.kind === 'merged');
  assert.equal(ev.redacted, undefined, 'the board source is open to members, so its merges are too');
  assert.equal(ev.subject.ref, 'web#12');
  assert.equal(ev.subject.url, 'https://github.com/example-org/web/pull/12');
});
