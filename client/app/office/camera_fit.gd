class_name CameraFit
## Frames points on the screen: the camera's target and distance at which points seen along a direction fill a window
## of the screen and keep clear of the parts of a HUD over the screen. The camera's room views use it for a court (the
## padel club's match view): the court comes as close as the part of the screen the HUD leaves free lets the whole
## court show (CameraRig.view_room, HudRoom). A court seen across a corner of the screen leaves room beside its own
## corners, so it may slide a little from the window's middle to keep off a part rather than stand further away.

## The window without a HUD, in screen units (-1 to 1 on each axis, +y up): x from -0.94 to 0.94, y from -0.92 to 0.8
## (the top keeps clear of a HUD's top row).
const WIN := Rect2(-0.94, -0.92, 1.88, 1.72)
## How far the points' middle may slide from the window's middle to keep off the HUD's parts (screen units, either
## way: an eighth of the screen).
const SLIDE := 0.25
## The framing's distance is found to within this share of it (frame tries the middle, on a log scale, of the nearest
## distance that may keep off the parts and the furthest that does, until the two are this close).
const PRECISION := 0.002
## How many times points moved to a free place are nudged again as the view from there shows them (_place).
const NUDGES := 4
## How far a nudge looks first (screen units, either way).
const NEAR := 0.05
## How many times a framing that runs under a part of the HUD is worked out again in a smaller window (_cut).
const ROUNDS := 8
## A window never shrinks below this share of the screen either way (screen units, _cut): a HUD that covers more stays
## over the points.
const MIN_SIZE := 0.25


## The framing ({target, dist, win}) at which `pts`, seen from `dir` (unit, from the target to the camera) with a
## vertical lens of `fov` degrees on a screen `aspect` wide (width over height), fill `win` and are centred in it;
## from `target`, at most `max_dist` away (a screen that shows them all only further keeps `max_dist`).
## `clear` (Rect2s in screen units: a HUD's parts) keeps the points' outline off those parts. Where it runs under one,
## the points come as close as they can while their outline stays in `win` and `gap` away from every part (screen
## units, as y; x takes as many points), sliding from the window's middle by up to SLIDE where that lets them come
## closer. Points that have no such place even at `max_dist` are framed in a smaller window instead (_cut). `win` in
## the answer is the window they were framed in.
static func frame(pts: PackedVector3Array, dir: Vector3, fov: float, aspect: float, target: Vector3, max_dist: float,
		win := WIN, clear: Array = [], gap := 0.0) -> Dictionary:
	var at := _fill(pts, dir, fov, aspect, target, max_dist, win)
	at["win"] = win
	if clear.is_empty() or pts.is_empty() or aspect <= 0.0 or fov <= 0.0:
		return at
	var parts := _grown(clear, gap, aspect)
	if not _meets(outline(pts, at["target"], float(at["dist"]), dir, fov, aspect), parts):
		return at
	var tgt: Vector3 = at["target"]
	var lo := float(at["dist"])
	var hi := max_dist
	var best := _place(pts, dir, fov, aspect, tgt, hi, win, parts)
	if best.is_empty():
		return _cut(pts, dir, fov, aspect, target, max_dist, win, clear, gap)
	lo = maxf(lo, 0.001)
	for i in 32:
		if hi <= lo * (1.0 + PRECISION):
			break
		var mid := sqrt(lo * hi)
		var p := _place(pts, dir, fov, aspect, best["target"], mid, win, parts)   # from the last place: a short move
		if p.is_empty():
			lo = mid
		else:
			hi = mid
			best = p
	best["win"] = win
	return best


## The points at `dist` moved to their free place nearest the window's middle ({target, dist}): seen again from there
## (the view changes a little as the camera moves with its target) and nudged until they stay off the parts. Empty
## when they have no such place.
static func _place(pts: PackedVector3Array, dir: Vector3, fov: float, aspect: float, tgt: Vector3, dist: float,
		win: Rect2, parts: Array) -> Dictionary:
	var to := tgt
	for i in NUDGES + 1:
		var h := outline(pts, to, dist, dir, fov, aspect)
		var hb := _bounds(h)
		var mid := win.get_center() - hb.get_center()   # the offset that centres them
		var box := _box(win, hb, mid)
		if i > 0 and _holds(box, Vector2.ZERO) and not _meets(h, parts):
			return {"target": to, "dist": dist}   # they stay where they stand
		if i == NUDGES:
			break
		var o := Vector2.INF
		if i > 0:   # a nudge: first near where they stand, which leaves out the parts too far to matter
			var near := Rect2(box.position.max(Vector2(-NEAR, -NEAR)), Vector2.ZERO)
			near.end = box.end.min(Vector2(NEAR, NEAR))
			o = _free(h, near, parts, Vector2.ZERO)
		if o == Vector2.INF:
			o = _free(h, box, parts, mid if i == 0 else Vector2.ZERO)
		if o == Vector2.INF:
			return {}
		to = _moved(to, dist, dir, fov, aspect, o)
	return {}


