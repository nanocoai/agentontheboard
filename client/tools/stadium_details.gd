extends RefCounted
## The club ground's small parts (tools/build_stadium.gd): the LED boards round the pitch, the players' tunnel, the
## clubhouse's windows, the stand's trusses and handrails, and the things people leave about (benches, bins, kit
## bags, a ball cart, lamp posts, string lights); the terrace's café tables, chairs and parasols, the tea hut; the
## training kit (water bottles, ball sacks, tactics boards, slalom poles, hurdles, stacked cones), bikes and their
## rack, flag poles and bunting. Each adds faces to the place kits it is given.

const Kit := preload("res://tools/place_kit.gd")
const Art := preload("res://tools/stadium_art.gd")
const Scenery := preload("res://tools/stadium_scenery.gd")

## An LED board's face: its height and its bottom above the ground (metres).
const BOARD_FACE_H := 0.63
const BOARD_FACE_Y := 0.12


## The atlas rows of the boards' texture (Art.led_boards): row `i`'s top and bottom V.
static func board_v(row: int) -> Vector2:
	var rows := Art.nextpo2(Art.BOARDS.size() * Art.BOARD_LEDS.y * Art.LED_CELL)
	var h := float(Art.BOARD_LEDS.y * Art.LED_CELL)
	return Vector2(h * row / rows, h * (row + 1) / rows)


## An LED advertising board standing on the ground at `foot` (the middle of its front's bottom), facing `facing`
## (horizontal), `width` long, showing atlas row `row`: a painted steel case on a plinth, the LED face in front (in
## `face`; it glows), two struts behind.
static func led_board(k: Kit, face: Kit, foot: Vector3, facing: Vector3, width: float, row: int) -> void:
	var f := Vector3(facing.x, 0, facing.z).normalized()
	var right := Vector3.UP.cross(f).normalized()
	var yaw := atan2(f.x, f.z)
	var d := 0.12
	k.box(foot - f * d * 0.5 + Vector3(0, BOARD_FACE_Y + BOARD_FACE_H * 0.5 - 0.02, 0),
		Vector3(width + 0.05, BOARD_FACE_H + 0.12, d), "board_back", yaw, Kit.ALL & ~Kit.NY)
	# the plinth, under the case only: the ground by the pitch stays level with its grass (test_pitch_turf)
	k.box(foot - f * 0.06 + Vector3(0, 0.03, 0), Vector3(width, 0.06, 0.16), "board_back", yaw)
	# the legs propping it from behind, with a foot each
	var legs := 3 if width > 3.0 else 2
	for i in legs:
		var s := (float(i) / (legs - 1) - 0.5) * (width - 0.7)
		var top := foot - f * 0.13 + right * s + Vector3(0, BOARD_FACE_Y + BOARD_FACE_H - 0.08, 0)
		var bottom := foot - f * 0.62 + right * s + Vector3(0, 0.02, 0)
		k.beam(top, bottom, 0.05, 0.05, "board_back")
		k.box(bottom + Vector3(0, 0.01, 0), Vector3(0.14, 0.02, 0.22), "board_back", yaw)
	var v := board_v(row)
	var y0 := BOARD_FACE_Y
	var y1 := BOARD_FACE_Y + BOARD_FACE_H
	var p := foot + f * 0.004
	face.face(PackedVector3Array([p - right * width * 0.5 + Vector3(0, y0, 0), p + right * width * 0.5 + Vector3(0, y0, 0),
		p + right * width * 0.5 + Vector3(0, y1, 0), p - right * width * 0.5 + Vector3(0, y1, 0)]), f, "led_boards",
		PackedVector2Array([Vector2(0, v.y), Vector2(1, v.y), Vector2(1, v.x), Vector2(0, v.x)]))


## The players' tunnel, folded back (a telescopic tunnel: hoops under a fabric cover) at `foot` (the middle of its
## open front's bottom), facing `facing`: `w` wide, `h` tall, `depth` folded.
static func tunnel(k: Kit, foot: Vector3, facing: Vector3, w := 2.5, h := 2.45, depth := 1.1) -> void:
	var f := Vector3(facing.x, 0, facing.z).normalized()
	var yaw := atan2(f.x, f.z)
	var old := k.xform
	k.xform = old * Transform3D(Basis(Vector3.UP, yaw), foot)
	var r := w * 0.5
	var wall := h - r
	var seg := 10
	var hoops := 6
	for i in hoops:
		var z := -depth * float(i) / (hoops - 1)
		var zn := -depth * float(i + 1) / (hoops - 1)
		# the fabric between this hoop and the next: the two sides and the arch
		if i < hoops - 1:
			for s: float in [-1.0, 1.0]:
				k.colour = Color(0.92, 0.93, 0.92) if i % 2 == 0 else Color(0.86, 0.88, 0.87)
				k.quad(Vector3(s * r, 0.02, z), Vector3(s * r, 0.02, zn), Vector3(s * r, wall, zn), Vector3(s * r, wall, z),
					Vector3(s, 0, 0), "fabric")
			for a in seg:
				var a0 := PI * a / seg
				var a1 := PI * (a + 1) / seg
				var p0 := Vector3(cos(a0) * r, wall + sin(a0) * r, 0)
				var p1 := Vector3(cos(a1) * r, wall + sin(a1) * r, 0)
				var n := Vector3(cos((a0 + a1) * 0.5), sin((a0 + a1) * 0.5), 0)
				k.colour = Color(0.18, 0.45, 0.3) if a >= 3 and a <= 6 else Color(0.92, 0.93, 0.92)
				k.quad(p0 + Vector3(0, 0, z), p1 + Vector3(0, 0, z), p1 + Vector3(0, 0, zn), p0 + Vector3(0, 0, zn), n, "fabric")
		k.colour = Color.WHITE
		# the hoop: a steel rib round the arch and down both sides
		var pts: Array[Vector3] = [Vector3(-r - 0.03, 0, z)]
		for a in seg + 1:
			var an := PI - PI * a / seg
			pts.append(Vector3(cos(an) * (r + 0.03), wall + sin(an) * (r + 0.03), z))
		pts.append(Vector3(r + 0.03, 0, z))
		for j in pts.size() - 1:
			k.beam(pts[j], pts[j + 1], 0.06, 0.06, "white_metal")
		for s: float in [-1.0, 1.0]:
			k.cylinder(Vector3(s * (r + 0.03) - 0.03, 0.07, z), Vector3(s * (r + 0.03) + 0.03, 0.07, z), 0.07, 0.07,
				"rubber", 8, true)
	# the dark inside, seen through the open front
	k.colour = Color(0.4, 0.42, 0.42)
	k.quad(Vector3(-r, 0.02, -depth + 0.05), Vector3(r, 0.02, -depth + 0.05), Vector3(r, wall, -depth + 0.05),
		Vector3(-r, wall, -depth + 0.05), Vector3(0, 0, 1), "fabric")
	var arch := PackedVector3Array([Vector3(r, wall, -depth + 0.05)])
	for a in seg + 1:
		var an := PI * a / seg
		arch.append(Vector3(cos(an) * r, wall + sin(an) * r, -depth + 0.05))
	k.face(arch, Vector3(0, 0, 1), "fabric")
	k.colour = Color.WHITE
	k.xform = old


