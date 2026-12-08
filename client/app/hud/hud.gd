class_name Hud
extends CanvasLayer
## Everything 2D over the office: the office's mark and the "waiting on you" chip (top left), the viewer's coins and
## level, who is watching and the menu (top right), the leaderboard, the ticker of events (bottom), Shop and Clap
## (bottom right), a help line, toasts, and the panels (one at a time). TV mode keeps only the mark and the ticker.
##
## Keys: M menu, L leaderboard, W waits, V velocity, N what's new, R rules, P my card, S shop, Space clap, H help, Esc closes
## the panel (then the camera lets go, in main).
## Tests and pictures: --panel=menu|waits|card:<id>|score|rules|velocity|news|hello:<id>|padel|leaderboard opens it at
## start.

signal leave_requested
signal light_requested
signal tv_requested
signal padel_requested(opts: Dictionary)   ## open the padel game (PadelGame.open)

const PANELS := {
	"menu": preload("res://app/panels/menu_panel.gd"),
	"waits": preload("res://app/panels/waits_panel.gd"),
	"wait": preload("res://app/panels/wait_sheet.gd"),
	"card": preload("res://app/panels/person_card.gd"),
	"score": preload("res://app/panels/score_panel.gd"),
	"rules": preload("res://app/panels/rules_panel.gd"),
	"velocity": preload("res://app/panels/velocity_panel.gd"),
	"news": preload("res://app/panels/news_panel.gd"),
	"hello": preload("res://app/panels/hello_sheet.gd"),
	"shop": preload("res://app/shop/shop_panel.gd"),
	"meeting": preload("res://app/panels/meeting_card.gd"),
	"padel": preload("res://app/padel/padel_sheet.gd"),
	"leaderboard": preload("res://app/panels/leaderboard_sheet.gd"),   # the phone layout's; elsewhere the HUD's box
	"about": preload("res://app/panels/about_panel.gd"),
}
const HELP := "Drag · scroll · click a person or the shop · S shop · keys 1–0 · Esc"   # the web's, short
const CLAP_EVERY_S := 0.35

var office: Office
var live := false

var root: Control
var leaderboard: Leaderboard
var ticker: Ticker
var toasts: Toasts
var _panel: Sheet
var _panel_kind := ""
var _top_left: VBoxContainer
var _top_right: VBoxContainer
var _bottom_right: HBoxContainer
var _waits_chip: Button
var _me_chip: PanelContainer
var _me_badge: HexBadge
var _me_text: Label
var _menu_btn: Button
var _menu_dot: Control
var _watchers: HFlowContainer
var _hello_btn: Button
var _help: PanelContainer
var _help_clear := true   ## false while a ticker line would run under the help line (it steps aside, as the web's
                          ## does on small screens)
var _mark_name: Label
var _mark_sub: Label
var _tv := false
var _last_clap := 0.0
var _hello_for := ""
var _fol: Button                    ## "🎥 Following X · Esc to let go" or "🔍 Focus Room N · Esc or tap outside to go back"
var _fol_key := "-"
var _newv: Button                   ## "✨ New version of the office": the office's packs changed while it is open
var _version := ""
var _mark_badge: HexBadge
var _mid: VBoxContainer             ## the hello button and the follow hint
var _bottom_plate: PanelContainer   ## Shop and Clap (a pill on the phone layout)


func _ready() -> void:
	layer = 5
	root = Control.new()
	root.name = "HudRoot"
	root.theme = Ui.theme()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(root)
	_build_top_left()
	_build_top_right()
	_build_bottom()
	toasts = Toasts.new()
	toasts.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	toasts.offset_top = 104
	toasts.grow_horizontal = Control.GROW_DIRECTION_BOTH
	root.add_child(toasts)
	Feed.changed.connect(func(s: PackedStringArray) -> void:
		refresh()
		if "office" in s:
			_check_version())
	Feed.event_arrived.connect(_on_event)
	if office != null:
		office.told.connect(func(who: String, text: String) -> void:
			ticker.add_line("demo" if OfficeActions.local else "LIVE", who, text, "", Color.WHITE))
	refresh()
	_apply_layout()
	Layout.changed.connect(_apply_layout)
	root.get_viewport().size_changed.connect(_apply_layout)
	if not Bench.enabled or Bench.args.has("intro"):
		_intro()
	else:
		ticker.intro()
	var open := String(Bench.args.get("panel", ""))
	if not open.is_empty():
		open_panel(open.get_slice(":", 0), open.substr(open.find(":") + 1) if open.contains(":") else "")


