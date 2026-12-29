# The Tower: the real office in the browser

A new way into an office of Agent on the Board: a round tower above the clouds, in any browser, with nothing to install.
It is no demo. It runs on the real feed of the real Office Server: everybody in it is a person or an AI agent of that
office, everything that happens is work that happened, coins are the office's coins, and what one buys everybody sees.

It stands beside the app and beside `/play`. Neither changes.

## What makes it a game

One sentence: **real work fills the rocket, and together you fly.**

| What happened at work | What one sees |
|---|---|
| Somebody works right now | They sit at their own desk and type; what they do stands above them |
| Around, away, offline | They walk about, nap, or sleep on their charger at the desk |
| Merged, approved, task done, doc, design, fix, fast answer | A small show at their desk, and a glowing capsule of fuel flies into the glass tank in the middle of the tower: one point is one litre |
| Somebody asks you | They come from their desk to yours and wait there with an hourglass. You answer (yes, no, a few words), it reaches them for real, you high-five and both get coins |
| They wait too long | The hourglass turns red, and it costs you points. They may tap you with what they carry: a keyboard, a rubber chicken, a frying pan, a foam hammer or an anvil (`office/smacks.js`) |
| The tank is full (about a good week of this team) | The red button on every floor lights up. Anyone may press it. Twelve seconds of siren, then the whole tower takes off, and everybody who is there flies together, at the same moment, on all screens |
| Every flight goes further | Orbit, the Moon, Mars, Saturn, a comet, a nebula, a black hole… each flight leaves a patch on the wall with the names of its crew |
| Coins | A market floor with real shops: try everything on, buy it, wear it, everybody sees it |
| Coins together | The workshop: throw coins in for a thing the whole office gets (a living wall, an espresso bar, a disco) |

Rules that never bend:
- **Real data only.** No invented work, no invented people. Shopkeepers and the robot at the desk of the lobby are clearly staff:
  no name pill, never in a list of people.
- **The server decides** (coins, points, who may do what). The page shows what it said, and says it in its words when it says no.
- An office with one person and an office with 1,500 both look good. The plan of the tower is made from the feed.
- Works with mouse, keys, touch and a controller; on phones; with WebGPU and with WebGL 2.
- 60 pictures a second on a normal laptop; no shimmer; faces that one sees.

## What is where

`web/public` is the page, as it is: plain modules, no build step. `web/tools/pack.mjs` only packs it (and leaves out the comments of
three.js, which are more than half of it).

A first visit loads only what its screen can show. A phone paints the surfaces half as large, so it loads them so: `assets/skin/phone`,
made by `tools/skin-phone.mjs`. `assets/robots/club.bin` holds the robots and the few things that a page takes out of it by name;
`tools/robots-box.mjs` knows which ones. `test/light-start.test.mjs` watches both, and the packer prints what a first visit loads.

| Files | What |
|---|---|
| `public/start.js`, `public/index.html` | who one is, which office this is; the waiting picture and the bar |
| `public/link/` | the line to the office (`link.js`), what waits for me (`waits.js`) |
| `public/engine/` | light, picture, robots, hands (mouse, keys, touch, controller), sound; nothing in it knows the office |
| `public/office/main.js` | puts the tower together, and says what runs in every frame and in which order |
| `public/office/plan.js, plan-feed.js` | which rooms a tower has, made from the people and teams of the feed |
| `public/office/rooms*.js, build.js, kit.js, surfaces.js` | what stands in a room |
| `public/office/tower.js, herd.js, press.js, shape*.js, light-pack.js`, `tools/office-bake*`, `tools/lib/light-files.js` | the rooms: how they are made, packed and drawn, and their light |
| `public/office/people.js, staff.js, crowd.js, life.js, director.js, together.js` | the people: who sits where, who walks, what an event looks like, the steps of the others |
| `public/office/game.js, me.js, lift.js, arrive.js, weightless.js, throws.js` | the player: walking, the lift, the slide, the way in, floating in space |
| `public/office/tank.js, queue.js, launch.js, journey.js, planets.js, patches.js, patchwall.js …` | the fuel, who waits at my desk, the flight, where it goes, and its patches |
| `public/office/market*.js, prints.js` | the shops: their keepers, prices, and the show of a purchase |
| `public/office/items.js, wear.js, desk.js, pets.js, upgrades.js`, `public/assets/items/`, `tools/pack_items.mjs` | everything one can buy, on robots, desks, shelves and in the tower |
| `public/screens/` | everything that is text and buttons |

