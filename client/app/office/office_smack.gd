class_name OfficeSmack
extends Node3D
## The smack, as today's web office plays it. When someone loses points for keeping a person waiting, that person
## walks over with their smacker (the desk keyboard by default) and whacks the late one on the head: a wind-up, the
## strike, a hit-stop, a shake and a flash, a comic word ("CLACK!"), debris and keycaps flying, the victim squashed
## flat, knocked back and spun round, stars (or birds) circling while they are dazed, and a line from each.
##   batching    waits that land while a hit is on its way ride along; a person is hit at most once every 14 s,
##               and the waits that come in between land together later as one bigger hit (×N)
##   attacker    the waiting person if free, else someone free at their desk; with nobody free the hit lands anyway
##   close-ups   the camera comes close for the approach and the impact, at most once every 300 s
##   ambient     open waits over 30 minutes are acted out now and then (every 40-70 s), for show only: no points,
##               and only by a waiter who is not working (who works stays at the desk: the office's life)
## The director owns who is busy; this node plays the scene and tells the director when people are free again.
## Not here yet: the other smackers and their sounds (the shop, Phase 4) and Focus Room knocks (Phase 4).

const COOLDOWN_S := 14.0             ## at most one hit per person in this time
const ZOOM_EVERY_S := 300.0          ## close-ups at most this often
const WEAPON_SCALE := 1.15
const RUSH := 1.8                    ## the attacker hurries
const WORDS := ["WHACK!", "BONK!", "THWACK!", "BAM!"]
const SOUNDS := ["clack", "squeak", "crunch", "boing", "splat", "clang", "zap", "thud"]   ## app/sound/wav/smack_<sound>
const DEFAULT_SMACKER := "smk_keyboard"
## The smacker built into this client: what a hit with it does (heavy 1-5: shake, squash, stars). Others come from
## packs: the shop item a person wears in the smack slot (its model and `hit`, spec/docs/packs.md "Items").
const SMACKERS := {
	"smk_keyboard": {"name": "Trusty Keyboard", "heavy": 1, "word": "CLACK!", "debris": "keys", "stars": 3, "len": 0.52,
		"sound": "clack", "grabs": "keyboard"},
}
const DEBRIS := {
	"keys": ["2b2f3a", "e9ecf2", "8a93a6", "5b6fd6"], "feathers": ["ffffff", "fff2b3", "ffd34d"],
	"crumbs": ["d9a05b", "b87333", "f3d29b"], "sparks": ["ffe03d", "ff8a3d", "ffffff"],
	"glass": ["bfefff", "e8fbff", "7fd3ff"], "water": ["3dd6ff", "9ae6ff", "ffffff"],
	"bubbles": ["ff9de6", "9ad8ff", "ffffff"],
}
const GOING_LINES := ["Hold my keyboard.", "😤 That's it.", "Be right back…", "Oh, I'm coming."]
const ARRIVE_LINES := ["You kept me waiting!", "REPLY. TO. ME.", "⏰ Still waiting!", "Hello?? 😤",
	"This is for my PR!", "Answer. My. Ask."]
const DONE_LINES := ["Thank you 🙂", "Was that so hard?", "*dusts off keyboard*", "Feel better now."]
const OUCH_LINES := ["Ow!! 😵", "OK OK, replying!", "I was getting to it!", "…fair.", "My head! 🤕", "Worth it.",
	"Ouch. Noted.", "I see birds 🐦", "Which one of you is real?"]
const WOKEN_LINES := ["Zzz— WHA?! 😵", "I'm up! I'm up!", "Who turned off gravity?"]
const AMBIENT_FIRST := Vector2(16.0, 26.0)  ## seconds after the fly-in
const AMBIENT_EVERY := Vector2(40.0, 70.0)
const AMBIENT_RETRY_S := 6.0
const AMBIENT_MIN_WAIT_S := 1800.0
const INTRO_S := 3.4

var director: OfficeDirector
var office: Office
var _t := 0.0
var _smacks: Array[Dictionary] = []   ## swings on their way or under way (see _go)
var _people: Dictionary = {}          ## person id -> {cd, wait: Array, flush, tries, smk: Dictionary, swing: Dictionary, daze: Dictionary}
var _zoom_at := -1e9
var _amb_next := 0.0
var _amb_last := ""
var _pool: Dictionary = {}            ## smacker id -> weapons not in use
var _caps: Array[Dictionary] = []     ## keycaps in the air: {m, v, w, life, floor, mm, i, xf}
var _star: ArrayMesh
var _star_mat: StandardMaterial3D
var _bird: SphereMesh
var _beak: CylinderMesh


func setup(d: OfficeDirector) -> void:
	director = d
	office = d.office
	_amb_next = INTRO_S + randf_range(AMBIENT_FIRST.x, AMBIENT_FIRST.y)
	_warm_up.call_deferred()


## What a hit shows, built once far below the floor as the office loads and kept there: the stars, a bird and a
## flying keycap, and for the first seconds the default smacker (then it waits in the pool for the first smack).
## Godot builds their render pipelines in the background then, and again whenever the office's render settings
## change; built at the hit, the frame waits for them (on a first start, before the system has cached them, about
## 0.3 s). OfficeFx warms the ring and the particles, FloatText the word burst.
func _warm_up() -> void:
	var root := Node3D.new()
	root.name = "WarmUp"
	root.position = Vector3(0, -50, 0)
	add_child(root)
	var star := MeshInstance3D.new()
	star.mesh = _star_mesh()
	star.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(star)
	root.add_child(_make_bird())
	var sm: Dictionary = SMACKERS[DEFAULT_SMACKER].duplicate()
	sm["id"] = DEFAULT_SMACKER
	var w := _weapon(sm)   # down there with the rest for the first seconds
	w.position = root.position
	w.visible = true
	var keys := w.get_node_or_null("Model/Keys") as MultiMeshInstance3D
	if keys != null:
		var cap := MeshInstance3D.new()
		cap.mesh = keys.multimesh.mesh
		root.add_child(cap)
	get_tree().create_timer(3.0).timeout.connect(func() -> void:
		if is_instance_valid(w):   # into the pool only now: a smack in the first seconds builds its own
			w.visible = false
			(_pool.get_or_add(DEFAULT_SMACKER, []) as Array).append(w))


