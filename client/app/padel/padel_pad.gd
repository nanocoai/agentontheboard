class_name PadelPad
extends RefCounted
## The finger pad of an upright phone (PadelHud lays it out and draws it, PadelGame plays on it). There the court is a
## band across the screen, and a finger that plays on it covers the player it moves and the ball. Below the court, under
## the ticker's rows, the screen has room to spare: the pad is my half of the court again, as the screen shows it (its
## lines, faint), up to MOST times as large. A finger that comes down on it plays as it would at the matching place of
## the court (PadelView.court_at) and stays on the pad until it lifts, wherever it goes; a quick second tap smashes. A
## finger on the court plays there as before. The pad shows my player (a dot in their colour) and the finger (a ring).
## It covers nothing and takes no touch from what is round it: it keeps GAP from the ticker's rows (so from the court
## above them), from the commentator (left of him) and from the button that leaves. Only a club's game has it (helps),
## against the computer or live: two people at one screen share the court by its halves.

const MOST := 2.0          ## the pad is at most this many times my half of the court as the screen shows it
const GAP := 6.0           ## layout points between the pad's room and the ticker's rows, the commentator, the button
const GRACE := 10.0        ## a finger this many layout points outside the pad, inside its room, plays on it too
const LEAST := 40.0        ## no pad in a room lower than this (layout points)
const SERVICE := 370.0 * 0.695   ## the service lines from the net (PadelSim units, as PadelView draws them)
const LINE := 1.6          ## the lines' width (layout points)
## Over the ticker (PadelHud._draw_ticker_up: 3b2f26) the court's turf (pale blue) and its lines (white) are faint:
## these are they, mixed with the ticker's colour, so that where two lines meet nothing shows twice
const TURF := Color(0.29, 0.29, 0.29)
const LINES := Color(0.6, 0.57, 0.54)
const DOT := 7.0           ## my player's dot (layout points), in their colour, with a white edge
const RING := 15.0         ## the finger's ring

var on := false            ## it shows: laid out in the HUD's last frame
var room := Rect2()        ## the room it may take, in the HUD's units
var rect := Rect2()        ## where it shows
var touch := Rect2()       ## where a finger that comes down plays on it
var half := Rect2()        ## my half of the court on the screen, as the camera at rest shows it (PadelView.at_rest)
var k := 1.0               ## rect's size over half's
var mine := 0              ## whose half: my player's index (PadelGame.my_index)
var _u := 1.0              ## the HUD's units a layout point
var _view: PadelView
var _form := PackedVector2Array()   ## the lines of my half on the pad, from rect's corner: the outline's 4 corners,
                                    ## then the service line's and the centre line's ends
var _mesh: ArrayMesh       ## the pad's court, made again only when _form or the screen's pixels change
var _made := PackedVector2Array()
var _made_px := 0.0


## Whether the game has the pad now: a club's game (helps) that one person plays here, on the phone layout of an upright
## phone, while the match is on (not its intro, under the start card, nor its end).
static func wanted(game: PadelGame) -> bool:
	return game.helps and game.mode in ["cpu", "live"] and Layout.phone and game.hud.upright() and game.screen == "match" \
		and game.sim.state in ["serve", "play", "point"]


## Lays the pad out for this frame (PadelHud._draw_up, after the ticker), in the HUD's units: under the ticker's rows
## (`rows_end`), left of the commentator (`face`), over the button that leaves (`leave`), inside the safe area from its
## left (`left`); `u` the HUD's units a layout point, `side` my player's index. Off where it has no room.
func lay_out(view: PadelView, side: int, rows_end: float, face: Rect2, leave: Rect2, left: float, u: float) -> void:
	on = false
	_view = view
	_u = u
	mine = side
	room = Rect2(left + 8.0 * u, rows_end + GAP * u, 0.0, 0.0)
	room.end = Vector2(face.position.x - GAP * u, leave.position.y - GAP * u)
	var x0 := PadelSim.CX0 if side == 0 else PadelSim.NX
	var x1 := PadelSim.NX if side == 0 else PadelSim.CX1
	var sx := PadelSim.NX + (-SERVICE if side == 0 else SERVICE)
	var c0 := _rest(x0, PadelSim.CY0)   # my half's corners (each its own: no new array in each frame)
	var c1 := _rest(x1, PadelSim.CY0)
	var c2 := _rest(x1, PadelSim.CY1)
	var c3 := _rest(x0, PadelSim.CY1)
	half = Rect2(c0, Vector2.ZERO).expand(c1).expand(c2).expand(c3)
	if room.size.y < LEAST * u or room.size.x < LEAST * u or half.size.x < 1.0 or half.size.y < 1.0:
		return
	k = minf(minf(room.size.x / half.size.x, room.size.y / half.size.y), MOST)
	rect.size = half.size * k
	rect.position = Vector2(clampf(half.get_center().x - rect.size.x * 0.5, room.position.x, room.end.x - rect.size.x),
		room.position.y + (room.size.y - rect.size.y) * 0.5)
	touch = rect.grow(GRACE * u).intersection(room)
	_form.resize(8)
	_form[0] = (c0 - half.position) * k
	_form[1] = (c1 - half.position) * k
	_form[2] = (c2 - half.position) * k
	_form[3] = (c3 - half.position) * k
	_form[4] = (_rest(sx, PadelSim.CY0) - half.position) * k
	_form[5] = (_rest(sx, PadelSim.CY1) - half.position) * k
	_form[6] = (_rest(sx, PadelSim.MIDY) - half.position) * k
	_form[7] = (_rest(PadelSim.NX, PadelSim.MIDY) - half.position) * k
	on = true


