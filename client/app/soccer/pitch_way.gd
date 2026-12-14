class_name PitchWay
extends RefCounted
## The ways on to the club's pitch and off it. A rail runs all round the pitch with no gate in it, and LED boards stand
## just inside it behind the goals and on the far side (client/tools/build_stadium.gd: RAIL, _boards); so whoever comes
## on or goes off hops over both, on the side of the pitch they are on: beside the goal, or clear of the dugouts and the
## tunnel. Outside the rail people take the ground's own routes (Office.route) as far as the strip along it; on the
## grass they go straight. Everything here is in the pitch's frame (SoccerWorld.to_pitch): metres, the centre spot at 0.
##   starts   from a place outside, the ways to the strip along the rail: worked out once
##   over     the shortest of them to a place on the grass: quick, for a place that moves (SoccerRunOn)
##   between  a way between two places, for someone who walks (SoccerWorld.route): to a place beside the field round its
##            corner, so nobody who does not play is on it

enum Edge { EAST, WEST, FAR, NEAR }

const RAIL := Vector2(16.8, 11.8)                 ## half the rail's length (x) and half its width (z)
const STRIP := [18.2, -18.2, -14.3, 13.0]         ## how far out the strip along each side goes that people walk along
const CORNER := Vector2(15.6, 10.4)               ## a way crosses the rail at most this far along it: clear of its corners
const DUGOUT := 7.4                               ## on the far side at least this far out: clear of the dugouts
const GOAL_X := [14.9, 16.1]                      ## a goal, from in front of its line to behind its net,
const GOAL_Z := 1.75                              ## and as far to each side as nobody runs through it
const FIELD := Vector2(15.0, 10.0)                ## half the field's length and half its width, to its lines
const BESIDE := 0.9                               ## who goes round it keeps this far out of them
const BOARDS := 9.9                               ## and crosses the rail this far along it at least: past the goal's boards
const ROUND := 1.1                                ## a way's corners are cut this far before and after them
const HOP_H := 1.12                               ## how high a hop is over the rail (its top bar is 0.95 m up)
const WALK_HOP := 1.5                             ## and how long for someone who walks (m)


## A way: its points, and how far along it the rail is (`over`, metres; -1: it does not cross it).
class Way:
	var points := PackedVector3Array()
	var over := -1.0


## Whether a place is on the pitch's side of the rail.
static func inside(p: Vector3) -> bool:
	return absf(p.x) < RAIL.x and absf(p.z) < RAIL.y


## The side of the rail a place outside it is beyond.
static func side_of(p: Vector3) -> Edge:
	if absf(p.x) - RAIL.x >= absf(p.z) - RAIL.y:
		return Edge.EAST if p.x > 0.0 else Edge.WEST
	return Edge.NEAR if p.z > 0.0 else Edge.FAR


## The ways from `from`, outside the rail, to the strip along its side, one for each stretch of it that may be crossed:
## [{points, least, most}], the stretch as places along the rail. `route` gives the ground's own ways ((from, to) -> the
## points after `from`); from a place in one of the `open` boxes (grass, where people stand about) it is straight over.
## From a place on the grass: the one way that starts there.
static func starts(from: Vector3, route: Callable, open: Array[AABB] = []) -> Array[Dictionary]:
	var res: Array[Dictionary] = []
	if inside(from):
		res.append({"points": PackedVector3Array([from])})
		return res
	var side := side_of(from)
	var straight := _on_strip(from, side) or open.any(func(b: AABB) -> bool: return b.has_point(from))
	for half: float in [-1.0, 1.0]:
		var most := (CORNER.y if side in [Edge.EAST, Edge.WEST] else CORNER.x) * half
		var least := GOAL_Z * half if side in [Edge.EAST, Edge.WEST] else (DUGOUT * half if side == Edge.FAR else 0.0)
		var points := PackedVector3Array([from])
		if not straight:
			var v := clampf(_along(from, side), minf(least, most), maxf(least, most))
			for p: Vector3 in route.call(from, _at(side, v, _rail(side) + signf(_rail(side)) * 0.95)):
				points.append(p)
				if _on_strip(p, side):
					break
		var last := points[points.size() - 1]
		if side == Edge.FAR and absf(last.x) < DUGOUT:
			points.append(Vector3(least, 0.0, last.z))   # past the dugouts first
		res.append({"points": points, "least": least, "most": most})
	return res


## The shortest way over the rail from one of these starts to `grass`, round this corner of the field (INF: straight).
static func over(from: Array[Dictionary], grass: Vector3, corner := Vector3.INF) -> Way:
	var best := Way.new()
	var shortest := INF
	for s in from:
		var points: PackedVector3Array = (s["points"] as PackedVector3Array).duplicate()
		var last := points[points.size() - 1]
		if not inside(last):
			if corner == Vector3.INF:
				points.append(_crossing(last, grass, float(s["least"]), float(s["most"])))
			else:
				points.append_array([_crossing(last, corner, BOARDS * signf(float(s["most"])), float(s["most"])), corner])
		points.append(grass)
		var long := length(points)
		if long < shortest:
			shortest = long
			best.points = points
	best.points = rounded(best.points)
	best.over = _rail_at(best.points)
	return best


## The way from `from` to `to`, one of them on the grass at least.
static func between(from: Vector3, to: Vector3, route: Callable, open: Array[AABB] = []) -> Way:
	if inside(to):
		return over(starts(from, route, open), to, _round(from, to))
	var w := over(starts(to, route, open), from, _round(to, from))   # off the grass: the same way as on to it, turned round
	w.points.reverse()
	w.over = _rail_at(w.points)
	return w


