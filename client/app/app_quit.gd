class_name AppQuit
extends RefCounted
## The one way out of the app: the window's close button, Cmd+Q and test runs all quit through quit(). Quitting
## while a worker thread still loads a scene or runs a task can crash the engine as it shuts down (the thread takes a
## lock that the shutdown has already destroyed: "recursive_mutex lock failed"), or leave it standing for ever
## (_end_process). So the app starts that work here, and quit() waits for it to finish before it quits; then, once every
## node has left the tree, _last_step() looks again, for Godot's own work too. What still runs after wait_ms ends with
## the process. Godot also wants every worker-pool task waited for once, to free it: run_task() and task_done() do that.

const KEEP_MS := 30000                ## the longest wait for KEEPS (the keychain gives up by itself after 10 or 20 s)
const MOST := 1                       ## the most loads at once, however many threads the computer has (slots)
const BUILDS := "build pipelines"     ## PipelineWarmer's tasks (run_task): no load of the queue starts while one runs
const KEEPS := "keep sign-in"         ## Link's tasks that write the person's sign-in: quit() never cuts one off

static var quitting := false          ## quit() has started: no new load and no pipeline build starts any more
static var _asked := 0                ## when it did (ms)
## How long quit() waits for what runs: a person waits for the window to close. Nobody waits for a run without a window
## (a test, a check), and its exit code counts. (Tests set it.)
static var wait_ms := 60000 if DisplayServer.get_name() == "headless" else 5000
static var _loads: Dictionary = {}    ## path -> {cold}: started on worker threads, not taken yet
static var _tasks: Dictionary = {}    ## worker-pool task id -> what it does
static var _cold: Dictionary = {}     ## the cold scenes loading now (hold_cold): instance id -> true
static var most := 0                  ## the most loads that ran at once since a scene began to load (it sets 0)
static var at_once := 0               ## to measure (--loads-at-once, Bench): so many loads at once in a warm start
## Whether load_now() gives its load to a worker thread: not headless, and not with the Compatibility renderer (the web
## build, which has no worker threads). Tests set it.
static var workers := DisplayServer.get_name() != "headless" \
	and RenderingServer.get_current_rendering_method() != "gl_compatibility"
## Loads that wait for their turn, in the order they came (request_load): {path, type, cold, late, asks: who asked
## (instance id, 0 for nobody) -> how many times}.
static var _queue: Array[Dictionary] = []
static var _turn := ""                ## a cold start's load whose turn it is, until whoever waited for it had a frame
static var _turn_runs := false        ## that load still runs
static var _rested := true            ## a whole frame went by with no load of the queue and no pipelines being built
## How a threaded load stands (ResourceLoader.load_threaded_get_status; tests stand in for it).
static var status_of := Callable(ResourceLoader, "load_threaded_get_status")
## Ends the process with what still runs in it (tests stand in for it).
static var end_process := _end_process
## Told, in words, when a load of the queue starts and ends (the on-device checks print it: after a freeze, the log says
## what loaded).
static var say := Callable()


