extends Node
## A made-up live office for tests: its actions address on 127.0.0.1. It reads each request whole (its headers and its
## Content-Length body) and keeps it in `asked`; then it answers `answer` (with the request's id) once `hold` lets go,
## or, with `drop`, closes the connection without an answer (the office did not answer). start() points Link at it,
## stop() goes back to the demo office.
## Used by test_message_box and test_idea_box (add it as a child: it works in _process).

var asked: Array = []        ## the requests, in order: their bodies (null for one that is not JSON)
var answered := 0            ## the requests answered or dropped
var hold := false            ## the answer waits while this holds
var drop := false            ## close the connection without an answer
var answer := {"ok": true}   ## what the office answers, with the request's id
var _server: TCPServer
var _peers: Array = []       ## each connection: [peer, the bytes so far, its request (null until all of it is in)]


## Listens on a free port of 127.0.0.1 (once), and the app acts on it as on a live office (OfficeActions.local off).
func start() -> void:
	if _server == null:
		_server = TCPServer.new()
		_server.listen(0, "127.0.0.1")
	point()
	OfficeActions.local = false


## Points Link's actions address at this office (again, after Link.close()), once it listens.
func point() -> void:
	if _server != null:
		Link._endpoints = {"actions": "http://127.0.0.1:%d/v0/actions" % _server.get_local_port()}


## Back to the demo office: no actions address, actions play locally.
func stop() -> void:
	Link._endpoints = {}
	OfficeActions.local = true
	for c: Array in _peers:
		(c[0] as StreamPeerTCP).disconnect_from_host()
	_peers.clear()
	if _server != null:
		_server.stop()
		_server = null


func _process(_delta: float) -> void:
	if _server == null:
		return
	while _server.is_connection_available():
		_peers.append([_server.take_connection(), PackedByteArray(), null])
	for c: Array in _peers.duplicate():
		var p: StreamPeerTCP = c[0]
		p.poll()
		if p.get_status() != StreamPeerTCP.STATUS_CONNECTED:
			_peers.erase(c)
			continue
		if p.get_available_bytes() > 0:
			c[1] = (c[1] as PackedByteArray) + (p.get_partial_data(p.get_available_bytes())[1] as PackedByteArray)
		if c[2] == null:
			var raw := (c[1] as PackedByteArray).get_string_from_ascii()
			var end := raw.find("\r\n\r\n")
			if end < 0:
				continue
			var length := 0
			for line: String in raw.substr(0, end).split("\r\n"):
				if line.to_lower().begins_with("content-length:"):
					length = line.get_slice(":", 1).strip_edges().to_int()
			var body := (c[1] as PackedByteArray).slice(end + 4)
			if body.size() < length:
				continue
			c[2] = JSON.parse_string(body.get_string_from_utf8())
			asked.append(c[2])
		if drop:
			p.disconnect_from_host()
			_peers.erase(c)
			answered += 1
			continue
		if hold:
			continue
		var ans := answer.duplicate(true)
		ans["spec"] = "agent-office-feed/0.1"
		ans["id"] = String((c[2] as Dictionary).get("id", "")) if c[2] is Dictionary else ""
		var out := JSON.stringify(ans).to_utf8_buffer()
		var head := "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: %d\r\n" % out.size()
		p.put_data((head + "Connection: close\r\n\r\n").to_ascii_buffer() + out)
		p.disconnect_from_host()
		_peers.erase(c)
		answered += 1


## The ids of the requests, in order.
func ids() -> PackedStringArray:
	var out := PackedStringArray()
	for a: Variant in asked:
		out.append(String((a as Dictionary).get("id", "")) if a is Dictionary else "")
	return out