## A window in a wall: the glass (the lit room behind it, in `glass_kit`), a white frame with a middle bar and a stone
## sill (in `k`). `a` and `b`: the opening's bottom corners on the wall's outer face, `top` its top's height; `out`
## the wall's outward normal.
static func window(k: Kit, glass_kit: Kit, a: Vector3, b: Vector3, top: float, out: Vector3, room_variant := 0) -> void:
	var o := out.normalized()
	var along := (b - a)
	var w := along.length()
	var dir := along / w
	var y0 := a.y
	var inset := 0.1
	var g0 := a - o * inset
	var g1 := b - o * inset
	var u0 := 0.5 * (room_variant % 2)
	glass_kit.face(PackedVector3Array([g0, g1, Vector3(g1.x, top, g1.z), Vector3(g0.x, top, g0.z)]), o, "window_room",
		PackedVector2Array([Vector2(u0, 1), Vector2(u0 + 0.5, 1), Vector2(u0 + 0.5, 0), Vector2(u0, 0)]))
	var t := 0.07
	var c := (a + b) * 0.5
	var h := top - y0
	var yaw := atan2(dir.x, dir.z) + PI / 2.0
	var fc := c - o * (inset * 0.5)
	# the frame's four sides and the middle bar
	k.box(Vector3(fc.x, top - t * 0.5, fc.z), Vector3(w + 0.02, t, inset), "frame_white", yaw, Kit.ALL)
	k.box(Vector3(fc.x, y0 + t * 0.5, fc.z), Vector3(w + 0.02, t, inset), "frame_white", yaw, Kit.ALL)
	for e: float in [-1.0, 1.0]:
		var p := c + dir * e * (w * 0.5 - t * 0.5) - o * (inset * 0.5)
		k.box(Vector3(p.x, y0 + h * 0.5, p.z), Vector3(t, h, inset), "frame_white", yaw, Kit.ALL)
	var m := c - o * (inset * 0.6)
	k.box(Vector3(m.x, y0 + h * 0.5, m.z), Vector3(0.05, h - t, 0.05), "frame_white", yaw, Kit.ALL)
	k.box(Vector3(m.x, y0 + h * 0.62, m.z), Vector3(w - t, 0.04, 0.05), "frame_white", yaw, Kit.ALL)
	# the sill, out from the wall
	var s := c + o * 0.04
	k.box(Vector3(s.x, y0 - 0.04, s.z), Vector3(w + 0.16, 0.08, 0.22), "sill", yaw, Kit.ALL)


## A roof truss (a lattice beam) from `a` to `b` (its top chord) with its bottom chord `drop` below at the middle:
## the chords and the zig-zag between them, in painted steel.
static func truss(k: Kit, a: Vector3, b: Vector3, drop: float, mat := "steel", panels := 8) -> void:
	var lo_a := a - Vector3(0, drop * 0.35, 0)
	var lo_b := b - Vector3(0, drop * 0.35, 0)
	var lo := func(t: float) -> Vector3: return lo_a.lerp(lo_b, t) - Vector3(0, drop * 0.65 * sin(PI * t), 0)
	k.beam(a, b, 0.12, 0.16, mat)
	for i in panels:
		var t0 := float(i) / panels
		var t1 := float(i + 1) / panels
		var b0: Vector3 = lo.call(t0)
		var b1: Vector3 = lo.call(t1)
		var u0 := a.lerp(b, t0)
		var u1 := a.lerp(b, t1)
		k.beam(b0, b1, 0.1, 0.1, mat)
		if i % 2 == 0:
			k.beam(u0, b1, 0.05, 0.05, mat)
		else:
			k.beam(b0, u1, 0.05, 0.05, mat)
		k.beam(u1, b1, 0.05, 0.05, mat)


## A handrail along `pts` (its top line) on posts every `step` metres down to `floor_y` below each point (posts at
## the points given when `step` <= 0).
static func handrail(k: Kit, pts: Array, drop: float, mat := "white_metal", step := 1.8) -> void:
	for i in pts.size() - 1:
		var a: Vector3 = pts[i]
		var b: Vector3 = pts[i + 1]
		k.cylinder(a, b, 0.024, 0.024, mat, 6, false)
		k.cylinder(a - Vector3(0, drop * 0.5, 0), b - Vector3(0, drop * 0.5, 0), 0.015, 0.015, mat, 5, false)
		var n := maxi(1, int(ceil(a.distance_to(b) / step))) if step > 0.0 else 1
		for j in n + (1 if i == pts.size() - 2 else 0):
			var p := a.lerp(b, float(j) / n)
			k.cylinder(p - Vector3(0, drop, 0), p, 0.022, 0.022, mat, 6, false)


