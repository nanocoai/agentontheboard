# SPDX-License-Identifier: Apache-2.0
class_name KickoffSession
extends RefCounted
## A friendly in one club. Only the captain simulates the match (as in live padel). The server owns
## the eight seats, checks the sender and elects another captain on disconnect. The next captain
## continues the last complete frame. There is deliberately no report to the league or coin ledger.
## The same simulation runs offline. No networking, timers or Nodes are needed to play against bots.

const PASS := 1
const SHOOT := 2
const FORMAT := 1
# Extra word on a watch match only. Normal club matches retain their original format.
const WATCH_FORMAT := 2
const FRAME_STEP := 1.0 / 20.0
const EDGE_GAP := 1.0 / 28.0
const JOIN_EVERY := 2.2
const JOIN_TIMEOUT := 9.0
const RECOVER_TIMEOUT := 45.0   # a new transport can take 20s and need backoff
const STALE_ROSTER := 6.0
const BOT_AFTER := 1.35
const NEUTRAL_AFTER := 0.30
const END := "over"
const EMPTY := ["", "", "", "", "", "", "", ""]
const ZEROES := [0, 0, 0, 0, 0, 0, 0, 0]
# Numbers in the wire header are integers, including after a JSON round trip.
const BODY := 10 # [format, round, eight input acknowledgements, ...packed match]
static var _sequence := 0

var sim := KickoffSim.new()
var online := false
var joined := false
var connected := true
var assist := false # a computer fills in while an online player opens the menu
var watching := false # individual choice, also works in solo practice
var watch_round := false # captain's choice at kickoff, including for late arrivals
var all_robots := false
var problem := ""
var me := ""
var slot := -1
var captain := -1
var slots: Array = EMPTY.duplicate()
var room := ""
var revision := -1
var round_id := 0 # zero in the lobby
var now := 0.0
var frame_at := -100.0
var frame_count := 0
var latency := 0.09 # end-to-end time from an input to its acknowledgement (s)
var sent := 0

var _send: Callable
var _preferred := -1
var _open := true
var _ready_since := 0.0
var _last_join := -JOIN_EVERY
var _last_roster := -JOIN_EVERY
var _last_sent := -1.0
var _next_send := 0.0
var _last_frame := -1
var _lag := 0.0
var _controls := {}
var _acks: Array = ZEROES.duplicate()
var _edges: Array = ZEROES.duplicate()
var _seen: Array = ZEROES.duplicate()
var _edge_seq := 0
var _edge_bits := 0
var _edge_time := -1.0
var _queued := 0
var _timestamps := {}
var _ready_for_frames := false
var _returning := false
# Only set by the browser. Its transport is bound to one expiring invitation.
var resume_invite := false


func practice(person := "local") -> void:
	me = person if not person.is_empty() else "local"
	slots[0] = me
	slot = 0
	captain = slot
	joined = true


func join(person: String, preferred: int, transport: Callable, link_up := true) -> void:
	online = true
	me = person
	_send = transport
	_preferred = clampi(preferred, -1, 1)
	connected = link_up
	if person.is_empty():
		problem = "forbidden"
	elif connected:
		_hello()


func is_captain() -> bool:
	return joined and captain == slot and slot >= 0


func missing_roster() -> bool:
	return online and connected and joined and now - _last_roster > STALE_ROSTER


func waiting() -> bool:
	return online and problem.is_empty() and (not joined or not connected or missing_roster() \
			or (not is_captain() and not _ready_for_frames))


func slow() -> bool:
	return online and joined and (not connected or (not is_captain() and now - frame_at > 0.65))


func players() -> int:
	return 8 - slots.count("")


func close() -> void:
	if not _open:
		return
	_open = false
	if online and connected and problem not in ["duplicate", "full", "forbidden"]:
		_out({"op": "leave"})
	joined = false
	_send = Callable()


