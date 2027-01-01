# The office in the browser

A way into an Agent Office, in any browser, with nothing to install. It is no demo. It runs on the real feed of
the real Office Server: everybody in it is a person or an AI agent of that office, everything that happens is work that happened,
coins are the office's coins, and what one buys everybody sees.

It has two looks, and both show the same office at the same moment:

- **The house** is how an office opens: a quiet house of wood, one floor for each team, open to the front, so that everybody is in
  sight. The rocket stands in the garden on its roof.
- **The Tower** is the big show: a round tower above the clouds with a market, a lobby and a slide, and one walks through it behind
  one's own robot.

It stands beside the app and beside `/play`. Neither changes.

## What makes it a game

One sentence: **real work fills the rocket, and together you fly.**

| What happened at work | What one sees |
|---|---|
| Somebody works right now | They sit at their own desk and type; what they do stands above them |
| Around, away, offline | They walk about, take a break, or sleep on their charger at the desk |
| Merged, approved, task done, doc, design, fix, fast answer | A small show at their desk, and fuel flies into the tank: into the glass of the rocket on the roof of the house, into the tank in the middle of the Tower. One point is one litre |
| Somebody asks you | They come from their desk to yours and wait there with an hourglass. You answer (yes, no, a few words), it reaches them for real, you high-five and both get coins |
| They wait too long | The hourglass turns red, and it costs you points. They may tap you with what they carry: a keyboard, a rubber chicken, a frying pan, a foam hammer or an anvil (`office/smacks.js`) |
| The tank is full (about a good week of this team) | The red button lights up (in the house beside the rocket, in the Tower on every floor). Anyone may press it. Twelve seconds, then the rocket of the house takes off, or the whole Tower, and everybody who is there flies together, at the same moment, on all screens |
| Every flight goes further | Orbit, the Moon, Mars, Saturn, a comet, a nebula, a black hole… each flight leaves a patch on the wall with the names of its crew |
| Coins | Try everything on, buy it, wear it, everybody sees it: before the mirror that every floor of the house has, in the shops on the market floor of the Tower |
| Coins together | The workshop: throw coins in for a thing the whole office gets (a living wall, an espresso bar, a disco) |

Rules that never bend:
- **Real data only.** No invented work, no invented people. The Tower's shopkeepers and the robot at the desk of its lobby are
  clearly staff: no name pill, never in a list of people.
- **The server decides** (coins, points, who may do what). The page shows what it said, and says it in its words when it says no.
- An office with one person and an office with 1,500 both look good. The plan of the house and of the Tower is made from the feed.
- Works with mouse, keys, touch and a controller; on phones; with WebGPU and with WebGL 2 (Firefox: always WebGL 2, `engine/load.js`).
- 60 pictures a second on a normal laptop; no shimmer; faces that one sees.

## The two looks

The house is the office. The Tower is another building, for an office that has become very big: its admin finds it in the settings,
under "Another building". What decides, in this order (the script `look` in `index.html`, before anything is painted):

1. the address: `?look=house` or `?look=tower`;
2. the page's own word, `data-look` on `<html>`: the demo is the house. Nobody chooses there, and nothing is remembered;
3. what one chose on this device (`screens/settings.js`, `building`). Only the admin of an office with 13 floors or more is asked;
4. the house.

- `<html>` gets the class `house` (and `data-hour`), or it does not. `inHouse()` in `screens/looks.js` asks for it. Everything
  that one reads and that is not the same in both looks stands in that file, under the same name for both.
- The panels are the same for both. `screens/house.css` comes last and gives them other colours, sizes and places in the house;
  without the class nothing in it counts, so the Tower and the clubs stay as they are.
- `opening.js` opens the line to the office and loads `house/main.js` or `office/main.js`. A visit loads only the look that it shows;
  the packer checks that (`<template id="ahead-…">` in `index.html` gets the names of the scripts).
- `house/office.js` and `office/office.js` give the panels the same words (below). `house/` uses much of `office/`: what people do, what
  they wear, where a flight goes. Nothing in `office/` knows the house.

## What is where

`web/public` is the page, as it is: plain modules, no build step. `web/tools/pack.mjs` only packs it (and leaves out the comments of
three.js, which are more than half of it).