## A park bench (wooden slats on cast iron ends) whose seat's front middle is at `p`, its back toward `-facing`.
static func bench(k: Kit, p: Vector3, facing: Vector3, w := 1.6) -> void:
	var old := k.xform
	k.xform = old * Transform3D(Basis(Vector3.UP, atan2(facing.x, facing.z)), p)
	for s: float in [-1.0, 1.0]:
		var x := s * (w * 0.5 - 0.12)
		k.beam(Vector3(x, 0, -0.05), Vector3(x, 0.44, -0.12), 0.05, 0.05, "iron")
		k.beam(Vector3(x, 0, -0.45), Vector3(x, 0.44, -0.38), 0.05, 0.05, "iron")
		k.beam(Vector3(x, 0.42, -0.02), Vector3(x, 0.42, -0.46), 0.05, 0.05, "iron")
		k.beam(Vector3(x, 0.42, -0.44), Vector3(x, 0.86, -0.56), 0.05, 0.05, "iron")
		k.beam(Vector3(x, 0.62, -0.04), Vector3(x, 0.62, -0.4), 0.04, 0.04, "iron")
	for i in 3:
		k.box(Vector3(0, 0.455, -0.06 - 0.14 * i), Vector3(w, 0.035, 0.11), "wood", 0.0, Kit.ALL)
	for i in 2:
		var y := 0.6 + 0.16 * i
		k.box_basis(Transform3D(Basis(Vector3.RIGHT, -0.26), Vector3(0, y, -0.5 - 0.04 * i)), Vector3(w, 0.11, 0.035), "wood", Kit.ALL)
	k.xform = old


## A litter bin: a green steel drum with a rim and a lid.
static func bin(k: Kit, p: Vector3) -> void:
	k.cylinder(p, p + Vector3(0, 0.78, 0), 0.24, 0.26, "bin_green", 14, false)
	k.cylinder(p + Vector3(0, 0.78, 0), p + Vector3(0, 0.84, 0), 0.275, 0.275, "iron", 14, true)
	k.cylinder(p + Vector3(0, 0.84, 0), p + Vector3(0, 0.9, 0), 0.12, 0.06, "iron", 10, true)


## A kit bag on the ground: a padded roll with end caps and a strap, `colour` its fabric.
static func kit_bag(k: Kit, p: Vector3, yaw: float, colour: Color) -> void:
	var d := Vector3(sin(yaw), 0, cos(yaw))
	k.colour = colour
	k.cylinder(p - d * 0.36 + Vector3(0, 0.19, 0), p + d * 0.36 + Vector3(0, 0.19, 0), 0.19, 0.19, "fabric", 12, true)
	k.colour = Color(0.1, 0.11, 0.12)
	for s: float in [-1.0, 1.0]:
		k.cylinder(p + d * s * 0.36 + Vector3(0, 0.19, 0), p + d * s * 0.375 + Vector3(0, 0.19, 0), 0.2, 0.2, "fabric", 12, true)
	k.beam(p - d * 0.15 + Vector3(0, 0.38, 0), p + d * 0.15 + Vector3(0, 0.38, 0), 0.06, 0.02, "fabric")
	k.colour = Color.WHITE


## A ball cart: a steel cage on four wheels, full of balls.
static func ball_cart(k: Kit, p: Vector3, yaw: float) -> void:
	var old := k.xform
	k.xform = old * Transform3D(Basis(Vector3.UP, yaw), p)
	var hw := 0.4
	var hd := 0.3
	var y0 := 0.14
	var y1 := 0.95
	for c: Vector2 in [Vector2(-hw, -hd), Vector2(hw, -hd), Vector2(hw, hd), Vector2(-hw, hd)]:
		k.cylinder(Vector3(c.x, y0, c.y), Vector3(c.x, y1, c.y), 0.015, 0.015, "iron", 5, false)
		k.cylinder(Vector3(c.x, 0.07, c.y * 1.05), Vector3(c.x + 0.001, 0.07, c.y * 1.05 + 0.04), 0.07, 0.07, "rubber", 10, true)
	for y: float in [y0, (y0 + y1) * 0.5, y1]:
		var ring := [Vector3(-hw, y, -hd), Vector3(hw, y, -hd), Vector3(hw, y, hd), Vector3(-hw, y, hd)]
		for i in 4:
			k.cylinder(ring[i], ring[(i + 1) % 4], 0.012, 0.012, "iron", 5, false)
	for i in 5:
		var x := lerpf(-hw, hw, (i + 0.5) / 5.0)
		k.cylinder(Vector3(x, y0, -hd), Vector3(x, y1, -hd), 0.008, 0.008, "iron", 4, false)
		k.cylinder(Vector3(x, y0, hd), Vector3(x, y1, hd), 0.008, 0.008, "iron", 4, false)
	k.cylinder(Vector3(-hw, y1, 0), Vector3(-hw - 0.3, y1 + 0.15, 0), 0.015, 0.015, "iron", 5, true)
	var rng := RandomNumberGenerator.new()
	rng.seed = 77
	for i in 14:
		var b := Vector3(-hw + 0.12 + (i % 4) * 0.19, y0 + 0.13 + (i / 8) * 0.2 + (i % 2) * 0.05, -hd + 0.12 + ((i / 4) % 2) * 0.33)
		k.sphere(b + Vector3(rng.randf_range(-0.02, 0.02), 0, 0), 0.11, "ball", 1)
	k.xform = old


## A lamp post (a painted steel pole, an arm and a lantern that glows in the evening), its foot at `p`, the arm
## toward `arm`.
static func lamp_post(k: Kit, p: Vector3, arm: Vector3, h := 4.2) -> void:
	k.cylinder(p, p + Vector3(0, h, 0), 0.07, 0.05, "steel", 8, true)
	k.cylinder(p, p + Vector3(0, 0.5, 0), 0.11, 0.09, "steel", 8, true)
	var a := Vector3(arm.x, 0, arm.z).normalized() * 0.5
	k.beam(p + Vector3(0, h - 0.05, 0), p + a + Vector3(0, h + 0.05, 0), 0.05, 0.05, "steel")
	k.box(p + a + Vector3(0, h - 0.12, 0), Vector3(0.3, 0.06, 0.3), "steel", 0.0, Kit.ALL)
	k.box(p + a + Vector3(0, h - 0.28, 0), Vector3(0.22, 0.26, 0.22), "path_lamp", 0.0, Kit.ALL)


