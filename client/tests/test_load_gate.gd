extends SceneTree
## Checks the app's load gate and its queue (AppQuit, decision 98) without a window. Loads never take all threads of the
## worker pool: each keeps to one, and at most AppQuit.MOST load at once (_rule; _warm, here with two). The pool is
## the app's, not a scene's: a scene left while it loads leaves the loads that run. So while a cold scene loads
## (AppQuit.hold_cold) or a cold scene's load still runs, every new load waits for its turn, whoever asks for it; and a
## cold scene's first load waits for those that run (_gate). The case: a warm office left while it still loads, then a
## world's first start. Then the queue itself: one load at a time in the order the office needs them, a frame for whoever
## waited for a load, nothing while render pipelines are built, and what happens when a load fails, a path is asked for
## twice, a scene leaves or the app quits. The loads' state is a stand-in there (AppQuit.status_of); the loads are small
## resources this test writes. Last, with Godot's own loader and worker pool: loads that each wait for a task of their
## own, as a model waits for its render pipelines. Asked for together, Godot runs several at once; through the gate it
## runs one in a cold start, and never more than the gate's in a warm one; and a load on the main thread
## (AppQuit.load_now, a shop item's model) waits for its turn and runs on a worker thread. And the app's end: what is
## waited for, low priority work of the engine's own too (AppQuit._last_step), and what still runs when the time is up ends
## with the process (a stand-in here; test_quit_busy has the real one).
## The rule itself (_rule): how many loads run at once, and that no model is loaded past the gate.
## After an import:
##   Godot --headless --path client --script res://tests/test_load_gate.gd

const DIR := "user://test_load_gate"
const RUNS := ResourceLoader.THREAD_LOAD_IN_PROGRESS
const IN := ResourceLoader.THREAD_LOAD_LOADED
const FAILED := ResourceLoader.THREAD_LOAD_FAILED


## A loader for ".spy" files that are not there: each load waits for a task of its own on the worker pool, as a model's
## mesh waits for its render pipelines (Godot then starts the next load), and notes its thread and how many run at once.
class Spy extends ResourceFormatLoader:
	var order := PackedStringArray()   ## the loads, by name, as they began
	var threads := {}                  ## name -> the thread that loaded it
	var most := 0                      ## the most at once
	var split := PackedStringArray()   ## the loads, by name, that may give their parts to other threads
	var lightmap: RID                  ## asked about by "half.spy", as a baked light's file asks the renderer
	var _runs := 0
	var _lock := Mutex.new()

	func _get_recognized_extensions() -> PackedStringArray:
		return PackedStringArray(["spy"])

	func _handles_type(_type: StringName) -> bool:
		return true

	func _get_resource_type(path: String) -> String:
		return "Resource" if path.get_extension() == "spy" else ""

	func _load(path: String, _original: String, sub_threads: bool, _cache: int) -> Variant:
		_lock.lock()
		_runs += 1
		if sub_threads:
			split.append(path.get_file().get_basename())
		most = maxi(most, _runs)
		order.append(path.get_file().get_basename())
		threads[path.get_file().get_basename()] = OS.get_thread_caller_id()
		_lock.unlock()
		WorkerThreadPool.wait_for_task_completion(WorkerThreadPool.add_task(OS.delay_msec.bind(20), true))
		var out := Resource.new()
		if path.get_file() == "half.spy":
			out.take_over_path(path)   # in the cache before it is whole, as Godot's own loaders do it
			RenderingServer.lightmap_get_probe_capture_points(lightmap)   # waits until the main thread empties its list
		_lock.lock()
		_runs -= 1
		_lock.unlock()
		return out


## Low priority tasks of 25 ms that AppQuit.busy() does not know, as the render pipelines that Godot builds itself. Each
## counts as it begins: how many may run at once is the pool's matter, and differs from one computer to the next.
class Low extends RefCounted:
	const N := 40
	var begun := 0
	var gate := Semaphore.new()   ## none goes on before open()
	var _ids: Array[int] = []
	var _lock := Mutex.new()

	func _init() -> void:
		for i in N:
			_ids.append(WorkerThreadPool.add_task(_run))

	func _run() -> void:
		_lock.lock()
		begun += 1
		_lock.unlock()
		gate.wait()
		OS.delay_msec(25)

	func open() -> void:
		gate.post(N)

	func wait() -> void:
		for id in _ids:
			WorkerThreadPool.wait_for_task_completion(id)