## True when `p` is in `box` (a hair's leeway; a box of negative size holds nothing).
static func _holds(box: Rect2, p: Vector2) -> bool:
	return p.x >= box.position.x - 1e-4 and p.x <= box.end.x + 1e-4 and p.y >= box.position.y - 1e-4 \
		and p.y <= box.end.y + 1e-4


## The offsets (screen units) that keep an outline with bounds `hb` in the window, its middle within SLIDE of `mid`
## (the offset that centres it): a negative size when there are none.
static func _box(win: Rect2, hb: Rect2, mid: Vector2) -> Rect2:
	var x0 := maxf(win.position.x - hb.position.x, mid.x - SLIDE)
	var x1 := minf(win.end.x - hb.end.x, mid.x + SLIDE)
	var y0 := maxf(win.position.y - hb.position.y, mid.y - SLIDE)
	var y1 := minf(win.end.y - hb.end.y, mid.y + SLIDE)
	return Rect2(x0, y0, x1 - x0, y1 - y0)


## The offset in `box` nearest `aim` (screen units) at which the outline `h` keeps off the parts (it may touch one);
## Vector2.INF when there is none.
static func _free(h: PackedVector2Array, box: Rect2, parts: Array, aim: Vector2) -> Vector2:
	if box.size.x < 0.0 or box.size.y < 0.0:
		return Vector2.INF
	var hb := _bounds(h)
	var room: Array = [_poly(box)]   # the free offsets, as polygons without holes
	for r: Rect2 in parts:
		if Rect2(r.position - hb.end, r.size + hb.size).intersects(box):   # a part the outline can reach from the box
			room = _less(room, _obstacle(r, h))
			if room.is_empty():
				return Vector2.INF
	var best := Vector2.INF
	for p: PackedVector2Array in room:
		if Geometry2D.is_point_in_polygon(aim, p):
			return aim
		for i in p.size():
			var q := Geometry2D.get_closest_point_to_segment(aim, p[i], p[(i + 1) % p.size()])
			if aim.distance_squared_to(q) < aim.distance_squared_to(best):
				best = q
	return best


## The polygons less the convex polygon `f`, still without holes: a polygon that holds `f` whole is cut in two across
## `f` first.
static func _less(room: Array, f: PackedVector2Array) -> Array:
	var out: Array = []
	for p: PackedVector2Array in room:
		var cut := Geometry2D.clip_polygons(p, f)
		var holed := false
		for q: PackedVector2Array in cut:
			holed = holed or Geometry2D.is_polygon_clockwise(q)   # f inside p: Clipper answers p and f as a hole
		if not holed:
			out.append_array(cut)
			continue
		var x := _bounds(f).get_center().x
		for half: Rect2 in [Rect2(-1e3, -1e3, x + 1e3, 2e3), Rect2(x, -1e3, 1e3 - x, 2e3)]:
			for piece: PackedVector2Array in Geometry2D.intersect_polygons(p, _poly(half)):
				out.append_array(Geometry2D.clip_polygons(piece, f))
	return out


static func _poly(r: Rect2) -> PackedVector2Array:
	return PackedVector2Array([r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)])


## The offsets at which the outline `h` would run under the rect `r`: r grown by the outline turned about (convex).
static func _obstacle(r: Rect2, h: PackedVector2Array) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for c in _poly(r):
		for p in h:
			pts.append(c - p)
	return Geometry2D.convex_hull(pts)


## The target moved so the points move by `o` on the screen (screen units) as seen from `dist`: the camera moves with
## its target, across its view.
static func _moved(tgt: Vector3, dist: float, dir: Vector3, fov: float, aspect: float, o: Vector2) -> Vector3:
	var basis := _look(tgt + dir * dist, tgt).basis
	var hh := dist * tan(deg_to_rad(fov) * 0.5)
	return tgt - basis.x * (o.x * hh * aspect) - basis.y * (o.y * hh)


## The parts grown by `gap` (screen units, as y; x takes as many points).
static func _grown(parts: Array, gap: float, aspect: float) -> Array:
	var out: Array = []
	for r: Rect2 in parts:
		out.append(r.grow_individual(gap / aspect, gap, gap / aspect, gap))
	return out


## True when the outline runs under one of the parts.
static func _meets(h: PackedVector2Array, parts: Array) -> bool:
	var hb := _bounds(h)
	for r: Rect2 in parts:
		if hb.intersects(r) and overlaps(h, r):
			return true
	return false