# --- building ----------------------------------------------------------------------------------------------------

func _build_top_left() -> void:
	_top_left = Ui.vbox(10)
	_top_left.position = Vector2(16, 14)
	_top_left.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_top_left)
	var mark := Ui.hbox(10)
	mark.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var name := String(Feed.office().get("name", "Agent Office"))
	_mark_badge = HexBadge.make(Ui.MINT, name.left(1).to_upper(), 38, true)
	mark.add_child(_mark_badge)
	var words := Ui.vbox(0)
	_mark_name = Ui.label(name, "Heading")
	_mark_name.add_theme_font_override("font", Ui.font(900, true))
	_mark_name.add_theme_font_size_override("font_size", 17)
	words.add_child(_mark_name)
	_mark_sub = Ui.label("", "Small")
	_mark_sub.add_theme_color_override("font_color", Ui.MUTED)
	words.add_child(_mark_sub)
	mark.add_child(words)
	var plate := Ui.panel("Pill", mark)
	plate.mouse_filter = Control.MOUSE_FILTER_IGNORE
	plate.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_top_left.add_child(plate)
	_waits_chip = Ui.button("", "Chip", func() -> void: open_panel("waits"))
	_waits_chip.add_theme_color_override("font_color", Ui.GOLD)
	_waits_chip.add_theme_color_override("font_hover_color", Ui.GOLD)
	_waits_chip.add_theme_stylebox_override("normal", Ui.box(Ui.GLASS, 999, Color(Ui.GOLD, 0.55), 1, Vector4(12, 5, 12, 6)))
	_waits_chip.add_theme_stylebox_override("hover", Ui.box(Ui.GLASS.lightened(0.08), 999, Ui.GOLD, 1, Vector4(12, 5, 12, 6)))
	_waits_chip.add_theme_stylebox_override("pressed", Ui.box(Ui.GLASS, 999, Ui.GOLD, 1, Vector4(12, 5, 12, 6)))
	_waits_chip.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_waits_chip.tooltip_text = "Open the waits (W)"
	_top_left.add_child(_waits_chip)


