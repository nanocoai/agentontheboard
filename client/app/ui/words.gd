class_name Words
extends RefCounted
## Plain words for what the feed holds: events, waits, people. Private items (redacted) get words that say what
## kind of thing happened and never more.

const EVENT_WORDS := {
	"post": "posted", "reply": "replied", "ask": "asked for help", "answer": "answered", "fast_answer": "answered fast",
	"review_requested": "asked for a review", "approved": "approved a change", "changes_requested": "asked for changes",
	"merged": "merged a change", "task_created": "opened a task", "task_done": "finished a task",
	"doc_posted": "posted a doc", "design_approved": "got a design approved", "fix_shipped": "shipped a fix",
	"wait_opened": "is waiting on someone", "wait_closed": "got an answer", "penalty": "kept someone waiting",
	"gift": "got a gift", "purchase": "bought something", "donation": "gave to an office upgrade",
	"room_rented": "booked a focus room", "collectible_bought": "collected a card", "level_up": "levelled up",
	"hello": "said hello", "clap": "clapped", "match_challenge": "challenged someone", "match_result": "played a match",
	"joined": "joined the office",
}
const WAIT_KINDS := {"review": "👀", "question": "❓", "request": "🙏", "problem": "🚨", "task": "✅", "update": "📣",
	"other": "💬"}
const WAIT_WORDS := {"review": "a review", "question": "a question", "request": "a request", "problem": "a problem",
	"task": "a task", "update": "an update", "other": "an ask"}


## What an event says: its own text, or words for its kind.
static func event_text(ev: Dictionary) -> String:
	var t := String(ev.get("text", "")).strip_edges()
	if not t.is_empty() and not ev.get("redacted", false):
		return t
	var kind := String(ev.get("kind", ""))
	if kind == "donation":
		return "Gave to a %s upgrade" % place()
	if kind == "joined":
		return "Joined the %s" % place()
	return _first_up(String(EVENT_WORDS.get(kind, "did something")))


static func _theme() -> Dictionary:
	var t: Variant = Feed.office().get("theme")
	return t as Dictionary if typeof(t) == TYPE_DICTIONARY else {}


## Configurable venue vocabulary (from office.theme; defaults keep existing offices unchanged).
static func place() -> String:
	var s := String(_theme().get("place", "")).strip_edges().to_lower()
	return s if not s.is_empty() else "office"


static func place_cap() -> String:
	return _first_up(place())


static func place_icon() -> String:
	var s := String(_theme().get("place_icon", "")).strip_edges()
	return s if not s.is_empty() else "🏢"


static func seat() -> String:
	var s := String(_theme().get("seat", "")).strip_edges().to_lower()
	return s if not s.is_empty() else "desk"


static func seat_cap() -> String:
	return _first_up(seat())


static func upgrades_label() -> String:
	var s := String(_theme().get("upgrades_label", "")).strip_edges()
	return s if not s.is_empty() else "%s upgrades" % place_cap()


## Display name for a wing id listed under office.layout.wings ("" when absent).
static func wing_name(wing_id: String) -> String:
	if wing_id.is_empty():
		return ""
	var layout: Variant = Feed.office().get("layout")
	if typeof(layout) != TYPE_DICTIONARY:
		return ""
	for w: Variant in (layout as Dictionary).get("wings", []):
		if typeof(w) == TYPE_DICTIONARY and String((w as Dictionary).get("id", "")) == wing_id:
			return String((w as Dictionary).get("name", wing_id))
	return wing_id


## A wait's title: its subject's title, its summary or its text; for a private wait only its kind.
static func wait_title(w: Dictionary) -> String:
	if w.get("redacted", false):
		return _first_up(String(WAIT_WORDS.get(String(w.get("kind", "")), "an ask")))
	for k: String in ["summary", "text"]:
		var t := String(w.get(k, "")).strip_edges()
		if not t.is_empty():
			return t.get_slice("\n", 0).left(140)
	var title := String((w.get("subject", {}) as Dictionary).get("title", "")).strip_edges()
	return title if not title.is_empty() else _first_up(String(WAIT_WORDS.get(String(w.get("kind", "")), "an ask")))


static func wait_icon(w: Dictionary) -> String:
	return String(WAIT_KINDS.get(String(w.get("kind", "")), "💬"))


## A person's first name (an agent that folds into its owner keeps its own name).
static func name_of(id: String) -> String:
	var p := Feed.person(id)
	if p.is_empty():
		return id if not id.is_empty() else "Someone"
	return String(p.get("name", id)) if String(p.get("kind", "")) == "agent" else Ui.first_name(p)


## What the office calls its collectible cards ("cards" when it does not say: feed collectibles.name).
static func cards_name() -> String:
	var c: Variant = Feed.snapshot.get("collectibles")
	var n := String((c as Dictionary).get("name", "")) if typeof(c) == TYPE_DICTIONARY else ""
	return n if not n.is_empty() else "cards"


## The cards' sign (🃏 when the office does not say: feed collectibles.icon).
static func cards_icon() -> String:
	var c: Variant = Feed.snapshot.get("collectibles")
	var i := String((c as Dictionary).get("icon", "")) if typeof(c) == TYPE_DICTIONARY else ""
	return i if not i.is_empty() else "🃏"


## A full name for headings.
static func full_name(id: String) -> String:
	var p := Feed.person(id)
	return String(p.get("name", id)) if not p.is_empty() else id


## A time in the office's own clock: "Thu 17:00" ("?" when it is not a time).
static func day_time(iso: String) -> String:
	var t := Feed.parse_time(iso)
	if t <= 0.0:
		return "?"
	var off := float(Feed.office().get("utc_offset_minutes", 0)) * 60.0
	var d := Time.get_datetime_dict_from_unix_time(int(t + off))
	var days: Array = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
	return "%s %02d:%02d" % [days[int(d["weekday"])], int(d["hour"]), int(d["minute"])]


## Where an ask was asked (its thread), for "Open thread ↗": the reply's thread, else the subject's page; web
## addresses only ("" when it has none).
static func wait_url(w: Dictionary) -> String:
	var r: Variant = w.get("reply")
	var s: Variant = w.get("subject")
	for u: String in [String((r as Dictionary).get("thread_url", "")) if typeof(r) == TYPE_DICTIONARY else "",
			String((s as Dictionary).get("url", "")) if typeof(s) == TYPE_DICTIONARY else ""]:
		if u.begins_with("https://") or u.begins_with("http://"):
			return u
	return ""


## "3 h", "2 d" since an ISO time on the server's clock.
static func since(iso: String) -> String:
	var t := Feed.parse_time(iso)
	return Ui.ago(maxf(Feed.now() - t, 0.0)) if t > 0.0 else ""


static func hours_since(iso: String) -> float:
	var t := Feed.parse_time(iso)
	return maxf(Feed.now() - t, 0.0) / 3600.0 if t > 0.0 else 0.0


static func _first_up(s: String) -> String:
	return s.left(1).to_upper() + s.substr(1) if not s.is_empty() else s
