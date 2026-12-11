extends RefCounted
## The key of a floor's light bake: hashes of everything a LightmapGI bake reads (addons/office_tools bakes it), so a
## builder keeps a bake only while it would come out the same (tools/build_stadium.gd stores the key as meta bake_key
## on the LightmapGI, next to light_data). Five hashes, so a builder can say what changed:
##   parts      every mesh instance the bake lights (static GI, shown): its place, its GI, shadow and layer settings,
##              and its mesh's file byte for byte (the faces and their lightmap UVs)
##   materials  the files of those meshes' materials, and of the pictures they use (with their import settings), byte
##              for byte: the bake reads their colours for the light they bounce (a material with no picture counts
##              without its texture filter, which has nothing to filter)
##   lights     every light the bake uses: the lamps with meta day_energy (the bake tool gives each its energy for each
##              time of day) and any other shown light with a bake mode: its type, place, colour, energies, range,
##              angle, attenuation, size, shadow, bake mode, cull mask and the bake tool's metas
##   lightmap   the LightmapGI's settings and its metas (bake_variants: each time of day's sun, sky and lamps)
##   baker      what bakes it: Godot's version, and the project's lightmapping settings that a bake reads (all of
##              rendering/lightmapping but how a bake is drawn at run time: BAKER_SKIP)
## Names and the order of nodes are left out, and so are the bake's own results (light_data, meta evening_data) and
## the key itself (meta bake_key). Numbers count to five decimals. A text file (TEXT_FILES: a material, a shader, a
## picture's import settings) counts with its line ends as LF, so a checkout with CRLF line ends gives the same key.
##   BakeKey.of(root) -> {parts, materials, lights, lightmap}   SHA-256 of each, in hex
##   BakeKey.of(root, read)          the same, with read(path) -> PackedByteArray for the files (tests change one)
##   BakeKey.changed(old, new)       what differs between two keys: [] when none; ["no key"] when `old` is none

const PARTS: Array[String] = ["parts", "materials", "lights", "lightmap", "baker"]
const MESH_PROPS: Array[String] = ["gi_mode", "cast_shadow", "gi_lightmap_texel_scale", "layers", "visible"]
const LIGHT_PROPS: Array[String] = ["light_color", "light_energy", "light_indirect_energy", "light_size",
	"light_angular_distance", "light_negative", "light_bake_mode", "light_cull_mask", "shadow_enabled", "visible"]
const OMNI_PROPS: Array[String] = ["omni_range", "omni_attenuation", "omni_shadow_mode"]
const SPOT_PROPS: Array[String] = ["spot_range", "spot_attenuation", "spot_angle", "spot_angle_attenuation"]
const LIGHT_METAS: Array[String] = ["day_energy", "evening_energy", "bake_only", "bake_static"]
const LIGHTMAP_PROPS: Array[String] = ["quality", "bounces", "bounce_indirect_energy", "directional",
	"use_texture_for_bounces", "interior", "use_denoiser", "denoiser_strength", "denoiser_range", "bias",
	"texel_scale", "max_texture_size", "supersampling", "supersampling_factor", "environment_mode",
	"environment_custom_color", "environment_custom_energy", "generate_probes_subdiv", "shadowmask_mode"]
## The LightmapGI's metas that are the bake's results or the key, not what the bake reads.
const LIGHTMAP_OUT: Array[String] = ["evening_data", "bake_key"]
## The project's lightmapping settings (under rendering/lightmapping/) that only change how a bake is drawn at run time.
const BAKER_SKIP: Array[String] = ["lightmap_gi/", "probe_capture/"]
## A material's settings that count only when it has a picture: the texture filter.
const NO_PICTURE_SKIP: PackedStringArray = ["texture_filter"]
## The files read as text: their CRLF line ends count as LF (a Windows checkout may have either).
const TEXT_FILES: Array[String] = ["tres", "tscn", "import", "gdshader", "gdshaderinc", "json", "cfg"]


