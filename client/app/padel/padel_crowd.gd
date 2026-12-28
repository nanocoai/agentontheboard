class_name PadelCrowd
extends Node3D
## The crowd around the padel court, as the reference game draws it: two rows behind the far glass facing the court,
## and one row in front, seen from the back. Pastel shirts, a few signs on sticks; they bob, look at the ball, jump
## with the wave, cheer the big points and go wild at the end. Made of simple shapes, all of a kind in one draw.

const PASTEL := ["#f4b9a0", "#a9cde6", "#f2d27a", "#9cc39a", "#c9b8e0", "#f0a8c0", "#b5dccd", "#f6c58f"]
const SKINS := ["#f3d2b8", "#e8c09c", "#d9a77f", "#f6dcc8", "#c98f6a"]
const HAIRS := ["#4a3426", "#2f2a26", "#8a5a3a", "#d9a441", "#6b3e2e", "#3b3b48"]
## The office's signs; a club's are its own (WorldWords.PADEL_SIGNS).
const TOP_SIGNS := {1: "LGTM", 4: "Ship it!", 7: "Review my PR", 10: "+1", 13: "Merge it!", 16: "Go!"}
const BOTTOM_SIGNS := {1: "Go!", 4: "0 waits!", 7: "Review my PR", 10: "Ship it!"}
const GREEN_SIGNS := ["LGTM", "Ship it!"]
const CLUB_COLOURS := ["#0c7f91", "#ef6747", "#fbbb44", "#305f96", "#ede8d6", "#248987", "#174563", "#dd5372"]

var people: Array[Dictionary] = []    ## {pos (feet), x_px (for the wave), facing (+1 faces +Z), ph, scale, sign}
var _bodies: MultiMesh
var _heads: MultiMesh
var _hair: MultiMesh
var _arms: MultiMesh
var _eyes: MultiMesh
var _signs: Array[Node3D] = []
var _sign_labels: Array[Label3D] = []


static func hsh(i: float) -> float:
	var v := sin(127.1 * i + 311.7) * 43758.5453
	return v - floorf(v)


## Places the rows: `far_z` / `near_z` the rows' depth (metres), `to_x` turns a reference-game x into metres.
func build(far_z: float, near_z: float, to_x: Callable, robots := {}) -> void:
	people.clear()
	var club := WorldWords.is_club()
	var top: Dictionary = WorldWords.PADEL_SIGNS["top"] if club else TOP_SIGNS
	var bottom: Dictionary = WorldWords.PADEL_SIGNS["bottom"] if club else BOTTOM_SIGNS
	for i in 17:
		var x := 64.0 + 52.0 * i + (hsh(i) - 0.5) * 10.0
		people.append({"pos": Vector3(float(to_x.call(x)), 0.55, far_z), "x_px": x, "facing": 1.0, "ph": hsh(i + 9) * 6.28,
			"scale": 0.92 + hsh(i + 3) * 0.16, "shirt": PASTEL[i % 8], "skin": SKINS[(3 * i) % 5], "hair": HAIRS[(5 * i) % 6],
			"sign": top.get(i, "")})
	for i in 16:
		var x := 90.0 + 52.0 * i + (hsh(i + 80) - 0.5) * 10.0
		people.append({"pos": Vector3(float(to_x.call(x)), 1.1, far_z - 1.05), "x_px": x, "facing": 1.0, "ph": hsh(i + 90) * 6.28,
			"scale": 0.9 + hsh(i + 23) * 0.16, "shirt": PASTEL[(i + 5) % 8], "skin": SKINS[(2 * i + 1) % 5],
			"hair": HAIRS[(3 * i + 2) % 6], "sign": ""})
	for i in 13:
		var x := 40.0 + 58.0 * i + (hsh(i + 40) - 0.5) * 10.0
		people.append({"pos": Vector3(float(to_x.call(x)), -0.45, near_z), "x_px": x, "facing": -1.0, "ph": hsh(i + 60) * 6.28,
			"scale": 0.94 + hsh(i + 33) * 0.1, "shirt": PASTEL[(i + 3) % 8], "skin": SKINS[(2 * i) % 5],
			"hair": HAIRS[(4 * i + 1) % 6], "sign": bottom.get(i, "")})
	var bots := not robots.is_empty()
	_bodies = _mm(robots.body if bots else _capsule(0.21, 0.78), people.size(), 0.85)
	_heads = _mm(robots.helmet if bots else _sphere(0.17), people.size(), 0.6)
	_hair = _mm(robots.visor if bots else _sphere(0.18, true), people.size(), 0.9)
	_arms = _mm(robots.arm if bots else _capsule(0.055, 0.5), people.size() * 2, 0.7)
	var eyes := Color(0.09, 0.07, 0.06) if not bots else Color(0.35, 1, 1)
	_eyes = _mm(_sphere(0.024), people.size() * 2, 0.4, eyes)
	for i in people.size():
		var p: Dictionary = people[i]
		var skin := Color(String(p.skin))
		var shirt := Color(String(p.shirt))
		var top_colour := Color(String(p.hair))
		if bots:
			p.scale *= 0.84
			skin = Color.WHITE
			shirt = Color(CLUB_COLOURS[i % CLUB_COLOURS.size()]).srgb_to_linear()
			top_colour = Color(CLUB_COLOURS[(i * 5 + 3) % CLUB_COLOURS.size()]).srgb_to_linear()
		_bodies.set_instance_color(i, shirt)
		_heads.set_instance_color(i, skin)
		_hair.set_instance_color(i, top_colour)
		_arms.set_instance_color(i * 2, skin)
		_arms.set_instance_color(i * 2 + 1, skin)
		_eyes.set_instance_color(i * 2, eyes)
		_eyes.set_instance_color(i * 2 + 1, eyes)
		if not String(p.sign).is_empty():
			_add_sign(i, String(p.sign))


