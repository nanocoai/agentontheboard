class_name SoccerPitch
extends Node3D
## The pitch a match is drawn on. In the soccer club the stadium's layout gives it (worlds contract 6: the layout
## `soccer_stadium`'s `match_area`, spec/docs/packs.md "The soccer ground layout"; SoccerWorld keeps it as the node
## `pitch` with the area read as `area`), and its own ground has the grass, lines, goals and nets. Anywhere else this is
## a plain stand-in ground of the same size: the grass with its lines (one quad drawn with the club's turf, PitchTurf),
## the goals with their nets, the corner flags and the boards round it.
##
## The match's own frame (SoccerPlan, SoccerMatchView) is the area's: the centre spot at 0, x along the pitch toward
## goal B, y up, z across with +z the near touchline (the main camera's side); metres. anchor() places it.

const NET_SHADER := preload("res://app/soccer/match/soccer_net.gdshader")
const POST_R := 0.06

var plan: SoccerPlan
var turf: PitchTurf                     ## the grass's turf (its time of day, the blades), or null
var evening := false
var _nets: Array[ShaderMaterial] = []   ## [left goal, right goal]


## A match area: the layout's `match_area` as it is in the layout (arrays), or as SoccerWorld.read_area gives it
## (vectors), with the soccer club ground's own sizes for anything missing (the same defaults as SoccerWorld's, so
## the stand-in ground is the club's size): {centre (Vector3), size (Vector2: length, width between the lines' outer
## edges), yaw, goal (Vector3: width, height, depth), penalty_area, goal_area (Vector2: depth from the goal line,
## width), penalty_spot, centre_circle, run_off, line_width}.
static func read_area(m: Variant) -> Dictionary:
	var a: Dictionary = m if m is Dictionary else {}
	var g: Variant = a.get("goal")
	var goal := Vector3(2.4, 1.7, 1.0)
	if g is Vector3:
		goal = g
	elif g is Dictionary:
		goal = Vector3(float(g.get("width", 2.4)), float(g.get("height", 1.7)), float(g.get("depth", 1.0)))
	return {
		"centre": _v3(a.get("centre"), Vector3.ZERO),
		"size": _v2(a.get("size"), Vector2(30, 20)),
		"yaw": float(a.get("yaw", 0.0)),
		"goal": goal,
		"penalty_area": _v2(a.get("penalty_area"), Vector2(5.5, 11)),
		"goal_area": _v2(a.get("goal_area"), Vector2(2, 5)),
		"penalty_spot": float(a.get("penalty_spot", 4.0)),
		"centre_circle": float(a.get("centre_circle", 3.0)),
		"run_off": float(a.get("run_off", 1.5)),
		"line_width": float(a.get("line_width", 0.1)),
	}


## From the match's frame to the layout's: the area's centre, turned by its yaw.
static func anchor(area: Dictionary) -> Transform3D:
	var a := read_area(area)
	return Transform3D(Basis(Vector3.UP, float(a.yaw)), a.centre as Vector3)


static func _v3(v: Variant, d: Vector3) -> Vector3:
	if v is Vector3:
		return v
	return Vector3(float(v[0]), float(v[1]), float(v[2])) if v is Array and (v as Array).size() >= 3 else d


static func _v2(v: Variant, d: Vector2) -> Vector2:
	if v is Vector2:
		return v
	return Vector2(float(v[0]), float(v[1])) if v is Array and (v as Array).size() >= 2 else d


## Builds the stand-in pitch for the plan's sizes, by day or in the evening (under the arena's floodlights).
func setup(p: SoccerPlan, is_evening := false) -> void:
	plan = p
	evening = is_evening
	name = "Pitch"
	_grass()
	for side: float in [-1.0, 1.0]:
		_goal(side)
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			_flag(Vector3(sx * plan.L, 0.0, sz * plan.W))
	_boards()


## The net of the goal at x = side * L bulges where the ball went in (local: the ball in the match frame).
func hit_net(side: float, ball: Vector3, amount: float) -> void:
	var i := 0 if side < 0.0 else 1
	if i >= _nets.size():
		return
	# the goal's own frame: +x out of the pitch (the left goal is turned half round, so its z runs the other way)
	var m := _nets[i]
	m.set_shader_parameter("hit", Vector3(absf(ball.x) - plan.L, ball.y, ball.z if side > 0.0 else -ball.z))
	m.set_shader_parameter("amount", amount)


