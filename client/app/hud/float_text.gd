class_name FloatText
extends Control
## Speech bubbles, score pops, banners and comic words over characters, as crisp 2D UI that follows 3D points (the
## web office's overlay). Cheap: no render targets, no 3D text.

## The web's pop colours: a gain, a loss, a gift.
const POP_STYLE := {
	"up": [Color("ffc83d"), Color("2a1d00")], "down": [Color("ff4d6d"), Color.WHITE],
	"gift": [Color("d963c4"), Color.WHITE],
}
## The comic burst's star (the web's .smackfx clip path, in fractions of its 290 x 196 box).
const BURST_STAR := [[0.5, 0.0], [0.59, 0.27], [0.82, 0.06], [0.74, 0.34], [1.0, 0.3], [0.8, 0.5], [1.0, 0.72],
	[0.72, 0.66], [0.78, 0.96], [0.57, 0.74], [0.46, 1.0], [0.4, 0.72], [0.16, 0.92], [0.24, 0.63], [0.0, 0.66],
	[0.2, 0.47], [0.02, 0.22], [0.3, 0.3], [0.24, 0.02], [0.42, 0.25]]
const BURST_SIZE := Vector2(290, 196)

## The name pills (set by the office): a speech bubble sits just above its speaker's pill on screen. Placed in
## 3D the gap would shrink to nothing under the office's high, narrow camera and the bubble would cover the name.
var pills: NamePills
var _font: SystemFont
var _heavy: SystemFont
var _weights: Dictionary = {}          ## font weight -> SystemFont (the pops' bold and small lines)
var _star_tex: GradientTexture2D
## {kind, node: Control, follow: Node3D, offset: Vector3, point: Vector3, rise: float (m, or px for pops), t, life}
var _items: Array[Dictionary] = []


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_font = SystemFont.new()
	_font.font_names = PackedStringArray(["SF Pro Rounded", "SF Pro Text", "Helvetica Neue", "Inter", "Roboto", "sans-serif"])
	_font.font_weight = 650
	_font.fallbacks = [Ui.emoji_font()]   # the app's one emoji font (a font without it loads the system's again)
	_heavy = SystemFont.new()
	_heavy.font_names = PackedStringArray(["SF Pro Rounded", "SF Pro Display", "Helvetica Neue", "Inter", "Arial Black", "sans-serif"])
	_heavy.font_weight = 900
	_heavy.fallbacks = [Ui.emoji_font()]
	_warm_up.call_deferred()


## A smack's word burst drawn once as the office loads, at 2 % opacity in a corner and a twentieth of its size, for
## three frames: Godot builds its 2D pipelines and draws its letters then, not on the first hit (on a first start,
## before the system has cached them, the first hit waited for them).
func _warm_up() -> void:
	var b := _burst_node("CLACK!", 2)
	b.modulate.a = 0.02
	b.scale = Vector2(0.05, 0.05)
	b.position = Vector2(2, 2)
	add_child(b)
	for i in 3:
		await get_tree().process_frame
	b.queue_free()


