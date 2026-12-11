class_name AppQuit
extends RefCounted
## The one way out of the app: the window's close button, Cmd+Q and test runs all quit through quit(). Quitting
## while a worker thread still loads a scene or runs a task can crash the engine as it shuts down (the thread takes a
## lock that the shutdown has already destroyed: "recursive_mutex lock failed"). So the app starts that work here,
## and quit() waits for it to finish (at most WAIT_MS) before it quits. Godot also wants every worker-pool task
## waited for once, to free it: run_task() and task_done() do that.

const WAIT_MS := 5000

static var quitting := false          ## quit() has started; work started now is waited for too
static var _loads: Dictionary = {}    ## path -> {spread, cold}: requested on worker threads, not taken yet
static var _tasks: Dictionary = {}    ## worker-pool task id -> what it does
static var _cold: Dictionary = {}     ## the cold scenes loading now (hold_cold): instance id -> true
## How a threaded load stands (ResourceLoader.load_threaded_get_status; tests stand in for it).
static var status_of := Callable(ResourceLoader, "load_threaded_get_status")


## Starts loading a resource on worker threads, until take_load(). With `spread`, the load spreads the resource's
## parts (a scene's textures) over the pool's threads; without it, it loads them on one thread (spread_loads()).
## `cold`: a cold scene's load, on one thread. The worker pool is the app's, not a scene's: while a cold scene loads
## (hold_cold) or a cold load still runs (its scene may be gone: a scene left while it loads leaves its loads
## running), no load spreads, whoever asks for it. A path asked for again while its load is not taken yet joins that
## load (Godot's), which keeps the way it loads.
static func request_load(path: String, type_hint := "", spread := true, cold := false) -> Error:
	var s := spread and not cold_loading()
	var err := ResourceLoader.load_threaded_request(path, type_hint, s)
	if err == OK and not _loads.has(path):
		_loads[path] = {"spread": s, "cold": cold}
	return err


## A cold scene that loads on one thread (spread_loads() is false for it) holds every load to one thread until
## release_cold() (once its people are in, or when it leaves the tree). Before its first load it waits for the loads
## that still spread (wait_spread()).
static func hold_cold(scene: Object) -> void:
	_cold[scene.get_instance_id()] = true


static func release_cold(scene: Object) -> void:
	_cold.erase(scene.get_instance_id())


## Whether a load now must take one thread: a cold scene loads, or a cold scene's load still runs.
static func cold_loading() -> bool:
	return not _cold.is_empty() or _running("cold")


## Whether a load that spreads still runs.
static func spread_loading() -> bool:
	return _running("spread")


## Waits, a frame at a time, until no load that spreads still runs.
static func wait_spread(tree: SceneTree) -> void:
	while spread_loading():
		await tree.process_frame


## Whether a load with this flag ("spread" or "cold") still runs.
static func _running(flag: String) -> bool:
	for path: String in _loads:
		if bool(_loads[path][flag]) and int(status_of.call(path)) == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			return true
	return false


## Whether a scene's threaded loads spread its parts over the pool's threads. `cold`: no start of the scene has built
## its render pipelines yet with this app build, its packs, Godot, system and GPU, so its shaders compile as it loads
## (its warm note, PipelineWarmer.needed(), read once as the scene starts). They spread, except on the Mobile renderer
## (phones) while the scene is cold: there Godot 4.7.2 can deadlock when several loading threads make meshes whose
## shaders compile for the first time. Each waits for its shader while it holds the renderer's one shader lock, the
## others wait for that lock, and the compile itself never gets a thread (godotengine/godot#123060, fixed for Godot 4.8
## by #123312). The on-device checks found it: on the Android emulator with 4 cores and no shader cache, the soccer club
## never finished loading. One thread per scene leaves more of the pool to the compiles, but loads slower (decision 98
## has the times), so only a cold start pays for it; a warm start compiles no shader as it loads. The pool is shared, so
## a cold scene holds every load to one thread while it loads (hold_cold()), and first waits for loads that still spread
## (a warm scene left while it loaded). This lowers the risk; it does not remove it: a cold scene on one thread froze
## too, in CI and on an emulator under load (decision 98), in #125817 an iPhone hung in a plain load on the main thread,
## and a warm scene that loads a material whose shader no start has compiled (a new person's character can bring one)
## still compiles it as it loads. Drop it with the Godot release that has #123312 (decision 98). `forced`, "on" or
## "off", sets it whatever the scene, to measure (--spread-loads, Bench).
static func spread_loads(cold: bool, forced := "") -> bool:
	if forced == "on" or forced == "off":
		return forced == "on"
	return not cold or RenderingServer.get_current_rendering_method() != "mobile"


