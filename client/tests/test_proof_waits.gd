extends Node
## Checks that people see a proof that waits (ProofWaits, from the viewer's own entry in the feed's activity), against a
## stand-in club (proof_board.gd): who reads it (an admin and a teammate; not its author, an agent, a guest, an office or
## a feed from an older server, which have no such field; odd fields are left out); the words, also with a name in
## Hebrew and without a photo; what is said once, as it comes in (one line for a burst, nothing again after a reconnect,
## nothing that somebody approved meanwhile), and to the author (it waits for a teammate, it counts, it was rejected,
## also when that happened while the app was closed); and where: the Board button's count, the chip, the menu, the
## Waiting panel (one press opens the proof), the person's own card, My activity, a toast (not under a panel, inside a
## phone's width).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_proof_waits.tscn

const ProofBoard := preload("res://tests/proof_board.gd")

var _checks := 0
var _failed := 0


func _ready() -> void:
	_who_reads()
	_odd_fields()
	_words()
	_news()
	await _hud()
	await _panels()
	await _own_panel()
	await _phone()
	print("test_proof_waits: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _who_reads() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob")
	b.proof("bob", 30, "running", "photo", "checking")
	b.proof("carol", 20, "yoga", "photo", "rejected")
	for who: String in ["alice", "carol"]:
		b.me = who
		Feed.apply_snapshot(b.club())
		_check(_ids(ProofWaits.to_approve()) == [t["id"]] and ProofWaits.waits_on_me(t["id"]),
			"%s may approve it: it waits for them (%s)" % [who, _ids(ProofWaits.to_approve())])
	_check(ProofWaits.mine().size() == 1 and ProofWaits.mine()[0]["state"] == "rejected" and ProofWaits.mine_held().is_empty(),
		"her own refused one is no ask")
	b.me = "bob"
	Feed.apply_snapshot(b.club())
	_check(ProofWaits.to_approve().is_empty() and not ProofWaits.waits_on_me(t["id"]), "its author: not asked")
	_check(_ids(ProofWaits.mine_held()) == [t["id"]] and ProofWaits.mine().size() == 2, "but told that it waits")
	for who: String in ["scout", ""]:
		b.me = who
		Feed.apply_snapshot(b.club())
		_check(ProofWaits.to_approve().is_empty() and ProofWaits.mine().is_empty(), "%s: nothing" % ("a guest" if who.is_empty() else "an agent"))
	# another person's entry never counts as the viewer's, whatever a server sends
	b.me = "alice"
	var s := b.club()
	s["activity"]["bob"]["proofs"] = s["activity"]["alice"]["proofs"]
	s["activity"]["alice"].erase("proofs")
	Feed.apply_snapshot(s)
	_check(ProofWaits.to_approve().is_empty(), "only the viewer's own entry is read")


func _odd_fields() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob")
	Feed.apply_snapshot(b.club())
	var good: Dictionary = b.feed()["approve"][0]
	for odd: Variant in [null, 5, "text", [], {}, {"approve": null}, {"approve": 7, "mine": "x"}, {"approve": {}}]:
		_me_proofs(odd)
		_check(ProofWaits.to_approve().is_empty() and ProofWaits.mine().is_empty() and not ProofWaits.waits_on_me(t["id"]), "proofs as %s: none" % [odd])
	var bad: Array = [null, 4, "x", [], {}, {"thread": 5}]
	for k: String in ["thread", "minutes", "person"]:
		for v: Variant in [null, [], {}, "" if k != "minutes" else 0]:
			bad.append(good.merged({k: v}, true))
	_me_proofs({"approve": bad + [good], "mine": bad + [good.merged({"state": "unheard of"}), good.merged({"state": 3})]})
	_check(ProofWaits.to_approve().size() == 1 and ProofWaits.mine().is_empty(), "odd ones are left out, the good one stays (%d, %d)"
		% [ProofWaits.to_approve().size(), ProofWaits.mine().size()])
	_me_proofs({"approve": range(80).map(func(i: int) -> Dictionary: return good.merged({"thread": "t_%d" % i}, true))})
	_check(ProofWaits.to_approve().size() == ProofWaits.APPROVE_MAX, "at most %d" % ProofWaits.APPROVE_MAX)
	_me_proofs({"approve": [good.merged({"kind": 5, "date": null, "source": [], "at": {}}, true)]})
	_check(_plain(ProofWaits.ask_words(ProofWaits.to_approve()[0])) == "Bob's 45 min of activity: look and approve", "without its kind: activity")


