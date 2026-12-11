extends RefCounted
## What grows and stands round the club ground (tools/build_stadium.gd): trees (birches, columnar conifers, some with
## yellower or darker leaves among them) and bushes made of leaf cards (the leaves' atlas, stadium_art.gd), clipped
## hedges, far trees (two crossed cards each), houses, and the land around the ground out to the hills, so the horizon
## is never empty. Everything comes from a fixed seed: the same build makes the same trees and houses.
##
## The leaf cards are one-sided and carry the crown's outward normal at their corners: a crown shades as a round
## volume (light on top, dark under), and no card shows its back.

const Kit := preload("res://tools/place_kit.gd")

## The leaves' atlas cells (UV rectangles in stadium_art.gd's leaves_atlas): three sprays of leaves, a whole tree for
## far away, and two sprays of golden leaves (a golden tree's, under a near-white tint). The soccer club's atlas has
## three columns and two rows (ATLAS_SIZE: the golden sprays are its right column). The padel club's has no golden
## column (PADEL_ATLAS_SIZE: two columns), so its cards show PADEL_SPRAYS. Each builder checks its atlas's size before
## it writes a card (atlas_error): cards made for one atlas show cut leaves on the other.
const ATLAS_SIZE := Vector2i(1536, 1024)
const SPRAYS := [Rect2(0.0, 0.0, 1.0 / 3.0, 0.5), Rect2(1.0 / 3.0, 0.0, 1.0 / 3.0, 0.5), Rect2(0.0, 0.5, 1.0 / 3.0, 0.5)]
const FAR_TREE := Rect2(1.0 / 3.0, 0.5, 1.0 / 3.0, 0.5)
const GOLD_SPRAYS := [Rect2(2.0 / 3.0, 0.0, 1.0 / 3.0, 0.5), Rect2(2.0 / 3.0, 0.5, 1.0 / 3.0, 0.5)]
const PADEL_ATLAS_SIZE := Vector2i(1024, 1024)
const PADEL_SPRAYS := [Rect2(0.0, 0.0, 0.5, 0.5), Rect2(0.5, 0.0, 0.5, 0.5), Rect2(0.0, 0.5, 0.5, 0.5)]
## A crown's core (the hedge's green leaves, shaded): darker than the crown's leaves; a golden crown's, olive.
const CORE := Color(0.62, 0.66, 0.6)
const GOLD_CORE := Color(0.85, 0.7, 0.36)

## Summer greens for a tree's leaves (sRGB; the leaf material multiplies the atlas by them).
const GREENS := [Color(0.86, 0.95, 0.78), Color(0.78, 0.9, 0.7), Color(0.92, 0.97, 0.74), Color(0.72, 0.84, 0.7),
	Color(0.84, 0.9, 0.66)]


## Why the leaves' atlas at `path` (a picture in the project) does not fit cards made for an atlas of `size`, or ""
## when it does.
static func atlas_error(path: String, size: Vector2i) -> String:
	var img := Image.load_from_file(ProjectSettings.globalize_path(path))
	if img == null or img.is_empty():
		return "%s does not read" % path
	if img.get_size() != size:
		return "%s is %d x %d, not the %d x %d atlas its leaf cards are made for" % [path, img.get_width(),
			img.get_height(), size.x, size.y]
	return ""


# --- trees --------------------------------------------------------------------------------------------------------