## Loads a resource on a worker thread, until take_load(). Every load of the app goes through this gate, at every start
## and on every system, and waits until it may start: loads never take all threads of Godot's worker pool. Godot 4.7.2
## stands still for good when they do, because what a load waits for needs a thread too (decision 98):
## - The renderer. Some of what a load makes (a floor's lightmap) goes to the renderer only when the main thread empties
##   its list, once a frame. And the main thread, as it draws, waits for work of its own on the pool: the occlusion
##   culling in every frame, a pipeline that a frame needs at once, an effect's first use. No shader needs to be new:
##   the finished Mac app, with every shader baked in, stood still so with two threads.
## - A shader that compiles for the first time. One load waits for it while it holds the renderer's one shader lock, the
##   others wait for that lock, and the compile gets no thread (godotengine/godot#123060 and #125817, fixed for Godot
##   4.8 by #123312). On CI's Mac every first start stood still so, with five threads.
## So each load keeps to one thread (with Godot's `use_sub_threads` a scene's parts take every thread there is), and at
## most slots() loads run at once: the other threads are always free for what the main thread waits for. A scene that
## loads for the first time is `cold` (no start has built its render pipelines with this app build, its packs, Godot,
## system and GPU: PipelineWarmer.needed()), so its shaders may compile: its loads come one at a time, with a frame
## between them (_next_load()).
## The pool is the app's, not a scene's: while a cold scene loads (hold_cold) or a cold load still waits or runs (its
## scene may be gone: a scene left while it loads leaves the load that runs), every load waits for its turn, whoever asks
## for it. `scene`: who asks (leave() takes its waiting loads out). `late`: its turn comes after the turns of all that are
## not (an office's pets, after its people). A path asked for again while its load waits, runs or is not taken yet joins
## that load. `spread`: how the app loaded before, to measure (--spread-loads=on, Bench): now, beside any other load, with
## its parts on all threads.
static func request_load(path: String, type_hint := "", cold := false, scene: Object = null, late := false,
		spread := false) -> Error:
	var waits := _waiting(path)
	if waits.is_empty() and not quitting and (_loads.has(path) or (spread and not cold_loading())):
		return _start(path, type_hint, spread, false)
	if waits.is_empty():
		waits = {"path": path, "type": type_hint, "cold": cold, "late": late, "asks": {}}
		_queue.append(waits)
		var tree := Engine.get_main_loop() as SceneTree
		if not tree.process_frame.is_connected(_next_load):
			tree.process_frame.connect(_next_load)
	var who := scene.get_instance_id() if scene != null else 0
	waits["asks"][who] = int((waits["asks"] as Dictionary).get(who, 0)) + 1
	waits["cold"] = bool(waits["cold"]) or cold
	waits["late"] = bool(waits["late"]) and late
	return OK


## How many loads may run at once: one while something cold loads, else never more than half of the worker pool's
## threads, and never more than MOST. MOST is one until more are proven safe: one at a time costs a warm start a second
## or two (decision 98).
static func slots() -> int:
	if cold_loading():
		return 1
	return at_once if at_once > 0 else clampi(pool_threads() / 2, 1, MOST)


## The threads of Godot's worker pool: as many as the project says, else one for each of the computer's processors.
static func pool_threads() -> int:
	var n := int(ProjectSettings.get_setting_with_override("threading/worker_pool/max_threads"))
	return n if n >= 0 else OS.get_processor_count()


static func _start(path: String, type_hint: String, spread: bool, cold: bool) -> Error:
	var err := ResourceLoader.load_threaded_request(path, type_hint, spread)
	if err == OK and not _loads.has(path):
		_loads[path] = {"cold": cold}
	most = maxi(most, _loads.keys().filter(_in_progress).size())
	return err


## What holds a worker thread while it waits for the main thread: loads, and the builds of render pipelines.
static func _held() -> int:
	var n := _loads.keys().filter(_in_progress).size()
	for id: int in _tasks:
		if String(_tasks[id]) == BUILDS and not WorkerThreadPool.is_task_completed(id):
			n += 1
	return n


## What waits for this path's turn in the queue, or {}.
static func _waiting(path: String) -> Dictionary:
	for q in _queue:
		if String(q["path"]) == path:
			return q
	return {}


## Each frame while loads wait: starts as many as may run (slots()), in the order the scene needs them. In a cold start
## that is one at a time, for while a load waits for its render pipelines, Godot starts the next load in the same thread
## or in one beside it, until every thread of the pool is in a load that waits, and none is left for what they wait for.
## For the same reason no load starts while render pipelines are built (PipelineWarmer), and in a cold start one whole
## frame goes by after each load: in it, whoever waited for the load starts to build its pipelines or puts it on screen,
## and the frame is drawn. So what a cold start makes comes one piece after the other (decision 98).
static func _next_load() -> void:
	if _turn_runs and not _in_progress(_turn):
		_turn_runs = false
		_tell("is in", _turn)
	if _turn_runs or _building():
		_rested = false
		return
	if not _rested:
		_rested = true
		return
	_turn = ""
	if quitting:
		return   # what waits never starts; quit() waits only for what runs
	if _queue.is_empty():
		(Engine.get_main_loop() as SceneTree).process_frame.disconnect(_next_load)
		return
	var cold := cold_loading()
	while not _queue.is_empty() and _held() < slots():   # (a cold one waits also for what a scene that was left still loads)
		var path := _start_next()
		if cold:
			_turn = path
			_turn_runs = true
			_rested = false
			return


