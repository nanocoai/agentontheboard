class_name OfficePadel
extends Node3D
## Lounge padel, as the reference game plays it between work: two free people walk onto the office's court through
## its side door and play first to 3. Each plays with the best racket they own from the shop (else the house
## racket), held in the hand, and a point goes to the better racket a little more often (50 % plus the difference of
## the two rackets' edge, kept within 20-80 %). A shot goes over the net to a bounce, and now and then off the back
## glass and out again, then up to the other's racket; the one who misses loses the point. They say the score, brag
## about their racket, and the loser grumbles. The court's own rackets and ball hide while a game is on.
## A game ends early when a player is pulled away: a smack, the shop, sleep, a walk elsewhere, leaving the office,
## or a real event for them (the director calls it off; they go back and the event plays at the desk).
## The office's life plays its lounge games here too (start with `life`): the plan's two, who stay in the life (never
## busy), start at their ends where the life put them (no walk on), stand where a game leaves them, and play again
## while their scene lasts (OfficeLife._game); a real event for one of them calls the game off and plays where they
## stand. Such a game's lines show only where they cover the name of nobody who works (_say).

const BR := 0.05                          ## the ball's radius
const TO := 3                             ## first to 3
const RACKET_SCALE := 1.6                 ## the racket in the hand, times its real size (big enough to read)
const GRIP := 0.07                        ## the grip's middle on the racket, from its end (PadelRacket)
const VOLUME_DB := -13.0                  ## the rally is background sound
const START_PLAIN := ["Padel? 🎾", "Quick padel game?", "Loser gets the coffee 🎾"]
const START_RACKET := ["Padel? My {r} is warmed up 🎾", "Quick game? I brought the {n} 😎", "Padel? My {r} never misses."]
const REPLY_PLAIN := ["You're on!", "Bring it 🎾", "One set, then back to work."]
const REPLY_OWN := ["My {r} never misses 🎾", "{r} vs {o}. Bring it!", "You're on. The {n} is ready."]
const REPLY_ENVY := ["A {o}?! I'm playing with the house racket…", "No fair, you bought a real racket!",
	"You're on! Even with the house racket."]
const GLASS_LINES := ["The glass saved me!", "Off the glass 😮", "Nice wall!"]
const POINT_PLAIN := ["{s}", "{s} 🎾", "Point! {s}", "Vamos! {s}"]
const POINT_RACKET := ["{r}! {s}", "That's the {r} 🎾 {s}", "{k}! {s}"]
const WIN_PLAIN := ["GG! {s} 🎾", "Court is mine 😎", "Too easy. {s}", "Vamos! 🎾"]
const WIN_RACKET := ["GG! My {r} never misses 🎾", "{s}. Thank you, {n} 😎", "Vamos! {r} power 🎾"]
const LOSE_ENVY := ["No fair, that's a {o}!", "I need a {o}. Shop, here I come.", "House racket. Not my fault."]
const LOSE_WORSE := ["My {r} let me down.", "Time to upgrade from the {n}…"]
const LOSE_RACKET := ["Even my {r} couldn't save that.", "Rematch later."]
const LOSE_PLAIN := ["Rematch later.", "The glass hates me.", "I let you win.", "The net moved!"]

var director: OfficeDirector
var office: Office
var court: Dictionary = {}                ## {x, y, z (the net), ends: [z, z], back: [z, z]}, {} without a court
var _g: Dictionary = {}                   ## the game now (see start), {} when none
var _n := 0                               ## games so far: a game's id, so a late timer knows its game is over
var _ball: MeshInstance3D
var _rk: Array = [null, null]             ## the rackets in the players' hands
var _props: Array[Node3D] = []            ## the court's own rackets and ball, hidden while a game is on


func setup(d: OfficeDirector) -> void:
	director = d
	office = d.office
	name = "Padel"
	court = court_of(office.room("court"))
	if court.is_empty():
		return
	var room := office.room("court")
	for id: Variant in room.get("props_hidden_in_game", []):
		var n := office.floors_root.find_child(String(id), true, false) as Node3D if office.floors_root else null
		if n != null:
			_props.append(n)
	_ball = MeshInstance3D.new()
	_ball.name = "Ball"
	var sm := SphereMesh.new()
	sm.radius = BR
	sm.height = BR * 2.0
	sm.radial_segments = 14
	sm.rings = 8
	_ball.mesh = sm
	var m := StandardMaterial3D.new()
	m.albedo_color = Color("dff23f")
	m.roughness = 0.6
	m.emission_enabled = true
	m.emission = Color("dff23f")
	m.emission_energy_multiplier = 0.18
	_ball.material_override = m
	_ball.visible = false
	add_child(_ball)


