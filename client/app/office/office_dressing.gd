class_name OfficeDressing
extends Node3D
## The parts of the office the client draws from data, so packs stay data-only:
##   signs    the layout gives each sign's place, size and kind; the words come from the feed (office name,
##            sign text) and the rooms (purpose). Text is MSDF, so it stays sharp at any zoom.
##   effects  light pools that fade in at evening (desk screens, desk lamps, floor lamps), sunbeams and dust by
##            day, steam over the mugs and the coffee machine.
## EveningCycle.changed drives the effects (set_evening).

const FONTS := ["SF Pro Rounded", "SF Pro Display", "Helvetica Neue", "Arial", "Noto Sans"]
const POSTER_COLOURS := [["#ff9a5a", "#ff4f8b"], ["#4f9dff", "#38e0c2"], ["#9be15d", "#00b37e"]]
const POSTER_WORDS := ["DEEP WORK", "SHIP IT", "FOCUS"]

var accent := Color("#5ff5d2")
var _font: SystemFont
var _glow_tex: GradientTexture2D
var _pools: Dictionary = {}          ## which -> {mat, colour, day, evening}
var _beam_mat: StandardMaterial3D
var _beam_alpha := Vector2(0.07, 0.0)
var _dust: Array[GPUParticles3D] = []
var _busy_lights: Dictionary = {}    ## room id -> material
var signs: Dictionary = {}           ## sign id -> Node3D
var _board: Node3D                   ## the whiteboard: its "Week" child is drawn again when the week changes
var _board_sig := ""


## `shown`: the layout's floors that the office really shows (office.gd, floors_shown: a build can lack a floor that the
## feed asks for); without it, the ones the feed names.
func build(layout: Dictionary, office: Dictionary, shown := PackedStringArray()) -> void:
	var theme: Dictionary = office.get("theme") if office.get("theme") is Dictionary else {}   # a world names its theme (a string): no look
	if theme.has("accent"):
		accent = Color.html(String(theme["accent"]))
	_font = Ui.named(FONTS, 700)
	_font.multichannel_signed_distance_field = true
	_font.msdf_pixel_range = 12
	_glow_tex = _radial([[0.0, 1.0], [0.35, 0.55], [1.0, 0.0]])
	var by_sign := {}
	for r: Dictionary in layout.get("rooms", []):
		for k in ["sign", "screen"]:
			if r.has(k):
				by_sign[String(r[k])] = r
	var want: Array = Array(shown) if not shown.is_empty() else office.get("layout", {}).get("floors", [])
	var floors := _floor_levels(layout, want)
	var poster_i := 0
	for s: Dictionary in layout.get("signs", []):
		if not _on_shown_floor(s, floors) or (String(s.get("kind", "")) == "wayfinding" and not _focus_rooms_show(layout, want)):
			continue
		var n := _sign(s, by_sign.get(String(s.get("id", "")), {}), office, poster_i)
		if String(s.get("kind", "")) == "poster":
			poster_i += 1
		if n:
			signs[String(s["id"])] = n
	Feed.changed.connect(func(sections: PackedStringArray) -> void:
		if "team" in sections:
			refresh_week())
	for f: Dictionary in layout.get("fx", []):
		if not _on_shown_floor(f, floors):
			continue
		match String(f.get("kind", "")):
			"light_pool":
				_light_pool(f)
			"sunbeam":
				_sunbeam(f)
			"dust":
				_dust_motes(f)
			"steam":
				_steam(f)


## The layout's floors by height, each as [level_y, shown]: an office can show only some floors (`want`, their ids;
## empty means all), and the other floors' signs and effects must not float in the air.
func _floor_levels(layout: Dictionary, want: Array) -> Array:
	var out := []
	for fl: Dictionary in layout.get("floors", []):
		out.append([float(fl.get("level_y", 0.0)), want.is_empty() or want.has(fl.get("id"))])
	out.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	return out


## Whether a focus room is on a shown floor: the sign at the stairs leads to them.
func _focus_rooms_show(layout: Dictionary, want: Array) -> bool:
	return want.is_empty() or (layout.get("rooms", []) as Array).any(func(r: Dictionary) -> bool:
		return String(r.get("purpose", "")) == "focus" and want.has(r.get("floor")))