## Names the players on the two "Go …!" signs.
func set_names(left: String, right: String) -> void:
	for i in people.size():
		var p: Dictionary = people[i]
		var l: Label3D = p.get("label")
		if l == null:
			continue
		if i == 16:
			l.text = WorldWords.sentence(Hebrew.say("Go %s!") % WorldWords.name_in(left))
		elif i == 34:
			l.text = WorldWords.sentence(Hebrew.say("Go %s!") % WorldWords.name_in(right))


func _add_sign(i: int, text: String) -> void:
	var root := Node3D.new()
	add_child(root)
	var stick := MeshInstance3D.new()
	var sb := BoxMesh.new()
	sb.size = Vector3(0.03, 0.5, 0.03)
	stick.mesh = sb
	var sm := StandardMaterial3D.new()
	sm.albedo_color = Color("8f623d")
	stick.material_override = sm
	stick.position = Vector3(0, -0.25, 0)
	root.add_child(stick)
	var board := MeshInstance3D.new()
	var bb := BoxMesh.new()
	var message := Hebrew.say(text)
	var w := maxf(0.5, message.length() * 0.085 + 0.18)
	bb.size = Vector3(w, 0.26, 0.025)
	board.mesh = bb
	var bm := StandardMaterial3D.new()
	bm.albedo_color = Color("fffaf2")
	bm.roughness = 0.8
	board.material_override = bm
	board.position = Vector3(0, 0.1, 0)
	root.add_child(board)
	var l := Label3D.new()
	l.text = message
	l.font = Ui.font(800)
	l.font_size = 64
	l.pixel_size = 0.0026
	l.outline_size = 0
	l.modulate = Color("2f6b3a") if text in GREEN_SIGNS or text in WorldWords.PADEL_SIGNS_GREEN else Color("c9643a")
	l.position = Vector3(0, 0.1, 0.016 * float(people[i].facing))
	l.rotation.y = 0.0 if float(people[i].facing) > 0.0 else PI
	l.double_sided = false
	l.shaded = false
	root.add_child(l)
	people[i]["label"] = l
	people[i]["sign_node"] = root


func _mm(mesh: Mesh, n: int, rough: float, colour := Color.WHITE) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = n
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.albedo_color = colour
	m.roughness = rough
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	add_child(mi)
	return mm


