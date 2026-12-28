extends Node
## Entry point. The first screen connects to an office (ConnectScreen); the app reopens the last office by itself
## when its sign-in is kept. Then it shows the office from Feed, which Link keeps live.
##   -- --server=<base URL>   connect to this office server at once
##   -- --as=<person id>      with --server: the person to view the office as (an office in auth "none" mode
##                            with impersonate; spec/docs/auth.md)
##   -- --feed=<path>         a feed JSON file instead of a server (spec/v0/feed.schema.json)
##   -- --demo                the demo office (res://demo/feed.json); benchmark runs (--bench, --shots) without
##                            --server, --feed or --connect use it too
##   -- --worlds              browse and create worlds on this device
##   -- --world=skyline       open Skyline Office (also marina, summit)
##   -- --world=garden        preview a Butterfly Garden locally in a school build
##   -- --world=soccer|padel  a sport club's demo instead (WorldTheme.DEMOS; ?world=soccer in a browser)
##   -- --start-demo=<world>  that world's demo, only at a start with no world to open (no invite link, no last office
##                            kept, no sign-in to go on with): the owner's school app opens the classroom's (start_demo)
##   -- --connect             the connect screen, even when a last office is kept (with --shots and
##                            --shot-from=start: screenshots of it)
##   -- --panel=<kind>[:<arg>] open this HUD panel once the office is shown (about, about:parts, menu, card:<id>,
##                            ...: pictures)
##   -- --kickoff[=soccer]  quick 4v4 at Summit (or the daytime stadium); with --server go to its team picker
##   -- --soccer[=live]       watch the world's soccer match once the office is shown (SoccerWatch.args)
## Keys in the office: E light (Auto, Day, Evening), T TV mode, F full screen, Cmd/Ctrl+Shift+O back to the
## connect screen (not in the office in a browser); the HUD has its own (hud.gd). Esc closes the open panel first,
## then lets go of the person. Android's Back does what Esc does (AppBack, _on_back).
## The office in a browser: on an office's own /play page (WebPage.play_office) the app opens that office by itself,
## signed in through the page; the menu's Sign out ends that sign-in, and the connect screen offers only the way back
## in (Sign in, or Try again). Until the office is drawn, or the app needs the person, the page's own loading screen
## stays over the app.
## An invite link (InviteLink) the app was opened with asks on the connect screen instead of reopening the last
## office (unless it names that office); one clicked while the app runs comes from a second copy of the app
## (InstanceLink): the window comes to the front, and over an open office it asks before it leaves (InviteAsk). A
## link that comes while a question is open waits, and asks once that question is answered; an office's link answers a
## question about a hub's page itself. After a sign-in in the browser the window comes to the front (on a computer): the
## person was in the browser. A phone may have ended the app meanwhile: then the app goes on with that sign-in (SignInNote,
## _goes_on).

const WorldGallery := preload("res://app/worlds/world_gallery.gd")
const WorldLibrary := preload("res://app/worlds/world_library.gd")
const GardenHome := preload("res://app/worlds/school/garden_home.gd")
const GardenBook := preload("res://app/worlds/school/garden_book.gd")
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
## What the app says before it makes the padel game: its arena and its players come in one step, which can hold a phone
## still for seconds the first time (_padel_asked).
const PADEL_SAYS := "Getting the court ready…"
## What is said while the app makes a world (_show_office), in the world's own words (WorldWords): by the page in a
## browser, by the app itself elsewhere (OpeningCard).
const OPENING_SAYS := "Getting the office ready. The first time can take a minute."

var _gallery: WorldGallery
var _field_requested := false   ## Friends → Connect skips the clubhouse on the next soccer connection
var _direct_game: KickoffGame
var _library := WorldLibrary.new()
var _gallery_kind := "skyline"
var _return_to_gallery := false
var _garden_from_gallery := false
var _garden_page := {}
var _garden_book := GardenBook.new()
var _garden_home: GardenHome
var _return_to_gardens := false
var _screen: ConnectScreen
var _office: Office
var _opening := false    ## in a browser: the page says which world comes, and the app makes it next (_show_office)
var _status: Label
var _local := false      ## the office comes from a file, not a server
var _demo_at_start := false   ## that file is the demo that the start opened by itself (start_demo; Hud.start_demo)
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
var _kept_soon := false  ## that question is answered: in a moment (KEPT_PAUSE_S) the link that waited asks
var autostart := true    ## tests: false, and the app shows the connect screen only (no start link, no last office)
var _play := ""          ## the office in a browser: the office that serves the page ("" in the apps)
var _back: AppBack       ## Android's Back


