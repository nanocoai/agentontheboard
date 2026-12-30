// Small HTTP helpers shared by the routes, the setup page, the sign-in endpoints and the invite page: bodies and
// forms with a size cap, cookies, constant-time compares, HTML escaping and the pages' security headers.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { log, errMsg, LogThrottle } from './log.ts';

/** `retry`: after how many seconds another try makes sense (Retry-After). */
export class HttpError extends Error { status: number; retry?: number; constructor(s: number, m: string, retry?: number) { super(m); this.status = s; this.retry = retry; } }

const MB = 1 << 20;
/** How long a body may take: 10 seconds for each megabyte that it may have, so a small one has 10 and a 3D model 40. */
const BODY_MS = 10_000;
/** All bodies together that this process has begun to read and not finished. A hosted world has 128 MB for everything, and
 *  shares them with other worlds. Past this, the body that has been coming for longest ends. */
const COMING_MOST = 48 * MB;
/** Up to here the rest of a body that is too large still comes in (and is dropped), so that who sent it can read why. */
const HEAR_OUT = 64 * MB;
interface Coming { held: Buffer; end(e: HttpError): void }
/** The bodies that are being read now, the oldest first. */
const coming = new Set<Coming>();
/** Anybody can break off a post, as often as they like: that is one line a minute, not one for each. */
const brokeOff = new LogThrottle(60_000);

/** A request's body, at most `max` bytes (413), within `ms` (408: a body that never ends would hold its memory for ever).
 *  `signal` ends it before that. Whatever ends it, what had come is let go at once, and the rest is not kept: the answer
 *  goes out, and then the connection ends if the body still does not. */
export function readBody(req: IncomingMessage, max = MB, o: { ms?: number; signal?: AbortSignal } = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // (nothing said, or not a number: only what comes counts)
    const said = Number(req.headers['content-length']) || 0, room = said > 0 ? Math.min(said, max) : max;
    let n = 0;
    const one: Coming = { held: Buffer.alloc(0), end: (e) => { if (!over()) return; reject(e); letGo(req, e.status === 413 && said > 0 && said <= HEAR_OUT); } };
    const over = (): boolean => {
      if (!coming.delete(one)) return false;
      clearTimeout(timer);
      o.signal?.removeEventListener('abort', late);
      req.off('data', take);
      return true;
    };
    const late = (): void => one.end(new HttpError(408, 'The request took too long to arrive.'));
    const broken = (): void => {
      if (!coming.has(one)) return;
      const more = brokeOff.take();
      if (more) log.info('a request broke off before its body was there', more);
      one.end(new HttpError(400, 'The request broke off.'));
    };
    // one buffer, not a list of what came: a body in a million pieces of one byte is no larger than another. It is as long
    // as the body says it is, and grows only when it says nothing
    const take = (c: Buffer): void => {
      const all = n + c.length;
      if (all > max) { one.end(new HttpError(413, 'body too large')); return; }
      if (all > one.held.length) {
        const more = Buffer.allocUnsafeSlow(Math.max(all, said > 0 ? room : Math.min(room, Math.max(2 * one.held.length, 16 * 1024))));
        one.held.copy(more, 0, 0, n);
        one.held = more;
        makeRoom(one);
      }
      c.copy(one.held, n);
      n = all;
    };
    coming.add(one);
    const timer = setTimeout(late, o.ms ?? BODY_MS * Math.max(1, Math.ceil(room / MB)));
    (timer as { unref?: () => void }).unref?.();
    if (said > max) { one.end(new HttpError(413, 'body too large')); return; }
    if (o.signal?.aborted) { late(); return; }
    // (it may have gone while it waited for its turn)
    if (req.destroyed && !req.readableEnded) { broken(); return; }
    o.signal?.addEventListener('abort', late);
    req.on('data', take);
    req.on('end', () => { if (over()) resolve(one.held.subarray(0, n)); });
    req.on('error', broken);
    req.on('close', broken);
  });
}
/** Ends the bodies that have been coming for longest, never `one` itself, until all together are COMING_MOST at most. */
function makeRoom(one: Coming): void {
  let all = 0;
  for (const x of coming) all += x.held.length;
  for (const x of coming) {
    if (all <= COMING_MOST) return;
    if (x === one) continue;
    all -= x.held.length;
    x.end(new HttpError(408, 'The request took too long to arrive.'));
  }
}
/** The rest of a body that nobody reads any more: it is dropped while the answer goes out. Then the connection ends;
 *  `all`: only after two minutes, because a browser shows an answer only once it has sent its whole post. */