## A small car parked at `p` (the middle of its footprint), its front toward `facing`, painted `colour` (the paint
## takes it per vertex): a body, a cabin of dark windows under a roof, wheels, lights and number plates.
static func car(k: Kit, p: Vector3, facing: Vector3, colour: Color, rng: RandomNumberGenerator) -> void:
	var f := Vector3(facing.x, 0, facing.z).normalized()
	var old := k.xform
	var old_colour := k.colour
	k.xform = old * Transform3D(Basis(Vector3.UP, atan2(f.x, f.z)), p)   # local +Z is the front
	var length := rng.randf_range(3.9, 4.5)
	var width := rng.randf_range(1.72, 1.84)
	var body := rng.randf_range(0.6, 0.7)
	var lift := 0.26
	var top := lift + body
	k.colour = colour
	k.box(Vector3(0, lift + body * 0.5, 0), Vector3(width, body, length), "car_paint", 0.0, Kit.ALL & ~Kit.NY)
	# the bonnet's and the boot's ends a little lower and rounder: a bevel strip along the top edges
	k.box(Vector3(0, top + 0.02, length * 0.36), Vector3(width - 0.16, 0.04, length * 0.22), "car_paint", 0.0, Kit.ALL & ~Kit.NY)
	var cabin := length * rng.randf_range(0.46, 0.52)
	var cz := -length * rng.randf_range(0.04, 0.1)
	var ch := rng.randf_range(0.48, 0.56)
	k.colour = Color.WHITE
	k.box(Vector3(0, top + ch * 0.5, cz), Vector3(width - 0.14, ch, cabin), "house_window", 0.0, Kit.ALL & ~Kit.NY & ~Kit.PY)
	k.colour = colour
	k.box(Vector3(0, top + ch + 0.025, cz), Vector3(width - 0.1, 0.05, cabin + 0.06), "car_paint", 0.0, Kit.ALL & ~Kit.NY)
	for side in [-1.0, 1.0]:   # the pillars between the windscreen and the side windows
		for end in [-1.0, 1.0]:
			k.box(Vector3(side * (width * 0.5 - 0.09), top + ch * 0.5, cz + end * (cabin * 0.5 - 0.04)),
				Vector3(0.06, ch, 0.08), "car_paint", 0.0, Kit.ALL & ~Kit.NY & ~Kit.PY)
	k.colour = Color.WHITE
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			var c := Vector3(sx * (width * 0.5 - 0.12), 0.31, sz * (length * 0.5 - 0.75))
			k.cylinder(c - Vector3(0.11, 0, 0), c + Vector3(0.11, 0, 0), 0.31, 0.31, "rubber", 10, true)
			k.cylinder(c + Vector3(sx * 0.112, 0, 0), c + Vector3(sx * 0.116, 0, 0), 0.17, 0.17, "grey_metal", 8, true)
	for side in [-1.0, 1.0]:
		k.box(Vector3(side * (width * 0.5 - 0.24), top - 0.16, length * 0.5 + 0.006), Vector3(0.34, 0.1, 0.02), "white_metal",
			0.0, Kit.PZ)
		k.box(Vector3(side * (width * 0.5 - 0.22), top - 0.15, -length * 0.5 - 0.006), Vector3(0.3, 0.12, 0.02), "seat_red",
			0.0, Kit.NZ)
	k.box(Vector3(0, lift + 0.2, length * 0.5 + 0.006), Vector3(0.52, 0.11, 0.02), "frame_white", 0.0, Kit.PZ)
	k.box(Vector3(0, lift + 0.2, -length * 0.5 - 0.006), Vector3(0.52, 0.11, 0.02), "frame_white", 0.0, Kit.NZ)
	k.xform = old
	k.colour = old_colour


## String lights from `a` to `b`: a wire hanging `sag` metres in the middle, and `n` bulbs of radius `r` along it
## (they glow).
static func festoon(k: Kit, a: Vector3, b: Vector3, sag: float, n: int, r := 0.045) -> void:
	var prev := a
	var seg := 12
	for i in seg:
		var t := float(i + 1) / seg
		var p := a.lerp(b, t) - Vector3(0, sag * 4.0 * t * (1.0 - t), 0)
		k.cylinder(prev, p, 0.006, 0.006, "rubber", 4, false)
		prev = p
	for i in n:
		var t := (i + 0.5) / n
		var p := a.lerp(b, t) - Vector3(0, sag * 4.0 * t * (1.0 - t) + 0.025 + r, 0)
		k.sphere(p, r, "bulb", 0)


## A crest on a wall: a square of the crest's texture `size` metres at `c`, facing `out` (in its own kit: it has its
## own material).
static func crest(k: Kit, c: Vector3, out: Vector3, size: float) -> void:
	var o := out.normalized()
	var right := Vector3.UP.cross(o).normalized()
	var h := size * 0.5
	var p := c + o * 0.012
	k.face(PackedVector3Array([p - right * h - Vector3(0, h, 0), p + right * h - Vector3(0, h, 0), p + right * h + Vector3(0, h, 0),
		p - right * h + Vector3(0, h, 0)]), o, "crest", PackedVector2Array([Vector2(0, 1), Vector2(1, 1), Vector2(1, 0), Vector2(0, 0)]))


## A planter: a wooden box of earth with a bush in it (the bush's cards in `cards`).
static func planter(k: Kit, cards: Kit, p: Vector3, size: Vector2, rng: RandomNumberGenerator) -> void:
	k.box(p + Vector3(0, 0.22, 0), Vector3(size.x, 0.44, size.y), "wood_dark")
	k.box(p + Vector3(0, 0.43, 0), Vector3(size.x - 0.08, 0.02, size.y - 0.08), "soil", 0.0, Kit.PY)
	Scenery.bush(cards, p + Vector3(0, 0.4, 0), minf(size.x, size.y) * 0.55, rng)


## A café table: a round wooden top `r` across on a steel post and a cross foot, at `p` (its foot).
static func bistro_table(k: Kit, p: Vector3, r := 0.38) -> void:
	k.cylinder(p + Vector3(0, 0.71, 0), p + Vector3(0, 0.75, 0), r, r, "wood", 16, true)
	k.cylinder(p + Vector3(0, 0.03, 0), p + Vector3(0, 0.71, 0), 0.028, 0.028, "iron", 6, false)
	k.cylinder(p + Vector3(0, 0.62, 0), p + Vector3(0, 0.71, 0), 0.02, 0.09, "iron", 8, false)
	for a: float in [PI / 4.0, 3.0 * PI / 4.0]:
		var d := Vector3(cos(a), 0, sin(a)) * 0.3
		k.beam(p - d + Vector3(0, 0.025, 0), p + d + Vector3(0, 0.025, 0), 0.045, 0.035, "iron")


