class_name ClassmateFx
extends Node3D
## A classmate's little extras (Classmates.dress adds one to each classmate):
##   - the antenna springs about its foot as the child moves: it lags and bobs on a step, a hop, a jump or a turn;
##   - the moves the bake lists (face.json looks.fx.moves) send up the pack's own shapes: hearts float up over the
##     bunny while a student pets it ("heart"), sparkles burst round the head at a star jump's top ("sparkle").
## The shapes' own nodes (looks.fx: heart, sparkle) are hidden inside the body and never shown; their copies live in the
## world a moment, face the camera and go. The teacher has the antenna's spring only.
##
## The bake's frame: +Y up, the front +Z, +X the character's left; a mesh's own frame is its bone's at bind (no turns).

const K := 330.0            ## the antenna's spring (1/s^2): it bobs about three times a second
const DAMP := 6.5           ## and settles (1/s)
const GAIN := 4.0           ## tilt speed (radians/s) per m/s its foot's speed changes across: it lags behind
const NOD := 6.0            ## and per m/s up or down: a hop or a jump nods it
const KICK := 5.0           ## radians/s: the most one frame's change gives it
const MAX_TILT := 0.42      ## radians
const TELEPORT := 5.0       ## m/s: faster is a jump of place (a seat taken), not a move
const STEP := 0.05          ## seconds: the spring's longest step (a longer frame runs in a few steps)
const STALL := 1.0          ## seconds: of a longer frame (a stall) the spring runs this much
const HEART_EVERY := 0.5    ## seconds between hearts
const HEART_S := 1.4        ## a heart's flight
const HEART_RISE := 0.42    ## metres
const SPARKS := 7           ## sparkles in a burst
const SPARK_AT := 0.28      ## seconds into the move (a star jump's top)
const SPARK_S := 0.8
const SPARK_OUT := 0.28     ## metres they fly out

var c: OfficeCharacter
var antenna: MeshInstance3D   ## the antenna (null: none)
var tilt := Vector2.ZERO      ## the antenna's tilt now: x back (-) or forward (+), y to its right (+) or left (-)
var shapes := {}              ## "heart" / "sparkle" -> {mesh, centre}: the pack's shapes
var moves := {}               ## move -> "heart" | "sparkle" (looks.fx.moves)
var _ant0 := Transform3D.IDENTITY
var _pivot := Vector3.ZERO    ## the antenna's foot, in its parent's frame
var _vel := Vector2.ZERO
var _last_p := Vector3.ZERO   ## the antenna's foot where _spring read it last
var _last_dt := 0.0           ## and that frame's time
var _have_last := false       ## _last_p is the last frame's
var _start_p := Vector3.ZERO  ## the foot as this frame started
var _started := false         ## _start_p is this frame's
var _last_v := Vector3.ZERO
var _bunny := Vector3(0.02, 0.0, 0.25)   ## the bunny from the student's place (looks.spots_m)
var _head_y := 0.0            ## the head's middle over the feet (looks.fx.head_m), metres; 0: none
var _head_r := 0.26
var _body := -2               ## the body bone (the head rides on it)
var _every := 0.0
var _side := 1.0
var _burst_in := -1.0
var _last_move := ""
var _live: Array[Dictionary] = []   ## {node, t, life, kind, from, to, spin, size}


## Finds the antenna and the shapes (looks.antenna, looks.fx) and hides the shapes' own nodes.
func setup(ch: OfficeCharacter) -> void:
	c = ch
	name = "ClassmateFx"
	var looks: Dictionary = c.info["looks"] if c.info.get("looks") is Dictionary else {}
	var a := String(looks.get("antenna", ""))
	antenna = c.model.find_child(a, true, false) as MeshInstance3D if not a.is_empty() and c.model != null else null
	if antenna != null and antenna.mesh != null:
		var box := antenna.get_aabb()
		_ant0 = antenna.transform
		_pivot = _ant0 * Vector3(box.get_center().x, box.position.y, box.get_center().z)   # the stem's foot
	else:
		antenna = null
	var fx: Dictionary = looks["fx"] if looks.get("fx") is Dictionary else {}
	for kind: String in ["heart", "sparkle"]:
		var f := String(fx.get(kind, ""))
		var n := c.model.find_child(f, true, false) as MeshInstance3D if not f.is_empty() and c.model != null else null
		if n != null and n.mesh != null:
			n.visible = false
			shapes[kind] = {"mesh": n.mesh, "centre": n.get_aabb().get_center()}
	if fx.get("moves") is Dictionary:
		for mv: Variant in fx["moves"]:
			if shapes.has(String(fx["moves"][mv])):
				moves[String(mv)] = String(fx["moves"][mv])
	var head: Variant = fx.get("head_m")
	if head is Array and (head as Array).size() == 2:
		_head_y = float(head[0])
		_head_r = float(head[1])
	var spots: Variant = looks.get("spots_m")
	var bunny: Variant = (spots as Dictionary).get("bunny") if spots is Dictionary else null
	var at: Variant = (bunny as Dictionary).get("at") if bunny is Dictionary else null
	if at is Array and (at as Array).size() == 2:
		_bunny = Vector3(-float(at[1]), 0.0, float(at[0]))   # [front, right]


