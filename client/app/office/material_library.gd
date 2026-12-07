class_name MaterialLibrary
extends RefCounted
## Turns the plain materials of a baked office into full PBR materials, by name. The office bake names every
## material after what it is:
##   <slug>[_tint_<hex>]                 a CC0 texture set from the pack (wood, plaster, fabric…), optionally tinted
##   paint_<hex>_rough<NN>[_metal<NN>][_glow_<hex>_e<N>]   painted surface
##   metal_<hex>_rough<NN>               bare metal
##   fabric_<hex>_rough<NN>              cloth (gets a linen weave)
##   glow_<hex>_e<N>[p<N>]               lamp shades, bulbs, LED strips (emissive; brighter in the evening)
##   glass[_front]_<hex>_op<NN>          glass with NN % opacity
##   canvas_<name> / screen_<name>       textures drawn by the bake (rugs, art, screens): kept, with PBR settings
## Used at build time by tools/build_floors.gd (results are saved into the floor scene, so packs stay data-only),
## and by MaterialUpgrader for previews.

const GROUP_GLOW := "office_glow"       ## emissive materials the evening brightens (lamp shades x(1 + 1.4m))
const GROUP_SCREEN := "office_screens"  ## screens (x(1 + 0.4m) in the evening)

var materials_dir := "res://packs/default/materials"
var detail_plaster: Texture2D           ## micro normal for rough paint
var detail_linen_normal: Texture2D
var detail_linen_arm: Texture2D
var mobile := false
var _cache: Dictionary = {}
var _re_tint := RegEx.create_from_string("^(.+)_tint_([0-9a-fA-F]{6})$")
var _re_num := RegEx.create_from_string("^(rough|metal|op|e)(\\d+)(?:p(\\d+))?$")


func _init(dir := "res://packs/default/materials") -> void:
	materials_dir = dir
	var src := dir.get_base_dir().path_join("assets/textures")
	detail_plaster = _tex(src.path_join("white_plaster_rough_01/white_plaster_rough_01_nor_gl_1k.jpg"))
	detail_linen_normal = _tex(src.path_join("rough_linen/rough_linen_nor_gl_1k.jpg"))
	detail_linen_arm = _tex(src.path_join("rough_linen/rough_linen_arm_1k.jpg"))


static func _tex(p: String) -> Texture2D:
	return load(p) as Texture2D if ResourceLoader.exists(p) else null


## Upgraded material for a baked one (null: keep the baked material). Results are shared per name and tiling.
func upgrade(src: Material) -> Material:
	if not (src is BaseMaterial3D):
		return null
	var b := src as BaseMaterial3D
	var key := String(src.resource_name)
	var ck := "%s|%s|%s" % [key, b.uv1_scale, b.uv1_offset]
	if _cache.has(ck):
		return _cache[ck]
	var out := _make(key, b)
	if out:
		out.resource_name = key
	_cache[ck] = out
	return out


func _make(key: String, b: BaseMaterial3D) -> BaseMaterial3D:
	var tint := Color.WHITE
	var slug := key
	var m := _re_tint.search(key)
	if m:
		slug = m.get_string(1)
		tint = Color.html(m.get_string(2))
	var lib := materials_dir.path_join(slug + ".tres")
	if ResourceLoader.exists(lib):
		var t := (load(lib) as BaseMaterial3D).duplicate() as BaseMaterial3D
		t.uv1_scale = b.uv1_scale
		t.uv1_offset = b.uv1_offset
		t.albedo_color = tint
		return t
	var parts := key.split("_")
	match parts[0]:
		"paint", "metal", "fabric":
			return _surface(parts, b)
		"glow":
			return _glow(parts, b)
		"glass":
			return _glass(parts, b)
		"canvas":
			return _canvas(key, b)
		"screen":
			return _screen(b)
	return _generic(b)


func _nums(parts: PackedStringArray, from: int) -> Dictionary:
	# "rough85" -> {rough: 0.85}; "e2p2" -> {e: 2.2}; "op50" -> {op: 0.5}; "metal10" -> {metal: 0.1}
	var out := {}
	for i in range(from, parts.size()):
		var mm := _re_num.search(parts[i])
		if mm == null:
			continue
		var whole := mm.get_string(2)
		var frac := mm.get_string(3)
		var v := float(whole + ("." + frac if not frac.is_empty() else ""))
		var k := mm.get_string(1)
		out[k] = v if k == "e" else v / 100.0
	return out


