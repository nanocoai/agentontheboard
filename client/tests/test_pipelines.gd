extends Node
## Checks PipelineWarmer's choices (decision 81): which (surface format, material) pairs it builds pipelines for, that
## materials which differ only in colours and amounts count as one (they share a shader), that a label gets a pair for
## each kind of font it can draw with (its emoji come from a font without sharp text, MSDF, which is a second shader),
## that a primitive mesh's stand-in has the format Godot gives the primitive, and that nothing is built without a
## renderer. The building itself needs a GPU: the office's start-up runs (--trace-spikes) show it.
## A scene, not a --script run (PipelineWarmer uses the AppQuit autoload). After an import:
##   Godot --headless --path client res://tests/test_pipelines.tscn      (TEST_VERBOSE=1 prints every check)

var checks := 0
var failed := 0
var verbose := OS.get_environment("TEST_VERBOSE") == "1"


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)
	elif verbose:
		print("ok: ", what)


func _ready() -> void:
	_headless()
	_signatures()
	_fonts()
	_labels()
	_meshes()
	print("test_pipelines: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)


func _headless() -> void:
	check(PipelineWarmer.prime(get_viewport().world_3d.scenario).is_empty(), "headless: no primer")
	check(PipelineWarmer.start([self]) == -1, "headless: nothing is built")
	check(PipelineWarmer.done(-1), "headless: a task that never started is done")


func _signatures() -> void:
	var a := _glow(Color.RED, 0.3)
	var b := _glow(Color.BLUE, 0.9)
	b.render_priority = 3
	check(PipelineWarmer.signature(a) == PipelineWarmer.signature(b),
		"colours, amounts and the draw order do not change the shader")
	var c := _glow(Color.RED, 0.3)
	c.emission_enabled = false
	check(PipelineWarmer.signature(a) != PipelineWarmer.signature(c), "a feature turned off is another shader")
	var d := _glow(Color.RED, 0.3)
	d.albedo_texture = GradientTexture2D.new()
	check(PipelineWarmer.signature(a) != PipelineWarmer.signature(d), "a texture is another shader")
	var e := _glow(Color.RED, 0.3)
	e.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	check(PipelineWarmer.signature(a) != PipelineWarmer.signature(e), "see-through is another shader")
	var orm := ORMMaterial3D.new()
	orm.emission_enabled = true
	check(PipelineWarmer.signature(a) != PipelineWarmer.signature(orm), "an ORM material is another shader")
	var sh := Shader.new()
	sh.code = "shader_type spatial;\nvoid fragment() { ALBEDO = vec3(1.0); }\n"
	var s1 := ShaderMaterial.new()
	s1.shader = sh
	var s2 := ShaderMaterial.new()
	s2.shader = sh
	s2.set_shader_parameter("anything", 1.0)
	var s3 := ShaderMaterial.new()
	s3.shader = Shader.new()
	check(PipelineWarmer.signature(s1) == PipelineWarmer.signature(s2), "shader materials with one shader count as one")
	check(PipelineWarmer.signature(s1) != PipelineWarmer.signature(s3), "another shader counts apart")


func _fonts() -> void:
	var sharp := SystemFont.new()
	sharp.multichannel_signed_distance_field = true
	check(PipelineWarmer._msdf_kinds(sharp) == [true], "a sharp-text font alone: one kind")
	var emoji := FontFile.new()
	sharp.fallbacks = [emoji]
	check(PipelineWarmer._msdf_kinds(sharp) == [true, false], "with a colour emoji font as fallback: both kinds")
	var plain := SystemFont.new()
	plain.fallbacks = [FontFile.new()]
	check(PipelineWarmer._msdf_kinds(plain) == [false], "a plain font with a plain fallback: one kind")
	var v := FontVariation.new()
	var base := SystemFont.new()
	base.multichannel_signed_distance_field = true
	v.base_font = base
	check(PipelineWarmer._msdf_kinds(v) == [true], "a variation counts with its base font")
	v.fallbacks = [FontFile.new()]
	check(PipelineWarmer._msdf_kinds(v) == [true, false], "and with its own fallbacks")
	var deep := SystemFont.new()
	var middle := SystemFont.new()
	middle.multichannel_signed_distance_field = true
	middle.fallbacks = [FontFile.new()]
	deep.fallbacks = [middle]
	check(PipelineWarmer._msdf_kinds(deep) == [false, true], "fallbacks of fallbacks count")
	check(PipelineWarmer._msdf_kinds(null) == [false], "no font: one kind")


func _labels() -> void:
	var font := SystemFont.new()
	font.multichannel_signed_distance_field = true
	font.fallbacks = [FontFile.new()]
	var l := _label(font)
	var pairs := PipelineWarmer.label_pairs(l)
	check(pairs.size() == 2, "a sign's label in a sharp-text font with emoji: two pairs (got %d)" % pairs.size())
	var good := not pairs.is_empty()
	for p: Array in pairs:
		good = good and p.size() == 3 and int(p[0]) & Mesh.ARRAY_FORMAT_COLOR and int(p[0]) & Mesh.ARRAY_FORMAT_TEX_UV \
			and int(p[1]) == Mesh.PRIMITIVE_TRIANGLES and (p[2] as RID).is_valid()
	check(good, "each pair: the label mesh's format (with colours), triangles, a material")
	var again := _label(font)
	again.text = "Lv 1+ · 0 🪙 a day · free"
	check(PipelineWarmer.label_pairs(again).is_empty(), "the same kind of label again: nothing new")
	var shaded := _label(font)
	shaded.shaded = true
	check(PipelineWarmer.label_pairs(shaded).size() == 2, "a lit label: other shaders")
	var own := _label(font)
	own.material_override = StandardMaterial3D.new()
	check(PipelineWarmer.label_pairs(own).is_empty(), "a label with its own material: not Godot's label material")
	for n: Node in [l, again, shaded, own]:
		n.free()


func _meshes() -> void:
	var root := Node3D.new()
	add_child(root)
	var box := _mesh(BoxMesh.new(), _rim(Color.RED))
	root.add_child(box)
	root.add_child(_mesh(QuadMesh.new(), _rim(Color.GREEN)))   # same format and shader as the box
	var arr := ArrayMesh.new()
	arr.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _triangle(false))
	arr.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _triangle(true))
	arr.surface_set_material(0, _rim(Color.BLUE))
	arr.surface_set_material(1, _rim(Color.BLUE))
	var two := _mesh(arr, null)
	two.material_overlay = _rim(Color.WHITE, true)
	root.add_child(two)
	var blend := ArrayMesh.new()
	blend.add_blend_shape("open")
	var shape := _triangle(false)
	blend.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, shape, [[shape[Mesh.ARRAY_VERTEX], shape[Mesh.ARRAY_NORMAL],
		shape[Mesh.ARRAY_TANGENT]]])
	var odd := _rim(Color.BLACK)
	odd.grow = true   # a shader no other mesh here has
	root.add_child(_mesh(blend, odd))
	var chain := _rim(Color.GRAY)
	chain.next_pass = _rim(Color.GRAY, true, true)
	root.add_child(_mesh(BoxMesh.new(), chain))
	var pairs := PipelineWarmer.pairs_of([root])
	# the box and the quad: 1; the two-surface mesh: its 2 formats (with and without colours), each also with the
	# overlay: 4; the chain: its first pass is the box's kind, its second pass 1 more
	check(pairs.size() == 6, "one pair per (format, shader): 6 (got %d)" % pairs.size())
	var rids := pairs.map(func(p: Array) -> RID: return p[2])
	check(not rids.has(odd.get_rid()), "a mesh with blend shapes is left to Godot")
	check(rids.has(chain.next_pass.get_rid()), "a material's next pass gets a pair")
	check(rids.has(two.material_overlay.get_rid()), "an overlay material gets a pair")
	check(PipelineWarmer.pairs_of([root]).is_empty(), "built pairs are not built again")
	# a primitive's stand-in: the format Godot gives the primitive's surface
	for uv2: bool in [false, true]:
		var q := QuadMesh.new()
		q.add_uv2 = uv2
		var real := int(RenderingServer.mesh_get_surface(q.get_rid(), 0).get("format", -1))
		check(PipelineWarmer._primitive_format(uv2) == real,
			"a primitive's stand-in format matches Godot's (second UVs %s: %d, Godot %d)" % [uv2, PipelineWarmer._primitive_format(uv2), real])
	root.free()
	PipelineWarmer._kept.clear()   # the materials it keeps for the run, so that the test ends with nothing left
	PipelineWarmer._seen.clear()


func _glow(c: Color, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c * 0.3
	m.emission_enabled = true
	m.emission = c
	m.roughness = rough
	return m


## A material with a feature no other check uses (rim), so this test's pairs are its own.
func _rim(c: Color, clearcoat := false, unshaded := false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.rim_enabled = true
	m.clearcoat_enabled = clearcoat
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m


func _label(font: Font) -> Label3D:
	var l := Label3D.new()
	l.text = "Focus Room 1"
	l.font = font
	l.shaded = false
	l.alpha_cut = Label3D.ALPHA_CUT_DISCARD
	l.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return l


func _mesh(mesh: Mesh, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	if mat != null:
		mi.material_override = mat
	return mi


func _triangle(colours: bool) -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.ZERO, Vector3.RIGHT, Vector3.UP])
	a[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK, Vector3.BACK, Vector3.BACK])
	a[Mesh.ARRAY_TANGENT] = PackedFloat32Array([1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1])
	if colours:
		a[Mesh.ARRAY_COLOR] = PackedColorArray([Color.WHITE, Color.WHITE, Color.WHITE])
	return a
