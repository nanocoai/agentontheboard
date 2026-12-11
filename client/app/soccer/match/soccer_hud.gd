class_name SoccerHud
extends Control
## Everything 2D over the match (SoccerWatch), on a 960 x 640 canvas scaled to fit the window like the padel game's
## (bars reach the window's edges; the score keeps to the top and the controls to the bottom). On an upright phone
## the canvas shows its middle NARROW_W, bigger, and the controls take two rows. Everything keeps inside the safe area
## (Layout.insets: a notch, a camera cutout, the home bar): the score under a notch at the top, the controls' row above
## the home bar (the bar's dark ground still reaches the window's edge), the buttons and the lines clear of a notch at
## a side. With no safe area, every part is where it always was. The score in the corner with the clock and LIVE or
## REPLAY, a line for each big moment, the cards (the line-ups before the kickoff, half time, the end with the stats
## and the player of the match) and the controls: play or pause, skip to the next highlight, the time bar (seek; goals
## marked in their side's colour), back to live, close. Buttons are drawn here and found with button_at(); SoccerWatch
## acts on them.
##
## The score is always the timeline's at the match clock (SoccerTimeline.score_at): a moment counts once its time
## has come, never earlier, and a replay does not change it.

const W := 960.0
const H := 640.0
const INK := Color("1f2a24")
const CREAM := Color("fbf8f1")
const GOLD := Color("f2c14e")
const DARK := Color(0.07, 0.09, 0.11, 0.86)
const RED := Color("e0483a")
const BAR_Y := 594.0                ## the controls' bar (on a wide window; _bar_y)
const NARROW_W := 680.0             ## the canvas width an upright phone shows (the cards fit)
const LINE_S := 5.0                 ## a line over the controls stays this long (s)

var watch: SoccerWatch
var lines: Array[Dictionary] = []   ## the moments' lines: {text, colour, age}
var _buttons: Array[Dictionary] = []
var _s := 1.0
var _o := Vector2.ZERO
var _narrow := false                ## an upright phone: the narrow layout
var _dy := 0.0                      ## how far the cards are moved down (to the middle of a tall window)
var _t := 0.0
var _sb := StyleBoxFlat.new()


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_sb.anti_aliasing = true
	_sb.anti_aliasing_size = 0.8


func _process(delta: float) -> void:
	_t += delta
	var i := 0
	while i < lines.size():
		lines[i].age = float(lines[i].age) + delta
		if float(lines[i].age) > LINE_S:
			lines.remove_at(i)
			continue
		i += 1
	queue_redraw()


## A line for a big moment (a goal, a save, half time), over the controls for a few seconds.
func say(text: String, colour := CREAM) -> void:
	lines.append({"text": text, "colour": colour, "age": 0.0})
	if lines.size() > 2:
		lines.pop_front()


func clear_lines() -> void:
	lines.clear()


## The score this draws: the timeline's at the match clock (never the replay's time; the furthest it got, when a
## live clock steps back).
func score_shown() -> PackedInt32Array:
	return watch.tl.score_at(watch.score_time()) if watch != null and watch.tl != null else PackedInt32Array([0, 0])


func button_at(p: Vector2) -> String:
	var q := to_canvas(p)
	for i in range(_buttons.size() - 1, -1, -1):
		var b: Dictionary = _buttons[i]
		if (b.r as Rect2).has_point(q):
			return String(b.id)
	return ""


## The time bar's time under a point of this control (-1 when not over it); `drag`: anywhere along it.
func seek_time(p: Vector2, drag := false) -> float:
	var q := to_canvas(p)
	var bar := _seek_rect()
	if not drag and not bar.grow(6.0).has_point(q):
		return -1.0
	var k := clampf((q.x - bar.position.x) / bar.size.x, 0.0, 1.0)
	return lerpf(watch.bar_from(), watch.bar_to(), k)


func to_canvas(p: Vector2) -> Vector2:
	return (p - _o) / _s


# --- drawing ---------------------------------------------------------------------------------------------------------

