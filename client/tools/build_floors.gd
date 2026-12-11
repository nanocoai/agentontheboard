extends SceneTree
## Builds a pack's floor scenes from its baked office (office/*.glb + office/layout.json): the floor GLBs, the
## CC0 props, the room lights, a LightmapGI, reflection probes and an occluder. Scenes hold no scripts (packs are
## data-only); the GLBs' PBR materials come from their import settings.
##   node packs/tools/fetch-sources.mjs && Godot --headless --path client --script res://tools/bake_assets.gd
##   node packs/tools/set-import.mjs packs/default && Godot --headless --path client --import
##   Godot --headless --path client --script res://tools/make_office_materials.gd -- --pack=default
##   Godot --headless --path client --import
##   Godot --headless --path client --script res://tools/build_floors.gd -- --pack=default [--floors=ground]
## Then bake light and occluders with the editor (needs a GPU, opens a window):
##   Godot --editor --path client -- --bake-occluders=res://packs/default/office/ground.tscn \
##         --bake-lightmaps=res://packs/default/office/ground.tscn
## Optional, for devices whose CPU holds the frame back: join the static shell parts (about 23 % fewer draw calls)
##   Godot --path client --script res://tools/merge_shell.gd -- --pack=default
## The default pack is not joined: on Apple Silicon the GPU holds the frame back, so the join did not raise the
## frame rate, and joined parts lose their own LODs. A joined floor cannot be baked again: build it again first.
##
## Lights: three.js lights from the layout, by role:
##   on all day (shop booth): baked (static)
##   on all day and brighter at night (floor lamps): baked at the day level + a dynamic "evening" light for the rest
##   night only (desk lamps): dynamic, off by day
##   party (disco): dynamic, off
##   sun, window fill, sky: not here; the client's EveningCycle drives them
## Dynamic lights carry metadata day_energy / evening_energy and join the "office_lamps" group.

## three.js intensity -> Godot energy. Godot multiplies a light's energy by pi (so a Lambert surface under energy 1
## gets 1 x albedo) where three.js does not, and Godot's omni/spot attenuation is the decay exponent itself with the
## same smooth cutoff at the range, so the same light is: energy = intensity / pi, attenuation = decay.
const LIGHT_SCALE := 1.0 / PI
## The baked sky is occluded by the walls (the web's sky light is not), so it bakes brighter than the layout's HDRI
## intensity to keep the airy look; tuned against the web screenshots.
const SKY_BAKE_GAIN := 2.0
const PROP_DIRS := ["assets/props"]   ## runtime copies made by tools/bake_assets.gd

var pack := "default"
var only: PackedStringArray = []
var pack_dir := ""
var layout: Dictionary = {}
var tint := Color.WHITE   ## the look's warm grade, folded into every light colour (see EveningCycle)


func _init() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--pack="):
			pack = a.trim_prefix("--pack=")
		elif a.begins_with("--floors="):
			only = a.trim_prefix("--floors=").split(",", false)
	pack_dir = "res://packs/%s" % pack
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(pack_dir.path_join("office/layout.json")))
	if typeof(parsed) != TYPE_DICTIONARY:
		printerr("build_floors: no office/layout.json in %s" % pack_dir)
		quit(1)
		return
	layout = parsed
	var t: Array = layout.get("environment", {}).get("grade", {}).get("tint", [1, 1, 1])
	tint = Color(t[0], t[1], t[2])
	for f: Dictionary in layout.get("floors", []):
		var fid := String(f["id"])
		if not only.is_empty() and not only.has(fid):
			continue
		var scene := _build_floor(f)
		var path := pack_dir.path_join(String(f.get("scene", "office/%s.tscn" % fid)))
		var ps := PackedScene.new()
		var err := ps.pack(scene)
		if err == OK:
			err = ResourceSaver.save(ps, path)
		print("floor %s -> %s (%s): %d surfaces upgraded, %d props, %d baked + %d dynamic lights" % [
			fid, path, error_string(err), scene.get_meta("upgraded", 0), scene.get_node("Props").get_child_count(),
			scene.get_meta("baked_lights", 0), scene.get_meta("dynamic_lights", 0)])
		scene.free()
	quit()


