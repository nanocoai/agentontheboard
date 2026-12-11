class_name ActivityApi
extends RefCounted
## Real activity in a sport world as the app sends it (spec/docs/activity.md, spec/v0/activity.schema.json): the
## phone's daily summaries for POST /v0/activity, checked against the server's limits, and proof posts on the board
## (spec/docs/board.md, Proof). The requests go through Link.request and Link.board (the person's own sign-in); an
## answer reads as BoardApi.result (the same {"error": {code, message}} as the board).

const PATH := "/v0/activity"
const PROOFS := "/proofs"
const SOURCE := "health_connect"
const MAX_DAYS := 35
const MAX_SESSIONS := 20
const MAX_MINUTES := 1440
const MAX_DISTANCE_M := 500000
const HR_MIN := 30
const HR_MAX := 230
const PROOF_MAX_MINUTES := 300
const PROOF_TEXT := 2000
## A photo for a proof: at most this many bytes as the app sends it (the server takes 5 MB; the phone's photo is a
## JPEG of at most 2,048 pixels, far smaller).
const PROOF_PHOTO_BYTES := 5 * 1024 * 1024


## Whether the open world counts real activity (the feed's office.world.activity).
static func counts(office: Dictionary) -> bool:
	var w: Variant = office.get("world")
	return typeof(w) == TYPE_DICTIONARY and bool((w as Dictionary).get("activity", false))


## The world's theme ("office" when the feed says none).
static func theme(office: Dictionary) -> String:
	var w: Variant = office.get("world")
	return String((w as Dictionary).get("theme", "office")) if typeof(w) == TYPE_DICTIONARY else "office"


## The world's date now ("YYYY-MM-DD"): UTC plus the world's offset (office.utc_offset_minutes and its next change,
## as OfficeClock), or this device's date when the feed gives no offset.
static func world_today(office: Dictionary, now: float) -> String:
	if typeof(office.get("utc_offset_minutes")) != TYPE_FLOAT and typeof(office.get("utc_offset_minutes")) != TYPE_INT:
		return Time.get_date_string_from_system()
	var off := float(office["utc_offset_minutes"])
	var change: Variant = office.get("utc_offset_change")
	if typeof(change) == TYPE_DICTIONARY and (change as Dictionary).has("utc_offset_minutes"):
		var at := Time.get_unix_time_from_datetime_string(String((change as Dictionary).get("at", "")).trim_suffix("Z"))
		if at > 0.0 and now >= at:
			off = float((change as Dictionary)["utc_offset_minutes"])
	return Time.get_date_string_from_unix_time(int(now + off * 60.0))


## The days a proof may be for, newest first ("YYYY-MM-DD"): today in the world's time and the pay_days - 1 days
## before (older proofs cannot pay). `today`: the world's date now.
static func proof_days(today: String, rules: Dictionary) -> PackedStringArray:
	var sport: Dictionary = rules.get("sport", {}) if typeof(rules.get("sport")) == TYPE_DICTIONARY else {}
	var n := clampi(int(sport.get("pay_days", 7)), 1, 14)
	var out := PackedStringArray()
	var t := Time.get_unix_time_from_datetime_string(today + "T12:00:00")
	for i in n:
		out.append(Time.get_date_string_from_unix_time(t - i * 86400))
	return out


## The body of POST /v0/activity for the plugin's days ([{date, active_minutes, sessions: [{kind, minutes,
## distance_m?, avg_hr?}]}], PhoneKit.health_read): Health Connect's kinds as the world's, and only what the server
## takes. A session under a minute is left out (the day's active minutes still count it); a day keeps its longest
## 20 sessions; a distance or heart rate out of range is left out. Days come oldest first, at most 35.
static func body(days: Array) -> Dictionary:
	var out: Array = []
	var seen := {}
	for d: Variant in days:
		if typeof(d) != TYPE_DICTIONARY:
			continue
		var day: Dictionary = d
		var date := String(day.get("date", ""))
		if not _is_date(date) or seen.has(date):
			continue
		seen[date] = true
		var sessions: Array = []
		var list: Variant = day.get("sessions", [])
		if typeof(list) == TYPE_ARRAY:
			for s: Variant in list:
				var one := session(s)
				if not one.is_empty():
					sessions.append(one)
		sessions.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a["minutes"]) > int(b["minutes"]))
		var row := {"date": date, "active_minutes": clampi(int(day.get("active_minutes", 0)), 0, MAX_MINUTES)}
		if not sessions.is_empty():
			row["sessions"] = sessions.slice(0, MAX_SESSIONS)
		out.append(row)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return String(a["date"]) < String(b["date"]))
	return {"source": SOURCE, "days": out.slice(maxi(0, out.size() - MAX_DAYS))}


