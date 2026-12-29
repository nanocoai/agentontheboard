// SPDX-License-Identifier: Apache-2.0
// Does everything fit? Opens every panel of both clubs in every size of window, with long names and with sixty people, and measures:
// what leaves the window or is cut, what lies over something else, what a finger cannot hit (44 points), what is too small to read.
//   PW=<folder of playwright-core> [ENGINE=webkit] node web/clubs/tools/panels-fit.mjs [http://localhost:4420] [panel,panel…] [WxH,WxH…] [state,state…]
//   REM=22      somebody has made the letters of their browser larger (16 as a rule; Chrome only)
//   NOTCH=1     a phone with rounded corners and a hole in the screen (Chrome only): no word and no button may lie there
const [base = 'http://localhost:4420', only = '', sizes = '', states = ''] = process.argv.slice(2), pw = await import(`${process.env.PW}/index.mjs`), safari = process.env.ENGINE === 'webkit', REM = +(process.env.REM ?? 16), NOTCH = !!process.env.NOTCH && !safari, engine = safari ? pw.webkit ?? pw.default.webkit : pw.chromium ?? pw.default.chromium
const SIZES = (sizes || '360x640,390x844,430x932,844x390,667x375,768x1024,1024x768,1280x720,1440x900,1920x1080,2560x1440').split(',').map(s => s.split('x').map(Number)), TOUCH = (w, h) => Math.min(w, h) < 800 && !(w === 1280), STATES = (states || 'filling,long,crowd,ready,empty').split(',')
// in the page: one look at everything that has words or can be pressed
function look([touch, hole]) {
  const out = [], root = document.querySelector('.club'), side = root.querySelector('.side'), W = innerWidth, H = innerHeight, name = e => `${e.className?.baseVal ?? e.className ?? ''}`.split(' ').filter(Boolean).slice(0, 3).join('.') || e.localName, words = e => `${name(e)} "${(e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 34)}"`
  const press = e => /^(button|a|input|textarea|select)$/.test(e.localName) && !e.classList.contains('vh'), own = e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()), all = [...root.querySelectorAll('*')].filter(e => !e.closest('svg, [hidden], .vh, .track, .roll, .stk') && (press(e) || own(e)))
  // what one can see of it: the part that no box around it cuts away. cut: by which one
  const seen = e => {
    const full = e.getBoundingClientRect(), r = { left: full.left, right: full.right, top: full.top, bottom: full.bottom, full }; let o = 1; if (!full.width || !full.height) return null
    for (let p = e; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p); if (s.visibility === 'hidden' || s.display === 'none') return null; o *= +s.opacity; if (p === e || !/hidden|clip|auto|scroll/.test(s.overflowX + s.overflowY)) continue
      const b = p.getBoundingClientRect(); const dots = s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none'
      if (/hidden|clip|auto|scroll/.test(s.overflowX)) { if (!dots && !/auto|scroll/.test(s.overflowX) && (r.left < b.left - 3 || r.right > b.right + 3)) r.cut = true; r.left = Math.max(r.left, b.left); r.right = Math.min(r.right, b.right) }
      if (/hidden|clip|auto|scroll/.test(s.overflowY)) { if (!dots && !/auto|scroll/.test(s.overflowY) && (r.top < b.top - 5 || r.bottom > b.bottom + 5)) r.cut = true; r.top = Math.max(r.top, b.top); r.bottom = Math.min(r.bottom, b.bottom) }
    }
    r.width = r.right - r.left; r.height = r.bottom - r.top; return o < 0.15 || r.width < 2 || r.height < 2 ? null : r
  }
  const list = all.map(e => ({ e, r: seen(e) })).filter(o => o.r)
  for (const { e, r } of list) {
    if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push(`leaves the window: ${words(e)} ${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)}`)
    const roll = e.closest('.body'), goes = !!roll && roll.scrollHeight > roll.clientHeight + 4 /* (what one scrolls may pass under the line at the bottom) */
    if (hole && (r.left < hole.left - 1 || r.right > W - hole.right + 1 || r.top < hole.top - 1 || !goes && r.bottom > H - hole.bottom + 1)) out.push(`under the edge of the phone: ${words(e)} ${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)}`)
    const s = getComputedStyle(e); if (own(e) && +s.fontSize.slice(0, -2) < 11 && e.innerText?.trim()) out.push(`too small to read (${s.fontSize}): ${words(e)}`)
    if (own(e) && r.cut) out.push(`cut: ${words(e)}`)
    if (press(e) && touch && e.localName !== 'input' && !e.matches('.reel-one')) { const t = getComputedStyle(e, '::after'), grown = t.content !== 'none' && t.position === 'absolute' ? 12 : 0; if (Math.min(r.full.width, r.full.height) + grown < 43.5) out.push(`small for a finger (${Math.round(r.full.width)}x${Math.round(r.full.height)}): ${words(e)}`) }
    // words that stick out of the button they stand in
    const b = own(e) && !press(e) && e.closest('button')?.getBoundingClientRect(); if (b?.width && (r.left < b.left - 3 || r.right > b.right + 3)) out.push(`sticks out of its button: ${words(e)}`)
  }
  for (const box of root.querySelectorAll('.body')) if (box.scrollWidth > box.clientWidth + 4 && getComputedStyle(box).overflowX !== 'hidden') out.push(`the panel goes sideways: ${box.scrollWidth} of ${box.clientWidth}`)
  // each line of words by itself, as far as one sees it
  const lines = o => { const g = document.createRange(), l = []; for (const n of o.e.childNodes) if (n.nodeType === 3 && n.data.trim()) { g.selectNodeContents(n); for (const q of g.getClientRects()) { const p = { left: Math.max(q.left, o.r.left), right: Math.min(q.right, o.r.right), top: Math.max(q.top, o.r.top), bottom: Math.min(q.bottom, o.r.bottom) }; p.w = p.right - p.left; p.h = p.bottom - p.top; if (p.w > 2 && p.h > 2) l.push(p) } } return l }
  const texts = list.filter(o => own(o.e)); for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) { const a = texts[i], b = texts[j]; if (a.e.contains(b.e) || b.e.contains(a.e) || !!a.e.closest('.side') !== !!b.e.closest('.side')) continue; let most = 0; for (const p of lines(a)) for (const q of lines(b)) { const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 3 && h > 3) most = Math.max(most, w * h / Math.min(p.w * p.h, q.w * q.h)) } if (most > 0.15) out.push(`lies over: ${words(a.e)} and ${words(b.e)}`) }
  if (side) { const r = side.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push(`the panel leaves the window: ${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)}`); const b = side.querySelector('.body'); if (b && b.clientHeight < 90 && b.scrollHeight > b.clientHeight + 4) out.push(`only ${b.clientHeight} points are left for the middle`) }
  return out
}
const browser = await engine.launch({ headless: true, args: safari ? [] : ['--mute-audio', `--blink-settings=defaultFontSize=${REM}`] }), found = new Map(); let n = 0
try {
  for (const sport of ['padel', 'soccer']) for (const state of STATES) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); await page.goto(`${base}/panels.html?fake=${state}&seen&sport=${sport}`, { waitUntil: 'commit' }); await page.waitForFunction(() => globalThis.panels?.rooms, null, { timeout: 60_000 }); const cdp = NOTCH ? await page.context().newCDPSession(page) : null
    const cases = (await page.evaluate(() => { const o = club.players.find(p => !p.me)?.id, m = [club.fixture.live, club.fixture.next, club.fixture.last].filter(Boolean).map(m => m.id), seats = [{ id: 'ada', name: 'Ada', me: true, side: 0 }, { id: o, name: 'x', side: 1 }]; return [['home', null], ['moved', {}], ['believe', {}], ['shop', {}], ['journey', {}], ['play', { tab: 'all' }], ['play', { tab: 'solo' }], ['play', { tab: 'duel' }], ['pause', {}], ['result', { room: 'open', seats, result: { won: true, score: [5, 3], coins: 10, best: 0 } }], ...m.flatMap(id => [['match', { id }], ['match', { id, tab: 'plays' }]]), ['match', { tab: 'all' }], ['people', {}], ...o ? [['person', { id: o }]] : [], ['person', { id: 'ada' }], ...['me', 'week', 'coins'].map(tab => ['me', { tab }]), ...['notes', 'moves', 'news'].map(tab => ['board', { tab }]), ['talk', { id: 't_a' }], ['note', {}], ['prefs', { tab: 'you' }], ...['keys', 'touch', 'pad'].map(way => ['prefs', { tab: 'hands', way }])] })).filter(([name]) => !only || only.split(',').includes(name))
    for (const [w, h] of SIZES) {
      const touch = TOUCH(w, h), hole = !NOTCH || Math.min(w, h) > 500 ? null : h > w ? { top: 59, left: 0, right: 0, bottom: 34 } : { top: 0, left: 59, right: 59, bottom: 21 }; await page.setViewportSize({ width: w, height: h }); await cdp?.send('Emulation.setSafeAreaInsetsOverride', { insets: hole ?? {} })
      for (const [name, data] of cases) {
        await page.evaluate(([name, data, touch]) => { panels.by(touch ? 'touch' : 'keys'); if (name === 'home') panels.shut(); else panels.show(name, data, { root: true }) }, [name, data, touch]); await page.evaluate(() => new Promise(ok => { const go = k => { for (const a of document.getAnimations()) { try { if (a.effect?.getTiming().iterations !== Infinity) a.finish() } catch {} } k ? requestAnimationFrame(() => go(k - 1)) : ok() }; setTimeout(() => go(3), 60) }))
        for (const f of await page.evaluate(look, [touch, hole])) { const key = `${name}${data?.tab ? ` ${data.tab}` : ''}: ${f.replace(/\d+\.\.\d+ x \d+\.\.\d+/, '')}`, o = found.get(key) ?? { at: [], f }; o.at.push(`${sport} ${state} ${w}x${h}`); found.set(key, o) } n++
      }
    }
    const wrong = await page.evaluate(() => globalThis.wrong ?? []); for (const e of wrong) found.set(`${sport} ${state} says: ${e}`, { at: [], f: e }); await page.close()
  }
} finally { await browser.close() }
for (const [key, { at }] of [...found].sort((a, b) => b[1].at.length - a[1].at.length)) console.log(`${key}\n      ${at.length} times: ${at.slice(0, 5).join(', ')}`)
console.log(`\n${n} looks, ${found.size} things to look at`); process.exitCode = found.size ? 1 : 0
