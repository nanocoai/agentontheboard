extends Node
## Checks what two people are told on the way from a challenge to their live match, each on their own screen: the app on
## the padel club's demo feed, with the feed's changes and the other one's words in the live room as the office sends
## them. On a computer's window and on a phone held upright:
## - the challenger gets a card once the other accepted: "Bob accepted your challenge", Play live, Not now. Before,
##   nothing said so but a small mark over Bob and the court's panel, if it was open: Bob stood alone in the game's
##   lobby for three minutes and then played the computer, and that result counted;
## - the card says it while the other waits in the game (PadelLive says hello there every 1.3 s), in place: the button
##   under a finger stays the same one. Play live opens the match with the challenger's screen as the host;
## - the challenged one gets a card too, while the challenger waits in the game;
## - Not now puts the card off, until the other comes to the game anew;
## - of two matches that are on, the card is about the one whose other player waits;
## - while a panel covers the card's place a message says it, once, and the card comes as the panel closes;
## - somebody's "Not now" to a challenge reaches the challenger: "Bob can't play now", once, and after the game when one
##   hid the club.
## - the game hides the club and the card. While somebody plays against the computer, the card comes as a question over
##   the game: between two points, not in a rally; the game stops under it. "Play live" closes the game and opens the
##   match; "Later" goes on, and it does not come again. In a game of that same match, where the computer plays in the
##   other's place, it comes only once the other waits. It goes when they wait no more. What the card said before the
##   viewer opened the game is not asked over it: only once the other waits in the live game.
## - who waits in the live match's lobby while the other plays it against the computer does not wait on for nobody: with
##   the result the lobby closes, and the club says who won.
## - in an office (the office's demo feed) only that last one is new: it keeps the one card it always had, an open
##   challenge's, with no message and no question over a game (PadelOffice.hears_more).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_friends.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const MainScript := preload("res://app/main.gd")
const SCREENS := [[Vector2i(1600, 900), false, "a computer's window"], [Vector2i(412, 915), true, "a phone held upright"]]

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _m: Node
var _hud: Hud
var _po: PadelOffice
var _asked: Array[Dictionary] = []   ## the games asked for
var _m1 := ""                        ## the match of the check that runs: a new one for each
var _n := 0