func _ready() -> void:
	ReportLog.start()   # for "Report a problem"
	set_process(false)   # only while a padel game waits with its note (_process)
	if Instance.deciding:
		await Instance.decided   # a second copy of the app, started for a link: the running one may take it
	if Instance.handed_off:
		return   # the copy of the app that runs took this copy's link; this one quits now (InstanceLink)
	Ui.share_fallbacks()   # before any text: the app's signs, and one copy of the emoji font for the whole app
	get_window().canvas_item_default_texture_filter = Ui.emoji_filter()   # a phone's emoji: smooth at text sizes
	get_tree().set_auto_accept_quit(false)   # the close button and Cmd+Q go through AppQuit (_notification)
	_back = AppBack.new(get_window())
	_status = _status_pill()
	Link.state_changed.connect(_on_link_state)
	Link.back_from_browser.connect(_back_from_browser)
	Link.person_changed.connect(_on_person_changed)
	Instance.link_received.connect(on_link)
	Instance.sign_in_back.connect(_on_sign_in_back)
	if not autostart:
		_show_connect()
		return
	start(Bench.parse_user_args(), OS.has_feature("web"))


func _exit_tree() -> void:
	ReportLog.stop()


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
		_field_requested = a.has("kickoff")
		_screen.enter(server, {"as": String(a.get("as", ""))})
		return
	var page_server := server if web else ""
	if page_server.is_empty() and not a.has("feed") and a.has("kickoff") and Instance.start_link.is_empty():
		_gallery_kind = "soccer" if a.kickoff == "soccer" else "summit"
		_show_connect()
		_show_worlds()
		_quick_soccer(_gallery_kind)
		return
	if page_server.is_empty() and not a.has("feed") and a.get("world") in ["skyline", "marina", "summit"]:
		_gallery_kind = a.world
		_return_to_gallery = true
		_open_venue(WorldLibrary.make(_gallery_kind))
		return
	if page_server.is_empty() and not a.has("feed") and a.get("world") == "garden" and GardenBook.available():
		_return_to_gardens = true
		_open_garden(GardenBook.new_page())
		return
	if page_server.is_empty() and (a.has("feed") or a.has("demo") or a.has("world") or (Bench.enabled and not a.has("connect") and not a.has("garden-home") and not a.has("worlds"))):
		_open_file(String(a.get("feed", WorldTheme.demo_feed(a, DEMO_FEED))))
		return
	var last := Link.last_office()
	var invite := InviteLink.parse(InviteLink.app_link(page_server) if not page_server.is_empty() else Instance.start_link)
	_show_connect()
	if not web and not a.has("connect") and Instance.start_link.is_empty() and _goes_on(Instance.take_sign_in(), last):
		return
	# A first visit on the school Mac app opens the shared gallery. Existing sessions, explicit
	# demo and garden starts, incoming links and sign-ins keep their normal order.
	var first_visit := OS.has_feature("macos") and OS.has_feature("school") and not OS.has_feature("editor") \
			and not OS.has_feature("garden_home") and last.is_empty() and not a.has("start-demo") and not a.has("garden-home")
	if page_server.is_empty() and not a.has("connect") and Instance.start_link.is_empty() and (a.has("worlds") or first_visit):
		_show_worlds()
		return
	if page_server.is_empty() and not a.has("connect") and Instance.start_link.is_empty() and not a.has("start-demo") \
			and (a.has("garden-home") or (not web and OS.has_feature("garden_home") and last.is_empty())) and GardenBook.available():
		_show_gardens()
		return
	var demo := start_demo(a)
	match InviteLink.start_step(invite, last, a.has("connect"), not demo.is_empty()):
		"ask":
			_screen.offer_invite(invite, "link")
		"reopen":
			_screen.connect_to(String(last["url"]), false)
		"demo":
			_open_file(demo, true)


