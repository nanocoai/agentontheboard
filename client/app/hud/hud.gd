class_name Hud
extends CanvasLayer
## Everything 2D over the office: the office's mark and the "waiting on you" chip (top left), the viewer's coins and
## level, who is watching and the menu (top right), the leaderboard, the ticker of events (bottom), Shop and Clap
## (bottom right), a help line, toasts, and the panels (one at a time). TV mode keeps only the mark and the ticker.
##
## Keys: M menu, L leaderboard, W waits, V velocity, N what's new, R rules, P my card, S shop, O the office board,
## Space clap, H help, Esc closes the panel (then the camera lets go, in main).
## Tests and pictures: --panel=menu|waits|card:<id>|score|rules|velocity|news|hello:<id>|padel|leaderboard|board opens
## it at start (board:<filter>, board:new or board:<thread id> for the board).

signal leave_requested
signal sign_out_requested   ## the office in a browser, or a hosted world: end its sign-in (the menu's Sign out)
signal light_requested
signal tv_requested
signal padel_requested(opts: Dictionary)   ## open the padel game (PadelGame.open)
signal soccer_requested(opts: Dictionary)  ## watch the world's soccer match (SoccerWatch.open; the stadium's button)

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
	"report": preload("res://app/panels/report_panel.gd"),
	"board": preload("res://app/board/board_panel.gd"),
	"activity": preload("res://app/activity/activity_panel.gd"),
	"proof": preload("res://app/activity/proof_panel.gd"),
	"match": preload("res://app/worlds/match_sheet.gd"),   # a sport world's next match (its card in the HUD)
}
const HELP := "Drag · scroll · click a person or the shop · S shop · keys 1–0 · Esc"   # the web's, short
const CLAP_EVERY_S := 0.35
const TOUCH := 44.0   ## on the phone layout a pill of the middle takes a finger on this much height (points)
const PILL := 36.0    ## and is drawn this high
## The padel game asked for while the people load (the office's or a club's): the padel sheet's note while it waits
## (the sheet must stay open: closed, the game is not opened, main.gd)
const GAME_WAITS := "Keep this open: the game opens once everyone is in"
const BOARD_WAIT_S := 1.5   ## a burst of board events or waits asks the board for its count once, this long after
const START_SIZE := 46      ## the start's name (_show_start), in px
const START_SMALLEST := 40  ## a name a little too wide for the screen gets letters this small at most before it wraps
const START_LINES := 4      ## the most lines a wrapped name takes: a longer one gets smaller letters first
const START_FLOOR := 28     ## the smallest letters of a wrapped name: one longer still ends in an ellipsis
const START_GAP := 6.0      ## between the start and each part of the HUD it keeps clear of

var office: Office
var live := false
var back_to_worlds := false   ## A local demo launched from the world picker returns there.
var start_demo := false   ## main.gd: the demo the start opened by itself (--start-demo): the menu's way out (MenuPanel)
var game_waits := false   ## main.gd: the padel game asked for waits for the people; the padel sheet says so
var status_pill: Control = null   ## the connection pill ("Reconnecting…", main.gd): a pill at the top keeps under it
var card_up: Control = null       ## a card over the world that waits for an answer, while it shows (a padel challenge: PadelOffice)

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
var _help_fades: Tween                ## the help line goes by itself after a while
var _help_clear := true   ## false while a ticker line would run under the help line (it steps aside, as the web's
                          ## does on small screens)
var _mark_name: Label
var _mark_sub: Label
var _tv := false
var _last_clap := 0.0
var _hello_for := ""
var _fol: Button                    ## "🎥 Following X · Esc to let go" or "🔍 Focus Room N · Esc or tap outside to go back" (_name_fol)
var _fol_key := "-"
var _room_key: Array = []           ## a framed room, the connection pill, the banner: what the middle's pills stand for
var _newv: Button                   ## "✨ New version of the office": the office's packs changed while it is open
var _version := ""
var _mark_badge: HexBadge
var _mid: VBoxContainer             ## the hello button and the follow hint
var _bottom_plate: PanelContainer   ## Board, Shop and Clap (a pill on the phone layout)
var _shop_btn: Button
var _clap_btn: Button
var board: BoardState               ## the office's board (BoardPanel); null when the office has none (the demo office)
var _board_btn: Button
var _board_at := 0.0                ## when to ask the board for its count again (0: nothing asked)
var _proofs := ProofWaits.new()     ## what the feed says of proofs: those that wait for the viewer's Approve, and their own
var _drafts := {}                   ## drafts(): what the viewer is writing here, for the person _drafts_for
var _start: VBoxContainer           ## the start's name and line while they show (_show_start), else null
var _drafts_for := ""


