class_name WorldHud
extends Hud
## The HUD of a sport world (docs/worlds.md), in the office HUD's style and with its parts: the mark, the viewer's
## level and coins, the menu, the ticker, toasts, the panels (the shop, the board, cards, the menu) and Board, Shop and
## Clap. On top of them, the world's own:
##   the world's name under its mark ("Soccer club · 8 players"),
##   my activity: active minutes today and this week, and my streak of active days (WorldFeed.activity),
##   the match (_match_says): the one being played with its score and its clock, which change as its moments come
##   (LiveScore); after its end the result, and what it brought me; else the next one: when, and its two sides with
##   their players; and at the card's foot what a world adds there (add_match_action: the clubs' Watch buttons);
##   the camera's view button (and C): overview, broadcast, close views (WorldCamera),
##   for a person who is new here, the first steps (FirstSteps, first_steps), and how to look around (HintLine).
## A press on my activity opens it, one on the match card the match (MatchSheet). The lower bar is for real activity
## first (ClubBar: Add activity). The leaderboard is there from the start on a computer; a phone has a button for it.
## Every world uses it as it is (the soccer club and the padel club): what it reads comes from WorldFeed and from the
## world's camera, nothing from one sport.

const KINDS := {"soccer": "Soccer club", "padel": "Padel club"}
## Each sport's own words: its sign on the match card's short line, where a match being played is (when its score is not
## known), and a match's end.
const SPORTS := {"soccer": {"icon": "⚽", "on": "on the pitch", "over": "Full time"},
	"padel": {"icon": "🎾", "on": "on court", "over": "Match over"}}
const SPORT_ANY := {"icon": "🏅", "on": "playing now", "over": "Match over"}
const RESULT_S := 600.0      ## how long the match card shows a match's result after its end
const LAST_S := 86400.0      ## how long it names the last match, under the next one
const NAMES_COME := 0.35     ## the names over the people's heads come this softly once the start has gone (s)
const SMALL := 600.0         ## a phone's short side is less than this (points): no room there for the first steps' card
const HELLO_SIZE := 14       ## the hello button's text beside the cards of an upright phone
const NEWS_MOST := 550.0     ## the widest line of news on a computer (points)
## The office's own panels, which a club has nothing for (its velocity counts merges and approvals; the meeting room):
## they do not open here, by the menu or by a key (V).
const OFFICE_PANELS := ["velocity", "meeting"]

var activity_card: PanelContainer     ## my activity (only in a world that counts it; hidden for a guest and in TV mode)
var match_card: PanelContainer        ## the next match and its teams (or the match being played, or the last one)
var _act_today: Label
var _act_week: Label
var _act_streak: Label
var _act_compact: Label
var _match_head: Label
var _match_when: Label
var _team_rows: Array[Dictionary] = []   ## [{dot, name, players}]
var _match_note: Label                    ## under the teams: what a match that is over brought, or the last match ("": hidden)
var _match_compact: Label
var _match_foot: VBoxContainer            ## the match card's foot, with what the world adds (add_match_action), or null
var _match_actions: Array[Control] = []
var _match_timer: Timer                   ## the card's next change that no feed tells: the live match's next moment (LiveScore)
var _match_state := ""                    ## what the card says now (_match_says: state)
var _view_btn: Button
var _ranks_btn: Button               ## 🏆: a phone's leaderboard
var _kind := ""
var bar: ClubBar
var hints: HintLine
var first: FirstSteps
var _welcomed := false


func _ready() -> void:
	_kind = WorldTheme.kind_of(Feed.office())
	super()
	ticker.club = true   # a match's result that comes now says Result, not LIVE
	_match_timer = LiveScore.timer(self, _refresh_match)
	_build_world_cards()
	_open_cards()
	first = FirstSteps.new(self)
	_top_left.add_child(first)
	_top_left.sort_children.connect(_show_hello)   # its room beside the cards
	_view_btn = Ui.button(Hebrew.say("🎥  Overview"), "", next_view)
	_view_btn.name = "ViewButton"
	_view_btn.tooltip_text = "The camera: overview, broadcast and close views (C)"
	_bottom_right.add_child(_view_btn)
	_bottom_right.move_child(_view_btn, 0)
	_build_ranks_btn()
	bar = ClubBar.new(self)
	hints = HintLine.new(self)
	var cam := _camera()
	if cam != null:
		cam.view_changed.connect(func(_id: String) -> void: _refresh_view_btn())
		cam.used.connect(hints.used)
	if office != null:
		office.person_picked.connect(func(id: String) -> void:
			if not id.is_empty():
				hints.used("press"))
		office.room_picked.connect(func(_id: String) -> void: hints.used("press"))
	soccer_requested.connect(func(o: Dictionary) -> void:   # by the match card, its panel or the first step
		if o.get("live", false) == true and FirstSteps.seen().get("play", false) != true:
			FirstSteps.did("watch"))
	_refresh_view_btn()
	if office is SportWorld:
		(office as SportWorld).dress_hud(self)   # the world's own button on the match card
	refresh()
	_apply_layout()
	if office is SportWorld:
		(office as SportWorld).world_hud = self   # its people's bubbles keep clear of the cards (boxes)


## The HUD's cards and buttons on screen now, as global boxes: every card, line and pill is a panel (a toast and a line
## of the ticker too), and the HUD draws over the world's speech bubbles (SportWorld.free_spot).
func boxes() -> Array[Rect2]:
	var out: Array[Rect2] = []
	for n: Node in find_children("*", "PanelContainer", true, false) + find_children("*", "BaseButton", true, false):
		var c := n as Control
		if c.is_visible_in_tree() and c.modulate.a > 0.5 and c.size.x > 8.0 and c.size.y > 8.0:
			out.append(c.get_global_rect())
	return out


