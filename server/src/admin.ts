// The admin page (/admin, admins only). First what an admin comes for: the invite link, the people (who has signed
// in, and when last; admins; add or remove a person), the board's agents and their tokens (add one, revoke one), and the
// office's settings (name, time zone, work hours, who can join). Then the technical parts: sources and their health,
// identities seen in sources that map to nobody, rule values and recent ledger entries. Edits go to the overrides file
// next to office.yaml (office.overrides.yaml), never into office.yaml itself. The office's page frame (pages.ts) and a
// little script, no framework.
import type { Office } from './office.ts';
import { shell, TIME_FORMAT } from './pages.ts';
import { brandLine, brandText, clubWord, speaksAsClub } from './brand.ts';
import type { Viewer } from './types.ts';
import { merge, type Overrides } from './config.ts';
import { SERVER_VERSION } from './config.ts';
import { isWeekday } from './time.ts';
import { keepRemoved } from './board/agent-ids.ts';
import { dropGithubName } from './github-names.ts';
import { isLoopbackHost } from './web.ts';
import { nameIn, oneLineName } from './one-line.ts';
import { worldAdminState, worldAdminEdit, ruleEditProblem, WORLD_SCRIPT, WORLD_CSS } from './activity/admin.ts';
import { deleteMarks, isDeletedLine } from './activity/deleted.ts';
import { TEAMS_CARD, TEAMS_CSS, TEAMS_SCRIPT } from './matches/admin-card.ts';
import { claimAdmin, reports } from './member-changes.ts';
import { AI_CARD, AI_CSS, AI_SCRIPT, aiAdminState } from './manager/admin-card.ts';

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const validZone = (z: string): boolean => { try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return !!z; } catch { return false; } };

/** base: the office's address as the browser uses it (the invite link is base/join, but where the office's people are
 *  kept elsewhere: then the page there that has it, Runtime.peoplePage). adminsThere: where the office's people are kept
 *  elsewhere, the people who are admins there, when the page read its list (they show as admins). */
export function adminState(o: Office, viewer: Viewer, base = '', adminsThere?: Set<string>): Record<string, unknown> {
  const sources = o.cfg.sources.map((s) => {
    const st = o.store.sourceState(s.id);
    return { id: s.id, type: s.type, mode: s.mode || (o.connectors.get(s.id)?.push ? 'push' : 'live'), enabled: s.enabled !== false, running: o.connectors.has(s.id), ...st, stats: o.store.kv(`stats:${s.id}`, {}) };
  });
  // auth github: how many sign-ins each person has that can still be renewed (the page can end them), and when they
  // last signed in or renewed one
  const gh = o.cfg.auth.type === 'github';
  const live = gh ? o.issuer.liveSignins() : null, last = gh ? o.issuer.lastSignins() : null;
  const admins = new Set(o.cfg.admins);
  // where the office's people are kept elsewhere (a hosted world's hub), an admin by its word is one here too: by their
  // newest sign-in, or by its list of now (`adminsThere`: the people who are admins there, when the page read it)
  const passing = reports(o);
  // in the overrides file (added on this page, or at their first sign-in): the page can remove them
  const ov = o.overrides(), added = new Set((ov.people || []).map((p) => p.id));
  const people = o.cfg.people.map((p) => ({
    id: p.id, name: p.name, kind: p.kind, owner: p.owner ?? null, player: o.ids.isPlayer(p.id), identities: o.ids.identitiesOf(p.id),
    admin: admins.has(p.id) || (passing && p.kind === 'human' && (!!adminsThere?.has(p.id) || claimAdmin(o, p.id))), login: o.identityValues(p.id, 'github')[0] ?? null, joined_at: p.joined_at ?? null, removable: added.has(p.id),
    ...(live ? { signins: live[p.id] || 0, last_signin: last![p.id] ? new Date(last![p.id]).toISOString() : null } : {}),
  }));
  const unmapped = o.store.identitiesSeen().filter((x) => !o.ids.resolve(x.identity)).slice(0, 200);
  // the lines of activity their person deleted are not listed (activity/deleted.ts)
  const deleted = deleteMarks(o.store), tz = o.cfg.office.timezone || 'UTC';
  const ledger = o.store.ledgerRecent(100).filter((e) => !isDeletedLine(e, deleted.get(e.person), tz)).map((e) => {
    const readable = !e.source || o.canRead(viewer, e.source, e.scope);
    return { seq: e.seq, at: e.at, person: e.person, rule: e.rule, kind: e.kind, xp: e.xp, coins: e.coins, text: readable ? e.text : '(private)', source: e.source };
  });
  const off = o.cfg.office, acct = o.cfg.auth.github, there = o.runtime.peoplePage?.();
  let host = '';
  try { host = new URL(base).hostname; } catch { /* none */ }
  return {
    server: { version: SERVER_VERSION, office: off.name, timezone: off.timezone, config: o.cfg.path.split('/').slice(-1)[0], overrides: o.cfg.overridesPath.split('/').slice(-1)[0], cursor: o.cursor() },
    invite: { url: base ? `${base}/join` : '/join', https: base.startsWith('https:') || isLoopbackHost(host), ...(there ? { page: there } : {}) },
    // who can join, in the words the page shows: auth github lets in the account's members (or only the account)
    join: gh && acct ? { account: acct.account, account_type: acct.account_type === 'user' ? 'user' : 'org', add_members: acct.add_members !== false, can_add: !!o.githubApp() } : { auth: o.cfg.auth.type },
    settings: { name: off.name, timezone: off.timezone, days: off.work_hours.days, start: off.work_hours.start, end: off.work_hours.end,
      ...(o.looks.on() ? { looks: o.looks.models() ? 'models' : o.looks.logos() ? 'logos' : 'colours' } : {}) },
    sources, people, unmapped, rules: o.cfg.rules, overrides: ov, ledger, can_end_signins: !!live, world: worldAdminState(o),
    matches: o.worldMatches.adminState(o.now()),
    // the AI card (manager/admin-card.ts): where the world counts real activity
    ai: aiAdminState(o, base),
  };
}