static func _bounds(h: PackedVector2Array) -> Rect2:
	var r := Rect2(h[0], Vector2.ZERO) if not h.is_empty() else Rect2()
	for p in h:
		r = r.expand(p)
	return r


## The framing in a smaller window: where the outline runs under a part, the window gives up that part's side of the
## screen (under a part in its upper half, above one in its lower half, beside one taller than wide) and the points
## are framed again in the rest, up to ROUNDS times. Points that do not fit a window even at `max_dist` keep to its
## top, under the parts there (a court's far wall and its score board), and run past its bottom. `gap` is kept between
## the outline and a part. `win` in the answer is the last window.
static func _cut(pts: PackedVector3Array, dir: Vector3, fov: float, aspect: float, target: Vector3, max_dist: float,
		win: Rect2, clear: Array, gap: float) -> Dictionary:
	var w := win
	var at := _fill(pts, dir, fov, aspect, target, max_dist, w)
	for i in ROUNDS:
		var hull := outline(pts, at["target"], float(at["dist"]), dir, fov, aspect)
		var next := w
		for c: Rect2 in clear:
			if overlaps(hull, c):
				next = _without(next, c, gap, aspect)
		if next == w:
			break
		w = next
		at = _fill(pts, dir, fov, aspect, target, max_dist, w)
	at["win"] = w
	return at


## Fills the window with the points, centred (frame without a HUD); at `max_dist`, points taller than the window keep
## to its top.
static func _fill(pts: PackedVector3Array, dir: Vector3, fov: float, aspect: float, target: Vector3, max_dist: float,
		win: Rect2) -> Dictionary:
	if pts.is_empty() or aspect <= 0.0 or fov <= 0.0:
		return {"target": target, "dist": max_dist}
	var t := tan(deg_to_rad(fov) * 0.5)
	var mid := win.get_center()
	var half := win.size * 0.5
	var tgt := target
	var dist := max_dist
	for i in 20:
		var s := span(pts, tgt, dist, dir, fov, aspect)
		var basis := _look(tgt + dir * dist, tgt).basis
		var hh := dist * t
		var cy := mid.y
		if dist >= max_dist and float(s["ey"]) > half.y:
			cy = win.end.y - float(s["ey"])
		tgt += basis.x * ((float(s["cx"]) - mid.x) * hh * aspect) + basis.y * ((float(s["cy"]) - cy) * hh)
		dist = minf(max_dist, dist * maxf(float(s["ex"]) / half.x, float(s["ey"]) / half.y))
	return {"target": tgt, "dist": dist}


## The target from which `pts`, seen along `dir` from `dist` away, stand in the middle of `win`: for points that have a
## distance of their own (a followed person). Points taller than the window keep to its top.
static func stand(pts: PackedVector3Array, dir: Vector3, fov: float, aspect: float, target: Vector3, dist: float,
		win: Rect2) -> Vector3:
	var to := target
	for i in 2 * NUDGES:   # seen again from there: the view changes a little as the camera moves with its target
		var s := span(pts, to, dist, dir, fov, aspect)
		var mid := win.get_center()
		mid.y = minf(mid.y, win.end.y - float(s["ey"]))
		to = _moved(to, dist, dir, fov, aspect, mid - Vector2(float(s["cx"]), float(s["cy"])))
	return to


## The free part of `area` for something `need` big (one unit for all: points): of the rects that stay `gap` away from
## every one of `parts`, the biggest that holds it; where none does, the one that holds the most of it.
static func clearing(area: Rect2, parts: Array, need: Vector2, gap := 0.0) -> Rect2:
	var taken: Array[Rect2] = []
	var ys := PackedFloat32Array([area.position.y, area.end.y])
	for p: Rect2 in parts:
		var r := p.grow(gap).intersection(area)
		if r.has_area():
			taken.append(r)
			ys.append_array([r.position.y, r.end.y])
	taken.sort_custom(func(a: Rect2, b: Rect2) -> bool: return a.position.x < b.position.x)
	taken.append(Rect2(area.end.x, area.position.y, 0.0, area.size.y))   # the area's right edge, across every row
	ys.sort()
	var best := area
	var most := -1.0
	for i in ys.size():
		for j in range(i + 1, ys.size()):
			var x := area.position.x
			for r in taken:   # along the row from ys[i] to ys[j]: the room before each part in it
				if r.position.y >= ys[j] or r.end.y <= ys[i]:
					continue
				var free := Rect2(x, ys[i], r.position.x - x, ys[j] - ys[i])
				x = maxf(x, r.end.x)
				if not free.has_area():
					continue
				var holds := minf(minf(free.size.x / need.x, free.size.y / need.y), 1.0)
				var worth := holds + 0.001 * free.get_area() / area.get_area()   # the bigger one of two that hold as much
				if worth > most:
					most = worth
					best = free
	return best