## A tree: a bark trunk that forks into a few branches (in `wood`), and a crown of leaf cards (in `cards`) round a
## dark core that hides the sky through it. `height` to the crown's top, `crown_r` its radius; `leaves` (when its
## alpha is above 0) the crown's colour in place of a summer green; `sprays` the atlas's cells its cards show
## (GOLD_SPRAYS: a golden tree, with a near-white `leaves`).
static func tree(wood: Kit, cards: Kit, base: Vector3, height: float, crown_r: float, rng: RandomNumberGenerator,
		density := 14.0, leaves := Color(0, 0, 0, 0), sprays: Array = SPRAYS) -> void:
	var cy := height - crown_r * 0.85
	var centre := base + Vector3(rng.randf_range(-0.2, 0.2), cy, rng.randf_range(-0.2, 0.2))
	var r0 := clampf(height * 0.045, 0.12, 0.42)
	var fork := base + Vector3(0, cy * 0.72, 0)
	wood.cylinder(base + Vector3(0, -0.1, 0), fork, r0, r0 * 0.72, "bark", 8, false)
	for b in rng.randi_range(3, 4):
		var an := rng.randf() * TAU
		var tip := centre + Vector3(cos(an) * crown_r * 0.55, rng.randf_range(-0.1, 0.45) * crown_r, sin(an) * crown_r * 0.55)
		wood.cylinder(fork, tip, r0 * 0.55, r0 * 0.15, "bark", 6, false)
	var tint: Color = GREENS[rng.randi() % GREENS.size()]
	if leaves.a > 0.0:
		tint = Color(leaves, 1.0)
	crown(cards, centre, Vector3(crown_r, crown_r * 0.85, crown_r), tint, rng, density, sprays,
		GOLD_CORE if sprays == GOLD_SPRAYS else CORE)


## A birch: a slender pale trunk with dark marks (in `wood`: `pale` and the bark's), leaning a little, and a light,
## airy crown of yellower leaves (in `cards`).
static func birch(wood: Kit, cards: Kit, base: Vector3, height: float, rng: RandomNumberGenerator, pale := "wall_white") -> void:
	var r0 := clampf(height * 0.022, 0.08, 0.16)
	var top := base + Vector3(rng.randf_range(-0.35, 0.35), height * 0.84, rng.randf_range(-0.35, 0.35))
	wood.cylinder(base + Vector3(0, -0.1, 0), top, r0, r0 * 0.4, pale, 8, false)
	var up := (top - base).normalized()
	for i in 9:
		var t := rng.randf_range(0.04, 0.8)
		var r := lerpf(r0, r0 * 0.4, t) + 0.004
		var c := base.lerp(top, t)
		wood.cylinder(c, c + up * rng.randf_range(0.025, 0.07), r, r, "bark", 8, false)
	var cr := height * 0.21
	crown(cards, Vector3(top.x, base.y + height * 0.68, top.z), Vector3(cr, height * 0.3, cr), Color(0.98, 1.0, 0.72), rng, 9.0)


## A columnar conifer (a cypress, a thuja): a short trunk under a tall, narrow, dark crown.
static func conifer(wood: Kit, cards: Kit, base: Vector3, height: float, rng: RandomNumberGenerator) -> void:
	wood.cylinder(base + Vector3(0, -0.1, 0), base + Vector3(0, height * 0.3, 0), 0.15, 0.1, "bark", 6, false)
	var r := height * 0.15
	crown(cards, base + Vector3(0, height * 0.53, 0), Vector3(r, height * 0.47, r), Color(0.5, 0.66, 0.55), rng, 20.0)


## A crown (a bush's, a tree's): leaf cards over an ellipsoid of radii `r` round `c`, coloured `tint`, lighter on top
## and darker underneath and inside, each showing one of the atlas's cells `sprays`; a core of the hedge's leaves
## fills its middle, coloured `tint` times `core`.
static func crown(cards: Kit, c: Vector3, r: Vector3, tint: Color, rng: RandomNumberGenerator, density := 14.0,
		sprays: Array = SPRAYS, core := CORE) -> void:
	var mean_r := (r.x + r.y + r.z) / 3.0
	cards.colour = tint * core
	cards.sphere(c, 1.0, "leaf_core", 1, r * 0.8, 0.1, rng)
	var n := int(density * mean_r * mean_r) + 6
	for i in n:
		var u := _on_sphere(rng)
		if u.y < -0.55 and rng.randf() < 0.6:
			u.y = -u.y * 0.4   # fewer cards underneath, where nobody looks
		var f := rng.randf_range(0.68, 1.02)
		var p := c + u * r * f
		var nrm := (u + Vector3(rng.randf_range(-0.4, 0.4), rng.randf_range(-0.2, 0.4), rng.randf_range(-0.4, 0.4))).normalized()
		var light := clampf(0.74 + 0.3 * u.y + 0.18 * (f - 0.85) / 0.17, 0.5, 1.08)
		card(cards, p, nrm, rng.randf() * TAU, mean_r * rng.randf_range(0.7, 1.0), sprays[rng.randi() % sprays.size()], c,
			tint * Color(light, light, light))
	cards.colour = Color.WHITE


