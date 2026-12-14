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
## The Game Master's id (spec/docs/game-master.md): the world's own voice on the board, never a person. The events of
## its posts have it as their actor.
const GAME_MASTER := "_game_master"
## Its name is in gold after its mark (HexBadge.game_master): a person's name cannot draw either, and the server
## keeps the name for it.
const GAME_MASTER_NAME := "Game Master"
## A reply that lost its text when its author deleted their activity (a reply under their proof, theirs or their
## agent's): the words the board's web page shows (server/src/board/page.ts).
const DELETED_REPLY := "Deleted with the proof's activity."
## The most characters of a wing's name, as the spec has it (spec/v0/feed.schema.json, office.layout.wings).
const WING_MAX := 40
const WAIT_KINDS := {"review": "👀", "question": "❓", "request": "🙏", "problem": "🚨", "task": "✅", "update": "📣",
	"other": "💬"}
const WAIT_WORDS := {"review": "a review", "question": "a question", "request": "a request", "problem": "a problem",
	"task": "a task", "update": "an update", "other": "an ask"}


## What an event says: its own text (as a sentence: WorldWords.sentence_line), or words for its kind.
static func event_text(ev: Dictionary) -> String:
	var t := String(ev.get("text", "")).strip_edges()
	if not t.is_empty() and not ev.get("redacted", false):
		return WorldWords.sentence_line(t)
	return _first_up(WorldWords.of(String(EVENT_WORDS.get(String(ev.get("kind", "")), "did something"))))


## An event's words where its person's name stands in front of them (a line of the ticker). The server's sentences often
## start with that name: "<Bob> beat <Alice> 6–3" goes on without it, as "Beat <Alice> 6–3". Only a name as a sentence
## holds one (WorldWords.name_in) goes: a person's own words stay whole ("Will you come on Sunday?", by Will).
static func beside_name(text: String, id: String) -> String:
	var name := WorldWords.name_in(name_of(id)) + " "
	var said := text.trim_prefix(WorldWords.LRM)
	return WorldWords.sentence(_first_up(said.trim_prefix(name))) if said.begins_with(name) else text


## A wait's title: its subject's title, its summary or its text (as a sentence: WorldWords.sentence_line); for a
## private wait only its kind.
static func wait_title(w: Dictionary) -> String:
	if w.get("redacted", false):
		return _first_up(String(WAIT_WORDS.get(String(w.get("kind", "")), "an ask")))
	for k: String in ["summary", "text"]:
		var t := String(w.get(k, "")).strip_edges()
		if not t.is_empty():
			return WorldWords.sentence_line(t.get_slice("\n", 0), 140)
	var title := String((w.get("subject", {}) as Dictionary).get("title", "")).strip_edges()
	return WorldWords.sentence_line(title) if not title.is_empty() else _first_up(String(WAIT_WORDS.get(String(w.get("kind", "")), "an ask")))


static func wait_icon(w: Dictionary) -> String:
	return String(WAIT_KINDS.get(String(w.get("kind", "")), "💬"))


## A person's first name (an agent that folds into its owner keeps its own name); the Game Master's name; a club's bot
## by its own name (WorldFeed.bots: the feed has no person for it).
static func name_of(id: String) -> String:
	if id == GAME_MASTER:
		return GAME_MASTER_NAME
	var p := Feed.person(id)
	if p.is_empty():
		if id.begins_with("bot:"):
			for b in WorldFeed.bots():
				if b["id"] == id:
					return b["name"]
		return id if not id.is_empty() else "Someone"
	return String(p.get("name", id)) if String(p.get("kind", "")) == "agent" else Ui.first_name(p)


## A wing's name (office.layout.wings, by its id): "" for no wing, or for a wing the layout does not list. One line
## of at most WING_MAX characters (WorldWords.one_line: the spec's limit).
static func wing_name(id: String) -> String:
	if id.is_empty():
		return ""
	var layout: Variant = Feed.office().get("layout")
	var wings: Variant = (layout as Dictionary).get("wings") if layout is Dictionary else null
	if not (wings is Array):
		return ""
	for w: Variant in wings:
		if w is Dictionary and String((w as Dictionary).get("id", "")) == id:
			var n: Variant = (w as Dictionary).get("name")
			return WorldWords.one_line(n as String, WING_MAX) if n is String else ""
	return ""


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
		if WebLink.ok(u):
			return u
	return ""


## "3 h", "2 d" since an ISO time on the server's clock.
static func since(iso: String) -> String:
	var t := Feed.parse_time(iso)
	return Ui.ago(maxf(Feed.now() - t, 0.0)) if t > 0.0 else ""


## As since(), in a sentence's words: "just now", "3 h ago" (Ui.ago_text).
static func since_text(iso: String) -> String:
	var t := Feed.parse_time(iso)
	return Ui.ago_text(maxf(Feed.now() - t, 0.0)) if t > 0.0 else ""


static func hours_since(iso: String) -> float:
	var t := Feed.parse_time(iso)
	return maxf(Feed.now() - t, 0.0) / 3600.0 if t > 0.0 else 0.0


## A number with its word: "1 person", "3 people" (`many`: where it is not the word with an s).
static func count(n: int, one: String, many := "") -> String:
	return "%d %s" % [n, one if n == 1 else (many if not many.is_empty() else one + "s")]


static func _first_up(s: String) -> String:
	return s.left(1).to_upper() + s.substr(1) if not s.is_empty() else s