## A penalty: `victim` kept `waiter` waiting and loses `points` (`unit` "XP" or "🪙"); `what` says for what.
func penalty(victim: String, waiter: String, points: int, unit: String, what: String) -> void:
	_start(victim, waiter, {"points": points, "unit": unit, "what": what, "waiter": waiter, "vis": false, "title": ""})


## A hit for show only (no points): `title` and `what` go in the pop; `line` is what the attacker says.
func show_hit(victim: String, attacker: String, title: String, what: String, line: String) -> bool:
	return _go(victim, attacker, [{"points": 0, "unit": "", "what": what, "waiter": attacker, "vis": true, "title": title}],
		{"line": line, "vis": true})


## "▶ Try the hit" (the shop, as the web's): `attacker` walks over and whacks one of the three people nearest to them
## with the shop's smacker `item` (a catalogue id). Only for show: no coins. While everyone is busy it tries again
## every 0.5 s for 6 s. `back` is called with true once the attacker is back at their desk, false when nobody could
## be hit.
func try_hit(attacker: String, item: String, back: Callable) -> void:
	var it: Dictionary = OfficeItems.catalog(Feed.snapshot.get("shop", {})).get(item, {})
	var ref := String(it.get("item", ""))
	var sm: Dictionary
	if not ref.is_empty() and ItemArt.model(ref) != null:
		sm = pack_smacker(ref, ItemArt.pack_item(ref))
	else:
		sm = SMACKERS[DEFAULT_SMACKER].duplicate()
		sm["id"] = DEFAULT_SMACKER
	var name := String(it.get("name", sm.get("name", "smacker")))
	var title := WorldWords.sentence(("%s %s" % [ItemArt.emoji(it) if not it.is_empty() else "💥", WorldWords.name_in(name)]).strip_edges())
	for i in 12:
		var a: OfficeCharacter = office.characters.get(attacker) if office != null else null
		if a == null:
			break
		var near: Array = office.characters.keys().filter(func(v: String) -> bool: return v != attacker and _victim_ok(v))
		near.sort_custom(func(x: String, y: String) -> bool:
			return a.global_position.distance_squared_to(office.characters[x].global_position) \
				< a.global_position.distance_squared_to(office.characters[y].global_position))
		if not near.is_empty() and _can_swing(attacker):
			var q := [{"points": 0, "unit": "", "what": "just a test hit, no coins", "waiter": attacker, "vis": true, "title": title}]
			var line: String = [WorldWords.sentence("Testing my %s…" % WorldWords.name_in(name)), "Hold still, it's a demo."].pick_random()
			if _go(near.slice(0, 3).pick_random(), attacker, q, {"line": line, "vis": true, "sm": sm, "only": true, "back": back}):
				return
		await _wait(0.5)
	back.call(false)


## A smack is on its way to `id`, waits for one are queued, or one has just landed (the cooldown): a new wait
## rides along with it rather than showing on its own.
func pending(id: String) -> bool:
	var st: Dictionary = _people.get(id, {})
	return not st.is_empty() and (not (st["smk"] as Dictionary).is_empty() or not (st["wait"] as Array).is_empty()
		or float(st["cd"]) > _t)


## In a smack now (swinging, about to be hit, or held while dazed).
func busy(id: String) -> bool:
	var st: Dictionary = _people.get(id, {})
	return not st.is_empty() and (not (st["smk"] as Dictionary).is_empty() or not (st["swing"] as Dictionary).is_empty()
		or not (st["daze"] as Dictionary).is_empty())


func dazed(id: String) -> bool:
	return not (_people.get(id, {}).get("daze", {}) as Dictionary).is_empty()


## A person left the office: their swing or their hit stops at once (the hit still lands if the attacker left).
func forget(id: String) -> void:
	for s: Dictionary in _smacks.duplicate():
		if s["a"] == id:
			_abort(s, "a")
		elif s["v"] == id:
			_abort(s, "v")
	var st: Dictionary = _people.get(id, {})
	if not st.is_empty():
		var dz: Dictionary = st["daze"]
		if not dz.is_empty() and is_instance_valid(dz["ring"]):
			(dz["ring"] as Node).queue_free()
	_people.erase(id)


# ---- the flow (the web's smackStart, smackFlush, smackGo) ----

func _st(id: String) -> Dictionary:
	if not _people.has(id):
		_people[id] = {"cd": -1e9, "wait": [], "flush": false, "tries": 0, "smk": {}, "swing": {}, "daze": {}}
	return _people[id]


func _start(vid: String, wid: String, e: Dictionary) -> void:
	if not office.characters.has(vid):
		return
	var st := _st(vid)
	if not (st["smk"] as Dictionary).is_empty():
		(st["smk"]["q"] as Array).append(e)   # the hit is on its way: this wait rides along
		return
	if float(st["cd"]) > _t or not (st["wait"] as Array).is_empty():
		(st["wait"] as Array).append(e)
		if not st["flush"]:
			st["flush"] = true
			_flush_after(vid, maxf(0.6, float(st["cd"]) - _t))
		return
	_go(vid, wid, [e])


func _flush_after(vid: String, s: float) -> void:
	await _wait(s)
	var st: Dictionary = _people.get(vid, {})
	if st.is_empty():
		return
	st["flush"] = false
	var q: Array = st["wait"]
	st["wait"] = []
	if q.is_empty() or not office.characters.has(vid):
		return
	if not (st["smk"] as Dictionary).is_empty():
		(st["smk"]["q"] as Array).append_array(q)
		return
	# not at the desk (on a trip, in a scene) or still dazed: try again for a while, then hit anyway
	if (not director.at_desk(vid) or dazed(vid)) and int(st["tries"]) < 7:
		st["tries"] = int(st["tries"]) + 1
		st["wait"] = q
		st["flush"] = true
		_flush_after(vid, 1.5)
		return
	st["tries"] = 0
	_go(vid, String(q[0]["waiter"]), q)