func _build_top_right() -> void:
	_top_right = Ui.vbox(8)
	_top_right.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	_top_right.offset_top = 14
	_top_right.offset_right = -16
	_top_right.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_top_right.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top_right.alignment = BoxContainer.ALIGNMENT_BEGIN
	root.add_child(_top_right)
	var bar := Ui.hbox(8)
	bar.alignment = BoxContainer.ALIGNMENT_END
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var mh := Ui.hbox(8)
	mh.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_me_badge = HexBadge.make(Ui.MINT, "", 26)
	mh.add_child(_me_badge)
	_me_text = Ui.label("", "Coins")
	_me_text.add_theme_font_size_override("font_size", 15)
	mh.add_child(_me_text)
	_me_chip = Ui.panel("Pill", mh)
	var calm := Ui.box(Ui.GLASS, 999, Color(Ui.MINT, 0.3), 1, Vector4(8, 5, 14, 5))
	var lit := Ui.box(Color("16213f"), 999, Color(Ui.MINT, 0.6), 1, Vector4(8, 5, 14, 5))
	_me_chip.add_theme_stylebox_override("panel", calm)
	_me_chip.mouse_filter = Control.MOUSE_FILTER_STOP
	_me_chip.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_me_chip.tooltip_text = "Your card (P)"
	_me_chip.mouse_entered.connect(func() -> void: _me_chip.add_theme_stylebox_override("panel", lit))
	_me_chip.mouse_exited.connect(func() -> void: _me_chip.add_theme_stylebox_override("panel", calm))
	_me_chip.gui_input.connect(func(e: InputEvent) -> void:
		if e is InputEventMouseButton and (e as InputEventMouseButton).pressed \
				and (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT and not OfficeActions.me().is_empty():
			open_panel("card", OfficeActions.me()))
	bar.add_child(_me_chip)
	_menu_btn = Ui.button("☰", "", func() -> void: toggle_panel("menu"))
	_menu_btn.custom_minimum_size = Vector2(44, 40)
	_menu_btn.add_theme_font_size_override("font_size", 18)
	_menu_btn.add_theme_stylebox_override("normal", Ui.box(Ui.GLASS, 12, Color(Ui.MINT, 0.3), 1, Vector4(10, 6, 10, 6)))
	_menu_btn.tooltip_text = "Menu (M)"
	_menu_dot = _Dot.new()
	_menu_dot.position = Vector2(34, 4)
	_menu_btn.add_child(_menu_dot)
	bar.add_child(_menu_btn)
	_top_right.add_child(bar)
	_watchers = HFlowContainer.new()
	_watchers.alignment = FlowContainer.ALIGNMENT_END
	_watchers.add_theme_constant_override("h_separation", 5)
	_watchers.add_theme_constant_override("v_separation", 5)
	_watchers.custom_minimum_size.x = 290
	_watchers.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top_right.add_child(_watchers)
	leaderboard = Leaderboard.new()
	leaderboard.visible = bool(AppSettings.get_value("hud", "leaderboard", false)) or Bench.args.get("panel", "") == "leaderboard"
	leaderboard.size_flags_horizontal = Control.SIZE_SHRINK_END
	leaderboard.person_clicked.connect(func(id: String) -> void: open_panel("card", id))
	leaderboard.rules_clicked.connect(func() -> void: open_panel("rules"))
	_top_right.add_child(leaderboard)
	_mid = Ui.vbox(8)
	_mid.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_mid.offset_top = 58
	_mid.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_mid.alignment = BoxContainer.ALIGNMENT_BEGIN
	_mid.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_mid)
	_hello_btn = Ui.button("", "Pink", func() -> void: open_panel("hello", _hello_for))
	_hello_btn.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_hello_btn.visible = false
	_mid.add_child(_hello_btn)
	_fol = _pill_button(Color("5ff5d2"), Color("06221d"), let_go)
	_fol.visible = false
	_mid.add_child(_fol)
	_newv = _pill_button(Color("ffc83d"), Color("14161f"), _take_new_version)
	_newv.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_newv.offset_top = 14
	_newv.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_newv.visible = false
	root.add_child(_newv)
	_version = version_of(Feed.office())


## A small round button in one colour (the follow hint, the new-version banner).
func _pill_button(bg: Color, fg: Color, click: Callable) -> Button:
	var b := Ui.button("", "", click)
	b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	b.add_theme_font_override("font", Ui.font(700))
	b.add_theme_font_size_override("font_size", 13)
	for st: String in ["normal", "hover", "pressed", "focus"]:
		b.add_theme_stylebox_override(st, Ui.box(bg.lightened(0.08) if st == "hover" else bg, 999, Color(0, 0, 0, 0), 0, Vector4(14, 6, 14, 7)))
	for c: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(c, fg)
	return b


