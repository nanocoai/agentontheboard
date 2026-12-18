extends Node
## Checks the director's office flags, event lines and scheduled scenes (taken from the public repository's PR #4)
## on a whole office, headless and in real time, on a feed of its own (eight people, every floor shown):
## - an office without the new fields reacts to approved, ask, reply, post, task_created, doc_posted and a meeting
##   exactly as before, timings included (a high five at the desk for 2.2 s, an ask's 3.2 s talk, the meeting's six
##   lines 1.7 s apart with talk turns of 1.4 s);
## - office.features.event_scenes on, or an event's own scene or speech, plays the new staging (a walk to the
##   target's desk, a visit, the whiteboard, the event's lines);
## - a redacted event says none of its speech (and its speech stages nothing), a redacted beat none of its lines and
##   not its topic, while a beat the viewer may read says its lines;
## - a beat whose target is asleep waits, and after 20 s is dropped without playing;
## - ambient_banter off quiets the canned lines: an event says its own text, an idle trip and a wake-up nothing;
## - idle_trips off holds the office's life and a smack for show that is due; back on, a waiter who works does not
##   swing it, and once they are around they do;
## - what a server may get wrong: a beat's lines and topic with new lines, tabs or separators show on one line (the
##   meeting room's screen, the lines said); a beat whose play_at is not a time is dropped at the first look, with one
##   warning and no error from the engine (before: kept, and an error at each look; a play_at that is a number stopped
##   every beat, with a script error at each look); a beat whose id has spaces at its ends plays once; a beat that
##   waits and that a live replace leaves out stops waiting (before: its id stayed); a beat first seen 25 s late waits
##   its full 20 s (before: skipped at 30 s after its time); someone asleep says none of an ask's lines (before: the
##   second);
## - an event's Hebrew line with a right-to-left mark is said, and shows in its bubble on screen, with its mark; a
##   line with a right-to-left override is said and shown without it.
## The default meeting (erin and frank, upstairs) runs beside the other scenes, which leave those two alone.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_director_scenes.tscn

const T0 := "2030-01-07T10:00:00Z"
const CASTS := ["default:bot-mint", "default:bot-blue", "default:bot-gold", "default:bot-violet"]
## Each person's desk: erin and frank meet upstairs; hank sits by the whiteboard; gus is away (asleep).
const SEATS := {"alice": "desk_05", "bob": "desk_01", "carol": "desk_06", "dave": "desk_02", "erin": "desk_04",
	"frank": "desk_07", "hank": "desk_03", "gus": "desk_00"}
## The people of the scenes beside the meeting.
const CREW := ["alice", "bob", "carol", "dave", "hank"]
const ZZZ := "Zzz…"
## "I merged the PR!": a Hebrew line with a Latin word, and a right-to-left mark that keeps the "!" at the line's end
const HEBREW := "מיזגתי את ה-PR\u200f!"
const LogCount := preload("res://tests/log_count.gd")

var _checks := 0
var _failed := 0
var _office: Office
var _d: OfficeDirector
var _said: Array = []           ## [office time, person id, text, seconds, its bubble's text] for every line said
var _acts: Array = []           ## [office time, person id, act, seconds, where] for every act started
var _last_act: Dictionary = {}  ## person id -> [act, its clock] last frame
var _near: Dictionary = {}      ## person id -> {at: Vector3, min: float, max: float}: how near a point they came
var _log: Array = []            ## [office time, person id, "walk" | "stop" | "busy" | "free"] as they change
var _was: Dictionary = {}       ## person id -> [walking, busy] last frame
var _meeting_done := false
var _ev_n := 0


func _ready() -> void:
	Bench.args["no-demo"] = true    # no replay of the feed's events: only the events this test sends
	Bench.args["no-trips"] = true   # no office life and no smacks for show (the director's own test switch)
	Bench.args["no-intro"] = true   # people start at their desks
	OfficeActions.local = true
	_check(Feed.apply_snapshot(_feed()) == OK, "the test feed loads")
	_office = WorldTheme.instantiate(Feed.office())
	var ready := [false]
	_office.people_ready.connect(func() -> void: ready[0] = true)
	add_child(_office)
	_check(await _until(func() -> bool: return ready[0], 120.0), "the office loads with its people")
	_d = _office.director
	_check(_d != null and _office.characters.size() == SEATS.size(), "eight people in the office (got %d)" % _office.characters.size())
	if _d == null or _office.characters.size() != SEATS.size():
		_end()
		return
	_d._meet_at = 1e9   # no meeting of its own: _default_meeting starts one
	for id: String in _office.characters:
		var c: OfficeCharacter = _office.characters[id]
		# the office shows the line first (its handler came first): the bubble's text is the one on screen
		c.said.connect(func(text: String, secs: float) -> void: _said.append([_d._t, id, text, secs, _bubble(id)]))
	_check(await _until(_settled, 30.0), "everyone is settled at their desk%s" % _unsettled())
	_check(_office.characters["gus"].asleep and not _office.characters["alice"].asleep, "gus is asleep, the others awake")
	_default_meeting()   # beside the scenes below
	await _default_office()
	await _staged()
	await _privacy()
	await _one_line()
	await _marks()
	await _asleep_beat()
	await _beat_limits()
	await _asleep_visit()
	await _quiet()
	_check(await _until(func() -> bool: return _meeting_done, 60.0), "the meeting's checks end")
	await _still()
	_end()