## Starts a swing at `vid` by `wid` (or someone free), or lands the hit at once when nobody can come. Answers
## whether anything happens (a show-only hit with nobody to swing does nothing).
func _go(vid: String, wid: String, q: Array, opts := {}) -> bool:
	var v: OfficeCharacter = office.characters.get(vid)
	if v == null:
		return false
	var vis := bool(opts.get("vis", false))
	var aid := ""
	if wid != vid and _can_swing(wid):
		aid = wid
	elif opts.get("only", false):
		return false
	else:
		var free: Array[String] = []
		for id: String in office.characters:
			if id != vid and _can_swing(id):
				free.append(id)
		aid = free.pick_random() if not free.is_empty() else ""
	if aid.is_empty() or not director.at_desk(vid):
		if vis:
			return false
		_impact({"v": vid, "a": "", "q": q, "sm": _smacker(vid), "plain": true, "head": 0.0, "zoom": false, "yaw": 0.0})
		return true
	var a: OfficeCharacter = office.characters[aid]
	var sm: Dictionary = opts["sm"] if opts.has("sm") else _smacker(aid)
	var s := {"v": vid, "a": aid, "q": q, "sm": sm, "w": _weapon(sm), "len": float(sm["len"]) * WEAPON_SCALE,
		"ph": "walk", "t": 0.0, "th": 100.0, "th_hit": 0.0, "kk": 0.0, "plain": false, "zoom": false, "yaw": 0.0,
		"head": 0.0, "done": false, "line": String(opts.get("line", "")), "kb": null, "cb": Callable(),
		"back": opts.get("back", Callable())}
	_st(vid)["smk"] = s
	_st(aid)["swing"] = s
	director.claim(vid)
	director.claim(aid)
	_smacks.append(s)
	a.walk_move = "smackwalk"
	a.rush = RUSH
	a.look_at_point(Vector3.ZERO, 0.0)
	if String(sm.get("grabs", "")) == "keyboard":
		s["kb"] = _desk_keyboard(a)   # grabs the keyboard off the desk
		if s["kb"]:
			(s["kb"] as Node3D).visible = false
		Bench.trace("smack: %s takes %s" % [aid, (s["kb"] as Node3D).name if s["kb"] else "a keyboard (none on the desk)"])
	if a.skeleton:
		s["cb"] = _place.bind(s)
		a.skeleton.skeleton_updated.connect(s["cb"])
	# long smackers swing from further away
	var stand := director.home_of(v) + Vector3(clampf(0.35 + float(s["len"]) * 0.9, 0.75, 1.65), 0.0, -0.1)
	if not String(s["line"]).is_empty():
		a.say(String(s["line"]), OfficeDirector.SAY_S)
	elif Feed.feature("ambient_banter", true) and randf() < 0.6:
		a.say(GOING_LINES.pick_random(), OfficeDirector.SAY_S)
	_approach(s, stand)
	return true


func _approach(s: Dictionary, stand: Vector3) -> void:
	var a: OfficeCharacter = office.characters.get(s["a"])
	if not await director.walk_to(a, stand):
		return   # the attacker left: forget() took care of it
	if s["done"]:
		_end(s)
		director.send_home(a)
		return
	var v: OfficeCharacter = office.characters.get(s["v"])
	if v == null:
		_abort(s, "v")
		return
	a.rush = 1.0
	s["ph"] = "wind"
	s["t"] = 0.0
	s["head"] = v.head_top() * v.scale.y
	var to := v.global_position - a.global_position
	a.face_dir = atan2(to.x, to.z)
	a.settle_turn = true
	var wind := _wind_s(s)
	a.do_act("smack", wind + 0.1 + 0.6 + 0.35 + 0.5)
	a.pace("smack", 0.57 / wind)   # the clip's wind-up is baked for the keyboard (0.57 s)
	if not String(s["line"]).is_empty():
		a.say(String(s["line"]), OfficeDirector.SAY_S)
	elif Feed.feature("ambient_banter", true):
		a.say(ARRIVE_LINES.pick_random(), OfficeDirector.SAY_S)
	s["yaw"] = randf_range(-0.3, 0.3)
	s["zoom"] = _t - _zoom_at > ZOOM_EVERY_S
	if s["zoom"]:
		_zoom_at = _t
		var mid := a.global_position.lerp(v.global_position, 0.5) + Vector3(0, 1.1, 0)
		office.camera_rig.close_up(mid, 13.0, float(s["yaw"]), 3.2)


func _wind_s(s: Dictionary) -> float:
	return 0.5 + 0.07 * float(s["sm"]["heavy"])


## Something pulled the attacker or the victim away before the swing landed: no swing; the hit lands plainly if it
## can, and the attacker walks back when it was the victim who went.
func _abort(s: Dictionary, who: String) -> void:
	if s["done"] or s["ph"] in ["follow", "lower", "home"]:
		if who == "a":
			_end(s)
		return
	var walking: bool = s["ph"] == "walk"
	s["plain"] = true
	if not (s["q"] as Array).is_empty() and who == "a":
		_impact(s)
	_end(s)
	var a: OfficeCharacter = office.characters.get(s["a"])
	if who != "a" and a and not walking:
		director.send_home(a)   # (still walking over: _approach sends them back when they get there)


func _end(s: Dictionary) -> void:
	if s["done"]:
		return
	s["done"] = true
	var back: Callable = s.get("back", Callable())
	if back.is_valid():
		back.call_deferred(true)
	var a: OfficeCharacter = office.characters.get(s["a"])
	if a:
		a.walk_move = "walk"
		a.rush = 1.0
		a.pace("smack", 1.0)
		if a.skeleton and (s["cb"] as Callable).is_valid() and a.skeleton.skeleton_updated.is_connected(s["cb"]):
			a.skeleton.skeleton_updated.disconnect(s["cb"])
	if _people.has(s["a"]) and is_same(_people[s["a"]]["swing"], s):
		_people[s["a"]]["swing"] = {}
	if s["kb"] and is_instance_valid(s["kb"]):
		(s["kb"] as Node3D).visible = true
	_put_back(s)
	_smacks.erase(s)
	# the victim was never hit (no waits left): free again
	var vst: Dictionary = _people.get(s["v"], {})
	if not vst.is_empty() and is_same(vst["smk"], s):
		vst["smk"] = {}
		if (vst["daze"] as Dictionary).is_empty():
			director.release(s["v"])