var checks := 0
var failed := 0
var _state := {}                    ## path -> the stand-in's ResourceLoader.ThreadLoadStatus (LOADED when not here)
var _starts := PackedStringArray()  ## the queue's loads, by name, as they started (AppQuit.say)


func _initialize() -> void:
	create_timer(60.0).timeout.connect(func() -> void:
		printerr("load_gate: timed out")
		quit(1))
	_run()


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok: ", what)


func _run() -> void:
	await process_frame
	DirAccess.make_dir_recursive_absolute(DIR)
	var real := AppQuit.status_of
	check(int(real.call(DIR.path_join("never.tres"))) == ResourceLoader.THREAD_LOAD_INVALID_RESOURCE,
		"the real status (ResourceLoader's): a path never asked for is no load")
	var spy := Spy.new()
	ResourceLoader.add_resource_format_loader(spy)
	check(AppQuit.load_now("res://plain.spy") != null and spy.threads["plain"] == OS.get_main_thread_id(),
		"a run that draws nothing: load_now loads on the main thread, as load() does")
	AppQuit.workers = true   # from here on as in an app that draws
	AppQuit.status_of = func(path: String) -> int:
		var how := int(_state.get(path, IN))
		if how >= 0:
			return how
		_state[path] = how + 1   # it runs for so many looks at it more
		return RUNS if how < -1 else IN
	AppQuit.say = func(line: String) -> void:
		var words := line.split(" ")
		if words.size() > 2 and words[2].begins_with("starts"):
			_starts.append(words[1].get_basename())
	_rule()
	await _warm()
	await _gate()
	await _order()
	await _twice_and_failed()
	await _pipelines()
	await _left()
	await _early_and_quit()
	await _time_is_up()
	AppQuit.status_of = real
	AppQuit.say = Callable()
	await _for_real(spy)
	_last_step()
	await _quits()
	ResourceLoader.remove_resource_format_loader(spy)
	for f in DirAccess.get_files_at(DIR):
		DirAccess.remove_absolute(DIR.path_join(f))
	DirAccess.remove_absolute(DIR)
	print("test_load_gate: %d checks, %d failed" % [checks, failed])
	quit(1 if failed > 0 else 0)


## How many loads may run at once, by the size of the worker pool, at every start and on every system (decision 98); and
## nothing in the app loads a model past the gate: on the main thread (AppQuit.load_now gives it to a worker), or with a
## threaded request of its own.
func _rule() -> void:
	const POOL := "threading/worker_pool/max_threads"
	var own: int = ProjectSettings.get_setting(POOL)
	check((own < 0 and AppQuit.pool_threads() == OS.get_processor_count()) or FileAccess.file_exists("res://override.cfg"),
		"the pool has a thread for each processor (%d, %d)" % [own, AppQuit.pool_threads()])
	for n: int in [1, 2, 3, 4, 5, 8, 18]:
		ProjectSettings.set_setting(POOL, n)
		check(AppQuit.slots() == clampi(n / 2, 1, AppQuit.MOST) and AppQuit.pool_threads() == n,
			"a pool of %d: at most half of its threads load, not %d" % [n, AppQuit.slots()])
	ProjectSettings.set_setting(POOL, own)
	var scene := Node.new()
	AppQuit.hold_cold(scene)
	check(AppQuit.slots() == 1, "while a cold scene loads: one")
	AppQuit.leave(scene)
	scene.free()
	var past := PackedStringArray()
	var plain := RegEx.create_from_string("(?<![\\w.])load\\(|ResourceLoader\\.load\\(")
	var dirs := ["res://app"]
	while not dirs.is_empty():
		var dir: String = dirs.pop_back()
		for d in DirAccess.get_directories_at(dir):
			dirs.append(dir.path_join(d))
		for f in DirAccess.get_files_at(dir):
			if f.get_extension() != "gd" or f == "app_quit.gd":
				continue
			var n := 0
			for line in FileAccess.get_file_as_string(dir.path_join(f)).split("\n"):
				n += 1
				var code := line.get_slice("#", 0)
				if "load_threaded_" in code or (plain.search(code) != null and ("PackedScene" in code or ".instantiate(" in code)):
					past.append("%s:%d" % [f, n])
	# the office's own three: without a window (_take), a look at what is loaded (_take_peek), a floor that came broken
	# (_instance_floors); the model of someone who is in the office already (TryStage); and a world's own scene, its
	# scripts and empty places, which no worker ever loads (WorldTheme, two)
	var by_file := {}
	for at in past:
		by_file[at.get_slice(":", 0)] = int(by_file.get(at.get_slice(":", 0), 0)) + 1
	check(by_file == {"office.gd": 3, "try_stage.gd": 1, "world_theme.gd": 2}, "every model goes through AppQuit: %s" % ", ".join(past))


