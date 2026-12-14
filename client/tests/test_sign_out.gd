extends Node
## Who is signed in at the next start (Keychain.keep, forget and kept; Link): an end of the sign-in wins over a write of it
## that waits or runs. The store is in memory here, never a person's keychain, and its writes wait for the test's word, as
## a slow store's do (on Windows a write takes about a second).
##   a write runs and another one waits: signing out waits for neither, and in the end nothing is kept; the app's quit
##     waits for that
##   nothing is being written: it is out of the store when the sign-out returns
##   the provider ended the sign-in, or the office takes it no more (an account that was removed): the same
##   somebody else signs in while the old write still runs: theirs is kept; another office's sign-in stays as it is
##   the provider answers after the person went on to another office (at the start, and at a renewal): nobody is signed in
##     there with it, and no page opens; the renewed sign-in stays with its own office, unless the person signed out of it
##   the person signs out while the provider renews, and the store cannot erase (a locked keychain): the renewed sign-in is
##     not written all the same
##   two offices on this computer (fake_office.gd), each its own sign-in provider: the person leaves one that still owes an
##     answer (its feed, an update, a renewal), and it answers when the next one opens: neither gets the other's sign-in;
##     the same office opened again at once: the late answer of the first try changes nothing; a renewal at each of the two
##     at the same time: neither waits for the other
##   a provider that is late with its code, or with its settings: in the next office's sign-in they show no code and no page;
##     a code that the person left: its provider is asked no more
##   the office in a browser: a token that comes after the sign-out is not taken
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_sign_out.tscn      (TEST_VERBOSE=1 prints every check)

const FakeOffice := preload("res://tests/fake_office.gd")
const A := "https://a.example.com"
const B := "https://b.example.com"

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _store: Store
var _provider := Provider.new()
var _oidc: OidcClient         ## the app's own sign-in, for the checks with two offices
var _pages: Array[String] = []   ## the sign-in pages that it opened


