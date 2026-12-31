# A room of one's own

**Everybody gets a container.** In an office every person can buy a small room with the coins from their work, furnish it,
and show it to the others: they may walk in, give it a star, and take its furniture as an example. Who saves on moves into
a bigger one.

A server that has it says `office.features.homes: true`. Only an office has it (theme `office`), and only while its shop is
on. This repository's server has it on there, unless office.yaml says otherwise (`office.features.homes: false`). In a
club and in a classroom there is none.

## In the feed

Everybody's rooms are the section `homes`, by person id:

```json
"homes": {
  "alice": {
    "size": "container",
    "since": "2030-01-05T09:12:00Z", "at": "2030-01-07T09:40:00Z",
    "wall": "dark", "floor": "oak",
    "readme": "There is no place like 127.0.0.1",
    "things": [["box-desk", 16, 7, 0], ["cactus", 3, 21, 2], ["duck-pool", 20, 15, 0]],
    "kits": { "duck-pool": [3, 8] },
    "stars": 2, "forks": 0
  }
}
```

- `size` names one of `shop.homes.sizes`. `since` is when they moved into their first room, `at` when it last changed.
- `wall` and `floor` name one of `shop.homes.walls` and `shop.homes.floors`. The wall `paint` is the colour of its person.
- `readme` is the text on the doormat: one line, at most 140 characters.
- `things` is what stands in it, each `[id, x, z, turn]`: where the middle of it stands, in quarter metres from the back
  left corner (`x` to the right, `z` to the door), and its turn in eighths of a full turn. The same thing may stand there
  as often as one likes: one buys it once, and copies are free.
