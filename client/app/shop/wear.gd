class_name Wear
extends RefCounted
## Puts worn items on a character (spec/docs/packs.md "Items"): a hat on the top of the head, a back item at the
## shoulders, an outfit on the body (only on a body it is made for: the item's `fits`), a smacker in the hand, an
## aura around them. One node per slot (the character's meta "worn_<slot>"), replaced when the item changes. An
## outfit with its own headwear (`covers_head`) makes the hat step aside while it is on. An item whose pack has no
## model yet shows nothing.

const SLOTS := ["hat", "back", "outfit", "aura"]


## Dresses a character in what a person wears: `worn` slot → catalogue item id, `catalog` item id → catalogue
## entry (with its pack ref in "item"). Slots not in `worn` are emptied.
static func dress(c: OfficeCharacter, worn: Dictionary, catalog: Dictionary, slots: Array = SLOTS) -> void:
	for slot: String in slots:
		var id := String(worn.get(slot, ""))
		var ref := String((catalog.get(id, {}) as Dictionary).get("item", ""))
		if slot == "outfit" and not ref.is_empty() and not fits(c, ref):
			ref = ""   # made for another body: never worn by this one
		put(c, slot, ref)


## Puts one item ref in a slot ("" takes it off).
static func put(c: OfficeCharacter, slot: String, ref: String) -> void:
	var key := "worn_" + slot
	if String(c.get_meta(key + "_ref", "")) == ref and (ref.is_empty() or c.has_meta(key)):
		return
	if c.has_meta(key):
		var old: Variant = c.get_meta(key)
		if old is Node and is_instance_valid(old):
			(old as Node).queue_free()
		c.remove_meta(key)
	c.set_meta(key + "_ref", ref)
	if not ref.is_empty():
		var node := _make(c, slot, ref)
		if node != null:
			c.set_meta(key, node)
	if slot in ["hat", "outfit"]:
		_hat_steps_aside(c)


## Whether an outfit is made for this character's body: the item's `fits` names it (cast ids of the item's pack).
## An outfit that names no one fits anyone.
static func fits(c: OfficeCharacter, ref: String) -> bool:
	var f: Variant = ItemArt.pack_item(ref).get("fits")
	if typeof(f) != TYPE_ARRAY or (f as Array).is_empty():
		return true
	var mine := c.cast_ref().split(":", true, 1)
	return mine[0] == ItemArt.split(ref)[0] and (f as Array).has(mine[1] if mine.size() > 1 else "")


## An outfit with its own headwear.
static func covers_head(ref: String) -> bool:
	return bool(ItemArt.pack_item(ref).get("covers_head", false))


## A head-covering outfit brings its own headwear: the hat steps aside while it is on (the web's).
static func _hat_steps_aside(c: OfficeCharacter) -> void:
	var hat: Variant = c.get_meta("worn_hat", null)
	if not (hat is Node3D and is_instance_valid(hat)):
		return
	var outfit := worn_ref(c, "outfit")
	(hat as Node3D).visible = outfit.is_empty() or not c.has_meta("worn_outfit") or not covers_head(outfit)


## What a character wears in a slot ("" for nothing).
static func worn_ref(c: OfficeCharacter, slot: String) -> String:
	return String(c.get_meta("worn_" + slot + "_ref", ""))


static func _make(c: OfficeCharacter, slot: String, ref: String) -> Node3D:
	if slot == "aura":
		var fx := AuraFx.new()
		fx.name = "Aura"
		var a := ItemArt.aura(ref)
		fx.setup(String(a["fx"]), a["colour"], c.head_top())
		c.add_child(fx)
		return fx
	var scene := ItemArt.model(ref)
	if scene == null or c.skeleton == null:
		return null
	var bone := "hand" if slot == "smack" else "body"
	var idx := c.skeleton.find_bone(bone)
	if idx < 0:
		return null
	var inst := scene.instantiate()
	var pack := ItemArt.split(ref)[0]
	var packs := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("Packs")
	if packs != null and packs.call("downloaded", pack):
		var r := PackSafety.clean(inst)
		if not r["ok"]:
			inst.free()
			return null
	var item := inst as Node3D
	if item == null:
		inst.free()
		return null
	var att := BoneAttachment3D.new()
	att.name = "Worn_" + slot
	att.bone_name = bone
	c.skeleton.add_child(att)
	att.add_child(item)
	# the slot's anchor, from the character's own frame (metres, feet at 0) into the bone's frame at rest
	var rest := c.skeleton.get_bone_global_rest(idx)
	var to_model := _chain(c.skeleton, c.model)
	var anchor := Vector3.ZERO
	match slot:
		"hat":
			anchor = Vector3(0.0, c.head_top(), 0.0)
		"back":
			anchor = Vector3(0.0, _shoulders(c), _back_z(c))
		"outfit":
			anchor = to_model * rest.origin   # the body bone itself: the outfit is made around the body (attach.offset)
	if slot != "smack":
		var in_skel := to_model.affine_inverse() * anchor
		item.position = rest.affine_inverse() * in_skel
		item.basis = rest.basis.inverse().orthonormalized()
	var at: Variant = ItemArt.pack_item(ref).get("attach")
	if typeof(at) == TYPE_DICTIONARY:
		var o: Array = (at as Dictionary).get("offset", [0, 0, 0])
		var rot: Array = (at as Dictionary).get("rotation", [0, 0, 0])
		if o.size() == 3:
			item.position += Vector3(float(o[0]), float(o[1]), float(o[2]))
		if rot.size() == 3:
			item.rotation_degrees += Vector3(float(rot[0]), float(rot[1]), float(rot[2]))
		item.scale *= float((at as Dictionary).get("scale", 1.0))
	_lod(item)
	ItemMotion.attach(item, ref)  # a hat or back item with moving parts moves on the wearer (a propeller, wings)
	return att


## The node's transform in `top`'s frame (the product of the transforms between them).
static func _chain(node: Node3D, top: Node3D) -> Transform3D:
	var t := Transform3D.IDENTITY
	var n: Node = node
	while n != null and n != top:
		if n is Node3D:
			t = (n as Node3D).transform * t
		n = n.get_parent()
	return t


## Shoulder height in metres: the arm bone's rest, else 60 % of the head top.
static func _shoulders(c: OfficeCharacter) -> float:
	var i := c.skeleton.find_bone("armS")
	if i >= 0:
		return (_chain(c.skeleton, c.model) * c.skeleton.get_bone_global_rest(i).origin).y
	return c.head_top() * 0.6


## The back of the body (metres, -Z): from the bake's body bounds, else 0.3 m.
static func _back_z(c: OfficeCharacter) -> float:
	var b: Variant = c.info.get("bodyBounds_m")
	if typeof(b) == TYPE_DICTIONARY and ((b as Dictionary).get("min", []) as Array).size() == 3:
		return float(((b as Dictionary)["min"] as Array)[2])
	return -0.3


## Small worn items may switch to their simpler level of detail early.
static func _lod(n: Node) -> void:
	for m in n.find_children("*", "GeometryInstance3D", true, false):
		(m as GeometryInstance3D).lod_bias = 2.0
