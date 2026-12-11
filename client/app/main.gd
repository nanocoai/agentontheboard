extends Node
## Entry point. The first screen connects to an office (ConnectScreen); the app reopens the last office by itself
## when its sign-in is kept. Then it shows the office from Feed, which Link keeps live.
##   -- --server=<base URL>   connect to this office server at once
##   -- --as=<person id>      with --server: the person to view the office as (an office in auth "none" mode
##                            with impersonate; spec/docs/auth.md)
##   -- --feed=<path>         a feed JSON file instead of a server (spec/v0/feed.schema.json)
##   -- --demo                the demo office (res://demo/feed.json); benchmark runs (--bench, --shots) without
##                            --server, --feed or --connect use it too
##   -- --world=soccer|padel  a sport club's demo instead (WorldTheme.DEMOS; ?world=soccer in a browser)
##   -- --connect             the connect screen, even when a last office is kept (with --shots and
##                            --shot-from=start: screenshots of it)
##   -- --panel=<kind>[:<arg>] open this HUD panel once the office is shown (about, about:parts, menu, card:<id>,
##                            ...: pictures)
##   -- --soccer[=live]       watch the world's soccer match once the office is shown (SoccerWatch.args)
## Keys in the office: E light (Auto, Day, Evening), T TV mode, F full screen, Cmd/Ctrl+Shift+O back to the
## connect screen (not in the office in a browser); the HUD has its own (hud.gd). Esc closes the open panel first,
## then lets go of the person.
## The office in a browser: on an office's own /play page (WebPage.play_office) the app opens that office by itself,
## signed in through the page; the menu's Sign out ends that sign-in, and the connect screen offers only the way back
## in (Sign in, or Try again).
## An invite link (InviteLink) the app was opened with asks on the connect screen instead of reopening the last
## office (unless it names that office); one clicked while the app runs comes from a second copy of the app
## (InstanceLink): the window comes to the front, and over an open office it asks before it leaves (InviteAsk). A
## link that comes while a question is open waits, and asks once that question is answered. After a sign-in in the
## browser the window comes to the front (on a computer): the person was in the browser.

const OFFICE := preload("res://app/office/office.tscn")
const DEMO_FEED := "res://demo/feed.json"
const LIGHT_NEXT := {EveningCycle.Mode.AUTO: EveningCycle.Mode.DAY, EveningCycle.Mode.DAY: EveningCycle.Mode.EVENING,
	EveningCycle.Mode.EVENING: EveningCycle.Mode.AUTO}
const LIGHT_SAYS := {EveningCycle.Mode.AUTO: "Light: the office's own time", EveningCycle.Mode.DAY: "Light: day",
	EveningCycle.Mode.EVENING: "Light: evening"}
const KEPT_PAUSE_S := 1.0  ## how long after an answer the link that waited asks: a second click meant for the
                           ## question just answered must not answer the next one
const WORLD_WAIT_SAYS := "The game opens once everyone is in"   ## the padel game asked for while the people load
## The padel game that waited will not open: the person closed the padel sheet that said so, or opened another panel
## (_process). How to ask again fits both asks (Practice, an invite's Play live): the court that opens that sheet (the
## padel club's words name court 2, as court 1 there is the match court: WorldWords). Two lines, as one would not fit
## an upright phone, shown for WAIT_DROPPED_S (test_padel_world).
const WORLD_WAIT_DROPPED := "The game won't open now.\nTap the court to ask again."
const WAIT_DROPPED_S := 3.0   ## how long the app shows WORLD_WAIT_DROPPED: long enough to read its two lines
const SAY_S := 1.6            ## how long the app shows a line (_say) before it fades, unless the line asks for longer

var _screen: ConnectScreen
var _office: Office
var _status: Label
var _local := false      ## the office comes from a file, not a server
var _said: Label
var _said_tween: Tween
var _mark: Label         ## TV mode's small office name in a corner
var _hud: Hud
var _padel: PadelGame    ## the padel game while it is open (over the office, which waits hidden)
var _padel_waiting := false  ## a padel game asked for before the people (the office's, a club's) are in waits for them
var _padel_wait_opts := {}   ## its options: the last ask's ({}: the game's own defaults, as in the office)
var _padel_note := false     ## the padel sheet says that it waits (_note_padel_wait); it must stay open (_still_waits)
var _ask: InviteAsk      ## over the office: leave it for an invite link's office?
var _kept := ""          ## the last link that came while a question was open: it asks once that one is answered
var autostart := true    ## tests: false, and the app shows the connect screen only (no start link, no last office)
var _play := ""          ## the office in a browser: the office that serves the page ("" in the apps)