## The demo that --start-demo=<world> names (the owner's school app: the classroom's), "" for none: a world this build
## opens (WorldTheme.opens) whose demo it holds (WorldTheme.DEMOS). With "" the start shows the connect screen, as in
## any other app.
static func start_demo(a: Dictionary) -> String:
	var kind := String(a.get("start-demo", "")).strip_edges().to_lower()
	var path := String(WorldTheme.DEMOS.get(kind, ""))
	return path if not path.is_empty() and WorldTheme.opens(kind) and FileAccess.file_exists(path) else ""


## The phone ended the app while a person signed in, in the browser (SignInNote): the connect screen goes on with that
## sign-in, or asks, or the office opens whose sign-in had ended well. `link`: the sign-in that came back ("" at a start by
## hand); `last`: the office that the app opens by itself ({} when none). False when there is nothing to go on with.
func _goes_on(link: String, last: Dictionary) -> bool:
	var note := SignInNote.read()
	var next := SignInNote.next(note, link, PhoneKit.kit().sign_in_return(),
		not note.is_empty() and not Link.keychain.kept(note["office"]).is_empty(), not last.is_empty())
	if not String(next["step"]).is_empty():
		print("[connect] the app was closed during the sign-in to %s: %s" % [InviteLink.display(note["office"]), next["step"]])
	match next["step"]:
		"go on":
			_screen.connect_to(note["office"], true, {"again": true})
		"open":
			_screen.connect_to(note["office"], false)
		"ask":
			_screen.offer_sign_in(note)
		"refused":
			SignInNote.clear()
			Link.ask_account_at(String(next.get("ask_account", "")))   # a hub's no to the account: the next one asks
			_screen.offer_sign_in(note, next["why"])
		_:
			return false
	return true


## A sign-in came back to the app that runs, and none waits for it: the phone had ended the app behind the browser, and
## the person opened it by hand since. On the connect screen it goes on; over an open office, or a question, the app asks
## first, as for an invite link to that office.
func _on_sign_in_back() -> void:
	if _screen == null and _office == null:
		return   # the app starts: start() takes it
	var link := Instance.take_sign_in()
	var note := SignInNote.read()
	var next := SignInNote.next(note, link, PhoneKit.kit().sign_in_return(), false, true)
	var step := String(next["step"])
	if step.is_empty():
		return   # another sign-in, or none that the app knows of
	_hide_worlds()
	_hide_gardens()
	if _screen != null and not _screen.busy() and _asked().is_empty():
		_goes_on(link, {})
	elif step == "refused":
		SignInNote.clear()   # a no shows nothing over the office; a hub's no to the account still asks at the next one
		Link.ask_account_at(String(next.get("ask_account", "")))
	else:
		on_link(InviteLink.app_link(note["office"]))


## A link clicked while the app runs (InstanceLink). The window comes to the front; the connect screen asks about
## it, and over an open office InviteAsk asks first. A link to the office that is open only brings it to the front,
## and a link while a question is open waits until that one is answered (InviteLink.link_step). A question about a hub's
## page is answered by the office's link that the page sends: it goes as with No, and the link asks a moment later, as
## one that waited does, so that nothing swaps under a click there either.
func on_link(link: String) -> void:
	_hide_worlds()
	_hide_gardens()
	var inv := InviteLink.parse(link)
	_to_front()
	var step := InviteLink.link_step(inv, _asked(), _office != null or _direct_game != null, "" if _local else Link.base)
	if _kept_soon:   # a question has just gone: no other one comes up in its place before that moment is over
		step = "wait"
	match step:
		"same":
			print("[invite] the question that is open is about this link's office")
			if _ask == null and _screen != null:
				_screen.offer_invite(inv, "link")   # a clipboard's question about it becomes the link's own
		"wait":
			_kept = link
			print("[invite] waits (link): the question before it comes first")
		"done":
			_kept = link
			print("[invite] an office's link came: the question about a page goes")
			if _ask != null:
				_ask.decline()
			else:
				_screen.decline_invite()
		"ask":
			_show_connect()
			_screen.offer_invite(inv, "link")
		"say":
			_say(String(inv["error"]))
		"here":
			_say(WorldWords.sentence("You are in %s" % WorldWords.name_in(Link.office_name())))
		"ask_over":
			_ask_over(String(inv["office"]), String(inv["page"]))


