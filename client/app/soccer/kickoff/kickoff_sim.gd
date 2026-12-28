# SPDX-License-Identifier: Apache-2.0
class_name KickoffSim
extends RefCounted
## Four a side. Positions are metres on the pitch (x, z), with blue attacking toward +x.
## One step is 1/60 s. A missing slot is a computer player. For a human, send {move: Vector2,
## pass: bool, shoot: bool} with the buttons true only on the step they press them.
## The host runs the same game as a single player. No scene, wall clock or global random state.

enum Skill { FINISHING, SPEED, PASSING, SAVES }
const SPECIALTIES := ["Finishing", "Speed", "Passing", "Saves"]

const DT := 1.0 / 60.0
const CLOCK := 180.0
const WIN_SCORE := 5
const READY_S := 1.0
const GOAL_S := 1.8
const HALF_X := 21.0
const HALF_Z := 13.0
const POST := 3.3
const CROSSBAR := 2.45
const SPEED := 7.2
const DRIBBLE_SPEED := 6.4
const DASH_SPEED := 11.2
const DASH_CD := 1.6
const TACKLE_CD := 1.0

const COUNT := 8
const ACCEL := 44.0
const BRAKE := 58.0
const BODY := 0.39
const TOE := 0.72
const FOOT_HEIGHT := 0.84
const RADIUS := 0.18
const GRAVITY := 18.0
const DASH_TICKS := 16
const TACKLE_TICKS := 15
const PHASES := ["ready", "play", "goal", "over"]
const ACTIONS := ["", "pass", "shoot", "tackle", "dash", "save"]
const EVENTS := ["", "kickoff", "pass", "shoot", "tackle", "dash", "save", "steal", "goal", "over"]

var pos := PackedVector2Array()
var vel := PackedVector2Array()
var face := PackedVector2Array()
var ball := Vector2.ZERO
var ball_v := Vector2.ZERO
var height := 0.0                ## bottom of the ball above the turf, zero while rolling
var owner := -1                  ## slot in possession, -1 in flight or rolling free
var phase := "ready"
var clock := CLOCK
var pause_left := READY_S
var score: Array[int] = [0, 0]
var scorer := -1
var tick := 0
var action: Array[String] = []
var event_id := 0
var event_kind := ""
var event_slot := -1

var _seed := 1
var _opening_team := 0
var _rise := 0.0
var _last := -1                  ## last touch, for rebounds and credit on a shot
var _receiver := -1              ## who a pass is for
var _shot := false
var _age := 0                    ## steps with this owner or since the last kick
var _press := PackedInt32Array([-1, -1])   ## one defender per team closes down the ball
var _action_ticks := PackedInt32Array()
var _dash := PackedInt32Array()
var _tackle := PackedInt32Array()
var _stun := PackedInt32Array()
var _request := PackedInt32Array()
var _buffer := PackedInt32Array()          ## short queue for a first-time shot or kickoff pass

# Scratch space for the current tick. The next step always supplies the humans again.
var _human := 0
var _move := PackedVector2Array()
var _button := PackedInt32Array()
var _target := Vector2.ZERO


func _init() -> void:
	pos.resize(COUNT)
	vel.resize(COUNT)
	face.resize(COUNT)
	action.resize(COUNT)
	_action_ticks.resize(COUNT)
	_dash.resize(COUNT)
	_tackle.resize(COUNT)
	_stun.resize(COUNT)
	_request.resize(COUNT)
	_buffer.resize(COUNT)
	_move.resize(COUNT)
	_button.resize(COUNT)
	start()


## Only robot matches toss for kickoff. Bit 0 already picks the opening flank.
## The round format and seed travel together, including when a new captain takes over.
func _set_round(seed_value: int, watch_round: bool) -> void:
	_seed = seed_value & 0x7fffffff
	_opening_team = ((_seed >> 1) & 1) if watch_round else 0


func start(seed_value: int = 1, watch_round := false) -> void:
	_set_round(seed_value, watch_round)
	tick = 0
	clock = CLOCK
	score[0] = 0
	score[1] = 0
	event_id = 0
	event_kind = ""
	event_slot = -1
	_human = 0
	_kickoff(_opening_team)


## One side has already taken the opening kick. Each goal against a side gives
## its next human outfielder a turn. Read the current seats when play resets,
## so a handoff during a goal pause needs no extra rotation counter.
func _taker(team: int, conceded: int, controls: Dictionary) -> int:
	var first := team * 4
	var outfield: Array[int] = []
	for slot in range(first, first + 3):
		if controls.has(slot):
			outfield.append(slot)
	if outfield.is_empty():
		return first
	var previous := conceded if team == _opening_team else maxi(0, conceded - 1)
	return outfield[previous % outfield.size()]


func _kickoff(team: int, controls := {}) -> void:
	phase = "ready"
	pause_left = READY_S
	owner = _taker(team, score[1 - team], controls)
	scorer = -1
	ball = Vector2.ZERO
	ball_v = Vector2.ZERO
	height = 0.0
	_rise = 0.0
	_shot = false
	_last = owner
	_receiver = -1
	_age = 0
	_press.fill(-1)
	vel.fill(Vector2.ZERO)
	action.fill("")
	_action_ticks.fill(0)
	_dash.fill(0)
	_tackle.fill(0)
	_stun.fill(0)
	_request.fill(0)
	_buffer.fill(0)
	for i in COUNT:
		var s := _forward(i)
		var starts := i >> 2 == team
		face[i] = Vector2(s, 0)
		match i % 4:
			0:
				var flank := 1.8 if (_seed + score[0] + score[1]) % 2 == 1 else -1.8
				pos[i] = Vector2(-s * TOE, 0) if starts else Vector2(-s * 5.7, flank * s)
			1, 2:
				pos[i] = Vector2(-s * (4.7 if starts else 10.3), -5.7 if i % 4 == 1 else 5.7)
			3:
				pos[i] = Vector2(-s * 19.5, 0)
	if owner != team * 4:
		var center := pos[team * 4]
		pos[team * 4] = pos[owner]
		pos[owner] = center