func _end() -> void:
	print("test_director_scenes: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


# --- an office without the new fields: exactly as before ---------------------------------------------------------------

func _default_office() -> void:
	await _frames(1)   # its start comes after what came before
	for id: String in CREW:
		_watch(id, _home(id))
	var t0 := _d._t
	_send({"kind": "approved", "actor": "alice", "targets": ["bob"], "score": {"person": "alice", "xp": 4, "coins": 4}})
	_send({"kind": "ask", "actor": "carol", "targets": ["dave"]})
	_send({"kind": "reply", "actor": "hank", "targets": ["bob"], "text": "Replied on the thread"})
	_send({"kind": "post", "actor": "bob", "targets": ["hank"], "text": "Posted an update"})
	_send({"kind": "task_created", "actor": "dave", "targets": ["alice"], "text": "Created a task"})
	var alice: OfficeCharacter = _office.characters["alice"]
	_check(alice.act == "five" and is_equal_approx(alice._act_dur, 1.2) and _busy("alice"),
		"approved: a high five of 1.2 s at once (got %s %.2f)" % [alice.act, alice._act_dur])
	for id: String in ["hank", "bob", "dave"]:
		_check(not _busy(id) and (_office.characters[id] as OfficeCharacter).act.is_empty(),
			"reply, post and task_created: %s does nothing" % id)
	await _until(func() -> bool: return _first("alice", "free", t0) >= 0.0, 8.0)
	var done := _first("alice", "free", t0)
	_check(done - t0 >= 2.15 and done - t0 <= 2.9, "approved: she is free again after 2.2 s (got %.2f s)" % (done - t0))
	_check(float(_near["alice"]["max"]) < 0.3, "approved: at her own desk, no walk (%.2f m away at most)" % _near["alice"]["max"])
	_check(_lines("alice", t0).is_empty(), "approved: no line said")
	# doc_posted: a plain reward at the desk (a cheer of 1.3 s), free after 1.8 s; no walk to the whiteboard
	var t1 := _send({"kind": "doc_posted", "actor": "alice", "text": "Posted the plan", "score": {"person": "alice", "coins": 3}})
	_check(alice.act == "cheer" and is_equal_approx(alice._act_dur, 1.3), "doc_posted: a cheer of 1.3 s (got %s %.2f)" % [alice.act, alice._act_dur])
	await _until(func() -> bool: return _first("alice", "free", t1) >= 0.0, 8.0)
	done = _first("alice", "free", t1)
	_check(done - t1 >= 1.75 and done - t1 <= 2.5, "doc_posted: free again after 1.8 s (got %.2f s)" % (done - t1))
	_check(float(_near["alice"]["max"]) < 0.3, "doc_posted: no walk to the whiteboard")
	# ask: carol walks over to dave, talks 3.2 s there, walks back; she says nothing
	_check(await _until(func() -> bool: return _talk_started("carol", t0), 20.0), "ask: carol reaches dave and talks")
	var talk := _talk("carol", t0)
	_check(is_equal_approx(float(talk[3]), 3.2), "ask: the talk lasts 3.2 s (got %.2f)" % talk[3])
	_check(_flat(talk[4], _home("dave")) < 1.3, "ask: she talks next to dave (%.2f m)" % _flat(talk[4], _home("dave")))
	_check(await _until(func() -> bool: return _first("carol", "walk", float(talk[0])) >= 0.0, 8.0), "ask: then she walks back")
	var left := _first("carol", "walk", float(talk[0])) - float(talk[0])
	_check(left >= 3.15 and left <= 3.9, "ask: she leaves dave after 3.2 s (got %.2f s)" % left)
	_check(await _until(func() -> bool: return not _busy("carol"), 20.0) and _flat(_pos("carol"), _home("carol")) < 0.3,
		"ask: back at her desk")
	_check(_lines("carol", t0).is_empty() and _lines("dave", t0).is_empty(), "ask: no line said")
	for id: String in ["bob", "hank", "dave"]:
		_check(float(_near[id]["max"]) < 0.3 and _acts_of(id, t0).is_empty() and _lines(id, t0).is_empty(),
			"approved, reply, post, task_created: %s never moved, acted or spoke" % id)
	_near.clear()


## The meeting upstairs for a wait over a day (erin on frank): the opener, both walk up, six lines 1.7 s apart (the
## first 1.0 s after it goes live), each said 1.6 s with a talk of 1.4 s, erin first; then both walk back.
func _default_meeting() -> void:
	var t0 := _d._t
	_d._meet_at = 0.0
	_check(await _until(func() -> bool: return not _d._meet.is_empty(), 5.0), "a meeting starts for the old wait")
	_d._meet_at = 1e9   # and no other later on
	var m := _d.meeting_now()
	_check(m.get("a") == "erin" and m.get("b") == "frank" and String((m.get("wait", {}) as Dictionary).get("id", "")) == "w1"
		and not m.has("topic"), "erin and frank meet about the wait (got %s)" % m)
	var opener := _lines("erin", t0)
	_check(opener.size() == 1 and OfficeDirector.MEET_OPENERS.has(opener[0][2]), "erin opens with one of the office's lines (got %s)" % [opener])
	_check(await _until(func() -> bool: return bool(_d._meet.get("live", false)), 60.0), "both reach the meeting room and it goes live")
	var t_live := float(_d._meet.get("t1", _d._t))
	_check(await _until(func() -> bool: return _d._meet.is_empty(), 20.0), "the meeting ends")
	var said := _lines("", t_live).filter(func(s: Array) -> bool: return s[1] == "erin" or s[1] == "frank")
	var texts := said.map(func(s: Array) -> String: return s[2])
	_check(texts == OfficeDirector.MEET_LINES, "the office's six lines in order (got %s)" % [texts])
	var ok_who := said.size() == 6
	var ok_secs := ok_who
	var ok_gaps := ok_who
	for i in said.size():
		ok_who = ok_who and said[i][1] == ("frank" if i % 2 else "erin")
		ok_secs = ok_secs and is_equal_approx(float(said[i][3]), 1.6)
		var gap := float(said[i][0]) - (t_live if i == 0 else float(said[i - 1][0]))
		ok_gaps = ok_gaps and (gap >= 0.95 and gap <= 1.5 if i == 0 else gap >= 1.65 and gap <= 2.2)
	_check(ok_who, "erin and frank take turns, erin first")
	_check(ok_secs, "each line shows 1.6 s")
	_check(ok_gaps, "the first line 1.0 s after it goes live, then one every 1.7 s (%s)" % [said.map(func(s: Array) -> String: return "%.2f" % (float(s[0]) - t_live))])
	var turns := _acts.filter(func(a: Array) -> bool: return float(a[0]) >= t_live and (a[1] == "erin" or a[1] == "frank") and a[2] == "talk")
	_check(turns.size() == 6 and turns.all(func(a: Array) -> bool: return is_equal_approx(float(a[3]), 1.4)),
		"six talk turns of 1.4 s (got %s)" % [turns.map(func(a: Array) -> String: return "%s %.2f" % [a[1], a[3]])])
	_check(await _until(func() -> bool: return _settled(["erin", "frank"]), 40.0), "both go back to their desks%s" % _unsettled())
	_meeting_done = true


# --- the new staging: on request only ---------------------------------------------------------------------------------

func _staged() -> void:
	await _frames(1)
	_features({"event_scenes": true})
	_watch("alice", _home("bob"))
	_watch("hank", _whiteboard_spot())
	var t0 := _d._t
	_send({"kind": "approved", "actor": "alice", "targets": ["bob"], "score": {"person": "alice", "xp": 4, "coins": 4}})
	_send({"kind": "reply", "actor": "carol", "targets": ["dave"], "text": "Replied on the thread"})
	_send({"kind": "doc_posted", "actor": "hank", "text": "Posted the plan"})
	_check(await _until(func() -> bool: return _acts_of("bob", t0).any(func(a: Array) -> bool: return a[2] == "five"), 20.0),
		"event_scenes: alice walks to bob's desk and they high-five")
	_check(float(_near["alice"]["min"]) < 1.3, "event_scenes: alice came to bob's desk (%.2f m)" % _near["alice"]["min"])
	_check(await _until(func() -> bool: return _talk_started("carol", t0), 20.0), "event_scenes: carol visits dave for the reply")
	var talk := _talk("carol", t0)
	_check(is_equal_approx(float(talk[3]), 2.4) and _flat(talk[4], _home("dave")) < 1.3,
		"event_scenes: a talk of 2.4 s next to dave (got %.2f s, %.2f m)" % [talk[3], _flat(talk[4], _home("dave"))])
	_check(await _until(func() -> bool: return float(_near["hank"]["min"]) < 1.2, 20.0),
		"event_scenes: hank takes the doc to the whiteboard (%.2f m)" % _near["hank"]["min"])
	_check(await _until(_crew_settled, 40.0), "everyone is back at their desk%s" % _unsettled())
	_features({"event_scenes": null})
	# with the flag off: an event's own speech, or its own scene, asks for the staging
	_watch("dave", _home("carol"))
	var t1 := _d._t
	_send({"kind": "approved", "actor": "dave", "targets": ["carol"], "speech": ["Ship it!", "Thanks!"]})
	_send({"kind": "reply", "actor": "bob", "targets": ["alice"], "scene": "visit"})
	_check(await _until(func() -> bool: return _lines("dave", t1).size() == 1, 20.0) and _lines("dave", t1)[0][2] == "Ship it!",
		"speech: dave walks to carol and says the event's line")
	_check(float(_near["dave"]["min"]) < 1.3, "speech: at carol's desk (%.2f m)" % _near["dave"]["min"])
	_check(await _until(func() -> bool: return _talk_started("bob", t1), 20.0), "scene: bob visits alice for the reply")
	var visit := _talk("bob", t1)
	_check(_flat(visit[4], _home("alice")) < 1.3, "scene: next to alice (%.2f m)" % _flat(visit[4], _home("alice")))
	_check(await _until(_crew_settled, 40.0), "everyone is back at their desk%s" % _unsettled())
	_near.clear()


# --- privacy: a redacted event, a redacted beat ---------------------------------------------------------------------------

func _privacy() -> void:
	await _frames(1)
	var t0 := _d._t
	# a redacted event's speech is never said, and stages nothing: this ask plays as ever (the 3.2 s talk)
	_send({"kind": "ask", "actor": "carol", "targets": ["dave"], "redacted": true, "visibility": "restricted",
		"speech": ["PRIVATE: the launch plan", "PRIVATE: noted"]})
	# a redacted event with its own scene: staged (the walk over), still without its speech
	_send({"kind": "approved", "actor": "alice", "targets": ["bob"], "redacted": true, "visibility": "restricted",
		"scene": "talk", "speech": ["PRIVATE: approved the secret"]})
	_check(await _until(func() -> bool: return _talk_started("carol", t0), 20.0), "a redacted ask still plays")
	var talk := _talk("carol", t0)
	_check(is_equal_approx(float(talk[3]), 3.2), "its speech stages nothing: the ask's own 3.2 s talk (got %.2f)" % talk[3])
	_check(await _until(func() -> bool: return _acts_of("bob", t0).any(func(a: Array) -> bool: return a[2] == "five"), 20.0),
		"a redacted approval with a scene: the walk over and the high five")
	_check(await _until(_crew_settled, 40.0), "everyone is back at their desk%s" % _unsettled())
	_check(_private_lines(t0).is_empty(), "no line of a redacted event was said (got %s)" % [_private_lines(t0)])
	# beats: one the viewer may read says its lines; a redacted one plays without words
	var t1 := _d._t
	var now := Feed.now()
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-open", "play_at": _iso(now - 1.0), "scene": "talk", "actor": "alice", "target": "bob",
			"lines": ["Coffee later?", "Sure."], "visibility": "public"},
		{"id": "b-secret", "play_at": _iso(now - 1.0), "scene": "celebrate", "actor": "hank", "target": "dave",
			"lines": ["PRIVATE: the numbers", "PRIVATE: wow"], "topic": "PRIVATE: the numbers", "redacted": true,
			"visibility": "restricted"},
	]}})
	_check(await _until(func() -> bool: return _lines("bob", t1).any(func(s: Array) -> bool: return s[2] == "Sure."), 20.0),
		"an open beat: alice and bob say its lines")
	_check(_lines("alice", t1).any(func(s: Array) -> bool: return s[2] == "Coffee later?"), "alice said the first one")
	_check(await _until(func() -> bool: return _d._played_beats.has("b-secret") and _acts_of("hank", t1).any(
		func(a: Array) -> bool: return a[2] == "cheer"), 10.0), "the redacted beat plays too")
	_check(await _until(_crew_settled, 40.0), "everyone is back at their desk%s" % _unsettled())
	# a redacted meeting beat: the meeting room's plain topic, no lines (the default meeting is over by now)
	_check(await _until(func() -> bool: return _meeting_done, 60.0), "the default meeting is over")
	var t2 := _d._t
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-meet", "play_at": _iso(Feed.now() - 1.0), "scene": "meeting", "actor": "carol", "target": "dave",
			"lines": ["PRIVATE: the deal"], "topic": "PRIVATE: the deal", "redacted": true, "visibility": "restricted"},
	]}})
	_check(await _until(func() -> bool: return not _d._meet.is_empty(), 10.0), "a redacted meeting beat starts a meeting")
	var m := _d.meeting_now()
	_check(m.get("topic") == OfficeDirector.MEET_TOPIC and (_d._meet.get("lines", PackedStringArray()) as PackedStringArray).is_empty(),
		"the meeting shows the plain topic and has no lines (got %s)" % m)
	_d._meet_end()
	_check(await _until(_crew_settled, 40.0), "everyone is back at their desk%s" % _unsettled())
	_check(_private_lines(t1).is_empty() and _private_lines(t2).is_empty(), "no line of a redacted beat was said (got %s)" % [_private_lines(t1)])
	Feed.apply_update({"replace": {"beats": []}})


