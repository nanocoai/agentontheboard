@tool
extends EditorExportPlugin
## Pack builds (packs/tools/build-pack.mjs). When the environment variable AO_PACK_ONLY names a pack, an export
## keeps only that pack's own files, from res://packs/<id>/ or res://packs/private/<id>/, and skips everything
## else (the app's code, scenes and the other packs). Without AO_PACK_ONLY it changes nothing.
## A pack's .packignore (one pattern per line, # for notes) leaves out files the app never reads, such as the
## reference pictures: each pattern is matched against the path inside the pack folder, with * matching any
## characters (slashes too) and ? any one character but a dot. The character kit's preview sheets are already left
## out by the export presets.
## Godot still writes its own bookkeeping files (project.binary and the caches in res://.godot/); the client
## mounts a pack without replacing files it already has, so those never take the app's place.
## An export of the app itself (no AO_PACK_ONLY, no ao_pack feature) gets a new build id instead
## (PipelineWarmer.BUILD_ID): the warm notes of its scenes are keyed on it, so an update makes them cold again (on
## Android the executable's path names no file, so nothing else tells two builds apart). Made in a git checkout, the app
## also gets its commit (COMMIT), which "Report a problem" names (ProblemReport). When the environment variable
## AO_WORLDS_PAGE holds the https:// address of the page where the app's people find their worlds (a service that hosts
## them has one), the app gets it too (WORLDS_PAGE), and its first screen has a button for it (ConnectScreen).

const COMMIT := "res://build_commit.txt"
const WORLDS_PAGE := "res://worlds_page.txt"

var _keep := ""
var _ignore: PackedStringArray = []


func _get_name() -> String:
	return "AgentOfficePackOnly"


func _export_begin(features: PackedStringArray, _is_debug: bool, _path: String, _flags: int) -> void:
	_keep = ""
	var id := OS.get_environment("AO_PACK_ONLY")
	if id.is_empty():
		if not "ao_pack" in features:
			add_file(PipelineWarmer.BUILD_ID, new_build_id().to_utf8_buffer(), false)
			var from := commit()
			if not from.is_empty():
				add_file(COMMIT, from.to_utf8_buffer(), false)
			var page := OS.get_environment("AO_WORLDS_PAGE").strip_edges()
			if not page.is_empty():
				add_file(WORLDS_PAGE, page.to_utf8_buffer(), false)
				print("[export] the first screen's page: %s" % page)
		return
	for dir in ["res://packs/%s/" % id, "res://packs/private/%s/" % id]:
		if FileAccess.file_exists(dir + "pack.json"):
			_keep = dir
			break
	if _keep.is_empty():
		push_error("pack export: no pack.json for pack %s in res://packs/ or res://packs/private/" % id)
		_keep = "res://packs/%s/" % id
	_ignore = []
	var f := FileAccess.open(_keep + ".packignore", FileAccess.READ)
	if f:
		for line in f.get_as_text().split("\n"):
			var t := line.strip_edges()
			if not t.is_empty() and not t.begins_with("#"):
				_ignore.append(t)
	print("[pack export] keeping only %s%s" % [_keep, (" (ignoring %s)" % ", ".join(_ignore)) if not _ignore.is_empty() else ""])


## A build id: the export's time in seconds and 6 random bytes in hex ("<seconds>-<12 hex digits>").
static func new_build_id() -> String:
	return "%d-%s" % [int(Time.get_unix_time_from_system()), Crypto.new().generate_random_bytes(6).hex_encode()]


## The first letters of the commit that is checked out, or "" where git has none.
static func commit() -> String:
	var out := []
	var code := OS.execute("git", ["-C", ProjectSettings.globalize_path("res://"), "rev-parse", "--short=12", "HEAD"], out, true)
	return String(out[0]).strip_edges() if code == 0 and not out.is_empty() else ""


func _export_file(path: String, _type: String, _features: PackedStringArray) -> void:
	if _keep.is_empty():
		return
	if not path.begins_with(_keep):
		skip()
		return
	var rel := path.trim_prefix(_keep)
	for pat in _ignore:
		if rel.match(pat):
			skip()
			return
