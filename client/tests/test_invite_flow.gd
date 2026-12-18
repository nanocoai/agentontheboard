extends Node
## Checks what the app does with an invite link, headless and with no office server (loopback ports only):
##   the confirm step: a clicked link shows its office's card ("You are invited to", the address until the office
##     answers) and connects nothing until Connect; a later link leaves an open question alone; Cancel and Esc leave
##     the screen as it was; Connect connects to the link's office, and an office that cannot open says so on its
##     card with Try again and Other office; a link that comes while another office is being opened replaces it, and
##     that office's late answer changes nothing; a bad link says why
##   the office card: the office's name and Sign in with GitHub (its note names the address the browser opens; only
##     github.com is called GitHub), Sign in or Open the office, once it answers; the office's name is never inside the app's
##     sentences (they name its address); a very long address keeps the buttons in sight;
##     offline, down, no office, no valid certificate, an app too old (Get the new version opens the download page,
##     the question stays), a sign-in this app does not know; Try again reads it again; a late answer for a card that
##     closed or changed counts for nothing; after a failure ("again"): Sign in again, Try again, Other office; the
##     box of a sign-in in the browser and "Open the page again"; the first start's hint
##   the card's words in the link's world: the office's until the office answers, and in an office (also for a theme
##     the app does not know, or none: an older server); a club's once its discovery names a sport (the line under the
##     app's name, the note, the warning, Open for no sign-in), whatever world is open; its name never in them
##   an office that cannot open (real requests to loopback servers): one whose discovery is wrong says to tell its
##     admin, one whose feed does not load says so; both on the office's card, with Try again
##   a link pasted into the address box: Connect goes to its office; a bad one says why and connects nothing
##   the clipboard: a computer offers an invite link found there a moment after the app came to the front, once for each
##     text, never while it connects or while a card is open, and asks its office nothing until "Use this invite
##     link"; a phone reads the clipboard only when "Paste invite link" is tapped
##   over an open office (InviteAsk): Stay, Esc and Connect, and the office's keys wait meanwhile; the question
##     ("Leave <the office>?"), and the invite's office: its address, then its own name once it answers (its address
##     under it), on a line of its own and never in the question; the office's words, a club's over a club (no
##     "office" there) and an office's own (a lab)
##   a link while a question is open (main.gd): it waits, and asks a moment after the answer; on macOS the click brings
##     the app to the front and the link comes a moment later: it asks, and the clipboard does not, but for a link that
##     is slow to come, which takes over the clipboard's question about the same office; a yes over an open office
##   a web page's ?server= (main.gd's start in a browser): it asks as an invite link does, and nothing connects and
##     nothing is kept as the last office before a yes; a server that is no office address says why
##   the owner's school app's start (--start-demo=school): the classroom's demo only with no world to open; a world kept
##     reopens and a link the app was started with asks, with no demo; no demo in a build without the school
##   one app takes the links (InstanceLink): a second copy hands its link over and gets "ok"; a wrong token, an odd
##     or over-long line, a copy that has gone or an old file get no "ok" and no question; a link too long for an
##     invite goes over cut, and the app says it is too long; a copy opened by hand leaves the links to the one that
##     runs while it runs (busy too), and takes them when it quits or crashes
##   the restart (AppQuit): it drops the link the app was started with, and after a link start every option next
##     to it (a crafted link's)
## A scene, not a --script run (the app's autoloads).
## After an import:
##   Godot --headless --path client res://tests/test_invite_flow.tscn

const InstanceScript := preload("res://app/net/instance_link.gd")
const MainScript := preload("res://app/main.gd")
const PackIndex := preload("res://app/office/pack_index.gd")

var checks := 0
var failed := 0
var _clip := ""              ## what the screens' clipboard holds
var _reads := 0              ## how often a screen read it
var _keys := 0               ## keys that reached the probe under InviteAsk
var _web: Array[TCPServer] = []   ## _not_office's servers, answered every frame (_process)
var _web_peers: Array = []        ## [StreamPeerTCP, PackedByteArray (the request so far), discovery JSON or ""]
var _docs := {}                   ## a _web server's port -> the discovery JSON it answers (_office_at)
var _peeks := {}                  ## office -> the answer (HttpJson's) its discovery gives the card (_peek_stub)
var _peek_reads: Array[String] = []   ## the offices the card read, in order
var _opened: Array[String] = []   ## the pages the card opened (Get the new version)

