// A small driver for headless Chrome over its DevTools socket (Node's own WebSocket, no packages), for tests that need
// a real browser: one that puts an Origin header on form posts, keeps cookies by its own rules and holds pages to
// their policies. Chrome gets an empty profile in a temporary folder and reaches no name but loopback.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** Chrome's answer to a script whose page went away before the answer was sent. */
const PAGE_GONE = /target navigated or closed|context was destroyed/i;

/** Chrome's program: CHROME_PATH (or CHROME_BIN, which GitHub's runners set), else the usual places; null if none. */
export function findChrome(): string | null {
  const named = process.env.CHROME_PATH || process.env.CHROME_BIN;
  if (named) return existsSync(named) ? named : null;
  const places = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter((d): d is string => !!d)
      .map((d) => join(d, 'Google', 'Chrome', 'Application', 'chrome.exe')),
    ...(process.env.PATH || '').split(delimiter).filter(Boolean)
      .flatMap((d) => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].map((n) => join(d, n))),
  ];
  return places.find((p) => existsSync(p)) || null;
}

export interface Tab {
  /** Opens an address and waits for its page to load. */
  goto(url: string): Promise<void>;
  /** A script's value in the page (promises awaited). */
  eval<T = unknown>(expression: string): Promise<T>;
  /** Runs a script that takes the page away (a button that sends a form, history.back()): the page may be gone before
   *  its answer is sent, and that is no error here. What comes next is for `until`. */
  leave(expression: string): Promise<void>;
  /** Waits until a script is true in the page, across page loads; `what` names it in the error. */
  until(expression: string, what: string, ms?: number): Promise<void>;
  /** Sets a field's value. */
  fill(selector: string, value: string): Promise<void>;
  /** Clicks an element (a button sends its form, as a person's click does). */
  click(selector: string): Promise<void>;
  /** Chooses files in a file field, as a person does in the browser's chooser. */
  choose(selector: string, files: string[]): Promise<void>;
  /** A DevTools command for this tab (a screenshot, the window's size). */
  cdp(method: string, params?: Record<string, unknown>): Promise<any>;
  /** Waits for the tab's next DevTools event of this name (its domain must be enabled); the event's parameters. */
  next(method: string, ms?: number): Promise<any>;
  /** What went wrong in the pages: console errors (a form or script refused by a policy, too), script exceptions. */
  problems: string[];
  /** What Chrome itself only warned of, a line each: a file chooser that it did not open, for example. */
  warnings: string[];
  /** What the pages' scripts wrote to the console (console.log and the rest), a line each. */
  logs: string[];
}
export interface Chrome { version: string; tab(): Promise<Tab>; close(): Promise<void> }

