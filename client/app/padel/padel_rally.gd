class_name PadelRally
extends RefCounted
## One point of a world match, drawn from its timeline moment (spec/docs/matches.md, "The padel timeline"): the
## shots of a 2v2 rally that fits the moment: `shots` shots, the serve first, ending as `how` says (a clean winner, a
## smash, a volley, or an error into the net or out) by `by`. The same moment and seed draw the same rally.
##
## Positions are in the court's own frame, in metres: x across (+x is the home side's right), y up, z along the
## length (+z is the home half, -z the away half), the net at z = 0 (spec/docs/packs.md, "The padel club layout").
## The serving side takes the net after the serve and volleys; the other side plays from the back, after the
## bounce, often off the back glass, and lobs.

## A stretch of the ball's flight: from `a` to `b` (court frame) between t0 and t1, rising `apex` metres above
## the straight line at its middle.
class Arc:
	var t0 := 0.0
	var t1 := 0.0
	var a := Vector3.ZERO
	var b := Vector3.ZERO
	var apex := 0.0

	func at(t: float) -> Vector3:
		var s := clampf((t - t0) / maxf(0.0001, t1 - t0), 0.0, 1.0)
		var p := a.lerp(b, s)
		p.y += 4.0 * apex * s * (1.0 - s)
		return p


var length := 17.4          ## the court's length (z), metres
var width := 8.7            ## its width (x)
var net_h := 0.77
var service := 6.05         ## the service line, from the net
var arcs: Array[Arc] = []
## the swings: {t, by, kind ("serve", "drive", "lob", "volley", "smash", "error"), at: Vector3}
var hits: Array[Dictionary] = []
## where the ball touches the ground or the glass: {t, at, glass}
var bounces: Array[Dictionary] = []
## id -> Array of [t, Vector3] keyframes (on the ground); between them players move smoothly
var tracks: Dictionary = {}
var serve_t := 0.0          ## when the server hits the serve
var end_t := 0.0            ## when the rally is over (the point is won)
var ball_gone_t := 0.0      ## when the ball stops being drawn
var winner_side := ""
var how := ""
var by := ""
var server := ""
var ok := false             ## the moment had what a rally needs (a server and two sides)

var _rng := RandomNumberGenerator.new()
var _side := {}             ## id -> "home" / "away"
var _half := {}             ## id -> 1.0 (its side's right half) or -1.0
var _team := {"home": [], "away": []}


## The rally of point moment `mo` (moment index `i`) of timeline `tl`, in a court of these play lines (a layout's
## `courts` entry; the defaults are the padel club's). `seed` makes the random parts (where balls land, which
## shots) repeatable.
static func make(tl: PadelTimeline, i: int, court: Dictionary = {}, seed := 0) -> PadelRally:
	var r := PadelRally.new()
	r.length = float(court.get("length", r.length))
	r.width = float(court.get("width", r.width))
	r.net_h = float(court.get("net_height", r.net_h))
	r.service = float(court.get("service", r.service))
	if i < 0 or i >= tl.moments.size():
		return r
	var mo := tl.moments[i]
	var len := tl.moment_length(i)
	var before := tl.score_before(i)
	r._rng.seed = hash([seed, i, String(mo.get("serve", "")), int(mo.get("shots", 1)), String(mo.get("by", ""))])
	r._build(tl, mo, len, before)
	return r


