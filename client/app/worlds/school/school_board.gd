# SPDX-License-Identifier: Apache-2.0
class_name SchoolBoard
extends Node3D
## The words the classroom shows on its walls (SchoolWorld), from the feed (SchoolFeed), at the layout's signs:
##   whiteboard   the day's date, "Today's tasks" and the day's tasks in marker colours, each with its stars; while the
##                class lives (SchoolCrowd), at its foot what the class practised today (set_practised), with no number
##   star_chart   the children's names in the chart's left column, one a row, in the class's order
## The words are drawn as the office draws its signs (OfficeDressing): the app's own font, no light of their own; they
## dim with the room in the evening (set_evening), as the board under them does in its baked light.

const FONTS := ["SF Pro Rounded", "SF Pro Display", "Helvetica Neue", "Arial", "Noto Sans"]
## The markers' colours on the whiteboard: the date, the heading, then one a task.
const DATE_INK := Color("#2f6fd0")
const HEAD_INK := Color("#e2557f")
const TASK_INKS := [Color("#7a4fc9"), Color("#2f9d63"), Color("#e07b28")]
## The star chart's ink.
const CHART_INK := Color("#4a4458")
## What the class practised, at the whiteboard's foot (set_practised): its ink, and its words for each practice
## (LifePlan.CLASS_ORDER).
const PRACTISED_INK := Color("#2f9d63")
const PRACTICE_WORDS := {"read": "reading", "write": "writing", "explain": "explaining at the board", "paint": "painting",
	"draw": "drawing", "plant": "looking after our plant", "bunny": "looking after the bunny", "keys": "music",
	"jumps": "star jumps"}
## The star chart's grid (tools/school_art.gd _star_chart, a 512 px picture): its first row's top, the rows' height and
## count, and the names column's left and right, in the picture's pixels.
const CHART_PX := 512.0
const CHART_TOP := 78.0
const CHART_ROWS := 12
const CHART_ROW_H := (512.0 - 92.0) / 12.0
const CHART_NAME_X := Vector2(14.0, 8.0 + 512.0 * 0.34 - 6.0)
## How much the words dim in the evening (1: as by day).
const EVENING_DIM := 0.5

var _font: SystemFont
var _star_tex: ImageTexture
var _board: Node3D          ## the whiteboard's words
var _chart: Node3D          ## the star chart's names
var _board_size := Vector2(2.0, 1.0)
var _chart_size := Vector2(1.4, 1.4)
var _inked: Array = []      ## [node, colour]: everything written, with its colour by day
var _night := 0.0
var _sig := ""              ## what was last written (to skip writing the same again)
var _practised: Array = []  ## what the class practised today (set_practised), in LifePlan.CLASS_ORDER


func build(layout: Dictionary) -> void:
	_font = Ui.named(FONTS, 700)
	_font.multichannel_signed_distance_field = true
	_font.msdf_pixel_range = 12
	_star_tex = _star_texture(64)
	for s: Dictionary in layout.get("signs", []):
		match String(s.get("kind", "")):
			"whiteboard":
				_board = _sign_root(s)
				_board_size = _size_of(s)
			"star_chart":
				_chart = _sign_root(s)
				_chart_size = _size_of(s)
	Feed.changed.connect(func(sections: PackedStringArray) -> void:
		for k in ["tasks", "people", "office"]:
			if k in sections:
				refresh()
				return)
	refresh()


## Writes the whiteboard and the star chart again from the feed (when what they show changed).
func refresh() -> void:
	var tasks := SchoolFeed.tasks()
	var kids := SchoolFeed.children()
	var names := PackedStringArray()
	for id in kids:
		names.append(Words.name_of(id))
	var sig := JSON.stringify([SchoolFeed.day_words(), tasks, names, _practised, Hebrew.enabled])
	if sig == _sig:
		return
	_sig = sig
	_inked.clear()
	if _board != null:
		_clear(_board)
		_write_board(tasks)
	if _chart != null:
		_clear(_chart)
		_write_chart(names)
	set_evening(_night)


## What the class practised today, for the whiteboard's foot (SchoolCrowd: the practices the class spent the most time
## on, in LifePlan.CLASS_ORDER): "Today we practised reading, music and star jumps". [] for none (before any practice
## today, or with the class's life off).
func set_practised(spots: Array) -> void:
	if spots == _practised:
		return
	_practised = spots.duplicate()
	refresh()


## The line at the whiteboard's foot for these practices, or "" for none.
static func practised_line(spots: Array) -> String:
	var said := PackedStringArray()
	for k: Variant in spots:
		if PRACTICE_WORDS.has(String(k)):
			said.append(Hebrew.say(PRACTICE_WORDS[String(k)]))
	if said.is_empty():
		return ""
	var all := said[0] if said.size() == 1 else ", ".join(said.slice(0, said.size() - 1)) + Hebrew.pick(" and ", " ו") + said[said.size() - 1]
	return Hebrew.say("Today we practised ") + all


## The evening comes or goes (EveningCycle: 0 by day, 1 in the evening): the words dim with the room.
func set_evening(m: float) -> void:
	_night = m
	var k := lerpf(1.0, EVENING_DIM, clampf(m, 0.0, 1.0))
	for e: Array in _inked:
		var n: Node = e[0]
		if not is_instance_valid(n):
			continue
		var c: Color = e[1]
		var lit := Color(c.r * k, c.g * k, c.b * k, c.a)
		if n is Label3D:
			(n as Label3D).modulate = lit
		elif n is Sprite3D:
			(n as Sprite3D).modulate = lit


