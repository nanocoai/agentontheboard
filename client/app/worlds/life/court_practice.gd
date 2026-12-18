class_name CourtPractice
extends ClubMatch
## Court 2's practice in the club's life (LifeCrowd, LifePlan): the people the plan puts on the court play a drill there
## (long rallies, serves and their returns, volleys, lobs and smashes), drawn as the match court draws a match
## (ClubMatch, PadelRally) from the drill's timeline (LifePlan.practice_match): the same on every screen, by the
## server's clock. A player comes on once their own robot stands at the court's door (LifeCrowd.at_court): the crowd
## lends them (WorldCrowd.hold_for, "life"), and they play in their club wear with a racket in hand, as on the match court.
## When their practice ends they show again where they played and walk on to their next place (WorldCrowd.release_for);
## who plays in the next drill too stays on the court. A match that takes a player keeps their robot hidden.
## No score, no board, nobody named a winner: a long rally gets a cheer from everyone on the court, and a miss is just
## the next ball. The ball shows once everyone of the drill is on the court.

var _wanted: Dictionary = {}   ## the practice the plan asks for (LifePlan.practice_match), or {}


## The practice to draw now ({}: none). The same one (its id) goes on where it is.
func practise(m: Dictionary) -> void:
	_wanted = m


## Whether the court has a drill on now, and who plays in it.
func players_now() -> Array:
	return tl.players.keys() if tl != null and mode == "live" else []


## The plan's practice, in place of the world's matches.
func _pick() -> void:
	if String(_wanted.get("id", "")) != match_id:
		_set_match(_wanted)
	var want := "live" if tl != null and not tl.is_empty() else "none"
	if want != mode:
		mode = want
		_prev_i = -1
		if mode != "live":
			_release()
	if mode == "live":
		_claim()


## A new drill: who plays in it too stays on the court, where they are (still lent); the others go (_release).
func _set_match(m: Dictionary) -> void:
	var stay := {}   # id -> [their robot's instance id, where they play]
	var next := _ids_of(m)
	for id: String in _claimed:
		if next.has(id) and _players.has(id):
			stay[id] = [_claimed[id], (_players[id]["rig"] as Node3D).global_position]
	for id: String in stay:
		_claimed.erase(id)
	super(m)
	for id: String in _players:
		(_players[id]["rig"] as Node3D).visible = false   # until their own robot is at the door (_claim)
	for id: String in stay:
		_claimed[id] = stay[id][0]
		var d: Dictionary = _players.get(id, {})
		if d.is_empty():
			continue
		var rig := d["rig"] as Node3D
		rig.global_position = stay[id][1]
		d["pos"] = rig.position
		rig.visible = true
		(d["label"] as Label3D).visible = false


static func _ids_of(m: Dictionary) -> Array:
	var out: Array = []
	for side: String in ["home", "away"]:
		var s: Variant = m.get(side, {})
		if not (s is Dictionary):
			continue
		for p: Variant in (s as Dictionary).get("players", []):
			if p is Dictionary:
				out.append(String((p as Dictionary).get("id", "")))
	return out


## The drill's players whose robots stand at the court's door come on: the crowd lends them, their robot hides, and
## their player runs from the door to their place.
func _claim() -> void:
	var crowd := _crowd() as LifeCrowd
	if tl == null or crowd == null:
		return
	var ids: Array[String] = []
	for id: String in tl.players:
		var c: OfficeCharacter = office.characters.get(id)
		if c == null or _claimed.get(id, 0) == c.get_instance_id() or not crowd.at_court(id):
			continue
		ids.append(id)
		_claimed[id] = c.get_instance_id()
		var d: Dictionary = _players.get(id, {})
		if not d.is_empty():
			var rig := d["rig"] as Node3D
			rig.global_position = c.global_position
			d["pos"] = rig.position
			rig.visible = true
			(d["label"] as Label3D).visible = false   # their name pill follows them instead
		c.visible = false
	if not ids.is_empty():
		crowd.hold_for(ids, "life")


## Their practice is over: they show again where they played, and the crowd walks them on (it holds them no more).
## `walk_home` false (the court is going away with its world) only shows them again.
func _release(walk_home := true) -> void:
	var crowd := _crowd()
	for id: String in _claimed:
		var c: OfficeCharacter = office.characters.get(id) if office else null
		if c != null and (crowd == null or not crowd.held_by(id, "match")):
			c.visible = true   # (a match that took them meanwhile keeps them hidden: it plays them)
		if _players.has(id):
			(_players[id]["rig"] as Node3D).visible = false
	if walk_home and crowd != null and not _claimed.is_empty():
		crowd.release_for(_claimed.keys(), "life")
	_claimed.clear()


## The ball flies only while everyone of the drill is on the court.
func _draw_ball(ball: Variant) -> void:
	super(ball if tl != null and _claimed.size() == tl.players.size() else null)


## A rally is over: a long one gets a cheer from all of them; a good shot a smile from who hit it. Never a grumble.
func _point_won(mo: Dictionary, r: PadelRally) -> void:
	var long := int(mo.get("shots", 1)) >= 9
	for id: String in _players:
		var c: OfficeCharacter = _players[id]["char"]
		if c == null or not _claimed.has(id):
			continue
		if long:
			c.do_act("cheer", 0.9)
			c.set_expression("happy", false, 1.5)
		elif id == r.by and r.how != "error":
			c.set_expression("happy", false, 1.2)


## A practice has no games or sets to cheer.
func _cheer_side(_side: String, _kind: String) -> void:
	pass