func _build(tl: PadelTimeline, mo: Dictionary, len: float, before: Dictionary) -> void:
	server = String(mo.get("serve", ""))
	how = String(mo.get("how", "winner"))
	if how not in ["winner", "smash", "volley", "error"]:
		how = "winner"
	winner_side = String(mo.get("side", ""))
	by = String(mo.get("by", ""))
	for side: String in ["home", "away"]:
		for id: String in tl.side_players(side):
			_side[id] = side
			_team[side].append(id)
	if not _side.has(server) or (_team["home"] as Array).is_empty() or (_team["away"] as Array).is_empty():
		return
	ok = true
	var srv_side: String = _side[server]
	var rcv_side := _other(srv_side)
	if winner_side not in ["home", "away"]:
		winner_side = srv_side
	if not _side.has(by):
		by = server if how == "error" and int(mo.get("shots", 1)) <= 1 else _pick(_team[winner_side if how != "error" else _other(winner_side)])
	# the serve: from the right half on a game's even points, from the left on its odd ones (a tie-break counts
	# its points the same way); the receiver is the other side's player on the half across
	var pts: Variant = before.get("points", [0, 0])
	var n_before := int(pts[0]) + int(pts[1]) if pts is Array and (pts as Array).size() == 2 else 0
	var serve_half := 1.0 if n_before % 2 == 0 else -1.0
	var receiver := _player_on(rcv_side, "right" if serve_half > 0.0 else "left", tl)
	if int(mo.get("shots", 1)) == 2 and _side.get(by, "") == rcv_side:
		receiver = by   # a two-shot point is the return's: the one who returned it received the serve
	var srv_partner := _partner(server)
	var rcv_partner := _partner(receiver)
	_half[server] = serve_half
	if not srv_partner.is_empty():
		_half[srv_partner] = -serve_half
	_half[receiver] = serve_half
	if not rcv_partner.is_empty():
		_half[rcv_partner] = -serve_half
	var shots := maxi(1, int(mo.get("shots", 1)))
	# the last shot is the winner's (or, for an error, the loser's); sides take turns from the server's, so a
	# count that does not fit gets one more shot
	var last_side := winner_side if how != "error" else _other(winner_side)
	if _side.get(by, "") != last_side:
		by = _pick(_team[last_side])
	if ((shots - 1) % 2 == 0) != (last_side == srv_side):
		shots += 1
	if shots == 1 and how != "error" and how != "winner":
		how = "winner"   # one shot: an ace
	var win := PadelTimeline.rally_window(mo, len)
	var lead := float(win[0])
	var per := (float(win[1]) - lead) / float(maxi(1, int(mo.get("shots", 1))))
	per = (float(win[1]) - lead) / float(shots)
	serve_t = lead
	# where everyone starts: the server behind the service line, the partner at the net, the other side back
	var dz := {"home": 1.0, "away": -1.0}
	var start := {}
	start[server] = _court(srv_side, serve_half * 0.55, service + 0.7)
	if not srv_partner.is_empty():
		start[srv_partner] = _court(srv_side, -serve_half * 0.5, 2.9)
	start[receiver] = _court(rcv_side, serve_half * 0.5, length * 0.5 - 1.0)
	if not rcv_partner.is_empty():
		start[rcv_partner] = _court(rcv_side, -serve_half * 0.5, length * 0.5 - 1.6)
	for id: String in start:
		tracks[id] = [[0.0, start[id]]]
	# the shots: who hits each, where, and when
	var contacts: Array[Dictionary] = []   # {t, by, at: Vector3, kind}
	var hitter := server
	for k in shots:
		var t := lead + per * k
		var side: String = _side[hitter]
		var kind := "serve" if k == 0 else _kind_for(hitter, k, shots, srv_side)
		var at := _contact(hitter, kind, side, k, dz)
		contacts.append({"t": t, "by": hitter, "at": at, "kind": kind})
		# who hits next: on the other side, the player whose half the ball goes to (the receiver after the serve;
		# the last shot's maker for the shot before it)
		if k + 1 < shots:
			var other := _other(side)
			if k == 0:
				hitter = receiver
			elif k + 1 == shots - 1:
				hitter = by
			else:
				hitter = _pick(_team[other])
	# the ball between the contacts
	if shots == 1 and how == "error":
		_double_fault(contacts[0], lead, per, len)
	else:
		for k in shots - 1:
			_flight(contacts[k], contacts[k + 1], per)
		_last_flight(contacts[shots - 1], per, len)
	for c: Dictionary in contacts:
		hits.append({"t": c["t"], "by": c["by"], "kind": c["kind"], "at": c["at"]})
		_key(String(c["by"]), float(c["t"]), Vector3(c["at"].x, 0, c["at"].z))
	# after the serve the serving side moves in to the net; between shots players drift back to their places
	_formation(contacts, per, srv_side)
	end_t = minf(lead + per * shots, len)
	ball_gone_t = minf(len, maxf(end_t + 0.6, arcs[arcs.size() - 1].t1 if not arcs.is_empty() else end_t))
	for id: String in tracks:
		(tracks[id] as Array).sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))


