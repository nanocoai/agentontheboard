# SPDX-License-Identifier: Apache-2.0
extends Node
## Run with godot --headless --path client res://tests/test_kickoff_sim.tscn.
## Empty dictionaries mean human players standing still. A missing slot is a bot.

const Sim := preload("res://app/soccer/kickoff/kickoff_sim.gd")
const IDLE := {0: {}, 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {}, 7: {}}
var _checks := 0
var _failed := 0


func _ready() -> void:
	_movement()
	_assisted_shots()
	_pass_and_call()
	_teamwork()
	_tackles_and_saves()
	_human_keeper()
	_score_and_restart()
	_shared_restarts()
	_boundaries()
	_handoff()
	_bad_frames()
	_watch_kickoff()
	_watch_skills()
	_watch_shots()
	_bot_matches()
	print("test_kickoff_sim: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		push_error(what)


func _advance(s: Sim, n: int, controls := IDLE) -> void:
	for step in n:
		s.step(controls)


func _play() -> Sim:
	var s := Sim.new()
	_advance(s, roundi(Sim.READY_S / Sim.DT))
	return s


func _press(s: Sim, slot: int, button: String, move := Vector2.ZERO) -> void:
	var c := IDLE.duplicate()
	c[slot] = {button: true, "move": move}
	s.step(c)


func _movement() -> void:
	var s := Sim.new()
	_check(s.phase == "ready" and s.owner == 0 and s.ball == Vector2.ZERO, "Start on the spot with blue")
	_advance(s, 60)
	_check(s.phase == "play" and s.clock == 180.0 and s.event_kind == "kickoff", "Clock waits for kickoff")
	var p := s.pos.duplicate()
	_advance(s, 120)
	_check(s.pos == p and s.ball.length() < 0.0001 and s.ball_v == Vector2.ZERO, "No stick, no drift")
	var before := s.pack()
	var predicted := s.predict(0, Vector2.RIGHT, 8 * Sim.DT)
	_check(s.pack() == before and predicted.x > p[0].x, "Guest prediction is immediate and read-only")
	var c := IDLE.duplicate()
	c[0] = {"move": Vector2.RIGHT * 3.0}
	c[3] = {"move": Vector2.DOWN}
	_advance(s, 8, c)
	_check(s.pos[0].is_equal_approx(predicted), "Local movement agrees with the host at 133 ms")
	_advance(s, 25, c)
	_check(is_equal_approx(s.vel[0].length(), Sim.DRIBBLE_SPEED) and s.ball.x > s.pos[0].x, "Dribbling speed and touch")
	_check(s.pos[3].y > 2.0 and is_equal_approx(s.vel[3].y, Sim.SPEED), "A human keeper moves freely")
	c[0] = {"move": Vector2(NAN, INF)}
	_advance(s, 16, c)
	_check(s.vel[0] == Vector2.ZERO and s.pos[0].is_finite(), "Releasing the stick brakes, invalid input ignored")
	s.start()
	_advance(s, 60 + 156, {0: {}})
	_check(s.owner == 0 and s.ball.length() < 0.0001, "The offline player gets time to learn the controls")


func _assisted_shots() -> void:
	var s := _play()
	s.pos[7].y = 1.5
	_check(s.aim(0, Vector2(1, 0.6)).y < 0, "A diagonal run can still find the open post")
	_check(s.aim(0, Vector2.DOWN).y > 2.3, "Deliberate aim overrides the assist")
	# Run forward and press Shoot once, leaving the other seven positions to the computer.
	var goals := 0
	for seed_value in [1, 2, 3]:
		s.start(seed_value)
		_advance(s, 60 + 80, {0: {"move": Vector2.RIGHT}})
		s.step({0: {"shoot": true}})
		_advance(s, 48, {0: {}})
		goals += s.score[0]
	_check(goals > 0, "One button and a straight run can beat the keeper")


func _pass_and_call() -> void:
	var s := _play()
	var wing := s.pos[0].direction_to(s.pos[1])
	_check(s.pass_target(0, wing) == 1 and s.pass_target(0, Vector2.DOWN) == 2, "Choose either wing")
	_check(s.pass_target(0, Vector2.LEFT) == 3, "Deliberately play it back to the keeper")
	_press(s, 0, "pass", wing)
	_check(s.owner == -1 and s.action[0] == "pass" and s.ball_v.y < 0, "The first step launches a pass")
	_check(not s.can_first_time_shot(0) and not s.can_first_time_shot(1), "No shot preview for the passer or far receiver")
	for step in 60:
		if s.ball.distance_to(s.pos[1]) < 2.6:
			break
		s.step(IDLE)
	_check(s.can_first_time_shot(1) and not s.can_first_time_shot(4), "Only a nearby teammate can strike the pass")
	_check(not s.can_first_time_shot(-1) and not s.can_first_time_shot(8), "No preview for an absent player")
	_press(s, 1, "shoot")
	_advance(s, 10)
	_check(s.action[1] == "shoot" and s.owner == -1 and s.ball_v.x > 0, "Shoot just before receiving for a first-time shot")

	s = _play()
	var spot := s.pos[1]
	s.step({1: {"pass": true}})
	_check(s.pos[1] == spot and s.dash_cooldown(1) == 0.0, "Call keeps the receiver in place with a dash available")
	var received := false
	for step in 60:
		s.step({1: {}})
		if s.owner == 1:
			received = true
			break
	_check(received and s.pos[1] == spot, "A bot passes to a stationary caller")
	s = _play()
	_press(s, 2, "pass")
	_check(s.pass_target(0) == 2 and s.owner == 0, "Call suggests a target to a human without forcing a pass")
	_press(s, 2, "shoot", Vector2.RIGHT)
	_check(s.action[2] == "dash" and s.dash_cooldown(2) == Sim.DASH_CD, "The other button dashes into space")
	_press(s, 2, "shoot", Vector2.UP)
	_check(s.dash_cooldown(2) < Sim.DASH_CD and s.vel[2].x > Sim.SPEED, "No repeat dash during cooldown")
	_press(s, 6, "pass")
	_check(s.action[6] == "dash", "When defending the first button still dashes")
	_press(s, 0, "pass", wing)
	_press(s, 4, "shoot")
	_check(s.action[4] == "tackle", "Defenders can challenge a loose pass")


func _teamwork() -> void:
	var praise := KickoffFeedback.new()
	var s := _play()
	praise.begin(s)
	_press(s, 0, "pass", s.pos[0].direction_to(s.pos[1]))
	praise.update(s, 0, true)
	_check(praise.message.is_empty(), "A pass still travelling earns no praise")
	for step in 60:
		s.step(IDLE)
		praise.update(s, 0, true)
		if s.owner >= 0:
			break
	_check(s.owner == 1 and praise.message == "Great pass!", "The receiver controls the pass")
	_advance(s, 70)
	praise.update(s, 0, true)
	_check(praise.message.is_empty() and not praise.highlight.is_empty(), "One short message, then remember the play")
	praise.begin(s)
	_check(praise.highlight.is_empty(), "A rematch has its own highlight")
	s = _play()
	praise.begin(s)
	_press(s, 0, "pass")
	praise.update(s, 0, true)
	s.owner = 5
	praise.update(s, 0, true)
	s.owner = 2
	praise.update(s, 0, true)
	_check(praise.highlight.is_empty(), "An intercepted ball does not count later")
	s = _play()
	praise.begin(s)
	_press(s, 0, "shoot", Vector2.DOWN)
	_advance(s, 55)
	praise.update(s, 7, true)
	_check(praise.message == "What a save!", "The keeper gets a moment too")
	var other := KickoffFeedback.new()
	other.update(s, 0, true)
	_check(other.highlight.is_empty(), "A save only cheers the keeper")
	other.update(s, 7, true)
	_check(other.highlight.is_empty(), "Reading the same frame twice has no effect")
	other = KickoffFeedback.new()
	other.update(s, 7, false)
	other.update(s, 7, true)
	_check(other.highlight.is_empty(), "Do not take credit for the substitute")


func _tackles_and_saves() -> void:
	var s := _play()
	_advance(s, 18)
	s.pos[4] = Vector2(2.4, 0.1)
	_press(s, 4, "shoot", Vector2.UP)
	_check(s.action[4] == "tackle" and s.face[4].x < -0.9, "A nearby tackle assists imperfect aim")
	_advance(s, 10)
	_check(s.owner == 4 and s.event_kind == "steal" and s.tackle_cooldown(4) > 0.0, "Tackle wins the ball")
	_press(s, 0, "shoot")
	_advance(s, 12)
	_check(s.owner == 4, "The dispossessed player cannot steal straight back")

	s = _play()
	s.pos[7] = Vector2(19.2, 2.55)
	_press(s, 0, "shoot", Vector2.DOWN)
	_advance(s, 52)
	_check(s.owner == 7 and s.event_kind == "save", "Keeper stops a shot inside reach")
	_advance(s, 9, {0: {}})
	_check(s.height > 0.8, "A bot goalkeeper can collect the ball safely")
	s.step(IDLE)
	_check(s.owner == 7 and s.height == 0.0, "A human taking over gets the ball at their feet")
	_advance(s, 26, {0: {}})
	_check(s.owner != 7, "An unattended keeper puts the ball back in play")


func _human_keeper() -> void:
	var s := _play()
	_press(s, 0, "shoot", Vector2.DOWN)
	_advance(s, 21)
	_check(s.pos[7].x == 19.5 and s.pos[7].y > 0 and s.owner == -1, "An idle keeper tracks an incoming shot sideways")
	_check(s.pos[3] == Vector2(-19.5, 0), "A keeper never chases a shot at the other end")
	var guest := Sim.new()
	_check(guest.unpack(JSON.parse_string(JSON.stringify(s.pack()))), "Resume a shot on the way to a human keeper")
	_advance(s, 34)
	_check(s.event_kind == "save" and s.owner == 7, "The idle keeper stops a direct kickoff shot")
	var manual := IDLE.duplicate()
	manual[7] = {"move": Vector2.UP}
	_advance(guest, 34, manual)
	_check(guest.pos[7].y < 0 and guest.phase == "goal", "A stick command overrides the assist even if it misses")
	s = _play()
	_press(s, 0, "shoot", Vector2.UP)
	s.ball_v *= 0.68
	_advance(s, 95)
	_check(s.owner == 7 and s.score == [0, 0], "A weak shot is easy to save")
	s = _play()
	s.pos[0] = Vector2(14, 0)
	s.ball = s.pos[0] + Vector2.RIGHT * Sim.TOE
	_press(s, 0, "shoot", Vector2.DOWN)
	_advance(s, 24)
	_check(s.phase == "goal", "A close shot can beat the assist")


func _open_goal(s: Sim) -> void:
	if s.owner < 4:
		s.pos[7] = Vector2(12, 8)
	else:
		s.pos[3] = Vector2(-12, 8)


func _score_and_restart() -> void:
	var s := Sim.new()
	var initial := s.pack()
	_advance(s, 55)
	_open_goal(s)
	_press(s, 0, "shoot")
	_advance(s, 5)
	_check(s.owner == -1 and s.action[0] == "shoot", "A late countdown tap counts at kickoff")
	_advance(s, 60)
	_check(s.phase == "goal" and s.score == [1, 0] and s.scorer == 0 and s.ball.x > 21, "Blue scores to the right")
	_check(s.event_kind == "goal" and s.event_slot == 0 and s.pause_left > 0.0, "Goal celebration")
	var at_goal := s.clock
	_advance(s, roundi(s.pause_left / Sim.DT))
	_check(s.phase == "ready" and s.owner == 4 and s.clock == at_goal, "The losing side restarts with a stopped clock")
	_advance(s, 60)
	_check(s.aim(4, Vector2.UP).x == -21 and s.aim(4, Vector2.UP).y < 0, "Coral can aim at the far post")
	s.score[1] = 4
	_open_goal(s)
	_press(s, 4, "shoot")
	_advance(s, 60)
	_check(s.phase == "goal" and s.score == [1, 5] and s.scorer == 4, "Coral scores to the left")
	_advance(s, 108)
	_check(s.phase == "over" and s.event_kind == "over" and s.clock > 0, "First to five")
	var end := s.pack()
	_advance(s, 8, {})
	_check(s.pack() == end, "Full time stays put")
	s.start()
	_check(s.pack() == initial, "Rematch resets all actions, cooldowns and scores")
	s = _play()
	s.clock = Sim.DT
	s.step(IDLE)
	_check(s.phase == "over" and s.clock == 0 and s.score == [0, 0], "A match can finish level")
	s = _play()
	s.clock = Sim.DT
	_open_goal(s)
	_press(s, 0, "shoot")
	_advance(s, 180)
	_check(s.phase == "over" and s.clock == 0 and s.score == [1, 0], "A shot struck before the whistle can still score")
	s = _play()
	s.pos[0] = Vector2(-19.0, 0)
	s.ball = s.pos[0] + Vector2.RIGHT * Sim.TOE
	s.clock = Sim.DT
	_open_goal(s)
	_press(s, 0, "shoot")
	_advance(s, 260)
	_check(s.phase == "over" and s.score == [1, 0], "An end-to-end shot gets the same chance at the whistle")


func _shared_restarts() -> void:
	var s := Sim.new()
	var guest := Sim.new()
	# Alternate goals. Each side's outfield seats get a turn in order.
	for slot in [4, 1, 5, 2, 6, 0, 4]:
		_advance(s, 60)
		_open_goal(s)
		_press(s, s.owner, "shoot")
		_advance(s, 60)
		_check(s.phase == "goal" and guest.unpack(s.pack()), "Handoff during the goal pause")
		var pause := roundi(s.pause_left / Sim.DT)
		_advance(s, pause)
		_advance(guest, pause)
		_check(s.phase == "ready" and s.owner == slot and s.pos[slot].is_equal_approx(-s.face[slot] * Sim.TOE),
			"Restart taker %d starts on the centre spot" % slot)
		_check(guest.pack() == s.pack() and s.pack().size() == 129, "A new captain picks the same restart taker")
		_check(guest.unpack(JSON.parse_string(JSON.stringify(s.pack()))) and guest.pack() == s.pack(),
			"The ready frame can resume from an outfielder's kickoff")
	# Drop players during a celebration. The remaining wing takes the kick even
	# though the previous frame had eight people and the keeper is still here.
	s = _play()
	_open_goal(s)
	_press(s, 0, "shoot")
	_advance(s, 60)
	_check(guest.unpack(s.pack()), "Join while players are leaving")
	var controls := {0: {}, 6: {}, 7: {}}
	var left := roundi(s.pause_left / Sim.DT)
	_advance(s, left, controls)
	_advance(guest, left, controls)
	_check(s.owner == 6 and guest.pack() == s.pack(), "Only current outfield seats rotate")
	_advance(s, 60)
	_open_goal(s)
	_press(s, 6, "shoot")
	_advance(s, 60)
	_advance(s, roundi(s.pause_left / Sim.DT), {0: {}})
	_check(s.owner == 0 and s.phase == "ready", "A solo player still gets every blue restart")


func _boundaries() -> void:
	var s := _play()
	s.owner = -1
	s.ball = Vector2(20.8, 3.6)
	s.ball_v = Vector2(18, 0)
	s.step(IDLE)
	_check(s.phase == "play" and s.ball_v.x < 0, "Outside the post stays in play")
	s.ball = Vector2(20.8, 0)
	s.ball_v = Vector2(18, 0)
	s.height = 2.25
	s.step(IDLE)
	_check(s.phase == "play" and s.ball_v.x < 0, "Over the bar stays in play")
	s.ball = Vector2(-20.82, -12.82)
	s.ball_v = Vector2.ZERO
	s.height = 0.0
	for step in 360:
		s.step({})
		if s.owner >= 0:
			break
	_check(s.owner >= 0, "A stationary ball can be recovered in a corner")


func _handoff() -> void:
	var host := Sim.new()
	host.start(154128)
	var guest := Sim.new()
	var identical := true
	var largest := 0
	var saw_air := false
	var saw_action := false
	for step in 2300:
		# Switch from one human to two, drop both, then rejoin a live match.
		var controls := {}
		if step < 490 or step >= 1400:
			controls[0] = {"move": Vector2.RIGHT, "pass": step % 127 == 90, "shoot": step % 81 == 59}
		if step >= 220 and step < 880:
			controls[5] = {"move": guest.pos[5].direction_to(guest.ball), "shoot": step % 70 == 12}
		host.step(controls)
		guest.step(controls)
		if step > 0 and host.pack() != guest.pack():
			identical = false
			break
		if step % 41 == 0 or step in [59, 60, 75]:
			var raw := host.pack()
			var text := JSON.stringify(raw)
			largest = maxi(largest, text.length())
			saw_air = saw_air or host.height > 0.1
			saw_action = saw_action or host.action.count("") < 8
			guest = Sim.new()
			if not guest.unpack(JSON.parse_string(text)) or raw != guest.pack():
				identical = false
				break
	_check(identical and saw_action and saw_air, "Repeated JSON handoffs reproduce the same play, even during a shot")
	_check(largest > 0 and largest < 2500, "Compact numeric handoff, largest sample %d bytes" % largest)


func _bad_frames() -> void:
	var s := _play()
	_press(s, 0, "shoot")
	var before := s.pack()
	var ready := Sim.new().pack()
	var corruptions := [[], ready.slice(1), ready + [0]]
	for value: Variant in ["0", true, null, {}, [], INF, -INF, NAN, 1.0e80, 999, 0.5]:
		var broken := ready.duplicate()
		broken[-1] = value
		corruptions.append(broken)
	for pair in [[0, -1], [1, -2], [2, 4], [3, 11000], [4, 0], [5, 6], [5, 5], [8, -1], [8, 3], [8, 7], [9, 300],
			[13, -2], [18, 8], [19, 1], [21, 100], [23, 7], [Sim.HEADER + 4, 0], [Sim.HEADER + 6, 4]]:
		var broken := ready.duplicate()
		broken[pair[0]] = pair[1]
		corruptions.append(broken)
	for bad in corruptions:
		_check(not s.unpack(bad) and s.pack() == before, "Reject a malformed match without partial mutation")


func _watch_kickoff() -> void:
	var opening := [0, 0]
	var s := Sim.new()
	var guest := Sim.new()
	for n in range(1, 33):
		s.start(n, true)
		opening[s.owner >> 2] += 1
		_check(s.owner == 0 or s.owner == 4, "A watch match starts with a striker")
		_check(guest.unpack(s.pack(), true) and guest.owner == s.owner, "The opening kick survives a handoff")
		var first := s.owner >> 2
		# After the first goal against each team, players who took control rotate
		# from the correct starting point, even if Red opened the match.
		for team in 2:
			guest.score[1 - team] = 1
			guest._kickoff(team, IDLE)
			_check(guest.owner == team * 4 + int(first == team), "The opening side's next player restarts")
		s.start(n)
		_check(s.owner == 0, "A manual match still gives the player the ball")
	_check(opening == [16, 16], "Both clubs win the toss equally across the low bits of the seed")


func _watch_skills() -> void:
	var skills := ["Finishing", "Speed", "Passing", "Saves"]
	for i in 4:
		_check(Sim.specialty(i) == skills[i] and Sim.specialty(i + 4) == skills[i], "Both teams have %s" % skills[i])
	_check(Sim.specialty(-1).is_empty() and Sim.specialty(8).is_empty(), "No specialty for a missing player")

	var s := _play()
	_advance(s, 12, {})
	_check(s.vel[1].length() > s.vel[2].length() and s.vel[5].length() > s.vel[6].length(), "The fast wings pull ahead")
	s = _play()
	s.pos[1] = Vector2(1, -10)
	_press(s, 0, "pass", Vector2.UP)
	var other := Sim.new()
	_check(other.unpack(s.pack()), "Hand off as a long pass leaves the foot")
	s.step({})
	other.step({7: {}})
	_check(s.action[1] == "dash" and s.dash_cooldown(1) == Sim.DASH_CD, "A speed specialist races to meet the pass")
	_check(other.dash_cooldown(1) == 0.0, "A human on the pitch keeps ordinary bot behavior")

	# A clear run presents an early chance to find the finisher.
	s = _play()
	s.pos[2] = Vector2(0, 5)
	s.owner = 2
	s.ball = s.pos[2] + Vector2.RIGHT * Sim.TOE
	s.pos[0] = Vector2(6, 1)
	for i in range(4, 7):
		s.pos[i] = Vector2(19, 10 - (i - 4) * 6)
	_advance(s, 26, {})
	_check(s.action[2] == "pass" and s.ball_v.x > 0 and s.ball_v.y < 0, "Passing specialist sees the early run")

	# A keeper's throw goes over an opponent. The receiver should meet it
	# at its landing point even if the host changes while it is in the air.
	s = _play()
	s.owner = 7
	s.pos[7] = Vector2(19.25, 0)
	s.pos[4] = Vector2(9.5, 0)
	s.ball = s.pos[7] + Vector2.LEFT * Sim.TOE
	_advance(s, 40, {})
	_check(s.height > 1.0 and other.unpack(JSON.parse_string(JSON.stringify(s.pack()))), "Resume the keeper's throw")
	_advance(s, 30, {})
	_advance(other, 30, {})
	_check(s.owner == 4 and other.pack() == s.pack(), "Both hosts see the receiver collect the throw")


func _watch_shots() -> void:
	# Repeat a clear shot with and without the finisher's extra accuracy.
	# Changing the seed varies the shot even with the same open corner.
	var strikes := []
	for seed_value in [1, 3]:
		var s := Sim.new()
		s.start(seed_value)
		_advance(s, 60)
		s.pos[0] = Vector2(15, 0.45)
		s.pos[7] = Vector2(19.5, 7)
		s.ball = s.pos[0] + Vector2.RIGHT * Sim.TOE
		var other := Sim.new()
		_check(other.unpack(s.pack()), "Start both attempts from the same positions")
		_advance(s, 17, {})
		_advance(other, 17, {3: {}})
		var target := s.aim(0)
		var error := absf(s.ball_v.angle_to(target - s.ball))
		_check(s.action[0] == "shoot" and other.action[0] == "shoot" and error < absf(other.ball_v.angle_to(target - other.ball)),
			"Finisher can pick the corner more accurately")
		strikes.append(s.ball_v)
	_check(strikes[0] != strikes[1], "Seeded variation changes the actual strike")

	var s := _play()
	_press(s, 0, "shoot", Vector2.DOWN)
	var other := Sim.new()
	_check(other.unpack(s.pack()), "Both keepers see the same shot")
	for step in 24:
		s.step({})
		other.step({3: {}})
		if s.pos[7].y > 0:
			break
	_check(s.pos[7].y > 0 and other.pos[7].y == 0, "The saves specialist reads the shot a little earlier")


func _bot_matches() -> void:
	var seen := {}
	var touches := {}
	var totals := [0, 0]
	var scorelines := {}
	var longest := 0
	var frame := Sim.new()
	for seed_value in [1, 2, 3, 4, 5, 6]:
		var s := Sim.new()
		s.start(seed_value)
		var loose := 0
		var valid := true
		while s.phase != "over" and s.tick < 13000:
			s.step({})
			seen[s.event_kind] = true
			if s.owner >= 0:
				touches[s.owner] = true
			loose = loose + 1 if s.owner == -1 and s.phase == "play" else 0
			longest = maxi(longest, loose)
			if s.tick % 115 == 0 and not frame.unpack(s.pack()):
				valid = false
				break
		_check(valid and frame.unpack(s.pack()), "Complete bot match stays within physical and handoff limits")
		_check(s.phase == "over" and (s.clock == 0.0 or s.score.max() == 5), "Match finishes within the time or goal limit")
		scorelines[Vector2i(s.score[0], s.score[1])] = true
		totals[0] += s.score[0]
		totals[1] += s.score[1]
	_check(scorelines.size() > 1, "A new match seed gives the same teams a fresh chance")
	for kind in ["pass", "shoot", "tackle", "dash", "steal", "save", "goal", "over"]:
		_check(seen.has(kind), "Bots produce %s" % kind)
	_check(touches.size() == 8, "Each position participates")
	_check(longest < 60 * 8, "No stuck free ball")
	_check(totals.min() >= 3 and totals[0] + totals[1] >= 12, "Both teams create chances and score")
