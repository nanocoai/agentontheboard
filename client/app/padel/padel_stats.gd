class_name PadelStats
extends RefCounted
## A player's stats (spec/docs/matches.md, "Player stats": stamina, speed, power and form, 1 to 99, from real
## activity) in the padel game people play themselves. Speed moves the player a little faster, power hits smashes
## harder, stamina keeps them fresh in long rallies, form makes fewer errors. Each change is small and has a hard
## limit (MAX), so the game stays about skill: a stat of 50 changes nothing, the best (99) helps by at most MAX and
## the lowest (1) costs at most MAX; stats that are missing or not numbers count as 50.

const MAX := 0.05          ## the most a stat changes its part of the game, either way (5 %)
const MID := 50.0
const TIRED_AFTER := 14    ## hits in a rally after which tiredness is full

const NEUTRAL := {"speed": 1.0, "power": 1.0, "errors": 1.0, "stamina": 0.0}


## How much a stat pulls, -1 (1) to +1 (99); 0 for 50 and for anything that is not a number.
static func pull(stats: Variant, key: String) -> float:
	if not (stats is Dictionary):
		return 0.0
	var v: Variant = (stats as Dictionary).get(key)
	if not (v is int or v is float) or is_nan(float(v)):
		return 0.0
	return clampf((float(v) - MID) / (99.0 - MID), -1.0, 1.0)


## The game's numbers for these stats: `speed` (times the run speed), `power` (times the smash's pace), `errors`
## (times the chance of a computer player's error) and `stamina` (-1 to +1, see tired()).
static func effects(stats: Variant) -> Dictionary:
	return {
		"speed": 1.0 + MAX * pull(stats, "speed"),
		"power": 1.0 + MAX * pull(stats, "power"),
		"errors": 1.0 - MAX * pull(stats, "form"),
		"stamina": pull(stats, "stamina"),
	}


## Run speed late in a long rally: up to MAX slower for the lowest stamina, never slower for 50 or more. The run
## speed already has the speed stat in it (effects().speed): together the two never slow a player by more than MAX,
## so a slow and tired player is MAX slower, not twice that.
static func tired(fx: Dictionary, hits: int) -> float:
	var s := clampf(float(fx.get("stamina", 0.0)), -1.0, 1.0)
	var k := clampf(float(hits) / TIRED_AFTER, 0.0, 1.0)
	var t := 1.0 - MAX * k * maxf(0.0, -s)
	var speed := clampf(float(fx.get("speed", 1.0)), 1.0 - MAX, 1.0 + MAX)
	return maxf(t, (1.0 - MAX) / speed)