## A café chair, its seat's middle over `p`, its front toward `facing`: a painted steel frame, a slatted wooden seat and
## back.
static func cafe_chair(k: Kit, p: Vector3, facing: Vector3) -> void:
	var old := k.xform
	k.xform = old * Transform3D(Basis(Vector3.UP, atan2(facing.x, facing.z)), p)   # local +Z is the front
	var hw := 0.21
	var hd := 0.2
	var sy := 0.45
	for c: Vector2 in [Vector2(-hw, hd), Vector2(hw, hd)]:
		k.cylinder(Vector3(c.x * 1.05, 0, c.y * 1.1), Vector3(c.x, sy, c.y), 0.014, 0.014, "iron", 5, false)
	for s: float in [-1.0, 1.0]:   # the back legs go on up as the back's sides
		k.cylinder(Vector3(s * hw * 1.05, 0, -hd * 1.15), Vector3(s * hw, sy, -hd), 0.014, 0.014, "iron", 5, false)
		k.cylinder(Vector3(s * hw, sy, -hd), Vector3(s * hw * 0.95, sy + 0.44, -hd - 0.07), 0.014, 0.014, "iron", 5, false)
	k.box(Vector3(0, sy + 0.015, 0), Vector3(hw * 2.1, 0.03, hd * 2.1), "wood", 0.0, Kit.ALL)
	for i in 3:
		k.box_basis(Transform3D(Basis(Vector3.RIGHT, -0.16), Vector3(0, sy + 0.16 + 0.11 * i, -hd - 0.025 - 0.017 * i)),
			Vector3(hw * 1.9, 0.07, 0.018), "wood", Kit.ALL)
	k.xform = old


## A parasol: a weighted foot at `p`, a pole, and a canopy `r` out from its top (`h` up) in `gores` panels of two
## materials in turn, with a short valance round its rim (both sides of the cloth drawn).
static func parasol(k: Kit, p: Vector3, r: float, h: float, mat_a: String, mat_b: String, gores := 8) -> void:
	k.cylinder(p, p + Vector3(0, 0.07, 0), 0.25, 0.23, "iron", 12, true)
	k.cylinder(p + Vector3(0, 0.07, 0), p + Vector3(0, h + 0.12, 0), 0.022, 0.022, "white_metal", 6, true)
	var top := p + Vector3(0, h, 0)
	var rim := h - r * 0.3
	for i in gores:
		var a0 := TAU * i / gores
		var a1 := TAU * (i + 1) / gores
		var b0 := p + Vector3(cos(a0) * r, rim, sin(a0) * r)
		var b1 := p + Vector3(cos(a1) * r, rim, sin(a1) * r)
		var mat := mat_a if i % 2 == 0 else mat_b
		var n := (b0 - top).cross(b1 - top).normalized()
		if n.y < 0.0:
			n = -n
		k.face(PackedVector3Array([top, b0, b1]), n, mat)
		k.face(PackedVector3Array([top, b0, b1]), -n, mat)
		var out := Vector3((b0.x + b1.x) * 0.5 - p.x, 0, (b0.z + b1.z) * 0.5 - p.z).normalized()
		var v := Vector3(0, 0.13, 0)
		k.face(PackedVector3Array([b0, b1, b1 - v, b0 - v]), out, mat)
		k.face(PackedVector3Array([b0, b1, b1 - v, b0 - v]), -out, mat)
		k.cylinder(p + Vector3(0, h - 0.55, 0), (b0 * 0.6 + top * 0.4) - Vector3(0, 0.03, 0), 0.008, 0.008, "white_metal", 4, false)
	k.sphere(top + Vector3(0, 0.06, 0), 0.04, "white_metal", 0)


