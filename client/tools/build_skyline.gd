extends SceneTree
## Rebuild the batch meshes of the Skyline Office from client/ with:
##   godot --headless --script res://tools/build_skyline.gd
## Studio still supplies the actors, interaction anchors, lightmaps and furniture that changes with a purchase.
## Everything built below is inert pack art. The city uses a single material regardless of window count.

const Kit := preload("res://tools/place_kit.gd")
const OUT := "res://packs/default/skyline/"
const SURFACES := "res://packs/default/assets/textures/"
const BLACK := Color("#232524")
const BRONZE := Color("#534838")
const GOLD := Color("#e7b968")
const PALE := Color("#ffe8b3")
const PETROL := Color("#244441")
const VIOLA := Color("#4b5749")
const CREAM := Color("#f1ddbe")
const LEATHER := Color("#ba6836")
const IVORY := Color("#fff4df")

var k := Kit.new()
var mats := {}
var rng := RandomNumberGenerator.new()
var failed := false


func _initialize() -> void:
	_materials()
	rng.seed = 67401
	_curtain_wall()
	_feature_wall()
	_plinth()
	_save("millwork")
	_workstation()
	_save("workstation")
	_task_chair()
	_save("task_chair")
	_kilims()
	_save("kilims")
	_contacts()
	_save("contact")
	rng.seed = 58109
	_atrium()
	_save("atrium")
	_bookcase()
	_save("bookcase")
	_kitchen()
	_save("kitchen")
	_reading_window()
	_club()
	_court()
	_save("club")
	_spectacles()
	_save("spectacles")
	_courier()
	_save("courier")
	_executive()
	_save("executive")
	rng.seed = 7742
	_mezzanine()
	_save("balcony")
	rng.seed = 88401
	_city()
	_save("downtown")
	quit(1 if failed else 0)


func _save(id: String) -> void:
	var mesh := k.mesh(mats)
	var path := OUT + id + ".res"
	var err := ResourceSaver.save(mesh, path, ResourceSaver.FLAG_COMPRESS)
	if err != OK:
		push_error("Saving %s: %s" % [path, error_string(err)])
		failed = true
	var count := 0
	for i in mesh.get_surface_count():
		count += mesh.surface_get_array_index_len(i)
	print("Skyline %s: %d surfaces, %d triangles" % [id, mesh.get_surface_count(), count / 3])
	k = Kit.new()


func _material(key: String, rough: float, metal := 0.0) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.resource_name = "skyline_" + key
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.roughness = rough
	mat.metallic = metal
	mats[key] = mat
	return mat


func _texture(key: String, slug: String, metres: float, relief: float) -> void:
	var path := SURFACES + slug + "/" + slug
	var mat := ORMMaterial3D.new()
	mat.resource_name = "skyline_" + key
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.uv1_scale = Vector3.ONE / metres
	mat.albedo_texture = load(path + ("_albedo_1k.jpg" if slug == "brown_leather" else "_diff_1k.jpg"))
	mat.orm_texture = load(path + "_arm_1k.jpg")
	mat.normal_texture = load(path + "_nor_gl_1k.jpg")
	mat.normal_enabled = true
	mat.normal_scale = relief
	mats[key] = mat


func _glow(key: String, ink: Color, day: float, night: float) -> void:
	var mat := _material(key, .35)
	mat.emission_enabled = true
	mat.emission = ink
	mat.emission_energy_multiplier = day
	mat.set_meta("base_energy", day)
	mat.set_meta("evening_gain", night / day - 1.0)


func _materials() -> void:
	_material("enamel", .34, .06)
	_material("metal", .31, .71)
	_material("city", .44)
	_texture("walnut", "walnut_veneer", 2.5, .55)
	_texture("oak", "oak_veneer_01", 1.85, .60)
	_texture("plaster", "painted_plaster_wall", 2.4, .46)
	_texture("wool", "wool_boucle", .76, .54)
	_texture("hide", "brown_leather", .51, .67)
	_texture("linen", "rough_linen", .62, .76)
	_material("jade", .21, .26)
	var leaves := _material("leaf", .64)
	leaves.cull_mode = BaseMaterial3D.CULL_DISABLED
	leaves.metallic_specular = .31
	var shade := _material("shade", 1.0)
	shade.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	shade.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	shade.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	shade.render_priority = -12
	_glow("filament", Color("#ffb44e"), 1.5, 4.7)
	_glow("opal", Color("#ffcc7a"), 2.4, 6.2)
	_glow("status", Color("#53f7ff"), 1.54, 2.6)


func _box(x: float, y: float, z: float, w: float, h: float, d: float, ink: Color, material := "enamel", angle := 0.0) -> void:
	k.colour = ink
	k.box(Vector3(x, y, z), Vector3(w, h, d), material, angle, Kit.ALL)


func _round(centre: Vector3, width: float, height: float, top: float, ink: Color, material := "metal", n := 16) -> void:
	k.colour = ink
	k.cylinder(centre, centre + Vector3.UP * height, width, top, material, n)


func _orb(centre: Vector3, radii: Vector3, ink: Color, material := "enamel", detail := 1) -> void:
	k.colour = ink
	k.sphere(centre, 1, material, detail, radii)


func _wire(a: Vector3, b: Vector3, radius: float, ink: Color, material := "metal", n := 8) -> void:
	k.colour = ink
	k.cylinder(a, b, radius, radius, material, n, false)


## Blackened bronze with warm brushed reveals. Keep the centre free for close-ups and the office name.
func _curtain_wall() -> void:
	k.xform = Transform3D(Basis(Vector3.UP, PI / 2.0), Vector3(-10.09, 0, 10.0))
	_windows(17.1, 8)
	k.xform = Transform3D(Basis.IDENTITY, Vector3(-10.1, 0, -7.11))
	_windows(4.43, 2)
	k.xform = Transform3D(Basis.IDENTITY, Vector3(7.66, 0, -7.11))
	_windows(7.34, 3)
	k.xform = Transform3D.IDENTITY
	# Projecting pilasters in the two solid bays. The top of the curtain wall meets the optional mezzanine.
	for x in [-5.66, 7.61]:
		_box(x, 2.64, -7.12, .23, 5.28, .46, BRONZE, "metal")
		_box(x, 2.66, -6.888, .045, 4.94, .042, GOLD, "metal")
	_box(2.4, 5.218, -7.2, 25.34, .22, .5, BLACK, "metal")
	_box(-10.18, 5.218, 1.49, .43, .22, 17.25, BLACK, "metal")
	_box(2.4, 5.084, -6.99, 25.28, .048, .046, PALE, "filament")
	_box(-9.968, 5.084, 1.49, .046, .048, 17.18, PALE, "filament")
	# Thin floating backing for the live lounge sign.
	_box(12.75, 3.4, -7.003, 4.08, 1.04, .086, PETROL, "plaster")
	_frame(12.75, 3.4, -6.943, 4.11, 1.08, .035, .035, GOLD)
	for x in [11.1, 14.4]:
		_box(x, 4.52, -7.01, .024, 1.24, .042, GOLD, "metal")