## The court's play lines from its room (layout rooms[].purpose "court"): its middle line (x), the net (z), where the
## two players stand (its two spots, else 2.2 m either side of the net) and the back glass at either end.
static func court_of(room: Dictionary) -> Dictionary:
	var b: Array = room.get("bounds", [])
	if b.size() != 2:
		return {}
	var x0 := minf(float(b[0][0]), float(b[1][0]))
	var x1 := maxf(float(b[0][0]), float(b[1][0]))
	var z0 := minf(float(b[0][2]), float(b[1][2]))
	var z1 := maxf(float(b[0][2]), float(b[1][2]))
	var net := room.get("net", {}) as Dictionary if room.get("net") is Dictionary else {}
	var nz := float(net.get("z", (z0 + z1) * 0.5))
	var x := (x0 + x1) * 0.5
	var ends := [nz - 2.2, nz + 2.2]
	var spots: Array = room.get("spots", [])
	if spots.size() >= 2 and spots[0] is Array and spots[1] is Array:
		x = float(spots[0][0])
		ends = [minf(float(spots[0][2]), float(spots[1][2])), maxf(float(spots[0][2]), float(spots[1][2]))]
	return {"x": x, "y": minf(float(b[0][1]), float(b[1][1])), "z": nz, "ends": ends, "back": [z0 + 0.06, z1 - 0.06],
		"half_w": (x1 - x0) * 0.5}


func has_court() -> bool:
	return not court.is_empty()


## A game is on (or its players are on their way).
func on() -> bool:
	return not _g.is_empty()


func playing(id: String) -> bool:
	return not _g.is_empty() and (_g["ids"] as Array).has(id)


## The score now ([0, 0] without a game), for checks.
func score() -> Array:
	return (_g["pts"] as Array).duplicate() if not _g.is_empty() else [0, 0]


## Starts a game: `a` asks `b` (else someone else free, picked at random). False when there is no court, a game is
## on, or either is not free. A game of the office's life (`life`) is between the two it names, who stay in the life:
## nobody is claimed, and nobody walks home after it. Its two stand at their ends already (the life's court places,
## `a` at the first end), so it starts where they stand, with no walk on: the life's walks stay the life's own, at most
## OfficeLife.WALK_MOST at once. False when either is not at their end.
func start(a: String, b := "", life := false) -> bool:
	if court.is_empty() or not _g.is_empty() or not director.can_swing(a):
		return false
	if life and (b.is_empty() or b == a or not director.can_swing(b)):
		return false
	if b.is_empty() or b == a or not director.can_swing(b):
		var free := director.padel_partners(a)
		if free.is_empty():
			return false
		b = free.pick_random()
	if not life:
		director.trip_used(b)
	var ca: OfficeCharacter = office.characters.get(a)
	var cb: OfficeCharacter = office.characters.get(b)
	if ca == null or cb == null:
		return false
	if life and not (_at_end(ca, 0) and _at_end(cb, 1)):
		return false
	_n += 1
	var g := {
		"n": _n, "P": [ca, cb], "ids": [a, b], "ready": 0, "pts": [0, 0], "ph": "walk", "t": 0.0,
		"serve": randi() % 2, "hit": {}, "left": 0, "speed": 1.0, "rk": [gear_of(a), gear_of(b)], "swing": [-1.0, -1.0],
		"life": life,
	}
	_g = g
	if not life:
		director.claim(a)
		director.claim(b)
	for i in 2:
		_make_racket(i, g["rk"][i])
		if life:
			_ready_at_end(g)
		else:
			_walk_on(g, i)
	var ra: Dictionary = g["rk"][0]
	var rb: Dictionary = g["rk"][1]
	if Feed.feature("ambient_banter", true):   # the office's canned lines (spec/docs/model.md, "Scenes")
		_say(g, ca, _line(START_RACKET if owns(ra) else START_PLAIN, ra), 2.6)
		_later(g, 1.1, func() -> void:
			var lines: Array = REPLY_OWN if owns(rb) else (REPLY_ENVY if owns(ra) else REPLY_PLAIN)
			_say(g, cb, _line(lines, rb, ra), 2.6))
	Bench.trace("padel start %s %s" % [a, b])
	return true