func _ready() -> void:
	set_process(false)   # only while a padel game waits with its note (_process)
	if Instance.deciding:
		await Instance.decided   # a second copy of the app, started for a link: the running one may take it
	if Instance.handed_off:
		return   # the copy of the app that runs took this copy's link; this one quits now (InstanceLink)
	Ui.share_emoji()   # before any text: one copy of the emoji font for the whole app
	get_window().canvas_item_default_texture_filter = Ui.emoji_filter()   # a phone's emoji: smooth at text sizes
	get_tree().set_auto_accept_quit(false)   # the close button and Cmd+Q go through AppQuit (_notification)
	_status = _status_pill()
	Link.state_changed.connect(_on_link_state)
	Link.back_from_browser.connect(_back_from_browser)
	Instance.link_received.connect(on_link)
	if not autostart:
		_show_connect()
		return
	start(Bench.parse_user_args(), OS.has_feature("web"))


## The app's start with its options `a` (Bench.parse_user_args). `web`: in a browser, where the options come from
## the page's address (WebPage), a link anyone can send: there ?server= asks "Connect to <office>?" as an invite link
## does, and nothing connects and nothing is kept as the last office before the person says yes (an office they said
## yes to before opens, as the start opens the last office anyway). Tests call it with `web` on.
func start(a: Dictionary, web: bool) -> void:
	if web and not WebPage.play_office().is_empty():
		_play = WebPage.play_office()   # the office's own page: that office, and nothing else
		_show_connect()
		_screen.open_play()
		return
	var server := String(a.get("server", "")).trim_suffix("/")
	if not server.is_empty() and not web:
		# through the connect screen, which shows the sign-in as it goes (a code to check, on phones)
		_show_connect()
		_screen.connect_to(server, true, {"as": String(a.get("as", ""))})
		return
	var page_server := server if web else ""
	if page_server.is_empty() and (a.has("feed") or a.has("demo") or a.has("world") or (Bench.enabled and not a.has("connect"))):
		_open_file(String(a.get("feed", WorldTheme.demo_feed(a, DEMO_FEED))))
		return
	var last := Link.last_office()
	var invite := InviteLink.parse(InviteLink.app_link(page_server) if not page_server.is_empty() else Instance.start_link)
	_show_connect()
	match InviteLink.start_step(invite, last, a.has("connect")):
		"ask":
			_screen.offer_invite(invite, "link")
		"reopen":
			_screen.connect_to(String(last["url"]), false)


## A link clicked while the app runs (InstanceLink). The window comes to the front; the connect screen asks about
## it, and over an open office InviteAsk asks first. A link to the office that is open only brings it to the front,
## and a link while a question is open waits until that one is answered (InviteLink.link_step).
func on_link(link: String) -> void:
	var inv := InviteLink.parse(link)
	_to_front()
	match InviteLink.link_step(inv, _asked(), _office != null, "" if _local else Link.base):
		"same":
			print("[invite] the question that is open is about this link's office")
			if _ask == null and _screen != null:
				_screen.offer_invite(inv, "link")   # a clipboard's question about it becomes the link's own
		"wait":
			_kept = link
			print("[invite] waits (link): a question about another link is open")
		"ask":
			_show_connect()
			_screen.offer_invite(inv, "link")
		"say":
			_say(String(inv["error"]))
		"here":
			_say("You are in %s" % Link.office_name())
		"ask_over":
			_ask_over(String(inv["office"]))


## The office the open question is about (over the office, or on the connect screen); "" when none is open.
func _asked() -> String:
	if _ask != null:
		return _ask.office
	return _screen.invite_office() if _screen != null else ""


## A question about a link was answered (or went with the office): the link that waited meanwhile asks
## KEPT_PAUSE_S later.
func _ask_kept() -> void:
	if not _kept.is_empty():
		get_tree().create_timer(KEPT_PAUSE_S).timeout.connect(_on_kept)


func _on_kept() -> void:
	var link := _kept
	_kept = ""
	if not link.is_empty():
		on_link(link)   # it waits again when another question is open by now


## Over the open office: "Leave <office> and connect to <other>?" (InviteAsk); Connect goes to the connect screen
## and connects to the other office.
func _ask_over(office: String) -> void:
	var here := String(Feed.office().get("name", "")) if not Feed.office().is_empty() else ""
	_ask = InviteAsk.new(here, office)
	_ask.name = "InviteAsk"
	add_child(_ask)
	_ask.answered.connect(func(yes: bool) -> void:
		_ask = null
		if yes and _office != null:
			_leave_office()
			_screen.connect_to(office, true)
		_ask_kept())


## The window to the front (a link clicked in another app); where the system does not allow that, it asks for
## attention (the Dock icon bounces, the taskbar button flashes).
func _to_front() -> void:
	var w := get_window()
	if w.mode == Window.MODE_MINIMIZED:
		w.mode = Window.MODE_WINDOWED
	w.grab_focus()
	w.request_attention()


