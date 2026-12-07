extends SceneTree
## Gets packs with PackStore from a small HTTP server inside this test, which serves the shared fixtures in
## spec/v0/pack-checks, and checks what happens to each: a pack it must not use fails with the reason a person
## reads, is not mounted and leaves no file behind; a good one is mounted, its UIDs registered. Also PackSafety on a
## scene built here. The test keeps its downloads in user://test-pack-store, not where the app keeps packs.
## After an import:
##   Godot --headless --path client --script res://tests/test_pack_store.gd

const PackIndex := preload("res://app/office/pack_index.gd")
const CACHE := "user://test-pack-store"

var http := _Http.new()
var failed := 0


func _initialize() -> void:
	# a stuck download ends the run as a failure, not a hang
	create_timer(120.0).timeout.connect(func() -> void:
		printerr("pack store: timed out")
		quit(1))
	_run()


func _run() -> void:
	await process_frame   # the tree runs from the first frame on: HTTPRequest needs it
	var started := Time.get_ticks_msec()
	_rm_tree(ProjectSettings.globalize_path(CACHE))
	_safety_cases()
	var dir := ProjectSettings.globalize_path("res://").path_join("../spec/v0/pack-checks").simplify_path()
	var good := FileAccess.get_file_as_bytes(dir.path_join("good.pck"))
	var bad := FileAccess.get_file_as_bytes(dir.path_join("script-on-node.pck"))
	var port := http.start()
	if good.is_empty() or bad.is_empty() or port < 0:
		printerr("pack store: no fixtures in %s, or no port for the test server" % dir)
		quit(1)
		return
	var base := "http://127.0.0.1:%d" % port
	http.routes["/good.pck"] = good
	http.routes["/bad.pck"] = bad
	var g := _entry("1.0.0", base + "/good.pck", good)

	# Packs it must not use. None of them is mounted, so each one starts from the same state.
	await _expect("no such file", _with(g, {"url": base + "/missing.pck"}), "the server answered 404")
	await _expect("a different SHA-256", _with(g, {"sha256": "0".repeat(64)}),
		"its SHA-256 is not the one the feed lists")
	await _expect("larger than listed", _with(g, {"size": good.size() - 1}),
		"the download grew past the %d bytes the feed lists" % (good.size() - 1))
	await _expect("not data only", _entry("1.0.0", base + "/bad.pck", bad),
		"it is not a data-only pack: .godot/imported/cap.glb-1.scn: a script set on a node")
	var other := _entry("2.0.0", base + "/good.pck", good)
	await _expect("another version inside", other, "its pack.json names hats 1.0.0, not hats 2.0.0")
	await _expect("a newer engine", _with(g, {"format": "godot-pck/%d.99" % Engine.get_version_info()["major"]}),
		"its build is godot-pck/%d.99, which this app (Godot %s) cannot read" % [Engine.get_version_info()["major"],
			Engine.get_version_info()["string"]])
	await _expect("not over http", _with(g, {"url": "file:///etc/hosts"}), "its build has no http or https URL")
	var odd := _entry("../up", base + "/good.pck", good)
	await _expect("a version that is a path", odd, "its version (../up) cannot name a folder")
	var downloads := int(http.hits.get("/good.pck", 0)) + int(http.hits.get("/bad.pck", 0))
	if downloads != 4:
		_fail("refused before downloading: %d downloads, want 4 (the others stop before asking)" % downloads)
	if not _files_under(ProjectSettings.globalize_path(CACHE)).is_empty():
		_fail("files left behind: %s" % ", ".join(_files_under(ProjectSettings.globalize_path(CACHE))))
	if PackIndex.has_pack("hats"):
		_fail("a refused pack is mounted")

	# Sign-in headers go to the office server only.
	http.heads.clear()
	var signed := {"origin": base, "headers": PackedStringArray(["X-Office-As: tester"])}
	await _expect("headers to the office server", _with(g, {"url": base + "/missing.pck"}),
		"the server answered 404", signed)
	# an office server whose origin is the start of this one's: http://127.0.0.1:5432 is not http://127.0.0.1:54321
	var shorter := {"origin": base.left(base.length() - 1), "headers": signed["headers"]}
	await _expect("no headers to another origin", _with(g, {"url": base + "/missing.pck"}),
		"the server answered 404", shorter)
	var heads: Array = http.heads.get("/missing.pck", [])
	if heads.size() != 2 or not String(heads[0]).contains("X-Office-As: tester") \
			or String(heads[1]).contains("X-Office-As"):
		_fail("headers: want them sent to %s only, got %s" % [base, JSON.stringify(heads)])

	# A good pack: downloaded, checked, kept, mounted, its UIDs registered.
	var st := await _expect("good", g, "")
	var kept := CACHE.path_join("hats/1.0.0/desktop-%s.pck" % String(g["builds"]["desktop"]["sha256"]).left(16))
	if st.get("source") != "download" or not FileAccess.file_exists(kept):
		_fail("good: want it downloaded and kept at %s (%s)" % [kept, JSON.stringify(st)])
	if not PackIndex.has_pack("hats") or not FileAccess.file_exists("res://packs/hats/cap/cap.glb.import"):
		_fail("good: its files are not in res://packs/hats/")
	var check := PackGuard.check_bytes(good, "hats")
	var uid_paths: Dictionary = check["uid_paths"]
	for u: int in check["own_uids"]:
		if ResourceUID.get_id_path(u) != String(uid_paths.get(u, "?")) or not ResourceUID.has_id(u):
			_fail("good: %s is not registered for %s" % [ResourceUID.id_to_text(u), uid_paths.get(u, "?")])
	if _files_under(ProjectSettings.globalize_path(CACHE)) != PackedStringArray([ProjectSettings.globalize_path(kept)]):
		_fail("good: want only %s kept, got %s" % [kept, ", ".join(_files_under(ProjectSettings.globalize_path(CACHE)))])
	# Once mounted, the pack counts as the app's own.
	var again := await _expect("mounted already", g, "")
	if again.get("source") != "app":
		_fail("mounted already: want source app, got %s" % JSON.stringify(again))

	_rm_tree(ProjectSettings.globalize_path(CACHE))
	if failed > 0:
		printerr("pack store: %d checks failed" % failed)
		quit(1)
		return
	print("pack store: all download and safety checks pass (%d ms)" % (Time.get_ticks_msec() - started))
	quit(0)


