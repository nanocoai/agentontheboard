// SPDX-License-Identifier: Apache-2.0
// Agent Office site: the three moments of the demo office on the first screen, the films (they play only when motion is welcome and in
// view), the field for one's own public repository, the way that /start/ shows, and the copy buttons. The page works without this file:
// then the office stands still, the films are pictures, and /start/ shows both ways. (The class "js" is set in the head already, so that
// nothing jumps.)
(() => {
  const root = document.documentElement, here = document.currentScript.src, $ = (id) => document.getElementById(id);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Any public repository as an office: a name or an address of GitHub leads to its page (web/demo/repo.js). Without this script the form does it
  for (const form of document.querySelectorAll('form[data-repo]')) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { repoIn, wayTo } = await import(new URL('shell.js', here)), field = form.elements.repo, to = repoIn(field.value);
    form.querySelector('[role="alert"]').textContent = to ? '' : 'Write it like this: owner/repo';
    if (to) location.assign(wayTo(to)); else field.focus();
  });
  const own = $('own');
  own?.addEventListener('toggle', () => { if (own.open) $('repo').focus({ preventScroll: true }); });
  own?.addEventListener('keydown', (e) => { if (e.key === 'Escape' && own.open) { own.open = false; own.querySelector('summary').focus(); } });

  // A film that has another cut for a narrow window (data-tall: for which ones) plays that one there, as its still does. Nothing of a film
  // loads before it plays (preload="none"), so the other files are named only then: load() asks for them at once.
  const upright = (v) => {
    if (!v.dataset.tall || !window.matchMedia(v.dataset.tall).matches) return;
    for (const s of v.querySelectorAll('source')) s.src = s.getAttribute('src').replace(/(\.\w+)$/, '-tall$1');
    v.load();
  };

  // Each film plays while half of it is in view, and pauses when it leaves. It has a button of its own: paused with it, it stays
  // paused until the same button plays it again. With less motion (also when it is asked for while the page is open), or when the browser
  // will not play it by itself (a phone that saves power), a film waits behind that button, on its still.
  const videos = [...document.querySelectorAll('.film video')];
  const held = new WeakSet(); // these play only when somebody asks for it
  const shows = new Map(); // what each film's own button says now
  const hold = (v) => { held.add(v); v.pause(); shows.get(v)?.(); };
  const play = (v) => {
    if (v.preload !== 'auto') { v.preload = 'auto'; upright(v); }
    // NotAllowedError: the browser will not play it by itself. A pause while it starts (AbortError: it left the
    // view, or its button paused it) is not that, and a source it cannot play leaves the still.
    v.play()?.catch((e) => { if (e && e.name === 'NotAllowedError') hold(v); });
  };
  const seen = videos.length && 'IntersectionObserver' in window && new IntersectionObserver((entries) => {
    for (const { target: v, isIntersecting } of entries) if (!isIntersecting) v.pause(); else if (!held.has(v)) play(v);
  }, { threshold: 0.5 });
  for (const v of videos) {
    // the film is drawn only once it has a picture of its own to draw: until then its still is there
    v.addEventListener('playing', () => v.classList.add('is-on'));
    if (calm.matches) held.add(v);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vid-toggle';
    const show = () => {
      const stopped = held.has(v);
      b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${stopped ? 'play' : 'pause'}"/></svg>`;
      b.setAttribute('aria-label', `${stopped ? 'Play' : 'Pause'} the film: ${v.dataset.name}`);
    };
    b.addEventListener('click', () => {
      if (held.has(v)) { held.delete(v); play(v); } else { held.add(v); v.pause(); }
      show();
    });
    show();
    v.closest('.film').append(b);
    shows.set(v, show);
    if (seen) seen.observe(v); else if (!held.has(v)) play(v);
  }
  calm.addEventListener?.('change', () => { if (calm.matches) for (const v of videos) hold(v); });

  // The demo office on the first screen: somebody's agent needs an OK, its merge, and the crane. The moments follow each other slowly,
  // until somebody presses one of the buttons (or anything else in the frame): then it stays where it is. It does not move with less
  // motion, outside the window, in another tab, under a pointer, or for whoever saves data.
  const office = $('office');
  if (office) {
    const buttons = [...office.querySelectorAll('button[data-moment]')], moments = [...office.querySelectorAll('.moment')], crane = office.querySelector('.moment video');
    const LONG = { nudge: 6000, merge: 5000, build: 15000 }, now = () => buttons.findIndex((b) => b.dataset.moment === office.dataset.now);
    let mine = !calm.matches && !navigator.connection?.saveData, inView = false, over = false, timer = 0, turn = 0;
    const wait = () => { clearTimeout(timer); if (mine && inView && !over && !document.hidden) timer = setTimeout(() => show((now() + 1) % buttons.length), LONG[office.dataset.now]); };
    async function show(i, asked = false) {
      const at = ++turn, button = buttons[i], next = moments[i], { say, sum, bar } = button.dataset, picture = next.querySelector('img');
      picture.loading = 'eager';
      if (!asked) await Promise.race([picture.decode().catch(() => {}), new Promise((done) => setTimeout(done, 3000))]); // nobody waits for it: so it comes when it is there
      if (at !== turn) return;
      const before = moments.filter((m) => m !== next && !m.hidden);
      for (const m of moments) m.classList.toggle('is-next', m === next);
      next.hidden = false;
      setTimeout(() => { if (at === turn) for (const m of before) m.hidden = true; }, calm.matches ? 0 : 450);
      if (office.dataset.now !== 'build' && button.dataset.moment === 'build' && crane.readyState) crane.currentTime = 0;
      office.dataset.now = button.dataset.moment;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      $('goal-say').textContent = say; $('goal-sum').textContent = sum; $('goal-bar').value = Number(bar);
      if (asked) $('moment-say').textContent = `${next.querySelector('.bubble').textContent} ${say}: ${sum}.`;
      wait();
    }
    const stay = () => { mine = false; clearTimeout(timer); };
    for (const [i, b] of buttons.entries()) b.addEventListener('click', () => { stay(); show(i, true); });
    office.addEventListener('pointerdown', stay);
    office.addEventListener('focusin', stay);
    office.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { over = true; wait(); } });
    office.addEventListener('pointerleave', () => { over = false; wait(); });
    document.addEventListener('visibilitychange', wait);
    calm.addEventListener?.('change', () => { if (calm.matches) stay(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { inView = e.isIntersecting; wait(); }, { threshold: 0.5 }).observe(office);
    // the other two pictures, once the page itself is there
    const ahead = () => { if (mine) for (const m of moments) m.querySelector('img').loading = 'eager'; };
    if (document.readyState === 'complete') ahead(); else window.addEventListener('load', ahead);
  }

  // /start/ shows one of the two ways: the one that the address names. The script in its head chose the first one, before anything was drawn
  const ways = [...document.querySelectorAll('.switch a')];
  const way = (hash) => {
    if (!root.dataset.way) return false;
    const to = /^#(self|team)$/.test(hash) ? 'self' : /^(#hosted)?$/.test(hash) ? 'hosted' : root.dataset.way, other = to !== root.dataset.way;
    root.dataset.way = to;
    for (const a of ways) if (a.hash === `#${to}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    return other;
  };
  way(location.hash);
  // (before the browser goes there: what is hidden has no place)
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (a) way(a.hash); });

  // Somebody comes with the address of something that is folded, or of the way that is not shown: it opens, and the window goes there
  const asked = () => {
    const at = /^#[\w-]+$/.test(location.hash) && document.querySelector(location.hash), other = way(location.hash);
    if (at?.tagName === 'DETAILS') { at.open = true; at.scrollIntoView({ behavior: 'instant', block: 'center' }); } else if (at && other) at.scrollIntoView({ behavior: 'instant' });
  };
  asked();
  window.addEventListener('hashchange', asked);
  // A link on the page goes to its place softly. Whoever comes with an address is there at once: so only when all is loaded
  window.addEventListener('load', () => setTimeout(() => root.classList.add('is-soft'), 300));

  // whoever looks under the floor first
  console.log('%cHello. You look under the floor first. Good.\n\nThe demo has a console, too: open house/ and say office.help()\nThis page for your terminal:  curl https://agentontheboard.dev', 'font:13px/1.5 ui-monospace,Menlo,Consolas,monospace');

  // What one copies is exactly what stands there (textContent: the lines as they are written, without their numbers)
  for (const btn of document.querySelectorAll('button[data-copy]')) {
    const src = $(btn.dataset.copy);
    if (!src || !navigator.clipboard) continue;
    btn.hidden = false;
    const label = btn.querySelector('span'), name = label.textContent;
    let back = 0;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(src.textContent.trim());
        label.textContent = 'Copied';
      } catch {
        label.textContent = 'Select and copy';
      }
      clearTimeout(back);
      back = setTimeout(() => { label.textContent = name; }, 1800);
    });
  }
})();
