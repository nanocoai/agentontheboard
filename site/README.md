# The Agent Office site

The public web page for Agent Office: one static page, built from `src/` and `site.config.json` by `build.mjs`, and
"Walk in", the office itself with made-up people in it (below). It has no dependencies, no trackers or analytics, and
no remote fonts or scripts. After a build, everything is in `dist/`.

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

It builds into `site/dist-preview/` (never `site/dist/`) with `listed`, `hosting`, `install_guide`, `worlds` and
`worlds_open` on, and stand-in links (`https://example.com/placeholder/...`) for the links the config
does not have yet: the Mac and Windows downloads (and the hub, while `worlds_hub` is empty). A yellow bar at the top
says that it is a preview.

## "Walk in"

`dist/house/` and `dist/tower/` are the office from `web/public` in its two looks, with an office that lives in its page
(`web/demo`): no server, no sign-in, and nothing one does there leaves the browser. A colleague waits at the visitor's
desk, the answer brings the last litres, and the red button works. `web/DESIGN.md` says how that office is made.

- `build.mjs` puts the files of both pages in one folder named after what is in them (`dist/tower/<build id>/`), so a
  browser may keep them for good. `house/index.html` and `tower/index.html` name that folder, and say with `data-look`
  which look they open with. `?look=house` and `?look=tower` choose the other one, and so do the settings (for that visit).
  `?hour=day` and `?hour=evening` choose the light of the house; without it, it follows the visitor's clock.
- The light and the models (`.bin`) are stored compressed with Brotli, because hosts do not compress such files by
  themselves: 64 MB become 21 MB. Until it opens, the house loads 3 MB of them and the Tower 5 MB. Then the house loads
  3 MB more for the first floor one looks at, and 1 MB for its roof. See Publish for the header they need.
- It makes a build a few seconds longer: `--no-tower` builds the page alone. `OFFICE_WEB=<folder>` takes another `web/`.
- To work on it: `PORT=4360 node web/tools/serve.mjs`, then http://localhost:4360/house/ and `/tower/` show the files
  as they are, without a build.

## "Try it"

`dist/padel/` and `dist/soccer/` are the two clubs from `web/clubs/public`, each with a made-up club that lives in its page
(`web/clubs/demo`): no server, no sign-in. A friend asks the visitor to believe them, the visitor tells what they moved, the
last minutes fill the heart, and somebody rings the bell.

- Both pages share the files in `dist/clubs/<build id>/`, kept and compressed as the office's. Only what the two pages load is
  there: `web/clubs/tools/gather.mjs` finds it.
- They are part of the build while `worlds` is on, and `--no-tower` leaves them out as well.
- To work on them: `PORT=4385 node web/clubs/tools/try.mjs`, then http://localhost:4385/padel/ and `/soccer/`.

## Check it

```sh
node site/build.mjs --serve --port 8610
node site/tools/check.mjs http://127.0.0.1:8610/ --out /tmp/site-check [--repo-tree <a clone of the public repository>]
```

`tools/check.mjs` opens the page in headless Chrome (no packages; set `CHROME_PATH` if Chrome is not in the usual place)
on a computer (1440x900) and on a phone (390x844, slow 4G, a 4x slower CPU), and checks: the page's weight and its
largest paint, nothing loaded from elsewhere, no failed requests or script errors, alt text and labels, headings,
contrast (WCAG AA, measured on the drawn page), the keyboard (every control reached, with a focus ring), the phone
layout (nothing too wide, tap targets of 24 px, no text under 12 px), less motion, a pause button on each film that
plays by itself (and that it stops it), link previews and icons. It exits with status 1 when a check fails. `--out`
keeps its report and pictures of the page. `--repo-tree` checks each link into the public repository (files,
folders, headings, and `render.yaml` for the Render button) against that tree: see Publish.

Check the page as the config has it, and with the switches it will have next: the launch preview (`--launch-preview
--serve --port 8611`, then the check on port 8611) has every switch on.

## Before the launch: fill the config

`site.config.json` is the one place for the page's addresses. They stay empty until the launch, except
`site_url` once the page is online before the launch.

