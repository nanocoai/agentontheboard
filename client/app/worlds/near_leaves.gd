class_name NearLeaves
extends Node
## What grows between the camera and what it looks at (a club's trees, bushes and hedges) fades away when the viewer looks
## around, and comes back when the camera goes: a viewer who turns the view of a club with the trees round it close by
## would else look from inside a crown.
##
## At the place where a view keeps the camera nothing fades, however near a tree stands there (the soccer club's view of
## its clubhouse has one 6 m away): those pictures are the pack's. Away from it (a turn, a zoom, a move, a glide to
## another view, a person the camera follows) the trees up to PART of the way to what it looks at are gone. Those behind
## stay whole. Only a few metres between are thinned out, dot by dot, so hardly ever a crown stands there half gone.
## Low plants (pots, beds, hedges) fill the picture from close by only: they fade up to LOW metres.
## It is Godot's distance fade in its dither mode: no blending, so nothing is sorted and it costs next to nothing.
##
## The fade measures from what draws: in a shadow map, from the light, and a lamp close to a tree would cut a hole into
## the tree's shadow. So a mesh that fades casts no shadow, and a copy of it with the pack's own materials, which casts a
## shadow and shows nowhere else, stands in for it there: the shadows stay whole.
##
## The materials are exchanged once, as the club is built (dress), before the render pipelines are built and before the
## web build's first frames: turning the view needs no new shader. Only their two distances change afterwards.

## The packs' materials of what grows (their resource names). A mesh that has one of them is a plant's.
const GROWS: PackedStringArray = ["leaf_cards", "leaf_core", "hedge", "bark"]
## And what else belongs to a plant in such a mesh: the birches' pale trunks.
const ALSO: PackedStringArray = ["wall_white"]
const TALL := 4.0    ## a plants' mesh less tall than this (metres) has no tree in it
const PART := 0.9    ## trees fade up to this part of the way to what the camera looks at: what stands round that stays
const GONE := 0.95   ## nearer than this part of that reach they are gone; from there on they thin out
const LOW := 8.0     ## how far from the camera low plants fade at most (metres)
## How far the camera is from its view's own place, as a part of its distance there (0.1 is a turn of 0.1 rad), when the
## fade begins, and when it has its whole reach: hardly more than nothing, so no crown stays half gone at a small turn.
const STILL := 0.03
const AWAY := 0.08
const EASE := 8.0   ## per second: how fast the reach follows, so a tree goes and comes calmly
const WHOLE := 0.001   ## a reach that fades nothing (0 to 0 would be no number)

var near := 0.0   ## the trees' reach now (metres); 0: nothing fades
var trees: Array[BaseMaterial3D] = []   ## the materials that fade, one for each of the packs': the trees'
var low: Array[BaseMaterial3D] = []     ## and the low plants'
var _rig: WorldCamera
var _home := PackedVector3Array()   ## where the camera was last at its view's own place (WorldCamera.place)


## Makes the plants under `floors` fade for this camera, as a child of `parent`.
static func dress(parent: Node, floors: Node, rig: WorldCamera) -> NearLeaves:
	var out := NearLeaves.new()
	out.name = "NearLeaves"
	out._rig = rig
	var made := [{}, {}]   # the pack's material -> the one that fades: of the trees, of the low plants
	for n: Node in floors.find_children("*", "MeshInstance3D", true, false):
		out._dress_mesh(n as MeshInstance3D, made)
	out.trees.assign(made[0].values())
	out.low.assign(made[1].values())
	out._set_reach(0.0)
	parent.add_child(out)
	return out


func _dress_mesh(mi: MeshInstance3D, made: Array) -> void:
	var fades := PackedInt32Array()
	var plant := false
	for s in (mi.mesh.get_surface_count() if mi.mesh != null else 0):
		var m := mi.get_active_material(s) as BaseMaterial3D
		if m != null and (m.resource_name in GROWS or m.resource_name in ALSO):
			fades.append(s)
			plant = plant or m.resource_name in GROWS
	if not plant:
		return
	if mi.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_ON:
		var shade := MeshInstance3D.new()
		shade.name = "PlantShadow"
		shade.mesh = mi.mesh
		for s in mi.mesh.get_surface_count():
			shade.set_surface_override_material(s, mi.get_surface_override_material(s))
		shade.layers = mi.layers
		shade.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		shade.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
		mi.add_child(shade)
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var mine: Dictionary = made[0 if mi.mesh.get_aabb().size.y >= TALL else 1]
	for s in fades:
		var m := mi.get_active_material(s) as BaseMaterial3D
		if not mine.has(m):
			var f := m.duplicate() as BaseMaterial3D
			f.distance_fade_mode = BaseMaterial3D.DISTANCE_FADE_PIXEL_DITHER
			mine[m] = f
		mi.set_surface_override_material(s, mine[m])


func _process(delta: float) -> void:
	var now := _rig.place()
	var off := away(now, _rig.own_place())
	if off < STILL or _home.is_empty():
		_home = now
	else:
		off = minf(off, away(now, _home))   # a glide to another view fades as the camera goes, not as it is told to
	# a match watched in the club has a camera of its own (SoccerWatch), with the club's own view switched off: its
	# pictures keep every leaf
	var want := 0.0 if get_viewport().disable_3d else reach(off, now[0].distance_to(now[1]))
	if is_equal_approx(near, want):
		return
	_set_reach(want if absf(want - near) < 0.05 else lerpf(near, want, 1.0 - exp(-minf(delta, 0.05) * EASE)))


## How far one place of the camera (where it stands, and what it looks at) is from another, as a part of the other's
## distance; INF from no place.
static func away(now: PackedVector3Array, from: PackedVector3Array) -> float:
	if from.is_empty():
		return INF
	return maxf(now[0].distance_to(from[0]), now[1].distance_to(from[1])) / maxf(from[0].distance_to(from[1]), 0.001)


## Up to how far from the camera trees fade (metres), when it is `off` its view's own place by this much (away) and looks
## at something `dist` metres away.
static func reach(off: float, dist: float) -> float:
	return PART * dist * smoothstep(STILL, AWAY, off)


func _set_reach(m: float) -> void:
	near = m
	for f in trees:
		_fade(f, m)
	for f in low:
		_fade(f, minf(m, LOW))


func _fade(f: BaseMaterial3D, m: float) -> void:
	f.distance_fade_min_distance = m * GONE
	f.distance_fade_max_distance = maxf(m, WHOLE)
