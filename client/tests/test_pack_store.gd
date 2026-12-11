extends SceneTree
## Gets packs with PackStore from a small HTTP server inside this test, which serves the shared fixtures in
## spec/v0/pack-checks, and checks what happens to each: a pack it must not use fails with the reason a person
## reads, is not mounted and leaves no file behind; a good one is mounted, its UIDs registered, and found under its
## own name only, the one PackStore.downloaded knows (so PackSafety cleans every scene of it the app uses). A pack
## whose id cannot name a pack, and the class's pack in a build without the school, are not even downloaded. Also
## PackSafety on a scene built here. The test keeps its downloads in user://test-pack-store, not where the app keeps
## packs.
## After an import:
##   Godot --headless --path client --script res://tests/test_pack_store.gd

const PackIndex := preload("res://app/office/pack_index.gd")
const CACHE := "user://test-pack-store"

var http := _Http.new()
var checks := 0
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
	_check(downloads == 4, "refused before downloading: %d downloads, want 4 (the others stop before asking)" % downloads)

	# Packs it does not even download. An id that cannot name a pack (PackIndex.is_pack_id): one that is not a plain
	# pack id, and "private", whose folder would hold every linked pack's (packs/private/<id>/); the feed's list
	# names it, and the store takes no notice of it.
	for id: String in ["private", "hats/", "./hats", "default/../hats", "Hats", "hats\\", ""]:
		var store := PackStore.new()
		store.cache_dir = CACHE
		root.add_child(store)
		http.routes["/odd.pck"] = good
		store.ensure([_with(_named(g, id), {"url": base + "/odd.pck"})])
		_check(store.status().is_empty() and not store.downloaded(id),
			"the pack %s: want no download and no state, got %s" % [JSON.stringify(id), JSON.stringify(store.status())])
		store.queue_free()
	for i in 10:
		http.poll()
		await process_frame
	_check(int(http.hits.get("/odd.pck", 0)) == 0, "a pack whose id names no pack is downloaded")
	# The people of a world this build does not open (FeatureGate.FEATURE_CASTS: the class's pack, in a build without
	# the school's feature): none of its bytes reach the build. With the feature, the store gets it as any other.
	var kept_features := FeatureGate.features_here
	http.routes["/class.pck"] = good
	var class_pack := _with(_named(g, "classmates"), {"url": base + "/class.pck"})
	FeatureGate.features_here = PackedStringArray()
	await _expect("the class's pack in a build without the school", class_pack,
		"it holds the people of a world this build does not open")
	_check(int(http.hits.get("/class.pck", 0)) == 0, "the class's pack is downloaded in a build without the school")
	FeatureGate.features_here = PackedStringArray(["school"])
	var with_school := await _expect_any("the class's pack in a build with the school", class_pack)
	_check(String(with_school.get("reason", "")) != "it holds the people of a world this build does not open",
		"a build with the school holds the class's pack back: %s" % JSON.stringify(with_school))
	FeatureGate.features_here = kept_features
	var left := _files_under(ProjectSettings.globalize_path(CACHE))
	_check(left.is_empty(), "files left behind: %s" % ", ".join(left))
	_check(not PackIndex.has_pack("hats"), "a refused pack is mounted")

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
	_check(heads.size() == 2 and String(heads[0]).contains("X-Office-As: tester")
			and not String(heads[1]).contains("X-Office-As"), "headers: want them sent to %s only, got %s" % [base, JSON.stringify(heads)])

	# A good pack: downloaded, checked, kept, mounted, its UIDs registered.
	var st := await _expect("good", g, "")
	var kept := CACHE.path_join("hats/1.0.0/desktop-%s.pck" % String(g["builds"]["desktop"]["sha256"]).left(16))
	_check(st.get("source") == "download" and FileAccess.file_exists(kept), "good: want it downloaded and kept at %s (%s)" % [kept, JSON.stringify(st)])
	_check(PackIndex.has_pack("hats") and FileAccess.file_exists("res://packs/hats/cap/cap.glb.import"), "good: its files are not in res://packs/hats/")
	var check := PackGuard.check_bytes(good, "hats")
	var uid_paths: Dictionary = check["uid_paths"]
	for u: int in check["own_uids"]:
		_check(ResourceUID.get_id_path(u) == String(uid_paths.get(u, "?")) and ResourceUID.has_id(u),
			"good: %s is not registered for %s" % [ResourceUID.id_to_text(u), uid_paths.get(u, "?")])
	var kept_now := _files_under(ProjectSettings.globalize_path(CACHE))
	_check(kept_now == PackedStringArray([ProjectSettings.globalize_path(kept)]), "good: want only %s kept, got %s" % [kept, ", ".join(kept_now)])
	# Found under its own name only: the name the store knows it by (PackStore.downloaded), so the office cleans each of
	# its scenes (PackSafety). No other spelling of its name reaches its folder, its pack.json or its files.
	var cap := "cap/cap.glb"
	_check(PackIndex.pack_dir("hats") == "res://packs/hats" and ResourceLoader.exists(PackIndex.pack_dir("hats").path_join(cap))
		and not PackIndex.manifest("hats").is_empty(), "good: found under its own name")
	var reached := PackedStringArray()
	for a: String in ["%s/", "./%s", "default/../%s", "private/../%s", "../packs/%s", "%s/.", "%s//", "%s\\",
			"default\\..\\%s", "default/%%2e%%2e/%s", " %s", "%s ", "Hats", "HATS"]:
		var name := a % "hats" if a.contains("%s") else a
		var found := PackIndex.pack_dir(name)
		if not found.is_empty() or PackIndex.has_pack(name) or not PackIndex.manifest(name).is_empty() \
				or ResourceLoader.exists(found.path_join(cap)):
			reached.append(JSON.stringify(name))
	_check(reached.is_empty(), "good: reached under other names, which PackStore.downloaded does not know: %s" % ", ".join(reached))
	# Once mounted, the pack counts as the app's own.
	var again := await _expect("mounted already", g, "")
	_check(again.get("source") == "app", "mounted already: want source app, got %s" % JSON.stringify(again))

	_rm_tree(ProjectSettings.globalize_path(CACHE))
	print("test_pack_store: %d checks, %d failed (%d ms)" % [checks, failed, Time.get_ticks_msec() - started])
	quit(1 if failed else 0)