func _ready() -> void:
	layer = 5
	root = Control.new()
	root.name = "HudRoot"
	# World-space character labels and touch targets use physical screen coordinates.
	if Hebrew.active:
		root.layout_direction = Control.LAYOUT_DIRECTION_LTR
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
		if "waits" in s:
			_board_soon()
		if ("activity" in s or "viewer" in s) and _proofs.follow():
			_board_soon()   # the board counts the proofs that wait for the viewer too
		if "office" in s:
			_check_version()
		if "viewer" in s:
			drafts())   # another person signed in: their drafts go now
	Feed.event_arrived.connect(_on_event)
	if office != null:
		office.told.connect(func(who: String, text: String) -> void:
			ticker.add_line("demo" if OfficeActions.local else "LIVE", who, text, "", Color.WHITE))
	refresh()
	_proofs.follow()   # what waits when the app opens is no news: the Board button and the chip show it
	if live:
		HealthSync.start(self)   # a sport world: Health Connect's days, sent while the app is open
		Link.person_changed.connect(_on_person_changed)
	if live and Link.has_board():
		set_board(BoardState.new(Link.board))
		if Bench.args.has("e2e-board") and OS.is_debug_build():
			var e2e := BoardE2E.new()
			e2e.hud = self
			add_child(e2e)
	_apply_layout()
	Layout.changed.connect(_apply_layout)
	root.get_viewport().size_changed.connect(_apply_layout)
	if Bench.enabled and not Bench.args.has("intro"):
		ticker.intro()
	if opening():
		office.opened.connect(_begin, CONNECT_ONE_SHOT)
	else:
		_begin()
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
	Ui.boxes(_menu_btn, Ui.box(Ui.GLASS, 12, Color(Ui.MINT, 0.3), 1, Vector4(10, 6, 10, 6)),
		Ui.box(Color("16213f"), 12, Color(Ui.MINT, 0.6), 1, Vector4(10, 6, 10, 6)))
	_menu_btn.tooltip_text = "Menu (M)"
	_menu_dot = _Dot.new()
	# This icon is positioned in menu-button pixels. A detached RTL control
	# otherwise mirrors x against a zero-width parent before it joins the HUD.
	_menu_dot.layout_direction = Control.LAYOUT_DIRECTION_LTR
	_menu_btn.add_child(_menu_dot)
	_menu_dot.offset_left = 34
	_menu_dot.offset_top = 4
	_menu_dot.offset_right = 43
	_menu_dot.offset_bottom = 13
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
	leaderboard.visible = leaderboard_on() or Bench.args.get("panel", "") == "leaderboard"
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


## A small round button in one colour (the follow hint, the new-version banner): on the phone layout PILL points high,
## and it takes a finger on TOUCH.
func _pill_button(bg: Color, fg: Color, click: Callable) -> Button:
	var b := _Pill.new()
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.pressed.connect(click)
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
	_board_btn = Ui.button("📋  Board", "", func() -> void: toggle_panel("board"))
	_board_btn.name = "BoardButton"
	_board_btn.tooltip_text = WorldWords.of("The office board: threads, asks and answers (O)")
	_board_btn.visible = false
	_bottom_right.add_child(_board_btn)
	_shop_btn = Ui.button("🛍️  Shop", "Mint", func() -> void: toggle_panel("shop"))
	_shop_btn.name = "ShopButton"
	_shop_btn.tooltip_text = "The shop (S)"
	_shop_btn.visible = _feature("shop")
	_bottom_right.add_child(_shop_btn)
	_clap_btn = Ui.button("👏  Clap", "Amber", clap)
	_clap_btn.name = "ClapButton"
	_clap_btn.tooltip_text = "Clap for the person you follow, or for everyone (Space)"
	_clap_btn.visible = _feature("claps")
	_bottom_right.add_child(_clap_btn)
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