## Starts the next load of the queue (the first one that is not late), and says which.
static func _start_next() -> String:
	var next := maxi(_queue.find_custom(func(q: Dictionary) -> bool: return not bool(q["late"])), 0)
	var q: Dictionary = _queue.pop_at(next)
	_start_asked(q)
	_tell("starts", String(q["path"]))
	return String(q["path"])


## Starts a load that waited, once for each time it was asked for: each ask takes it once (take_load).
static func _start_asked(q: Dictionary) -> void:
	for who: int in q["asks"]:
		for i in int(q["asks"][who]):
			_start(String(q["path"]), String(q["type"]), false, bool(q["cold"]))


static func _tell(what: String, path: String) -> void:
	if say.is_valid():
		say.call("load: %s %s, %d wait" % [path.get_file(), what, _queue.size()])


static func _in_progress(path: String) -> bool:
	return not path.is_empty() and int(status_of.call(path)) == ResourceLoader.THREAD_LOAD_IN_PROGRESS


## Whether render pipelines are being built on the worker pool (PipelineWarmer's tasks).
static func _building() -> bool:
	for id: int in _tasks:
		if String(_tasks[id]) == BUILDS and not WorkerThreadPool.is_task_completed(id):
			return true
	return false


## Whether a path's load waits for its turn or still runs: what asked for it has to wait.
static func loading(path: String) -> bool:
	return not _waiting(path).is_empty() or _in_progress(path)


## Waits, a frame at a time, until the queue is empty: a cold start's last load is in, and what waited for that load had
## its frame.
static func wait_queue(tree: SceneTree) -> void:
	while not _queue.is_empty() or not _turn.is_empty():
		await tree.process_frame


## A cold scene begins to load: every load in the app waits for its turn, one at a time, until release_cold() (once its
## people are in, or when it leaves the tree: leave()).
static func hold_cold(scene: Object) -> void:
	_cold[scene.get_instance_id()] = true


static func release_cold(scene: Object) -> void:
	_cold.erase(scene.get_instance_id())


## A scene leaves the tree, maybe while it loads: what waits for its turn for this scene alone never starts. The load
## that runs goes on (Godot cannot stop one).
static func leave(scene: Object) -> void:
	release_cold(scene)
	for i in range(_queue.size() - 1, -1, -1):
		var asks: Dictionary = _queue[i]["asks"]
		asks.erase(scene.get_instance_id())
		if asks.is_empty():
			_queue.remove_at(i)


## Whether loads come one at a time now: a cold scene loads, or a cold scene's load waits or runs.
static func cold_loading() -> bool:
	return not _cold.is_empty() or not _turn.is_empty() or _queue.any(func(q: Dictionary) -> bool: return bool(q["cold"])) \
		or _loads.keys().any(func(path: String) -> bool: return bool(_loads[path]["cold"]) and _in_progress(path))


## The resource request_load() started, or null. The main thread waits for it if it still loads (the frames stop
## meanwhile); one that waits for its turn starts as soon as a load may start, so never beside builds of render pipelines
## either: both ask for shaders, whose pipelines the engine makes on all threads. It waits here, not in
## ResourceLoader.load_threaded_get(): that one runs, as it waits, every call that waits for the end of the frame
## (call_deferred; the server's answers come so), in the middle of whoever asked for the load.
static func take_load(path: String) -> Resource:
	var waits := _waiting(path)
	if not waits.is_empty():
		_queue.erase(waits)
		_wait_while(func() -> bool: return _held() >= slots())
		_start_asked(waits)
	_wait_while(_in_progress.bind(path))
	_loads.erase(path)
	return ResourceLoader.load_threaded_get(path)


## Loads a resource now, as ResourceLoader.load() does: the main thread waits for it (a player's model as a match opens,
## a shop item's). A worker thread loads it meanwhile, once a load may start. For a load on the main thread can make
## Godot stand still with no other load beside it: it does not wait for a mesh's pipelines as a worker's does, so they
## fill the pool, where they wait for the shader lock that it holds while it waits for its next mesh's shader
## (godotengine/godot#125817; decision 98). A path that a worker loads already is joined, never loaded past the gate: it
## is in Godot's cache before it is whole, and ResourceLoader.load() would wait for it without emptying the renderer's
## list, for which the worker waits.
static func load_now(path: String, type_hint := "") -> Resource:
	if not loading(path) and (not workers or ResourceLoader.has_cached(path)):
		return ResourceLoader.load(path, type_hint)
	request_load(path, type_hint)
	return take_load(path)


