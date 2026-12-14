class_name SoccerTimeline
extends RefCounted
## A soccer match as the server sends it: a match of the feed's matches.world (spec/docs/matches.md, contract 5 in
## docs/worlds.md), with its two sides, their players and the timeline of key moments. The score at any time is the
## goals of the moments shown by then, as the contract says; nothing here decides anything. The shirt numbers and the
## keepers' colours are the shop's match kit's (MatchKit, spec/docs/packs.md "Worn in a match"), from the feed's shop
## section: what each person wears, and the catalogue.
##
## Pitch points stay as the contract sends them: 0 to 1 both ways, x along the pitch (0 is the left goal line), y
## across (0 is the far touchline, 1 the near one). SoccerPlan turns them into metres.

const KINDS := ["kickoff", "pass", "dribble", "tackle", "shot", "save", "goal", "half_time", "end"]
const NONE := Vector2(-1.0, -1.0)
const SIGN_LETTERS := 5           ## a team's name up to this long is on the score sign in full (sign_name)


class Player:
	var id := ""
	var name := ""
	var number := 0               ## the shirt's (MatchKit.numbers: their own shirt's, 1 in goal, else the next free)
	var bot := false
	var cast := ""
	var role := "mid"             ## gk, def, mid or fwd
	var spot := NONE              ## the kickoff spot, for a side that attacks toward x = 1
	var stats: Dictionary = {}
	var team := 0                 ## 0 home, 1 away
	var index := 0


class Team:
	var id := ""                  ## the world's team id (a, b, or bots)
	var name := ""
	var short := ""               ## on the score sign (SoccerHud): sign_name
	var colour := Color.WHITE
	var keeper_colour := Color.WHITE   ## the keeper's shirt (MatchKit.keeper_colours: the two keepers differ)
	var players: Array[Player] = []
	var lineup: Array[Dictionary] = [] ## the feed's players in its order ({id, role, bot, …}), for MatchKit.numbers
	var bench: PackedStringArray = []


class Moment:
	var index := -1               ## its place in the feed's timeline (a commentary line names it: SoccerCaptions)
	var t := 0.0
	var minute := -1
	var kind := ""
	var side := -1                ## 0 home, 1 away, -1 none (half time, the end)
	var by := ""
	var to := ""
	var from := ""
	var past := ""
	var assist := ""
	var at := NONE
	var end := NONE
	var result := ""
	var score := PackedInt32Array()


var id := ""
var kind := "weekly"
var state := "done"
var starts_at := 0.0             ## unix seconds, on the server's clock
var duration := 0.0
var engine := 0
var seed_value := 0
var size := 5
var teams: Array[Team] = []
var moments: Array[Moment] = []
var final_score := PackedInt32Array([0, 0])
var winner := -1                 ## 0 home, 1 away, -1 a draw (or not done)
var best := ""                   ## the player of the match: the server's (a done match's `best`), else ""
var half_s := 0.0                ## the half_time moment's t
var second_kickoff := 0.0        ## the second half's kickoff
var worn: Dictionary = {}        ## person id -> what they wear in the world (slot -> item id: the feed's shop inventory)
var catalog: Dictionary = {}     ## item id -> the shop's catalogue entry
var _players: Dictionary = {}


