extends Node3D
## Local dressing for default:skyline. The original layout handles routes, signs, turns and shop purchases.
## Keep Studio's imported materials untouched so a later room can still show its original art.
const CITY := preload("res://app/office/skyline_city.gdshader")
const REPLACED := [
	"outside", "wall_back", "wall_left", "window_glass", "window_frame", "curtain_rod",
	"baseboard_back", "wainscot_back", "wall_rail_back", "curtain_1", "curtain_2",
	"wall_art_1", "wall_art_2", "hanging_picture_frame_01_1", "hanging_picture_frame_02_1",
	"logo_light_strip", "rug_1", "rug_2",
	"potted_plant_01_1", "potted_plant_01_2", "potted_plant_01_4", "potted_plant_01_5",
	"potted_plant_01_6", "potted_plant_02_1", "potted_plant_02_2", "potted_plant_02_4",
	"potted_plant_02_3", "potted_plant_02_6", "potted_plant_02_8",
	"wooden_bookshelf_worn_1", "wooden_bookshelf_worn_2", "wicker_basket_01_1", "wicker_basket_01_2",
	"bean_bag_1", "bean_bag_2", "bean_bag_3", "lounge_table_table",
	"coffee_bar_machine", "coffee_bar_counter", "reading_nook_pillows", "reading_nook_bench"
]

var _office: Office
var _shade: MultiMesh
var _city: ShaderMaterial
var _glasses: MeshInstance3D
var _rover: MeshInstance3D
var _duck: MeshInstance3D
var _route_clock := -.98
var _clock := 0.0


func prepare(office: Office) -> void:
	name = "Skyline"
	_office = office
	# Enter between the low towers on the cutaway side. Keep the name and desks in view throughout.
	office.camera_rig.intro_distance = 65.0
	office.camera_rig.intro_yaw = .448
	set_process(false)
	var floor_root := office.floors_root.get_node_or_null("floor_ground") as Node3D
	if floor_root and floor_root.has_node("Downtown"):
		_ground(floor_root)
	var upper := office.floors_root.get_node_or_null("floor_upper") as Node3D
	if upper and upper.has_node("Downtown"):
		_mezzanine(upper)
	if office.layout.has("environment"):
		office.layout = office.layout.duplicate(true)
		_light_recipe(office.layout)
		if upper:
			for preset: Dictionary in office.layout["cameras"]:
				if preset["id"] == "default":
					preset["position"] = [11.81, 28.91, 45.23]
					preset["target"] = [2.44, 3.36, 1.62]


func start(evening: EveningCycle, dressing: OfficeDressing) -> void:
	# At this camera distance a single close cascade resolves the thin bronze window bars.
	evening.sun.directional_shadow_max_distance = 76.0
	evening.sun.shadow_blur = 1.26
	evening.sun.shadow_normal_bias = .63
	evening.env.volumetric_fog_length = 21.0
	evening.sun.light_specular = .26
	if _city:
		evening.changed.connect(_set_time)
		_set_time(evening.m)
	var sign_root: Node3D = dressing.signs.get("logo")
	if sign_root:
		for child in sign_root.get_children():
			if child is MeshInstance3D:
				var face := child.material_override as StandardMaterial3D
				if face:
					face.albedo_color = Color("#193936")
					face.roughness = .44
					face.metallic = .09
		if _office.floors_root.has_node("floor_upper"):
			_mezzanine_sign(sign_root)


## The overhang can hide the back sign in a two-floor view. Repeat it on the balcony rail.
func _mezzanine_sign(sign_root: Node3D) -> void:
	var board := _office.floors_root.find_child("logo_board", true, false) as MeshInstance3D
	if not board:
		return
	var plaque := sign_root.duplicate(0) as Node3D
	plaque.name = "BalconyName"
	var trim := board.duplicate(0) as MeshInstance3D
	trim.name = "Trim"
	trim.transform = sign_root.global_transform.affine_inverse() * board.global_transform
	plaque.add_child(trim)
	plaque.position = Vector3(-1.6, 5.864, -2.221)
	plaque.scale = Vector3.ONE * .642
	_office.floors_root.get_node("floor_upper").add_child(plaque)


