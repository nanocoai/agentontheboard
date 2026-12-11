class_name WorldHud
extends Hud
## The HUD of a sport world (docs/worlds.md), in the office HUD's style and with its parts: the mark, the viewer's
## level and coins, the menu, the ticker, toasts, the panels (the shop, the board, cards, the menu) and Board, Shop and
## Clap. On top of them, the world's own:
##   the world's name under its mark ("Soccer club · 8 players"),
##   my activity: active minutes today and this week, and my streak of active days (WorldFeed.activity),
##   the next match: when, and its two sides with their players (WorldFeed.next_match; the match being played instead
##   while there is one), and at its foot what a world adds there (add_match_action: the soccer club's Watch button);
##   with no match to come, the last one and its score while such an action shows (a world that plays on Play now),
##   the camera's view button (and C): overview, broadcast, close views (WorldCamera).
## Every world uses it as it is (the soccer club and the padel club): what it reads comes from WorldFeed and from the
## world's camera, nothing from one sport.

const KINDS := {"soccer": "Soccer club", "padel": "Padel club"}
## Each sport's own words: its sign on the match card's short line, and where a match being played is.
const SPORTS := {"soccer": {"icon": "⚽", "on": "on the pitch"}, "padel": {"icon": "🎾", "on": "on court"}}
const SPORT_ANY := {"icon": "🏅", "on": "playing now"}
const HELP_WORLD := "Drag · scroll · C camera · click the clubhouse for the shop · S shop · keys 1–0 · Esc"
const HELPS := {"padel": "Drag · scroll · tap court 2 to play · the kiosk for the shop · S shop · keys 1–0 · Esc"}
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
var _match_compact: Label
var _match_actions: Array[Control] = []   ## at the match card's foot (add_match_action)
var _view_btn: Button
var _kind := ""


func _ready() -> void:
	_kind = WorldTheme.kind_of(Feed.office())
	super()
	_build_world_cards()
	var help := _help.get_child(0) as Label
	help.text = String(HELPS.get(_kind, HELP_WORLD))
	_help.reset_size()
	_help.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 16)
	_view_btn = Ui.button("🎥  Overview", "", next_view)
	_view_btn.name = "ViewButton"
	_view_btn.tooltip_text = "The camera: overview, broadcast and close views (C)"
	_bottom_right.add_child(_view_btn)
	_bottom_right.move_child(_view_btn, 0)
	var cam := _camera()
	if cam != null:
		cam.view_changed.connect(func(_id: String) -> void: _refresh_view_btn())
	_refresh_view_btn()
	refresh()
	_apply_layout()


## The world's kind for people: "Soccer club", "Padel club", "Sport club".
func kind_name() -> String:
	return String(KINDS.get(_kind, "Sport club"))


## A word of the world's sport (SPORTS: "icon", "on").
func sport_word(key: String) -> String:
	return String((SPORTS.get(_kind, SPORT_ANY) as Dictionary).get(key, SPORT_ANY[key]))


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
	# the next match: when, and the two teams with their players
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
	_match_compact = Ui.label("", "Small")
	_match_compact.add_theme_color_override("font_color", Ui.TEXT)
	_match_compact.add_theme_font_size_override("font_size", 12)
	_match_compact.visible = false
	mv.add_child(_match_compact)
	match_card = _card(mv)
	match_card.name = "MatchCard"
	_top_left.add_child(match_card)


## Adds a control at the foot of the match card, under its teams (the soccer club's Watch button). It shows on a
## computer and a phone alike, while it is visible itself; with no match to come, the card stays for it with the last
## match.
func add_match_action(c: Control) -> void:
	_match_actions.append(c)
	match_card.get_child(0).add_child(c)
	c.visibility_changed.connect(_refresh_match, CONNECT_DEFERRED)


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

func refresh() -> void:
	super()
	_mark_name.text = String(Feed.office().get("name", kind_name()))
	var n := Feed.shown_people().size()
	_mark_sub.text = "%s · %d %s" % [kind_name(), n, "player" if n == 1 else "players"]
	if activity_card == null:
		return   # super()._ready() refreshes before the world's cards are built
	var me := OfficeActions.me()
	var a := WorldFeed.activity(me)
	_act_today.text = WorldFeed.minutes(int(a["today"]))
	_act_week.text = WorldFeed.minutes(int(a["week"]))
	_act_streak.text = "🔥 %d %s" % [int(a["streak"]), "day" if int(a["streak"]) == 1 else "days"]
	_act_compact.text = "🏃 %s today · 🔥 %d" % [WorldFeed.minutes(int(a["today"])), int(a["streak"])]
	activity_card.visible = WorldFeed.counts_activity() and not me.is_empty() and not _tv
	_refresh_match()