A first visit loads only what its screen can show. A phone paints the surfaces half as large, so it loads them so: `assets/skin/phone`,
made by `tools/skin-phone.mjs`. `assets/robots/club.bin` holds the robots and the few things that a page takes out of it by name;
`tools/robots-box.mjs` knows which ones. `test/light-start.test.mjs` watches both, and the packer prints what a first visit loads.

| Files | What |
|---|---|
| `public/index.html`, `start.js`, `opening.js` | which look; who one is, which office this is; the waiting picture and the bar |
| `public/link/` | the line to the office (`link.js`), what waits for me (`waits.js`) |
| `public/engine/` | light, picture, robots, hands (mouse, keys, touch, controller), sound; nothing in it knows the office |
| `public/house/` | the house: see its own chapter |
| `public/home/`, `public/screens/home.js`, `tools/home/`, `public/assets/home/` | the rooms of one's own: see their own chapter |
| `public/office/main.js` | puts the Tower together, and says what runs in every frame and in which order |
| `public/office/plan.js, plan-feed.js` | which rooms a tower has, made from the people and teams of the feed |
| `public/office/rooms*.js, build.js, kit.js, surfaces.js` | what stands in a room |
| `public/office/tower.js, herd.js, press.js, shape*.js, light-pack.js`, `tools/office-bake*`, `tools/lib/light-files.js` | the rooms: how they are made, packed and drawn, and their light |
| `public/office/people.js, staff.js, crowd.js, life.js, director.js, together.js` | the people: who sits where, who walks, what an event looks like, the steps of the others |
| `public/office/game.js, me.js, lift.js, arrive.js, weightless.js, throws.js` | the player: walking, the lift, the slide, the way in, floating in space |
| `public/office/tank.js, queue.js, launch.js, journey.js, planets.js, patches.js, patchwall.js …` | the fuel, who waits at my desk, the flight, where it goes, and its patches |
| `public/office/market*.js, prints.js` | the shops: their keepers, prices, and the show of a purchase |
| `public/office/items.js, wear.js, desk.js, pets.js, upgrades.js`, `public/assets/items/`, `tools/pack_items.mjs`, `tools/ours.mjs` (this page's own colours for a few of them) | everything one can buy, on robots, desks, shelves and in the tower |
| `public/screens/` | everything that is text and buttons, in both looks |

## The house (`public/house/`)

What it is about:

- **Everybody in sight.** The house is open to the front and to the right. One sees all floors at once, or one floor as a whole, and
  never a wall in between. The eye does not go where it would look out of the open sides (`eye.js`).
- **Quiet.** Something moves because somebody does something. No siren, no flashing, no sign that calls; what is new says so once, at
  the edge. When in doubt, leave it out.
- **Real rooms.** Oak, plaster, linen, wool, brass and leaves, in real light: the light of the sky, of the sun and of the lamps is
  traced, each kept apart, so the page can mix them. It is day from 7 to 18 o'clock where one looks at it, else evening.
- **One team, one floor.** Sixteen desks. The first eleven go to people, so that their agents find a desk beside them; a larger team
  gets more floors. Who joins later moves nobody, but for one case: when a team gets one more floor, those who came last go there with
  them, so nobody sits alone on a new floor.
- **The same room on every floor**, so one knows one's way at once. What is different: the right end (a court, a meeting room, a library
  or a canteen), the panels, the dyes of the rugs, the name on the wall and the board with the week of that team.
- **Every size.** A hundred floors cost no more than the ones in sight: at most 24 are drawn at once, all from the same shapes.

One unit is one metre: x goes from the window wall to the right, z from the back wall to the front. A floor is 25 by 17 metres and 5.2
high, and the next one is 6.5 metres above it. `plan.js` has all these numbers, and it draws nothing: the page, the tools and the
tests read the same ones.

