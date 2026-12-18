class_name OfficeSmoke
extends Node3D
## Smoke breaks, as the web's: a person who bought a smoke in the shop (slot "smoke") goes up to the terrace's
## smoking corner now and then, at any level (the rope lets smokers by), lights one of their own at random, takes a
## few drags (the lit end flares, and a breath in the item's colour comes out after each) and goes back to work
## after 14-20 s. The corner has three spots. A break ends early when the person is pulled away: a smack, the
## shop, sleep, or someone leaving the office.
## The office's life sends its smokers here too (start with `life`): such a break lasts until the life ends it (stop:
## the scene is over, or a real event takes the smoker, which plays where they stand), nobody is claimed or sent home
## (the life has them), and its first line shows only where it covers the name of nobody who works.

const DRAG_EVERY := Vector2(4.2, 5.6)    ## seconds between drags
const DRAG_S := 2.6
const EXHALE_AFTER := 2.4                 ## seconds after a drag starts
## The prop in the hand: its lit end (+y) forward and a little up, its +x up (a pipe's bowl), as the web holds it.
const HOLD := Basis(Vector3(0, 0.95066, -0.31022), Vector3(0, 0.31022, 0.95066), Vector3(1, 0, 0))
const RAINBOW := ["ff3d7f", "ffa53d", "ffe03d", "5ff5d2", "3dd6ff", "b388ff"]
const START_LINES := ["{i} Smoke break.", "Five minutes, then back to the PRs.", "{i} Fresh air… sort of.",
	"Who's got a light? {i}"]
const END_LINES := ["Back to it 💪", "Okay. Reviews.", "That hit the spot."]
const LIFE_S := 3600.0                    ## a break of the office's life: until the life ends it (stop)

var director: OfficeDirector
var office: Office
var _on: Dictionary = {}                  ## person id -> the break (see start)


func setup(d: OfficeDirector) -> void:
	director = d
	office = d.office
	name = "Smoke"


## The smokes a person owns (catalogue entries, slot "smoke").
static func smokes_of(id: String) -> Array:
	var shop: Dictionary = Feed.snapshot.get("shop", {})
	var cat := OfficeItems.catalog(shop)
	var mine: Dictionary = (shop.get("inventory", {}) as Dictionary).get(id, {})
	var out := []
	for k: Variant in mine.get("owned", []):
		var it: Dictionary = cat.get(String(k), {})
		if String(it.get("slot", "")) == "smoke":
			out.append(it)
	return out


## True when this office shows a smoking corner.
func has_corner() -> bool:
	return not (office.room("smoke").get("spots", []) as Array).is_empty()


func smoking(id: String) -> bool:
	return _on.has(id)


## Sends a smoker on a break, lighting `item_id` when it is theirs (else one of theirs at random). False when they
## own no smoke, are not free, or the corner's spots are all taken. `life`: a break of the office's life (see the top).
func start(id: String, item_id := "", life := false) -> bool:
	var c: OfficeCharacter = office.characters.get(id)
	var mine := smokes_of(id)
	if c == null or mine.is_empty() or _on.has(id) or not director.can_swing(id):
		return false
	var room := office.room("smoke")
	var spots: Array = room.get("spots", [])
	var taken := {}
	for s: Dictionary in _on.values():
		taken[int(s["spot"])] = true
	var free: Array[int] = []
	for i in spots.size():
		if not taken.has(i):
			free.append(i)
	if free.is_empty():
		return false
	var it: Dictionary = mine.pick_random()
	for m: Dictionary in mine:
		if String(m.get("id", "")) == item_id:
			it = m
	var spot: int = free.pick_random()
	var look := ItemArt.pack_item(String(it.get("item", "")))
	var stats: Dictionary = look.get("stats", {}) if look.get("stats") is Dictionary else {}
	var s := {
		"c": c, "spot": spot, "it": it, "t": 0.0, "dur": randf_range(14.0, 20.0), "drag": 1.2, "exhale": -1.0,
		"prop": null, "ember": null, "ember_e": 1.5, "tip": Vector3.ZERO, "tip_puffs": null, "breath": null,
		"colour": Color(String(look.get("colour", "#d6d6d6"))) if String(look.get("colour", "")).begins_with("#") \
			else Color("d6d6d6"),
		"cloud": float(stats.get("cloud", 1.0)), "lit_tip": float(stats.get("tip", 1.0)) > 0.0,
		"rainbow": float(stats.get("rainbow", 0.0)) > 0.0, "life": life,
	}
	if life:
		s["dur"] = LIFE_S
	_on[id] = s
	if not life:
		director.claim(id)
	Bench.trace("smoke %s %s" % [id, it.get("id", "")])
	_go(id, s, _v3(spots[spot]), _v3(room.get("ashtray", spots[spot])))
	return true


func _go(id: String, s: Dictionary, spot: Vector3, ashtray: Vector3) -> void:
	var c: OfficeCharacter = s["c"]
	if not await director.walk_to(c, spot):
		_end(id, false)
		return
	if _on.get(id) != s:
		return
	if Vector2(c.global_position.x - spot.x, c.global_position.z - spot.z).length() > 0.6:
		_end(id, false)   # another scene walked them elsewhere on the way (the shop): theirs now
		return
	var v := ashtray - spot
	c.rotation.y = atan2(v.x, v.z) + randf_range(-0.6, 0.6)
	if not _light(s):
		_end(id, true)
		return
	var line := String(START_LINES.pick_random()).replace("{i}", ItemArt.emoji(s["it"]))
	# a break of the office's life says it only where it covers the name of nobody who works (OfficeLife.may_say)
	if Feed.feature("ambient_banter", true) and (not bool(s["life"]) or director.life == null or director.life.may_say(c, line)):
		c.say(line, 2.6)


