extends SceneTree
## Writes the demo padel club's feed (res://demo/padel_feed.json) from the demo office's: a padel world
## (office.world.theme padel, the theme's layout), eight friends with stats and their activity, and world matches as
## spec/docs/matches.md sends them, with stand-in timelines (tools/padel_stand_in.gd): a Play now match on, this
## morning's practice against the bots and last Saturday's weekly match played (the newest one's best points replay),
## and the next weekly match. Until servers send world matches, this is how the club's matches can be seen. The rest
## is a club's as a sport world's server sends it (_club): the sport levels and rules, the shop's things for a padel
## club, and the club's own news, with the weekly match's line among them (_news_of); a friend plays as themselves (no
## avatar name of their own).
##   Godot --headless --path client --script res://tools/make_padel_demo.gd

const StandIn := preload("res://tools/padel_stand_in.gd")
const OUT := "res://demo/padel_feed.json"

const FRIENDS := [
	["alice", "Alice", "default:bot-mint", "#3ddc84", [74, 70, 68, 76]],
	["bob", "Bob", "default:bot-blue", "#4a6cff", [61, 58, 72, 55]],
	["carol", "Carol", "default:bot-gold", "#ffd23d", [69, 75, 63, 71]],
	["drew", "Drew", "default:bot-coral", "#ff7a59", [52, 49, 60, 47]],
	["eli", "Eli", "default:bot-sky", "#4cc9f0", [66, 64, 59, 70]],
	["fay", "Fay", "default:bot-violet", "#9b5cff", [58, 66, 51, 62]],
	["gil", "Gil", "default:bot-blue", "#2e6fd8", [47, 44, 55, 40]],
	["hana", "Hana", "default:bot-coral", "#e5484d", [71, 69, 74, 66]],
]
## Each friend's real activity (spec/docs/activity.md, "In the feed"), in FRIENDS' order: minutes today, minutes this
## week, active days this week, the streak's days and weeks.
const ACTIVITY := [[42, 196, 5, 5, 2], [25, 140, 4, 2, 1], [58, 230, 6, 6, 3], [0, 65, 2, 0, 0], [36, 175, 4, 3, 1],
	[19, 120, 3, 1, 1], [0, 30, 1, 0, 0], [47, 210, 5, 4, 2]]

## The sport levels (server/rules/sport.yaml), [xp, name].
const LEVELS := [[0, "Rookie"], [150, "Amateur"], [500, "Regular"], [1200, "Semi-pro"], [2500, "Pro"], [4500, "Star"],
	[8000, "Legend"]]
## The sport rules' values (server/rules/sport.yaml), as the feed sends them (office.rules.sport).
const SPORT := {"per_minute": 1, "daily_cap_minutes": 90, "percent": {"health_connect": 100, "photo": 70, "peer": 70},
	"active_day_minutes": 20, "weekly": {"days": 4, "xp": 50}, "monthly": {"xp": 150, "min_gain_minutes": 60}, "pay_days": 7}
## What the club has (the soccer club's demo has the same, without focus rooms and smacking in its list): no focus
## rooms, no smacking, and no Ask why (a sport world has it off: the server's answers speak of work).
const FEATURES := {"shop": true, "collectibles": true, "matches": true, "focus_rooms": false, "smack": false, "hello": true,
	"claps": true, "replies": true, "whats_new": true, "ask_why": false}
## The shop's tabs whose things are the office's only (server/catalog/default.yaml: desks and their things, chairs,
## smackers); its upgrades are the office's too.
const OFFICE_TABS := ["desk", "furniture", "smack"]
## The club's own news (an admin's, config whats_new).
const NEWS := [
	{"id": "n-1", "at": "2030-01-06T12:00:00Z", "kind": "new", "title": "Court 2 takes challenges",
		"body": "Tap court 2 and challenge a friend: a friendly game, or 20 coins each and the loser buys the coffee."},
	{"id": "n-2", "at": "2030-01-05T09:00:00Z", "kind": "new", "title": "Saturday doubles",
		"body": "The weekly match is on Saturday at 10:00. The teams come out balanced."},
	{"id": "n-3", "at": "2030-01-04T18:00:00Z", "kind": "note", "title": "No phone tracker?",
		"body": "Post a photo of your game and a friend confirms it."},
]


