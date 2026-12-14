class_name SoccerStats
extends RefCounted
## --soccer-stats: every 2 s a line on what a frame costs (the tables in docs/soccer-match.md, "Frame rate"), from the
## watch and from the match on the club's pitch: their own work a frame (the plan, the poses, the watch's camera;
## average and slowest), the slowest process step of the whole app in the last second (Godot's TIME_PROCESS), and what
## the frame drew.

const EVERY := 2.0                 ## s

var _whose: String                 ## "watch" or "club"
var _t := 0.0
var _n := 0
var _us := 0
var _max_us := 0


func _init(whose: String) -> void:
	_whose = whose


## A frame: how long it took (s), and how much of that was their own work (µs).
func frame(delta: float, own_us: int) -> void:
	_t += delta
	_n += 1
	_us += own_us
	_max_us = maxi(_max_us, own_us)
	if _t < EVERY:
		return
	print("[soccer] stats: %.1f fps, %s %.2f ms (slowest %.2f), process step at most %.2f ms, %d draw calls, %d primitives, %d objects" % [
		float(_n) / _t, _whose, _us / 1000.0 / float(_n), _max_us / 1000.0,
		Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0,
		RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
		RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME),
		RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_OBJECTS_IN_FRAME)])
	_t = 0.0
	_n = 0
	_us = 0
	_max_us = 0