func _words() -> void:
	var b := ProofBoard.new(get_tree())
	b.proof("bob")
	b.proof("yael", 30, "martial_arts")
	b.proof("carol", 1, "other", "peer")
	Feed.apply_snapshot(b.club())
	var said := ProofWaits.to_approve().map(ProofWaits.ask_words)
	_check(_plain(said[0]) == "Bob's 45 min of padel: look and approve", "what it is and what to do (%s)" % said[0])
	_check(said[1].contains(WorldWords.name_in("יעל") + "'s 30 min of martial arts") and said[1] == WorldWords.sentence(said[1])
		and not WorldWords.is_rtl(said[1]), "a name in Hebrew keeps its place in the sentence (%s)" % said[1])
	_check(_plain(said[2]) == "Carol's 1 min of activity, no photo: can you confirm it?", "no photo: nothing to look at (%s)" % said[2])
	# the same minutes on the proof and in the points: the percent where they meet
	_check(ActivityApi.counted(45, "photo") == "45 min at 70 %" and ActivityApi.counted(45, "health_connect") == "45 min", "a photo's minutes count at 70 %")
	var w := ActivityApi.proof_state({"state": "approved", "minutes": 45, "counted_minutes": 45, "source": "photo", "approved_by": {"id": "bob", "name": "Bob Example"}})
	_check(w["title"] == "Counts: 45 min at 70 %", "a proof that counts says so (%s)" % w["title"])
	_check(ActivityApi.proof_state({"state": "approved", "approved_by": {"id": "alice", "name": "Alice Example"}})["text"] == "You approved it.", "approved by the viewer")
	_check(w["text"] == WorldWords.sentence(WorldWords.name_in("Bob") + " approved it.") + " A photo's minutes count at 70 %.", "who said so, and why 70 %% (%s)" % w["text"])
	_check(ActivityApi.why_percent("peer") == "Minutes on a teammate's word count at 70 %." and ActivityApi.why_percent("health_connect").is_empty(), "the same without a photo; a phone's own minutes count in full")
	Feed.office()["rules"] = null
	_check(ActivityApi.counted(45, "photo") == "45 min", "a world that does not say what a photo counts for: the minutes alone")