function letGo(req: IncomingMessage, all: boolean): void {
  const t = setTimeout(() => req.destroy(), all ? 120_000 : 1_000);
  (t as { unref?: () => void }).unref?.();
  for (const e of ['end', 'close', 'error']) req.on(e, () => clearTimeout(t));
  req.resume();
}

/** A form post (application/x-www-form-urlencoded), at most `max` bytes. `read`: how its body is read (readBody). */
export async function readForm(req: IncomingMessage, max = 64 * 1024, read: (req: IncomingMessage, max: number) => Promise<Buffer> = readBody): Promise<URLSearchParams> {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/x-www-form-urlencoded') throw new HttpError(415, 'Send a form (application/x-www-form-urlencoded).');
  return new URLSearchParams((await read(req, max)).toString('utf8'));
}

/** How long a reader may take nothing of a file that is sent to them. */
const STILL_MS = 60_000;

/** Sends an answer's body piece by piece, the next one only when the one before was taken: so a file is never whole in the
 *  server's memory, however many ask for it and do not read it. (The system takes a part of each answer before anybody
 *  reads it, on Linux up to a few MB for a connection: that is its own memory, with a limit of its own.) Resolves when all
 *  of it went out, when the reader has gone, or when they took nothing for `ms`: the connection then ends, as it does when
 *  a piece cannot be read (half a file must not look like a whole one). A host whose answers keep what is written until it
 *  is read has its own (Runtime.sendPieces). */
export async function sendPieces(res: ServerResponse, pieces: AsyncIterable<Buffer>, ms = STILL_MS): Promise<void> {
  const until = (event: 'drain' | 'finish'): Promise<void> => new Promise((resolve) => {
    const done = (): void => { clearTimeout(timer); res.off(event, done); res.off('close', done); resolve(); };
    const timer = setTimeout(() => { res.destroy(); done(); }, ms);
    (timer as { unref?: () => void }).unref?.();
    res.on(event, done);
    res.on('close', done);
  });
  try {
    for await (const piece of pieces) {
      // (they may go while a piece is read, and while they should take it: then no other one is read)
      if (res.destroyed) return;
      if (!res.write(piece)) await until('drain');
      if (res.destroyed) return;
    }
    res.end();
    if (!res.writableFinished) await until('finish');
  } catch (e) {
    log.warn('a file was not sent whole', { error: errMsg(e) });
    res.destroy();
  }
}
/** Bytes that are in memory already, in pieces for sendPieces. */
export async function* inPieces(bytes: Buffer, size = 256 * 1024): AsyncGenerator<Buffer> {
  for (let at = 0; at < bytes.length; at += size) yield bytes.subarray(at, at + size);
}

/** Random URL-safe text with `bytes` bytes of randomness. */
export const random = (bytes = 32): string => randomBytes(bytes).toString('base64url');
export const sha256 = (s: string): string => createHash('sha256').update(s).digest('base64url');
export const hmac = (key: string, msg: string): string => createHmac('sha256', key).update(msg).digest('base64url');
/** Compares two secrets in constant time (whatever their lengths: both are hashed first). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
}

export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** A name (a person's, an agent's, the world's) in a page's text, in its own direction (<bdi>), as the apps isolate a
 *  name in a sentence (one-line.ts nameIn): a right-to-left name does not turn the words around it. A page's title and
 *  an attribute take no element: they get the name as nameIn makes it. */
export const nameHtml = (s: unknown): string => `<bdi>${esc(s)}</bdi>`;

export function cookies(req: IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    if (k && !(k in out)) out[k] = part.slice(i + 1).trim();
  }
  return out;
}

/** A cookie of this office. Over https it gets the __Host- prefix: the browser then requires Secure, Path=/ and no
 * Domain, so a site on a sibling subdomain can neither set nor shadow it. Over plain http (an office on this
 * computer) it keeps its plain name on its own path. */
export function hostCookie(base: string, name: string, path: string): { name: string; path: string; secure: boolean } {
  return base.startsWith('https:') ? { name: `__Host-${name}`, path: '/', secure: true } : { name, path, secure: false };
}

