class_name OfficePet
extends Node3D
## A person's pet (the feed's avatar.companion): a pack character of kind "pet" (8 bones; idle, walk, sit and the
## tricks jump and snap) that follows its person round the office, as the web office's dog does. While its person
## works at their desk it waits at the desk's front corner, where the camera sees it (the web's spot); anywhere
## else it waits a step behind them on the way they came. When they walk it trots after them along their own path,
## a little behind. Every 7.6 s while it waits it does a trick (jump, then snap, in turn) and then says one of its
## pack's lines (lines.trick). While its person sleeps it sits.
## A shop pet with no skeleton (an item's own model) follows the same way and moves as a whole, as the web's model
## pets do: a hop while it walks, a small breath while it waits. One that stays (def.stays: the web's parrot) waits
## at the front corner of its person's own desk wherever they are.

signal said(text: String, seconds: float)

const TRICK_EVERY := 7.6          ## seconds between tricks while it waits (the web's dog)
const FIRST_TRICK := 3.0
const LINE_AT := {"jump": 0.96, "snap": 0.7}   ## when the line comes, from the start of the trick
const LINE_SECONDS := 3.2
const CORNER_OUT := 0.15          ## the desk spot: this far beyond the desk's end ...
const FRONT_OUT := 0.22           ## ... and this far past its front (the web's spot by a standard desk)
const GAP_OUT := 0.6              ## the way round the desk's end keeps this far from it (clear of a floor item there)
const BEHIND := 0.8               ## m behind its person, on the way they came, away from a desk
const TRAIL_GAP := 0.9            ## m behind its person along their path while they walk
const TRAIL_STEP := 0.25          ## their path is kept as a point every this many m
const NEAR := 0.12
const CATCH_UP := 3.0             ## speed = CATCH_UP x the distance still to go, up to TROT_MAX (m/s)
const TROT_MAX := 3.2
const XFADE := 0.18
const STRAIGHT_M := 3.0           ## closer than this the pet walks straight; further, by the office's routes
const DESK_MARGIN := 0.08         ## a straight walk keeps at least this far from its person's desk
const TOO_FAR := 14.0             ## further than this from its person (or on another floor while they stay): it pops over

var person: OfficeCharacter
var def: Dictionary = {}
var info: Dictionary = {}         ## the pet's bake info (face.json): clips, pet numbers
var ref := ""                     ## <pack>:<id>, as the feed names it
var model: Node3D
var anim: AnimationPlayer
var move := ""
var lines := PackedStringArray()
var tricks := PackedStringArray(["jump", "snap"])
var stays := false                ## it waits at its person's desk and does not follow (def.stays)
## How the office walks from one point to another (Office.route); straight lines without it.
var route_fn: Callable
## The desk at a seat (Office.desk_at): {position, size}, or {} (no desk there).
var desk_fn: Callable
var _walk_len := 0.4
var _trick_len: Dictionary = {}
var _steps := PackedVector3Array()   ## where its person walked lately (a point every TRAIL_STEP), oldest first
var _trail := PackedVector3Array()   ## while they walk: the way to follow, from the pet to them
var _path := PackedVector3Array()    ## while they stand: the way to the waiting spot
var _spot := Vector3.INF             ## the waiting spot _path leads to
var _plan := PackedVector3Array()    ## the last desk plan: the way round the desk's end to its corner
var _plan_rect := Rect2()            ## that desk's footprint (x, z), a little grown; empty when there is no desk
var _side := 0.0                     ## which end of the desk: 1 its person's right, -1 their left, 0 not chosen
var _desk_id := ""                   ## the seat _desk belongs to
var _desk: Dictionary = {}           ## the desk at its person's seat (desk_fn), kept while the seat stays
var _speed := 0.0
var _move_t := 0.0
var _next_trick := FIRST_TRICK
var _tricks_done := 0
var _line_in := -1.0
var _shown := false
var _away := 0.0                     ## seconds left out of sight after a pop
var _moving := false                 ## it moved this frame (a model pet hops)
var _hop_t := 0.0
var _tween: Tween


