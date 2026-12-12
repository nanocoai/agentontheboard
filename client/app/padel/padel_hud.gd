class_name PadelHud
extends Control
## Everything 2D in the padel game, as the reference game draws it on its 960 × 640 canvas (scaled to fit the
## window, centred; bars and dark overlays reach the window's edges): the score bar (players, scores, the pot, the
## clock), the comic bubbles over the court, the players' name tags, the commentary ticker with its LIVE pill, the
## live or ghost badge, the flash and the slow-motion vignette, and the screens: menu, pickers, intro, lobby and the
## result card. Buttons are drawn here and found with button_at(); PadelGame acts on them.

const W := 960.0
const H := 640.0
const INK := Color("3e3024")
const CREAM := Color("fffaf2")
const GOLD := Color("f2c14e")
const GOLDD := Color("c8962a")
const ACC := Color("c9643a")
const SHADE := Color(0.168, 0.133, 0.106, 0.78)
## The smallest letters of the start's pill ("Clean desk" with a long seat): the size of the notes beside it, easy to
## read on a phone; a pill too wide even so is cut with an ellipsis (_txt), the same on both cards.
const PILL_LEAST := 11.0

var game: PadelGame
var bubbles: Array[Dictionary] = []
var _ticker_q: Array[String] = []
var _ticker := ""
var _ticker_t := 99.0
var _talk := 0.0
var _coins: Array[Dictionary] = []
var _buttons: Array[Dictionary] = []
var _s := 1.0
var _o := Vector2.ZERO
var _t := 0.0
var _sb := StyleBoxFlat.new()
var _rng := RandomNumberGenerator.new()
var record := false                  ## tests: keep every text drawn (in drawn) while on
var drawn := {}                      ## tests: text -> where _txt drew it last (a Rect2 on the game's W x H canvas)
var drawn_all: Array = []            ## tests: [text, Rect2, the text as drawn (cut: with an ellipsis)] of each text the
                                     ## last frame drew, in order (a text twice: twice)


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_rng.seed = 11
	_sb.anti_aliasing = true
	_sb.anti_aliasing_size = 0.8


func _process(delta: float) -> void:
	_t += delta
	var slow := game.sim.slow if game != null and game.sim != null else 1.0
	var i := 0
	while i < bubbles.size():
		var b: Dictionary = bubbles[i]
		b.age = float(b.age) + delta * slow
		if float(b.age) >= float(b.life):
			bubbles.remove_at(i)
			continue
		i += 1
	_ticker_t += delta
	if (_ticker.is_empty() or _ticker_t > 2.6) and not _ticker_q.is_empty():
		_ticker = _ticker_q.pop_front()
		_ticker_t = 0.0
	_talk = maxf(0.0, _talk - delta)
	if _ticker_t < float(_ticker.length()) / 48.0:
		_talk = 0.2
	i = 0
	while i < _coins.size():
		var c: Dictionary = _coins[i]
		c.t = float(c.t) + delta
		if float(c.t) >= 0.8 + float(c.delay):
			_coins.remove_at(i)
			continue
		i += 1
	queue_redraw()


## Plays the HUD's effects: bubbles, commentary lines, flying coins.
func play_fx(e: Array) -> void:
	match String(e[0]):
		"b":
			var o: Dictionary = e[5] if e.size() > 5 and typeof(e[5]) == TYPE_DICTIONARY else {}
			bubbles.append({"text": String(e[1]), "x": float(e[2]), "y": float(e[3]), "h": float(e[4]), "age": 0.0,
				"life": float(o.get("life", 0.95)), "size": float(o.get("size", 1.0)), "bg": Color(String(o.get("bg", "#fff36b"))),
				"col": Color(String(o.get("col", "#e2462f"))), "tilt": _rng.randf_range(-0.22, 0.22)})
			while bubbles.size() > 8:
				bubbles.pop_front()
		"s":
			say(String(e[1]))
		"clear":
			bubbles.clear()


## A line for the ticker (at most two wait; the oldest goes).
func say(text: String) -> void:
	_ticker_q.append(text)
	while _ticker_q.size() > 2:
		_ticker_q.pop_front()


func clear_ticker() -> void:
	_ticker_q.clear()
	_ticker = ""


## Coins flying from one side's score to the other's (the pot changing hands at the end).
func fly_coins(from_side: int, to_side: int, n: int) -> void:
	for i in n:
		_coins.append({"from": Vector2(330.0 if from_side < 0 else 630.0, 29.0), "to": Vector2(330.0 if to_side < 0 else 630.0, 29.0),
			"t": 0.0, "delay": i * 0.07})


## The button under a point of this control ("" for none).
func button_at(p: Vector2) -> String:
	var q := (p - _o) / _s
	for i in range(_buttons.size() - 1, -1, -1):
		var b: Dictionary = _buttons[i]
		if (b.r as Rect2).has_point(q):
			return String(b.id)
	return ""


## A point of this control in the reference game's canvas units.
func to_canvas(p: Vector2) -> Vector2:
	return (p - _o) / _s


# --- drawing ---------------------------------------------------------------------------------------------------------

func _draw() -> void:
	if game == null or game.sim == null:
		return
	_s = minf(size.x / W, size.y / H)
	_o = (size - Vector2(W, H) * _s) * 0.5
	_buttons.clear()
	if record:
		drawn_all.clear()
	var sim := game.sim
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	_draw_tags(sim)
	_draw_bubbles(sim)
	if sim.flash > 0.0:
		draw_rect(Rect2(Vector2.ZERO, size), Color(1, 1, 0.94, sim.flash * 0.35))
	if sim.slow < 0.5 or (sim.state == "play" and sim.match_point):
		_vignette(0.55 if sim.slow < 0.5 else 0.22)
	draw_set_transform(_o, 0.0, Vector2(_s, _s))
	if game.screen in ["match", "lobby"] and sim.state != "menu":
		_draw_bar(sim)
	_draw_ticker()
	_draw_badge()
	match game.screen:
		"menu":
			_draw_menu()
		"pick_me", "pick_vs":
			_draw_picker(game.screen == "pick_me")
		"lobby":
			_draw_lobby()
		"match":
			if sim.state == "intro":
				_draw_intro(sim)
			elif sim.state == "end" and sim.state_t >= 2.3:
				_draw_result(sim)
	for c: Dictionary in _coins:
		var k := clampf((float(c.t) - float(c.delay)) / 0.8, 0.0, 1.0)
		if k <= 0.0:
			continue
		var e := PadelSim.ease_out(k)
		var p: Vector2 = (c.from as Vector2).lerp(c.to, e) + Vector2(0, -90.0 * sin(PI * e))
		_coin(p, 8.0)
	if game.confirm_leave:
		_draw_confirm()


