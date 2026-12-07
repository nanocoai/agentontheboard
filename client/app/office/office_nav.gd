class_name OfficeNav
extends RefCounted
## Walking routes in the office, from the layout's navigation data (its "navigation" file in the layout pack): a
## graph of the desk lanes, the cross aisle, the seats, the lounge lane, the padel doors, the stairs and the rooms
## upstairs, searched with A*. A walk from or to a point off the graph first steps onto the nearest lane at its own
## depth (the ground's rule in the navigation data), so nobody walks through a desk; upstairs a point in the
## corridor joins the corridor and a point in a room joins that room (its doors lead out), so nobody walks through
## a wall or the terrace's rope. Without navigation data a walk is a straight line.

const SNAP_M := 0.3            ## a point this close to a graph node is that node
const UPPER_ABOVE_Y := 4.0     ## points higher than this are upstairs

var _astar := AStar3D.new()
var _ids: Dictionary = {}      ## node id -> AStar point id
var _pos: Dictionary = {}      ## node id -> Vector3
var _lanes_x := PackedFloat32Array()
var _lounge_x := INF           ## the lounge wing starts east of this x (ground floor)
var _lounge_lane_x := 0.0
var _court_x := INF            ## the padel court starts east of this x
var _front_z := INF            ## upstairs: rooms lie behind this z, the corridor in front of it
var _rooms: Array = []         ## upstairs rooms: [min Vector3, max Vector3], smallest first


## The routes for a layout (its navigation file, in the pack folder), keeping only the floors in `floors` (all when
## empty). Answers an empty router (straight walks) when the layout has no navigation data.
static func for_layout(layout: Dictionary, pack_dir: String, floors: PackedStringArray = PackedStringArray()) -> OfficeNav:
	var nav := OfficeNav.new()
	var file := String(layout.get("navigation", ""))
	if file.is_empty():
		return nav
	var data: Variant = null
	for path: String in [pack_dir.path_join("office").path_join(file), pack_dir.path_join(file)]:
		if FileAccess.file_exists(path):
			data = JSON.parse_string(FileAccess.get_file_as_string(path))
			break
	if typeof(data) != TYPE_DICTIONARY:
		push_warning("office nav: no navigation data in %s; people walk straight" % file)
		return nav
	var upstairs := floors.is_empty() or floors.has("upper")
	nav.load_data(data, upstairs)
	nav.set_rooms(layout.get("rooms", []))
	return nav


## The layout's rooms (their bounds); only the upstairs ones matter, for the walks that start or end in them.
func set_rooms(rooms: Array) -> void:
	_rooms.clear()
	for r: Dictionary in rooms:
		var b: Array = r.get("bounds", [])
		if b.size() != 2 or float(b[0][1]) < UPPER_ABOVE_Y:
			continue
		var lo := Vector3(minf(b[0][0], b[1][0]), minf(b[0][1], b[1][1]), minf(b[0][2], b[1][2]))
		var hi := Vector3(maxf(b[0][0], b[1][0]), maxf(b[0][1], b[1][1]), maxf(b[0][2], b[1][2]))
		_rooms.append([lo, hi])
	_rooms.sort_custom(func(a: Array, b: Array) -> bool:
		var sa: Vector3 = a[1] - a[0]
		var sb: Vector3 = b[1] - b[0]
		return sa.x * sa.z < sb.x * sb.z)


func load_data(d: Dictionary, upstairs := true) -> void:
	var ground: Dictionary = d.get("ground", {})
	for x: Variant in ground.get("lanes_x", []):
		_lanes_x.append(float(x))
	_front_z = float(d.get("upper", {}).get("room_front_z", INF))
	_lounge_x = float(ground.get("lounge_boundary_x", INF))
	_lounge_lane_x = float(ground.get("lounge_lane_x", _lounge_x))
	for door: Dictionary in ground.get("padel_doors", []):
		var inside: Array = door.get("inside", [])
		if inside.size() == 3:
			_court_x = minf(_court_x, float(inside[0]) - 0.15)
	var graph: Dictionary = d.get("graph", {})
	for n: Dictionary in graph.get("nodes", []):
		var p: Array = n.get("position", [])
		if p.size() != 3:
			continue
		var v := Vector3(float(p[0]), float(p[1]), float(p[2]))
		if v.y > UPPER_ABOVE_Y and not upstairs:
			continue
		var id := _astar.get_available_point_id()
		_astar.add_point(id, v)
		_ids[String(n.get("id", ""))] = id
		_pos[String(n.get("id", ""))] = v
	for e: Array in graph.get("edges", []):
		if e.size() == 2 and _ids.has(String(e[0])) and _ids.has(String(e[1])):
			_astar.connect_points(_ids[String(e[0])], _ids[String(e[1])])


func is_empty() -> bool:
	return _ids.is_empty()


func has_point(id: String) -> bool:
	return _pos.has(id)


## Where a named point of the graph is (a seat, smoke_1, terrace_2, seat_meeting_a, …).
func point(id: String) -> Vector3:
	return _pos.get(id, Vector3.ZERO)


## Named points whose id starts with `prefix` (terrace_, smoke_, lounge_, …).
func points(prefix: String) -> PackedStringArray:
	var out := PackedStringArray()
	for id: String in _pos:
		if id.begins_with(prefix):
			out.append(id)
	out.sort()
	return out


