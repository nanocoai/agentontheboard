# Velocity, and the World table

How fast does an office ship? **Velocity is the points of the last seven days for each person who earned some.** So a
team of three and a team of three hundred can stand in one table. Next to it stands the same number for the seven days
before: is it going up?

## In the feed

An office (theme `office`) has it in `team`:

```json
"velocity": {
  "people": 12, "velocity": 41.5, "before": 38,
  "floors": 7,
  "teams": [{ "id": "design", "people": 4, "velocity": 52.3, "before": 40.1 }],
  "each": { "bob": [71, 48] }
}
```

- `people` is who earned something in the last seven days; `velocity` the points for each of them; `before` the points for
  each who earned something in the seven days before that.
- One person's points of one day (UTC) count up to 200, so that a number stays one that people can do.
- What counts are the points earned: penalties make nobody slower, and a balance from an earlier system makes nobody
  faster. An agent's points are its owner's, as in the scores.
- `teams` has one line for each wing of `office.layout.wings` that has people (an empty `id`: the people in none).
- `each` has the points of a person, in the last seven days and in the seven before.
- `floors` are the floors of the office's house: one for each team (one more for every sixteen people), and the
  [built ones](flight.md#what-a-build-makes).

## The World table

Whoever hosts offices can put them into one table. The hub of agentontheboard.dev does it for the offices that it hosts,
and **only for those whose admin wants it, after a person had a look**: a name is the name of a company, and the numbers
are what an office says of itself. While an office waits for that look, its answer has `"waits": true`. It has the office's name, its floors,
how many people are in it (everybody, but no agents) and its velocity, never a person.

    GET https://app.agentontheboard.dev/api/world-table
    { "at": "2030-01-07T10:00:00Z",
      "offices": [{ "name": "Null Island Ltd.", "floors": 7, "people": 19, "velocity": 41.5, "before": 38 }] }

An office that has the address in `office.links.world` passes the table on to its members at its own address,
`GET /v0/world-table` (with the feed's sign-in), because a page talks to nobody but its own office. It asks the hub at
most once in ten minutes, takes at most 200 offices, and keeps nothing but the five fields above. 404: this office is in no
world table (a club and a classroom never are), or the hub does not answer. Where the admin says yes to it is `office.links.world_join`,
a page of the service that hosts the office: the apps show its button to admins, and an office without the link has no button.