func _left() -> float:
	return -_o.x / _s


func _right() -> float:
	return (size.x - _o.x) / _s


func _bottom() -> float:
	return (size.y - _o.y) / _s


func _top() -> float:
	return -_o.y / _s


func _font(weight: int) -> Font:
	return Ui.font(weight, weight >= 800)


## The game's words for a text: the office's (with its values, in the office's own words: WorldWords.office_of), or
## a club's (PadelGame.words, WorldWords).
func _w(text: String, args: Array = [], context := "") -> String:
	if game == null or game.words.is_empty():
		return WorldWords.office_of(text, args)
	return WorldWords.club_of(text, game.words, args, context)


## Whose player this is, under the player's name: their owner's first name. In a club, "" when that is the name
## itself (a friend who plays as themselves); the office always names it ("Alice's agent", "Alice · Alice"), also
## for a person with no avatar name, whose agent has their own first name.
func _owner(a: Dictionary) -> String:
	var o := String(a.get("owner", ""))
	return "" if game != null and not game.words.is_empty() and o == String(a.get("name", "")) else o


## Tests: keeps a drawn text (record on), where _txt drew it and the text as drawn (`shown`: cut, it ends in "…").
func _rec(text: String, at := Rect2(), shown := "") -> void:
	if record:
		drawn[text] = at
		drawn_all.append([text, at, shown if not shown.is_empty() else text])


## Text centred on (x, y) (align 0), or starting at x (align -1), or ending at x (align 1); y is the middle. With
## `max_w`, a text too wide gets smaller letters, down to `least` px where it is given (a size still easy to read on a
## phone): one too wide even then is cut, after a whole character, and ends in an ellipsis (_cut).
func _txt(text: String, x: float, y: float, fs: float, weight: int, col: Color, align := 0, outline := 0.0,
		ocol := INK, max_w := 0.0, least := 0.0) -> float:
	var f := _font(weight)
	var isz := maxi(1, roundi(fs))
	var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	var shown := text
	if max_w > 0.0 and w > max_w:   # smaller letters to fit: never wider than max_w (a size rounded up steps down)
		var floor_px := maxi(1, mini(isz, roundi(least))) if least > 0.0 else 1
		isz = maxi(floor_px, roundi(fs * max_w / w))
		w = f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
		while isz > floor_px and w > max_w:
			isz -= 1
			w = f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
		if w > max_w:
			shown = _cut(text, f, isz, max_w)
			w = f.get_string_size(shown, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	var left := x - w * 0.5 if align == 0 else (x if align < 0 else x - w)
	_rec(text, Rect2(left, y - isz * 0.5, w, isz), shown)
	var base := y + (f.get_ascent(isz) - f.get_descent(isz)) * 0.5
	if outline > 0.0:
		draw_string_outline(f, Vector2(left, base), shown, HORIZONTAL_ALIGNMENT_LEFT, -1, isz, roundi(outline), ocol)
	draw_string(f, Vector2(left, base), shown, HORIZONTAL_ALIGNMENT_LEFT, -1, isz, col)
	return w


## The longest start of `text` that fits in `max_w` px with an ellipsis after it, cut after a whole character (an
## emoji with its joiners, a letter with its accents) and without the spaces before the ellipsis; just the ellipsis
## where not even one character fits.
static func _cut(text: String, f: Font, px: int, max_w: float) -> String:
	var ends := TextServerManager.get_primary_interface().string_get_character_breaks(text, "")
	var lo := 0   # characters that fit (a count of `ends`)
	var hi := ends.size()
	while lo < hi:
		var mid := int((lo + hi + 1) / 2.0)
		if f.get_string_size(text.left(ends[mid - 1]).strip_edges(false, true) + "…", HORIZONTAL_ALIGNMENT_LEFT, -1, px).x <= max_w:
			lo = mid
		else:
			hi = mid - 1
	return (text.left(ends[lo - 1]).strip_edges(false, true) if lo > 0 else "") + "…"


func _tw(text: String, fs: float, weight: int) -> float:
	return _font(weight).get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, maxi(1, roundi(fs))).x


func _rr(r: Rect2, rad: float, fill: Color, border := Color(0, 0, 0, 0), bw := 0.0) -> void:
	_sb.bg_color = fill
	_sb.set_corner_radius_all(int(rad))
	_sb.border_color = border
	_sb.set_border_width_all(int(bw))
	_sb.draw_center = fill.a > 0.0
	draw_style_box(_sb, r)


func _button(id: String, r: Rect2, title: String, sub := "", bg := CREAM, title_col := INK, sub_col := Color("7a634d"),
		title_size := 22.0, rad := 17.0, border := Color("e4d1b4")) -> void:
	_rr(r, rad, bg, border, 3.0)
	var cy := r.get_center().y
	if sub.is_empty():
		_txt(title, r.get_center().x, cy, title_size, 900, title_col, 0, 0.0, INK, r.size.x - 20.0)
	else:
		_txt(title, r.get_center().x, cy - 11.0, title_size, 900, title_col, 0, 0.0, INK, r.size.x - 20.0)
		_txt(sub, r.get_center().x, cy + 14.0, 11.5 if sub.length() > 40 else 13.0, 600, sub_col, 0, 0.0, INK, r.size.x - 16.0)
	_buttons.append({"id": id, "r": r})


func _coin(c: Vector2, r: float) -> void:
	draw_circle(c, r, GOLD)
	draw_arc(c, r, 0, TAU, 24, GOLDD, maxf(1.2, 0.18 * r), true)
	draw_arc(c, r * 0.52, 0, TAU, 16, Color(GOLDD, 0.55), 1.0, true)
	draw_circle(c + Vector2(-r * 0.32, -r * 0.32), r * 0.18, Color(1, 1, 1, 0.7))


