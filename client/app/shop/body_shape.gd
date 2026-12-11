class_name BodyShape
extends RefCounted
## A character's body as made, read once from its own skinned mesh in its rest pose (the model's frame: metres, feet at
## y = 0, facing +Z): which bone carries each part, the face's box, each foot, each hand ball and the outline of the body
## at a height. Things worn on the body are fitted to it (spec/docs/packs.md "Sport gear"): a shirt made from the
## body's own surface, shoes on the feet, gloves on the hands, a scarf and a headband round the body. One shape per
## cast model, shared by everyone drawn with it. Sides: +1 is +X (the character's left: kneeR, armS, armE), -1 is -X.

enum { TORSO, LEG_P, LEG_N, UPPER_P, UPPER_N, LOWER_P, LOWER_N, OTHER }
const GROUP := {
	"root": TORSO, "pelvis": TORSO, "body": TORSO, "hipR": LEG_P, "kneeR": LEG_P, "hipL": LEG_N, "kneeL": LEG_N,
	"armS": UPPER_P, "cardS": UPPER_N, "armE": LOWER_P, "hand": LOWER_P, "cardE": LOWER_N, "cards": LOWER_N,
}
## The bone each side's foot and hand ball move with.
const LEG_BONE := {1: "kneeR", -1: "kneeL"}
const LOWER_BONE := {1: "armE", -1: "cardE"}

## Each skinned mesh: {path (from the model), skin, to_model (its frame in the model's), pos, nrm (model frame,
## smoothed where positions meet), bones, weights, per (weights a vertex), group (PackedByteArray), tris, torso_tris}
var parts: Array = []
var lo := 0.3          ## the bottom of the torso
var top := 1.5         ## the top of the body
var crown := 1.5       ## the top of the body proper: the highest point where it is at least 0.15 m deep (antennas,
                       ## a headphone band and the like stand above it)
var face := AABB()     ## the face's box (none: size zero)
var upper := {}        ## side -> AABB of the upper arm
var lower := {}        ## side -> AABB of the forearm and hand
var hand := {}         ## side -> AABB of the hand ball
var foot := {}         ## side -> AABB of the foot
var shirt_cache := {}  ## what ShirtArt made for this body
var wrap_cache := {}   ## the rings Wear wrapped round this body: "slot|item" → {mesh node's path: its mesh}
var _sections := {}
var _bins := []        ## the torso's triangles by height (_bin_torso)

const BIN := 100.0     ## bins a metre

static var _cache := {}


## The shape of a character's body (null when it has no skinned body to read).
static func of(c: OfficeCharacter) -> BodyShape:
	if c == null or c.model == null or c.skeleton == null:
		return null
	var key := c.pack_dir + "|" + String(c.def.get("model", ""))
	if _cache.has(key):
		return _cache[key]
	var s := BodyShape.new()
	if not s._read(c):
		s = null
	_cache[key] = s
	return s


func has_face() -> bool:
	return face.size != Vector3.ZERO


## The body's outline at height y (torso only): {w: the half-width, front, back (z), mid (z), pts: (x, z) points}.
func section(y: float) -> Dictionary:
	var key := roundi(y * 1000.0)
	if _sections.has(key):
		return _sections[key]
	if _bins.is_empty():
		_bin_torso()
	var pts := PackedVector2Array()
	var b := floori(y * BIN)
	for pi in parts.size():
		var rows: Array = _bins[pi]
		if b < 0 or b >= rows.size():
			continue
		var pos: PackedVector3Array = (parts[pi] as Dictionary)["pos"]
		var t: PackedInt32Array = (parts[pi] as Dictionary)["torso_tris"]
		for i: int in rows[b]:
			var tri := [pos[t[i]], pos[t[i + 1]], pos[t[i + 2]]]
			for j in 3:
				var p: Vector3 = tri[j]
				var q: Vector3 = tri[(j + 1) % 3]
				if (p.y - y) * (q.y - y) < 0.0:
					var k := (y - p.y) / (q.y - p.y)
					pts.append(Vector2(lerpf(p.x, q.x, k), lerpf(p.z, q.z, k)))
	var out := {"w": 0.0, "front": 0.0, "back": 0.0, "mid": 0.0, "pts": pts}
	if not pts.is_empty():
		var w := 0.0
		var f := -INF
		var bk := INF
		for q in pts:
			w = maxf(w, absf(q.x))
			f = maxf(f, q.y)
			bk = minf(bk, q.y)
		out = {"w": w, "front": f, "back": bk, "mid": (f + bk) * 0.5, "pts": pts}
	_sections[key] = out
	return out