# what is new: said once
func _news() -> void:
	var b := ProofBoard.new(get_tree())
	b.proof("bob")
	Feed.apply_snapshot(b.club())
	var w := ProofWaits.new()
	_check(w.follow() and not w.has_news() and w.take_news().is_empty(), "what waits when the app opens is no news")
	_check(not w.follow(), "the same feed: nothing changed")
	var t := b.proof("carol", 30, "running")
	b.push()
	_check(w.follow() and w.has_news(), "one comes in")
	_check(_said(w) == ["📸  Carol's 30 min of running: look and approve"], "it says so")
	b.push()
	Feed.apply_snapshot(b.club())   # the app came back after a moment without a connection
	w.follow()
	_check(not w.has_news() and w.take_news().is_empty(), "once: not again after a reconnect")
	for who: String in ["bob", "carol", "yael"]:
		b.proof(who)
	b.push()
	w.follow()
	_check(_said(w) == ["📸  3 activities wait for your approval"], "a burst: one line")
	t = b.proof("bob", 20)
	b.push()
	w.follow()
	b.decide(t, "approved", "carol")
	b.push()
	w.follow()
	_check(w.take_news().is_empty() and not w.has_news(), "somebody else approved it before it was said: nothing to say")
	# the author
	t = b.proof("alice", 45, "padel", "photo", "checking")
	b.push()
	w.follow()
	_check(not w.has_news(), "her own, while the check reads it: nothing yet")
	b.decide(t, "held")
	b.push()
	w.follow()
	_check(_said(w) == ["⏳  Your 45 min of padel waits for approval"], "the check is done, and it waits for people")
	b.decide(t, "approved", "bob")
	b.push()
	w.follow()
	_check(_said(w) == ["✅  Bob approved your 45 min of padel"], "it counts, and who said so")
	b.decide(t, "rejected")
	b.push()
	w.follow()
	_check(_said(w) == ["Your 45 min of padel was rejected: it does not count"], "an admin rejected it")
	# decided while the app was closed: the next start says it, once
	t = b.proof("alice", 60, "tennis")
	var kept := b.proof("alice", 20, "yoga")
	b.push()
	w.follow()
	b.decide(t, "approved")
	Feed.apply_snapshot(b.club())
	var again := ProofWaits.new()
	again.follow()
	_check(_said(again) == ["✅  Your 60 min of tennis counts now"], "decided while the app was closed")
	var third := ProofWaits.new()
	third.follow()
	_check(not third.has_news(), "and said once")
	# several of her own at once
	for i in 2:
		b.decide(b.proof("alice", 10 + i, "yoga"), "held")
	b.push()
	third.follow()
	third.take_news()
	for own: Dictionary in b.threads:
		if own["author"] == "alice" and own["proof"]["state"] == "held":
			b.decide(own, "approved", "bob")
	b.push()
	third.follow()
	_check(_said(third) == ["📸  News of 3 activities you added: see My activity"], "three at once: one line")
	_check(kept["proof"]["state"] == "approved", "(with the one that was kept)")
	# somebody else signs in: nothing of the one before
	b.proof("carol", 15)
	b.push()
	third.follow()
	b.me = "carol"
	Feed.apply_snapshot(b.club())
	third.follow()
	_check(not third.has_news(), "another person: their first feed is no news either")


func _hud() -> void:
	var b := ProofBoard.new(get_tree())
	b.add("bob", "Which court?", "", ["alice"])
	Feed.apply_snapshot(b.club())
	var hud := Hud.new()
	add_child(hud)
	hud.set_board(BoardState.new(b.send))
	await _frames(4)
	_check(not hud._waits_chip.visible and hud._board_btn.text == "📋  Board  ·  1", "before: one ask on the board, no chip (%s)" % hud._board_btn.text)
	var t := b.proof("bob")
	b.push(t["id"])
	await _frames(2)
	_check(hud.starting() and _toasts(hud).is_empty(), "a proof comes in while the club's name shows: its message waits")
	hud._start.free()
	await _frames(2)
	_check(_toasts(hud) == ["📸  Bob's 45 min of padel: look and approve"], "then it says what came in (%s)" % [_toasts(hud)])
	_check(hud._waits_chip.visible and hud._waits_chip.text == "📸  1 activity to approve", "and the chip (%s)" % hud._waits_chip.text)
	await get_tree().create_timer(Hud.BOARD_WAIT_S + 0.4).timeout
	await _frames(2)
	_check(hud._board_btn.text == "📋  Board  ·  2", "the Board button counts it (%s)" % hud._board_btn.text)
	Feed.apply_snapshot(b.club())
	await _frames(2)
	_check(_toasts(hud).size() == 1, "the feed again: no second message (%s)" % [_toasts(hud)])
	b.proof("carol")
	Feed.snapshot["waits"] = [{"id": "w-1", "from": "bob", "to": ["alice"], "since": "2026-01-01T11:00:00Z", "kind": "question", "text": "Which court?"}]
	hud.open_panel("rules")   # a panel in the middle of the screen hides messages
	_clear_toasts(hud)
	b.push()
	await _frames(3)
	_check(_toasts(hud).is_empty() and hud._waits_chip.text == "⏳  3 waiting on you", "under a panel nothing is said; the chip counts asks and proofs (%s)" % hud._waits_chip.text)
	hud.close_panel()
	await get_tree().create_timer(0.3).timeout
	await _frames(2)
	_check(_toasts(hud) == ["📸  Carol's 45 min of padel: look and approve"], "it is said when the panel is gone (%s)" % [_toasts(hud)])
	_clear_toasts(hud)
	hud.open_panel("waits")
	await _frames(2)
	t = b.proof("yael")
	b.push()
	await _frames(3)
	_check(_toasts(hud).is_empty() and _find(hud._panel.body, "Proof_" + t["id"]) != null, "the open Waiting panel shows it: no message")
	hud.close_panel()
	await get_tree().create_timer(0.3).timeout
	_check(_toasts(hud).is_empty(), "nor after it")
	hud.queue_free()
	await _frames(1)
	# an older server, or an office: nothing of it anywhere
	var s := b.club()
	s["activity"]["alice"].erase("proofs")
	Feed.apply_snapshot(s)
	hud = Hud.new()
	add_child(hud)
	await _frames(3)
	_check(not hud._waits_chip.visible and _toasts(hud).is_empty(), "a server without the field: as before")
	hud.queue_free()
	await _frames(1)


