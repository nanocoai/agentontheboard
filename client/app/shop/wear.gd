class_name Wear
extends RefCounted
## Puts worn items on a character (spec/docs/packs.md "Items"): a hat on the top of the head, a back item at the
## shoulders, an outfit on the body (only on a body it is made for: the item's `fits`), a smacker in the hand, an
## aura around them. Sport gear ("Sport gear") is fitted to the body as made (BodyShape): a shirt drawn on the body
## (ShirtArt), shoes on both feet and gloves or bands on both hands (the item is the one at +X, mirrored for the
## other side), a scarf round the body under the face, and a headband (`band: true`) round the head. One node per
## slot (the character's meta "worn_<slot>"), replaced when the item changes. An outfit with its own headwear
## (`covers_head`) makes the hat step aside while it is on, and any outfit hides the shirt. An item whose pack has
## no model yet shows nothing. On an athlete (Athletes) a shirt and gloves or bands are their own clothes: the shirt's
## picture on their body's shirt, the gloves or bands in their hands' or wrists' colours, nothing made over them.

const SLOTS := ["hat", "back", "outfit", "aura", "shirt", "feet", "hands", "neck"]
## The default cast's parts the sport gear is made around (metres): a foot (from 0.08 m behind the ankle), the hand
## ball, the inside of a scarf round a body 0.66 m across, and a headband's inside at its bottom, middle and top
## (below the top of a 0.5 m head).
const FOOT := Vector3(0.175, 0.13, 0.25)
const FOOT_BACK := 0.08
const HAND := 0.168
const SCARF_IN := 0.337
const SCARF_DROP := 0.06          ## how far under the face the scarf's middle is
const SCARF_ENDS := [-0.1, -0.5]  ## the scarf's hanging ends, from and to (below its middle), and how far out they are
const SCARF_ENDS_Z := 0.375
const BAND := [[-0.165, 0.2355], [-0.13, 0.2205], [-0.095, 0.196]]
## Where a scarf's ends begin, under its middle (before the fit; the item kit's scarf: its band comes down to -0.072
## at the front). A ring wrapped round the body (_wrap) is read at WRAP_N angles (5° apart), in rows WRAP_ROW apart.
const SCARF_BELOW := -0.07
const WRAP_N := 72
const WRAP_ROW := 0.005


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
	if not _swap(c, slot, ref):
		return
	if _on_athlete(c, slot, ref):
		_after(c, slot)
		return
	if not ref.is_empty():
		var node := _make(c, slot, ref)
		if node != null:
			c.set_meta("worn_" + slot, node)
	_after(c, slot)


## Puts something the caller makes in a slot (a match's team shirt, plain keeper's gloves): `key` names it (the same
## key keeps what is there), `make` returns the node (under the character's skeleton) or null.
static func put_made(c: OfficeCharacter, slot: String, key: String, make: Callable) -> void:
	if not _swap(c, slot, key):
		return
	var node: Variant = make.call()
	if node is Node3D:
		c.set_meta("worn_" + slot, node)
	_after(c, slot)


## An athlete's own clothes for a slot (true when it is one): a shirt item's look painted on their shirt (none: their
## club shirt again); in the hands, a keeper's gloves (`keeper`) or wristbands in the item's colour.
static func _on_athlete(c: OfficeCharacter, slot: String, ref: String) -> bool:
	if not Athletes.is_athlete(c) or not (slot in ["shirt", "hands"]):
		return false
	var it := ItemArt.pack_item(ref) if not ref.is_empty() else {}
	if slot == "shirt":
		var look: Variant = it.get("shirt", {})
		Athletes.wear_shirt(c, look if look is Dictionary else {})
		return true
	var colour := String(it.get("colour", ""))
	Athletes.wear_hands(c, null, null)
	if ref.is_empty():
		return true
	if not Color.html_is_valid(colour):
		return false   # a hand item without a colour: made over the hands, as on anyone
	if bool(it.get("keeper", false)):
		Athletes.wear_hands(c, Color(colour), Color(colour).darkened(0.55))
	else:
		Athletes.wear_hands(c, null, Color(colour))
	return true


