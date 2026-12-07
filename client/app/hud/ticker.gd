class_name Ticker
extends VBoxContainer
## The latest events at the bottom of the screen, newest last: LIVE (demo in the demo office, else how long ago),
## who, what, and what it paid (+5 🪙); claps too (👏). Four lines at most (two on the phone layout); each fades out
## after 10 s.

const MAX := 4
const SECONDS := 10.0
const GIFT_RULES := ["welcome", "weekly", "hello", "match_won", "gift"]

var max_lines := MAX
var line_cap := 380.0      ## how wide a line's words may be before they are cut
var align_left := false    ## lines keep to the left (the phone layout) instead of the middle


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	alignment = BoxContainer.ALIGNMENT_END
	add_theme_constant_override("separation", 5)
	Feed.event_arrived.connect(func(ev: Dictionary) -> void: add_event(ev, true))
	Feed.noted.connect(func(ev: Dictionary) -> void: add_event(ev, true))
	Link.clapped.connect(_on_clap)


## The office's last three events, with their age (after the intro).
func intro() -> void:
	var evs := Feed.events().filter(func(e: Dictionary) -> bool: return _shows(e))
	evs.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return String(a.get("at", "")) < String(b.get("at", "")))
	for ev: Dictionary in evs.slice(maxi(evs.size() - 3, 0)):
		add_event(ev, false)


func add_event(ev: Dictionary, live: bool) -> void:
	if not _shows(ev):
		return
	var tag := ("demo" if OfficeActions.local else "LIVE") if live else Words.since(String(ev.get("at", "")))
	var who := String(ev.get("actor", ""))
	var text := Words.event_text(ev)
	var targets: Variant = ev.get("targets", [])
	if String(ev.get("kind", "")) == "hello" and targets is Array and not (targets as Array).is_empty():
		# the web's: the line is the newcomer's, "👋 welcome gift from A" (with the coins) or "👋 A said hello"
		var sc: Variant = ev.get("score", {})
		var gift := int((sc as Dictionary).get("coins", 0)) if sc is Dictionary else 0
		text = ("👋 welcome gift from %s" if gift > 0 else "👋 %s said hello") % Words.name_of(who)
		who = String((targets as Array)[0])
	add_line(tag, who, text, delta_text(ev.get("score", {})), delta_colour(ev))


## A clap (as the web's): the clapped person, "you clapped" or "<name> clapped", and 👏 where the coins go.
func _on_clap(person: String, target: String) -> void:
	var mine := person == OfficeActions.me() and not person.is_empty()
	add_line("" if mine else ("demo" if OfficeActions.local else "LIVE"), target if not target.is_empty() else person,
		"you clapped" if mine else "%s clapped" % Words.name_of(person), "👏", Color("d4a8ff"))


## How many lines show, how wide a line's words may be, and whether the lines keep to the left (the phone layout
## shows the last two across the screen, as the web's).
func lines(n: int, cap: float, left: bool) -> void:
	max_lines = n
	line_cap = cap
	align_left = left
	while get_child_count() > n:
		var old := get_child(0)
		remove_child(old)
		old.queue_free()
	for c: Node in get_children():
		(c as Control).size_flags_horizontal = Control.SIZE_SHRINK_BEGIN if left else Control.SIZE_SHRINK_CENTER


## One line: a tag (LIVE, demo, an age or none), who, what, and the amount in its colour.
func add_line(tag: String, who_id: String, text: String, delta: String, colour: Color) -> void:
	while get_child_count() >= max_lines:
		var old := get_child(0)
		remove_child(old)
		old.queue_free()
	var h := Ui.hbox(7)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if tag in ["LIVE", "demo"]:
		var tl := Ui.label(tag, "Small")
		tl.add_theme_color_override("font_color", Color.WHITE)
		tl.add_theme_font_override("font", Ui.font(850, true))
		tl.add_theme_font_size_override("font_size", 10)
		var tp := PanelContainer.new()
		tp.add_theme_stylebox_override("panel", Ui.box(Ui.PINK if tag == "LIVE" else Color("45507a"), 5,
			Color(0, 0, 0, 0), 0, Vector4(5, 1, 5, 1)))
		tp.add_child(tl)
		tp.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		h.add_child(tp)
	elif not tag.is_empty():
		h.add_child(Ui.label(tag, "Small"))
	var who := Ui.label(Words.name_of(who_id), "Heading")
	who.add_theme_font_size_override("font_size", 13)
	h.add_child(who)
	var what := Ui.label("· " + text, "")
	what.add_theme_font_size_override("font_size", 13)
	var full := what.get_minimum_size().x   # the whole line, before it may be cut
	what.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	what.clip_text = true
	what.custom_minimum_size.x = minf(full, line_cap)
	h.add_child(what)
	if not delta.is_empty():
		var dl := Ui.label(delta, "Coins")
		dl.add_theme_font_size_override("font_size", 13)
		dl.add_theme_color_override("font_color", colour)
		h.add_child(dl)
	var p := Ui.panel("Pill", h)
	p.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN if align_left else Control.SIZE_SHRINK_CENTER
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(p)
	p.modulate.a = 0.0
	p.position.y += 14.0
	var tw := p.create_tween()
	tw.tween_property(p, "modulate:a", 1.0, 0.3)
	tw.tween_interval(SECONDS)
	tw.tween_property(p, "modulate:a", 0.0, 0.6)
	tw.tween_callback(p.queue_free)


## "+5 🪙", "-2 XP" or "" from an event's score.
static func delta_text(score: Variant) -> String:
	if typeof(score) != TYPE_DICTIONARY:
		return ""
	var s: Dictionary = score
	var coins := int(s.get("coins", 0))
	var xp := int(s.get("xp", 0))
	if coins != 0:
		return "%s %s" % [Ui.signed(coins), Ui.coin_symbol()]
	if xp != 0:
		return "%s XP" % Ui.signed(xp)
	return ""


static func delta_colour(ev: Dictionary) -> Color:
	var s: Dictionary = ev.get("score", {}) if typeof(ev.get("score")) == TYPE_DICTIONARY else {}
	if String(s.get("rule", "")) in GIFT_RULES or String(ev.get("kind", "")) == "gift":
		return Color("d4a8ff")
	return Ui.GOLD if int(s.get("coins", s.get("xp", 0))) >= 0 else Color("ff6b81")


static func _shows(ev: Dictionary) -> bool:
	return String(ev.get("kind", "")) not in ["clap", "wait_opened", "wait_closed"]
