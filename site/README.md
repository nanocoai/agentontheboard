# The Agent Office site

The public web page for Agent Office: one static page, built from `src/` and `site.config.json` by `build.mjs`.
It has no dependencies, no trackers or analytics, and no remote fonts or scripts. After a build, everything the
page needs is in `dist/`.

## Look at it on your computer

```sh
node site/build.mjs --serve
```

Then open http://127.0.0.1:8484/ (`--port <n>` picks another port). It needs Node 20 or newer. The command builds
once and then serves, so run it again after an edit.

## Before the launch: fill the config

`site.config.json` is the one place for the page's addresses. They stay empty until the launch, except
`site_url` once the page is online before the launch.

| Key | When it is empty | Fill it with |
|---|---|---|
| `site_url` | The page asks search engines not to list it (`noindex`, and `Disallow: /` in robots.txt). No sitemap, and link previews get no picture. | The site's `https://` address |
| `listed` | (It is `false`.) With a `site_url`, link previews get their picture, and search engines are still asked not to list the page. | `true` at the launch: search engines may list the page, and there is a sitemap |
| `made_by` | (`name` and `url`.) With both, the page credits that team: the first badge at the top and a line in the footer. Empty: no credit. | The team's name and its `https://` page |
| `repo` | The "Source code" links go to the page's own open-source section. | The public repository's `https://` address |
| `branch` | (It is `main`.) | The branch the links to docs point at |
| `downloads.mac`, `.windows`, `.ios`, `.android` | The buttons and tags say "coming soon". | Each app's download or store page |

`node site/build.mjs` lists the keys that are still empty.

## Publish

Run `node site/build.mjs`, then upload `site/dist/` to any static host. The links to `style.css` and `site.js`
carry a hash of the file, so those two files (and `media/`) can be cached for a long time. Keep the cache time
of `index.html` short.

## The hero video

Until there is a video, the hero shows the evening office picture. To add a video, put these files in
`src/media/` and build again:

| File | What it is |
|---|---|
| `hero.mp4` | H.264, 1600x900 (or 1920x1080), no sound. Every browser plays it. |
| `hero.webm` | The same clip in AV1 or VP9 (smaller). The build reads its codec, so browsers that cannot play it take the MP4. |
| `hero-poster.jpg` | The first frame, shown before the video plays. Without it, the evening office picture is shown. |
| `hero-960.mp4` | Optional: a 960x540 copy for screens up to 960 px wide. |

One of `hero.mp4` and `hero.webm` is enough to turn the video on. It plays muted, on a loop, while it is on the
screen. People who ask their system for less motion get the poster and the player's controls instead. Keep the
big copy small (aim for under 8 MB).

## Clips in the sections

The shop, the padel match and the office in the afternoon and in the evening can each be a short clip instead of
a picture. Put `<name>.mp4` (H.264, 1280x720, no sound) in `src/media/`, with `<name>.webm` (the same clip in AV1
or VP9) and `<name>-poster.jpg` (its first frame) if you have them, and build again. The names are `shop`,
`padel`, `office-day` and `office-evening`. Like the hero, a clip plays muted, on a loop, while it is on the
screen, and without it the page shows the picture. Keep each one small (aim for under 3 MB).

The clips and the hero video are the app's own frames, from Godot's Movie Maker (`--write-movie`, 30 frames a
second), so they hold nothing but the app's picture. Each loops without a jump: its last 0.6 s fade into its
first frames. `--try-emotes=dance,cheer` (debug builds) makes the shop's stage person act out emotes in turn.

## Pictures

From the repository's top folder, `sh site/tools/make-media.sh` makes the pictures in `src/media/`. It needs
ffmpeg and cwebp, and Chrome for the share picture.

- The screenshots are the app's own pictures (its `--shots` option) of a made-up demo office, "Example Office":
  its people and agents are made up. Each ships as a 1600 px JPEG and WebP (the phone: 720x1280) plus a smaller
  WebP that the script makes; the score picture is cut down to its panel. To use new screenshots, run the
  script with a folder that holds `<name>-1600.jpg` and `.webp` (`office-evening`, `office-day`, `card`,
  `leaderboard`, `score`, `shop`, `padel`) and `phone-720.jpg` and `.webp`.
- The small characters are cut from the default pack's preview sheets (`packs/default/cast/*/preview.png`).
- The share picture for link previews (`og.jpg`, 1200x630) is `tools/og.html`, rendered with headless Chrome.
- The logo and favicon are the app's icon (`client/app/icon.svg`).

## Licences

- The code (`build.mjs`, the files in `src/` that are not pictures, and `tools/`): Apache-2.0, see `LICENSE`.
  The small icons in the page are drawn for this site and are part of the code.
- The pictures in `src/media/` show the default pack's characters and office: CC BY 4.0, credit "Agent Office
  contributors" (see `packs/default/LICENSE.md`). The office's textures are CC0 (Poly Haven).
- The logo is the app's icon, from `client/` (Apache-2.0).
