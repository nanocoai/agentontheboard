extends Node
## Checks padel in the office on the demo feed: the rules and the clean-desk rule, the court's sign, the bubbles over
## the challenged, the ghost clock, the champion, the courtside TV's lines and its board, the invite and what the game
## opens with; then the challenge panel: its lock (which opens the waits), the viewer's own challenge (Accept & play
## live, Not now), the opponents and their states, the bets within both players' coins, a challenge sent through the
## demo office, and an accept that opens the live game with the challenger's screen hosting. And lounge padel's
## court lines, rackets, odds and lines.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_office.tscn

var _failed := 0
var _checks := 0
var _base: Dictionary


## A HUD that only remembers what the panel asked of it.
class FakeHud extends Hud:
	var answers: Array = []
	var opened: Array = []

	func answer(res: Dictionary, ok_text: String) -> void:
		answers.append({"res": res, "ok": ok_text})

	func open_panel(kind: String, arg := "") -> void:
		opened.append([kind, arg])

	func toast(text: String, kind := "info") -> void:
		answers.append({"toast": text, "kind": kind})


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	OfficeActions.local = true
	_base = Feed.snapshot.duplicate(true)
	_rules_and_marks()
	_lounge()
	await _tv()
	await _sheet_locked()
	await _sheet_send()
	await _sheet_accept()
	print("test_padel_office: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed else 0)


# --- helpers -------------------------------------------------------------------------------------------------------------

func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)


func _reset() -> void:
	Feed.apply_snapshot(_base.duplicate(true))


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## Waits up to `frames` frames for `cond`.
func _until(cond: Callable, frames := 240) -> bool:
	for i in frames:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


func _find(n: Node, node_name: String) -> Node:
	var found := n.find_children(node_name, "", true, false)
	return found[0] if not found.is_empty() else null


func _text(n: Node) -> String:
	var out := PackedStringArray()
	for c in n.find_children("*", "Label", true, false):
		out.append((c as Label).text)
	return " ".join(out)


func _put(path: Array, value: Variant) -> void:
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var d: Dictionary = snap
	for i in path.size() - 1:
		d = d[path[i]]
	d[path[-1]] = value
	Feed.apply_snapshot(snap)


func _iso(unix: float) -> String:
	return Time.get_datetime_string_from_unix_time(int(unix)) + "Z"


func _sheet(arg: String, hud: FakeHud) -> PadelSheet:
	var s := PadelSheet.new()
	s.hud = hud
	s.setup(arg)
	add_child(s)
	await _frames(2)
	return s


# --- the rules and the marks --------------------------------------------------------------------------------------------

