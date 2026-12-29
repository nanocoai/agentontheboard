# A padel or a soccer club in the browser

What your friends move in real life moves their club: a padel court on the back of a whale, or a soccer pitch on the inside
of a ring between the planets. It opens in any browser, on a computer or a phone, with nothing to install, at the club's
own address: `https://club.example.com/world`.

You can look around in one without signing in, among made-up friends:
[the padel club](https://agentontheboard.dev/padel/) and [the soccer club](https://agentontheboard.dev/soccer/).

## What happens in it

- **You move, the club fills up.** Every minute that counts is a light. In the padel club it flies into the whale's heart,
  in the soccer club somebody sits down in the stands. Your minutes also make your own robot a little stronger.
- **Then everybody flies.** When the heart or the stands are full, anybody of the club rings the bell or blows the whistle.
  Twelve seconds later the whale carries all of you to the moon, and the next time further, or the ring stops turning and
  everybody floats: Cup Night. Whoever has the club open is there, at the same second, and gets coins. A club gets there
  about once in two weeks, with three people or with fifty ([spec/docs/flight.md](../spec/docs/flight.md)).
- **You play together, in real time.** Four on the padel court, four against four on the pitch, with mouse, keys, a touch
  screen or a controller; two people can share one screen. Robots take the free places. Two people can also ask each other
  for a padel match, for coins if they like.
- **The club has its own match** at the times in its calendar. The robots play it as their people moved in the last four
  weeks, and everybody watches the same ball.
- **A shop**: rackets, shirts, boots, headbands, wings, moves after a won point, a pet. A coin is a counted minute, or won in
  a match, or a gift after a flight. Nobody can buy coins with money.

Nobody is ever shamed for few minutes, and a rest day costs nothing.

## Look at one on your computer

You need [Node.js](https://nodejs.org) 24. From the top folder of this repository, `node web/clubs/tools/try.mjs` serves both
with a made-up club that lives in the page: <http://localhost:4385/padel/> and <http://localhost:4385/soccer/>.

To play together you need a server, and pnpm for its packages:

```sh
pnpm --dir server install
web/clubs/tools/club.sh padel          # the club's server, with eight made-up friends (or: soccer)
web/clubs/tools/page.sh padel          # in a second terminal: its page
```

Open `http://localhost:4380/world/?as=ada` (soccer: `http://localhost:4381/world/?as=ada`). You can be any of them: `ada`,
`ben`, `cleo`, `dora`, `eve`, `finn`, `gia`, `hugo`. Two browsers with two names play together.
`node web/clubs/dev/life.mjs padel move` makes one of the others move, and `… padel match` starts the club's match.

Anybody can be anybody there, so never run that where others can reach it.

## Run one for your friends

A club is an Office Server with another theme. The setup page makes offices, so write its `office.yaml` by hand:
[self-hosting-by-hand.md](self-hosting-by-hand.md) goes through it step by step. This is what is different for a club:

```yaml
office:
  id: harbour-padel
  name: Harbour Padel
  timezone: Europe/Lisbon
  theme: padel                 # or: soccer
  max_players: 20              # past it nobody new joins (leave it out for no limit)
world:
  teams:
    mode: balance              # even teams for each match; split: two fixed ones
    list:
      - { id: home, name: Lanterns, colour: "#ff9d4d" }
      - { id: away, name: Tides, colour: "#4a8dff" }
  calendar:                    # when the club's own matches start, in the club's time zone
    - { day: sat, time: "10:00" }
    - { day: wed, time: "19:30" }

people:
  - { id: ana, kind: human, name: Ana, joined_at: "2026-01-12T09:00:00Z", avatar: { cast: "default:bot-mint" }, identities: { email: ana@example.com } }
  - { id: rui, kind: human, name: Rui, joined_at: "2026-01-12T09:00:00Z", avatar: { cast: "default:bot-coral" }, identities: { email: rui@example.com } }
admins: [ana]

sources: []
```

Add `auth` and `server` as that page shows. For the browser the server needs an `https` address, and your sign-in provider a
client for the club's own pages (`auth.web_client_id`). The image that is built from this repository has both clubs' pages
in it: a padel club opens the one, a soccer club the other, and an office the Tower. Nothing else is needed to play
together: the games run in the same server, over the same connection.

Without the image, pack the page and name its folder:

```sh
node web/clubs/tools/pack.mjs padel --out /srv/padel-page
node server/src/main.ts --config office.yaml --padel /srv/padel-page     # or --soccer, or OFFICE_PADEL_DIR, OFFICE_SOCCER_DIR
```

A game costs the server little (on a laptop's processor: less than half a percent of one core for padel, about one percent
for soccer), and each player's line less than 10 KB a second.

## What counts as moving

| How | Who says that it is true | Counts |
|---|---|---|
| **I moved** on the club's page, or a post on the board, with a photo or without | a teammate, with one press | 70 percent |
| The app on an Android phone, from Health Connect | the phone | in full |

At most 90 minutes a day count, 20 make an active day, and four active days in a week are a gift of 50. All of these numbers
can be set under `rules.sport`, and what a flight needs and gives under `rules.flight`
([spec/docs/activity.md](../spec/docs/activity.md)).

The server keeps minutes, kinds and lengths for this month and the one before, never raw health records, and every person
can delete all of theirs ([spec/docs/privacy.md](../spec/docs/privacy.md)).

## Change it

The pages are plain modules without a build step, on [three.js](https://threejs.org), with WebGPU where the browser has it
and WebGL 2 where it does not. [web/clubs/DESIGN.md](../web/clubs/DESIGN.md) says what is where and which rules hold them
together. The rules of the two games are in `web/clubs/public/play/`, and the server has a copy of them: after a change run
`node web/clubs/tools/server-rules.mjs`. The code is Apache-2.0; the robots, places and things are CC BY 4.0
([web/CREDITS.md](../web/CREDITS.md)).