func _build_bottom() -> void:
	_bottom_right = Ui.hbox(8)
	_bottom_plate = PanelContainer.new()
	_bottom_plate.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bottom_plate.add_child(_bottom_right)
	_bottom_plate.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	_bottom_plate.offset_right = -16
	_bottom_plate.offset_bottom = -16
	_bottom_plate.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_bottom_plate.grow_vertical = Control.GROW_DIRECTION_BEGIN
	root.add_child(_bottom_plate)
	var shop := Ui.button("🛍️  Shop", "Mint", func() -> void: toggle_panel("shop"))
	shop.tooltip_text = "The shop (S)"
	shop.visible = _feature("shop")
	_bottom_right.add_child(shop)
	var clap_btn := Ui.button("👏  Clap", "Amber", clap)
	clap_btn.tooltip_text = "Clap for the person you follow, or for everyone (Space)"
	clap_btn.visible = _feature("claps")
	_bottom_right.add_child(clap_btn)
	ticker = Ticker.new()
	ticker.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	ticker.offset_bottom = -18
	ticker.grow_horizontal = Control.GROW_DIRECTION_BOTH
	ticker.grow_vertical = Control.GROW_DIRECTION_BEGIN
	root.add_child(ticker)
	_help = Ui.panel("Pill", Ui.label(HELP, "Small"))
	(_help.get_child(0) as Label).add_theme_color_override("font_color", Color("b8c4dc"))
	(_help.get_child(0) as Label).add_theme_font_size_override("font_size", 12)
	_help.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_help.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_help)
	# sized here, in the tree: before, it took the default font's size and kept that, wider than its small text
	_help.reset_size()
	_help.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 16)
	if not Bench.enabled:
		var tw := _help.create_tween()
		tw.tween_interval(16.0)
		tw.tween_property(_help, "modulate:a", 0.0, 1.0)


## The HUD for the layout (Layout): on the phone layout, as the web's mobile rules, a compact mark at the top left,
## the menu button (44 points) at the top right, Shop and Clap in a pill at the bottom right, the ticker's last two
## lines above it across the screen, the hello button and the follow hint above the ticker, and toasts under the
## top bar; the coins chip, the waits chip, who watches, the leaderboard (a panel from the menu) and the help line
## are left out, as on the web. Everything keeps clear of the notch and the home bar.
func _apply_layout() -> void:
	var phone := Layout.phone
	var ins := Layout.insets
	var vp := root.get_viewport_rect().size
	var edge := 8.0 if phone else 16.0
	_top_left.position = Vector2((10.0 if phone else 16.0) + ins.x, (10.0 if phone else 14.0) + ins.y)
	_mark_badge.custom_minimum_size = Vector2.ONE * (30.0 if phone else 38.0)
	_mark_name.add_theme_font_size_override("font_size", 14 if phone else 17)
	_mark_sub.visible = not phone
	_top_right.offset_top = (8.0 if phone else 14.0) + ins.y
	_top_right.offset_right = -(edge + ins.z)
	_me_chip.visible = not phone
	_watchers.visible = not phone
	_menu_btn.custom_minimum_size = Vector2(44, 44) if phone else Vector2(44, 40)
	leaderboard.visible = not phone and not _tv and bool(AppSettings.get_value("hud", "leaderboard", false))
	if phone:
		_bottom_plate.add_theme_stylebox_override("panel", Ui.box(Color(0.031, 0.047, 0.102, 0.82), 16,
			Color(Ui.MINT, 0.2), 1, Vector4(6, 6, 6, 6)))
	else:
		_bottom_plate.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	_bottom_right.add_theme_constant_override("separation", 6 if phone else 8)
	_bottom_plate.offset_right = -(edge + ins.z)
	_bottom_plate.offset_bottom = -(edge + ins.w)
	var bar := Layout.bar() if phone else 0.0
	if phone:
		ticker.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
		ticker.offset_left = 8.0 + ins.x
		ticker.offset_bottom = -(bar + 8.0) if not Layout.landscape else -(12.0 + ins.w)
		ticker.grow_horizontal = Control.GROW_DIRECTION_END
		ticker.custom_minimum_size.x = minf(380.0, vp.x * 0.44) if Layout.landscape else vp.x - 16.0 - ins.x - ins.z
		ticker.lines(2, ticker.custom_minimum_size.x - 130.0, true)
		_mid.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
		_mid.offset_bottom = -(bar + 90.0)
		_mid.grow_vertical = Control.GROW_DIRECTION_BEGIN
	else:
		ticker.custom_minimum_size.x = 0.0
		ticker.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
		ticker.offset_bottom = -18
		ticker.grow_horizontal = Control.GROW_DIRECTION_BOTH
		ticker.lines(Ticker.MAX, 380.0, false)
		_mid.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
		_mid.offset_top = 58
		_mid.grow_vertical = Control.GROW_DIRECTION_END
	ticker.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_mid.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_help.visible = not phone and not _tv and _help_clear
	toasts.offset_top = (58.0 + ins.y) if phone else 104.0
	_waits_chip.visible = _waits_chip.visible and not phone
	if phone and leaderboard.visible:
		leaderboard.visible = false


