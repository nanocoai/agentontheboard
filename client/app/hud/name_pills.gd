class_name NamePills
extends Control
## Name pills over people's heads, drawn as crisp 2D UI that follows the 3D characters: a status dot (mint, amber
## after 8 h of waiting, red after 48 h), the name, the longest wait, and 😤 or 💤 (or what they are up to, such as
## "🛍️ Shopping", in gold). An asleep pill is dimmed. Hidden when behind the camera. Hovering a pill shows who it is,
## what their state means in the office's own time windows, and what they do; a click or a tap on it picks the person,
## like a click on the character. A finger on a pill still turns and zooms the camera, as a finger anywhere does.
## In a sport world or the class the viewer's own pill has a mint edge and stands over the others, and in a sport world
## it says "(you)": a person finds themselves at once.
##
## There the names keep off each other too (apart): the people stand close together, on a phone closer still. A name that
## would lie on another, or under someone else's speech bubble, makes way a little (NamePlaces), with a point down to its
## head when it went up; when there is no room for it, only its dot shows. The office's names stay over their heads.

signal pill_clicked(id: String)

const MINT := Color("5ff5d2")
const AMBER := Color("ffb547")
const RED := Color("ff5c6c")
const ASLEEP := Color("8a93a6")
const TAG := Color("ffd166")      ## what they are up to, such as shopping (the web's shop gold)
const PILL := Color(0.07, 0.09, 0.14, 0.86)
const EDGE := Color(1, 1, 1, 0.08)
const CARDS_S := 1.0              ## where the HUD's cards are is asked again after this long (s)
## What each presence state means, for an office that does not send its time windows (feed office.rules.presence).
const STATE_WORDS := {
	"working": "Working: a live task or recent work",
	"around": "Around: seen recently",
	"away": "Away: not seen for a while",
	"offline": "Offline: no activity lately",
}

var office: Node
## A world can choose a quieter set of labels. The selected person and active speakers always keep theirs.
var shows_name: Callable
var style_name: Callable   ## optional world colours, applied after the standard state and wait indicators
var apart := false                ## the names keep off each other (a sport world)
var pressed := ""                 ## who was pressed last ("": nobody yet),
var at_ball := ""                 ## and who has the ball in the match on the pitch, or had it last (SoccerLive): their
                                  ## names stay whatever the room, as mine does and the one of who is talking
var _pills: Dictionary = {}       ## person id -> {root: PanelContainer, dot, name, wait, emoji}
var _font: Font
var _tags: Dictionary = {}        ## person id -> {text: what they are up to ("🛍️ Shopping"), title: its hover line}
var _playing: Array = []          ## the ids of the people who play a match now (playing)
var _places := NamePlaces.new()   ## where the names that are on the screen go (apart)
var _talking: Dictionary = {}     ## who is saying something now -> their bubble's box (FloatText.speakers)
var _cards: Array[Rect2] = []     ## the HUD's cards,
var _cards_at := -INF             ## and when they were asked for (s)
var _under := false               ## something is drawn under the names (_draw)


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_font = Ui.font(650, true)
	Feed.changed.connect(func(_s: PackedStringArray) -> void: refresh())
	Layout.changed.connect(_resize_all)


## The pill's sizes: 15-point names on the desktop layout; 12 on a phone, as the web's pills (12 px).
static func _sizes() -> Dictionary:
	if Layout.phone:
		return {"text": 12, "emoji": 11, "dot": 6.0, "margins": Vector4(8, 3, 9, 4), "gap": 4}
	return {"text": 15, "emoji": 14, "dot": 8.0, "margins": Vector4(10, 4, 12, 5), "gap": 6}


func _resize_all() -> void:
	for id: String in _pills:
		_resize(_pills[id])
	refresh.call_deferred()   # (a label's own size follows its new text size a little later)


func _resize(p: Dictionary) -> void:
	var z := _sizes()
	var sb := (p["root"] as PanelContainer).get_theme_stylebox("panel") as StyleBoxFlat
	var m: Vector4 = z["margins"]
	sb.content_margin_left = m.x
	sb.content_margin_top = m.y
	sb.content_margin_right = m.z
	sb.content_margin_bottom = m.w
	(p["dot"] as Control).custom_minimum_size = Vector2.ONE * float(z["dot"])
	(p["name"] as Label).add_theme_font_size_override("font_size", int(z["text"]))
	(p["wait"] as Label).add_theme_font_size_override("font_size", int(z["text"]))
	(p["emoji"] as Label).add_theme_font_size_override("font_size", int(z["emoji"]))
	((p["dot"] as Control).get_parent() as HBoxContainer).add_theme_constant_override("separation", int(z["gap"]))
	(p["root"] as Control).reset_size()