## The main thread waits while `busy_yet` says so. What the worker threads send to the renderer goes on meanwhile.
static func _wait_while(busy_yet: Callable) -> void:
	while busy_yet.call():
		RenderingServer.force_sync()
		OS.delay_msec(1)


## Runs work on the worker pool. Poll task_done() from the main thread, or leave it: quit() waits for it.
## `urgent` work runs before the waiting loads. Godot runs low-priority work (every threaded load, and tasks by
## default) on about a third of the pool's threads, one on a small phone (and one more for each that waits for other
## work), in the order it came: a short task that must not wait (keeping a new sign-in) would otherwise wait for every
## texture of an office that is loading.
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
		if _in_progress(path):
			out.append(path)
	for id: int in _tasks.keys():
		if not task_done(id):
			out.append(String(_tasks.get(id, "task")))
	return out


## Waits for the work above, then quits with this exit code. A second call while it waits does nothing. The app's
## frames go on while it waits, but no new load and no pipeline build starts. What still runs after wait_ms ends with
## the process itself, whose exit code is the system's then; on a phone, where only test runs quit the app, as ever.
static func quit(tree: SceneTree, code := 0) -> void:
	if quitting or OS.has_feature("web"):   # a web page closes with its tab; quitting leaves a dead picture there
		return
	quitting = true
	_asked = Time.get_ticks_msec()
	var left := busy()
	if not left.is_empty():
		print("quit: waiting for %s" % ", ".join(left))
	while _in_time(left, _asked):
		await tree.process_frame
		left = busy()
	if left.is_empty() or not _give_up(left):
		tree.root.tree_exited.connect(_last_step)
		tree.quit(code)


## The app's very last step: every node has left the tree, and Godot's own end comes next. For the frame in which quit()
## asked for that end went on after it, and a world that still starts makes things in every frame: they are drawn, and
## that asks for their render pipelines. This is work of low priority, and with some of it waiting for a thread Godot's
## end can wait for ever: the pool's threads are asked once whether they are done, and none is while such work waits
## (Godot 4.7.2, WorkerThreadPool::exit_languages_threads). That work runs in the order it came, so a task added now
## starts after all of it. The same wait is for what the app itself began in that frame (the keeping of a sign-in).
## Nothing new comes after it: no node is left, and no frame follows. It has what is left of quit()'s time, and a second
## at least.
static func _last_step() -> void:
	var since := maxi(_asked, Time.get_ticks_msec() - wait_ms + 1000)
	run_task(Time.get_ticks_msec, "Godot's own work")
	_wait_while(func() -> bool: return _in_time(busy(), since))
	var left := busy()
	if not left.is_empty():
		_give_up(left)


## Whether `left` is waited for still, `since` then (ms).
static func _in_time(left: PackedStringArray, since: int) -> bool:
	return not left.is_empty() and Time.get_ticks_msec() - since < (KEEP_MS if KEEPS in left else wait_ms)


## The time is up: ends the process with what still runs in it. False where it cannot, and on a phone: Godot's own end
## comes then, as ever.
static func _give_up(left: PackedStringArray) -> bool:
	# (a warning: Godot writes its log to the disk with it)
	push_warning("quit: still running after %d ms: %s" % [Time.get_ticks_msec() - _asked, ", ".join(left)])
	return not OS.has_feature("mobile") and end_process.call() == OK


## Ends the process here and now, without Godot's own end. That one waits for every load that still runs, and meanwhile
## serves none of the calls a load makes to the renderer (ResourceLoader::clear_thread_load_tasks in Godot 4.7.2; while
## the app runs, a load that the main thread waits for is served: _ensure_load_progress). So a load that needs one waits
## for ever, and so does the app: a window that never closes. Nothing of the person's goes with the process: settings
## are on the disk as soon as they change, and quit() has waited for the sign-in (KEEPS). The next start takes the links
## from this copy as after a force quit (InstanceLink).
static func _end_process() -> Error:
	if OS.is_restart_on_exit_set():   # restart(): Godot would start the new copy at its own end
		OS.create_instance(OS.get_restart_on_exit_arguments())
	return OS.kill(OS.get_process_id())
