class_name SoccerTags
extends Control
## The players' tags over the match (SoccerWatch), drawn in 2D like the office's name pills (NamePills): a dark pill
## with light text just over each player's head, a dot in their side's colour (the keeper's own for the keeper), the
## one on the ball's brighter. They read on any window: their text follows the HUD's size and is never smaller than
## MIN_PT points (the office's pills on a phone). Up close and in the replays each shows the player's number and
## name. The wide view shows them too when the screen has room for the names (wide enough for the team size), else
## only the numbers, so a crowded pitch stays clear; the high view of the whole pitch shows only the numbers. Where
## players bunch up, the nearer ones keep their pills: a farther one that would cover a nearer pill shows only its
## number, and none when even that would hide under it. None over a card, or while the match gets ready.

const MIN_PT := 12.0                       ## the smallest text, in points (the office's pills on a phone, the web's 12 px)
const TEXT := 10.5                         ## the text on the HUD's 960 x 640 canvas (about the office's 15 on a desktop)
const BG := Color(0.07, 0.09, 0.14, 0.86)  ## the office's pill
const NAME_MAX := 14                       ## a longer name shows its first word
const NAMES_ROOM := 14.0                   ## the wide view names its players when the screen is this many times the
                                           ## text size wide per player a side (a name pill is 7 to 9 times as wide)
const NAME_COVER := 0.25                   ## a name pill with more of it over nearer pills than this: the number only
const NUMBER_COVER := 0.6                  ## and a number pill with more than this over them: no pill
const RIM := 1.0                           ## the pill's rim, and its soft edge outside it (px)
const ENDS := 9                            ## points on each round end of a pill
const DOT := 16                            ## points around the dot
## a pill's points: its middle, five rings of its outline (the fill's edge, the rim's two edges over it, the soft
## edge's two outside), the dot's middle and four rings (the dot's edge, its light ring's two edges, its soft edge)
const POINTS := 1 + 5 * 2 * ENDS + 1 + 4 * DOT
const INK := Color(1, 1, 1, 0.97)

var watch: SoccerWatch
var drawn: Array[Dictionary] = []          ## the pills of the last frame, far ones first: {i, text, rect, depth}
var _font: Font
var _shapes := {}                          ## a pill's look -> [its points at (0, 0), their colours]
var _index := {}                           ## a count of pills -> their triangles (every pill has the same ones)


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_font = Ui.font(700, true)


func _process(_delta: float) -> void:
	queue_redraw()


## The tags' text size in this control's units: the HUD's, never under MIN_PT points.
func text_size() -> float:
	var s := watch.hud.canvas_scale() if watch != null and watch.hud != null else 1.0
	return maxf(TEXT * s, MIN_PT * units_per_point())


## This control's units in one point of the screen (the 2D parts scale with the window on a desktop; on a phone one
## unit is one point; with no screen, as in a headless run, one unit is one point too, as Layout.ratio() has it).
func units_per_point() -> float:
	if DisplayServer.get_name() == "headless" or get_viewport() == null:
		return 1.0
	var k := get_viewport().get_final_transform().get_scale().y
	return Layout.ratio() / k if k > 0.0 else 1.0


## What the tags show now: "names" (number and name) up close, in the replays and in a wide view with room for
## them; else "numbers".
func mode() -> String:
	if watch == null or watch.director == null or watch.tl == null:
		return "numbers"
	var shot := "replay" if watch.in_replay() else watch.director.shot
	if shot == "close" or shot == "replay":
		return "names"
	if shot == "wide" and size.x >= float(watch.tl.size) * text_size() * NAMES_ROOM:
		return "names"
	return "numbers"


## The name a tag shows: the whole name, or its first word when it is long.
static func short_name(n: String) -> String:
	if n.length() <= NAME_MAX:
		return n
	var first := n.get_slice(" ", 0)
	return first if first.length() <= NAME_MAX else first.left(NAME_MAX - 1) + "…"


## The name on a player's tag: a bot's with the robot, as its name pill in the club (in a sport world a bot is an
## athlete, so it looks like a person), the whole name or its first word.
static func tag_name(player_name: String, bot: bool) -> String:
	return ("🤖 " if bot else "") + short_name(player_name)