static func _capsule(r: float, h: float) -> Mesh:
	var c := CapsuleMesh.new()
	c.radius = r
	c.height = h
	c.radial_segments = 12
	c.rings = 4
	return c


static func _sphere(r: float, half := false) -> Mesh:
	var s := SphereMesh.new()
	s.radius = r
	s.height = r * 2.0
	s.radial_segments = 14
	s.rings = 7
	s.is_hemisphere = half
	if half:
		s.height = r
	return s


## Moves everyone. t: game time; cheer: how loud (0 quiet, 1+ a big point); wave_x: the wave's reference-game x
## (or < -500 when there is none); end_t: seconds since the match ended (< 0 while it runs); ball: where to look.
func update(t: float, cheer: float, wave_x: float, end_t: float, ball: Vector3) -> void:
	if _bodies == null:
		return
	for i in people.size():
		var p: Dictionary = people[i]
		var ph := float(p.ph)
		var j := 0.0
		var up := false
		if wave_x > -500.0:
			var d := absf(float(p.x_px) - wave_x)
			if d < 90.0:
				var w := cos(d / 90.0 * PI / 2.0)
				j = maxf(j, w)
				up = up or w > 0.35
		if cheer > 0.0:
			j = maxf(j, absf(sin(9.0 * t + ph)) * minf(1.0, cheer) * 0.6)
			up = up or (cheer > 0.5 and sin(4.0 * t + ph) > 0.0)
		if end_t > 0.3:
			j = maxf(j, absf(sin(8.0 * t + ph)) * 0.7)
			up = true
		var bob := sin(2.0 * t + ph) * 0.04
		var sc := float(p.scale)
		var facing := float(p.facing)
		var base: Vector3 = p.pos
		var feet := base + Vector3(0, j * 0.3 + bob * 0.15, 0)
		var look := clampf((ball.x - base.x) / 4.8, -1.0, 1.0)
		var yaw := (0.0 if facing > 0.0 else PI) + look * 0.35 * facing
		var b := Basis(Vector3.UP, yaw).scaled(Vector3(sc, sc * (1.0 + bob * 0.3), sc))
		_bodies.set_instance_transform(i, Transform3D(b, feet + Vector3(0, 0.6 * sc, 0)))
		var head := feet + Vector3(0, 1.17 * sc, 0)
		_heads.set_instance_transform(i, Transform3D(b, head))
		_hair.set_instance_transform(i, Transform3D(b.rotated(b.x.normalized(), -0.25 * facing), head + Vector3(0, 0.035 * sc, 0)))
		var fwd := Basis(Vector3.UP, yaw) * Vector3(0, 0, 1)
		var right := Basis(Vector3.UP, yaw) * Vector3(1, 0, 0)
		for e in 2:
			var ex := (-1.0 if e == 0 else 1.0) * 0.062 * sc
			var ep := head + right * ex + fwd * 0.15 * sc + Vector3(0, 0.02 * sc, 0) + right * look * 0.02
			_eyes.set_instance_transform(i * 2 + e, Transform3D(Basis().scaled(Vector3(sc, sc * 1.25, sc)), ep))
		for a in 2:
			var s := -1.0 if a == 0 else 1.0
			var shoulder := feet + Vector3(0, 0.86 * sc, 0) + right * s * 0.23 * sc
			var ang := (2.6 + sin(t * 10.0 + ph) * 0.2) if up else 0.25
			var ab := Basis(Vector3.UP, yaw) * Basis(Vector3(0, 0, 1), s * ang)
			var arm_c := shoulder + ab * Vector3(0, -0.22 * sc, 0)
			_arms.set_instance_transform(i * 2 + a, Transform3D(ab.scaled(Vector3(sc, sc, sc)), arm_c))
		var sn: Node3D = p.get("sign_node")
		if sn != null:
			var lift := 0.7 if up else 0.5
			sn.position = feet + Vector3(0, (1.17 + lift + 0.25) * sc, 0) + fwd * 0.05
			sn.rotation = Vector3(0, yaw, sin(3.0 * t + ph) * 0.06)