## Whether a sign or effect stands on a shown floor: the highest floor at or below its height (its position, its
## first steam source or the bottom of its dust box).
func _on_shown_floor(d: Dictionary, floors: Array) -> bool:
	var p: Variant = d.get("position", null)
	if p == null and not (d.get("sources", []) as Array).is_empty():
		p = d["sources"][0]
	if p == null and not (d.get("box", []) as Array).is_empty():
		p = d["box"][0]
	if typeof(p) != TYPE_ARRAY or (p as Array).size() < 2:
		return true
	var shown := true
	for fl: Array in floors:
		if float(p[1]) >= float(fl[0]) - 0.3:
			shown = fl[1]
	return shown


func set_evening(m: float) -> void:
	for which: String in _pools:
		var p: Dictionary = _pools[which]
		var c: Color = p["colour"]
		c.a = lerpf(p["day"], p["evening"], m)
		(p["mat"] as StandardMaterial3D).albedo_color = c
	if _beam_mat:
		var b := _beam_mat.albedo_color
		b.a = lerpf(_beam_alpha.x, _beam_alpha.y, m)
		_beam_mat.albedo_color = b
	for d in _dust:
		d.visible = m < 0.98
		d.amount_ratio = clampf(1.0 - m, 0.0, 1.0)


## A room is in focus use: its busy light glows (0.15 -> 1.6, as on the web) and the do-not-disturb hanger hangs on
## the door with who is inside and until when.
func set_room_busy(room_id: String, busy: bool, who := "", till := "") -> void:
	var mat: StandardMaterial3D = _busy_lights.get(room_id)
	if mat:
		mat.emission_energy_multiplier = 1.6 if busy else 0.15
	var hanger: Node3D = signs.get(room_id + "_dnd_hanger")
	if hanger:
		hanger.visible = busy
		var old := hanger.get_node_or_null("Who")
		if old:
			hanger.remove_child(old)
			old.queue_free()
		if busy and hanger.has_meta("size") and not (who + till).is_empty():
			var sz: Vector2 = hanger.get_meta("size")
			_label(hanger, (who + "\n" + till).strip_edges(), sz.y * 0.1, sz.x * 0.8, Color.WHITE, Vector2(0, -sz.y * 0.32)).name = "Who"


## Writes a room plate again (a focus room: who holds it, until when): its title, its line and the accent bar.
func set_plate(sign_id: String, title: String, sub: String, bar: Color) -> void:
	var root: Node3D = signs.get(sign_id)
	if root == null or not root.has_meta("size"):
		return
	var sz: Vector2 = root.get_meta("size")
	for n: String in ["Title", "Sub", "Accent"]:
		var old := root.get_node_or_null(n)
		if old:
			root.remove_child(old)
			old.queue_free()
	_plate_text(root, sz.x, sz.y, title, sub, bar)


func _plate_text(root: Node3D, w: float, h: float, title: String, sub: String, bar: Color) -> void:
	_panel(root, 0.035, h * 0.8, _glow(bar, 1.2), Vector2(-w * 0.5 + 0.06, 0), 0.002).name = "Accent"
	if sub == "":
		_label(root, title, h * 0.5, w * 0.82, Color(0.96, 0.97, 1.0), Vector2(0.04, 0)).name = "Title"
	else:
		_label(root, title, h * 0.4, w * 0.82, Color(0.96, 0.97, 1.0), Vector2(0.04, h * 0.14)).name = "Title"
		_label(root, sub, h * 0.22, w * 0.82, Color(0.7, 0.74, 0.8), Vector2(0.04, -h * 0.24)).name = "Sub"


# ---------- signs ----------

