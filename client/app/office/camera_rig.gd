class_name CameraRig
extends Node3D
## The office camera, moved as today's web office moves it. The framing comes from the layout's cameras: the front
## view on desktop screens, the corner view on phones and narrow windows (wider lens; wider still in portrait), and
## in TV mode the whole building fitted to the screen with a slow drift. On top of the framing: a 3.4 s fly-in at the
## start; drag to turn (up to 0.7 rad either way), wheel, trackpad or pinch to zoom, two fingers to pan; a slow sway;
## following one person; short shots of a moment (eased in, with letterbox bars and a beat of slow motion); room
## close-ups; and shake on impacts. TV mode takes no input and never zooms in or shakes.

signal picked(screen_pos: Vector2)   ## a click or tap that did not drag (under 5 px)

const INTRO_S := 3.4
const INTRO_DIST := 110.0
const INTRO_YAW := 2.2
const DRAG_YAW := 0.004            ## radians per pixel
const YAW_LIMIT := 0.7
const WHEEL_ZOOM := Vector2(0.45, 1.4)
const PINCH_ZOOM := Vector2(0.35, 1.4)
const PAN_X := Vector2(-11.0, 13.0)
const PAN_Z := Vector2(-9.0, 11.0)
const SWAY := {"amp": 0.06, "speed": 0.07}
const FIT_DRIFT := {"yaw": 0.025, "zoom": 0.012, "sway": 0.03}
const FIT_MARGIN := 0.965
const SHOT_EASE_S := 1.1
const TAP_PX := 5.0

@onready var camera: Camera3D = $Camera3D

var tv := false
var following: Node3D = null       ## the person the camera follows, or null
var room_view := ""                ## a room close-up ("room_meeting", …), or ""

var _presets: Dictionary = {}      ## layout camera id -> entry
var _rules: Dictionary = {}        ## layout camera rule id -> entry
var _floors: Node3D
var _tgt := Vector3(2.5, 2.7, 1.3) ## the framing (the web's CAM.tgt, dir, dist)
var _dir := Vector3(0.36, 1.05, 1.32).normalized()
var _dist := 49.0
var _mob_z := 1.0
var _user_yaw := 0.0
var _user_zoom := 1.0
var _user_pan := Vector3.ZERO
var _cam_t := Vector3.ZERO         ## the eased camera target, distance and yaw
var _cam_d := INTRO_DIST
var _cam_yaw := INTRO_YAW
var _t := 0.0
var _intro := INTRO_S
var _want: Dictionary = {}         ## a shot: {p, dist, yaw, t0, until}
var _shake := 0.0
var _slow: Array = []              ## slow motions now: [time scale, real-time msec when it ends]; the slowest wins
var _drag: Dictionary = {}         ## {moved}
var _touches: Dictionary = {}      ## index -> position
var _pinch: Dictionary = {}        ## {d, c}
var _fit_pts := PackedVector3Array()
var _size := Vector2i.ZERO
var _attrs: CameraAttributesPractical
var _bars: Array[ColorRect] = []
var _bars_on := false


func _ready() -> void:
	_attrs = CameraAttributesPractical.new()
	camera.attributes = _attrs
	_make_bars()
	Quality.changed.connect(_on_quality)
	Layout.changed.connect(_frame)


func _on_quality(_level: String) -> void:
	_dof()


## Depth of field in TV mode, when the graphics level draws it.
func _dof() -> void:
	var on := tv and Quality.dof()
	_attrs.dof_blur_far_enabled = on
	_attrs.dof_blur_near_enabled = on
	_attrs.dof_blur_amount = 0.06


## Reads the layout's cameras, frames the office for this screen and starts the fly-in (skipped in benchmarks).
func setup(layout: Dictionary, floors: Node3D) -> void:
	for c: Dictionary in layout.get("cameras", []):
		_presets[String(c.get("id", ""))] = c
	for r: Dictionary in layout.get("camera_rules", []):
		_rules[String(r.get("id", ""))] = r
	_floors = floors
	if Bench.enabled or Bench.args.has("no-intro"):
		_intro = 0.0
	_frame()
	if OS.is_debug_build() and Bench.args.has("zoom"):
		_user_zoom = float(Bench.args["zoom"])   # test hook --zoom=0.3: start closer (close-ups for checks)
	_cam_t = _tgt
	if _intro <= 0.0:
		_cam_d = _dist * _mob_z
		_cam_yaw = 0.0
	_place(0.0)


