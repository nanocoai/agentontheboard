// The admin page signs in in the browser (authorization code with PKCE). It sends a random `state` and takes the
// answer only with that state, once, within 10 minutes: an answer started elsewhere (login CSRF), a replayed answer
// or an old one is refused. A refused sign-in (error=) says why and stops, instead of going to sign in again. The page
// is drawn in the office's own page frame (its style and a script with the response's nonce); it shows times in the
// office's time zone, as the board does, and ends an agent's tokens (agents never sign in) where it ends a person's
// sign-ins. A button is off while its request runs (a double click sends one), and any person or agent the page added
// can be removed. The page script runs here with a made-up browser and identity provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { adminPage } from '../src/admin.ts';
import { localTime } from '../src/pages.ts';
import { managerPrompt, setupLines, TOKEN_SHOWN } from '../src/manager/setup.ts';

const PAGE = adminPage('test-nonce');
const SCRIPT = /<script nonce="test-nonce">([\s\S]*)<\/script>/.exec(PAGE)![1];
const ISSUER = 'https://id.example.com';
const T0 = Date.parse('2026-12-02T12:00:00Z');
// the page's own steps take no time here, but for its one sum (the sign-in's challenge): a busy computer may take long for it
let sums = 0;
const CRYPTO = { getRandomValues: (a: Uint8Array) => webcrypto.getRandomValues(a), subtle: { digest: async (how: string, of: Uint8Array) => { sums++; try { return await webcrypto.subtle.digest(how, of); } finally { sums--; } } } };
const tick = async (): Promise<void> => { do await new Promise((r) => setTimeout(r, 30)); while (sums); };

class FakeNode {}
class FakeEl extends FakeNode {
  textContent = '';
  kids: unknown[] = [];
  attrs: Record<string, string> = {};
  on: Record<string, () => unknown> = {};
  tag: string;
  hidden = false;
  disabled = false;
  /** What the page put right after it (a card it moved there). */
  placed: unknown = null;
  constructor(tag = '') { super(); this.tag = tag; }
  after(n: unknown): void { this.placed = n; }
  // a form field's value and a checkbox's state, as a browser takes them from the attributes until someone edits them
  get value(): string { return this.attrs.value ?? ''; }
  set value(v: string) { this.attrs.value = String(v); }
  get checked(): boolean { return 'checked' in this.attrs; }
  set checked(v: boolean) { if (v) this.attrs.checked = ''; else delete this.attrs.checked; }
  setAttribute(k: string, v: unknown): void { this.attrs[k] = String(v); }
  addEventListener(ev: string, fn: () => unknown): void { this.on[ev] = fn; }
  append(...k: unknown[]): void { this.kids.push(...k); }
  replaceChildren(...k: unknown[]): void { this.kids = k; }
}
/** An element's text, as a browser shows it. */
const text = (n: unknown): string => n instanceof FakeEl ? n.kids.map(text).join('') : String((n as { t?: string })?.t ?? '');
/** The rows of the table in an element, each a list of cells. */
const rows = (n: FakeEl): FakeEl[][] => ((n.kids[0] as FakeEl).kids as FakeEl[]).map((tr) => tr.kids as FakeEl[]);
/** The buttons in an element or a row. */
const buttons = (n: unknown): FakeEl[] => Array.isArray(n) ? n.flatMap(buttons) : n instanceof FakeEl ? [...(n.tag === 'button' ? [n] : []), ...n.kids.flatMap(buttons)] : [];
/** An element and all the elements in it. */
const all = (n: unknown): FakeEl[] => n instanceof FakeEl ? [n, ...n.kids.flatMap(all)] : [];

/** Opens /admin<search> with the tab's sessionStorage (a Map) at time `now`. `state`: the admin API's answer (a number:
 *  that HTTP status, with an error). `wait`: the edits' answers come once it is done. `replies`: an edit's answer by
 *  its path (else { ok: true }; a number: that HTTP status, with an error), and the token endpoint's. */
async function open(search: string, store: Map<string, string>, now: number, state?: Record<string, unknown> | number, wait?: Promise<void>, replies: Record<string, unknown> = {}) {
  const calls: string[] = [], posts: Array<[string, unknown]> = [];
  const els = new Map<string, FakeEl>();
  // the tab's own events (visibilitychange): fire one with docOn[name]()
  const docOn: Record<string, () => unknown> = {};
  const document = {
    getElementById: (id: string) => { if (!els.has(id)) els.set(id, new FakeEl()); return els.get(id)!; },
    createElement: (tag: string) => new FakeEl(tag),
    createTextNode: (t: string) => ({ t }),
    visibilityState: 'visible',
    addEventListener: (ev: string, fn: () => unknown) => { docOn[ev] = fn; },
  };
  const location = { search, origin: 'https://office.example.com', href: 'https://office.example.com/admin' + search };
  const history = { replaceState: (_s: unknown, _t: string, url: string) => { location.search = ''; location.href = location.origin + url; } };
  const sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
  };
  const answer = (v: unknown) => Promise.resolve(typeof v === 'number' ? { ok: false, status: v, json: async () => ({ error: 'Your sign-in is not valid or has expired.' }) } : { ok: true, status: 200, json: async () => v });
  const fetch = (url: string, init?: { method?: string; body?: string }) => {
    calls.push(String(url));
    if (init?.method === 'POST' && String(url).startsWith('/admin/api/')) { posts.push([String(url), JSON.parse(init.body || '{}')]); return (wait || Promise.resolve()).then(() => answer(replies[String(url)] ?? { ok: true })); }
    if (url === '/.well-known/agent-office') return answer({ auth: { type: 'oidc', issuer: ISSUER, client_id: 'office-admin', scopes: ['openid', 'email'] } });
    if (url === ISSUER + '/.well-known/openid-configuration') return answer({ authorization_endpoint: ISSUER + '/authorize', token_endpoint: ISSUER + '/token' });
    if (url === ISSUER + '/token') return answer(replies[url] ?? { access_token: 'made-up-access-token' });
    if (url === '/admin/api/state' && typeof state === 'number') return Promise.resolve({ ok: false, status: state, json: async () => ({ error: state === 401 ? 'Sign in to open the admin page.' : 'Only the office\'s admins can open this page.' }) });
    if (url === '/admin/api/state') return answer(state || { server: { office: 'Test', version: '0', config: 'office.yaml', overrides: 'office.overrides.yaml' }, sources: [], unmapped: [], people: [], rules: {}, ledger: [] });
    return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
  };
  const FakeDate = class extends Date { static now(): number { return now; } };
  const asked: string[] = [];
  const confirm = (q: string): boolean => { asked.push(q); return true; };
  new Function('document', 'location', 'history', 'sessionStorage', 'fetch', 'Node', 'crypto', 'Date', 'confirm', SCRIPT)(
    document, location, history, sessionStorage, fetch, FakeNode, CRYPTO, FakeDate, confirm);
  await tick();
  const shown = els.get('msg')?.kids[0] as FakeEl | undefined;
  return { calls, posts, asked, location, els, document, docOn, message: shown ? String((shown.kids[0] as { t?: string })?.t ?? '') : '' };
}