func _build_floor(f: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "Floor_" + String(f["id"])
	var shell := Node3D.new()
	shell.name = "Shell"
	root.add_child(shell)
	shell.owner = root
	var upgraded := 0
	for glb: String in f.get("glbs", []):
		var p := pack_dir.path_join("office/" + glb)
		if not ResourceLoader.exists(p):
			push_warning("build_floors: missing %s" % p)
			continue
		var inst := (load(p) as PackedScene).instantiate()
		inst.name = glb.get_basename()
		shell.add_child(inst)
		inst.owner = root
	root.set_meta("upgraded", upgraded)   # materials come from the import settings (tools/make_office_materials.gd)
	var props := Node3D.new()
	props.name = "Props"
	root.add_child(props)
	props.owner = root
	var areas: Array = f.get("areas", [])
	for pr: Dictionary in layout.get("props", []):
		if not areas.is_empty() and not areas.has(String(pr.get("area", ""))):
			continue
		var scene := _prop_scene(String(pr["slug"]))
		if scene == null:
			continue
		var n := scene.instantiate() as Node3D
		n.name = String(pr.get("id", pr["slug"])).validate_node_name()
		n.transform = _xform(pr)
		props.add_child(n)
		n.owner = root
	var lights := Node3D.new()
	lights.name = "Lights"
	root.add_child(lights)
	lights.owner = root
	var baked := 0
	var dynamic := 0
	for l: Dictionary in layout.get("lights", []):
		var area := String(l.get("area", "all"))
		if area != "all" and not areas.is_empty() and not areas.has(area):
			continue
		if area == "all" and String(f["id"]) != "ground":
			continue   # building-wide lights live once, on the ground floor scene
		for node in _lights_for(l):
			lights.add_child(node)
			node.owner = root
			if node.light_bake_mode == Light3D.BAKE_STATIC:
				baked += 1
			else:
				dynamic += 1
	root.set_meta("baked_lights", baked)
	root.set_meta("dynamic_lights", dynamic)
	var lm := LightmapGI.new()
	lm.name = "LightmapGI"
	lm.quality = LightmapGI.BAKE_QUALITY_HIGH
	lm.bounces = 3
	lm.bounce_indirect_energy = 1.0
	lm.directional = true
	lm.interior = false   # the cutaway office is open at the top: the sky lights it
	lm.use_denoiser = true
	lm.denoiser_strength = 0.1
	# The bake's sky is one colour: the mean of the sky the client draws for unbaked surfaces (office_sky.gdshader:
	# the layout's HDRI at its intensity plus the hemisphere light). A custom Sky looks like the natural choice, but
	# the lightmapper reads a sky's radiance map, and Godot fills that map only when a viewport draws the sky, so a
	# sky that only the bake uses comes out black: tried, the baked light then had a median of 0.002 and the day and
	# evening bakes were the same. The gain stands in for the open sky the web's unshadowed ambient assumes.
	lm.environment_mode = LightmapGI.ENVIRONMENT_MODE_CUSTOM_COLOR
	var sky_day := _sky_mean("day")
	lm.environment_custom_color = Color(sky_day[0], sky_day[1], sky_day[2])
	lm.environment_custom_energy = SKY_BAKE_GAIN
	lm.texel_scale = 1.0
	lm.set_meta("bake_variants", _bake_variants())
	lm.max_texture_size = 8192
	lm.generate_probes_subdiv = LightmapGI.GENERATE_PROBES_SUBDIV_8
	root.add_child(lm)
	lm.owner = root
	var occ := OccluderInstance3D.new()
	occ.name = "Occluders"
	root.add_child(occ)
	occ.owner = root
	var level := float(f.get("level_y", 0.0))
	for i in 2:
		var rp := ReflectionProbe.new()
		rp.name = "Reflections_%d" % i
		rp.update_mode = ReflectionProbe.UPDATE_ONCE
		rp.box_projection = true
		rp.interior = true
		rp.enable_shadows = true
		# the box from 5 mm above the floor to 5.2 m: a floor exactly on its bottom face takes the probe's picture or the
		# sky's by the rounding of each pixel on the web (the Compatibility renderer), a look that flips from load to load
		rp.size = Vector3(13, 5.195, 17)
		rp.position = Vector3(-3.5 + i * 12.5, level + 2.6025, 1.5)
		rp.ambient_mode = ReflectionProbe.AMBIENT_DISABLED
		root.add_child(rp)
		rp.owner = root
	return root


## One bake per time of day (addons/office_tools runs them): the sun's bounce and the lamps' bounce change, and so
## does the sky. The client swaps the evening data in when the evening comes (EveningCycle).
func _bake_variants() -> Dictionary:
	var sun: Dictionary = {}
	for l: Dictionary in layout.get("lights", []):
		if String(l.get("id", "")) == "sun":
			sun = l
	var out := {}
	for v in ["day", "evening"]:
		var entry := {"lamps": v, "sky_energy": SKY_BAKE_GAIN, "sky_colour": _sky_mean(v)}
		if not sun.is_empty():
			var st: Dictionary = sun.get(v, sun.get("day", {}))
			var from := _v3(sun.get("position", [-17.5, 15, 4.5]))
			var to := _v3(sun.get("target", [0, 0, 0]))
			var dir := (to - from).normalized()
			var col := Color.html(String(st.get("colour", "#ffffff"))) * tint
			entry["sun"] = {"direction": [dir.x, dir.y, dir.z], "colour": col.to_html(false), "energy": _energy(float(st.get("intensity", 0.0)))}
		out[v] = entry
	return out


## The mean radiance of the sky the client draws at this time of day ("day" or "evening"), as [r, g, b] (it can pass 1):
## the HDRI's mean (rows weighted by the sky they cover) at the layout's intensity, plus the hemisphere light's mean
## (its sky and ground colours, energy = intensity / PI as for every light), times the grade tint.
func _sky_mean(variant: String) -> Array:
	var env: Dictionary = layout.get("environment", {})
	var hd: Dictionary = env.get("hdri", {})
	var k := float(hd.get("intensity", 0.5))
	if variant == "evening":
		k *= float(hd.get("evening_scale", {}).get("objects", 0.42))
	var c := _hdri_mean(String(hd.get("slug", ""))) * k
	for l: Dictionary in layout.get("lights", []):
		if String(l.get("type", "")) != "hemisphere":
			continue
		var st: Dictionary = l.get(variant, l.get("day", {}))
		var top := Color.html(String(st.get("colour", l.get("colour", "#ffffff")))).srgb_to_linear()
		var bottom := Color.html(String(st.get("ground_colour", "#000000"))).srgb_to_linear()
		var e := _energy(float(st.get("intensity", l.get("intensity", 0.0))))
		c += Vector3(top.r + bottom.r, top.g + bottom.g, top.b + bottom.b) * 0.5 * e
	c *= Vector3(tint.r, tint.g, tint.b)
	return [snappedf(c.x, 0.0001), snappedf(c.y, 0.0001), snappedf(c.z, 0.0001)]


var _hdri_means := {}


## The mean of an HDRI's pixels, each row weighted by the share of the sky it covers (an equirect's rows near the
## poles cover less). Zero when the pack has no such HDRI.
func _hdri_mean(slug: String) -> Vector3:
	if _hdri_means.has(slug):
		return _hdri_means[slug]
	var m := Vector3.ZERO
	var path := ProjectSettings.globalize_path(pack_dir.path_join("assets/hdris/%s_1k.exr" % slug))
	var img := Image.load_from_file(path) if slug != "" and FileAccess.file_exists(path) else null
	if img and not img.is_empty():
		img.convert(Image.FORMAT_RGBF)
		var w := img.get_width()
		var h := img.get_height()
		var ws := 0.0
		for y in range(0, h, 2):
			var wt := cos((float(y) + 0.5) / h * PI - PI / 2.0)
			for x in range(0, w, 2):
				var p := img.get_pixel(x, y)
				m += Vector3(p.r, p.g, p.b) * wt
				ws += wt
		m /= ws
	_hdri_means[slug] = m
	return m


func _shadow_flags(n: Node) -> void:
	# The bake marks parts that should not cast shadows (node extras cast_shadow = false).
	for mi: MeshInstance3D in n.find_children("*", "MeshInstance3D", true, false):
		var ex: Variant = mi.get_meta("extras", {})
		if typeof(ex) == TYPE_DICTIONARY and (ex as Dictionary).get("cast_shadow", true) == false:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func _prop_scene(slug: String) -> PackedScene:
	for d: String in PROP_DIRS:
		for cand in ["%s/%s/%s.gltf" % [d, slug, slug], "%s/%s/%s.glb" % [d, slug, slug]]:
			var p := pack_dir.path_join(cand)
			if ResourceLoader.exists(p):
				return load(p) as PackedScene
	push_warning("build_floors: no model for prop %s (run packs/tools/fetch-sources.mjs, then tools/bake_assets.gd)" % slug)
	return null


func _v3(a: Variant, d := Vector3.ZERO) -> Vector3:
	if typeof(a) == TYPE_ARRAY and (a as Array).size() >= 3:
		return Vector3(a[0], a[1], a[2])
	return d


func _xform(pr: Dictionary) -> Transform3D:
	var q := Quaternion.IDENTITY
	var r: Variant = pr.get("rotation", null)
	if typeof(r) == TYPE_ARRAY and (r as Array).size() == 4:
		q = Quaternion(r[0], r[1], r[2], r[3]).normalized()
	var s: Variant = pr.get("scale", 1.0)
	var sv := Vector3.ONE * float(s) if typeof(s) in [TYPE_FLOAT, TYPE_INT] else _v3(s, Vector3.ONE)
	return Transform3D(Basis(q).scaled(sv), _v3(pr.get("position", [0, 0, 0])))


func _energy(intensity: float) -> float:
	return intensity * LIGHT_SCALE


func _lights_for(l: Dictionary) -> Array[Light3D]:
	var out: Array[Light3D] = []
	var type := String(l.get("type", "point")).to_lower()
	if not (type.contains("point") or type.contains("spot")):
		return out
	var day: Dictionary = l.get("day", {})
	var eve: Dictionary = l.get("evening", day)
	var di := float(day.get("intensity", 0.0)) if bool(day.get("visible", true)) else 0.0
	var ei := float(eve.get("intensity", 0.0)) if bool(eve.get("visible", true)) else 0.0
	var id := String(l.get("id", type))
	if id.begins_with("disco"):
		var d := _make_light(l, type, 0.0, Color.html(String(day.get("colour", "#ffffff"))))
		d.name = id
		d.light_bake_mode = Light3D.BAKE_DISABLED
		d.visible = false
		d.add_to_group("office_disco", true)
		out.append(d)
		return out
	var base := minf(di, ei)
	if base > 0.0:
		var s := _make_light(l, type, _energy(base), Color.html(String(day.get("colour", "#ffffff"))))
		s.name = id
		s.light_bake_mode = Light3D.BAKE_STATIC
		s.shadow_enabled = true   # the bake reads it; EveningCycle turns the live shadow off (the lightmap has it)
		out.append(s)
	var extra_day := di - base
	var extra_eve := ei - base
	if extra_day > 0.0 or extra_eve > 0.0:
		var d2 := _make_light(l, type, _energy(extra_day), Color.html(String(eve.get("colour", day.get("colour", "#ffffff")))))
		d2.name = id + ("_evening" if base > 0.0 else "")
		d2.light_bake_mode = Light3D.BAKE_DISABLED
		d2.shadow_enabled = false
		d2.set_meta("day_energy", _energy(extra_day))
		d2.set_meta("evening_energy", _energy(extra_eve))
		d2.add_to_group("office_lamps", true)
		d2.visible = extra_day > 0.0
		out.append(d2)
	return out


func _make_light(l: Dictionary, type: String, energy: float, col: Color) -> Light3D:
	var pos := _v3(l.get("position", [0, 0, 0]))
	var dist := float(l.get("distance", 0.0))
	var decay := float(l.get("decay", 2.0))
	var n: Light3D
	if type.contains("spot"):
		var s := SpotLight3D.new()
		s.spot_range = dist if dist > 0.0 else 14.0
		s.spot_angle = rad_to_deg(float(l.get("angle", PI / 4.0)))
		s.spot_angle_attenuation = lerpf(0.6, 3.0, float(l.get("penumbra", 0.3)))
		s.spot_attenuation = decay
		n = s
		var tgt := _v3(l.get("target", null), pos + Vector3.DOWN)
		if tgt.distance_to(pos) > 0.01:
			var up := Vector3.UP if absf((tgt - pos).normalized().y) < 0.99 else Vector3.FORWARD
			s.transform = Transform3D(Basis.looking_at(tgt - pos, up), pos)
	else:
		var o := OmniLight3D.new()
		o.omni_range = dist if dist > 0.0 else 12.0
		o.omni_attenuation = decay
		n = o
		n.position = pos
	if not type.contains("spot"):
		n.position = pos
	n.light_energy = energy
	n.light_indirect_energy = 1.0
	n.light_color = col * tint
	n.light_size = 0.0          ## point highlights like the web's; a sized light made big glare spots on the glossy parquet
	n.light_specular = 0.35
	n.shadow_blur = 1.5
	return n