## A finger comes down here: it plays on the pad (on its edges too: Rect2.has_point leaves out the right and the
## bottom one, which are the pad's own where its room is no larger).
func has_point(p: Vector2) -> bool:
	return on and p.clamp(touch.position, touch.end) == p


## The point of the court on the screen that a finger at `p` on the pad stands for (p kept inside the pad).
func on_court(p: Vector2) -> Vector2:
	return half.position + (p.clamp(rect.position, rect.end) - rect.position) / k


## Where a point of the court on the screen (at rest) shows on the pad.
func on_pad(p: Vector2) -> Vector2:
	return rect.position + (p - half.position) * k


## Draws the pad on `ci` (the HUD, at its own units): its court (a mesh made once for its form), my player's dot and the
## finger's ring (`finger`: where it is, or null).
func draw(ci: CanvasItem, sim: PadelSim, finger: Variant) -> void:
	if not on:
		return
	var px := RoundShapes.pixels(ci)
	if _mesh == null or _form != _made or not is_equal_approx(px, _made_px):
		_mesh = _court_mesh(_form, LINE * _u * 0.5, 1.0 / maxf(px, 0.01))
		_made = _form.duplicate()
		_made_px = px
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	ci.draw_mesh(_mesh, null, Transform2D(0.0, rect.position))
	if finger is Vector2:
		var on_it := (finger as Vector2).clamp(rect.position, rect.end)
		RoundShapes.ring(ci, on_it, RING * _u, 2.5 * _u, Color(1, 1, 1, 0.85), px)
	if mine < sim.players.size():
		var p := sim.players[mine]
		var at := on_pad(_rest(p.x, p.y))
		RoundShapes.dot(ci, at, (DOT + 2.0) * _u, Color.WHITE, px)
		RoundShapes.dot(ci, at, DOT * _u, Color(String(p.agent.get("colour", "#888888"))), px)


func _rest(x: float, y: float) -> Vector2:
	return _view.at_rest(PadelView.at(x, y))


## The pad's court: its half filled (TURF), its outline, the service line and the centre line (LINES), each `half_w` to
## either side and then fading over `soft` (a pixel), from `form` (_form).
static func _court_mesh(form: PackedVector2Array, half_w: float, soft: float) -> ArrayMesh:
	var pts := PackedVector2Array([form[0], form[1], form[2], form[3]])
	var cols := PackedColorArray([TURF, TURF, TURF, TURF])
	var idx := PackedInt32Array([0, 1, 2, 0, 2, 3])
	var outline: Array[Vector2] = [form[0], form[1], form[2], form[3]]
	PadelMark.outline(outline, half_w, soft, LINES, pts, cols, idx)
	for e: Vector2i in [Vector2i(4, 5), Vector2i(6, 7)]:
		_line(form[e.x], form[e.y], half_w, soft, pts, cols, idx)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pts
	arrays[Mesh.ARRAY_COLOR] = cols
	arrays[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


## A straight line from `a` to `b` inside the outline (its ends lie on the outline's own line, which hides them):
## `half_w` to either side, then fading over `soft`.
static func _line(a: Vector2, b: Vector2, half_w: float, soft: float, pts: PackedVector2Array, cols: PackedColorArray,
		idx: PackedInt32Array) -> void:
	var n := (b - a).orthogonal().normalized()
	var first := pts.size()
	for by: float in [-half_w - soft, -half_w, half_w, half_w + soft]:
		pts.append_array([a + n * by, b + n * by])
		var c := LINES if absf(by) <= half_w else Color(LINES, 0.0)
		cols.append_array([c, c])
	for band in 3:
		var i := first + band * 2
		idx.append_array([i, i + 1, i + 2, i + 1, i + 3, i + 2])
