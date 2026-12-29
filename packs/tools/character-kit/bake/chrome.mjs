// SPDX-License-Identifier: Apache-2.0
// Headless Chrome over the DevTools protocol, with software WebGL (SwiftShader), so a bake never loads the GPU:
// a free port from DevToolsActivePort, awaited evaluate() calls, and chunked transfer of big strings (GLB bytes, PNGs)
// in both directions. Uses the Chrome or Chromium installed on the machine (set CHROME=/path/to/chrome to choose).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'];
export const CHROME = process.env.CHROME || CANDIDATES.find(existsSync);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHUNK = 1 << 22; // 4 MiB per CDP message

export async function openChrome({ size = '1280,800', log = () => {} } = {}) {
  if (!CHROME) throw new Error('no Chrome found; set CHROME=/path/to/chrome');
  const prof = mkdtempSync(join(tmpdir(), 'character-kit-chrome-'));
  const ch = spawn(CHROME, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox',
    '--use-mock-keychain', '--password-store=basic', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', `--window-size=${size}`,
    '--remote-debugging-port=0', `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
  let dead = false; ch.on('exit', () => { dead = true; });
  const cleanup = () => { try { ch.kill('SIGKILL'); } catch {} try { rmSync(prof, { recursive: true, force: true }); } catch {} };
  try {
    let port = 0;
    for (let i = 0; i < 120 && !port; i++) {
      if (dead) throw new Error('Chrome exited during start');
      const f = join(prof, 'DevToolsActivePort'); if (existsSync(f)) port = +readFileSync(f, 'utf8').split('\n')[0] || 0;
      if (!port) await sleep(250);
    }
    if (!port) throw new Error('Chrome did not open a DevTools port');
    let tab = null;
    for (let i = 0; i < 40 && !tab; i++) { try { tab = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch {} if (!tab) await sleep(250); }
    if (!tab) throw new Error('no page target');
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('DevTools socket failed')); });
    let id = 0; const pend = new Map(), errors = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(`${p.method}: ${m.error.message}`)) : p.res(m.result); return; }
      if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push(d.exception?.description || d.text); log('page error: ' + (d.exception?.description || d.text)); }
      if (m.method === 'Runtime.consoleAPICalled') log('page ' + m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    };
    ws.onclose = () => { for (const p of pend.values()) p.rej(new Error('DevTools socket closed')); pend.clear(); };
    const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej, method }); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable'); await send('Page.enable');

    // evaluate an expression in the page; awaits promises; returns the JSON value. Throws with the page's stack on error.
    async function evaluate(expression, { timeout = 600000 } = {}) {
      let timer; const t = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`page call timed out after ${timeout / 1000} s: ${expression.slice(0, 80)}`)), timeout); });
      try {
        const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }), t]);
        if (r.exceptionDetails) throw new Error('page threw: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
        return r.result.value;
      } finally { clearTimeout(timer); }
    }
    // put a big string into window.__IN[key] in chunks
    async function putString(key, s) {
      await evaluate(`(window.__IN = window.__IN || {})[${JSON.stringify(key)}] = ''`);
      for (let a = 0; a < s.length; a += CHUNK) await evaluate(`window.__IN[${JSON.stringify(key)}] += ${JSON.stringify(s.slice(a, a + CHUNK))}`);
    }
    // read a big string from window.__OUT[key] in chunks
    async function getString(key) {
      const n = await evaluate(`(window.__OUT[${JSON.stringify(key)}] || '').length`); let s = '';
      for (let a = 0; a < n; a += CHUNK) s += await evaluate(`window.__OUT[${JSON.stringify(key)}].slice(${a}, ${a + CHUNK})`);
      return s;
    }
    async function open(url) {
      await send('Page.navigate', { url });
      for (let i = 0; i < 600; i++) { const st = await evaluate('document.readyState + "|" + (window.__READY || "")').catch(() => ''); if (st === 'complete|1') return; if (st.endsWith('|ERR')) throw new Error('page failed: ' + (await evaluate('window.__ERR'))); await sleep(100); }
      throw new Error('page did not load: ' + url);
    }
    async function close() { try { ws.close(); } catch {} await sleep(100); cleanup(); }
    return { evaluate, putString, getString, open, close, errors };
  } catch (e) { cleanup(); throw e; }
}