## Takes off what is in a slot when `ref` is something else; false when it is there already.
static func _swap(c: OfficeCharacter, slot: String, ref: String) -> bool:
	var key := "worn_" + slot
	if String(c.get_meta(key + "_ref", "")) == ref and (ref.is_empty() or c.has_meta(key)):
		return false
	if c.has_meta(key):
		var old: Variant = c.get_meta(key)
		if old is Node and is_instance_valid(old):
			(old as Node).queue_free()
		c.remove_meta(key)
	c.set_meta(key + "_ref", ref)
	return true


static func _after(c: OfficeCharacter, slot: String) -> void:
	if slot == "hat" and worn_ref(c, "hat").is_empty():
		Athletes.hat_hair(c, false)   # an athlete's own hair again
	if slot in ["hat", "outfit"]:
		_hat_steps_aside(c)
		Athletes.headwear(c)   # an athlete's kit sweatband or visor: off under a hat or an outfit, on again after
	if slot in ["shirt", "outfit"]:
		_shirt_under_outfit(c)


## Whether an outfit is made for this character's body: the item's `fits` names it (cast ids of the item's pack).
## An outfit that names no one fits anyone.
static func fits(c: OfficeCharacter, ref: String) -> bool:
	var f: Variant = ItemArt.pack_item(ref).get("fits")
	if typeof(f) != TYPE_ARRAY or (f as Array).is_empty():
		return true
	var mine := c.cast_ref().split(":", true, 1)
	return mine[0] == ItemArt.split(ref)[0] and (f as Array).has(mine[1] if mine.size() > 1 else "")


## Whether a hat comes down round the head (a cap, a beanie, headphones: more than 12 cm under its anchor) rather
## than sitting on top of it (a crown, shades pushed up).
static func _covers_hair(item: Node3D) -> bool:
	var lo := INF
	for mi: MeshInstance3D in item.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh != null:
			var b := _chain(mi, item) * mi.mesh.get_aabb()
			lo = minf(lo, b.position.y)
	if item is MeshInstance3D and (item as MeshInstance3D).mesh != null:
		lo = minf(lo, (item as MeshInstance3D).mesh.get_aabb().position.y)
	return lo < -0.12


## An outfit with its own headwear.
static func covers_head(ref: String) -> bool:
	return bool(ItemArt.pack_item(ref).get("covers_head", false))


## A head-covering outfit brings its own headwear: the hat steps aside while it is on (the web's).
static func _hat_steps_aside(c: OfficeCharacter) -> void:
	var hat: Variant = c.get_meta("worn_hat") if c.has_meta("worn_hat") else null
	if not (hat is Node3D and is_instance_valid(hat)):
		return
	var outfit := worn_ref(c, "outfit")
	(hat as Node3D).visible = outfit.is_empty() or not c.has_meta("worn_outfit") or not covers_head(outfit)


## An outfit covers the body: the shirt is hidden while one is on.
static func _shirt_under_outfit(c: OfficeCharacter) -> void:
	var shirt: Variant = c.get_meta("worn_shirt") if c.has_meta("worn_shirt") else null
	if shirt is Node3D and is_instance_valid(shirt):
		(shirt as Node3D).visible = not c.has_meta("worn_outfit")


## What a character wears in a slot ("" for nothing).
static func worn_ref(c: OfficeCharacter, slot: String) -> String:
	return String(c.get_meta("worn_" + slot + "_ref", ""))


