class_name OfficeDirector
extends Node
## Turns feed data into what people do, as today's web office does:
##   presence    the base move (typing at the desk, around, asleep); "Back! 👋" when someone wakes up
##   events      short scenes: a merge (cheer, "Merged 🚀", coins), a fast answer (walk over, high five, "On it ✅"),
##               a design (at the whiteboard), a review (look over; a high five or a talk), an ask (walk over and
##               talk), a hello (a hug), a clap (cheer, confetti)
##   scores      a level-up (banner, rings, dance, confetti, a camera shot); a penalty: the smack (OfficeSmack)
##   waits       a long wait that ends: "Unblocked 🙌"; a meeting upstairs for a wait over a day, or for two
##               people who wait on each other (the meeting room's TV shows the topic; six lines)
##   the life    who does not work follows the office's plan (OfficeLife; LifePlan, sport "office"), the same on every
##               screen: lounge padel, a sketch at the whiteboard, coffee, the terrace (level 5 and up; the others are
##               turned back at the rope), a smoke break, talks in twos, a rest or a nap at the desk. Working people
##               stay at their desks. The life never counts as busy: an event or a beat for someone in it plays at
##               once, from where they stand, and the scene gives them back to the life at its end (_done)
##   ambient     small beats between (a look at the neighbour, a sip) for who is not in the life; the followed person
##               sometimes says their line; now and then a smack for show over a wait older than 30 minutes, swung by
##               a waiter who is not working (OfficeSmack)
##   the server  office flags: ambient_banter off quiets the canned lines, idle_trips off the life and the smacks for
##               show (the test switch --no-trips too); event_scenes on (or an event's own `scene` or `speech`) stages
##               events more (act_event); scheduled scenes (`beats`), each played once at its time (_beat_tick). Off or
##               absent: as above.
## The feel (A Polished, the default; B Cinematic; C Crazy arcade; keys A, B and C) sets how big the moments are.
## Every scene waits on this node's own timers, so a scene in progress simply stops when the office closes.

signal meeting_changed               ## a meeting starts, goes live or ends (the meeting room's card)

const FEELS := {
	"A": {"name": "Polished", "cine": false, "juice": 0, "idle": Vector2(2.0, 3.4)},
	"B": {"name": "Cinematic", "cine": true, "juice": 1, "idle": Vector2(3.2, 4.5)},
	"C": {"name": "Crazy arcade", "cine": false, "juice": 2, "idle": Vector2(1.2, 2.2)},
}
const SETTINGS := "user://settings.cfg"
const MAX_QUEUED := 3
const SAY_S := 3.2                         ## a speech bubble's time (the web's say())
const TRIP_COOLDOWN := Vector2(45.0, 90.0) ## seconds before one asked along on a lounge game (--play) plays again
const TERRACE_LEVEL := 5
const RED_WAIT_H := 48.0                   ## a pill turns red when its person has waited this long
const MEET_EVERY := Vector2(70.0, 130.0)
const MEET_LIVE_S := 11.5
const MEET_GIVE_UP_S := 30.0
const MERGE_LINES := ["Merged 🚀", "Shipped!", "In main ✅"]
const ANSWER_LINES := ["On it ✅", "Done!", "Answered 👍", "Here you go"]
const SKETCH_LINES := ["So the plan is…", "Quick sketch 🖊️", "Arrows. Many arrows."]
const TERRACE_LINES := ["Terrace life ☀️", "Earned this one 😎", "Fresh air, fresh ideas."]
const ROPE_LINES := ["Terrace is Lv 5+ 😤", "One day, terrace. One day.", "Velvet rope… again."]
const MEET_OPENERS := ["Let's talk it through 🗣️", "Meeting room. Now. 😅", "Quick huddle upstairs?"]
const MEET_LINES := ["So about this PR…", "What's blocking it?", "Fair point.", "Can you take another look?",
	"I'll fix it after this.", "Deal. 🤝"]
const RING_COLOURS := [Color("ffd23d"), Color("5ff5d2"), Color("ff3df0")]
const COMBO_S := 2.6                       ## feel C: rewards less than this apart make a combo (the web's)
const FEVER_AT := 5                        ## the fifth reward in a combo starts a fever
const FEVER_S := 6.0
const SHOP_QUIET_S := 300.0                ## the web: someone else's shopping ends after 5 minutes without a word
const BRAG_REPLIES := ["Wait, a real one? 😮", "I want one…", "Show-off. 😏", "Can I hold it? No? OK."]
const HELLO_LINES := ["Welcome, %s! 👋", "Hey %s, come here 🤗", "New face! Hi %s ✨"]
const THANKS_LINES := ["Thank you! 🥹", "Aww, hi! 💖", "Happy to be here ✨"]
const BRAGS := ["🃏 Only one %s exists. It's mine.", "%s, card %s. One of one.", "Nobody else will ever own %s.",
	"My %s. Touch it? No."]
## The scenes an event's `scene` may ask for and a beat plays (spec/v0/feed.schema.json, event and beat).
const SCENES := ["talk", "visit", "whiteboard", "meeting", "coffee", "terrace", "celebrate", "check_in"]
## The meeting room's screen for a meeting an event or a beat asks for without a topic of its own.
const MEET_TOPIC := "Quick catch-up"

var office: Office
var smack: OfficeSmack
var smoke: OfficeSmoke                ## smoke breaks in the terrace's smoking corner
var padel: OfficePadel                ## padel games on the lounge court between work
var life: OfficeLife                  ## who does not work: the office's life (LifePlan's plan for the slot)
var focus: FocusRooms               ## set by the office: the focus rooms (a person in one is shielded)
var feel := "A"
var _busy: Dictionary = {}          ## person id -> true while acting out a scene
var _shopping: Dictionary = {}      ## person id -> the shop spot they stand at (-1 before they walk), while the shop is open
var _ambient_in: Dictionary = {}    ## person id -> seconds to the next idle beat
var _zzz_in: Dictionary = {}        ## person id -> seconds to the next "Zzz…" while asleep
var _last_state: Dictionary = {}
var _demo := true
var _demo_i := 0
var _demo_in := 4.5
## Events that arrived while their actor was busy: person id -> [event], played in order when the actor is free.
var _queued: Dictionary = {}
var _t := 0.0                       ## seconds since the office opened (slow motion slows it)
var _trip_ok_at: Dictionary = {}    ## person id -> _t when they may be asked along on a lounge game again (--play)
var _levels: Dictionary = {}        ## person id -> level number last seen in the scores
var _penalties: Dictionary = {}     ## person id -> penalty points last seen in the scores
var _wait_h: Dictionary = {}        ## person id -> their longest open wait in hours, last seen
var _meet: Dictionary = {}          ## the meeting now: {a, b, wait, arrived, t0, live, t1}
var _meet_at := 0.0                 ## _t of the next meeting check
var _meet_last := ""
var _office_level := -1             ## the office level last seen (team.office_level.n), -1 before the first
var _combo := 0                     ## feel C: rewards in a row, each less than COMBO_S after the one before
var _combo_left := 0.0
var _fever_until := 0.0             ## _t when the fever ends
var _waits_in := 5.0                ## seconds to the next look at how long everyone has waited (it grows with time)
var _shop_seen: Dictionary = {}     ## person id -> _t of their last shop news (others, live)
var _shop_quiet: Dictionary = {}    ## person id -> true: their shopping timed out; back only with new shop news
var _beat_check_in := 1.0           ## seconds until the next scheduled-beat scan
var _played_beats: Dictionary = {}  ## beat id -> unix time marked played/expired
var _beat_defer: Dictionary = {}    ## beat id -> unix time first deferred while actor/target was busy


func start(o: Office) -> void:
	office = o
	# a local feed replays its events as a demo; a live office plays events as they arrive
	_demo = not office.live and not Bench.args.has("no-demo")
	feel = _saved_feel()
	_meet_at = randf_range(50.0, 80.0)
	_note_scores()
	_check_office_level()
	_check_waits()
	Feed.event_arrived.connect(_on_event)
	Feed.changed.connect(_on_feed_changed)
	Link.clapped.connect(_on_clap)
	Link.shopping.connect(_on_live_shop)
	smack = OfficeSmack.new()
	smack.name = "Smack"
	office.add_child(smack)
	smack.setup(self)
	smoke = OfficeSmoke.new()
	office.add_child(smoke)
	smoke.setup(self)
	if not Bench.fx_off("padel"):   # the bench can leave padel out, to measure what it costs
		padel = OfficePadel.new()
		office.add_child(padel)
		padel.setup(self)
	life = OfficeLife.new()
	office.add_child(life)
	life.setup(self)
	_dress_meeting_screen()
	_play_from_args()
	_shoppers_when_landed()


## Test hook (debug builds only): --play=<what>:<person>[:<other>] plays one scene a second (--play-after) after
## everyone has landed, for screenshots and checks: an event kind (merged, fast_answer, design_approved, level_up,
## penalty, hello, purchase, …), trip_<kind> (whiteboard, visit, coffee, terrace, padel), padel:<who>:<other> (a
## lounge game; --play-court=<metres> holds the camera on the court), meeting, shopping or focus. --play-follow makes
## the camera follow the person; --no-trips keeps the others at their desks (no life); --play-repeat=N plays an event N times
## 0.3 s apart (three penalties at once land as one hit, ×3); smack_show:<late>:<waiter> plays an ambient smack;
## look:<x,y,z>:<metres> holds the camera on a point for a minute (close-ups for checks).
func _play_from_args() -> void:
	if not OS.is_debug_build() or not Bench.args.has("play"):
		return
	await office.people_ready
	while office.characters.values().any(func(x: OfficeCharacter) -> bool: return x.dropping()):
		await get_tree().process_frame
	await _wait(float(Bench.args.get("play-after", "1.0")))
	var parts := String(Bench.args["play"]).split(":")
	var what := parts[0]
	var who := parts[1] if parts.size() > 1 else ""
	var other := parts[2] if parts.size() > 2 else ""
	var c: OfficeCharacter = office.characters.get(who)
	if Bench.args.has("play-follow") and c:
		office.camera_rig.follow(c)
	if what.begins_with("trip_") and c:
		_trip_ok_at[who] = _t + 600.0
		call("_trip_" + what.trim_prefix("trip_"), c)
	elif what == "focus" and c:
		# the person starts working: a holder of a focus room goes up there (the demo office's bob holds one)
		var pres: Dictionary = (Feed.snapshot.get("presence", {}) as Dictionary).duplicate(true)
		var mine: Dictionary = pres.get(who, {})
		mine["state"] = "working"
		pres[who] = mine
		Feed.apply_update({"replace": {"presence": pres}})
	elif what == "shopping" and c:
		# the person (and the other, if named) open the shop: they walk to the booth, as others see it live
		shopping(who, true)
		if office.characters.has(other):
			await _wait(0.6)
			shopping(other, true)
	elif what == "fever":
		fever()
	elif what == "rules":
		show_rules()
	elif what == "try_hit" and c:
		# "▶ Try the hit" from the shop: who whacks a neighbour with the smacker named third (a catalogue id)
		smack.try_hit(who, other if not other.is_empty() else "smk_keyboard", func(ok: bool) -> void: Bench.trace("try_hit back %s" % ok))
	elif what == "padel" and c and padel != null:
		# a lounge padel game: who asks the person named third (else someone free) and they play to 3
		Bench.trace("padel start %s" % padel.start(who, other))
		if Bench.args.has("play-court") and padel.has_court():   # the camera on the court (metres away), for checks
			var cm := padel.court
			office.camera_rig.shot(Vector3(float(cm.x), float(cm.y) + 0.6, float(cm.z)), 120.0,
				float(Bench.args["play-court"]) if String(Bench.args["play-court"]).is_valid_float() else 7.0, false)
	elif what == "smoke" and c:
		# a smoke break: who goes up to the smoking corner and lights the item named third (else one of theirs)
		Bench.trace("smoke start %s" % smoke.start(who, other))
	elif what == "look":
		# the camera on a point for a minute (x,y,z), from <other> metres away (default 6): close-ups for checks
		var at := who.split_floats(",")
		if at.size() == 3:
			office.camera_rig.shot(Vector3(at[0], at[1], at[2]), 60.0, float(other) if other.is_valid_float() else 6.0, false)
	elif what == "pick_room":
		# a click on the middle of a room's box, as a person's click lands (rooms: shop, meeting, focus_1, …)
		var b: Array = office.room_by_id(who).get("bounds", [])
		if b.size() == 2:
			office._on_picked(office.camera_rig.camera.unproject_position((_v3(b[0]) + _v3(b[1])) * 0.5))
	elif what == "combo":
		# rewards on everyone in turn, 0.4 s apart: the counter climbs, and the fifth starts a fever (feel C)
		var ids: Array = office.characters.keys()
		for i in int(Bench.args.get("play-repeat", "5")):
			var p: OfficeCharacter = office.characters.get(ids[i % ids.size()])
			if _ok(p):
				_reward(p, 5, 5, "Merged")
			await _wait(0.4)
	elif what == "smack_show" and c and office.characters.has(other):
		smack.show_hit(who, other, "⏰ 3h wait", "Review: a PR", WorldWords.sentence("%s waited 3h on you!" % WorldWords.name_in(first_name(other))))
	elif what == "meeting" and (_meeting_seat(0).is_empty() or _meeting_seat(1).is_empty()):
		push_warning("director: --play=meeting, but no meeting room on the floors this office shows")
	elif what == "meeting" and c and office.characters.has(other):
		var wait: Dictionary = {}
		for w: Dictionary in Feed.waits():
			if Feed.shown_for(String(w.get("from", ""))) == who and (w.get("to", []) as Array).has(other):
				wait = w
		if wait.is_empty():
			wait = {"kind": "review", "subject": {"title": "a PR"}, "since": Time.get_datetime_string_from_unix_time(int(Feed.now() - 90000)) + "Z"}
		_meet = {"a": who, "b": other, "wait": wait, "arrived": 0, "t0": _t, "live": false, "t1": 0.0}
		var m := _meet
		c.say(MEET_OPENERS.pick_random(), SAY_S)
		_meet_walk(c, _meeting_seat(0), m)
		_meet_walk(office.characters[other], _meeting_seat(1), m)
	else:
		var ev := {"kind": what, "actor": who, "targets": [other] if not other.is_empty() else []}
		if what in ["merged", "fast_answer", "design_approved", "task_done", "approved"]:
			ev["score"] = {"person": who, "xp": 5, "coins": 5}
		elif what == "penalty":
			ev["score"] = {"person": who, "xp": -3}
		elif what == "hello" and not other.is_empty():
			ev["score"] = {"person": other, "coins": 10, "rule": "hello"}   # a welcome gift
		for i in int(Bench.args.get("play-repeat", "1")):
			if i > 0:
				await _wait(0.3)
			_on_event(ev)