## A speech bubble over a character for some seconds (replaces that character's previous bubble).
func say(who: Node3D, text: String, seconds: float, height: float) -> void:
	for it in _items:
		if it["follow"] == who and it.get("kind") == "say":
			it["node"].queue_free()
			_items.erase(it)
			break
	var panel := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(1, 1, 1, 0.97)
	sb.set_corner_radius_all(14)
	sb.content_margin_left = 12
	sb.content_margin_right = 12
	sb.content_margin_top = 5
	sb.content_margin_bottom = 7
	sb.shadow_color = Color(0, 0, 0, 0.22)
	sb.shadow_size = 8
	sb.shadow_offset = Vector2(0, 3)
	panel.add_theme_stylebox_override("panel", sb)
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", _font)
	l.add_theme_font_size_override("font_size", 13 if Layout.phone else 15)
	l.add_theme_color_override("font_color", Color(0.08, 0.09, 0.12))
	panel.add_child(l)
	panel.pivot_offset = Vector2(0, 0)
	panel.scale = Vector2(0.4, 0.4)
	panel.modulate.a = 0.0
	add_child(panel)
	var tw := panel.create_tween()
	tw.tween_property(panel, "modulate:a", 1.0, 0.12)
	tw.parallel().tween_property(panel, "scale", Vector2.ONE, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	# anchored where the pill is (NamePills: the head + 0.25 m), then lifted on screen above the pill
	_items.append({"kind": "say", "node": panel, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 0.0, "t": 0.0, "life": seconds,
		"id": String(who.get("person_id")) if "person_id" in who else ""})


## The height on screen of what a person is saying now (0 when they say nothing), so a mark over them can sit above it.
func say_height(id: String) -> float:
	var h := 0.0
	for it: Dictionary in _items:
		if it.get("kind") == "say" and String(it.get("id", "")) == id:
			var n: Control = it["node"]
			if is_instance_valid(n) and n.visible:
				h = maxf(h, n.size.y * n.scale.y)
	return h


## A big banner over a character for some seconds ("LEVEL UP!" with "Lv3 Builder" under it): pops in, follows
## them, rises a little and fades.
func banner(who: Node3D, title: String, sub: String, seconds: float, height: float) -> void:
	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.add_theme_constant_override("separation", -4)
	for part: Array in [[title, 34, Color(1.0, 0.84, 0.3)], [sub, 17, Color(1, 1, 1)]]:
		if String(part[0]).is_empty():
			continue
		var l := Label.new()
		l.text = String(part[0])
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.add_theme_font_override("font", _font)
		l.add_theme_font_size_override("font_size", int(part[1]))
		l.add_theme_color_override("font_color", part[2])
		l.add_theme_color_override("font_outline_color", Color(0.05, 0.05, 0.12, 0.92))
		l.add_theme_constant_override("outline_size", 10 if int(part[1]) > 20 else 7)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(l)
	add_child(box)
	box.reset_size()
	box.pivot_offset = box.size * Vector2(0.5, 1.0)
	box.scale = Vector2(0.3, 0.3)
	var tw := box.create_tween()
	tw.tween_property(box, "scale", Vector2(1.12, 1.12), 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(box, "scale", Vector2.ONE, 0.18)
	_items.append({"kind": "banner", "node": box, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 0.5,
		"t": 0.0, "life": seconds, "id": String(who.get("person_id")) if "person_id" in who else ""})


## A score pop over a character (the web's pop()): a pill, yellow for a gain ("up"), red for a loss ("down"),
## violet for a gift, with an optional small line under it. It rises 70 px and fades. `juicy` (feel C): bigger
## text that pulses.
func pop(who: Node3D, text: String, sub: String, kind: String, height: float, juicy := false) -> void:
	var style: Array = POP_STYLE.get(kind, POP_STYLE["up"])
	var panel := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = style[0]
	sb.set_corner_radius_all(12)
	sb.content_margin_left = 11
	sb.content_margin_right = 11
	sb.content_margin_top = 5
	sb.content_margin_bottom = 5
	sb.shadow_color = Color(0, 0, 0, 0.35)
	sb.shadow_size = 9
	sb.shadow_offset = Vector2(0, 6)
	panel.add_theme_stylebox_override("panel", sb)
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 0)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_child(box)
	var ink: Color = style[1]
	for small: bool in [false, true]:
		var line := sub if small else text
		if line.is_empty():
			continue
		var l := Label.new()
		l.text = line
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var f := _weight(600 if small else 800)
		var px := 11 if small else (24 if juicy else 15)
		l.add_theme_font_override("font", f)
		l.add_theme_font_size_override("font_size", px)
		l.add_theme_color_override("font_color", Color(ink, 0.85 if small else 1.0))
		if juicy and not small:
			l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.25))
			l.add_theme_constant_override("shadow_offset_x", 0)
			l.add_theme_constant_override("shadow_offset_y", 2)
		if small:
			# at most 240 px wide, cut with an ellipsis
			l.clip_text = true
			l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
			l.custom_minimum_size.x = minf(240.0, f.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x + 2.0)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(l)
	add_child(panel)
	panel.reset_size()
	panel.pivot_offset = panel.size * 0.5
	_items.append({"kind": "pop", "node": panel, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 70.0,
		"t": 0.0, "life": 2.8 if juicy else 2.4, "juicy": juicy,
		"id": String(who.get("person_id")) if "person_id" in who else ""})


