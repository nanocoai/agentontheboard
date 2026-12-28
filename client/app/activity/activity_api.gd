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


## What a minute of this source counts for in points, in percent (the feed's office.rules.sport.percent: photo, peer,
## health_connect): 100 when the world does not say.
static func percent(source: String) -> int:
	var rules: Variant = Feed.office().get("rules")
	var sport: Variant = (rules as Dictionary).get("sport") if typeof(rules) == TYPE_DICTIONARY else null
	var pct: Variant = (sport as Dictionary).get("percent") if typeof(sport) == TYPE_DICTIONARY else null
	var v: Variant = (pct as Dictionary).get(source) if typeof(pct) == TYPE_DICTIONARY else null
	return clampi(int(v), 0, 100) if typeof(v) == TYPE_INT or typeof(v) == TYPE_FLOAT else 100


## A proof's minutes as they count: "45 min", or "45 min at 70 %" where a minute of its source counts for less (a
## photo's, a teammate's word). The points say what is left of them ("Active 31 min (45 min at 70 %)", the server's
## line): the percent is said wherever a proof's minutes count, so that the two numbers meet.
static func counted(minutes: int, source: String) -> String:
	var pct := percent(source)
	return Hebrew.say("%d min") % minutes if pct == 100 else Hebrew.say("%d min at %d %%") % [minutes, pct]


## Why they count for less: "A photo's minutes count at 70 %."; "" where they count in full.
static func why_percent(source: String) -> String:
	var pct := percent(source)
	return "" if pct == 100 else Hebrew.say("%s count at %d %%.") % [Hebrew.say("A photo's minutes") if source == "photo" else Hebrew.say("Minutes on a teammate's word"), pct]


## A day as people say it: "Tue 8 Jan" (the text itself when it is no date).
static func day_name(date: String) -> String:
	var d := Time.get_datetime_dict_from_datetime_string(date + "T12:00:00", true) if _is_date(date) else {}
	if not d.has("weekday"):
		return date
	var months := ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
	return "%s %d %s" % [Hebrew.say(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][int(d["weekday"])]), int(d["day"]),
		Hebrew.say(months[clampi(int(d["month"]) - 1, 0, 11)])]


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


## The day the viewer joined this world, in its time: no day before it pays. "" where the feed does not say it, or names a
## day after today (the server decides then).
static func joined_day(today: String) -> String:
	var at := BoardState.text_of(Feed.person(OfficeActions.me()).get("joined_at"))
	if not Feed.is_time(at) or not Feed.office().has("utc_offset_minutes"):
		return ""
	var day := world_today(Feed.office(), Feed.parse_time(at))
	return day if day <= today else ""


## Why a newcomer may choose fewer days than the others, as the server says it too ("" when they were here before the
## first day that pays). `joined`: joined_day.
static func joined_words(today: String, rules: Dictionary, joined: String) -> String:
	if proof_days(today, rules, joined).size() == proof_days(today, rules).size():
		return ""
	return "You joined today: activity counts from today on." if joined == today \
		else Hebrew.say("You joined on %s: activity counts from that day on.") % day_name(joined)


## The days a proof may be for, newest first ("YYYY-MM-DD"): today in the world's time and the pay_days - 1 days
## before (older proofs cannot pay), but none before the person `joined`. `today`: the world's date now.
static func proof_days(today: String, rules: Dictionary, joined := "") -> PackedStringArray:
	var sport: Dictionary = rules.get("sport", {}) if typeof(rules.get("sport")) == TYPE_DICTIONARY else {}
	var n := clampi(int(sport.get("pay_days", 7)), 1, 14)
	var out := PackedStringArray()
	var t := Time.get_unix_time_from_datetime_string(today + "T12:00:00")
	for i in n:
		var day := Time.get_date_string_from_unix_time(t - i * 86400)
		if i > 0 and day < joined:
			break
		out.append(day)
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
		return WorldWords.of("Here an admin's own AI reads proof photos and their text. It checks a photo mostly within 30 minutes.") \
			+ ("" if has_photo else Hebrew.say(" Without a photo, a teammate confirms it."))
	if by == "ai":
		return "The check reads the minutes on the photo. The place it was taken is removed." if has_photo \
			else "A photo is checked in seconds. Without one, a teammate confirms it."
	if checker == null:
		return "A teammate or an admin approves it. The place the photo was taken is removed." if has_photo \
			else WorldWords.of("A teammate or an admin approves each proof here.")
	return Hebrew.say("The place the photo was taken is removed.") if has_photo else "Without a photo, a teammate confirms it."


## Who read or reads a proof's photo, when it is the world's manager: the name its admin gave it ("" otherwise).
static func _agent_of(v: Variant) -> String:
	if typeof(v) != TYPE_DICTIONARY or BoardState.text_of((v as Dictionary).get("by")) != "agent":
		return ""
	return BoardState.text_of((v as Dictionary).get("agent")).strip_edges().left(60)