## The world's kind for people: "Soccer club", "Padel club", "Sport club".
func kind_name() -> String:
	return Hebrew.say(String(KINDS.get(_kind, "Sport club")))


## A word of the world's sport (SPORTS: "icon", "on", "over").
func sport_word(key: String) -> String:
	return Hebrew.say(String((SPORTS.get(_kind, SPORT_ANY) as Dictionary).get(key, SPORT_ANY[key])))


func _build_world_cards() -> void:
	# my activity: three numbers side by side, each with its word under it
	var row := Ui.hbox(18)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var cells := []
	for w: String in ["today", "this week", "streak"]:
		var cell := Ui.vbox(0)
		cell.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var n := Ui.label("–", "Heading")
		n.add_theme_font_override("font", Ui.font(900, true))
		n.add_theme_font_size_override("font_size", 19)
		cell.add_child(n)
		var l := Ui.label(w, "Small")
		l.add_theme_color_override("font_color", Ui.MUTED)
		cell.add_child(l)
		row.add_child(cell)
		cells.append(n)
	_act_today = cells[0]
	_act_week = cells[1]
	_act_streak = cells[2]
	_act_streak.add_theme_color_override("font_color", Ui.AMBER)
	var act := Ui.vbox(6)
	act.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var head := Ui.label("MY ACTIVITY", "Small")
	head.add_theme_font_override("font", Ui.spaced(800, 2))
	head.add_theme_color_override("font_color", Ui.MINT)
	act.add_child(head)
	act.add_child(row)
	_act_compact = Ui.label("", "Coins")
	_act_compact.add_theme_color_override("font_color", Ui.TEXT)
	_act_compact.visible = false
	act.add_child(_act_compact)
	activity_card = _card(act)
	activity_card.name = "ActivityCard"
	activity_card.tooltip_text = "Your active minutes today and this week, and how many days in a row you were active"
	_top_left.add_child(activity_card)
	# the match: when or its score, and the two teams with their players
	var mv := Ui.vbox(5)
	mv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var top := Ui.hbox(8)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_match_head = Ui.label("NEXT MATCH", "Small")
	_match_head.add_theme_font_override("font", Ui.spaced(800, 2))
	_match_head.add_theme_color_override("font_color", Ui.GOLD)
	top.add_child(_match_head)
	_match_when = Ui.label("", "Small")
	_match_when.add_theme_color_override("font_color", Ui.BODY)
	top.add_child(_match_when)
	mv.add_child(top)
	for i in 2:
		var tr := Ui.hbox(8)
		tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var dot := ColorRect.new()
		dot.custom_minimum_size = Vector2(10, 10)
		dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		dot.mouse_filter = Control.MOUSE_FILTER_IGNORE   # a press on it is one on the card
		dot.material = _round_dot()
		tr.add_child(dot)
		var nm := Ui.label("", "Heading")
		nm.add_theme_font_size_override("font_size", 14)
		tr.add_child(nm)
		var pl := Ui.label("", "Small")
		pl.add_theme_color_override("font_color", Ui.MUTED)
		pl.add_theme_font_size_override("font_size", 12)
		pl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		tr.add_child(pl)
		mv.add_child(tr)
		_team_rows.append({"dot": dot, "name": nm, "players": pl})
	_match_note = Ui.label("", "Small")
	_match_note.add_theme_color_override("font_color", Ui.BODY)
	_match_note.add_theme_font_size_override("font_size", 12)
	_match_note.visible = false
	mv.add_child(_match_note)
	_match_compact = Ui.label("", "Small")
	_match_compact.add_theme_color_override("font_color", Ui.TEXT)
	_match_compact.add_theme_font_size_override("font_size", 12)
	_match_compact.visible = false
	mv.add_child(_match_compact)
	match_card = _card(mv)
	match_card.name = "MatchCard"
	_top_left.add_child(match_card)


## Adds a control at the foot of the match card, under its teams (the clubs' Watch buttons). It shows on a computer and
## a phone alike, while it is visible itself; with no match to come, the card stays for it with the last match. While the
## camera frames a room (the padel club's match court) the foot waits: the HUD's pill says how to go back.
func add_match_action(c: Control) -> void:
	if _match_foot == null:
		_match_foot = Ui.vbox(5)
		_match_foot.name = "Foot"
		_match_foot.mouse_filter = Control.MOUSE_FILTER_IGNORE
		match_card.get_child(0).add_child(_match_foot)
	_match_actions.append(c)
	_match_foot.add_child(c)
	c.visibility_changed.connect(_refresh_match, CONNECT_DEFERRED)
	_refresh_match.call_deferred()


## What a press on the world's cards opens.
func _open_cards() -> void:
	_opens(activity_card, func() -> void: open_panel("activity"))
	_opens(match_card, func() -> void: open_panel("match"))


## Makes a card a button: a light under the pointer, a small › in its right edge, and `go` on a press that did not move and
## that the system did not take away (Android's swipe for Back starts as one, at the edge where the cards are). A control
## of its own in the card, such as the Watch button, keeps its press.
static func _opens(card: PanelContainer, go: Callable) -> void:
	var calm := card.get_theme_stylebox("panel") as StyleBoxFlat
	calm.content_margin_right = 22.0   # room for the ›
	var lit := calm.duplicate() as StyleBoxFlat
	lit.bg_color = Color("16213f")
	lit.border_color = Color(Ui.MINT, 0.55)
	card.mouse_filter = Control.MOUSE_FILTER_STOP
	card.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	card.mouse_entered.connect(func() -> void: card.add_theme_stylebox_override("panel", lit))
	card.mouse_exited.connect(func() -> void: card.add_theme_stylebox_override("panel", calm))
	card.draw.connect(func() -> void:
		var at := Vector2(card.size.x - 12.0, card.size.y * 0.5 if Layout.phone else 18.0)
		card.draw_polyline(PackedVector2Array([at + Vector2(0, -4), at + Vector2(4, 0), at + Vector2(0, 4)]),
			Color(Ui.MUTED, 0.9), 1.6, true))
	var down := [Vector2.INF]
	card.gui_input.connect(func(e: InputEvent) -> void:
		var mb := e as InputEventMouseButton
		if mb == null or mb.button_index != MOUSE_BUTTON_LEFT:
			return
		if mb.pressed:
			down[0] = mb.global_position
			return
		var here: bool = down[0] != Vector2.INF and not mb.canceled and mb.global_position.distance_to(down[0]) < 12.0
		down[0] = Vector2.INF
		if here:
			go.call())