## What a person is up to, after their name, in gold ("" clears it), and what their pill says on hover meanwhile
## (in place of their state).
func set_tag(id: String, text: String, title := "") -> void:
	if text.is_empty():
		_tags.erase(id)
	else:
		_tags[id] = {"text": text, "title": title}
	refresh()


## The people who play a match now ([]: nobody any more): their names are at full strength and without 💤, also when they
## are away and only their player is on the pitch (SoccerLive).
func playing(ids: Array) -> void:
	_playing = ids
	refresh()


func add(id: String) -> void:
	if not _pills.has(id):
		_pills[id] = _make_pill(id)
	refresh()


## How far over the point over their head a person's pill reaches on screen (0 when they have none or it is hidden), so
## a speech bubble can sit above it: its height, and how far up it made way.
func pill_height(id: String) -> float:
	return maxf(0.0, pill_size(id).y - pill_shift(id).y)


## The size on screen of a person's pill (zero when they have none or it is hidden), so a moved speech bubble's tail can
## run down beside it (FloatText.tip_for). Where only their dot shows it is the pill's all the same: who starts to talk
## has their name back (_talking), and a bubble's place is found before that.
func pill_size(id: String) -> Vector2:
	var p: Dictionary = _pills.get(id, {})
	if p.is_empty():
		return Vector2.ZERO
	var root := p["root"] as Control
	return root.size if root.visible or _places.names.has(id) else Vector2.ZERO


## How far from its place over the head a person's pill stands now, as it made way for another (zero in the office).
func pill_shift(id: String) -> Vector2:
	var n: NamePlaces.Name = _places.names.get(id)
	return n.shift.round() if n != null and n.here > 0.0 else Vector2.ZERO


## The pills that show now, each one's box on screen (id -> Rect2, global) as the last frame placed it, or where it is
## going: a world that keeps bubbles off the names can tell where they are (SportWorld.free_spot). A name that comes
## back counts from its first frame on, though it is still see-through. `waiting`: also the pills that wait while all
## the names are hidden for a moment (WorldHud: the world's start), and come back where they are: a bubble said
## meanwhile is still up then. `ahead`: each box also over the way it goes in this long (s), as its person moves now.
func shown_rects(waiting := false, ahead := 0.0) -> Dictionary:
	var out := {}
	for id: String in _pills:
		var root := _pills[id]["root"] as Control
		var n: NamePlaces.Name = _places.names.get(id)
		var a := maxf(root.modulate.a, float(_pills[id]["alpha"])) if n != null and n.named else root.modulate.a
		if (root.is_visible_in_tree() or waiting and root.visible and is_inside_tree()) and a > 0.5:
			var box := root.get_global_rect()
			if n != null:
				box.position += (n.off - n.shift).round()
				box = box.merge(Rect2(box.position + n.speed * ahead, box.size))
			out[id] = box
	return out


func remove(id: String) -> void:
	var p: Dictionary = _pills.get(id, {})
	if p.is_empty():
		return
	(p["root"] as Control).queue_free()
	_pills.erase(id)
	_places.names.erase(id)