## The sign-in came back from the browser: on a computer the app comes to the front, so the person sees the office
## open (a phone's system does not let an app do that; a browser tab is where the person is already).
func _back_from_browser() -> void:
	if OS.has_feature("mobile") or OS.has_feature("web") or DisplayServer.get_name() == "headless":
		return
	print("[connect] signed in in the browser: the window comes to the front")
	if not get_window().has_focus():
		_to_front()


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


## The connect screen, with an address and a message (after the office ended the connection). `problem` picks the
## next step, as Link.open's: sign_in (the office ended this sign-in) offers Sign in, anything else Try again; the
## office in a browser offers them on its own screen (ConnectScreen.play_stopped).
func _show_connect(url := "", msg := "", problem := "") -> void:
	if _screen == null:
		_screen = ConnectScreen.new()
		_screen.name = "Connect"
		_screen.opened.connect(func() -> void:
			# a link that came while this office was opening still gets its answer: asked again, over the office
			var asked := _screen.invite_office()
			_local = false
			_show_office()
			if not asked.is_empty():
				on_link(InviteLink.app_link(asked)))
		_screen.demo_chosen.connect(func() -> void: _open_file(DEMO_FEED))
		_screen.invite_answered.connect(func(_yes: bool) -> void: _ask_kept())
		add_child(_screen)
		if not _play.is_empty():
			_screen.play_mode(_play)
	if not _play.is_empty():
		if not msg.is_empty():
			_screen.play_stopped(msg, problem == "sign_in")
	elif not url.is_empty() or not msg.is_empty():
		_screen.prefill(url, msg, not msg.is_empty(), problem)
	WebPage.shown("connect")


func _show_office() -> void:
	if _screen != null:
		_screen.queue_free()
		_screen = null
	Packs.ensure(Feed.office().get("packs", []))
	_office = WorldTheme.instantiate(Feed.office(), OFFICE)   # the office, or a sport world (its theme and layout)
	_office.name = "Office"
	_office.live = not _local
	add_child(_office)
	OfficeActions.local = _local
	_hud = WorldTheme.hud(Feed.office())   # the office's HUD, or the world's (WorldHud)
	_hud.name = "Hud"
	_hud.office = _office
	_hud.live = not _local
	_hud.status_pill = _status
	if OS.is_debug_build() and Bench.args.has("status"):   # pictures (-- --status): the connection pill, reconnecting
		_status.text = "Reconnecting…"
		_status.visible = true
	add_child(_hud)
	_hud.light_requested.connect(_next_light)
	_hud.tv_requested.connect(func() -> void: _set_tv(not _office.camera_rig.tv))
	_hud.leave_requested.connect(func() -> void: _leave_office())
	_hud.sign_out_requested.connect(func() -> void: Link.sign_out())   # its end comes back as signed_out
	_hud.padel_requested.connect(open_padel)
	SoccerWatch.hook(self, _office, _hud)   # the soccer club's "Watch the match" button and the watch
	move_child(_status.get_parent(), -1)
	_office.person_picked.connect(func(id: String) -> void:
		if id.is_empty():
			if _hud.panel_kind() == "card":
				_hud.close_panel()
			return
		_hud.open_panel("card", id))
	_office.room_picked.connect(_on_room_picked)
	# padel in the office and in the padel club: the court's sign, bubbles over desks, the invite card, the champion's
	# crown (--fx-off=padel leaves it out, to measure what it costs)
	if not Bench.fx_off("padel") and PadelOffice.plays_in(_office):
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
	if Bench.args.has("soccer"):
		SoccerWatch.open_over.call_deferred(self, _office, _hud, SoccerWatch.args(Bench.args))
	if Bench.args.has("panel"):
		var p := String(Bench.args["panel"]).split(":", true, 1)
		_hud.open_panel.call_deferred(p[0], p[1] if p.size() > 1 else "")
	if _padel_waiting:
		_note_padel_wait()   # asked for as the office came on screen, before its HUD was made (a headless one does so)