## One session as the server takes it, or {} when it cannot be sent.
static func session(s: Variant) -> Dictionary:
	if typeof(s) != TYPE_DICTIONARY:
		return {}
	var minutes := int((s as Dictionary).get("minutes", 0))
	if minutes < 1:
		return {}
	var out := {"kind": ActivityKinds.from_health_connect(String((s as Dictionary).get("kind", "other"))),
		"minutes": mini(minutes, MAX_MINUTES)}
	var dist: Variant = (s as Dictionary).get("distance_m")
	if (typeof(dist) == TYPE_INT or typeof(dist) == TYPE_FLOAT) and float(dist) > 0.0 and float(dist) <= MAX_DISTANCE_M:
		out["distance_m"] = roundi(float(dist))
	var hr: Variant = (s as Dictionary).get("avg_hr")
	if (typeof(hr) == TYPE_INT or typeof(hr) == TYPE_FLOAT) and roundi(float(hr)) >= HR_MIN and roundi(float(hr)) <= HR_MAX:
		out["avg_hr"] = roundi(float(hr))
	return out


## The body of POST <board>/proofs: {date, minutes, kind, text?, image?} (image: the photo's bytes, sent as base64).
static func proof_body(date: String, minutes: int, kind: String, text: String, photo: PackedByteArray) -> Dictionary:
	var b := {"date": date, "minutes": clampi(minutes, 1, PROOF_MAX_MINUTES),
		"kind": kind if kind in ActivityKinds.KINDS else "other"}
	var t := text.strip_edges()
	if not t.is_empty():
		b["text"] = t.left(PROOF_TEXT)
	if not photo.is_empty():
		b["image"] = Marshalls.raw_to_base64(photo)
	return b


## The proof form's words on who reads the photo (GET <board>'s proof_checker; spec/docs/board.md, What players see):
## the world's manager (an admin's own AI: said before each photo to it), the AI service, or nobody (people approve
## it). `checker`: "unknown" until the board answered. `has_photo`: the form has a photo.
static func checker_words(checker: Variant, has_photo: bool) -> String:
	var by := String((checker as Dictionary).get("by", "")) if typeof(checker) == TYPE_DICTIONARY else ""
	if by == "agent":
		return "Here an admin's own AI reads proof photos and their text. It checks a photo mostly within 30 minutes." \
			+ ("" if has_photo else " Without a photo, a teammate confirms it.")
	if by == "ai":
		return "The check reads the minutes on the photo. The place it was taken is removed." if has_photo \
			else "A photo is checked in seconds. Without one, a teammate confirms it."
	if checker == null:
		return "A teammate or an admin approves it. The place the photo was taken is removed." if has_photo \
			else "A teammate or an admin approves each proof here."
	return "The place the photo was taken is removed." if has_photo else "Without a photo, a teammate confirms it."


## Who read or reads a proof's photo, when it is the world's manager: the name its admin gave it ("" otherwise).
static func _agent_of(v: Variant) -> String:
	if typeof(v) != TYPE_DICTIONARY or String((v as Dictionary).get("by", "")) != "agent":
		return ""
	return String((v as Dictionary).get("agent", "")).strip_edges().left(60)