func set_connected(is_up: bool) -> void:
	if not online or not _open or is_up == connected or not problem.is_empty():
		return
	if not is_up and slot >= 0:
		_preferred = slot >> 2
	connected = is_up
	_returning = not room.is_empty()
	joined = false
	_ready_since = now
	_ready_for_frames = false
	_queued = 0
	_edge_bits = 0
	_timestamps.clear()
	_controls.clear()
	if is_up:
		_hello()


func _hello() -> void:
	_last_join = now
	_out({"op": "join", "team": _preferred})


func _out(msg: Dictionary) -> void:
	if _send.is_valid():
		msg["t"] = "kickoff"
		sent += 1
		_send.call(msg)


## The first player can start immediately. No peer can restart somebody else's play mid-match.
func start_match(watch := false, seed_value := 0) -> bool:
	if not _open or not is_captain() or not problem.is_empty() or (round_id > 0 and sim.phase != END):
		return false
	round_id += 1
	watch_round = watch
	watching = watch
	all_robots = watch
	sim.start(seed_value if seed_value > 0 else round_id, watch_round)
	_lag = 0.0
	_queued = 0
	_last_sent = -1.0
	_controls.clear()
	for i in 8:
		_seen[i] = now
	return true


func set_watching(on: bool) -> void:
	watching = on
	# Don't kick on the way back because of a button pressed before letting go.
	_queued = 0
	_edge_bits = 0
	_last_sent = -1.0


func advance(delta: float, stick := Vector2.ZERO, pressed := 0) -> void:
	if not _open or not problem.is_empty():
		return
	now += maxf(delta, 0.0)
	if online:
		if connected and (now - _last_join >= JOIN_EVERY or (not joined and now - _last_join >= 0.8)):
			_hello()
		if not joined or not connected:
			if now - _ready_since > (RECOVER_TIMEOUT if not connected or _returning else JOIN_TIMEOUT):
				problem = "unavailable"
			return
		if missing_roster():
			# Pause the last known state while Link restores the socket. Never advance a
			# private copy of the match while another player may be taking over.
			if now - _last_roster > RECOVER_TIMEOUT:
				problem = "unavailable"
			return
		if not is_captain() and now - maxf(_ready_since, frame_at) > JOIN_TIMEOUT + 3:
			problem = "unavailable"
			return
	if not joined:
		return
	stick = stick.limit_length()
	if watching or assist:
		_queued = 0
		stick = Vector2.ZERO
	else:
		_queued |= pressed & 3
	if is_captain():
		if round_id > 0 and sim.phase != END:
			# Never run minutes of old controls after a backgrounded app wakes up.
			_lag += clampf(delta, 0.0, 0.15)
			while _lag + 0.0000001 >= KickoffSim.DT:
				_step(stick)
				_lag -= KickoffSim.DT
		if online:
			var gap := 0.3 if round_id <= 0 or sim.phase == END else FRAME_STEP
			if _due(gap):
				_frame()
	elif _ready_for_frames and round_id > 0 and sim.phase != END:
		if _due(FRAME_STEP, _queued != 0):
			_input(stick)


## Carry the fractional render frame forward. At 30 FPS a fixed 50 ms wait after each send
## costs a whole frame every time, reducing the update rate to 15 Hz. Never send a backlog.
func _due(period: float, edge := false) -> bool:
	if _last_sent < 0.0 or (edge and now - _last_sent >= EDGE_GAP):
		_next_send = now + period
		return true
	if now + 0.0001 < _next_send:
		return false
	_next_send += period
	if _next_send <= now:
		_next_send = now + period
	return true


