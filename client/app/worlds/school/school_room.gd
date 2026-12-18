# SPDX-License-Identifier: Apache-2.0
class_name SchoolRoom
extends Node3D
## What changes in the classroom from day to day while the class lives (SchoolCrowd; docs/worlds.md, "The classroom's
## life"): the easel shows the day's painting (a child's picture: a sun, a rainbow, a flower, a house, a tree, the
## bunny, a fish or a night of stars, in the day's colours), and the class's plant grows: a sunflower comes up out of the
## pot a child waters, a little taller each day, opens its flower once it is grown and goes on GROW_DAYS days in all;
## then the class sows a new one. Both come from the world's id and its day only (LifePlan.day_of, the world's clock):
## every screen shows the same. They dim with the room in the evening (set_evening), as the board's words do. With the
## life off the room is as it was: none of this shows (show_day -1).
## No new look of its own: the painting is drawn as the board's stars are (an unshaded sprite), and the plant takes the
## material of the garden's flowers in the floor scene (Live/flowers), so nothing new is built for the screen.

const GROW_DAYS := 12                    ## a sunflower's days, from a sprout to the last day of its flower
const PAINT_PX := Vector2i(64, 72)       ## the painting's pixels
const CANVAS := Vector2(0.46, 0.52)      ## the easel's picture (tools/build_classroom.gd: the canvas, its picture)
const CANVAS_AT := Vector3(0.0, 0.5, -0.33)   ## the canvas's middle from the painter's place, in their frame
const CANVAS_TILT := 0.1                 ## the canvas leans back
const POT_AHEAD := 0.3                   ## the watered pot: this far in front of the waterer's place
const STEM_FROM := 0.12                  ## the sunflower's stem starts in the pot's leaves
const DESIGNS := ["sun", "rainbow", "flower", "house", "tree", "bunny", "fish", "stars"]
const EVENING_DIM := 0.5
## A child's paint pots.
const PAINTS := [Color("#ff5a5f"), Color("#ff9a3c"), Color("#ffd23f"), Color("#5cc97a"), Color("#4aa3e8"),
	Color("#9b6bd6"), Color("#ff7eb6")]
const PAPER := Color("#fffaf0")
const GRASS := Color("#5cbf5a")
const STEM := Color("#5f9e3c")
const LEAF := Color("#6cb446")
const PETAL := Color("#ffc928")
const SEEDS := Color("#7a4a22")

var painting: Sprite3D
var plant: MeshInstance3D
var day := -1          ## the day it shows (LifePlan.day_of), -1 for none (the life is off)
var design := ""       ## the day's painting (DESIGNS)
var growth := 0.0      ## the plant's: 0 a sprout, 1 its last day in flower
var _pot := Vector3.INF
var _night := 0.0


## Finds its places in the layout (the easel, the plant a child waters) and the garden flowers' material in the floor
## scene under `floors`. Shows nothing yet.
func build(layout: Dictionary, floors: Node) -> void:
	for st: Dictionary in layout.get("seats", []):
		var p: Array = st.get("position", [0, 0, 0])
		var at := Vector3(float(p[0]), float(p[1]), float(p[2]))
		var f := float(st.get("facing", 0.0))
		match String(st.get("id", "")):
			"easel":
				painting = _painting_at(at, f)
			"plants":
				_pot = at + Vector3(sin(f), 0.0, cos(f)) * POT_AHEAD
	if _pot != Vector3.INF:
		plant = MeshInstance3D.new()
		plant.name = "ClassPlant"
		plant.position = _pot
		plant.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		plant.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		plant.material_override = _flowers_material(floors)
		plant.visible = false
		add_child(plant)


## The painting on the easel's canvas, a few millimetres in front of the picture the room has there.
func _painting_at(spot: Vector3, facing: float) -> Sprite3D:
	var s := Sprite3D.new()
	s.name = "DayPainting"
	var eb := Basis(Vector3.UP, facing - PI)   # the easel's own frame: its canvas faces the painter (+z)
	var cb := eb * Basis(Vector3.RIGHT, -CANVAS_TILT)
	s.transform = Transform3D(cb, spot + eb * CANVAS_AT + cb * Vector3(0, 0, 0.004))
	s.pixel_size = CANVAS.x / float(PAINT_PX.x)
	s.shaded = false
	s.double_sided = false
	s.alpha_cut = SpriteBase3D.ALPHA_CUT_DISCARD
	s.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	s.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	s.visible = false
	add_child(s)
	return s


