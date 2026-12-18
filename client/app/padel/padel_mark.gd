class_name PadelMark
extends MeshInstance3D
## The mark on the padel court where the next ball comes down, for the person who plays there: it is there from the moment
## the other player hits the ball. A circle closes on it: how far away it is says how much time is left (PACE), and they
## meet as the ball comes to the racket of somebody who stands at the mark.
##
## It has two forms, which differ in their shape and not only in their colour (who does not see gold sees the points): a
## white ring, and a gold star for a ball so high that a smash works wherever one stands in it. It fills while the player
## stands right: from there the racket reaches the ball, at a star high enough for the smash. As the ball comes down on it,
## it bursts outward and is gone; hit before, it just goes.
##
## A ball that goes into the net or out has no mark: leave it. All of it is what PadelSim says (landing, meets) of a ball
## that is in the air anyway: nothing of the match changes, nothing is sent. Who gets one: PadelGame.marks_for.

const R := 0.45       ## the ring (m)
const ROOM := 0.3     ## somebody stands in it up to this far from its middle: their feet are inside
const POINTS := 8     ## the star's
const TIP := 1.55     ## how far its points and its notches are from the middle, as a part of R
const NOTCH := 0.82
const WIDE := 0.055   ## its line (m), and half of it in points of the screen at least: an upright phone's court is small
const THIN := 1.1
const OVER := 0.08    ## how high it lies: just over the court's lines (m)
const PACE := 1.1     ## how fast the circle closes (m/s), the same for every ball, so one learns to read it
const MOST := 1.6     ## it is never further away than this (m)
## At a star they meet this much before the ball is at the racket (s): a press counts for 0.3 s (PadelSim.press_smash), and
## not once the ball is hit. So who presses as they meet smashes, and up to a seventh of a second sooner or later too.
const LEAD := 0.15
const COMES := 0.16   ## how long it takes to come (s), to burst outward as the ball comes down, and to go
const BURSTS := 0.3
const GOES := 0.1
## Over 1: the arena's tone map (PadelView._build_environment) makes a plain white grey.
const WHITE := Vector3(1.55, 1.5, 1.38)
const GOLD := Vector3(1.75, 1.02, 0.07)
const INK := Vector3(0.004, 0.016, 0.04)
const SHADER := preload("res://app/padel/padel_mark.gdshader")

var player := 0        ## whose it is: the match's index
var on := false        ## it is shown (PadelView.show_marks)
var star := false      ## a smash works there
var fits := false      ## the player stands right
var told := false      ## the next ball comes down here (the mark shows a little longer)
var left := 0.0        ## the seconds until the circle meets it
var _mat := ShaderMaterial.new()
var _margin := 0.3     ## what its lines need beside the forms (m)
var _hits := -1        ## the hit that sent the ball it shows (PadelSim.Ball.hits); -1 none
var _age := 0.0        ## since it came (s)
var _end := -1.0       ## since the ball came down on it (s); -1 it did not
var _shown := 0.0
var _fill := 0.0
var _place := {"x": 0.0, "y": 0.0, "t": 0.0}   ## where the ball comes down (PadelSim.landing_into): kept, not made each frame
var _meet := {"t": 0.0, "z": 0.0}              ## when a racket has it (PadelSim.meets_into)
static var _back := {"t": 0.0, "z": 0.0}       ## smash_at's
static var _pictures := {}                     ## picture's meshes, by form and size: each made once


func _init(for_player := 0) -> void:
	name = "Mark%d" % for_player
	player = for_player
	var quad := PlaneMesh.new()
	quad.size = Vector2(2, 2)
	mesh = quad
	_mat.shader = SHADER
	_say("court", Vector2(PadelView.HALF_X, PadelView.HALF_Z))
	_say("ring", R)
	_say("reach", Vector2(TIP, NOTCH) * R)
	_say("wide", WIDE)
	_say("white", WHITE)
	_say("gold", GOLD)
	_say("ink", INK)
	material_override = _mat
	cast_shadow = SHADOW_CASTING_SETTING_OFF
	gi_mode = GI_MODE_DISABLED
	visible = false


## How the arena's picture is drawn now: its pixels a point of the screen has, and the metres one covers at the court.
func fit(pixels: float, metres: float) -> void:
	var thin := maxf(0.75, THIN * pixels)
	_say("thin", thin)
	# the widest line and its dark edge (the shader's: line), along the court's depth, which the camera sees at an angle
	_margin = WIDE * 0.5 + (thin + 3.4) * metres * 2.3


## Each frame. `b`: the match's ball, on a live guest's screen too, where the one drawn eases to it (PadelLive.ball).
func follow(sim: PadelSim, b: PadelSim.Ball, dt: float) -> void:
	if not on or player >= sim.players.size():
		visible = false
		_shown = 0.0
		told = false
		_hits = -1
		return
	var p := sim.players[player]
	var down := sim.state == "play" and b.last == -p.side and sim.landing_into(b, _place)
	if told and (not down or b.hits != _hits):
		told = false
		_end = 0.0 if b.bounces > 0 and b.hits == _hits else -1.0   # it came down, or a racket had it
	if sim.state != "play":
		_hits = -1
	elif down and b.hits != _hits:   # one mark a hit: a guest's ball may come down twice, by the host's next word
		_hits = b.hits
		told = true
		star = smash_at(sim, b, p, _place)
		position = _over(_place)
		_age = 0.0
		_end = -1.0
		_shown = 0.0
		_fill = 0.0
	if told:
		position = position.lerp(_over(_place), minf(1.0, dt * 12.0))   # that word moves it by centimetres
		fits = sim.meets_into(b, p, p.x, p.y, _meet) and (not star or float(_meet.z) > PadelSim.SMASH_Z)
		var t := float(_meet.t) if sim.meets_into(b, p, float(_place.x), float(_place.y), _meet) else 0.0
		left = maxf(0.0, t / sim.next_slow() - (LEAD if star else 0.0))
	if _end >= 0.0:
		_end += dt
	_age += dt
	_shown = minf(1.0, _shown + dt / COMES) if told else maxf(0.0, _shown - dt / (GOES if _end < 0.0 else BURSTS))
	_fill = move_toward(_fill, 1.0 if told and fits else 0.0, dt / 0.1)
	# drawn unseen in a start card's first half second: its shader is ready before the first ball (a web build compiles it
	# as it is first drawn, and the frame waits for that)
	visible = _shown > 0.0 or (sim.state == "intro" and sim.state_t < 0.5)
	if visible:
		_draw_it()


