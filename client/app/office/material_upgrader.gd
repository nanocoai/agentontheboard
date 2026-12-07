@tool
class_name MaterialUpgrader
extends Node3D
## Put on the root of a floor scene. On load (editor and game) it swaps each baked glTF material for the pack's
## full PBR material of the same name, keeping the baked texture tiling, so a light bake in the editor sees the
## same materials as the game. Unknown names keep their baked material, upgraded with PBR defaults.

@export_dir var materials_dir := "res://packs/default/materials"
## Extra name -> material path entries (exact baked material name), checked before materials_dir.
@export var overrides: Dictionary = {}
## Baked material names that contain one of these keys use that template (e.g. "glass" -> glass.tres).
@export var templates: Dictionary = {}

static var _cache: Dictionary = {}


func _ready() -> void:
	upgrade(self)


func upgrade(root: Node) -> void:
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var src := mi.mesh.surface_get_material(s)
			if src == null:
				continue
			var up := _upgraded(src)
			if up:
				mi.set_surface_override_material(s, up)


func _upgraded(src: Material) -> Material:
	var key := src.resource_name
	var uv := Vector3.ONE
	var off := Vector3.ZERO
	var tint := Color.WHITE
	if src is BaseMaterial3D:
		var b := src as BaseMaterial3D
		uv = b.uv1_scale
		off = b.uv1_offset
		tint = b.albedo_color
	var ck := "%s|%s|%s|%s" % [materials_dir, key, uv, off]
	if _cache.has(ck):
		return _cache[ck]
	var path := ""
	if overrides.has(key):
		path = String(overrides[key])
	else:
		var direct := materials_dir.path_join(key + ".tres")
		if ResourceLoader.exists(direct):
			path = direct
		else:
			for t: String in templates:
				if key.contains(t):
					path = String(templates[t])
					break
	var out: BaseMaterial3D
	if not path.is_empty() and ResourceLoader.exists(path):
		out = (load(path) as BaseMaterial3D).duplicate() as BaseMaterial3D
		out.uv1_scale = uv
		out.uv1_offset = off
		if key.begins_with("paint_") or key.contains("_tint"):
			out.albedo_color = tint
	elif src is BaseMaterial3D:
		out = (src as BaseMaterial3D).duplicate() as BaseMaterial3D
		out.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
		out.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	else:
		return null
	out.resource_name = key
	_cache[ck] = out
	return out