# --- state from the feed -----------------------------------------------------------------------------------------

func refresh() -> void:
	var me := OfficeActions.me()
	var n := Feed.shown_people().size()
	_mark_name.text = String(Feed.office().get("name", "Agent Office"))
	_mark_sub.text = ("Live office" if live else "Demo office") + " · %d people · last 7 days" % n
	var on_me := waits_on(me).size()
	_waits_chip.text = "⏳  %d waiting on you" % on_me
	_waits_chip.visible = on_me > 0 and not _tv and not Layout.phone   # a phone: the menu's dot and its first row
	if me.is_empty():
		_me_text.text = "👀 Guest"
		_me_badge.visible = false
	else:
		var p := Feed.person(me)
		var s := Feed.score(me)
		_me_badge.visible = true
		_me_badge.colour = Ui.colour_of(p)
		_me_badge.text = Ui.first_name(p).left(1)
		_me_text.text = "Lv %d   %s" % [int((s.get("level", {}) as Dictionary).get("n", 1)), Ui.coins(int(s.get("coins", 0)))]
	(_menu_dot as _Dot).visible = on_me > 0 or NewsPanel.unseen() > 0
	_refresh_watchers(me)
	_refresh_hello(me)


## Open waits on this person (or on an agent of theirs).
static func waits_on(id: String) -> Array:
	if id.is_empty():
		return []
	var out := []
	for w: Dictionary in Feed.waits():
		for t in w.get("to", []):
			if Feed.shown_for(String(t)) == id:
				out.append(w)
				break
	return out


func _refresh_watchers(me: String) -> void:
	for c in _watchers.get_children():
		c.queue_free()
	var ids: Array = (Feed.snapshot.get("live", {}) as Dictionary).get("watchers", [])
	var people := ids.filter(func(i: Variant) -> bool: return String(i) != me and String(Feed.person(String(i)).get("kind", "human")) != "agent")
	var agents := ids.filter(func(i: Variant) -> bool: return String(i) != me and String(Feed.person(String(i)).get("kind", "human")) == "agent")
	var all := people + agents
	for i in mini(all.size(), 6):
		var id := String(all[i])
		var icon := "🤖" if String(Feed.person(id).get("kind", "")) == "agent" else "👀"
		var chip := Ui.button("%s %s" % [icon, Words.name_of(id)], "Chip", func() -> void: open_panel("card", Feed.shown_for(id)))
		chip.add_theme_font_size_override("font_size", 12)
		chip.tooltip_text = "Watching the office now"
		_watchers.add_child(chip)
	if all.size() > 6:
		_watchers.add_child(Ui.panel("Pill", Ui.label("+%d" % (all.size() - 6), "Small")))
	_watchers.visible = not all.is_empty() and not _tv


## "👋 Say hello to <new person>": someone new the viewer has not greeted yet.
func _refresh_hello(me: String) -> void:
	_hello_for = ""
	if not me.is_empty() and OfficeActions.can("hello") and not _tv:
		var greeted: Array = AppSettings.get_value("hud", "greeted", [])
		for p: Dictionary in Feed.shown_people():
			var id := String(p["id"])
			if id != me and HelloSheet.is_new(p) and id not in greeted and not HelloSheet.greeted_in_history(me, p):
				_hello_for = id
				break
	_hello_btn.visible = not _hello_for.is_empty()
	if _hello_btn.visible:
		_hello_btn.text = "👋  Say hello to %s" % Words.name_of(_hello_for)


func _feature(f: String) -> bool:
	return bool((Feed.office().get("features", {}) as Dictionary).get(f, true))


# --- panels ------------------------------------------------------------------------------------------------------

