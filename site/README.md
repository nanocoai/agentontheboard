# The Agent Office site

The public web page: <https://agentontheboard.dev>. Static files, built from `src/` and `site.config.json` by `build.mjs`. It has no
dependencies, no trackers and no analytics, and it loads nothing from another host.

| Address | What it is | Made from |
|---|---|---|
| `/` | the page: a terminal, and beside it the office that does what one types | `src/index.html`, `src/shell.js`, `src/terminal.js`, `src/site.js` |
| `/start/` | "Get your office": every step, for both ways, in words | `src/start.html`, `src/parts/` |
| `/house/` | the demo: the real office, with made-up people | `web/public`, `web/demo` |
| `/<owner>/<repo>` | any public repository of GitHub, as an office: its people and their last work | `web/public`, `web/demo` (`repo.js`) |
| `/404` | this floor does not exist | `src/404.html` |
| `/office.txt` | the house in letters, for whoever comes with `curl` | `letters.mjs`, `office.mjs` |
| `/llms.txt`, `/robots.txt` | for machines | `letters.mjs`, `build.mjs` |

## Look at it on your computer

```sh
node site/build.mjs --serve                       # http://127.0.0.1:8484 (--port <n>)
node site/build.mjs --serve --no-tower            # the pages alone, without the demo: ready in a second
node site/build.mjs --launch-preview --serve      # with every switch of the launch on, into site/dist-preview
```

It needs Node 20 or newer. The command builds once and then serves: run it again after a change.

## The terminal and the office beside it

`src/shell.js` knows every command and what it answers. It has no page in it, so the tests can type. A command may name a scene, and
the scene is shown in the best way that the visitor's computer has (`src/terminal.js`):

1. **The office itself**, live, in a frame: `house/?stage&bare`, on a strong computer, once the page is quiet.
   `web/demo/stage.js` has the deeds: `push` lets Ben come over with an hourglass, `build` calls the crane.
2. **A short film** of the same deed, on a phone and wherever 3D does not run (`src/media/scenes/`).
3. **A still picture**, with less motion or a data saver, and while the rest is on its way.

What the terminal says about points, floors and halls comes from the office's own files, and `site/test` compares them. Its light is
the visitor's: day from seven to six, or the other one with `lights off` and with the lamp.

## The demo

`dist/house/` is the office from `web/public` with an office that lives in its page (`web/demo`): no server, no sign-in, and nothing
one does there leaves the browser. A small sign says so all the time. `web/DESIGN.md` says how the office itself is made.

- `?hour=day` and `?hour=evening` choose the light; without it, the visitor's clock does. `/tower/`, an address of before, shows the
  house too. `dist/padel/` and `dist/soccer/` are the two clubs (`clubs_by_address`). Nothing on the page links them.
- `build.mjs` puts the files into one folder named after what is in them (`dist/tower/<build id>/`), so a browser may keep them for
  good. The light and the models (`.bin`) are stored compressed with Brotli, because hosts do not compress such files by themselves.
- To work on it: `PORT=4360 node web/tools/serve.mjs`, then http://localhost:4360/house/ shows the files as they are.

## Any public repository, as an office

`agentontheboard.dev/<owner>/<repo>` is the address on GitHub with another name in front. The page is one file, `dist/repo/index.html`; the
visitor's browser asks `api.github.com` for what everybody may see there, and nothing of it comes to this site. GitHub answers sixty
questions an hour to one internet connection. A repository takes two of them (and two of its search, which it counts apart: ten a
minute), and a page that stays open takes three in the first quarter of an hour and then six an hour. When they are used up, for
everybody behind that connection, the office opens with the search alone: without who waits for whom, and the page says until when.
`web/DESIGN.md` says what it reads, and what it never says about anybody.

- The front page, the start page and the terminal have the way there (`src/parts/repo.html`, `src/shell.js`).
- A new folder at the top of the site needs its name in `OURS` (`build.mjs`): else its address belongs to a repository. A test says so.
- On your computer: `node site/build.mjs --serve`, then http://127.0.0.1:8484/<owner>/<repo>, or http://localhost:4360/repo/?repo=<owner>/<repo>.

## Switches

All of them are in `site.config.json`, and `node site/build.mjs` says what each of them does to the page right now.