static func of(root: Node, read := Callable()) -> Dictionary:
	if not read.is_valid():
		read = func(path: String) -> PackedByteArray: return FileAccess.get_file_as_bytes(path)
	var parts: Array[String] = []
	var mats := {}
	var lights: Array[String] = []
	var lightmap: Array[String] = []
	for n: Node in [root] + root.find_children("*", "", true, false):
		if n is MeshInstance3D and (n as MeshInstance3D).mesh != null \
				and (n as MeshInstance3D).gi_mode == GeometryInstance3D.GI_MODE_STATIC and _shown(root, n):
			var mi := n as MeshInstance3D
			parts.append("%s %s %s %s" % [_file_name(mi.mesh), _s(_place(root, mi)), _props(mi, MESH_PROPS),
				_mesh_hash(mi.mesh, read)])
			for s in mi.mesh.get_surface_count():
				var mat := mi.get_surface_override_material(s)
				if mat == null:
					mat = mi.material_override if mi.material_override != null else mi.mesh.surface_get_material(s)
				if mat != null:
					mats[_material(mat, read)] = true
		elif n is Light3D and _baked_light(root, n as Light3D):
			var l := n as Light3D
			var extra: Array[String] = []
			if l is OmniLight3D:
				extra = OMNI_PROPS
			elif l is SpotLight3D:
				extra = SPOT_PROPS
			var metas := PackedStringArray()
			for m: String in LIGHT_METAS:
				if l.has_meta(m):
					metas.append("%s=%s" % [m, _s(l.get_meta(m))])
			lights.append("%s %s %s %s %s" % [l.get_class(), _s(_place(root, l)), _props(l, LIGHT_PROPS),
				_props(l, extra), " ".join(metas)])
		elif n is LightmapGI:
			var lm := n as LightmapGI
			var metas := PackedStringArray()
			for m: StringName in lm.get_meta_list():
				if not String(m) in LIGHTMAP_OUT:
					metas.append("%s=%s" % [m, _s(lm.get_meta(m))])
			metas.sort()
			lightmap.append("%s %s %s" % [_s(_place(root, lm)), _props(lm, LIGHTMAP_PROPS), " ".join(metas)])
	var mat_lines: Array[String] = []
	mat_lines.assign(mats.keys())
	return {"parts": _hash(parts), "materials": _hash(mat_lines), "lights": _hash(lights), "lightmap": _hash(lightmap),
		"baker": _hash(baker())}


## What bakes a floor's light, as lines: Godot's version (major.minor.patch.status), and each of the project's
## lightmapping settings a bake reads, with its value.
static func baker() -> Array[String]:
	var v := Engine.get_version_info()
	var out: Array[String] = ["godot %d.%d.%d.%s" % [int(v["major"]), int(v["minor"]), int(v["patch"]), String(v["status"])]]
	for p: Dictionary in ProjectSettings.get_property_list():
		var n := String(p["name"])
		if n.begins_with("rendering/lightmapping/") and not BAKER_SKIP.any(func(s: String) -> bool:
				return n.trim_prefix("rendering/lightmapping/").begins_with(s)):
			out.append("%s=%s" % [n, _s(ProjectSettings.get_setting(n))])
	return out


static func changed(old: Dictionary, new: Dictionary) -> Array[String]:
	var out: Array[String] = []
	if old.is_empty():
		out.append("no key")
		return out
	for p in PARTS:
		if String(old.get(p, "")) != String(new.get(p, "")):
			out.append(p)
	return out


## Whether a bake uses this light: a lamp the bake tool sets for each time of day (meta day_energy), or a shown
## light with a bake mode.
static func _baked_light(root: Node, l: Light3D) -> bool:
	return l.has_meta("day_energy") or (l.light_bake_mode != Light3D.BAKE_DISABLED and _shown(root, l))


static func _shown(root: Node, n: Node) -> bool:
	var p := n
	while p != null and p != root:
		if p is Node3D and not (p as Node3D).visible:
			return false
		p = p.get_parent()
	return true


## Where a node is in `root`'s frame (the nodes need not be in a scene tree).
static func _place(root: Node, n: Node) -> Transform3D:
	var t := Transform3D.IDENTITY
	var p := n
	while p != null and p != root:
		if p is Node3D:
			t = (p as Node3D).transform * t
		p = p.get_parent()
	return t


static func _props(o: Object, names: Array[String]) -> String:
	var out := PackedStringArray()
	for p in names:
		out.append("%s=%s" % [p, _s(o.get(p))])
	return " ".join(out)


static func _file_name(r: Resource) -> String:
	return r.resource_path.get_file() if _has_file(r) else "(built in)"


static func _has_file(r: Resource) -> bool:
	return not r.resource_path.is_empty() and not r.resource_path.contains("::")


static func _mesh_hash(mesh: Mesh, read: Callable) -> String:
	if _has_file(mesh):
		return _file_hash(read, mesh.resource_path)
	var b := PackedByteArray()
	for s in mesh.get_surface_count():
		b.append_array(var_to_bytes(mesh.surface_get_arrays(s)))
	return _bytes_hash(b)


