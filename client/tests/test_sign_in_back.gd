extends Node
## A phone that ends the app while the person signs in, in the browser in front of it (SignInNote; main.gd, _goes_on; Link;
## InstanceLink). Each check starts the app's own main script against small offices on this computer (test_sign_out's
## LateOffice, each its own sign-in provider), with a stand-in for the phone's plugin: it takes the pages that open, and it
## hands over the link that the app was opened with. "Ended" leaves of the app what was in its files at that moment.
##   ended before the person signed in, and the sign-in comes back: it goes on by itself, in the note's office, and the
##     office opens; nothing that the note holds is a secret, and it is gone then
##   ended behind that second page too: now the office's card asks, and no page opens before a press
##   ended, and opened by hand: the card, for a person with no office yet; who has one gets their own office, and when the
##     sign-in comes back after all, the app asks whether to leave it
##   ended after the sign-in, before the office was open: it opens, with no page, also for a person who has another one
##   another office's sign-in comes back, or one that is older than an hour: it starts nothing
##   a link from somebody else, with a state of its own, the note's SHA-256 or none, with a note and without one: no page,
##     and no request to anybody
##   the sign-in comes back with a no: the card says why, and the next start knows nothing of it
##   the hub of a world says no to the account (perhaps the wrong one): the next sign-in there asks which account, also
##     when the no comes while another office is open; not for an office of its own, another no, or another provider's
##   stopped by the person, or left for another office: the note is gone
##   a sign-in with a code (an iPhone): nothing comes back to the app, and the card asks at the next start
##   a computer: no note
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_sign_in_back.tscn      (TEST_VERBOSE=1 prints every check)

const SignOut := preload("res://tests/test_sign_out.gd")   ## its offices, and its store of sign-ins in memory
const FakeOffice := preload("res://tests/fake_office.gd")
const MainScript := preload("res://app/main.gd")
const OFFICES := "user://test_sign_in_back_offices.cfg"
const NOTE := "user://test_sign_in_back_note.cfg"
const BACK := "dev.agentontheboard.client:/oauth/callback"

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _phone: PhoneStandIn
var _store: SignOut.Store
var _app: Node                ## the app's main script
var _a: SignOut.LateOffice    ## an office that the person has already, in some checks
var _b: SignOut.LateOffice    ## the office that the person signs in to


