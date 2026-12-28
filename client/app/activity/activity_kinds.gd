class_name ActivityKinds
extends RefCounted
## The kinds of activity a world knows (spec/docs/activity.md, Sending days), their names in the app, and the kind of
## a Health Connect exercise session (its own words, ExerciseSessionRecord's EXERCISE_TYPE_INT_TO_STRING_MAP).

## The server's kinds, in the order the proof form lists them. Any other word is kept as "other".
const KINDS := ["soccer", "padel", "tennis", "squash", "badminton", "basketball", "volleyball", "running", "walking",
	"hiking", "cycling", "swimming", "rowing", "strength", "yoga", "pilates", "dancing", "martial_arts", "climbing",
	"skiing", "other"]

const NAMES := {"soccer": "Soccer", "padel": "Padel", "tennis": "Tennis", "squash": "Squash",
	"badminton": "Badminton", "basketball": "Basketball", "volleyball": "Volleyball", "running": "Running",
	"walking": "Walking", "hiking": "Hiking", "cycling": "Cycling", "swimming": "Swimming", "rowing": "Rowing",
	"strength": "Strength", "yoga": "Yoga", "pilates": "Pilates", "dancing": "Dancing",
	"martial_arts": "Martial arts", "climbing": "Climbing", "skiing": "Skiing", "other": "Other"}

const ICONS := {"soccer": "⚽", "padel": "🎾", "tennis": "🎾", "squash": "🎾", "badminton": "🏸",
	"basketball": "🏀", "volleyball": "🏐", "running": "🏃", "walking": "🚶", "hiking": "🥾", "cycling": "🚴",
	"swimming": "🏊", "rowing": "🚣", "strength": "🏋️", "yoga": "🧘", "pilates": "🧘", "dancing": "💃",
	"martial_arts": "🥋", "climbing": "🧗", "skiing": "⛷️", "other": "⏱️"}

## Health Connect's words that are one of the server's kinds under another name. The server's own words map to
## themselves; anything else is "other".
const FROM_HEALTH_CONNECT := {"running_treadmill": "running", "biking": "cycling", "biking_stationary": "cycling",
	"swimming_pool": "swimming", "swimming_open_water": "swimming", "rowing_machine": "rowing",
	"strength_training": "strength", "weightlifting": "strength", "calisthenics": "strength",
	"boxing": "martial_arts", "rock_climbing": "climbing", "snowboarding": "skiing", "wheelchair": "walking"}


## The world's kind for a Health Connect session's kind.
static func from_health_connect(word: String) -> String:
	var w := word.strip_edges().to_lower()
	if FROM_HEALTH_CONNECT.has(w):
		return String(FROM_HEALTH_CONNECT[w])
	return w if w in KINDS else "other"


## A kind as the app shows it: "🏃 Running". Unknown words show as Other.
static func label(kind: String, icon := true) -> String:
	var k := kind if NAMES.has(kind) else "other"
	var title := Hebrew.say(NAMES[k])
	return ("%s %s" % [ICONS[k], title]) if icon else title


## The example in the proof form's note, for a kind: not every sport is played in sets.
static func note_example(kind: String) -> String:
	match kind:
		"soccer":
			return Hebrew.say("Five-a-side with Sam")
		"padel", "tennis":
			return Hebrew.say("Two sets with Sam")
	return Hebrew.say("Together with Sam")


## The kinds a world offers first in the proof form: its own sport, then the rest.
static func for_theme(theme: String) -> Array:
	var out := KINDS.duplicate()
	if theme in out:
		out.erase(theme)
		out.push_front(theme)
	return out
