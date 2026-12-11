extends SceneTree
## Checks the walking routes (OfficeNav) on the default office: between every pair of desk seats, and from points
## in the rows between desks, no route passes through a desk (the web's lanes brush the edge of the second-row desks
## by 0.1 m, so a desk counts from 0.15 m inside its outline); routes upstairs take the stairs; without the upper
## floor nothing routes up there.
## After an import:
##   Godot --headless --path client --script res://tests/test_office_nav.gd

const LAYOUT := "res://packs/default/office/layout.json"

var checks := 0
var failed := 0
var desks: Array = []   ## [Rect2 of the desk top, floor height]


func _initialize() -> void:
	var layout: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(LAYOUT))
	for d: Dictionary in layout.get("desks", []):
		var p: Array = d["position"]
		var s: Array = d["size"]
		desks.append([Rect2(float(p[0]) - float(s[0]) / 2.0 + 0.15, float(p[2]) - float(s[2]) / 2.0 + 0.15,
			float(s[0]) - 0.3, float(s[2]) - 0.3), float(p[1])])
	var nav := OfficeNav.for_layout(layout, "res://packs/default")
	_ok(not nav.is_empty(), "the default layout has navigation data")
	var seats: Dictionary = {}
	for st: Dictionary in layout.get("seats", []):
		var p: Array = st["position"]
		seats[String(st["id"])] = Vector3(p[0], p[1], p[2])

	# every desk seat to every other desk seat
	var desk_seats := seats.keys().filter(func(id: String) -> bool: return id.begins_with("desk_"))
	for a: String in desk_seats:
		for b: String in desk_seats:
			if a != b:
				_clear(nav.route(seats[a], seats[b]), seats[a], "%s to %s" % [a, b])

	# points in the rows between desks (a visit stands next to someone), to seats and to each other
	var rows := [Vector3(-4.4, 0, -3.5), Vector3(0.9, 0, -0.2), Vector3(5.1, 0, 3.2), Vector3(-2.5, 0, 6.7), Vector3(3.0, 0, -1.7)]
	for p: Vector3 in rows:
		for b: String in ["desk_00", "desk_07", "desk_13"]:
			_clear(nav.route(p, seats[b]), p, "row point %s to %s" % [p, b])
			_clear(nav.route(seats[b], p), seats[b], "%s to row point %s" % [b, p])
	for p: Vector3 in rows:
		for q: Vector3 in rows:
			if p != q:
				_clear(nav.route(p, q), p, "row point %s to %s" % [p, q])

	# upstairs: by the stairs, and back
	var up := nav.route(seats["desk_05"], seats["meeting_a"])
	_ok(_passes(up, nav.point("stair_bottom")) and _passes(up, nav.point("stair_top")), "to the meeting room by the stairs")
	_clear(up, seats["desk_05"], "desk_05 to the meeting room")
	_eq(up[up.size() - 1], seats["meeting_a"], "the route ends at the meeting seat")
	var down := nav.route(seats["smoke_1"], seats["desk_12"])
	_ok(_passes(down, nav.point("stair_top")) and _passes(down, nav.point("stair_bottom")), "from the terrace down the stairs")
	_clear(down, seats["smoke_1"], "smoke_1 to desk_12")
	# the lounge wing round the stair foot, and the padel court through its side door
	var lounge := nav.route(seats["desk_00"], Vector3(11.5, 0, -4.0))
	_ok(_passes(lounge, nav.point("lane_7.4_4.8")) and _passes(lounge, nav.point("lounge_4.8")), "to the lounge round the stair foot")
	_clear(lounge, seats["desk_00"], "desk_00 to the lounge")
	var court := nav.route(seats["desk_03"], Vector3(14.0, 0, 3.0))
	_ok(_passes(court, nav.point("padel_door_s")) or _passes(court, nav.point("padel_door_n")), "onto the court through a side door")

	# upstairs: the corridor in front of the terrace's rope is reached along the corridor, never through the terrace
	for x in [10.2, 12.0, 13.8]:
		var rope := Vector3(x, 5.45, -3.0)
		var r := nav.route(seats["desk_00"], rope)
		_ok(_never(r, func(q: Vector3) -> bool: return q.y > 4.0 and q.x > 8.0 and q.z < -3.75),
			"to the rope at x %.1f without entering the terrace: %s" % [x, r])
		var back := nav.route(rope, seats["desk_00"])
		_ok(_never(back, func(q: Vector3) -> bool: return q.y > 4.0 and q.x > 8.0 and q.z < -3.75),
			"from the rope at x %.1f without entering the terrace: %s" % [x, back])
	# into the terrace through its gate, and into the meeting room through its door
	var terr := nav.route(seats["desk_03"], Vector3(12.0, 5.45, -5.0))
	_ok(_passes(terr, nav.point("corridor_terrace")) and _passes(terr, nav.point("inside_terrace")), "onto the terrace by its gate")
	var meet := nav.route(Vector3(12.0, 5.45, -3.0), seats["meeting_b"])
	_ok(_passes(meet, nav.point("inside_meeting")), "from the rope into the meeting room by its door")

	# an office that shows only the ground floor: nothing goes upstairs
	var ground_only := OfficeNav.for_layout(layout, "res://packs/default", PackedStringArray(["ground"]))
	_ok(not ground_only.has_point("stair_top") and not ground_only.has_point("seat_meeting_a"), "ground floor only: no upstairs points")
	_clear(ground_only.route(seats["desk_00"], seats["desk_15"]), seats["desk_00"], "ground floor only: desk_00 to desk_15")

	# no navigation data: a straight walk
	_eq(OfficeNav.new().route(Vector3.ZERO, Vector3(1, 0, 1)), PackedVector3Array([Vector3(1, 0, 1)]), "no data: straight")

	print("test_office_nav: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


## No segment of the route (from `start`) crosses a desk top on its floor (stairs excepted).
func _clear(route: PackedVector3Array, start: Vector3, what: String) -> void:
	checks += 1
	var prev := start
	for p in route:
		var n := maxi(2, int(prev.distance_to(p) / 0.05))
		for i in n + 1:
			var q := prev.lerp(p, float(i) / n)
			for d: Array in desks:
				if absf(q.y - float(d[1])) < 0.5 and (d[0] as Rect2).has_point(Vector2(q.x, q.z)):
					failed += 1
					printerr("FAIL %s: passes through a desk at (%.2f, %.2f): %s" % [what, q.x, q.z, route])
					return
		prev = p


## True when no point of the route (with its segments sampled every 5 cm) matches `bad`.
func _never(route: PackedVector3Array, bad: Callable) -> bool:
	for i in range(1, route.size()):
		var n := maxi(2, int(route[i - 1].distance_to(route[i]) / 0.05))
		for k in n + 1:
			if bad.call(route[i - 1].lerp(route[i], float(k) / n)):
				return false
	return route.is_empty() or not bad.call(route[0])


func _passes(route: PackedVector3Array, p: Vector3) -> bool:
	for q in route:
		if q.distance_to(p) < 0.05:
			return true
	return false


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, got, want])


func _ok(cond: bool, what: String) -> void:
	_eq(cond, true, what)