static func _make(c: OfficeCharacter, slot: String, ref: String) -> Node3D:
	match slot:
		"shirt":
			return ShirtArt.make(c, ItemArt.pack_item(ref).get("shirt", {}))
		"feet", "hands":
			return _pair(c, slot, ref)
		"neck":
			return _fitted(c, slot, ref, _scarf_fit(c))
		"hat":
			Athletes.hat_hair(c, false)   # an athlete's own hair, until a hat that covers the head says otherwise
			if bool(ItemArt.pack_item(ref).get("band", false)):
				var fit := _band_fit(c)
				if not fit.is_empty():
					return _fitted(c, slot, ref, fit)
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
	var k := 1.0
	match slot:
		"hat":
			if Athletes.is_athlete(c):   # a hat that covers the head goes over short hair, a little bigger
				Athletes.hat_hair(c, _covers_hair(item))
				k = Athletes.HAT_SCALE
			anchor = Vector3(0.0, c.head_top(), 0.0)
		"back":
			anchor = Vector3(0.0, _shoulders(c), _back_z(c))
		"outfit":
			anchor = to_model * rest.origin   # the body bone itself: the outfit is made around the body (attach.offset)
	if slot != "smack":
		var in_skel := to_model.affine_inverse() * anchor
		item.position = rest.affine_inverse() * in_skel
		item.basis = rest.basis.inverse().orthonormalized().scaled(Vector3.ONE * k)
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


## A band round the head at the brow that is no slot's (an athlete's kit sweatband or visor): `mesh` made in a
## headband's frame (BAND: its rows from the crown and the radii round the head), fitted as a worn headband is
## (_band_fit: round an athlete's hair; on a head without hair, a robot's, close round the head as a worn one is:
## _wrap), its surfaces in `mats`, casting no shadow. The attachment, or null.
static func band_on(c: OfficeCharacter, mesh: Mesh, mats: Array) -> Node3D:
	if c == null or c.skeleton == null or mesh == null:
		return null
	var fit := _band_fit(c)
	if fit.is_empty():
		return null
	var mi := MeshInstance3D.new()
	mi.name = "Band"
	mi.mesh = mesh
	for i in mini(mats.size(), mesh.get_surface_count()):
		mi.set_surface_override_material(i, mats[i])
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var item: Node3D = mi
	if fit.has("gap"):
		item = Node3D.new()
		item.name = "Band"
		item.add_child(mi)
		# the band comes close round the head; a visor's brim, under the band's foot, moves with it as one
		var close := fit.duplicate()
		var at: Transform3D = fit["at"]
		close["below"] = at.origin.y + float(BAND[0][0]) * at.basis.get_scale().y - 0.002
		_wrap(c, item, "kit_band|%d" % mesh.get_instance_id(), close)
	var att := _on_bone(c, "body", item, fit["at"])
	if att != null:
		att.name = "Kit_band"
	return att


## Hangs `item` on a bone so that, with the body as made, it sits at `at` (the model's frame: metres, feet at 0,
## facing +Z). The attachment goes under `parent` (the skeleton, or a holder under it). Null when there is no bone:
## then the item is freed (it is the attachment's or nobody's).
static func _on_bone(c: OfficeCharacter, bone: String, item: Node3D, at: Transform3D, parent: Node3D = null) -> BoneAttachment3D:
	var idx := c.skeleton.find_bone(bone)
	if idx < 0:
		item.free()
		return null
	var att := BoneAttachment3D.new()
	att.bone_name = bone
	if parent != null and parent != c.skeleton:
		att.use_external_skeleton = true
		parent.add_child(att)
		att.external_skeleton = att.get_path_to(c.skeleton)
	else:
		c.skeleton.add_child(att)
	att.bone_name = bone
	att.add_child(item)
	var rest := c.skeleton.get_bone_global_rest(idx)
	item.transform = rest.affine_inverse() * _chain(c.skeleton, c.model).affine_inverse() * at
	return att


