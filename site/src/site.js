// SPDX-License-Identifier: Apache-2.0
// Agent Office site: the menu on small screens, the videos (they play only when motion is welcome and in view),
// and the copy button. The page works without this file.
(() => {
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

  // Each video plays while a quarter of it is in view, and pauses when it leaves. Without motion (or this file)
  // they keep their play buttons.
  const videos = document.querySelectorAll('video[data-autoplay]');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (videos.length && !calm.matches) {
    const play = (v) => {
      if (v.preload !== 'auto') v.preload = 'auto';
      v.play().catch(() => { v.setAttribute('controls', ''); });
    };
    const seen = 'IntersectionObserver' in window && new IntersectionObserver((entries) => {
      for (const e of entries) (e.isIntersecting ? play(e.target) : e.target.pause());
    }, { threshold: 0.25 });
    for (const v of videos) {
      v.removeAttribute('controls');
      if (seen) seen.observe(v); else play(v);
    }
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
