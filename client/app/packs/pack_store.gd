class_name PackStore
extends Node
## Gets the content packs the feed lists (office.packs; spec/docs/packs.md) and mounts them. A pack the app holds
## itself (res://packs/<id>) is used as it is. For any other pack the build for this platform family is downloaded
## once into user://packs/<id>/<version>/ (the download stops when it grows past the listed size). Before a pack is
## mounted, on every start, off the main thread: its size and SHA-256 must match the feed, PackGuard must find it
## data only, and its pack.json must name the same id and version. Then nothing in it may reach the app's own
## files: no file the app already has, no UID the app already knows (Godot follows a known UID before a path). It
## is mounted without replacing any file, its UIDs are registered (Godot reads a mounted pack's files, not its UID
## list), and scenes from it are cleaned by PackSafety as the office adds them. It takes only packs whose id can name
## a pack (PackIndex.is_pack_id), and not the people of a world this build does not open (FeatureGate.shows_cast).
## Autoload "Packs":
##   Packs.ensure(Feed.office().get("packs", []))  ...  await Packs.wait_for(["hats"])

signal settled(id: String, ok: bool)

const PackIndex := preload("res://app/office/pack_index.gd")
## The largest pack build the client takes.
const MAX_BYTES := 512 * 1024 * 1024
## How long a download may take, and how long the server may send nothing meanwhile: an office that loads waits for its
## packs (wait_for), so a download that stopped must not hold it for the whole quarter of an hour.
const DOWNLOAD_S := 900.0
const QUIET_S := 60.0

## Where downloaded packs are kept (tests use their own folder).
var cache_dir := "user://packs"
## Sign-in headers, sent with downloads from the office server only (never to another host).
var headers := PackedStringArray()
## The office server's origin (scheme://host[:port]): downloads from it carry `headers`.
var server_origin := ""

## id -> {state: "pending" | "ready" | "failed", version, sha256 (its build's for this platform, "" without one),
## source: "app" | "download" ("" for a pack this build does not take), reason}: the version and build the feed listed
## when this run first saw the pack, which is what this run mounts (a newer one waits for the app's next start)
var _packs := {}


## Starts getting every pack in the feed's list that is not known yet. Returns at once; see wait_for and settled.
func ensure(list: Array) -> void:
	for item: Variant in list:
		if typeof(item) != TYPE_DICTIONARY:
			continue
		var p: Dictionary = item
		var id := String(p.get("id", ""))
		if not PackIndex.is_pack_id(id):
			push_warning("packs: the feed lists a pack with an id that is not valid (%s)" % JSON.stringify(id))
			continue
		if _packs.has(id):
			continue
		_packs[id] = {"state": "pending", "version": String(p.get("version", "")),
			"sha256": String(pick_build(p).get("sha256", "")), "source": "", "reason": ""}
		if not FeatureGate.shows_cast(id):   # not downloaded, not mounted: none of its bytes reach this build
			_finish(id, false, "", "it holds the people of a world this build does not open")
			continue
		_get_pack(p)


## Waits until none of these packs is still pending. Packs the feed does not list count as settled.
func wait_for(ids: PackedStringArray) -> void:
	while true:
		var pending := false
		for id in ids:
			if _packs.has(id) and _packs[id]["state"] == "pending":
				pending = true
		if not pending:
			return
		await settled


## Whether pack `id` was downloaded and mounted (its scenes are cleaned with PackSafety).
func downloaded(id: String) -> bool:
	return _packs.has(id) and _packs[id]["state"] == "ready" and _packs[id]["source"] == "download"


## Every pack the feed listed, with its state: {id: {state, version, sha256, source, reason}}.
func status() -> Dictionary:
	return _packs.duplicate(true)


