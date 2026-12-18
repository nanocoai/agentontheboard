class_name SoccerCaptions
extends Control
## The Game Master's commentary over the match (SoccerWatch), as captions. A match of the feed with its timeline may
## carry the Game Master's lines for its key moments (`commentary.lines`: {moment, text}, `moment` the index in
## `timeline`; spec/docs/game-master.md "Match commentary"). Each line shows when its moment plays, never before: a
## goal's with the ball in the net, a shot's once the ball gets there (out, to the keeper or in), every other at its
## moment's time. A line is the fact, maybe with a short word on it after ("Goal! Ana S. scores for Reds, 1–0. What a
## strike!"): when it takes more than a row, the rows break between the two if that takes no more rows.
##
## One caption at a time, in the match HUD's look (SoccerHud): the Game Master's mark (the gold hexagon with a star, as
## HexBadge.game_master draws it) and the line on a dark rounded box, its rows balanced, at most MAX_ROWS, its text
## the HUD's size and never under MIN_PT points (a phone). It fades in rising a little, stays long enough to read
## (READ_CPS characters a second, HOLD_MIN to HOLD_MAX seconds of real time on screen whatever the match's speed; a
## pause holds it, and so do a move and a wait hidden for a place: up to WAIT_MAX, then it goes) and fades out. A
## newer line waits until the one on screen has been read (whole on screen READ_MIN less a fade-in, however often it
## moved), and only the newest waits (lines due at the same time show one after the other, in the timeline's order).
##
## A line with nothing to see (only spaces and invisible characters) is left out. A word wider than a row breaks where
## a line may break in it (between the characters of a Chinese or Japanese line), else anywhere, so the box keeps
## inside the screen's safe area. A right-to-left line (Hebrew, Arabic) has its rows to the right and its mark on the
## right.
##
## Where: above the controls, else under the score, else at a side of the screen, wherever it covers neither the ball,
## nor the player the line is about, nor a goal's scorer (until their replay ends), nor the player up close, nor the
## score, the controls, a card (SoccerHud.kept_clear) or the HUD's own lines over the controls (the replay's, and those
## of moments the Game Master has no line for: SoccerHud.lines_px). At a side, when its box there would be covered, a
## narrower one on more rows (SIDE_MIN text sizes wide) may stay clear: a phone's safe area (a notch, held sideways)
## moves the sides in, toward a player up close. It looks ahead for as long as it will be up (LOOK at most): the plan
## says where the ball and the players will be, the watch which shot comes, when a replay starts and ends and which
## lines the HUD says, and a copy of the camera (SoccerCamera) follows them there, so it takes a place that stays clear
## and seldom has to move. When it must, it fades out and back in where it stays clear, maybe after a short wait hidden
## (GAP); it moves once at most: once it has shown at a second place it keeps that one (when something comes under it
## there before it has been read, it fades out and comes back there once that is clear again), and once it has been
## read, it goes instead. It never stays over what must show: when
## something comes under it all the same (what the look ahead could not see), it goes at once, and comes back only if
## it has not been read yet. With no clear place it waits hidden. The look ahead past the next AHEAD seconds is made a
## few steps a frame (BUDGET): a caption that starts or moves takes its place a few frames later (never earlier), and
## no frame makes all of it.
##
## A seek or a skip clears it: then only the line of a moment the clock plays shows, never the ones it jumped over.
## The lines may change while the match is live (the AI's replace the template's): a caption on screen finishes as it
## was, and the next ones are the new lines. A match without lines shows none, and the HUD's own lines show as before;
## with lines, a moment's own HUD line stays off when it has a caption (SoccerWatch.line_for).

const TEXT := 19.0                 ## the text on the HUD's 960 x 640 canvas
const MIN_PT := 15.0               ## and never smaller than this, in points (a phone)
const MAX_LINES := 20              ## the feed's most lines a match
const MAX_CHARS := 160             ## a longer line is cut (the server's are at most 100)
const MAX_ROWS := 4
const WIDE_CHARS := 30.0           ## a caption is at most this many text sizes wide (about 55 letters a row)
const SIDE_CHARS := 22.0           ## and at a side of the screen, this many (at most 40 % of its width)
const SIDE_MIN := 14.0             ## a side too narrow for this many text sizes is no place for it (its narrow place's)
const IN := 0.4                    ## it fades in (s, real time), rising RISE text sizes
const OUT := 0.5                   ## and out at its end
const OUT_FAST := 0.2              ## or quicker, to move or for the next line
const RISE := 0.35
const READ_CPS := 15.0             ## reading: characters a second
const HOLD_MIN := 3.2              ## on screen this long at least (s, real time)
const HOLD_MAX := 7.5              ## and at most
const READ_MIN := 2.2              ## read: on screen this long with its fade-in (whole READ_MIN - IN, in all)
const WAIT_MAX := 10.0             ## hidden, waiting for a place, this long in all at most (s, real time): then it goes
const AHEAD := 0.6                 ## a place it keeps must stay clear this long (s, real time)
const SHOW_MIN := 1.0              ## and one it takes, at least this long
const GAP := 0.8                   ## it may wait hidden this long for a place that then stays clear
const ROOM := 0.4                  ## room it keeps from what it keeps off (text sizes)
const SAFE := 1.0                  ## and a place it goes to has this much, if one does (the look ahead is a little off)
const LOOK := 4.0                  ## it looks this far ahead at most
const STEP := 0.2                  ## in steps this long
const REFRESH := 0.1               ## and looks again this often (s, real time), or at once when something changed
const BUDGET := 4                  ## past AHEAD, it makes this many steps of the look ahead a frame at most
const SUB := 4                     ## the camera's copy moves in this many frames a step (its eases, as the camera's)
const BODY := 0.6                  ## a player takes this much room either side of their middle (m: arms out)
const OVER := 0.35                 ## and this much over their tag's point (m: a jump, a backflip)
const NARROW := "_narrow"          ## a side's narrower place (SIDE_MIN text sizes wide, on more rows), tried last
const PLACES := ["bottom", "top", "bottom_right", "bottom_left", "top_right", "top_left", "bottom_right" + NARROW,
	"bottom_left" + NARROW, "top_right" + NARROW, "top_left" + NARROW]
const STAR_INK := Color("06221d")  ## the star on the gold (HexBadge's ink on a light badge)

var watch: SoccerWatch
var lines := {}                    ## moment index -> text: the feed's lines
var due: Array[Dictionary] = []    ## the lines by when they show: {at, index, text, by, kind}
var cap := {}                      ## the caption: {index, text, by, kind, at, age, hidden, full, hold, place, moves,
                                   ## seen (the place it last showed at), moved (it has shown at a second place)}
