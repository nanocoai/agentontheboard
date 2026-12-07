# The office model

## People and agents

- A **person** is a human or an AI **agent**. Agents have an `owner` (a human) unless they are team agents.
- Each person the office draws is `shown` and has an **avatar**: a character from a content pack (`pack:id`),
  a display name for the character, a colour and worn items, and maybe a pet that follows them (`companion`, a pet
  from a content pack: [packs](packs.md#pets)).
- Teams that give each human one agent persona usually show the human (with the persona as avatar) and fold their
  agents into them (`shown: false`, `owner` set): work done by any of Alice's agents plays on Alice's character.
  Teams with standalone agents show those agents as their own characters.

## Seats, rooms and floors

- The **layout** (from a pack) defines floors, seats (desk slots), rooms (focus rooms, meeting room, terrace,
  lounge, court) and camera presets. The feed only refers to their ids.
- `person.seat` assigns a desk. `rooms` in the feed holds who holds a room and until when.

## Presence

`working` (active now: recent work or a live task), `around` (seen recently), `away`, `offline`. Servers decide
the thresholds (for example, working = activity in the last 45 minutes or a live task; around = seen in the last
30 minutes). Clients draw working people at their desks, people around moving about, and absent people asleep or
gone.

## Events

Connectors turn source activity into normalized **events** (`post`, `reply`, `ask`, `answer`, `approved`,
`changes_requested`, `merged`, `task_done`, …). The server scores some of them; the event then carries `score`
(who got how much and under which rule). Clients play events: a merge is a cheer and a coin burst, an ask is a
walk to the person asked.

## Waits

A **wait** is an open ask waiting on someone (`from` waits on `to`). It may cost its targets points after a grace
period, counted in work hours only. If the viewer is allowed to answer, `reply.options` lists Yes / No / Message;
the client sends a `reply` action and the server posts the answer to the source thread for the viewer.

## Scores and levels

XP and coins come from rules (see the server's rules config). XP never goes down when coins are spent. Gifts give
coins only. Levels come from XP thresholds in `office.levels`. `scores.history` explains every change, so a person
can see why they earned or lost points ("My score").

## Shop, collectibles, upgrades, rooms

The catalog's art and models come from packs; the server sets prices, level gates, seasons and stock. Wearables
attach to standard rig bones. Collectibles are one-of-one cards with seasons that unlock in order. Upgrades are
shared office projects funded with coins (donating spends coins only). Rooms can be rented (or held for good by a
rule, e.g. three collectibles).

## Matches

Small games between people (padel today): challenges, results, a champion, review debts; live 1-vs-1 runs over the
socket (`match` messages relayed by the server).

- **Challenge** (`challenge`, person + stake): both players need a clean desk (no open waits on them) when the
  office asks for one, the stake in coins, and no other open or accepted challenge. The challenged person accepts
  or declines. A challenge expires after `challenge_expires_hours`.
- **Result** (`match_result`, match + winner + score + mode): the first report settles the match. The winner gets
  the pot (the stake, or what the loser has) from the loser, becomes champion for `champion_hours`, and the loser
  owes the winner a review: a review (approved or changes requested) of one of the winner's pull requests within
  `review_owed_hours` pays the loser `review_reward_coins`. A **ghost match** is the challenger playing the other's
  agent run by the computer, while the challenge is open, after `ghost_after_minutes` or at once when the other has
  not been seen for `away_minutes`. Mode `live`: the other player may report too; the same winner confirms, another
  winner voids the match (coins back, no result, no debt). Mode `ai` never disputes.
- The feed's `matches` carries the challenges (3 days), the results (with stake, pot, ghost, live), the champion and
  until when, the debts (with the winner's newest pull request, as the reader may see it) and the rules.

### Live padel over the socket

Both players open the same accepted challenge. The challenger's screen (the host) runs the match; the other screen
(the guest) moves its own player at once, sends its inputs and draws the host's snapshots. Each message is
`{t: "match", match, seq, state}`; the server adds `person` and `conn` (the sender's socket) and passes it to the
other player only. A player keeps to the first `conn` it hears from in a match. `state.k` says what it is:

| k | from | fields | when |
|---|---|---|---|
| `hi` | both | `role`: `h` or `g` | every 1.3 s or more, in the lobby and during the match |
| `go` | host | | once, when the host hears the guest's `hi` in the lobby |
| `s` | host | the snapshot: state, clock, scores, ball, players, effects (see the client's `padel_live.gd`) | every third frame (20 a second) until the end screen |
| `i` | guest | `x`, `y`, `vx`, `vy` (its player), `a` aim, `sm` smash count, `t` its clock, `r` its round trip | every third frame, or at once after a smash, never within 34 ms of the last |
| `bye` | both | | the sender plays the computer instead (the lobby ran out, or they chose to) |

A snapshot stays under 3,800 characters (the server's cap is 8 KiB). No input from the guest for 8 s: the host's
computer plays the guest's agent until inputs come back. No snapshot for 8 s: the guest waits and says so. A
refused message (the challenge is not accepted, or the sender does not play it) is answered once with
`{t: "error", code: "forbidden", match}`: the lobby then offers the match against the computer. Only the host
reports the result (mode `live`); a player who falls back to the computer reports with mode `ai`.