static func _forward(slot: int) -> float:
	return 1.0 if slot < 4 else -1.0


static func _same(a: int, b: int) -> bool:
	return a >= 0 and b >= 0 and (a >> 2) == (b >> 2)


## Both teams have the same four specialties. Only a fully automated match
## uses them, so taking control always restores the normal handling.
static func specialty(slot: int) -> String:
	return SPECIALTIES[slot % 4] if slot >= 0 and slot < COUNT else ""


func _specialist(slot: int, skill: Skill) -> bool:
	return _human == 0 and slot % 4 == skill


func _bot(slot: int) -> bool:
	return (_human & (1 << slot)) == 0


## Stable variation for a particular decision. Looking ahead never advances a random sequence.
func _roll(key: int) -> float:
	var n := (_seed ^ (key * 83592791) ^ (tick * 19349663)) & 0x7fffffff
	n = ((n ^ (n >> 16)) * 0x45d9f3b) & 0x7fffffff
	n = ((n ^ (n >> 16)) * 0x45d9f3b) & 0x7fffffff
	return float(n & 65535) / 65536.0


func _event(kind: String, slot: int) -> void:
	event_id += 1
	event_kind = kind
	event_slot = slot


func _act(slot: int, kind: String, ticks: int) -> void:
	action[slot] = kind
	_action_ticks[slot] = ticks
	_event(kind, slot)


func dash_cooldown(slot: int) -> float:
	return _dash[slot] * DT if slot >= 0 and slot < COUNT else 0.0


func tackle_cooldown(slot: int) -> float:
	return _tackle[slot] * DT if slot >= 0 and slot < COUNT else 0.0


static func _stick(value: Variant) -> Vector2:
	if value is Vector2:
		var v: Vector2 = value
		if v.is_finite() and v.length_squared() > 0.0025:
			return v.limit_length()
	return Vector2.ZERO


func _inputs(controls: Dictionary) -> void:
	_human = 0
	_move.fill(Vector2.ZERO)
	_button.fill(0)
	for i in COUNT:
		if not controls.has(i):
			_buffer[i] = 0
			continue
		_human |= 1 << i
		var c: Variant = controls[i]
		if c is Dictionary:
			_move[i] = _stick(c.get("move"))
			if c.get("shoot") is bool and c["shoot"]:
				_button[i] = 2
			elif c.get("pass") is bool and c["pass"]:
				_button[i] = 1


func step(controls: Dictionary) -> void:
	if phase == "over":
		return
	tick += 1
	if phase == "goal":
		pause_left = maxi(0, roundi(pause_left / DT) - 1) * DT
		if pause_left <= 0.0:
			if clock <= 0.0 or maxi(score[0], score[1]) >= WIN_SCORE:
				_finish()
			else:
				_kickoff(1 - (scorer >> 2), controls)
		return
	_inputs(controls)
	if phase == "ready":
		# A tap in the last part of the countdown still kicks the ball.
		if pause_left <= 0.25 and _button[owner] != 0:
			_buffer[owner] = 1 if _button[owner] == 2 else -1
		pause_left = maxi(0, roundi(pause_left / DT) - 1) * DT
		if pause_left <= 0.0:
			phase = "play"
			_event("kickoff", owner)
		return

	_age += 1
	_timers()
	_positions()
	var carrier := owner
	for i in COUNT:
		if i == carrier or _stun[i] > 0:
			continue
		if _bot(i):
			_off_ball(i)
		elif _same(i, carrier):
			if _button[i] == 1:
				_request[i] = 45
			elif _button[i] == 2:
				_start_dash(i)
		elif _button[i] == 1:
			_start_dash(i)
		elif _button[i] == 2:
			if can_first_time_shot(i):
				_buffer[i] = 13
			else:
				_challenge(i)
	if carrier >= 0:
		if _bot(carrier):
			_attack(carrier)
		elif _button[carrier] == 2 or (_button[carrier] == 0 and _buffer[carrier] > 0):
			_shoot(carrier, _move[carrier])
		elif _button[carrier] == 1 or _buffer[carrier] < 0:
			_pass(carrier, pass_target(carrier, _move[carrier]))
		_buffer[carrier] = 0

	for i in COUNT:
		_run(i)
	_separate()
	if owner >= 0:
		_carry()
	else:
		_flight()
	clock = maxi(0, roundi(clock / DT) - 1) * DT
	# Even an end-to-end shot gets to reach the line. A save or rebound ends
	# the attempt immediately. The 2.5 s cap also bounds a resumed stale shot.
	if phase == "play" and clock <= 0.0 and not (_shot and owner < 0 and _age < 150):
		_finish()


func _timers() -> void:
	for i in COUNT:
		if _action_ticks[i] > 0:
			_action_ticks[i] -= 1
			if _action_ticks[i] == 0:
				action[i] = ""
		if _dash[i] > 0:
			_dash[i] -= 1
		if _tackle[i] > 0:
			_tackle[i] -= 1
		if _stun[i] > 0:
			_stun[i] -= 1
		if _request[i] > 0:
			_request[i] -= 1
		if _buffer[i] > 0 and owner != i:
			_buffer[i] -= 1


