extends Node
## Entry point. The first screen connects to an office (ConnectScreen); the app reopens the last office by itself
## when its sign-in is kept. Then it shows the office from Feed, which Link keeps live.
##   -- --server=<base URL>   connect to this office server at once
##   -- --as=<person id>      with --server: the person to view the office as (an office in auth "none" mode
##                            with impersonate; spec/docs/auth.md)
##   -- --feed=<path>         a feed JSON file instead of a server (spec/v0/feed.schema.json)
##   -- --demo                the demo office (res://demo/feed.json); benchmark runs (--bench, --shots) without
##                            --server, --feed or --connect use it too
##   -- --connect             the connect screen, even when a last office is kept (with --shots and
##                            --shot-from=start: screenshots of it)
##   -- --panel=<kind>[:<arg>] open this HUD panel once the office is shown (about, about:parts, menu, card:<id>,
##                            ...: pictures)
## Keys in the office: E light (Auto, Day, Evening), T TV mode, F full screen, Cmd/Ctrl+Shift+O back to the
## connect screen; the HUD has its own (hud.gd). Esc closes the open panel first, then lets go of the person.

const OFFICE := preload("res://app/office/office.tscn")
const DEMO_FEED := "res://demo/feed.json"
const LIGHT_NEXT := {EveningCycle.Mode.AUTO: EveningCycle.Mode.DAY, EveningCycle.Mode.DAY: EveningCycle.Mode.EVENING,
	EveningCycle.Mode.EVENING: EveningCycle.Mode.AUTO}
const LIGHT_SAYS := {EveningCycle.Mode.AUTO: "Light: the office's own time", EveningCycle.Mode.DAY: "Light: day",
	EveningCycle.Mode.EVENING: "Light: evening"}

var _screen: ConnectScreen
var _office: Office
var _status: Label
var _local := false      ## the office comes from a file, not a server
var _said: Label
var _said_tween: Tween
var _mark: Label         ## TV mode's small office name in a corner
var _hud: Hud
var _padel: PadelGame    ## the padel game while it is open (over the office, which waits hidden)


func _ready() -> void:
	Ui.share_emoji()   # before any text: one copy of the emoji font for the whole app
	get_window().canvas_item_default_texture_filter = Ui.emoji_filter()   # a phone's emoji: smooth at text sizes
	get_tree().set_auto_accept_quit(false)   # the close button and Cmd+Q go through AppQuit (_notification)
	_status = _status_pill()
	Link.state_changed.connect(_on_link_state)
	Bench.ready_marked.connect(func() -> void: _web_event("ready"))
	var a := Bench.parse_user_args()
	var server := String(a.get("server", "")).trim_suffix("/")
	if not server.is_empty():
		# connect quietly first so zero-auth / cookie-auth / kept-token starts never flash the URL dialog;
		# ConnectScreen reveals itself automatically if sign-in is required or connecting fails.
		_show_connect("", "", not a.has("connect"))
		_screen.connect_to(server, true, {"as": String(a.get("as", ""))})
		return
	if a.has("feed") or a.has("demo") or (Bench.enabled and not a.has("connect")):
		_open_file(String(a.get("feed", DEMO_FEED)))
		return
	var last := Link.last_office()
	var auto_last := not last.is_empty() and not a.has("connect")
	_show_connect("", "", auto_last)
	if auto_last:
		_screen.connect_to(String(last["url"]), false)


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		AppQuit.quit(get_tree())


func _open_file(path: String) -> void:
	if not path.begins_with("res://") and not path.begins_with("user://") and not path.is_absolute_path():
		path = ProjectSettings.globalize_path("res://").path_join("..").path_join(path).simplify_path()
	if Feed.load_file(path) != OK:
		push_error("main: no feed at %s" % path)
		_show_connect("", "Cannot open the feed file %s." % path)
		return
	_local = true
	_show_office()


func _show_connect(url := "", msg := "", hidden := false) -> void:
	if _screen == null:
		_screen = ConnectScreen.new()
		_screen.name = "Connect"
		_screen.visible = not hidden
		_screen.opened.connect(func() -> void:
			_local = false
			_show_office())
		_screen.demo_chosen.connect(func() -> void: _open_file(DEMO_FEED))
		_screen.needs_attention.connect(func() -> void: _web_event("connect"))
		add_child(_screen)
	elif not hidden:
		_screen.visible = true
	if not url.is_empty() or not msg.is_empty():
		_screen.prefill(url, msg, not msg.is_empty())
	if not hidden:
		_web_event("connect")


func _web_event(kind: String) -> void:
	if OS.has_feature("web") and Engine.has_singleton("JavaScriptBridge"):
		JavaScriptBridge.eval("window.dispatchEvent(new CustomEvent('agent-office:%s'))" % kind)