## `clean`: the model comes from a downloaded pack; PackSafety cleans it before it joins the tree.
func setup(follow: OfficeCharacter, pet_ref: String, char_def: Dictionary, pack_dir: String, scene: PackedScene,
		clean := false) -> bool:
	person = follow
	ref = pet_ref
	def = char_def
	name = "pet_" + follow.person_id.validate_node_name()
	if scene == null:
		push_error("pet: cannot load %s" % def.get("model"))
		return false
	var inst := scene.instantiate()
	if clean:
		var r := PackSafety.clean(inst)
		if not r["ok"]:
			push_warning("pet: %s is not used: %s" % [def.get("model"), ", ".join(r["removed"])])
			inst.free()
			return false
	model = inst as Node3D
	if model == null:
		push_error("pet: %s is not a 3D scene" % def.get("model"))
		inst.free()
		return false
	add_child(model)
	var players := model.find_children("*", "AnimationPlayer", true, false)
	anim = players[0] as AnimationPlayer if not players.is_empty() else null   # a shop item's model has none
	if def.has("face"):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(pack_dir.path_join(String(def["face"]))))
		if typeof(parsed) == TYPE_DICTIONARY:
			info = parsed
	var said_lines: Variant = def.get("lines", {}).get("trick", []) if typeof(def.get("lines")) == TYPE_DICTIONARY else []
	if typeof(said_lines) == TYPE_ARRAY:
		for l: Variant in said_lines:
			if typeof(l) == TYPE_STRING and not String(l).strip_edges().is_empty():
				lines.append(WorldWords.of(String(l).strip_edges()).left(80))   # a club's words in a club
	var t: Variant = info.get("pet", {}).get("tricks", [])
	if typeof(t) == TYPE_ARRAY and not (t as Array).is_empty():
		tricks = PackedStringArray(t)
	stays = bool(def.get("stays", false))
	_setup_animation()
	if anim == null:
		tricks = PackedStringArray()   # a model with no clips does no tricks
	_setup_materials()
	visible = false
	scale = Vector3(0.01, 0.01, 0.01)
	_play("idle")
	return true


func _setup_animation() -> void:
	if anim == null:
		return
	var lib := anim.get_animation_library(&"")
	if lib == null:
		return
	var clips: Dictionary = info.get("clips", {})
	for n in lib.get_animation_list():
		var a := lib.get_animation(n)
		a.loop_mode = Animation.LOOP_LINEAR if bool(clips.get(String(n), {}).get("loop", not String(n) in tricks)) \
			else Animation.LOOP_NONE
		if String(n) in tricks:
			_trick_len[String(n)] = a.length
		if String(n) == "walk":
			_walk_len = a.length
	var keep := PackedStringArray()
	for m in tricks:
		if lib.has_animation(m):
			keep.append(m)
	tricks = keep


func _setup_materials() -> void:
	for mi: MeshInstance3D in model.find_children("*", "MeshInstance3D", true, false):
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		for s in mi.get_surface_override_material_count():
			var m := upgraded_material(mi.mesh.surface_get_material(s))
			if m != null:
				mi.set_surface_override_material(s, m)


## The material a pet draws a model surface with, for its own one (`src`): the bots' plastic look for a plastic
## shell ("body"), a soft, matte look for fur. Null when it keeps its own (not a StandardMaterial3D). Static, so
## that the office builds its pipelines before the pet appears (decision 81).
static func upgraded_material(src: Material) -> StandardMaterial3D:
	if not (src is StandardMaterial3D):
		return null
	var m := (src as StandardMaterial3D).duplicate() as StandardMaterial3D
	m.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if m.resource_name == "body":
		m.roughness = clampf(m.roughness, 0.42, 0.7)
		m.metallic = 0.0
		m.rim_enabled = true
		m.rim = 0.18
		m.rim_tint = 0.6
		m.clearcoat_enabled = true
		m.clearcoat = 0.25
		m.clearcoat_roughness = 0.35
	elif m.resource_name == "fur":
		m.roughness = maxf(m.roughness, 0.8)
		m.metallic = 0.0
		m.rim_enabled = true
		m.rim = 0.35
		m.rim_tint = 0.8
	return m