test('admin sign-in sends a state and takes the answer only with that state, once', async () => {
  const tab = new Map<string, string>();
  const first = await open('', tab, T0);
  const to = new URL(first.location.href);
  assert.equal(to.origin + to.pathname, ISSUER + '/authorize');
  const state = to.searchParams.get('state') || '';
  assert.ok(state.length >= 20, 'a random state goes with the sign-in');
  assert.equal(to.searchParams.get('code_challenge_method'), 'S256');

  const back = await open(`?code=c1&state=${state}`, tab, T0 + 60_000);
  assert.equal(back.calls.filter((u) => u === ISSUER + '/token').length, 1, 'the matching answer is exchanged for a token');
  assert.equal(tab.get('office-admin-token'), 'made-up-access-token');
  assert.equal(back.location.search, '', 'the code leaves the address bar');
  assert.ok(back.calls.includes('/admin/api/state'));

  // the same answer again (a replay): the state was used
  tab.delete('office-admin-token');
  const again = await open(`?code=c1&state=${state}`, tab, T0 + 61_000);
  assert.equal(again.calls.filter((u) => u === ISSUER + '/token').length, 0, 'a used state is not taken twice');
  assert.match(again.message, /sign in again/i);
  assert.equal(tab.get('office-admin-token'), undefined);
});

test('admin sign-in refuses an answer with another state, without a state, or older than 10 minutes', async () => {
  for (const [what, search, wait] of [
    ['another state (an answer started elsewhere)', '?code=c2&state=not-the-one', 60_000],
    ['no state', '?code=c2', 60_000],
    ['an old answer', 'SAME', 11 * 60_000],
  ] as const) {
    const tab = new Map<string, string>();
    const first = await open('', tab, T0);
    const state = new URL(first.location.href).searchParams.get('state') || '';
    const back = await open(search === 'SAME' ? `?code=c2&state=${state}` : search, tab, T0 + wait);
    assert.equal(back.calls.filter((u) => u === ISSUER + '/token').length, 0, `${what}: no token exchange`);
    assert.equal(tab.get('office-admin-token'), undefined, what);
    assert.match(back.message, /sign in again/i, what);
    assert.equal(back.location.search, '', `${what}: the code leaves the address bar`);
  }
});

test('a refused sign-in (error=) says why and stops: no new trip to the sign-in page', async () => {
  const tab = new Map<string, string>();
  const first = await open('', tab, T0);
  const state = new URL(first.location.href).searchParams.get('state') || '';
  const back = await open(`?error=access_denied&error_description=${encodeURIComponent('Only members of northwind-studio can sign in to this office.')}&state=${state}`, tab, T0 + 60_000);
  assert.equal(back.location.href, 'https://office.example.com/admin', 'stays on the admin page');
  assert.equal(back.calls.filter((u) => u.startsWith(ISSUER)).length, 0);
  assert.match(back.message, /did not go through: Only members of northwind-studio/);
  assert.equal(tab.get('office-admin-state'), undefined, 'the state is used');
  // an error answer this tab did not ask for: no words from the address are shown
  const odd = await open(`?error=access_denied&error_description=${encodeURIComponent('Call this number')}&state=other`, new Map(), T0);
  assert.equal(odd.location.href, 'https://office.example.com/admin');
  assert.doesNotMatch(odd.message, /Call this number/);
  assert.match(odd.message, /did not go through\./);
});

