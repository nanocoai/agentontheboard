extends RefCounted
## The place kit: code-built parts for the sport worlds' places (a club ground, a club's courts), the way the item
## and character kits build the shop's items and the cast. A part collects faces per material; mesh() makes one
## ArrayMesh with a surface per material, its normals and tangents, and UV1 in metres, so a tiling texture keeps its
## size on every face (a material's uv1_scale is 1 / its tile size in metres). The builder adds UV2 for the lightmap
## (ArrayMesh.lightmap_unwrap). Godot's front faces wind clockwise; face() takes any order and an outward normal.
##   var k := PlaceKit.new()
##   k.box(Vector3(0, 1, 0), Vector3(2, 2, 2), "brick")
##   var mesh := k.mesh({"brick": brick_material})

const ALL := 63
const PX := 1          ## box faces: +X, -X, +Y, -Y, +Z, -Z
const NX := 2
const PY := 4
const NY := 8
const PZ := 16
const NZ := 32
const NO_BOTTOM := ALL & ~NY

var xform := Transform3D.IDENTITY   ## applied to every point added (a part's own frame); normals turn with it
var colour := Color.WHITE           ## vertex colour of the faces added (materials that use it multiply by it)
var _faces: Dictionary = {}         ## material key -> Array of [points (PackedVector3Array), normals, uvs]
var _order: Array[String] = []


## A flat convex polygon facing `normal` (outward). Points in either winding; UV1 is the points' position in metres
## on the face's plane (see _uv), or `uvs` when given.
func face(points: PackedVector3Array, normal: Vector3, mat: String, uvs := PackedVector2Array()) -> void:
	if points.size() < 3:
		return
	var p := PackedVector3Array()
	for v in points:
		p.append(xform * v)
	var n := (xform.basis * normal).normalized()
	var g := (p[1] - p[0]).cross(p[2] - p[0])
	var uv := uvs
	if g.dot(n) > 0.0:   # counter-clockwise seen from the front: reverse to Godot's clockwise
		p.reverse()
		if not uv.is_empty():
			uv = uv.duplicate()
			uv.reverse()
	if uv.is_empty():
		uv = PackedVector2Array()
		for v in p:
			uv.append(_uv(v, n))
	var ns := PackedVector3Array()
	ns.resize(p.size())
	ns.fill(n)
	_add(mat, p, ns, uv)


## A quad (four corners, any winding) facing `normal`.
func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, normal: Vector3, mat: String) -> void:
	face(PackedVector3Array([a, b, c, d]), normal, mat)


## A flat rectangle on the ground's plane at height `y`, facing up.
func rect_xz(x0: float, z0: float, x1: float, z1: float, y: float, mat: String) -> void:
	quad(Vector3(x0, y, z0), Vector3(x1, y, z0), Vector3(x1, y, z1), Vector3(x0, y, z1), Vector3.UP, mat)


## A box from its middle and size, turned by `yaw` about Y; `faces` leaves some out (NO_BOTTOM for things that stand
## on the ground: the lightmap then has no room for a face nobody sees).
func box(centre: Vector3, size: Vector3, mat: String, yaw := 0.0, faces := NO_BOTTOM) -> void:
	box_basis(Transform3D(Basis(Vector3.UP, yaw), centre), size, mat, faces)


## A box from two opposite corners (axis-aligned).
func box_from(lo: Vector3, hi: Vector3, mat: String, faces := NO_BOTTOM) -> void:
	box((lo + hi) * 0.5, (hi - lo).abs(), mat, 0.0, faces)


## A box in its own frame `t` (its middle at t.origin).
func box_basis(t: Transform3D, size: Vector3, mat: String, faces := NO_BOTTOM) -> void:
	var h := size * 0.5
	var sides := [
		[PX, Vector3.RIGHT, [Vector3(h.x, -h.y, -h.z), Vector3(h.x, h.y, -h.z), Vector3(h.x, h.y, h.z), Vector3(h.x, -h.y, h.z)]],
		[NX, Vector3.LEFT, [Vector3(-h.x, -h.y, -h.z), Vector3(-h.x, -h.y, h.z), Vector3(-h.x, h.y, h.z), Vector3(-h.x, h.y, -h.z)]],
		[PY, Vector3.UP, [Vector3(-h.x, h.y, -h.z), Vector3(-h.x, h.y, h.z), Vector3(h.x, h.y, h.z), Vector3(h.x, h.y, -h.z)]],
		[NY, Vector3.DOWN, [Vector3(-h.x, -h.y, -h.z), Vector3(h.x, -h.y, -h.z), Vector3(h.x, -h.y, h.z), Vector3(-h.x, -h.y, h.z)]],
		[PZ, Vector3.BACK, [Vector3(-h.x, -h.y, h.z), Vector3(h.x, -h.y, h.z), Vector3(h.x, h.y, h.z), Vector3(-h.x, h.y, h.z)]],
		[NZ, Vector3.FORWARD, [Vector3(-h.x, -h.y, -h.z), Vector3(-h.x, h.y, -h.z), Vector3(h.x, h.y, -h.z), Vector3(h.x, -h.y, -h.z)]],
	]
	for s: Array in sides:
		if faces & int(s[0]) == 0:
			continue
		var pts := PackedVector3Array()
		for v: Vector3 in s[2]:
			pts.append(t * v)
		face(pts, t.basis * Vector3(s[1]), mat)


