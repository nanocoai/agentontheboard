# SPDX-License-Identifier: Apache-2.0
class_name KickoffNearby
extends RefCounted
## Optional native preview. One device on a trusted home Wi-Fi network hosts a friendly.
## No broadcast, service discovery, external service, saved address, account, chat or feed.
## The lobby listens only on the chosen local address, stops on Start, and admits a guest
## only after the host checks their number. The host leaving ends a nearby match.

signal message(event: Dictionary)

const PORT := 46614
const ROBOTS := ["Pip", "Coco", "Ziggy", "Sunny", "Nova", "Bean", "Milo", "Maple"]
const ROOM := "nearby"
const VERSION := 2
const TIMEOUT := 12000
const LOBBY_MS := 300000
const WAIT_MS := 80000
const LIMIT := 12
enum { ASK, CHECK, ACCEPT, KEEP, INPUT, FRAME, LEAVE }

class Peer:
	var ws := WebSocketPeer.new()
	var seat := -1
	var ticket := 0
	var heard := Time.get_ticks_msec()
	var sent := false
	var quota := 48.0
	var since := 0

	func _init() -> void:
		ws.max_queued_packets = 48
		ws.inbound_buffer_size = 65536
		ws.outbound_buffer_size = 65536

	func send(fields: Array, expendable := false) -> void:
		if ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
			if expendable and ws.get_current_outbound_buffered_amount() > 8192:
				return
			ws.send_text(JSON.stringify(fields))

	func close() -> void:
		if ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
			ws.close(1000)
			ws.poll()


var slot := -1
var host := false
var summit := false
var code := ""
var problem := ""
var locked := false
var _peers: Array[Peer] = []
var _server: TCPServer
var _prefix := ""
var _revision := 1
var _mask := 1
var _started := 0
var _closed := false
var _random := Crypto.new()


static func available() -> bool:
	return not OS.has_feature("web") and (OS.has_feature("kickoff_nearby") \
			or (OS.has_feature("editor") and OS.get_cmdline_user_args().has("--nearby")))


static func _home_ip(address: String) -> bool:
	if not address.is_valid_ip_address() or address.count(".") != 3 or address.contains(":"):
		return false
	var second := int(address.get_slice(".", 1))
	return address.begins_with("192.168.") or address.begins_with("10.") \
			or (address.begins_with("172.") and second >= 16 and second <= 31)


static func device_address() -> String:
	var fallback := ""
	for adapter: Dictionary in IP.get_local_interfaces():
		var label := str(adapter.get("name", "")).to_lower()
		if not label.begins_with("en") and not label.begins_with("wl") and not label.begins_with("eth") \
				and not label.begins_with("wi-fi") and not label.begins_with("ethernet"):
			continue
		for address: String in adapter.get("addresses", []):
			if _home_ip(address):
				if label in ["en0", "wlan0", "wi-fi"]:
					return address
				if fallback == "":
					fallback = address
	return fallback


## The first three digits select one address on this network. Never resolve a hostname
## supplied by a player. Loopback is only provided by the isolated integration tests.
static func destination(local: String, digits: String) -> String:
	if local != "127.0.0.1" and not _home_ip(local):
		return ""
	if digits.length() != 9 or not digits.is_valid_int() or digits.begins_with("+") or digits.begins_with("-"):
		return ""
	var last := int(digits.left(3))
	if last < 1 or last > 254 or (local == "127.0.0.1" and last != 1):
		return ""
	return local.get_slice(".", 0) + "." + local.get_slice(".", 1) + "." + local.get_slice(".", 2) + "." + str(last)


static func display_code(digits: String) -> String:
	var s := digits.rpad(9, "–")
	return s.substr(0,3) + "  " + s.substr(3,3) + "  " + s.substr(6,3)


func start(local: String, at_summit := false) -> void:
	host = true
	summit = at_summit
	code = "%03d%06d" % [int(local.get_slice(".", 3)), _random.generate_random_bytes(4).decode_u32(0) % 1000000]
	if local.is_empty() or destination(local, code) != local:
		problem = "wifi"
		return
	_prefix = local.left(local.rfind(".") + 1)
	_server = TCPServer.new()
	if _server.listen(PORT, local) != OK:
		problem = "busy"
		return
	slot = 0
	_started = Time.get_ticks_msec()


func join(local: String, digits: String) -> void:
	code = digits
	var address := destination(local, digits)
	if address.is_empty() or (address == local and local != "127.0.0.1"):
		problem = "wifi" if local == "" else "code"
		return
	var p := Peer.new()
	if p.ws.connect_to_url("ws://%s:%d/" % [address, PORT]) != OK:
		problem = "code"
		return
	_peers.append(p)
	_started = Time.get_ticks_msec()


func ticket() -> int:
	for p in _peers:
		if p.seat < 0 and p.ticket != 0:
			return p.ticket
	return 0


func _ticket_used(n: int) -> bool:
	for p in _peers:
		if p.ticket == n:
			return true
	return false


## The button includes the displayed ticket. If a guest leaves between touch down and
## touch up, the following request can never be accepted with the old press.
func answer(number: int, yes: bool) -> void:
	if not host or number == 0 or locked:
		return
	for p in _peers:
		if p.seat != -1 or p.ticket != number:
			continue
		if not yes or _mask == 255:
			_drop(p)
			return
		p.seat = _next_slot()
		p.heard = Time.get_ticks_msec()
		_mask |= 1 << p.seat
		_changed()
		return


func _next_slot() -> int:
	var diff := 0
	for i in 8:
		if (_mask & (1 << i)) != 0:
			diff += 1 if i < 4 else -1
	var first := 4 if diff > 0 else 0
	for i in range(first, first + 4):
		if (_mask & (1 << i)) == 0:
			return i
	return -1