## The resource request_load() started (waits for it if it still loads), or null.
static func take_load(path: String) -> Resource:
	_loads.erase(path)
	return ResourceLoader.load_threaded_get(path)


## Runs work on the worker pool. Poll task_done() from the main thread, or leave it: quit() waits for it.
## `urgent` work runs before the waiting loads. Godot runs low-priority work (every threaded load, and tasks by
## default) on about a third of the pool's threads, one on a phone, in the order it came: a short task that must
## not wait (keeping a new sign-in) would otherwise wait for every texture of an office that is loading.
static func run_task(work: Callable, what := "", urgent := false) -> int:
	for old: int in _tasks.keys():
		task_done(old)
	var id := WorkerThreadPool.add_task(work, urgent, what)
	_tasks[id] = what
	return id


## True once the task has finished; the pool has freed it then.
static func task_done(id: int) -> bool:
	if not _tasks.has(id):
		return true
	if not WorkerThreadPool.is_task_completed(id):
		return false
	WorkerThreadPool.wait_for_task_completion(id)
	_tasks.erase(id)
	return true


## Quits, and starts the app again with the same arguments plus `extra` (user arguments, after "--"): how a new
## version of the office's packs is taken (a mounted pack is never replaced while the app runs). Desktop only:
## false on phones, where people close and open the app themselves.
static func restart(tree: SceneTree, extra := PackedStringArray()) -> bool:
	if OS.has_feature("mobile") or OS.has_feature("web"):
		return false
	OS.set_restart_on_exit(true, restart_args(OS.get_cmdline_args(), OS.get_cmdline_user_args(), extra))
	quit(tree)
	return true


## The arguments a restart starts the app with: the engine's arguments without a link (an invite link is answered
## once, not again), then the app's own options and `extra`. After a start with a link the app's options are not
## passed on, only `extra`: a crafted link can put options next to itself on the command line (a raw quote in it,
## on Windows), and the first start ignores them (Bench.parse_user_args), so a restart must not take them up.
static func restart_args(engine: PackedStringArray, user: PackedStringArray,
		extra := PackedStringArray()) -> PackedStringArray:
	var link_start := false
	for a in engine + user:
		link_start = link_start or InviteLink.is_link_arg(a)
	var opts := PackedStringArray() if link_start else user.duplicate()
	for a in extra:
		if a not in opts:
			opts.append(a)
	var args := PackedStringArray()
	for a in engine:
		if not InviteLink.is_link_arg(a):
			args.append(a)
	if not opts.is_empty():
		args.append("--")
		args.append_array(opts)
	return args


## What still runs on worker threads: scene paths and task names.
static func busy() -> PackedStringArray:
	var out := PackedStringArray()
	for path: String in _loads:
		if ResourceLoader.load_threaded_get_status(path) == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			out.append(path)
	for id: int in _tasks.keys():
		if not task_done(id):
			out.append(String(_tasks.get(id, "task")))
	return out


## Waits for the work above (at most WAIT_MS), then quits with this exit code. A second call while it waits does
## nothing. The office keeps running while it waits.
static func quit(tree: SceneTree, code := 0) -> void:
	if quitting or OS.has_feature("web"):   # a web page closes with its tab; quitting leaves a dead picture there
		return
	quitting = true
	var t0 := Time.get_ticks_msec()
	var left := busy()
	if not left.is_empty():
		print("quit: waiting for %s" % ", ".join(left))
	while not left.is_empty() and Time.get_ticks_msec() - t0 < WAIT_MS:
		await tree.process_frame
		left = busy()
	if not left.is_empty():
		push_warning("quit: still running after %d ms: %s" % [WAIT_MS, ", ".join(left)])
	tree.quit(code)
