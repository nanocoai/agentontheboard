// The admin page (/admin, admins only): sources and their health, the identity map with identities seen in sources
// that map to nobody, rule values and recent ledger entries. Edits go to the overrides file next to office.yaml
// (office.overrides.yaml), never into office.yaml itself. Plain HTML and a little script, no framework.
import type { Office } from './office.ts';
import type { Viewer } from './types.ts';
import { merge, type Overrides } from './config.ts';
import { SERVER_VERSION } from './config.ts';

export function adminState(o: Office, viewer: Viewer): Record<string, unknown> {
  const sources = o.cfg.sources.map((s) => {
    const st = o.store.sourceState(s.id);
    return { id: s.id, type: s.type, mode: s.mode || (o.connectors.get(s.id)?.push ? 'push' : 'live'), enabled: s.enabled !== false, running: o.connectors.has(s.id), ...st, stats: o.store.kv(`stats:${s.id}`, {}) };
  });
  const people = o.cfg.people.map((p) => ({ id: p.id, name: p.name, kind: p.kind, owner: p.owner ?? null, player: o.ids.isPlayer(p.id), identities: o.ids.identitiesOf(p.id) }));
  const unmapped = o.store.identitiesSeen().filter((x) => !o.ids.resolve(x.identity)).slice(0, 200);
  const ledger = o.store.ledgerRecent(100).map((e) => {
    const readable = !e.source || o.canRead(viewer, e.source, e.scope);
    return { seq: e.seq, at: e.at, person: e.person, rule: e.rule, kind: e.kind, xp: e.xp, coins: e.coins, text: readable ? e.text : '(private)', source: e.source };
  });
  return {
    server: { version: SERVER_VERSION, office: o.cfg.office.name, config: o.cfg.path.split('/').slice(-1)[0], overrides: o.cfg.overridesPath.split('/').slice(-1)[0], cursor: o.cursor() },
    sources, people, unmapped, rules: o.cfg.rules, overrides: o.overrides(), ledger,
  };
}

/** Applies one admin edit. Returns an error message or null. */
export function adminEdit(o: Office, action: string, body: Record<string, unknown>): string | null {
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
    const patch: Record<string, unknown> = {};
    let node = patch;
    path.forEach((p, i) => { if (i === path.length - 1) node[p] = value; else { node[p] = {}; node = node[p] as Record<string, unknown>; } });
    ov.rules = merge(ov.rules || {}, patch);
  } else return 'unknown edit';
  try { o.saveOverrides(ov); } catch (e) { return (e instanceof Error ? e.message : String(e)).split('\n').slice(0, 3).join(' '); }
  return null;
}

