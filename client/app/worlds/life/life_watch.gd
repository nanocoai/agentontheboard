class_name LifeWatch
extends Node
## The padel club's watch camera (docs/worlds.md, "The club's life"): after IDLE_AFTER seconds without a touch, a click,
## a key or an open card, the camera glides softly to the liveliest scene of the club's life (LifeCrowd.watch_spots:
## court 2's practice first, then a talk of a few, then someone on a trip or at footwork), stays about HOLD seconds and
## goes on to the next one, so somebody who just watches sees the club live. Any touch, click or key ends it at once and
## the wait starts again. On phones too. Never in TV mode, whose camera always shows the whole club, nor while the
## person follows someone or looks at the match court (WorldCamera.watch). The line of the club's life tells the scene
## it shows (LifeCrowd.watched).

const IDLE_AFTER := 45.0
const HOLD := 12.0

var crowd: LifeCrowd
var idle_after := IDLE_AFTER   ## seconds without a touch before it starts (a test shortens it)
var showing := ""              ## the scene it shows now (watch_spots' key), or ""
var _idle := 0.0
var _next_in := 0.0
var _shown: Dictionary = {}    ## scene key -> when it was shown last (msec)


func _input(event: InputEvent) -> void:
	if event is InputEventKey or event is InputEventMouseButton or event is InputEventScreenTouch \
			or event is InputEventScreenDrag or event is InputEventPanGesture or event is InputEventMagnifyGesture:
		_idle = 0.0
		stop()


## While it shows the club's scenes, it goes on to the next one at once (something that just happened: the classroom's
## real events, SchoolCrowd). Nothing while it waits for the person to leave the screen alone.
func now() -> void:
	if not showing.is_empty():
		_next_in = 0.0


## Ends the close-up at once: the camera goes back to the view it came from.
func stop() -> void:
	_next_in = 0.0
	if showing.is_empty():
		return
	showing = ""
	if crowd != null:
		crowd.watched = ""
		var rig := _rig()
		if rig != null:
			rig.stop_watch()


func _rig() -> WorldCamera:
	if crowd == null or crowd.world == null:
		return null
	return crowd.world.camera_rig as WorldCamera


func _process(delta: float) -> void:
	var rig := _rig()
	if rig == null:
		return
	if Sheet.any_open(get_tree()):
		_idle = 0.0
		stop()
		return
	_idle += delta
	if _idle < idle_after:
		return
	_next_in -= delta
	if _next_in > 0.0:
		return
	_next_in = HOLD
	var spot := _pick()
	if spot.is_empty() or not rig.watch(spot["at"], float(spot.get("dist", 10.0)), HOLD + 2.0):
		stop()
		return
	showing = String(spot["key"])
	crowd.watched = String(spot["who"])
	_shown[showing] = Time.get_ticks_msec()


## The next scene to show: the liveliest, of those shown longest ago, not the one it shows now (unless it is the only one).
func _pick() -> Dictionary:
	var spots := crowd.watch_spots()
	var best := {}
	var best_score := -INF
	for s: Dictionary in spots:
		var key := String(s["key"])
		if key == showing and spots.size() > 1:
			continue
		var ago := (Time.get_ticks_msec() - int(_shown.get(key, -1000000))) / 1000.0
		var score := float(s["weight"]) * 10.0 + minf(ago, 120.0) / 12.0
		if score > best_score or (score == best_score and key < String(best.get("key", ""))):
			best = s
			best_score = score
	return best
