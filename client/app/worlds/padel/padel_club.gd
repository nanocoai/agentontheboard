class_name PadelClub
extends Node3D
## The padel club's own life (the layout `padel_club`, spec/docs/packs.md), in the padel world (PadelWorld): the
## match court's scoreboard, the club board's sign, and the world's matches drawn on the match court (ClubMatch). The
## world's signs draw the rest, as the office's do (court 2's board is the office court's PadelTv, the bar's neon sign,
## the logos, the shop's sign).
## A click on the match court, or the Watch button on the HUD's match card (watch), brings the camera to it (the match
## view), as close as the screen shows the whole court (its room's bounds, CameraRig.view_room); a second click on the
## court goes back. With no match to show there, a click opens the padel game instead (PadelWorld.click_of), as on court 2.
## On a phone the match view frames the court's play area
## instead (match_points: its floor, its players and its score board, not the tops of its glass walls), a little
## closer for the small robots on a small screen: as close as the court's width lets an upright phone come, and a
## phone held sideways keeps the score board clear of the HUD's pill.
##   -- --club-view=match   start in the match view (pictures)

const SCREEN_BG := Color("0b1020")
const PHONE_PLAY_H := 1.4    ## the players' height a phone's match view keeps (m: a robot with its antenna, 1.34)
const PHONE_PLAY_IN := 0.5   ## the view keeps the players this far inside the court's walls (m; see match_points)
const INK := Color(0.95, 0.97, 1.0)
const DIM := Color(0.62, 0.68, 0.78)
const YELLOW := Color(1.0, 0.86, 0.3)

var office: Office   ## the padel world
var match_view: ClubMatch
var match_room := {}
var _font: SystemFont
var _board: Dictionary = {}          ## the scoreboard's labels by name
var _board_sig := ""
var _t := 0.0


func _ready() -> void:
	_font = Ui.named(OfficeDressing.FONTS, 700)
	for r: Dictionary in office.layout.get("rooms", []):
		if bool(r.get("match", false)):
			match_room = r
			break
	for s: Dictionary in office.layout.get("signs", []):
		match String(s.get("kind", "")):
			"scoreboard":
				_make_scoreboard(s)
			"board_sign":
				var root := _sign_root(s)
				var sz := _size(s)
				_panel(root, sz.x, sz.y, _flat(Color("6b4a2e"), 0.8))
				_label(root, "CLUB BOARD", sz.y * 0.52, sz.x * 0.9, Color(1.0, 0.94, 0.82), Vector2.ZERO)
	var court := _court_of(String(match_room.get("id", "")))
	if not court.is_empty():
		match_view = ClubMatch.new()
		match_view.name = "Match"
		add_child(match_view)
		match_view.setup(office, court)
	office.room_picked.connect(_on_room)
	Layout.changed.connect(_on_layout)
	if String(Bench.args.get("club-view", "")) == "match":
		_view_match.call_deferred(true)


func _court_of(id: String) -> Dictionary:
	for c: Variant in office.layout.get("courts", []):
		if c is Dictionary and String((c as Dictionary).get("id", "")) == id:
			return c
	return {}


func _on_room(id: String) -> void:
	if id != String(match_room.get("id", "-")):
		return
	var here := office.camera_rig.room_view == "room_" + id
	if here or (office as PadelWorld).click_of(id).is_empty():   # (else the click opens the padel game)
		_view_match(not here)


## The match view (the Watch button on the HUD's match card: PadelWatchButton).
func watch() -> void:
	_view_match(true)


func _view_match(on: bool) -> void:
	var rig := office.camera_rig
	var cam := "room_" + String(match_room.get("id", ""))
	if on:
		rig.follow(null)
		office.person_picked.emit("")   # nobody is picked now: the HUD closes a person's card
		rig.view_room(cam, match_points(match_room.get("bounds"), Layout.phone, board_top()))
	else:
		rig.view_room("")


