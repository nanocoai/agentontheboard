class_name OfficeItems
extends Node3D
## What people bought, in the office (spec/docs/packs.md "Items"), from the feed's shop section: what they wear
## (hat, back, outfit, aura, and sport gear: shirt, shoes, gloves, scarf), their desk (a desk set in place of the
## standard desk, a chair in place of the standard chair, gear in place of the standard monitor or keyboard, desk and
## floor items on the desk's spots, card figures at the front), the trophies they show on a sport world's trophy shelf
## (the layout's `trophy_shelf`), and the office upgrades the team finished, at the layout's fixtures. Desk things and
## upgrades with moving parts move (ItemMotion). Redraws only what changed. An upgrade finished while the office is
## open pops in with a celebration (unlocked).

signal unlocked(upgrade: Dictionary, at: Vector3)

const DESK_TOP := 0.78
## Desk things are made facing the person (+Z); the desk's frame has the person at -Z.
const FACE := PI
const WORN := ["hat", "back", "outfit", "aura", "shirt", "feet", "hands", "neck"]

var office: Office
var _desks := {}       ## seat id -> {sig, root: Node3D, hidden: Array}
var _fixtures := {}    ## upgrade id -> {sig, node: Node3D, hidden: the props it hides}
var _done := {}        ## upgrade id -> true: finished when last seen
var _shelf := {}       ## the trophy shelf: {sig, root}
var _seen_once := false


func setup(o: Office) -> void:
	office = o
	name = "Items"
	Feed.changed.connect(_on_feed_changed)


func _on_feed_changed(sections: PackedStringArray) -> void:
	if not office.people_in() and AppQuit.cold_loading():
		return   # a first start still loads people: the office dresses everyone once they are in (decision 98)
	if "shop" in sections or "people" in sections or "office" in sections or "collectibles" in sections:
		sync()


## Dresses everyone, sets every desk and the office's fixtures from the feed.
func sync() -> void:
	if office == null or office.floors_root == null:
		return
	var shop: Dictionary = Feed.snapshot.get("shop", {})
	var cat := catalog(shop)
	var inv: Dictionary = shop.get("inventory", {})
	var cards := cards_by_owner(Feed.snapshot.get("collectibles", {}))
	var seen := {}
	for id: String in office.characters:
		var c: OfficeCharacter = office.characters[id]
		if not is_instance_valid(c):
			continue
		var mine: Dictionary = inv.get(id, {})
		Wear.dress(c, mine.get("worn", {}), cat, WORN)
		var sid := String(c.get_meta("seat_id", ""))
		if not sid.is_empty():
			seen[sid] = true
			_desk(sid, mine, cat, shop.get("desk", {}), cards.get(id, []))
	for sid: String in _desks.keys():
		if not seen.has(sid):
			_clear_desk(sid)
	_trophies(shop, cat)
	_upgrades(shop)
	_seen_once = true


## One person who just came in (their desk too, when they have a seat).
func sync_one(c: OfficeCharacter) -> void:
	if not is_instance_valid(c) or not c.is_inside_tree():
		return
	var shop: Dictionary = Feed.snapshot.get("shop", {})
	var cat := catalog(shop)
	var mine: Dictionary = (shop.get("inventory", {}) as Dictionary).get(c.person_id, {})
	Wear.dress(c, mine.get("worn", {}), cat, WORN)
	var sid := String(c.get_meta("seat_id", ""))
	if not sid.is_empty():
		var cards: Array = cards_by_owner(Feed.snapshot.get("collectibles", {})).get(c.person_id, [])
		_desk(sid, mine, cat, shop.get("desk", {}), cards)


## The catalogue by item id.
static func catalog(shop: Dictionary) -> Dictionary:
	var cat := {}
	for it: Variant in shop.get("catalog", []):
		if it is Dictionary:
			cat[String((it as Dictionary).get("id", ""))] = it
	return cat


## Each owner's cards (pack item refs, in the collection's order), from the feed's collectibles section.
static func cards_by_owner(collectibles: Dictionary) -> Dictionary:
	var out := {}
	for c: Variant in collectibles.get("cards", []):
		if not c is Dictionary:
			continue
		var who := String((c as Dictionary).get("owner", ""))
		var ref := String((c as Dictionary).get("item", ""))
		if who.is_empty() or ref.is_empty():
			continue
		if not out.has(who):
			out[who] = []
		(out[who] as Array).append(ref)
	return out