# --- one line: a beat's lines and topic with new lines, tabs and separators show on one line -----------------------------

func _one_line() -> void:
	await _frames(1)
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-rows", "play_at": _iso(Feed.now() - 1.0), "scene": "meeting", "actor": "carol", "target": "dave",
			"lines": ["Shall we\nlook at\tthe plan?", "Yes,\u2028now."], "topic": "The plan\nfor\tQ3\u2029",
			"visibility": "public"},
	]}})
	_check(await _until(func() -> bool: return not _d._meet.is_empty(), 10.0), "a meeting beat with lines and a topic starts a meeting")
	var topic := String(_d.meeting_now().get("topic", ""))
	_check(topic == "The plan for Q3", "the meeting room's screen shows its topic on one line (got %s)" % topic.c_escape())
	var lines: PackedStringArray = _d._meet.get("lines", PackedStringArray())
	_check(lines == PackedStringArray(["Shall we look at the plan?", "Yes, now."]),
		"its lines are said on one line each (got %s)" % "|".join(lines).c_escape())
	_d._meet_end()
	_check(await _until(_crew_settled, 40.0), "everyone is back at their desk%s" % _unsettled())
	Feed.apply_update({"replace": {"beats": []}})


# --- direction marks: a line keeps its right-to-left mark, on screen too; an override is taken out --------------------------