## A small resource to load, by name.
func _res(name: String) -> String:
	var path := DIR.path_join(name + ".tres")
	if not FileAccess.file_exists(path):
		ResourceSaver.save(Resource.new(), path)
	return path


func _frames(n: int) -> void:
	for i in n:
		await process_frame


## These loads run from their start until the test ends them (_ends).
func _hold(names: Array) -> void:
	for n: String in names:
		_state[_res(n)] = RUNS


## The load that runs ends (IN, or FAILED), and the queue gets the frames it needs to start the next one.
func _ends(name: String, how := IN) -> void:
	_state[_res(name)] = how
	await _frames(3)


## Nothing cold: as many loads run as may, and the next one starts when one is in, in the order they were asked for and
## the late ones last. Builds of render pipelines count as loads do.
func _warm() -> void:
	AppQuit.at_once = 2
	AppQuit.most = 0
	_starts.clear()
	var all := ["floor", "pet", "ada", "bo", "cy"]
	_hold(all)
	for n: String in all:
		AppQuit.request_load(_res(n), "", false, null, n == "pet")
	check(_starts.is_empty() and not AppQuit.cold_loading(), "nothing starts in the frame that asks; nothing is cold")
	AppQuit.request_load(_res("bo"))
	check(AppQuit._queue.size() == 5, "a path that waits, asked for again, waits once (%d)" % AppQuit._queue.size())
	await _frames(3)
	check(_starts == PackedStringArray(["floor", "ada"]), "two start, the late one not first: %s" % [_starts])
	await _ends("floor")
	check(_starts == PackedStringArray(["floor", "ada", "bo"]), "one is in: the next starts: %s" % [_starts])
	var gate := Semaphore.new()
	var build := AppQuit.run_task(gate.wait, AppQuit.BUILDS, true)
	await _ends("ada")
	check(_starts.size() == 3, "pipelines are built on a thread: no other load starts: %s" % [_starts])
	gate.post()
	while not AppQuit.task_done(build):
		await process_frame
	await _frames(3)
	check(_starts == PackedStringArray(["floor", "ada", "bo", "cy"]), "then the next does: %s" % [_starts])
	_state[_res("bo")] = IN
	_state[_res("cy")] = -5   # it runs for five more looks at it
	_state[_res("pet")] = IN
	check(AppQuit.take_load(_res("pet")) != null and AppQuit._queue.is_empty(), "taken while it waits: it starts and is loaded")
	check(AppQuit.most == 2, "never more than two at once: %d" % AppQuit.most)
	await _ends("cy")
	for n: String in ["floor", "ada", "bo", "bo", "cy"]:
		check(AppQuit.take_load(_res(n)) != null, "%s is loaded" % n)
	await _frames(3)
	check(not process_frame.is_connected(AppQuit._next_load), "an empty queue asks for no frames")
	# the old way, to measure: past the gate
	_hold(["old_1", "old_2", "old_3"])
	for n: String in ["old_1", "old_2", "old_3"]:
		AppQuit.request_load(_res(n), "", false, null, false, true)
	check(AppQuit._loads.size() == 3 and AppQuit._queue.is_empty(), "--spread-loads=on: all start at once, as they did")
	for n: String in ["old_1", "old_2", "old_3"]:
		_state[_res(n)] = IN
		AppQuit.take_load(_res(n))


