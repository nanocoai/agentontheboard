// The setup's check of its own public address. While the office waits for its setup, it asks its public address for
// /setup/ping with a token only this server knows. The log then says, next to the setup link, whether the link can
// work yet, and if not, what is missing: a DNS record for the name, an open port, the HTTPS certificate, or the right
// server behind the name. It is OK only when this server saw the check come in (any server can answer 200), and a
// redirect is not followed (GitHub sends people back to the address itself). Only in setup mode, only for a public
// address (not this computer). It stops once the address answers, once a browser has opened the setup, or after an hour.
import { log, netCode, errMsg } from './log.ts';
import { isLoopbackHost } from './web.ts';

export type ReachKind = 'ok' | 'dns' | 'refused' | 'timeout' | 'cert' | 'other' | 'moved' | 'error';
export interface Reached { kind: ReachKind; detail?: string }

/** One check: what answers at base/setup/ping. seen(): how many checks with the token this server has answered so far
 *  (setup.ts counts them). */
export async function reachOnce(base: string, token: string, seen: () => number, timeoutMs = 10_000): Promise<Reached> {
  try {
    const before = seen();
    const res = await fetch(`${base}/setup/ping?t=${encodeURIComponent(token)}`, { redirect: 'manual', headers: { 'user-agent': 'agent-office-setup-check' }, signal: AbortSignal.timeout(timeoutMs) });
    await res.body?.cancel().catch(() => {});
    if (res.status === 200 && seen() > before) return { kind: 'ok' };
    const to = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!to) return { kind: 'other', detail: `HTTP ${res.status}` };
    // where it sends the check to, without the query (it holds the token)
    let where = to.split(/[?#]/)[0];
    try { const u = new URL(to, base); where = u.origin + u.pathname; } catch { /* as it came */ }
    return { kind: 'moved', detail: where.slice(0, 300) };
  } catch (e) {
    const c = netCode(e);
    if (c === 'ENOTFOUND' || c === 'EAI_AGAIN' || c === 'EAI_NONAME') return { kind: 'dns' };
    if (['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_SOCKET'].includes(c)) return { kind: 'refused', detail: c };
    if (c === 'TIMEOUT' || c === 'ETIMEDOUT' || c === 'UND_ERR_CONNECT_TIMEOUT' || c === 'UND_ERR_HEADERS_TIMEOUT') return { kind: 'timeout' };
    if (/CERT|SSL|TLS|EPROTO|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(c)) return { kind: 'cert', detail: c };
    return { kind: 'error', detail: c || errMsg(e) };
  }
}

/** What the log says about a check: what happened, then what to do. */
export function reachAdvice(base: string, r: Reached): string {
  let host = base;
  try { host = new URL(base).hostname; } catch { /* kept */ }
  const ignore = ' (If the setup link opens in your browser anyway, ignore this: some networks do not let a server reach its own public address.)';
  switch (r.kind) {
    case 'ok': return `setup: checked: ${base} reaches this server, so the setup link can work`;
    case 'dns': return `setup: ${host} has no DNS record yet, so the setup link cannot work yet. At your DNS provider, point ${host} to this server's public IP address (an A record). A new record can take some minutes to work.${ignore}`;
    case 'refused': return `setup: nothing answers at ${base}. Check that the proxy in front of the office (Caddy) runs, and that the server's firewall lets in ports 80 and 443.${ignore}`;
    case 'timeout': return `setup: ${base} did not answer in time. Check that ${host} points to this server, and that the firewall (and your cloud's security group) lets in ports 80 and 443.${ignore}`;
    case 'cert': return `setup: the HTTPS certificate for ${host} is not ready (${r.detail}). The proxy (Caddy, or your platform) gets one by itself once ${host} points to it and ports 80 and 443 are open. With Docker Compose, "docker compose logs caddy" says why it has none yet.${ignore}`;
    case 'other': return `setup: ${base} answers (${r.detail}), but it is not this office server. Check that ${host} points to this server, and that OFFICE_PUBLIC_URL is the address your team will use.${ignore}`;
    case 'moved': return `setup: ${base} redirects to ${r.detail}. GitHub sends people back to OFFICE_PUBLIC_URL itself, so set it to the address your team will use (often the one it redirects to) and restart the server.${ignore}`;
    default: return `setup: could not check ${base}: ${r.detail}.${ignore}`;
  }
}

/** Checks base now and then until it answers. A problem is logged from the third check on (about a minute: the proxy
 *  may still be getting its certificate), and again only when it changes. Returns stop(). */
export function watchReach(o: { base: string; token: string; seen: () => number; stopWhen: () => boolean; delays?: number[]; check?: (base: string, token: string, seen: () => number) => Promise<Reached> }): () => void {
  let host = '';
  try { host = new URL(o.base).hostname; } catch { /* not checked */ }
  // this computer (localhost, and names under .localhost): nothing to check
  if (!host || isLoopbackHost(host) || host.endsWith('.localhost')) return () => {};
  const delays = o.delays || [10, 30, 60, 120, 300, 600, 900, 1200].map((s) => s * 1000);
  const check = o.check || reachOnce;
  let i = 0, said = '', timer: NodeJS.Timeout | null = null, stopped = false;
  const next = (): void => {
    if (stopped || i >= delays.length) return;
    timer = setTimeout(async () => {
      if (stopped || o.stopWhen()) return;
      const r = await check(o.base, o.token, o.seen);
      if (stopped || o.stopWhen()) return;
      if (r.kind === 'ok') { log.info(reachAdvice(o.base, r)); return; }
      if (i >= 2 && r.kind !== said) { said = r.kind; log.warn(reachAdvice(o.base, r)); }
      i++;
      next();
    }, i === 0 ? delays[0] : delays[i] - delays[i - 1]);
    timer.unref();
  };
  next();
  return () => { stopped = true; if (timer) clearTimeout(timer); };
}