## The pills where the players are on screen now, far ones first (the one on the ball last): {i, text, rect, depth}.
## They are placed nearest first, so a nearer player's pill always shows whole.
func pills() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if watch == null or watch.plan == null or watch.warming() or watch.card() != "":
		return out
	var view := watch.view
	var cam := watch.cam
	if not is_instance_valid(view) or cam == null or watch.vp.size.x < 8:
		return out
	var k := size / Vector2(watch.vp.size)
	var fs := text_size()
	var names := mode() == "names"
	var found: Array[Dictionary] = []
	for r in view.rigs:
		var p3 := view.tag_point(r)
		if cam.is_position_behind(p3):
			continue
		var depth := -1.0 if r.i == view.carrier else cam.global_position.distance_squared_to(p3)
		found.append({"i": r.i, "at": cam.unproject_position(p3) * k, "depth": depth})
	found.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.depth) < float(b.depth))
	var screen := Rect2(Vector2.ZERO, size)
	for f: Dictionary in found:
		var pp: SoccerPlan.PlayerPlan = watch.plan.players[int(f.i)]
		var texts: Array[String] = [str(pp.number)]
		if names:
			var tp := watch.plan.tl.player(pp.id)
			texts.push_front("%d  %s" % [pp.number, tag_name(pp.name, tp != null and tp.bot)])
		for j in texts.size():
			var rect := pill_rect(f.at, texts[j], fs)
			if covered(rect, out) <= (NUMBER_COVER if j == texts.size() - 1 else NAME_COVER):
				if rect.intersects(screen):
					out.append({"i": int(f.i), "text": texts[j], "rect": rect, "depth": f.depth})
				break
	out.reverse()
	return out


## A pill's place for this text: its middle over the point, its bottom a little above it.
func pill_rect(at: Vector2, text: String, fs: float) -> Rect2:
	var isz := roundi(fs)
	var w := fs * 2.19 + _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	var h := _font.get_height(isz) + fs * 0.56
	return Rect2((at - Vector2(w * 0.5, h + fs * 0.3)).round(), Vector2(w, h).round())


## How much of a rect the placed pills cover, at most (0 to 1).
static func covered(rect: Rect2, placed: Array[Dictionary]) -> float:
	var most := 0.0
	var area := maxf(1.0, rect.get_area())
	for p: Dictionary in placed:
		var o: Rect2 = p.rect
		if o.intersects(rect):
			most = maxf(most, o.intersection(rect).get_area() / area)
	return most


## The pills in a few batches, not a few per pill: a pill goes one layer over the farther pills it overlaps, and a
## layer draws all its pills' shapes as one set of triangles, then all their text, so a nearer pill still covers a
## farther one.
func _draw() -> void:
	drawn = pills()
	if drawn.is_empty():
		return
	var fs := text_size()
	var isz := roundi(fs)
	var base := (_font.get_ascent(isz) - _font.get_descent(isz)) * 0.5
	var layer := PackedInt32Array()
	var top := 0
	for a in drawn.size():
		var l := 0
		for b in a:
			if (drawn[b].rect as Rect2).intersects(drawn[a].rect):
				l = maxi(l, layer[b] + 1)
		layer.append(l)
		top = maxi(top, l)
	for l in top + 1:
		var pts := PackedVector2Array()
		var cols := PackedColorArray()
		var count := 0
		for a in drawn.size():
			if layer[a] == l:
				var shape := _shape(drawn[a], fs)
				pts.append_array(Transform2D(0.0, (drawn[a].rect as Rect2).position) * (shape[0] as PackedVector2Array))
				cols.append_array(shape[1] as PackedColorArray)
				count += 1
		RenderingServer.canvas_item_add_triangle_array(get_canvas_item(), _indices(count), pts, cols)
		for a in drawn.size():
			if layer[a] == l:
				var rect: Rect2 = drawn[a].rect
				draw_string(_font, Vector2(rect.position.x + fs * 1.57, rect.get_center().y + base), String(drawn[a].text),
					HORIZONTAL_ALIGNMENT_LEFT, -1, isz, INK)