func _marks() -> void:
	await _frames(1)
	var t0 := _d._t
	_send({"kind": "approved", "actor": "dave", "targets": ["carol"], "speech": [HEBREW]})
	_send({"kind": "approved", "actor": "alice", "targets": ["bob"], "speech": ["Shipped \u202ethe fix\u202c today"]})
	_check(await _until(func() -> bool: return _lines("dave", t0).size() == 1 and _lines("alice", t0).size() == 1, 20.0),
		"dave and alice each say their line")
	var heb: Array = _lines("dave", t0)[0] if not _lines("dave", t0).is_empty() else [0.0, "dave", "", 0.0, ""]
	_check(heb[2] == HEBREW and heb[4] == HEBREW,
		"a Hebrew line with a right-to-left mark: said, and shown in the bubble on screen, with its mark (said %s, shown %s)"
		% [String(heb[2]).to_utf8_buffer().hex_encode(), String(heb[4]).to_utf8_buffer().hex_encode()])
	var turned: Array = _lines("alice", t0)[0] if not _lines("alice", t0).is_empty() else [0.0, "alice", "", 0.0, ""]
	_check(turned[2] == "Shipped the fix today" and turned[4] == "Shipped the fix today",
		"a line with a right-to-left override: said, and shown, without it (said %s, shown %s)"
		% [String(turned[2]).to_utf8_buffer().hex_encode(), String(turned[4]).to_utf8_buffer().hex_encode()])
	_check(await _until(_crew_settled, 40.0), "everyone is back at their desk%s" % _unsettled())