## A card in the HUD's glass, as the office's mark plate.
static func _card(child: Control) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", Ui.box(Ui.GLASS, 14, Color(1, 1, 1, 0.1), 1, Vector4(14, 10, 16, 11), 10))
	p.mouse_filter = Control.MOUSE_FILTER_PASS
	p.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	p.add_child(child)
	return p


static var _dot_mat: ShaderMaterial


static func _round_dot() -> ShaderMaterial:
	if _dot_mat == null:
		var sh := Shader.new()
		sh.code = "shader_type canvas_item;\nvoid fragment(){ float d = length(UV - 0.5) * 2.0; COLOR.a *= 1.0 - smoothstep(0.8, 1.0, d); }"
		_dot_mat = ShaderMaterial.new()
		_dot_mat.shader = sh
	return _dot_mat


# --- state from the feed -------------------------------------------------------------------------------------------

func language_changed() -> void:
	super()
	if office != null and office.pills != null:
		office.pills.refresh()
	_refresh_view_btn()
	if hints != null:
		hints.write()
	if first != null:
		first.dress()


func refresh() -> void:
	super()
	_mark_name.text = String(Feed.office().get("name", kind_name()))
	var n := Feed.shown_people().size()
	_mark_sub.text = "%s · %d %s" % [kind_name(), n, Hebrew.say("player") if n == 1 else Hebrew.say("players")]
	if activity_card == null:
		return   # super()._ready() refreshes before the world's cards are built
	var me := OfficeActions.me()
	var a := WorldFeed.activity(me)
	_act_today.text = WorldFeed.minutes(int(a["today"]))
	_act_week.text = WorldFeed.minutes(int(a["week"]))
	_act_streak.text = "🔥 %d %s" % [int(a["streak"]), Hebrew.say("day") if int(a["streak"]) == 1 else Hebrew.say("days")]
	_act_compact.text = Hebrew.say("🏃 %s today · 🔥 %d") % [WorldFeed.minutes(int(a["today"])), int(a["streak"])]
	activity_card.visible = WorldFeed.counts_activity() and not me.is_empty() and not _tv
	_refresh_match()
	if bar != null:
		leaderboard.visible = leaderboard_shows()
		_ranks_btn.visible = Layout.phone and _has_ranks()
		_fit_mark()
		bar.dress()
		first.refresh()
		_show_hello()   # it waits while the first steps will come (_hello_elsewhere)


## The match card as the feed and the clock have it now (_match_says). It waits for its next change itself: a live
## match's next moment, or the end of the time a result shows. Its buttons, and the first steps, change with it: at the
## final whistle none of them says that a match is on.
func _refresh_match() -> void:
	if match_card == null:
		return
	for c in _match_actions:
		if c.has_method("refresh"):
			c.call("refresh")
	var says := _match_says(_offers())
	LiveScore.wait_for(_match_timer, float(says.get("next", 0.0)))
	if String(says.get("state", "")) != _match_state:
		_match_state = String(says.get("state", ""))
		if first != null:
			first.refresh()
	match_card.visible = not says.is_empty()
	_match_note.text = String(says.get("note", ""))
	_show_match_extras()
	if says.is_empty():
		return
	var teams := WorldFeed.sides_of(says["match"])
	_match_head.text = Hebrew.say(String(says["head"])).to_upper()
	_match_head.add_theme_color_override("font_color", says["colour"])
	_match_when.text = String(says["when"])
	var me := OfficeActions.me()
	for i in 2:
		var t: Dictionary = teams[i]
		var row: Dictionary = _team_rows[i]
		(row["dot"] as ColorRect).color = t["colour"]
		(row["name"] as Label).text = String(t["name"])
		(row["players"] as Label).text = _players_line(t["players"], me)
	_match_compact.text = _one_line(says, teams, String(says["end"]))
	# a live match's score and clock change all the time: their lines keep the widest place they need, so the card
	# keeps its width, and a court the camera frames beside it its place (HudRoom.parts)
	var when_w := 0.0
	var line_w := 0.0
	for clock: String in says["widest"]:
		when_w = maxf(when_w, _widest(_match_when, "%s · %s" % [String(says["when"]).get_slice(" · ", 0), clock]))
		line_w = maxf(line_w, _widest(_match_compact, _one_line(says, teams, clock)))
	_match_when.custom_minimum_size.x = when_w
	_match_compact.custom_minimum_size.x = line_w


## The match card's one line on a phone: "⚽ Live · Reds 1 – 0 Blues · 23'", "⚽ Sat 19:30 · Reds v Blues". Around a framed
## court, whose own board names the teams, only the score ("🎾 Live · 3 – 2 · 30–15"): a narrow card, so the court comes
## close.
func _one_line(says: Dictionary, teams: Array, end: String) -> String:
	var score := String(says["score"])
	var live := not (says["widest"] as Array).is_empty()
	var parts := PackedStringArray(["%s %s" % [sport_word("icon"), Hebrew.say(String(says["short"]))], score])
	var bare := not score.is_empty() and HudRoom.framed(self)
	if not bare:
		parts[1] = "%s %s %s" % [WorldWords.name_in(String(teams[0]["name"])), score if not score.is_empty() else Hebrew.pick("v", "מול"),
			WorldWords.name_in(String(teams[1]["name"]))]
	if not end.is_empty() and (live or not bare):
		parts.append(end)
	return WorldWords.sentence(" · ".join(parts))


