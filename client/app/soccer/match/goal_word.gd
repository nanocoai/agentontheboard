class_name GoalWord
extends Control
## "GOAL!" over the goal that the ball has just gone into, big and in the colour of the side that scored, with the
## scorer and the new score under it, for about a second and a half: on the club's pitch (SoccerLive) and in the watch
## (SoccerWatch), from the very frame in which the ball is in (docs/soccer-match.md, "A goal").
##
## It names the scorer by their first name (by the whole one when another player shares it), says "You" for the viewer's
## own goal, and says so when it is an own goal. A goal that fell a while ago gets no word (fresh): who comes in late, or
## whose tab slept through it, hears nothing of it here.
##
## Its foot is over the crossbar, so the ball in the net stays in sight, and it goes with the goal as the camera moves. It
## is whole on the screen (in its safe area), clear of the cards and the buttons (keep_off, place) and of the viewer's and
## the scorer's names (names); where one of these has the place over the goal, it goes beside the goal and the scorer,
## not over them (sights); with the goal out of the picture it is at the edge on that side. It is to be read on grass, in the evening and before the sky: thick letters with
## an edge (white, or dark round a light colour) and a dark shade round them, and the line under them on a dark pill like
## the players' tags. It comes in with a jump; for who asks their system for less motion (Layout.less_motion) it is there
## at once, at its size. It is drawn in 2D, so it is sharp at any quality of the 3D.
##
## Its owner moves its time on (step), so a pause holds it. While no goal has fallen it is hidden and costs nothing.

const WORD := "GOAL!"
const LIFE := 1.5                  ## it is there this long (s),
const OUT := 0.22                  ## and fades out at the end of it
const FRESH := 0.6                 ## a goal that fell longer ago than this (s) is no news any more
const IN := 0.07                   ## the jump: from START of its size to MOST of it in this long (s), then it settles
const START := 0.6
const MOST := 1.35
const BIG := 0.15                  ## the letters' size, as a share of the screen's shorter side,
const BIG_LEAST := 46.0            ## at least,
const BIG_MOST := 116.0            ## and at most
const SMALL := 0.3                 ## the small line's, as a share of the letters',
const SMALL_LEAST := 15.0          ## at least
const CAPITAL := 0.72              ## how high a capital is, as a share of a font's size
const EDGE := 0.05                 ## the letters' edge, and the shade round it, as shares of their size
const SHADE := 0.1
const OVER := 0.5                  ## its foot is this far over the crossbar (m)
const ROOM := 6.0                  ## it keeps this far from the screen's edges, the cards and the buttons
const LOOK := 0.5                  ## it looks where those are this often (s)
const DOWN := 1.6                  ## out of a card's way it goes aside or up rather than down, where people play: a point
                                   ## down counts as so many
const DEEP := 1.1                  ## a goal's net ends this far behind its line (m)
const BODY := Vector2(0.4, 1.4)    ## a scorer to be seen: half their width with their arms, and their height (m)
const PARTS := 4                   ## what warm() draws, one after the other: the small line, and three of the big word
const DARK := Color(0.05, 0.07, 0.09)
const INK := Color(1, 1, 1, 0.98)

var camera: Camera3D               ## who sees the goal; null: the camera of this control's own viewport
var keep_off := Callable()         ## what it keeps clear of: () -> Array[Rect2], in this control's units,
var names := Callable()            ## and whose names: (ids: PackedStringArray) -> Array[Rect2], their pills where they show
var word := ""                     ## what it says now ("": nothing),
var line := ""                     ## and under it
var age := 0.0                     ## since when (s)
var _colour := Color.WHITE
var _mine := false                 ## the viewer's own goal: the pill has the mint rim of their own tag
var _goal := Vector3.ZERO          ## over the goal, in the world
var _sights: Array[PackedVector3Array] = []   ## what is to be seen beside it, there: the corners of each
var _jump := true
var _boxes: Array[Rect2] = []
var _who := PackedStringArray()    ## the scorer and the viewer: their names stay whole
var _looked := 0.0
var _was := Vector2.INF            ## where it was drawn last
var _warm := ""                    ## what is still to be drawn once unseen (warm): the small line's letters,
var _warming := 0                  ## and the parts of it that are left, one a frame
var _font: Font
var _thin: Font
var _pill := StyleBoxFlat.new()


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = false
	_font = Ui.font(900, true)
	_thin = Ui.font(800, true)
	_pill.bg_color = SoccerTags.BG
	_pill.anti_aliasing_size = 0.8


# --- what it says --------------------------------------------------------------------------------------------------------