func _sign(s: Dictionary, room: Dictionary, office: Dictionary, poster_i: int) -> Node3D:
	var kind := String(s.get("kind", ""))
	var size: Array = s.get("size", [1, 0.5])
	var w := float(size[0])
	var h := float(size[1])
	var root := Node3D.new()
	root.name = String(s.get("id", kind)).validate_node_name()
	var q: Array = s.get("rotation", [0, 0, 0, 1])
	var nrm := _v3(s.get("normal", [0, 0, 1]))
	root.transform = Transform3D(Basis(Quaternion(q[0], q[1], q[2], q[3]).normalized()), _v3(s.get("position", [0, 0, 0])) + nrm * 0.012)
	root.visible = bool(s.get("visible_by_default", true))
	root.set_meta("size", Vector2(w, h))
	add_child(root)
	var title := ""
	match kind:
		"logo":
			var text := String((office.get("theme") if office.get("theme") is Dictionary else {}).get("sign_text", office.get("name", "Our office"))).to_upper()
			if String(s.get("style", "")) == "print":
				# printed on glass or the ground: the letters alone
				_label(root, text, h * 0.8, w * 0.96, Color(0.97, 0.98, 1.0), Vector2.ZERO)
			else:
				_panel(root, w, h, _lit(Color("#7a5233"), 0.75))
				_label(root, text, h * 0.42, w * 0.9, Color(1.0, 0.93, 0.8), Vector2.ZERO)
		"whiteboard":
			_panel(root, w, h, _lit(Color("#f7f8fb"), 0.35))
			_board = root
			_board_sig = ""
			refresh_week()
		"shop_sign":
			_panel(root, w, h, _lit(Color("#22252c"), 0.6))
			_label(root, "SHOP", h * 0.62, w * 0.9, Color(1.0, 0.82, 0.45) * 2.2, Vector2.ZERO)
		"room_plate":
			title = _room_name(room, s)
			_panel(root, w, h, _lit(Color("#1c1f26"), 0.55))
			_plate_text(root, w, h, title, _room_line(room), accent)
		"poster":
			var cols: Array = POSTER_COLOURS[poster_i % POSTER_COLOURS.size()]
			_panel(root, w, h, _gradient_mat(Color.html(cols[0]), Color.html(cols[1])))
			var disc := _panel(root, w * 0.42, w * 0.42, _disc_mat(), Vector2(0, h * 0.1), 0.002)
			disc.name = "Circle"
			_label(root, POSTER_WORDS[poster_i % POSTER_WORDS.size()], h * 0.09, w * 0.85, Color.WHITE, Vector2(0, -h * 0.34))
		"busy_light":
			var mat := _glow(Color("#ff3b30"), 0.15)
			_panel(root, w, h, mat)
			if not room.is_empty():
				_busy_lights[String(room.get("id", ""))] = mat
			elif String(s["id"]).ends_with("_busy_light"):
				_busy_lights[String(s["id"]).trim_suffix("_busy_light")] = mat
		"door_hanger":
			_panel(root, w, h, _lit(Color("#d8362f"), 0.6))
			_label(root, "DO NOT\nDISTURB", h * 0.2, w * 0.85, Color.WHITE, Vector2.ZERO)
			root.visible = false
		"live_screen":
			if String(room.get("purpose", "")) == "court" and not Bench.fx_off("padel"):
				# the courtside scoreboard: results, challenges, review debts and the champion, drawn from the feed
				var tv := PadelTv.new()
				tv.name = "PadelTv"
				root.add_child(tv)
				var m := StandardMaterial3D.new()
				m.albedo_color = Color.BLACK
				m.roughness = 0.35
				m.emission_enabled = true
				m.emission = Color.WHITE
				m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY   # glow = the board itself, not white + board
				m.emission_energy_multiplier = 1.05
				m.emission_texture = tv.texture
				m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
				tv.texture_changed.connect(func(t: Texture2D) -> void: m.emission_texture = t)
				var screen := _panel(root, w, h, m)
				screen.name = "Screen"
				root.set_meta("padel_tv", tv)
			else:
				_panel(root, w, h, _glow(Color("#141c30"), 0.6))
				_label(root, "Meeting room", h * 0.12, w * 0.85, Color(0.85, 0.9, 1.0) * 1.4, Vector2(0, h * 0.3)).name = "Head"
				_label(root, "Free for PR huddles", h * 0.1, w * 0.85, accent * 1.3, Vector2(0, 0.02)).name = "Title"
				_label(root, "Stuck on a review? Talk it through here.", h * 0.07, w * 0.85, Color(0.75, 0.8, 0.9) * 1.2,
					Vector2(0, -h * 0.2)).name = "Sub"
		"small_sign":
			_panel(root, w, h, _lit(Color("#1c1f26"), 0.5))
			_label(root, "Lv 5+", h * 0.5, w * 0.85, Color("#ffd27a"), Vector2.ZERO)
		"wayfinding":
			_panel(root, w, h, _lit(Color("#1c1f26"), 0.55))
			_label(root, "Focus rooms  ↑", h * 0.42, w * 0.88, Color(0.96, 0.97, 1.0), Vector2.ZERO)
		"neon_sign":
			title = _room_name(room, s).to_lower()
			_label(root, title, h * 0.62, w * 0.95, Color(1.0, 0.45, 0.85) * 3.0, Vector2.ZERO).add_to_group("office_neon")
		"menu_board":
			_panel(root, w, h, _lit(Color("#2a2e2b"), 0.9))
			_label(root, "COFFEE", h * 0.14, w * 0.85, Color(0.95, 0.94, 0.9), Vector2(0, h * 0.32))
			var items := ["espresso", "flat white", "cortado", "tea"]
			for i in items.size():
				_label(root, items[i], h * 0.085, w * 0.8, Color(0.85, 0.84, 0.8), Vector2(0, h * (0.12 - i * 0.13)))
		_:
			_panel(root, w, h, _lit(Color("#1c1f26"), 0.6))
	return root