/** Applies one admin edit. Returns an error message or null. */
export function adminEdit(o: Office, action: string, body: Record<string, unknown>): string | null {
  if (action === 'teams' || action === 'playnow') return o.worldMatches.adminEdit(action, body, o.now());
  const ov: Overrides = o.overrides();
  if (action === 'identity') {
    const person = String(body.person || ''), identity = String(body.identity || '');
    const i = identity.indexOf(':');
    if (!o.ids.people.has(person)) return 'unknown person';
    if (i <= 0 || i === identity.length - 1) return 'an identity looks like namespace:value, e.g. github:alice-gh';
    const ns = identity.slice(0, i), v = identity.slice(i + 1);
    const ids = (ov.identities ||= {});
    const cur = ids[person] || {};
    const have = cur[ns] == null ? [] : Array.isArray(cur[ns]) ? (cur[ns] as string[]) : [cur[ns] as string];
    cur[ns] = [...new Set([...have, v])];
    ids[person] = cur;
  } else if (action === 'unmap') {
    const person = String(body.person || ''), identity = String(body.identity || '');
    const i = identity.indexOf(':');
    const cur = ov.identities?.[person];
    if (!cur || i <= 0) return 'only identities added on this page can be removed here';
    const ns = identity.slice(0, i), v = identity.slice(i + 1);
    const have = cur[ns] == null ? [] : Array.isArray(cur[ns]) ? (cur[ns] as string[]) : [cur[ns] as string];
    cur[ns] = have.filter((x) => x.toLowerCase() !== v.toLowerCase());
  } else if (action === 'rule') {
    const path = String(body.path || '').split('.').filter(Boolean);
    const value = body.value;
    if (!path.length || path.some((p) => !/^[a-z0-9_]+$/i.test(p))) return 'bad rule path';
    if (!(typeof value === 'number' || typeof value === 'boolean' || value === null)) return 'rule values here are numbers, true/false or null';
    let cur: unknown = o.cfg.rules;
    for (const p of path) cur = cur && typeof cur === 'object' ? (cur as Record<string, unknown>)[p] : undefined;
    if (cur === undefined) return 'no such rule value';
    if (typeof cur === 'object' && cur !== null) return 'pick a single value';
    const limit = ruleEditProblem(path, value, o.cfg.rules);
    if (limit) return limit;
    const patch: Record<string, unknown> = {};
    let node = patch;
    path.forEach((p, i) => { if (i === path.length - 1) node[p] = value; else { node[p] = {}; node = node[p] as Record<string, unknown>; } });
    ov.rules = merge(ov.rules || {}, patch);
  } else if (action === 'settings') {
    // the name on one line (one-line.ts): a mark nobody sees in the field is taken out, never a reason to refuse it
    const name = oneLineName(String(body.name ?? '')), timezone = String(body.timezone ?? '').trim();
    const days = Array.isArray(body.days) ? [...new Set(body.days.map(String))] : [];
    const start = String(body.start ?? ''), end = String(body.end ?? '');
    if (!name || name.length > 60) return 'Give the office a name (at most 60 characters).';
    if (!validZone(timezone)) return `${timezone || 'That'} is not a time zone. Pick one from the list, such as Europe/Lisbon.`;
    if (!days.length || days.some((d) => !isWeekday(d))) return 'Pick at least one work day.';
    if (!TIME.test(start) || !TIME.test(end) || start >= end) return 'Work hours run from a start time to a later end time, such as 09:00 to 18:00.';
    const looks = body.looks === undefined ? ov.office?.looks : { logos: body.looks !== 'colours', models: body.looks === 'models' };
    if (body.looks !== undefined && !['colours', 'logos', 'models'].includes(String(body.looks))) return 'How people may look is colours, logos or models.';
    ov.office = { ...(ov.office?.max_players != null ? { max_players: ov.office.max_players } : {}), ...(looks ? { looks } : {}), name, timezone, work_hours: { days: DAY_ORDER.filter((d) => days.includes(d)) as typeof o.cfg.office.work_hours.days, start, end } };
    if (typeof body.add_members === 'boolean') {
      if (o.cfg.auth.type !== 'github') return 'Who can join is set at your identity provider (this office does not sign in with GitHub).';
      if (o.cfg.auth.github?.account_type !== 'user') ov.add_members = body.add_members;
    }
  } else if (action === 'world') {
    const why = worldAdminEdit(o, ov, body);
    if (why) return why;
  } else if (action === 'admin') {
    // make someone an admin, or not: an admin is a person (agents never sign in), and the office keeps at least one
    const person = String(body.person || ''), on = body.admin === true;
    const p = o.cfg.people.find((x) => x.id === person);
    if (!p) return 'No such person.';
    if (on && p.kind !== 'human') return 'An agent cannot be an admin: it never signs in.';
    const next = new Set(o.cfg.admins);
    if (on) next.add(person); else next.delete(person);
    if (![...next].some((id) => o.cfg.people.find((x) => x.id === id)?.kind === 'human')) return 'The office needs at least one admin. Make someone else an admin first.';
    ov.admins = [...next];
  } else if (action === 'remove') {
    // out of the office: a person or agent this page added, or a member who came in at their first sign-in (the page
    // never edits office.yaml); never the last admin, and never an owner whose agents would stay without them
    const person = String(body.person || '');
    const p = o.cfg.people.find((x) => x.id === person);
    if (!p) return 'No such person.';
    if (!(ov.people || []).some((x) => x.id === person)) return `${nameIn(p.name)} is in ${o.cfg.path.split('/').slice(-1)[0]}: remove them there.`;
    const agents = o.cfg.people.filter((x) => x.owner === person);
    if (agents.length) return `${nameIn(p.name)} has agents: ${agents.map((x) => nameIn(x.name)).join(', ')}. Remove them first.`;
    if (o.cfg.admins.includes(person)) {
      const next = o.cfg.admins.filter((id) => id !== person);
      if (!next.some((id) => o.cfg.people.find((x) => x.id === id)?.kind === 'human')) return 'The office needs at least one admin. Make someone else an admin first.';
      ov.admins = next;
    }
    ov.people = (ov.people || []).filter((x) => x.id !== person);
    if (ov.identities) delete ov.identities[person];
    dropGithubName(ov, person);
    // the id is never anyone else's, so what they left stays theirs; an agent's posts stay its owner's side, and a
    // person leaving owns none of them
    keepRemoved(ov, p);
  } else return 'unknown edit';
  try { o.saveOverrides(ov); } catch (e) { return (e instanceof Error ? e.message : String(e)).split('\n').slice(0, 3).join(' '); }
  return null;
}

