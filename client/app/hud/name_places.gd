class_name NamePlaces
extends RefCounted
## Where the names over people's heads go when they would lie on each other: the names in a sport world (NamePills) and
## over the players of a match that is watched (SoccerTags). Each name has a place of its own, its middle over the head.
## A name that touches no other stays there. Of two that would touch, the one of who is farther away makes way: a little
## up, to the left or to the right, as near as it can, its own head still under it. Once a name has a place it keeps it
## while that place is free; it goes back, or to a nearer one, when there is room to spare there. It changes its side
## (side_of) once a second at most: while people walk past each other the two names may touch for a moment, they do not
## jump about. Nor does a name stand under someone else's speech bubble, which would hide it: it makes way for one as for
## a name that has its place, also from its own place and as the bubble moves with its speaker, and the speaker's own
## bubble is no matter; mine stays over its head whatever lies on it.
##
## When there is no room for all, the bots' names go first, then those of the people farthest away: the caller shows a
## dot, or the player's number, in their place. The ones that matter most (`must`: mine first, then the one at the ball,
## the one who is talking, the one pressed last) have the first choice and always stay.
##
## In each frame the caller says where every name on the screen would stand (of), then step() moves them. The places are
## looked at again only when something has changed, LOOK_S apart at least (at once when a bubble lies on a name that
## makes way for one: a person who starts to run gives no warning); in between every name glides to its place. It knows
## nothing of the world or its people, so a test can ask solve() about any crowd.

## One person's name: what the caller says of it, and where it goes.
class Name:
	var id := ""
	var box := Rect2()           ## over the head: where it stands when nothing is in its way
	var far := 0.0               ## how far from the camera the person is (m)
	var bot := false
	var must := 0                ## over 0: it matters more than the rest: it has its place before them (the highest
	                             ## first: mine, which never makes way then), and stays a name whatever the room
	var shift := Vector2.ZERO    ## how far from `box` it stands now
	var here := 1.0              ## 1: the name shows; 0: there is no room for it; between: it comes or goes
	# where it goes (solve)
	var off := Vector2.ZERO      ## how far from `box` its place is
	var named := true            ## false: there is no room for it
	var since := -INF            ## when it last changed its side, went or came back (s)
	var speed := Vector2.ZERO    ## how fast `box` moves on the screen, a second
	var _rank := 0.0             ## `far`, as of the last time it changed by FAR_STEP
	var _first := false          ## it found no room in its turn: now it goes before the others
	# from frame to frame (step)
	var _new := true             ## it just came on to the screen, or jumped there: it does not glide to its place
	var _frame := -1
	var _glide := Vector2.ZERO   ## how fast `shift` changes, a second
	var _was := Rect2()          ## `box` a frame ago,
	var _seen := Rect2()         ## and when the places were last looked at,
	var _seen_speed := Vector2.ZERO
	var _seen_must := 0

	## Its place.
	func at() -> Rect2:
		return Rect2(box.position + off, box.size)

	## Where it stands now, on its way there.
	func now() -> Rect2:
		return Rect2(box.position + shift.round(), box.size)

	## It went up: it has a point down to its head (draw_points).
	func is_up() -> bool:
		return here > 0.0 and shift.y <= -POINT_FROM


