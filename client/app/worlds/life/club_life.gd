class_name ClubLife
extends RefCounted
## The open world's life (docs/worlds.md, "The club's life") for what reads it outside the crowd: whether the world lives
## (lives), its plan (plan: one for the app, so the crowd, the card and the game share what they worked out), the
## sharpness line of a person's card (card_line) and the little help sharpness gives the AI that plays for a person in a
## friendly padel game (ai_skill). The padel club, the soccer club and the classroom live, with
## office.features.idle_trips on (the classroom only in a build that opens the school: FeatureGate). The office has a
## life of its own on the same plan (OfficeLife, with the sport "office"), but no card line and no sharpness, so for it
## all of this but plan is nothing; the other worlds never live.
## Sharpness is worked out from the world's id, the server's clock and the person's id only (LifePlan.sharpness): every
## screen has the same number at the same time. It never pays: no coins, no XP, no points, and no help in a game for
## coins (the soccer club has no game of its own that it helps). The classroom has none at all: no dots, no number and
## no ranking for children, on the card or anywhere else.

const LIVING := ["padel", "soccer", "school"]   ## the worlds with a life of their own (a LifeCrowd)
const BONUS_A_DOT := 0.01   ## the AI's skill: +1 % for each dot of sharpness, so +5 % at most (as PadelStats.MAX)

static var _plan: LifePlan


## Whether the open world lives now: the padel club, the soccer club and the classroom (in a build that opens it), in
## each of their layouts (the Marina and the Summit too), unless its feed turns the life off (idle_trips). Not the
## Butterfly Garden: its own play has the room there (GardenPlay: Poppy's flowers, wings and friends, its close-up of
## the first desk, its walks and its camera), so the class's life stays off and the room is as it was (SchoolCrowd).
static func lives() -> bool:
	var o := Feed.office()
	var kind := WorldTheme.kind_of(o)
	return kind in LIVING and WorldTheme.opens(kind) and Feed.feature("idle_trips", true) and not WorldTheme.is_garden(o)


## The open world's plan: its id (or name), its clock (utc_offset_minutes) and its sport from the feed.
static func plan() -> LifePlan:
	var o := Feed.office()
	var key := String(o.get("id", o.get("name", "")))
	var off: Variant = o.get("utc_offset_minutes", 0)
	var minutes := float(off) if off is float or off is int else 0.0
	var kind := WorldTheme.kind_of(o)
	if _plan == null or _plan.world_id != key or _plan.offset_s != roundi(minutes * 60.0) or _plan.sport != kind:
		_plan = LifePlan.new(key, minutes, kind)
	return _plan


## Sharpness as dots: "●●●○○" for 3 (0 to 5).
static func dots_text(n: int) -> String:
	var k := clampi(n, 0, int(LifePlan.MOST))
	return "●".repeat(k) + "○".repeat(int(LifePlan.MOST) - k)


## The line of a person's card in a living club: "Sharpness ●●●○○ · practised 3 times today"; "" elsewhere, for bots
## and in the classroom (a child's card says nothing of the kind).
static func card_line(id: String) -> String:
	if id.is_empty() or id.begins_with("bot:") or not lives() or WorldTheme.kind_of(Feed.office()) == "school":
		return ""
	var now := Feed.now()
	var p := plan()
	var times := p.practised_today(id, now)
	var said := Hebrew.say("no practice yet today")
	if times == 1:
		said = Hebrew.say("practised once today")
	elif times > 1:
		said = Hebrew.say("practised %d times today") % times
	return Hebrew.say("Sharpness %s · %s") % [dots_text(p.dots(id, now)), said]


## The skill of the AI that plays for a person in a padel game (PadelSim.mk_ai): `base`, and +BONUS_A_DOT for each dot
## of the person's sharpness at `at_unix` in a friendly game (`bet` 0) of the padel club when it lives; `base` in a game
## for coins, in the office, in the other worlds and for bots. Both screens of a game pass the same time (the
## challenge's own), so both have the same.
static func ai_skill(base: float, id: String, bet: int, at_unix: float) -> float:
	if bet > 0 or id.is_empty() or not lives() or WorldTheme.kind_of(Feed.office()) != "padel":
		return base
	return minf(1.0, base * (1.0 + BONUS_A_DOT * plan().dots(id, at_unix)))