func _crown(c: Vector2, s: float) -> void:
	var pts := PackedVector2Array([Vector2(-20, 10), Vector2(-22, -12), Vector2(-10, 0), Vector2(0, -18), Vector2(10, 0), Vector2(22, -12), Vector2(20, 10)])
	for i in pts.size():
		pts[i] = c + pts[i] * s
	draw_colored_polygon(pts, GOLD)
	var outline := pts.duplicate()
	outline.append(pts[0])
	draw_polyline(outline, GOLDD, 2.5 * s, true)
	draw_circle(c + Vector2(-22, -12) * s, 3.5 * s, Color("e46f6f"))
	draw_circle(c + Vector2(0, -18) * s, 3.0 * s, Color("e46f6f"))
	draw_circle(c + Vector2(22, -12) * s, 3.0 * s, Color("e46f6f"))
	draw_circle(c + Vector2(0, 3) * s, 3.2 * s, Color("7fb6e0"))


func _bolt(c: Vector2, s: float, alpha := 1.0) -> void:
	var pts := PackedVector2Array([Vector2(2, -10), Vector2(-6, 2), Vector2(0, 2), Vector2(-3, 10), Vector2(6, -3), Vector2(0, -3)])
	for i in pts.size():
		pts[i] = c + pts[i] * s
	draw_colored_polygon(pts, Color(1.0, 0.82, 0.25, alpha))
	var o := pts.duplicate()
	o.append(pts[0])
	draw_polyline(o, Color(INK, alpha), 1.5 * s, true)


func _racket_icon(c: Vector2, s: float, face: Color, rim: Color) -> void:
	draw_set_transform(_o + c * _s, -0.6, Vector2(_s * s, _s * s))
	draw_line(Vector2(0, 0), Vector2(0, 13), INK, 4.0, true)
	_ellipse(Vector2(0, -10), Vector2(9, 11), face)
	_ellipse_line(Vector2(0, -10), Vector2(9, 11), rim, 2.6)
	for hp: Vector2 in [Vector2(-3, -14), Vector2(3, -14), Vector2(-4, -9), Vector2(4, -9), Vector2(-2, -5), Vector2(2, -5)]:
		draw_circle(hp, 1.0, Color(0, 0, 0, 0.45))
	draw_set_transform(_o, 0.0, Vector2(_s, _s))


func _ellipse(c: Vector2, r: Vector2, col: Color) -> void:
	var pts := PackedVector2Array()
	for i in 28:
		var a := TAU * i / 28.0
		pts.append(c + Vector2(cos(a) * r.x, sin(a) * r.y))
	draw_colored_polygon(pts, col)


func _ellipse_line(c: Vector2, r: Vector2, col: Color, w: float) -> void:
	var pts := PackedVector2Array()
	for i in 29:
		var a := TAU * i / 28.0
		pts.append(c + Vector2(cos(a) * r.x, sin(a) * r.y))
	draw_polyline(pts, col, w, true)


func _portrait(r: Rect2, id: String, happy := false, alpha := 1.0) -> void:
	var tex: Texture2D = game.picture(id, "happy" if happy else "neutral")
	if tex == null:
		var a := game.agent_of(id)
		draw_circle(r.get_center(), minf(r.size.x, r.size.y) * 0.32, Color(Color(String(a.get("colour", "#888888"))), alpha))
		_txt(String(a.get("name", "?")).left(1), r.get_center().x, r.get_center().y, r.size.y * 0.32, 900, Color(1, 1, 1, alpha))
		return
	var side := minf(r.size.x, r.size.y)
	draw_texture_rect(tex, Rect2(r.get_center() - Vector2(side, side) * 0.5, Vector2(side, side)), false, Color(1, 1, 1, alpha))


func _vignette(k: float) -> void:
	var c := Color(0.05, 0.03, 0.02, 0.0)
	var e := Color(0.05, 0.03, 0.02, k)
	var w := size.x * 0.16
	var h := size.y * 0.16
	draw_polygon(PackedVector2Array([Vector2.ZERO, Vector2(w, 0), Vector2(w, size.y), Vector2(0, size.y)]), PackedColorArray([e, c, c, e]))
	draw_polygon(PackedVector2Array([Vector2(size.x - w, 0), Vector2(size.x, 0), Vector2(size.x, size.y), Vector2(size.x - w, size.y)]), PackedColorArray([c, e, e, c]))
	draw_polygon(PackedVector2Array([Vector2.ZERO, Vector2(size.x, 0), Vector2(size.x, h), Vector2(0, h)]), PackedColorArray([e, e, c, c]))
	draw_polygon(PackedVector2Array([Vector2(0, size.y - h), Vector2(size.x, size.y - h), Vector2(size.x, size.y), Vector2(0, size.y)]), PackedColorArray([c, c, e, e]))


# --- over the court: name tags and bubbles (screen space, projected from the 3D view) --------------------------------

func _draw_tags(sim: PadelSim) -> void:
	if game.view == null or not (sim.state in ["serve", "play", "point", "end", "intro"]):
		return
	var s := _s
	for i in sim.players.size():
		var p := sim.players[i]
		var d: Dictionary = game.view.players[i] if i < game.view.players.size() else {}
		if d.is_empty() or p.faint > 0.5:
			continue
		var top := PadelView.at(p.x, p.y, p.jump) + Vector3(0, 2.15, 0)
		if game.view.behind(top):
			continue
		var sp := game.view.to_screen(top)
		var a := p.agent
		var col := Color(String(a.get("colour", "#888888")))
		var name := String(a.get("name", "?"))
		var owner := " · " + _owner(a) if not _owner(a).is_empty() else ""
		var f1 := 13.0 * s
		var f2 := 11.0 * s
		var w1 := _font(800).get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(f1)).x
		var w2 := _font(600).get_string_size(owner, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(f2)).x
		var pw := w1 + w2 + 16.0 * s
		var ph := 20.0 * s
		var r := Rect2(sp + Vector2(-pw * 0.5, -ph), Vector2(pw, ph))
		_rr(r, ph * 0.5, col, Color.WHITE, 2.0)
		var luma := 0.299 * col.r + 0.587 * col.g + 0.114 * col.b
		var tc := INK if luma > 0.6 else Color.WHITE
		var base := r.position.y + ph * 0.5
		var f := _font(800)
		_rec(name + owner)
		draw_string(f, Vector2(r.position.x + 8 * s, base + (f.get_ascent(roundi(f1)) - f.get_descent(roundi(f1))) * 0.5), name, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(f1), tc)
		var f6 := _font(600)
		draw_string(f6, Vector2(r.position.x + 8 * s + w1, base + (f6.get_ascent(roundi(f2)) - f6.get_descent(roundi(f2))) * 0.5), owner, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(f2), Color(tc, 0.85))
		# the gear chip (racket, its power bolt) at the right, a coffee chip at the left
		var g := p.gear
		var cw := (36.0 if bool(g.get("power", false)) else 22.0) * s
		var cr := Rect2(Vector2(r.end.x + 4 * s, r.position.y - 1 * s), Vector2(cw, 22 * s))
		_rr(cr, 8 * s, CREAM, PadelGear.rarity_colour(String(g.get("rarity", "club"))), 2.0)
		draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		_mini_racket(cr.position + Vector2(11 * s, 13 * s), 0.72 * s, g.get("face", Color("8a6a4a")), g.get("rim", Color("e8d6bd")))
		if bool(g.get("power", false)):
			_bolt_screen(cr.position + Vector2(26 * s, 11 * s), 0.8 * s, 1.0 if p.ps_ready else 0.25)
		if p.coffee > 0.0:
			var kr := Rect2(Vector2(r.position.x - 26 * s, r.position.y - 1 * s), Vector2(22 * s, 22 * s))
			_rr(kr, 8 * s, Color("c89464"))
			_txt_screen("☕", kr.get_center(), 13 * s, Color.WHITE)
		if sim.state == "end" and sim.winner == p.side:
			var k := PadelSim.ease_back(clampf(sim.state_t / 0.7, 0.0, 1.0))
			var cp := sp + Vector2(0, -34 * s - 300 * s * (1.0 - k))
			_crown_screen(cp, (1.1 + 0.04 * sin(6.0 * _t)) * s)
	# the loser's stars when fainted
	if sim.state == "end" and sim.loser != 0:
		var l := sim.player_of(sim.loser)
		if l.faint > 0.7:
			var c := game.view.to_screen(PadelView.at(l.x, l.y) + Vector3(0.75 * l.side, 0.55, 0))
			for i in 3:
				var a := 5.0 * _t + 2.1 * i
				var sp := c + Vector2(cos(a) * 20.0, sin(a) * 7.0) * s
				_star(sp, 6.0 * s, Color("ffd23f"))


