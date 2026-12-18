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
## marked in their side's colour), LIVE or back to live (once the match is over: "Full time", or "Recorded" before its end),
## close. Buttons are drawn here and found with button_at(); SoccerWatch acts on them. The line-ups and half time have the
## middle of the screen; the full-time card stands at its foot (upright) or at its right, beside the winners
## (beside_the_card).
##
## On the phone layout (Layout: upright or held sideways) a unit of the canvas is a point at least, and the parts have
## places of their own for a thumb: each button takes a touch on TOUCH points both ways or more, APART from the next, the
## time bar over SEEK points of height, and no word is smaller than LEAST points.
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
const QUIET := Color("e9e4d6")   ## a button that asks for nothing, on a card: it stands out from CREAM
const BAR_Y := 594.0                ## the controls' bar (on a wide window; _bar_y)
const NARROW_W := 680.0             ## the canvas width an upright phone shows (the cards fit)
const LINE_S := 5.0                 ## a line over the controls stays this long (s)
# on a phone (points)
const TOUCH := 44.0                 ## a button takes a touch on this much at least, both ways
const PILL := 36.0                  ## and is drawn this high in the controls
const APART := 8.0                  ## at least this much is free between two places that take a touch
const SEEK := 32.0                  ## the time bar takes one over this much of height, upright (TOUCH in one row)
const WORDS := 14.0                 ## the buttons' words
const LEAST := 12.0                 ## the smallest letters: a text too wide even so ends in an ellipsis
const CARD_W := 480.0               ## a card is at most this wide

var watch: SoccerWatch
var lines: Array[Dictionary] = []   ## the moments' lines: {text, colour, age}
var _buttons: Array[Dictionary] = []
var _s := 1.0
var _o := Vector2.ZERO
var _narrow := false                ## an upright window or phone: the narrow layout
var _phone := false                 ## the phone layout
var _dy := 0.0                      ## how far the cards are moved down (to the middle of a tall window)
var _t := 0.0
var _sb := StyleBoxFlat.new()       ## only for a see-through box with a border (_rr); the others are RoundShapes
var _xf := Transform2D.IDENTITY     ## the drawing transform now (_shift)
var _screen := 1.0                  ## pixels of the screen in a unit of this control
var record := false                 ## tests: keep each text drawn (in drawn) while on
var drawn: Array = []               ## tests: [the text as drawn, its Rect2 in this control, its letters' size there, the
                                    ## whole text] of each text the last frame drew
var marked := PackedFloat32Array()  ## tests: the times of the goals the last frame marked on the time bar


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
	var at := _places()
	var bar: Rect2 = at.bar
	if not drag and not (at.seek as Rect2).has_point(q):
		return -1.0
	var k := clampf((q.x - bar.position.x) / bar.size.x, 0.0, 1.0)
	return lerpf(watch.bar_from(), watch.bar_to(), k)


func to_canvas(p: Vector2) -> Vector2:
	return (p - _o) / _s


# --- drawing ---------------------------------------------------------------------------------------------------------

## The canvas's scale and place in this control (and the narrow layout on an upright one); _draw() calls it.
func layout() -> void:
	_phone = Layout.phone
	_narrow = size.x < size.y
	_s = canvas_scale()
	if _phone:
		_s = maxf(_s, 1.0)   # a unit is a point at least
	_o = Vector2((size.x - W * _s) * 0.5, 0.0 if _narrow else (size.y - H * _s) * 0.5)


## The 960 x 640 canvas's scale in this control as a window shows it: the players' tags and the captions follow it (on a
## phone down to least sizes of their own).
func canvas_scale() -> float:
	return size.x / NARROW_W if size.x < size.y else minf(size.x / W, size.y / H)


## Where the time bar is in this control's pixels (tests).
func seek_bar_px() -> Rect2:
	return _px(_places().bar)


## What a caption keeps off (SoccerCaptions), in this control's pixels: the score in its corner with the clock under it,
## the controls' bar, and the card up now with its buttons (empty rects for those not shown).
func kept_clear() -> Dictionary:
	var out := {"score": Rect2(), "controls": Rect2(), "card": Rect2()}
	if watch == null or watch.tl == null or watch.missing:
		return out
	layout()
	var card := watch.card()
	out.card = card_px(card)
	if _signs(card):
		out.score = _px(_score_rect())
	out.controls = _px(Rect2(_left(), _bar_y(), _right() - _left(), _bottom() - _bar_y()))
	return out


## Where a card ("lineups", "half", "end") is in this control's pixels, with its shadow and a little room; empty for none.
func card_px(card: String) -> Rect2:
	var cr := _card_rect(card)
	if not cr.has_area():
		return Rect2()
	layout()
	var dy := (_safe_top() + _bar_y()) * 0.5 - BAR_Y * 0.5
	return _px(Rect2(cr.position + Vector2(0.0, dy), cr.size).grow(8.0 if _phone else 20.0))


