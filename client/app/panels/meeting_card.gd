class_name MeetingCard
extends Sheet
## The meeting room's card (a click on the meeting room, as the web's): whether a meeting is on, the wait it talks
## through (while the room is free: the oldest wait on the viewer), the whole ask, and the answer bar when the wait
## is on the viewer.

var _director: OfficeDirector


func _init() -> void:
	place = Place.RIGHT
	phone_style = PhoneStyle.BOTTOM
	width = 380.0
	watch = PackedStringArray(["waits", "people", "viewer"])


func _ready() -> void:
	_director = hud.office.director if hud != null and hud.office != null else null
	super._ready()
	if _director != null:
		_director.meeting_changed.connect(rebuild)


func build() -> void:
	var m: Dictionary = _director.meeting_now() if _director != null else {}
	var state := "Free for PR huddles"
	if not m.is_empty():
		state = "In a meeting now" if bool(m.get("live", false)) else "A meeting is starting"
	set_titles("🗣️  Meeting room", state)
	if m.has("topic"):
		# a meeting an event or a beat asked for (OfficeDirector.meeting_now): who meets, and its topic; no wait
		var pair := Ui.label(WorldWords.sentence("%s and %s" % [WorldWords.name_in(Words.name_of(String(m.get("a", "")))), WorldWords.name_in(Words.name_of(String(m.get("b", ""))))]),
			"Heading", true)
		pair.add_theme_font_size_override("font_size", 15)
		body.add_child(pair)
		var topic := Ui.label(WorldWords.sentence_line(String(m["topic"])), "Muted", true)
		topic.max_lines_visible = 4
		body.add_child(topic)
		return
	var me := OfficeActions.me()
	var w: Dictionary = m.get("wait", {})
	if w.is_empty():
		w = oldest_on(me)
	if w.is_empty():
		body.add_child(Ui.label("Stuck on a review? Two people who wait on each other talk it through here.", "Muted", true))
		return
	var on_me := not me.is_empty() and Hud.waits_on(me).any(func(x: Dictionary) -> bool: return x.get("id") == w.get("id"))
	var to := PackedStringArray()
	for t in w.get("to", []):
		to.append("you" if Feed.shown_for(String(t)) == me and not me.is_empty() else WorldWords.name_in(Words.name_of(String(t))))
	var who := Ui.label(WorldWords.sentence("%s waits on %s · %s" % [WorldWords.name_in(Words.name_of(String(w.get("from", "")))), ", ".join(to),
		Words.since(String(w.get("since", "")))]), "Heading", true)
	who.add_theme_font_size_override("font_size", 15)
	body.add_child(who)
	var what := Ui.label("%s · %s" % [String(w.get("kind", "review")), Words.wait_title(w)], "Muted", true)
	what.max_lines_visible = 4
	body.add_child(what)
	var id := String(w.get("id", ""))
	var read := Ui.button("📖  Read the whole ask ›", "Ghost", func() -> void: hud.open_panel("wait", id))
	read.alignment = HORIZONTAL_ALIGNMENT_LEFT
	body.add_child(read)
	if on_me and ReplyBar.can_reply(w):
		body.add_child(ReplyBar.make(hud, w))


## The viewer's oldest open wait (one they can see), or {}.
static func oldest_on(me: String) -> Dictionary:
	var best := {}
	for w: Dictionary in Hud.waits_on(me):
		if ReplyBar.hidden(w):
			continue
		if best.is_empty() or Feed.parse_time(String(w.get("since", ""))) < Feed.parse_time(String(best.get("since", ""))):
			best = w
	return best