## One pack: gets it with a new PackStore and compares the outcome. want_reason "" = it must be ready.
func _expect(name: String, entry: Dictionary, want_reason: String, signed := {}) -> Dictionary:
	var store := PackStore.new()
	store.cache_dir = CACHE
	if not signed.is_empty():
		store.server_origin = signed["origin"]
		store.headers = signed["headers"]
	root.add_child(store)
	store.ensure([entry])
	var id := String(entry["id"])
	while store.status().has(id) and store.status()[id]["state"] == "pending":
		http.poll()
		await process_frame
	var st: Dictionary = store.status().get(id, {})
	store.queue_free()
	var want_state := "ready" if want_reason.is_empty() else "failed"
	if st.get("state") != want_state or String(st.get("reason", "")) != want_reason:
		_fail("%s: want %s (%s), got %s" % [name, want_state, want_reason, JSON.stringify(st)])
	return st


func _entry(version: String, url: String, bytes: PackedByteArray) -> Dictionary:
	var ctx := HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update(bytes)
	var info := Engine.get_version_info()
	return {"id": "hats", "version": version, "license": "CC0-1.0", "builds": {"desktop": {"url": url,
		"sha256": ctx.finish().hex_encode(), "size": bytes.size(), "format": "godot-pck/%d.%d" % [info["major"],
		info["minor"]]}}}


## The entry with some of its desktop build's fields changed.
func _with(entry: Dictionary, changes: Dictionary) -> Dictionary:
	var out := entry.duplicate(true)
	(out["builds"]["desktop"] as Dictionary).merge(changes, true)
	return out