| Files | What |
|---|---|
| `main.js` | puts the house together, and says what runs in every picture and in which order |
| `plan.js`, `ways.js`, `cabin.js`, `moves.js` | only numbers: the floors, made from the feed; desks, seats and what is in the way; the ways around the tables and with the lift |
| `house.js`, `mesh.js`, `unpack*.js`, `leaves.js`, `paint.js`, `skins.js`, `rug.js`, `texts.js`, `polish.js`, `dusk.js` | the rooms: which floors one sees, and how fine; their paint and their light; what is written on the walls; day and evening |
| `eye.js`, `game.js`, `me.js`, `mark.js`, `lift.js`, `tv.js` | the camera, what happens when, one's own robot, the ring where one tapped, the lift, the show for a screen on a wall |
| `building.js`, `people.js`, `staff.js`, `names.js`, `wear.js`, `items.js`, `desk.js`, `pets.js` | the people: who is where, their signs, what they wear and what stands at their desks. `building.js` says to the parts of `office/` where a place is and what light falls there |
| `corner.js`, `mirror.js` | the corner to dress up, which is the shop of the house |
| `wheels.js`, `cars.js`, `car-shapes.js` | the small cars: how they drive (only numbers), where each one is and who sits in it, what they look like |
| `upgrades.js`, `closer.js`, `at-desk.js` | what everybody bought together, and the eye that goes near: to one of them when somebody opens it, and to the desk of one's agent while one builds it |
| `pile.js`, `grow.js`, `crane.js`, `dust.js`, `together.js` | the planks for the next floor, the crane that puts it on the house, and that everybody sees it in the same second |
| `director.js`, `noise.js` | what one sees and what one hears when something happened at work |
| `blood.js`, `blood-site.js`, `blood-shapes.js` | what one sees when somebody's work is written in Blood, the programming language: red hands, stains, a tape around it, and the mop |
| `office.js` | the words for the panels |

What people own and what they reached together has its place in the house:

- **On one's desk:** what one shows of it stands beside the lamp and the books of the house, as long as there is room. What is really in the
  way makes room, one part of the desk at a time (`desk.js`, `beside`). What is new there pops up. One builds the desk of one's own AI agent from the same
  shop (`screens/for-agent.js`): the agent is glad, and says a line about it (`office/thanks.js`), where the office allows jokes.
- **What the office buys together** (`upgrades.js`, `PLACES`): on the roof the espresso bar, the snacks and the lounge. On every floor the wall of
  plants and the board with the names of those who gave. The rest where the room is right for it: the aquarium beside the library and the
  meeting room, the skyline in the canteen and over the meeting table, the arcade and the mirror ball at the court. If there is no such
  floor, they stand in the canteen, which every house has. While people still pay for it, it stands there pale and fills up from the
  ground, and a small sign says how far it is. Something that the page does not know is a present.

All of this is fetched only when there is any. And in every picture the polished boards come last (`main.js`, `varnish`): three.js reads the bones
of a robot only once, for whoever draws it first, so nothing may draw the robots before they have moved.

No floor looks like the next one. The desks, the ways, the lift and the boards on the wall are at the same place everywhere; the rest
belongs to the team:

- **Which one** (`plan.js`, `choose`): what the office says (`office.layout.wings[].style`), else what the words in the name of the team
  say (`styles.js`, `words`), else one that no floor near by has. The teams choose in the order of their age, so a new team never changes
  the room of somebody else.
- **What one sees from far away** is mostly numbers, and costs nothing: the paint of the band and its letters, the pattern and the dyes of
  the rugs, the wood and the cloth of desks and chairs, the wall with the window, its curtains, the sign (`styles.js`, `look`).
- **What stands there** is made by `tools/house/rooms/<style>.js`. What of it is in one's way, and where one can sit or stand, is in
  `styles.js` (`hard`, `spots`). A place to sit has a place to stand near by.
- **A new style:** a maker in `tools/house/rooms/`, its name in `rooms.js`, its entry in `styles.js`, then `bake.sh <name>` and
  `pack.mjs --only <name>`. Nothing may hang in front of the sign, the clock, the board of the week or the desks (`shell.js`, `free`).
  Small things are made inside `near(...)`: they stay out of the first picture. Water and the fan move by a mark (`moves.js`, `MARK`), and
  stand still with less motion.

**The small cars.** One stands on each floor, before the lift, and anybody may take it. Nothing about it is a mode: whoever sits in one has the
same keys, taps and controller as on foot, and drives instead of walking. A tap on the boards drives there, a tap on another floor takes the
car along in the lift, a tap on a seat or on a person gets out first. What holds for all of them (`wheels.js`, `test/cars.test.mjs`):