## The web's BONK! over a character who lost points in feel C: big red letters with a white edge; they swell to 1.6
## and back in their first third, rise 70 px like a pop and fade.
func bonk(who: Node3D, height: float, word := "BONK!") -> void:
	var l := Label.new()
	l.text = word
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_theme_font_override("font", _heavy)
	l.add_theme_font_size_override("font_size", 34)
	l.add_theme_color_override("font_color", Color("ff4d6d"))
	l.add_theme_color_override("font_outline_color", Color.WHITE)
	l.add_theme_constant_override("outline_size", 4)
	add_child(l)
	l.reset_size()
	l.pivot_offset = l.size * 0.5
	_items.append({"kind": "bonk", "node": l, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 70.0,
		"t": 0.0, "life": 1.2, "id": String(who.get("person_id")) if "person_id" in who else ""})


## A comic word over a character hit by a smack (the web's burst(): "CLACK!", with "×3" for three waits in one
## hit): a yellow star with the word in red, it pops in big, settles, and fades.
func burst(who: Node3D, word: String, n: int, height: float) -> void:
	var root := _burst_node(word, n)
	root.rotation = deg_to_rad(randf_range(-12.0, 12.0))
	root.scale = Vector2(0.3, 0.3)
	add_child(root)
	_items.append({"kind": "burst", "node": root, "follow": who, "offset": Vector3(0, height + 0.25, 0), "rise": 0.0,
		"t": 0.0, "life": 1.7, "id": ""})


## The burst itself: a star with a shadow and the word (×n for n hits at once), not yet placed.
func _burst_node(word: String, n: int) -> Control:
	var root := Control.new()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.z_index = 10   # over pops and bubbles, as in the web
	root.size = BURST_SIZE
	root.pivot_offset = BURST_SIZE * 0.5
	var pts := PackedVector2Array()
	for q: Array in BURST_STAR:
		pts.append(Vector2(float(q[0]) * BURST_SIZE.x, float(q[1]) * BURST_SIZE.y))
	var shadow := Polygon2D.new()
	shadow.polygon = pts
	shadow.color = Color(0, 0, 0, 0.55)
	shadow.position = Vector2(3, 4)
	root.add_child(shadow)
	var star := Polygon2D.new()
	star.polygon = pts
	star.texture = _burst_texture()
	var uv := PackedVector2Array()
	for p in pts:
		uv.append(p / BURST_SIZE * Vector2(_star_tex.width, _star_tex.height))
	star.uv = uv
	root.add_child(star)
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 4)
	var w := Label.new()
	w.text = word
	w.add_theme_font_override("font", _heavy)
	w.add_theme_font_size_override("font_size", 44)
	w.add_theme_color_override("font_color", Color("ff2d55"))
	w.add_theme_color_override("font_outline_color", Color.WHITE)
	w.add_theme_constant_override("outline_size", 4)
	w.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.55))
	w.add_theme_constant_override("shadow_offset_x", 3)
	w.add_theme_constant_override("shadow_offset_y", 4)
	row.add_child(w)
	if n > 1:
		var x := Label.new()
		x.text = "×%d" % n
		x.add_theme_font_override("font", _heavy)
		x.add_theme_font_size_override("font_size", 31)
		x.add_theme_color_override("font_color", Color("2a1d00"))
		row.add_child(x)
	root.add_child(row)
	row.reset_size()
	row.pivot_offset = row.size * 0.5
	row.position = (BURST_SIZE - row.size) * 0.5
	row.rotation = deg_to_rad(-8.0)
	return root


