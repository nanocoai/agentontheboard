// What an office says of itself for the list that checks itself off (steps.ts): GitHub's messages, who is who there, the
// agents; and the edits behind it. A secret and a key are in the answer to the edit that asks for them, and nowhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice } from './helpers.ts';
import { pingMessage, posted, pullMessage, reviewMessage, type Account, type Repo } from './github-messages.ts';
import { githubHook, keptHookSecret, takeMessage } from '../src/connectors/github-hook.ts';
import { AgentTokens } from '../src/board/tokens.ts';
import { officeSteps, stepEdit, unknownLogins } from '../src/steps.ts';
import { AT, GH_ORG_FIRST, ghLine, WHERE_SCRIPT } from '../src/gh-line.ts';

const T = Date.parse('2026-12-02T12:00:00Z'), H = 3_600_000, BASE = 'https://acme.example.test';
const at = (h: number): string => new Date(T + h * H).toISOString().replace('.000Z', 'Z');
const web: Repo = { id: 501, full: 'example-org/web' };
const ana: Account = { login: 'octo-ana', id: 13 }, bob: Account = { login: 'bob-gh', id: 12 }, robot: Account = { login: 'fable-bot[bot]', id: 99 };

/** An office whose source of GitHub's messages is there and off, as the hub makes one. */
function make() {
  const t = testOffice({ sources: [{ id: 'github', type: 'github-hook', enabled: false, privacy: 'members' }], server: { port: 0 } });
  const tokens = new AgentTokens(t.office);
  let n = 0;
  return {
    ...t, tokens, steps: () => officeSteps(t.office, tokens, BASE),
    edit: (edit: 'github' | 'login' | 'agent', body: Record<string, unknown>): any => stepEdit(t.office, tokens, 'alice', edit, body),
    /** A message as the route takes it, signed with the office's secret of now (or another one). */
    tell: (event: string, doc: unknown, secret = keptHookSecret(t.office.secrets, 'github')) => {
      const m = posted(secret, event, doc), hook = githubHook(t.office)!;
      return hook.signed(Buffer.from(m.body), m.headers['x-hub-signature-256']) ? takeMessage(t.office, hook, Buffer.from(m.body), { event, delivery: `d-${++n}` }).status : 401;
    },
    xp: (p: string): number => t.office.balances().get(p)!.xp,
  };
}
type Made = ReturnType<typeof make>;
const merged = (t: Made, n: number, by: Account, repo = web): number => t.tell('pull_request', pullMessage('closed', repo, { number: n, title: `Work ${n}`, by, at: at(-2), merged: at(-2) }));

test('GitHub, from off to its first hello: the secret comes with Connect, again on a click, and the steps never hold it', () => {
  const t = make();
  const before = t.steps().github!;
  assert.deepEqual([before.on, before.secret, before.first, before.address], [false, false, null, `${BASE}/hooks/github`]);
  assert.equal(githubHook(t.office), null, 'off: nobody listens');
  const on = t.edit('github', { on: true });
  assert.match(on.secret, /^[0-9a-f]{64}$/);
  assert.deepEqual([t.steps().github!.on, t.steps().github!.secret, t.steps().github!.first], [true, true, null]);
  assert.equal(t.edit('github', { secret: 'show' }).secret, on.secret, 'the same one, for the next repository');
  assert.equal(t.tell('ping', pingMessage({ hook: 7, repo: web, events: ['push', 'pull_request'] })), 202);
  t.clock.add(12_000);
  const g = t.steps().github!;
  assert.deepEqual(g.hooks, [{ of: 'example-org/web', org: false, at: at(0), missing: ['pull_request_review'] }], 'which box is not ticked at GitHub');
  assert.deepEqual([g.first, g.last?.at, g.pulls], [at(0), at(0), 0]);
  // a new secret: the old one is refused from now on
  const renewed = t.edit('github', { secret: 'renew' });
  assert.notEqual(renewed.secret, on.secret);
  assert.deepEqual([t.tell('ping', pingMessage({ hook: 7, repo: web }), on.secret), t.tell('ping', pingMessage({ hook: 7, repo: web }))], [401, 202]);
  // off: it stops listening; what came stays
  merged(t, 1, bob);
  assert.deepEqual([t.edit('github', { on: false }), t.steps().github!.on, t.steps().github!.pulls, githubHook(t.office)], [{ ok: true }, false, 1, null]);
  assert.equal(t.edit('github', { on: true }).secret, renewed.secret, 'on again: the same secret, so the webhook at GitHub goes on working');
  const said = JSON.stringify(t.steps());
  for (const s of [on.secret, renewed.secret]) assert.equal(said.includes(s), false);
});