## A warm office left while it loads, then a world's first start.
func _gate() -> void:
	var office_floor := _res("office_floor")
	var office_person := _res("office_person")
	var world_floor := _res("world_floor")
	var world_person := _res("world_person")
	var office_pet := _res("office_pet")
	var office_again := _res("office_again")
	var world := Node.new()   # a sport world's first start (cold)

	# a warm office loads, and two of its loads still run after it is gone
	_hold(["office_floor", "office_pet", "world_floor"])
	AppQuit.request_load(office_floor)
	AppQuit.request_load(office_pet)
	await _frames(2)
	check(AppQuit._loads.has(office_floor) and AppQuit._loads.has(office_pet), "nothing cold: a warm scene's loads run together")

	# the world starts cold: every load goes one at a time from here on, and its first waits for the office's two
	AppQuit.hold_cold(world)
	AppQuit.request_load(world_floor, "", true, world)
	await _frames(5)
	check(not AppQuit._loads.has(world_floor) and AppQuit.loading(world_floor), "a cold scene's load waits for those that run")
	await _ends("office_floor")
	check(not AppQuit._loads.has(world_floor), "for all of them")
	await _ends("office_pet")
	check(AppQuit._loads.has(world_floor) and bool(AppQuit._loads[world_floor]["cold"]), "then it starts, marked cold")
	AppQuit.request_load(office_person)
	await _frames(5)
	check(not AppQuit._loads.has(office_person) and AppQuit.loading(office_person),
		"while a cold scene loads, any other load waits for its turn")
	AppQuit.leave(world)
	AppQuit.request_load(world_person)
	await _frames(5)
	check(AppQuit.cold_loading() and not AppQuit._loads.has(world_person),
		"the cold scene gone, its load still running: a new load waits")
	AppQuit.request_load(world_floor)
	check(bool(AppQuit._loads[world_floor]["cold"]) and AppQuit.cold_loading(),
		"a warm scene that asks for the cold load's path joins that load: it stays cold")
	_hold(["office_person", "world_person"])
	await _ends("world_floor")
	check(AppQuit._loads.has(office_person) and AppQuit._loads.has(world_person),
		"once the cold load is done and nothing cold waits, the loads that waited start together")
	check(not AppQuit.cold_loading(), "and nothing is cold")
	await _ends("office_person")
	await _ends("world_person")
	AppQuit.request_load(office_again)
	await _frames(4)
	check(AppQuit._loads.has(office_again), "and so does a new one")
	check(not process_frame.is_connected(AppQuit._next_load), "an empty queue asks for no frames")
	for path: String in [office_floor, office_person, office_pet, world_floor, world_person, office_again]:
		check(AppQuit.take_load(path) != null, "the load itself worked: %s" % path.get_file())
	check(AppQuit.take_load(world_floor) != null, "the second ask for the same path has it too")
	world.free()