func _light_recipe(layout: Dictionary) -> void:
	var env: Dictionary = layout["environment"]
	env["background"]["day"] = ["#89c5e5", "#fbddbf", "#ffcb8c"]
	env["background"]["evening"] = ["#13294c", "#302a55", "#615067"]
	env["bloom"]["day"] = [.36, .48, 1.35]
	env["bloom"]["evening"] = [.58, .55, .91]
	env["renderer"]["exposure"] = 1.10
	env["hdri"]["intensity"] = .54
	env["hdri"]["evening_scale"]["live"] = .46
	env["grade"]["tint"] = [1.005, 1, .99]
	for light: Dictionary in layout["lights"]:
		match light["id"]:
			"sun":
				light["position"] = [-18, 12, -6.9]
				light["day"] = {"colour": "#ffddae", "intensity": 5.46}
				light["evening_live"] = {"colour": "#9dbaff", "intensity": 1.43}
			"window_fill":
				light["position"] = [9, 9, 18]
				light["day"] = {"colour": "#fff0e8", "intensity": 1.06}
				light["evening_live"] = {"colour": "#fbbe90", "intensity": .47}
			"sky":
				light["day"] = {"colour": "#cce2ff", "ground_colour": "#b5754c", "intensity": .61}
				light["evening_live"] = {"colour": "#a3c1ff", "ground_colour": "#a07568", "intensity": .41}


func _mezzanine(upper: Node3D) -> void:
	var city_mesh := upper.get_node("Downtown") as MeshInstance3D
	if _city:
		city_mesh.visible = false
	else:
		_city = ShaderMaterial.new()
		_city.shader = CITY
		city_mesh.material_override = _city
	for part in ["mezzanine_wall_back", "mezzanine_wall_left", "Occluders"]:
		var old := upper.find_child(part, true, false) as Node3D
		if old:
			old.visible = false
	for part in ["stairs_handrails", "stairs_posts"]:
		_tint(upper, part, Color("#e2af62"), .64)
	_tint(upper, "mezzanine_railing", Color("#d49d4f"), .63, 1)
	_tint(upper, "mezzanine_partitions", Color("#825838"))
	_tint(upper, "terrace_deck", Color("#285454"))
	for i in 3:
		_tint(upper, "focus_%d_carpet" % (i + 1), Color("#296869") if i % 2 == 0 else Color("#9c4836"))


func _ground(floor_root: Node3D) -> void:
	# The original baked occluder assumes solid walls. Here the windows wrap around both sides.
	for blocker in floor_root.find_children("*", "OccluderInstance3D", true, false):
		blocker.visible = false
	for part in REPLACED:
		var old := floor_root.find_child(part, true, false) as Node3D
		if old:
			old.visible = false
	var city_mesh := floor_root.get_node("Downtown") as MeshInstance3D
	_city = ShaderMaterial.new()
	_city.shader = CITY
	city_mesh.material_override = _city
	_tint(floor_root, "logo_board", Color("#98612e"), .44)
	_tint(floor_root, "clock_frame", Color("#d39144"), .46)
	_tint(floor_root, "shop_booth_curtains", Color("#225653"))
	_tint(floor_root, "shop_booth_base", Color("#374444"))
	_tint(floor_root, "shop_booth_sign_box", Color("#142321"))
	_tint(floor_root, "whiteboard_frame", Color("#ca934c"), .63)
	_tint(floor_root, "floor", Color("#ffeed9"), 0, 1)
	_furniture(floor_root)
	_fixture(floor_root, "kitchen/coffee_bar", "Kitchen")
	for id in ["bookshelf_1", "bookshelf_2"]:
		_fixture(floor_root, "decor/" + id, "Bookcase")
	_tint(floor_root, "rug_round_rug", Color("#c4b597"))
	_tint(floor_root, "padel_turf", Color("#77e9df"))
	_practicals(floor_root)
	_actor_shadows(floor_root)
	_glasses = floor_root.get_node("Spectacles")
	_rover = floor_root.get_node("Courier")
	_duck = floor_root.get_node("Executive")
	_duck.reparent(_rover, false)
	_process(0)
	set_process(true)


func _tint(floor_root: Node3D, part: String, ink: Color, metallic := 0.0, surface := 0) -> void:
	var piece := floor_root.find_child(part, true, false) as MeshInstance3D
	if piece == null or not piece.mesh or piece.mesh.get_surface_count() <= surface:
		return
	var mat := piece.get_active_material(surface) as BaseMaterial3D
	if mat:
		var finish := mat.duplicate() as BaseMaterial3D
		finish.albedo_color = ink
		finish.metallic = metallic
		if part == "floor":
			finish.metallic_specular = .18
			finish.normal_scale = .7
		piece.set_surface_override_material(surface, finish)


func _set_time(m: float) -> void:
	_city.set_shader_parameter("evening", m)