| Key | When it is empty | Fill it with |
|---|---|---|
| `site_url` | The page asks search engines not to list it (`noindex`, and `Disallow: /` in robots.txt). No sitemap, and link previews get no picture. | The site's `https://` address |
| `listed` | (It is `false`.) With a `site_url`, link previews get their picture, and search engines are still asked not to list the page. | `true` at the launch: search engines may list the page, and there is a sitemap |
| `made_by` | (`name` and `url`.) With both, the page credits that team: under the first words and in the footer. Empty: no credit. | The team's name and its `https://` page |
| `repo` | The "Source code" links go to the page's own section on running it (`#run`). | The public repository's `https://` address |
| `branch` | (It is `main`.) | The branch the links to docs point at |
| `downloads.mac`, `.windows`, `.ios`, `.android` | The tags say "coming soon". | Each app's download or store page |
| `hosting` | (It is `false`.) The page has no steps to host an office of one's own: nothing of them is in the page. It shows the test office in three lines. | `true` at the launch, once the public repository has `render.yaml` and `deploy/` (the button needs them) and one real run of the path has worked: the three steps with the "Deploy to Render" button, under the three lines |
| `railway_template` | With `hosting` on, the steps link Railway's guide (`deploy/railway`). | Railway's template page (`https://railway.com/deploy/...`), once there is one: the steps get a "Deploy on Railway" button |
| `worlds` | `false`: the page has no clubs ("Off work, it is a club."): nothing of them is in the page, their films in `src/media/worlds/` stay out of `dist/`, and there is no "Try it" (`dist/padel/`, `dist/soccer/`). | (It is `true`.) The section shows the padel and the soccer club, and one can step into both. Its end follows `worlds_open` |
| `worlds_open` | (It is `false`.) With `worlds` on, the clubs are "By invitation for now", with what to do with a friend's link, and the page links no hub. | `true` when the hosted worlds open to everyone (a sign-in that needs no invite), with `worlds_hub`: "Open your office" is the first and the last button of the page, and the clubs end with "Start a club"; each leads to the hub |
| `worlds_hub` | With `worlds` and `worlds_open` on, the build stops: the buttons need it. Until then the page does not use it. | (It has the hub's address.) The hub's `https://` address, where people sign in and open an office or a club |
| `install_guide` | Nothing on how to open the apps the first time. | (It is `true`.) "Nothing to install." shows how to open the unsigned apps the first time, with the words of `docs/install-apps.md` for the download area (copied into `src/index.html`: keep them the same; the build test compares their buttons and order), and "How to install" by the downloads leads there. Each platform's steps show only once its download has a link (`downloads.mac`, `downloads.windows`), so the page has no steps while the apps are "coming soon" |

`node site/build.mjs` lists the keys that are still empty, and says what `worlds` and `worlds_open` show.
`node --test site/test/build.test.mjs` builds copies of the site with the switches off and on, the launch
preview and "Walk in", and checks each page. It also compares the page with the game: the points with `server/rules/default.yaml`,
the postcards with the game's places, the install steps with `docs/install-apps.md` (CI: `.github/workflows/site.yml`).

## Publish

Upload the page only after the public repository's sync, never before: the page describes and links what the
repository has after it, and links its files (with `hosting` on also `render.yaml` and `deploy/`). Check each link against the repository as it is published:
clone it, then `node site/tools/check.mjs <address> --repo-tree <the clone>` (before a sync, a tree of what the sync
will publish works too). A link to a missing file, folder or heading fails the check.

Run `node site/build.mjs`, then upload `site/dist/` to any static host. The links to `style.css` and `site.js`
carry a hash of the file, so those two files (and `media/`) can be cached for a long time. Keep the cache time
of `index.html`, `house/index.html`, `tower/index.html`, `padel/index.html` and `soccer/index.html` short.

"Walk in" and "Try it" ask two things of the host. Vercel reads them from `dist/vercel.json`, which the build writes; another host
needs the same rules:

- `/tower/**.bin` and `/clubs/**.bin` go out with `Content-Encoding: br`. Without it the office and the clubs do not open.
- A page that was open before a new upload still asks for the files of its own folder: send it the same file from
  today's folder. Everything in such a folder can be cached for good.

After an upload, open `/house/`, `/tower/`, `/padel/` and `/soccer/` once: it is the quickest way to see that both work.

## One day in the house

The page is one day: the morning at the top, the evening further down, space, the night at the clubs, and a new morning. Each part
has a class with its colours (`style.css`): `.hour` has the light of the visitor's clock, `.eve`, `.space`, `.dusk` and `.sea` are
always the same.

- **The light.** Day from seven to six by the visitor's clock, as in the house itself: a few lines in the page's head set
  `<html data-hour>` before anything is drawn, and ask for the first picture of that light. The lamp in the first picture changes it
  (`site.js`). After that "Walk in" opens the house in the same light (`house/?hour=evening`). Without a script it is day.
- **The colours around the house** (`--cream`, `--blue` in `style.css`) are the ones that the game has around it, so the films stand
  on the page without an edge. If the game's change, change them here, in `index.html` and in `site.js` (`theme-color`).
- **The tall house** (`strip()` in `build.mjs`): one house with 24 floors by day, and the same one in the evening over it, seen
  through a soft mask, so that the lamps go on floor by floor on the way down. Both are pictures in tiles, `src/media/house/`,
  the same to the pixel but for the light. Only the tiles that one can see load. The small lift beside it is a part of the page:
  it stays at one height of the window, says at which floor it is, and has a line for each floor (`SAYS` in `site.js`, as many as
  there are floors: the build test counts).

## The films

Every film on the page is the game itself, recorded picture by picture from a test office with made-up people. The
scripts that record and encode them are in `web/tools/trailer` (its README says how). `FILMS` in `build.mjs` lists
them with their sizes and what one sees. Each is in `src/media/films/`, and the clubs' three (`whale`, `court`, `ring`) are in
`src/media/worlds/`, which the build leaves out while `worlds` is off (`web/clubs/tools/films` records those):

| File | What it is |
|---|---|
| `<name>.webm` | AV1, 1440x810 (the first one 1600x900), no sound |
| `<name>.mp4` | the same film in H.264, 1280x720, for browsers without AV1 |
| `<name>.webp`, `<name>.jpg` | its first picture: the still under the film |
| `<name>-tall.webm`, `.mp4`, `.webp` | an upright cut, recorded upright, for windows that `tall` in `FILMS` names |

- The still is a picture under the film, not the film's `poster`: a browser loads a poster at once, for every film
  on the page. The stills wait until they are near the screen (`loading="lazy"`), and a film loads when it is on the
  screen (`preload="none"`). Only the first picture is asked for at once, by the script in the page's head.
- The house at the top and at the end is there twice, `hero` by day and `evening`: the same camera, the same moment, another
  light. Only the one that is on loads.
- `site.js` plays a film while it is on the screen, muted, again and again, with a pause button in its corner. The
  launch plays once, when somebody presses the red button on its picture.
- People who ask their system for less motion get the still with the browser's own controls. Without the script the
  films stay hidden and the stills show.
- The window for the upright cut is written once in `build.mjs` (`NARROW`, `UPRIGHT`); `style.css` has the same
  windows for the shape of the box, and the build test compares them.

The build stops when a file of a film is missing. Keep each file under 6 MB (the test says so).

**The film with sound** ("Watch the film", all the worlds in a good minute) is too big for the repository. It is in
`site/film/`, which git leaves alone: `whole.webm`, `whole.mp4` and the upright `whole-tall.webm`, `whole-tall.mp4`. With
them the page has its link and `site.js` opens it over the page; without them there is no link, and the build says so. So
whoever publishes the page makes them first (or gets them from whoever published last):

    bash web/clubs/tools/films/whole.sh shoot && bash web/clubs/tools/films/whole.sh shoot tall
    bash web/clubs/tools/films/whole.sh sound
    bash web/clubs/tools/films/whole.sh cut && bash web/clubs/tools/films/whole.sh cut tall

## Pictures

From the repository's top folder, `sh site/tools/make-media.sh` makes the smaller copies of the pictures, the share
picture and the icons. It needs ffmpeg and cwebp, and Chrome for the share picture and the icons.

- `src/media/places/`: one postcard for each of the game's eight places (`web/public/office/places.js`), in its order and
  with its words: the build test compares them. From `web/tools/trailer/places.js`.
- `src/media/shop/`: what is in the shop, from the house.
- `src/media/house/`: the tall house, in five tiles for each light, 1120 and 640 px wide (`web/tools/trailer`).
- `src/media/faces/`: three robots, each as a strip of five faces from the game's own screens
  (`web/public/screens/faces`). They look up and smile when you come near.
- `src/media/og.jpg` (1200x630), the picture that a link to the page shows, is `tools/og.html` in headless Chrome. So are
  `og-house.jpg`, `og-tower.jpg`, `worlds/og-padel.jpg` and `worlds/og-soccer.jpg`, for links to `/house/`, `/tower/`, `/padel/`
  and `/soccer/`.
- The logo and favicon are the app's icon (`client/app/icon.svg`); `favicon.ico` (32x32, for browsers that do not
  take the SVG) and `apple-touch-icon.png` (180x180, for a phone's home screen; `tools/touch-icon.html`) are
  rendered from it.
- `src/media/nunito.woff2` is the page's letter, with its licence next to it. The build test finds a file in
  `src/media/` that nothing uses.

## Licences

- The code (`build.mjs`, the files in `src/` that are not pictures, `test/` and `tools/`): Apache-2.0, see `LICENSE`.
  The small icons in the page are drawn for this site and are part of the code.
- The films, postcards, pictures and faces in `src/media/` show the house and the Tower: CC BY 4.0, credit "Agent Office contributors".
  The films in `src/media/worlds/` show the clubs: the same licence and credit. Where the models, pictures and textures of
  both come from is in `web/CREDITS.md`. The page's footer says so.
- The letter is Nunito, by The Nunito Project Authors: SIL Open Font License 1.1 (`src/media/nunito-OFL.txt`).
- The logo is the app's icon, from `client/` (Apache-2.0).
