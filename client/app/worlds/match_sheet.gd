class_name MatchSheet
extends Sheet
## A club's match, behind the match card of its HUD (WorldHud.match_card), and the same one as there
## (WorldHud._match_says): the one being played, with its score and its clock, which change as its moments come
## (LiveScore); some minutes after its end the result and what it brought; else the next one; else the last. With it, the
## two teams with all their players, how a match goes in plain words, and the viewer's own player (stamina, speed, power
## and form, which real activity builds: spec/docs/matches.md). At its foot, what one can do now: watch a match (the
## soccer club's watch, or the padel club's match court), or play: a practice match against bots in soccer (the server's
## action practice), a game on court 2 in padel. A refused practice says why in a red line over the buttons, which stays
## until the next press: a toast goes after some seconds.

const SKILLS := ["stamina", "speed", "power", "form"]
const TITLES := {"live": "The match is on", "next": "The next match", "last": "The last match"}   ## over: the sport's word
const ENDS_MS := 12000   ## so long a new practice waits for the server to end the last match (2 to 7 s after its clock)
const HOW := {"live": "Both teams play by themselves. Come and watch.",
	"next": "Both teams play by themselves at this time. Come and watch them live.",
	"last": "Both teams play by themselves, and everyone can watch."}

var _asked := false       ## a practice match was asked for: it opens when the feed brings it
var _refused := ""        ## why the last one asked for here was refused, until the next press or the next match
var _state := ""          ## what the panel shows now (WorldHud._match_says: state), "" with no match
var _score: Label         ## between the teams
var _moment: Timer        ## the panel's next change that no feed tells: the live match's next moment (LiveScore)


func _init() -> void:
	place = Place.CENTER
	phone_style = PhoneStyle.FULL
	width = 600.0
	watch = PackedStringArray(["matches", "people", "office", "viewer"])


func _ready() -> void:
	_moment = LiveScore.timer(self, _look)
	super()


func build() -> void:
	var says := _says()
	_state = String(says.get("state", ""))
	if _state == "live":
		_refused = ""   # nobody can ask now, and after this match the answer may be another one
	_show_now(says)
	if says.is_empty():
		body.add_child(Sheet.none("No match is planned yet."))
	else:
		var m: Dictionary = says["match"]
		var me := OfficeActions.me()
		_teams(m, me)
		_score.text = _score_now(says)
		_score.add_theme_color_override("font_color", Color.WHITE if _score.text != Hebrew.pick("v", "מול") else Ui.MUTED)
		if _state == "over" and not String(says["note"]).is_empty():
			var got := Ui.label(String(says["note"]), "Heading", true)
			got.name = "Got"
			body.add_child(got)
		else:
			var how := Ui.label(String(HOW.get(_state, HOW["last"])), "", true)
			how.name = "How"
			body.add_child(how)
		_player(m, me)
		var last := WorldFeed.last_team_match()
		if _state in ["live", "next"] and not last.is_empty():
			_last(last)
	_foot()
	if _asked and _state == "live":
		_asked = false
		_watch.call_deferred(says["match"])


func _says() -> Dictionary:
	return (hud as WorldHud)._match_says(true) if hud is WorldHud else {}


## A moment of the live match came: its score and its clock change and the panel stays; at its end it is built again.
func _look() -> void:
	var says := _says()
	if String(says.get("state", "")) != _state or _score == null or not is_instance_valid(_score):
		rebuild()
		return
	_show_now(says)
	_score.text = _score_now(says)


## The panel's titles, and when to look again.
func _show_now(says: Dictionary) -> void:
	var club := hud as WorldHud
	var icon := club.sport_word("icon") if club != null else "🏅"
	var sub := ""
	if _state == "live":
		var clock := String(says["end"])
		sub = Hebrew.say("🔴 Live now") + (" · " + clock if not clock.is_empty() else "")
	elif not says.is_empty():
		sub = WorldFeed.when(says["match"])
	set_titles("%s  %s" % [icon, club.sport_word("over") if _state == "over" else Hebrew.say(TITLES.get(_state, TITLES["next"]))], sub)
	LiveScore.wait_for(_moment, float(says.get("next", 0.0)))


## The score between the teams: a live match's so far (in padel each set's games), a played one's result; "v" before it.
func _score_now(says: Dictionary) -> String:
	var score := String(LiveScore.of(says["match"]).get("text", "")) if _state == "live" else String(says["score"])
	return score if not score.is_empty() else Hebrew.pick("v", "מול")


