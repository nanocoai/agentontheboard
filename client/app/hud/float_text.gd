class_name FloatText
extends Control
## Speech bubbles, score pops, banners and comic words over characters, as crisp 2D UI that follows 3D points (the
## web office's overlay). Cheap: no render targets, no 3D text.

## The web's pop colours: a gain, a loss, a gift.
const POP_STYLE := {
	"up": [Color("ffc83d"), Color("2a1d00")], "down": [Color("ff4d6d"), Color.WHITE],
	"gift": [Color("d963c4"), Color.WHITE],
}
## The comic burst's star (the web's .smackfx clip path, in fractions of its 290 x 196 box).
const BURST_STAR := [[0.5, 0.0], [0.59, 0.27], [0.82, 0.06], [0.74, 0.34], [1.0, 0.3], [0.8, 0.5], [1.0, 0.72],
	[0.72, 0.66], [0.78, 0.96], [0.57, 0.74], [0.46, 1.0], [0.4, 0.72], [0.16, 0.92], [0.24, 0.63], [0.0, 0.66],
	[0.2, 0.47], [0.02, 0.22], [0.3, 0.3], [0.24, 0.02], [0.42, 0.25]]
const BURST_SIZE := Vector2(290, 196)
## A moved bubble's tail (say with a shift): half its width where it leaves the bubble, how far in from the bubble's
## round corners it may leave, how far under the bubble it starts (the bubble hides the join), the gap it leaves over
## (or beside) its speaker's pill, and how far at least it runs down from the bubble (tip_for) (pixels).
const TAIL_HALF := 6.0
const TAIL_INSET := 16.0
const TAIL_UNDER := 6.0
const TAIL_GAP := 2.0
const TAIL_MIN := 10.0
## A speech bubble's text wraps at this width on the phone layout (13-point text) and at as many letters a line on a
## computer (15-point text: 369 units), or at what the screen leaves (a bubble keeps 4 points on each side), between
## words: the office's own longest lines (a padel line with a racket's name, about 305 points) stay on one line, and a
## bubble fits a 360-point phone. A line of 140 letters, the most a server sends, takes about three lines (on one
## line it was 827 points wide on a phone).
const SAY_WIDTH := 320.0
## A speech bubble's lines at most: the last ends in "…" when there is more.
const SAY_LINES := 3
const SAY_OUT := 0.28   ## and it fades out in this long (s)
## What a wrapped bubble's lines are joined with (fit_lines): the line separator (U+2028), a line break that is not a
## new paragraph. With "\n" each line would be its own paragraph, with its own direction set by its first letter: a
## right-to-left line's second line that starts with a Latin word would show its words in the wrong order, and a
## name's isolate (WorldWords.name_in) would end at the line's end. So the bubble is one paragraph, and every line has
## the direction of the whole text.
const LINE_BREAK := "\u2028"

## The bubbles' and the pops' fonts, by name (the first that the system has).
const FAMILIES := ["SF Pro Rounded", "SF Pro Text", "Helvetica Neue", "Inter", "Roboto", "sans-serif"]

## The name pills (set by the office): a speech bubble sits just above its speaker's pill on screen. Placed in
## 3D the gap would shrink to nothing under the office's high, narrow camera and the bubble would cover the name.
var pills: NamePills
var _font: SystemFont
var _heavy: SystemFont
var _weights: Dictionary = {}          ## font weight -> SystemFont (the pops' bold and small lines)
var _star_tex: GradientTexture2D
## {kind, node: Control, follow: Node3D, offset: Vector3, rise: float (m, or px for pops), t, life}
## (a bubble also: id, shift, and when it is moved, tip: where its tail points, this frame)
var _items: Array[Dictionary] = []
## The tails of the moved bubbles, drawn under the name pills and the bubbles: a name a tail passes stays whole, and
## the tail shows on both sides of it. Made at the first moved bubble: a world that moves none (the office) has none.
var _tails: Control
## A hidden bubble that say_size measures a line in (made at its first call: a world that asks none has none).
var _measure: PanelContainer


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_font = Ui.named(FAMILIES, 650)
	_heavy = Ui.named(["SF Pro Rounded", "SF Pro Display", "Helvetica Neue", "Inter", "Arial Black", "sans-serif"], 900)
	_warm_up.call_deferred()


