# Kickoff 4v4

Pick one robot and play a short game at Summit Stadium or the daytime soccer stadium.
Each team has three outfield players and a keeper. Up to eight people play on separate devices.
Robots take all the free places. A match ends after three minutes of play or when a team scores five.

## First game

Choose **Explore worlds**, pick either soccer stadium and press **Play 4v4**. Choose **Play now**.
The ring marks your player. Run right on a wide screen or up on a tall screen. Both teams see the
game from their own attacking direction. Try a pass, run into open space and call for the ball.
Aim roughly at the goal and shoot. Your robot helps with the last part of the aim.

| With the ball | Keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Run | Arrows or WASD | Left stick or D-pad | Drag on the left |
| Pass | Z, J or Shift | X | Pass |
| Shoot | Space, X or K | A | Shoot |

When a teammate has the ball, use the first button to **Call** and the second to **Dash**.
On defence use the first to **Dash** and the second to **Tackle**. You can shoot an incoming
pass as it reaches you. Watch the button labels. A player in goal gets help blocking nearby shots.
Use the pause menu to leave. An online match keeps going while you use the menu.

**Enter club** still opens the stadium with its [scheduled league matches](soccer-match.md).
A friendly has no effect on league points, records, challenges or match times.

## Skip & watch

Select **Skip & watch** on the start screen or as host in the lobby. The same eight robots play a
full game. A name follows the ball. Short captions call out passes, tackles, shots and saves.
Each side has a finisher, a fast wing, a passer and a keeper. When all eight play automatically,
each role has a different strength. Chance affects individual decisions, movement and shots.
The teams start with the same strengths. A coin toss decides who kicks off in a watch match.
Regular play starts with Blue. The game decides the score one move at a time.

**Take control** lets you play your robot right away. Your friends can keep watching. In a regular
match, open the pause menu and use **Skip & watch** to let your own robot take over. Other players
keep control of theirs. The host chooses whether the next round starts in play or watch mode.
For a watch match everyone should use a build with watch support.

## With club members

1. Use a client and service with Kickoff support. Sign in on each device as a different member
   of the same soccer club. The world must allow matches.
2. Open **Play 4v4** in the club, then **Play together**. Choose a team or **Pick for me**.
   The first player can choose **Start match**. Late arrivals take a free place.
3. If a member leaves, a robot plays their position. If the host leaves, the longest remaining
   participant continues from the latest game state. A game ends when everyone leaves.

Each club has one game. The service checks club membership, seats and message limits. Only people
who joined the game get its updates. The host's device runs the ball and players, so play with
people you trust. A host can affect the score. The service keeps the roster in memory. A restart
starts a fresh game. See the [live message format](../spec/docs/transport.md#casual-4v4-soccer-kickoff).

## On home Wi-Fi

This option is for the native preview with the `kickoff_nearby` feature. A regular browser build
uses the club connection. The small native Kickoff app opens straight to the start screen and
does not need a club account.

1. Connect the devices to the same trusted home Wi-Fi. Allow local network access if asked.
   Open **Friends** on each device.
2. Choose **Host a game** on one. Everyone else chooses **Join with code** and enters the
   nine digits from the host, including any leading zeroes.
3. Compare the three digits shown on both screens. Only press **Let in** for the person
   showing that number. Repeat for each player, then press **Start match** on the host.

The host picks the stadium for everyone. Keep the host app in front. If it leaves, this game ends.
Starting a match closes the lobby. Unused codes expire after five minutes. For another group,
return to the start screen and host again.

Use this with people in the room. The direct WebSocket connection is unencrypted. There is no
public search, chat or account sign-in in this mode. It uses TCP port 46614 on a local IPv4
address. Devices must share the first three address numbers and be allowed to talk to each other.
A guest network that isolates devices will block it. Use club play for people on different networks.

## Run and check

Use Godot 4.7.2. From the repository root, set `GODOT` to its executable and import the client
with its asset packs. The last command below enables the nearby preview in an editor build.

```sh
"$GODOT" --headless --path client --import --single-threaded-scene
"$GODOT" --path client -- --kickoff
"$GODOT" --path client -- --kickoff=soccer
"$GODOT" --path client -- --kickoff --nearby
```

With Node 24 and the locked server dependencies installed, run the simulation, input,
local network and club tests. Each end-to-end run starts a local server with test members
and eight separate copies of Godot. It checks that their controls work, their view of the score
agrees and play continues when the first host leaves. Use `--players 2` for a smaller group.

```sh
GODOT="$GODOT" bash client/tests/run.sh test_kickoff_sim test_kickoff_game test_kickoff_session test_kickoff_nearby
node client/tests/e2e_kickoff.mjs --godot "$GODOT" --summit
node client/tests/e2e_kickoff.mjs --godot "$GODOT"
```

The game code is in `client/app/soccer/kickoff/`. The host simulates 60 steps per second.
The game sends about 20 updates per second. Between updates, each screen draws smooth movement
and responds to its own stick right away. The host decides collisions, tackles, possession and goals.
Phones draw simpler robot shapes in the wide view. Slower computers also use them when the
pitch resolution drops. The same joints drive both models. The team line-up and goal celebrations
always use the detailed faces. The controls keep their full resolution.