## What a proof thread's `proof` says, for people: {state, title, text, colour}. state: checking, approved, held,
## rejected, deleted (spec/docs/board.md, What happens to it). A proof with the world's manager says so: while it waits
## ("Rosa's Claude, an admin's own AI, checks it, mostly within 30 minutes.") and once it read it ("Checked by …").
static func proof_state(proof: Dictionary) -> Dictionary:
	var state := String(proof.get("state", "checking"))
	var minutes := int(proof.get("minutes", 0))
	var counted := int(proof.get("counted_minutes", minutes))
	var check: Dictionary = proof.get("check", {}) if typeof(proof.get("check")) == TYPE_DICTIONARY else {}
	var reasons := PackedStringArray()
	if typeof(check.get("reasons")) == TYPE_ARRAY:
		for r: Variant in check["reasons"]:
			if typeof(r) == TYPE_STRING and not String(r).strip_edges().is_empty():
				reasons.append(String(r).strip_edges().left(300))
	var why := "\n".join(reasons)
	match state:
		"approved":
			var by: Variant = proof.get("approved_by")
			var who := ""
			if typeof(by) == TYPE_DICTIONARY:
				who = String((by as Dictionary).get("name", (by as Dictionary).get("id", "")))
			elif typeof(by) == TYPE_STRING:
				who = String(by)
			var head := "Counted: %d min" % counted
			var reader := _agent_of(proof.get("checked_by"))
			var read := ("Checked by %s." % reader) if not reader.is_empty() else "The check read it."
			var said := ("%s approved it." % who) if not who.is_empty() else (read if not check.is_empty() else "")
			return {"state": state, "title": head, "text": _join([said, why]), "colour": Ui.UP}
		"held":
			var held := String(proof.get("held_reason", "")).strip_edges().left(300)
			if held.is_empty():
				held = "It waits for a teammate or an admin to press Approve."
			var reused: Variant = proof.get("reused")
			if typeof(reused) == TYPE_DICTIONARY:
				held += " The photo looks like one posted on %s." % String((reused as Dictionary).get("date", "another day"))
			return {"state": state, "title": "Waiting for an Approve", "text": _join([held, why]), "colour": Ui.AMBER}
		"rejected":
			return {"state": state, "title": "Not counted", "text": _join(["An admin refused it.", why]), "colour": Ui.RED}
		"deleted":
			return {"state": state, "title": "Deleted", "text": "You deleted your activity, so it counts no more.",
				"colour": Ui.MUTED}
	var agent := _agent_of(proof.get("waits_for"))
	if not agent.is_empty():
		return {"state": "checking", "title": "Checking the photo…",
			"text": "%s, an admin's own AI, checks it, mostly within 30 minutes." % agent, "colour": Ui.CYAN}
	return {"state": "checking", "title": "Checking the photo…", "text": "This takes a few seconds.", "colour": Ui.CYAN}


## What an answer to POST /v0/activity says, for people ("Sent 7 days."), from BoardApi.result.
static func sent_words(r: Dictionary) -> String:
	if not bool(r.get("ok", false)):
		return failed_words(r)
	var data: Dictionary = r.get("data", {})
	var saved: Array = data.get("saved", []) if typeof(data.get("saved")) == TYPE_ARRAY else []
	var skipped: Array = data.get("skipped", []) if typeof(data.get("skipped")) == TYPE_ARRAY else []
	var s := "Sent %d day%s." % [saved.size(), "" if saved.size() == 1 else "s"]
	if not skipped.is_empty():
		s += " %d skipped." % skipped.size()
	return s


## Why a request about activity did not work, for people.
static func failed_words(r: Dictionary) -> String:
	match String(r.get("code", "")):
		"not_found":
			return "This world does not count activity."
		"unauthorized":
			return "You are signed out. Sign in again to send your activity."
		"rate_limited":
			var s := int(r.get("retry_s", 0))
			return "Sent too often. Try again in %s." % (("%d s" % s) if s > 0 and s < 120 else "a minute")
		"offline":
			return "Offline: the world did not answer. Your activity is sent the next time."
	var m := String(r.get("message", "")).strip_edges()
	return m if not m.is_empty() else "The world did not take it."


## Why Delete my activity did not work, for people: nothing was deleted, and nothing is tried again by itself.
static func delete_failed_words(r: Dictionary) -> String:
	match String(r.get("code", "")):
		"offline":
			return "Not deleted. Check your connection and try again."
		"unauthorized":
			return "Not deleted: you are signed out. Sign in again, then delete."
		"rate_limited":
			var s := int(r.get("retry_s", 0))
			return "Not deleted: too many tries. Try again in %s." % (("%d s" % s) if s > 0 and s < 120 else "a minute")
		"not_found":
			return "This world does not count activity, so it keeps none of yours."
	return "Not deleted. Try again."


static func _is_date(s: String) -> bool:
	if s.length() != 10 or s[4] != "-" or s[7] != "-":
		return false
	for i in [0, 1, 2, 3, 5, 6, 8, 9]:
		if not s[i].is_valid_int():
			return false
	return true


static func _join(parts: Array) -> String:
	var out := PackedStringArray()
	for p: Variant in parts:
		if not String(p).strip_edges().is_empty():
			out.append(String(p).strip_edges())
	return "\n".join(out)
