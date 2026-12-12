# Worlds

A world is one group's place in Agent Office: an office, a soccer club or a padel club. Its theme decides what
real-life activity counts, what the 3D place looks like, what its shop sells and which games its people play. The
office (work on GitHub, the board) is the first theme. This page is the design of phase 1, which adds two sport
worlds for groups of friends.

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
stand-in is their ghost, and the padel game's stake is a coffee. The client keeps these words in
`client/app/worlds/world_words.gd`; `client/tests/test_sport_words.gd` reads every screen of both clubs, also in
states their demos do not have (ideas, challenges, a ghost match, coffees owed), against a list of office and code
words. Ask why is off in a sport world (`office.features.ask_why`), because the server's answers speak of work: the
apps hide its tab and leave it out of the score button (an office that turns it off keeps the tab, which says so); a
sport world's own answers ("Why didn't Sunday's padel count?") come later. A coffee owed after a lost padel challenge
shows its time left on court 2's board, and no coins: the server pays a debt only when the review it owes comes in,
so a club's debt runs out.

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
  badge with a star), so a look-alike cannot pass as it. The feed's events of its posts have it as their actor.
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

## The school (a place and a demo)

The school is a classroom for a class of children and their teacher, made as a place and a demo only:
`--world=school` in a build that has the school (see "The kids' gate") opens its demo feed (`client/demo/school.json`).
No real child signs in before the kids' plan is agreed (see "Not in phase 1"). The classroom is the `school` pack,
made by `client/tools/build_classroom.gd`; its students and teacher are the `classmates` pack, small robots made with
the character kit. It speaks as a club does, with the class's nouns (the club is the class, a bot a helper), and in
its own words where a club speaks of sport or games; it may say tasks and desks, as the office does.
`client/tests/test_school_words.gd` reads its screens against the office's, a club's and a sport's words. Its theme,
`school`, is the app's own, not the spec's (no server sends it yet): CI checks the demo feed against the spec's feed
schema as the feed a build without the school reads, the same document with the office's theme
(`.github/workflows/server.yml`, where the file is).

**The kids' gate.** Until the owner's OK, the school is held back from the open mirror and from every build that could
go public (the web build, and the store and computer apps), and nothing a server sends opens it:

- Only the feed's own theme opens it (`WorldTheme.THEME_ONLY`), and no server sends that theme (the Office Server's
  and the hub's themes are office, soccer and padel). A layout does not: an office whose `layout.ref` names the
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
- The open mirror has none of these: the school's two packs, `packs/school` (the classroom) and `packs/classmates`
  (its students and teacher), and the client's links to them (`client/packs/school`, `client/packs/classmates`); its
  demo feed (`client/demo/school.json`); the tools that make the classroom (`client/tools/build_classroom.gd`,
  `school_art.gd`, `make_school_demo.gd` and the light baker, `light_bake.mjs`) and the character kit's `school/`
  folder; the school's own tests (`client/tests/test_school_words.*`, `test_classmates.*`, `test_class_fit.*`); and its
  docs (`docs/school/`, `spec/docs/school/`). It has the app's code for the school (`client/app/worlds/school/`,
  `client/app/cast/classmates.gd`, `classmate_fx.gd`), which makes nothing without the packs, the shared tests,
  which run without them, the rig code the class shares with the other casts, and this section.
- The public web build, which every world's `/play` and the server image serve, leaves out the same two packs and the
  demo: the Web preset's exclude filter in `client/export_presets.cfg` ends with their three patterns
  (`packs/classmates/*, packs/school/*, demo/school.json`; `client/tests/test_web.gd` checks it), and
  `client/tools/web.mjs` fails an export that holds any of their files, by path or as the same bytes under another
  path (the worlds' upload refuses such a build too). `?world=school` there opens the office's demo. CI checks the
  school in a browser in a web build of its own, made without those three patterns and with the school's feature,
  that it never uploads (`.github/workflows/client-builds.yml`; the check fails unless the classroom's class comes
  in).
- The apps that could go public leave the school out too, with the same three patterns at the end of their exclude
  filters, and none of them has the school's feature: `macOS`, `Windows Desktop`, `Android` and `iOS`, as `Web`. Only
  the internal and test builds keep the two packs and the demo, and have the feature: `macOS private bench` (the
  internal Mac build, which holds the private packs too), `Android tests` and `iOS tests` (the on-device checks), and
  `Android school` (the app for the owner's own Android phones: it installs beside the public app, opens the
  classroom's demo at start, and leaves invite links to the public app). The pack builds (`pack desktop`,
  `pack mobile`) are tools: each builds the one pack it is given, and opens no world.
  `client/tests/web_holds.test.mjs` sorts every preset into these three kinds, checks each one's filter and features,
  and fails on a preset it does not know; the phone builds check that the Android app holds none of the school, and
  that `Android school` holds it, opens it and takes no invite links.

To see the school on your own devices before then: on a computer, run the project from source, `godot --path client
-- --world=school` (the project run from source has every world), or export the `macOS private bench` preset and start
it with `open -n "client/build/macos-bench/Agent Office.app" --args -- --world=school`. On an Android phone, export the
`Android school` preset as `client/README.md` says for `Android` ("An Android build with baked shaders"), with
`--export-debug "Android school" build/android/agent-office-school.apk`, and install that file. iOS is not in phase 1.

To open it later, after the owner's OK: one flag, `--with-school`, puts everything in the list above back when the
open mirror is made, with the packs' licences and links; the three patterns come out of the exclude filters of the
Web preset and the app presets (CI's own school build and `Android school` then go: the public builds have the
school); the school comes out of `FeatureGate.FEATURE_ONLY` and the classmates out of `FeatureGate.FEATURE_CASTS`; in
the same pull request every check that holds the school back turns round (the client's tests of the builds and the
gate, and the phone builds' check that the Android app has none of it); and the servers send the school's theme (the
server step).

## Not in phase 1

iOS and Apple Health; schools and children; paid plans; matches between worlds; more sports (basketball, running);
a Strava connection (its API terms limit showing a person's data to other people).
