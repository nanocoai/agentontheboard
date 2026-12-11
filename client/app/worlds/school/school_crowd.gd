# SPDX-License-Identifier: Apache-2.0
class_name SchoolCrowd
extends WorldCrowd
## The class's life in the classroom (SchoolWorld): where the children are and what they do, from the layout's seat
## groups as in every world (WorldCrowd), with a classroom's beats in place of a club's.
##   stands     the desks: each child's own desk (the layout's fill order), where a child on a task now writes and a
##              child who is away dozes; the teacher at her desk (office.world.teacher)
##   clubhouse  children around: the reading corner's poufs (they read there), and the bunny's hutch
##   warmup     children around too: the rug, the craft table, the easel, the plant to water and the keyboard
## The moves are the classmates' own (their cast: write, read, a hand up, clap, paint, water, pet the bunny, a star
## jump; the teacher's desk, book, tea at her desk, a wave from it and a clap). A stand-in (the athletes' robot, until
## the classmates come) plays the nearest robot move instead, and is lifted onto the seats: its sitting pose is made
## for a lower seat than its size's.
## A classmate on a seat plays only the seated moves the room's furniture fits (the seat contract; the class's test
## tests/test_class_fit.gd measures every one of them, every cross-fade between them and the teacher's clap over her
## desk's moves, against the furniture): no act's hop or lean and no standing gesture there, the signs of life held to
## what fits (sit_still: no bob, no breath, the head turned at most SEATED_YAW, never up or down); a child's hello is a
## hand up, the teacher's a wave from her desk; one who dozes rests at the desk.

## The seats' heights (the classmates' seat contract: tools/build_classroom.gd SEAT_H, TEACHER_SEAT_H)
const CHILD_SEAT := 0.168
const TEACHER_SEAT := 0.382
## How far a seated classmate turns to look (radians, either way; LifeModifier.max_yaw)
const SEATED_YAW := 0.2
## The robots' sitting pose: its seat over its feet at the robot's own size (a stand-in is lifted by the difference)
const STAND_IN_SEAT := 0.15
## Where the class looks when it looks to the front: the whiteboard.
const BOARD_AT := Vector3(-5.9, 1.25, 0.2)
## The class bunny on its mat by the hutch (the children by it look at it).
const BUNNY_AT := Vector3(-5.08, 0.1, -2.75)
## How long a line rests after someone says it, in ms.
const LINE_REST_MS := 15000
## A spot's own work, by the start of the spot's id: [the classmates' move, the stand-in's]
const SPOT_MOVES := {
	"reading_": ["read", "sit"], "easel": ["paint", "idle"], "bunny_": ["petbunny", "idle"], "plants": ["water", "idle"],
	"craft_": ["write", "sit"], "keyboard": ["idle", "stype"],
}

var _said := {}   ## line -> when it was said last (ms)


## Where a person is: the teacher at her desk; a child on a task now (presence "working") at their desk, writing; a
## child around in a corner (the reading corner or the bunny's hutch, else the rug, the craft table, the easel, the
## plant or the keyboard; at their desk when the corners are full); a child away or offline dozes at their desk.
func _want(id: String) -> String:
	if id == SchoolWorld.teacher():
		return "stands"
	if String(Feed.presence(id).get("state", "around")) != "around":
		return "stands"
	var here := String(_place.get(id, ""))
	if here in ["clubhouse", "warmup"]:
		return here
	var first := "clubhouse" if absi(hash(id)) % 2 == 0 else "warmup"
	for p: String in [first, "warmup" if first == "clubhouse" else "clubhouse"]:
		if not _free_key(p).is_empty():
			return p
	return "stands"


## As in every world, then the spot's work: at a desk writing (or sitting at it), in the reading corner reading, at
## the easel painting, by the plant watering, by the hutch petting the bunny. A stand-in on a seat is lifted onto it; a
## classmate on one sits still (sit_still) and, dozing, rests at the desk.
func _settle(id: String) -> void:
	super(id)
	var c := _char(id)
	if c == null:
		return
	var spot: Dictionary = _spot.get(id, {})
	var sitting := String(spot.get("pose", "stand")) == "sit"
	c.position.y = (spot.get("position", Vector3.ZERO) as Vector3).y + (_lift(id, c) if sitting else 0.0)
	sit_still(c, sitting)
	if c.asleep:
		if sitting and c.moves.has("desk"):
			c.set_base("desk")
		return
	var base := _spot_move(id, c)
	if not base.is_empty():
		c.set_base(base)


## As every crowd's mood; a classmate who dozes off on their seat stops what they did and rests at the desk.
func _mood(id: String) -> void:
	super(id)
	var c := _char(id)
	if c != null and c.asleep and _is_sitting(id) and c.moves.has("desk") and c.base_move != "desk":
		c.set_base("desk")


