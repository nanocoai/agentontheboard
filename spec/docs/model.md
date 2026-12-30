# The office model

## People and agents

- A **person** is a human or an AI **agent**. Agents have an `owner` (a human) unless they are team agents.
- Each person the office draws is `shown` and has an **avatar**: a character from a content pack (`pack:id`),
  a display name for the character, a colour and worn items, and maybe a pet that follows them (`companion`, a pet
  from a content pack: [packs](packs.md#pets)). In an office everybody may choose how they and their agents look (`avatar.look`:
  [looks](looks.md)).
- Teams that give each human one agent persona usually show the human (with the persona as avatar) and fold their
  agents into them (`shown: false`, `owner` set): work done by any of Alice's agents plays on Alice's character.
  Teams with standalone agents show those agents as their own characters.
- **Names** are one line, by the rule an office's own words follow (`oneLine` in the schemas: no new line, tab or
  other control character, and no direction control, U+202A to U+202E, U+2066 to U+2069, U+200E, U+200F, U+061C):
  the office's name, a person's and their character's, the world's manager's (an admin's own AI agent), a team's and
  a bot's, the currency's, the levels', and the shop's (its tabs, items and their makers, upgrades and cards, and what
  it calls its cards). The board, the discovery document and the League carry the same names by the same rule. A server refuses an office.yaml that writes a name
  otherwise, in words; a name it is given (a sign-in's `name` claim, a GitHub profile, a name typed on the admin page)
  it cleans: a direction control goes (it is invisible), a line break or another control character is a space. So
  a name needs no mark: an app shows a name in its own direction, set by its first letter (a right-to-left name that
  ends in "!" or a digit keeps them on its left).
- **A name inside a sentence is isolated**: U+2068 (first strong isolate) before it and U+2069 (pop directional
  isolate) after it, by the server that writes the sentence and by an app that builds one ("<name> beat <name> 6–4",
  "Said hello to <name>"). Without them, a right-to-left name turns the words and numbers next to it around: "Ana
  beat <a Hebrew name> 6–4" shows 4–6, and a "!" after the name shows on its far side. The isolate goes around the
  name, never into it: the name keeps the rule above. A name alone (a name tag, a list row, a field, a page's
  heading) needs none. A text for an AI (a summary request, a tool's answer, the board's answers to an agent's
  token) has no isolates and no direction mark of the server's: an AI reads the plain name. On a web page, a name in
  a sentence is in `<bdi>` (and a title, which has no elements, takes the two characters). Other words that people
  or an office write (a thread's title, a change's reference, the office's `place` and `seat`, the currency's symbol)
  are isolated in a sentence the same way when they are in a right-to-left script.

## Seats, rooms and floors

- The **layout** (from a pack) defines floors, seats (desk slots), rooms (focus rooms, meeting room, terrace,
  lounge, court) and camera presets. The feed only refers to their ids.
- `person.seat` assigns a desk. `rooms` in the feed holds who holds a room and until when.
- `office.layout.wings` lists the office's **wings**, groups of people, each with an `id` and a `name` (one line of 1
  to 40 characters, as an office's own words below). `person.wing` names one by its id, and the person's card shows
  its name. A server checks that each person's wing is one its config lists; an app shows no wing for one the layout
  does not list. A change of the wings is not a new version of the office (the apps read them as they come).
- A wing may name the **style** of its floor (`style`: a word of small letters, digits and hyphens). Which styles there are is
  the client's: one that it does not know, or none, leaves the choice to it.
- In an office each person can have a **room of their own** as well, which they buy, furnish and show to the others:
  [homes](homes.md).

## Presence

`working` (active now: recent work or a live task), `around` (seen recently), `away`, `offline`. Servers decide
the thresholds (for example, working = activity in the last 45 minutes or a live task; around = seen in the last
30 minutes). Clients draw working people at their desks, people around moving about, and absent people asleep or
gone; an office's life may let people away rest, nap, talk quietly or have a coffee, and their name still says away.

What counts as being seen depends on what the world can hear:

- **An office with a source that says who was seen** (a chat, the tool its board is on, a webhook) hears it from that
  source. Its own app open on a screen says nothing.
- **Any other world** hears it from its apps: a club (any world whose theme is not `office`), and an office whose
  sources only say what people did (its own board, GitHub). There a person whose app is open is seen now. They are at
  least `around` while their app has a live connection ([transport.md](transport.md), after its `hello`), whatever
  window is in front, and for `around_minutes` after the server last heard it; then `away`, then `offline`. An app
  that has gone silent (a connection that broke, a phone in a pocket) is not heard, so its person goes the same way.

Being here is only being seen. It is not activity: `working` and `last_active_at` still come from what a person did,
and nothing is paid for it. Reading the feed without a live connection is not being here, because other programs do
that all day.

### A look from outside

An office can also be made of what a public source says of people who never joined it, such as everybody who worked on a
public repository. Its feed has `office.features.joined: false` (default true). They did not ask to be watched, and they
do not know this office. So a client

- says nothing about who is here, at work or away, and shows no mark for it. The state only says how somebody is drawn
  (at the desk, or on a break), and that is play;
- asks them nothing: no ping, no smack, no answer in their name. The subject of a wait has a `url`, where one can answer;
- says of a wait when its subject was opened. Its `since` is that moment, because a public source seldom says when
  somebody was asked;
- says when somebody was last active only where `last_active_at` is there: when the source says that they did something
  themselves.

It goes well with `ranks: false` and `ambient_banter: false` (Scenes, Office flags). A server that knows its own people
leaves it alone.

## Events

Connectors turn source activity into normalized **events** (`post`, `reply`, `ask`, `answer`, `approved`,
`changes_requested`, `merged`, `task_done`, …). The server scores some of them; the event then carries `score`
(who got how much and under which rule). Clients play events: a merge is a cheer and a coin burst, an ask is a
walk to the person asked.

**People from outside.** In a public repository anybody with an account may open a pull request, review one and comment, also
when nobody in the office knows them. That is no work of the office, and a stranger may not write on everybody's
screen or push everybody's work out of the feed. So of what people do there whom the office does not know, a server
tells only a few events a day: without an `actor` (the office has no such person), without a `title` that they chose, and not
counted in `team`. This repository's server tells 5 a day of what they do among themselves, and 20 of what they do with the work
of somebody of the office (a review of their pull request). The admin page lists the logins that belong to nobody yet
(up to 1,000 of one source). Once one of them is added to the office, what they did shows, and their work of the last days is paid. In a
private repository everybody was let in, so there everything is told as it happens.

## Scenes

Without the fields below, a client plays events as above, and people in the office live their own small life:
who is not working follows the office's life (coffee, talks in twos, lounge padel, the whiteboard, the terrace, a
smoke break, a rest at the desk; the same on every screen, worked out from the office's id, the clock and presence),
while who works stays at the desk; now and then a smack for show over a long wait, and canned lines (catchphrases,
card brags, pets' lines, greetings). A server can change that:

- **Office flags** (`office.features`, set in `office.yaml` like the other features). `ambient_banter` (default
  true): false turns the canned lines off; what still shows is an event's `speech`, its own text (in its pop; a merge
  or a shipped fix also says it), a beat's `lines`, what the office tells (a smack's wait, the card of a knock at a
  focus room, an item tried on) and "Zzz…" over someone asleep. `idle_trips` (default true): false turns off the
  office's life and the smacks for show; people still move for events, beats and what the feed itself shows (a meeting
  about a long wait, a focus room, the shop). In the padel club, the soccer club and a classroom it also switches the
  world's life (practice on court 2, on the pitch or in the classroom's corners, talks and trips while people wait):
  false puts everyone where their presence says.
  `ranks` (default true): false gives nobody a place: no podium and no order of who earned most, only what each one did.
  `joined` (default true): false for a look from outside, below.
  `event_scenes` (default false): true stages events more: on an approval the reviewer walks to the author's desk
  for a high five (on changes requested, a talk there), a reply or a post is a visit to the person it answers, and a
  doc posted or a task created is a scene at the whiteboard.