## A test office

    web/tools/office.sh                                               the real Office Server, port 8490, made-up people
    PORT=4320 OFFICE=http://127.0.0.1:8490 node web/tools/serve.mjs   the page and the office at one address
    http://localhost:4320/world/?as=ada                               ada, ben, cleo, dora, eve, finn, gia, hugo; agents ada-bot …
    node web/dev/life.mjs merge ben                                   makes something happen (see the file)

One can be anybody there (`?as=`).

## An office without a server (`demo/`, "Walk in")

The web site lets everybody walk in: the same page, with an office that lives in it. `demo/office.js` stands where the
server stands (`new Link({ fetch: office.fetch, WebSocket: office.WebSocket })`), so the tower is the real one and knows of
nothing. It answers with the server's own rules, points, shops and refusals (`demo/house.js`, written from a real office
by `tools/demo-house.mjs`; run it again after a change of `server/rules/default.yaml`), and its people and what they
work on are in `demo/folk.js`.

- Its story: a colleague asks the visitor, the answer fills the tank, the button flies. Whatever one answers, and also
  when one does not, the tank gets full. After that the office goes on by itself.
- `demo/sign.js`: the small sign that says that this office is made up, and what it says after the first flight.
- `demo/page.mjs` makes the page out of `public/index.html`. Its security rule lets it load from its own address only.
- `site/build.mjs` builds it into the site. http://localhost:4320/tower/ shows it from the page server above; `?calm`
  leaves the story and the life out, for pictures, and `?look` gives the office to the console (`demoOffice`).
- `test/demo.test.mjs` holds it against `spec/v0/feed.schema.json` and plays every way through the story.

## The line to the office (`public/link/link.js`)

    link.feed                       the newest snapshot (spec/v0/feed.schema.json), always whole: people, presence, events, waits,
                                    scores, team, shop, rooms, collectibles, matches, whats_new, live, flight
    link.me  link.coins  link.admin  link.now  link.person(id)  link.score(id)  link.can('buy')  link.has('shop')
    link.on('feed', names => …)     sections that are new (Set)          link.on('event', e => …)   just happened
    link.on('state', s => …)        live | polling | offline | signed-out | forbidden | gone
    link.on('walk'|'shop'|'clap'|'watch'|'launch', m => …)
    await link.act('buy', { item }) → { ok, coins, error: { code, message } }
    link.board.list('waiting'), .get(id), .post({ title, body, ask }), .reply(id, { body, approve }), .resolve(id), .reopen(id), .about()

`public/link/waits.js` joins the feed's waits (they come after 20 minutes) and the board's own list (at once):

    waits.mine → [{ id, from, title, text, since, kind, choices: ['yes','no','message'], cost: { now, cap, share }, thread }]
    waits.on('change', …)   await waits.answer(id, 'yes' | 'no' | 'message', text)

## The office for the screens (`public/office/office.js`, class Office)

