// SPDX-License-Identifier: Apache-2.0
// Agent Office site: the three films of the demo office on the first screen, the other films (they play only when motion is welcome and in
// view), the field for one's own public repository, the way that /start/ shows, and the copy buttons. The page works without this file:
// then the office is a picture, the other films are, too, and /start/ shows both ways. (The class "js" is set in the head already, so that
// nothing jumps.)
(() => {
  const root = document.documentElement, here = document.currentScript.src, $ = (id) => document.getElementById(id);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)'), office = $('office');

  // Any public repository as an office: a name or an address of GitHub leads to its page (web/demo/repo.js). Without this script the form does it
  const ACCOUNT = /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?@?([a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38})\/?$/i;
  for (const form of document.querySelectorAll('form[data-repo]')) {
    const field = form.elements.repo, say = form.querySelector('[role="alert"]'), names = () => import(new URL('shell.js', here));
    // (an address of ours is one of GitHub's with another name in front)
    const typed = () => { const t = field.value.trim(), [, ours, rest] = /^(?:https?:\/\/)?([^/]+)\/(.*)$/i.exec(t) ?? []; return ours?.toLowerCase() === location.host ? rest : t; };
    // A whole address that was pasted stands there as owner/repo: the page says "github.com/" in front of it already
    field.addEventListener('input', async (e) => {
      say.textContent = '';
      if (!/^insertFrom(?:Paste|Drop)/.test(e.inputType)) return;
      const to = (await names()).repoIn(typed());
      if (to) field.value = to;
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const { repoIn, wayTo } = await names(), to = repoIn(typed()), who = ACCOUNT.exec(typed())?.[1];
      say.textContent = to ? '' : who ? `And which repo of ${who}? Write it like this: ${who}/repo` : 'Write it like this: owner/repo';
      if (to) location.assign(wayTo(to)); else field.focus();
    });
    // every other place of the page that speaks of it leads to the field, ready to write
    for (const a of document.querySelectorAll('a[href="#repo"]')) a.addEventListener('click', () => setTimeout(() => field.focus({ preventScroll: true })));
    if (location.hash === '#repo') field.focus({ preventScroll: true });
  }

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
  const videos = [...document.querySelectorAll('.film video')].filter((v) => !office?.contains(v));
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

  // The demo office on the first screen: three films that go on like one, round and round, and a button that plays each of them from its
  // start. What the frame says over the picture and on its bar comes with the film's own seconds (data-at, data-from, data-to). They load
  // only when the page itself is there: one, and the next while that one plays. They rest outside the window, in another tab, and behind
  // their one button. For less motion, for whoever saves data, and in a browser that does not play them there are pictures instead.
  if (office) {
    const moments = [...office.querySelectorAll('.moment')], films = moments.map((m) => m.querySelector('video')), buttons = [...office.querySelectorAll('button[data-moment]')];
    const bubbles = moments.map((m) => m.querySelector('.bubble')), times = bubbles.map((b) => [b.dataset.at, b.dataset.from, b.dataset.to].map(Number));
    const lines = buttons.map((b) => { const l = document.createElement('progress'); l.max = 1; l.value = 0; l.setAttribute('aria-hidden', 'true'); b.append(l); return l; }); // how far it is
    const less = [...office.querySelectorAll('source[media*="reduced-motion"]')].map((s) => [s, s.media]), toggle = document.createElement('button'), bad = new WeakSet(); // (bad: none of its files plays here)
    let now = 0, top = 0, on = false, frame = 0, gone = 0, ahead = -1, seen = 0, again = 0; // the film that plays, and the one that lies on top: the same but for the blink between two
    let still = '', held = false, inView = !('IntersectionObserver' in window), loaded = document.readyState === 'complete'; // (still: why there are pictures instead)
    const tell = (i, t) => {
      const [at, from, to] = times[i], b = buttons[still || t >= at ? i : i - 1], { moment, say, sum, bar } = b.dataset;
      bubbles[i].classList.toggle('is-said', Boolean(still) || (t >= from && t < to));
      if (office.dataset.now === moment) return;
      office.dataset.now = moment; $('goal-say').textContent = say; $('goal-sum').textContent = sum; $('goal-bar').value = Number(bar);
    };
    // Film i comes to the top: softly, or at once (cut) where the one before it ends with the same picture
    const raise = (i, cut = false) => {
      if (top !== i) moments[i].classList.toggle('is-cut', cut);
      top = i; moments[i].hidden = false;
      for (const m of moments) m.classList.toggle('is-next', m === moments[i]);
      clearTimeout(gone);
      gone = setTimeout(() => { for (const [k, m] of moments.entries()) if (k !== i && k !== now) { m.hidden = true; bubbles[k].classList.remove('is-said'); } }, cut || calm.matches ? 0 : 450);
    };
    const pictures = (why) => {
      still = why; office.classList.toggle('is-still', Boolean(why));
      for (const [s, media] of less) s.media = why ? media.replace('(prefers-reduced-motion: reduce)', 'all') : media;
      if (why) { for (const [k, v] of films.entries()) { v.classList.remove('is-on'); moments[k].classList.remove('is-film'); } raise(now); tell(now, 0); }
    };
    const get = (v) => { if (v.preload !== 'auto') { upright(v); v.preload = 'auto'; v.load(); } };
    const tick = () => {
      frame = on ? requestAnimationFrame(tick) : 0;
      const v = films[now], t = v.currentTime;
      if (!on || v.ended) return;
      if (!v.seeking) seen = t;
      if (t > 0 && !v.seeking) { v.classList.add('is-on'); if (top !== now) raise(now, now === top + 1 && films[top].ended && buttons[now].dataset.moment === 'merge'); }
      if (top === now) tell(now, t);
      lines[now].value = v.duration ? t / v.duration : 0;
      // The next film loads, and the others go back to their start: not in this one's first second, in which the browser has enough to do
      if (t > 1 && ahead !== now) { ahead = now; get(films[(now + 1) % films.length]); for (const f of films) if (f !== v && f.currentTime) f.currentTime = 0; }
    };
    const go = () => {
      const v = films[now];
      if (!still && bad.has(v)) pictures('broken');
      on = !still && !held && inView && loaded && !document.hidden;
      toggle.hidden = still === 'broken';
      toggle.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${still || held ? 'play' : 'pause'}"/></svg>`;
      toggle.setAttribute('aria-label', `${still || held ? 'Play' : 'Pause'} the films of the demo office`);
      for (const f of films) if (!on || f !== v) f.pause();
      if (!on) return;
      get(v);
      // (AbortError: something paused it while it started)
      v.play()?.catch((e) => { if (e?.name !== 'AbortError' && v === films[now]) { pictures(e?.name === 'NotAllowedError' ? 'blocked' : 'broken'); go(); } });
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const show = (i, asked = false) => {
      const v = films[i];
      now = i; seen = 0; again = 0;
      for (const [k, b] of buttons.entries()) { b.setAttribute('aria-pressed', String(k === i)); lines[k].value = 0; }
      if (asked) { held = false; if (still === 'blocked') pictures(''); if (v.currentTime) v.currentTime = 0; }
      if (still) { raise(i); tell(i, 0); } else {
        moments[i].classList.toggle('is-film', v.readyState > 1); moments[i].hidden = false; // under the one before it, until it has a picture (tick)
        if (asked && v.readyState < 2) raise(i); // … or with its first picture, which is there sooner
        if (top === i) tell(i, 0);
      }
      go();
      if (asked) $('moment-say').textContent = `${bubbles[i].textContent} ${buttons[i].dataset.say}: ${buttons[i].dataset.sum}.`;
    };
    toggle.type = 'button'; toggle.className = 'vid-toggle';
    toggle.addEventListener('click', () => { if (still) { pictures(''); held = false; } else held = !held; go(); });
    office.querySelector('.shot').append(toggle);
    for (const [i, b] of buttons.entries()) b.addEventListener('click', () => show(i, true));
    for (const [i, v] of films.entries()) v.addEventListener('ended', () => {
      if (i !== now || !on) return;
      // Firefox leaves out all up to the next whole picture when it is late with one. A film as short as these has none: it is at its end at once. So it goes on from where it was
      if (v.duration - seen > 0.5 && again < 3) { again += 1; v.currentTime = seen; go(); } else show((i + 1) % films.length);
    });
    for (const v of films) v.addEventListener('error', (e) => { if (e.target === v || !e.target.nextElementSibling) { bad.add(v); go(); } }, true); // (a file that it does not play asks for the next one)
    document.addEventListener('visibilitychange', go);
    calm.addEventListener?.('change', () => { if (calm.matches) { pictures('calm'); go(); } });
    if (!inView) new IntersectionObserver(([e]) => { inView = e.isIntersecting; go(); }, { threshold: 0.5 }).observe(office);
    if (!loaded) window.addEventListener('load', () => { loaded = true; go(); });
    if (calm.matches || navigator.connection?.saveData) pictures(calm.matches ? 'calm' : 'saver');
    go();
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