func _mini_racket(c: Vector2, s: float, face: Color, rim: Color) -> void:
	draw_set_transform(c, -0.6, Vector2(s, s))
	draw_line(Vector2(0, 0), Vector2(0, 13), INK, 4.0, true)
	_ellipse(Vector2(0, -10), Vector2(9, 11), face)
	_ellipse_line(Vector2(0, -10), Vector2(9, 11), rim, 2.6)
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


func _bolt_screen(c: Vector2, s: float, alpha: float) -> void:
	draw_set_transform(c, 0.0, Vector2(s, s))
	_bolt(Vector2.ZERO, 1.0, alpha)
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


func _crown_screen(c: Vector2, s: float) -> void:
	draw_set_transform(c, 0.0, Vector2(s, s))
	_crown(Vector2.ZERO, 1.0)
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


func _txt_screen(text: String, c: Vector2, fs: float, col: Color) -> void:
	_rec(text)
	var f := _font(700)
	var isz := maxi(1, roundi(fs))
	var w := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz).x
	draw_string(f, Vector2(c.x - w * 0.5, c.y + (f.get_ascent(isz) - f.get_descent(isz)) * 0.5), text, HORIZONTAL_ALIGNMENT_LEFT, -1, isz, col)


func _star(c: Vector2, r: float, col: Color) -> void:
	var pts := PackedVector2Array()
	for i in 10:
		var a := -PI / 2.0 + TAU * i / 10.0
		var rr := r if i % 2 == 0 else r * 0.45
		pts.append(c + Vector2(cos(a), sin(a)) * rr)
	draw_colored_polygon(pts, col)


func _draw_bubbles(sim: PadelSim) -> void:
	if game.view == null:
		return
	var s := _s
	for b: Dictionary in bubbles:
		var k := float(b.age) / float(b.life)
		var pop := PadelSim.ease_back(float(b.age) / 0.14) if float(b.age) < 0.14 else 1.0
		var alpha := 1.0 if k < 0.72 else clampf((1.0 - k) / 0.28, 0.0, 1.0)
		var wp := PadelView.at(float(b.x), float(b.y), float(b.h) / 0.9)
		var sp := game.view.to_screen(wp) + Vector2(0, -26.0 * float(b.age) * s)
		sp.x = clampf(sp.x, 70.0 * s + _o.x, size.x - 70.0 * s - _o.x)
		sp.y = clampf(sp.y, 90.0 * s + _o.y, size.y - 80.0 * s - _o.y)
		var sz := float(b.size) * pop * s
		var text := String(b.text)
		var fs := 22.0
		var tw := _font(900).get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(fs)).x
		var rx := tw * 0.5 + 20.0
		var ry := 25.0
		var pts := PackedVector2Array()
		for i in 28:
			var a := TAU * i / 28.0
			var m := 1.05 if i % 2 == 0 else 0.8 + float((i * 37) % 5) / 60.0
			pts.append(Vector2(cos(a) * rx * m, sin(a) * ry * m))
		draw_set_transform(sp, float(b.tilt), Vector2(sz, sz))
		var bg: Color = b.bg
		draw_colored_polygon(pts, Color(bg, alpha))
		var ol := pts.duplicate()
		ol.append(pts[0])
		draw_polyline(ol, Color(INK, alpha), 3.0, true)
		var f := _font(900)
		var base := (f.get_ascent(roundi(fs)) - f.get_descent(roundi(fs))) * 0.5
		draw_string_outline(f, Vector2(-tw * 0.5, base), text, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(fs), 4, Color(INK, alpha))
		_rec(text)
		draw_string(f, Vector2(-tw * 0.5, base), text, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(fs), Color(b.col as Color, alpha))
		draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


# --- the score bar ---------------------------------------------------------------------------------------------------