func _grass() -> void:
	var mi := MeshInstance3D.new()
	mi.name = "Grass"
	var q := PlaneMesh.new()
	q.size = Vector2(plan.L * 2.0 + (plan.run_off + 1.2) * 2.0, plan.W * 2.0 + (plan.run_off + 1.2) * 2.0)
	q.subdivide_width = 0
	q.subdivide_depth = 0
	mi.mesh = q
	if PitchTurf.available():
		turf = PitchTurf.new()
		turf.setup({"size": Vector2(plan.L, plan.W) * 2.0, "penalty_area": Vector2(plan.area_d, plan.area_w * 2.0),
			"goal_area": Vector2(plan.box_d, plan.box_w * 2.0), "penalty_spot": plan.spot_d,
			"centre_circle": plan.circle_r, "run_off": plan.run_off, "line_width": plan.line_w}, 1.0 if evening else 0.0)
		add_child(turf)
		mi.material_override = turf.material_for(Transform3D.IDENTITY)
	else:
		var plain := StandardMaterial3D.new()
		plain.albedo_color = Color(0.27, 0.52, 0.22)
		plain.roughness = 0.9
		mi.material_override = plain
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


## A goal at x = side * L: two posts and the bar (white), a frame at the back, and the net round it.
func _goal(side: float) -> void:
	var g := Node3D.new()
	g.name = "GoalL" if side < 0.0 else "GoalR"
	g.position = Vector3(side * plan.L, 0.0, 0.0)
	g.rotation.y = 0.0 if side > 0.0 else PI   # the goal's own +x points out of the pitch
	add_child(g)
	var white := StandardMaterial3D.new()
	white.albedo_color = Color(0.97, 0.97, 0.96)
	white.roughness = 0.35
	white.metallic = 0.1
	var dark := StandardMaterial3D.new()
	dark.albedo_color = Color(0.32, 0.34, 0.37)
	dark.roughness = 0.5
	var gw := plan.goal_w
	var gh := plan.goal_h
	var d := plan.net_d
	for sz: float in [-1.0, 1.0]:
		_bar(g, Vector3(POST_R, 0.0, sz * (gw + POST_R)), Vector3(POST_R, gh + POST_R, sz * (gw + POST_R)), POST_R, white)
		_bar(g, Vector3(POST_R, gh + POST_R, sz * (gw + POST_R)), Vector3(d, gh * 0.82, sz * (gw + POST_R)), 0.025, dark)
		_bar(g, Vector3(d, gh * 0.82, sz * (gw + POST_R)), Vector3(d, 0.0, sz * (gw + POST_R)), 0.025, dark)
		_bar(g, Vector3(POST_R, 0.02, sz * (gw + POST_R)), Vector3(d, 0.02, sz * (gw + POST_R)), 0.02, dark)
	_bar(g, Vector3(POST_R, gh + POST_R, -gw - POST_R * 2.0), Vector3(POST_R, gh + POST_R, gw + POST_R * 2.0), POST_R, white)
	_bar(g, Vector3(d, gh * 0.82, -gw - POST_R), Vector3(d, gh * 0.82, gw + POST_R), 0.025, dark)
	_bar(g, Vector3(d, 0.02, -gw - POST_R), Vector3(d, 0.02, gw + POST_R), 0.02, dark)
	# the net: back, sides and roof, as one mesh (its faces square to the goal's axes for the cord pattern)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var z0 := -gw - POST_R
	var z1 := gw + POST_R
	var x0 := POST_R * 2.0
	var top := gh + POST_R
	var back_h := gh * 0.82
	_quad(st, Vector3(d, 0.0, z0), Vector3(d, 0.0, z1), Vector3(d, back_h, z1), Vector3(d, back_h, z0), Vector3(1, 0, 0))
	for sz: float in [-1.0, 1.0]:
		var z := z0 if sz < 0.0 else z1
		_quad(st, Vector3(x0, 0.0, z), Vector3(d, 0.0, z), Vector3(d, back_h, z), Vector3(x0, top, z), Vector3(0, 0, sz))
	_quad(st, Vector3(x0, top, z0), Vector3(x0, top, z1), Vector3(d, back_h, z1), Vector3(d, back_h, z0), Vector3(0, 1, 0))
	var net := MeshInstance3D.new()
	net.name = "Net"
	net.mesh = st.commit()
	var nm := ShaderMaterial.new()
	nm.shader = NET_SHADER
	nm.set_shader_parameter("cell", clampf(plan.goal_h * 0.08, 0.1, 0.16))
	nm.set_shader_parameter("push_dir", Vector3(1, 0, 0))
	net.material_override = nm
	net.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	g.add_child(net)
	_nets.append(nm)