## A smack's word burst drawn once as the office loads, at 2 % opacity in a corner and a twentieth of its size, for
## three frames: Godot builds its 2D pipelines and draws its letters then, not on the first hit (on a first start,
## before the system has cached them, the first hit waited for them).
func _warm_up() -> void:
	var b := _burst_node("CLACK!", 2)
	b.modulate.a = 0.02
	b.scale = Vector2(0.05, 0.05)
	b.position = Vector2(2, 2)
	add_child(b)
	for i in 3:
		await get_tree().process_frame
	b.queue_free()


## A speech bubble over a character for some seconds (replaces that character's previous bubble), over their name pill,
## or moved from there on screen by `shift` pixels, with a tail down to the pill (or beside it: tip_for) so it still
## points at its speaker (a world that keeps bubbles off names and off one another moves some: SportWorld.free_spot;
## every other caller leaves it at zero, and its bubbles have no tail).
func say(who: Node3D, text: String, seconds: float, height: float, shift := Vector2.ZERO) -> void:
	for it in _items:
		if it["follow"] == who and it.get("kind") == "say":
			it["node"].queue_free()
			_items.erase(it)
			break
	var panel := _say_panel(say_text(text))
	panel.pivot_offset = Vector2(0, 0)
	panel.scale = Vector2(0.4, 0.4)
	panel.modulate.a = 0.0
	add_child(panel)
	var tw := panel.create_tween()
	tw.tween_property(panel, "modulate:a", 1.0, 0.12)
	tw.parallel().tween_property(panel, "scale", Vector2.ONE, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	# anchored where the pill is (NamePills: the head + 0.25 m), then lifted on screen above the pill
	_items.append({"kind": "say", "node": panel, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 0.0, "t": 0.0, "life": seconds,
		"id": String(who.get("person_id")) if "person_id" in who else "", "shift": shift})
	if shift != Vector2.ZERO:
		_items[-1]["tip"] = Vector2.INF   # placed by _process
		_add_tails()


## The bubble over `who` goes now, fading as at its end; nothing without one.
func unsay(who: Node3D) -> void:
	for it in _items:
		if it["follow"] == who and it.get("kind") == "say":
			it["life"] = minf(float(it["life"]), float(it["t"]) + SAY_OUT)


## The size on screen of the bubble say() makes for `text` (its shadow left out), before it shows: a world that keeps
## bubbles off other things can tell where one would go (SportWorld.free_spot). Measured in a hidden bubble that
## _say_panel makes as it makes every bubble, so it is the bubble's own size.
func say_size(text: String) -> Vector2:
	if not is_instance_valid(_measure):
		_measure = _say_panel("")
		_measure.name = "SayMeasure"
		_measure.visible = false
		add_child(_measure)
	var l := _measure.get_child(0) as Label
	l.add_theme_font_size_override("font_size", _say_font_size())
	l.text = say_text(text)
	return _measure.get_combined_minimum_size()


## The text a bubble for `text` shows (say, say_size): `text` as it is when it fits on one line SAY_WIDTH wide (or
## what the screen leaves), else wrapped (fit_lines).
func say_text(text: String) -> String:
	var width := SAY_WIDTH * _say_font_size() / 13.0
	if size.x > 0.0:
		width = minf(width, size.x - 8.0 - 24.0)   # the screen, less 4 points on each side and the bubble's margins
	return fit_lines(text, _font, _say_font_size(), maxf(width, 120.0))


## `text` on lines at most `width` wide in `font` at `font_size`: as it is when it fits (no line wider, at most
## `most` lines), else wrapped between words (inside a word only when the word alone is wider), on `most` lines at
## most, the last ending in "…" when there is more (cut between letters, never inside one: an emoji with its skin
## tone, a flag; a name's isolate cut there closed before the "…"). A new line in `text` starts a line, as before. The
## lines are joined with LINE_BREAK, so the bubble stays one paragraph in the direction of the whole text.
static func fit_lines(text: String, font: Font, font_size: int, width: float, most := SAY_LINES) -> String:
	if not _breaks.search(text) and font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x <= width:
		return text
	var para := TextParagraph.new()
	para.break_flags = TextServer.BREAK_MANDATORY | TextServer.BREAK_WORD_BOUND | TextServer.BREAK_ADAPTIVE
	para.width = width
	para.add_string(text, font, font_size)
	var n := para.get_line_count()
	var lines := PackedStringArray()
	for i in mini(n, most):
		var r := para.get_line_range(i)
		lines.append(_breaks.sub(text.substr(r.x, r.y - r.x), " ", true).strip_edges())
	if n > most:
		var last := lines[most - 1]
		while not last.is_empty() and font.get_string_size(last + "…", HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x > width:
			var ends := TextServerManager.get_primary_interface().string_get_character_breaks(last)
			last = last.left(ends[ends.size() - 2] if ends.size() > 1 else 0).strip_edges()
		lines[most - 1] = last
		return WorldWords.balanced(LINE_BREAK.join(lines)) + "…"
	return LINE_BREAK.join(lines)


## The rows of a text that is drawn row by row on a canvas (a match's caption), as the lines of one paragraph, joined
## as fit_lines joins a bubble's: draw_line(item, at, row) draws a row as its part of the whole text. Drawn as a text
## of its own, a row takes its direction from its own first letter and loses a name's isolate that began in the row
## before: one that starts with a right-to-left name turns around, and its score with it (3–2 reads 2–3).
static func rows_of(rows: PackedStringArray, font: Font, font_size: int) -> TextParagraph:
	var para := TextParagraph.new()
	para.break_flags = TextServer.BREAK_MANDATORY
	para.add_string(LINE_BREAK.join(rows), font, font_size)
	return para


## The characters that start a new line (fit_lines): a line feed, a carriage return, a vertical tab, a form feed, a
## next line, a line or a paragraph separator.
static var _breaks: RegEx = RegEx.create_from_string("[\\n\\r\\v\\f\\x{85}\\x{2028}\\x{2029}]")


func _say_font_size() -> int:
	return 13 if Layout.phone else 15


## A speech bubble for `text` (say), not yet shown: a white panel with round corners and a soft shadow, its line in
## the bubbles' font (smaller on a phone), aligned with its direction: a right-to-left text on the right, so a wrapped
## bubble's short last line ends where its lines start.
func _say_panel(text: String) -> PanelContainer:
	var panel := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(1, 1, 1, 0.97)
	sb.set_corner_radius_all(14)
	sb.content_margin_left = 12
	sb.content_margin_right = 12
	sb.content_margin_top = 5
	sb.content_margin_bottom = 7
	sb.shadow_color = Color(0, 0, 0, 0.22)
	sb.shadow_size = 8
	sb.shadow_offset = Vector2(0, 3)
	panel.add_theme_stylebox_override("panel", sb)
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var l := Label.new()
	l.text = text
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT if WorldWords.is_rtl(text) else HORIZONTAL_ALIGNMENT_LEFT
	l.add_theme_font_override("font", _font)
	l.add_theme_font_size_override("font_size", _say_font_size())
	l.add_theme_color_override("font_color", Color(0.08, 0.09, 0.12))
	panel.add_child(l)
	return panel


## Where the bubble say() would show `text` in over `who` now, moved by `shift` (a global box at full size, its shadow
## left out; empty when the point over them is behind the camera): placed as _process places a bubble.
func say_box(who: Node3D, text: String, height: float, shift := Vector2.ZERO) -> Rect2:
	var id := String(who.get("person_id")) if "person_id" in who else ""
	return _say_at(who, Vector3(0, height + 0.25, 0), id, say_size(text), shift)


## Where the tail of a moved bubble over `who` would point now, for the bubble at `box` (say_box; without one, as for
## a bubble well over them): just over their pill, or beside it (tip_for), as a global point in say_box's frame;
## Vector2.INF when the point over them is behind the camera.
func say_tip(who: Node3D, height: float, box := Rect2()) -> Vector2:
	var id := String(who.get("person_id")) if "person_id" in who else ""
	return _tip_of(who, Vector3(0, height + 0.25, 0), id, box)


## Where the tail of a moved bubble at `box` points, for a speaker whose name pill (`pill`: its size on screen; zero
## without one) sits on the point `sp` (its bottom middle), both in one frame: TAIL_GAP over the pill's middle; or, when
## that is less than TAIL_MIN under the bubble (a bubble moved only sideways, whose bottom is just over the name),
## TAIL_GAP beside the pill on the bubble's side, half way down it, so the tail still runs down far enough to see whose
## line it is.
static func tip_for(box: Rect2, sp: Vector2, pill: Vector2) -> Vector2:
	var over := sp - Vector2(0.0, pill.y + TAIL_GAP)
	if over.y - box.end.y >= TAIL_MIN:
		return over
	var side := 1.0 if box.get_center().x >= sp.x else -1.0
	return Vector2(sp.x + side * (pill.x * 0.5 + TAIL_GAP), sp.y - pill.y * 0.5)


## The box round a moved bubble's tail, from the bubble at `box` down to `tip` (both in one frame: say_box, say_tip);
## empty when there is none (the tip is not below the bubble).
static func tail_box(box: Rect2, tip: Vector2) -> Rect2:
	var poly := tail_of(box, tip)
	if poly.is_empty():
		return Rect2()
	var r := Rect2(poly[0], Vector2.ZERO)
	for q: Vector2 in poly:
		r = r.expand(q)
	r.position.y = box.end.y   # the part under the bubble does not show
	r.size.y = maxf(0.0, tip.y - box.end.y)
	return r if r.size.y > 0.0 else Rect2()


## A moved bubble's tail, from the bubble at `box` to `tip`: a narrow triangle leaving the bubble's bottom edge (under
## it by TAIL_UNDER, clear of its round corners), as near over the tip as it can; empty when the tip is not below the
## bubble.
static func tail_of(box: Rect2, tip: Vector2) -> PackedVector2Array:
	if not tip.is_finite() or tip.y <= box.end.y + 1.0 or box.size.x <= 0.0:
		return PackedVector2Array()
	var left := box.position.x + TAIL_INSET + TAIL_HALF
	var right := box.end.x - TAIL_INSET - TAIL_HALF
	var x := clampf(tip.x, left, right) if left <= right else box.get_center().x
	var top := box.end.y - TAIL_UNDER
	return PackedVector2Array([Vector2(x - TAIL_HALF, top), Vector2(x + TAIL_HALF, top), tip])


## The boxes of the moved bubbles' tails showing now, but `but`'s, global (tail_box), as say_rects finds their bubbles
## (a bubble said since the last frame: where its tail will be). A world that keeps a bubble off the others keeps it
## off their tails too (SportWorld.free_spot).
func tail_rects(but := "") -> Array[Rect2]:
	var out: Array[Rect2] = []
	for it: Dictionary in _items:
		var node: Control = it["node"]
		if it.get("kind") != "say" or not it.has("tip") or String(it.get("id", "")) == but or not is_instance_valid(node):
			continue
		var box := Rect2()
		var tip := Vector2.INF
		if float(it["t"]) > 0.0:
			var at: Vector2 = it["tip"]
			if node.visible and at.is_finite():
				box = Rect2(get_global_rect().position + node.position, node.size)
				tip = get_global_rect().position + at
		elif is_instance_valid(it["follow"]):
			var id := String(it.get("id", ""))
			box = _say_at(it["follow"], it["offset"], id, node.get_combined_minimum_size(), it.get("shift", Vector2.ZERO))
			tip = _tip_of(it["follow"], it["offset"], id, box)
		var r := tail_box(box, tip) if box.has_area() else Rect2()
		if r.has_area():
			out.append(r)
	return out


## The bubbles showing now, but `but`'s (a speaker's id), as global boxes at full size: where _process put each one,
## or, for a bubble said since the last frame, where it will put it. A world that keeps bubbles off one another asks
## (SportWorld.free_spot).
func say_rects(but := "") -> Array[Rect2]:
	var out: Array[Rect2] = []
	for it: Dictionary in _items:
		if it.get("kind") == "say" and String(it.get("id", "")) != but:
			var r := _say_now(it)
			if r.has_area():
				out.append(r)
	return out


## Who is saying something now, and where their bubble is (id -> its box, as say_rects): the names make way for who
## talks, and keep off the bubbles (NamePills).
func speakers() -> Dictionary:
	var out := {}
	for it: Dictionary in _items:
		if it.get("kind") == "say" and not String(it.get("id", "")).is_empty():
			var r := _say_now(it)
			if r.has_area():
				out[String(it["id"])] = r
	return out


## The box of one bubble (an entry of _items) that shows now (say_rects); empty when it does not.
func _say_now(it: Dictionary) -> Rect2:
	var node: Control = it["node"]
	if not is_instance_valid(node):
		return Rect2()
	if float(it["t"]) > 0.0:
		return Rect2(get_global_rect().position + node.position, node.size) if node.visible else Rect2()
	if not is_instance_valid(it["follow"]):
		return Rect2()
	return _say_at(it["follow"], it["offset"], String(it.get("id", "")), node.get_combined_minimum_size(), it.get("shift", Vector2.ZERO))


## A bubble's box (`box`: its size) over `who`'s point `offset` up, as _process places it: over their pill, moved by
## `shift`, kept whole across the screen, and its top on the screen (lower than the pill when there is no room above:
## a three-line bubble over someone near the top, in a close-up or on a phone on its side).
func _say_at(who: Node3D, offset: Vector3, id: String, box: Vector2, shift: Vector2) -> Rect2:
	var cam := get_viewport().get_camera_3d()
	var base := who.global_position + offset
	if cam == null or cam.is_position_behind(base):
		return Rect2()
	var lift := 6.0 + (pills.pill_height(id) if pills else 0.0)
	var at := (cam.unproject_position(base) - Vector2(box.x * 0.5, box.y + lift) + shift).round()
	at.x = clampf(at.x, 4.0, maxf(4.0, size.x - box.x - 4.0))
	at.y = maxf(at.y, _top())
	return Rect2(get_global_rect().position + at, box)


## The highest a bubble's top goes (_say_at, _process): 4 points under the screen's top, and under a phone's notch.
func _top() -> float:
	return 4.0 + Layout.insets.y


## Where a moved bubble's tail points, for the bubble at `box` and the point `sp` on screen over a person (`id`), both
## in this node's frame: over their pill, or beside it (tip_for).
func _tip_at(sp: Vector2, id: String, box: Rect2) -> Vector2:
	return tip_for(box, sp + pills.pill_shift(id), pills.pill_size(id)) if pills else tip_for(box, sp, Vector2.ZERO)


## As _tip_at, for `who`'s point `offset` up and the bubble at `box` (global), now: a global point; Vector2.INF when it
## is behind the camera.
func _tip_of(who: Node3D, offset: Vector3, id: String, box: Rect2) -> Vector2:
	var cam := get_viewport().get_camera_3d()
	var base := who.global_position + offset
	if cam == null or cam.is_position_behind(base):
		return Vector2.INF
	var at := get_global_rect().position
	var local := Rect2(box.position - at, box.size) if box.has_area() else Rect2()
	return at + _tip_at(cam.unproject_position(base), id, local)


## Makes the tails' node, once: just under the name pills when they share this node's parent (so a tail passes under a
## name), else first under this node (under the bubbles).
func _add_tails() -> void:
	if is_instance_valid(_tails):
		return
	_tails = Control.new()
	_tails.name = "BubbleTails"
	_tails.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tails.draw.connect(_draw_tails)
	if pills != null and pills.get_parent() == get_parent() and get_parent() != null:
		get_parent().add_child(_tails)
		get_parent().move_child(_tails, pills.get_index())
	else:
		add_child(_tails)
		move_child(_tails, 0)
	_tails.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


## The moved bubbles' tails, each as its bubble shows now (its size as it pops in, its fade), with a soft shadow as
## the bubble's.
func _draw_tails() -> void:
	var o := get_global_rect().position - _tails.get_global_rect().position
	for it: Dictionary in _items:
		var node: Control = it["node"]
		var tip: Vector2 = it.get("tip", Vector2.INF)
		if it.get("kind") != "say" or not tip.is_finite() or not is_instance_valid(node) or not node.visible:
			continue
		var poly := tail_of(Rect2(node.position, node.size * node.scale), tip)
		if poly.is_empty():
			continue
		var a := node.modulate.a
		var shadow := PackedVector2Array()
		var fill := PackedVector2Array()
		for q: Vector2 in poly:
			shadow.append(q + o + Vector2(0, 3))
			fill.append(q + o)
		_tails.draw_colored_polygon(shadow, Color(0, 0, 0, 0.16 * a))
		_tails.draw_colored_polygon(fill, Color(1, 1, 1, 0.97 * a))


## How far over a person's name what they are saying now reaches on screen (0 when they say nothing): the bubble's
## height, and how far up it moved (say's shift), so a mark over them can sit above it.
func say_height(id: String) -> float:
	var h := 0.0
	for it: Dictionary in _items:
		if it.get("kind") == "say" and String(it.get("id", "")) == id:
			var n: Control = it["node"]
			if is_instance_valid(n) and n.visible:
				h = maxf(h, n.size.y * n.scale.y + maxf(0.0, -(it.get("shift", Vector2.ZERO) as Vector2).y))
	return h


## A big banner over a character for some seconds ("LEVEL UP!" with "Lv3 Builder" under it): pops in, follows
## them, rises a little and fades.
func banner(who: Node3D, title: String, sub: String, seconds: float, height: float) -> void:
	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.add_theme_constant_override("separation", -4)
	for part: Array in [[title, 34, Color(1.0, 0.84, 0.3)], [sub, 17, Color(1, 1, 1)]]:
		if String(part[0]).is_empty():
			continue
		var l := Label.new()
		l.text = String(part[0])
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.add_theme_font_override("font", _font)
		l.add_theme_font_size_override("font_size", int(part[1]))
		l.add_theme_color_override("font_color", part[2])
		l.add_theme_color_override("font_outline_color", Color(0.05, 0.05, 0.12, 0.92))
		l.add_theme_constant_override("outline_size", 10 if int(part[1]) > 20 else 7)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(l)
	add_child(box)
	box.reset_size()
	box.pivot_offset = box.size * Vector2(0.5, 1.0)
	box.scale = Vector2(0.3, 0.3)
	var tw := box.create_tween()
	tw.tween_property(box, "scale", Vector2(1.12, 1.12), 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(box, "scale", Vector2.ONE, 0.18)
	_items.append({"kind": "banner", "node": box, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 0.5,
		"t": 0.0, "life": seconds, "id": String(who.get("person_id")) if "person_id" in who else ""})


## A score pop over a character (the web's pop()): a pill, yellow for a gain ("up"), red for a loss ("down"),
## violet for a gift, with an optional small line under it. It rises 70 px and fades. `juicy` (feel C): bigger
## text that pulses.
func pop(who: Node3D, text: String, sub: String, kind: String, height: float, juicy := false) -> void:
	var style: Array = POP_STYLE.get(kind, POP_STYLE["up"])
	var panel := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = style[0]
	sb.set_corner_radius_all(12)
	sb.content_margin_left = 11
	sb.content_margin_right = 11
	sb.content_margin_top = 5
	sb.content_margin_bottom = 5
	sb.shadow_color = Color(0, 0, 0, 0.35)
	sb.shadow_size = 9
	sb.shadow_offset = Vector2(0, 6)
	panel.add_theme_stylebox_override("panel", sb)
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 0)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_child(box)
	var ink: Color = style[1]
	for small: bool in [false, true]:
		var line := sub if small else text
		if line.is_empty():
			continue
		var l := Label.new()
		l.text = line
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var f := _weight(600 if small else 800)
		var px := 11 if small else (24 if juicy else 15)
		l.add_theme_font_override("font", f)
		l.add_theme_font_size_override("font_size", px)
		l.add_theme_color_override("font_color", Color(ink, 0.85 if small else 1.0))
		if juicy and not small:
			l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.25))
			l.add_theme_constant_override("shadow_offset_x", 0)
			l.add_theme_constant_override("shadow_offset_y", 2)
		if small:
			# at most 240 px wide, cut with an ellipsis
			l.clip_text = true
			l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
			l.custom_minimum_size.x = minf(240.0, f.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x + 2.0)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(l)
	add_child(panel)
	panel.reset_size()
	panel.pivot_offset = panel.size * 0.5
	_items.append({"kind": "pop", "node": panel, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 70.0,
		"t": 0.0, "life": 2.8 if juicy else 2.4, "juicy": juicy,
		"id": String(who.get("person_id")) if "person_id" in who else ""})


