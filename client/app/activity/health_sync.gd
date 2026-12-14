class_name HealthSync
extends Node
## Health Connect to the world: the phone's daily summaries of the last 7 days (PhoneKit.health_read) go to the
## world's activity API (ActivityApi, POST /v0/activity) with the person's own sign-in. Only while the app is open,
## never in the background: when the world opens, when the app comes back to the front (at most every 10 minutes),
## and when the person taps Sync now. Nothing is read before the person says yes (consent, kept per world), and they
## can stop (the app gives Health Connect's permissions back) or delete all of their activity in the world at any
## time. The app keeps no health data: the days it shows are read again each time.
##
## The HUD makes one while a world is open (start()); the activity panel finds it as HealthSync.current.

signal changed

const FILE := "user://activity.cfg"
const DAYS := 7
const AGAIN_S := 600.0          ## the app back in front syncs again only this long after the last sync
const EXERCISE := "android.permission.health.READ_EXERCISE"

static var current: HealthSync

var kit: PhoneKit
## (method, path, body) -> BoardApi.result: Link.request in the app, a stand-in in the tests.
var send: Callable
## (method, path, body, timeout_s) -> BoardApi.result: Link.board, for proof posts.
var send_board: Callable
var office := ""                ## the world's address: its settings' key
var file := FILE
var status := "none"            ## Health Connect: none (no plugin), unavailable, update, available
var granted := PackedStringArray()
var intensity := false          ## Health Connect gives active time (Android 14 and later)
var busy := ""                  ## what runs now: "", status, ask, sync, stop, delete
var days: Array = []            ## the phone's days as last read (oldest first)
var words := ""                 ## the last thing that happened, in plain words
var ok := true                  ## whether it went well
var synced_at := 0.0            ## unix time of the last sync that the world took
var summary := {}               ## the world's answer for this person (today, week, streak)


## The sync for the open world, under `parent` (the HUD).
static func start(parent: Node) -> HealthSync:
	var s := HealthSync.new()
	s.name = "HealthSync"
	parent.add_child(s)
	return s


func _init() -> void:
	kit = PhoneKit.kit()
	send = func(method: int, path: String, body: Variant) -> Dictionary: return await Link.request(method, path, body)
	send_board = func(method: int, path: String, body: Variant, timeout_s: float) -> Dictionary:
		return await Link.board(method, path, body, timeout_s)


func _enter_tree() -> void:
	current = self
	if office.is_empty():
		office = Link.base


func _exit_tree() -> void:
	if current == self:
		current = null


func _ready() -> void:
	var cf := _cfg()
	synced_at = float(cf.get_value(office, "synced_at", 0.0))
	words = String(cf.get_value(office, "words", ""))
	Feed.changed.connect(_on_feed)
	await opened()


## Whether this world counts activity, and this app can read Health Connect.
func usable() -> bool:
	return ActivityApi.counts(Feed.office()) and kit.has_plugin()


## The person's answer for this world: "yes" (send), "no" (stopped) or "" (not asked yet).
func consent() -> String:
	return String(_cfg().get_value(office, "consent", ""))


func allowed() -> bool:
	return EXERCISE in granted


## The world opened (or the app came back to the front): the status, then a sync when the person said yes.
func opened() -> void:
	if not usable() or office.is_empty():
		return
	await refresh_status()
	if consent() == "yes" and allowed() and Time.get_unix_time_from_system() - synced_at > AGAIN_S:
		await sync()


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_RESUMED and is_inside_tree():
		opened()


func _on_feed(sections: PackedStringArray) -> void:
	if "office" in sections and usable() and status == "none":
		opened()


## Asks Health Connect what the app may read.
func refresh_status() -> void:
	if not busy.is_empty():
		return
	busy = "status"
	var r := await kit.health_status()
	busy = ""
	_take_status(r)
	changed.emit()


## The person said yes on the consent screen: Health Connect's own permission screen, then the first sync. What
## Health Connect allows counts, also when its screen did not open: the person may have allowed the app in Health
## Connect itself.
func connect_health() -> void:
	if not busy.is_empty():
		return
	busy = "ask"
	changed.emit()
	var r := await kit.health_ask()
	var asked := r
	if not bool(r.get("ok", false)):
		r = await kit.health_status()
	busy = ""
	_take_status(r)
	if not allowed():
		_said(false, failed_words(asked) if not bool(asked.get("ok", false)) else
			"Health Connect did not allow reading your exercise, so nothing is sent. You can try again.")
		return
	_keep("consent", "yes")
	_said(true, "Connected.")
	await sync()