## The points to walk through from `from` to `to`, ending at `to`. A straight line when there is no graph.
func route(from: Vector3, to: Vector3) -> PackedVector3Array:
	if _ids.is_empty() or from.distance_to(to) < 0.05:
		return PackedVector3Array([to])
	var temp: Array[int] = []
	var a := _attach(from, temp)
	var b := _attach(to, temp)
	var path := PackedVector3Array()
	if a.size() == 2 and b.size() == 2:
		path = _astar.get_point_path(a[0], b[0])
	for id in temp:
		_astar.remove_point(id)
	if path.is_empty():
		return PackedVector3Array([to])   # no way found (an unknown corner): straight there
	var out := PackedVector3Array()
	for p in path:
		if out.is_empty() and p.distance_to(from) < 0.05:
			continue
		if not out.is_empty() and out[out.size() - 1].distance_to(p) < 0.05:
			continue
		out.append(p)
	if out.is_empty() or out[out.size() - 1].distance_to(to) > 0.05:
		out.append(to)
	return out


## A graph point for `p`: a node it stands on, or a temporary node joined to where the rules say it may step
## (its lane at its own depth, the lounge lane, a padel door, or the nearest node upstairs). Answers
## [point id, position], or [] when nothing is in reach.
func _attach(p: Vector3, temp: Array[int]) -> Array:
	var near := _nearest_node(p, func(_id: String, _v: Vector3) -> bool: return true)
	if not near.is_empty() and Vector3(near[1]).distance_to(p) < SNAP_M:
		return [_ids[near[0]], near[1]]
	var id := _astar.get_available_point_id()
	_astar.add_point(id, p)
	temp.append(id)
	if p.y > UPPER_ABOVE_Y:
		# upstairs: the nearest node in the same room, or in the corridor when the point is in front of the rooms;
		# inside a room the way is open, and its doors join the corridor
		var keep := func(_i: String, v: Vector3) -> bool: return v.y > UPPER_ABOVE_Y
		var box := _room_at(p)
		if not box.is_empty():
			keep = func(_i: String, v: Vector3) -> bool: return v.y > UPPER_ABOVE_Y and _inside(v, box)
		elif p.z > _front_z:
			keep = func(_i: String, v: Vector3) -> bool: return v.y > UPPER_ABOVE_Y and v.z > _front_z
		var up := _nearest_node(p, keep)
		if up.is_empty():
			up = _nearest_node(p, func(_i: String, v: Vector3) -> bool: return v.y > UPPER_ABOVE_Y)
		if not up.is_empty():
			_astar.connect_points(id, _ids[up[0]])
		return [id, p]
	if p.x > _court_x:
		# on the padel court: through the nearer of its side doors
		var door := _nearest_node(p, func(i: String, _v: Vector3) -> bool: return i.begins_with("padel_door"))
		if not door.is_empty():
			_astar.connect_points(id, _ids[door[0]])
		return [id, p]
	var lane_x := _lounge_lane_x if p.x > _lounge_x else _nearest_lane(p.x)
	if is_nan(lane_x):
		var any := _nearest_node(p, func(_i: String, v: Vector3) -> bool: return v.y < UPPER_ABOVE_Y)
		if not any.is_empty():
			_astar.connect_points(id, _ids[any[0]])
		return [id, p]
	# step onto the lane at this depth, then along the lane to the nodes on either side
	var on_lane := Vector3(lane_x, p.y, p.z)
	var step := id
	if on_lane.distance_to(p) > 0.05:
		step = _astar.get_available_point_id()
		_astar.add_point(step, on_lane)
		temp.append(step)
		_astar.connect_points(id, step)
	var above := _lane_neighbour(lane_x, p.z, 1.0)
	var below := _lane_neighbour(lane_x, p.z, -1.0)
	for n: String in [above, below]:
		if not n.is_empty():
			_astar.connect_points(step, _ids[n])
	return [id, p]


## The smallest upstairs room the point is in (its [min, max]), or [].
func _room_at(p: Vector3) -> Array:
	for box: Array in _rooms:
		if _inside(p, box):
			return box
	return []


func _inside(p: Vector3, box: Array) -> bool:
	var lo: Vector3 = box[0]
	var hi: Vector3 = box[1]
	return p.x >= lo.x and p.x <= hi.x and p.z >= lo.z and p.z <= hi.z and p.y >= lo.y - 0.2 and p.y <= hi.y


func _nearest_lane(x: float) -> float:
	var best := NAN
	for lx in _lanes_x:
		if is_nan(best) or absf(lx - x) < absf(best - x):
			best = lx
	return best


## The node on the lane at `lane_x` that is nearest to depth z in the direction `sign` (+1 deeper, -1 shallower).
func _lane_neighbour(lane_x: float, z: float, sign: float) -> String:
	var best := ""
	var bd := INF
	for id: String in _pos:
		var v: Vector3 = _pos[id]
		if v.y > UPPER_ABOVE_Y or absf(v.x - lane_x) > 0.01 or id.begins_with("seat_"):
			continue
		var dz := (v.z - z) * sign
		if dz >= 0.0 and dz < bd:
			bd = dz
			best = id
	return best


## The node nearest to p among those `keep` accepts: [id, position], or [].
func _nearest_node(p: Vector3, keep: Callable) -> Array:
	var best := ""
	var bd := INF
	for id: String in _pos:
		var v: Vector3 = _pos[id]
		if not keep.call(id, v):
			continue
		var d := v.distance_to(p)
		if d < bd:
			bd = d
			best = id
	return [] if best.is_empty() else [best, _pos[best]]