## A pill's points at (0, 0) and their colours, kept by its look: the dark pill with a thin rim (bright on the one on
## the ball) and a soft edge, and the dot in the side's colour (the keeper's own) with a light ring.
func _shape(p: Dictionary, fs: float) -> Array:
	var size: Vector2 = (p.rect as Rect2).size
	var colour: Color = watch.view.rigs[int(p.i)].colour
	var on_ball := int(p.i) == watch.view.carrier
	var key := "%d %d %.2f %s %s" % [size.x, size.y, fs, on_ball, colour.to_html()]
	if _shapes.has(key):
		return _shapes[key]
	if _shapes.size() > 512:
		_shapes.clear()
	var fill := Color(BG, 0.94 if on_ball else BG.a)
	var rim := Color(1, 1, 1, 0.7 if on_ball else 0.1)
	var edge := fill.blend(rim)
	var rad := size.y * 0.5
	var pts := PackedVector2Array([Vector2(size.x * 0.5, rad)])
	var cols := PackedColorArray([fill])
	for ring: Array in [[rad, fill], [rad - RIM, rim], [rad, rim], [rad, edge], [rad + RIM, Color(edge, 0.0)]]:
		pts.append_array(_outline(size, ring[0]))
		cols.append_array(_same(ring[1], 2 * ENDS))
	var c := Vector2(fs * 0.62 + fs * 0.275, rad)
	var dr := fs * 0.275
	var light := Color(1, 1, 1, 0.6)
	pts.append(c)
	cols.append(colour)
	for ring: Array in [[dr, colour], [dr - 0.5, light], [dr + 0.5, light], [dr + 1.5, Color(light, 0.0)]]:
		pts.append_array(_circle(c, ring[0]))
		cols.append_array(_same(ring[1], DOT))
	_shapes[key] = [pts, cols]
	return _shapes[key]


## The triangles of this many pills, each pill's points following the one before's.
func _indices(count: int) -> PackedInt32Array:
	if _index.has(count):
		return _index[count]
	var one := PackedInt32Array()
	var n := 2 * ENDS
	_fan(one, 0, 1, n)                     # the fill
	_band(one, 1 + n, 1 + 2 * n, n)        # the rim
	_band(one, 1 + 3 * n, 1 + 4 * n, n)    # the soft edge
	var d := 1 + 5 * n
	_fan(one, d, d + 1, DOT)               # the dot
	_band(one, d + 1 + DOT, d + 1 + 2 * DOT, DOT)  # its light ring
	_band(one, d + 1 + 2 * DOT, d + 1 + 3 * DOT, DOT)  # its soft edge
	var out := PackedInt32Array()
	for k in count:
		for v in one:
			out.append(v + k * POINTS)
	_index[count] = out
	return out


## A pill's outline at this distance from the middle line of its round ends (2 * ENDS points, around it).
static func _outline(size: Vector2, d: float) -> PackedVector2Array:
	var rad := size.y * 0.5
	var out := PackedVector2Array()
	for i in ENDS:
		out.append(Vector2(rad, rad) + Vector2.from_angle(PI * 0.5 + PI * i / (ENDS - 1)) * d)
	for i in ENDS:
		out.append(Vector2(size.x - rad, rad) + Vector2.from_angle(-PI * 0.5 + PI * i / (ENDS - 1)) * d)
	return out


static func _circle(c: Vector2, d: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in DOT:
		out.append(c + Vector2.from_angle(TAU * i / DOT) * d)
	return out


static func _same(colour: Color, n: int) -> PackedColorArray:
	var out := PackedColorArray()
	out.resize(n)
	out.fill(colour)
	return out


## Triangles from a middle point to a ring of n points.
static func _fan(out: PackedInt32Array, mid: int, ring: int, n: int) -> void:
	for i in n:
		out.append(mid)
		out.append(ring + i)
		out.append(ring + (i + 1) % n)


## Triangles joining two rings of n points.
static func _band(out: PackedInt32Array, a: int, b: int, n: int) -> void:
	for i in n:
		var j := (i + 1) % n
		for v in [a + i, b + i, b + j, a + i, b + j, a + j]:
			out.append(v)