## What a room's screen shows (the meeting room's TV): a title and a line under it; `live` marks a meeting going on.
func set_screen(sign_id: String, title: String, sub: String, live: bool) -> void:
	var root: Node3D = signs.get(sign_id)
	if root == null:
		return
	var head := root.get_node_or_null("Head") as Label3D
	var t := root.get_node_or_null("Title") as Label3D
	var u := root.get_node_or_null("Sub") as Label3D
	if head:
		_set_text(head, "● Meeting now" if live else "Meeting room")
		head.modulate = Color(1.0, 0.55, 0.5) * 1.4 if live else Color(0.85, 0.9, 1.0) * 1.4
	if t:
		_set_text(t, title)
	if u:
		_set_text(u, sub)


## New words for a label, at its first size or smaller so they fit its width.
func _set_text(l: Label3D, text: String) -> void:
	var fit: Vector2 = l.get_meta("fit", Vector2(0.1, 1.0))
	var px := fit.x / 96.0
	var widest := 0.0
	for line in text.split("\n"):
		widest = maxf(widest, _font.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, 96).x)
	if widest * px > fit.y:
		px = fit.y / widest
	l.text = text
	l.pixel_size = px


func _room_name(room: Dictionary, s: Dictionary) -> String:
	if room.has("name"):
		return String(room["name"])
	var id := String(room.get("id", s.get("id", "")))
	var num := ""
	for ch in id:
		if ch >= "0" and ch <= "9":
			num += ch
	match String(room.get("purpose", "")):
		"focus":
			return "Focus Room " + num if num != "" else "Focus Room"
		"meeting":
			return "Meeting Room"
		"terrace":
			return "Roof Terrace"
		"smoke":
			return "Smoking"
		"lounge":
			return "Lounge"
		"kitchen":
			return "Coffee"
	return id.capitalize()


func _room_line(room: Dictionary) -> String:
	match String(room.get("purpose", "")):
		"focus":
			return "quiet room · book it for a day"
		"meeting":
			return "open to all · huddles"
		"terrace":
			return "★ level 5 and up"
	return ""


## What the whiteboard says, from the feed's team section: this week's approvals, merges and asks, the last seven
## days' activity as bars from 0 to 1, and the office's level for the sticky note; {loading: true} until the office
## sends it.
static func week_board(team: Variant) -> Dictionary:
	if typeof(team) != TYPE_DICTIONARY:
		return {"loading": true}
	var t: Dictionary = team
	var tot: Dictionary = t.get("totals", {}) if typeof(t.get("totals")) == TYPE_DICTIONARY else {}
	var days: Array = t.get("daily", []) if typeof(t.get("daily")) == TYPE_ARRAY else []
	var vals: Array[float] = []
	for d: Variant in days.slice(maxi(0, days.size() - 7)):
		if d is Dictionary:
			var dd: Dictionary = d
			vals.append(float(dd.get("messages", int(dd.get("approvals", 0)) + int(dd.get("merges", 0)) + int(dd.get("asks", 0)))))
	var top := 0.0
	for v in vals:
		top = maxf(top, v)
	var bars: Array[float] = []
	for v in vals:
		bars.append(v / top if top > 0.0 else 0.0)
	var lv: Dictionary = t.get("office_level", {}) if typeof(t.get("office_level")) == TYPE_DICTIONARY else {}
	return {"loading": false, "approvals": int(tot.get("approvals", 0)), "merges": int(tot.get("merges", 0)),
		"asks": int(tot.get("asks", 0)), "bars": bars, "level": ("LEVEL %d" % int(lv["n"])) if lv.has("n") else "",
		"level_name": String(lv.get("name", ""))}