func _ready() -> void:
	OS.low_processor_usage_mode_sleep_usec = 0
	_m = MainScript.new()
	_m.autostart = false
	add_child(_m)
	await get_tree().process_frame
	if await _opens(PADEL_DEMO):
		_check(_m._office is PadelWorld, "the demo opens the padel club")
		for s: Array in SCREENS:
			await _shows_on(s)
			await _challenger(String(s[2]))
			await _challenged(String(s[2]))
			await _told(String(s[2]))
			await _two_at_once(String(s[2]))
			await _in_a_game(String(s[2]))
			await _too_late(String(s[2]))
	if await _opens(MainScript.DEMO_FEED):
		for s: Array in SCREENS:
			await _shows_on(s)
			await _in_an_office("%s, in an office" % s[2])
			await _too_late("%s, in an office" % s[2])
	_m.queue_free()
	await get_tree().process_frame
	print("test_padel_friends: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


## The app on a demo feed, with everybody in. The games that its HUD asks for are read here (_asked): the app does not
## open them.
func _opens(demo: String) -> bool:
	_m._open_file(demo)
	var office: Office = _m._office
	if not await _until(office.people_in, 90.0):
		_check(false, "%s loads with its people" % demo)
		return false
	_hud = _m._hud
	_po = _hud.root.find_children("*", "PadelOffice", true, false)[0]
	for c: Dictionary in _hud.padel_requested.get_connections():
		_hud.padel_requested.disconnect(c.callable)
	_hud.padel_requested.connect(func(o: Dictionary) -> void: _asked.append(o))
	_check(await _until(func() -> bool: return not _hud.starting(), 15.0), "%s: the start is gone" % demo)
	return true


func _shows_on(screen: Array) -> void:
	get_tree().root.size = screen[0]
	get_tree().root.content_scale_size = screen[0] if screen[1] else Layout.DESKTOP_BASE
	Layout.force(screen[1], false)
	await _frames(3)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _new_match() -> void:
	_n += 1
	_m1 = "m_%d" % _n


## The feed's challenges now, as the office sends them: [id, from, to, state] each, the newest first.
func _challenges(all: Array) -> void:
	var m: Dictionary = (Feed.snapshot["matches"] as Dictionary).duplicate(true)
	m["challenges"] = all.map(func(c: Array) -> Dictionary:
		return {"id": c[0], "from": c[1], "to": c[2], "at": Feed.snapshot["generated_at"], "stake": 0, "state": c[3]})
	m["rules"] = (m["rules"] as Dictionary).merged({"friendly": true}, true)
	Feed.apply_update({"replace": {"matches": m}})
	await _frames(2)


## The check's one challenge.
func _challenge(from: String, to: String, state: String) -> void:
	await _challenges([[_m1, from, to, state]])


## A word of the other player's from the live room.
func _hears(person: String, k: String, role := "", id := _m1) -> void:
	Link.match_message.emit({"t": "match", "match": id, "person": person, "conn": "c1", "seq": 1, "state": {"k": k, "role": role}})
	await _frames(2)


## What the card reads ("" while it does not show).
func _card() -> String:
	if not _po._invite.is_visible_in_tree():
		return ""
	var out := PackedStringArray()
	for l: Label in _po._invite.find_children("*", "Label", true, false):
		if not l.is_queued_for_deletion() and l.is_visible_in_tree():
			out.append(_plain(l.text))
	return " | ".join(out)


func _toasts() -> String:
	var out := PackedStringArray()
	for l: Label in _hud.toasts.find_children("*", "Label", true, false):
		out.append(_plain(l.text))
	return " | ".join(out)


func _plain(t: String) -> String:
	return t.replace("\u2068", "").replace("\u2069", "").replace("\u200e", "")


func _button(n: String) -> Button:
	for b: Button in _po._invite.find_children(n, "Button", true, false):
		if not b.is_queued_for_deletion() and b.is_visible_in_tree():
			return b
	return null


## Alice challenged Bob.
func _challenger(screen: String) -> void:
	_new_match()
	await _challenge("alice", "bob", "open")
	_check(_card().is_empty(), "%s: Alice's challenge is out: no card for her yet (got %s)" % [screen, _card()])
	await _challenge("alice", "bob", "accepted")
	_check(_card().contains("Bob accepted your challenge") and not _card().contains("waits"), "%s: Bob accepts: her card says so (got %s)" % [screen, _card()])
	var yes := _button("Yes")
	_check(yes != null and yes.text == "Play live" and _button("No") != null, "%s: with Play live and Not now" % screen)
	if yes == null:
		return
	await _hears("bob", "hi", "g")
	_check(_card().contains("Bob accepted your challenge") and _card().contains("Bob waits for you on the court"), "%s: he is in the game: it says that he waits (got %s)" % [screen, _card()])
	_check(_button("Yes") == yes, "%s: its button is the same one" % screen)
	_asked.clear()
	yes.pressed.emit()
	_check(_asked.size() == 1 and _asked[0].get("match") == _m1 and _asked[0].get("live") == true and _asked[0].get("host") == "alice" and _asked[0].get("vs") == "bob",
		"%s: Play live opens their live match, on Alice's screen (got %s)" % [screen, _asked])
	_button("No").pressed.emit()
	await _frames(2)
	_check(_card().is_empty(), "%s: Not now: the card goes (got %s)" % [screen, _card()])
	await _hears("bob", "hi", "g")
	_check(_card().is_empty(), "%s: and stays away while he still waits" % screen)
	await _hears("bob", "bye")
	await _hears("bob", "hi", "g")
	_check(_card().contains("Bob waits for you on the court"), "%s: he comes to the game anew: it is back (got %s)" % [screen, _card()])
	await _challenge("alice", "bob", "played")
	_check(_card().is_empty(), "%s: the match is played: no card" % screen)


## Bob challenged Alice: the old card, and the new one once the match is on and Bob waits in the game.
func _challenged(screen: String) -> void:
	_new_match()
	await _challenge("bob", "alice", "open")
	_check(_card().contains("Bob challenged you to padel") and _button("Yes") != null and _button("Yes").text == "Accept & play", "%s: Bob challenges Alice: the card as before (got %s)" % [screen, _card()])
	await _challenge("bob", "alice", "accepted")
	_check(_card().is_empty(), "%s: accepted, and nobody in the game: no card (got %s)" % [screen, _card()])
	await _hears("bob", "hi", "h")
	_check(_card().contains("Bob waits for you on the court") and _button("Yes") != null and _button("Yes").text == "Play live", "%s: Bob is in the game: a card for Alice (got %s)" % [screen, _card()])
	_po._heard[_m1] = Time.get_ticks_msec() - PadelOffice.HEARD_MS - 1
	await _frames(3)
	_check(_card().is_empty(), "%s: not heard for %d s: it goes (got %s)" % [screen, PadelOffice.HEARD_MS / 1000, _card()])


## What reaches the challenger beside the card.
func _told(screen: String) -> void:
	# a panel covers the card's place
	_new_match()
	await _challenge("alice", "bob", "open")
	_hud.open_panel("shop")
	await _frames(2)
	for t in _hud.toasts.get_children():
		t.free()
	await _challenge("alice", "bob", "accepted")
	_check(_card().is_empty() and _toasts() == "🎾 Bob accepted your challenge", "%s: with the shop open a message says it (got %s, the card %s)" % [screen, _toasts(), _card()])
	await _hears("bob", "hi", "g")
	_check(_hud.toasts.get_child_count() == 1, "%s: once (got %s)" % [screen, _toasts()])
	_hud.close_panel()
	await _frames(2)
	_check(_card().contains("Bob accepted your challenge"), "%s: the shop closes: there is the card (got %s)" % [screen, _card()])
	# a Not now
	_new_match()
	await _challenge("alice", "bob", "open")
	for t in _hud.toasts.get_children():
		t.free()
	await _challenge("alice", "bob", "declined")
	_check(_toasts() == "Bob can't play now. Ask again later." and _card().is_empty(), "%s: Bob says Not now: Alice hears it (got %s)" % [screen, _toasts()])
	await _challenge("alice", "bob", "declined")
	_check(_hud.toasts.get_child_count() == 1, "%s: once" % screen)
	# the same while a game hides the club (main.gd)
	_new_match()
	await _challenge("alice", "bob", "open")
	_hud.visible = false
	for t in _hud.toasts.get_children():
		t.free()
	await _challenge("alice", "bob", "declined")
	_check(_toasts().is_empty(), "%s: in the game nothing is said under it (got %s)" % [screen, _toasts()])
	_hud.visible = true
	await _frames(2)
	_check(_toasts() == "Bob can't play now. Ask again later.", "%s: after the game it is (got %s)" % [screen, _toasts()])
	for t in _hud.toasts.get_children():
		t.free()


## Two matches are on: the card is about the one whose other player waits, also when the other is newer.
func _two_at_once(screen: String) -> void:
	_new_match()
	var older := _m1 + "_older"
	await _challenges([[_m1, "bob", "alice", "open"], [older, "alice", "carol", "accepted"]])
	_check(_card().contains("Bob challenged you"), "%s: the newest first (got %s)" % [screen, _card()])
	await _hears("carol", "hi", "g", older)
	_check(_card().contains("Carol accepted your challenge") and _card().contains("Carol waits for you"), "%s: but Carol waits in the game (got %s)" % [screen, _card()])
	await _hears("carol", "bye", "", older)
	_check(_card().contains("Bob challenged you"), "%s: she went: the newest again (got %s)" % [screen, _card()])


## An office keeps its one card, for an open challenge to the viewer.
func _in_an_office(screen: String) -> void:
	var clear := func() -> void:
		for t in _hud.toasts.get_children():
			t.free()
	clear.call()
	_new_match()
	_hud.open_panel("shop")
	await _challenge("bob", "alice", "open")
	_check(_card().is_empty() and _toasts().is_empty(), "%s: Bob challenges Alice while the shop is open: no message (got %s)" % [screen, _toasts()])
	_hud.close_panel()
	await _frames(2)
	_check(_card().contains("Bob challenged you to padel") and _button("Yes").text == "Accept & play", "%s: the shop closes: the card as ever (got %s)" % [screen, _card()])
	_new_match()
	await _challenge("alice", "bob", "open")
	await _challenge("alice", "bob", "accepted")
	_check(_card().is_empty(), "%s: Bob accepts Alice's: no card (got %s)" % [screen, _card()])
	await _hears("bob", "hi", "g")
	_check(_card().is_empty(), "%s: he is in the game: no card (got %s)" % [screen, _card()])
	var g := await _plays({"mode": "cpu"})
	await _hears("bob", "bye")
	await _hears("bob", "hi", "g")
	g.sim.state = "point"
	await _frames(2)
	_check(not g.asks(), "%s: no question over a game (got %s)" % [screen, _question(g)])
	await _challenge("bob", "alice", "open")
	g.sim.state = "point"
	await _frames(2)
	_check(not g.asks(), "%s: nor for a new challenge (got %s)" % [screen, _question(g)])
	_m._close_padel()
	await _frames(2)
	_check(_card().contains("Bob challenged you to padel"), "%s: after the game its card is there (got %s)" % [screen, _card()])
	_new_match()
	await _challenge("alice", "bob", "open")
	clear.call()
	await _challenge("alice", "bob", "declined")
	_check(_toasts().is_empty(), "%s: Bob says Not now: no message (got %s)" % [screen, _toasts()])


## Alice waits in the lobby, and Bob plays the match against the computer.
func _too_late(screen: String) -> void:
	for bob_won: bool in [true, false]:
		_new_match()
		await _challenge("alice", "bob", "accepted")
		_m.open_padel({"live": true, "match": _m1, "vs": "bob", "host": "alice", "transport": func(_m: Dictionary) -> void: pass})
		await _frames(3)
		_check(_m._padel != null and (_m._padel as PadelGame).screen == "lobby", "%s: Alice waits in the lobby" % screen)
		for t in _hud.toasts.get_children():
			t.free()
		var m: Dictionary = (Feed.snapshot["matches"] as Dictionary).duplicate(true)
		(m["challenges"][0] as Dictionary)["state"] = "played"
		m["results"] = [{"match": _m1, "at": Feed.snapshot["generated_at"], "winner": "bob" if bob_won else "alice",
			"loser": "alice" if bob_won else "bob", "score": "7–4"}] + (m["results"] as Array)
		Feed.apply_update({"replace": {"matches": m}})
		var closed := await _until(func() -> bool: return _m._padel == null, 2.0)
		var ghost := "ghost" if WorldWords.is_club() else "AI"
		var says := "Bob beat your %s 7–4 meanwhile." % ghost if bob_won else "Your %s beat Bob 7–4 meanwhile." % ghost
		_check(closed and _toasts() == says, "%s: \"%s\" (closed %s, got \"%s\")" % [screen, says, closed, _toasts()])
		if not closed:
			_m._close_padel()
		await _frames(2)


## The viewer plays against the computer.
func _in_a_game(screen: String) -> void:
	_new_match()
	await _challenge("alice", "bob", "open")
	var g := await _plays({"mode": "cpu"})
	await _challenge("alice", "bob", "accepted")
	await _frames(2)
	_check(not g.asks(), "%s: practice, in a rally: no question yet" % screen)
	g.sim.state = "point"
	await _frames(2)
	var q := _question(g)
	_check(q.begins_with("🎾 Bob accepted your challenge | You play each other live") and q.ends_with("This game ends without a result. | Play live | Later"),
		"%s: the point is over: Bob's question (got %s)" % [screen, q])
	_check(_ids(g) == ["friend_yes", "friend_no"], "%s: its two buttons, and no other (got %s)" % [screen, _ids(g)])
	var t := g.sim.t
	await _frames(5)
	_check(g.sim.t == t, "%s: the game stops under it" % screen)
	_asked.clear()
	g._on_button("friend_yes")
	_check(g.asks() and _asked.is_empty(), "%s: a press that was on its way does not answer it" % screen)
	await _hears("bob", "hi", "g")
	_check(_question(g).contains("Bob waits for you on the court"), "%s: he is in the game: it says so (got %s)" % [screen, _question(g)])
	g._on_button("friend_no")
	_check(await _until(func() -> bool: return g.sim.t > t, 5.0), "%s: Later: the game goes on" % screen)
	g.sim.state = "point"
	await _frames(2)
	_check(not g.asks() and _m._padel == g, "%s: and it does not ask again" % screen)
	_m._close_padel()
	await _frames(2)
	_check(_card().contains("Bob accepted your challenge"), "%s: after the game the card has it (got %s)" % [screen, _card()])
	# the card said so before this game: no question, until Bob waits in the live game
	await _hears("bob", "bye")
	g = await _plays({"mode": "cpu"})
	g.sim.state = "serve"
	await _frames(2)
	_check(not g.asks(), "%s: a game opened after the card had it: no question (got %s)" % [screen, _question(g)])
	g.sim.state = "serve"
	await _hears("bob", "hi", "g")
	_check(_question(g).contains("Bob waits for you on the court"), "%s: Bob waits in the live game: his question (got %s)" % [screen, _question(g)])
	await _hears("bob", "bye")
	_check(not g.asks(), "%s: and he goes: it goes (got %s)" % [screen, _question(g)])
	g.sim.state = "serve"
	await _hears("bob", "hi", "g")
	_check(g.asks(), "%s: he comes again: it is back" % screen)
	# yes
	g._called_ms -= PadelGame.CALL_MS
	g._on_button("friend_yes")
	_check(_m._padel == null and _asked.size() == 1 and _asked[0].get("match") == _m1 and _asked[0].get("live") == true, "%s: Play live closes the game and opens the match (got %s)" % [screen, _asked])
	await _frames(2)
	# the computer plays in Bob's place in this very match: he is not there, then he is, then he goes
	g = await _plays({"mode": "cpu", "match": _m1, "vs": "bob"})
	g.sim.state = "serve"
	await _hears("bob", "bye")
	_check(not g.asks(), "%s: the computer plays for Bob, who is not there: no question (got %s)" % [screen, _question(g)])
	g.sim.state = "serve"
	await _hears("bob", "hi", "g")
	_check(_question(g).contains("Bob waits for you on the court"), "%s: he comes after all: his question (got %s)" % [screen, _question(g)])
	await _hears("bob", "bye")
	_check(not g.asks(), "%s: he goes: it goes (got %s)" % [screen, _question(g)])
	_m._close_padel()
	# a new challenge, over the menu
	_new_match()
	_m.open_padel({"mode": "menu"})
	g = _m._padel
	await _challenge("bob", "alice", "open")
	await _frames(2)
	q = _question(g)
	_check(q.begins_with("🎾 Bob challenged you to padel") and q.ends_with("| Accept & play | Later") and not q.contains("without a result"), "%s: over the menu, a new challenge (got %s)" % [screen, q])
	_m._close_padel()
	_m.open_padel({"mode": "menu"})
	await _frames(3)
	_check(not (_m._padel as PadelGame).asks(), "%s: a game opened with that challenge on the card: no question" % screen)
	_m._close_padel()
	await _frames(2)


## The padel game, in a rally.
func _plays(opts: Dictionary) -> PadelGame:
	_m.open_padel(opts)
	var g: PadelGame = _m._padel
	await _frames(2)
	g.sim.state = "play"
	return g


## What the game's question says, as it is drawn ("" for none).
func _question(g: PadelGame) -> String:
	var q := g.question()
	return _plain(" | ".join([q.title, q.text, q.yes[1], q.no[1]])) if not q.is_empty() else ""


func _ids(g: PadelGame) -> Array:
	return g.hud._buttons.map(func(b: Dictionary) -> String: return b.id)