## The points the match view keeps on the screen: the court's room (its bounds' corners); on a phone its play area: the
## court's floor, the players up to PHONE_PLAY_H, PHONE_PLAY_IN inside its walls, and the top of its score board
## (`board`; Vector3.INF: none). The tops of its glass walls may leave the picture. A hitter may stand a little nearer
## the glass (ClubMatch.IN_LINES): at a near corner a head can then pass the free part of the screen, by a few points
## on a phone, about 20 on an upright iPad (the apps frame an iPad as a phone too), still on the screen, and the view
## stays closer.
static func match_points(bounds: Variant, phone: bool, board := Vector3.INF) -> PackedVector3Array:
	var room := CameraFit.corners(bounds)
	if not phone or room.is_empty():
		return room
	var box := AABB(room[0], Vector3.ZERO)
	for p in room:
		box = box.expand(p)
	var out := PackedVector3Array()
	for x: float in [box.position.x, box.end.x]:
		for z: float in [box.position.z, box.end.z]:
			out.append(Vector3(x, box.position.y, z))
	var m := minf(PHONE_PLAY_IN, minf(box.size.x, box.size.z) * 0.25)
	for x: float in [box.position.x + m, box.end.x - m]:
		for z: float in [box.position.z + m, box.end.z - m]:
			out.append(Vector3(x, box.position.y + minf(PHONE_PLAY_H, box.size.y), z))
	if board != Vector3.INF:
		out.append(board)
	return out


## The top of the match court's score board, in the middle (the layout's frame), or Vector3.INF without one.
func board_top() -> Vector3:
	for s: Dictionary in office.layout.get("signs", []):
		if String(s.get("id", "")) == String(match_room.get("screen", "")) and not String(s.get("id", "")).is_empty():
			var at: Array = s.get("position", [0, 0, 0])
			var size: Array = s.get("size", [0, 0])
			if at.size() == 3 and size.size() == 2:
				return Vector3(float(at[0]), float(at[1]) + float(size[1]) * 0.5, float(at[2]))
	return Vector3.INF


## A phone turned or a window that became a phone's (or stopped being one): the match view frames for it again.
func _on_layout() -> void:
	var cam := "room_" + String(match_room.get("id", ""))
	if office.camera_rig.room_view == cam:
		office.camera_rig.view_room(cam, match_points(match_room.get("bounds"), Layout.phone, board_top()))


func _process(dt: float) -> void:
	_t += dt
	if _board.is_empty():
		return
	var info := match_view.board_info() if match_view else {}
	var sig := JSON.stringify(info)
	if sig != _board_sig:
		_board_sig = sig
		_draw_board(info)
	# the LIVE badge breathes
	var badge: Label3D = _board.get("badge")
	if badge and String(info.get("state", "")) == "live":
		badge.modulate.a = 0.65 + 0.35 * sin(_t * 4.0)
	elif badge:
		badge.modulate.a = 1.0


# --- the scoreboard ------------------------------------------------------------------------------------------------

func _make_scoreboard(s: Dictionary) -> void:
	var root := _sign_root(s)
	var sz := _size(s)
	_panel(root, sz.x, sz.y, _screen_mat())
	_board["root"] = root
	_board["size"] = sz
	var w := sz.x
	var h := sz.y
	_board["badge"] = _label(root, "", h * 0.13, w * 0.3, Color(1.0, 0.3, 0.3) * 1.6, Vector2(-w * 0.5 + 0.08, h * 0.36), true)
	_board["info"] = _label(root, "", h * 0.11, w * 0.55, DIM * 1.2, Vector2(w * 0.5 - 0.08, h * 0.36), false, true)
	for k in 2:
		var y := h * (0.1 if k == 0 else -0.16)
		_board["bar%d" % k] = _panel(root, 0.05, h * 0.18, _glow(Color.WHITE, 1.0), Vector2(-w * 0.5 + 0.1, y), 0.003)
		_board["name%d" % k] = _label(root, "", h * 0.14, w * 0.48, INK * 1.3, Vector2(-w * 0.5 + 0.17, y), true)
		_board["sets%d" % k] = _label(root, "", h * 0.15, w * 0.2, INK * 1.3, Vector2(w * 0.21, y), true)
		_board["pts%d" % k] = _label(root, "", h * 0.17, w * 0.16, YELLOW * 1.8, Vector2(w * 0.5 - 0.1, y), false, true)
	_board["line"] = _label(root, "", h * 0.1, w * 0.9, DIM * 1.3, Vector2(0, -h * 0.38))
	_draw_board({})