## What the open question is about (InviteLink.target), over the office or on the connect screen; "" when none is open.
func _asked() -> String:
	if _ask != null:
		return _ask.office + _ask.page
	return _screen.invite_target() if _screen != null else ""


## A question about a link was answered (or went with the office): the link that waited meanwhile asks
## KEPT_PAUSE_S later.
func _ask_kept() -> void:
	if not _kept.is_empty():
		_kept_soon = true
		get_tree().create_timer(KEPT_PAUSE_S).timeout.connect(_on_kept)


func _on_kept() -> void:
	var link := _kept
	_kept = ""
	_kept_soon = false
	if not link.is_empty():
		on_link(link)   # it waits again when another question is open by now


## Over the open office: "Leave <office> and connect to <other>?" (InviteAsk); Connect goes to the connect screen
## and connects to the other office. For a hub's page instead (`page`), the yes opens it in the browser and the office
## stays open.
func _ask_over(office: String, page := "") -> void:
	var here := String(Feed.office().get("name", "")) if not Feed.office().is_empty() else ""
	_ask = InviteAsk.new(here, office, page)
	_ask.name = "InviteAsk"
	add_child(_ask)
	_ask.answered.connect(func(yes: bool) -> void:
		_ask = null
		if yes and not page.is_empty():
			ConnectScreen.browse(page)
		elif yes and (_office != null or _direct_game != null):
			# The invite needs Connect in front through sign-in, even when leaving a local game.
			_return_to_gallery = false
			_return_to_gardens = false
			_leave_office()
			_screen.clip_done()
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
	elif what == NOTIFICATION_WM_GO_BACK_REQUEST:
		_on_back()


## Android's Back closes one thing, as Esc does (AppBack), then ends TV mode (it hides every button, and a phone has no
## T key to leave it), and with nothing open puts the app in the background: never a quit.
func _on_back() -> void:
	var friendly := get_node_or_null("KickoffLayer/Kickoff") as KickoffGame
	if friendly != null and _ask == null:
		friendly.back()
		return
	if _gallery != null:
		_gallery.go_back()
		return
	if _garden_home != null:
		_garden_home.go_back()
		return
	if _back != null and _back.close_one():
		return
	if _office != null and _office.camera_rig.tv:
		_set_tv(false)
	else:
		PhoneKit.kit().put_away()


func _show_worlds() -> void:
	if _screen == null or _gallery != null or _garden_home != null or _screen.busy() \
			or not _screen.invite_target().is_empty() or not _play.is_empty():
		return
	_screen.hide()
	_screen.process_mode = Node.PROCESS_MODE_DISABLED
	_field_requested = false
	_gallery = WorldGallery.new()
	_gallery.selected = _gallery_kind
	_gallery.book = _library
	_gallery.hub = _screen.worlds
	_gallery.play.connect(_choose_venue)
	_gallery.kickoff.connect(_quick_soccer)
	_gallery.garden.connect(func() -> void:
		_hide_worlds()
		_show_gardens(true))
	_gallery.back.connect(_hide_worlds)
	add_child(_gallery)
	Bench.milestone("world_gallery")


func _quick_soccer(kind: String) -> void:
	if _gallery != null:
		KickoffGame.open_over(self, _gallery, null, kind == "summit", true)


func _kickoff_connect() -> void:
	_field_requested = true
	if _gallery != null:
		_hide_worlds()
	elif _local and _office is SoccerWorld:
		_return_to_gallery = false
		_leave_office()


## A player who came from Friends has already chosen 4v4. Avoid loading the full club,
## light maps and crowd on a small phone. Normal club links still open the stadium.
func _direct_soccer() -> bool:
	var requested := _field_requested
	_field_requested = false
	if not requested or _local or _screen == null or _screen.invite_target() != "" or not _play.is_empty():
		return false
	var club := Feed.office()
	if WorldTheme.kind_of(club) != "soccer" or not KickoffGame.matches_enabled() or OfficeActions.me().is_empty():
		return false
	OfficeActions.local = false
	_direct_game = KickoffGame.open_over(self, _screen, null, WorldTheme.layout_ref(club) == "soccer:summit", false)
	if _direct_game == null:
		return false
	_direct_game.finished.connect(func(_connect: bool) -> void:
		if _direct_game != null:
			_direct_game = null
			_leave_office())
	return true


func _hide_worlds() -> void:
	if _gallery == null:
		return
	_gallery_kind = _gallery.selected
	_gallery.queue_free()
	_gallery = null
	if _screen != null:
		_screen.process_mode = Node.PROCESS_MODE_INHERIT
		_screen.show()


func _choose_venue(entry: Dictionary) -> void:
	var picked_on := _gallery
	await _drawn()
	if _gallery == null or picked_on != _gallery:
		return
	_hide_worlds()
	_return_to_gallery = true
	_open_venue(entry)


func _open_venue(entry: Dictionary) -> void:
	var data := WorldLibrary.snapshot_for(entry)
	if data.is_empty() or Feed.apply_snapshot(data) != OK:
		_return_to_gallery = false
		_show_connect("", "Could not open the world. Please try again.")
		return
	_local = true
	_demo_at_start = true
	_show_office()


func _show_gardens(from_gallery := false) -> void:
	if _screen == null or _garden_home != null or _screen.busy() or not _screen.invite_target().is_empty() \
			or not _play.is_empty() or not GardenBook.available():
		return
	_screen.hide()
	_screen.process_mode = Node.PROCESS_MODE_DISABLED
	Hebrew.enter("school")
	_garden_from_gallery = from_gallery
	_garden_home = GardenHome.new()
	_garden_home.from_gallery = from_gallery
	_garden_home.book = _garden_book
	_garden_home.play.connect(func(page: Dictionary) -> void: _choose_local("garden", page))
	_garden_home.visit.connect(func(kind: String) -> void: _choose_local(kind))
	_garden_home.back.connect(func() -> void:
		_hide_gardens()
		if from_gallery:
			_show_worlds())
	add_child(_garden_home)
	Bench.milestone("garden_home")


func _hide_gardens() -> void:
	if _garden_home == null:
		return
	Hebrew.leave()
	_garden_home.queue_free()
	_garden_home = null
	if _screen != null:
		_screen.process_mode = Node.PROCESS_MODE_INHERIT
		_screen.show()


func _choose_local(kind: String, page := {}) -> void:
	var picked_on := _garden_home
	await _drawn()
	if _garden_home == null or picked_on != _garden_home:
		return
	_hide_gardens()
	_return_to_gardens = true
	if kind == "garden":
		_open_garden(page)
	else:
		_open_file(WorldTheme.demo_feed({"world": kind}, DEMO_FEED), true)


## A local world is built in memory. Only the small page of garden progress is written to disk.
func _open_garden(page: Dictionary) -> void:
	var data := GardenBook.snapshot_for(page)
	if data.is_empty() or Feed.apply_snapshot(data) != OK:
		_show_connect("", "Could not open the garden. Please try again.")
		return
	_garden_page = page
	_local = true
	_demo_at_start = true
	_show_office()


## Opens the feed in the file at `path` (a demo). `at_start`: the start opened it by itself (start_demo), so its menu
## offers the way to the connect screen (Hud.start_demo).
func _open_file(path: String, at_start := false) -> void:
	if not path.begins_with("res://") and not path.begins_with("user://") and not path.is_absolute_path():
		path = ProjectSettings.globalize_path("res://").path_join("..").path_join(path).simplify_path()
	if Feed.load_file(path) != OK:
		push_error("main: no feed at %s" % path)
		_show_connect("", "Cannot open the feed file %s." % path)
		return
	_local = true
	_demo_at_start = at_start
	_show_office()


## The connect screen, with an address and a message (after the office ended the connection). `problem` picks the
## next step, as Link.open's: sign_in (the office ended this sign-in) offers Sign in, gone (Link.gone: it was deleted)
## My worlds, anything else Try again; the office in a browser offers them on its own screen (ConnectScreen.play_stopped).
func _show_connect(url := "", msg := "", problem := "") -> void:
	if _screen == null:
		_screen = ConnectScreen.new()
		_screen.name = "Connect"
		_screen.opened.connect(func() -> void:
			# a link that came while this office was opening still gets its answer: asked again, over the office
			var asked := _screen.invite_target()
			_local = false
			await _show_office()
			if not asked.is_empty():
				on_link(InviteLink.app_link(asked)))
		_screen.demo_chosen.connect(_demo_asked)
		_screen.garden_chosen.connect(_show_gardens)
		_screen.worlds_chosen.connect(_show_worlds)
		_screen.invite_answered.connect(func(_yes: bool) -> void: _ask_kept())
		add_child(_screen)
		if not _play.is_empty():
			_screen.play_mode(_play)
	if not _play.is_empty():
		if not msg.is_empty():
			_screen.play_stopped(msg, problem == "sign_in", problem == "gone")
	elif not url.is_empty() or not msg.is_empty():
		_screen.prefill(url, msg, not msg.is_empty(), problem)
	if _play.is_empty():   # the office in a browser opens by itself: its screen says when it needs the person
		WebPage.shown("connect")


## Two frames: what the app says now is on the screen by then, and a long step after it holds that picture still.
func _drawn() -> void:
	var said_at := Engine.get_process_frames()   # (this frame's process_frame may be still to come)
	while Engine.get_process_frames() < said_at + 2:
		await get_tree().process_frame


## The demo office, asked for on the connect screen, which says that it comes (ConnectScreen): that is drawn first, as
## making an office holds the app still.
func _demo_asked() -> void:
	var asked_on := _screen
	await _drawn()
	if _screen == asked_on and _screen != null and not _screen.busy():
		_open_file(DEMO_FEED)


## Shows the office that Feed holds (a world, by its theme). In a browser the page says first which one comes
## (WebPage.opening): the frame that makes a world can hold the whole page still for half a minute on a first visit
## (the browser builds the graphics), so the browser gets two frames to draw those words, and they stay until the
## world's first frame is drawn (Bench.mark_office_ready).
func _show_office() -> void:
	_hide_worlds()
	_hide_gardens()
	if _direct_soccer():
		return
	if _screen != null:
		_screen.queue_free()
		_screen = null
	Hebrew.enter(WorldTheme.kind_of(Feed.office()))
	var title := OfficePeek.clean_name(String(Feed.office().get("name", "")))
	var page_says := WebPage.opening(title if not title.is_empty() else "Agent Office", WorldWords.of(OPENING_SAYS))
	if page_says:
		_opening = true
		await _drawn()
		if not _opening:
			return   # the office ended the connection meanwhile, and the connect screen says so (_on_link_state)
		_opening = false
	Packs.ensure(Feed.office().get("packs", []))
	_office = WorldTheme.instantiate(Feed.office(), OFFICE)   # the office, or a sport world (its theme and layout)
	_office.name = "Office"
	_office.live = not _local
	if _office is SchoolWorld and _local and not _garden_page.is_empty():
		(_office as SchoolWorld).garden_page = _garden_page
		(_office as SchoolWorld).garden_book = _garden_book
	add_child(_office)
	OfficeActions.local = _local
	_hud = WorldTheme.hud(Feed.office())   # the office's HUD, or the world's (WorldHud)
	_hud.name = "Hud"
	_hud.office = _office
	_hud.live = not _local
	_hud.start_demo = _local and _demo_at_start
	_hud.back_to_worlds = _local and (_return_to_gardens or _return_to_gallery)
	_hud.status_pill = _status
	if OS.is_debug_build() and Bench.args.has("status"):   # pictures (-- --status): the connection pill, reconnecting
		_status.text = "Reconnecting…"
		_status.visible = true
	add_child(_hud)
	_hud.light_requested.connect(_next_light)
	_hud.tv_requested.connect(func() -> void: _set_tv(not _office.camera_rig.tv))
	_hud.leave_requested.connect(func() -> void: _leave_office())
	_hud.sign_out_requested.connect(func() -> void: Link.sign_out())   # its end comes back as signed_out
	_hud.padel_requested.connect(_padel_asked)
	if _office is SoccerWorld and _hud is WorldHud:
		KickoffGame.install(self, _office as SoccerWorld, _hud as WorldHud, _local)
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
	if not page_says and not Bench.enabled:
		if _return_to_gardens and not Bench.args.has("no-intro") and _hud.opening():
			var welcome := GardenHome.new()
			welcome.opening_world = _office
			welcome.back.connect(_leave_office)
			_hud.root.add_child(welcome)
		elif _return_to_gallery and not Bench.args.has("no-intro") and not _office.people_in():
			var cover := WorldGallery.new()
			cover.selected = _gallery_kind
			cover.opening = _office
			cover.back.connect(_leave_office)
			_hud.root.add_child(cover)
		else:
			OpeningCard.over(_hud, WorldWords.of(OPENING_SAYS))
	_tv_mark(Bench.args.has("tv"))
	_hud.set_tv(Bench.args.has("tv"))
	if Bench.args.has("padel"):
		open_padel.call_deferred(padel_args(Bench.args))
	if Bench.args.has("soccer"):
		SoccerWatch.open_over.call_deferred(self, _office, _hud, SoccerWatch.args(Bench.args))
	if _local and Bench.args.get("shop", "") in ["squishies", "mochi", "boba"] and _office is SchoolWorld:
		var school := _office as SchoolWorld
		if school.is_crowd_ready():
			_open_squishies.call_deferred(school)
		else:
			school.crowd_ready.connect(_open_squishies.bind(school), CONNECT_ONE_SHOT | CONNECT_DEFERRED)
	elif Bench.args.has("panel"):
		var p := String(Bench.args["panel"]).split(":", true, 1)
		_hud.open_panel.call_deferred(p[0], p[1] if p.size() > 1 else "")
	if _padel_waiting:
		_note_padel_wait()   # asked for as the office came on screen, before its HUD was made (a headless one does so)


## A demo link can visit the shelf. Buying and opening always need two separate taps.
func _open_squishies(school: SchoolWorld) -> void:
	if _office == school and _hud != null and _hud.panel_kind().is_empty() and Squishies.available():
		var sample := String(Bench.args.get("shop", "squishies"))
		_hud.open_panel("shop", "squishies" if sample == "squishies" else "sample:" + sample)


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


## The person asked for the padel game (the padel sheet, an invite's Play live). With everybody in it opens now, and the
## app says so first: without a word, who presses sees nothing happen. The sheet fades away meanwhile (Sheet.close), so
## that the picture which stands still has no half of it. (While the people load, open_padel says it.)
func _padel_asked(opts: Dictionary) -> void:
	if _padel == null and _office != null and _office.people_in():
		var hud := _hud
		_say_comes(PADEL_SAYS)
		while is_instance_valid(hud) and hud.root.get_children().any(func(n: Node) -> bool: return n is Sheet and (n as Sheet).is_closing()):
			await get_tree().process_frame
		await _drawn()
		if not is_instance_valid(hud) or _hud != hud:   # the person left meanwhile
			_unsay(PADEL_SAYS)
			return
	open_padel(opts)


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
	_unsay(WORLD_WAIT_SAYS)
	_unsay(PADEL_SAYS)
	var layer := CanvasLayer.new()
	layer.name = "PadelLayer"
	layer.layer = 8
	add_child(layer)
	_padel = PadelGame.new()
	_padel.name = "Padel"
	_padel.office = _office
	_padel.club = _hud.root.get_node_or_null(^"PadelOffice") as PadelOffice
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
	var last_word := _padel.last_word
	_padel = null
	layer.queue_free()
	get_viewport().disable_3d = false
	if _office != null:
		_office.visible = true
		_office.process_mode = Node.PROCESS_MODE_INHERIT
	if _hud != null:
		_hud.visible = true
		_hud.refresh()
		if not last_word.is_empty():
			_hud.toast(last_word)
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
	Hebrew.leave()
	_direct_game = null
	var url := Link.base
	if _ask != null:
		_ask.queue_free()
		_ask = null
		_ask_kept()
	var friendly := get_node_or_null("KickoffLayer/Kickoff") as KickoffGame
	if friendly != null:
		friendly.leave()
	_end_padel_wait()   # a padel game that waits for the people goes with the office or the club
	_close_padel()
	_tv_mark(false)
	_opening = false
	if _hud != null:
		_hud.queue_free()
		_hud = null
	if _office != null:
		_office.queue_free()
		_office = null
	Link.close()
	Feed.clear()
	_garden_page = {}
	_local = false
	_status.visible = false
	_show_connect(url, msg, problem)
	if msg.is_empty() and _kept.is_empty() and not _kept_soon:
		if _return_to_gardens:
			_show_gardens(_garden_from_gallery)
		elif _return_to_gallery:
			_show_worlds()
	_return_to_gardens = false
	_return_to_gallery = false


func _on_link_state(state: String, msg: String) -> void:
	if _local or (_office == null and _direct_game == null and not _opening):
		_status.visible = false
		return
	match state:
		"signed_out", "error":
			_leave_office(msg, "sign_in" if state == "signed_out" else ("gone" if Link.gone else ""))
		"reconnecting", "polling":
			_status.text = "Reconnecting…" if state == "reconnecting" else "Offline: updates every 15 s"
			_status.visible = true
		_:
			_status.visible = false


## The office in a browser: someone else is signed in now (Link.person_changed). The last person's padel game ends, also
## one that waits to open; the HUD sees to the rest (Hud._on_person_changed).
func _on_person_changed() -> void:
	_end_padel_wait()
	_close_padel()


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


## A short line at the bottom of the screen that fades out (what a key just did), on a phone above the HUD's lower bar:
## shown for `seconds` (SAY_S, unless a line needs longer to read), then gone in 0.5 s.
func _say(text: String, seconds := SAY_S) -> void:
	if _said == null:
		_said = Label.new()
		_said.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER   # two lines centred in the pill (one fills it)
		_said.add_theme_font_size_override("font_size", 18)
		_said.add_theme_color_override("font_color", Color(0.95, 0.96, 0.98))
		_status.get_parent().add_child(_said)
	_said.add_theme_stylebox_override("normal", Ui.box(Color(0.08, 0.1, 0.15, 0.82), 14, Color.TRANSPARENT, 0, Vector4(16, 7, 16, 7)))
	_said.text = text
	_said.reset_size()
	_said.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE,
		ceili(Layout.bar()) + 8 if Layout.phone and _hud != null else 28)
	_said.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_said.modulate.a = 1.0
	_said.visible = true
	if _said_tween:
		_said_tween.kill()
	_said_tween = create_tween()
	_said_tween.tween_interval(seconds)
	_said_tween.tween_property(_said, "modulate:a", 0.0, 0.5)


