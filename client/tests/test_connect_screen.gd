extends Node
## Checks what the connect screen does with a hub's invite (InviteLink.hub_page), which opens in the browser and is no
## office, headless and with no hub (the screens' page opener only notes the address):
##   the card: what the link is, its whole address and one button; the app asks that address nothing, and no page opens
##     before the button is pressed, also when Enter comes twice; Cancel and Esc open nothing; what opens is what the
##     card shows; after the press the card stays and asks nothing any more, so the link of the page's "Open in the
##     app" gets its office's card
##   the same for a link typed (with or without its https://) and pasted into the address box, pasted on a phone (also as
##     a whole chat message), found on a computer's clipboard, given as --server, and inside the app's own link; the page
##     of an office at a hub
##   a computer's clipboard asks a moment after the app came to the front, not while the person types, and its card takes
##     no press for its first half second
##   TV mode: the address for another device, and no button; the longest address fits a small phone's screen, whole
##   the office's own pages (/play, /board, /admin, /join) typed or pasted: the app connects to the office; on the
##     clipboard they are no invites; an office whose address looks like a hub's page opens at its own address
##   a wrong address: what to do with an invite link
##   the first start (no recent office): what to do with an invite stands above everything else, with a button for the page
##     of this build's worlds where it names one, and the demo office below, for people with no invite; both give way to
##     a card, to the way into an office and to a phone's keyboard; in a browser, on iOS and on a TV their own words; all
##     of it is on a phone's screen, or a finger scrolls to it
##   with main.gd: back from the hub's page, the office's link asks, though the invite is still on the clipboard: at once,
##     or, when the app asks about the invite by then, a moment after that question went by itself; and the invite does
##     not ask again; over an open office the question comes there, and the office stays
##   the app's log never has an invite's code: whoever has it can join
## test_invite_link checks the links themselves, test_invite_flow the rest of this screen.
## A scene, not a --script run (the app's autoloads).
## After an import:
##   Godot --headless --path client res://tests/test_connect_screen.tscn

const MainScript := preload("res://app/main.gd")
const INVITE := "https://hub.example.com/i/AbCd-1234_5678xy"
const WORLD := "https://hub.example.com/w/north-club"
const OFFICE := "https://north-club.example.com"   ## the office of both: what "Open in the app" links

var checks := 0
var failed := 0
var _clip := ""                  ## what the screens' clipboard holds
var _opened: Array[String] = []  ## the pages that the app opened in the browser
var _asked: Array[String] = []   ## the offices that a card read


## What the app prints ("[invite] …") while this test runs. The engine calls a logger from any thread.
class AppLog:
	extends Logger
	var _m := Mutex.new()
	var _lines := PackedStringArray()

	func _log_message(message: String, _error: bool) -> void:
		if message.begins_with("["):
			_m.lock()
			_lines.append(message.strip_edges())
			_m.unlock()

	func lines() -> PackedStringArray:
		_m.lock()
		var out := _lines.duplicate()
		_m.unlock()
		return out


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)


func frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## Waits until `cond` holds (at most `limit_s`), and says whether it did.
func until(cond: Callable, limit_s := 10.0) -> bool:
	var t0 := Time.get_ticks_msec()
	while not cond.call():
		if Time.get_ticks_msec() - t0 > limit_s * 1000.0:
			return false
		await get_tree().process_frame
	return true


