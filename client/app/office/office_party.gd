class_name OfficeParty
extends Node
## A party in the office, as the web's fever: the disco spots (the floors' "office_disco" lights: pink, cyan and
## yellow) sweep the floor, the neon signs run through the colours, and the glow grows. Off, it costs nothing.

const SPOT_ENERGY := 140.0 / PI   ## the web's intensity 140 (build_floors: Godot energy = three.js intensity / pi)
const GLOW_ADD := 0.5             ## the web's bloom strength + 0.5

var office: Office
var _t := 0.0
var _until := 0.0
var _spots: Array[SpotLight3D] = []
var _neons: Array = []            ## [Label3D, its own colour]
var _evening: EveningCycle


func setup(o: Office) -> void:
	office = o
	name = "Party"
	_evening = o.get_node_or_null("Evening") as EveningCycle
	for n in get_tree().get_nodes_in_group("office_disco"):
		if n is SpotLight3D and o.is_ancestor_of(n):
			_spots.append(n)
	_spots.sort_custom(func(a: SpotLight3D, b: SpotLight3D) -> bool: return String(a.name) < String(b.name))
	set_process(false)


func on() -> bool:
	return is_processing()


## Starts a party of `seconds`, or makes the one going on last that long from now.
func start(seconds: float) -> void:
	if not is_processing():
		_t = 0.0
		_neons.clear()
		for n in get_tree().get_nodes_in_group("office_neon"):
			if n is Label3D and office.is_ancestor_of(n):
				_neons.append([n, (n as Label3D).modulate])
		for s in _spots:
			s.light_energy = SPOT_ENERGY
			s.visible = true
		if _evening:
			_evening.set_glow_boost(GLOW_ADD)
		set_process(true)
	_until = maxf(_until if is_processing() else 0.0, _t + seconds)


func stop() -> void:
	if not is_processing():
		return
	set_process(false)
	for s in _spots:
		s.light_energy = 0.0
		s.visible = false
	for nv: Array in _neons:
		if is_instance_valid(nv[0]):
			(nv[0] as Label3D).modulate = nv[1]
	_neons.clear()
	if _evening:
		_evening.set_glow_boost(0.0)


func _process(delta: float) -> void:
	_t += delta
	if _t >= _until:
		stop()
		return
	# the web: target (6 sin(1.7t + 2.1i), 0, 4.5 cos(1.3t + 2.1i)) for spot i
	for i in _spots.size():
		var s := _spots[i]
		var tgt := Vector3(sin(_t * 1.7 + i * 2.1) * 6.0, 0.0, cos(_t * 1.3 + i * 2.1) * 4.5)
		var dir := tgt - s.global_position
		if dir.length() > 0.01:
			s.look_at(tgt, Vector3.UP if absf(dir.normalized().y) < 0.99 else Vector3.FORWARD)
	# neon: the web's HSL(0.6t + 0.13i, 1, 0.55), as bright as the sign itself
	for k in _neons.size():
		var nv: Array = _neons[k]
		if is_instance_valid(nv[0]):
			var own: Color = nv[1]
			var gain := maxf(own.r, maxf(own.g, own.b))
			(nv[0] as Label3D).modulate = Color.from_hsv(fmod(_t * 0.6 + k * 0.13, 1.0), 0.9, 1.0) * gain