## An office's first start: the floors, then the people in roster order, then the pets (asked for next to their people).
func _order() -> void:
	var office := Node.new()
	AppQuit.hold_cold(office)
	_starts.clear()
	var all := ["floor_ground", "floor_up", "ada", "ada_pet", "bo", "cy", "cy_pet"]
	_hold(all)
	AppQuit.request_load(_res("floor_ground"), "", true, office)
	AppQuit.request_load(_res("floor_up"), "", true, office)
	check(_starts.is_empty(), "nothing starts in the frame that asks")
	await _frames(6)
	check(_starts == PackedStringArray(["floor_ground"]), "one load runs; the other floor waits: %s" % [_starts])
	await _ends("floor_ground")
	for n: String in ["ada", "ada_pet", "bo", "cy", "cy_pet"]:
		AppQuit.request_load(_res(n), "", true, office, n.ends_with("_pet"))
	var most := 0
	for n: String in ["floor_up", "ada", "bo", "cy", "ada_pet", "cy_pet"]:
		await _frames(4)
		var runs := all.filter(func(x: String) -> bool: return AppQuit._loads.has(_res(x)) and int(_state[_res(x)]) == RUNS)
		most = maxi(most, runs.size())
		check(runs == [n], "%s runs alone: %s" % [n, runs])
		check(AppQuit.cold_loading(), "the queue is not done (%s runs)" % n)
		await _ends(n)
	check(_starts == PackedStringArray(["floor_ground", "floor_up", "ada", "bo", "cy", "ada_pet", "cy_pet"]),
		"the floors, then the people in roster order, then the pets: %s" % [_starts])
	check(most == 1, "never two at once: %d" % most)
	AppQuit.release_cold(office)
	for n: String in all:
		check(AppQuit.take_load(_res(n)) != null, "%s is loaded" % n)
	office.free()


## A path asked for again loads once and is taken once for each ask, also when one scene asks several times (a club's
## people share one model); a load that fails, or a file that is not there, does not stop the queue, and nobody waits for
## it.
func _twice_and_failed() -> void:
	var scene := Node.new()
	var other := Node.new()
	AppQuit.hold_cold(scene)
	_starts.clear()
	_hold(["twin", "broken", "last"])
	AppQuit.request_load(_res("twin"), "", true, scene)
	AppQuit.request_load(_res("broken"), "", true, scene, true)
	AppQuit.request_load(_res("twin"), "", true, other)
	AppQuit.request_load(_res("twin"), "", true, scene)
	var gone := DIR.path_join("gone.tres")   # no such file
	AppQuit.request_load(_res("broken"), "", true, scene)   # asked for late and not late: not late
	AppQuit.request_load(gone, "", true, scene)
	AppQuit.request_load(_res("last"), "", true, scene)
	check(AppQuit._queue.size() == 4, "a path asked for again waits once: %d wait" % AppQuit._queue.size())
	await _frames(3)
	await _ends("twin")
	check(_starts == PackedStringArray(["twin", "broken"]), "it loads once, then the next: %s" % [_starts])
	_state[gone] = FAILED
	await _ends("broken", FAILED)
	check(not AppQuit.loading(_res("broken")), "a load that failed: nobody waits for it")
	await _frames(4)
	check(_starts == PackedStringArray(["twin", "broken", "gone", "last"]) and not AppQuit.loading(gone),
		"after a load that failed and a file that is not there, the next one starts: %s" % [_starts])
	var done := [false]
	(func() -> void:
		await AppQuit.wait_queue(self)
		done[0] = true).call()
	await _frames(3)
	check(not done[0], "wait_queue waits while the last one runs")
	await _ends("last")
	check(done[0], "and goes on once the queue is empty")
	for i in 3:
		check(AppQuit.take_load(_res("twin")) != null, "each ask gets it: take %d of 3 (one scene asked twice)" % (i + 1))
	AppQuit.release_cold(scene)
	for n: String in ["broken", "broken", "last"]:
		AppQuit.take_load(_res(n))
	AppQuit._loads.erase(gone)
	_state.erase(gone)
	scene.free()
	other.free()