## A material as the key sees it: its file's bytes (or its settings when it has no file), and the files it uses (its
## pictures with their import settings, a shader, a next pass). A material with no picture counts without its texture
## filter (NO_PICTURE_SKIP): with nothing to filter, the filter changes no colour the bake reads.
static func _material(mat: Material, read: Callable) -> String:
	var uses := ""
	var pictures := false
	for p: Dictionary in mat.get_property_list():
		if int(p["type"]) != TYPE_OBJECT:
			continue
		var r: Variant = mat.get(String(p["name"]))
		pictures = pictures or r is Texture
		if r is Material:
			uses += " %s=(%s)" % [p["name"], _material(r as Material, read)]
		elif r is Resource and _has_file(r as Resource):
			var path := (r as Resource).resource_path
			uses += " %s=%s" % [p["name"], _file_hash(read, path)]
			if FileAccess.file_exists(path + ".import"):
				uses += " " + _file_hash(read, path + ".import")
	var settings := ""
	if _has_file(mat):
		settings = _file_hash(read, mat.resource_path, PackedStringArray() if pictures else NO_PICTURE_SKIP)
	else:
		var m := mat
		if not pictures:
			m = mat.duplicate()
			for prop: String in NO_PICTURE_SKIP:
				if prop in m:
					m.set(prop, ClassDB.class_get_property_default_value(m.get_class(), prop))
		settings = _bytes_hash(var_to_str(m).to_utf8_buffer())
	return "%s %s%s" % [_file_name(mat), settings, uses]


## A file's hash: its bytes as read(path) gives them, a text file's (TEXT_FILES) with CRLF line ends as LF and without
## the lines that set one of the settings `skip` ("<setting> = <value>").
static func _file_hash(read: Callable, path: String, skip := PackedStringArray()) -> String:
	var b: PackedByteArray = read.call(path)
	if path.get_extension().to_lower() in TEXT_FILES and (b.find(13) >= 0 or not skip.is_empty()):
		var text := b.get_string_from_utf8().replace("\r\n", "\n")
		if not skip.is_empty():
			var kept := PackedStringArray()
			for line: String in text.split("\n"):
				if not Array(skip).any(func(s: String) -> bool: return line.begins_with(s + " = ")):
					kept.append(line)
			text = "\n".join(kept)
		b = text.to_utf8_buffer()
	return _bytes_hash(b)


## SHA-256 of the bytes, in hex (of no bytes too: an empty list or file is hashed without an update, which would log an
## engine error).
static func _bytes_hash(b: PackedByteArray) -> String:
	var h := HashingContext.new()
	h.start(HashingContext.HASH_SHA256)
	if not b.is_empty():
		h.update(b)
	return h.finish().hex_encode()


static func _hash(lines: Array[String]) -> String:
	var sorted := lines.duplicate()
	sorted.sort()
	return _bytes_hash("\n".join(PackedStringArray(sorted)).to_utf8_buffer())


## A value in text, numbers to five decimals (a saved and loaded scene gives the same text as the one built).
static func _s(v: Variant) -> String:
	match typeof(v):
		TYPE_FLOAT:
			var f := float(v)
			return "0" if absf(f) < 0.000005 else "%.5f" % f
		TYPE_VECTOR2:
			return _s([v.x, v.y])
		TYPE_VECTOR3:
			return _s([v.x, v.y, v.z])
		TYPE_VECTOR4, TYPE_QUATERNION:
			return _s([v.x, v.y, v.z, v.w])
		TYPE_COLOR:
			return _s([v.r, v.g, v.b, v.a])
		TYPE_BASIS:
			return _s([v.x, v.y, v.z])
		TYPE_TRANSFORM3D:
			return _s([v.basis, v.origin])
		TYPE_DICTIONARY:
			var keys: Array = (v as Dictionary).keys()
			keys.sort_custom(func(a: Variant, b: Variant) -> bool: return str(a) < str(b))
			var out := PackedStringArray()
			for k: Variant in keys:
				out.append("%s:%s" % [str(k), _s(v[k])])
			return "{%s}" % ",".join(out)
		TYPE_OBJECT:
			if v == null:
				return "null"
			return (v as Resource).resource_path if v is Resource else str(v)
		TYPE_NIL:
			return "null"
	if typeof(v) >= TYPE_ARRAY:
		var out := PackedStringArray()
		for e: Variant in v:
			out.append(_s(e))
		return "[%s]" % ",".join(out)
	return str(v)