## A subdivided quad (so the net can bulge), corners a b c d, with its normal.
func _quad(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3) -> void:
	var steps := 6
	for i in steps:
		for j in steps:
			var u0 := float(i) / steps
			var u1 := float(i + 1) / steps
			var v0 := float(j) / steps
			var v1 := float(j + 1) / steps
			var p00 := a.lerp(b, u0).lerp(d.lerp(c, u0), v0)
			var p10 := a.lerp(b, u1).lerp(d.lerp(c, u1), v0)
			var p11 := a.lerp(b, u1).lerp(d.lerp(c, u1), v1)
			var p01 := a.lerp(b, u0).lerp(d.lerp(c, u0), v1)
			for p: Vector3 in [p00, p10, p11, p00, p11, p01]:
				st.set_normal(n)
				st.add_vertex(p)


func _bar(parent: Node3D, a: Vector3, b: Vector3, r: float, m: Material) -> void:
	var mi := MeshInstance3D.new()
	var cy := CylinderMesh.new()
	cy.top_radius = r
	cy.bottom_radius = r
	cy.height = a.distance_to(b)
	cy.radial_segments = 12
	cy.rings = 1
	mi.mesh = cy
	mi.material_override = m
	var up := (b - a).normalized()
	var side := up.cross(Vector3.FORWARD if absf(up.z) < 0.9 else Vector3.RIGHT).normalized()
	mi.transform = Transform3D(Basis(side, up, side.cross(up)).orthonormalized(), (a + b) * 0.5)
	parent.add_child(mi)


func _flag(at: Vector3) -> void:
	var pole := MeshInstance3D.new()
	var cy := CylinderMesh.new()
	cy.top_radius = 0.02
	cy.bottom_radius = 0.025
	cy.height = 1.5
	cy.radial_segments = 8
	pole.mesh = cy
	var pm := StandardMaterial3D.new()
	pm.albedo_color = Color(0.95, 0.95, 0.93)
	pole.material_override = pm
	pole.position = at + Vector3(0, 0.75, 0)
	add_child(pole)
	var flag := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(0.42, 0.3)
	flag.mesh = q
	var fm := StandardMaterial3D.new()
	fm.albedo_color = Color("ffcf3a")
	fm.cull_mode = BaseMaterial3D.CULL_DISABLED
	fm.roughness = 0.8
	flag.material_override = fm
	flag.position = at + Vector3(-signf(at.x) * 0.22, 1.33, 0)
	add_child(flag)


## Boards round the pitch, a little beyond the run-off: dark with a soft lit strip, as a stadium's LED boards.
func _boards() -> void:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color("1d2733")
	m.roughness = 0.6
	var lit := StandardMaterial3D.new()
	lit.albedo_color = Color("2e6bd8")
	lit.emission_enabled = true
	lit.emission = Color("3d7cf0")
	lit.emission_energy_multiplier = 0.8
	var h := 0.9
	var off := plan.run_off + 0.5
	for sz: float in [-1.0, 1.0]:
		var run := plan.L * 2.0 + 4.0
		_box(Vector3(run, h, 0.12), Vector3(0, h * 0.5, sz * (plan.W + off)), m)
		_box(Vector3(run, h * 0.62, 0.02), Vector3(0, h * 0.52, sz * (plan.W + off - 0.07)), lit)
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			var len2 := plan.W - plan.goal_w - 1.5
			var zc := sz * (plan.goal_w + 1.5 + len2 * 0.5)
			_box(Vector3(0.12, h, len2), Vector3(sx * (plan.L + off + 0.5), h * 0.5, zc), m)


func _box(size: Vector3, pos: Vector3, m: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = size
	mi.mesh = b
	mi.material_override = m
	mi.position = pos
	add_child(mi)
	return mi
