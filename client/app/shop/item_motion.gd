class_name ItemMotion
extends Node
## The moving parts of a pack item (spec/docs/packs.md "Moving parts"): it plays the item's `motion` on a placed
## model. A move turns, shifts or scales a named node of the model, or changes a named material's glow, hue,
## brightness or opacity, by a wave over time. Every item reads the same clock, so two of the same item move
## together. Data only: a move with a missing node or material, an unknown value or an unknown wave is skipped, and
## values stay in bounds (factors 0 to 8, alpha 0 to 1, a node at most 1 m from where it rests, scale up to 4).
## Each frame stays cheap: the moves are kept as typed columns (one array per field), and a material, which every
## copy of an item shares, is set once a frame however many copies stand in the office.

const NODE_PROPS := {
	"rotation.x": [ROTATION, 0], "rotation.y": [ROTATION, 1], "rotation.z": [ROTATION, 2],
	"position.x": [POSITION, 0], "position.y": [POSITION, 1], "position.z": [POSITION, 2],
	"scale": [SCALE, -1], "scale.x": [SCALE, 0], "scale.y": [SCALE, 1], "scale.z": [SCALE, 2],
}
const MATERIAL_PROPS := ["glow", "hue", "colour_hue", "brightness", "alpha"]
const WAVES := ["sine", "half", "saw", "square", "line"]
const MAX_MOVES := 64
const MAX_FREQ := 60.0
const MAX_FACTOR := 8.0
const MAX_SHIFT := 1.0
const MAX_SCALE := 4.0
const MIN_SCALE := 0.001

enum { SINE, HALF, SAW, SQUARE, LINE }                      ## WAVES, in order
enum { ROTATION, POSITION, SCALE }                          ## what a node move changes
enum { GLOW = 10, HUE, COLOUR_HUE, BRIGHTNESS, ALPHA }      ## a material move: 10 + its place in MATERIAL_PROPS

## A fixed clock (seconds) for tests and pictures; below 0 the real one runs.
static var frozen := -1.0
static var _frame := -1
static var _now := 0.0

# The compiled moves, one entry per move in each column.
var _wave := PackedInt32Array()
var _base := PackedFloat64Array()
var _amp := PackedFloat64Array()
var _freq := PackedFloat64Array()
var _phase := PackedFloat64Array()
var _power := PackedFloat64Array()
var _threshold := PackedFloat64Array()
var _kind := PackedInt32Array()      ## ROTATION, POSITION, SCALE, or GLOW .. ALPHA
var _axis := PackedInt32Array()      ## 0 x, 1 y, 2 z; -1 all three (scale)
var _rest := PackedFloat64Array()    ## a node's value as it rests; a material's glow strength or opacity as made
var _colour := PackedColorArray()    ## a material's colour as made: emission (hue), base (colour_hue, alpha), base
                                     ## in linear light (brightness)
var _target: Array[Object] = []      ## the node or the material
var _done: Array[Array] = []         ## a material move: the clock time each move of the material was last set at,
                                     ## shared by every copy (the material's meta "motion_set"); [] for a node
var _model: Node3D


## The clock every moving item reads, in seconds: one time for the whole frame.
static func clock() -> float:
	if frozen >= 0.0:
		return frozen
	var f := Engine.get_process_frames()
	if f != _frame:
		_frame = f
		_now = Time.get_ticks_usec() / 1000000.0
	return _now


## Gives a placed model the moves of its pack item (ref "pack:id"), if it has any: a child node that plays them.
## Returns it, or null when the item has no move that fits the model.
static func attach(model: Node3D, ref: String) -> ItemMotion:
	if model == null:
		return null
	var list: Variant = ItemArt.pack_item(ref).get("motion")
	if typeof(list) != TYPE_ARRAY or (list as Array).is_empty():
		return null
	var m := ItemMotion.new()
	m.name = "Motion"
	if not m.setup(model, list):
		m.free()
		return null
	model.add_child(m)
	return m


## Reads the moves against the model: what each one changes and its value at rest. False when none fits.
func setup(model: Node3D, list: Array) -> bool:
	_model = model
	_wave = PackedInt32Array()
	_base = PackedFloat64Array()
	_amp = PackedFloat64Array()
	_freq = PackedFloat64Array()
	_phase = PackedFloat64Array()
	_power = PackedFloat64Array()
	_threshold = PackedFloat64Array()
	_kind = PackedInt32Array()
	_axis = PackedInt32Array()
	_rest = PackedFloat64Array()
	_colour = PackedColorArray()
	_target.clear()
	_done.clear()
	var mats := _materials(model)
	for raw: Variant in list.slice(0, MAX_MOVES):
		if raw is Dictionary:
			_compile(raw as Dictionary, model, mats)
	if not _wave.is_empty():
		apply(clock())
	return not _wave.is_empty()


