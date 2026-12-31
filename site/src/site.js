// SPDX-License-Identifier: Apache-2.0
// Agent Office site: the menu on small screens, the lamp that makes it evening, the films (they play only when motion is welcome and in
// view), the copy buttons and the world table. The page works without this file: then the films are pictures. The terminal at the top
// has a file of its own (terminal.js).
(() => {
  const root = document.documentElement, here = document.currentScript.src;
  root.classList.add('js');
  const toggle = document.querySelector('.nav-toggle');
  const links = document.getElementById('nav-links');
  if (toggle && links) {
    const close = () => { links.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); };
    toggle.addEventListener('click', () => {
      const open = links.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    links.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('.nav')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && links.classList.contains('is-open')) { close(); toggle.focus(); } });
  }

  // Any public repository as an office: a name or an address of GitHub leads to its page (web/demo/repo.js). Without this script the form does it
  for (const form of document.querySelectorAll('form[data-repo]')) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { repoIn, wayTo } = await import(new URL('shell.js', here)), field = form.elements.repo, to = repoIn(field.value);
    form.querySelector('[role="alert"]').textContent = to ? '' : 'Write it like this: owner/repo';
    if (to) location.assign(wayTo(to)); else field.focus();
  });

  // The lamp. The page has the light of the visitor's clock (the script in the head); pull the cord, and it has the other one, with the
  // house in it. The demo opens in the same light then. Only the picture of the light that is on has loaded: the other one loads now, both
  // are there while one goes over into the other (.both), and then the first one rests.
  const lamp = document.getElementById('lamp');
  if (lamp) {
    const evening = () => root.dataset.hour === 'evening';
    const show = () => { lamp.setAttribute('aria-pressed', String(evening())); document.getElementById('tint').content = evening() ? '#35457b' : '#fcf3e5'; };
    let last = 0;
    lamp.hidden = false;
    show();
    lamp.addEventListener('click', async () => {
      const turn = ++last, to = evening() ? 'day' : 'evening';
      lamp.classList.add('is-pulled');
      setTimeout(() => lamp.classList.remove('is-pulled'), 170);
      root.classList.add('both');
      const next = document.querySelector(`.scene .by-${to} img`);
      next.loading = 'eager';
      await Promise.race([next.decode().catch(() => {}), new Promise((done) => setTimeout(done, 1500))]);
      if (turn !== last) return;
      root.dataset.hour = to;
      show();
      for (const a of document.querySelectorAll('a[href^="house/"]')) a.href = `house/?hour=${to}`;
      setTimeout(() => { if (turn === last) root.classList.remove('both'); }, 900);
    });
  }

  // A film that has an upright cut (data-tall: for which windows) plays that one there, as its still does. Nothing of a film loads
  // before it plays (preload="none"), so the other files are named only then: load() asks for them at once.
  const upright = (v) => {
    if (!v.dataset.tall || !window.matchMedia(v.dataset.tall).matches) return;
    for (const s of v.querySelectorAll('source')) s.src = s.getAttribute('src').replace(/(\.\w+)$/, '-tall$1');
    v.load();
  };

  // Each film plays while a quarter of it is in view, and pauses when it leaves. It has a button of its own: paused with it, it stays
  // paused until the same button plays it again. With less motion (also when it is asked for while the page is open), or when the browser
  // will not play it by itself (a phone that saves power), a film waits behind that button, on its still.
  const videos = [...document.querySelectorAll('.film video')];
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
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
  }, { threshold: 0.25 });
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

  // Somebody comes with the address of a question (the servers that run today send people to #apps): it is open then.
  const asked = () => { const q = /^#[\w-]+$/.test(location.hash) && document.querySelector(location.hash); if (q?.tagName === 'DETAILS') { q.open = true; q.scrollIntoView({ behavior: 'instant' }); } };
  asked();
  window.addEventListener('hashchange', asked);

  // whoever looks under the floor first
  console.log('%cHello. You look under the floor first. Good.\n\nThe demo has a console, too: open house/ and say office.help()\nThis page for your terminal:  curl https://agentontheboard.dev', 'font:13px/1.5 ui-monospace,Menlo,Consolas,monospace');

  for (const btn of document.querySelectorAll('button[data-copy]')) {
    const src = document.getElementById(btn.dataset.copy);
    if (!src || !navigator.clipboard) continue;
    btn.hidden = false;
    const label = btn.querySelector('span');
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(src.innerText.trim());
        label.textContent = 'Copied';
      } catch {
        label.textContent = 'Select and copy';
      }
      setTimeout(() => { label.textContent = 'Copy'; }, 1800);
    });
  }

  // The world table: the offices that joined it, once there are some. Until then, or when the hub does not answer, the example stays,
  // and says that it is one. It is asked for when somebody comes near it.
  const table = document.getElementById('world-table'), from = table?.dataset.live;
  if (from && 'IntersectionObserver' in window) {
    const near = new IntersectionObserver(async (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      try {
        const { offices } = await (await fetch(from)).json();
        const whole = (n) => Number.isInteger(n) && n >= 0, one = (n) => Number(n).toFixed(1);
        const list = offices.filter((o) => typeof o.name === 'string' && whole(o.floors) && whole(o.people) && Number.isFinite(o.velocity)).sort((a, b) => b.velocity - a.velocity).slice(0, 10);
        if (list.length < 3) return;
        const cell = (tag, text, scope) => { const c = document.createElement(tag); c.textContent = text; if (scope) c.scope = scope; return c; };
        table.tBodies[0].replaceChildren(...list.map((o, i) => {
          const row = document.createElement('tr'), floors = cell('td', String(o.floors)), speed = cell('td', `${one(o.velocity)} `), up = o.velocity - (Number(o.before) || 0);
          const house = document.createElement('i'), by = cell('b', `${up < 0 ? '-' : '+'}${one(Math.abs(up))}`);
          house.className = 'stack'; house.style.setProperty('--n', Math.min(20, o.floors)); floors.prepend(house); by.className = up < 0 ? 'down' : 'up'; speed.append(by);
          row.append(cell('td', String(i + 1)), cell('th', o.name.slice(0, 60), 'row'), floors, cell('td', String(o.people)), speed);
          return row;
        }));
        table.caption.textContent = 'The offices that joined';
      } catch { /* the example stays */ }
    }, { rootMargin: '600px' });
    near.observe(table);
  }
})();
