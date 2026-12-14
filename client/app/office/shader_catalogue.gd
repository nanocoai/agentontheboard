class_name ShaderCatalogue
extends Resource
## One material of each kind the app draws with, saved so that the export bakes their shaders too (decision 82).
##
## The export's shader baker compiles, ahead, the shaders of the materials in the exported files. The office makes
## most of the materials it draws with in code (the characters' upgraded ones, the labels', the dressing's, the sky's,
## the faces'), and a first start compiled each of those shaders when it first drew it: Godot updates a new material
## only once its shader is compiled, and the frame waits for that. The materials here have the same shaders as the
## ones the app makes (the same modes, flags and texture slots set; empty pictures), so the shaders are in the export.
## Made by tools/shader_catalogue.tscn from the demo office and the clubs' demos; tests/test_shader_catalogue.tscn fails
## when one of them draws a kind of material this does not list.

const PATH := "res://app/office/shader_catalogue.tres"

@export var materials: Array[Material] = []

static var _blank: PlaceholderTexture2D


## What decides a material's shader: a ShaderMaterial's shader (its file, or the code of one made in code), else the
## material's kind (PipelineWarmer.signature: its class, modes, flags and which texture slots are set).
static func key(m: Material) -> String:
	if m is ShaderMaterial:
		var sh := (m as ShaderMaterial).shader
		if sh == null:
			return "shader:none"
		return "shader:" + (sh.resource_path if _is_file(sh) else sh.code.md5_text())
	return PipelineWarmer.signature(m)


## key -> one material, for every material drawn under the roots and the materials Godot makes for their labels, with
## each material's next passes.
static func kinds_under(roots: Array) -> Dictionary:
	var out := {}
	var todo: Array[Node] = []
	todo.assign(roots)
	while not todo.is_empty():
		var n: Node = todo.pop_back()
		todo.append_array(n.get_children(true))
		add_kinds(out, materials_of(n))
	return out


## Adds the materials (and their next passes) to `kinds` (key -> material), one per key.
static func add_kinds(kinds: Dictionary, mats: Array) -> void:
	for m: Material in mats:
		var depth := 0
		while m != null and depth < 8:
			var k := key(m)
			if not kinds.has(k):
				kinds[k] = m
			m = m.next_pass
			depth += 1


## The materials a node draws with: a mesh's (each surface's, as drawn, and the overlay), a multimesh's and particles'
## (their meshes', and the particles' own), a label's (as Godot makes them), the sky's, and a 2D item's.
static func materials_of(n: Node) -> Array[Material]:
	var out: Array[Material] = []
	var meshes: Array[Mesh] = []
	if n is Label3D:
		out.append_array(PipelineWarmer.label_materials(n as Label3D))
	if n is GeometryInstance3D:
		out.append((n as GeometryInstance3D).material_overlay)
	if n is MeshInstance3D:
		var mi := n as MeshInstance3D
		if mi.mesh != null:
			for s in mi.mesh.get_surface_count():
				out.append(mi.get_active_material(s))
	elif n is GeometryInstance3D and (n as GeometryInstance3D).material_override != null:
		out.append((n as GeometryInstance3D).material_override)
	elif n is MultiMeshInstance3D and (n as MultiMeshInstance3D).multimesh != null:
		meshes.append((n as MultiMeshInstance3D).multimesh.mesh)
	elif n is CPUParticles3D:
		meshes.append((n as CPUParticles3D).mesh)
	if n is GPUParticles3D:
		var gp := n as GPUParticles3D
		out.append(gp.process_material)
		if gp.material_override == null:
			for i in gp.draw_passes:
				meshes.append(gp.get_draw_pass_mesh(i))
	for mesh: Mesh in meshes:
		if mesh != null:
			for s in mesh.get_surface_count():
				out.append(mesh.surface_get_material(s))
	if n is WorldEnvironment and (n as WorldEnvironment).environment != null:
		var sky := (n as WorldEnvironment).environment.sky
		if sky != null:
			out.append(sky.sky_material)
	if n is CanvasItem:
		out.append((n as CanvasItem).material)
	var kept: Array[Material] = []
	for m: Material in out:
		if m != null:
			kept.append(m)
	return kept


## A copy to save: the same shader and nothing else. For a ShaderMaterial its shader (its file, or a copy of a shader
## made in code), without parameters. For other materials a new one of the same class with the same modes, flags and
## texture slots set (empty pictures; gradients and curves empty too) and none of the colours and numbers, which are
## the shader's inputs: so the file stays the same while the office's colours change. No next pass (next passes are
## listed on their own).
static func copy_of(m: Material) -> Material:
	if m is ShaderMaterial:
		var sm := ShaderMaterial.new()
		var sh := (m as ShaderMaterial).shader
		if sh != null and not _is_file(sh):
			var own := Shader.new()
			own.code = sh.code
			sh = own
		sm.shader = sh
		return sm
	var c := ClassDB.instantiate(m.get_class()) as Material
	if _blank == null:
		_blank = PlaceholderTexture2D.new()
	for p: Dictionary in m.get_property_list():
		var name := String(p["name"])
		if not (int(p["usage"]) & PROPERTY_USAGE_STORAGE) or name.begins_with("resource_") or name.begins_with("metadata/") \
				or name in ["script", "next_pass", "render_priority"]:
			continue
		var v: Variant = m.get(name)
		match int(p["type"]):
			TYPE_BOOL, TYPE_INT:
				c.set(name, v)
			TYPE_OBJECT:
				if v is GradientTexture1D or v is CurveTexture or v is CurveXYZTexture:
					c.set(name, ClassDB.instantiate((v as Object).get_class()))
				elif v is Texture2D:
					c.set(name, _blank)
	c.resource_name = m.resource_name
	return c


static func _is_file(r: Resource) -> bool:
	return r.resource_path.begins_with("res://") and not r.resource_path.contains("::")