## The feel: A Polished (the default), B Cinematic (the camera flies to each moment, in slow motion), C Crazy
## arcade (shake, confetti, dances). Kept in the settings.
func set_feel(f: String) -> void:
	if not FEELS.has(f):
		return
	feel = f
	var cfg := ConfigFile.new()
	cfg.load(SETTINGS)
	cfg.set_value("office", "feel", f)
	cfg.save(SETTINGS)


func _saved_feel() -> String:
	var f := String(Bench.args.get("feel", ""))
	if FEELS.has(f):
		return f
	if Bench.enabled:
		return "A"   # benchmarks and screenshots run the same every time
	var cfg := ConfigFile.new()
	if cfg.load(SETTINGS) == OK:
		f = String(cfg.get_value("office", "feel", "A"))
	return f if FEELS.has(f) else "A"


func _juice() -> int:
	return int(FEELS[feel]["juice"])


## A person's character left the office (or changes): forget what was planned for it.
func remove(id: String) -> void:
	_busy.erase(id)
	_ambient_in.erase(id)
	_zzz_in.erase(id)
	_last_state.erase(id)
	_queued.erase(id)
	_trip_ok_at.erase(id)
	if life:
		life.forget(id)
	if smack:
		smack.forget(id)
	if not _meet.is_empty() and (_meet["a"] == id or _meet["b"] == id):
		_meet_end()


## A person's seat changed: walk there and settle (after the scene playing now).
func reseat(id: String) -> void:
	while _busy.get(id, false):
		await _wait(1.0)
	var c: OfficeCharacter = office.characters.get(id)
	if c == null:
		return
	_take(id)
	if await _walk(c, _home(c)):
		_done(id)


func _on_event(ev: Dictionary) -> void:
	if String(ev.get("kind", "")) == "penalty":
		_penalty(ev)   # the smack has its own queue: hits that land meanwhile ride along or come down together
		return
	var actor := Feed.shown_for(String(ev.get("actor", "")))
	if focus != null and focus.in_focus(actor):
		# heads down in a focus room: the coins land where they are, nobody walks
		var sc: Dictionary = ev.get("score", {}) if typeof(ev.get("score")) == TYPE_DICTIONARY else {}
		_coins(office.characters[actor], int(sc.get("coins", 0)), int(sc.get("xp", 0)), _what(ev))
		return
	if padel != null and padel.playing(actor):
		padel.call_off()   # a real event calls the game off: back to the desk, and the event plays there
	if _busy.get(actor, false) and office.characters.has(actor):
		var q: Array = _queued.get_or_add(actor, [])
		if q.size() < MAX_QUEUED:
			q.append(ev)
		return
	act_event(ev)


func _on_feed_changed(sections: PackedStringArray) -> void:
	if "scores" in sections:
		_check_scores()
	if "waits" in sections:
		_check_waits()
	if "live" in sections:
		_sync_shoppers()
	if "team" in sections:
		_check_office_level()


## Someone else opened or closed the shop (live socket). The viewer's own shopping comes from this window's shop.
func _on_live_shop(person: String, on: bool, item: String) -> void:
	if person.is_empty() or person == OfficeActions.me():
		return
	var id := Feed.shown_for(person)
	_shop_quiet.erase(id)
	if on:
		_shop_seen[id] = _t
	else:
		_shop_seen.erase(id)
	shopping(id, on)
	var c: OfficeCharacter = office.characters.get(id)
	if on and not item.is_empty() and c != null:
		for it: Variant in (Feed.snapshot.get("shop", {}) as Dictionary).get("catalog", []):
			if it is Dictionary and String((it as Dictionary).get("id", "")) == item:
				c.say(WorldWords.sentence("Trying %s %s" % [ItemArt.emoji(it), WorldWords.name_in(String((it as Dictionary).get("name", item)))]), 2.5)
				break


## Who has the shop open (the feed's live.shoppers): also people who opened it before this window connected.
func _sync_shoppers() -> void:
	if not office.live:
		return
	var me := OfficeActions.me()
	var want := {}
	for p: Variant in (Feed.snapshot.get("live", {}) as Dictionary).get("shoppers", []):
		if String(p) != me and not Feed.shown_for(String(p)).is_empty():
			want[Feed.shown_for(String(p))] = true
	for id: String in want:
		if _shop_quiet.has(id):
			continue
		if not _shop_seen.has(id):
			_shop_seen[id] = _t
		shopping(id, true)
	for id: String in _shopping.keys():
		if id != me and not want.has(id):
			_shop_seen.erase(id)
			shopping(id, false)
	for id: String in _shop_quiet.keys():
		if not want.has(id):
			_shop_quiet.erase(id)


## Someone else who keeps the shop open without a word for 5 minutes walks back to their desk (as the web's): they
## come back to the booth with their next try-on or a new open.
func _shop_tick() -> void:
	for id: String in _shop_seen.keys():
		if _t - float(_shop_seen[id]) > SHOP_QUIET_S:
			_shop_seen.erase(id)
			if _shopping.has(id) and id != OfficeActions.me():
				_shop_quiet[id] = true
				shopping(id, false)


## A line about one of the person's cards (an agent brags about its owner's), or "" when they have none.
func brag(id: String) -> String:
	var p := Feed.person(id)
	var who := String(p.get("owner", id)) if String(p.get("kind", "")) == "agent" else id
	var mine: Array = []
	var col: Variant = Feed.snapshot.get("collectibles")
	if typeof(col) == TYPE_DICTIONARY:
		for c: Variant in (col as Dictionary).get("cards", []):
			if c is Dictionary and String((c as Dictionary).get("owner", "")) == who and not who.is_empty():
				mine.append(c)
	if mine.is_empty():
		return ""
	var card: Dictionary = mine.pick_random()
	var name := WorldWords.name_in(String(card.get("name", ""))) if not String(card.get("name", "")).is_empty() else "this card"
	var line: String = BRAGS.pick_random()
	if line.count("%s") == 2:
		var no := String(card.get("number", ""))
		return WorldWords.sentence(line % [name, no] if not no.is_empty() else "%s. One of one." % name)
	return WorldWords.sentence(line % name)


func _shoppers_when_landed() -> void:
	await office.people_ready
	_sync_shoppers()


## A clap someone sent (live socket): the clapped person cheers, or, with no target, the clapper does.
func _on_clap(from: String, target: String) -> void:
	var who := Feed.shown_for(target) if not target.is_empty() else Feed.shown_for(from)
	var c: OfficeCharacter = office.characters.get(who)
	if c == null or c.asleep:
		return
	if not _busy.get(who, false):
		c.do_act("cheer", 1.3)
	office.fx.pop(c, "👏", first_name(Feed.shown_for(from)) if not from.is_empty() else "", "gift", juicy())
	office.fx.confetti(c.global_position, 30)


## A person's character has arrived in the office: settle them and drop them in (staggered by roster order).
func add(id: String, order: int) -> void:
	if life:
		life.presence_changed()   # someone new: the life places them once they have landed
	_ambient_in[id] = randf_range(3.0, 9.0)
	_zzz_in[id] = randf_range(1.0, 5.0)
	_last_state[id] = _state(id)
	_wait_h[id] = _longest_wait_h(id)
	_settle(id)
	if Bench.args.has("no-intro"):
		return
	var c: OfficeCharacter = office.characters[id]
	if not c.has_meta("dust"):
		c.set_meta("dust", true)
		c.landed.connect(func(first: bool) -> void: _dust(c, first))
	var delay := 0.1 + (order % 4) * 0.12
	c.drop_in(16.0, delay)
	await _wait(delay + 1.05)
	if _ok(c) and not _busy.get(id, false) and _state(id) != "away" and _state(id) != "offline":
		c.do_act("wave", 1.1)


## Presence changed: "Back! 👋" for who wakes up, "Logging off 💤" for who goes, and each one's base move at the
## desk. Who is in the office's life stays with it while they still join it; who no longer does (they start working,
## go offline) leaves it and walks straight back to the desk (OfficeLife.drop). Who joins it now gets a place there.
func refresh_presence() -> void:
	if life:
		life.presence_changed()
	for id: String in office.characters:
		var st := _state(id)
		var was := String(_last_state.get(id, st))
		_last_state[id] = st
		if _busy.get(id, false):
			continue
		var c: OfficeCharacter = office.characters[id]
		var asleep_now := st in ["away", "offline"]
		var asleep_before := was in ["away", "offline"]
		if asleep_before and not asleep_now:
			if _banter():
				c.say(["Back! 👋", "Morning ☕", "I'm in 💻"].pick_random(), 2.2)
			c.do_act("wave", 1.1)
		elif asleep_now and not asleep_before:
			if _banter():
				c.say("Logging off 💤", 2.2)
		if life and life.has(id):
			if not life.joins(id):
				life.drop(id)
			continue
		_settle(id)


func _state(id: String) -> String:
	return String(Feed.presence(id).get("state", "around"))


## Back to the base move for this person's presence, at their seat.
func _settle(id: String) -> void:
	settle_as(id, _state(id))


## The base move at the seat for a presence `state` (working: typing; away, offline: asleep; else idle), whatever the
## person's own presence is: the office's life rests a person at the desk ("around") or naps there ("away").
func settle_as(id: String, state: String) -> void:
	var c: OfficeCharacter = office.characters[id]
	var seat: Dictionary = c.get_meta("seat", {})
	c.face_dir = float(seat.get("facing", c.rotation.y))
	c.settle_turn = true
	c.at_desk = not seat.is_empty()
	match state:
		"working":
			c.asleep = false
			c.set_base("stype")
		"away", "offline":
			c.asleep = true
			c.set_base("idle")
		_:
			c.asleep = false
			c.set_base("idle")
	_mood(id)
	c.look_at_point(Vector3.ZERO, 0.0)