func _ready() -> void:
	get_tree().create_timer(120.0).timeout.connect(func() -> void:
		print("FAIL: test_sign_out timed out")
		_store.hold = false
		AppQuit.quit(get_tree(), 1))
	add_child(_provider)
	_oidc = Link.oidc
	_oidc.open_browser = func(url: String) -> void: _pages.append(url)
	Link.oidc = _provider
	await _a_write_runs()
	await _nothing_runs()
	await _ended_at_the_provider()
	await _removed()
	await _somebody_else()
	await _another_office()
	await _late_answers()
	await _a_store_that_cannot_erase()
	Link.oidc = _oidc
	for owes: String in ["its feed, as it opens", "an update", "a renewal, and an update that it refused"]:
		for then: String in ["opens", "has its sign-in renewed", "has its sign-in page open"]:
			await _owes_an_answer(owes, then)
	await _the_same_office_again()
	await _two_renewals()
	await _a_pack_of_the_last_office()
	for how: String in ["a code", "the app's own page", "the browser's page"]:
		await _a_late_page(how)
	await _a_code_that_was_left()
	await _in_a_browser()
	print("test_sign_out: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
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


## A store of its own for the next check, with these sign-ins in it.
func _fresh(holds := {}) -> void:
	Link.close()
	Link._tokens = {}
	_store = Store.new()
	_store.holds = holds
	Link.keychain = _store
	_provider.wait = false
	_provider.pages = 0
	_pages.clear()


## Link in this office, as open() leaves it.
func _in(office: String) -> void:
	Link.base = office
	Link._auth = {"type": "oidc", "issuer": "https://id.example.com", "client_id": "app"}


func _tokens(who: String) -> Dictionary:
	var now := Time.get_unix_time_from_system()
	return {"access_token": "at-" + who, "refresh_token": "rt-" + who, "expires_at": now + 600.0, "refresh_at": now + 500.0}


## A sign-in that is being written, and goes on until the test lets it.
func _write_runs(who: String) -> void:
	_store.hold = true
	_store.writing = false
	Link._take_tokens(_tokens(who))
	_check(await _until(func() -> bool: return _store.writing), "%s's sign-in is being written" % who)


## The writes go on, and everything that was asked for is done.
func _let_go() -> void:
	_store.hold = false
	_check(await _until(func() -> bool: return AppQuit.busy().is_empty()), "the store is done")


func _a_write_runs() -> void:
	_fresh()
	var said := []
	_store.written.connect(func(ok: bool) -> void: said.append(ok))
	_in(A)
	await _write_runs("alice")
	Link._take_tokens(_tokens("alice-2"))   # renewed: this one waits behind the first
	_eq(Link.keychain.kept(A), "rt-alice-2", "the newest sign-in counts while the store is busy")
	var t0 := Time.get_ticks_msec()
	Link.sign_out()
	_check(Time.get_ticks_msec() - t0 < 2000, "signing out does not wait for the store")
	_eq([Link.state, Link.keychain.kept(A)], ["signed_out", ""], "signed out, and nothing is kept from now on")
	_check(AppQuit.KEEPS in AppQuit.busy(), "the app's quit waits for the store")
	await _let_go()
	_eq(_store.holds, {}, "in the end the store holds nothing")
	_eq(_store.did, ["write rt-alice", "erase"], "and the write that waited never came")
	await get_tree().process_frame
	_eq(said, [true], "one write was told of")


func _nothing_runs() -> void:
	_fresh()
	_in(A)
	Link._take_tokens(_tokens("alice"))
	await _let_go()
	_eq(_store.holds, {A: "rt-alice"}, "a sign-in is kept")
	Link.sign_out()
	_eq([_store.holds, AppQuit.busy().size()], [{}, 0], "it is out of the store when the sign-out returns")


func _ended_at_the_provider() -> void:
	_fresh()
	_in(A)
	await _write_runs("alice")
	_provider.answer = {"ok": false, "error": "expired"}
	_eq([await Link._refresh(), Link.state], [false, "signed_out"], "the provider ended the sign-in")
	await _let_go()
	_eq(_store.holds, {}, "an ended sign-in is not kept")


## The provider renews the sign-in, the office takes it no more: the renewed one is still being written when the office
## answers.
func _removed() -> void:
	var office := ClosedOffice.new()
	_fresh({office.url: "rt-alice"})
	_store.hold = true
	_provider.answer = {"ok": true, "error": "", "tokens": _tokens("alice-2")}
	var r: Dictionary = await Link.open(office.url)
	office.stop()
	_eq([r["ok"], r["needs_sign_in"], Link.state], [false, true, "signed_out"], "the office takes the sign-in no more")
	_check(_store.writing, "the renewed sign-in is being written")
	await _let_go()
	_eq(_store.holds, {}, "the sign-in of an account that was removed is not kept")


func _somebody_else() -> void:
	_fresh()
	_in(A)
	await _write_runs("alice")
	Link.sign_out()
	_in(A)
	Link._take_tokens(_tokens("bob"))
	_eq(Link.keychain.kept(A), "rt-bob", "alice signed out, and bob signs in while her sign-in is still being written")
	await _let_go()
	_eq(_store.holds, {A: "rt-bob"}, "bob's sign-in is kept")
	await _write_runs("alice")
	Link.sign_out()
	_in(A)
	_store.refuses = "rt-bob"
	Link._take_tokens(_tokens("bob"))
	await _let_go()
	_eq(_store.holds, {}, "and when it cannot be written, alice's is out all the same")


func _another_office() -> void:
	_fresh()
	_in(A)
	await _write_runs("alice")
	_in(B)
	Link._take_tokens(_tokens("alice-at-b"))
	_in(A)
	Link.sign_out()
	await _let_go()
	_eq(_store.holds, {B: "rt-alice-at-b"}, "signing out of one office leaves the sign-in of the other")


func _late_answers() -> void:
	var renewed := {"ok": true, "error": "", "tokens": _tokens("alice-2")}
	var ended := {"ok": false, "error": "expired"}
	for step: Array in [   # what the app does; what the person does meanwhile; the late answer; what is kept in the end
			["opens the office", "goes on to another office", renewed, {A: "rt-alice-2", B: "rt-b"}],
			["opens the office", "signs out, and goes on to another office", renewed, {B: "rt-b"}],
			["opens the office", "goes on to another office", ended, {A: "rt-alice", B: "rt-b"}],
			["renews the sign-in", "goes on to another office", renewed, {A: "rt-alice-2", B: "rt-b"}],
			["renews the sign-in", "signs out, and goes on to another office", renewed, {B: "rt-b"}],
			["renews the sign-in", "goes on to another office", ended, {A: "rt-alice", B: "rt-b"}]]:
		var what := "the app %s, the person %s, then the provider says %s" % [step[0], step[1], "yes" if step[2]["ok"] else "no"]
		_fresh({A: "rt-alice", B: "rt-b"})
		_provider.wait = true
		_provider.answer = step[2]
		_in(A)
		var over := [false]
		var asks := func() -> void:
			if step[0] == "opens the office":
				await Link._sign_in(true)
			else:
				Link._tokens = _tokens("alice")
				await Link._refresh()
			over[0] = true
		asks.call()
		if String(step[1]).begins_with("signs out"):
			Link.sign_out()
		else:
			Link.close()
		_in(B)
		Link._tokens = {}
		_provider.go.emit()
		_check(await _until(func() -> bool: return over[0]), "%s: heard" % what)
		_eq([Link._tokens, _provider.pages], [{}, 0], "%s: it is not used in the next office, and no page opens" % what)
		await _let_go()
		_eq(_store.holds, step[3], "%s: what is kept" % what)


func _a_store_that_cannot_erase() -> void:
	_fresh({A: "rt-alice"})
	_store.stuck = true
	_provider.wait = true
	_provider.answer = {"ok": true, "error": "", "tokens": _tokens("alice-2")}
	_in(A)
	Link._remember = true
	Link._tokens = _tokens("alice")
	Link._refresh()   # not awaited: the person signs out meanwhile
	Link.sign_out()
	_store.reads = 0
	_provider.go.emit()
	await _let_go()
	_eq([_store.did, _store.reads], [[], 0], "signed out during a renewal, and the store cannot erase: the renewed one is not written")


# --- two offices on this computer, with the app's own sign-in ---------------------------------------------------------

## The person leaves A, which still owes the app an answer, for B. Then A answers: it takes the sign-in no more (401), or
## it is the late renewal. What is B's never goes to A, what is A's never to B or its provider, and B goes on undisturbed.
func _owes_an_answer(owes: String, then: String) -> void:
	var what := "A owes %s; B %s" % [owes, then]
	var a := LateOffice.new("a")
	var b := LateOffice.new("b")
	_fresh({a.url: "rt-a"} if then == "has its sign-in page open" else {a.url: "rt-a", b.url: "rt-b"})
	var no := FakeOffice.json({"error": "unauthorized"}, "401 Unauthorized")
	var over := {}
	var open := func(office: LateOffice) -> void: over[office] = (await Link.open(office.url))["ok"]
	if owes == "its feed, as it opens":
		a.answers("/v0/feed", FakeOffice.silent())
		open.call(a)
		_check(await _until(func() -> bool: return a.asked("/v0/feed").size() == 1), "%s: A is asked" % what)
	else:
		await open.call(a)
		_check(await _until(func() -> bool: return Link.state == "live"), "%s: A is open" % what)
		if owes == "an update":
			a.answers("/v0/feed", FakeOffice.silent())
		else:
			a.answers("/v0/feed", no)
			a.answers("/token", FakeOffice.silent())
			Link._tokens["refresh_at"] = 0.0
		Link._polling = true
		Link._poll_at = 0.0
		_check(await _until(func() -> bool: return a.asked("/v0/feed").size() == 2), "%s: A is asked" % what)
		await _quiet(1, what)
	match then:
		"opens":
			await open.call(b)
		"has its sign-in renewed":
			b.answers("/token", FakeOffice.silent())
			open.call(b)
			_check(await _until(func() -> bool: return b.asked("/token").size() == 1), "%s: B's provider is asked" % what)
		_:
			open.call(b)
			_check(await _until(func() -> bool: return _pages.size() == 1), "%s: the page opened" % what)
			Link.request(HTTPClient.METHOD_GET, "/v0/activity")   # not awaited: some part of the app asks B too early
	if a.asked("/token").size() == 2:
		a.pays("/token", a.tokens())
	else:
		a.pays("/v0/feed", no)
	await _quiet(1 if then == "has its sign-in renewed" else 0, what)
	b.pays("/token", b.tokens())
	await _quiet(0, what)
	_eq([a.told("b"), b.told("a")], [[], []], "%s: no sign-in goes to the other office" % what)
	if then == "has its sign-in page open":
		_eq([Link.state, _pages.size(), _store.holds], ["signing_in", 1, {a.url: "rt-a"}], "%s: the sign-in to B goes on" % what)
	else:
		_eq([over.get(b), Link.base, _store.holds], [true, b.url, {a.url: "rt-a", b.url: "rt-b"}], "%s: B is open, and both stay kept" % what)
	await _leave([a, b])


## The person gives up on an office and opens it again at once. The first try's answers come last: they are old.
func _the_same_office_again() -> void:
	var a := LateOffice.new("a")
	_fresh({a.url: "rt-a"})
	a.answers("/token", FakeOffice.silent())
	Link.open(a.url)   # not awaited, as all that the person leaves
	_check(await _until(func() -> bool: return a.asked("/token").size() == 1), "the first try signs in")
	a.answers("/token", a.tokens("a-3"))
	a.answers("/v0/feed", FakeOffice.silent())
	Link.open(a.url)
	_check(await _until(func() -> bool: return a.asked("/v0/feed").size() == 1), "the second try waits for the feed")
	a.answers("/v0/feed", FakeOffice.json(FakeOffice.FEED))
	_eq((await Link.open(a.url))["ok"], true, "the third one opens")
	a.pays("/token", a.tokens("a-2"))
	a.pays("/v0/feed", FakeOffice.json({"error": "unauthorized"}, "401 Unauthorized"))
	await _quiet(0, "the same office again")
	_check(await _until(func() -> bool: return Link.state == "live"), "it stays open")
	_eq([_store.holds, a.asked("/token").size(), a.asked("/v0/feed").size()], [{a.url: "rt-a-3"}, 3, 2],
		"the same office again: the newest sign-in is kept, and the late no renews nothing and asks nothing again")
	await _leave([a])


## B's sign-in runs out while A's late renewal is still on its way. B's does not wait for it, and takes only its own end.
func _two_renewals() -> void:
	var a := LateOffice.new("a")
	var b := LateOffice.new("b")
	_fresh({a.url: "rt-a", b.url: "rt-b"})
	var live := func() -> bool: return Link.state == "live"
	await Link.open(a.url)
	a.answers("/token", FakeOffice.silent())
	Link._tokens["refresh_at"] = 0.0
	_check(await _until(func() -> bool: return a.asked("/token").size() == 2), "A's sign-in is being renewed")
	await Link.open(b.url)
	_check(await _until(live), "B is open")
	b.answers("/token", FakeOffice.silent())
	Link._tokens["refresh_at"] = 0.0
	_check(await _until(func() -> bool: return b.asked("/token").size() == 2), "B's sign-in is renewed before A's answer is here")
	a.pays("/token", a.tokens("a-2"))
	await _quiet(1, "A's renewal is over")
	b.answers("/v0/feed", FakeOffice.json({"error": "unauthorized"}, "401 Unauthorized"))
	Link._polling = true
	Link._poll_at = 0.0
	_check(await _until(func() -> bool: return b.asked("/v0/feed").size() == 2), "B refuses an update meanwhile")
	Link._refresh_and_reconnect()   # and its live connection, as a 4401 says it
	await _quiet(1, "both wait for B's renewal")
	b.answers("/v0/feed", FakeOffice.json(FakeOffice.FEED))
	b.pays("/token", b.tokens("b-2"))
	await _quiet(0, "B's renewal is over")
	_check(await _until(live), "B goes on")
	_eq([b.asked("/token").size(), b.asked("/v0/feed").size(), b.seen()], [2, 3, ["hello", "hello"] as Array[String]],
		"B: renewed once, the update asked for again, one new live connection")
	_eq(_store.holds, {a.url: "rt-a-2", b.url: "rt-b-2"}, "each keeps its own new sign-in")
	await _leave([a, b])


## B is signed in, and not open yet: the office of the packs is still the last one.
func _a_pack_of_the_last_office() -> void:
	var a := LateOffice.new("a")
	var b := LateOffice.new("b")
	_fresh({a.url: "rt-a", b.url: "rt-b"})
	await Link.open(a.url)
	_check(Packs._same_origin(a.url + "/v0/packs/hats.pck"), "A is open: its packs are asked for with its sign-in")
	b.answers("/v0/feed", FakeOffice.silent())
	Link.open(b.url)
	_check(await _until(func() -> bool: return b.asked("/v0/feed").size() == 1), "B is signed in, and its feed is on its way")
	_check(not Packs._same_origin(a.url + "/v0/packs/hats.pck"), "a pack of A does not get B's sign-in")
	await _leave([a, b])


## A's provider is slow with the code (phones), or with its settings (Android, the app's own page; the browser's, when the
## first try got none), and the person goes on to B. B's sign-in has a page by the time A's answer is here: it stays the
## only one.
func _a_late_page(how: String) -> void:
	var late := "/device" if how == "a code" else "/.well-known/openid-configuration"
	var phone := PhoneStandIn.new()
	if how == "a code":
		Bench.args["sign-in"] = "code"
	elif how == "the app's own page":
		PhoneKit.use(phone)
	var a := LateOffice.new("a", {"app_redirect": true})
	var b := LateOffice.new("b", {"app_redirect": true})
	_fresh()
	var codes := []
	var show := func(code: String, _page: String) -> void: codes.append(code)
	Link.sign_in_code.connect(show)
	a.answers(late, FakeOffice.silent())
	Link.open(a.url)
	_check(await _until(func() -> bool: return a.asked(late).size() == 1), "%s: A's provider is asked" % how)
	if how == "the browser's page":
		a.pays(late, FakeOffice.json({}, "503 Service Unavailable"))
		_check(await _until(func() -> bool: return a.asked(late).size() == 2), "%s: A's provider is asked again" % how)
	Link.open(b.url)
	_check(await _until(func() -> bool: return _pages.size() == 1), "%s: B's page opened" % how)
	var page := _pages[0]
	a.pays(late, a.device() if how == "a code" else a.settings())
	await _until(func() -> bool: return a.held() == 0)
	for i in 10:
		await get_tree().process_frame
	_eq([codes, _pages, page.begins_with(b.url)], [["CODE-b"] if how == "a code" else [], [page], true], "%s: only B's shows" % how)
	_eq(_oidc.code_page if how == "a code" else _oidc.browser_page, page, "%s: and it is the one to open again" % how)
	Link.sign_in_code.disconnect(show)
	Bench.args.erase("sign-in")
	PhoneKit.use(null)
	phone.free()
	await _leave([a, b])


func _a_code_that_was_left() -> void:
	var a := LateOffice.new("a")
	var b := LateOffice.new("b")
	_fresh()
	Bench.args["sign-in"] = "code"
	for office: LateOffice in [a, b]:
		office.answers("/device", office.device(1))
		office.answers("/token", FakeOffice.json({"error": "authorization_pending"}, "400 Bad Request"))
		Link.open(office.url)
		_check(await _until(func() -> bool: return not _pages.is_empty() and _pages[-1].begins_with(office.url)), "a code shows")
	_check(await _until(func() -> bool: return b.asked("/token").size() == 1), "B's provider is asked whether the person is in")
	_eq([a.asked("/token").size(), _pages.size()], [0, 2], "A's provider is asked no more")
	Bench.args.erase("sign-in")
	await _leave([a, b])


func _in_a_browser() -> void:
	var a := LateOffice.new("a")
	var token := FakeOffice.json({"access_token": "at-a", "expires_in": 600})
	_fresh()
	a.answers("/play/token", token)
	a.answers("/play/signout", FakeOffice.json({}))
	_eq((await Link.open(a.url, {"play": true}))["ok"], true, "the office in a browser is open")
	a.answers("/play/token", FakeOffice.silent())
	Link._refresh()   # not awaited: the person signs out meanwhile
	_check(await _until(func() -> bool: return a.asked("/play/token").size() == 2), "a new token is on its way")
	await Link.sign_out()
	a.pays("/play/token", token)
	await _quiet(0, "the office in a browser")
	_eq([Link.state, Link._tokens], ["signed_out", {}], "the office in a browser: the token that came after the sign-out is not taken")
	await _leave([a])


## The app waits for `n` answers more, and it had some frames to act on the last one that came.
func _quiet(n: int, what: String) -> void:
	var frames := [0]
	_check(await _until(func() -> bool:
		var calls := (Link.get_children() + _oidc.get_children()).filter(func(c: Node) -> bool:
			return c is HttpCall and not c.is_queued_for_deletion())
		frames[0] = frames[0] + 1 if calls.size() == n else 0
		return frames[0] > 5), "%s: %d answers to come" % [what, n])


func _leave(offices: Array) -> void:
	Link.close()
	for office: LateOffice in offices:
		office.stop()
	await _let_go()


## An office that is its own sign-in provider (its tokens carry its name), and that can answer late: a request it holds
## (FakeOffice.silent) gets its answer with pays().
class LateOffice extends "res://tests/fake_office.gd":
	var _who := ""
	var _pays := {}   ## path -> the answer for the request that it holds there

	func _init(who: String, auth := {}) -> void:
		_who = who
		super("opens")
		answers("/.well-known/agent-office", json(discovery({"type": "oidc", "issuer": url, "client_id": "app"}.merged(auth))))
		answers("/.well-known/openid-configuration", settings())
		answers("/token", tokens())
		answers("/device", device())

	func settings() -> Array:
		return json({"issuer": url, "authorization_endpoint": url + "/authorize", "token_endpoint": url + "/token",
			"device_authorization_endpoint": url + "/device"})

	func tokens(who := _who) -> Array:
		return json({"access_token": "at-" + who, "refresh_token": "rt-" + who, "expires_in": 600})

	func device(every_s := 60) -> Array:
		return json({"device_code": "device-" + _who, "user_code": "CODE-" + _who, "verification_uri": url + "/code",
			"interval": every_s})

	func pays(path: String, answer: Array) -> void:
		_lock.lock()
		_pays[path] = answer
		_lock.unlock()

	## The requests that came here with a sign-in of the office `who`.
	func told(who: String) -> Array:
		_lock.lock()
		var out := []
		for path: String in _asked:
			for r: String in _asked[path]:
				if r.contains("at-" + who) or r.contains("rt-" + who):
					out.append(r.get_slice("\r\n", 0))
		_lock.unlock()
		return out

	func _answered(r: Dictionary) -> bool:
		if r["then"] == Then.HOLD:
			_lock.lock()
			var path := _head(r["got"]).get_slice(" ", 1).get_slice("?", 0)
			var answer: Array = _pays.get(path, [])
			_pays.erase(path)
			_lock.unlock()
			if not answer.is_empty():
				(r["peer"] as StreamPeer).put_data(answer[0])
				r["then"] = answer[1]
		return super(r)


## A store in memory. Its writes wait while `hold`.
class Store extends Keychain:
	var hold := false
	var refuses := ""               ## a secret that it cannot write
	var stuck := false              ## it cannot erase
	var reads := 0
	var writing := false            ## a write has begun
	var holds := {}                 ## account -> secret
	var did: Array[String] = []
	var _lock := Mutex.new()

	func available() -> bool:
		return true

	func save(account: String, secret: String) -> bool:
		writing = true
		while hold:
			OS.delay_msec(1)
		if secret == refuses:
			return false
		_lock.lock()
		holds[account] = secret
		did.append("write " + secret)
		_lock.unlock()
		return true

	func load(account: String) -> String:
		_lock.lock()
		reads += 1
		var secret := String(holds.get(account, ""))
		_lock.unlock()
		return secret

	func erase(account: String) -> void:
		if stuck:
			return
		_lock.lock()
		holds.erase(account)
		did.append("erase")
		_lock.unlock()


## The sign-in provider: it says `answer`, once `go` comes when it has to `wait`.
class Provider extends OidcClient:
	signal go
	var wait := false
	var answer := {}
	var pages := 0   ## sign-in pages that it was asked to open

	func metadata(_issuer: String) -> Dictionary:
		return {"ok": true, "error": "", "meta": {}}

	func refresh(_auth: Dictionary, _refresh_token: String) -> Dictionary:
		if wait:
			await go
		return answer

	func sign_in(_auth: Dictionary, _office := "") -> Dictionary:
		pages += 1
		return {"ok": false, "error": "No page here."}


## An office on this computer that signs people in and then takes nobody: 401 to all but its first page.
class ClosedOffice:
	var url := ""
	var _server := TCPServer.new()
	var _thread := Thread.new()
	var _ended := false

	func _init() -> void:
		_server.listen(0, "127.0.0.1")
		url = "http://127.0.0.1:%d" % _server.get_local_port()
		_thread.start(_serve)

	func stop() -> void:
		_ended = true
		_thread.wait_to_finish()
		_server.stop()

	func _serve() -> void:
		while not _ended:
			OS.delay_msec(2)
			if not _server.is_connection_available():
				continue
			var tcp := _server.take_connection()
			var got := ""
			while not got.contains("\r\n\r\n") and not _ended:
				tcp.poll()
				if tcp.get_status() != StreamPeerTCP.STATUS_CONNECTED:
					break
				if tcp.get_available_bytes() > 0:
					got += (tcp.get_partial_data(tcp.get_available_bytes())[1] as PackedByteArray).get_string_from_utf8()
				OS.delay_msec(1)
			var first := got.begins_with("GET /.well-known/agent-office ")
			var body := JSON.stringify({"spec_versions": ["agent-office-feed/0.1"], "office": {"name": "Test Office"},
				"auth": {"type": "oidc", "issuer": url, "client_id": "app"},
				"endpoints": {"feed": "/v0/feed", "actions": "/v0/actions"}} if first else {"error": "unauthorized"}).to_utf8_buffer()
			tcp.put_data(("HTTP/1.1 %d Answer\r\nContent-Type: application/json\r\nContent-Length: %d\r\nConnection: close\r\n\r\n"
				% [200 if first else 401, body.size()]).to_ascii_buffer() + body)
			tcp.disconnect_from_host()
