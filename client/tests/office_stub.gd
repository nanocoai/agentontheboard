extends Node
## A made-up live office for tests: its actions address on 127.0.0.1. It reads each request whole (its headers and its
## Content-Length body) and keeps it in `asked` (its Authorization header in `auth`); then it answers `answer` (with
## the request's id, and the HTTP status `status`) once `hold` lets go, or, with `drop`, closes the connection without
## an answer (the office did not answer). As the office in a browser it also answers POST /play/token with
## `play_token` (the page's sign-in; none: 401, the page is signed out). And it answers each address in `files` with what
## is there (a proof's photo). start() points Link at it, stop() goes back to the demo office.
## Used by test_message_box, test_idea_box and test_proof_thread (add it as a child: it works in _process).

var asked: Array = []        ## the action requests, in order: their bodies (null for one that is not JSON)
var auth := PackedStringArray()   ## their Authorization headers, in the same order ("" for none)
var answered := 0            ## the action requests answered or dropped
var hold := false            ## the answer waits while this holds
var drop := false            ## close the connection without an answer
var answer := {"ok": true}   ## what the office answers, with the request's id
var status := 200            ## the HTTP status of that answer (401: the sign-in ran out)
var play_token := ""         ## what POST /play/token answers: this access token, or 401 when ""
var tokens := 0              ## the /play/token requests answered
var files := {}              ## an address ("/v0/board/proofs/t_1/image") -> [HTTP status, content type, bytes]
var heads := PackedStringArray()   ## the heads of the requests for them, in order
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
		Link._endpoints = {"actions": base() + "/v0/actions"}


## The office's base address (Link.base: the office in a browser asks base + /play/token).
func base() -> String:
	return "http://127.0.0.1:%d" % _server.get_local_port() if _server != null else ""


## Forgets the requests so far (asked, auth, answered, tokens).
func reset() -> void:
	asked.clear()
	auth.clear()
	answered = 0
	tokens = 0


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
			var lines := raw.substr(0, end).split("\r\n")
			var length := 0
			var bearer := ""
			for line: String in lines:
				if line.to_lower().begins_with("content-length:"):
					length = line.get_slice(":", 1).strip_edges().to_int()
				elif line.to_lower().begins_with("authorization:"):
					bearer = line.substr(line.find(":") + 1).strip_edges()
			var body := (c[1] as PackedByteArray).slice(end + 4)
			if body.size() < length:
				continue
			if lines[0].get_slice(" ", 1) == "/play/token":   # the office in a browser: the page's sign-in
				tokens += 1
				if play_token.is_empty():
					_reply(p, 401, {"error": "signed_out", "message": "Sign in again."})
				else:
					_reply(p, 200, {"access_token": play_token, "token_type": "Bearer", "expires_in": 600})
				_peers.erase(c)
				continue
			if files.has(lines[0].get_slice(" ", 1)):
				var f: Array = files[lines[0].get_slice(" ", 1)]
				heads.append(raw.substr(0, end))
				_send(p, f[0], f[1], f[2])
				_peers.erase(c)
				continue
			c[2] = JSON.parse_string(body.get_string_from_utf8())
			asked.append(c[2])
			auth.append(bearer)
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
		_reply(p, status, ans)
		_peers.erase(c)
		answered += 1


## Answers `data` as JSON with the HTTP status `code`, and closes the connection.
static func _reply(p: StreamPeerTCP, code: int, data: Dictionary) -> void:
	_send(p, code, "application/json", JSON.stringify(data).to_utf8_buffer())


static func _send(p: StreamPeerTCP, code: int, type: String, out: PackedByteArray) -> void:
	var head := "HTTP/1.1 %d %s\r\nContent-Type: %s\r\nContent-Length: %d\r\n" \
		% [code, "OK" if code == 200 else "Refused", type, out.size()]
	p.put_data((head + "Connection: close\r\n\r\n").to_ascii_buffer() + out)
	p.disconnect_from_host()


## The ids of the requests, in order.
func ids() -> PackedStringArray:
	var out := PackedStringArray()
	for a: Variant in asked:
		out.append(String((a as Dictionary).get("id", "")) if a is Dictionary else "")
	return out
