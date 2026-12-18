extends SceneTree
## Checks RoundShapes, the boxes, borders, shadows, dots and rings that a control can draw again in every frame without
## new GL objects (the match's HUD and captions, padel's marks over the office and the padel club): the disc for a shape
## of a size on the screen (a power of two from 4 to MOST texels), the discs themselves (solid in the middle, clear
## outside, a soft edge, a ring's hole clear and its line solid, a shadow's edge fading over its soft texels), each made
## once, a control that draws them all in each frame, with a box's corners never more than half its size; on a phone's
## window (stretched three times) pixels() and the texture of a box, and that every part drawing with RoundShapes takes
## its pixels from pixels().
## After an import:
##   Godot --headless --path client --script res://tests/test_round_shapes.gd

var checks := 0
var failed := 0


func _initialize() -> void:
	create_timer(60.0).timeout.connect(quit.bind(1))
	_check(RoundShapes.texels(0.3) == 4 and RoundShapes.texels(5.0) == 8 and RoundShapes.texels(16.0) == 16
		and RoundShapes.texels(17.0) == 32, "a disc of 4 to 32 texels for small shapes")
	_check(RoundShapes.texels(1000.0) == RoundShapes.MOST, "at most MOST texels for a big one")
	var d := RoundShapes.disc_image(8)
	_check(d.get_width() == 16 and d.get_height() == 16, "a disc of 8 texels is 16 wide (got %dx%d)" % [d.get_width(), d.get_height()])
	_check(d.get_pixel(8, 8).a == 1.0 and d.get_pixel(7, 7).a == 1.0 and d.get_pixel(0, 8).a > 0.9, "solid in the middle and at its side")
	_check(d.get_pixel(0, 0).a == 0.0 and d.get_pixel(15, 15).a == 0.0 and d.get_pixel(1, 1).a == 0.0, "clear outside, in its corners")
	var edge := d.get_pixel(2, 2).a
	_check(edge > 0.5 and edge < 0.9 and is_equal_approx(d.get_pixel(13, 13).a, edge) and is_equal_approx(d.get_pixel(2, 13).a, edge),
		"a soft edge, the same in each quarter (got %.2f)" % edge)
	_check(d.get_pixel(8, 8).r == 1.0 and d.get_pixel(0, 0).r == 1.0, "white everywhere, so a colour tints it")
	var ring := RoundShapes.disc_image(16, 10.0)
	_check(ring.get_pixel(16, 16).a == 0.0 and ring.get_pixel(16, 3).a == 1.0 and ring.get_pixel(0, 0).a == 0.0,
		"a ring: its hole and its outside clear, its line solid")
	_check(RoundShapes.disc(8) == RoundShapes.disc(8) and RoundShapes.disc(8) != RoundShapes.disc(16, 10.0), "each disc is made once")
	# a border 1 unit wide on corners of 12, 2 pixels a unit: a disc of 32 texels whose line is 32 / 12 texels wide
	var frame := RoundShapes.disc_image(32, (12.0 - 1.0) * 32.0 / 12.0)
	_check(frame.get_pixel(32, 1).a == 1.0 and frame.get_pixel(32, 4).a == 0.0 and frame.get_pixel(32, 32).a == 0.0,
		"a border's ring: its line as wide as the border, its inside clear")
	var soft := RoundShapes.disc_image(16, 0.0, 8.0)
	var mid := soft.get_pixel(16, 4).a   # 11.5 texels from the middle: half way down the 8 soft ones
	_check(soft.get_pixel(16, 16).a == 1.0 and soft.get_pixel(16, 9).a == 1.0 and mid > 0.4 and mid < 0.7
		and soft.get_pixel(16, 0).a < 0.1 and soft.get_pixel(0, 0).a == 0.0,
		"a shadow's disc: solid inside, then fading to clear over its outer 8 texels (got %.2f half way)" % mid)
	_check(RoundShapes.disc(16, 0.0, 8.0) != RoundShapes.disc(16), "a shadow's disc is another texture")

	var c := Shapes.new()
	c.size = Vector2(300, 200)
	root.add_child(c)
	for i in 4:
		await process_frame
	_check(c.draws >= 3, "a control draws its shapes in each frame (%d draws)" % c.draws)

	# a phone: the 2D parts in points (393 x 659), three pixels each, as the window stretches them (canvas_items). A
	# control's get_screen_transform() leaves the stretch out (the window draws its subwindows itself): shapes drawn
	# with it got textures a third of their size on the screen, and their round edges blurred over 3 pixels
	c.queue_free()   # its shapes are drawn at 2 pixels a unit: none of its textures may be counted below
	await process_frame
	var was_size := root.size
	var was := root.content_scale_size
	root.size = Vector2i(1179, 1977)
	root.content_scale_size = Vector2i(393, 659)
	RoundShapes._textures.clear()
	var layer := CanvasLayer.new()
	var phone := Phone.new()
	phone.size = Vector2(393, 659)
	layer.add_child(phone)
	root.add_child(layer)
	for i in 3:
		await process_frame
	var stretch := root.get_stretch_transform().get_scale().x
	_check(is_equal_approx(stretch, 3.0) and is_equal_approx(phone.px, 3.0),
		"a phone's window: pixels() counts its stretch (%.2f; got %.2f, where get_screen_transform() says %.2f)" % [
			stretch, phone.px, phone.get_screen_transform().get_scale().x])
	_check(RoundShapes._textures.has("64 0.0 0.0") and not RoundShapes._textures.has("16 0.0 0.0"),
		"a phone: a box with corners of 16 points (48 pixels) gets the disc of 64 texels, not of 16 (soft over 3 pixels)"
		+ " (made %s)" % [RoundShapes._textures.keys()])
	layer.queue_free()
	root.size = was_size
	root.content_scale_size = was

	# and every part of the app that draws with RoundShapes takes its pixels from pixels()
	var without: Array[String] = []
	for path in _scripts("res://app"):
		var src := FileAccess.get_file_as_string(path)
		if path != "res://app/ui/round_shapes.gd" and RegEx.create_from_string(
				"RoundShapes\\.(box|dot|ring|frame|shadow)\\(").search(src) != null and not src.contains("RoundShapes.pixels("):
			without.append(path)
	_check(without.is_empty(), "the parts that draw with RoundShapes take their pixels from RoundShapes.pixels() (not: %s)"
		% [without])
	print("test_round_shapes: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


## The script files under `dir`, in its folders too.
func _scripts(dir: String) -> Array[String]:
	var out: Array[String] = []
	for f in DirAccess.get_files_at(dir):
		if f.ends_with(".gd"):
			out.append(dir.path_join(f))
	for d in DirAccess.get_directories_at(dir):
		out.append_array(_scripts(dir.path_join(d)))
	return out


## A control on a phone's screen that draws a box as the match's buttons do, with pixels().
class Phone:
	extends Control
	var px := 0.0

	func _process(_delta: float) -> void:
		queue_redraw()

	func _draw() -> void:
		px = RoundShapes.pixels(self)
		RoundShapes.box(self, Transform2D.IDENTITY, Rect2(10, 10, 120, 36), 16.0, Color.WHITE, px)


class Shapes:
	extends Control
	var draws := 0

	func _process(_delta: float) -> void:
		queue_redraw()

	func _draw() -> void:
		draws += 1
		var xf := Transform2D(0.0, Vector2(2, 2), 0.0, Vector2(4, 4))
		draw_set_transform_matrix(xf)
		RoundShapes.box(self, xf, Rect2(10, 10, 120, 30), 16.0, Color(0, 0, 0, 0.86), 2.0)   # its corners: 15 at most
		RoundShapes.box(self, xf, Rect2(10, 50, 0.1, 0.1), 8.0, Color.WHITE, 2.0)              # too small for corners
		RoundShapes.dot(self, Vector2(60, 80), 5.0, Color.RED, 2.0)
		RoundShapes.ring(self, Vector2(60, 80), 5.0, 1.2, Color(1, 1, 1, 0.8), 2.0)
		RoundShapes.shadow(self, xf, Rect2(140, 14, 80, 26), 14.0, 8.0, Color(0, 0, 0, 0.35), 2.0)
		RoundShapes.shadow(self, xf, Rect2(140, 50, 80, 26), 14.0, 0.0, Color(0, 0, 0, 0.35), 2.0)   # no soft edge: a box
		RoundShapes.frame(self, xf, Rect2(140, 90, 80, 30), 12.0, 1.0, Color(1, 1, 1, 0.13), 2.0)
		RoundShapes.frame(self, xf, Rect2(140, 130, 80, 30), 4.0, 6.0, Color.WHITE, 2.0)    # wider than its corners
		RoundShapes.frame(self, xf, Rect2(10, 120, 60, 30), 0.1, 2.0, Color.WHITE, 2.0)     # square


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		printerr("FAIL " + what)
