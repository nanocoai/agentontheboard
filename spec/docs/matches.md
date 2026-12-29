# Player stats and world matches

A sport world (theme `soccer` or `padel`) plays **matches** between two teams of its people, with bots when a team
or the whole world is small. The server decides each match from the players' **stats** and a seed, and sends it in
the feed with a **timeline** of key moments. The apps draw the match from its timeline; the timeline decides the
score and the coins. This page is the contract for both: the stats (contract 4 in
[`docs/worlds.md`](../../docs/worlds.md)) and the matches (contract 5).

The padel challenges that two people play themselves (`challenge`, `match_result`, the feed's
`matches.challenges` and `matches.results`, see [model.md](model.md#matches)) stay as they are. World matches live
next to them in `matches.world`. People of a club also play together in real time, in one game that the server
decides: see [Playing together](transport.md#playing-together-play). Who does that right now is in the feed's `live.courts`.

Samples made by the server's engines: [`feed.soccer.sample.json`](../v0/examples/feed.soccer.sample.json) (5 a side,
a weekly match on, a Play now match played) and [`feed.padel.sample.json`](../v0/examples/feed.padel.sample.json)
(a weekly match played, one person on the bench). `node tools/matches-samples.ts` in `server/` writes them again. They
show the club's tank too ([flight](flight.md)): the soccer club had its first Cup Night, and in the padel club somebody
has just rung the bell.

## Player stats

Each human player's score has `stats` (`scores.<person>.stats`) in a world that plays matches. Four stats and their
mean, from 1 to 99, made from the person's real activity ([activity](../../docs/worlds.md#real-activity-and-points-the-sport-rules)):

| stat | in plain words | made from |
|---|---|---|
| `stamina` | how much you move | all active minutes in the 4 weeks |
| `speed` | how fast you move | minutes in quick sports (running, soccer, padel, tennis, …) |
| `power` | your biggest efforts | your 4 longest days, strength training counting extra |
| `form` | how you are doing lately | the last 7 days, and the streak |
| `overall` | all of it | the mean of the four, rounded |

```json
"stats": { "stamina": 68, "speed": 61, "power": 72, "form": 74, "overall": 69,
           "streak": 3, "minutes": 640, "active_days": 15, "as_of": "2030-01-05" }
```

- **The window.** Stats for a day use the 28 office days before it (`as_of` is that day, in the office's time zone).
  Today's activity counts from tomorrow, so the stats change when the day turns (or when a past day comes in late:
  the feed has it within 10 minutes), and a match played or replayed later still gets the same stats.
- `minutes`: the counted active minutes in the window; `active_days`: days in the window with at least 20 of them
  (the sport rules' `active_day_minutes`).
- `streak`: **weeks in a row** with at least 4 active days (the sport rules' `weekly.days`; weeks start on Monday,
  office time), up to yesterday. The
  week that is still running counts once it has its 4 days, and does not break the streak before it ends.
- A minute counts as the world's `sport` rules count it (a photo's minutes only after its check, at the photo rate).
  Stats count at most 120 minutes a day.
- A demo office (`demo.seeder`: its people are made up and send no activity) gives each person steady made-up
  activity instead, the same on every run.

How each stat is made (the server's reference numbers; `e` is Euler's number):

| stat | formula |
|---|---|
| stamina | 15 + 84 × (1 − e^(−total / 600)), total = the window's minutes |
| speed | 15 + 84 × (1 − e^(−quick / 420)), quick = minutes weighted by the session's kind: quick sports 1, steady ones (cycling, swimming, hiking, unknown kinds) 0.6, strength 0.4, slow ones (walking, yoga) 0.25, minutes outside a session 0.5 |
| power | 15 + 84 × (1 − e^(−best / 50)), best = the mean of the 4 best days, a day being its minutes plus half its strength minutes (at most 120) |
| form | 15 + 84 × (0.7 × (1 − e^(−week / 180)) + 0.3 × min(streak, 4) / 4), week = the last 7 days' minutes |

Somebody with no activity has 15 everywhere; 150 minutes a week of mixed exercise gives about 65 to 75.

**In the games.** Stats decide the world matches (below). Apps may also use them where a person plays themselves:
in the padel game, speed may move the player a little faster, power hit smashes harder, stamina keep them fresh in
long rallies, and form make fewer errors. Keep such changes small (a few percent), so the game stays about skill.

## Teams and bots

`matches.world` (only in a world that plays matches, [model](model.md#worlds-the-theme-and-the-worlds-settings)):

```json
"world": {
  "sport": "soccer",
  "format": { "team_size": 5 },
  "mode": "balance",
  "teams": [
    { "id": "home", "name": "Reds", "colour": "#d64541", "people": ["alice", "bob", "dana"], "bots": ["bot:pixel", "bot:nova"] },
    { "id": "away", "name": "Blues", "colour": "#2e6fd8", "people": ["carol", "eli", "fay"], "bots": ["bot:bolt", "bot:echo"] }
  ],
  "bots": [ { "id": "bot:pixel", "name": "Pixel", "cast": "default:bot-sky", "level": "normal",
              "stats": { "stamina": 52, "speed": 47, "power": 55, "form": 50, "overall": 51 } } ],
  "calendar": [ { "day": "sat", "time": "10:00" } ],
  "rewards": { "play": { "xp": 5, "coins": 5 }, "win": { "xp": 10, "coins": 10 }, "draw": { "xp": 5, "coins": 5 },
               "best": { "xp": 5, "coins": 10 }, "per_day": 1 },
  "next": { "…": "a match, state scheduled" },
  "live": { "…": "a match, state live (absent when none)" },
  "played": [ { "…": "matches, state done, newest first" } ]
}
```

- **Two teams** with the ids, names and colours of the world's settings (`office.world.teams`; the sport themes'
  default is `home` "Home" and `away` "Away"). `people` lists the team's people; `bots` the bots that fill it up to
  the line-up's size.
- **The line-up's size** (`format.team_size`, players a side) is the world's `bots.fill_to`: soccer 5 by default, 3
  to 11; padel is always 2. With `fill_to: 0` bots fill no places: each soccer side plays the people it has (bots
  only make up a side of fewer than 3) and `format` has no `team_size`.
- **The teams** (`mode`, as in `office.world.teams.mode`). `balance`: the server splits the people into two teams of
  equal strength (by `overall`, with bots in the free places; sizes at most one apart, and as few moves as it can from
  the split before), again before each match, so every match is close. `split`: fixed teams; somebody new joins the
  smaller team. On the admin page an admin moves a person to the other team, which makes the teams fixed, or asks
  for even teams again; that choice wins over the config's `mode`.
- **A small world plays against bots.** In `balance`, while the world has fewer people than two half-full line-ups
  (5 a side: fewer than 6; padel: fewer than 2), every person is in the first team and the second is all bots: its
  `name` is then `"Bots"` and it has `"bots_only": true`.
- **Bots** (`matches.world.bots`) have a name, a character from the default cast (`cast`), a `level` (`easy`,
  `normal` or `hard`, the world's `bots.level`) and stats, which follow the people's. A team keeps its bots from match
  to match. Bots never earn anything. Their ids start with `bot:`; they are never people.
- **A match's bots are as good as the people who play in it**, so new people have a match, too. A bot beside people
  has the mean of those people's `overall` as its base. A whole team of bots (a small world's opponent, practice's
  team) has it 6 points lower at `easy`, the same at `normal` and 10 points higher at `hard`. No base goes over the
  level's own number, 32, 50 or 68: people who are fitter keep what they earned. A bot's stats are a little different
  for each bot and stat: up to 8 points from its base, never more than a quarter of it. So 5 a side against a team
  of bots, people up to the level's number win about half of the matches at `easy`, as many as they lose at `normal`
  and one in five at `hard`; in padel, without draws, 6, 5 and 4 in ten. `matches.world.bots` has the stats for a
  match of all the world's people today; a match's line-ups keep the ones it was played with.
- **The line-up.** A match takes `team_size` players from each team: the people who played the fewest matches in
  the last 4 weeks first, then the better `overall`; the others sit on the `bench`. Bots fill the free places.

## The calendar

`calendar`: the weekly matches, each a `day` and a `time` in the world's time zone (`office.timezone`), as in
`office.world.calendar`; `next` is the next one. Each weekly match starts on time, also when nobody watches. A time
that the spring clock change skips (02:30 on that night in New York) plays at the first time after it (03:00). A
server that was stopped at that time (a hosted world that sleeps) plays the matches it missed when it starts again
(the last 3 of the last 7 days): such a match then comes as `done` at once, with its timeline to replay, and pays as
usual. Matches missed while the world's matches were off (the office theme, or `office.features.matches: false`)
never play.

- **Play now** (`play_now`, admins, also on the admin page): the world's match, now. It pays as a weekly match.
- **Practice** (`practice`, any player, `level`: `easy`, `normal` or `hard`): the player's team, with them in it,
  against a team of bots at that level (team `bots`). At most 10 a day per person. Practice pays nothing.
- **One match at a time.** While a match is on, Play now and practice are refused, and they are refused when they
  would still be on when the next weekly match starts. A weekly match whose time comes while another match is on
  starts right after it.

## A match

`next`, `live` and each of `played` are matches:

| field | what |
|---|---|
| `id` | opaque |
| `kind` | `weekly`, `now` (Play now) or `practice` |
| `sport` | `soccer` or `padel` |
| `state` | `scheduled`, `live` or `done` |
| `at` | when it starts (scheduled) or started |
| `ends_at`, `duration` | live and done: when its timeline ends (`at` + `duration`, rounded up to the second), and its length in seconds |
| `engine`, `seed` | live and done: the engine version and its seed (the same line-ups, format and seed give the same timeline) |
| `format` | soccer: `team_size` (the bigger side's); padel: `sets`, `games`, `tiebreak_at`, `golden_point` |
| `home`, `away` | the sides: `team` (a team id, or `bots` for practice's bot team), `name`, `colour`, `players`, `bench`, and `bots_only` for a side of bots |
| `score` | done: `[home, away]`, goals (soccer) or sets (padel) |
| `sets` | done, padel: the games of each set, `[[6, 4]]` |
| `winner`, `draw` | done: the winning team's id; a soccer match can be a draw (`draw: true`, no `winner`) |
| `best` | done: the player of the match, a person (bots are never it); not there when nobody is: only bots played, or a soccer practice was lost by two goals or more and nobody of that team's people scored or set up a goal |
| `rewards` | done: what each person got, `{ "alice": { "xp": 15, "coins": 30 } }`: XP, and all the coins it added (XP's coins included); people the day's limit left out are not listed |
| `timeline` | the moments, oldest first: the live match and the 3 newest played ones (older ones keep their score) |
| `commentary` | with the timeline: the Game Master's lines for its key moments, made when the match starts and never changed after, `{ "lines": [{ "moment": 31, "text": "Goal! Ben sets up Ana: 1–0 to Reds. What a finish!" }] }`; `moment` is the index in `timeline` ([Game Master](game-master.md#match-commentary)) |

The weekly match's `id` is the same when it is `next` (scheduled) and after it starts. `played` holds at most 20
matches, newest first; practice matches only from the last day (5 at most).

A player in `players`:

```json
{ "id": "alice", "role": "fwd", "spot": [0.36, 0.5], "stats": { "stamina": 68, "speed": 61, "power": 72, "form": 74, "overall": 69 } }
{ "id": "bot:pixel", "bot": true, "name": "Pixel", "cast": "default:bot-sky", "level": "normal", "role": "gk", "spot": [0.04, 0.5], "stats": { "…": "…" } }
```

- People are found in the feed's `people` (name, character, worn items); bots carry their `name` and `cast` here.
- `stats` are the ones the match used (fixed when it started; for a scheduled match, today's).
- Soccer `role`: `gk`, `def`, `mid` or `fwd`; `spot`: where the player stands at kickoff, for a side that attacks
  toward x = 1 (mirror x for the other side). Formations (keeper, defenders, midfielders, forwards): 3 a side
  1-1-0-1, 4: 1-1-1-1, 5: 1-2-1-1, 6: 1-2-2-1, 7: 1-2-3-1, 8: 1-3-3-1, 9: 1-3-3-2, 10: 1-4-3-2, 11: 1-4-4-2.
  A bot keeps goal when the team has one; people take the forward and middle places first.
- Padel `role`: `right` (the drive side) or `left` (the backhand side, where the stronger smasher plays).

**Playing it.** A moment happens at `at` + `t` (server time; apps already keep the server's clock from the feed).
An app shows each moment when its time comes, never earlier, and the score so far from the moments shown: the
result is in `score` only once the match is `done`. An app that opens during a live match starts at the moment
that is due. A scoreboard or a card that shows a live match shows this same score so far, and changes when the next
moment that changes it comes. The server turns a match `done` within a few seconds after `ends_at`, pays it, and
posts a `match_result` event (below).

## The soccer timeline

The pitch is 0 to 1 both ways, as the broadcast camera sees it: x along its length (0 is the left goal line, 1 the
right one), y across (0 the far touchline, 1 the near one). The goal mouth is y 0.44 to 0.56. The home side attacks
toward x = 1 in the first half and toward x = 0 in the second (the teams change ends at half time). Two halves of
45 match minutes play in about 3 to 4 minutes.

```json
{ "t": 0, "minute": 0, "kind": "kickoff", "side": "home", "by": "bob", "to": "alice", "at": [0.5, 0.5], "end": [0.42, 0.38] }
{ "t": 1.8, "minute": 0, "kind": "pass", "side": "home", "by": "alice", "to": "bot:nova", "at": [0.42, 0.38], "end": [0.61, 0.3] }
{ "t": 3.6, "minute": 1, "kind": "dribble", "side": "home", "by": "bot:nova", "past": "carol", "at": [0.61, 0.3], "end": [0.74, 0.36] }
{ "t": 5.9, "minute": 2, "kind": "shot", "side": "home", "by": "bot:nova", "at": [0.74, 0.36], "end": [1, 0.47], "result": "goal" }
{ "t": 6.9, "minute": 3, "kind": "goal", "side": "home", "by": "bot:nova", "assist": "alice", "at": [1, 0.47], "score": [1, 0] }
```

| field | what |
|---|---|
| `t` | seconds from the start, one decimal; never goes down |
| `minute` | the match clock, 0 to 90 |
| `kind` | `kickoff`, `pass`, `dribble`, `tackle`, `shot`, `save`, `goal`, `half_time`, `end` |
| `side` | `home` or `away`: the side of `by` (none on `half_time` and `end`) |
| `by` | who did it (every kind but `half_time` and `end`) |
| `to` | `kickoff`, `pass`: who gets the ball |
| `from` | `tackle`: who lost the ball |
| `past` | `dribble`: the player beaten, when there was one |
| `assist` | `goal`: who gave the last pass, when there was one |
| `at` | `[x, y]`: where the ball is when the moment starts |
| `end` | `[x, y]`: where the ball goes (`kickoff`, `pass`, `dribble`, `shot`) |
| `result` | `shot`: `goal`, `save` or `wide` (the next moment shows it: a `goal`, a `save`, or the keeper's pass) |
| `score` | `goal`, `half_time`, `end`: `[home, away]` after it |

The order of a match: `kickoff`, play, `half_time`, `kickoff` (the other side), play, `end`. After a goal the other
side kicks off; after a save or a wide shot the keeper passes. A moment lasts until the next one: the app moves the
ball from `at` to `end` in that time and the players with it. The score is the number of `goal` moments of each
side, and it equals `score` in `half_time`, `end` and the match.

## The padel timeline

Points, games and sets. Padel scoring: 0, 15, 30, 40; at 40-40 one **golden point** decides the game
(`golden_point`); a set goes to `games` games with two clear, and at `tiebreak_at` all a tie-break to 7 points (two
clear) decides it; a match is the best of `sets` sets. The default is one set to 6 games, tie-break at 6-6, golden
point: about 4 minutes.

```json
{ "t": 0, "d": 3, "kind": "start", "score": { "sets": [0, 0], "games": [0, 0], "points": [0, 0] } }
{ "t": 3, "d": 4.6, "kind": "point", "set": 1, "game": 1, "serve": "alice", "side": "away", "how": "volley", "by": "carol", "shots": 7, "score": { "sets": [0, 0], "games": [0, 0], "points": [0, 1] } }
{ "t": 31.2, "d": 2, "kind": "game", "set": 1, "game": 1, "side": "home", "score": { "sets": [0, 0], "games": [1, 0], "points": [0, 0] } }
```

| field | what |
|---|---|
| `t`, `d` | when the moment starts and how long it lasts on screen, in seconds; `t` + `d` is the next moment's `t` |
| `kind` | `start`, `point`, `game` (after a game's last point), `set` (after a set's last game), `end` |
| `set`, `game` | which set (from 1) and which game in it (from 1; the tie-break is a game too) |
| `serve` | `point`: who serves |
| `side` | `point`: the side that won it; `game`, `set`, `end`: the side that won that |
| `how` | `point`: `winner` (a clean winner), `smash`, `volley`, or `error` (the other side missed) |
| `by` | `point`: who hit the last ball: the winner's player, or for `error` the player who missed |
| `shots` | `point`: the rally's length, the serve included (1 is a double fault, `how: error`, `by` the server) |
| `tiebreak`, `golden` | `point`: true in a tie-break; true for a golden point |
| `highlight` | `point`: a key point (break, set or match point) or a long rally: it gets more time |
| `score` | after the moment: `sets` won, `games` in the current set, `points` in the current game (counted 0, 1, 2, 3; show 0, 15, 30, 40; in a tie-break the plain count) |

The server: home's right player serves the first game, then away's right, home's left, away's left, and so on; in a
tie-break the serve changes after the first point and then every two points. The serve is from the right in a
game's even points (0, 2, …) and from the left in its odd ones. A point lasts `d` = 1 + 0.5 × `shots` seconds (a
highlight 1.5 + 0.8 × `shots`, at most 12): the app draws a rally of `shots` shots that ends as `how` says, by `by`.
The match's `score` is the sets each side won in the `set` moments, and `sets` their games.

## Results and the feed

When a match ends the server:

- keeps its result in the office's results (the store's `match_results`, next to the challenges' results; the
  feed's `matches.results` and `champion` stay the challenges' only);
- pays the people who played, in the ledger, with the rules in `rewards`: `match_play` for playing, `match_win` for
  the winners (`match_draw` for both sides of a draw), `match_best` for the player of the match. XP also adds coins,
  as everywhere in the office ([model.md](model.md#scores-and-levels)). Weekly and Play now matches pay at most
  `per_day` matches a person each office day; practice pays nothing;
- posts a `match_result` event (not for practice): `actor` the player of the match, `targets` the other people who
  played, `subject` `{ "kind": "other", "ref": "<match id>", "title": "Reds 3–2 Blues" }`, and a text such as "Reds
  beat Blues 3–2" (padel: the games of a one-set match, else the sets). The text is the [Game Master](game-master.md)'s
  news, not the player's words: the apps' line of it has his name and mark. In a club the line that comes at the
  match's end is tagged "Result", where other news that comes now has "LIVE": the match is over;
- gives the match one line in What's new (not for practice): an item of `whats_new` with `kind` `match`, `id`
  `match:<match id>`, `at` the match's end, and the result with the player of the match as its `title`: "Reds beat
  Blues 3–2. Player of the match: Ana". The server makes these lines from the matches it keeps (the newest 20) each
  time it sends them, so they name people as the world does now, and nobody who left it.

## Actions

| type | who | fields | what |
|---|---|---|---|
| `practice` | a player | `level`: `easy`, `normal` (default) or `hard` | a practice match now; refusals: `forbidden` (not a player of a world with matches), `invalid` (a match is on, or the weekly one starts soon), `rate_limited` (10 a day) |
| `play_now` | an admin | none | the world's match now; refusals: `forbidden` (not an admin, or no matches here), `invalid` (a match is on, the weekly one starts soon, or nobody plays yet) |

Both are in `viewer.can` when the viewer may do them (`practice` for the world's players, `play_now` for admins). As
with every action, the answer is only the result: the match it started comes in the next feed (and the live socket's
update) as `matches.world.live`.