# ---- the swing (the web's smackPre and smackPost) ----

func _process(delta: float) -> void:
	if office == null:
		return
	_t += delta
	for s: Dictionary in _smacks.duplicate():
		_swing(s, delta)
		if not office.characters.has(s["a"]) or (office.characters[s["a"]] as OfficeCharacter).skeleton == null:
			_place(s)
	_fly(delta)
	_spin(delta)
	if _t >= _amb_next:
		# office.features.idle_trips off: no smack for show (spec/docs/model.md, "Scenes")
		if Feed.feature("idle_trips", true):
			_amb_next = _t + (randf_range(AMBIENT_EVERY.x, AMBIENT_EVERY.y) if _ambient() else AMBIENT_RETRY_S)
		else:
			_amb_next = _t + AMBIENT_RETRY_S


func _swing(s: Dictionary, delta: float) -> void:
	if s["done"]:
		return
	s["t"] = float(s["t"]) + delta
	var t: float = s["t"]
	match String(s["ph"]):
		"walk", "home":
			s["th"] = 100.0
		"wind":
			var w := _wind_s(s)
			var k := minf(1.0, t / w)
			s["th"] = 100.0 + 45.0 * _ease(k) + (sin(t * 70.0) * 2.5 if k > 0.7 else 0.0)
			if k > 0.72 and not s.get("wh", false):
				s["wh"] = true   # the web's whoosh at the top of the wind-up, louder for heavier smackers
				Sfx.play("whoosh", 1.0, linear_to_db((0.05 + 0.01 * int(s["sm"]["heavy"])) / 0.06))
			if k >= 1.0:
				s["ph"] = "strike"
				s["t"] = 0.0
				var a: OfficeCharacter = office.characters.get(s["a"])
				if a:
					a.pace("smack", 1.0)
		"strike":
			var k := minf(1.0, t / 0.1)
			s["kk"] = k * k
			s["th"] = lerpf(145.0, float(s["th_hit"]), k * k)
			if k >= 1.0:
				s["ph"] = "follow"
				s["t"] = 0.0
				_impact(s)
		"follow":
			var k := minf(1.0, t / 0.6)
			var bo := sin(minf(1.0, k * 2.0) * PI) * (1.0 - k)
			s["th"] = float(s["th_hit"]) + 24.0 * bo
			if k >= 1.0:
				s["ph"] = "lower"
				s["t"] = 0.0
		"lower":
			var k := minf(1.0, t / 0.35)
			s["th"] = lerpf(float(s["th_hit"]), 100.0, _ease(k))
			if k >= 1.0:
				s["ph"] = "home"
				s["t"] = 0.0
				var a: OfficeCharacter = office.characters.get(s["a"])
				if a and Feed.feature("ambient_banter", true) and randf() < 0.5:
					a.say(DONE_LINES.pick_random(), OfficeDirector.SAY_S)
				_walk_back(s)


func _walk_back(s: Dictionary) -> void:
	await _wait(0.5)
	if s["done"]:
		return
	var a: OfficeCharacter = office.characters.get(s["a"])
	if a == null:
		_end(s)
		return
	await director.walk_to(a, director.home_of(a))
	_end(s)
	if office.characters.get(s["a"]) == a:
		director.release(s["a"])


## Puts the weapon in the attacker's hand, aimed down the swing (the web's smackPost): upright and a little back
## while walking, swung back over the shoulder in the wind-up, then down onto the head, then back.
func _place(s: Dictionary) -> void:
	var w: Node3D = s["w"]
	var a: OfficeCharacter = office.characters.get(s["a"])
	if s["done"] or w == null or a == null:
		return
	var v: OfficeCharacter = office.characters.get(s["v"])
	var hp := a.hand_position()
	var ph := String(s["ph"]) if v else "home"   # the victim went: just carry it
	var f := Vector3(sin(a.rotation.y), 0.0, cos(a.rotation.y))
	if ph != "walk" and ph != "home":
		f = v.global_position - a.global_position
		f.y = 0.0
		f = f.normalized() if f.length_squared() > 1e-6 else Vector3(0, 0, 1)
	var n := f.cross(Vector3.UP).normalized()
	var head := (v.global_position if v else a.global_position) + Vector3(0, float(s["head"]) if float(s["head"]) > 0.0 else 1.78, 0)
	var d := head - hp
	var dn := d.normalized()
	if ph == "wind" or ph == "strike":
		s["th_hit"] = clampf(rad_to_deg(atan2(d.y, d.dot(f))), -40.0, 35.0)
	var y := _plane(f, float(s["th"]))
	var grip := hp
	if ph == "strike":
		var kk := float(s["kk"])
		y = _slerp(_plane(f, 145.0), dn, kk)
		grip = hp.lerp(head - y * float(s["len"]), kk * kk)
	elif ph == "follow":
		if not s.has("d_hit"):
			s["d_hit"] = dn
			s["g_hit"] = head - dn * float(s["len"])
		var k := minf(1.0, float(s["t"]) / 0.6)
		y = _slerp(s["d_hit"], _plane(f, float(s["th"])), _ease(minf(1.0, k * 1.6)))
		grip = (s["g_hit"] as Vector3).lerp(hp, minf(1.0, k * 3.0))
	var z := y.cross(n).normalized()
	var x := y.cross(z)
	w.global_transform = Transform3D(Basis(x, y, z), grip)
	w.visible = true
	if Bench.args.has("trace-smack"):
		var inv := a.global_transform.affine_inverse()
		Bench.trace("smack %s t=%.2f th=%.0f hand=%s grip=%s y=%s" % [ph, float(s["t"]), float(s["th"]),
			str(inv * hp).replace(" ", ""), str(inv * grip).replace(" ", ""), str(inv.basis * y).replace(" ", "")])


static func _plane(f: Vector3, th: float) -> Vector3:
	var r := deg_to_rad(th)
	return f * cos(r) + Vector3.UP * sin(r)