## Shoes on both feet, gloves or bands on both hands: the item is the one at +X, mirrored for the other side, each
## fitted to the body's foot or hand and moving with its leg or forearm. Null when the body cannot be read.
static func _pair(c: OfficeCharacter, slot: String, ref: String) -> Node3D:
	var s := BodyShape.of(c)
	if s == null:
		return null
	var holder := Node3D.new()
	holder.name = "Worn_" + slot
	c.skeleton.add_child(holder)
	for side: int in [1, -1]:
		var box: AABB = (s.foot if slot == "feet" else s.hand)[side]
		var bone := String((BodyShape.LEG_BONE if slot == "feet" else BodyShape.LOWER_BONE)[side])
		if box.size == Vector3.ZERO:
			continue
		var item := ItemArt.instance(ref)
		if item == null:
			break
		var at := Transform3D.IDENTITY
		if slot == "feet":
			var sw := box.size.x / FOOT.x
			var sl := box.size.z / FOOT.z
			var k := Vector3(sw, (sw + sl) * 0.5, sl)
			at = Transform3D(Basis.from_scale(Vector3(k.x * side, k.y, k.z)),
				Vector3(box.get_center().x, box.position.y, box.position.z + FOOT_BACK * sl))
		else:
			var k := maxf(box.size.x, maxf(box.size.y, box.size.z)) / HAND
			at = Transform3D(Basis.from_scale(Vector3(k * side, k, k)), box.get_center())
		if _on_bone(c, bone, item, at, holder) == null:
			continue
		_lod(item)
		_no_shadow(item)
	if holder.get_child_count() == 0:
		holder.free()
		return null
	return holder


## An item fitted round the body (a scarf, a headband): put on the body bone at `fit`'s transform.
static func _fitted(c: OfficeCharacter, slot: String, ref: String, fit: Dictionary) -> Node3D:
	if fit.is_empty():
		return null
	var item := ItemArt.instance(ref)
	if item == null:
		return null
	_wrap(c, item, slot + "|" + ref, fit)
	var att := _on_bone(c, "body", item, fit["at"])
	if att == null:
		return null
	att.name = "Worn_" + slot
	_lod(item)
	_no_shadow(item)
	ItemMotion.attach(item, ref)
	return att


## Where a scarf goes on this body: round it under the face (or at 55 % of the body's height without one), its
## inside on the body where it goes round, and far enough out at the front that its ends hang clear of the body.
static func _scarf_fit(c: OfficeCharacter) -> Dictionary:
	var s := BodyShape.of(c)
	if s == null:
		return {}
	var y := (s.face.position.y - SCARF_DROP) if s.has_face() else lerpf(s.lo, s.top, 0.55)
	y = clampf(y, s.lo + 0.12, s.top - 0.1)
	var w := 0.0
	var d := 0.0
	var mid := 0.0
	var n := 0
	for dy: float in [-0.06, -0.02, 0.02]:
		var r := s.ring(y + dy, 0.008)
		if r.is_empty():
			continue
		w = maxf(w, float(r["w"]))
		d = maxf(d, float(r["d"]))
		mid += float(r["mid"])
		n += 1
	if n == 0:
		return {}
	mid /= n
	var sx := w / SCARF_IN
	var sz := d / (SCARF_IN * 1.02)
	# the ends hang down the front: out past the body below the scarf
	var front := -INF
	for dy: float in [SCARF_ENDS[0], (SCARF_ENDS[0] + SCARF_ENDS[1]) * 0.5, SCARF_ENDS[1]]:
		var sec := s.section(y + dy)
		if not (sec["pts"] as PackedVector2Array).is_empty():
			front = maxf(front, float(sec["front"]))
	if front > -INF:
		sz = clampf(maxf(sz, (front + 0.02 - mid) / SCARF_ENDS_Z), sz, sz * 1.25)
	var sy := clampf((sx + sz) * 0.5, 0.85, 1.25)
	return {"at": Transform3D(Basis.from_scale(Vector3(sx, sy, sz)), Vector3(0.0, y, mid)), "gap": 0.008,
		"below": y + SCARF_BELOW * sy, "clear": front + 0.012}