## Off their seat on the way to a new place: their signs of life back (sit_still).
func _go(id: String, want: String) -> void:
	var c := _char(id)
	if c != null:
		sit_still(c, false)
	await super(id, want)


## A hello after the drop-in: a classmate at a desk puts a hand up, the teacher waves from her desk (a wave's hop would
## lift them off the seat); a reader goes on reading; on their feet, and a stand-in anywhere, the wave.
func _hello(id: String, c: OfficeCharacter) -> void:
	if not (_is_sitting(id) and Classmates.is_classmate(c)):
		super(id, c)
	elif c.moves.has("deskwave"):
		_move_for(c, "deskwave", 2.0, "")
	elif not _spot_id(id).begins_with("reading_"):
		_move_for(c, "raisehand", 1.6, "")


## A classmate on a seat holds to what the furniture fits (`on`), or gets back the signs of life on their feet: no idle
## bob or squash (OfficeCharacter.still) and no breath, the head turned to look at most SEATED_YAW and never up or
## down. Nothing for a stand-in.
static func sit_still(c: OfficeCharacter, on: bool) -> void:
	if not Classmates.is_classmate(c):
		return
	c.hold_still(1.0 if on else 0.0)
	if c.life == null:
		return
	c.life.damp = 0.0
	if not c.has_meta("life_free"):   # their own signs of life, to give back
		c.set_meta("life_free", [c.life.breath_amount, c.life.max_yaw, c.life.max_pitch])
	var free: Array = c.get_meta("life_free")
	c.life.breath_amount = 0.0 if on else float(free[0])
	c.life.max_yaw = SEATED_YAW if on else float(free[1])
	c.life.max_pitch = 0.0 if on else float(free[2])


func _beat(id: String, c: OfficeCharacter) -> void:
	var r := randf()
	var sid := _spot_id(id)
	if id == SchoolWorld.teacher():
		_teacher_beat(c, r)
		return
	if _is_sitting(id):
		if sid.begins_with("reading_"):
			# a reader looks up to a friend and says what happens in the book
			if r < 0.3:
				var o := _next_to(id, 1.8)
				if o != null:
					c.look_at_point(o.global_position + Vector3(0, 0.6, 0), 0.8)
					_talk(c, _line("clubhouse"), 2.6)
			elif r < 0.45:
				_talk(c, _line("clubhouse"), 2.4)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
			return
		# at a desk (or the craft table): write, sit back, put a hand up, look to the board, talk to a neighbour
		if r < 0.22:
			c.set_base(_mv(c, "desk", "sit") if c.base_move in ["write", "type"] else _mv(c, "write", "type"))
		elif r < 0.32:
			_move_for(c, "raisehand", 2.4, "")
			c.look_at_point(BOARD_AT, 0.8)
		elif r < 0.5:
			var o := _next_to(id, 1.4)
			if o != null:
				c.look_at_point(o.global_position + Vector3(0, 0.6, 0), 0.9)
				_talk(c, _line(String(_place.get(id, "stands"))), 2.6)
		elif r < 0.62:
			c.look_at_point(BOARD_AT, 0.8)
		elif r < 0.75:
			_talk(c, _line(String(_place.get(id, "stands"))), 2.4)
		else:
			c.look_at_point(Vector3.ZERO, 0.0)
		return
	match String(_place.get(id, "")):
		"warmup":
			if sid == "easel" or sid == "plants":
				if r < 0.3:
					_talk(c, _line("warmup"), 2.6)
				elif r < 0.4:
					_move_for(c, "starjump", 1.3, "cheer")
				return
			if r < 0.2:
				c.do_act("dance", 2.2)
			elif r < 0.35:
				_move_for(c, "clap", 2.0, "cheer")
			elif r < 0.5:
				var o := _next_to(id, 2.0)
				if o != null and not _is_sitting(String(o.person_id)):
					_face(c, o.global_position)
					_face(o, c.global_position)
					c.gesture("highfive", 1.0)
					o.gesture("highfive", 1.0)
			elif r < 0.62:
				_move_for(c, "starjump", 1.3, "cheer")
				_talk(c, _line("warmup"), 2.6)
			elif r < 0.75:
				c.do_act("wave", 1.1)
			else:
				_talk(c, _line("warmup"), 2.6)
		"clubhouse":   # by the bunny
			if r < 0.35:
				_talk(c, _line("clubhouse"), 2.6)
			elif r < 0.55:
				c.look_at_point(BUNNY_AT, 0.9)
			elif r < 0.7:
				_talk(c, _line("laugh"), 1.6)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)
		_:
			if r < 0.3:
				c.do_act("wave", 1.1)
			elif r < 0.5:
				c.look_at_point(BOARD_AT, 0.8)
			else:
				c.look_at_point(Vector3.ZERO, 0.0)


