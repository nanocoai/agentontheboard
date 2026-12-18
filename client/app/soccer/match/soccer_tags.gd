class_name SoccerTags
extends Control
## The players' tags over the match (SoccerWatch), drawn in 2D like the office's name pills (NamePills): a dark pill
## with light text just over each player's head, a dot in their side's colour (the keeper's own for the keeper), the
## one on the ball's brighter. They read on any window: their text follows the HUD's size and is never smaller than
## MIN_PT points (the office's pills on a phone). It is a match between friends, so a tag says who it is: the player's
## number and name up close, in the replays and in a wide view with room for both (wide enough for the team size), else
## their first name (a phone, a big team, the high view of the whole pitch). The viewer's own player is easy to find: "You"
## in place of the first name ("(you)" after the name), in a mint ring like their own pill's in the club, over all others.
##
## Where players bunch up the names make way for one another as the names in the club do (NamePlaces): the viewer's own
## player's never does, the one a caption is about and the one on the ball keep theirs, of two others the farther one's
## goes up or aside a little, with a point down to its player. Who has no room for a name shows only their number, and
## nothing when even that would hide under a name. None over a card, or while the match gets ready. In a goal's replay
## only the scorer has one: it is close to the shot, and the others' would lie over it. After the final whistle who comes
## together has one, also beside the full-time card, so that everyone finds the winners, and themselves; and the player of
## the match (the server's) has a gold star after their name, which always shows, wherever they stand.

const MIN_PT := 12.0                       ## the smallest text, in points (the office's pills on a phone, the web's 12 px)
const TEXT := 10.5                         ## the text on the HUD's 960 x 640 canvas (about the office's 15 on a desktop)
const BG := Color(0.07, 0.09, 0.14, 0.86)  ## the office's pill
const NAME_MAX := 14                       ## a longer name shows its first word
const NAMES_ROOM := 14.0                   ## the wide view shows numbers and names when the screen is this many times
                                           ## the text size wide per player a side (such a pill is 7 to 9 times as wide)
const NUMBER_COVER := 0.6                  ## a number pill with more of it over another pill than this does not show
const RIM := 1.0                           ## the pill's rim, and its soft edge outside it (px)
const RIM_MINE := 2.0                      ## the viewer's own player's
const ENDS := 9                            ## points on each round end of a pill
const DOT := 16                            ## points around the dot
## a pill's points: its middle, five rings of its outline (the fill's edge, the rim's two edges over it, the soft
## edge's two outside), the dot's middle and four rings (the dot's edge, its light ring's two edges, its soft edge)
const POINTS := 1 + 5 * 2 * ENDS + 1 + 4 * DOT
const INK := Color(1, 1, 1, 0.97)
const STAR := 1.15                         ## the player of the match's pill is this many text sizes wider, for the star
const STAR_GOLD := Color("ffd166")         ## the app's gold (Ui.GOLD)
const STAR_SIGN := "★"                     ## drawn as text from the signs font: a glyph, no new shape in each frame

var watch: SoccerWatch
var drawn: Array[Dictionary] = []          ## the pills of the last frame, far ones first (pills)
var _places := NamePlaces.new()            ## where the names go: a Name for each player on the screen, by their id
var _tags: Dictionary = {}                 ## and what each tag says (the same keys): {i, name, at, depth}
var _says := {}                            ## mode -> what the tag of each player of _plan says in it,
var _plan: SoccerPlan
var _me := ""                              ## for this viewer
var _font: Font
var _signs: Font                           ## the app's own signs (Ui.signs_font), for the star
var _shapes := {}                          ## a pill's look -> [its points at (0, 0), their colours, its mesh]
var _index := {}                           ## a count of pills -> their triangles (every pill has the same ones)


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_font = Ui.font(700, true)
	_signs = Ui.signs_font()


func _process(delta: float) -> void:
	_step(delta)
	queue_redraw()


## The tags' text size in this control's units: the HUD's, never under MIN_PT points.
func text_size() -> float:
	var s := watch.hud.canvas_scale() if watch != null and watch.hud != null else 1.0
	return maxf(TEXT * s, MIN_PT * units_per_point())


## This control's units in one point of the screen (the 2D parts scale with the window on a desktop; on a phone one
## unit is one point; with no screen, as in a headless run, one unit is one point too, as Layout.ratio() has it).
func units_per_point() -> float:
	if DisplayServer.get_name() == "headless" or get_viewport() == null:
		return 1.0
	var k := get_viewport().get_final_transform().get_scale().y
	return Layout.ratio() / k if k > 0.0 else 1.0