static func _over(place: Dictionary) -> Vector3:
	return PadelView.at(float(place.x), float(place.y)) + Vector3(0.0, OVER, 0.0)


## A smash works on this ball wherever p stands in a mark at this place: at its back, where they are the last to get it,
## the ball is still high enough.
static func smash_at(sim: PadelSim, b: PadelSim.Ball, p: PadelSim.Player, place: Dictionary) -> bool:
	return sim.meets_into(b, p, float(place.x) + p.side * ROOM / PadelView.KX, float(place.y), _back) \
		and float(_back.z) > PadelSim.SMASH_Z


func _draw_it() -> void:
	var gap := minf(MOST, PACE * left) if told else 0.0
	var grown := 1.35 - 0.35 * PadelSim.ease_out(minf(1.0, _age / COMES))
	if _end >= 0.0:
		grown = 1.0 + 0.5 * PadelSim.ease_out(minf(1.0, _end / BURSTS))
	var far := R * (TIP if star else 1.0) * grown + gap + _margin
	scale = Vector3(far, 1.0, far)   # no larger than what it draws
	_say("points", float(POINTS) if star else 0.0)
	_say("spin", 0.5 * _age)
	_say("grown", grown)
	_say("gap", gap)
	_say("closing", 1.0 - 0.6 * gap / MOST if told else 0.0)
	_say("filled", lerpf(0.1, 0.75 if star else 0.4, _fill))
	_say("shown", _shown)


func _say(what: String, value: Variant) -> void:
	_mat.set_shader_parameter(what, value)


## The mark as a small picture beside words that say what it means (PadelHud), `r` the ring's radius: seen at an angle, as
## on the court. Drawn in every frame while a start card shows: from a mesh made once for its form and size (a polygon or
## a line drawn on its own gets new GL objects each time; client/README.md, "What draws in every frame").
static func picture(on: CanvasItem, at: Vector2, r: float, a_star: bool) -> void:
	var pixels := maxi(2, roundi(r * RoundShapes.pixels(on)))   # the ring's radius on the screen
	var key := pixels * 2 + int(a_star)   # a number: no new words in every frame
	if not _pictures.has(key):
		if _pictures.size() > 16:
			_pictures.clear()
		_pictures[key] = _picture_mesh(a_star, 1.0 / pixels)
	on.draw_mesh(_pictures[key] as ArrayMesh, null, Transform2D(0.0, Vector2(r, r), 0.0, at))


## The picture of a ring or a star whose ring's radius is 1: its form filled, its line, and the closing circle round it,
## each line with an edge that fades over `soft` (a pixel).
static func _picture_mesh(a_star: bool, soft: float) -> ArrayMesh:
	var col := Color("ffc93c") if a_star else Color("fff7e6")
	var form: Array[Vector2] = []
	var n := POINTS * 2 if a_star else 32
	for i in n:
		form.append(Vector2.from_angle(TAU * i / n + 0.2) * Vector2(1.0, 0.5) * ((TIP if i % 2 == 0 else NOTCH) if a_star else 1.0))
	var near: Array[Vector2] = []
	for i in 32:
		near.append(Vector2.from_angle(TAU * i / 32) * Vector2(1.0, 0.5) * (TIP + 0.25 if a_star else 1.5))
	var pts := PackedVector2Array([Vector2.ZERO])
	var cols := PackedColorArray([Color(col, 0.75 if a_star else 0.3)])
	var idx := PackedInt32Array()
	for i in n:   # the form, filled: a fan from its middle
		pts.append(form[i])
		cols.append(cols[0])
		idx.append_array([0, 1 + i, 1 + (i + 1) % n])
	outline(form, 0.1, soft, col, pts, cols, idx)
	outline(near, 0.05, soft, Color(col, 0.7), pts, cols, idx)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pts
	arrays[Mesh.ARRAY_COLOR] = cols
	arrays[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


## A closed line along `form`, `half` to each side of it and then fading over `soft`: four rings of points, pushed along
## the bisectors of the form's corners so that each side moves by as much. (The finger pad's court too: PadelPad.)
static func outline(form: Array[Vector2], half: float, soft: float, col: Color, pts: PackedVector2Array,
		cols: PackedColorArray, idx: PackedInt32Array) -> void:
	var n := form.size()
	var first := pts.size()
	for by: float in [-half - soft, -half, half, half + soft]:
		for i in n:
			var n1 := (form[i] - form[(i + n - 1) % n]).orthogonal().normalized()
			var n2 := (form[(i + 1) % n] - form[i]).orthogonal().normalized()
			var m := (n1 + n2).normalized()
			pts.append(form[i] + m * by / maxf(0.3, m.dot(n1)))
			cols.append(col if absf(by) <= half else Color(col, 0.0))
	for band in 3:
		var a := first + band * n
		for i in n:
			var j := (i + 1) % n
			idx.append_array([a + i, a + j, a + n + i, a + j, a + n + j, a + n + i])