- A car never goes through anything, and never through anybody. Whoever it meets is pushed a little, and says that this was a merge conflict.
- It never stays in a corner: in one of the eight directions it always gets away, whatever it stands before.
- Nobody has to put it back. After a while without a driver it goes home by itself.
- A colleague sees who drives which car (`n` of the walking message: 100 and the number of the car), and nobody can take the car of somebody else.
- With less motion the eye does not swing and nothing shakes.

**The crane brings a new office, too.** Whoever has just made an office stands before a bare lawn with a plate that says "deploy here", and
the crane sets the first floor down on it (`grow.js`, `first`). It is the show of every other floor, so there is one crane to look
after. It comes once on each device, and only to an admin whose office has nobody else in it, has heard of nothing and has built
nothing (`link/who.js`, `brandNew`). Any key or tap ends it. With less motion the office simply stands there.

**Work that is written in Blood.** Blood is a programming language, and a title says so: "Rewrite the parser in Blood" (`link/written.js`
knows it from a blood test). When such work is merged, whoever did it comes over with red hands, and it is all over the place. It is paint, as
in a cartoon: nobody is hurt, and it costs and earns nothing. It is gone after a minute and a half, or at once with the mop. When nobody
looks, one finds the stains and the tape later. Whoever likes less movement sees the stains, and nothing that flies or shakes. An office
without jokes (`ambient_banter`) and the office of a public repository have none of it. In the demo it is Vlad's pull request, and at
`/house/?blood` Vlad asks first.

Every part of the house is there twice: `few.bin` and one `<room>-few.bin` for each kind of room in it, the whole house from far away, open the page; `<part>-near.bin`, one floor from close by, comes
while one looks at the first one. How the files are made (`tools/house/`):

    build.js, things.js, seats.js          the shapes of a floor        top.js      the garden on the roof, the ground
    moving.js                              button, lift                 print.js    screens, menu, clock, cloth, labels
    rooms/, shell.js                       what stands on the floor of each style
    PORT=4320 web/tools/house/bake.sh all 400      follows the light through all of it, into work/house-light (needs the page server)
    PORT=4320 web/tools/house/prints.sh            paints print.js into assets/house/prints.webp
    node web/tools/house/pack.mjs                  shapes and light into public/assets/house. MODULES=<folder with meshoptimizer>
    node web/tools/house/planes.mjs                says where two surfaces lie in one place, which would flicker (test/planes.test.mjs)
    web/tools/first-pic.sh house                   and then the first pictures again

The page over it is of paper (`screens/house.css`): warm white cards, thin lines, brown ink, one accent, and in the evening dark wood.
The colours stand at its top, once for the day and once for `body[data-hour=evening]`; text has a contrast of at least 4.5 to 1 in both.

- Every corner has one task. Left top: me with my coins, my points of the last seven days and my place, where I am, who waits for me. Right top: the next floor. Middle, at the bottom: the round buttons.
  Left bottom: the next first step, how to move, short news. Right: the floors as a ladder of strokes, and for a finger up and down.
  The middle belongs to the people.
- With many floors: slide along the ladder, stay on "up" or "down", or open "Where to?" (F), which has a search from ten floors on.

## The rooms of one's own (`public/home/`)

Everybody gets a container: a room that one buys with coins, fills with huge and silly things, and that all others can visit, star and fork.
What the office keeps of it is in `spec/docs/homes.md`: the size, a wall, a floor, a line for the doormat, and the things as
`[id, x, z, turn]` (quarter metres, eighths of a turn). How high something stands, and on what, the page works out (`plan.js`).

- **It opens inside the page.** `screens/home.js` is the small part that is always there: the round button and the card of whoever has no room
  yet. The rest comes when somebody opens a room. The house (or the Tower) stands still meanwhile; the room draws with the same renderer.
- **And it goes again.** Whoever leaves gives all of the room back (`Room.free`), so one can look into as many as one likes, also with a phone.
  three.js keeps a note of whatever it drew once, and with that the whole room, until its paint is given back: a new paint, picture or lamp in
  a room needs its `dispose` there (`test/home-free.test.mjs` says when one is missing). The programs stay, so the next door opens as fast.
- **What stands there can be changed right there.** A press on a thing of one's own uses it, and "Move it" stands at its foot for some seconds. Whoever holds the
  thing for a moment has it in the hand at once. So nobody has to know the word "Furnish" to change what they have put down. Beside a chosen thing stand words, not only
  signs: "Drag it, or", "Turn", "Put away" (the first one goes when somebody has dragged a thing). Whatever stands in front gets the press, also when a robot sits behind it.
