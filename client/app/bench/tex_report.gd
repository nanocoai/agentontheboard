class_name TexReport
extends RefCounted
## GPU memory of the textures a scene uses: every texture in the materials of every mesh (StandardMaterial3D slots,
## ShaderMaterial parameters, next passes), plus lightmaps and the sky, with size, format, mip levels and bytes as
## the GPU holds them. Render targets (the screen buffers, shadow maps, effect buffers) are not in this list; the
## total of this list subtracted from Godot's texture memory monitor is roughly what they take.


## Rows sorted by bytes, largest first: {path, width, height, layers, mipmaps, format, bytes, users}.
static func report(root: Node) -> Array:
	var seen: Dictionary = {}   ## texture instance id -> row
	_walk(root, seen)
	var rows := seen.values()
	rows.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a["bytes"]) > int(b["bytes"]))
	return rows


static func _walk(n: Node, seen: Dictionary) -> void:
	if n is GeometryInstance3D:
		var g := n as GeometryInstance3D
		if g.material_override:
			_material(g.material_override, seen)
		if g.material_overlay:
			_material(g.material_overlay, seen)
		if n is MeshInstance3D and (n as MeshInstance3D).mesh:
			var mi := n as MeshInstance3D
			for i in mi.mesh.get_surface_count():
				var m := mi.get_surface_override_material(i)
				if m == null:
					m = mi.mesh.surface_get_material(i)
				if m:
					_material(m, seen)
	elif n is LightmapGI:
		var data := (n as LightmapGI).light_data
		if data:
			for t in data.lightmap_textures:
				_texture(t, seen)
			for t in data.shadowmask_textures:
				_texture(t, seen)
	elif n is WorldEnvironment:
		var env := (n as WorldEnvironment).environment
		if env and env.sky and env.sky.sky_material:
			_material(env.sky.sky_material, seen)
	for c in n.get_children():
		_walk(c, seen)


static func _material(m: Material, seen: Dictionary) -> void:
	for p: Dictionary in m.get_property_list():
		if int(p["type"]) != TYPE_OBJECT:
			continue
		var v: Variant = m.get(String(p["name"]))
		if v is Texture:
			_texture(v, seen)
	if m is ShaderMaterial and (m as ShaderMaterial).shader:
		for u: Dictionary in (m as ShaderMaterial).shader.get_shader_uniform_list():
			var v: Variant = (m as ShaderMaterial).get_shader_parameter(String(u["name"]))
			if v is Texture:
				_texture(v, seen)
	if m.next_pass:
		_material(m.next_pass, seen)


static func _texture(t: Texture, seen: Dictionary) -> void:
	if t == null:
		return
	var id := t.get_instance_id()
	if seen.has(id):
		seen[id]["users"] += 1
		return
	var row := {"path": t.resource_path, "class": t.get_class(), "users": 1, "width": 0, "height": 0, "layers": 1,
		"mipmaps": 1, "format": "", "bytes": 0}
	var rd := RenderingServer.get_rendering_device()
	var rid := RenderingServer.texture_get_rd_texture(t.get_rid()) if rd else RID()
	if rd and rid.is_valid():
		var f: RDTextureFormat = rd.texture_get_format(rid)
		row["width"] = f.width
		row["height"] = f.height
		row["layers"] = maxi(1, f.array_layers) * maxi(1, f.depth)
		row["mipmaps"] = f.mipmaps
		row["format"] = _format_name(f.format)
		row["bytes"] = _bytes(f)
	elif t is Texture2D:
		row["width"] = (t as Texture2D).get_width()
		row["height"] = (t as Texture2D).get_height()
	seen[id] = row


## Bytes of all mip levels and layers: block-compressed formats use 4x4 blocks of 8 or 16 bytes.
static func _bytes(f: RDTextureFormat) -> int:
	var block := _block_bytes(f.format)
	var per_px := _pixel_bytes(f.format)
	var total := 0
	var w := f.width
	var h := f.height
	for _i in maxi(1, f.mipmaps):
		if block > 0:
			total += int(ceil(w / 4.0)) * int(ceil(h / 4.0)) * block
		else:
			total += w * h * per_px
		w = maxi(1, w >> 1)
		h = maxi(1, h >> 1)
	return total * maxi(1, f.array_layers) * maxi(1, f.depth)


static func _block_bytes(fmt: int) -> int:
	var n := _format_name(fmt)
	if n.begins_with("DATA_FORMAT_BC1") or n.begins_with("DATA_FORMAT_BC4") or n.begins_with("DATA_FORMAT_ETC2_R8G8B8_") \
			or n.begins_with("DATA_FORMAT_EAC_R11_"):
		return 8
	if n.begins_with("DATA_FORMAT_BC") or n.begins_with("DATA_FORMAT_ETC2") or n.begins_with("DATA_FORMAT_EAC") \
			or n.begins_with("DATA_FORMAT_ASTC_4x4"):
		return 16
	return 0


static func _pixel_bytes(fmt: int) -> int:
	var n := _format_name(fmt)
	if "R32G32B32A32" in n:
		return 16
	if "R16G16B16A16" in n or "R32G32_" in n:
		return 8
	if "R8G8B8A8" in n or "B8G8R8A8" in n or "R16G16_" in n or "R32_" in n or "A2B10G10R10" in n or "B10G11R11" in n \
			or "E5B9G9R9" in n or "D32" in n or "D24" in n:
		return 4
	if "R8G8_" in n or "R16_" in n or "D16" in n:
		return 2
	return 1


static func _format_name(fmt: int) -> String:
	return ClassDB.class_get_enum_constants("RenderingDevice", "DataFormat")[fmt] if fmt >= 0 and fmt < ClassDB.class_get_enum_constants("RenderingDevice", "DataFormat").size() else str(fmt)
