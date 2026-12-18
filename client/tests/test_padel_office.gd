extends Node
## Checks padel in the office on the demo feed: the rules and the clean-desk rule, the court's sign, the bubbles over
## the challenged, the ghost clock, the champion, the courtside TV's lines and its board, the invite and what the game
## opens with; then the challenge panel: its lock (which opens the waits), the viewer's own challenge (Accept & play
## live, Not now), the opponents and their states, the bets within both players' coins, a challenge sent through the
## demo office, and an accept that opens the live game with the challenger's screen hosting. In the padel club: two
## people without coins play a friendly game, and the computer is there for someone alone, who can invite friends from
## here too; the only person who can be challenged is chosen when the panel opens; the viewer's last result; on a phone
## held sideways the panel's buttons leave the list half of the screen; the line at the panel's top says only what
## counts now (whom to answer first, else the pot and the coffee of a bet), where the office's says its whole rule. And
## lounge padel's court lines, rackets, odds and lines.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_office.tscn

var _failed := 0
var _checks := 0
var _base: Dictionary


## A HUD that only remembers what the panel asked of it.
class FakeHud extends Hud:
	var answers: Array = []
	var opened: Array = []
	var hosted := false   ## a world at a hub: its people can invite friends
	var invited := 0

	func invites() -> bool:
		return hosted

	func invite_friends() -> void:
		invited += 1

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
	await _ghost_words()
	_sign_off_parts()
	await _club_friendly()
	await _club_sideways()
	await _club_alone()
	await _club_of_two()
	await _club_rule()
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


## A name as the app puts it into a sentence: isolated (WorldWords.name_in).
func _in(name: String) -> String:
	return WorldWords.name_in(name)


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
	# a match that waits for the viewer comes before a new challenge, on either side of it; nobody else reads of it
	Feed.apply_update({"replace": {"waits": []}})
	var m: Dictionary = PadelOffice.matches().duplicate(true)
	(m["challenges"] as Array).filter(func(x: Dictionary) -> bool: return x.id == "m_demo_bob1")[0]["state"] = "accepted"
	Feed.apply_update({"replace": {"matches": m}})
	_check(PadelOffice.sign_text("alice") == "🎾 Your match vs %s is on · tap to play" % _in("Bob")
		and PadelOffice.sign_text("bob") == "🎾 Your match vs %s is on · tap to play" % _in("Alice")
		and PadelOffice.sign_text("carol") == "🎾 Tap the court to challenge", "an accepted match: both players' signs say so (%s, %s, %s)"
		% [PadelOffice.sign_text("alice"), PadelOffice.sign_text("bob"), PadelOffice.sign_text("carol")])
	_reset()
	_check(PadelOffice.sign_text("bob") == "👻 Your ghost match vs %s is ready · tap to play" % _in("Patch"),
		"a challenge nobody answered: its ghost match, for who sent it (got %s)" % PadelOffice.sign_text("bob"))
	# challenges in play, who is busy, who is away
	var cs := PadelOffice.challenges()
	_check(cs.size() == 1 and String(cs[0].id) == "m_demo_bob1", "one challenge in play (a played one is not)")
	_check(PadelOffice.busy("bob") and PadelOffice.busy("alice") and not PadelOffice.busy("carol"), "bob and alice are in a challenge")
	_check(PadelOffice.away("carol") and not PadelOffice.away("bob") and not PadelOffice.away("alice"), "carol is away")
	# the bubbles
	var c := PadelOffice.challenge("m_demo_bob1")
	var b := PadelOffice.bubble(c, "alice")
	_check(b.text == "🎾 %s challenged you" % _in("Bob") and String(b.small).begins_with("20 ") and b.kind == "", "alice's bubble (got %s)" % b)
	var seen := PadelOffice.bubble(c, "carol")
	_check(seen.text == "🎾 challenged by %s" % _in("Bob") and String(seen.small).ends_with(" each"), "what others see (got %s)" % seen)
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
	_check(ab.kind == "accepted" and ab.text == "🎾 vs %s · match on" % _in("Bob") and not PadelOffice.ghost_ok(acc), "an accepted match (got %s)" % ab)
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
		_check(lines[0].icon == "🏆" and lines[0].text == "%s beat %s 7–5" % [_in("Bob"), _in("Carol")] and String(lines[0].sub).begins_with("+20 ")
			and String(lines[0].sub).ends_with(" ago"), "the result (got %s)" % lines[0])
		_check(lines[1].icon == "🎾" and lines[1].text == "%s → %s" % [_in("Bob"), _in("Alice")] and String(lines[1].sub).contains("ghost match ready"),
			"the challenge (got %s)" % lines[1])
		_check(lines[2].icon == "✅" and lines[2].text == "%s reviewed %s's PR" % [_in("Carol"), _in("Bob")]
			and lines[2].sub == "+4 %s · debt paid" % Ui.coin_symbol(), "the paid debt, with its coins (got %s)" % lines[2])
	# an open debt shows with its time left
	var owes: Array = (_base.matches.owes as Array).duplicate(true)
	owes[0]["state"] = "open"
	owes[0]["until"] = _iso(Feed.now() + 3600.0 + 30.0)
	owes[0]["pr"] = {"title": "Cache the lookups"}
	_put(["matches", "owes"], owes)
	var debt: Array = PadelOffice.tv_lines().filter(func(l: Dictionary) -> bool: return l.icon == "📝")
	_check(debt.size() == 1 and debt[0].text == "%s owes %s a review" % [_in("Carol"), _in("Bob")]
		and debt[0].sub == "%s · 1h left · +4 %s" % [_in("Cache the lookups"), Ui.coin_symbol()], "an open debt: the review pays 4 coins (got %s)" % [debt])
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
	_check(l == "%s vs the house racket 2–1 %s" % [_in(String(bob.name)), "Power" if int(bob.pow) >= int(bob.ctl) else "Control"], "a line (got %s)" % l)
	var branded := bob.duplicate()
	branded["brand"] = "Acme"
	_check(OfficePadel._line(["My {r}, the {n}; you: {o}"], alice, branded) == "My %s, the %s; you: %s" % [_in("Club racket"), _in("Club racket"), _in("Acme")],
		"a brand when there is one (got %s)" % OfficePadel._line(["My {r}, the {n}; you: {o}"], alice, branded))