test('an office whose secret is in its environment: it is neither shown nor renewed here', () => {
  process.env.TEST_GITHUB_HOOK = 'from-the-environment';
  const { office } = testOffice({ sources: [{ id: 'github', type: 'github-hook', secret_env: 'TEST_GITHUB_HOOK', privacy: 'members' }], server: { port: 0 } }), tokens = new AgentTokens(office);
  assert.deepEqual([officeSteps(office, tokens, BASE).github!.own_secret, officeSteps(office, tokens, BASE).github!.on], [true, true]);
  for (const secret of ['show', 'renew']) assert.match((stepEdit(office, tokens, 'alice', 'github', { secret }) as { error: string }).error, /TEST_GITHUB_HOOK/);
  assert.deepEqual(stepEdit(office, tokens, 'alice', 'github', { on: true }), { ok: true });
});

test('who is who: a login that did something is in the list until somebody says whose it is, and the points from before are theirs then', () => {
  const t = make();
  t.edit('github', { on: true });
  for (const n of [1, 2, 3]) merged(t, n, ana);
  t.tell('pull_request_review', reviewMessage(web, { number: 9, title: 'Lamp', by: bob, at: at(-1) }, { id: 5, by: ana, state: 'approved', at: at(-1) }));
  merged(t, 4, robot);
  const [first, second, ...rest] = t.steps().logins;
  assert.deepEqual([first.login, first.merged, first.reviewed, first.bot], ['octo-ana', 3, 1, false]);
  assert.deepEqual([second.login, second.merged, second.bot, rest], ['fable-bot[bot]', 1, true, []]);
  assert.equal(t.xp('carol'), 0);
  assert.deepEqual(t.edit('login', { login: '@octo-ana', person: 'carol' }), { ok: true });
  assert.equal(t.xp('carol'), 3 * 5 + 4, 'three merged pull requests and a review, all from before');
  assert.deepEqual(unknownLogins(t.office).map((x) => x.login), ['fable-bot[bot]']);
  assert.deepEqual(t.steps().people.find((p) => p.id === 'carol')!.github, ['octo-ana']);
  // it was the wrong person: a login is one person's, and what comes from now on goes to the right one. What was paid stays
  // (the ledger only adds: store.ts), and the page says so
  assert.deepEqual(t.edit('login', { login: 'Octo-Ana', person: 'bob' }), { ok: true });
  const of = (id: string): string[] => t.steps().people.find((p) => p.id === id)!.github;
  merged(t, 5, ana);
  assert.deepEqual([of('carol'), of('bob').includes('Octo-Ana'), t.xp('carol'), t.xp('bob')], [[], true, 3 * 5 + 4, 5]);
  // nobody's again
  assert.deepEqual(t.edit('login', { login: 'octo-ana', person: '' }), { ok: true });
  assert.deepEqual(unknownLogins(t.office).map((x) => x.login), ['octo-ana', 'fable-bot[bot]']);
});

test('a bot becomes an agent of somebody: what it merges is that person\'s', () => {
  const t = make();
  t.edit('github', { on: true });
  merged(t, 4, robot);
  const r = t.edit('login', { login: 'fable-bot[bot]', owner: 'carol' });
  assert.deepEqual([r.ok, r.name, t.steps().logins], [true, 'fable-bot', []]);
  const made = t.steps().people.find((p) => p.id === r.agent)!;
  assert.deepEqual([made.kind, made.owner, made.github], ['agent', 'carol', ['fable-bot[bot]']]);
  assert.equal(t.xp('carol'), 5);
  assert.match(t.edit('login', { login: 'fable-bot[bot]', owner: 'bob' }).error, /already/);
  assert.match(t.edit('login', { login: 'other[bot]', owner: r.agent }).error, /person/, 'an agent owns no agent');
});