## Frames with one preset at once (no easing): `p` is a layout camera entry.
func apply_preset(p: Dictionary) -> void:
	_use(p)
	_cam_t = _tgt
	_cam_d = _dist * _user_zoom * _mob_z
	_cam_yaw = 0.0
	_place(0.0)


func set_tv_mode(on: bool) -> void:
	tv = on
	Quality.tv = on
	_dof()
	if on:
		following = null
		room_view = ""
		_want = {}
		_shake = 0.0
		_user_yaw = 0.0
		_user_zoom = 1.0
		_user_pan = Vector3.ZERO
		_letterbox(false)
	_frame()


## Follow a person (null lets go). Not in TV mode.
func follow(who: Node3D) -> void:
	if tv:
		return
	following = who
	room_view = ""


## A close-up on a room (a layout camera id such as "room_meeting"; "" goes back). Not in TV mode.
func view_room(id: String) -> void:
	if tv:
		return
	room_view = id if _presets.has(id) else ""
	following = null


## A short shot of a moment (the web's director): eases to `at` over 1.1 s, holds for `hold` seconds with
## letterbox bars, then eases back; the first second runs in slow motion when `slow`.
func shot(at: Vector3, hold: float, dist := 17.0, slow := true) -> void:
	if tv or following != null or not room_view.is_empty():
		return
	_want = {"p": at + Vector3(0, 0.7, 0), "dist": dist, "yaw": randf_range(-0.35, 0.35), "t0": _t, "until": _t + hold}
	_letterbox(true)
	var mine := _want
	get_tree().create_timer(hold, true, false, true).timeout.connect(func() -> void:
		if _want == mine or _want.is_empty():
			_letterbox(false))
	if slow:
		slow_motion(0.35, 1.1)


## A close-up with no letterbox and no slow motion (the web's CAM.want, as the smack uses it): eases to `at` over
## 1.1 s, `lead` seconds of the ease already done, and holds `hold` seconds. Never in TV mode.
func close_up(at: Vector3, dist: float, yaw: float, hold: float, lead := 0.0) -> void:
	Bench.trace("camera close-up at %s, dist %.1f, hold %.1f s%s" % [at.snapped(Vector3.ONE * 0.01), dist, hold, " (TV: none)" if tv else ""])
	if tv:
		return
	_want = {"p": at, "dist": dist, "yaw": yaw, "t0": _t - lead, "until": _t + hold}


## Shakes the camera (impacts, fever) up to `cap`; never in TV mode.
func shake(amount: float, cap := 1.2) -> void:
	if not tv:
		_shake = maxf(_shake, minf(cap, _shake + amount))


## Time runs at `scale` for `seconds` of real time (slow motion 0.35, hit-stop 0.05). They can overlap: the
## slowest one running sets the pace.
func slow_motion(scale: float, seconds: float) -> void:
	_slow.append([scale, float(Time.get_ticks_msec()) + seconds * 1000.0])
	_pace()


func _pace() -> void:
	var now := float(Time.get_ticks_msec())
	var k := 1.0
	for i in range(_slow.size() - 1, -1, -1):
		if now >= float(_slow[i][1]):
			_slow.remove_at(i)
		else:
			k = minf(k, float(_slow[i][0]))
	Engine.time_scale = k


func _process(delta: float) -> void:
	if not _slow.is_empty():
		_pace()
	var size := get_viewport().get_visible_rect().size
	if Vector2i(size) != _size:
		_frame()
	_t += minf(delta, 0.05)
	_place(minf(delta, 0.05))


func _exit_tree() -> void:
	if not _slow.is_empty():
		_slow.clear()
		Engine.time_scale = 1.0


## The framing for this screen (the web's resize()): preset, lens and, in TV mode, the fit.
func _frame() -> void:
	var size := get_viewport().get_visible_rect().size
	_size = Vector2i(size)
	if size.x <= 0 or size.y <= 0:
		return
	var aspect := size.x / size.y
	var phone := Layout.phone   # the web's mobile rule (MOBQ)
	camera.fov = 34.0 if aspect < 1.2 else 22.0
	_mob_z = 1.0
	if tv:
		_use(_presets.get("tv_tall" if aspect < 1.0 else "tv", _presets.get("default", {})))
		camera.fov = 40.0 if aspect < 1.0 else 22.0
		_fit(aspect)
	elif phone or aspect < 1.2:
		var p: Dictionary = _presets.get("phone", _presets.get("default", {}))
		_use(p)
		camera.fov = 34.0
		if phone:
			var mul: Dictionary = p.get("dist_mul", {"landscape": 0.9, "portrait": 0.945})
			_mob_z = float(mul.get("portrait" if aspect < 1.0 else "landscape", 1.0))
			if aspect < 1.0:
				camera.fov = float(p.get("portrait_fov", 40.0))
	else:
		_use(_presets.get("default", {}))