## The whiteboard, as the web's: THIS WEEK, the approvals and merges, the last days as bars, the asks, and the
## office's level on a sticky note. Drawn again when what it says changes (the feed's team section).
func refresh_week() -> void:
	if _board == null or not is_instance_valid(_board) or not _board.has_meta("size"):
		return
	var k := week_board(Feed.snapshot.get("team"))
	var sig := str(k)
	if sig == _board_sig:
		return
	_board_sig = sig
	var old := _board.get_node_or_null("Week")
	if old:
		_board.remove_child(old)
		old.queue_free()
	var sz: Vector2 = _board.get_meta("size")
	var w := sz.x
	var h := sz.y
	var g := Node3D.new()
	g.name = "Week"
	_board.add_child(g)
	# the web draws it on a 768 x 480 canvas: its points on the board (the middle at 0, y up)
	var at := func(x: float, y: float) -> Vector2: return Vector2((x / 768.0 - 0.5) * w, (0.5 - y / 480.0) * h)
	var loading: bool = k.get("loading", false)
	var ink := Color("#1b2440")
	var grey := Color("#6b7280")
	_label_left(g, "THIS WEEK", h * 0.085, w * 0.6, ink, at.call(36.0, 56.0))
	_label_left(g, "…" if loading else str(k["approvals"]), h * 0.25, w * 0.28, Color("#ff7a3d"), at.call(36.0, 167.0))
	_label_left(g, "…" if loading else str(k["merges"]), h * 0.25, w * 0.28, Color("#7b5cff"), at.call(270.0, 167.0))
	_label_left(g, "approvals", h * 0.0625, w * 0.28, grey, at.call(40.0, 240.0))
	_label_left(g, "merges", h * 0.0625, w * 0.28, grey, at.call(274.0, 240.0))
	var bars: Array = k.get("bars", [])
	var teal := _lit(Color("#21b8a6"), 0.5)
	for i in bars.size():
		var bh := 40.0 + 120.0 * float(bars[i])
		_panel(g, 22.0 / 768.0 * w, bh / 480.0 * h, teal, at.call(531.0 + i * 30.0, 260.0 - bh * 0.5), 0.002).name = "Bar%d" % i
	var asks := int(k.get("asks", 0))
	_label_left(g, "Loading the week…" if loading else "%d ask%s this week" % [asks, "" if asks == 1 else "s"], h * 0.0625,
		w * 0.6, grey if loading else Color("#e11d48"), at.call(36.0, 319.0)).name = "Asks"
	if not String(k.get("level", "")).is_empty():
		_panel(g, 200.0 / 768.0 * w, 110.0 / 480.0 * h, _lit(Color("#ffd54a"), 0.8), at.call(620.0, 385.0), 0.003).name = "Sticky"
		_label_left(g, String(k["level"]), h * 0.0625, w * 0.23, ink, at.call(540.0, 369.0)).position.z = 0.006
		_label_left(g, String(k["level_name"]), h * 0.05, w * 0.23, ink, at.call(540.0, 409.0)).position.z = 0.006


## A label that starts at `at.x` (the web's canvas writes from the left).
func _label_left(parent: Node3D, text: String, height: float, max_w: float, colour: Color, at: Vector2) -> Label3D:
	var l := _label(parent, text, height, max_w, colour, at)
	l.position.x = at.x + _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 96).x * l.pixel_size * 0.5
	return l


