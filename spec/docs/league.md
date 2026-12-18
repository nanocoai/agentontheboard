# League numbers

A hosting service that runs many worlds ranks them in a **League**: by the average points per active player, in a
monthly **season**. Each world's server gives its numbers at one endpoint, to the hosting service only.

```
GET /api/league
Authorization: Bearer <OFFICE_HUB_TOKEN>
```

- The server reads `OFFICE_HUB_TOKEN` from its environment. Without it the endpoint answers `404`; with a wrong
  token, `401` (an address that sends many wrong tokens gets `429` for a minute).
- The numbers are counted with the default `sport` values ([activity](activity.md#the-sport-rules)), whatever the
  world's admin changed, so every world counts the same way. Only days since a person joined count, and only days
  from the first of last month (what the world keeps).
- Only totals leave the world: no names, no person's numbers.
- Only clubs (`soccer` and `padel`) rank: an office counts no activity, and a classroom (`school`) is never ranked or
  shown, by design. A hosting service asks neither for numbers.

The answer (`Cache-Control: no-store`, [`league.schema.json`](../v0/league.schema.json)):

```json
{
  "spec": "agent-office-league/0.1",
  "generated_at": "2030-01-08T10:00:00Z",
  "world": { "id": "fc-friends", "name": "FC Friends", "theme": "soccer", "timezone": "Europe/Lisbon", "players": 7, "max_players": 12 },
  "activity": true,
  "week":        { "start": "2030-01-07", "end": "2030-01-13", "players": 7, "active_players": 5, "points": 1234, "average_points": 246.8, "active_minutes": 1150, "active_days": 17 },
  "last_week":   { "start": "2029-12-31", "end": "2030-01-06", … },
  "season":      { "month": "2030-01", "start": "2030-01-01", "end": "2030-01-31", … },
  "last_season": { "month": "2029-12", "start": "2029-12-01", "end": "2029-12-31", … }
}
```

- `world.players`: the people in the world now (humans). `activity`: whether the world counts real activity (an
  office world answers with zeros).
- Each period (a week is Monday to Sunday, a season a calendar month, both in the world's time zone; this week and
  this season are counted up to now):
  - `active_players`: players with at least one active day in it;
  - `points`: the totals of the days' points (counted minutes × `per_minute`) and the weekly bonuses (a week's
    bonus counts in the period that holds the day the week reached its goal, its `weekly.days`-th active day; the
    monthly award is not counted);
  - `average_points`: `points / active_players`, to one decimal (0 without active players);
  - `active_minutes`: the counted minutes in all; `active_days`: the active days in all;
  - `players`: the people in the world now.
