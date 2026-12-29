// SPDX-License-Identifier: Apache-2.0
// Agent Office site: the menu on small screens, the films (they play only when motion is welcome and in view), the film with
// sound, the red button, the row of postcards, the club's heart and the copy buttons. The page works without this file: then
// the films are pictures, and the film with sound is a link.
(() => {
  document.documentElement.classList.add('js');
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
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }

  // A film that has an upright cut (data-tall: for which windows) plays that one there, as its still does. Nothing of a
  // film loads before it plays (preload="none").
  for (const v of document.querySelectorAll('video[data-tall]')) {
    if (!window.matchMedia(v.dataset.tall).matches) continue;
    for (const s of v.querySelectorAll('source')) s.src = s.getAttribute('src').replace(/(\.\w+)$/, '-tall$1');
    v.load();
  }

  // Each film plays while a quarter of it is in view, and pauses when it leaves. A film that plays by itself has a
  // pause button: paused with it, it stays paused until the same button plays it again. Without motion (also when less
  // motion is asked for while the page is open), or when the browser will not play it by itself, a film gets the
  // browser's own controls instead, with its still (the picture under it) as its poster once that has loaded: with
  // controls and no frame a video draws a grey box. Without this file the stills stay, as pictures.
  const films = [...document.querySelectorAll('.film video')];
  const videos = films.filter((v) => 'autoplay' in v.dataset);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ICON = {
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  };
  const toggles = new Map(); // each film's own pause button
  // the film is drawn only once it has a picture of its own to draw: until then its still is there
  for (const v of films) v.addEventListener('playing', () => v.classList.add('is-on'));
  const controls = (v) => {
    document.documentElement.classList.add('calm'); // (style.css: no words over the controls)
    v.setAttribute('controls', '');
    const own = toggles.get(v);
    if (own) { own.remove(); toggles.delete(v); }
    const img = v.parentElement && v.parentElement.querySelector('.still img');
    if (!img || v.poster) return;
    const set = () => { if (img.currentSrc) v.poster = img.currentSrc; };
    if (img.complete && img.naturalWidth) set(); else img.addEventListener('load', set, { once: true });
  };
  const play = (v) => {
    if (v.preload !== 'auto') v.preload = 'auto';
    // NotAllowedError: the browser will not play it by itself. A pause while it starts (AbortError: it left the
    // view, or its button paused it) is not that, and a source it cannot play leaves the still.
    const p = v.play();
    if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotAllowedError') controls(v); });
  };
  if (calm.matches) {
    for (const v of films) controls(v);
  } else if (videos.length) {
    const held = new WeakSet(); // paused with their button
    const button = (v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vid-toggle';
      const show = () => {
        const stopped = held.has(v);
        b.innerHTML = stopped ? ICON.play : ICON.pause;
        b.setAttribute('aria-label', stopped ? 'Play the film' : 'Pause the film');
      };
      b.addEventListener('click', () => {
        if (held.has(v)) { held.delete(v); play(v); } else { held.add(v); v.pause(); }
        show();
      });
      show();
      // in the corner of the film; beside it where the film fades out at its edges or lies under words
      const box = v.closest('.film');
      if (box.parentElement.matches('.hero, .band, .final')) box.after(b); else box.append(b);
      toggles.set(v, b);
    };
    const seen = 'IntersectionObserver' in window && new IntersectionObserver((entries) => {
      for (const e of entries) {
        const v = e.target;
        if (!e.isIntersecting) v.pause();
        else if (!held.has(v) && !v.controls) play(v);
      }
    }, { threshold: 0.25 });
    for (const v of videos) { button(v); if (seen) seen.observe(v); else play(v); }
    const still = () => {
      if (!calm.matches) return;
      if (seen) seen.disconnect();
      for (const v of films) { v.pause(); controls(v); }
    };
    if (calm.addEventListener) calm.addEventListener('change', still); else if (calm.addListener) calm.addListener(still);
  }

  // The film with sound, over the page. Whoever wants it in a tab of its own gets it there, as with every link. The page's own
  // films wait until it is closed, and the page stands still: a page that moves under the film would start them again.
  const watch = document.getElementById('watch');
  if (watch && 'HTMLDialogElement' in window) {
    watch.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const box = document.createElement('dialog'), v = document.createElement('video'), shut = document.createElement('button');
      const cut = (file) => (window.matchMedia(watch.dataset.tall).matches ? file.replace(/(\.\w+)$/, '-tall$1') : file);
      const wait = films.filter((f) => !f.paused);
      box.className = 'cinema';
      box.setAttribute('aria-label', 'The film');
      v.controls = true;
      v.playsInline = true;
      v.poster = cut(watch.dataset.poster);
      for (const [src, type] of [[watch.dataset.webm, watch.dataset.type], [watch.getAttribute('href'), 'video/mp4']]) {
        const s = document.createElement('source');
        s.src = cut(src);
        s.type = type;
        v.append(s);
      }
      shut.type = 'button';
      shut.setAttribute('aria-label', 'Close the film');
      shut.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      shut.addEventListener('click', () => box.close());
      box.addEventListener('click', (at) => { if (at.target === box) box.close(); }); // beside the film
      box.addEventListener('close', () => {
        v.pause();
        box.remove();
        document.documentElement.classList.remove('in-film');
        for (const f of wait) f.play().catch(() => {});
      });
      box.append(v, shut);
      document.body.append(box);
      for (const f of wait) f.pause();
      document.documentElement.classList.add('in-film');
      box.showModal();
      v.focus({ preventScroll: true });
      v.play().catch(() => {}); // it has its controls
    });
  }

  // The red button: it plays the launch once, with the countdown over it (the film's own times, in seconds).
  const stage = document.getElementById('stage');
  const press = document.getElementById('press');
  const count = document.getElementById('count');
  const film = stage && stage.querySelector('video');
  if (film && press && !film.controls) {
    const BEATS = [[1.55, '3'], [2.55, '2'], [3.55, '1'], [4.55, 'Go!'], [5.7, '']];
    const word = press.querySelector('.press-word');
    let said = '', frame = 0;
    const say = () => {
      const now = film.currentTime;
      const text = (BEATS.filter(([at]) => now >= at).pop() || [0, ''])[1];
      if (text !== said) { said = text; count.innerHTML = text ? `<i>${text}</i>` : ''; }
      frame = film.paused || film.ended ? 0 : requestAnimationFrame(say);
    };
    const back = () => {
      stage.classList.remove('is-go', 'is-wait');
      count.textContent = said = '';
    };
    press.hidden = false;
    press.addEventListener('click', () => {
      stage.classList.remove('is-over');
      stage.classList.add('is-go', 'is-wait');
      film.preload = 'auto';
      film.currentTime = 0;
      const p = film.play();
      if (p && p.catch) p.catch((e) => { if (e && e.name !== 'AbortError') { back(); controls(film); press.hidden = true; } });
    });
    film.addEventListener('playing', () => { stage.classList.remove('is-wait'); if (!frame) say(); });
    film.addEventListener('ended', () => { back(); stage.classList.add('is-over'); word.textContent = 'Again'; press.focus({ preventScroll: true }); });
    // out of sight, it waits there and goes on when it is back
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!stage.classList.contains('is-go')) continue;
          if (!e.isIntersecting) film.pause(); else if (film.paused && !film.ended) film.play().catch(() => {});
        }
      }, { threshold: 0.05 }).observe(stage);
    }
  }

  // the postcards: two buttons for a mouse; fingers, wheels and keys move the row by themselves
  const cards = document.getElementById('cards');
  const keys = document.querySelector('.cards-keys');
  if (cards && keys) {
    keys.hidden = false;
    keys.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cards]');
      if (!b) return;
      const one = cards.children[1].offsetLeft - cards.children[0].offsetLeft;
      cards.scrollBy({ left: Number(b.dataset.cards) * one * Math.max(1, Math.floor(cards.clientWidth / one) - 1), behavior: calm.matches ? 'auto' : 'smooth' });
    });
  }

  // what one did today: each is a switch, and the heart holds what is on (style.css draws it from --full)
  const moved = document.getElementById('moved');
  if (moved) {
    const NEED = 120, heart = moved.querySelector('.heart'), say = document.getElementById('moved-say');
    const did = [...moved.querySelectorAll('.did li')].map((li) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = `${li.textContent} <b>${li.dataset.min} min</b>`;
      li.replaceChildren(b);
      b.addEventListener('click', () => {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on));
        if (on && !calm.matches) sparks(b, Math.round(Number(li.dataset.min) / 5));
        show();
      });
      return { b, minutes: Number(li.dataset.min) };
    });
    // the minutes fly from the switch into the heart
    const sparks = (from, n) => {
      const a = from.getBoundingClientRect(), z = heart.getBoundingClientRect(), x = z.left + z.width / 2, y = z.top + z.height * 0.62;
      for (let i = 0; i < n && from.animate; i++) {
        const s = document.createElement('i'), px = a.left + a.width * (0.15 + 0.7 * Math.random()), py = a.top + a.height / 2, up = 60 + 90 * Math.random();
        s.className = 'spark';
        document.body.append(s);
        s.animate([{ left: `${px}px`, top: `${py}px`, transform: 'scale(.4)' }, { left: `${(px + x) / 2}px`, top: `${Math.min(py, y) - up}px`, transform: 'scale(1.1)', offset: 0.5, easing: 'ease-in' }, { left: `${x}px`, top: `${y}px`, transform: 'scale(.5)' }],
          { duration: 620 + 260 * Math.random(), delay: i * 45, easing: 'ease-out', fill: 'backwards' }).onfinish = () => s.remove();
      }
    };
    const show = () => {
      const all = did.filter((d) => d.b.getAttribute('aria-pressed') === 'true').reduce((n, d) => n + d.minutes, 0), full = all >= NEED;
      heart.style.setProperty('--full', Math.min(1, 0.12 + 0.88 * all / NEED));
      moved.classList.toggle('is-full', full);
      say.innerHTML = full ? '<strong>Full!</strong> Somebody rings the bell, the whale wakes up, and it carries all of you to the moon. <a href="padel/">Go and see it</a>'
        : all ? `<strong>${all} minutes</strong> in the heart. This one is full at ${NEED}, and a real club fills it together.` : 'Tap what you did. A phone can count it, or you tell the club, and a friend who was there says yes.';
    };
    show();
  }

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
})();
