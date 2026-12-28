# Soccer match

For a game you can control, see [Kickoff 4v4](kickoff.md). This page covers watching a scheduled club match.

The soccer club's match view: a world's soccer match drawn from its timeline, live while it plays or again later.
The server decides each match and sends its key moments ([spec/docs/matches.md](../spec/docs/matches.md)); the app
draws the players, the ball and the camera between them. The plan is made once from the timeline, so the same match
looks the same on every screen and any moment can show at once.

- Code: `client/app/soccer/match/` (Apache-2.0).
- Tests: `client/tests/test_soccer_match.gd`, with one match from the server's engine
  (`client/tests/soccer_engine_match.json`); `client/tests/test_soccer_club.gd` (the match in the soccer club);
  `client/tests/test_soccer_live.gd` (the live match on the club's pitch while nobody watches it);
  `client/tests/test_goal_word.gd` ("GOAL!" over a goal); `client/tests/test_full_time.gd` (what a club says from the
  final whistle on); `client/tests/test_soccer_joy.gd` (the picture after it);
  `client/tests/test_soccer_moves.gd` (the moves and the celebrations); `client/tests/test_soccer_captions.gd` (the
  Game Master's captions); and `client/tests/e2e_soccer.mjs`, end to end with a real Office Server.
- The moves: the match's own names ([Moves](#moves)), played with the clips a cast has (today the character kit's
  sport moves: [character-kit.md](character-kit.md#the-move-vocabulary)).

| File | What it does |
|---|---|
| `soccer_timeline.gd` | reads a match: the teams and their players, the moments, the score at any time |
| `soccer_plan.gd` | the choreography: where every player and the ball are at any time, and who does which move when |
| `soccer_moves.gd` | the moves by name (jog, sprint, pass, shot, header, dive...): each one's clip, and its timing |
| `soccer_match_view.gd` | the players (the world's people and bots in the shop's match kit) and the ball, posed from the plan |
| `soccer_camera.gd` | the broadcast camera: wide and high views, close views, the replay angles |
| `soccer_hud.gd` | the score, the clock, the lines for big moments, the cards and the controls |
| `soccer_tags.gd` | the players' names and numbers over them, in dark pills like the office's name pills |
| `goal_word.gd` | "GOAL!" over the goal that the ball has just gone into, in the club and in the watch ([A goal](#a-goal)) |
| `soccer_captions.gd` | the Game Master's commentary as captions over the match ([Captions](#captions)) |
| `soccer_watch.gd` | the watch: the clock (live or again), skip, seek, replays, the crowd; opens over the club |
| `soccer_watch_button.gd` | "Watch the match" in the soccer club's HUD |
| `soccer_live.gd` | the live match on the club's own pitch while nobody watches it ([Live in the club](#live-in-the-club)) |
| `soccer_run_on.gd` | how its players get on to the pitch as it begins, and the ball with them |
| `../pitch_way.gd` | the ways on to the club's pitch and off it, over its rail |
| `soccer_pitch.gd`, `soccer_arena.gd` | a stand-in ground of the club's size, for a world without the stadium (its grass is the pitch's turf: [pitch-turf.md](pitch-turf.md)) |
| `soccer_stand_in.gd` | a stand-in match maker in the timeline's shape (tests and pictures) |
| `soccer_e2e.gd` | the end-to-end test's steps in the app (`--e2e-soccer`, debug builds only) |

## The match card

A club's HUD has one card for the world's matches (`client/app/worlds/world_hud.gd`, the same in the soccer and the
padel club; on a phone it is one line). It says the first of these that is so:

| The card | When |
|---|---|
| **LIVE NOW**, the score so far and the minute: `1 – 0 · 23'` (padel: the games and the points, `3 – 2 · 30–15`) | a match plays |
| **FULL TIME** (padel: **MATCH OVER**) and the result; under the teams the coins it brought you and the player of the match | for ten minutes after the end |
| **NEXT MATCH** and when it is; for a day, the last match's result under the teams | a match is to come |
| **LAST MATCH** and its result | none is to come, and there is one to watch |

A team's line names you first, then the other people, then the bots.

The server turns a match done 2 to 7 seconds after its final whistle. Nothing waits for that: from the whistle on the
card, its button, the match's panel, the first step of somebody new and the stadium's scoreboard no longer say that a
match is live. They all go by the match's clock and ask in one place (`LiveScore.is_on`).

The live score and the clock come from the match's timeline at the server's time (`LiveScore`,
`client/app/worlds/live_score.gd`), as the match views read it: a goal counts when its moment comes, never before. The
card and the stadium's scoreboard each wait for the next moment with one timer and read it again then; nothing looks at
the clock each frame. The timer waits a second at most: after a time away (a browser's tab in the background, a phone in
a pocket) they are right again within that second. A card that shows a live match keeps its width while the numbers
change, so a court that the camera frames beside it stays in its place.

## Watching

At the foot of the soccer club's match card, under the teams, is a button: **Watch live** while a match plays, and from
its final whistle on **Watch the last match** (the newest played match that has its timeline), which starts at the
line-ups. It shows on a computer and on a phone, and it is not there when the world has no match to watch. The padel
club has one too: its matches play on the match court itself, so **Watch live** and **Watch the best points** (of the
last match, which the court plays again) bring the camera there.

| Control | Key | What it does |
|---|---|---|
| Pause, Play | Space | stops and starts the clock (live: the watch falls behind, and Live brings it back) |
| Skip | N or → | to the next highlight; in a replay, to its end |
| | ← | back 10 seconds |
| the time bar | | click, tap or drag to go to a time; dots mark the goals in their team's colour (of a live match, those the picture has been at) |
| Live | L | back to the live moment, while the match is on. Once it is over the place says **Full time** at the match's end and **Recorded** before it |
| Close | Esc | back to the club |

On a touch screen a tap acts once (Godot also sends an emulated mouse click for each touch; the watch ignores it).

The cards: the line-ups before the kickoff, half time, and full time with shots, shots on target, saves, possession
and the player of the match. The player of the match is the server's (`best`, sent once the match is done): a live
match shows that line once the feed brings the match done (the watch reads it again by its id), and a match without
one shows no line; the app does not guess one. A line over the controls tells each big moment (a goal, a save, half
time); a match with the Game Master's commentary shows his lines instead ([Captions](#captions)). On an upright phone
the controls take two rows at the bottom and the camera keeps the play as wide from side to side.

On a phone (in the app and in its browser, upright or held sideways) each button takes a finger on at least 44 by 44
points, with 8 points to the next one, and the time bar over 32 points of height; every word has at least 12 points,
and the cards fit the screen. A computer's window has its own places and sizes, the same as always.

On a phone with a notch, a camera cutout or a home bar, the HUD keeps inside the safe area: the score under a notch
at the top, the controls' buttons and time bar above the home bar (the bar's dark ground still reaches the screen's
edge), the lines and the cards between them. A screen without one shows every part where it always was.

A match asked for by its id that the feed no longer has gets a plain card, "This match is not available", with
Close (no made-up match). Leaving the club (signing out, a lost link) closes the watch with it.

The first frames after opening draw everything a first time (slow in a browser, which compiles its shaders then):
the clock waits for them under the "getting ready" card. A live match that the club has on its pitch is drawn already:
it needs neither the wait nor the card.

The score is always the timeline's at the match clock: a goal counts when its moment comes, never earlier, and a
replay never changes it. A live clock can step back a little when a new snapshot comes (the feed's clock restarts
from its `generated_at`, in whole seconds): no moment fires twice then, and the score keeps the goals already shown.

The score's sign names a team in full up to five letters (`REDS 1 – 0 BLUES`, or `HOME` and `AWAY`), and a longer name
in short: its words' first letters (`North End`: `NE`), or the first three of a single word (`Millbrook`: `MIL`).

## What it shows

- **The players**: the line-ups the match has, 5 a side by default, 7 or 11 when the world's settings say so. Each is
  the person's or the bot's own character in the shop's match kit (`MatchKit`, spec/docs/packs.md "Worn in a
  match"; `SoccerMatchView._dress`, the one place the team look is put on): their side's shirt with their number,
  the keepers in two colours of their own, and each person's own soccer gear from the feed's shop (boots, a
  headband, wristbands; keeper's gloves in goal only, and in goal only those: a keeper without them gets plain
  ones). The rest of what they wear (other hats, scarves, flags, outfits) is off on the pitch; a bot wears only the
  shirt. The numbers are `MatchKit.numbers()` on the feed's line-up, in its order: a person keeps their own shirt's
  number when nobody before them has it, the keeper has 1, everyone else the next free one; the tags and the
  line-up card show the same. Over each player a dark pill like the
  office's name pills, with a dot in the side's colour (`soccer_tags.gd`): the number and name up close and in the
  replays, and in the wide view when the screen has room for both (a computer at 5 and 7 a side); else the first name
  (an upright phone, 11 a side, the high view of the whole pitch), and the whole one for two who share it. Where
  players bunch up, their names make way for one another as the names over people in the club do (`NamePlaces`,
  `client/app/hud/name_places.gd`): a farther one goes up or aside a little and comes back when there is room, with a
  point down to its player. Who has no room for a name shows their number, and no pill when even that would hide under
  another. The one on the ball always keeps the name. In a goal's replay only the scorer has one, so nothing lies over
  the shot. The pills are drawn in 2D at the HUD's size and never under 12 points of text, so they read on a phone. A
  ring marks the player on the ball in the wide views.
- **Your own player** is easy to find: the pill over them says **You** (`4  Ana (you)` where the numbers show), has the
  mint ring of your own pill in the club, never makes way and lies over all others. The line-up card marks your row. As
  the match starts, the lines over the controls say it once: "Your team plays by itself." and "You are number 4 in
  blue." (`SoccerWatch.lines_for_you`). Who does not play in the match sees nothing of this.
- **The ball** rolls on the grass, flies in an arc for long passes and shots, and bounces where it lands.
- **The moves** ([Moves](#moves)): jogging and sprinting, dribbling, passing, shooting, crosses headed at goal, the
  keeper's ready stance, dives, catches, throws and punts, sliding and standing tackles, a beaten defender's lunge,
  falls, and after a goal the scorer's celebration and the team's hug. The plan meets every key moment exactly: the
  ball is where the timeline says at the moment's time, at the foot of the moment's player (at the head for a
  header); a pass reaches its player, a shot crosses the line at the goal's time or meets the keeper's hands at the
  save's. The players in between run at most 7.2 m/s.
- **The camera**: a broadcast camera that follows the ball from the main stand, a high view now and then, close
  views of the scorer (their celebration framed whole) and of the keeper after a save, and at the end the winners
  ([After the final whistle](#after-the-final-whistle)).
- **Replays**: after each goal the wide view stays for 1.5 s ([A goal](#a-goal)), then the scorer has the screen until
  just after their celebration (3.2 to 6 s after the goal), then the clock waits for a slow replay (at 0.45 speed) from
  two angles: from the side, then from behind the goal, over the advertising boards (they stay under the picture): the
  players whole, the stands behind them, then down on the ball in the net. Then play goes on from just before the
  restart.
- **The crowd** jumps at goals and at the final whistle.
- **Sounds** (when sound is on): the whistle at each kickoff, at half time and at full time, the kicks, and the
  crowd at a goal and at the end (`client/tools/make-sounds.mjs` makes them, as the office's other sounds).

## A goal

A goal shows in the very frame in which the ball is in, on the club's pitch as in the watch.

- **"GOAL!"** stands over that goal, big and in the colour of the side that scored, with the scorer and the new score
  under it (`Ana  1 – 0`), for a second and a half (`GoalWord`). The scorer goes by their first name, by the whole one
  when another player shares it. Your own goal says **You**, as the tag over your player in the watch does, with the mint
  rim of your own pill. An own goal says so (`Eli (own goal)  2 – 1`): the timeline tells it by a scorer who plays for
  the other side (the server's engine has none today). A penalty is a goal like any other, since the timeline has no word
  for one. The match's last goal says the score it ends with.
- **Where.** Its foot is over the crossbar, so the ball in the net stays in sight, and it goes with the goal when the
  camera moves. It is whole on the screen, inside its safe area, and clear of the cards and the buttons (in the watch:
  the score, the controls, the lines over them and the caption), and of the scorer's name and yours (`GoalWord.names`:
  a keeper's often stands before the crossbar). Where a card of the club has the place over the goal
  (on a computer the leaderboard and the cards on the left do), it goes aside or up, beside the goal and the scorer
  instead of over them (`GoalWord.sights`). With the goal out of the picture it is at the edge on that side. Thick
  letters with a white edge (a dark one round a light colour) and a dark shade round them read on grass, in the evening
  and before the sky, and it is drawn in 2D, so it is sharp at any quality.
- **Less motion.** It comes in with a jump. For a person who asks their system for less motion it is there at once, at its
  size (`Layout.less_motion`: a browser says it for every system, the apps on a Mac and on Windows know it; the engine
  does not tell the phone apps).
- **The side that scored.** Everybody has both arms up within 0.3 s, the keeper and the scorer too. Who is running runs
  on under them, and who stands jumps, their face half to the near side, where the cameras are (`SoccerPlan._joy`). A
  cast's own cheer has the arms level, the left one lower, and from the broadcast view nobody sees any joy in that, so
  the view turns the arms' bones up beside the head (`SoccerMatchView.ARMS_UP`), in the scorer's plain celebration too.
  That one starts 1.7 s after the goal ([The moves](#moves)).
- **The stand.** Who is awake jumps, in that same frame. Who is away sleeps on, and nobody says "Zzz…" for seven
  seconds at least. With sound on the crowd is heard, in the club too.
- **No old goals.** One that the clock passed more than 0.6 s ago gets no word, and one of more than 2 s ago no cheer:
  after a tab that slept, for who comes in late, after a seek.

## After the final whistle

- **They come together.** The winners' arms go up, and they run together in front of the main stand, a little past the
  pitch's middle. About five seconds after the whistle they stand there in rows, each in a gap of the row in front,
  with their faces to the near side, and cheer and dance. The others are down, and leave the middle to them. After a
  draw both sides come together and take turns in the rows: each greets a neighbour of the other side with a high
  five, then the other neighbour, and waves in between (`SoccerPlan.meeting`).
- **The player of the match** (the server's) stands in the middle of the front row when they are one of the winners,
  and the others round them. A live match hears who it is a few seconds after the whistle, when the server has the
  match done: the others make room for them from then on, on their way there (`SoccerPlan.honour`); a word that comes
  more than four seconds after the whistle moves nobody, for by then they nearly stand there (`HONOUR_BY`). From the
  whistle on their name in the watch has a small gold star after it, wherever they stand, also after a draw and on the
  losing side (where they do not come together: theirs is then the only name there of who stays out), and it always
  shows. The full-time card's line has the same star: "★ Player of the match: Ana", and to the viewer who it is,
  "★ Player of the match: you!".
- **The picture.** 0.9 s after the whistle the watch's camera goes to them, from the near touchline, and along with them:
  down and closer as they gather, to a place on the pitch in front of them. There it is two metres high, so the people in
  the stand show over their heads, and it sways a little (a person who asks for less motion gets the last place at once,
  and no sway). First they have the middle of the picture; it has made room for the full-time card when that comes, 2.5 s
  after the whistle. It is as close as has all of them in what the card leaves of the picture, and a little round to a
  side when one of the others would stand in between (`SoccerCamera`, "joy").
- **The card leaves them in sight.** On an upright screen it stands at the foot, right over the controls, and they are over
  it; on a wide one it stands at the right, and they are at its left (`SoccerHud.beside_the_card`). They have their names
  there too, high enough for who jumps. The card says the score, so the score's corner is empty while it is up.
- **For as long as you read it.** The match's clock stands 16 s after the whistle, and the people and the camera go on; a
  pause holds them.

## Captions

A match may carry the Game Master's commentary, his lines for its key moments (`commentary.lines`, in the live match
and the three newest played ones: [spec/docs/game-master.md](../spec/docs/game-master.md#match-commentary)). The watch
shows them as captions over the match (`soccer_captions.gd`). The HUD's own line over the controls then shows only
where no caption says the same: "Replay" on every replay, and a moment's line (a goal, a save, a shot wide, half
time, the second half, full time) when the Game Master has no line for that moment. A match without commentary looks
as before. A line with nothing to see (spaces, no-break or zero-width spaces only) is left out.

- **When**: each line when its moment plays, never before: a goal's as the ball goes in (the score shows the goal
  then), a shot's when its ball gets there (out over the line, to the keeper or in), half time's and the end's at
  the whistle. One caption at a time: a newer line waits until the one on screen has been read (whole on screen for
  1.8 s in all: 2.2 s with its fade-in), and only the newest waits. Two lines due at the same time (a shot's and its
  save's) show one after the other, in the timeline's order. A replay brings no new line (the clock waits), and the
  goal's line does not come again with it.
- **How long**: about 15 characters a second, 3.2 to 7.5 s, in real time whatever the match's speed (half speed, a
  live match catching up at 1.25 times); a pause holds it. It fades in rising a little (0.4 s) and fades out (0.5 s).
  Its time runs while it shows: a move and a wait hidden for a place (a goal's close-up on a small screen) take none
  of it, and after 10 s hidden in all it goes.
- **Where**: above the controls, else under the score, else at a side of the screen, else in a narrower box at a
  side on more rows; inside the safe area (a notch, a camera cutout, the home bar); wherever it covers neither the
  ball, nor the player the line is about, nor a goal's scorer until their replay ends, nor the player up close, nor
  the score, the controls, a card or the HUD's own line. It looks ahead for as long as it will be up (4 s at most):
  the plan says where the ball and the players will be, the watch which shot comes, when a replay starts and ends and
  which HUD lines show, and a copy of the camera follows them there (every 0.2 s of real time on a fixed grid, so a
  look made again sees the same moments; the ball's and the players' boxes run from one step to the next, and on in
  the view before a camera cut up to the cut; looked at again every 0.1 s and at once when the speed, the pause, the
  screen or the line changes; past the first 0.6 s, 4 steps a frame at most, so a caption starting costs a frame
  little). So it takes a place that stays clear, with room to spare when one has it, and seldom moves. When it must,
  it fades out and back in where it stays clear, maybe after a short wait hidden (0.8 s at most). It moves once at
  most: once it has shown at a second place, it keeps that one (when something comes under it there before it has
  been read, it fades out and comes back there once that is clear again: on an iPad held sideways, a goal's line
  waits so through the scorer's close-up), and once read, it goes instead. When something comes over it all the same,
  it goes at once.
- **Seek and skip** clear it at once; then only the line of a moment the clock plays shows, never a burst of the ones
  jumped over. Back 10 s, a line in them shows again as the clock passes it, as the HUD's lines do.
- **New lines while live**: the server makes a match's lines when it starts and does not change them, but a late
  answer could still bring new ones. Then a caption on screen finishes as it is, a waiting one takes its moment's new
  words, and the next ones are the new lines. A line of a moment already played does not show.
- **The look**: the match HUD's dark rounded box with the Game Master's mark (his gold hexagon with a star,
  `HexBadge.game_master`) and the line in cream, at the HUD's text size and never under 15 points (a phone), in at
  most 4 even rows. A line of two sentences, the fact and a short word on it ("Goal! Ana S. scores for Reds, 1–0.
  What a strike!"), breaks between them when it takes more than a row and that takes no more rows; an initial ends a
  sentence only before a capital ("Nugget keeps out the shot from Fay S. What a stop!"), not in a name ("Ana S.
  scores", "Ana S. 2"). A word wider than a row (a Chinese or Japanese line has no spaces) breaks inside it. A
  right-to-left line (Hebrew, Arabic) has its rows and the mark on the right.

## Moves

The plan says which move each player does when, by its name (`SoccerPlan.Act.kind`; `SoccerMoves`), from the match's
moments: a pass, a shot, a header, a throw or a punt, a tackle, a poke, a lunge, a fall, a dive, a catch, a cheer, a
hug, a dance, a grump, or the scorer's celebration. Between them the view picks the standing move (idle; the keeper's
`ready` stance near his goal, `hold` with the ball in his hands) and the running ones by speed: `jog`, into `sprint`
from 4.4 to 6.2 m/s (a cast that runs with the same clip for both, as today's do, plays it once), and `dribble` on the
ball. Each player faces the move's way, else where they run, else the ball, and turns there smoothly: never more
than about 15 degrees in a frame at 60 frames a second (at once only after a seek).

| Move | The clip a cast plays: its own of that name, else the first of these it has |
|---|---|
| `jog`, `sprint`, `dribble` | `run`, `walk` |
| `ready`; `hold` | `keeper`, `pongready`; `hug` |
| `pass`; `shot` | `kick`, `pong`, `smack`; `shoot`, `kick`, `pong`, `smack` |
| `header` | `cheer` (with the hop up to the ball the view gives it) |
| `throw`; `punt` | `wave`, `pong`; `kick`, `pong` |
| `tackle`; `poke`; `lunge`; `fall` | `poke`, `kick`, `pong`; `kick`, `pong`; `poke`, `kick`, `pong`; `complain` |
| `dive`; `catch` | `cheer`; `hug` |
| `cheer`, `hug`, `dance`, `grump` | `wave`; `cheer`; `cheer`; `complain` |

A cast with none of them plays `idle`. So today's casts play the character kit's sport and office clips, and a cast
with football clips of these names plays its own, with no change here. A one-shot move starts so its contact (the
foot, the head or the hands at the ball: `SoccerMoves.CONTACT`) comes at the plan's time, in any slow motion; the
whole character also rolls into a dive and jumps for a header, up to the ball's height then (`SoccerMatchView`: today's
clips stay on the spot; a cast whose own dive or header moves the body would turn these off there).

**Headers.** A pass from a wing (the outer part of the pitch) into or near the box, to the player whose shot follows
from where it arrives 0.6 to 2.6 s later, is a cross: the ball flies to that player's head (1.5 m up), and the shot is
a header, at 0.6 times a shot's speed. The crosser takes the ball on first when there is time, and the kick is heard
when they kick it (`SoccerPlan.kick_at`), not at the timeline's cross.

**The celebration.** After a goal the scorer runs toward the nearer corner and does the celebration they wear from
the shop (`Celebrate`, spec/docs/packs.md "Sport gear"), or the plain cheer without one; bots always cheer. The plan
moves them over the ground along the celebration's own run (`Celebrate.travel`) and the view plays it on their
character from the plan's time (`Celebrate.drive`: slow motion, seeks and replays show the same), over its base move
(`Celebrate.base_move`: running, or the cheer). It fits the time before the restart: with a long one (over 9 s) a run
to the corner (cut short so the celebration ends within 5.6 s of the goal), the celebration and the team's hug; with
the server engine's 6 s, a short run first, or on the spot, or the plain cheer when even that does not fit. After a run
it starts 1.7 s after the goal at the earliest, so the goal itself comes first ([A goal](#a-goal)). The plain
cheer is the scorer's celebration too (one with no style): toward the corner, with both arms up and jumps. They face
the celebration's way from a second before it, while slowing into it, so they turn into it smoothly. The close view,
from 1.5 s after the goal, is a camera in front of them for it (the one cut after the goal; they run into it on that
camera, which turns toward them as far as keeps them in the picture, never more than half its lens's width, so a
scorer coming from behind it would not turn it round): at most 25 degrees off their front from
wherever they are in it (the airplane: where its loop starts and ends), turned 15 degrees toward the near side where
that holds, as close as frames all of it on the screen it is on (a phone's too; arms out wide), and inside the
ground (the lens opens a little where the ground keeps it closer); a backflip from the side, 70 degrees round. It is
worked out once for each celebration and screen, and the camera goes straight to its new place when the screen
changes shape.

## Live

Live, the clock is the server's: the watch is never ahead of the match, and it opens at the live moment. While a
replay plays (or while paused) the watch falls behind; during play it then wins the time back at 1.25 times speed,
never passing live. Skip ends a replay. Going to an earlier time drops the replays before it; the goals after it get
their replays again.

## Live in the club

While a match plays, the club's own pitch shows it to everyone in the club, with nothing to press (`SoccerLive`, kept
in `SoccerWorld.live_match`): the watch's plan, players and ball at the server's clock, without replays, captions or a
HUD of its own (the score is on the match card and on the scoreboard).

- **The camera goes with a match until the person takes it** (`WorldCamera.go_with`), one rule for phones and computers.
  As the match's players set off, the view glides softly to the broadcast view, which is the pitch; when the match is
  over and its players are home, it glides back to the one the club opens in, where everyone is. (On a phone held
  upright the overview shows little more than one goal of the pitch, and after a match the broadcast view is an empty
  pitch.) A club that opens while a match plays opens in the broadcast view. Once the person turns, zooms or moves the
  camera, chooses a view or follows someone, the camera is theirs until the club opens again. An open panel or card, the
  watch and TV mode hold it back until they close, and it stays where it is when the next match is on before everyone is
  home. TV mode's view has the whole pitch in it.
- **A phone held upright** shows half of the pitch in that view, and most goals fall in the other half. So there, and in
  any picture too narrow for the whole pitch, the broadcast view goes along the pitch with the ball, as far as the goals
  (`WorldCamera.show_play`). It does so for whose camera went with the match and for who chose the view while it was on,
  until they move it by hand with two fingers. Over 24 matches of the server's engine the ball is out of a phone's
  picture for 1 % of the time (31 % with a camera that stays). The camera goes calmly: half of the time slower than 0.3
  m/s, and for 99 % of it slower than 5 m/s.
- **The players** leave the club's crowd. Their own characters wait out of sight where the pitch shows them, so the name
  pill over a player, a press on them and Follow work as anywhere in the club. The name of a player who is away is as
  bright as the others' while they play, without 💤. While they run, names that meet make way for one another
  (`NamePlaces`); yours and the one at the ball always show. Everyone else who is awake jumps at a goal ([A
  goal](#a-goal)).
- **The start.** Everyone in the club cheers in the frame that brings the match. Its players run on from where they
  stand (`SoccerRunOn`) as soon as its next 15 seconds are planned and they are made ([How soon](#how-soon)), the
  farthest first, over the rail round the pitch with a hop (`PitchWay`): five to six seconds later everyone is where the
  plan has them. A viewer who does not play comes along to the touchline with the view, round the corner of the field and
  never over it. The match's clock does not wait for them. One of them brings the ball along, and it joins the match at
  the first touch from which on everyone meets it in place: 4 to 12 s after the start, mostly 5 to 6 (48 matches of the
  server's engine). When a goal falls before that, in about one match of ten, the players drop in at their places
  instead, as everyone does who comes into the club, so the goal is seen.
- **Coming in later.** A player of the match who comes into the club while it plays comes in on the pitch.
- **The end.** The players come together as in the watch ([After the final whistle](#after-the-final-whistle)), and who is
  awake in the stand jumps. Ten seconds after the end they walk back to their places, in the kit of the last match they
  played until they are there. When the feed loses the match they go back at once, and when the next one starts, whoever
  plays in it too runs on from where they are.
- **The watch** takes this match over as it is, with nothing to make again, and gives it back when it closes: it goes on
  at the clock, with no jump. It opens on it at once, without the "getting ready" card, also in the match's first
  seconds while the rest of it is still being planned. While the watch shows another match, the live one waits out of
  sight, so there are never two on the pitch.
- **Sounds** (when sound is on): the referee's whistles, as in the watch: one at each kickoff (the first as its ball
  comes into play after the run-on), three at half time and at the end, none that the clock jumped past. Not the kicks:
  the club hears its match from the stand. The whistle is about as loud as the crowd at a goal (it was 9 dB louder, a
  pure tone where the ear hears best). A kick in the watch has a short knock over its thump, which is all under 200 Hz,
  where a phone's speaker plays nothing.
- **What it costs.** Nothing while no match is on. While one is, less than 1 ms of work a frame ([Frame
  rate](#frame-rate)), and next to none while nobody can see the pitch (it is out of the camera's view, or the shop or a
  panel on a phone covers the screen): then nothing is drawn and nobody is moved. Making it is spread over frames. The
  plan takes 130 to 250 ms in a browser (`SoccerPlan.work`). The match begins with its next 15 seconds, a tenth of that:
  a frame gives them a third of its time, 4 to 30 ms (up to 100 ms while the club still loads, whose frames are long).
  Then the players are made, one a frame, 7 to 12 ms each (17 ms at most), and everyone goes on to the pitch, 10 to 16
  ms once. The rest of the plan is made while the match plays, 2 ms a frame; a place that somebody asks for before that
  (the clock jumps, the watch opens) is made then and there, and is the same place. The ball's shader is built while the
  club loads (`SoccerWorld._before_shown`): before that, a match's first ball held a frame for a quarter of a second.

### How soon

Seconds from the press on "Start match" until the players set off, and until the ball is with them. Headless Chrome
slowed down by that many times stands for slower devices (a web build on a busy Mac, so compare the columns). "Before"
made the whole plan first, at most 6 ms in a frame.

| Device | Players, before | Players, now | Ball, before | Ball, now |
|---|---|---|---|---|
| As it is | 1.0 | 0.5 to 0.6 | 3.2 | 3.2 to 3.7 |
| 4 times slower | 3.0 to 5.5 | 1.3 to 1.4 | 5.7 to 8.4 | 4.2 to 4.6 |
| 6 times slower | 5.8 to 7.0 | 1.9 to 2.6 | 5.9 to 10.1 | 3.7 to 5.0 |

## The ground

In the soccer club the match plays on the club's own pitch: the match view goes under the club's `pitch` node, the
stadium layout's match area (`match_area`, in `spec/docs/packs.md`, "The soccer ground layout") gives its size,
direction, goals and lines, and a timeline point (x, y in 0..1) maps to ((x − 0.5) · length, (y − 0.5) · width) on
it. The club's own lines, goals, stands and light stay; the watch films the club's 3D world with its own camera, and
the office's view waits (it draws nothing while the watch is open).

- **The people.** The match's players leave the club's crowd while the watch is open and come back when it closes, from
  where they stood on the pitch (a live match goes on there: [Live in the club](#live-in-the-club)); meanwhile their
  characters in the club wait hidden and still (no process, no animation). Everyone else stays where they are (warming
  up, at the clubhouse, in the stands) and jumps at goals. The players are the club's people's size; the stand-in
  ground's are a little bigger, to read from its higher camera.
- **The scoreboard** shows the match being watched: its teams, the score and the minute at the watch's clock, so a
  match watched again never shows its result before its end. When the watch closes it shows the feed's again: the live
  match's score and minute (also while nobody watches it), else the last result.
- **Opening early.** A match asked for while the club still loads (`--soccer` at the start) opens once the club's
  crowd is in (`SportWorld.is_crowd_ready`, the `crowd_ready` signal).
- **The stand-in** (`--soccer` with no match in the feed) plays as the world's own two teams, with its bots, and only
  the people who are here (not away or offline) play.

A world without the stadium (and the tests) gets a stand-in ground of the same size and lines: grass, stands with a
crowd in the teams' colours (the world's people at the front), and floodlights in the evening.

## The demo

The soccer club's demo feed (`client/demo/soccer.json`: `--world=soccer`, `?world=soccer` in a browser) has the matches
the server's own engine plays for its world: the teams, their bots, the calendar, the next match, the played ones with
their timelines, and each player's stats. `node tools/soccer-demo.ts` (in `server/`) plays them on a demo server with
the demo's people, teams and calendar up to the demo's clock and writes them back; the rest of the file stays as it is.
`server/test/soccer-demo.test.ts` checks that the file is what the engine makes, and the server's CI validates it
against the feed's schema. Two of the demo's people wear a celebration from the shop: ana the airplane, ben the knee
slide.

## Switching from the stand-ins

The view was built while the matches and the stadium were being made. Each joins with no change here:

- **Matches** (`matches.world` in the feed): `SoccerWatch.find_match()` takes the match with an id, else the live
  one, else the newest played one with a timeline. The server's matches read with no change: its sample feed
  (`spec/v0/examples/feed.soccer.sample.json`) is in `test_soccer_club.gd`, and `e2e_soccer.mjs` watches a match a
  real Office Server plays. With no match in the feed and no id asked, `--soccer` makes a stand-in match
  (`SoccerStandIn`, the timeline's shape, with the world's people and bots; a done one has its player of the match
  picked as the server picks it, `SoccerStandIn.best_of`).
- **The shop's match kit** is in: `SoccerMatchView._dress()` calls `MatchKit.dress()` once per player (the side's
  colour and the other side's, `side`, the number, keeper or not; a person's `worn` from the feed's
  `shop.inventory.<id>.worn`, a bot's empty), `SoccerTimeline` numbers each side with `MatchKit.numbers()` on the
  feed's player dicts and takes the keepers' colours from `MatchKit.keeper_colours()`. The players are copies of the
  club's people, so nothing needs undressing after the match. The shirt's shell and the pieces fitted to the body
  (boots, gloves, bands, scarves) cast no shadow, here and in the club: the body under them casts it. A cast without a
  skinned body (custom packs only) gets no shirt.
- **The club's ground**: `SoccerWatch.club_of(office)` takes the world scene when it has `pitch` (the node the
  match is drawn on) and `area` (the layout's match area), as the soccer club's scene has. Without them: the
  stand-in ground.
- **The button**: `SoccerWatch.hook()` in `main.gd` puts the button in the HUD's `match_card`, at its foot
  (`WorldHud.add_match_action`). The office's HUD has none, so the office gets no button. With no next and no live
  match, the card shows the last match while the button shows.

## Command line

For tests and pictures (`-- <flags>` after the Godot ones; in a browser, the page's start arguments):

| Flag | What it does |
|---|---|
| `--soccer`, `--soccer=live` | open the watch once the office is shown; `live`: with no match in the feed, a stand-in match that is playing now |
| `--soccer-id=<id>` | that match from the feed (when the feed does not have it, the "not available" card) |
| `--soccer-size=5`, `7`, `11` | the stand-in's team size |
| `--soccer-seed=<n>` | the stand-in's seed |
| `--soccer-at=<s>` | start at this second of the match (live: it started this long ago) |
| `--soccer-speed=<x>` | play faster or slower (not live) |
| `--soccer-day`, `--soccer-evening` | the light (else the office's hour at the match's start) |
| `--soccer-pause` | open paused |
| `--soccer-pause-at=<s>` | play, and pause when the clock gets to this second of the match (a picture of what plays up to it) |
| `--soccer-stats` | every 2 s: the frame rate, the watch's own work a frame (or that of the match on the club's pitch), and what the frame drew |

## Frame rate

Measured with `--soccer-stats` in the web build (the Compatibility renderer, WebGL 2) in headless Chrome on an Apple
M5 Max (ANGLE on Metal): 20 s of play from the ninth minute, after the watch is ready. Chrome paces frames at 60 fps,
so 60 is the top. The Mac was busy with other work while measuring (a load average of 4 to 21), so the numbers move
from run to run (the ranges are over the runs).

**In the soccer club**, with a real Office Server: the stadium with its stands and crowd, and 24 people, everyone in
the shop's soccer gear (a shirt, boots, keeper's gloves or wristbands, a headband; some with a scarf or a flag cape,
which come off on the pitch).

| View | Size | 5 a side | 7 a side | 11 a side |
|---|---|---|---|---|
| Day | 1600 x 900 | 60 fps, 0.1 % of frames over 25 ms | 60 fps, 0.0 % | 60 fps, 0.0 % |
| Evening | 1600 x 900 | 60 fps, 0.0 % | - | 59.9 fps, 0.1 % |
| Phone, upright | 412 x 915 (x2.625) | 60 fps, 0.0 % | - | 60 fps, 0.0 % |
| Day, Chrome's cap off | 1600 x 900 | 152 fps | 94 to 116 fps | 93 to 117 fps |

What a frame draws there: 5 a side 245 to 785 draw calls and 0.12 to 0.51 million triangles; 7 a side 255 to 865
and 0.10 to 0.57 million; 11 a side 710 to 1,000 and 0.51 to 1.04 million.

The shadows: the shirt's shell and the pieces fitted to the body (shoes, gloves, bands, headbands, scarves) cast no
shadow (the body under them casts it). Before that, 11 a side drew 1,040 to 1,360 draw calls and 0.92 to 1.28
million triangles; taken in turns with Chrome's cap off, it ran at 77 and 99 fps against 114 and 117 fps now.

The people's own gear: the same club with nobody in gear (the players in the match kit's shirts only) draws 580 to
700 draw calls a frame at 11 a side, and 0.56 to 0.93 million triangles. So the gear of 22 players adds about 170 to
300 draw calls (8 to 13 a player) and about 0.1 million triangles. With the cap off, 11 a side ran at 109 fps
without gear, within the spread of the runs in gear (93 to 117 fps).

**The live match on the club's pitch**, while nobody watches it ([Live in the club](#live-in-the-club)): a club of 12
people, 5 a side, the same match in two pages of one browser, one of them without it on its pitch, 12 s of each view in
turns. The Mac was very busy with other work (a load average of 50 to 180), so compare the pages, not these numbers with
those of other tables. No frame took longer than 25 ms.

| View | Size | Without | With | Cap off: without | Cap off: with |
|---|---|---|---|---|---|
| Overview | 1600 x 900 | 60 fps | 60 fps | 146 fps | 132 fps |
| Broadcast | 1600 x 900 | 60 fps | 60 fps | 152 fps | 135 fps |
| Overview, phone upright | 412 x 915 (x2.625) | 60 fps | 60 fps | 169 fps | 148 fps |
| Broadcast, phone upright | 412 x 915 (x2.625) | 60 fps | 60 fps | 163 fps | 148 fps |

With the cap off, a frame takes 0.6 to 0.8 ms longer with the match. That is its own work: the plan, the poses, and the
players' characters that go along with them (0.9 ms a frame, 3.6 ms at most). The picture costs no more: the players are
the club's people, who sit in the stands or warm up without it. A frame has 340 to 510 draw calls and 0.30 to 0.36
million triangles with the match, and 380 to 530 and 0.31 to 0.35 million without it.

**On the stand-in ground** (`--soccer` in the demo office, a world without the stadium: its 875 fans; the players in
the match kit, two of the demo's people in their own gear):

| View | Size | 5 a side | 7 a side | 11 a side |
|---|---|---|---|---|
| Day | 1600 x 900 | 60 fps, 0.0 % | 60 fps, 0.0 % | 60 fps, 0.0 % |
| Evening | 1600 x 900 | - | - | 60 fps, 0.0 % |
| Phone, upright | 412 x 915 (x2.625) | - | - | 60 fps, 0.0 % |
| Day, Chrome's cap off | 1600 x 900 | 213 fps | - | 114 fps |

What a frame draws there: 5 a side 255 to 285 draw calls and 0.41 to 0.52 million triangles; 7 a side 190 to 400
and 0.30 to 0.63 million; 11 a side 430 to 605 and 0.63 to 1.35 million. The players' tags take a few of the draw
calls: they are drawn in batches (`soccer_tags.gd`), a set of triangles and a run of text for each layer of pills.
Before the match kit, 11 a side drew 445 to 595 draw calls and 0.69 to 1.20 million triangles there: the kit adds
about 10 draw calls and 0.15 million triangles.

The watch's own work a frame (the plan, the poses, the camera): natively on the Mac 0.6 to 0.8 ms at 5 a side and
1.0 to 1.3 ms at 11 a side (a headless run, which draws nothing); in the browser 0.5 to 0.7 ms at 5 a side and 0.8
to 1.4 ms at 11 a side. The kit adds nothing to it: the players are dressed once, when the watch opens. The
players' own characters in the club wait still while the watch is open (no process, no animation). Each player plays
one running clip at a time: today's casts run with the same clip for jogging and sprinting, and playing it twice
made the watch's work a fifth more (stepping a stand-in match at 11 a side 4,000 frames in a headless run, in turns:
a median of 0.52 to 0.61 ms a frame against 0.43 ms now).

- **The Mac app** (Forward+) is not measured: it needs a window on the screen. The web build above runs on the same
  GPU through WebGL, which costs more than the app's own renderer.
- **Android** (an estimate; no phone measured): in the club a frame draws up to about 790 draw calls at 5 a side and
  1,000 at 11 a side, and up to 1.04 million triangles, two to three times the stand-in ground's 300 at 5 a side.
  That is likely more than a recent mid-range phone (the Mobile renderer) draws at 60 fps: expect less there, mostly
  at 11 a side, unless the crowd and the shadows are cut on Low. The watch's own work would be about 2 to 3 ms there
  (three to four times this Mac's).

## Tests

`client/tests/test_soccer_match.gd` checks the timeline against the contract (the score at every moment, the end score,
the moments' order), the plan (every key moment met, no player faster than a sprint, the ball in play), the match kit
(every player in their side's shirt with their number, the keepers in two colours, neither side's), the watch at 5, 7
and 11 a side and on the engine's match (a goal plays through: "GOAL!" in the frame in which the ball is in, with the
scorer and the score, the cheer, the close view once the word is gone, the replay and the clock that waits, the score
after it, the restart), "GOAL!" on a phone held both ways and on a computer at every goal of the engine's match (whole,
by its goal, clear of the score, the controls and the lines; a pause holds it, a seek and coming in late bring none),
seek (forward and back, the replays again), live (never ahead, catching up, a clock that steps back fires no moment
twice), the player of the match (the server's only; a live match reads it at the end), the score's sign (short names in
full, longer ones in short, on an upright phone 360 wide), the club's pitch (the players leave the crowd and come back),
the controls on a wide window, a 4:3 one and an upright phone, the HUD inside the safe area of a notched phone held
sideways and upright, an Android phone with a camera cutout and an iPad (every part, at play and on each card) and on
screens without one every part where it always stood, taps through the input system (each acts once, also with the
emulated mouse click), the tags (at least 12 points on a phone; numbers and names up close, and in the wide view when
they fit, else first names; no two names on each other, none hidden; in a replay the scorer's only; the viewer's own
player's through the whole match, and the lines that say which one it is), a match gone from the feed, leaving the
office while the watch is open, the button and the sounds.

`client/tests/test_goal_word.gd` checks "GOAL!" by itself: its words (the viewer's own goal, an own goal, the last one,
a first name that two share, a name from right to left, a scorer nobody knows), twelve sides' colours apart from their
edge and to be read on grass, at night and before the sky, its place (over the goal, whole on the screen, clear of
cards and of the scorer's and the viewer's names but not of others, and then of the goal and the scorer too; a goal out
of the picture or behind the camera) on four screens, how
long it stays, its jump and none for who asks for less motion, and which goals are too old for it.

`client/tests/test_names_apart.gd` checks the rule that keeps the names off each other, in the clubs and here: by
itself, with up to 12 people and 8 bots in both clubs on 15 screens, with people who walk past each other, and through
25 s of a live match on an upright phone.

`client/tests/test_match_buttons.gd` presses every button of the match view (at play, live and a little behind it, on
the line-ups, at half time, at the end, a match that is gone), of the padel club's match view and of each screen of the
padel game, by a real touch through the input system at the corners of its place and just outside it, on phones of 320
to 412 points upright and held sideways, notched ones, a tablet and a phone's browser: its size, the room to the next
one, the safe area; each word's size, whole on the screen and not over another; the score's sign with the widest names;
the button that leaves, on each screen of the padel game, also in a tablet's browser once a finger plays; and the places
in two computer's windows as they always were.

`client/tests/test_match_card.gd` checks the match card without a world on the screen: a live match's score and clock
in both sports just before and at each moment, the card changing by itself when a goal's moment comes, its width while
it does, the result and what it brought, the next match with the last result under it, the phone's line, the order of
a line-up, and the matches' section in What's new.

`client/tests/test_full_time.gd` checks the final whistle: the card, its button and the first step change in one frame, and
so do the panel and its button, with no news from the feed (in padel too), and the scoreboard's score is no longer red; the
match view shows no LIVE beside "Full time" in any frame, "Full time" at 90' and "Recorded" before it (behind, paused,
watched again), with no way back to live; a match opened after its whistle starts at the line-ups.

`client/tests/test_soccer_joy.gd` checks the picture after the final whistle: who comes together in 24 matches of 4 to
11 a side (eight of them draws), that they are there six seconds after the whistle (eight when the server's word comes
late), at a run a person can do, none in another, the others out of the middle, and that who greets each other stands
side by side; that the player of the match among the winners stands in the middle of the front row, also when the
server's word comes 2.7 s after the whistle (the same places, nothing before it changed, no jump), and that nobody moves
for a word that comes more than four seconds after the whistle; that their name has the star from the whistle on, nobody
else's, also on the losing side where they stand in the picture (on computers, in the first seconds of the camera's way
to the winners; the others who stay out have no names there), and that the card names them and says "you!" to them, also
with a right-to-left name; on two computers, a tablet and five phones that the camera goes to them at once, that from
five seconds after the whistle on all of them are in sight, under neither the card, the score nor the controls, with
nobody in front of them, and the card whole on the screen; that the people go on after the plan's end, and that a pause
holds them.

`client/tests/test_soccer_club.gd` checks the match in the soccer club on its demo feed: the button in the match card
(on a computer and a phone), opening a played match and a live one from it; the stadium's scoreboard with a live
match's score and minute while nobody watches; with no match to come, the card with
the last match, its score and the button, and with nothing to watch, no card; the match view on the stadium's
`pitch` node, the plan the match area's size with the stadium's goals, the ball on each moment's point of the pitch,
the players on theirs at the club's people's size, the camera on the ball (the main one high over the near
touchline); the players out of the crowd (their characters there still: no process, no animation) and the others
where they were; the match kit with the shop's things on the people who
play (their side's shirt and number, a person's own shirt's number kept, their boots and headband, keeper's gloves in
goal only, a person in goal in their own gloves, the rest off, the bots in the shirt only); the scoreboard (0-0 at the
start, then the goals as they come); everything back when the watch closes; a match asked for while a world still
loads; the stand-in's teams, bots and players; and the server's sample feed, its line-ups numbered as the match kit
says.

`client/tests/test_soccer_live.gd` checks the live match in the club while nobody watches it: the plan made in pieces is
the plan made at once, also at a place that somebody asks for before it is made; the ways on to the pitch from 133
places, over the rail once and through nothing, the viewer's round the field; the start (everyone cheers in its
frame, the players held before the
whole match is planned, and run on from where they stood, the ball at its bringer's feet with no jump, nobody playing a
ball that is not there) and a goal too early for it; the players and the ball where the plan has them at the server's
clock, again after each step below; a press on a player's name pill and on the player, and the camera's Follow; a goal
(in the frame in which the ball is in: "GOAL!" over that goal and clear of the cards, and of the scorer's name and the
viewer's, who is awake in the stand jumps,
who dozes sleeps on and their "Zzz…" goes, the crowd is heard; the ball in the net and the scorer in sight beside the
word, also with a card over the goal; half a second later the whole side has both arms up, and who stood has jumped,
half turned to the cameras) and one
that fell while the clock slept (nothing of it); the watch taking the match over at once and giving it back, also after
another match and in the first seconds; a pitch out of view or under a full-screen panel (no work); a player who leaves
the club and comes back; another match right after, with its own shirts; the end and the walk home; a match the feed
loses, also while it is being made; the club opened during a match (the first view, the players coming in on the pitch)
and closed during one, also with the watch open; the camera that goes with a match, to the pitch and back, until the
person takes it (a turn, a zoom, a view, someone followed), and that waits for an open panel and TV mode; the broadcast
view on an upright phone (it goes along to each goal for who came to it during the match, and stays for who was in it
before). After each: one match on the pitch or none, and nobody lost.

`client/tests/test_soccer_moves.gd` checks the moves: each move's clip on today's casts and on a cast with football
clips of those names; a celebration a match drives (its time the match's, the run over the ground the match's); the
plan's acts all moves by name; each scorer in the celebration they wear (the plain cheer without one, and for bots),
along its run exactly, at under 9 m/s, and ended before the restart, on the stand-in's long restarts and on the engine's
quick ones; crosses headed at goal (in the air to the head from when the crosser kicks it, and heard then); every scorer
of 30 stand-in matches, the engine's and the demo's two, frame by frame through the goal and the celebration: turning
into it under 25 degrees a frame, and filmed from their front (at most 25 degrees off it from where they are, every
frame of it, on a wide screen and an upright phone's; a backflip from the side, never from behind), and in its picture
while they run into it; and the soccer demo's last match: the scorers' own celebrations played at the plan's time after
any seek and in slow motion, all of their run in the picture with arms out wide (also when a phone turns upright while
paused), close until just after the end, then the replay; and as the watch shows them, one cut after each goal of 6
stand-in matches, the engine's and the demo's two (1.5 s after the goal and before the celebration starts, to its
camera, the scorer in its picture from then on); and the turn toward a scorer off the picture, never more than half the
lens's width (a scorer behind the camera does not turn it round), on a wide screen and an upright phone's. And the
replay's second angle at every goal of nine stand-in matches, at both ends and on five shapes of screen: no board or
rail behind the goal in its picture, the ball in it, above the watch's controls once it lies in the net, the scorer in
it until the goal, and the head of everyone whose feet are in it.

`client/tests/test_soccer_captions.gd` checks the Game Master's captions on the engine's match, with lines made in
the feed's shape (a fact, some with a short word after it, the score said as the server says it), and on the demo's
two matches with their own lines (the server's): the lines read by their moment's place in the timeline (a moment of
a kind the app does not read counts too), at most one a moment and 20 a match, lines of another shape or with
nothing to see left out; when each shows (a goal's with the ball over the line, a wide shot's when the ball goes
out); a match without lines (no caption, the HUD's lines as before) and one with them (the HUD's line only for the
replay and for a moment with no line). The matches play through at 30 frames a second, the engine's on a computer,
an upright phone, a small one, a sideways one, a notched one held sideways and two iPads held sideways (1180 x 820
and 1210 x 834 points, their status bar and home bar), the demo's on a computer, an upright phone, phones held
sideways with a safe area (a notched and a small notched iPhone, an island one, an Android phone with a camera
cutout) and an iPad held sideways, and the demo's first match also in the soccer club (its own pitch, players and
crowd, as a user sees it) on the notched, the small notched and the Android phone, every frame checked: every line
once and in order, never before its moment nor with a
score ahead of the one shown (read as the server writes it); never over the ball, the scorer, the player it is
about, the player up close, the score, the controls, a card or the HUD's own line; at least 15 points, at most 4
rows, inside the safe area; fading in and out, never gone at once, moving once at most, on screen long enough to
read, its whole time unless a newer line comes or, once read, it makes way; the look ahead 4 steps a frame at most.
Then seek (cleared at once, then only the first line due after it, no burst), skip (to a highlight, out of a
replay), back 10 s, half speed (its time in real time, hidden waits apart), a pause (it stays), the replays (no new
line, the goal's once), a live match catching up after a replay (no line before its moment, nor the end's), new
lines while live (the caption on screen finishes as it was, the next and a waiting one are the new ones), two lines
due at the same time (both, in order, each run), the rows of a line of two sentences on each screen (an initial
before a capital ends one), a word wider than a row (broken inside it, the box inside the safe area), right-to-left
lines (rows and mark on the right), and, in real frames, a caption's box drawn while it shows and gone from the
screen once it ends.

`client/tests/e2e_soccer.mjs` (macOS, about 5 minutes: a match plays in real time) runs a real Office Server with
`theme: soccer` and a world block (two teams, bots filling 5 a side, a weekly slot; three people, so the second side is
all bots; two of them wear the shop's soccer gear, from the office's opening balances), signs the app in as an admin
and checks: the match card shows the server's next match; Play now puts the live score on the card, makes the button
live and opens the match live on
the stadium's pitch, the players in the match kit (each side's shirt and numbers, Alice's own shirt's number, the
keepers' two colours, the people's own gear from the feed's shop, the rest off); live, every moment shows in order
and never before its time, with the server's score at each goal and at full time, and the server's player of the
match; then the card has the result, and its button watches the match again from the start, with the same moments,
score and player of the match.
