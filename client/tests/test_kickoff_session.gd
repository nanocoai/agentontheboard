# SPDX-License-Identifier: Apache-2.0
extends Node
## Same match on eight phones. Cross a JSON boundary with latency in both directions.
const Session := preload("res://app/soccer/kickoff/kickoff_session.gd")
var checks := 0
var failed := 0
var clients: Array[KickoffSession] = []
var mail: Array = []
var seats := ["a", "b", "c", "d", "e", "f", "g", "h"]
var tick := 0
var revision := 0
var host := 0
var longest := 0
var largest := 0
var frame: Dictionary
var input: Dictionary


func check(ok: bool, words: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		printerr("FAIL " + words)


func _ready() -> void:
	_local()
	_rates()
	_interrupted_start()
	_many()
	_reconnect()
	_last_phone()
	_watch()
	print("test_kickoff_session: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed else 0)


func _interrupted_start() -> void:
	var a := Session.new()
	a.join("a", 0, func(_m: Dictionary) -> void: pass)
	var roster := _roster()
	a.receive(roster)
	check(a.start_match(), "first captain begins")
	a.set_connected(false)
	a.set_connected(true)
	roster.rev += 1
	roster.host = 1
	a.receive(roster)
	var snap := {"t": "kickoff", "op": "frame", "room": roster.room, "rev": roster.rev,
			"slot": 1, "seq": 10, "state": [Session.FORMAT, 0]}
	a.receive(snap)
	check(not a.waiting() and a.round_id == 0, "successor never received the start, return to room")
	var playing := KickoffSim.new()
	for i in 90:
		playing.step({0: {}})
	snap.seq = 11
	snap.state = [Session.FORMAT, 1] + Session.ZEROES + playing.pack()
	a.receive(snap)
	check(a.round_id == 1 and a.sim.tick == 90, "new captain starts")
	snap.seq = 12
	snap.state = [Session.FORMAT, 0]
	a.receive(snap)
	check(a.round_id == 1, "no backwards transition during play")
	a.advance(2.0)
	roster.rev += 1
	roster.host = 0
	a.receive(roster)
	a.advance(0.025)
	check(a.is_captain() and a._controls.has(2) and a._controls.has(7), "promotion keeps unreported humans neutral")
	a.close()


func _rates() -> void:
	for hz: int in [24, 30, 45, 60, 90, 120]:
		var host_session := Session.new()
		host_session.join("a", 0, func(_m: Dictionary) -> void: pass)
		host_session.receive(_roster())
		host_session.start_match()
		for i in 3 * hz:
			host_session.advance(1.0 / hz)
		# Two join messages and an extra frame at the end of the opening countdown.
		check(host_session.sent >= 61 and host_session.sent <= 65, "20 updates per second at %d FPS, got %d" % [hz, host_session.sent])
		var start := host_session.sent
		host_session.advance(0.8)
		check(host_session.sent - start == 1, "no catch-up burst at %d FPS" % hz)
		host_session.close()


func _local() -> void:
	var local := Session.new()
	local.practice()
	check(local.is_captain() and local.players() == 1, "one local player")
	check(local.start_match() and not local.start_match(), "one kickoff at a time")
	local.advance(70.0)
	check(local.sim.tick <= 9, "bound the catch-up after a stall")
	for i in 60:
		local.advance(1.0 / 60.0)
	check(local.sim.phase == "play" and local.sim.owner == 0, "I start on the ball")
	var at := local.sim.pos[0]
	for i in 10:
		local.advance(1.0 / 30.0, Vector2.RIGHT)
	check(local.sim.pos[0].x > at.x + 0.6, "I run at 30 Hz")
	local.advance(0.001, Vector2.RIGHT, Session.PASS)
	local.advance(0.02)
	check(local.sim.action[0] == "pass", "tap shorter than a simulation tick")
	check(local.sent == 0, "no online traffic in practice")
	local.close()
	check(not local.is_captain() and not local.start_match(), "exit is final")


func _roster() -> Dictionary:
	return {"t": "kickoff", "op": "roster", "room": "abc", "rev": revision, "host": host, "slots": seats.duplicate()}


func _announce() -> void:
	revision += 1
	for i in 8:
		if seats[i] != "":
			clients[i].receive(JSON.parse_string(JSON.stringify(_roster())))


func _send(m: Dictionary, who: int) -> void:
	if m.op == "join":
		if revision:
			clients[who].receive(_roster())
		return
	if m.op == "leave":
		return
	var packet := m.duplicate()
	packet.slot = who
	var json := JSON.stringify(packet)
	if m.op == "frame":
		frame = packet
		largest = maxi(largest, json.length())
		longest = maxi(longest, m.state.size())
	else:
		input = packet
	mail.append([tick + 3, JSON.parse_string(json)])


func _advance(steps: int, run := -1, buttons := 0) -> void:
	for step in steps:
		tick += 1
		while not mail.is_empty() and int(mail.front()[0]) <= tick:
			var m: Dictionary = mail.pop_front()[1]
			if m.op == "input":
				clients[host].receive(m)
			else:
				for j in 8:
					if seats[j] != "" and j != host:
						clients[j].receive(m)
		for j in 8:
			if seats[j] != "":
				clients[j].advance(1.0 / 60.0, Vector2.DOWN if j == run else Vector2.ZERO, buttons if j == run and step == 0 else 0)


func _many() -> void:
	for i in 8:
		var s := Session.new()
		clients.append(s)
		s.join(seats[i], -1, _send.bind(i))
	_announce()
	_advance(20)
	for i in 8:
		var s := clients[i]
		check(s.slot == i and s.players() == 8 and not s.waiting(), "reserved human slot %d" % i)
	check(not clients[7].start_match() and clients[0].start_match(), "captain starts")
	_advance(120)
	var origin := clients[0].sim.pos[6]
	_advance(25, 6, Session.PASS)
	var end := clients[0].sim.pos[6]
	check(end.y - origin.y > 1.0, "remote joystick moves the selected robot")
	check(clients[0].sim.dash_cooldown(6) > 0.0, "remote button reaches the captain")
	_advance(40)
	for i in 8:
		var s := clients[i]
		check(s.sim.phase == "play" and s.round_id == 1 and s.sim.tick > 170, "guest sees the same game %d" % i)
		check(s.sim.pos[6].distance_to(clients[0].sim.pos[6]) < 0.1, "positions settled %d" % i)
		check(s.sent < 85, "20 Hz messages, independent of render ticks")
	check(largest < 3600 and longest < 300, "compact frame %d bytes, %d numbers" % [largest, longest])
	check(clients[6].latency >= 0.08 and clients[6].latency <= 0.18, "observed two-way delay")
	var s := clients[1]
	var old := s.sim.pack()
	var count := s.frame_count
	for diff: Dictionary in [{"slot": 3}, {"rev": 0}, {"room": "old"}, {"seq": 0},
			{"state": [1, 0]}, {"state": [1, 1, true]}, {"state": [2, 1]}, {"state": ["bad", 1]}]:
		var broken := frame.duplicate(true)
		broken.seq += 10
		broken.merge(diff, true)
		s.receive(broken)
		check(s.sim.pack() == old and s.frame_count == count, "ignore a stale or malformed frame")
	var t := s.sim.tick
	clients[0].close()
	seats[0] = ""
	host = 1
	_announce()
	check(s.is_captain() and s.sim.tick == t, "captain changes without starting again")
	_advance(60, 4)
	check(s.sim.tick == t + 60 and clients[7].sim.tick > t + 50, "new captain and players continue")
	clients[0] = Session.new()
	clients[0].join("late", -1, _send.bind(0))
	seats[0] = "late"
	_announce()
	_advance(15)
	check(clients[0].slot == 0 and not clients[0].waiting() and clients[0].sim.tick >= t + 65, "joined during play")
	clients[1].sim.phase = "over"
	_advance(24)
	check(clients[0].sim.phase == "over" and clients[1].start_match(), "everyone sees full time")
	_advance(10)
	check(clients[7].round_id == 2 and clients[7].sim.phase == "ready", "rematch, same seats")


func _reconnect() -> void:
	var s := clients[4]
	s.set_connected(false)
	check(s.waiting(), "connection lost")
	s.advance(22.0)
	check(s.problem == "" and s.waiting(), "let the transport finish opening")
	s.set_connected(true)
	_advance(12)
	check(not s.waiting() and s.round_id == 2, "connection returns")
	var silent := Session.new()
	silent.join("b", 0, func(_m: Dictionary) -> void: pass)
	silent.receive(_roster())
	silent.advance(8.0)
	check(silent.waiting() and silent.missing_roster() and silent.problem == "", "an established game can reconnect")
	silent.advance(40.0)
	check(silent.problem == "unavailable", "bound an unresponsive game")
	var stale := Session.new()
	stale.join("person", -1, func(_m: Dictionary) -> void: pass)
	stale.advance(10)
	check(stale.problem == "unavailable", "old world offers practice after a timeout")
	var paused := Session.new()
	paused.join("", -1, func(_m: Dictionary) -> void: pass)
	check(paused.problem == "forbidden" and paused.sent == 0, "guests cannot join a live room")
	for c in clients:
		c.close()


func _last_phone() -> void:
	for scenario in ["invite", "club", "new_captain"]:
		var s := Session.new()
		s.resume_invite = scenario != "club"
		var one := {"t": "kickoff", "op": "roster", "room": "a", "rev": 1, "host": 4, "slots": Session.EMPTY.duplicate()}
		one.slots[4] = "phone"
		s.join("phone", 1, func(_m: Dictionary) -> void: pass)
		s.receive(one)
		check(s.start_match(true, 248), "watch a match alone")
		for i in 310:
			s.advance(KickoffSim.DT)
		var old := s.sim.pack()
		s.set_connected(false)
		s.advance(8.0)
		s.set_connected(true)
		one.room = "b"
		if scenario == "new_captain":
			one.slots[0] = "friend"
			one.host = 0
		s.receive(one)
		if scenario == "invite":
			check(s.is_captain() and s.sim.pack() == old and s.watching and s.watch_round, "last phone recovers watch, score and clock")
			s.advance(KickoffSim.DT)
			check(s.sim.tick == 311, "no catching up with missed input after a network change")
		else:
			check(s.round_id == 0 and not s.watching, "discard old match for " + scenario)
		s.close()


func _watch() -> void:
	# One fully automated match, no human aim or queued presses leaking in.
	var solo := Session.new()
	solo.practice()
	check(solo.start_match(true, 248), "start a practice match as an audience")
	var demo := KickoffSim.new()
	demo.start(248, true)
	for i in 450:
		solo.advance(KickoffSim.DT, Vector2.LEFT, Session.PASS | Session.SHOOT)
		demo.step({})
	check(solo.sim.pack() == demo.pack() and solo.all_robots, "solo watch is the real match with no input")
	solo.set_watching(false)
	solo.advance(KickoffSim.DT, Vector2.RIGHT)
	check(not solo.all_robots and solo._controls.has(0), "take over a robot without resetting the game")
	solo.close()

	# The session above left all eight test phones closed. Recreate every one.
	clients.clear()
	mail.clear()
	seats[0] = "a"
	host = 0
	revision = 0
	for i in 8:
		clients.append(Session.new())
		clients[i].join(seats[i], -1, _send.bind(i))
	_announce()
	check(clients[0].start_match(true, 250), "host can start a group watch")
	check(clients[0].sim.owner == 4, "Red can win the opening kick in a watch match")
	_advance(135)
	var baseline := KickoffSim.new()
	baseline.start(250, true)
	for i in 135:
		baseline.step({})
	check(baseline.pack() == clients[0].sim.pack(), "robot match runs uninterrupted even before the first guest input")
	for c in clients:
		check(c.watching and c.watch_round and c.all_robots and c.sim.tick >= 128, "same watch match on device %d" % c.slot)
	var old := clients[2].sim.pack()
	var broken := frame.duplicate(true)
	broken.seq += 10
	broken.state[Session.BODY] = 3
	clients[2].receive(broken)
	check(clients[2].sim.pack() == old, "malformed watch status cannot replace the last good frame")
	clients[4].set_watching(false)
	_advance(24, 4)
	check(clients[0]._controls.has(4) and not clients[7].all_robots and clients[7].watching, "one phone plays while others still watch")
	clients[4].set_watching(true)
	_advance(22)
	check(clients[0]._controls.is_empty() and clients[6].all_robots, "every player can go back to watching")
	clients[0].close()
	seats[0] = ""
	host = 2
	var before := clients[2].sim.tick
	_announce()
	_advance(15)
	check(clients[2].is_captain() and clients[2].sim.tick == before + 15 and clients[2].all_robots, "watch survives a host change")
	check(clients[2].sim._opening_team == 1, "the next captain remembers Red opened")
	clients[0] = Session.new()
	clients[0].join("new", -1, _send.bind(0))
	seats[0] = "new"
	_announce()
	_advance(15)
	check(clients[0].watching and clients[0].all_robots and not clients[0].waiting(), "a late friend joins as a viewer")
	clients[2].sim.phase = "over"
	_advance(25)
	check(clients[2].start_match(false, 123), "switch back to a regular game")
	_advance(18)
	for c in clients:
		check(not c.watching and not c.watch_round and c.round_id == 2, "normal rematch for phone %d" % c.slot)
		check(c.sim.owner == 0 and c.sim._opening_team == 0, "ordinary rematch keeps Blue's first touch on phone %d" % c.slot)
		c.close()