## The web's BONK! over a character who lost points in feel C: big red letters with a white edge; they swell to 1.6
## and back in their first third, rise 70 px like a pop and fade.
func bonk(who: Node3D, height: float, word := "BONK!") -> void:
	var l := Label.new()
	l.text = word
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_theme_font_override("font", _heavy)
	l.add_theme_font_size_override("font_size", 34)
	l.add_theme_color_override("font_color", Color("ff4d6d"))
	l.add_theme_color_override("font_outline_color", Color.WHITE)
	l.add_theme_constant_override("outline_size", 4)
	add_child(l)
	l.reset_size()
	l.pivot_offset = l.size * 0.5
	_items.append({"kind": "bonk", "node": l, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 70.0,
		"t": 0.0, "life": 1.2, "id": String(who.get("person_id")) if "person_id" in who else ""})


## A comic word over a character hit by a smack (the web's burst(): "CLACK!", with "×3" for three waits in one
## hit): a yellow star with the word in red, it pops in big, settles, and fades.
func burst(who: Node3D, word: String, n: int, height: float) -> void:
	var root := _burst_node(word, n)
	root.rotation = deg_to_rad(randf_range(-12.0, 12.0))
	root.scale = Vector2(0.3, 0.3)
	add_child(root)
	_items.append({"kind": "burst", "node": root, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 0.0,
		"t": 0.0, "life": 1.7, "id": ""})