## The corner that somebody who walks from `from`, beyond a goal line, to a place beside a touchline goes round (INF: none).
static func _round(from: Vector3, beside: Vector3) -> Vector3:
	if absf(beside.z) <= FIELD.y or absf(beside.x) > FIELD.x or not side_of(from) in [Edge.EAST, Edge.WEST]:
		return Vector3.INF
	return Vector3((FIELD.x + BESIDE) * signf(from.x), 0.0, (FIELD.y + BESIDE) * signf(beside.z))


## Where a way from `last`, on the strip, to `grass` crosses the rail: where the straight line does, kept between `least`
## and `most` along the rail and, beside a goal, as far out as the rest of the way needs to pass it.
static func _crossing(last: Vector3, grass: Vector3, least: float, most: float) -> Vector3:
	var side := side_of(last)
	var rail := _rail(side)
	var from := _across(last, side)
	var to := _across(grass, side)
	var k := clampf((rail - from) / (to - from), 0.0, 1.0) if absf(to - from) > 0.001 else 1.0
	var v := lerpf(_along(last, side), _along(grass, side), k)
	if side in [Edge.EAST, Edge.WEST]:
		var z := _along(grass, side)
		var beside := least
		for x: float in GOAL_X:
			if signf(to) != signf(rail) or absf(to) < x - 0.2:   # it goes past this end of the goal
				var need := z + (beside - z) * (rail - to) / (signf(rail) * x - to)
				if signf(need) == signf(most) and absf(need) > absf(least):
					least = need
	return _at(side, clampf(v, minf(least, most), maxf(least, most)) if absf(least) < absf(most) else most, rail)


static func _rail(side: Edge) -> float:
	return [RAIL.x, -RAIL.x, -RAIL.y, RAIL.y][side]


static func _along(p: Vector3, side: Edge) -> float:
	return p.z if side in [Edge.EAST, Edge.WEST] else p.x


static func _across(p: Vector3, side: Edge) -> float:
	return p.x if side in [Edge.EAST, Edge.WEST] else p.z


static func _at(side: Edge, along_it: float, across: float) -> Vector3:
	return Vector3(across, 0.0, along_it) if side in [Edge.EAST, Edge.WEST] else Vector3(along_it, 0.0, across)


static func _on_strip(p: Vector3, side: Edge) -> bool:
	return p.y < 0.15 and side_of(p) == side and absf(_across(p, side)) <= absf(STRIP[side])


## How far along these points the rail is (-1: they do not cross it).
static func _rail_at(points: PackedVector3Array) -> float:
	var at := 0.0
	for i in range(1, points.size()):
		var a := points[i - 1]
		var b := points[i]
		if inside(a) != inside(b):
			var k := 0.0
			for step in 12:   # halving: a line from one side to the other crosses the rail once
				var m := k + pow(0.5, step + 1)
				if inside(a.lerp(b, m)) == inside(a):
					k = m
			return at + a.distance_to(b) * k
		at += a.distance_to(b)
	return -1.0


## The same points with their corners cut (ROUND before and after each, at most half the way to the next point).
static func rounded(points: PackedVector3Array) -> PackedVector3Array:
	if points.size() < 3:
		return points
	var res := PackedVector3Array([points[0]])
	for i in range(1, points.size() - 1):
		var p := points[i]
		var a := points[i - 1] - p
		var b := points[i + 1] - p
		if a.length() < 0.01 or b.length() < 0.01:
			continue
		var pa := p + a.normalized() * minf(ROUND, a.length() * 0.5)
		var pb := p + b.normalized() * minf(ROUND, b.length() * 0.5)
		for k: float in [0.0, 0.25, 0.5, 0.75, 1.0]:
			res.append(pa.lerp(p, k).lerp(p.lerp(pb, k), k))
	res.append(points[points.size() - 1])
	return res


static func length(points: PackedVector3Array) -> float:
	var at := 0.0
	for i in range(1, points.size()):
		at += points[i].distance_to(points[i - 1])
	return at


## The point `d` metres along the points.
static func along(points: PackedVector3Array, d: float) -> Vector3:
	for i in range(1, points.size()):
		var s := points[i].distance_to(points[i - 1])
		if d <= s:
			return points[i - 1].lerp(points[i], d / s) if s > 0.0001 else points[i]
		d -= s
	return points[points.size() - 1]


## How high a hop is `u` of the way from its start to its end (0 to 1; on the ground outside that).
static func hop(u: float) -> float:
	return 4.0 * HOP_H * u * (1.0 - u) if u > 0.0 and u < 1.0 else 0.0


## A way's points with the hop over the rail in their heights: for someone who walks along them, whose feet follow them
## (OfficeCharacter.walk_to).
static func hopped(w: Way) -> PackedVector3Array:
	if w.over < 0.0:
		return w.points
	var res := PackedVector3Array()
	var from := maxf(0.0, w.over - WALK_HOP * 0.5)
	var till := minf(length(w.points), w.over + WALK_HOP * 0.5)
	var at := 0.0
	var over := false
	for i in w.points.size():
		if i > 0:
			at += w.points[i].distance_to(w.points[i - 1])
		if at >= from and not over:
			over = true
			for k in 9:
				res.append(along(w.points, lerpf(from, till, k / 8.0)) + Vector3(0.0, hop(k / 8.0), 0.0))
		if at < from or at > till:
			res.append(w.points[i])
	return res