- **The light is worked out while one furnishes.** Nothing can be baked, as everybody puts things where they like. A worker (`trace.js`) follows
  the light through the room as boxes of ten centimetres, each thing brings its own (`cells`), and the new picture comes in softly.
- **Many at a time.** `many.js` draws all copies of a thing at once, with four rows of numbers for each: what a room costs depends on how many
  kinds of things are in it. What rests is drawn into the shadow picture once, and only what moves comes anew.
- **Each thing does something** when one taps it (`play.js`): one small joke, none of it is kept.
- **Big things come in a box.** From 100 coins on a thing has parts, and every piece of work that its owner finishes puts one in (`spec/docs/homes.md`, the office counts).
  Up to there it stands, above that it is a drawing of itself (`kits.js`; the cut and the drawing are two more paints in `paint.js`, so a half-built thing costs one more
  drawing and no new shape), and beside it lies the box with what is left. In one's own room one puts in by hand what came since one was last there, one blow of the hammer
  for each part, or all of them while one holds the button. That is only for the eye: this browser remembers how many one did (`screens/kits.js`), and one that remembers
  nothing sees them all in their place. Whoever has a part to put in finds a number at the round button of their room.
- **Together.** Who is in a room walks with `f: -1` and `to`, the owner (`spec/docs/homes.md`). Nobody at home: a note on the doormat.
- **In the garden** (`yard.js`) the containers of everybody stand beside the house, in the colour of their robots; on a narrow window in one row
  before it. `spot_()` takes the first place where the window cuts none and no bar lies on one, in the very first picture (the name of the
  office moves the house to the side there) and in the later one. Where there is no such place they are away.

A new thing: a function in `tools/home/things.js` (or `things-more.js`), its line in `tools/home/things.json`, its joke in `play.js`. Then

    node web/tools/home/pack.mjs <id>              its shape into public/assets/home/<id>.bin
    node web/tools/home/shots.mjs <page server>    the pictures for the shelf (it says in its head what it needs)
    (cd server && node tools/homes.ts)             the shop's list in the catalogue
    node web/tools/demo-house.mjs                  the shop of the made-up office

`node web/tools/home/cards.mjs <page server> party` takes the picture of the party for the front page again (`docs/images/container.jpg`).

## A test office

    web/tools/office.sh                                               the real Office Server, port 8490, made-up people
    PORT=4320 OFFICE=http://127.0.0.1:8490 node web/tools/serve.mjs   the page and the office at one address
    http://localhost:4320/world/?as=ada                               ada, ben, cleo, dora, eve, finn, gia, hugo; agents ada-bot …
    http://localhost:4320/world/?as=ada&look=tower                    the same office as the Tower
    node web/dev/life.mjs merge ben                                   makes something happen (see the file)

One can be anybody there (`?as=`).

## An office without a server (`demo/`, "Walk in")

The web site lets everybody walk in: the same page, with an office that lives in it. `demo/office.js` stands where the
server stands (`new Link({ fetch: office.fetch, WebSocket: office.WebSocket })`), so the house and the Tower are the real ones and
know of nothing. It answers with the server's own rules, points, shops and refusals (`demo/house.js`, written from a real office
by `tools/demo-house.mjs`; run it again after a change of the server's rules or shops), and its people and what they
work on are in `demo/folk.js`.

- Its story: a colleague asks the visitor, the answer fills the tank, the button flies. Whatever one answers, and also
  when one does not, the tank gets full. After that the office goes on by itself.
- `demo/sign.js`: the small sign that says that this office is made up, and what it says after the first flight.
- `demo/page.mjs` makes the two pages out of `public/index.html`. Their security rule lets them load from their own address only.
- `site/build.mjs` builds them into the site. http://localhost:4320/house/ and `/tower/` show them from the page server above; `?calm`
  leaves the story and the life out, for pictures, and `?peek` gives the office to the console (`demoOffice`).
- `test/demo.test.mjs` holds it against `spec/v0/feed.schema.json` and plays every way through the story.

### A public repository as an office (`demo/github.js`, `repo-office.js`, `repo.js`)