func _finish() -> void:
	phase = "over"
	pause_left = 0.0
	vel.fill(Vector2.ZERO)
	action.fill("")
	_action_ticks.fill(0)
	ball_v = Vector2.ZERO
	_rise = 0.0
	_event("over", scorer)


func _goal(team: int) -> void:
	score[team] += 1
	# A deflection or own goal goes to the closest player on the side that scored.
	scorer = _last
	if not _same(scorer, team * 4):
		scorer = team * 4
		for i in range(scorer + 1, scorer + 4):
			if pos[i].distance_squared_to(ball) < pos[scorer].distance_squared_to(ball):
				scorer = i
	phase = "goal"
	pause_left = GOAL_S
	owner = -1
	ball = Vector2(_forward(scorer) * (HALF_X + 0.58), ball.y)
	ball_v = Vector2.ZERO
	height = 0.0
	_rise = 0.0
	_shot = false
	_receiver = -1
	vel.fill(Vector2.ZERO)
	action.fill("")
	_action_ticks.fill(0)
	_event("goal", scorer)


# --- Footwork ---------------------------------------------------------------------------------------------------

static func _inside(p: Vector2) -> Vector2:
	return Vector2(clampf(p.x, BODY - HALF_X, HALF_X - BODY), clampf(p.y, BODY - HALF_Z, HALF_Z - BODY))


static func _drive(v: Vector2, stick: Vector2, speed: float) -> Vector2:
	var braking := stick == Vector2.ZERO or v.dot(stick) < 0.0
	return v.move_toward(stick * speed, (BRAKE if braking else ACCEL) * DT)


## A guest can show movement immediately. Use only its own stick, stop at the boards and leave
## ball contacts and collisions to the host. This does not change the simulation.
func predict(slot: int, move: Vector2, dt: float) -> Vector2:
	if slot < 0 or slot >= COUNT:
		return Vector2.ZERO
	var p := pos[slot]
	if phase != "play" or not is_finite(dt) or dt <= 0.0:
		return p
	var stick := _stick(move)
	if stick == Vector2.ZERO:
		stick = _save_assist(slot)
	var v := vel[slot]
	var secs := minf(0.25, dt)
	var n := 0
	while secs > 0.000001:
		if _stun[slot] > n + 1:
			v = _drive(v, Vector2.ZERO, 0.0)
		elif _action_ticks[slot] > n + 1 and owner != slot and action[slot] in ["dash", "tackle"]:
			v = face[slot] * _lunge_speed(slot, _action_ticks[slot] - n - 1)
		else:
			v = _drive(v, stick, DRIBBLE_SPEED if owner == slot else SPEED)
		p = _inside(p + v * minf(DT, secs))
		secs -= DT
		n += 1
	return p


## An incoming pass can be struck as soon as it reaches a teammate. The HUD
## uses the same check as the button handler.
func can_first_time_shot(slot: int) -> bool:
	return phase == "play" and owner == -1 and _receiver >= 0 and slot >= 0 and slot < COUNT \
			and slot != _last and _same(slot, _last) and _stun[slot] == 0 and pos[slot].distance_squared_to(ball) < 14.0


func calling(slot: int) -> bool:
	return slot >= 0 and slot < COUNT and _request[slot] > 0 and slot != owner and _same(slot, owner)


func _start_dash(i: int) -> void:
	if _dash[i] > 0 or action[i] == "tackle":
		return
	var dir := _move[i]
	if dir == Vector2.ZERO:
		dir = Vector2(_forward(i), 0.0) if _same(i, owner) else pos[i].direction_to(ball)
	if dir == Vector2.ZERO:
		dir = face[i]
	face[i] = dir.normalized()
	_dash[i] = roundi(DASH_CD / DT)
	_act(i, "dash", DASH_TICKS)


func _challenge(i: int) -> void:
	if _tackle[i] > 0:
		return
	var dir := _move[i]
	var to_ball := ball - pos[i]
	# Let a young player tackle a nearby runner even if their thumb is a little off.
	if to_ball.length_squared() < 3.8 * 3.8 or dir == Vector2.ZERO:
		dir = to_ball + ball_v.limit_length(SPEED) * 0.075
	if dir == Vector2.ZERO:
		dir = face[i]
	face[i] = dir.normalized()
	_tackle[i] = roundi(TACKLE_CD / DT)
	_act(i, "tackle", TACKLE_TICKS)


func _lunge_speed(i: int, left: int) -> float:
	if action[i] == "dash":
		return DASH_SPEED
	# A missed tackle commits the player, with a brief recovery to let a dribbler get away.
	return 10.1 if left > 5 else 1.8


func _run(i: int) -> void:
	var v := vel[i]
	var stick := _move[i]
	if _stun[i] > 0:
		v = _drive(v, Vector2.ZERO, 0.0)
	elif owner != i and action[i] in ["tackle", "dash"]:
		v = face[i] * _lunge_speed(i, _action_ticks[i])
	else:
		var speed := DRIBBLE_SPEED if owner == i else SPEED
		if _bot(i):
			speed = 5.10 if owner == i else 6.1
			if i % 4 == 3:
				speed = 5.25
			elif _specialist(i, Skill.SPEED):
				speed += 0.55
		v = _drive(v, stick, speed)
		if action[i] == "":
			if stick.length_squared() > 0.001:
				face[i] = stick.normalized()
			elif _bot(i) and owner != i and pos[i].distance_squared_to(ball) > 0.25:
				face[i] = pos[i].direction_to(ball)
	var next := _inside(pos[i] + v * DT)
	if next.x == pos[i].x:
		v.x = 0.0
	if next.y == pos[i].y:
		v.y = 0.0
	pos[i] = next
	vel[i] = v


