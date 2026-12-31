class_name FeatureGate
extends RefCounted
## Which worlds this build opens, and whose people it shows (docs/worlds.md, "Worlds that are not finished"). Some
## worlds open only
## in the builds meant to have them (FEATURE_ONLY: the school): those with the world's own feature, a Godot custom
## feature of the same name that only the export presets meant to have the world set (client/export_presets.cfg). A
## build without it reads the world's theme as the office's (WorldTheme.theme_of), shows none of the world's people
## (FEATURE_CASTS: a person whose character is one gets the world's stand-in, WorldTheme.cast_def) and does not take
## their pack from a server (PackStore.ensure). So a changed server, or a proxy that rewrites the feed, cannot open the
## school in a build made for everyone, whatever it sends, and a server that serves the class's pack cannot bring the
## class into another world. It needs nothing else of the app, so PackStore, and the tests that run PackStore without
## the app's autoloads, can ask it too.

## The worlds only some builds open: those with the world's own feature (see the top).
const FEATURE_ONLY := ["school"]
## The packs of the FEATURE_ONLY worlds' people (the school's students and teacher), and their world. A build that does
## not open the world shows none of them, and does not download their pack.
const FEATURE_CASTS := {"classmates": "school"}

## The FEATURE_ONLY worlds this build opens (features_of): those whose feature it has, and all of them in the project
## run from source (the tests, the tools). Tests change it (as WorldTheme.features_here) to try a build of each kind.
static var features_here := _features_here()


## Whether this build opens the world `kind`: every world, but a FEATURE_ONLY one only in a build with its feature.
static func opens(kind: String) -> bool:
	return not FEATURE_ONLY.has(kind) or features_here.has(kind)


## Whether this build shows the characters of the pack `pack` (and takes the pack): every pack's, but a FEATURE_ONLY
## world's people (FEATURE_CASTS) only in a build that opens that world. By the pack's id: a name that is not a plain
## pack id names no pack at all (PackIndex.is_pack_id).
static func shows_cast(pack: String) -> bool:
	return not FEATURE_CASTS.has(pack) or opens(String(FEATURE_CASTS[pack]))


## The FEATURE_ONLY worlds a build opens, from what it has (`has`: OS.has_feature): those whose feature it has (a
## custom feature of its export preset), and all of them in the project run from source: the editor's binary
## ("editor") on the project's own files (`from_source`: res://project.godot is there; an exported build holds
## project.binary instead). A file beside an app cannot add a feature: an exported build ignores override.cfg
## (project.godot, application/config/disable_project_settings_override.template; the setting without ".template"
## would also make the editor's binary drop the scene and script a run names, which every test and tool starts with).
## The editor's binary does read an override.cfg beside an exported build it runs (--main-pack), so there no feature
## counts: it opens none of them.
static func features_of(has: Callable, from_source: bool) -> PackedStringArray:
	var out := PackedStringArray()
	var editor := bool(has.call("editor"))
	if editor and not from_source:
		return out
	for kind: String in FEATURE_ONLY:
		if editor or bool(has.call(kind)):
			out.append(kind)
	return out


## The FEATURE_ONLY worlds this build opens (features_of).
static func _features_here() -> PackedStringArray:
	return features_of(Callable(OS, "has_feature"), FileAccess.file_exists("res://project.godot"))