func _windows(width: float, count: int) -> void:
	for i in count + 1:
		var x := i * width / count
		var wide := i % 2 == 0 or i == count
		var post := .103 if wide else .059
		_box(x, 2.57, 0, post, 5.14, .135 if wide else .082, BLACK, "metal")
		if wide:
			_box(x, 2.63, .076, .026, 4.86, .017, GOLD, "metal")
			for y in [.32, 3.98]:
				_box(x, y, .086, .126, .18, .05, BRONZE, "metal")
				_orb(Vector3(x, y, .121), Vector3.ONE * .022, GOLD, "metal", 0)
	var mid := width * .5
	_box(mid, .095, 0, width, .19, .24, BLACK, "metal")
	_box(mid, .194, .017, width, .038, .27, GOLD, "metal")
	_box(mid, 3.98, -.005, width, .066, .095, BLACK, "metal")
	_box(mid, .86, -.005, width, .054, .092, BLACK, "metal")
	_box(mid, .95, .083, width, .042, .042, GOLD, "metal")
	_box(mid, 5.02, -.025, width, .09, .14, BRONZE, "metal")


func _frame(x: float, y: float, z: float, w: float, h: float, edge: float, depth: float, ink: Color, mat := "metal") -> void:
	for side in [-1.0, 1.0]:
		_box(x, y + (h - edge) * .5 * side, z, w, edge, depth, ink, mat)
		_box(x + (w - edge) * .5 * side, y, z, edge, h - 2.0 * edge, depth, ink, mat)


func _feature_wall() -> void:
	# Warm fluted oak screen; the team name and clock still use their real feed and local time.
	_box(.96, 2.58, -7.23, 13.19, 5.16, .28, Color("#563e32"), "walnut")
	for i in 61:
		var x := -5.5 + i * .132
		var tone := Color("#ffe5ca").darkened(rng.randf_range(.0, .13))
		_box(x, 2.61, -7.051, .097, 4.98, .083, tone, "oak")
	_box(4.98, 2.64, -7.077, 5.12, 4.94, .122, Color("#315352"), "plaster")
	_box(2.42, 2.59, -6.999, .052, 5.0, .045, GOLD, "metal")
	for x in [3.25, 5.2, 7.15]:
		_box(x, 2.62, -7.012, .012, 4.95, .013, BLACK, "metal")
	_box(.956, .124, -7.009, 13.16, .248, .096, BRONZE, "metal")
	_box(.956, .246, -6.972, 13.16, .027, .084, GOLD, "metal")
	_frame(-1.6, 3.55, -6.974, 7.035, 2.105, .067, .068, PALE, "filament")
	_frame(-1.6, 3.55, -6.945, 6.96, 2.046, .126, .082, BRONZE)
	_frame(-1.6, 3.55, -6.902, 6.62, 1.82, .038, .025, GOLD)
	_frame(5.2, 2.9, -6.943, 3.82, 2.46, .058, .081, GOLD)
	for side in [-1.0, 1.0]:
		for sy in [-1.0, 1.0]:
			_orb(Vector3(-1.6 + 3.34 * side, 3.55 + .875 * sy, -6.881), Vector3.ONE * .023, GOLD, "metal", 0)
	# Stylised minute marks and a polished centre boss on the working brass clock.
	for i in 12:
		var a := TAU * i / 12.0
		var r := .268
		_orb(Vector3(3.05 + r * sin(a), 3.55 + r * cos(a), -6.906),
			Vector3.ONE * (.019 if i % 3 == 0 else .012), BRONZE, "metal", 0)
	_orb(Vector3(3.05, 3.55, -6.878), Vector3.ONE * .026, GOLD, "metal", 1)
	# Antique library sconces with two spun metal shades each.
	for x in [-5.35, 2.16, 7.34]:
		var p := Vector3(x, 3.95, -6.99)
		_wire(p, p + Vector3.BACK * .066, .137, GOLD, "metal", 16)
		_wire(p, p + Vector3.BACK * .326, .032, BRONZE)
		p.z += .326
		_round(p - Vector3.UP * .34, .213, .264, .068, BRONZE, "metal", 24)
		_round(p - Vector3.UP * .35, .219, .03, .219, GOLD, "metal", 24)
		_round(p - Vector3.UP * .12, .069, .21, .069, GOLD, "metal", 16)
		_orb(p - Vector3.UP * .33, Vector3(.184, .076, .184), IVORY, "opal")
	# Window-side brass rods and milk-glass pendants in sets of three.
	for x in [-8.94, -8.5, -8.1, 8.6, 9.22, 9.86]:
		var h := rng.randf_range(3.31, 4.48)
		_box(x, 5.154, -6.825, .058, .057, .49, BRONZE, "metal")
		_wire(Vector3(x, h, -6.605), Vector3(x, 5.14, -6.605), .013, BRONZE)
		_round(Vector3(x, h, -6.605), .082, .148, .076, GOLD)
		var r := rng.randf_range(.13, .224)
		_orb(Vector3(x, h - r * .86, -6.605), Vector3.ONE * r, IVORY, "opal", 2)


func _plinth() -> void:
	# The visible edge is the top of a high-rise, with a recessed horizontal strip of light.
	for level in [[-.047, .094, BRONZE, "metal"], [-.111, .026, GOLD, "metal"],
			[-.262, .28, BLACK, "metal"], [-.431, .036, PALE, "filament"], [-.525, .133, BRONZE, "metal"]]:
		_box(2.5, level[0], 10.04, 25.14, level[1], .083, level[2], level[3])
		_box(15.041, level[0], 1.49, .083, level[1], 17.023, level[2], level[3])
	_box(2.45, -.448, 1.38, 25.16, .11, 17.43, BLACK, "metal")
	# Two low rails and a cable, only on the open ends where nobody walks.
	for x in [7.24, 8.78, 10.32, 11.86, 13.4, 14.94]:
		_box(x, .33, 9.897, .046, .66, .046, BRONZE, "metal")
	for h in [.315, .665]:
		_box(11.09, h, 9.897, 7.74, .037, .047, GOLD, "metal")


## Metropolitan backdrop. Each block is drawn once; thousands of independently lit windows use
## the building's style and tint (red, green) stored on the vertices. All heights are room-relative.
func _city() -> void:
	_box(2.5, -24.8, 1.42, 24.86, 48.5, 17.03, Color(.10, .22, .7), "city")
	for ix in range(-10, 11):
		for iz in range(-11, 5):
			var centre := Vector3(3.0 + ix * 6.9, 0.0, 1.0 + iz * 6.8)
			if abs(ix) <= 2 and abs(iz) <= 1:
				continue
			# Open air on the two sides the camera looks in through.
			if iz >= 2 and abs(ix) <= 2:
				continue
			var radius := centre.length()
			var w := rng.randf_range(3.0, 5.7)
			var d := rng.randf_range(2.76, 5.7)
			centre.x += rng.randf_range(-.43, .43)
			centre.z += rng.randf_range(-.36, .36)
			var top := rng.randf_range(-19.0, -3.3) + maxf(radius - 19.0, .0) * .41
			if radius > 21 and rng.randf() < .14:
				top += rng.randf_range(6.0, 12.5)
			if iz >= -1:
				top = minf(-3.0 - float(iz) * 4.8, top)
			if ix >= 2 and iz > -4:
				top = minf(-7.5, top)
			# A few taller silhouettes close enough to read through the windows.
			if Vector2i(ix, iz) in [Vector2i(-3, -1), Vector2i(-3, -3), Vector2i(1, -3), Vector2i(-1, -4), Vector2i(3, -4)]:
				top = rng.randf_range(3.5, 9.0)
			centre.y = top
			_tower(centre, w, d, radius < 38.0)
	# Beyond the plinth, a second low district fills the bottom of wide and overhead views.
	# Keep the approach over its roofs clear, and the original window views deterministic.
	for ix in range(-10, 11):
		for iz in range(2 if abs(ix) <= 2 else 5, 11):
			var top := rng.randf_range(-24.0, -10.0)
			var p := Vector3(3.0 + 6.9 * ix, top, 1.0 + 6.8 * iz)
			_tower(p, rng.randf_range(3.2, 5.6), rng.randf_range(3.4, 5.5), false)
	# The boulevard below. Only a little is visible between the nearer towers.
	_box(0, -50, 0, 206, 2, 206, Color(.79, .02, .01), "city")
	for i in range(-7, 8):
		var x := 6.445 + 6.9 * i
		for dx in [-.19, .19]:
			_box(x + dx, -48.982, -11.7, .028, .024, 88.0, Color(.974, .08, .23), "city")