var next := {}                     ## a newer line, waiting for the one on screen
var alpha := 0.0
var drawn := false                 ## the last drawing has a caption: the control keeps it on screen until it draws again
var state := ""                    ## in, on, move (fading out to come back at _goto), wait (hidden), out (its end)
var _then: Array[Dictionary] = []  ## lines due at the same time as `next`, to show after it in turn
var _tie := false                  ## `next` is due at the same time as the caption (it waits its turn, never ends it)
var _goto := ""                    ## where it goes next (move, wait)
var _find := false                 ## it fades out to move, and where to is chosen once the look ahead is made
var _out_s := OUT
var _font: Font
var _wraps := {}
var _lays := {}                    ## the caption's layout at each place, for _lays_for
var _lays_for := ""                ## what the layouts are for: the text, the sizes, what they keep off
var _lay_key := ""                 ## and this frame's (found once a frame)
var _real := 0.0                   ## the real seconds the captions have run: the look ahead's clock
var _now: Array[Rect2] = []        ## what to keep clear this frame (_samples)
var _now_ball := Rect2()           ## the ball's part of it
var _now_ok := false
# the look ahead: [when (_real), what to keep clear then], every STEP of real time (on a grid: each look ahead samples
# the same moments as the one before) from _fut_at on, made for _fut_key
var _fut: Array = []
var _fut_at := -INF
var _fut_key := ""
var _made := 0                     ## steps of the look ahead made this frame
var _short := false                ## the look ahead stopped short of what was asked (BUDGET): it goes on next frame
var _who: Array[int] = []
var _sim: SoccerCamera             ## the camera's copy, following the samples
var _sim_at := 0.0                 ## the match time the 3D shows at the last sample
var _sim_clock := 0.0              ## and the clock
var _sim_rep := {}                 ## the replay the samples are in: {goal, from, to, played}
var _sim_done := {}                ## the goals whose replay has played by then (SoccerWatch._replays_done)
var _sim_catch := 0.0              ## live: what the clock has to win back by then (SoccerWatch.catch)
var _sim_edge := 0.0               ## live: the server's clock (match time) when the copy started
var _sim_m := 0                    ## the next moment the copy's clock passes (its index in the timeline's moments)
var _sim_said: Array = []          ## the HUD's lines over the controls by then: [when said (_real), text], oldest first
var _goals: Array = []             ## the match's goals: [moment, its close-up's length (SoccerWatch.close_for)]
var _goals_of: SoccerTimeline = null
var _goals_n := -1
var _sim_ball := Rect2()           ## the ball's box at the last sample (a sample's box runs from it: a fast ball)
var _sim_xf := Transform3D()       ## and the camera's copy then
var _sim_fov := 0.0
var _sim_bodies := {}              ## and each player's who matters (by their index), as the ball's
var _now_bodies := {}              ## and now
var _sim_end := false              ## the samples got to the end of the match
var _pill_w := {}                  ## a player's widest tag (number and name) at a text size -> its rect at (0, 0)
static var _space: RegEx
static var _marks := {}            ## "the mark's size in units and in pixels" -> its mesh (_mark_mesh)
static var _ink: RegEx
static var _cam_vars: PackedStringArray = []


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_font = Ui.font(700)


## Draws again while a caption is up, and once more after it ends: a control keeps its last drawing until it draws
## again, so without that the faded box would stay on screen (nearly clear, or after a slow frame a faint ghost).
func _process(_delta: float) -> void:
	if alpha > 0.0 or not cap.is_empty() or drawn:
		queue_redraw()


# --- the lines --------------------------------------------------------------------------------------------------------

## The match's lines (index in its timeline -> text): its `commentary.lines`, each about a moment the timeline has,
## with words, at most one a moment and MAX_LINES in all; {} when it has none.
static func read_lines(d: Dictionary, tl: SoccerTimeline) -> Dictionary:
	var out := {}
	var c: Variant = d.get("commentary")
	if not (c is Dictionary) or not ((c as Dictionary).get("lines") is Array) or tl == null:
		return out
	var known := {}
	for m in tl.moments:
		known[m.index] = true
	for l: Variant in (c as Dictionary)["lines"]:
		if out.size() >= MAX_LINES:
			break
		if not (l is Dictionary):
			continue
		var mv: Variant = (l as Dictionary).get("moment")
		if not (mv is int or mv is float) or float(mv) != floorf(float(mv)):
			continue
		var i := int(mv)
		var text := clean((l as Dictionary).get("text"))
		if known.has(i) and not out.has(i) and not text.is_empty():
			out[i] = text
	return out


## A line as plain words: runs of spaces and line breaks as one space, at most MAX_CHARS; "" when nothing in it shows
## (only spaces, no-break and zero-width spaces, marks alone, invisible characters, the Hangul fillers that draw as a
## blank). The names in it keep their isolates, balanced after the cut, with a mark in front where it needs one
## (WorldWords.sentence_line).
static func clean(v: Variant) -> String:
	if not (v is String):
		return ""
	if _space == null:
		_space = RegEx.create_from_string("\\s+")
		_ink = RegEx.create_from_string("[^\\p{Z}\\p{C}\\p{M}\\x{115F}\\x{1160}\\x{3164}\\x{FFA0}\\x{2800}]")
	var s := _space.sub(String(v), " ", true).strip_edges()
	if _ink.search(s) == null:
		return ""
	if s.length() > MAX_CHARS:
		var cut := s.left(MAX_CHARS - 1)
		var sp := cut.rfind(" ")
		s = (cut.left(sp) if sp > MAX_CHARS * 0.5 else cut) + "…"
	return WorldWords.sentence_line(s)


## Whether a line reads right to left, as the text's own shaping decides (WorldWords.is_rtl: its first strong letter,
## a direction mark in front of it too).
static func rtl(text: String) -> bool:
	return WorldWords.is_rtl(text)


## Takes the match's lines (at the start, and again when the feed's match changes). A caption on screen finishes as
## it is; one waiting takes its moment's new words, or goes when the new lines have none for it.
func set_lines(d: Dictionary) -> void:
	if watch == null or watch.tl == null or watch.plan == null:
		return
	lines = read_lines(d, watch.tl)
	due.clear()
	for m in watch.tl.moments:
		if lines.has(m.index):
			due.append({"at": due_at(m), "index": m.index, "text": lines[m.index], "by": m.by, "kind": m.kind})
	# by when they show; lines due at the same time in the timeline's order
	due.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return float(a.at) < float(b.at) or (float(a.at) == float(b.at) and int(a.index) < int(b.index)))
	var waiting: Array[Dictionary] = []
	for w: Dictionary in ([next] if not next.is_empty() else []) + _then:
		if lines.has(w.index):
			w.text = lines[w.index]
			waiting.append(w)
	next = waiting.pop_front() if not waiting.is_empty() else {}
	_then = waiting


func has_lines() -> bool:
	return not due.is_empty()


## When a moment's line shows (match time): a shot's once its ball gets there (out over the line, to the keeper, in
## the goal: the plan's hint), every other moment's at its time.
func due_at(m: SoccerTimeline.Moment) -> float:
	if m.kind != "shot":
		return m.t
	var at := INF
	for h: Dictionary in watch.plan.hints:
		var ht := float(h.t)
		if String(h.kind) in ["miss", "save", "goal"] and ht >= m.t and ht <= m.t + 3.0:
			at = minf(at, ht)
	return at if at < INF else m.t + 1.0


## The clock went from a to b (SoccerWatch._cross): the newest line due in between shows, now or once the caption on
## screen has had its time; another due at the same time shows after it.
func cross(a: float, b: float) -> void:
	var newest: Array[Dictionary] = []
	for d in due:
		var at := float(d.at)
		if at > b:
			break
		if at > a:
			if not newest.is_empty() and float(newest[0].at) != at:
				newest.clear()
			newest.append(d.duplicate())
	if newest.is_empty():
		return
	next = newest.pop_front()
	_then = newest
	_tie = false
	if cap.is_empty():
		_take_next()