## The face for what a person does now (_mood), for the office's life.
func settle_mood(id: String) -> void:
	_mood(id)


## The face layer (the web's): happy while shopping, tired while asleep, and tired at the desk too for someone who
## has waited over two days; else the move's own face. A reaction (coins, a loss, a smack) still comes first.
func _mood(id: String) -> void:
	var c: OfficeCharacter = office.characters.get(id)
	if c == null:
		return
	if _shopping.has(id):
		c.set_mood("happy")
	elif c.asleep:
		c.set_mood("tired")
	elif float(_wait_h.get(id, 0.0)) > RED_WAIT_H:
		c.set_mood("tired", true)
	else:
		c.set_mood("")


## A drop-in lands (the web's drop): dust at the feet on each hard bounce; in feel C the first one shakes a little.
func _dust(c: OfficeCharacter, first: bool) -> void:
	if office == null or not is_instance_valid(c):
		return
	office.fx.puff(c.global_position, Color("d8c8b8"), 8, 0.5, 0.11)
	if first and _juice() >= 2:
		office.camera_rig.shake(0.15)


func _process(delta: float) -> void:
	if office == null:
		return
	_t += delta
	if _combo_left > 0.0:
		_combo_left -= delta
		if _combo_left <= 0.0:
			_combo = 0
			if office.party_text:
				office.party_text.combo_off()
	_waits_in -= delta
	if _waits_in <= 0.0:
		_waits_in = 5.0
		for id: String in office.characters:
			_wait_h[id] = _longest_wait_h(id)
			_mood(id)
	for id: String in office.characters:
		var c: OfficeCharacter = office.characters[id]
		# fuming: grey steam over someone who has waited more than 48 h (the web: one puff, about 0.8 a second)
		if float(_wait_h.get(id, 0.0)) > RED_WAIT_H and randf() < delta * 0.8:
			office.fx.puff(c.global_position + Vector3(randf_range(-0.2, 0.2), 1.5, 0.0), Color("bfc7d5"), 1, 0.8, 0.07)
		if c.asleep and not _busy.get(id, false):
			_zzz_in[id] = float(_zzz_in.get(id, 5.0)) - delta
			if _zzz_in[id] <= 0.0:
				_zzz_in[id] = randf_range(4.0, 7.0)
				c.say("Zzz…", 1.8)
			continue
		if _busy.get(id, false):
			continue
		# the person the camera follows sometimes says their line, or brags about a card (the web: dt·0.15 a frame)
		if _banter() and office.camera_rig.following == c and c.act.is_empty() and randf() < delta * 0.15:
			var line := brag(c.person_id) if randf() < 0.35 else ""
			if line.is_empty():
				line = line_of(c)
			if not line.is_empty():
				c.say(line, SAY_S)
		if life and life.has(id):
			continue   # the life has beats of its own, at its places
		_ambient_in[id] = float(_ambient_in.get(id, 5.0)) - delta
		if _ambient_in[id] <= 0.0:
			_ambient_in[id] = randf_range(7.0, 16.0)
			_ambient_beat(id)
	_beat_tick(delta)
	_meet_tick()
	_shop_tick()
	if _demo:
		_demo_in -= delta
		if _demo_in <= 0.0:
			_demo_in = 6.5
			_demo_next()


func _ambient_beat(id: String) -> void:
	var c: OfficeCharacter = office.characters[id]
	var r := randf()
	var other := _neighbour(id)
	if r < 0.35 and other:
		c.look_at_point(other.global_position + Vector3(0, 1.0, 0), 0.9)
		await _wait(randf_range(1.5, 3.0))
		if _ok(c):
			c.look_at_point(Vector3.ZERO, 0.0)
	elif r < 0.55 and _state(id) == "around":
		c.do_act("sip", 2.2)
	elif r < 0.7:
		c.look_at_point(office.camera_rig.camera.global_position, 0.6)
		await _wait(1.6)
		if _ok(c):
			c.look_at_point(Vector3.ZERO, 0.0)


func _neighbour(id: String) -> OfficeCharacter:
	var c: OfficeCharacter = office.characters[id]
	var best: OfficeCharacter = null
	var bd := 1e9
	for oid: String in office.characters:
		if oid == id:
			continue
		var o: OfficeCharacter = office.characters[oid]
		var d := o.global_position.distance_to(c.global_position)
		if d < bd:
			bd = d
			best = o
	return best


## A scene is over for this person: back to the office's life when they join it (it places them from where they
## stand); else, with the life on, to the desk first when the scene left them elsewhere; then their presence's base
## move at the seat. Their waiting events play.
func _done(id: String) -> void:
	if not office.characters.has(id):
		return
	_busy[id] = false
	if life and life.back(id):
		pass
	elif life and life.on() and _away_from_seat(id):
		_take(id)
		_go_home(office.characters[id])
		return
	else:
		_settle(id)
	var q: Array = _queued.get(id, [])
	if not q.is_empty():
		var ev: Dictionary = q.pop_front()
		await _wait(0.4)
		_on_event(ev)


func _demo_next() -> void:
	var evs: Array = Feed.events()
	if evs.is_empty():
		return
	act_event(evs[_demo_i % evs.size()])
	_demo_i += 1


## Act out one feed event (spec/v0/feed.schema.json#/$defs/event). The client also makes level_up and penalty
## events itself from score changes (_check_scores), as the web office does.
## An event plays as it always has, unless it is staged (_staged: it carries `scene` or `speech`, or the office turns
## on office.features.event_scenes): then an approval walks to the target's desk for a high five (a change request:
## a talk there), a reply or a post visits the person it answers, and a doc posted or a task created is a scene at
## the whiteboard. Its `speech` is said in place of the canned line (none for a redacted event: _speech).
func act_event(ev: Dictionary) -> void:
	var actor := Feed.shown_for(String(ev.get("actor", "")))
	if actor.is_empty() or not office.characters.has(actor) or _busy.get(actor, false):
		return
	var c: OfficeCharacter = office.characters[actor]
	var targets: Array = ev.get("targets", [])
	var target := Feed.shown_for(String(targets[0])) if not targets.is_empty() else ""
	var tc: OfficeCharacter = office.characters.get(target) if target != actor else null
	var score: Dictionary = ev.get("score", {})
	var coins := int(score.get("coins", 0))
	var xp := int(score.get("xp", 0))
	var kind := String(ev.get("kind", ""))
	var what := _what(ev)
	var speech := _speech(ev)
	var scene_hint := _str(ev.get("scene", ""))
	var staged := _staged(ev, speech)
	Bench.trace("event %s by %s" % [kind, actor])
	if scene_hint == "whiteboard" and not _whiteboard().is_empty():
		await _play_whiteboard_scene(c, tc, speech, what, coins, xp)
		return
	if scene_hint == "meeting" and tc != null and _start_meeting(actor, target, {}, speech, what):
		return
	match kind:
		"merged", "fix_shipped":
			_begin(c)
			c.do_act("cheer", 1.3)
			if not speech.is_empty():
				c.say(speech[0], SAY_S)
			elif _banter():
				c.say(MERGE_LINES.pick_random(), SAY_S)
			elif not what.is_empty():
				c.say(WorldWords.sentence_line(what, 72), SAY_S)
			await _wait(0.5)
			if not _ok(c):
				return
			_reward(c, coins, xp, what)
			await _wait(1.8)
			_done(actor)
		"fast_answer":
			# a target in a scene, or in the office's life (away from the desk), is not there: a plain reward
			if tc == null or _busy.get(target, false) or (life and life.has(target)):
				await _plain_reward(c, coins, xp, what)
				return
			_begin(c)
			if not await _walk(c, _home(tc) + Vector3(0.75, 0, -0.1)):
				return
			if not _ok(tc):
				_go_home(c)
				return
			_turn_to(c, tc.global_position)
			_high_five(c, tc)
			if not speech.is_empty():
				c.say(speech[0], SAY_S)
			elif _banter():
				c.say(ANSWER_LINES.pick_random(), SAY_S)
			await _wait(1.5)
			if not _ok(c):
				return
			_reward(c, coins, xp, what)
			_go_home(c)
		"design_approved":
			var board := _whiteboard()
			if board.is_empty():
				await _plain_reward(c, coins, xp, what)
				return
			_begin(c)
			if not await _walk(c, board["position"] + board["along"] * randf_range(-0.8, 0.8)):
				return
			c.rotation.y = board["facing"]
			c.do_act("talk", 2.0)
			if not speech.is_empty():
				c.say(speech[0], SAY_S)
			elif _banter():
				c.say("Design approved 📐", SAY_S)
			await _wait(1.6)
			if not _ok(c):
				return
			_reward(c, coins, xp, what)
			_go_home(c)
		"doc_posted", "task_created":
			# staged: a scene at the whiteboard; else a doc posted is a plain reward and a new task nothing
			if staged and not _whiteboard().is_empty():
				await _play_whiteboard_scene(c, tc, speech, what, coins, xp)
			elif staged or kind == "doc_posted":
				await _plain_reward(c, coins, xp, what)
		"task_done", "answer":
			await _plain_reward(c, coins, xp, what)
		"level_up":
			var level: Dictionary = ev.get("level", Feed.score(String(ev.get("actor", ""))).get("level", {}))
			await _level_up(c, level)
		"penalty":
			_penalty(ev)
		"approved", "changes_requested":
			_begin(c)
			# staged: over to the target's desk (a high five, or a talk there); else at their own desk, as ever (and so
			# for a target in the office's life: away from the desk)
			if staged and tc != null and _free(target) and not (life and life.has(target)):
				if kind == "approved":
					if not await _walk(c, _home(tc) + Vector3(0.75, 0, -0.1)):
						return
					if _ok(tc):
						_turn_to(c, tc.global_position)
						_high_five(c, tc)
						if not speech.is_empty():
							c.say(speech[0], SAY_S)
						_coins(c, coins, xp, what)
						await _wait(1.4)
					_go_home(c)
					return
				await _visit(c, tc, "talk", 2.6, speech)
				_done(actor)
				return
			if tc:
				c.look_at_point(tc.global_position + Vector3(0, 1.0, 0), 1.0)
			if kind == "approved":
				c.do_act("five", 1.2)
				_coins(c, coins, xp, what)
			else:
				c.do_act("talk", 2.0)
			if not speech.is_empty():
				c.say(speech[0], SAY_S)
			await _wait(2.2)
			_done(actor)
		"ask", "review_requested", "wait_opened":
			if tc == null:
				return
			_begin(c)
			await _visit(c, tc, "talk", 3.2, speech)
			_done(actor)
		"reply", "post":
			# staged only: a visit to the person it answers, or its line at the desk; else nothing, as ever
			if staged and tc != null and _free(target):
				_begin(c)
				await _visit(c, tc, "talk", 2.4, speech)
				_done(actor)
			elif not speech.is_empty():
				_begin(c)
				c.do_act("talk", 2.2)
				c.say(speech[0], SAY_S)
				await _wait(2.4)
				_done(actor)
		"hello":
			_begin(c)
			if tc == null:
				c.do_act("wave", 1.1)
				await _wait(1.4)
			else:
				await _hello(c, tc, coins if Feed.shown_for(String(score.get("person", ""))) == target else 0)
			_done(actor)
		"clap":
			_begin(c)
			c.do_act("cheer", 1.3)
			office.fx.confetti(c.global_position, 30)
			await _wait(1.5)
			_done(actor)
		"purchase":
			# the buy celebration: confetti, the item's name pops, a cheer and an excited face (they wear it at once)
			var sub: Dictionary = ev.get("subject", {}) if typeof(ev.get("subject")) == TYPE_DICTIONARY else {}
			var it: Dictionary = OfficeItems.catalog(Feed.snapshot.get("shop", {})).get(String(sub.get("ref", "")), {})
			_begin(c)
			c.do_act("cheer", 1.3)
			c.set_expression("excited", false, 2.2)
			office.fx.confetti(c.global_position, 60)
			var bought := String(sub.get("title", it.get("name", "")))
			office.fx.pop(c, WorldWords.sentence("%s %s!" % [ItemArt.emoji(it) if not it.is_empty() else "🛍️", WorldWords.name_in(bought) if not bought.is_empty() else "New stuff"]), "", "gift", juicy())
			Sfx.play("ok")
			await _wait(1.8)
			_done(actor)
		"donation":
			# a gift to an office upgrade: a coin burst and a thank-you (the unlock has its own celebration)
			var sub: Dictionary = ev.get("subject", {}) if typeof(ev.get("subject")) == TYPE_DICTIONARY else {}
			_begin(c)
			c.do_act("cheer", 1.2)
			office.fx.coin_burst(c.global_position + Vector3(0, 1.0, 0), 16)
			var title := String(sub.get("title", ""))
			office.fx.pop(c, WorldWords.of("🏢 %s", [WorldWords.name_in(title) if not title.is_empty() else WorldWords.of("The office")]), "Thank you!", "gift", juicy())
			Sfx.play("coin")
			await _wait(1.6)
			_done(actor)
		"room_rented":
			_begin(c)
			c.do_act("wave", 1.1)
			office.fx.pop(c, "🔒 Focus room", "booked", "gift", juicy())
			await _wait(1.4)
			_done(actor)
		"collectible_bought":
			var sub: Dictionary = ev.get("subject", {}) if typeof(ev.get("subject")) == TYPE_DICTIONARY else {}
			_begin(c)
			c.do_act("dance", 2.0)
			c.set_expression("excited", false, 2.4)
			office.fx.confetti(c.global_position, 90, 1.8)
			var card := String(sub.get("title", ""))
			office.fx.pop(c, WorldWords.sentence("🃏 " + WorldWords.name_in(card)) if not card.is_empty() else "🃏 A card", "collected!", "gift", true)
			await _wait(2.2)
			_done(actor)
		_:
			pass