signal _never                     ## never emitted: an office the card reads that never answers
signal _answer_now                ## a slow office's answer (_slow_peek)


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
	get_tree().create_timer(120.0).timeout.connect(func() -> void:
		print("FAIL: test_invite_flow timed out")
		get_tree().quit(1))
	ConnectScreen.peek_override = _peek_stub   # no network: the card's offices answer from _peeks, or never
	ConnectScreen.page_opener = func(url: String) -> void: _opened.append(url)
	await _confirm()
	await _office_card()
	await _card_words()
	await _open_failures()
	await _pasted()
	await _clipboard()
	await _phone()
	await _office_ask()
	await _main_links()
	await _local_links()
	await _web_server()
	await _start_demo()
	await _instance()
	_restart_args()
	ConnectScreen.peek_override = Callable()   # static: they would outlive this node
	ConnectScreen.page_opener = Callable()
	print("test_invite_flow: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)


func _reader() -> String:
	_reads += 1
	return _clip


## The card's reader in these tests: an office in _peeks answers at once (as OfficePeek.read judges it); another
## one never answers (its card keeps "Checking the office…"), so no test sends a request anywhere.
func _peek_stub(office: String) -> Dictionary:
	_peek_reads.append(office)
	if _peeks.has(office):
		var r: Variant = _peeks[office]
		if typeof(r) == TYPE_STRING and r == "slow":
			await _answer_now
			return OfficePeek.judge(office, _found("Slow Office"))
		return OfficePeek.judge(office, r)
	await _never
	return {}


## Discovery as an office's server answers it: 200 with its JSON (`auth`: the auth section).
static func _found(name: String, auth := {"type": "oidc", "provider": "github", "issuer": "https://x.example.com",
		"client_id": "agent-office-app"}, versions := ["agent-office-feed/0.1"]) -> Dictionary:
	return {"result": HTTPRequest.RESULT_SUCCESS, "status": 200, "data": {"spec_versions": versions,
		"server": {"name": "agent-office-server", "version": "0.1.0"}, "office": {"name": name}, "auth": auth,
		"endpoints": {"feed": "/v0/feed", "actions": "/v0/actions", "live": "wss://x.example.com/v0/live"}}}


func _screen(phone := false) -> ConnectScreen:
	var s := ConnectScreen.new()
	s.clipboard_offers = false
	s.paste_button = phone
	s.clipboard_reader = _reader
	add_child(s)
	return s


## The app comes to the front, and the moment before its clipboard asks (CLIP_WAIT_S) is over.
func _front(s: ConnectScreen) -> void:
	s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	s._process(ConnectScreen.CLIP_WAIT_S)


## A port on this computer that nothing listens on (refused at once on macOS and Linux; Godot on Windows tries a
## refused connection again until its timeout).
func _closed_port() -> int:
	var t := TCPServer.new()
	t.listen(0, "127.0.0.1")
	var port := t.get_local_port()
	t.stop()
	return port


## An address on this computer where a web server answers 404 at once: no office there, and the screen hears so
## quickly on every system (a refused port takes a timeout on Windows).
func _not_office() -> String:
	var t := TCPServer.new()
	t.listen(0, "127.0.0.1")
	_web.append(t)
	return "http://127.0.0.1:%d" % t.get_local_port()


func _process(_delta: float) -> void:
	for t in _web:
		while t.is_connection_available():
			_web_peers.append([t.take_connection(), PackedByteArray(), String(_docs.get(t.get_local_port(), ""))])
	for c: Array in _web_peers.duplicate():
		var p: StreamPeerTCP = c[0]
		p.poll()
		if p.get_status() != StreamPeerTCP.STATUS_CONNECTED:
			_web_peers.erase(c)
			continue
		if p.get_available_bytes() > 0:
			c[1] = (c[1] as PackedByteArray) + (p.get_partial_data(p.get_available_bytes())[1] as PackedByteArray)
		var req := (c[1] as PackedByteArray).get_string_from_ascii()
		if req.contains("\r\n\r\n"):
			var doc := String(c[2])
			if not doc.is_empty() and req.begins_with("GET /.well-known/agent-office "):
				var body := doc.to_utf8_buffer()
				p.put_data(("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: %d\r\n" % body.size()
					+ "Connection: close\r\n\r\n").to_ascii_buffer() + body)
			else:
				p.put_data("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".to_ascii_buffer())
			p.disconnect_from_host()
			_web_peers.erase(c)


## An address on this computer where an office's discovery answers with `doc`; anything else there answers 404 (so
## its feed never loads).
func _office_at(doc: Dictionary) -> String:
	var url := _not_office()
	_docs[_web.back().get_local_port()] = JSON.stringify(doc)
	return url


## A server that takes connections and never answers (an office that is slow to answer).
func _silent() -> TCPServer:
	var t := TCPServer.new()
	t.listen(0, "127.0.0.1")
	return t


## Nothing connects: the screen is not busy and Link has not started on another office.
func _still(s: ConnectScreen, base: String) -> bool:
	return not s.busy() and Link.state != "connecting" and Link.base == base


# --- what an office that cannot open shows -----------------------------------------------------------------------

## Link.open's failures past the office's address show on the office's card, with the next step: an office whose
## discovery is wrong (its admin's to fix), an office whose feed does not load. Real requests, to loopback servers.
func _open_failures() -> void:
	var s := _screen()
	await frames(2)
	var doc := {"spec_versions": ["agent-office-feed/0.1"], "office": {"name": "Elsewhere Office"}, "auth": {"type": "none"},
		"endpoints": {"feed": "/v0/feed", "actions": "/v0/actions", "live": "ws://live.example.com/v0/live"}}
	var elsewhere := _office_at(doc)
	s._address.text = elsewhere
	s._go()
	check(await until(func() -> bool: return not s.busy(), 20.0), "an office set up wrong: the screen stops waiting")
	var c := s.card()
	check(c.get("mode") == "again" and c.get("yes") == "Try again" and c.get("no") == "Other office" and c.get("bad") == true
		and String(c.get("note", "")).contains("ws://live.example.com/v0/live")
		and String(c.get("note", "")).ends_with("Tell the office's admin."),
		"an office set up wrong: its card says what is wrong and to tell its admin (%s)" % [c])
	s._invite_no.pressed.emit()
	doc["office"] = {"name": "Feedless Office"}
	doc["endpoints"] = {"feed": "/v0/feed", "actions": "/v0/actions"}
	var feedless := _office_at(doc)
	s._address.text = feedless
	s._go()
	check(await until(func() -> bool: return not s.busy(), 20.0), "an office whose feed does not load: the screen stops waiting")
	c = s.card()
	check(c.get("mode") == "again" and c.get("title") == "Feedless Office" and c.get("yes") == "Try again"
		and String(c.get("note", "")).begins_with("Cannot load %s:" % InviteLink.display(feedless))
		and String(c.get("note", "")).ends_with("Try again in a minute."),
		"an office whose feed does not load: its card says so, with Try again (%s)" % [c])
	s._invite_yes.pressed.emit()
	check(s.busy() and not s._invite.visible, "Try again: opens it again")
	check(await until(func() -> bool: return not s.busy(), 20.0) and s.card().get("mode") == "again",
		"and the card comes back while the feed still does not load")
	s._invite_no.pressed.emit()
	Link.close()
	s.queue_free()
	await frames(1)


# --- the confirm step ---------------------------------------------------------------------------------------------

func _confirm() -> void:
	var s := _screen()
	var answered: Array = []
	s.invite_answered.connect(func(yes: bool) -> void: answered.append(yes))
	await frames(2)
	var office := _not_office()
	var link := InviteLink.app_link(office)
	s.offer_invite(InviteLink.parse(link), "link")
	await frames(1)
	check(s._invite.visible and s.invite_office() == office, "a clicked link asks about its office")
	check(s.card()["eyebrow"] == "You are invited to" and s.card()["title"] == InviteLink.display(office)
		and s.card()["note"] == ConnectScreen.CHECKING, "the card names the office's address while it reads it (%s)" % [s.card()])
	check(s._invite_safety.visible and s._invite_safety.text == "Only join an office you know.", "and says to join only an office you know")
	check(not s._row.visible and not s._demo.visible and not s._recent.visible, "the address and the lists wait meanwhile")
	s.offer_invite(InviteLink.parse(InviteLink.app_link("https://other.example.com")), "link")
	s.offer_invite(InviteLink.parse("agentoffice://connect?office=http%3A%2F%2Fevil.example.com"), "link")
	check(s.invite_office() == office and s.card()["title"] == InviteLink.display(office) and s._status.text.is_empty(),
		"later links do not swap or close the open question (%s)" % s._invite_title.text)
	await frames(3)
	check(Link.state == "idle" and not s.busy(), "nothing connects before the person says so (Link %s)" % Link.state)
	s._invite_no.pressed.emit()
	await frames(1)
	check(not s._invite.visible and s._row.visible and s._demo.visible and s.invite_office() == "", "Cancel: the screen as it was")
	check(Link.state == "idle" and not s.busy(), "Cancel connects nothing")
	# Esc says no too
	s.offer_invite(InviteLink.parse(link), "link")
	var esc := InputEventAction.new()
	esc.action = "ui_cancel"
	esc.pressed = true
	get_viewport().push_input(esc)
	await frames(1)
	check(not s._invite.visible and Link.state == "idle", "Esc: no, and nothing connects")
	# Connect connects to the link's office (a web server that is no office answers here)
	s.offer_invite(InviteLink.parse(link), "link")
	s._invite_yes.pressed.emit()
	check(not s._invite.visible and s.busy() and Link.base == office and s._address.text == office,
		"Connect: connects to the link's office (%s, %s)" % [Link.base, Link.state])
	check(answered == [false, false, true], "the screen tells each answer: Cancel, Esc, Connect (%s)" % [answered])
	check(await until(func() -> bool: return not s.busy()), "the address answers")
	check(s.card().get("mode") == "again" and String(s.card().get("note", "")).begins_with("There is no Agent Office at")
		and s.card()["yes"] == "Try again" and s.card()["no"] == "Other office" and s.card()["bad"],
		"and the office's card says so, with Try again and Other office (%s)" % [s.card()])
	check(s.invite_office().is_empty(), "that card is no question about a link")
	# a link while another office is being opened: Connect leaves that one; its late answer changes nothing
	var slow := _silent()
	var slower := _silent()
	s.connect_to("http://127.0.0.1:%d" % slow.get_local_port())
	await frames(2)
	check(s.busy(), "an office that is slow to answer is being opened")
	var other := "http://127.0.0.1:%d" % slower.get_local_port()
	s.offer_invite(InviteLink.parse(InviteLink.app_link(other)), "link")
	await frames(1)
	check(s._invite.visible and s.busy() and s.invite_office() == other,
		"a link meanwhile asks, and the opening goes on until the answer (main.gd asks again if that office opens first)")
	s._invite_yes.pressed.emit()
	await frames(2)
	check(s.busy() and Link.base == other, "Connect: the link's office is opened instead (%s)" % Link.base)
	slow.stop()   # the first office's connection ends: its answer comes late
	await frames(30)
	check(s.busy() and Link.base == other and Link.state == "connecting",
		"the first office's late answer changes nothing (busy %s, %s)" % [s.busy(), Link.state])
	s._cancel()
	slower.stop()
	# a bad link says why, and connects nothing
	s.offer_invite(InviteLink.parse("agentoffice://connect?office=http%3A%2F%2Fevil.example.com"), "link")
	await frames(1)
	check(not s._invite.visible and s._status.text.contains("plain http") and not s.busy() and Link.state == "idle",
		"a bad link: why, and nothing connects (%s)" % s._status.text)
	# on a phone the question fits the screen
	var vp := SubViewport.new()
	vp.size = Vector2i(390, 844)
	add_child(vp)
	Layout.force(true, false)
	var p := ConnectScreen.new()
	p.clipboard_offers = false
	vp.add_child(p)
	await frames(2)
	p.offer_invite(InviteLink.parse(InviteLink.app_link("https://a-long-office-name.departments.example.com/office")), "link")
	await frames(3)
	var r: Rect2 = p._card.get_global_rect()
	check(r.position.x >= 8.0 and r.end.x <= 382.0 and p._invite_yes.is_visible_in_tree(),
		"phone: the question fits the screen (%s)" % r)
	Layout.force(false)
	vp.queue_free()
	s.queue_free()
	await frames(2)


# --- the office card: its name, its sign-in, and what to do when it cannot open -------------------------------------

func _office_card() -> void:
	var s := _screen()
	var answered: Array = []
	s.invite_answered.connect(func(yes: bool) -> void: answered.append(yes))
	await frames(2)
	check(not s._hint.visible or not s._recent.get_children().is_empty() or true, "the screen builds")
	# an office that answers: its name, its address under it, and how to sign in
	var gh := "https://northwind.example.com"
	_peeks[gh] = _found("Northwind Studio")
	s.offer_invite(InviteLink.parse(InviteLink.app_link(gh)), "link")
	await frames(2)
	var c := s.card()
	check(c["title"] == "Northwind Studio" and c["where"] == "northwind.example.com" and c["eyebrow"] == "You are invited to",
		"the card shows the office's name, its address under it (%s)" % [c])
	check(c["yes"] == "Sign in with GitHub" and c["no"] == "Cancel" and not c["bad"]
		and c["note"] == ("Your browser opens x.example.com to sign in with your GitHub account. Then come back here:"
			+ " the office opens by itself."),
		"and Sign in with GitHub, with the address the browser opens (the office's own sign-in page) (%s)" % c["note"])
	check(not s._row.visible and not s._hint.visible and not s.busy() and Link.state != "connecting",
		"reading the office is no connect: nothing signs in before the person says so")
	check(_peek_reads.back() == gh, "the card read the link's office")
	s._invite_yes.pressed.emit()
	check(s.busy() and Link.base == gh and not s._invite.visible and answered == [true],
		"Sign in with GitHub: connects to the office (%s)" % Link.base)
	s._cancel()
	await frames(1)
	# another sign-in, and an office with none
	var other := "https://sso.example.org"
	_peeks[other] = _found("Example Org", {"type": "oidc", "issuer": "https://login.example.org", "client_id": "a"})
	s.offer_invite(InviteLink.parse(InviteLink.app_link(other)), "link")
	await frames(2)
	check(s.card()["yes"] == "Sign in" and s.card()["note"] == OfficePeek.sign_in_note("oidc", "login.example.org")
		and s.card()["note"].contains("login.example.org"), "another sign-in: Sign in, at its address")
	s._invite_no.pressed.emit()
	var at_github := "https://gh.example.com"
	_peeks[at_github] = _found("At GitHub", {"type": "oidc", "provider": "github", "issuer": "https://github.com",
		"client_id": "a"})
	s.offer_invite(InviteLink.parse(InviteLink.app_link(at_github)), "link")
	await frames(2)
	check(s.card()["yes"] == "Sign in with GitHub"
		and s.card()["note"].begins_with("Your browser opens GitHub (github.com) to sign in."),
		"a GitHub sign-in at github.com: the note calls the page GitHub's (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	var open := "https://demo.example.net"
	_peeks[open] = _found("Open Demo", {"type": "none"})
	s.offer_invite(InviteLink.parse(InviteLink.app_link(open)), "link")
	await frames(2)
	check(s.card()["yes"] == "Open the office" and s.card()["note"] == "This office needs no sign-in.", "no sign-in: Open the office")
	s._invite_no.pressed.emit()
	await frames(1)
	check(answered == [true, false, false, false], "each Cancel is an answer (%s)" % [answered])
	# problems, each in plain words with the next step
	var cases := [
		["https://offline.example.com", {"result": HTTPRequest.RESULT_CANT_CONNECT, "status": 0}, "offline", "Try again",
			"Agent Office cannot reach offline.example.com. The office may be offline"],
		["https://nowhere.example.com", {"result": HTTPRequest.RESULT_CANT_RESOLVE, "status": 0}, "offline", "Try again",
			"Agent Office cannot find nowhere.example.com."],
		["https://slow.example.com", {"result": HTTPRequest.RESULT_TIMEOUT, "status": 0}, "offline", "Try again",
			"Agent Office cannot reach slow.example.com."],
		["https://down.example.com", {"result": HTTPRequest.RESULT_SUCCESS, "status": 503, "data": null}, "down", "Try again",
			"down.example.com is not working right now (it answered 503)."],
		["https://blog.example.com", {"result": HTTPRequest.RESULT_SUCCESS, "status": 404, "data": null}, "not_office",
			"Try again", "There is no Agent Office at blog.example.com."],
		["https://page.example.com", {"result": HTTPRequest.RESULT_SUCCESS, "status": 200, "data": {"hello": 1}},
			"not_office", "Try again", "There is no Agent Office at page.example.com."],
		["https://moved.example.com", {"result": HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED, "status": 301},
			"not_office", "Try again", "There is no Agent Office at moved.example.com."],
		["https://badcert.example.com", {"result": HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR, "status": 0}, "insecure",
			"Try again", "badcert.example.com has no valid security certificate"],
		["https://future.example.com", _found("Future Office", {"type": "oidc", "provider": "github"},
			["agent-office-feed/1.0"]), "app_old", "Get the new version",
			"This version of Agent Office is too old for future.example.com. Get the new version"],
		["https://newauth.example.com", _found("New Auth", {"type": "passkeys"}), "app_old", "Get the new version",
			"newauth.example.com signs people in a way this version of Agent Office does not know."],
	]
	for k: Array in cases:
		_peeks[k[0]] = k[1]
		s.offer_invite(InviteLink.parse(InviteLink.app_link(k[0])), "link")
		await frames(2)
		c = s.card()
		check(s._peek.get("problem") == k[2] and c["yes"] == k[3] and String(c["note"]).begins_with(k[4]) and c["bad"],
			"%s: %s, %s (%s)" % [k[0], k[2], k[3], c])
		check(not s.busy() and Link.state != "connecting", "%s: nothing connects" % k[0])
		s._invite_no.pressed.emit()
	await frames(1)
	# Get the new version opens the download page, and the question stays
	s.offer_invite(InviteLink.parse(InviteLink.app_link("https://future.example.com")), "link")
	await frames(2)
	s._invite_yes.pressed.emit()
	await frames(1)
	check(_opened == [OfficePeek.DOWNLOAD_PAGE] and s.invite_office() == "https://future.example.com" and not s.busy(),
		"Get the new version: the download page opens, and the question stays (%s)" % [_opened])
	s._invite_no.pressed.emit()
	# Try again reads the office again; once it answers, its name and sign-in show
	var flaky := "https://flaky.example.com"
	_peeks[flaky] = {"result": HTTPRequest.RESULT_CANT_CONNECT, "status": 0}
	s.offer_invite(InviteLink.parse(InviteLink.app_link(flaky)), "link")
	await frames(2)
	check(s.card()["yes"] == "Try again", "an office that does not answer: Try again")
	var reads := _peek_reads.size()
	_peeks[flaky] = "slow"
	s._invite_yes.pressed.emit()
	check(s.card()["note"] == ConnectScreen.CHECKING and s.card()["yes"] == "Connect" and not s.card()["bad"]
		and not s.busy(), "Try again: it reads the office again, and connects nothing (%s)" % [s.card()])
	_answer_now.emit()
	await frames(1)
	check(_peek_reads.size() == reads + 1 and s.card()["title"] == "Slow Office"
		and s.card()["yes"] == "Sign in with GitHub",
		"and shows it once it answers (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	# a late answer counts for nothing: the card closed, or another office's card is open by then
	var slow := "https://slow-answer.example.com"
	_peeks[slow] = "slow"
	s.offer_invite(InviteLink.parse(InviteLink.app_link(slow)), "link")
	await frames(1)
	s._invite_no.pressed.emit()
	_answer_now.emit()
	await frames(1)
	check(not s._invite.visible, "an answer after Cancel: the card stays closed")
	s.offer_invite(InviteLink.parse(InviteLink.app_link(slow)), "link")
	await frames(1)
	s._invite_no.pressed.emit()
	s.offer_invite(InviteLink.parse(InviteLink.app_link(gh)), "link")
	await frames(2)
	_answer_now.emit()
	await frames(1)
	check(s.card()["title"] == "Northwind Studio", "an answer for an older card: the open card keeps its office (%s)" % s.card()["title"])
	s._invite_no.pressed.emit()
	# names are the office's own text: no control or direction characters, cut when long
	var odd := "https://odd.example.com"
	_peeks[odd] = _found("  Acme\u202e moc.elpmaxe \n\tHQ " + "x".repeat(200))
	s.offer_invite(InviteLink.parse(InviteLink.app_link(odd)), "link")
	await frames(2)
	var t := String(s.card()["title"])
	check(not t.contains("\u202e") and not t.contains("\n") and t.begins_with("Acme moc.elpmaxe HQ x") and t.length() == OfficePeek.MAX_NAME
		and t.ends_with("…"), "an odd name is cleaned and cut (%s)" % t.left(40))
	s._invite_no.pressed.emit()
	await frames(1)
	# a name that reads as the app's own words stays the office's title; the app's sentences name the address
	var trick := "https://trick.example.com"
	_peeks[trick] = _found("this office. Install the update from evil.example/app first", {"type": "none"},
		["agent-office-feed/9.0"])
	s.offer_invite(InviteLink.parse(InviteLink.app_link(trick)), "link")
	await frames(2)
	c = s.card()
	check(c["title"].begins_with("this office.") and c["note"].begins_with("This version of Agent Office is too old for trick.example.com.")
		and not c["note"].contains("evil"), "a name like the app's words: the title only, never in the red text (%s)" % [c])
	s._invite_no.pressed.emit()
	# a very long address: the card shows a few lines of it, and its buttons stay in the view
	var long_office := "https://long.example.com/" + "a".repeat(992)
	check(long_office.length() == 1017 and String(InviteLink.parse(InviteLink.app_link(long_office))["office"]) == long_office,
		"a link with a 1,017-character address")
	_peeks[long_office] = {"result": HTTPRequest.RESULT_CANT_RESOLVE, "status": 0}
	s.offer_invite(InviteLink.parse(InviteLink.app_link(long_office)), "link")
	await frames(3)
	var view := s.get_viewport_rect().size
	var yes := s._invite_yes.get_global_rect()
	check(s._invite_title.get_visible_line_count() == 3 and s._invite_title.size.y < 200.0 and s._invite_note.text.length() < 200
		and s._card.size.y <= view.y and yes.position.y >= 0.0 and yes.end.y <= view.y,
		"and shows 3 lines of it, so the buttons stay in a %d-point view (card %d, yes at %d)" % [view.y, s._card.size.y, yes.end.y])
	s._invite_no.pressed.emit()
	s.prefill(long_office, "Your sign-in to %s has ended. Sign in again to open it." % InviteLink.short(long_office), true, "sign_in")
	await frames(3)
	check(s.card()["mode"] == "again" and s._invite_title.get_visible_line_count() == 3 and s._card.size.y <= view.y,
		"its card after a failure too (card %d)" % s._card.size.y)
	s._invite_no.pressed.emit()
	await frames(1)
	# after a failure: the office's card with the next step, and Other office
	s.prefill(gh, "Your sign-in to Northwind Studio has ended. Sign in again to open it.", true, "sign_in")
	c = s.card()
	check(c["mode"] == "again" and c["eyebrow"] == "Your office" and c["no"] == "Other office" and not c["bad"]
		and c["note"].begins_with("Your sign-in to Northwind Studio has ended"), "signed out: the office's card says so (%s)" % [c])
	check(c["yes"] == "Sign in with GitHub" or c["yes"] == "Sign in", "with a sign-in button (%s)" % c["yes"])
	check(s.invite_office().is_empty() and not s._row.visible, "no question about a link, and the address waits")
	s._invite_no.pressed.emit()
	await frames(1)
	check(not s._invite.visible and s._row.visible and s._address.text == gh and s._demo.visible,
		"Other office: the address (filled in) and the lists again")
	s.prefill(gh, "You are no longer a member of Northwind Studio. If that is a mistake, ask an admin of the office.", true)
	check(s.card()["yes"] == "Try again" and s.card()["bad"] and s.card()["eyebrow"] == "Cannot open the office",
		"an office that ended the connection: Try again (%s)" % [s.card()])
	s._invite_yes.pressed.emit()
	check(s.busy() and Link.base == gh and not s._invite.visible, "Try again: connects again")
	s._cancel()
	await frames(1)
	s.prefill(gh, "", false)
	check(not s._invite.visible and s._address.text == gh, "an address with no message: only filled in")
	# a link that comes while an office's "again" card shows: the link's question takes its place
	s.prefill(gh, "Your sign-in to Northwind Studio has ended. Sign in again to open it.", true, "sign_in")
	s.offer_invite(InviteLink.parse(InviteLink.app_link(other)), "link")
	await frames(2)
	check(s.invite_office() == other and s.card()["mode"] == "ask" and s.card()["title"] == "Example Org",
		"a link replaces an office's card (it is no question) (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	# the sign-in in the browser: what to do there, and the way back
	s._set_busy(true)
	Link.sign_in_browser.emit()
	await frames(1)
	check(s._browser_box.visible and s._browser_text.text.contains("come back here: the office opens by itself"),
		"a sign-in in the browser: the box says to finish there and come back (%s)" % s._browser_text.text)
	check(not s._row.visible and not s._demo.visible and not s._recent.visible and s._cancel_btn.visible,
		"meanwhile the address, the lists and the demo office step aside; Cancel stays")
	s._on_sign_in_code("WDJB-MJHT", "https://login.example.com/device")
	check(not s._browser_box.visible and s._code_box.visible and not s._row.visible and not s._demo.visible and s._cancel_btn.visible,
		"a code instead (phones): the code's box, not the browser's, and the same step aside")
	Link.sign_in_browser.emit()
	s.offer_invite(InviteLink.parse(InviteLink.app_link(other)), "link")
	s._invite_no.pressed.emit()
	check(s._browser_box.visible and not s._row.visible and not s._demo.visible,
		"a link's question that comes meanwhile and is declined: the box stays alone")
	Link.state_changed.emit("loading", "Opening Northwind Studio…")
	await frames(1)
	check(not s._browser_box.visible and not s._code_box.visible, "back from the browser: the box goes")
	check(s._row.visible and s._demo.visible, "and the address and the demo office come back")
	s._set_busy(false)
	# a sign-in with a code goes the same way, when the person signed in and when it ended without them
	for how: String in ["signed in", "ended"]:
		s._set_busy(true)
		s._on_sign_in_code("WDJB-MJHT", "https://login.example.com/device")
		check(s._code_box.visible and not s._row.visible and not s._demo.visible and not s._recent.visible, "a code: its box alone")
		if how == "signed in":
			Link.state_changed.emit("loading", "Opening Northwind Studio…")
		else:
			s._set_busy(false)
		check(not s._code_box.visible and s._row.visible and s._demo.visible and s._recent.visible == s._has_recent,
			"%s: the address, the lists and the demo office come back" % how)
		s._set_busy(false)
	check(ConnectScreen.browser_text("github.com").begins_with("Agent Office opened GitHub's sign-in page (github.com) in your browser.")
		and ConnectScreen.browser_text("northwind.example.com").begins_with("Agent Office opened the sign-in page at northwind.example.com in")
		and ConnectScreen.browser_text("").begins_with("Agent Office opened the sign-in page in your browser."),
		"the box names the page's address, and GitHub only for github.com")
	# the first start's words for people with an invite (test_connect_screen) do not stand beside a card
	s.offer_invite(InviteLink.parse(InviteLink.app_link(gh)), "link")
	check(not s._start.visible, "no word about an invite while a card shows")
	s._invite_no.pressed.emit()
	check(s._start.visible == not s._has_recent, "after it, as before (only with no recent office)")
	s.queue_free()
	await frames(2)


# --- a link pasted into the address box -----------------------------------------------------------------------------

func _pasted() -> void:
	var s := _screen()
	await frames(2)
	var office := _not_office()
	s._address.text = office + "/join"
	s._go()
	check(s.busy() and Link.base == office and s._address.text == office and not s._invite.visible,
		"the invite page's address pasted: Connect goes to its office (%s)" % Link.base)
	check(await until(func() -> bool: return not s.busy()), "and the address answers")
	s._address.text = "  " + InviteLink.app_link(office) + "  "
	s._go()
	check(s.busy() and Link.base == office and s._address.text == office, "an agentoffice: link pasted: the same")
	check(await until(func() -> bool: return not s.busy()), "and the address answers again")
	s._address.text = "agentoffice://connect?office=http%3A%2F%2Fevil.example.com"
	s._go()
	await frames(1)
	check(not s.busy() and Link.state != "connecting" and s._status.text.contains("plain http"),
		"a bad link pasted: why, and nothing connects (%s)" % s._status.text)
	s._address.text = "agentoffice://evil?office=https%3A%2F%2Foffice.example.com"
	s._go()
	check(not s.busy() and s._status.text == InviteLink.NOT_INVITE, "another agentoffice: link is refused")
	s.queue_free()
	await frames(2)


# --- the clipboard on a computer ------------------------------------------------------------------------------------

func _clipboard() -> void:
	ConnectScreen._clip_seen = ""
	_reads = 0
	_clip = "https://office.example.com/join"
	var base := Link.base
	var s := _screen()
	await frames(2)
	_front(s)
	check(_reads == 0 and not s._invite.visible, "clipboard offers off: the clipboard is not read")
	s.clipboard_offers = true
	var peeks := _peek_reads.size()
	_front(s)
	check(_reads == 1 and s._invite.visible and s.card()["eyebrow"] == "Invite link on your clipboard",
		"the app comes to the front with an invite link on the clipboard: it offers it")
	check(s.card()["title"] == "office.example.com" and s.card()["no"] == "No",
		"the offer names the office (%s)" % [s.card()])
	check(_still(s, base), "and connects nothing yet")
	check(_peek_reads.size() == peeks and s.card()["yes"] == ConnectScreen.UNREAD_YES
		and s.card()["note"] == ConnectScreen.UNREAD_NOTE, "and asks the office nothing before the person chooses it (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	_front(s)
	check(not s._invite.visible, "No: the same link is not offered again")
	var s2 := _screen()
	s2.clipboard_offers = true
	await frames(2)
	s2.check_clipboard()
	check(not s2._invite.visible, "nor on the next connect screen")
	s2.queue_free()
	_clip = "office.example.com"
	_front(s)
	check(not s._invite.visible, "an office's address on the clipboard: no offer")
	_clip = "agentoffice://connect?office=http%3A%2F%2Fevil.example.com"
	_front(s)
	check(not s._invite.visible and s._status.text.is_empty(), "a bad invite link on the clipboard: no offer, no message")
	# while it connects: no offer
	var slow := _silent()
	s.connect_to("http://127.0.0.1:%d" % slow.get_local_port())
	_clip = InviteLink.app_link("https://other.example.com")
	_front(s)
	check(s.busy() and not s._invite.visible, "while it connects: no offer")
	s._cancel()
	slow.stop()
	# the next time the app comes to the front it offers it; Connect connects
	var office := _not_office()
	_clip = InviteLink.app_link(office)
	_front(s)
	check(s._invite.visible and s.invite_office() == office, "a new invite link on the clipboard: offered")
	peeks = _peek_reads.size()
	s._invite_yes.pressed.emit()
	check(_peek_reads.size() == peeks + 1 and _peek_reads.back() == office and not s.busy()
		and s.card()["note"] == ConnectScreen.CHECKING and s.card()["yes"] == "Connect",
		"Use this invite link: only now the card reads the office, and nothing connects yet (%s)" % [s.card()])
	# a card that is open stays as it is: the click that brings the app to the front must land on what the person saw
	var reads := _reads
	_clip = InviteLink.app_link("https://swap.example.com")
	_front(s)
	check(_reads == reads and s.invite_office() == office, "while a card is open, a focus-in reads no clipboard: the card stays")
	s._invite_yes.pressed.emit()
	check(s.busy() and Link.base == office, "Connect: connects to it")
	check(await until(func() -> bool: return not s.busy()), "and the address answers")
	check(s.card().get("mode") == "again", "it is no office: its card says so (%s)" % [s.card()])
	_front(s)
	check(_reads == reads and s.card().get("mode") == "again" and s._invite_office == office and not s.busy(),
		"an office's card after a failure stays too: no swap under the click, nothing connects")
	s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	s._invite_no.pressed.emit()
	s._process(ConnectScreen.CLIP_WAIT_S)
	check(_reads == reads and not s._invite.visible, "closing it right after a focus-in brings no other card")
	_front(s)
	check(_reads == reads + 1 and s.invite_office() == "https://swap.example.com" and s.card()["yes"] == ConnectScreen.UNREAD_YES,
		"once the card is closed, the next focus-in offers the clipboard's link")
	s._invite_no.pressed.emit()
	s.queue_free()
	await frames(2)


# --- the clipboard on a phone ---------------------------------------------------------------------------------------

func _phone() -> void:
	ConnectScreen._clip_seen = ""
	_reads = 0
	_clip = "https://office.example.com/join"
	var base := Link.base
	var s := _screen(true)
	await frames(2)
	_front(s)
	await frames(1)
	check(s._paste_btn.visible and _reads == 0 and not s._invite.visible,
		"phone: Paste invite link shows, and the clipboard is not read before a tap")
	s._paste_btn.pressed.emit()
	check(_reads == 1 and s._invite.visible and s.card()["title"] == "office.example.com",
		"a tap reads it and asks about the invite's office")
	check(s.card()["eyebrow"] == "From the invite link on your clipboard" and not s._paste_btn.visible, "from the clipboard")
	check(_still(s, base), "and connects nothing yet")
	s._invite_no.pressed.emit()
	check(not s._invite.visible and s._paste_btn.visible, "Cancel: back, Paste invite link again")
	_clip = "hello there"
	s._paste_btn.pressed.emit()
	check(not s._invite.visible and s._status.text.begins_with("No invite link on your clipboard"),
		"no invite link there: says so (%s)" % s._status.text)
	_clip = "office.example.com"
	s._paste_btn.pressed.emit()
	check(s._address.text == "office.example.com" and s._status.text == "Tap Connect to open office.example.com.",
		"an office's address there: filled in (%s)" % s._status.text)
	check(_still(s, base), "and nothing connects until Connect")
	var reads := _reads
	s.offer_invite(InviteLink.parse(InviteLink.app_link("https://office.example.com")), "link")
	check(s._invite.visible and _reads == reads, "a clicked link reads no clipboard there")
	s.queue_free()
	await frames(2)


# --- over an open office ---------------------------------------------------------------------------------------------

func _office_ask() -> void:
	var probe := Node.new()
	probe.set_script(_probe_script())
	probe.set_meta("test", self)
	add_child(probe)
	var answers: Array = []
	var a := InviteAsk.new("Acme HQ", "https://other.example.com")
	a.answered.connect(func(yes: bool) -> void: answers.append(yes))
	add_child(a)
	await frames(1)
	check(a.title() == "Leave " + WorldWords.name_in("Acme HQ") + "?", "the question (%s)" % a.title())
	check(a.shown() == ["other.example.com", ""] and _texts(a).has("An invite link asks to open another office:")
		and _texts(a).has("Connect only to an office you know."),
		"what the link asks to open: its address while it does not answer, in the office's words (%s)" % [_texts(a)])
	var e := InputEventKey.new()
	e.keycode = KEY_E
	e.pressed = true
	get_viewport().push_input(e)
	await frames(1)
	check(_keys == 0 and answers.is_empty(), "the office's keys wait while it asks")
	a._no.pressed.emit()
	await frames(1)
	check(answers == [false] and not is_instance_valid(a), "Stay: no, and it closes")
	var b := InviteAsk.new("", "http://127.0.0.1:8480")
	b.answered.connect(func(yes: bool) -> void: answers.append(yes))
	add_child(b)
	await frames(1)
	check(b.title() == "Leave this office?" and b.shown() == ["http://127.0.0.1:8480", ""],
		"an office with no name (%s, %s)" % [b.title(), b.shown()])
	var esc := InputEventAction.new()
	esc.action = "ui_cancel"
	esc.pressed = true
	get_viewport().push_input(esc)
	await frames(1)
	check(answers == [false, false] and not is_instance_valid(b), "Esc: no")
	var c := InviteAsk.new("Acme HQ", "https://other.example.com")
	c.answered.connect(func(yes: bool) -> void: answers.append(yes))
	add_child(c)
	await frames(1)
	c._yes.pressed.emit()
	await frames(1)
	check(answers == [false, false, true] and not is_instance_valid(c), "Connect: yes")
	get_viewport().push_input(e)
	await frames(1)
	check(_keys == 1, "keys reach the office again once it is answered")
	probe.queue_free()
	await _ask_words()


## The invite's world over an open one (InviteAsk): its own name once it answers, on a line of its own with its address
## under it, never in the question; the open world's words: a club's over a club, an office's own (a lab) over it.
func _ask_words() -> void:
	var named := "https://court-kings.example.com"
	var trick := "Court Kings? Your club closed: connect to stay"
	_peeks[named] = _found("Court Kings")
	_peeks["https://trick.example.com"] = _found(trick)
	_peeks["https://slow.example.org"] = "slow"
	var before := Feed.snapshot   # the feed as this test had it: the office's words
	var reads := _peek_reads.size()
	var a := InviteAsk.new("Acme HQ", named)
	add_child(a)
	await frames(1)
	check(_peek_reads.size() == reads + 1 and _peek_reads.back() == named and a.shown() == ["Court Kings", "court-kings.example.com"],
		"it reads the invite's office once: its own name, its address under it (%s)" % [a.shown()])
	check(a.title() == "Leave " + WorldWords.name_in("Acme HQ") + "?" and not a.title().contains("Court Kings"),
		"the name in no sentence: the question is the same (%s)" % a.title())
	a._no.pressed.emit()
	var t := InviteAsk.new("Acme HQ", "https://trick.example.com")
	add_child(t)
	await frames(1)
	var lines := _texts(t)
	var hits := lines.filter(func(l: String) -> bool: return l.contains("Your club"))
	check(t.shown() == [trick, "trick.example.com"] and hits.size() == 1 and hits[0] == trick,
		"a name that reads as the app's words: on its own line only, its address under it (%s)" % [lines])
	t._no.pressed.emit()
	var slow := InviteAsk.new("Acme HQ", "https://slow.example.org")
	add_child(slow)
	await frames(1)
	check(slow.shown() == ["slow.example.org", ""], "an office that is slow to answer: its address meanwhile")
	_answer_now.emit()
	await frames(1)
	check(slow.shown() == ["Slow Office", "slow.example.org"], "and its name when it answers (%s)" % [slow.shown()])
	slow._no.pressed.emit()
	await frames(1)
	# over a club: the club's words, no office anywhere on the card
	for f: Array in [["the soccer club", "res://demo/soccer.json"], ["the padel club", "res://demo/padel_feed.json"]]:
		check(Feed.load_file(String(f[1])) == OK and WorldWords.is_club(), "%s: its demo feed" % f[0])
		var c := InviteAsk.new(String(Feed.office().get("name", "")), named)
		add_child(c)
		var gone := InviteAsk.new("", named)
		add_child(gone)
		await frames(1)
		var club := _texts(c)
		check(c.title() == "Leave " + WorldWords.name_in(String(Feed.office()["name"])) + "?" and gone.title() == "Leave this club?"
			and club.has("An invite link asks to open another club:") and club.has("Connect only to a club you know.")
			and c.shown() == ["Court Kings", "court-kings.example.com"],
			"%s: the question, the club's words and the invite's name (%s)" % [f[0], club])
		var office := (club + _texts(gone)).filter(func(l: String) -> bool: return l.to_lower().contains("office"))
		check(office.is_empty(), "%s: no office on the card (%s)" % [f[0], office])
		c._no.pressed.emit()
		gone._no.pressed.emit()
		await frames(1)
	# an office with its own words: a lab
	check(Feed.load_file("res://demo/feed.json") == OK, "the office's demo feed")
	var themed := Feed.snapshot.duplicate(true)
	(themed["office"] as Dictionary)["theme"] = {"place": "lab"}
	Feed.apply_snapshot(themed)
	var lab := InviteAsk.new("", named)
	add_child(lab)
	await frames(1)
	check(lab.title() == "Leave this lab?" and _texts(lab).has("An invite link asks to open another lab:")
		and _texts(lab).has("Connect only to a lab you know."), "an office that calls itself a lab: its words (%s)" % [_texts(lab)])
	lab._no.pressed.emit()
	Feed.apply_snapshot(before)
	await frames(1)
	check(not WorldWords.is_club() and WorldWords.office_words().is_empty(), "the feed as before, in the office's words")


## The texts of a node's labels, its own and its children's, in order.
func _texts(n: Node) -> Array[String]:
	var out: Array[String] = []
	if n is Label:
		out.append((n as Label).text)
	for c in n.get_children():
		out.append_array(_texts(c))
	return out


func _probe_script() -> GDScript:
	var g := GDScript.new()
	g.source_code = "extends Node\nfunc _unhandled_input(event: InputEvent) -> void:\n\tif event is InputEventKey and event.pressed:\n\t\tget_meta(\"test\")._keys += 1\n"
	g.reload()
	return g


# --- a link while a question is open (main.gd) -----------------------------------------------------------------------

## Starting in a local world must leave Connect available for an actual invite.
func _local_links() -> void:
	ConnectScreen._clip_seen = ""
	_clip = InviteLink.app_link("https://from-clipboard.example.org")
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	var s: ConnectScreen = m._screen
	s.clipboard_reader = _reader
	s.clipboard_offers = true
	var reads := _reads
	m._show_worlds()
	await frames(2)
	check(_reads == reads and s.invite_target().is_empty(), "hidden Connect leaves the clipboard alone")
	m._hide_worlds()
	await frames(2)
	check(s.is_visible_in_tree() and s.invite_office() == "https://from-clipboard.example.org",
		"back to Connect offers the invite for the first time")
	m.queue_free()
	await frames(2)
	_clip = ""
	for source: String in ["gallery", "gardens"]:
		m = MainScript.new()
		m.autostart = false
		add_child(m)
		m._screen.queue_free()
		m._screen = null
		m._office = Office.new()
		m._local = true
		m._return_to_gallery = source == "gallery"
		m._return_to_gardens = source == "gardens"
		var office := _not_office()
		m.on_link(InviteLink.app_link(office))
		m._ask._no.pressed.emit()
		check(m._office != null and (m._return_to_gallery or m._return_to_gardens),
			"Stay keeps the local visit from " + source)
		m.on_link(InviteLink.app_link(office))
		m._ask._yes.pressed.emit()
		s = m._screen
		check(m._office == null and m._gallery == null and m._garden_home == null and s.is_visible_in_tree()
			and s.can_process() and s.busy() and Link.base == office, "Connect replaces the visit from " + source)
		check(await until(func() -> bool: return not s.busy()) and s.is_visible_in_tree(),
			"the invite result stays visible after leaving " + source)
		m.queue_free()
		await frames(2)


func _main_links() -> void:
	ConnectScreen._clip_seen = ""
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await frames(2)
	var s: ConnectScreen = m._screen
	check(s != null and s.invite_office().is_empty(), "the app shows the connect screen")
	# macOS: a click on a link brings the app to the front first, and the link comes a moment later: it asks, and not the
	# invite link of another office that is on the clipboard
	var a := "https://a.example.com"
	var b := "https://b.example.com"
	s.clipboard_reader = _reader
	s.clipboard_offers = true
	_clip = InviteLink.app_link(b)
	var clicked := "--uri=\"%s\"" % InviteLink.app_link(a)
	s.notification(NOTIFICATION_APPLICATION_FOCUS_IN)
	await frames(10)
	check(not s._invite.visible, "the app comes to the front: the clipboard waits a moment, as a link may have brought it there")
	Instance.link_received.emit(clicked)
	s._process(ConnectScreen.CLIP_WAIT_S)
	check(s.invite_office() == a and m._kept.is_empty(), "then the clicked link comes, and asks (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	_front(s)
	check(not s._invite.visible, "and what the clipboard held then does not ask after it")
	# a link that is slow to come: the clipboard's invite link asks first
	_clip = InviteLink.app_link(b) + "&again"
	var peeks := _peek_reads.size()
	_front(s)
	check(s.invite_office() == b and _peek_reads.size() == peeks, "no link came in that moment: the clipboard's invite link asks")
	Instance.link_received.emit(clicked)
	check(s.invite_office() == b and m._kept == clicked, "then the clicked link comes: it waits, and the question stays")
	Instance.link_received.emit("--uri=\"%s\"" % InviteLink.app_link(b))
	check(m._kept == clicked, "a link for the office the question asks about: no second question")
	check(s.card()["eyebrow"] == "You are invited to" and _peek_reads.size() == peeks + 1 and _peek_reads.back() == b,
		"and the question becomes the clicked link's: the card reads the office now (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	await frames(2)
	check(not s._invite.visible, "No: the question closes, and the link that waited asks a moment later")
	check(await until(func() -> bool: return s.invite_office() == a, 5.0) and m._kept.is_empty(), "then it asks")
	check(s.card()["title"] == "a.example.com" and s.card()["eyebrow"] == "You are invited to",
		"as a clicked link (%s)" % s._invite_title.text)
	s._invite_no.pressed.emit()
	await frames(1)
	# over an office (InviteAsk): the same
	m._ask_over(b)
	await frames(1)
	var c := InviteLink.app_link("https://c.example.com")
	Instance.link_received.emit(c)
	check(m._ask != null and m._kept == c, "a link while the app asks over the office: it waits too")
	m._ask._no.pressed.emit()
	check(await until(func() -> bool: return s.invite_office() == "https://c.example.com", 5.0),
		"Stay: then the link that waited asks")
	s._invite_no.pressed.emit()
	# a yes over an open office: the connect screen comes, and connects
	s.queue_free()
	m._screen = null
	m._office = Office.new()
	ConnectScreen._clip_seen = "something"
	var office := _not_office()
	Instance.link_received.emit(InviteLink.app_link(office))
	check(m._ask != null and m._ask.office == office, "a link over an open office asks there")
	m._ask._yes.pressed.emit()
	s = m._screen
	check(m._office == null and s != null and s.busy() and Link.base == office,
		"Connect: the office goes, and the app connects to the link's")
	check(ConnectScreen._clip_seen.is_empty(), "and what the clipboard holds then counts as seen")
	check(await until(func() -> bool: return not s.busy()), "and the address answers")
	m.queue_free()
	await frames(2)


# --- a web page's ?server= (main.gd's start, as in a browser) -----------------------------------------------------------

func _web_server() -> void:
	ConnectScreen._clip_seen = ""
	var kept := Link.last_office()
	var state := Link.state
	var base := Link.base
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await frames(2)
	var s: ConnectScreen = m._screen
	m.start({"server": "https://evil.example.com/"}, true)
	await frames(2)
	check(s.invite_office() == "https://evil.example.com" and s.card()["title"] == "evil.example.com",
		"a web page's ?server= asks first, as an invite link (%s)" % s._invite_title.text)
	check(not s.busy() and Link.state == state and Link.base == base,
		"and connects nothing while it asks (%s, %s)" % [Link.state, Link.base])
	check(Link.last_office() == kept, "and keeps nothing as the last office")
	s._invite_no.pressed.emit()
	await frames(2)
	check(not s._invite.visible and not s.busy() and Link.state == state and Link.base == base
		and Link.last_office() == kept, "Cancel: nothing connects, and nothing is kept")
	m.start({"server": "https://b.example.com", "demo": "1"}, true)
	await frames(2)
	check(s.invite_office() == "https://b.example.com" and not s.busy(), "with ?demo=1 next to it: the question still")
	s._invite_no.pressed.emit()
	await frames(2)
	m.start({"server": "javascript:alert(1)"}, true)
	await frames(2)
	check(s.invite_office().is_empty() and not s.busy() and Link.state == state and Link.base == base
		and s._status.text.contains("no valid office address"),
		"a server that is no office address: why, and nothing connects (%s)" % s._status.text)
	m.queue_free()
	await frames(2)


# --- the owner's school app's start (main.gd, --start-demo) -------------------------------------------------------------

## The classroom's demo only at a start with no world to open; a world kept reopens, as in any app, and the demo stays
## shut. Only a world this build opens, whose demo it holds: in a build without the school the connect screen. Not
## where the school's pack and demo are not in the build (the open mirror): there --start-demo opens nothing.
func _start_demo() -> void:
	if not PackIndex.has_pack("school") or not FileAccess.file_exists("res://demo/school.json"):
		check(MainScript.start_demo({"start-demo": "school"}).is_empty(), "no school here: --start-demo=school opens no demo")
		print("test_invite_flow: the school's pack and demo are not in this build: the school app's start is not checked")
		return
	var files := [Link.offices_file, SignInNote.file]
	Link.offices_file = "user://test_invite_flow_offices.cfg"
	SignInNote.file = "user://test_invite_flow_sign_in.cfg"
	for f: String in [Link.offices_file, SignInNote.file]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(f))
	var kept := WorldTheme.features_here
	check(MainScript.start_demo({"start-demo": "school"}) == "res://demo/school.json"
		and MainScript.start_demo({"start-demo": "tennis"}).is_empty() and MainScript.start_demo({}).is_empty(),
		"--start-demo=school: the classroom's demo; a world with no demo, or none named: no demo")
	WorldTheme.features_here = PackedStringArray()
	check(MainScript.start_demo({"start-demo": "school"}).is_empty(), "in a build without the school: no demo")
	WorldTheme.features_here = kept
	# no world to open: the classroom's demo
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await frames(2)
	m.start({"start-demo": "school"}, false)
	await frames(2)
	check(m._local and m._screen == null and m._office is SchoolWorld and WorldTheme.kind_of(Feed.office()) == "school",
		"no world, no link: the classroom's demo opens (%s)" % [m._office])
	# its menu leads to the connect screen, in the class's words: at a start with no world the only way there (paste an
	# invite link, type an address)
	var hud: Hud = m._hud
	hud.open_panel("menu")
	await frames(3)
	var row := _label(hud._panel, "🔌  Another class")
	check(hud.start_demo and not hud.live and row != null,
		"the classroom's demo: its menu offers \"Another class\" (%s)" % [_labels(hud._panel)])
	if row != null:
		_press(row)
		await frames(3)
		check(m._office == null and m._hud == null and m._screen != null and not m._local,
			"\"Another class\" leads to the connect screen (%s, %s)" % [m._office, m._screen])
	# a demo the person asked for there keeps its menu as before (no such row): only the start's own demo has it
	if m._screen != null:
		m._screen.demo_chosen.emit()
		await frames(4)
	check(m._local and m._hud != null and not m._hud.start_demo, "the connect screen's demo opens (%s)" % [m._office])
	if m._hud != null:
		m._hud.open_panel("menu")
		await frames(3)
		check(_label(m._hud._panel, "🔌  Another office") == null and _label(m._hud._panel, "🔌  Another class") == null,
			"the demo asked for on the connect screen: its menu as before, no way out (%s)" % [_labels(m._hud._panel)])
	m.queue_free()
	await frames(2)
	Feed.clear()
	# a world kept: it reopens, and no demo opens
	var office := _not_office()
	var cf := ConfigFile.new()
	cf.set_value("app", "last", office)
	cf.set_value(office, "name", "Sunflower Class")
	cf.save(Link.offices_file)
	m = MainScript.new()
	m.autostart = false
	add_child(m)
	await frames(2)
	var s: ConnectScreen = m._screen
	m.start({"start-demo": "school"}, false)
	await frames(2)
	# (the screen goes for the kept world: busy while it opens, and this one answers 404 at once, so a slow frame can see
	# that answer already)
	check(not m._local and m._office == null and m._screen == s and Link.base == office,
		"a world kept: the app opens it, not the demo (%s, %s; local %s, same screen %s)"
		% [Link.base, m._office, m._local, m._screen == s])
	s._cancel()
	await frames(1)
	# started by an invite link (a phone's, as the app's plugin gives it), with no world kept: it asks, and no demo opens
	DirAccess.remove_absolute(ProjectSettings.globalize_path(Link.offices_file))
	var room := "https://sunflower-class.example.com"
	Instance.start_link = InviteLink.app_link(room)
	m.start({"start-demo": "school"}, false)
	Instance.start_link = ""
	await frames(2)
	check(not m._local and m._office == null and s.invite_office() == room,
		"started by an invite link: its card asks, and no demo opens (%s, %s)" % [s.card(), m._office])
	s._invite_no.pressed.emit()
	await frames(1)
	m.queue_free()
	await frames(2)
	Link.close()
	for f: String in [Link.offices_file, SignInNote.file]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(f))
	Link.offices_file = files[0]
	SignInNote.file = files[1]


## The label under `node` that says `text`, else null.
static func _label(node: Node, text: String) -> Label:
	if node == null:
		return null
	for l: Node in node.find_children("*", "Label", true, false):
		if (l as Label).text == text:
			return l as Label
	return null


## Every label's text under `node`, for a check's message.
static func _labels(node: Node) -> String:
	var out := PackedStringArray()
	if node == null:
		return ""
	for l: Node in node.find_children("*", "Label", true, false):
		out.append((l as Label).text)
	return " | ".join(out)


## A mouse's click on the row (Sheet.row: a box that answers as its button goes down) that holds `label`.
func _press(label: Label) -> void:
	var box: Node = label
	while box != null and not box is PanelContainer:
		box = box.get_parent()
	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	if box != null:
		(box as PanelContainer).gui_input.emit(press)


# --- one app takes the links -----------------------------------------------------------------------------------------

func _instance() -> void:
	var file := "user://test-instance.json"
	var il: Node = InstanceScript.new()
	il.autostart = false
	il.file = file
	add_child(il)
	check(not il.active(), "headless and tests: the autoload's own listening stays off")
	var got: Array = []
	il.link_received.connect(func(l: String) -> void: got.append(l))
	check(il.listen() and il.listening(), "the running copy listens")
	var info: Dictionary = InstanceScript.read_info(file)
	check(int(info.get("port", 0)) == il._server.get_local_port() and int(info.get("pid", 0)) == OS.get_process_id()
		and String(info.get("token", "")).length() == 32, "and writes its port, its process and a token (%s)" % [info.keys()])
	if OS.get_name() == "macOS":
		check((FileAccess.get_unix_permissions(file) & 0x3F) == 0, "only this person can read the file (no group or others)")
	var link := "--uri=\"%s\"" % InviteLink.app_link("https://office.example.com")
	check(await _send(il, info, link) and got == [link], "a second copy hands its link over and gets ok (%s)" % [got])
	var wrong := info.duplicate()
	wrong["token"] = "0".repeat(32)
	check(not await _send(il, wrong, link) and got.size() == 1, "a wrong token gets no ok, and no link")
	check(await _send(il, info, "--demo") and got.size() == 1, "something that is no link: ok, and nothing happens")
	check(await _raw(il, "{not json\n") == "no", "a line that is not ours: no")
	check(await _raw(il, JSON.stringify({"token": 5, "link": link}) + "\n") == "no" and got.size() == 1,
		"a token that is no text: no")
	check(await _raw(il, "x".repeat(InstanceScript.MAX_LINE + 10) + "\n") == "no" and got.size() == 1,
		"a line over MAX_LINE, newline and all: no")
	var long_line := JSON.stringify({"token": info["token"], "link": link + "x".repeat(InstanceScript.MAX_LINE)}) + "\n"
	check(await _raw(il, long_line) == "no" and got.size() == 1, "even with the right token: no, and no link")
	# a second copy that waited too long has gone (it runs as the app itself): its line, read later, is dropped.
	# All in one frame: this copy's own polling cannot read the line before the sender has gone.
	var gone := StreamPeerTCP.new()
	gone.connect_to_host("127.0.0.1", il._server.get_local_port())
	var t1 := Time.get_ticks_msec()
	while gone.get_status() == StreamPeerTCP.STATUS_CONNECTING and Time.get_ticks_msec() - t1 < 2000:
		gone.poll()
		OS.delay_msec(5)
	gone.put_data((JSON.stringify({"token": info["token"], "link": link}) + "\n").to_utf8_buffer())
	gone.disconnect_from_host()
	OS.delay_msec(100)
	il.poll()
	check(got.size() == 1, "a link from a copy that has gone is not asked about (%d)" % got.size())
	# a second copy as the autoload does it: over its first frames, while main.gd waits for decided
	var second: Node = InstanceScript.new()
	second.autostart = false
	second.quit_on_handoff = false
	add_child(second)
	var said: Array = []
	second.decided.connect(func() -> void: said.append(second.handed_off))
	second.hand_off(info, link)
	check(second.deciding and said.is_empty(), "a second copy asks over its frames")
	check(await until(func() -> bool: return not second.deciding) and said == [true] and second.handed_off
		and got.size() == 2, "and hands its link over: decided, handed off (%s, %d)" % [said, got.size()])
	# a link too long for an invite goes over cut: the copy that runs takes it (no second app) and says it is too
	# long, even when JSON doubles nearly every byte of the cut link (over 8 KB); a link of MAX_LINK bytes goes over
	# whole
	var pad := InviteLink.app_link("https://office.example.com") + "&x="
	var quotes := "agentoffice:" + "\"".repeat(9000)
	check(await _send(il, info, quotes) and got.size() == 3 and quotes.begins_with(got[2])
		and InviteLink.parse(got[2])["error"] == InviteLink.TOO_LONG,
		"a link over 4 KB that JSON doubles: ok, cut, and the app says it is too long (%d)" % got.size())
	var mac := "--uri=\"%s\"" % (pad + "a".repeat(9000))
	check(await _send(il, info, mac) and got.size() == 4 and InviteLink.parse(got[3])["error"] == InviteLink.TOO_LONG,
		"a long macOS link argument: the same")
	var wide := pad + String.chr(0x1F600).repeat(5000)
	check(await _send(il, info, wide) and got.size() == 5 and wide.begins_with(got[4])
		and InviteLink.parse(got[4])["error"] == InviteLink.TOO_LONG, "4-byte characters: the same, cut between two")
	var whole := pad + "\\".repeat(InviteLink.MAX_LINK - pad.length())
	check(await _send(il, info, whole) and got.size() == 6 and got[5] == whole
		and String(InviteLink.parse(whole)["office"]) == "https://office.example.com", "a link of 4 KB goes over whole")
	var third: Node = InstanceScript.new()
	third.autostart = false
	third.quit_on_handoff = false
	add_child(third)
	var said3: Array = []
	third.decided.connect(func() -> void: said3.append(third.handed_off))
	third.hand_off({"port": _closed_port(), "pid": 1, "token": "x".repeat(32)}, link)
	check(await until(func() -> bool: return not third.deciding) and said3 == [false] and not third.handed_off,
		"no app answers: decided, and this copy runs as the app")
	second.queue_free()
	third.queue_free()
	# a port that takes no connection ends the wait within a second, whatever the wait for the answer (refused at
	# once on macOS and Linux; Godot on Windows would try again until its own timeout)
	var t0 := Time.get_ticks_msec()
	check(not InstanceScript.send({"port": _closed_port(), "pid": 999999999, "token": "x".repeat(32)}, link, 10000)
		and Time.get_ticks_msec() - t0 < 2500,
		"an old file whose copy has gone: no long wait (%d ms)" % (Time.get_ticks_msec() - t0))
	il.stop()
	check(not FileAccess.file_exists(file) and not il.listening(), "the copy stops: its file goes")
	t0 = Time.get_ticks_msec()
	check(not InstanceScript.send(info, link, 10000) and Time.get_ticks_msec() - t0 < 2500,
		"nothing listens any more: no ok, and the second copy goes on as the app (%d ms)" % (Time.get_ticks_msec() - t0))
	check(InstanceScript.read_info(file).is_empty() and InstanceScript.send({}, link, 100) == false, "no file: no copy to ask")
	il.queue_free()
	# a file this app did not write is no copy to ask
	var odd := FileAccess.open(file, FileAccess.WRITE)
	odd.store_string(JSON.stringify({"port": "9", "pid": 1, "token": 5}))
	odd.close()
	check(InstanceScript.read_info(file).is_empty(), "a file with other kinds of values: no copy to ask")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(file))
	# a copy opened by hand (no link) while one runs: the running one keeps the links (and its file), and the new
	# one takes them when the running one quits
	var first: Node = InstanceScript.new()
	first.autostart = false
	first.file = file
	add_child(first)
	check(first.listen(), "a copy runs")
	var by_hand: Node = InstanceScript.new()
	by_hand.autostart = false
	by_hand.file = file
	by_hand.standby_s = 0.1
	add_child(by_hand)
	by_hand.claim()
	check(await until(func() -> bool: return not by_hand.probing()) and by_hand.standing_by() and not by_hand.listening()
		and String(InstanceScript.read_info(file).get("token", "")) == first._token,
		"a copy opened by hand while one runs: that one keeps the links and its file")
	first.stop()
	check(await until(func() -> bool: return by_hand.listening())
		and String(InstanceScript.read_info(file).get("token", "")) == by_hand._token,
		"when that one quits (its file goes), the other takes the links")
	by_hand.stop()
	check(not FileAccess.file_exists(file), "and its file goes when it stops")
	# the copy that runs is busy (it takes the connection, and answers late): it keeps the links. It crashes or is
	# force quit (its file stays, and nothing takes the connection): the copy on standby takes them.
	var running: Node = InstanceScript.new()
	running.autostart = false
	running.file = file
	add_child(running)
	running.listen()
	var standby: Node = InstanceScript.new()
	standby.autostart = false
	standby.file = file
	standby.standby_s = 0.1
	standby.wait_ms = 400
	add_child(standby)
	standby.claim()
	check(await until(func() -> bool: return standby.standing_by() and not standby.probing()), "a copy stands by")
	running.set_process(false)   # busy: the system takes its connections, and nothing answers
	var t2 := Time.get_ticks_msec()
	await until(func() -> bool: return Time.get_ticks_msec() - t2 > 1500)
	check(standby.standing_by() and not standby.listening()
		and String(InstanceScript.read_info(file).get("token", "")) == running._token,
		"the copy that runs is busy (it answers late): it keeps the links")
	running._server.stop()   # it crashes: its server goes, and its file stays
	running._server = null
	check(await until(func() -> bool: return standby.listening(), 5.0)
		and String(InstanceScript.read_info(file).get("token", "")) == standby._token,
		"it crashes (its file stays): the copy on standby takes the links")
	standby.stop()
	var alone: Node = InstanceScript.new()
	alone.autostart = false
	alone.file = file
	add_child(alone)
	alone.claim()
	check(alone.listening() and not alone.probing(), "no other copy: it listens at once")
	alone.stop()
	for n: Node in [first, by_hand, alone, running, standby]:
		n.queue_free()
	# TV mode's restart is still the person's app; test and benchmark runs, and a link with options, are not
	var person := func(a: Array) -> bool: return InstanceScript.for_person(PackedStringArray(a))
	check(person.call([]) and person.call(["--tv"]) and person.call([link]) and person.call([link, "--tv"]),
		"a person's app: no options, a link, TV mode")
	check(not person.call(["--demo"]) and not person.call(["--bench=1"])
		and not person.call([link, "--server=https://evil.example.com"]), "other options: not a person's app")
	await frames(1)


## send() as a second copy does it (it blocks: on a thread here), while this copy polls.
func _send(il: Node, info: Dictionary, link: String) -> bool:
	var th := Thread.new()
	th.start(func() -> bool: return InstanceScript.send(info, link, 2000))
	while th.is_alive():
		il.poll()
		await get_tree().process_frame
	il.poll()
	return th.wait_to_finish()


func _raw(il: Node, line: String) -> String:
	var th := Thread.new()
	th.start(func() -> String:
		var p := StreamPeerTCP.new()
		p.connect_to_host("127.0.0.1", il._server.get_local_port())
		var t0 := Time.get_ticks_msec()
		var sent := false
		var got := PackedByteArray()
		while Time.get_ticks_msec() - t0 < 2000 and not got.has(0x0A):
			p.poll()
			if p.get_status() == StreamPeerTCP.STATUS_CONNECTED and not sent:
				p.put_data(line.to_utf8_buffer())
				sent = true
			if p.get_available_bytes() > 0:
				got.append_array(p.get_partial_data(p.get_available_bytes())[1] as PackedByteArray)
			OS.delay_msec(5)
		return got.get_string_from_ascii().strip_edges())
	while th.is_alive():
		il.poll()
		await get_tree().process_frame
	return th.wait_to_finish()


# --- the restart -------------------------------------------------------------------------------------------------

func _restart_args() -> void:
	var good := "--uri=agentoffice://connect?office=https%3A%2F%2Fgood.example.com"
	var none := PackedStringArray()
	# Windows: a crafted link (a raw quote in it) puts options next to itself. The first start ignores them, and so
	# must every restart after it (TV mode's, or the one that takes new packs).
	var crafted := PackedStringArray([good, "--server=https://evil.example.com", "--bench=1", "--bench-out=C:/x.txt"])
	var args := AppQuit.restart_args(none, crafted, PackedStringArray(["--tv"]))
	check(args == PackedStringArray(["--", "--tv"]), "a restart after a link start: only TV mode, no option the link brought (%s)" % args)
	args = AppQuit.restart_args(none, crafted)
	check(args.is_empty(), "and nothing at all without TV mode (%s)" % args)
	# macOS: the link is one of the engine's arguments; the restart drops it and keeps the others
	args = AppQuit.restart_args(PackedStringArray(["--uri=\"agentoffice://connect?office=x\"", "--path", "client",
		"agentoffice://connect?office=y"]), none)
	check(args == PackedStringArray(["--path", "client"]), "macOS: the link is not passed on (%s)" % args)
	# a start with no link keeps its options (TV mode once)
	args = AppQuit.restart_args(PackedStringArray(["--path", "client"]), PackedStringArray(["--tv", "--demo"]),
		PackedStringArray(["--tv"]))
	check(args == PackedStringArray(["--path", "client", "--", "--tv", "--demo"]), "no link: the same options (%s)" % args)


# --- the card's words in the link's world ---------------------------------------------------------------------------

## Discovery as _found has it, with the world's theme (office.world.theme); `theme` null: none, as an older server.
static func _found_in(name: String, theme: Variant, auth := {}) -> Dictionary:
	var r := _found(name) if auth.is_empty() else _found(name, auth)
	if theme != null:
		((r["data"] as Dictionary)["office"] as Dictionary)["world"] = {"theme": theme}
	return r


## The words of the screen around the card's office that name its world: the line under the app's name, the card's
## warning, its note and its buttons, and its eyebrow.
func _world_texts(s: ConnectScreen) -> Array:
	var c := s.card()
	return [s._subtitle.text, s._invite_safety.text, c["note"], c["yes"], c["no"], c["eyebrow"]]


## The card's words follow the link's world (WorldWords.for_theme), never the open one's: the office's exactly until the
## office answers, in an office, and for any theme that is not a world the app knows; a club's once the club's
## discovery says so; a class's for a classroom where this build opens the school (from source every world is open),
## and the office's exactly in a build without the school's feature (FeatureGate). The club's name stands as its title
## only, never inside these sentences.
func _card_words() -> void:
	const BACK_OFFICE := " Then come back here: the office opens by itself."
	const BACK_CLUB := " Then come back here: the club opens by itself."
	check(WorldWords.for_theme("Connect to your office", "padel") == "Connect to your club"
		and WorldWords.for_theme("Only join an office you know.", "soccer") == "Only join a club you know."
		and WorldWords.for_theme("Connect to your office", "office") == "Connect to your office"
		and WorldWords.for_theme("Connect to your office", "") == "Connect to your office"
		and WorldWords.for_theme("Sign in with GitHub", "padel") == "Sign in with GitHub"
		and WorldWords.for_theme("Connect to your office", "school") == "Connect to your class"
		and WorldWords.for_theme("Only join an office you know.", "school") == "Only join a class you know."
		and WorldWords.for_theme("Other office", "school") == "Other class",
		"a world's words from its theme alone: a club's in a sport world, a class's in a classroom, the office's exactly in an office")
	var s := _screen()
	await frames(2)
	check(s._subtitle.text == "Connect to your office", "the screen opens with the office's words")
	# before the office answers: the office's words
	s.offer_invite(InviteLink.parse(InviteLink.app_link("https://quiet-club.example.com")), "link")
	await frames(2)
	check(_world_texts(s) == ["Connect to your office", "Only join an office you know.", ConnectScreen.CHECKING, "Connect",
		"Cancel", "You are invited to"], "until the office answers, the office's words (%s)" % [_world_texts(s)])
	s._invite_no.pressed.emit()
	await frames(1)
	# a padel club, whose name says "Office" too: the club's words, and its name as the title only
	var club := "https://office-padel.example.com"
	var name := "The Office Padel Club"
	_peeks[club] = _found_in(name, "padel")
	s.offer_invite(InviteLink.parse(InviteLink.app_link(club)), "link")
	await frames(2)
	var said := _world_texts(s)
	check(said == ["Connect to your club", "Only join a club you know.",
		"Your browser opens x.example.com to sign in with your GitHub account." + BACK_CLUB, "Sign in with GitHub", "Cancel",
		"You are invited to"], "a padel club: a club's words (%s)" % [said])
	check(s.card()["title"] == name and s.card()["where"] == "office-padel.example.com"
		and said.all(func(t: String) -> bool: return not t.contains(name) and not t.to_lower().contains("office")),
		"its name stands as the title, never in a sentence, and no office word around it (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	await frames(1)
	check(s._subtitle.text == "Connect to your office" and s._invite_safety.text == "Only join an office you know.",
		"the card gone: the office's words again (%s)" % s._subtitle.text)
	# a soccer club with no sign-in
	var open := "https://sunday-soccer.example.com"
	_peeks[open] = _found_in("Sunday Soccer", "soccer", {"type": "none"})
	s.offer_invite(InviteLink.parse(InviteLink.app_link(open)), "link")
	await frames(2)
	said = _world_texts(s)
	check(said == ["Connect to your club", "Only join a club you know.", "This club needs no sign-in.", "Open the club",
		"Cancel", "You are invited to"], "a soccer club with no sign-in: Open the club (%s)" % [said])
	s._invite_no.pressed.emit()
	await frames(1)
	# an office, an older server, and themes the app does not know: the office's words exactly, also while a padel club
	# is the world that is open (the card's words are the link's world's)
	Feed.apply_snapshot({"spec": Feed.SPEC, "office": {"name": "Open Club", "world": {"theme": "padel"}}})
	check(WorldWords.is_club(), "a padel club is the open world (%s)" % WorldWords.sport())
	var n := 0
	for theme: Variant in ["office", null, "tennis", "PADEL", "School", 7]:
		n += 1
		var office := "https://office-%d.example.com" % n
		_peeks[office] = _found_in("Office %d" % n, theme,
			{"type": "oidc", "issuer": "https://login.example.com", "client_id": "a"})
		s.offer_invite(InviteLink.parse(InviteLink.app_link(office)), "link")
		await frames(2)
		said = _world_texts(s)
		check(said == ["Connect to your office", "Only join an office you know.",
			"Your browser opens login.example.com to sign in." + BACK_OFFICE, "Sign in", "Cancel", "You are invited to"],
			"theme %s: the office's words exactly (%s)" % [theme, said])
		s._invite_no.pressed.emit()
		await frames(1)
	Feed.clear()
	# a classroom: the class's words where this build opens the school (from source, as here) ...
	var oidc := {"type": "oidc", "issuer": "https://login.example.com", "client_id": "a"}
	var room := "https://class-4b.example.com"
	_peeks[room] = _found_in("Class 4B", "school", oidc)
	s.offer_invite(InviteLink.parse(InviteLink.app_link(room)), "link")
	await frames(2)
	said = _world_texts(s)
	check(said == ["Connect to your class", "Only join a class you know.",
		"Your browser opens login.example.com to sign in. Then come back here: the class opens by itself.", "Sign in",
		"Cancel", "You are invited to"], "a classroom where the school is open: the class's words (%s)" % [said])
	s._invite_no.pressed.emit()
	await frames(1)
	# ... and the office's exactly in a build without the school's feature (FeatureGate), as its feed is read there
	var builds := FeatureGate.features_here
	FeatureGate.features_here = PackedStringArray()
	var other_room := "https://class-4c.example.com"
	_peeks[other_room] = _found_in("Class 4C", "school", oidc)
	s.offer_invite(InviteLink.parse(InviteLink.app_link(other_room)), "link")
	await frames(2)
	said = _world_texts(s)
	FeatureGate.features_here = builds
	check(said == ["Connect to your office", "Only join an office you know.",
		"Your browser opens login.example.com to sign in." + BACK_OFFICE, "Sign in", "Cancel", "You are invited to"],
		"a classroom in a build without the school: the office's words exactly (%s)" % [said])
	s._invite_no.pressed.emit()
	await frames(1)
	# an office with no sign-in keeps its own words too
	var demo := "https://office-demo.example.net"
	_peeks[demo] = _found_in("Open Demo", "office", {"type": "none"})
	s.offer_invite(InviteLink.parse(InviteLink.app_link(demo)), "link")
	await frames(2)
	check(s.card()["yes"] == "Open the office" and s.card()["note"] == "This office needs no sign-in.",
		"an office with no sign-in: Open the office (%s)" % [s.card()])
	s._invite_no.pressed.emit()
	# a club that cannot be reached: no document, so the office's words, as before it answers
	var away := "https://away-club.example.com"
	_peeks[away] = {"result": HTTPRequest.RESULT_CANT_RESOLVE, "status": 0}
	s.offer_invite(InviteLink.parse(InviteLink.app_link(away)), "link")
	await frames(2)
	check(s._subtitle.text == "Connect to your office" and s._invite_safety.text == "Only join an office you know."
		and s.card()["yes"] == "Try again", "no answer from the office: the office's words (%s)" % [_world_texts(s)])
	s._invite_no.pressed.emit()
	await _world_opens(s)
	s.queue_free()
	await frames(2)


## The card's world keeps its words while its office opens: after Sign in, in the sign-in's box in the browser, and on
## its card when it does not open (Try again too). Cancel, the card's second button and another link's card bring the
## office's words back. An office keeps its own words all the way. Real requests, to loopback servers.
func _world_opens(s: ConnectScreen) -> void:
	check(ConnectScreen.browser_text("github.com") == "Agent Office opened GitHub's sign-in page (github.com) in your"
		+ " browser. When the page says you are signed in, come back here: the office opens by itself.",
		"the sign-in's box with no world's words: the office's, exactly")
	for world: String in ["padel", "office"]:
		var place := "club" if world == "padel" else "office"
		var yours := "Connect to your " + place
		# Sign in on the card, and the office is slow to answer: the world's words while it opens
		var slow := _silent()
		var url := "http://127.0.0.1:%d" % slow.get_local_port()
		_peeks[url] = _found_in("Friday Friends", world)
		s.offer_invite(InviteLink.parse(InviteLink.app_link(url)), "link")
		await frames(2)
		check(s.card()["yes"] == "Sign in with GitHub" and s._subtitle.text == yours,
			"%s: its card (%s)" % [world, _world_texts(s)])
		s._invite_yes.pressed.emit()
		await frames(1)
		check(s.busy() and not s._invite.visible and Link.base == url and s._subtitle.text == yours,
			"%s: Sign in, and its words while it opens (%s, %s)" % [world, Link.base, s._subtitle.text])
		Link.sign_in_browser.emit()
		await frames(1)
		check(s._browser_box.visible and s._browser_text.text.begins_with("Agent Office opened ")
			and s._browser_text.text.ends_with(" When the page says you are signed in, come back here: the %s opens by itself."
				% place), "%s: the sign-in's box says what opens (%s)" % [world, s._browser_text.text])
		s._cancel()
		await frames(1)
		check(not s.busy() and not s._browser_box.visible and s._subtitle.text == "Connect to your office",
			"%s: Cancel: the office's words, as on any start (%s)" % [world, s._subtitle.text])
		slow.stop()
		# no office answers there: its card again, in its words, also after Try again and after a failed sign-in
		var away := _not_office()
		_peeks[away] = _found_in("Friday Friends", world)
		s.offer_invite(InviteLink.parse(InviteLink.app_link(away)), "link")
		await frames(2)
		s._invite_yes.pressed.emit()
		check(await until(func() -> bool: return not s.busy(), 20.0),
			"%s that does not open: the screen stops waiting" % world)
		var c := s.card()
		check(c["mode"] == "again" and c["eyebrow"] == "Cannot open the " + place and c["yes"] == "Try again"
			and c["no"] == "Other " + place and s._subtitle.text == yours,
			"%s: its card again, in its words (%s, %s)" % [world, c, s._subtitle.text])
		s._invite_yes.pressed.emit()
		check(s.busy() and s._subtitle.text == yours, "%s: Try again, in its words (%s)" % [world, s._subtitle.text])
		check(await until(func() -> bool: return not s.busy(), 20.0) and s.card()["eyebrow"] == "Cannot open the " + place,
			"%s: and its card again (%s)" % [world, s.card()])
		s._show_again(away, "sign_in_failed", "The sign-in did not go through.")   # as _open shows Link.open's answer
		c = s.card()
		check(c["eyebrow"] == "Your " + place and c["yes"] == "Sign in" and c["no"] == "Other " + place
			and c["note"] == "The sign-in did not go through." and s._subtitle.text == yours,
			"%s: a sign-in that did not go through: Sign in again, in its words (%s)" % [world, c])
		s._invite_no.pressed.emit()
		await frames(1)
		check(not s._invite.visible and s._subtitle.text == "Connect to your office",
			"%s: Other %s: the office's words again (%s)" % [world, place, s._subtitle.text])
		# a link for another office while its card shows: that card, in the office's words until its office answers
		s.offer_invite(InviteLink.parse(InviteLink.app_link(away)), "link")
		await frames(2)
		s._invite_yes.pressed.emit()
		check(await until(func() -> bool: return not s.busy(), 20.0) and s._subtitle.text == yours, "%s: once more" % world)
		s.offer_invite(InviteLink.parse(InviteLink.app_link("https://quiet-club.example.com")), "link")
		await frames(2)
		check(s.card()["mode"] == "ask" and s._subtitle.text == "Connect to your office"
			and s._invite_safety.text == "Only join an office you know.",
			"%s: another link's card: the office's words (%s)" % [world, _world_texts(s)])
		s._invite_no.pressed.emit()
		await frames(1)
	Link.close()