func _write_board(tasks: Array[Dictionary]) -> void:
	var w := _board_size.x
	var h := _board_size.y
	var left := -w * 0.5 + 0.02
	_ink(_text(_board, SchoolFeed.day_words(), h * 0.085, w * 0.6, Vector2(left, h * 0.42), true), DATE_INK)
	_ink(_text(_board, Hebrew.say("Today's tasks"), h * 0.13, w * 0.7, Vector2(left, h * 0.25), true), HEAD_INK)
	var y := h * 0.04
	for i in tasks.size():
		var t: Dictionary = tasks[i]
		var ink: Color = TASK_INKS[i % TASK_INKS.size()]
		_ink(_text(_board, "%d.  %s" % [i + 1, t["title"]], h * 0.095, w * 0.7, Vector2(left, y), true), ink)
		var n := int(t["stars"])
		for s in n:
			var st := Sprite3D.new()
			st.texture = _star_tex
			st.pixel_size = h * 0.1 / float(_star_tex.get_width())
			st.position = Vector3(w * 0.5 - 0.06 - (n - 1 - s) * h * 0.11, y, 0.004)
			if Hebrew.enabled:
				st.position.x *= -1.0
			st.shaded = false
			st.double_sided = false
			st.alpha_cut = SpriteBase3D.ALPHA_CUT_DISCARD
			st.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
			st.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			_board.add_child(st)
			_ink(st, Color.WHITE)
		y -= h * 0.19
	if tasks.is_empty():
		_ink(_text(_board, Hebrew.say("No tasks today: read a book you love!"), h * 0.08, w * 0.9, Vector2(left, y), true), TASK_INKS[0])
	var done := practised_line(_practised)
	if not done.is_empty():
		_ink(_text(_board, done, h * 0.06, w * 0.94, Vector2(left, -h * 0.455), true), PRACTISED_INK)


func _write_chart(names: PackedStringArray) -> void:
	var w := _chart_size.x
	var h := _chart_size.y
	var px := w / CHART_PX
	var col_w := (CHART_NAME_X.y - CHART_NAME_X.x) * px
	for i in mini(names.size(), CHART_ROWS):
		var v := CHART_TOP + (i + 0.5) * CHART_ROW_H
		var at := Vector2(-w * 0.5 + CHART_NAME_X.x * px, h * 0.5 - v * (h / CHART_PX))
		_ink(_text(_chart, names[i], CHART_ROW_H * (h / CHART_PX) * 0.5, col_w, at, true), CHART_INK)


func _ink(n: Node3D, colour: Color) -> void:
	_inked.append([n, colour])


## A line of words on a sign: `height` its letters' height in metres, at most `max_w` wide (smaller letters
## otherwise), at `at` (its middle, or with `left` its left end).
func _text(parent: Node3D, text: String, height: float, max_w: float, at: Vector2, left := false) -> Label3D:
	var l := Label3D.new()
	l.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	l.text = text
	l.font = _font
	l.font_size = 96
	var px := height / 96.0
	var widest := _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 96).x
	if widest * px > max_w and widest > 0.0:
		px = max_w / widest
	l.pixel_size = px
	l.outline_size = 0
	l.shaded = false
	l.double_sided = false
	l.alpha_cut = Label3D.ALPHA_CUT_DISCARD
	l.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var x := at.x + (widest * px * 0.5 if left else 0.0)
	l.position = Vector3(-x if Hebrew.enabled and parent == _board else x, at.y, 0.004)
	parent.add_child(l)
	return l


func _sign_root(s: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = String(s.get("id", "sign")).validate_node_name()
	var q: Array = s.get("rotation", [0, 0, 0, 1])
	var n: Array = s.get("normal", [0, 0, 1])
	var p: Array = s.get("position", [0, 0, 0])
	root.transform = Transform3D(Basis(Quaternion(q[0], q[1], q[2], q[3]).normalized()),
		Vector3(p[0], p[1], p[2]) + Vector3(n[0], n[1], n[2]) * 0.014)
	add_child(root)
	return root


static func _size_of(s: Dictionary) -> Vector2:
	var sz: Array = s.get("size", [1, 1])
	return Vector2(float(sz[0]), float(sz[1]))


static func _clear(n: Node) -> void:
	for ch in n.get_children():
		n.remove_child(ch)
		ch.queue_free()


## A gold star with an orange edge on a clear ground, `px` pixels square, with mipmaps.
static func _star_texture(px: int) -> ImageTexture:
	var img := Image.create(px, px, false, Image.FORMAT_RGBA8)
	img.fill(Color(1, 0.76, 0.23, 0.0))
	var c := Vector2(px, px) * 0.5
	var outer := _star_points(c, px * 0.48, px * 0.2)
	var inner := _star_points(c, px * 0.38, px * 0.16)
	var edge := Color("#f08a1c")
	var gold := Color("#ffc23a")
	for y in px:
		for x in px:
			var hits := 0
			var p := Vector2(x + 0.5, y + 0.5)
			for o: Vector2 in [Vector2(-0.25, -0.25), Vector2(0.25, -0.25), Vector2(-0.25, 0.25), Vector2(0.25, 0.25)]:
				if Geometry2D.is_point_in_polygon(p + o, outer):
					hits += 1
			if hits == 0:
				continue
			var col := gold if Geometry2D.is_point_in_polygon(p, inner) else edge
			col.a = hits / 4.0
			img.set_pixel(x, y, col)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


static func _star_points(c: Vector2, r_out: float, r_in: float) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for i in 10:
		var a := -PI / 2.0 + i * PI / 5.0
		var r := r_out if i % 2 == 0 else r_in
		pts.append(c + Vector2(cos(a), sin(a)) * r)
	return pts