func _panels() -> void:
	var b := ProofBoard.new(get_tree())
	var bens := b.proof("bob")
	var peer := b.proof("yael", 30, "running", "peer")
	var own := b.proof("alice", 60, "tennis")
	Feed.apply_snapshot(b.club())
	var hud := Hud.new()
	add_child(hud)
	hud.set_board(BoardState.new(b.send))
	await _frames(4)
	# the menu and the person's own card
	hud.open_panel("menu")
	await _frames(2)
	_check(_text(hud._panel.body).contains("⏳  Waiting  ·  2 on you  ·  you wait on 1"), "the menu's row (%s)" % _text(hud._panel.body).left(80))
	hud.open_panel("card", "alice")
	await _frames(2)
	_check(_button_with(hud._panel.body, "⏳  2 waiting on you · see them ›") != null, "her own card")
	hud.open_panel("card", "bob")
	await _frames(2)
	_check(_text(hud._panel.body).contains("Nobody is waiting on"), "a teammate's card says nothing of proofs")
	# the Waiting panel
	hud.open_panel("waits")
	await _frames(2)
	_check(hud._panel.subtitle == "2 waiting on you · you wait on 1", "the Waiting panel's count (%s)" % hud._panel.subtitle)
	_check(ProofBoard.office_word(hud._panel).is_empty(), "no word of an office there (%s)" % ProofBoard.office_word(hud._panel))
	var rows := hud._panel.body.find_children("Proof_*", "", true, false)
	_check(rows.map(func(r: Node) -> String: return String(r.name)) == ["Proof_" + bens["id"], "Proof_" + peer["id"], "Proof_" + own["id"]],
		"the first posted first, then her own (%s)" % [rows])
	_check(_plain((_find(rows[0], "Says") as Label).text) == "Bob's 45 min of padel: look and approve", "what to do")
	_check((_find(rows[2], "Says") as Label).text == "Your 60 min of tennis waits for approval", "her own still waits")
	_check(_text(rows[0]).contains("Thu 1 Jan") and not _text(hud._panel.body).contains("Nobody is waiting on you"), "with its day")
	_drag(rows[0])
	_check(hud.panel_kind() == "waits", "a drag scrolls the list: nothing opens")
	_click(rows[0])
	await _frames(6)
	_check(hud.panel_kind() == "board" and hud.board.thread_id == bens["id"] and _find(hud._panel.body, "Proof") != null, "one press opens the proof")
	b.decide(bens, "approved", "carol")
	b.decide(peer, "rejected")
	b.push()
	hud.open_panel("waits")
	await _frames(2)
	_check(_text(hud._panel.body).contains("✅  Nobody is waiting on you."), "both decided: nobody waits")
	(hud._panel as WaitsPanel).viewing = "bob"
	hud._panel.rebuild()
	_check(hud._panel.body.find_children("Proof_*", "", true, false).is_empty(), "another person's waits: the feed says only one's own proofs")
	# many: the first eight, the rest after a press
	var many: Array[Dictionary] = []
	for k in 10:
		many.append(b.proof("bob", 20 + k))
	b.push()
	(hud._panel as WaitsPanel).viewing = "alice"
	hud._panel.rebuild()
	await _frames(1)
	_check(hud._panel.subtitle == "10 waiting on you · you wait on 1", "ten wait (%s)" % hud._panel.subtitle)
	var shown := func() -> int: return hud._panel.body.find_children("Proof_*", "", true, false).size()
	_check(shown.call() == WaitsPanel.ROWS + 1 and (_find(hud._panel.body, "More_on") as Button).text == "+2 more", "eight of them and her own (%d)" % shown.call())
	(_find(hud._panel.body, "More_on") as Button).pressed.emit()
	await _frames(1)
	_check(shown.call() == 11 and _find(hud._panel.body, "More_on") == null, "then all of them (%d)" % shown.call())
	for t in many:
		b.decide(t, "approved", "carol")
	# My activity: where her own stand
	b.decide(own, "approved", "bob")
	b.proof("alice", 45, "padel", "photo", "checking")
	b.proof("alice", 15, "yoga", "peer")
	b.decide(b.proof("alice", 25, "running"), "rejected")
	b.push()
	HealthSync.start(hud)   # as in an office that is live (a computer: no Health Connect)
	hud.open_panel("activity")
	await _frames(3)
	rows = hud._panel.body.find_children("Proof_*", "", true, false)
	var states := rows.map(func(r: Node) -> String: return _plain((_find(r, "State") as Label).text))
	_check(states == ["Rejected: it does not count", "Waiting for approval", "Checking the photo…", "Counts: 60 min at 70 %  ·  approved by Bob"],
		"My activity: each of her proofs, the last first (%s)" % [states])
	_check(ProofBoard.office_word(hud._panel).is_empty(), "no word of an office there (%s)" % ProofBoard.office_word(hud._panel))
	_check(_text(rows[3]).contains("60 min of tennis  ·  Thu 1 Jan"), "what and when (%s)" % _text(rows[3]))
	b.proof("alice", 10, "yoga")
	b.push()
	hud._panel.rebuild()
	_check(hud._panel.body.find_children("Proof_*", "", true, false).size() == ActivityPanel.PROOFS, "four at first")
	(_find(hud._panel.body, "MoreProofs") as Button).pressed.emit()
	await _frames(1)
	rows = hud._panel.body.find_children("Proof_*", "", true, false)
	_check(rows.size() == 5, "and the rest on request (%d)" % rows.size())
	_click(rows[4])
	await _frames(5)
	_check(hud.panel_kind() == "board" and hud.board.thread_id == own["id"], "a press opens it on the board")
	hud.queue_free()
	await _frames(1)