func _tower(p: Vector3, w: float, d: float, near: bool) -> void:
	var style := rng.randi_range(0, 4)
	var swatch := Color(.085 + style * .142, rng.randf(), rng.randf())
	var steel := Color(.766, swatch.g, swatch.b)
	var coping := Color(.843, swatch.g, swatch.b)
	_box(p.x, (p.y - 49) * .5, p.z, w, 49.0 + p.y, d, swatch, "city")
	var steps := rng.randi_range(0, 2) if p.y > -8 else 0
	for j in steps:
		var h := rng.randf_range(.72, 1.84)
		_box(p.x, p.y + .044, p.z, w + .071, .11, d + .071, coping, "city")
		w *= .82
		d *= .81
		_box(p.x, p.y + h * .5, p.z, w, h, d, swatch, "city")
		p.y += h
	_box(p.x, p.y + .034, p.z, w + .064, .075, d + .064, steel, "city")
	_box(p.x, p.y + .285, p.z, w * .42, .47, d * .53, coping, "city")
	if not near and steps == 0:
		return
	for side in [-1.0, 1.0]:
		_box(p.x + side * (w * .5 - .024), p.y + .141, p.z, .084, .136, d, coping, "city")
		_box(p.x, p.y + .141, p.z + side * (d * .5 - .024), w - .1, .136, .084, coping, "city")
		if style in [1, 2]:
			for i in 3:
				var x := p.x + (i - 1.0) * w * .43
				var z: float = p.z + d * .5 * side
				_box(x, p.y - 12, z, .062, 24, .093, coping, "city")
	for j in rng.randi_range(1, 4):
		var q := p + Vector3(w * .32, .098, d * (.29 - j * .195))
		_box(q.x, q.y + .094, q.z, .41, .196, .42, steel, "city")
		_round(q + Vector3.UP * .191, .156, .033, .128, coping, "city", 8)
	if rng.randf() < .38 or steps == 2:
		var mast := p + Vector3(0, .51, 0)
		var h := rng.randf_range(.53, 2.93)
		_round(mast, .061, h, .024, coping, "city", 5)
		_orb(mast + Vector3.UP * h, Vector3.ONE * .056, Color(.979, .86, 0), "city", 0)
	if near and rng.randf() < .27:
		# Rooftop water tank.
		var tank := p + Vector3(-w * .33, .46, d * .29)
		for side in [-1.0, 1.0]:
			_box(tank.x + .152 * side, p.y + .278, tank.z, .038, .36, .33, coping, "city")
		_round(tank, .317, .58, .317, steel, "city", 10)
		_round(tank + Vector3.UP * .58, .361, .138, .015, coping, "city", 10)


## Fine joinery. Caps and edges are separate for a continuous, mitred brass bead.
func _slab(at: Vector3, size: Vector3, curve: float, ink: Color, material := "enamel", n := 4) -> void:
	k.colour = ink
	var h := size * .5
	var outline := PackedVector3Array()
	for j in 4:
		var angle := j * PI * .5
		var corner := Vector3(1 if j in [0, 3] else -1, 0, 1 if j in [0, 1] else -1)
		var pivot := at + corner * Vector3(h.x - curve, 0, h.z - curve)
		for i in n + 1:
			var a := angle + PI * .5 * i / n
			outline.append(pivot + Vector3(cos(a), 0, sin(a)) * curve)
	var upper := PackedVector3Array()
	var lower := PackedVector3Array()
	for i in outline.size():
		var a := outline[i]
		var b := outline[(i + 1) % outline.size()]
		var lift := h.y * Vector3.UP
		var normal := Vector3.UP.cross(b - a).normalized()
		k.quad(a - lift, b - lift, b + lift, a + lift, normal, material)
		upper.append(a + lift)
		lower.append(a - lift)
	k.face(upper, Vector3.UP, material)
	k.face(lower, Vector3.DOWN, material)


func _workstation() -> void:
	# A quarter-sawn oak writing table with a radius edge and solid brass stringing.
	_slab(Vector3(0, .75, 0), Vector3(2, .058, 1), .081, Color("#fff3e1"), "oak")
	_slab(Vector3(0, .713, 0), Vector3(1.98, .017, .981), .078, GOLD, "metal")
	_slab(Vector3(0, .685, 0), Vector3(1.95, .04, .95), .072, BRONZE, "metal")
	# Tapered steel legs with polished feet and a thin stretcher, then a fluted walnut pedestal.
	for z in [-.366, .366]:
		var base := Vector3(-.926, .014, z)
		var top := Vector3(-.829, .688, z * .93)
		k.colour = BLACK
		k.cylinder(base, top, .021, .043, "metal", 10)
		_wire(base, base.lerp(top, .14), .026, GOLD)
		_round(base, .034, .018, .032, BRONZE)
	_box(-.896, .207, 0, .023, .023, .719, BLACK, "metal")
	_box(.693, .058, 0, .435, .103, .697, BRONZE, "metal")
	_slab(Vector3(.693, .388, 0), Vector3(.512, .565, .795), .055, Color("#ffdfbd"), "walnut")
	_slab(Vector3(.693, .101, 0), Vector3(.504, .025, .789), .048, GOLD, "metal")
	for i in 11:
		_box(.5 + i * .039, .384, .403, .027, .514, .014, Color("#ffecdc"), "walnut")
	for i in 3:
		var y := .212 + i * .178
		_box(.696, y, -.403, .441, .162, .017, CREAM, "walnut")
		_box(.696, y, -.426, .124, .023, .036, GOLD, "metal")
	_box(.072, .606, -.006, .55, .113, .652, PETROL, "enamel")
	_box(.071, .604, .328, .138, .012, .024, GOLD, "metal")
	# Petite opaline lamp with a jade enamel shade and a pull chain. Leave all shopping slots open.
	var p := Vector3(.879, .78, .388)
	_round(p, .122, .018, .122, BRONZE, "metal", 24)
	_round(p + Vector3.UP * .018, .122, .027, .082, GOLD, "metal", 24)
	_round(p + Vector3.UP * .036, .044, .06, .019, GOLD)
	_round(p + Vector3.UP * .092, .014, .328, .014, GOLD)
	_round(p + Vector3.UP * .356, .034, .089, .034, BRONZE)
	_orb(p + Vector3.UP * .416, Vector3(.154, .078, .154), IVORY, "opal")
	_round(p + Vector3.UP * .406, .177, .022, .178, GOLD, "metal", 24)
	_round(p + Vector3.UP * .422, .178, .016, .178, CREAM, "filament", 24)
	for i in 6:
		var a := 1.5 * i / 6.0
		var b := 1.5 * (i + 1) / 6.0
		_round(p + Vector3.UP * (.438 + .149 * sin(a)), .176 * cos(a),
			.149 * (sin(b) - sin(a)), .176 * cos(b), Color.WHITE, "jade", 24)
	_round(p + Vector3.UP * .578, .035, .037, .022, GOLD)
	_orb(p + Vector3.UP * .607, Vector3.ONE * .023, GOLD, "metal", 0)
	_wire(p + Vector3(-.093, .414, .06), p + Vector3(-.093, .268, .06), .004, GOLD, "metal", 4)
	_orb(p + Vector3(-.093, .265, .06), Vector3(.012, .026, .012), GOLD, "metal", 0)
	_pool(Vector3(.828, .7815, .348), .234, .191, .52)
	_pool(Vector3(-.491, .796, .106), .324, .235, .21)
	# Two flush switches by the front edge of the desk.
	for i in 2:
		_round(Vector3(.067 + i * .057, .78, .439), .021, .005, .021, BRONZE)
		_round(Vector3(.067 + i * .057, .785, .439), .016, .006, .014, GOLD)


