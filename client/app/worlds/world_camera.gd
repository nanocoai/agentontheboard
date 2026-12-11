class_name WorldCamera
extends CameraRig
## The camera of a sport world: the office's camera (drag to turn, zoom, pan, follow a person, short shots, shake, TV
## mode, the fly-in) with named views from the layout's cameras ("Layouts for worlds" in spec/docs/packs.md): the
## overview, the broadcast view (from the side of the pitch, as on TV) and close views (the clubhouse, the stands, the
## benches). A camera with "view" is in the cycle (C, or the HUD's view button) in layout order; "default" is the
## overview. A change of view eases the camera's direction, distance, target and lens together, so it glides as the
## office's moves do. The phone layout and narrow windows use a view's "<id>_phone" camera when the layout has one (a
## phone held sideways its "<id>_side" first), and open in the view the layout's "phone" camera names as its "start"
## (else the overview), the overview next in the cycle.
##   --view=<id>   start in this view: a camera's id or its "view" word (broadcast, stands, ...), for pictures

signal view_changed(id: String)

const DIR_EASE := 2.6     ## per second: how fast the direction turns to a new view (the target and distance: 3.2)
const FOV_EASE := 3.0

var views: PackedStringArray = []   ## the cycle, in layout order
var view_names: Dictionary = {}     ## view id -> its name for people ("Overview", "Broadcast", ...)
var view_id := "default"
var _dir_goal := Vector3.ZERO
var _fov_goal := 22.0
var _glide := false   ## the next framing glides there (a change of view); a resize or the start jumps


## Reads the layout's views, then frames as the office's camera does.
func setup(layout: Dictionary, floors: Node3D) -> void:
	views.clear()
	var words := {}
	var phone_start := ""
	for c: Dictionary in layout.get("cameras", []):
		var v := String(c.get("view", ""))
		if not v.is_empty():
			views.append(String(c.get("id", "")))
			view_names[String(c.get("id", ""))] = String(c.get("name", v.capitalize()))
			words[v] = String(c.get("id", ""))
		if String(c.get("id", "")) == "phone":
			phone_start = String(c.get("start", ""))
	if not views.has("default"):
		views.insert(0, "default")
		view_names["default"] = "Overview"
	var start := String(Bench.args.get("view", ""))
	var opens := start.is_empty() and not phone_start.is_empty() and _narrow(get_viewport().get_visible_rect().size)
	if start.is_empty():
		start = phone_start if opens else "default"
	view_id = start if views.has(start) else String(words.get(start, "default"))
	if opens and view_id != "default" and views.has(view_id):   # the whole place one tap away: the overview next
		views.erase(view_id)
		views.insert(views.find("default"), view_id)
	super(layout, floors)
	view_changed.emit(view_id)   # the HUD, built before the layout was read, shows its view button now


## Glides to a view (a layout camera id in `views`); "" or an unknown id goes back to the overview.
func view(id: String) -> void:
	if tv:
		return
	view_id = id if views.has(id) else "default"
	following = null
	room_view = ""
	_user_yaw = 0.0
	_user_pan = Vector3.ZERO
	_user_zoom = 1.0
	_glide = true
	_frame()
	_glide = false
	view_changed.emit(view_id)


## The next view in the cycle (after the last, the overview again); its id.
func next_view() -> String:
	var i := views.find(view_id)
	view((views[(i + 1) % views.size()]) if not views.is_empty() else "default")
	return view_id


## The name of the view now, for people.
func view_name(id := "") -> String:
	var v := view_id if id.is_empty() else id
	return String(view_names.get(v, v.capitalize()))


## The framing for this screen: TV mode as the office's (the whole ground, fitted); otherwise the view, with its phone
## camera on the phone layout and in narrow windows (a phone held sideways: its sideways camera when it has one). The
## direction and the lens ease to it (_process).
func _frame() -> void:
	var size := get_viewport().get_visible_rect().size
	_size = Vector2i(size)
	if size.x <= 0 or size.y <= 0:
		return
	if tv:
		super()
		_dir_goal = _dir
		_fov_goal = camera.fov
		return
	var aspect := size.x / size.y
	var narrow := _narrow(size)
	var p: Dictionary = _presets.get(view_id, {})
	if narrow:
		var side: Dictionary = _presets.get(view_id + "_side", {}) if Layout.phone and aspect >= 1.0 else {}
		p = side if not side.is_empty() else _presets.get(view_id + "_phone", _presets.get("phone", p) if view_id == "default" else p)
	if p.is_empty():
		p = _presets.get("default", {})
	var old_dir := _dir
	_use(p)
	_mob_z = 1.0
	if Layout.phone and p.get("dist_mul") is Dictionary:   # a phone camera's own distance (the padel club's), as the office's
		_mob_z = float((p["dist_mul"] as Dictionary).get("portrait" if aspect < 1.0 else "landscape", 1.0))
	_fov_goal = float(p.get("fov", 34.0 if narrow else 22.0))
	if narrow and aspect < 1.0:
		_fov_goal = float(p.get("portrait_fov", maxf(_fov_goal, 40.0)))
	_dir_goal = _dir
	if _glide:
		_dir = old_dir   # _process turns it toward the goal
	else:
		camera.fov = _fov_goal


## The phone layout, or a window narrower than 1.2 wide to 1 tall.
static func _narrow(size: Vector2) -> bool:
	return Layout.phone or (size.y > 0.0 and size.x / size.y < 1.2)


func _process(delta: float) -> void:
	var dt := minf(delta, 0.05)
	if _dir_goal != Vector3.ZERO and not _dir.is_equal_approx(_dir_goal):
		var k := 1.0 - exp(-dt * DIR_EASE) if _intro <= _t else 1.0
		_dir = _dir.slerp(_dir_goal, k).normalized() if _dir.angle_to(_dir_goal) > 0.0005 else _dir_goal
	if not is_equal_approx(camera.fov, _fov_goal):
		camera.fov = lerpf(camera.fov, _fov_goal, 1.0 - exp(-dt * FOV_EASE)) if absf(camera.fov - _fov_goal) > 0.01 else _fov_goal
	super(delta)
