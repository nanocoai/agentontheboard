# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Miniature supporters in the team colours. A standful of them costs two
## draws, and the only movement is a short cheer from the scoring end.

const Batch := preload("res://app/soccer/kickoff/kickoff_mesh.gd")
const HOME := [Color("46d3ff"), Color("5683ff"), Color("2c9bff"), Color("55efd8")]
const AWAY := [Color("ff747b"), Color("ff9c65"), Color("ff405a"), Color("ff96c5")]
const OTHER := [Color("ffe07b"), Color("fcf7e9"), Color("a99be9"), Color("f5edff")]

var _rng := RandomNumberGenerator.new()
var _spots := [[], []]
var _sectors: Array[MultiMeshInstance3D] = []


func _init() -> void:
	_rng.seed = 8913


## Leave an aisle between sections. Bodies follow the curve of each corner.
func row(a: Vector3, b: Vector3, summit: bool, aisle: bool, shadow: Batch) -> void:
	var along := a.direction_to(b)
	var count := maxi(1, floori((a.distance_to(b) - (.54 if aisle else 0.0)) / .74))
	for i in count:
		if _rng.randf() > (.96 if summit else .82):
			continue
		var point := a.lerp(b, (i + .5) / count) + along * _rng.randf_range(-.046, .046)
		shadow.shade(point + Vector3.UP * .013, along, .95, .72, .59)
		var side := 0 if point.x < 0 else 1
		var palette: Array = HOME if side == 0 else AWAY
		if _rng.randf() < .28:
			palette = OTHER
		var ink: Color = palette[_rng.randi_range(0, palette.size() - 1)]
		var scale := _rng.randf_range(.85, 1.10)
		var basis := Basis(along, Vector3.UP, along.cross(Vector3.UP))
		basis = basis.rotated(Vector3.UP, _rng.randf_range(-.39, .39))
		_spots[side].append([Transform3D(basis.scaled(Vector3.ONE * scale), point), ink])


func add_to(root: Node3D, material: Material) -> void:
	var mesh := _mascot().surface(material)
	for team in 2:
		var bodies := MultiMesh.new()
		bodies.transform_format = MultiMesh.TRANSFORM_3D
		bodies.use_colors = true
		bodies.mesh = mesh
		bodies.instance_count = _spots[team].size()
		for i in bodies.instance_count:
			bodies.set_instance_transform(i, _spots[team][i][0])
			bodies.set_instance_color(i, _spots[team][i][1])
		var sector := MultiMeshInstance3D.new()
		sector.name = "WestFans" if team == 0 else "EastFans"
		sector.multimesh = bodies
		sector.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(sector)
		_sectors.append(sector)
	_spots.clear()


func cheer(team: int) -> void:
	var section := _sectors[team]
	var tween := section.create_tween().set_loops(3)
	tween.tween_property(section, "position:y", .23, .18).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tween.tween_property(section, "position:y", .0, .23).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)


func _mascot() -> Batch:
	var bot := Batch.new()
	var visor := Color("102438")
	# The top of the shell reads from the near stand, the eyes from the far one.
	bot.box(Vector3(0, .22, 0), Vector3(.42, .42, .34), Color("a8aabd"))
	var a := Vector3(0, .4, 0)
	var b := Vector3(0, .89, 0)
	var up := Vector3(0, .98, 0)
	for i in 8:
		var t := (i + .5) * TAU / 8.0
		var p := Vector3(sin(t), 0, cos(t)) * .308
		var q := p.rotated(Vector3.UP, TAU / 8.0)
		bot.quad(a + p * .93, a + q * .93, b + q, b + p, Color.WHITE)
		bot.tri(b + p, b + q, up, Color("f4f4ff"))
	# A dark face and two eyes, placed on the front facets.
	bot.quad(Vector3(-.2,.51,.29), Vector3(.2,.51,.29), Vector3(.2,.81,.29), Vector3(-.2,.81,.29), visor)
	for x in [-.09, .09]:
		var center := Vector3(x, .66, .3)
		var dx := Vector3.RIGHT * .034
		var dy := Vector3.UP * .073
		bot.quad(center - dx - dy, center + dx - dy, center + dx + dy, center - dx + dy, Color.WHITE)
	return bot
