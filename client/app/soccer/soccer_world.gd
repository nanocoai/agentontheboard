class_name SoccerWorld
extends SportWorld
## The soccer club (docs/worlds.md): a small club ground for a group of friends, from the soccer pack's layout
## `soccer_stadium` or `summit` (spec/docs/packs.md, "Layouts for worlds"). The ground itself (the pitch, the goals and nets, the
## stands, the benches, the floodlights, the clubhouse, the fence, the trees, its baked light) is the pack's floor
## scene; this adds what changes: the scoreboard's and the clubhouse's words, and the pitch's anchor for the match view.
##
## The match view (players and the ball) works in the pitch's own frame (match_area, PITCH):
##   pitch.add_child(node)         a node at pitch-local coordinates: origin on the centre spot on the grass, +X along
##                                 the pitch's length toward goal B, +Z across it toward the near touchline (the side of
##                                 the main camera and the benches' opposite side), +Y up; metres
##   area["size"]                  Vector2(length, width) between the lines' outer edges
##   area["goal_a"], ["goal_b"]    the goal lines' middles, pitch-local (x = -length / 2 and +length / 2)
##   to_world(p), to_pitch(p)      pitch-local <-> world
##   pitch_point(x, y)             a timeline point (spec/docs/matches.md: 0 to 1 both ways as the broadcast camera
##                                 sees it, x along the length from the left goal line, y across from the far
##                                 touchline) in the pitch's frame; to_timeline(p) is the other way
##   crowd.hold(ids) / release(ids)  take people out of the stands for the match, and give them back
##   route(from, to)               a walk to a place on the pitch or off it goes over its rail with a hop (PitchWay)
##   crowd.bench_seat(team, i)     a substitute's seat on a bench
##   camera_rig.view("broadcast")  the broadcast view (WorldCamera): the club opens in it while a match is on
## A live match is drawn there for everyone in the club (SoccerLive, `live_match`); the watch takes it over while it is
## open.

const SummitKit := preload("res://app/soccer/summit/summit_kit.gd")
const SummitStadium := preload("res://app/soccer/summit/summit_stadium.gd")

## Where the scoreboard's words go on its face (fractions of the face's size from its top left) and their sizes. The
## clock (a live match's minute) stands beside the score.
const BOARD_ROWS := {"name": [0.5, 0.2, 0.17], "teams": [0.5, 0.56, 0.15], "score": [0.5, 0.82, 0.2], "clock": [0.83, 0.82, 0.14]}
## The viewer's own place (front_places) on the stadium's ground: between the pitch's fence and the drinks kiosk, in the
## middle of the overview; in the broadcast view by the halfway line, before the stand.
const FRONT := {"default": Vector3(17.6, 0, -7.4), "broadcast": Vector3(0, 0, -11.2)}

var area: Dictionary = {}          ## the layout's match_area, read: {centre, size, yaw, goal, goal_a, goal_b, ...}
var pitch: Node3D                  ## the pitch's anchor (match_area): the match view adds its nodes here
var turf: PitchTurf                ## the pitch's turf over the ground's grass and lines (docs/pitch-turf.md), or null
var rough: RoughGrass              ## the rough grass round the pitch, with the paths people wear (docs/pitch-turf.md), or null
var lamps: ClubLamps               ## the club's warm lamps in the evening (the terrace, the warm-up), or null
var live_match: SoccerLive         ## the match being played, on the pitch
var summit: SummitStadium          ## the upper bowl and live surfaces of soccer:summit, otherwise null
var _extras: Node3D
var _ball: SoccerMatchView         ## a match's ball, out of sight but for _before_shown
var _board: Dictionary = {}        ## the scoreboard's labels
var _club_sign: Label3D
var _board_shows: Dictionary = {}  ## what the scoreboard shows instead of the feed's (show_on_board), or {}
var _board_timer: Timer            ## the live match's next moment, when the scoreboard changes (LiveScore)


func _cast_materials(node: StringName, src: Material, bake: Dictionary) -> Array[Material]:
	var mats := OfficeCharacter.drawn_materials(node, src, bake)
	if node == &"face" and bake.get("id") == "player-bot" and WorldTheme.layout_ref(Feed.office()) == "soccer:summit":
		mats.append_array(SummitKit.drawn_materials())
	return mats


func front_places() -> Dictionary:
	return FRONT


