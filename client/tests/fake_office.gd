extends RefCounted
## A small office for tests, on this computer (127.0.0.1) and on a thread of its own, so it goes on while the app's frames
## stand still. Its addresses answer over HTTP (`answers`, or over https with `tls`), and its live socket is on another
## port, with the Office Server's answers (server/src/live.ts).
##
## An address can go silent, at any point of its answer (silent()). An app that waits for it with its main thread stands
## still until the other side does something, so the office ends a connection it holds after PATIENCE_MS and counts it
## (gave_up()): a request that ended while the office still held it ended by the app's own doing. So a check of that
## does not depend on how fast the computer is, and an app that is frozen fails the check instead of hanging the test.
## Used by test_http_call, test_silent_office, test_live_link and quit_in_request.

const HELLO_MS := 1000       ## how long the office waits for a hello (the Office Server: 10 s)
const PATIENCE_MS := 8000    ## how long it holds a silent connection
const DRIP_MS := 40          ## a byte this often, for an answer that comes drop by drop
const FEED := {"spec": "agent-office-feed/0.1", "cursor": "c1", "generated_at": "2026-01-01T00:00:00Z",
	"office": {"id": "test", "name": "Test Office"}, "people": [], "events": []}

## What the office does after the bytes of an answer: it ends the connection, says nothing more, or sends a byte every
## DRIP_MS, without end.
enum Then { CLOSE, HOLD, DRIP }

var url := ""
var _live := ""
var _tls: TLSOptions         ## null: http
var _deaf := false
var _answers := {}           ## path -> [bytes, Then]
var _http := TCPServer.new()
var _sockets := TCPServer.new()
var _thread := Thread.new()
var _lock := Mutex.new()
var _seen: Array[String] = []
var _asked := {}             ## path -> the requests for it, whole, in order
var _held := 0
var _gave_up := 0
var _ended := false


## `live` is what its live address does: "opens" (an office's socket, with its wait of HELLO_MS for a hello), "loses one"
## (the first socket is ended as if no hello had come, then as "opens"), "refuses" (it answers the upgrade with 404) or
## "silent" (it takes the connection and never answers). `tls`: the server's side (tls_pair) of an https office. `deaf`
## (http): it takes connections, and neither reads nor answers.
func _init(live := "silent", tls: TLSOptions = null, deaf := false) -> void:
	_live = live
	_tls = tls
	_deaf = deaf
	_http.listen(0, "127.0.0.1")
	_sockets.listen(0, "127.0.0.1")
	url = "%s://127.0.0.1:%d" % ["http" if tls == null else "https", _http.get_local_port()]
	answers("/.well-known/agent-office", json(discovery()))
	answers("/v0/feed", json(FEED))
	_thread.start(_serve)


## Its discovery document, with `more` on top (its sign-in, its board).
func discovery(auth := {"type": "none"}, endpoints := {}) -> Dictionary:
	return {"spec_versions": ["agent-office-feed/0.1"], "office": {"name": "Test Office"}, "auth": auth,
		"endpoints": {"feed": "/v0/feed", "actions": "/v0/actions",
		"live": "ws://127.0.0.1:%d/v0/live" % _sockets.get_local_port()}.merged(endpoints)}


## From now on `path` (without a query) is answered with `answer` (json, plain, silent). Other paths get a 404, and /held
## says how many connections it holds (for another Godot: quit_in_request).
func answers(path: String, answer: Array) -> void:
	_lock.lock()
	_answers[path] = answer
	_lock.unlock()


## From now on its live address does this (_init).
func lives(live: String) -> void:
	_lock.lock()
	_live = live
	_lock.unlock()


## An answer with a JSON body.
static func json(data: Variant, status := "200 OK") -> Array:
	var body := JSON.stringify(data).to_utf8_buffer()
	return plain("HTTP/1.1 %s\r\nContent-Type: application/json\r\nContent-Length: %d\r\nConnection: close\r\n\r\n"
		% [status, body.size()], body)