## No load starts while render pipelines are built, and whoever waited for a load has a frame before the next one starts:
## the person is on screen, or their pipelines' build has begun.
func _pipelines() -> void:
	var scene := Node.new()
	AppQuit.hold_cold(scene)
	_starts.clear()
	_hold(["first", "second"])
	AppQuit.request_load(_res("first"), "", true, scene)
	AppQuit.request_load(_res("second"), "", true, scene)
	var gate := Semaphore.new()
	var task := [-1]
	var seen := [PackedStringArray()]
	(func() -> void:   # as the office: waits for the person's model, then builds its pipelines
		while AppQuit.loading(_res("first")):
			await process_frame
		seen[0] = _starts.duplicate()
		task[0] = AppQuit.run_task(gate.wait, AppQuit.BUILDS, true)).call()
	await _frames(3)
	await _ends("first")
	check(seen[0] == PackedStringArray(["first"]) and task[0] >= 0, "who waited has its turn before the next load starts")
	await _frames(5)
	check(_starts == PackedStringArray(["first"]), "no load starts while pipelines are built: %s" % [_starts])
	gate.post()
	while not AppQuit.task_done(task[0]):
		await process_frame
	await _frames(3)
	check(_starts == PackedStringArray(["first", "second"]), "then the next one starts: %s" % [_starts])
	await _ends("second")
	task[0] = AppQuit.run_task(OS.delay_msec.bind(200), AppQuit.BUILDS, true)
	AppQuit.request_load(_res("item"))   # an item tried on during a first start
	check(AppQuit.take_load(_res("item")) != null and WorkerThreadPool.is_task_completed(task[0]),
		"a load that the main thread waits for comes after the pipelines too")
	AppQuit.task_done(task[0])
	AppQuit.release_cold(scene)
	AppQuit.take_load(_res("first"))
	AppQuit.take_load(_res("second"))
	scene.free()


## A scene left while it loads takes its waiting loads with it, but not what another scene waits for too; the next
## scene's loads come after the one that still runs.
func _left() -> void:
	var office := Node.new()
	var world := Node.new()
	AppQuit.hold_cold(office)
	_starts.clear()
	_hold(["o_floor", "o_ada", "shared", "w_floor"])
	for n: String in ["o_floor", "o_ada", "shared"]:
		AppQuit.request_load(_res(n), "", true, office)
	AppQuit.request_load(_res("shared"), "", true, world)
	await _frames(3)
	AppQuit.leave(office)
	check(AppQuit._waiting(_res("o_ada")).is_empty(), "the scene left: its waiting load is out of the queue")
	check(not AppQuit._waiting(_res("shared")).is_empty(), "what another scene asked for too is not")
	AppQuit.hold_cold(world)
	AppQuit.request_load(_res("w_floor"), "", true, world)
	await _frames(4)
	check(_starts == PackedStringArray(["o_floor"]), "its load that runs goes on, and the new scene's wait: %s" % [_starts])
	await _ends("o_floor")
	await _ends("shared")
	await _ends("w_floor")
	check(_starts == PackedStringArray(["o_floor", "shared", "w_floor"]), "then theirs: %s" % [_starts])
	AppQuit.leave(world)
	check(not AppQuit.cold_loading(), "nothing left")
	for n: String in ["o_floor", "shared", "w_floor"]:
		check(AppQuit.take_load(_res(n)) != null, "%s is loaded" % n)
	office.free()
	world.free()


## A load taken before its turn starts as soon as a load may; an app that quits starts no more of them and waits only for
## the one that runs.
func _early_and_quit() -> void:
	var scene := Node.new()
	AppQuit.hold_cold(scene)
	_starts.clear()
	_hold(["before", "runs", "never"])
	for n: String in ["before", "early", "runs", "never"]:
		AppQuit.request_load(_res(n), "", true, scene)
	await _frames(3)
	_state[_res("before")] = -9   # it runs for nine more looks at it
	check(AppQuit.take_load(_res("early")) != null and int(_state[_res("before")]) == 0 and not AppQuit.loading(_res("early")),
		"taken before its turn: loaded once the load that runs is in (%d)" % int(_state[_res("before")]))
	_state[_res("before")] = IN
	await _frames(3)
	AppQuit.quitting = true
	check(AppQuit.busy() == PackedStringArray([_res("runs")]), "quitting waits for the load that runs: %s" % [AppQuit.busy()])
	await _ends("runs")
	await _frames(3)
	check(AppQuit.busy().is_empty() and _starts == PackedStringArray(["before", "runs"]), "and starts no other: %s" % [_starts])
	AppQuit.quitting = false
	AppQuit.leave(scene)
	await _frames(3)
	check(not AppQuit.cold_loading(), "the queue is empty")
	AppQuit.take_load(_res("before"))
	AppQuit.take_load(_res("runs"))
	scene.free()