const GAP := 2.0           ## between two names
const TOUCH := 1.5         ## two names that lie on each other by less than this may stay
const ROOM := 10.0         ## the room to spare that a name needs to go back, or to a nearer place
const NEARER := 8.0        ## and how much nearer that place must be
const UNDER := 6.0         ## a name's ends stay this far past its head
const ROWS := 2.5          ## how far up a person's name may go, in names; a bot's, one that must stay
const ROWS_BOT := 1.5
const ROWS_MUST := 4.0
const ROWS_DOWN := 1.0     ## and how far down, over the face: only a person's, when nothing else is free
const DOWN := 3.0          ## so a way down counts this many times
const HOLD_S := 1.0        ## a name keeps its side for this long
const SOON_S := 0.2        ## two names that will touch this soon make way now: the way takes a moment
const AHEAD_S := 0.6       ## a new place is free now and for this long, as the people walk now
const FAR_STEP := 0.7      ## who is nearer changes only with this much (m)
const TRIES := 4           ## how often the names are placed anew, the ones without room first
const STICK := 0.5         ## what a way from the place it has now costs, against one from its own place
const IN_THE_WAY := 14.0   ## what it costs to stand on something that may go again: another name's place, a card
const LOOK_S := 0.1        ## the places are looked at this often at most,
const MOVED := 1.0         ## when a name's own place has moved this far (px)
const PACE := 12.0         ## or goes this much faster or slower (px a second)
const JUMP := 60.0         ## a name that goes this far in a frame (px),
const JUMP_PACE := 2500.0  ## and this fast (px a second), did not walk: the camera looks elsewhere now
const GLIDE_S := 0.14      ## a name is at its new place in about three times this
const FADE_S := 0.2        ## a name comes and goes in this long
const POINT_FROM := 5.0    ## a name that went up this far has a point down to its head,
const POINT_HALF := 0.16   ## half as wide as this at the name (names' heights)

var names: Dictionary = {}       ## id -> Name: who is on the screen
var _frame := 0
var _clock := 0.0
var _looked := -INF
var _again := INF                ## look again at this time, though nothing has changed: a name that had to wait may move
var _look := false


## The name of someone who is on the screen in this frame: the caller gives it its box, how far they are, and whether it
## is a bot's or one that matters most. A name that is not asked for in a frame is gone.
func of(id: String) -> Name:
	var n: Name = names.get(id)
	if n == null:
		n = Name.new()
		n.id = id
		names[id] = n
	n._frame = _frame
	return n


## A frame later: every name nearer to its place (with no time gone, for a picture of one moment: at its place).
## `screen`: what a name that makes way stays in; `soft`: gives the speech bubbles and the HUD's cards in this frame (as
## solve() takes them), each as [whose bubble it is, or "" for a card, the box].
func step(delta: float, screen: Rect2, soft := Callable()) -> void:
	_clock += delta
	var all: Array[Name] = []
	var fresh := false
	for id: String in names.keys():
		var n: Name = names[id]
		if n._frame != _frame:
			names.erase(id)
			_look = true
			continue
		all.append(n)
		var by := n.box.position - n._was.position
		if by.length() > maxf(JUMP, JUMP_PACE * delta) or delta <= 0.0:
			n._new = true
		if n._new:   # nothing to keep: a place as at the start
			n.speed = Vector2.ZERO
			n.off = Vector2.ZERO
			n.named = true
			n.since = -INF
			fresh = true
		else:
			n.speed = n.speed.lerp(by / delta, minf(1.0, delta * 10.0))
		n._was = n.box
		if n.must != n._seen_must or n.box.size != n._seen.size or n.box.position.distance_to(n._seen.position) >= MOVED \
				or n.speed.distance_to(n._seen_speed) > PACE:
			_look = true
	_frame += 1
	var boxes: Array[Array] = []
	if soft.is_valid():
		boxes.assign(soft.call())
	# someone else's bubble on a name that makes way for one (one that ran under it, or a bubble that came): at once
	var covered := false
	for n in all:
		if n.named and n.must == 0 and _under(n, n.at(), boxes):
			covered = true
			break
	if fresh or covered or _clock >= _again or (_look and _clock - _looked >= LOOK_S):
		_looked = _clock
		_look = false
		_again = INF
		solve(all, boxes, screen, _clock)
		for n in all:
			n._seen = n.box
			n._seen_speed = n.speed
			n._seen_must = n.must
			if _clock - n.since < HOLD_S:
				_again = minf(_again, n.since + HOLD_S)
	for n in all:
		if not n.named and n.here > 0.0 and (_under(n, n.at(), boxes) or _under(n, n.now(), boxes)):
			n.here = 0.0   # a name that goes under a bubble on its way out goes at once: the bubble would hide it
		_move(n, delta)


## Whether someone else's bubble (one of `soft`, as step() gets them) lies on `box`, a place of `n`'s.
static func _under(n: Name, box: Rect2, soft: Array[Array]) -> bool:
	for o: Array in soft:
		if o[0] != "" and o[0] != n.id and box.intersects(o[1]):
			return true
	return false


