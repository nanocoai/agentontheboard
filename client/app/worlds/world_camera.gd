class_name WorldCamera
extends CameraRig
## The camera of a sport world: the office's camera (drag to turn, zoom, pan, follow a person, short shots, shake, TV
## mode, the fly-in) with named views from the layout's cameras ("Layouts for worlds" in spec/docs/packs.md): the
## overview, the broadcast view (from the side of the pitch, as on TV) and close views (the clubhouse, the stands, the
## benches). A camera with "view" is in the cycle (C, or the HUD's view button) in layout order; "default" is the
## overview. A world may open in a view of its own choice (opens_in: the soccer club in the broadcast view while a match
## is on). The camera goes with a match until the person takes it: to the broadcast view as it starts, and back to the
## view the layout opens in when it is over (go_with). Where the broadcast view is too narrow for the whole pitch, it
## goes along with the match's ball (show_play).
## A change of view eases the camera's direction, distance, target and lens together, so it glides as the
## office's moves do. The phone layout and narrow windows use a view's "<id>_phone" camera when the layout has one (a
## phone held sideways its "<id>_side" first), and open in the view the layout's "phone" camera names as its "start"
## (else the overview), the overview next in the cycle.
## On the phone layout a followed person stands in the middle of the part of the screen that the HUD's cards and an open
## card leave free (_person_frame): a tap on a person opens their card, which covers half of an upright phone.
##   --view=<id>   start in this view: a camera's id or its "view" word (broadcast, stands, ...), for pictures

signal view_changed(id: String)

const ALONG_EASE := 1.6   ## per second: how fast the broadcast view goes along with a match's ball (show_play),
const ALONG_FREE := 2.5   ## how far the ball goes to either side before it does (m),
const ALONG_ROOM := 1.5   ## and how much of what is behind a goal line it shows at the end (m)
const SOFT := 4.0         ## a glide that nobody asked for (go_with) is at its full pace after this long (s),
const SOFT_TAKEN := 0.3   ## or this long after the person takes the camera in the middle of it
const DIR_EASE := 2.6     ## per second: how fast the direction turns to a new view (the target and distance: 3.2)
const FOV_EASE := 3.0
## A followed person's box on a phone, from their feet to the top of their name pill: this wide (metres), and the pill
## stands PILL_UP metres over the head, PILL_H points tall (NamePills).
const PERSON_WIDE := 0.8
const PILL_UP := 0.25
const PILL_H := 28.0
const FURTHER := 1.8      ## a followed person who does not fit the free part is seen from up to this many times as far

var views: PackedStringArray = []   ## the cycle, in layout order
var view_names: Dictionary = {}     ## view id -> its name for people ("Overview", "Broadcast", ...)
var view_id := "default"
var opens_in := ""    ## the view to open in (a view's id or word) instead of the layout's own (SportWorld._first_view)
var _goals := PackedVector3Array()  ## the match being played (show_play): the middle of each goal line, or none,
var _ball := Vector3.ZERO           ## and where its ball is
var _with_play := false             ## the person came to the view while it was on
var _along := Vector3.ZERO          ## how far the view is moved along the pitch for it now
var _taken := false                 ## the camera is the person's: they moved it, chose a view or followed someone (go_with)
var _phone_start := "default"       ## the view the layout opens in on a phone
var _soft := 1.0                    ## how much of its pace the camera has now (SOFT)
var _dir_goal := Vector3.ZERO
var _fov_goal := 22.0
var _glide := false   ## the next framing glides there (a change of view); a resize or the start jumps
var _person_key: Array = []   ## what a followed person's room on the screen was worked out for (_person_frame)
var _person_in := Rect2()     ## and that room (CameraFit's screen units)
var _person_far := 0.0        ## and how far away they are seen from
var _watching := false         ## a close-up of the watch camera is on (watch: the padel club's life)


func _init() -> void:
	used.connect(func(_how: String) -> void: _taken = true)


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
	var first := opens_in
	if first.is_empty() and _narrow(get_viewport().get_visible_rect().size):
		first = phone_start
	var opens := start.is_empty() and not first.is_empty()
	if start.is_empty():
		start = first if opens else "default"
	view_id = start if views.has(start) else String(words.get(start, "default"))
	_with_play = opens and not opens_in.is_empty()
	_taken = Bench.args.has("view")   # the view asked for stays
	_phone_start = phone_start if views.has(phone_start) else String(words.get(phone_start, "default"))
	if opens:
		_overview_after(view_id)
	super(layout, floors)
	view_changed.emit(view_id)   # the HUD, built before the layout was read, shows its view button now