## The canvas's scale and place in this control (and the narrow layout on an upright phone); _draw() calls it.
func layout() -> void:
	_narrow = size.x < size.y
	if _narrow:
		_s = size.x / NARROW_W
		_o = Vector2(size.x * 0.5 - W * 0.5 * _s, 0.0)
	else:
		_s = minf(size.x / W, size.y / H)
		_o = (size - Vector2(W, H) * _s) * 0.5


## The 960 x 640 canvas's scale in this control (the players' tags follow it).
func canvas_scale() -> float:
	layout()
	return _s


## Where the time bar is in this control's pixels (tests).
func seek_bar_px() -> Rect2:
	var bar := _seek_rect()
	return Rect2(_o + bar.position * _s, bar.size * _s)


## What a caption keeps off (SoccerCaptions), in this control's pixels: the score in its corner with the clock under it,
## the controls' bar, and the card up now with its buttons (empty rects for those not shown).
func kept_clear() -> Dictionary:
	var out := {"score": Rect2(), "controls": Rect2(), "card": Rect2()}
	if watch == null or watch.tl == null or watch.missing:
		return out
	layout()
	var card := watch.card()
	out.card = card_px(card)
	if card != "lineups":
		out.score = _px(_score_rect())
	out.controls = _px(Rect2(_left(), _bar_y(), _right() - _left(), _bottom() - _bar_y()))
	return out


## Where a card ("lineups", "half", "end") is in this control's pixels, with its buttons and shadow; empty for none.
func card_px(card: String) -> Rect2:
	var cr := _card_rect(card)
	if not cr.has_area():
		return Rect2()
	layout()
	var dy := (_safe_top() + _bar_y()) * 0.5 - BAR_Y * 0.5
	return _px(Rect2(cr.position + Vector2(0.0, dy), cr.size).grow(20.0))


## Where the lines over the controls are, in this control's pixels (SoccerCaptions keeps off them): `texts` oldest
## first, as `lines` holds them (the newest is lowest).
func lines_px(texts: PackedStringArray) -> Array[Rect2]:
	var out: Array[Rect2] = []
	if texts.is_empty():
		return out
	layout()
	for r in _line_rects(texts):
		out.append(_px(r))
	return out


func _px(r: Rect2) -> Rect2:
	return Rect2(_o + r.position * _s, r.size * _s)


func _draw() -> void:
	if watch == null:
		return
	layout()
	_buttons.clear()
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	if watch.in_replay():
		_vignette(0.5)
	# the cards in the middle between the score and the controls (as designed on the 960 x 640 canvas)
	_shift((_safe_top() + _bar_y()) * 0.5 - BAR_Y * 0.5)
	if watch.missing:
		_missing()
		return
	if watch.tl == null:
		_loading()
		return
	var card := watch.card()
	match card:
		"lineups":
			_lineups()
		"half":
			_stats_card("Half time")
		"end":
			_stats_card("Full time")
	_shift(0.0)
	if card != "lineups":
		_score_bug()
	_lines()
	_controls()
	if watch.warming():
		# drawn under it all the same, so their words are ready (a first draw of text at a size is slow)
		_shift((_safe_top() + _bar_y()) * 0.5 - BAR_Y * 0.5)
		_loading()


## Draws what follows `dy` canvas units lower (its buttons are found there too).
func _shift(dy: float) -> void:
	_dy = dy
	draw_set_transform(_o + Vector2(0.0, dy * _s), 0.0, Vector2(_s, _s))


## The match asked for is not in the feed any more: said plainly, with a way out.
func _missing() -> void:
	var r := Rect2(250, 230, 460, 170)
	_card_frame(r)
	_txt("This match is not available", 480, r.position.y + 46, 22, 900, INK, 0, 420)
	_txt("It is no longer in the world's matches.", 480, r.position.y + 80, 14, 700, Color("6b7a70"), 0, 420)
	_button("close", Rect2(410, r.position.y + 112, 140, 32), "Close", GOLD, INK, 14)


func _loading() -> void:
	_rr(Rect2(330, 280, 300, 80), 20, DARK)
	var dots := ".".repeat(1 + int(_t * 3.0) % 3)
	_txt("Getting the match ready" + dots, 480, 320, 18, 800, CREAM)