func _step(stick: Vector2) -> void:
	if watching or assist:
		_controls.erase(slot)
	else:
		_controls[slot] = {"move": stick, "pass": bool(_queued & PASS), "shoot": bool(_queued & SHOOT)}
	_queued = 0
	if online:
		for i in 8:
			if i == slot or String(slots[i]).is_empty():
				continue
			var age := now - float(_seen[i])
			if age > BOT_AFTER or (watch_round and not _controls.has(i)):
				_controls.erase(i)
			elif age > NEUTRAL_AFTER or not _controls.has(i):
				_controls[i] = {"move": Vector2.ZERO}
	all_robots = _controls.is_empty()
	var was := sim.phase
	sim.step(_controls)
	if was != sim.phase:
		_last_sent = -1.0
	# Button presses are edges. Holding a direction across multiple simulation steps is OK.
	for i: int in _controls:
		var cmd: Dictionary = _controls[i]
		cmd["pass"] = false
		cmd["shoot"] = false


func _message(op: String, body: Array) -> void:
	_sequence += 1
	_last_sent = now
	if op == "input":
		if _timestamps.size() >= 48:
			_timestamps.erase(_timestamps.keys()[0])
		_timestamps[_sequence] = now
	_out({"op": op, "room": room, "rev": revision, "seq": _sequence, "state": body})


func _frame() -> void:
	var body := [FORMAT, round_id]
	if round_id > 0:
		body.append_array(_acks)
		if watch_round:
			body[0] = WATCH_FORMAT
			body.append(int(all_robots))
		body.append_array(sim.pack())
	_message("frame", body)


func _input(stick: Vector2) -> void:
	if _queued != 0:
		_edge_seq = _sequence + 1
		_edge_bits = _queued
		_edge_time = now
		_queued = 0
	if now - _edge_time > 0.25:
		_edge_bits = 0
	_message("input", [FORMAT, round_id, roundi(stick.x * 1000), roundi(stick.y * 1000), _edge_seq, 4 if watching or assist else _edge_bits])


func receive(m: Dictionary) -> void:
	if not online or not connected or not _open or not problem.is_empty() or not m.get("t") is String or m.t != "kickoff":
		return
	match m.get("op"):
		"roster":
			_roster(m)
		"error":
			if m.get("code") is String and m.code == "duplicate" and _returning and now - _ready_since < 8.0:
				return # the old connection can take eight seconds to expire
			if str(m.get("code", "")) == "resync":
				if now - _last_join > 0.3:
					_hello()
			else:
				problem = str(m.get("code", "unavailable"))
		"frame", "input":
			if not joined or not m.get("room") is String or m.room != room or not _integer(m.get("rev"), revision, revision):
				return
			var body: Variant = m.get("state")
			if not body is Array or (body as Array).size() < 2 or (body as Array).size() > 450:
				return
			if not _integer(m.get("slot"), 0, 7) or not _integer(m.get("seq"), 1):
				return
			if not _integer(body[0], FORMAT, WATCH_FORMAT if m.op == "frame" else FORMAT) or not _integer(body[1], 0):
				return
			var who := int(m.slot)
			if String(slots[who]).is_empty() or who == slot:
				return
			if m.op == "frame" and who == captain:
				_read_frame(int(m.seq), body)
			elif m.op == "input" and is_captain() and round_id > 0 and body[1] == round_id:
				_read_input(who, int(m.seq), body)


static func _integer(v: Variant, low: int, high := 2147483647) -> bool:
	return (v is int or v is float) and v >= low and v <= high and int(v) == v