func _build_world() -> Node3D:
	_extras = Node3D.new()
	_extras.name = "SoccerExtras"
	add_child(_extras)
	area = read_area(layout)
	pitch = Node3D.new()
	pitch.name = "Pitch"
	pitch.position = area["centre"]
	pitch.rotation.y = float(area["yaw"])
	add_child(pitch)
	turf = PitchTurf.dress(_extras, pitch, area, floors_root, $Evening as EveningCycle)
	rough = RoughGrass.dress(_extras, floors_root, layout, PackIndex.pack_dir(layout_pack), $Evening as EveningCycle, area)
	lamps = ClubLamps.dress(_extras, layout, $Evening as EveningCycle)
	NearLeaves.dress(_extras, floors_root, camera_rig as WorldCamera)
	if layout_pack == "soccer" and layout.get("id") == "summit":
		summit = SummitStadium.new()
		_extras.add_child(summit)
		summit.setup(floors_root, $Evening as EveningCycle, turf)
	_ball = SoccerMatchView.new()
	_ball.only_ball()
	if summit != null:
		summit.match_ball(_ball.ball)
	_ball.visible = false
	_extras.add_child(_ball)
	_build_scoreboard()
	_build_club_sign()
	_board_timer = LiveScore.timer(_extras, refresh_words)
	refresh_words()
	Feed.changed.connect(func(s: PackedStringArray) -> void:
		if "matches" in s or "office" in s:
			refresh_words())
	live_match = SoccerLive.new(self)
	add_child(live_match)
	return _extras


## The club's crowd lives (SoccerLifeCrowd: practice on the pitch, talks, trips; with office.features.idle_trips off it
## is WorldCrowd's).
func _new_crowd() -> WorldCrowd:
	return SoccerLifeCrowd.new()


## The club opens looking at its pitch while a match is on.
func _first_view() -> String:
	var live_now := not SoccerLive.match_now().is_empty()
	if layout_pack == "soccer" and layout.get("id") == "summit":
		# Keep the whole fly-in above the open south seats, inside the treeline.
		var narrow := WorldCamera._narrow(get_viewport().get_visible_rect().size)
		camera_rig.intro_distance = 42.0 if live_now else 38.0
		camera_rig.intro_yaw = -0.35 if live_now else (0.42 if narrow else -0.72)
	return "broadcast" if live_now else ""


## Someone comes in: a player of the match that is on comes in on the pitch (SoccerLive.person_in).
func _spawn(job: Dictionary, i: int) -> OfficeCharacter:
	var c := super(job, i)
	if summit != null and c != null:
		summit.club(c)
	if c != null and live_match != null:
		live_match.person_in(String((job["person"] as Dictionary)["id"]))
	return c


## The way between two places in the world, as in any world; to a place on the pitch or from one it goes over the pitch's
## rail with a hop (PitchWay).
func route(from: Vector3, to: Vector3) -> PackedVector3Array:
	var a := to_pitch(from)
	var b := to_pitch(to)
	if not (PitchWay.inside(a) or PitchWay.inside(b)):
		return super(from, to)
	var out := PackedVector3Array()
	for p in PitchWay.hopped(PitchWay.between(a, b, _ground_way, _open_grass())).slice(1):
		out.append(to_world(p))
	return out


## The ways on to the pitch from a place in the world, as far as its rail (PitchWay.starts), in the pitch's frame.
func ways_on(from: Vector3) -> Array[Dictionary]:
	return PitchWay.starts(to_pitch(from), _ground_way, _open_grass())


## Where people stand about on open grass, in the pitch's frame: from there it is straight to the pitch.
func _open_grass() -> Array[AABB]:
	var out: Array[AABB] = []
	for r in rooms_of("warmup") + rooms_of("standing"):
		out.append(pitch.global_transform.affine_inverse() * WorldCrowd._box(r))
	return out


func _ground_way(from: Vector3, to: Vector3) -> PackedVector3Array:
	var out := PackedVector3Array()
	for p in super.route(to_world(from), to_world(to)):
		out.append(to_pitch(p))
	return out