func _use(p: Dictionary) -> void:
	if p.is_empty():
		return
	var pos := _v3(p.get("position", [12.7, 32.5, 38.8]))
	_tgt = _v3(p.get("target", [2.5, 2.7, 1.3]))
	var d := pos - _tgt
	_dist = d.length()
	_dir = d / maxf(_dist, 0.001)
	camera.near = float(p.get("near", 0.5))
	camera.far = float(p.get("far", 300.0))


## The web's placeCam(): user turn, zoom and pan; sway; TV drift; follow; room view; shots; the fly-in; easing and
## shake.
func _place(dt: float) -> void:
	var now := _t
	var tgt := _tgt + _user_pan
	var dist := _dist * _user_zoom * _mob_z
	var yaw := _user_yaw + sin(now * float(SWAY["speed"])) * (float(FIT_DRIFT["sway"]) if tv else float(SWAY["amp"]))
	if tv and now > _intro:
		var k := minf(1.0, (now - _intro) / 8.0)
		var m := 0.5 if OS.has_feature("mobile") else 1.0
		yaw += k * m * sin(now * 0.045) * float(FIT_DRIFT["yaw"])
		dist *= 1.0 + k * m * sin(now * 0.031 + 1.3) * float(FIT_DRIFT["zoom"])
	if following != null and not is_instance_valid(following):
		following = null
	if following != null and not tv:
		var rule: Dictionary = _rules.get("follow", {})
		tgt = following.global_position + _v3(rule.get("target_offset", [0, 0.9, 0]))
		dist = float(rule.get("dist", 15.0)) * _user_zoom
	if now < _intro:
		var k := _ease_io(now / _intro)
		dist = lerpf(INTRO_DIST, dist, k)
		yaw += (1.0 - k) * INTRO_YAW
	if tv:
		pass   # always the whole building: no close-ups
	elif not room_view.is_empty() and following == null:
		var rp: Dictionary = _presets.get(room_view, {})
		tgt = _v3(rp.get("target", [0, 6.45, -5.3]))
		dist = 12.0 * _user_zoom
	elif not _want.is_empty() and now < float(_want["until"]):
		var k := _ease(clampf((now - float(_want["t0"])) / SHOT_EASE_S, 0.0, 1.0))
		tgt = tgt.lerp(_want["p"], k)
		dist = lerpf(dist, float(_want["dist"]), k)
		yaw += float(_want["yaw"]) * k
	elif not _want.is_empty():
		_want = {}
		_letterbox(false)
	var fast := now < _intro
	var f := (1.0 - exp(-dt * (12.0 if fast else 3.2))) if dt > 0.0 else 1.0
	var fy := (1.0 - exp(-dt * (12.0 if fast else 3.0))) if dt > 0.0 else 1.0
	_cam_t = _cam_t.lerp(tgt, f)
	_cam_d += (dist - _cam_d) * f
	_cam_yaw += (yaw - _cam_yaw) * fy
	var pos := _cam_t + _dir.rotated(Vector3.UP, _cam_yaw) * _cam_d
	if _shake > 0.0 and not tv:
		_shake = maxf(0.0, _shake - dt * 2.5)
		var s := _shake * _shake * 0.35
		pos += Vector3(randf_range(-s, s), randf_range(-s, s), 0.0)
	global_position = pos
	camera.global_position = pos
	camera.look_at(_cam_t, Vector3.UP)
	if tv:
		var fd := pos.distance_to(_cam_t)
		_attrs.dof_blur_far_distance = fd + 6.0
		_attrs.dof_blur_far_transition = 10.0
		_attrs.dof_blur_near_distance = maxf(1.0, fd - 9.0)
		_attrs.dof_blur_near_transition = 4.0


# ---------- input ----------

