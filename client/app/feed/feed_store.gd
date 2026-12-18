extends Node
## Holds the current Office Feed snapshot (spec/v0/feed.schema.json) and tells the scene what changed.
## Sources: a local JSON file (the demo, tests), or an office server through Link (snapshot, then live updates).

signal changed(sections: PackedStringArray)
signal event_arrived(event: Dictionary)
## What the app itself tells (the office reached a level, an upgrade unlocked), shaped like an event; never kept.
signal noted(note: Dictionary)
## The device slept and is awake again, or somebody set its clock ahead: the two look the same here (_process).
signal woke

const SPEC := "agent-office-feed/0.1"
## Events kept (servers send at most 500 in a snapshot; live updates append).
const MAX_EVENTS := 500
## Beats read (beats(): the first ones; spec/docs/model.md, "Scenes"): a client starts at most one every half second,
## so at most 60 in the 30 s a beat may start in; 100 leaves room for the beats due in the next minute or two.
const MAX_BEATS := 100
const SLEPT_S := 2.0       ## the device's clock and the engine's ticks this far apart in one frame: the device slept

var snapshot: Dictionary = {}
var _people_by_id: Dictionary = {}
var _server_unix := 0.0      ## generated_at of the last snapshot, so ages follow the server's clock
var _applied_ms := 0
var _slept := 0.0            ## the seconds since then that the ticks missed, as the device slept
var _seen_ms := 0            ## the last frame, by the ticks
var _seen_unix := 0.0        ## and by the device's own clock
var _changed_ms := 0         ## when a snapshot, a section or an event last came in (ticks)
var _odd_flags := {}         ## office.features names whose value was not true or false (feature(): said once)
## The server's clock stands still at this time (unix s) while it is a number (now): a test plays a club's frames at one
## moment, whatever the speed of the machine it runs on. NAN: it runs, as ever.
var held := NAN


func load_file(path: String) -> Error:
	var text := FileAccess.get_file_as_string(path)
	if text.is_empty():
		push_error("feed: cannot read %s" % path)
		return ERR_FILE_CANT_OPEN
	var data: Variant = JSON.parse_string(text)
	if typeof(data) != TYPE_DICTIONARY:
		push_error("feed: %s is not a JSON object" % path)
		return ERR_PARSE_ERROR
	return apply_snapshot(data)


func apply_snapshot(data: Dictionary) -> Error:
	if String(data.get("spec", "")) != SPEC:
		push_warning("feed: spec is %s, this client speaks %s" % [data.get("spec", "?"), SPEC])
	snapshot = data
	_server_unix = parse_time(String(data.get("generated_at", "")))
	_applied_ms = Time.get_ticks_msec()
	_slept = 0.0
	_changed_ms = _applied_ms
	_index()
	changed.emit(PackedStringArray(data.keys()))
	return OK


## Apply a live update: {replace: {section: value}, events: [...]} (spec/v0/live.schema.json "feed").
func apply_update(update: Dictionary) -> void:
	if update.has("full"):
		apply_snapshot(update["full"])
		return
	var sections := PackedStringArray()
	var replace: Dictionary = update.get("replace", {})
	for key: String in replace:
		snapshot[key] = replace[key]
		sections.append(key)
	if replace.has("people"):
		_index()
	if not sections.is_empty() or not (update.get("events", []) as Array).is_empty():
		_changed_ms = Time.get_ticks_msec()
	if not sections.is_empty():
		changed.emit(sections)
	var list: Array = snapshot.get_or_add("events", [])
	for ev: Dictionary in update.get("events", []):
		list.append(ev)
		event_arrived.emit(ev)
	if list.size() > MAX_EVENTS:
		snapshot["events"] = list.slice(list.size() - MAX_EVENTS)


## Forgets the snapshot (leaving an office).
func clear() -> void:
	snapshot = {}
	_people_by_id.clear()
	_server_unix = 0.0


func _index() -> void:
	_people_by_id.clear()
	for p: Dictionary in snapshot.get("people", []):
		_people_by_id[String(p.get("id", ""))] = p


func office() -> Dictionary:
	return snapshot.get("office", {})


## Whether a feature flag in office.features is enabled: `default_on` when it is absent, or when its value is not
## true or false (the schema allows only those; a warning says so once per flag).
func feature(name: String, default_on := true) -> bool:
	var feats: Variant = office().get("features", {})
	if typeof(feats) != TYPE_DICTIONARY or not (feats as Dictionary).has(name):
		return default_on
	var on: Variant = (feats as Dictionary)[name]
	if on is bool:
		return on
	if not _odd_flags.has(name):
		_odd_flags[name] = true
		push_warning("feed: office.features.%s is not true or false; it reads as %s" % [name, default_on])
	return default_on