## What comes now, said in the middle of the screen, as the card of a world that comes in does (OpeningCard): a long step
## follows, and this picture stands still until it is done (_drawn, then _unsay).
func _say_comes(text: String) -> void:
	_say(text, WAIT_DROPPED_S)
	_said.add_theme_stylebox_override("normal", Ui.box(Color(Ui.GLASS, 0.96), 18, Color(Ui.MINT, 0.3), 1, Vector4(24, 18, 24, 18), 18))
	_said.reset_size()
	_said.set_anchors_and_offsets_preset(Control.PRESET_CENTER, Control.PRESET_MODE_MINSIZE)


## The app's line goes now, if it still says `text`: what it said would come is here.
func _unsay(text: String) -> void:
	if _said != null and _said.text == text:
		_said_tween.kill()
		_said.modulate.a = 0.0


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
				get_viewport().set_input_as_handled()   # AppBack: this was the one thing to close
		KEY_F:
			var w := get_window()
			w.mode = Window.MODE_WINDOWED if w.mode == Window.MODE_FULLSCREEN else Window.MODE_FULLSCREEN


## E or the menu: the light goes Auto, Day, Evening.
func _next_light() -> void:
	var ev := _office.get_node("Evening") as EveningCycle
	if ev.follow_clock:
		_say(WorldWords.of("TV mode follows the office's own time"))
		return
	# The garden owns its light. Menu and E use the same save as its Day / Dusk button.
	if _office is SchoolWorld and _office.garden_play != null and _office.garden_play.local:
		_office.garden_play.day_or_night()
		return
	var next: EveningCycle.Mode = LIGHT_NEXT[ev.mode]
	ev.choose(next)
	_say(WorldWords.of(LIGHT_SAYS[next]))


func _set_tv(on: bool) -> void:
	_office.set_tv_mode(on)
	_tv_mark(on)
	if _hud != null:
		_hud.set_tv(on)