func _task_chair() -> void:
	# A compact leather swivel seat. Its centre and the pushed-back standing position are the old chair's anchors.
	for i in 5:
		var a := TAU * i / 5.0
		var arm := Vector3(cos(a), 0, sin(a)) * .315
		k.colour = BRONZE
		k.beam(Vector3.UP * .154, arm + Vector3.UP * .098, .048, .036, "metal")
		_orb(arm + Vector3.UP * .062, Vector3(.045, .053, .045), BLACK, "enamel", 0)
	_round(Vector3.UP * .117, .072, .208, .062, BLACK)
	_round(Vector3.UP * .201, .064, .04, .064, GOLD)
	_round(Vector3.UP * .30, .039, .148, .039, GOLD)
	_slab(Vector3(0, .452, 0), Vector3(.606, .06, .574), .106, BRONZE, "metal")
	_slab(Vector3(0, .51, 0), Vector3(.604, .092, .567), .086, IVORY, "hide")
	_slab(Vector3(0, .509, 0), Vector3(.61, .009, .572), .088, LEATHER, "enamel")
	for side in [-1.0, 1.0]:
		var x: float = side * .307
		_wire(Vector3(x, .461, .131), Vector3(x, .72, .095), .014, GOLD)
		_wire(Vector3(x, .461, -.156), Vector3(x, .72, -.216), .014, GOLD)
		_wire(Vector3(x, .72, .11), Vector3(x, .72, -.245), .017, GOLD)
		_box(x, .737, -.058, .052, .033, .327, IVORY, "hide")
		_wire(Vector3(x * .86, .455, -.243), Vector3(x * .86, .985, -.331), .021, BRONZE)
	k.xform = Transform3D(Basis(Vector3.RIGHT, PI * .442), Vector3(0, .905, -.319))
	_slab(Vector3.ZERO, Vector3(.575, .055, .64), .088, GOLD, "metal")
	_slab(Vector3(0, -.022, 0), Vector3(.577, .046, .636), .086, CREAM, "walnut")
	for i in 4:
		_slab(Vector3(0, .046, (i - 1.5) * .151), Vector3(.572, .072, .14), .049, IVORY, "hide", 3)
	k.xform = Transform3D.IDENTITY


## Woven rugs. The weave comes from real cloth. The colour bands and corded fringe are part of the geometry.
func _kilims() -> void:
	_rug(-3.0, Color("#1c5557"), Color("#48817d"), Color("#e6b975"))
	_rug(4.3, Color("#924332"), Color("#b56742"), Color("#edd7af"))


func _rug(x: float, field: Color, mid: Color, trim: Color) -> void:
	k.xform = Transform3D(Basis.IDENTITY, Vector3(x, 0, 2.2))
	_box(0, .013, 0, 6.58, .022, 12.01, field, "wool")
	# Stepped narrow stripes, then a pair of nested brass-coloured rectangular bands.
	for rail in [[.067, .039, trim], [.15, .048, mid], [.269, .139, trim], [.399, .034, trim], [.48, .032, mid]]:
		var u: float = 3.29 - rail[0]
		var v: float = 6.005 - rail[0]
		var w: float = rail[1]
		k.colour = rail[2]
		for signum in [-1.0, 1.0]:
			k.rect_xz(u * signum - w * .5, -v + w * .5, u * signum + w * .5, v - w * .5, .026, "linen")
			k.rect_xz(-u - w * .5, v * signum - w * .5, u + w * .5, v * signum + w * .5, .026, "linen")
	# Faint herringbone bands and a central line of diamonds.
	for i in 14:
		var z := (float(i) - 6.5) * .76
		_lozenge(0, z, .34, .31, mid, .027)
		_lozenge(0, z, .256, .23, field, .029)
		_lozenge(0, z, .153, .137, trim if i % 3 == 1 else mid, .031)
		for side in [-1.0, 1.0]:
			var x0: float = side * .45
			var x1: float = side * 2.68
			k.colour = field.lerp(mid, .28 if i % 2 == 0 else .17)
			k.face(PackedVector3Array([
				Vector3(x0, .026, z), Vector3(x1, .026, z - .366),
				Vector3(x1, .026, z - .11), Vector3(x0, .026, z + .256)
			]), Vector3.UP, "wool")
	for i in 84:
		for side in [-1.0, 1.0]:
			var tint := CREAM.darkened(rng.randf_range(.0, .17))
			var px := (i - 41.5) * .077
			_box(px, .015, side * 6.061, .044, .021, rng.randf_range(.123, .161), tint, "linen", rng.randf_range(-.082, .082))
	k.xform = Transform3D.IDENTITY


func _lozenge(x: float, z: float, w: float, d: float, ink: Color, y: float) -> void:
	k.colour = ink
	k.face(PackedVector3Array([
		Vector3(x + w, y, z), Vector3(x, y, z - d), Vector3(x - w, y, z), Vector3(x, y, z + d)
	]), Vector3.UP, "linen")


## A single pass of soft contact shadow. Also visible at the low graphics level and with no SSAO.
func _contacts() -> void:
	var layout: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://packs/default/office/layout.json"))
	for desk: Dictionary in layout["desks"]:
		var p: Array = desk["position"]
		if p[1] > 0:
			continue
		var at := Vector3(p[0], .036, p[2])
		_pool(at, 1.48, .91, .39)
		_pool(at + Vector3(0, 0, -.92), .59, .59, .40)
		_pool(at + Vector3(.68, 0, 0), .49, .64, .50)
		for z in [-.366, .366]:
			_pool(at + Vector3(-.926, 0, z), .125, .13, .38)
	for p in [
			Vector3(-9.15, 0, 8.73), Vector3(-9.06, 0, 1.67),
			Vector3(14.28, 0, 8.61), Vector3(14.42, 0, -6.32), Vector3(9.05, 0, -6.19),
			Vector3(8.02, 0, 9.47), Vector3(.99, 0, 9.689), Vector3(-4.39, 0, -6.23),
			Vector3(-8.6, 0, 5.6), Vector3(9, 0, -2.6), Vector3(9, 0, 5.4)]:
		_pool(p + Vector3.UP * .006, .676, .65, .56)
	_pool(Vector3(-9.285, .005, -2.19), .795, 3.85, .61)
	_pool(Vector3(-8.26, .005, 3.7), 1.71, 1.71, .51)
	for x in [-8.44, -5.83, -1.72, 1.8, 5.21]:
		_pool(Vector3(x, .005, -6.49), 1.89, .963, .67)
	for x in [11.2, 12.75, 14.3]:
		_pool(Vector3(x, .018, 7.6 if x == 12.75 else 6.6), .843, .804, .69)
	_pool(Vector3(12.75, .018, 6.45), .703, .729, .55)