## What a tag says where it has room: "full" (number and name) up close, in the replays and in a wide view with room for
## both; else "first" (the first name).
func mode() -> String:
	if watch == null or watch.director == null or watch.tl == null:
		return "first"
	var shot := "replay" if watch.in_replay() else watch.director.shot
	if shot == "close" or shot == "replay":
		return "full"
	if shot == "wide" and size.x >= float(watch.tl.size) * text_size() * NAMES_ROOM:
		return "full"
	return "first"


## The name a tag shows: the whole name, or its first word when it is long.
static func short_name(n: String) -> String:
	if n.length() <= NAME_MAX:
		return n
	var first := n.get_slice(" ", 0)
	return first if first.length() <= NAME_MAX else first.left(NAME_MAX - 1) + "…"


## The name on a player's tag: a bot's with the robot, as its name pill in the club (in a sport world a bot is an
## athlete, so it looks like a person), the whole name or its first word.
static func tag_name(player_name: String, bot: bool) -> String:
	return ("🤖 " if bot else "") + short_name(player_name)


## What each player's tag says in this mode: "full", their number and name (the name isolated: a right-to-left one does
## not move the number to its right), or "first", their first name; two who share it keep the whole one. The viewer's own
## player is "You", and "Ana (you)" with the number, as their pill in the club.
func says(what: String) -> PackedStringArray:
	if _plan != watch.plan or _me != OfficeActions.me():
		_plan = watch.plan
		_me = OfficeActions.me()
		_says.clear()
	if not _says.has(what):
		var firsts := _plan.players.map(func(pp: SoccerPlan.PlayerPlan) -> String: return pp.name.get_slice(" ", 0))
		var out := PackedStringArray()
		for i in _plan.players.size():
			var pp := _plan.players[i]
			if what == "full":
				out.append(WorldWords.sentence("%d  %s" % [pp.number, WorldWords.name_in(tag_name(pp.name, _is_bot(i)))]
					+ (" (you)" if pp.id == _me else "")))
			elif pp.id == _me:
				out.append("You")
			else:
				out.append(tag_name(firsts[i] if firsts.count(firsts[i]) == 1 else pp.name, _is_bot(i)))
		_says[what] = out
	return _says[what]


func _is_bot(i: int) -> bool:
	var tp := watch.plan.tl.player(watch.plan.players[i].id)
	return tp != null and tp.bot


## The tags of the players who are on the screen now, each on its way to a place clear of the others (NamePlaces).
func _step(delta: float) -> void:
	_tags.clear()
	if watch == null or watch.plan == null or watch.warming() or not watch.card() in ["", "end"]:
		return
	var view := watch.view
	var cam := watch.cam
	if not is_instance_valid(view) or cam == null or watch.vp.size.x < 8:
		return
	var k := size / Vector2(watch.vp.size)
	var fs := text_size()
	var names := says(mode())
	var screen := Rect2(Vector2.ZERO, size)
	if watch.card() == "end":
		var card := watch.hud.card_px("end")   # over it on an upright screen, at its left on a wide one
		screen.size = Vector2(size.x, card.position.y) if size.x < size.y else Vector2(card.position.x, size.y)
	var joy := watch.director.shot == "joy" and not watch.in_replay()
	var told := watch.captions.people()
	var only := watch.plan.index_of((watch.replay.goal as SoccerTimeline.Moment).by) if watch.in_replay() else -1
	var best := starred()
	for r in view.rigs:
		if (only >= 0 and r.i != only) or (joy and not watch.plan.meeting.has(r.i) and r.i != best):
			continue   # the joy's picture: who comes together, and the player of the match wherever they stand
		var p3 := view.tag_point(r) + Vector3.UP * (SoccerMatchView.HOP if joy else 0.0)   # over who jumps for joy
		if cam.is_position_behind(p3):
			continue
		var at := cam.unproject_position(p3) * k
		var box := pill_rect(at, names[r.i], fs, r.i == best)
		if not box.intersects(screen):
			continue
		var id := watch.plan.players[r.i].id
		var n := _places.of(id)
		n.box = box
		n.far = cam.global_position.distance_to(p3)
		n.bot = _is_bot(r.i)
		n.must = 3 if id == _me else (2 if r.i in told or r.i == best else int(r.i == view.carrier))
		_tags[id] = {"i": r.i, "name": names[r.i], "at": at, "depth": -2.0 if id == _me else (-1.0 if r.i == view.carrier else n.far),
			"star": r.i == best}
	_places.step(delta, screen.grow(-2.0), _in_the_way)


## Who has the star after their name (the plan's index; -1: nobody): the server's player of the match, from the final
## whistle on (it does not tell how a match ends before it does), outside a replay.
func starred() -> int:
	if watch.tl.best.is_empty() or watch.in_replay() or watch.t < watch.plan.end_at:
		return -1
	return watch.plan.index_of(watch.tl.best)