func _draw_bar(sim: PadelSim) -> void:
	var l := _left()
	var r := _right()
	draw_rect(Rect2(l, _top(), r - l, 56.0 - _top()), Color("4a3a2c"))
	draw_rect(Rect2(l, 54, r - l, 3), Color("3b2f26"))
	for i in sim.players.size():
		var p := sim.players[i]
		var left := p.side < 0
		var a := p.agent
		var id := String(a.get("id", ""))
		var pic := Rect2(Vector2(14.0 if left else 886.0, 3.0), Vector2(60, 52))
		_portrait(pic, id, p.mood == "happy")
		var nx := 78.0 if left else 882.0
		var al := -1 if left else 1
		_txt(String(a.get("name", "?")).to_upper(), nx, 20, 18, 800, Color("fff4d6"), al, 0.0, INK, 200.0)
		var lv: Dictionary = a.get("level", {})
		var line := _w("%s · Lv %d %s · ", [String(a.get("owner", "")), int(lv.get("n", 1)), String(lv.get("name", ""))])
		var coins := Ui.number(int(a.get("coins", 0)))
		var w1 := _tw(line, 12, 600)
		var w2 := _tw(coins, 12, 900)
		var x0 := nx if left else nx - (w1 + 16 + w2)
		_txt(line, x0, 41, 12, 600, Color("e8d6bd"), -1)
		_coin(Vector2(x0 + w1 + 7, 41), 6.0)
		_txt(coins, x0 + w1 + 15, 41, 12, 900, GOLD, -1)
		var sc := 1.0 + p.score_pop * 0.5
		draw_set_transform(_o + Vector2(330.0 if left else 630.0, 29.0) * _s, 0.0, Vector2(_s * sc, _s * sc))
		_txt(str(p.score), 0, 0, 34, 900, GOLD, 0, 5.0, Color("3b2f26"))
		draw_set_transform(_o, 0.0, Vector2(_s, _s))
	_rr(Rect2(432, 6, 96, 28), 14, Color("fff4d6"), Color("e6c46a"), 2.0)
	_coin(Vector2(456, 20), 9.0)
	_txt(str(game.bet * 2), 492, 21, 19, 900, Color("a06d0c"))
	var low := sim.state == "play" and sim.clock <= 10.0
	var txt := "GOLDEN POINT" if sim.golden else "%d:%02d" % [int(ceilf(sim.clock)) / 60, int(ceilf(sim.clock)) % 60]
	var fs := 15.0 + absf(sin(6.0 * _t)) * 2.0 if low else 14.0
	_txt(txt, 480, 46, fs, 800, Color("ff9f8a") if (low or sim.golden) else Color("e8d6bd"))


# --- the ticker and the badge ----------------------------------------------------------------------------------------

func _draw_ticker() -> void:
	if game.screen in ["menu", "pick_me", "pick_vs"] and _ticker.is_empty():
		return
	var l := _left()
	var r := _right()
	var b := _bottom()
	draw_rect(Rect2(l, 604, r - l, b - 604), Color("3b2f26"))
	draw_rect(Rect2(l, 604, r - l, 3), ACC)
	_rr(Rect2(12, 613, 58, 20), 10, Color("e0483a"))
	draw_circle(Vector2(24, 623), 3.5 + 0.8 * sin(6.0 * _t), Color.WHITE)
	_txt("LIVE", 46, 623.5, 12, 900, Color.WHITE)
	if not _ticker.is_empty():
		var fs := 17.0 * minf(1.0, 760.0 / maxf(1.0, _tw(_ticker, 17, 700)))
		_txt(_ticker.left(int(_ticker_t * 48.0)), 84, 623, fs, 700, Color("fff4d6"), -1)
	_commentator(Vector2(872, 548))


func _commentator(c: Vector2) -> void:
	_rr(Rect2(c + Vector2(-14, -6), Vector2(28, 16)), 8, Color("f6c58f"))
	draw_circle(c + Vector2(0, -16), 13, Color("f3d2b8"))
	var hair := PackedVector2Array()
	for i in 15:
		var a := PI + PI * i / 14.0
		hair.append(c + Vector2(0, -22) + Vector2(cos(a) * 13, sin(a) * 7))
	draw_colored_polygon(hair, Color("6b3e2e"))
	draw_arc(c + Vector2(0, -18), 15, 1.1 * PI, 1.9 * PI, 16, INK, 3.0, true)
	_rr(Rect2(c + Vector2(-17, -22), Vector2(6, 10)), 3, INK)
	draw_circle(c + Vector2(-4, -16), 1.6, INK)
	draw_circle(c + Vector2(4, -16), 1.6, INK)
	var mh := absf(sin(18.0 * _t)) * 3.0 + 0.5 if _talk > 0.0 else 0.8
	_ellipse(c + Vector2(0, -10), Vector2(3, mh), Color("8a3b2c"))
	draw_rect(Rect2(c + Vector2(16, -4), Vector2(4, 12)), Color("555555"))
	draw_circle(c + Vector2(18, -8), 5, Color("555555"))


func _draw_badge() -> void:
	var text := game.badge_text()
	if text.is_empty():
		return
	var w := _tw(text, 14, 800) + 28.0
	var col := Color(0.769, 0.149, 0.18, 0.92) if game.is_live() else Color(0.42, 0.31, 0.847, 0.92)
	_rr(Rect2(480 - w * 0.5, 62, w, 26), 13, col)
	_txt(text, 480, 75.5, 14, 800, Color.WHITE)


# --- the screens -------------------------------------------------------------------------------------------------------

func _shade() -> void:
	draw_rect(Rect2(_left(), _top(), _right() - _left(), _bottom() - _top()), SHADE)


func _title(text: String, y: float, fs := 42.0) -> void:
	_txt(text, 480, y, fs, 900, Color("fff4d6"), 0, 8.0, ACC)


func _menu_card(x: float, y: float, id: String, label: String) -> void:
	var a := game.agent_of(id)
	var col := Color(String(a.get("colour", "#888888")))
	var w := 264.0
	_rr(Rect2(x, y, w, 292), 20, CREAM, col, 3.0)
	var cx := x + w * 0.5
	_txt(label, cx, y + 18, 12, 900, Color("a08b74"))
	_rr(Rect2(x + 10, y + 28, w - 20, 112), 14, Color("f1e2c9"))
	_portrait(Rect2(x + 10, y + 28, w - 20, 112), id)
	_txt(String(a.get("name", "?")), cx, y + 160, 23, 900, INK, 0, 0.0, INK, w - 20)
	if not _owner(a).is_empty():
		_txt(_w("%s's agent", [_owner(a)], "player"), cx, y + 182, 13, 700, Color("7a634d"))
	var lv: Dictionary = a.get("level", {})
	var line := "Lv %d %s · " % [int(lv.get("n", 1)), String(lv.get("name", ""))]
	var coins := Ui.number(int(a.get("coins", 0)))
	var tw := _tw(line, 13, 600) + 16 + _tw(coins, 13, 800)
	var x0 := cx - tw * 0.5
	_txt(line, x0, y + 201, 13, 600, Color("7a634d"), -1)
	_coin(Vector2(x0 + _tw(line, 13, 600) + 7, y + 201), 6.5)
	_txt(coins, x0 + _tw(line, 13, 600) + 16, y + 201, 13, 800, Color("a06d0c"), -1)
	_gear_box(x + 8, y + 218, w - 16, game.gear_of(id))


