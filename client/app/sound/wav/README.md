# Office sounds

Short sounds the app plays (`app/sound/sfx.gd`): rewards, level-ups, claps, knocks, hugs, the smack kit and more.
`client/tools/make-sounds.mjs` renders them from the web office's own sound recipes (WebAudio oscillators and
filtered noise), the same bytes on every run:

    node client/tools/make-sounds.mjs

Licence: the WAV files here are CC0-1.0 (public domain, https://creativecommons.org/publicdomain/zero/1.0/legalcode);
the tool that makes them is Apache-2.0 like the rest of the client's code.