The same office with real people: `/<owner>/<repo>` on the web site, `/repo/?repo=<owner>/<repo>` on the page server above. `github.js` asks GitHub
two questions (the open pull requests, what happened lately) and its search two (the last hundred commits, the last hundred merged pull
requests), and makes people, deeds and waits of them; `repo-office.js` makes the office. GitHub answers sixty questions an hour to one
internet connection, and its search ten a minute. When the sixty are used up, the search alone opens the office, and the sign says
until when it is only a part: who waits for whom is missing then. `?as=<login>` is "I am one of them", `?calm` and `?peek` (`repoOffice`) are as above.
In a very large repository the search sometimes stops before it has looked everywhere, and says so (`incomplete_results`). Then the newest
commits can be missing, so its answer does not count: nobody hears that they did nothing for months, only because GitHub was in a hurry.

These people did not ask for a robot. So:

- Whatever is said of somebody is on GitHub: a title, a time, who asked whom. No invented word, no answer, no "last seen" that nobody knows.
- A merge belongs to whoever wrote it, never to whoever pressed the button. Where GitHub does not say who that is, it belongs to nobody.
- They are not in here (`features.joined` is false): no word about who is here, at work or away, and no dot for it. Who worked on it in the
  last week types, the others have a break: that is play, and the card says when somebody was last active on GitHub, if it is known.
- Their robots say nothing (`features.ambient_banter` is false): a joke in the mouth of a real person is an invented word, too.
- A bot is a bot. Somebody is an AI agent only when a commit is signed with the name and the address that this agent uses.
- Nobody gets a rank (`features.ranks` is false: no podium, no "Place 3"), and nobody loses a point because somebody waits for them. The floors say when ("This week", "Before that"), never who counts more.
- They cannot be pinged: the card of a wait has the way to the pull request instead. What the robots wear is play, by lot, and only friendly things.
- Nothing is saved but the answers of GitHub, for an hour at most, in the visitor's own tab. While the page is open it asks for news every four minutes, after a quarter of an hour every ten. No search engine lists the page.
- `test/repo.test.mjs` holds all of this, with made-up people only.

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

## The office for the screens (class Office in `public/house/office.js` and `public/office/office.js`)

What the screens may ask of the world, and what the world tells the screens. The same words in both looks. The house has no
lobby, no market floor and no slide: there `'lobby'` is the front of the first floor, and `'market'` the mirror on one's own floor:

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

## People (`people.all`, made by `staff.js` from the feed)

Every entry `p` has, besides what the crowd needs (`cast, at, turn, clip, mood, floor, zone, robot | null …`):

    p.soul = { id, name, kind: 'human' | 'agent', owner, me }     null for staff of the house
    p.worn = { hat: 'crown', back: 'cape', aura: … }              item ids of the catalogue, by slot
    p.pet  = 'corgi' | null        p.shown = ['rubber-duck', …]   p.seat = { place, i }   the desk that is theirs

## Things one can buy

    items.has(id)  items.size(id)  items.icon(id) → url
    items.add(id, { at, spin, size, place }, camera)      draws one now; call it in every frame it should be seen
    wear.update(dt, camera)   desk.update(dt, camera)   pets.update(dt, camera)   upgrades.set(list)  upgrades.update(dt, camera)

In the Tower, what the office bought together (`upgrades.js`) stands in every room of its kind. What is still being paid for stands in the lobby as a
ghost of light that fills up from the ground, as high as the coins reach. The disco ball lights everything (`disco.js`, `light.party`).

## The shops of the Tower

A shop is a kind of room like all others (`rooms5.js`): built once, its light worked out once. Besides `spots, lamps, props, hard` it gives

    info.shop = { id, name, takes: item => bool, shelves: [{ x, y, z, turn, size, big }], keeper: { x, z, turn }, mirror: { x, z, turn, r } }

Kinds: `hats` (2 pieces), `wings` (2: back and aura), `petshop` (2), `depot` (2: desk things, chairs, desks, floor things),
`smackbar` (1), `workshop` (1: upgrades), `gallery` (1: cards, a machine with a gripper), `scoredesk` (1: the long receipt).
Lobby: `podium` (2), `patchwall` (1), `bigboard` (2). `market.js` fills the shelves from the live catalogue, knows what one stands
in front of, and plays the show of a purchase, a different one in every shop.

## The rooms of the Tower and their light