## Reads a match. `people`: the feed's people by id (names for the players who are people), optional. `shop`: the
## feed's shop section (its catalogue, and what each person wears), for the shirt numbers and the players' own gear.
static func from_dict(d: Dictionary, people := {}, shop := {}) -> SoccerTimeline:
	var tl := SoccerTimeline.new()
	tl.catalog = OfficeItems.catalog(shop)
	var inv: Dictionary = shop.get("inventory", {}) if shop.get("inventory") is Dictionary else {}
	for pid: String in inv:
		var w: Variant = (inv[pid] as Dictionary).get("worn", {}) if inv[pid] is Dictionary else {}
		if w is Dictionary and not (w as Dictionary).is_empty():
			tl.worn[pid] = w
	tl.id = String(d.get("id", ""))
	tl.kind = String(d.get("kind", "weekly"))
	tl.state = String(d.get("state", "done"))
	tl.starts_at = start_of(d)
	tl.engine = int(d.get("engine", 0))
	tl.seed_value = int(d.get("seed", 0))
	var fmt: Dictionary = d.get("format", {}) if d.get("format") is Dictionary else {}
	for side: String in ["home", "away"]:
		var s: Dictionary = d.get(side, {}) if d.get(side) is Dictionary else {}
		var team := Team.new()
		team.id = String(s.get("team", side))
		team.name = String(s.get("name", "Home" if side == "home" else "Away"))
		team.short = sign_name(team.name)
		team.colour = Color.from_string(String(s.get("colour", "")), Color("#e5484d") if side == "home" else Color("#3e7bfa"))
		for b: Variant in s.get("bench", []):
			team.bench.append(String(b))
		var sent: Array[Dictionary] = []
		var list: Array = s.get("players", []) if s.get("players") is Array else []
		for raw: Variant in list:
			if not raw is Dictionary:
				continue
			var pd: Dictionary = raw
			var p := Player.new()
			p.id = String(pd.get("id", ""))
			if p.id.is_empty() or tl._players.has(p.id):
				continue
			p.bot = bool(pd.get("bot", p.id.begins_with("bot:")))
			var person: Dictionary = people.get(p.id, {}) if people.get(p.id) is Dictionary else {}
			p.name = String(pd.get("name", person.get("name", p.id.trim_prefix("bot:").capitalize())))
			p.cast = String(pd.get("cast", ""))
			p.role = String(pd.get("role", "mid"))
			if not p.role in ["gk", "def", "mid", "fwd"]:
				p.role = "mid"
			var sp: Variant = pd.get("spot")
			if sp is Array and (sp as Array).size() == 2:
				p.spot = Vector2(float(sp[0]), float(sp[1]))
			p.stats = pd.get("stats", {}) if pd.get("stats") is Dictionary else {}
			p.team = tl.teams.size()
			team.players.append(p)
			tl._players[p.id] = p
			sent.append(pd)
		_order(team)
		# the shirt numbers, as the shop's match kit gives them: the feed's players in its order, with the keeper this
		# reading settled on (the first player when the feed names none)
		for pd: Dictionary in sent:
			var p: Player = tl._players[String(pd["id"])]
			var q := pd.duplicate()
			q["role"] = p.role
			q["bot"] = p.bot
			team.lineup.append(q)
		var nums := MatchKit.numbers(team.lineup, tl.worn, tl.catalog)
		for p in team.players:
			p.number = int(nums.get(p.id, 0))
		tl.teams.append(team)
	tl.size = clampi(int(fmt.get("team_size", maxi(tl.teams[0].players.size(), tl.teams[1].players.size()))), 1, 11)
	# the keepers' shirts: two different colours, each far from both sides' (MatchKit, as their shirts are made)
	var kc := MatchKit.keeper_colours(tl.teams[0].colour, tl.teams[1].colour)
	tl.teams[0].keeper_colour = kc[0]
	tl.teams[1].keeper_colour = kc[1]
	var raw_moments: Array = d.get("timeline", []) if d.get("timeline") is Array else []
	var read: Array[Moment] = []
	for i in raw_moments.size():
		var raw: Variant = raw_moments[i]
		if raw is Dictionary and String((raw as Dictionary).get("kind", "")) in KINDS:
			read.append(_moment(raw))
			read[-1].index = i
	# t never goes down in the contract; a stable sort keeps the server's order for equal times anyway
	var order: Array = range(read.size())
	order.sort_custom(func(a: int, b: int) -> bool: return read[a].t < read[b].t or (read[a].t == read[b].t and a < b))
	for i: int in order:
		tl.moments.append(read[i])
	tl.duration = float(d.get("duration", 0.0))
	for m in tl.moments:
		if m.kind == "half_time" and tl.half_s <= 0.0:
			tl.half_s = m.t
		if m.kind == "kickoff" and tl.half_s > 0.0 and m.t >= tl.half_s and tl.second_kickoff <= 0.0:
			tl.second_kickoff = m.t
	if not tl.moments.is_empty():
		tl.duration = maxf(tl.duration, tl.moments[-1].t)
	if tl.half_s <= 0.0:
		tl.half_s = tl.duration * 0.5
	if tl.second_kickoff <= 0.0:
		tl.second_kickoff = tl.half_s
	tl.final_score = tl.score_at(INF)
	var sc: Variant = d.get("score")
	if tl.state == "done" and sc is Array and (sc as Array).size() == 2:
		tl.final_score = PackedInt32Array([int(sc[0]), int(sc[1])])
	var w := String(d.get("winner", ""))
	tl.winner = 0 if w == tl.teams[0].id else (1 if w == tl.teams[1].id else -1)
	if w.is_empty() and not bool(d.get("draw", false)) and tl.final_score[0] != tl.final_score[1]:
		tl.winner = 0 if tl.final_score[0] > tl.final_score[1] else 1
	# the server's player of the match only (sent once the match is done); this app does not guess one
	tl.best = String(d.get("best", ""))
	if not tl._players.has(tl.best):
		tl.best = ""
	return tl