## What a name that makes way does not go under when it can go elsewhere: the Game Master's caption.
func _in_the_way() -> Array[Array]:
	var c := watch.captions.caption()
	var out: Array[Array] = []
	if not c.is_empty():
		out.append(["the Game Master", c["rect"]])
	return out


## The pills over the players at this moment, far ones first (the one on the ball and then the viewer's own last): {i: the
## player, text, rect, depth: how far they are (m), alpha, at: the point over the player, up: the pill went up from it}.
## _process takes them from frame to frame.
func pills() -> Array[Dictionary]:
	_step(0.0)
	return _now()


func _now() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var rest: Array[Dictionary] = []
	for id: String in _tags:
		var t: Dictionary = _tags[id]
		var n: NamePlaces.Name = _places.names[id]
		if n.here > 0.0:
			out.append({"i": t.i, "text": t.name, "rect": n.now(), "depth": t.depth, "alpha": n.here, "at": t.at, "up": n.is_up(),
				"star": t.star})
		if n.here < 1.0:
			rest.append({"i": t.i, "text": str(watch.plan.players[int(t.i)].number), "depth": t.depth, "alpha": 1.0 - n.here, "at": t.at,
				"up": false, "star": false})
	rest.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.depth) < float(b.depth))
	var fs := text_size()
	for r: Dictionary in rest:
		r["rect"] = pill_rect(r.at, r.text, fs)
		if covered(r.rect, out) <= NUMBER_COVER:
			out.append(r)
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.depth) > float(b.depth))
	return out


## A pill's place for this text: its middle over the point, its bottom a little above it; `star`: with room for one after
## the text.
func pill_rect(at: Vector2, text: String, fs: float, star := false) -> Rect2:
	var isz := roundi(fs)
	var w := fs * (2.19 + (STAR if star else 0.0)) + _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	var h := _font.get_height(isz) + fs * 0.56
	return Rect2((at - Vector2(w * 0.5, h + fs * 0.3)).round(), Vector2(w, h).round())


## How much of a rect the placed pills cover, at most (0 to 1).
static func covered(rect: Rect2, placed: Array[Dictionary]) -> float:
	var most := 0.0
	var area := maxf(1.0, rect.get_area())
	for p: Dictionary in placed:
		var o: Rect2 = p.rect
		if o.intersects(rect):
			most = maxf(most, o.intersection(rect).get_area() / area)
	return most