## Where a headband goes on this body: round the head a little under its top (the top of the body proper, under
## antennas and the like; above the face), its inside on the head at its bottom, middle and top. {} without a head
## to go round.
static func _band_fit(c: OfficeCharacter) -> Dictionary:
	var s := BodyShape.of(c)
	if s == null:
		return {}
	var crown := s.crown
	var y := crown + float(BAND[1][0])
	if s.has_face():
		y = maxf(y, s.face.end.y + 0.05)
	var kx := 0.0
	var kz := 0.0
	var mid := 0.0
	var n := 0
	for b: Array in BAND:
		var r := s.ring(y + float(b[0]) - float(BAND[1][0]), 0.004)
		if r.is_empty():
			continue
		kx = maxf(kx, float(r["w"]) / float(b[1]))
		kz = maxf(kz, float(r["d"]) / float(b[1]))
		mid += float(r["mid"])
		n += 1
	if n == 0:
		return {}
	if Athletes.is_athlete(c):   # over an athlete's hair, as it goes round it (an ellipse round the hair: no wrap)
		var hk := 0.0
		var hm := 0.0
		for b: Array in BAND:
			var h := Athletes.hair_ring(c, y + float(b[0]) - float(BAND[1][0]))
			if h.is_empty():
				continue
			hk = maxf(hk, (float(h["w"]) + 0.004) / float(b[1]))
			kz = maxf(kz, (float(h["d"]) + 0.004) / float(b[1]))
			hm = float(h["mid"])
		if hk > 0.0:
			kx = maxf(kx, hk)
			var ky2 := clampf((kx + kz) * 0.5, 0.9, 1.4)
			return {"at": Transform3D(Basis.from_scale(Vector3(kx, ky2, kz)), Vector3(0.0, y - float(BAND[1][0]) * ky2, hm))}
	var ky := clampf((kx + kz) * 0.5, 0.9, 1.3)
	return {"at": Transform3D(Basis.from_scale(Vector3(kx, ky, kz)), Vector3(0.0, y - float(BAND[1][0]) * ky, mid / n)), "gap": 0.004}


## Wraps a ring fitted round the body (a scarf, a headband) close round it, as a band stretched round the body goes.
## A ring is fitted as an ellipse round the whole outline, which stands off a body that is not one (the sides of a
## box); here the ring's inside comes to the body's outline at its height (its convex hull) plus the fit's `gap`, its
## thickness kept and its normals turned with it. Under the fit's `below` (a scarf's ends: the model's frame) the item
## moves as the ring does where they meet, but its inside stays in front of the fit's `clear` (z). The meshes made are
## kept per body and item (BodyShape.wrap_cache).
static func _wrap(c: OfficeCharacter, item: Node3D, key: String, fit: Dictionary) -> void:
	var s := BodyShape.of(c)
	if s == null or not fit.has("gap"):
		return
	var nodes := item.find_children("*", "MeshInstance3D", true, false)
	if not s.wrap_cache.has(key):
		s.wrap_cache[key] = _wrapped(s, item, nodes, fit)
	var made: Dictionary = s.wrap_cache[key]
	for mi: MeshInstance3D in nodes:
		var path := String(item.get_path_to(mi))
		if made.has(path):
			var over := []
			for i in mi.get_surface_override_material_count():
				over.append(mi.get_surface_override_material(i))
			mi.mesh = made[path]
			for i in mini(over.size(), mi.get_surface_override_material_count()):
				if over[i] != null:
					mi.set_surface_override_material(i, over[i])