## A tea hut: a small timber hut (`size`: its width and depth; walls `h` high) at `p`, its front toward `facing`, with a
## hatch in the front: a counter under it, a flap propped open over it, a lamp under the flap (it glows), an urn and
## mugs on the counter, a menu board on the back wall, and a tin roof falling to the back.
static func tea_hut(k: Kit, p: Vector3, facing: Vector3, size := Vector2(1.8, 1.5), h := 2.25) -> void:
	var old := k.xform
	k.xform = old * Transform3D(Basis(Vector3.UP, atan2(facing.x, facing.z)), p)   # local +Z is the front
	var hx := size.x * 0.5
	var hz := size.y * 0.5
	var t := 0.08
	var y0 := 0.1
	k.box(Vector3(0, y0 * 0.5, 0), Vector3(size.x + 0.1, y0, size.y + 0.1), "wood_dark", 0.0, Kit.ALL & ~Kit.NY)
	k.box_from(Vector3(-hx, y0, -hz), Vector3(hx, h, -hz + t), "wood", Kit.ALL & ~Kit.NY)
	k.box_from(Vector3(-hx, y0, -hz + t), Vector3(-hx + t, h, hz - t), "wood", Kit.PX | Kit.NX | Kit.PY)
	k.box_from(Vector3(hx - t, y0, -hz + t), Vector3(hx, h, hz - t), "wood", Kit.PX | Kit.NX | Kit.PY)
	var hx0 := -hx + 0.22
	var hx1 := hx - 0.22
	var hy0 := 0.98
	var hy1 := 1.9
	k.box_from(Vector3(-hx, y0, hz - t), Vector3(hx, hy0, hz), "wood", Kit.ALL & ~Kit.NY)
	k.box_from(Vector3(-hx, hy0, hz - t), Vector3(hx0, hy1, hz), "wood", Kit.ALL & ~Kit.NY & ~Kit.PY)
	k.box_from(Vector3(hx1, hy0, hz - t), Vector3(hx, hy1, hz), "wood", Kit.ALL & ~Kit.NY & ~Kit.PY)
	k.box_from(Vector3(-hx, hy1, hz - t), Vector3(hx, h, hz), "wood", Kit.ALL)
	# corner posts, darker
	for c: Vector2 in [Vector2(-hx, -hz), Vector2(hx, -hz), Vector2(-hx, hz), Vector2(hx, hz)]:
		k.box(Vector3(c.x, (y0 + h) * 0.5, c.y), Vector3(0.1, h - y0, 0.1), "wood_dark", 0.0, Kit.ALL & ~Kit.NY)
	# the counter, out under the hatch; the flap above it on two struts
	k.box_from(Vector3(hx0 - 0.06, hy0 - 0.03, hz - 0.32), Vector3(hx1 + 0.06, hy0 + 0.02, hz + 0.24), "wood_dark", Kit.ALL)
	var hinge := Vector3(0, hy1 + 0.02, hz + 0.02)
	var tilt := 0.32
	var d := Vector3(0, sin(tilt), cos(tilt))
	var flap := 0.85
	k.box_basis(Transform3D(Basis(Vector3.RIGHT, -tilt), hinge + d * flap * 0.5), Vector3(hx1 - hx0 + 0.12, 0.035, flap), "wood", Kit.ALL)
	for x: float in [hx0 + 0.04, hx1 - 0.04]:
		k.cylinder(Vector3(x, hy0 + 0.02, hz + 0.16), Vector3(x, hinge.y, hz) + d * flap * 0.92, 0.012, 0.012, "iron", 4, false)
	k.cylinder(hinge + Vector3(0, -0.02, -0.12), hinge + Vector3(0, -0.12, -0.12), 0.01, 0.01, "rubber", 4, false)
	k.sphere(hinge + Vector3(0, -0.18, -0.12), 0.06, "bulb", 1)
	# an urn and mugs on the counter, a menu board inside
	k.cylinder(Vector3(hx0 + 0.18, hy0 + 0.02, hz - 0.2), Vector3(hx0 + 0.18, hy0 + 0.42, hz - 0.2), 0.12, 0.12, "white_metal", 10, true)
	k.cylinder(Vector3(hx0 + 0.18, hy0 + 0.42, hz - 0.2), Vector3(hx0 + 0.18, hy0 + 0.47, hz - 0.2), 0.05, 0.03, "iron", 8, true)
	for i in 4:
		var mx := hx1 - 0.12 - i * 0.13
		k.cylinder(Vector3(mx, hy0 + 0.02, hz + 0.08), Vector3(mx, hy0 + 0.11, hz + 0.08), 0.038, 0.038,
			"seat_white" if i % 2 == 0 else "seat_red", 8, true)
	k.box(Vector3(0.15, 1.5, -hz + t + 0.012), Vector3(0.8, 0.55, 0.02), "board_back", 0.0, Kit.PZ)
	for i in 4:
		k.box(Vector3(0.05 + (i % 2) * 0.12, 1.66 - i * 0.1, -hz + t + 0.024), Vector3(0.42 - (i % 2) * 0.16, 0.022, 0.004),
			"note_white", 0.0, Kit.PZ)
	# the roof: corrugated tin, over the walls all round, falling to the back
	k.box_basis(Transform3D(Basis(Vector3.RIGHT, 0.14), Vector3(0, h + 0.1, 0.04)), Vector3(size.x + 0.36, 0.04, size.y + 0.56),
		"roof", Kit.ALL)
	k.xform = old


## A sandwich board on the ground at `p`, facing `facing`: two dark boards leaning together, chalk lines on the front.
static func a_board(k: Kit, p: Vector3, facing: Vector3) -> void:
	var old := k.xform
	k.xform = old * Transform3D(Basis(Vector3.UP, atan2(facing.x, facing.z)), p)
	for s: float in [-1.0, 1.0]:
		var lean := Basis(Vector3.RIGHT, -s * 0.2)
		k.box_basis(Transform3D(lean, Vector3(0, 0.42, s * 0.085)), Vector3(0.56, 0.84, 0.025), "board_back", Kit.ALL)
		if s > 0.0:
			for i in 5:
				var y := 0.62 - i * 0.11
				var w := 0.38 if i % 2 == 0 else 0.26
				k.box_basis(Transform3D(lean, Vector3(0, 0.42, 0.085) + lean * Vector3(0, y - 0.42, 0.016)),
					Vector3(w, 0.024, 0.004), "note_white", Kit.PZ)
	k.xform = old


# --- training kit, bikes, flags -----------------------------------------------------------------------------------

## A carrier of six water bottles: a wire crate with a handle, the bottles' caps `cap` (the bottles are the vertex-
## tinted `fabric`), at `p` turned `yaw`.
static func bottle_carrier(k: Kit, p: Vector3, yaw: float, cap: Color) -> void:
	var old := k.xform
	k.xform = old * Transform3D(Basis(Vector3.UP, yaw), p)
	var hw := 0.17
	var hd := 0.12
	var corners := [Vector3(-hw, 0, -hd), Vector3(hw, 0, -hd), Vector3(hw, 0, hd), Vector3(-hw, 0, hd)]
	for y: float in [0.015, 0.16]:
		for i in 4:
			k.cylinder(corners[i] + Vector3(0, y, 0), corners[(i + 1) % 4] + Vector3(0, y, 0), 0.006, 0.006, "iron", 4, false)
	for c: Vector3 in corners:
		k.cylinder(c, c + Vector3(0, 0.16, 0), 0.006, 0.006, "iron", 4, false)
	for s: float in [-1.0, 1.0]:
		k.cylinder(Vector3(s * hw, 0.16, 0), Vector3(s * 0.045, 0.31, 0), 0.007, 0.007, "iron", 4, false)
	k.cylinder(Vector3(-0.05, 0.31, 0), Vector3(0.05, 0.31, 0), 0.012, 0.012, "rubber", 6, true)
	for i in 6:
		var row := 0 if i < 3 else 1
		var b := Vector3(-0.11 + (i % 3) * 0.11, 0.01, -0.06 + row * 0.12)
		k.colour = Color(0.84, 0.88, 0.9)
		k.cylinder(b, b + Vector3(0, 0.2, 0), 0.036, 0.036, "fabric", 8, false)
		k.cylinder(b + Vector3(0, 0.2, 0), b + Vector3(0, 0.235, 0), 0.036, 0.017, "fabric", 8, false)
		k.colour = cap
		k.cylinder(b + Vector3(0, 0.235, 0), b + Vector3(0, 0.27, 0), 0.016, 0.012, "fabric", 6, true)
	k.colour = Color.WHITE
	k.xform = old