func _init() -> void:
	var src := JSON.parse_string(FileAccess.get_file_as_string("res://demo/feed.json")) as Dictionary
	var f := src.duplicate(true)
	var now := "2030-01-07T10:00:00Z"
	f["generated_at"] = now
	var o: Dictionary = f["office"]
	o["id"] = "padel-friends"
	o["name"] = "Padel Friends"
	o["theme"] = {"sign_text": "PADEL FRIENDS", "accent": "#5ff5d2"}
	o["layout"] = {"ref": "default:padel_club"}
	o["world"] = {"theme": "padel", "max_players": 12, "players": FRIENDS.size(), "full": false, "activity": true,
		"teams": {"mode": "balance", "list": [{"id": "home", "name": "Home", "colour": "#d64541"},
			{"id": "away", "name": "Away", "colour": "#2e6fd8"}]},
		"bots": {"fill_to": 2, "level": "normal"}, "calendar": [{"day": "sat", "time": "10:00"}]}
	var people: Array = []
	var presence := {}
	var scores: Dictionary = f["scores"]
	var base_score: Dictionary = scores.get("alice", {})
	var stats := {}
	var activity := {}
	var i := 0
	for fr: Array in FRIENDS:
		var a: Array = ACTIVITY[i]
		activity[fr[0]] = {"today": {"date": "2030-01-07", "minutes": a[0], "counted": a[0], "active": a[0] >= 30, "xp": a[0]},
			"week": {"start": "2030-01-06", "minutes": a[1], "counted": a[1], "active_days": a[2], "goal_days": 4,
				"bonus": a[2] >= 4},
			"streak": {"days": a[3], "weeks": a[4]}}
		people.append({"id": fr[0], "kind": "human", "name": fr[1], "avatar": {"cast": fr[2], "colour": fr[3]}})
		presence[fr[0]] = {"state": "away" if i == 6 else "around", "since": "2030-01-07T09:00:00Z", "last_active_at": "2030-01-07T09:50:00Z"}
		var st: Array = fr[4]
		var s := {"stamina": st[0], "speed": st[1], "power": st[2], "form": st[3],
			"overall": int(round((st[0] + st[1] + st[2] + st[3]) / 4.0)), "streak": 2 + i % 3, "minutes": 420 + 37 * i,
			"active_days": 9 + i % 6, "as_of": "2030-01-07"}
		stats[fr[0]] = s
		var sc: Dictionary = base_score.duplicate(true)
		sc["xp"] = 120 + 31 * i
		sc["coins"] = 60 + 17 * i
		sc["history"] = []
		sc["stats"] = s
		scores[fr[0]] = sc
		i += 1
	for k: String in scores.keys():
		if not stats.has(k):
			scores.erase(k)
	f["people"] = people
	f["presence"] = presence
	f["activity"] = activity
	f["events"] = []
	f["waits"] = []
	f["rooms"] = []
	_club(f)
	var m: Dictionary = f["matches"]
	var bots := [
		{"id": "bot:pixel", "name": "Pixel", "cast": "default:bot-sky", "level": "normal",
			"stats": {"stamina": 52, "speed": 47, "power": 55, "form": 50, "overall": 51}},
		{"id": "bot:nova", "name": "Nova", "cast": "default:bot-gold", "level": "normal",
			"stats": {"stamina": 49, "speed": 53, "power": 50, "form": 48, "overall": 50}},
	]
	var rewards := {"play": {"xp": 5, "coins": 5}, "win": {"xp": 10, "coins": 10}, "draw": {"xp": 5, "coins": 5},
		"best": {"xp": 5, "coins": 10}, "per_day": 1}
	# the teams as the server's `balance` split them (overall 251 and 246): a match takes two of each team, the people
	# who played least lately first; the others sit on the bench. Eight people need no bots: bots only play a
	# practice, as the bots' team. The left player is the side's stronger smasher (power).
	var home := {"id": "home", "name": "Home", "colour": "#d64541", "people": ["alice", "drew", "bob", "eli"], "bots": []}
	var away := {"id": "away", "name": "Away", "colour": "#2e6fd8", "people": ["carol", "hana", "fay", "gil"], "bots": []}
	# last Saturday's weekly match
	var weekly := _match("m_weekly_0105", 33, "2030-01-05T10:00:00Z",
		_side(home, [["eli", "right"], ["bob", "left"]], ["alice", "drew"], stats),
		_side(away, [["fay", "right"], ["gil", "left"]], ["carol", "hana"], stats))
	weekly["best"] = _best(weekly)
	weekly["rewards"] = _rewards(weekly, rewards)
	# this morning's practice: Eli and Bob against a team of bots (practice pays nothing)
	var practice := _match("m_practice_0107", 21, "2030-01-07T08:30:00Z",
		_side(home, [["eli", "right"], ["bob", "left"]], [], stats),
		_bot_side([["bot:pixel", "right"], ["bot:nova", "left"]], bots))
	practice["kind"] = "practice"
	practice["best"] = _best(practice)
	# Play now, on for 40 s: the four who played least lately
	var live := _match("m_now_0107", 7, "2030-01-07T09:59:20Z",
		_side(home, [["drew", "right"], ["alice", "left"]], ["bob", "eli"], stats),
		_side(away, [["carol", "right"], ["hana", "left"]], ["fay", "gil"], stats))
	live["state"] = "live"
	live["kind"] = "now"
	for k in ["score", "sets", "winner", "best", "rewards"]:
		live.erase(k)
	var next := {"id": "m_weekly_0112", "kind": "weekly", "sport": "padel", "state": "scheduled", "at": "2030-01-12T10:00:00Z",
		"format": StandIn.FORMAT.duplicate(),
		"home": _side(home, [["eli", "right"], ["alice", "left"]], ["drew", "bob"], stats),
		"away": _side(away, [["carol", "right"], ["hana", "left"]], ["fay", "gil"], stats)}
	m["world"] = {"sport": "padel", "format": StandIn.FORMAT.duplicate(), "mode": "balance", "teams": [home, away],
		"bots": bots, "calendar": [{"day": "sat", "time": "10:00"}], "rewards": rewards,
		"next": next, "live": live, "played": [practice, weekly]}
	var news: Array = f["whats_new"]
	news.append(_news_of(weekly))
	news.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return String(a["at"]) > String(b["at"]))
	# one moment a line: the timelines stay short to read and to diff
	var tls := {}
	for mm: Dictionary in [live, practice, weekly]:
		var key := "@timeline:%s" % mm["id"]
		tls[key] = mm["timeline"]
		mm["timeline"] = key
	var text := JSON.stringify(f, "  ", false)
	for key: String in tls:
		var lines := PackedStringArray()
		for mo: Dictionary in tls[key]:
			lines.append(JSON.stringify(mo, "", false))
		text = text.replace(JSON.stringify(key), "[\n" + ",\n".join(lines) + "\n]")
		for mm: Dictionary in [live, practice, weekly]:
			if mm["timeline"] is String and mm["timeline"] == key:
				mm["timeline"] = tls[key]
	var fo := FileAccess.open(OUT, FileAccess.WRITE)
	fo.store_string(text + "\n")
	fo.close()
	print("padel demo -> %s: live %d moments (%.0f s, %s), practice %s, weekly %s" % [OUT, (live["timeline"] as Array).size(),
		float(live["duration"]), JSON.stringify(_sets_of(live)), JSON.stringify(practice["sets"]), JSON.stringify(weekly["sets"])])
	quit()


