class_name ClubLamps
extends Node3D
## The club's warm lamps in the evening (docs/pitch-turf.md, "At night"): live spot lights from the layout's lights of
## type spot (spec/docs/packs.md), over the terrace and from the gate path's lantern, on the people and the club's
## things with no lightmap. Static for the light bake (the parts with a lightmap have the bake's light, so these skip
## them), no shadows, and render layer 1 unless the layout says other layers (the ground keeps the parts that reach
## across it on other layers). Off by day; in the evening they come up with the floodlights.
##
## Spots, not omni lights: in the evening the floodlights' spots reach every part and person already, so these give
## no mesh a new kind of light. The web's and the phones' renderers (Compatibility, Mobile) build a shader variant for
## each kind of light a mesh has, and a mesh's first omni light would build one in the frame where it appears (a stall
## as the evening starts); a spot more is one more turn of the light loop.
##
## A lamp with `layers` lights those render layers instead: the night spots light only the ground's small parts on
## layers of their own (5: the flags and the warm-up's kit with the bunting's south half; 6: the clubhouse's front; 7:
## the tea hut), which the lamps on layer 1 do not reach well, with no spot more on the big parts or the people.
##   ClubLamps.dress(parent, layout, cycle)   the soccer club (SoccerWorld): null when the layout has none
##   ClubLamps.lights_of(layout)              the lamps as SpotLight3D nodes, not in a scene (tests count them)

const LAYERS := 1   ## the render layers they light (a lamp's own `layers` aside)


var _lamps: Array = []   ## [SpotLight3D, day energy, evening energy]


static func dress(parent: Node3D, layout: Dictionary, cycle: EveningCycle) -> ClubLamps:
	var lights := lights_of(layout)
	if parent == null or lights.is_empty():
		return null
	var c := ClubLamps.new()
	c.name = "ClubLamps"
	for s in lights:
		c.add_child(s)
		c._lamps.append([s, float(s.get_meta("day_energy")), float(s.get_meta("evening_energy"))])
	parent.add_child(c)
	c.set_evening(cycle.m if cycle != null else 0.0)
	if cycle != null:
		cycle.changed.connect(c.set_evening)
	return c


## The layout's lights of type spot (`position`, `target`, `range`, `angle` in degrees, `attenuation` with distance (1
## when none), `angle_attenuation` toward the cone's edge (1.4 when none), `colour`, `day` and `evening` `intensity`,
## `layers`: the render layers it lights, 1 to 19 ([1] when none)) as spot lights, each with metas day_energy and
## evening_energy, at the day's energy.
static func lights_of(layout: Dictionary) -> Array[SpotLight3D]:
	var out: Array[SpotLight3D] = []
	for l: Variant in layout.get("lights", []):
		if not (l is Dictionary) or String((l as Dictionary).get("type", "")) != "spot":
			continue
		var d: Dictionary = l
		var at: Variant = _v3(d.get("position"))
		var to: Variant = _v3(d.get("target"))
		if at == null or to == null or (to as Vector3).is_equal_approx(at as Vector3):
			continue
		var s := SpotLight3D.new()
		s.name = String(d.get("id", "lamp"))
		var dir: Vector3 = (to as Vector3) - (at as Vector3)
		s.transform = Transform3D(Basis.looking_at(dir, Vector3.UP if absf(dir.normalized().y) < 0.99 else Vector3.FORWARD), at)
		s.spot_range = float(d.get("range", 6.0))
		s.spot_angle = float(d.get("angle", 45.0))
		s.spot_attenuation = float(d.get("attenuation", 1.0))
		s.spot_angle_attenuation = float(d.get("angle_attenuation", 1.4))
		s.light_color = Color.html(String(d.get("colour", "#ffffff")))
		s.light_bake_mode = Light3D.BAKE_STATIC
		s.shadow_enabled = false
		s.light_specular = 0.3
		s.light_cull_mask = cull_mask(d.get("layers"))
		var day: Variant = d.get("day", {})
		var ev: Variant = d.get("evening", {})
		s.set_meta("day_energy", float((day as Dictionary).get("intensity", 0.0)) if day is Dictionary else 0.0)
		s.set_meta("evening_energy", float((ev as Dictionary).get("intensity", 0.0)) if ev is Dictionary else 0.0)
		s.light_energy = float(s.get_meta("day_energy"))
		s.visible = s.light_energy > 0.001
		out.append(s)
	return out


## The lamps, as SpotLight3D nodes (EveningCycle.warm_lamps lights them for its frames).
func lights() -> Array:
	var out: Array = []
	for e: Array in _lamps:
		out.append(e[0])
	return out


## Follows the world's evening (EveningCycle.changed: 0 day, 1 evening).
func set_evening(m: float) -> void:
	for e: Array in _lamps:
		var en := lerpf(float(e[1]), float(e[2]), m)
		(e[0] as SpotLight3D).light_energy = en
		(e[0] as SpotLight3D).visible = en > 0.001


## The cull mask of a lamp's `layers` (render layers 1 to 19): LAYERS when it has none, or none in range. Layer 20 is
## the evening warm-up's (EveningCycle.WARM_LAYER): through it the lamps light one person's mesh for two frames, so a
## lamp on it would light that mesh then.
static func cull_mask(layers: Variant) -> int:
	var mask := 0
	if layers is Array:
		for l: Variant in layers:
			if (l is int or l is float) and int(l) >= 1 and int(l) <= 20 and 1 << (int(l) - 1) != EveningCycle.WARM_LAYER:
				mask |= 1 << (int(l) - 1)
	return mask if mask != 0 else LAYERS


static func _v3(a: Variant) -> Variant:
	return Vector3(float(a[0]), float(a[1]), float(a[2])) if a is Array and (a as Array).size() >= 3 else null