## With Godot's own loader and worker pool (Spy).
func _for_real(spy: Spy) -> void:
	# asked for together, one thread each, as a cold start did before the queue: while one waits, Godot starts the next
	for round in 5:   # (a very busy machine may finish one before it starts the next: a few tries)
		var all: Array[String] = []
		for i in 6:
			all.append("res://together_%d_%d.spy" % [round, i])
			ResourceLoader.load_threaded_request(all[i], "", false)
		for path in all:
			ResourceLoader.load_threaded_get(path)
		if spy.most > 1:
			break
	check(spy.most > 1, "asked for together, one thread each: Godot runs several at once (%d)" % spy.most)

	var scene := Node.new()
	AppQuit.hold_cold(scene)
	spy.most = 0
	spy.order.clear()
	var names := PackedStringArray()
	for i in 6:
		names.append("queued_%d" % i)
		AppQuit.request_load("res://queued_%d.spy" % i, "", true, scene)
	await _frames(2)
	check(AppQuit.load_now("res://item.spy") != null and spy.threads["item"] != OS.get_main_thread_id(),
		"a load on the main thread in a cold run: a worker thread loads it")
	check(spy.order == PackedStringArray(["queued_0", "item"]), "after the load that ran, before the rest: %s" % [spy.order])
	await AppQuit.wait_queue(self)
	names.insert(1, "item")
	check(spy.most == 1 and spy.order == names, "through the queue, one at a time, in their order: %d at once, %s" % [
		spy.most, spy.order])
	var got := 0
	for i in 6:
		got += int(not AppQuit.loading("res://queued_%d.spy" % i) and AppQuit.take_load("res://queued_%d.spy" % i) != null)
	check(got == 6, "and all of them come in: %d" % got)
	AppQuit.leave(scene)
	scene.free()

	# a warm start: never more at once than the gate lets in, and a load on the main thread has its turn too
	AppQuit.at_once = 2
	spy.most = 0
	for i in 6:
		AppQuit.request_load("res://warm_%d.spy" % i)
	await _frames(2)
	var later := [false]
	(func() -> void: later[0] = true).call_deferred()
	check(AppQuit.load_now("res://player.spy") != null and spy.threads["player"] != OS.get_main_thread_id(),
		"a load on the main thread in a warm run: a worker thread loads it too")
	check(not later[0], "and no call that waits for the end of the frame runs in the middle of whoever asked")
	await _frames(1)
	check(later[0], "but at the end of the frame")
	await AppQuit.wait_queue(self)
	got = 0
	for i in 6:
		got += int(AppQuit.take_load("res://warm_%d.spy" % i) != null)
	check(got == 6 and spy.most <= 2, "a warm start: %d of 6 came in, %d at once at most" % [got, spy.most])

	# a load on the main thread for what a worker loads already: in the cache, not whole yet, and the worker waits for the
	# main thread (with a plain load() both wait for ever, whatever the pool's size)
	spy.lightmap = RenderingServer.lightmap_create()
	AppQuit._start("res://half.spy", "", false, false)
	while not ResourceLoader.has_cached("res://half.spy"):
		OS.delay_msec(1)
	OS.delay_msec(20)
	# (no look at its status here: that alone would empty the renderer's list, and the load would go on)
	check(AppQuit.load_now("res://half.spy") != null, "a load on the main thread joins the one that runs")
	check(AppQuit.take_load("res://half.spy") != null, "and whoever asked first has it too")
	RenderingServer.free_rid(spy.lightmap)

	check(spy.split.is_empty(), "no load gives its parts to other threads: %s" % [spy.split])
	AppQuit.request_load("res://spread.spy", "", false, null, false, true)
	check(AppQuit.take_load("res://spread.spy") != null and spy.split == PackedStringArray(["spread"]),
		"but with --spread-loads=on, as it was: %s" % [spy.split])


