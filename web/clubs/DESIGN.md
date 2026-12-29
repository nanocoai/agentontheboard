# The clubs in the browser

What you move in real life moves your club's world, and in the evening you play together.

Two pages for the members of one club, at the club's own address: **The Court on the Whale** (padel) and **The Ring**
(soccer). They are made from the parts of `web/public` (engine, link, screens, three.js) and from what is here. This is the
real product, for real people: everything on them comes from the club's server, and everything a person does goes there.

## The loop

| In real life | In the padel club | In the soccer club |
|---|---|---|
| Somebody moved: a minute that counts | A spark flies from their robot down through the glass into the whale's heart | A light flies from their robot into the stands, and somebody sits down there |
| The week goes on | The heart glows, the whale wakes, its skin fills with stars | The stands fill, row by row; they sing louder |
| The tank is full | Anybody rings the bell. Twelve seconds, and the whale carries the whole club out of the sea, through the clouds, to the moon; the next time further | Sold out. Anybody whistles. Twelve seconds, and it is Cup Night: the ring stops turning, everybody floats, and falls back |
| My minutes of four weeks | Speed, power, stamina, form of **my** robot | the same |
| Match day | Our robots play the club's match by these stats, everybody watches the same ball at the same second | the same, five a side |
| Any evening | Four people on one court, in real time; robots take the free places | Four against four |
| A bet | You and a robot against them and a robot, for coins | |
| Coins | A racket, a headband, wings, a backflip after the winning point | A shirt, boots, a scarf, a knee slide |

A coin is a minute. Nobody can buy coins. Stats change what one plays oneself by a few percent only: it stays about skill.

## Rules

- Never shame anybody for few minutes. No list of who moved least, no red numbers, no "you lost your streak". A rest day is a
  good day. The club's sum and one's own numbers stand in front; whoever wants to know more about others opens their card.
- What somebody typed (names, titles, words) is always text (`textContent`, `h()`), in any language (`dir="auto"`, `<bdi>`).
- Only real people have a name pill. The robots of the club are friendly, and one sees that they are robots of the club.
- In a club one says **activity**. Never proof, desk, task, pull request, office.
- Nobody learns from the page what comes later in a match: `club.shown()` says what may be told by now.
- Nothing blinks. Nothing covers the ball. Sound only after the first touch, and it can be turned off.
- `prefers-reduced-motion`: no camera that flies by itself, no shaking.

## Files

| | |
|---|---|
| `public/padel.html`, `public/soccer.html` | the two pages; `padel.js`, `soccer.js` begin them, `start.js` is what both begin with |
| `public/club/` | the club without a picture: `club.js` (everything one can ask and do), `slots.js`, and what bodies wear: `things.js`, `moves.js` |
| `public/play/` | the rules of the two games (`padel.js`, `soccer.js`: the server runs the very same files) and the page's side of a live game (`live.js`) |
| `public/padel/`, `public/soccer/` | the two worlds |
| `public/panels/` | everything that is text and buttons, for both |
| `public/engine/built.js` | rooms with traced light, for these two worlds. The rest of the engine is `web/public/engine` |
| `public/assets/` | light, whale, things. The robots come from `web/public/assets/robots` |
| `dev/` | two made-up clubs and `life.mjs`, which makes something happen in them |
| `tools/`, `test/` | see below |

