class_name AppQuit
extends RefCounted
## The one way out of the app: the window's close button, Cmd+Q and test runs all quit through quit(). Quitting
## while a worker thread still loads a scene or runs a task can crash the engine as it shuts down (the thread takes a
## lock that the shutdown has already destroyed: "recursive_mutex lock failed"). So the app starts that work here,
## and quit() waits for it to finish (at most WAIT_MS) before it quits. Godot also wants every worker-pool task
## waited for once, to free it: run_task() and task_done() do that.

const WAIT_MS := 5000

static var quitting := false          ## quit() has started; work started now is waited for too
static var _loads: Dictionary = {}    ## path -> true: requested on worker threads, not taken yet
static var _tasks: Dictionary = {}    ## worker-pool task id -> what it does


## Starts loading a resource on worker threads (a scene's textures spread over the pool), until take_load().
static func request_load(path: String, type_hint := "") -> Error:
	var err := ResourceLoader.load_threaded_request(path, type_hint, true)
	if err == OK:
		_loads[path] = true
	return err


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
	var user := OS.get_cmdline_user_args()
	for a in extra:
		if a not in user:
			user.append(a)
	var args := OS.get_cmdline_args()
	if not user.is_empty():
		args.append("--")
		args.append_array(user)
	OS.set_restart_on_exit(true, args)
	quit(tree)
	return true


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
	if quitting:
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
