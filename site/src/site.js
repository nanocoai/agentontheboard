// SPDX-License-Identifier: Apache-2.0
// Agent Office site: the menu on small screens, the videos (they play only when motion is welcome and in view),
// and the copy button. The page works without this file.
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
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }

  // Each video plays while a quarter of it is in view, and pauses when it leaves. A video that plays by itself has
  // a pause button (the hero's in its window's bar, off the app's own buttons in the video): paused with it, it
  // stays paused until the same button plays it again. Without motion (also when less motion is asked for while the
  // page is open), or when the browser will not play it by itself, a video gets the browser's own controls instead,
  // with its still (the picture under it) as its poster once that has loaded: with controls and no frame a video
  // draws a grey box. Without this file the stills stay, as pictures.
  const videos = [...document.querySelectorAll('video[data-autoplay]')];
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ICON = {
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  };
  const toggles = new Map(); // each video's own pause button
  const controls = (v) => {
    v.setAttribute('controls', '');
    const own = toggles.get(v);
    if (own) { own.remove(); toggles.delete(v); }
    const img = v.parentElement && v.parentElement.querySelector('.still img');
    if (!img || v.poster) return;
    const set = () => { if (img.currentSrc) v.poster = img.currentSrc; };
    if (img.complete && img.naturalWidth) set(); else img.addEventListener('load', set, { once: true });
  };
  if (videos.length && calm.matches) {
    for (const v of videos) controls(v);
  } else if (videos.length) {
    const held = new WeakSet(); // paused with their button
    const play = (v) => {
      if (v.preload !== 'auto') v.preload = 'auto';
      // NotAllowedError: the browser will not play it by itself. A pause while it starts (AbortError: it left the
      // view, or its button paused it) is not that, and a source it cannot play leaves the still.
      const p = v.play();
      if (p && p.catch) p.catch((e) => { if (e && e.name === 'NotAllowedError') controls(v); });
    };
    const button = (v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vid-toggle';
      const show = () => {
        const stopped = held.has(v);
        b.innerHTML = stopped ? ICON.play : ICON.pause;
        b.setAttribute('aria-label', stopped ? 'Play the video' : 'Pause the video');
      };
      b.addEventListener('click', () => {
        if (held.has(v)) { held.delete(v); play(v); } else { held.add(v); v.pause(); }
        show();
      });
      show();
      const win = v.closest('.window');
      if (win) win.append(b); else v.after(b);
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
      for (const v of videos) { v.pause(); controls(v); }
    };
    if (calm.addEventListener) calm.addEventListener('change', still); else if (calm.addListener) calm.addListener(still);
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