## The garden flowers' material (the floor scene's Live/flowers: vertex colours, lit live), else one like it.
static func _flowers_material(floors: Node) -> Material:
	var n := floors.find_child("flowers", true, false) if floors != null else null
	if n is MeshInstance3D and (n as MeshInstance3D).mesh != null and (n as MeshInstance3D).mesh.get_surface_count() > 0:
		var m := (n as MeshInstance3D).get_active_material(0)
		if m != null:
			return m
	var s := StandardMaterial3D.new()
	s.roughness = 0.6
	s.vertex_color_use_as_albedo = true
	s.vertex_color_is_srgb = true
	return s


## The world's day `d` in the room (LifePlan.day_of), for the world `key`; -1: as the room was, none of it.
func show_day(key: String, d: int) -> void:
	if d == day and (d < 0 or not design.is_empty()):
		return
	day = d
	if d < 0:
		design = ""
		for n: Node3D in [painting, plant]:
			if n != null:
				n.visible = false
		return
	design = design_of(key, d)
	growth = growth_of(key, d)
	if painting != null:
		var img := picture(design, LifePlan.mix(seed_of(key), d, 12))
		painting.texture = ImageTexture.create_from_image(img)
		painting.visible = true
	if plant != null:
		plant.mesh = sunflower(growth)
		plant.visible = true
	set_evening(_night)


## The evening comes or goes (EveningCycle: 0 by day, 1 in the evening): the painting dims with the room.
func set_evening(m: float) -> void:
	_night = m
	var k := lerpf(1.0, EVENING_DIM, clampf(m, 0.0, 1.0))
	if painting != null:
		painting.modulate = Color(k, k, k, 1.0)


static func seed_of(key: String) -> int:
	return (key + "#room").md5_text().left(7).hex_to_int()


## The day's painting for the world `key`: one of DESIGNS, another the next day.
static func design_of(key: String, d: int) -> String:
	var sd := seed_of(key)
	var i := LifePlan.mix(sd, d, 11) % DESIGNS.size()
	if i == LifePlan.mix(sd, d - 1, 11) % DESIGNS.size():
		i = (i + 1) % DESIGNS.size()   # never the same picture two days running
	return String(DESIGNS[i])


## How grown the class's sunflower is on day `d`: 0 the day it comes up, 1 its last day (GROW_DAYS in all).
static func growth_of(key: String, d: int) -> float:
	return float(posmod(d + seed_of(key) % GROW_DAYS, GROW_DAYS)) / float(GROW_DAYS - 1)


# --- the painting -------------------------------------------------------------------------------------------------------