## Reads the last 7 days and sends them to the world.
func sync() -> void:
	if not busy.is_empty() or consent() != "yes" or not usable():
		return
	busy = "sync"
	changed.emit()
	var r := await kit.health_read(DAYS, String(Feed.office().get("timezone", "")))
	if not bool(r.get("ok", false)):
		busy = ""
		if r.get("error") == "not_allowed":
			granted = PackedStringArray()
		_said(false, failed_words(r))
		return
	days = r.get("days", []) if typeof(r.get("days")) == TYPE_ARRAY else []
	intensity = bool(r.get("intensity", intensity))
	var sent: Dictionary = await send.call(HTTPClient.METHOD_POST, ActivityApi.PATH, ActivityApi.body(days))
	busy = ""
	if bool(sent.get("ok", false)):
		synced_at = Time.get_unix_time_from_system()
		_keep("synced_at", synced_at)
		var data: Dictionary = sent.get("data", {})
		summary = data.get("summary", {}) if typeof(data.get("summary")) == TYPE_DICTIONARY else {}
	_said(bool(sent.get("ok", false)), ActivityApi.sent_words(sent))


## Stops sending to this world at once: the app reads and sends nothing more for it, and asks again before it does.
## It also gives Health Connect's permissions back, but Android takes them only when the app closes, and then for
## every world: the words say so, and the panel offers Health Connect's own page to take them now. What the world
## has stays until the person deletes it.
func stop() -> void:
	if not busy.is_empty():
		return
	busy = "stop"
	changed.emit()
	var r := await kit.health_stop()
	busy = ""
	_keep("consent", "no")
	granted = PackedStringArray()
	days = []
	var here := "Stopped: Agent Office reads and sends nothing more for this world."
	if not kit.has_plugin():
		_said(true, here)
	elif bool(r.get("ok", false)):
		_said(true, here + " Its Health Connect access ends when you close the app, for all your worlds. To end it now, open Health Connect.")
	else:
		_said(true, here + " Health Connect still lets the app read: open Health Connect to end that.")


## Deletes all of the person's activity in the world (every day and every proof photo), and stops sending.
func delete_all() -> void:
	if not busy.is_empty():
		return
	busy = "delete"
	changed.emit()
	var r: Dictionary = await send.call(HTTPClient.METHOD_DELETE, ActivityApi.PATH, null)
	busy = ""
	if not bool(r.get("ok", false)):
		_said(false, ActivityApi.delete_failed_words(r))
		return
	var d: Dictionary = (r["data"] as Dictionary).get("deleted", {}) if typeof((r["data"] as Dictionary).get("deleted")) == TYPE_DICTIONARY else {}
	var n := int(d.get("days", 0))
	var p := int(d.get("photos", 0))
	summary = {}
	synced_at = 0.0
	_keep("synced_at", 0.0)
	kit.photos_clear()
	if consent() == "yes":
		await stop()
	# what stays (spec/docs/privacy.md, item 8): the coins and XP, and the proof posts without the activity
	_said(true, "Deleted: %d day%s and %d photo%s. What stays: " % [n, "" if n == 1 else "s", p, "" if p == 1 else "s"]
		+ WorldWords.of("your coins and XP, and your proof posts as \"Deleted proof\", with the time you posted them, any \"approved\" mark and other people's replies."))


## Health Connect's own page for this app (or its store page, to install or update it).
func open_settings() -> void:
	kit.health_settings()


## Why a call to Health Connect did not work, in plain words (PhoneKit's error codes; the plugin logs the details).
static func failed_words(r: Dictionary) -> String:
	match String(r.get("error", "")):
		"not_allowed":
			return "Health Connect no longer lets Agent Office read your exercise. Allow it again to send your days."
		"unavailable":
			return "Health Connect is not on this phone, or it needs an update."
		"no_screen":
			return "Health Connect's screen did not open. Try again, or allow Agent Office in Health Connect itself."
	return "Health Connect did not answer. Try again."


func _take_status(r: Dictionary) -> void:
	if not bool(r.get("ok", false)):
		return
	status = String(r.get("status", "none"))
	granted = PackedStringArray(r.get("granted", []))
	intensity = bool(r.get("intensity", false))


func _said(good: bool, text: String) -> void:
	ok = good
	words = text
	_keep("words", text)
	changed.emit()


func _cfg() -> ConfigFile:
	var cf := ConfigFile.new()
	cf.load(file)
	return cf


func _keep(key: String, value: Variant) -> void:
	if office.is_empty():
		return
	var cf := _cfg()
	cf.set_value(office, key, value)
	cf.save(file)