## The web build's shaders for the evening's lamps (the floodlights and the club's), built while the club loads and
## not in the frame where the evening starts (EveningCycle.warm_lamps: two frames with the lamps on at a strength that
## changes no pixel; the web only): the floors' and the extras' before the club shows; the people's once they have
## landed, as in every club (SportWorld._warm_people).
## The match's ball, too, lies on the pitch for these frames, with its marks on the grass: the first match's would come
## with a hitch of a quarter of a second. (The other renderers build them with the rest of the extras: PipelineWarmer.)
func _before_shown() -> void:
	if RenderingServer.get_current_rendering_method() == "gl_compatibility" and DisplayServer.get_name() != "headless":
		_ball.global_transform = Transform3D(Basis.IDENTITY, _pitch_in_view())
		_ball.visible = true
		for i in 2:
			await RenderingServer.frame_post_draw
	await _warm_evening()
	_ball.visible = false


## A place on the pitch that the camera sees now (the centre spot when it sees none of it).
func _pitch_in_view() -> Vector3:
	for x: float in [0.0, 0.25, -0.25, 0.5, -0.5]:
		for z: float in [0.0, 0.5, -0.5]:
			var p := to_world(Vector3(x * (area["size"] as Vector2).x, 0.0, z * (area["size"] as Vector2).y))
			if camera_rig.camera.is_position_in_frustum(p):
				return p
	return pitch.global_position


func _warm_evening() -> void:
	await ($Evening as EveningCycle).warm_lamps(_evening_lamps())


func _evening_lamps() -> Array:
	return lamps.lights() if lamps != null else []


## A layout's match_area (spec/docs/packs.md, "The soccer ground layout"), read with the soccer pack's ground as the
## defaults: {sport, centre (Vector3), size (Vector2: length, width), yaw, goal (Vector3: width, height, depth),
## goal_a, goal_b (pitch-local Vector3), penalty_area, goal_area (Vector2: depth, width), penalty_spot,
## centre_circle, run_off, line_width, camera (the broadcast view's camera id), mowing (the turf's: stripes or checks)}.
static func read_area(l: Dictionary) -> Dictionary:
	var m: Dictionary = l.get("match_area", {}) if l.get("match_area") is Dictionary else {}
	var size := _v2(m.get("size"), Vector2(30, 20))
	var g: Dictionary = m.get("goal", {}) if m.get("goal") is Dictionary else {}
	return {
		"sport": String(m.get("sport", "soccer")),
		"centre": _v3(m.get("centre"), Vector3.ZERO),
		"size": size,
		"yaw": float(m.get("yaw", 0.0)),
		"goal": Vector3(float(g.get("width", 2.4)), float(g.get("height", 1.7)), float(g.get("depth", 1.0))),
		"goal_a": Vector3(-size.x / 2.0, 0, 0),
		"goal_b": Vector3(size.x / 2.0, 0, 0),
		"penalty_area": _v2(m.get("penalty_area"), Vector2(5.5, 11)),
		"goal_area": _v2(m.get("goal_area"), Vector2(2, 5)),
		"penalty_spot": float(m.get("penalty_spot", 4.0)),
		"centre_circle": float(m.get("centre_circle", 3.0)),
		"run_off": float(m.get("run_off", 1.5)),
		"line_width": float(m.get("line_width", 0.1)),
		"camera": String(m.get("camera", "broadcast")),
		"mowing": String(m.get("mowing", "stripes")),
	}


## A timeline point (spec/docs/matches.md, "The soccer timeline": [x, y], 0 to 1 both ways) in the pitch's frame, on
## the grass: x = 0 is the left goal line as the broadcast camera sees it (goal A, -X), y = 0 the far touchline (-Z).
static func timeline_to_pitch(a: Dictionary, x: float, y: float) -> Vector3:
	var size: Vector2 = a["size"]
	return Vector3((x - 0.5) * size.x, 0.0, (y - 0.5) * size.y)


## A pitch-local point as a timeline point [x, y] (spec/docs/matches.md).
static func pitch_to_timeline(a: Dictionary, p: Vector3) -> Vector2:
	var size: Vector2 = a["size"]
	return Vector2(p.x / size.x + 0.5, p.z / size.y + 0.5)


## A timeline point in the pitch's frame (add the node under `pitch`; to_world for a world point).
func pitch_point(x: float, y: float) -> Vector3:
	return timeline_to_pitch(area, x, y)


## A pitch-local point as a timeline point.
func to_timeline(p: Vector3) -> Vector2:
	return pitch_to_timeline(area, p)


## A pitch-local point in the world.
func to_world(p: Vector3) -> Vector3:
	return pitch.global_transform * p if pitch != null else p


## A world point in the pitch's frame.
func to_pitch(p: Vector3) -> Vector3:
	return pitch.global_transform.affine_inverse() * p if pitch != null else p