## The whole place is one tap away from the view the world opens in: the overview is the next one in the cycle.
func _overview_after(id: String) -> void:
	if id != "default" and views.has(id):
		views.erase(id)
		views.insert(views.find("default"), id)


## The person's choice of a view: glides to it (a layout camera id in `views`); "" or an unknown id goes back to the
## overview.
func view(id: String) -> void:
	if tv:
		return
	_taken = true
	_soft = 1.0
	_glide_to(id)


func _glide_to(id: String) -> void:
	view_id = id if views.has(id) else "default"
	following = null
	room_view = ""
	_user_yaw = 0.0
	_user_pan = Vector3.ZERO
	_user_zoom = 1.0
	_with_play = not _goals.is_empty()
	_along = Vector3.ZERO   # from here the camera glides as to any view
	_glide = true
	_frame()
	_glide = false
	view_changed.emit(view_id)


## The side this view looks from, as the turn (rotation.y) of a person who faces it.
func side() -> float:
	var d := _dir_goal if _dir_goal != Vector3.ZERO else _dir
	return atan2(d.x, d.z)


## The next view in the cycle (after the last, the overview again); its id.
func next_view() -> String:
	var i := views.find(view_id)
	view((views[(i + 1) % views.size()]) if not views.is_empty() else "default")
	return view_id


## The name of the view now, for people.
func view_name(id := "") -> String:
	var v := view_id if id.is_empty() else id
	return Hebrew.say(String(view_names.get(v, v.capitalize())))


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


func frames_person() -> bool:
	return Layout.phone and following != null and not tv


## On the phone layout: the followed person, from their feet to the top of their name pill, in the middle of the part of
## the screen that is free (hud_free without hud_parts: the HUD's cards and an open one), from the layout's distance, or
## from further where they fit only so. That part is worked out again when the screen, the view, the HUD or the card
## changes. The viewer's zoom counts from there; a person who gets taller than the free part keeps their head in it.
func _person_frame(offset: Vector3, dist: float) -> Dictionary:
	if not (frames_person() and hud_free.has_area() and _size.x > 0 and _size.y > 0):
		return super(offset, dist)
	var size := Vector2(_size)
	var aspect := size.x / size.y
	var lens := camera.fov
	var tall := float(following.def.get("height_m", 1.4)) if "def" in following else 1.4
	var top := tall + PILL_UP + PILL_H * 2.0 * dist * tan(deg_to_rad(lens) * 0.5) / size.y
	var half := PERSON_WIDE * 0.5
	var box := CameraFit.corners([[-half, 0.0, -half], [half, top, half]])
	var mid := Vector3(0.0, top * 0.5, 0.0)
	var key := [size, lens, _dir, dist, tall, hud_free, hud_parts]
	if key != _person_key:
		_person_key = key
		var s := CameraFit.span(box, mid, dist, _dir, lens, aspect)
		var need := Vector2(float(s["ex"]), float(s["ey"])) * size
		var free := CameraFit.clearing(hud_free, hud_parts, need, ROOM_GAP)
		_person_in = CameraFit.window_of(free, size)
		_person_far = dist * clampf(maxf(need.x / free.size.x, need.y / free.size.y), 1.0, FURTHER)
	var far := _person_far * _user_zoom
	return {"target": CameraFit.stand(box, _dir.rotated(Vector3.UP, _user_yaw), lens, aspect, mid, far, _person_in), "dist": far}


## Where the camera is now: where it stands, and what it looks at.
func place() -> PackedVector3Array:
	return PackedVector3Array([_cam_t + _dir.rotated(Vector3.UP, _cam_yaw) * _cam_d, _cam_t])


## Where its view keeps it, in the same way: without the viewer's turn, zoom and move. The idle sway and going along with
## a match's ball are the view's own; during the fly-in and in TV mode it is where it is. Empty while it follows a person:
## then no place is kept.
func own_place() -> PackedVector3Array:
	if following != null:
		return PackedVector3Array()
	if tv or _t < _intro:
		return place()
	var at := _tgt + _along
	var dist := _dist * _mob_z
	var yaw := _sway()
	if not room_view.is_empty():
		var rp: Dictionary = _presets.get(room_view, {})
		at = _room_at["target"] if frames_room() and not _room_at.is_empty() else _v3(rp.get("target", [0, 6.45, -5.3]))
		dist = float(_room_at["dist"] if frames_room() and not _room_at.is_empty() else rp.get("dist", 12.0))
		yaw += _room_turn()
	return PackedVector3Array([at + _dir_goal.rotated(Vector3.UP, yaw) * dist, at])