## info: ClubMatch.board_info(): state (live, replay, final, next, starting, none), names, colours, sets, points, line.
## Starting and none show the court's name ("CENTRE COURT") over their line.
func _draw_board(info: Dictionary) -> void:
	var st := String(info.get("state", "none"))
	var badge: Label3D = _board["badge"]
	match st:
		"live":
			badge.text = "● LIVE"
			badge.modulate = Color(1.0, 0.3, 0.3) * 1.6
		"replay":
			badge.text = "REPLAY"
			badge.modulate = YELLOW * 1.5
		"final":
			badge.text = "FINAL"
			badge.modulate = INK * 1.4
		"next":
			badge.text = "NEXT MATCH"
			badge.modulate = Color(0.45, 0.85, 1.0) * 1.5
		_:
			badge.text = "CENTRE COURT"
			badge.modulate = Color(0.45, 0.85, 1.0) * 1.5
	_set_text(_board["info"], String(info.get("info", "")))   # fitted and right-aligned inside the board
	var names: Array = info.get("names", ["", ""])
	var cols: Array = info.get("colours", [Color.WHITE, Color.WHITE])
	var sets: Array = info.get("sets", [])
	var pts: Array = info.get("points", ["", ""])
	for k in 2:
		_set_text(_board["name%d" % k], String(names[k]) if names.size() > k else "")
		var games := PackedStringArray()
		for col: Variant in sets:
			if col is Array and (col as Array).size() == 2:
				games.append(str(int(col[k])))
		_set_text(_board["sets%d" % k], "  ".join(games))
		_set_text(_board["pts%d" % k], String(pts[k]) if pts.size() > k else "")
		var bar: MeshInstance3D = _board["bar%d" % k]
		bar.visible = names.size() > k and not String(names[k]).is_empty()
		var c: Color = cols[k] if cols.size() > k and cols[k] is Color else Color.WHITE
		var m := bar.material_override as StandardMaterial3D
		m.albedo_color = c
		m.emission = c
	_set_text(_board["line"], String(info.get("line", "")))


func _set_text(l: Label3D, text: String) -> void:
	if l.text == text:
		return
	l.text = text
	_fit(l)


# --- drawing helpers -----------------------------------------------------------------------------------------------

func _sign_root(s: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = String(s.get("id", "sign")).validate_node_name()
	var q: Array = s.get("rotation", [0, 0, 0, 1])
	var nrm := _v3(s.get("normal", [0, 0, 1]))
	# in front of the office's own plain panel for a sign kind it does not know (OfficeDressing: 0.012 m)
	root.transform = Transform3D(Basis(Quaternion(q[0], q[1], q[2], q[3]).normalized()), _v3(s.get("position", [0, 0, 0])) + nrm * 0.024)
	add_child(root)
	return root


func _size(s: Dictionary) -> Vector2:
	var a: Array = s.get("size", [1, 0.5])
	return Vector2(float(a[0]), float(a[1]))


static func _v3(a: Variant) -> Vector3:
	if a is Array and (a as Array).size() == 3:
		return Vector3(float(a[0]), float(a[1]), float(a[2]))
	return Vector3.ZERO


func _panel(parent: Node3D, w: float, h: float, mat: Material, at := Vector2.ZERO, z := 0.0) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(w, h)
	mi.mesh = q
	mi.material_override = mat
	mi.position = Vector3(at.x, at.y, z)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


## A line of text `height` m tall at most and `max_w` m wide at most, centred on `at` (left = its left end at
## `at`, right = its right end).
func _label(parent: Node3D, text: String, height: float, max_w: float, colour: Color, at: Vector2, left := false,
		right := false) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font = _font
	l.font_size = 96
	l.modulate = colour
	l.outline_size = 0
	l.shaded = false
	l.double_sided = false
	l.alpha_cut = Label3D.ALPHA_CUT_DISCARD
	l.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	l.set_meta("fit", Vector3(height, max_w, -1.0 if right else (1.0 if left else 0.0)))
	l.set_meta("at", at)
	l.position = Vector3(at.x, at.y, 0.004)
	parent.add_child(l)
	_fit(l)
	return l


## Sizes a label to its box and places its end: Label3D centres text on its node, so a left or right one moves by
## half its width.
func _fit(l: Label3D) -> void:
	var f: Vector3 = l.get_meta("fit")
	var at: Vector2 = l.get_meta("at")
	var w := _font.get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 96).x
	var px := f.x / 96.0
	if w * px > f.y and w > 0.0:
		px = f.y / w
	l.pixel_size = px
	l.position.x = at.x + f.z * w * px * 0.5


func _screen_mat() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = SCREEN_BG
	m.emission_enabled = true
	m.emission = Color("101a33")
	m.emission_energy_multiplier = 0.6
	m.roughness = 0.25
	m.metallic_specular = 0.6
	return m


func _flat(c: Color, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	return m


func _glow(c: Color, energy: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.emission_enabled = true
	m.emission = c
	m.emission_energy_multiplier = energy
	return m