## The upgrades replace a desk or a chair by hiding its original node. Nest the new art under that
## exact node so upgrades, monitor swaps, keyboard swaps and returning an item keep working.
func _furniture(floor_root: Node3D) -> void:
	var desk_mesh := floor_root.get_node("Workstation") as MeshInstance3D
	var chair_mesh := floor_root.get_node("TaskChair") as MeshInstance3D
	var lamp_finish: Array[StandardMaterial3D] = []
	var shade := (desk_mesh.mesh as ArrayMesh).surface_find_by_name("jade")
	for tint: Color in [Color("#25776a"), Color("#cc813c"), Color("#547577"), Color("#1f534d")]:
		var paint := desk_mesh.get_active_material(shade).duplicate() as StandardMaterial3D
		paint.albedo_color = tint
		lamp_finish.append(paint)
	for old in floor_root.find_children("desk_lamp_arm_01_*", "Node3D", true, false):
		old.visible = false
	for i in 16:
		var sid := "desk_%02d" % i
		var desk := floor_root.find_child(sid, true, false) as Node3D
		var chair := floor_root.find_child("chair_%02d" % i, true, false) as Node3D
		if not desk or not chair:
			continue
		for suffix in ["legs", "top", "pedestal"]:
			var old := desk.get_node_or_null(sid + "_" + suffix) as Node3D
			if old:
				old.visible = false
		var table := _instance(desk_mesh, desk)
		table.set_surface_override_material(shade, lamp_finish[(i * 3 + i / 4) % 4])
		_tint(desk, sid + "_monitor", Color("#737e80") if i % 3 == 0 else Color("#d0c5b0"), .68)
		_tint(desk, sid + "_mat", Color("#2c4542") if i % 3 else Color("#65412d"))
		for piece in chair.get_children():
			if piece is MeshInstance3D:
				piece.visible = false
		_instance(chair_mesh, chair)
		var lamp := floor_root.get_node_or_null("Lights/desk_lamp_%02d" % i) as OmniLight3D
		if lamp:
			lamp.reparent(table, false)
		elif RenderingServer.get_current_rendering_method() == "forward_plus":
			lamp = _light(table, "TaskLight")
		if lamp:
			_aim(lamp, Vector3(.77, 1.104, .263), 1.72, .014, .51)


func _fixture(floor_root: Node3D, path: String, art: String) -> void:
	var anchor := floor_root.get_node_or_null("Shell/floor1/" + path) as Node3D
	if anchor:
		_instance(floor_root.get_node(art), anchor)
		# Let the little plant disappear with the left bookcase when the team earns an aquarium.
		if anchor.name == "bookshelf_1":
			var pot := floor_root.get_node_or_null("Props/potted_plant_04_1") as Node3D
			if pot:
				pot.reparent(anchor)


func _instance(source: MeshInstance3D, parent: Node3D) -> MeshInstance3D:
	var prop := MeshInstance3D.new()
	prop.name = source.name
	prop.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	prop.mesh = source.mesh
	parent.add_child(prop)
	return prop


func _practicals(floor_root: Node3D) -> void:
	for x in [-5.35, 2.16, 7.34]:
		var lamp := _light(floor_root, "Sconce")
		_aim(lamp, Vector3(x, 3.45, -6.54), 2.14, .14, 1.35)
	if RenderingServer.get_current_rendering_method() == "forward_plus":
		_aim(_light(floor_root, "ReadingLight"), Vector3(-9.105, 1.237, .23), 2.137, .05, .88)
		_aim(_light(floor_root, "SideLight"), Vector3(12.74, .78, 6.77), 1.779, .025, .77)
		_aim(_light(floor_root, "CabinetLight"), Vector3(-1.66, 2.31, -6.16), 2.763, .09, 1.576)
	for x in [-8.5, 9.22]:
		var lamp := _light(floor_root, "Pendants")
		_aim(lamp, Vector3(x, 3.465, -6.32), 3.41, .38, 2.16)


func _light(parent: Node3D, title: String) -> OmniLight3D:
	var lamp := OmniLight3D.new()
	lamp.name = title
	lamp.light_bake_mode = Light3D.BAKE_DISABLED
	lamp.shadow_enabled = false
	parent.add_child(lamp)
	lamp.add_to_group("office_lamps")
	return lamp


func _aim(lamp: OmniLight3D, at: Vector3, radius: float, day: float, evening: float) -> void:
	lamp.position = at
	lamp.light_color = Color("#ffb356")
	lamp.light_specular = .17
	lamp.omni_range = radius
	lamp.omni_attenuation = 1.68
	lamp.set_meta("day_energy", day)
	lamp.set_meta("evening_energy", evening)


