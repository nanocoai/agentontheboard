extends Node
## The sport clubs' evening, as EveningCycle draws it from each club's layout (packs/soccer, packs/padel), without the
## club on the screen:
## - people can be seen: the light on somebody away from every lamp (the moonlight, the fill and the sky) is at least
##   SEEN of the day's. Before, it was under a tenth: they were dark shapes, and the ground round the pitch and the
##   courts was black;
## - it is still an evening: less of it than by day, and bluer;
## - the soccer pitch keeps its green: the floodlights and the moonlight together give its grass about the day's light,
##   a little more in the middle (PITCH). Before, its middle got two and a half times the day's: pale grass, washed-out
##   shirts, and the mowing stripes nearly gone;
## - the day is the layout's `day`, whatever the evening says;
## - the light bakes still fit: the layout's `evening` (the sun and the sky, hdri.evening_scale.objects) says what the
##   ground's evening lightmap was made with (its LightmapGI's meta bake_variants), so a look that is only drawn goes in
##   `evening_live` and hdri.evening_scale.live (spec/docs/packs.md, "The evening as it is drawn"), and needs no new
##   bake.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_club_evening.tscn      (TEST_VERBOSE=1 prints every check)

const PackIndex := preload("res://app/office/pack_index.gd")
const CLUBS := [["soccer", "soccer_stadium", "stadium/ground.tscn"], ["padel", "padel_club", "club/club.tscn"]]
const SEEN := 0.4
## The light on the pitch in the evening, as parts of the day's: its middle at most, its corners and goals at least.
const PITCH := [1.5, 0.6]

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	for c: Array in CLUBS:
		await _club(c[0], c[1], c[2])
	print("test_club_evening: %d checks, %d failed" % [_checks, _failed])
	AppQuit.quit(get_tree(), 1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> bool:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)
	return ok


func _club(pack: String, id: String, ground: String) -> void:
	var layout := PackIndex.layout(pack, id)
	if not _check(not layout.is_empty(), "%s: its layout is here" % pack):
		return
	var root := Node3D.new()
	var env := WorldEnvironment.new()
	env.name = "WorldEnvironment"
	root.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	root.add_child(sun)
	var ev := EveningCycle.new()
	ev.name = "Evening"
	root.add_child(ev)
	var floors := Node3D.new()
	root.add_child(floors)
	add_child(root)
	await get_tree().process_frame
	ev.setup(layout, PackIndex.pack_dir(pack), floors)
	ev.set_mode(EveningCycle.Mode.DAY)
	ev._process(1.0)
	var day := _light(ev)
	_check(_near(ev.fill.light_energy, float(_of(layout, "window_fill")["day"]["intensity"]) / PI)
		and _near(float(ev.sky_mat.get_shader_parameter("hemi_energy")), float(_of(layout, "sky")["day"]["intensity"]) / PI),
		"%s by day: the layout's day" % pack)
	ev.set_mode(EveningCycle.Mode.EVENING)
	ev._process(1.0)
	var night := _light(ev)
	_check(night.get_luminance() >= SEEN * day.get_luminance(), "%s in the evening: people away from the lamps get %.0f %% of the day's light"
		% [pack, 100.0 * night.get_luminance() / day.get_luminance()])
	_check(night.get_luminance() < 0.9 * day.get_luminance() and night.b / night.r > day.b / day.r,
		"%s: and it is still an evening: darker and bluer than the day (%s, %s)" % [pack, night, day])
	var scene := FileAccess.get_file_as_string(PackIndex.pack_dir(pack).path_join(ground))
	if pack == "soccer":
		_pitch(ev, layout, scene)
	_bake(pack, layout, ground, scene)
	root.queue_free()
	await get_tree().process_frame


## The light on an upright person in the open, half turned to the sun: the two directional lights and the sky's
## hemisphere light (linear, the warm tint in it).
static func _light(ev: EveningCycle) -> Color:
	var up := (Color(ev.sky_mat.get_shader_parameter("hemi_sky")).srgb_to_linear() + Color(ev.sky_mat.get_shader_parameter("hemi_ground")).srgb_to_linear()) * 0.5
	var c := (ev.sun.light_color.srgb_to_linear() * ev.sun.light_energy + ev.fill.light_color.srgb_to_linear() * ev.fill.light_energy) * 0.5 \
		+ up * float(ev.sky_mat.get_shader_parameter("hemi_energy"))
	return c


## The light on the grass (as _light, on a face that looks up): the day's, against the evening's with the floodlights
## as the ground's scene has them and the cycle draws them (EveningCycle.lamp_evening).
func _pitch(ev: EveningCycle, layout: Dictionary, scene: String) -> void:
	var lamps: Array[SpotLight3D] = []
	for part in scene.split("[node name=\"").slice(1):
		if part.begins_with("floodlight_"):
			lamps.append(_lamp(part))
	if not _check(lamps.size() == 4, "soccer: the ground has its four floodlights (%d)" % lamps.size()):
		return
	ev.set_mode(EveningCycle.Mode.DAY)
	ev._process(1.0)
	var day := _on_ground(ev, layout).get_luminance()
	ev.set_mode(EveningCycle.Mode.EVENING)
	ev._process(1.0)
	var got := {}
	for at: Array in [["middle", Vector3.ZERO], ["corner", Vector3(13.0, 0.0, 8.5)], ["goal", Vector3(14.0, 0.0, 0.0)]]:
		var c := _on_ground(ev, layout)
		for l in lamps:
			c += l.light_color.srgb_to_linear() * _spot(l, at[1])
		got[at[0]] = c.get_luminance() / day
	_check(got["middle"] <= PITCH[0] and minf(got["corner"], got["goal"]) >= PITCH[1],
		"soccer: the pitch keeps its green under the floodlights: its middle gets %.0f %% of the day's light, a corner %.0f %%, the goal %.0f %%"
		% [100.0 * got["middle"], 100.0 * got["corner"], 100.0 * got["goal"]])
	for l in lamps:
		l.free()