## A leaf card: a square `size` metres wide at `p` facing `n`, turned `roll` about it, showing the atlas cell `cell`.
## Both its sides are drawn (two faces), and both take the crown's outward normal at their corners (from `crown_c`):
## seen from behind, a card is lit like the crown's surface there, not dark like a leaf's underside.
static func card(k: Kit, p: Vector3, n: Vector3, roll: float, size: float, cell: Rect2, crown_c: Vector3, col: Color) -> void:
	var up0 := Vector3.UP if absf(n.y) < 0.95 else Vector3.BACK
	var right := up0.cross(n).normalized()
	var up := n.cross(right).normalized()
	var turn := Basis(n, roll)
	right = turn * right
	up = turn * up
	var h := size * 0.5
	var pts: Array[Vector3] = [p - right * h - up * h, p + right * h - up * h, p + right * h + up * h, p - right * h + up * h]
	var uvs: Array[Vector2] = [Vector2(cell.position.x, cell.end.y), Vector2(cell.end.x, cell.end.y),
		Vector2(cell.end.x, cell.position.y), Vector2(cell.position.x, cell.position.y)]
	var nrm: Array[Vector3] = []
	for q in pts:
		nrm.append(((q - crown_c).normalized() * 0.75 + n * 0.25).normalized())
	for side: float in [1.0, -1.0]:
		for tri: Array in [[0, 1, 2], [0, 2, 3]]:
			_tri(k, "leaf_cards", [pts[tri[0]], pts[tri[1]], pts[tri[2]]], [nrm[tri[0]], nrm[tri[1]], nrm[tri[2]]],
				[uvs[tri[0]], uvs[tri[1]], uvs[tri[2]]], col, n * side)


## A bush on the ground: a low crown, `r` its radius.
static func bush(cards: Kit, base: Vector3, r: float, rng: RandomNumberGenerator) -> void:
	var tint: Color = GREENS[rng.randi() % GREENS.size()]
	crown(cards, base + Vector3(0, r * 0.62, 0), Vector3(r, r * 0.7, r), tint * Color(0.92, 0.95, 0.9), rng, 16.0)


## A clipped hedge from `a` to `b` (on the ground), `height` tall and `depth` thick: a block of the hedge's leaves
## (in `k`), with leaf cards along its top and faces (in `cards`) so its edges are ragged.
static func hedge(k: Kit, cards: Kit, a: Vector3, b: Vector3, height: float, depth: float, rng: RandomNumberGenerator) -> void:
	var d := b - a
	var len := Vector2(d.x, d.z).length()
	if len < 0.01:
		return
	var dir := Vector3(d.x, 0, d.z) / len
	var side := Vector3(-dir.z, 0, dir.x)
	var yaw := atan2(dir.x, dir.z)
	var tint: Color = GREENS[rng.randi() % GREENS.size()] * Color(0.86, 0.9, 0.84)
	k.colour = tint
	k.box((a + b) * 0.5 + Vector3(0, height * 0.5, 0), Vector3(depth, height, len), "hedge", yaw, Kit.NO_BOTTOM)
	k.colour = Color.WHITE
	var n := int(len / 0.7) + 1
	for i in n:
		var p := a.lerp(b, (i + rng.randf()) / n)
		p.y = a.y
		for s: float in [-1.0, 1.0]:
			var q := p + side * s * depth * 0.5 + Vector3(0, rng.randf_range(0.3, height - 0.1), 0)
			card(cards, q, (side * s + Vector3(0, 0.3, 0)).normalized(), rng.randf() * TAU, rng.randf_range(0.6, 0.85),
				SPRAYS[rng.randi() % 3], q - side * s, tint * Color(0.86, 0.86, 0.86))
		var top := p + Vector3(0, height - 0.05, 0) + side * rng.randf_range(-0.3, 0.3) * depth
		card(cards, top, Vector3(rng.randf_range(-0.3, 0.3), 1.0, rng.randf_range(-0.3, 0.3)).normalized(), rng.randf() * TAU,
			rng.randf_range(0.6, 0.85), SPRAYS[rng.randi() % 3], top - Vector3(0, 0.5, 0), tint)


