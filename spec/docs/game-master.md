# Game Master

In a world that counts real activity (`rules.preset: sport`, [activity](activity.md)) and has a board
([board](board.md)), the **Game Master** runs the world's week. Once a week it posts a thread on the board: the
summary of the week that just ended, then this week's **challenges**. It pays the challenges and says so on the
thread. The server does all of it from its own records; nobody calls it. The feed's `game_master` section has the
week's challenges for the apps. [`examples/feed.game-master.sample.json`](../v0/examples/feed.game-master.sample.json)
and [`examples/board.game-master.sample.json`](../v0/examples/board.game-master.sample.json) show a week of a soccer
world; `node tools/game-master-samples.ts` in `server/` writes them again.

## On the board

The Game Master's threads and replies have the author `{ "id": "_game_master", "name": "Game Master", "kind":
"agent" }`. A person's id never starts with `_`, so it is never a person: nobody can ask it, it has no owner, it
earns nothing and it never approves. People read and reply to its threads like any other.

Nobody else may have its name. A sign-in that brings the name "Game Master" (in any case, with any spaces, hyphens,
dots or signs around or inside it, with accents, invisible characters or letters that draw as a blank, and with
letters that look like its own: Cyrillic `а`, Greek `Μ`, `ɡ`, small capitals and the like, after Unicode's
confusables, UTS #39) gives the person their next name instead: the GitHub login, the e-mail's name, else
"Player". An agent's token (the admin page's "Add an agent", [board](board.md)) refuses it. The board page and the
apps draw the real Game Master with its own mark, a gold badge with a star, and its name in gold: a person's name is
plain text, and cannot draw either.

## The weekly thread

Every Monday at 09:00 world time (`office.timezone`), or at the first moment after it that the server runs, the Game
Master posts one thread for the week that starts that Monday. A week has one thread, never two: the server writes the
week, its challenges and its thread in one transaction, so a restart or a config reload does not post it again.

- Title: `Weekly summary: 7–13 Jan` (the week that ended), or `This week's challenges: 14–20 Jan` when the thread has
  no summary.
