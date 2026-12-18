# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Summit's trim follows the player-bot's head and uses the same expression tiles
## and shirt art as the normal athlete. The club look is remembered by Wear for
## the walk back after a live match. No shared model materials are modified.

const FACE := preload("res://app/soccer/summit/summit_face.gdshader")
const SHIRT := preload("res://app/soccer/summit/summit_shirt.gdshader")
const HELMET := preload("res://app/soccer/summit/summit_helmet.gdshader")
const TRIM := "res://packs/soccer/summit/parts/helmet.res"
const PEARL := Color("f1f8ff")
const GOLD := Color("ffc264")
const NAVY := Color("14203e")
const SHELL := {"screen": Color("07162e"), "steel": Color("a6b5cf"), "rubber": Color("293e56")}


## The cast warmer and shader catalogue need the material signatures before
## the player has a custom expression or a team jersey.
static func drawn_materials() -> Array[Material]:
	var out: Array[Material] = []
	for shader: Shader in [FACE, HELMET, SHIRT]:
		var m := ShaderMaterial.new()
		m.shader = shader
		out.append(m)
	return out


static func dress(c: OfficeCharacter, shirt := Color.TRANSPARENT) -> void:
	if not Athletes.is_robot(c) or c.face_mesh == null or c.face_mat == null or c.info.get("id") != "player-bot":
		return
	var accent: Color = c.get_meta("athlete_accent", Color("75fbff"))
	var original: Dictionary = c.get_meta("athlete_club")
	var on_pitch := shirt.a > 0.0
	var hue: Color = shirt if on_pitch else original.get("shirt", accent)
	var trim := c.face_mesh.get_node_or_null("SummitTrim") as MeshInstance3D
	if trim == null:
		original.merge(SHELL, true)
		for m in Athletes.materials(c, "body"):
			m.albedo_color = PEARL
			m.clearcoat_enabled = true
			m.clearcoat = 0.57
			m.clearcoat_roughness = 0.19
			m.roughness = 0.247
		var face := c.face_mat
		var previous := {}
		for param: String in ["atlas", "grid", "split_v", "upper_to", "upper_from", "upper_mix",
				"lower_to", "lower_from", "lower_mix"]:
			previous[param] = face.get_shader_parameter(param)
		face.shader = FACE
		for param: String in previous:
			if previous[param] != null:
				face.set_shader_parameter(param, previous[param])
		face.set_shader_parameter("light", accent)
		trim = MeshInstance3D.new()
		trim.name = "SummitTrim"
		trim.mesh = load(TRIM) as ArrayMesh
		trim.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var enamel := ShaderMaterial.new()
		enamel.shader = HELMET
		enamel.set_shader_parameter("lamp", accent)
		trim.material_override = enamel
		c.face_mesh.add_child(trim)
	(trim.material_override as ShaderMaterial).set_shader_parameter("paint", hue)
	var kit := SHELL.duplicate()
	if on_pitch:
		# The shirt retains its painted number, name and badge. Keep both
		# sides' colours distinct, even in the small wide shot.
		kit.merge({"collar": NAVY, "sleeve_p": hue.darkened(0.22), "sleeve_n": hue.darkened(0.22),
			"cuff_p": GOLD, "cuff_n": GOLD, "shorts": NAVY, "shorts_trim": hue,
			"sock_trim": GOLD, "ankle": NAVY}, true)
	Athletes.wear_kit(c, kit)
	for jersey in Athletes.materials(c, "shirt"):
		var prev := jersey.next_pass as ShaderMaterial
		if prev != null and prev.shader == SHIRT:
			jersey.next_pass = null
		if not on_pitch or jersey.next_pass != null or jersey.albedo_texture == null:
			continue
		var print_layer := ShaderMaterial.new()
		print_layer.shader = SHIRT
		print_layer.set_shader_parameter("jersey", jersey.albedo_texture)
		print_layer.set_shader_parameter("dye", hue)
		jersey.next_pass = print_layer