## The kind of shot `k` by `who`: the net side volleys, the back side drives or lobs; the last shot is `how`.
func _kind_for(who: String, k: int, shots: int, srv_side: String) -> String:
	if k == shots - 1:
		match how:
			"smash":
				return "smash"
			"volley":
				return "volley"
			"error":
				return "error"
		return "volley" if _side[who] == srv_side and k >= 2 else "drive"
	if k == shots - 2 and how == "smash":
		return "lob"
	if _side[who] == srv_side and k >= 2:
		return "volley"
	return "lob" if _rng.randf() < 0.22 else "drive"


## Where `who` meets the ball for this kind of shot (court frame, the ball's height in y).
func _contact(who: String, kind: String, side: String, k: int, dz: Dictionary) -> Vector3:
	var half: float = _half.get(who, 1.0)
	var x := half * width * 0.25 + _rng.randf_range(-0.7, 0.7)
	match kind:
		"serve":
			return _court(side, half * 0.55, service + 0.7) + Vector3(0.25 * _sgn(side), 0.75, 0)
		"volley":
			return _court(side, 0, 0) + Vector3(_side_x(side, x), 1.05, _rng.randf_range(2.3, 3.4) * float(dz[side]))
		"smash":
			return _court(side, 0, 0) + Vector3(_side_x(side, x), 2.35, _rng.randf_range(3.0, 4.2) * float(dz[side]))
		"error":
			# an error is made where the player is: at the net for the net side, else at the back
			var deep := _is_back(who, k)
			return _court(side, 0, 0) + Vector3(_side_x(side, x), 1.0 if deep else 1.05,
				(_rng.randf_range(6.4, 7.6) if deep else _rng.randf_range(2.4, 3.2)) * float(dz[side]))
	# drives and lobs from the back
	return _court(side, 0, 0) + Vector3(_side_x(side, x), _rng.randf_range(0.7, 1.05), _rng.randf_range(6.3, 7.7) * float(dz[side]))


func _is_back(who: String, k: int) -> bool:
	for h: Dictionary in hits:
		if h["by"] == who:
			return absf((h["at"] as Vector3).z) > service - 0.5
	return k % 2 == 1   # the receiving side plays from the back


## The ball from one contact to the next: straight to a volley or a smash (no bounce), else a bounce in the
## receiving half, sometimes off the back glass, up to the next contact.
func _flight(from: Dictionary, to: Dictionary, per: float) -> void:
	var a: Vector3 = from["at"]
	var b: Vector3 = to["at"]
	var t0 := float(from["t"])
	var t1 := float(to["t"])
	var kind := String(from["kind"])
	var next_kind := String(to["kind"])
	if next_kind in ["volley", "smash"] or (next_kind == "error" and absf(b.z) < service - 0.5):
		_arc(t0, t1, a, b, 3.4 if kind == "lob" else (0.5 if kind == "serve" else 0.35))
		return
	var sz := signf(b.z)
	var glass := kind != "serve" and _rng.randf() < 0.45
	var land_z := sz * (_rng.randf_range(length * 0.5 - 2.6, length * 0.5 - 1.2) if glass else _rng.randf_range(service - 1.6, service + 0.4))
	if kind == "serve":
		land_z = sz * _rng.randf_range(service - 1.8, service - 0.4)   # in the service box across
	var land := Vector3(lerpf(a.x, b.x, 0.8), 0.0, land_z)
	var tb := t0 + (t1 - t0) * (0.5 if glass else 0.6)
	_arc(t0, tb, a, land, 3.0 if kind == "lob" else (0.55 if kind == "serve" else 0.45))
	bounces.append({"t": tb, "at": land, "glass": false})
	if glass:
		var wall := Vector3(lerpf(land.x, b.x, 0.5), _rng.randf_range(0.8, 1.5), sz * length * 0.5)
		var tg := tb + (t1 - tb) * 0.45
		_arc(tb, tg, land, wall, 0.35)
		bounces.append({"t": tg, "at": wall, "glass": true})
		_arc(tg, t1, wall, b, 0.25)
	else:
		_arc(tb, t1, land, b, 0.5)


