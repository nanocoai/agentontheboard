@tool
extends EditorPlugin
## Registers the Android export plugin (export_plugin.gd). It does nothing for other platforms.

const AndroidExport := preload("res://addons/agent_office_android/export_plugin.gd")

var _export: EditorExportPlugin


func _enter_tree() -> void:
	_export = AndroidExport.new()
	add_export_plugin(_export)


func _exit_tree() -> void:
	if _export:
		remove_export_plugin(_export)
		_export = null