## How many shapes are out now (of a kind: "heart", "sparkle"; "": all).
func live(kind := "") -> int:
	var k := 0
	for f: Dictionary in _live:
		if kind.is_empty() or String(f["kind"]) == kind:
			k += 1
	return k


func _enter_tree() -> void:
	if not get_tree().process_frame.is_connected(_frame_start):
		get_tree().process_frame.connect(_frame_start)


func _exit_tree() -> void:
	if get_tree().process_frame.is_connected(_frame_start):
		get_tree().process_frame.disconnect(_frame_start)
	_started = false
	_have_last = false


## The whole frame's time for all of it, a long frame's too: the spring, the hearts and the burst keep time with the
## world, however uneven its frames.
func _process(delta: float) -> void:
	if c == null:
		return
	_spring(delta)
	_moves(delta)
	_fly(delta)


## As a frame starts, everything the last frame moved is in place: where the antenna's foot is then (_spring).
func _frame_start() -> void:
	if _started:
		_have_last = false   # a frame went by without _spring: its last read is too old to measure a speed from
	var par := antenna.get_parent() as Node3D if antenna != null and antenna.is_inside_tree() else null
	_started = par != null
	if _started:
		_start_p = par.global_transform * _pivot


## The antenna: a damped spring, kicked when its foot's speed changes (in the head's own frame): it lags behind a
## start, swings on at a stop, nods on a hop.
## The foot moves twice in a frame: by the character's own moves (its walk, bob and lean: OfficeCharacter._process,
## before this node's) and by its bones' (the clip and the breath, on the bone the antenna rides), which land only as
## the frame ends. So here the foot is where this frame's own moves and the last frame's bones put it: from the last
## read to this frame's start it moved by the last frame's bones, in the last frame's time, and since then by this
## frame's own moves, in this frame's time. Each part goes over its own frame's time. Over one time, a long frame's
## bones, read in the short frame after it, would be a jump in speed that never happened: a push while it stands.
func _spring(delta: float) -> void:
	if antenna == null or delta <= 0.0 or not antenna.is_inside_tree():
		return
	var par := antenna.get_parent() as Node3D
	if par == null:
		return
	var xf := par.global_transform
	var p := xf * _pivot
	var v := Vector3.INF   # the first frame (or the first after a gap): no speed yet
	if _started and _have_last and _last_dt > 0.0:
		v = (_start_p - _last_p) / _last_dt + (p - _start_p) / delta
	_started = false
	_have_last = true
	_last_p = p
	_last_dt = delta
	if v.length() > TELEPORT:   # no speed yet, or a jump of place
		_last_v = Vector3.ZERO
	else:
		var dv := xf.basis.orthonormalized().inverse() * (v - _last_v)   # +y up, +z the front, +x its left
		_last_v = v
		_vel += Vector2(-GAIN * dv.z - NOD * dv.y, GAIN * dv.x).limit_length(KICK)
	var n := ceili(minf(delta, STALL) / STEP)
	var h := minf(delta, STALL) / float(n)
	for i in n:
		_vel += (-K * tilt - DAMP * _vel) * h
		tilt = (tilt + _vel * h).clamp(Vector2(-MAX_TILT, -MAX_TILT), Vector2(MAX_TILT, MAX_TILT))
	var b := Basis(Vector3.RIGHT, tilt.x) * Basis(Vector3.BACK, tilt.y)
	antenna.transform = Transform3D(b, _pivot - b * _pivot) * _ant0