func _separate() -> void:
	for i in COUNT:
		for j in range(i + 1, COUNT):
			var d := pos[j] - pos[i]
			var d2 := d.length_squared()
			if d2 >= 4.0 * BODY * BODY:
				continue
			var push := d * (BODY / sqrt(d2) - 0.5) if d2 > 0.000001 else Vector2(0, BODY)
			pos[i] = _inside(pos[i] - push)
			pos[j] = _inside(pos[j] + push)


# --- Kicks and control ------------------------------------------------------------------------------------------

## A stick toward a wing picks that post. With no clear vertical aim, look for the
## space the keeper left, usually the far corner. The preview and actual human shot agree.
func aim(slot: int, move := Vector2.ZERO) -> Vector2:
	if slot < 0 or slot >= COUNT:
		return Vector2.ZERO
	var s := _forward(slot)
	var keeper := 7 if slot < 4 else 3
	var near_goal := pos[keeper].x * s > HALF_X - 6.5
	var side := -signf(pos[keeper].y) if near_goal and absf(pos[keeper].y) > 0.35 else -signf(pos[slot].y)
	if side == 0.0:
		side = 1.0 if (_seed & 1) != 0 else -1.0
	var stick := _stick(move)
	var y := 2.45 * side
	# Diagonal running still gets help. Aim mostly up or down to insist on a post.
	if absf(stick.y) >= 0.75:
		y = signf(stick.y) * lerpf(1.65, 2.88, absf(stick.y))
	elif not near_goal or absf(pos[keeper].y) < 0.75:
		# With the keeper central, prefer a clear shot past the nearest defender.
		if _lane(slot, Vector2(s * HALF_X, y), true) < 0.8 and _lane(slot, Vector2(s * HALF_X, -y), true) > 1.0:
			y = -y
	return Vector2(s * HALF_X, y)


## Space along a passing lane. Ignore opponents behind the kick and beyond the target.
func _lane(i: int, target: Vector2, ignore_keeper := false) -> float:
	var p := pos[i]
	var line := target - p
	var span := line.length_squared()
	if span < 0.01:
		return 0.0
	var closest := 100.0
	var other := 4 if i < 4 else 0
	for j in range(other, other + (3 if ignore_keeper else 4)):
		var to := pos[j] - p
		var amount := to.dot(line) / span
		if amount > 0.01 and amount < 1.0:
			closest = minf(closest, to.distance_squared_to(line * amount))
	return sqrt(closest)


func _space(i: int) -> float:
	var nearest := 10000.0
	var other := 4 if i < 4 else 0
	for j in range(other, other + 4):
		nearest = minf(nearest, pos[i].distance_squared_to(pos[j]))
	return sqrt(nearest)


func _lead(i: int, j: int) -> Vector2:
	var t := minf(0.85, pos[i].distance_to(pos[j]) / 17.0)
	return _inside(pos[j] + vel[j].limit_length(SPEED) * t * 0.83)


## With no stick direction a pass looks for an open, advancing teammate. An explicit
## direction gets more weight, so a player can also choose to pass back to the keeper.
func pass_target(slot: int, move := Vector2.ZERO) -> int:
	if slot < 0 or slot >= COUNT:
		return -1
	var stick := _stick(move).normalized()
	var best := -INF
	var choice := -1
	var first := slot & 4
	var forward := _forward(slot)
	for mate in range(first, first + 4):
		if slot == mate:
			continue
		var to := pos[mate] - pos[slot]
		var distance := to.length()
		var value := clampf(to.x * forward, -12.0, 9.0) * 0.41 - absf(distance - 8.5) * 0.37
		value += minf(4.0, _space(mate)) * 0.7
		value += clampf(_lane(slot, _lead(slot, mate)) - 1.0, -1.0, 1.35) * 2.1
		value += stick.dot(to.normalized()) * 19.0
		if mate % 4 == 3 and stick.x * forward > -0.5:
			value -= 9.0
		if _stun[mate] > 0:
			value -= 5.0
		if _request[mate] > 0:
			value += 8.0
		if value > best:
			best = value
			choice = mate
	return choice


func _pass(i: int, j: int) -> void:
	var target := _lead(i, j)
	var distance := ball.distance_to(target)
	var speed := clampf(10.0 + distance * 0.65, 11.0, 21.0)
	if _specialist(i, Skill.PASSING):
		speed *= 1.09
	_launch(i, target, speed, 1.25, j)
	if _keeper(i) and _bot(i):
		# Throw over a forward who has followed their shot into the box. Drop it
		# back to foot height just before the teammate arrives.
		height = 1.0
		_rise = snappedf(clampf(9.0 * (distance / speed - 0.1), 2.0, 5.3), 1.0 / 4096.0)
	_request[j] = 0
	_act(i, "pass", 20)


func _shoot(i: int, stick: Vector2) -> void:
	var target := aim(i, stick)
	if _bot(i):
		# A defender closing down a shot can force a rushed finish.
		var spread := 1.65 if _space(i) < 2.4 else 0.82
		var finisher := _specialist(i, Skill.FINISHING)
		if finisher:
			spread *= 0.75
		target.y += (_roll(i + 502) * 2.0 - 1.0) * spread
		if _roll(i + 705) < (0.13 if finisher else 0.2):
			target.y *= 0.38
	var d := ball.distance_to(target)
	_launch(i, target, 21.4 if _bot(i) else 23.8, clampf(2.4 + d * 0.25, 2.5, 6.9), -1)
	_act(i, "shoot", 25)