## Keep the expressions clear of the keyboard, especially for the short bronze robot. The model's
## measured hat and neck anchors remain in its own frame. Pills and speech use the new height.
func dress(actor: OfficeCharacter) -> void:
	if actor.pack_dir != "res://packs/default" or not actor.skeleton:
		return
	var bot := String(actor.def.get("id", ""))
	if bot not in ["bot-blue", "bot-gold", "bot-mint", "bot-coral", "bot-violet", "bot-sky"]:
		return
	var rise := 1.24 if bot == "bot-gold" else (1.18 if bot in ["bot-mint", "bot-coral"] else 1.13)
	actor.scale = Vector3(1.08, rise, 1.08)
	actor.def = actor.def.duplicate()
	actor.def["height_m"] = actor.head_top() * rise
	for mesh: MeshInstance3D in actor.model.find_children("*", "MeshInstance3D", true, false):
		if mesh.mesh == null:
			continue
		for surface in mesh.mesh.get_surface_count():
			# Character.setup already made these materials unique to this actor.
			var coat := mesh.get_active_material(surface) as StandardMaterial3D
			if coat == null:
				continue
			match coat.resource_name:
				"body", "gold":
					coat.roughness = .34 if bot != "bot-gold" else .29
					# Keep each precompiled shader variant (only the painted shell has clearcoat).
					coat.clearcoat = .54
					coat.clearcoat_roughness = .22
					coat.rim = .27
				"steel":
					coat.albedo_color = Color("#e8c498")
					coat.metallic = .76
					coat.roughness = .265
	if bot not in ["bot-gold", "bot-mint"] or not actor.face_mesh or not _glasses:
		return
	# A face is already attached to the animated body bone. Mount frames in its local space.
	var glasses := _instance(_glasses, actor.face_mesh)
	glasses.name = "ReadingGlasses"
	glasses.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var bounds := actor.face_mesh.get_aabb()
	var centre := bounds.get_center()
	centre.y += bounds.size.y * .103
	centre.z = bounds.end.z + .017
	glasses.position = centre
	glasses.scale *= bounds.size.x / .422


## The night shift's smallest manager. A slow patrol on the strip in front of the desks. The
## passenger bobs independently, turns at each end and pauses before setting off the other way.
func _process(delta: float) -> void:
	_clock += delta
	_route_clock += delta * .172
	var f := sin(_route_clock)
	var speed := cos(_route_clock)
	_rover.position = Vector3(.33 + 6.99 * f, .001, 8.857 + speed * .108)
	_rover.rotation.y = .81 * tanh(speed * 3.4)
	_duck.rotation.y = .36 * sin(_clock * .951) - _rover.rotation.y * .34
	_duck.position.y = .005 * sin(_clock * 4.1)
	_ground_team()


## One translucent draw for the whole team and their pets, including graphics modes without SSAO.
func _actor_shadows(floor_root: Node3D) -> void:
	var gradient := Gradient.new()
	var dark := Color(.096, .05, .037, .574)
	gradient.colors = PackedColorArray([dark, Color(dark, .35), Color(dark, .065), Color(dark, 0)])
	gradient.offsets = PackedFloat32Array([0, .371, .773, 1])
	var shade_map := GradientTexture2D.new()
	shade_map.fill = GradientTexture2D.FILL_RADIAL
	shade_map.fill_from = Vector2(.5, .5)
	shade_map.fill_to = Vector2(.5, 0)
	shade_map.gradient = gradient
	var material := StandardMaterial3D.new()
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_texture = shade_map
	material.render_priority = -10
	var plane := PlaneMesh.new()
	plane.size = Vector2(.879, .734)
	plane.material = material
	_shade = MultiMesh.new()
	_shade.transform_format = MultiMesh.TRANSFORM_3D
	_shade.mesh = plane
	var contacts := MultiMeshInstance3D.new()
	contacts.name = "TeamShadows"
	contacts.multimesh = _shade
	contacts.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	contacts.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	floor_root.add_child(contacts)


func _ground_team() -> void:
	var total := _office.characters.size() + _office.pets.size()
	if total > _shade.instance_count:
		_shade.instance_count = maxi(20, total * 2)
	var n := 0
	for id: String in _office.characters:
		var c: OfficeCharacter = _office.characters[id]
		if not is_instance_valid(c) or not c.visible or c.dropping():
			continue
		var at := c.model.global_position if c.model else c.global_position
		at.y = c.global_position.y + .039
		_shade.set_instance_transform(n, Transform3D(c.global_basis, at))
		n += 1
	for id: String in _office.pets:
		var pet: Node3D = _office.pets[id]
		if not is_instance_valid(pet) or not pet.visible:
			continue
		var at := pet.global_position
		at.y += .039
		_shade.set_instance_transform(n, Transform3D(pet.global_basis.scaled(Vector3.ONE * .76), at))
		n += 1
	_shade.visible_instance_count = n