## A line of the game: in a game of the office's life, only where its bubble covers the name of nobody who works
## (OfficeLife.may_say).
func _say(g: Dictionary, c: OfficeCharacter, text: String, secs: float) -> void:
	if bool(g.get("life", false)) and director.life != null and not director.life.may_say(c, text):
		return
	c.say(text, secs)


## The director's word: a real event for a player calls the game off; both go back to their desks.
func call_off() -> void:
	_end(true)


## A player's racket in the lounge: the best one they own from the shop (by its edge), else the house racket.
static func gear_of(id: String) -> Dictionary:
	var shop: Dictionary = Feed.snapshot.get("shop", {}) if typeof(Feed.snapshot.get("shop")) == TYPE_DICTIONARY else {}
	var inv: Dictionary = (shop.get("inventory", {}) as Dictionary).get(id, {})
	return PadelGear.build(inv.get("owned", []), PadelGear.catalog(shop.get("catalog", [])))


static func owns(g: Dictionary) -> bool:
	return String(g.get("id", "club")) != "club"


## The chance that the first player wins a point: 50 % plus the edge of their racket minus the other's, 20-80 %.
static func point_odds(g0: Dictionary, g1: Dictionary) -> float:
	return clampf(0.5 + (float(g0.get("edge", 0)) - float(g1.get("edge", 0))) / 100.0, 0.2, 0.8)


# --- the game --------------------------------------------------------------------------------------------------------------

func _walk_on(g: Dictionary, i: int) -> void:
	var c: OfficeCharacter = g["P"][i]
	var to := Vector3(float(court.x) + randf_range(-0.3, 0.3), float(court.y), float(court.ends[i]))
	if not await director.walk_to(c, to):
		if _g.get("n") == g["n"]:
			_end(true)
		return
	if _g.get("n") != g["n"]:
		return
	if Vector2(c.global_position.x - to.x, c.global_position.z - to.z).length() > 0.7:
		_end(true)   # another scene took them elsewhere on the way
		return
	_ready_at_end(g)


## A player stands at their end: when both do, the game begins.
func _ready_at_end(g: Dictionary) -> void:
	g["ready"] = int(g["ready"]) + 1
	if int(g["ready"]) == 2:
		g["ph"] = "play"
		_props_on(true)
		_later(g, 0.8, func() -> void: _serve(g))


## At end i of the court: on its baseline, up to 1.2 m from its middle (a game's receiver slides up to 1.1 m along it,
## and the next game of the life starts where the last one left them).
func _at_end(c: OfficeCharacter, i: int) -> bool:
	return absf(c.global_position.x - float(court.x)) <= 1.2 and absf(c.global_position.z - float(court.ends[i])) <= 0.7


func _serve(g: Dictionary) -> void:
	# the unreturned ball wins for its hitter: shot n is by (serve + n) % 2, and shot `left` is missed, so its
	# parity picks the point's winner, drawn first from the rackets' odds
	var w := 0 if randf() < point_odds(g["rk"][0], g["rk"][1]) else 1
	var n := randi_range(2, 9)
	if (int(g["serve"]) + n) % 2 != w:
		n += 1 if n < 9 else -1
	g["left"] = n
	g["speed"] = 1.0
	_launch(g, int(g["serve"]), true)