func _weight(w: int) -> SystemFont:
	if not _weights.has(w):
		var f := SystemFont.new()
		f.font_names = _font.font_names
		f.font_weight = w
		f.fallbacks = [Ui.emoji_font()]
		_weights[w] = f
	return _weights[w]


## The star's fill: the web's radial gradient (pale yellow, yellow, orange) over the box.
func _burst_texture() -> GradientTexture2D:
	if _star_tex == null:
		var g := Gradient.new()
		g.offsets = PackedFloat32Array([0.0, 0.3, 0.55, 1.0])
		g.colors = PackedColorArray([Color("fff6a8"), Color("fff6a8"), Color("ffd400"), Color("ff9500")])
		_star_tex = GradientTexture2D.new()
		_star_tex.gradient = g
		_star_tex.width = 290
		_star_tex.height = 196
		_star_tex.fill = GradientTexture2D.FILL_RADIAL
		_star_tex.fill_from = Vector2(0.5, 0.5)
		# CSS "circle" reaches the farthest corner: 175 px from the middle of a 290 x 196 box
		_star_tex.fill_to = Vector2(0.5 + 175.0 / 290.0, 0.5)
	return _star_tex


func _process(delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var i := _items.size() - 1
	while i >= 0:
		var it: Dictionary = _items[i]
		it["t"] = float(it["t"]) + delta
		var t: float = it["t"]
		var life: float = it["life"]
		var node: Control = it["node"]
		if t >= life or (it["follow"] != null and not is_instance_valid(it["follow"])):
			node.queue_free()
			_items.remove_at(i)
			i -= 1
			continue
		var base: Vector3 = (it["follow"] as Node3D).global_position + it["offset"] if it["follow"] != null else it["point"]
		var k := t / life
		var kind := String(it["kind"])
		if kind != "pop" and kind != "bonk":
			base.y += float(it["rise"]) * (1.0 - pow(1.0 - k, 3.0))
		if cam.is_position_behind(base):
			node.visible = false
		else:
			node.visible = true
			var sp := cam.unproject_position(base)
			var lift := 0.0
			if kind == "say" or kind == "banner" or kind == "pop" or kind == "bonk":
				lift = 6.0 + (pills.pill_height(String(it["id"])) if pills else 0.0)
			if kind == "pop" or kind == "bonk":
				# the web's pop: rises 70 px (eased), fades in the last fifth; feel C pulses it. BONK! swells to 1.6
				# and back in its first third.
				lift += float(it["rise"]) * k * k * (3.0 - 2.0 * k)
				node.modulate.a = 1.0 if k < 0.8 else 1.0 - (k - 0.8) / 0.2
				var sc := 1.0
				if kind == "bonk":
					sc = 1.0 + sin(minf(1.0, k * 3.0) * PI) * 0.6
				elif it.get("juicy", false):
					sc = 1.0 + sin(minf(1.0, k * 4.0) * PI) * 0.5
				node.scale = Vector2(sc, sc)
			if kind == "burst":
				# the web's burst: 0.3 to 1.6 in 0.07 s, settles to 1; the point sits 70 % down the box
				var sc2 := 0.3 + (t / 0.07) * 1.3 if t < 0.07 else 1.0 + 0.6 * exp(-(t - 0.07) * 9.0)
				node.scale = Vector2(sc2, sc2)
				node.position = (sp - Vector2(node.size.x * 0.5, node.size.y * 0.7)).round()
				node.modulate.a = 1.0 if k < 0.8 else 1.0 - (k - 0.8) / 0.2
			else:
				node.position = (sp - Vector2(node.size.x * 0.5, node.size.y + lift)).round()
				if kind == "say" or kind == "banner":   # a bubble by the screen's edge stays whole on screen
					node.position.x = clampf(node.position.x, 4.0, maxf(4.0, size.x - node.size.x - 4.0))
			if kind == "banner":
				node.modulate.a = 1.0 - clampf((k - 0.75) / 0.25, 0.0, 1.0)
			elif kind == "say" and t > life - 0.28:
				node.modulate.a = (life - t) / 0.28
		i -= 1