# --- a beat whose target is asleep: it waits, then it is dropped ------------------------------------------------------------

func _asleep_beat() -> void:
	await _frames(1)
	var t0 := _d._t
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-sleep", "play_at": _iso(Feed.now() - 1.0), "scene": "visit", "actor": "alice", "target": "gus",
			"lines": ["Wake up, it is time."]},
	]}})
	await _until(func() -> bool: return _d._beat_defer.has("b-sleep"), 3.0)
	_check(_d._beat_defer.has("b-sleep") and not _d._played_beats.has("b-sleep") and not _busy("alice"),
		"gus is asleep: the beat waits")
	Feed._server_unix += 21.0   # 21 s later on the server's clock
	_check(await _until(func() -> bool: return _d._played_beats.has("b-sleep"), 3.0) and not _d._beat_defer.has("b-sleep"),
		"after 20 s it is dropped")
	_set_state("gus", "working")
	await _until(func() -> bool: return not _office.characters["gus"].asleep, 5.0)
	await _frames(90)
	_check(not _busy("alice") and _lines("alice", t0).is_empty() and _acts_of("alice", t0).is_empty(),
		"when gus wakes up, the dropped beat does not play")
	Feed.apply_update({"replace": {"beats": []}})
	_set_state("gus", "away")
	await _until(_crew_settled, 20.0)


# --- beats a server got wrong: a time that is not one, a list replaced while a beat waits, a beat seen late -------------