## A name glides to its place: it sets off and comes to rest softly (a spring that does not swing), and fades out and in.
static func _move(n: Name, delta: float) -> void:
	var to := 1.0 if n.named else 0.0
	if n._new:
		n._new = false
		n.shift = n.off
		n._glide = Vector2.ZERO
		n.here = to
		return
	n.here = move_toward(n.here, to, delta / FADE_S)
	if n.here <= 0.0:   # out of sight
		n.shift = n.off
		n._glide = Vector2.ZERO
	if n.shift == n.off and n._glide == Vector2.ZERO:
		return
	var w := 2.0 / GLIDE_S
	var x := w * delta
	var f := 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x)
	var gap := n.shift - n.off
	var go := (n._glide + gap * w) * delta
	n._glide = (n._glide - go * w) * f
	n.shift = n.off + (gap + go) * f
	if n.shift.distance_to(n.off) < 0.4 and n._glide.length() < 8.0:
		n.shift = n.off
		n._glide = Vector2.ZERO


## Draws the points of the names that went up (is_up), each from its name down to its head, with soft edges: they
## belong under the names. `names`: each as [its box as it stands, the point over its head, the colour]. Each triangle
## is a primitive of its own: the names draw again in every frame, and a set of triangles drawn anew would get new GL
## objects each time, which a phone's browser frees only later.
static func draw_points(on: CanvasItem, names: Array) -> void:
	for n: Array in names:
		var box: Rect2 = n[0]
		var head: Vector2 = n[1]
		var half := box.size.y * POINT_HALF
		var end := box.size.y * 0.5 + half   # the name's round ends
		var x := clampf(head.x, box.position.x + end, maxf(box.position.x + end, box.end.x - end))
		var a := Vector2(x - half, box.end.y - 1.0)
		var b := Vector2(x + half, box.end.y - 1.0)
		var p := [a, b, head, a - Vector2(1.0, 0.0), b + Vector2(1.0, 0.0), head + Vector2(0.0, 2.0)]
		var c: Color = n[2]
		var clear := Color(c, 0.0)
		# the point, then its soft edges
		for t: Array in [[0, 1, 2], [3, 0, 2], [3, 2, 5], [1, 4, 2], [4, 5, 2]]:
			on.draw_primitive(PackedVector2Array([p[t[0]], p[t[1]], p[t[2]]]),
				PackedColorArray([c if t[0] < 3 else clear, c if t[1] < 3 else clear, c if t[2] < 3 else clear]), PackedVector2Array())


# --- the places -------------------------------------------------------------------------------------------------------

## Gives each of `names` its place (off, named, since) at the time `now` (s). `soft` are the speech bubbles, which no name
## but their speaker's (and mine) stands under, and the cards, which a name does not move onto when it can go elsewhere:
## each as [whose bubble it is, or "" for a card, the box]; `screen` is what a name that makes way stays in.
static func solve(names: Array[Name], soft: Array[Array], screen: Rect2, now: float) -> void:
	var by_id := {}
	for n in names:
		if absf(n.far - n._rank) > FAR_STEP:
			n._rank = n.far
		by_id[n.id] = n
	var boxes: Array[Array] = []   # each also with how fast it moves: a bubble as its speaker's name
	for o: Array in soft:
		var whose: Name = by_id.get(o[0])
		boxes.append([o[0], o[1], whose.speed if whose != null else Vector2.ZERO])
	# One after the other: the ones that matter most, then the nearest people first, then the bots. Who finds no room
	# goes before the others in another try; the try that leaves the fewest without a name counts.
	var order := names.duplicate()
	var start := _state(order)
	var best: Array[Array] = []
	var fewest := INF
	for t in TRIES:
		order.sort_custom(_before)
		var without := _in_turn(order, boxes, screen, now)
		if without.size() < fewest:
			fewest = without.size()
			best = _state(order)
		if without.is_empty() or t == TRIES - 1:
			break
		_restore(start)
		for n: Name in without:
			n._first = true
	_restore(best)
	for n: Name in order:
		if n._first and not n.named:
			n.since = now   # for a second it does not try again
		n._first = false