## A club's sections, as a sport world's server sends them: what the club has, the sport levels and each friend's
## level, the sport rules (active minutes pay; work events and the work gifts pay nothing), the shop's things for a
## padel club (no desks, chairs, smackers, office upgrades or the office's cards), no questions or unpaid lines about
## work in the scores, the club's news, and a lost match's coffee that ran out (only a review pays a debt, and a club
## has none: server/src/office.ts settleOwes).
## A server still sends the office's team numbers (team: velocity, the office level): the club's HUD shows none.
func _club(f: Dictionary) -> void:
	var o: Dictionary = f["office"]
	o["levels"] = LEVELS.map(func(l: Array) -> Dictionary: return {"xp": l[0], "name": l[1]})
	o["features"] = FEATURES.duplicate()
	var v: Dictionary = f["viewer"]
	v["can"] = (v["can"] as Array).filter(func(a: String) -> bool: return a != "ask_why")
	for id: String in f["scores"]:
		var sc: Dictionary = f["scores"][id]
		sc["level"] = _level(int(sc["xp"]))
		sc.erase("asks")   # questions come only where Ask why is on
		sc["not_paid"] = []
	var r: Dictionary = o["rules"]
	r["earn"] = []
	r["waits"]["clock"] = "wall"
	r["gifts"] = {"welcome": 0, "weekly": 0, "hello_max": r["gifts"]["hello_max"], "new_days": r["gifts"]["new_days"]}
	r["sport"] = SPORT.duplicate(true)
	var shop: Dictionary = f["shop"]
	shop["catalog"] = (shop["catalog"] as Array).filter(func(it: Dictionary) -> bool: return not String(it.get("tab", "")) in OFFICE_TABS)
	shop["upgrades"] = []
	var sold := {}
	for it: Dictionary in shop["catalog"]:
		sold[String(it["id"])] = true
	for id: String in shop["inventory"]:
		var inv: Dictionary = shop["inventory"][id]
		inv["owned"] = (inv.get("owned", []) as Array).filter(func(x: String) -> bool: return sold.has(x))
		inv["shown"] = (inv.get("shown", []) as Array).filter(func(x: String) -> bool: return sold.has(x))
		var worn: Dictionary = inv.get("worn", {})
		for slot: String in worn.keys():
			if not sold.has(String(worn[slot])):
				worn.erase(slot)
	if f.get("collectibles") is Dictionary:
		f["collectibles"]["cards"] = []   # every card is the office's (server/catalog/default.yaml)
	f["whats_new"] = NEWS.duplicate(true)
	for ow: Dictionary in (f["matches"] as Dictionary).get("owes", []):
		if String(ow.get("state", "")) == "paid":
			ow["state"] = "lapsed"
	((f["matches"] as Dictionary)["rules"] as Dictionary)["friendly"] = true   # a club's two people may play without a bet