## An answer as it is: its head, its body, and what comes after.
static func plain(head: String, body := PackedByteArray(), then := Then.CLOSE) -> Array:
	return [head.to_ascii_buffer() + body, then]


## The first `bytes` bytes of an answer, then nothing more (or drop by drop). 0: it takes the request and never answers.
static func silent(answer := [PackedByteArray()], bytes := 0, then := Then.HOLD) -> Array:
	return [(answer[0] as PackedByteArray).slice(0, bytes), then]


## TLS for an https office with a certificate of its own: [the server's side, a client's that trusts it].
static func tls_pair() -> Array[TLSOptions]:
	var crypto := Crypto.new()
	var key := crypto.generate_rsa(2048)
	var cert := crypto.generate_self_signed_certificate(key, "CN=127.0.0.1,O=Test,C=US", "20200101000000", "20500101000000")
	return [TLSOptions.server(key, cert), TLSOptions.client(cert)]


## What its live address saw, in order: "connected" (refuses, silent), "lost" (loses one), "hello" (in time) or "late" (no
## hello in time: it ended the socket with 4408).
func seen() -> Array[String]:
	_lock.lock()
	var out := _seen.duplicate()
	_lock.unlock()
	return out


## The requests for `path` so far, each whole (its head and its body).
func asked(path: String) -> PackedStringArray:
	_lock.lock()
	var out: PackedStringArray = _asked.get(path, PackedStringArray())
	_lock.unlock()
	return out


## The connections it holds now, with nothing more to say. A request counts from the moment it is in asked(). One that
## the app has just ended counts until this office's thread sees that: a test that asks again waits for 0 first.
func held() -> int:
	_lock.lock()
	var out := _held
	_lock.unlock()
	return out


## The connections it held until its patience ended: the app did not end them.
func gave_up() -> int:
	_lock.lock()
	var out := _gave_up
	_lock.unlock()
	return out


func stop() -> void:
	_lock.lock()
	_ended = true
	_lock.unlock()
	_thread.wait_to_finish()
	_http.stop()
	_sockets.stop()


# --- on its thread ---------------------------------------------------------------------------------------------------

func _saw(what: String) -> void:
	_lock.lock()
	_seen.append(what)
	_lock.unlock()


func _over() -> bool:
	_lock.lock()
	var over := _ended
	_lock.unlock()
	return over


func _lives() -> String:
	_lock.lock()
	var live := _live
	_lock.unlock()
	return live


func _serve() -> void:
	var requests: Array[Dictionary] = []   # {tcp, peer (tcp, or its TLS), got (the request so far), then (-1: not answered), at}
	var clients: Array[Dictionary] = []    # {ws, since (ms, when it opened; -1 before), done (a hello, or ended), lose}
	var kept: Array[StreamPeerTCP] = []    # live connections with no answer, kept open
	while not _over():
		while _http.is_connection_available():
			var tcp := _http.take_connection()
			var peer: StreamPeer = tcp
			if _tls != null:
				peer = StreamPeerTLS.new()
				(peer as StreamPeerTLS).accept_stream(tcp, _tls)
			requests.append({"tcp": tcp, "peer": peer, "got": PackedByteArray(), "then": Then.HOLD if _deaf else -1,
				"at": Time.get_ticks_msec()})
		while _sockets.is_connection_available():
			var tcp := _sockets.take_connection()
			var live := _lives()
			if live in ["opens", "loses one"]:
				var ws := WebSocketPeer.new()
				ws.accept_stream(tcp)
				clients.append({"ws": ws, "since": -1, "done": false, "lose": live == "loses one" and clients.is_empty()})
				continue
			_saw("connected")
			if live == "refuses":
				tcp.put_data("HTTP/1.1 404 Not Found\r\nContent-Type: text/plain\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".to_ascii_buffer())
			kept.append(tcp)
		for r: Dictionary in requests.duplicate():
			if _answered(r):
				requests.erase(r)
		_lock.lock()
		_held = requests.filter(func(r: Dictionary) -> bool: return r["then"] != -1).size()
		_lock.unlock()
		for c: Dictionary in clients:
			_talk(c)
		OS.delay_msec(2)