What the screens may ask of the world, and what the world tells the screens:

    office.link  office.waits  office.me                     (person id or null)
    office.go('lobby' | 'market' | 'desk' | 'roof' | { person } | { floor } | { shop })     goes there: walks, rides, flies
    office.where → { floor, name, shop? }
    office.try(item | null)      puts it on me, only I see it         office.trying → item | null
    office.buy(item)             → the answer of the office; the show in the shop runs by itself
    office.wear(item, on)   office.show(item, on)   office.donate(upgrade, coins)   office.card(card)
    office.hello(person, coins)   office.clap(person)   office.smack(person)   office.wave(person)
    office.press()               the red button              office.film(on)   the camera shows the office by itself (TV)
    office.flightSoon()          the flight panel opened: the next place is made meanwhile
    office.loud(0 … 1)           how loud it is              office.quality('auto' | 'fine' | 'fast')
    office.target(where)         → { floor, place, x, z, turn }: where go() would bring one
    office.on('near', n => …)    what one can do here: { kind, id, at, say } or null
                                 kind: person | wait | item | card | upgrade | score | board | podium | patches | button | lift | slide | keeper
    office.on('use', n => …)     E, a tap or button A on it: the screens open what belongs to it
    office.on('toast', t => …)   a line to show: { icon, text, who, tone }
    office.spot(n) → { x, y, near } | null     where a thing is on the screen now, for a card that sticks to it

    screens.busy → true while text is typed or a panel holds the keys (the world then gets no keys)
    new Screens(office).open()

## People in the tower (`people.all`, made by `staff.js` from the feed)

Every entry `p` has, besides what the crowd needs (`cast, at, turn, clip, mood, floor, zone, robot | null …`):

    p.soul = { id, name, kind: 'human' | 'agent', owner, me }     null for staff of the house
    p.worn = { hat: 'crown', back: 'cape', aura: … }              item ids of the catalogue, by slot
    p.pet  = 'corgi' | null        p.shown = ['rubber-duck', …]   p.seat = { place, i }   the desk that is theirs

## Things one can buy

    items.has(id)  items.size(id)  items.icon(id) → url
    items.add(id, { at, spin, size, place }, camera)      draws one now; call it in every frame it should be seen
    wear.update(dt, camera)   desk.update(dt, camera)   pets.update(dt, camera)   upgrades.set(list)  upgrades.update(dt, camera)

What the office bought together (`upgrades.js`) stands in every room of its kind. What is still being paid for stands in the lobby as a
ghost of light that fills up from the ground, as high as the coins reach. The disco ball lights everything (`disco.js`, `light.party`).

## The shops

A shop is a kind of room like all others (`rooms5.js`): built once, its light worked out once. Besides `spots, lamps, props, hard` it gives

    info.shop = { id, name, takes: item => bool, shelves: [{ x, y, z, turn, size, big }], keeper: { x, z, turn }, mirror: { x, z, turn, r } }

Kinds: `hats` (2 pieces), `wings` (2: back and aura), `petshop` (2), `depot` (2: desk things, chairs, desks, floor things),
`smackbar` (1), `workshop` (1: upgrades), `gallery` (1: cards, a machine with a gripper), `scoredesk` (1: the long receipt).
Lobby: `podium` (2), `patchwall` (1), `bigboard` (2). `market.js` fills the shelves from the live catalogue, knows what one stands
in front of, and plays the show of a purchase, a different one in every shop.

## The rooms and their light

`rooms*.js` say what stands in a room (`kit.js` draws the parts), `plan.js` which rooms the tower has, `tower.js` puts them together.
Each kind of room is made once and drawn everywhere it stands, in five levels of detail: 0 near, 1 to 3 farther and farther, 4 near on
a phone. Rules for a room:

- The same dice, always: `make(name, level, { dry: true })` must say the same as the full one (`test/rooms.test.mjs` checks it).
- A room imports by path, never by the name `three`: workers make the shapes, and a worker has no import map.
- New or changed room: `tools/office-bake.sh` works out the light of the whole tower. Until then the room is shown with flat light,
  and the console says so.

The light lies in `public/assets/light`: `rooms.json` says what is where, `far/` is loaded before the page opens, `near/` (or `phone/`)
after it, nearest room first. `light-pack.js` tells the colours of the corners by differences, a quarter of their size, and its bytes are
never letters: the check for names in the release cannot meet a word by chance. In a test or a film: `await game.tower.all()` waits for all.