func _unhandled_input(event: InputEvent) -> void:
	if tv:
		return
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		match mb.button_index:
			MOUSE_BUTTON_LEFT:
				if mb.pressed:
					_drag = {"moved": 0.0}
				elif not _drag.is_empty():
					if float(_drag["moved"]) < TAP_PX:
						picked.emit(mb.position)
					_drag = {}
			MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN:
				if mb.pressed:
					var down := mb.button_index == MOUSE_BUTTON_WHEEL_DOWN
					_user_zoom = clampf(_user_zoom * (1.08 if down else 0.92), WHEEL_ZOOM.x, WHEEL_ZOOM.y)
	elif event is InputEventMouseMotion and not _drag.is_empty() and _touches.is_empty():
		var mm := event as InputEventMouseMotion
		if mm.button_mask & MOUSE_BUTTON_MASK_LEFT:
			_drag["moved"] = float(_drag["moved"]) + absf(mm.relative.x) + absf(mm.relative.y)
			_user_yaw = clampf(_user_yaw - mm.relative.x * DRAG_YAW, -YAW_LIMIT, YAW_LIMIT)
	elif event is InputEventMagnifyGesture:
		var g := event as InputEventMagnifyGesture
		_user_zoom = clampf(_user_zoom / maxf(g.factor, 0.01), PINCH_ZOOM.x, PINCH_ZOOM.y)
	elif event is InputEventPanGesture:
		# a trackpad's two-finger scroll: up and down zoom, sideways turns
		var pg := event as InputEventPanGesture
		_user_zoom = clampf(_user_zoom * (1.0 + pg.delta.y * 0.02), WHEEL_ZOOM.x, WHEEL_ZOOM.y)
		_user_yaw = clampf(_user_yaw - pg.delta.x * DRAG_YAW * 6.0, -YAW_LIMIT, YAW_LIMIT)
	elif event is InputEventScreenTouch:
		var st := event as InputEventScreenTouch
		if st.pressed:
			_touches[st.index] = st.position
			if _touches.size() == 2:
				_pinch = _pinch_of()
				_drag = {}
			elif _touches.size() == 1:
				_drag = {"moved": 0.0}
		else:
			var tap := not _drag.is_empty() and float(_drag["moved"]) < TAP_PX and _touches.size() == 1
			_touches.erase(st.index)
			if _touches.size() < 2:
				_pinch = {}
			if tap:
				picked.emit(st.position)
			_drag = {}
	elif event is InputEventScreenDrag:
		var sd := event as InputEventScreenDrag
		_touches[sd.index] = sd.position
		if _touches.size() == 2 and not _pinch.is_empty():
			var n := _pinch_of()
			var s := 32.0 * _user_zoom * _mob_z / maxf(200.0, get_viewport().get_visible_rect().size.y)
			_user_zoom = clampf(_user_zoom * float(_pinch["d"]) / float(n["d"]), PINCH_ZOOM.x, PINCH_ZOOM.y)
			var fw := -_dir.rotated(Vector3.UP, _cam_yaw)
			fw.y = 0.0
			fw = fw.normalized()
			var rt := Vector3(-fw.z, 0.0, fw.x)
			var dc: Vector2 = n["c"] - _pinch["c"]
			_user_pan += rt * (-dc.x * s) + fw * (dc.y * s)
			_user_pan.x = clampf(_user_pan.x, PAN_X.x, PAN_X.y)
			_user_pan.z = clampf(_user_pan.z, PAN_Z.x, PAN_Z.y)
			_pinch = n
		elif not _drag.is_empty():
			_drag["moved"] = float(_drag["moved"]) + absf(sd.relative.x) + absf(sd.relative.y)
			_user_yaw = clampf(_user_yaw - sd.relative.x * DRAG_YAW, -YAW_LIMIT, YAW_LIMIT)


func _pinch_of() -> Dictionary:
	var pts: Array = _touches.values()
	var a: Vector2 = pts[0]
	var b: Vector2 = pts[1]
	return {"d": maxf(a.distance_to(b), 1.0), "c": (a + b) * 0.5}


# ---------- TV fit ----------

## Aims and zooms so the building fills the screen edge to edge with a small margin, even at the drift's widest
## (the web's fitFull). The outline is the corners of each part of each floor (walls, floors, the upper block).
func _fit(aspect: float) -> void:
	if _fit_pts.is_empty():
		_fit_pts = _outline()
	if _fit_pts.is_empty():
		return
	var lo := _fit_pts[0]
	var hi := _fit_pts[0]
	for p in _fit_pts:
		lo = lo.min(p)
		hi = hi.max(p)
	var tgt := (lo + hi) * 0.5
	var dist := _dist
	var half := deg_to_rad(camera.fov) * 0.5
	for i in 12:
		var s := _span(tgt, dist, 0.0, aspect)
		var basis := _look(tgt + _dir * dist, tgt).basis
		var hh := dist * tan(half)
		var hw := hh * aspect
		tgt += basis.x * (float(s["cx"]) * hw) + basis.y * (float(s["cy"]) * hh)
		dist *= maxf(float(s["ex"]), float(s["ey"])) / FIT_MARGIN
	var wy := float(FIT_DRIFT["yaw"]) + float(FIT_DRIFT["sway"])
	var worst := 1.0
	for yaw: float in [-wy, -wy / 2.0, wy / 2.0, wy]:
		var s := _span(tgt, dist, yaw, aspect)
		worst = maxf(worst, maxf(maxf(-float(s["x0"]), float(s["x1"])), maxf(-float(s["y0"]), float(s["y1"]))) / FIT_MARGIN)
	_tgt = tgt
	_dist = dist * worst * (1.0 + float(FIT_DRIFT["zoom"]))