## One pack: gets it with a new PackStore and compares the outcome. want_reason "" = it must be ready.
func _expect(name: String, entry: Dictionary, want_reason: String, signed := {}) -> Dictionary:
	var st := await _expect_any(name, entry, signed)
	var want_state := "ready" if want_reason.is_empty() else "failed"
	_check(st.get("state") == want_state and String(st.get("reason", "")) == want_reason,
		"%s: want %s (%s), got %s" % [name, want_state, want_reason, JSON.stringify(st)])
	return st


## One pack: gets it with a new PackStore and gives its state once it has settled.
func _expect_any(_name: String, entry: Dictionary, signed := {}) -> Dictionary:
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
	return st


func _entry(version: String, url: String, bytes: PackedByteArray) -> Dictionary:
	var ctx := HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update(bytes)
	var info := Engine.get_version_info()
	return {"id": "hats", "version": version, "license": "CC0-1.0", "builds": {"desktop": {"url": url,
		"sha256": ctx.finish().hex_encode(), "size": bytes.size(), "format": "godot-pck/%d.%d" % [info["major"],
		info["minor"]]}}}


## The entry under another id.
func _named(entry: Dictionary, id: String) -> Dictionary:
	var out := entry.duplicate(true)
	out["id"] = id
	return out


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
	_check(r["ok"] and removed == want, "safety: want %s, got %s" % [JSON.stringify(want), JSON.stringify(removed)])
	_check(root3d.find_child("Timer", true, false) == null and scripted.get_script() == null
			and player.root_node == NodePath("..") and anim.get_track_count() == 1, "safety: the scene still holds what was taken out")
	root3d.free()
	var bad_root := Timer.new()
	var r2 := PackSafety.clean(bad_root)
	_check(not r2["ok"], "safety: a root of a class packs may not hold is accepted")
	bad_root.free()


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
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