## The match card: the match being played, else the next one; with neither, the last one while a match action shows
## (the Watch button: a world that plays only on Play now still watches its last match), else no card.
func _refresh_match() -> void:
	if match_card == null:
		return
	var m := WorldFeed.live_match()
	var live := not m.is_empty()
	if not live:
		m = WorldFeed.next_match()
	var last := m.is_empty() and _match_actions.any(func(c: Control) -> bool: return c.visible)
	if last:
		m = WorldFeed.last_match()
	match_card.visible = not m.is_empty()
	if m.is_empty():
		return
	var teams := WorldFeed.sides_of(m)
	var home := String(teams[0]["name"])
	var away := String(teams[1]["name"])
	_match_head.text = "LIVE NOW" if live else ("LAST MATCH" if last else "NEXT MATCH")
	_match_head.add_theme_color_override("font_color", Ui.RED if live else (Ui.MUTED if last else Ui.GOLD))
	_match_when.text = sport_word("on") if live else (_result(m) if last else WorldFeed.when(m))
	var me := OfficeActions.me()
	for i in 2:
		var t: Dictionary = teams[i]
		var row: Dictionary = _team_rows[i]
		(row["dot"] as ColorRect).color = t["colour"]
		(row["name"] as Label).text = String(t["name"])
		(row["players"] as Label).text = _players_line(t["players"], me)
	if last:
		_match_compact.text = "%s Last match · %s %s %s" % [sport_word("icon"), home,
			_result(m) if not _result(m).is_empty() else "v", away]
	else:
		_match_compact.text = "%s %s · %s v %s" % [sport_word("icon"), _match_when.text, home, away]


## A played match's score, "3 – 1" ("" without one).
static func _result(m: Dictionary) -> String:
	var s: Variant = m.get("score")
	return "%d – %d" % [int(s[0]), int(s[1])] if s is Array and (s as Array).size() >= 2 else ""


## "Ana, Bo, you, +2": the first names of a team's players (the viewer as "you", bots with 🤖), at most four.
static func _players_line(players: Array, me: String) -> String:
	var names := PackedStringArray()
	for p: Dictionary in players:
		if names.size() >= 4:
			break
		var nm := "you" if String(p["id"]) == me and not me.is_empty() else String(p["name"]).get_slice(" ", 0)
		names.append(("🤖 " + nm) if bool(p.get("bot", false)) else nm)
	var more := players.size() - names.size()
	return ", ".join(names) + (", +%d" % more if more > 0 else "")


## As the office HUD's, without the office's own panels (OFFICE_PANELS).
func open_panel(kind: String, arg := "") -> void:
	if kind in OFFICE_PANELS:
		return
	super(kind, arg)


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


func say_view() -> void:
	var cam := _camera()
	if cam != null:
		toast("🎥  " + cam.view_name(), "info")


func _refresh_view_btn() -> void:
	var cam := _camera()
	if _view_btn == null:
		return
	_view_btn.visible = cam != null and cam.views.size() > 1 and not _tv
	if cam != null:
		_view_btn.text = "🎥  " + cam.view_name()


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
		if not ch in _match_actions:
			ch.visible = (ch == _match_compact) == phone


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
	var box := Ui.vbox(4)
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	box.grow_horizontal = Control.GROW_DIRECTION_BOTH
	box.grow_vertical = Control.GROW_DIRECTION_BOTH
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var t := Ui.label(String(Feed.office().get("name", kind_name())).to_upper(), "Big")
	t.add_theme_font_size_override("font_size", 46)
	t.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.5))
	t.add_theme_constant_override("shadow_offset_y", 3)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(t)
	var sub := Ui.label("%s · move, earn coins, play matches" % kind_name(), "Heading")
	sub.add_theme_color_override("font_color", Ui.MINT)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(sub)
	root.add_child(box)
	box.modulate.a = 0.0
	var tw := box.create_tween()
	tw.tween_interval(0.6)
	tw.tween_property(box, "modulate:a", 1.0, 0.4)
	tw.tween_interval(2.0)
	tw.tween_property(box, "modulate:a", 0.0, 0.5)
	tw.tween_callback(func() -> void:
		box.queue_free()
		ticker.intro())
