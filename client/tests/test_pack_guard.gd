extends SceneTree
## Checks the client's copy of the pack check (app/packs/pack_guard.gd) against the shared cases in
## spec/v0/pack-checks: every problem, word for word and in the same order, and how many UIDs each pack uses without
## giving them out; for a pack with no problems, that each UID it gives out names one of its own files. The
## server's check wrote cases.json, so the two checks agree. After an import:
##   Godot --headless --path client --script res://tests/test_pack_guard.gd


func _init() -> void:
	# quit with a failure unless the last line is reached: an error part way still ends the run, as a failure
	quit(1)
	var dir := ProjectSettings.globalize_path("res://").path_join("../spec/v0/pack-checks").simplify_path()
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir.path_join("cases.json")))
	if not (parsed is Dictionary) or (parsed as Dictionary).is_empty():
		printerr("pack guard: no cases in %s" % dir)
		return
	var cases: Dictionary = parsed
	var failed := 0
	var started := Time.get_ticks_usec()
	for name: String in cases:
		var want: Dictionary = cases[name]
		var got := PackGuard.check_file(dir.path_join(name + ".pck"), want.pack)
		var problems := Array(got.problems)
		var foreign: int = (got.foreign_uids as PackedInt64Array).size()
		if problems != want.problems or foreign != int(want.foreign):
			failed += 1
			printerr("FAIL %s\n  want %s (foreign %d)\n  got  %s (foreign %d)" % [name,
				JSON.stringify(want.problems), int(want.foreign), JSON.stringify(problems), foreign])
		elif problems.is_empty():
			# a pack that may be mounted: each UID it gives out names one of its own files (PackStore registers them)
			var uid_paths: Dictionary = got.uid_paths
			for u: int in got.own_uids:
				var named := String(uid_paths.get(u, ""))
				if not named.begins_with("res://" + String(got.own_folder)):
					failed += 1
					printerr("FAIL %s: %s names %s, not a file in %s" % [name, ResourceUID.id_to_text(u),
						named if not named.is_empty() else "nothing", got.own_folder])
	var ms := (Time.get_ticks_usec() - started) / 1000.0
	if failed > 0:
		printerr("pack guard: %d of %d cases differ from the server's check" % [failed, cases.size()])
		return
	print("pack guard: all %d cases match the server's check (%.0f ms)" % [cases.size(), ms])
	quit(0)