## The wrapped meshes (_wrap): {mesh node's path: its new mesh}; {} when the body has no outline there. The ring's
## inside is read at WRAP_N angles, in rows WRAP_ROW apart, and each row comes in on its own, so the ring takes the
## body's shape up and down too (straight round a box's straight sides).
static func _wrapped(s: BodyShape, item: Node3D, nodes: Array, fit: Dictionary) -> Dictionary:
	var at: Transform3D = fit["at"]
	var mid := at.origin.z
	var gap := float(fit["gap"])
	var below := float(fit.get("below", -INF))
	var meshes := []
	var y0 := INF
	var y1 := -INF
	for mi: MeshInstance3D in nodes:
		if mi.mesh == null:
			continue
		var tm := at * _chain(mi, item)
		meshes.append([mi, tm])
		for si in mi.mesh.get_surface_count():
			for v: Vector3 in mi.mesh.surface_get_arrays(si)[Mesh.ARRAY_VERTEX]:
				var y := (tm * v).y
				if y >= below:
					y0 = minf(y0, y)
					y1 = maxf(y1, y)
	if y0 > y1:
		return {}
	var rows := maxi(roundi((y1 - y0) / WRAP_ROW), 0) + 1
	var step := maxf((y1 - y0) / maxf(rows - 1, 1), 0.001)
	# each angle's points (height, distance from the middle), and which way the part under the ring goes
	var cols := []   # Arrays, appended to in place (a packed array taken out of an Array is a copy)
	for i in WRAP_N:
		cols.append([])
	var low := Vector2.ZERO
	var low_z := INF
	for pair: Array in meshes:
		var mi: MeshInstance3D = pair[0]
		var tm: Transform3D = pair[1]
		for si in mi.mesh.get_surface_count():
			for v: Vector3 in mi.mesh.surface_get_arrays(si)[Mesh.ARRAY_VERTEX]:
				var p := tm * v
				var q := Vector2(p.x, p.z - mid)
				if p.y < below:
					low += q.normalized()
					low_z = minf(low_z, p.z)
					continue
				(cols[posmod(roundi(q.angle() / TAU * WRAP_N), WRAP_N)] as Array).append(Vector2(p.y, q.length()))
	# the ring's inside at each row and angle: the lower hull of the angle's points (its inner face and rounded edges;
	# a face that bulges out keeps its bulge); and how far it comes in (or goes out) to the outline there plus the gap,
	# the rest of the grid from the nearest rows at the same angle (the inside changes round the ring)
	var inner := PackedFloat32Array()   # row r, angle i at r * WRAP_N + i (one array: one taken out of another is a copy)
	inner.resize(rows * WRAP_N)
	for i in WRAP_N:
		var lower := _lower_hull(cols[i])
		for r in rows:
			inner[r * WRAP_N + i] = _hull_at(lower, y0 + r * step)
	var d := PackedFloat32Array()
	d.resize(rows * WRAP_N)
	d.fill(INF)
	var full := false
	for r in rows:
		var body := s.hull_radii(y0 + r * step, mid, WRAP_N)
		for i in mini(body.size(), WRAP_N):
			var k := r * WRAP_N + i
			if body[i] > 0.0 and inner[k] < INF:
				d[k] = body[i] + gap - inner[k]
				full = true
	if not full:
		return {}
	d = _grid_fill(d, rows)
	var ins := _grid_fill(inner, rows)
	# how far the normals turn with it: the inside's slope round the ring, before and after
	var turn := PackedFloat32Array()
	turn.resize(rows * WRAP_N)
	for r in rows:
		for i in WRAP_N:
			var k := r * WRAP_N + i
			var k0 := r * WRAP_N + posmod(i - 1, WRAP_N)
			var k1 := r * WRAP_N + posmod(i + 1, WRAP_N)
			var da := 2.0 * TAU / WRAP_N
			turn[k] = atan((ins[k1] - ins[k0]) / da / maxf(ins[k], 0.01)) \
				- atan((ins[k1] + d[k1] - ins[k0] - d[k0]) / da / maxf(ins[k] + d[k], 0.01))
	# the part under the ring moves as one: as the ring does where they meet, its inside still in front of `clear`
	var ends := Vector3.ZERO
	if low != Vector2.ZERO:
		var dv := Vector2.from_angle(low.angle()) * _grid_at(d, 0, low.angle())
		if low_z + dv.y < float(fit.get("clear", -INF)):
			dv.y = float(fit["clear"]) - low_z
		ends = Vector3(dv.x, 0.0, dv.y)
	var out := {}
	for pair: Array in meshes:
		var mi: MeshInstance3D = pair[0]
		var tm: Transform3D = pair[1]
		var back := tm.affine_inverse()
		var n_in := tm.basis.inverse().transposed()   # normals into the model's frame, and back
		var n_out := tm.basis.transposed()
		var mesh := ArrayMesh.new()
		for si in mi.mesh.get_surface_count():
			var arr := mi.mesh.surface_get_arrays(si)
			var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			var has_n: bool = arr[Mesh.ARRAY_NORMAL] is PackedVector3Array
			var nrm: PackedVector3Array = arr[Mesh.ARRAY_NORMAL] if has_n else PackedVector3Array()
			var has_t: bool = arr[Mesh.ARRAY_TANGENT] is PackedFloat32Array and (arr[Mesh.ARRAY_TANGENT] as PackedFloat32Array).size() >= v.size() * 4
			var tan: PackedFloat32Array = arr[Mesh.ARRAY_TANGENT] if has_t else PackedFloat32Array()
			for i in v.size():
				var p := tm * v[i]
				var a := Vector2(p.x, p.z - mid).angle()
				var f := clampf((p.y - y0) / step, 0.0, rows - 1.0)
				var r0 := floori(f)
				var r1 := mini(r0 + 1, rows - 1)
				var t := f - r0
				var m := lerpf(_grid_at(d, r0, a), _grid_at(d, r1, a), t)
				var w := clampf((below - p.y) / 0.07, 0.0, 1.0) if below > -INF else 0.0
				w = w * w * (3.0 - 2.0 * w)
				v[i] = back * (p + Vector3(cos(a) * m, 0.0, sin(a) * m).lerp(ends, w))
				var th := lerpf(_grid_at(turn, r0, a), _grid_at(turn, r1, a), t) * (1.0 - w)
				if has_n:
					nrm[i] = (n_out * (n_in * nrm[i]).rotated(Vector3.UP, -th)).normalized()
				if has_t:
					var tv := (back.basis * (tm.basis * Vector3(tan[i * 4], tan[i * 4 + 1], tan[i * 4 + 2])).rotated(Vector3.UP, -th)).normalized()
					tan[i * 4] = tv.x
					tan[i * 4 + 1] = tv.y
					tan[i * 4 + 2] = tv.z
			arr[Mesh.ARRAY_VERTEX] = v
			if has_n:
				arr[Mesh.ARRAY_NORMAL] = nrm
			if has_t:
				arr[Mesh.ARRAY_TANGENT] = tan
			mesh.add_surface_from_arrays(mi.mesh.surface_get_primitive_type(si), arr, [], _lods(mi.mesh, si))
			mesh.surface_set_material(si, mi.mesh.surface_get_material(si))
		out[String(item.get_path_to(mi))] = mesh
	return out