func _pool(centre: Vector3, width: float, depth: float, opacity: float) -> void:
	var core := Color("#170f0b", opacity)
	var feather := Color("#1b1417", 0.0)
	var n := PackedVector3Array([Vector3.UP, Vector3.UP, Vector3.UP])
	var tex := PackedVector2Array([Vector2.ZERO, Vector2.UP, Vector2.RIGHT])
	for i in 16:
		var a := TAU * i / 16.0
		var b := TAU * (i + 1) / 16.0
		var l := centre + Vector3(width * sin(a), 0, depth * cos(a))
		var r := centre + Vector3(width * sin(b), 0, depth * cos(b))
		k.shaded_tri(PackedVector3Array([centre, l, r]), n, tex, PackedColorArray([core, feather, feather]), "shade")


## Twisted trunks, arching banana leaves, and vines reaching down from the curtain wall.
func _atrium() -> void:
	_fig(Vector3(-9.07, 0, 8.68), 1.10)
	_fig(Vector3(14.43, 0, -6.285), .655)
	_bird_of_paradise(Vector3(-9.02, 0, 1.69), .95)
	_bird_of_paradise(Vector3(9.04, 0, -6.29), 1.09)
	_bird_of_paradise(Vector3(14.35, 0, 8.74), .74)
	_bird_of_paradise(Vector3(.942, 0, 9.689), .55)
	_bird_of_paradise(Vector3(7.68, 0, -6.56), .58)
	_bird_of_paradise(Vector3(-9.28, 0, -5.41), .78)
	for z in [-4.92, .95, 5.49]:
		var p := Vector3(-9.656, rng.randf_range(3.31, 4.14), z)
		_box(-9.85, 5.155, z, .51, .057, .064, BRONZE, "metal")
		_wire(Vector3(-9.65, 5.142, z), p + Vector3.UP * .72, .011, BRONZE)
		for i in 3:
			_wire(p + _ray(i * TAU / 3.0) * .19 + Vector3.UP * .174, p + Vector3.UP * .73, .007, GOLD)
		_basket(p, .217, .236, 5)



func _ray(angle: float) -> Vector3:
	return Vector3(cos(angle), 0, sin(angle))


func _planter(p: Vector3, width: float, height: float, stone: Color) -> Vector3:
	_round(p, width * .79, height * .085, width * .79, BRONZE, "metal", 28)
	_round(p + Vector3.UP * height * .08, width * .83, height * .874, width, stone, "plaster", 32)
	for option in [[.082, .841], [.768, .981], [.84, .997]]:
		_round(p + Vector3.UP * height * option[0], width * option[1], height * .022, width * option[1], GOLD, "metal", 32)
	_round(p + Vector3.UP * height * .95, width * 1.018, height * .05, width, stone, "plaster", 32)
	var rim := p + Vector3.UP * height
	_round(rim, width * .9, .004, width * .89, Color("#462b17"), "walnut", 24)
	for i in 11:
		var gravel := rim + _ray(i * 2.4) * width * (.78 if i % 2 == 0 else .53)
		_orb(gravel, Vector3(.17, .093, .151) * width, VIOLA.lerp(CREAM, rng.randf()), "plaster", 0)
	return rim


func _fig(centre: Vector3, size: float) -> void:
	var p := _planter(centre, .577 * size, .789 * size, CREAM)
	var q := p + Vector3(-.12, .706, -.029) * size
	var r := p + Vector3(.151, 1.429, .23) * size
	var s := p + Vector3(.118, 2.025, .097) * size
	var t := p + Vector3(-.045, 2.812, -.025) * size
	var bark := Color("#b79463")
	for i in 7:
		var root := p + _ray(TAU * i / 7.0) * .309 * size
		k.colour = bark
		k.cylinder(root, p.lerp(q, .4), .032 * size, .069 * size, "walnut", 7, false)
	for segment in [[p, q, .165, .095], [q, r, .119, .087], [r, s, .095, .073], [s, t, .079, .041]]:
		k.colour = bark
		k.cylinder(segment[0], segment[1], segment[2] * size, segment[3] * size, "walnut", 10)
	# Fine copper wire with lights spiralling around the trunk.
	var prev := p
	for i in 54:
		var a := float(i) / 54.0
		var trunk := [p, q, r, s, t]
		var index := mini(3, int(4.0 * a))
		var origin: Vector3 = trunk[index].lerp(trunk[index + 1], 4.0 * a - index)
		var next := origin + _ray(i * .75) * size * lerpf(.173, .084, a)
		_wire(prev, next, .005 * size, BRONZE, "metal", 4)
		if i % 2 == 0:
			_orb(next, Vector3.ONE * .028 * size, CREAM, "opal", 0)
		prev = next
	for i in 16:
		var a := .069 + 2.43 * i
		var axis := _ray(a)
		var root := q.lerp(s, float(i) / 8.0) if i < 8 else s.lerp(t, float(i - 8) / 7.0)
		# Fan the canopy into the room instead of through the corner panes.
		var spread := rng.randf_range(.67, 1.277) * size
		if centre.x < 0:
			axis.x = maxf(-.45, axis.x)
			axis.z = minf(.61, axis.z)
		else:
			axis.z = maxf(-.47, axis.z)
			axis.x = minf(.67, axis.x)
		var fork := root + (axis * .47 + Vector3.UP * rng.randf_range(.369, .583)) * spread
		var tip := fork + (axis * .563 + Vector3.UP * rng.randf_range(.131, .389)) * spread
		k.colour = bark
		k.cylinder(root, fork, .059 * size, .038 * size, "walnut", 7, false)
		k.cylinder(fork, tip, .041 * size, .012 * size, "walnut", 7, false)
		for j in 6:
			var joint := fork.lerp(tip, float(j) * .2)
			var branch := joint + (_ray(a + (-1.19 if j % 2 else 1.08)) * rng.randf_range(.112, .489) +
				Vector3.UP * rng.randf_range(.088, .429)) * size
			k.colour = bark
			k.cylinder(joint, branch, .018 * size, .007 * size, "walnut", 5, false)
			if j % 3 == 1 and i % 2 == 0:
				_wire(joint, joint + Vector3.DOWN * .15, .004, BRONZE, "metal", 4)
				_orb(joint + Vector3.DOWN * .157, Vector3.ONE * .037, CREAM, "opal", 0)
			for m in 12:
				var length := rng.randf_range(.183, .339) * size
				var direction := _ray(a + m * 2.4)
				var start := branch.lerp(joint, rng.randf_range(0, .41))
				_leaf(start, direction * length + Vector3.UP * length * rng.randf_range(-.65, .56),
					length * .32, length * .184, _green(.267 + .532 * float(i) / 16.0), 4)
	for i in 34:
		var a := 2.4 * i
		var pos := p + _ray(a) * size * rng.randf_range(.122, .383)
		_leaf(pos, (_ray(a) * .27 + Vector3.UP * rng.randf_range(.124, .431)) * size,
			.077 * size, .1 * size, _green(.44), 3)


func _bird_of_paradise(centre: Vector3, size: float) -> void:
	var p := _planter(centre, .379 * size, .692 * size, Color("#9cbaaf"))
	for i in 17:
		var a := i * 2.393
		var x := _ray(a)
		var height := rng.randf_range(.625, 1.19) + .039 * i
		var n := float(i) / 17.0
		var root := p + x * .073 * size
		var joint := root + (x * (1.0 - n) * .277 + Vector3.UP * height * .473) * size
		var top := root + (x * (1.0 - n) * .399 + Vector3.UP * height) * size
		var reach := (x * lerpf(.72, .34, n) + Vector3.UP * lerpf(-.38, .84, n)) * size
		_wire(root, joint, .012 * size, VIOLA, "enamel", 5)
		_wire(joint, top, .009 * size, VIOLA, "enamel", 5)
		_leaf(top, reach, .156 * size, .197 * size, _green(n * .68), 7, true)


