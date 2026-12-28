// A small browser for the onboarding tests: fetch with a cookie jar (per origin, Path-aware, Max-Age=0 deletes),
// redirects followed by hand, forms read as a browser would send them, and every answer kept (to check that no
// secret ever reaches one). `hosts` sends a public address (https://office.example.test) to a local server.

export interface Res { status: number; url: string; location: string | null; body: string; headers: Headers }
type Form = Record<string, string | string[]> | URLSearchParams;
interface Opts { method?: string; form?: Form; headers?: Record<string, string> }

export class Browser {
  /** by origin, then by name and path: a browser keeps two cookies of one name on two paths */
  private jar = new Map<string, Map<string, { name: string; value: string; path: string }>>();
  /** Every answer: status, headers and body (not the request's address, which may carry a code on purpose). */
  seen: string[] = [];
  /** Every answer of every browser in this test file. */
  static answers: string[] = [];
  /** origin → the local origin that answers for it */
  hosts = new Map<string, string>();

  /** A cookie's value; with `path`, the one on that path. */
  cookie(url: string, name: string, path?: string): string | undefined { return [...(this.jar.get(new URL(url).origin)?.values() || [])].find((c) => c.name === name && (path === undefined || c.path === path))?.value; }

  async req(url: string, o: Opts = {}): Promise<Res> {
    const u = new URL(url);
    const headers: Record<string, string> = { ...(o.headers || {}) };
    const jar = this.jar.get(u.origin);
    if (jar) {
      const send = [...jar.values()].filter((c) => u.pathname === c.path || u.pathname.startsWith(c.path.endsWith('/') ? c.path : c.path + '/')).map((c) => `${c.name}=${c.value}`);
      if (send.length) headers.cookie = send.join('; ');
    }
    let body: string | undefined;
    if (o.form) {
      const f = o.form instanceof URLSearchParams ? o.form : new URLSearchParams();
      if (!(o.form instanceof URLSearchParams)) for (const [k, v] of Object.entries(o.form)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
      body = f.toString();
      headers['content-type'] = 'application/x-www-form-urlencoded';
    }
    const local = this.hosts.get(u.origin);
    const res = await fetch(local ? local + u.pathname + u.search : url, { method: o.method || (body ? 'POST' : 'GET'), headers, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(';').map((x) => x.trim());
      const i = pair.indexOf('=');
      const name = pair.slice(0, i), value = pair.slice(i + 1);
      const path = attrs.find((a) => /^path=/i.test(a))?.slice(5) || '/';
      const gone = attrs.some((a) => /^max-age=0$/i.test(a));
      const m = this.jar.get(u.origin) || new Map();
      const key = `${name} ${path}`;
      if (gone) m.delete(key); else m.set(key, { name, value, path });
      this.jar.set(u.origin, m);
    }
    const text = await res.text();
    const seen = `${res.status}\n${[...res.headers].map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${text}`;
    this.seen.push(seen);
    Browser.answers.push(seen);
    return { status: res.status, url, location: res.headers.get('location'), body: text, headers: res.headers };
  }

  /** Follows redirects (going on with GET) until an answer that is not one, or until `stop` says so for the next
   * address (that redirect is then the answer). */
  async follow(url: string, o: Opts = {}, stop?: (next: string) => boolean): Promise<{ res: Res; trail: string[] }> {
    const trail = [url];
    let res = await this.req(url, o);
    for (let i = 0; i < 15 && res.status >= 300 && res.status < 400 && res.location; i++) {
      const next = new URL(res.location, res.url).toString();
      if (stop?.(next)) break;
      trail.push(next);
      res = await this.req(next);
    }
    return { res, trail };
  }
}

/** The value of a page's hidden csrf field. */
export function csrfOf(html: string): string {
  const m = /name="csrf" value="([^"]+)"/.exec(html);
  if (!m) throw new Error('no csrf field on the page');
  return unesc(m[1]);
}
export const unesc = (s: string): string => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function attrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of s.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:="([^"]*)")?/g)) out[m[1].toLowerCase()] = m[2] === undefined ? '' : unesc(m[2]);
  return out;
}

/** The form that posts to `action`: its address and the fields a browser sends as the page shows them (hidden and
 * text values, checked boxes, selected options). */
export function formOf(html: string, action: string | RegExp): { action: string; fields: URLSearchParams } {
  const tag = [...html.matchAll(/<form\b([^>]*)>/g)].find((m) => { const to = attrs(m[1]).action || ''; return typeof action === 'string' ? to === action : action.test(to); });
  if (!tag) throw new Error(`no form posting to ${action}`);
  const start = tag.index! + tag[0].length, inner = html.slice(start, html.indexOf('</form>', start));
  const f = new URLSearchParams();
  for (const m of inner.matchAll(/<input\b([^>]*)>|<select\b([^>]*)>([\s\S]*?)<\/select>/g)) {
    if (m[1] !== undefined) {
      const a = attrs(m[1]), type = (a.type || 'text').toLowerCase();
      if (!a.name || ((type === 'checkbox' || type === 'radio') && !('checked' in a))) continue;
      f.append(a.name, a.value ?? (type === 'checkbox' ? 'on' : ''));
    } else {
      const a = attrs(m[2]);
      const opts = [...m[3].matchAll(/<option\b([^>]*)>/g)].map((x) => attrs(x[1]));
      const sel = opts.find((x) => 'selected' in x) || opts[0];
      if (a.name && sel) f.append(a.name, sel.value ?? '');
    }
  }
  return { action: attrs(tag[1]).action, fields: f };
}