## What the full-time card leaves of the picture for who comes together behind it (SoccerCamera's "joy"), from 0 to 1 from the
## left and the top: what is over the card on an upright screen, what is at its left on a wide one; clear of the rows that a
## caption may take there (at the top of an upright screen, else over the controls).
func beside_the_card() -> Rect2:
	layout()
	var card := card_px("end")
	var rows := watch.captions.text_size() * 5.0
	var from := Vector2(Layout.insets.x, Layout.insets.y)
	var to := Vector2(size.x - Layout.insets.z, card.position.y)
	if _narrow:
		from.y += rows
	else:
		to = Vector2(card.position.x, _o.y + _bar_y() * _s - rows)
	return Rect2(from / size, (to - from) / size)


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
	drawn.clear()
	marked.clear()
	_xf = Transform2D.IDENTITY
	draw_set_transform_matrix(_xf)
	_screen = RoundShapes.pixels(self)
	if watch.view == null:
		# nothing is built yet, or nothing will be (missing): the watch's camera stands at the pitch's middle, under the ground
		draw_rect(Rect2(Vector2.ZERO, size), Ui.INK)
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
	if _signs(card):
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
	_xf = Transform2D(0.0, Vector2(_s, _s), 0.0, _o + Vector2(0.0, dy * _s))
	draw_set_transform_matrix(_xf)


## The match asked for is not in the feed any more: said plainly, with a way out.
func _missing() -> void:
	var mid := _mid()
	var w := _card_w(460.0)
	var r := Rect2(mid - w * 0.5, 230, w, 170)
	_card_frame(r)
	_txt("This match is not available", mid, r.position.y + 46, 22, 900, INK, 0, w - 40.0)
	_txt("It is no longer in the world's matches.", mid, r.position.y + 80, 14, 700, Color("6b7a70"), 0, w - 40.0)
	_button("close", Rect2(mid - 70.0, r.position.y + 112, 140, 40 if _phone else 32), "Close", GOLD, INK, 14)


func _loading() -> void:
	_rr(Rect2(_mid() - 150.0, 280, 300, 80), 20, DARK)
	var dots := ".".repeat(1 + int(_t * 3.0) % 3)
	_txt("Getting the match ready" + dots, _mid(), 320, 18, 800, CREAM)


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


## The cards' middle across: the canvas's; the safe area's on a phone.
func _mid() -> float:
	return (_safe_left() + _safe_right()) * 0.5 if _phone else 480.0


## A card's width: as designed (`most`), or what a phone has for it.
func _card_w(most: float) -> float:
	return minf(most, _safe_right() - _safe_left() - 2.0 * APART) if _phone else most


## The canvas's part inside the safe area across, on a wide window: [left, right] (0 and W unless a notch or a cutout
## at a side comes into the canvas). The controls' row keeps its places from these.
func _row_span() -> Vector2:
	return Vector2(maxf(0.0, _safe_left()), minf(W, _safe_right()))


## The controls' bar keeps to the window's bottom edge: one row, or two on an upright one. Its parts, and where a touch
## finds them (down to 40 under the bar's top; 74 on an upright window), keep above a home bar: the bar's own room under
## them may reach into it, as its dark ground does.
func _bar_y() -> float:
	if _phone:
		var parts := (SEEK + APART if _narrow else 0.0) + TOUCH + 4.0   # with 4 over them, and 4 under them
		return minf(_bottom() - parts - 4.0, _safe_bottom() - parts)
	if _narrow:
		return minf(_bottom() - 84.0, _safe_bottom() - 74.0)
	return minf(_bottom() - (H - BAR_Y), _safe_bottom() - 40.0)


## Where the controls stand on the canvas: the buttons as drawn ("pause", "next", "live", "close"), the middle of the
## minute ("minute"), the time bar ("bar": in the buttons' row, or a row of its own over them on an upright window or
## phone) and where a press finds it ("seek").
func _places() -> Dictionary:
	if _phone:
		return _phone_places()
	# inside the safe area across (a wide window keeps the canvas's places unless a notch or a cutout comes into it)
	var by := _bar_y()
	var row := by + (46.0 if _narrow else 9.0)
	var span := Vector2(_safe_left(), _safe_right()) if _narrow else _row_span()
	var bar := Rect2(span.x + 150.0, by + 12.0, (span.y - 250.0) - (span.x + 150.0), 22.0)
	var lx := span.y - 188.0
	var mx := span.y - 218.0
	if _narrow:
		bar = Rect2(span.x + 22.0, by + 12.0, span.y - span.x - 44.0, 22.0)
		lx = (span.x + span.y) * 0.5 + 30.0
		mx = lx - 28.0
	return {"pause": Rect2(span.x + 16.0, row, 56, 28), "next": Rect2(span.x + 80.0, row, 60, 28), "bar": bar,
		"seek": bar.grow(6.0), "minute": Vector2(mx, row + 14.0), "live": Rect2(lx, row, 76, 28),
		"close": Rect2(span.y - 100.0, row, 84, 28)}


