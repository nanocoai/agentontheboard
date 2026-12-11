class_name WorldSky
extends RefCounted
## A sport world's sky, turned to the world's sun (docs/worlds.md, "The look"). The sky file (an HDRI) has its sun
## somewhere in its picture, and the layout's sun light comes from its own direction: unless the sky is turned to
## match, the light from the sky (reflections on glass, the ambient light on people) comes from another side than the
## shadows. The layout says where the sky file's sun is (environment.hdri.sun: [u, v], across from the picture's left
## edge and down from its top, 0 to 1; its builder finds it in the file, spec/docs/packs.md), and every sport world
## turns its sky so that sun stands where its sun light comes from (SportWorld). The office keeps its own turn
## (environment.hdri.rotation_y).


## The sky shader's turn (hdri_rotation, radians) that shows the picture's column `sun_u` in the direction `to_sun`
## (from the ground toward the sun; only its heading counts). The shader reads the picture at
## u = atan(d.x, -d.z) / TAU + 0.5 + turn / TAU for a direction d (app/office/office_sky.gdshader).
static func turn_to(to_sun: Vector3, sun_u: float) -> float:
	return wrapf(TAU * (sun_u - 0.5) - atan2(to_sun.x, -to_sun.z), -PI, PI)


## Turns the evening cycle's sky so the sky file's sun stands where the sun light comes from, as its setup read them
## from the layout (EveningCycle.cfg: the hdri's `sun`, the light `sun`'s position and target). The turn, or NAN when
## the layout does not say where the sky's sun is, or the sun light has no heading (straight overhead): then the sky
## keeps the layout's rotation_y.
static func turn(evening: EveningCycle) -> float:
	var hdri: Dictionary = evening.cfg.get("hdri", {})
	var at: Variant = hdri.get("sun")
	var light: Dictionary = evening.cfg.get("sun", {})
	var from: Variant = light.get("position")
	var to: Variant = light.get("target", [0, 0, 0])
	if not (at is Array and (at as Array).size() == 2 and from is Array and (from as Array).size() == 3
			and to is Array and (to as Array).size() == 3):
		return NAN
	var d := Vector3(float(from[0]) - float(to[0]), float(from[1]) - float(to[1]), float(from[2]) - float(to[2]))
	if Vector2(d.x, d.z).length() < 0.001:
		return NAN
	var t := turn_to(d, float(at[0]))
	evening.sky_mat.set_shader_parameter("hdri_rotation", t)
	return t