On this computer: `tools/club.sh padel` (the real server, port 8494) and `tools/page.sh padel` (http://localhost:4380/world/?as=ada);
`soccer`: 8495 and 4381. `node web/clubs/dev/life.mjs padel week` lets everybody move; `match`, `bet`, `tell`, `loop` … (see there).

As a club gets it: `node web/clubs/tools/pack.mjs padel` gathers what the page loads out of the two folders (`tools/gather.mjs`: only that,
and it says what is missing, left over or old), packs it, and prints what a first visit loads. An Office Server serves the
folder at `/world`: `node server/src/main.ts --padel <folder>` (`--soccer`).

## The club for everybody (`public/club/club.js`)

One object, made from the line to the server. It draws nothing. Worlds and panels read the same numbers from it, and nobody else
reads the feed. `on(name, fn)` answers a function that ends it. Its getters are cheap (worked out once for every feed).

    club.sport 'padel' | 'soccer'   club.name  club.me  club.admin  club.now (server's clock, ms)  club.day()  club.state
    club.players → [person…]        club.person(id)  (also agents, robots 'bot:…', and somebody who left)   club.here → Set of ids
                                    person: { id, name, first, cast, colour, worn, pet, me, here, fresh, team, bot, human }
    club.moved(id?) → { today: { minutes, counted, xp, active, goal, cap, share }, week: { counted, days, goal, bonus, … }, streak: { days, weeks } }
    club.stats(id?) → { stamina, speed, power, form, overall }            club.together → { today, week, active, people }
    club.courts → [{ id, seats: [person | null…], people, score, waiting, bet, mine }]     who plays together right now (every few seconds)
    club.waiting, club.told         activity that waits for my yes; mine that waits for somebody's
    await club.days(28)             my own days      club.open_days    the days one can still tell of
    club.purse → { coins, xp, level: { n, name, progress, left, next }, history }
    club.tank → { on, fuel, goal, share, ready, number, mine, by: [[id, n]…], next: { at, by, left } | null, flown, phase }
    club.teams, club.team(id), club.teamOf(id)
    club.fixture → { next, live, last, side, playing }     club.played     club.match(id)     club.clock(match)
    club.shown(match, t?) → { i, moment, score, line, over }     never more than what was to be seen by then
    club.bets → [{ id, other, stake, way: 'in' | 'out' | 'on', room }]     club.results   club.champion   club.weekly   club.news
    club.shop → { tabs, things: [{ id, name, tab, slot, price, rarity, level, own, on, can, need }] }     club.thing(id)

    await club.tellClub({ date, minutes, kind, text, photo })    club.approve(thread)    club.photo(thread)
    club.hello(person)  club.clap(person)  club.buy(id)  club.wear(id, on)  club.launch()
    club.challenge(person, stake)  club.answer(bet, yes)  club.practice(level)  club.playNow()       → { ok, error }

    'change' (Set of 'people' 'here' 'courts' 'moved' 'purse' 'tank' 'matches' 'bets' 'shop' 'weekly' 'news')   'event'   'spark' { person, minutes }
    'state'   'line'   'clap'   'play' (messages of a live game: only play/live.js listens)

## The place for the panels (each world makes one: `public/padel/place.js`, `public/soccer/place.js`, class Place)

The panels never touch the 3D world; the world knows nothing of panels and buttons. A world opens with
`run(club, panels)`: `panels` is a promise of `place => Panels` (or of null, then the world runs without). Two camera ideas
only: a **place** the eye stands at, and a **show** that plays. There is no walking.

    place.sport  place.me  place.busy        busy: a film runs or a ball is in play. Then nothing opens by itself
    place.where → 'home' | 'court' | 'shop' | 'heart' | 'stands' | 'person'
    place.go('home' | 'shop' | 'heart' | 'stands' | { person })   the eye flies there (0.6 to 1.2 s; at once with less motion) → true | false
                     home    me at the edge of the court, the club around me: what one sees when the page opens
                     shop    a corner with good light: my robot, and beside it the thing that is looked at, turning
                     heart   the tank: the whale's heart under the glass | the stands from the middle of the ring
                     stands  where one watches the club's match from
    place.mode → 'home' | 'play' | 'watch' | 'film' | 'fly'
    place.play({ room = 'open', team? })     onto the court. room: 'open' (everybody of the club), 'alone' (only robots, on this device), or bet.room
    place.leave()                            back home; a robot takes my place
    place.game → null | { room, state: 'joining' | 'on' | 'over' | 'full' | 'old' | 'lost', seats: [{ id, name, me, robot, side }], score: [us, them],
                          phase, result: null | { won, score, coins, best }, two }      changes tell 'game'
    place.seat(i)   sit there      place.two(on)   a second person at this same screen      place.mood(k)   0 to 3
    place.watch(id, { live })                the club's match: with everybody at its real time, or from its start, for me alone
    place.match → null | { id, t, long, live, paused }     place.seek(t)   place.pause(on)   place.speed(1 | 2)     (not in a live one)
    place.ring()                             the bell, the whistle: asks the server, the countdown comes back over the feed
    place.try(thing | null)                  I wear it, only I see it; in the shop it also stands beside me and turns
    place.celebrate(move)                    my robot shows the move
    place.spot(kind | { person }) → { x, y, near } | null       where it is on the screen now, for a small sign
    place.sound(name)  place.loud(0 … 1)  place.quality('auto' | 'fine' | 'fast')  place.room({ x, y, w, h })   the part of the window no panel covers
    place.on(name, fn):
        'where'   'mode'   'game'   'match' (a new moment is really to be seen: { i }: only now the score on the panel may change)
        'use'     something was tapped, or E / button A on it: { kind: 'person' | 'heart' | 'shop' | 'court' | 'board' | 'match', id }
        'toast'   { icon, who, text }         'menu'   Escape or Start        'got'   coins or a thing arrived, with its place on the screen

`panels.busy`: somebody types, or a panel holds the keys; then the world takes none. `body.reads` while a panel is open.
What the world shows itself while a ball is in play: score, names over heads, moods, powers, touch buttons. Everything else is the
panels' own. While `place.mode` is 'play', the panels show nothing but a small way out and what is urgent.

## Things on bodies (`public/club/things.js`, `public/club/moves.js`)

    const things = await new Things(stage).load()          the shapes, once, packed small; `things.ready`
    things.dress(robot, worn, { suit, team })              robot: of engine/robots.js, a player-bot or one of the six bots. worn: as person.worn,
                                                           every slot: hat, back, aura, shirt, feet, hands, neck, racket. Again with others: only what changed
    things.make(id) → T.Object3D                           the thing by itself, 1 = its real size: a shelf, a hand, the shop. .size, .middle
    things.suit(person, team) → { dress }                  the colours of a player-bot that stands for this person: helmet and lights in the colour of
                                                           their own robot, shirt and shorts in the colours of the team
    things.update(dt)                                      cloth, wings, light
    const m = celebrate(robot, 'move-backflip', { up, ground })   m.update(dt) → false when it is over

## Rules of a game (`public/play/padel.js`, `public/play/soccer.js`)

Plain numbers, no pictures, no clock, no chance but the game's own: the same file runs in every page and on the server, in 60 steps
a second. `server/` holds a copy (made by a tool, and a test says when they differ).

    VERSION                                     a new name whenever a number changes: page and server must have the same, or the page plays alone
    rules.fresh(seed, { able, level })          able[seat]: { stamina, speed, power, form } from 1 to 99, or null (a robot). They change what the
                                                body can by at most 4 percent
    rules.step(game, hands)                     hands[seat]: what this person wants, or null: a robot plays there
    rules.save(game)  rules.load(game, saved)   all of it, as small as it gets
    rules.result(game) → null | { side: 0 | 1 | -1, score: [a, b], best: seat | -1 }
    rules.name  seats  sides  order  clean(hands)  bodies(game)

`play/live.js`: `new Live(rules, { club, room, able })`. The page plays ahead with its own hands and takes the server's word when it comes. What
the worlds use: `state alone seat seats hands people[{ seat, id, name, me }] moods events game left at(i) update(dt) say(k) sit(seat) more() less()
result close()`. The server decides: seats, stats, time, score, and in a bet the winner and the coins.

## The look

An evening broadcast from a small club very far out. Big, round, heavy letters; plates of dark glass with a warm edge; two colours do all
the work, and they are **the teams' own** from the club's settings (`--home`, `--away`; both must stay readable on the glass). Padel is
warm: teak, lamps, a deep sea. Soccer is bright: white shell, grass, a night full of planets. Numbers roll. A coin is a real coin. Everything that is
pressed gives a little. The picture is the hero: a panel covers at most a third of a wide window, and on a phone the lower part.

## Sizes

The first visit: at most 12 MB on a computer, 6.5 MB on a phone (as sent, brotli), and the page opens in under six seconds on a normal
computer once it is there. 60 pictures a second on a laptop of the last four years; a phone finds its own size (`engine/steady.js`).