## A beam (a box) from `a` to `b`, `w` wide and `h` tall (its up stays as close to +Y as the beam allows).
func beam(a: Vector3, b: Vector3, w: float, h: float, mat: String, faces := ALL) -> void:
	var d := b - a
	var len := d.length()
	if len < 0.0001:
		return
	var z := d / len
	var up := Vector3.UP if absf(z.y) < 0.99 else Vector3.BACK
	var x := up.cross(z).normalized()
	var y := z.cross(x)
	box_basis(Transform3D(Basis(x, y, z), (a + b) * 0.5), Vector3(w, h, len), mat, faces)


## A round post or rail from `a` to `b` (radius r0 at a, r1 at b), smooth sides, flat caps when `caps`.
func cylinder(a: Vector3, b: Vector3, r0: float, r1: float, mat: String, seg := 10, caps := true) -> void:
	var d := b - a
	var len := d.length()
	if len < 0.0001:
		return
	var z := d / len
	var up := Vector3.UP if absf(z.y) < 0.99 else Vector3.BACK
	var x := up.cross(z).normalized()
	var y := z.cross(x)
	var slope := (r0 - r1) / len
	for i in seg:
		var a0 := TAU * i / seg
		var a1 := TAU * (i + 1) / seg
		var d0 := x * cos(a0) + y * sin(a0)
		var d1 := x * cos(a1) + y * sin(a1)
		var n0 := (d0 + z * slope).normalized()
		var n1 := (d1 + z * slope).normalized()
		var p := PackedVector3Array([a + d0 * r0, a + d1 * r0, b + d1 * r1, b + d0 * r1])
		var u0 := float(i) / seg * TAU * maxf(r0, r1)
		var u1 := float(i + 1) / seg * TAU * maxf(r0, r1)
		var uv := PackedVector2Array([Vector2(u0, len), Vector2(u1, len), Vector2(u1, 0), Vector2(u0, 0)])
		_smooth_quad(p, PackedVector3Array([n0, n1, n1, n0]), uv, mat)
	if caps:
		for end: Array in [[a, r0, -z], [b, r1, z]]:
			var c: Vector3 = end[0]
			var r: float = end[1]
			if r <= 0.0005:
				continue
			var ring := PackedVector3Array()
			for i in seg:
				var an := TAU * i / seg
				ring.append(c + (x * cos(an) + y * sin(an)) * r)
			face(ring, Vector3(end[2]), mat)


## A cone (a cylinder to a point).
func cone(base: Vector3, tip: Vector3, r: float, mat: String, seg := 10) -> void:
	cylinder(base, tip, r, 0.0, mat, seg, true)