func _rules_and_marks() -> void:
	_reset()
	_check(PadelOffice.enabled(), "the demo office plays padel")
	var r := PadelOffice.rules()
	_check(int(r.ghost_after_minutes) == 3 and int(r.review_owed_hours) == 2 and int(r.review_reward_coins) == 4
		and bool(r.clean_desk) and int(r.stake_min) == 1 and int(r.stake_max) == 500, "the office's rules (got %s)" % r)
	_check(PadelOffice.who("bob") == "Bob" and PadelOffice.agent_name("bob") == "Lint" and PadelOffice.agent_name("alice") == "Patch",
		"names: Bob, and his agent Lint")
	_check(PadelOffice.agent_name("helpdesk") == "Desk", "an avatar's name")
	_check(PadelOffice.ago(90) == "2 min" and PadelOffice.ago(3 * 3600 + 100) == "3h", "short ages")
	_check(PadelOffice.plural(1, "wait") == "1 wait" and PadelOffice.plural(2, "wait") == "2 waits", "plurals")
	# the clean-desk rule and the court's sign
	_check(PadelOffice.waits_on("alice") == 2 and PadelOffice.waits_on("bob") == 0, "two waits on alice, none on bob")
	_check(PadelOffice.sign_text("alice") == "🔒 Answer 2 waits to unlock padel", "a locked sign (got %s)" % PadelOffice.sign_text("alice"))
	_check(PadelOffice.sign_text("") == "🎾 Padel · tap the court", "a guest's sign")
	Feed.apply_update({"replace": {"waits": []}})
	_check(PadelOffice.sign_text("alice") == "🎾 Tap the court to challenge", "a clean desk's sign")
	_reset()
	_put(["matches", "rules", "clean_desk"], false)
	_check(PadelOffice.waits_on("alice") == 0 and PadelOffice.sign_text("alice") == "🎾 Tap the court to challenge",
		"an office without the clean-desk rule: waits do not lock")
	_reset()
	_check(PadelOffice.rules().clean_desk == true, "the rule is back")
	# challenges in play, who is busy, who is away
	var cs := PadelOffice.challenges()
	_check(cs.size() == 1 and String(cs[0].id) == "m_demo_bob1", "one challenge in play (a played one is not)")
	_check(PadelOffice.busy("bob") and PadelOffice.busy("alice") and not PadelOffice.busy("carol"), "bob and alice are in a challenge")
	_check(PadelOffice.away("carol") and not PadelOffice.away("bob") and not PadelOffice.away("alice"), "carol is away")
	# the bubbles
	var c := PadelOffice.challenge("m_demo_bob1")
	var b := PadelOffice.bubble(c, "alice")
	_check(b.text == "🎾 Bob challenged you" and String(b.small).begins_with("20 ") and b.kind == "", "alice's bubble (got %s)" % b)
	var seen := PadelOffice.bubble(c, "carol")
	_check(seen.text == "🎾 challenged by Bob" and String(seen.small).ends_with(" each"), "what others see (got %s)" % seen)
	# the ghost clock: 10 min after the challenge, alice has not answered
	_check(PadelOffice.ghost_ok(c) and PadelOffice.bubble(c, "bob").kind == "ghost", "after 3 min the challenger may play the ghost")
	var fresh := c.duplicate()
	fresh["at"] = _iso(Feed.now() - 60.0)
	_check(not PadelOffice.ghost_ok(fresh) and PadelOffice.ghost_left(fresh) > 100.0 and PadelOffice.ghost_left(fresh) <= 120.0,
		"a minute after: two minutes to go (got %.0f s)" % PadelOffice.ghost_left(fresh))
	var to_away := fresh.duplicate()
	to_away["to"] = "carol"
	_check(PadelOffice.ghost_ok(to_away), "against someone away: the ghost match at once")
	var acc := c.duplicate()
	acc["state"] = "accepted"
	var ab := PadelOffice.bubble(acc, "alice")
	_check(ab.kind == "accepted" and ab.text == "🎾 vs Bob · match on" and not PadelOffice.ghost_ok(acc), "an accepted match (got %s)" % ab)
	# the champion
	var ch := PadelOffice.champion()
	_check(String(ch.get("id", "")) == "bob" and float(ch.until) - Feed.now() > 5.5 * 3600.0, "bob is champion for 6 more hours (got %s)" % ch)
	_put(["matches", "champion_until"], _iso(Feed.now() - 10.0))
	_check(PadelOffice.champion().is_empty(), "the title runs out")
	_reset()
	# the TV's lines, newest first
	var lines := PadelOffice.tv_lines()
	_check(lines.size() == 3, "a result, a challenge and a paid debt (got %d)" % lines.size())
	if lines.size() == 3:
		_check(lines[0].icon == "🏆" and lines[0].text == "Bob beat Carol 7–5" and String(lines[0].sub).begins_with("+20 ")
			and String(lines[0].sub).ends_with(" ago"), "the result (got %s)" % lines[0])
		_check(lines[1].icon == "🎾" and lines[1].text == "Bob → Alice" and String(lines[1].sub).contains("ghost match ready"),
			"the challenge (got %s)" % lines[1])
		_check(lines[2].icon == "✅" and lines[2].text == "Carol reviewed Bob's PR"
			and lines[2].sub == "+4 %s · debt paid" % Ui.coin_symbol(), "the paid debt, with its coins (got %s)" % lines[2])
	# an open debt shows with its time left
	var owes: Array = (_base.matches.owes as Array).duplicate(true)
	owes[0]["state"] = "open"
	owes[0]["until"] = _iso(Feed.now() + 3600.0 + 30.0)
	owes[0]["pr"] = {"title": "Cache the lookups"}
	_put(["matches", "owes"], owes)
	var debt: Array = PadelOffice.tv_lines().filter(func(l: Dictionary) -> bool: return l.icon == "📝")
	_check(debt.size() == 1 and debt[0].text == "Carol owes Bob a review"
		and debt[0].sub == "Cache the lookups · 1h left · +4 %s" % Ui.coin_symbol(), "an open debt: the review pays 4 coins (got %s)" % [debt])
	_reset()
	# what the game opens with
	var live := PadelOffice.game_opts(c, "alice", "live")
	_check(live == {"match": "m_demo_bob1", "me": "alice", "vs": "bob", "bet": 20, "mode": "cpu", "live": true, "host": "bob"},
		"live: the challenger's screen hosts (got %s)" % live)
	var ghost := PadelOffice.game_opts(c, "bob", "ghost")
	_check(ghost.vs == "alice" and ghost.get("ghost", false) and not ghost.has("live"), "a ghost match (got %s)" % ghost)
	var ai := PadelOffice.game_opts(c, "alice", "ai")
	_check(not ai.has("live") and not ai.has("ghost") and ai.vs == "bob", "the other's AI")
	# the invite
	_check(String(PadelOffice.invite_for("alice", {}).get("id", "")) == "m_demo_bob1", "alice's invite")
	_check(PadelOffice.invite_for("alice", {"m_demo_bob1": true}).is_empty(), "not after Not now")
	_check(PadelOffice.invite_for("carol", {}).is_empty() and PadelOffice.invite_for("", {}).is_empty(), "nobody else's")