## The torso's triangles by height, in bins of 1 / BIN metres: for each part, bin → the first index of each of its
## triangles that reaches into the bin, so an outline looks only at the triangles at its height.
func _bin_torso() -> void:
	var count := maxi(floori(top * BIN) + 2, 1)
	_bins = []
	for pi in parts.size():
		var pos: PackedVector3Array = (parts[pi] as Dictionary)["pos"]
		var t: PackedInt32Array = (parts[pi] as Dictionary)["torso_tris"]
		var rows := []
		rows.resize(count)
		for b in count:
			rows[b] = []
		for i in range(0, t.size(), 3):
			var ya := pos[t[i]].y
			var yb := pos[t[i + 1]].y
			var yc := pos[t[i + 2]].y
			var b0 := clampi(floori(minf(ya, minf(yb, yc)) * BIN), 0, count - 1)
			var b1 := clampi(floori(maxf(ya, maxf(yb, yc)) * BIN), 0, count - 1)
			for b in range(b0, b1 + 1):
				(rows[b] as Array).append(i)
		_bins.append(rows)


## A ring that goes round the body at height y: {w, d} the half-width and half-depth of an ellipse round every point
## of the outline (centred at x 0, z mid), plus `gap` metres; {} when the body is not there.
func ring(y: float, gap: float) -> Dictionary:
	var s := section(y)
	var pts: PackedVector2Array = s["pts"]
	if pts.is_empty():
		return {}
	var w := maxf(float(s["w"]), 0.05)
	var d := maxf((float(s["front"]) - float(s["back"])) * 0.5, 0.05)
	var mid := float(s["mid"])
	var k := 1.0
	for q in pts:
		k = maxf(k, Vector2(q.x / w, (q.y - mid) / d).length())
	return {"w": w * k + gap, "d": d * k + gap, "mid": mid}


## The outline at height y as a band stretched round the body goes (the convex hull of the torso's outline): its
## distance from (0, mid) at `n` angles, angle i being TAU * i / n from +X towards +Z (0 where a ray meets none).
## Empty without an outline.
func hull_radii(y: float, mid: float, n: int) -> PackedFloat32Array:
	var pts: PackedVector2Array = section(y)["pts"]
	if pts.size() < 3:
		return PackedFloat32Array()
	var rel := PackedVector2Array()
	rel.resize(pts.size())
	for i in pts.size():
		rel[i] = Vector2(pts[i].x, pts[i].y - mid)
	var hull := Geometry2D.convex_hull(rel)   # closed: the first point again at the end
	var out := PackedFloat32Array()
	out.resize(n)
	# each edge gives the angles between its ends: where a ray from the centre at that angle meets it
	for j in hull.size() - 1:
		var p := hull[j]
		var e := hull[j + 1] - p
		var a0 := atan2(p.y, p.x)
		var da := wrapf(atan2(hull[j + 1].y, hull[j + 1].x) - a0, -PI, PI)
		if da < 0.0:
			a0 += da
			da = -da
		for i in range(ceili(a0 / TAU * n - 1e-6), floori((a0 + da) / TAU * n + 1e-6) + 1):
			var dir := Vector2.from_angle(TAU * float(i) / float(n))
			var den := dir.cross(e)
			if absf(den) > 1e-9:
				var k := posmod(i, n)
				out[k] = maxf(out[k], p.cross(e) / den)
	return out