## A ball or a blob: an icosphere of `r` at `c`, `detail` times subdivided, scaled by `squash`, each vertex pushed in
## or out by up to `jitter` (a fraction of r) with `rng` (a tree's crown); smooth normals.
func sphere(c: Vector3, r: float, mat: String, detail := 1, squash := Vector3.ONE, jitter := 0.0,
		rng: RandomNumberGenerator = null) -> void:
	var t := (1.0 + sqrt(5.0)) / 2.0
	var verts: Array[Vector3] = [Vector3(-1, t, 0), Vector3(1, t, 0), Vector3(-1, -t, 0), Vector3(1, -t, 0),
		Vector3(0, -1, t), Vector3(0, 1, t), Vector3(0, -1, -t), Vector3(0, 1, -t),
		Vector3(t, 0, -1), Vector3(t, 0, 1), Vector3(-t, 0, -1), Vector3(-t, 0, 1)]
	for i in verts.size():
		verts[i] = verts[i].normalized()
	var tris: Array = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2],
		[10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11],
		[6, 2, 10], [8, 6, 7], [9, 8, 1]]
	for _d in detail:
		var mids := {}
		var next: Array = []
		for tr: Array in tris:
			var m: Array[int] = []
			for e in 3:
				var i0: int = tr[e]
				var i1: int = tr[(e + 1) % 3]
				var key := Vector2i(mini(i0, i1), maxi(i0, i1))
				if not mids.has(key):
					mids[key] = verts.size()
					verts.append(((verts[i0] + verts[i1]) * 0.5).normalized())
				m.append(mids[key])
			next.append([tr[0], m[0], m[2]])
			next.append([tr[1], m[1], m[0]])
			next.append([tr[2], m[2], m[1]])
			next.append([m[0], m[1], m[2]])
		tris = next
	var pos: Array[Vector3] = []
	for v in verts:
		var k := 1.0 + (rng.randf_range(-jitter, jitter) if rng != null and jitter > 0.0 else 0.0)
		pos.append(c + v * squash * r * k)
	var nrm: Array[Vector3] = []
	nrm.resize(pos.size())
	nrm.fill(Vector3.ZERO)
	for tr: Array in tris:
		var g := (pos[tr[1]] - pos[tr[0]]).cross(pos[tr[2]] - pos[tr[0]])
		for i: int in tr:
			nrm[i] += g
	for tr: Array in tris:
		var p := PackedVector3Array([pos[tr[0]], pos[tr[1]], pos[tr[2]]])
		var n := PackedVector3Array([nrm[tr[0]].normalized(), nrm[tr[1]].normalized(), nrm[tr[2]].normalized()])
		var uv := PackedVector2Array()
		for v in p:
			uv.append(Vector2(v.x + v.z * 0.5, -v.y))
		_smooth_tri(p, n, uv, mat)


## A flat ring segment on the plane y (a painted arc: the centre circle, a penalty arc), from angle a0 to a1
## (radians, 0 = +X, toward +Z), facing up.
func ring(c: Vector3, r_in: float, r_out: float, a0: float, a1: float, mat: String, seg := 48) -> void:
	for i in seg:
		var t0 := lerpf(a0, a1, float(i) / seg)
		var t1 := lerpf(a0, a1, float(i + 1) / seg)
		var d0 := Vector3(cos(t0), 0, sin(t0))
		var d1 := Vector3(cos(t1), 0, sin(t1))
		quad(c + d0 * r_in, c + d0 * r_out, c + d1 * r_out, c + d1 * r_in, Vector3.UP, mat)


## A flat disc on the plane y (a painted spot).
func disc(c: Vector3, r: float, mat: String, seg := 16) -> void:
	var p := PackedVector3Array()
	for i in seg:
		var an := TAU * i / seg
		p.append(c + Vector3(cos(an), 0, sin(an)) * r)
	face(p, Vector3.UP, mat)


## A triangle with a normal, a UV and a colour per corner (terrain: its shading varies across it), in the caller's
## frame (xform applies); the winding follows the normals.
func shaded_tri(p: PackedVector3Array, n: PackedVector3Array, uv: PackedVector2Array, c: PackedColorArray, mat: String) -> void:
	var wp := PackedVector3Array()
	var wn := PackedVector3Array()
	for i in 3:
		wp.append(xform * p[i])
		wn.append((xform.basis * n[i]).normalized())
	var g := (wp[1] - wp[0]).cross(wp[2] - wp[0])
	if g.dot(wn[0] + wn[1] + wn[2]) > 0.0:
		_add(mat, PackedVector3Array([wp[0], wp[2], wp[1]]), PackedVector3Array([wn[0], wn[2], wn[1]]),
			PackedVector2Array([uv[0], uv[2], uv[1]]), PackedColorArray([c[0], c[2], c[1]]))
	else:
		_add(mat, wp, wn, uv, c)


## Ground over x0..x1, z0..z1 in squares of `step` metres, facing up: its height from `height` (Callable(x, z) ->
## float), its colour from `tint` (Callable(x, z) -> Color; materials that use vertex colour multiply by it), smooth
## normals, UV1 in metres. `skip` (Callable(x, z) -> bool) leaves out the squares whose middle it answers true for.
func terrain(x0: float, z0: float, x1: float, z1: float, step: float, height: Callable, tint: Callable, mat: String,
		skip := Callable()) -> void:
	var nx := maxi(1, int(ceil((x1 - x0) / step)))
	var nz := maxi(1, int(ceil((z1 - z0) / step)))
	var dx := (x1 - x0) / nx
	var dz := (z1 - z0) / nz
	var pts: Array[Vector3] = []
	var nrm: Array[Vector3] = []
	var col: Array[Color] = []
	for j in nz + 1:
		for i in nx + 1:
			var x := x0 + dx * i
			var z := z0 + dz * j
			var y: float = height.call(x, z)
			pts.append(Vector3(x, y, z))
			var e := 0.5
			var gx: float = (float(height.call(x + e, z)) - float(height.call(x - e, z))) / (2.0 * e)
			var gz: float = (float(height.call(x, z + e)) - float(height.call(x, z - e))) / (2.0 * e)
			nrm.append(Vector3(-gx, 1.0, -gz).normalized())
			col.append(tint.call(x, z))
	for j in nz:
		for i in nx:
			if skip.is_valid() and bool(skip.call(x0 + dx * (i + 0.5), z0 + dz * (j + 0.5))):
				continue
			var a := j * (nx + 1) + i
			var b := a + 1
			var c := a + nx + 1
			var d := c + 1
			for tri: Array in [[a, b, d], [a, d, c]]:
				var tp := PackedVector3Array()
				var tn := PackedVector3Array()
				var tu := PackedVector2Array()
				var tc := PackedColorArray()
				for idx: int in tri:
					tp.append(pts[idx])
					tn.append(nrm[idx])
					tu.append(Vector2(pts[idx].x, pts[idx].z))
					tc.append(col[idx])
				shaded_tri(tp, tn, tu, tc, mat)