func _safety_cases() -> void:
	var root3d := Node3D.new()
	var mesh := MeshInstance3D.new()
	mesh.name = "Mesh"
	root3d.add_child(mesh)
	var timer := Timer.new()   # a class a pack may not hold
	timer.name = "Timer"
	mesh.add_child(timer)
	var scripted := Node3D.new()
	scripted.name = "Scripted"
	var script := GDScript.new()
	script.source_code = "extends Node3D\n"
	script.reload()
	scripted.set_script(script)
	root3d.add_child(scripted)
	var player := AnimationPlayer.new()
	player.name = "Player"
	player.root_node = NodePath("../..")
	root3d.add_child(player)
	var anim := Animation.new()
	var t_ok := anim.add_track(Animation.TYPE_VALUE)
	anim.track_set_path(t_ok, NodePath("Mesh:visible"))
	var t_method := anim.add_track(Animation.TYPE_METHOD)
	anim.track_set_path(t_method, NodePath("Mesh"))
	var t_up := anim.add_track(Animation.TYPE_VALUE)
	anim.track_set_path(t_up, NodePath("../Other:visible"))
	var lib := AnimationLibrary.new()
	lib.add_animation(&"wave", anim)
	player.add_animation_library(&"", lib)
	var r := PackSafety.clean(root3d)
	var removed: PackedStringArray = r["removed"]
	var want := PackedStringArray(["node Mesh/Timer (Timer)", "the script on Scripted", "the root of Player (../..)",
		"track 2 of wave (../Other:visible)", "track 1 of wave (Mesh)"])
	if not r["ok"] or removed != want:
		_fail("safety: want %s, got %s" % [JSON.stringify(want), JSON.stringify(removed)])
	if root3d.find_child("Timer", true, false) != null or scripted.get_script() != null \
			or player.root_node != NodePath("..") or anim.get_track_count() != 1:
		_fail("safety: the scene still holds what was taken out")
	root3d.free()
	var bad_root := Timer.new()
	var r2 := PackSafety.clean(bad_root)
	if r2["ok"]:
		_fail("safety: a root of a class packs may not hold is accepted")
	bad_root.free()


func _fail(what: String) -> void:
	failed += 1
	printerr("FAIL " + what)


func _files_under(dir: String) -> PackedStringArray:
	var out := PackedStringArray()
	if not DirAccess.dir_exists_absolute(dir):
		return out
	for f in DirAccess.get_files_at(dir):
		out.append(dir.path_join(f))
	for d in DirAccess.get_directories_at(dir):
		out.append_array(_files_under(dir.path_join(d)))
	return out


func _rm_tree(dir: String) -> void:
	if not DirAccess.dir_exists_absolute(dir):
		return
	for f in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir.path_join(f))
	for d in DirAccess.get_directories_at(dir):
		_rm_tree(dir.path_join(d))
	DirAccess.remove_absolute(dir)


## A small HTTP/1.1 server on 127.0.0.1: GET <path> answers with the bytes set for the path, else 404, then closes.
class _Http:
	var routes := {}   ## path -> PackedByteArray
	var hits := {}     ## path -> requests
	var heads := {}    ## path -> the request heads, in order
	var _server := TCPServer.new()
	var _conns: Array = []   ## [StreamPeerTCP, PackedByteArray (what arrived)]

	func start() -> int:
		return _server.get_local_port() if _server.listen(0, "127.0.0.1") == OK else -1

	func poll() -> void:
		while _server.is_connection_available():
			_conns.append([_server.take_connection(), PackedByteArray()])
		for c: Array in _conns.duplicate():
			var peer: StreamPeerTCP = c[0]
			peer.poll()
			if peer.get_status() != StreamPeerTCP.STATUS_CONNECTED:
				_conns.erase(c)
				continue
			var n := peer.get_available_bytes()
			if n > 0:
				var got: Array = peer.get_partial_data(n)
				c[1] = (c[1] as PackedByteArray) + (got[1] as PackedByteArray)
			var text := (c[1] as PackedByteArray).get_string_from_ascii()
			if not text.contains("\r\n\r\n"):
				continue
			var path := text.get_slice(" ", 1)
			hits[path] = int(hits.get(path, 0)) + 1
			if not heads.has(path):
				heads[path] = []
			(heads[path] as Array).append(text)
			var body: PackedByteArray = routes.get(path, PackedByteArray())
			var status := "200 OK" if routes.has(path) else "404 Not Found"
			var head := "HTTP/1.1 %s\r\nContent-Type: application/octet-stream\r\nContent-Length: %d\r\n" \
				% [status, body.size()] + "Connection: close\r\n\r\n"
			peer.put_data(head.to_ascii_buffer() + body)
			peer.disconnect_from_host()
			_conns.erase(c)