## What a proof thread's `proof` says, for people: {state, title, said, why, text, colour}. state: checking, approved,
## held, rejected, deleted (spec/docs/board.md, What happens to it); said: who decided, or what it waits for; why: what
## the check said about the photo, a line each; text: both. `yours`: the one who reads it posted it. A proof with the
## world's manager says so: while it waits ("Rosa's Claude, an admin's own AI, checks it, mostly within 30 minutes.") and
## once it read it ("Checked by …").
static func proof_state(proof: Dictionary, yours := true) -> Dictionary:
	var check: Dictionary = proof.get("check", {}) if typeof(proof.get("check")) == TYPE_DICTIONARY else {}
	var reasons := PackedStringArray()
	for r: Variant in check["reasons"] if typeof(check.get("reasons")) == TYPE_ARRAY else []:
		if not BoardState.text_of(r).strip_edges().is_empty():
			reasons.append(WorldWords.sentence_line(BoardState.text_of(r), 300))
	match BoardState.text_of(proof.get("state"), "checking"):
		"approved":
			var minutes := BoardState.number_of(proof.get("counted_minutes"), BoardState.number_of(proof.get("minutes")))
			var source := BoardState.text_of(proof.get("source"))
			return _said("approved", Hebrew.say("Counts: ") + counted(minutes, source), ("%s %s" % [_decided(proof, check), why_percent(source)]).strip_edges(), reasons, Ui.UP)
		"held":
			var held := WorldWords.sentence_line(BoardState.text_of(proof.get("held_reason")), 300)
			var reused: Variant = proof.get("reused")
			if held.is_empty():
				held = "It counts when a teammate or an admin approves it."
				if typeof(reused) == TYPE_DICTIONARY:
					held += Hebrew.say(" The photo looks like one posted on %s.") % day_name(BoardState.text_of((reused as Dictionary).get("date"), "another day"))
			return _said("held", Hebrew.say("Waiting for approval"), held, reasons, Ui.AMBER)
		"rejected":
			return _said("rejected", "Rejected: it does not count", "An admin rejected it.", reasons, Ui.RED)
		"deleted":
			return _said("deleted", "Deleted", "You deleted your activity, so it counts no more." if yours
				else "Its author deleted their activity.", PackedStringArray(), Ui.MUTED)
	var agent := _agent_of(proof.get("waits_for"))
	return _said("checking", Hebrew.say("Checking the photo…"), "This takes a few seconds." if agent.is_empty()
		else WorldWords.sentence(Hebrew.say("%s, an admin's own AI, checks it, mostly within 30 minutes.") % WorldWords.name_in(agent)), PackedStringArray(), Ui.CYAN)


static func _said(state: String, title: String, said: String, reasons: PackedStringArray, colour: Color) -> Dictionary:
	var why := "\n".join(reasons)
	return {"state": state, "title": title, "said": said, "why": why, "text": _join([said, why]), "colour": colour}


## Who decided that a proof counts: "Carol approved it.", "Checked by Rosa's Claude.", Hebrew.say("The check read it."); "" when the
## answer does not say.
static func _decided(proof: Dictionary, check: Dictionary) -> String:
	var by: Variant = proof.get("approved_by")
	var who := BoardState.text_of(by)
	if typeof(by) == TYPE_DICTIONARY:
		var id := BoardState.text_of((by as Dictionary).get("id"))
		if not id.is_empty() and id == OfficeActions.me():
			return "You approved it."
		who = BoardState.text_of((by as Dictionary).get("name"), id)
	who = who.strip_edges().get_slice(" ", 0)   # a first name, as everywhere in the app
	if not who.is_empty():
		return WorldWords.sentence(Hebrew.say("%s approved it.") % WorldWords.name_in(who))
	var reader := _agent_of(proof.get("checked_by"))
	if not reader.is_empty():
		return WorldWords.sentence(Hebrew.say("Checked by %s.") % WorldWords.name_in(reader))
	return Hebrew.say("The check read it.") if not check.is_empty() else ""


## What an answer to POST /v0/activity says, for people ("Sent 7 days."), from BoardApi.result.
static func sent_words(r: Dictionary) -> String:
	if not bool(r.get("ok", false)):
		return failed_words(r)
	var data: Dictionary = r.get("data", {})
	var saved: Array = data.get("saved", []) if typeof(data.get("saved")) == TYPE_ARRAY else []
	var skipped: Array = data.get("skipped", []) if typeof(data.get("skipped")) == TYPE_ARRAY else []
	var s := Hebrew.say("Sent %d day%s.") % [saved.size(), "" if Hebrew.enabled or saved.size() == 1 else "s"]
	if not skipped.is_empty():
		s += Hebrew.say(" %d skipped.") % skipped.size()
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