func _gear_box(x: float, y: float, w: float, g: Dictionary) -> void:
	var rc := PadelGear.rarity_colour(String(g.get("rarity", "club")))
	_rr(Rect2(x, y, w, 62), 14, Color.WHITE, rc, 2.5)
	_racket_icon(Vector2(x + 26, y + 36), 1.25, g.get("face", Color("8a6a4a")), g.get("rim", Color("e8d6bd")))
	_txt(String(g.get("name", "Club racket")), x + 50, y + 17, 15, 800, INK, -1, 0.0, INK, w - 130)
	var tier := String(g.get("tier", "CLUB"))
	var price := int(g.get("price", 0))
	var pill := tier + (" · %d" % price if price > 0 else "")
	var pw := _tw(pill, 10, 900) + (26.0 if price > 0 else 14.0)
	_rr(Rect2(x + 50, y + 27, pw, 16), 8, rc)
	_txt(pill, x + 57, y + 35, 10, 900, Color.WHITE, -1)
	if price > 0:
		_coin(Vector2(x + 50 + pw - 9, y + 35), 4.5)
	if bool(g.get("loan", false)):
		_rr(Rect2(x + w - 70, y + 6, 62, 16), 8, Color("ffe9b0"))
		_txt("LOANER", x + w - 39, y + 14, 10, 900, Color("8a5a00"))
	if bool(g.get("power", false)):
		_bolt(Vector2(x + w - 16, y + 38), 0.8)
	_txt(String(g.get("fx", "")), x + 50, y + 53, 11.5, 700, Color("5f4c3a"), -1, 0.0, INK, w - 60)


func _draw_menu() -> void:
	_shade()
	_title("PADEL CHALLENGE", 94)
	_txt(_w("Your agent vs a teammate's agent · %d coins each · winner takes the pot", [game.bet]), 480, 130, 16, 600, Color("e8d6bd"))
	_menu_card(36, 150, game.me_id, "YOU" + (_w(" (your agent)") if game.me_known else ""))
	_menu_card(660, 150, game.vs_id, "OPPONENT")
	if game.me_known:
		_txt(_w("Your own agent, picked for you"), 168, 474, 13, 700, Color("c9e7b8"))
	else:
		_button("pick_me", Rect2(36, 452, 264, 34), _w("C · not you? pick your agent"), "", CREAM, INK, Color(), 14.0)
	_button("pick_vs", Rect2(660, 452, 264, 34), "O · challenge someone else", "", CREAM, INK, Color(), 14.0)
	var a := game.agent_of(game.me_id)
	var b := game.agent_of(game.vs_id)
	_button("2p", Rect2(320, 160, 320, 76), "1 · Two players", "%s W A S D + Space · %s arrows + Enter" % [a.get("name", "?"), b.get("name", "?")], CREAM, INK, Color("7a634d"), 22.0, 22.0)
	_button("cpu", Rect2(320, 252, 320, 76), "2 · Play vs CPU", "You play %s (touch: double-tap = smash)" % a.get("name", "?"), CREAM, INK, Color("7a634d"), 22.0, 22.0)
	_button("demo", Rect2(320, 344, 320, 76), "3 · Watch AI vs AI", "Sit back. Grab a mystery coffee.", ACC, Color.WHITE, Color("ffe9dc"), 22.0, 22.0)
	if game.sells_rackets():
		var on := game.loaners_on
		_button("loaners", Rect2(320, 442, 320, 44), "T · Loaner rackets: " + ("ON" if on else "OFF"), "", Color("ffe9b0") if on else CREAM,
			Color("8a5a00") if on else INK, Color(), 16.0, 17.0, Color("f59e0b") if on else Color("e4d1b4"))
		_txt("Shop rackets give small edges: Pro = bigger sweet spot · Carbon = harder smash, +speed · Legendary = 1 power shot per point", 480, 512, 12.5, 600, Color("e8d6bd"), 0, 0.0, INK, 900)
	_txt(_w("Rule: only agents with a clean desk (0 waits on their owner) can play."), 480, 560, 13, 600, Color("c9b394"), 0, 0.0,
		INK, 900)
	# the way back keeps its 14 px: its button (150 px) grows with a long place, up to the game's width (24 letters of
	# the spec's longest place fit at 14 px; only wider would make the letters smaller)
	var back := _w("← Office (Esc)")
	var back_w := clampf(_tw(back, 14, 900) + 24.0, 150.0, _right() - _left() - 32.0)
	_button("back", Rect2(_left() + 16, 14, back_w, 34), back, "", CREAM, INK, Color(), 14.0)


func _draw_picker(me_step: bool) -> void:
	_shade()
	_title(_w("WHICH AGENT ARE YOU?") if me_step else _w("CHALLENGE WHICH AGENT?"), 92, 36)
	var sub := _w("We could not recognize you yet: pick your own agent once") if me_step else \
		_w("%s challenges… (the loser's owner owes 1 PR review)", [game.agent_of(game.me_id).get("name", "?")])
	_txt(sub, 480, 128, 15, 600, Color("e8d6bd"))
	var roster := game.roster
	for i in roster.size():
		var id := String(roster[i])
		var c := i % 5
		var r := i / 5
		var rect := Rect2(56 + 172 * c, 150 + 112 * r, 160, 100)
		var sel := i == game.pick_sel
		var mine := not me_step and id == game.me_id
		var a := game.agent_of(id)
		var col := Color(String(a.get("colour", "#888888")))
		var alpha := 0.35 if mine else 1.0
		_rr(rect, 14, Color(Color.WHITE if sel else CREAM, alpha), Color(ACC if sel else col, alpha), 5.0 if sel else 2.5)
		_portrait(Rect2(rect.position + Vector2(4, 22), Vector2(64, 64)), id, sel, alpha)
		_txt(String(a.get("name", "?")), rect.position.x + 72, rect.position.y + 30, 15, 900, Color(INK, alpha), -1, 0.0, INK, rect.size.x - 78)
		_txt(_owner(a), rect.position.x + 72, rect.position.y + 50, 12, 700, Color(Color("7a634d"), alpha), -1, 0.0, INK, rect.size.x - 78)
		var lv: Dictionary = a.get("level", {})
		_txt("Lv %d %s" % [int(lv.get("n", 1)), String(lv.get("name", ""))], rect.position.x + 72, rect.position.y + 67, 11, 600, Color(Color("7a634d"), alpha), -1, 0.0, INK, rect.size.x - 78)
		_coin(Vector2(rect.position.x + 78, rect.position.y + 84), 5.5)
		_txt(Ui.number(int(a.get("coins", 0))), rect.position.x + 87, rect.position.y + 84, 11, 800, Color(Color("a06d0c"), alpha), -1)
		if mine:
			_txt("you", rect.end.x - 22, rect.position.y + 86, 11, 900, Color(INK, 0.6))
		if not mine:
			_buttons.append({"id": "pick:%d" % i, "r": rect})
	_txt("Arrows + Enter or click · Esc back", 480, 500 if roster.size() <= 15 else 560, 14, 600, Color("e8d6bd"))