## Opens a panel (closing the one that is open). arg: a person id (card, hello) or a wait id (wait).
func open_panel(kind: String, arg := "") -> void:
	if kind == "leaderboard" and not Layout.phone:   # a phone: the leaderboard is a full-screen panel
		set_leaderboard(true)
		return
	if not PANELS.has(kind):
		return
	if kind == "shop" and not _feature("shop"):
		toast("This office has no shop.", "info")
		return
	if kind == "card" and arg.is_empty():
		return
	close_panel()
	var s: Sheet = PANELS[kind].new()
	s.hud = self
	if s.has_method("setup"):
		s.call("setup", arg)
	s.closed.connect(func() -> void:
		if _panel == s:
			_panel = null
			_panel_kind = "")
	_panel = s
	_panel_kind = kind
	root.add_child(s)
	Sfx.play("open")
	if kind == "card" and office != null:
		_greet(arg)


## After "▶ Try the hit": the shop comes back on the same person, tab and item (unless something else opened).
func reopen_shop(ok: bool, who: String, tab: String, item: String) -> void:
	if _panel != null:
		return
	open_panel("shop", "try:%s:%s:%s" % [who, tab, item])
	if not ok:
		toast("Nobody is free to hit right now. Try again in a moment.", "info")


func toggle_panel(kind: String) -> void:
	if _panel != null and _panel_kind == kind and not _panel.is_closing():
		close_panel()
	else:
		open_panel(kind)


## Closes the open panel; false when none was open.
func close_panel() -> bool:
	if _panel == null or _panel.is_closing():
		return false
	_panel.close()
	_panel = null
	_panel_kind = ""
	return true


func panel_kind() -> String:
	return _panel_kind


func set_leaderboard(on: bool) -> void:
	leaderboard.visible = on and not _tv and not Layout.phone
	AppSettings.set_value("hud", "leaderboard", on)


func toast(text: String, kind := "info") -> void:
	toasts.show_toast(text, kind)


## The answer of an action as a toast: the message on a refusal, `ok_text` on success.
func answer(res: Dictionary, ok_text: String) -> void:
	if res.get("ok", false):
		if not ok_text.is_empty():
			toast(ok_text, "ok")
		Sfx.play("ok")
	else:
		toast(String(res.get("message", "That did not work.")), "bad")
		Sfx.play("no")


func set_tv(on: bool) -> void:
	_tv = on
	_top_right.visible = not on
	_bottom_plate.visible = not on
	_help.visible = not on and _help_clear and not Layout.phone
	_waits_chip.visible = not on and _waits_chip.visible
	_fol_key = "-"
	_top_left.scale = Vector2(0.8, 0.8) if on else Vector2.ONE
	_top_left.modulate.a = 0.75 if on else 1.0
	if on:
		close_panel()
	refresh()


## True when no shown ticker line runs under the help line.
static func help_clear(help: Rect2, lines: Array) -> bool:
	for line: Variant in lines:
		if line is Control and (line as Control).visible and (line as Control).get_global_rect().intersects(help):
			return false
	return true


# --- the camera: who is followed, which room is close -------------------------------------------------------------

func _process(_delta: float) -> void:
	var clear := help_clear(_help.get_global_rect(), ticker.get_children())
	if clear != _help_clear:
		_help_clear = clear
		_help.visible = clear and not _tv and not Layout.phone
	if office == null or office.camera_rig == null:
		return
	var rig := office.camera_rig
	var key := ""
	if rig.following != null and "person_id" in rig.following:
		key = "f:" + String(rig.following.get("person_id"))
	elif not rig.room_view.is_empty():
		key = "r:" + rig.room_view
	if key == _fol_key:
		return
	_fol_key = key
	_fol.visible = not key.is_empty() and not _tv
	if key.begins_with("f:"):
		var shown := String(rig.following.get("display_name")) if "display_name" in rig.following else ""
		_fol.text = "🎥  Following %s · Esc to let go" % (shown if not shown.is_empty() else Words.name_of(key.substr(2)))
	elif key.begins_with("r:"):
		_fol.text = "🔍  %s · Esc or tap outside to go back" % room_name(office, key.substr(2).trim_prefix("room_"))


## Lets go of the followed person or the room close-up (the hint's click, as the web's), closing their card.
func let_go() -> void:
	if office == null:
		return
	office.camera_rig.follow(null)
	office.camera_rig.view_room("")
	if _panel_kind == "card":
		close_panel()