## A mesh surface's lower-detail levels, for a copy with the same vertices: {edge length: its indices}.
static func _lods(mesh: Mesh, si: int) -> Dictionary:
	var sd := RenderingServer.mesh_get_surface(mesh.get_rid(), si)
	var size := (sd.get("index_data", PackedByteArray()) as PackedByteArray).size() / maxi(int(sd.get("index_count", 0)), 1)
	var out := {}
	for lod: Dictionary in sd.get("lods", []):
		var raw: PackedByteArray = lod.get("index_data", PackedByteArray())
		var idx := PackedInt32Array()
		if size == 4:
			idx = raw.to_int32_array()
		else:
			idx.resize(raw.size() / 2)
			for j in idx.size():
				idx[j] = raw.decode_u16(j * 2)
		out[float(lod.get("edge_length", 0.0))] = idx
	return out


## The lower hull of points (height, distance): the chain under them all, by height.
static func _lower_hull(pts: Array) -> PackedVector2Array:
	pts.sort_custom(func(a: Vector2, b: Vector2) -> bool: return a.x < b.x or (a.x == b.x and a.y < b.y))
	var h := PackedVector2Array()
	for p: Vector2 in pts:
		while h.size() >= 2 and (h[h.size() - 1] - h[h.size() - 2]).cross(p - h[h.size() - 2]) <= 0.0:
			h.remove_at(h.size() - 1)
		h.append(p)
	return h