func _basket(base: Vector3, width: float, height: float, count: int) -> void:
	var p := _planter(base, width, height, GOLD)
	for i in count:
		var a := i * TAU / count
		var old := p
		for j in rng.randi_range(5, 10):
			var dir := _ray(a + sin(j * .74 + i) * .28)
			var stem := p + dir * (width + .082) + Vector3.UP * (.097 - j * .104)
			_wire(old, stem, .005, VIOLA, "enamel", 4)
			var leaf := _ray(a + (-1.1 if j % 2 == 0 else 1.23))
			_leaf(stem, leaf * .156 + Vector3.DOWN * .124, .068, .049, _green(.73), 3)
			old = stem
	for i in 23:
		var dir := _ray(2.405 * i)
		var reach := dir * rng.randf_range(.166, .363) + Vector3.UP * rng.randf_range(.06, .263)
		_leaf(p, reach, .104, .112, _green(.62), 3)


func _green(brightness: float) -> Color:
	var f := clampf(rng.randf_range(-.28, .28) + brightness, 0, 1)
	return Color("#113e31").lerp(Color("#91ba3f"), f)


## Two subtly different planes per leaf, bent along the vein. The seam catches the sun from above.
func _leaf(p: Vector3, reach: Vector3, half_width: float, arch: float, colour: Color, steps: int, vein := false) -> void:
	var across := reach.cross(Vector3.UP).normalized()
	var left := p
	var right := p
	var vein_point := p
	var curvature := rng.randf_range(-.15, .16)
	for i in range(1, steps + 1):
		var t := float(i) / steps
		var curve := maxf(0, sin(t * PI))
		var fold := half_width * pow(curve, .72)
		var middle := p + reach * t + Vector3.UP * arch * curve + across * curvature * curve * reach.length()
		var edge := middle + Vector3.UP * fold * .22
		var l := edge - across * fold
		var r := edge + across * fold
		var normal := across.cross(middle - vein_point).normalized()
		if i < steps:
			k.colour = colour.lightened(.039)
			k.face(PackedVector3Array([vein_point, middle, l]), (normal + across * .22).normalized(), "leaf")
			k.colour = colour
			k.face(PackedVector3Array([vein_point, middle, r]), (normal - across * .22).normalized(), "leaf")
		if i > 1:
			k.colour = colour.lightened(.039)
			k.face(PackedVector3Array([vein_point, left, l]), (normal + across * .22).normalized(), "leaf")
			k.colour = colour
			k.face(PackedVector3Array([vein_point, right, r]), (normal - across * .22).normalized(), "leaf")
		if vein and i < steps:
			_wire(vein_point, middle, half_width * .024, colour.lightened(.21), "enamel", 4)
		left = l
		right = r
		vein_point = middle


## Fine bronze reading glasses with a darker top rim, in a 42 cm face's local frame.
func _spectacles() -> void:
	for side in [-1.0, 1.0]:
		var eye := Vector3(.098 * side, .018, .0)
		for i in 32:
			var a := TAU * i / 32.0
			var b := TAU * (i + 1) / 32.0
			var p := eye + Vector3(.085 * sin(a), .076 * cos(a), -.005 * absf(sin(a)))
			var q := eye + Vector3(.085 * sin(b), .076 * cos(b), -.005 * absf(sin(b)))
			var brow := cos(a) > .37
			_wire(p, q, .0096 if brow else .0076,
				Color("#282422") if brow else Color("#503022"), "metal", 7)
		_wire(eye + Vector3(.079 * side, .017, -.006), eye + Vector3(.144 * side, .019, -.111), .009, BRONZE)
		_orb(eye + Vector3(.085 * side, .015, -.002), Vector3(.018, .012, .009), GOLD, "metal")
		_wire(eye + Vector3(.017, .072, .008), eye + Vector3(.04, .065, .007), .0041, PALE)
	_wire(Vector3(-.018, .033, 0), Vector3(.018, .033, 0), .009, GOLD)


## A very small autonomous cleaning crew. Separate meshes so the passenger can look around.
func _courier() -> void:
	_pool(Vector3(0, .005, 0), .586, .494, .786)
	_round(Vector3.UP * .025, .351, .064, .374, BLACK, "metal", 40)
	_round(Vector3.UP * .084, .374, .017, .374, CREAM, "status", 40)
	_round(Vector3.UP * .097, .382, .087, .386, PETROL, "metal", 40)
	_round(Vector3.UP * .181, .385, .016, .373, GOLD, "metal", 40)
	_round(Vector3.UP * .196, .372, .034, .346, BLACK, "metal", 40)
	_round(Vector3.UP * .225, .265, .015, .247, BRONZE, "metal", 32)
	for side in [-1.0, 1.0]:
		_orb(Vector3(.112 * side, .144, .357), Vector3(.046, .036, .031), BLACK)
		_orb(Vector3(.112 * side, .15, .379), Vector3(.016, .016, .012), PALE, "status")
		for i in 7:
			k.colour = BRONZE
			k.beam(Vector3(.269 * side, .048, .17), Vector3((.217 + i * .04) * side, .012, .346 - .012 * i), .032, .009, "metal")
	# Tiny flat white. Even the room's smallest employee gets coffee.
	_round(Vector3(-.265, .219, .074), .064, .018, .068, CREAM, "enamel")
	_round(Vector3(-.265, .235, .074), .041, .087, .056, CREAM, "enamel")
	_round(Vector3(-.265, .323, .074), .048, .004, .047, Color("#753e1b"), "enamel")
	_orb(Vector3(-.265, .327, .074), Vector3(.024, .005, .021), IVORY, "enamel", 0)
	_orb(Vector3(-.324, .28, .074), Vector3(.024, .026, .014), CREAM)


func _executive() -> void:
	var duck := Color("#ffbe26")
	var bill := Color("#f57821")
	var p := Vector3(.049, .406, 0)
	var face := p + Vector3(0, .24, .037)
	_orb(p, Vector3(.22, .189, .251), duck, "enamel", 2)
	_orb(face, Vector3(.199, .192, .198), duck, "enamel", 2)
	for side in [-1.0, 1.0]:
		_orb(p + Vector3(.178 * side, .009, -.041), Vector3(.069, .126, .164), duck.lightened(.17))
		_orb(face + Vector3(.082 * side, .036, .178), Vector3(.086, .066, .031), BLACK, "metal")
		_orb(face + Vector3(.089 * side, .049, .208), Vector3(.025, .012, .004), IVORY)
		_wire(face + Vector3(.157 * side, .053, .178), face + Vector3(.201 * side, .055, .003), .012, BLACK)
		_orb(p + Vector3(.061 * side, .104, .208), Vector3(.078, .052, .033), Color("#782922"))
	_wire(face + Vector3(-.035, .048, .196), face + Vector3(.035, .048, .196), .013, BLACK)
	_orb(face + Vector3(0, -.044, .194), Vector3(.094, .039, .066), bill, "enamel", 2)
	_orb(p + Vector3(0, .104, .232), Vector3.ONE * .036, GOLD, "metal")
	# A pinstripe top hat with a silk ribbon.
	_round(face + Vector3.UP * .159, .157, .023, .151, BLACK, "metal", 28)
	_round(face + Vector3.UP * .18, .103, .123, .115, BLACK, "enamel", 28)
	_round(face + Vector3.UP * .194, .109, .034, .111, Color("#ac4032"), "enamel", 28)
	_round(face + Vector3.UP * .301, .115, .011, .11, BRONZE, "metal", 28)