## The last shot: it wins the point (past the other side, a smash out over the back, an angled volley) or it is the
## error (into the net, or out on the full).
func _last_flight(c: Dictionary, per: float, len: float) -> void:
	var a: Vector3 = c["at"]
	var t0 := float(c["t"])
	var side := "home" if a.z > 0.0 else "away"
	var away_z := -signf(a.z)                       ## the far half's sign
	var t1 := minf(t0 + per * 1.05, len - 0.05)
	var dur := t1 - t0
	match String(c["kind"]):
		"error":
			if _rng.randf() < 0.6:
				var n := Vector3(lerpf(a.x, 0.0, 0.3), net_h * _rng.randf_range(0.35, 0.8), 0.0)
				_arc(t0, t0 + dur * 0.7, a, n, 0.3)
				var drop := Vector3(n.x, 0.0, signf(a.z) * 0.5)
				_arc(t0 + dur * 0.7, t1, n, drop, 0.05)
				bounces.append({"t": t1, "at": drop, "glass": false})
			else:
				var wall := Vector3(lerpf(a.x, -a.x, 0.5), _rng.randf_range(1.4, 2.2), away_z * length * 0.5)
				_arc(t0, t0 + dur * 0.75, a, wall, 0.7)
				bounces.append({"t": t0 + dur * 0.75, "at": wall, "glass": true})
				_arc(t0 + dur * 0.75, t1 + 0.4, wall, Vector3(wall.x, 0.0, away_z * (length * 0.5 - 1.2)), 0.2)
		"smash":
			var land := Vector3(_rng.randf_range(-width * 0.3, width * 0.3), 0.0, away_z * _rng.randf_range(service - 1.0, service + 0.6))
			_arc(t0, t0 + dur * 0.4, a, land, 0.0)
			bounces.append({"t": t0 + dur * 0.4, "at": land, "glass": false})
			var out := Vector3(land.x * 1.2, 4.6, away_z * (length * 0.5 + 2.6))
			_arc(t0 + dur * 0.4, t1 + 0.5, land, out, 0.9)
		"volley":
			var sx := signf(a.x) if absf(a.x) > 0.3 else (1.0 if _rng.randf() < 0.5 else -1.0)
			var land := Vector3(sx * (width * 0.5 - 0.7), 0.0, away_z * _rng.randf_range(2.0, 3.4))
			_arc(t0, t0 + dur * 0.55, a, land, 0.12)
			bounces.append({"t": t0 + dur * 0.55, "at": land, "glass": false})
			var two := Vector3(sx * (width * 0.5 + 1.4), 0.0, away_z * _rng.randf_range(3.6, 4.8))
			_arc(t0 + dur * 0.55, t1 + 0.4, land, two, 0.35)
		_:
			# a clean winner: deep past the other side, off the back glass, and it dies
			var land := Vector3(_rng.randf_range(-width * 0.4, width * 0.4), 0.0, away_z * _rng.randf_range(length * 0.5 - 2.4, length * 0.5 - 1.0))
			_arc(t0, t0 + dur * 0.6, a, land, 0.8 if absf(a.z) > service else 0.4)
			bounces.append({"t": t0 + dur * 0.6, "at": land, "glass": false})
			var wall := Vector3(land.x, 0.5, away_z * length * 0.5)
			_arc(t0 + dur * 0.6, t1, land, wall, 0.3)
			bounces.append({"t": t1, "at": wall, "glass": true})
			_arc(t1, t1 + 0.45, wall, Vector3(wall.x, 0.0, away_z * (length * 0.5 - 0.9)), 0.15)
			bounces.append({"t": t1 + 0.45, "at": Vector3(wall.x, 0.0, away_z * (length * 0.5 - 0.9)), "glass": false})


## A double fault: two serves, each into the net.
func _double_fault(c: Dictionary, lead: float, per: float, len: float) -> void:
	var a: Vector3 = c["at"]
	var gap := clampf((len - lead) * 0.45, 0.35, 1.2)
	for k in 2:
		var t0 := maxf(0.05, lead - gap + gap * k) if k == 0 else lead
		var n := Vector3(lerpf(a.x, -a.x, 0.4), net_h * 0.5, 0.0)
		_arc(t0, t0 + gap * 0.5, a, n, 0.35)
		_arc(t0 + gap * 0.5, t0 + gap * 0.8, n, Vector3(n.x, 0.0, signf(a.z) * 0.4), 0.05)
		if k == 0:
			hits.append({"t": t0, "by": c["by"], "kind": "serve", "at": a})
	serve_t = maxf(0.05, lead - gap)