## Whether a goal that fell `ago` seconds ago is news.
static func fresh(ago: float) -> bool:
	return ago >= 0.0 and ago < FRESH


## The word and the line under it for the goal `m`, for the viewer `me`: the scorer, and the score after it (the home
## side's first, as on every board).
static func words(tl: SoccerTimeline, m: SoccerTimeline.Moment, me: String) -> PackedStringArray:
	var sc := tl.score_at(m.t)
	var score := LiveScore.pair(sc[0], sc[1])
	var by := tl.player(m.by)
	if by == null:
		return PackedStringArray([WORD, score])
	var who := by.name.get_slice(" ", 0)
	if tl.all_players().any(func(p: SoccerTimeline.Player) -> bool: return p != by and p.name.get_slice(" ", 0) == who):
		who = by.name
	who = "You" if by.id == me else WorldWords.name_in(SoccerTags.short_name(who))
	return PackedStringArray([WORD, WorldWords.sentence("%s%s  %s" % [who, " (own goal)" if by.team != m.side else "", score])])


## The word's colours for a side's: {letters, edge, shade}.
static func colours(side: Color) -> Dictionary:
	var light := side.srgb_to_linear().get_luminance() > 0.45   # white would not stand out round it
	return {"letters": Color(side, 1.0), "edge": DARK if light else Color.WHITE, "shade": Color(DARK, 0.5)}


## The point over the crossbar of the goal where `m` fell, in the pitch's frame.
static func over(plan: SoccerPlan, m: SoccerTimeline.Moment) -> Vector3:
	var g := plan.goal_of(m.side, m.t)
	return Vector3(g.x, plan.goal_h + OVER, g.y)


## What a person wants to see at the goal `m` besides the word: that goal, with the ball in it, and the scorer where they
## run while the word is there; the corners of each in the world, where `view` draws the match.
static func sights(plan: SoccerPlan, m: SoccerTimeline.Moment, view: Node3D) -> Array[PackedVector3Array]:
	var g := plan.goal_of(m.side, m.t)
	var net := PackedVector3Array()
	for x: float in [g.x, g.x + DEEP * signf(g.x)]:
		for z: float in [-plan.goal_w, plan.goal_w]:
			net.append_array([Vector3(x, 0.0, g.y + z), Vector3(x, plan.goal_h, g.y + z)])
	var out: Array[PackedVector3Array] = [view.global_transform * net]
	var by := plan.index_of(m.by)
	if by >= 0:
		for k in 3:
			var p := plan.pos(by, m.t + LIFE * k / 2.0)
			var one := PackedVector3Array()
			for d: Vector2 in [Vector2(-BODY.x, 0.0), Vector2(BODY.x, 0.0), Vector2(0.0, -BODY.x), Vector2(0.0, BODY.x)]:
				one.append_array([Vector3(p.x + d.x, 0.0, p.y + d.y), Vector3(p.x + d.x, BODY.y, p.y + d.y)])
			out.append(view.global_transform * one)
	return out


# --- its life ------------------------------------------------------------------------------------------------------------

## The goal `m` has just fallen: the word shows from this frame on, over `goal` (a point in the world). `seen`: what it
## does not cover when it cannot be there (sights).
func say(tl: SoccerTimeline, m: SoccerTimeline.Moment, goal: Vector3, seen: Array[PackedVector3Array] = []) -> void:
	var me := OfficeActions.me()
	var w := words(tl, m, me)
	word = w[0]
	line = w[1]
	age = 0.0
	_colour = tl.teams[m.side].colour
	_mine = not me.is_empty() and m.by == me
	_who = PackedStringArray([m.by] if me.is_empty() or _mine else [m.by, me])
	_goal = goal
	_sights = seen
	_jump = not Layout.less_motion.call()
	_was = Vector2.INF
	_warming = 0
	_look()
	visible = true
	queue_redraw()


## Its time moves on by `delta` seconds (0: it is held).
func step(delta: float) -> void:
	if word.is_empty():
		if _warming > 0:
			_warming -= 1
			visible = _warming > 0
			queue_redraw()
		return
	age += delta
	if age >= LIFE:
		clear()
		return
	_looked += delta
	if _looked >= LOOK:
		_look()
	queue_redraw()


func clear() -> void:
	word = ""
	line = ""
	visible = false