## Whether an action of the world's shows at the match card's foot (the Watch button, while there is a match to watch).
func _offers() -> bool:
	return _match_actions.any(func(c: Control) -> bool: return c.visible)


## The match card's note shows while it says something (on a phone the card is one line), and its foot while an action
## in it shows and no room is framed.
func _show_match_extras() -> void:
	if _match_note != null:
		_match_note.visible = not _match_note.text.is_empty() and not Layout.phone
	if _match_foot != null:
		_match_foot.visible = _offers() and not HudRoom.framed(self)


## What the match card says now, {} with no match to name:
##   the match being played: LIVE NOW, its score so far and its clock (LiveScore);
##   once it is over, for RESULT_S: its result, and what it brought (_match_brought), the server's numbers as soon as it
##   has them;
##   else the next match and when it is, with the last one's result under it for a day (LAST_S);
##   with none to come, the last one while an action of the world's shows (`offers`: the Watch button, in a world that
##   plays on Play now).
## {state ("live", "over", "next" or "last"), match, head, colour, when (beside the head: a live match's score, then its
## clock), note (under the teams), short, score and end (the phone's one line, _one_line: in padel the games of the set
## being played), widest (a live match's: the widest words its clock gets, else none), next (the seconds until it says
## something else by itself; 0: only the feed changes it)}. The match's panel reads the same (MatchSheet).
func _match_says(offers: bool) -> Dictionary:
	var live := WorldFeed.live_match()
	var now := LiveScore.of(live)
	var out := {"state": "live", "match": live, "head": "Live now", "colour": Ui.RED, "when": sport_word("on"), "note": "", "short": "Live",
		"score": "", "end": String(now.get("clock", "")), "widest": now.get("widest", []), "next": float(now.get("next", 0.0))}
	if not now.is_empty():
		out["score"] = LiveScore.games([now["score"]])
		out["when"] = String(now["text"]) + (" · " + String(out["end"]) if not String(out["end"]).is_empty() else "")
	if not live.is_empty() and not bool(now.get("over", false)):
		return out
	out["widest"] = []
	var last := live if not live.is_empty() else WorldFeed.last_match()
	var ago := Feed.now() - WorldFeed.ended(last)
	if not last.is_empty() and ago < RESULT_S:
		var me := OfficeActions.me()
		var got := _coins_of(last, me)
		out.merge({"state": "over", "match": last, "head": sport_word("over"), "colour": Ui.MINT, "note": _match_brought(last, me),
			"short": sport_word("over"), "end": "+%d %s" % [got, Ui.coin_symbol()] if got > 0 else "", "next": RESULT_S - ago}, true)
		if live.is_empty():
			out["score"] = WorldFeed.result(last)
		out["when"] = out["score"]
		return out
	var next := WorldFeed.next_match()
	if not next.is_empty():
		out.merge({"state": "next", "match": next, "head": "Next match", "colour": Ui.GOLD, "when": WorldFeed.when(next), "score": "", "end": "",
			"short": WorldFeed.when(next), "next": 0.0}, true)
		var before := WorldFeed.last_team_match()
		var left := LAST_S - (Feed.now() - WorldFeed.ended(before))
		if not before.is_empty() and left > 0.0:
			var sides := WorldFeed.sides_of(before)
			out["note"] = WorldWords.sentence(Hebrew.say("Last match: %s %s %s") % [WorldWords.name_in(String(sides[0]["name"])),
				WorldFeed.result(before), WorldWords.name_in(String(sides[1]["name"]))])
			out["next"] = left
		return out
	if not offers or last.is_empty():
		return {}
	out.merge({"state": "last", "match": last, "head": "Last match", "colour": Ui.MUTED, "when": WorldFeed.result(last), "short": "Last match",
		"score": WorldFeed.result(last), "end": "", "next": 0.0}, true)
	return out


## The coins a played match gave someone (the server's `rewards`: XP's coins are in them), 0 without.
static func _coins_of(m: Dictionary, id: String) -> int:
	var all: Variant = m.get("rewards")
	var mine: Variant = (all as Dictionary).get(id) if all is Dictionary else null
	return int((mine as Dictionary).get("coins", 0)) if mine is Dictionary else 0


## What a match that is over brought: "You got 10 🪙 · Player of the match: Olive" ("" until the server has ended it).
static func _match_brought(m: Dictionary, me: String) -> String:
	var parts := PackedStringArray()
	var got := _coins_of(m, me)
	if got > 0:
		parts.append(Hebrew.say("You got %d %s") % [got, Ui.coin_symbol()])
	var best := String(m.get("best", ""))
	if not best.is_empty():
		parts.append(Hebrew.say("Player of the match: ") + (Hebrew.say("you") if best == me else WorldWords.name_in(Words.name_of(best))))
	return WorldWords.sentence(" · ".join(parts))


static var _wide_digit: Dictionary = {}   ## a font -> its widest digit


## How wide a label gets with this text, whatever its digits are (a point more, for digits that stand apart).
static func _widest(l: Label, text: String) -> float:
	var f := l.get_theme_font("font")
	var fs := l.get_theme_font_size("font_size")
	var width := func(s: String) -> float: return f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	if not _wide_digit.has(f):
		var best := "0"
		for d in 10:
			if width.call(str(d)) > width.call(best):
				best = str(d)
		_wide_digit[f] = best
	for d in 10:
		text = text.replace(str(d), _wide_digit[f])
	return ceilf(width.call(text)) + 1.0