# the form to add activity, and its panel stays open: it says what became of the proof, or a message does when the panel is gone
func _own_panel() -> void:
	var b := ProofBoard.new(get_tree())
	Feed.apply_snapshot(b.club())
	var hud := Hud.new()
	add_child(hud)
	hud.set_board(BoardState.new(b.send))
	HealthSync.start(hud).send_board = func(method: int, path: String, body: Variant, _s: float) -> Dictionary: return await b.send(method, path, body)
	await _frames(4)
	hud._start.free()
	var t := await _post(hud, b)
	_check(_state(hud) == "Waiting for approval", "posted: it waits (%s)" % _state(hud))
	b.decide(t, "approved", "bob")
	b.push()
	await _frames(4)
	_check(_state(hud) == "Counts: 45 min at 70 %" and _text(hud._panel.body).contains("approved it."), "a teammate approves it: the open panel says so (%s)" % _state(hud))
	await _done(hud)
	_check(_toasts(hud).is_empty(), "and no message after it (%s)" % [_toasts(hud)])
	t = await _post(hud, b)
	b.decide(t, "rejected")
	b.push()
	await _frames(4)
	_check(_state(hud) == "Rejected: it does not count", "an admin rejects it: the open panel says so (%s)" % _state(hud))
	await _done(hud)
	_check(_toasts(hud).is_empty(), "and no message after it (%s)" % [_toasts(hud)])
	# the panel cannot read it, or is closed before it did: the message comes
	t = await _post(hud, b)
	b.fails = [{"status": 0}]
	b.decide(t, "approved", "bob")
	b.push()
	await _frames(4)
	_check(_state(hud) == "Waiting for approval", "no answer from the board: the panel stays as it was (%s)" % _state(hud))
	await _done(hud)
	_check(_toasts(hud) == ["✅  Bob approved your 45 min of padel"], "then a message says it (%s)" % [_toasts(hud)])
	t = await _post(hud, b)
	b.frames = 30
	b.decide(t, "rejected")
	b.push()
	await _frames(2)
	await _done(hud)
	b.frames = 0
	_check(_toasts(hud) == ["Your 45 min of padel was rejected: it does not count"], "Done before the panel had read it: a message (%s)" % [_toasts(hud)])
	# a check reads the photo first: the feed says when it is done, no timer asks the board
	b.posted_state = "checking"
	t = await _post(hud, b)
	_check(_state(hud) == "Checking the photo…", "a check reads it (%s)" % _state(hud))
	var read := func() -> int: return b.log.filter(func(r: Array) -> bool: return r[1] == BoardApi.thread_path(t["id"])).size()
	await get_tree().create_timer(ProofPanel.POLL_S + 0.3).timeout
	_check(read.call() == 0, "the feed knows of it: no timer asks the board (%d)" % read.call())
	b.decide(t, "held")
	b.push()
	await _frames(4)
	_check(_state(hud) == "Waiting for approval", "the check is done: it waits for people (%s)" % _state(hud))
	b.decide(t, "approved", "carol")
	b.push()
	await _frames(4)
	_check(_state(hud) == "Counts: 45 min at 70 %" and read.call() == 2, "then it counts, read once for each (%s, %d)" % [_state(hud), read.call()])
	await _done(hud)
	_check(_toasts(hud).is_empty(), "all seen in the panel (%s)" % [_toasts(hud)])
	# it changes again while the panel reads it: the answer it reads is old by then
	t = await _post(hud, b)
	HealthSync.current.send_board = func(method: int, path: String, body: Variant, _s: float) -> Dictionary:
		var r := await b.send(method, path, body)
		await _frames(5)
		return r
	b.decide(t, "held")
	b.push()
	await _frames(2)
	b.decide(t, "approved", "bob")
	b.push()
	await _frames(20)
	_check(_state(hud) == "Counts: 45 min at 70 %", "changed twice at once: the panel ends at the last one (%s)" % _state(hud))
	await _done(hud)
	# its thread on the board: the open thread says it, or a message when the board was closed before it had read it again
	b.posted_state = "held"
	for shown: bool in [true, false]:
		t = await _post(hud, b)
		hud.open_panel("board", t["id"])
		await _frames(6)
		b.decide(t, "approved", "bob")
		b.push()
		await get_tree().create_timer(BoardPanel.LIVE_WAIT_S + 0.4 if shown else 0.05).timeout
		hud.close_panel()
		await get_tree().create_timer(0.3).timeout
		_check(_toasts(hud) == ([] if shown else ["✅  Bob approved your 45 min of padel"]),
			"the board's open thread %s (%s)" % ["shows it: no message" if shown else "closed before that: a message", _toasts(hud)])
	# approved before the answer to the post came back (a slow connection)
	HealthSync.current.send_board = func(method: int, path: String, body: Variant, _s: float) -> Dictionary:
		var r := await b.send(method, path, body)
		if path == ActivityApi.PROOFS:
			b.push()
			b.decide(b.threads[-1], "approved", "bob")
			b.push()
		return r
	await _post(hud, b, false)
	await _frames(4)
	_check(_state(hud) == "Counts: 45 min at 70 %", "approved before the post's answer came: the panel says so (%s)" % _state(hud))
	await _done(hud)
	_check(_toasts(hud).is_empty(), "and no message after it (%s)" % [_toasts(hud)])
	hud.queue_free()
	await _frames(1)