## The teacher at her desk: writes, reads to the class, has a cup of tea, claps a "well done" (her hands over the desk:
## a gesture over her writing or her resting arms), waves, and talks. A stand-in sips, waves and claps as before.
func _teacher_beat(c: OfficeCharacter, r: float) -> void:
	if r < 0.2:
		c.set_base(_mv(c, "desk", "sit") if c.base_move in ["write", "type"] else _mv(c, "write", "type"))
	elif r < 0.35:
		_move_for(c, "read", 6.4, "")
	elif r < 0.48:
		_move_for(c, "desksip", 4.0, "sip")
	elif r < 0.6:
		if not c.moves.has("deskwave"):
			_move_for(c, "clap", 2.0, "")
		elif c.base_move in ["desk", "write"]:
			c.gesture("clap", 2.0)
		_talk(c, _line("teacher"), 2.6)
	elif r < 0.7:
		if c.moves.has("deskwave"):
			_move_for(c, "deskwave", 2.0, "")
		else:
			c.do_act("wave", 1.1)
	elif r < 0.82:
		_talk(c, _line("teacher"), 2.8)
	else:
		c.look_at_point(Vector3(0, 0.6, 0.5), 0.6)


## What a person does at their spot now: at a desk the classmates write (or sit at it), a stand-in types or sits; the
## teacher at her desk; elsewhere the spot's own work (SPOT_MOVES); "" for none (on their feet on the rug).
func _spot_move(id: String, c: OfficeCharacter) -> String:
	var sid := _spot_id(id)
	if sid == "teacher_desk":
		return _mv(c, "write", "type") if randf() < 0.5 else _mv(c, "desk", "sit")
	if sid.begins_with("desk_"):
		var busy := String(Feed.presence(id).get("state", "")) == "working" or randf() < 0.4
		return _mv(c, "write", "type") if busy else _mv(c, "desk", "sit")
	for k: String in SPOT_MOVES:
		if sid.begins_with(k):
			return _mv(c, String(SPOT_MOVES[k][0]), String(SPOT_MOVES[k][1]))
	return ""


## The id of the person's spot: a corner's spot, else their home seat's.
func _spot_id(id: String) -> String:
	var sid := String((_spot.get(id, {}) as Dictionary).get("id", ""))
	if sid.is_empty():
		var c := _char(id)
		sid = String(c.get_meta("seat_id", "")) if c != null else ""
	return sid


## How far a seated person is lifted: not at all for the classmates (their seated moves fit the seats); a stand-in by
## the seat's height less its own sitting pose's.
func _lift(id: String, c: OfficeCharacter) -> float:
	if c.moves.has("desk"):
		return 0.0
	var seat := TEACHER_SEAT if _spot_id(id) == "teacher_desk" else CHILD_SEAT
	return seat - STAND_IN_SEAT * c.scale.y


## The classmates' `want` when the person has it, else the stand-in's move.
static func _mv(c: OfficeCharacter, want: String, stand_in: String) -> String:
	return want if c.moves.has(want) else stand_in


## Plays the classmates' `move` for `secs`, then back to what they were doing (nothing new while it plays already); a
## stand-in plays its act `stand_in` instead ("" for nothing).
func _move_for(c: OfficeCharacter, move: String, secs: float, stand_in: String) -> void:
	if c.moves.has(move):
		if c.base_move == move:
			return
		var back := c.base_move
		c.set_base(move)
		get_tree().create_timer(secs).timeout.connect(func() -> void:
			if is_instance_valid(c) and c.base_move == move:
				c.set_base(back))
	elif not stand_in.is_empty():
		c.do_act(stand_in, secs)


## As every crowd's line, through the class's own rule for its chatter (SchoolWorld.take_line: no bubble over another
## person's name).
func _talk(c: OfficeCharacter, text: String, secs: float) -> void:
	if text.is_empty():
		return
	if (world as SchoolWorld).take_line(c, text, secs, float(c.def.get("height_m", 1.4))):
		c.say(text, secs)


## A line for the place that no one said in the last few seconds (two children never say the same thing at once).
func _line(place: String) -> String:
	var now := Time.get_ticks_msec()
	var some := world.crowd_lines(place).duplicate()
	some.shuffle()
	for l: Variant in some:
		if now - int(_said.get(l, -LINE_REST_MS)) >= LINE_REST_MS:
			_said[l] = now
			return String(l)
	return ""


func _is_sitting(id: String) -> bool:
	return String((_spot.get(id, {}) as Dictionary).get("pose", "stand")) == "sit"