## When a match starts (its `at`), in unix seconds on the server's clock.
static func start_of(d: Dictionary) -> float:
	var v: Variant = d.get("at", 0.0)
	if v is String:
		return Time.get_unix_time_from_datetime_string(String(v).trim_suffix("Z")) if not String(v).is_empty() else 0.0
	return float(v) if (v is float or v is int) else 0.0


static func _moment(d: Dictionary) -> Moment:
	var m := Moment.new()
	m.t = maxf(0.0, float(d.get("t", 0.0)))
	m.minute = int(d.get("minute", -1))
	m.kind = String(d.get("kind", ""))
	var side := String(d.get("side", ""))
	m.side = 0 if side == "home" else (1 if side == "away" else -1)
	m.by = String(d.get("by", ""))
	m.to = String(d.get("to", ""))
	m.from = String(d.get("from", ""))
	m.past = String(d.get("past", ""))
	m.assist = String(d.get("assist", ""))
	m.at = _point(d.get("at"))
	m.end = _point(d.get("end"))
	m.result = String(d.get("result", ""))
	var sc: Variant = d.get("score")
	if sc is Array and (sc as Array).size() == 2:
		m.score = PackedInt32Array([int(sc[0]), int(sc[1])])
	return m


static func _point(v: Variant) -> Vector2:
	if v is Array and (v as Array).size() == 2:
		return Vector2(clampf(float(v[0]), 0.0, 1.0), clampf(float(v[1]), 0.0, 1.0))
	return NONE


## A team's name as the score sign shows it: in full up to five letters ("Reds": REDS), else the first letters of its
## words ("North End": NE), or the first three of a single word ("Millbrook": MIL).
static func sign_name(team_name: String) -> String:
	var n := team_name.strip_edges().to_upper()
	if n.length() <= SIGN_LETTERS:
		return n
	var words := n.split(" ", false)
	if words.size() < 2:
		return n.left(3)
	var out := ""
	for w in words:
		out += w.left(1)
	return out.left(SIGN_LETTERS)


## The keeper first, then the line-up by role (defenders, midfield, forwards), keeping the server's order inside each.
static func _order(team: Team) -> void:
	var rank := {"gk": 0, "def": 1, "mid": 2, "fwd": 3}
	var keyed: Array = []
	for i in team.players.size():
		keyed.append([int(rank.get(team.players[i].role, 2)), i, team.players[i]])
	if not keyed.is_empty() and keyed.filter(func(k: Array) -> bool: return int(k[0]) == 0).is_empty():
		keyed[0][0] = 0   # nobody keeps goal: the first player does
		(keyed[0][2] as Player).role = "gk"
	keyed.sort_custom(func(a: Array, b: Array) -> bool: return int(a[0]) < int(b[0]) or (int(a[0]) == int(b[0]) and int(a[1]) < int(b[1])))
	team.players.clear()
	for k: Array in keyed:
		var p: Player = k[2]
		p.index = team.players.size()
		team.players.append(p)