## An office upgrade the team just finished: a flash, confetti where it stands, and everyone at work dances
## (the ticker tells it).
func unlocked(up: Dictionary, at: Vector3) -> void:
	office.fx.flash(0.22)
	office.fx.confetti(at + Vector3(0, 0.6, 0), 140, 2.2)
	Sfx.play("level_up")
	Feed.noted.emit({"kind": "unlocked", "at": Time.get_datetime_string_from_unix_time(int(Feed.now())) + "Z",
		"text": WorldWords.of("🎉 Unlocked %s for the office!", [WorldWords.name_in(String(up.get("name", up.get("id", ""))))])})
	if FEELS[feel]["cine"] or _juice() < 2:
		office.camera_rig.shot(at, 3.0, 14.0, bool(FEELS[feel]["cine"]))
	_everyone_dances()


## The office reached a new level (team.office_level): the ticker says so, a flash, and everyone dances.
func _check_office_level() -> void:
	var lvl: Dictionary = (Feed.snapshot.get("team", {}) as Dictionary).get("office_level", {}) if typeof((Feed.snapshot.get("team", {}) as Dictionary).get("office_level")) == TYPE_DICTIONARY else {}
	var n := int(lvl.get("n", 0))
	if n <= 0:
		return
	var was := _office_level
	_office_level = n
	if was < 0 or n <= was:
		return
	office.fx.flash(0.3)
	Feed.noted.emit({"kind": "office_level", "at": Time.get_datetime_string_from_unix_time(int(Feed.now())) + "Z",
		"text": WorldWords.of("🏢 Office upgraded · level %d %s!", [n, WorldWords.name_in(String(lvl.get("name", "")))])})
	_everyone_dances()


func _everyone_dances() -> void:
	for id: String in office.characters:
		if _free(id):
			var c: OfficeCharacter = office.characters[id]
			c.do_act("dance", 2.4)
			c.set_expression("excited", false, 2.4)


## Free to go and work in their focus room: at their desk, working, in no scene and not shopping.
## "▶ Show me" (the rules panel, as the web's): one awake person (working first) walks through the office's own
## earning rules with the camera on them, one every 2.6 s: what pays (a cheer, a high five with a colleague on the
## second), what waiting costs, and a gift. Only for show: no coins move. False when nobody is free for it.
func show_rules() -> bool:
	var steps := rules_steps(Feed.office().get("rules", {}) if typeof(Feed.office().get("rules")) == TYPE_DICTIONARY else {})
	var ids: Array = office.characters.keys().filter(func(i: String) -> bool: return _free(i) and is_awake(i) and not _shopping.has(i))
	if ids.is_empty() or steps.is_empty():
		return false
	ids.sort_custom(func(a: String, b: String) -> bool: return int(_state(a) == "working") > int(_state(b) == "working"))
	var c: OfficeCharacter = office.characters[ids[0]]
	var other: OfficeCharacter = office.characters[ids[1]] if ids.size() > 1 and _state(ids[1]) == "working" else null
	_begin(c)
	office.camera_rig.follow(c)
	await _wait(0.6)
	for i in steps.size():
		if not _ok(c):
			break
		var st: Array = steps[i]
		match String(st[0]):
			"earn":
				c.set_expression("happy", true, 1.6)
				c.do_act("cheer", 1.3)
				office.fx.coin_burst(c.global_position + Vector3(0, 1.0, 0), 10)
				office.fx.pop(c, String(st[1]), String(st[2]), "up", juicy())
				Sfx.play("coin")
				if i == 1 and other != null and _free(other.person_id):
					_high_five(c, other)
			"wait":
				loss(c, String(st[1]), String(st[2]))
			"gift":
				c.set_expression("excited", true, 2.0)
				c.do_act("dance", 2.0)
				office.fx.confetti(c.global_position, 90, 2.4)
				office.fx.pop(c, String(st[1]), String(st[2]), "gift", juicy())
				Sfx.play("ok")
		await _wait(2.6)
	if office.camera_rig.following == c:
		office.camera_rig.follow(null)
	_done(c.person_id)
	return true


## The rules demo's steps from the office's rules (feed office.rules): [kind, big words, small words] for up to four
## kinds of work that pay, what a wait costs, and a gift. The general words when the office sends no rules.
static func rules_steps(r: Dictionary) -> Array:
	var out := []
	var said := {}
	for e: Variant in r.get("earn", []):
		if not e is Dictionary or out.size() >= 4:
			continue
		var on := String((e as Dictionary).get("on", ""))
		var xp: Variant = (e as Dictionary).get("xp")
		if said.has(on) or xp == null or int(xp) <= 0:
			continue
		said[on] = true
		var words := String(RulesPanel.ON_WORDS.get(on, on.replace("_", " ")))
		out.append(["earn", "+%d XP" % int(xp), words.left(1).to_upper() + words.substr(1)])
	if out.is_empty():
		out.append(["earn", "+ XP", "Merges, approvals and fast answers pay"])
	var w: Dictionary = r.get("waits", {}) if typeof(r.get("waits")) == TYPE_DICTIONARY else {}
	if not w.is_empty() and float(w.get("per_hour", 0.0)) > 0.0:
		var clock := "work hours" if String(w.get("clock", "work_hours")) == "work_hours" else "hours"
		out.append(["wait", "−%s XP an hour" % RulesPanel._num(float(w.get("per_hour", 1.0))),
			"After %s free %s, at most −%d" % [RulesPanel._num(float(w.get("grace_hours", 0.0))), clock, int(w.get("cap", 0))]])
	else:
		out.append(["wait", "− XP", "Someone waits on you for long: a little every hour"])
	var g: Dictionary = r.get("gifts", {}) if typeof(r.get("gifts")) == TYPE_DICTIONARY else {}
	var gift := int(g.get("weekly", g.get("welcome", 0)))
	if gift > 0:
		out.append(["gift", "+%d %s" % [gift, Ui.coin_symbol()], "A gift: coins only, no XP"])
	return out


## The meeting now for the meeting room's card: {a, b, wait, live}, and its `topic` when an event or a beat asked
## for it (it talks through no wait then); {} when the room is free.
func meeting_now() -> Dictionary:
	if _meet.is_empty():
		return {}
	var out := {"a": _meet["a"], "b": _meet["b"], "wait": _meet["wait"], "live": bool(_meet["live"])}
	if _meet.get("staged", false):
		out["topic"] = _meet["topic"]
	return out


func free_for_room(id: String) -> bool:
	return _free(id) and _state(id) == "working" and not _shopping.has(id)


## A meeting is live in the meeting room (its door shuts).
func meeting_live() -> bool:
	return not _meet.is_empty() and bool(_meet.get("live", false))


## Awake by their presence (not away or offline).
func is_awake(id: String) -> bool:
	return _state(id) not in ["away", "offline"]


## The scene has the person: busy, and awake for it (a sleeping person whose work lands still cheers; presence
## puts them back to sleep afterwards).
func _begin(c: OfficeCharacter) -> void:
	_take(c.person_id)
	if c.asleep:
		c.asleep = false
		c.set_base("idle")
		c.set_expression("neutral", false, 0.0)


func _plain_reward(c: OfficeCharacter, coins: int, xp: int, what := "") -> void:
	_begin(c)
	_reward(c, coins, xp, what)
	await _wait(1.8)
	_done(c.person_id)


## Coins land (the web's reward()): surprised for a beat, then happy (excited for a big one), a pop, a coin burst,
## a cheer. Feel B adds a camera shot; feel C a dance, confetti, a flash and a shake.
func _reward(c: OfficeCharacter, coins: int, xp: int, what := "") -> void:
	var j := _juice()
	var v := coins if coins != 0 else xp
	c.set_expression("surprised", true, 0.35)
	var then := "excited" if v >= 10 or j >= 2 else "happy"
	_face_later(c, then, 0.35, 2.4 if j >= 2 else 1.6)
	c.do_act("dance" if j >= 2 else "cheer", 2.4 if j >= 2 else 1.3)
	_coins(c, coins, xp, what)
	if v > 0:
		Sfx.play("coin")
	if j >= 2:
		office.camera_rig.shake(0.55)
		office.fx.confetti(c.global_position, 70)
		office.fx.flash(0.18)
		if v > 0:
			_combo_step(c)
	if FEELS[feel]["cine"]:
		office.camera_rig.shot(c.global_position, 2.8, 17.0, true)


## Feel C (the web's reward()): one more in the combo; from 2 the counter shows, from 3 coins shower over the person,
## and the fifth starts a fever (not during one).
func _combo_step(c: OfficeCharacter) -> void:
	if _combo + 1 == FEVER_AT and _t > _fever_until:
		_fever_later()
	_combo += 1
	_combo_left = COMBO_S
	if office.party_text:
		office.party_text.combo(_combo)
	if _combo >= 3:
		Sfx.play("combo", 1.0 + 0.06 * minf(_combo - 3, 6))
		office.fx.coin_rain(Vector3(c.global_position.x, 6.0, c.global_position.z), 10 + _combo * 4, 0.5)


func _fever_later() -> void:
	await _wait(0.4)
	if office != null:
		fever()


## FEVER (the web's fever()): six seconds of disco spots, neon colours and more glow, "FEVER!" on screen, a flash,
## the big shake, and coins raining all over the office (8 showers 0.35 s apart).
func fever() -> void:
	_fever_until = _t + FEVER_S
	if office.party:
		office.party.start(FEVER_S)
	if office.party_text:
		office.party_text.fever(FEVER_S)
	office.fx.flash(0.4)
	office.camera_rig.shake(1.2)
	Sfx.play("fever")
	for i in 8:
		office.fx.coin_rain(Vector3(randf_range(-8.0, 8.0), 9.0, randf_range(-5.0, 5.0)), 14)
		await _wait(0.35)
		if office == null:
			return


func fever_on() -> bool:
	return _t < _fever_until


func combo_count() -> int:
	return _combo


func _coins(c: OfficeCharacter, coins: int, xp: int, what := "") -> void:
	var j := _juice()
	if coins > 0:
		office.fx.coin_burst(c.global_position + Vector3(0, 1.0, 0), 26 + coins * 3 if j >= 2 else (14 if j == 1 else 8))
		office.fx.pop(c, "+%d 🪙" % coins, what, "up", j >= 2)
	elif xp > 0:
		office.fx.pop(c, "+%d XP" % xp, what, "up", j >= 2)



