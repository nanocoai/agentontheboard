class_name RoundShapes
## Boxes with round corners (with a border, a soft shadow), dots and rings drawn from a few small textures that are made
## once, for 2D parts that draw again in every frame (the match's HUD and its captions, padel's marks over the office
## and the padel club). In this Godot a StyleBoxFlat, a circle, an arc or a polygon gets new GL objects (a vertex array
## and its buffers) each time its item draws again. A browser frees them only when its garbage collector runs, and in a
## soccer match WebKit kept about 1,000 of them a second, tens of MB a minute, on a phone that closes a page at about
## 1.5 GB. A texture drawn as a nine-patch or as a rect gets no new GL objects.
##
## Each shape takes `px`: how many pixels of the screen one unit of the drawing space is. The texture is made for that
## size (at most twice as many texels as pixels), so its round corners are as soft as a StyleBoxFlat's with
## anti-aliasing. Its straight edges stay sharp, where a StyleBoxFlat's fade over about a pixel.

const MOST := 128   ## the largest disc, in texels (its texture is twice as wide); a bigger shape scales it up

static var _textures := {}   ## "radius inner soft" in texels -> the texture of a white disc (a ring when inner > 0)
static var _sb: StyleBoxFlat  ## for a border as wide as its corners (frame), which no texture here draws


## How many pixels of the screen one unit of `ci`'s drawing is: the `px` each shape takes. It counts the window's
## stretch (the 2D parts are drawn in points on a phone, three pixels each on most, and scale with a big window), which
## a CanvasItem's get_screen_transform() leaves out while the window draws its subwindows itself (as it does here).
## Without it a phone got textures a third of the size its shapes need, and their round edges were soft over 3 pixels.
static func pixels(ci: CanvasItem) -> float:
	return (ci.get_viewport().get_final_transform() * ci.get_global_transform_with_canvas()).get_scale().x


## A box `r` with round corners of `rad` (at most half its height and width, as StyleBoxFlat does), filled with
## `colour`. `xf`: the item's drawing transform now (draw_set_transform), which this sets again when it is done.
static func box(ci: CanvasItem, xf: Transform2D, r: Rect2, rad: float, colour: Color, px: float) -> void:
	var corner := minf(rad, minf(r.size.x, r.size.y) * 0.5)
	if corner * px < 0.5:
		ci.draw_rect(r, colour)
		return
	var n := texels(corner * px)
	var k := corner / float(n)   # units a texel
	# a nine-patch draws its corners at one unit a texel: drawn in a space k times smaller, they are `corner` big
	ci.draw_set_transform_matrix(xf * Transform2D(0.0, Vector2(k, k), 0.0, r.position))
	RenderingServer.canvas_item_add_nine_patch(ci.get_canvas_item(), Rect2(Vector2.ZERO, r.size / k),
		Rect2(0, 0, 2 * n, 2 * n), disc(n).get_rid(), Vector2(n, n), Vector2(n, n), RenderingServer.NINE_PATCH_STRETCH,
		RenderingServer.NINE_PATCH_STRETCH, true, colour)
	ci.draw_set_transform_matrix(xf)


## The border of a box `r` with round corners of `rad`: a line `width` wide inside its edge, as a StyleBoxFlat's border
## (the inside is not drawn: a see-through fill goes on top of none of it, inset by `width`).
static func frame(ci: CanvasItem, xf: Transform2D, r: Rect2, rad: float, width: float, colour: Color, px: float) -> void:
	var corner := minf(rad, minf(r.size.x, r.size.y) * 0.5)
	if width <= 0.0:
		return
	if corner * px < 0.5:
		var w := minf(width, minf(r.size.x, r.size.y) * 0.5)
		ci.draw_rect(Rect2(r.position, Vector2(r.size.x, w)), colour)
		ci.draw_rect(Rect2(r.position.x, r.end.y - w, r.size.x, w), colour)
		ci.draw_rect(Rect2(r.position.x, r.position.y + w, w, r.size.y - 2.0 * w), colour)
		ci.draw_rect(Rect2(r.end.x - w, r.position.y + w, w, r.size.y - 2.0 * w), colour)
		return
	if width >= corner:
		# the line is as wide as the corners: the texture's straight parts would be too thin (rare; new GL objects)
		if _sb == null:
			_sb = StyleBoxFlat.new()
			_sb.draw_center = false
		_sb.border_color = colour
		_sb.set_border_width_all(roundi(width))
		_sb.set_corner_radius_all(roundi(corner))
		ci.draw_style_box(_sb, r)
		return
	var n := texels(corner * px)
	var k := corner / float(n)
	ci.draw_set_transform_matrix(xf * Transform2D(0.0, Vector2(k, k), 0.0, r.position))
	RenderingServer.canvas_item_add_nine_patch(ci.get_canvas_item(), Rect2(Vector2.ZERO, r.size / k),
		Rect2(0, 0, 2 * n, 2 * n), disc(n, (corner - width) / k).get_rid(), Vector2(n, n), Vector2(n, n),
		RenderingServer.NINE_PATCH_STRETCH, RenderingServer.NINE_PATCH_STRETCH, true, colour)
	ci.draw_set_transform_matrix(xf)


