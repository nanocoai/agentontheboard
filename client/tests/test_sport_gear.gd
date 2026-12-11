extends Node
## Checks the sport gear (spec/docs/packs.md "Sport gear", "Worn in a match", "The trophy shelf"): the body as made
## (BodyShape: its parts, face, hands, feet, crown); the shirt drawn on it (ShirtArt: a safe look, the block digits,
## the panel behind a busy pattern's number, the picture's number on the back and the front, a shell that moves with
## the body and stays between the hem and the shoulders); the worn gear (Wear: shoes and gloves on both sides, the
## other side mirrored; a scarf round the body under the face; a headband round the head above the face; none of them
## nor the shirt casts a shadow, the body does; an outfit hides the shirt); the match kit (MatchKit: numbers, the
## keeper's colour, the second colour, the gear for the sport, dressing and undressing); celebrations (Celebrate: their
## lengths, the act a person wears, the run kept at the end); and the trophy shelf's order (OfficeItems.shelf_refs).
## Uses the default pack's sport items.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_sport_gear.tscn

const PackIndex := preload("res://app/office/pack_index.gd")
const PACK := "default"

var _failed := 0
var _checks := 0
var _cat := {}
var _chars: Array[OfficeCharacter] = []


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	for id: String in ["shirt-classic", "shirt-stripes", "shirt-hoops", "boots-classic", "boots-gold", "court-shoes", "keeper-gloves",
			"wristbands", "headband", "sport-shades", "scarf-stripes", "flag-cape", "move-knee-slide", "move-backflip", "cap", "wings"]:
		var it := PackIndex.item(PACK, id)
		_cat[id] = {"id": id, "item": "%s:%s" % [PACK, id], "slot": String(it.get("slot", "")), "themes": it.get("themes", [])}
	_body()
	_shirt_art()
	await _wear()
	_wrapped()
	_match_kit()
	await _celebrate()
	_shelf()
	# the characters go at the end (one freed in the frame it was made in makes the dummy renderer complain)
	await get_tree().process_frame
	for c in _chars:
		c.queue_free()
	print("test_sport_gear: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed else 0)


func _body() -> void:
	var blue := _char("b1", "bot-blue")
	var s := BodyShape.of(blue)
	_check(s != null and not s.parts.is_empty(), "the body is read from its skinned mesh")
	if s == null:
		return
	_check(BodyShape.of(blue) == s, "one shape a cast model, kept")
	_check(s.has_face() and s.face.position.y > s.lo and s.face.end.y < s.top, "the face's box is on the body (got %s)" % s.face)
	_check(s.lo > 0.2 and s.lo < 0.4 and s.top > 1.4, "the torso's bottom and the body's top (got %.3f, %.3f)" % [s.lo, s.top])
	for side: int in [1, -1]:
		var h: AABB = s.hand[side]
		var f: AABB = s.foot[side]
		_check(h.size.x > 0.1 and h.size.x < 0.25 and h.get_center().x * side > 0.6, "a hand ball at each arm's end (side %d: %s)" % [side, h])
		_check(f.size.z > 0.15 and f.position.y < 0.02 and f.get_center().x * side > 0.0, "a foot on the floor on each side (side %d: %s)" % [side, f])
	var sec := s.section(0.6)
	_check(float(sec["w"]) > 0.3 and float(sec["front"]) > 0.2 and float(sec["back"]) < -0.2, "the outline at a height (got %s)" % [[sec["w"], sec["front"], sec["back"]]])
	var r := s.ring(0.6, 0.01)
	_check(float(r["w"]) >= float(sec["w"]) + 0.01 - 0.0001, "a ring goes round the outline, with the gap")
	var sky := _char("b2", "bot-sky")
	var ss := BodyShape.of(sky)
	_check(ss != null and ss.crown < ss.top - 0.2 and ss.crown > ss.face.end.y, "the crown is under the antenna, over the face (got %.3f, top %.3f)" % [ss.crown, ss.top])


func _shirt_art() -> void:
	var look := ShirtArt.look_of({"pattern": "zigzag", "colours": ["#123456", "nope"], "number": 140})
	_check(look["pattern"] == "plain" and (look["colours"] as Array).size() == 2 and int(look["number"]) == 99,
		"a look made safe: an unknown pattern is plain, a bad colour replaced, the number at most 99 (got %s)" % look)
	_eq(ShirtArt.digit_rects("8").size(), 7, "an 8 has every bar")
	_eq(ShirtArt.digit_rects("1").size(), 2, "a 1 is a bar and a flag")
	var n10 := ShirtArt.number_rects(10)
	_check(is_equal_approx(float(n10["width"]), 2 * ShirtArt.DW + ShirtArt.DGAP), "two digits with the gap between")
	var stripes := ShirtArt.look_of({"pattern": "stripes", "colours": ["#2e6fd8", "#ffffff", "#1d2433"], "number": 10})
	_check(ShirtArt.panel_colour(stripes).is_equal_approx(Color("ffffff")), "a dark number: the panel is the second colour")
	var hoops := ShirtArt.look_of({"pattern": "hoops", "colours": ["#1f9d55", "#ffffff", "#ffffff"], "number": 7})
	_check(ShirtArt.panel_colour(hoops).is_equal_approx(Color("1f9d55")), "a number in the second colour: the panel is the main colour")
	# the picture: the number on the back (u 0.5), the small one on the front, the main colour elsewhere
	var m := {"hem": 0.33, "top": 0.9, "big_y": 0.63, "small_y": 0.67, "back": 0.35, "front": 0.36, "front_room": 0.45}
	var img := ShirtArt.paint(ShirtArt.look_of({"pattern": "plain", "colours": ["#d64541", "#ffffff", "#1d2433"], "number": 8}), m)
	_check(img.get_size() == ShirtArt.TEX, "the picture's size")
	var dark := Color("1d2433")
	_check(_count(img, Rect2i(220, 0, 72, 256), dark) > 200, "the big number on the back")
	_check(_count(img, Rect2i(440, 0, 72, 256), dark) > 10, "the small number on the front")
	_check(_count(img, Rect2i(100, 0, 60, 256), dark) == 0, "nothing on the sides")
	_check(img.get_pixel(128, 250).is_equal_approx(Color("d64541")), "the main colour")
	var c := _char("s1", "bot-coral")
	var shirt := ShirtArt.make(c, stripes)
	_check(shirt != null and shirt.get_parent() == c.skeleton, "the shirt goes under the skeleton")
	if shirt == null:
		return
	var shell := shirt.get_child(0) as MeshInstance3D
	_check(shell != null and shell.skin == (c.model.get_node(BodyShape.of(c).parts[0]["path"]) as MeshInstance3D).skin,
		"the shell moves with the body: the same skin")
	_check(shell != null and shell.mesh.get_surface_count() == 2, "two surfaces: the painted body, the trims")
	if shell != null and shell.mesh.get_surface_count() == 2:
		var a := shell.mesh.surface_get_arrays(0)
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var s := BodyShape.of(c)
		var reg := ShirtArt.region(s)
		var lo := INF
		var hi := -INF
		for p in v:
			lo = minf(lo, p.y)
			hi = maxf(hi, p.y)
		_check(lo > float(reg["hem"]) - 0.02 and hi < float(reg["top"]) + 0.02, "between the hem and the shoulders (got %.3f-%.3f)" % [lo, hi])
		_check((a[Mesh.ARRAY_TEX_UV] as PackedVector2Array).size() == v.size(), "the body has its picture's uv")
		_check((shell.mesh.surface_get_arrays(1)[Mesh.ARRAY_COLOR] as PackedColorArray).size() > 0, "the trims have their colours")


func _wear() -> void:
	var c := _char("w1", "bot-blue")
	var s := BodyShape.of(c)
	Wear.dress(c, {"shirt": "shirt-classic", "feet": "boots-classic", "hands": "wristbands", "neck": "scarf-stripes", "hat": "headband"}, _cat)
	for slot: String in ["shirt", "feet", "hands", "neck", "hat"]:
		_check(c.has_meta("worn_" + slot), "%s: worn" % slot)
	var feet := c.get_meta("worn_feet") as Node3D
	_check(feet != null and feet.get_child_count() == 2, "a shoe on each foot")
	if feet != null and feet.get_child_count() == 2:
		var a := feet.get_child(0) as BoneAttachment3D
		var b := feet.get_child(1) as BoneAttachment3D
		_check(a.bone_name == "kneeR" and b.bone_name == "kneeL", "on the legs' bones (got %s, %s)" % [a.bone_name, b.bone_name])
		var sa := (a.get_child(0) as Node3D).transform.basis.determinant()
		var sb := (b.get_child(0) as Node3D).transform.basis.determinant()
		_check(sa > 0.0 and sb < 0.0, "the other foot's shoe is mirrored")
		await get_tree().process_frame
		var at := c.model.global_transform.affine_inverse() * (a.get_child(0) as Node3D).global_position
		_check(absf(at.x - (s.foot[1] as AABB).get_center().x) < 0.03 and at.y < 0.03, "the shoe under the ankle, on the floor (got %s)" % at)
	var hands := c.get_meta("worn_hands") as Node3D
	_check(hands != null and hands.get_child_count() == 2 and (hands.get_child(0) as BoneAttachment3D).bone_name == "armE"
		and (hands.get_child(1) as BoneAttachment3D).bone_name == "cardE", "a band on each forearm")
	var neck := c.get_meta("worn_neck") as BoneAttachment3D
	_check(neck != null and neck.bone_name == "body", "the scarf on the body bone")
	if neck != null:
		var scarf := neck.get_child(0) as Node3D
		await get_tree().process_frame
		var y := (c.model.global_transform.affine_inverse() * scarf.global_position).y
		_check(y < s.face.position.y and y > s.face.position.y - 0.15, "under the face (got %.3f, face from %.3f)" % [y, s.face.position.y])
	var hat := c.get_meta("worn_hat") as BoneAttachment3D
	if hat != null:
		var band := hat.get_child(0) as Node3D
		await get_tree().process_frame
		var ty := (c.model.global_transform.affine_inverse() * band.global_position).y
		_check(ty - 0.13 * band.scale.y > s.face.end.y and ty <= s.crown + 0.15, "the headband round the head over the face (got %.3f)" % ty)
		_check(band.scale.x > 1.0, "fitted round a head wider than the one it was made for (got %.2f)" % band.scale.x)
	# the shirt's shell and the pieces fitted to the body cast no shadow: the body under them casts it
	var casting := []
	for slot: String in ["shirt", "feet", "hands", "neck", "hat"]:
		var n := c.get_meta("worn_" + slot) as Node
		for g in (n.find_children("*", "GeometryInstance3D", true, false) if n != null else []):
			if (g as GeometryInstance3D).cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF:
				casting.append(slot)
	var body := c.model.get_node(s.parts[0]["path"]) as MeshInstance3D
	_check(casting.is_empty() and body.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF,
		"the shirt and the pieces fitted to the body cast no shadow, the body does (casting: %s)" % [casting])
	# an outfit hides the shirt, and taking it off brings the shirt back
	var items: Array = PackIndex.manifest(PACK)["items"]
	items.append({"id": "t-coat", "name": "Coat", "kind": "wearable", "slot": "outfit", "model": "items/cap.glb"})
	var cat2 := _cat.duplicate()
	cat2["coat"] = {"id": "coat", "item": "default:t-coat", "slot": "outfit"}
	Wear.dress(c, {"shirt": "shirt-classic", "outfit": "coat"}, cat2)
	_check(not (c.get_meta("worn_shirt") as Node3D).visible, "an outfit hides the shirt")
	Wear.dress(c, {"shirt": "shirt-classic"}, cat2)
	_check((c.get_meta("worn_shirt") as Node3D).visible, "and it is back without one")
	items.pop_back()
	Wear.dress(c, {}, _cat)
	_check(not c.has_meta("worn_shirt") and not c.has_meta("worn_feet"), "taken off")


func _wrapped() -> void:
	# a headband and a scarf go round a body as a stretched band would: close round it all the way, not in it (round a
	# box-shaped body an ellipse round the whole outline stands off its sides)
	for cast: String in ["bot-mint", "bot-sky"]:
		var c := _char("x-" + cast, cast)
		var s := BodyShape.of(c)
		Wear.dress(c, {"neck": "scarf-stripes", "hat": "headband"}, _cat)
		for slot: String in ["hat", "neck"]:
			var fit: Dictionary = Wear._band_fit(c) if slot == "hat" else Wear._scarf_fit(c)
			var att := c.get_meta("worn_" + slot) as Node3D if c.has_meta("worn_" + slot) else null
			_check(att != null and not fit.is_empty(), "%s: the %s is on" % [cast, slot])
			if att == null or fit.is_empty():
				continue
			var item := att.get_child(0) as Node3D
			var at: Transform3D = fit["at"]
			var pts := PackedVector3Array()   # the item's vertices (the model's frame), above a scarf's ends
			for mi: MeshInstance3D in item.find_children("*", "MeshInstance3D", true, false):
				var tm := at * Wear._chain(mi, item)
				for si in mi.mesh.get_surface_count():
					for v: Vector3 in mi.mesh.surface_get_arrays(si)[Mesh.ARRAY_VERTEX]:
						var p := tm * v
						if p.y >= float(fit.get("below", -INF)):
							pts.append(p)
			# in each direction (5°), how close its nearest point comes to the body's outline at that point's height and
			# angle (the outline every 2 mm up and every half degree round)
			var hulls := {}
			var close := PackedFloat32Array()
			close.resize(Wear.WRAP_N)
			close.fill(INF)
			for p in pts:
				var lv := roundi(p.y / 0.002)
				if not hulls.has(lv):
					hulls[lv] = s.hull_radii(lv * 0.002, at.origin.z, 720)
				var h: PackedFloat32Array = hulls[lv]
				var q := Vector2(p.x, p.z - at.origin.z)
				var j := posmod(roundi(q.angle() / TAU * 720), 720)
				var i := posmod(roundi(q.angle() / TAU * Wear.WRAP_N), Wear.WRAP_N)
				if not h.is_empty() and h[j] > 0.0:
					close[i] = minf(close[i], q.length() - h[j])
			var lo := INF
			var hi := -INF
			for d in close:
				if d < INF:
					lo = minf(lo, d)
					hi = maxf(hi, d)
			_check(lo > -0.006 and hi < 0.02, "%s: the %s close round the body all the way, not in it (%.3f to %.3f m out)" % [cast, slot, lo, hi])
			# the wrapped copy keeps the model's lower-detail levels (far away it is drawn with fewer triangles)
			var made := ItemArt.instance("default:" + ("headband" if slot == "hat" else "scarf-stripes"))
			_check(_lod_counts(item) == _lod_counts(made) and _lod_counts(made).max() > 0,
				"%s: the %s keeps its lower-detail levels (%s, made %s)" % [cast, slot, _lod_counts(item), _lod_counts(made)])
			made.free()


## Each mesh surface's number of lower-detail levels, in order.
func _lod_counts(node: Node) -> Array:
	var out := []
	for mi: MeshInstance3D in node.find_children("*", "MeshInstance3D", true, false):
		for si in mi.mesh.get_surface_count():
			out.append((RenderingServer.mesh_get_surface(mi.mesh.get_rid(), si).get("lods", []) as Array).size())
	return out


func _match_kit() -> void:
	var worn := {"pa": {"shirt": "shirt-stripes"}, "pb": {"shirt": "shirt-stripes"}, "pc": {"shirt": "shirt-classic"},
		"pd": {}, "pe": {"shirt": "shirt-classic"}}
	var players := [{"id": "pa"}, {"id": "pb"}, {"id": "bot:pixel", "bot": true}, {"id": "pc", "role": "gk"}, {"id": "pd"}]
	# the stripes are number 10, the classic shirt 9 (the pack's)
	_eq(MatchKit.own_number(worn["pa"], _cat), 10, "a person's own number is their shirt's")
	_eq(MatchKit.numbers(players, worn, _cat), {"pa": 10, "pb": 2, "bot:pixel": 3, "pc": 9, "pd": 4},
		"own numbers first in order; the rest from 2 up; a keeper with an own number keeps it")
	var p2 := [{"id": "pd", "role": "gk"}, {"id": "pe"}, {"id": "bot:nova", "bot": true}]
	_eq(MatchKit.numbers(p2, worn, _cat), {"pd": 1, "pe": 9, "bot:nova": 2}, "the keeper has 1; bots get numbers too")
	var one := {"pa": {"shirt": "keeper-one"}}
	var cat1 := _cat.duplicate()
	cat1["keeper-one"] = {"id": "keeper-one", "item": "default:shirt-keeper"}
	_eq(MatchKit.numbers([{"id": "pa"}, {"id": "pb", "role": "gk"}], one, cat1), {"pa": 2, "pb": 1}, "number 1 is the keeper's")
	# two keepers, two colours, each far from both sides (the home keeper's first)
	var kc := MatchKit.keeper_colours(Color("d64541"), Color("2e6fd8"))
	_check(kc.size() == 2 and kc[0].is_equal_approx(Color("e8e337")) and kc[1].is_equal_approx(Color("3fcf6f")),
		"red against blue: the home keeper in yellow, the away keeper in green (got %s)" % [kc])
	for sides: Array in [[Color("d64541"), Color("2e6fd8")], [Color("f2d53c"), Color("2e6fd8")], [Color("3fcf6f"), Color("e8e337")],
			[Color("ffffff"), Color("1d2433")], [Color("f08a2c"), Color("d64541")]]:
		var two := MatchKit.keeper_colours(sides[0], sides[1])
		var far := two.all(func(k: Color) -> bool: return MatchKit.distance(k, sides[0]) >= MatchKit.FAR and MatchKit.distance(k, sides[1]) >= MatchKit.FAR)
		_check(not two[0].is_equal_approx(two[1]) and far, "two keepers' colours apart and clear of both sides %s (got %s)" % [sides, two])
	_check(MatchKit.keeper_colours(Color("f2d53c"), Color("2e6fd8"))[0].is_equal_approx(Color("3fcf6f")), "a yellow side: a green keeper")
	_check(MatchKit.second_for(Color("1d2433")).is_equal_approx(Color("ffffff")) and MatchKit.second_for(Color("f4f1ea")).is_equal_approx(Color("1d2433")),
		"white on a dark shirt, navy on a light one")
	var look := MatchKit.shirt_look({"colour": "#2e6fd8", "against": "#d64541", "number": 7})
	_eq(look, {"pattern": "plain", "colours": ["#2e6fd8", "#ffffff", "#ffffff"], "number": 7}, "the team shirt: plain, the side's colour, the number")
	_eq((MatchKit.shirt_look({"colour": "#2e6fd8", "against": "#d64541", "number": 1, "keeper": true})["colours"] as Array)[0], "#e8e337", "the home keeper's shirt")
	_eq((MatchKit.shirt_look({"colour": "#2e6fd8", "against": "#d64541", "side": 1, "number": 1, "keeper": true})["colours"] as Array)[0], "#3fcf6f",
		"the away keeper's shirt: the next colour")
	_eq((MatchKit.shirt_look({"colour": "#d64541", "against": "#2e6fd8", "side": 0, "number": 1, "keeper": true})["colours"] as Array)[0], "#e8e337",
		"the same match from the other side: the home keeper's")
	var mine := {"feet": "boots-gold", "hands": "keeper-gloves", "hat": "headband", "back": "wings", "neck": "scarf-stripes"}
	_eq(MatchKit.gear(mine, _cat, "soccer", false), {"feet": "boots-gold", "hat": "headband"}, "soccer gear; keeper's gloves only in goal")
	_eq(MatchKit.gear(mine, _cat, "soccer", true), {"feet": "boots-gold", "hands": "keeper-gloves", "hat": "headband"}, "in goal: the gloves too")
	_eq(MatchKit.gear({"hands": "wristbands"}, _cat, "soccer", true), {}, "in goal, wristbands are not keeper's gloves")
	_eq(MatchKit.gear({"feet": "court-shoes", "hat": "cap", "hands": "wristbands"}, _cat, "soccer", false), {"hands": "wristbands"},
		"court shoes are padel's; a cap is no sport gear")
	_eq(MatchKit.gear({"feet": "court-shoes", "hat": "sport-shades"}, _cat, "padel", false), {"feet": "court-shoes", "hat": "sport-shades"}, "padel gear")
	var c := _char("m1", "bot-mint")
	Wear.dress(c, mine.merged({"shirt": "shirt-hoops"}), _cat)
	MatchKit.dress(c, mine, _cat, {"colour": "#d64541", "against": "#2e6fd8", "number": 1, "keeper": true, "sport": "soccer"})
	_check(Wear.worn_ref(c, "shirt").begins_with("match:") and c.has_meta("worn_shirt"), "the team's shirt on")
	_check(Wear.worn_ref(c, "feet") == "default:boots-gold" and Wear.worn_ref(c, "hands") == "default:keeper-gloves", "their own boots and gloves")
	_check(Wear.worn_ref(c, "back").is_empty() and Wear.worn_ref(c, "neck").is_empty(), "the rest off for the match")
	MatchKit.dress(c, {"hands": "wristbands"}, _cat, {"colour": "#d64541", "number": 1, "keeper": true, "sport": "soccer"})
	_check(Wear.worn_ref(c, "hands").begins_with("match:gloves") and c.has_meta("worn_hands"), "a keeper in wristbands gets plain gloves")
	MatchKit.dress(c, {}, _cat, {"colour": "#d64541", "number": 1, "keeper": true, "sport": "soccer"})
	_check(Wear.worn_ref(c, "hands").begins_with("match:gloves") and c.has_meta("worn_hands"), "a keeper without gloves gets plain ones")
	var mitt := (c.get_meta("worn_hands") as Node3D).find_children("*", "MeshInstance3D", true, false)
	_check(not mitt.is_empty() and ((mitt[0] as MeshInstance3D).material_override as StandardMaterial3D).albedo_color.is_equal_approx(Color("e8e337")),
		"in the keeper's shirt's colour")
	MatchKit.undress(c, mine.merged({"shirt": "shirt-hoops"}), _cat)
	_check(Wear.worn_ref(c, "shirt") == "default:shirt-hoops" and Wear.worn_ref(c, "back") == "default:wings"
		and Wear.worn_ref(c, "hands") == "default:keeper-gloves", "after the match their own things are back")

	# a body without the bone: the thing is freed, not left over
	var stray := Node3D.new()
	_check(Wear._on_bone(c, "no-such-bone", stray, Transform3D.IDENTITY) == null and not is_instance_valid(stray),
		"no bone: nothing hangs, and the thing is freed")
	# a match's kits change every match: only the newest shirt pictures are kept, and one in use stays with its shirt
	var m: Dictionary = ShirtArt.shell(BodyShape.of(c))["metrics"]
	var held := ShirtArt.texture(ShirtArt.look_of({"pattern": "plain", "colours": ["#d64541", "#ffffff"], "number": 0}), m)
	for i in ShirtArt.TEXTURES_KEPT + 6:
		ShirtArt.texture(ShirtArt.look_of({"pattern": "plain", "colours": ["#d64541", "#ffffff"], "number": i + 1}), m)
	_check(ShirtArt._textures.size() <= ShirtArt.TEXTURES_KEPT and is_instance_valid(held) and held.get_width() == ShirtArt.TEX.x,
		"shirt pictures kept: at most %d (%d), the one held still whole" % [ShirtArt.TEXTURES_KEPT, ShirtArt._textures.size()])


func _celebrate() -> void:
	_eq(Celebrate.act_of({"celebration": "move-backflip"}, _cat), "backflip", "the act a person wears (the pack's)")
	_eq(Celebrate.act_of({}, _cat), "", "none: the plain cheer")
	var c := _char("c1", "bot-gold")
	c.set_process(true)
	_eq(Celebrate.play(c, "moonwalk"), 1.9, "an act the client does not know: a cheer")
	_check(c.act == "cheer", "the cheer plays")
	c.stop_act()
	var secs := Celebrate.play(c, "knee-slide", 0.5)
	_eq(secs, float(Celebrate.ACTS["knee-slide"]), "a knee slide's length")
	_check(Celebrate.playing(c), "it plays")
	var m := c.get_meta("celebrating") as Celebrate
	var mid: Dictionary = m._pose(0.5)
	_check(float(mid["hips"]) > 0.9 and (mid["root"] as Transform3D).origin.y < -0.2, "half way: on the knees, the legs back")
	_check(float(mid["arms"]) > 0.9, "arms wide")
	var end_at: Vector3 = m._pose(1.0)["at"]
	_check(is_equal_approx(end_at.z, (Celebrate.RUN + Celebrate.SLIDE) * 0.5), "the run and slide, scaled by the room (got %s)" % end_at)
	var start := c.position
	for i in 200:
		if not Celebrate.playing(c):
			break
		m._process_modification_with_delta(0.02)
	_check(not Celebrate.playing(c), "it ends")
	_check(c.position.distance_to(start + Vector3(0, 0, end_at.z)) < 0.001, "the character keeps the place the slide took it to (got %s)" % c.position)
	await get_tree().process_frame
	Celebrate.play(c, "airplane")
	var a := c.get_meta("celebrating") as Celebrate
	var back: Vector3 = a._pose(1.0)["at"]
	_check(back.length() < 0.001, "the airplane comes back to where it began")
	_check(absf((a._pose(0.5)["root"] as Transform3D).basis.get_euler().z) > 0.2, "leaning into the turn")
	Celebrate.stop(c)
	_check(not Celebrate.playing(c), "stopped")
	Celebrate.play(c, "backflip")
	var f := c.get_meta("celebrating") as Celebrate
	var top: Transform3D = f._pose(0.47)["root"]
	_check(top.origin.y > 0.5 and top.basis.y.y < -0.8, "half way through the flip: high and upside down (got %s)" % top)
	Celebrate.stop(c)


func _shelf() -> void:
	var cat := {"cup": {"item": "default:club-cup", "slot": "shelf"}, "ball": {"item": "default:match-ball", "slot": "shelf"},
		"gold": {"item": "default:medal-gold", "slot": "shelf"}, "duck": {"item": "default:rubber-duck", "slot": "desk"}}
	var inv := {"pa": {"owned": ["cup", "duck", "ball"], "shown": ["duck", "ball", "cup"]}, "pb": {"owned": ["gold"], "shown": ["gold"]},
		"pc": {"owned": [], "shown": ["cup"]}}
	_eq(OfficeItems.shelf_refs([{"id": "pb"}, {"id": "pa"}, {"id": "pc"}], inv, cat, 3), ["default:medal-gold", "default:match-ball", "default:club-cup"],
		"the people in the feed's order, each one's trophies in the order shown; desk things and what is not owned are left out")
	_eq(OfficeItems.shelf_refs([{"id": "pa"}, {"id": "pb"}], inv, cat, 2), ["default:match-ball", "default:club-cup"], "the rest wait for a free spot")


func _count(img: Image, r: Rect2i, c: Color) -> int:
	var n := 0
	for y in range(r.position.y, r.end.y):
		for x in range(r.position.x, r.end.x):
			if img.get_pixel(x, y).is_equal_approx(c):
				n += 1
	return n


func _char(id: String, cast: String) -> OfficeCharacter:
	var c := OfficeCharacter.new()
	add_child(c)
	c.set_process(false)
	var ok := c.setup({"id": id, "avatar": {"cast": "%s:%s" % [PACK, cast]}}, PackIndex.character(PACK, cast), PackIndex.pack_dir(PACK))
	_check(ok, "the %s character loads" % cast)
	_chars.append(c)
	return c


func _eq(got: Variant, want: Variant, what: String) -> void:
	_check(got == want, "%s (got %s, want %s)" % [what, got, want])


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL ", what)