## The scoreboard's and the clubhouse's words from the feed: the world's name, the teams and the score (the match being
## played with its minute, else the last result, else the next match at 0-0: WorldFeed.scoreboard). While a match is on it
## reads them again at each of its moments, also while nobody watches it.
func refresh_words() -> void:
	var name := String(Feed.office().get("name", "Soccer club"))
	if _club_sign != null:
		_club_sign.text = name.to_upper()
	if _board.is_empty():
		return
	var sb := WorldFeed.scoreboard() if _board_shows.is_empty() else _board_shows
	(_board["name"] as Label3D).text = name.to_upper()
	(_board["teams"] as Label3D).text = WorldWords.sentence("%s   v   %s" % [WorldWords.name_in(String(sb["home"]).to_upper().left(10)), WorldWords.name_in(String(sb["away"]).to_upper().left(10))])
	var sc: Array = sb["score"]
	(_board["score"] as Label3D).text = "%d  –  %d" % [int(sc[0]), int(sc[1])]
	(_board["score"] as Label3D).modulate = Color("ff5c6c") if bool(sb["live"]) else Color("ffd166")
	(_board["clock"] as Label3D).text = String(sb.get("clock", ""))
	LiveScore.wait_for(_board_timer, float(sb.get("next", 0.0)))


## The scoreboard shows `sb` ({home, away, score: [a, b], live, clock}, as WorldFeed.scoreboard) instead of the feed's: the
## match view's match while it is open (SoccerWatch), so a match watched again does not give its result away. {}
## gives the board back to the feed.
func show_on_board(sb: Dictionary) -> void:
	_board_shows = sb
	refresh_words()


## The words on the scoreboard's face (the layout's sign "scoreboard": its middle, turn and size).
func _build_scoreboard() -> void:
	var sg := sign_of("scoreboard")
	if sg.is_empty():
		return
	var face := _sign_frame(sg)
	var size := _v2(sg.get("size"), Vector2(6, 2.4))
	for key: String in BOARD_ROWS:
		var row: Array = BOARD_ROWS[key]
		var l := _label3d(float(row[2]) * size.y, Color("ffd166") if key == "score" else Color("fff4dc"))
		l.position = Vector3((float(row[0]) - 0.5) * size.x, (0.5 - float(row[1])) * size.y, 0.03)
		l.width = size.x / l.pixel_size * 0.94
		face.add_child(l)
		_board[key] = l


## The world's name on the clubhouse's roof (the layout's sign "club_name").
func _build_club_sign() -> void:
	var sg := sign_of("club_name")
	if sg.is_empty():
		return
	var face := _sign_frame(sg)
	var size := _v2(sg.get("size"), Vector2(6, 0.8))
	_club_sign = _label3d(size.y * 0.62, Color("fff8e6"))
	_club_sign.width = size.x / _club_sign.pixel_size * 0.96
	_club_sign.position = Vector3(0, 0, 0.03)
	face.add_child(_club_sign)


## A node on a sign's face: at its middle, turned as the sign (its quaternion), +Z out of the face.
func _sign_frame(sg: Dictionary) -> Node3D:
	var n := Node3D.new()
	n.name = "sign_" + String(sg.get("id", "sign"))
	var r: Variant = sg.get("rotation", null)
	var q := Quaternion.IDENTITY
	if r is Array and (r as Array).size() == 4:
		q = Quaternion(float(r[0]), float(r[1]), float(r[2]), float(r[3])).normalized()
	n.transform = Transform3D(Basis(q), _v3(sg.get("position"), Vector3.ZERO))
	_extras.add_child(n)
	return n


## Bright text for a sign (unshaded, as an LED face), `height` metres tall.
static func _label3d(height: float, colour: Color) -> Label3D:
	var l := Label3D.new()
	l.font = Ui.font(900, true)
	l.font_size = 96
	l.pixel_size = height / 96.0
	l.outline_size = 0
	l.modulate = colour
	l.shaded = false
	l.double_sided = false
	l.autowrap_mode = TextServer.AUTOWRAP_OFF
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return l


static func _v3(a: Variant, d: Vector3) -> Vector3:
	return Vector3(float(a[0]), float(a[1]), float(a[2])) if a is Array and (a as Array).size() >= 3 else d


static func _v2(a: Variant, d: Vector2) -> Vector2:
	return Vector2(float(a[0]), float(a[1])) if a is Array and (a as Array).size() >= 2 else d