func _left() -> float:
	return -_o.x / _s


func _right() -> float:
	return (size.x - _o.x) / _s


func _bottom() -> float:
	return (size.y - _o.y) / _s


func _top() -> float:
	return -_o.y / _s


## The safe area's edges on the canvas (Layout.insets: a notch, a camera cutout, the home bar); the window's edges
## when it has none.
func _safe_left() -> float:
	return _left() + Layout.insets.x / _s


func _safe_right() -> float:
	return _right() - Layout.insets.z / _s


func _safe_top() -> float:
	return _top() + Layout.insets.y / _s


func _safe_bottom() -> float:
	return _bottom() - Layout.insets.w / _s


## The canvas's part inside the safe area across, on a wide window: [left, right] (0 and W unless a notch or a cutout
## at a side comes into the canvas). The controls' row keeps its places from these.
func _row_span() -> Vector2:
	return Vector2(maxf(0.0, _safe_left()), minf(W, _safe_right()))


## The controls' bar keeps to the window's bottom edge: one row, or two on an upright phone. Its parts, and where a
## touch finds them (down to 40 under the bar's top; 74 on an upright phone), keep above a home bar: the bar's own room
## under them may reach into it, as its dark ground does.
func _bar_y() -> float:
	if _narrow:
		return minf(_bottom() - 84.0, _safe_bottom() - 74.0)
	return minf(_bottom() - (H - BAR_Y), _safe_bottom() - 40.0)


## The time bar: in the controls' row, or a row of its own over the buttons on an upright phone.
func _seek_rect() -> Rect2:
	if _narrow:
		return Rect2(_safe_left() + 22.0, _bar_y() + 12.0, _safe_right() - _safe_left() - 44.0, 22.0)
	var span := _row_span()
	return Rect2(span.x + 150.0, _bar_y() + 12.0, (span.y - 250.0) - (span.x + 150.0), 22.0)


func _font(weight: int) -> Font:
	return Ui.font(weight, weight >= 800)


## Text centred on (x, y) (align 0), or starting at x (align -1), or ending at x (align 1); y is the middle.
func _txt(text: String, x: float, y: float, fs: float, weight: int, col: Color, align := 0, max_w := 0.0) -> float:
	var f := _font(weight)
	var isz := maxi(1, roundi(fs))
	var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	if max_w > 0.0 and w > max_w:
		isz = maxi(1, roundi(fs * max_w / w))
		w = f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	var left := x - w * 0.5 if align == 0 else (x if align < 0 else x - w)
	var base := y + (f.get_ascent(isz) - f.get_descent(isz)) * 0.5
	draw_string(f, Vector2(left, base), text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz, col)
	return w


func _tw(text: String, fs: float, weight: int) -> float:
	return _font(weight).get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, maxi(1, roundi(fs))).x


func _rr(r: Rect2, rad: float, fill: Color, border := Color(0, 0, 0, 0), bw := 0.0) -> void:
	_sb.bg_color = fill
	_sb.set_corner_radius_all(int(rad))
	_sb.border_color = border
	_sb.set_border_width_all(int(bw))
	_sb.draw_center = fill.a > 0.0
	draw_style_box(_sb, r)


func _button(id: String, r: Rect2, title: String, bg := CREAM, fg := INK, fs := 15.0) -> void:
	_rr(r, minf(r.size.y * 0.5, 16.0), bg)
	_txt(title, r.get_center().x, r.get_center().y, fs, 800, fg, 0, r.size.x - 12.0)
	_buttons.append({"id": id, "r": Rect2(r.position + Vector2(0.0, _dy), r.size)})


func _vignette(k: float) -> void:
	var c := Color(0, 0, 0, 0.0)
	var edge := Color(0.05, 0.04, 0.0, 0.55 * k)
	var w := size.x
	var h := size.y
	var band := minf(w, h) * 0.16
	draw_rect(Rect2(0, 0, w, band), edge.lerp(c, 0.3))
	draw_rect(Rect2(0, h - band, w, band), edge.lerp(c, 0.3))


# --- the score, the lines, the controls ----------------------------------------------------------------------------------