export const ADMIN_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Office admin</title>
<style>
body{font:14px/1.45 system-ui,sans-serif;margin:0;background:#f6f7f9;color:#1d232b}
header{background:#1d232b;color:#fff;padding:12px 20px;display:flex;gap:16px;align-items:center}
header h1{font-size:17px;margin:0;font-weight:600}
main{padding:16px 20px;max-width:1200px}
section{background:#fff;border:1px solid #dde1e6;border-radius:8px;padding:12px 16px;margin:0 0 16px}
h2{font-size:15px;margin:0 0 8px}
table{border-collapse:collapse;width:100%}
th,td{text-align:left;padding:4px 8px;border-bottom:1px solid #eef0f2;vertical-align:top;font-size:13px}
th{color:#5b6570;font-weight:600}
.ok{color:#18794e}.bad{color:#c4320a}.muted{color:#6b7580}
input,select,button{font:inherit;padding:3px 6px}
button{cursor:pointer}
code{font-size:12px;background:#f0f2f4;padding:1px 4px;border-radius:3px}
#msg{min-height:20px}
</style></head>
<body><header><h1>Office admin</h1><span id="who" class="muted"></span></header>
<main><div id="msg"></div>
<section><h2>Sources</h2><div id="sources"></div></section>
<section><h2>Identities seen in sources that map to nobody</h2><p class="muted">Pick the person; the mapping is saved to the overrides file and old events pay again where the rules allow.</p><div id="unmapped"></div></section>
<section><h2>People and identities</h2><div id="people"></div></section>
<section><h2>Rule values</h2><p class="muted">Change a number and press Save. Saved to the overrides file.</p><div id="rules"></div></section>
<section><h2>Recent ledger entries</h2><div id="ledger"></div></section>
</main>
<script>
const $ = (id) => document.getElementById(id);
function el(tag, attrs, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (v !== undefined && v !== null) e.setAttribute(k, v); } for (const k of kids) e.append(k instanceof Node ? k : document.createTextNode(k == null ? '' : String(k))); return e; }
function table(cols, rows) { return el('table', {}, el('tr', {}, ...cols.map((c) => el('th', {}, c))), ...rows.map((r) => el('tr', {}, ...r.map((c) => el('td', {}, c))))); }
let token = sessionStorage.getItem('office-admin-token');
async function api(path, body) {
  const res = await fetch('/admin/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || ('HTTP ' + res.status));
  return j;
}
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
// the sign-in answer must carry the state this tab sent, once, within 10 minutes (no login CSRF, no replays)
const STATE_MS = 10 * 60 * 1000;
async function signIn(d) {
  const conf = await (await fetch(d.auth.issuer.replace(/\\/+$/, '') + '/.well-known/openid-configuration')).json();
  const q = new URLSearchParams(location.search), redirect = location.origin + '/admin';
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
    if (!token) throw new Error('sign-in failed');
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
function msg(text, bad) { $('msg').replaceChildren(el('p', { class: bad ? 'bad' : 'ok' }, text)); }
async function load() {
  const s = await api('state');
  $('who').textContent = s.server.office + ' · server ' + s.server.version + ' · config ' + s.server.config + ' · edits go to ' + s.server.overrides;
  $('sources').replaceChildren(table(['Source', 'Type', 'Mode', 'Last sync', 'Last OK', 'Error', 'Events', 'Numbers', ''], s.sources.map((x) => [
    x.id, x.type, x.mode, x.last_sync || '-', x.last_ok || '-', el('span', { class: x.last_error ? 'bad' : 'ok' }, x.last_error || (x.running ? 'healthy' : 'not running')), x.events,
    Object.entries(x.stats || {}).map(([k, v]) => k + ' ' + v).join(', '),
    el('button', { on: { click: async () => { try { await api('sync', { source: x.id }); msg('Synced ' + x.id); load(); } catch (e) { msg(e.message, true); } } } }, 'Sync now')])));
  const opts = () => el('select', {}, el('option', { value: '' }, 'map to…'), ...s.people.map((p) => el('option', { value: p.id }, p.name + ' (' + p.id + ')')));
  $('unmapped').replaceChildren(s.unmapped.length ? table(['Identity', 'Source', 'Seen', 'Last seen', 'Map to'], s.unmapped.map((u) => { const sel = opts();
    return [el('code', {}, u.identity), u.source, u.count + 'x', u.last_seen, el('span', {}, sel, ' ', el('button', { on: { click: async () => { if (!sel.value) return; try { await api('identity', { person: sel.value, identity: u.identity }); msg('Mapped ' + u.identity); load(); } catch (e) { msg(e.message, true); } } } }, 'Save'))]; })) : el('p', { class: 'muted' }, 'Every identity seen maps to a person.'));
  $('people').replaceChildren(table(['Person', 'Kind', 'Player', 'Identities'], s.people.map((p) => [p.name + ' (' + p.id + ')', p.kind + (p.owner ? ' of ' + p.owner : ''), p.player ? 'yes' : 'no', p.identities.join(', ')])));
  const flat = [];
  (function walk(o, path) { for (const [k, v] of Object.entries(o)) { const p = path ? path + '.' + k : k; if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, p); else if (typeof v === 'number' || typeof v === 'boolean' || v === null) flat.push([p, v]); } })(s.rules, '');
  $('rules').replaceChildren(table(['Rule', 'Value', ''], flat.map(([p, v]) => { const inp = el('input', { value: v === null ? '' : String(v), size: 8 });
    return [el('code', {}, p), inp, el('button', { on: { click: async () => { const raw = inp.value.trim(); const val = raw === '' ? null : raw === 'true' ? true : raw === 'false' ? false : Number(raw); if (typeof val === 'number' && !Number.isFinite(val)) return msg('Not a number', true); try { await api('rule', { path: p, value: val }); msg('Saved ' + p); load(); } catch (e) { msg(e.message, true); } } } }, 'Save')]; })));
  $('ledger').replaceChildren(table(['#', 'At', 'Person', 'Rule', 'XP', 'Coins', 'Line'], s.ledger.map((e) => [e.seq, e.at, e.person, e.rule, e.xp || '', e.coins || '', e.text || ''])));
}
(async () => {
  try {
    const d = await (await fetch('/.well-known/agent-office')).json();
    if (d.auth.type === 'oidc' && !token) await signIn(d);
    await load();
  } catch (e) { msg(e.message, true); if (/sign|401|valid/i.test(e.message)) { sessionStorage.removeItem('office-admin-token'); } }
})();
</script></body></html>`;
