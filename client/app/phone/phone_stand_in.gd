class_name PhoneStandIn
extends Object
## A stand-in for the app's Android plugin (AgentOfficeAndroid, client/native/android), for tests and pictures on a
## computer: the same methods and the same "answer" signal, with answers set beforehand. PhoneKit.use() puts it in
## the plugin's place. It answers a frame later, as the plugin answers from its own thread.

signal answer(id: String, json: String)

var package := "dev.agentontheboard.client"
var status := "available"
var granted: Array = []
var wanted: Array = ["android.permission.health.READ_EXERCISE", "android.permission.health.READ_DISTANCE",
	"android.permission.health.READ_HEART_RATE"]
var grant_on_ask: Array = wanted.duplicate()   ## what the permission screen grants
var intensity := true
var days: Array = []                            ## what healthRead answers (its days)
var photo_answer := {}                          ## what photo() answers ({} : cancelled)
var links: Array = []                           ## links takeLink() gives, one a call
var opened: Array = []                          ## pages openTab() opened
var calls: Array = []                           ## [method, args...] of every call
var silent := false                             ## answer nothing (a screen that never closes)
var ask_error := ""                             ## healthAsk fails with this code (no_screen: the screen did not open)
var read_error := ""                            ## healthRead fails with this code (failed: Health Connect did not answer)


func version() -> int:
	return PhoneKit.VERSION


func packageName() -> String:
	return package


func takeLink() -> String:
	calls.append(["takeLink"])
	return String(links.pop_front()) if not links.is_empty() else ""


func openTab(url: String) -> bool:
	calls.append(["openTab", url])
	opened.append(url)
	return true


func toBackground() -> bool:
	calls.append(["toBackground"])
	return true


func healthStatus(id: String) -> void:
	calls.append(["healthStatus"])
	_later(id, _status())


func healthAsk(id: String) -> void:
	calls.append(["healthAsk"])
	if not ask_error.is_empty():
		_later(id, {"ok": false, "error": ask_error})
		return
	for p: String in grant_on_ask:
		if not p in granted:
			granted.append(p)
	_later(id, _status())


func healthRead(id: String, n: int, zone: String) -> void:
	calls.append(["healthRead", n, zone])
	if not read_error.is_empty():
		_later(id, {"ok": false, "error": read_error})
		return
	if not "android.permission.health.READ_EXERCISE" in granted:
		_later(id, {"ok": false, "error": "not_allowed"})
		return
	_later(id, {"ok": true, "zone": zone, "days": days, "granted": granted, "intensity": intensity})


func healthStop(id: String) -> void:
	calls.append(["healthStop"])
	granted = []
	_later(id, {"ok": true})


func healthSettings() -> bool:
	calls.append(["healthSettings"])
	return true


func photo(id: String, source: String) -> void:
	calls.append(["photo", source])
	_later(id, photo_answer if not photo_answer.is_empty() else {"ok": false, "error": "cancelled"})


func photosClear() -> void:
	calls.append(["photosClear"])


## Called methods, by name.
func called(method: String) -> int:
	var n := 0
	for c: Array in calls:
		if c[0] == method:
			n += 1
	return n


func _status() -> Dictionary:
	return {"ok": true, "status": status, "granted": granted, "wanted": wanted, "intensity": intensity}


func _later(id: String, d: Dictionary) -> void:
	if silent:
		return
	var json := JSON.stringify(d)
	(Engine.get_main_loop() as SceneTree).process_frame.connect(func() -> void: answer.emit(id, json),
		CONNECT_ONE_SHOT)


## Days for pictures and tests: the last 7 days before `today` (YYYY-MM-DD), oldest first, with a padel match,
## runs, walks and a rest day.
static func sample_days(today: String) -> Array:
	var t := Time.get_unix_time_from_datetime_string(today + "T12:00:00")
	var plan := [
		[34, [{"kind": "running", "minutes": 34, "distance_m": 5231, "avg_hr": 148}]],
		[0, []],
		[62, [{"kind": "padel", "minutes": 55, "avg_hr": 131}, {"kind": "walking", "minutes": 12, "distance_m": 950}]],
		[21, [{"kind": "walking", "minutes": 21, "distance_m": 1840}]],
		[45, [{"kind": "biking", "minutes": 45, "distance_m": 14800, "avg_hr": 122}]],
		[18, []],
		[52, [{"kind": "soccer", "minutes": 48, "avg_hr": 139}]],
	]
	var out: Array = []
	for i in plan.size():
		out.append({"date": Time.get_date_string_from_unix_time(t - (plan.size() - 1 - i) * 86400),
			"active_minutes": plan[i][0], "sessions": plan[i][1]})
	return out