## A child's painting of `what` (DESIGNS) on paper, its colours from `r`: PAINT_PX, with mipmaps.
static func picture(what: String, r: int) -> Image:
	var img := Image.create(PAINT_PX.x, PAINT_PX.y, false, Image.FORMAT_RGBA8)
	img.fill(PAPER)
	var w := float(PAINT_PX.x)
	var h := float(PAINT_PX.y)
	var a: Color = PAINTS[r % PAINTS.size()]
	var b: Color = PAINTS[(r / 7 + 3) % PAINTS.size()]
	if b == a:
		b = PAINTS[(PAINTS.find(a) + 2) % PAINTS.size()]
	match what:
		"sun":
			_rect(img, Rect2(0, h * 0.84, w, h * 0.16), GRASS)
			for k in 10:
				var t := TAU * k / 10.0 + 0.2
				_line(img, Vector2(w * 0.5, h * 0.42) + Vector2(cos(t), sin(t)) * w * 0.27,
					Vector2(w * 0.5, h * 0.42) + Vector2(cos(t), sin(t)) * w * 0.4, 2.2, PAINTS[1])
			_disc(img, Vector2(w * 0.5, h * 0.42), w * 0.22, PAINTS[2])
			_disc(img, Vector2(w * 0.43, h * 0.39), w * 0.025, Color("#3a2c2a"))
			_disc(img, Vector2(w * 0.57, h * 0.39), w * 0.025, Color("#3a2c2a"))
			_ring(img, Vector2(w * 0.5, h * 0.44), w * 0.1, w * 0.13, 0.3, PI - 0.3, Color("#3a2c2a"))
			_flower(img, Vector2(w * 0.18, h * 0.86), w * 0.05, a)
			_flower(img, Vector2(w * 0.82, h * 0.88), w * 0.05, b)
		"rainbow":
			var c := Vector2(w * 0.5, h * 0.78)
			var bands := [PAINTS[0], PAINTS[1], PAINTS[2], PAINTS[3], PAINTS[4], PAINTS[5]]
			for k in bands.size():
				var r0 := w * (0.44 - k * 0.055)
				_ring(img, c, r0 - w * 0.055, r0, PI, TAU, bands[k])
			for x: float in [0.14, 0.86]:
				for o: Vector2 in [Vector2(-0.07, 0.0), Vector2(0.0, -0.04), Vector2(0.07, 0.0)]:
					_disc(img, Vector2(w * (x + o.x), h * (0.8 + o.y)), w * 0.08, Color("#e9f2fb"))
		"flower":
			_rect(img, Rect2(0, h * 0.88, w, h * 0.12), GRASS)
			_line(img, Vector2(w * 0.5, h * 0.92), Vector2(w * 0.5, h * 0.42), 3.0, STEM)
			_ellipse(img, Vector2(w * 0.38, h * 0.68), w * 0.1, h * 0.04, LEAF)
			_ellipse(img, Vector2(w * 0.62, h * 0.6), w * 0.1, h * 0.04, LEAF)
			_flower(img, Vector2(w * 0.5, h * 0.36), w * 0.13, a)
			_disc(img, Vector2(w * 0.86, h * 0.12), w * 0.09, PAINTS[2])
		"house":
			_rect(img, Rect2(0, h * 0.86, w, h * 0.14), GRASS)
			_rect(img, Rect2(w * 0.22, h * 0.5, w * 0.56, h * 0.37), a)
			_poly(img, PackedVector2Array([Vector2(w * 0.14, h * 0.52), Vector2(w * 0.86, h * 0.52),
				Vector2(w * 0.5, h * 0.22)]), b)
			_rect(img, Rect2(w * 0.44, h * 0.66, w * 0.13, h * 0.21), Color("#8a5a3c"))
			_rect(img, Rect2(w * 0.28, h * 0.58, w * 0.11, h * 0.1), Color("#bfe3ff"))
			_rect(img, Rect2(w * 0.62, h * 0.58, w * 0.11, h * 0.1), Color("#bfe3ff"))
			_disc(img, Vector2(w * 0.85, h * 0.12), w * 0.09, PAINTS[2])
		"tree":
			_rect(img, Rect2(0, h * 0.86, w, h * 0.14), GRASS)
			_rect(img, Rect2(w * 0.44, h * 0.5, w * 0.12, h * 0.38), Color("#8a5a3c"))
			_disc(img, Vector2(w * 0.5, h * 0.38), w * 0.26, LEAF)
			_disc(img, Vector2(w * 0.3, h * 0.48), w * 0.15, LEAF)
			_disc(img, Vector2(w * 0.7, h * 0.48), w * 0.15, LEAF)
			for p: Vector2 in [Vector2(0.4, 0.32), Vector2(0.6, 0.4), Vector2(0.32, 0.5), Vector2(0.68, 0.52),
					Vector2(0.5, 0.22)]:
				_disc(img, Vector2(w * p.x, h * p.y), w * 0.04, a if a != PAINTS[3] else PAINTS[0])
		"bunny":
			_rect(img, Rect2(0, h * 0.86, w, h * 0.14), GRASS)
			var fur := Color("#f3efe9") if r % 3 != 0 else Color("#c9a27e")
			_line(img, Vector2(w * 0.42, h * 0.36), Vector2(w * 0.36, h * 0.1), 7.0, fur)
			_line(img, Vector2(w * 0.58, h * 0.36), Vector2(w * 0.64, h * 0.1), 7.0, fur)
			_line(img, Vector2(w * 0.42, h * 0.33), Vector2(w * 0.375, h * 0.14), 2.5, Color("#ffb3c7"))
			_line(img, Vector2(w * 0.58, h * 0.33), Vector2(w * 0.625, h * 0.14), 2.5, Color("#ffb3c7"))
			_ellipse(img, Vector2(w * 0.5, h * 0.68), w * 0.24, h * 0.18, fur)
			_disc(img, Vector2(w * 0.5, h * 0.42), w * 0.17, fur)
			_disc(img, Vector2(w * 0.44, h * 0.4), w * 0.025, Color("#3a2c2a"))
			_disc(img, Vector2(w * 0.56, h * 0.4), w * 0.025, Color("#3a2c2a"))
			_disc(img, Vector2(w * 0.5, h * 0.46), w * 0.022, Color("#ff8fae"))
			_disc(img, Vector2(w * 0.78, h * 0.82), w * 0.05, PAINTS[1])
		"fish":
			img.fill(Color("#cfe9fb"))
			_line(img, Vector2(w * 0.14, h), Vector2(w * 0.1, h * 0.62), 3.0, STEM)
			_line(img, Vector2(w * 0.88, h), Vector2(w * 0.92, h * 0.68), 3.0, STEM)
			_poly(img, PackedVector2Array([Vector2(w * 0.66, h * 0.5), Vector2(w * 0.9, h * 0.36),
				Vector2(w * 0.9, h * 0.64)]), b)
			_ellipse(img, Vector2(w * 0.44, h * 0.5), w * 0.27, h * 0.15, a)
			_disc(img, Vector2(w * 0.3, h * 0.46), w * 0.04, Color.WHITE)
			_disc(img, Vector2(w * 0.3, h * 0.46), w * 0.02, Color("#3a2c2a"))
			for p: Vector2 in [Vector2(0.2, 0.3), Vector2(0.15, 0.2), Vector2(0.22, 0.1)]:
				_ring(img, Vector2(w * p.x, h * p.y), w * 0.025, w * 0.04, 0.0, TAU, Color.WHITE)
		"stars":
			img.fill(Color("#2c3a7a"))
			_disc(img, Vector2(w * 0.74, h * 0.2), w * 0.14, PAINTS[2])
			_disc(img, Vector2(w * 0.68, h * 0.16), w * 0.12, Color("#2c3a7a"))
			for k in 6:
				var p := Vector2(w * (0.14 + fposmod(k * 0.37 + (r % 5) * 0.11, 0.72)),
					h * (0.36 + fposmod(k * 0.23, 0.55)))
				_star(img, p, w * (0.07 if k % 2 == 0 else 0.05), PAINTS[2] if k % 3 != 0 else Color.WHITE)
	img.generate_mipmaps()
	return img