static func _before(a: Name, b: Name) -> bool:
	if a.must != b.must:
		return a.must > b.must
	if a._first != b._first:
		return a._first
	if a.bot != b.bot:
		return b.bot
	return a._rank < b._rank if a._rank != b._rank else a.id < b.id


## The names one after the other, each clear of the ones before it. Returns the people who found no room.
static func _in_turn(order: Array, soft: Array[Array], screen: Rect2, now: float) -> Array[Name]:
	var taken: Array[Name] = []
	var without: Array[Name] = []
	for i in order.size():
		var n: Name = order[i]
		var waits := not n.named and now - n.since < HOLD_S
		if _place(n, taken, order.slice(i + 1), soft, screen, now):
			taken.append(n)
		elif not (n.bot or waits):
			without.append(n)
	return without


static func _state(names: Array) -> Array[Array]:
	var out: Array[Array] = []
	for n: Name in names:
		out.append([n, n.off, n.named, n.since])
	return out


static func _restore(state: Array[Array]) -> void:
	for s: Array in state:
		var n: Name = s[0]
		n.off = s[1]
		n.named = s[2]
		n.since = s[3]


## Gives one name its place, clear of the ones that have theirs (`taken`); false when there is none (it is only a dot
## now). `later`: the names that come after it.
static func _place(n: Name, taken: Array[Name], later: Array, soft: Array[Array], screen: Rect2, now: float) -> bool:
	var row := n.box.size.y + GAP
	var up := row * (ROWS_MUST if n.must > 0 else (ROWS_BOT if n.bot else ROWS))
	var down := 0.0 if n.bot and n.must == 0 else row * ROWS_DOWN
	var side := maxf(0.0, n.box.size.x * 0.5 - UNDER)
	# how far it may go: from its own place to the left and up, to the right and down
	var may := Rect2(-side, -up, side * 2.0, up + down)
	var reach := Rect2(n.box.position + may.position, n.box.size + may.size).grow(GAP + ROOM)
	var near: Array[Rect2] = []       # the names near it that have their place, as they stand now
	var soon: Array[Rect2] = []       # and over the way they go in the next moment
	var ahead: Array[Rect2] = []      # and in a little more than that
	for o in taken:
		var box := o.at()
		var by := o.speed - n.speed
		var way := box.merge(Rect2(box.position + by * AHEAD_S, box.size))
		if way.intersects(reach):
			near.append(box)
			soon.append(box.merge(Rect2(box.position + by * SOON_S, box.size)))
			ahead.append(way)
	var bubbles: Array[Rect2] = []    # the others' bubbles (but for mine) over the way they go in the next moment,
	var bubbles_ahead: Array[Rect2] = []   # and in a little more than that: not even touched
	for o: Array in soft:
		if o[0] != "" and o[0] != n.id and n.must < 2:
			var box: Rect2 = o[1]
			var by: Vector2 = (o[2] if o.size() > 2 else Vector2.ZERO) - n.speed
			var way := box.merge(Rect2(box.position + by * AHEAD_S, box.size))
			if way.intersects(reach):
				bubbles.append(box.merge(Rect2(box.position + by * SOON_S, box.size)))
				bubbles_ahead.append(way)
	var stays := n.named and may.grow(1.0).has_point(n.off) and not _meets(n.at().grow(-TOUCH), soon) \
			and not _meets(n.at(), bubbles)
	if stays and n.off == Vector2.ZERO:
		return true
	var loose: Array[Rect2] = []      # what may go again: the names that come later, at the places they have now
	for o: Name in later:
		if o.named and o.at().intersects(reach):
			loose.append(o.at())
	var cover: Array[Array] = []      # and the cards: [the box, what it costs to stand on it]
	for o: Array in soft:
		if o[0] == "" and (o[1] as Rect2).intersects(reach):
			cover.append([o[1], IN_THE_WAY])
	var held := now - n.since < HOLD_S
	var pushes := n.must > 0 or n._first
	if stays or not (n.named or pushes):
		# back to its own place, to a nearer one, or (a dot) to a name again: only with room to spare
		if held and not n.named:
			return false
		var all := ahead.duplicate()
		all.append_array(loose)
		all.append_array(bubbles_ahead)
		var nearer: Variant = _nearest(n, all, [], cover, may, screen, GAP + ROOM, _way(n.off) - NEARER if n.named else INF, held)
		if nearer != null:
			_go(n, nearer, now)
		return n.named
	held = held and n.named
	ahead.append_array(bubbles_ahead)
	near.append_array(bubbles)
	for list: Array[Rect2] in [ahead, near]:   # free for a moment to come, or at least now
		var to: Variant = _nearest(n, list, loose, cover, may, screen, GAP, INF, held)
		if to != null:
			_go(n, to, now)
			return true
	# (a name that changed its side a moment ago stays, also on another, until it may again; not under a bubble)
	if n.must > 0 or held and not _meets(n.at(), bubbles):
		n.named = true
		return true
	n.named = false
	n.off = Vector2.ZERO
	n.since = now
	return false


