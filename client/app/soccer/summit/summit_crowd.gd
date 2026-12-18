# SPDX-License-Identifier: Apache-2.0
extends Node3D
## Only the upper terraces use anonymous supporters. Each terrace has one
## draw call and a bounded number of spectators. Reducing quality removes a
## scattered sample, so the gallery still looks occupied from every angle.

const Sections := preload("res://app/soccer/summit/summit_sections.gd")
const FIGURE := "res://packs/soccer/summit/parts/supporter.res"

var _sectors: Array[MultiMesh] = []
var _rng := RandomNumberGenerator.new()


func populate(material: ShaderMaterial) -> void:
	name = "Supporters"
	_rng.seed = 37809
	var figure := load(FIGURE) as ArrayMesh
	for section: Array in Sections.TIERS:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_custom_data = true
		mm.mesh = figure
		var seats := _places(section)
		mm.instance_count = seats.size()
		for i in seats.size():
			var yaw := _rng.randf_range(-0.27, 0.27)
			var size := _rng.randf_range(0.85, 1.065)
			mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, yaw).scaled(Vector3.ONE * size), seats[i]))
			var team: float = section[4]
			if _rng.randf() < 0.12:
				team = 1.0 - team
			mm.set_instance_custom_data(i, Color(_rng.randf(), team, _rng.randf(), _rng.randf()))
		var block := MultiMeshInstance3D.new()
		block.transform = Sections.frame(section)
		block.multimesh = mm
		block.name = "Sector%d" % (_sectors.size() + 1)
		block.set_meta("gallery", section[5])
		block.material_override = material
		block.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		block.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		block.layers = 4
		block.extra_cull_margin = 0.55
		add_child(block)
		_sectors.append(mm)
	Quality.changed.connect(_quality)
	_quality(Quality.level)


func _places(section: Array) -> Array[Vector3]:
	var span: float = section[2]
	var columns := floori(span / Sections.SEAT)
	var seats: Array[Vector3] = []
	for j in int(section[3]):
		for i in columns:
			var x := (i - (columns - 1.0) * 0.5) * Sections.SEAT
			if Sections.aisle(x, span) or _rng.randf() < 0.068:
				continue
			var z := -j * Sections.DEPTH - 0.252
			seats.append(Vector3(x, j * Sections.RISE + 0.119, z))
	for i in range(seats.size() - 1, 0, -1):
		var idx := _rng.randi_range(0, i)
		var save := seats[i]
		seats[i] = seats[idx]
		seats[idx] = save
	return seats


func _quality(level: String) -> void:
	var fraction := 0.44 if level == "low" else (0.75 if level == "medium" else 1.0)
	if PitchTurf.phone() or OS.has_feature("web"):
		fraction = minf(fraction, 0.68)
	for mm in _sectors:
		mm.visible_instance_count = roundi(mm.instance_count * fraction)
