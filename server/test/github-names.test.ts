// Whose a GitHub account is (github-names.ts, connectors/github-hook.ts who): an account is its number. Logins that are
// renamed, free again and taken by somebody else; a name that GitHub proved, one that an admin picked, one that somebody
// only typed; an old word that comes late.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice } from './helpers.ts';
import { pullMessage, type Account } from './github-messages.ts';
import { githubHook, takeMessage } from '../src/connectors/github-hook.ts';
import { hearGithubNames, putGithubNames, type GithubName } from '../src/github-names.ts';
import { AgentTokens } from '../src/board/tokens.ts';
import { officeSteps, stepEdit, unknownLogins } from '../src/steps.ts';
import { adminEdit } from '../src/admin.ts';

const T = Date.parse('2026-12-02T12:00:00Z'), H = 3_600_000, web = { id: 501, full: 'example-org/web' };
const at = (h: number): string => new Date(T + h * H).toISOString().replace('.000Z', 'Z');
const human = (id: string, more: Record<string, unknown> = {}) => ({ id, kind: 'human', name: id, joined_at: '2026-01-01T00:00:00Z', ...more });

function make(people = [human('ana'), human('ben'), human('cleo'), { id: 'pilot', kind: 'agent', name: 'Pilot', owner: 'ben', shown: false }]) {
  const { office, clock } = testOffice({ people, admins: ['ben'], sources: [{ id: 'github', type: 'github-hook', privacy: 'members' }], server: { port: 0 } }), tokens = new AgentTokens(office);
  let n = 0;
  /** A merged pull request by an account, `h` hours from now. */
  const merges = (by: Account, h = -1): void => { n++; takeMessage(office, githubHook(office)!, Buffer.from(JSON.stringify(pullMessage('closed', web, { number: n, title: `Change ${n}`, by, at: at(h), merged: at(h) }))), { event: 'pull_request', delivery: `d-${n}` }); };
  return {
    office, clock, merges, xp: (p: string): number => office.balances().get(p)!.xp,
    hear: (p: string, login: string | null, number: string | null, when = 0): boolean => hearGithubNames(office, [{ person: p, login, number, at: T + when }]),
    pick: (login: string, person: string): any => stepEdit(office, tokens, 'ben', 'login', { login, person }),
    of: (p: string) => { const x = officeSteps(office, tokens, '').people.find((q) => q.id === p)!; return { github: x.github, proved: x.proved, said: x.said }; },
    unknown: (): string[] => unknownLogins(office).map((x) => x.login).sort(),
  };
}

test('a login that is linked by its name alone: whoever takes it after a rename earns nothing for the member', () => {
  const t = make([human('ana', { identities: { github: 'ana-codes' } }), human('ben')]);
  t.merges({ login: 'ana-codes', id: 11 });
  assert.equal(t.xp('ana'), 5);
  // she renamed her account, somebody else took the free name: another number
  t.merges({ login: 'ana-codes', id: 4242 });
  assert.equal(t.xp('ana'), 5, 'not hers');
  t.merges({ login: 'ana-writes-code', id: 11 });
  assert.equal(t.xp('ana'), 10, 'hers, whatever she is called now');
  assert.deepEqual(t.unknown(), ['ana-codes.4242']);
});

test('an account that nobody knows yet keeps one name through a rename, and the points from both names are of whoever it is', () => {
  const t = make();
  t.merges({ login: 'octo-ana', id: 13 }, -9);
  t.merges({ login: 'octo-ana-2', id: 13 }, -8);
  t.merges({ login: 'octo-ana', id: 99 }, -7);
  assert.deepEqual(t.unknown(), ['octo-ana', 'octo-ana.99']);
  assert.deepEqual(t.pick('octo-ana', 'ana'), { ok: true });
  assert.equal(t.xp('ana'), 10);
  assert.deepEqual(t.unknown(), ['octo-ana.99']);
  assert.deepEqual(t.pick('octo-ana.99', 'cleo'), { ok: true });
  assert.equal(t.xp('cleo'), 5);
});

test('GitHub proved it: the account\'s work from before is theirs, and an admin\'s wrong guess and a typed name go', () => {
  const t = make();
  t.merges({ login: 'octo-ana', id: 13 }, -9);
  assert.deepEqual(t.pick('octo-ana', 'ben'), { ok: true }, 'a wrong guess');
  assert.equal(t.xp('ben'), 5);
  assert.equal(t.hear('cleo', 'octo-ana', null), true, 'and cleo types it');
  assert.deepEqual([t.of('cleo'), t.of('ben').github], [{ github: [], proved: null, said: 'octo-ana' }, ['octo-ana']], 'a typed name takes nothing from anybody');
  // ana has another login now; GitHub says the number
  assert.equal(t.hear('ana', 'ana-new', '13', 1), true);
  assert.deepEqual([t.of('ana'), t.of('ben').github, t.of('cleo').github], [{ github: ['octo-ana'], proved: 'ana-new', said: null }, [], []]);
  t.merges({ login: 'ana-new', id: 13 }, -2);
  assert.equal(t.xp('ana'), 5, 'the new one (what was paid stays: the ledger only adds)');
  assert.match(t.pick('octo-ana', 'ben').error, /GitHub itself said that octo-ana is ana/);
  assert.equal(t.xp('ben'), 5);
});