func lock() -> void:
	if not host or locked:
		return
	locked = true
	if _server != null:
		_server.stop()
	for i in range(_peers.size() - 1, -1, -1):
		if _peers[i].seat < 0:
			_drop(_peers[i])


func close() -> void:
	if _closed:
		return
	_closed = true
	if _server != null:
		_server.stop()
	for p in _peers:
		p.send([LEAVE])
		p.close()
	_peers.clear()
	code = ""


func _drop(p: Peer) -> void:
	_peers.erase(p)
	p.close()
	if not host:
		problem = "ended" if slot >= 0 else "code"
	elif p.seat >= 0:
		_mask &= ~(1 << p.seat)
		_changed()


func _changed() -> void:
	_revision += 1
	for p in _peers:
		if p.seat >= 0:
			p.send([ACCEPT, p.seat, _mask, _revision])
	_roster()


func _roster() -> void:
	var slots := []
	for i in 8:
		slots.append(ROBOTS[i] if _mask & (1 << i) else "")
	message.emit({"t":"kickoff", "op":"roster", "room":ROOM, "rev":_revision, "host":0, "slots":slots})


## Keep all simulation, input acknowledgement, prediction and validation in KickoffSession.
func send(msg: Dictionary) -> void:
	if _closed or slot < 0 or problem != "":
		return
	match msg.op:
		"join":
			if host:
				_roster()
			elif not _peers.is_empty():
				_peers[0].send([KEEP])
		"frame":
			if host:
				var data := [FRAME, _revision, msg.seq, msg.state]
				for p in _peers:
					if p.seat >= 0:
						p.send(data, true)
		"input":
			if not host and not _peers.is_empty():
				_peers[0].send([INPUT, _revision, msg.seq, msg.state], true)
		"leave":
			close()


func poll() -> void:
	if _closed or problem != "":
		return
	var now := Time.get_ticks_msec()
	if host and not locked:
		if now - _started > LOBBY_MS:
			problem = "expired"
			close()
			return
		if _server.is_connection_available():
			var stream := _server.take_connection()
			if stream != null:
				if _peers.size() < LIMIT and _mask != 255 and stream.get_connected_host().begins_with(_prefix):
					var p := Peer.new()
					stream.set_no_delay(true)
					if p.ws.accept_stream(stream) == OK:
						_peers.append(p)
				else:
					stream.disconnect_from_host()
	for i in range(_peers.size() - 1, -1, -1):
		var p := _peers[i]
		if not _poll_peer(p, now):
			_drop(p)


func _poll_peer(p: Peer, now: int) -> bool:
	p.ws.poll()
	var state := p.ws.get_ready_state()
	var limit := WAIT_MS if p.seat < 0 and p.ticket != 0 else TIMEOUT
	if state >= WebSocketPeer.STATE_CLOSING or now - p.heard > limit:
		return false
	if state != WebSocketPeer.STATE_OPEN:
		return true
	if not host and not p.sent:
		p.sent = true
		p.send([ASK, VERSION, code])
	# At most a few stale samples are useful. A peer cannot flood the UI thread.
	p.quota = minf(48.0, p.quota + (now - p.since) * 0.036)
	p.since = now
	for i in mini(12, p.ws.get_available_packet_count()):
		var raw := p.ws.get_packet()
		p.quota -= 1.0
		if p.quota < 0.0 or raw.size() > (512 if host else 6144) or not p.ws.was_string_packet():
			return false
		var a: Variant = JSON.parse_string(raw.get_string_from_utf8())
		if not a is Array or a.is_empty() or not _int_in(a[0], ASK, LEAVE) or not _read(p, a):
			return false
		p.heard = now
	return true


static func _int_in(value: Variant, lo: int, hi: int) -> bool:
	return (value is int or value is float) and value >= lo and value <= hi and value == int(value)


func _read(p: Peer, a: Array) -> bool:
	var op := int(a[0])
	if host and p.seat < 0:
		if op != ASK or p.ticket != 0 or a.size() != 3 or not _int_in(a[1], VERSION, VERSION) \
				or not a[2] is String or a[2] != code:
			return false
		var n := _random.generate_random_bytes(2).decode_u16(0) % 900 + 100
		while _ticket_used(n):
			n = 100 if n == 999 else n + 1
		p.ticket = n
		p.send([CHECK, n, summit])
		return true
	if not host and op == CHECK and slot < 0 and p.ticket == 0 and a.size() == 3 \
			and _int_in(a[1], 100, 999) and a[2] is bool:
		summit = a[2]
		p.ticket = int(a[1])
		return true
	if not host and op == ACCEPT and a.size() == 4 and p.ticket != 0:
		if not _int_in(a[1], 1, 7) or not _int_in(a[2], 1, 255) or not _int_in(a[3], _revision, 2147483647):
			return false
		var seat := int(a[1])
		if (slot >= 0 and slot != seat) or not (int(a[2]) & (1 << seat)) or not (int(a[2]) & 1):
			return false
		slot = seat
		p.seat = 0
		_mask = int(a[2])
		_revision = int(a[3])
		_roster()
		return true
	if p.seat < 0:
		return false
	if host and op == KEEP and a.size() == 1:
		p.send([ACCEPT, p.seat, _mask, _revision])
		return true
	if op != (INPUT if host else FRAME) or a.size() != 4 or not _int_in(a[1], 1, 2147483647):
		return false
	if int(a[1]) == _revision:
		message.emit({"t":"kickoff", "op":"input" if host else "frame", "room":ROOM, "rev":_revision,
				"seq":a[2], "state":a[3], "slot":p.seat})
	return true
