# Activity

In a sport world (`office.world.activity` is true, [model](model.md#worlds-the-theme-and-the-worlds-settings)) real
activity earns XP and coins: the **active minute** (moderate effort or harder), per day. The apps send each day's
summary from the phone (Health Connect on Android); a proof photo on the board gives the minutes its check read
([board](board.md#proof)); a teammate can confirm activity that has no data. The server keeps **one record per
person, day and source**, and its `sport` rules turn the records into points.

Only what the rules need is kept: per day, the minutes and the sessions' kinds and lengths (with a distance and an
average heart rate when the phone has them), never raw health records; per month, each player's total for the
monthly award (kept for two months). Records are kept for the current month and the one before (the month before
that stays until last month's award is decided); older days are deleted, and so are the photos of proofs for those
days. A person can delete all of their activity at any time. Logs never hold a person's minutes.

## Sources

| source | from | counts |
|---|---|---|
| `health_connect` | the apps (`POST /v0/activity`) | in full (`percent.health_connect`, 100) |
| `photo` | a proof post with a photo, after its check or a person's Approve ([board](board.md#proof)) | at `percent.photo` (70 by default) |
| `peer` | a proof post without a photo, after a teammate's Approve | at `percent.peer` (70 by default) |

A day's `photo` and `peer` records hold the sum of that day's approved proofs. Minutes from different sources add
up (the daily cap still holds).

## The web API

Bearer: the person's own sign-in (the access token the apps send for the feed). Agents' tokens are refused. The
endpoints answer `404` with `{"error": {"code": "not_found", "message": "This world does not count activity."}}`
in a world without the sport rules. Errors are `{"error": {"code", "message"}}` as on the board: `400 invalid`,
`401 unauthorized`, `403 forbidden`, `413 too_large`, `415 invalid` (not JSON), `429 rate_limited` (with
`Retry-After`; 20 requests a minute per person). Bodies are JSON, at most 64 KB. The documents are in
[`activity.schema.json`](../v0/activity.schema.json).

| method | path | what |
|---|---|---|
| POST | `/v0/activity` | send one or more days; `200` and what was saved, with the person's summary |
| GET | `/v0/activity?from=&to=` | the caller's own records (dates `YYYY-MM-DD`; default the last 35 days) |
| DELETE | `/v0/activity` | delete all of the caller's activity: every record and every proof photo; `200` |

### Sending days

```json
{
  "source": "health_connect",
  "days": [
    {
      "date": "2030-01-08",
      "active_minutes": 52,
      "sessions": [
        { "kind": "padel", "minutes": 45, "avg_hr": 128 },
        { "kind": "walking", "minutes": 20, "distance_m": 1800 }
      ]
    }
  ]
}
```

- `source`: `health_connect`. Photo and peer minutes come only from proof on the board: a request with those
  sources gets `400`.
- `days`: 1 to 35 days, each date once. `date` is the day in the world's time zone (`office.timezone`).
  `active_minutes`: whole minutes 0 to 1440, the minutes of moderate or harder effort that day (this is what pays).
- `sessions`: up to 20, for the player stats ([matches](matches.md)). `kind` is one of `soccer`, `padel`,
  `tennis`, `squash`, `badminton`, `basketball`, `volleyball`, `running`, `walking`, `hiking`, `cycling`,
  `swimming`, `rowing`, `strength`, `yoga`, `pilates`, `dancing`, `martial_arts`, `climbing`, `skiing` or `other`
  (any other word is kept as `other`); `minutes` 1 to 1440; `distance_m` (metres, 0 to 500,000) and `avg_hr`
  (beats a minute, 30 to 230) only when the phone has them.
- Sending a day again **replaces** that day's record for this source. Send the whole day each time (the phone's
  total so far), not what is new.
- Only the days of the pay window are saved: the last `pay_days` days (7: today and the six before). A day that has
  left it no longer changes. Older days and days after today are skipped, with the reason; they do not fail the
  request.
- Points: only those days, and days since the person joined, can change points. Days from before that are saved and
  show as the others, and pay nothing: an app says so next to them. A day's points never go down: sending a day again
  with fewer minutes keeps what it paid.

The answer:

```json
{
  "saved": ["2030-01-08"],
  "skipped": [ { "date": "2029-12-31", "why": "Before the pay window: only today and the 6 days before can change." } ],
  "summary": { "today": { … }, "week": { … }, "streak": { … }, "xp_today": 52 }
}
```

`summary` is the caller's own entry of the feed's `activity` (below), after the upload.

### Reading and deleting

`GET /v0/activity` answers `{"days": [{"date", "source", "active_minutes", "sessions", "updated_at"}], "from",
"to"}`, oldest first, so a person can see what the world keeps about them.

`DELETE /v0/activity` ("Delete all my activity") removes every record of the caller (all sources), their saved month
totals and the photos of their proof posts (the posts stay, marked deleted, and count no more). Each deleted proof
keeps only its photo's fingerprints, the file's SHA-256 and the picture's perceptual hash: they cannot show the
photo, and they are kept so that the same photo cannot be used again ([board](board.md#what-happens-to-it)). The
world also keeps when the person's last delete was: its day, for the monthly award (below), and its time and the
ledger's place then, to know which ledger lines the deleted activity wrote. Coins and XP already earned stay, but
those lines (the days' minutes, the weekly bonus, the monthly award and the Game Master's challenges, paid up to the
delete) no longer show one by one, to anyone: a score's `history` has one line for their points and one for their coins instead (`rule:
activity_deleted`, "Points from deleted activity", "Coins from deleted activity", dated the start of the day of the
delete), the `activity` section's `today.xp` and `week.bonus` leave them out, and the admin page does not list
them. The Game Master's past posts leave the person out
([game-master](game-master.md#delete-all-my-activity)). It answers `{"deleted": {"days": 12, "photos": 2}}`.
Sending days again later is allowed: what they pay after the delete shows as usual, the same day too (a day sent
again pays only what it did not pay before the delete). The person's proofs keep nothing of the activity either
([board](board.md#what-happens-to-it)).

## The sport rules

The rules preset `sport` (`rules.preset: sport`, the default of the `soccer` and `padel` themes) pays real activity.
Its values are in `rules.sport`; an admin may change them within the limits below (the admin page refuses others).
The League counts with the default values only ([league](league.md)).

```yaml
rules:
  sport:
    per_minute: 1            # XP (and coins) for each counted minute
    daily_cap_minutes: 90    # counted minutes in a day, at most
    percent:                 # what a minute of each source counts for
      health_connect: 100
      photo: 70
      peer: 70
    active_day_minutes: 20   # a day with at least this many counted minutes is an active day
    weekly: { days: 4, xp: 50 }        # the weekly bonus: `days` active days in one week, Monday to Sunday
    monthly: { xp: 150, min_gain_minutes: 60 }   # the most improved player of a month
    pay_days: 7              # days (today included) whose uploads may still change points
```

| value | default | limits |
|---|---|---|
| `per_minute` | 1 | 1 to 5 |
| `daily_cap_minutes` | 90 | 30 to 240 |
| `percent.health_connect` | 100 | 100 (fixed) |
| `percent.photo` | 70 | 0 to 100 |
| `percent.peer` | 70 | 0 to 100 |
| `active_day_minutes` | 20 | 10 to 60 |
| `weekly.days` | 4 | 1 to 7 |
| `weekly.xp` | 50 | 0 to 500 |
| `monthly.xp` | 150 | 0 to 1000 |
| `monthly.min_gain_minutes` | 60 | 0 to 1000 |
| `pay_days` | 7 | 1 to 14 |

- **A day's counted minutes** = the sum over the sources of `minutes × percent / 100`, rounded down, at most
  `daily_cap_minutes`. A day pays `counted × per_minute` XP; coins follow XP as everywhere. The ledger has one line
  per day (`rule: sport_day`, "Active 45 min, Tue 8 Jan"); when the day grows, it pays the difference. Where a
  source's minutes do not count in full, the line says both numbers, as a proof says the minutes it claims: "Active 31
  min (45 min at 70 %), Tue 8 Jan".
- **The weekly bonus** (`rule: sport_week`): the day a person reaches `weekly.days` active days in a week
  (Monday to Sunday, world time) pays `weekly.xp` once. Rest days are allowed.
- **The monthly award** (`rule: sport_month`): once a month's days can no longer change (`pay_days` days after it
  ends), each player's total for it is saved: the counted minutes each day reached while it was in the pay window,
  added up (sending a day again with fewer minutes does not lower it; an admin's Reject of a proof does). The
  player whose saved total grew most against their own month before (by at least `min_gain_minutes`, and with at
  least one active day in the month before) gets `monthly.xp`. Players with the same gain all get it. Only days
  since a person joined count. A player who used "Delete all my activity" on or after the first day of the month
  before cannot win that month's award: the delete took totals, so there is no fair month to compare with (a delete
  on 2 November blocks November's award and December's; a delete in August still allows October's).
- Nothing else pays in a sport world: work events and the weekly and welcome gifts are off, so coins and XP come
  only from real activity and the games, and coins from the Game Master's weekly challenges
  ([game-master](game-master.md)). Levels: Rookie (0), Amateur (150), Regular (500), Semi-pro (1,200),
  Pro (2,500), Star (4,500), Legend (8,000).
- The feed's `office.rules.sport` carries these values for the apps' rules page, with the active levels in
  `office.levels`.

## In the feed

The feed's `activity` section (a top-level section, replaced whole like the others; only in worlds that count
activity) holds each player's numbers for the HUD, keyed by person id. Every member reads everyone's (it is a team
game); it carries no sessions and no raw data. The viewer's own entry may also have `proofs` (below): nobody else
gets it.

```json
"activity": {
  "dana": {
    "today": { "date": "2030-01-08", "minutes": 52, "counted": 52, "active": true, "xp": 52 },
    "week": { "start": "2030-01-07", "minutes": 130, "counted": 120, "active_days": 3, "goal_days": 4, "bonus": false },
    "streak": { "days": 3, "weeks": 2 },
    "proofs": {
      "approve": [
        { "thread": "t_Qm3x9ZkLp2Aa", "person": "sam", "minutes": 45, "kind": "padel", "date": "2030-01-08", "source": "photo", "at": "2030-01-08T18:03:10Z" }
      ],
      "mine": [
        { "thread": "t_Wd8r1BvNc4Xe", "state": "held", "minutes": 30, "kind": "running", "date": "2030-01-07", "source": "peer", "at": "2030-01-07T20:15:00Z" }
      ]
    }
  }
}
```

- `today`: the world's date now; `minutes` are the day's recorded minutes (all sources, before the percents and the
  cap), `counted` what pays, `active` whether it is an active day, `xp` what the day paid.
- `week`: this week (Monday to Sunday, `start` is its Monday); `active_days` so far, `goal_days` the weekly
  bonus's `days`, `bonus` whether this week paid it.
- `streak.days`: active days in a row up to today (today counts once it is active; a day that is not over yet never
  breaks it). `streak.weeks`: weeks in a row that reached the weekly goal, up to this week (this week counts once
  it has).
- `proofs`, only in the viewer's own entry and only when there is one: the proofs on the board that wait for their
  Approve (`approve`: other people's, the first posted first, at most 50), and their own (`mine`: the last posted
  first, at most 10, each with its `state`; an approved one also `counted_minutes`, and `approved_by` when a person
  approved it). Both hold proofs of the days that still pay ([board](board.md#who-hears-of-it)). An agent's feed has
  none. `POST /v0/activity` leaves it out of its `summary`.
- The section changes when a person's days change, when a proof's state changes and when the world's day turns.

## For the server's other modules

The matches (player stats, [matches](matches.md)) read the records through `office.activity` (the server's
`src/activity/`): `days(person, from, to)` gives a person's days, oldest first, each
`{date, minutes, counted, sources: {health_connect?, photo?, peer?}, sessions: [{kind, minutes, distance_m?,
avg_hr?, source}]}`; `summary(person)` gives the feed's entry above.