# --- lounge padel (the office's own games between work) ----------------------------------------------------------------

func _lounge() -> void:
	_reset()
	var layout: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://packs/default/office/layout.json"))
	var room := {}
	for r: Dictionary in (layout as Dictionary).get("rooms", []):
		if String(r.get("purpose", "")) == "court":
			room = r
	var c := OfficePadel.court_of(room)
	_check(not c.is_empty() and is_equal_approx(float(c.x), 13.4) and is_equal_approx(float(c.z), 1.4),
		"the court's middle line and net (got %s)" % c)
	_check(c.get("ends") == [-0.7, 3.5], "the players stand on its two spots (got %s)" % [c.get("ends")])
	_check(is_equal_approx(float(c.back[0]), -1.54) and is_equal_approx(float(c.back[1]), 4.34), "the back glass at either end")
	var no_spots := room.duplicate(true)
	no_spots.erase("spots")
	_check(OfficePadel.court_of(no_spots).ends == [1.4 - 2.2, 1.4 + 2.2], "without spots: 2.2 m either side of the net")
	_check(OfficePadel.court_of({}).is_empty(), "no court, no games")
	# the rackets: the best one owned, else the house racket; the odds follow the edge
	var bob := OfficePadel.gear_of("bob")
	var alice := OfficePadel.gear_of("alice")
	_check(String(bob.id) == "rk-carbon" and OfficePadel.owns(bob), "bob plays his carbon racket (got %s)" % bob.id)
	_check(String(alice.id) == "club" and not OfficePadel.owns(alice), "alice owns none: the house racket")
	_check(is_equal_approx(OfficePadel.point_odds(bob, alice), 0.5 + int(bob.edge) / 100.0), "a point: 50 % plus his edge")
	_check(is_equal_approx(OfficePadel.point_odds({"edge": 90}, {"edge": 0}), 0.8)
		and is_equal_approx(OfficePadel.point_odds({"edge": 0}, {"edge": 90}), 0.2), "never past 20-80 %")
	# the lines name the racket (its brand, else its name), the other's, the score
	var l := OfficePadel._line(["{r} vs {o} {s} {k}"], bob, alice, "2–1")
	_check(l == "%s vs the house racket 2–1 %s" % [bob.name, "Power" if int(bob.pow) >= int(bob.ctl) else "Control"], "a line (got %s)" % l)
	var branded := bob.duplicate()
	branded["brand"] = "Acme"
	_check(OfficePadel._line(["My {r}, the {n}; you: {o}"], alice, branded) == "My Club racket, the Club racket; you: Acme",
		"a brand when there is one (got %s)" % OfficePadel._line(["My {r}, the {n}; you: {o}"], alice, branded))


# --- the courtside TV ---------------------------------------------------------------------------------------------------

func _tv() -> void:
	_reset()
	var tv := PadelTv.new()
	add_child(tv)
	await _frames(2)
	var t := tv.text()
	_check(t.begins_with("🎾 PADEL · OFFICE LEAGUE\n👑 Bob · champion"), "the title and the champion (got %s)" % t)
	_check(t.contains("🏆 Bob beat Carol 7–5 · +20") and t.contains("🎾 Bob → Alice") and t.contains("✅ Carol reviewed Bob's PR"),
		"the lines (got %s)" % t)
	var snap: Dictionary = _base.duplicate(true)
	snap.matches.results = []
	snap.matches.challenges = []
	snap.matches.owes = []
	snap.matches.erase("champion")
	Feed.apply_snapshot(snap)
	await _frames(1)
	_check(tv.text() == "🎾 PADEL · OFFICE LEAGUE\nNo matches yet. Tap the court to challenge.", "before the first match (got %s)" % tv.text())
	tv.queue_free()
	_reset()


# --- the challenge panel ------------------------------------------------------------------------------------------------