## One shot by player i: over the net to a bounce on the other's side, then up to their racket, or first into the
## back glass and out again; the last of a rally is missed and falls.
func _launch(g: Dictionary, i: int, swing: bool) -> void:
	var a: OfficeCharacter = g["P"][i]
	var r: OfficeCharacter = g["P"][1 - i]
	var dir := 1.0 if i == 0 else -1.0
	var y0 := float(court.y)
	var back: Array = court.back
	if swing:
		_swing(g, i)
	var p0 := a.hand_position()
	p0.y = maxf(p0.y, y0 + 0.45)
	p0.z = clampf(p0.z, float(back[0]) + 0.3, float(back[1]) - 0.3)
	var tx := float(court.x) + randf_range(-0.9, 0.9)
	var rh := r.hand_position()
	var off := rh.x - r.global_position.x
	var miss := int(g["left"]) <= 0
	var glass := not miss and randf() < 0.35
	var rz := r.global_position.z
	var hy := maxf(rh.y, y0 + 0.45)
	var pb := Vector3(p0.x + (tx - p0.x) * 0.75, y0 + BR,
		rz + dir * randf_range(0.05, 0.3) if glass else float(court.z) + dir * randf_range(0.9, 1.7))
	var pg: Variant = null
	if glass:
		pg = Vector3(tx + randf_range(-0.2, 0.2), y0 + randf_range(0.55, 0.85), float(back[1] if i == 0 else back[0]))
	var p1 := Vector3(tx, hy, rz - dir * 0.3)
	var sp := minf(1.5, float(g["speed"]) * 1.05)
	g["speed"] = sp
	g["hit"] = {"i": i, "t": 0.0, "p0": p0, "pb": pb, "pg": pg, "p1": p1, "d1": 0.62 / sp, "dg": 0.26 / sp,
		"d2": (0.36 if glass else 0.34) / sp, "miss": miss, "sw": false, "bounced": false, "glassed": false,
		"rx": clampf(tx - off, float(court.x) - 1.1, float(court.x) + 1.1)}
	var h: Dictionary = g["hit"]
	if glass and randf() < 0.3:
		_later(g, 0.9, func() -> void:
			if is_same(g["hit"], h) and Feed.feature("ambient_banter", true):
				_say(g, r, GLASS_LINES.pick_random(), 2.0))
	_sound("pd_hit", 1.15 if swing else 1.0)


func _swing(g: Dictionary, i: int) -> void:
	(g["P"][i] as OfficeCharacter).do_act("pong", 0.32)
	g["swing"][i] = 0.0


func _point(g: Dictionary, w: int) -> void:
	g["pts"][w] = int(g["pts"][w]) + 1
	g["hit"] = {}
	g["ph"] = "pause"
	var s := "%d–%d" % [int(g["pts"][0]), int(g["pts"][1])]
	var cw: OfficeCharacter = g["P"][w]
	var rw: Dictionary = g["rk"][w]
	Bench.trace("padel point %s %s" % [g["ids"][w], s])
	if int(g["pts"][w]) >= TO:
		var cl: OfficeCharacter = g["P"][1 - w]
		var rl: Dictionary = g["rk"][1 - w]
		cw.do_act("cheer", 1.3)
		var talk := Feed.feature("ambient_banter", true)
		if talk:
			_say(g, cw, _line(WIN_RACKET if owns(rw) else WIN_PLAIN, rw, {}, s), 2.6)
		_sound("pd_win", 1.0)
		_later(g, 0.9, func() -> void:
			cl.do_act("grump", 1.2)
			if not talk:
				return
			var lines: Array = LOSE_ENVY if owns(rw) and not owns(rl) else (LOSE_WORSE if owns(rl) and owns(rw)
				and int(rl.get("edge", 0)) < int(rw.get("edge", 0)) else (LOSE_RACKET if owns(rl) else LOSE_PLAIN))
			_say(g, cl, _line(lines, rl, rw), 2.6))
		_later(g, 2.8, func() -> void: _end(true))
		return
	if Feed.feature("ambient_banter", true):
		var lines: Array = POINT_RACKET if owns(rw) and randf() < 0.4 else POINT_PLAIN
		_say(g, cw, _line(lines, rw, {}, s), 1.6)
	_sound("pd_point", 1.0)
	g["serve"] = 1 - int(g["serve"])
	_later(g, 1.5, func() -> void:
		g["ph"] = "play"
		_serve(g))


func _process(delta: float) -> void:
	if _g.is_empty():
		return
	var g := _g
	g["t"] = float(g["t"]) + delta
	for i in 2:
		var c: OfficeCharacter = g["P"][i]
		if not is_instance_valid(c) or not c.is_inside_tree() or office.characters.get(g["ids"][i]) != c:
			_end(false)
			return
	if g["ph"] == "walk":
		if float(g["t"]) > 30.0:
			_end(true)   # they never both got there
		return
	for i in 2:
		var c: OfficeCharacter = g["P"][i]
		var hit := director.smack != null and director.smack.busy(c.person_id)
		if hit or c.is_walking() or c.asleep or director.is_shopping(c.person_id) or not director.is_awake(c.person_id):
			_end(not hit and not c.is_walking())
			return
	var h: Dictionary = g["hit"]
	if not h.is_empty():
		_fly(g, h, delta)
	for i in 2:
		_face(g, i, delta)
		_hold(g, i)