## The pills in layers: a pill goes one layer over the farther pills it overlaps, and a layer draws all its pills'
## shapes, then all their text, so a nearer pill still covers a farther one. Each shape is a mesh made once for its look
## (_shape), only moved to its place: this control draws again in every frame, and a set of triangles drawn anew would
## get new GL objects each time, which a phone's browser frees only later.
func _draw() -> void:
	drawn = _now()
	if drawn.is_empty():
		return
	var fs := text_size()
	NamePlaces.draw_points(self, drawn.filter(func(p: Dictionary) -> bool: return p.up).map(func(p: Dictionary) -> Array:
		return [p.rect, p.at, Color(BG, BG.a * float(p.alpha))]))
	var isz := roundi(fs)
	var base := (_font.get_ascent(isz) - _font.get_descent(isz)) * 0.5
	var star := Vector2(_signs.get_string_size(STAR_SIGN, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x * 0.5,
		(_signs.get_ascent(isz) - _signs.get_descent(isz)) * 0.5)   # the star's half width, its baseline under the middle
	var layer := PackedInt32Array()
	var top := 0
	for a in drawn.size():
		var l := 0
		for b in a:
			if (drawn[b].rect as Rect2).intersects(drawn[a].rect):
				l = maxi(l, layer[b] + 1)
		layer.append(l)
		top = maxi(top, l)
	for l in top + 1:
		for a in drawn.size():
			if layer[a] == l:
				draw_mesh(_shape(drawn[a], fs)[2] as ArrayMesh, null, Transform2D(0.0, (drawn[a].rect as Rect2).position),
					Color(1, 1, 1, float(drawn[a].alpha)))
		for a in drawn.size():
			if layer[a] == l:
				var rect: Rect2 = drawn[a].rect
				draw_string(_font, Vector2(rect.position.x + fs * 1.57, rect.get_center().y + base), String(drawn[a].text),
					HORIZONTAL_ALIGNMENT_LEFT, -1, isz, Color(INK, INK.a * float(drawn[a].alpha)))
				if drawn[a].star:
					draw_string(_signs, Vector2(rect.end.x - fs * 1.05 - star.x, rect.get_center().y + star.y), STAR_SIGN,
						HORIZONTAL_ALIGNMENT_LEFT, -1, isz, Color(STAR_GOLD, float(drawn[a].alpha)))


## A pill's points at (0, 0), their colours and its mesh, kept by its look: the dark pill with a thin rim (bright on the
## one on the ball, mint on the viewer's own, as their pill in the club) and a soft edge, and the dot in the side's
## colour (the keeper's own) with a light ring.
func _shape(p: Dictionary, fs: float) -> Array:
	var size: Vector2 = (p.rect as Rect2).size
	var colour: Color = watch.view.rigs[int(p.i)].colour
	var on_ball := int(p.i) == watch.view.carrier
	var mine := watch.plan.players[int(p.i)].id == _me
	var key := "%d %d %.2f %s %s %s" % [size.x, size.y, fs, on_ball, mine, colour.to_html()]
	if _shapes.has(key):
		return _shapes[key]
	if _shapes.size() > 512:
		_shapes.clear()
	var fill := Color(BG, 0.94 if on_ball else BG.a)
	var rim := Color(NamePills.MINT, 0.9) if mine else Color(1, 1, 1, 0.7 if on_ball else 0.1)
	var edge := fill.blend(rim)
	var rad := size.y * 0.5
	var wide := RIM_MINE if mine else RIM
	var pts := PackedVector2Array([Vector2(size.x * 0.5, rad)])
	var cols := PackedColorArray([fill])
	for ring: Array in [[rad, fill], [rad - wide, rim], [rad, rim], [rad, edge], [rad + RIM, Color(edge, 0.0)]]:
		pts.append_array(_outline(size, ring[0]))
		cols.append_array(_same(ring[1], 2 * ENDS))
	var c := Vector2(fs * 0.62 + fs * 0.275, rad)
	var dr := fs * 0.275
	var light := Color(1, 1, 1, 0.6)
	pts.append(c)
	cols.append(colour)
	for ring: Array in [[dr, colour], [dr - 0.5, light], [dr + 0.5, light], [dr + 1.5, Color(light, 0.0)]]:
		pts.append_array(_circle(c, ring[0]))
		cols.append_array(_same(ring[1], DOT))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pts
	arrays[Mesh.ARRAY_COLOR] = cols
	arrays[Mesh.ARRAY_INDEX] = _indices(1)
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_FLAG_USE_2D_VERTICES)
	_shapes[key] = [pts, cols, mesh]
	return _shapes[key]


## The triangles of this many pills, each pill's points following the one before's.
func _indices(count: int) -> PackedInt32Array:
	if _index.has(count):
		return _index[count]
	var one := PackedInt32Array()
	var n := 2 * ENDS
	_fan(one, 0, 1, n)                     # the fill
	_band(one, 1 + n, 1 + 2 * n, n)        # the rim
	_band(one, 1 + 3 * n, 1 + 4 * n, n)    # the soft edge
	var d := 1 + 5 * n
	_fan(one, d, d + 1, DOT)               # the dot
	_band(one, d + 1 + DOT, d + 1 + 2 * DOT, DOT)  # its light ring
	_band(one, d + 1 + 2 * DOT, d + 1 + 3 * DOT, DOT)  # its soft edge
	var out := PackedInt32Array()
	for k in count:
		for v in one:
			out.append(v + k * POINTS)
	_index[count] = out
	return out


## A pill's outline at this distance from the middle line of its round ends (2 * ENDS points, around it).
static func _outline(size: Vector2, d: float) -> PackedVector2Array:
	var rad := size.y * 0.5
	var out := PackedVector2Array()
	for i in ENDS:
		out.append(Vector2(rad, rad) + Vector2.from_angle(PI * 0.5 + PI * i / (ENDS - 1)) * d)
	for i in ENDS:
		out.append(Vector2(size.x - rad, rad) + Vector2.from_angle(-PI * 0.5 + PI * i / (ENDS - 1)) * d)
	return out


static func _circle(c: Vector2, d: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in DOT:
		out.append(c + Vector2.from_angle(TAU * i / DOT) * d)
	return out


static func _same(colour: Color, n: int) -> PackedColorArray:
	var out := PackedColorArray()
	out.resize(n)
	out.fill(colour)
	return out


## Triangles from a middle point to a ring of n points.
static func _fan(out: PackedInt32Array, mid: int, ring: int, n: int) -> void:
	for i in n:
		out.append(mid)
		out.append(ring + i)
		out.append(ring + (i + 1) % n)


## Triangles joining two rings of n points.
static func _band(out: PackedInt32Array, a: int, b: int, n: int) -> void:
	for i in n:
		var j := (i + 1) % n
		for v in [a + i, b + i, b + j, a + i, b + j, a + j]:
			out.append(v)