## "you, Ana, Bo, 🤖 Nugget, +1": the first names of a team's players, at most four: the viewer first (as "you"), then
## the other people, then the bots (with 🤖), each group in the feed's order; each name isolated (WorldWords.name_in), as
## in a sentence.
static func _players_line(players: Array, me: String) -> String:
	var names := PackedStringArray()
	var rank := func(p: Dictionary) -> int:
		return 0 if String(p["id"]) == me and not me.is_empty() else (2 if bool(p.get("bot", false)) else 1)
	var order: Array = []
	for r in 3:
		order.append_array(players.filter(func(p: Dictionary) -> bool: return rank.call(p) == r))
	for p: Dictionary in order:
		if names.size() >= 4:
			break
		var you := String(p["id"]) == me and not me.is_empty()
		var nm := Hebrew.say("you") if you else WorldWords.name_in(String(p["name"]).get_slice(" ", 0))
		names.append(("🤖 " + nm) if bool(p.get("bot", false)) else nm)
	var more := players.size() - names.size()
	return WorldWords.sentence(", ".join(names) + (", +%d" % more if more > 0 else ""))


## As the office HUD's, without the office's own panels (OFFICE_PANELS).
func open_panel(kind: String, arg := "") -> void:
	if kind in OFFICE_PANELS:
		return
	super(kind, arg)


# --- what one does here: add activity, say hello, play ---------------------------------------------------------------

## Whether the viewer can add activity from here: somebody who is signed in, in a world that counts it.
func adds_activity() -> bool:
	return WorldFeed.counts_activity() and not OfficeActions.me().is_empty() and not _tv


## Add activity, in the way that fits this device: my activity where the phone records it itself (its health app,
## HealthSync: the panel connects it, or sends the newest), else a photo as a proof.
func add_activity() -> void:
	toggle_panel("activity" if HealthSync.current != null and HealthSync.current.usable() else "proof")


## The first steps of a person who is new here (FirstSteps): [{id, text, done, go}]. `kept`: what the app saw them do.
func first_steps(kept: Dictionary) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var people := step_people(kept)
	if not people.is_empty():
		out.append(people)
	if adds_activity():
		out.append({"id": "activity", "text": "Add your first activity", "done": _was_active() or kept.get("activity", false) == true,
			"go": add_activity})
	var play := step_play(kept)
	if not play.is_empty():
		out.append(play)
	return out


## The step to the other people: while the person is alone in a hosted club, invite friends (done when the app opened the
## page with the link), else say hello. Who invited keeps that step also when somebody came.
func step_people(kept: Dictionary) -> Dictionary:
	var invited: bool = kept.get("invite", false) == true
	if not invites() or not (invited or Feed.alone(OfficeActions.me())):
		return step_hello(kept)
	return {"id": "invite", "text": "Invite your friends", "done": invited, "go": invite_friends}


## Say hello: to somebody new (the one the hello button would name), else to everybody on the board. {} with nobody to
## greet and no board.
func step_hello(kept: Dictionary) -> Dictionary:
	var step := {"id": "hello", "done": kept.get("hello", false) == true}
	for h: Dictionary in Feed.score(OfficeActions.me()).get("history", []):
		if String(h.get("rule", "")) == "hello_given":
			step["done"] = true
	var to := _hello_for
	if step["done"]:
		step["text"] = "Say hello to someone"
		step["go"] = func() -> void: pass
	elif not to.is_empty():
		step["text"] = WorldWords.sentence(Hebrew.say("Say hello to %s") % WorldWords.name_in(Words.name_of(to)))
		step["go"] = func() -> void: open_panel("hello", to)
	elif board != null:
		step["text"] = "Say hello on the board"
		step["go"] = _hello_on_board
	else:
		return {}
	return step


## A new thread on the board with a hello for its title. The title goes with the panel when the person adds nothing to it:
## else it stands there the next time they write.
func _hello_on_board() -> void:
	var hi := "Hello! 👋"
	if board.draft_title.strip_edges().is_empty():
		board.draft_title = hi
	open_panel("board", "new")
	_panel.closed.connect(func() -> void:
		if board != null and board.draft_title == hi and board.draft_body.strip_edges().is_empty():
			board.draft_title = "")


## Play: the padel club's own game on court 2, or the soccer club's practice match (without a server for one: a look at
## the next match). A club plays one match at a time, so while one is on nobody can practise: then watching it is the
## step (`soccer_requested`, _ready), and whoever did it that way reads it so. {} where there is nothing to play.
func step_play(kept: Dictionary) -> Dictionary:
	var done: bool = kept.get("play", false) == true
	if _kind == "padel" and PadelOffice.enabled():
		var me := OfficeActions.me()
		for r: Dictionary in PadelOffice.matches().get("results", []):
			done = done or String(r.get("winner", "")) == me or String(r.get("loser", "")) == me
		return {"id": "play", "text": "Play a game on court 2", "done": done, "go": func() -> void: open_panel("padel")}
	var on := SoccerWatch.find_match()
	var watched: bool = kept.get("watch", false) == true
	if watched or not done and LiveScore.is_on(on):
		return {"id": "play", "text": "Watch the match", "done": watched, "go": func() -> void:
			soccer_requested.emit({"id": String(on.get("id", "")), "live": true})}
	if MatchSheet.can_practise():
		return {"id": "play", "text": "Play a practice match", "done": done, "go": func() -> void: open_panel("match")}
	if not WorldFeed.next_match().is_empty() or not WorldFeed.last_match().is_empty():
		return {"id": "play", "text": "See your next match", "done": done, "go": func() -> void:
			open_panel("match")
			FirstSteps.did("play")}
	return {}