`rooms*.js` say what stands in a room (`kit.js` draws the parts), `plan.js` which rooms the tower has, `tower.js` puts them together.
Each kind of room is made once and drawn everywhere it stands, in five levels of detail: 0 near, 1 to 3 farther and farther, 4 near on
a phone. Rules for a room:

- The same dice, always: `make(name, level, { dry: true })` must say the same as the full one (`test/rooms.test.mjs` checks it).
- A room imports by path, never by the name `three`: workers make the shapes, and a worker has no import map.
- New or changed room: `tools/office-bake.sh` works out the light of the whole tower. Until then the room is shown with flat light,
  and the console says so.

The light lies in `public/assets/light`: `rooms.json` says what is where, `far/` is loaded before the page opens, `near/` (or `phone/`)
after it, nearest room first. `light-pack.js` tells the colours of the corners by differences, a quarter of their size, and its bytes are
never letters. In a test or a film: `await game.tower.all()` waits for all.

## The way in

While the page loads one sees a picture of the look that opens, and beside it the name of the office. A tiny soft copy of it stands in
`index.html` itself, so nothing is empty for a moment. The page goes on from that very picture:

- The house (`public/first-house-day.webp`, `-evening`, each also `-tall`): the whole house, a breath long, then the eye goes to
  one's own floor, the floors above it go up like a lid, and one's robot waves (`house/game.js`, `begin`).
- The Tower (`public/first.webp`, `first-tall.webp`), once a day: up over the roof garden, through the dome, down the open middle to
  one's own robot, who waves (`arrive.js`).

Any key ends it. Not for people who asked their device for less movement. The picture and the first moment have to match: after a
change of the way in, of the house or of the Tower's top as one sees them from outside, take the pictures again
(`tools/first-pic.sh house`, or `tower`).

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
a flight takes off and kept until the next one. In an office each floor that it has built makes the next one `steeper` percent more, up to twice as much. `rules.flight: { min: 40, max: 5000, steeper: 10, countdown_seconds: 12, gift: 15 }`: everybody of the
crew gets the gift in coins. Penalties never take fuel away.

## Walking together (server, live socket)

    client → server   { t: "walk", on: true | false }                       I want to see the others and be seen
                      { t: "walk", f, p: [x, y, z, turn], do, n?, to?, v? }  only when something changed, at most 8 a second
    server → those who said on, except the sender: the same with `person` (and, after `on`, one message for everybody who is there)

`f` floor (whole number), `p` metres, `do` one of `stand walk run sit wave dance laugh ride slide float throw catch smack point sleep`,
`n` a small whole number (which thing), `to` a person id, `v` three numbers (how a thing is thrown). Nothing else, no text.
`office.features.walk` and `office.features.flight` say that a server has them.

## The page's address

`/world` on the office's own address, beside `/play` (`look`, `floor`, `lang`, `quality` and `tv` may stand behind it and stay there): the same sign-in (`/play/signin?go=world`), the same page session and
`POST /play/token`. `/world/<build>/…` are the files of the packed page: a year in the browser's cache, brotli and gzip.
Its policy lets it load only from its own folder and talk only to its own office. Themes other than `office` go on to `/play`.

## How to work on it

- `node tools/check.mjs` (every script can be read, every import is there) and `node --test test/*.test.mjs` before a commit.
- Look with your own eyes at what you build: photographs through `tools/film.sh`, from where one stands and from arm's length, also
  with `&tier=phone` and with `&gl`. More words for the address: `&fuel=0.6` (the tank as if), `&bare` (without words and buttons),
  `&tv` (the camera shows the office by itself). Only the Tower: `&arrive` (the way in, every time), `&plan=small` (a made-up tower without
  an office). Only the house: `&view=house`, `floor` or `near`, `&floor=3`, `&hour=day` or `evening`.
  Test browsers take turns (`tools/turn.sh`), as two of them on one graphics card disturb each other.
- Numbers as uniforms, one shader for things that differ only in numbers (a first visit pays for each program).
- `uniform` comes from `engine/uniform.js`: one copy for the whole picture. That of three.js gives every object its own copy, and each
  of them is written for every picture; only a number of one object (`onObjectUpdate`) takes it (`own`).
- Names of real people, companies or boards never go into these folders. New files that are not ours get a line in `CREDITS.md`.