func _launch(i: int, target: Vector2, speed: float, lift: float, receiver: int) -> void:
	var direction := ball.direction_to(target)
	if direction == Vector2.ZERO:
		direction = Vector2(_forward(i), 0)
	face[i] = direction
	owner = -1
	_last = i
	_receiver = receiver
	_shot = receiver < 0
	_age = 0
	ball_v = direction * speed
	height = 0.0
	_rise = lift


func _take(i: int, save: bool, steal: bool) -> void:
	if owner >= 0:
		_stun[owner] = 31
		_buffer[owner] = 0
	if save:
		face[i] = Vector2(_forward(i), 0)
		_act(i, "save", 24)
	else:
		if steal:
			_event("steal", i)
		if action[i] == "tackle":
			_action_ticks[i] = mini(_action_ticks[i], 6)
		elif action[i] == "dash":
			_action_ticks[i] = 0
			action[i] = ""
	owner = i
	_last = i
	_shot = false
	_receiver = -1
	_age = 0
	_request[i] = 0
	ball_v = vel[i].limit_length(DRIBBLE_SPEED)
	height = 0.0
	_rise = 0.0


func _keeper(i: int) -> bool:
	return i % 4 == 3 and pos[i].x * _forward(i) < -15.0 and absf(pos[i].y) < 6.0


func _carry() -> void:
	# A short touch ahead on each stride. A first touch comes in from wherever it was
	# received. A stationary player can hold or turn the ball without it creeping away.
	var running := minf(1.0, vel[owner].length() / DRIBBLE_SPEED)
	var step_size := running * 0.09 * (1.0 + sin(float(tick) * 0.31))
	var hands := _keeper(owner) and _bot(owner)
	if hands:
		height = minf(1.0, height + 0.125)
		face[owner] = Vector2(_forward(owner), 0)
	else:
		height = 0.0
	var toe := pos[owner] + face[owner] * (0.41 if hands else TOE + step_size)
	var old := ball
	ball = ball.move_toward(toe, 0.34)
	ball_v = vel[owner]
	if _crossed(old):
		return
	ball.x = clampf(ball.x, RADIUS - HALF_X, HALF_X - RADIUS)
	ball.y = clampf(ball.y, RADIUS - HALF_Z, HALF_Z - RADIUS)
	if hands or _age < 12 or (_keeper(owner) and _age < 43):
		return
	# Short protection on a fresh touch prevents the same two players trading the ball
	# every frame. A tackle reaches farther than just getting in a runner's way.
	var other := 4 if owner < 4 else 0
	var winner := -1
	var best := INF
	for i in range(other, other + 4):
		if _stun[i] > 0:
			continue
		var tackle := action[i] == "tackle" and _action_ticks[i] > 3
		if _bot(i) and _age < (28 if _bot(owner) else 38) and not _keeper(i):
			continue
		var reach := 1.43 if tackle else 0.42
		if _keeper(i):
			reach = maxf(reach, 1.08)
		var d := pos[i].distance_squared_to(ball)
		if d < reach * reach and d < best:
			best = d
			winner = i
	if winner != -1:
		_take(winner, _keeper(winner), true)


## Test the line at the exact crossing, so a fast diagonal shot cannot miss a post between steps.
func _crossed(old: Vector2) -> bool:
	if absf(ball.x) < HALF_X or absf(ball.y) > POST + 0.7:
		return false
	var dx := ball.x - old.x
	var k := clampf((signf(ball.x) * HALF_X - old.x) / dx, 0.0, 1.0) if dx != 0.0 else 1.0
	var at_post := lerpf(old.y, ball.y, k)
	if absf(at_post) > POST - RADIUS or height > CROSSBAR - 2.0 * RADIUS:
		return false
	_goal(0 if ball.x > 0.0 else 1)
	return true


func _flight() -> void:
	var old := ball
	ball += ball_v * DT
	# Quantise the two scalar flight values; positions and velocities already live in
	# float32 vectors. A JSON round trip in the middle of a lob can resume the same arc.
	_rise = snappedf(_rise - GRAVITY * DT, 1.0 / 4096.0)
	height = snappedf(height + _rise * DT, 1.0 / 4096.0)
	if height <= 0.0:
		height = 0.0
		_rise = snappedf(-_rise * 0.32, 1.0 / 4096.0) if _rise < -1.8 else 0.0
	ball_v = ball_v.move_toward(Vector2.ZERO, (4.4 if height == 0.0 else 0.85) * DT)
	if _crossed(old):
		return
	# Low boards keep the ball in play. Even in a corner a player can reach it.
	if absf(ball.x) >= HALF_X:
		ball.x = signf(ball.x) * (HALF_X - RADIUS)
		ball_v.x *= -0.68
		_shot = false
		_receiver = -1
	if absf(ball.y) > HALF_Z - RADIUS:
		ball.y = signf(ball.y) * (HALF_Z - RADIUS)
		ball_v.y *= -0.71
		_shot = false
		_receiver = -1
	_receive()


func _receive() -> void:
	var winner := -1
	var best := INF
	for i in COUNT:
		if _stun[i] > 0 or (i == _last and _age < 14):
			continue
		var teammate := _same(i, _last)
		if teammate and _shot:
			continue
		var save := _keeper(i) and not teammate
		if height > (2.03 if save else FOOT_HEIGHT):
			continue
		var reach := 0.77
		if save:
			reach = 1.05
		elif action[i] == "tackle":
			reach = 1.38
		elif _shot:
			reach = 0.52
		elif i == _receiver:
			reach = 1.24
		elif not _bot(i):
			reach = 1.05
		var dist := pos[i].distance_squared_to(ball)
		if dist < reach * reach and dist < best:
			best = dist
			winner = i
	if winner >= 0:
		var changed := not _same(winner, _last)
		_take(winner, changed and _keeper(winner), changed)