## A lower hull's distance at height y: between its two points round y (its end's past them; INF when empty).
static func _hull_at(h: PackedVector2Array, y: float) -> float:
	if h.is_empty():
		return INF
	if y <= h[0].x:
		return h[0].y
	for j in range(1, h.size()):
		if y <= h[j].x:
			return lerpf(h[j - 1].y, h[j].y, (y - h[j - 1].x) / maxf(h[j].x - h[j - 1].x, 1e-6))
	return h[h.size() - 1].y


## A grid's value (rows × WRAP_N) in row r at angle a (radians), between its two nearest angles.
static func _grid_at(g: PackedFloat32Array, r: int, a: float) -> float:
	var f := a / TAU * WRAP_N
	var i := floori(f)
	return lerpf(g[r * WRAP_N + posmod(i, WRAP_N)], g[r * WRAP_N + posmod(i + 1, WRAP_N)], f - i)


## A grid of rows × WRAP_N values with INF where there is none, filled: each gap from the same angle in the nearest
## rows above and below (between them by height), then what is left from the nearest angles round its row (0 when
## a row has none at all).
static func _grid_fill(g: PackedFloat32Array, rows: int) -> PackedFloat32Array:
	var out := g.duplicate()
	for i in WRAP_N:
		for r in rows:
			if g[r * WRAP_N + i] < INF:
				continue
			var lo := r - 1
			while lo >= 0 and g[lo * WRAP_N + i] == INF:
				lo -= 1
			var hi := r + 1
			while hi < rows and g[hi * WRAP_N + i] == INF:
				hi += 1
			if lo >= 0 and hi < rows:
				out[r * WRAP_N + i] = lerpf(g[lo * WRAP_N + i], g[hi * WRAP_N + i], float(r - lo) / float(hi - lo))
			elif lo >= 0 or hi < rows:
				out[r * WRAP_N + i] = g[(lo if lo >= 0 else hi) * WRAP_N + i]
	for r in rows:
		var row := out.slice(r * WRAP_N, (r + 1) * WRAP_N)   # read as it was before this row's gaps are filled
		var none := row.count(INF) == WRAP_N
		for i in WRAP_N:
			if row[i] < INF:
				continue
			if none:
				out[r * WRAP_N + i] = 0.0
				continue
			var before := -1
			var after := -1
			for k in WRAP_N:
				if before < 0 and row[posmod(i - k, WRAP_N)] < INF:
					before = posmod(i - k, WRAP_N)
				if after < 0 and row[posmod(i + k, WRAP_N)] < INF:
					after = posmod(i + k, WRAP_N)
			var db := posmod(i - before, WRAP_N)
			var dn := posmod(after - i, WRAP_N)
			out[r * WRAP_N + i] = lerpf(row[before], row[after], float(db) / float(db + dn))
	return out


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


## Small worn items fitted to the body (shoes, gloves, bands, scarves) cast no shadow: the body under them casts it,
## and each would draw again in the shadow pass (a phone's frame).
static func _no_shadow(n: Node) -> void:
	var all := n.find_children("*", "GeometryInstance3D", true, false)
	if n is GeometryInstance3D:
		all.append(n)
	for m in all:
		(m as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