## How many moves play.
func count() -> int:
	return _wave.size()


func _process(_delta: float) -> void:
	if _model != null and _model.is_visible_in_tree():
		apply(clock())


## Sets every moving value for the clock time t (seconds).
func apply(t: float) -> void:
	for i in _wave.size():
		var a := _freq[i] * t + _phase[i]
		var v := _base[i]
		match _wave[i]:
			SINE:
				v += _amp[i] * sin(a)
			HALF:
				v += _amp[i] * pow(maxf(0.0, sin(a)), _power[i])
			SAW:
				v += _amp[i] * fposmod(a / TAU, 1.0)
			SQUARE:
				if sin(a) > _threshold[i]:
					v += _amp[i]
			LINE:
				v += _freq[i] * t
		var k := _kind[i]
		if k < GLOW:
			_set_node(i, k, v)
			continue
		# a material is every copy's: the first copy to reach this clock time sets it for all of them (the same move
		# has the same place in every copy's list)
		var done: Array = _done[i]
		if done[i] == t:
			continue
		done[i] = t
		_set_material(i, k, v)


## The wave's value at t for a move written as in a pack (wave, base, amp, freq, phase, power, threshold): with
## a = freq * t + phase, sine base + amp sin(a); half base + amp max(0, sin(a))^power; saw base + amp fract(a / 2 pi);
## square base + amp while sin(a) > threshold, else base; line base + freq t.
static func wave_value(mv: Dictionary, t: float) -> float:
	var base := float(mv.get("base", 0.0))
	var amp := float(mv.get("amp", 1.0))
	var freq := float(mv.get("freq", 0.0))
	var a := freq * t + float(mv.get("phase", 0.0))
	match WAVES.find(String(mv.get("wave", ""))):
		SINE:
			return base + amp * sin(a)
		HALF:
			return base + amp * pow(maxf(0.0, sin(a)), float(mv.get("power", 1.0)))
		SAW:
			return base + amp * fposmod(a / TAU, 1.0)
		SQUARE:
			return base + (amp if sin(a) > float(mv.get("threshold", 0.0)) else 0.0)
		LINE:
			return base + freq * t
	return base


# --- reading the moves --------------------------------------------------------------------------------------------

static func _num(d: Dictionary, key: String, fallback: float) -> float:
	var v: Variant = d.get(key)
	if typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT:
		var f := float(v)
		if is_finite(f):
			return f
	return fallback


## Adds one move to the columns; false when it does not fit the model.
func _compile(d: Dictionary, model: Node3D, mats: Dictionary) -> bool:
	var prop := String(d.get("prop", ""))
	var wave := WAVES.find(String(d.get("wave", "")))
	if wave < 0:
		return false
	var has_node := typeof(d.get("node")) == TYPE_STRING and not String(d["node"]).is_empty()
	var has_mat := typeof(d.get("material")) == TYPE_STRING and not String(d["material"]).is_empty()
	if has_node == has_mat:
		return false
	var kind := 0
	var axis := 0
	var rest := 0.0
	var colour := Color()
	var base := 0.0
	var target: Object
	var done: Array = []
	if has_node:
		if not NODE_PROPS.has(prop):
			return false
		var n := _find_node(model, String(d["node"]))
		if n == null:
			return false
		kind = NODE_PROPS[prop][0]
		axis = NODE_PROPS[prop][1]
		if kind == ROTATION and n.rotation_order != EULER_ORDER_XYZ:
			# the spec's angles turn in X, Y, Z order (as three.js): keep the node's turn, read it in that order
			var q := n.quaternion
			n.rotation_order = EULER_ORDER_XYZ
			n.quaternion = q
		var rest_v: Vector3 = n.rotation if kind == ROTATION else n.position if kind == POSITION else n.scale
		rest = rest_v.x if axis < 0 else rest_v[axis]
		base = _num(d, "base", rest)
		target = n
	else:
		var p := MATERIAL_PROPS.find(prop)
		if p < 0:
			return false
		var mat: Variant = mats.get(String(d["material"]))
		if not mat is BaseMaterial3D:
			return false
		var m := mat as BaseMaterial3D
		var made := _material_rest(m)
		kind = GLOW + p
		var emission: Color = made["emission"]
		var albedo: Color = made["albedo"]
		match kind:
			GLOW:
				rest = made["energy"]
			HUE:
				colour = emission
			COLOUR_HUE:
				colour = albedo
			BRIGHTNESS:
				colour = albedo.srgb_to_linear()
			ALPHA:
				rest = albedo.a
		base = _num(d, "base", emission.h if kind == HUE else albedo.h if kind == COLOUR_HUE else 1.0)
		target = m
		if not m.has_meta("motion_set"):
			var times: Array = []
			times.resize(MAX_MOVES)
			times.fill(-INF)
			m.set_meta("motion_set", times)
		done = m.get_meta("motion_set")
	_wave.append(wave)
	_base.append(base)
	_amp.append(_num(d, "amp", 1.0))
	_freq.append(clampf(_num(d, "freq", 0.0), -MAX_FREQ, MAX_FREQ))
	_phase.append(_num(d, "phase", 0.0))
	_power.append(clampf(_num(d, "power", 1.0), 1.0, 8.0))
	_threshold.append(clampf(_num(d, "threshold", 0.0), -1.0, 1.0))
	_kind.append(kind)
	_axis.append(axis)
	_rest.append(rest)
	_colour.append(colour)
	_target.append(target)
	_done.append(done)
	return true