## A room's name for people: "Focus Room 2" (focus rooms in layout order), else its id in words.
static func room_name(o: Office, id: String) -> String:
	var n := 0
	for r: Dictionary in o.layout.get("rooms", []):
		if String(r.get("purpose", "")) == "focus":
			n += 1
			if String(r.get("id", "")) == id:
				return "Focus Room %d" % n
	return id.replace("_", " ").capitalize()


# --- a new version of the office -----------------------------------------------------------------------------------

## What makes the office's version: its packs (id and version) and its layout.
static func version_of(office_section: Dictionary) -> String:
	var parts := PackedStringArray()
	for p: Variant in office_section.get("packs", []):
		if p is Dictionary:
			parts.append("%s@%s" % [String(p.get("id", "")), String(p.get("version", ""))])
	parts.sort()
	return "|".join(parts) + "#" + JSON.stringify(office_section.get("layout", {}))


## The office's packs or layout changed while it is open: the banner (the web's "✨ New version of the office"); a
## mounted pack is never swapped while the app runs, so the new one comes with a restart. TV mode restarts itself.
func _check_version() -> void:
	var v := version_of(Feed.office())
	if v == _version or _newv.visible:
		return
	_newv.visible = true
	var phone := OS.has_feature("mobile")
	var web := OS.has_feature("web")
	var how := "reload the page to update" if web else ("close and open the app to update" if phone else "restart to update")
	_newv.text = "✨  New version of the office · " + how
	if _tv and not phone:
		var t := get_tree().create_timer(4.0)
		t.timeout.connect(_take_new_version)


func _take_new_version() -> void:
	if OS.has_feature("web") and Engine.has_singleton("JavaScriptBridge"):
		JavaScriptBridge.eval("window.location.reload()")
		return
	if not AppQuit.restart(get_tree(), PackedStringArray(["--tv"]) if _tv else PackedStringArray()):
		toast("Reload the page to get the new version." if OS.has_feature("web") else "Close the app and open it again to get the new version.", "info")


# --- the office: claps, greetings, flying coins --------------------------------------------------------------------

## A clap for the person the camera follows, or for everyone (live: everyone watching sees it).
func clap() -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if now - _last_clap < CLAP_EVERY_S:
		return
	_last_clap = now
	var target := ""
	if office != null and office.camera_rig.following != null:
		for id: String in office.characters:
			if office.characters[id] == office.camera_rig.following:
				target = id
	if target.is_empty() and office != null and not office.characters.is_empty():
		target = String(office.characters.keys().pick_random())   # nobody followed: someone, as the web's clap
	Sfx.play("clap")
	if live:
		Link.clap(target)
	else:
		Link.clapped.emit(OfficeActions.me(), target)


## Opening someone's card makes them look up, wave and say something: half the time a brag about one of their
## cards, else their line (as the web's openCard).
func _greet(id: String) -> void:
	var c: OfficeCharacter = office.characters.get(id)
	if c == null or c.asleep or office.director == null or office.director.smack.busy(id):
		return
	c.do_act("wave", 1.1)
	var line := office.director.brag(id) if randf() < 0.5 else ""
	if line.is_empty():
		line = office.director.line_of(c)
	if not line.is_empty():
		c.say(line, 2.6)


func _on_event(ev: Dictionary) -> void:
	var s: Dictionary = ev.get("score", {}) if typeof(ev.get("score")) == TYPE_DICTIONARY else {}
	var coins := int(s.get("coins", 0))
	var who := Feed.shown_for(String(s.get("person", "")))
	if coins <= 0 or who.is_empty() or office == null or _tv:
		return
	var to := leaderboard.coins_at(who) if leaderboard.is_visible_in_tree() else Vector2.INF
	if to == Vector2.INF and who == OfficeActions.me():
		to = (_menu_btn if Layout.phone else _me_text).get_global_rect().get_center()   # a phone: the menu has the score
	if to == Vector2.INF:
		return
	var c: Node3D = office.characters.get(who)
	var cam := root.get_viewport().get_camera_3d()
	if c == null or cam == null:
		return
	var head := c.global_position + Vector3(0, 1.6, 0)
	if cam.is_position_behind(head):
		return
	_fly_coins(cam.unproject_position(head), to, mini(8, ceili(coins / 2.0) + 1), who)   # the web's count