# --- Computer teammates and opponents ---------------------------------------------------------------------------

func _positions() -> void:
	# Aim a little ahead of a running player. For a loose ball, choose one interceptor
	# on either side. A small preference for the current one stops two bots swapping jobs.
	_target = _inside(ball + ball_v * (0.16 if owner < 0 else 0.22))
	for team in 2:
		var first := team * 4
		var nearest := -1
		var cost := INF
		if not _same(first, owner):
			for i in range(first, first + 3):
				var d := pos[i].distance_to(_target)
				if not _bot(i):
					# Give a human making the challenge the lane. If they stop chasing,
					# a teammate steps in without waiting for another touch.
					if d > 3.4 or _move[i].dot(pos[i].direction_to(_target)) < 0.25:
						continue
					d -= 1.5
				if _press[team] == i:
					d -= 1.15
				if _stun[i] > 0:
					d += 2.5
				if d < cost:
					cost = d
					nearest = i
			if _same(first, _receiver) and _bot(_receiver):
				nearest = _receiver
		_press[team] = nearest
	for i in COUNT:
		if not _bot(i):
			if _move[i] == Vector2.ZERO and _button[i] == 0:
				_move[i] = _save_assist(i)
			continue
		var dest: Vector2
		if i == owner:
			dest = _dribble_to(i)
		elif i % 4 == 3:
			dest = _guard(i, _specialist(i, Skill.SAVES))
		elif _press[i >> 2] == i:
			dest = _intercept(i)
		elif _same(i, owner) or _same(i, _receiver):
			dest = _support(i)
		else:
			dest = _cover(i)
		var d := _inside(dest) - pos[i]
		_move[i] = (d * 1.55).limit_length() if d.length_squared() > 0.005 else Vector2.ZERO


## At the first kickoff only, give a new player a little space to learn the stick.
func _opening() -> bool:
	return owner == 0 and _human == 1 and score[0] + score[1] == 0 and clock > CLOCK - 2.7 and pos[0].x < 9.0


func _intercept(i: int) -> Vector2:
	if _opening():
		return Vector2(11.3, ball.y * 0.55 + (-1.7 if (_seed & 1) == 1 else 1.7))
	if owner >= 0:
		return _target
	# Meet the keeper's throw where it drops to foot height. Chasing the
	# ball overhead lets a defender walk onto the pass behind the runner.
	if _human == 0 and i == _receiver and height > FOOT_HEIGHT:
		var fall := (_rise + sqrt(_rise * _rise + 2.0 * GRAVITY * (height - FOOT_HEIGHT))) / GRAVITY
		return ball + ball_v * fall
	# Close the gap at the earliest attainable point of a moving pass.
	var t := minf(0.65, pos[i].distance_to(ball) / maxf(6.0, ball_v.length() + 5.2))
	return ball + ball_v * t


## A resting human keeper can follow a long shot across the goal. Use the same
## reaction delay as a bot, with no movement upfield or help outside the box.
func _save_assist(i: int) -> Vector2:
	if not _shot or not _keeper(i) or ball_v.x * _forward(i) >= -1.0:
		return Vector2.ZERO
	return Vector2(0.0, clampf((_guard(i).y - pos[i].y) * 1.75, -0.78, 0.78))


func _guard(i: int, quick_save := false) -> Vector2:
	var s := _forward(i)
	var depth := HALF_X + s * ball.x
	if _same(i, owner):
		return Vector2(-s * 18.4, clampf(ball.y * 0.21, -2.0, 2.0))
	if owner < 0 and depth < 5.6 and absf(ball.y) < 5.8 and ball_v.length_squared() < 65.0:
		return _intercept(i)
	if owner >= 0 and depth < 4.5 and absf(ball.y) < 4.8:
		return _target
	var x := lerpf(19.75, 18.15, clampf((11.0 - depth) / 8.0, 0.0, 1.0))
	var y := clampf(ball.y * 3.2 / maxf(4.0, depth), -2.55, 2.55)
	if _shot and ball_v.x * s < -1.0:
		# Watch the strike before diving. Long shots leave time to get across,
		# short ones can catch a keeper on the wrong foot.
		var reaction := 9 + ((_seed ^ ((tick - _age) * 31) ^ (i * 23)) % 10)
		if quick_save:
			reaction -= 2
		if _age < reaction:
			return pos[i]
		var t := maxf(0.0, (-s * x - ball.x) / ball_v.x)
		y = clampf(ball.y + t * ball_v.y, -3.1, 3.1)
	return Vector2(-s * x, y)


## A runner offers a forward pass on one flank and a second player stays available
## behind the ball. When a wing carries it, the centre forward cuts toward the far post.
func _support(i: int) -> Vector2:
	var s := _forward(i)
	var x := s * ball.x
	var role := i % 4
	var holder := (owner if owner >= 0 else _receiver) % 4
	# Every few kickoffs, swap runs as the ball goes wide. The opposite
	# wing cuts inside for a shot and the finisher drops back to cover.
	if _human == 0 and (holder == 1 or holder == 2) and (_seed + score[0] + score[1]) % 3 == 0:
		role = 3 - holder if role == 0 else 0
	var flank := -1.0 if role == 1 else 1.0
	if role == 0:
		var across := -1.0 if ball.y > 0.0 else 1.0
		return Vector2(s * clampf(x + 7.3, -5.0, 17.4), across * 2.5)
	var up := holder == 0 and (role == 1) == ((_seed + score[0] + score[1]) % 2 == 0)
	if holder == 3:
		return Vector2(s * -9.0, flank * 6.7)
	var ahead := 5.7 if up else -4.6
	var width := lerpf(7.7, 4.4, clampf((x - 3.0) / 12.0, 0.0, 1.0))
	return Vector2(s * clampf(x + ahead, -13.1, 16.3), flank * width)