static func _blend(img: Image, x: int, y: int, col: Color, cover: float) -> void:
	if cover <= 0.0 or x < 0 or y < 0 or x >= img.get_width() or y >= img.get_height():
		return
	img.set_pixel(x, y, img.get_pixel(x, y).lerp(col, minf(cover, 1.0)) if cover < 1.0 else col)


## A filled disc with soft edges (a dab of paint).
static func _disc(img: Image, c: Vector2, rad: float, col: Color) -> void:
	_ellipse(img, c, rad, rad, col)


static func _ellipse(img: Image, c: Vector2, rx: float, ry: float, col: Color) -> void:
	for y in range(floori(c.y - ry - 1.0), ceili(c.y + ry + 1.0)):
		for x in range(floori(c.x - rx - 1.0), ceili(c.x + rx + 1.0)):
			var d := Vector2((x + 0.5 - c.x) / rx, (y + 0.5 - c.y) / ry).length()
			_blend(img, x, y, col, (1.0 - d) * minf(rx, ry) + 0.5)


## A band between two radii from angle `a0` to `a1` (a rainbow's arc: PI to TAU is its upper half).
static func _ring(img: Image, c: Vector2, r0: float, r1: float, a0: float, a1: float, col: Color) -> void:
	for y in range(floori(c.y - r1 - 1.0), ceili(c.y + r1 + 1.0)):
		for x in range(floori(c.x - r1 - 1.0), ceili(c.x + r1 + 1.0)):
			var v := Vector2(x + 0.5 - c.x, y + 0.5 - c.y)
			var t := fposmod(v.angle(), TAU)
			if a1 - a0 < TAU - 0.001 and (t < a0 or t > a1):
				continue
			var d := v.length()
			_blend(img, x, y, col, minf(d - r0, r1 - d) + 0.5)


