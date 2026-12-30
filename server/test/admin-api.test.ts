// The admin page's main tasks on the server: the invite link and who can join in its state, a person added by their
// GitHub login (a member of the account, not in the office yet; once, even when added twice at once), a person or
// agent removed, the office's settings (name, time zone, work hours, who can join) and its admins. Edits go to the
// overrides file, never into office.yaml; only admins make them, never from a page of another site; the office always
// keeps a person as an admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { appOffice, authorize, pkce, signIn, feed, lines } from './onboarding-kit.ts';
import { Browser } from './browser.ts';

async function adminKit(o: Parameters<typeof appOffice>[0] = {}) {
  const k = await appOffice(o);
  const a = await signIn(new Browser(), k.base);
  const call = async (path: string, body?: unknown, token = a.body.access_token as string, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> => {
    const r = await fetch(`${k.base}/admin/api/${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  return { k, call, token: a.body.access_token as string };
}

test('the state has the invite link, who can join and when each person last signed in', async () => {
  const { k, call } = await adminKit();
  try {
    const s = (await call('state')).body;
    assert.deepEqual(s.invite, { url: `${k.base}/join`, https: true }, 'this computer counts as https (the apps allow it)');
    assert.deepEqual(s.join, { account: 'northwind-studio', account_type: 'org', add_members: true, can_add: true });
    assert.deepEqual(s.settings, { name: 'Test Office', timezone: 'UTC', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '18:00', looks: 'models' });
    const ada = s.people.find((p: { id: string }) => p.id === 'ada-park'), ben = s.people.find((p: { id: string }) => p.id === 'ben-ito');
    assert.deepEqual([ada.admin, ada.login, ada.signins, typeof ada.last_signin], [true, 'ada-park', 1, 'string']);
    assert.deepEqual([ben.admin, ben.signins, ben.last_signin], [false, 0, null]);
  } finally { await k.close(); }
});

test('an edit whose body is JSON but not an object is a bad request (400), never a server error', async () => {
  const { k, call, token } = await adminKit();
  try {
    for (const path of ['sync', 'settings', 'person', 'agent']) {
      for (const body of ['null', '[]', '"text"', '42', 'true']) {
        const r = await fetch(`${k.base}/admin/api/${path}`, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body });
        assert.deepEqual([r.status, await r.json()], [400, { error: 'body is not a JSON object' }], `${path}: ${body}`);
      }
    }
    // an object, or no body at all, as before
    assert.equal((await call('sync', {})).status, 200);
    const empty = await fetch(`${k.base}/admin/api/sync`, { method: 'POST', headers: { authorization: 'Bearer ' + token } });
    assert.equal(empty.status, 200);
  } finally { await k.close(); }
});

test('add a person by their GitHub login: a member of the account who is not in the office yet', async () => {
  const { k, call } = await adminKit({ auth: { github: { account: 'northwind-studio', account_type: 'org', add_members: false } } });
  try {
    k.fake.signedIn = 'cy-moss';
    let { back } = await authorize(new Browser(), k.base, { challenge: pkce().challenge });
    assert.equal(back.searchParams.get('error'), 'access_denied', 'not in the office: refused');
    k.fake.signedIn = 'ada-park';
    for (const [login, status, why] of [['no-such-one', 400, /GitHub has no account named no-such-one/], ['outsider', 400, /outsider is not a member of northwind-studio on GitHub/],
      ['ben-ito', 400, /ben-ito is in the office already \(ben-ito\)/], ['not a login', 400, /Type a GitHub login/], ['ci-helper[bot]', 400, /Type a GitHub login/]] as const) {
      const r = await call('person', { login });
      assert.equal(r.status, status, login);
      assert.match(r.body.error, why);
    }
    const r = await call('person', { login: '@Cy-Moss' });
    assert.deepEqual([r.status, r.body], [200, { ok: true, person: 'cy-moss', name: 'Cy Moss' }]);
    assert.ok(lines.some((l) => l.includes('member added by an admin') && l.includes('"person":"cy-moss"') && l.includes('"by":"ada-park"')));
    const added = k.office().cfg.people.find((p) => p.id === 'cy-moss')!;
    assert.deepEqual(added.identities, { github: 'cy-moss', github_id: '103' });
    k.fake.signedIn = 'cy-moss';
    ({ back } = await authorize(new Browser(), k.base, { challenge: pkce().challenge }));
    assert.ok(back.searchParams.get('code'), 'now cy-moss signs in');
    // only admins
    const t = await signIn(new Browser(), k.base);
    assert.equal((await call('person', { login: 'dee-rao' }, t.body.access_token)).status, 403);
    assert.match((await call('state', undefined, t.body.access_token)).body.error, /Only the office's admins can open this page/);
  } finally { k.fake.signedIn = 'ada-park'; await k.close(); }
});

test('settings: the name, time zone, work hours and who can join, checked, saved to the overrides file; office.yaml stays', async () => {
  const { k, call } = await adminKit({ auth: { github: { account: 'northwind-studio', account_type: 'org', add_members: false } } });
  try {
    const yaml = readFileSync(join(k.dataDir, 'office.yaml'), 'utf8');
    const good = { name: '  Northwind   Studio ', timezone: 'Europe/Lisbon', days: ['fri', 'mon', 'tue'], start: '08:30', end: '17:00', add_members: true };
    for (const [bad, why] of [[{ name: '' }, /Give the office a name/], [{ timezone: 'Mars/Base' }, /Mars\/Base is not a time zone/], [{ days: [] }, /Pick at least one work day/],
      [{ days: ['someday'] }, /Pick at least one work day/], [{ start: '18:00', end: '09:00' }, /Work hours run from a start time to a later end time/], [{ start: '9am' }, /Work hours run/]] as const) {
      const r = await call('settings', { ...good, ...bad });
      assert.equal(r.status, 400, JSON.stringify(bad));
      assert.match(r.body.error, why);
    }
    assert.equal(k.office().cfg.office.name, 'Test Office', 'nothing saved from a refused form');
    assert.deepEqual((await call('settings', good)).status, 200);
    const off = k.office().cfg.office;
    assert.deepEqual([off.id, off.name, off.timezone, off.work_hours], ['test', 'Northwind Studio', 'Europe/Lisbon', { days: ['mon', 'tue', 'fri'], start: '08:30', end: '17:00' }]);
    assert.equal(k.office().cfg.auth.github?.add_members, true);
    assert.equal(readFileSync(join(k.dataDir, 'office.yaml'), 'utf8'), yaml, 'office.yaml as it was');
    const ov = YAML.parse(readFileSync(join(k.dataDir, 'office.overrides.yaml'), 'utf8'));
    assert.deepEqual([ov.office.name, ov.add_members, ov.office.looks], ['Northwind Studio', true, undefined]);
    // what people choose of their looks, kept in the same file, and in the feed at once
    assert.deepEqual([(await call('settings', { ...good, looks: 'colours' })).status, (await call('settings', { ...good, looks: 'hats' })).status, k.office().cfg.office.looks], [200, 400, { logos: false, models: false }]);
    // members join by themselves now
    k.fake.signedIn = 'dee-rao';
    const { back } = await authorize(new Browser(), k.base, { challenge: pkce().challenge });
    assert.ok(back.searchParams.get('code'));
    // the invite page and the discovery document have the new name
    assert.match(await (await fetch(`${k.base}/join`)).text(), /Northwind Studio/);
    // never from a page of another site
    k.fake.signedIn = 'ada-park';
    const r = await call('settings', { ...good, name: 'Elsewhere' }, undefined, { origin: 'https://elsewhere.example' });
    assert.equal(r.status, 403);
    assert.equal(k.office().cfg.office.name, 'Northwind Studio');
  } finally { k.fake.signedIn = 'ada-park'; await k.close(); }
});

test('admins: make a person an admin or not; never an agent, and never no admin at all', async () => {
  const people = [
    { id: 'ada-park', kind: 'human', name: 'Ada Park', avatar: { cast: 'default:bot-mint' }, identities: { github: 'ada-park', github_id: '101' } },
    { id: 'ben-ito', kind: 'human', name: 'Ben Ito', avatar: { cast: 'default:bot-coral' }, identities: { github: 'ben-ito', github_id: '102' } },
    { id: 'scout', kind: 'agent', name: 'Scout', owner: 'ada-park', avatar: { cast: 'default:bot-sky' } },
  ];
  const { k, call } = await adminKit({ people });
  try {
    let r = await call('admin', { person: 'ada-park', admin: false });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /The office needs at least one admin/);
    r = await call('admin', { person: 'scout', admin: true });
    assert.match(r.body.error, /An agent cannot be an admin/);
    assert.equal((await call('admin', { person: 'nobody', admin: true })).status, 400);
    assert.equal((await call('admin', { person: 'ben-ito', admin: true })).status, 200);
    assert.deepEqual(k.office().cfg.admins, ['ada-park', 'ben-ito']);
    k.fake.signedIn = 'ben-ito';
    const ben = await signIn(new Browser(), k.base);
    assert.equal((await call('state', undefined, ben.body.access_token)).status, 200, 'ben opens the admin page now');
    // ben takes ada's admin away: there is still one
    assert.equal((await call('admin', { person: 'ada-park', admin: false }, ben.body.access_token)).status, 200);
    assert.deepEqual(k.office().cfg.admins, ['ben-ito']);
    assert.equal((await call('state')).status, 403, 'ada is not an admin any more');
  } finally { k.fake.signedIn = 'ada-park'; await k.close(); }
});

test('one GitHub account is one person: two adds of it at once (a double click, two tabs) add it once', async () => {
  const { k, call } = await adminKit({ auth: { github: { account: 'northwind-studio', account_type: 'org', add_members: false } } });
  try {
    // both adds wait at GitHub's membership check, so each has passed the first "in the office already?" by then
    let go!: () => void;
    k.fake.memberGate = new Promise<void>((r) => { go = r; });
    const both = Promise.all([call('person', { login: 'dee-rao' }), call('person', { login: 'dee-rao' })]);
    for (let i = 0; i < 400 && k.fake.calls.filter((c) => c.endsWith('/members/dee-rao')).length < 2; i++) await new Promise((r) => setTimeout(r, 5));
    assert.equal(k.fake.calls.filter((c) => c.endsWith('/members/dee-rao')).length, 2, 'both adds are at GitHub');
    go();
    const answers = await both;
    assert.deepEqual(answers.map((r) => r.status).sort(), [200, 400]);
    assert.match(answers.find((r) => r.status === 400)!.body.error, /dee-rao is in the office already \(dee-rao\)/);
    assert.deepEqual(k.office().cfg.people.filter((p) => p.identities?.github === 'dee-rao').map((p) => p.id), ['dee-rao']);
  } finally { k.fake.memberGate = null; await k.close(); }
});

test('remove: a person or agent the page added (or a member who came in at their first sign-in); office.yaml\'s people and the last admin stay', async () => {
  const { k, call } = await adminKit({ auth: { github: { account: 'northwind-studio', account_type: 'org', add_members: false } } });
  try {
    // one account in two entries, as two adds at once made it before; and a person with an agent
    const file = join(k.dataDir, 'office.overrides.yaml');
    const human = (id: string, login: string, ghid: string, name: string) => ({ id, kind: 'human', name, avatar: { cast: 'default:bot-sky' }, identities: { github: login, github_id: ghid }, joined_at: '2026-12-01T10:00:00.000Z' });
    writeFileSync(file, YAML.stringify({ people: [human('dee-rao', 'dee-rao', '104', 'dee-rao'), human('dee-rao-2', 'dee-rao', '104', 'dee-rao'), human('cy-moss', 'cy-moss', '103', 'Cy Moss'),
      { id: 'courier', kind: 'agent', name: 'Courier', owner: 'cy-moss', shown: false }] }));
    k.office().reload();
    const s = (await call('state')).body;
    assert.deepEqual(['ada-park', 'ben-ito', 'dee-rao', 'dee-rao-2', 'cy-moss', 'courier'].map((id) => s.people.find((p: { id: string }) => p.id === id).removable), [false, false, true, true, true, true]);
    // the first of the two entries (sign-in finds the second one): the page removes it
    let r = await call('remove', { person: 'dee-rao' });
    assert.deepEqual([r.status, r.body], [200, { ok: true }]);
    assert.deepEqual(k.office().cfg.people.filter((p) => p.identities?.github === 'dee-rao').map((p) => p.id), ['dee-rao-2']);
    assert.ok(lines.some((l) => l.includes('"edit":"remove"') && l.includes('"person":"dee-rao"') && l.includes('"by":"ada-park"')));
    // office.yaml's people are removed there (the page never edits office.yaml)
    r = await call('remove', { person: 'ben-ito' });
    assert.deepEqual([r.status, r.body.error], [400, '\u2068Ben Ito\u2069 is in office.yaml: remove them there.']);
    assert.equal((await call('remove', { person: 'nobody' })).status, 400);
    // an owner's agents go first
    r = await call('remove', { person: 'cy-moss' });
    assert.deepEqual([r.status, r.body.error], [400, '\u2068Cy Moss\u2069 has agents: \u2068Courier\u2069. Remove them first.']);
    assert.equal((await call('remove', { person: 'courier' })).status, 200);
    // the last admin stays
    k.fake.signedIn = 'cy-moss';
    const cy = await signIn(new Browser(), k.base);
    k.fake.signedIn = 'ada-park';
    assert.equal((await call('admin', { person: 'cy-moss', admin: true })).status, 200);
    assert.equal((await call('admin', { person: 'ada-park', admin: false }, cy.body.access_token)).status, 200);
    r = await call('remove', { person: 'cy-moss' }, cy.body.access_token);
    assert.deepEqual([r.status, r.body.error], [400, 'The office needs at least one admin. Make someone else an admin first.']);
    assert.equal((await call('admin', { person: 'ada-park', admin: true }, cy.body.access_token)).status, 200);
    // gone: out of the people and the admins, and their sign-ins end at once
    assert.equal((await feed(new Browser(), k.base, cy.body.access_token)).status, 200);
    assert.equal((await call('remove', { person: 'cy-moss' })).status, 200);
    assert.equal((await feed(new Browser(), k.base, cy.body.access_token)).status, 401, 'their sign-ins end');
    assert.deepEqual(k.office().cfg.admins, ['ada-park']);
    const ov = YAML.parse(readFileSync(file, 'utf8'));
    assert.deepEqual([ov.people.map((p: { id: string }) => p.id), ov.admins], [['dee-rao-2'], ['ada-park']]);
    // never from a page of another site
    r = await call('remove', { person: 'dee-rao-2' }, undefined, { origin: 'https://elsewhere.example' });
    assert.equal(r.status, 403);
  } finally { k.fake.signedIn = 'ada-park'; await k.close(); }
});