## The feed's scheduled scenes (`beats`): the first MAX_BEATS of them; none when it is not a list.
func beats() -> Array:
	var b: Variant = snapshot.get("beats", [])
	if typeof(b) != TYPE_ARRAY:
		return []
	return b if (b as Array).size() <= MAX_BEATS else (b as Array).slice(0, MAX_BEATS)


func person(id: String) -> Dictionary:
	return _people_by_id.get(id, {})


## People the office draws as characters: shown (default true) and with an avatar.
func shown_people() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for p: Dictionary in snapshot.get("people", []):
		if p.get("shown", true) and p.has("avatar"):
			out.append(p)
	return out


## Whether nobody else is there: `me` is the only person among those shown (an agent is none).
func alone(me: String) -> bool:
	return not shown_people().any(func(p: Dictionary) -> bool: return String(p["id"]) != me and String(p.get("kind", "human")) != "agent")


## The shown person an id belongs to (an agent folds into its owner when the agent itself is not shown).
func shown_for(id: String) -> String:
	var p := person(id)
	if p.is_empty():
		return ""
	if p.get("shown", true) and p.has("avatar"):
		return id
	var owner := String(p.get("owner", ""))
	return owner if not owner.is_empty() and not person(owner).is_empty() else ""


func presence(id: String) -> Dictionary:
	return snapshot.get("presence", {}).get(id, {})


func score(id: String) -> Dictionary:
	return snapshot.get("scores", {}).get(id, {})


## Now, in unix seconds on the server's clock (the snapshot's generated_at plus the time since it arrived, also the time
## that the device slept). It never runs backwards before the next snapshot.
func now() -> float:
	if not is_nan(held):
		return held
	if _server_unix <= 0.0:
		return Time.get_unix_time_from_system()
	return _server_unix + (Time.get_ticks_msec() - _applied_ms) / 1000.0 + _slept


## The engine's ticks stand still while the device sleeps (a locked phone, a closed laptop; not on Windows), and the
## device's own clock goes on: what it is ahead by after a frame is time that the device slept. A clock that somebody, or
## the network, sets ahead looks the same: so Link asks the office for a whole snapshot then (woke), and its time is
## right in both cases. A clock set back changes nothing.
func _process(_delta: float) -> void:
	var ms := Time.get_ticks_msec()
	var unix := Time.get_unix_time_from_system()
	var ahead := unix - _seen_unix - (ms - _seen_ms) / 1000.0
	var slept := ahead > SLEPT_S and _seen_unix > 0.0   # 0: the first frame
	_seen_ms = ms
	_seen_unix = unix
	if slept:
		_slept += ahead
		woke.emit()


## Seconds since the office last changed (a snapshot, a section or an event came in); -1 before the first.
func change_age() -> float:
	return (Time.get_ticks_msec() - _changed_ms) / 1000.0 if _changed_ms > 0 else -1.0


func events() -> Array:
	return snapshot.get("events", [])


func waits() -> Array:
	return snapshot.get("waits", [])


## Open waits this person (or an agent folded into them) is waiting on: they asked and nobody answered yet.
func waits_by(id: String) -> Array:
	var out := []
	for w: Dictionary in waits():
		if shown_for(String(w.get("from", ""))) == id:
			out.append(w)
	return out


static func parse_time(iso: String) -> float:
	## ISO-8601 UTC ("...Z") to unix seconds; 0 when empty. A small t between the date and the time reads as a T (the
	## engine reads the time after a small t as midnight).
	if iso.is_empty():
		return 0.0
	return Time.get_unix_time_from_datetime_string(iso.to_upper().trim_suffix("Z"))


## Whether `iso` is a time as the feed writes one (spec/v0/feed.schema.json#/$defs/time: UTC, ending in Z, such as
## 2030-01-07T10:00:00Z) on a day and at an hour that exist: parse_time reads it without an error from the engine
## (which prints one for a month 13 or a 31 November).
static func is_time(iso: String) -> bool:
	var m := _time_form.search(iso)
	if m == null:
		return false
	var v: Array[int] = []   # year, month, day, hour, minute, second
	for i in range(1, 7):
		v.append(m.get_string(i).to_int())
	var leap := (v[0] % 4 == 0 and v[0] % 100 != 0) or v[0] % 400 == 0
	var month_days := [31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
	return v[1] >= 1 and v[1] <= 12 and v[2] >= 1 and v[2] <= int(month_days[v[1] - 1]) and v[3] <= 23 and v[4] <= 59 \
		and v[5] <= 59


## A feed time's form (is_time): a date, T (or t, or a space), a time to the second, maybe its fraction, and Z.
static var _time_form: RegEx = RegEx.create_from_string("^(\\d{4})-(\\d{2})-(\\d{2})[Tt ]"
	+ "(\\d{2}):(\\d{2}):(\\d{2})(\\.\\d+)?Z$")