## A brush stroke from `a` to `b`, `width` pixels wide, with round ends.
static func _line(img: Image, a: Vector2, b: Vector2, width: float, col: Color) -> void:
	var half := width * 0.5
	var lo := Vector2(minf(a.x, b.x), minf(a.y, b.y)) - Vector2.ONE * (half + 1.0)
	var hi := Vector2(maxf(a.x, b.x), maxf(a.y, b.y)) + Vector2.ONE * (half + 1.0)
	for y in range(floori(lo.y), ceili(hi.y)):
		for x in range(floori(lo.x), ceili(hi.x)):
			var p := Vector2(x + 0.5, y + 0.5)
			var d := p.distance_to(Geometry2D.get_closest_point_to_segment(p, a, b))
			_blend(img, x, y, col, half - d + 0.5)


static func _rect(img: Image, r: Rect2, col: Color) -> void:
	var ri := Rect2i(Vector2i(r.position.round()), Vector2i(r.size.round())) \
		.intersection(Rect2i(Vector2i.ZERO, img.get_size()))
	if ri.has_area():
		img.fill_rect(ri, col)


static func _poly(img: Image, pts: PackedVector2Array, col: Color) -> void:
	var box := Rect2(pts[0], Vector2.ZERO)
	for p in pts:
		box = box.expand(p)
	for y in range(floori(box.position.y), ceili(box.end.y)):
		for x in range(floori(box.position.x), ceili(box.end.x)):
			if Geometry2D.is_point_in_polygon(Vector2(x + 0.5, y + 0.5), pts):
				_blend(img, x, y, col, 1.0)


## A flower of six petals round a yellow middle.
static func _flower(img: Image, c: Vector2, rad: float, col: Color) -> void:
	for k in 6:
		var t := TAU * k / 6.0
		_disc(img, c + Vector2(cos(t), sin(t)) * rad, rad * 0.62, col)
	_disc(img, c, rad * 0.6, PAINTS[2] if col != PAINTS[2] else PAINTS[1])


static func _star(img: Image, c: Vector2, rad: float, col: Color) -> void:
	var pts := PackedVector2Array()
	for i in 10:
		var t := -PI / 2.0 + i * PI / 5.0
		pts.append(c + Vector2(cos(t), sin(t)) * (rad if i % 2 == 0 else rad * 0.45))
	_poly(img, pts, col)


# --- the plant ----------------------------------------------------------------------------------------------------------