## The HUD for the layout (Layout): on the phone layout, as the web's mobile rules, a compact mark at the top left,
## the menu button (44 points) at the top right, Shop and Clap in a pill at the bottom right, the ticker's last two
## lines above it across the screen, the hello button and the follow hint above the ticker (a phone held sideways
## too, as the web's), and toasts under the top bar; the coins chip, the waits chip, who watches, the leaderboard (a
## panel from the menu) and the help line are left out, as on the web. Everything keeps clear of the notch and the
## home bar. Around a framed room (the padel club's match view) HudRoom places the pills and the ticker.
func _apply_layout() -> void:
	var phone := Layout.phone
	var ins := Layout.insets
	var vp := root.get_viewport_rect().size
	var edge := 8.0 if phone else 16.0
	_top_left.position = Vector2((10.0 if phone else 16.0) + ins.x, (10.0 if phone else 14.0) + ins.y)
	_mark_badge.custom_minimum_size = Vector2.ONE * (30.0 if phone else 38.0)
	_mark_name.add_theme_font_size_override("font_size", 14 if phone else 17)
	_mark_sub.visible = not phone
	(_mark_name.get_parent() as VBoxContainer).alignment = BoxContainer.ALIGNMENT_CENTER if phone else BoxContainer.ALIGNMENT_BEGIN
	_top_right.offset_top = (8.0 if phone else 14.0) + ins.y
	_top_right.offset_right = -(edge + ins.z)
	_me_chip.visible = not phone
	_watchers.visible = not phone
	_menu_btn.custom_minimum_size = Vector2(44, 44) if phone else Vector2(44, 40)
	leaderboard.visible = leaderboard_shows()
	if phone:
		_bottom_plate.add_theme_stylebox_override("panel", Ui.box(Color(0.031, 0.047, 0.102, 0.82), 16,
			Color(Ui.MINT, 0.2), 1, Vector4(6, 6, 6, 6)))
	else:
		_bottom_plate.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
	for b: Button in [_fol, _newv]:
		b.custom_minimum_size.y = PILL if phone else 0.0
	_name_fol()
	_bottom_plate.offset_right = -(edge + ins.z)
	_bottom_plate.offset_bottom = -(edge + ins.w)
	var bar := Layout.bar() if phone else 0.0
	if phone:
		ticker.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
		ticker.offset_left = 8.0 + ins.x
		ticker.offset_bottom = -(bar + 8.0) if not Layout.landscape else -(12.0 + ins.w)
		ticker.grow_horizontal = Control.GROW_DIRECTION_END
		ticker.custom_minimum_size.x = news_side() if Layout.landscape else vp.x - 16.0 - ins.x - ins.z
		ticker.lines(2, ticker.custom_minimum_size.x - 130.0, true)
	else:
		ticker.custom_minimum_size.x = 0.0
		ticker.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
		ticker.offset_bottom = -18
		ticker.grow_horizontal = Control.GROW_DIRECTION_BOTH
		ticker.lines(Ticker.MAX, 380.0, false)
	ticker.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_help.visible = _help_shows()
	HudRoom.place_toasts(self)
	_waits_chip.visible = _waits_chip.visible and not phone
	_fit_banner()
	HudRoom.place(self)
	# the start keeps its place on the screen as it is now, once the HUD's parts have theirs (the next frame)
	if is_instance_valid(_start) and is_inside_tree() and not get_tree().process_frame.is_connected(_place_start):
		get_tree().process_frame.connect(_place_start, CONNECT_ONE_SHOT)


## How wide the ticker is on a phone held sideways, beside the bar.
func news_side() -> float:
	return minf(380.0, (root.get_viewport_rect().size.x - Layout.insets.x - Layout.insets.z) * 0.44)


## Whether the ticker's lines keep to its width outside a framed room too (HudRoom): on an upright phone, where it runs
## across the screen and a long line ends inside it.
func news_fits() -> bool:
	return Layout.phone and not Layout.landscape


# --- state from the feed -----------------------------------------------------------------------------------------

func language_changed() -> void:
	refresh()
	_name_fol()


func refresh() -> void:
	var me := OfficeActions.me()
	var n := Feed.shown_people().size()
	_mark_name.text = String(Feed.office().get("name", "Agent Office"))
	_mark_sub.text = WorldWords.of("Live office" if live else "Demo office") + " · %s · last 7 days" % Words.count(n, "person", "people")
	var asks := waits_on(me).size()
	var proofs := ProofWaits.to_approve().size()
	var on_me := asks + proofs
	_waits_chip.text = Hebrew.say("⏳  %d waiting on you") % on_me if asks > 0 else WorldWords.of("📸  1 proof to approve") if proofs == 1 \
		else WorldWords.of("📸  %d proofs to approve", [proofs])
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
		_me_text.text = Hebrew.say("Lv %d   %s") % [int((s.get("level", {}) as Dictionary).get("n", 1)), Ui.coins(int(s.get("coins", 0)))]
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
		var chip := Ui.button(WorldWords.sentence("%s %s" % [icon, WorldWords.name_in(Words.name_of(id))]), "Chip", func() -> void: open_panel("card", Feed.shown_for(id)))
		chip.add_theme_font_size_override("font_size", 12)
		chip.tooltip_text = WorldWords.of("Watching the office now")
		_watchers.add_child(chip)
	if all.size() > 6:
		_watchers.add_child(Ui.panel("Pill", Ui.label("+%d" % (all.size() - 6), "Small")))
	_watchers.visible = not all.is_empty() and not _tv and not Layout.phone   # a phone has no room for them


## Whether the viewer can invite friends from here: a hosted world has a page with the link for them.
func invites() -> bool:
	return live and not Link.invite_page().is_empty()


## Opens that page in the browser. It does the first step of a person who is alone (WorldHud.step_people); with others
## there, whose first step is a hello, it does none.
func invite_friends() -> void:
	if WebLink.open(Link.invite_page()) and is_instance_valid(FirstSteps.current) and FirstSteps.current.has_open("invite"):
		FirstSteps.did("invite")


## "👋 Say hello to <new person>": someone new the viewer has not greeted yet.
func _refresh_hello(me: String) -> void:
	_hello_for = ""
	if not me.is_empty() and OfficeActions.can("hello") and not _tv:
		var greeted: Array = AppSettings.get_value("hud", "greeted", [])
		for p: Dictionary in _hello_order(Feed.shown_people()):
			var id := String(p["id"])
			if id != me and HelloSheet.is_new(p) and id not in greeted and not HelloSheet.greeted_in_history(me, p):
				_hello_for = id
				break
	if OS.is_debug_build() and Bench.args.has("hello"):   # pictures (-- --hello=<person id>): the button for this person
		_hello_for = String(Bench.args["hello"])
	_show_hello()


