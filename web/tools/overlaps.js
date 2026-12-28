// Runs beside a real play in any world (ALSO=tools/overlaps.js with the play tools): five times a second it looks at every
// text, button and link on the page, and keeps each pair that covers each other, and each one that leaves the screen.
(() => {
  const found = globalThis.overlaps = new Map(), skip = '#curtain, #stopped, #first, canvas, svg, script, style', t0 = performance.now()
  const box = e => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || e.closest(skip)) return null; let o = 1; for (let p = e; p && p !== document.documentElement; p = p.parentElement) o *= +getComputedStyle(p).opacity; const r = e.getBoundingClientRect(); return o > 0.2 && r.width > 3 && r.height > 3 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight ? r : null }
  const name = e => (e.id ? '#' + e.id : e.className ? '.' + String(e.className).split(' ')[0] : e.tagName.toLowerCase()) + ' "' + (e.textContent.trim().replace(/\s+/g, ' ') || e.getAttribute('aria-label') || '').replace(/\d+/g, '0').slice(0, 26) + '"'
  const own = e => /^(BUTTON|A|INPUT|SELECT)$/.test(e.tagName) || [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())
  const over = e => e.closest('[role=dialog]')?.id ?? '' // a window in front may cover what is behind it
  const keep = (key, by, size) => { const f = found.get(key); if (!f) found.set(key, { from: Math.round((performance.now() - t0) / 100) / 10, times: 1, size }); else f.times++ }
  const look = () => {
    const all = [...document.body.querySelectorAll('*')].filter(own).map(e => [e, box(e)]).filter(x => x[1])
    for (const [e, r] of all) if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) if (!over(e)) keep(name(e) + ' leaves the screen', 0, `${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)}`)
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const [a, A] = all[i], [b, B] = all[j]; if (a.contains(b) || b.contains(a) || over(a) !== over(b)) continue; const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (w > 2 && h > 2) keep(`${name(a)} and ${name(b)}`, 0, `${Math.round(w)}x${Math.round(h)}`) }
  }
  setInterval(look, 200)
})()