## The sun (or the moon), the fill and the sky on a face that looks up.
static func _on_ground(ev: EveningCycle, layout: Dictionary) -> Color:
	var c := Color(ev.sky_mat.get_shader_parameter("hemi_sky")).srgb_to_linear() * float(ev.sky_mat.get_shader_parameter("hemi_energy"))
	for p: Array in [["sun", ev.sun], ["window_fill", ev.fill]]:
		var l := _of(layout, p[0])
		var to: Array = l["target"]
		var from: Array = l["position"]
		var down := Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalized()
		c += (p[1] as Light3D).light_color.srgb_to_linear() * ((p[1] as Light3D).light_energy * -down.y)
	return c


## A spot light out of a scene's text (the ground's parts need not be imported for it).
static func _lamp(text: String) -> SpotLight3D:
	var l := SpotLight3D.new()
	var head := text.substr(0, text.find("\n[")) if text.contains("\n[") else text
	for line in head.split("\n"):
		var at := line.find(" = ")
		if at < 0 or line.begins_with("[") or line.contains("type=\""):
			continue
		var v: Variant = str_to_var(line.substr(at + 3))
		var k := line.substr(0, at)
		if k.begins_with("metadata/"):
			l.set_meta(k.trim_prefix("metadata/"), v)
		else:
			l.set(k, v)
	return l


## A spot light's light on the ground at `at`, as the engine's shaders work it out.
static func _spot(l: SpotLight3D, at: Vector3) -> float:
	var to := at - l.transform.origin
	var d := to.length()
	var u := to / d
	var fall := pow(maxf(1.0 - pow(d / l.spot_range, 4.0), 0.0), 2.0) * pow(d, -l.spot_attenuation)
	var edge := cos(deg_to_rad(l.spot_angle))
	var rim := maxf(0.0001, (1.0 - maxf(u.dot(-l.transform.basis.z), edge)) / (1.0 - edge))
	return EveningCycle.lamp_evening(l) * fall * (1.0 - pow(rim, l.spot_angle_attenuation)) * maxf(0.0, -u.y)


## The evening's bake was made with the layout's `evening`: the sun's bounce, and the sky (the sky file's mean at its
## strength and the hemisphere light; the file's mean from the day's, which the same file made).
func _bake(pack: String, layout: Dictionary, scene: String, text: String) -> void:
	var from := text.find("metadata/bake_variants = ")
	if not _check(from >= 0, "%s: the ground says what its light was baked with (%s)" % [pack, scene]):
		return
	var said: Variant = str_to_var(text.substr(from, text.find("\nmetadata/", from + 1) - from).trim_prefix("metadata/bake_variants = "))
	if not _check(said is Dictionary and (said as Dictionary).has("evening"), "%s: for the day and the evening" % pack):
		return
	var b: Dictionary = said
	_check(_near(float(b["evening"]["sun"]["energy"]), float(_of(layout, "sun")["evening"]["intensity"]) / PI),
		"%s: the sun's `evening` is the bake's (%.3f): what is only drawn goes in `evening_live`" % [pack, float(b["evening"]["sun"]["energy"])])
	var hd: Dictionary = layout["environment"]["hdri"]
	var k := float(hd["intensity"])
	var tint := Color(1, 1, 1)
	if pack == "soccer":   # its builder bakes the sky with the picture's tint in it
		var t: Array = layout["environment"]["grade"]["tint"]
		tint = Color(t[0], t[1], t[2])
	var file := (_sky(b["day"], tint) - _hemi(_of(layout, "sky")["day"])) * (1.0 / k)
	var want := file * k * float(hd["evening_scale"]["objects"]) + _hemi(_of(layout, "sky")["evening"])
	var got := _sky(b["evening"], tint)
	_check(absf(want.r - got.r) < 0.002 and absf(want.g - got.g) < 0.002 and absf(want.b - got.b) < 0.002,
		"%s: and so are the sky's `evening` and hdri.evening_scale.objects (%s, %s)" % [pack, want, got])


static func _sky(v: Dictionary, tint: Color) -> Color:
	var c: Array = v["sky_colour"]
	return Color(float(c[0]) / tint.r, float(c[1]) / tint.g, float(c[2]) / tint.b)


static func _hemi(st: Dictionary) -> Color:
	return (Color.html(String(st["colour"])).srgb_to_linear() + Color.html(String(st["ground_colour"])).srgb_to_linear()) * (0.5 * float(st["intensity"]) / PI)


static func _of(layout: Dictionary, id: String) -> Dictionary:
	for l: Dictionary in layout["lights"]:
		if String(l["id"]) == id:
			return l
	return {}


static func _near(a: float, b: float) -> bool:
	return absf(a - b) < 0.0005