## The score's corner on the canvas: the score and the clock row under it, with its LIVE or REPLAY badge.
func _score_rect() -> Rect2:
	var tl := watch.tl
	var w := _tw(tl.teams[0].short, 17, 900) + _tw(tl.teams[1].short, 17, 900) + 130.0
	var clock := _tw(_clock_text(), 14, 800) + 26.0 + 74.0
	return Rect2(maxf(16.0, _safe_left() + 16.0), _safe_top() + 16.0, maxf(w, clock), 66.0)


## The clock under the score: the minute, or the phase.
func _clock_text() -> String:
	var phase := watch.tl.phase_at(watch.t)
	if phase == "half_time":
		return "Half time"
	if phase == "end":
		return "Full time"
	if phase == "pre":
		return "Kickoff soon"
	return "%d'" % watch.tl.minute_at(watch.t)


func _score_bug() -> void:
	var tl := watch.tl
	var sc := score_shown()
	var x := maxf(16.0, _safe_left() + 16.0)
	var y := _safe_top() + 16.0
	var home := tl.teams[0]
	var away := tl.teams[1]
	var w1 := _tw(home.short, 17, 900)
	var w2 := _tw(away.short, 17, 900)
	var total := 12.0 + 8.0 + w1 + 14.0 + 62.0 + 14.0 + w2 + 8.0 + 12.0
	_rr(Rect2(x, y, total, 38), 12, DARK)
	var cx := x + 12.0
	draw_rect(Rect2(cx, y + 9, 6, 20), home.colour)
	cx += 14.0
	_txt(home.short, cx, y + 19, 17, 900, CREAM, -1)
	cx += w1 + 14.0
	_rr(Rect2(cx, y + 5, 62, 28), 8, CREAM)
	_txt("%d – %d" % [sc[0], sc[1]], cx + 31, y + 19, 18, 900, INK)
	cx += 62.0 + 14.0
	_txt(away.short, cx, y + 19, 17, 900, CREAM, -1)
	cx += w2 + 8.0
	draw_rect(Rect2(cx, y + 9, 6, 20), away.colour)
	# the clock and LIVE / REPLAY under it
	var minute := _clock_text()
	_rr(Rect2(x, y + 42, _tw(minute, 14, 800) + 20.0, 24), 10, DARK)
	_txt(minute, x + 10.0, y + 54, 14, 800, CREAM, -1)
	var badge_x := x + _tw(minute, 14, 800) + 26.0
	if watch.in_replay():
		_rr(Rect2(badge_x, y + 42, 74, 24), 10, GOLD)
		_txt("REPLAY", badge_x + 37, y + 54, 13, 900, INK)
	elif watch.at_live():
		_rr(Rect2(badge_x, y + 42, 58, 24), 10, RED)
		draw_circle(Vector2(badge_x + 12, y + 54), 3.5 + 0.8 * sin(6.0 * _t), Color.WHITE)
		_txt("LIVE", badge_x + 35, y + 54.5, 12, 900, Color.WHITE)


func _lines() -> void:
	var texts := PackedStringArray()
	for l: Dictionary in lines:
		texts.append(String(l.text))
	var rects := _line_rects(texts)
	for i in range(lines.size() - 1, -1, -1):
		var l: Dictionary = lines[i]
		var a := clampf(float(l.age) / 0.25, 0.0, 1.0) * clampf((LINE_S - float(l.age)) / 0.6, 0.0, 1.0)
		_rr(rects[i], 17, Color(DARK, DARK.a * a))
		_txt(texts[i], rects[i].get_center().x, rects[i].get_center().y, 18, 800, Color(l.colour as Color, a))


## The lines' boxes on the canvas, over the controls: `texts` oldest first, the newest lowest, each above the next;
## in the window's middle, moved in from a notch or a cutout at a side when one would cut it.
func _line_rects(texts: PackedStringArray) -> Array[Rect2]:
	var out: Array[Rect2] = []
	out.resize(texts.size())
	var y := _bar_y() - 30.0
	for i in range(texts.size() - 1, -1, -1):
		var w := _tw(texts[i], 18, 800) + 32.0
		var r := Rect2(480 - w * 0.5, y - 17, w, 34)
		out[i] = Rect2(r.position + Vector2(_line_dx(r), 0.0), r.size)
		y -= 40.0
	return out