func _ready() -> void:
	get_tree().create_timer(150.0).timeout.connect(func() -> void:
		print("FAIL: test_sign_in_back timed out")
		AppQuit.quit(get_tree(), 1))
	SignInNote.file = NOTE
	Link.offices_file = OFFICES
	Link.oidc.open_browser = func(url: String) -> void: _phone.openTab(url)
	for check: Callable in [_goes_on, _ended_twice, _opened_by_hand, _opened_by_hand_at_home, _ended_signed_in, _wrong_office,
			_too_old, _somebody_else, _refused, _refused_at_a_hub, _stopped, _with_a_code, _on_a_computer]:
		await _fresh()
		await check.call()
		await _gone()
	SignInNote.clear()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(OFFICES))
	print("test_sign_in_back: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	_check(got == want, "%s: got %s, want %s" % [what, got, want])


func _until(cond: Callable, seconds := 10.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


# --- the phone, the app and the offices ------------------------------------------------------------------------------

## A phone that has the app and nothing else: no office, no sign-in, no note.
func _fresh() -> void:
	_phone = PhoneStandIn.new()
	PhoneKit.use(_phone)
	_store = SignOut.Store.new()
	Link.keychain = _store
	SignInNote.clear()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(OFFICES))
	_a = SignOut.LateOffice.new("a", {"app_redirect": true})
	_b = SignOut.LateOffice.new("b", {"app_redirect": true})


func _gone() -> void:
	if _app != null:
		await _ended()
	_a.stop()
	_b.stop()
	PhoneKit.use(null)
	_phone.free()


## The app starts, opened by hand ("") or with `link`: a sign-in that comes back, an invite.
func _start(link := "") -> void:
	_phone.links = [link]
	_phone.opened.clear()
	Instance.start_link = Instance._phone_link()   # before main.gd is there, as at the app's start
	_app = MainScript.new()
	_app.autostart = false
	add_child(_app)
	_app.start({}, false)
	await _frames(3)


## The phone ends the app: what its files hold at this moment is what stays, and nothing of the app gets a turn to
## tidy up.
func _ended() -> void:
	var note := FileAccess.get_file_as_bytes(NOTE) if FileAccess.file_exists(NOTE) else PackedByteArray()
	_app.queue_free()
	_app = null
	Link.close()
	Link._tokens = {}
	Instance.start_link = ""
	Instance.take_sign_in()
	await _frames(3)
	if not note.is_empty():
		var f := FileAccess.open(NOTE, FileAccess.WRITE)
		f.store_buffer(note)
		f.close()


## The browser hands `link` to the app, which comes to the front.
func _comes(link: String) -> void:
	_phone.links = [link]
	Instance._notification(NOTIFICATION_APPLICATION_RESUMED)
	await _frames(3)


## The person has this office already, and its sign-in is kept.
func _has(office: SignOut.LateOffice, secret: String) -> void:
	var cf := ConfigFile.new()
	cf.set_value("app", "last", office.url)
	cf.set_value(office.url, "name", "Home")
	cf.set_value(office.url, "at", 1.0)
	cf.save(OFFICES)
	_store.holds[office.url] = secret


## The app is open, and the person presses Sign in for `office`: its page is in the browser. Its address, and the link that
## will bring the sign-in back.
func _signs_in(office: SignOut.LateOffice) -> Dictionary:
	_app._screen.connect_to(office.url, true)
	return await _page_of(office)


func _page_of(office: SignOut.LateOffice) -> Dictionary:
	_check(await _until(func() -> bool: return not _phone.opened.is_empty()), "a page opens in the browser")
	var page := String(_phone.opened.pop_back()) if not _phone.opened.is_empty() else ""
	_check(page.begins_with(office.url + "/authorize?") and _phone.opened.is_empty(), "the sign-in's, one time (%s)" % page.left(60))
	await _frames(2)
	var state := _in(page, "state")
	return {"page": page, "state": state, "back": "%s?code=c0de&state=%s&iss=%s" % [BACK, state, office.url.uri_encode()]}


static func _in(address: String, key: String) -> String:
	for pair in address.get_slice("?", 1).split("&"):
		if pair.get_slice("=", 0) == key:
			return pair.get_slice("=", 1).uri_decode()
	return ""


## The app shows the office: the world of `office`'s feed is there, and the app opens it by itself from now on.
func _opens(office: SignOut.LateOffice, what: String) -> void:
	_check(await _until(func() -> bool: return _app._office != null), "%s: it opens (%s: %s)" % [what, Link.state, Link.message])
	_eq([Link.base, Link.last_office().get("url")], [office.url, office.url], "%s: the right one" % what)


func _note() -> String:
	return FileAccess.get_file_as_string(NOTE) if FileAccess.file_exists(NOTE) else ""


func _card() -> Dictionary:
	return _app._screen.card() if _app._screen != null else {}


## The card of B's sign-in, with its words; and no page opened, and nobody was asked for anything.
func _asks(what: String, words := SignInNote.WORDS) -> void:
	var c := _card()
	_eq([c.get("eyebrow"), c.get("title"), c.get("note"), c.get("yes"), c.get("no")],
		["Your sign-in to", "Test Office", words, "Sign in", "Other office"], "%s: the card" % what)
	_check(_phone.opened.is_empty() and not _app._screen.busy(), "%s: and nothing goes on by itself" % what)


# --- the checks ------------------------------------------------------------------------------------------------------

func _goes_on() -> void:
	await _start(InviteLink.app_link(_b.url))
	_check(await _until(func() -> bool: return _card().get("title") == "Test Office"), "an invite opens the app: its card")
	_app._screen._invite_yes.pressed.emit()
	var first := await _page_of(_b)
	var note := _note()
	var verifier := String(first["page"])
	_check(note.contains(_b.url) and note.contains(String(first["state"]).sha256_text()), "the app wrote its note")
	_check(not note.contains(first["state"]) and not note.contains(_in(verifier, "code_challenge"))
		and not note.contains(_in(verifier, "nonce")), "with nothing of the sign-in's own in it")
	await _ended()
	_eq(_note(), note, "the phone ended the app: the note is there")
	await _start(first["back"])
	var second := await _page_of(_b)
	_check(second["state"] != first["state"], "it goes on by itself: a new sign-in")
	_eq(_b.asked("/token").size(), 0, "the first one's code went nowhere")
	await _comes(first["back"])
	_check(_phone.opened.is_empty() and _app._office == null, "the first one's link again: nothing")
	await _comes(second["back"])
	await _opens(_b, "the sign-in came back")
	_eq([_note(), _phone.opened.size(), _b.asked("/token").size()], ["", 0, 1], "with one press in all, and the note is gone")
	await _ended()
	await _start()
	await _opens(_b, "the next start")


func _ended_twice() -> void:
	await _start()
	var first := await _signs_in(_b)
	await _ended()
	await _start(first["back"])
	var second := await _page_of(_b)
	await _ended()
	await _start(second["back"])
	_asks("ended behind the second page too")
	_app._screen._invite_yes.pressed.emit()
	var third := await _page_of(_b)
	await _comes(third["back"])
	await _opens(_b, "after a press")


func _opened_by_hand() -> void:
	await _start()
	var first := await _signs_in(_b)
	await _ended()
	await _start()
	_asks("opened by hand, with no office yet")
	await _ended()
	await _start()
	_asks("and once more")
	await _comes(first["back"])
	var second := await _page_of(_b)
	await _comes(second["back"])
	await _opens(_b, "the sign-in came back after all")
	await _ended()
	await _fresh_note(_b.url)
	DirAccess.remove_absolute(ProjectSettings.globalize_path(OFFICES))
	_store.holds.clear()
	await _start()
	_asks("a card again")
	_app._screen._invite_no.pressed.emit()
	await _frames(2)
	_eq([_card(), _note()], [{}, ""], "Other office: the card goes, and the note")


func _opened_by_hand_at_home() -> void:
	_has(_a, "rt-a")
	await _start(InviteLink.app_link(_b.url))
	var first := await _signs_in(_b)
	await _ended()
	await _start()
	await _opens(_a, "who has an office gets it")
	_check(not _note().is_empty() and _phone.opened.is_empty(), "and the note stays")
	await _comes(first["back"])
	_check(_app._ask != null and _app._ask.office == _b.url and _phone.opened.is_empty() and _app._office != null,
		"the other one's sign-in came back: the app asks whether to leave this office")
	_app._ask.answered.emit(true)
	var second := await _page_of(_b)
	await _comes(second["back"])
	await _opens(_b, "yes")


func _ended_signed_in() -> void:
	_has(_a, "rt-a")
	await _start(InviteLink.app_link(_b.url))
	var feed := FakeOffice.json(FakeOffice.FEED)
	_b.answers("/v0/feed", FakeOffice.silent())
	var first := await _signs_in(_b)
	await _comes(first["back"])
	_check(await _until(func() -> bool: return _b.asked("/v0/feed").size() == 1), "signed in, and the office is on its way")
	_check(not _note().is_empty() and _store.holds.has(_b.url), "the note is still there, and the sign-in is kept")
	await _ended()
	_b.answers("/v0/feed", feed)
	await _start()
	await _opens(_b, "the phone ended the app then")
	_eq([_phone.opened.size(), _note()], [0, ""], "with no page, and the note is gone")


func _wrong_office() -> void:
	await _start()
	var a := await _signs_in(_a)
	await _ended()
	await _start()
	_app._screen._invite_no.pressed.emit()
	var b := await _signs_in(_b)
	await _ended()
	await _start(a["back"])
	_asks("the first office's sign-in comes back, and the person chose another one since")
	await _ended()
	_has(_a, "rt-a")
	await _start(a["back"])
	await _opens(_a, "who has an office gets it")
	_check(_phone.opened.is_empty(), "with no page")
	await _comes(a["back"])
	_check(_app._ask == null, "and the same link asks nothing")
	await _comes(b["back"])
	_check(_app._ask != null and _app._ask.office == _b.url, "the right one does")


func _too_old() -> void:
	await _start()
	var first := await _signs_in(_b)
	await _ended()
	_ages(SignInNote.MAX_AGE_S + 5.0)
	await _start(first["back"])
	_eq([_card(), _phone.opened.size(), _app._screen.busy(), _note()], [{}, 0, false, ""], "older than an hour: as on the first day")
	await _ended()
	_has(_a, "rt-a")
	await _fresh_note(_b.url, first["state"])
	_ages(SignInNote.MAX_AGE_S + 5.0)
	await _start(first["back"])
	await _opens(_a, "and who has an office gets it")
	await _ended()
	await _fresh_note(_b.url, first["state"])
	_ages(-60.0)
	_eq(SignInNote.read(), {}, "a note of tomorrow (the clock was set back) counts for nothing")


func _somebody_else() -> void:
	var evil := BACK + "?code=evil&state=guess&iss=" + _b.url.uri_encode()
	await _start(evil)
	_eq([_card(), _phone.opened.size(), _app._screen.busy()], [{}, 0, false], "a link from somebody else, and no note: nothing")
	_app._show_worlds()
	_app._gallery._create()
	_app._gallery._name_input.text = "Sunday game"
	await _comes(evil)
	_check(_app._gallery != null and _app._gallery._name_input.text == "Sunday game",
		"an unrelated return leaves the unfinished world form alone")
	_app._hide_worlds()
	var first := await _signs_in(_b)
	await _ended()
	for link: String in [evil, BACK, BACK + "?", BACK + "?code=evil", BACK + "?code=evil&state=",
			BACK + "?code=evil&state=" + String(first["state"]).sha256_text(), BACK + "?error=access_denied&state=guess"]:
		await _start(link)
		_asks("somebody else's link, with a note (%s)" % link.left(70))
		await _ended()
	_has(_a, "rt-a")
	await _start(evil)
	await _opens(_a, "who has an office gets it")
	await _comes(evil)
	_check(_app._ask == null and _phone.opened.is_empty(), "and while it is open, such a link asks nothing")
	_eq(_b.asked("/token").size() + _a.asked("/token").size(), 1, "nobody was asked for a sign-in, but the open office for its own")


func _refused() -> void:
	await _start()
	var first := await _signs_in(_b)
	await _ended()
	await _start("%s?error=access_denied&error_description=This+world+is+full.&state=%s" % [BACK, first["state"]])
	_asks("it comes back with a no", "The sign-in did not go through: This world is full.")
	await _ended()
	await _start()
	_eq(_card(), {}, "the next start knows nothing of it")


## The hub of a world says no to the account (not in it yet: perhaps the wrong one, and the browser is still signed in as
## it), and the phone had ended the app behind the browser: the next sign-in there asks which account all the same
## (prompt=select_account), as when the app sees the no itself (test_sign_out). The note names the hub's provider, and the
## link's iss must be that one. Also when the no comes while another office is open. Not for an office of its own, nor
## for another no, nor for a no from another provider.
func _refused_at_a_hub() -> void:
	_hosted(_b)
	var no := BACK + "?error=%s&error_description=You+are+not+in+it+yet.&state=%s&iss=%s"
	await _start()
	var first := await _signs_in(_b)
	_eq(SignInNote.read().get("issuer"), _b.url, "the note names the hub's provider")
	await _ended()
	await _start(no % ["access_denied", first["state"], _b.url.uri_encode()])
	_asks("the hub says no to the account", "The sign-in did not go through: You are not in it yet.")
	_eq(_asking(), PackedStringArray([_b.url]), "the next sign-in at the hub asks which account")
	_app._screen._invite_yes.pressed.emit()
	_eq(_in(String((await _page_of(_b))["page"]), "prompt"), "select_account", "the next sign-in asks which account")
	await _ended()
	# the no comes while the person's own office is open: it shows nothing over it, and the next sign-in asks all the same
	_has(_a, "rt-a")
	await _start(InviteLink.app_link(_b.url))
	var second := await _signs_in(_b)
	await _ended()
	await _start()
	await _opens(_a, "opened by hand")
	await _comes(no % ["access_denied", second["state"], _b.url.uri_encode()])
	_check(_app._office != null and _app._ask == null and _phone.opened.is_empty() and _note().is_empty(),
		"the no comes while the person's own office is open: nothing over it, and the note is gone")
	_eq(_asking(), PackedStringArray([_b.url]), "and the next sign-in at the hub asks which account")
	await _ended()
	# an office of its own, another no (not the account), a no from another provider: nobody is asked which account
	for c: Array in [[_a, "access_denied", _a.url, "an office of its own"], [_b, "server_error", _b.url, "another no"],
			[_b, "access_denied", "https://other.example.com", "a no from another provider"]]:
		var office: SignOut.LateOffice = c[0]
		DirAccess.remove_absolute(ProjectSettings.globalize_path(OFFICES))
		_store.holds.clear()
		await _start()
		var page := await _signs_in(office)
		if office == _a:
			_check(not _note().is_empty() and not _note().contains("issuer"), "an office of its own: its note names no provider")
		await _ended()
		await _start(no % [c[1], page["state"], String(c[2]).uri_encode()])
		_check(not String(_card().get("note", "")).is_empty() and _phone.opened.is_empty(), "%s: the card says why" % c[3])
		_eq(_asking(), null, "%s: nobody is asked which account" % c[3])
		_app._screen._invite_yes.pressed.emit()
		_eq(_in(String((await _page_of(office))["page"]), "prompt"), "", "%s: the next sign-in asks nothing" % c[3])
		await _ended()


func _stopped() -> void:
	await _start()
	await _signs_in(_b)
	_check(not _note().is_empty(), "a sign-in goes on: a note")
	_app._screen._cancel()
	_eq(_note(), "", "Cancel: no note")
	await _signs_in(_b)
	await _ended()
	await _start()
	await _signs_in(_a)
	_check(_note().contains(_a.url) and not _note().contains(_b.url), "another office is chosen: the note is about that one")
	await _ended()
	_b.answers("/.well-known/agent-office", FakeOffice.json({}, "503 Service Unavailable"))
	await _start()
	_app._screen.connect_to(_b.url, true)
	_check(await _until(func() -> bool: return not _app._screen.busy()), "another office is chosen, and does not answer")
	_eq(_note(), "", "the note of the first one is gone all the same")


func _with_a_code() -> void:
	Bench.args["sign-in"] = "code"
	var plain := SignOut.LateOffice.new("b")   # an office whose provider does not take the app's own address
	await _start()
	_app._screen.connect_to(plain.url, true)
	_check(await _until(func() -> bool: return not _phone.opened.is_empty()), "the page for a code opens")
	_check(_note().contains(plain.url) and _note().contains("state_sha256=\"\""), "a note, with no state in it")
	_phone.opened.clear()
	await _ended()
	await _start()
	_asks("the phone ended the app behind it")
	Bench.args.erase("sign-in")
	await _ended()
	plain.stop()


func _on_a_computer() -> void:
	PhoneKit.use(null)
	_phone.links = []
	await _start()
	_app._screen.connect_to(_b.url, true)
	_check(await _until(func() -> bool: return not _phone.opened.is_empty()), "a computer: the page opens")
	_eq(_note(), "", "a computer ends no app behind its browser: no note")


## `office` as a world that a hub runs: its discovery names the hub's page, at its sign-in provider (it is its own).
func _hosted(office: SignOut.LateOffice) -> void:
	office.answers("/.well-known/agent-office", FakeOffice.json(office.discovery({"type": "oidc", "issuer": office.url,
		"client_id": "app", "app_redirect": true}).merged({"hub": office.url + "/"})))


## The providers whose next sign-in asks which account, as the offices file says (null: none).
func _asking() -> Variant:
	var cf := ConfigFile.new()
	cf.load(OFFICES)
	return cf.get_value("app", "ask_account") if cf.has_section_key("app", "ask_account") else null


## A note as the app writes it, now.
func _fresh_note(office: String, state := "s") -> void:
	SignInNote.write(office, "Test Office", state)


## The note is `s` seconds older.
func _ages(s: float) -> void:
	var cf := ConfigFile.new()
	cf.load(NOTE)
	cf.set_value("sign_in", "at", float(cf.get_value("sign_in", "at")) - s)
	cf.save(NOTE)