## A sack of balls on the ground: a dark mesh bag drawn shut at the neck, the balls bulging at its top, at `p`.
static func ball_sack(k: Kit, p: Vector3, yaw: float) -> void:
	k.colour = Color(0.1, 0.12, 0.14)
	k.sphere(p + Vector3(0, 0.29, 0), 0.31, "fabric", 1, Vector3(1.0, 0.95, 0.88))
	k.cylinder(p + Vector3(0, 0.54, 0), p + Vector3(0, 0.7, 0), 0.09, 0.04, "fabric", 8, true)
	k.colour = Color.WHITE
	var turn := Basis(Vector3.UP, yaw)
	for b: Vector3 in [Vector3(0.13, 0.42, 0.11), Vector3(-0.12, 0.44, 0.12), Vector3(0.02, 0.47, -0.14), Vector3(0.16, 0.2, -0.12)]:
		k.sphere(p + turn * b, 0.11, "ball", 1)


## A tactics board on an easel: a whiteboard with a pitch drawn on it and the two teams' magnets, standing on three
## wooden legs, its foot at `p`, its face toward `facing`.
static func tactics_board(k: Kit, p: Vector3, facing: Vector3) -> void:
	var old := k.xform
	k.xform = old * Transform3D(Basis(Vector3.UP, atan2(facing.x, facing.z)), p)
	for s: float in [-1.0, 1.0]:
		k.beam(Vector3(s * 0.36, 0, 0.1), Vector3(s * 0.28, 1.6, -0.2), 0.035, 0.035, "wood")
	k.beam(Vector3(0, 0, -0.68), Vector3(0, 1.58, -0.24), 0.035, 0.035, "wood")
	k.beam(Vector3(-0.38, 0.86, 0.0), Vector3(0.38, 0.86, 0.0), 0.05, 0.04, "wood")
	var b := Basis(Vector3.RIGHT, -0.2)
	var c := Vector3(0, 1.2, -0.07)
	k.box_basis(Transform3D(b, c), Vector3(0.9, 0.62, 0.025), "white_metal", Kit.ALL)
	var layers := [[Vector2(0.84, 0.56), Color(0.95, 0.96, 0.97), 0.0135], [Vector2(0.7, 0.44), Color(0.2, 0.52, 0.26), 0.0145]]
	for l: Array in layers:
		k.colour = l[1]
		k.box_basis(Transform3D(b, c + b * Vector3(0, 0, l[2])), Vector3(l[0].x, l[0].y, 0.002), "fabric", Kit.PZ)
	# the pitch's lines: its outline, the halfway line, the boxes
	k.colour = Color(0.95, 0.96, 0.95)
	var f := c + b * Vector3(0, 0, 0.016)
	var lines := [[Vector2(0, 0.21), Vector2(0.66, 0.008)], [Vector2(0, -0.21), Vector2(0.66, 0.008)],
		[Vector2(-0.33, 0), Vector2(0.008, 0.43)], [Vector2(0.33, 0), Vector2(0.008, 0.43)], [Vector2(0, 0), Vector2(0.008, 0.43)],
		[Vector2(-0.27, 0), Vector2(0.008, 0.2)], [Vector2(0.27, 0), Vector2(0.008, 0.2)]]
	for ln: Array in lines:
		k.box_basis(Transform3D(b, f + b * Vector3(ln[0].x, ln[0].y, 0)), Vector3(ln[1].x, ln[1].y, 0.002), "fabric", Kit.PZ)
	# the teams' magnets: reds on the left, blues on the right
	var spots := [Vector2(-0.24, 0.1), Vector2(-0.24, -0.1), Vector2(-0.12, 0.15), Vector2(-0.1, -0.02), Vector2(-0.13, -0.16),
		Vector2(0.24, 0.08), Vector2(0.22, -0.11), Vector2(0.12, 0.16), Vector2(0.09, 0.0), Vector2(0.14, -0.15)]
	for i in spots.size():
		k.colour = Color(0.78, 0.14, 0.12) if i < 5 else Color(0.16, 0.3, 0.72)
		var m := f + b * Vector3(spots[i].x, spots[i].y, 0.0)
		k.cylinder(m, m + b * Vector3(0, 0, 0.012), 0.018, 0.018, "fabric", 8, true)
	k.colour = Color.WHITE
	k.xform = old


## A slalom pole: a thin pole `h` tall in a weighted rubber foot, in `mat` (the cones' orange, the flags' yellow).
static func slalom_pole(k: Kit, p: Vector3, mat: String, h := 1.6) -> void:
	k.cylinder(p, p + Vector3(0, 0.06, 0), 0.1, 0.085, "rubber", 10, true)
	k.cylinder(p + Vector3(0, 0.06, 0), p + Vector3(0, h, 0), 0.014, 0.014, mat, 6, true)


## A mini hurdle: a bar `h` high on two bent legs, `w` wide, across `yaw` (radians about Y; 0 = the bar along X).
static func hurdle(k: Kit, p: Vector3, yaw: float, w := 0.62, h := 0.3) -> void:
	var r := Vector3(cos(yaw), 0, -sin(yaw)) * (w * 0.5)
	var f := Vector3(sin(yaw), 0, cos(yaw)) * 0.13
	for s: float in [-1.0, 1.0]:
		var e := p + r * s
		k.cylinder(e - f, e + Vector3(0, h, 0), 0.011, 0.011, "flag", 5, false)
		k.cylinder(e + f, e + Vector3(0, h, 0), 0.011, 0.011, "flag", 5, false)
	k.cylinder(p - r + Vector3(0, h, 0), p + r + Vector3(0, h, 0), 0.015, 0.015, "flag", 6, true)


## A stack of training cones (`n`, one inside the next) at `p`.
static func cone_stack(k: Kit, p: Vector3, n := 6) -> void:
	k.box(p + Vector3(0, 0.015, 0), Vector3(0.26, 0.03, 0.26), "cone")
	k.cone(p + Vector3(0, 0.03, 0), p + Vector3(0, 0.34 + 0.035 * (n - 1), 0), 0.1 + 0.002 * n, "cone", 10)
	for i in range(1, n):
		var y := 0.03 + 0.035 * i
		k.cylinder(p + Vector3(0, y, 0), p + Vector3(0, y + 0.012, 0), 0.098, 0.096, "cone", 10, false)