## The controls' places on a phone: each button's words keep their size (WORDS), and the room at their sides gives way on
## a narrow one, down to 320 points wide. Held sideways the time bar takes what the buttons leave of their row.
func _phone_places() -> Dictionary:
	var l := _safe_left() + APART
	var r := _safe_right() - APART
	var top := _bar_y() + 4.0
	var row := top + TOUCH * 0.5 + (SEEK + APART if _narrow else 0.0)   # the buttons' middle
	var pause := maxf(_tw("Pause", WORDS, 800), _tw("Play", WORDS, 800))
	var next := _tw("Skip", WORDS, 800)
	var minute := _tw("00'", WORDS, 800)
	var live := maxf(_tw("Recorded", LEAST, 700), _tw("Go live", WORDS, 800) if watch.live else 0.0)
	var close := _tw("Close", WORDS, 800)
	var spare := r - l - pause - next - minute - live - close - 4.0 * APART - (0.0 if _narrow else 200.0)
	var side := clampf(spare / 8.0, 8.0, 18.0) * 2.0
	var y := row - PILL * 0.5
	var out := {"pause": Rect2(l, y, maxf(TOUCH, pause + side), PILL)}
	out.next = Rect2((out.pause as Rect2).end.x + APART, y, maxf(TOUCH, next + side), PILL)
	out.close = Rect2(r - maxf(TOUCH, close + side), y, maxf(TOUCH, close + side), PILL)
	var from := (out.next as Rect2).end.x
	var to := (out.close as Rect2).position.x
	var group := minute + APART + live + side   # the minute and LIVE: in the middle, or at the row's end
	var gx := (from + to - group) * 0.5 if _narrow else to - APART - group
	out.minute = Vector2(gx + minute * 0.5, row)
	out.live = Rect2(gx + minute + APART, y, live + side, PILL)
	out.seek = Rect2(l, top, r - l, SEEK) if _narrow else Rect2(from + APART, row - TOUCH * 0.5, gx - from - 2.0 * APART, TOUCH)
	out.bar = Rect2((out.seek as Rect2).position.x + 10.0, (out.seek as Rect2).get_center().y - 8.0,
		(out.seek as Rect2).size.x - 20.0, 16.0)
	return out


func _font(weight: int) -> Font:
	return Ui.font(weight, weight >= 800)


## Text centred on (x, y) (align 0), or starting at x (align -1), or ending at x (align 1); y is the middle. One wider
## than max_w gets smaller letters; on a phone not under LEAST, and one too wide even so ends in an ellipsis.
func _txt(text: String, x: float, y: float, fs: float, weight: int, col: Color, align := 0, max_w := 0.0) -> float:
	var f := _font(weight)
	var isz := maxi(1, roundi(fs))
	var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	var shown := text
	if max_w > 0.0 and w > max_w:
		isz = maxi(1, roundi(fs * max_w / w))
		if _phone:
			isz = maxi(mini(roundi(fs), roundi(LEAST)), int(fs * max_w / w))
			if f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x > max_w:
				shown = WorldWords.balanced(Ui.cut(text, f, isz, max_w))
		w = f.get_string_size(shown, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	var left := x - w * 0.5 if align == 0 else (x if align < 0 else x - w)
	var base := y + (f.get_ascent(isz) - f.get_descent(isz)) * 0.5
	draw_string(f, Vector2(left, base), shown, HORIZONTAL_ALIGNMENT_LEFT, -1, isz, col)
	if record:
		drawn.append([shown, _px(Rect2(left, y + _dy - isz * 0.5, w, isz)), isz * _s, text])
	return w


func _tw(text: String, fs: float, weight: int) -> float:
	return _font(weight).get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, maxi(1, roundi(fs))).x


## A box with round corners: from RoundShapes, which makes no new GL objects though this control draws again in every
## frame (a StyleBoxFlat does, which a phone's browser frees only later). The radius and a border's width are whole
## units, as they were with a StyleBoxFlat; a border goes inside the box, around its fill.
func _rr(r: Rect2, rad: float, fill: Color, border := Color(0, 0, 0, 0), bw := 0.0) -> void:
	var corner := float(int(rad))
	var line := float(int(bw))
	if line > 0.0 and border.a > 0.0 and fill.a < 1.0:
		# a see-through fill would show the border's box under it: a StyleBoxFlat (no box of this HUD is one)
		_sb.bg_color = fill
		_sb.set_corner_radius_all(int(corner))
		_sb.border_color = border
		_sb.set_border_width_all(int(line))
		_sb.draw_center = fill.a > 0.0
		draw_style_box(_sb, r)
		return
	var px := _screen * _xf.get_scale().x
	if line > 0.0 and border.a > 0.0:
		RoundShapes.box(self, _xf, r, corner, border, px)
		r = r.grow(-line)
		corner = maxf(0.0, corner - line)
	if fill.a > 0.0:
		RoundShapes.box(self, _xf, r, corner, fill, px)