## The window without the side of the screen a part stands on (frame), `gap` away from it; the window as it is when
## that leaves too little.
static func _without(w: Rect2, part: Rect2, gap: float, aspect: float) -> Rect2:
	var x0 := w.position.x
	var x1 := w.end.x
	var y0 := w.position.y
	var y1 := w.end.y
	if part.size.y > part.size.x * aspect:   # taller than wide (in points): it stands at a side
		if part.get_center().x < w.get_center().x:
			x0 = maxf(x0, part.end.x + gap / aspect)
		else:
			x1 = minf(x1, part.position.x - gap / aspect)
	elif part.get_center().y > w.get_center().y:
		y1 = minf(y1, part.position.y - gap)
	else:
		y0 = maxf(y0, part.end.y + gap)
	if x1 - x0 < MIN_SIZE or y1 - y0 < MIN_SIZE:
		return w
	return Rect2(x0, y0, x1 - x0, y1 - y0)


## The points' outline on the screen (screen units, +y up) seen from `target` at `dist` along `dir`: their convex hull.
static func outline(pts: PackedVector3Array, target: Vector3, dist: float, dir: Vector3, fov: float,
		aspect: float) -> PackedVector2Array:
	var xf := _look(target + dir * dist, target).affine_inverse()
	var t := tan(deg_to_rad(fov) * 0.5)
	var out := PackedVector2Array()
	for q in pts:
		var c := xf * q
		var z := maxf(-c.z, 0.01)
		out.append(Vector2(c.x / z / (t * aspect), c.y / z / t))
	return Geometry2D.convex_hull(out)


## True when an outline (a convex polygon) and a rect share some area.
static func overlaps(hull: PackedVector2Array, r: Rect2) -> bool:
	if hull.size() < 3 or not r.has_area():
		return false
	var box := PackedVector2Array([r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)])
	for p: PackedVector2Array in Geometry2D.intersect_polygons(hull, box):
		if absf(_area(p)) > 1e-7:
			return true
	return false


static func _area(p: PackedVector2Array) -> float:
	var a := 0.0
	for i in p.size():
		var q := p[(i + 1) % p.size()]
		a += p[i].x * q.y - q.x * p[i].y
	return a * 0.5


## A rect of the screen in its 2D units (y down, `size` the screen's) in screen units (-1 to 1, +y up).
static func window_of(r: Rect2, size: Vector2) -> Rect2:
	var x0 := r.position.x / size.x * 2.0 - 1.0
	var x1 := r.end.x / size.x * 2.0 - 1.0
	var y0 := 1.0 - r.end.y / size.y * 2.0
	var y1 := 1.0 - r.position.y / size.y * 2.0
	return Rect2(x0, y0, x1 - x0, y1 - y0)


## Where `pts` fall on the screen (-1 to 1, +y up) seen from `target` at `dist` along `dir`: x0, x1, y0, y1, their
## centre (cx, cy) and half extents (ex, ey).
static func span(pts: PackedVector3Array, target: Vector3, dist: float, dir: Vector3, fov: float,
		aspect: float) -> Dictionary:
	var xf := _look(target + dir * dist, target).affine_inverse()
	var t := tan(deg_to_rad(fov) * 0.5)
	var x0 := INF
	var x1 := -INF
	var y0 := INF
	var y1 := -INF
	for q in pts:
		var c := xf * q
		var z := maxf(-c.z, 0.01)
		var x := c.x / z / (t * aspect)
		var y := c.y / z / t
		x0 = minf(x0, x)
		x1 = maxf(x1, x)
		y0 = minf(y0, y)
		y1 = maxf(y1, y)
	return {"x0": x0, "x1": x1, "y0": y0, "y1": y1, "cx": (x0 + x1) * 0.5, "cy": (y0 + y1) * 0.5,
		"ex": (x1 - x0) * 0.5, "ey": (y1 - y0) * 0.5}


## The 8 corners of a box given as [[x, y, z], [x, y, z]] (a layout room's `bounds`); none for anything else.
static func corners(bounds: Variant) -> PackedVector3Array:
	var out := PackedVector3Array()
	if not (bounds is Array) or (bounds as Array).size() != 2:
		return out
	var a: Variant = bounds[0]
	var b: Variant = bounds[1]
	if not (a is Array and b is Array and (a as Array).size() == 3 and (b as Array).size() == 3):
		return out
	var box := AABB(Vector3(float(a[0]), float(a[1]), float(a[2])), Vector3.ZERO).expand(
		Vector3(float(b[0]), float(b[1]), float(b[2])))
	for i in 8:
		out.append(box.get_endpoint(i))
	return out


static func _look(from: Vector3, to: Vector3) -> Transform3D:
	return Transform3D(Basis.IDENTITY, from).looking_at(to, Vector3.UP)