## The prop in the hand, its glowing end, and the two smoke emitters (the lit end's thin curl, the breath).
func _light(s: Dictionary) -> bool:
	var prop := ItemArt.instance(String((s["it"] as Dictionary).get("item", "")))
	if prop == null:
		return false
	add_child(prop)
	s["prop"] = prop
	# the ember: the brightest glow of the prop (a cigarette's tip, a pipe's bowl, a vape's light)
	var best: MeshInstance3D = null
	var best_e := -1.0
	for mi: MeshInstance3D in prop.find_children("*", "MeshInstance3D", true, false):
		var m := mi.get_active_material(0) as BaseMaterial3D
		if m != null and m.emission_enabled and m.emission_energy_multiplier > best_e:
			best = mi
			best_e = m.emission_energy_multiplier
	if best != null:
		var own := best.get_active_material(0).duplicate() as BaseMaterial3D
		best.set_surface_override_material(0, own)
		s["ember"] = own
		s["ember_e"] = best_e
		s["tip"] = best.position + best.get_aabb().get_center()
	var colours := PackedColorArray()
	if s["rainbow"]:
		for h: String in RAINBOW:
			colours.append(Color(h))
	var cloud: float = s["cloud"]
	var tip := office.fx.make_puffer(4, 1.1, false)
	OfficeFx.set_puff(tip, s["colour"], 0.42, 0.03, 0.006, colours)
	add_child(tip)
	s["tip_puffs"] = tip
	var breath := office.fx.make_puffer(maxi(1, roundi(5.0 * cloud)), 1.1, true)
	OfficeFx.set_puff(breath, s["colour"], 0.32, 0.06 * minf(1.8, cloud), 0.04 * cloud, colours)
	add_child(breath)
	s["breath"] = breath
	return true


func _process(delta: float) -> void:
	for id: String in _on.keys():
		var s: Dictionary = _on[id]
		var c: OfficeCharacter = s["c"]
		if not is_instance_valid(c) or not c.is_inside_tree():
			_end(id, false)
			continue
		var prop: Node3D = s["prop"]
		if prop == null:
			continue   # on the way there
		var hit := director.smack != null and director.smack.busy(id)
		if c.is_walking() or c.asleep or hit:
			_end(id, not c.is_walking() and not hit)
			continue
		s["t"] = float(s["t"]) + delta
		var t: float = s["t"]
		prop.global_transform = Transform3D(Basis(Vector3.UP, c.global_rotation.y) * HOLD, c.hand_position())
		s["drag"] = float(s["drag"]) - delta
		if float(s["drag"]) <= 0.0 and t < float(s["dur"]) - 3.0:
			c.do_act("smoke", DRAG_S)
			s["drag"] = randf_range(DRAG_EVERY.x, DRAG_EVERY.y)
			s["exhale"] = EXHALE_AFTER
			s["drag_at"] = t
		elif c.act.is_empty():
			c.do_act("smokeH", 1.0)
		# drawing on it: from 0.6 s into a drag to 2.0 s
		var since := t - float(s.get("drag_at", -10.0))
		var in_drag := c.act == "smoke" and since > 0.6 and since < 2.0
		var ember: BaseMaterial3D = s["ember"]
		if ember != null:
			var k := 4.5 / 1.6 if in_drag else (1.4 + 0.3 * sin(t * 5.0)) / 1.6
			ember.emission_energy_multiplier = float(s["ember_e"]) * k
		var tip: GPUParticles3D = s["tip_puffs"]
		tip.emitting = bool(s["lit_tip"]) and not in_drag
		tip.global_position = prop.global_transform * (s["tip"] as Vector3)
		if float(s["exhale"]) > 0.0:
			s["exhale"] = float(s["exhale"]) - delta
			if float(s["exhale"]) <= 0.0:
				var breath: GPUParticles3D = s["breath"]
				var ry := c.global_rotation.y
				breath.global_position = c.global_position + Vector3(sin(ry) * 0.2, c.head_top() * c.scale.y * 0.56, cos(ry) * 0.2)
				breath.restart()
		if t >= float(s["dur"]):
			if Feed.feature("ambient_banter", true):
				c.say(String(END_LINES.pick_random()), 2.2)
			_end(id, true)


## Ends a break at once, where the smoker stands (the office's life: its scene is over, or a scene takes them).
func stop(id: String) -> void:
	_end(id, false)


## The break is over: the prop goes, the smoke drifts off, and the person walks back (home) or stays where a
## scene that pulled them away put them. A break of the office's life leaves its smoker where they are: the life has
## them, or the scene that ended it does.
func _end(id: String, home: bool) -> void:
	var s: Dictionary = _on.get(id, {})
	if s.is_empty():
		return
	_on.erase(id)
	if s["prop"] != null and is_instance_valid(s["prop"]):
		(s["prop"] as Node).queue_free()
	for k in ["tip_puffs", "breath"]:
		var p: GPUParticles3D = s[k]
		if p != null and is_instance_valid(p):
			p.emitting = false
			get_tree().create_timer(1.6).timeout.connect(p.queue_free)
	var c: OfficeCharacter = s["c"]
	if not is_instance_valid(c) or not c.is_inside_tree():
		return
	if c.act in ["smoke", "smokeH"]:
		c.stop_act()
	if bool(s.get("life", false)):
		return
	if home:
		director.send_home(c)
	elif not c.is_walking():
		director.release(id)


static func _v3(a: Variant) -> Vector3:
	return Vector3(float(a[0]), float(a[1]), float(a[2])) if a is Array and (a as Array).size() == 3 else Vector3.ZERO