func _sheet_locked() -> void:
	_reset()
	var hud := FakeHud.new()
	var s: PadelSheet = await _sheet("", hud)
	var lock := _find(s, "Locked") as Button
	_check(lock != null and lock.text.begins_with("🔒 Answer 2 waits to unlock padel"), "locked: two waits")
	_check(_find(s, "Do_accept") != null and _find(s, "Do_decline") != null, "bob's challenge: Accept & play live, Not now")
	var bob := _find(s, "Opp_bob") as Button
	var carol := _find(s, "Opp_carol") as Button
	_check(bob != null and bob.disabled and _text(bob).contains("in a challenge") and _text(bob).contains("Lint"),
		"bob (as Lint) is in a challenge (got %s)" % (_text(bob) if bob else "none"))
	_check(carol != null and not carol.disabled and _text(carol).contains("away") and _text(carol).contains("clean desk"),
		"carol: a clean desk, away (got %s)" % (_text(carol) if carol else "none"))
	_check(_find(s, "Opp_alice") == null and _find(s, "Opp_helpdesk") == null and _find(s, "Opp_alice-reviewer") == null,
		"not alice herself, nor an agent")
	var send := _find(s, "Send") as Button
	_check(send != null and send.disabled and send.text == "Answer 2 waits first", "locked: no challenge (got %s)" % (send.text if send else ""))
	lock.pressed.emit()
	_check(hud.opened.size() == 1 and hud.opened[0][0] == "waits", "the lock opens what is waiting")
	s.queue_free()
	await _frames(1)
	hud.free()


func _sheet_send() -> void:
	_reset()
	Feed.apply_update({"replace": {"waits": []}})
	var hud := FakeHud.new()
	var s: PadelSheet = await _sheet("carol", hud)
	var send := _find(s, "Send") as Button
	_check(send.disabled and send.text == "Send challenge to Carol 🎾", "alice is in bob's challenge: no second one yet")
	# Not now: bob's challenge is declined, and the panel builds again
	(_find(s, "Do_decline") as Button).pressed.emit()
	_check(await _until(func() -> bool: return String(PadelOffice.challenge("m_demo_bob1").get("state", "")) == "declined"), "Not now declines")
	_check(hud.answers.size() == 1 and hud.answers[0].res.get("ok", false) and String(hud.answers[0].ok).begins_with("Not now: Bob hears it"),
		"and says so (got %s)" % [hud.answers])
	await _frames(3)
	send = _find(s, "Send") as Button
	_check(send != null and not send.disabled, "a clean desk and nothing in play: Send")
	_check(_find(s, "Do_accept") == null, "the declined challenge is gone")
	# the bets: within both players' coins (alice 140, carol 112)
	var bets := _bets(s)
	_check(bets.keys() == ["5", "10", "20", "40", "80"] and bets.values().all(func(on: bool) -> bool: return on), "all five bets (got %s)" % bets)
	_put(["scores", "carol", "coins"], 30)
	await _frames(3)
	bets = _bets(s)
	_check(bets["20"] and not bets["40"] and not bets["80"], "carol has 30: up to 20 (got %s)" % bets)
	_check(_text(s).contains("Pot 40 ") and _text(s).contains("Carol has %s" % Ui.coins(30)), "the pot and her coins (got %s)" % _text(s))
	# send
	(_find(s, "Send") as Button).pressed.emit()
	_check(await _until(func() -> bool: return hud.answers.size() == 2), "the challenge goes")
	var mine := PadelOffice.challenges().filter(func(c: Dictionary) -> bool: return c.from == "alice" and c.to == "carol")
	_check(mine.size() == 1 and int(mine[0].stake) == 20 and mine[0].state == "open", "alice → carol, 20 each, open (got %s)" % [mine])
	_check(hud.answers.size() == 2 and hud.answers[1].res.get("ok", false) and String(hud.answers[1].ok).begins_with("Challenge sent to Carol: 20 "),
		"and says so (got %s)" % [hud.answers])
	await _frames(3)
	var row_text := _text(s)
	_check(row_text.contains("You challenged Carol (Beacon)") and row_text.contains("Ghost match unlocks in")
		or row_text.contains("Play Beacon's AI now"), "her own challenge in the panel (got %s)" % row_text)
	s.queue_free()
	await _frames(1)
	hud.free()


func _bets(s: PadelSheet) -> Dictionary:
	var out := {}
	for b: Button in s.find_children("*", "Button", true, false):
		if b.text in ["5", "10", "20", "40", "80"]:
			out[b.text] = not b.disabled
	return out


func _sheet_accept() -> void:
	_reset()
	Feed.apply_update({"replace": {"waits": []}})
	var hud := FakeHud.new()
	var games: Array = []
	hud.padel_requested.connect(func(o: Dictionary) -> void: games.append(o))
	var s: PadelSheet = await _sheet("", hud)
	(_find(s, "Do_accept") as Button).pressed.emit()
	_check(await _until(func() -> bool: return games.size() == 1), "Accept & play live opens the game")
	_check(String(PadelOffice.challenge("m_demo_bob1").get("state", "")) == "accepted", "the challenge is accepted")
	_check(games.size() == 1 and games[0] == {"match": "m_demo_bob1", "me": "alice", "vs": "bob", "bet": 20, "mode": "cpu", "live": true, "host": "bob"},
		"live against bob, his screen hosts (got %s)" % [games])
	_check(s.is_closing(), "the panel closes")
	await _frames(20)
	if is_instance_valid(s):
		s.queue_free()
	await _frames(1)
	hud.free()
	_reset()