## The ball along its shot (the reference game's curves: an arc to the bounce, the glass, up to the racket).
func _fly(g: Dictionary, h: Dictionary, delta: float) -> void:
	h["t"] = float(h["t"]) + delta
	var t: float = h["t"]
	var r: OfficeCharacter = g["P"][1 - int(h["i"])]
	var d1: float = h["d1"]
	var dg: float = h["dg"] if h["pg"] != null else 0.0
	var d2: float = h["d2"]
	var y0 := float(court.y)
	# the receiver slides along the baseline to meet the ball
	r.global_position.x += (float(h["rx"]) - r.global_position.x) * minf(1.0, delta * 5.0)
	var b := _ball.global_position
	if t < d1:
		var u := t / d1
		b = (h["p0"] as Vector3).lerp(h["pb"], u)
		b.y += sin(u * PI) * 0.55
	elif h["pg"] != null and t < d1 + dg:
		if not h["bounced"]:
			h["bounced"] = true
			_sound("pd_hit", 0.62)
		b = (h["pb"] as Vector3).lerp(h["pg"], (t - d1) / dg)
	elif t < d1 + dg + d2 or h["miss"]:
		var from: Vector3 = h["pg"] if h["pg"] != null else h["pb"]
		var u := (t - d1 - dg) / d2
		if not h["bounced"]:
			h["bounced"] = true
			_sound("pd_hit", 0.62)
		if h["pg"] != null and not h["glassed"]:
			h["glassed"] = true
			_sound("pd_glass", 1.0)
		if not h["sw"] and u > (0.95 if h["miss"] else 0.45):
			h["sw"] = true
			_swing(g, 1 - int(h["i"]))
		b = from.lerp(h["p1"], u)
		b.y += sin(minf(u, 1.0) * PI) * (0.12 if h["pg"] != null else 0.3) - ((u - 1.0) * (u - 1.0) * 4.0 if u > 1.0 else 0.0)
		b.z = clampf(b.z, float(court.back[0]) + BR, float(court.back[1]) - BR)
		if h["miss"] and b.y < y0 + BR:
			b.y = y0 + BR
			_ball.global_position = b
			_point(g, int(h["i"]))
			return
	else:
		g["left"] = int(g["left"]) - 1
		_launch(g, 1 - int(h["i"]), false)
		return
	_ball.global_position = b


## A player turns to face the other.
func _face(g: Dictionary, i: int, delta: float) -> void:
	var c: OfficeCharacter = g["P"][i]
	var o: OfficeCharacter = g["P"][1 - i]
	var d := o.global_position - c.global_position
	if Vector2(d.x, d.z).length() > 0.05:
		c.rotation.y = lerp_angle(c.rotation.y, atan2(d.x, d.z), minf(1.0, delta * 8.0))
	if float(g["swing"][i]) >= 0.0:
		g["swing"][i] = float(g["swing"][i]) + delta


## The racket in the hand (the reference game's hold): the grip at the hand, the handle on along the forearm, the
## head up and out toward the other player, tipping forward through the swing.
func _hold(g: Dictionary, i: int) -> void:
	var rk: Node3D = _rk[i]
	if rk == null:
		return
	var c: OfficeCharacter = g["P"][i]
	var o: OfficeCharacter = g["P"][1 - i]
	var hp := c.hand_position()
	var fa := hp - _elbow(c, hp)
	fa = fa.normalized() if fa.length_squared() > 1e-8 else Vector3.DOWN
	var f := o.global_position - c.global_position
	f.y = 0.0
	f = f.normalized() if f.length_squared() > 1e-6 else Vector3(sin(c.rotation.y), 0, cos(c.rotation.y))
	var side := Vector3.UP.cross(f)
	var sw := float(g["swing"][i])
	var u := sin(clampf(sw / 0.32, 0.0, 1.0) * PI) if sw >= 0.0 and sw < 0.32 else 0.0
	var y := (fa * 0.4 + Vector3.UP * (0.95 - 0.15 * u) + f * (0.35 + 0.65 * u) - side * 0.15).normalized()
	var z := f + side * 0.3 + Vector3.UP * (0.35 * u)
	z -= y * z.dot(y)
	if z.length_squared() < 0.04:
		z = side.cross(y)
	z = z.normalized()
	var x := y.cross(z).normalized()
	var s := RACKET_SCALE
	rk.global_transform = Transform3D(Basis(x * s, y * s, z * s), hp - y * (GRIP * s))
	rk.visible = true