static func _slerp(a: Vector3, b: Vector3, k: float) -> Vector3:
	var d := clampf(a.dot(b), -1.0, 1.0)
	var w := acos(d)
	var s := sin(w)
	if s < 1e-3:
		return a.lerp(b, k).normalized()
	return (a * (sin((1.0 - k) * w) / s) + b * (sin(k * w) / s)).normalized()


static func _ease(k: float) -> float:
	return k * k * (3.0 - 2.0 * k)


# ---- the hit (the web's smackImpact) ----

func _impact(s: Dictionary) -> void:
	var q: Array = s["q"]
	var vid := String(s["v"])
	var v: OfficeCharacter = office.characters.get(vid)
	if q.is_empty() or v == null:
		return
	s["q"] = []
	var a: OfficeCharacter = office.characters.get(s["a"]) if not String(s["a"]).is_empty() else null
	var sm: Dictionary = s["sm"]
	var hv := int(sm["heavy"])
	var n := q.size()
	var st := _st(vid)
	# the victim stays for the daze when they sat at their desk (held by this smack, or free there)
	var held: bool = is_same(st["smk"], s) or director.at_desk(vid)
	if is_same(st["smk"], s):
		st["smk"] = {}
	var total := 0
	var vis := true
	for e: Dictionary in q:
		total += absi(int(e["points"]))
		vis = vis and bool(e["vis"])
	st["cd"] = _t + COOLDOWN_S
	var head_y := float(s["head"]) if float(s["head"]) > 0.0 else v.head_top() * v.scale.y
	var head := v.global_position + Vector3(0, head_y, 0)
	var big := mini(4, n - 1)
	var rig := office.camera_rig
	rig.slow_motion(0.05, (40.0 if s["plain"] else 70.0 + hv * 24.0 + big * 15.0) / 1000.0)   # hit-stop
	rig.shake(0.45 + hv * 0.17 + big * 0.08, 1.6)
	office.fx.flash(0.16 + hv * 0.05)
	# the web's smackSfx: the smacker's own sound and a bonk, louder for heavier ones, then the birds
	var loud := linear_to_db((0.75 + 0.12 * hv) / 0.87)
	Sfx.play("smack_" + String(sm.get("sound", "thud")), 1.0, loud)
	Sfx.play("bonk", 1.0, loud)
	get_tree().create_timer(0.5).timeout.connect(func() -> void: Sfx.play("tweets"))
	if s["zoom"]:
		rig.close_up(head + Vector3(0, -0.55, 0), 8.6 - hv * 0.3, float(s["yaw"]), 2.6, 0.75)   # leans in on the victim
	office.fx.ring(v.global_position, Color("ffd23d"), 0.7 + hv * 0.12)
	office.fx.puff(head, Color.WHITE, 14, 2.6, 0.12)
	var height := float(v.def.get("height_m", 1.4))
	if office.float_text:
		office.float_text.burst(v, String(sm.get("word", WORDS.pick_random())), n, height)
	var juicy := director.juicy()
	var first: Dictionary = q[0]
	if vis:
		if not String(first["title"]).is_empty():
			office.fx.pop(v, String(first["title"]), String(first["what"]), "down", juicy)
	elif total > 0:
		var sub := "%d waits · one big smack" % n if n > 1 else (String(first["what"]) if not String(first["what"]).is_empty() else "kept someone waiting")
		office.fx.pop(v, "−%d %s" % [total, String(first["unit"])], sub, "down", juicy)
	Bench.trace("smack hit on %s by %s, x%d%s, %s" % [vid, String(s["a"]) if a else "nobody", n, " (plain)" if s["plain"] else "",
		"shown only" if vis else "−%d %s" % [total, String(first["unit"])]])
	_debris(head, String(sm["debris"]), 10 + hv * 6 + big * 4, v.global_position.y)
	if s.get("w") and sm["debris"] == "keys":
		_fly_keycaps(s["w"], 3 + hv * 2, v.global_position.y)
	v.smash(minf(0.74, 0.52 + hv * 0.05 + big * 0.04), 0.28 + hv * 0.05)
	var dz := 3.0 + hv * 0.25 + big * 0.3
	var kd := v.global_position - a.global_position if a else Vector3(randf_range(-1, 1), 0, randf_range(-1, 1))
	kd.y = 0.0
	if kd.length_squared() < 1e-6:
		kd = Vector3(1, 0, 0)
	v.knock(kd.normalized(), 0.45 + hv * 0.07, (-1.0 if randf() < 0.5 else 1.0) * TAU * (2.0 if hv >= 4 else 1.0),
		0.3 + hv * 0.04, dz)
	_daze(vid, hv <= 2, clampi(int(sm["stars"]) + 1 + big, 5, 9), dz, held, head_y)
	v.set_expression("surprised", true, 0.7)
	_face_after(v, "tired", 0.68, dz - 0.68)   # just before the surprised face lets go: no flicker between
	if held:
		director.claim(vid)
		v.set_base("idle")   # stops typing for the daze; the director's release puts presence back
		if a:
			var to := a.global_position - v.global_position
			v.face_dir = atan2(to.x, to.z)
			v.settle_turn = true
	var woken := v.asleep
	if Feed.feature("ambient_banter", true):
		_say_after(v, 0.9, WOKEN_LINES.pick_random() if woken else OUCH_LINES.pick_random())


func _face_after(c: OfficeCharacter, expr: String, after: float, hold: float) -> void:
	await _wait(after)
	if is_instance_valid(c) and c.is_inside_tree():
		c.set_expression(expr, false, hold)


func _say_after(c: OfficeCharacter, after: float, line: String) -> void:
	await _wait(after)
	if is_instance_valid(c) and c.is_inside_tree():
		c.say(line, OfficeDirector.SAY_S)