## A loss that no smack shows (the web's reward with a negative value): a grump, a red puff at the head, the
## grumpy face, the pop and a low buzz; feel C adds a shake and BONK!, feel B a camera shot.
func loss(c: OfficeCharacter, text: String, sub := "") -> void:
	var j := _juice()
	c.do_act("grump", 2.2)
	c.set_expression("grumpy", true, 2.4)
	office.fx.puff(c.global_position + Vector3(0, 1.45, 0), Color("ff6b6b"), 8, 1.2, 0.09)
	office.fx.pop(c, text, sub, "down", j >= 2)
	if j >= 2:
		office.camera_rig.shake(0.4)
		if office.float_text:
			office.float_text.bonk(c, float(c.def.get("height_m", 1.4)))
	if FEELS[feel]["cine"]:
		office.camera_rig.shot(c.global_position, 2.2, 17.0, true)
	Sfx.play("no")


## Two people high-five (the web's highFive): both raise a hand; at the slap a yellow puff, confetti and a flash.
func _high_five(a: OfficeCharacter, b: OfficeCharacter) -> void:
	var held: bool = not _busy.get(b.person_id, false)
	if held:
		_take(b.person_id)
	_turn_to(b, a.global_position)
	a.do_act("five", 1.2)
	b.do_act("five", 1.2)
	await _wait(0.5)
	if _ok(a) and _ok(b):
		var mid := a.global_position.lerp(b.global_position, 0.5)
		office.fx.puff(mid + Vector3(0, 1.9, 0), Color("ffe03d"), 10, 1.4, 0.07)
		office.fx.confetti(mid, 50 if _juice() >= 2 else 18, 1.0, 2.0)
		office.fx.flash(0.08)
		Sfx.play("five")
		if _juice() >= 2:
			office.camera_rig.shake(0.3)
	await _wait(0.9)
	if held and _ok(b):
		_done(b.person_id)


## A level-up (the web's levelUp): the banner, three rings (gold, mint, pink), a dance, the excited face, confetti,
## a flash and a camera shot (not in feel C, where everything is already loud).
func _level_up(c: OfficeCharacter, level: Dictionary) -> void:
	_begin(c)
	var n := int(level.get("n", 0))
	var sub := (WorldWords.sentence("Lv%d %s" % [n, WorldWords.name_in(String(level.get("name", "")))]) if not String(level.get("name", "")).strip_edges().is_empty() else "Lv%d" % n) if n > 0 else ""
	if office.float_text:
		office.float_text.banner(c, "LEVEL UP!", sub, 3.0, float(c.def.get("height_m", 1.4)))
	c.do_act("dance", 2.4)
	c.set_expression("excited", false, 2.6)
	office.fx.confetti(c.global_position, 120, 2.0)
	office.fx.flash(0.25)
	Sfx.play("level_up")
	if FEELS[feel]["cine"] or _juice() < 2:
		office.camera_rig.shot(c.global_position, 3.0, 17.0, bool(FEELS[feel]["cine"]))
	for i in RING_COLOURS.size():
		if i > 0:
			await _wait(0.25)
		if _ok(c):
			office.fx.ring(c.global_position, RING_COLOURS[i])
	await _wait(2.1)
	_done(c.person_id)


## A hello (the web's helloGo): the greeter says welcome and walks over, and both hug; a pink puff, confetti and a
## thank-you; a welcome gift's coins fly from the greeter into the newcomer, with a pop on each; the newcomer
## waves, the greeter goes back.
func _hello(c: OfficeCharacter, o: OfficeCharacter, gift: int) -> void:
	if _banter():
		c.say(WorldWords.sentence(HELLO_LINES.pick_random() % WorldWords.name_in(first_name(o.person_id))), SAY_S)
	var to := _home(o) + Vector3(-0.75, 0, -0.1)   # at their desk: beside the chair, like a desk visit (the web's)
	if not at_desk(o.person_id):
		var side := c.global_position - o.global_position
		side.y = 0.0
		to = o.global_position + (side.normalized() if side.length_squared() > 0.01 else Vector3.RIGHT) * 0.62
	if not await _walk(c, to):
		return
	if not _ok(o):
		await _walk(c, _home(c))
		return
	_turn_to(c, o.global_position)
	_turn_to(o, c.global_position)
	c.look_at_point(o.global_position + Vector3(0, 1.0, 0), 1.0)
	o.look_at_point(c.global_position + Vector3(0, 1.0, 0), 0.8)
	c.do_act("hug", 2.4)
	o.do_act("hug", 2.4)
	var mid := c.global_position.lerp(o.global_position, 0.5)
	office.camera_rig.shot(mid, 3.6, 9.5, false)
	await _wait(0.5)
	if office == null:
		return
	office.fx.puff(mid + Vector3(0, 1.7, 0), Color("ff7eb6"), 14, 1.2, 0.08)
	office.fx.confetti(mid + Vector3(0, 0.9, 0), 60 if _juice() >= 2 else 24, 1.1)
	Sfx.play("hug")
	if _ok(o) and _banter():
		o.say(THANKS_LINES.pick_random(), SAY_S)
	await _wait(0.7)
	if gift > 0 and _ok(o):
		office.fx.coin_burst(c.global_position + Vector3(0, 0.9, 0), mini(24, gift), o, 0.9)
		office.fx.pop(c, "👋 −%d %s" % [gift, Ui.coin_symbol()], "welcome gift", "gift", juicy())
		_pop_later(o, "+%d %s" % [gift, Ui.coin_symbol()], WorldWords.sentence("👋 welcome from %s" % WorldWords.name_in(first_name(c.person_id))), 0.6)
	await _wait(1.4)
	if _ok(o):
		o.do_act("wave", 1.2)
		o.look_at_point(Vector3.ZERO, 0.0)
	if _ok(c):
		c.look_at_point(Vector3.ZERO, 0.0)
		await _walk(c, _home(c))


func _pop_later(c: OfficeCharacter, text: String, sub: String, after: float) -> void:
	await _wait(after)
	if _ok(c):
		office.fx.pop(c, text, sub, "gift", juicy())


## Walk next to someone and play an act there for `seconds` (talk by default; a hug is mutual and the camera comes
## close), or, with `lines` (an event's speech, a beat's lines), say them in turn (_play_exchange); then walk back.
func _visit(c: OfficeCharacter, other: OfficeCharacter, act := "talk", seconds := 3.2, lines := PackedStringArray()) -> void:
	var to := other.global_position + (c.global_position - other.global_position).normalized() * 0.95
	to.y = other.global_position.y
	if not await _walk(c, to):
		return
	if not _ok(other):
		await _walk(c, _home(c))
		return
	_turn_to(c, other.global_position)
	c.look_at_point(other.global_position + Vector3(0, 1.0, 0), 1.0)
	other.look_at_point(c.global_position + Vector3(0, 1.0, 0), 0.8)
	if not lines.is_empty():
		await _play_exchange(c, other, lines)
	else:
		c.do_act(act, seconds)
		if act == "hug":
			_turn_to(other, c.global_position)
			other.do_act("hug", seconds)
			office.camera_rig.shot(c.global_position.lerp(other.global_position, 0.5), seconds + 0.6, 8.6, false)
			await _wait(0.5)
			Sfx.play("hug")
			await _wait(seconds - 0.5)
		else:
			await _wait(seconds)
	if _ok(other):
		other.look_at_point(Vector3.ZERO, 0.0)
	if _ok(c):
		c.look_at_point(Vector3.ZERO, 0.0)
		await _walk(c, _home(c))


# ---- trips: the scenes of --play=trip_<kind> (the office's life has its own places: OfficeLife) ----

## At the desk, awake and free for a trip, a meeting or a swing. Someone in the office's life counts as free wherever
## they are, on their way or napping: the life never counts as busy, so a scene for them plays at once.
func _free(id: String) -> bool:
	var c: OfficeCharacter = office.characters.get(id)
	var lived := life != null and life.has(id)
	return c != null and not _busy.get(id, false) and (lived or (not c.asleep and not c.is_walking())) \
		and not c.dropping() and _state(id) not in ["away", "offline"] and not (smack and smack.busy(id))


## Who else could play padel with this person now: free, and not just back from a trip.
func padel_partners(id: String) -> Array[String]:
	var out: Array[String] = []
	for oid: String in office.characters:
		if oid != id and _free(oid) and _t >= float(_trip_ok_at.get(oid, 0.0)):
			out.append(oid)
	return out


## A person was asked along on someone else's trip (a padel game): no trip of their own for a while.
func trip_used(id: String) -> void:
	_trip_ok_at[id] = _t + randf_range(TRIP_COOLDOWN.x, TRIP_COOLDOWN.y)


func _trip_padel(c: OfficeCharacter) -> void:
	if padel != null:
		padel.start(c.person_id)


func _trip_whiteboard(c: OfficeCharacter) -> void:
	var board := _whiteboard()
	_take(c.person_id)
	if not await _walk(c, board["position"] + board["along"] * randf_range(-1.0, 1.0)):
		return
	c.rotation.y = board["facing"]
	c.do_act("talk", 2.2)
	if _banter():
		c.say(SKETCH_LINES.pick_random(), SAY_S)
	await _wait(2.4)
	_go_home(c)


func _visit_partners(id: String) -> Array[String]:
	var out: Array[String] = []
	for oid: String in office.characters:
		if oid != id and _free(oid):
			out.append(oid)
	return out


func _trip_visit(c: OfficeCharacter) -> void:
	var partners := _visit_partners(c.person_id)
	if partners.is_empty():
		return
	var o: OfficeCharacter = office.characters[partners.pick_random()]
	_take(c.person_id)
	_trip_ok_at[o.person_id] = maxf(float(_trip_ok_at.get(o.person_id, 0.0)), _t + 12.0)   # stays for the chat
	if not await _walk(c, _home(o) + Vector3(-0.75, 0, -0.1)):
		return
	if _ok(o):
		_turn_to(c, o.global_position)
		o.look_at_point(c.global_position + Vector3(0, 1.0, 0), 0.8)
	c.do_act("talk", 1.8)
	var bragged := ""
	if _banter():
		bragged = brag(c.person_id) if randf() < 0.4 else ""   # the web: 40 % of visits show off a card
		c.say(bragged if not bragged.is_empty() else line_of(c), SAY_S)
	await _wait(1.0)
	if _banter() and _ok(o) and not _busy.get(o.person_id, false):
		var reply: String = BRAG_REPLIES.pick_random() if not bragged.is_empty() else line_of(o)
		if not reply.is_empty():
			o.say(reply, SAY_S)
	await _wait(1.2)
	if _ok(o):
		o.look_at_point(Vector3.ZERO, 0.0)
	_go_home(c)


func _trip_coffee(c: OfficeCharacter) -> void:
	var kitchen := office.room("kitchen")
	var spots: Array = kitchen.get("spots", [])
	var spot := _v3(spots.pick_random()) + Vector3(randf_range(-0.2, 0.2), 0, 0)
	var middle := _room_middle(kitchen, spot)
	_take(c.person_id)
	if not await _walk(c, spot):
		return
	_turn_to(c, middle)
	c.do_act("sip", 2.2)
	office.fx.puff(Vector3(middle.x, spot.y + 1.6, middle.z), Color.WHITE, 6, 0.5, 0.06)
	await _wait(2.2)
	_go_home(c)


