# Worlds

A world is one group's place in Agent Office: an office, a soccer club or a padel club. Its theme decides what
real-life activity counts, what the 3D place looks like, what its shop sells and which games its people play. The
office (work on GitHub, the board) is the first theme. This page is the design of phase 1, which adds two sport
worlds for groups of friends.

## More places to play

The app's **Explore worlds** menu and the hub's **Create a world** page keep the original three places.
Each new place uses the same rules, shop and scores as its game. To set one up on your own server, set the
game in `office.theme` and the layout in `office.layout.ref` in `office.yaml`.

| Place | Game | Layout | Try it |
|---|---|---|---|
| Skyline Office | `office` | `default:skyline` | Visit the team after dark. Look for the duck delivering coffee. |
| Marina Padel | `padel` | `padel:marina` | Play on the second court or follow a rally on the first one. |
| Summit Stadium | `soccer` | `soccer:summit` | Play 4v4 under the lights or watch the league match from the sideline. |

This page is about the app. In a browser, without an app, every padel club is a court on the back of a whale and every
soccer club a ring between the planets: [clubs.md](clubs.md).

At either soccer stadium, **Play 4v4** opens [Kickoff](kickoff.md). One person controls one robot.
Play solo, or join other members of the same club. Robots fill empty places. **Enter club** still
opens the grounds where people can watch the scheduled game. Friendly scores stay out of the League.

On a local visit, the app reads a bundled demo and keeps the chosen place, world name and nickname in
`user://local-worlds.json`. The office and club demos reset at the next visit. A shared world keeps its real
members, local time and match history on the server. The new clubs count in the same League as the originals.
An older app can still join. It draws the original studio or club when it lacks the new layout.

## Phase 1

- Themes: `office` (as today), `soccer` and `padel`. Padel is a world of its own, a padel club, not the court
  inside the office.
- First users: groups of friends who play sport together.
- Apps: Mac, Android and the web build (`/play`). Windows works as today; iOS comes later.
- Real activity: active minutes from Health Connect (Android), and proof photos on the board.
- Matches: inside a world, two teams of its people, and bots when a world or a team is small.
- Hosting: a hosted service makes worlds for people; anyone can still run a world on their own server.

## Names

