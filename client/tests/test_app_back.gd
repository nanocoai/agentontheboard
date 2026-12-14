extends Node
## Checks Android's Back in the app (main.gd, AppBack), sent as the engine sends it: the notification to every node,
## then the window's signal, on which Godot quits unless the project says otherwise (it must: the test stops there).
## Each Back closes one thing, what Esc closes there, with the thing under it still open; with nothing open the app
## goes to the background, once (PhoneKit's stand-in counts it), and stays as it was:
## - the connect screen: nothing open, a report being written over the invite's card, the card, an office that does not
##   answer (Cancel)
## - the office while its people still load; a person's card with a message being written, then the camera that follows
##   them, then nothing; a room's close-up; a drop-down list in a panel; the shop's big card; the question about an
##   invite's office over a panel; a report being written; the soccer match; the padel game's agents, menu, question and
##   match; TV mode
## - the same by the swipe from the screen's edge, on a phone's layout: the finger comes down on the app first, and
##   Android takes it away (its release comes canceled) before Back. It closes one thing too: the menu, the hello
##   sheet, the shop's big card, a drop-down list, the question about a padel match, the end screen of a padel
##   challenge; on a tablet the shop, from its dark edge. A tap there closes them (the question: its button); a finger
##   that came down inside the menu does not, wherever it lifts; and after a tap closed a list, the button closes the
##   panel under it. A padel match's Leave asks what Back asks.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_app_back.tscn      (TEST_VERBOSE=1 prints every check)

const MainScript := preload("res://app/main.gd")
const INVITE := "https://new.example.com"
const PHONE := Vector2i(390, 844)
const TABLET := Vector2i(1280, 800)

signal _never   ## never emitted: the invite's office does not answer

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _phone := PhoneStandIn.new()
var _app: Node
var _touch := 0   ## the last finger's id