/** Adds a cookie: HttpOnly, SameSite=Lax (a top-level return from GitHub still carries it), Secure on https. */
export function setCookie(res: ServerResponse, name: string, value: string, o: { path: string; maxAge: number; secure: boolean }): void {
  const c = `${name}=${value}; Path=${o.path}; Max-Age=${Math.max(0, Math.floor(o.maxAge))}; HttpOnly; SameSite=Lax${o.secure ? '; Secure' : ''}`;
  const had = res.getHeader('set-cookie');
  res.setHeader('set-cookie', [...(Array.isArray(had) ? had : had ? [String(had)] : []), c]);
}

/** How the office finds a caller's address: the settings of office.yaml's server section. */
export interface ProxyTrust {
  /** the office is behind a proxy it trusts, and every call comes through it */
  trust_proxy?: boolean;
  /** the header that proxy sets to the caller's address (one address), such as Fly-Client-IP */
  client_ip_header?: string;
  /** how many proxies in front of the office add an X-Forwarded-For entry (default 1) */
  proxy_hops?: number;
}

/** One address as a proxy writes it (no port), else null: a list, a name or nothing. */
function addressOf(v: string): string | null {
  const a = v.trim().replace(/^\[(.*)\]$/, '$1');
  return isIP(a) ? a : null;
}

let warnedHeader = false;
let warnedCloudflare = false;

/** The caller's address. Without trust_proxy: the connection's. Behind a proxy you trust: the header that proxy sets
 * to the caller's address (client_ip_header), else the X-Forwarded-For entry that the proxy nearest the caller added,
 * proxy_hops entries from the right (default 1: the last). A caller can write its own entries only before those, so
 * it cannot pick another address to get round a rate limit or to use up someone else's. A header that is missing, or
 * holds anything but one address, gives the connection's address: never a value the caller may have written.
 * A call that carries CF-Connecting-IP while client_ip_header is another header gives the connection's address too: a
 * Cloudflare Worker that calls a host outside Cloudflare can set CF-Connecting-IP to any address, and a platform's
 * proxy may copy it into its own header (Railway's edge puts it in X-Real-IP for calls from Cloudflare's network). */
export function clientIp(req: IncomingMessage, p: ProxyTrust | boolean = false): string {
  const peer = req.socket.remoteAddress || 'unknown';
  const t: ProxyTrust = typeof p === 'boolean' ? { trust_proxy: p } : p;
  if (!t.trust_proxy) return peer;
  if (t.client_ip_header) {
    const name = t.client_ip_header.toLowerCase();
    if (name !== 'cf-connecting-ip' && req.headers['cf-connecting-ip'] !== undefined) {
      if (!warnedCloudflare) {
        warnedCloudflare = true;
        log.warn('a call carried CF-Connecting-IP, which its sender can choose, so it counts as the proxy\'s address (all such calls share one limit)', { header: t.client_ip_header });
      }
      return peer;
    }
    const v = req.headers[name];
    const a = typeof v === 'string' ? addressOf(v) : null;
    if (a) return a;
    if (!warnedHeader) {
      warnedHeader = true;
      log.warn('a call came without one address in server.client_ip_header, so it counts as the proxy\'s address: check that the proxy sets this header (and replaces a caller\'s own)', { header: t.client_ip_header });
    }
    return peer;
  }
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd !== 'string') return peer;
  const hops = fwd.split(',').map((h) => h.trim()).filter(Boolean);
  if (!hops.length) return peer;
  return addressOf(hops[Math.max(0, hops.length - Math.max(1, t.proxy_hops || 1))]) || peer;
}

/** Who a caller counts as for rate limits and open sign-ins: an IPv4 address as it is, an IPv6 address by its /64
 * (one network gets a whole /64, so its addresses are one caller), an IPv4 address written as IPv6 as IPv4. */
