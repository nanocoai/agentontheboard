# The Agent Office site

The public web page: <https://agentontheboard.dev>. Static files, built from `src/` and `site.config.json` by `build.mjs`. It has no
dependencies, no trackers and no analytics, and it loads nothing from another host.

| Address | What it is | Made from |
|---|---|---|
| `/` | the first page: what it is, the demo office in three short films, and the two ways to an office | `src/index.html`, `src/parts/` |
| `/start/` | "Set up your office": every step, for both ways, in words | `src/start.html`, `src/parts/` |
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

## How the pages are made

All pages have one look: `src/style.css`. No page has a style in its HTML, the letters are those of the visitor's own computer, and the
scripts only add to what stands there. Without them the first page shows a picture of the demo office, the films are pictures, and
`/start/` shows both ways.

- **The first screen** shows the demo office in three short films that go on like one: somebody's agent needs an OK and does not get it
  (`nudge`), its merge (`merge`), and the crane (`build`). They play round and round, and a button for each plays it from its start
  (`src/site.js`). They load after the page, one after the other, and rest outside the window, in another tab and behind their button.
  With less motion, a data saver or a browser that does not play them there are three pictures instead. What the frame says comes with
  the film's own seconds (`data-at`, `data-from`, `data-to`): change them with the film. The numbers of the bar, of the points and of
  the floors come from the demo's own files (`goal` in `build.mjs`), and `site/test` compares them.
- **The field for one's own repository** is behind "Or look at your own public repo". It takes a name or any address of GitHub
  (`repoIn` in `src/shell.js`).
- **`/start/`** shows one way at a time: the one in its address (`#hosted`, `#self`, `#team`), and else the managed one. The guides,
  the hub and running offices link these addresses, `#reads`, `#stuck`, and `#apps` on the first page: keep them.
- **`src/shell.js`** has the commands of the terminal that stood on the first page before, with their answers. The build takes its
  numbers, and a page only what it reads out of a repository's address.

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

- The first page has the way there, and so has the page for what is not there (`src/parts/repo.html`, `src/shell.js`).
- A new folder at the top of the site needs its name in `OURS` (`build.mjs`): else its address belongs to a repository. A test says so.
- On your computer: `node site/build.mjs --serve`, then http://127.0.0.1:8484/<owner>/<repo>, or http://localhost:4360/repo/?repo=<owner>/<repo>.

## Switches

All of them are in `site.config.json`, and `node site/build.mjs` says what each of them does to the page right now.

| Key | What it does |
|---|---|
| `site_url` | the page's `https://` address, for link previews and the sitemap. Empty: search engines are asked to stay away |
| `listed` | search engines may list the page |
| `worlds_open` | everybody may create an office at `worlds_hub`: "Managed" comes first, with its button and its steps. While it is `false`, "Self-hosted" comes first |
| `worlds_hub` | the hub's address |
| `sign_in` | what one signs in with there, in words: `GitHub or Google`, or only `Google` |
| `hosting` | the button "Deploy to Render". Without it, a link to each guide |
| `railway_template` | with `hosting`: the address of Railway's template, for a second button |
| `server_image` | the name of the server's image, such as `ghcr.io/owner/name`, without a version. Then one line with Docker starts the example office, on every page, in `office.txt` and in `llms.txt`; while it is empty, three lines with git do |
| `curl` | `curl agentontheboard.dev` answers with the house in letters (`routes` in `dist/vercel.json`). The page does not need it |
| `clubs_by_address` | the two clubs are in the build |
| `examples` | public repositories, as `owner/repo`, that stand under the field of the first page for whoever has none at hand |
| `repo`, `branch`, `made_by` | where the source is, and who is named in the footer |

## Check it

```sh
node --test site/test/*.test.mjs                                          # both states, every link, every number, every command
node site/build.mjs --serve --port 8610                                   # then, beside it:
node site/tools/check.mjs http://127.0.0.1:8610/ --out /tmp/site-check    # in a real browser; then /start/ and /start/#self
```