## The two teams side by side, with the score's place between them.
func _teams(m: Dictionary, me: String) -> void:
	var sides := WorldFeed.sides_of(m)
	var row := Ui.hbox(10)
	row.name = "Teams"
	row.add_child(_team(sides[0], me))
	_score = Ui.label("", "Title")
	_score.name = "Score"
	_score.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(_score)
	row.add_child(_team(sides[1], me))
	body.add_child(row)


## A team: its name and colour, its players (the viewer's own line marked, a bot's with 🤖), and who waits on the bench.
func _team(side: Dictionary, me: String) -> Control:
	var v := Ui.vbox(6)
	var top := Ui.hbox(8)
	var dot := ColorRect.new()
	dot.custom_minimum_size = Vector2(12, 12)
	dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	dot.material = WorldHud._round_dot()
	dot.color = side["colour"]
	dot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top.add_child(dot)
	top.add_child(_cut(Ui.label(String(side["name"]), "Heading")))
	v.add_child(top)
	for p: Dictionary in side["players"]:
		v.add_child(_line(p, me))
	if (side["players"] as Array).is_empty():
		v.add_child(Sheet.none("Nobody yet."))
	var bench: PackedStringArray = side["bench"]
	if not bench.is_empty():
		var names := PackedStringArray()
		for id in bench:
			names.append(Hebrew.say("you") if id == me else WorldWords.name_in(Words.name_of(id)))
		v.add_child(Ui.label(WorldWords.sentence(Hebrew.say("On the bench: ") + ", ".join(names)), "Small", true))
	var box := Ui.panel("Tile", v)
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.custom_minimum_size.x = 60
	return box


func _line(p: Dictionary, me: String) -> Control:
	var you := String(p["id"]) == me and not me.is_empty()
	var bot := bool(p.get("bot", false))
	var h := Ui.hbox(8)
	var name := String(p["name"])
	h.add_child(HexBadge.make(Color("33405f") if bot else Ui.colour_of(Feed.person(String(p["id"]))), "🤖" if bot else name.left(1), 24))
	var l := _cut(Ui.label(WorldWords.sentence(Hebrew.say("%s (you)") % WorldWords.name_in(name)) if you else name, "Heading"))
	l.add_theme_font_size_override("font_size", 14)
	l.add_theme_color_override("font_color", Ui.MINT if you else (Ui.MUTED if bot else Ui.TEXT))
	h.add_child(l)
	if you:
		h.name = "You"
	return h


## A label that takes the room there is, and ends in … where its text is longer.
static func _cut(l: Label) -> Label:
	l.clip_text = true
	l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return l


## The viewer's own player in this match, when they are in it: four numbers, and what makes them grow.
func _player(m: Dictionary, me: String) -> void:
	var s := {}
	for side: String in ["home", "away"]:
		var t: Variant = m.get(side)
		var players: Variant = (t as Dictionary).get("players") if t is Dictionary else null
		for p: Variant in players if players is Array else []:
			if p is Dictionary and String((p as Dictionary).get("id", "")) == me and not me.is_empty() and p.get("stats") is Dictionary:
				s = p["stats"]
	if s.is_empty():
		return
	body.add_child(Sheet.caption("Your player"))
	var row := Ui.hbox(8)
	row.name = "Skills"
	for k: String in SKILLS:
		var v := Ui.vbox(0)
		var n := Ui.label(str(int(s.get(k, 0))), "Heading")
		n.add_theme_font_size_override("font_size", 19)
		n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(n)
		var w := Ui.label(k, "Small")
		w.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(w)
		var tile := Ui.panel("Row", v)
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(tile)
	body.add_child(row)
	body.add_child(Ui.label("These grow with your real activity.", "Muted", true))


## The last match's result in one line, with its best player.
func _last(m: Dictionary) -> void:
	var sides := WorldFeed.sides_of(m)
	var score := WorldFeed.result(m)
	var says := "%s %s %s" % [WorldWords.name_in(String(sides[0]["name"])), score if not score.is_empty() else Hebrew.pick("v", "מול"),
		WorldWords.name_in(String(sides[1]["name"]))]
	for p: Dictionary in sides[0]["players"] + sides[1]["players"]:
		if String(p["id"]) == String(m.get("best", "")) and not String(p["name"]).is_empty():
			says += Hebrew.say(" · best player: %s") % WorldWords.name_in(String(p["name"]))
	body.add_child(Sheet.caption("The last match"))
	var l := Ui.label(WorldWords.sentence(says), "", true)
	l.name = "Last"
	body.add_child(l)