func _roster(m: Dictionary) -> void:
	if not m.get("room") is String or m.room.is_empty() or not _integer(m.get("rev"), 0):
		return
	if not _integer(m.get("host"), 0, 7) or not m.get("slots") is Array or m.slots.size() != 8:
		return
	var seats: Array = m.slots
	if not seats.has(me) or not seats[int(m.host)] is String or seats[int(m.host)] == "":
		return
	for p: Variant in seats:
		if not p is String or (p != "" and seats.count(p) != 1):
			return
	if room == m.room and revision > m.rev:
		return
	_last_roster = now
	# A phone can switch networks while watching alone. If the relay went to
	# sleep, only the first phone back in an empty invite may resume its frame.
	# Never carry a game into a club, a different invite, or a friend's lobby.
	var resume := resume_invite and _returning and round_id > 0 and seats.count("") == 7
	_returning = false
	if joined and room == m.room and revision == m.rev:
		return
	var changed := room != String(m.room)
	if changed:
		if not resume:
			watch_round = false
			watching = false
			all_robots = false
			round_id = 0
			sim.start()
		_controls.clear()
		frame_count = 0
		frame_at = -100.0
		_edge_bits = 0
		_queued = 0
		_timestamps.clear()
	var handoff: bool = changed or captain != m.host or not joined
	if handoff:
		_ready_since = now
		_ready_for_frames = false
		_last_frame = -1
		_lag = 0.0
	for i in 8:
		if changed or not joined or slots[i] != seats[i]:
			_controls.erase(i)
			_seen[i] = now
			_edges[i] = 0
			_acks[i] = 0
	slots = seats.duplicate()
	slot = slots.find(me)
	captain = int(m.host)
	room = m.room
	revision = int(m.rev)
	joined = true
	if is_captain():
		if handoff:
			# Guests never receive each other's inputs. On promotion allow a fresh
			# input to arrive before letting a bot take a human's first touch.
			_controls.clear()
			_seen.fill(now)
		_ready_for_frames = true
		_last_sent = -1.0


func _read_input(who: int, seq: int, a: Array) -> void:
	if a.size() != 6 or seq <= int(_acks[who]):
		return
	if not _integer(a[2], -1000, 1000) or not _integer(a[3], -1000, 1000) \
			or not _integer(a[4], 0, seq) or not _integer(a[5], 0, 4):
		return
	if a[5] == 4:
		_acks[who] = seq
		_controls.erase(who)
		_seen[who] = now - BOT_AFTER - 1.0
		return
	var cmd: Dictionary = _controls.get(who, {})
	cmd["move"] = Vector2(float(a[2]), float(a[3])).limit_length(1000.0) * 0.001
	if a[4] > _edges[who]:
		_edges[who] = int(a[4])
		var bits := int(a[5])
		if bits & PASS:
			cmd["pass"] = true
		if bits & SHOOT:
			cmd["shoot"] = true
	_controls[who] = cmd
	_acks[who] = seq
	_seen[who] = now


func _read_frame(seq: int, a: Array) -> void:
	# The old captain may have quit before its first frame of a new round arrived.
	# Only the first valid frame after a change of captain can move us back a round.
	if seq <= _last_frame or (_ready_for_frames and a[1] < round_id):
		return
	if a[1] > 0:
		if a.size() <= BODY:
			return
		for i in 8:
			if not _integer(a[i + 2], 0):
				return
		var automated: bool = a[0] == WATCH_FORMAT
		if automated and not _integer(a[BODY], 0, 1):
			return
		if _ready_for_frames and round_id == int(a[1]) and watch_round != automated:
			return
		if not sim.unpack(a.slice(BODY + int(automated)), automated):
			return
		watch_round = automated
		all_robots = automated and a[BODY] == 1
		if round_id != int(a[1]):
			watching = automated
			_edge_bits = 0
			_queued = 0
		round_id = int(a[1])
		# Preserve the other clients' sequence numbers for a captain change.
		for i in 8:
			_acks[i] = int(a[i + 2])
			_edges[i] = _acks[i]
		var ack := int(_acks[slot])
		if ack >= _edge_seq:
			_edge_bits = 0
		if _timestamps.has(ack):
			latency = lerpf(latency, clampf(now - float(_timestamps[ack]), 0.01, 1.0), 0.22)
			_timestamps.erase(ack)
	else:
		if a.size() != 2 or a[0] != FORMAT:
			return
		if round_id != 0:
			watch_round = false
			watching = false
			all_robots = false
			round_id = 0
			sim.start()
			_edge_bits = 0
			_queued = 0
	_last_frame = seq
	frame_at = now
	frame_count += 1
	_ready_for_frames = true