## Hearts while a "heart" move plays; a burst of sparkles a moment into a "sparkle" move.
func _moves(delta: float) -> void:
	var kind := String(moves.get(c.move, ""))
	if c.move != _last_move:
		_last_move = c.move
		_every = 0.15
		_burst_in = SPARK_AT if kind == "sparkle" else -1.0
	if kind == "heart":
		_every -= delta
		if _every <= 0.0:
			_every = HEART_EVERY
			_heart()
	if _burst_in >= 0.0:
		_burst_in -= delta
		if _burst_in < 0.0:
			_burst()


## A heart from the bunny, up beside the head (a student petting it bends over it): on each side in turn.
func _heart() -> void:
	_side = -_side
	var j := Vector3(_side * (_head_r + 0.07) + randf_range(-0.03, 0.03), randf_range(0.26, 0.34), randf_range(-0.05, 0.05))
	var from := c.global_transform * (_bunny + j)
	var to := from + c.global_basis.orthonormalized() * Vector3(_side * randf_range(0.0, 0.06), HEART_RISE, randf_range(-0.05, 0.05))
	_spawn("heart", from, to, HEART_S, randf_range(-0.4, 0.4), randf_range(0.75, 1.1))


## Sparkles all round the head, flying out (the head where it is now: on its way up in a jump).
func _burst() -> void:
	var head := _head_now()
	var side := c.global_transform.basis.x.normalized()
	var up := c.global_transform.basis.y.normalized()
	for i in SPARKS:
		var a := TAU * (float(i) + randf_range(-0.2, 0.2)) / float(SPARKS) + 0.3
		var dir := (side * cos(a) + up * sin(a)).normalized()
		var from := head + dir * (_head_r + 0.04)
		_spawn("sparkle", from, from + dir * SPARK_OUT, SPARK_S * randf_range(0.85, 1.15), randf_range(-6.0, 6.0),
			randf_range(0.7, 1.2))


## The head's middle in the world now: on the body bone, as far over it as the bake has the head over the pelvis.
func _head_now() -> Vector3:
	var y := _head_y if _head_y > 0.0 else 0.75 * float(c.info.get("height_m", 1.0))
	var sk := c.skeleton
	if _body == -2:
		_body = sk.find_bone("body") if sk != null else -1
	if _body < 0:
		return c.global_transform * Vector3(0.0, y, 0.0)
	var rest := sk.get_bone_global_rest(_body).origin
	return sk.global_transform * (sk.get_bone_global_pose(_body) * Vector3(0.0, y - rest.y, 0.0))


func _spawn(kind: String, from: Vector3, to: Vector3, life: float, spin: float, size: float) -> void:
	if not shapes.has(kind):
		return
	var n := MeshInstance3D.new()
	n.mesh = shapes[kind]["mesh"]
	n.top_level = true
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.visible = false   # until it is placed
	add_child(n)
	_live.append({"node": n, "t": 0.0, "life": life, "kind": kind, "from": from, "to": to, "spin": spin, "size": size})


## The live ones: a heart rises and sways, a sparkle flies out and turns; each pops in and shrinks away at the end,
## facing the camera.
func _fly(delta: float) -> void:
	if _live.is_empty():
		return
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	var face := Basis.looking_at(cam.global_basis.z, cam.global_basis.y, true) if cam != null else c.global_basis.orthonormalized()
	var world := c.model.global_basis.get_scale().x if c.model != null and c.model.is_inside_tree() else 1.0
	var sway := c.global_basis.x.normalized()
	var keep: Array[Dictionary] = []
	for f: Dictionary in _live:
		var n: MeshInstance3D = f["node"]
		f["t"] = float(f["t"]) + delta
		var k := float(f["t"]) / float(f["life"])
		if k >= 1.0 or not is_instance_valid(n):
			if is_instance_valid(n):
				n.queue_free()
			continue
		var sparkle := String(f["kind"]) == "sparkle"
		var p := (f["from"] as Vector3).lerp(f["to"], 1.0 - pow(1.0 - k, 2.0) if sparkle else k)
		if not sparkle:
			p += sway * sin(k * TAU * 1.2) * 0.025
		var s := smoothstep(0.0, 0.18, k) * (1.0 - smoothstep(0.72, 1.0, k)) * float(f["size"]) * world
		var b := face * Basis(Vector3.BACK, float(f["spin"]) * float(f["t"])) * Basis.from_scale(Vector3.ONE * maxf(s, 0.001))
		n.global_transform = Transform3D(b, p - b * (shapes[f["kind"]]["centre"] as Vector3))
		n.visible = true
		keep.append(f)
	_live = keep