## The nearest player presses. The other two screen the goal and guard the opposite run.
func _cover(i: int) -> Vector2:
	var s := _forward(i)
	var behind := s * ball.x
	var press := _press[i >> 2]
	var left := -1.0 if (i - press + 3) % 3 == 1 else 1.0
	var depth := clampf(behind - (4.5 if left * ball.y > 0.0 else 7.8), -16.8, 3.2)
	var across := lerpf(5.3, 2.8, clampf((2.0 - behind) / 17.0, 0.0, 1.0))
	# The deeper fullback narrows to screen the inside lane once the attack advances.
	if left * ball.y < -0.5:
		across *= lerpf(1.0, 0.65, clampf(-behind / 9.0, 0.0, 1.0))
	var y := clampf(ball.y * 0.31, -2.3, 2.3) + left * across
	return Vector2(s * depth, y)


func _dribble_to(i: int) -> Vector2:
	var s := _forward(i)
	if i % 4 == 3:
		return pos[i]
	var p := pos[i]
	var y := p.y * 0.64
	# Bend a run around an approaching defender, returning toward the middle in the box.
	var closest := 4.8
	var other := 4 if i < 4 else 0
	for j in range(other, other + 3):
		var d := pos[j] - p
		if d.x * s > 0.0 and d.x * s < closest and absf(d.y) < 2.2:
			closest = d.x * s
			var around := -signf(d.y) if absf(d.y) > 0.12 else (-1.0 if (i + _seed) % 2 == 0 else 1.0)
			y = p.y + around * (2.8 - absf(d.y))
	return Vector2(s * minf(HALF_X - BODY, s * p.x + 4.3), clampf(y, -9.5, 9.5))


func _off_ball(i: int) -> void:
	# The quick wing uses a regular dash to meet a long pass.
	if i == _receiver and _age == 1 and _specialist(i, Skill.SPEED) \
			and pos[i].distance_squared_to(ball) > 7.0 * 7.0 and _move[i].length_squared() > 0.64:
		_start_dash(i)
	if owner < 0 or _same(i, owner) or _tackle[i] > 0 or _opening():
		return
	if i != _press[i >> 2] and i % 4 != 3:
		return
	if _age < 20 or (tick + i) % 6 != 0:
		return
	var radius := 2.05 if _bot(owner) else 1.8
	if pos[i].distance_squared_to(ball) < radius * radius and _roll(i + 73) < 0.36:
		_challenge(i)


func _attack(i: int) -> void:
	if _age < 8:
		return
	# Listen for a human's run before choosing the usual pass or shot.
	var first := i & 4
	for j in range(first, first + 4):
		if _request[j] > 0 and j != i and not _bot(j) and pos[i].distance_squared_to(pos[j]) < 22.0 * 22.0 \
				and _lane(i, _lead(i, j)) > 0.64:
			_pass(i, j)
			return
	# Mix in a quick pass from the centre spot before the opposition closes in.
	if _age == 14 and event_kind == "kickoff" and i == event_slot and _roll(i + 51) < 0.4:
		var wing := first + (1 if _roll(i + 38) < 0.5 else 2)
		if _lane(i, _lead(i, wing)) > 1.1:
			_pass(i, wing)
			return
	if (tick + i) % 7 != 0:
		return
	if i % 4 == 3:
		if _age >= 30:
			_pass(i, pass_target(i))
		return
	var s := _forward(i)
	var goal_dist := HALF_X - s * pos[i].x
	var strike := goal_dist < 11.6 and absf(pos[i].y) < 7.5
	var space := _space(i)
	if strike and _age >= 13 and (goal_dist < 5.0 or _lane(i, aim(i), true) > 0.8):
		if space < 2.6 or goal_dist < 6.2 or _roll(i + 13) < 0.37:
			_shoot(i, Vector2.ZERO)
			return
	# The passer spots a clear forward run before the pressure arrives.
	var early := _specialist(i, Skill.PASSING) and _age >= 20
	if _age < 35 and not early:
		return
	var j := pass_target(i)
	var gain := s * (pos[j].x - pos[i].x)
	var lane := _lane(i, _lead(i, j))
	var under_pressure := space < 2.7 and _space(j) > 1.0
	if lane > 1.08 and (_age > 155 or (under_pressure and gain > -4.5) \
			or (early and gain > 2.5 and _space(j) > 1.75) \
			or (gain > 2.5 and _age >= 44 and _roll(i + 32) < 0.27)):
		_pass(i, j)
	elif strike and (space < 1.8 or _age > 76):
		_shoot(i, Vector2.ZERO)


# --- Handoff ----------------------------------------------------------------------------------------------------
# A numeric row for the match followed by eight identical rows. Times are integer steps.
# Only the two vertical scalars need special treatment for an exact JSON round trip.
const VERSION := 1
const HEADER := 25
const ROW := 13


