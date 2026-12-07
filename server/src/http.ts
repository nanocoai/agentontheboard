// HTTP routes (spec/docs/transport.md) on node:http: discovery, feed, actions, live socket, packs, webhooks,
// health and the admin page.
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { createReadStream } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Office } from './office.ts';
import { Auth, AuthError } from './auth.ts';
import { Actions } from './actions.ts';
import { LiveHub } from './live.ts';
import { snapshot, delta, etag, type FeedCtx } from './feed.ts';
import { packFile } from './packs.ts';
import { adminState, adminEdit, ADMIN_HTML } from './admin.ts';
import { SPEC, SERVER_VERSION } from './config.ts';
import { WebhookConnector } from './connectors/webhook.ts';
import { WindowLimiter } from './limits.ts';
import type { Viewer } from './types.ts';
import { log, errMsg } from './log.ts';

const MAX_BODY = 1 << 20;

export interface OfficeServer { server: Server; office: Office; live: LiveHub; url: string; close(): Promise<void> }

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let n = 0;
    req.on('data', (c: Buffer) => { n += c.length; if (n > MAX_BODY) { reject(new HttpError(413, 'body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
class HttpError extends Error { status: number; constructor(s: number, m: string) { super(m); this.status = s; } }

/** The server's own URL: server.public_url, else from the request (X-Forwarded-* only when trust_proxy is on). */
export function baseUrl(o: Office, req: IncomingMessage): string {
  if (o.cfg.server.public_url) return o.cfg.server.public_url.replace(/\/+$/, '');
  const proto = o.cfg.server.trust_proxy && typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'].split(',')[0].trim() : 'http';
  const host = (o.cfg.server.trust_proxy && typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : req.headers.host) || 'localhost';
  return `${proto}://${host}`;
}

export function discovery(o: Office, base: string): Record<string, unknown> {
  const a = o.cfg.auth;
  const auth: Record<string, unknown> = { type: a.type };
  if (a.type === 'oidc') {
    auth.issuer = a.issuer;
    if (a.client_id) auth.client_id = a.client_id;
    auth.scopes = a.scopes || ['openid', 'email', 'profile', 'offline_access'];
    if (a.audience) auth.audience = a.audience;
    if (a.redirect_uris) auth.redirect_uris = a.redirect_uris;
    if (typeof a.device_grant === 'boolean') auth.device_grant = a.device_grant;
    // which token clients send (spec/docs/auth.md: "the server's config says which"); the admin page reads it too
    if (a.token) auth.token = a.token;
  }
  const ws = base.replace(/^http/, 'ws');
  return {
    spec_versions: [SPEC],
    server: { name: 'agent-office-server', version: SERVER_VERSION },
    office: { name: o.cfg.office.name, ...(o.cfg.office.theme?.logo_url ? { logo_url: o.cfg.office.theme.logo_url } : {}) },
    auth,
    endpoints: { feed: '/v0/feed', actions: '/v0/actions', live: `${ws}/v0/live`, packs: '/v0/packs' },
  };
}

export function startServer(office: Office, opts: { port?: number; host?: string } = {}): Promise<OfficeServer> {
  const auth = new Auth(office);
  const actions = new Actions(office);
  const live = new LiveHub(office, auth);
  // hits per minute by person, address or webhook source (idle keys are forgotten; at most 10,000 keys)
  const limits = new WindowLimiter();
  const limited = (key: string, max: number): boolean => limits.limited(key, max);

  const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
    const s = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
    res.end(s);
  };
  const cors = (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin;
    const allowed = office.cfg.server.cors_origins || [];
    if (origin && (allowed.includes('*') || allowed.includes(origin))) {
      res.setHeader('access-control-allow-origin', allowed.includes('*') ? '*' : origin);
      res.setHeader('access-control-allow-headers', 'authorization, content-type, if-none-match, x-office-as');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
      res.setHeader('access-control-expose-headers', 'etag');
      res.setHeader('vary', 'origin');
    }
  };
  const viewerOf = (req: IncomingMessage): Promise<Viewer> => auth.viewer(req.headers.authorization, typeof req.headers['x-office-as'] === 'string' ? req.headers['x-office-as'] : null);
  const adminOf = async (req: IncomingMessage): Promise<Viewer> => {
    const a = office.cfg.auth;
    if (a.type === 'none' && a.admin_open) return { person: a.viewer || null, member: true, admin: true };
    const v = await viewerOf(req);
    if (!v.admin) throw new AuthError(v.person ? 403 : 401, 'Admins only.');
    return v;
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url || '/', 'http://x');
    const path = url.pathname, method = req.method || 'GET';
    cors(req, res);
    if (method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    const base = baseUrl(office, req);

    if (path === '/healthz' || path === '/health') {
      const sources = Object.fromEntries(office.cfg.sources.map((s) => { const st = office.store.sourceState(s.id); return [s.id, { ok: !st.last_error, last_ok: st.last_ok }]; }));
      json(res, 200, { ok: true, version: SERVER_VERSION, office: office.cfg.office.id, cursor: office.cursor(), sockets: live.size, sources });
      return;
    }
    if (path === '/.well-known/agent-office' && method === 'GET') {
      // without public_url the URLs come from this request's headers: no cache may keep them for someone else
      json(res, 200, discovery(office, base), office.cfg.server.public_url ? { 'cache-control': 'public, max-age=300' } : {});
      return;
    }

    if (path === '/v0/feed' && method === 'GET') {
      const viewer = await viewerOf(req);
      const ctx: FeedCtx = { office, viewer, base, now: office.now() };
      const since = url.searchParams.get('since');
      if (since) {
        const d = delta(ctx, since);
        if (!d) { res.writeHead(304, { 'cache-control': 'no-store' }); res.end(); return; }
        json(res, 200, d);
        return;
      }
      const tag = etag(ctx);
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, { etag: tag, 'cache-control': 'no-cache' }); res.end(); return; }
      json(res, 200, snapshot(ctx), { etag: tag, 'cache-control': 'no-cache' });
      return;
    }

    if (path === '/v0/actions' && method === 'POST') {
      const viewer = await viewerOf(req);
      if (limited('a:' + (viewer.person || req.socket.remoteAddress), 60)) { json(res, 429, { error: 'rate limited' }, { 'retry-after': '10' }); return; }
      let body: unknown;
      try { body = JSON.parse((await readBody(req)).toString('utf8')); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, 'body is not JSON'); }
      json(res, 200, await actions.apply(viewer, body as never));
      return;
    }

    let m = /^\/v0\/packs\/([^/]+)\/([^/]+)\/(.+)$/.exec(path);
    if (m && method === 'GET') {
      let id: string, version: string, name: string;
      try { [id, version, name] = [m[1], m[2], m[3]].map((x) => decodeURIComponent(x)); } catch { throw new HttpError(400, 'bad percent-encoding in the path'); }
      const f = packFile(office.cfg, id, version, name);
      if (!f) { json(res, 404, { error: 'no such pack file' }); return; }
      if (!f.public) await viewerOf(req).then((v) => { if (!v.member && office.cfg.auth.type !== 'none') throw new AuthError(403, 'members only'); });
      const tag = `"${f.sha256}"`;
      // a members-only pack is cached by the client only: 'public' would let a shared cache (a CDN, a proxy) keep the
      // signed-in answer and hand it to anyone
      const size = f.body ? f.body.length : f.size;
      const headers: Record<string, string | number> = { etag: tag, 'x-content-sha256': f.sha256, 'cache-control': `${f.public ? 'public' : 'private'}, max-age=31536000, immutable`, 'content-type': name.endsWith('.json') ? 'application/json' : 'application/octet-stream' };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, headers); res.end(); return; }
      if (size !== undefined) headers['content-length'] = size;
      res.writeHead(200, headers);
      if (f.body) res.end(f.body); else createReadStream(f.path!).pipe(res);
      return;
    }

    m = /^\/v0\/hooks\/([a-z0-9_-]+)$/.exec(path);
    if (m && method === 'POST') {
      const c = office.connectors.get(m[1]);
      if (!(c instanceof WebhookConnector)) { json(res, 404, { error: 'no such webhook' }); return; }
      if (limited('h:' + m[1], 600)) { json(res, 429, { error: 'rate limited' }, { 'retry-after': '5' }); return; }
      const raw = await readBody(req);
      const header = (k: string): string | undefined => { const v = req.headers[k]; return typeof v === 'string' ? v : undefined; };
      const r = c.receive(raw, { delivery: header('x-office-delivery'), timestamp: header('x-office-timestamp'), signature: header('x-office-signature') });
      if (!r.ok) { json(res, r.status, { ok: false, error: r.error }); return; }
      // the delivery id is recorded in the same transaction as what it brings: a replay is dropped, a failed
      // delivery can be sent again
      const source = m[1];
      const n = office.store.tx(() => office.store.firstDelivery(source, r.delivery, r.until, office.now()) ? office.ingest(source, r.output) : null);
      if (n === null) { json(res, 200, { ok: true, duplicate: true, accepted: 0, new: 0, cursor: office.cursor() }); return; }
      office.store.setSourceState(source, { ok: true, items: 1, events: n });
      json(res, 200, { ok: true, accepted: r.output.events.length, new: n, cursor: office.cursor() });
      return;
    }

    if (path === '/admin' || path === '/admin/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src *; frame-ancestors 'none'", 'x-frame-options': 'DENY' });
      res.end(ADMIN_HTML);
      return;
    }
    m = /^\/admin\/api\/([a-z]+)$/.exec(path);
    if (m) {
      const viewer = await adminOf(req);
      if (m[1] === 'state' && method === 'GET') { json(res, 200, adminState(office, viewer)); return; }
      if (method === 'POST') {
        let body: Record<string, unknown> = {};
        try { body = JSON.parse((await readBody(req)).toString('utf8') || '{}'); } catch { throw new HttpError(400, 'body is not JSON'); }
        if (m[1] === 'sync') {
          const id = typeof body.source === 'string' ? body.source : null;
          if (id) await office.syncSource(id); else await office.syncAll();
          json(res, 200, { ok: true });
          return;
        }
        const err = adminEdit(office, m[1], body);
        if (err) { json(res, 400, { ok: false, error: err }); return; }
        log.info('admin edit', { by: viewer.person, edit: m[1] });
        json(res, 200, { ok: true });
        return;
      }
    }
    json(res, 404, { error: 'not found' });
  };

  const server = createServer((req, res) => {
    handle(req, res).catch((e) => {
      const status = e instanceof AuthError || e instanceof HttpError ? e.status : 500;
      if (status === 500) log.error('request failed', { path: (req.url || '').split('?')[0], error: errMsg(e) });
      if (!res.headersSent) json(res, status, { error: status === 500 ? 'server error' : e.message });
      else res.end();
    });
  });
  server.on('upgrade', (req, socket, head) => {
    const path = new URL(req.url || '/', 'http://x').pathname;
    if (path !== '/v0/live') { socket.destroy(); return; }
    live.upgrade(req, socket, head, baseUrl(office, req));
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port ?? office.cfg.server.port ?? 8080, opts.host ?? office.cfg.server.host ?? '0.0.0.0', () => {
      const a = server.address() as AddressInfo;
      const url = `http://${a.address === '0.0.0.0' || a.address === '::' ? '127.0.0.1' : a.address}:${a.port}`;
      if (!office.cfg.server.public_url) {
        log.warn('server.public_url is not set: discovery builds its URLs from each request (the Host header, or X-Forwarded-Host with trust_proxy) and is sent with no-store; set public_url in production', { trust_proxy: !!office.cfg.server.trust_proxy });
      }
      resolve({
        server, office, live, url,
        close: () => new Promise<void>((r) => { live.close(); server.closeAllConnections(); server.close(() => r()); }),
      });
    });
  });
}