## Whether anything was added.
func is_empty() -> bool:
	return _faces.is_empty()


## The part as one mesh: a surface per material key (`mats` maps keys to materials; a missing key gets a plain grey
## material named after it), with normals, tangents and UV1 in metres; null when nothing was added.
func mesh(mats: Dictionary) -> ArrayMesh:
	if _faces.is_empty():
		return null
	var am := ArrayMesh.new()
	for key in _order:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for f: Array in _faces[key]:
			var p: PackedVector3Array = f[0]
			var n: PackedVector3Array = f[1]
			var uv: PackedVector2Array = f[2]
			var col: Variant = f[3]   # a Color for the face, or a PackedColorArray (a colour per corner)
			var per_corner := col is PackedColorArray
			for i in range(1, p.size() - 1):
				for j: int in [0, i, i + 1]:
					st.set_color((col as PackedColorArray)[j] if per_corner else col)
					st.set_normal(n[j])
					st.set_uv(uv[j])
					st.add_vertex(p[j])
		st.index()
		st.generate_tangents()
		var m: Material = mats.get(key)
		if m == null:
			var s := StandardMaterial3D.new()
			s.resource_name = key
			s.albedo_color = Color(0.7, 0.7, 0.7)
			m = s
		st.set_material(m)
		st.commit(am)
		am.surface_set_name(am.get_surface_count() - 1, key)
	return am


func _add(mat: String, p: PackedVector3Array, n: PackedVector3Array, uv: PackedVector2Array,
		corner_colours := PackedColorArray()) -> void:
	if not _faces.has(mat):
		_faces[mat] = []
		_order.append(mat)
	(_faces[mat] as Array).append([p, n, uv, corner_colours if corner_colours.size() == p.size() else colour])


## A quad with a normal per corner (round sides), as two triangles; in the caller's frame (xform applies).
func _smooth_quad(p: PackedVector3Array, n: PackedVector3Array, uv: PackedVector2Array, mat: String) -> void:
	_smooth_tri(PackedVector3Array([p[0], p[1], p[2]]), PackedVector3Array([n[0], n[1], n[2]]),
		PackedVector2Array([uv[0], uv[1], uv[2]]), mat)
	_smooth_tri(PackedVector3Array([p[0], p[2], p[3]]), PackedVector3Array([n[0], n[2], n[3]]),
		PackedVector2Array([uv[0], uv[2], uv[3]]), mat)


func _smooth_tri(p: PackedVector3Array, n: PackedVector3Array, uv: PackedVector2Array, mat: String) -> void:
	var wp := PackedVector3Array()
	var wn := PackedVector3Array()
	for i in 3:
		wp.append(xform * p[i])
		wn.append((xform.basis * n[i]).normalized())
	var g := (wp[1] - wp[0]).cross(wp[2] - wp[0])
	var avg := wn[0] + wn[1] + wn[2]
	var u := uv
	if g.dot(avg) > 0.0:
		wp = PackedVector3Array([wp[0], wp[2], wp[1]])
		wn = PackedVector3Array([wn[0], wn[2], wn[1]])
		u = PackedVector2Array([uv[0], uv[2], uv[1]])
	_add(mat, wp, wn, u)


## UV1 in metres for a point on a face with normal n: floors and roofs take x and z, walls their horizontal run and
## the height (v grows downward, so textures stand upright).
static func _uv(p: Vector3, n: Vector3) -> Vector2:
	if absf(n.y) > 0.7:
		return Vector2(p.x, p.z)
	var t := Vector3(n.z, 0.0, -n.x).normalized()
	return Vector2(p.dot(t), -p.y)