## Whether the feed has activity of the viewer's here: minutes, a streak, or a proof (also one that still waits).
func _was_active() -> bool:
	var me := OfficeActions.me()
	var a := WorldFeed.activity(me)
	if int(a["today"]) > 0 or int(a["week"]) > 0 or int(a["streak"]) > 0:
		return true
	var all: Variant = Feed.snapshot.get("activity")
	var mine: Variant = (all as Dictionary).get(me) if all is Dictionary else null
	var proofs: Variant = (mine as Dictionary).get("proofs") if mine is Dictionary else null
	return proofs is Dictionary and (proofs as Dictionary).get("mine") is Array and not (proofs["mine"] as Array).is_empty()


## While the first steps wait: in TV mode, while the world's name shows at the start, while the camera frames a room, and
## while a card that waits for an answer stands in their place (card_over).
func hides_steps() -> bool:
	return _tv or starting() or HudRoom.framed(self) or _card_low()


## Whether the first steps are one line: on a phone, where a card with three rows would cover the people.
func steps_small() -> bool:
	var vp := root.get_viewport_rect().size
	return Layout.phone and minf(vp.x, vp.y) < SMALL


## How wide one of the middle's pills may be: across an upright phone; held sideways, between the mark and the buttons.
func pills_room() -> float:
	var vp := root.get_viewport_rect().size
	if not (Layout.phone and Layout.landscape):
		return vp.x - Layout.insets.x - Layout.insets.z - 16.0
	var mark := _top_left.position.x + (_top_left.get_child(0) as Control).get_combined_minimum_size().x
	return 2.0 * (minf(vp.x / 2.0 - mark, vp.x / 2.0 - _buttons_wide()) - 8.0)


## The first steps' place: their card under the other cards, their one line first among the middle's pills.
func place_steps() -> void:
	var small := steps_small()
	var home: Control = _mid if small else _top_left
	if first.get_parent() != home:
		first.reparent(home, false)
	home.move_child(first, 0 if small else -1)
	first.size_flags_horizontal = Control.SIZE_SHRINK_CENTER if small else Control.SIZE_SHRINK_BEGIN


## The hello button's place. In a club on a phone held upright it stands at the right, under the menu's button and beside
## the cards, where the houses and the trees are: the middle's pills are over the pitch and the terrace there, and it
## would cover who is on them for as long as there is somebody to greet. Else it is the first of the middle's pills,
## after the first steps.
func _place_hello() -> void:
	var aside := Layout.phone and not Layout.landscape and not WorldWords.is_school()
	var home: Control = _top_right if aside else _mid
	if _hello_btn.get_parent() != home:
		_hello_btn.reparent(home, false)
		home.move_child(_hello_btn, 1 if aside else _fol.get_index())
		_hello_btn.size_flags_horizontal = Control.SIZE_SHRINK_END if aside else Control.SIZE_SHRINK_CENTER
	_show_hello()


## Beside the cards the hello button is small, and no wider than they leave it: where "Say hello to <name>" does not fit
## it says "Hello, <name>", and a name longer than that ends in "…".
func _show_hello() -> void:
	super()
	_hello_btn.custom_minimum_size.x = 0.0
	_hello_btn.clip_text = false
	_hello_btn.text_overrun_behavior = TextServer.OVERRUN_NO_TRIMMING
	if _hello_btn.get_parent() != _top_right:
		_hello_btn.remove_theme_font_size_override("font_size")
		return
	_hello_btn.add_theme_font_size_override("font_size", HELLO_SIZE)
	if not _hello_btn.visible:
		return
	var high := _hello_btn.get_combined_minimum_size().y
	var top := _top_right.global_position.y + (_top_right.get_child(0) as Control).get_combined_minimum_size().y + 8.0
	var room := root.get_viewport_rect().size.x - Layout.insets.x - Layout.insets.z - 16.0
	for c: Control in _top_left.get_children():
		var at := c.get_global_rect()
		if c.visible and at.position.y < top + high and at.end.y > top:
			room = minf(room, root.get_viewport_rect().size.x - Layout.insets.z - 8.0 - at.end.x - 8.0)
	if _hello_btn.get_combined_minimum_size().x > room:
		_hello_btn.text = WorldWords.sentence(Hebrew.say("👋  Hello, %s") % WorldWords.name_in(Words.name_of(_hello_for)))
	if _hello_btn.get_combined_minimum_size().x > room:
		_hello_btn.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		_hello_btn.clip_text = true
		_hello_btn.custom_minimum_size.x = room
	# The engine gave the button the width of the longer words, and the box lays it out again only when it needs another
	# width than before: with the same short words once more, the button stayed too wide and stood out over the screen.
	_top_right.queue_sort()


## The first steps came or went: the hello button waits while they greet somebody themselves (_hello_elsewhere). As they
## come, the people near the viewer wave to them, once (WorldCrowd.welcome).
func steps_moved() -> void:
	_show_hello()
	hints.write()
	var world := office as SportWorld
	if not first.visible or _welcomed or world == null:
		return
	_welcomed = true
	var greet := func() -> void: world.crowd.welcome(OfficeActions.me())
	if not world.when_in(&"welcome", greet):
		greet.call()


## While the first steps still say hello themselves (also while they wait for a moment: the button would come and go): for
## the next new person after that there is the button again.
func _hello_elsewhere() -> bool:
	return first != null and (first.visible or first.wanted and (starting() or _card_low())) and first.has_open("hello")