## The way in

While the page loads one sees a picture (`public/first.webp`, `first-tall.webp`): the top of a tower from outside, and beside it the name
of the office. Once a day the page goes on from that very picture: up over the roof garden, through the dome, down the open middle to
one's own robot, who waves (`arrive.js`). Any key ends it. Not for people who asked their device for less movement. The picture and the
first moment have to match: after a change of `FIRST` or of the tower's top take it again (`tools/first-pic.sh`).

## Nothing stops the picture

A shader program that is made in the middle of the play stops the picture for a third of a second. So `picture.ready()` makes all of
them beside the page before it opens, also those of the shadows (`light.shades`); whoever draws a full picture for itself (a sky, a
planet) prepares it with `prepared(renderer, quad, target)` from `engine/quad.js`. A new kind of thing should reuse a material that is there.

## The flight (server, `spec/docs/flight.md`)

    feed.flight = {
      number: 4,                              the flight this tank is for (the first is 1)
      goal: 480, fuel: 320, ready: false,     litres; one point (XP) that anybody of the office earns is one litre
      since: "…",                             since when it fills
      by: { "alice": 120, "bob": 90 },        who put how much in
      next: null | { id, number, at, by },    pressed: everybody lifts off at `at` (server time)
      flown: [{ id, number, at, by, crew: ["alice", "bob"], fuel }]    newest first, at most 50
    }
    POST /v0/actions { type: "launch" }       only when ready, only a member who is a person; else a refusal in plain words
    event kind "launched": actor, data.number, text; the crew are the people whose app is open at that moment

The tank holds about what the team earns in a good week: `goal = clamp(round(points of the last 14 days / 2), min, max)`, worked out when
a flight takes off and kept until the next one. `rules.flight: { min: 40, max: 5000, countdown_seconds: 12, gift: 15 }`: everybody of the
crew gets the gift in coins. Penalties never take fuel away.

## Walking together (server, live socket)

    client → server   { t: "walk", on: true | false }                       I want to see the others and be seen
                      { t: "walk", f, p: [x, y, z, turn], do, n?, to?, v? }  only when something changed, at most 8 a second
    server → those who said on, except the sender: the same with `person` (and, after `on`, one message for everybody who is there)

`f` floor (whole number), `p` metres, `do` one of `stand walk run sit wave dance laugh ride slide float throw catch smack point sleep`,
`n` a small whole number (which thing), `to` a person id, `v` three numbers (how a thing is thrown). Nothing else, no text.
`office.features.walk` and `office.features.flight` say that a server has them.

## The page's address

`/world` on the office's own address, beside `/play`: the same sign-in (`/play/signin?go=world`), the same page session and
`POST /play/token`. `/world/<build>/…` are the files of the packed page: a year in the browser's cache, brotli and gzip.
Its policy lets it load only from its own folder and talk only to its own office. Themes other than `office` go on to `/play`.

## How to work on it

- `node tools/check.mjs` (every script can be read, every import is there) and `node --test test/*.test.mjs` before a commit.
- Look with your own eyes at what you build: photographs through `tools/film.sh`, from where one stands and from arm's length, also
  with `&tier=phone` and with `&gl`. More words for the address: `&fuel=0.6` (the tank as if), `&bare` (without words and buttons),
  `&tv` (the camera shows the office by itself), `&arrive` (the way in, every time), `&plan=small` (a made-up tower without an office).
  Test browsers take turns (`tools/turn.sh`), as two of them on one graphics card disturb each other.
- Numbers as uniforms, one shader for things that differ only in numbers (a first visit pays for each program).
- `uniform` comes from `engine/uniform.js`: one copy for the whole picture. That of three.js gives every object its own copy, and each
  of them is written for every picture; only a number of one object (`onObjectUpdate`) takes it (`own`).
- Names of real people, companies or boards never go into these folders. New files that are not ours get a line in `CREDITS.md`.