func _panel(parent: Node3D, w: float, h: float, mat: Material, at := Vector2.ZERO, z := 0.0) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(w, h)
	mi.mesh = q
	mi.material_override = mat
	mi.position = Vector3(at.x, at.y, z)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


func _label(parent: Node3D, text: String, height: float, max_w: float, colour: Color, at: Vector2) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font = _font
	l.font_size = 96
	var px := height / 96.0
	var lines := text.split("\n")
	var widest := 0.0
	for line in lines:
		widest = maxf(widest, _font.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, 96).x)
	if widest * px > max_w:
		px = max_w / widest
	l.pixel_size = px
	l.set_meta("fit", Vector2(height, max_w))
	l.modulate = colour
	l.outline_size = 0
	l.shaded = false
	l.double_sided = false
	l.alpha_cut = Label3D.ALPHA_CUT_DISCARD
	l.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	l.position = Vector3(at.x, at.y, 0.004)
	l.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(l)
	return l


func _lit(c: Color, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	return m


func _glow(c: Color, energy: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c * 0.3
	m.emission_enabled = true
	m.emission = c
	m.emission_energy_multiplier = energy
	m.roughness = 0.3
	return m


func _gradient_mat(top: Color, bottom: Color) -> StandardMaterial3D:
	var g := Gradient.new()
	g.set_color(0, top)
	g.set_color(1, bottom)
	var t := GradientTexture2D.new()
	t.gradient = g
	t.width = 8
	t.height = 64
	t.fill_from = Vector2(0, 0)
	t.fill_to = Vector2(0, 1)
	var m := StandardMaterial3D.new()
	m.albedo_texture = t
	m.roughness = 0.5
	return m


func _disc_mat() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = _radial([[0.0, 1.0], [0.92, 1.0], [1.0, 0.0]], 64)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	m.alpha_scissor_threshold = 0.5
	m.roughness = 0.5
	return m


func _radial(stops: Array, px := 128) -> GradientTexture2D:
	var g := Gradient.new()
	g.offsets = PackedFloat32Array()
	g.colors = PackedColorArray()
	for st: Array in stops:
		g.add_point(float(st[0]), Color(1, 1, 1, float(st[1])))
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = px
	t.height = px
	return t


# ---------- effects ----------

func _additive(colour: Color, tex: Texture2D, double_sided := false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	m.albedo_color = colour
	m.albedo_texture = tex
	m.disable_fog = true
	m.disable_receive_shadows = true
	if double_sided:
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m


func _flat(f: Dictionary, mat: Material) -> MeshInstance3D:
	var size: Array = f.get("size", [1, 1])
	var q: Array = f.get("rotation", [0, 0, 0, 1])
	var mi := MeshInstance3D.new()
	var mesh := QuadMesh.new()
	mesh.size = Vector2(size[0], size[1])
	mi.mesh = mesh
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.transform = Transform3D(Basis(Quaternion(q[0], q[1], q[2], q[3]).normalized()), _v3(f.get("position", [0, 0, 0])))
	add_child(mi)
	return mi


func _light_pool(f: Dictionary) -> void:
	var which := String(f.get("which", "pool"))
	if not _pools.has(which):
		var op: Dictionary = f.get("opacity", {})
		var c := Color.html(String(f.get("colour", "#ffffff")))
		_pools[which] = {"mat": _additive(c, _glow_tex), "colour": c, "day": float(op.get("day", 0.0)), "evening": float(op.get("evening", 0.3))}
	var mi := _flat(f, _pools[which]["mat"])
	mi.position.y += 0.004   # just above the desk or floor
	mi.name = "pool_" + which


func _sunbeam(f: Dictionary) -> void:
	if _beam_mat == null:
		var op: Dictionary = f.get("opacity", {})
		_beam_alpha = Vector2(float(op.get("day", 0.07)), float(op.get("evening", 0.0)))
		var g := Gradient.new()
		g.offsets = PackedFloat32Array([0.0, 0.3, 0.7, 1.0])
		g.colors = PackedColorArray([Color(1, 1, 1, 0), Color(1, 1, 1, 1), Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
		var t := GradientTexture2D.new()
		t.gradient = g
		t.width = 64
		t.height = 4
		_beam_mat = _additive(Color.html(String(f.get("colour", "#ffe2a8"))), t, true)
	_flat(f, _beam_mat).name = "sunbeam"


func _sprite_mat(colour: Color) -> StandardMaterial3D:
	var m := _additive(colour, _glow_tex)
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.billboard_keep_scale = true   # the particles' own scale (steam grows and fades), not the quad's size only
	m.vertex_color_use_as_albedo = true
	return m


func _dust_motes(f: Dictionary) -> void:
	var box: Array = f.get("box", [[0, 0, 0], [1, 1, 1]])
	var lo := _v3(box[0])
	var hi := _v3(box[1])
	var p := GPUParticles3D.new()
	p.name = "dust"
	p.amount = int(f.get("count", 90))
	p.lifetime = 9.0
	p.preprocess = 9.0
	p.visibility_aabb = AABB(lo - (lo + hi) * 0.5, hi - lo)
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = (hi - lo) * 0.5
	pm.direction = Vector3(0.3, 0.2, 0.1)
	pm.spread = 180.0
	pm.initial_velocity_min = 0.01
	pm.initial_velocity_max = 0.05
	pm.gravity = Vector3(0, -0.004, 0)
	pm.turbulence_enabled = true
	pm.turbulence_noise_strength = 0.4
	pm.turbulence_noise_speed_random = 0.2
	pm.turbulence_influence_min = 0.02
	pm.turbulence_influence_max = 0.06
	var fade := Gradient.new()
	fade.offsets = PackedFloat32Array([0.0, 0.2, 0.8, 1.0])
	fade.colors = PackedColorArray([Color(1, 1, 1, 0), Color(1, 1, 1, 0.8), Color(1, 1, 1, 0.8), Color(1, 1, 1, 0)])
	var ramp := GradientTexture1D.new()
	ramp.gradient = fade
	pm.color_ramp = ramp
	p.process_material = pm
	var q := QuadMesh.new()
	var s := float(f.get("size", 0.05))
	q.size = Vector2(s, s)
	q.material = _sprite_mat(Color.html(String(f.get("colour", "#fff0c8"))))
	p.draw_pass_1 = q
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.position = (lo + hi) * 0.5
	add_child(p)
	_dust.append(p)


func _steam(f: Dictionary) -> void:
	var pm := ParticleProcessMaterial.new()
	var life := float(f.get("life_s", 2.4))
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
	pm.emission_sphere_radius = 0.02
	pm.direction = Vector3.UP
	pm.spread = 12.0
	pm.initial_velocity_min = float(f.get("rise", 0.4)) / life * 0.8
	pm.initial_velocity_max = float(f.get("rise", 0.4)) / life * 1.2
	pm.gravity = Vector3.ZERO
	pm.scale_min = 0.6
	pm.scale_max = 1.0
	var grow := Curve.new()
	grow.add_point(Vector2(0, 0.4))
	grow.add_point(Vector2(1, 1.6))
	var gt := CurveTexture.new()
	gt.curve = grow
	pm.scale_curve = gt
	var fade := Gradient.new()
	fade.offsets = PackedFloat32Array([0.0, 0.25, 1.0])
	fade.colors = PackedColorArray([Color(1, 1, 1, 0), Color(1, 1, 1, 0.22), Color(1, 1, 1, 0)])
	var ramp := GradientTexture1D.new()
	ramp.gradient = fade
	pm.color_ramp = ramp
	var q := QuadMesh.new()
	var s := float(f.get("size", 0.15))
	q.size = Vector2(s, s)
	q.material = _sprite_mat(Color.html(String(f.get("colour", "#ffffff"))))
	for src: Array in f.get("sources", []):
		var p := GPUParticles3D.new()
		p.name = "steam"
		p.amount = int(f.get("per_source", 5))
		p.lifetime = life
		p.preprocess = life
		p.process_material = pm
		p.draw_pass_1 = q
		p.visibility_aabb = AABB(Vector3(-0.3, -0.1, -0.3), Vector3(0.6, 1.0, 0.6))
		p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		p.position = _v3(src)
		add_child(p)


static func _v3(a: Variant) -> Vector3:
	return Vector3(a[0], a[1], a[2]) if typeof(a) == TYPE_ARRAY and (a as Array).size() >= 3 else Vector3.ZERO