func _debris(head: Vector3, kind: String, count: int, floor_y: float) -> void:
	var cols := PackedColorArray()
	for h: String in DEBRIS.get(kind, DEBRIS["sparks"]):
		cols.append(Color(h))
	office.fx.debris(head, cols, count, floor_y)
	match kind:
		"sparks":
			office.fx.puff(head, Color("ffd34d"), 12, 2.2, 0.06)
		"water", "bubbles":
			office.fx.puff(head, Color("9ae6ff") if kind == "water" else Color("ffc2ef"), 12, 1.6, 0.14 if kind == "bubbles" else 0.09)
		_:
			office.fx.puff(head, Color.WHITE, 8, 1.4, 0.1)


# ---- the daze: stars (or birds) round the head ----

func _daze(vid: String, birds: bool, count: int, dur: float, held: bool, head_y: float) -> void:
	var st := _st(vid)
	var old: Dictionary = st["daze"]
	if not old.is_empty() and is_instance_valid(old["ring"]):
		(old["ring"] as Node).queue_free()
	var ring := Node3D.new()
	ring.name = "Daze"
	for i in count:
		var m: Node3D
		if birds and i % 2 == 1:
			m = _make_bird()
		else:
			var mi := MeshInstance3D.new()
			mi.mesh = _star_mesh()
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			m = mi
		m.scale = Vector3.ONE * 1.6   # big enough to read at the normal camera distance
		m.set_meta("a", float(i) / count * TAU)
		ring.add_child(m)
	add_child(ring)
	st["daze"] = {"t": 0.0, "dur": dur, "hold": held, "ring": ring, "y": head_y}


func _spin(delta: float) -> void:
	for id: String in _people.keys():
		var st: Dictionary = _people[id]
		var dz: Dictionary = st["daze"]
		if dz.is_empty():
			continue
		var v: OfficeCharacter = office.characters.get(id)
		var ring: Node3D = dz["ring"]
		dz["t"] = float(dz["t"]) + delta
		var t: float = dz["t"]
		var k := t / float(dz["dur"])
		if v == null or k >= 1.0 or not is_instance_valid(ring):
			if is_instance_valid(ring):
				ring.queue_free()
			st["daze"] = {}
			if v and dz["hold"] and (st["smk"] as Dictionary).is_empty() and (st["swing"] as Dictionary).is_empty():
				director.release(id)
			continue
		var sc := minf(1.0, t * 5.0) * (maxf(0.0, (1.0 - k) / 0.15) if k > 0.85 else 1.0)
		ring.global_position = v.global_position + Vector3(0, float(dz["y"]) * (0.85 if v.smashed() else 1.0) + 0.08 + sin(t * 6.0) * 0.03, 0)
		ring.rotation.y = t * 5.0
		ring.scale = Vector3.ONE * maxf(0.001, sc)
		var j := 0
		for m: Node3D in ring.get_children():
			var an := float(m.get_meta("a"))
			m.position = Vector3(cos(an) * 0.62, sin(t * 9.0 + j) * 0.07, sin(an) * 0.62)
			m.rotation.y = -an + t * 4.0
			j += 1


func _star_mesh() -> ArrayMesh:
	if _star:
		return _star
	# the web's star: ten points (0.11 and 0.045 m), 0.035 m deep, gold and glowing
	var pts: Array[Vector2] = []
	for i in 10:
		var r := 0.045 if i % 2 == 1 else 0.11
		var an := float(i) / 10.0 * TAU + PI * 0.5
		pts.append(Vector2(cos(an), sin(an)) * r)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var h := 0.0175
	for side: float in [1.0, -1.0]:
		st.set_normal(Vector3(0, 0, side))
		for i in 10:
			var p0 := pts[i]
			var p1 := pts[(i + 1) % 10]
			var a := Vector3(0, 0, h * side)
			var b := Vector3(p0.x, p0.y, h * side)
			var c := Vector3(p1.x, p1.y, h * side)
			if side > 0.0:
				st.add_vertex(a)
				st.add_vertex(b)
				st.add_vertex(c)
			else:
				st.add_vertex(a)
				st.add_vertex(c)
				st.add_vertex(b)
	for i in 10:
		var p0 := pts[i]
		var p1 := pts[(i + 1) % 10]
		var e := p1 - p0
		st.set_normal(Vector3(e.y, -e.x, 0).normalized())
		var q0 := Vector3(p0.x, p0.y, h)
		var q1 := Vector3(p1.x, p1.y, h)
		var q2 := Vector3(p1.x, p1.y, -h)
		var q3 := Vector3(p0.x, p0.y, -h)
		for vtx: Vector3 in [q0, q3, q1, q1, q3, q2]:
			st.add_vertex(vtx)
	_star = st.commit()
	_star_mat = StandardMaterial3D.new()
	_star_mat.albedo_color = Color("ffd400")
	_star_mat.emission_enabled = true
	_star_mat.emission = Color("ffb000")
	_star_mat.emission_energy_multiplier = 0.9
	_star_mat.roughness = 0.35
	_star.surface_set_material(0, _star_mat)
	return _star


func _make_bird() -> Node3D:
	if _bird == null:
		_bird = SphereMesh.new()
		_bird.radius = 0.065
		_bird.height = 0.13
		_bird.radial_segments = 14
		_bird.rings = 10
		var bm := StandardMaterial3D.new()
		bm.albedo_color = Color("4fc3ff")
		bm.emission_enabled = true
		bm.emission = Color("1e88e5")
		bm.emission_energy_multiplier = 0.35
		bm.roughness = 0.4
		_bird.material = bm
		_beak = CylinderMesh.new()
		_beak.top_radius = 0.0
		_beak.bottom_radius = 0.025
		_beak.height = 0.06
		_beak.radial_segments = 8
		var km := StandardMaterial3D.new()
		km.albedo_color = Color("ffa000")
		km.roughness = 0.5
		_beak.material = km
	var g := Node3D.new()
	var body := MeshInstance3D.new()
	body.mesh = _bird
	body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	g.add_child(body)
	var beak := MeshInstance3D.new()
	beak.mesh = _beak
	beak.rotation.z = -PI * 0.5
	beak.position.x = 0.07
	beak.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	g.add_child(beak)
	return g


# ---- the weapon and its keycaps ----