## The burst itself: a star with a shadow and the word (×n for n hits at once), not yet placed.
func _burst_node(word: String, n: int) -> Control:
	var root := Control.new()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.z_index = 10   # over pops and bubbles, as in the web
	root.size = BURST_SIZE
	root.pivot_offset = BURST_SIZE * 0.5
	var pts := PackedVector2Array()
	for q: Array in BURST_STAR:
		pts.append(Vector2(float(q[0]) * BURST_SIZE.x, float(q[1]) * BURST_SIZE.y))
	var shadow := Polygon2D.new()
	shadow.polygon = pts
	shadow.color = Color(0, 0, 0, 0.55)
	shadow.position = Vector2(3, 4)
	root.add_child(shadow)
	var star := Polygon2D.new()
	star.polygon = pts
	star.texture = _burst_texture()
	var uv := PackedVector2Array()
	for p in pts:
		uv.append(p / BURST_SIZE * Vector2(_star_tex.width, _star_tex.height))
	star.uv = uv
	root.add_child(star)
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 4)
	var w := Label.new()
	w.text = word
	w.add_theme_font_override("font", _heavy)
	w.add_theme_font_size_override("font_size", 44)
	w.add_theme_color_override("font_color", Color("ff2d55"))
	w.add_theme_color_override("font_outline_color", Color.WHITE)
	w.add_theme_constant_override("outline_size", 4)
	w.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.55))
	w.add_theme_constant_override("shadow_offset_x", 3)
	w.add_theme_constant_override("shadow_offset_y", 4)
	row.add_child(w)
	if n > 1:
		var x := Label.new()
		x.text = "×%d" % n
		x.add_theme_font_override("font", _heavy)
		x.add_theme_font_size_override("font_size", 31)
		x.add_theme_color_override("font_color", Color("2a1d00"))
		row.add_child(x)
	root.add_child(row)
	row.reset_size()
	row.pivot_offset = row.size * 0.5
	row.position = (BURST_SIZE - row.size) * 0.5
	row.rotation = deg_to_rad(-8.0)
	return root