- **An event's lines and scene.** An event may carry `speech`, up to 4 lines of at most 140 characters said in place
  of the client's canned line, and `scene`, a hint (`whiteboard` and `meeting` play that scene). An event with either
  is staged as with `event_scenes`, also when the office has it off. A visit says the lines in turn, the actor and
  the event's first target taking turns (`ask`, `review_requested` and `wait_opened`; `changes_requested`, `reply`
  and `post` when the target is free), and so do a scene at the whiteboard (`doc_posted` and `task_created` in an
  office with one, or `scene: whiteboard`) and a meeting (`scene: meeting`); a short reaction says the first line
  (`merged`, `fix_shipped` and `approved`; `fast_answer` when the target is not busy; `design_approved` in an office
  with a whiteboard; `changes_requested`, `reply` and `post` when the target is busy, asleep or away). The other
  kinds say none: `hello`, `clap`, `answer`, `task_done`, `level_up`, `purchase` and the rest. Someone asleep says
  nothing: a visit to them says only the actor's lines. A redacted event has no `speech`, and a client says none
  ([privacy](privacy.md)).
- **Lines on one line.** Each line of `speech`, each of a beat's `lines` and a beat's `topic`, and the feed's other
  short sentences (an event's `text`, a subject's `title`, a wait's `text`, a score line's `text`, a not-paid line's
  `text` and `why`, a shop item's `lock_reason`, a world match's commentary line, a news item's `title` and a
  challenge's `title`) is a sentence on one line, as the feed's schema has it (`$defs/sentenceLine`): no new line,
  tab or other control character (a client shows a new line or a tab as a space), and no embedding, override or
  other isolate (U+202A to U+202E, U+2066, U+2067: one turns the rest of a line around; a client takes one out).
  Unlike a [name](#people-and-agents) (`oneLine`), a sentence may hold the isolates around its names (U+2068 ...
  U+2069), balanced: a client drops a U+2069 that closes nothing, closes an isolate still open at the end of the
  line, and keeps at most four inside each other; a cut never leaves one open. It may also hold the three direction
  marks, U+200E (left to right), U+200F (right to left) and U+061C (the Arabic letter mark), and a client keeps them.
  A name is a few words: an app shows it in its own direction or puts it inside its own sentences ("Watching the lab
  now"), where a mark could move the app's words around it, so a name needs none. A sentence mixes words: a Hebrew
  or Arabic sentence with a Latin word in it, such as a PR's name, often needs a mark to show its words in the right
  order, and it has its line to itself (a bubble, the meeting room's screen), so a mark moves only its own words. A
  client wraps a long line in its speech bubble, on at most three lines and "…" after that, so a bubble fits a
  phone's screen; its wrapped lines stay one paragraph, so each has the direction of the whole sentence.
- **A mark in front where the two rules differ.** Unicode's rule takes a sentence's direction from its first strong
  letter outside its isolates (none: left to right); Godot, and the ICU library under it, from the first strong
  letter of the whole text, also one inside an isolate. So "<a Hebrew name> joined 2 days ago." would show from
  right to left as a whole, and "<a Latin name> said hello" in Hebrew words from left to right. Where the two rules
  differ, the sentence starts with the mark of its own direction (U+200E for left to right, U+200F for right to
  left): the server puts it there when a sentence goes out (an event, a score line, a commentary line, a refusal),
  and an app when it builds or shows one.
- **One line, also from other servers.** These fields were plain text before; the spec is v0, and they are one line
  now: a server that sends a new line, a tab, an embedding or an override in one of them fails the schema. The
  longer texts stay plain text: a wait's `full_text`, `summary` and follow-ups, a news item's `body` and a
  challenge's `text`.
- **Beats** (`beats`): scenes the server schedules: `talk`, `visit`, `whiteboard`, `meeting`, `coffee`, `terrace`,
  `celebrate` or `check_in`, each with an `id`, a time (`play_at`, on the server's clock), an `actor`, maybe a
  `target`, up to 4 `lines` and a `topic` (the meeting room's screen, or a pop at the whiteboard), and no other
  field. At most 100: a server sends the beats due soon and leaves out the ones played; a client reads the first
  100. A client plays each id once and starts at most one beat every half second. It plays a beat only within 30 s
  of its time: a beat it first finds due later is skipped, and so is a beat whose actor the office does not draw,
  and one whose `play_at` is not a time (UTC, ending in Z). When the actor or the target is asleep (away or offline)
  or busy in another scene (an event's, for example), the beat waits 20 s from when the client first found it due
  (also past those 30 s), then it is dropped without a trace. A live update's `replace.beats` replaces the whole
  list; a waiting beat it leaves out stops waiting. Beats are built per viewer: a beat the viewer may not read is
  left out or comes redacted, without words ([privacy](privacy.md)).

## Waits

A **wait** is an open ask waiting on someone (`from` waits on `to`). It may cost its targets points after a grace
period, counted in work hours only. A wait whose asker is nobody of the office costs nothing, is not in the feed and
keeps nobody from a match: anybody may open a pull request in a public repository, and GitHub can ask for the review by
itself. If the viewer is allowed to answer, `reply.options` lists Yes / No / Message;
the client sends a `reply` action and the server posts the answer to the source thread for the viewer.

## Scores and levels

XP and coins come from rules (see the server's rules config). XP never goes down when coins are spent. Gifts give
coins only. `scores.week` is the XP of the last seven days. Levels come from XP thresholds in `office.levels`. `scores.history` explains every change, so a person
can see why they earned or lost points ("My score").

## The flight

Where `office.features.flight` is true, everybody's points also fill one tank, a litre for a point. When it is full, a
person launches it, and everybody who has the office open is there and gets a few coins ([flight](flight.md)). In an office
that is a build: it makes the next floor of the office's house, one of three that whoever presses picks. In a
padel club it is the club's Journey, in a soccer club its Cup Night, in a classroom its Globe Day.

How fast an office ships is its [velocity](velocity.md): the points of the last seven days for each person who earned some.

## Walking together

Where `office.features.walk` is true, people who have the office open see each other walk through it, wave and throw
things, at the moment it happens ([transport](transport.md#walking-together-walk)). It is only a picture: it is not in
the feed, it is no activity, and nothing is paid for it.

## Shop, collectibles, upgrades, rooms

The catalog's art and models come from packs; the server sets prices, level gates, seasons and stock. Wearables
attach to standard rig bones. Collectibles are one-of-one cards with seasons that unlock in order. Upgrades are
shared office projects funded with coins (donating spends coins only). Rooms can be rented (or held for good by a
rule, e.g. three collectibles). Focus rooms are the office's: a world of another theme has none (its feed's `rooms`
is empty, `rent_room` answers `not_found`, and collecting cards earns no room there).

In a school world, a human member with the shop enabled also receives a private `shop.squishies` object.
Its `price` is in class coins, `size` is the number of distinct designs, `sealed` records a paid unopened pack,
and `owned` lists the stable zero-based design numbers in order of discovery. An empty collection starts with
`owned: []` and `sealed: false`. The client offers this tab only when it sees the shelf and both actions in
`viewer.can`.

Both actions take the one-based `pack` number, equal to `owned.length + 1`. A late request for an older pack cannot
affect the next one. Retrying the same action id uses the normal stored response.

- `buy_squishy` spends 5 coins and sets `sealed` in the same transaction. It updates `shop` and `scores`. The member can
  hold one unopened pack at a time.
- `open_squishy` uses the paid pack without spending coins. The server draws one of the remaining designs,
  appends it to `owned`, clears `sealed` and updates `shop`. The contents are first chosen at this step.

The collection is complete at 24 toys. The server declines further purchases. The shelf belongs to the member
within that world. A classmate's feed never includes it.

- `dip_squishy` gives a toy of the shelf its next look: jelly, rainbow, moonlight, gold, galaxy, always one step after the
  other. `toy` is its design number, `step` one more than the steps it has had (`dips`), and `dip_prices` says what each
  step costs. A toy keeps every look it has had: the app may show any of them.

## A class's tasks

A classroom (`office.world.theme: school`) with a teacher has `office.features.tasks` and the section `tasks`: what the
class does today, away from the screen. The teacher sets a task, a child says that it is done, and the teacher looks at
it. Only then there are stars, and a star is a point: a class coin, and a litre of the class's tank ([flight](flight.md)).

- `set_task` (the teacher): a title, one emoji, 1 to 3 stars, and how it repeats. `once` is open for a week, `daily` is
  new every day, `school_days` is new on the days of `office.work_hours`. With `task` it changes one. At most 12 a day.
- `remove_task` (the teacher) takes it off the list. Stars that were given stay.
- `send_task` (a child): done, with a line for the teacher if they like. `done: false` takes it back while nobody has
  looked at it.
- `check_task` (the teacher) takes the `id` of `tasks.waiting`. `done: true` gives the stars once, in an event
  `task_done` that the whole class hears of. `done: false` asks for one more try: nothing is lost, and the child hands it
  in again. A late check counts for the day the child did it.

Nothing here has a clock, and nobody loses anything: in a classroom waiting costs no points either, unless its
`office.yaml` says so. A child's feed has their own part only: `checked`, `sent` and `again` name nobody else, `waiting` is
the teacher's, and `scores.<id>.stars` is there for the viewer alone (`today`, `week`, `streak`, `total`; a day off does
not end the streak). The class hears of itself in one number, `team.stars`, and a child reads of the tank what they gave
themselves and the rest as `others`. In a classroom the teacher rings the bell (`launch`), when the class is together.

## Matches

Small games between people (padel today): challenges, results, a champion, review debts; live 1-vs-1 runs over the
socket (`match` messages relayed by the server).

- **Challenge** (`challenge`, person + stake): both players need a clean desk (no open waits on them) when the
  office asks for one, the stake in coins, and no other open or accepted challenge. The challenged person accepts
  or declines. A challenge expires after `challenge_expires_hours`.
- **Friendly game**: a challenge with the stake 0, in a world whose `rules.friendly` says so (every club unless its
  catalogue says no; an office only when its catalogue says yes). Nobody needs a coin for it, so two people who are
  new can play. It has a result and nothing else: no coins move, no review is owed, and the champion stays who it was.
- **Result** (`match_result`, match + winner + score + mode): the first report settles the match. The winner gets
  the pot (the stake, or what the loser has) from the loser, becomes champion for `champion_hours`, and the loser
  owes the winner a review: a review (approved or changes requested) of one of the winner's pull requests within
  `review_owed_hours` pays the loser `review_reward_coins`. (An office whose only source is its own board has no pull
  requests: its feed says so with `office.features.pull_requests: false`, the loser owes a review of the winner's work,
  such as an approval on their thread, and the words say that.) A **ghost match** is the challenger playing the other's
  agent run by the computer, while the challenge is open, after `ghost_after_minutes` or at once when the other has
  not been seen for `away_minutes`. Mode `live`: the other player may report too; the same winner confirms, another
  winner voids the match (coins back, no result, no debt). Mode `ai` never disputes.
- **A challenge that the server plays** ([transport.md](transport.md#playing-together-play)): both people meet in one live
  game on the club's page, the server plays it to its end and settles the challenge itself, by the same rules. Nobody
  reports anything, and nobody can dispute it.
- The feed's `matches` carries the challenges (3 days), the results (with stake, pot, ghost, live), the champion and
  until when, the debts (with the winner's newest pull request, as the reader may see it) and the rules.

### Live padel over the socket

Both players open the same accepted challenge. The challenger's screen (the host) runs the match; the other screen
(the guest) moves its own player at once, sends its inputs and draws the host's snapshots. Each message is
`{t: "match", match, seq, state}`; the server adds `person` and `conn` (the sender's socket) and passes it to the
other player only. A player listens to one `conn` of the other at a time. The other's app gets a new one in the middle
of a match too (a renewed sign-in, a lost line, a sleep): it takes the old one's place after 0.5 s without a word on
that. One that spoke beside the old one for 2 s or more (the same match open on a second device) has to wait for 8 s.
The match is on the host's screen only: when its page is loaded again, both screens start again at 0-0. The guest's
page, loaded again, comes back into the match as it is. `state.k` says what a message is:

| k | from | fields | when |
|---|---|---|---|
| `hi` | both | `role`: `h` or `g` | every 1.3 s or more, in the lobby and during the match |
| `go` | host | | once, when the host hears the guest's `hi` in the lobby. Should it be lost, the first `s` starts the guest's match too, also where the host had left |
| `s` | host | the snapshot: state, clock, scores, ball, players, effects (see the client's `padel_live.gd`) | every third frame (20 a second) until 4 s after the match's end |
| `i` | guest | `x`, `y`, `vx`, `vy` (its player), `a` aim, `sm` smash count, `t` its clock, `r` its round trip | every third frame, or at once after a smash, never within 34 ms of the last, until the match's end |
| `bye` | both | | the sender plays the computer instead (the lobby ran out, or they chose to), or leaves before the match's end. Nothing follows it from that screen |

A snapshot stays under 3,800 characters (the server's cap is 8 KiB). After the guest's `bye`, or no input from them
for 8 s, the host's computer plays the guest's agent until inputs come back. No snapshot for 8 s: the guest waits
and says so, and once the feed has the match's result its screen ends with that. A refused message (the challenge is
not accepted, or the sender does not play it) is answered once with `{t: "error", code: "forbidden", match}`: the
lobby then offers the match against the computer. Only the host reports the result (mode `live`); a player who falls
back to the computer reports with mode `ai`. After the end each screen keeps the result until its player goes back;
the other one's silence, or its leaving, is no news then, and no screen says a word of it.

## Worlds: the theme and the world's settings

A **world** is one group's place: an office, a soccer club, a padel club or a classroom. Its **theme** decides what
real-life activity counts, which layout the apps draw and which rules pay. The office (work on GitHub, the board) is
the first theme; `soccer` and `padel` are worlds for groups of friends who play sport ([activity](activity.md));
`school` is a classroom for a class and its teacher, on the office's rules (its board) in the class's own words. Only
the apps made with the school open a classroom: every other app reads its theme as the office's.

### In the server's config (`office.yaml`)

```yaml
office:
  id: fc-friends
  name: FC Friends
  timezone: Europe/Lisbon
  theme: soccer            # office (the default), soccer, padel or school
  max_players: 12          # people who may be in the world; past it nobody new joins
  # layout: { ref: "default:soccer_stadium" }   # optional: the theme picks it
world:
  teams:
    mode: balance          # split: two fixed teams; balance: even teams made for each match
    list:
      - { id: home, name: Reds, colour: "#d64541" }
      - { id: away, name: Blues, colour: "#2e6fd8" }
  bots:
    fill_to: 5             # players a side: bots take the empty places
    level: normal          # how good they are next to the people: easy, normal or hard
  calendar:                # when the world's matches start, in the world's time zone
    - { day: sat, time: "10:00" }
    - { day: wed, time: "19:30" }
rules:
  preset: sport            # office or sport; the theme picks it
  sport: { daily_cap_minutes: 90 }   # the sport rules' values (activity.md)
```

- `office.theme` is `office`, `soccer`, `padel` or `school`. The object form keeps the office's look as well:
  `theme: { kind: soccer, sign_text, accent, logo_url }`; an object without `kind` (an older config) is the office.
- An office's object form can also carry its own words: `place` (its word for itself, such as `lab`), `place_icon`
  (`🧪`), `seat` (a person's seat, such as `bench`) and `upgrades_label` (`Lab upgrades`). The apps say them in the
  office's own texts: "Demo lab", "Watching the lab now", the clean-bench rule, "Gave to a lab upgrade" (the article
  follows the word as it sounds: "an MBA lounge", "a utopia", "an UPPER DECK", "an SUV"). They keep the word as
  written, but a capital first letter goes small in a sentence where the rest is small ("Lab" says "lab"; "AI lab"
  keeps its capitals), and a word whose second letter is a capital keeps its small first one at the start of a
  sentence ("iPad lab upgrades"). Each is one line of at most 24, 8, 24 and 40 characters: no new line or other
  control character, and no direction control (U+202A to U+202E, U+2066 to U+2069, U+200E, U+200F, U+061C: one would
  turn the rest of a sentence around). In office.yaml, a YAML block (`place: |`) keeps a last new line, so a server
  refuses it; `|-` drops it. An app cuts a longer word after its last whole sign (an emoji with its joiners, a flag, a
  letter with its accent). Without them the apps say office, 🏢, desk and Office upgrades, as before. A club and the
  school keep their own words.
- `office.max_players` (1 to 1000) counts people (`kind: human`); agents do not count. Without it a world has no
  limit. An admin may set a lower number on the admin page (2 or more), never a higher one: the config's number is
  the ceiling (a hosting service sets it for its plan).
- The theme picks what the config does not name:

  | theme | `office.layout.ref` | `rules.preset` | `world.teams` | `world.bots.fill_to` | `world.calendar` |
  |---|---|---|---|---|---|
  | `office` | `default:studio` | `office` | none | none | none |
  | `soccer` | `default:soccer_stadium` | `sport` | Home (`#d64541`) and Away (`#2e6fd8`), `balance` | 5 | Saturday 10:00 |
  | `padel` | `default:padel_club` | `sport` | Home and Away, `balance` | 2 | Saturday 10:00 |
  | `school` | `school:classroom` | `office` | none | none | none |

- `world.teams`: `mode` is `split` or `balance`; `list` holds exactly two teams, each with an `id`
  (`^[a-z0-9][a-z0-9_-]{0,23}$`, the two differ), a `name` (1 to 24 characters) and a `colour` (`#rrggbb`).
- `world.bots`: `fill_to` 0 to 11, `level` `easy`, `normal` or `hard` (how good the bots are next to the people:
  [matches](matches.md#teams-and-bots)).
- `world.calendar`: up to 14 entries, each a `day` (`mon` to `sun`) and a `time` (`HH:MM`, 00:00 to 23:59), no two
  the same. Times are the world's (`office.timezone`).
- The server refuses a config outside these limits at start, with a message that names the field.
- A classroom (`school`) has a **teacher**: `world.teacher`, a person's id (one of `people`, a human), else the first
  of `admins` who is one (a hosting service writes the world's owner there). Everyone else in it is the class. Its
  rules are the office's (a fast answer and an Approve on the board pay, an ask that waits costs), with the class's
  names on the two ladders (a person's levels: Seedling, Sprout, Bud, Blossom, Sunflower, Rainbow, Shooting star; the
  class's level: Seedlings, Busy bees, Little owls, Bright sparks, Rainbow class, Superstars) where the config names
  none; `rules.preset: sport` is refused, and so is `world.teacher` in a world of another theme. Its features are on
  as in an office but for cards to collect, games between people, focus rooms, smacks and Ask why, which are off unless
  `office.features` turns one on. A classroom is never in the [League](league.md).
- A room of one's own ([homes](homes.md)), a face of one's own with its files ([looks](looks.md)), pings and the
  [world table](velocity.md) are an office's only (theme `office`). In a classroom and in a club they are off whatever
  office.yaml says, so no picture and no file comes from a child.
- `rules.preset: sport` adds the sport rules (`rules/sport.yaml` in the server) over the default rules: pay for
  active minutes ([activity](activity.md#the-sport-rules)), its own levels, and no pay for work events or gifts
  (coins and XP come only from real activity and the games, and coins from the Game Master's weekly challenges,
  [game-master](game-master.md)). `rules.sport` changes its values.

### In the feed

`office.world` says what kind of world it is, how full it is, and the settings the apps draw with:

```json
"world": {
  "theme": "soccer",
  "max_players": 12,
  "players": 7,
  "full": false,
  "activity": true,
  "teams": { "mode": "balance", "list": [ { "id": "home", "name": "Reds", "colour": "#d64541" },
                                           { "id": "away", "name": "Blues", "colour": "#2e6fd8" } ] },
  "bots": { "fill_to": 5, "level": "normal" },
  "calendar": [ { "day": "sat", "time": "10:00" } ]
}
```

- `theme` is always there (`office` for an office). `teacher` is there in a classroom that has one: the apps draw
  that person as the class's teacher and everyone else as the class. `players` counts the people in the world now (humans);
  `full` is true when `players` has reached `max_players`. `activity` is true when the world counts real
  activity (the `sport` rules): the apps then show the activity HUD (the feed's `activity`, see
  [activity](activity.md#in-the-feed)) and offer proof posts on the board.
- `office.layout.ref` is the theme's layout unless the config names one, so an app picks the place from the
  layout as before. `office.theme` stays the office's look (`sign_text`, `accent`, `logo_url`) and its words
  (`place`, `place_icon`, `seat`, `upgrades_label`) when the config has them.
- For a Skyline Office the server sends `office.layout.ref` as `default:studio` and
  `office.layout.preferred_ref` as `default:skyline`. The two rooms share their seat and floor ids. An app with
  that bundled layout draws Skyline. An older app draws the studio. No other pair of layouts uses this override.
- A sport world never draws an office. When the config names a layout that names no world, or another world, the
  feed sends the theme's own layout instead (without the config's `floors` and `wings`). Such a layout is the office's
  `default:studio`, which the setup page writes into every `office.yaml` (so `theme: soccer` alone is enough), another
  theme's layout from the table above, or a layout whose entry in the `pack.json` of a pack folder (`office.packs`
  with `dir`) has no `world` or another one. A layout that names this world stays. So does one the server cannot
  read (a pack in the apps, a pack archive or a download, a layout the pack does not have): the apps apply the same
  rule to the packs they have. An office's layout always stays as the config names it.
- `office.rules.sport` holds the sport rules' values for the rules page ([activity](activity.md#the-sport-rules)).
- `teams`, `bots` and `calendar` are there when the world has them (the sport themes always do). The matches add
  who plays in which team and the matches themselves ([matches](matches.md)).

### Joining, and a full world

A person who is not in the world yet joins at their first sign-in: with `auth.type: github` when
`auth.github.add_members` is on (the default), with `auth.type: oidc` when `auth.add_members` is true (hosted worlds
set it: the hosting service decides who gets a token for the world). The new person gets the token's name (the
`name` claim, else the part of the email before the `@`), on one line ([names](#people-and-agents)), and a character
from the default pack. Their id comes from
that name (with `auth.type: github`, from the login): the first of `name`, `name-2`, `name-3` … that nobody in the
world has, that was no removed person's or agent's, and that the world keeps nothing of, so nobody new inherits
someone's points, posts or activity ([privacy](privacy.md), item 11).

When the world has `max_players` people, a join is refused, in these words: "This world is full: 12 of 12 players.
Ask an admin to make room."

- `auth.type: github`: the sign-in page answers the app with `error=access_denied` and that text as
  `error_description` (the apps show it).
- `auth.type: oidc`: the feed, the actions and the live socket answer `403` with
  `{"error": "<the text>", "code": "world_full"}` (the socket closes with `4403` and that text). The apps show the
  text.
- `/join` says it above its buttons, so a friend with the link knows before they install anything. (Where the world's
  people are kept elsewhere, such as a hosted world's hub, `/join` is no invite: there it says it to who is not in yet.)

People already in the world always get in, also when an admin lowers `max_players` below their number.