| Key | What it does |
|---|---|
| `site_url` | the page's `https://` address, for link previews and the sitemap. Empty: search engines are asked to stay away |
| `listed` | search engines may list the page |
| `worlds_open` | everybody may create an office at `worlds_hub`: "We host it" comes first, with its button and its steps. While it is `false`, "You host it" comes first, and one sentence says that hosted offices open soon |
| `worlds_hub` | the hub's address |
| `sign_in` | what one signs in with there, in words: `GitHub or Google`, or only `Google` as long as the hub has no button for GitHub |
| `hosting` | the button "Deploy to Render", once the public repository has `render.yaml` and `deploy/`. Until then, a link to each guide |
| `railway_template` | with `hosting`: the address of Railway's template, for a second button |
| `server_image` | the name of the server's image once everybody may download it, such as `ghcr.io/owner/name`, without a version. Then one line with Docker starts the example office, on every page, in `office.txt` and in `llms.txt`; while it is empty, three lines with git do |
| `curl` | `curl agentontheboard.dev` answers with the house in letters (`routes` in `dist/vercel.json`). The page does not need it |
| `clubs_by_address` | the two clubs are in the build |
| `repo`, `branch`, `made_by` | where the source is, and who is named in the footer |

## Check it

```sh
node --test site/test/*.test.mjs                                          # both states, every link, every number, every command
node site/build.mjs --serve --port 8610                                   # then, beside it:
node site/tools/check.mjs http://127.0.0.1:8610/ --out /tmp/site-check    # in a real browser
```

`tools/check.mjs` opens the page in headless Chrome (no packages; `CHROME_PATH` names another one) on a computer and on a phone with a
slow line. It checks what loads and how soon the first picture is there, names and headings, contrast on the drawn page, the
keyboard, the phone's layout, less motion, and that nothing fails. `--out` keeps its report and pictures. `--repo-tree <a clone of the
public repository>` follows every link into the repository. Check the page as it is, and with `--launch-preview`.

## Pictures and films

Everything one sees on the page, in the README and in a link preview is the office itself. One command takes all of it again, on
whatever the office looks like today:

```sh
PW=<folder of playwright-core> node site/tools/pictures.mjs               # everything, about half an hour
PW=… node site/tools/pictures.mjs --list                                  # what there is
PW=… node site/tools/pictures.mjs top scenes/push                         # only these
PW=… node site/tools/pictures.mjs --draft build                           # a sheet to look at; nothing changes
```

It needs ffmpeg (with libsvtav1 and libx264) and cwebp. `tools/shots.js` says what happens in each shot. The office's clock belongs to
the film while it is filmed, so the same shot is the same film each time, on a slow computer, too.

- `src/media/top/`: the house beside the terminal, by day and in the evening, for computers and (`-tall`) phones.
- `src/media/scenes/`: a film for each command, in both lights: AV1 (`.webm`), H.264 (`.mp4`) and a still. `build` has one for each
  floor that the terminal offers (`build-cinema`), so take them again when the office has a new kind of floor.
- `src/media/parts/`: the pictures of the parts below. `FILMS`, `PICTURES` and `SCENES` in `build.mjs` list them all with their words,
  and the build stops when a file is missing. The three floors to pick from are those of the terminal (`FLOORS`): a new one shows
  up as soon as it has its picture. Only what a page names goes into the build.
- `src/media/og.jpg` and `og-house.jpg` (1200x630): what a link to the page and to the demo shows (`tools/og.html`).
- `docs/images/`: the four pictures of the repository's README.
- The logo is the app's icon. `pictures.mjs icons` makes `favicon.ico` and `apple-touch-icon.png` from it.

A picture waits until it is near the screen, and a film until it is on it. Every film that plays by itself has a pause button, and
people who ask their system for less motion get stills.

## Publish

Publish the page after the public repository's sync, never before: it links files there. `node site/build.mjs`, then upload `site/dist/`
to any static host. Keep the cache time of the `index.html` files short; everything else carries a hash in its address or its folder.

The demo asks three things of the host. Vercel reads them from `dist/vercel.json`; another host needs the same:

- `/tower/**.bin` and `/clubs/**.bin` go out with `Content-Encoding: br`. Without it the office does not open.
- A page that was open before an upload still asks for the files of its own folder: send it the same file from today's folder.
- An address with two names that is no file of the site, `/<owner>/<repo>` and whatever follows, gets `/repo/index.html`.

`curl` in `dist/vercel.json` depends on who asks (the `user-agent`). Try it on a preview deployment before it goes out.

## Licences

- The code: Apache-2.0, see `LICENSE`. The small icons in the page are drawn for this site and are part of the code.
- The pictures and films: CC BY 4.0, credit "Agent Office contributors". Where the textures come from is in `web/CREDITS.md`.
- The letter is Nunito, by The Nunito Project Authors: SIL Open Font License 1.1 (`src/media/nunito-OFL.txt`).