## The elbow (or the shoulder) of the racket arm, for the forearm's line; a point over the hand without bones.
static func _elbow(c: OfficeCharacter, hp: Vector3) -> Vector3:
	var sk := c.skeleton
	if sk != null:
		for bone: String in ["armE", "armS"]:
			var bi := sk.find_bone(bone)
			if bi >= 0:
				return sk.global_transform * sk.get_bone_global_pose(bi).origin
	return hp + Vector3(0, 0.3, 0)


## The game is over (or off): the ball and rackets go, the court's own come back, and the players walk back to their
## desks (home) or stay where a scene that pulled them away put them. The life's players stay where they are: the
## life has them (the next game, or their next place), or the scene that called the game off does.
func _end(home: bool) -> void:
	var g := _g
	if g.is_empty():
		return
	_g = {}
	_props_on(false)
	for i in 2:
		var c: OfficeCharacter = g["P"][i]
		if not is_instance_valid(c) or not c.is_inside_tree() or office.characters.get(g["ids"][i]) != c:
			continue
		if c.act == "pong":
			c.stop_act()
		if bool(g.get("life", false)):
			continue
		var hit := director.smack != null and director.smack.busy(c.person_id)
		if home and not hit and not c.is_walking():
			director.send_home(c)
		elif not c.is_walking():
			director.release(c.person_id)
	Bench.trace("padel end %s %s" % [g["ids"], g["pts"]])


func _props_on(game: bool) -> void:
	if _ball != null:
		_ball.visible = game
	for i in 2:
		if _rk[i] != null:
			(_rk[i] as Node3D).visible = false if not game else (_rk[i] as Node3D).visible
	for p in _props:
		if is_instance_valid(p):
			p.visible = not game
	if not game:
		for i in 2:
			if _rk[i] != null and is_instance_valid(_rk[i]):
				(_rk[i] as Node).queue_free()
			_rk[i] = null


func _make_racket(i: int, gear: Dictionary) -> void:
	if _rk[i] != null and is_instance_valid(_rk[i]):
		(_rk[i] as Node).queue_free()
	var rk := PadelRacket.make(gear.get("face", Color("8a6a4a")), gear.get("rim", Color("e8d6bd")), false, String(gear.get("item", "")))
	rk.name = "Racket%d" % i
	rk.visible = false
	add_child(rk)
	_rk[i] = rk


## Runs `f` after `s` seconds, if this game is still on.
func _later(g: Dictionary, s: float, f: Callable) -> void:
	var n: int = g["n"]
	get_tree().create_timer(s).timeout.connect(func() -> void:
		if _g.get("n") == n:
			f.call())


func _sound(name_: String, pitch: float) -> void:
	Sfx.play(name_, pitch * randf_range(0.96, 1.04), VOLUME_DB)


## A line with the racket's words: {r} its brand (else its name), {n} its name, {o} the other's racket (else the house
## racket), {s} the score, {k} what it is good at (Power or Control). The rackets' names and brands are isolated
## (WorldWords.name_in): the line keeps its own direction.
static func _line(lines: Array, g: Dictionary, other: Dictionary = {}, s := "") -> String:
	var t: String = lines.pick_random()
	var brand := String(g.get("brand", ""))
	var o_brand := String(other.get("brand", ""))
	var name := String(g.get("name", "racket"))
	return WorldWords.sentence(t.replace("{r}", WorldWords.name_in(brand if not brand.is_empty() else name)) \
		.replace("{n}", WorldWords.name_in(name)) \
		.replace("{o}", WorldWords.name_in(o_brand if not o_brand.is_empty() else String(other.get("name", ""))) if owns(other) else "the house racket") \
		.replace("{s}", s).replace("{k}", "Power" if int(g.get("pow", 5)) >= int(g.get("ctl", 6)) else "Control"))