func _get_pack(p: Dictionary) -> void:
	var id := String(p["id"])
	var version := String(p.get("version", ""))
	var t0 := Time.get_ticks_msec()
	if PackIndex.has_pack(id):
		_finish(id, true, "app", "")
		return
	if not _plain_name(version):
		_finish(id, false, "download", "its version (%s) cannot name a folder" % version)
		return
	var build := pick_build(p)
	if build.has("error"):
		_finish(id, false, "download", build["error"])
		return
	var dir := cache_dir.path_join(id).path_join(version)
	var path := dir.path_join("%s-%s.pck" % [build["family"], String(build["sha256"]).left(16)])
	var r := {}
	if FileAccess.file_exists(path):
		r = await _verify(path, build, id, version)
		if not r["ok"]:
			if not r.get("again", false):
				_finish(id, false, "download", r["reason"])
				return
			push_warning("packs: %s: the kept copy is not good (%s); downloading it again" % [id, r["reason"]])
			DirAccess.remove_absolute(path)
	if not FileAccess.file_exists(path):
		var part := path + ".part"
		var err := await _download(String(build["url"]), int(build["size"]), part)
		if err.is_empty():
			r = await _verify(part, build, id, version)
			err = "" if r["ok"] else String(r["reason"])
		if not err.is_empty():
			DirAccess.remove_absolute(part)
			_finish(id, false, "download", err)
			return
		var moved := DirAccess.rename_absolute(part, path)
		if moved != OK:
			_finish(id, false, "download", "cannot keep the download (%s)" % error_string(moved))
			return
	var conflict := _app_conflict(r["check"])
	if not conflict.is_empty():
		_finish(id, false, "download", conflict)
		return
	if not ProjectSettings.load_resource_pack(path, false):
		_finish(id, false, "download", "Godot could not mount it")
		return
	# _app_conflict found none of these known, and nothing has awaited since: each names a file of this pack
	var uid_paths: Dictionary = r["check"]["uid_paths"]
	for u: int in uid_paths:
		ResourceUID.add_id(u, uid_paths[u])
	PackIndex.forget(id)
	_drop_other_copies(id, version, path)
	var bench := get_node_or_null("/root/Bench")   # the bench autoload, absent in tests
	if bench != null:
		bench.trace("pack %s ready after %d ms" % [id, Time.get_ticks_msec() - t0])
	_finish(id, true, "download", "")


func _finish(id: String, ok: bool, source: String, reason: String) -> void:
	var st: Dictionary = _packs[id]
	st["state"] = "ready" if ok else "failed"
	st["source"] = source
	st["reason"] = reason
	if not ok:
		push_warning("packs: %s is not used: %s" % [id, reason])
	settled.emit(id, ok)


## The build for this platform family (desktop, or mobile on phones and tablets), else the one archive for every
## platform. {family, url, sha256, size, format} or {error}. (PipelineWarmer.packs_key reads it too.)
static func pick_build(p: Dictionary) -> Dictionary:
	var family := "mobile" if OS.has_feature("mobile") else "desktop"
	var builds: Variant = p.get("builds", {})
	var b: Dictionary = {}
	if typeof(builds) == TYPE_DICTIONARY and typeof((builds as Dictionary).get(family)) == TYPE_DICTIONARY:
		b = (builds as Dictionary)[family]
	elif p.has("url") and not String(p["url"]).ends_with("/manifest.json"):
		b = {"url": p["url"], "sha256": p.get("sha256", ""), "size": p.get("size", 0), "format": p.get("format", "")}
		family = "any"
	else:
		return {"error": "no build for this platform (%s)" % family}
	var url := String(b.get("url", ""))
	var sha := String(b.get("sha256", ""))
	var size := int(b.get("size", 0))
	if not (url.begins_with("https://") or url.begins_with("http://")):
		return {"error": "its build has no http or https URL"}
	if sha.length() != 64 or not sha.is_valid_hex_number():
		return {"error": "its build has no SHA-256"}
	if size < 1 or size > MAX_BYTES:
		return {"error": "its build's size (%d bytes) is not between 1 byte and %d MB" % [size, MAX_BYTES >> 20]}
	var format := String(b.get("format", ""))
	if not format.is_empty() and not _readable(format):
		return {"error": "its build is %s, which this app (Godot %s) cannot read"
			% [format, Engine.get_version_info()["string"]]}
	return {"family": family, "url": url, "sha256": sha.to_lower(), "size": size, "format": format}


## Whether this engine reads a build format: godot-pck/<major>.<minor> from the same major version, not newer.
static func _readable(format: String) -> bool:
	if not format.begins_with("godot-pck/"):
		return false
	var v := format.trim_prefix("godot-pck/").split(".")
	var info := Engine.get_version_info()
	return v.size() >= 2 and v[0].is_valid_int() and v[1].is_valid_int() and int(v[0]) == int(info["major"]) \
		and int(v[1]) <= int(info["minor"])


static func _plain_name(s: String) -> bool:
	if s.is_empty() or s.length() > 64 or s == "." or s == "..":
		return false
	for i: int in s.length():
		var c := s.unicode_at(i)
		# 0-9, A-Z, a-z, and . _ + -
		var ok := (c >= 48 and c <= 57) or (c >= 65 and c <= 90) or (c >= 97 and c <= 122) \
			or c in [0x2e, 0x5f, 0x2b, 0x2d]
		if not ok:
			return false
	return true


func _same_origin(url: String) -> bool:
	return not server_origin.is_empty() and (url == server_origin or url.begins_with(server_origin + "/"))