test('somebody who has the login now and proves it does not get the work of whoever had it before', () => {
  const t = make();
  t.merges({ login: 'octo', id: 13 }, -9);
  t.hear('cleo', 'octo', '4242');
  assert.deepEqual([t.of('cleo').github, t.of('cleo').proved, t.xp('cleo'), t.unknown()], [['octo.4242'], 'octo', 0, ['octo']]);
  t.merges({ login: 'octo', id: 4242 }, -1);
  assert.equal(t.xp('cleo'), 5);
  // and the first one comes, too, under the new name
  t.hear('ana', 'octo-renamed', '13');
  assert.deepEqual([t.of('ana').github, t.xp('ana')], [['octo'], 5]);
  // two proved ones with one login, and no message yet: the newer word has it, the other one goes by the number
  const two = make();
  two.hear('ana', 'octo', '13', 1);
  two.hear('cleo', 'octo', '4242', 2);
  assert.deepEqual([two.of('ana').github, two.of('cleo').github], [['octo.13'], ['octo']]);
  two.merges({ login: 'octo-renamed', id: 13 });
  two.merges({ login: 'octo', id: 4242 });
  assert.deepEqual([two.xp('ana'), two.xp('cleo'), two.unknown()], [5, 5, []]);
});

test('a typed name counts while nobody else has it, until an admin says no, and again when GitHub proves it', () => {
  const t = make();
  t.merges({ login: 'octo-ana', id: 13 }, -9);
  assert.equal(t.hear('ana', 'octo-ana', null, 1), true);
  assert.deepEqual([t.xp('ana'), t.of('ana')], [5, { github: ['octo-ana'], proved: null, said: 'octo-ana' }]);
  // somebody else types the same: the first one has it
  t.hear('cleo', 'Octo-Ana', null, 2);
  assert.deepEqual(t.of('cleo').github, []);
  assert.deepEqual(t.pick('octo-ana', ''), { ok: true }, 'not hers, says the admin');
  assert.deepEqual([t.of('ana').github, t.of('cleo').github, t.unknown()], [[], [], ['octo-ana']], 'nobody\'s: also not of the next one who typed it');
  assert.deepEqual(t.pick('octo-ana', 'ben'), { ok: true }, 'it is ben\'s');
  assert.equal(t.hear('ana', 'octo-ana', null, 9), false, 'the hub says it again: nothing new');
  assert.deepEqual([t.of('ana').github, t.of('ben').github, t.of('cleo').github], [[], ['octo-ana'], []]);
  t.hear('ana', 'octo-ana', '13', 10);
  assert.deepEqual([t.of('ana'), t.of('ben').github], [{ github: ['octo-ana'], proved: 'octo-ana', said: null }, []]);
});

test('an old word that comes late changes nothing; nothing new writes nothing; no name, a name that is none, an agent', () => {
  const t = make(), saved: string[] = [], save = t.office.saveOverrides.bind(t.office);
  t.office.saveOverrides = (ov) => { saved.push(JSON.stringify(ov.github_names)); return save(ov); };
  assert.equal(t.hear('ana', null, null), false, 'no name, and none was there');
  for (const bad of ['', 'a b', '-x', 'x'.repeat(200), 'bot[bot]']) assert.equal(t.hear('ana', bad, '5'), false, bad);
  assert.equal(t.hear('pilot', 'octo', '5'), false, 'an agent has none of its own');
  assert.equal(saved.length, 0);
  assert.equal(t.hear('ana', 'octo', '13', 100), true);
  assert.equal(t.hear('ana', 'octo', '13', 200), false);
  assert.equal(t.hear('ana', 'older', '13', 50), false);
  assert.equal(saved.length, 1);
  assert.equal(t.hear('ana', 'octo-2', '13', 300), true, 'renamed');
  assert.deepEqual([t.of('ana').proved, t.of('ana').github], ['octo-2', ['octo-2']]);
  assert.equal(t.hear('ana', null, null, 400), true, 'taken back');
  assert.deepEqual(t.of('ana'), { github: [], proved: null, said: null });
  assert.equal(t.hear('ana', 'octo-2', '13', 350), false, 'and a sign-in from before does not bring it back');
  // a number that is none is no proof
  t.hear('cleo', 'octo', 'abc', 1);
  assert.deepEqual(t.of('cleo'), { github: ['octo'], proved: null, said: 'octo' });
});

test('somebody who is taken out leaves no GitHub name behind', () => {
  const t = make();
  const id = t.office.addSignedIn('oidc', 'a_1', 'Dana');
  t.hear(id, 'dana', '77');
  assert.ok(t.office.overrides().github_names?.[id]);
  assert.equal(adminEdit(t.office, 'remove', { person: id }), null);
  assert.deepEqual(t.office.overrides().github_names, {});
});

test('the names on the people of a config: its own identities stay, and nothing of the names given is written into', () => {
  const people: any[] = [human('ana', { identities: { github: 'typed-in-yaml', oidc: 'a_1' } }), human('ben', { identities: { github: ['octo', 'ben'] } }), human('cleo')];
  const names: Record<string, GithubName> = { ana: { login: 'octo', number: '13', at: 5 }, cleo: { login: 'ben', at: 1 }, gone: { login: 'x', number: '9', at: 1 } }, before = JSON.stringify(names);
  putGithubNames(people, names);
  assert.deepEqual(people.map((p) => p.identities), [{ github: ['typed-in-yaml', 'octo'], oidc: 'a_1', github_id: ['13'] }, { github: ['ben'], github_id: [] }, undefined]);
  assert.equal(JSON.stringify(names), before);
  putGithubNames(people, undefined);
});
