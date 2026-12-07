class_name OfficeAmbient
extends Node
## The room breathes, as the web's: the wall clock shows the office's time, the cat breathes and swings its tail,
## the curtains and the plants sway (leaves from their base, a hanging plant from its top), the desk screens pulse, the terrace's string lights twinkle and the smart speaker's lights run
## round. The layout's "animated" list names each part and its formula (packs/default/office/layout.json); a part
## the floors do not have is left out. The rest of that list lives with its own state: doors and busy lights in
## FocusRooms and OfficeDressing, the sun, the clouds and the night view in EveningCycle, the disco in OfficeParty.

const GLOW_SHADER := preload("res://app/office/ambient_glow.gdshader")
## Glows whose light moves over one merged mesh, each bulb or LED on its own beat (ambient_glow.gdshader):
## energy = base + amp * wave(speed * t + phase). The web gives these no evening gain: its frame sets them each time.
const GLOWS := {
	# 2.4 + 0.6 sin(2t + bulb index): a bulb every 0.468 m along the string, so 2.137 a metre
	"terrace_string_lights": {"base": 2.4, "amp": 0.6, "speed": 2.0, "wave": 0, "phase_xz": Vector2(2.137, 2.137)},
	# 1.5 + 3 max(0, sin(5t - 0.8 i)): four LEDs 0.4 rad apart round the speaker's front, so -2 a radian
	"smart_speaker_leds": {"base": 1.5, "amp": 3.0, "speed": 5.0, "wave": 1, "phase_around": -2.0},
}
const SCREEN_PULSE := 0.12 / 0.75   ## the web's 0.75 + 0.12 sin(2t + 1.3 i), as a share of the screen's own energy

var _evening: EveningCycle
var _t := 0.0
var _clock_in := 0.0
var _hours: Array[Node3D] = []
var _minutes: Array[Node3D] = []
var _bodies: Array[Node3D] = []
var _tails: Array = []              ## [Node3D, its rotation (x, y) in the web's XYZ order, its scale]
var _curtains: Array = []           ## [Node3D, phase]
var _plants: Array = []             ## [Node3D, its rest transform, the pivot (its own frame), amplitude, phase]
var _screens: Array = []            ## [BaseMaterial3D, base energy, evening gain, desk number]
var _re_desk := RegEx.create_from_string("^desk_(\\d+)_screen$")
var _re_curtain := RegEx.create_from_string("^curtain_\\d+$")   ## the curtain itself, not its cloth or the rod
## A plant's leaves (they sway on the pot), or a plant made as one piece (it sways a little less).
var _re_leaves := RegEx.create_from_string("_leaves$")
var _re_plant := RegEx.create_from_string("_plant$")


func setup(floors: Node, evening: EveningCycle) -> void:
	name = "Ambient"
	_evening = evening
	for n in floors.find_children("*", "Node3D", true, false):
		var nm := String(n.name)
		match nm:
			"clock_hand_hour":
				_hours.append(n)
			"clock_hand_minute":
				_minutes.append(n)
			"cat_body":
				_bodies.append(n)
			"cat_tail":
				# the web turns the tail a quarter round on x, then swings it on its own z (three.js's XYZ order)
				var e := (n as Node3D).basis.get_euler(EULER_ORDER_XYZ)
				_tails.append([n, Vector2(e.x, e.y), (n as Node3D).scale])
			_:
				if _re_curtain.search(nm):
					_curtains.append([n, randf_range(0.0, 6.0)])
		if n is MeshInstance3D and (n as MeshInstance3D).mesh != null:
			if _re_leaves.search(nm) or _re_plant.search(nm):
				_plant(n, nm)
			if GLOWS.has(nm):
				_glow(n, GLOWS[nm])
			var d := _re_desk.search(nm)
			if d:
				_screen(n, int(d.get_string(1)))
	_set_clock()