## What stands at a desk when the person has not chosen (spec: the feed's shop.inventory.shown): the newest desk
## items they own, up to the desk's spots (more with a big desk), and the newest floor items.
static func auto_shown(owned: Array, cat: Dictionary, desk_cfg: Dictionary) -> Array:
	var big := false
	for b: Variant in desk_cfg.get("big_desks", []):
		big = big or owned.has(b)
	var cap := int(desk_cfg.get("big_spots", 5)) if big else int(desk_cfg.get("spots", 3))
	var floor_cap := int(desk_cfg.get("floor_spots", 2))
	var on_desk: Array = []
	var on_floor: Array = []
	for id: Variant in owned:
		var slot := String((cat.get(String(id), {}) as Dictionary).get("slot", ""))
		if slot == "desk":
			on_desk.append(id)
		elif slot == "floor":
			on_floor.append(id)
	return on_desk.slice(maxi(0, on_desk.size() - cap)) + on_floor.slice(maxi(0, on_floor.size() - floor_cap))


## The trophies on the shelf (spec/docs/packs.md "The trophy shelf"): item refs, one a spot, in order: the people in
## the feed's order, each person's trophies in the order they showed them; the rest wait for a free spot.
static func shelf_refs(people: Array, inv: Dictionary, cat: Dictionary, spots: int) -> Array:
	var out := []
	for p: Variant in people:
		var id := String((p as Dictionary).get("id", "")) if p is Dictionary else String(p)
		var mine: Dictionary = inv.get(id, {})
		var owned: Array = mine.get("owned", [])
		for s: Variant in mine.get("shown", []):
			var entry: Dictionary = cat.get(String(s), {})
			if String(entry.get("slot", "")) != "shelf" or not owned.has(s) or out.size() >= spots:
				continue
			out.append(String(entry.get("item", "")))
	return out


# --- the trophy shelf ----------------------------------------------------------------------------------------------

func _trophies(shop: Dictionary, cat: Dictionary) -> void:
	var ts: Variant = office.layout.get("trophy_shelf")
	var spots: Array = (ts as Dictionary).get("spots", []) if ts is Dictionary else []
	var refs := shelf_refs(Feed.snapshot.get("people", []), shop.get("inventory", {}), cat, spots.size())
	var sig := JSON.stringify([ts, refs])
	if String(_shelf.get("sig", "")) == sig:
		return
	var old: Variant = _shelf.get("root")
	if old is Node and is_instance_valid(old):
		(old as Node).queue_free()
	_shelf = {"sig": sig, "root": null}
	if refs.is_empty():
		return
	var root := Node3D.new()
	root.name = "TrophyShelf"
	add_child(root)
	var p: Array = (ts as Dictionary).get("position", [0, 0, 0])
	root.position = Vector3(float(p[0]), float(p[1]), float(p[2]))
	root.rotation.y = float((ts as Dictionary).get("yaw", 0.0))
	for i in refs.size():
		var at: Array = spots[i]
		_place(root, String(refs[i]), Vector3(float(at[0]), float(at[1]), float(at[2])), 0.0)
	_shelf["root"] = root


# --- desks -------------------------------------------------------------------------------------------------------