func _read(c: OfficeCharacter) -> bool:
	var skel := c.skeleton
	var to_model := Wear._chain(skel, c.model)
	for n: Node in c.model.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		if mi == c.face_mesh or mi.skin == null or mi.mesh == null:
			continue
		var part := _read_mesh(c, mi, skel, to_model)
		if not part.is_empty():
			parts.append(part)
	if parts.is_empty():
		return false
	_measure(c, skel, to_model)
	return true


func _read_mesh(c: OfficeCharacter, mi: MeshInstance3D, skel: Skeleton3D, to_model: Transform3D) -> Dictionary:
	var skin := mi.skin
	var groups := PackedByteArray()
	var first := -1
	for i in skin.get_bind_count():
		var b := skin.get_bind_bone(i)
		if b < 0:
			b = skel.find_bone(skin.get_bind_name(i))
		groups.append(int(GROUP.get(skel.get_bone_name(b), OTHER)) if b >= 0 else OTHER)
		if first < 0 and b >= 0:
			first = i
	if first < 0:
		return {}
	# the mesh's own frame in the model's, at rest: each bind takes the mesh to the same place, so the first does
	var fb := skin.get_bind_bone(first)
	if fb < 0:
		fb = skel.find_bone(skin.get_bind_name(first))
	var m := to_model * skel.get_bone_global_rest(fb) * skin.get_bind_pose(first)
	var nb := m.basis.inverse().transposed()
	var pos := PackedVector3Array()
	var nrm := PackedVector3Array()
	var bones := PackedInt32Array()
	var wts := PackedFloat32Array()
	var grp := PackedByteArray()
	var tris := PackedInt32Array()
	var per := 4
	for s in mi.mesh.get_surface_count():
		var a := mi.mesh.surface_get_arrays(s)
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		if v.is_empty() or a[Mesh.ARRAY_BONES] == null or a[Mesh.ARRAY_WEIGHTS] == null:
			continue
		var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL] if a[Mesh.ARRAY_NORMAL] != null else PackedVector3Array()
		var bo: PackedInt32Array = a[Mesh.ARRAY_BONES]
		var we: PackedFloat32Array = a[Mesh.ARRAY_WEIGHTS]
		per = bo.size() / v.size()
		var base := pos.size()
		for i in v.size():
			pos.append(m * v[i])
			nrm.append((nb * n[i]).normalized() if i < n.size() else Vector3.UP)
			var best := 0
			for j in range(1, per):
				if we[i * per + j] > we[i * per + best]:
					best = j
			var bind := bo[i * per + best]
			grp.append(groups[bind] if bind < groups.size() else OTHER)
		bones.append_array(bo)
		wts.append_array(we)
		var idx: Variant = a[Mesh.ARRAY_INDEX]
		if idx == null or (idx as PackedInt32Array).is_empty():
			for i in v.size():
				tris.append(base + i)
		else:
			for i: int in (idx as PackedInt32Array):
				tris.append(base + i)
	if pos.is_empty():
		return {}
	# one normal where positions meet (hard edges split them), so a shell pushed out along them has no cracks
	var sum := {}
	for i in pos.size():
		var k := Vector3i(roundi(pos[i].x * 2000.0), roundi(pos[i].y * 2000.0), roundi(pos[i].z * 2000.0))
		sum[k] = (sum.get(k, Vector3.ZERO) as Vector3) + nrm[i]
	for i in pos.size():
		var k := Vector3i(roundi(pos[i].x * 2000.0), roundi(pos[i].y * 2000.0), roundi(pos[i].z * 2000.0))
		var s: Vector3 = sum[k]
		if s.length_squared() > 1e-12:
			nrm[i] = s.normalized()
	var torso := PackedInt32Array()
	for i in range(0, tris.size(), 3):
		if grp[tris[i]] == TORSO and grp[tris[i + 1]] == TORSO and grp[tris[i + 2]] == TORSO:
			torso.append(tris[i])
			torso.append(tris[i + 1])
			torso.append(tris[i + 2])
	return {"path": c.model.get_path_to(mi), "skin": skin, "to_model": m, "pos": pos, "nrm": nrm, "bones": bones,
		"weights": wts, "per": per, "group": grp, "tris": tris, "torso_tris": torso}


