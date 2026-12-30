// The teams of an office as settings (teams.ts): from office.yaml until the first change, then the admin's own list; each a
// floor in the house, with a style that the page knows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_CONFIG, specErrors, testOffice } from './helpers.ts';
import { AgentTokens } from '../src/board/tokens.ts';
import { adminEdit } from '../src/admin.ts';
import { snapshot } from '../src/feed.ts';
import type { Office } from '../src/office.ts';
import { officeSteps, stepEdit } from '../src/steps.ts';
import { FLOOR_STYLES, MOST_TEAMS } from '../src/teams.ts';

const feed = (o: Office): any => snapshot({ office: o, viewer: { kind: 'person', person: 'alice', admin: true } as never, base: 'https://acme.example.test', now: o.now() });

const YAML = { people: BASE_CONFIG.people.map((p) => (p.id === 'bob' ? { ...p, wing: 'design' } : { ...p })), office: { layout: { ref: 'default:studio', wings: [{ id: 'design', name: 'Design' }] } } };
/** An office, its edits, and what everybody sees of its teams. */
function make(extra: Record<string, unknown> = {}) {
  const t = testOffice(extra), tokens = new AgentTokens(t.office);
  return {
    ...t, edit: (body: Record<string, unknown>): any => stepEdit(t.office, tokens, 'alice', 'team', body), steps: () => officeSteps(t.office, tokens, 'https://acme.example.test'),
    wings: () => feed(t.office).office.layout.wings, wing: (id: string): string | undefined => feed(t.office).people.find((p: any) => p.id === id).wing,
  };
}

test('an office without teams gets its first one: the house has its floor, in the style that was picked, and the people who were put there', () => {
  const t = make();
  assert.deepEqual([t.wings(), t.steps().teams], [undefined, []]);
  assert.deepEqual(t.edit({ add: '  Null   Island  ', style: 'harbour' }), { ok: true, id: 'null-island' });
  assert.deepEqual(t.edit({ add: 'Null island!' }), { ok: true, id: 'null-island-2' }, 'the same word in the address, another name');
  assert.deepEqual(t.edit({ add: 'Équipe ✨' }).id, 'e-quipe');
  assert.deepEqual(t.edit({ people: { alice: 'null-island', bob: 'null-island', carol: 'null-island-2' } }), { ok: true });
  assert.deepEqual(t.wings(), [{ id: 'null-island', name: 'Null Island', style: 'harbour' }, { id: 'null-island-2', name: 'Null island!' }, { id: 'e-quipe', name: 'Équipe ✨' }]);
  assert.deepEqual(['alice', 'bob', 'carol'].map(t.wing), ['null-island', 'null-island', 'null-island-2']);
  assert.deepEqual(t.steps().teams[0], { id: 'null-island', name: 'Null Island', style: 'harbour' });
  assert.deepEqual(t.steps().people.map((p) => [p.id, p.team]).slice(0, 3), [['alice', 'null-island'], ['bob', 'null-island'], ['carol', 'null-island-2']]);
  assert.deepEqual(specErrors('feed', feed(t.office)), []);
});

test('office.yaml\'s teams are the first of the list; a new name and a new style, or none; a team that goes leaves its people in none', () => {
  const t = make(YAML);
  assert.deepEqual([t.wings(), t.wing('bob')], [[{ id: 'design', name: 'Design' }], 'design']);
  assert.deepEqual(t.edit({ id: 'design', name: 'Pixels', style: 'atelier' }), { ok: true, id: 'design' });
  assert.deepEqual([t.wings(), t.wing('bob')], [[{ id: 'design', name: 'Pixels', style: 'atelier' }], 'design'], 'the id stays, and with it the people');
  assert.deepEqual(t.edit({ id: 'design', style: '' }), { ok: true, id: 'design' });
  assert.deepEqual(t.wings(), [{ id: 'design', name: 'Pixels' }], 'the house picks again');
  assert.deepEqual(t.edit({ people: { bob: '' } }), { ok: true });
  assert.equal(t.wing('bob'), undefined, 'out of the team that office.yaml says');
  assert.deepEqual(t.edit({ people: { bob: 'design', alice: 'design' } }), { ok: true });
  assert.deepEqual(t.edit({ id: 'design', remove: true }), { ok: true, id: 'design' });
  assert.deepEqual([t.wings(), t.wing('bob'), t.wing('alice')], [[], undefined, undefined]);
  // a new team with the old word in its address does not get the people of the old one… but office.yaml's own does
  assert.deepEqual(t.edit({ add: 'Design' }), { ok: true, id: 'design' });
});

test('what cannot be is said, and nothing changes: no name, a name twice, a style that the house does not have, a team or a person that is gone, too many', () => {
  const t = make(YAML), was = () => JSON.stringify(t.office.overrides()), before = was();
  for (const add of ['', '   ', '\n', 'x'.repeat(41)]) assert.match(t.edit({ add }).error, /name/);
  assert.match(t.edit({ add: 'design' }).error, /already/);
  assert.match(t.edit({ add: 'Lab', style: 'basement' }).error, /style/);
  assert.match(t.edit({ id: 'nope', name: 'X' }).error, /gone/);
  assert.match(t.edit({ people: { bob: 'design', nobody: 'design' } }).error, /left/);
  assert.match(t.edit({ people: { alice: 'design', bob: 'nope' } }).error, /gone/);
  assert.match(t.edit({}).error, /Nothing/);
  assert.deepEqual([was(), t.wing('alice')], [before, undefined], 'all of it, or none');
  for (let i = 1; i < MOST_TEAMS; i++) assert.equal(t.edit({ add: `Team ${i}` }).ok, true);
  assert.match(t.edit({ add: 'One more' }).error, new RegExp(String(MOST_TEAMS)));
  const club = make({ office: { theme: 'padel' } });
  assert.match(club.edit({ add: 'Reds' }).error, /Only an office/);
});

test('somebody who is taken out of the office leaves nothing behind in the list of who is where', () => {
  const t = make(YAML), ov = t.office.overrides();
  ov.people = [...(ov.people ?? []), { id: 'dana', kind: 'human', name: 'Dana Example' }];
  t.office.saveOverrides(ov);
  assert.equal(t.edit({ people: { dana: 'design', bob: 'design' } }).ok, true);
  assert.equal(adminEdit(t.office, 'remove', { person: 'dana' }), null);
  assert.deepEqual(t.office.overrides().team_of, { bob: 'design' });
});

test('the styles an admin can pick are the ones that the house can build', async () => {
  const { WAYS } = await import('../../web/public/house/plan.js' as string) as { WAYS: string[] };
  assert.deepEqual(FLOOR_STYLES.map((s) => s.id).sort(), [...WAYS].sort());
  assert.equal(new Set(FLOOR_STYLES.map((s) => s.name)).size, WAYS.length);
});