func _ready() -> void:
	get_tree().create_timer(200.0).timeout.connect(func() -> void:
		print("FAIL: test_app_back timed out")
		AppQuit.quit(get_tree(), 1))
	_check(PhoneKit.use(null).put_away() == false, "without the plugin (a computer) the app does not go to the background")
	PhoneKit.use(_phone)
	ConnectScreen.peek_override = func(_office: String) -> Dictionary:
		await _never
		return {}
	_check(not get_tree().quit_on_go_back, "Godot's own answer to Back, to quit, is off in the project")
	if not get_tree().quit_on_go_back:   # else the first Back quits here at once, and that quit can crash the engine
		await _app_backs()
	ConnectScreen.peek_override = Callable()
	PhoneKit.use(null)
	_phone.free()
	print("test_app_back: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)   # waits for the loads the shop and the games started


func _app_backs() -> void:
	_app = MainScript.new()
	_app.autostart = false
	add_child(_app)
	await _frames(2)
	await _connect_screen()
	await _office()
	await _games()
	await _swipes()
	_check(not AppQuit.quitting, "and no Back quits the app")
	_app.queue_free()
	await _frames(2)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _until(cond: Callable, seconds := 30.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


# --- Back -----------------------------------------------------------------------------------------------------------

func _send_back() -> void:
	get_tree().root.propagate_notification(NOTIFICATION_WM_GO_BACK_REQUEST)
	get_tree().root.go_back_requested.emit()


func _back() -> void:
	_send_back()
	await _frames(3)


## One Back (`how`: the button, or a swipe) closes `what`: `open` held before it and not after. `under`, the thing under
## it, is still open, and the app stays in front.
func _closes(what: String, open: Callable, under := Callable(), how := _back) -> void:
	var away := _phone.called("toBackground")
	_check(open.call(), "%s: open" % what)
	await how.call()
	_check(not open.call(), "%s: Back closes it" % what)
	_check(_phone.called("toBackground") == away, "%s: and the app stays in front" % what)
	if under.is_valid():
		_check(under.call(), "%s: what is under it stays open" % what)


## With nothing open one Back puts the app in the background, once, and changes nothing in it.
func _goes_away(where: String, how := _back) -> void:
	var away := _phone.called("toBackground")
	var screen: Node = _app._screen
	var office: Node = _app._office
	await how.call()
	_check(_phone.called("toBackground") == away + 1, "%s, nothing open: Back puts the app in the background" % where)
	_check(_app._screen == screen and _app._office == office, "%s: it stays as it was" % where)


# --- the places of the app ------------------------------------------------------------------------------------------

func _connect_screen() -> void:
	var s: ConnectScreen = _app._screen
	s._address.grab_focus()
	await _goes_away("the connect screen")
	_app.on_link(InviteLink.app_link(INVITE))
	var card := func() -> bool: return s._invite.visible
	(s.find_child("Report", true, false) as Button).pressed.emit()
	await _frames(3)
	_check(get_viewport().gui_get_focus_owner() is TextEdit, "a report is being written on the connect screen")
	await _closes("the report over the invite's card", func() -> bool:
		return s.get_children().any(func(n: Node) -> bool: return n is ReportPanel and not (n as ReportPanel).is_closing()), card)
	await _closes("the invite's card", card)
	var silent := TCPServer.new()
	silent.listen(0, "127.0.0.1")
	s.connect_to("http://127.0.0.1:%d" % silent.get_local_port())
	await _closes("an office that does not answer", s.busy)
	silent.stop()
	await _goes_away("the connect screen after both")


func _office() -> void:
	# Back while the office's people still load: the hook runs as the office comes on screen, before they are in
	var early := {}
	var hook := func(n: Node) -> void:
		if n is Office:
			(n as Office).on_screen.connect(func() -> void:
				early["loading"] = not (n as Office).people_in()
				early["before"] = _phone.called("toBackground")
				_send_back()
				early["after"] = _phone.called("toBackground"), CONNECT_ONE_SHOT)
	get_tree().node_added.connect(hook)
	_app._open_file(MainScript.DEMO_FEED)
	get_tree().node_added.disconnect(hook)
	var office: Office = _app._office
	var hud: Hud = _app._hud
	_check(early.get("loading") == true and int(early["after"]) == int(early["before"]) + 1,
		"the office's people still load: Back puts the app in the background (%s)" % early)
	_check(await _until(office.people_in) and _app._office == office, "and the loading goes on to its end")
	if not office.people_in():
		return
	var rig := office.camera_rig

	((Feed.snapshot["viewer"] as Dictionary)["can"] as Array).append("message")
	rig.follow(office.characters["bob"])
	hud.open_panel("card", "bob")
	await _frames(3)
	(hud._panel.find_child("MessageOpen", true, false) as Button).pressed.emit()
	await _frames(3)
	_check(get_viewport().gui_get_focus_owner() is TextEdit, "a message is being written on the card")
	var card := func() -> bool: return hud.panel_kind() == "card"
	var follows := func() -> bool: return rig.following != null
	await _closes("a person's card", card, follows)
	await _closes("the camera that follows them", follows)
	await _goes_away("the office")

	var close_up := ""
	for id: String in rig._presets:
		close_up = id if id.begins_with("room_") else close_up
	rig.view_room(close_up)
	await _closes("a room's close-up (%s)" % close_up, func() -> bool: return not rig.room_view.is_empty())

	await _open_list()
	var waits := func() -> bool: return hud.panel_kind() == "waits"
	await _closes("a drop-down list", _list_open, waits)
	await _closes("its panel", waits)

	await _open_big_card()
	var shop := func() -> bool: return hud.panel_kind() == "shop"
	await _closes("the shop's big card", _big_card_open, shop)
	await _closes("the shop", shop)

	hud.open_panel("rules")
	_app.on_link(InviteLink.app_link(INVITE))
	await _frames(2)
	var rules := func() -> bool: return hud.panel_kind() == "rules"
	await _closes("the question about an invite's office", func() -> bool: return _app._ask != null, rules)
	_check(_app._office == office, "and the person stays in their office")
	await _closes("the panel that was under the question", rules)

	hud.open_panel("report")
	await _frames(3)
	_check(get_viewport().gui_get_focus_owner() is TextEdit, "a report is being written in the office")
	await _closes("the report", func() -> bool: return hud.panel_kind() == "report")

	_app._set_tv(true)
	await _closes("TV mode", func() -> bool: return rig.tv)
	_check(hud._menu_btn.is_visible_in_tree(), "and the menu's button is back")
	await _goes_away("the office after all of them")


func _games() -> void:
	var office: Office = _app._office
	var hud: Hud = _app._hud
	var here := func() -> bool: return _app._office == office and office.visible and hud.visible
	SoccerWatch.open_over(_app, office, hud, {"size": 3, "seed": 7})
	await _frames(2)
	await _closes("the soccer match", func() -> bool: return _app.get_node_or_null("SoccerLayer") != null, here)

	_app.open_padel({})
	await _frames(2)
	var g: PadelGame = _app._padel
	g._on_button("pick_vs")
	await _closes("the padel game's agents", func() -> bool: return g.screen == "pick_vs",
		func() -> bool: return g.screen == "menu")
	await _closes("the padel game", func() -> bool: return _app._padel != null, here)
	_app.open_padel({"mode": "cpu", "seed": 9})
	await _frames(2)
	g = _app._padel
	var away := _phone.called("toBackground")
	await _back()
	_check(g.confirm_leave and _app._padel == g and _phone.called("toBackground") == away,
		"a padel match: Back asks first")
	await _closes("its question", func() -> bool: return g.confirm_leave, func() -> bool: return _app._padel == g)
	g._on_button("leave_yes")
	await _frames(2)
	await _goes_away("the office after the games")


# --- the swipe from the screen's edge -------------------------------------------------------------------------------

func _swipes() -> void:
	get_tree().root.content_scale_size = PHONE
	get_tree().root.size = PHONE
	Layout.force(true)
	await _frames(3)
	var hud: Hud = _app._hud
	await _goes_away("the office on a phone", _swipe)

	var menu := func() -> bool: return hud.panel_kind() == "menu"
	hud.open_panel("menu")
	await _frames(4)
	await _closes("the menu, by a swipe", menu, Callable(), _swipe)
	hud.open_panel("menu")
	await _frames(4)
	var inside := hud._panel.frame.get_global_rect().position + Vector2(24, 24)   # on its title
	for lifts: Vector2 in [inside, Vector2(5, 300)]:
		await _press(inside, lifts)
		_check(menu.call(), "the menu: a finger that came down inside it and lifts at %s closes nothing" % lifts)
	await _closes_by_tap("the menu", menu)

	var hello := func() -> bool: return hud.panel_kind() == "hello"
	hud.open_panel("hello", "bob")
	await _frames(4)
	await _closes("the hello sheet, by a swipe", hello, Callable(), _swipe)
	hud.open_panel("hello", "bob")
	await _frames(4)
	await _closes_by_tap("the hello sheet", hello)

	await _open_list()
	var waits := func() -> bool: return hud.panel_kind() == "waits"
	await _closes("a drop-down list, by a swipe", _list_open, waits, _swipe)
	await _closes("its panel, by the next swipe", waits, Callable(), _swipe)
	await _open_list()
	await _press(Vector2(5, 300), Vector2(5, 300))
	_check(not _list_open() and waits.call(), "a tap beside a drop-down list closes the list alone")
	await _closes("its panel, by the button after that tap", waits)

	await _open_big_card()
	var shop := func() -> bool: return hud.panel_kind() == "shop"
	await _closes("the shop's big card, by a swipe", _big_card_open, shop, _swipe)
	(hud._panel as ShopPanel)._zoom((hud._panel as ShopPanel)._cards()[0])
	await _closes_by_tap("the shop's big card", _big_card_open)
	await _closes("the shop, by a swipe", shop, Callable(), _swipe)

	var game := func() -> bool: return _app._padel != null
	_app.open_padel({"mode": "cpu", "seed": 9})
	await _frames(4)
	var g: PadelGame = _app._padel
	var asks := func() -> bool: return g.confirm_leave
	var leave: Array = g.hud._buttons.filter(func(b: Dictionary) -> bool: return b.id == "back")
	_check(leave.size() == 1, "a padel match on a phone has its Leave")
	var at: Vector2 = g.hud._o + (leave[0].r as Rect2).get_center() * g.hud._s if leave.size() == 1 else Vector2.ZERO
	await _press(at, at)
	_check(asks.call() and game.call(), "Leave asks first, as Back does")
	await _closes("its question, by a swipe", asks, game, _swipe)
	await _swipe()
	_check(asks.call() and game.call(), "a padel match on a phone: a swipe asks the same question")
	g._on_button("leave_yes")
	await _frames(2)
	_check(not game.call(), "and Leave there leaves the match")

	await _open_challenge_end()
	await _closes("a padel challenge that is over, by a swipe", game, Callable(), _swipe)
	await _open_challenge_end()
	await _closes_by_tap("a padel challenge that is over", game)
	Layout.force(false)

	get_tree().root.content_scale_size = TABLET
	get_tree().root.size = TABLET
	hud.open_panel("shop")
	await _frames(4)
	await _closes("the shop on a tablet, by a swipe from its dark edge", shop, Callable(), _swipe)
	hud.open_panel("shop")
	await _frames(4)
	await _closes_by_tap("the shop on a tablet", shop)


## Android's swipe for Back, from the left edge: the finger comes down on the app and moves a little, Android takes it
## away, and Back comes as it lifts, a moment later.
func _swipe() -> void:
	_touch += 1
	_finger(Vector2(5, 300), true)
	await _frames(2)
	var drag := InputEventScreenDrag.new()
	drag.index = _touch
	drag.position = Vector2(12, 300)
	drag.relative = Vector2(7, 0)
	Input.parse_input_event(drag)
	await _frames(1)
	_finger(Vector2(12, 300), false, true)
	await get_tree().create_timer(0.25).timeout   # what the finger closed, if anything, has gone by now
	await _back()


## A finger comes down at `from` and lifts at `to`.
func _press(from: Vector2, to: Vector2) -> void:
	_touch += 1
	_finger(from, true)
	await _frames(2)
	_finger(to, false)
	await get_tree().create_timer(0.25).timeout   # a panel fades for a moment


## A tap there closes `what`, as the finger lifts.
func _closes_by_tap(what: String, open: Callable) -> void:
	_touch += 1
	_finger(Vector2(5, 300), true)
	await _frames(2)
	_check(open.call(), "%s: stays while a finger is down beside it" % what)
	_finger(Vector2(5, 300), false)
	await get_tree().create_timer(0.25).timeout   # a panel fades for a moment
	_check(not open.call(), "%s: a tap beside it closes it" % what)


func _finger(at: Vector2, down: bool, canceled := false) -> void:
	var e := InputEventScreenTouch.new()
	e.index = _touch
	e.position = get_viewport().get_final_transform() * at
	e.pressed = down
	e.canceled = canceled
	Input.parse_input_event(e)
	Input.flush_buffered_events()


# --- things to close ------------------------------------------------------------------------------------------------

func _open_list() -> void:
	var hud: Hud = _app._hud
	hud.open_panel("waits")
	await _frames(4)
	(hud._panel.find_children("*", "OptionButton", true, false)[0] as OptionButton).show_popup()
	await _frames(2)


func _list_open() -> bool:
	return not get_tree().root.get_embedded_subwindows().is_empty()


func _open_big_card() -> void:
	var hud: Hud = _app._hud
	hud.open_panel("shop")
	await _frames(4)
	(hud._panel as ShopPanel)._zoom((hud._panel as ShopPanel)._cards()[0])
	await _frames(2)


func _big_card_open() -> bool:
	var shop := _app._hud._panel as ShopPanel
	return shop != null and shop.has_node("CardZoom")


## A challenge's match that has ended: its end screen takes a tap anywhere, which leaves the game.
func _open_challenge_end() -> void:
	_app.open_padel({"mode": "cpu", "seed": 9, "match": "match-1"})
	await _frames(2)
	var g: PadelGame = _app._padel
	g.set_process(false)
	g.reported = true
	g.sim.state = "end"
	g.sim.state_t = 5.0