func _draw_intro(sim: PadelSim) -> void:
	var t := sim.state_t
	_shade()
	_title("PADEL CHALLENGE", 62)
	_txt(_w("Rule: you can only play with a clean desk (nobody is waiting on you)"), 480, 100, 16, 600, Color("e8d6bd"), 0, 0.0,
		INK, 900)
	for i in 2:
		var p := sim.players[i]
		var x0 := 80.0 if i == 0 else 560.0
		var k := PadelSim.ease_out(clampf(t / 0.6, 0.0, 1.0))
		var x := x0 + (1.0 - k) * (-480.0 if i == 0 else 480.0)
		var y := 128.0
		var w := 320.0
		var a := p.agent
		var id := String(a.get("id", ""))
		var col := Color(String(a.get("colour", "#888888")))
		_rr(Rect2(x, y, w, 344), 22, CREAM, Color("e4d1b4"), 3.0)
		_rr(Rect2(x + 12, y + 12, w - 24, 128), 16, Color("f1e2c9"))
		_rr(Rect2(x + 12, y + 12, w - 24, 10), 5, Color(col, 0.35))
		var tc := 0.8 if i == 0 else 1.45
		var happy := t >= tc
		var jump := absf(sin(8.0 * (t - tc))) * maxf(0.0, 1.0 - 1.5 * (t - tc)) * 14.0 if happy else 0.0
		_portrait(Rect2(x + 12, y + 12 - jump, w - 24, 128), id, happy)
		var cx := x + w * 0.5
		_txt(String(a.get("name", "?")), cx, y + 160, 26, 900, INK, 0, 0.0, INK, w - 24)
		var lv: Dictionary = a.get("level", {})
		var line := _w("%s's agent · Lv %d %s · ", [String(a.get("owner", "")), int(lv.get("n", 1)), String(lv.get("name", ""))])
		var coins := Ui.number(int(a.get("coins", 0)))
		var tw := _tw(line, 13, 600) + 16 + _tw(coins, 13, 800)
		_txt(line, cx - tw * 0.5, y + 184, 13, 600, Color("7a634d"), -1)
		_coin(Vector2(cx - tw * 0.5 + _tw(line, 13, 600) + 7, y + 184), 6.5)
		_txt(coins, cx - tw * 0.5 + _tw(line, 13, 600) + 16, y + 184, 13, 800, Color("a06d0c"), -1)
		_gear_box(x + 14, y + 198, w - 28, p.gear)
		var done := t >= tc
		_rr(Rect2(x + 28, y + 270, w - 56, 30), 15, Color("dcefd6") if done else Color("f3e9db"))
		var note := _w("inbox zero") if i == 0 else _w("2 reviews done")
		# the pill's words (a long seat: smaller, down to the notes' 11 px, then cut) end 10 px before the note: the
		# widest note of both cards (and "checking…"), so both cards show the same words at the same size
		var room := w - 116.0 - maxf(maxf(_tw(_w("inbox zero"), 11, 600), _tw(_w("2 reviews done"), 11, 600)),
			_tw("checking…", 11, 600))
		_txt(_w("Clean desk"), x + 46, y + 285.5, 15, 800, Color("2f6b3a") if done else Color("7a634d"), -1, 0.0, INK, room,
			PILL_LEAST)
		_txt(note if done else "checking…", x + w - 60, y + 285.5, 11, 600, Color("7a634d"), 1)
		if done:
			var pk := PadelSim.ease_back(clampf((t - tc) / 0.3, 0.0, 1.0))
			draw_circle(Vector2(x + w - 44, y + 285), 10.0 * pk, Color("4fae5a"))
			draw_polyline(PackedVector2Array([Vector2(x + w - 49, y + 285), Vector2(x + w - 45, y + 289), Vector2(x + w - 38, y + 281)]), Color.WHITE, 2.2, true)
		else:
			var a0 := t * 6.0
			draw_arc(Vector2(x + w - 44, y + 285), 8, a0, a0 + 4.5, 16, Color("c9b394"), 3.0, true)
		_txt("Bet", x + 110, y + 322, 18, 700, INK, 1)
		if t < 2.0 or t > 2.55:
			if t < 2.0:
				_coin(Vector2(x + 136, y + 322), 12)
		else:
			var ck := (t - 2.0) / 0.55
			var cp := Vector2(x + 136, y + 322).lerp(Vector2(480, 372), ck) + Vector2(0, -60 * sin(PI * ck))
			_coin(cp, 12)
		_txt(str(game.bet), x + 156, y + 322, 24, 900, Color("a06d0c"), -1)
	_txt("VS", 480, 250, 56, 900, Color("fff4d6"), 0, 8.0, ACC)
	_rr(Rect2(422, 330, 116, 84), 20, Color("fff7e6"), Color("d9b98a"), 3.0)
	_txt("POT", 480, 350, 13, 800, Color("7a634d"))
	_coin(Vector2(454, 384), 12)
	var pot := int(roundf(clampf((t - 2.2) / 0.6, 0.0, 1.0) * game.bet * 2))
	_txt(str(pot), 492, 385, 32, 900, Color("a06d0c"))
	_txt(game.intro_line(), 480, 500, 15, 600, Color("e8d6bd"), 0, 0.0, INK, 900)
	_txt(_w("Loser's owner owes the winner's owner 1 PR review within 2h"), 480, 524, 15, 600, Color("e8d6bd"))
	if bool(sim.players[0].gear.get("loan", false)) or bool(sim.players[1].gear.get("loan", false)):
		_txt(_w("Nobody owns a racket yet: LOANERS for a try-out. Buy yours in the office shop to keep the edge."), 480, 548, 13, 700, GOLD, 0, 0.0, INK, 900)
	if t >= 3.0:
		var k := fmod(t - 3.0, 0.6) / 0.6
		var n := 3 - int(floorf((t - 3.0) / 0.6))
		if n >= 1:
			var sc := 1.0 + (1.0 - PadelSim.ease_back(2.0 * k)) * 0.6
			draw_set_transform(_o + Vector2(480, 250) * _s, 0.0, Vector2(_s * sc, _s * sc))
			draw_circle(Vector2.ZERO, 70, Color(0.788, 0.392, 0.227, 0.95 * (1.0 - 0.3 * k)))
			_txt(str(n), 0, 4, 84, 900, Color(1, 1, 1, 1.0 - 0.3 * k))
			draw_set_transform(_o, 0.0, Vector2(_s, _s))
	elif game.can_skip_intro():
		_txt("Space or tap to start", 480, 580, 13, 700, Color("c9b394"))


