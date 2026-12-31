# The flight, and the build

Everybody's points fill one tank. A point (XP) that anybody of the office earns is a litre. When the tank holds the
goal, any person may launch: every open app counts down to the same moment, everybody who has the office open is
there, and each of them gets a gift in coins. Then the next tank fills.

**In an office a flight is a build**, and what it makes is a floor: ship work, and your office grows. The rules are the
same in every world. Where this page says tank and litres, an office shows a bar and points ("Build 7: 212 of 380").

A server that has it says `office.features.flight: true`. This repository's server has it on in every world, unless
office.yaml says otherwise (`office.features.flight: false`). Each world has words of its own for it:

| World | A flight is called | Who begins it | What everybody hears |
|---|---|---|---|
| office | Build 4 | any person presses Build, and picks one of three floors | Bob started build 4: The Arcade. It passed. |
| padel club | Journey 4 | any person rings the bell | Bob rang the bell for Journey 4, with 3 aboard |
| soccer club | Cup Night 4 | any person blows the whistle | Bob whistled for Cup Night 4, with 3 on the pitch |
| classroom | Globe Day 4 | the teacher rings | Globe Day 4: the whole class floats |

In a club a point is a counted minute ([activity](activity.md)), so the club's activity fills the tank, and what pays
points besides it: the weekly goal, the monthly award and the club's matches. In a classroom a child reads in `by` what
they gave themselves ([model](model.md#a-classs-tasks)), and everybody of the class is aboard, whoever has the app open
at that moment, so that no child misses it.

## In the feed

```json
"flight": {
  "number": 4,
  "goal": 210,
  "fuel": 134,
  "ready": false,
  "since": "2030-01-04T15:20:12Z",
  "by": { "bob": 71, "alice": 48, "carol": 15 },
  "next": null,
  "flown": [
    { "id": "flight-3", "number": 3, "at": "2030-01-04T15:20:12Z", "by": "carol",
      "crew": ["carol", "alice", "bob"], "crew_count": 3, "fuel": 190 }
  ]
}
```

- `number` is the flight this tank is for. The first is 1.
- `fuel` is what is in the tank, `goal` what a flight needs and burns. `fuel` may be more than `goal`: what is above
  it stays for the next flight. `ready` is true when it has reached the goal.
- `since` is when this tank began to fill: the last take-off.
- `by` says who put how much in, by person id: the 200 with the most, and the viewer. `others` is the sum of the
  litres nobody is named for (past the 200, of people who left the office, and of activity that its person deleted),
  and is absent when there are none. `by` and `others` together are always `fuel`.
- `next` is the flight somebody pressed, from the press to its lift-off: `{ id, number, at, left_ms, by }`. `at` is
  the lift-off on the server's clock. `left_ms` is the time from the sending of this feed to it, so that a client
  whose own clock is wrong counts down with the others.
- `flown` has the last flights, newest first, at most 50. `crew` names at most 50 who were aboard (the viewer is
  among them when they flew), `crew_count` says how many there were.
- Points change the tank, so a live update that brings `scores` brings `flight` too.

`office.rules.flight` has the numbers: `min`, `max`, `steeper`, `countdown_seconds` and `gift`.

## What a build makes

Only in an office the section also has:

```json
"choices": ["garden", "canteen", "quiet"],
"built": [{ "n": 1, "hall": "arcade", "at": "2030-01-04T15:20:12Z", "by": "carol" }]
```

- `choices` are the three floors that this build can make, the same for everybody, so that a team can argue about them.
  The server takes them from the number of the build: floors that the office has fewest of, so that nothing comes twice
  before all are there. After that one is "The Arcade v2".
- `built` has every floor the office has built, oldest first. They stand above the teams' floors, the newest on top.
  They are kept for good: `flown` ends after 50, `built` does not. An office that flew before its server could build has a
  floor for each of its flights, on that flight's day.
- `next` has `hall`: the floor that is being built.

The floors and their names are in `server/src/halls.ts`. A client that does not know a floor shows an empty one.

## The tank

- **What is fuel.** Every point earned in the office's ledger, whoever earns it (an agent's points are its owner's,
  as in the scores). Penalties take nothing away. Coins alone are no fuel: gifts, purchases and the coins of a match
  change nothing, and neither do points an office carried over from an earlier system.
- **Which tank a point counts for.** The one that fills when the point is written into the ledger, whatever the time of
  its work: something that is scored late counts for the tank of now. So no point is lost and none counts twice. The
  litres of all flights and of the tank together are always the points earned since the first tank began.
- **What burns.** A flight burns the goal, the oldest litres first. The rest stays in the tank, with its people.
- **The goal** is about what the team earns in a good week: half of its points of the last 14 days, to the nearest 10,
  within `min` and `max`. In a club it is all of them. A club's journey takes the evening of everybody who is there, and
  is something to look forward to: a club of three gets there about once in two weeks, and so does one of fifty. The goal
  is worked out when a flight takes off and kept until the next one. (An admin who changes `min` or `max` changes it at
  once.)
- **Each floor of an office makes the next one a bit more work**: `steeper` percent for each floor it has built (10), and
  twice as much at most. With three floors the fourth one takes about a week and a third. A small office stays at `min`.
- **The first tank** of an office is not empty when the team has worked: it holds the newest points of the last 7
  days, at most one full tank.

## Launching

`{ "type": "launch" }` ([actions](transport.md#actions)) presses the button. In an office `hall` names the floor, one of
the three `choices`; without it the first of them is built, so an older app goes on as before, and any other floor is
refused (`invalid`). `viewer.can` lists `launch` for a member who
is a person. The server refuses it to a guest and to an agent (`forbidden`), and while the tank is not full (`locked`,
"Not enough points to build yet: 134 of 210."; in a padel club "The whale's heart is not full yet", in a soccer club "The
stands are not full yet", in a class "The star jar is not full yet").

The lift-off is `countdown_seconds` after the press. Two people who press at the same moment make one flight: the second
gets `ok` as well, and finds the first one's flight in `next` (an office builds the first one's floor). Points earned during the countdown are in the tank for the
next flight.

A lift-off that is further away than a countdown can be (the server's clock was ahead at the press, and is right again)
does not hold the button: the next press counts as new, and `next` then has another `id` and an `at` of its own.

**The crew** is who pressed, the people whose app is open in front of them at the press (the socket's `watching`), and
everybody who opens it before the lift-off. Only people fly: an agent's client is not aboard.

## The lift-off

At `next.at` everything happens at once (in an office that is the moment in which the new floor comes), and one live
update brings it:

- everybody aboard gets `gift` coins, once, as a gift in their history (rule `flight_gift`, "Build 4: team bonus", in
  the other worlds only the name: "Journey 4"). Nobody gets points for flying;
- the flight is the first in `flown`, `next` is null again, and the next tank has what was left over;
- the feed has an event of kind `launched`: `actor` is who pressed, `at` the lift-off, and `subject` names the flight
  (`ref` is its `id`, `title` "Build 4: The Arcade", "Journey 4", …). It earns nothing, and everybody sees it. A client that draws no
  flight has its `text` for its news.

```json
{ "id": "e-1020", "at": "2030-01-07T10:01:27Z", "kind": "launched", "actor": "bob", "source": "office",
  "subject": { "kind": "other", "ref": "flight-4", "title": "Build 4: The Arcade" },
  "text": "Bob started build 4: The Arcade. It passed.", "visibility": "public" }
```

A client starts its take-off by itself when its countdown ends: the update comes a moment later, at most 5 seconds. A
server that was stopped at that moment finishes the flight when it is back, with the same crew and the same time.