## Level 5 and up: out on the terrace for a drink and a line, 8 s. Below: up to the rope, a grump, back down.
func _trip_terrace(c: OfficeCharacter) -> void:
	var terrace := office.room("terrace")
	var b: Array = terrace.get("bounds", [])
	if (terrace.get("spots", []) as Array).is_empty():
		return   # no terrace on the floors this office shows
	_take(c.person_id)
	# level 5 and up, or a smoker: their smoke gets them past the rope
	if _level(c.person_id) >= TERRACE_LEVEL or b.size() != 2 or not OfficeSmoke.smokes_of(c.person_id).is_empty():
		var spots: Array = terrace.get("spots", [])
		var spot := _v3(spots.pick_random()) + Vector3(randf_range(-0.3, 0.3), 0, randf_range(-0.2, 0.2))
		if not await _walk(c, spot):
			return
		c.rotation.y = randf_range(-0.6, 0.6)
		c.do_act("sip", 2.4)
		if _banter():
			c.say(TERRACE_LINES.pick_random(), SAY_S)
		await _wait(3.5)
		if not _ok(c):
			return
		c.do_act("sip", 2.2)
		await _wait(4.5)
		_go_home(c)
		return
	# the rope runs along the terrace's front; stand in the corridor before it and look in
	var x0 := minf(b[0][0], b[1][0])
	var x1 := maxf(b[0][0], b[1][0])
	var front := maxf(b[0][2], b[1][2])
	var y := minf(b[0][1], b[1][1])
	var at := Vector3(randf_range(x0 + 2.2, x1 - 1.2), y, front + 0.75)
	if not await _walk(c, at):
		return
	_turn_to(c, Vector3(at.x, y, front - 1.0))
	c.do_act("grump", 1.4)
	if _banter():
		c.say(ROPE_LINES.pick_random(), SAY_S)
	await _wait(2.2)
	_go_home(c)


# ---- meetings (the web's meetTick): a wait over a day, or two people waiting on each other ----

func _meet_tick() -> void:
	if not _meet.is_empty():
		var m := _meet
		if not m["live"] and _t - float(m["t0"]) > MEET_GIVE_UP_S:
			_meet_end()   # someone got pulled away on the way up
		elif not m["live"] and int(m["arrived"]) >= 2:
			_meet_live(m)
		elif m["live"] and _t - float(m["t1"]) > MEET_LIVE_S:
			_meet_end()
		return
	if _t < _meet_at:
		return
	_meet_at = _t + randf_range(MEET_EVERY.x, MEET_EVERY.y)
	var seat_a := _meeting_seat(0)
	var seat_b := _meeting_seat(1)
	if seat_a.is_empty() or seat_b.is_empty():
		return
	var pairs := _meeting_pairs()
	if pairs.is_empty():
		return
	var pool: Array = pairs.filter(func(p: Dictionary) -> bool: return "%s>%s" % [p["a"], p["b"]] != _meet_last)
	if pool.is_empty():
		pool = pairs
	var pick: Dictionary = pool.pick_random()
	_meet_last = "%s>%s" % [pick["a"], pick["b"]]
	_start_meeting(String(pick["a"]), String(pick["b"]), pick["wait"])


## A meeting upstairs: both walk to their seats, and it goes live when both are in (_meet_tick). It talks through
## `wait`; a meeting an event or a beat asks for has none (staged): its `topic` (else MEET_TOPIC) is on the room's
## screen, and its `lines` are said. False when a meeting is on, the room has no seats on a floor this office shows,
## or one of the two is not free.
func _start_meeting(a_id: String, b_id: String, wait: Dictionary, lines := PackedStringArray(), topic := "") -> bool:
	if not _meet.is_empty():
		return false
	var seat_a := _meeting_seat(0)
	var seat_b := _meeting_seat(1)
	if seat_a.is_empty() or seat_b.is_empty():
		return false
	var a: OfficeCharacter = office.characters.get(a_id)
	var b: OfficeCharacter = office.characters.get(b_id)
	if a == null or b == null or not _free(a_id) or not _free(b_id):
		return false
	_meet = {"a": a_id, "b": b_id, "wait": wait, "arrived": 0, "t0": _t, "live": false, "t1": 0.0}
	if wait.is_empty():
		_meet["staged"] = true
		_meet["lines"] = lines
		_meet["topic"] = topic.strip_edges() if not topic.strip_edges().is_empty() else MEET_TOPIC
	var m := _meet
	meeting_changed.emit()
	if lines.is_empty() and _banter():
		a.say(MEET_OPENERS.pick_random(), SAY_S)
	for pair: Array in [[a, seat_a], [b, seat_b]]:
		_meet_walk(pair[0], pair[1], m)
	return true


## Who could meet now: for each open wait, the person waiting and the one waited on, both here, free and
## working, when the wait is over a day old or the other one also waits on them.
func _meeting_pairs() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var now := Feed.now()
	var waits := Feed.waits()
	for w: Dictionary in waits:
		var a := Feed.shown_for(String(w.get("from", "")))
		for t: Variant in w.get("to", []):
			var b := Feed.shown_for(String(t))
			if a.is_empty() or b.is_empty() or a == b or not _free(a) or not _free(b):
				continue
			if _state(a) != "working" or _state(b) != "working":
				continue
			var age := now - Feed.parse_time(String(w.get("since", "")))
			var mutual := waits.any(func(y: Dictionary) -> bool:
				return Feed.shown_for(String(y.get("from", ""))) == b \
					and (y.get("to", []) as Array).any(func(z: Variant) -> bool: return Feed.shown_for(String(z)) == a))
			if age > 86400.0 or mutual:
				out.append({"a": a, "b": b, "wait": w})
	return out


func _meet_walk(c: OfficeCharacter, seat: Dictionary, m: Dictionary) -> void:
	_take(c.person_id)
	if not await _walk(c, seat["position"]):
		return
	if not is_same(_meet, m):
		_go_home(c)
		return
	c.rotation.y = float(seat.get("facing", c.rotation.y))
	if String(seat.get("pose", "")) == "sit" and c.moves.has("sit"):
		c.set_base("sit")
	m["arrived"] = int(m["arrived"]) + 1


func _meet_live(m: Dictionary) -> void:
	m["live"] = true
	m["t1"] = _t
	meeting_changed.emit()
	var w: Dictionary = m["wait"]
	var a: OfficeCharacter = office.characters.get(m["a"])
	var b: OfficeCharacter = office.characters.get(m["b"])
	if m.get("staged", false):
		_set_meeting_screen(WorldWords.sentence_line(String(m["topic"]), 90), WorldWords.sentence("%s & %s" % [WorldWords.name_in(_name(m["a"])), WorldWords.name_in(_name(m["b"]))]), true)
	else:
		_set_meeting_screen("%s · %s" % [String(w.get("kind", "review")), wait_title(w)],
			WorldWords.sentence("%s has waited %s on %s" % [WorldWords.name_in(_name(m["a"])), age_text(Feed.now() - Feed.parse_time(String(w.get("since", "")))), WorldWords.name_in(_name(m["b"]))]), true)
	if a:
		office.fx.pop(a, "🗣️ Meeting", WorldWords.sentence("with %s" % WorldWords.name_in(_name(m["b"]))), "up", juicy())
	office.told.emit(String(m["a"]), WorldWords.sentence("🗣️ took it to the meeting room with %s" % WorldWords.name_in(_name(m["b"]))))
	# the talk: the meeting's own lines (said 3.2 s each, 2.4 s apart, a talk of 1.8 s), else the office's six
	# (1.7 s apart, a talk of 1.4 s, said 1.6 s each), or with ambient_banter off four turns without words
	var lines: PackedStringArray = m.get("lines", PackedStringArray())
	var own := lines.is_empty()
	var script: Array = (MEET_LINES if _banter() else []) if own else Array(lines)
	for i in maxi(script.size(), 4):
		await _wait(1.0 if i == 0 else (1.7 if own else 2.4))
		if not is_same(_meet, m):
			return
		var x: OfficeCharacter = b if i % 2 else a
		if _ok(x):
			x.do_act("talk", 1.4 if own else 1.8)
			if i < script.size():
				x.say(String(script[i]), 1.6 if own else 3.2)


func _meet_end() -> void:
	var m := _meet
	if m.is_empty():
		return
	_meet = {}
	meeting_changed.emit()
	if m["live"]:
		_set_meeting_screen("Free for PR huddles", WorldWords.sentence("Last: %s & %s" % [WorldWords.name_in(_name(m["a"])), WorldWords.name_in(_name(m["b"]))]), false)
	else:
		_set_meeting_screen("Free for PR huddles", "Stuck on a review? Talk it through here.", false)
	for id: String in [m["a"], m["b"]]:
		var c: OfficeCharacter = office.characters.get(id)
		if c and _busy.get(id, false):
			c.set_base("idle")
			_go_home(c)


## The meeting room's seats: the layout's meeting seats (meeting_a, meeting_b), else the room's spots facing each
## other. {} when the office has no meeting room on a floor it shows.
func _meeting_seat(i: int) -> Dictionary:
	var id := "meeting_a" if i == 0 else "meeting_b"
	if office.seats.has(id) and office.shows(office.seats[id]["position"]):
		return office.seats[id]
	var spots: Array = office.room("meeting").get("spots", [])
	if spots.size() < 2:
		return {}
	var p := _v3(spots[i])
	var other := _v3(spots[1 - i])
	return {"position": p, "facing": atan2(other.x - p.x, other.z - p.z), "pose": "stand"}


func _dress_meeting_screen() -> void:
	_set_meeting_screen("Free for PR huddles", "Stuck on a review? Talk it through here.", false)


func _set_meeting_screen(title: String, sub: String, live: bool) -> void:
	var screen := String(office.room("meeting").get("screen", ""))
	if not screen.is_empty() and office.dressing:
		office.dressing.set_screen(screen, title, sub, live)


## What a wait is about, for the meeting room's TV: its title, or a plain word when the viewer may not read it.
## What a wait is about, for the meeting room's TV and the smack's pop: its subject's title, or its kind.
func wait_title(w: Dictionary) -> String:
	var title := String(w.get("subject", {}).get("title", w.get("text", ""))).strip_edges()
	if title.is_empty() or w.get("redacted", false):
		return {"review": "a review", "question": "a question", "request": "a request", "problem": "a problem",
			"task": "a task", "update": "an update"}.get(String(w.get("kind", "")), "a PR")
	return WorldWords.sentence_line(title, 90)


# ---- penalties: the smack ----

## A penalty: the person who waited comes over with their smacker (OfficeSmack plays it).
func _penalty(ev: Dictionary) -> void:
	var victim := Feed.shown_for(String(ev.get("actor", "")))
	if not office.characters.has(victim):
		return
	var targets: Array = ev.get("targets", [])
	var waiter := Feed.shown_for(String(targets[0])) if not targets.is_empty() else ""
	var score: Dictionary = ev.get("score", {})
	var coins := int(score.get("coins", 0))
	var xp := int(score.get("xp", 0))
	Bench.trace("event penalty by %s (waiter %s)" % [victim, waiter])
	if focus != null and focus.in_focus(victim):
		focus.knock(victim, waiter, absi(coins) if coins != 0 else absi(xp), "🪙" if coins != 0 else "XP", _what(ev))
		return
	var points := absi(coins) if coins != 0 else absi(xp)
	var unit := "🪙" if coins != 0 else "XP"
	# shopping, or in a scene or on the way somewhere with no smack already coming: the loss shows right there (the
	# web's playReal gives up on anyone not at work); else the smack comes, or this wait rides along with it
	var vc: OfficeCharacter = office.characters[victim]
	if _shopping.has(victim) or (not smack.pending(victim) and (_busy.get(victim, false) or vc.is_walking())):
		var sub := _what(ev)
		loss(vc, "−%d %s" % [points, unit], sub if not sub.is_empty() else "kept someone waiting")
		return
	smack.penalty(victim, waiter, points, unit, _what(ev))


## Shopping: while a person has the shop open, their character walks to the shop booth and browses there, and their
## pill says so; when they close it, they walk back to their desk. The viewer's own shop and other viewers' (the
## live room's "shop" message) both come here.
func shopping(id: String, on: bool) -> void:
	var c: OfficeCharacter = office.characters.get(id)
	if c == null:
		return
	if not on:
		if not _shopping.has(id):
			return
		_shopping.erase(id)
		_mood(id)
		office.pills.set_tag(id, "")
		if _shopping.is_empty():
			office.room_light("shop_booth", false)
		_go_home(c)
		return
	if _shopping.has(id):
		return
	var shop := office.room_by_id("shop")
	var spots: Array = shop.get("spots", [])
	_shopping[id] = -1
	_mood(id)
	office.pills.set_tag(id, "🛍️ Shopping", "Shopping in the 3D Shop")
	while _ok(c) and c.dropping():
		await get_tree().process_frame
	if spots.is_empty() or (smack and smack.busy(id)) or not _shopping.has(id) or not _ok(c):
		return
	_take(id)
	# the first free spot (they share the first one when there are more shoppers than spots)
	var used := _shopping.values()
	var i := 0
	while i < spots.size() and i in used:
		i += 1
	_shopping[id] = i % spots.size()
	var spot := _v3(spots[i % spots.size()])
	if not await _walk(c, spot) or not _shopping.has(id):
		return
	office.room_light("shop_booth", true)
	if shop.has("facing"):
		c.rotation.y = float(shop["facing"])
	else:
		_turn_to(c, _room_middle(shop, spot))
	c.do_act("wave", 1.2)