## What one can do now: play (the loud button, while no match is on, until it was refused: then why, and a quiet one to
## ask again), and watch (the loud one while one is).
func _foot() -> void:
	var live := _state == "live"
	if not _refused.is_empty():
		var why := Ui.label(_refused, "RedLabel", true)
		why.name = "Refused"
		footer.add_child(why)
	var row := HFlowContainer.new()   # two buttons under each other where the panel is narrow
	row.add_theme_constant_override("h_separation", 8)
	row.add_theme_constant_override("v_separation", 8)
	if WorldWords.sport() == "padel":
		if PadelOffice.enabled():
			row.add_child(_act("Play", "🎾  Play a game on court 2", "" if live else "Mint", func() -> void: hud.open_panel("padel")))
		if not ClubMatch.on_court(WorldFeed.world()).is_empty():
			row.add_child(_act("Watch", "🔴  Watch live" if live else "▶  Watch the best points", "Amber" if live else "", _to_court))
	else:
		if can_practise() and not live:
			var b := _act("Practice", "⚽  Play a practice match" if not _asked else "Getting the teams ready…",
				"Mint" if _refused.is_empty() else "", _practise)
			b.disabled = _asked
			b.tooltip_text = "Your team, with you in it, against bots: it starts now, and you watch it live"
			row.add_child(b)
		var m := SoccerWatch.find_match()
		if not m.is_empty():
			row.add_child(_act("Watch", "🔴  Watch live" if live else "▶  Watch the last match", "Amber" if live else "", func() -> void: _watch(m)))
	if row.get_child_count() > 0:
		footer.add_child(row)
	else:
		row.free()


## Whether the viewer may start a practice match here: a soccer club's player, in a world with a server (the demo
## plays none).
static func can_practise() -> bool:
	return WorldWords.sport() == "soccer" and OfficeActions.can("practice") and not OfficeActions.local


func _act(id: String, text: String, look: String, does: Callable) -> Button:
	var b := Ui.button(text, look, does)
	b.name = id
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.custom_minimum_size.y = 44
	return b


func _watch(m: Dictionary) -> void:
	if _closing or hud == null:
		return
	hud.soccer_requested.emit({"id": String(m.get("id", "")), "live": LiveScore.is_on(m)})


## "Play again" on the full-time card of a practice match (SoccerWatch): this panel opens and asks for the next one, with
## bots of the same level, so a refusal is said here too. While another match is on, the panel offers that one.
static func play_again(on_hud: Hud, level: String) -> void:
	on_hud.open_panel("match")
	var panel := on_hud._panel as MatchSheet
	if panel != null and panel._state != "live":
		panel._practise(level)


## The level of a practice match's bots: easy, normal or hard ("normal", which the server takes by itself, without one).
static func level_of(m: Dictionary) -> String:
	for side: String in ["home", "away"]:
		var t: Variant = m.get(side)
		if t is Dictionary and (t as Dictionary).get("bots_only") == true:
			for p: Variant in (t as Dictionary).get("players", []):
				if p is Dictionary and (p as Dictionary).get("level") is String:
					return (p as Dictionary)["level"]
	return "normal"


## A practice match: the server starts it at once, and the watch opens as the feed brings it (build). Refused: the panel
## says why (_foot). Right after a match it waits until the server has ended that one, and takes a new one.
func _practise(level := "normal") -> void:
	if _asked:
		return
	_asked = true
	_refused = ""
	rebuild()
	var until := Time.get_ticks_msec() + ENDS_MS
	while not WorldFeed.live_match().is_empty() and Time.get_ticks_msec() < until:
		await get_tree().process_frame
		if not is_inside_tree() or _closing:
			return
	var res: Dictionary = await OfficeActions.send("practice", {"level": level})
	if res.get("ok", false):
		FirstSteps.did("play")   # also when the feed was faster: then the watch has closed this panel
		return
	if not is_inside_tree() or _closing:
		return
	_asked = false
	_refused = WorldWords.sentence(WorldWords.of(String(res.get("message", "That did not work."))))
	Sfx.play("no")
	rebuild()


## The padel club's match court: the camera goes there (PadelClub), as by the Watch button on the match card.
func _to_court() -> void:
	var world := hud.office as PadelWorld
	close()
	if world != null and world.club != null:   # null until the club's floors are in
		world.club.watch()