func _draw_result(sim: PadelSim) -> void:
	var st := sim.state_t - 2.3
	var b := _bottom()
	draw_rect(Rect2(_left(), 380, _right() - _left(), b - 380), Color(0.168, 0.133, 0.106, 0.3 * clampf(2.0 * st, 0.0, 1.0)))
	var y := lerpf(660.0, 394.0, PadelSim.ease_back(clampf(st / 0.5, 0.0, 1.0)))
	_rr(Rect2(166, y + 8, 640, 200), 24, Color(0, 0, 0, 0.25))
	_rr(Rect2(160, y, 640, 200), 24, CREAM, GOLD, 4.0)
	_crown(Vector2(480, y + 2), 1.25)
	var w := sim.player_of(sim.winner)
	var l := sim.player_of(sim.loser)
	_txt("%s wins %d–%d" % [w.name, w.score, l.score], 480, y + 58, 36, 900, INK, 0, 0.0, INK, 600)
	var pre := "+%d" % (game.bet * 2)
	var post := (" · ghost match" if game.ghost and not game.is_live() else "") + _w(" · %s owes %s 1 PR review (2h)", [String(l.agent.get("owner", "")), String(w.agent.get("owner", ""))])
	var w1 := _tw(pre, 21, 900)
	var w2 := _tw(post, 21, 800)
	var tot := w1 + 24 + w2
	var k := minf(1.0, 600.0 / tot)
	draw_set_transform(_o + Vector2(480, y + 106) * _s, 0.0, Vector2(_s * k, _s * k))
	_txt(pre, -tot * 0.5, 0, 21, 900, Color("a06d0c"), -1)
	_coin(Vector2(-tot * 0.5 + w1 + 12, 0), 10)
	_txt(post, -tot * 0.5 + w1 + 24, 0, 21, 800, INK, -1)
	draw_set_transform(_o, 0.0, Vector2(_s, _s))
	var s: Dictionary = sim.stats
	var line := "Longest rally %d · Smashes %d · Glass %d" % [int(s.get("max_rally", 0)), int(s.get("smash", 0)), int(s.get("glass", 0))]
	for kv: Array in [["power", "Power shots"], ["sweet", "Sweet spots"], ["carbon", "Carbon smashes"]]:
		if int(s.get(kv[0], 0)) > 0:
			line += " · %s %d" % [kv[1], int(s.get(kv[0], 0))]
	_txt(line, 480, y + 146, 14, 600, Color("7a634d"), 0, 0.0, INK, 600)
	var foot := game.result_footer()
	_rr(Rect2(300, y + 168, 360, 30), 15, Color("f3e9db"))
	_txt(foot, 480, y + 183, 14, 700, Color("7a634d"), 0, 0.0, INK, 350)
	_buttons.append({"id": "result", "r": Rect2(160, y, 640, 200)})


func _draw_lobby() -> void:
	_shade()
	var me := game.agent_of(game.me_id)
	var opp := game.agent_of(game.vs_id)
	_title("LIVE PADEL MATCH", 94)
	_txt("%s vs %s · each on your own screen · %d coins each · winner takes the pot" % [me.get("owner", "?"), opp.get("owner", "?"), game.bet], 480, 130, 16, 600, Color("e8d6bd"), 0, 0.0, INK, 900)
	var host := game.live != null and game.live.is_host
	_menu_card(36, 150, game.vs_id if not host else game.me_id, "YOU" if host else "OPPONENT")
	_menu_card(660, 150, game.me_id if not host else game.vs_id, "OPPONENT" if host else "YOU")
	_rr(Rect2(320, 160, 320, 170), 22, CREAM)
	var dots := ".".repeat(1 + int(_t * 2.0) % 3)
	_txt("Waiting for %s%s" % [opp.get("owner", "?"), dots], 480, 196, 22, 900, INK, 0, 0.0, INK, 300)
	_txt("They open the same challenge and press \"Play live\"", 480, 226, 13, 600, Color("7a634d"), 0, 0.0, INK, 300)
	var left := game.lobby_left()
	_txt("%d:%02d" % [int(left) / 60, int(left) % 60], 480, 270, 34, 900, ACC)
	_txt(_w("then you play %s's AI (the result still counts)", [opp.get("name", "?")]), 480, 306, 12.5, 600, Color("7a634d"), 0, 0.0, INK, 300)
	_button("lobby_ai", Rect2(320, 346, 320, 64), _w("Play %s's AI now", [opp.get("name", "?")]), "no waiting · the result counts the same", CREAM, INK, Color("7a634d"), 19.0, 22.0)
	_txt("Move: arrows or W A S D · Smash: Space or Enter · Touch: drag to move, double-tap to smash", 480, 476, 13.5, 600, Color("e8d6bd"), 0, 0.0, INK, 900)
	_txt("Your screen runs the match and sends the result. Keep this window open." if host else
		"%s's screen runs the match and sends the result. Keep this window open." % opp.get("owner", "?"), 480, 500, 12.5, 600, Color("c9b394"), 0, 0.0, INK, 900)


func _draw_confirm() -> void:
	_shade()
	_rr(Rect2(300, 230, 360, 170), 22, CREAM, Color("e4d1b4"), 3.0)
	_txt("Leave the match?", 480, 268, 24, 900, INK)
	_txt(game.leave_note(), 480, 300, 13, 600, Color("7a634d"), 0, 0.0, INK, 330)
	_button("leave_yes", Rect2(320, 330, 150, 48), "Leave", "", ACC, Color.WHITE, Color(), 18.0)
	_button("leave_no", Rect2(490, 330, 150, 48), "Keep playing", "", CREAM, INK, Color(), 18.0)
