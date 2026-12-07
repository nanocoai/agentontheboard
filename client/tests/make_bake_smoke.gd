extends SceneTree
## Writes a tiny room scene with a light and a LightmapGI, to smoke-test the office_tools bake plugin:
##   Godot --headless --path client --script res://tests/make_bake_smoke.gd
##   Godot --editor --path client -- --bake-lightmaps=res://tests/bake_smoke.tscn --bake-timeout=300


func _init() -> void:
	var root := Node3D.new()
	root.name = "BakeSmoke"
	var parts := [
		[Vector3(8, 0.2, 8), Vector3(0, -0.1, 0)], [Vector3(8, 3, 0.2), Vector3(0, 1.5, -4)],
		[Vector3(0.2, 3, 8), Vector3(-4, 1.5, 0)], [Vector3(1, 1, 1), Vector3(0.5, 0.5, 0.3)],
	]
	for i in parts.size():
		var mi := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = parts[i][0]
		bm.add_uv2 = true
		bm.uv2_padding = 4.0
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.8, 0.75, 0.7) if i < 3 else Color(0.9, 0.3, 0.2)
		bm.material = mat
		mi.mesh = bm
		mi.position = parts[i][1]
		mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		mi.name = "Part%d" % i
		root.add_child(mi)
	var l := OmniLight3D.new()
	l.name = "Lamp"
	l.position = Vector3(1.5, 2.2, 1.5)
	l.omni_range = 9.0
	l.light_energy = 2.0
	l.shadow_enabled = true
	l.light_bake_mode = Light3D.BAKE_STATIC
	root.add_child(l)
	var lm := LightmapGI.new()
	lm.name = "LightmapGI"
	lm.quality = LightmapGI.BAKE_QUALITY_LOW
	lm.bounces = 2
	root.add_child(lm)
	for c in root.get_children():
		c.owner = root
	var ps := PackedScene.new()
	ps.pack(root)
	print("save: ", error_string(ResourceSaver.save(ps, "res://tests/bake_smoke.tscn")))
	root.free()
	quit()