## The class's sunflower at `g` (0 a sprout, 1 its last day): a stem up out of the pot's leaves, a pair of leaves for
## every stage it has grown, a green bud once it is half grown, then its flower, open wider each day. In the pot's own
## frame, with vertex colours (the garden flowers' material), every face both ways (a leaf is seen from below too).
static func sunflower(g: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tall := 0.1 + 0.5 * g
	var top := Vector3(0.012 * sin(g * 5.0), STEM_FROM + tall, 0.0)
	var w := 0.006 + 0.006 * g
	_tube(st, Vector3(0, STEM_FROM, 0), top, w, w * 0.7, STEM)
	var pairs := 1 + floori(g * 4.0)
	for k in pairs:
		var y := STEM_FROM + tall * (0.3 + 0.55 * float(k) / maxf(pairs, 1))
		var size := (0.05 + 0.05 * g) * (1.0 - 0.25 * float(k) / maxf(pairs, 1))
		for side: float in [-1.0, 1.0]:
			var turn := side * PI / 2.0 + k * 1.1
			_leaf(st, Vector3(0, y, 0), Vector3(cos(turn), 0.45, sin(turn)).normalized(), size)
	if g >= 0.5:
		var open := clampf((g - 0.62) / 0.3, 0.0, 1.0)
		var face := Vector3(0.35, 0.2, 1.0).normalized()   # the flower looks to the room's open front
		if open <= 0.0:
			_head(st, top, face, 0.025, 0.0)
		else:
			_head(st, top, face, 0.035 + 0.03 * open, open)
	return st.commit()


## A triangle seen from both sides, each side lit as the side it is (Godot's front faces wind clockwise).
static func _tri(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	var n := (c - a).cross(b - a).normalized()
	for side in 2:
		st.set_color(col)
		st.set_normal(n if side == 0 else -n)
		st.add_vertex(a)
		st.set_normal(n if side == 0 else -n)
		st.add_vertex(b if side == 0 else c)
		st.set_normal(n if side == 0 else -n)
		st.add_vertex(c if side == 0 else b)


## A stem: a six-sided tube from `a` to `b`.
static func _tube(st: SurfaceTool, a: Vector3, b: Vector3, r0: float, r1: float, col: Color) -> void:
	var up := (b - a).normalized()
	var side := up.cross(Vector3.FORWARD if absf(up.z) < 0.9 else Vector3.RIGHT).normalized()
	var fwd := side.cross(up)
	for i in 6:
		var t0 := TAU * i / 6.0
		var t1 := TAU * (i + 1) / 6.0
		var d0 := side * cos(t0) + fwd * sin(t0)
		var d1 := side * cos(t1) + fwd * sin(t1)
		_tri(st, a + d0 * r0, a + d1 * r0, b + d1 * r1, col)
		_tri(st, a + d0 * r0, b + d1 * r1, b + d0 * r1, col)


## A leaf from the stem at `at` out along `dir`, `size` long: a pointed oval, folded a little along its middle.
static func _leaf(st: SurfaceTool, at: Vector3, dir: Vector3, size: float) -> void:
	var across := dir.cross(Vector3.UP).normalized() * size * 0.32
	var mid := at + dir * size * 0.5
	var tip := at + dir * size + Vector3(0, -size * 0.12, 0)
	var fold := Vector3(0, size * 0.06, 0)
	_tri(st, at, mid + across, mid + fold, LEAF)
	_tri(st, at, mid + fold, mid - across, LEAF)
	_tri(st, mid + across, tip, mid + fold, LEAF)
	_tri(st, mid + fold, tip, mid - across, LEAF)


## The flower's head at `at` looking along `face`: a bud (open 0) or a brown middle with yellow petals round it.
static func _head(st: SurfaceTool, at: Vector3, face: Vector3, rad: float, open: float) -> void:
	var u := face.cross(Vector3.UP).normalized()
	var v := u.cross(face).normalized()
	var mid := at + face * 0.01
	var n := 12
	var inner := rad * (0.5 if open > 0.0 else 1.0)
	for i in n:
		var t0 := TAU * i / n
		var t1 := TAU * (i + 1) / n
		_tri(st, mid, mid + (u * cos(t0) + v * sin(t0)) * inner, mid + (u * cos(t1) + v * sin(t1)) * inner,
			SEEDS if open > 0.0 else STEM)
	if open <= 0.0:
		return
	for i in n:
		var t := TAU * (i + 0.5) / n
		var d := u * cos(t) + v * sin(t)
		var e := u * cos(t + PI / 2.0) + v * sin(t + PI / 2.0)
		var base := mid + d * inner * 0.9 - face * 0.002
		var tip := mid + d * rad * (1.0 + 0.9 * open) - face * 0.01 * (1.0 - open)
		_tri(st, base + e * rad * 0.22, tip, base - e * rad * 0.22, PETAL)