## Where the outline falls on screen (-1..1) seen from target `tgt` at `dist`, turned by `yaw`.
func _span(tgt: Vector3, dist: float, yaw: float, aspect: float) -> Dictionary:
	var xf := _look(tgt + _dir.rotated(Vector3.UP, yaw) * dist, tgt).affine_inverse()
	var t := tan(deg_to_rad(camera.fov) * 0.5)
	var x0 := INF
	var x1 := -INF
	var y0 := INF
	var y1 := -INF
	for q in _fit_pts:
		var c := xf * q
		var z := maxf(-c.z, 0.01)
		var x := c.x / z / (t * aspect)
		var y := c.y / z / t
		x0 = minf(x0, x)
		x1 = maxf(x1, x)
		y0 = minf(y0, y)
		y1 = maxf(y1, y)
	return {"cx": (x0 + x1) * 0.5, "cy": (y0 + y1) * 0.5, "ex": (x1 - x0) * 0.5, "ey": (y1 - y0) * 0.5,
		"x0": x0, "x1": x1, "y0": y0, "y1": y1}


func _outline() -> PackedVector3Array:
	var out := PackedVector3Array()
	if _floors == null:
		return out
	for fl in _floors.get_children():
		for part in fl.get_children():
			var box := _box_of(part)
			if box.size == Vector3.ZERO or box.size.x > 40.0 or box.size.z > 40.0:
				continue   # nothing drawn, or the backdrop seen through the windows
			for i in 8:
				out.append(box.get_endpoint(i))
	return out


func _box_of(n: Node) -> AABB:
	var box := AABB()
	var first := true
	var stack: Array[Node] = [n]
	while not stack.is_empty():
		var x: Node = stack.pop_back()
		if x is MeshInstance3D and (x as MeshInstance3D).mesh != null and (x as VisualInstance3D).visible:
			var b := (x as MeshInstance3D).global_transform * (x as MeshInstance3D).get_aabb()
			box = b if first else box.merge(b)
			first = false
		stack.append_array(x.get_children())
	return box


# ---------- letterbox ----------

func _make_bars() -> void:
	var layer := CanvasLayer.new()
	layer.name = "Letterbox"
	layer.layer = 4
	add_child(layer)
	for top: bool in [true, false]:
		var r := ColorRect.new()
		r.color = Color(0, 0, 0, 0.92)
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		r.anchor_left = 0.0
		r.anchor_right = 1.0
		r.anchor_top = 0.0 if top else 1.0
		r.anchor_bottom = 0.0 if top else 1.0
		r.offset_top = 0.0
		r.offset_bottom = 0.0
		layer.add_child(r)
		_bars.append(r)


func _letterbox(on: bool) -> void:
	if on == _bars_on or _bars.size() < 2:
		return
	_bars_on = on
	var h := get_viewport().get_visible_rect().size.y * 0.09
	var tw := create_tween().set_parallel(true).set_ignore_time_scale(true)
	tw.tween_property(_bars[0], "offset_bottom", h if on else 0.0, 0.35).set_trans(Tween.TRANS_SINE)
	tw.tween_property(_bars[1], "offset_top", -h if on else 0.0, 0.35).set_trans(Tween.TRANS_SINE)


# ---------- helpers ----------

static func _look(from: Vector3, to: Vector3) -> Transform3D:
	return Transform3D(Basis.IDENTITY, from).looking_at(to, Vector3.UP)


static func _ease(k: float) -> float:
	return k * k * (3.0 - 2.0 * k)


static func _ease_io(k: float) -> float:
	k = clampf(k, 0.0, 1.0)
	return 4.0 * k * k * k if k < 0.5 else 1.0 - pow(-2.0 * k + 2.0, 3.0) / 2.0


static func _v3(a: Variant) -> Vector3:
	var x: Array = a if typeof(a) == TYPE_ARRAY else [0, 0, 0]
	return Vector3(float(x[0]), float(x[1]), float(x[2]))