static func _go(n: Name, to: Vector2, now: float) -> void:
	if not n.named or side_of(to) != side_of(n.off):
		n.since = now
	n.named = true
	n.off = to


## How far a place is from a name's own: a way down counts more.
static func _way(off: Vector2) -> float:
	return Vector2(off.x, off.y * DOWN if off.y > 0.0 else off.y).length()


## The nearest place for a name (how far from its own), `room` away from all of `hard`, or null: its own, or over, under
## or beside what is in the way; within `may`, on the screen, and nearer than `most`. A place on one of `loose` counts
## as farther, and so does one on a card (`cover`; not its own place), and one far from the place it has now. With
## `held` it keeps to the side it is on.
static func _nearest(n: Name, hard: Array, loose: Array, cover: Array[Array], may: Rect2, screen: Rect2, room: float,
		most: float, held: bool) -> Variant:
	var xs := PackedFloat32Array([0.0, n.off.x])
	var ys := PackedFloat32Array([0.0, n.off.y])
	for list: Array in [hard, loose, cover.map(func(o: Array) -> Rect2: return o[0])]:
		for o: Rect2 in list:
			for x: float in [o.position.x - n.box.end.x - room, o.end.x - n.box.position.x + room]:
				if x >= may.position.x and x <= may.end.x:
					xs.append(x)
			for y: float in [o.position.y - n.box.end.y - room, o.end.y - n.box.position.y + room]:
				if y >= may.position.y and y <= may.end.y:
					ys.append(y)
	# on the screen, or at least no farther out than its own place
	var lo := (screen.position - n.box.position).min(Vector2.ZERO)
	var hi := (screen.end - n.box.end).max(Vector2.ZERO)
	var on := side_of(n.off)
	var best: Variant = null
	var cost := INF
	for y in ys:
		for x in xs:
			var d := Vector2(x, y)
			var far := _way(d)
			var c := far + STICK * d.distance_to(n.off)
			if c >= cost or far >= most or x < lo.x or x > hi.x or y < lo.y or y > hi.y or (held and side_of(d) != on):
				continue
			var b := Rect2(n.box.position + d, n.box.size).grow(room - 0.01)
			if _meets(b, hard):
				continue
			for o: Rect2 in loose:
				if b.intersects(o):
					c += IN_THE_WAY
			if d != Vector2.ZERO:
				for o in cover:
					if b.intersects(o[0]):
						c += o[1]
			if c < cost:
				cost = c
				best = d
	return best


static func _meets(box: Rect2, others: Array) -> bool:
	for o: Rect2 in others:
		if box.intersects(o):
			return true
	return false


## The side of its own place that a name stands on: 0 its own place (or nearly), 1 up, 2 left, 3 right, 4 down.
static func side_of(off: Vector2) -> int:
	if off.length_squared() < 9.0:
		return 0
	if absf(off.y) >= absf(off.x):
		return 1 if off.y < 0.0 else 4
	return 2 if off.x < 0.0 else 3
