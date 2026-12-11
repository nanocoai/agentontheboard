extends Node
## Holds the current Office Feed snapshot (spec/v0/feed.schema.json) and tells the scene what changed.
## Sources: a local JSON file (the demo, tests), or an office server through Link (snapshot, then live updates).

signal changed(sections: PackedStringArray)
signal event_arrived(event: Dictionary)
## What the app itself tells (the office reached a level, an upgrade unlocked), shaped like an event; never kept.
signal noted(note: Dictionary)

const SPEC := "agent-office-feed/0.1"
## Events kept (servers send at most 500 in a snapshot; live updates append).
const MAX_EVENTS := 500

var snapshot: Dictionary = {}
var _people_by_id: Dictionary = {}
var _server_unix := 0.0      ## generated_at of the last snapshot, so ages follow the server's clock
var _applied_ms := 0
var _changed_ms := 0         ## when a snapshot, a section or an event last came in (ticks)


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


## Whether a feature flag in office.features is enabled (defaults to `default_on` when absent).
func feature(name: String, default_on := true) -> bool:
	var feats: Variant = office().get("features", {})
	if typeof(feats) != TYPE_DICTIONARY or not (feats as Dictionary).has(name):
		return default_on
	return bool((feats as Dictionary).get(name, default_on))


func beats() -> Array:
	var b: Variant = snapshot.get("beats", [])
	return b if typeof(b) == TYPE_ARRAY else []


func person(id: String) -> Dictionary:
	return _people_by_id.get(id, {})


## People the office draws as characters: shown (default true) and with an avatar.
func shown_people() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for p: Dictionary in snapshot.get("people", []):
		if p.get("shown", true) and p.has("avatar"):
			out.append(p)
	return out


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


## Now, in unix seconds on the server's clock (the snapshot's generated_at plus the time since it arrived).
func now() -> float:
	if _server_unix <= 0.0:
		return Time.get_unix_time_from_system()
	return _server_unix + (Time.get_ticks_msec() - _applied_ms) / 1000.0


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
	## ISO-8601 UTC ("...Z") to unix seconds; 0 when empty.
	if iso.is_empty():
		return 0.0
	return Time.get_unix_time_from_datetime_string(iso.trim_suffix("Z"))