## Adds 45 minutes of padel in the app's form, and the feed says how it stands (`push`).
func _post(hud: Hud, b: ProofBoard, push := true) -> Dictionary:
	_clear_toasts(hud)
	hud.open_panel("proof")
	var p := hud._panel as ProofPanel
	p.minutes = 45
	p.kind = "padel"
	p.photo = ProofBoard.jpeg()
	await p.send()
	if push:
		b.push()
	await _frames(2)
	return b.threads[-1]


func _done(hud: Hud) -> void:
	(_find(hud._panel.footer, "Done") as Button).pressed.emit()
	await get_tree().create_timer(0.3).timeout
	await _frames(2)


func _state(hud: Hud) -> String:
	var l := _find(hud._panel.body, "State") as Label
	return l.text if l != null else "-"


func _phone() -> void:
	Layout.force(true)
	var b := ProofBoard.new(get_tree())
	Feed.apply_snapshot(b.club())
	var hud := Hud.new()
	add_child(hud)
	await _frames(3)
	hud._start.free()
	b.proof("bob", 45, "martial_arts", "peer")
	b.push()
	await _frames(3)
	var toast := hud.toasts.get_child(0) as Control if hud.toasts.get_child_count() > 0 else null
	_check(toast != null, "a phone: the message shows")
	_check(not hud._waits_chip.visible and hud._menu_dot.visible, "a phone: the menu's dot instead of the chip")
	# a phone's screen is narrow: the message takes a second line instead of leaving the screen
	var vp := SubViewport.new()
	vp.size = Vector2i(380, 800)
	add_child(vp)
	var box := Toasts.new()
	box.theme = Ui.theme()
	box.size = Vector2(380, 200)
	vp.add_child(box)
	box.show_toast("📸  Bob's 45 min of martial arts, no photo: can you confirm it?", "coins")
	await _frames(3)
	var pill := box.get_child(0) as Control
	_check(pill.size.x <= 380.0 and pill.size.y > 36.0, "a long message wraps inside the screen (%s)" % pill.size)
	box.show_toast("Short", "info")
	await _frames(2)
	_check((box.get_child(1) as Control).size.x < 120.0, "a short one stays small (%s)" % (box.get_child(1) as Control).size)
	vp.queue_free()
	hud.queue_free()
	await _frames(1)
	Layout.force(false)