## The top of the pet above its feet in metres (a speech bubble sits over it).
func head_top() -> float:
	return clampf(float(info.get("bodyTop_m", def.get("height_m", 0.6))), 0.2, 1.5)


## True while it is in the office and in sight (not before its person has landed, not while it pops over).
func shown() -> bool:
	return _shown


## Leaves with its person: shrinks away after `delay` seconds, then is freed.
func leave(delay := 0.0) -> void:
	set_process(false)
	if _tween:
		_tween.kill()
	_tween = create_tween()
	if delay > 0.0:
		_tween.tween_interval(delay)
	_tween.tween_property(self, "scale", Vector3(0.01, 0.01, 0.01), 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
	_tween.tween_callback(queue_free)


func _play(m: String) -> void:
	if anim == null or m == move:
		return
	if not anim.has_animation(m):
		m = "idle"
	move = m
	_move_t = 0.0
	anim.speed_scale = 1.0
	anim.play(m, XFADE)


func _process(delta: float) -> void:
	if person == null or not is_instance_valid(person) or not person.is_inside_tree():
		return
	if not _shown:
		_away -= delta
		if _away > 0.0 or person.dropping():
			return   # popping over, or its person still falls in from the sky (the pet waits on the ground)
		_appear()
		return
	_move_t += delta
	_hop_t += delta
	_bob()
	if stays:
		_stay(delta)
		return
	var walking := person.is_walking()
	if walking:
		_record_steps()
	var tricking := move in tricks and _move_t < float(_trick_len.get(move, 0.0))
	if move in tricks and not tricking:
		_play(_rest_move())
	if _too_far():
		_pop_over()
		return
	if not tricking:
		_step(delta, walking)
	# a trick now and then while it waits by its person (the clock runs only while it waits; never while they sleep)
	if not walking and move != "walk":
		_next_trick -= delta
	if _next_trick <= 0.0 and not walking and move != "walk" and not person.asleep and not tricks.is_empty():
		_next_trick = TRICK_EVERY
		var trick := tricks[_tricks_done % tricks.size()]
		_tricks_done += 1
		_play(trick)
		_line_in = float(LINE_AT.get(trick, float(_trick_len.get(trick, 0.6)) + 0.08))
		Bench.trace("pet %s %s" % [person.person_id, trick])
	if _line_in > 0.0:
		_line_in -= delta
		if _line_in <= 0.0 and not lines.is_empty():
			said.emit(lines[randi() % lines.size()], LINE_SECONDS)


## One frame of following: along its person's path while they walk, to its waiting spot when they stand.
func _step(delta: float, walking: bool) -> void:
	var goal: Vector3
	var left := 0.0
	if walking:
		_spot = Vector3.INF
		_side = 0.0
		_path = PackedVector3Array()
		while _trail.size() > 1 and _flat(global_position, _trail[0]) < NEAR:
			_trail.remove_at(0)
		# when its person's path comes back past the pet, it skips the loop
		for j in range(_trail.size() - 1, 0, -1):
			if _flat(global_position, _trail[j]) < 0.3 and absf(_trail[j].y - global_position.y) < 0.3:
				_trail = _trail.slice(j)
				break
		goal = _trail[0] if not _trail.is_empty() else person.global_position
		left = _flat(global_position, goal) + _trail_length() - TRAIL_GAP
	else:
		_trail = PackedVector3Array()
		var plan := _wait_plan()
		var spot := plan[plan.size() - 1]
		if not _spot.is_finite() or _flat(spot, _spot) > 0.4:
			_spot = spot
			_path = _approach(plan)
		while _path.size() > 1 and _flat(global_position, _path[0]) < NEAR:
			_path.remove_at(0)
		if _path.is_empty():
			_path = PackedVector3Array([_spot])
		goal = _path[0]
		left = _path_length()
	var to := Vector3(goal.x - global_position.x, 0.0, goal.z - global_position.z)
	var d := to.length()
	if left <= NEAR or d < 0.0001:
		if not walking:
			global_position.y = goal.y
		_speed = 0.0
		_moving = false
		if move != _rest_move():
			_play(_rest_move())
		_face_towards(delta, person.global_position, 4.0)
		return
	var v := minf(left * CATCH_UP, TROT_MAX)
	var step := minf(d, v * delta)
	global_position += to / d * step
	global_position.y = lerpf(global_position.y, goal.y, minf(1.0, step / maxf(d, 0.001)))
	_speed = v
	_moving = true
	if move != "walk":
		_play("walk")
	# the trot's pace follows the speed (the web's dog: 6 + 3 x speed radians a second; the clip is one cycle at full pace)
	if anim != null:
		anim.speed_scale = (6.0 + 3.0 * minf(v, 3.0)) * _walk_len / TAU
	_face_towards(delta, goal, 8.0)


## A pet with no clips (a shop item's own model) moves as a whole, as the web's model pets do: a hop while it
## walks, a small breath while it waits.
func _bob() -> void:
	if anim != null or model == null:
		return
	model.position.y = absf(sin(_hop_t * 10.0)) * 0.05 if _moving else sin(_hop_t * 2.5) * 0.01


## A pet that stays: at the front corner of its person's own desk wherever they are (the web's parrot); it turns
## to them while they are near.
func _stay(delta: float) -> void:
	_moving = false
	var spot := seat_spot()
	if not spot.is_finite():
		return
	if _flat(global_position, spot) > 0.05 or absf(global_position.y - spot.y) > 0.05:
		global_position = spot   # its person moved to another seat: the pet is at the new desk
	if _flat(global_position, person.global_position) < 4.0:
		_face_towards(delta, person.global_position, 4.0)


## The front corner of its person's own desk (from their seat, wherever they are now), the spot on their right
## when the seat has no desk; INF while they have no seat.
func seat_spot() -> Vector3:
	var seat: Variant = person.get_meta("seat", null)
	if typeof(seat) != TYPE_DICTIONARY:
		return Vector3.INF
	var home: Vector3 = (seat as Dictionary).get("position", Vector3.INF)
	if not home.is_finite():
		return Vector3.INF
	var yaw := float((seat as Dictionary).get("facing", 0.0))
	var desk: Dictionary = desk_fn.call(String(person.get_meta("seat_id", ""))) if desk_fn.is_valid() else {}
	if desk.is_empty():
		return home + _right(yaw) * BEHIND
	var plan := _desk_plan(home, yaw, desk, 1.0)
	return plan[plan.size() - 1]


func _face_towards(delta: float, p: Vector3, rate: float) -> void:
	var to := p - global_position
	if Vector2(to.x, to.z).length() > 0.05:
		rotation.y = lerp_angle(rotation.y, atan2(to.x, to.z), minf(1.0, delta * rate))


func _rest_move() -> String:
	return "sit" if person.asleep and anim != null and anim.has_animation("sit") else "idle"


# --- where it waits ---------------------------------------------------------------------------------------------

## The way to the waiting spot, ending at it: at its person's desk, round the desk's end to its front corner;
## anywhere else, one point, a step behind them on the way they came.
func _wait_plan() -> PackedVector3Array:
	var p := person.global_position
	var yaw := person.face_dir if person.settle_turn else person.rotation.y
	var desk := _home_desk(p)
	if not desk.is_empty():
		if _side == 0.0:
			_side = 1.0 if (global_position - p).dot(_right(yaw)) >= -0.3 else -1.0
		_plan = _desk_plan(p, yaw, desk, _side)
		var c: Vector3 = desk["position"]
		var size: Vector3 = desk["size"]
		_plan_rect = Rect2(c.x - size.x / 2.0, c.z - size.z / 2.0, size.x, size.z).grow(DESK_MARGIN)
		return _plan
	_plan = PackedVector3Array()
	_plan_rect = Rect2()
	return PackedVector3Array([_behind(p, yaw)])


## The desk at its person's seat when they stand there: {position, size}, or {}.
func _home_desk(p: Vector3) -> Dictionary:
	if not desk_fn.is_valid() or not person.has_meta("seat"):
		return {}
	var seat: Variant = person.get_meta("seat")
	var home: Vector3 = (seat as Dictionary).get("position", Vector3.INF) if typeof(seat) == TYPE_DICTIONARY else Vector3.INF
	if not home.is_finite() or _flat(home, p) > 0.6:
		return {}
	var id := String(person.get_meta("seat_id", ""))
	if id != _desk_id:
		_desk_id = id
		_desk = desk_fn.call(id)
	return _desk


## Round the end of the desk (on side `sgn` of its person) to the desk's front corner, the web's spot: along their
## lane to beside the desk's end, past the desk's front, to the corner. In their frame: s to their right, f ahead.
func _desk_plan(p: Vector3, yaw: float, desk: Dictionary, sgn: float) -> PackedVector3Array:
	var right := _right(yaw)
	var fwd := Vector3(sin(yaw), 0.0, cos(yaw))
	var c: Vector3 = desk["position"]
	var size: Vector3 = desk["size"]
	var ds := (c - p).dot(right)
	var df := (c - p).dot(fwd)
	var half_w := absf(right.x) * size.x / 2.0 + absf(right.z) * size.z / 2.0
	var half_d := absf(fwd.x) * size.x / 2.0 + absf(fwd.z) * size.z / 2.0
	var end := ds + sgn * half_w
	var front := df + half_d + FRONT_OUT
	return PackedVector3Array([p + right * (end + sgn * GAP_OUT), p + right * (end + sgn * GAP_OUT) + fwd * front,
		p + right * (end + sgn * CORNER_OUT) + fwd * front])


## A step behind its person on the way they came (their last steps), or straight behind them.
func _behind(p: Vector3, yaw: float) -> Vector3:
	var back := BEHIND
	var last := p
	for i in range(_steps.size() - 1, -1, -1):
		var q := _steps[i]
		var d := _flat(last, q)
		if d >= back:
			return last.lerp(q, back / d)
		back -= d
		last = q
	if _steps.size() >= 2 and back < BEHIND - 0.3:
		return last
	return p - Vector3(sin(yaw), 0.0, cos(yaw)) * BEHIND


## The way from where the pet is to the plan's spot: from the furthest point of the plan it can walk to straight
## (near, and not across the desk); by the office's routes to the plan's start when it can reach none.
func _approach(plan: PackedVector3Array) -> PackedVector3Array:
	var here := global_position
	for i in range(plan.size() - 1, -1, -1):
		if _flat(here, plan[i]) <= STRAIGHT_M and not _hits_desk(here, plan[i]):
			return plan.slice(i)
	return _route_to(plan[0]) + plan.slice(1)


## The way from the pet to its person when they walk off: straight when it can; back round the desk it waited at
## (from the first point of the desk's way it can reach straight), then in their footsteps; else by the office's
## routes. (Without `to`: the caller adds its person's position.)
func _way_back(to: Vector3) -> PackedVector3Array:
	var here := global_position
	if _flat(here, to) <= STRAIGHT_M and not _hits_desk(here, to):
		return PackedVector3Array()
	for i in _plan.size() - 1:   # the lane beside the desk's end, then past the desk's front
		if _flat(here, _plan[i]) <= STRAIGHT_M and not _hits_desk(here, _plan[i]):
			var out := PackedVector3Array()
			for k in range(i, -1, -1):
				out.append(_plan[k])
			return out
	return _route_to(to)


## True when a straight walk from a to b passes over its person's desk (the last desk plan's), checked every 0.1 m.
func _hits_desk(a: Vector3, b: Vector3) -> bool:
	if not _plan_rect.has_area():
		return false
	var n := maxi(1, ceili(_flat(a, b) / 0.1))
	for i in n + 1:
		var q := a.lerp(b, float(i) / n)
		if _plan_rect.has_point(Vector2(q.x, q.z)):
			return true
	return false


func _right(yaw: float) -> Vector3:
	return Vector3(-cos(yaw), 0.0, sin(yaw))


func _route_to(to: Vector3) -> PackedVector3Array:
	if route_fn.is_valid():
		var r: PackedVector3Array = route_fn.call(global_position, to)
		if not r.is_empty():
			return r
	return PackedVector3Array([to])


# --- following ------------------------------------------------------------------------------------------------

## Keeps the way its person walks. The pet's own way to them comes first (_way_back).
func _record_steps() -> void:
	var p := person.global_position
	if _trail.is_empty():
		_steps = PackedVector3Array()
		_trail = _way_back(p)
		_trail.append(p)
	if _steps.is_empty() or _steps[_steps.size() - 1].distance_to(p) >= TRAIL_STEP:
		_steps.append(p)
		if _steps.size() > 40:
			_steps.remove_at(0)
	if _trail[_trail.size() - 1].distance_to(p) >= TRAIL_STEP:
		_trail.append(p)
		if _trail.size() > 400:
			_trail.remove_at(0)


func _trail_length() -> float:
	var length := 0.0
	for k in _trail.size():
		length += _trail[k].distance_to(_trail[k + 1] if k + 1 < _trail.size() else person.global_position)
	return length


func _path_length() -> float:
	var length := 0.0
	var last := global_position
	for q in _path:
		length += _flat(last, q)
		last = q
	return length


func _flat(a: Vector3, b: Vector3) -> float:
	return Vector2(a.x - b.x, a.z - b.z).length()


func _too_far() -> bool:
	var p := person.global_position
	var other_floor := absf(p.y - global_position.y) > 2.0 and not person.is_walking()
	return _flat(p, global_position) > TOO_FAR or other_floor


## Its person is out of reach (on another floor, or far away after a jump in the feed): the pet shrinks away and
## pops up again at its waiting spot.
func _pop_over() -> void:
	_shown = false
	_away = 0.3
	_trail = PackedVector3Array()
	_steps = PackedVector3Array()
	_path = PackedVector3Array()
	_spot = Vector3.INF
	_side = 0.0
	if _tween:
		_tween.kill()
	_tween = create_tween()
	_tween.tween_property(self, "scale", Vector3(0.01, 0.01, 0.01), 0.2)


## First appearance (and after a pop): at the waiting spot, it pops up.
func _appear() -> void:
	_shown = true
	_side = 1.0   # the web's spot: its person's right
	var plan := _wait_plan()
	var spot := plan[plan.size() - 1]
	if stays and seat_spot().is_finite():
		spot = seat_spot()
	global_position = spot
	var to := person.global_position - spot
	rotation.y = atan2(to.x, to.z) if Vector2(to.x, to.z).length() > 0.05 else person.rotation.y
	_spot = spot
	_path = PackedVector3Array([spot])
	_play(_rest_move())
	visible = true
	if _tween:
		_tween.kill()
	_tween = create_tween()
	_tween.tween_property(self, "scale", Vector3.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	Bench.trace("pet %s in" % person.person_id)
