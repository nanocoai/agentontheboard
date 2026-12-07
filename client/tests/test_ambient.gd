extends Node
## Checks that the room breathes (app/office/office_ambient.gd) on the default pack's floors: it finds the clock's
## hands, the cat, the curtains, the plants, the sixteen desk screens, the string lights and the speaker's lights;
## each desk screen pulses on its own beat; the cat's tail keeps its quarter turn while it swings; a plant sways round
## its base (a hanging one round its top); the clock shows the time. And what the whiteboard says (the feed's team).
## A scene, not a --script run: OfficeAmbient uses the app's autoloads (Feed), which a --script run compiles without.
## After an import:
##   Godot --headless --path client res://tests/test_ambient.tscn

var _failed := 0


func _ready() -> void:
	var floors := Node3D.new()
	add_child(floors)
	for path in ["res://packs/default/office/ground.tscn", "res://packs/default/office/upper.tscn"]:
		floors.add_child((load(path) as PackedScene).instantiate())
	# floors that load whole: no empty meshes (the check that loads a floor again finds none in the pack's own)
	_check(Office.empty_meshes(floors) == 0, "the default floors have no empty meshes (got %d)" % Office.empty_meshes(floors))
	var probe := Node3D.new()
	var full := MeshInstance3D.new()
	full.mesh = BoxMesh.new()
	probe.add_child(full)
	var none := MeshInstance3D.new()
	none.mesh = ArrayMesh.new()   # no surfaces at all
	probe.add_child(none)
	_check(Office.empty_meshes(probe) == 1, "a mesh with no surfaces is found (got %d)" % Office.empty_meshes(probe))
	var arr := ArrayMesh.new()
	arr.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, BoxMesh.new().get_mesh_arrays())
	var lost := MeshInstance3D.new()
	lost.mesh = arr
	probe.add_child(lost)
	RenderingServer.mesh_clear(arr.get_rid())   # what the double load leaves: the resource has a surface, the renderer none
	_check(Office.empty_meshes(probe) == 2 or DisplayServer.get_name() == "headless",
		"a mesh the renderer has no surfaces for is found (got %d)" % Office.empty_meshes(probe))
	probe.free()
	var was := {}   # the glows' own colours, before the moving light takes them over
	for nm in ["terrace_string_lights", "smart_speaker_leds"]:
		var mi := floors.find_child(nm, true, false) as MeshInstance3D
		if mi and mi.get_active_material(0) is BaseMaterial3D:
			was[nm] = (mi.get_active_material(0) as BaseMaterial3D).emission
	_check(was.size() == 2, "the floors have the string lights and the speaker's lights")
	var amb := OfficeAmbient.new()
	add_child(amb)
	amb.setup(floors, null)
	_check(amb._hours.size() == 1 and amb._minutes.size() == 1, "one hour hand and one minute hand")
	_check(amb._bodies.size() == 1 and amb._tails.size() == 1, "the cat's body and tail")
	_check(amb._curtains.size() == 2, "two curtains (got %d)" % amb._curtains.size())
	_check(amb._plants.size() >= 15, "the plants (got %d)" % amb._plants.size())
	var names := amb._plants.map(func(p: Array) -> String: return String((p[0] as Node).name))
	_check(names.has("credenza_plant_leaves") and not names.has("credenza_plant_pot"), "leaves sway, pots do not")
	_check(amb._screens.size() == 16, "sixteen desk screens (got %d)" % amb._screens.size())
	var own := {}
	for sc: Array in amb._screens:
		own[sc[0]] = true
	_check(own.size() == 16, "each desk screen has a material of its own (got %d)" % own.size())
	var glows := 0
	for nm in ["terrace_string_lights", "smart_speaker_leds"]:
		var mi := floors.find_child(nm, true, false) as MeshInstance3D
		var sm := mi.get_active_material(0) as ShaderMaterial if mi else null
		_check(sm != null and sm.shader == OfficeAmbient.GLOW_SHADER, "%s glows with the moving light" % nm)
		if sm:
			glows += 1
			_check((sm.get_shader_parameter("emission") as Color).is_equal_approx(was.get(nm, Color.BLACK)),
				"%s keeps its own colour" % nm)
	# the plants sway apart (each its own phase); the checks below take one phase, so no plant is caught at rest
	var phases := {}
	for p: Array in amb._plants:
		phases[snappedf(float(p[4]), 0.0001)] = true
		p[4] = 0.5   # sin(1.3 x 3 + 0.5) is about -0.95: every plant well away from its rest
	_check(phases.size() > 1, "the plants sway apart (%d phases)" % phases.size())
	# the tail: a quarter turn on x (three.js's XYZ order) whatever its swing
	var tail: Node3D = amb._tails[0][0]
	amb._process(3.0)
	var e := tail.basis.get_euler(EULER_ORDER_XYZ)
	_check(absf(e.x - PI / 2.0) < 1e-3 and absf(e.y) < 1e-3 and absf(e.z - 0.15 * sin(3.0 * 0.5)) < 1e-3,
		"the tail swings on its own z (got %s)" % e)
	var body: Node3D = amb._bodies[0]
	var b := 1.0 + 0.035 * sin(3.0 * 1.6)
	_check(body.scale.is_equal_approx(Vector3(b, 0.6 * b, 1.25)), "the cat breathes (got %s)" % body.scale)
	# the screens: base x (1 + 0.16 sin(2t + 1.3 i)), so desks 0 and 1 differ
	var e0 := float((amb._screens[0][0] as BaseMaterial3D).emission_energy_multiplier)
	var want0 := float(amb._screens[0][1]) * (1.0 + 0.16 * sin(6.0 + 1.3 * float(amb._screens[0][3])))
	_check(absf(e0 - want0) < 1e-3, "a screen's energy follows its beat (got %.3f, want %.3f)" % [e0, want0])
	var energies := {}
	for sc: Array in amb._screens:
		energies[snappedf((sc[0] as BaseMaterial3D).emission_energy_multiplier, 0.001)] = true
	_check(energies.size() > 8, "the desk screens pulse apart (%d energies)" % energies.size())
	# the plants: the pivot stays put while the rest moves (a standing plant's base, a hanging plant's top)
	var moved := 0
	var still := 0
	for p: Array in amb._plants:
		var node: Node3D = p[0]
		var rest: Transform3D = p[1]
		var piv: Vector3 = p[2]
		if (node.transform * piv).distance_to(rest * piv) < 1e-4:
			still += 1
		var box := (node as MeshInstance3D).get_aabb()
		var far := Vector3(box.get_center().x + box.size.x * 0.5, box.get_center().y, box.get_center().z)
		if (node.transform * far).distance_to(rest * far) > 1e-4:
			moved += 1
	_check(still == amb._plants.size(), "each plant keeps its pivot (%d of %d)" % [still, amb._plants.size()])
	_check(moved == amb._plants.size(), "and sways (%d of %d)" % [moved, amb._plants.size()])
	var hanging := amb._plants.filter(func(p: Array) -> bool: return String((p[0] as Node).name).contains("hanging"))
	_check(not hanging.is_empty() and hanging.all(func(p: Array) -> bool:
		return is_equal_approx((p[2] as Vector3).y, (p[0] as MeshInstance3D).get_aabb().end.y)), "a hanging plant sways from its top")
	# the whiteboard: the feed's team section
	_check(OfficeDressing.week_board(null) == {"loading": true}, "no team section yet: loading")
	var wk := OfficeDressing.week_board({"totals": {"approvals": 30, "merges": 19, "asks": 43},
		"office_level": {"n": 3, "name": "Open space"}, "daily": [{"messages": 10}, {"messages": 40}, {"messages": 20},
		{"messages": 0}, {"messages": 30}, {"messages": 40}, {"messages": 25}, {"messages": 5}]})
	_check(wk["approvals"] == 30 and wk["merges"] == 19 and wk["asks"] == 43, "the week's numbers")
	_check(wk["bars"] == [1.0, 0.5, 0.0, 0.75, 1.0, 0.625, 0.125], "the last seven days, against the busiest (got %s)" % [wk["bars"]])
	_check(wk["level"] == "LEVEL 3" and wk["level_name"] == "Open space", "the office's level for the sticky note")
	# the clock: the minute hand at -(minutes/60) of a turn
	var h := OfficeClock.hour(Feed.office(), Feed.now())
	var mz := float(amb._minutes[0].rotation.z)
	_check(absf(wrapf(mz + fmod(h, 1.0) * TAU, -PI, PI)) < 0.02, "the minute hand shows the time")
	floors.free()
	amb.free()
	if _failed > 0:
		printerr("ambient: %d checks failed" % _failed)
	else:
		print("ambient: all checks pass (%d glows)" % glows)
	get_tree().quit(1 if _failed else 0)


func _check(ok: bool, what: String) -> void:
	if not ok:
		_failed += 1
		printerr("FAIL " + what)