## Downloads a build into `part`; "" when it arrived whole, else what went wrong.
func _download(url: String, size: int, part: String) -> String:
	DirAccess.make_dir_recursive_absolute(part.get_base_dir())
	var req := HttpCall.new()
	req.accept_gzip = false   # packs are compressed already; the bytes on the wire are the bytes the feed lists
	req.download_file = part
	req.body_size_limit = size
	req.timeout = DOWNLOAD_S
	req.quiet_timeout = QUIET_S
	add_child(req)
	var err := req.request(url, headers if _same_origin(url) else PackedStringArray())
	if err != OK:
		req.queue_free()
		return "the download did not start (%s)" % error_string(err)
	var res: Array = await req.request_completed
	req.queue_free()
	var result: int = res[0]
	var code: int = res[1]
	if result == HTTPRequest.RESULT_BODY_SIZE_LIMIT_EXCEEDED:
		return "the download grew past the %d bytes the feed lists" % size
	if result == HTTPRequest.RESULT_TIMEOUT:
		return "the download took too long, or stopped"
	if result != HTTPRequest.RESULT_SUCCESS:
		return "the download failed (HTTPRequest result %d)" % result
	if code != 200:
		return "the server answered %d" % code
	return ""


## Checks a pack file off the main thread. {ok, reason, again (a new download may fix it), check (PackGuard's)}.
func _verify(path: String, build: Dictionary, id: String, version: String) -> Dictionary:
	var out := {}
	var task := AppQuit.run_task(_verify_job.bind(path, build, id, version, out), "pack check")
	while not AppQuit.task_done(task):
		await get_tree().process_frame
	return out


## Runs on a worker thread: reads only the file and its own arguments, and writes only `out`.
func _verify_job(path: String, build: Dictionary, id: String, version: String, out: Dictionary) -> void:
	out.merge({"ok": false, "again": true, "reason": "", "check": {}}, true)
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		out["reason"] = "cannot read the file (%s)" % error_string(FileAccess.get_open_error())
		return
	var size := f.get_length()
	if size != int(build["size"]):
		out["reason"] = "it has %d bytes, not the %d the feed lists" % [size, int(build["size"])]
		return
	var hasher := HashingContext.new()
	hasher.start(HashingContext.HASH_SHA256)
	while f.get_position() < size:
		hasher.update(f.get_buffer(1 << 20))
	if hasher.finish().hex_encode() != String(build["sha256"]):
		out["reason"] = "its SHA-256 is not the one the feed lists"
		return
	out["again"] = false
	var c := PackGuard.check_file(path, id)
	var problems: PackedStringArray = c["problems"]
	if not problems.is_empty():
		var shown := problems.slice(0, 5)
		out["reason"] = "it is not a data-only pack: %s%s" % ["; ".join(shown),
			" (and %d more)" % (problems.size() - shown.size()) if problems.size() > shown.size() else ""]
		return
	var entries: Dictionary = c["entries"]
	var manifest: Dictionary = entries.get(String(c["own_folder"]) + "pack.json", {})
	f.seek(int(manifest.get("offset", 0)))
	var parsed: Variant = JSON.parse_string(f.get_buffer(int(manifest.get("size", 0))).get_string_from_utf8())
	if typeof(parsed) != TYPE_DICTIONARY:
		out["reason"] = "its pack.json is not a JSON object"
		return
	var m: Dictionary = parsed
	if String(m.get("id", "")) != id or String(m.get("version", "")) != version:
		out["reason"] = "its pack.json names %s %s, not %s %s" % [m.get("id", "?"), m.get("version", "?"), id, version]
		return
	out["ok"] = true
	out["check"] = c


## What in a checked pack would reach the app's own files, or "".
func _app_conflict(check: Dictionary) -> String:
	for u: int in check["foreign_uids"]:
		if ResourceUID.has_id(u):
			return "it uses %s, which names the app's %s" % [ResourceUID.id_to_text(u), ResourceUID.get_id_path(u)]
	for u: int in check["own_uids"]:
		if ResourceUID.has_id(u):
			return "it gives out %s, which the app already uses for %s" % [ResourceUID.id_to_text(u),
				ResourceUID.get_id_path(u)]
	for p: String in check["entries"]:
		if FileAccess.file_exists("res://" + p):
			return "it holds res://%s, which the app already has" % p
	return ""


## Deletes the other copies of a pack: older versions, other builds of this version, unfinished downloads.
func _drop_other_copies(id: String, version: String, keep: String) -> void:
	var root := cache_dir.path_join(id)
	for v in DirAccess.get_directories_at(root):
		var dir := root.path_join(v)
		for f in DirAccess.get_files_at(dir):
			var file := dir.path_join(f)
			if file != keep:
				DirAccess.remove_absolute(file)
		if v != version:
			DirAccess.remove_absolute(dir)