const ADMIN_CSS = `
main{max-width:1180px}
.top{display:flex;align-items:baseline;gap:4px 16px;flex-wrap:wrap;margin:0 0 14px}
.top h1{margin:0}
#who{flex:1 1 260px}
.card h2{margin-bottom:6px}
.card>p.muted{margin:0 0 10px}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:middle;font-size:14px}
th{color:var(--muted);font-weight:600;white-space:nowrap}
tr:last-child td{border-bottom:0}
td button,.inline button{padding:5px 12px;font-size:14px;border-radius:8px;white-space:nowrap}
button:disabled{opacity:.55;cursor:default}
input:not([type]),td select,.inline select{display:inline-block;width:auto;margin:0;font:inherit;font-size:14px;padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--fg)}
.inline{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}
.top nav{font-size:15px}
.sub{display:block;color:var(--muted);font-size:13px}
.acts{display:flex;flex-wrap:wrap;gap:6px}
.tag{display:inline-block;font-size:12px;padding:1px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted);margin-left:6px}
#settings label{max-width:420px}
#settings .chips label{max-width:none}
details.card>summary{cursor:pointer;list-style:revert}
details.card>summary h2{display:inline;font-size:18px}
details.card[open]>summary{margin-bottom:10px}
code{font:13px ui-monospace,Menlo,Consolas,monospace;background:var(--bg);padding:1px 5px;border-radius:4px}
.token{display:block;word-break:break-all;margin:4px 0 8px;padding:6px 8px}
.ok{color:var(--ok)}.bad{color:var(--bad)}
#msg{min-height:22px}
#msg:not(:empty){position:sticky;top:0;z-index:5;max-height:40vh;overflow:auto;padding:6px 0;background:var(--bg)}
#msg p{margin:0 0 10px}
time{white-space:nowrap}
${TEAMS_CSS}${AI_CSS}`;

const ADMIN_BODY = `<p class="brand">Agent Office</p>
<div class="top"><h1>Office admin</h1><span id="who" class="muted"></span><nav><a id="invitepage" href="/join">Invite page</a> · <a href="/board">Board</a></nav></div>
<div id="msg" role="status"></div>
<div id="cards" hidden>
<section class="card"><h2>Invite your team</h2><div id="invite"></div></section>
<section class="card" id="worldcard" hidden><h2>World</h2><div id="world"></div></section>
${AI_CARD}
<section class="card"><h2>People</h2><p class="muted" id="joinnote"></p><div id="addperson"></div><div id="people" class="scroll"></div><div id="takenout"></div></section>
${TEAMS_CARD}
<section class="card"><h2>Agents on the board</h2><p class="muted">An agent posts, asks and answers on the board with its own token, and acts only as itself; what it earns goes to its owner. The token is shown once, when you add the agent. Revoke a token to end it at once.</p><div id="addagent"></div><div id="agenttoken"></div><div id="agents" class="scroll"></div></section>
<section class="card"><h2>Settings</h2><div id="settings"></div></section>
<section class="card" id="sourcescard"><h2>GitHub and other sources</h2><p class="muted">Where the office reads your team's work. An error here says what went wrong; the office tries again by itself.</p><div id="sources" class="scroll"></div></section>
<section class="card" id="unmappedcard" hidden><h2>Identities seen in sources that map to nobody</h2><p class="muted">Pick the person; the mapping is saved to the overrides file and old events pay again where the rules allow.</p><div id="unmapped" class="scroll"></div></section>
<details class="card"><summary><h2>Rule values</h2></summary><p class="muted">What each action earns, and more. Change a number and press Save. Saved to the overrides file.</p><div id="rules" class="scroll"></div></details>
<details class="card"><summary><h2>Recent ledger entries</h2></summary><div id="ledger" class="scroll"></div></details>
<p class="muted" id="files"></p>
</div>`;