## Draws all the letters that a goal of this match may need, where nobody sees them, a part in each of the next frames
## (PARTS): a font makes its letters the first time they are drawn at a size, and that takes a moment that a goal has no
## time for.
func warm(tl: SoccerTimeline) -> void:
	_warm = "0123456789 – You (own goal)"
	for p in tl.all_players():
		_warm += p.name
	if word.is_empty():
		_warming = PARTS + 1
		visible = true


func _look() -> void:
	_looked = 0.0
	_boxes.clear()
	if keep_off.is_valid():
		for b: Rect2 in keep_off.call():
			if b.has_area():
				_boxes.append(b.grow(ROOM))
	if names.is_valid() and not _who.is_empty():
		for b: Rect2 in names.call(_who):
			if b.has_area():
				_boxes.append(b.grow(ROOM))


# --- where it goes -------------------------------------------------------------------------------------------------------

## What shows now, for tests and pictures: {word, line, colour, rect (at its own size), scale, alpha, age, small (the
## size of the small line's letters)}; {} when nothing does.
func now() -> Dictionary:
	if word.is_empty():
		return {}
	return {"word": word, "line": line, "colour": _colour, "rect": _box(), "scale": _scale(), "alpha": _alpha(), "small": _small(), "age": age}


## Where a box of this size goes so that the middle of its foot is as near to `at` as can be: whole on the screen and
## clear of `boxes`; when it cannot stand at `at` for them, clear of `seen` too, where there is such a place. `was`: where
## it was a frame ago; a place by it goes before another one as near. With no free place: on the screen.
static func place(at: Vector2, box: Vector2, screen: Rect2, boxes: Array[Rect2], was := Vector2.INF, seen: Array[Rect2] = []) -> Rect2:
	var want := _inside((at - Vector2(box.x * 0.5, box.y)).round(), box, screen)
	var near := _free(want, box, screen, boxes, was)
	if not near.has_area():
		return want
	if seen.is_empty() or near == want and want.end.y <= at.y + 1.0:
		return near
	var beside := _free(want, box, screen, boxes + seen, was, seen)
	return beside if beside.has_area() else near


## The place nearest to `want` that is clear of `boxes`; none: no area. It looks past those in the way and past `also`.
static func _free(want: Rect2, box: Vector2, screen: Rect2, boxes: Array[Rect2], was: Vector2, also: Array[Rect2] = []) -> Rect2:
	var here := boxes.filter(func(b: Rect2) -> bool: return b.intersects(want))
	if here.is_empty():
		return want
	for some: Array in [here + also, boxes]:   # past those in its way; when others are there, past any of them
		var xs: Array[float] = [want.position.x]
		var ys: Array[float] = [want.position.y]
		for b: Rect2 in some:
			xs.append_array([floorf(b.position.x - box.x), ceilf(b.end.x)])
			ys.append_array([floorf(b.position.y - box.y), ceilf(b.end.y)])
		var best := INF
		var out := Rect2()
		for x in xs:
			for y in ys:
				var r := _inside(Vector2(x, y), box, screen)
				var off := r.position - want.position
				off.y *= DOWN if off.y > 0.0 else 1.0
				var d := off.length() + (r.position.distance_to(was) * 0.5 if was.is_finite() else 0.0)
				if d < best and not boxes.any(func(b: Rect2) -> bool: return b.intersects(r)):
					best = d
					out = r
		if best < INF:
			return out
	return Rect2()


static func _inside(at: Vector2, box: Vector2, screen: Rect2) -> Rect2:
	return Rect2(at.clamp(screen.position, (screen.end - box).max(screen.position)), box)


func _cam() -> Camera3D:
	return camera if camera != null else get_viewport().get_camera_3d()


## Where the goal is in this control now; for one behind the camera, the edge on its side.
func _at() -> Vector2:
	var cam := _cam()
	if cam == null:
		return size * Vector2(0.5, 0.4)
	if cam.is_position_behind(_goal):
		return size * Vector2(0.0 if cam.to_local(_goal).x < 0.0 else 1.0, 0.4)
	return cam.unproject_position(_goal) * (size / cam.get_viewport().get_visible_rect().size)


## Where what is to be seen beside it is in this control now: what of it is on the screen.
func _seen() -> Array[Rect2]:
	var out: Array[Rect2] = []
	var cam := _cam() if not _sights.is_empty() else null
	if cam == null:
		return out
	var px := size / cam.get_viewport().get_visible_rect().size
	for corners in _sights:
		if corners.is_empty() or cam.is_position_behind(corners[0]):
			continue
		var r := Rect2(cam.unproject_position(corners[0]) * px, Vector2.ZERO)
		for c in corners:
			r = r.expand(cam.unproject_position(c) * px)
		r = r.intersection(Rect2(Vector2.ZERO, size))
		if r.has_area():
			out.append(r)
	return out