func _weight(w: int) -> SystemFont:
	if not _weights.has(w):
		_weights[w] = Ui.named(FAMILIES, w)
	return _weights[w]


## The star's fill: the web's radial gradient (pale yellow, yellow, orange) over the box.
func _burst_texture() -> GradientTexture2D:
	if _star_tex == null:
		var g := Gradient.new()
		g.offsets = PackedFloat32Array([0.0, 0.3, 0.55, 1.0])
		g.colors = PackedColorArray([Color("fff6a8"), Color("fff6a8"), Color("ffd400"), Color("ff9500")])
		_star_tex = GradientTexture2D.new()
		_star_tex.gradient = g
		_star_tex.width = 290
		_star_tex.height = 196
		_star_tex.fill = GradientTexture2D.FILL_RADIAL
		_star_tex.fill_from = Vector2(0.5, 0.5)
		# CSS "circle" reaches the farthest corner: 175 px from the middle of a 290 x 196 box
		_star_tex.fill_to = Vector2(0.5 + 175.0 / 290.0, 0.5)
	return _star_tex


func _process(delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var i := _items.size() - 1
	while i >= 0:
		var it: Dictionary = _items[i]
		it["t"] = float(it["t"]) + delta
		var t: float = it["t"]
		var life: float = it["life"]
		var node: Control = it["node"]
		if t >= life or not is_instance_valid(it["follow"]):   # over, or its person went (a freed one is `== null` too)
			node.queue_free()
			_items.remove_at(i)
			i -= 1
			continue
		var base: Vector3 = (it["follow"] as Node3D).global_position + it["offset"]
		var k := t / life
		var kind := String(it["kind"])
		if kind != "pop" and kind != "bonk":
			base.y += float(it["rise"]) * (1.0 - pow(1.0 - k, 3.0))
		if cam.is_position_behind(base):
			node.visible = false
		else:
			node.visible = true
			var sp := cam.unproject_position(base)
			var lift := 0.0
			if kind == "say" or kind == "banner" or kind == "pop" or kind == "bonk":
				lift = 6.0 + (pills.pill_height(String(it["id"])) if pills else 0.0)
			if kind == "pop" or kind == "bonk":
				# the web's pop: rises 70 px (eased), fades in the last fifth; feel C pulses it. BONK! swells to 1.6
				# and back in its first third.
				lift += float(it["rise"]) * k * k * (3.0 - 2.0 * k)
				node.modulate.a = 1.0 if k < 0.8 else 1.0 - (k - 0.8) / 0.2
				var sc := 1.0
				if kind == "bonk":
					sc = 1.0 + sin(minf(1.0, k * 3.0) * PI) * 0.6
				elif it.get("juicy", false):
					sc = 1.0 + sin(minf(1.0, k * 4.0) * PI) * 0.5
				node.scale = Vector2(sc, sc)
			if kind == "burst":
				# the web's burst: 0.3 to 1.6 in 0.07 s, settles to 1; the point sits 70 % down the box
				var sc2 := 0.3 + (t / 0.07) * 1.3 if t < 0.07 else 1.0 + 0.6 * exp(-(t - 0.07) * 9.0)
				node.scale = Vector2(sc2, sc2)
				node.position = (sp - Vector2(node.size.x * 0.5, node.size.y * 0.7)).round()
				node.modulate.a = 1.0 if k < 0.8 else 1.0 - (k - 0.8) / 0.2
			else:
				node.position = (sp - Vector2(node.size.x * 0.5, node.size.y + lift) + Vector2(it.get("shift", Vector2.ZERO))).round()
				if kind == "say" or kind == "banner":   # a bubble by the screen's edge stays whole on screen
					node.position.x = clampf(node.position.x, 4.0, maxf(4.0, size.x - node.size.x - 4.0))
					node.position.y = maxf(node.position.y, _top())
				if it.has("tip"):   # a moved bubble's tail points at its speaker's pill
					it["tip"] = _tip_at(sp, String(it["id"]), Rect2(node.position, node.size))
			if kind == "banner":
				node.modulate.a = 1.0 - clampf((k - 0.75) / 0.25, 0.0, 1.0)
			elif kind == "say" and t > life - SAY_OUT:
				node.modulate.a = (life - t) / SAY_OUT
		i -= 1
	if is_instance_valid(_tails):
		_tails.queue_redraw()