## The people in the order in which a new one among them is offered to greet (_refresh_hello).
func _hello_order(people: Array) -> Array:
	return people


## The follow or room pill while someone is followed or a room is close; it waits while the connection pill or the
## banner stands in its place (HudRoom.gives_way).
func _show_fol() -> void:
	_fol.visible = not _fol_key.is_empty() and not _tv and not HudRoom.gives_way(self)


## The hello button for the person to greet; it waits while the camera frames a room (HudRoom), and where the HUD
## offers the same in another place now (_hello_elsewhere). It is loud for a person who is here, and quiet for one who
## is away: their answer may take days.
func _show_hello() -> void:
	_hello_btn.visible = not _hello_for.is_empty() and not HudRoom.framed(self) and not _hello_elsewhere() and not opening()
	if _hello_btn.visible:
		_hello_btn.text = WorldWords.sentence(Hebrew.pick("👋  Say hello to %s", "👋  לומר שלום ל־%s") % WorldWords.name_in(Words.name_of(_hello_for)))
		_hello_btn.theme_type_variation = "" if PadelOffice.away(_hello_for) else "Pink"


func _hello_elsewhere() -> bool:
	return false


## Whether the middle's pills (the hello button, who is followed) stand under the top edge on a phone held sideways, as
## on a computer, and not above the bottom bar (HudRoom.place).
func pills_on_top() -> bool:
	return false


## How far over the bottom bar the middle's pills stand on an upright phone (HudRoom.place): over the ticker's two lines.
func pills_over_bar() -> float:
	return 90.0


## How far over the screen's bottom the card that waits for an answer ends (card_up): right over the ticker's top line, so it
## never hides a line.
func card_over() -> float:
	if not ticker.visible or ticker.size.y <= 1.0:
		return 96.0
	return maxf(96.0, root.size.y - (ticker.get_global_rect().position.y - root.get_global_rect().position.y) + 10.0)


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
		toast(WorldWords.of("This office has no shop."), "info")
		return
	if kind == "board" and board == null:
		toast(WorldWords.of("This office has no board."), "info")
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
	toasts.move_to_front()   # what one does in the panel is answered over it (HudRoom.place_toasts)
	Sfx.play("open")
	if kind == "card" and office != null:
		_greet(arg)


## The office's board (null: none): the Board button shows, with how many threads wait on the viewer ("📋 Board · 2").
## A board that does not answer keeps its button: the panel says why and tries again.
func set_board(s: BoardState) -> void:
	board = s
	_board_btn.visible = board != null and not _tv
	if board == null:
		return
	board.changed.connect(func(what: String) -> void:
		if what in ["count", "info"]:
			_refresh_board_btn())
	_refresh_board_btn()
	if board.info.is_empty():
		if await board.load_info():
			board.count()


func _refresh_board_btn() -> void:
	if board == null:
		return
	var c := board.count_text()
	_board_btn.text = Hebrew.say("📋  Board") + ("  ·  " + c if not c.is_empty() else "")
	_board_btn.tooltip_text = WorldWords.of("%s waiting on you on the office board (O)", [c]) if not c.is_empty() \
		else WorldWords.of("The office board: threads, asks and answers (O)")
	for k: String in ["font_color", "font_hover_color", "font_focus_color"]:
		if c.is_empty():
			_board_btn.remove_theme_color_override(k)
		else:
			_board_btn.add_theme_color_override(k, Ui.GOLD)


## Asks the board for its count a moment from now (one ask for a burst of events).
func _board_soon() -> void:
	if board != null and _board_at <= 0.0:
		_board_at = Time.get_ticks_msec() / 1000.0 + BOARD_WAIT_S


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


## The padel game asked for waits for the people (on), or no longer (main.gd's open_padel), in the office as in a club:
## the padel sheet says so, and opens for it when it is not the open panel (the ask came from elsewhere: an invite's
## Accept, the command line).
func show_game_waits(on: bool) -> void:
	game_waits = on
	if on and not _padel_sheet_open():
		open_panel("padel")
	elif _padel_sheet_open():
		_panel.rebuild()   # its note comes, or goes


## Whether the padel sheet that says the game waits is still the open panel (not closing): when it is not, the person
## did something else meanwhile, and the game does not open by itself (main.gd).
func game_wait_shown() -> bool:
	return game_waits and _padel_sheet_open()


func _padel_sheet_open() -> bool:
	return _panel is PadelSheet and not _panel.is_closing()


func set_leaderboard(on: bool) -> void:
	AppSettings.set_value("hud", "leaderboard", on)
	leaderboard.visible = on and not _tv and not Layout.phone


## Whether the person wants the leaderboard's box in the HUD: what they chose last (the menu, L), else what this world
## starts with.
func leaderboard_on() -> bool:
	return bool(AppSettings.get_value("hud", "leaderboard", _leaderboard_at_start()))


## The leaderboard at the start, until the person chose: off.
func _leaderboard_at_start() -> bool:
	return false


