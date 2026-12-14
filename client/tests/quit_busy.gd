extends SceneTree
## Not a test of its own: test_quit_busy starts it as a second Godot, with a folder of its own for the person's files. A
## load runs there that never ends, as one does that waits for the renderer at Godot's own end (AppQuit._end_process).
## The person changes a setting, the office gives a new sign-in whose keeping takes longer than quit() waits for a load,
## and the app quits in that frame; with "restart" after "--" to start again ("again": the copy that comes then). With
## "sign_out" the person signs out while that sign-in is still being written, and closes the app. With "late" no load
## runs, but low priority work comes in the app's last frame, after quit() has looked.


## Loads of ".endless" files (there are none) never end.
class Endless extends ResourceFormatLoader:
	func _get_recognized_extensions() -> PackedStringArray:
		return PackedStringArray(["endless"])

	func _handles_type(_type: StringName) -> bool:
		return true

	func _get_resource_type(path: String) -> String:
		return "Resource" if path.get_extension() == "endless" else ""

	func _load(_path: String, _original: String, _sub_threads: bool, _cache: int) -> Variant:
		while true:
			OS.delay_msec(10)
		return null


## A slow keychain: the sign-in is in the file some seconds after it was asked to keep it, and out of it some time after
## it was asked to forget it.
class SlowKeychain extends Keychain:
	var writes := false

	func available() -> bool:
		return true

	func erase(_account: String) -> void:
		OS.delay_msec(1500)
		FileAccess.open("user://erased.txt", FileAccess.WRITE).store_string(FileAccess.get_file_as_string("user://kept.txt"))
		DirAccess.remove_absolute("user://kept.txt")

	func save(account: String, secret: String) -> bool:
		writes = true
		OS.delay_msec(4000)
		var f := FileAccess.open("user://kept.txt", FileAccess.WRITE)
		f.store_string(account + " " + secret)
		f.close()
		return true


## Low priority work, more than the pool runs at once, that comes as the app's nodes go: after quit() has looked, as the
## render pipelines do that the app's last frame asks for. It says how much of that work has begun after the app's last
## step (AppQuit._last_step): with some that waits, Godot's own end would wait for ever.
class Late extends Node:
	var _begun := 0
	var _ids: Array[int] = []
	var _lock := Mutex.new()

	func _exit_tree() -> void:
		for i in 40:
			_ids.append(WorkerThreadPool.add_task(_work))
		get_tree().root.tree_exited.connect(_after)   # (asked for later than AppQuit did, so it comes after that step)

	func _work() -> void:
		_lock.lock()
		_begun += 1
		_lock.unlock()
		OS.delay_msec(20)

	func _after() -> void:
		FileAccess.open("user://late.txt", FileAccess.WRITE).store_string("%d of %d" % [_begun, _ids.size()])
		for id in _ids:
			WorkerThreadPool.wait_for_task_completion(id)


func _initialize() -> void:
	_run()


func _run() -> void:
	await process_frame
	if not OS.get_user_data_dir().contains("test_quit_busy"):
		printerr("quit_busy: only test_quit_busy starts this, with a folder of its own for the files it writes")
		quit(2)
		return
	var args := OS.get_cmdline_user_args()
	if "again" in args:
		FileAccess.open("user://again.txt", FileAccess.WRITE).store_string("started again")
		quit()
		return
	AppQuit.wait_ms = 1000
	if "late" in args:
		AppQuit.wait_ms = 20000
		root.add_child(Late.new())
	else:
		ResourceLoader.add_resource_format_loader(Endless.new())
		AppQuit.request_load("res://never.endless")
		while AppQuit.busy().is_empty():
			await process_frame
	AppSettings._test = 0   # this run writes the settings as the app does
	AppSettings.set_value("sound", "volume", 0.25)
	var link := root.get_node("Link")
	link.set("base", "https://club.example")
	var keychain := SlowKeychain.new()
	link.set("keychain", keychain)
	link.call("_take_tokens", {"access_token": "a", "refresh_token": "new-sign-in"})
	if "sign_out" in args:
		while not keychain.writes:
			await process_frame
		link.call("sign_out")
	if "restart" in args:
		# as AppQuit.restart(), but the new copy has no window either (--headless is not among the arguments that Godot
		# tells, so restart() could not pass it on)
		OS.set_restart_on_exit(true, PackedStringArray(["--headless", "--path", ProjectSettings.globalize_path("res://"),
			"--script", "res://tests/quit_busy.gd", "--", "again"]))
	AppQuit.quit(self)