func _show_office() -> void:
	if _screen != null:
		_screen.queue_free()
		_screen = null
	Packs.ensure(Feed.office().get("packs", []))
	_office = OFFICE.instantiate()
	_office.name = "Office"
	_office.live = not _local
	add_child(_office)
	OfficeActions.local = _local
	_hud = Hud.new()
	_hud.name = "Hud"
	_hud.office = _office
	_hud.live = not _local
	add_child(_hud)
	_hud.light_requested.connect(_next_light)
	_hud.tv_requested.connect(func() -> void: _set_tv(not _office.camera_rig.tv))
	_hud.leave_requested.connect(func() -> void: _leave_office())
	_hud.padel_requested.connect(open_padel)
	move_child(_status.get_parent(), -1)
	_office.person_picked.connect(func(id: String) -> void:
		if id.is_empty():
			if _hud.panel_kind() == "card":
				_hud.close_panel()
			return
		_hud.open_panel("card", id))
	_office.room_picked.connect(_on_room_picked)
	# padel in the office: the court's sign, bubbles over desks, the invite card, the champion's crown
	# (--fx-off=padel leaves it out, to measure what it costs)
	if not Bench.fx_off("padel"):
		var po := PadelOffice.new()
		po.setup(_office, _hud)
		_hud.root.add_child(po)
		_hud.root.move_child(po, 0)
		_office.on_screen.connect(po.refresh)
		_office.people_ready.connect(po.refresh)
	_tv_mark(Bench.args.has("tv"))
	_hud.set_tv(Bench.args.has("tv"))
	if Bench.args.has("padel"):
		open_padel.call_deferred(padel_args(Bench.args))
	if Bench.args.has("panel"):
		var p := String(Bench.args["panel"]).split(":", true, 1)
		_hud.open_panel.call_deferred(p[0], p[1] if p.size() > 1 else "")


## A click on a room (as the web's): the shop booth opens the shop, the meeting room its card, and a focus room
## comes close (a second click on it goes back).
func _on_room_picked(id: String) -> void:
	var rig := _office.camera_rig
	if id == "shop":
		_hud.open_panel("shop")
		return
	match String(_office.room_by_id(id).get("purpose", "")):
		"meeting":
			rig.follow(null)
			_hud.open_panel("meeting")
		"court":
			if PadelOffice.enabled():
				_hud.open_panel("padel")
		"focus":
			var cam := "room_" + id
			_hud.let_go()
			if rig.room_view != cam:
				rig.view_room(cam)


## The padel game, full screen (opts: PadelGame.open). The office waits under it: hidden, paused and not drawn, so
## the game has the whole machine; it comes back as it was.
func open_padel(opts: Dictionary) -> void:
	if _padel != null or _office == null:
		return
	var layer := CanvasLayer.new()
	layer.name = "PadelLayer"
	layer.layer = 8
	add_child(layer)
	_padel = PadelGame.new()
	_padel.name = "Padel"
	_padel.office = _office
	layer.add_child(_padel)
	_padel.finished.connect(_close_padel)
	_hud.close_panel()
	_hud.visible = false
	_office.visible = false
	_office.process_mode = Node.PROCESS_MODE_DISABLED
	get_viewport().disable_3d = true
	_padel.open(opts)
	Bench.milestone("padel_open", {"mode": String(opts.get("mode", "menu")), "match": String(opts.get("match", ""))})


func _close_padel() -> void:
	if _padel == null:
		return
	var layer := _padel.get_parent()
	_padel = null
	layer.queue_free()
	get_viewport().disable_3d = false
	if _office != null:
		_office.visible = true
		_office.process_mode = Node.PROCESS_MODE_INHERIT
	if _hud != null:
		_hud.visible = true
		_hud.refresh()
	Bench.milestone("padel_closed", {})


## The game from the command line (tests, pictures, the benchmark): --padel=menu|2p|cpu|demo|live, with
## --padel-match, --padel-vs, --padel-host, --padel-bet, --padel-seed, --padel-ghost, --padel-bot, --padel-wait.
static func padel_args(a: Dictionary) -> Dictionary:
	var m := String(a.get("padel", "menu"))
	var o := {"mode": m if m != "live" else "cpu", "live": m == "live"}
	for k: String in ["match", "vs", "host", "me"]:
		if a.has("padel-" + k):
			o[k] = String(a["padel-" + k])
	if a.has("padel-bet"):
		o["bet"] = int(a["padel-bet"])
	if a.has("padel-seed"):
		o["seed"] = int(a["padel-seed"])
	if a.has("padel-wait"):
		o["wait_min"] = float(a["padel-wait"])
	o["ghost"] = a.has("padel-ghost")
	o["bot"] = a.has("padel-bot")
	return o