func _ready() -> void:
	get_tree().create_timer(100.0).timeout.connect(func() -> void:
		print("FAIL: test_connect_screen timed out")
		get_tree().quit(1))
	ConnectScreen.page_opener = func(url: String) -> void: _opened.append(url)
	ConnectScreen.peek_override = _read
	var app_log := AppLog.new()
	OS.add_logger(app_log)
	await _card()
	await _typed()
	await _sources()
	await _clip_moment()
	await _tv()
	await _long()
	await _own_pages()
	await _wrong()
	await _first_start()
	await _first_start_fits()
	await _main_links()
	await _back_from_hub()
	OS.remove_logger(app_log)
	var told := app_log.lines()
	var with_code := Array(told).filter(func(l: String) -> bool: return l.contains(INVITE.get_file()))
	check(told.size() > 30 and with_code.is_empty(),
		"the app's log never has an invite's code (%d lines: %s)" % [told.size(), with_code])
	ConnectScreen.page_opener = Callable()   # static: they would outlive this node
	ConnectScreen.peek_override = Callable()
	print("test_connect_screen: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)


## The card's reader: every office answers at once (no request goes anywhere), and _asked notes it.
func _read(office: String) -> Dictionary:
	_asked.append(office)
	return OfficePeek.judge(office, {"result": HTTPRequest.RESULT_SUCCESS, "status": 200, "data": {
		"spec_versions": ["agent-office-feed/0.1"], "office": {"name": "North Club"},
		"auth": {"type": "oidc", "issuer": "https://hub.example.com", "client_id": "app"}}})


func _screen(phone := false) -> ConnectScreen:
	var s := ConnectScreen.new()
	s.clipboard_offers = false
	s.paste_button = phone
	s.clipboard_reader = func() -> String: return _clip
	add_child(s)
	return s


## A port on this computer that takes connections and never answers: an office that is slow to answer.
func _silent() -> TCPServer:
	var t := TCPServer.new()
	t.listen(0, "127.0.0.1")
	return t


## The app comes to the front, and the moment before its clipboard asks (CLIP_WAIT_S) is over.
func _front(s: ConnectScreen) -> void:
	s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	s._process(ConnectScreen.CLIP_WAIT_S)


## A click in the middle of `b`, as the engine gives it to the screen.
func _click(b: Button) -> void:
	for down: bool in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = down
		e.position = b.get_global_rect().get_center()
		e.global_position = e.position
		get_viewport().push_input(e, true)


func _key(code: Key) -> void:
	for down: bool in [true, false]:
		var e := InputEventKey.new()
		e.keycode = code
		e.physical_keycode = code
		e.pressed = down
		get_viewport().push_input(e)


## True while the app has contacted nobody and opened nothing since `opened` pages and `asked` offices.
func _quiet(s: ConnectScreen, opened: int, asked: int) -> bool:
	return not s.busy() and Link.state == "idle" and _opened.size() == opened and _asked.size() == asked


# --- the card ---------------------------------------------------------------------------------------------------------

func _card() -> void:
	var s := _screen()
	var answered: Array = []
	s.invite_answered.connect(func(yes: bool) -> void: answered.append(yes))
	await frames(2)
	s._address.text = INVITE
	s._address.grab_focus()
	_key(KEY_ENTER)   # as a person does it: Enter in the address box
	await frames(2)
	var c := s.card()
	check(c.get("mode") == "ask" and s.invite_target() == INVITE and s.invite_office().is_empty(),
		"a hub's invite in the address box asks about the page, not about an office (%s)" % [c])
	check("%s. %s" % [c["title"], c["note"]]
		== "This invite opens in your browser. Join there, then press Open in the app.", "it says what to do (%s)" % [c])
	check(c["eyebrow"] == "Your invite link" and c["yes"] == "Open in your browser" and c["no"] == "Cancel" and not c["bad"],
		"with one button that opens it (%s)" % [c])
	check(c["where"] == INVITE.trim_prefix("https://"), "and the address that opens (%s)" % c["where"])
	check(s._invite_safety.is_visible_in_tree() and s._invite_safety.text == "Only open a link from someone you know.",
		"and the word of caution")
	check(not s._row.visible and not s._demo.visible and not s._hint.visible and s._status.text.is_empty(),
		"the address box and the lists wait meanwhile")
	await frames(20)
	check(_quiet(s, 0, 0), "nobody is contacted and nothing opens (%s, %s, %s)" % [Link.state, _opened, _asked])
	_key(KEY_ENTER)
	_key(KEY_SPACE)
	await frames(2)
	check(_opened.is_empty() and s.card().get("mode") == "ask", "Enter or Space once more opens nothing: the button has no focus")
	# Cancel, and Esc
	s._invite_no.pressed.emit()
	await frames(1)
	check(not s._invite.visible and s._row.visible and s._address.text == INVITE and _opened.is_empty(),
		"Cancel: the screen as it was, and nothing opened")
	s._go()
	_key(KEY_ESCAPE)
	await frames(1)
	check(not s._invite.visible and _opened.is_empty() and answered == [false, false], "Esc: the same (%s)" % [answered])
	# the press
	s._go()
	c = s.card()
	s._invite_yes.pressed.emit()
	check(_opened == [INVITE] and "https://" + String(c["where"]) == _opened[0],
		"the button opens the page, once, at the address that the card showed (%s)" % [_opened])
	check(answered == [false, false, true] and s.invite_target().is_empty(), "the question is answered (%s)" % [answered])
	c = s.card()
	check(c["mode"] == "sent" and c["yes"] == "Open it again" and c["no"] == "Other office" and c["where"] == INVITE.trim_prefix("https://")
		and c["note"] == "Join there, then press Open in the app. If no page opened, type this address into a browser.",
		"the card stays, for a browser that opened no page (%s)" % [c])
	s._invite_yes.pressed.emit()
	check(_opened == [INVITE, INVITE] and answered.size() == 3, "Open it again opens it again, and answers nothing twice")
	s.clipboard_offers = true
	_clip = WORLD
	_front(s)
	check(s.card()["where"] == INVITE.trim_prefix("https://"), "the clipboard does not swap a card that is open")
	# back from the browser: the page's "Open in the app"
	s.offer_invite(InviteLink.parse(InviteLink.app_link(OFFICE)), "link")
	await frames(2)
	c = s.card()
	check(c["mode"] == "ask" and s.invite_office() == OFFICE and c["title"] == "North Club" and c["yes"] == "Sign in"
		and c["where"] == "north-club.example.com" and c["eyebrow"] == "You are invited to" and _asked == [OFFICE],
		"the office's link takes its place, with the office's own card (%s)" % [c])
	check(s._invite_safety.text == "Only join an office you know." and s._invite_where.max_lines_visible == ConnectScreen.WHERE_LINES,
		"in the office card's own words and lines")
	s._invite_no.pressed.emit()
	# after the press, Other office goes back
	s._go()
	s._invite_yes.pressed.emit()
	s._invite_no.pressed.emit()
	await frames(2)
	check(not s._invite.visible and s._row.visible and s._address.has_focus(), "Other office: the address box again")
	s.queue_free()
	_opened.clear()
	_asked.clear()
	await frames(2)


# --- every way a link comes in ------------------------------------------------------------------------------------------

func _typed() -> void:
	var s := _screen()
	await frames(2)
	for text: String in ["hub.example.com/i/AbCd-1234_5678xy", "  %s/  " % INVITE, INVITE + "?utm_source=chat#x",
			InviteLink.app_link(INVITE)]:
		s._address.text = text
		s._go()
		check(s.invite_target() == INVITE and _quiet(s, 0, 0), "in the address box: %s" % text)
		s._invite_no.pressed.emit()
	# the page of an office at a hub: no invite, so its own words
	s._address.text = WORLD
	s._connect_btn.pressed.emit()
	var c := s.card()
	check("%s. %s" % [c["title"], c["note"]]
		== "This page opens in your browser. Sign in there, then press Open in the app." and c["eyebrow"] == "Your link"
		and c["where"] == WORLD.trim_prefix("https://"), "a world's page at a hub (%s)" % [c])
	s._invite_yes.pressed.emit()
	check(_opened == [WORLD] and s.card()["note"].begins_with("Sign in there, then press Open in the app. If no page opened,"),
		"and the button opens it (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	# an older message goes when the card comes
	s._address.text = "join us"
	s._go()
	check(not s._status.text.is_empty(), "words are no address")
	s._address.text = INVITE
	s._go()
	check(s._status.text.is_empty(), "the message goes when the card comes")
	s.queue_free()
	_opened.clear()
	await frames(2)


func _sources() -> void:
	# a phone's Paste invite link, with and without its https://
	var p := _screen(true)
	await frames(2)
	for text: String in [INVITE, "hub.example.com/i/AbCd-1234_5678xy"]:
		_clip = text
		p._paste_btn.pressed.emit()
		check(p.invite_target() == INVITE and p.card()["eyebrow"] == "From the invite link on your clipboard"
			and p.card()["yes"] == "Open in your browser" and _quiet(p, 0, 0), "pasted on a phone: %s (%s)" % [text, p.card()])
		p._invite_no.pressed.emit()
	_clip = WORLD
	p._paste_btn.pressed.emit()
	check(p.card()["eyebrow"] == "From the link on your clipboard", "a world's page there (%s)" % [p.card()])
	p._invite_no.pressed.emit()
	# on a phone, Copy takes the whole chat message
	_clip = "Come and play with us!\n%s.\nThe app is at https://example.com/download" % INVITE
	p._paste_btn.pressed.emit()
	check(p.invite_target() == INVITE and _quiet(p, 0, 0), "a whole message pasted: the invite in it (%s)" % [p.card()])
	p._invite_no.pressed.emit()
	_clip = "Yesterday: https://hub.example.com/i/another\nToday: %s" % INVITE
	p._paste_btn.pressed.emit()
	check(not p._invite.visible and p._status.text == ("There is more than one link on your clipboard. Copy only the one"
		+ " you want, then tap Paste invite link.") and _quiet(p, 0, 0),
		"two invites in it: no question, and what to do (%s)" % p._status.text)
	_clip = "See you at eight"
	p._paste_btn.pressed.emit()
	check(not p._invite.visible and p._status.text.begins_with("No invite link on your clipboard."),
		"and none in it (%s)" % p._status.text)
	p.queue_free()
	# a computer's clipboard, when the app comes to the front
	ConnectScreen._clip_seen = ""
	var s := _screen()
	await frames(2)
	s.clipboard_offers = true
	_clip = INVITE
	_front(s)
	var c := s.card()
	check(s.invite_target() == INVITE and c["eyebrow"] == "Invite link on your clipboard" and c["no"] == "No"
		and c["yes"] == "Open in your browser" and _quiet(s, 0, 0), "found on a computer's clipboard (%s)" % [c])
	s._invite_no.pressed.emit()
	_front(s)
	check(not s._invite.visible, "No: it is not offered again")
	_clip = WORLD
	_front(s)
	check(s.card().get("eyebrow") == "Link on your clipboard", "a world's page there (%s)" % [s.card()])
	s._invite_yes.pressed.emit()
	check(_opened == [WORLD], "and its button opens it")
	s._invite_no.pressed.emit()
	_clip = "\u2068%s\u2069." % INVITE
	_front(s)
	check(s.invite_target() == INVITE, "with its sentence's full stop, from a right-to-left chat (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	# what nobody asked for: the clipboard offers a link only when it holds nothing else
	for text: String in ["https://north-club.example.com/play", "https://north-club.example.com/admin",
			"https://hub.example.com@evil.example.com/i/abc", "http://hub.example.com/i/abc",
			"https://hub.example.com/i/ab\u202ec", "Join us: " + INVITE]:
		_clip = text
		_front(s)
		check(not s._invite.visible and s._status.text.is_empty(), "no offer from the clipboard: %s" % text.c_escape())
	s.queue_free()
	_opened.clear()
	await frames(2)


## When a computer's clipboard asks, and when its card takes a press: both in the engine's own time.
func _clip_moment() -> void:
	ConnectScreen._clip_seen = ""
	var s := _screen()
	await frames(2)
	s.clipboard_offers = true
	_clip = INVITE
	s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	await frames(2)
	check(not s._invite.visible, "the app came to the front: the clipboard does not ask at once")
	OS.delay_msec(int(ConnectScreen.CLIP_WAIT_S * 1000.0) + 100)   # as on a Mac while a second copy of the app starts
	await frames(2)
	check(not s._invite.visible, "nor right after the app stood still for that long")
	s.notification(NOTIFICATION_APPLICATION_FOCUS_OUT)
	s._process(ConnectScreen.CLIP_WAIT_S)
	check(not s._invite.visible, "nor once the app is not at the front any more")
	s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	s._address.grab_focus()
	var key := InputEventKey.new()
	key.keycode = KEY_N
	key.unicode = "n".unicode_at(0)
	key.pressed = true
	get_viewport().push_input(key)
	await frames(1)   # the box tells of a new text at the end of the frame
	s._process(ConnectScreen.CLIP_WAIT_S)
	check(s._address.text == "n" and not s._invite.visible, "nor while the person types (%s)" % s._address.text)
	var t0 := Time.get_ticks_msec()
	s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	check(await until(func() -> bool: return s._invite.visible, 20.0), "the next time it asks")
	var waited := (Time.get_ticks_msec() - t0) / 1000.0
	check(waited > ConnectScreen.CLIP_WAIT_S - 0.2 and s.invite_target() == INVITE, "a moment later (%.2f s)" % waited)
	# the card came by itself: a press in its first half second was not meant for it
	_click(s._invite_yes)
	_click(s._invite_no)
	_key(KEY_ESCAPE)
	await frames(1)
	check(s.invite_target() == INVITE and _opened.is_empty(),
		"its card takes no press at first (%s, %s)" % [s.card(), _opened])
	t0 = Time.get_ticks_msec()
	check(await until(func() -> bool: return not s._invite_yes.disabled and not s._invite_no.disabled, 10.0),
		"a moment later it does")
	waited = (Time.get_ticks_msec() - t0) / 1000.0
	check(waited > ConnectScreen.CLIP_HOLD_S - 0.2, "after half a second (%.2f s)" % waited)
	_click(s._invite_yes)
	check(_opened == [INVITE], "then a press opens the page (%s)" % [_opened])
	s._invite_no.pressed.emit()
	# a card that the person asked for takes a press at once
	_clip = WORLD
	_front(s)
	s.decline_invite()
	s._address.text = INVITE
	s._go()
	_click(s._invite_yes)
	check(_opened == [INVITE, INVITE], "a card that the person asked for takes one at once (%s)" % [_opened])
	s.queue_free()
	_opened.clear()
	await frames(2)


# --- TV mode, and a small phone ---------------------------------------------------------------------------------------

func _tv() -> void:
	check(not _screen_tv_default(), "TV mode is off here")
	var s := _screen()
	s.tv = true
	await frames(2)
	s._address.text = INVITE
	s._go()
	var c := s.card()
	check(c["title"] == "This invite opens in a browser" and c["where"] == INVITE.trim_prefix("https://")
		and c["note"] == ("Open this address on your phone or computer, and join there. The page then shows your world's own"
			+ " address: type that one here."), "on a TV: the address for another device (%s)" % [c])
	check(c["yes"].is_empty() and c["no"] == "Cancel", "and no button that opens a browser (%s)" % [c])
	s._invite_no.pressed.emit()
	s.offer_invite(InviteLink.parse(InviteLink.app_link(OFFICE)), "link")
	await frames(2)
	check(s.card()["yes"] == "Sign in", "an office's card has its button there too (%s)" % [s.card()])
	s.queue_free()
	_asked.clear()
	await frames(2)


func _screen_tv_default() -> bool:
	var s := ConnectScreen.new()
	var on: bool = s.tv
	s.free()
	return on


## The longest address that counts as a hub's page: the card shows all of it, and its buttons stay on a small screen.
func _long() -> void:
	var page := "https://hub.example.com/i/%s" % "Ab1_".repeat(16)
	page = page.replace("https://", "https://" + "a".repeat(InviteLink.MAX_PAGE - page.length()))
	check(page.length() == InviteLink.MAX_PAGE and InviteLink.hub_page(page) == page, "the longest address (%d)" % page.length())
	Layout.force(true, false)
	for size: Vector2i in [Vector2i(360, 640), Vector2i(412, 915)]:
		var vp := SubViewport.new()
		vp.size = size
		add_child(vp)
		var s := ConnectScreen.new()
		s.clipboard_offers = false
		vp.add_child(s)
		await frames(2)
		s._address.text = page
		s._go()
		s._invite_yes.pressed.emit()   # its longest words
		await frames(3)
		var where := s._invite_where
		check(where.text == page.trim_prefix("https://") and where.get_line_count() >= 4 and where.get_visible_line_count() == where.get_line_count()
			and where.size.y >= where.get_line_count() * where.get_line_height(),
			"%s: the whole address shows (%d lines, %d of them, %d high)" % [size, where.get_line_count(), where.get_visible_line_count(), where.size.y])
		check(s._invite_note.get_visible_line_count() == s._invite_note.get_line_count(), "%s: and all the words" % size)
		var screen := Rect2(Vector2.ZERO, size)
		check(screen.encloses(s._invite_yes.get_global_rect()) and screen.encloses(s._invite_no.get_global_rect())
			and screen.encloses(where.get_global_rect()), "%s: the buttons stay on the screen (%s, %s)" % [size,
			s._invite_yes.get_global_rect(), s._invite_no.get_global_rect()])
		vp.queue_free()
		await frames(1)
	Layout.force(false)
	_opened.clear()
	await frames(2)


# --- the first start ----------------------------------------------------------------------------------------------------

## The screen of somebody who has no office yet, whatever this computer's user folder knows. `set_up` runs before it opens.
func _new_person(parent: Node, set_up := Callable()) -> ConnectScreen:
	var s := ConnectScreen.new()
	s.clipboard_offers = false
	s.paste_button = Layout.phone
	s.clipboard_reader = func() -> String: return _clip
	if set_up.is_valid():
		set_up.call(s)
	parent.add_child(s)
	s._has_recent = false
	s._show_lists()
	return s


func _first_start() -> void:
	const WORLDS := "https://worlds.example.com/"
	var s := _new_person(self)
	await frames(2)
	var words := _texts(s._start)
	check(s._start.visible and words == ["Got an invite?", "Go back to its page in your browser, and press Open in the app."],
		"the first start says what to do with an invite, and has no button in a build that names no page (%s)" % [words])
	check(s._start.get_global_rect().end.y < s._address.get_global_rect().position.y and not s._hint.visible,
		"above the address box and all else")
	check(s._demo.visible and s._demo.text == "No invite? Try the demo office", "the demo office is for people with no invite (%s)" % s._demo.text)
	check(s._demo.get_theme_font_size("font_size") < s._connect_btn.get_theme_font_size("font_size")
		and s._demo.get_theme_color("font_color") == ConnectScreen.MUTED, "and its link is a quiet one")
	s._address.text = INVITE
	s._go()
	check(not s._start.visible and s._invite.visible, "a link's card takes its place")
	s._invite_no.pressed.emit()
	check(s._start.visible and s._demo.visible, "Cancel: it is back")
	s._set_busy(true)
	check(not s._start.visible and s._row.visible, "on the way into an office it goes")
	s._set_busy(false)
	check(s._start.visible, "and it is back when that did not work")
	s._has_recent = true
	s._show_lists()
	check(not s._start.visible and s._demo.visible and s._demo.text == "Look around the demo office", "somebody with an office does not see it")
	s.queue_free()

	_opened.clear()
	s = _new_person(self, func(c: ConnectScreen) -> void: c.worlds = WORLDS)
	await frames(2)
	var open: Button = s._start.find_child("Worlds", true, false)
	check(open != null and open.text == "My worlds" and _texts(s._start).back() == "Opens worlds.example.com" and _opened.is_empty(),
		"a build that names its worlds' page has a button for it, with its address (%s)" % [_texts(s._start)])
	_click(open)
	check(_opened == [WORLDS] and s._start.visible and _quiet(s, 1, _asked.size()), "a press opens that page, and the screen stays (%s)" % [_opened])
	s.play_mode("https://north-club.example.com")
	check(not s._start.visible and not s._hint.visible and not s._explore.is_visible_in_tree(), "the hosted office keeps its own world")
	check(s._subtitle.text == "Your world, in the browser", "and words that fit a club too (%s)" % s._subtitle.text)
	s.queue_free()

	s = _new_person(self, func(c: ConnectScreen) -> void:
		c.worlds = WORLDS
		c.web = true)
	await frames(2)
	check(s._explore != null and s._explore.is_visible_in_tree(), "a standalone web build can return to Explore worlds")
	check(not s._start.visible and s._hint.visible and s._hint.text == "Got an invite link? Paste it here, or the office's address.",
		"in a browser a link is pasted: \"Open in the app\" would open another app")
	s.queue_free()
	s = _new_person(self, func(c: ConnectScreen) -> void:
		c.worlds = WORLDS
		c.tv = true)
	await frames(2)
	check(_texts(s._start) == ["Got an invite?", ConnectScreen.start_note(true)] and ConnectScreen.start_note(true).contains("on your phone or computer"),
		"on a TV: the way over another device, and no button (%s)" % [_texts(s._start)])
	s.queue_free()
	check(ConnectScreen.start_note(false, true) == "Copy its link, then tap Paste invite link.", "on iOS, where no link opens the app yet")

	# the build's page: one https:// address, or none
	var file := "user://test_worlds_page.txt"
	for c: Array in [["https://worlds.example.com\n", "https://worlds.example.com"], ["http://worlds.example.com", ""], ["worlds.example.com", ""], ["https://", ""], ["", ""]]:
		var f := FileAccess.open(file, FileAccess.WRITE)
		f.store_string(c[0])
		f.close()
		check(ConnectScreen.worlds_page(file) == c[1], "the build's page %s: %s" % [JSON.stringify(c[0]), ConnectScreen.worlds_page(file)])
	DirAccess.remove_absolute(ProjectSettings.globalize_path(file))
	check(ConnectScreen.worlds_page(file).is_empty() and ConnectScreen.worlds_page().is_empty(), "no file: no page, as here")
	_opened.clear()
	await frames(2)


## On phones: upright, the whole first start is on the screen; on the smallest, and held sideways, the words are, and the
## rest is a swipe away. (With the phone's keyboard: test_keyboard.)
func _first_start_fits() -> void:
	for size: Vector2i in [Vector2i(360, 780), Vector2i(412, 915), Vector2i(360, 640), Vector2i(640, 360), Vector2i(915, 412)]:
		Layout.force(true, size.x > size.y)
		var vp := SubViewport.new()
		vp.size = size
		add_child(vp)
		var s := _new_person(vp, func(c: ConnectScreen) -> void: c.worlds = "https://the-app.of-many-worlds.example.com")
		await frames(4)
		var screen := Rect2(Vector2.ZERO, size)
		var report: Button = s.find_child("Report", true, false)
		check(screen.encloses(s._start.get_global_rect()), "%s: the words and their button are on the screen (%s)" % [size, s._start.get_global_rect()])
		if size.y >= 780:
			check(screen.encloses(s._card.get_global_rect()), "%s: and all the rest (%s)" % [size, s._card.get_global_rect()])
		var list: ScrollContainer = s._card.get_parent().get_parent()
		list.scroll_vertical = 10000
		await frames(2)
		check(screen.encloses(report.get_global_rect()), "%s: the last line can be reached (%s)" % [size, report.get_global_rect()])
		vp.queue_free()
		await frames(1)
	Layout.force(false)
	await frames(2)


# --- addresses of an office ---------------------------------------------------------------------------------------------

func _own_pages() -> void:
	var s := _screen(true)
	await frames(2)
	var slow := _silent()
	var office := "http://127.0.0.1:%d" % slow.get_local_port()
	for page: String in ["/play", "/play/?tv=1", "/board", "/admin", "/join"]:
		s._address.text = office + page
		s._go()
		check(s.busy() and Link.base == office and s._address.text == office,
			"%s typed: the app connects to the office, and the box shows its address (%s, %s)" % [page, Link.base, s._address.text])
		s._cancel()
		await frames(1)
	# a phone fills the office in
	_clip = "north-club.example.com/play"
	s._paste_btn.pressed.emit()
	check(s._address.text == OFFICE and s._status.text == "Tap Connect to open north-club.example.com." and not s._invite.visible,
		"pasted on a phone: the office is filled in (%s, %s)" % [s._address.text, s._status.text])
	s._address.text = "north-club.example.com"
	s._fill(s._address.text, OFFICE)
	check(s._address.text == "north-club.example.com", "an office's address stays as the person wrote it")
	# an office whose own address looks like a hub's page, or like a page of an office: known ones open as they are
	for path: String in ["/w/acme", "/i/abc", "/play"]:
		s.connect_to(office + path)
		check(s.busy() and Link.base == office + path and not s._invite.visible, "a known office at %s opens there (%s)" % [path, Link.base])
		s._cancel()
		await frames(1)
	slow.stop()
	Link.close()
	s.queue_free()
	await frames(2)


func _wrong() -> void:
	var s := _screen()
	await frames(2)
	var m := String(OfficePeek.judge("https://hub.example.com", {"status": 404, "data": null})["message"])
	s.prefill("https://hub.example.com", m, true, "not_office")
	check(s.card()["note"] == ("There is no Agent Office at hub.example.com. If someone sent you an invite link, open it in"
		+ " your browser first.") and s.card()["bad"], "a wrong address: what to do with an invite link (%s)" % [s.card()])
	s.queue_free()
	await frames(2)


# --- with main.gd ---------------------------------------------------------------------------------------------------------

func _main_links() -> void:
	ConnectScreen._clip_seen = ""
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await frames(2)
	var s: ConnectScreen = m._screen
	# --server with a hub's invite (what a person typed in a shell): the card, and nothing connects
	m.start({"server": INVITE}, false)
	check(s.invite_target() == INVITE and _quiet(s, 0, 0), "--server=<a hub's invite>: its card (%s)" % [s.card()])
	# another page's link waits for the answer, and asks after it
	var link := "--uri=\"%s\"" % InviteLink.app_link(OFFICE)
	var page := "--uri=\"%s\"" % InviteLink.app_link(WORLD)
	Instance.link_received.emit(page)
	check(s.invite_target() == INVITE and m._kept == page,
		"another page's link that comes meanwhile waits: no swap under the click")
	s._invite_yes.pressed.emit()
	check(_opened == [INVITE], "the press opens the page")
	check(await until(func() -> bool: return s.invite_target() == WORLD, 5.0) and m._kept.is_empty(),
		"and the link that waited asks a moment later")
	s._invite_no.pressed.emit()
	# the whole way: the invite, the browser, and the page's "Open in the app"
	s._address.text = INVITE
	s._go()
	s._invite_yes.pressed.emit()
	Instance.link_received.emit(link)
	await frames(2)
	check(s.invite_office() == OFFICE and m._kept.is_empty() and s.card()["title"] == "North Club",
		"after the press the office's link asks at once (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	# a page in the app's own link, over an open office
	_opened.clear()
	_asked.clear()
	check(InviteLink.link_step(InviteLink.parse(InviteLink.app_link(INVITE)), "", true, OFFICE) == "ask_over", "over an office it asks there")
	for yes: bool in [false, true]:
		m._ask_over("", INVITE)
		await frames(2)
		var a: InviteAsk = m._ask
		check(m._asked() == INVITE and a.title() == "This invite opens in your browser" and a._yes.text == "Open in your browser"
			and _texts(a).has(INVITE.trim_prefix("https://"))
			and _texts(a).has("Join there, then press Open in the app. Only open a link from someone you know."),
			"over an open office: the same words, with the address (%s)" % [_texts(a)])
		check(_opened.is_empty(), "and nothing opens before the press")
		(a._yes if yes else a._no).pressed.emit()
		await frames(2)
		check(_opened == ([INVITE] if yes else []) and m._ask == null and m._screen == s and _quiet(s, _opened.size(), 0),
			"%s: the office stays as it was" % ("Open in your browser" if yes else "Stay"))
	m.queue_free()
	await frames(2)


## The person joined on the hub's page and presses "Open in the app" there, and the invite is still on the clipboard: they
## copied it out of a chat into the browser, or with Copy on that page.
func _back_from_hub() -> void:
	_opened.clear()
	var link := "--uri=\"%s\"" % InviteLink.app_link(OFFICE)
	for at_front: bool in [false, true]:
		# macOS: the app comes to the front, and the link a moment later. Windows: the link comes, and brings it there
		var how := "the link, then the front" if at_front else "the front, then the link"
		var m := _main()
		await frames(2)
		var s: ConnectScreen = m._screen
		_clip = INVITE
		if not at_front:
			s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
			await frames(10)
			check(not s._invite.visible, "%s: nothing asks before the link comes" % how)
		Instance.link_received.emit(link)
		if at_front:
			s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
		s._process(ConnectScreen.CLIP_WAIT_S)
		check(s.invite_office() == OFFICE and m._kept.is_empty(), "%s: the office's card, at once (%s)" % [how, s.card()])
		s._invite_no.pressed.emit()
		_front(s)
		check(not s._invite.visible, "%s: the invite does not ask after that" % how)
		m.queue_free()
		await frames(2)
	# the app was at the front before, so it asks about the invite when the link comes; the person never pressed the
	# card's button: they opened the invite in the browser themselves
	var m := _main()
	await frames(2)
	var s: ConnectScreen = m._screen
	_clip = INVITE
	_front(s)
	check(s.invite_target() == INVITE, "the clipboard's invite asks (%s)" % [s.card()])
	# nothing swaps under a click: the office's card comes a moment later, also when the link comes twice
	var t0 := Time.get_ticks_msec()
	Instance.link_received.emit(link)
	check(not s._invite.visible and m._kept == link, "then the office's link comes: the invite's card goes by itself")
	Instance.link_received.emit(link)
	await frames(2)
	check(not s._invite.visible and m._kept == link, "one more press there changes nothing")
	check(await until(func() -> bool: return s.invite_office() == OFFICE, 5.0) and Time.get_ticks_msec() - t0 > 800
		and m._kept.is_empty(), "and the office's card comes a moment later (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	_front(s)
	check(not s._invite.visible, "the invite does not ask again")
	# a typed invite's card goes the same way
	s._address.text = INVITE
	s._go()
	Instance.link_received.emit(link)
	check(not s._invite.visible and await until(func() -> bool: return s.invite_office() == OFFICE, 5.0),
		"a typed invite's card gives way too (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	check(_opened.is_empty(), "and no page opened by itself (%s)" % [_opened])
	# over an open office the question about the page goes the same way
	m._ask_over("", INVITE)
	await frames(1)
	Instance.link_received.emit(link)
	check(m._ask == null and m._kept == link, "over an open office: the question about the page goes")
	check(await until(func() -> bool: return s.invite_office() == OFFICE, 5.0) and _opened.is_empty(),
		"and the link asks (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	m.queue_free()
	await frames(2)


## main.gd with its connect screen, as on a computer: it looks at the clipboard.
func _main() -> Node:
	ConnectScreen._clip_seen = ""
	_clip = ""
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	m._screen.clipboard_reader = func() -> String: return _clip
	m._screen.clipboard_offers = true
	return m


func _texts(n: Node) -> Array[String]:
	var out: Array[String] = []
	if n is Label:
		out.append((n as Label).text)
	for c in n.get_children():
		out.append_array(_texts(c))
	return out