## Where the others are between shots: the serving side moves in to the net after the serve; a player who has hit
## goes back toward their place; the partner keeps the other half.
func _formation(contacts: Array[Dictionary], per: float, srv_side: String) -> void:
	for id: String in tracks:
		var side: String = _side[id]
		var half: float = _half.get(id, 1.0)
		var at_net := side == srv_side
		var home_z := 2.9 if at_net else length * 0.5 - 1.6
		var place := _court(side, half * 0.5, home_z)
		var mine: Array[float] = []
		for c: Dictionary in contacts:
			if c["by"] == id:
				mine.append(float(c["t"]))
		# the server runs in after the serve; the rest take their places soon after the start
		if id == server:
			_key(id, serve_t + per * 1.4, place)
		elif not mine.is_empty() and mine[0] > per * 1.2:
			_key(id, per * 0.6, place)
		for j in mine.size():
			var t := mine[j]
			var next_t := mine[j + 1] if j + 1 < mine.size() else INF
			if next_t - t > per * 2.2:
				_key(id, t + per * 0.9, place)
		# follow the ball sideways a little when not hitting
		for c: Dictionary in contacts:
			if c["by"] == id or _side[c["by"]] == side:
				continue
			var t := float(c["t"]) + per * 0.5
			if mine.any(func(m: float) -> bool: return absf(m - t) < per * 0.8):
				continue
			var x := lerpf(place.x, (c["at"] as Vector3).x, 0.25)
			_key(id, t, Vector3(x, 0, place.z))


## Moves hit `k` for a club that stands its players so their racket meets the ball, not their body (ClubMatch): the
## ball is met at `contact` (court frame; its flight to and from the hit, and a serve's toss, end and start there), and
## the hitter stands at `stand` (on the ground) for it, planted there from `plant_t` (seconds on the moment's clock)
## when they can run there by then from where they were, at most `speed` m/s at the run's fastest; else from as soon
## as they can. Their keys inside the plant go (the drift between shots), and a server waits there from the start. The
## rest stays: the same shots, times and bounces. (Only a club calls it: make draws the rally as it always has.)
func place_hit(k: int, contact: Vector3, stand: Vector3, plant_t: float, speed: float) -> void:
	if k < 0 or k >= hits.size():
		return
	var h: Dictionary = hits[k]
	var old: Vector3 = h["at"]
	for arc in arcs:
		if arc.a.is_equal_approx(old):
			arc.a = contact
		if arc.b.is_equal_approx(old):
			arc.b = contact
	for other: Dictionary in hits:
		if (other["at"] as Vector3).is_equal_approx(old):
			other["at"] = contact
	var t := float(h["t"])
	var place := Vector3(stand.x, 0.0, stand.z)
	var keys: Array = tracks.get(String(h["by"]), [])
	if String(h["kind"]) == "serve":
		for key: Array in keys:
			if float(key[0]) <= t:
				key[1] = place
		return
	var kept: Array = []
	var before: Array = []
	for key: Array in keys:
		if float(key[0]) <= plant_t:
			kept.append(key)
			before = key
		elif float(key[0]) > t:
			kept.append(key)
	kept.append([t, place])
	if not before.is_empty():
		# a smooth run (player_at) is at its fastest 1.5 times its mean speed
		var from_t := maxf(plant_t, float(before[0]) + 1.5 * (before[1] as Vector3).distance_to(place) / maxf(speed, 0.1))
		if from_t < t:
			kept.append([from_t, place])
	kept.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))
	tracks[String(h["by"])] = kept


