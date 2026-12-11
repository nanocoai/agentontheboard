extends Node
## Checks that the padel club's camera sees each stroke meet the ball, and that no player's racket goes through their
## own body as the club plays (docs/character-kit.md, the athletes' strokes). Every point of the club's demo match is
## replayed as the club draws it (its own step and its players', 60 steps a second, a step landing on each hit), with
## the club's match camera placed for each of three framings first (it stays put while it shows the match): a
## computer's window (1600 x 900), a notched phone held upright (390 x 844) and held sideways (844 x 390), each with its
## safe area. At each hit, from each of the three: the ball (its side toward the camera) and the middle of the racket
## head are not behind the hitter's own body, and at most half of the racket's rim is (RIM_HIDDEN_MAX); the body is its
## mesh as posed then (each part's triangles rigid on the bone that moves them: the robot's parts are rigid). At each
## step, for every player: their racket (its rim, lines across its face, its throat and its grip) crosses none of their
## own parts (what they wear on a bone too: a visor's brim, a sweatband), their racket hand's forearm (its grip's mitt)
## only with its rim and face. The demo's players fade from clip to clip as the club fades them, so this covers the
## cross-fades too.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_contacts.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
## [what, the window (the HUD's 2D units), the phone layout, sideways, the safe area: left, top, right, bottom], as
## test_layout has them
const FRAMINGS := [
	["a computer's window", Vector2i(1600, 900), false, true, Vector4.ZERO],
	["a notched phone held upright", Vector2i(390, 844), true, false, Vector4(0, 47, 0, 34)],
	["a notched phone held sideways", Vector2i(844, 390), true, true, Vector4(47, 0, 47, 21)],
]
## The racket made by code (PadelRacket: the grip's end at the origin, the head up +Y, the face toward +Z): the head's
## middle, the rim's half width and half length around it (the rim's outside), where the grip ends.
const HEAD := Vector3(0, 0.30, 0)
const RIM := Vector2(0.1325, 0.154)
const GRIP_END := 0.12
const RIM_N := 24
## The rim's share hidden behind the hitter, at most, at any framing (the racket head beside the body: part of its rim
## may pass behind an arm or the body, the ball and the head's middle never)
const RIM_HIDDEN_MAX := 0.5

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	await _contacts()
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	print("test_padel_contacts: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## The club on its demo feed with its HUD, as the app shows it (test_padel_match_hud's _world); the match camera placed
## for each framing; then the replay.
func _contacts() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the padel demo feed loads")
	var w := WorldTheme.instantiate(Feed.office())
	_check(w is PadelWorld, "its world is the padel club")
	if not (w is PadelWorld):
		if w != null:
			w.free()
		return
	var world := w as PadelWorld
	var vp := SubViewport.new()
	vp.size = Vector2i(1600, 900)
	add_child(vp)
	var ready := [false]
	world.crowd_ready.connect(func() -> void: ready[0] = true)
	vp.add_child(world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the club loads with its people")
	if not ready[0]:
		vp.queue_free()
		return
	var hud := WorldTheme.hud(Feed.office())
	hud.office = world
	vp.add_child(hud)
	if PadelOffice.plays_in(world):   # the court's sign (main.gd)
		var po := PadelOffice.new()
		po.name = "PadelOffice"
		po.setup(world, hud)
		hud.root.add_child(po)
		hud.root.move_child(po, 0)
	var rig := world.camera_rig
	rig._intro = 0.0    # no fly-in
	rig._hold = true    # no sway
	var mv: ClubMatch = world.club.match_view
	_check(await _until(func() -> bool: return mv.tl != null and mv._players.size() == 4, 30.0),
		"the match court has its match and its four players")
	if mv.tl == null or mv._players.size() != 4:
		vp.queue_free()
		return
	var cams: Array[Vector3] = []
	for fr: Array in FRAMINGS:
		Layout.insets = fr[4] as Vector4
		vp.size = fr[1] as Vector2i
		Layout.force(bool(fr[2]), bool(fr[3]))
		world.club._view_match(true)
		for i in 40:
			await get_tree().process_frame
			rig._place(0.0)
		cams.append(rig.camera.global_position)
		world.club._view_match(false)
		for i in 4:
			await get_tree().process_frame
	_check(cams[0].distance_to(cams[1]) > 0.5 and cams[0].distance_to(cams[2]) > 0.5,
		"each framing places the match camera its own way (%s)" % str(cams))
	var parts := {}   # player id -> their parts
	var built := PackedStringArray()
	for id: String in mv._players:
		var d: Dictionary = mv._players[id]
		var c: OfficeCharacter = d["char"]
		var rk: Node3D = d.get("racket")
		if c == null or rk == null:
			continue
		parts[id] = _parts(c, rk)
		built.append("%s %d" % [id, (parts[id] as Array).size()])
	_check(parts.size() == 4 and (parts.values() as Array).all(func(p: Array) -> bool: return p.size() >= 8),
		"each player's own body, as parts rigid on their bones (%s)" % ", ".join(built))
	await _replay(mv, parts, cams)
	vp.queue_free()
	await get_tree().process_frame


## A character's own body as rigid parts, each on a bone of its skeleton: a skinned mesh's triangles on the bone that
## moves their first corner most (in that bone's space: its bind), a mesh hung on a bone (a BoneAttachment3D: the face,
## the antenna) on that bone. None of `skip` (the racket) and none hidden. [{name, bone, off (the part's space in the
## bone's), tm (TriangleMesh), mid, r (a sphere around it, in its space)}]
static func _parts(c: OfficeCharacter, skip: Node) -> Array[Dictionary]:
	var sk := c.skeleton
	var faces := {}   # name -> [bone, off, PackedVector3Array]
	for n: Node in c.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		if mi.mesh == null or not mi.is_visible_in_tree() or skip == mi or skip.is_ancestor_of(mi):
			continue
		if mi.skin != null:
			var skin := mi.skin
			# a skinned mesh is drawn in the skeleton's space (imported at the skeleton's own place)
			if not (sk.global_transform.affine_inverse() * mi.global_transform).is_equal_approx(Transform3D.IDENTITY):
				continue
			var bone_of: Array[int] = []
			for j in skin.get_bind_count():
				var b := skin.get_bind_bone(j)
				bone_of.append(b if b >= 0 else sk.find_bone(skin.get_bind_name(j)))
			for s in mi.mesh.get_surface_count():
				var arr := mi.mesh.surface_get_arrays(s)
				var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
				var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
				var bones: PackedInt32Array = arr[Mesh.ARRAY_BONES]
				var weights: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
				if verts.is_empty() or bones.is_empty():
					continue
				var per := bones.size() / verts.size()
				var n_tri := (idx.size() if not idx.is_empty() else verts.size()) / 3
				for t in n_tri:
					var corner := [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]] if not idx.is_empty() else [t * 3, t * 3 + 1, t * 3 + 2]
					var v0 := int(corner[0])
					var best := 0
					for k in per:
						if weights[v0 * per + k] > weights[v0 * per + best]:
							best = k
					var j := bones[v0 * per + best]
					var bone := bone_of[j]
					var key := sk.get_bone_name(bone)
					if not faces.has(key):
						faces[key] = [bone, Transform3D.IDENTITY, PackedVector3Array()]
					var bind := skin.get_bind_pose(j)
					var list: PackedVector3Array = faces[key][2]
					for v: int in corner:
						list.append(bind * verts[v])
					faces[key][2] = list
		else:
			var at := mi.get_parent()
			while at != null and at != sk and not (at is BoneAttachment3D):
				at = at.get_parent()
			if not (at is BoneAttachment3D):
				continue
			var ba := at as BoneAttachment3D
			var bone := sk.find_bone(ba.bone_name)
			# its place on the bone: from the attachment down. The attachment is the bone as the skeleton last drew it,
			# with the breath and the head turn on the body bone (LifeModifier: applied in the skeleton's update, taken
			# off after it); the bone's pose read outside that update (get_bone_global_pose) is the clip's alone
			var off := ba.global_transform.affine_inverse() * mi.global_transform
			faces[String(mi.name)] = [bone, off, mi.mesh.get_faces()]
	var out: Array[Dictionary] = []
	for key: String in faces:
		var list: PackedVector3Array = faces[key][2]
		if list.is_empty():
			continue
		var tm := TriangleMesh.new()
		tm.create_from_faces(list)
		var box := AABB(list[0], Vector3.ZERO)
		for p in list:
			box = box.expand(p)
		out.append({"name": key, "bone": int(faces[key][0]), "off": faces[key][1], "tm": tm,
			"mid": box.get_center(), "r": box.size.length() * 0.5})
	return out


## Where each part is now (its space to the world's), as the skeleton is posed: [Transform3D] in `parts`' order.
static func _posed(sk: Skeleton3D, parts: Array) -> Array[Transform3D]:
	var out: Array[Transform3D] = []
	for p: Dictionary in parts:
		out.append(sk.global_transform * sk.get_bone_global_pose(int(p["bone"])) * (p["off"] as Transform3D))
	return out


## The first of `parts` (posed at `at`) the straight line from `from` to `to` (the world's) crosses, or "".
static func _crossed(parts: Array, at: Array[Transform3D], from: Vector3, to: Vector3, skip := []) -> String:
	for i in parts.size():
		var p: Dictionary = parts[i]
		if skip.has(int(p["bone"])):
			continue
		var inv := at[i].affine_inverse()
		if not (p["tm"] as TriangleMesh).intersect_segment(inv * from, inv * to).is_empty():
			return String(p["name"])
	return ""


## The racket's lines (the racket's own space): its rim's sides, lines across its face, the throat, the grip.
## [[from, to, kind]]
static func _racket_lines() -> Array:
	var rim: Array[Vector3] = []
	for k in RIM_N:
		var th := TAU * k / RIM_N
		rim.append(HEAD + Vector3(RIM.x * sin(th), RIM.y * cos(th), 0))
	var out := []
	for k in RIM_N:
		out.append([rim[k], rim[(k + 1) % RIM_N], "rim"])
	for k in range(0, RIM_N / 2, 2):
		out.append([rim[k], rim[k + RIM_N / 2], "face"])
	out.append([Vector3(0, GRIP_END, 0), rim[RIM_N / 2], "throat"])
	out.append([Vector3.ZERO, Vector3(0, GRIP_END, 0), "grip"])
	return out


## The racket's place now (its space to the world's), as the skeleton is posed: hung on its hand's bone (the club's
## _hold), else where it is.
static func _racket_at(c: OfficeCharacter, rk: Node3D) -> Transform3D:
	var ba := rk.get_parent() as BoneAttachment3D
	if ba == null:
		return rk.global_transform
	var sk := c.skeleton
	return sk.global_transform * sk.get_bone_global_pose(sk.find_bone(ba.bone_name)) * rk.transform


## The demo match's points replayed as drawn (test_padel_world's _drawn_meets, every point): at each hit, the ball and
## the racket head seen from each framing's camera; at each step, every racket clear of its own player.
func _replay(mv: ClubMatch, parts: Dictionary, cams: Array[Vector3]) -> void:
	var points: Array[int] = []
	for i in mv.tl.moments.size():
		if String(mv.tl.moments[i].get("kind", "")) == "point" and mv._rally(i).ok:
			points.append(i)
	const STEP := 1.0 / 60.0
	mv.set_process(false)
	var chars: Array[OfficeCharacter] = []
	for id: String in mv._players:
		var c: OfficeCharacter = mv._players[id]["char"]
		if c != null:
			c.set_process(false)
			chars.append(c)
	# everyone on their place for the first point already, facing the net, their clips from their start: the replay's
	# first point is the same on every run (from where the live club left them, which depends on how long it ran, their
	# walk there moved it by a few cm)
	var first: PadelRally = mv._rally(points[0]) if not points.is_empty() else null
	for id: String in mv._players:
		var d: Dictionary = mv._players[id]
		var at: Variant = first.player_at(id, 0.0) if first != null else null
		if not (at is Vector3):
			continue
		d["pos"] = mv.centre + (at as Vector3)
		d["yaw"] = PI if String(d["side"]) == "home" else 0.0
		var rig: Node3D = d["rig"]
		rig.position = d["pos"]
		rig.rotation.y = d["yaw"]
		var c: OfficeCharacter = d["char"]
		if c != null:
			c.stop_act()
			c.play(Athletes.padel_stance(c))   # the line-up then turns them to idle, that clip from its start
			d["base"] = c.move
	mv.mode = "replay"
	mv._replay_list = points
	mv._replay_k = 0
	mv._replay_dt = -ClubMatch.REPLAY_GAP   # as the club starts its replays: the line-up first, no ball
	mv._prev_i = -1
	var lines := _racket_lines()
	var hits := 0
	var acts := {}            # stroke -> hits
	var hidden: Array = []    # per framing: ["what is hidden at which hit"]
	var rim_worst: Array[float] = []
	var rim_at: Array[String] = []   # per framing: the hit with the most of its rim hidden
	var rim_over: Array[int] = []    # per framing: the hits with more than RIM_HIDDEN_MAX of the rim hidden
	for f in cams.size():
		hidden.append([])
		rim_worst.append(0.0)
		rim_at.append("")
		rim_over.append(0)
	var steps := 0
	var through := {}         # "id: move through part" -> steps
	var held_steps := 0       # a player with their racket out, a step
	var bad_steps := 0        # of them, with the racket through some part of the player
	var k_last := -1
	for guard in 200000:
		mv._pick_in = 1e9
		var k := mv._replay_k
		if k < k_last or points.is_empty():
			break   # back to the first point: each played once
		k_last = k
		var i := points[k]
		var r: PadelRally = mv._rally(i)
		var step := STEP
		for h: Dictionary in r.hits:
			var to_hit := float(h["t"]) - mv._replay_dt
			if to_hit > 1e-6 and to_hit <= step + 1e-9:
				step = to_hit
		mv._process(step)
		for c in chars:
			c._process(step)
		steps += 1
		# every player's racket against their own body
		for id: String in parts:
			var d: Dictionary = mv._players[id]
			var c: OfficeCharacter = d["char"]
			var rk: Node3D = d["racket"]
			if not rk.visible:
				continue
			var held := _racket_at(c, rk)
			var sk := c.skeleton
			var ps: Array = parts[id]
			var at := _posed(sk, ps)
			var hand := sk.find_bone((rk.get_parent() as BoneAttachment3D).bone_name) if rk.get_parent() is BoneAttachment3D else -1
			var grip := [hand, sk.get_bone_parent(hand)] if hand >= 0 else []
			var mid := held * Vector3(0, 0.23, 0)
			held_steps += 1
			var bad := false
			for pi in ps.size():
				var p: Dictionary = ps[pi]
				if (at[pi] * (p["mid"] as Vector3)).distance_to(mid) > float(p["r"]) + 0.3 * held.basis.get_scale().x:
					continue   # too far apart to touch
				var to_part := at[pi].affine_inverse() * held
				for ln: Array in lines:
					if String(ln[2]) in ["throat", "grip"] and grip.has(int(p["bone"])):
						continue
					if not (p["tm"] as TriangleMesh).intersect_segment(to_part * (ln[0] as Vector3), to_part * (ln[1] as Vector3)).is_empty():
						var what := "%s: %s through %s" % [id, c.act if not c.act.is_empty() else c.move, p["name"]]
						through[what] = int(through.get(what, 0)) + 1
						bad = true
						break
			if bad:
				bad_steps += 1
		# the hits now: their ball and racket head from each camera
		if mv._replay_k != k or mv._prev_i != i:
			continue
		for h: Dictionary in r.hits:
			if absf(float(h["t"]) - mv._replay_dt) > 1e-6:
				continue
			var id := String(h["by"])
			if not parts.has(id):
				continue
			var d: Dictionary = mv._players[id]
			var c: OfficeCharacter = d["char"]
			var held := _racket_at(c, d["racket"])
			var at := _posed(c.skeleton, parts[id])
			var ball := mv.to_global(mv._ball.position)
			var head := held * HEAD
			hits += 1
			acts[c.act] = int(acts.get(c.act, 0)) + 1
			for f in cams.size():
				var cam := cams[f]
				var near := ball + (cam - ball).normalized() * ClubMatch.BALL_R   # the ball's side toward the camera
				var by := _crossed(parts[id], at, cam, near)
				if by.is_empty():
					by = _crossed(parts[id], at, cam, head)
				if not by.is_empty():
					(hidden[f] as Array).append("%s's %s at %.2f s of moment %d (behind their %s)" % [id, c.act, float(h["t"]), i, by])
				var rim_hid := 0
				for kk in RIM_N:
					var th := TAU * kk / RIM_N
					if not _crossed(parts[id], at, cam, held * (HEAD + Vector3(RIM.x * sin(th), RIM.y * cos(th), 0))).is_empty():
						rim_hid += 1
				if float(rim_hid) / RIM_N > RIM_HIDDEN_MAX:
					rim_over[f] += 1
				if float(rim_hid) / RIM_N > rim_worst[f]:
					rim_worst[f] = float(rim_hid) / RIM_N
					rim_at[f] = "%s's %s at %.2f s of moment %d" % [id, c.act, float(h["t"]), i]
	mv.set_process(true)
	for c in chars:
		c.set_process(true)
	mv._pick_in = 0.0
	_check(hits > 200 and acts.size() == 4, "the demo match's hits, every point replayed as drawn (%d hits: %s)" % [hits, acts])
	for f in cams.size():
		var hid: Array = hidden[f]
		_check(hid.is_empty() and rim_over[f] == 0,
			"%s: from the club's camera every hit's ball and racket head are seen, none behind the hitter's own body (%d of %d hidden%s; more than %d %% of the rim hidden at %d; at most %d %% of a rim, %s)"
			% [FRAMINGS[f][0], hid.size(), hits, "" if hid.is_empty() else ": " + "; ".join(hid.slice(0, 4)),
				int(RIM_HIDDEN_MAX * 100.0), rim_over[f], int(round(rim_worst[f] * 100.0)), rim_at[f]])
	var whats: Array = through.keys()
	whats.sort_custom(func(x: String, y: String) -> bool: return int(through[x]) > int(through[y]))
	var worst := PackedStringArray()
	for what: String in whats:
		worst.append("%s (%d steps)" % [what, int(through[what])])
	_check(steps > 1000 and held_steps > 3 * steps and through.is_empty(),
		"as played, no racket goes through its own player's body (%d steps, 4 players: %d of %d player steps through%s)"
		% [steps, bad_steps, held_steps, "" if through.is_empty() else ": " + ", ".join(worst.slice(0, 6))])