func _screen() -> Rect2:
	var i := Layout.insets
	return Rect2(i.x, i.y, size.x - i.x - i.z, size.y - i.y - i.w).grow(-ROOM)


func _box() -> Rect2:
	return place(_at(), _extent(), _screen(), _boxes, _was, _seen())


func _big() -> float:
	return roundf(clampf(minf(size.x, size.y) * BIG, BIG_LEAST, BIG_MOST))


func _small() -> float:
	return roundf(maxf(_big() * SMALL, SMALL_LEAST))


func _pill_size() -> Vector2:
	var fs := _small()
	return Vector2(_thin.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, int(fs)).x + fs * 1.4, fs * 1.6).ceil()


## Its size: the word with its edge, the small line's pill under it.
func _extent() -> Vector2:
	var fs := _big()
	var w := _font.get_string_size(WORD, HORIZONTAL_ALIGNMENT_LEFT, -1, int(fs)).x
	var p := _pill_size()
	return Vector2(maxf(w + fs * SHADE * 2.0, p.x), fs * (CAPITAL + SHADE * 2.0) + p.y).ceil()


func _scale() -> float:
	if not _jump:
		return 1.0
	if age < IN:
		return lerpf(START, MOST, age / IN)
	return 1.0 + (MOST - 1.0) * exp((IN - age) * 11.0)


func _alpha() -> float:
	return clampf((LIFE - age) / OUT, 0.0, 1.0)


# --- drawing -------------------------------------------------------------------------------------------------------------

func _draw() -> void:
	if word.is_empty():
		if _warming == PARTS:
			draw_string(_thin, Vector2(0.0, size.y * 0.5), _warm, HORIZONTAL_ALIGNMENT_LEFT, -1, int(_small()), Color(INK, 0.004))
		elif _warming > 0:
			_letters(Vector2(0.0, size.y * 0.5), 0.004, _warming)
		return
	var r := _box()
	var s := _screen()
	_was = r.position
	# it jumps up from its foot, and by the screen's edge away from it
	var k := clampf((r.position.x - s.position.x) / maxf(1.0, s.size.x - r.size.x), 0.0, 1.0)
	var foot := Vector2(lerpf(r.position.x, r.end.x, k), r.end.y)
	var sc := _scale()
	var a := _alpha()
	draw_set_transform(foot, 0.0, Vector2(sc, sc))
	var fs := _big()
	var left := r.position - foot
	var w := _font.get_string_size(WORD, HORIZONTAL_ALIGNMENT_LEFT, -1, int(fs)).x
	_letters(left + Vector2((r.size.x - w) * 0.5, fs * (CAPITAL + SHADE)), a)
	var p := _pill_size()
	var at := left + Vector2((r.size.x - p.x) * 0.5, r.size.y - p.y)
	_pill.bg_color.a = SoccerTags.BG.a * a
	_pill.set_corner_radius_all(int(p.y * 0.5))
	_pill.set_border_width_all(2 if _mine else 0)
	_pill.border_color = Color(NamePills.MINT, 0.9 * a)
	draw_style_box(_pill, Rect2(at, p))
	var ss := int(_small())
	var base := p.y * 0.5 + (_thin.get_ascent(ss) - _thin.get_descent(ss)) * 0.5
	draw_string(_thin, at + Vector2(ss * 0.7, base), line, HORIZONTAL_ALIGNMENT_LEFT, -1, ss, Color(INK, INK.a * a))


## The big letters from `at` (their line's left end): the shade, the edge over it, the letters in the side's colour; or
## only one of these three (`part`: 3, 2 or 1). (A font's outline is as wide as a quarter of the size it is asked for.)
func _letters(at: Vector2, a: float, part := 0) -> void:
	var fs := _big()
	var c := colours(_colour)
	var px := int(fs)
	if part in [0, 3]:
		draw_string_outline(_font, at + Vector2(0.0, fs * 0.03), WORD, HORIZONTAL_ALIGNMENT_LEFT, -1, px, int(fs * SHADE * 4.0), Color(c.shade, (c.shade as Color).a * a))
	if part in [0, 2]:
		draw_string_outline(_font, at, WORD, HORIZONTAL_ALIGNMENT_LEFT, -1, px, int(fs * EDGE * 4.0), Color(c.edge, a))
	if part in [0, 1]:
		draw_string(_font, at, WORD, HORIZONTAL_ALIGNMENT_LEFT, -1, px, Color(c.letters, a))