func is_shopping(id: String) -> bool:
	return _shopping.has(id)


## For OfficeSmack: holds a person for a scene without waking them (the victim keeps typing, or sleeping, until
## the hit lands).
func claim(id: String) -> void:
	_take(id)


## A scene takes a person: busy, and out of the office's life while it plays (OfficeLife.let_go: a lounge game is
## called off, a smoke break ends, a walk stops where they are).
func _take(id: String) -> void:
	_busy[id] = true
	if life:
		life.let_go(id)


## In a scene now (an event, a beat, a meeting, a smack, a trip, the shop, a focus room): the office's life leaves
## them alone.
func is_busy(id: String) -> bool:
	return _busy.get(id, false)


## For OfficeSmack: the scene is over for this person; back to their presence, and their waiting events play.
func release(id: String) -> void:
	if _busy.get(id, false):
		_done(id)


## At their own desk and in no scene (asleep counts): a smack can land there and keep them for the daze. Someone in
## the office's life is at the desk only while they rest or nap there.
func at_desk(id: String) -> bool:
	var c: OfficeCharacter = office.characters.get(id)
	return c != null and not _busy.get(id, false) and not c.is_walking() and not c.dropping() and not (smack and smack.busy(id)) \
		and not (life and life.away_from_desk(id))


## Free to walk over and swing: at the desk, awake, around.
func can_swing(id: String) -> bool:
	return _free(id)


## Walks a person along the office's routes; true when they got there and are still in the office.
func walk_to(c: OfficeCharacter, to: Vector3) -> bool:
	return await _walk(c, to)


## Walks a person back to their seat, then frees them.
func send_home(c: OfficeCharacter) -> void:
	_go_home(c)


func home_of(c: OfficeCharacter) -> Vector3:
	return _home(c)


## Feel C: loud pops.
func juicy() -> bool:
	return _juice() >= 2


func first_name(id: String) -> String:
	return _name(id).get_slice(" ", 0)


## An event's short line for its pop (the web's "what"), unless it is redacted: at most 60 characters.
func _what(ev: Dictionary) -> String:
	if ev.get("redacted", false):
		return ""
	var t := String(ev.get("text", ev.get("subject", {}).get("title", ""))).strip_edges()
	return WorldWords.sentence_line(t, 60)


# ---- scores and waits: level-ups, penalties, "Unblocked 🙌" ----

func _note_scores() -> void:
	for id: String in Feed.snapshot.get("scores", {}):
		var sc := Feed.score(id)
		_levels[id] = int(sc.get("level", {}).get("n", 0))
		_penalties[id] = int(sc.get("penalties", 0))


## New scores: a higher level plays a level-up, more penalty points a loss (with the person who waits the longest
## on them looking on). The first scores only note where everyone stands.
func _check_scores() -> void:
	for id: String in Feed.snapshot.get("scores", {}):
		var sc := Feed.score(id)
		var n := int(sc.get("level", {}).get("n", 0))
		var pen := int(sc.get("penalties", 0))
		if _levels.has(id) and n > int(_levels[id]):
			_on_event({"kind": "level_up", "actor": id, "level": sc.get("level", {})})
		if _penalties.has(id) and pen > int(_penalties[id]):
			var waiter := _longest_waiter_on(id)
			_on_event({"kind": "penalty", "actor": id, "targets": [waiter] if not waiter.is_empty() else [],
				"score": {"person": id, "xp": -(pen - int(_penalties[id]))}})
		_levels[id] = n
		_penalties[id] = pen


## The person whose open wait on `id` costs the most so far, or "".
func _longest_waiter_on(id: String) -> String:
	var best := ""
	var most := -1.0
	for w: Dictionary in Feed.waits():
		if not (w.get("to", []) as Array).has(id):
			continue
		var cost := float(w.get("penalty", {}).get("now", 0))
		if cost > most:
			most = cost
			best = String(w.get("from", ""))
	return best


## A person whose longest wait was red (over 48 h) and no longer is cheers: "Unblocked 🙌".
func _check_waits() -> void:
	if office == null:
		return
	for id: String in office.characters:
		var h := _longest_wait_h(id)
		var was := float(_wait_h.get(id, h))
		_wait_h[id] = h
		var c: OfficeCharacter = office.characters[id]
		if was > RED_WAIT_H and h <= RED_WAIT_H and not _busy.get(id, false) and not c.asleep:
			c.do_act("cheer", 1.2)
			if _banter():
				c.say("Unblocked 🙌", SAY_S)


func _longest_wait_h(id: String) -> float:
	var now := Feed.now()
	var h := 0.0
	for w: Dictionary in Feed.waits_by(id):
		h = maxf(h, (now - Feed.parse_time(String(w.get("since", "")))) / 3600.0)
	return h


# ---- the office's flags, event lines and scheduled scenes (spec/docs/model.md, "Scenes") ----
# office.features.ambient_banter (default on): the canned lines; idle_trips (default on): the office's life (OfficeLife)
# and the smacks for show; event_scenes (default off): the fuller staging of events (act_event). Beats: scenes the server
# schedules (feed `beats`, spec/v0/feed.schema.json#/$defs/beat), each played once (_beat_tick).

const BEAT_STALE_S := 30.0      ## a beat first found due more than this after its play_at is skipped
## a beat whose people are asleep or busy waits this long from when it was first found due (also past BEAT_STALE_S),
## then is dropped
const BEAT_DEFER_MAX_S := 20.0
const BEAT_LINE_S := 3.8


func _banter() -> bool:
	return Feed.feature("ambient_banter", true)


## An event's own lines (`speech`: at most 4, each one line of at most 140 characters, said in turn by the actor and
## the target), and none for a redacted event: the viewer may not read what it was about (spec/docs/privacy.md,
## item 2), as _what leaves out its text.
func _speech(ev: Dictionary) -> PackedStringArray:
	if ev.get("redacted", false):
		return PackedStringArray()
	return _clean_lines(ev.get("speech", []))


## An event gets the fuller staging (act_event) when it asks for it, with a `scene` this client knows or `speech` the
## viewer may read, or when the office turns on office.features.event_scenes (off by default: events play as ever).
func _staged(ev: Dictionary, speech: PackedStringArray) -> bool:
	return not speech.is_empty() or _str(ev.get("scene", "")) in SCENES or Feed.feature("event_scenes", false)


## A server's lines as the office says them: at most 4, each on one line (WorldWords.sentence_line: a new line, a tab
## or another control character is a space; a direction mark stays, and the other direction controls go) of at most
## 140 characters, the empty ones left out.
static func _clean_lines(raw: Variant) -> PackedStringArray:
	var out := PackedStringArray()
	if typeof(raw) != TYPE_ARRAY:
		return out
	for item: Variant in raw:
		var s := WorldWords.sentence_line(_str(item), 140)
		if not s.is_empty() and out.size() < 4:
			out.append(s)
	return out


## A beat's topic as the office shows it (the meeting room's screen, the whiteboard's pop): one line (as
## _clean_lines) of at most 90 characters.
static func _clean_topic(raw: Variant) -> String:
	return WorldWords.sentence_line(_str(raw), 90)


## A server's field as text: itself when it is text, else "" (in Godot, String() of a number, a list or null is a
## script error).
static func _str(v: Variant) -> String:
	return String(v) if v is String or v is StringName else ""


## A beat's id as the office keeps it (played, waiting): its text without spaces at the ends; "" when it has none.
static func _beat_id(b: Dictionary) -> String:
	return _str(b.get("id", "")).strip_edges()


## Pure scheduler helper (also unit-tested): picks beats due at `now_unix` and returns
## {ready: Array[Dictionary], expired: PackedStringArray, invalid: PackedStringArray} without mutating state: the
## beats not played that are due (by their time), the ones found due more than `stale_s` late (but those in `waiting`,
## which wait their own time: _beat_tick), and the ones whose play_at is not a time (Feed.is_time).
static func select_due_beats(beats: Array, now_unix: float, played: Dictionary, stale_s := BEAT_STALE_S,
		waiting: Dictionary = {}) -> Dictionary:
	var ready: Array[Dictionary] = []
	var expired := PackedStringArray()
	var invalid := PackedStringArray()
	for raw: Variant in beats:
		if typeof(raw) != TYPE_DICTIONARY:
			continue
		var b: Dictionary = raw
		var id := _beat_id(b)
		if id.is_empty() or played.has(id):
			continue
		var when := _str(b.get("play_at", ""))
		if not Feed.is_time(when):
			invalid.append(id)
			continue
		var at := Feed.parse_time(when)
		if at > now_unix:
			continue
		if now_unix - at > stale_s and not waiting.has(id):
			expired.append(id)
		else:
			ready.append(b)
	ready.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return Feed.parse_time(_str(a.get("play_at", ""))) < Feed.parse_time(_str(b.get("play_at", ""))))
	return {"ready": ready, "expired": expired, "invalid": invalid}


func _beat_tick(delta: float) -> void:
	_beat_check_in -= delta
	if _beat_check_in > 0.0:
		return
	_beat_check_in = 0.5
	var beats := Feed.beats()
	if not _beat_defer.is_empty():
		_forget_unlisted(beats)
	if beats.is_empty():
		return
	var now := Feed.now()
	# Prune old played ids so the map stays small over multi-hour sessions.
	if _played_beats.size() > 256:
		for bid: String in _played_beats.keys():
			if now - float(_played_beats[bid]) > 1800.0:
				_played_beats.erase(bid)
	var picked := select_due_beats(beats, now, _played_beats, BEAT_STALE_S, _beat_defer)
	for bad_id: String in picked["invalid"]:
		_played_beats[bad_id] = now   # dropped once, not read again
		push_warning("director: beat %s has no valid play_at (a UTC time ending in Z); it is dropped" % bad_id)
	for exp_id: String in picked["expired"]:
		_played_beats[exp_id] = now
		_beat_defer.erase(exp_id)
	for b: Dictionary in picked["ready"]:
		var bid := _beat_id(b)
		var actor := Feed.shown_for(_str(b.get("actor", "")))
		if actor.is_empty() or not office.characters.has(actor):
			_played_beats[bid] = now
			_beat_defer.erase(bid)
			continue
		var target := Feed.shown_for(_str(b.get("target", "")))
		if target == actor:
			target = ""
		var actor_free := _free(actor)
		var target_free := target.is_empty() or not office.characters.has(target) or _free(target)
		if not actor_free or not target_free:
			var first_defer := float(_beat_defer.get(bid, now))
			if not _beat_defer.has(bid):
				_beat_defer[bid] = first_defer
			if now - first_defer > BEAT_DEFER_MAX_S:
				_played_beats[bid] = now
				_beat_defer.erase(bid)
			continue
		_played_beats[bid] = now
		_beat_defer.erase(bid)
		_play_beat(b, actor, target)
		break   # at most one new curated beat starts per tick so scenes stay readable


## The waiting beats that `beats` (a new list: a snapshot or a live replace) leaves out stop waiting: their ids leave
## _beat_defer (the ids played stay in _played_beats).
func _forget_unlisted(beats: Array) -> void:
	var listed := {}
	for raw: Variant in beats:
		if typeof(raw) == TYPE_DICTIONARY:
			listed[_beat_id(raw)] = true
	for bid: String in _beat_defer.keys():
		if not listed.has(bid):
			_beat_defer.erase(bid)