## A plant that sways: the web's 0.04 sin(1.3t + its phase) on z, round its base (a hanging one, round its top).
func _plant(mi: MeshInstance3D, nm: String) -> void:
	var box := mi.get_aabb()
	var c := box.get_center()
	var pivot := Vector3(c.x, box.end.y if nm.contains("hanging") else box.position.y, c.z)
	_plants.append([mi, mi.transform, pivot, 0.04 if _re_leaves.search(nm) else 0.025, randf_range(0.0, 6.0)])


## Each desk screen gets a material of its own, to pulse on its own beat (the web's screens each have one).
func _screen(mi: MeshInstance3D, desk: int) -> void:
	for s in mi.mesh.get_surface_count():
		var src := mi.get_active_material(s) as BaseMaterial3D
		if src == null or not src.has_meta("evening_gain"):
			continue
		var own := src.duplicate() as BaseMaterial3D
		mi.set_surface_override_material(s, own)
		_screens.append([own, float(src.get_meta("base_energy", src.emission_energy_multiplier)),
			float(src.get_meta("evening_gain")), desk])


func _glow(mi: MeshInstance3D, g: Dictionary) -> void:
	for s in mi.mesh.get_surface_count():
		var src := mi.get_active_material(s) as BaseMaterial3D
		if src == null or not src.emission_enabled:
			continue
		var sm := ShaderMaterial.new()
		sm.shader = GLOW_SHADER
		sm.resource_name = String(src.resource_name) + "_ambient"
		sm.set_shader_parameter("albedo", src.albedo_color)
		sm.set_shader_parameter("emission", src.emission)
		sm.set_shader_parameter("roughness", src.roughness)
		for k: String in g:
			sm.set_shader_parameter(k, g[k])
		mi.set_surface_override_material(s, sm)


func _process(delta: float) -> void:
	_t += delta
	# the cat: b = 1 + 0.035 sin(1.6t), scale (b, 0.6b, 1.25); the tail swings 0.15 sin(0.5t)
	var b := 1.0 + 0.035 * sin(_t * 1.6)
	for n in _bodies:
		n.scale = Vector3(b, 0.6 * b, 1.25)
	for tl: Array in _tails:
		var r: Vector2 = tl[1]
		(tl[0] as Node3D).basis = Basis.from_euler(Vector3(r.x, r.y, 0.15 * sin(_t * 0.5)), EULER_ORDER_XYZ) \
			* Basis.from_scale(tl[2])
	# the curtains: 0.025 sin(0.7t + their own phase) on x
	for c: Array in _curtains:
		(c[0] as Node3D).rotation.x = 0.025 * sin(_t * 0.7 + float(c[1]))
	# the plants: amplitude sin(1.3t + phase) on z, round their pivot
	for p: Array in _plants:
		var node: Node3D = p[0]
		if not is_instance_valid(node):
			continue
		var piv: Vector3 = p[2]
		var r := Basis(Vector3.BACK, float(p[3]) * sin(_t * 1.3 + float(p[4])))
		node.transform = (p[1] as Transform3D) * Transform3D(r, piv - r * piv)
	# the screens: their evening energy, ±16 % on each desk's own beat
	var m := _evening.m if _evening != null else 0.0
	for sc: Array in _screens:
		(sc[0] as BaseMaterial3D).emission_energy_multiplier = float(sc[1]) * (1.0 + float(sc[2]) * m) \
			* (1.0 + SCREEN_PULSE * sin(_t * 2.0 + 1.3 * float(sc[3])))
	_clock_in -= delta
	if _clock_in <= 0.0:
		_clock_in = 0.5
		_set_clock()


## The hands at the office's time: minute -(m/60) of a turn, hour -(h/12), on the clock face's own z.
func _set_clock() -> void:
	if _hours.is_empty() and _minutes.is_empty():
		return
	var h := OfficeClock.hour(Feed.office(), Feed.now())
	var mins := fmod(h, 1.0) * 60.0
	for n in _minutes:
		n.rotation.z = -mins / 60.0 * TAU
	for n in _hours:
		n.rotation.z = -fmod(h, 12.0) / 12.0 * TAU
