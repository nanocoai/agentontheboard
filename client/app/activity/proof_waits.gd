class_name ProofWaits
extends RefCounted
## What the feed tells the viewer of proofs on the board (spec/docs/board.md, Who hears of it; feed.schema.json,
## activity.<viewer>.proofs): the ones held for the viewer's own Approve, where the viewer's own stand, and the app's words
## for both. Only in a world that counts activity, and only the viewer's; a feed without it (an office, a guest, a server
## from before it) gives empty lists. A proof with a field that is not what the spec says is left out: an app does not
## trust a feed for it.
##
## The HUD keeps one of these for what is new (follow, take_news): a proof that comes in while the person is there, and one
## of their own that counts now, was rejected, or waits for a teammate after its check, each said once. A reconnect says
## nothing again. An own proof decided while the app was closed is said at the next start (waited: the proofs that waited
## when the app last looked, on this device).

const APPROVE_MAX := 50
const MINE_MAX := 10
## An own proof that still waits: for its check, or for a teammate's approval.
const WAITS := ["checking", "held"]
const STATES := ["checking", "held", "approved", "rejected"]
## Where the app keeps which own proofs waited (AppSettings): a person in a world -> their threads.
const KEPT := "proofs"

var _who := "-"            ## whose proofs these are: the world and the person (_key); "-" before the first feed
var _asked := {}           ## the threads the viewer was asked about already (said, or there when the app opened)
var _states := {}          ## the viewer's own proofs: thread -> state, when the feed last said
var _new_asks: Array[String] = []
var _new_mine: Array[String] = []
var _sig := ""


# --- the feed ----------------------------------------------------------------------------------------------------

## The proofs that wait for the viewer's Approve, the first posted first: [{thread, person, minutes, kind, date, source, at}].
static func to_approve() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for p in _list("approve", APPROVE_MAX):
		if not String(p["person"]).is_empty():
			out.append(p)
	return out


## The viewer's own proofs of the days that still pay, the last posted first: [{thread, state, minutes, kind, date, source,
## at, counted_minutes?, approved_by?}].
static func mine() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for p in _list("mine", MINE_MAX):
		if p["state"] in STATES:
			out.append(p)
	return out


## The viewer's own proofs that wait for a teammate's approval.
static func mine_held() -> Array[Dictionary]:
	return mine().filter(func(p: Dictionary) -> bool: return p["state"] == "held")


## Whether the proof of this thread waits for the viewer's Approve.
static func waits_on_me(thread: String) -> bool:
	return to_approve().any(func(p: Dictionary) -> bool: return p["thread"] == thread)


## How the viewer's own proof of this thread stands: "checking", "held", "approved", "rejected"; "" when the feed does not
## say (somebody else's, deleted, its day pays no more, a server from before the field).
static func state_of(thread: String) -> String:
	for p in mine():
		if p["thread"] == thread:
			return p["state"]
	return ""


## The proof that an open panel shows (`thread`, as the board answered it), when it stands there as the feed has it: the
## person sees it and needs no message. "" while the panel still shows how it stood before.
static func shown(thread: Dictionary) -> String:
	var id := BoardState.text_of(thread.get("id"))
	var state := BoardState.text_of(BoardState.proof_of(thread).get("state"))
	return id if state == ("held" if waits_on_me(id) else state_of(id)) else ""


## Both lists in one string: it changes when a proof comes, waits, counts or is rejected.
static func signature() -> String:
	var parts := PackedStringArray([OfficeActions.me()])
	for p in to_approve():
		parts.append("a:" + String(p["thread"]))
	for p in mine():
		parts.append("%s:%s" % [p["state"], p["thread"]])
	return "|".join(parts)


static func _list(key: String, most: int) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var me := OfficeActions.me()
	var v: Variant = Feed.snapshot.get("activity")
	for step: String in [me, "proofs", key]:
		v = (v as Dictionary).get(step) if v is Dictionary and not me.is_empty() else null
	for p: Variant in v if v is Array else []:
		if out.size() >= most:
			break
		var one := _clean(p)
		if not one.is_empty():
			out.append(one)
	return out


## A proof of the feed with every field as the spec has it, or {} without a thread or its minutes.
static func _clean(v: Variant) -> Dictionary:
	if not v is Dictionary:
		return {}
	var d: Dictionary = v
	var minutes := BoardState.number_of(d.get("minutes"))
	var thread := BoardState.text_of(d.get("thread"))
	if thread.is_empty() or minutes < 1:
		return {}
	var out := {"thread": thread, "minutes": minutes, "kind": BoardState.text_of(d.get("kind")), "date": BoardState.text_of(d.get("date")),
		"source": BoardState.text_of(d.get("source")), "at": BoardState.text_of(d.get("at")), "person": BoardState.text_of(d.get("person")),
		"state": BoardState.text_of(d.get("state"))}
	if BoardState.number_of(d.get("counted_minutes"), -1) >= 0:
		out["counted_minutes"] = BoardState.number_of(d.get("counted_minutes"))
	if not BoardState.text_of(d.get("approved_by")).is_empty():
		out["approved_by"] = BoardState.text_of(d.get("approved_by"))
	return out


