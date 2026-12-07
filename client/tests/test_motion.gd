extends Node
## Checks the moving parts of pack items (ItemMotion; spec/docs/packs.md "Moving parts"): the waves, what a move
## changes on a node or a material, the values a material keeps as made while copies share it, the bounds, the moves
## it skips, and the default pack's moving items on their real models.
## A scene, not a --script run: ItemArt reads the packs through the app's autoloads.
## After an import:
##   Godot --headless --path client res://tests/test_motion.tscn

var checks := 0
var failed := 0


func _ready() -> void:
	ItemMotion.frozen = 0.0  # no frame runs during the checks; the clock stays put for the ones that read it
	_waves()
	_nodes()
	_materials()
	_skips_and_bounds()
	_default_pack()
	ItemMotion.frozen = -1.0
	print("test_motion: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed else 0)


## A compiled move's wave fields, as ItemMotion makes them, with these changed.
func _mv(d: Dictionary) -> Dictionary:
	var mv := {"base": 0.0, "amp": 1.0, "freq": 1.0, "phase": 0.0, "power": 1.0, "threshold": 0.0, "wave": "sine"}
	mv.merge(d, true)
	return mv


func _waves() -> void:
	_near(ItemMotion.wave_value(_mv({"base": 1.0, "amp": 0.5}), PI / 2), 1.5, "sine at a quarter turn: base + amp")
	_near(ItemMotion.wave_value(_mv({"phase": PI / 2}), 0.0), 1.0, "sine with a phase")
	_near(ItemMotion.wave_value(_mv({"wave": "half", "power": 3.0}), PI / 2), 1.0, "half: the top of the wave")
	_near(ItemMotion.wave_value(_mv({"wave": "half"}), -PI / 2), 0.0, "half: nothing below zero")
	_near(ItemMotion.wave_value(_mv({"wave": "half", "power": 2.0}), PI / 6), 0.25, "half: sin to the power")
	_near(ItemMotion.wave_value(_mv({"wave": "saw", "amp": 2.0}), PI), 1.0, "saw: halfway up at half a cycle")
	_near(ItemMotion.wave_value(_mv({"wave": "saw", "amp": 2.0}), TAU + PI / 2), 0.5, "saw: starts again after a cycle")
	var blink := _mv({"wave": "square", "base": 0.35, "amp": 0.65, "threshold": 0.5})
	_near(ItemMotion.wave_value(blink, PI / 2), 1.0, "square: on above the threshold")
	_near(ItemMotion.wave_value(blink, PI / 12), 0.35, "square: off under it")
	_near(ItemMotion.wave_value(_mv({"wave": "line", "base": 1.0, "freq": 0.5}), 4.0), 3.0, "line: base + freq t")
	_near(ItemMotion.wave_value(_mv({"wave": "line", "base": 1.0, "freq": 0.5, "phase": 9.0}), 4.0), 3.0, "line: no phase")
	# a placed move gives the same values as wave_value (the player keeps its own copy of the waves, for speed)
	var toy := _toy()
	var arm := toy.get_node("arm") as Node3D
	for d: Dictionary in [{"wave": "sine", "amp": 0.3, "phase": 0.4}, {"wave": "half", "amp": 0.4, "power": 3.0},
			{"wave": "saw", "amp": 0.6, "freq": 2.0}, {"wave": "square", "amp": 0.5, "threshold": 0.2},
			{"wave": "line", "freq": 0.05}]:
		var mv := _mv(d)
		mv.merge({"node": "arm", "prop": "position.z"}, true)
		var m := _play(toy, [mv])
		for t: float in [0.3, 1.1, 2.7]:
			m.apply(t)
			_near(arm.position.z, ItemMotion.wave_value(mv, t), "%s at %.1f s: as wave_value" % [d["wave"], t])
		m.free()
	toy.free()  # at once: the next check's model must get the name "toy"


## A small model: "toy" with an "arm" (0.1, 0.5, 0) holding a "lamp" mesh with its own glowing "wax" material.
func _toy() -> Node3D:
	var root := Node3D.new()
	root.name = "toy"
	var arm := Node3D.new()
	arm.name = "arm"
	arm.position = Vector3(0.1, 0.5, 0.0)
	root.add_child(arm)
	var lamp := MeshInstance3D.new()
	lamp.name = "lamp"
	var mesh := BoxMesh.new()
	var wax := StandardMaterial3D.new()
	wax.resource_name = "wax"
	wax.emission_enabled = true
	wax.emission = Color(1.0, 0.0, 0.0)
	wax.emission_energy_multiplier = 2.0
	wax.albedo_color = Color(0.2, 0.4, 0.8, 0.5)
	wax.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mesh.material = wax
	lamp.mesh = mesh
	arm.add_child(lamp)
	add_child(root)
	return root


func _wax(toy: Node3D) -> StandardMaterial3D:
	return (toy.find_child("lamp", true, false) as MeshInstance3D).mesh.surface_get_material(0) as StandardMaterial3D


func _play(toy: Node3D, moves: Array) -> ItemMotion:
	var m := ItemMotion.new()
	m.setup(toy, moves)
	return m


func _nodes() -> void:
	var toy := _toy()
	var arm := toy.get_node("arm") as Node3D
	var lamp := arm.get_node("lamp") as Node3D
	var m := ItemMotion.new()
	var ok := m.setup(toy, [
		{"node": "arm", "prop": "position.y", "wave": "sine", "amp": 0.1, "freq": 1.0},
		{"node": "arm", "prop": "rotation.z", "wave": "sine", "amp": 0.5, "freq": 1.0},
		{"node": "lamp", "prop": "scale", "wave": "sine", "base": 1.0, "amp": 0.5, "freq": 1.0},
		{"node": "toy", "prop": "rotation.y", "wave": "line", "freq": 1.0},
	])
	_eq(ok, true, "a model with the named nodes takes the moves")
	_eq(m.count(), 4, "four moves play")
	m.apply(PI / 2)
	_near(arm.position.y, 0.6, "position: from where the node rests (0.5), by amp")
	_near(arm.position.x, 0.1, "position: the other axes stay")
	_near(arm.rotation.z, 0.5, "rotation: base is the node's own turn when left out")
	_eq(arm.rotation_order, EULER_ORDER_XYZ, "rotation: turned in X, Y, Z order")
	_near(lamp.scale.x + lamp.scale.y + lamp.scale.z, 4.5, "scale: all three axes")
	_near(toy.rotation.y, PI / 2, "line: freq t, on the model itself")
	m.apply(10.0)
	_near(toy.rotation.y, fposmod(10.0, TAU), "a steady turn stays within one turn")
	var turned := Node3D.new()
	turned.name = "turned"
	turned.rotation_order = EULER_ORDER_YXZ
	turned.rotation = Vector3(0.3, 0.6, 0.0)
	toy.add_child(turned)
	var before := turned.quaternion
	var m2 := _play(toy, [{"node": "turned", "prop": "rotation.z", "wave": "sine", "amp": 0.0, "freq": 1.0}])
	_eq(turned.quaternion.is_equal_approx(before), true, "a node made in another order keeps its turn")
	m.free()
	m2.free()
	toy.queue_free()


func _materials() -> void:
	var toy := _toy()
	var wax := _wax(toy)
	var m := _play(toy, [{"material": "wax", "prop": "glow", "wave": "sine", "amp": 0.5, "freq": 1.0}])
	m.apply(PI / 2)
	_near(wax.emission_energy_multiplier, 3.0, "glow: a factor on the material's own strength (2 x 1.5)")
	_eq(wax.has_meta("motion_rest"), true, "the values as made are kept on the shared material")
	var copy := _play(toy, [{"material": "wax", "prop": "glow", "wave": "sine", "amp": 0.5, "freq": 1.0}])
	copy.apply(PI / 2)
	_near(wax.emission_energy_multiplier, 3.0, "a second copy reads the strength as made, not as the first one left it")
	m.apply(3 * PI / 2)
	_near(wax.emission_energy_multiplier, 1.0, "glow: down to half")
	# copies share the material: at a clock time one copy has set, another copy leaves it as it is
	wax.emission_energy_multiplier = 7.0
	copy.apply(3 * PI / 2)
	_near(wax.emission_energy_multiplier, 7.0, "a time already set: the material is not set again")
	copy.apply(PI)
	_near(wax.emission_energy_multiplier, 2.0, "a new time: it is")
	m.free()
	copy.free()
	toy.queue_free()

	toy = _toy()
	wax = _wax(toy)
	m = _play(toy, [{"material": "wax", "prop": "hue", "wave": "line", "freq": 0.25}])
	m.apply(1.0)
	_near(wax.emission.h, 0.25, "hue: from the emission's own hue (red, 0), a quarter turn a second")
	_near(wax.emission.s + wax.emission.v, 2.0, "hue: saturation and brightness stay")
	m.apply(5.0)
	_near(wax.emission.h, 0.25, "hue: goes round")
	m.free()
	toy.queue_free()

	toy = _toy()
	wax = _wax(toy)
	var own := wax.albedo_color.h
	m = _play(toy, [{"material": "wax", "prop": "colour_hue", "wave": "line", "freq": 0.1}])
	m.apply(1.0)
	_near(wax.albedo_color.h, fposmod(own + 0.1, 1.0), "colour_hue: the base colour's hue")
	_near(wax.albedo_color.a, 0.5, "colour_hue: the opacity stays")
	m.free()
	toy.queue_free()

	toy = _toy()
	wax = _wax(toy)
	var made := wax.albedo_color
	m = _play(toy, [{"material": "wax", "prop": "brightness", "wave": "sine", "amp": 1.0, "freq": 1.0}])
	m.apply(PI / 2)
	var lin := made.srgb_to_linear()
	var want := Color(lin.r * 2.0, lin.g * 2.0, lin.b * 2.0).linear_to_srgb()
	_near(wax.albedo_color.b, want.b, "brightness: twice as bright, in linear light")
	_near(wax.albedo_color.a, 0.5, "brightness: the opacity stays")
	m.free()
	toy.queue_free()

	toy = _toy()
	wax = _wax(toy)
	m = _play(toy, [{"material": "wax", "prop": "alpha", "wave": "sine", "amp": -0.5, "freq": 1.0}])
	m.apply(PI / 2)
	_near(wax.albedo_color.a, 0.25, "alpha: a factor on the opacity as made (0.5 x 0.5)")
	_near(wax.albedo_color.r, 0.2, "alpha: the colour stays")
	m.free()
	toy.queue_free()


func _skips_and_bounds() -> void:
	var toy := _toy()
	var arm := toy.get_node("arm") as Node3D
	var lamp := arm.get_node("lamp") as Node3D
	var wax := _wax(toy)
	var m := ItemMotion.new()
	var ok := m.setup(toy, [
		{"node": "nope", "prop": "rotation.y", "wave": "line", "freq": 1.0},
		{"material": "nope", "prop": "glow", "wave": "sine", "freq": 1.0},
		{"node": "arm", "prop": "glow", "wave": "sine", "freq": 1.0},
		{"material": "wax", "prop": "rotation.y", "wave": "sine", "freq": 1.0},
		{"node": "arm", "prop": "rotation.y", "wave": "bounce", "freq": 1.0},
		{"node": "arm", "material": "wax", "prop": "glow", "wave": "sine", "freq": 1.0},
		{"prop": "glow", "wave": "sine", "freq": 1.0},
		"not a move",
	])
	_eq(ok, false, "no move fits the model: nothing plays")
	_eq(m.count(), 0, "a missing node or material, a wrong value, an unknown wave, both or neither: skipped")
	m.free()
	_eq(ItemMotion.attach(toy, "nopack:toy") == null, true, "an item that is not in a pack: no player")
	_eq(toy.get_node_or_null("Motion") == null, true, "and nothing added to the model")

	m = _play(toy, [
		{"node": "arm", "prop": "position.x", "wave": "sine", "amp": 5.0, "freq": 1.0},
		{"node": "lamp", "prop": "scale", "wave": "sine", "base": 1.0, "amp": 10.0, "freq": 1.0},
		{"material": "wax", "prop": "glow", "wave": "sine", "base": 1.0, "amp": 20.0, "freq": 1.0},
		{"material": "wax", "prop": "alpha", "wave": "sine", "base": 1.0, "amp": 5.0, "freq": 1.0},
	])
	m.apply(PI / 2)
	_near(arm.position.x, 1.1, "a node goes at most 1 m from where it rests")
	_near(lamp.scale.x, 4.0, "scale up to 4")
	_near(wax.emission_energy_multiplier, 16.0, "glow up to 8 times as made")
	_near(wax.albedo_color.a, 0.5, "alpha up to as made")
	m.apply(3 * PI / 2)
	_near(arm.position.x, -0.9, "and at most 1 m the other way")
	_near(lamp.scale.x, 0.001, "scale at least 0.001")
	_near(wax.emission_energy_multiplier, 0.0, "glow at least 0")
	_near(wax.albedo_color.a, 0.0, "alpha at least 0")
	m.free()

	var many := []
	for i in 70:
		many.append({"node": "arm", "prop": "rotation.x", "wave": "sine", "freq": 1.0})
	m = _play(toy, many)
	_eq(m.count(), 64, "at most 64 moves")
	m.free()
	m = _play(toy, [{"node": "arm", "prop": "rotation.x", "wave": "line", "freq": 500.0, "amp": "big"}])
	m.apply(1.0)
	_near(arm.rotation.x, 60.0 - 9.0 * TAU, "freq at most 60 radians a second; a field that is not a number takes its default")
	m.free()
	toy.queue_free()


func _default_pack() -> void:
	var expected := {
		"default:lava-lamp": 5, "default:ball-chair": 2, "default:throne": 1, "default:keyboard": 1,
		"default:three-screens": 4, "default:upgrade-aquarium": 6, "default:upgrade-disco": 5,
		"default:upgrade-lounge": 3,
	}
	for ref: String in expected:
		var n := ItemArt.instance(ref)
		if n == null:
			_eq(ref, "", "%s: its model loads" % ref)
			continue
		add_child(n)
		var mo := ItemMotion.attach(n, ref)
		_eq(0 if mo == null else mo.count(), expected[ref], "%s: every move finds its part or material" % ref)
		_eq(n.get_node_or_null("Motion") == mo, true, "%s: the player is a child of the model" % ref)
		n.queue_free()

	var lamp := ItemArt.instance("default:lava-lamp")
	add_child(lamp)
	var blob := lamp.find_child("blob_big", true, false) as Node3D
	var rest := blob.position.y
	var mo := ItemMotion.attach(lamp, "default:lava-lamp")
	mo.apply(PI / 2 / 0.55)  # a quarter of the big blob's cycle (0.55 radians a second)
	_near(blob.position.y - rest, 0.035, "the lava lamp's big blob rises by its amp")
	lamp.queue_free()

	var tank := ItemArt.instance("default:upgrade-aquarium")
	add_child(tank)
	var bubbles := tank.find_child("bubbles", true, false) as Node3D
	var low := bubbles.position.y
	mo = ItemMotion.attach(tank, "default:upgrade-aquarium")
	mo.apply(TAU / 5.0 * 0.5)
	_near(bubbles.position.y - low, 0.05125, "the bubbles rise one place in half a cycle")
	mo.apply(TAU / 5.0 * 1.0001)
	_eq(absf(bubbles.position.y - low) < 0.001, true, "and start again after a cycle")
	tank.queue_free()

	var cap := ItemArt.instance("default:cap")
	if cap != null:
		add_child(cap)
		_eq(ItemMotion.attach(cap, "default:cap") == null, true, "an item without moves gets no player")
		cap.queue_free()


func _near(got: float, want: float, what: String, eps := 1e-4) -> void:
	checks += 1
	if absf(got - want) > eps:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, got, want])
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok %s" % what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok %s" % what)