func _surface(parts: PackedStringArray, b: BaseMaterial3D) -> BaseMaterial3D:
	var s := StandardMaterial3D.new()
	var kind := parts[0]
	var col := Color.html(parts[1]) if parts.size() > 1 and parts[1].is_valid_hex_number() else b.albedo_color
	var glow_at := parts.find("glow")
	var n := _nums(parts, 2)
	s.albedo_color = col
	s.roughness = float(n.get("rough", 0.6))
	s.metallic = 1.0 if kind == "metal" else float(n.get("metal", 0.0))
	s.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if b.albedo_texture:
		s.albedo_texture = b.albedo_texture
		s.uv1_scale = b.uv1_scale
		s.uv1_offset = b.uv1_offset
	if kind == "fabric" and detail_linen_normal and not mobile:
		# cloth: a fine linen weave, world triplanar so it needs no UVs
		s.normal_enabled = true
		s.normal_texture = detail_linen_normal
		s.normal_scale = 0.6
		s.roughness = clampf(s.roughness, 0.75, 1.0)
		s.uv1_triplanar = true
		s.uv1_world_triplanar = true
		s.uv1_scale = Vector3.ONE * 2.2
		s.uv1_triplanar_sharpness = 2.0
		s.rim_enabled = true      # soft sheen at grazing angles
		s.rim = 0.25
		s.rim_tint = 0.7
	elif kind == "paint" and s.roughness >= 0.6 and detail_plaster and not mobile and b.albedo_texture == null:
		# matte paint: a faint plaster grain breaks up the flat colour
		s.normal_enabled = true
		s.normal_texture = detail_plaster
		s.normal_scale = 0.22
		s.uv1_triplanar = true
		s.uv1_world_triplanar = true
		s.uv1_scale = Vector3.ONE * 0.9
	elif kind == "paint" and s.roughness < 0.35:
		# lacquer and gloss: a thin clear coat
		s.clearcoat_enabled = true
		s.clearcoat = 0.35
		s.clearcoat_roughness = clampf(s.roughness, 0.05, 0.3)
	if kind == "metal":
		s.roughness = clampf(s.roughness, 0.18, 0.9)
		s.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	if glow_at >= 0 and glow_at + 1 < parts.size():
		var g := _nums(parts, glow_at + 2)
		s.emission_enabled = true
		s.emission = Color.html(parts[glow_at + 1]) if parts[glow_at + 1].is_valid_hex_number() else col
		s.emission_energy_multiplier = float(g.get("e", 1.0))
	return s


func _glow(parts: PackedStringArray, b: BaseMaterial3D) -> BaseMaterial3D:
	var s := StandardMaterial3D.new()
	var col := Color.html(parts[1]) if parts.size() > 1 and parts[1].is_valid_hex_number() else b.albedo_color
	var n := _nums(parts, 2)
	s.albedo_color = col
	s.emission_enabled = true
	s.emission = col
	s.emission_energy_multiplier = float(n.get("e", 1.5))
	s.roughness = 0.5
	s.set_meta("evening_gain", 1.4)
	s.set_meta("base_energy", s.emission_energy_multiplier)
	return s


func _glass(parts: PackedStringArray, b: BaseMaterial3D) -> BaseMaterial3D:
	var s := StandardMaterial3D.new()
	var i := 1
	if parts.size() > 1 and parts[1] == "front":
		i = 2
	var tail := parts.slice(i)
	var col := Color.WHITE
	for t in tail:
		if t.length() == 6 and t.is_valid_hex_number():
			col = Color.html(t)
	var n := _nums(parts, i)
	var op := float(n.get("op", 0.3))
	s.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS if op > 0.6 else BaseMaterial3D.TRANSPARENCY_ALPHA
	s.albedo_color = Color(col.r, col.g, col.b, clampf(op, 0.04, 1.0))
	s.roughness = 0.06
	s.metallic = 0.0
	s.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	s.cull_mode = BaseMaterial3D.CULL_DISABLED
	if b.albedo_texture:
		s.albedo_texture = b.albedo_texture
		s.uv1_scale = b.uv1_scale
		s.uv1_offset = b.uv1_offset
	if b.shading_mode == BaseMaterial3D.SHADING_MODE_UNSHADED:
		s.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return s


func _canvas(key: String, b: BaseMaterial3D) -> BaseMaterial3D:
	var s := b.duplicate() as BaseMaterial3D
	s.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if s.shading_mode == BaseMaterial3D.SHADING_MODE_UNSHADED:
		return s   # sky, city and clouds outside the window stay unlit
	s.metallic = 0.0
	if key.contains("rug") or key.contains("turf") or key.contains("fence") or key.contains("net"):
		s.roughness = 0.95
		if detail_linen_normal and not mobile and key.contains("rug"):
			s.normal_enabled = true
			s.normal_texture = detail_linen_normal
			s.normal_scale = 0.8
			s.uv2_triplanar = false
	elif key.contains("wood"):
		s.roughness = 0.55
	elif key.contains("art") or key.contains("keys"):
		s.roughness = 0.45
	else:
		s.roughness = 0.7
	return s


func _screen(b: BaseMaterial3D) -> BaseMaterial3D:
	var s := b.duplicate() as BaseMaterial3D
	s.emission_enabled = true
	s.emission_texture = b.albedo_texture
	s.emission = Color.WHITE
	s.emission_energy_multiplier = 0.9
	s.roughness = 0.12
	s.metallic = 0.0
	s.set_meta("evening_gain", 0.4)
	s.set_meta("base_energy", 0.9)
	return s


func _generic(b: BaseMaterial3D) -> BaseMaterial3D:
	var s := b.duplicate() as BaseMaterial3D
	s.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	s.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return s


## Apply upgrades to every mesh under root (surface override materials). Returns how many surfaces changed.
func apply(root: Node) -> int:
	var n := 0
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		for i in mi.mesh.get_surface_count():
			var src := mi.mesh.surface_get_material(i)
			if src == null:
				continue
			var up := upgrade(src)
			if up:
				mi.set_surface_override_material(i, up)
				n += 1
	return n