## How far a line's box moves across to keep inside the safe area: 0 when it is inside, or when it is wider than the
## safe area (it stays in the middle then).
func _line_dx(r: Rect2) -> float:
	var lo := _safe_left()
	var hi := _safe_right()
	if r.size.x > hi - lo:
		return 0.0
	if r.position.x < lo:
		return lo - r.position.x
	if r.end.x > hi:
		return hi - r.end.x
	return 0.0


func _controls() -> void:
	var l := _left()
	var r := _right()
	var by := _bar_y()
	draw_rect(Rect2(l, by, r - l, _bottom() - by), DARK)
	# the buttons' row: the bar's only row, or its second on an upright phone; inside the safe area across (a wide
	# window keeps the canvas's places unless a notch or a cutout comes into the canvas)
	var sl := _safe_left()
	var sr := _safe_right()
	var span := _row_span()
	var row := by + (46.0 if _narrow else 9.0)
	var bx := sl + 16.0 if _narrow else span.x + 16.0
	_button("pause", Rect2(bx, row, 56, 28), "Play" if watch.paused else "Pause", CREAM, INK, 13)
	_button("next", Rect2(bx + 64.0, row, 60, 28), "Skip", CREAM, INK, 13)
	# the time bar: what has been shown so far, goals as dots in their side's colour, the time now
	var bar := _seek_rect()
	var from := watch.bar_from()
	var to := watch.bar_to()
	_rr(bar, 11, Color(1, 1, 1, 0.14))
	var k := clampf((watch.t - from) / maxf(0.01, to - from), 0.0, 1.0)
	_rr(Rect2(bar.position, Vector2(maxf(bar.size.y, bar.size.x * k), bar.size.y)), 11, Color(1, 1, 1, 0.32))
	for m in watch.tl.goals(watch.bar_to()):
		var gk := clampf((m.t - from) / maxf(0.01, to - from), 0.0, 1.0)
		var c := watch.tl.teams[maxi(0, m.side)].colour
		draw_circle(Vector2(bar.position.x + bar.size.x * gk, bar.get_center().y), 5.0, c)
		draw_arc(Vector2(bar.position.x + bar.size.x * gk, bar.get_center().y), 5.0, 0, TAU, 16, Color(1, 1, 1, 0.8), 1.2, true)
	var hx := bar.position.x + bar.size.x * k
	draw_circle(Vector2(hx, bar.get_center().y), 8.0, CREAM)
	_buttons.append({"id": "seek", "r": bar.grow(6.0)})
	# the minute, LIVE (or back to live) or "Recorded", and Close at the end of the row
	var cx := sr - 16.0 - 84.0 if _narrow else span.y - 100.0
	var mx := (sl + sr) * 0.5 + 30.0 if _narrow else span.y - 218.0
	var mins := watch.tl.minute_at(watch.t)
	_txt("%d'" % mins, mx - 28.0 if _narrow else mx, row + 14.0, 15, 800, CREAM)
	var lx := mx if _narrow else span.y - 188.0
	if watch.live:
		if watch.at_live():
			_rr(Rect2(lx, row, 76, 28), 14, RED)
			_txt("LIVE", lx + 38.0, row + 14.0, 13, 900, Color.WHITE)
		else:
			_button("live", Rect2(lx, row, 76, 28), "Go live", CREAM, INK, 13)
	else:
		_txt("Recorded", lx + 38.0, row + 14.0, 13, 700, Color(1, 1, 1, 0.7))
	_button("close", Rect2(cx, row, 84, 28), "Close", CREAM, INK, 13)


# --- the cards --------------------------------------------------------------------------------------------------------

func _card_frame(r: Rect2) -> void:
	_rr(Rect2(r.position + Vector2(6, 8), r.size), 24, Color(0, 0, 0, 0.25))
	_rr(r, 24, CREAM, GOLD, 4.0)