## A seek or a skip: nothing on screen and nothing waiting.
func clear() -> void:
	_fut_at = -INF
	_short = false
	_fresh_frame()
	cap = {}
	next = {}
	_then.clear()
	_tie = false
	alpha = 0.0
	state = ""
	queue_redraw()


## The newer line waiting comes (it chooses its place on the next step); one due at the same time waits after it.
func _take_next() -> void:
	var n := next
	_tie = not _then.is_empty()
	next = _then.pop_front() if not _then.is_empty() else {}
	_start(n)


func _start(line: Dictionary) -> void:
	var text := String(line.text)
	cap = {"index": int(line.index), "text": text, "by": String(line.by), "kind": String(line.kind),
		"at": float(line.at), "age": 0.0, "hidden": 0.0, "full": 0.0,
		"hold": clampf(1.4 + text.length() / READ_CPS, HOLD_MIN, HOLD_MAX), "place": "", "moves": 0, "seen": "",
		"moved": false}
	alpha = 0.0
	_fresh_frame()
	_goto = ""
	_find = false
	state = "wait"
	# for the benchmark and the end-to-end test: live, `late` is how long after its time (the match's start + its due
	# time, on the server's clock) it came
	Bench.milestone("soccer_caption", {"match": watch.tl.id, "moment": cap.index, "at": snappedf(float(cap.at), 0.01),
		"t": snappedf(watch.t, 0.01), "live": watch.live,
		"late": snappedf(Feed.now() - (watch.tl.starts_at + float(cap.at)), 0.01) if watch.live else 0.0})


# --- each frame -------------------------------------------------------------------------------------------------------

## A frame of `dt` real seconds (SoccerWatch._process, after the picture moved).
func step(dt: float) -> void:
	_real += dt
	_fresh_frame()
	_made = 0
	if cap.is_empty():
		if not next.is_empty():
			_take_next()
		return
	# its time runs while it shows: a move (fading out to show elsewhere) and a wait hidden for a place take none of it
	# (a caption that waits through a goal's close-up has all its time left when it comes back), and end it after
	# WAIT_MAX
	if not watch.paused:
		if state in ["move", "wait"]:
			cap.hidden = float(cap.hidden) + dt
		else:
			cap.age = float(cap.age) + dt
			if state == "on":
				cap.full = float(cap.full) + dt
	var read := _read()
	# a newer line ends it once read, or at once while it waits hidden; one due at the same time only once read
	var newer := not next.is_empty() and (read or (state == "wait" and not _tie))
	var late := state == "wait" and float(cap.hidden) >= WAIT_MAX
	if state != "out" and (float(cap.age) >= float(cap.hold) or newer or late):
		if alpha <= 0.0:
			_end()
			return
		state = "out"
		_out_s = OUT_FAST if newer else OUT
	var here := String(cap.place)
	# never over what must show: when something comes under it all the same (what the look ahead missed, by more than
	# the room it keeps), it goes at once, and comes back elsewhere only if it has not been read yet
	if alpha > 0.0 and _clear_for(here, 0.0, 0.0) <= 0.0:
		alpha = 0.0
		if state == "out" or read:
			_end()
			return
		state = "wait"
		_find = false
	match state:
		"in", "on":
			var soon := _clear_for(here, AHEAD)
			if soon < AHEAD:
				_dodge(soon)
			if state == "in":
				alpha = minf(1.0, alpha + dt / IN)
				_seen(here)
				if alpha >= 1.0:
					state = "on"
		"move":
			alpha -= dt / OUT_FAST
			if _find:
				_looked(_window())  # where it goes is chosen once this is made: a few steps a frame while it fades
			if alpha <= 0.0:
				state = "wait"
		"out":
			if _clear_for(here, AHEAD) < alpha * _out_s + STEP:
				_out_s = minf(_out_s, OUT_FAST)
			alpha -= dt / _out_s
			if alpha <= 0.0:
				_end()
	if state == "wait":
		_wait()


## Something comes under it soon (in `soon` s): it fades out and comes back where it stays clear (maybe after a short
## wait hidden, maybe where it was); after a move (shown at a second place: moved), only where it is now. A caption
## read goes instead (quickly enough) when it has moved once, when its time would be nearly up or when no place stays
## clear for it; one not read yet waits hidden then until one does. Where it goes is chosen once the look ahead is made
## (_looked): it starts to fade out at once when that takes a few frames.
func _dodge(soon: float) -> void:
	var read := _read()
	var left := float(cap.hold) - float(cap.age)
	if read and (int(cap.moves) > 0 or left < SHOW_MIN):
		_go(soon)
		return
	if not _looked(_window()):
		_move("", true)
		return
	var c := _choose(String(cap.place), bool(cap.moved))
	if read and (String(c[0]).is_empty() or left - float(c[1]) < SHOW_MIN):
		_go(soon)
	else:
		_move(String(c[0]), false)


func _go(soon: float) -> void:
	state = "out"
	_out_s = clampf(soon - STEP, OUT_FAST, OUT)


func _move(to: String, find: bool) -> void:
	_goto = to
	_find = find
	state = "move"
	cap.moves = int(cap.moves) + 1


## Hidden, waiting for a place: it shows at `_goto` once that is clear, or wherever stays clear (_choose), once the look
## ahead is made; a caption that has moved, only at the place it moved to (it moves once at most). After a move whose
## place was still to choose (_find): a caption read goes when no place stays clear long enough.
func _wait() -> void:
	alpha = 0.0
	if not _looked(_window()):
		return
	var c := _choose(String(cap.seen), true) if bool(cap.moved) else _choose(String(cap.place) if _find else _goto)
	if _find:
		_find = false
		if _read() and (String(c[0]).is_empty() or
				float(cap.hold) - float(cap.age) - float(c[1]) < SHOW_MIN):
			_end()
			return
	if not String(c[0]).is_empty() and float(c[1]) <= 0.0:
		cap.place = c[0]
		state = "in"
	else:
		_goto = c[0]


## It shows at `place` (fading in): once it has shown at two places, it has moved (it keeps the second: _choose's
## `only`).
func _seen(place: String) -> void:
	if place != String(cap.seen):
		if not String(cap.seen).is_empty():
			cap.moved = true
		cap.seen = place


## The caption has been read: whole on screen (not fading in or out) READ_MIN less a fade-in, in all (a caption that
## moved fades in twice).
func _read() -> bool:
	return float(cap.full) >= READ_MIN - IN


## The caption is done; the newer line waiting, if any, comes.
func _end() -> void:
	cap = {}
	alpha = 0.0
	state = ""
	_find = false
	if not next.is_empty():
		_take_next()


# --- where it goes ------------------------------------------------------------------------------------------------------