## The same bronze, jade and fluted wood continue round the private rooms. Keep the front
## partitions, doors, lights, name plates, meeting display and the stairs exactly at their anchors.
func _mezzanine() -> void:
	_box(2.38, 5.315, -2.382, 25.23, .191, .052, BLACK, "metal")
	_box(2.38, 5.407, -2.374, 25.23, .027, .066, GOLD, "metal")
	_box(2.38, 5.222, -2.374, 25.23, .027, .066, GOLD, "metal")
	for room in 3:
		var middle := -8.0 + 4.0 * room
		_box(middle, 6.661, -7.12, 3.955, 2.48, .177, PETROL, "plaster")
		for i in 11:
			var x := middle - 1.867 + i * .12
			_box(x, 6.702, -7.005, .072, 2.397, .069, IVORY, "oak")
		_frame(middle - .5, 7.15, -6.963, .793, .963, .035, .035, GOLD)
		_box(middle, 7.902, -6.951, 3.91, .034, .091, PALE, "filament")
		_box(middle - .81, 8.003, -3.797, 2.39, .072, .089, BRONZE, "metal")
		for side in [-1.0, 1.0]:
			_box(middle + side * 1.96, 6.7, -3.738, .086, 2.52, .088, BRONZE, "metal")
			_box(middle + side * 1.96, 6.7, -3.683, .024, 2.47, .027, GOLD, "metal")
	_box(-1.01, 7.968, -7.098, 18.25, .124, .29, BLACK, "metal")
	_box(-1.01, 7.968, -3.793, 18.25, .124, .194, BLACK, "metal")
	_box(-10.131, 7.968, -4.8, .169, .124, 4.63, BLACK, "metal")
	for z in [-7.087, -5.394, -3.829, -2.537]:
		_box(-10.122, 6.7, z, .113, 2.51, .088, BLACK, "metal")
	_box(-10.122, 6.17, -4.8, .068, .058, 4.6, GOLD, "metal")
	for x in [-10, -6, -2, 2, 8]:
		_box(x, 7.953, -5.421, .14, .076, 3.09, BRONZE, "metal")
	_box(5, 6.7, -7.118, 5.99, 2.474, .176, CREAM, "walnut")
	_frame(5, 7.05, -6.931, 2.126, 1.279, .042, .039, GOLD)
	for x in [2.644, 3.107, 6.83, 7.316]:
		_box(x, 6.83, -7.007, .054, 2.117, .041, PALE, "filament")
	for i in 7:
		var x := 8.154 + i * 1.135
		_box(x, 6.055, -6.997, .063, 1.21, .062, GOLD, "metal")
	_box(11.559, 6.655, -6.997, 6.852, .051, .058, GOLD, "metal")
	for p in [Vector3(8.66, 5.47, -6.436), Vector3(13.564, 5.47, -6.41)]:
		_bird_of_paradise(p, .817)


## Shelf heights coincide with the existing books, trophies and ceramic pieces. The first bookcase
## stands on the aquarium socket and goes out with its books when that upgrade arrives.
func _bookcase() -> void:
	_box(0, 1.284, -.289, 1.701, 2.552, .058, PETROL, "plaster")
	for side in [-1.0, 1.0]:
		_box(side * .821, 1.3, .01, .072, 2.59, .618, IVORY, "walnut")
		_box(side * .822, 1.303, .323, .033, 2.54, .016, GOLD, "metal")
	_box(0, 2.563, .027, 1.738, .081, .634, IVORY, "oak")
	for y in [.077, .489, .849, 1.209, 1.609, 2.099]:
		_box(0, y - .028, .012, 1.596, .056, .588, IVORY, "walnut")
		_box(0, y - .014, .312, 1.569, .016, .012, GOLD, "metal")
	for y in [.837, 1.598, 2.554]:
		_box(0, y - .055, .266, 1.526, .014, .02, CREAM, "filament")
	_basket(Vector3(-.47, 2.604, .06), .173, .229, 4)
	for j in 3:
		var ink := [PETROL, LEATHER, IVORY]
		var turn := -.056 + .07 * j
		_box(.436, 2.645 + j * .087, .05, .445, .081, .302, ink[j], "linen", turn)
		_box(.436, 2.645 + j * .087, .06, .43, .053, .293, CREAM, "enamel", turn)


func _kitchen() -> void:
	# Slatted front, emerald end panels, limestone worktop and a small brass foot rail.
	_slab(Vector3(0, .526, 0), Vector3(2.67, .943, .937), .065, PETROL, "plaster")
	_slab(Vector3(0, .103, 0), Vector3(2.682, .038, .94), .067, GOLD, "metal")
	_slab(Vector3(0, 1.03, 0), Vector3(2.71, .097, 1.014), .074, IVORY, "plaster")
	_box(0, .968, .461, 2.593, .023, .021, CREAM, "filament")
	for j in 32:
		_box((j - 15.5) * .077, .543, .477, .049, .756, .028, IVORY, "walnut")
	_wire(Vector3(-1.233, .213, .568), Vector3(1.233, .213, .568), .019, GOLD)
	for x in [-1.213, 1.213]:
		_wire(Vector3(x, .212, .465), Vector3(x, .212, .587), .02, BRONZE)
	# Deco espresso machine, dual spouts, drip tray and pressure dials.
	_slab(Vector3(-.564, 1.128, -.044), Vector3(.839, .095, .566), .069, PETROL)
	_slab(Vector3(-.564, 1.426, -.188), Vector3(.807, .542, .244), .051, PETROL)
	_slab(Vector3(-.564, 1.646, -.04), Vector3(.855, .239, .567), .066, PETROL)
	_slab(Vector3(-.564, 1.768, -.04), Vector3(.854, .027, .566), .066, GOLD, "metal")
	for i in 12:
		_box(-.86 + i * .055, 1.18, .117, .02, .013, .186, BRONZE, "metal")
	for x in [-.757, -.421]:
		_round(Vector3(x, 1.429, .129), .066, .121, .083, GOLD)
		_round(Vector3(x, 1.395, .129), .016, .047, .019, BRONZE)
		_wire(Vector3(x, 1.466, .169), Vector3(x + .083, 1.466, .363), .021, BLACK)
		_round(Vector3(x, 1.189, .129), .057, .122, .079, IVORY, "enamel")
		_round(Vector3(x, 1.31, .129), .067, .004, .066, Color("#8c5632"), "enamel")
		_wire(Vector3(x, 1.646, .233), Vector3(x, 1.646, .265), .079, GOLD, "metal", 16)
		_orb(Vector3(x, 1.646, .265), Vector3(.067, .067, .01), IVORY)
		_wire(Vector3(x, 1.646, .275), Vector3(x + .027, 1.68, .276), .005, BLACK)
	# Bean hopper and the counter's small menu stand.
	_round(Vector3(.025, 1.078, -.064), .109, .243, .1, BRONZE)
	_round(Vector3(.025, 1.321, -.064), .081, .218, .139, Color("#955b41"), "walnut")
	_round(Vector3(.025, 1.539, -.064), .138, .036, .13, GOLD)
	_box(.911, 1.225, .335, .287, .242, .034, PETROL)
	_frame(.911, 1.225, .356, .312, .258, .017, .018, GOLD)
	for j in 4:
		_box(.911, 1.161 + .041 * j, .36, .132 if j == 3 else .197, .009, .008, CREAM)


