# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Each straight and each turn shares its end vertices with the next section,
## from the edge of the turf through the advertising rail to the back row.

const Batch := preload("res://app/soccer/kickoff/kickoff_mesh.gd")
const Boards := preload("res://app/soccer/kickoff/kickoff_boards.gd")
const Landscape := preload("res://app/soccer/kickoff/kickoff_landscape.gd")
const Crowd := preload("res://app/soccer/kickoff/kickoff_crowd.gd")
const RADIUS := 3.45
const STEP := .91
const UP := Vector3.UP
const TRACK := Color("102030")

var _fans := Crowd.new()
var _summit := false
var _rows := 0
var _deck := Batch.new()
var _signs := Batch.new()
var _lights := Batch.new()
var _shade: Batch


func build(root: Node3D, summit: bool, low: bool, shade: Batch) -> void:
	_shade = shade
	_summit = summit
	_rows = 3 if low else 4
	for edge in 4:
		_side(edge)
	_deck.quad(Vector3(-150,-.05,150), Vector3(150,-.05,150), Vector3(150,-.05,-150),
			Vector3(-150,-.05,-150), Color("252e55") if summit else Color("669a43"))
	Landscape.new().build(root, _deck, _lights, _shade, summit, low)
	var solid := Batch.paint()
	_deck.add_to(root, "Terraces", solid)
	_lights.add_to(root, "Trim", Batch.paint(true))
	_signs.add_to(root, "Ribbon", Boards.new().make(summit))
	_fans.add_to(root, solid)
	# The uploaded surfaces own their buffers now.
	_deck = null
	_lights = null
	_signs = null
	_shade = null


func goal(side: int) -> void:
	_fans.cheer(side)


func _side(edge: int) -> void:
	var n: Vector3 = [Vector3.FORWARD, Vector3.RIGHT, Vector3.BACK, Vector3.LEFT][edge]
	var along := n.cross(UP)
	var is_end := edge % 2 == 1
	var center := n * (20.2 if is_end else 11.2)
	var half := 11.2 if is_end else 20.2
	var sequence := [4, 3, 6 if edge == 3 else 7, 3, 4] if is_end else [6, 1, 4, 0, 4, 2, 7]
	if edge == 2:
		sequence.reverse()
	for i in sequence.size():
		var a := center + along * (half * (2.0 * i / sequence.size() - 1.0))
		var b := center + along * (half * (2.0 * (i + 1) / sequence.size() - 1.0))
		_section(a, b, n, n, sequence[i], false)
	var pivot := center + along * half
	for i in 5:
		var a := n.rotated(UP, -PI * i / 10.0)
		var b := n.rotated(UP, -PI * (i + 1) / 10.0)
		_section(pivot, pivot, a, b, 5, true)


func _section(a: Vector3, b: Vector3, na: Vector3, nb: Vector3, panel: int, turn: bool) -> void:
	var cap := Color("8ba1ff") if _summit else Color("99b8c5")
	var lip := Color("394b80") if _summit else Color("405e74")
	var fill := Color("203852") if _summit else Color("466583")
	var p := a + na * RADIUS
	var q := b + nb * RADIUS
	# A double-sided, padded A-frame. The camera can read the ribbon from
	# either touchline. The nearest point stays well outside the playing area.
	var p1 := p + na * .37 + UP * .95
	var q1 := q + nb * .37 + UP * .95
	var p2 := p1 + na * .19
	var q2 := q1 + nb * .19
	_deck.quad(p, q, q + UP * .14, p + UP * .14, TRACK)
	var uv := Boards.uv(panel)
	if turn:
		uv.position.x = .015
		uv.size.x *= .155
	_signs.quad(p + UP * .14, q + UP * .14, q1, p1, Color.WHITE, uv)
	_signs.quad(q + nb * .95, p + na * .95, p2, q2, Color.WHITE, uv)
	_lights.quad(p1, q1, q2, p2, cap)
	_deck.tube(p + UP * .14, p1, .035, TRACK, 4)
	_deck.quad(p + na * .94, q + nb * .94, q + nb * 1.45, p + na * 1.45, TRACK)
	for i in _rows:
		var h := .17 + i * .38
		var r := 1.34 + i * STEP
		var front := p + na * r + UP * h
		var end := q + nb * r + UP * h
		_deck.quad(front - UP * .39, end - UP * .39, end, front, lip)
		_deck.quad(front, end, end + nb * STEP, front + na * STEP, fill)
		_deck.quad(front + na * .08 + UP * .007, end + nb * .08 + UP * .007, end + nb * .14 + UP * .007, front + na * .14 + UP * .007, cap)
		_fans.row(front + na * .52, end + nb * .52, _summit, not turn, _shade)
		if not turn:
			var step1 := front + UP * .01
			var step2 := front + na * STEP + UP * .01
			var span := p.direction_to(q) * .28
			_deck.quad(step1 - span, step1 + span, step2 + span, step2 - span, Color("73849c"))
			_lights.quad(step1 - span, step1 + span, step1 + span + na * .12, step1 - span + na * .12, Color("ffcb58"))
	var last := 1.34 + _rows * STEP
	var rail := p + na * last
	var end_rail := q + nb * last
	var rise := UP * (.86 + _rows * .38)
	_deck.quad(rail, end_rail, end_rail + rise, rail + rise, TRACK)
	_deck.quad(rail + rise, end_rail + rise, end_rail + rise + nb * .31, rail + rise + na * .31, cap)
	_deck.tube(rail + rise, end_rail + rise, .084, lip)
	var near := rail - UP * .025
	var far := end_rail - UP * .025
	var path := Color("3c457b") if _summit else Color("d8b695")
	_deck.quad(near, far, far + nb * 2.2, near + na * 2.2, path)
	_deck.quad(near + na * 2.2, far + nb * 2.2, far + nb * 2.33, near + na * 2.33, cap)
	_shade.quad(rail, end_rail, end_rail + nb * .81, rail + na * .81, Color(.05, .09, .16, .43), Rect2(.48, .5, .04, .5))