## A bicycle upright at `p` (the ground between its wheels), pointing along `dir`, its frame `colour` (tinted
## `fabric`): two wheels, the frame, a saddle, the handlebars.
static func bike(k: Kit, p: Vector3, dir: Vector3, colour: Color) -> void:
	var f := Vector3(dir.x, 0, dir.z).normalized()
	var side := Vector3.UP.cross(f).normalized()
	var wr := 0.34
	var rear := p - f * 0.52 + Vector3(0, wr, 0)
	var front := p + f * 0.52 + Vector3(0, wr, 0)
	for c: Vector3 in [rear, front]:
		_wheel(k, c, f, wr)
	var crank := p + f * 0.02 + Vector3(0, 0.3, 0)
	var seat := p - f * 0.14 + Vector3(0, 0.84, 0)
	var head := p + f * 0.38 + Vector3(0, 0.82, 0)
	k.colour = colour
	for sg: Array in [[rear, crank], [rear, seat], [crank, seat], [crank, head], [seat - Vector3(0, 0.05, 0), head], [head, front]]:
		k.cylinder(sg[0], sg[1], 0.017, 0.017, "fabric", 6, false)
	k.colour = Color.WHITE
	k.beam(seat + Vector3(0, 0.05, 0) - f * 0.11, seat + Vector3(0, 0.05, 0) + f * 0.12, 0.1, 0.045, "rubber")
	var bar := head + Vector3(0, 0.13, 0) - f * 0.05
	k.cylinder(head, bar, 0.014, 0.014, "iron", 6, false)
	k.cylinder(bar - side * 0.25, bar + side * 0.25, 0.012, 0.012, "iron", 6, true)
	k.cylinder(crank - side * 0.06, crank + side * 0.06, 0.05, 0.05, "iron", 8, true)


## A wheel: a tyre round `c` (radius `r`) in the plane of `f` and up, a hub, a few spokes.
static func _wheel(k: Kit, c: Vector3, f: Vector3, r: float) -> void:
	var n := 14
	for i in n:
		var a0 := TAU * i / n
		var a1 := TAU * (i + 1) / n
		k.cylinder(c + (f * cos(a0) + Vector3.UP * sin(a0)) * r, c + (f * cos(a1) + Vector3.UP * sin(a1)) * r, 0.02, 0.02,
			"rubber", 5, false)
	for i in 4:
		var a := PI * i / 4.0
		var d := (f * cos(a) + Vector3.UP * sin(a)) * (r - 0.02)
		k.cylinder(c - d, c + d, 0.003, 0.003, "iron", 3, false)


## A bike rack: `n` steel hoops (Sheffield stands) 0.9 m apart from `p` along `along`, each hoop across it.
static func bike_rack(k: Kit, p: Vector3, along: Vector3, n: int) -> void:
	var a := Vector3(along.x, 0, along.z).normalized()
	var side := Vector3.UP.cross(a).normalized()
	for i in n:
		var c := p + a * (0.9 * i)
		var prev := c - side * 0.36
		k.cylinder(prev, prev + Vector3(0, 0.62, 0), 0.025, 0.025, "iron", 6, false)
		prev += Vector3(0, 0.62, 0)
		for j in range(1, 9):
			var an := PI * j / 8.0
			var q := c - side * (0.36 * cos(an)) + Vector3(0, 0.62 + 0.18 * sin(an), 0)
			k.cylinder(prev, q, 0.025, 0.025, "iron", 6, false)
			prev = q
		k.cylinder(prev, c + side * 0.36, 0.025, 0.025, "iron", 6, false)


## A flag pole: a white pole `h` tall with a ball on top and a flag flying toward `fly`, in stripes of `colours`
## (top to bottom; tinted `fabric`), rippling and drooping a little toward its free end; both its sides drawn.
static func flag_pole(k: Kit, p: Vector3, h: float, fly: Vector3, colours: Array, size := Vector2(1.5, 0.95)) -> void:
	k.cylinder(p, p + Vector3(0, 0.3, 0), 0.09, 0.07, "white_metal", 8, true)
	k.cylinder(p, p + Vector3(0, h, 0), 0.045, 0.03, "white_metal", 8, true)
	k.sphere(p + Vector3(0, h + 0.05, 0), 0.06, "white_metal", 1)
	var f := Vector3(fly.x, 0, fly.z).normalized()
	var side := Vector3.UP.cross(f).normalized()
	var cols := 8
	var rows := colours.size()
	var at := func(t: float, v: float) -> Vector3:
		return p + f * (0.04 + size.x * t) + side * (sin(t * 6.0 + v * 1.5) * 0.09 * t) \
			+ Vector3(0, h - 0.12 - size.y * v - 0.14 * t * t, 0)
	for r in rows:
		k.colour = colours[r]
		for c in cols:
			var t0 := float(c) / cols
			var t1 := float(c + 1) / cols
			var v0 := float(r) / rows
			var v1 := float(r + 1) / rows
			var q := PackedVector3Array([at.call(t0, v0), at.call(t1, v0), at.call(t1, v1), at.call(t0, v1)])
			var n := (q[1] - q[0]).cross(q[3] - q[0]).normalized()
			k.face(q, n, "fabric")
			k.face(q, -n, "fabric")
	k.colour = Color.WHITE


## Bunting: a cord from `a` to `b` sagging `sag`, with `n` pennants hanging from it in turn in `colours` (tinted
## `fabric`, both sides drawn).
static func bunting(k: Kit, a: Vector3, b: Vector3, sag: float, n: int, colours: Array) -> void:
	var at := func(t: float) -> Vector3: return a.lerp(b, t) - Vector3(0, sag * 4.0 * t * (1.0 - t), 0)
	var seg := 12
	for i in seg:
		k.cylinder(at.call(float(i) / seg), at.call(float(i + 1) / seg), 0.006, 0.006, "rubber", 4, false)
	var along := Vector3(b.x - a.x, 0, b.z - a.z).normalized()
	var nrm := Vector3.UP.cross(along).normalized()
	var drop := minf(0.26, a.distance_to(b) / n * 0.9)
	for i in n:
		var p0: Vector3 = at.call((i + 0.12) / n)
		var p1: Vector3 = at.call((i + 0.88) / n)
		var tip := (p0 + p1) * 0.5 - Vector3(0, drop, 0)
		k.colour = colours[i % colours.size()]
		k.face(PackedVector3Array([p0, p1, tip]), nrm, "fabric")
		k.face(PackedVector3Array([p0, p1, tip]), -nrm, "fabric")
	k.colour = Color.WHITE