## The smacker a person swings: the shop item they wear in the smack slot when a pack has its model, else the
## Trusty Keyboard built in here.
func _smacker(id: String) -> Dictionary:
	var shop: Dictionary = Feed.snapshot.get("shop", {})
	var mine: Dictionary = (shop.get("inventory", {}) as Dictionary).get(id, {})
	var worn := String((mine.get("worn", {}) as Dictionary).get("smack", ""))
	var ref := String((OfficeItems.catalog(shop).get(worn, {}) as Dictionary).get("item", "")) if not worn.is_empty() else ""
	if not ref.is_empty() and ItemArt.model(ref) != null:
		return pack_smacker(ref, ItemArt.pack_item(ref))
	var sm: Dictionary = SMACKERS[DEFAULT_SMACKER].duplicate()
	sm["id"] = DEFAULT_SMACKER
	return sm


## A pack's smacker as a smack uses it: how heavy, the word, debris, stars and sound of its hit (sane values when the
## pack leaves one out or gives one this client does not know), and its length in the keyboard's units.
static func pack_smacker(ref: String, it: Dictionary) -> Dictionary:
	var st: Dictionary = it.get("stats", {}) if typeof(it.get("stats")) == TYPE_DICTIONARY else {}
	var hit: Dictionary = it.get("hit", {}) if typeof(it.get("hit")) == TYPE_DICTIONARY else {}
	var heavy := clampi(int(st.get("weight", 1)), 1, 5)
	var debris := String(hit.get("debris", ""))
	var sound := String(hit.get("sound", ""))
	return {
		"id": ref, "ref": ref, "name": String(it.get("name", ItemArt.split(ref)[1])), "heavy": heavy,
		"word": String(hit.get("word", "")).left(16) if not String(hit.get("word", "")).is_empty() else WORDS[heavy % WORDS.size()],
		"debris": debris if DEBRIS.has(debris) else "sparks",
		"stars": clampi(int(hit.get("stars", 2 + heavy)), 1, 9),
		"sound": sound if sound in SOUNDS else ("thud" if heavy >= 4 else "clack"),
		"grabs": "keyboard" if String(hit.get("grabs", "")) == "keyboard" else "",
		"len": clampf(float(st.get("length", 0.6)), 0.2, 1.6) / WEAPON_SCALE,
	}


## A weapon for a swing: a free one from the pool, or a new one. Pooled weapons stay in the tree, hidden, so they
## go with the office when it closes.
func _weapon(sm: Dictionary) -> Node3D:
	var id := String(sm["id"])
	var pool: Array = _pool.get_or_add(id, [])
	var w: Node3D = pool.pop_back() if not pool.is_empty() else null
	if w == null:
		if id != DEFAULT_SMACKER:
			w = _build_pack_smacker(String(sm.get("ref", "")))
		if w == null:
			w = _build_keyboard()
		add_child(w)
	w.visible = false   # shown once placed in the hand
	return w


func _put_back(s: Dictionary) -> void:
	var w: Node3D = s.get("w")
	if w == null or not is_instance_valid(w):
		return
	s["w"] = null
	w.visible = false
	(_pool.get_or_add(String(s["sm"]["id"]), []) as Array).append(w)


## A pack's smacker: its model (checked when the pack was downloaded) under a "Smacker" root, the grip at the
## origin and the handle up +Y as the keyboard's, with the item's attach on the model. Null when it cannot be drawn.
func _build_pack_smacker(ref: String) -> Node3D:
	var scene := ItemArt.model(ref)
	if scene == null:
		return null
	var inst := scene.instantiate()
	var packs := get_tree().root.get_node_or_null("Packs")
	if packs != null and packs.call("downloaded", ItemArt.split(ref)[0]) and not PackSafety.clean(inst)["ok"]:
		inst.free()
		return null
	var model := inst as Node3D
	if model == null:
		inst.free()
		return null
	model.name = "Model"
	var att: Variant = ItemArt.pack_item(ref).get("attach")
	if typeof(att) == TYPE_DICTIONARY:
		var o: Array = (att as Dictionary).get("offset", [0, 0, 0])
		var r: Array = (att as Dictionary).get("rotation", [0, 0, 0])
		if o.size() == 3:
			model.position = Vector3(float(o[0]), float(o[1]), float(o[2]))
		if r.size() == 3:
			model.rotation_degrees = Vector3(float(r[0]), float(r[1]), float(r[2]))
		model.scale *= float((att as Dictionary).get("scale", 1.0))
	var root := Node3D.new()
	root.name = "Smacker"
	root.add_child(model)
	return root


## The Trusty Keyboard (the web's smk_keyboard): grip at the origin, the handle up +Y, the keys on the +Z face,
## 0.52 m long, scaled 1.15.
func _build_keyboard() -> Node3D:
	var root := Node3D.new()
	root.name = "Smacker"
	var model := Node3D.new()
	model.name = "Model"
	model.scale = Vector3.ONE * WEAPON_SCALE
	root.add_child(model)
	var body := StandardMaterial3D.new()
	body.albedo_color = Color("1a202e")
	body.roughness = 0.4
	var glow := StandardMaterial3D.new()
	glow.albedo_color = Color.BLACK
	glow.emission_enabled = true
	glow.emission = Color("5ff5d2")
	glow.emission_energy_multiplier = 1.6
	var cap := StandardMaterial3D.new()
	cap.albedo_color = Color("d6e2f5")
	cap.roughness = 0.55
	_box(model, Vector3(0.17, 0.56, 0.035), Vector3(0, 0.3, 0), body)
	_box(model, Vector3(0.175, 0.565, 0.006), Vector3(0, 0.3, -0.018), glow)
	_box(model, Vector3(0.03, 0.033, 0.017), Vector3(-0.056, 0.537, 0.026), glow)
	# 4 x 12 keycaps in one draw
	var key := BoxMesh.new()
	key.size = Vector3(0.15 / 4.0 * 0.78, 0.52 / 12.0 * 0.78, 0.016)
	key.material = cap
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = key
	mm.instance_count = 48
	for r in 12:
		for c in 4:
			mm.set_instance_transform(r * 4 + c, Transform3D(Basis.IDENTITY,
				Vector3(-0.075 + (c + 0.5) * 0.0375, 0.04 + (r + 0.5) * (0.52 / 12.0), 0.0175 + 0.008)))
	var mmi := MultiMeshInstance3D.new()
	mmi.name = "Keys"
	mmi.multimesh = mm
	model.add_child(mmi)
	root.set_meta("hidden_keys", [])
	return root