## Somebody to greet: who is here now first, then who was here today, then the others (each in the feed's order).
func _hello_order(people: Array) -> Array:
	var here: Array = (Feed.snapshot.get("live", {}) as Dictionary).get("watchers", [])
	var out := []
	out.append_array(people.filter(func(p: Dictionary) -> bool: return String(p["id"]) in here))
	out.append_array(people.filter(func(p: Dictionary) -> bool: return String(p["id"]) not in here and not PadelOffice.away(String(p["id"]))))
	out.append_array(people.filter(func(p: Dictionary) -> bool: return String(p["id"]) not in here and PadelOffice.away(String(p["id"]))))
	return out


## The board came: the first steps may greet there.
func set_board(s: BoardState) -> void:
	super(s)
	if bar != null:
		bar.dress()
		first.refresh()


func _refresh_board_btn() -> void:
	super()
	if bar != null:
		bar.dress()


# --- the leaderboard -------------------------------------------------------------------------------------------------

## Whether this world has a leaderboard to look at: one of two people or more.
func _has_ranks() -> bool:
	return Feed.shown_people().size() > 1


## In a club the leaderboard is there from the start (on a computer: leaderboard_shows).
func _leaderboard_at_start() -> bool:
	return _has_ranks()


## Beside a framed court (the padel club's match view) the box would take the court's room: there it shows only to a
## person who asked for it.
func leaderboard_shows() -> bool:
	return super() and (not HudRoom.framed(self) or AppSettings.get_value("hud", "leaderboard", "") is bool)


## A phone's button for it, beside the menu's and as that one.
func _build_ranks_btn() -> void:
	_ranks_btn = Ui.button("🏆", "", func() -> void: toggle_panel("leaderboard"))
	_ranks_btn.name = "RanksButton"
	_ranks_btn.custom_minimum_size = Vector2(44, 44)
	_ranks_btn.add_theme_font_size_override("font_size", 18)
	for state: String in ["normal", "hover", "pressed", "hover_pressed"]:
		_ranks_btn.add_theme_stylebox_override(state, Ui.box(Ui.GLASS if state == "normal" else Color("16213f"), 12,
			Color(Ui.MINT, 0.3), 1, Vector4(4, 4, 4, 4)))
	_ranks_btn.tooltip_text = "Leaderboard (L)"
	var row := _menu_btn.get_parent()
	row.add_child(_ranks_btn)
	row.move_child(_ranks_btn, _menu_btn.get_index())


# --- the camera ----------------------------------------------------------------------------------------------------

func _camera() -> WorldCamera:
	return office.camera_rig as WorldCamera if office != null else null


## The next camera view (the view button and C).
func next_view() -> void:
	var cam := _camera()
	if cam == null or _tv:
		return
	cam.next_view()
	say_view()


## The view's name as a short message: on a phone not where the view button, just pressed, shows it too.
func say_view() -> void:
	var cam := _camera()
	if cam == null or (Layout.phone and _view_btn.is_visible_in_tree() and _view_btn.text.ends_with(cam.view_name())):
		return
	toast("🎥  " + cam.view_name(), "info")


func _refresh_view_btn() -> void:
	var cam := _camera()
	if _view_btn == null:
		return
	# In Marina the extra camera button would crowd a notched phone's ticker during Watch.
	# The Centre court button still leaves Watch, which brings the camera choices back.
	var watching := office is PadelWorld and Layout.phone and Layout.landscape and HudRoom.framed(self)
	_view_btn.visible = cam != null and cam.views.size() > 1 and not _tv and not watching
	if cam != null:
		_view_btn.text = "🎥  " + cam.view_name()
	if bar != null:
		bar.dress()


## In a club the middle's pills stand under the top edge on a phone held sideways: above the bar is where its people are.
func pills_on_top() -> bool:
	return true


## In a club the middle's pills stand right over the bar of an upright phone, and the news over them (place_news): the
## first steps stay for minutes and a line of news for seconds, and higher up they would lie on the match all that time.
## Around a framed room as in the office.
func pills_over_bar() -> float:
	return super() if HudRoom.framed(self) else 8.0


## On an upright phone a card that waits for an answer stands in the first steps' place, right over the bar, or over the
## pill that leads back ("Following …", a framed room's). The news runs over it (place_news), so it keeps its place as a
## line comes or goes: no button moves away under a finger.
func card_over() -> float:
	if not Layout.phone or Layout.landscape:
		return super()
	return Layout.bar() + pills_over_bar() + _mid_high()


## How high the middle's pills stand that show now, other than the first steps, each with its gap (0 for none). It runs
## in every frame on an upright phone (card_over, _help_shows): a loop over the children, so that a frame makes no list.
func _mid_high() -> float:
	var high := 0.0
	for i in _mid.get_child_count():
		var c := _mid.get_child(i) as Control
		if c != null and c != first and c.visible:
			high += c.get_combined_minimum_size().y + 8.0
	return high


## Whether such a card stands now where the first steps' one line has its place.
func _card_low() -> bool:
	return card_up != null and steps_small() and not Layout.landscape


## In a club the news always keeps to the ticker's width: it stands beside the bar, which has more buttons here.
func news_fits() -> bool:
	return true