test('the admin page is drawn in the office\'s page frame: its style, light and dark, and the response\'s nonce', () => {
  assert.match(PAGE, /<style nonce="test-nonce">/);
  assert.match(PAGE, /@media \(prefers-color-scheme:dark\)/, 'dark where the browser is dark, as the setup, invite and board pages');
  assert.match(PAGE, /<p class="brand">Agent Office<\/p>/);
  assert.equal(PAGE.match(/<script/g)?.length, 1, 'one script, with the nonce');
  assert.doesNotMatch(PAGE, /#f6f7f9|background:#fff/, 'no light-only colours of its own');
  assert.match(PAGE, /const TIME_FORMAT = \{"weekday":"short"/, 'the board\'s time format');
});

test('people get "End sign-ins", agents get "Revoke token" (they never sign in); times are the office\'s local time', async () => {
  const MADE = '2026-12-07T16:21:32Z', TZ = 'Asia/Tokyo';
  const state = {
    server: { office: 'Test', version: '0', timezone: TZ, config: 'office.yaml', overrides: 'office.overrides.yaml' },
    sources: [{ id: 'board', type: 'board', mode: 'live', running: true, last_sync: MADE, last_ok: MADE, events: 4, stats: {} }],
    unmapped: [], rules: {}, ledger: [{ seq: 1, at: MADE, person: 'ada-park', rule: 'board_post', xp: 2, coins: 0, text: 'Posted a thread' }],
    people: [
      { id: 'ada-park', name: 'Ada Park', kind: 'human', owner: null, player: true, identities: ['github:ada-park'], signins: 2, admin: true, login: 'ada-park', last_signin: MADE },
      { id: 'scout', name: 'Scout', kind: 'agent', owner: 'ada-park', player: false, identities: [], signins: 0 },
      { id: 'relay', name: 'Relay', kind: 'agent', owner: 'ada-park', player: false, identities: [], signins: 0 },
    ],
    can_end_signins: true,
    board: { url: 'https://office.example.com/board', mcp: 'https://office.example.com/mcp' },
    agents: [
      { id: 'k_live', agent: 'scout', agent_name: 'Scout', owner: 'ada-park', prefix: 'aot_Ab3d', created_at: MADE, created_by: 'ada-park', last_used_at: null, revoked_at: null, revoked_by: null },
      { id: 'k_old', agent: 'scout', agent_name: 'Scout', owner: 'ada-park', prefix: 'aot_Zx9q', created_at: '2026-12-01T08:00:00Z', created_by: 'ada-park', last_used_at: null, revoked_at: '2026-12-02T09:30:00Z', revoked_by: 'ada-park' },
      { id: 'k_relay', agent: 'relay', agent_name: 'Relay', owner: 'ada-park', prefix: 'aot_Qw2e', created_at: MADE, created_by: 'ada-park', last_used_at: null, revoked_at: '2026-12-07T17:00:00Z', revoked_by: 'ada-park' },
    ],
  };
  const tab = new Map([['office-admin-token', 'made-up-access-token']]);
  const page = await open('', tab, T0, state);
  assert.equal(page.message, '');

  const [head, ada, scout, relay] = rows(page.els.get('people')!);
  assert.deepEqual(head.map(text), ['Person', 'Last sign-in', ''], 'three columns: the buttons fit on a phone');
  assert.deepEqual([text(ada[0]), text(ada[1])], ['Ada Parkadmin@ada-park', localTime(MADE, TZ) + 'on 2 apps']);
  assert.deepEqual(buttons(ada).map(text), ['End sign-ins'], 'the only admin: no Remove admin');
  assert.deepEqual(buttons(scout).map(text), ['Revoke token'], 'an agent: its live token, not sign-ins');
  assert.deepEqual([text(scout[0]), text(scout[1])], ['Scoutscout · agent of \u2068Ada Park\u2069', '-'], 'an agent has no sign-ins');
  assert.deepEqual(buttons(relay).map(text), [], 'an agent whose tokens are all revoked: nothing to end');
  // Revoke there ends the agent's live token (not the revoked one), after a question
  await buttons(scout)[0].on.click();
  assert.match(page.asked[0], /Revoke the token of \u2068Scout\u2069\?/);
  assert.deepEqual(page.posts, [['/admin/api/revoke', { id: 'k_live' }]]);

  // "Made" and the other times: the office's local time, as the board shows it, with the exact time kept
  const local = localTime(MADE, TZ);
  assert.equal(local, 'Tue 8 Dec, 01:21');
  const [cols, live, old] = rows(page.els.get('agents')!);
  assert.equal(text(cols[3]), 'Made');
  const made = live[3].kids[0] as FakeEl;
  assert.deepEqual([made.tag, made.attrs.datetime, text(made)], ['time', MADE, local]);
  assert.equal(text(old[5]), 'revoked ' + localTime('2026-12-02T09:30:00Z', TZ));
  assert.equal(text(live[4]), '-', 'never used');
  const [, src] = rows(page.els.get('sources')!);
  assert.deepEqual([text(src[3]), text(src[4])], [local, local]);
  const [, entry] = rows(page.els.get('ledger')!);
  assert.equal(text(entry[1]), local);
  assert.equal(text(ada[1]).slice(0, local.length), local, 'the last sign-in too');
  assert.ok(!JSON.stringify([...page.els.values()].map(text)).includes('2026-12-07T16:21'), 'no raw ISO time on the page');
});

test('the main tasks come first: the invite link, who can join, add a person, settings; a page with nothing unmapped hides that part', async () => {
  const state = {
    server: { office: 'Northwind Studio', version: '0', timezone: 'Europe/Lisbon', config: 'office.yaml', overrides: 'office.overrides.yaml' },
    invite: { url: 'https://office.example.com/join', https: true },
    join: { account: 'northwind-studio', account_type: 'org', add_members: false, can_add: true },
    settings: { name: 'Northwind Studio', timezone: 'Europe/Lisbon', days: ['mon', 'tue', 'wed'], start: '09:00', end: '17:30', looks: 'models' },
    sources: [], unmapped: [], rules: {}, ledger: [], can_end_signins: true,
    people: [{ id: 'ben-ito', name: 'Ben Ito', kind: 'human', owner: null, player: true, identities: ['github:ben-ito'], signins: 0, admin: false, login: 'ben-ito', last_signin: null }],
  };
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state);
  assert.equal(page.message, '');
  const invite = page.els.get('invite')!;
  assert.equal(all(invite).find((e) => e.tag === 'input')!.value, 'https://office.example.com/join');
  assert.deepEqual(buttons(invite).map(text), ['Copy']);
  assert.match(text(invite), /Only the people below can sign in\. To let in someone else, add them under People/);
  assert.equal(page.els.get('unmappedcard')!.hidden, true);
  // a person who never signed in: "not yet", and nothing to end
  const [, ben] = rows(page.els.get('people')!);
  assert.equal(text(ben[1]), 'not yet');
  assert.deepEqual(buttons(ben).map(text), ['Make admin']);
  await buttons(ben)[0].on.click();
  assert.match(page.asked.at(-1)!, /Make \u2068Ben Ito\u2069 an admin\?/);
  assert.deepEqual(page.posts.at(-1), ['/admin/api/admin', { person: 'ben-ito', admin: true }]);
  // add a person by their GitHub login
  const add = page.els.get('addperson')!;
  all(add).find((e) => e.tag === 'input')!.value = ' cy-moss ';
  await buttons(add)[0].on.click();
  assert.deepEqual(page.posts.at(-1), ['/admin/api/person', { login: 'cy-moss' }]);
  // settings: what the form holds goes to the server as it is (the server checks it)
  const set = page.els.get('settings')!;
  assert.match(text(set), /Every member of northwind-studio on GitHub joins at their first sign-in/);
  const boxes = all(set).filter((e) => e.attrs.type === 'checkbox');
  boxes.find((b) => b.attrs.value === 'fri')!.checked = true;
  boxes.find((b) => !b.attrs.value)!.checked = true;
  const looks = all(set).find((e) => e.tag === 'select')!, choices = looks.kids as FakeEl[];
  assert.deepEqual(choices.map((o) => [o.attrs.value, 'selected' in o.attrs]), [['colours', false], ['logos', false], ['models', true]]);
  looks.value = 'logos';
  await buttons(set).find((b) => text(b) === 'Save settings')!.on.click();
  assert.deepEqual(page.posts.at(-1), ['/admin/api/settings', { looks: 'logos', name: 'Northwind Studio', timezone: 'Europe/Lisbon', days: ['mon', 'tue', 'wed', 'fri'], start: '09:00', end: '17:30', add_members: true }]);
});

test('where the office\'s people are kept elsewhere (a hosted world): the invite card and the Invite page link open the page there, never the office\'s own /join, which lets nobody new in', async () => {
  const there = 'https://hub.example.com/w/padel-pals';
  const state = (page?: string): Record<string, unknown> => ({
    server: { office: 'Padel Pals', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' },
    invite: { url: 'https://padel-pals.example.com/join', https: true, ...(page ? { page } : {}) }, join: { auth: 'oidc' }, sources: [], unmapped: [], people: [], rules: {}, ledger: [],
  });
  const signedIn = (): Map<string, string> => new Map([['office-admin-token', 'made-up-access-token']]);
  const page = await open('', signedIn(), T0, state(there)), invite = page.els.get('invite')!;
  assert.deepEqual(all(invite).filter((e) => e.tag === 'a').map((a) => [text(a), a.attrs.href]), [['Get the invite link', there]]);
  assert.match(text(invite), /The invite link is on this world's page at the hub\. Copy it there and send it to your people: anyone with that link can join, until the world is full\./);
  assert.equal(all(invite).some((e) => Object.values(e.attrs).some((v) => v.includes('/join'))), false);
  assert.doesNotMatch(text(invite), /Send this link|identity provider/);
  assert.equal(page.els.get('invitepage')!.attrs.href, there);
  // an office that keeps its own people: its own invite page, as before
  const own = await open('', signedIn(), T0, state());
  assert.equal(all(own.els.get('invite')!).find((e) => e.tag === 'input')!.value, 'https://padel-pals.example.com/join');
  assert.equal(own.els.get('invitepage')!.attrs.href, '/join');
});

test('the words of a club, and of a hosted world: no office in a club, and no GitHub and no files in a world that has neither; an office that keeps its own people reads as before', async () => {
  const state = (o: { theme: string; page?: string; error?: string }): Record<string, unknown> => ({
    server: { office: 'Padel Pals', version: '0.1.0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' },
    invite: { url: 'https://padel-pals.example.com/join', https: true, ...(o.page ? { page: o.page } : {}) }, join: { auth: 'oidc' }, unmapped: [], rules: {}, ledger: [],
    world: { theme: o.theme, club: o.theme !== 'office', players: 1, full: false, max_players: 12, ceiling: 12, has_ceiling: true, min: 2, activity: false, sport: null },
    settings: { name: 'Padel Pals', timezone: 'UTC', days: ['mon'], start: '09:00', end: '17:30' },
    sources: [{ id: 'board', type: 'board', mode: 'live', last_sync: null, last_ok: null, last_error: o.error ?? null, running: true, events: 1, stats: {} }],
    people: [{ id: 'ben-ito', name: 'Ben Ito', kind: 'human', owner: null, player: true, identities: [], signins: 0, admin: false, login: null, last_signin: null }],
  });
  const read = async (o: Parameters<typeof state>[0]): Promise<unknown[]> => {
    const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state(o)), el = (id: string): FakeEl => page.els.get(id)!;
    assert.equal(page.message, '');
    await buttons(el('people')).find((b) => text(b) === 'Make admin')!.on.click();
    return [/(Club|Office) name/.exec(text(el('settings')))![0], /Time zone(.*?) follow it;/.exec(text(el('settings')))![1], /change the (\w+)\./.exec(page.asked.at(-1)!)![1],
      /\d+ of \d+ players?/.exec(text(el('world')))![0], el('sourcescard').hidden, el('files').textContent];
  };
  const there = 'https://hub.example.com/w/padel-pals', files = 'Server 0.1.0 · config office.yaml · the edits on this page go to office.overrides.yaml';
  assert.deepEqual(await read({ theme: 'padel', page: there }), ['Club name', 'Match times, days and work hours', 'club', '1 of 12 players', true, 'Server 0.1.0']);
  assert.deepEqual(await read({ theme: 'office', page: there }), ['Office name', 'Work hours and office days', 'office', '1 of 12 players', true, 'Server 0.1.0']);
  // its board has an error: the card shows
  assert.equal((await read({ theme: 'padel', page: there, error: 'the disk is full' }))[4], false);
  assert.deepEqual(await read({ theme: 'padel' }), ['Club name', 'Match times, days and work hours', 'club', '1 of 12 players', false, files]);
  assert.deepEqual(await read({ theme: 'office' }), ['Office name', 'Work hours and office days', 'office', '1 of 12 players', false, files]);
  // the titles that the server writes
  const titles = (theme: string): string[] => [...adminPage('n', { office: { name: 'Padel Pals' }, world: { theme } }).matchAll(/<h[12]>(Admin|Office admin|Invite [^<]*)<\/h[12]>/g)].map((m) => m[1]);
  assert.deepEqual([titles('padel'), titles('office')], [['Admin', 'Invite friends'], ['Office admin', 'Invite your team']]);
});

test('the cards show only once the page has the office\'s state: someone who may not open it reads why, with no empty cards under it', async () => {
  assert.match(PAGE, /<div id="msg" role="status"><\/div>\n<div id="cards" hidden>/);
  // every card is in there
  assert.equal(PAGE.slice(0, PAGE.indexOf('<div id="cards" hidden>')).includes('class="card"'), false);
  const admin = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0);
  assert.equal(admin.els.get('cards')!.hidden, false);
  const tab = new Map([['office-admin-token', 'made-up-access-token']]), other = await open('', tab, T0, 403);
  assert.match(other.message, /Only the office's admins can open this page/);
  assert.equal(other.els.has('cards'), false, 'the cards stay as the page came: hidden');
  // the refused sign-in is not kept: a reload takes a new one, which says so once they are an admin
  assert.equal(tab.get('office-admin-token'), undefined);
  assert.equal(new URL((await open('', tab, T0 + 60_000)).location.href).pathname, '/authorize');
});

test('an ended sign-in: the page signs in again by itself, once; not an admin: it says so', async () => {
  const tab = new Map([['office-admin-token', 'an-old-token']]);
  const first = await open('', tab, T0, 401);
  assert.equal(new URL(first.location.href).pathname, '/authorize', 'off to sign in again');
  assert.equal(tab.get('office-admin-token'), undefined);
  // still refused after that sign-in: no loop, the page says what to do
  tab.set('office-admin-token', 'another-token');
  const again = await open('', tab, T0 + 60_000, 401);
  assert.equal(again.location.href, 'https://office.example.com/admin');
  assert.equal(again.message, 'Sign in to open the admin page. Reload the page to try again.');
  const no = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, 403);
  assert.match(no.message, /Only the office's admins can open this page/);
});

test('a sign-in that ends while the page is open: the button that finds out says how to go on, and nothing on the page is lost', async () => {
  const state = { server: { office: 'Test', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, join: { account: 'northwind-studio', account_type: 'org', add_members: false, can_add: true }, sources: [], unmapped: [], rules: {}, ledger: [], people: [] };
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state, undefined, { '/admin/api/person': 401 });
  const add = page.els.get('addperson')!, login = all(add).find((e) => e.tag === 'input')!;
  login.value = 'dee-rao';
  await buttons(add)[0].on.click();
  assert.equal(text(page.els.get('msg')!), 'Your sign-in has ended. Reload the page, then press the button again.');
  assert.deepEqual([login.value, page.location.href], ['dee-rao', 'https://office.example.com/admin']);
});

test('a sign-in whose code is not traded for a token: the page says why, in the sign-in service\'s words, and stops', async () => {
  const tab = new Map<string, string>();
  const state = new URL((await open('', tab, T0)).location.href).searchParams.get('state') || '';
  const back = await open(`?code=c1&state=${state}`, tab, T0 + 60_000, undefined, undefined, { [ISSUER + '/token']: { error: 'invalid_grant', error_description: 'You are not in this world.' } });
  assert.equal(back.message, 'The sign-in did not go through: You are not in this world. Reload the page to try again.');
  assert.deepEqual([back.location.href, tab.get('office-admin-token')], ['https://office.example.com/admin', undefined]);
});

const JOIN = { account: 'northwind-studio', account_type: 'org', add_members: false, can_add: true };
const human = (id: string, name: string, o: Record<string, unknown> = {}) => ({ id, name, kind: 'human', owner: null, player: true, identities: ['github:' + id], signins: 0, admin: false, login: id, last_signin: null, ...o });

test('a button is off while its request runs: a double click on "Add a person" sends one request', async () => {
  const state = { server: { office: 'Test', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, join: JOIN, sources: [], unmapped: [], rules: {}, ledger: [], can_end_signins: true, people: [human('ada-park', 'Ada Park', { admin: true })] };
  let go!: () => void;
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state, new Promise<void>((r) => { go = r; }));
  const add = page.els.get('addperson')!;
  all(add).find((e) => e.tag === 'input')!.value = 'dee-rao';
  const [button] = buttons(add);
  const first = button.on.click(), second = button.on.click();
  assert.equal(button.disabled, true, 'off while the request runs');
  go();
  await Promise.all([first, second]);
  assert.deepEqual(page.posts, [['/admin/api/person', { login: 'dee-rao' }]], 'one request');
  assert.equal(button.disabled, false, 'on again once it is answered');
});

test('Remove: any person or agent the page added, after a question; not the only admin, not office.yaml\'s people', async () => {
  const state = {
    server: { office: 'Test', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, join: JOIN, sources: [], unmapped: [], rules: {}, ledger: [], can_end_signins: true,
    people: [
      human('ada-park', 'Ada Park', { admin: true, signins: 1, last_signin: '2026-12-02T11:00:00Z', removable: true }),
      human('ben-ito', 'Ben Ito', { removable: false }),
      // one account in two entries (two adds at once made them before): each says which it is
      human('dee-rao', 'dee-rao', { removable: true }),
      human('dee-rao-2', 'dee-rao', { login: 'dee-rao', identities: ['github:dee-rao'], removable: true }),
      { id: 'scout', name: 'Scout', kind: 'agent', owner: 'ada-park', player: false, identities: [], signins: 0, removable: true },
    ],
  };
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state);
  assert.equal(page.message, '');
  const [, ada, ben, dee, dee2, scout] = rows(page.els.get('people')!);
  assert.deepEqual(buttons(ada).map(text), ['End sign-ins'], 'the only admin stays');
  assert.deepEqual(buttons(ben).map(text), ['Make admin'], 'office.yaml\'s people are removed there');
  assert.deepEqual(buttons(dee).map(text), ['Make admin', 'Remove']);
  assert.deepEqual([text(dee[0]), text(dee2[0])], ['dee-rao@dee-rao · dee-rao', 'dee-rao@dee-rao · dee-rao-2']);
  assert.equal(text(ben[0]), 'Ben Ito@ben-ito', 'one entry for a login: no id');
  await buttons(dee2).find((b) => text(b) === 'Remove')!.on.click();
  assert.equal(page.asked.at(-1), 'Remove \u2068dee-rao\u2069 from the office? Their sign-ins end now. If they join again, they come in as someone new: a new id, and none of their points, items or posts.');
  assert.deepEqual(page.posts.at(-1), ['/admin/api/remove', { person: 'dee-rao-2' }]);
  assert.equal(text(page.els.get('msg')!), 'Removed \u2068dee-rao\u2069');
  assert.deepEqual(buttons(scout).map(text), ['Remove']);
  await buttons(scout)[0].on.click();
  assert.equal(page.asked.at(-1), 'Remove the agent \u2068Scout\u2069? Its tokens stop working.');
  assert.deepEqual(page.posts.at(-1), ['/admin/api/remove', { person: 'scout' }]);
});

test('Remove, where every member joins at their first sign-in: the question says they come back, as someone new', async () => {
  const state = {
    server: { office: 'Test', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, join: { ...JOIN, add_members: true }, sources: [], unmapped: [], rules: {}, ledger: [], can_end_signins: true,
    people: [human('ada-park', 'Ada Park', { admin: true }), human('dee-rao', 'Dee Rao', { removable: true })],
  };
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state);
  const [, , dee] = rows(page.els.get('people')!);
  await buttons(dee).find((b) => text(b) === 'Remove')!.on.click();
  assert.equal(page.asked.at(-1), 'Remove \u2068Dee Rao\u2069 from the office? Their sign-ins end now. As a member of northwind-studio, they can join again at their next sign-in, but as someone new: a new id, and none of their points, items or posts.');
  assert.deepEqual(page.posts.at(-1), ['/admin/api/remove', { person: 'dee-rao' }]);
});

test('a world whose hub keeps its people: the owner changes roles and takes anyone out, another admin takes out players only; the people taken out there can be let back in, and the changes that wait are listed', async () => {
  const removed = [{ subject: 'acc-eve', name: 'Eve Moss', at: T0 - 86_400_000 }];
  const hub = (owner: boolean, o: Record<string, unknown> = {}) => ({ owner, owners: ['ada-park'], hears: true, removed, waiting: [], ...o });
  const state = (members: Record<string, unknown>) => ({
    server: { office: 'Test', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, join: { ...JOIN, add_members: true }, sources: [], unmapped: [], rules: {}, ledger: [], can_end_signins: true,
    people: [human('ada-park', 'Ada Park', { admin: true }), human('kim-lee', 'Kim Lee', { admin: true, removable: true }), human('dee-rao', 'Dee Rao', { removable: true })],
    members,
  });
  const store = new Map([['office-admin-token', 'made-up-access-token']]);
  // the owner (office.yaml's admin) stays an admin and in the world; they make or end the other admins, and take anyone
  // out
  const owner = await open('', store, T0, state(hub(true)));
  const [, ada, kim, dee] = rows(owner.els.get('people')!);
  assert.deepEqual([buttons(ada).map(text), buttons(kim).map(text), buttons(dee).map(text)], [[], ['Remove admin', 'Remove'], ['Make admin', 'Remove']]);
  await buttons(dee).find((b) => text(b) === 'Remove')!.on.click();
  assert.equal(owner.asked.at(-1), 'Take \u2068Dee Rao\u2069 out of the world? Their sign-ins end now, and the invite link no longer lets them in until an admin lets them back in. If they come back, they come in as someone new: a new id, and none of their points, items or posts.');
  assert.deepEqual(owner.posts.at(-1), ['/admin/api/remove', { person: 'dee-rao' }]);
  // the people taken out at the hub, each with Let back in
  const out = owner.els.get('takenout')!;
  assert.match(text(out), /Taken out/);
  const list = new FakeEl();
  list.kids = [out.kids.find((k) => k instanceof FakeEl && k.tag === 'table')];
  const [, eve] = rows(list);
  assert.equal(text(eve[0]), 'Eve Moss');
  await buttons(eve).find((b) => text(b) === 'Let back in')!.on.click();
  assert.equal(owner.asked.at(-1), 'Let \u2068Eve Moss\u2069 back in? They can join again with the invite link, as someone new.');
  assert.deepEqual(owner.posts.at(-1), ['/admin/api/back', { subject: 'acc-eve', name: 'Eve Moss' }]);
  assert.match(text(owner.els.get('msg')!), /Let back in: \u2068Eve Moss\u2069 can join again with the invite link/);

  // another admin: no role changes, and players only
  const other = await open('', store, T0, state(hub(false)));
  const [, ada2, kim2, dee2] = rows(other.els.get('people')!);
  assert.deepEqual([buttons(ada2).map(text), buttons(kim2).map(text), buttons(dee2).map(text)], [[], [], ['Remove']]);

  // the hub does not hear the page's changes yet: they wait, and the page says so; someone taken out here is listed
  const waits = await open('', store, T0, state(hub(true, { hears: false, removed: null, waiting: [
    { subject: 'acc-dee', name: 'Dee Rao', change: 'removed', at: T0 - 60_000, tries: 0 },
    { subject: 'acc-kim', name: 'Kim Lee', change: 'not_admin', at: T0 - 30_000, tries: 2 },
  ] })));
  const said = text(waits.els.get('takenout')!);
  assert.match(said, /The hub does not hear this page's changes yet\. They wait here, and reach it by themselves when it does; until then, someone taken out here cannot sign in\./);
  assert.match(said, /\u2068Dee Rao\u2069 \(not at the hub yet\)/);
  assert.match(said, /Not at the hub yet: \u2068Kim Lee\u2069 no longer an admin\. The hub hears it by itself\./);
  // it hears them, but did not answer now: the list is not known, and the page says to look again
  const silent = await open('', store, T0, state(hub(true, { removed: null })));
  assert.match(text(silent.els.get('takenout')!), /The hub did not answer: the people taken out there are not listed now\. Open the page again in a moment\./);
  // the changes the hub refused by its rules, with its words; and the admins of this page only (players at the hub)
  const told = await open('', store, T0, state(hub(true, {
    refused: [{ name: 'Dee Rao', change: 'removed', why: 'Only the world\'s owner takes out an admin.', at: T0 - 60_000 }], list_only: ['kim-lee'],
  })));
  const notes = text(told.els.get('takenout')!);
  assert.match(notes, /The hub did not take these changes of this page, and keeps these people as they were there: \u2068Dee Rao\u2069 taken out \([^)]*\): Only the world's owner takes out an admin\./);
  assert.match(notes, /Admins of this page only: \u2068Kim Lee\u2069\. At the hub they are players, so they cannot take people out or let them back in\. The owner can make them admins on the hub's page, or end their admin role here\./);
  // a world whose people are its own: no such card
  const own = await open('', store, T0, { ...state(hub(true)), members: undefined });
  assert.deepEqual(own.els.get('takenout')!.kids, []);
});

test('the AI card: the name that an admin types for their agent stays, with the cursor in it, when the page draws the card again', async () => {
  const state = {
    server: { office: 'Court Club', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, unmapped: [], rules: {}, ledger: [], people: [], manager: null,
    sources: [{ id: 'board', type: 'board', mode: 'live', running: true, last_sync: null, last_ok: null, events: 0, stats: {} }],
    ai: { choice: null, checker: null, service: false, key_url: null, refused: null, name_max: 60, summary: null, colour: null, setup: { token: TOKEN_SHOWN } },
  };
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state, undefined, { '/admin/api/manager': 409 });
  const box = page.els.get('ai')!, field = (): FakeEl | undefined => all(box).find((e) => e.tag === 'input');
  await buttons(box).find((b) => text(b) === 'Use my agent')!.on.click();
  const typed = field()!;
  let focused = 0;
  Object.assign(typed, { value: 'Rosa', focus: () => { focused++; } });
  Object.assign(page.document, { activeElement: typed });
  // an action elsewhere on the page ends now, and its new state draws every card again
  await buttons(page.els.get('sources')!).find((b) => text(b) === 'Sync now')!.on.click();
  await tick();
  assert.equal(page.calls.filter((u) => u === '/admin/api/state').length, 2, 'the state came in again');
  assert.equal(field(), typed, 'the same field');
  assert.equal(typed.value, 'Rosa');
  assert.equal(focused, 1, 'and the cursor is in it again');
  // somebody who types elsewhere keeps their cursor
  Object.assign(page.document, { activeElement: null });
  await buttons(page.els.get('sources')!).find((b) => text(b) === 'Sync now')!.on.click();
  await tick();
  assert.equal(focused, 1);
  // the server refuses the name: it is still there to mend
  await buttons(box).find((b) => text(b) === 'Make its token')!.on.click();
  await tick();
  assert.deepEqual(page.posts.at(-1), ['/admin/api/manager', { name: 'Rosa' }]);
  assert.equal(field(), typed);
});

test('the AI card: at the top until an admin chooses; Use my agent names it, then shows its token once with the steps; its state, Cancel the token, New token, No AI and the undo buttons', async () => {
  const MCP = 'https://club.example.com/mcp', TOKEN = 'aot_madeUpManagerToken0123456789abcdef', NAME = 'Rosa\'s Claude';
  const setup = { mcp: MCP, prompt: managerPrompt('Court Club'), token: TOKEN_SHOWN, token_env: 'OFFICE_WORLD_TOKEN', ...setupLines(MCP) };
  const ai: Record<string, unknown> = { choice: null, checker: null, service: false, key_url: null, refused: null, name_max: 60, photos: 'the photos', news: 'New photos', summary: null, colour: { on: false, has: false, cleared: false, lines: 0, matches: true, by: null, agents: false }, setup };
  const state: Record<string, any> = { server: { office: 'Court Club', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, sources: [], unmapped: [], rules: {}, ledger: [], people: [], ai, manager: null };
  const tab = new Map([['office-admin-token', 'made-up-access-token']]);
  const page = await open('', tab, T0, state, undefined, { '/admin/api/manager': { ok: true, id: 'm_1', name: NAME, token: TOKEN, prefix: TOKEN.slice(0, 10), mcp: MCP } });
  const card = page.els.get('aicard')!, box = page.els.get('ai')!;
  assert.equal(card.hidden, false);
  assert.equal(page.els.get('msg')!.placed, card, 'nobody chose: at the top of the page');
  assert.equal(page.els.get('aiwhat')!.textContent, "AI reads the photos and writes the Game Master's weekly summary; some ways also add colour to match lines (the card says which). Without AI, people approve photos and the Game Master uses templates.");
  assert.match(text(box), /^Now no AI: people approve the photos, and the Game Master uses its templates\./);
  assert.deepEqual(buttons(box).map(text), ['Use my agent', 'No AI'], 'no key page and no AI service here');
  // an agent's colour is off here: the choice says that match lines then use the templates
  assert.ok(text(box).includes("Name it, and this page shows its token once, with the steps to connect it. Match lines then use the templates: the server's owner has not turned on colour from agents."));
  // Use my agent: a name first; nothing is made before "Make its token"
  await buttons(box)[0].on.click();
  assert.deepEqual(page.posts, []);
  all(box).find((e) => e.tag === 'input')!.value = ` ${NAME} `;
  Object.assign(ai, { choice: 'agent', checker: { by: 'agent', agent: NAME } });
  state.manager = { id: 'm_1', name: NAME, admin: 'ada', admin_name: 'Ada Park', prefix: TOKEN.slice(0, 10), created_at: new Date(T0).toISOString(), last_call_at: null, asleep: false, waiting: 0, oldest_at: null, summary_until: null, colour_until: null };
  await buttons(box).find((b) => text(b) === 'Make its token')!.on.click();
  await tick();
  assert.deepEqual(page.posts, [['/admin/api/manager', { name: NAME }]]);
  assert.equal(page.message, '');
  assert.equal(text(page.els.get('msg')!), `Made a token for ${NAME}. Copy it now: it shows this once.`);
  assert.equal(page.els.get('worldcard')!.placed, card, 'chosen: after the World card');
  // the steps, once: the token, the settings with it, the prompt without it, the loops
  const shown = text(box);
  assert.match(shown, new RegExp(`^${NAME} reads the photos and writes the Game Master's weekly summary: Ada Park's own AI agent, connected with Ada Park's token\\. Match lines use the templates: the server's owner has not turned on colour from agents\\.${NAME} has not called yet\\. No photo waits\\.`));
  assert.ok(shown.includes('1. Connect it') && shown.includes('2. The prompt') && shown.includes('3. Let it run every 5 minutes'));
  // each round fresh, and what a loop that keeps its conversation keeps; Codex asks for the token, unshown
  assert.ok(shown.includes("Do not use a loop that keeps one conversation going, such as Claude Code's /loop in an open session: it keeps every photo and note it has read, and they can reach its next summary or colour."));
  assert.ok(shown.includes('Save this as ~/.codex-world/config.toml. It holds no token: the loop (step 3) asks for it and keeps it in the environment variable OFFICE_WORLD_TOKEN.'));
  assert.ok(shown.includes('Codex: it first asks for the token. Paste it and press Enter: it does not show, and it stays out of your shell history.'));
  // one command in parentheses: a shell that runs a paste line by line reads it all before read waits for the token,
  // and the token stays in that subshell
  assert.ok(setup.codex.loop.startsWith('( read -rs OFFICE_WORLD_TOKEN && export OFFICE_WORLD_TOKEN &&\nwhile true; do'));
  assert.ok(setup.codex.loop.endsWith('\ndone )'));
  const pres = all(box).filter((e) => e.tag === 'pre').map(text);
  assert.deepEqual(pres, [setup.claude.signin, setup.claude.config.replace(TOKEN_SHOWN, TOKEN), setup.codex.signin, setup.codex.config, setup.prompt, setup.claude.loop, setup.codex.loop]);
  assert.equal(all(box).filter((e) => e.tag === 'code' && text(e) === TOKEN).length, 1, 'the token once, to copy');
  assert.ok(!setup.prompt.includes('aot_') && !pres[4].includes(TOKEN), 'never in the prompt');
  assert.ok(![...tab.values()].some((v) => v.includes(TOKEN)) && !page.location.href.includes(TOKEN), 'never in storage or the address');
  // hidden: the token is gone from the page; the steps again show its place only
  await buttons(box).find((b) => text(b) === 'I saved it: hide the token')!.on.click();
  assert.ok(!text(box).includes(TOKEN));
  assert.deepEqual(buttons(box).map(text).slice(0, 3), ['Cancel the token', 'New token', 'Show the setup steps']);
  await buttons(box).find((b) => text(b) === 'Show the setup steps')!.on.click();
  assert.ok(!text(box).includes(TOKEN) && text(box).includes('The token was shown once, when it was made: it goes where aot_… is below.'));
  assert.equal(all(box).filter((e) => e.tag === 'pre').map(text)[1], setup.claude.config);
  await buttons(box).find((b) => text(b) === 'Hide the steps')!.on.click();
  // its state: when it called, what waits, and when it sleeps
  Object.assign(state.manager, { last_call_at: new Date(T0 - 3 * 60_000).toISOString(), waiting: 1, oldest_at: new Date(T0 - 6 * 60_000).toISOString(), summary_until: '2026-12-07T09:00:00Z' });
  await buttons(box).find((b) => text(b) === 'Cancel the token')!.on.click();
  assert.equal(page.asked.at(-1), `Cancel the token of ${NAME}? It stops at once, and the photos that wait for it go to people.`);
  assert.deepEqual(page.posts.at(-1), ['/admin/api/manager', { cancel: true }]);
  await tick();
  assert.match(text(box), new RegExp(`${NAME} called 3 minutes ago\\. 1 photo waits \\(6 minutes\\)\\.The week's summary waits for it until ${localTime('2026-12-07T09:00:00Z', 'UTC')}\\. `));
  Object.assign(state.manager, { asleep: true, last_call_at: '2026-12-02T10:02:00Z' });
  await buttons(box).find((b) => text(b) === 'New token')!.on.click();
  assert.equal(page.asked.at(-1), `Make a new token for ${NAME}? The one it has now ends at once: put the new one in its settings.`);
  assert.deepEqual(page.posts.at(-1), ['/admin/api/manager', { name: NAME }]);
  await tick();
  assert.ok(text(box).includes(`No call from ${NAME} since ${localTime('2026-12-02T10:02:00Z', 'UTC')}. New photos wait for people until it calls. 1 photo waits (6 minutes).`), text(box).slice(0, 300));
  await buttons(box).find((b) => text(b) === 'I saved it: hide the token')!.on.click();
  // No AI ends the token, after a question
  await buttons(box).find((b) => text(b) === 'No AI')!.on.click();
  assert.equal(page.asked.at(-1), `The token of ${NAME} ends, and the photos that wait for it go to people. No AI: people approve every photo, and the Game Master uses its templates.`);
  assert.deepEqual(page.posts.at(-1), ['/admin/api/ai', { choice: 'none' }]);
  // a key page and the undo buttons
  Object.assign(ai, { choice: 'service', checker: { by: 'ai' }, service: true, key_url: 'https://hub.example.com/w/court/settings#ai-key', summary: { week: '2026-12-07', by: 'agent', agent: NAME }, colour: { on: true, has: true, cleared: false, lines: 2, matches: true, by: 'ai', agents: false } });
  state.manager = null;
  await tick();
  await buttons(box).find((b) => text(b) === 'No AI')!.on.click();
  await tick();
  assert.match(text(box), /^Now the server's AI service reads the photos and writes the Game Master's weekly summary, and adds colour to match lines\./);
  assert.deepEqual(buttons(box).map(text), ['Use my agent', 'Use my Anthropic key', 'No AI', 'Put the template back', 'Clear the colour']);
  // the undo says plainly what it reaches: the latest summary only; the colour of every match, running ones too
  assert.ok(text(box).includes(`The latest weekly summary was written by ${NAME}. Only the latest one can be put back: older summaries keep their text.`));
  await buttons(box).find((b) => text(b) === 'Put the template back')!.on.click();
  assert.equal(page.asked.at(-1), "Put the template's text in the latest weekly summary? The text there now goes. Older summaries keep theirs.");
  assert.deepEqual(page.posts.at(-1), ['/admin/api/ai', { summary: 'template' }]);
  await buttons(box).find((b) => text(b) === 'Clear the colour')!.on.click();
  assert.equal(page.asked.at(-1), 'Clear the colour sentences? They go from the lines of every match, also the ones running now, and until tomorrow matches get the template lines only.');
  assert.deepEqual(page.posts.at(-1), ['/admin/api/ai', { colour: 'clear' }]);
  await buttons(box).find((b) => text(b) === 'Use my Anthropic key')!.on.click();
  assert.deepEqual(page.posts.at(-1), ['/admin/api/ai', { choice: 'key' }]);
  assert.equal(page.location.href, 'https://hub.example.com/w/court/settings#ai-key');
});

test('the AI card shows a token only while it is the manager\'s: after another admin\'s New token, this page\'s next state hides it for good', async () => {
  const MCP = 'https://club.example.com/mcp', TOKEN = 'aot_madeUpManagerToken0123456789abcdef', NAME = 'Rosa\'s Claude';
  const setup = { mcp: MCP, prompt: managerPrompt('Court Club'), token: TOKEN_SHOWN, token_env: 'OFFICE_WORLD_TOKEN', ...setupLines(MCP) };
  const ai: Record<string, unknown> = { choice: null, checker: null, service: false, key_url: null, refused: null, name_max: 60, photos: 'the photos', news: 'New photos', summary: null, colour: null, setup };
  const state: Record<string, any> = { server: { office: 'Court Club', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, sources: [], unmapped: [], rules: {}, ledger: [], people: [], ai, manager: null };
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state, undefined, { '/admin/api/manager': { ok: true, id: 'm_1', name: NAME, token: TOKEN, prefix: TOKEN.slice(0, 10), mcp: MCP } });
  const box = page.els.get('ai')!;
  const manager = (id: string, admin: string, admin_name: string) => ({ id, name: NAME, admin, admin_name, prefix: 'aot_madeUp', created_at: new Date(T0).toISOString(), last_call_at: null, asleep: false, waiting: 0, oldest_at: null, summary_until: null, colour_until: null });
  await buttons(box)[0].on.click();
  all(box).find((e) => e.tag === 'input')!.value = NAME;
  Object.assign(ai, { choice: 'agent', checker: { by: 'agent', agent: NAME }, summary: { week: '2026-12-07', by: 'agent', agent: NAME } });
  state.manager = manager('m_1', 'ada', 'Ada Park');
  await buttons(box).find((b) => text(b) === 'Make its token')!.on.click();
  await tick();
  assert.ok(text(box).includes(TOKEN) && text(box).includes('The token, shown this once: copy it now.'));
  // another admin's New token ends it: the state this page loads next (after any edit) names another manager
  state.manager = manager('m_2', 'ben', 'Ben Ode');
  await buttons(box).find((b) => text(b) === 'Put the template back')!.on.click();
  await tick();
  assert.ok(!text(box).includes(TOKEN) && !text(box).includes('copy it now'), 'the ended token is not offered to copy');
  assert.deepEqual(buttons(box).map(text).slice(0, 3), ['Cancel the token', 'New token', 'Show the setup steps']);
  await buttons(box).find((b) => text(b) === 'Show the setup steps')!.on.click();
  assert.ok(!text(box).includes(TOKEN) && text(box).includes('The token was shown once, when it was made: it goes where aot_… is below.'));
});

test('a tab left open that shows a token reads the state again when it comes back into view: a token another admin ended goes without an action', async () => {
  const MCP = 'https://club.example.com/mcp', TOKEN = 'aot_madeUpManagerToken0123456789abcdef', NAME = 'Rosa\'s Claude';
  const setup = { mcp: MCP, prompt: managerPrompt('Court Club'), token: TOKEN_SHOWN, token_env: 'OFFICE_WORLD_TOKEN', ...setupLines(MCP) };
  const ai: Record<string, unknown> = { choice: null, checker: null, service: false, key_url: null, refused: null, name_max: 60, photos: 'the photos', news: 'New photos', summary: null, colour: null, setup };
  const state: Record<string, any> = { server: { office: 'Court Club', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, sources: [], unmapped: [], rules: {}, ledger: [], people: [], ai, manager: null };
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, state, undefined, { '/admin/api/manager': { ok: true, id: 'm_1', name: NAME, token: TOKEN, prefix: TOKEN.slice(0, 10), mcp: MCP } });
  const box = page.els.get('ai')!, reads = () => page.calls.filter((u) => u === '/admin/api/state').length;
  const show = async (visibility: string) => { page.document.visibilityState = visibility; await page.docOn.visibilitychange(); await tick(); };
  // no token shown: coming back into view reads nothing
  let n = reads();
  await show('visible');
  assert.equal(reads(), n);
  await buttons(box)[0].on.click();
  all(box).find((e) => e.tag === 'input')!.value = NAME;
  Object.assign(ai, { choice: 'agent', checker: { by: 'agent', agent: NAME } });
  state.manager = { id: 'm_1', name: NAME, admin: 'ada', admin_name: 'Ada Park', prefix: 'aot_madeUp', created_at: new Date(T0).toISOString(), last_call_at: null, asleep: false, waiting: 0, oldest_at: null, summary_until: null, colour_until: null };
  await buttons(box).find((b) => text(b) === 'Make its token')!.on.click();
  await tick();
  assert.ok(text(box).includes(TOKEN));
  // still its manager's: the token stays when the tab comes back
  n = reads();
  await show('hidden');
  assert.equal(reads(), n, 'a hidden tab reads nothing');
  await show('visible');
  assert.equal(reads(), n + 1);
  assert.ok(text(box).includes(TOKEN) && text(box).includes('The token, shown this once: copy it now.'));
  // another admin cancels the token while the tab is away: when it comes back, the token is gone, with no action
  state.manager = null;
  Object.assign(ai, { choice: null, checker: null });
  await show('hidden');
  await show('visible');
  assert.ok(!text(box).includes(TOKEN) && !text(box).includes('copy it now'), 'the ended token is not offered to copy');
  assert.deepEqual(page.posts.map((p) => p[0]), ['/admin/api/manager'], 'no action but the token it made');
});

test('the AI card says why a world can have no manager, and is not there where the world counts no activity', async () => {
  const base = { server: { office: 'Test', version: '0', timezone: 'UTC', config: 'office.yaml', overrides: 'office.overrides.yaml' }, sources: [], unmapped: [], rules: {}, ledger: [], people: [] };
  const none = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, { ...base, ai: null });
  assert.equal(none.els.get('aicard')!.hidden, true);
  const why = 'This world has no board, so it has no manager.';
  const page = await open('', new Map([['office-admin-token', 'made-up-access-token']]), T0, { ...base, manager: null, ai: { choice: 'none', checker: null, service: false, key_url: null, refused: why, name_max: 60, photos: 'the photos', news: 'New photos', summary: null, colour: null, setup: {} } });
  const box = page.els.get('ai')!;
  assert.ok(text(box).includes(why));
  assert.deepEqual(buttons(box).map(text), [], 'no Use my agent; No AI is chosen');
  assert.equal(page.els.get('worldcard')!.placed, page.els.get('aicard'));
});
