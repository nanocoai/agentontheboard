# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## Butterfly Garden uses the same rig, activities and desk heights as the other classroom.
## Change the model and live face together. Keep the pack definition intact for the next world.

const PackIndex := preload("res://app/office/pack_index.gd")
const FRIENDS := ["poppy", "clover"]
## The rest of the class keeps their own signature clothes, clips and antennae. Choose a
## shell and contrasting fabric by join order, so identical designs in a large class differ.
const COLOURS := [
	["#b49bef", "#ec95a6"], ["#ffc676", "#7ac4af"], ["#7fcdde", "#af97ed"], ["#f497af", "#fcca81"],
	["#97bcf2", "#ed99b1"], ["#ef9e77", "#99c88e"], ["#e2a8df", "#739fd9"], ["#91d5be", "#dd88a6"],
	["#e6a866", "#be91e3"], ["#a7b6f0", "#7cc9a3"],
]
const GOLD := Color("#f6b457")
const CREAM := Color("#fff2db")


static func definition(original: Dictionary, index: int) -> Dictionary:
	if original.is_empty():
		return original
	var teacher := String(original.get("id", "")) == Classmates.TEACHER
	if not teacher and index < 0:
		return original
	if not teacher and index >= FRIENDS.size():
		var guest := original.duplicate()
		guest["garden_palette"] = (index - FRIENDS.size()) % COLOURS.size()
		return guest
	var key := "willow" if teacher else String(FRIENDS[index])
	var folder := "garden/%s/" % key
	var scene := folder + key + ".glb"
	var face := folder + "face.json"
	var root := PackIndex.pack_dir(Classmates.PACK)
	if (root.is_empty() or not ResourceLoader.exists(root.path_join(scene))
		or not FileAccess.file_exists(root.path_join(face))
		or not ResourceLoader.exists(root.path_join(folder + "face_atlas.png"))):
		return original
	var chosen := original.duplicate()
	# The teacher's id tells the rig to use the teacher's own gait and seated moves.
	chosen["id"] = Classmates.TEACHER if teacher else key
	chosen["garden"] = key
	chosen["model"] = scene
	chosen["face"] = face
	return chosen


## Restore the lacquered finish on this character's own copy of the material.
static func dress(c: OfficeCharacter) -> void:
	if c == null or not Classmates.is_classmate(c):
		return
	if c.def.has("garden_palette"):
		_guest(c, COLOURS[int(c.def["garden_palette"])])
	elif not c.def.has("garden"):
		return
	for m in Athletes.materials(c, "body"):
		m.roughness = 0.28
		m.clearcoat = 0.72
		m.clearcoat_roughness = 0.14
		m.metallic = 0.08
		m.rim = 0.22
	if c.face_mat != null:
		c.face_mat.set_shader_parameter("roughness", 0.51)
		c.face_mat.set_shader_parameter("display_glow", 0.59)


static func _guest(c: OfficeCharacter, pair: Array) -> void:
	var shell := Color(String(pair[0]))
	var fabric := Color(String(pair[1]))
	for m in Athletes.materials(c, "body"):
		m.albedo_color = shell
	for m in Athletes.materials(c, "knit"):
		m.albedo_color = fabric
	var palette: Dictionary = c.info.get("looks", {}).get("palette", {})
	if palette.is_empty():
		return
	var paint := Athletes.palette_texture(palette, {
		"screen": CREAM, "wrists": GOLD, "bezel": GOLD, "buttons": GOLD, "soles": GOLD, "laces": CREAM,
		"shoes": fabric, "shoe_trim": GOLD, "flower": CREAM, "flower_mid": GOLD, "leaf": Color("#76ba7d"),
		"bow": fabric, "bow_knot": GOLD, "headband": fabric, "headband_trim": CREAM, "cap": fabric,
		"cap_brim": shell, "glasses": Color("#593956"), "skirt": shell.darkened(0.18), "skirt_trim": CREAM,
		"dress": fabric, "dress_trim": CREAM, "badge": shell.darkened(0.16), "badge_mark": GOLD,
		"backpack": shell.darkened(0.22), "backpack_trim": GOLD, "accent": fabric.lightened(0.22),
	}, CREAM, [])
	for m in Athletes.materials(c, "palette"):
		m.albedo_texture = paint
		m.emission_energy_multiplier = 0.75