## The side a player is on (0 home, 1 away), -1 for nobody.
func team_of(player_id: String) -> int:
	var p: Player = _players.get(player_id)
	return p.team if p != null else -1


## What a person wears in the world (slot -> item id; empty for a bot or anyone without the shop's things).
func worn_of(player_id: String) -> Dictionary:
	return worn.get(player_id, {})


func player(player_id: String) -> Player:
	return _players.get(player_id)


func has_player(player_id: String) -> bool:
	return _players.has(player_id)


func all_players() -> Array[Player]:
	var out: Array[Player] = []
	for team in teams:
		out.append_array(team.players)
	return out


## The score after the moments shown by time t (a moment shows at its t, never earlier).
func score_at(t: float) -> PackedInt32Array:
	var sc := PackedInt32Array([0, 0])
	for m in moments:
		if m.t > t:
			break
		if m.kind == "goal" and m.side >= 0:
			sc[m.side] += 1
		if m.score.size() == 2 and m.kind in ["goal", "half_time", "end"]:
			sc = m.score.duplicate()   # the server's count wins (the same, when the timeline is whole)
	return sc


## The goal moments up to time t, oldest first.
func goals(until := INF) -> Array[Moment]:
	var out: Array[Moment] = []
	for m in moments:
		if m.t > until:
			break
		if m.kind == "goal":
			out.append(m)
	return out


## What each side did by time t: shots, on target, saves, goals, passes, tackles, and its share of the play (0..1).
func stats_at(t: float) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for i in 2:
		out.append({"shots": 0, "on_target": 0, "saves": 0, "goals": 0, "passes": 0, "tackles": 0, "play": 0.5})
	var play := [0.0, 0.0]
	for i in moments.size():
		var m := moments[i]
		if m.t > t:
			break
		if m.side < 0:
			continue
		var s: Dictionary = out[m.side]
		match m.kind:
			"shot":
				s.shots += 1
				if m.result in ["goal", "save"]:
					s.on_target += 1
			"save":
				s.saves += 1
			"goal":
				s.goals += 1
			"pass", "kickoff":
				s.passes += 1
			"tackle":
				s.tackles += 1
		if m.kind in ["kickoff", "pass", "dribble", "tackle", "shot", "save"]:
			var t_next := moments[i + 1].t if i + 1 < moments.size() else m.t
			play[m.side] += clampf(minf(t_next, t) - m.t, 0.0, 30.0)
	var total := float(play[0]) + float(play[1])
	if total > 0.0:
		for i in 2:
			out[i].play = float(play[i]) / total
	return out


## "pre" before the kickoff, "first", "half_time", "second", "end".
func phase_at(t: float) -> String:
	if moments.is_empty() or t < moments[0].t:
		return "pre"
	var seen_half := false
	for m in moments:
		if m.t > t:
			break
		if m.kind == "half_time":
			seen_half = true
		if m.kind == "end":
			return "end"
	if not seen_half:
		return "first"
	return "half_time" if t < second_kickoff else "second"


## The match clock at time t, 0 to 90: the moments' minutes, running on between them.
func minute_at(t: float) -> int:
	var last: Moment = null
	var nxt: Moment = null
	for m in moments:
		if m.t <= t:
			last = m
		else:
			nxt = m
			break
	if last == null:
		return 0
	if last.kind in ["half_time", "end"] or nxt == null or nxt.minute < 0 or last.minute < 0:
		return maxi(0, last.minute)
	var k := clampf((t - last.t) / maxf(0.01, nxt.t - last.t), 0.0, 1.0)
	return int(floor(lerpf(float(last.minute), float(nxt.minute), k)))


## The next time worth skipping to after t: a little before a goal's shot, the half time, the second kickoff, the end.
func next_highlight(t: float) -> float:
	for m in moments:
		var at := -1.0
		match m.kind:
			"shot":
				if m.result == "goal":
					at = m.t - 4.0
			"half_time", "end":
				at = m.t - 1.0
			"kickoff":
				at = m.t - 2.0 if m.t > 1.0 else -1.0
		if at > t + 0.5:
			return at
	return duration + 8.0