## Where a card is on the canvas, as designed (before _shift moves it down): its frame, without its buttons under it.
func _card_rect(card: String) -> Rect2:
	match card:
		"lineups":
			var n := maxi(watch.tl.teams[0].players.size(), watch.tl.teams[1].players.size())
			var h := 150.0 + 22.0 * n
			return Rect2(150, maxf(70.0, 300.0 - h * 0.5), 660, h)
		"half", "end":
			var h2 := 300.0 if card == "end" else 250.0
			return Rect2(170, 290 - h2 * 0.5, 620, h2)
	return Rect2()


func _lineups() -> void:
	var tl := watch.tl
	var r := _card_rect("lineups")
	_card_frame(r)
	var kind := {"weekly": "Weekly match", "now": "Match", "practice": "Practice match"}
	_txt(String(kind.get(tl.kind, "Match")), 480, r.position.y + 32, 15, 700, Color("6b7a70"))
	var k0 := tl.moments[0].t if not tl.moments.is_empty() else 0.0
	var left := ceili(maxf(0.0, k0 - watch.t))
	_txt("Kickoff in %d" % left if left > 0 else "Kickoff", 480, r.position.y + 62, 30, 900, INK)
	for side in 2:
		var team := tl.teams[side]
		var cx := 320.0 if side == 0 else 640.0
		var y := r.position.y + 102.0
		draw_rect(Rect2(cx - 110, y - 12, 8, 24), team.colour)
		_txt(team.name, cx - 96, y, 19, 900, INK, -1, 200)
		y += 32.0
		for p in team.players:
			_txt(str(p.number), cx - 96, y, 14, 900, team.colour.darkened(0.25), -1)
			_txt(p.name + ("  (keeper)" if p.role == "gk" else ""), cx - 68, y, 14, 700, INK, -1, 170)
			y += 22.0


func _stats_card(title: String) -> void:
	var tl := watch.tl
	var sc := tl.score_at(watch.t)
	var st := tl.stats_at(watch.t)
	var end := title == "Full time"
	var r := _card_rect("end" if end else "half")
	_card_frame(r)
	var y := r.position.y
	_txt(title, 480, y + 34, 26, 900, INK)
	draw_rect(Rect2(260, y + 62, 8, 30), tl.teams[0].colour)
	_txt(tl.teams[0].name, 276, y + 77, 18, 900, INK, -1, 150)
	_txt("%d – %d" % [sc[0], sc[1]], 480, y + 77, 30, 900, INK)
	_txt(tl.teams[1].name, 684, y + 77, 18, 900, INK, 1, 150)
	draw_rect(Rect2(692, y + 62, 8, 30), tl.teams[1].colour)
	if end:
		var who := "A draw" if sc[0] == sc[1] else "%s win" % tl.teams[0 if sc[0] > sc[1] else 1].name
		_txt(who, 480, y + 108, 15, 700, Color("6b7a70"))
	var rows := [["Shots", "shots"], ["On target", "on_target"], ["Saves", "saves"], ["Possession", "play"]]
	var ry := y + (136.0 if end else 112.0)
	for row: Array in rows:
		var key := String(row[1])
		var a: Variant = st[0][key]
		var b: Variant = st[1][key]
		var ta := "%d%%" % roundi(float(a) * 100.0) if key == "play" else str(a)
		var tb := "%d%%" % roundi(float(b) * 100.0) if key == "play" else str(b)
		_txt(ta, 330, ry, 16, 900, INK)
		_txt(String(row[0]), 480, ry, 14, 700, Color("6b7a70"))
		_txt(tb, 630, ry, 16, 900, INK)
		ry += 26.0
	if end:
		var best := tl.best
		var bp := tl.player(best)
		if bp != null:
			_rr(Rect2(300, ry + 4, 360, 34), 17, Color("fff1cf"))
			_txt("Player of the match: %s" % bp.name, 480, ry + 21, 15, 900, Color("8a5a00"), 0, 340)
		_button("again", Rect2(330, r.end.y - 14, 140, 30), "Watch again", GOLD, INK, 14)
		_button("close", Rect2(490, r.end.y - 14, 140, 30), "Close", CREAM, INK, 14)