func _reading_window() -> void:
	# Brackets for the floating tea shelves and hanging menu.
	for x in [-9.476, -7.306]:
		_wire(Vector3(x, 1.793, -6.392), Vector3(x, 2.706, -6.392), .022, GOLD)
		for h in [1.83, 2.384]:
			_box(x, h, -6.646, .043, .071, .717, BRONZE, "metal")
	_wire(Vector3(-7.44, 3.24, -6.565), Vector3(-7.44, 5.156, -6.565), .014, GOLD)
	_box(-7.44, 5.158, -6.763, .047, .043, .462, BRONZE, "metal")
	# Library day bed: individual cushions, curved plinth and rolled bolsters. Leave the cat a clear spot.
	_slab(Vector3(-9.45, .225, -2.2), Vector3(.853, .359, 5.594), .084, IVORY, "walnut")
	_slab(Vector3(-9.45, .071, -2.2), Vector3(.865, .048, 5.598), .087, GOLD, "metal")
	for j in 8:
		var z := -4.65 + j * .7
		_slab(Vector3(-9.451, .493, z), Vector3(.864, .191, .691), .062, Color("#d98943"), "linen")
		_slab(Vector3(-9.451, .466, z), Vector3(.868, .014, .697), .063, CREAM, "linen")
		_slab(Vector3(-9.806, .784, z), Vector3(.167, .62, .684), .066, Color("#ce743c"), "linen")
		for y in [.733, .93]:
			_orb(Vector3(-9.723, y, z), Vector3(.014, .023, .023), Color("#845330"), "linen", 0)
	for z in [-4.793, -3.892, -.017, .381]:
		var tone := PETROL if z < -4 or z > .1 else IVORY
		_orb(Vector3(-9.546, .838, z), Vector3(.194, .294, .254), tone, "wool", 2)
		_orb(Vector3(-9.357, .838, z), Vector3(.013, .024, .024), GOLD, "linen", 0)
	# A little tray with a coffee and magazines.
	_round(Vector3(-8.96, .016, .884), .258, .048, .226, BRONZE, "metal", 24)
	_round(Vector3(-8.96, .064, .884), .039, .493, .028, GOLD)
	_round(Vector3(-8.96, .554, .884), .371, .063, .371, IVORY, "walnut", 32)
	_round(Vector3(-8.96, .612, .884), .379, .017, .379, GOLD, "metal", 32)
	_box(-8.922, .655, .812, .307, .049, .216, CREAM, "linen", -.38)
	_box(-8.922, .685, .812, .313, .012, .219, PETROL, "linen", -.38)
	_round(Vector3(-8.9, .628, 1.09), .076, .126, .079, IVORY, "enamel")
	_round(Vector3(-8.9, .754, 1.09), .07, .003, .069, Color("#9d623a"), "enamel")


func _club() -> void:
	# Low curved club chairs around a fluted coffee table. Keep the original seats, cups and rug centre.
	for i in 3:
		var x := 11.2 + i * 1.55
		var z := 7.6 if i == 1 else 6.6
		k.xform = Transform3D(Basis(Vector3.UP, -1.23 + i * 1.23), Vector3(x, 0, z))
		var ink: Color = [Color("#e89657"), Color("#4a968c"), Color("#e89657")][i]
		_round(Vector3.UP * .028, .393, .123, .341, BRONZE, "metal", 32)
		_round(Vector3.UP * .148, .421, .155, .527, IVORY, "walnut", 36)
		_round(Vector3.UP * .301, .533, .027, .532, GOLD, "metal", 36)
		_round(Vector3.UP * .325, .532, .152, .505, ink, "wool", 36)
		_orb(Vector3.UP * .467, Vector3(.482, .083, .472), ink.lightened(.071), "wool", 2)
		for j in 17:
			var a := .035 + j * PI / 16
			var h := .357 + .225 * sin(a)
			var p := _ray(a) * .478 + Vector3.UP * .361
			_round(p, .094, h, .095, ink, "wool", 10)
			_orb(p + Vector3.UP * h, Vector3.ONE * .095, ink, "wool")
		_orb(Vector3(0, .675, .239), Vector3(.227, .184, .139), CREAM, "linen", 2)
	k.xform = Transform3D.IDENTITY
	_round(Vector3(12.75, .022, 6.5), .286, .381, .291, CREAM, "walnut", 24)
	_round(Vector3(12.75, .396, 6.5), .484, .054, .484, GOLD, "metal", 36)
	_round(Vector3(12.75, .44, 6.5), .473, .011, .473, IVORY, "oak", 36)
	for j in 16:
		var p := Vector3(12.75, .068, 6.5) + _ray(j * TAU / 16.0) * .287
		_round(p, .014, .309, .011, GOLD, "metal", 6)
	_round(Vector3(12.75, .45, 6.693), .087, .044, .048, GOLD)
	_orb(Vector3(12.75, .586, 6.693), Vector3(.101, .115, .101), IVORY, "opal", 2)
	# Pleated shade, two spun brass collars and a marble foot on each working lamp.
	for p in [Vector3(-8.6, 0, 5.6), Vector3(9, 0, -2.6), Vector3(9, 0, 5.4)]:
		_round(p + Vector3.UP * .064, .25, .062, .187, IVORY, "plaster", 20)
		_round(p + Vector3.UP * .126, .101, .041, .08, GOLD)
		_round(p + Vector3.UP * .164, .032, 1.919, .026, GOLD)
		_round(p + Vector3.UP * 2.036, .366, .021, .362, GOLD, "metal", 32)
		_round(p + Vector3.UP * 2.438, .235, .022, .223, GOLD, "metal", 32)
		for j in 18:
			var v := _ray(j * TAU / 18.0)
			_wire(p + v * .365 + Vector3.UP * 2.049, p + v * .234 + Vector3.UP * 2.447, .005, GOLD, "metal", 4)


func _court() -> void:
	# Stitched tape on the net, backlit rails and a slim safety screen clear of the padel scoreboard.
	for x in [11.881, 14.919]:
		_box(x, .059, 1.4, .045, .085, 6.03, BLACK, "metal")
		_box(x, .117, 1.4, .032, .019, 6.015, IVORY, "status")
		_box(x, 1.271, 1.4, .044, .052, 6.032, PETROL, "metal")
		for j in 6:
			var z := -1.6 + j * 1.2
			_box(x, .679, z, .049, 1.262, .049, BLACK, "metal")
			_box(x, 1.292, z, .062, .037, .064, GOLD, "metal")
		for j in 20:
			_box(x, .997, -.913 + j * .241, .009, .556, .009, BRONZE, "metal")
		for j in 3:
			_box(x, .944 + j * .11, 1.4, .009, .008, 4.819, BRONZE, "metal")
	for z in [-1.606, 4.406]:
		_box(13.4, .077, z, 3.076, .097, .041, BLACK, "metal")
		_box(13.4, .121, z, 3.061, .024, .046, IVORY, "status")
		_box(13.4, 1.274, z, 3.076, .042, .041, BLACK, "metal")
		for x in [12.89, 13.91]:
			_box(x, .687, z, .04, 1.248, .043, BLACK, "metal")
	_box(13.4, .38, 1.4, 2.914, .034, .025, IVORY, "linen")
	_box(13.4, 2.994, -1.94, 2.948, .051, .083, GOLD, "metal")
	_box(13.4, 1.421, -1.939, 2.921, .028, .071, IVORY, "status")
