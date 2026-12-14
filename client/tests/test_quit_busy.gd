extends SceneTree
## Closing the app while something runs that never ends (AppQuit): a second Godot (quit_busy.gd) has such a load, and
## quits. It must be gone soon after the time that quit() waits, where Godot's own end would wait for the load for ever;
## what the person made is on the disk then, the sign-in too, whose keeping takes longer than that time, and no sign-in
## when the person signed out meanwhile; and a restart still starts the app again. Low priority work that comes in the
## app's last frame has begun before Godot's own end, which would wait for ever otherwise. The second Godot keeps its
## files in a folder of this test. After an import:
##   Godot --headless --path client --script res://tests/test_quit_busy.gd      (TEST_VERBOSE=1 prints every check)

var _folder := "user://test_quit_busy_%d" % OS.get_process_id()   ## this run's own: another checkout's may run beside it
const LIMIT_MS := 60000   ## the second Godot is gone by then (it takes about 6 s), or it stands still

var checks := 0
var failed := 0


func _initialize() -> void:
	create_timer(200.0).timeout.connect(func() -> void:
		printerr("quit_busy: timed out")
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
	for way: String in ["quit", "sign_out", "restart", "late"]:
		await _close(way)
	_remove(_folder)
	print("test_quit_busy: %d checks, %d failed" % [checks, failed])
	quit(1 if failed > 0 else 0)


func _close(way: String) -> void:
	var home := ProjectSettings.globalize_path(_folder.path_join(way))
	_remove(home)
	DirAccess.make_dir_recursive_absolute(home)
	# where an app keeps the person's files on this system, for the second Godot only
	var key: String = {"Windows": "APPDATA", "macOS": "HOME"}.get(OS.get_name(), "XDG_DATA_HOME")
	var was := OS.get_environment(key)
	OS.set_environment(key, home)
	var files := OS.get_user_data_dir()
	var pid := -1
	if files.begins_with(home):
		pid = OS.create_process(OS.get_executable_path(), ["--headless", "--path", ProjectSettings.globalize_path("res://"),
			"--script", "res://tests/quit_busy.gd", "--", way])
	if was.is_empty():
		OS.unset_environment(key)
	else:
		OS.set_environment(key, was)
	check(pid > 0, "%s: a second Godot runs, its files in this test's folder (%s)" % [way, files])
	if pid <= 0:
		return
	var t0 := Time.get_ticks_msec()
	while OS.is_process_running(pid) and Time.get_ticks_msec() - t0 < LIMIT_MS:
		await create_timer(0.05).timeout
	var stands := OS.is_process_running(pid)
	check(not stands, "%s: the app is gone after %d ms" % [way, Time.get_ticks_msec() - t0])
	if stands:
		OS.kill(pid)
	var cf := ConfigFile.new()
	cf.load(files.path_join("settings.cfg"))
	check(float(cf.get_value("sound", "volume", 1.0)) == 0.25, "%s: the setting is on the disk" % way)
	var kept := _text(files.path_join("kept.txt"))
	var erased := _text(files.path_join("erased.txt"))
	var sign_in := "https://club.example new-sign-in"
	check([kept, erased] == (["", sign_in] if way == "sign_out" else [sign_in, ""]),
		"%s: so is the sign-in, or none after a sign-out (kept: %s; erased: %s)" % [way, kept, erased])
	var line := ""
	for f in DirAccess.get_files_at(files.path_join("logs")):   # a copy that starts puts the last one's log aside
		for l in _text(files.path_join("logs").path_join(f)).split("\n"):
			if l.contains("quit: still running"):
				line = l.strip_edges()
	check(line.is_empty() if way == "late" else line.ends_with(": res://never.endless"),
		"%s: the app's log says what still ran (%s)" % [way, line])
	if way == "late":
		check(_text(files.path_join("late.txt")) == "40 of 40", "late: that work has begun before Godot's own end (%s)"
			% _text(files.path_join("late.txt")))
	if way == "restart":
		while not FileAccess.file_exists(files.path_join("again.txt")) and Time.get_ticks_msec() - t0 < LIMIT_MS:
			await create_timer(0.05).timeout
		check(FileAccess.file_exists(files.path_join("again.txt")), "restart: and the app starts again")
		await create_timer(1.0).timeout   # that copy is on its way out: its folder goes next


func _text(path: String) -> String:
	return FileAccess.get_file_as_string(path) if FileAccess.file_exists(path) else ""


## Removes a folder of this test with all that is in it.
func _remove(dir: String) -> void:
	if not ProjectSettings.globalize_path(dir).begins_with(ProjectSettings.globalize_path(_folder)):
		return
	if not DirAccess.dir_exists_absolute(dir):
		return
	for f in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir.path_join(f))
	for d in DirAccess.get_directories_at(dir):
		_remove(dir.path_join(d))
	DirAccess.remove_absolute(dir)