## A tree far away: two crossed cards of the whole-tree cell, `h` tall, each drawn from both sides and lit as if
## it faced up and out.
static func far_tree(k: Kit, base: Vector3, h: float, rng: RandomNumberGenerator) -> void:
	var col: Color = GREENS[rng.randi() % GREENS.size()] * Color(0.9, 0.92, 0.9)
	var an := rng.randf() * PI
	var cell := FAR_TREE
	var uvs: Array[Vector2] = [Vector2(cell.position.x, cell.end.y), Vector2(cell.end.x, cell.end.y),
		Vector2(cell.end.x, cell.position.y), Vector2(cell.position.x, cell.position.y)]
	for i in 2:
		var dir := Vector3(cos(an + i * PI / 2.0), 0, sin(an + i * PI / 2.0))
		var w := h * 0.5
		var pts: Array[Vector3] = [base - dir * w, base + dir * w, base + dir * w + Vector3(0, h, 0), base - dir * w + Vector3(0, h, 0)]
		var face_n := Vector3(-dir.z, 0, dir.x)
		for s: float in [-1.0, 1.0]:
			var nn := (face_n * s * 0.6 + Vector3.UP).normalized()
			for tri: Array in [[0, 1, 2], [0, 2, 3]]:
				_tri(k, "leaf_cards", [pts[tri[0]], pts[tri[1]], pts[tri[2]]], [nn, nn, nn], [uvs[tri[0]], uvs[tri[1]], uvs[tri[2]]],
					col, face_n * s)


## A triangle wound to face `toward` (its front, clockwise seen from there), with the normals and UVs given; in the
## kit's frame (its xform applies).
static func _tri(k: Kit, mat: String, p: Array, n: Array, uv: Array, col: Color, toward: Vector3) -> void:
	var wp := PackedVector3Array()
	var wn := PackedVector3Array()
	for i in 3:
		wp.append(k.xform * Vector3(p[i]))
		wn.append((k.xform.basis * Vector3(n[i])).normalized())
	var u := PackedVector2Array([uv[0], uv[1], uv[2]])
	var g := (wp[1] - wp[0]).cross(wp[2] - wp[0])
	if g.dot(k.xform.basis * toward) > 0.0:
		wp = PackedVector3Array([wp[0], wp[2], wp[1]])
		wn = PackedVector3Array([wn[0], wn[2], wn[1]])
		u = PackedVector2Array([u[0], u[2], u[1]])
	k._add(mat, wp, wn, u, PackedColorArray([col, col, col]))


static func _on_sphere(rng: RandomNumberGenerator) -> Vector3:
	var z := rng.randf_range(-1.0, 1.0)
	var a := rng.randf() * TAU
	var s := sqrt(1.0 - z * z)
	return Vector3(s * cos(a), z, s * sin(a))


# --- houses -------------------------------------------------------------------------------------------------------

## Wall colours (sRGB; the render's texture multiplies by them) and roof colours (the slates').
const WALLS := [Color(0.96, 0.93, 0.86), Color(0.98, 0.97, 0.94), Color(0.95, 0.89, 0.74), Color(0.86, 0.86, 0.84),
	Color(0.93, 0.84, 0.76)]
const ROOFS := [Color(0.82, 0.84, 0.88), Color(0.78, 0.5, 0.42), Color(0.66, 0.6, 0.55), Color(0.7, 0.72, 0.76)]