func _box(parent: Node3D, size: Vector3, at: Vector3, mat: Material) -> void:
	var b := BoxMesh.new()
	b.size = size
	b.material = mat
	var mi := MeshInstance3D.new()
	mi.mesh = b
	mi.position = at
	parent.add_child(mi)


## Real keycaps pop off the keyboard and bounce on the floor; they are back on it when they come to rest.
func _fly_keycaps(w: Node3D, count: int, floor_y: float) -> void:
	var mmi := w.get_node_or_null("Model/Keys") as MultiMeshInstance3D
	if mmi == null:
		return
	var mm := mmi.multimesh
	var hidden: Array = w.get_meta("hidden_keys", [])
	var free: Array[int] = []
	for i in mm.instance_count:
		if not hidden.has(i):
			free.append(i)
	free.shuffle()
	for j in mini(count, free.size()):
		var i := free[j]
		var xf := mm.get_instance_transform(i)
		var m := MeshInstance3D.new()
		m.mesh = mm.mesh
		add_child(m)
		m.global_transform = mmi.global_transform * xf
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * 0.0001), xf.origin))
		hidden.append(i)
		_caps.append({"m": m, "v": Vector3(randf_range(-2.6, 2.6), randf_range(2.6, 5.2), randf_range(-2.6, 2.6)),
			"w": Vector3(randf_range(-14, 14), randf_range(-14, 14), randf_range(-14, 14)), "life": randf_range(1.4, 2.0),
			"floor": floor_y + 0.03, "weapon": w, "i": i, "xf": xf})
	w.set_meta("hidden_keys", hidden)


func _fly(delta: float) -> void:
	for k in range(_caps.size() - 1, -1, -1):
		var d: Dictionary = _caps[k]
		var m: MeshInstance3D = d["m"]
		d["life"] = float(d["life"]) - delta
		var v: Vector3 = d["v"]
		v.y -= 12.0 * delta
		m.global_position += v * delta
		var w: Vector3 = d["w"]
		m.rotation += w * delta
		if m.global_position.y < float(d["floor"]):
			m.global_position.y = float(d["floor"])
			v *= 0.35
			v.y = absf(v.y) * 0.5
			d["w"] = w * 0.5
		d["v"] = v
		if float(d["life"]) <= 0.0:
			var weapon: Node3D = d["weapon"]
			if is_instance_valid(weapon):
				var mmi := weapon.get_node_or_null("Model/Keys") as MultiMeshInstance3D
				if mmi:
					mmi.multimesh.set_instance_transform(int(d["i"]), d["xf"])
				(weapon.get_meta("hidden_keys", []) as Array).erase(int(d["i"]))
			m.queue_free()
			_caps.remove_at(k)


## The keyboard on the attacker's own desk (hidden while it is in their hand), or null.
func _desk_keyboard(a: OfficeCharacter) -> Node3D:
	var sid := String(a.get_meta("seat_id", ""))
	if sid.is_empty() or office.floors_root == null:
		return null
	for d: Dictionary in office.layout.get("desks", []):
		if String(d.get("seat", "")) == sid and d.has("keyboard_node"):
			return office.floors_root.find_child(String(d["keyboard_node"]), true, false) as Node3D
	return null


# ---- ambient smacks: open waits over 30 minutes, acted out now and then, for show, by a waiter who is not working ----

func _ambient() -> bool:
	if not _smacks.is_empty() or Bench.args.has("no-trips"):
		return false
	var now := Feed.now()
	var cands: Array[Dictionary] = []
	for w: Dictionary in Feed.waits():
		var age := now - Feed.parse_time(String(w.get("since", "")))
		if age < AMBIENT_MIN_WAIT_S:
			continue
		var from := Feed.shown_for(String(w.get("from", "")))
		# only a waiter who is not working swings the show: working people stay at their work
		if String(Feed.presence(from).get("state", "around")) == "working":
			continue
		for to_raw: Variant in w.get("to", []):
			var to := Feed.shown_for(String(to_raw))
			if to.is_empty() or to == from or not _can_swing(from) or not _victim_ok(to):
				continue
			cands.append({"w": w, "a": from, "v": to, "age": age})
	if cands.is_empty():
		return false
	var fresh := cands.filter(func(c: Dictionary) -> bool: return "%s>%s" % [c["a"], c["v"]] != _amb_last)
	var c: Dictionary = (fresh if not fresh.is_empty() else cands).pick_random()
	_amb_last = "%s>%s" % [c["a"], c["v"]]
	var w: Dictionary = c["w"]
	var age_s := OfficeDirector.age_text(float(c["age"]))
	var v: OfficeCharacter = office.characters[c["v"]]
	var line := WorldWords.sentence(("Wake up! " if v.asleep else "") + "%s waited %s on you!" % [WorldWords.name_in(director.first_name(c["a"])), age_s])
	var what := WorldWords.sentence_line("%s: %s" % [String(w.get("kind", "ask")).capitalize(), director.wait_title(w)], 60)
	return show_hit(c["v"], c["a"], "⏰ %s wait" % age_s, what, line)


## Free to walk over and swing: at the desk, awake, in no other scene.
func _can_swing(id: String) -> bool:
	return not id.is_empty() and office.characters.has(id) and director.can_swing(id) and not busy(id)


## Can take a hit now: at the desk, not already in a smack, not dazed, not hit in the last 14 s.
func _victim_ok(id: String) -> bool:
	var st: Dictionary = _people.get(id, {})
	if not st.is_empty() and (float(st["cd"]) > _t or not (st["wait"] as Array).is_empty()):
		return false
	return director.at_desk(id) and not busy(id)


## Waits `s` seconds of office time on a Timer of this node (stops with the office).
func _wait(s: float) -> void:
	var t := Timer.new()
	t.one_shot = true
	t.wait_time = maxf(s, 0.001)
	add_child(t)
	t.start()
	await t.timeout
	t.queue_free()