func _measure(c: OfficeCharacter, skel: Skeleton3D, to_model: Transform3D) -> void:
	lo = INF
	top = -INF
	var boxes := {}
	for p: Dictionary in parts:
		var pos: PackedVector3Array = p["pos"]
		var grp: PackedByteArray = p["group"]
		for i in pos.size():
			var g := grp[i]
			var q := pos[i]
			top = maxf(top, q.y)
			if g == TORSO:
				lo = minf(lo, q.y)
			boxes[g] = (boxes[g] as AABB).expand(q) if boxes.has(g) else AABB(q, Vector3.ZERO)
	if lo == INF:
		lo = 0.3
	# the crown: rows of 1 cm, each with the torso's depth there
	var rows := {}
	for p: Dictionary in parts:
		var pos: PackedVector3Array = p["pos"]
		var grp: PackedByteArray = p["group"]
		for i in pos.size():
			if grp[i] != TORSO:
				continue
			var k := floori(pos[i].y * 100.0)
			var r: Vector2 = rows.get(k, Vector2(INF, -INF))
			rows[k] = Vector2(minf(r.x, pos[i].z), maxf(r.y, pos[i].z))
	crown = lo
	for k: int in rows:
		var r: Vector2 = rows[k]
		if r.y - r.x >= 0.15:
			crown = maxf(crown, (k + 1) / 100.0)
	crown = minf(crown, top)
	for side: int in [1, -1]:
		upper[side] = boxes.get(UPPER_P if side > 0 else UPPER_N, AABB())
		lower[side] = boxes.get(LOWER_P if side > 0 else LOWER_N, AABB())
		hand[side] = _hand_box(side)
		foot[side] = _foot_box(side)
	# the face: a mesh on a bone (as made: the bone's rest, not the pose it is in now)
	var fm := c.face_mesh
	if fm != null and fm.mesh != null:
		var t := Wear._chain(fm, c.model)
		var att := fm.get_parent() as BoneAttachment3D
		if att != null and skel.find_bone(att.bone_name) >= 0:
			t = to_model * skel.get_bone_global_rest(skel.find_bone(att.bone_name)) * fm.transform
		face = t * fm.mesh.get_aabb()


## The hand ball at the end of a forearm: its far 0.17 m.
func _hand_box(side: int) -> AABB:
	var g := LOWER_P if side > 0 else LOWER_N
	var far := 0.0
	for p: Dictionary in parts:
		var pos: PackedVector3Array = p["pos"]
		var grp: PackedByteArray = p["group"]
		for i in pos.size():
			if grp[i] == g:
				far = maxf(far, pos[i].x * side)
	var box := AABB()
	var any := false
	for p: Dictionary in parts:
		var pos: PackedVector3Array = p["pos"]
		var grp: PackedByteArray = p["group"]
		for i in pos.size():
			if grp[i] == g and pos[i].x * side > far - 0.17:
				box = box.expand(pos[i]) if any else AABB(pos[i], Vector3.ZERO)
				any = true
	return box


## A foot: the part of the leg below 0.15 m.
func _foot_box(side: int) -> AABB:
	var g := LEG_P if side > 0 else LEG_N
	var box := AABB()
	var any := false
	for p: Dictionary in parts:
		var pos: PackedVector3Array = p["pos"]
		var grp: PackedByteArray = p["group"]
		for i in pos.size():
			if grp[i] == g and pos[i].y < 0.15:
				box = box.expand(pos[i]) if any else AABB(pos[i], Vector3.ZERO)
				any = true
	return box