## A house: walls (render in a colour, or brick), a pitched roof along its width with gables, a chimney, windows on
## its front and back (some lit in the evening), a door in the front. `front` is the way its front faces (yaw: 0
## faces +Z); `size`: width, eaves height, depth. `detail` false leaves out the windows and the door (far away).
static func house(k: Kit, foot: Vector3, size: Vector3, yaw: float, rng: RandomNumberGenerator, detail := true) -> void:
	var t := Transform3D(Basis(Vector3.UP, yaw), foot)
	var old := k.xform
	k.xform = t
	var w := size.x
	var eaves := size.y
	var d := size.z
	var brick := rng.randf() < 0.35
	var wall := "brick" if brick else "house_render"
	k.colour = Color.WHITE if brick else WALLS[rng.randi() % WALLS.size()]
	k.box_from(Vector3(-w / 2, 0, -d / 2), Vector3(w / 2, eaves, d / 2), wall, Kit.ALL & ~Kit.NY)
	var ridge := eaves + d * rng.randf_range(0.32, 0.42)
	for s: float in [-1.0, 1.0]:
		k.face(PackedVector3Array([Vector3(s * w / 2, eaves, -d / 2), Vector3(s * w / 2, eaves, d / 2),
			Vector3(s * w / 2, ridge, 0)]), Vector3(s, 0, 0), wall)
	k.colour = ROOFS[rng.randi() % ROOFS.size()]
	var over := 0.35
	for s: float in [-1.0, 1.0]:
		var nrm := Vector3(0, d / 2, s * (ridge - eaves)).normalized()
		var lo := eaves - over * (ridge - eaves) / (d / 2)
		k.face(PackedVector3Array([Vector3(-w / 2 - over, ridge, 0), Vector3(w / 2 + over, ridge, 0),
			Vector3(w / 2 + over, lo, s * (d / 2 + over)), Vector3(-w / 2 - over, lo, s * (d / 2 + over))]), nrm, "house_roof")
		k.face(PackedVector3Array([Vector3(-w / 2 - over, ridge - 0.1, 0), Vector3(w / 2 + over, ridge - 0.1, 0),
			Vector3(w / 2 + over, lo - 0.1, s * (d / 2 + over)), Vector3(-w / 2 - over, lo - 0.1, s * (d / 2 + over))]), -nrm, "house_roof")
	k.colour = Color.WHITE
	var cx := rng.randf_range(-w * 0.3, w * 0.3)
	k.box(Vector3(cx, ridge + 0.2, rng.randf_range(-0.6, 0.6)), Vector3(0.6, 1.6, 0.6), "brick", 0.0, Kit.ALL & ~Kit.NY)
	if detail:
		var floors := 2 if eaves > 4.6 else 1
		var cols := maxi(2, int(w / 2.6))
		for s: float in [-1.0, 1.0]:
			for f in floors:
				for c in cols:
					var x := lerpf(-w / 2, w / 2, (c + 0.5) / cols)
					var y := 0.9 + f * 2.7
					if s > 0.0 and f == 0 and c == cols / 2:
						k.box_from(Vector3(x - 0.5, 0, d / 2), Vector3(x + 0.5, 2.1, d / 2 + 0.05), "house_door", Kit.PZ)
						continue
					var lit := rng.randf() < 0.4
					k.box_from(Vector3(x - 0.62, y - 0.08, s * d / 2), Vector3(x + 0.62, y + 1.48, s * (d / 2 + 0.03)),
						"frame_white", Kit.PZ if s > 0.0 else Kit.NZ)
					k.box_from(Vector3(x - 0.52, y, s * (d / 2 + 0.03)), Vector3(x + 0.52, y + 1.4, s * (d / 2 + 0.04)),
						"house_window_lit" if lit else "house_window", Kit.PZ if s > 0.0 else Kit.NZ)
	k.xform = old