## Lifts the ball over the net for a club that moved its contacts (place_hit): each flight from one half to the other
## passes at least `over` metres above the tape (net_h; the arc's y is the ball's lowest point, as a club draws it),
## its bulge raised only as much as that needs. A flight high enough already, a ball hit into the net (it ends at the
## net) and everything else stay: the contacts, times and bounces. (Only a club calls it, as for place_hit.)
func clear_net(over: float) -> void:
	for arc in arcs:
		if arc.a.z * arc.b.z >= 0.0:
			continue   # on one half, or to or from the net itself
		var u := arc.a.z / (arc.a.z - arc.b.z)   # where along it the ball is over the net
		var y := lerpf(arc.a.y, arc.b.y, u) + 4.0 * arc.apex * u * (1.0 - u)
		if y < net_h + over:
			arc.apex += (net_h + over - y) / (4.0 * u * (1.0 - u))


func _key(id: String, t: float, p: Vector3) -> void:
	if not tracks.has(id):
		tracks[id] = []
	(tracks[id] as Array).append([t, Vector3(p.x, 0.0, p.z)])


func _arc(t0: float, t1: float, a: Vector3, b: Vector3, apex: float) -> void:
	var arc := Arc.new()
	arc.t0 = t0
	arc.t1 = maxf(t1, t0 + 0.02)
	arc.a = a
	arc.b = b
	arc.apex = apex
	arcs.append(arc)


# --- reading it ------------------------------------------------------------------------------------------------------

## The ball at time t (seconds from the moment's start), court frame; null when not in play (before the serve's
## toss and after it has gone).
func ball_at(t: float) -> Variant:
	if arcs.is_empty() or t > ball_gone_t:
		return null
	if t < arcs[0].t0:
		# the toss before the serve: the ball drops from the hand and comes up to the racket
		var a := arcs[0].a
		var u := (arcs[0].t0 - t) / 0.45
		if u > 1.0:
			return null
		return Vector3(a.x, a.y + 0.25 * sin(u * PI) - 0.55 * u * (1.0 - u) * 2.0 + 0.1 * u, a.z)
	var before: Arc = null
	for arc in arcs:
		if t <= arc.t1:
			if t < arc.t0 and before != null and before.b.distance_to(arc.a) > 0.5:
				return null   # between two balls (a second serve): the first has gone, the next is in the hand
			return arc.at(maxf(t, arc.t0))
		before = arc
	return arcs[arcs.size() - 1].b


## Where player `id` stands at time t (court frame, on the ground).
func player_at(id: String, t: float) -> Variant:
	var keys: Array = tracks.get(id, [])
	if keys.is_empty():
		return null
	if t <= float(keys[0][0]):
		return keys[0][1]
	for j in range(1, keys.size()):
		var k1: Array = keys[j]
		if t <= float(k1[0]):
			var k0: Array = keys[j - 1]
			var u := (t - float(k0[0])) / maxf(0.0001, float(k1[0]) - float(k0[0]))
			u = u * u * (3.0 - 2.0 * u)
			return (k0[1] as Vector3).lerp(k1[1], u)
	return keys[keys.size() - 1][1]


## The players of this rally.
func ids() -> PackedStringArray:
	return PackedStringArray(tracks.keys())


func side_of(id: String) -> String:
	return String(_side.get(id, ""))


# --- helpers -------------------------------------------------------------------------------------------------------

## A point of a side's half: `across` is the share of the half-width to that side's right (+1 its right line), `d`
## the distance from the net.
func _court(side: String, across: float, d: float) -> Vector3:
	var s := 1.0 if side == "home" else -1.0
	return Vector3(s * across * width * 0.5, 0.0, s * d)


## An x on a side's own right/left, as that side sees it (home's right is +x, away's -x).
func _side_x(side: String, x: float) -> float:
	return x if side == "home" else -x


func _sgn(side: String) -> float:
	return 1.0 if side == "home" else -1.0


func _other(side: String) -> String:
	return "away" if side == "home" else "home"


func _partner(id: String) -> String:
	if not _side.has(id):
		return ""
	for p: String in _team[_side[id]]:
		if p != id:
			return p
	return ""


func _player_on(side: String, role: String, tl: PadelTimeline) -> String:
	for id: String in _team[side]:
		if String(tl.players.get(id, {}).get("role", "")) == role:
			return id
	return String((_team[side] as Array)[0])


func _pick(list: Array) -> String:
	if list.is_empty():
		return ""
	return String(list[_rng.randi() % list.size()])