test('a login that is none, a person who is gone, an identity that office.yaml itself gives: said, and nothing changes', () => {
  const t = make();
  const was = JSON.stringify(t.office.overrides());
  for (const login of ['', 'a b', '../x', '<b>', 'x'.repeat(200)]) assert.match(t.edit('login', { login, person: 'carol' }).error, /GitHub name/);
  assert.match(t.edit('login', { login: 'octo-ana', person: 'nobody' }).error, /not in the office/);
  assert.match(t.edit('login', { login: 'alice-gh', person: 'carol' }).error, /Alice Example's already/, 'office.yaml says so');
  assert.equal(JSON.stringify(t.office.overrides()), was);
});

test('a new secret opens the step again, until GitHub comes with it', () => {
  const t = make(), renewed = (): boolean => t.steps().github!.renewed;
  let hook = 6;
  const hello = (secret?: string): number => t.tell('ping', pingMessage({ hook: ++hook, repo: web, events: ['pull_request', 'pull_request_review'] }), secret);
  const old = t.edit('github', { on: true }).secret;
  assert.equal(renewed(), false, 'nothing came yet: the step waits for the first hello');
  assert.deepEqual([hello(), renewed()], [202, false]);
  t.clock.add(60_000);
  t.edit('github', { secret: 'renew' });
  assert.deepEqual([hello(old), renewed()], [401, true]);
  t.clock.add(60_000);
  assert.deepEqual([hello(), renewed()], [202, false]);
});

test('an agent and its key: the key is in that answer only, and the list says when it came', () => {
  const t = make();
  const r = t.edit('agent', { name: 'Fable', owner: 'carol' });
  assert.deepEqual([r.ok, r.name, typeof r.token], [true, 'Fable', 'string']);
  const mine = () => t.steps().agents.find((a) => a.id === r.agent)!;
  assert.deepEqual([mine().owner, mine().tokens, mine().last_used_at], ['carol', 1, null]);
  assert.equal(JSON.stringify(t.steps()).includes(r.token), false);
  assert.equal(t.tokens.check(r.token), r.agent);
  assert.equal(mine().last_used_at, at(0));
  assert.match(t.edit('agent', { name: '', owner: 'carol' }).error, /.+/);
  // a new key for the same agent ends the one before it; the key of another agent stays
  const other = t.edit('agent', { name: 'Sable', owner: 'carol' }), again = t.edit('agent', { name: 'fable', owner: 'carol' });
  assert.deepEqual([again.agent, t.tokens.check(r.token), t.tokens.check(again.token), t.tokens.check(other.token), mine().tokens], [r.agent, null, r.agent, other.agent, 1]);
});

test('an office has room for two hundred agents, or three for each person: one more is refused with a reason', () => {
  const people = (humans: number, agents: number): unknown[] => [
    ...Array.from({ length: humans }, (_, i) => ({ id: i ? `person-${i}` : 'alice', kind: 'human', name: i ? `Person ${i}` : 'Alice Example', joined_at: '2026-01-01T00:00:00Z' })),
    ...Array.from({ length: agents }, (_, i) => ({ id: `helper-${i}`, kind: 'agent', name: `Helper ${i}`, owner: 'alice', shown: false })),
  ];
  const office = (humans: number, agents: number) => {
    const o = testOffice({ people: people(humans, agents), server: { port: 0 } }).office, tokens = new AgentTokens(o);
    return { o, edit: (edit: 'login' | 'agent', body: Record<string, unknown>): any => stepEdit(o, tokens, 'alice', edit, body) };
  };
  const t = office(2, 199), full = 'This office has 200 agents, and there is room for 200. Remove one that nobody needs any more, then add this one.';
  assert.equal(t.edit('agent', { name: 'The last one', owner: 'alice' }).ok, true);
  assert.deepEqual(t.edit('agent', { name: 'One more', owner: 'alice' }), { error: full });
  assert.deepEqual(t.edit('login', { login: 'fable-bot[bot]', owner: 'alice' }), { error: full });
  assert.equal(t.o.cfg.people.length, 202);
  assert.equal(t.edit('agent', { name: 'Helper 3', owner: 'alice' }).ok, true, 'an agent that is there gets its new key');
  // a company of a hundred people may have more
  assert.equal(office(100, 200).edit('agent', { name: 'One more', owner: 'alice' }).ok, true);
});

test('the line for the terminal, and what somebody types for it', () => {
  assert.equal(ghLine('https://acme.example.test/hooks/github', 'abc', 'repos/acme/rocket'),
    "gh api repos/acme/rocket/hooks -f name=web -F active=true -f 'events[]=pull_request' -f 'events[]=pull_request_review' -f 'config[url]=https://acme.example.test/hooks/github' -f 'config[content_type]=json' -f 'config[secret]=abc'");
  assert.ok(ghLine('x', 'y').startsWith(`gh api ${AT}/hooks `));
  assert.match(GH_ORG_FIRST, /admin:org_hook/);
  const { whereOf, hookAt, hookForm } = new Function(`${WHERE_SCRIPT}\nreturn { whereOf, hookAt, hookForm };`)() as Record<string, (x: any) => any>;
  const cases: Array<[string, string | null, string?]> = [
    ['acme/rocket', 'repos/acme/rocket', 'https://github.com/acme/rocket/settings/hooks/new'],
    [' https://github.com/acme/rocket/pulls?q=1 ', 'repos/acme/rocket', 'https://github.com/acme/rocket/settings/hooks/new'],
    ['github.com/acme/rocket.git', 'repos/acme/rocket', 'https://github.com/acme/rocket/settings/hooks/new'],
    ['acme', 'orgs/acme', 'https://github.com/organizations/acme/settings/hooks/new'],
    ['https://github.com/orgs/acme/repositories', 'orgs/acme', 'https://github.com/organizations/acme/settings/hooks/new'],
    ['https://github.com/acme?tab=repositories', 'orgs/acme', 'https://github.com/organizations/acme/settings/hooks/new'],
    ['', null], ['a b/c;rm', null], ["acme/'$(x)'", null],
  ];
  for (const [typed, line, page] of cases) {
    const w = whereOf(typed);
    if (line === null) { if (w) assert.ok(/^(repos|orgs)\/[\w.\/-]+$/.test(hookAt(w)), `${typed} > ${hookAt(w)}`); continue; }
    assert.deepEqual([hookAt(w), hookForm(w)], [line, page], typed);
  }
});
