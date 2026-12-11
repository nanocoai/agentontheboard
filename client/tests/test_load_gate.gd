extends SceneTree
## Checks the app's load gate (AppQuit, decision 98) without a window. The worker pool is the app's, not a scene's: a
## scene left while it loads leaves its loads running. So while a cold scene loads (AppQuit.hold_cold) or a cold
## scene's load still runs, every new load takes one thread, whoever asks for it; and a cold scene first waits for
## loads that still spread (AppQuit.wait_spread). The case: a warm office left while it still loads, then a world's
## first start. The loads' state is a stand-in (AppQuit.status_of); the loads are small resources this test writes.
## After an import:
##   Godot --headless --path client --script res://tests/test_load_gate.gd

const DIR := "user://test_load_gate"

var checks := 0
var failed := 0
var _state := {}   ## path -> the stand-in's ResourceLoader.ThreadLoadStatus (LOADED when not here)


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
	var paths: Array[String] = []
	for n in ["office_floor", "office_person", "world_floor", "world_person", "office_again"]:
		var path := DIR.path_join(n + ".tres")
		ResourceSaver.save(Resource.new(), path)
		paths.append(path)
	var office_floor := paths[0]
	var office_person := paths[1]
	var world_floor := paths[2]
	var world_person := paths[3]
	var office_again := paths[4]
	var real := AppQuit.status_of
	check(int(real.call(DIR.path_join("never.tres"))) == ResourceLoader.THREAD_LOAD_INVALID_RESOURCE,
		"the real status (ResourceLoader's): a path never asked for is no load")
	AppQuit.status_of = func(path: String) -> int:
		return int(_state.get(path, ResourceLoader.THREAD_LOAD_LOADED))
	var world := Node.new()   # a sport world's first start (cold)

	# a warm office loads: its loads spread, and one still runs after the office is gone
	AppQuit.request_load(office_floor, "", true)
	check(bool(AppQuit._loads[office_floor]["spread"]), "nothing cold: a warm scene's load spreads")
	_state[office_floor] = ResourceLoader.THREAD_LOAD_IN_PROGRESS
	check(AppQuit.spread_loading() and not AppQuit.cold_loading(), "a load that spreads runs, nothing cold")

	# the world starts cold: it holds every load to one thread, and waits for the office's load
	AppQuit.hold_cold(world)
	var waited := [false]
	(func() -> void:
		await AppQuit.wait_spread(self)
		waited[0] = true).call()
	for i in 5:
		await process_frame
	check(not waited[0], "a cold scene waits while a load that spreads still runs")
	AppQuit.request_load(office_person, "", true)
	check(not bool(AppQuit._loads[office_person]["spread"]), "while a cold scene loads, any other load takes one thread")
	_state[office_floor] = ResourceLoader.THREAD_LOAD_LOADED
	for i in 3:
		await process_frame
	check(waited[0], "then the cold scene goes on, once that load is done")

	# the world's own loads take one thread; then the world is left while one still runs
	AppQuit.request_load(world_floor, "", false, true)
	check(not bool(AppQuit._loads[world_floor]["spread"]) and bool(AppQuit._loads[world_floor]["cold"]),
		"the cold scene's load: one thread, marked cold")
	_state[world_floor] = ResourceLoader.THREAD_LOAD_IN_PROGRESS
	AppQuit.release_cold(world)
	AppQuit.request_load(world_person, "", true)
	check(not bool(AppQuit._loads[world_person]["spread"]),
		"the cold scene gone, its load still running: a new load takes one thread")
	AppQuit.request_load(world_floor, "", true)
	check(bool(AppQuit._loads[world_floor]["cold"]) and AppQuit.cold_loading(),
		"a warm scene that asks for the cold load's path joins that load: it stays cold")
	_state[world_floor] = ResourceLoader.THREAD_LOAD_LOADED
	AppQuit.request_load(office_again, "", true)
	check(bool(AppQuit._loads[office_again]["spread"]), "once the cold load is done, loads spread again")
	check(not AppQuit.cold_loading() and not AppQuit.spread_loading(), "nothing runs now")

	AppQuit.status_of = real
	for path in paths:
		check(AppQuit.take_load(path) != null, "the load itself worked: %s" % path.get_file())
		DirAccess.remove_absolute(path)
	check(AppQuit.take_load(world_floor) != null, "the second ask for the same path has it too")
	DirAccess.remove_absolute(DIR)
	world.free()
	print("test_load_gate: %d checks, %d failed" % [checks, failed])
	quit(1 if failed > 0 else 0)