- **World**: one group's place: its theme, people, rules, board and shop.
- **Board**: where a world's people post proof, ask, answer and cheer (as today).
- **League**: the table of the hosted worlds.
- **Season**: a fixed time (one month); the tables start again after it.
- **Game Master**: the agent that runs a world: proof checks, the match calendar, challenges, the weekly summary.
- **Manager**: an admin's own AI agent (Claude Code, Codex or another MCP client), connected with a token of its own
  to do a world's AI work: it reads proof photos for the check and writes the Game Master's summary and colour. It
  only reads and writes; the server decides, and the agent sees only what a task needs
  ([spec/docs/board.md](../spec/docs/board.md#the-worlds-manager)).

The pages a member of a soccer or padel world sees (the board, the sign-in, the invite and the admin pages) name the
world at the top, not the product: a padel group knows its club. The product's name stays where a page names the
apps, to open or download them. An office's pages stay as they are.

The apps speak a club's words too. A soccer or padel world never shows the office's work words (pull requests,
reviews, desks, tasks, the people's agents): there the place is the club, an agent is a bot, an away friend's
stand-in is their ghost, and who loses a padel game for coins owes a coffee (a friendly game costs nothing). The client
keeps these words in
`client/app/worlds/world_words.gd`; `client/tests/test_sport_words.gd` reads every screen of both clubs, also in
states their demos do not have (ideas, challenges, a ghost match, coffees owed), against a list of office and code
words. Ask why is off in a sport world (`office.features.ask_why`), because the server's answers speak of work: the
apps hide its tab and leave it out of the score button (an office that turns it off keeps the tab, which says so); a
sport world's own answers ("Why didn't Sunday's padel count?") come later. A coffee owed after a lost padel challenge
shows its time left on court 2's board, and no coins: the server pays a debt only when the review it owes comes in,
so a club's debt runs out.

A person whose app is open is awake in their club, whatever they did today ([the
model](../spec/docs/model.md#presence)). When they come in, their character stands up, says hello and waves; some
time after they left, it says goodbye and takes a seat in the stands. Being there pays nothing.

An office can have its own words too: `office.theme` can name its place, the place's icon, a person's seat and its
upgrades (`place: lab`, `place_icon: 🧪`, `seat: bench`, `upgrades_label: Lab upgrades`; [the
model](../spec/docs/model.md#worlds-the-theme-and-the-worlds-settings)). The apps then say "Demo lab", "Watching the
lab now" and the clean-bench rule where an office says office and desk; without them every text reads as before. The
same file keeps these texts (`OFFICE_WORDS`), and `client/tests/test_office_words.gd` reads each place that says them,
with and without the words. A club and the school keep their own words.

## Real activity and points (the `sport` rules)

- The unit is the active minute (moderate effort or harder), per day. Health Connect gives exercise sessions and
  active minutes; a proof photo gives the minutes its check read.
- Points per minute, with a daily cap (90 minutes by default), a weekly bonus for active days that allows rest days
  (4 of 7 by default), and a monthly award for the most improved player against their own last month.
- Connected data counts in full. A photo counts at a lower rate (70 % by default), and only after its check: the
  AI check (the world's manager or the AI service), or an admin or a teammate who approves it. Teammates can confirm
  activity that has no data.
- Coins and XP come only from real activity and the games (with the Game Master's challenges). They are never sold.
- A world's admin can change the values within limits. The League counts with the default values only.
- Only what the rules need is kept: per day, the minutes and the sessions' kinds and lengths, never raw health
  records. A person can delete all of their activity: their coins and XP stay, but nobody sees what it paid line by
  line any more, and their proof posts keep nothing of it.

## Contracts

Each contract has one owner, the pull request that makes it. The others build against this page and use a
stand-in until it lands; the owner writes the exact format in the file named.

1. **The world's theme and settings** (owner: the world server; `spec/docs/model.md`). `office.theme` (`office`,
   `soccer` or `padel`; `office` by default), `office.max_players`, a `world` block (teams, bots, the match
   calendar) and the `sport` rules. The theme picks the layout (`studio`, `soccer_stadium` or `padel_club`) unless
   the config names one; in a sport world, an office layout (the setup page's `studio`) gives way to the theme's.
2. **Activity** (owner: the world server; `spec/docs/activity.md`). The apps send daily summaries (date, active
   minutes, sessions) with the person's own token. The server keeps one record per person, day and source; sending
   a day again replaces it. The rules turn the records into points.
3. **Proof on the board** (owner: the world server; `spec/docs/board.md`). A post with a photo and the minutes it
   shows. The server asks the checker (the world's manager, else an AI service at `OFFICE_AI_URL`; a stand-in in
   tests) and holds the post for an admin or a teammate when the check is unsure or finds instructions in the photo
   or its text. A photo's location data is removed before the check.
4. **Player stats** (owner: matches; `spec/docs/matches.md`). Stamina, speed, power and form, from the last four
   weeks of real activity and the streak. They show on a person's card, decide the matches, and change how a
   person's character plays in the padel game they play themselves.
5. **Matches** (owner: matches; `spec/docs/matches.md`). The server decides each match: the teams, the line-ups
   with bots, and the result, from the players' stats and a seed. It sends the match in the feed with a timeline of
   key moments (soccer: kickoff, pass, shot, save, goal, the end; padel: points, games and sets). The apps draw the
   match from its timeline; the timeline decides the score and the coins. The padel challenges that people play
   themselves (`match_result`) stay as they are.
6. **Layouts** (owners: the soccer and padel worlds; `spec/docs/packs.md`). The new layouts have the match area,
   seats for the people who are not playing (benches, stands, a lounge), cameras, and the places the shop and the
   board open from.
7. **League numbers** (owner: the world server). `GET /api/league` (with a token for the hosting service) gives the
   week's active players and the average points per active player.

## Game Master

The Game Master runs in a world that counts real activity (the `sport` rules). Its proof checks and its match
calendar are contracts 3 and 5; this part is its texts and its challenges. Owner: the world server;
`spec/docs/game-master.md`.

- **On the board** it posts as "Game Master", an agent (id `_game_master`: a person's id never starts with `_`). It
  earns nothing. Nobody else may take its name, and the board page and the apps draw it with its own mark (a gold
  badge with a star), so a look-alike cannot pass as it. The feed's events of its posts have it as their actor. In a
  soccer or padel world its posts say "activity" for a proof, as the world's app and pages do.
- **The weekly thread.** Every Monday at 09:00 world time (or at the world's first start after it), one thread: the
  summary of the week that just ended (Monday to Sunday), then this week's challenges. One thread per week: the
  week's row and the thread go into the store in one transaction, so a restart or a config reload never posts it
  twice. There is no summary of a week that ended before the Game Master started, and a world that was stopped posts
  only the current week (a thread whose AI text comes after its week ended does not post).
- **The summary.** The server counts the week's facts from its own records: each player's counted minutes, active
  days and streak, approved proofs, matches played and won, coins earned and challenges done; the player of the week
  (the most counted minutes); the matches and their results. The world's manager (`manager_write_summary`), else the
  AI service at `OFFICE_AI_URL` (`POST /v1/weekly-summary`), writes a short text from the facts (the facts in, at
  most 600 characters out; each player by a short name of letters only, never an id). The server checks the text
  (each number is one of the facts, and the named player's own when it counts something; each name is in the facts;
  no blame, insult or health words, links, mentions or markup) and else writes one from a template, so a world
  without AI gets its summary too. The facts follow the text as a list. "Delete all my activity" takes a person out
  of the past summaries and replies, and out of a later summary of a week they deleted.
- **Challenges.** Three a week from the theme's list (soccer, padel, office): active minutes, active days, and
  approved proofs or matches. Goals fit the world's sport rules. The server checks them from its records, pays each
  person once (coins, `rule: gm_challenge`), and replies on the week's thread when someone completes one. A week's
  challenges close when the next week's thread posts. The feed's `game_master` section has them, with each player's
  progress; the apps show them in a later pull request.
- **Match commentary.** A line for each key moment of a world match (the start, the goals, half time, the sets, the
  end, and then saves, key points and games spread over the match; at most 20), in the feed with the match's
  timeline: `commentary: { lines: [{ moment, text }] }`, where `moment` is the timeline's index. The lines are made
  when the match starts and never change after. The template states every fact; with a manager or `OFFICE_AI_URL` and
  the Game Master on, one short colour sentence of the AI's may follow a line ("What a finish!"), but never one that
  sums up the score (half time, the second half's kickoff, the end, and padel's games and sets). The manager
  (`manager_write_colour`) or the AI service (`POST /v1/match-commentary`) writes the colour once a world day from
  the sport's kinds of moment alone, with no names and no facts of a match, and each sentence must pass the checks
  (no name, number, score, result, how the match stands, how it happened, time or what comes later, no he or she,
  only its own kind's words, no blame, swearing or mockery). The admin page's Teams card shows the lines and whether
  the AI's colour is in them. The soccer match view shows them as captions
  ([soccer-match.md](soccer-match.md#captions)); the padel match view does not yet. The checks have been tried with
  written samples and a stand-in AI only: before colour is turned on in any world, sample a few real answers once per
  sport and read them. That needs a real AI key, so the owner decides when.

## The look

The sport worlds must look as good as the office: our own models (the character and item kits, and new kits for
the places), CC0 textures, light and sky for each time of day, baked light, people with faces and names, smooth
cameras. Each pull request shows before and after pictures and the fps table, like the office's phases.

**The names over people's heads** can be read where many stand close together or run past each other, on a phone too
(`NamePlaces`, `client/app/hud/name_places.gd`). Of two names that would lie on each other, the one of who is farther
away goes up or aside a little, with its own head still under it and a small point down to it, and it keeps that place
until there is room again: it changes its side once a second at most. Where there is no room for all, the bots' names go
first, then those of the people farthest away, and a dot stays in their place. One's own name never moves; the one of who
speaks, of who was pressed last and of who is on the ball always stays a name. The players' names in the soccer match
view follow the same rule ([soccer-match.md](soccer-match.md#what-it-shows)). In an office each name stays over its head.
When a club or the class opens, its own name stands in big letters in the middle for a moment: the people's names wait
until it has gone, and then come softly. The sign over the padel court and the marks over the people who play wait for it
too (`PadelOffice`), in an office as well.
`client/tests/test_names_apart.gd` checks it.

## The first minute (a club's HUD)

Somebody who opens their club for the first time sees in a minute where they are, what to do here and how. This is the
world HUD's part (`client/app/worlds/`: `world_hud.gd`, `club_bar.gd`, `first_steps.gd`, `hint_line.gd`,
`match_sheet.gd`, and `world_crowd.gd` for the people); an office keeps its own. `client/tests/test_first_minute.gd`
checks it in both clubs and the class, on twelve screens from a computer to a low window of a phone's browser.

- **One's own robot is in sight.** In the views a club opens with, the viewer has a place of their own
  (`SportWorld.front_places()`): it is in the light, nothing of the ground stands before it, and no card and no button
  covers it (a phone, whose HUD covers more of the ground, may have another place). With another view they walk to its
  place. Their name says "(you)" and has a mint edge; the spots right beside them are taken last, so it covers nobody.
  Of the people who stand and wait, two of three show their faces, and when somebody new comes, the nearest three wave.
  In the class everybody keeps their desk and looks at their work.
- **The lower bar is for activity first.** "Add activity" is its first button and its loud one. It opens the way that
  fits the device: My activity where the phone records it (Health Connect), else the form to add it by hand, with a
  photo. Both have the button's own words, and My activity has the button too. Shop is loud only while the
  viewer can buy something with their coins. For a guest, and in the class, Board is the loud one. The news (the ticker)
  ends before the bar at every width, also when the bar gets wider: a phone held sideways gives it what the bar leaves,
  and on a computer it goes a row higher when less than a whole line is left beside the bar.
- **First steps**, for somebody who is new (`new_until`, else their first week): three things to do, with a tick for
  each. Say hello to somebody; add a first activity; and play: a practice match in soccer, a game on court 2 in padel.
  Somebody who is alone in a hosted club has "Invite your friends" in place of the hello, until somebody else is there or
  it is done: it opens the club's page at its hub, where the link is (`invite`, [transport.md](../spec/docs/transport.md)).
  While a soccer match is on nobody can practise, so then the step is to watch it. A child in the class says hello, does
  a task and looks into the treasure chest. A press leads there. A step is done when the feed says so, or when the app saw
  the person do it. The card goes once all are done, or at ×, and does not come back on that device. On a phone it is one
  line with the next step; held upright, that line stands right over the bar, and the news over it, so that the pitch is
  free. TV mode shows none.
- **The cards open.** A press on My activity opens it. One on the match card opens the same match's panel: its score and
  its minute while it is played, both teams with all their players, the viewer's own player, and what one can do now
  (watch it, or play).
- **How to look around**, in plain words: "Drag to look around · scroll to come closer · press a person or a place",
  and with a finger "pinch to come closer" and "tap". What the person has done once goes from the line. H brings all of
  it back, with the keys. A phone held sideways and a low window have no room for it.
- **The leaderboard** is there from the start on a computer, until the person puts it away. A phone has a button for it
  (🏆), beside the menu's. The class ranks nobody.
- **Say hello**: the button is pink for somebody who is here now, and quiet for somebody who is away. It waits while the
  first steps say the same; after the first hello it is there for the next new person. On a phone held upright it stands
  small at the right, beside the club's cards, so that it covers nobody on the pitch or the terrace.
- **A first padel game needs no coins**: the challenge panel of a club offers a friendly game first when either of the
  two has too few coins for a bet, and a game against the computer by a button of its own.
- **Two people on one screen** play the padel game with a part of the keyboard each, and on a phone or a tablet with a
  finger each, on their own half of the court: hold where you want to run, tap twice to smash. There every screen of the
  game has a button that leaves it; in a match it asks first, the same question as Esc and Android's Back.

## The club's life

While people wait for a match, the padel club and the soccer club do not doze: they practise, talk and go around, so
a club is fun to watch live. `client/app/worlds/life/`: `life_plan.gd` (the plan), `life_crowd.gd` (the padel club's
crowd on it), `court_practice.gd` (court 2's practice), `soccer_life_crowd.gd` and `pitch_practice.gd` (the soccer
club's crowd and its pitch's practice); `client/tests/test_life_plan.gd`, `test_padel_life.gd` and
`test_soccer_life.gd` check it. The classroom lives on the same plan in a build that has the school (see "The
classroom's life"). The clubs' second layouts live the same way: Marina Padel (`padel:marina`) and Summit Stadium
(`soccer:summit`) keep the club's courts or pitch, seats and paths, and none of the life's places is under the
harbour's palms and parasols or in the Summit's gala seats (the same two tests check both).

- **One story for every screen.** Each app works the plan out by itself from the world's id, the server's clock (slots
  of two minutes) and each person's id; chance is MD5 of these, never a random number. So two people who watch the
  club see the same scenes: who practises which drill, who talks with whom, who goes for a drink. Nothing is stored and
  the server sends nothing new. A scene lasts one to three slots, and people change at different times.
- **The scenes.** Up to four practise on court 2 (rallies, serves, volleys, smashes), drawn by the match court's own code
  (`ClubMatch`): they walk to the court's door, then play with rackets while their own robots wait hidden. Others do
  footwork beside court 2, talk in twos and threes at the bar or on the terrace, get a drink, read the board, look
  round the shop, collect the balls, stretch, walk round the courts or rest. At night (23:00 to 07:00, the world's
  clock) the courts rest: people sit, talk quietly, and some nap.
- **The soccer club** has the same plan, with its own drills, trips and talks. At the east goal a keeper and up to
  three others take penalties in turn from a short queue (one alone asks a friend to keep goal): a goal, a save or
  one off the post, as the plan says for each kick; the keeper fetches the ball from the net or holds it, and throws
  it back to the spot. Two pairs at most pass the ball, two do keep-ups and two sprint along the far side line. The
  club's own robots play the drills (`PitchPractice`), with the character kit's moves; the kit has no keep-up and no
  pick-up, so a kick stands in for each touch and a lunge for picking the ball up. Others warm up at the warm-up, talk
  outside the clubhouse, at the club board, by the stand or at the warm-up, get a drink at the kiosk, set out cones,
  collect the balls by the goal, stretch or walk round the pitch. A match (the live one, or the watch) takes the pitch
  and its players at once: the drills stop, and who was in one warms up beside the pitch until it is free again.
- **Real events first.** A match takes its players at once and gives them back (`WorldCrowd.hold_for`, by its holder:
  the match or the life). The viewer keeps their place in sight on their own screen. At most six walk at once.
- **The line.** When the ticker has no news, a short line says what happens: the scene of the person the camera follows,
  or else a scene in turn ("Dana practises volleys with Omer on court 2"). A practice's line ends with the person's
  sharpness once they have a dot ("Gil takes penalties with Dana in goal · ●●●○○"). Names go through
  `WorldWords.name_in`.
- **Sharpness** (`club_life.gd`): practice in the last day gives 0 to 5 dots, worked out on each screen from the plan,
  stored nowhere: a practice an hour ago counts in full, twelve hours ago half, a day ago not at all. A person's card
  in the club says "Sharpness ●●●○○ · practised 3 times today". In a friendly padel game (no coins) the AI that plays
  for a person (their ghost in a challenge, or when a friend drops from a live game) is 1 % better for each dot, read
  at the challenge's own time, so both screens agree. A plain game against the computer plays nobody's ghost and gets
  no help. It never pays, never helps in a game for coins, and bots have none. It shows in practice, the same on every
  screen: a sharper server on court 2 has longer rallies and misses less; in the soccer club a sharper shooter hits the
  post less, a sharper juggler keeps the ball up longer, and a sharper sprinter is a little quicker. The soccer club has
  no game it helps.
- **The watch camera** (`life_watch.gd`): after 45 s without a touch, a click, a key or an open card, the camera glides
  to the liveliest scene (court 2's practice or the penalties first, then a pair, a talk), stays about 12 s and goes
  on; the line tells that scene. Any touch ends it at once. On phones too; not in TV mode, whose camera always shows
  the whole club.
- **Off.** With `office.features.idle_trips` false the club is as before: everyone where their presence puts them.
  The office (Skyline Office too) has its own life on the same plan (see "The office's life"), with no watch camera,
  no line and no sharpness.

## The office's life

People in the office who are not working follow the same kind of plan (`LifePlan` with the sport `office`;
`client/app/office/office_life.gd`, `OfficeLife`, which the director starts; `client/tests/test_life_plan.gd` and
`test_office_life.gd` check it): a coffee, a talk in twos, lounge padel, a sketch at the whiteboard, the terrace, a
smoke break, a rest at the desk. Who works stays at the desk and types, so real work stays in sight. Every screen
works the plan out by itself from the office's id, the server's clock (slots of two minutes), each person's id and
who is around or away; nothing is stored and the server sends nothing new. The local office and the Skyline Office
run the same code, from the feed and the layout only.

- **Who joins.** Who is `around` has the day's plan. Who is `away` has a calm one (`OfficeLife.AWAY`, the one place to
  change it): mostly a rest or a nap at the desk, now and then a quiet talk or a coffee; their name stays dim with 💤.
  Who is `working` or `offline` never joins: at the desk, typing or asleep. Nor does the viewer on their own screen
  (they keep their desk), someone in a focus room or someone in the shop. Someone who starts working leaves at once:
  a lounge game is called off, a smoke break ends, and they walk straight back to the desk and type.
- **The scenes.** The plan's first two who practise play lounge padel on the court, game after game while the scene
  lasts, and a third watches by the court's door. Talks are in twos only, on the lounge's bean bags, the sofa or the
  window bench, the two facing each other; at most one two a place. A trip is a sketch at the whiteboard (two at most),
  a coffee at the coffee bar, the terrace (level 5 and up, or a smoker; the others grump at the rope, then sit in the
  sofa corner) or a smoke break (smokers only, in the smoking corner). A rest is at the own desk: idle, a sip, a look,
  never typing; a nap is asleep with "Zzz…". At night (19:00 to 07:00 on the office's clock) only a rest, a quiet talk
  or a nap. A place the office does not show (the local demo has no upper floor) or a full one gives a coffee, else a
  rest at the desk. At most four walk at once (a lounge game starts where its two stand, with no walk onto the court).
  No visits to desks: they would turn a working person from their work. Real work stays readable: a place right behind
  the desk of someone who works is left out while they work (`OfficeLife.blocks`; in the studio the whiteboard and a
  chair of the sofa corner stand behind desk 03, and on a phone held sideways their names would touch), and a line of
  the life is said only where its bubble covers no working person's name on that screen, so the talk goes on without
  words there (`OfficeLife.may_say`; on an upright phone that holds back most lines). `test_office_life.gd` measures
  every place against every desk on a computer's screen and a phone's, upright and sideways.
- **Real events first.** The life never counts as busy: an event, a beat, a meeting, a smack or a knock for someone in
  it plays at once, from where they stand, and gives them back after. The smack for show over a long wait keeps its
  own timing, but only a waiter who is not working swings it. Meetings about waits, focus rooms, the shop, hellos,
  claps and the small beats at the desks are as before.
- **No camera of its own.** The office has no watch camera and no line of the life: the front view and the phone's
  corner view show the lounge, the coffee bar and the court already. TV mode is as before, with the life in it.
- **Off.** With `office.features.idle_trips` false (or the test switch `--no-trips`) the office is as it was with the
  flag off before the life: no life and no smack for show, everyone where their presence puts them. `ambient_banter`
  false keeps the life's talks without words.

## The school (a place and a demo)

The school is a classroom for a class of children and their teacher, made as a place and a demo only:
`--world=school` in a build that has the school (see "The kids' gate") opens its demo feed (`client/demo/school.json`).
No real child signs in before the kids' plan is agreed (see "Not in phase 1"). The classroom is the `school` pack,
made by `client/tools/build_classroom.gd`; its students and teacher are the `classmates` pack, small robots made with
the character kit. It speaks as a club does, with the class's nouns (the club is the class, a bot a helper), and in
its own words where a club speaks of sport or games; it may say tasks and desks, as the office does.
`client/tests/test_school_words.gd` reads its screens against the office's, a club's and a sport's words. Its theme,
`school`, is the spec's too ([model](../spec/docs/model.md#worlds-the-theme-and-the-worlds-settings)): a server sends
it only for a world made as a classroom, with `office.world.teacher`, the teacher's person id (the world's owner),
and the office's rules in the class's words; it gives everyone the default pack's robots, as in every world, and the
app draws the class from their ids. CI checks the demo feed against the spec's feed schema as it is
(`.github/workflows/server.yml`, where the file is).

**The kids' gate.** Until the owner's OK, the school is held back from the open mirror and from every build that could
go public (the web build, and the store and computer apps), and nothing a server sends opens it:

- Only the feed's own theme opens it (`WorldTheme.THEME_ONLY`), and a server sends that theme only for a world made
  as a classroom: an Office Server whose `office.yaml` says `office.theme: school`, and a hosting service's world made
  as one. Only the accounts allowed by the host's private settings can create a classroom.
  An invite card reads it as the office in a build without the school too (`OfficePeek.theme_in`). A layout does not: an office whose `layout.ref` names the
  classroom (an `office.yaml` can), or a layout of a pack a server serves that names the school as its world, draws
  the office's own studio, with the office's scene and HUD; a club draws its own ground (`client/tests/test_worlds.gd`,
  "the school's gate").
- Only the builds meant to have it open it (`FeatureGate.FEATURE_ONLY`): those with the `school` feature, a Godot custom
  feature of an export preset. A build without it reads the school's theme, in any of its shapes, as the office's, as a
  theme it does not know: a changed server, or a proxy that rewrites the feed, shows the office there, whatever it
  sends, and `--world=school` the office's demo. The project run from source (the tests, the tools) has every world; an
  exported build only those of its own features, and none when the editor's binary runs it (that binary reads an
  `override.cfg` beside the build). A file beside an app cannot add the feature: an exported build ignores
  `override.cfg`. A build without it shows none of the class's people either, and does not download their pack: a person
  whose character is a classmate (a server that serves their pack could send one) gets a stand-in, in any world
  (`FeatureGate.FEATURE_CASTS`; `client/tests/test_worlds.gd`, "the school's builds"). A pack's name counts only as a
  plain pack id (`PackIndex.is_pack_id`): `classmates/`, `./classmates`, `default/../classmates` or `Classmates` names
  no pack, in any world and any build, so no other spelling of a pack's name gets past this gate, or past the cleaning
  of a downloaded pack's scenes (`PackSafety`, for the packs `PackStore.downloaded` names by their id).
- The open mirror has none of these: the school's two packs, `packs/school` (the classroom) and `packs/classmates` (its
  students and teacher), and the client's links to them (`client/packs/school`, `client/packs/classmates`); its demo
  feed (`client/demo/school.json`); the tools that make the classroom (`client/tools/build_classroom.gd`,
  `school_art.gd`, `make_school_demo.gd` and the light baker, `light_bake.mjs`) and the character kit's `school/`
  folder; the school's own tests (`client/tests/test_school_words.*`, `test_classmates.*`, `test_class_fit.*`,
  `test_school_life.*`, `e2e_classroom.mjs`); and its docs (`docs/school/`, `spec/docs/school/`). It has the app's code
  for the school (`client/app/worlds/school/`, `client/app/cast/classmates.gd`, `classmate_fx.gd`), which makes nothing
  without the packs, the shared tests, which run without them, the rig code the class shares with the other casts, and
  this section.
- The regular web build for `/play` and the server image leaves out the same two packs and the
  demo: the Web preset's exclude filter in `client/export_presets.cfg` ends with their three patterns
  (`packs/classmates/*, packs/school/*, demo/school.json`; `client/tests/test_web.gd` checks it), and
  `client/tools/web.mjs` fails an export that holds any of their files, by path or as the same bytes under another
  path (the regular upload refuses such a build too). `?world=school` there opens the office's demo. CI checks the
  school in a browser in a web build of its own, made without those three patterns and with the school's feature,
  that it never uploads (`.github/workflows/client-builds.yml`; the check fails unless the classroom's class comes
  in). The owner's web build with the school is the `Web school` preset (the Web preset without the three patterns,
  with the school's feature): `node client/tools/web.mjs --school` exports it into `client/build/web-school` (never
  `build/web`) and fails a build without the classroom. The uploader's `--school` mode is only for a local demo.
  A closed hub can serve a separate private build to signed-in members of each classroom. The private build has its
  own manifest and requires a current classroom session to read each file. Neither classroom is in the public build.
  The same goes for a page made for a class, which a host can give a classroom at `/world` (`OFFICE_CLASS_DIR` in
  `server/README.md`): only the class's signed-in members get it and its files, and no open folder or image holds one.
- The apps that could go public leave the school out too, with the same three patterns at the end of their exclude
  filters, and none of them has the school's feature: `macOS`, `Windows Desktop`, `Android` and `iOS`, as `Web`. Only
  the internal and test builds keep the two packs and the demo, and have the feature: `macOS private bench` (the
  internal Mac build, which holds the private packs too), `Android tests` and `iOS tests` (the on-device checks), and
  the owner's own apps: `Android school` and `macOS school`, and `Web school` (above). The owner's apps are the public
  ones with the school: the same filters but for the three patterns, the same options but for their own name and id
  (`dev.agentontheboard.client.school`), so each installs beside the public app, and no private pack. Each is a full
  app: it signs in, takes invite links (`agentoffice://connect`, the worlds' `/join` pages: a phone with both apps asks
  which one opens a link) and opens every kind of world. On a first launch without a saved world, link or sign-in,
  `macOS school` opens **Explore worlds** with all eight places, including **Butterfly Garden**.
  `Android school` opens the classroom's demo only at a start
  with no world to open (`--start-demo=school`: no invite link, no world kept, no sign-in to go on with), and that
  demo's menu has "Another class", the way to the connect screen (paste an invite link, type an address; a demo the
  person opens there keeps its menu as before). The pack builds (`pack desktop`, `pack mobile`) are tools: each builds
  the one pack it is given, and opens no world.
  `client/tests/web_holds.test.mjs` sorts every preset into these three kinds, checks each one's filter and features,
  holds each owner's build to its public one, and fails on a preset it does not know; the phone builds check that the
  Android app holds none of the school, and that `Android school` holds it, opens it, starts with its demo and takes
  invite links.

**A hosted classroom.** A world made as a classroom sends the school's theme, its teacher (`office.world.teacher`, the
world's owner) and the class's level, with every person's cast as in any world. In a build with the school it opens
the classroom: the teacher at the front, the others the class, each drawn as a classmate (`SchoolWorld`; the feed's
cast is untouched, so a person keeps their own look in other worlds). The teacher's tasks of today and the stars are the
server's ([model](../spec/docs/model.md#a-classs-tasks)): a child sees their own, and on a day without tasks the
whiteboard says so (`client/tests/test_school_words.gd`). The class board is the office's board. `client/tests/e2e_classroom.mjs`
checks a classroom with a real Office Server whose `office.yaml` says `theme: school`: a child and the teacher sign in,
the app draws the class, and each works the class board in the app (an ask, its answer, and an Approve). In a build
without the school the same feed is the office, in its own studio whatever layout the server names
(`WorldTheme.shut_world`; `client/tests/test_worlds.gd`, "the school's builds").

**The classroom's life.** In a build that has the school, the class lives on the clubs' plan ("The club's life":
`LifePlan` with the sport `school`, `SchoolCrowd` on `LifeCrowd`, `SchoolRoom`; `client/tests/test_life_plan.gd` and
`test_school_life.gd` check it), with `office.features.idle_trips` as in the clubs. Through the school day (08:00 to
16:00 on the world's clock) the children practise: a book on a pouf in the reading corner, writing at their desks, one
who explains at the whiteboard, the easel (who wants to paint while it is taken draws at the craft table), the plant,
the bunny, the keyboard and star jumps on the rug, each place with room for so many. They talk in twos at the front, by
the window or by the art corner (two twos a place at most), go to their cubby, the treasure chest, the window, the shelf
or the teacher with a question, and rest at their desks. The teacher stays at the teacher's desk. On the viewer's own
screen their child keeps their desk. After school hours the room is calm: a rest at the desk, a quiet talk or a book,
and nobody dozes. Real events win at once: an ask or an answer on the class board (a hand up, a thank you), a hello (a
wave, and one back), someone who comes or goes; the watch camera goes to it. The room changes a little each day, the
same on every screen: the easel shows the day's painting, the class's sunflower grows, and the whiteboard says what the
class practised most today ("Today we practised reading, writing and star jumps", in the class's own order). Nothing
about a child is counted or ranked: no sharpness, no dots, no number, on the card or in the line, whose words are the
class's own. The keyboard has no move of its own yet: a child stands at it with their hands going, and sings. The
Butterfly Garden (`school:butterfly_garden`) keeps its own play (Poppy's flowers, wings and friends, with its close-up
of the first desk, its walks and its camera): the class's life stays off there and the room is as it was
(`ClubLife.lives`; `test_school_life.gd` checks it).

To see the school on your own devices before then: on a computer, run the project from source, `godot --path client
-- --world=school` (the project run from source has every world), or export the `macOS school` preset (`--export-release
"macOS school"`, into `client/build/macos-school/Agent Office school.app`) and open a classroom by its invite link, or
its demo with `open -n "client/build/macos-school/Agent Office school.app" --args -- --world=school`. On an Android
phone, export the `Android school` preset as `client/README.md` says for `Android` ("An Android build with baked
shaders"), with `--export-debug "Android school" build/android/agent-office-school.apk`, and install that file. In a
browser, only on this computer: `node client/tools/web.mjs --school`, then the worlds' upload with `--school` into a
local store, which the local copy serves. iOS is not in phase 1.

To open it later, after the owner's OK: one flag, `--with-school`, puts everything in the list above back when the
open mirror is made, with the packs' licences and links; the three patterns come out of the exclude filters of the
Web preset and the app presets (CI's own school build and the owner's builds, `Android school`, `macOS school` and
`Web school`, then go: the public builds have the school); the school comes out of `FeatureGate.FEATURE_ONLY` and the classmates out of `FeatureGate.FEATURE_CASTS`; in
the same pull request every check that holds the school back turns round (the client's tests of the builds and the
gate, and the phone builds' check that the Android app has none of it); and a hosting service lets anyone make a
classroom (the servers send its theme already).

## Not in phase 1

iOS and Apple Health; schools and children; paid plans; matches between worlds; more sports (basketball, running);
a Strava connection (its API terms limit showing a person's data to other people).