/** `args`: more of Chrome's switches (the window's size, WebGL's software renderer). */
export async function launch(program: string, o: { args?: string[] } = {}): Promise<Chrome> {
  const profile = mkdtempSync(join(tmpdir(), 'ao-chrome-'));
  const proc = spawn(program, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    // a profile that is thrown away needs no keys of the person at this computer: without these a Mac asks for the keychain
    '--use-mock-keychain', '--password-store=basic',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps', '--disable-extensions',
    '--disable-features=Translate,OptimizationHints,MediaRouter', '--disable-dev-shm-usage',
    // loopback only: no other name resolves
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
    // Linux runners often cannot start Chrome's sandbox; the pages here are the test's own, on loopback
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    ...(o.args || []),
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const kill = (): void => { try { proc.kill('SIGKILL'); } catch { /* gone */ } };
  // a test that is stopped from outside (a time limit, Ctrl+C) takes its Chrome with it: it would run on alone for days
  const stopped = (signal: NodeJS.Signals): void => { kill(); process.kill(process.pid, signal); };
  const SIGNALS: NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  process.once('exit', kill);
  for (const s of SIGNALS) process.once(s, stopped);
  proc.once('exit', () => { process.off('exit', kill); for (const s of SIGNALS) process.off(s, stopped); });
  // what Chrome starts (its crash handler, its updater on a Mac) may live on and holds this pipe: the test would wait for it
  proc.once('exit', () => proc.stderr!.destroy());
  const forget = (): void => { try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome may hold a file a moment longer */ } };
  let ws: WebSocket;
  try {
    const url = await new Promise<string>((ok, no) => {
      let err = '';
      const t = setTimeout(() => no(new Error(`Chrome did not start in 30 s: ${err.slice(0, 400)}`)), 30_000);
      proc.stderr!.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(err); if (m) { clearTimeout(t); ok(m[1]); } });
      proc.once('exit', (c) => { clearTimeout(t); no(new Error(`Chrome stopped (${c}): ${err.slice(0, 400)}`)); });
      proc.once('error', (e) => { clearTimeout(t); no(e); });
    });
    ws = new WebSocket(url);
    await new Promise<void>((ok, no) => { ws.onopen = () => ok(); ws.onerror = () => no(new Error('no DevTools socket')); });
  } catch (e) { kill(); forget(); throw e; }

  let n = 0;
  const waiting = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
  const listeners = new Set<(e: { method: string; params: any; sessionId?: string }) => void>();
  ws.onmessage = (m) => {
    const d = JSON.parse(String(m.data));
    if (d.id === undefined) { for (const l of listeners) l(d); return; }
    const w = waiting.get(d.id);
    waiting.delete(d.id);
    if (d.error) w?.no(new Error(`${d.error.message} ${d.error.data || ''}`.trim())); else w?.ok(d.result);
  };
  ws.onclose = () => { for (const w of waiting.values()) w.no(new Error('the DevTools socket closed')); waiting.clear(); };
  const send = (method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<any> => new Promise((ok, no) => {
    const id = ++n;
    waiting.set(id, { ok, no });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  const tab = async (): Promise<Tab> => {
    const { browserContextId } = await send('Target.createBrowserContext'); // its own cookies
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (method: string, params: Record<string, unknown> = {}): Promise<any> => send(method, params, sessionId);
    const problems: string[] = [];
    const warnings: string[] = [];
    const logs: string[] = [];
    /** the pages this tab has shown (their loaders' ids), and whether the one it shows now has finished loading */
    const pages = new Set<string>();
    let loaded = false;
    listeners.add((e) => {
      if (e.sessionId !== sessionId) return;
      if (e.method === 'Page.frameNavigated' && !e.params.frame.parentId) { pages.add(e.params.frame.loaderId); loaded = false; }
      if (e.method === 'Page.loadEventFired') loaded = true;
      if (e.method === 'Runtime.consoleAPICalled') logs.push((e.params.args || []).map((a: { value?: unknown; description?: string }) => String(a.value ?? a.description ?? '')).join(' '));
      if (e.method === 'Runtime.exceptionThrown') problems.push(`exception: ${e.params.exceptionDetails?.exception?.description || e.params.exceptionDetails?.text}`);
      // a missing /favicon.ico is no problem of the page's
      if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error' && !/\/favicon\.ico$/.test(String(e.params.entry.url || ''))) problems.push(`${e.params.entry.source}: ${e.params.entry.text}`);
      if (e.method === 'Log.entryAdded' && e.params.entry.level === 'warning') warnings.push(`${e.params.entry.source}: ${e.params.entry.text}`);
    });
    for (const d of ['Page', 'Runtime', 'Log']) await cdp(`${d}.enable`);
    const evaluate = async <T>(expression: string): Promise<T> => {
      const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result?.value as T;
    };
    const until = async (expression: string, what: string, ms = 15_000): Promise<void> => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        try { if (await evaluate<boolean>(`!!(${expression})`)) return; } catch { /* the page is changing */ }
        await sleep(50);
      }
      const page = await evaluate<string>('location.pathname + " | " + document.body.innerText.replace(/\\s+/g, " ").slice(0, 240)').catch(() => '(none)');
      throw new Error(`waited ${ms / 1000} s for ${what}; the page: ${page}${problems.length ? `; problems: ${problems.join(' / ')}` : ''}`);
    };
    const leave = async (expression: string): Promise<void> => {
      try { await evaluate(expression); } catch (e) { if (!PAGE_GONE.test(String(e))) throw e; }
    };
    const on = (selector: string, script: string): string => `(() => { const e = document.querySelector(${JSON.stringify(selector)});
      if (!e) throw new Error(${JSON.stringify(`nothing matches ${selector}`)}); ${script} })()`;
    const next = (method: string, ms = 15_000): Promise<any> => new Promise((ok, no) => {
      const hear = (e: { method: string; params: any; sessionId?: string }): void => { if (e.sessionId === sessionId && e.method === method) { stop(); ok(e.params); } };
      const t = setTimeout(() => { stop(); no(new Error(`waited ${ms / 1000} s for ${method}`)); }, ms);
      const stop = (): void => { clearTimeout(t); listeners.delete(hear); };
      listeners.add(hear);
    });
    return {
      problems, warnings, logs, cdp, until, next, leave, eval: evaluate,
      goto: async (url) => {
        const r = await cdp('Page.navigate', { url });
        if (r.errorText) throw new Error(`${url}: ${r.errorText}`);
        if (!r.loaderId) return; // another # part of the page that is there
        const end = Date.now() + 15_000;
        // (the page before may finish loading only now: that is not this one's load)
        while (!loaded || !pages.has(r.loaderId)) {
          if (Date.now() > end) throw new Error(`${url} did not load`);
          await sleep(20);
        }
      },
      fill: (selector, value) => evaluate(on(selector, `e.value = ${JSON.stringify(value)};`)),
      click: (selector) => leave(on(selector, 'e.click();')),
      choose: async (selector, files) => {
        const { result } = await cdp('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(selector)})` });
        if (!result?.objectId) throw new Error(`nothing matches ${selector}`);
        await cdp('DOM.setFileInputFiles', { files, objectId: result.objectId });
      },
    };
  };

  const version = String((await send('Browser.getVersion')).product);
  return {
    version, tab,
    close: async () => {
      void send('Browser.close').catch(() => { /* it closes the socket */ });
      await new Promise<void>((ok) => {
        if (proc.exitCode !== null || proc.signalCode !== null) return ok();
        const t = setTimeout(() => { kill(); ok(); }, 5000);
        proc.once('exit', () => { clearTimeout(t); ok(); });
      });
      try { ws.close(); } catch { /* closed */ }
      forget();
    },
  };
}