func _button(id: String, r: Rect2, title: String, bg := CREAM, fg := INK, fs := 15.0) -> void:
	_rr(r, minf(r.size.y * 0.5, 16.0), bg)
	_txt(title, r.get_center().x, r.get_center().y, fs, 800, fg, 0, r.size.x - 12.0)
	var more := (Vector2(TOUCH, TOUCH) - r.size).max(Vector2.ZERO) * 0.5 if _phone else Vector2.ZERO
	_buttons.append({"id": id, "r": Rect2(r.position + Vector2(0.0, _dy), r.size).grow_individual(more.x, more.y, more.x, more.y)})


func _vignette(k: float) -> void:
	var c := Color(0, 0, 0, 0.0)
	var edge := Color(0.05, 0.04, 0.0, 0.55 * k)
	var w := size.x
	var h := size.y
	var band := minf(w, h) * 0.16
	draw_rect(Rect2(0, 0, w, band), edge.lerp(c, 0.3))
	draw_rect(Rect2(0, h - band, w, band), edge.lerp(c, 0.3))


# --- the score, the lines, the controls ----------------------------------------------------------------------------------

## Whether the score stands in its corner with this card up ("": none): not over the line-ups, nor with the full-time card,
## which says the score and the phase itself (who it leaves in sight has the stand's scoreboard behind them), nor on a phone
## with the half-time one, which does too and needs the room.
func _signs(card: String) -> bool:
	return card.is_empty() or (card == "half" and not _phone)


## The score's corner on the canvas: the score and the clock row under it, with its LIVE or REPLAY badge.
func _score_rect() -> Rect2:
	var clock := _tw(_clock_text(), 14, 800) + 26.0 + 74.0
	return Rect2(maxf(16.0, _safe_left() + 16.0), _safe_top() + 16.0, maxf(sign_width(), clock), 66.0)


## How wide the score sign is on the canvas: the two teams' names (SoccerTimeline.sign_name), and what stands round them.
func sign_width() -> float:
	return _tw(watch.tl.teams[0].short, _sign_letters(), 900) + _tw(watch.tl.teams[1].short, _sign_letters(), 900) + 130.0


## The names' letters there: smaller where a small phone has no room for two wide names.
func _sign_letters() -> float:
	if not _phone:
		return 17.0
	var names := _tw(watch.tl.teams[0].short, 17, 900) + _tw(watch.tl.teams[1].short, 17, 900)
	var room := _safe_right() - _safe_left() - 32.0 - 130.0
	return clampf(floorf(17.0 * room / maxf(1.0, names)), LEAST, 17.0)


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
	var px := _sign_letters()
	var w1 := _tw(home.short, px, 900)
	var w2 := _tw(away.short, px, 900)
	_rr(Rect2(x, y, sign_width(), 38), 12, DARK)   # 12 + 8 + w1 + 14 + 62 (the score) + 14 + w2 + 8 + 12
	var cx := x + 12.0
	draw_rect(Rect2(cx, y + 9, 6, 20), home.colour)
	cx += 14.0
	_txt(home.short, cx, y + 19, px, 900, CREAM, -1)
	cx += w1 + 14.0
	_rr(Rect2(cx, y + 5, 62, 28), 8, CREAM)
	_txt("%d – %d" % [sc[0], sc[1]], cx + 31, y + 19, 18, 900, INK)
	cx += 62.0 + 14.0
	_txt(away.short, cx, y + 19, px, 900, CREAM, -1)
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
		RoundShapes.dot(self, Vector2(badge_x + 12, y + 54), 3.5 + 0.8 * sin(6.0 * _t), Color.WHITE, _screen * _xf.get_scale().x)
		_txt("LIVE", badge_x + 35, y + 54.5, 12, 900, Color.WHITE)


func _lines() -> void:
	var texts := PackedStringArray()
	for l: Dictionary in lines:
		texts.append(String(l.text))
	var rects := _line_rects(texts)
	var card := _card_rect(watch.card())
	card.position.y += (_safe_top() + _bar_y()) * 0.5 - BAR_Y * 0.5
	for i in range(lines.size() - 1, -1, -1):
		if rects[i].intersects(card):
			continue   # a card that is up says it all: the full-time card at the foot of an upright screen, and on a
			           # low phone the half-time card too (a line over it was hard to read)
		var l: Dictionary = lines[i]
		var a := clampf(float(l.age) / 0.25, 0.0, 1.0) * clampf((LINE_S - float(l.age)) / 0.6, 0.0, 1.0)
		_rr(rects[i], 17, Color(DARK, DARK.a * a))
		_txt(texts[i], rects[i].get_center().x, rects[i].get_center().y, _line_size(), 800, Color(l.colour as Color, a), 0,
			rects[i].size.x - 24.0 if _phone else 0.0)


## The lines' letters: on a phone the captions' least (SoccerCaptions.MIN_PT).
func _line_size() -> float:
	return 15.0 if _phone else 18.0