## A level from XP on the sport levels: {n, name, progress to the next, next_xp} (the last level has no next).
static func _level(xp: int) -> Dictionary:
	var i := 0
	while i + 1 < LEVELS.size() and xp >= int(LEVELS[i + 1][0]):
		i += 1
	if i + 1 >= LEVELS.size():
		return {"n": i + 1, "name": LEVELS[i][1], "progress": 1.0}
	var lo := int(LEVELS[i][0])
	var hi := int(LEVELS[i + 1][0])
	return {"n": i + 1, "name": LEVELS[i][1], "progress": snappedf(float(xp - lo) / float(hi - lo), 0.01), "next_xp": hi}


## A side of a match from its team: the players (id, role, the stats the match uses) and who sits on the bench.
func _side(team: Dictionary, list: Array, bench: Array, stats: Dictionary) -> Dictionary:
	var players: Array = []
	for e: Array in list:
		var s: Dictionary = stats[String(e[0])]
		players.append({"id": e[0], "role": e[1], "stats": {"stamina": s["stamina"], "speed": s["speed"], "power": s["power"],
			"form": s["form"], "overall": s["overall"]}})
	return {"team": team["id"], "name": team["name"], "colour": team["colour"], "players": players, "bench": bench}


## A practice's other side: the bots' team.
func _bot_side(list: Array, bots: Array) -> Dictionary:
	var players: Array = []
	for e: Array in list:
		for b: Dictionary in bots:
			if b["id"] == e[0]:
				players.append({"id": b["id"], "bot": true, "name": b["name"], "cast": b["cast"], "level": b["level"],
					"role": e[1], "stats": b["stats"]})
	return {"team": "bots", "name": "Bots", "colour": "#7d8796", "players": players, "bench": [], "bots_only": true}