# --- the courtside TV ---------------------------------------------------------------------------------------------------

func _tv() -> void:
	_reset()
	var tv := PadelTv.new()
	add_child(tv)
	await _frames(2)
	var t := tv.text()
	_check(t.begins_with("🎾 PADEL · OFFICE LEAGUE\n👑 %s · champion" % _in("Bob")), "the title and the champion (got %s)" % t)
	_check(t.contains("🏆 %s beat %s 7–5 · +20" % [_in("Bob"), _in("Carol")]) and t.contains("🎾 %s → %s" % [_in("Bob"), _in("Alice")])
		and t.contains("✅ %s reviewed %s's PR" % [_in("Carol"), _in("Bob")]),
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
	var rule := _find(s, "Rule") as Label
	_check(rule != null and rule.is_visible_in_tree() and rule.text.begins_with("Clean-desk rule: you can challenge, and be challenged, only while "
		+ "nobody is waiting on you. Winner takes the pot. The loser owes one review of the winner's PR within 2h (+4 "),
		"the office's panel says its whole rule, as before (got %s)" % (rule.text if rule != null else "no line"))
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
	_check(send.disabled and send.text == "Send challenge to %s 🎾" % _in("Carol"), "alice is in bob's challenge: no second one yet")
	# Not now: bob's challenge is declined, and the panel builds again
	(_find(s, "Do_decline") as Button).pressed.emit()
	_check(await _until(func() -> bool: return String(PadelOffice.challenge("m_demo_bob1").get("state", "")) == "declined"), "Not now declines")
	_check(hud.answers.size() == 1 and hud.answers[0].res.get("ok", false) and String(hud.answers[0].ok).begins_with("Not now: %s hears it" % _in("Bob")),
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
	_check(_text(s).contains("Pot 40 ") and _text(s).contains("%s has %s" % [_in("Carol"), Ui.coins(30)]), "the pot and her coins (got %s)" % _text(s))
	# send
	(_find(s, "Send") as Button).pressed.emit()
	_check(await _until(func() -> bool: return hud.answers.size() == 2), "the challenge goes")
	var mine := PadelOffice.challenges().filter(func(c: Dictionary) -> bool: return c.from == "alice" and c.to == "carol")
	_check(mine.size() == 1 and int(mine[0].stake) == 20 and mine[0].state == "open", "alice → carol, 20 each, open (got %s)" % [mine])
	_check(hud.answers.size() == 2 and hud.answers[1].res.get("ok", false) and String(hud.answers[1].ok).begins_with("Challenge sent to %s: 20 " % _in("Carol")),
		"and says so (got %s)" % [hud.answers])
	await _frames(3)
	var row_text := _text(s)
	_check(row_text.contains("You challenged %s (%s)" % [_in("Carol"), _in("Beacon")]) and row_text.contains("No answer from %s in " % _in("Carol"))
		or row_text.contains("Play %s's AI now" % _in("Beacon")), "her own challenge in the panel (got %s)" % row_text)
	s.queue_free()
	await _frames(1)
	hud.free()


## The challenger's own challenge while it waits for an answer: in how many minutes the computer may play instead, as
## the other's card says them (the server's clock may be a moment ahead of this device's), and what a ghost match is.
func _ghost_words() -> void:
	_reset()
	Feed.apply_update({"replace": {"waits": []}})
	var c := {"id": "c_wait", "from": "alice", "to": "bob", "stake": 20, "state": "open", "at": _iso(Feed.now() + 2.0)}
	_check(PadelSheet.ghost_minutes(c) == 3, "sent just now, by a server's clock a moment ahead: 3 min, as the other's card says (got %d)"
		% PadelSheet.ghost_minutes(c))
	c["at"] = _iso(Feed.now() - 61.0)
	_check(PadelSheet.ghost_minutes(c) == 2, "a minute later: 2 min (got %d)" % PadelSheet.ghost_minutes(c))
	c["at"] = _iso(Feed.now() - 175.0)
	_check(PadelSheet.ghost_minutes(c) == 1, "seconds before: 1 min, never 0 (got %d)" % PadelSheet.ghost_minutes(c))
	c["at"] = _iso(Feed.now() - 5.0)
	var m: Dictionary = PadelOffice.matches().duplicate(true)
	m["challenges"] = [c]
	Feed.apply_update({"replace": {"matches": m}})
	var hud := FakeHud.new()
	var s: PadelSheet = await _sheet("", hud)
	var want := "No answer from %s in 3 min? Then you can play %s's AI in a ghost match: the result counts." % [_in("Bob"), _in("Lint")]
	_check(_text(s).contains(want), "the office: what a ghost match is, and when (got %s)" % _text(s))
	s.queue_free()
	await _frames(1)
	_club({"alice": 50, "bob": 50})
	m = PadelOffice.matches().duplicate(true)
	m["challenges"] = [c]
	Feed.apply_update({"replace": {"matches": m}})
	s = await _sheet("", hud)
	want = "No answer from %s in 3 min? Then you can play %s's ghost: the computer plays for %s, and the result counts." % [_in("Bob"),
		_in("Bob"), _in("Bob")]
	_check(_text(s).contains(want), "a club: the same in its words (got %s)" % _text(s))
	s.queue_free()
	await _frames(1)
	hud.free()
	_reset()


## The court's sign keeps off what it would lie on (PadelOffice.off_parts): right over it, then over the next one.
func _sign_off_parts() -> void:
	var size := Vector2(200, 30)
	var bar := Rect2(8, 840, 396, 67)
	var news := Rect2(8, 770, 396, 62)
	_check(PadelOffice.off_parts(Vector2(100, 500), size, [bar, news]) == Vector2(100, 500), "away from them: the sign stays")
	var at := PadelOffice.off_parts(Vector2(100, 850), size, [bar, news])
	_check(at == Vector2(100, 770.0 - PadelOffice.SIGN_GAP - 30.0), "behind the bar: over the bar, then over the news (got %s)" % at)
	_check(PadelOffice.off_parts(Vector2(100, 850), size, [bar, news], 800.0) == Vector2(100, 800), "never higher than the top it has")
	_check(PadelOffice.off_parts(Vector2(100, 850), size, []) == Vector2(100, 850), "nothing to keep off: where it was")


## The padel club's demo with nobody in a challenge, and these people's coins.
func _club(coins: Dictionary) -> void:
	_check(Feed.load_file("res://demo/padel_feed.json") == OK, "the padel club's demo feed loads")
	OfficeActions.local = true
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["matches"]["challenges"] = []
	for p: String in coins:
		snap["scores"][p]["coins"] = coins[p]
	Feed.apply_snapshot(snap)


## Two people without a coin: the panel offers a friendly game, the challenge goes, and its result pays, owes and
## crowns nobody.
func _club_friendly() -> void:
	_club({"alice": 0, "carol": 0})
	var hud := FakeHud.new()
	var s: PadelSheet = await _sheet("carol", hud)
	var send := _find(s, "Send") as Button
	_check(s.bet == 0 and _find(s, "Bet_0") is Button and (_find(s, "Bet_0") as Button).text == "Friendly" and not (_find(s, "Bet_0") as Button).disabled,
		"a friendly game is the choice of two people without coins (bet %d)" % s.bet)
	_check(not _bets(s).values().has(true), "no bet of coins is open to them (got %s)" % _bets(s))
	_check(send != null and not send.disabled and send.text == "Send challenge to %s 🎾" % _in("Carol"), "and the challenge can go")
	_check((_find(s, "BetSays") as Label).text == "A friendly game: nobody pays. Bets start at %s: your activity earns coins." % Ui.coins(5),
		"the panel says what it is, and how coins come (got %s)" % (_find(s, "BetSays") as Label).text)
	var computer := _find(s, "Computer") as Button
	_check(computer != null and computer.is_visible_in_tree(), "the computer is a button of its own")
	send.pressed.emit()
	_check(await _until(func() -> bool: return hud.answers.size() == 1), "it goes")
	var mine := PadelOffice.challenges()
	_check(mine.size() == 1 and mine[0].from == "alice" and mine[0].to == "carol" and int(mine[0].stake) == 0, "alice → carol, no bet (got %s)" % [mine])
	_check(String(hud.answers[0].get("ok", "")) == "Challenge sent to %s: a friendly game." % _in("Carol"), "and says so (got %s)" % [hud.answers])
	await _frames(3)
	_check(_text(s).contains("You challenged %s · a friendly game · " % _in("Carol")), "her challenge in the panel (got %s)" % _text(s))
	_check(PadelOffice.bubble(mine[0], "bob").small == "a friendly game" and PadelOffice.bubble(mine[0], "carol").small == "a friendly game",
		"the mark over Carol says it too")
	_check(PadelOffice.game_opts(mine[0], "alice", "live").bet == 0, "and the game has no bet")
	s.queue_free()
	# Carol accepts and wins: a result, and nothing else
	var m: Dictionary = PadelOffice.matches().duplicate(true)
	(m.challenges as Array)[0]["state"] = "accepted"
	Feed.apply_update({"replace": {"matches": m}})
	var crown := String(m.get("champion", ""))
	var owes := (m.get("owes", []) as Array).size()
	var r: Dictionary = await OfficeActions.send("match_result", {"match": mine[0].id, "winner": "carol", "score": "7–4", "mode": "live"})
	m = PadelOffice.matches()
	var res: Dictionary = (m.results as Array)[0]
	_check(r.ok and res.winner == "carol" and int(res.stake) == 0 and int(res.pot) == 0, "the result stands (got %s)" % res)
	_check(int(Feed.score("alice").coins) == 0 and int(Feed.score("carol").coins) == 0 and crown == "bob" and m.champion == crown
		and (m.owes as Array).size() == owes, "no coins, no debt, and Bob keeps his crown")
	var line: Dictionary = PadelOffice.tv_lines()[0]
	_check(String(line.sub).begins_with("a friendly game · "), "the TV names no coins for it (got %s)" % line)
	# with coins, a bet is there as before; one whose friend has too few says why
	_club({"alice": 50, "carol": 3})
	s = await _sheet("bob", hud)
	_check(s.bet == 20 and _bets(s)["40"] and not _bets(s)["80"] and _find(s, "Bet_0") != null, "with coins: 20 is chosen, and friendly is there (bet %d)" % s.bet)
	(_find(s, "Opp_carol") as Button).pressed.emit()
	await _frames(2)
	_check(s.bet == 0 and (_find(s, "BetSays") as Label).text == "A friendly game: nobody pays. %s has %s, too few for a bet." % [_in("Carol"), Ui.coins(3)],
		"Carol has 3: friendly, and why (got %s)" % (_find(s, "BetSays") as Label).text)
	s.queue_free()
	# a club whose catalogue has no friendly games says that a game cannot start
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	(snap["matches"]["rules"] as Dictionary).erase("friendly")
	Feed.apply_snapshot(snap)
	s = await _sheet("carol", hud)
	_check((_find(s, "Send") as Button).disabled and _text(_find(s, "Opp_carol")).contains("too few coins for a bet")
		and _text(_find(s, "Opp_bob")).contains("free to play"), "without friendly games: Carol cannot play, Bob can (got %s)" % _text(_find(s, "Opp_carol")))
	s.queue_free()
	await _frames(1)
	hud.free()


## On a phone held sideways the two big buttons stand beside each other and leave the list half of the screen; upright,
## and once the phone turns, one is under the other.
func _club_sideways() -> void:
	_club({"alice": 50, "carol": 50})
	var hud := FakeHud.new()
	var vp := SubViewport.new()
	vp.size = Vector2i(780, 360)
	add_child(vp)
	Layout.force(true, true)
	var s := PadelSheet.new()
	s.hud = hud
	s.setup("carol")
	vp.add_child(s)
	await _frames(6)
	var at := func(what: String) -> Rect2: return (_find(s, what) as Control).get_global_rect()
	var screen := Rect2(Vector2.ZERO, Vector2(780, 360))
	_check(at.call("Send").position.y == at.call("Computer").position.y and at.call("Send").end.x <= at.call("Computer").position.x
		and screen.encloses(at.call("Send")) and screen.encloses(at.call("Computer")) and screen.encloses(at.call("Practice")),
		"a phone held sideways: Send and the computer beside each other (%s, %s, %s)" % [at.call("Send"), at.call("Computer"), at.call("Practice")])
	_check(s._scroll.size.y >= 180.0, "and the list has half of the screen (%.0f points)" % s._scroll.size.y)
	vp.size = Vector2i(390, 844)
	Layout.force(true, false)
	await _frames(6)
	_check(at.call("Send").position.x == at.call("Computer").position.x and at.call("Send").end.y <= at.call("Computer").position.y,
		"the phone turns: one under the other (%s, %s)" % [at.call("Send"), at.call("Computer")])
	# a small phone and a long name: the two buttons of an accepted challenge go on two lines, and nothing scrolls sideways
	vp.size = Vector2i(360, 780)
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	for p: Dictionary in snap["people"]:
		if p.id == "bob":
			p["name"] = "Maximiliana Long"
	snap["matches"]["challenges"] = [{"id": "c1", "from": "bob", "to": "alice", "stake": 0, "state": "accepted", "at": _iso(Feed.now() - 60.0)}]
	Feed.apply_snapshot(snap)
	await _frames(6)
	_check(at.call("Do_live").end.y <= at.call("Do_ai").position.y and s.body.size.x <= s._scroll.size.x and s.frame.size.x <= 360.0,
		"a small phone, a long name: both buttons in sight, one under the other (%s, %s; %.0f of %.0f points wide)" % [at.call("Do_live"),
		at.call("Do_ai"), s.body.size.x, s._scroll.size.x])
	Layout.force(false)
	vp.queue_free()
	await _frames(1)
	hud.free()


## Alone in a new club: no bets and no grey button; the computer is the game to play.
func _club_alone() -> void:
	_club({"alice": 0})
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["people"] = (snap["people"] as Array).filter(func(p: Dictionary) -> bool: return p.id == "alice")
	Feed.apply_snapshot(snap)
	var hud := FakeHud.new()
	var games: Array = []
	hud.padel_requested.connect(func(o: Dictionary) -> void: games.append(o))
	var s: PadelSheet = await _sheet("", hud)
	_check(not (_find(s, "Send") as Button).is_visible_in_tree() and _bets(s).is_empty() and _text(s).contains("Nobody else is here yet"),
		"alone: nothing grey to press (got %s)" % _text(s))
	_check(_find(s, "Invite") == null, "and no link in a club that no hub hosts")
	(_find(s, "Computer") as Button).pressed.emit()
	_check(games == [{"mode": "cpu"}], "the computer plays (got %s)" % [games])
	if is_instance_valid(s):
		s.queue_free()
	await _frames(1)
	# friends come by the hub's link, where there is a hub
	hud.hosted = true
	s = await _sheet("", hud)
	var invite := _find(s, "Invite") as Button
	_check(invite != null and invite.is_visible_in_tree() and invite.text == "💌  Invite friends", "a hosted club: somebody alone can invite friends from here")
	invite.pressed.emit()
	_check(hud.invited == 1, "as from the menu")
	s.queue_free()
	await _frames(1)
	hud.free()
	_reset()


## The only one to challenge is chosen when the panel opens; among more, the viewer chooses. And the viewer's last
## result, from either side of it.
func _club_of_two() -> void:
	_club({"alice": 50, "bob": 50, "carol": 50})
	_check(PadelOffice.sign_text("alice") == "🎾 Tap the court to play", "a club's sign says what is true for somebody alone too")
	var hud := FakeHud.new()
	hud.hosted = true
	var s: PadelSheet = await _sheet("", hud)
	_check(PadelSheet.opponents("alice").size() > 1 and s.pick.is_empty() and (_find(s, "Send") as Button).disabled and _find(s, "Invite") == null,
		"more than one: the viewer chooses (%s)" % [PadelSheet.opponents("alice")])
	s.queue_free()
	await _frames(1)
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["people"] = (snap["people"] as Array).filter(func(p: Dictionary) -> bool: return p.id in ["alice", "bob"])
	Feed.apply_snapshot(snap)
	s = await _sheet("", hud)
	var send := _find(s, "Send") as Button
	_check(s.pick == "bob" and not send.disabled and send.text == "Send challenge to %s 🎾" % _in("Bob"), "only Bob: he is chosen (%s)" % send.text)
	send.pressed.emit()
	_check(await _until(func() -> bool: return hud.answers.size() == 1), "it goes")
	await _frames(3)
	_check(s.pick.is_empty() and s._sent and (_find(s, "Send") as Button).disabled, "and nobody is chosen after it")
	s.queue_free()
	await _frames(1)
	# Bob has a match with somebody else: nobody is chosen for the viewer
	var m: Dictionary = PadelOffice.matches().duplicate(true)
	m["challenges"] = [{"id": "c9", "from": "carol", "to": "bob", "stake": 0, "state": "accepted", "at": _iso(Feed.now() - 60.0)}]
	m["results"] = [{"id": "r2", "at": _iso(Feed.now() - 300.0), "winner": "carol", "loser": "bob", "score": "7–2", "live": true, "stake": 0, "pot": 0},
		{"id": "r1", "at": _iso(Feed.now() - 3700.0), "winner": "alice", "loser": "bob", "score": "7–5", "live": true, "stake": 0, "pot": 0}]
	Feed.apply_update({"replace": {"matches": m}})
	s = await _sheet("", hud)
	_check(s.pick.is_empty(), "he is in a match: nobody is chosen")
	_check((_find(s, "LastResult") as Label).text == "Your last match: you beat %s 7–5 · 1h ago" % _in("Bob"),
		"her last result, not the club's (%s)" % (_find(s, "LastResult") as Label).text)
	_check(PadelSheet.last_result("bob").begins_with("Your last match: %s beat you 7–2 · 5 min ago" % _in(PadelOffice.who("carol")))
		and PadelSheet.last_result("erin").is_empty() and PadelSheet.last_result("").is_empty(), "the loser's line, and none without a match (%s)" % PadelSheet.last_result("bob"))
	s.queue_free()
	await _frames(1)
	hud.free()
	_reset()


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


## The line at the top of a club's panel says only what counts now: with a bet, what the winner and the loser get; with
## none (a friendly game), or for somebody alone, nothing; while somebody waits on the viewer, whom to answer first (each
## asker once, by first name), as Send is locked then. A club without the clean-desk rule locks nothing. The office's
## line is its whole rule (_sheet_locked).
func _club_rule() -> void:
	_club({"alice": 50, "bob": 77, "carol": 94})
	var hud := FakeHud.new()
	var s: PadelSheet = await _sheet("bob", hud)
	var pot := "Winner takes the pot, and the loser buys the winner a coffee ☕"
	_check(s.bet == 20 and _rule_line(s) == pot, "a club's panel with a bet: the winner takes the pot, the loser buys the coffee (got %s)" % _rule_line(s))
	(_find(s, "Bet_0") as Button).pressed.emit()
	await _frames(2)
	_check(s.bet == 0 and _rule_line(s).is_empty(), "a friendly game: no pot, and no line (got %s)" % _rule_line(s))
	s.queue_free()
	await _frames(1)
	for case: Array in [[["carol"], _in("Carol")], [["bob", "carol", "bob"], "%s and %s" % [_in("Bob"), _in("Carol")]],
			[["bob", "carol", "drew", "eli"], "%s, %s and 2 more" % [_in("Bob"), _in("Carol")]], [[""], "what is waiting on you"]]:
		_put(["waits"], _waits_on_alice(case[0]))
		s = await _sheet("bob", hud)
		var send := _find(s, "Send") as Button
		_check(_rule_line(s) == "Answer %s first, then you can play." % case[1] and send != null and send.disabled,
			"waits on Alice from %s: whom she answers first, and Send is locked (got %s)" % [case[0], _rule_line(s)])
		s.queue_free()
		await _frames(1)
	# without the clean-desk rule a wait locks nothing: the line is the bet's
	_put(["matches", "rules", "clean_desk"], false)
	s = await _sheet("bob", hud)
	_check(_rule_line(s) == pot and not (_find(s, "Send") as Button).disabled, "a club without the clean-desk rule: a wait locks nothing (got %s)" % _rule_line(s))
	s.queue_free()
	await _frames(1)
	# somebody alone plays the computer: nothing to say
	_club({"alice": 50})
	_put(["people"], (Feed.snapshot["people"] as Array).filter(func(p: Dictionary) -> bool: return p.id == "alice"))
	s = await _sheet("", hud)
	_check(_rule_line(s).is_empty(), "alone: no line (got %s)" % _rule_line(s))
	s.queue_free()
	await _frames(1)
	hud.free()
	_reset()


## The line at the top of the panel: "" where it is hidden, "<none>" where the panel has none.
func _rule_line(s: PadelSheet) -> String:
	var l := _find(s, "Rule") as Label
	if l == null:
		return "<none>"
	return l.text if l.is_visible_in_tree() else ""


## Open waits on Alice, one from each of `froms` ("" for one that names nobody).
func _waits_on_alice(froms: Array) -> Array:
	var out := []
	for i in froms.size():
		out.append({"id": "w-rule-%d" % i, "from": froms[i], "to": ["alice"], "since": _iso(Feed.now() - 600.0), "kind": "review",
			"text": "Can you look at this?"})
	return out
