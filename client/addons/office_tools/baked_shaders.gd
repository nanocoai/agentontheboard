@tool
extends EditorExportPlugin
## Whether the shaders that an export bakes fit the app's devices. Godot writes a material's shader for the render
## settings it runs with, and looks a baked shader up by that text. The shader baker takes the text from the editor that
## exports, and a phone has other values than a computer for SETTINGS: an editor with a computer's values bakes shaders
## that no phone finds, says that it baked them, and the phone compiles them all at its first start. So the editor needs
## the device's values for such an export (client/README.md, "An Android build with baked shaders").
## With other values a debug build gets a warning, and a release build an error: from the command line it ends with
## status 1 (plugin.gd). Tests: tests/test_baked_shaders.gd.

## The render settings (under rendering/) that change every material's shader and have another value on phones: the
## renderer, and two that change the shader's text (Godot 4.7.2). The others with a phone's value change no shader
## (tests/test_baked_shaders.gd lists them, and fails when a newer Godot has one more).
const SETTINGS: Array[String] = ["renderer/rendering_method", "reflections/sky_reflections/texture_array_reflections",
	"shading/overrides/force_lambert_over_burley"]

## Why the baked shaders of the last release export do not fit the app; empty when they do, or when it baked none.
var misfit := ""
var _editor := {}   ## SETTINGS, as this editor runs


func _get_name() -> String:
	return "AgentOfficeBakedShaders"


func _export_begin(features: PackedStringArray, is_debug: bool, _path: String, _flags: int) -> void:
	misfit = ""
	if not "shader_baker" in features:
		return
	var app := {}
	for s in SETTINGS:
		_editor[s] = ProjectSettings.get_setting_with_override("rendering/" + s)
		app[s] = get_export_preset().get_project_setting("rendering/" + s)
	_editor[SETTINGS[0]] = RenderingServer.get_current_rendering_method()   # --rendering-method changes no setting
	var text := why(_editor, app)
	if text.is_empty():
		return
	get_export_platform().add_message(EditorExportPlatform.EXPORT_MESSAGE_WARNING if is_debug
		else EditorExportPlatform.EXPORT_MESSAGE_ERROR, "Baked shaders", text)
	if not is_debug:
		misfit = text


## What to change so that the shaders an editor bakes (`editor`: its SETTINGS) fit an app with the values `app`; empty
## when they fit.
static func why(editor: Dictionary, app: Dictionary) -> String:
	var other := PackedStringArray()
	for s: String in app:
		if editor.get(s) != app[s]:
			other.append("%s=%s (here %s)" % [s, var_to_str(app[s]), var_to_str(editor.get(s))])
	if other.is_empty():
		return ""
	return ("the app finds none of its materials' shaders baked, and compiles them all at its first start. For this export "
		+ "the editor needs the app's render settings: %s. client/README.md says how: \"An Android build with baked shaders\"."
		% ", ".join(other))


## Godot keeps what it baked for a file (.godot/exported/<hash>) and bakes the file again only when it has changed. With
## the editor's SETTINGS in that hash, an export after the settings changed bakes every material again.
func _begin_customize_resources(_platform: EditorExportPlatform, features: PackedStringArray) -> bool:
	return "shader_baker" in features


func _get_customization_configuration_hash() -> int:
	return hash(_editor)


func _customize_resource(_resource: Resource, _path: String) -> Resource:
	return null   # every resource as it is