# --- helpers ---------------------------------------------------------------------------------------------------

func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _me_proofs(v: Variant) -> void:
	Feed.snapshot["activity"]["alice"]["proofs"] = v


static func _ids(list: Array) -> Array:
	return list.map(func(p: Dictionary) -> String: return p["thread"])


## A text without the marks around names (WorldWords.name_in).
static func _plain(s: String) -> String:
	for mark: String in [WorldWords.FSI, WorldWords.PDI, WorldWords.LRM, WorldWords.RLM]:
		s = s.replace(mark, "")
	return s


static func _said(w: ProofWaits) -> Array:
	return w.take_news().map(func(m: Dictionary) -> String: return _plain(m["text"]))


func _toasts(hud: Hud) -> Array:
	return hud.toasts.get_children().map(func(c: Node) -> String: return _plain(_text(c).strip_edges()))


func _clear_toasts(hud: Hud) -> void:
	for c in hud.toasts.get_children():
		hud.toasts.remove_child(c)
		c.queue_free()


func _find(root: Node, called: String) -> Node:
	return root.find_child(called, true, false) if root != null else null


func _button_with(root: Node, text: String) -> Button:
	for c in root.find_children("*", "Button", true, false):
		if _plain((c as Button).text) == text:
			return c
	return null


func _text(n: Node) -> String:
	var out := PackedStringArray()
	for c in [n] + n.find_children("*", "", true, false):
		if c is Label:
			out.append((c as Label).text)
		elif c is Button:
			out.append((c as Button).text)
	return " ".join(out)


func _click(c: Control, moved := 0.0) -> void:
	var at := c.get_global_rect().get_center()
	for down: bool in [true, false]:
		var mb := InputEventMouseButton.new()
		mb.button_index = MOUSE_BUTTON_LEFT
		mb.pressed = down
		if moved != 0.0:
			mb.device = InputEvent.DEVICE_ID_EMULATION   # a finger's: a mouse opens a row as its button goes down
		mb.position = at if down else at + Vector2(0, moved)
		mb.global_position = mb.position
		c.gui_input.emit(mb)


func _drag(c: Control) -> void:
	_click(c, 40.0)