## Back to the connect screen (another office, or after the office ended this sign-in).
func _leave_office(msg := "") -> void:
	var url := Link.base
	_close_padel()
	_tv_mark(false)
	if _hud != null:
		_hud.queue_free()
		_hud = null
	if _office != null:
		_office.queue_free()
		_office = null
	Link.close()
	Feed.clear()
	_local = false
	_status.visible = false
	_show_connect(url, msg)


func _on_link_state(state: String, msg: String) -> void:
	if _office == null or _local:
		_status.visible = false
		return
	match state:
		"signed_out", "error":
			_leave_office(msg)
		"reconnecting", "polling":
			_status.text = "Reconnecting…" if state == "reconnecting" else "Offline: updates every 15 s"
			_status.visible = true
		_:
			_status.visible = false


func _status_pill() -> Label:
	var hud := CanvasLayer.new()
	hud.name = "StatusLayer"
	hud.layer = 10
	add_child(hud)
	var l := Label.new()
	l.visible = false
	l.add_theme_font_size_override("font_size", 16)
	l.add_theme_color_override("font_color", Color(0.95, 0.96, 0.98))
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.08, 0.1, 0.15, 0.82)
	sb.set_corner_radius_all(14)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	l.add_theme_stylebox_override("normal", sb)
	l.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 16)
	l.grow_horizontal = Control.GROW_DIRECTION_BOTH
	hud.add_child(l)
	return l


## TV mode shows the office's name small in a corner, and nothing else but the office.
func _tv_mark(on: bool) -> void:
	if _mark == null:
		_mark = Label.new()
		_mark.add_theme_font_size_override("font_size", 15)
		_mark.add_theme_color_override("font_color", Color(1, 1, 1, 0.55))
		_mark.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.45))
		_mark.add_theme_constant_override("shadow_offset_y", 1)
		_status.get_parent().add_child(_mark)
	_mark.text = Feed.office().get("name", "Agent Office") if not Feed.office().is_empty() else "Agent Office"
	_mark.reset_size()
	_mark.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 18)
	_mark.visible = on


## A short line at the bottom of the screen that fades out (what a key just did).
func _say(text: String) -> void:
	if _said == null:
		_said = Label.new()
		_said.add_theme_font_size_override("font_size", 18)
		_said.add_theme_color_override("font_color", Color(0.95, 0.96, 0.98))
		var sb := StyleBoxFlat.new()
		sb.bg_color = Color(0.08, 0.1, 0.15, 0.82)
		sb.set_corner_radius_all(14)
		sb.content_margin_left = 16
		sb.content_margin_right = 16
		sb.content_margin_top = 7
		sb.content_margin_bottom = 7
		_said.add_theme_stylebox_override("normal", sb)
		_status.get_parent().add_child(_said)
	_said.text = text
	_said.reset_size()
	_said.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 28)
	_said.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_said.modulate.a = 1.0
	_said.visible = true
	if _said_tween:
		_said_tween.kill()
	_said_tween = create_tween()
	_said_tween.tween_interval(1.6)
	_said_tween.tween_property(_said, "modulate:a", 0.0, 0.5)


func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey and event.pressed and not event.echo):
		return
	var k := event as InputEventKey
	if _office == null:
		return
	if k.keycode == KEY_O and k.shift_pressed and (k.meta_pressed or k.ctrl_pressed):
		_leave_office()
		return
	match k.keycode:
		KEY_E:
			_next_light()
		KEY_T:
			_set_tv(not _office.camera_rig.tv)
		KEY_A, KEY_B, KEY_C:
			# the feel (the web's keys A, B, C): how big the moments are
			if _office.director and not (k.meta_pressed or k.ctrl_pressed):
				var f := OS.get_keycode_string(k.keycode)
				_office.director.set_feel(f)
				_say("Feel %s: %s" % [f, OfficeDirector.FEELS[f]["name"]])
		KEY_ESCAPE:
			if _office.camera_rig.following != null or not _office.camera_rig.room_view.is_empty():
				_office.camera_rig.follow(null)
				_office.camera_rig.view_room("")
		KEY_F:
			var w := get_window()
			w.mode = Window.MODE_WINDOWED if w.mode == Window.MODE_FULLSCREEN else Window.MODE_FULLSCREEN


## E or the menu: the light goes Auto, Day, Evening.
func _next_light() -> void:
	var ev := _office.get_node("Evening") as EveningCycle
	if ev.follow_clock:
		_say("TV mode follows the office's own time")
		return
	var next: EveningCycle.Mode = LIGHT_NEXT[ev.mode]
	ev.choose(next)
	_say(LIGHT_SAYS[next])


func _set_tv(on: bool) -> void:
	_office.set_tv_mode(on)
	_tv_mark(on)
	if _hud != null:
		_hud.set_tv(on)