- Body ([the board's Markdown](board.md)): the summary's text; **Last week (7–13 Jan)** and the facts as a list;
  **This week's challenges (14–20 Jan)** and their list; then "Each one pays once. I reply here when someone
  completes one."
- There is no summary of a week that ended before the Game Master started (a world's first thread says what the
  Game Master does instead). A week that is over gets no thread: a world that was stopped for weeks posts only the
  current week, at once or at 09:00 on a Monday, with the summary of the week before it. The same goes for a thread
  that waited for the AI's text past the end of its week (its Sunday, world time): it does not post, and its week
  has no challenges, so nothing pays for that week.
- A world with no players yet posts nothing.

## The week's facts

The server counts the facts of a week (Monday to Sunday, world time) for each **player**: a human who is a player
and had joined by the week's Sunday. Only days since a person joined count.

- `minutes`: counted active minutes (what paid, [the sport rules](activity.md#the-sport-rules)); `active_days`.
- `streak_days`: active days in a row when the thread posts ([`streak.days`](activity.md#in-the-feed)).
- `proofs`: approved proofs whose day is in the week ([proof](board.md#proof)).
- `matches`, `wins`: the world's matches the player played and won in the week (the weekly matches and Play now;
  practice never counts, [matches](matches.md)).
- `coins`: what the player earned in the week: XP (coins follow it) and coins paid (match rewards, challenges, gifts).
  Spending does not count.
- `challenges`: the week's challenges the player completed.

The **player of the week** has the most counted minutes (more than 0), then the most active days; players level on
both share it. The week's **matches** each give their day, result and winner (`null`: a draw). A result is said as
its players say it: `Reds 3–2 Blues` in soccer; in padel the winner first, with each set's games from the winner's
side, `Volleys beat Aces 6–4, 3–6, 7–5` (or the sets won, `2–1 in sets`, when the record has no games).

Each player has a **name** for the texts, from their display name: its first word, of letters (any script) with the
hyphens and apostrophes inside it, at most 20 characters. When players share a first name, each gets the initial
of their last word too (`Ana S.`), and a number after that (`Ana S. 2`). A name with no letters (only emoji, digits
or signs) is `Player`. So emoji, digits, symbols and the rest of a long name never reach the AI service or a post,
and neither does an id. Invisible characters and letters that draw as a blank (U+3164) part words as a space does.

## The summary's text

With the world's manager ([board](board.md#the-worlds-manager)), the manager writes the text (below). Else, with
`OFFICE_AI_URL` set (as for [the checker](board.md#the-checker), with `OFFICE_AI_TOKEN`), the server asks the AI
service for it:

```
POST <OFFICE_AI_URL>/v1/weekly-summary
Authorization: Bearer <OFFICE_AI_TOKEN>
Content-Type: application/json
```

```json
{
  "world": { "name": "FC Sample", "theme": "soccer" },
  "week": { "start": "2030-01-07", "end": "2030-01-13" },
  "max_chars": 600,
  "facts": {
    "players": [
      { "name": "Ana", "minutes": 300, "active_days": 6, "streak_days": 4, "proofs": 0, "matches": 1, "wins": 1, "coins": 460, "challenges": 3 },
      { "name": "Ben", "minutes": 160, "active_days": 4, "streak_days": 0, "proofs": 0, "matches": 1, "wins": 0, "coins": 260, "challenges": 2 }
    ],
    "player_of_the_week": ["Ana"],
    "matches": [ { "day": "Sat 12 Jan", "result": "Reds 2–4 Blues", "winner": "Blues" } ],
    "totals": { "players": 7, "active_players": 6, "minutes": 780, "proofs": 0, "matches": 1, "coins": 1265 }
  }
}
```

The request holds the players' names only ([the week's facts](#the-weeks-facts)): never ids, sign-ins or activity
records. It has at most 30 players (the most active first) and 20 matches. The service answers `200` with:

```json
{ "text": "Ana is the player of the week with 300 active minutes on 6 active days. The Blues beat the Reds 4–2 on Saturday." }
```

The server waits up to 70 seconds, and asks once per week. It posts the text only when it passes these checks, and
else writes the summary from its template:

- 20 to `max_chars` characters, after runs of spaces and line breaks become one space.
- Plain text: letters, digits and common punctuation. No Markdown, emoji, `@` or `#`, and no links.
- No word of blame, insult or health from a short list (cheat, lazy, liar, fraud, loser, kicked out, injured, sick
  and the like), and no judgement of someone from another (let the team down, on purpose, fault, disappointing,
  selfish and the like).
- No word about passwords, codes, sign-in, contact details or payment (password, code, log in, phone, email,
  address, bank, money, fee and the like), also spelled out ("at gmail dot com"): a weekly summary never needs them.
  A word of the facts' names is no such word ("Code Club"), and neither is a plain phrase such as "the dress code",
  "the river bank", "a token of thanks" or "on the dot" ("on the dot com" is one).
- No he, she, him, his, her or hers: nobody's gender is known (the name, or they).
- These word checks read the text as it looks too: a letter of another script that looks like a Latin one, a
  full-width or bold form, or an accent changes no word ("pаssword" with a Cyrillic "а" is "password", "hе" with a
  Cyrillic "е" is "he"). Only the French "fée" and "fées" (fairies) stay as written: without the accent they would
  read "fee" and "fees".
- Each number, in digits or in words ("one", "twelve", "twenty-two"), is one of the facts (a count, a total, a
  score, a day of the week's dates). A number that counts something (one of the three words after it: minutes, days,
  proofs, matches, wins, coins, challenges, players; "685 padel minutes" are minutes) must be that count: the count
  of a player the same sentence names ("Ana won 1 match" fails when Ana won none), or of anyone when the sentence
  names nobody. A total (the world's minutes, proofs, matches or coins) may stand in a sentence that names nobody. In
  a sentence that names a player it may stand only in a part of the sentence that names nobody and says, before the
  number, that the number is everyone's: it names the group, the club or the team (not someone's: "her team", "her
  whole team"), everyone, all of us, or the world, as whole words ("Ana led with 310 minutes, and the whole group
  added up to 685 minutes"; "Riverside Padel logged 685 minutes, led by Ana"). "In total", "in all" or "together"
  alone do not say whose: "Ana trained hard and logged 685 minutes" fails, and so do "... 685 minutes in total" and
  "... 685 minutes for the team". The parts end at a comma, a semicolon, a colon, a bracket, a dash, "and", "but",
  "while" or "whereas"; a part after a comma, a semicolon, a colon, a bracket or a dash goes on from the part before
  it: it names whom that part names, and says what it says ("Ana led the week, with 685 active minutes" and "Ana
  topped the table (685 minutes)" fail). A true text these rules refuse costs only its words: the template writes
  the summary instead. "Of the 7 days" is the week's. In padel a game is part of a set ("7 games to 5"): it counts
  no match. "Activities" are proofs: a soccer or padel world's word for them ([below](#challenges)).
- Each word with a capital letter is in the facts (a player's or a team's name, the world's name) or a common word at
  the start of a sentence ("Welcome", "See you", "Such a week", "Onwards"). A day or a month counts only in a date (`Sat 12 Jan`, `12 January`, the week's
  `7–13 Jan`); a day of the week counts too when a match was on that day. So `May`, `June` or `Sunday` as a made-up
  name fails.
- Each word in a script without capitals (Hebrew, Arabic, Chinese and the like) is a name in the facts, as written
  there.

What the checks catch: made-up names, numbers that are not the facts' or not that player's, links, markup, and the
listed words. What they do not catch: a made-up event in plain lower-case words with no number ("Ben scored the
winner"), praise that is not earned, or an unkind tone without a listed word. A summary written in a script without
capitals fails unless every word of it is a name, and so does a name with a prefix joined to it (Hebrew `ודני`, "and
Dani"): the template then writes it. The facts list under the text is always the server's own.

Any other status, a body that is not this shape or is over 64 KB, or no answer also takes the template. The
template names the player of the week and their minutes, how many players had an active day and the minutes in all,
and the matches played; a week with no active minutes has its own words. A world without AI gets the template's
summary every week.

**The world's manager** gets the same request from Monday 06:00, world time (`manager_read`), and sends its text
with `manager_write_summary`: up to 3 texts a week, each checked when it comes (a refused one says which check
refused it, and a 4th is refused). The task is listed (`manager_waiting`) until a text passes, its tries end or it
hands the week back (`manager_give_back`: the template's text). From 05:30 until then the list has no proofs and
`manager_read` reads none, not even one listed before (the proofs wait as before and go to people at their time; one
the manager read before 05:30 may still be answered). So the manager reads every note before 05:30 or once the task
is done. The server sees the calls, not what the agent keeps: a note read before 05:30 and still held when the agent
writes can reach its text. That takes a run that lasts the half hour or more, or a conversation or a file kept from
round to round; no hold can stop it, and short rounds that each start fresh keep it out
([board](board.md#the-worlds-manager)). Such a text still has to pass the checks, with the line and the undo below.
The first text that passes is kept, and then the summary takes no other text and
cannot be handed back: the tries are for refused texts, and a photo or a note the manager reads after it cannot
change it. At 09:00 the thread posts with that text, checked again on the facts then, else with the template's; the
AI service is never asked in its place. Under its text the server adds a fixed line with the name its admin gave it:
"Written by Rosa's Claude, an admin's agent." in an office, and "Written by Rosa's Claude, an admin's own AI." in a
soccer or padel world, whose players are never told of agents. The manager never posts: the thread is the Game
Master's, and no token acts as it. "Delete all my activity" before 09:00 by a player of the facts the kept text was
checked with drops that text, and the thread posts with the template's; the task is not listed again, so a note the
manager read since then cannot reach a new text. A delete by someone who was not in those facts (who joined after
that week, for one) leaves the text. An admin may put the template's text back in the latest summary (the admin
page's AI card); older summaries keep their text.

Either way, the facts list follows the text, so the numbers are there to read: the player of the week, each player's
active minutes (and days), streaks of 2 days or more, proofs, matches, challenges done and coins earned (at most 30
names a line; past them, a count).

## Challenges

Each week has three challenges, from the theme's lists (`soccer`, `padel`, `office`), in turn: one counts active
minutes, one active days, and the third counts matches played or won, or approved proofs (in a world without
matches, always proofs). The lists go round, so every world of a theme has the same challenges in the same week.
Goals fit the world's sport rules: a minutes goal is at most 5 days at `daily_cap_minutes`, a days goal at most 7.
In a soccer or padel world the titles, the texts and the facts list say "activity" for a proof ("1 approved activity",
"Activities approved"), as all the server's words there do ([proof](board.md#proof)).

| `kind` | counts, in the week |
|---|---|
| `active_minutes` | counted active minutes |
| `active_days` | active days |
| `proofs` | approved proofs, by the day of their activity |
| `matches_played` | the world's matches played (not practice) |
| `matches_won` | the world's matches won |

- When a player's count reaches a goal, the server pays the challenge's coins to that player, **once**: a ledger entry
  with `rule: gm_challenge` and `kind: earn`, coins only (no XP), with the id
  `gm_challenge:<week>:<challenge>:<person>`. The player's history shows "Challenge: Training week".
- Then the Game Master replies on the week's thread, one line per completion found in the same check: "Ana completed
  **Training week**: 150 active minutes. +30 coins." (at most 30 lines in one reply; past them, a count). A thread
  that has all the replies it takes (`limits.repliesPerThread` in [the board's answer](board.md#the-web-api)) gets
  no reply; the challenge still pays.
- A week's challenges close when the next week's thread posts: the server checks them one last time just before.
  Days sent after that pay their minutes as usual ([activity](activity.md)) but not last week's challenges.

## Match commentary

In a world that plays matches ([matches](matches.md)), the Game Master gives each world match a line of commentary
for each of its **key moments**, and the apps show each line as its moment plays. The match in the feed carries the
lines with its timeline ([a match](matches.md#a-match)):

```json
"commentary": {
  "lines": [
    { "moment": 0, "text": "Kickoff! Reds against Blues, and Ana gets us going. Here we go!" },
    { "moment": 31, "text": "Goal! Ben sets up Ana: 1–0 to Reds. What a finish!" },
    { "moment": 118, "text": "Full time: Reds beat Blues 2–1!" }
  ]
}
```

`moment` is the index in the match's `timeline` of the moment the line is about: show the line when that moment
plays. The lines are oldest first, at most one a moment and at most 20 a match.

**The key moments.** Always the start, each goal and half time (soccer), each set but the last (padel), and the end.
Then, while there is room and each is at least 5 seconds of the timeline from every other line's moment: soccer's
saves and the second half's kickoff, then shots that went wide; padel's key points that win a game (the line says the
game too), then the other key points and long rallies, then the games.

**A line** is made when its match starts, and kept with the match: it never changes after, also when a player's
short name changes ("Ana" becomes "Ana S." when a second Ana joins) or new colour comes. First **the template**
states the moment's facts, from the timeline: who did it, the minute, the score, the set and the game, with short
names (as in [the week's facts](#the-weeks-facts)), kind words and no he or she. Every fact of a line is the
template's. Then, while the Game Master is on with a manager or AI service, one short **colour** sentence of the AI's
may follow, for the feeling of the moment only ("What a finish!"): it never states a fact. A line whose moment has a
kind of colour takes a sentence of the day's colour for its kind: none twice in a match, the same pick for the same
match, never one with a word of the match's names (the world's, the teams', the players' and the bots', in any
case), and never one that starts with the first word of a sentence of its line ("What a save from Ana! What a
stop!"). The moments that sum up the score have no colour: half time, the second half's kickoff and the end
(soccer), and padel's games, breaks, sets and end. There any feeling says something of the score ("All square at the
break."), and was false in most matches. A padel point lost by an error has no colour either. With no manager and
no AI service, with the Game Master off, or with no colour yet, a line is the template's alone.

**The colour** is asked for on the Game Master's tick, once a world day for the sport the world plays, when the
world plays matches and `OFFICE_AI_URL` is set (a world with a manager asks its manager instead, below):

```
POST <OFFICE_AI_URL>/v1/match-commentary
Authorization: Bearer <OFFICE_AI_TOKEN>
Content-Type: application/json
```

```json
{
  "sport": "soccer",
  "per_slot": 12,
  "max_chars": 60,
  "slots": [
    { "id": "kickoff", "about": "The match kicks off." },
    { "id": "goal", "about": "A goal goes in." }
  ]
}
```

The request has the sport, its kinds of moment (`slots`) with what each is about, and how many sentences to write
for each and how long: never a name, a team, a score or any other fact of a match. Soccer's kinds are `kickoff`,
`goal`, `save` and `wide` (a shot that missed); padel's are `start`, `smash`, `volley`, `clean_shot`, `rally` (a point
after 10 shots or more) and `golden` (a golden point). The service answers `200` with sentences, each with its kind:

```json
{ "lines": [ { "slot": "goal", "text": "What a finish!" }, { "slot": "save", "text": "Safe hands." } ] }
```

The server asks for 12 sentences for each kind and waits up to 70 seconds. It checks each sentence, and keeps the
first 8 that pass for each kind, none twice in a kind; a match checks them again with its names. A sentence passes
when it is:

- for one of its sport's kinds, and one sentence of 4 to 60 characters, after runs of spaces and line breaks become
  one space; plain text, as for the summary, with no quotes or brackets;
- with no capital letter but the first word's first and "I", no word in a script without capitals, and no word of a
  name of the match in any case: such words may be names. The first word is an ordinary word: a common first word, a
  word of its own kind ("Denied!" for a save), or a word shaped like no name ("Unstoppable!", "Beautifully");
- with no number or count, in digits or in words ("one", "second", "again", "twice", "hat-trick"; "no one", "this one"
  and "that one" are no count);
- with no he, she, him, his, her or hers: nobody's gender is known;
- with no word of the score or a result ("score", "lead", "level", "win", "beat", "lose", "draw"), of how the match
  stands ("square", "goalless", "deadlock", "apiece", "straight sets", "back in it", "hold on", "game on", "all to
  play for", "anyone's", "favourites", "underdogs"), of how a match ends and how a side or the crowd feels about it
  ("settles", "prevail", "fair", "classic", "marathon", "tears", "glory", "easy", "thriller", "quiet", "stunned"); of
  what a moment changes or decides ("changes everything", "breakthrough", "reply", "off the mark", "lifeline", "clean
  sheet", "drought", "that is the one", "decides it", "swings it"); of the teams' past or standing, which the colour
  cannot know ("derby", "rematch", "grudge", "table"); of what comes later ("will", "won't", "going to", "later",
  "eventually", "go on to", "expected", "more to come"); of time ("minute", "early", "late", "today", "finally", "the
  wait is over"); of a side ("home", "visitors", a team by its colour: "the reds"); of how it happened, which the
  colour cannot know: where it came from, what it hit, where it went, how it was struck or stopped ("range", "post",
  "bar", "wide", "sitter", "point-blank", "corner", "dive", "catch", "legs", "with the feet", "the stands", "the
  line", "fence", "glass"); or of a kind of play the line is not about (a header, a pass, a foul; padel's errors,
  lobs, aces and near misses; the other sport's words);
- with its own kind's words only: goal words only for a goal, save words and the keeper's hands only for a save,
  "close" and "nearly" only for a save or a shot that missed, smash words only for a smash, and so on. The words of
  the moments with no colour (half time, the end, padel's games, breaks and sets) are in no sentence.

A sentence with markup, a mention, a link (`://`, `www.`, or a word, a dot and a letter, as in "example.gg") or
swearing refuses the whole answer, and so do an answer of another shape, any other status, no answer in time, and an
answer with no sentence that passes: the day's colour before then stays. A sentence with a word of blame, insult,
health or mockery (blunder, howler, lucky, bad, "should have", "the pressure got to them" and the like) is left out
alone, as a kind phrase may have one ("Not a bad effort."). The colour is kept in the world's store until the next
day's replaces it. These checks have been tried with written samples and a stand-in AI only: before colour is turned
on in any world, sample a few real answers once per sport and read them. That needs a real AI key, so the owner
decides when.

**The world's manager** ([board](board.md#the-worlds-manager)) writes the colour only for a sport whose colour the
server's owner turned on, after reading real answers for it (on Node, `OFFICE_AI_COLOUR` lists the sports, as
`soccer,padel`; off without it). A world with a manager never asks the AI service for colour, and with its colour off
it has none. The manager gets the same request from the start of the world day (`manager_read`) and sends its
answer's `lines` with `manager_write_colour`, up to 3 times a world day (a 4th is refused). Each answer is checked as
above when it comes, with the world's name and its people's and teams' names too (a refused one says why), and one
that passes is the day's colour. Until one passes, the colour before stays, as when the AI service's answer fails; a
match that starts before it has the colour before, or the template's lines only. An admin may clear the colour (the
admin page's AI card): the day's colour goes, so matches that start after it have the template's lines; every kept
match whose lines have colour, running or played, loses it and shows the template's lines; and no new colour comes
until the next world day.

The admin page's Teams card shows each match's lines, with their minute (soccer) or their set and game (padel), and
whether the AI's colour is in them: the newest played matches' lines, and the live match's so far (none ahead of the
match, and not how many are left, so the page tells no result before the apps do). A match's lines are kept 60 days:
the Game Master's tick forgets older ones, at most an hour late (it does so also while the Game Master is off), and
so does a match that starts. A match with no lines kept (older than that, or than the commentary) shows the
template's, with the names of now. Logs hold neither the sentences nor the lines: only the sport, the number of
sentences and the time taken.

## Delete all my activity

When a player uses "Delete all my activity" ([activity](activity.md#reading-and-deleting)), the Game Master's past
posts leave them out. Each weekly summary that counted them is written again without them: the facts list, the player
of the week and the totals. Its text stays only when the AI or the world's manager wrote it, it does not name them
and it still passes the checks without them; else the template writes it again (the manager's line goes with it).
Each reply that says what they completed loses their lines,
and a reply with no line left is removed, with its events; a reply that keeps lines gets its event's text again
(its new first line), however old it is. A summary still waiting for the AI's text at that moment leaves them out
too, and so does a summary posted later for a week that had begun by the day of the delete: they are not in its
facts at all, nor in what the AI service gets. A text the world's manager sent for the next summary goes when they
were in the facts it was checked with, and the template writes that summary
([The summary's text](#the-summarys-text)). To do this a week keeps its facts and each reply its list for as long
as the posts are there. The coins the challenges paid them stay, as the rest of their coins and XP do; the feed's
`done` no longer lists them, and their history shows those coins only in one line for the deleted activity
([activity](activity.md#reading-and-deleting)).

## In the feed

The feed's `game_master` section (a top-level section, replaced whole like the others; only in worlds where the Game
Master runs) holds this week's challenges with each player's progress:

```json
"game_master": {
  "week": { "start": "2030-01-14", "end": "2030-01-20" },
  "thread": "t_GameMaster01",
  "summary": { "by": "agent", "agent": "Rosa's Claude" },
  "next_post": "2030-01-21T09:00:00Z",
  "challenges": [
    {
      "id": "training_week", "kind": "active_minutes", "title": "Training week", "text": "150 active minutes",
      "goal": 150, "coins": 30,
      "progress": { "ana": 180, "ben": 0, "cleo": 0 },
      "done": ["ana"]
    }
  ]
}
```

- `week`: the challenges' week; `thread`: its thread on the board (`GET <board>/threads/<id>`).
- `summary`: who wrote the text of the summary on that thread: `template` (the server's own words), `ai` (the AI
  service) or `agent` (the world's manager, with `agent`, the name its admin gave it). Missing when the thread has
  no summary.
- `next_post`: when the next weekly thread posts. It is in the past while a thread that is due is on its way.
- `challenges`: `goal` and `coins` are whole numbers; `text` says the goal in words. `progress` has every player's
  count by person id; `done` lists the players it paid, in the order they completed it.
- Before the world's first thread the section is `{ "next_post": "…", "challenges": [] }`.
- The section changes when a thread posts, when a count changes and when a challenge pays. The live socket sends it
  like the others ([transport](transport.md)).
- The feed's events of the Game Master's threads and replies (`post`, `reply`, from the board's source) have the
  actor `_game_master`, which no person has: the apps show "Game Master" with its mark.