## The phone layout, or a window narrower than 1.2 wide to 1 tall.
static func _narrow(size: Vector2) -> bool:
	return Layout.phone or (size.y > 0.0 and size.x / size.y < 1.2)


func _process(delta: float) -> void:
	_soft = minf(1.0, _soft + minf(delta, 0.05) / (SOFT_TAKEN if _taken else SOFT))
	var dt := minf(delta, 0.05) * _soft
	if _dir_goal != Vector3.ZERO and not _dir.is_equal_approx(_dir_goal):
		var k := 1.0 - exp(-dt * DIR_EASE) if _intro <= _t else 1.0
		_dir = _dir.slerp(_dir_goal, k).normalized() if _dir.angle_to(_dir_goal) > 0.0005 else _dir_goal
	if not is_equal_approx(camera.fov, _fov_goal):
		camera.fov = lerpf(camera.fov, _fov_goal, 1.0 - exp(-dt * FOV_EASE)) if absf(camera.fov - _fov_goal) > 0.01 else _fov_goal
	_go_along(dt)
	super(delta)


## A match is being played on the ground: the middle of each of its goal lines and where its ball is now, in the world
## (each frame, while it is on); no goals: it is over. Where the picture is too narrow for the whole pitch (a phone held
## upright) the broadcast view goes along with the ball, as far as it must to show the goals. Only for who came to that
## view while the match was on: the camera of a person who is in the club already stays where it is until they choose a
## view, and so does one moved by hand.
func show_play(goals := PackedVector3Array(), ball := Vector3.ZERO) -> void:
	_goals = goals
	_ball = ball


func _go_along(dt: float) -> void:
	if not _user_pan.is_zero_approx():
		return
	var to := Vector3.ZERO
	if _with_play and not _goals.is_empty() and view_id == "broadcast" and not tv:
		var middle := (_goals[0] + _goals[1]) * 0.5
		var half := _goals[1] - middle
		var way := half.normalized()
		var from := _tgt + _dir_goal * _dist * _user_zoom * _mob_z
		# what the picture shows to either side of the pitch's middle
		var shows := (from - middle).dot(_dir_goal) * tan(deg_to_rad(_fov_goal) * 0.5) * _size.x / _size.y
		var most := maxf(0.0, half.length() + ALONG_ROOM - shows)
		var at := _along.dot(way)
		var off := (_ball - middle).dot(way) - at
		to = way * clampf(at + signf(off) * maxf(0.0, absf(off) - ALONG_FREE), -most, most)
	_along = _along.lerp(to, 1.0 - exp(-dt * ALONG_EASE))


func _place(dt: float) -> void:
	var at := _tgt
	if not tv:
		_tgt += _along
	super(dt * _soft)
	_tgt = at


## A match is on, or it is over and its players are home (SoccerLive). The camera goes with it until the person takes it
## (they turn, zoom or move it, choose a view or follow someone): to the broadcast view, and back to the one the layout
## opens in, softly each time. False while that has to wait: a panel is open, or TV mode is on.
func go_with(on: bool) -> bool:
	var to := _phone_start if _narrow(get_viewport().get_visible_rect().size) else "default"
	if on:
		to = "broadcast"
	if _taken or view_id == to or not views.has(to):
		return true
	if tv or Sheet.any_open(get_tree()):
		return false
	_overview_after(to)
	_glide_to(to)
	_soft = 0.0
	return true


func follow(who: Node3D) -> void:
	super(who)
	_taken = _taken or who != null


## The padel club's watch camera (LifeWatch): a soft close-up of a scene of the club's life at `at`, from `dist`, for
## `hold` seconds; one after another glide from each to the next. False when the camera is not free for it: TV mode
## (always the whole club), a panel open, someone followed or a court looked at. Only LifeWatch calls it.
func watch(at: Vector3, dist: float, hold: float) -> bool:
	if tv or following != null or not room_view.is_empty() or Sheet.any_open(get_tree()):
		return false
	close_up(at + Vector3(0, 0.9, 0), dist, 0.0, hold, SHOT_EASE_S if _watching else 0.0)
	_watching = true
	return true


## Ends the watch camera's close-up at once (a touch): the camera eases back to its view.
func stop_watch() -> void:
	if _watching:
		_watching = false
		_want = {}

