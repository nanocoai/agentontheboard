class_name PadelTv
extends Node
## The courtside scoreboard (the reference game's): "🎾 PADEL · OFFICE LEAGUE" on a lime bar with the champion at
## its right, then up to five lines, newest first: results, challenges in play, review debts (PadelOffice.tv_lines);
## "No matches yet. Tap the court to challenge." before the first. Drawn again only when its lines change, then
## kept as a picture with mipmaps, so it stays sharp from across the room.

signal texture_changed(tex: Texture2D)

const W := 1024
const H := 512

var texture: Texture2D
var _vp: SubViewport
var _board: _Board
var _key := ""
var _capture_in := -1


func _ready() -> void:
	_vp = SubViewport.new()
	_vp.size = Vector2i(W, H)
	_vp.disable_3d = true
	_vp.transparent_bg = false
	_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_board = _Board.new()
	_board.size = Vector2(W, H)
	_vp.add_child(_board)
	add_child(_vp)
	texture = _vp.get_texture()
	Feed.changed.connect(func(s: PackedStringArray) -> void:
		if "matches" in s or "people" in s or "office" in s:
			refresh())
	var t := Timer.new()
	t.wait_time = 30.0   # the ages and the ghost clock move on their own
	t.autostart = true
	t.timeout.connect(refresh)
	add_child(t)
	refresh()


func refresh() -> void:
	var lines := PadelOffice.tv_lines()
	var champ := PadelOffice.champion()
	var key := var_to_str([lines, champ.get("id", "")])
	if key == _key:
		return
	_key = key
	_board.lines = lines
	_board.champ = String(champ.get("id", ""))
	_board.queue_redraw()
	_vp.render_target_update_mode = SubViewport.UPDATE_ONCE
	_capture_in = 3


func _process(_delta: float) -> void:
	if _capture_in < 0:
		return
	_capture_in -= 1
	if _capture_in > 0:
		return
	_capture_in = -1
	if DisplayServer.get_name() == "headless":
		return
	var img := _vp.get_texture().get_image()
	if img == null or img.is_empty():
		return
	img.generate_mipmaps()
	if texture is ImageTexture and (texture as ImageTexture).get_size() == Vector2(img.get_size()):
		(texture as ImageTexture).update(img)
	else:
		texture = ImageTexture.create_from_image(img)
		texture_changed.emit(texture)


## The champion's line on the board: "👑 <name> · champion", the name isolated (WorldWords.name_in).
static func champ_line(id: String) -> String:
	return WorldWords.sentence(Hebrew.say("👑 %s · champion") % WorldWords.name_in(PadelOffice.who(id)))


## The board's text, for tests: the title, the champion and the lines.
func text() -> String:
	var out := PackedStringArray([WorldWords.of("🎾 PADEL · OFFICE LEAGUE")])
	if not _board.champ.is_empty():
		out.append(champ_line(_board.champ))
	if _board.lines.is_empty():
		out.append("No matches yet. Tap the court to challenge.")
	for l: Dictionary in _board.lines:
		out.append("%s %s · %s" % [l.icon, l.text, l.sub])
	return "\n".join(out)


class _Board extends Control:
	var lines: Array = []
	var champ := ""

	func _draw() -> void:
		var w := float(PadelTv.W)
		var h := float(PadelTv.H)
		draw_polygon(PackedVector2Array([Vector2.ZERO, Vector2(w, 0), Vector2(w, h), Vector2(0, h)]),
			PackedColorArray([Color("0d1630"), Color("0d1630"), Color("16244a"), Color("16244a")]))
		draw_rect(Rect2(0, 0, w, 78), PadelOffice.LIME)
		var cw := 0.0
		if not champ.is_empty():
			var ct := PadelTv.champ_line(champ)
			var f := Ui.font(800, true)
			cw = minf(f.get_string_size(ct, HORIZONTAL_ALIGNMENT_LEFT, -1, 30).x, w / 2.0)
			_text(ct, w - 26.0 - cw, 41.0, f, 30, PadelOffice.NAVY, w / 2.0)
		var fh := Ui.font(900, true)
		var room := w - 54.0 - (cw + 30.0 if cw > 0.0 else 0.0)
		var h1 := WorldWords.of("🎾 PADEL · OFFICE LEAGUE")
		if fh.get_string_size(h1, HORIZONTAL_ALIGNMENT_LEFT, -1, 44).x > room:
			h1 = "🎾 PADEL"
		_text(h1, 28.0, 41.0, fh, 44, PadelOffice.NAVY, room)
		if lines.is_empty():
			_text("No matches yet. Tap the court to challenge.", 40.0, 280.0, Ui.font(600), 38, Color("c6d0e6"), w - 80.0)
			return
		for i in lines.size():
			var l: Dictionary = lines[i]
			var y := 112.0 + i * 80.0
			draw_rect(Rect2(16, y - 6.0, w - 32.0, 72), Color(1, 1, 1, 0.03 if i % 2 else 0.07))
			_text(String(l.icon), 30.0, y + 30.0, Ui.font(500), 40, Color.WHITE, 60.0)
			_text(String(l.text), 92.0, y + 16.0, Ui.font(800, true), 34, l.colour, w - 120.0)
			_text(String(l.sub), 92.0, y + 50.0, Ui.font(600), 25, Color("c6d0e6"), w - 120.0)

	## Text with its middle at y, shrunk to fit max_w.
	func _text(t: String, x: float, y: float, f: Font, fs: int, col: Color, max_w: float) -> void:
		var size := fs
		var tw := f.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
		if tw > max_w and tw > 0.0:
			size = maxi(8, int(fs * max_w / tw))
		draw_string(f, Vector2(x, y + (f.get_ascent(size) - f.get_descent(size)) * 0.5), t, HORIZONTAL_ALIGNMENT_LEFT, -1, size, col)