## The soft shadow of a box `r` with round corners of `rad`, as a StyleBoxFlat with `shadow_size` = `soft` draws it:
## `colour` under the box, fading to clear over `soft` around it. Move `r` by the shadow's offset first.
static func shadow(ci: CanvasItem, xf: Transform2D, r: Rect2, rad: float, soft: float, colour: Color, px: float) -> void:
	if soft <= 0.0:
		box(ci, xf, r, rad, colour, px)
		return
	var corner := minf(rad, minf(r.size.x, r.size.y) * 0.5) + soft   # its corners grow with it, as StyleBoxFlat's
	var n := texels(corner * px)
	var k := corner / float(n)
	ci.draw_set_transform_matrix(xf * Transform2D(0.0, Vector2(k, k), 0.0, r.position - Vector2(soft, soft)))
	RenderingServer.canvas_item_add_nine_patch(ci.get_canvas_item(), Rect2(Vector2.ZERO, r.grow(soft).size / k),
		Rect2(0, 0, 2 * n, 2 * n), disc(n, 0.0, soft / k).get_rid(), Vector2(n, n), Vector2(n, n),
		RenderingServer.NINE_PATCH_STRETCH, RenderingServer.NINE_PATCH_STRETCH, true, colour)
	ci.draw_set_transform_matrix(xf)


## A round dot of radius `rad` at `at`.
static func dot(ci: CanvasItem, at: Vector2, rad: float, colour: Color, px: float) -> void:
	ci.draw_texture_rect(disc(texels(rad * px)), Rect2(at - Vector2(rad, rad), Vector2(rad, rad) * 2.0), false, colour)


## A ring around `at`: a line `width` wide on the circle of radius `rad` (as draw_arc draws a whole circle).
static func ring(ci: CanvasItem, at: Vector2, rad: float, width: float, colour: Color, px: float) -> void:
	var out := rad + width * 0.5
	var n := texels(out * px)
	ci.draw_texture_rect(disc(n, maxf(0.0, rad - width * 0.5) / out * n), Rect2(at - Vector2(out, out), Vector2(out, out) * 2.0),
		false, colour)


## The radius in texels of the disc for a shape `pixels` big on the screen: a power of two from 4 to MOST, so that a
## few textures serve every size.
static func texels(pixels: float) -> int:
	var n := 4
	while n < pixels and n < MOST:
		n *= 2
	return n


## A white disc of radius `n` texels in a texture 2n wide, with an edge one texel soft; with `inner` > 0 a ring, its
## hole that many texels wide (soft too); with `soft` > 0 a shadow's, which fades to clear over its outer `soft` texels.
## Made once for each size.
static func disc(n: int, inner := 0.0, soft := 0.0) -> Texture2D:
	var key := "%d %.1f %.1f" % [n, inner, soft]
	if not _textures.has(key):
		_textures[key] = ImageTexture.create_from_image(disc_image(n, inner, soft))
	return _textures[key]


## The picture of disc().
static func disc_image(n: int, inner := 0.0, soft := 0.0) -> Image:
	var side := 2 * n
	var data := PackedByteArray()
	data.resize(side * side * 4)
	data.fill(255)
	for y in n:
		for x in n:
			# one quarter: the others are its mirror pictures
			var d := Vector2(x + 0.5 - n, y + 0.5 - n).length()
			var a := clampf(n - d + 0.5, 0.0, 1.0) if soft <= 0.0 else clampf((n - d) / soft, 0.0, 1.0)
			if inner > 0.0:
				a = minf(a, clampf(d - inner + 0.5, 0.0, 1.0))
			var v := roundi(a * 255.0)
			var top := y * side * 4 + 3
			var low := (side - 1 - y) * side * 4 + 3
			data[top + x * 4] = v
			data[top + (side - 1 - x) * 4] = v
			data[low + x * 4] = v
			data[low + (side - 1 - x) * 4] = v
	return Image.create_from_data(side, side, false, Image.FORMAT_RGBA8, data)
