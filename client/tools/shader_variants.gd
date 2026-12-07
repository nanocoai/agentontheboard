extends SceneTree
## Counts the distinct shaders a set of scenes needs. Each distinct shader costs a full compile of Godot's scene
## shader on a machine's first run (about a second or more each on Metal), so fewer variants = a faster first start.
## A StandardMaterial3D's shader depends on its modes, flags and which texture slots are set, not on its colours or
## numbers; this groups materials by exactly those (an approximation of Godot's own shader key).
##   Godot --headless --path client --script res://tools/shader_variants.gd -- res://a.tscn res://b.glb ... [--list]

var groups: Dictionary = {}   ## signature -> {count, example}


func _init() -> void:
	var list := false
	for a in OS.get_cmdline_user_args():
		if a == "--list":
			list = true
			continue
		var ps := load(a) as PackedScene
		if ps == null:
			printerr("cannot load %s" % a)
			continue
		var root := ps.instantiate()
		_walk(root, a.get_file())
		root.free()
	var keys := groups.keys()
	keys.sort_custom(func(x: String, y: String) -> bool: return int(groups[x]["count"]) > int(groups[y]["count"]))
	print("distinct shaders: %d" % keys.size())
	if list:
		for k: String in keys:
			print("%4d  %s  e.g. %s" % [groups[k]["count"], k, groups[k]["example"]])
	quit()


func _walk(n: Node, where: String) -> void:
	if n is GeometryInstance3D:
		var g := n as GeometryInstance3D
		if g.material_override:
			_add(g.material_override, "%s:%s (override)" % [where, n.name])
		if n is MeshInstance3D and (n as MeshInstance3D).mesh:
			var mi := n as MeshInstance3D
			for i in mi.mesh.get_surface_count():
				var m := mi.get_surface_override_material(i)
				if m == null:
					m = mi.mesh.surface_get_material(i)
				if m and g.material_override == null:
					_add(m, "%s:%s/%d" % [where, n.name, i])
	for c in n.get_children():
		_walk(c, where)


func _add(m: Material, example: String) -> void:
	var sig := _signature(m)
	if not groups.has(sig):
		groups[sig] = {"count": 0, "example": example}
	groups[sig]["count"] += 1
	if m.next_pass:
		_add(m.next_pass, example + " (next pass)")


func _signature(m: Material) -> String:
	if m is ShaderMaterial:
		var sh := (m as ShaderMaterial).shader
		return "shader:" + (sh.resource_path if sh and sh.resource_path != "" else str(sh.get_instance_id() if sh else 0))
	var parts := PackedStringArray([m.get_class()])
	for p: Dictionary in m.get_property_list():
		var name := String(p["name"])
		if name.begins_with("resource_") or name in ["script", "render_priority", "next_pass"]:
			continue
		var t := int(p["type"])
		var v: Variant = m.get(name)
		if t == TYPE_BOOL:
			if v:
				parts.append(name)
		elif t == TYPE_INT:
			parts.append("%s=%d" % [name, v])
		elif t == TYPE_OBJECT:
			if v != null:
				parts.append(name + "*")
	return " ".join(parts)