const ADMIN_SCRIPT = `const $ = (id) => document.getElementById(id);
// a name in a sentence of the page, isolated as the server and the apps do (one-line.ts nameIn): a right-to-left name
// does not turn the words around it
const inName = (s) => '\\u2068' + s + '\\u2069';
// times as the office's other pages show them: in the office's time zone (set from the state), the exact time on hover
const TIME_FORMAT = ${JSON.stringify(TIME_FORMAT)};
let fmt = null;
function when(iso) {
  if (!iso) return '-';
  let text;
  try { text = fmt ? fmt.format(new Date(iso)) : null; } catch { text = null; }
  return el('time', { datetime: iso, title: iso }, text || String(iso).slice(0, 16).replace('T', ' '));
}
function el(tag, attrs, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (v !== undefined && v !== null) e.setAttribute(k, v); } for (const k of kids) e.append(k instanceof Node ? k : document.createTextNode(k == null ? '' : String(k))); return e; }
function table(cols, rows) { return el('table', {}, el('tr', {}, ...cols.map((c) => el('th', {}, c))), ...rows.map((r) => el('tr', {}, ...r.map((c) => el('td', {}, c))))); }
let token = sessionStorage.getItem('office-admin-token');
async function api(path, body) {
  const res = await fetch('/admin/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(j.error || ('HTTP ' + res.status)); e.status = res.status; throw e; }
  return j;
}
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
// the sign-in answer must carry the state this tab sent, once, within 10 minutes (no login CSRF, no replays)
const STATE_MS = 10 * 60 * 1000;
async function signIn(d) {
  const q = new URLSearchParams(location.search), redirect = location.origin + '/admin';
  if (q.get('error')) {
    // refused (not a member, say): say why and stop; sending the person to GitHub again would only loop
    let sent = null;
    try { sent = JSON.parse(sessionStorage.getItem('office-admin-state') || 'null'); } catch { sent = null; }
    sessionStorage.removeItem('office-admin-state');
    sessionStorage.removeItem('office-admin-pkce');
    history.replaceState(null, '', '/admin');
    const ours = sent && typeof sent.state === 'string' && sent.state && q.get('state') === sent.state;
    throw new Error('The sign-in did not go through' + (ours && q.get('error_description') ? ': ' + q.get('error_description') : '.') + ' Reload the page to try again.');
  }
  const conf = await (await fetch(d.auth.issuer.replace(/\\/+$/, '') + '/.well-known/openid-configuration')).json();
  if (q.get('code')) {
    let sent = null;
    try { sent = JSON.parse(sessionStorage.getItem('office-admin-state') || 'null'); } catch { sent = null; }
    const verifier = sessionStorage.getItem('office-admin-pkce') || '';
    sessionStorage.removeItem('office-admin-state');
    sessionStorage.removeItem('office-admin-pkce');
    history.replaceState(null, '', '/admin');
    if (!sent || typeof sent.state !== 'string' || !sent.state || q.get('state') !== sent.state || !(Date.now() - sent.at >= 0 && Date.now() - sent.at < STATE_MS)) {
      throw new Error('This sign-in answer is not for this page or is too old. Reload the page to sign in again.');
    }
    const body = new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirect, client_id: d.auth.client_id, code_verifier: verifier });
    const t = await (await fetch(conf.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body })).json();
    token = d.auth.token === 'id' ? t.id_token : (t.access_token || t.id_token);
    if (!token) throw new Error('The sign-in did not go through' + (t.error_description ? ': ' + t.error_description : '.') + ' Reload the page to try again.');
    sessionStorage.setItem('office-admin-token', token);
    return;
  }
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem('office-admin-pkce', verifier);
  const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
  sessionStorage.setItem('office-admin-state', JSON.stringify({ state, at: Date.now() }));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const u = new URL(conf.authorization_endpoint);
  u.search = new URLSearchParams({ response_type: 'code', client_id: d.auth.client_id, redirect_uri: redirect, scope: (d.auth.scopes || ['openid', 'email']).join(' '), code_challenge: challenge, code_challenge_method: 'S256', state, ...(d.auth.audience ? { audience: d.auth.audience } : {}) });
  location.href = u.toString();
  await new Promise(() => {});
}
// the people taken out where the world's people are kept (its hub), and the page's changes that have not reached it
// yet: each with Let back in, which lets them join again with the invite link. Then the changes the hub refused (its
// rules: they stay as they were there), and the admins of this page only (players at the hub)
const CHANGE_WORDS = { removed: 'taken out', admin: 'made an admin', not_admin: 'no longer an admin', back: 'let back in' };
function takenOut(mem, people) {
  if (!mem) { $('takenout').replaceChildren(); return; }
  const waits = mem.waiting || [], back = new Set(waits.filter((w) => w.change === 'back').map((w) => w.subject));
  const list = [...(mem.removed || [])];
  for (const w of waits) if (w.change === 'removed' && !list.some((x) => x.subject === w.subject)) list.push({ subject: w.subject, name: w.name, at: w.at, waiting: true });
  const kids = [el('h3', {}, 'Taken out')];
  if (!mem.hears) kids.push(el('p', { class: 'note' }, "The hub does not hear this page's changes yet. They wait here, and reach it by themselves when it does; until then, someone taken out here cannot sign in."));
  else if (mem.removed === null) kids.push(el('p', { class: 'note bad' }, 'The hub did not answer: the people taken out there are not listed now. Open the page again in a moment.'));
  const out = list.filter((x) => !back.has(x.subject) || x.waiting);
  kids.push(out.length ? table(['Person', 'Taken out', ''], out.map((x) => [x.waiting ? inName(x.name) + ' (not at the hub yet)' : x.name, when(new Date(x.at).toISOString()),
    back.has(x.subject) ? 'Let back in (not at the hub yet)' : act('Let back in', async () => {
      if (!confirm('Let ' + inName(x.name) + ' back in? They can join again with the invite link, as someone new.')) return;
      await api('back', { subject: x.subject, name: x.name });
      msg('Let back in: ' + inName(x.name) + ' can join again with the invite link.'); load(); })])) : el('p', { class: 'muted' }, 'Nobody is taken out.'));
  const other = waits.filter((w) => w.change === 'admin' || w.change === 'not_admin');
  if (other.length) kids.push(el('p', { class: 'muted' }, 'Not at the hub yet: ' + other.map((w) => inName(w.name) + (w.change === 'admin' ? ' made an admin' : ' no longer an admin')).join(', ') + '. The hub hears it by itself.'));
  kids.push(el('p', { class: 'muted' }, 'Someone taken out cannot come back by the invite link until an admin lets them back in (here, or on the hub).'));
  const refused = mem.refused || [];
  if (refused.length) kids.push(el('p', { class: 'note bad' }, 'The hub did not take these changes of this page, and keeps these people as they were there: ' + refused.map((r) => inName(r.name) + ' ' + (CHANGE_WORDS[r.change] || r.change) + ' (' + when(new Date(r.at).toISOString()) + '): ' + r.why).join(' ')));
  const named = (id) => (people.find((p) => p.id === id) || { name: id }).name;
  if ((mem.list_only || []).length) kids.push(el('p', { class: 'note' }, 'Admins of this page only: ' + mem.list_only.map((id) => inName(named(id))).join(', ') + ". At the hub they are players, so they cannot take people out or let them back in. The owner can make them admins on the hub's page, or end their admin role here."));
  $('takenout').replaceChildren(...kids);
}
function msg(text, bad) { $('msg').replaceChildren(el('p', { class: bad ? 'bad' : 'ok' }, text)); }
// a button is off while its request runs: a double click sends one. A sign-in lasts a while: one that ended on an open
// page says how to go on (a reload signs in again by itself)
const act = (label, fn) => { const b = el('button', { on: { click: async () => { if (b.disabled) return; b.disabled = true; try { await fn(); } catch (e) { msg(e.status === 401 ? 'Your sign-in has ended. Reload the page, then press the button again.' : e.message, true); } finally { b.disabled = false; } } } }, label); return b; };
const DAYS = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']];
${TEAMS_SCRIPT}${AI_SCRIPT}
// the cards show once the page has the office's state: someone who may not see it reads why, and no empty cards
async function load() {
  const s = await api('state');
  $('cards').hidden = false;
  try { fmt = new Intl.DateTimeFormat('en-GB', { timeZone: s.server.timezone, ...TIME_FORMAT }); } catch { fmt = null; }
  $('who').textContent = s.server.office;
  renderWorld(s);
  aiCard(s);
  // where the people are kept elsewhere (a hosted world: its hub), its page there; a hosted world has no files to name
  const there = s.invite && s.invite.page, club = !!(s.world && s.world.club);
  $('files').textContent = 'Server ' + s.server.version + (there ? '' : ' · config ' + s.server.config + ' · the edits on this page go to ' + s.server.overrides);
  const j = s.join || {}, gh = !!j.account;
  // ---- invite ----
  // (a hosted world's page at its hub has the invite link: the office's own /join lets nobody new in there)
  $('invitepage').setAttribute('href', there || '/join');
  const link = el('input', { type: 'text', readonly: '', value: (s.invite && s.invite.url) || '/join' });
  const copy = el('button', { type: 'button', on: { click: async () => { try { await navigator.clipboard.writeText(link.value); } catch { link.select(); document.execCommand('copy'); } copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy'; }, 1500); } } }, 'Copy');
  const who = !gh ? 'Who can sign in is set by your identity provider.'
    : j.account_type === 'user' ? 'This office is for the personal account ' + j.account + ': only that account can sign in.'
    : j.add_members ? 'Every member of ' + j.account + ' on GitHub can join: they sign in with GitHub, and the office adds them at their first sign-in.'
    : 'Only the people below can sign in. To let in someone else, add them under People (they must be a member of ' + j.account + ' on GitHub), or let every member join in Settings.';
  if (there) $('invite').replaceChildren(el('p', { class: 'muted' }, "The invite link is on this world's page at the hub. Copy it there and send it to your people: anyone with that link can join, until the world is full."), el('p', {}, el('a', { class: 'button', href: there }, 'Get the invite link')));
  else $('invite').replaceChildren(el('p', { class: 'muted' }, 'Send this link to your team. It opens the office in the app, or helps them get it.'), el('div', { class: 'copy' }, link, copy), el('p', { class: 'muted' }, who),
    ...(s.invite && !s.invite.https ? [el('p', { class: 'note bad' }, 'The apps sign in over https only. Put the office behind https and set its public address (server.public_url) to that address.')] : []));
  // ---- people ----
  $('joinnote').textContent = gh && j.account_type !== 'user' ? (j.add_members ? 'Members of ' + j.account + ' come in at their first sign-in.' : 'Members of ' + j.account + ' come in only when they are listed here.') : '';
  // add a person by their login: needed only when members do not join by themselves
  if (gh && j.account_type !== 'user' && j.can_add && !j.add_members) {
    const login = el('input', { placeholder: 'GitHub login', size: 22, maxlength: 39, autocapitalize: 'off', spellcheck: 'false' });
    $('addperson').replaceChildren(el('div', { class: 'inline' }, login, act('Add a person', async () => {
      const r = await api('person', { login: login.value.trim() });
      msg('Added ' + inName(r.name) + ' (' + r.person + '). They can sign in now.');
      load();
    })));
  } else $('addperson').replaceChildren();
  const endButton = (p) => act('End sign-ins', async () => { if (!confirm('End every sign-in of ' + inName(p.name) + '? Their apps sign out; they can sign in again if they may.')) return; const r = await api('signout', { person: p.id }); msg('Ended ' + r.ended + ' sign-in' + (r.ended === 1 ? '' : 's') + ' of ' + inName(p.name)); load(); });
  // people sign in, and End sign-ins ends their sign-ins; an agent never signs in: it uses tokens, and Revoke ends them
  const liveTokens = (p) => (s.agents || []).filter((t) => t.agent === p.id && !t.revoked_at);
  const revokeAll = (p, ts) => act(ts.length > 1 ? 'Revoke tokens' : 'Revoke token', async () => { const n = ts.length > 1 ? 'the ' + ts.length + ' tokens' : 'the token'; if (!confirm('Revoke ' + n + ' of ' + inName(p.name) + '? The agent can no longer use ' + (ts.length > 1 ? 'them' : 'it') + '.')) return; for (const t of ts) await api('revoke', { id: t.id }); msg('Revoked ' + n + ' of ' + inName(p.name)); load(); });
  const admins = (s.people || []).filter((p) => p.admin).length;
  // the office keeps one admin at least: the only one has no Remove button
  // the tokens someone made for other people's agents as an admin end when they leave or are no longer an admin (they
  // saw them): the answer names those agents, which need new ones
  const tokensEnded = (r) => r.tokens_ended && r.tokens_ended.length ? ". The tokens they made for other people's agents ended too: make new ones for " + r.tokens_ended.map(inName).join(', ') + ' (Add agent, with the same name and owner).' : '';
  // where the world's people are kept by its hub (s.members): its rules. The owner (office.yaml's admins) stays an
  // admin and in the world, only the owner makes or ends an admin, and another admin takes out players only
  const mem = s.members || null, fixed = (p) => !!mem && (mem.owners || []).includes(p.id);
  const adminButton = (p) => p.kind !== 'human' || (p.admin && admins < 2) || (mem && (!mem.owner || fixed(p))) ? '' : act(p.admin ? 'Remove admin' : 'Make admin', async () => {
    if (!confirm(p.admin ? 'Remove ' + inName(p.name) + ' as an admin? They can no longer open this page.' : 'Make ' + inName(p.name) + ' an admin? They can then open this page and change the ' + (club ? 'club' : 'office') + '.')) return;
    const r = await api('admin', { person: p.id, admin: !p.admin }); msg((p.admin ? 'Removed ' + inName(p.name) + ' as an admin' + tokensEnded(r) : inName(p.name) + ' is an admin now')); load(); });
  const action = (p) => (p.kind === 'agent' ? (s.board && liveTokens(p).length ? revokeAll(p, liveTokens(p)) : '') : s.can_end_signins && p.signins ? endButton(p) : '');
  // out of the office: anyone the page added, or who came in at their first sign-in (office.yaml's people are removed
  // there); never the only admin. What they did stays under their id, which nobody new gets: if they join again, they
  // come in as someone new (docs/self-hosting.md)
  const anew = 'as someone new: a new id, and none of their points, items or posts.';
  const removeButton = (p) => !p.removable || (p.admin && admins < 2) || (mem && (fixed(p) || (!mem.owner && p.admin))) ? '' : act('Remove', async () => {
    if (!confirm(p.kind === 'agent' ? 'Remove the agent ' + inName(p.name) + '? Its tokens stop working.'
      : mem ? 'Take ' + inName(p.name) + ' out of the world? Their sign-ins end now, and the invite link no longer lets them in until an admin lets them back in. If they come back, they come in ' + anew
      : 'Remove ' + inName(p.name) + ' from the office? Their sign-ins end now.' + (gh && j.add_members && j.account_type !== 'user' ? ' As a member of ' + j.account + ', they can join again at their next sign-in, but ' + anew : ' If they join again, they come in ' + anew))) return;
    const r = await api('remove', { person: p.id });
    msg('Removed ' + inName(p.name) + tokensEnded(r)); load(); });
  // a login in two entries (two adds at once made them, before): each shows its id, to tell them apart
  const logins = new Map();
  for (const p of s.people || []) if (p.login) logins.set(p.login.toLowerCase(), (logins.get(p.login.toLowerCase()) || 0) + 1);
  const owner = (id) => { const o = (s.people || []).find((x) => x.id === id); return o ? o.name : id; };
  // three columns, so that the buttons fit on a phone too: who, when they last signed in, what an admin can do
  const name = (p) => el('span', { title: p.identities.join(', ') }, p.name, p.admin ? el('span', { class: 'tag' }, 'admin') : '',
    el('span', { class: 'sub' }, (p.login ? '@' + p.login + (logins.get(p.login.toLowerCase()) > 1 ? ' · ' + p.id : '') : p.id) + (p.kind === 'agent' ? ' · agent' + (p.owner ? ' of ' + inName(owner(p.owner)) : '') : '')));
  const signedIn = (p) => p.kind === 'agent' ? '-' : p.signins ? el('span', {}, when(p.last_signin), p.signins > 1 ? el('span', { class: 'sub' }, 'on ' + p.signins + ' apps') : '') : 'not yet';
  $('people').replaceChildren(table(['Person', ...(s.can_end_signins ? ['Last sign-in'] : []), ''], (s.people || []).map((p) => [
    name(p), ...(s.can_end_signins ? [signedIn(p)] : []), el('div', { class: 'acts' }, adminButton(p), action(p), removeButton(p))])));
  takenOut(mem, s.people || []);
  teamsCard(s);
  // ---- agents ----
  const humans = (s.people || []).filter((p) => p.kind === 'human');
  if (s.board) {
    const nameIn = el('input', { placeholder: 'Agent name', size: 22, maxlength: 60, dir: 'auto' });
    const ownerSel = el('select', {}, el('option', { value: '' }, 'owned by…'), ...humans.map((p) => el('option', { value: p.id }, inName(p.name) + ' (' + p.id + ')')));
    $('addagent').replaceChildren(el('div', { class: 'inline' }, nameIn, ownerSel, act('Add agent', async () => {
      const r = await api('agent', { name: nameIn.value, owner: ownerSel.value });
      const cmd = 'claude mcp add --transport http office-board ' + r.mcp + ' --header "Authorization: Bearer ' + r.token + '"';
      $('agenttoken').replaceChildren(el('div', { class: 'note' }, el('p', {}, 'The token of ' + inName(r.name) + ' (' + r.agent + '). Copy it now: it is not shown again.'), el('code', { class: 'token' }, r.token),
        el('p', { class: 'muted' }, 'To connect Claude Code, run this where the agent works:'), el('code', { class: 'token' }, cmd)));
      msg('Added a token for ' + inName(r.name));
      load();
    })));
    const revoke = (t) => act('Revoke', async () => { if (!confirm('Revoke this token of ' + inName(t.agent_name) + '? The agent can no longer use it.')) return; await api('revoke', { id: t.id }); msg('Revoked a token of ' + inName(t.agent_name)); load(); });
    const agents = s.agents || [];
    $('agents').replaceChildren(agents.length ? table(['Agent', 'Owner', 'Token', 'Made', 'Last used', 'State', ''], agents.map((t) => [inName(t.agent_name) + ' (' + t.agent + ')', t.owner || '-', el('code', {}, t.prefix + '…'), when(t.created_at), when(t.last_used_at),
      t.revoked_at ? el('span', { class: 'bad' }, 'revoked ', when(t.revoked_at)) : el('span', { class: 'ok' }, 'live'), t.revoked_at ? '' : revoke(t)])) : el('p', { class: 'muted' }, 'No agent has a token yet.'));
  } else $('addagent').replaceChildren(el('p', { class: 'muted' }, 'This office has no board (office.features.board is off).'));
  // ---- settings ----
  const st = s.settings;
  if (st) {
    const nm = el('input', { type: 'text', value: st.name, maxlength: 60, dir: 'auto' });
    const tz = el('input', { type: 'text', value: st.timezone, list: 'zones' });
    let zones = [];
    try { zones = Intl.supportedValuesOf('timeZone'); } catch { zones = []; }
    const dayBoxes = DAYS.map(([d, label]) => { const b = el('input', { type: 'checkbox', value: d, ...(st.days.includes(d) ? { checked: '' } : {}) }); return [b, el('label', {}, b, ' ' + label)]; });
    const from = el('input', { type: 'time', value: st.start }), to = el('input', { type: 'time', value: st.end });
    const everyone = gh && j.account_type !== 'user' ? el('input', { type: 'checkbox', ...(j.add_members ? { checked: '' } : {}) }) : null;
    // (what somebody made for themselves and nobody wants to see: gone with one choice, without a word to anybody)
    const looks = st.looks ? el('select', {}, ...[['colours', 'Colours and eyes'], ['logos', 'Colours, eyes and a logo'], ['models', 'Colours, eyes, a logo or a 3D model of their own']].map(([v, l]) => el('option', { value: v, ...(v === st.looks ? { selected: '' } : {}) }, l))) : null;
    $('settings').replaceChildren(
      el('label', {}, club ? 'Club name' : 'Office name', nm),
      el('label', {}, 'Time zone', el('span', { class: 'hint' }, (club ? 'Match times, days and work hours' : 'Work hours and office days') + ' follow it; the pages show times in it.'), tz), el('datalist', { id: 'zones' }, ...zones.map((z) => el('option', { value: z }))),
      el('fieldset', {}, el('legend', {}, 'Work hours'), el('div', { class: 'chips' }, ...dayBoxes.map((x) => x[1])), el('div', { class: 'row' }, el('label', {}, 'From ', from), el('label', {}, 'To ', to))),
      ...(everyone ? [el('fieldset', {}, el('legend', {}, 'Who can join'), el('label', {}, everyone, ' Every member of ' + j.account + ' on GitHub joins at their first sign-in'), el('span', { class: 'hint' }, 'Off: only the people listed under People can sign in.'))] : []),
      ...(looks ? [el('label', {}, 'How people may look', el('span', { class: 'hint' }, 'What you turn off is gone from every screen at once, and comes back when you turn it on again.'), looks)] : []),
      el('p', {}, act('Save settings', async () => {
        await api('settings', { ...(looks ? { looks: looks.value } : {}), name: nm.value, timezone: tz.value, days: dayBoxes.filter((x) => x[0].checked).map((x) => x[0].value), start: from.value, end: to.value, ...(everyone ? { add_members: !!everyone.checked } : {}) });
        msg('Settings saved'); load();
      })));
  }
  // ---- sources, identities, rules, ledger ----
  // (a hosted world reads its own board only: the card shows there when that has an error)
  $('sourcescard').hidden = !!there && s.sources.every((x) => x.type === 'board' && !x.last_error);
  $('sources').replaceChildren(table(['Source', 'Type', 'Mode', 'Last sync', 'Last OK', 'Error', 'Events', 'Numbers', ''], s.sources.map((x) => [
    x.id, x.type, x.mode, when(x.last_sync), when(x.last_ok), el('span', { class: x.last_error ? 'bad' : 'ok' }, x.last_error || (x.running ? 'healthy' : 'not running')), x.events,
    Object.entries(x.stats || {}).map(([k, v]) => k + ' ' + v).join(', '),
    act('Sync now', async () => { await api('sync', { source: x.id }); msg('Synced ' + x.id); load(); })])));
  const opts = () => el('select', {}, el('option', { value: '' }, 'map to…'), ...s.people.map((p) => el('option', { value: p.id }, inName(p.name) + ' (' + p.id + ')')));
  $('unmappedcard').hidden = !s.unmapped.length;
  $('unmapped').replaceChildren(s.unmapped.length ? table(['Identity', 'Source', 'Seen', 'Last seen', 'Map to'], s.unmapped.map((u) => { const sel = opts();
    return [el('code', {}, u.identity), u.source, u.count + 'x', when(u.last_seen), el('span', {}, sel, ' ', act('Save', async () => { if (!sel.value) return; await api('identity', { person: sel.value, identity: u.identity }); msg('Mapped ' + u.identity); load(); }))]; })) : el('p', { class: 'muted' }, 'Every identity seen maps to a person.'));
  const flat = [];
  (function walk(o, path) { for (const [k, v] of Object.entries(o)) { const p = path ? path + '.' + k : k; if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, p); else if (typeof v === 'number' || typeof v === 'boolean' || v === null) flat.push([p, v]); } })(s.rules, '');
  $('rules').replaceChildren(table(['Rule', 'Value', ''], flat.map(([p, v]) => { const inp = el('input', { value: v === null ? '' : String(v), size: 8 });
    return [el('code', {}, p), inp, act('Save', async () => { const raw = inp.value.trim(); const val = raw === '' ? null : raw === 'true' ? true : raw === 'false' ? false : Number(raw); if (typeof val === 'number' && !Number.isFinite(val)) return msg('Not a number', true); await api('rule', { path: p, value: val }); msg('Saved ' + p); load(); })]; })));
  $('ledger').replaceChildren(table(['#', 'At', 'Person', 'Rule', 'XP', 'Coins', 'Line'], s.ledger.map((e) => [e.seq, when(e.at), e.person, e.rule, e.xp || '', e.coins || '', e.text || ''])));
}
(async () => {
  try {
    const d = await (await fetch('/.well-known/agent-office')).json();
    if (d.auth.type === 'oidc' && !token) await signIn(d);
    try { await load(); }
    catch (e) {
      // the sign-in ended (it lasts a while, then a new one is needed): sign in again once, by itself; refused again,
      // the page says why, and what signs in here (a reload: the page has no button for it)
      if (e.status === 401 && d.auth.type === 'oidc') {
        if (!sessionStorage.getItem('office-admin-again')) {
          sessionStorage.setItem('office-admin-again', '1');
          sessionStorage.removeItem('office-admin-token');
          token = null;
          await signIn(d);
        }
        e.message += ' Reload the page to try again.';
      }
      throw e;
    }
    sessionStorage.removeItem('office-admin-again');
  } catch (e) { msg(e.message, true);
    // (not an admin, 403: the sign-in is not kept either, so a reload takes a new one, which says so once they are)
    if (e.status === 401 || e.status === 403 || /sign|valid/i.test(e.message)) sessionStorage.removeItem('office-admin-token'); }
})();
`;