func _make_pill(id: String) -> Dictionary:
	var panel := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = PILL
	sb.set_corner_radius_all(999)
	sb.content_margin_left = 10
	sb.content_margin_right = 12
	sb.content_margin_top = 4
	sb.content_margin_bottom = 5
	sb.shadow_color = Color(0, 0, 0, 0.25)
	sb.shadow_size = 6
	sb.shadow_offset = Vector2(0, 2)
	sb.border_color = EDGE
	sb.set_border_width_all(1)
	panel.add_theme_stylebox_override("panel", sb)
	panel.mouse_filter = Control.MOUSE_FILTER_PASS
	panel.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	panel.gui_input.connect(func(e: InputEvent) -> void:
		if e.device == InputEvent.DEVICE_ID_EMULATION:
			return   # a finger's mouse copy (or the mouse's touch copy): each acts from its own device only
		if e is InputEventMouseButton and (e as InputEventMouseButton).pressed and (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
			pill_clicked.emit(id)
			panel.accept_event()
		elif e is InputEventScreenTouch and (e as InputEventScreenTouch).pressed:
			_touched(id, (e as InputEventScreenTouch).index))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.add_child(row)
	var dot := ColorRect.new()
	dot.custom_minimum_size = Vector2(8, 8)
	dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	dot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var dot_mat := ShaderMaterial.new()
	dot_mat.shader = _dot_shader()
	dot.material = dot_mat
	row.add_child(dot)
	var name_l := _label(15, Color(1, 1, 1, 0.97))
	row.add_child(name_l)
	var wait_l := _label(15, AMBER)
	row.add_child(wait_l)
	var emoji_l := _label(14, Color.WHITE)
	row.add_child(emoji_l)
	add_child(panel)
	var p := {"root": panel, "dot": dot, "name": name_l, "wait": wait_l, "emoji": emoji_l, "alpha": 1.0, "bot": false}
	_resize(p)
	return p


## A finger down on a person's pill. The camera keeps it: it turns and zooms with it as with any finger (a pinch with a
## finger on a pill, a swipe that starts on one). A tap with it picks the person instead of a place in the world: the
## camera's tap (the finger hardly moves, and no other finger comes meanwhile), slow or quick, as on the character.
func _touched(id: String, index: int) -> void:
	var rig: CameraRig = office.get("camera_rig") if office != null else null
	if rig != null:
		rig.claim_tap(index, func() -> void: pill_clicked.emit(id))


func _label(size: int, colour: Color) -> Label:
	var l := Label.new()
	l.add_theme_font_override("font", _font)
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", colour)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static var _dot_shader_res: Shader
static func _dot_shader() -> Shader:
	if _dot_shader_res == null:
		_dot_shader_res = Shader.new()
		_dot_shader_res.code = "shader_type canvas_item;\nvoid fragment(){ float d = length(UV - 0.5) * 2.0; COLOR.a *= 1.0 - smoothstep(0.82, 1.0, d); }"
	return _dot_shader_res


## Text and colours from the feed: longest open wait on this person, presence.
func refresh() -> void:
	var now := Feed.now()
	for id: String in _pills:
		var p: Dictionary = _pills[id]
		var c: Node = office.characters.get(id) if office else null
		var you := WorldWords.is_club() and id == OfficeActions.me()
		var shown := String(c.display_name) if c else id
		(p["name"] as Label).text = WorldWords.sentence(Hebrew.say("%s (you)") % WorldWords.name_in(shown)) if you and not WorldWords.is_school() else shown
		((p["root"] as Control).get_theme_stylebox("panel") as StyleBoxFlat).border_color = Color(MINT, 0.9) if you else EDGE
		if you:
			move_child(p["root"], -1)
		var longest := 0.0
		for w: Dictionary in Feed.waits_by(id):
			longest = maxf(longest, now - Feed.parse_time(String(w.get("since", ""))))
		var tag: Dictionary = _tags.get(id, {})
		var asleep := tag.is_empty() and not _playing.has(id) and String(Feed.presence(id).get("state", "around")) in ["away", "offline"]
		var col := MINT
		if longest > 48 * 3600:
			col = RED
		elif longest > 8 * 3600:
			col = AMBER
		if asleep and longest <= 8 * 3600:
			col = ASLEEP
		if not tag.is_empty():
			col = TAG   # shopping: the web's gold pill, its wait left for later
		(p["dot"] as ColorRect).color = col
		var wl := p["wait"] as Label
		wl.visible = longest >= 3600 and tag.is_empty()
		wl.text = _ago(longest)
		wl.add_theme_color_override("font_color", col if col != MINT else Color(1, 1, 1, 0.7))
		var el := p["emoji"] as Label
		el.text = "😤" if longest > 48 * 3600 else ("💤" if asleep else "")
		el.add_theme_color_override("font_color", TAG if not tag.is_empty() else Color.WHITE)
		if not tag.is_empty():
			el.text = String(tag["text"])
		el.visible = not el.text.is_empty()
		p["alpha"] = 0.62 if asleep else 1.0   # the web's asleep pill
		p["bot"] = id.begins_with("bot:") or String(Feed.person(id).get("kind", "")) == "agent"
		var n: NamePlaces.Name = _places.names.get(id)
		(p["root"] as Control).modulate.a = float(p["alpha"]) * (n.here if n != null and n.here > 0.0 else 1.0)
		if style_name.is_valid():
			style_name.call(p, you, col)
		(p["root"] as Control).tooltip_text = _title(id, longest)
		(p["root"] as Control).reset_size()


## The hover title: the full name (whose agent), what their state means (or what they are up to, such as shopping),
## what they are doing, and how long the oldest ask has waited.
func _title(id: String, longest: float) -> String:
	var person := Feed.person(id)
	var lines := PackedStringArray([String(person.get("name", id))])
	var owner := String(person.get("owner", ""))
	if String(person.get("kind", "")) == "agent":
		# the agent's name and its owner's, each isolated: a line of two names (WorldWords.name_in)
		var whose := WorldWords.of("%s's agent", [WorldWords.name_in(String(Feed.person(owner).get("name", owner)))]) if not owner.is_empty() else WorldWords.of("agent")
		lines[0] = WorldWords.sentence(WorldWords.name_in(lines[0]) + "  ·  " + whose)
	var pr := Feed.presence(id)
	var doing := String(pr.get("activity", ""))
	var state := String(pr.get("state", ""))
	var tag: Dictionary = _tags.get(id, {})
	var words := String(tag.get("title", "")) if not String(tag.get("title", "")).is_empty() else state_words(state)
	if not words.is_empty():
		lines.append(words)
	if not doing.is_empty():
		lines.append(doing)
	if longest >= 3600:
		lines.append(Hebrew.say("Someone has waited %s on them") % _ago(longest))
	return "\n".join(lines)


## What a presence state means, in the office's own time windows (feed office.rules.presence: "Around: seen in the
## last 30 min"), or in general words for an office that does not send them.
static func state_words(state: String) -> String:
	var rules: Variant = Feed.office().get("rules")
	var w: Variant = (rules as Dictionary).get("presence") if typeof(rules) == TYPE_DICTIONARY else null
	var win: Dictionary = w if typeof(w) == TYPE_DICTIONARY else {}
	var work := float(win.get("working_minutes", 0))
	var around := float(win.get("around_minutes", 0))
	var away := float(win.get("away_hours", 0))
	match state:
		"working" when work > 0:
			return WorldWords.of("Working: a live task or work in the last %s", [_window(work)])
		"around" when around > 0:
			return Hebrew.say("Around: seen in the last %s") % _window(around)
		"away" when around > 0:
			return Hebrew.say("Away: not seen in the last %s") % _window(around)
		"offline" when away > 0:
			return Hebrew.say("Offline: not seen in the last %s") % _window(away * 60.0)
	return WorldWords.of(String(STATE_WORDS.get(state, "")))


## "45 min", "2 h", "1 h 30 min".
static func _window(minutes: float) -> String:
	var m := roundi(minutes)
	if m < 60:
		return Hebrew.say("%d min") % m
	var h := floori(m / 60.0)
	return Hebrew.say("%d h") % h if m % 60 == 0 else Hebrew.say("%d h %d min") % [h, m % 60]


static func _ago(s: float) -> String:
	if s >= 86400.0 * 2:
		return Hebrew.say("%dd") % int(s / 86400.0)
	if s >= 3600.0:
		return Hebrew.say("%dh") % int(s / 3600.0)
	return Hebrew.say("%dm") % int(s / 60.0)


func _process(delta: float) -> void:
	if office == null:
		return
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var screen := Rect2(Vector2.ZERO, size)
	var talk: Node = office.get("float_text") if apart else null
	_talking = (talk as FloatText).speakers() if talk is FloatText else {}
	var me := OfficeActions.me()
	for id: String in _pills:
		var p: Dictionary = _pills[id]
		var root := p["root"] as Control
		var c: Node3D = office.characters.get(id)
		if c == null or (shows_name.is_valid() and (not c.visible or (id != pressed and not _talking.has(id)
				and not shows_name.call(id)))):
			root.visible = false
			continue
		var h := float(c.def.get("height_m", 1.4)) if "def" in c else 1.4
		var head := c.global_position + Vector3(0, h + 0.25, 0)
		if cam.is_position_behind(head):
			root.visible = false
			continue
		var sp := cam.unproject_position(head)
		var at := (sp - Vector2(root.size.x * 0.5, root.size.y)).round()
		if apart and screen.intersects(Rect2(at, root.size)):
			var n := _places.of(id)
			n.box = Rect2(at, root.size)
			n.far = cam.global_position.distance_to(head)
			n.bot = p["bot"]
			n.must = 2 if id == me else int(id == pressed or id == at_ball or _talking.has(id))
			continue   # _keep_apart shows it
		root.visible = true
		root.position = at
		root.modulate.a = p["alpha"]
	if apart:
		_keep_apart(delta)


# --- names that make way -----------------------------------------------------------------------------------------------

## The names on the screen, each at its own place or on its way to one clear of the others (NamePlaces).
func _keep_apart(delta: float) -> void:
	var top := maxf(2.0, Layout.insets.y)
	_places.step(delta, Rect2(2.0, top, size.x - 4.0, size.y - top - 2.0), _in_the_way)
	var under := false
	for id: String in _places.names:
		var n: NamePlaces.Name = _places.names[id]
		var p: Dictionary = _pills[id]
		var root := p["root"] as Control
		root.visible = n.here > 0.0
		root.position = n.now().position
		root.modulate.a = float(p["alpha"]) * (n.here if n.here > 0.0 else 1.0)
		under = under or n.here < 1.0 or n.shift != Vector2.ZERO
	if under or _under:
		queue_redraw()
	_under = under


## What the names keep off, in this frame: the speech bubbles (each as [who says it, its box]), which no name but their
## speaker's (and mine) stands under, and the HUD's cards, which a name that makes way does not go onto when it can go
## elsewhere (NamePlaces.step).
func _in_the_way() -> Array[Array]:
	var from := get_global_rect().position
	var now := Time.get_ticks_msec() / 1000.0
	if now - _cards_at > CARDS_S and office.has_method("hud_boxes"):
		_cards_at = now
		_cards = office.hud_boxes()
	var out: Array[Array] = []
	for id: String in _talking:
		out.append([id, Rect2((_talking[id] as Rect2).position - from, (_talking[id] as Rect2).size)])
	for box in _cards:
		out.append(["", Rect2(box.position - from, box.size)])
	return out


## How wide the dot is that shows in place of a name, with the dark ring round it.
static func _dot_size() -> float:
	return 11.0 if Layout.phone else 14.0


## Under the names: the points of those that went up, and the dot of who has no room for a name.
func _draw() -> void:
	var up := []
	for id: String in _places.names:
		var n: NamePlaces.Name = _places.names[id]
		var p: Dictionary = _pills.get(id, {})
		if p.is_empty():
			continue
		var head := n.box.position + Vector2(n.box.size.x * 0.5, n.box.size.y)
		var a := float(p["alpha"])
		if n.is_up():
			up.append([n.now(), head, Color(PILL, PILL.a * a * n.here)])
		if n.here < 1.0:
			var dot := Rect2(head, Vector2.ZERO).grow(_dot_size() * 0.5)
			dot.position.y -= _dot_size() * 0.5 + 1.0
			draw_texture_rect(_round(), dot, false, Color(PILL, PILL.a * a * (1.0 - n.here)))
			draw_texture_rect(_round(), dot.grow(_dot_size() * -0.23), false, Color((p["dot"] as ColorRect).color, a * (1.0 - n.here)))
	NamePlaces.draw_points(self, up)


static var _round_tex: GradientTexture2D
static func _round() -> GradientTexture2D:
	if _round_tex == null:
		_round_tex = GradientTexture2D.new()
		_round_tex.width = 32
		_round_tex.height = 32
		_round_tex.fill = GradientTexture2D.FILL_RADIAL
		_round_tex.fill_from = Vector2(0.5, 0.5)
		_round_tex.fill_to = Vector2(1.0, 0.5)
		_round_tex.gradient = Gradient.new()
		_round_tex.gradient.offsets = PackedFloat32Array([0.0, 0.84, 1.0])
		_round_tex.gradient.colors = PackedColorArray([Color.WHITE, Color.WHITE, Color(1, 1, 1, 0)])
	return _round_tex