export function rateKey(ip: string): string {
  const a = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(a);
  if (v4) return v4[1];
  if (!a.includes(':')) return a;
  const [head, tail, more] = a.split('::');
  if (more !== undefined) return a; // two "::": not an address
  const h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const groups = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  if (groups.length < 4) return a;
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

export function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

export const nonce = (): string => randomBytes(18).toString('base64');

/** The pages' Content-Security-Policy: nothing from elsewhere but images, and forms only to here (and GitHub).
 *  `connect`: where a page's script may fetch (the admin page: an OpenID provider, to sign in). */
export function pageCsp(n: string, o: { formAction?: string[]; img?: string[]; connect?: string[] } = {}): string {
  return [
    "default-src 'none'", `style-src 'nonce-${n}'`, `script-src 'nonce-${n}'`, `img-src 'self' data: ${(o.img || []).join(' ')}`.trim(),
    ...(o.connect ? [`connect-src ${o.connect.join(' ')}`] : []),
    `form-action 'self' ${(o.formAction || []).join(' ')}`.trim(), "frame-ancestors 'none'", "base-uri 'none'",
  ].join('; ');
}

/** The pages' referrer policy: no address goes to another site. Not `no-referrer`: with it Chrome puts `Origin: null`
 * on the pages' own form posts, which the same-origin checks must refuse. */
export const REFERRER_POLICY = 'same-origin';

export function sendHtml(res: ServerResponse, status: number, html: string, csp: string, headers: Record<string, string> = {}): void {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': csp,
    'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': REFERRER_POLICY, ...headers,
  });
  res.end(html);
}

export function redirect(res: ServerResponse, to: string, status = 303): void {
  res.writeHead(status, { location: to, 'cache-control': 'no-store', 'referrer-policy': REFERRER_POLICY });
  res.end();
}

/** The origin of a URL ('' when it is not one). */
export function originOf(url: string): string { try { return new URL(url).origin; } catch { return ''; } }

/** A page's connect-src: its own origin, then the origins of `urls`, each once. One that a policy cannot name (not
 * http or https, an IPv6 address) is left out, and so is one with other characters in its host (a URL allows `;` and
 * `,` there): an address read from elsewhere, as a provider's discovery document, then adds nothing else to the
 * policy. */
export function connectTo(urls: Array<string | null | undefined>): string[] {
  const out = ["'self'"];
  for (const u of urls) {
    const o = u ? originOf(u) : '';
    if (/^https?:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/.test(o) && !out.includes(o)) out.push(o);
  }
  return out;
}

/** True for localhost and the names under it (RFC 6761: they are this computer, and browsers treat them so),
 * 127.0.0.0/8 and ::1 (an office on this computer). */
export function isLoopbackHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
  return h === 'localhost' || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.localhost$/.test(h) || h === '::1' || /^127\.\d+\.\d+\.\d+$/.test(h);
}

/** An https or non-local public address is usually behind a proxy (TLS ends there). Without trust_proxy every caller
 * then has the proxy's address: all rate limits share one counter, and a few callers can hold up everyone's sign-in. */
export function proxiedWithoutTrust(publicUrl: string, trustProxy: boolean): boolean {
  if (trustProxy) return false;
  try { const u = new URL(publicUrl); return u.protocol === 'https:' || !isLoopbackHost(u.hostname); } catch { return false; }
}

/** Headers that a proxy adds: a request with any of them came through one. */
const PROXY_HEADERS = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'via'];

/** Whether callers can be told apart by their address. Not behind a proxy the office does not trust, where every caller
 * has the proxy's address: with trust_proxy off, an https or non-local public address, or a request that carries a
 * proxy's headers, means such a proxy. */
export function callersApart(req: IncomingMessage, publicUrl: string | undefined, trustProxy: boolean): boolean {
  if (trustProxy) return true;
  if (publicUrl && proxiedWithoutTrust(publicUrl, false)) return false;
  return !PROXY_HEADERS.some((h) => req.headers[h] !== undefined);
}

/** A time limit for one call: `signal` aborts after `ms`, as AbortSignal.timeout's does (with a TimeoutError), and
 *  done() drops the timer once the call is over. AbortSignal.timeout's timer runs to its end, and on a host where a
 *  pending timer keeps an object in memory (a Durable Object does not hibernate with one) a call that took a second
 *  would hold it there for the whole limit. On Node the timer does not keep the process up, as AbortSignal.timeout's
 *  does not. */
export function deadline(ms: number): { signal: AbortSignal; done(): void } {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
  (t as { unref?: () => void }).unref?.();
  return { signal: c.signal, done: () => clearTimeout(t) };
}