`tools/check.mjs` opens one page in headless Chrome (no packages; `CHROME_PATH` names another one) on a computer and on a phone with a
slow line. It checks what loads and how soon the first picture is there, names and headings, contrast on the drawn page, the
keyboard, the films of the demo office, the phone's layout, less motion, and that nothing fails. `--out` keeps its report and
pictures. `--repo-tree <a clone of this repository>` follows every link into the repository. Check the pages as they are, and with
`--launch-preview`.

## Pictures and films

Everything one sees on the page, in the README and in a link preview is the office itself. One command takes all of it again, on
whatever the office looks like today:

```sh
PW=<folder of playwright-core> node site/tools/pictures.mjs               # everything that is shown somewhere
PW=… node site/tools/pictures.mjs --list                                  # what there is
PW=… node site/tools/pictures.mjs front scenes/push                       # only these
PW=… node site/tools/pictures.mjs --draft front/build                     # a sheet to look at; nothing changes
```

It needs ffmpeg (with libsvtav1 and libx264) and cwebp. `tools/shots.js` says what happens in each shot. The office's clock belongs to
the film while it is filmed, so the same shot is the same film each time, on a slow computer, too.

- `src/media/front/`: the three films of the first screen (`waits`, `yes`, `build`), for computers and (`-tall`) phones: AV1 (`.webm`),
  H.264 (`.mp4`) and a still, which is the first picture of the film. `nudge`, `merged` and `crane` are the pictures for less motion,
  from the same films, and `desk` is the free desk at the end of the page. The whole house is in these films: take all three again
  when the demo gets another floor. A sentence on the page says what one finds on the new one, and a test says when that changes.
- `src/media/parts/`: the pictures and films of the parts below and of `/start/`. `src/media/top/day`: the house on the page for what is
  not there.
- `FILMS` and `PICTURES` in `build.mjs` list all of them with their words, and the build stops when a file is missing. Only what a page
  names goes into the build. The other groups of `--list` (`scenes`, `halls`, `evening` ...) are on no page now: a film of each deed
  of the office, for whoever wants to show one.
- `src/media/og-desks.jpg` and `og-house.jpg` (1200x630): what a link to the first page and to the demo shows (`tools/og.html`). `og.jpg`
  is the one of before, and it stays for the links that are out there.
- `docs/images/`: the four pictures of the repository's README.
- The logo is the app's icon. `pictures.mjs icons` makes `favicon.ico` and `apple-touch-icon.png` from it.

A picture waits until it is near the screen, and a film until half of it is on it. Every film that plays by itself has a pause button,
and people who ask their system for less motion get stills.

## Publish

Publish the page after the repository has the files that it links, never before. `node site/build.mjs`, then upload `site/dist/`
to any static host. Keep the cache time of the `index.html` files short; everything else carries a hash in its address or its folder.

The demo asks three things of the host. Vercel reads them from `dist/vercel.json`; another host needs the same:

- `/tower/**.bin` and `/clubs/**.bin` go out with `Content-Encoding: br`. Without it the office does not open.
- A page that was open before an upload still asks for the files of its own folder: send it the same file from today's folder.
- An address with two names that is no file of the site, `/<owner>/<repo>` and whatever follows, gets `/repo/index.html`.

`curl` in `dist/vercel.json` depends on who asks (the `user-agent`). Try it on a preview deployment before it goes out.

## Licences

- The code: Apache-2.0, see `LICENSE`. The small icons in the page are drawn for this site and are part of the code.
- The pictures and films: CC BY 4.0, credit "Agent Office contributors". Where the textures come from is in `web/CREDITS.md`.
- The letter on the picture of the demo's link and in the films is Nunito, by The Nunito Project Authors: SIL Open Font License 1.1
  (`src/media/nunito-OFL.txt`). The pages do not load it.
