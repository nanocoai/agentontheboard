class_name PadelGear
extends RefCounted
## Rackets in the padel game: what a racket from the office's shop changes in play, the club racket everyone has,
## and the loaners for a try-out. A shop item is a racket when it carries `play` (power and control out of 10, the
## edge in percent per lounge point); the office's catalog names it, its brand and its colours.

const RARITY_COLOURS := {"club": Color("a08b74"), "common": Color("8d96a0"), "rare": Color("3b82f6"),
	"epic": Color("a855f7"), "legendary": Color("f59e0b"), "unique": Color("f59e0b")}
## The racket every player has: no edge.
const CLUB := {"id": "club", "name": "Club racket", "price": 0, "rarity": "club", "brand": "",
	"play": {"power": 5, "control": 6, "edge": 0}, "colors": {"face": "#8a6a4a", "rim": "#e8d6bd"}}


## The rackets the office sells (shop items with play stats), best edge first.
static func catalog(items: Array) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for it: Variant in items:
		if typeof(it) == TYPE_DICTIONARY and typeof((it as Dictionary).get("play")) == TYPE_DICTIONARY:
			out.append(it)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return _edge(a) > _edge(b))
	return out


## The two loaners when nobody owns a racket: the left player gets the best edge, the right the best control of
## the rest (the reference game lends its legendary and its control racket). Empty when the office sells none.
static func loaners(rackets: Array) -> Array:
	if rackets.is_empty():
		return []
	var left: Dictionary = rackets[0]
	var right: Dictionary = left
	var best := -1
	for r: Dictionary in rackets:
		if r == left:
			continue
		var c := int((r.get("play", {}) as Dictionary).get("control", 0))
		if c > best:
			best = c
			right = r
	return [left, right]


## A player's gear: the owned racket with the best edge; else the loaner (marked loan); else the club racket.
static func build(owned: Array, rackets: Array, loaner: Dictionary = {}) -> Dictionary:
	var racket: Dictionary = {}
	for r: Dictionary in rackets:
		if owned.has(String(r.get("id", ""))) and (racket.is_empty() or _edge(r) > _edge(racket)):
			racket = r
	var loan := false
	if racket.is_empty() and not loaner.is_empty():
		racket = loaner
		loan = true
	if racket.is_empty():
		racket = CLUB
	var play: Dictionary = racket.get("play", {})
	var pow_ := int(play.get("power", 5))
	var ctl := int(play.get("control", 6))
	var rarity := "club" if String(racket.get("id", "")) == "club" else String(racket.get("rarity", "common"))
	var g := {
		"id": String(racket.get("id", "club")), "name": String(racket.get("name", "Club racket")),
		"brand": String(racket.get("brand", "")), "price": int(racket.get("price", 0)), "rarity": rarity,
		"item": String(racket.get("item", "")), "pow": pow_, "ctl": ctl, "edge": _edge(racket), "loan": loan,
		"reach": maxf(0.0, ctl - 6) * 2.5,
		"ctl_err": (ctl - 6) * 0.006 if ctl >= 8 else 0.0,
		"smash": 1.0 + (pow_ - 6) * 0.03 if pow_ >= 8 else 1.0,
		"spd": (pow_ - 6) * 0.01 if pow_ >= 8 else 0.0,
		"power": rarity == "legendary",
		"face": _colour(racket, "face", Color("8a6a4a")), "rim": _colour(racket, "rim", Color("e8d6bd")),
	}
	g["tier"] = tier(g)
	g["fx"] = effects_text(g)
	return g


static func tier(g: Dictionary) -> String:
	if g.get("rarity") == "club":
		return "CLUB"
	if g.get("power", false):
		return "LEGENDARY"
	var pro: bool = int(g.get("ctl", 0)) >= 8
	var carbon: bool = int(g.get("pow", 0)) >= 8
	return "PRO CARBON" if pro and carbon else "PRO" if pro else "CARBON" if carbon else "BASIC"


## What the racket does, in the reference game's words.
static func effects_text(g: Dictionary) -> String:
	var parts: PackedStringArray = []
	if g.get("power", false):
		parts.append(Hebrew.say("POWER SHOT 1×/point"))
	if float(g.get("reach", 0.0)) > 0.0:
		parts.append(Hebrew.say("sweet spot +%s px") % _num(float(g.reach)))
	if float(g.get("smash", 1.0)) > 1.0:
		parts.append(Hebrew.say("smash +%d%%") % roundi((float(g.smash) - 1.0) * 100.0))
	if float(g.get("spd", 0.0)) > 0.0:
		parts.append(Hebrew.say("speed +%d%%") % roundi(float(g.spd) * 100.0))
	if not parts.is_empty():
		return " · ".join(parts)
	return WorldWords.of("no edge: buy a racket in the office shop") if g.get("rarity") == "club" else Hebrew.say("normal play")


## The shop's stat line for a racket.
static func stats_line(item: Dictionary) -> String:
	var p: Dictionary = item.get("play", {})
	return "⚡ Power %d/10 · 🎯 Control %d/10 · 🏆 +%d%% to win each point" % [int(p.get("power", 0)), int(p.get("control", 0)), int(p.get("edge", 0))]


static func rarity_colour(r: String) -> Color:
	return RARITY_COLOURS.get(r, RARITY_COLOURS.common)


static func _edge(r: Dictionary) -> int:
	return int((r.get("play", {}) as Dictionary).get("edge", 0))


static func _colour(r: Dictionary, k: String, d: Color) -> Color:
	var s := String((r.get("colors", {}) as Dictionary).get(k, ""))
	return Color.from_string(s, d) if not s.is_empty() else d


static func _num(f: float) -> String:
	return str(int(f)) if is_equal_approx(f, roundf(f)) else "%.1f" % f