## The model's node with this name (the model itself too), or null.
static func _find_node(model: Node3D, wanted: String) -> Node3D:
	if model.name == wanted:
		return model
	return model.find_child(wanted, true, false) as Node3D


## The model's materials by name (glTF material names), from every mesh surface under it.
static func _materials(model: Node) -> Dictionary:
	var out := {}
	var meshes: Array = model.find_children("*", "MeshInstance3D", true, false)
	if model is MeshInstance3D:
		meshes.append(model)
	for node: Variant in meshes:
		var mi := node as MeshInstance3D
		if mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var mat := mi.get_active_material(s)
			if mat != null and not mat.resource_name.is_empty() and not out.has(mat.resource_name):
				out[mat.resource_name] = mat
	return out


## A material's values as made, kept on the material the first time a move reads it (a material is shared by every
## copy of the item, and another copy may be changing it).
static func _material_rest(m: BaseMaterial3D) -> Dictionary:
	if m.has_meta("motion_rest"):
		return m.get_meta("motion_rest")
	var rest := {"energy": m.emission_energy_multiplier, "emission": m.emission, "albedo": m.albedo_color}
	m.set_meta("motion_rest", rest)
	return rest


# --- setting the values -------------------------------------------------------------------------------------------

func _set_node(i: int, kind: int, v: float) -> void:
	var o: Object = _target[i]
	if not is_instance_valid(o):
		return
	var n := o as Node3D
	match kind:
		ROTATION:
			if _wave[i] == LINE:
				v = _base[i] + fposmod(v - _base[i], TAU)  # a steady turn stays a small number
			var r := n.rotation
			r[_axis[i]] = v
			n.rotation = r
		POSITION:
			var p := n.position
			p[_axis[i]] = clampf(v, _rest[i] - MAX_SHIFT, _rest[i] + MAX_SHIFT)
			n.position = p
		SCALE:
			v = clampf(v, MIN_SCALE, MAX_SCALE)
			var axis := _axis[i]
			if axis < 0:
				n.scale = Vector3(v, v, v)
			else:
				var s := n.scale
				s[axis] = v
				n.scale = s


func _set_material(i: int, kind: int, v: float) -> void:
	var m := _target[i] as BaseMaterial3D
	match kind:
		GLOW:
			m.emission_energy_multiplier = _rest[i] * clampf(v, 0.0, MAX_FACTOR)
		HUE:
			var e := _colour[i]
			m.emission = Color.from_hsv(fposmod(v, 1.0), e.s, e.v, e.a)
		COLOUR_HUE:
			var c := _colour[i]
			m.albedo_color = Color.from_hsv(fposmod(v, 1.0), c.s, c.v, m.albedo_color.a)
		BRIGHTNESS:
			var c := _colour[i]
			var f := clampf(v, 0.0, MAX_FACTOR)
			var lit := Color(c.r * f, c.g * f, c.b * f).linear_to_srgb()
			m.albedo_color = Color(lit.r, lit.g, lit.b, m.albedo_color.a)
		ALPHA:
			var c := m.albedo_color
			m.albedo_color = Color(c.r, c.g, c.b, _rest[i] * clampf(v, 0.0, 1.0))