func _desk(sid: String, mine: Dictionary, cat: Dictionary, desk_cfg: Dictionary, cards: Array) -> void:
	var desk := _layout_desk(sid)
	if desk.is_empty():
		return
	var owned: Array = mine.get("owned", [])
	var worn: Dictionary = mine.get("worn", {})
	var ref := func(id: String) -> String: return String((cat.get(id, {}) as Dictionary).get("item", ""))
	var deskset := String(worn.get("deskset", ""))
	var chair := String(worn.get("chair", ""))
	var gear: Array = owned.filter(func(x: Variant) -> bool:
		return String((cat.get(String(x), {}) as Dictionary).get("slot", "")) == "gear")
	var shown: Array = (mine.get("shown", []) as Array).filter(func(x: Variant) -> bool:
		return owned.has(x) and String((cat.get(String(x), {}) as Dictionary).get("slot", "")) != "shelf")
	if shown.is_empty():
		shown = auto_shown(owned, cat, desk_cfg)
	var figures: Array = cards.filter(func(r: Variant) -> bool: return ItemArt.model(String(r)) != null)
	var parts: Array = [deskset, chair, gear, shown, figures]
	for id: Variant in [deskset, chair] + gear + shown:
		parts.append(ref.call(String(id)))
	var sig := JSON.stringify(parts)
	if String((_desks.get(sid, {}) as Dictionary).get("sig", "")) == sig:
		return
	_clear_desk(sid)
	if deskset.is_empty() and chair.is_empty() and gear.is_empty() and shown.is_empty() and figures.is_empty():
		_desks[sid] = {"sig": sig, "root": null, "hidden": []}
		return
	var root := Node3D.new()
	root.name = "Desk_" + sid
	add_child(root)
	var p: Array = desk.get("position", [0, 0, 0])
	root.position = Vector3(float(p[0]), float(p[1]), float(p[2]))
	root.rotation.y = float(desk.get("sitter_facing", 0.0))
	# Desk-local: the person's side at -Z. Desk things face the person (+Z as made), so they turn 180 degrees (FACE).
	var hidden: Array = []
	var top := DESK_TOP
	var floor_x := 0.0
	var set_hides: Array = []
	if not deskset.is_empty():
		var it := ItemArt.pack_item(ref.call(deskset))
		var m := _place(root, ref.call(deskset), Vector3.ZERO, FACE)
		if m != null:
			hidden.append_array(_hide(String(desk.get("node", ""))))
			set_hides = it.get("hides", [])
			for part: Variant in set_hides:
				hidden.append_array(_hide_part(desk, String(part)))
			top = float(it.get("top", DESK_TOP))
			floor_x = float(it.get("floor_x", 0.0))
	if not chair.is_empty():
		var seat := _layout_seat(sid)
		var ch: Dictionary = seat.get("chair", {})
		var cp: Array = ch.get("position", seat.get("position", [0, 0, 0]))
		var at := root.to_local(Vector3(float(cp[0]), float(cp[1]), float(cp[2])))
		var yaw := float(ch.get("yaw", seat.get("facing", 0.0))) - root.rotation.y
		if _place(root, ref.call(chair), Vector3(at.x, 0.0, at.z), yaw) != null:
			hidden.append_array(_hide(String(seat.get("chair_node", ""))))
	var slots: Dictionary = desk.get("slots", {})
	var desk_spots: Array = slots.get("desk_items", [])
	var used := 0
	for g: Variant in gear:
		var r := String(ref.call(String(g)))
		var part := String(ItemArt.pack_item(r).get("replaces", ""))
		if not part.is_empty() and set_hides.has(part):
			continue  # the desk set has its own
		var node := _part_node(desk, part)
		if node != null:
			var at := root.to_local(_middle(node))
			if _place(root, r, Vector3(at.x, top, at.z), FACE) != null:
				hidden.append_array(_hide_part(desk, part))
		elif used < desk_spots.size():
			_place(root, r, _spot(desk_spots[used], top), FACE)
			used += 1
	# card figures at the front of the desk: the newest ones
	var card_spots: Array = slots.get("card_items", [])
	var newest: Array = figures.slice(maxi(0, figures.size() - card_spots.size()))
	for i in newest.size():
		_place(root, String(newest[i]), _spot(card_spots[i], top), FACE)
	var floor_spots: Array = slots.get("floor_items", [])
	var floors := 0
	for s: Variant in shown:
		var entry: Dictionary = cat.get(String(s), {})
		var r := String(entry.get("item", ""))
		var place := String(entry.get("slot", ""))
		var it := ItemArt.pack_item(r)
		if place == "floor" and floors < floor_spots.size():
			var at := _spot(floor_spots[floors], 0.0, true)
			if floor_x > 0.0 and absf(at.x) > 0.01:
				at.x = signf(at.x) * floor_x
			# a leaning item reaches to -X as made, which is +X here: turn it at the spot on the +X side
			_place(root, r, at, 0.0 if bool(it.get("leans", false)) and at.x > 0.0 else FACE)
			floors += 1
		elif place == "desk" and used < desk_spots.size():
			_place(root, r, _spot(desk_spots[used], top), FACE)
			used += 1
	_desks[sid] = {"sig": sig, "root": root, "hidden": hidden}


func _clear_desk(sid: String) -> void:
	var d: Dictionary = _desks.get(sid, {})
	_desks.erase(sid)
	for n: Variant in d.get("hidden", []):
		if n is Node3D and is_instance_valid(n):
			(n as Node3D).visible = true
	var root: Variant = d.get("root")
	if root is Node and is_instance_valid(root):
		(root as Node).queue_free()