## The caption on screen now, for tests and pictures: {text, index, rect (as drawn), alpha, place, state, rows, size,
## rtl}; {} when none shows.
func caption() -> Dictionary:
	if cap.is_empty() or alpha <= 0.0 or String(cap.place).is_empty():
		return {}
	var lay := _layout(String(cap.place))
	if lay.is_empty():
		return {}
	return {"text": cap.text, "index": cap.index, "rect": _drawn_rect(lay), "alpha": alpha, "place": cap.place,
		"state": state, "rows": lay.rows, "size": lay.fs, "rtl": lay.rtl}


## The text size in this control's units: the HUD's, never under MIN_PT points.
func text_size() -> float:
	var s := watch.hud.canvas_scale() if watch != null and watch.hud != null else 1.0
	var upp := watch.tags.units_per_point() if watch != null and watch.tags != null else 1.0
	return maxf(TEXT * s, MIN_PT * upp)


## How far it looks ahead to choose a place: the rest of its time and its fade out, SHOW_MIN to LOOK.
func _window() -> float:
	return clampf(float(cap.hold) - float(cap.age) + OUT, SHOW_MIN, LOOK)


## Where the caption goes for the rest of its time (LOOK at most), and after how long: [place, wait (s)]. The first
## place (`current` first, so it stays where it is when it can) that stays clear all that time, with SAFE room if one
## does (a player or the ball near its edge in the look ahead may come a little nearer: it would have to move again);
## else the one soonest clear from then to the end of it, if that is within GAP (it waits hidden till then); else the
## one that stays clear longest from now, if that is SHOW_MIN at least; ["", 0] when none does. With `only`, `current`
## alone (a caption that has moved keeps its place).
func _choose(current: String, only := false) -> Array:
	var left := _window()
	var order: Array[String] = []
	if not current.is_empty():
		order.append(current)
	if not only:
		for p: String in PLACES:
			if p != current:
				order.append(p)
	for p in order:
		if float(_clear_run(p, left, SAFE)[0]) >= left:
			return [p, 0.0]
	var best := ""
	var longest := 0.0
	var later := ""
	var later_at := INF
	for p in order:
		var run := _clear_run(p, left)
		if float(run[0]) >= left:
			return [p, 0.0]
		if float(run[1]) <= GAP and float(run[1]) < later_at:
			later = p
			later_at = float(run[1])
		if float(run[0]) > longest:
			best = p
			longest = float(run[0])
	if not later.is_empty():
		return [later, later_at]
	return [best, 0.0] if longest >= SHOW_MIN else ["", 0.0]


## A place over the next `window` seconds, keeping `room` text sizes from what it keeps off: [how long it stays clear
## from now (INF: all that time; 0: not clear now; -1: no room for the caption there), from when it is clear to the
## end of it (INF: not at its end)].
func _clear_run(place: String, window: float, room := ROOM) -> Array:
	if place.is_empty():
		return [-1.0, INF]
	var lay := _layout(place)
	if lay.is_empty():
		return [-1.0, INF]
	var r: Rect2 = (lay.rect as Rect2).grow(float(lay.fs) * room)
	var first := INF
	var last := -1.0
	var end := 0.0
	for s: Array in _samples(window):
		var k := maxf(0.0, float(s[0]) - _real)
		if k > window + 0.001:
			break
		end = k
		for b: Rect2 in s[1]:
			if r.intersects(b):
				first = minf(first, k)
				last = k
				break
	# the samples stop at the end of the match: clear to the end of them is clear to the end
	if last < 0.0:
		return [INF, 0.0]
	return [first, INF if last >= end - 0.001 else last + STEP]


## How long a place stays clear of what must show, with `room` text sizes round it, looking `window` seconds ahead
## (real time): INF when it stays clear all that time, 0 when it is not clear now, -1 when it has no room for the
## caption.
func _clear_for(place: String, window: float, room := ROOM) -> float:
	if place.is_empty():
		return -1.0
	var lay := _layout(place)
	if lay.is_empty():
		return -1.0
	var r: Rect2 = (lay.rect as Rect2).grow(float(lay.fs) * room)
	for s: Array in _samples(window):
		var k := float(s[0]) - _real
		if k > window + 0.001:
			break
		for b: Rect2 in s[1]:
			if r.intersects(b):
				return maxf(0.0, k)
	return INF


## The caption's box at a place, its rows and text size: {rect, rows, fs, pad, mark, gap, lh, rtl}; {} when it has
## no room there.
func _layout(place: String) -> Dictionary:
	if _lay_key.is_empty():
		_lay_key = "%s|%s|%s|%s|%s" % [cap.get("text", ""), size, text_size(), watch.hud.kept_clear(), Layout.insets]
		if _lay_key != _lays_for:
			_lays_for = _lay_key
			_lays.clear()
	if not _lays.has(place):
		_lays[place] = _lay_out(place)
	return _lays[place]


