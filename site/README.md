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

To see the page as it will be at the launch, without changing the config:

```sh
node site/build.mjs --launch-preview --serve --port 8611
```

It builds into `site/dist-preview/` (never `site/dist/`) with `listed`, `hosting`, `browser`, `install_guide`,
`worlds` and `worlds_open` on, and stand-in links (`https://example.com/placeholder/...`) for the links the config
does not have yet: the Mac and Windows downloads (and the hub, while `worlds_hub` is empty). A yellow bar at the top
says that it is a preview.

## Check it

```sh
node site/build.mjs --serve --port 8610
node site/tools/check.mjs http://127.0.0.1:8610/ --out /tmp/site-check [--repo-tree <a clone of the public repository>]
```

`tools/check.mjs` opens the page in headless Chrome (no packages; set `CHROME_PATH` if Chrome is not in the usual place)
on a computer (1440x900) and on a phone (390x844, slow 4G, a 4x slower CPU), and checks: the page's weight and its
largest paint, nothing loaded from elsewhere, no failed requests or script errors, alt text and labels, headings,
contrast (WCAG AA, measured on the drawn page), the keyboard (every control reached, with a focus ring), the phone
layout (nothing too wide, tap targets of 24 px, no text under 12 px), less motion, a pause button on each video that
plays by itself (and that it stops it), link previews and icons. It exits with status 1 when a check fails. `--out`
keeps its report and pictures of the page. `--repo-tree` checks each link into the public repository (files,
folders, headings, and `render.yaml` for the Render button) against that tree: see Publish.