## The lines' boxes on the canvas, over the controls: `texts` oldest first, the newest lowest, each above the next;
## in the window's middle, moved in from a notch or a cutout at a side when one would cut it. On a phone none is wider
## than the safe area (a long one gets smaller letters).
func _line_rects(texts: PackedStringArray) -> Array[Rect2]:
	var out: Array[Rect2] = []
	out.resize(texts.size())
	var y := _bar_y() - 30.0
	for i in range(texts.size() - 1, -1, -1):
		var w := _tw(texts[i], _line_size(), 800) + 32.0
		if _phone:
			w = minf(w, _safe_right() - _safe_left() - 2.0 * APART)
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
	var by := _bar_y()
	draw_rect(Rect2(_left(), by, _right() - _left(), _bottom() - by), DARK)
	var at := _places()
	var fs := WORDS if _phone else 13.0
	_button("pause", at.pause, "Play" if watch.paused else "Pause", CREAM, INK, fs)
	_button("next", at.next, "Skip", CREAM, INK, fs)
	# the time bar: what has been shown so far, goals as dots in their side's colour, the time now
	var bar: Rect2 = at.bar
	var from := watch.bar_from()
	var to := watch.bar_to()
	var round_end := bar.size.y * 0.5
	_rr(bar, round_end, Color(1, 1, 1, 0.14))
	var k := clampf((watch.t - from) / maxf(0.01, to - from), 0.0, 1.0)
	_rr(Rect2(bar.position, Vector2(maxf(bar.size.y, bar.size.x * k), bar.size.y)), round_end, Color(1, 1, 1, 0.32))
	for m in watch.bar_goals():
		var gk := clampf((m.t - from) / maxf(0.01, to - from), 0.0, 1.0)
		if record:
			marked.append(m.t)
		var c := watch.tl.teams[maxi(0, m.side)].colour
		var px := _screen * _xf.get_scale().x
		RoundShapes.dot(self, Vector2(bar.position.x + bar.size.x * gk, bar.get_center().y), 5.0, c, px)
		RoundShapes.ring(self, Vector2(bar.position.x + bar.size.x * gk, bar.get_center().y), 5.0, 1.2, Color(1, 1, 1, 0.8), px)
	var hx := bar.position.x + bar.size.x * k
	RoundShapes.dot(self, Vector2(hx, bar.get_center().y), 10.0 if _phone else 8.0, CREAM, _screen * _xf.get_scale().x)
	_buttons.append({"id": "seek", "r": at.seek})
	# the minute, LIVE (or back to live) or what the picture is once the match is over, and Close at the end of the row
	var minute: Vector2 = at.minute
	_txt("%d'" % watch.tl.minute_at(watch.t), minute.x, minute.y, fs if _phone else 15.0, 800, CREAM)
	var live: Rect2 = at.live
	if watch.at_live():
		_rr(live, live.size.y * 0.5, RED)
		_txt("LIVE", live.get_center().x, live.get_center().y, fs, 900, Color.WHITE)
	elif watch.live and not watch.over():
		_button("live", live, "Go live", CREAM, INK, fs)
	else:
		_txt("Full time" if watch.live and watch.at_end() else "Recorded", live.get_center().x, live.get_center().y,
			LEAST if _phone else 13.0, 700, Color(1, 1, 1, 0.7))
	_button("close", at.close, "Close", CREAM, INK, fs)


# --- the cards --------------------------------------------------------------------------------------------------------

func _card_frame(r: Rect2) -> void:
	_rr(Rect2(r.position + Vector2(6, 8), r.size), 24, Color(0, 0, 0, 0.25))
	_rr(r, 24, CREAM, GOLD, 4.0)


## Where a card is on the canvas, as designed (before _shift moves it down): its frame, with its buttons in it. The
## full-time card is lower where the match has no best player to name; a live match's keeps the room for the one the
## server names a moment later, so that its buttons do not move under a hand.
func _card_rect(card: String) -> Rect2:
	if _phone and card != "":
		return _phone_card(card)
	match card:
		"lineups":
			var n := maxi(watch.tl.teams[0].players.size(), watch.tl.teams[1].players.size())
			var h := 150.0 + 22.0 * n
			return Rect2(150, maxf(70.0, 300.0 - h * 0.5), 660, h)
		"half":
			return Rect2(170, 165, 620, 250)
		"end":
			var h2 := 340.0 if watch.live or watch.tl.player(watch.tl.best) != null else 300.0
			return _end_card(Vector2(620.0 if size.x < size.y else 480.0, h2), 290.0 - h2 * 0.5)
	return Rect2()


## The full-time card's place on the canvas, out of the way of who comes together behind it (beside_the_card): at the foot
## of an upright screen, right over the controls, else at the right, from `y` down.
func _end_card(sz: Vector2, y: float) -> Rect2:
	if size.x < size.y:
		var dy := (_safe_top() + _bar_y()) * 0.5 - BAR_Y * 0.5   # as far down as _draw moves every card
		return Rect2(_mid() - sz.x * 0.5, _bar_y() - (12.0 if _phone else 24.0) - sz.y - dy, sz.x, sz.y)
	return Rect2(_safe_right() - (12.0 if _phone else 28.0) - sz.x, y, sz.x, sz.y)