func _beat_limits() -> void:
	await _frames(1)
	_check(await _until(func() -> bool: return _office.characters["gus"].asleep, 10.0), "gus is asleep")
	var t0 := _d._t
	# a play_at that is not a time: dropped at the first look, with one warning each, and no error from the engine
	var engine_log := LogCount.new()
	OS.add_logger(engine_log)
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-soon", "play_at": "soon", "scene": "talk", "actor": "alice", "target": "bob", "lines": ["Hi Bob"]},
		{"id": "b-month-13", "play_at": "2030-13-07T10:00:00Z", "scene": "talk", "actor": "bob", "lines": ["Hi"]},
	]}})
	_check(await _until(func() -> bool: return _d._played_beats.has("b-soon") and _d._played_beats.has("b-month-13"), 3.0),
		"two beats whose play_at is not a time are dropped")
	await get_tree().create_timer(2.0).timeout   # four more looks
	OS.remove_logger(engine_log)
	_check(engine_log.seen(true, "play_at").size() == 2, "one warning each (got %s)" % [engine_log.seen(true, "play_at")])
	var time_errors := Array(engine_log.seen()).filter(func(e: String) -> bool:
		return e.contains("ISO 8601") or e.contains(" value of"))
	_check(time_errors.is_empty(), "no error from the engine for their times (got %d: %s)" % [time_errors.size(), time_errors.slice(0, 2)])
	_check(_lines("alice", t0).is_empty() and _lines("bob", t0).is_empty(), "and they do not play")
	# a play_at that is a number, beside a beat that is due and whose id has spaces at its ends: the number is dropped,
	# with one warning and no script error, and the other beat plays, once (before, the number stopped every beat,
	# with a script error at each look)
	var t2 := _d._t
	engine_log = LogCount.new()
	OS.add_logger(engine_log)
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-number", "play_at": 1893924000, "scene": "talk", "actor": "bob", "lines": ["Hi"]},
		{"id": " b-spaced ", "play_at": _iso(Feed.now() - 1.0), "scene": "talk", "actor": "alice", "lines": ["Spaced hello"]},
	]}})
	_check(await _until(func() -> bool: return not _lines("alice", t2).is_empty(), 5.0),
		"a beat beside one whose play_at is a number plays")
	await _until(func() -> bool: return not _busy("alice"), 10.0)
	await get_tree().create_timer(2.0).timeout   # four more looks
	OS.remove_logger(engine_log)
	_check(_lines("alice", t2).size() == 1 and _d._played_beats.has("b-spaced"),
		"once, kept by its id without the spaces (got %s)" % [_lines("alice", t2)])
	var script_errors := Array(engine_log.seen()).filter(func(e: String) -> bool: return e.contains("Invalid"))
	_check(engine_log.seen(true, "play_at").size() == 1 and script_errors.is_empty(),
		"one warning for the number, no script error (got %s; %d errors: %s)"
		% [engine_log.seen(true, "play_at"), script_errors.size(), script_errors.slice(0, 2)])
	_check(_lines("bob", t2).is_empty(), "the beat whose play_at is a number does not play")
	# a beat waits for gus (asleep); a live replace leaves it out: it no longer waits
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-wait", "play_at": _iso(Feed.now() - 1.0), "scene": "visit", "actor": "alice", "target": "gus", "lines": ["Hello?"]},
	]}})
	_check(await _until(func() -> bool: return _d._beat_defer.has("b-wait"), 3.0), "a beat to gus (asleep) waits")
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-later", "play_at": _iso(Feed.now() + 600.0), "scene": "talk", "actor": "bob", "lines": ["Later"]},
	]}})
	_check(await _until(func() -> bool: return not _d._beat_defer.has("b-wait"), 3.0),
		"a live replace that leaves it out: it no longer waits")
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-wait-2", "play_at": _iso(Feed.now() - 1.0), "scene": "visit", "actor": "alice", "target": "gus", "lines": ["Hello?"]},
	]}})
	_check(await _until(func() -> bool: return _d._beat_defer.has("b-wait-2"), 3.0), "another beat to gus waits")
	Feed.apply_update({"replace": {"beats": []}})
	_check(await _until(func() -> bool: return _d._beat_defer.is_empty(), 3.0), "a live replace with no beats: nothing waits")
	# a beat first found due 25 s after its time waits its full 20 s for gus (past the 30 s a beat may start in), then
	# is dropped without playing
	var t1 := _d._t
	Feed.apply_update({"replace": {"beats": [
		{"id": "b-late", "play_at": _iso(Feed.now() - 25.0), "scene": "visit", "actor": "alice", "target": "gus",
			"lines": ["A late hello"]},
	]}})
	_check(await _until(func() -> bool: return _d._beat_defer.has("b-late"), 3.0), "a beat first seen 25 s after its time waits for gus")
	Feed._server_unix += 10.0   # 35 s after its time, 10 s into its wait
	await get_tree().create_timer(1.2).timeout   # two looks
	_check(_d._beat_defer.has("b-late") and not _d._played_beats.has("b-late"), "35 s after its time it still waits (waiting %s, done %s)"
		% [_d._beat_defer.has("b-late"), _d._played_beats.has("b-late")])
	Feed._server_unix += 11.0   # 21 s into its wait
	_check(await _until(func() -> bool: return _d._played_beats.has("b-late") and not _d._beat_defer.has("b-late"), 3.0),
		"after 20 s of waiting it is dropped")
	_check(_lines("alice", t1).is_empty() and not _busy("alice"), "it never played")
	Feed.apply_update({"replace": {"beats": []}})


# --- an ask with lines to someone asleep: the asker says hers, the sleeper none ----------------------------------------

func _asleep_visit() -> void:
	await _frames(1)
	var t0 := _d._t
	_send({"kind": "ask", "actor": "alice", "targets": ["gus"], "speech": ["Got a minute, Gus?", "Sure, go ahead.",
		"Never mind, later."]})
	_check(await _until(func() -> bool: return _lines("alice", t0).any(func(s: Array) -> bool: return s[2] == "Never mind, later."), 30.0),
		"alice visits gus (asleep) and says her lines")
	_check(await _until(_crew_settled, 40.0), "everyone is back at their desk%s" % _unsettled())
	_check(_lines("gus", t0).is_empty(), "gus, asleep, says none of them (got %s)" % [_lines("gus", t0)])
	_check(_lines("alice", t0).size() == 2, "alice says only hers (got %s)" % [_lines("alice", t0)])


# --- ambient_banter off: the canned lines are quiet ------------------------------------------------------------------------