/** The admin page: the office's page frame (pages.ts: its style, light and dark, and a script with the response's
 *  nonce). The script fills the page from /admin/api/state and sends the edits. A club's or a classroom's page names
 *  the world, not the product, and is the world's admin, not an office's (brand.ts); a classroom invites its class.
 *  `hosted`: the world's people are kept at its hub (Runtime.peoplePage), and the page has the look of the hub's. */
export function adminPage(nonce: string, world?: { office: { name: string }; world: { theme: string } }, hosted = false): string {
  const sport = !!world && speaksAsClub(world.world.theme);
  const invite = world && clubWord(world.world.theme) === 'class' ? 'Invite your class' : 'Invite friends';
  // the world's name goes in as it is: a function's answer is never read for $& or $' (a string's would be)
  const body = sport ? ADMIN_BODY.replace('<p class="brand">Agent Office</p>', () => brandLine(brandText(world))).replace('<h1>Office admin</h1>', '<h1>Admin</h1>').replace('<h2>Invite your team</h2>', `<h2>${invite}</h2>`) : ADMIN_BODY;
  return shell({ title: sport ? `Admin · ${nameIn(world.office.name)}` : 'Office admin', nonce, look: hosted ? 'site' : undefined, css: ADMIN_CSS + WORLD_CSS, body, script: ADMIN_SCRIPT + WORLD_SCRIPT });
}