func _lineups() -> void:
	var tl := watch.tl
	var r := _card_rect("lineups")
	_card_frame(r)
	var kind: String = {"weekly": "Weekly match", "now": "Match", "practice": "Practice match"}.get(tl.kind, "Match")
	var k0 := tl.moments[0].t if not tl.moments.is_empty() else 0.0
	var left := ceili(maxf(0.0, k0 - watch.t))
	var kickoff := "Kickoff in %d" % left if left > 0 else "Kickoff"
	if _phone:
		_phone_lineups(r, kind, kickoff)
		return
	_txt(kind, 480, r.position.y + 32, 15, 700, Color("6b7a70"))
	_txt(kickoff, 480, r.position.y + 62, 30, 900, INK)
	for side in 2:
		var team := tl.teams[side]
		var cx := 320.0 if side == 0 else 640.0
		var y := r.position.y + 102.0
		draw_rect(Rect2(cx - 110, y - 12, 8, 24), team.colour)
		_txt(team.name, cx - 96, y, 19, 900, INK, -1, 200)
		y += 32.0
		for p in team.players:
			if p.id == OfficeActions.me():
				_mine(Rect2(cx - 104.0, y - 11.0, 214.0, 22.0))
			_txt(str(p.number), cx - 96, y, 14, 900, team.colour.darkened(0.25), -1)
			_txt(_line_up_name(p), cx - 68, y, 14, 700, INK, -1, 170)
			y += 22.0


## A player's name in the line-ups, with "(you)" after the viewer's own, as their pill in the club has it.
static func _line_up_name(p: SoccerTimeline.Player) -> String:
	return _with(p.name, (" (you)" if p.id == OfficeActions.me() else "") + ("  (keeper)" if p.role == "gk" else ""))


## A name and what stands after it ("": the name alone).
static func _with(name: String, more: String) -> String:
	return WorldWords.sentence(WorldWords.name_in(name) + more) if not more.is_empty() else name


## The same in `room` units in a phone's letters: a long name is cut, not what stands after it. Only a keeper's own
## "(you)" goes first: their row's colour says it too.
func _line_up_name_in(p: SoccerTimeline.Player, room: float) -> String:
	var whole := _line_up_name(p)
	if _tw(whole, LEAST, 700) <= room or whole == p.name:
		return whole
	var more := "  (keeper)" if p.role == "gk" else " (you)"
	var left := room - _tw(more, LEAST, 700)
	return _with(p.name if _tw(p.name, LEAST, 700) <= left else Ui.cut(p.name, _font(700), roundi(LEAST), left), more)


## The viewer's own player's row: mint, as the ring of their tag.
func _mine(row: Rect2) -> void:
	_rr(row, row.size.y * 0.5, Color(NamePills.MINT, 0.35), NamePills.MINT.darkened(0.25), 1.0)


func _stats_card(title: String) -> void:
	var tl := watch.tl
	var sc := tl.score_at(watch.t)
	var st := tl.stats_at(watch.t)
	var end := title == "Full time"
	var r := _card_rect("end" if end else "half")
	_card_frame(r)
	if _phone:
		_phone_stats(r, title, sc, st)
		return
	var y := r.position.y
	var mid := r.get_center().x
	_txt(title, mid, y + 34, 26, 900, INK)
	draw_rect(Rect2(mid - 220, y + 62, 8, 30), tl.teams[0].colour)
	_txt(tl.teams[0].name, mid - 204, y + 77, 18, 900, INK, -1, 150)
	_txt("%d – %d" % [sc[0], sc[1]], mid, y + 77, 30, 900, INK)
	_txt(tl.teams[1].name, mid + 204, y + 77, 18, 900, INK, 1, 150)
	draw_rect(Rect2(mid + 212, y + 62, 8, 30), tl.teams[1].colour)
	if end:
		_txt(_winner(sc), mid, y + 108, 15, 700, Color("6b7a70"))
	var ry := y + (136.0 if end else 112.0)
	for row in _numbers(st):
		_txt(row[0], mid - 150, ry, 16, 900, INK)
		_txt(row[1], mid, ry, 14, 700, Color("6b7a70"))
		_txt(row[2], mid + 150, ry, 16, 900, INK)
		ry += 26.0
	if end:
		if tl.player(tl.best) != null:
			_rr(Rect2(mid - 180, ry + 4, 360, 34), 17, Color("fff1cf"))
			_txt(_best(), mid, ry + 21, 15, 900, Color("8a5a00"), 0, 340)
		_button_row(r, r.end.y - 48.0, _end_buttons())


