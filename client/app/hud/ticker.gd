class_name Ticker
extends VBoxContainer
## The latest events at the bottom of the screen, newest last: LIVE (demo in the demo office, else how long ago;
## in a club a match's result that comes now says Result: the match is over), who, what, and what it paid (+5 🪙);
## claps too (👏). Four lines at most (two on the phone layout, one on a phone held sideways while a room is framed:
## HudRoom); each fades out after 10 s. While a room is framed, and on an upright phone (fit: HudRoom), a line keeps to
## the ticker's width: its words are cut first, then a long name.

const MAX := 4
const SECONDS := 10.0
const GIFT_RULES := ["welcome", "weekly", "hello", "match_won", "gift"]
const NAME_MIN := 40.0     ## a name cut to fit (fit) keeps at least this wide (points)
const RESULT := "Result"   ## a club's tag for a match's result that comes now, where other news has LIVE

var max_lines := MAX
var line_cap := 380.0      ## how wide a line's words may be before they are cut
var align_left := false    ## lines keep to the left (the phone layout) instead of the middle
var fit := false           ## lines keep to the ticker's width (width): a framed court keeps clear of it, and on an
                           ## upright phone a line ends inside the screen, and in a club beside the bar (HudRoom)
var club := false          ## a club's ticker (WorldHud): a match's result that comes now is tagged RESULT, not LIVE,
                           ## which read as if the match were still on (the office's lines keep LIVE)
var _line_h := 28.0        ## a line's height: the tallest one so far (reserved_rect)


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
	if tag == "LIVE" and club and String(ev.get("kind", "")) == "match_result":
		tag = RESULT
	var who := String(ev.get("actor", ""))
	var text := Words.event_text(ev)
	var targets: Variant = ev.get("targets", [])
	if String(ev.get("kind", "")) == "hello" and targets is Array and not (targets as Array).is_empty():
		# the web's: the line is the newcomer's, "👋 welcome gift from A" (with the coins) or "👋 A said hello"
		var sc: Variant = ev.get("score", {})
		var gift := int((sc as Dictionary).get("coins", 0)) if sc is Dictionary else 0
		text = WorldWords.sentence(("👋 welcome gift from %s" if gift > 0 else "👋 %s said hello") % WorldWords.name_in(Words.name_of(who)))
		who = String((targets as Array)[0])
	elif WorldFeed.is_match_result(ev):
		who = Words.GAME_MASTER   # his news of the world's match; its actor is the player of the match, who did not say it
	add_line(tag, who, Words.beside_name(text, who), delta_text(ev.get("score", {})), delta_colour(ev))


## A clap (as the web's): the clapped person, "you clapped" or "<name> clapped", and 👏 where the coins go.
func _on_clap(person: String, target: String) -> void:
	var mine := person == OfficeActions.me() and not person.is_empty()
	add_line("" if mine else ("demo" if OfficeActions.local else "LIVE"), target if not target.is_empty() else person,
		"you clapped" if mine else WorldWords.sentence("%s clapped" % WorldWords.name_in(Words.name_of(person))), "👏", Color("d4a8ff"))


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


## Where its lines stand when it shows as many as it may (max_lines): a framed court keeps clear of them (HudRoom).
## As wide as its lines may get (width), whatever shows now.
func reserved_rect() -> Rect2:
	var r := get_global_rect()
	var h := max_lines * _line_h + (max_lines - 1) * get_theme_constant("separation")
	var w := width()
	var x := r.position.x if align_left else r.get_center().x - w * 0.5
	return Rect2(x, r.end.y - h, w, h)


## How wide a line may get (whole points: the containers round up): the ticker's own width where it has one (the
## phone layout, beside a framed court), else its words' cap and the tag, name and amount around them.
func width() -> float:
	return ceilf(custom_minimum_size.x if custom_minimum_size.x > 0.0 else line_cap + 170.0)


## Cuts the lines that show to the ticker's width (fit on).
func refit() -> void:
	for p: Node in get_children():
		_fit(p as Control)


## A line cut to the ticker's width: its words first (they end in "…"), then its name, down to NAME_MIN.
func _fit(p: Control) -> void:
	var what := p.find_child("What", true, false) as Label
	var who := p.find_child("Who", true, false) as Label
	for i in 3:   # the containers round sizes up: measure again after a cut
		var over := ceilf(p.get_combined_minimum_size().x - width())
		if over <= 0.0:
			return
		if what != null and what.custom_minimum_size.x > 0.0:
			var cut := minf(over, what.custom_minimum_size.x)
			what.custom_minimum_size.x -= cut
			over -= cut
		if over > 0.0 and who != null:
			var w := who.custom_minimum_size.x if who.clip_text else who.get_combined_minimum_size().x
			who.clip_text = true
			who.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
			who.custom_minimum_size.x = maxf(NAME_MIN, floorf(w - over))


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
	# the Game Master's line has its mark and its name in gold (HexBadge.game_master)
	var gm := who_id == Words.GAME_MASTER
	if gm:
		var mark := HexBadge.game_master(17)
		mark.name = "Mark"
		h.add_child(mark)
	var who := Ui.label(Words.name_of(who_id), "Heading")
	who.name = "Who"
	who.add_theme_font_size_override("font_size", 13)
	if gm:
		who.add_theme_color_override("font_color", Ui.GOLD)
	h.add_child(who)
	var what := Ui.label(WorldWords.sentence("· " + text), "")
	what.name = "What"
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
	if fit:
		_fit(p)
	_line_h = maxf(_line_h, p.get_combined_minimum_size().y)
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