func _lay_out(place: String) -> Dictionary:
	var fs := text_size()
	var isz := maxi(1, roundi(fs))
	var pad := Vector2(fs * 0.75, fs * 0.5)
	var mark := fs * 1.15
	var gap := fs * 0.55
	var lh := fs * 1.28
	var m := fs * 0.6
	var kept := watch.hud.kept_clear()
	var score: Rect2 = kept.score
	var bar_top := (kept.controls as Rect2).position.y if (kept.controls as Rect2).has_area() else size.y
	# the safe area: a notch or a cutout takes the screen's sides, a home bar its bottom (the controls keep above it)
	var left := m + Layout.insets.x
	var right := size.x - m - Layout.insets.z
	var band := right - left
	var narrow := place.ends_with(NARROW)
	var p := place.trim_suffix(NARROW)
	var side := p.begins_with("bottom_") or p.begins_with("top_")
	var text := String(cap.text)
	var inner := pad.x * 2.0 + mark + gap
	var box_w := minf(band, fs * WIDE_CHARS)
	if side:
		box_w = minf(band * 0.4, fs * SIDE_CHARS)
		if box_w < fs * SIDE_MIN:
			return {}
	var rows := _wrap(text, box_w - inner, isz)
	if narrow:
		# narrower than the side's own place, on more rows (no use when it takes no more)
		var more := _wrap(text, fs * SIDE_MIN - inner, isz)
		if more.size() <= rows.size():
			return {}
		rows = more
	if rows.size() > MAX_ROWS:
		if side:
			return {}
		# a name cut there ends before the "…", as in a speech bubble (FloatText.fit_lines)
		rows = (WorldWords.balanced(FloatText.LINE_BREAK.join(rows.slice(0, MAX_ROWS))) + " …").split(FloatText.LINE_BREAK)
	var tw := 0.0
	for r: String in rows:
		tw = maxf(tw, _font.get_string_size(r, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x)
	var sz := Vector2(inner + tw, pad.y * 2.0 + lh * rows.size())
	if sz.x > band + 0.5:
		return {}
	var x := (size.x - sz.x) * 0.5
	if p.ends_with("_left"):
		x = left
	elif p.ends_with("_right"):
		x = right - sz.x
	x = clampf(x, left, right - sz.x)
	var y := bar_top - m - sz.y
	if p.begins_with("top"):
		y = m + Layout.insets.y
		if score.has_area() and Rect2(x, y, sz.x, sz.y).grow(m).intersects(score):
			y = score.end.y + m
	var rect := Rect2(Vector2(x, y), sz)
	if rect.position.y < Layout.insets.y or rect.end.y > bar_top - m * 0.5:
		return {}
	for k: String in ["score", "controls", "card"]:
		if (kept[k] as Rect2).has_area() and rect.intersects(kept[k]):
			return {}
	return {"rect": rect, "rows": rows, "fs": fs, "pad": pad, "mark": mark, "gap": gap, "lh": lh, "rtl": rtl(text)}


## The rows of a layout as they are drawn: the lines of one paragraph (FloatText.rows_of), so a row that starts with a
## right-to-left name, or in the middle of one, keeps the sentence's order. Made when the layout is first drawn.
func _paragraph(lay: Dictionary) -> TextParagraph:
	if not lay.has("para"):
		lay["para"] = FloatText.rows_of(lay.rows, _font, maxi(1, roundi(float(lay.fs))))
	return lay.para


## Where a caption is drawn: its box, risen RISE text sizes less as it fades in.
func _drawn_rect(lay: Dictionary) -> Rect2:
	var r: Rect2 = lay.rect
	if state == "in":
		var e := 1.0 - pow(1.0 - clampf(alpha, 0.0, 1.0), 3.0)
		r.position.y += (1.0 - e) * RISE * float(lay.fs)
	return r


## Rows of words at most `width` wide: as few rows as fit, as even as they can be (a short last word does not hang
## alone on a row of its own), and a line of two sentences (the fact, then a short word on it: "Goal! Ana S. scores
## for Reds, 1–0. What a strike!") breaks between them when that takes no more rows.
func _wrap(text: String, width: float, isz: int) -> PackedStringArray:
	var key := "%s|%d|%d" % [text, roundi(width), isz]
	if _wraps.has(key):
		return _wraps[key]
	if _wraps.size() > 64:
		_wraps.clear()
	var rows := _balanced(text, width, isz)
	if rows.size() > 1:
		var words := text.split(" ", false)
		var best := rows
		var widest := INF
		for i in words.size() - 1:
			if not sentence_end(words[i], words[i + 1]):
				continue
			var two := _balanced(" ".join(words.slice(0, i + 1)), width, isz) + \
				_balanced(" ".join(words.slice(i + 1)), width, isz)
			if two.size() > rows.size():
				continue
			var w := 0.0
			for r: String in two:
				w = maxf(w, _font.get_string_size(r, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x)
			if w < widest:
				best = two
				widest = w
		rows = best
	_wraps[key] = rows
	return rows


## Whether a sentence ends between two words: the first ends in . ! ? or …, and the next starts with a capital or a
## digit. After an initial ("Ana S.") only a capital starts one: "Ana S. scores" and "Ana S. 2" are a name going on,
## "... from Fay S. What a stop!" two sentences.
static func sentence_end(word: String, after: String) -> bool:
	word = WorldWords.one_line(word, word.length())   # a name's isolate begins and ends with a character of its own
	after = WorldWords.one_line(after, after.length())
	if word.is_empty() or after.is_empty() or not word.right(1) in [".", "!", "?", "…"]:
		return false
	var c := after.left(1)
	var capital := c != c.to_lower()
	var initial := word.length() == 2 and word.right(1) == "." and word.left(1) != word.left(1).to_lower()
	return capital or (c.is_valid_int() and not initial)


## The fewest rows of words at most `width` wide, then the narrowest width that keeps that many (even rows).
func _balanced(text: String, width: float, isz: int) -> PackedStringArray:
	var rows := _greedy(text, width, isz)
	if rows.size() > 1:
		var lo := width / float(rows.size())
		var hi := width
		for i in 10:
			var mid := (lo + hi) * 0.5
			if _greedy(text, mid, isz).size() <= rows.size():
				hi = mid
			else:
				lo = mid
		rows = _greedy(text, hi, isz)
	return rows


func _greedy(text: String, width: float, isz: int) -> PackedStringArray:
	var rows := PackedStringArray()
	var row := ""
	for word in text.split(" ", false):
		var pieces := _pieces(word, width, isz)
		if pieces.size() > 1:
			# a word wider than a row: on rows of its own, broken where it must be (its last piece may take words after)
			if not row.is_empty():
				rows.append(row)
			rows.append_array(pieces.slice(0, pieces.size() - 1))
			row = pieces[pieces.size() - 1]
			continue
		var trial := word if row.is_empty() else row + " " + word
		if row.is_empty() or _font.get_string_size(trial, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x <= width:
			row = trial
		else:
			rows.append(row)
			row = word
	if not row.is_empty():
		rows.append(row)
	return rows


## A word in pieces at most `width` wide: itself when it fits; else broken where a line may break inside it (between
## the characters of a Chinese or Japanese line, after a hyphen), and anywhere when nothing else fits (Godot's
## arbitrary autowrap).
func _pieces(word: String, width: float, isz: int) -> PackedStringArray:
	if _font.get_string_size(word, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x <= width:
		return PackedStringArray([word])
	var para := TextParagraph.new()
	para.add_string(word, _font, isz)
	para.width = maxf(1.0, width)
	para.break_flags = TextServer.BREAK_MANDATORY | TextServer.BREAK_WORD_BOUND | TextServer.BREAK_ADAPTIVE
	var out := PackedStringArray()
	for i in para.get_line_count():
		var r := para.get_line_range(i)
		var piece := word.substr(r.x, r.y - r.x).strip_edges()
		if not piece.is_empty():
			out.append(piece)
	return out if not out.is_empty() else PackedStringArray([word])


# --- what must show ----------------------------------------------------------------------------------------------------

## A new frame: what to keep clear now is found again; the look ahead stays (REFRESH), the layouts too unless what
## they are for changed.
func _fresh_frame() -> void:
	_now_ok = false
	_lay_key = ""


## Whether the look ahead reaches `window` seconds (real time) from now, or the end of the match; past AHEAD it is
## made BUDGET steps a frame, so it may take a few frames.
func _looked(window: float) -> bool:
	_samples(window)
	return not _short


## What the caption keeps off now and every STEP up to `window` seconds ahead (real time): [[when (_real), [boxes in
## this control's pixels]], ...], now first. The ball, and the players who matter (_people), each from the grass to
## over their tag, where the plan has them, through the camera's copy following the shots the watch will pick, into a
## goal's replay and out of it as the watch plays them; a card that comes up; and the HUD's lines over the controls.
## A seek or a skip is the person's: not foreseen (the watch clears the caption then). The look ahead is made again
## every REFRESH seconds (once a look ahead that stopped short is whole), and at once when the pause, the speed, the
## sizes or the caption change; past AHEAD, BUDGET steps a frame at most (_short when it stopped short: _looked).
func _samples(window: float) -> Array:
	var view := watch.view
	var ok := is_instance_valid(view) and watch.vp.size.x >= 8 and watch.vp.size.y >= 8
	if not _now_ok:
		_now_ok = true
		_now.clear()
		if ok:
			_who = people()
			var v := _view(watch.cam.global_transform, watch.cam.fov)
			_now_ball = _ball_box(v, view.ball.global_position)
			_add_box(_now, _now_ball)
			_now_bodies.clear()
			for i in _who:
				var r: SoccerMatchView.Rig = view.rigs[i]
				_now_bodies[i] = _body_box(v, r.root.global_position, view.tag_point(r), i)
				_add_box(_now, _now_bodies[i])
			var said := PackedStringArray()
			for l: Dictionary in watch.hud.lines:
				said.append(String(l.text))
			for b: Rect2 in watch.hud.lines_px(said):
				_add_box(_now, b)
		var key := "%s %s %s %s %d" % [watch.paused, watch.speed, watch.vp.size, size, int(cap.get("index", -1))]
		if key != _fut_key or (_real - _fut_at >= REFRESH and not _short):
			_fut_key = key
			_fut.clear()
			_sim = null
			_sim_end = false
		while not _fut.is_empty() and float(_fut[0][0]) <= _real + 0.0001:
			_fut.pop_front()
	var out: Array = [[_real, _now]]
	_short = false
	if watch.paused or not ok:
		return out
	if _sim == null:
		_fut_at = _real
	while not _sim_end and (_fut.is_empty() or float(_fut[-1][0]) - _real < window - 0.001):
		if _made >= BUDGET and not _fut.is_empty() and float(_fut[-1][0]) - _real >= AHEAD - 0.001:
			_short = true
			break
		_sample()
		_made += 1
	out.append_array(_fut)
	return out


## The next sample, at the next STEP of real time on the grid (STEP after the last; the first sooner): the clock and the
## camera's copy on to then, as SoccerWatch._process moves them (a replay starting and ending, a live clock catching up
## after one), and what to keep clear then. On the grid, a look ahead made again samples the same moments as the one
## before it, so what it finds at the edge of a place (a player there just at one sample) does not come and go.
func _sample() -> void:
	var view := watch.view
	var plan := watch.plan
	var aspect := float(watch.vp.size.x) / maxf(1.0, float(watch.vp.size.y))
	var prev := float(_fut[-1][0]) if not _fut.is_empty() else _fut_at
	var when := (floorf(prev / STEP + 0.01) + 1.0) * STEP
	var dt := when - prev
	var k := when - _fut_at
	if _sim == null:
		_sim_ball = _now_ball
		_sim_bodies = _now_bodies.duplicate()
		_sim_xf = watch.cam.global_transform
		_sim_fov = watch.cam.fov
		_sim_edge = Feed.now() - watch.tl.starts_at
		_sim = _copy(watch.director)
		_sim_at = watch.shown
		_sim_clock = watch.t
		_sim_done = watch._replays_done.duplicate()
		_sim_catch = watch.catch
		_sim_rep = {}
		if watch.in_replay():
			_sim_rep = watch.replay.duplicate()
		# the HUD's lines over the controls up now, and the next moment the clock passes
		_sim_said.clear()
		for l: Dictionary in watch.hud.lines:
			_sim_said.append([_real - float(l.age), String(l.text)])
		_sim_m = _moment_after(watch.reached)
	var said := _sim_said.size()
	var jump := false
	var at := 0.0
	if not _sim_rep.is_empty():
		_sim_rep.played = float(_sim_rep.played) + dt
		if watch.live:
			_sim_catch += dt
		at = float(_sim_rep.from) + float(_sim_rep.played) * SoccerWatch.REPLAY_SLOW
		if at >= float(_sim_rep.to):
			# the replay ends: the clock goes on from just before the restart (SoccerWatch._end_replay)
			var g: SoccerTimeline.Moment = _sim_rep.goal
			_sim_rep = {}
			var on := maxf(_sim_clock, watch._next_kickoff(g.t) - SoccerWatch.BEFORE_KICKOFF)
			if watch.live:
				# never past live; what it jumps wins back that much of the replay's time
				var edge := _sim_edge + k
				on = minf(on, edge)
				_sim_catch = minf(maxf(0.0, _sim_catch - maxf(0.0, on - _sim_clock)), maxf(0.0, edge - on))
			_sim_clock = clampf(on, plan.t0, plan.t1)
			_sim_m = maxi(_sim_m, _moment_after(_sim_clock))  # the moments it jumps over say nothing
			at = _sim_clock
			_sim.cut("wide")
			jump = true
	else:
		var rate := watch.speed
		if watch.live:
			rate = 1.0 + (SoccerWatch.CATCH_UP if _sim_catch > 0.0 else 0.0)
			_sim_catch = maxf(0.0, _sim_catch - dt * SoccerWatch.CATCH_UP)
		_sim_clock = minf(_sim_clock + dt * rate, plan.t1)
		at = _sim_clock
		_pass_moments(_sim_clock, when)
		# a goal's replay starts once its scorer has had the screen (SoccerWatch._maybe_replay)
		for g: Array in _goals_now():
			var m: SoccerTimeline.Moment = g[0]
			var close := float(g[1])
			if not _sim_done.has(m.t) and at >= m.t + close and at < m.t + close + 1.0:
				_sim_done[m.t] = true
				_sim_rep = {"goal": m, "from": m.t - SoccerWatch.REPLAY_BEFORE, "to": m.t + SoccerWatch.REPLAY_AFTER,
					"played": 0.0}
				_sim.set_replay(plan.goal_of(m.side, m.t), float(_sim_rep.from), float(_sim_rep.to))
				_sim_said.append([when, "Replay"])
				at = float(_sim_rep.from)
				jump = true
				break
		if _sim_clock >= plan.t1:
			_sim_end = true
	# the camera's copy on to `at` in SUB frames (a cut to the shot the watch picks then), or at once after a jump.
	# A shot lasts longer than a step: the same shot at its end as now is the same all through it. Each frame's view
	# is kept ([_view, the time shown]), and at a cut the view before it, at the cut: what shows in it goes on until
	# then (a fast ball, a player running past a close camera).
	var vx := view.global_transform
	var base := (view.get_parent() as Node3D).global_transform
	var n := 1 if jump else SUB
	var from := at if jump else _sim_at
	var each := false
	if _sim_rep.is_empty():
		var s_end: Array = watch._shot_at(at)
		each = jump or String(s_end[0]) != _sim.shot or int(s_end[1]) != _sim.subject
	var views: Array = []
	for j in n:
		var tj := lerpf(from, at, float(j + 1) / float(n))
		if each:
			var s: Array = watch._shot_at(tj)
			if not jump and (String(s[0]) != _sim.shot or int(s[1]) != _sim.subject):
				views.append([_view(_sim_xf, _sim_fov), tj])
			_sim.cut(String(s[0]), int(s[1]))
		if jump:
			_sim.reset()
		var f := _sim.frame(tj, (at - from) / float(SUB), aspect)
		_sim_xf = base * (f.transform as Transform3D)
		_sim_fov = float(f.fov)
		views.append([_view(_sim_xf, _sim_fov), tj])
	_sim_at = at
	var who := _who.duplicate()
	var card := ""
	if _sim_rep.is_empty():
		if _sim.shot == "close":
			_add_one(who, _sim.subject)
		card = watch.card_at(at)
		for g: Array in _goals_now():
			var m: SoccerTimeline.Moment = g[0]
			if at >= m.t - 3.0 and at < m.t + float(g[1]) + 1.0:
				_add_one(who, plan.index_of(m.by))
	else:
		_add_one(who, plan.index_of((_sim_rep.goal as SoccerTimeline.Moment).by))
	var out: Array[Rect2] = []
	# the ball and the players who matter all along the step, from where they were at the last sample: a shot can
	# cross a caption between two, and a player near the camera reaches further out between two than at either (they
	# grow and shrink as they come and go)
	var ball := Rect2() if jump else _sim_ball
	for v: Array in views:
		_sim_ball = _ball_box(v[0], vx * plan.ball(float(v[1])))
		ball = _merged(ball, _sim_ball)
	_add_box(out, ball)
	var bodies := {}
	for i: int in who:
		var r: SoccerMatchView.Rig = view.rigs[i]
		var head := view.tag_point(r) - r.root.global_position
		var box := Rect2()
		if not jump and _sim_bodies.has(i):
			box = _sim_bodies[i]
		for v: Array in views:
			var p2 := plan.pos(i, float(v[1]))
			var feet := vx * Vector3(p2.x, 0.0, p2.y)
			var b := _body_box(v[0], feet, feet + head, i)
			bodies[i] = b
			box = _merged(box, b)
		_add_box(out, box)
	_sim_bodies = bodies
	if not card.is_empty():
		_add_box(out, watch.hud.card_px(card))
	# the HUD's lines over the controls then (it keeps the last two said, LINE_S seconds each); one said since the last
	# sample is kept off from that one on (it came between the two)
	var up := PackedStringArray()
	for i in range(maxi(0, _sim_said.size() - 2), _sim_said.size()):
		if when - float(_sim_said[i][0]) <= SoccerHud.LINE_S:
			up.append(String(_sim_said[i][1]))
	if not up.is_empty():
		var boxes := watch.hud.lines_px(up)
		for b: Rect2 in boxes:
			_add_box(out, b)
		if _sim_said.size() > said and not _fut.is_empty():
			for b: Rect2 in boxes:
				_add_box(_fut[-1][1], b)
	_fut.append([when, out])


## The moments the copy's clock passes up to `clock`: the lines they say over the controls (SoccerWatch.line_for),
## said `when`.
func _pass_moments(clock: float, when: float) -> void:
	var ms := watch.tl.moments
	while _sim_m < ms.size() and ms[_sim_m].t <= clock:
		var l := watch.line_for(ms[_sim_m])
		if not String(l[0]).is_empty():
			_sim_said.append([when, String(l[0])])
		_sim_m += 1


## The first of the timeline's moments after match time `t` (its index; past the end when none is).
func _moment_after(t: float) -> int:
	var ms := watch.tl.moments
	var i := 0
	while i < ms.size() and ms[i].t <= t:
		i += 1
	return i


## The match's goals with their close-ups' lengths, found again when its timeline changes.
func _goals_now() -> Array:
	if _goals_of != watch.tl or _goals_n != watch.tl.moments.size():
		_goals_of = watch.tl
		_goals_n = watch.tl.moments.size()
		_goals.clear()
		for m in watch.tl.goals():
			_goals.append([m, watch.close_for(m.t)])
	return _goals


func _add_one(to: Array[int], i: int) -> void:
	if i >= 0 and i < watch.view.rigs.size() and not to.has(i):
		to.append(i)


static func _merged(a: Rect2, b: Rect2) -> Rect2:
	if not a.has_area():
		return b
	return a.merge(b) if b.has_area() else a


static func _add_box(to: Array[Rect2], b: Rect2) -> void:
	if b.has_area():
		to.append(b)


## A copy of the watch's camera, to follow the samples (the same eases, so it goes where the camera will).
static func _copy(c: SoccerCamera) -> SoccerCamera:
	if _cam_vars.is_empty():
		for p: Dictionary in c.get_property_list():
			if int(p.usage) & PROPERTY_USAGE_SCRIPT_VARIABLE and String(p.name) != "plan":
				_cam_vars.append(String(p.name))
	var out := SoccerCamera.new(c.plan)
	for n in _cam_vars:
		out.set(n, c.get(n))
	return out


## How fast the picture's time runs now, in match seconds a real second (the tests read it).
func _rate() -> float:
	if watch.paused:
		return 0.0
	if watch.in_replay():
		return SoccerWatch.REPLAY_SLOW
	if watch.live:
		return 1.0 + (SoccerWatch.CATCH_UP if watch.catch > 0.0 else 0.0)
	return watch.speed


## The players a caption must not cover: the one its line is about, a goal's scorer from just before the goal until
## its replay ends, and the one up close. (Their names keep their places over them, as it counts on: SoccerTags.)
func people() -> Array[int]:
	var out: Array[int] = []
	var plan := watch.plan
	_add_one(out, plan.index_of(String(cap.get("by", ""))))
	if watch.in_replay():
		_add_one(out, plan.index_of((watch.replay.goal as SoccerTimeline.Moment).by))
	var now := watch.score_time()
	for m in watch.tl.goals():
		if now >= m.t - 3.0 and now < m.t + watch.close_for(m.t) + 1.0:
			_add_one(out, plan.index_of(m.by))
	if watch.director.shot == "close":
		_add_one(out, watch.director.subject)
	return out


## A camera's view, to put points on screen: [its inverse, the tangent of half its lens, the 3D's aspect].
func _view(cam_xf: Transform3D, fov: float) -> Array:
	return [cam_xf.affine_inverse(), tan(deg_to_rad(fov) * 0.5), float(watch.vp.size.x) / maxf(1.0, float(watch.vp.size.y))]


## A point on screen in a view: x and y in this control's pixels, z its distance in front of the camera (negative:
## behind).
func _project(v: Array, p: Vector3) -> Vector3:
	var l: Vector3 = (v[0] as Transform3D) * p
	var depth := -l.z
	if depth < 0.05:
		return Vector3(0.0, 0.0, -1.0)
	var ty := float(v[1])
	var nx := l.x / (depth * ty * float(v[2]))
	var ny := l.y / (depth * ty)
	return Vector3((nx + 1.0) * 0.5 * size.x, (1.0 - ny) * 0.5 * size.y, depth)


## This control's pixels a metre at this distance in a view.
func _px_per_m(v: Array, depth: float) -> float:
	return size.y * 0.5 / (float(v[1]) * maxf(0.05, depth))


func _ball_box(v: Array, b: Vector3) -> Rect2:
	var q := _project(v, b)
	if q.z <= 0.0:
		return Rect2()
	var r := SoccerPlan.BALL_R * 1.5 * _px_per_m(v, q.z) + 4.0
	return Rect2(q.x - r, q.y - r, r * 2.0, r * 2.0)


## A player (`i`) from the grass (`feet`) to over their head (`head`: where their tag goes), arms out, with their tag
## over it (as wide as it gets: their number and name), in a view.
func _body_box(v: Array, feet: Vector3, head: Vector3, i: int) -> Rect2:
	var a := _project(v, feet)
	var b := _project(v, head + Vector3(0.0, OVER, 0.0))
	if a.z <= 0.0 and b.z <= 0.0:
		return Rect2()
	if a.z <= 0.0 or b.z <= 0.0:
		# partly behind the camera: all of the screen's height there
		var q := a if a.z > 0.0 else b
		return Rect2(q.x - size.x * 0.25, 0.0, size.x * 0.5, size.y)
	var ra := BODY * _px_per_m(v, a.z)
	var rb := BODY * _px_per_m(v, b.z)
	var r := Rect2(Vector2(minf(a.x - ra, b.x - rb), minf(a.y, b.y)), Vector2.ZERO)
	r = r.expand(Vector2(maxf(a.x + ra, b.x + rb), maxf(a.y, b.y)))
	var t := _project(v, head)
	if t.z > 0.0 and watch.tags != null:
		r = r.merge(_pill(i, Vector2(t.x, t.y)))
	return r


## Where a player's tag shows over a point, as wide as it gets (SoccerTags.pill_rect, with their number and name).
func _pill(i: int, at: Vector2) -> Rect2:
	var fs := watch.tags.text_size()
	var key := i * 100000 + roundi(fs * 10.0)
	if not _pill_w.has(key):
		_pill_w[key] = watch.tags.pill_rect(Vector2.ZERO, watch.tags.says("full")[i], fs)
	var r: Rect2 = _pill_w[key]
	return Rect2(at + r.position, r.size)


# --- drawing -----------------------------------------------------------------------------------------------------------

func _draw() -> void:
	drawn = false
	if cap.is_empty() or alpha <= 0.0 or String(cap.place).is_empty() or watch == null:
		return
	var lay := _layout(String(cap.place))
	if lay.is_empty():
		return
	drawn = true
	var a := clampf(alpha, 0.0, 1.0)
	a = a * a * (3.0 - 2.0 * a)
	var r := _drawn_rect(lay)
	var fs := float(lay.fs)
	var isz := maxi(1, roundi(fs))
	# the box: a soft shadow, a thin light border and the dark inside. The captions draw again in every frame while
	# one shows, so these come from RoundShapes, which makes no new GL objects in a frame (a StyleBoxFlat does)
	var px := RoundShapes.pixels(self)
	var corner := float(roundi(fs * 0.62))
	var line := float(maxi(1, roundi(fs / 18.0)))
	RoundShapes.shadow(self, Transform2D.IDENTITY, Rect2(r.position + Vector2(0.0, fs * 0.15), r.size), corner,
		float(roundi(fs * 0.5)), Color(0, 0, 0, 0.3 * a), px)
	RoundShapes.frame(self, Transform2D.IDENTITY, r, corner, line, Color(1, 1, 1, 0.13 * a), px)
	RoundShapes.box(self, Transform2D.IDENTITY, r.grow(-line), corner - line, Color(SoccerHud.DARK, SoccerHud.DARK.a * a), px)
	var spots := _spots(lay, r)
	_mark(spots.mark, a, px)
	var base := (_font.get_ascent(isz) - _font.get_descent(isz)) * 0.5
	var para := _paragraph(lay)
	for i in para.get_line_count():
		var row: Rect2 = spots.rows[i]
		para.draw_line(get_canvas_item(), Vector2(row.position.x, row.get_center().y + base - para.get_line_ascent(i)), i,
			Color(SoccerHud.CREAM, a))


## Where a box `r` of layout `lay` has its mark and each of its rows: {mark: Rect2, rows: [Rect2 a row, as wide as its
## words]}. The Game Master's mark by the first row (or the middle of two), the rows after it; a right-to-left line has
## its mark on the right and its rows to the right.
func _spots(lay: Dictionary, r: Rect2) -> Dictionary:
	var pad: Vector2 = lay.pad
	var mark := float(lay.mark)
	var gap := float(lay.gap)
	var lh := float(lay.lh)
	var rows: PackedStringArray = lay.rows
	var to_left := bool(lay.rtl)
	var my := r.position.y + pad.y + (lh - mark) * 0.5
	if rows.size() == 2:
		my = r.position.y + (r.size.y - mark) * 0.5
	var mx := r.end.x - pad.x - mark if to_left else r.position.x + pad.x
	var out: Array[Rect2] = []
	for i in rows.size():
		var w := _paragraph(lay).get_line_width(i)
		var x := r.end.x - pad.x - mark - gap - w if to_left else r.position.x + pad.x + mark + gap
		out.append(Rect2(x, r.position.y + pad.y + lh * float(i), w, lh))
	return {"mark": Rect2(mx, my, mark, mark), "rows": out}


## The Game Master's mark in a square: a gold hexagon with a star, as HexBadge.game_master draws it. Its mesh is made
## once for each size (_mark_mesh) and drawn with the caption's fade: no new GL objects in a frame.
func _mark(sq: Rect2, a: float, px: float) -> void:
	draw_mesh(_mark_mesh(sq.size.x, roundi(sq.size.x * px)), null, Transform2D(0.0, sq.size, 0.0, sq.position),
		Color(1, 1, 1, a))


## The mark in a square of side 1, for one `units` wide and `pixels` wide on the screen: the hexagon in gold, with its
## gold line half a unit wide around it (the 1-unit line that draw_polyline drew on its edge) that fades to clear over
## a pixel, and the star in its ink.
static func _mark_mesh(units: float, pixels: int) -> ArrayMesh:
	var key := "%.1f %d" % [units, pixels]
	if _marks.has(key):
		return _marks[key]
	if _marks.size() > 32:
		_marks.clear()
	var hex: Array[Vector2] = [Vector2(0.25, 0.04), Vector2(0.75, 0.04), Vector2(1.0, 0.5), Vector2(0.75, 0.96),
		Vector2(0.25, 0.96), Vector2(0.0, 0.5)]
	var line := 0.5 / maxf(1.0, units)            # half the line, in the square's units
	var soft := 1.0 / float(maxi(1, pixels))      # a pixel
	var pts := PackedVector2Array()
	var cols := PackedColorArray()
	var idx := PackedInt32Array()
	# its points pushed out along their corners' bisectors, so that each side moves out by the line, then by a pixel
	# more (the sides go round clockwise on the screen: a side's orthogonal() points out)
	for by: float in [line, line + soft]:
		for i in 6:
			var n1 := (hex[i] - hex[(i + 5) % 6]).orthogonal().normalized()
			var n2 := (hex[(i + 1) % 6] - hex[i]).orthogonal().normalized()
			var m := (n1 + n2).normalized()
			pts.append(hex[i] + m * by / maxf(0.3, m.dot(n1)))
			cols.append(Ui.GOLD if by == line else Color(Ui.GOLD, 0.0))
	for i in range(1, 5):
		idx.append_array([0, i, i + 1])           # the gold hexagon with its line
	for i in 6:
		var j := (i + 1) % 6
		idx.append_array([i, j, 6 + i, j, 6 + j, 6 + i])   # its soft edge
	var c := pts.size()
	pts.append(Vector2(0.5, 0.5))
	cols.append(STAR_INK)
	for i in 10:
		var ang := -PI * 0.5 + i * PI / 5.0
		pts.append(Vector2(0.5, 0.5) + Vector2(cos(ang), sin(ang)) * (0.34 if i % 2 == 0 else 0.14))
		cols.append(STAR_INK)
	for i in 10:
		idx.append_array([c, c + 1 + i, c + 1 + (i + 1) % 10])   # the star, a fan from its middle
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = pts
	arrays[Mesh.ARRAY_COLOR] = cols
	arrays[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_FLAG_USE_2D_VERTICES)
	_marks[key] = mesh
	return mesh