## The full-time card's buttons, in their order: each its id (SoccerWatch._on_button), its words and whether it is loud.
## After a practice match of the viewer's own the next one comes first: the loud button is not the one that shows a
## lost match once more.
func _end_buttons() -> Array[Array]:
	if watch.can_play_again():
		return [["play", "Play again", true], ["again", "Watch again", false], ["close", "Close", false]]
	return [["again", "Watch again", true], ["close", "Close", false]]


## Buttons in a row across the middle of a card, from height y down: as wide as each other, or, where that is too little
## for the words of one, each as wide as its words ask, with what is left of the card shared. On a computer they keep 16
## from the card's sides (three on the full-time card beside the winners, which is 480 wide).
func _button_row(card: Rect2, y: float, buttons: Array[Array]) -> void:
	var fs := WORDS if _phone else 14.0
	var apart := APART if _phone else 20.0
	var room := card.size.x - (24.0 if _phone else 32.0) - apart * (buttons.size() - 1)
	var same := minf(150.0 if _phone else 140.0, room / buttons.size())
	var ask := buttons.map(func(b: Array) -> float: return _tw(b[1], fs, 800) + 16.0)
	var asked: float = ask.reduce(func(sum: float, w: float) -> float: return sum + w, 0.0)
	var wide := buttons.map(func(_b: Array) -> float: return same)
	if ask.max() > same:
		wide = ask.map(func(w: float) -> float: return w + maxf(0.0, room - asked) / buttons.size())
	var all: float = wide.reduce(func(sum: float, w: float) -> float: return sum + w, apart * (buttons.size() - 1))
	var x := card.get_center().x - all * 0.5
	for i in buttons.size():
		_button(buttons[i][0], Rect2(x, y, wide[i], PILL if _phone else 30.0), buttons[i][1], GOLD if buttons[i][2] else QUIET, INK, fs)
		x += float(wide[i]) + apart


## Who won, under the full-time card's title.
func _winner(sc: PackedInt32Array) -> String:
	if sc[0] == sc[1]:
		return "A draw"
	return WorldWords.sentence("%s win" % WorldWords.name_in(watch.tl.teams[0 if sc[0] > sc[1] else 1].name))


## The full-time card's line for the player of the match, with the star that their name has over them (SoccerTags):
## the viewer's own as the app says it to them.
func _best() -> String:
	var tl := watch.tl
	if tl.best == OfficeActions.me():
		return WorldWords.sentence("★ Player of the match: you!")
	return WorldWords.sentence("★ Player of the match: %s" % WorldWords.name_in(tl.player(tl.best).name))


## The stats' rows, as [home's, what it is, away's].
func _numbers(st: Array) -> Array[PackedStringArray]:
	var out: Array[PackedStringArray] = []
	for row: Array in [["Shots", "shots"], ["On target", "on_target"], ["Saves", "saves"], ["Possession", "play"]]:
		var said := PackedStringArray()
		for side in 2:
			var n: Variant = st[side][row[1]]
			said.append("%d%%" % roundi(float(n) * 100.0) if row[1] == "play" else str(n))
		out.append(PackedStringArray([said[0], row[0], said[1]]))
	return out


# --- the cards on a phone -------------------------------------------------------------------------------------------------

## The height a phone's card has: between the safe area's top and the controls.
func _card_room() -> float:
	return _bar_y() - _safe_top() - 2.0 * APART


## A screen too low for a card with a caption under it as it stands upright: a phone held sideways. Its cards are lower,
## and wide.
func _low() -> bool:
	return _card_room() < 360.0


## A card on a phone: in the middle of its room; on a low screen at the top of it, so the caption that comes with the
## moment keeps its place over the controls. The full-time card: beside who comes together (_end_card).
func _phone_card(card: String) -> Rect2:
	var w := _card_w(CARD_W)
	var tall: float = _lineup_ys().h if card == "lineups" else _stats_ys(card == "end").h
	var y := (BAR_Y - (_card_room() if _low() else tall)) * 0.5
	if card == "end":
		return _end_card(Vector2(w if _narrow else clampf((_safe_right() - _safe_left()) * 0.4, 300.0, 360.0), tall), y)
	return Rect2(_mid() - w * 0.5, y, w, tall)


## A phone's line-ups from the card's top: the middles of the kickoff's line, the teams' names and the first players, the
## step to the next ("step", closer where the screen is low or the teams are big), and the card's height ("h"). What match
## it is has a line of its own over the kickoff ("kind"), on a low screen none (-1: they share one).
func _lineup_ys() -> Dictionary:
	var n := maxi(1, maxi(watch.tl.teams[0].players.size(), watch.tl.teams[1].players.size()))
	var low := _low()
	var out := {"kind": -1.0 if low else 24.0, "kickoff": 20.0 if low else 48.0}
	out.teams = float(out.kickoff) + (26.0 if low else 34.0)
	var head := float(out.teams) + 14.0
	out.step = clampf((_card_room() - head - 10.0) / n, 13.0, 22.0)
	out.first = head + float(out.step) * 0.5
	out.h = head + float(out.step) * n + 10.0
	return out