## `lines` said in turn: the actor `a` the first, the third, and `b` the others (`a` all of them without `b`). Someone
## asleep says nothing: their turns are left out.
func _play_exchange(a: OfficeCharacter, b: OfficeCharacter, lines: PackedStringArray) -> void:
	for i in lines.size():
		if not _ok(a):
			return
		var theirs := i % 2 == 1 and _ok(b)
		if theirs and b.asleep:
			continue
		var speaker: OfficeCharacter = b if theirs else a
		speaker.do_act("talk", 1.8)
		speaker.say(lines[i], BEAT_LINE_S)
		await _wait(3.2 if i < lines.size() - 1 else 2.6)


func _play_whiteboard_scene(c: OfficeCharacter, tc: OfficeCharacter, lines: PackedStringArray, topic := "", coins := 0, xp := 0) -> void:
	var board := _whiteboard()
	if board.is_empty():
		if coins > 0 or xp > 0:
			await _plain_reward(c, coins, xp, topic)
		return
	_begin(c)
	var partner: OfficeCharacter = tc if (tc != null and _free(tc.person_id)) else null
	if partner != null:
		_begin(partner)
	var spot_a: Vector3 = board["position"] + board["along"] * (-0.45 if partner != null else randf_range(-0.7, 0.7))
	if partner != null:
		var spot_b: Vector3 = board["position"] + board["along"] * 0.45
		_walk_and_face_board(partner, spot_b, float(board["facing"]))
	if not await _walk(c, spot_a):
		if partner != null and _ok(partner):
			_go_home(partner)
		return
	c.rotation.y = board["facing"]
	c.do_act("talk", 2.2)
	if not topic.is_empty() and coins == 0 and xp == 0:
		office.fx.pop(c, "📝 Whiteboard", WorldWords.sentence_line(topic, 60), "up", false)
	if not lines.is_empty():
		await _play_exchange(c, partner, lines)
	else:
		await _wait(2.2)
	if _ok(c) and (coins > 0 or xp > 0):
		_reward(c, coins, xp, topic)
	if partner != null and _ok(partner):
		_go_home(partner)
	_go_home(c)


func _walk_and_face_board(c: OfficeCharacter, spot: Vector3, facing: float) -> void:
	if await _walk(c, spot) and _ok(c):
		c.rotation.y = facing


func _play_beat(beat: Dictionary, actor: String, target: String) -> void:
	var c: OfficeCharacter = office.characters.get(actor)
	if c == null:
		return
	var tc: OfficeCharacter = office.characters.get(target) if not target.is_empty() else null
	var scene := _str(beat.get("scene", "talk"))
	# a redacted beat (the viewer may not read what it came from: spec/docs/privacy.md, item 2) plays without its
	# lines and topic, even when a server sent them
	var lines := PackedStringArray()
	var topic := ""
	if not beat.get("redacted", false):
		lines = _clean_lines(beat.get("lines", []))
		topic = _clean_topic(beat.get("topic", ""))
	Bench.trace("beat %s %s (%s -> %s)" % [_beat_id(beat), scene, actor, target])
	match scene:
		"visit":
			if tc == null:
				await _play_desk_beat(c, null, lines)
				return
			_begin(c)
			_trip_ok_at[target] = maxf(float(_trip_ok_at.get(target, 0.0)), _t + 14.0)
			await _visit(c, tc, "talk", 2.8, lines)
			_done(actor)
		"whiteboard":
			await _play_whiteboard_scene(c, tc, lines, topic)
		"meeting":
			if tc != null and _start_meeting(actor, target, {}, lines, topic):
				return
			if tc != null:
				_begin(c)
				await _visit(c, tc, "talk", 2.8, lines)
				_done(actor)
			else:
				await _play_desk_beat(c, null, lines)
		"coffee":
			var kitchen := office.room("kitchen")
			var spots: Array = kitchen.get("spots", [])
			if spots.is_empty():
				await _play_desk_beat(c, tc, lines)
				return
			_begin(c)
			var spot := _v3(spots[0]) + Vector3(randf_range(-0.2, 0.2), 0, 0)
			var middle := _room_middle(kitchen, spot)
			var partner: OfficeCharacter = tc if (tc != null and _free(tc.person_id) and spots.size() >= 2) else null
			if partner != null:
				_begin(partner)
				_walk_coffee_partner(partner, _v3(spots[1]), middle)
			if not await _walk(c, spot):
				if partner != null and _ok(partner):
					_go_home(partner)
				return
			_turn_to(c, partner.global_position if partner != null and _ok(partner) else middle)
			c.do_act("sip", 2.0)
			office.fx.puff(Vector3(middle.x, spot.y + 1.6, middle.z), Color.WHITE, 6, 0.5, 0.06)
			if not lines.is_empty():
				await _play_exchange(c, partner, lines)
			else:
				await _wait(2.2)
			if partner != null and _ok(partner):
				_go_home(partner)
			_go_home(c)
		"terrace":
			var terrace := office.room("terrace")
			var spots: Array = terrace.get("spots", [])
			if spots.is_empty():
				await _play_desk_beat(c, tc, lines)
				return
			_begin(c)
			var spot := _v3(spots[0]) + Vector3(randf_range(-0.25, 0.25), 0, randf_range(-0.15, 0.15))
			var partner: OfficeCharacter = tc if (tc != null and _free(tc.person_id) and spots.size() >= 2) else null
			if partner != null:
				_begin(partner)
				_walk_terrace_partner(partner, _v3(spots[1]))
			if not await _walk(c, spot):
				if partner != null and _ok(partner):
					_go_home(partner)
				return
			if partner != null and _ok(partner):
				_turn_to(c, partner.global_position)
			else:
				c.rotation.y = randf_range(-0.6, 0.6)
			c.do_act("sip", 2.0)
			if not lines.is_empty():
				await _play_exchange(c, partner, lines)
			else:
				await _wait(3.0)
			if partner != null and _ok(partner):
				_go_home(partner)
			_go_home(c)
		"celebrate":
			_begin(c)
			c.do_act("cheer", 1.4)
			office.fx.confetti(c.global_position, 45)
			if not lines.is_empty():
				c.say(lines[0], BEAT_LINE_S)
			if tc != null and _ok(tc) and lines.size() > 1:
				await _wait(1.6)
				if _ok(tc) and _free(tc.person_id):
					tc.look_at_point(c.global_position + Vector3(0, 1.0, 0), 0.9)
					tc.do_act("cheer", 1.2)
					tc.say(lines[1], BEAT_LINE_S)
			await _wait(2.6)
			if tc != null and _ok(tc):
				tc.look_at_point(Vector3.ZERO, 0.0)
			_done(actor)
		_:
			await _play_desk_beat(c, tc, lines)


func _walk_coffee_partner(c: OfficeCharacter, spot: Vector3, middle: Vector3) -> void:
	if await _walk(c, spot) and _ok(c):
		_turn_to(c, middle)
		c.do_act("sip", 2.0)


func _walk_terrace_partner(c: OfficeCharacter, spot: Vector3) -> void:
	if await _walk(c, spot) and _ok(c):
		c.rotation.y = randf_range(-0.6, 0.6)
		c.do_act("sip", 2.0)


func _play_desk_beat(c: OfficeCharacter, tc: OfficeCharacter, lines: PackedStringArray) -> void:
	_begin(c)
	if tc != null and _ok(tc):
		c.look_at_point(tc.global_position + Vector3(0, 1.0, 0), 0.9)
		tc.look_at_point(c.global_position + Vector3(0, 1.0, 0), 0.8)
	if not lines.is_empty():
		await _play_exchange(c, tc, lines)
	else:
		c.do_act("talk", 2.0)
		await _wait(2.0)
	if tc != null and _ok(tc):
		tc.look_at_point(Vector3.ZERO, 0.0)
	if _ok(c):
		c.look_at_point(Vector3.ZERO, 0.0)
	_done(c.person_id)


# ---- helpers ----

## Waits `s` seconds of office time (slow motion slows it) on a Timer of this node: when the office closes, the
## scene waiting here ends with it instead of waking up in a freed office.
func _wait(s: float) -> void:
	var t := Timer.new()
	t.one_shot = true
	t.wait_time = maxf(s, 0.001)
	add_child(t)
	t.start()
	await t.timeout
	t.queue_free()


## Walks a person to a point along the office's routes; true when they got there and are still in the office.
func _walk(c: OfficeCharacter, to: Vector3) -> bool:
	if not _ok(c):
		return false
	c.settle_turn = false
	c.at_desk = false
	c.walk_to(office.route(c.global_position, to))
	await c.arrived
	return _ok(c)


## Back to the seat, then free. Someone who joins the office's life is free where they are: the life places them.
func _go_home(c: OfficeCharacter) -> void:
	if life and _ok(c) and life.joins(c.person_id):
		_done(c.person_id)
		return
	if await _walk(c, _home(c)):
		_done(c.person_id)


## Farther than a step from their seat (a scene ended elsewhere).
func _away_from_seat(id: String) -> bool:
	var c: OfficeCharacter = office.characters.get(id)
	if c == null:
		return false
	var d := c.global_position - _home(c)
	return Vector2(d.x, d.z).length() > 0.3 or absf(d.y) > 1.0


func _ok(c: OfficeCharacter) -> bool:
	return c != null and is_instance_valid(c) and c.is_inside_tree() and office.characters.get(c.person_id) == c


func _home(c: OfficeCharacter) -> Vector3:
	return c.get_meta("seat", {}).get("position", c.global_position)


func _turn_to(c: OfficeCharacter, p: Vector3) -> void:
	var d := p - c.global_position
	if Vector2(d.x, d.z).length() > 0.01:
		c.rotation.y = atan2(d.x, d.z)


func _face_later(c: OfficeCharacter, expr: String, after: float, hold: float) -> void:
	await _wait(after)
	if _ok(c):
		c.set_expression(expr, false, hold)


## The person's line: their tagline from the feed, else their character's.
func line_of(c: OfficeCharacter) -> String:
	var t := String(Feed.person(c.person_id).get("tagline", ""))
	return t if not t.is_empty() else String(c.def.get("tagline", ""))


func _name(id: String) -> String:
	return String(Feed.person(id).get("name", id))


func _level(id: String) -> int:
	return int(Feed.score(id).get("level", {}).get("n", 1))


## The web's wait ages: minutes under an hour, hours under a day, then days.
static func age_text(s: float) -> String:
	if s < 3600.0:
		return "%dm" % maxi(1, roundi(s / 60.0))
	if s < 86400.0:
		return "%dh" % roundi(s / 3600.0)
	return "%dd" % roundi(s / 86400.0)


## Where to stand at the whiteboard (_whiteboard), for the office's life.
func whiteboard() -> Dictionary:
	return _whiteboard()


## Where to stand at the whiteboard: 1.4 m in front of its sign, on its floor, facing it; `along` runs along it.
## {} when the layout has none on a floor this office shows.
func _whiteboard() -> Dictionary:
	var s := office.sign_of("whiteboard")
	if s.is_empty():
		return {}
	var n := _v3(s.get("normal", [0, 0, 1]))
	n.y = 0.0
	n = n.normalized() if n.length() > 0.01 else Vector3(0, 0, 1)
	var p := _v3(s.get("position", [0, 0, 0]))
	var floor_y := 0.0
	for fl: Dictionary in office.layout.get("floors", []):
		var y := float(fl.get("level_y", 0.0))
		if y <= p.y and y > floor_y:
			floor_y = y
	var at := Vector3(p.x, floor_y, p.z) + n * 1.39
	if not office.shows(at):
		return {}
	return {"position": at, "facing": atan2(-n.x, -n.z), "along": Vector3(n.z, 0, -n.x)}


## The middle of a room at the height of `near` (where a person there looks), or `near` itself.
static func _room_middle(r: Dictionary, near: Vector3) -> Vector3:
	var b: Array = r.get("bounds", [])
	if b.size() != 2:
		return near
	return Vector3((float(b[0][0]) + float(b[1][0])) * 0.5, near.y, (float(b[0][2]) + float(b[1][2])) * 0.5)


static func _v3(a: Variant) -> Vector3:
	if a is Vector3:
		return a
	var arr: Array = a
	return Vector3(float(arr[0]), float(arr[1]), float(arr[2])) if arr.size() == 3 else Vector3.ZERO