func _quiet() -> void:
	await _frames(1)
	_features({"ambient_banter": false})
	var t0 := _d._t
	_send({"kind": "merged", "actor": "alice", "text": "Merged the faster search"})
	_check(await _until(func() -> bool: return not _lines("alice", t0).is_empty(), 3.0)
		and _lines("alice", t0)[0][2] == "Merged the faster search", "a merge says the event's own text, not a canned line")
	_d._trip_whiteboard(_office.characters["hank"])
	_set_state("gus", "working")
	_check(await _until(_crew_settled, 30.0), "the trip ends%s" % _unsettled())
	_check(_first("hank", "walk", t0) >= 0.0, "hank went to the whiteboard")
	_check(_lines("hank", t0).is_empty(), "an idle trip to the whiteboard says nothing (got %s)" % [_lines("hank", t0)])
	_check(_lines("gus", t0).is_empty() and not _office.characters["gus"].asleep, "a wake-up says nothing (got %s)" % [_lines("gus", t0)])
	_check(_lines("alice", t0).size() == 1, "and alice said only the merge (got %s)" % [_lines("alice", t0)])
	_features({"ambient_banter": null})


# --- idle_trips off: no life and no smack for show, though one is due; on, only a waiter who is not working swings it -----

func _still() -> void:
	await _frames(1)
	_check(await _until(func() -> bool: return _settled(), 20.0), "everyone is at their desk%s" % _unsettled())
	_features({"idle_trips": false})
	Bench.args.erase("no-trips")   # this test's switch off: only the flag holds them
	_set_state("erin", "around")   # not working: she may swing the show (and with the flag on she joins the life)
	var t0 := _d._t
	_d.smack._amb_next = 0.0       # a smack for show is due (erin has waited a day on frank)
	await _until(func() -> bool: return _d._t - t0 >= 1.5, 5.0)
	var moved: Array = _office.characters.keys().filter(func(id: String) -> bool: return _first(id, "walk", t0) >= 0.0)
	_check(moved.is_empty() and not _d.life.on() and not _d.smack.busy("erin"),
		"idle_trips off: no life and no smack for show (walked: %s)" % [moved])
	# the flag on again (absent), erin working: a waiter who works does not swing the show, and stays at the desk
	_set_state("erin", "working")
	_d.smack._amb_next = 0.0       # the next look at once (while held, each look put the next one 6 s on)
	_features({"idle_trips": null})
	var t1 := _d._t
	await _until(func() -> bool: return _d._t - t1 >= 1.5, 5.0)
	_check(_d.life.on() and _first("erin", "walk", t1) < 0.0 and not _d.smack.busy("erin") and not _d.life.has("erin"),
		"idle_trips on: erin works, so she swings no show and stays at her desk")
	# erin stops working: the show is hers to swing (the smack takes her from the office's life at once)
	_set_state("erin", "around")
	_d.smack._amb_next = 0.0
	var t2 := _d._t
	_check(await _until(func() -> bool: return _d.smack.busy("erin") and _first("erin", "walk", t2) >= 0.0, 3.0),
		"idle_trips on: erin, around now, goes to smack frank")
	Bench.args["no-trips"] = true   # the last scene: the test ends while she is on her way


# --- helpers -----------------------------------------------------------------------------------------------------------------

func _feed() -> Dictionary:
	var people: Array = []
	var presence := {}
	var i := 0
	for id: String in SEATS:
		people.append({"id": id, "kind": "human", "name": id.capitalize(), "seat": SEATS[id],
			"avatar": {"cast": CASTS[i % CASTS.size()], "name": id.capitalize(), "colour": "#5ff5d2"}})
		presence[id] = {"state": "away" if id == "gus" else "working"}
		i += 1
	return {
		"spec": "agent-office-feed/0.1",
		"generated_at": T0,
		"office": {"id": "scenes", "name": "Scenes", "layout": {"ref": "default:studio"},
			"features": {"shop": false, "collectibles": false, "matches": false, "focus_rooms": false, "smack": true,
				"hello": true, "claps": true, "replies": true, "whats_new": false}},
		"people": people,
		"presence": presence,
		"events": [],
		# erin has waited a day and an hour on frank: the meeting's pair (_default_meeting)
		"waits": [{"id": "w1", "from": "erin", "to": ["frank"], "since": "2030-01-06T09:00:00Z", "kind": "review",
			"subject": {"kind": "pull_request", "title": "The cache change"}}],
	}


## Sets office.features flags (null removes one) in place: no section change, as a server's next snapshot would.
func _features(f: Dictionary) -> void:
	var feats: Dictionary = (Feed.snapshot["office"] as Dictionary).get_or_add("features", {})
	for k: String in f:
		if f[k] == null:
			feats.erase(k)
		else:
			feats[k] = f[k]


func _set_state(id: String, state: String) -> void:
	var pres: Dictionary = (Feed.snapshot.get("presence", {}) as Dictionary).duplicate(true)
	pres[id] = {"state": state}
	Feed.apply_update({"replace": {"presence": pres}})


## Sends one event as a live update (the way a server's events arrive); the office time it was sent.
func _send(ev: Dictionary) -> float:
	_ev_n += 1
	ev["id"] = "t-%d" % _ev_n
	ev["at"] = T0
	Feed.apply_update({"events": [ev]})
	return _d._t