func _phone_lineups(r: Rect2, kind: String, kickoff: String) -> void:
	var grey := Color("6b7a70")
	var at := _lineup_ys()
	var y := r.position.y
	if float(at.kind) < 0.0:
		_txt("%s · %s" % [kind, kickoff], r.get_center().x, y + float(at.kickoff), 17, 900, INK, 0, r.size.x - 32.0)
	else:
		_txt(kind, r.get_center().x, y + float(at.kind), 14, 700, grey)
		_txt(kickoff, r.get_center().x, y + float(at.kickoff), 24, 900, INK)
	var w := (r.size.x - 3.0 * 14.0) * 0.5
	var fs := clampf(float(at.step) - 5.0, LEAST, 14.0)
	for side in 2:
		var team := watch.tl.teams[side]
		var x := r.position.x + 14.0 + (w + 14.0) * side
		draw_rect(Rect2(x, y + float(at.teams) - 10.0, 6, 20), team.colour)
		_txt(team.name, x + 14.0, y + float(at.teams), 16, 900, INK, -1, w - 14.0)
		var row := y + float(at.first)
		for p in team.players:
			if p.id == OfficeActions.me():
				_mine(Rect2(x - 4.0, row - float(at.step) * 0.5, w + 8.0, float(at.step)))
			_txt(str(p.number), x + 18.0, row, fs, 900, team.colour.darkened(0.25), 1)
			_txt(_line_up_name_in(p, w - 30.0), x + 26.0, row, fs, 700, INK, -1, w - 30.0)
			row += float(at.step)


## A phone's half-time or full-time card from its top: the middles of the title, the score, who won ("who"; on a low
## screen -1: it stands beside the title), the stats' first row and the step to the next (one row each; on a low screen two
## share one at half time, and at full time, when the card is narrow, the rows are closer), the player of the match and the
## buttons, and the card's height ("h").
func _stats_ys(end: bool) -> Dictionary:
	var low := _low()
	var out := {"title": 20.0 if low else 28.0, "who": -1.0, "step": 20.0 if low else 24.0}
	if low and end:
		out.step = clampf((_card_room() - 156.0) / 4.0, 14.0, 20.0)
	out.score = float(out.title) + (30.0 if low else 34.0)
	var y := float(out.score) + 20.0
	if end and not low:
		out.who = y + 8.0
		y += 20.0
	out.rows = y + float(out.step) * 0.5
	y += (2.0 if low and not end else 4.0) * float(out.step)
	if end:
		out.best = y + 19.0
		out.buttons = y + 38.0 + TOUCH * 0.5
		y += 38.0 + TOUCH
	out.h = y + (4.0 if end and low else 10.0)
	return out


func _phone_stats(r: Rect2, title: String, sc: PackedInt32Array, st: Array) -> void:
	var grey := Color("6b7a70")
	var tl := watch.tl
	var end := title == "Full time"
	var low := _low()
	var at := _stats_ys(end)
	var mid := r.get_center().x
	var y := r.position.y
	if end and low:
		title = "%s · %s" % [title, _winner(sc)]
	_txt(title, mid, y + float(at.title), 18 if low else 22, 900, INK, 0, r.size.x - 32.0)
	if end and not low:
		_txt(_winner(sc), mid, y + float(at.who), 14, 700, grey, 0, r.size.x - 32.0)
	var score := "%d – %d" % [sc[0], sc[1]]
	var half := _tw(score, 28, 900) * 0.5 + 10.0
	_txt(score, mid, y + float(at.score), 28, 900, INK)
	for side in 2:
		var edge := r.position.x + 14.0 if side == 0 else r.end.x - 14.0
		var into := 1.0 if side == 0 else -1.0
		draw_rect(Rect2(minf(edge, edge + 6.0 * into), y + float(at.score) - 12.0, 6, 24), tl.teams[side].colour)
		_txt(tl.teams[side].name, edge + 14.0 * into, y + float(at.score), 16, 900, INK, -int(into), r.size.x * 0.5 - half - 28.0)
	var rows := _numbers(st)
	var two := low and not end
	for i in rows.size():
		var x := mid + (r.size.x * (0.25 if i % 2 == 1 else -0.25) if two else 0.0)
		var row := y + float(at.rows) + float(at.step) * (int(i / 2.0) if two else i)
		_txt(rows[i][0], x - 74.0, row, 15, 900, INK)
		_txt(rows[i][1], x, row, 13, 700, grey)
		_txt(rows[i][2], x + 74.0, row, 15, 900, INK)
	if not end:
		return
	if tl.player(tl.best) != null:
		var w := minf(r.size.x - 24.0, _tw(_best(), 14, 900) + 32.0)
		_rr(Rect2(mid - w * 0.5, y + float(at.best) - 15.0, w, 30), 15, Color("fff1cf"))
		_txt(_best(), mid, y + float(at.best), 14, 900, Color("8a5a00"), 0, w - 20.0)
	_button_row(r, y + float(at.buttons) - PILL * 0.5, _end_buttons())