# --- words -------------------------------------------------------------------------------------------------------

## "45 min of padel": a proof in a sentence, as its thread's title has it.
static func what(p: Dictionary) -> String:
	return Hebrew.say("%d min of %s") % [BoardState.number_of(p.get("minutes")), kind_words(BoardState.text_of(p.get("kind")))]


## A kind of activity inside a sentence, as the server says it: "padel", "martial arts", and "activity" for any other.
static func kind_words(kind: String) -> String:
	return Hebrew.say(String(ActivityKinds.NAMES[kind])).to_lower() if ActivityKinds.NAMES.has(kind) and kind != "other" else Hebrew.say("activity")


## A proof that waits for the viewer, and what to do: "Ben's 45 min of padel: look and approve". Without a photo there is
## nothing to look at: "Ben's 45 min of padel, no photo: can you confirm it?"
static func ask_words(p: Dictionary) -> String:
	return WorldWords.sentence(Hebrew.say("%s's %s") % [WorldWords.name_in(Words.name_of(String(p["person"]))), what(p)]
		+ Hebrew.say(", no photo: can you confirm it?" if p["source"] == "peer" else ": look and approve"))


## The viewer's own proof that waits: "Your 45 min of padel waits for approval".
static func held_words(p: Dictionary) -> String:
	return Hebrew.say("Your %s waits for approval") % what(p)


# --- what is new -------------------------------------------------------------------------------------------------

## Reads the feed as it is now. True when a proof came, waits, counts or was rejected since the last time.
func follow() -> bool:
	var key := _key()
	var first := key != _who
	if first:   # the app opened, or another person signed in: what is there now is no news
		_who = key
		_asked.clear()
		_states.clear()
		_new_asks.clear()
		_new_mine.clear()
	for p in to_approve():
		var t := String(p["thread"])
		if not _asked.has(t):
			_asked[t] = true
			if not first:
				_new_asks.append(t)
	var waited: Variant = AppSettings.get_value(KEPT, key, PackedStringArray()) if first else PackedStringArray()
	var own := mine()
	for p in own:
		var t := String(p["thread"])
		var s := String(p["state"])
		var before := String(_states.get(t, ""))
		if first and waited is PackedStringArray and t in waited:
			before = "held"
		if s != before and not before.is_empty() and not t in _new_mine:
			_new_mine.append(t)
		_states[t] = s
	if not own.is_empty() or (waited is PackedStringArray and not (waited as PackedStringArray).is_empty()):
		_keep(key, own)
	var sig := signature()
	var changed := sig != _sig
	_sig = sig
	return changed


func has_news() -> bool:
	return not _new_asks.is_empty() or not _new_mine.is_empty()


## The person sees these on the panel that is open: no message for them. `thread`: that one proof ("" none); `asks`, `own`:
## all that wait for them, all of their own.
func seen(thread := "", asks := false, own := false) -> void:
	_new_asks.erase(thread)
	_new_mine.erase(thread)
	if asks:
		_new_asks.clear()
	if own:
		_new_mine.clear()


## What is new, as messages for the person: [{text, kind (Toasts)}]. Only what is still so: a proof that somebody approved
## meanwhile is no news. A burst is one message.
func take_news() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var asks := to_approve().filter(func(p: Dictionary) -> bool: return p["thread"] in _new_asks)
	if asks.size() == 1:
		out.append({"text": "📸  " + ask_words(asks[0]), "kind": "coins"})
	elif asks.size() > 1:
		out.append({"text": WorldWords.of("📸  %d proofs wait for your approval", [asks.size()]), "kind": "coins"})
	var own := mine().filter(func(p: Dictionary) -> bool: return p["thread"] in _new_mine and p["state"] != "checking")
	if own.size() > 2:
		out.append({"text": WorldWords.of("📸  News of %d of your proofs: see My activity", [own.size()]), "kind": "info"})
	else:
		for p: Dictionary in own:
			out.append(_own_news(p))
	_new_asks.clear()
	_new_mine.clear()
	return out


static func _own_news(p: Dictionary) -> Dictionary:
	match String(p["state"]):
		"approved":
			if p.has("approved_by"):
				return {"text": WorldWords.sentence(Hebrew.say("✅  %s approved your %s") % [WorldWords.name_in(Words.name_of(String(p["approved_by"]))), what(p)]), "kind": "ok"}
			return {"text": Hebrew.say("✅  Your %s counts now") % what(p), "kind": "ok"}
		"rejected":
			return {"text": Hebrew.say("Your %s was rejected: it does not count") % what(p), "kind": "bad"}
	return {"text": "⏳  " + held_words(p), "kind": "info"}


## Keeps which of the viewer's own proofs wait, for the app's next start.
static func _keep(key: String, own: Array[Dictionary]) -> void:
	var waiting := PackedStringArray()
	for p in own:
		if p["state"] in WAITS:
			waiting.append(String(p["thread"]))
	if AppSettings.get_value(KEPT, key, PackedStringArray()) != waiting:
		AppSettings.set_value(KEPT, key, waiting)


static func _key() -> String:
	return "%s/%s" % [BoardState.text_of(Feed.office().get("id")), OfficeActions.me()]