## A request's turn: it is answered once all of it is in. True when its connection is done.
func _answered(r: Dictionary) -> bool:
	var tcp: StreamPeerTCP = r["tcp"]
	var peer: StreamPeer = r["peer"]
	tcp.poll()
	if tcp.get_status() != StreamPeerTCP.STATUS_CONNECTED:
		return true   # the app ended it
	if peer is StreamPeerTLS:
		(peer as StreamPeerTLS).poll()
		match (peer as StreamPeerTLS).get_status():
			StreamPeerTLS.STATUS_HANDSHAKING:
				return false
			StreamPeerTLS.STATUS_CONNECTED:
				pass
			_:
				return true
	if r["then"] == -1:
		var got: PackedByteArray = r["got"] + peer.get_partial_data(65536)[1]
		r["got"] = got
		var head := _head(got)
		if head.is_empty() or got.size() < head.length() + 4 + _length(head):
			return false
		var path := head.get_slice(" ", 1).get_slice("?", 0)
		_lock.lock()
		_asked[path] = (_asked.get(path, PackedStringArray()) as PackedStringArray) + PackedStringArray([got.get_string_from_utf8()])
		var answer: Array = _answers.get(path, json({"held": _held}, "200 OK" if path == "/held" else "404 Not Found"))
		if answer[1] != Then.CLOSE:
			_held += 1   # with the request itself: who sees the one sees the other
		_lock.unlock()
		if not (answer[0] as PackedByteArray).is_empty():
			peer.put_data(answer[0])
		r["then"] = answer[1]
		r["at"] = Time.get_ticks_msec()
	var now := Time.get_ticks_msec()
	match int(r["then"]):
		Then.HOLD:
			if now - int(r["at"]) < PATIENCE_MS:
				return false
			_lock.lock()
			_gave_up += 1
			_lock.unlock()
		Then.DRIP:
			if now - int(r["at"]) >= DRIP_MS:
				r["at"] = now
				peer.put_data(PackedByteArray([0x20]))
			return false
	if peer is StreamPeerTLS:
		(peer as StreamPeerTLS).disconnect_from_stream()
	tcp.disconnect_from_host()
	return true


## A request's head, without the empty line at its end; "" until all of it is in.
static func _head(got: PackedByteArray) -> String:
	var at := got.find(13)
	while at >= 0:
		if got.slice(at, at + 4) == PackedByteArray([13, 10, 13, 10]):
			return got.slice(0, at).get_string_from_ascii()
		at = got.find(13, at + 1)
	return ""


static func _length(head: String) -> int:
	for line in head.split("\r\n"):
		if line.to_lower().begins_with("content-length:"):
			return line.get_slice(":", 1).to_int()
	return 0


## A socket's turn: its hello gets the welcome and an update; with none in time, the office ends it with 4408.
func _talk(c: Dictionary) -> void:
	var ws: WebSocketPeer = c["ws"]
	ws.poll()
	if ws.get_ready_state() != WebSocketPeer.STATE_OPEN or c["done"]:
		return
	if c["lose"]:
		c["done"] = true
		_saw("lost")
		ws.close(4408, "No hello in time.")
		return
	if int(c["since"]) < 0:
		c["since"] = Time.get_ticks_msec()
	while ws.get_available_packet_count() > 0:
		var m: Variant = JSON.parse_string(ws.get_packet().get_string_from_utf8())
		if typeof(m) == TYPE_DICTIONARY and m.get("t") == "hello":
			c["done"] = true
			_saw("hello")
			ws.send_text(JSON.stringify({"t": "welcome", "person": "guest", "cursor": "c1"}))
			ws.send_text(JSON.stringify({"t": "feed", "cursor": "c2", "replace": {"presence": {}}, "events": []}))
			return
	if Time.get_ticks_msec() - int(c["since"]) > HELLO_MS:
		c["done"] = true
		_saw("late")
		ws.close(4408, "No hello in time.")
