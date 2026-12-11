class_name QualityAuto
extends RefCounted
## Auto's rule for the graphics level, apart from the engine so a test can drive it with made-up frame times.
## A frame misses when it takes over 1.5 refresh intervals, and a screen faster than 60 Hz counts as 60 Hz: over 25 ms
## on a 60 Hz or a 120 Hz screen. (Judged at 120 Hz, a MacBook Pro on battery stepped down to low while it drew every
## effect at 60 fps, all macOS shows there on its 120 Hz screen, and low's picture shimmered as the camera swayed: 60
## fps or more with every effect looks better than 120 with fewer.) Frames are judged in windows of 4 s. Two bad
## windows in a row (10 % of the frames or more missed, for 8 s) step one level down; the short stalls of a busy
## computer (about 1 % of the frames, decision 31) never do. Back up one level after 30 s with under 1 % missed, at
## most once a minute, and never to a level that was too slow in the last 5 minutes; each time the same level is too
## slow again, it waits twice as long (at most an hour), so a computer on the edge does not switch back and forth
## every few minutes. The first 3 s after a change do not count (new shaders and buffers), nor do the first 15 s after
## the office's people are in (`hold`: the office still loads its desk items, pets and corners then); Quality does not
## feed the frames in which the renderer built pipelines (a stall that does not come back). `feed` returns the new
## level, or "" for no change. In a computer's browser Quality keeps the blocks and their counts across visits
## (`saved_blocks`, `restore_blocks`), so a slow computer does not try a level again in every visit.

const LEVELS: Array[String] = ["low", "medium", "high"]
const WINDOW_S := 4.0
const MISS := 1.5
const DOWN_SHARE := 0.10
const DOWN_WINDOWS := 2
const UP_SHARE := 0.01
const UP_QUIET_S := 30.0
const UP_GAP_S := 60.0
const BLOCK_S := 300.0
const BLOCK_MAX_S := 3600.0
const SETTLE_S := 3.0
const SLOWEST_TARGET_MS := 1000.0 / 60.0   ## a faster screen's frames are judged as 60 Hz frames

var level := "high"
var _win_start := -1.0
var _frames := 0
var _missed := 0
var _bad := 0
var _quiet_since := -1.0
var _changed_at := -1e9
var _blocked: Dictionary = {}   ## level -> until when (s) Auto does not step up to it
var _strikes: Dictionary = {}   ## level -> how many times it was too slow (each doubles its wait)
var _hold_until := -1e9         ## frames before this time (s) do not count


func _init(start := "high") -> void:
	level = start if start in LEVELS else "high"


## One frame: how long it took and the screen's refresh interval (ms), and the time now (s).
func feed(interval_ms: float, target_ms: float, now: float) -> String:
	if now < _hold_until or now - _changed_at < SETTLE_S:
		return ""
	if _win_start < 0.0:
		_win_start = now
		_frames = 0
		_missed = 0
		return ""
	_frames += 1
	if interval_ms > maxf(target_ms, SLOWEST_TARGET_MS) * MISS:
		_missed += 1
	if now - _win_start < WINDOW_S:
		return ""
	var share := float(_missed) / float(maxi(1, _frames))
	_win_start = now
	_frames = 0
	_missed = 0
	if share >= DOWN_SHARE:
		_bad += 1
		_quiet_since = -1.0
		if _bad >= DOWN_WINDOWS and level != "low":
			var strikes := int(_strikes.get(level, 0)) + 1
			_strikes[level] = strikes
			_blocked[level] = now + minf(BLOCK_S * pow(2.0, strikes - 1), BLOCK_MAX_S)
			return _change(LEVELS[LEVELS.find(level) - 1], now)
		return ""
	_bad = 0
	if share >= UP_SHARE:
		_quiet_since = -1.0
		return ""
	if _quiet_since < 0.0:
		_quiet_since = now - WINDOW_S
	var i := LEVELS.find(level)
	if i < LEVELS.size() - 1 and now - _quiet_since >= UP_QUIET_S and now - _changed_at >= UP_GAP_S \
			and now >= float(_blocked.get(LEVELS[i + 1], -1.0)):
		return _change(LEVELS[i + 1], now)
	return ""


## Frames until `until` (s) do not count, and the next window starts fresh then.
func hold(until: float) -> void:
	_hold_until = maxf(_hold_until, until)
	pause()


## The frames stop counting (the window is hidden or in the background, the app paused): the next window starts
## fresh, and the quiet time starts again.
func pause() -> void:
	_win_start = -1.0
	_frames = 0
	_missed = 0
	_bad = 0
	_quiet_since = -1.0


## The blocks and their counts to keep across visits: level -> [until (Unix time, 0 when over), times too slow].
## `now` is this run's clock (s), as `feed` has it; `unix_now` the wall clock.
func saved_blocks(now: float, unix_now: float) -> Dictionary:
	var out := {}
	for l: String in _strikes:
		var left := float(_blocked.get(l, -1.0)) - now
		out[l] = [unix_now + left if left > 0.0 else 0.0, int(_strikes[l])]
	return out


## Blocks kept from an earlier visit (`saved_blocks`): a level still blocked stays blocked until its time (at most
## BLOCK_MAX_S from now, whatever the clock did), and its count goes on, so its next block is longer.
func restore_blocks(saved: Dictionary, now: float, unix_now: float) -> void:
	for l: Variant in saved:
		var v: Variant = saved[l]
		if not (l is String and l in LEVELS and v is Array and (v as Array).size() == 2 and _is_number(v[0])
				and _is_number(v[1])):
			continue
		var left := float(v[0]) - unix_now
		if left > 0.0:
			_blocked[l] = maxf(float(_blocked.get(l, -1.0)), now + minf(left, BLOCK_MAX_S))
		_strikes[l] = maxi(int(_strikes.get(l, 0)), clampi(int(v[1]), 0, 20))


static func _is_number(v: Variant) -> bool:
	return v is float or v is int


## The person or the app set the level: Auto goes on from there.
func set_level(l: String, now: float) -> void:
	if l in LEVELS and l != level:
		_change(l, now)


func _change(to: String, now: float) -> String:
	level = to
	_changed_at = now
	pause()
	return to