- `kits` is what they still put together ([below](#some-assembly-required)): for each thing how many parts are in it, and
  how many it has. A client draws it as far as it is, and nobody uses it yet. A thing that is not in it stands.
- `stars` is how many people like it, and `starred: true` says that the viewer is one of them. `forks` is how many rooms
  were made after this one, and `from` whose room this one was made after.
- A person without a room is not in it. Agents have no rooms.

**What there is to buy** is `shop.homes`:

```json
"homes": {
  "sizes":  [{ "id": "container", "name": "The Container", "price": 100, "level_min": 1, "wide": 8, "deep": 6, "things": 24, "about": "Small, closed, runs anywhere." }],
  "walls":  [{ "id": "own", "name": "As built" }, { "id": "moss", "name": "Green build", "level_min": 4 }],
  "floors": [{ "id": "own", "name": "As built" }],
  "things": [{ "id": "cactus", "name": "Cactus", "slot": "room", "group": "plants", "price": 25, "rarity": "common", "big": [2, 2], "on": "small", "about": "Hugs are deprecated." }]
}
```

- A size is `wide` and `deep` in metres and holds so many `things`. The sizes go from small to big.
- A piece of furniture is an item like the shop's others, with the slot `room`: the same `price`, `level_min`, `rarity`,
  `requires`, `locked` and `lock_reason`. It has a `group` (`desks`, `seats`, `tables`, `light`, `plants`, `walls`,
  `coffee`, `fun`, `legacy`), a size (`big`: wide and deep in quarter metres) and, where it matters, how it stands (`on`: `wall` for what hangs on
  the back wall, `flat` for what one walks over, `small` for what may also stand on a table).
- `free: true` belongs to everybody: the cardboard box, the folding chair.
- `parts` says that it comes in a box, and in how many parts. Without it, it stands at once.
- `paid` is what the viewer has paid for rooms so far, where that is something. A size costs so much less: its price less `paid`,
  or less the price of the room they have if that is more. (Who left the office for days and came back has no room, but has paid.)
- What somebody owns is in `shop.inventory` with everything else they own. What they own for their desk (the shop's
  other things that stand somewhere) may stand in their room as well.

A client that does not know an id, or a slot, or the whole section leaves it out, as everywhere in the feed.

## Some assembly required

Something big is not simply there. It comes in a box, and whoever bought it puts it together by working: **each piece of
work that they finish after they bought it puts one part in**, whatever it is, as long as it earns points (a merge, a
review, a task, a doc, an answer, and what their agents do for them). A duck pool for 300 coins has 8 parts.

- It has one part for each 40 coins of its price, at least 3 and at most 20. What costs less than 100 coins stands at
  once, as everything outside of a room does. An office sets the four numbers itself, in `rules.kits` (`from`,
  `coins_per_part`, `least`, `most`; `coins_per_part: 0` = nothing comes in parts).
- One kit after the other, in the order in which they were bought.
- It may stand in the room, be turned and be moved from the first day, as an outline of what it will be.
- How many parts a kit has is settled when it is bought. What somebody owned before an office had kits stands, and no
  later price takes anything apart again.
- The server works all of it out from the ledger, by the order in which the lines came in, as it does with the bar of the
  next floor ([flight](flight.md)). There is no counter that could be wrong, and nothing to send for a client.

When a part goes in, the room of its owner goes out again, alone (below). A client may let somebody put the parts that
came since they were last there in by hand. That is a show of the client's own: the server does not wait for it.

## What changes is sent alone

People drag their furniture around, and an office can have hundreds of rooms. So when a room changes, a live update has
only that room, in `patch` and not in `replace` ([transport](transport.md#snapshots-and-updates)):

```json
{ "t": "feed", "cursor": "c-000131", "patch": { "homes": { "alice": { "size": "container", "…": "…" }, "carol": null } } }
```

Each entry replaces that person's room, and `null` takes it away (they left the office; a day later it is deleted, with its stars).

## Actions

Only a person of the office may do these, for themselves: agents and guests look on.

| action | what |
|---|---|
| `{ "type": "buy_home", "size": "container" }` | the first room, or a bigger one. Everything moves along, and what somebody paid for a room before counts: who has one pays only the difference |
| `{ "type": "buy", "item": "cactus" }` | furniture is bought like everything else in the shop, once. What has `parts` comes in a box |
| `{ "type": "arrange", "home": { "wall", "floor", "readme", "things", "from"? } }` | the whole room as it is now |
| `{ "type": "star", "person": "bob", "on": true }` | a star for somebody's room, or none any more |

- **`arrange` sends the whole room**, at most once a second and when one is done. The server checks it: what stands there is
  theirs (or free), stands inside the walls, and is not more than the room holds. A refusal changes nothing. It has a budget
  of its own of 60 a minute, so that somebody who furnishes can still do everything else.
- **`from`** says whose room it was made after (**fork**). It stays, and counts as one fork for that person, until the room is
  made after another one. A client puts only those things in that its person owns, and shows the others as an outline with
  their price.
- What one owned once stays in the room when a level goes down. What the catalogue has no more is not sent, and a client
  sends the room back without it.
- Refusals: `level_too_low`, `not_enough_coins`, `already_owned` (that size, or a bigger one), `not_found` (no such size, wall,
  floor, thing or room), `forbidden` (a thing that is not theirs), `invalid` (outside of the room, too many things, a star for one's own).

**The news.** An event of the kind `home` tells the office that somebody moved in ("Alice moved into The Container"), moved on ("Alice
scaled up to The Monolith"), and that a room got its tenth star. Nothing tells of a chair.

## Walking in

People walk through a room together as they do on a floor ([transport](transport.md#walking-together-walk)): the step has the floor `f: -1` and
`to`, whose room it is. Each room is a place of its own. Who draws the house draws nobody whose `f` is below 0.

## The catalogue

This repository's server has it in `server/catalog/default.yaml` under `homes`: `readme` (what a new doormat says), `sizes`,
`walls`, `floors`, `start` (what stands in a new room) and `things`. An office changes it in office.yaml like the rest of its shop:

```yaml
shop:
  prices: { container: 60, cactus: 10 }   # of an item, a piece of furniture or a room, by its id
  remove: [pizza-box]                     # this one is not sold
  homes:
    readme: "Mind the gap"
```

An id means one thing in an office, as what somebody owns is one list of ids. Where the shop has an item or a card with the id of
a piece of furniture (an office may have had its own `duck` for years), the shop's stays what it is, and the furniture is not in
that office, nor in its new rooms. The server says so once in its log when it starts. So give furniture of your own ids of its
own, such as `acme-lamp`.

A name on a doormat, and every name in the catalogue, is one line without control characters, as all names of an office are
([model](model.md#people-and-agents)).