func _fly_coins(from: Vector2, to: Vector2, n: int, who: String) -> void:
	for i in n:
		var l := Ui.label(Ui.coin_symbol(), "")
		l.add_theme_font_size_override("font_size", 20)
		l.position = from
		l.pivot_offset = Vector2(10, 10)
		root.add_child(l)
		var mid := (from + to) * 0.5 + Vector2(randf_range(-80, 80), -120.0 - randf() * 60.0)
		var tw := l.create_tween()
		tw.tween_interval(i * 0.07)
		tw.tween_method(func(t: float) -> void:
			l.position = from.lerp(mid, t).lerp(mid.lerp(to, t), t) - Vector2(10, 10)
			l.scale = Vector2.ONE * (1.0 - 0.35 * t), 0.0, 1.0, 0.85).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN)
		tw.tween_callback(func() -> void:
			Sfx.chime()   # each coin chimes as it lands (at most one every 45 ms)
			if i == n - 1:
				leaderboard.pulse(who)
			l.queue_free())


func _intro() -> void:
	var box := Ui.vbox(4)
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	box.grow_horizontal = Control.GROW_DIRECTION_BOTH
	box.grow_vertical = Control.GROW_DIRECTION_BOTH
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var t := Ui.label(String(Feed.office().get("name", "Agent Office")).to_upper(), "Big")
	t.add_theme_font_size_override("font_size", 46)
	t.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.5))
	t.add_theme_constant_override("shadow_offset_y", 3)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(t)
	var sub := Ui.label("Live office · coins, XP and who's waiting on whom" if live else "Demo office · coins, XP and who's waiting on whom", "Heading")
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


# --- keys --------------------------------------------------------------------------------------------------------

func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey and event.pressed and not event.echo):
		return
	var k := event as InputEventKey
	if k.meta_pressed or k.ctrl_pressed or k.alt_pressed:
		return
	var focus := root.get_viewport().gui_get_focus_owner()
	if focus is LineEdit or focus is TextEdit:
		return
	var done := true
	match k.keycode:
		KEY_ESCAPE:
			done = close_panel()
		KEY_M:
			toggle_panel("menu")
		KEY_L:
			set_leaderboard(not leaderboard.visible)
		KEY_W:
			toggle_panel("waits")
		KEY_V:
			toggle_panel("velocity")
		KEY_N:
			toggle_panel("news")
		KEY_R:
			toggle_panel("rules")
		KEY_P:
			if not OfficeActions.me().is_empty():
				open_panel("card", OfficeActions.me())
		KEY_S:
			toggle_panel("shop")
		KEY_SPACE:
			clap()
		KEY_H:
			_help.modulate.a = 1.0 if _help.modulate.a < 0.5 else 0.0
		KEY_0, KEY_1, KEY_2, KEY_3, KEY_4, KEY_5, KEY_6, KEY_7, KEY_8, KEY_9:
			_open_nth((int(k.keycode - KEY_0) + 9) % 10)   # 1 is the first person, 0 the tenth
		_:
			done = false
	if done:
		root.get_viewport().set_input_as_handled()


## Keys 1-0 (as the web's): the nth person's card, with the camera on them.
func _open_nth(i: int) -> void:
	var people := Feed.shown_people()
	if i >= people.size() or office == null:
		return
	var id := String(people[i].get("id", ""))
	var c: OfficeCharacter = office.characters.get(id)
	if c != null and not office.camera_rig.tv:
		office.camera_rig.follow(c)
	open_panel("card", id)


## The menu button's red dot.
class _Dot:
	extends Control

	func _init() -> void:
		custom_minimum_size = Vector2(9, 9)
		size = Vector2(9, 9)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		draw_circle(Vector2(4.5, 4.5), 4.5, Ui.RED, true, -1.0, true)