## A click on a room (as the web's): the shop booth opens the shop, the meeting room its card, and a focus room
## comes close (a second click on it goes back).
func _on_room_picked(id: String) -> void:
	var rig := _office.camera_rig
	if _office is SportWorld:   # a sport world's clubhouse: its shop and its board
		var what := (_office as SportWorld).click_of(id)
		if not what.is_empty():
			_hud.open_panel(what)
		return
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
## the game has the whole machine; it comes back as it was. While the people are not in yet (the office's, or a sport
## world's), it opens once they are (Office.when_in), as the soccer match view does: its arena and its players are made
## on the main thread, and on a first start, while the loads fill the worker threads, that can freeze Godot 4.7.2
## (decision 98; the office's own game waits so since decision 100). Meanwhile the padel sheet says so
## (_note_padel_wait), a new ask's options replace the last, and the person's last action wins: when they close the
## sheet, open another panel or leave, the game does not open by itself later (_still_waits); the app says so on a
## close or another panel (WORLD_WAIT_DROPPED), not on leaving. With the people in, it opens at once, as it always has.
func open_padel(opts: Dictionary) -> void:
	if _padel != null or _office == null:
		return
	if _office.when_in(&"padel", _padel_in):
		_padel_waiting = true
		_padel_wait_opts = opts
		_say(WORLD_WAIT_SAYS)
		if _hud != null:   # else _show_office notes it, once the HUD is made
			_note_padel_wait()
		return
	_end_padel_wait()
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


## The people are in (Office.when_in): the game that waits opens, unless the person did something else
## meanwhile (this comes before the frame's _process could see it: then the app says so here).
func _padel_in() -> void:
	var waiting := _padel_waiting
	var opts := _padel_wait_opts
	var wanted := _still_waits()
	_end_padel_wait()
	if not waiting:
		return   # dropped before (the sheet closed, another panel, leaving), or a second call
	if wanted:
		open_padel(opts)
	else:
		_say_wait_dropped()   # the sheet closed, or another panel came, in this very frame


## The padel sheet says that the game waits (Hud.show_game_waits): it opens for it, or stays open when the ask came
## from it (PadelSheet). From now on it must stay the open panel (if it shows: else the game opens once the people are
## in, as before).
func _note_padel_wait() -> void:
	if not _padel_waiting or _hud == null:
		return
	_hud.show_game_waits(true)
	_padel_note = _hud.game_wait_shown()
	set_process(_padel_note)


## Whether the person still waits for the game: the padel sheet that says so is still open (not closed, not another
## panel), or no note was shown.
func _still_waits() -> bool:
	return not _padel_note or (_hud != null and _hud.game_wait_shown())


## No game waits any more (it opens, or the person did something else): the sheet's note goes.
func _end_padel_wait() -> void:
	_padel_waiting = false
	_padel_wait_opts = {}
	_padel_note = false
	set_process(false)
	if _hud != null and _hud.game_waits:
		_hud.show_game_waits(false)


## While a padel game waits with its note: the sheet closed, or another panel in its place, drops it, and the app
## says that the game will not open now, and how to ask again.
func _process(_delta: float) -> void:
	if not _still_waits():
		_end_padel_wait()
		_say_wait_dropped()


## The app says that the padel game that waited will not open now, and how to ask again, in the place's own words (the
## padel club's name court 2), long enough to read its two lines (WAIT_DROPPED_S).
func _say_wait_dropped() -> void:
	_say(WorldWords.of(WORLD_WAIT_DROPPED), WAIT_DROPPED_S)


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


## Back to the connect screen (another office, or after the office ended this sign-in: `msg` says why, and `problem`
## picks the card's next step, as Link.open's).
func _leave_office(msg := "", problem := "") -> void:
	var url := Link.base
	if _ask != null:
		_ask.queue_free()
		_ask = null
		_ask_kept()
	_end_padel_wait()   # a padel game that waits for the people goes with the office or the club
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
	_show_connect(url, msg, problem)


func _on_link_state(state: String, msg: String) -> void:
	if _office == null or _local:
		_status.visible = false
		return
	match state:
		"signed_out", "error":
			_leave_office(msg, "sign_in" if state == "signed_out" else "")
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


## A short line at the bottom of the screen that fades out (what a key just did): shown for `seconds` (SAY_S, unless
## a line needs longer to read), then gone in 0.5 s.
func _say(text: String, seconds := SAY_S) -> void:
	if _said == null:
		_said = Label.new()
		_said.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER   # two lines centred in the pill (one fills it)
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
	_said_tween.tween_interval(seconds)
	_said_tween.tween_property(_said, "modulate:a", 0.0, 0.5)


func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey and event.pressed and not event.echo):
		return
	var k := event as InputEventKey
	if _office == null:
		return
	if k.keycode == KEY_O and k.shift_pressed and (k.meta_pressed or k.ctrl_pressed):
		if _play.is_empty():   # the office in a browser has no other office to go to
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
		_say(WorldWords.of("TV mode follows the office's own time"))
		return
	var next: EveningCycle.Mode = LIGHT_NEXT[ev.mode]
	ev.choose(next)
	_say(WorldWords.of(LIGHT_SAYS[next]))


func _set_tv(on: bool) -> void:
	_office.set_tv_mode(on)
	_tv_mark(on)
	if _hud != null:
		_hud.set_tv(on)