## A church at the town's middle: a nave and a square tower with a spire.
static func church(k: Kit, foot: Vector3, yaw: float) -> void:
	var old := k.xform
	k.xform = Transform3D(Basis(Vector3.UP, yaw), foot)
	k.colour = Color(0.86, 0.84, 0.8)
	k.box_from(Vector3(-4, 0, -9), Vector3(4, 7, 9), "house_render", Kit.ALL & ~Kit.NY)
	for s: float in [-1.0, 1.0]:
		k.face(PackedVector3Array([Vector3(-4, 7, s * 9), Vector3(4, 7, s * 9), Vector3(0, 11, s * 9)]), Vector3(0, 0, s), "house_render")
	k.colour = ROOFS[0]
	for s: float in [-1.0, 1.0]:
		k.face(PackedVector3Array([Vector3(0, 11, -9.3), Vector3(0, 11, 9.3), Vector3(s * 4.4, 6.7, 9.3), Vector3(s * 4.4, 6.7, -9.3)]),
			Vector3(s * 4, 4.4, 0).normalized(), "house_roof")
	k.colour = Color(0.86, 0.84, 0.8)
	k.box_from(Vector3(-3, 0, 9), Vector3(3, 17, 15), "house_render", Kit.ALL & ~Kit.NY)
	k.colour = ROOFS[0]
	var tip := Vector3(0, 30, 12)
	var corners := [Vector3(-3.1, 17, 8.9), Vector3(3.1, 17, 8.9), Vector3(3.1, 17, 15.1), Vector3(-3.1, 17, 15.1)]
	for i in 4:
		var a: Vector3 = corners[i]
		var b: Vector3 = corners[(i + 1) % 4]
		var nrm := ((a + b) * 0.5 - Vector3(0, 17, 12)).normalized() + Vector3(0, 0.25, 0)
		k.face(PackedVector3Array([a, b, tip]), nrm.normalized(), "house_roof")
	k.colour = Color.WHITE
	k.xform = old


# --- the land -----------------------------------------------------------------------------------------------------

## The land's height at (x, z): level near the ground (inside `flat` metres of the middle), then rolling hills rising
## to the horizon.
static func height(noise: FastNoiseLite, x: float, z: float, flat: float) -> float:
	var r := Vector2(x, z * 1.15).length()
	var rise := smoothstep(flat, flat + 260.0, r)
	var h := (noise.get_noise_2d(x, z) * 0.5 + 0.5) * 46.0 + 6.0
	return rise * h + rise * rise * 22.0


## The land's colour at (x, z): meadows near the ground (with `fine`, for a fine mesh: patches a few metres across
## too); further out, fields in a patchwork of greens and a few yellow (hay) and brown (ploughed) ones, with soft edges.
static func land_tint(fields: FastNoiseLite, x: float, z: float, flat: float, fine := true) -> Color:
	var r := Vector2(x, z).length()
	var meadow := Color(0.195, 0.5, 0.172)
	var v := fields.get_noise_2d(x, z)
	var cell := fields.get_noise_2d(x * 0.37 + 500.0, z * 0.37 - 300.0)
	var c := meadow.lerp(Color(0.179, 0.437, 0.156), clampf(v * 0.8 + 0.5, 0.0, 1.0))
	var out := smoothstep(flat * 0.6, flat * 1.2, r)
	if fine:
		# near the ground (a fine mesh): patches a few metres across, a little darker and lusher or lighter and
		# drier, and smaller ones inside them
		var near := 1.0 - out
		var p := fields.get_noise_2d(x * 6.0 + 77.0, z * 6.0 - 41.0) * near
		var q := fields.get_noise_2d(x * 22.0 - 13.0, z * 22.0 + 91.0) * near
		c = c.lerp(Color(0.148, 0.393, 0.131), clampf(p, 0.0, 1.0) * 0.7).lerp(Color(0.296, 0.524, 0.197), clampf(-p, 0.0, 1.0) * 0.65)
		c = c.lerp(Color(0.156, 0.402, 0.139), clampf(q, 0.0, 1.0) * 0.4).lerp(Color(0.265, 0.507, 0.189), clampf(-q, 0.0, 1.0) * 0.35)
	if cell > 0.42:
		c = c.lerp(Color(0.68, 0.66, 0.33), out * 0.85)    # hay
	elif cell < -0.45:
		c = c.lerp(Color(0.5, 0.4, 0.27), out * 0.75)      # ploughed
	elif cell > 0.18:
		c = c.lerp(Color(0.48, 0.66, 0.29), out * 0.7)     # young crops, lighter
	return c