## Whether the box shows now: a phone has it as a panel, TV mode has none.
func leaderboard_shows() -> bool:
	return leaderboard_on() and not Layout.phone and not _tv


## Whether the help line may show now: on a computer, outside TV mode, while no ticker line runs under it, once there is
## a world to look at.
func _help_shows() -> bool:
	return not Layout.phone and not _tv and _help_clear and not opening()


func toast(text: String, kind := "info") -> void:
	toasts.show_toast(text, kind)


## The answer of an action as a toast: the message on a refusal, `ok_text` on success.
func answer(res: Dictionary, ok_text: String) -> void:
	if res.get("ok", false):
		if not ok_text.is_empty():
			toast(ok_text, "ok")
		Sfx.play("ok")
	else:
		toast(WorldWords.sentence(WorldWords.of(String(res.get("message", "That did not work.")))), "bad")
		Sfx.play("no")


## What is new of proofs (ProofWaits), said once as toasts: somebody's proof that waits for the viewer, an own one that
## counts now or was rejected. Where the open panel shows it already, nothing is said. Before the start's name is gone or
## in TV mode a toast would pass unseen, and over a panel (one in the middle of the screen, any on a phone) it would stand
## where the answers to what one does there come: then it waits.
func _say_proofs() -> void:
	match _panel_kind:
		"proof":
			_proofs.seen(ProofWaits.shown((_panel as ProofPanel).thread))
		"board":
			_proofs.seen(ProofWaits.shown(board.thread) if board != null else "")
		"waits":
			_proofs.seen("", true)
		"activity":
			_proofs.seen("", false, true)
	if not visible or _tv or starting() or (_panel != null and (Layout.phone or _panel.place == Sheet.Place.CENTER)):
		return
	for m in _proofs.take_news():
		toast(String(m["text"]), String(m["kind"]))


## What the viewer is writing here and has not sent, by what it is for (MessageBar: "message:<person>", IdeaBar:
## "idea"), kept while panels and cards are built again, closed and opened. They are this HUD's, and each office (also
## the same one after a sign-out) gets a new HUD, so another office starts with none; another person in the feed's
## viewer (or nobody) drops them.
func drafts() -> Dictionary:
	var me := OfficeActions.me()
	if me != _drafts_for:
		_drafts.clear()
		_drafts_for = me
	return _drafts


## The office in a browser: someone else is signed in now, and the feed is theirs (Link.person_changed). What the last
## person had open and had written goes at once: their panels (without a close's fade, in which a button could still be
## pressed), the board as they saw it, with what they wrote there, and the waits they answered; their drafts go by
## themselves (drafts()).
func _on_person_changed() -> void:
	for c in root.get_children():
		if c is Sheet:
			c.queue_free()
	_panel = null
	_panel_kind = ""
	ReplyBar.answered.clear()
	if board != null:
		set_board(BoardState.new(Link.board))
	toast(WorldWords.sentence("Signed in as %s now."
		% WorldWords.name_in(MessageBar.short_name(Words.full_name(OfficeActions.me())))))


func set_tv(on: bool) -> void:
	_tv = on
	_top_right.visible = not on
	_bottom_plate.visible = not on
	_board_btn.visible = board != null and not on
	_help.visible = _help_shows()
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
	if _board_at > 0.0 and Time.get_ticks_msec() / 1000.0 >= _board_at:
		_board_at = 0.0
		if board != null and _panel_kind != "board":   # an open board panel keeps its count itself
			board.count()
	if _proofs.has_news():
		_say_proofs()
	HudRoom.keep_pill(self)   # the connection pill clear of the mark and the cards on a phone, as they come and go
	if toasts.get_child_count() > 0:
		HudRoom.place_toasts(self)
	var clear := help_clear(_help.get_global_rect(), ticker.get_children())
	if clear != _help_clear:
		_help_clear = clear
		_help.visible = _help_shows()
	if office == null or office.camera_rig == null:
		return
	var rig := office.camera_rig
	var room := [rig.frames_room(), status_pill != null and status_pill.visible, _newv.visible]
	if room != _room_key:
		_room_key = room
		_apply_layout()
		_show_hello()
		_show_fol()
	if room[0]:
		rig.hud_free = HudRoom.free_area(self)
		rig.hud_parts = HudRoom.parts(self)
	elif rig.frames_person():
		HudRoom.around_person(self)
	var key := ""
	if rig.following != null and "person_id" in rig.following:
		key = "f:" + String(rig.following.get("person_id"))
	elif not rig.room_view.is_empty():
		key = "r:" + rig.room_view
	if key == _fol_key:
		return
	_fol_key = key
	_show_fol()
	_name_fol()


## The follow or room pill's words: who is followed or which room is close, and the way back. A phone has no Esc: a tap
## on the pill does it.
func _name_fol() -> void:
	if not is_instance_valid(office):
		return
	if _fol_key.begins_with("f:"):
		var who: Variant = office.camera_rig.following
		var shown := String(who.get("display_name")) if is_instance_valid(who) and "display_name" in who else ""
		_fol.text = _pill_words("🎥  Following %s · tap here to let go" if Layout.phone else "🎥  Following %s · Esc to let go",
			shown if not shown.is_empty() else Words.name_of(_fol_key.substr(2)))
	elif _fol_key.begins_with("r:"):
		_fol.text = _pill_words("🔍  %s · tap here to go back" if Layout.phone else "🔍  %s · Esc or tap outside to go back",
			Hebrew.say(room_name(office, _fol_key.substr(2).trim_prefix("room_"))))