func _process(_delta: float) -> void:
	if _office == null or _d == null:
		return
	for id: String in _office.characters:
		var c: OfficeCharacter = _office.characters[id]
		var last: Array = _last_act.get(id, ["", 0.0])
		if not c.act.is_empty() and (c.act != String(last[0]) or c._act_t < float(last[1])):
			_acts.append([_d._t, id, c.act, c._act_dur, c.global_position])
		_last_act[id] = [c.act, c._act_t]
		var now_state := [c.is_walking(), _busy(id)]
		var was: Array = _was.get(id, [false, false])
		if now_state[0] != was[0]:
			_log.append([_d._t, id, "walk" if now_state[0] else "stop"])
		if now_state[1] != was[1]:
			_log.append([_d._t, id, "busy" if now_state[1] else "free"])
		_was[id] = now_state
		if _near.has(id):
			var n: Dictionary = _near[id]
			var dist := _flat(c.global_position, n["at"])
			n["min"] = minf(float(n["min"]), dist)
			n["max"] = maxf(float(n["max"]), dist)


func _watch(id: String, at: Vector3) -> void:
	var d := _flat(_pos(id), at)
	_near[id] = {"at": at, "min": d, "max": d}


## The first time since `t0` that `id` did `what` ("walk", "stop", "busy", "free"), or -1. "Since" has no margin, here and
## below: every time is read off the director's own clock, and a frame can be shorter than a millisecond (after a slow
## one), so with a margin the end of one beat is found again as the end of the next.
func _first(id: String, what: String, t0: float) -> float:
	for e: Array in _log:
		if e[1] == id and e[2] == what and float(e[0]) >= t0:
			return float(e[0])
	return -1.0


func _acts_of(id: String, t0: float) -> Array:
	return _acts.filter(func(a: Array) -> bool: return a[1] == id and float(a[0]) >= t0)


## True once `id` has started a talk since `t0`.
func _talk_started(id: String, t0: float) -> bool:
	return _acts_of(id, t0).any(func(a: Array) -> bool: return a[2] == "talk")


## The first talk `id` started since `t0`: [t, id, "talk", seconds, where] (a never-started talk reads as zeros).
func _talk(id: String, t0: float) -> Array:
	var talks := _acts_of(id, t0).filter(func(a: Array) -> bool: return a[2] == "talk")
	return talks[0] if not talks.is_empty() else [0.0, id, "", 0.0, Vector3(1e6, 0, 1e6)]


## The lines `id` (anyone for "") said since `t0`, without the sleepers' "Zzz…": [[t, id, text, seconds], ...].
func _lines(id: String, t0: float) -> Array:
	return _said.filter(func(s: Array) -> bool:
		return float(s[0]) >= t0 and (id.is_empty() or s[1] == id) and s[2] != ZZZ)


## The text of the speech bubble over `id` on screen now ("" without one).
func _bubble(id: String) -> String:
	var c: OfficeCharacter = _office.characters[id]
	for it: Dictionary in _office.float_text._items:
		if it.get("kind") == "say" and it.get("follow") == c and is_instance_valid(it.get("node")):
			return ((it["node"] as Control).get_child(0) as Label).text
	return ""


func _private_lines(t0: float) -> Array:
	return _lines("", t0).filter(func(s: Array) -> bool: return String(s[2]).contains("PRIVATE"))


func _busy(id: String) -> bool:
	return bool(_d._busy.get(id, false))


## Everyone (or `ids`) at their desk, in no scene and not walking, and no meeting on when it is everyone.
func _settled(ids: Array = []) -> bool:
	for id: String in (ids if not ids.is_empty() else _office.characters.keys()):
		var c: OfficeCharacter = _office.characters[id]
		if c.dropping() or c.is_walking() or _busy(id) or _flat(c.global_position, _home(id)) > 0.3:
			return false
	return not ids.is_empty() or _d._meet.is_empty()


func _crew_settled() -> bool:
	return _settled(CREW) and (_meeting_done or not _d.meeting_now().has("topic"))


## Who is not settled, for a failed check's line ("" when all are).
func _unsettled() -> String:
	var out := PackedStringArray()
	for id: String in _office.characters:
		var c: OfficeCharacter = _office.characters[id]
		if c.dropping() or c.is_walking() or _busy(id) or _flat(c.global_position, _home(id)) > 0.3:
			out.append("%s (walking %s, busy %s, %.2f m from the desk)" % [id, c.is_walking(), _busy(id), _flat(c.global_position, _home(id))])
	if not _d._meet.is_empty():
		out.append("a meeting %s" % _d.meeting_now())
	return "" if out.is_empty() else " (not yet: %s)" % ", ".join(out)


func _pos(id: String) -> Vector3:
	return (_office.characters[id] as OfficeCharacter).global_position


func _home(id: String) -> Vector3:
	return _d.home_of(_office.characters[id])


func _whiteboard_spot() -> Vector3:
	return _d._whiteboard().get("position", Vector3.ZERO)


static func _flat(a: Vector3, b: Vector3) -> float:
	return Vector2(a.x - b.x, a.z - b.z).length()


static func _iso(unix: float) -> String:
	return Time.get_datetime_string_from_unix_time(int(unix)) + "Z"


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## Waits up to `seconds` (real time) for `cond`.
func _until(cond: Callable, seconds: float) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()