func pack() -> Array:
	var a := [VERSION, tick, PHASES.find(phase), roundi(clock / DT), roundi(pause_left / DT),
		score[0], score[1], scorer, owner, ball.x, ball.y, ball_v.x, ball_v.y,
		roundi(height * 4096.0), roundi(_rise * 4096.0), _seed, _age, _last, _receiver,
		int(_shot), event_id, EVENTS.find(event_kind), event_slot, _press[0], _press[1]]
	for i in COUNT:
		a.append_array([pos[i].x, pos[i].y, vel[i].x, vel[i].y, face[i].x, face[i].y,
			ACTIONS.find(action[i]), _action_ticks[i], _dash[i], _tackle[i], _stun[i], _request[i], _buffer[i]])
	return a


## A rejected frame leaves the last good picture intact. Never index a table or assign to
## live state until every field has been checked, including the last player's timers.
func unpack(state: Array, watch_round := false) -> bool:
	if not _valid(state):
		return false
	tick = int(state[1])
	phase = PHASES[int(state[2])]
	clock = int(state[3]) * DT
	pause_left = int(state[4]) * DT
	score[0] = int(state[5])
	score[1] = int(state[6])
	scorer = int(state[7])
	owner = int(state[8])
	ball = Vector2(state[9], state[10])
	ball_v = Vector2(state[11], state[12])
	height = float(state[13]) / 4096.0
	_rise = float(state[14]) / 4096.0
	_set_round(int(state[15]), watch_round)
	_age = int(state[16])
	_last = int(state[17])
	_receiver = int(state[18])
	_shot = int(state[19]) == 1
	event_id = int(state[20])
	event_kind = EVENTS[int(state[21])]
	event_slot = int(state[22])
	_press[0] = int(state[23])
	_press[1] = int(state[24])
	for i in COUNT:
		var j := HEADER + ROW * i
		pos[i] = Vector2(state[j], state[j + 1])
		vel[i] = Vector2(state[j + 2], state[j + 3])
		face[i] = Vector2(state[j + 4], state[j + 5])
		action[i] = ACTIONS[int(state[j + 6])]
		_action_ticks[i] = int(state[j + 7])
		_dash[i] = int(state[j + 8])
		_tackle[i] = int(state[j + 9])
		_stun[i] = int(state[j + 10])
		_request[i] = int(state[j + 11])
		_buffer[i] = int(state[j + 12])
	return true


static func _whole(value: float, lo: int, hi: int) -> bool:
	return value >= lo and value <= hi and value == floorf(value)


static func _valid(a: Array) -> bool:
	if a.size() != HEADER + COUNT * ROW:
		return false
	for value: Variant in a:
		if typeof(value) != TYPE_INT and typeof(value) != TYPE_FLOAT:
			return false
		if not is_finite(float(value)) or absf(float(value)) > 2147483647.0:
			return false
	if a[0] != VERSION or not _whole(a[1], 0, 13000) or not _whole(a[2], 0, PHASES.size() - 1) \
			or not _whole(a[3], 0, roundi(CLOCK / DT)) or not _whole(a[4], 0, roundi(GOAL_S / DT)):
		return false
	if not _whole(a[5], 0, WIN_SCORE) or not _whole(a[6], 0, WIN_SCORE) \
			or not _whole(a[7], -1, 7) or not _whole(a[8], -1, 7):
		return false
	if absf(a[9]) > HALF_X + 0.6 or absf(a[10]) > HALF_Z or Vector2(a[11], a[12]).length_squared() > 25.0 * 25.0 \
			or not _whole(a[13], 0, 3 * 4096) or not _whole(a[14], -8 * 4096, 8 * 4096):
		return false
	if not _whole(a[15], 0, 0x7fffffff) or not _whole(a[16], 0, 11000) \
			or not _whole(a[17], -1, 7) or not _whole(a[18], -1, 7) or not _whole(a[19], 0, 1):
		return false
	if not _whole(a[20], 0, 130000) or not _whole(a[21], 0, EVENTS.size() - 1) or not _whole(a[22], -1, 7) \
			or not _whole(a[23], -1, 3) or (a[24] != -1 and not _whole(a[24], 4, 7)):
		return false
	# Ready and live games can still score. A frame already at the win limit
	# must be celebrating or finished, or the next goal would be out of range.
	if a[2] <= 1 and (a[5] == WIN_SCORE or a[6] == WIN_SCORE or a[7] != -1):
		return false
	if (a[2] == 0 and (a[8] < 0 or int(a[8]) % 4 == 3 or a[4] > roundi(READY_S / DT))) \
			or (a[2] == 2 and (a[7] < 0 or a[8] != -1)):
		return false
	if (a[2] == 0 or a[2] == 2) != (a[4] > 0) or (a[8] >= 0 and (a[18] != -1 or a[19] != 0)) \
			or (a[18] >= 0 and not _same(int(a[17]), int(a[18]))) \
			or (a[19] == 1 and a[18] != -1):
		return false
	for i in COUNT:
		var j := HEADER + i * ROW
		if absf(a[j]) > HALF_X or absf(a[j + 1]) > HALF_Z \
				or Vector2(a[j + 2], a[j + 3]).length_squared() > 12.0 * 12.0 \
				or absf(Vector2(a[j + 4], a[j + 5]).length_squared() - 1.0) > 0.001:
			return false
		if not _whole(a[j + 6], 0, ACTIONS.size() - 1) or not _whole(a[j + 7], 0, 25) \
				or (a[j + 6] == 0) != (a[j + 7] == 0) \
				or not _whole(a[j + 8], 0, roundi(DASH_CD / DT)) or not _whole(a[j + 9], 0, roundi(TACKLE_CD / DT)) \
				or not _whole(a[j + 10], 0, 31) or not _whole(a[j + 11], 0, 45) or not _whole(a[j + 12], -1, 13):
			return false
	return true