## A desk spot (desk-local) at the desk top's height (or on the floor).
static func _spot(a: Variant, top: float, on_floor := false) -> Vector3:
	var v: Array = a
	return Vector3(float(v[0]), 0.0 if on_floor else top, float(v[2]))


## Puts an item's model under `parent` at `at` (its origin on that point), turned by `yaw`, with the pack's
## attach on top. Null when the pack has no model for it.
func _place(parent: Node3D, ref: String, at: Vector3, yaw: float) -> Node3D:
	var scene := ItemArt.model(ref)
	if scene == null:
		return null
	var inst := scene.instantiate()
	var packs := get_tree().root.get_node_or_null("Packs")
	if packs != null and packs.call("downloaded", ItemArt.split(ref)[0]):
		if not PackSafety.clean(inst)["ok"]:
			inst.free()
			return null
	var n := inst as Node3D
	if n == null:
		inst.free()
		return null
	n.position = at
	n.rotation.y = yaw
	var att: Variant = ItemArt.pack_item(ref).get("attach")
	if typeof(att) == TYPE_DICTIONARY:
		var o: Array = (att as Dictionary).get("offset", [0, 0, 0])
		var rot: Array = (att as Dictionary).get("rotation", [0, 0, 0])
		if o.size() == 3:
			n.position += Basis(Vector3.UP, yaw) * Vector3(float(o[0]), float(o[1]), float(o[2]))
		if rot.size() == 3:
			n.rotation_degrees += Vector3(float(rot[0]), float(rot[1]), float(rot[2]))
		n.scale *= float((att as Dictionary).get("scale", 1.0))
	parent.add_child(n)
	ItemMotion.attach(n, ref)  # its moving parts, if the pack item has any
	return n


func _layout_desk(sid: String) -> Dictionary:
	for d: Variant in office.layout.get("desks", []):
		if d is Dictionary and String((d as Dictionary).get("seat", "")) == sid:
			return d
	return {}


func _layout_seat(sid: String) -> Dictionary:
	for s: Variant in office.layout.get("seats", []):
		if s is Dictionary and String((s as Dictionary).get("id", "")) == sid:
			return s
	return {}


## Where a part stands: the middle of its meshes (a baked part's origin may be its desk's, not its own).
static func _middle(n: Node3D) -> Vector3:
	var box := AABB()
	var any := false
	for m: Node in [n] + n.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		if mi == null or mi.mesh == null:
			continue
		var b := mi.global_transform * mi.get_aabb()
		box = b if not any else box.merge(b)
		any = true
	return box.get_center() if any else n.global_position


## A standard part of a desk (`monitor`, `keyboard`) in the office scene, or null.
func _part_node(desk: Dictionary, part: String) -> Node3D:
	if part.is_empty():
		return null
	return _node(String(desk.get(part + "_node", "")))


## Hides a standard part of a desk (with the monitor goes its screen).
func _hide_part(desk: Dictionary, part: String) -> Array:
	var out := _hide(String(desk.get(part + "_node", "")))
	if part == "monitor":
		out.append_array(_hide(String(desk.get("screen_node", ""))))
	return out


func _hide(node_name: String) -> Array:
	var n := _node(node_name)
	if n == null or not n.visible:
		return []
	n.visible = false
	return [n]


func _node(node_name: String) -> Node3D:
	if node_name.is_empty() or office.floors_root == null:
		return null
	return office.floors_root.find_child(node_name, true, false) as Node3D


# --- office upgrades -------------------------------------------------------------------------------------------