## The pill's words with a name in them. On a phone a name too long for the screen is cut, so that the way back reads.
func _pill_words(said: String, name: String) -> String:
	said = Hebrew.say(said)
	if Layout.phone:
		var f := _fol.get_theme_font("font")
		var px := _fol.get_theme_font_size("font_size")
		var room := root.size.x - Layout.insets.x - Layout.insets.z - 16.0 - _fol.get_theme_stylebox("normal").get_minimum_size().x \
			- f.get_string_size(said % "", HORIZONTAL_ALIGNMENT_LEFT, -1, px).x
		if f.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x > room:
			name = Ui.cut(name, f, px, room)
	return WorldWords.sentence(said % WorldWords.name_in(name))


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
		elif String(r.get("id", "")) == id and r.has("name"):
			return String(r["name"])   # a world's room ("Centre court")
	return id.replace("_", " ").capitalize()


# --- a new version of the office -----------------------------------------------------------------------------------

## What makes the office's version: its packs (id and version) and its layout, and the world when it is not the
## office (WorldTheme.kind_of): a theme change while the app runs is a new version too. The layout's wings are not:
## a person's card reads them as they come.
static func version_of(office_section: Dictionary) -> String:
	var parts := PackedStringArray()
	for p: Variant in office_section.get("packs", []):
		if p is Dictionary:
			parts.append("%s@%s" % [String(p.get("id", "")), String(p.get("version", ""))])
	parts.sort()
	var kind := WorldTheme.kind_of(office_section)
	var world := "" if kind == "office" else "~" + kind
	var layout: Variant = office_section.get("layout", {})
	if layout is Dictionary and (layout as Dictionary).has("wings"):
		layout = (layout as Dictionary).duplicate()
		(layout as Dictionary).erase("wings")
	return "|".join(parts) + "#" + JSON.stringify(layout) + world


## The office's packs or layout changed while it is open: the banner (the web's "✨ New version of the office"); a
## mounted pack is never swapped while the app runs, so the new one comes with a restart. TV mode restarts itself.
func _check_version() -> void:
	var v := version_of(Feed.office())
	if v == _version or _newv.visible:
		return
	_newv.visible = true
	var phone := OS.has_feature("mobile")
	_newv.text = WorldWords.of("✨  New version of the office · ") + Hebrew.say("reload the page to update" if OS.has_feature("web")
		else "close and open the app to update" if phone else "restart to update")
	_fit_banner()
	if _tv and not phone:
		var t := get_tree().create_timer(4.0)
		t.timeout.connect(_take_new_version)


## The banner keeps inside the screen, the HUD's edge from each side (8 points on the phone layout): where its line
## is wider than that (an upright phone), its two parts stand on two lines, the " · " between them a line break;
## where it fits, one line as ever.
func _fit_banner() -> void:
	var line := _newv.text.replace("\n", " · ")
	_newv.text = line
	var edge := 8.0 if Layout.phone else 16.0
	var room := root.get_viewport_rect().size.x - Layout.insets.x - Layout.insets.z - 2.0 * edge
	if line.contains(" · ") and _newv.get_combined_minimum_size().x > room:
		_newv.text = line.replace(" · ", "\n")


func _take_new_version() -> void:
	if OS.has_feature("web"):
		WebPage.reload()   # TV mode on a web page: the page loads again, at the same address
		return
	if not AppQuit.restart(get_tree(), PackedStringArray(["--tv"]) if _tv else PackedStringArray()):
		toast("Close the app and open it again to get the new version.", "info")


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
	if not Feed.feature("ambient_banter", true):
		return
	var line := office.director.brag(id) if randf() < 0.5 else ""
	if line.is_empty():
		line = office.director.line_of(c)
	if not line.is_empty():
		c.say(line, 2.6)


func _on_event(ev: Dictionary) -> void:
	if not BoardState.event_thread(ev).is_empty():
		_board_soon()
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


## Whether the HUD's world is still coming in (Office.opening). The start, the help line, the first steps and the hello
## button wait for it: they are for somebody who sees the world. The cards, the menu and the bottom bar are there at once.
func opening() -> bool:
	return office != null and office.opening


## The world is there: the start shows over it, and the rest of what waited for it comes.
func _begin() -> void:
	if not Bench.enabled or Bench.args.has("intro"):
		_intro()
	if not Bench.enabled:
		_fade_help()
	_help.visible = _help_shows()
	_show_hello()


## The help line goes by itself after a while.
func _fade_help() -> void:
	_help_fades = _help.create_tween()
	_help_fades.tween_interval(16.0)
	_help_fades.tween_property(_help, "modulate:a", 0.0, 1.0)


func _intro() -> void:
	_show_start(String(Feed.office().get("name", "Agent Office")), WorldWords.of("Live office · coins, XP and who's waiting on whom"
		if live else "Demo office · coins, XP and who's waiting on whom"))


## The start of every world (the office's _intro, a club's and the school's): its name (`title`) in big capitals and
## `line` under it, for a moment, in the middle of the safe area and clear of what the HUD shows (_place_start). Taps
## go through it. One start at a time: a new one takes the place of one that still shows.
func _show_start(title: String, line: String) -> void:
	if is_instance_valid(_start):
		_start.free()
	var box := Ui.vbox(4)
	box.name = "Start"
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var t := Ui.label(Hebrew.say(title).to_upper(), "Big")
	t.name = "StartName"
	t.add_theme_font_size_override("font_size", START_SIZE)
	t.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.5))
	t.add_theme_constant_override("shadow_offset_y", 3)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(t)
	var sub := Ui.label(line, "Heading")
	sub.name = "StartLine"
	sub.add_theme_color_override("font_color", Ui.MINT)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(sub)
	root.add_child(box)
	_start = box
	_place_start()
	box.modulate.a = 0.0
	var tw := box.create_tween()
	# placed again once the HUD's parts have their places (a world's cards come after its start), and as it shows
	tw.tween_callback(_place_start)
	tw.tween_interval(0.6)
	tw.tween_callback(_place_start)
	tw.tween_property(box, "modulate:a", 1.0, 0.4)
	tw.tween_interval(2.0)
	tw.tween_property(box, "modulate:a", 0.0, 0.5)
	tw.tween_callback(func() -> void:
		box.queue_free()
		ticker.intro())


## The start shows (_show_start: the world's name and its line, its first seconds), or will, once the world is there
## (opening). A part that comes later and stands in the middle of the screen waits for it, as the padel invite does
## (PadelOffice._place_invite): the start keeps clear of what the HUD shows as it is placed, and the parts that come
## after would stand over it.
func starting() -> bool:
	return opening() or is_instance_valid(_start)


## Fits the start (_show_start) to the screen as it is now and places it: the name in the biggest letters and the
## fewest lines that leave the start a place clear of what the HUD shows, centred across the safe area and as near
## its middle as it can be (start_spot), the HUD's edge from each side. The tries, in turn: one line, from START_SIZE
## down to START_SMALLEST (a name a little too wide); wrapped, from START_SIZE down to START_FLOOR, in at most
## START_LINES lines; at START_FLOOR, fewer lines, the last one ending in an ellipsis. With no clear place even so (a
## small phone on its side), try the space beside the match card before centring the start. The line under the name
## wraps where it is too wide.
func _place_start() -> void:
	if not is_instance_valid(_start) or _start.is_queued_for_deletion():
		return
	var vp := root.get_viewport_rect().size
	var ins := Layout.insets
	var edge := 8.0 if Layout.phone else 16.0
	var area := Rect2(ins.x + edge, ins.y + edge, vp.x - ins.x - ins.z - 2.0 * edge, vp.y - ins.y - ins.w - 2.0 * edge)
	_fit_start(area, _start_taken(), Layout.phone and Layout.landscape)


func _fit_start(area: Rect2, taken: Array[Rect2], try_side: bool) -> void:
	var t := _start.get_node("StartName") as Label
	var sub := _start.get_node("StartLine") as Label
	var most := area.size.x
	sub.autowrap_mode = TextServer.AUTOWRAP_OFF
	sub.custom_minimum_size.x = 0.0
	if sub.get_minimum_size().x > most:
		sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		sub.custom_minimum_size.x = most
		sub.size.x = most
	sub.update_minimum_size()
	var tries: Array[Vector2i] = []   # (letters in px, the most lines: 0 for one line only)
	for px in range(START_SIZE, START_SMALLEST - 1, -1):
		tries.append(Vector2i(px, 0))
	for px in range(START_SIZE, START_FLOOR - 1, -1):
		tries.append(Vector2i(px, START_LINES))
	for n in range(START_LINES - 1, 0, -1):
		tries.append(Vector2i(START_FLOOR, n))
	for i in tries.size():
		var need := _start_form(t, tries[i].x, tries[i].y, most)
		if tries[i].y == 0 and need > 1:
			continue
		if tries[i].y > 0 and need > tries[i].y and tries[i].x > START_FLOOR:   # too many lines: smaller letters first
			continue
		var at: Variant = start_spot(_start.get_combined_minimum_size(), area, taken)
		if at == null and i == tries.size() - 1 and try_side:
			# A Watch button leaves too little height below the score on a narrow landscape phone.
			# Find the free column beside the cards and wrap both lines to its width.
			var left := area.position.x
			var right := area.end.x
			var mid := area.get_center()
			for rect: Rect2 in taken:
				if rect.position.y > mid.y + 24 or rect.end.y < mid.y - 24:
					continue
				if rect.get_center().x < mid.x:
					left = maxf(left, rect.end.x + START_GAP + 1.0)
				else:
					right = minf(right, rect.position.x - START_GAP - 1.0)
			if right - left >= 160.0 and right - left < most:
				_fit_start(Rect2(left, area.position.y, right - left, area.size.y), taken, false)
				return
		if at != null or i == tries.size() - 1:
			_start.position = at if at != null else area.get_center() - _start.get_combined_minimum_size() / 2.0
			_start.reset_size()
			_start.queue_sort()   # its labels to its size: a try's bigger letters left them wider
			return


## The start's name `t` in `px` letters: on one line where it fits in `most`, else (with `lines` more than 0) wrapped
## in `most` in at most `lines` lines, the last one ending in an ellipsis where the name needs more. Returns the lines
## the name needs in these letters (1 where it fits on one line).
static func _start_form(t: Label, px: int, lines: int, most: float) -> int:
	t.add_theme_font_size_override("font_size", px)
	t.autowrap_mode = TextServer.AUTOWRAP_OFF
	t.custom_minimum_size.x = 0.0
	t.max_lines_visible = -1
	t.text_overrun_behavior = TextServer.OVERRUN_NO_TRIMMING
	t.update_minimum_size()
	if t.get_minimum_size().x <= most:
		return 1
	if lines == 0:
		return 2
	t.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	t.custom_minimum_size.x = most
	t.size.x = most
	var need := t.get_line_count()
	t.max_lines_visible = lines
	t.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	t.update_minimum_size()
	return need


## Where a start of `size` goes in `area` (the safe area, the HUD's edge from each side): centred across the area,
## and down it as near its middle as it can be without coming within START_GAP of any of `taken` (the HUD's parts);
## null where no place is clear.
static func start_spot(size: Vector2, area: Rect2, taken: Array[Rect2]) -> Variant:
	if size.x > area.size.x + 0.5 or size.y > area.size.y + 0.5:
		return null
	var x := area.position.x + (area.size.x - size.x) / 2.0
	var mid := area.position.y + (area.size.y - size.y) / 2.0
	var near: Array[Rect2] = []   # the parts across the start's width, with the gap around them
	for r: Rect2 in taken:
		if r.position.x < x + size.x + START_GAP and r.end.x > x - START_GAP:
			near.append(r.grow(START_GAP))
	var ys: Array[float] = [mid]
	for r: Rect2 in near:
		ys.append(r.end.y)
		ys.append(r.position.y - size.y)
	ys.sort_custom(func(a: float, b: float) -> bool: return absf(a - mid) < absf(b - mid))
	for y: float in ys:
		if y < area.position.y - 0.5 or y + size.y > area.end.y + 0.5:
			continue
		var at := Rect2(Vector2(x, y), size)
		if near.all(func(r: Rect2) -> bool: return not r.intersects(at)):
			return Vector2(x, y)
	return null


## What the HUD shows that the start keeps clear of: the place of each of its parts in sight (a label, a button, a
## panel, a picture; the connection pill too), but the start's own, the toasts (they come and go) and anything as big
## as half the screen (a panel over it).
func _start_taken() -> Array[Rect2]:
	var vp := root.get_viewport_rect().size
	var out: Array[Rect2] = []
	var parts: Array[Node] = find_children("*", "Control", true, false)
	if status_pill != null:
		parts.append(status_pill)
	for n: Node in parts:
		var c := n as Control
		if c == _start or _start.is_ancestor_of(c) or c == toasts or toasts.is_ancestor_of(c) or not c.is_visible_in_tree():
			continue
		if not (c is Label or c is Button or c is RichTextLabel or c is TextureRect or c is PanelContainer):
			continue
		var r := c.get_global_rect()
		if r.size.x < 1.0 or r.size.y < 1.0 or r.get_area() > 0.5 * vp.x * vp.y:
			continue
		out.append(r)
	return out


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
		KEY_O:
			if board != null:
				toggle_panel("board")
			else:
				done = false
		KEY_SPACE:
			clap()
		KEY_H:
			_toggle_help()
		KEY_0, KEY_1, KEY_2, KEY_3, KEY_4, KEY_5, KEY_6, KEY_7, KEY_8, KEY_9:
			_open_nth((int(k.keycode - KEY_0) + 9) % 10)   # 1 is the first person, 0 the tenth
		_:
			done = false
	if done:
		root.get_viewport().set_input_as_handled()


## The help line comes back, or goes (H).
func _toggle_help() -> void:
	_help.modulate.a = 1.0 if _help.modulate.a < 0.5 else 0.0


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


## A pill of the middle (_pill_button): on the phone layout a finger finds it a little over and under what is drawn.
class _Pill:
	extends Button

	func _has_point(p: Vector2) -> bool:
		var more := maxf(0.0, TOUCH - size.y) * 0.5 if Layout.phone else 0.0
		return Rect2(Vector2.ZERO, size).grow_individual(0.0, more, 0.0, more).has_point(p)


## The menu button's red dot.
class _Dot:
	extends Control

	func _init() -> void:
		custom_minimum_size = Vector2(9, 9)
		size = Vector2(9, 9)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		draw_circle(Vector2(4.5, 4.5), 4.5, Ui.RED, true, -1.0, true)