## What still runs when quit()'s time is up ends with the process, never with Godot's own end: a task, a load. A sign-in
## that is being kept is waited for past that time.
func _time_is_up() -> void:
	var ends := []
	var real := AppQuit.end_process
	var before := AppQuit.wait_ms
	AppQuit.end_process = func() -> Error:
		ends.append(AppQuit.busy())
		return OK
	AppQuit.wait_ms = 300

	var t0 := Time.get_ticks_msec()
	var gate := Semaphore.new()
	var kept := [0]
	AppQuit.run_task(gate.wait, "endless")
	AppQuit.run_task(func() -> void:
		OS.delay_msec(900)
		kept[0] = Time.get_ticks_msec(), AppQuit.KEEPS, true)
	await AppQuit.quit(self)
	check(ends == [PackedStringArray(["endless"])], "a task that never ends: the process ends with it: %s" % [ends])
	check(int(kept[0]) >= t0 + 900, "once the sign-in is kept, past quit()'s time")
	gate.post()
	while not AppQuit.busy().is_empty():
		await process_frame

	ends.clear()
	AppQuit.quitting = false
	_hold(["endless"])
	AppQuit.request_load(_res("endless"))
	while AppQuit.busy().is_empty():   # its turn in the queue comes: once the app quits, it would never start
		await process_frame
	await AppQuit.quit(self)
	check(ends == [PackedStringArray([_res("endless")])], "a load that never ends: the process ends with it: %s" % [ends])
	await _ends("endless")
	AppQuit.take_load(_res("endless"))
	AppQuit.end_process = real
	AppQuit.wait_ms = before
	AppQuit.quitting = false


## The app's last step, once every node has left the tree (test_quit_busy goes there): low priority work that waits for a
## thread goes first, whoever asked for it, and what the app itself began in its last frame. Once the time is up, the
## process ends with it.
func _last_step() -> void:
	var ends := []
	var real := AppQuit.end_process
	var before := AppQuit.wait_ms
	AppQuit.end_process = func() -> Error:
		ends.append(AppQuit.busy())
		return OK
	AppQuit.wait_ms = 300
	var low := Low.new()
	AppQuit._last_step()
	check(ends == [PackedStringArray(["Godot's own work"])] and low.begun < Low.N,
		"low priority work that waits past the time: the process ends with it: %s (%d of %d have begun)" % [ends, low.begun, Low.N])
	low.open()
	AppQuit.wait_ms = 30000
	AppQuit._last_step()
	check(ends.size() == 1 and low.begun == Low.N, "the app ends only once none waits (%d of %d have begun)" % [low.begun, Low.N])
	low.wait()
	AppQuit.wait_ms = 300
	var kept := [false]
	AppQuit.run_task(func() -> void:
		OS.delay_msec(1500)
		kept[0] = true, AppQuit.KEEPS, true)
	AppQuit._last_step()
	check(kept[0] and ends.size() == 1 and AppQuit.busy().is_empty(), "a sign-in that came in the last frame is kept, past that time")
	var lightmap := RenderingServer.lightmap_create()
	AppQuit.run_task(RenderingServer.lightmap_get_probe_capture_points.bind(lightmap), "asks the renderer")
	AppQuit._last_step()
	check(ends.size() == 1, "work that asks the renderer for something has its answer meanwhile: %s" % [ends])
	RenderingServer.free_rid(lightmap)
	AppQuit.end_process = real
	AppQuit.wait_ms = before


## The app's own way out, the last thing here: it ends the engine in this frame. The app's frames go on while it waits for
## a load, and its next load may come in one of them (the office's people, some frames after its floors): none runs as
## the engine ends.
func _quits() -> void:
	AppQuit.request_load("res://last.spy")
	while AppQuit.busy().is_empty():
		await process_frame
	var next := func() -> void:
		await process_frame
		AppQuit.request_load("res://next.spy")
	next.call()
	await AppQuit.quit(self)
	check(AppQuit.busy().is_empty(), "quitting ends the engine only once nothing loads: %s" % [AppQuit.busy()])
	AppQuit.take_load("res://last.spy")
	AppQuit.take_load("res://next.spy")