## The news beside the bar, as wide as the bar is now (ClubBar.dress). Held sideways a phone gives it all that the bar
## leaves, up to a whole line. On a computer it stands in the middle, no wider than the bar lets it, and a row higher
## where that is less than a whole line. An upright phone has it across the screen, over the pills and the hint that show
## now, or over the card that waits for an answer (_process), and around a framed room HudRoom places it.
func place_news() -> void:
	if HudRoom.framed(self):
		return
	if Layout.phone and not Layout.landscape:
		var up: float = card_over() + card_up.get_combined_minimum_size().y + 8.0 if card_up != null \
			else Layout.bar() + 8.0 + _shown_high(_mid) + _shown_high(_help)
		if not is_equal_approx(ticker.offset_bottom, -up):
			ticker.offset_top = -up   # it grows up from there
			ticker.offset_bottom = -up
		return
	var vp := root.get_viewport_rect().size.x
	var bar_size := _bottom_plate.get_combined_minimum_size()
	var end := vp + _bottom_plate.offset_right - bar_size.x - (8.0 if Layout.phone else 12.0)   # the news ends here at most
	if Layout.phone:
		ticker.custom_minimum_size.x = minf(ClubBar.NEWS, end - ticker.offset_left)
		ticker.line_cap = ticker.custom_minimum_size.x - 130.0
	else:
		var room := 2.0 * end - vp   # with its middle in the screen's
		var beside := room >= ClubBar.NEWS
		ticker.custom_minimum_size.x = minf(room, NEWS_MOST) if beside else NEWS_MOST
		ticker.offset_bottom = -18.0 if beside else _bottom_plate.offset_bottom - bar_size.y - 10.0
	ticker.refit()


func _toggle_help() -> void:
	hints.toggle()


func _fade_help() -> void:
	if hints != null:   # the world came in later than its HUD was made
		hints.begin()
	else:
		super()


## How high a part under the news stands while it shows, with its gap (place_news), 0 while it does not.
func _shown_high(c: Control) -> float:
	var high := c.get_combined_minimum_size().y if c.is_visible_in_tree() and c.modulate.a > 0.0 else 0.0
	return high + 8.0 if high > 0.0 else 0.0


## The help line (HintLine): on a computer as the office's; on an upright phone that has the height for it, while the
## middle has no other pill than the first steps, and no card waits for an answer.
func _help_shows() -> bool:
	if hints == null:
		return super()
	if not hints.says() or _tv or opening():
		return false
	if not Layout.phone:
		return super()
	return not Layout.landscape and hints.fits() and not HudRoom.framed(self) and card_up == null and _mid_high() == 0.0


func _process(delta: float) -> void:
	super(delta)
	_names_wait(delta)
	if first != null:
		first.follow(delta)
		_help.visible = _help_shows()
		if Layout.phone and not Layout.landscape:
			place_news()


## The names over the people's heads wait while the start shows (starting): its big letters stand in the middle of the
## screen, where the people are. Then they come softly. A name that does not show takes no press.
func _names_wait(delta: float) -> void:
	var names := office.pills if office != null else null
	if names == null:
		return
	if starting():
		names.visible = false
		names.modulate.a = 0.0
	elif not names.visible or names.modulate.a < 1.0:
		names.visible = true
		names.modulate.a = minf(names.modulate.a + delta / NAMES_COME, 1.0)


# --- layout, TV mode, keys, the intro ------------------------------------------------------------------------------

## As the office HUD's; on the phone layout the world's cards become one line each.
func _apply_layout() -> void:
	super()
	if activity_card == null:
		return
	var phone := Layout.phone
	var act_box := activity_card.get_child(0) as VBoxContainer
	for i in act_box.get_child_count():
		var ch := act_box.get_child(i) as Control
		ch.visible = (ch == _act_compact) == phone
	var match_box := match_card.get_child(0) as VBoxContainer
	for i in match_box.get_child_count():
		var ch := match_box.get_child(i) as Control
		if not ch in [_match_note, _match_foot]:
			ch.visible = (ch == _match_compact) == phone
	for card: PanelContainer in [activity_card, match_card]:   # a finger's size
		card.custom_minimum_size.y = 44.0 if phone else 0.0
		(card.get_child(0) as VBoxContainer).alignment = BoxContainer.ALIGNMENT_CENTER
		card.queue_redraw()
	_refresh_match()   # a framed court: a shorter line, and no foot
	if bar == null:
		return
	_ranks_btn.visible = phone and _has_ranks()
	_fit_mark()
	_refresh_view_btn()
	bar.dress.call_deferred()   # again when its buttons have the layout's text size (Ui.set_phone's reaches them a moment later)
	_place_hello()
	first.dress()
	hints.write()   # over the first steps
	_help.visible = _help_shows()


## How far a phone's buttons at the top right (the menu, 🏆) reach from its right edge.
func _buttons_wide() -> float:
	return Layout.insets.z + 8.0 + 44.0 + (52.0 if _has_ranks() else 0.0)


## On a phone the club's name ends before the buttons at the right; held sideways before the middle, where its pills are.
func _fit_mark() -> void:
	_mark_name.clip_text = false
	_mark_name.text_overrun_behavior = TextServer.OVERRUN_NO_TRIMMING
	_mark_name.custom_minimum_size.x = 0.0
	if not Layout.phone:
		return
	var plate := _top_left.get_child(0) as Control
	var wide := root.get_viewport_rect().size.x
	var end := wide * 0.3 if Layout.landscape else wide - _buttons_wide() - 8.0
	var over := _top_left.position.x + plate.get_combined_minimum_size().x - end
	if over > 0.0:
		var natural := _mark_name.get_combined_minimum_size().x
		_mark_name.clip_text = true
		_mark_name.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		_mark_name.custom_minimum_size.x = maxf(40.0, natural - over)


func set_tv(on: bool) -> void:
	super(on)
	if _view_btn != null:
		_refresh_view_btn()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and (event as InputEventKey).keycode == KEY_C \
			and not ((event as InputEventKey).meta_pressed or (event as InputEventKey).ctrl_pressed or (event as InputEventKey).alt_pressed):
		var focus := root.get_viewport().gui_get_focus_owner()
		if not (focus is LineEdit or focus is TextEdit):
			next_view()
			root.get_viewport().set_input_as_handled()
			return
	super(event)


func _intro() -> void:
	_show_start(String(Feed.office().get("name", kind_name())), Hebrew.say("%s · move, earn coins, play matches") % kind_name())