Check the page as the config has it, and with the switches it will have next: the launch preview (`--launch-preview
--serve --port 8611`, then the check on port 8611) has every switch on, so it shows the "Start a world" section with
its button (`worlds_open` on).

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
| `hosting` | (It is `false`.) The page has no "Host your office" section: nothing of it is in the page, and the "Host your office" buttons go to the server section. | `true` at the launch, once the public repository has `render.yaml` and `deploy/` (the button needs them): the section (07, or 08 with `worlds` on) with its three steps and the "Deploy to Render" button, after the server section |
| `railway_template` | With `hosting` on, the section links Railway's guide (`deploy/railway`). | Railway's template page (`https://railway.com/deploy/...`), once there is one: the section gets a "Deploy on Railway" button |
| `browser` | (It is `false`.) The Apps section says the office in a browser is "coming soon", with a link to try the demo from the source. | `true` only when both hold: decision 93 (#42, the office at `/play`) is merged, and the deploy templates run the published image, which serves `/play` (today they build the server without the app's web build, so the offices that the page's three steps make have no `/play`): the launch day at the earliest. Then the card says so, the hero's "Browser" chip loses its "soon", the Apps section shows the office in a browser, and the hosting steps and the FAQ mention it |
| `worlds` | `false`: the page has no "Start a world" section: nothing of it is in the page, and its pictures in `src/media/worlds/` stay out of `dist/`, so the build is the same as without the section. | (It is `true`.) The section (06), after Padel, tells a group of friends what a world is (a soccer club, a padel club or an office), what they do in it and how it starts, and the footer has a "Worlds" link. The sections after it move one number down. Its end follows `worlds_open` |
| `worlds_open` | (It is `false`.) With `worlds` on, the section ends with "Opening soon", says that a new person needs an invite link until then, and the page links no hub. | `true` when the hosted worlds open to everyone (a sign-in that needs no invite, and the apps), with `worlds_hub`: the section ends with a "Start a world" button that leads to the hub. The rest of the page stays the same |
| `worlds_hub` | With `worlds` and `worlds_open` on, the build stops: the "Start a world" button needs it. Until then the page does not use it. | (It has the hub's address.) The hub's `https://` address, where people sign in and start a world |
| `install_guide` | Nothing on how to open the apps the first time. | (It is `true`.) The Apps section shows how to open the unsigned apps the first time, with the words of `docs/install-apps.md` for the download area (copied into `src/index.html`: keep them the same; the build test compares their buttons and order), and "How to install" links by the downloads lead there. Each platform's steps show only once its download has a link (`downloads.mac`, `downloads.windows`), so the page has no steps while the apps are "coming soon" |

`node site/build.mjs` lists the keys that are still empty, and says what `worlds` and `worlds_open` show.
`node --test site/test/build.test.mjs` builds copies of the site with the switches off and on (the "Start a world"
section in both states of `worlds_open`), and the launch preview, and checks each page (CI:
`.github/workflows/site.yml`).

## Publish

Upload the page only after the public repository's sync, never before: the page describes and links what the
repository has after it. Even with every switch off it links files that the public repository may not have yet
(the board guide `docs/board.md`, `docs/self-hosting-by-hand.md`, the web build's part of `client/README.md`), and
with `hosting` on also `render.yaml` and `deploy/`. Check each link against the repository as it is published:
clone it, then `node site/tools/check.mjs <address> --repo-tree <the clone>` (before a sync, a tree of what the sync
will publish works too). A link to a missing file, folder or heading fails the check.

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

The poster is not the video's `poster` attribute (a browser loads that at once, for every video on the page): the
page puts it as a picture under the video, which shows it until the video plays. Below the hero the picture waits
until it is near the screen (`loading="lazy"`). `hero-poster.webp` and `hero-poster-960.webp` (made by
`tools/make-media.sh` from the JPEG) are the copies a browser takes; the same goes for each clip's poster. The
videos have no controls in the HTML, because a video with controls and no frame draws a grey box over the
picture: `site.js` adds them when a video will not play by itself (less motion, or a browser that refuses), with
the loaded picture as its poster. Without the script the videos stay hidden and the pictures show.

## Clips in the sections

The shop, the padel match and the office in the afternoon and in the evening can each be a short clip instead of
a picture. Put `<name>.mp4` (H.264, 1280x720, no sound) in `src/media/`, with `<name>.webm` (the same clip in AV1
or VP9) and `<name>-poster.jpg` (its first frame) if you have them, and build again. The names are `shop`,
`padel`, `office-day` and `office-evening`. Like the hero, a clip plays muted, on a loop, while it is on the
screen, and without it the page shows the picture. Keep each one small (aim for under 3 MB).

The three steps of "Host your office" each have a clip at the top of their card: `host-deploy` (a terminal:
Docker Compose starts an office and its log prints the setup link), `host-setup` (the setup pages) and
`host-invite` (the invite link and the invite page), each 960x600 (8:5), with its `.webm` and `-poster.jpg`.
Without a clip the card has none. They show a made-up office ("Northwind Studio") on a test server; the steps on
GitHub itself are a plain label, never GitHub's pages. Keep each one under 500 KB.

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
- The board's pictures show a made-up office, "Harbor Studio", with made-up people: `board-app.jpg` (1600x900) is
  the app's Board panel, and `board-phone.jpg` (540x1227) the same thread on the board page in a phone's browser,
  taken with headless Chrome. `browser.jpg` (1440x900, shown only with `browser` on) is the web build of the app
  in headless Chrome, with the demo office. Their JPEGs are copied in by hand; the script makes their WebP copies.
- The "Start a world" section (`worlds` on) has a picture for each kind of world, chosen in `build.mjs`
  (`WORLD_PICTURES`: one line each, with the file, its size and what it shows): `worlds/soccer.jpg`,
  `worlds/padel.jpg` and `worlds/office.jpg` (1600x900), the three worlds by day, rendered from the game as one set
  (the hub's world cards show the same pictures). `sh site/tools/make-media.sh --worlds <a folder with soccer.jpg,
  padel.jpg and office.jpg>` (16:9, at least 1600 px wide) makes them and their WebP copies, and leaves the other
  pictures as they are. A picture that only this section shows goes in `src/media/worlds/`, which the build leaves
  out while `worlds` is off.
- The small characters are cut from the default pack's preview sheets (`packs/default/cast/*/preview.png`).
- The share picture for link previews (`og.jpg`, 1200x630) is `tools/og.html`, rendered with headless Chrome.
- The logo and favicon are the app's icon (`client/app/icon.svg`); `favicon.ico` (32x32, for browsers that do not
  take the SVG) and `apple-touch-icon.png` (180x180, for a phone's home screen; `tools/touch-icon.html`) are
  rendered from it with headless Chrome by `tools/make-media.sh`.

## Licences

- The code (`build.mjs`, the files in `src/` that are not pictures, `test/` and `tools/`): Apache-2.0, see `LICENSE`.
  The small icons in the page are drawn for this site and are part of the code.
- The pictures in `src/media/` show the default pack's characters and office: CC BY 4.0, credit "Agent Office
  contributors" (see `packs/default/LICENSE.md`). The office's textures are CC0 (Poly Haven). The world pictures in
  `src/media/worlds/` also show the soccer pack's club ground, the padel pack's club and the athletes pack's robot
  player (`packs/soccer/LICENSE.md`, `packs/padel/LICENSE.md`, `packs/athletes/LICENSE.md`): CC BY 4.0, the same credit,
  with CC0 textures from Poly Haven and ambientCG. The page's footer says so while `worlds` is on.
- The logo is the app's icon, from `client/` (Apache-2.0).