## A played match's line in What's new, as a server writes it (server/src/matches/world.ts, newsDoc): the winner first,
## each name isolated (U+2068 and U+2069).
static func _news_of(mt: Dictionary) -> Dictionary:
	var sides: Array = [mt["home"], mt["away"]]
	var games: Array = (mt["sets"][0] as Array).duplicate()
	if String(mt["away"]["team"]) == String(mt["winner"]):
		sides.reverse()
		games.reverse()
	var best := ""
	for fr: Array in FRIENDS:
		if fr[0] == mt["best"]:
			best = fr[1]
	return {"id": "match:" + String(mt["id"]), "at": mt["ends_at"], "kind": "match",
		"title": "\u2068%s\u2069 beat \u2068%s\u2069 %d–%d. Player of the match: \u2068%s\u2069" % [sides[0]["name"], sides[1]["name"],
			games[0], games[1], best]}


## The player of the match: the person who won the most points themselves, on the winning side when a person
## played there (bots are never it).
static func _best(mt: Dictionary) -> String:
	var win_side := "home" if String(mt["home"]["team"]) == String(mt["winner"]) else "away"
	var people_won := not bool(mt[win_side].get("bots_only", false))
	var won := {}
	for mo: Dictionary in mt["timeline"]:
		var by := String(mo.get("by", ""))
		if mo["kind"] == "point" and mo.get("how") != "error" and not by.begins_with("bot:") \
				and (not people_won or String(mo.get("side", "")) == win_side):
			won[by] = int(won.get(by, 0)) + 1
	var best := ""
	for id: String in won:
		if best.is_empty() or int(won[id]) > int(won[best]):
			best = id
	return best


## What each person got (spec/docs/matches.md, "Results and the feed"): XP, and all the coins it added (XP's too).
static func _rewards(mt: Dictionary, r: Dictionary) -> Dictionary:
	var out := {}
	for side in ["home", "away"]:
		for p: Dictionary in mt[side]["players"]:
			var xp := int(r["play"]["xp"])
			var coins := int(r["play"]["coins"])
			if String(mt[side]["team"]) == String(mt["winner"]):
				xp += int(r["win"]["xp"])
				coins += int(r["win"]["coins"])
			if String(p["id"]) == String(mt.get("best", "")):
				xp += int(r["best"]["xp"])
				coins += int(r["best"]["coins"])
			out[p["id"]] = {"xp": xp, "coins": coins + xp}
	return out


## A live match's sets so far (its timeline's last set moment's games), for the summary line.
static func _sets_of(mt: Dictionary) -> Array:
	var out: Array = []
	for mo: Dictionary in mt["timeline"]:
		if mo["kind"] == "set":
			out.append(mo["score"]["games"])
	return out


func _match(id: String, seed: int, at: String, home: Dictionary, away: Dictionary) -> Dictionary:
	var mt := StandIn.make_match(id, seed, at, home, away)
	mt["ends_at"] = _iso(ceilf(Time.get_unix_time_from_datetime_string(at.trim_suffix("Z")) + float(mt["duration"])))
	return mt


static func _iso(t: float) -> String:
	return Time.get_datetime_string_from_unix_time(int(t)) + "Z"