func _upgrades(shop: Dictionary) -> void:
	var fixtures: Dictionary = office.layout.get("fixtures", {})
	for u: Variant in shop.get("upgrades", []):
		if not u is Dictionary:
			continue
		var up: Dictionary = u
		var id := String(up.get("id", ""))
		var ref := String(up.get("item", ""))
		var done := bool(up.get("done", false))
		var was := bool(_done.get(id, false))
		_done[id] = done
		# the item names its place in the layout (fixture), else its own id does
		var f: Variant = fixtures.get(String(ItemArt.pack_item(ref).get("fixture", ItemArt.split(ref)[1])), {})
		if not f is Dictionary:
			continue
		var have: Dictionary = _fixtures.get(id, {})
		var sig := JSON.stringify([ref, done, donor_lines(up)])
		if String(have.get("sig", "")) == sig:
			continue
		var old: Variant = have.get("node")
		if old is Node and is_instance_valid(old):
			(old as Node).queue_free()
		for h: Variant in have.get("hidden", []):
			if h is Node3D and is_instance_valid(h):
				(h as Node3D).visible = true
		_fixtures.erase(id)
		if not done or f.is_empty():
			continue
		var fp: Array = f.get("position", [0, 0, 0])
		var at := Vector3(float(fp[0]), float(fp[1]), float(fp[2]))
		var n := _place(self, ref, at, float(f.get("yaw", 0.0)))
		if n == null:
			continue
		n.name = "Upgrade_" + id
		_donor_board(n, ItemArt.pack_item(ref), up)
		# the office's own props it takes the place of (the layout's fixture says which)
		var hidden: Array = []
		for nm: Variant in f.get("hides", []):
			hidden.append_array(_hide(String(nm)))
		_fixtures[id] = {"sig": sig, "node": n, "hidden": hidden}
		if _seen_once and not was:
			var full := n.scale
			n.scale = full * 0.01
			var t := create_tween()
			t.tween_property(n, "scale", full, 0.7).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
			unlocked.emit(up, at)


## Donors, most coins first: "#1 Name · 120 🪙" each.
static func donor_lines(up: Dictionary) -> Array:
	var d: Dictionary = up.get("donors", {})
	var ids: Array = d.keys()
	ids.sort_custom(func(a: Variant, b: Variant) -> bool:
		return int(d[a]) > int(d[b]) or (int(d[a]) == int(d[b]) and String(a) < String(b)))
	var out: Array = []
	for i in ids.size():
		out.append(WorldWords.sentence("#%d %s · %d 🪙" % [i + 1, WorldWords.name_in(Words.name_of(String(ids[i]))), int(d[ids[i]])]))
	return out


## A fixture whose pack item has a `board` (a donor wall) lists who gave, most first. With a `size` the board is a
## panel of its own (it covers the model's plaque, as the web redraws it) with the `title` on top.
func _donor_board(n: Node3D, it: Dictionary, up: Dictionary) -> void:
	var b: Variant = it.get("board")
	if typeof(b) != TYPE_DICTIONARY:
		return
	var bd: Dictionary = b
	var at: Array = bd.get("position", [0, 1.2, 0.05])
	var colour := Color(String(bd.get("colour", "#ffd166")))
	var title := String(bd.get("title", "Thank you!"))
	var lines := donor_lines(up).slice(0, int(bd.get("lines", 8)))
	var board := Node3D.new()
	board.name = "DonorBoard"
	board.position = Vector3(float(at[0]), float(at[1]), float(at[2]))
	n.add_child(board)
	var size: Array = bd.get("size", [])
	if size.size() != 2:
		var l := _board_text(title + "\n" + "\n".join(lines), 48, float(bd.get("pixel_size", 0.0035)), colour)
		board.add_child(l)
		return
	var w := float(size[0])
	var h := float(size[1])
	board.add_child(_board_quad(Vector2(w, h), colour, -0.002))
	board.add_child(_board_quad(Vector2(w - 0.03, h - 0.03), Color("0d1528"), 0.0))
	var px := w / 320.0 * 0.5   # the web draws it on a 320 px wide canvas; Label3D at twice the font size
	var head := _board_text(title, 52, px, colour)
	head.position = Vector3(0, h / 2.0 - 38.0 * w / 320.0, 0.003)
	board.add_child(head)
	var body := lines if not lines.is_empty() else ["Office Champions"]
	for i in body.size():
		var l := _board_text(String(body[i]), 40, px, Color("eafffa") if not lines.is_empty() else Color("8fa3c7"))
		l.position = Vector3(0, h / 2.0 - (78.0 + 32.0 * i) * w / 320.0, 0.003)
		board.add_child(l)


static func _board_text(text: String, size: int, px: float, colour: Color) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font = Ui.font(800, true)
	l.font_size = size
	l.pixel_size = px
	l.modulate = colour
	l.outline_size = 0
	l.double_sided = false
	l.shaded = false
	return l


static func _board_quad(size: Vector2, colour: Color, z: float) -> MeshInstance3D:
	var q := QuadMesh.new()
	q.size = size
	var m := StandardMaterial3D.new()
	m.albedo_color = colour
	m.emission_enabled = true
	m.emission = colour
	m.emission_energy_multiplier = 0.45
	var mi := MeshInstance3D.new()
	mi.mesh = q
	mi.material_override = m
	mi.position.z = z
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi
