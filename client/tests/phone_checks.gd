extends RefCounted
## The app's Android plugin on a phone (on_device.gd runs them): it is there, it answers the app (its version, the
## package name, the link the app was opened with: none from the launcher), and Health Connect answers what it is
## and what the app may read; nothing is read without the permission. Then the app asks with Health Connect's own
## permission screen, as the consent screen does: run_android.sh taps "Allow all" and Allow on it (UI Automator
## through adb). With HEALTH=granted the app was allowed beforehand (as in Health Connect itself), and the ask answers
## at once without a screen. Either way the app may read now, and the last 7 days are read. Elsewhere: skipped.
## A first start also leaves a file of render pipelines as Godot 4.7.2 sometimes does, longer than its head says: at a
## warm second start (run_warm) the plugin has cut it, before the app's first script ran (PipelineCache.kt).

const EXERCISE := "android.permission.health.READ_EXERCISE"
const LONG_FILE := "user://vulkan/pipelines.on_device_checks.cache"
const LONG_FILE_DATA := 100   ## the bytes of data its head names; it has twice as many

var checks := 0
var failed := 0


func _ok(cond: bool, what: String) -> void:
	checks += 1
	if not cond:
		failed += 1
		printerr("FAIL phone: " + what)


func run() -> void:
	if OS.get_name() != "Android":
		print("phone: not Android: skipped")
		return
	var kit := PhoneKit.kit()
	_ok(kit.has_plugin(), "the app's Android plugin is in the build")
	if not kit.has_plugin():
		return
	leave_long_file()
	_ok(int(kit.native.call("version")) == PhoneKit.VERSION, "the plugin's version is the app's")
	_ok(kit.package_name().begins_with("dev.agentontheboard.client"), "the package name (%s)" % kit.package_name())
	_ok(kit.sign_in_return() == kit.package_name() + ":/oauth/callback", "the sign-in's return address")
	_ok(kit.take_link().is_empty(), "started from the launcher: no link")
	var st := await kit.health_status()
	_ok(bool(st.get("ok", false)) and String(st.get("status", "")) in ["available", "update", "unavailable"],
		"Health Connect answers what it is (%s)" % JSON.stringify(st))
	_ok(EXERCISE in (st.get("wanted", []) as Array), "the app asks only to read")
	print("phone: Health Connect %s, %d permissions granted" % [st.get("status", "?"), (st.get("granted", []) as Array).size()])
	if st.get("status") != "available":
		return
	var before := EXERCISE in (st.get("granted", []) as Array)
	if not before:
		var none := await kit.health_read(7, "Europe/Lisbon")
		_ok(none.get("error") == "not_allowed", "nothing is read without the permission")
	# Health Connect's permission screen (Android 14 and later: Android's own permission request). run_android.sh
	# watches for these two lines and taps Allow on the screen between them.
	print("phone: asking Health Connect")
	var asked := await kit.health_ask()
	print("phone: Health Connect answered")
	var now: Array = asked.get("granted", []) if typeof(asked.get("granted")) == TYPE_ARRAY else []
	_ok(bool(asked.get("ok", false)) and EXERCISE in now, "%s, and the app may read now (%s)" % [
		"allowed beforehand: the ask answers at once" if before else "Health Connect's permission screen opens and allows it",
		JSON.stringify(asked).left(300)])
	if EXERCISE in now:
		# the last 7 days, read from Health Connect itself
		var r := await kit.health_read(7, "Europe/Lisbon")
		var days: Array = r.get("days", []) if typeof(r.get("days")) == TYPE_ARRAY else []
		_ok(bool(r.get("ok", false)) and days.size() == 7, "the last 7 days are read (%s)" % JSON.stringify(r).left(300))
		_ok(r.get("zone") == "Europe/Lisbon", "in the world's time zone")
		var dates: Array = days.map(func(d: Variant) -> String: return String((d as Dictionary).get("date", "")) if d is Dictionary else "")
		var in_order := dates.duplicate()
		in_order.sort()
		var minutes := 0
		for d: Variant in days:
			minutes += int((d as Dictionary).get("active_minutes", 0)) if d is Dictionary else 0
		_ok(dates == in_order and not dates.has("") and minutes >= 0, "oldest first, each with its date")
		print("phone: read %d days from Health Connect, %d active minutes" % [days.size(), minutes])


## A warm second start: what the plugin did before this start's engine ran.
func run_warm() -> void:
	var long := FileAccess.open(LONG_FILE, FileAccess.READ)
	_ok(long != null and long.get_length() == 48 + LONG_FILE_DATA,
		"the pipeline file that was too long is cut to what its head names (%d bytes)" % (long.get_length() if long != null else -1))


## A file as the engine writes it (PipelineCacheHeader: 48 bytes), with more data than its head names.
static func leave_long_file() -> void:
	DirAccess.make_dir_recursive_absolute(LONG_FILE.get_base_dir())
	var f := FileAccess.open(LONG_FILE, FileAccess.WRITE)
	f.store_32(869)   # the engine's magic number
	f.store_32(LONG_FILE_DATA)
	var rest := PackedByteArray()
	rest.resize(40 + LONG_FILE_DATA * 2)
	f.store_buffer(rest)
	f.close()


## The engine's own files of finished render pipelines now, a line for each: its size, and the size its head names.
static func pipeline_files() -> PackedStringArray:
	var out := PackedStringArray()
	if not DirAccess.dir_exists_absolute(LONG_FILE.get_base_dir()):
		return out
	for name: String in DirAccess.get_files_at(LONG_FILE.get_base_dir()):
		var f := FileAccess.open(LONG_FILE.get_base_dir().path_join(name), FileAccess.READ)
		if name == LONG_FILE.get_file() or f == null or f.get_length() < 48:
			continue
		f.get_32()
		out.append("%s: %d bytes, %d by its head" % [name, f.get_length(), 48 + f.get_32()])
	return out
