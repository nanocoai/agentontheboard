extends SceneTree
## Checks that a phone's app gets baked shaders that a phone can use (addons/office_tools/baked_shaders.gd):
## - the engine's render settings that have another value on phones are the known ones: those that change every
##   material's shader (SETTINGS) and those that change none (OTHERS);
## - README.md ("An Android build with baked shaders") gives a phone's values for the first ones;
## - real exports of a project of one material, made here (no GPU: nothing is baked, the check runs all the same): with
##   a computer's values the export names what differs and ends with status 1; as the README says it ends with 0; and so
##   does one without baked shaders.
## After an import:
##   Godot --headless --path client --script res://tests/test_baked_shaders.gd

const ADDON := "res://addons/office_tools/"
const PROJECT := "user://test_baked_shaders"
## Render settings with a phone's value that change no shader (Godot 4.7.2): sizes, sample counts and filters that the
## engine reads at run time.
const OTHERS: Array[String] = ["lights_and_shadows/directional_shadow/size",
	"lights_and_shadows/directional_shadow/soft_shadow_filter_quality", "lights_and_shadows/positional_shadow/atlas_size",
	"lights_and_shadows/positional_shadow/soft_shadow_filter_quality", "reflections/reflection_atlas/reflection_size",
	"reflections/sky_reflections/ggx_samples", "environment/glow/upscale_mode", "anti_aliasing/quality/use_taa"]

var checks := 0
var failed := 0
var _settings: Array = []


func _initialize() -> void:
	_settings = (load(ADDON + "baked_shaders.gd") as GDScript).get_script_constant_map()["SETTINGS"]
	_engine()
	_words()
	var lines := _readme()
	_exports(lines)
	print("test_baked_shaders: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		printerr("FAIL " + what)


func _engine() -> void:
	for p: Dictionary in ProjectSettings.get_property_list():
		var key := String(p["name"]).trim_prefix("rendering/")
		if key != p["name"] and key.ends_with(".mobile"):
			key = key.trim_suffix(".mobile")
			_check(key in _settings or key in OTHERS, ("rendering/%s has a phone's value, and this test does not know it: does it "
				+ "change a material's shader? Then it goes into SETTINGS (baked_shaders.gd) and the README, else into OTHERS") % key)
	for s: String in _settings:
		_check(ProjectSettings.get_setting("rendering/%s.mobile" % s) != ProjectSettings.get_setting("rendering/" + s),
			"%s has another value on phones" % s)


func _words() -> void:
	var plugin: GDScript = load(ADDON + "baked_shaders.gd")
	var app := {"renderer/rendering_method": "mobile", "a/b": false, "c": true}
	_check(plugin.call("why", app, app) == "", "the app's own values: the shaders fit")
	var why := String(plugin.call("why", {"renderer/rendering_method": "mobile", "a/b": true, "c": true}, app))
	_check(why.contains("a/b=false (here true)") and not why.contains("rendering_method") and not why.contains("c=true"),
		"names the one setting that differs, with the app's value: " + why)


## The lines for [rendering] that the README gives, as it gives them.
func _readme() -> PackedStringArray:
	var text := FileAccess.get_file_as_string(ProjectSettings.globalize_path("res://").path_join("README.md"))
	var part := text.get_slice("### An Android build with baked shaders", 1).get_slice("\n### ", 0)
	_check(part.contains("--rendering-method mobile"), "the README's export runs a phone's renderer")
	var lines := PackedStringArray()
	for s: String in _settings.slice(1):
		var line := "%s=%s" % [s, var_to_str(ProjectSettings.get_setting("rendering/%s.mobile" % s))]
		_check(part.contains("\n    %s\n" % line), "the README has the line %s" % line)
		lines.append(line)
	return lines


func _exports(lines: PackedStringArray) -> void:
	_project()
	_write("project.godot", _godot([]))
	var r := _export([], true)
	_check(r[0] == 1, "baked with a computer's values: status 1 (got %d)" % r[0])
	for s: String in _settings:
		_check(String(r[1]).contains(s + "="), "and it names %s" % s)
	r = _export(["--rendering-method", "mobile"], true)
	_check(r[0] == 1 and not String(r[1]).contains("rendering_method="), "a phone's renderer alone: status 1 (got %d)" % r[0])
	r = _export([], false)
	_check(r[0] == 0 and not String(r[1]).contains("baked shaders:"), "not baked: status 0 (got %d)" % r[0])
	_write("project.godot", _godot(lines))
	r = _export(["--rendering-method", "mobile"], true)
	_check(r[0] == 0 and not String(r[1]).contains("baked shaders:"), "as the README says: status 0 (got %d): %s" % [r[0], r[1]])
	_remove(ProjectSettings.globalize_path(PROJECT))


## A project of its own with this addon (and the one class of the app that the addon names).
func _project() -> void:
	_remove(ProjectSettings.globalize_path(PROJECT))
	DirAccess.make_dir_recursive_absolute(PROJECT.path_join("addons/office_tools"))
	for f in ["plugin.cfg", "plugin.gd", "pack_export.gd", "baked_shaders.gd"]:
		_write("addons/office_tools/" + f, FileAccess.get_file_as_string(ADDON + f))
	_write("warmer.gd", "class_name PipelineWarmer\nconst BUILD_ID := \"res://build_id.txt\"\n")
	_write("red.tres", "[gd_resource type=\"StandardMaterial3D\" format=3]\n\n[resource]\nalbedo_color = Color(0.8, 0.1, 0.1, 1)\n")


## With the app's own name: Godot makes a data folder for each project's name that it runs.
func _godot(lines: PackedStringArray) -> String:
	return ("config_version=5\n\n[application]\n\nconfig/name=\"%s\"\n\n[editor_plugins]\n\n"
		+ "enabled=PackedStringArray(\"res://addons/office_tools/plugin.cfg\")\n\n[rendering]\n\n%s\n") % [
		ProjectSettings.get_setting("application/config/name"), "\n".join(lines)]


## Exports the project's content for Android, with baked shaders or without: the status, and what Godot printed.
func _export(args: Array, baked: bool) -> Array:
	_write("export_presets.cfg", ("[preset.0]\n\nname=\"phone\"\nplatform=\"Android\"\nrunnable=false\ncustom_features=\"\"\n"
		+ "export_filter=\"all_resources\"\ninclude_filter=\"\"\nexclude_filter=\"\"\nexport_path=\"\"\n\n[preset.0.options]\n\n"
		+ "shader_baker/enabled=%s\n") % baked)
	var dir := ProjectSettings.globalize_path(PROJECT)
	var out: Array = []
	var status := OS.execute(OS.get_executable_path(), ["--headless"] + args + ["--path", dir, "--export-pack", "phone",
		dir.path_join("out.pck")], out, true)
	return [status, String(out[0]) if not out.is_empty() else ""]


func _write(path: String, text: String) -> void:
	var f := FileAccess.open(PROJECT.path_join(path), FileAccess.WRITE)
	f.store_string(text)
	f.close()


func _remove(dir: String) -> void:
	var d := DirAccess.open(dir)
	if d == null:
		return
	d.include_hidden = true   # .godot
	for sub in d.get_directories():
		_remove(dir.path_join(sub))
	for f in d.get_files():
		d.remove(f)
	DirAccess.remove_absolute(dir)
