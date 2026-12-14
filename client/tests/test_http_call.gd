extends SceneTree
## Checks the app's HTTP request (HttpCall) against a small office on this computer (fake_office.gd, on its own thread):
##   it asks and answers as Godot's HTTPRequest, which the app used before: the same request on the wire, and the same
##     result, status, headers and body for each kind of answer
##   an office that goes silent at any point, over http and https: the time limit ends the request by the app's own
##     doing, while the office still holds the connection, and so does leaving the tree (Cancel, Quit); the app's frames
##     go on all the while. With HTTPRequest on a thread, the app stood still until the office ended the connection
##   a request that waits rests between its looks at the connection, so it costs next to nothing
##   the limit is the office's time: a long frame of the app's, before the request or as it begins, does not end it
##   https: a certificate nobody trusts is refused
## and the same for the way it takes in a browser (in_browser), where an HTTPRequest takes a step a frame.
## After an import:
##   Godot --headless --path client --script res://tests/test_http_call.gd

const FakeOffice := preload("res://tests/fake_office.gd")
const FILE := "user://test-http-call.part"

var checks := 0
var failed := 0
var office: FakeOffice
var _longest := 0       ## ms, the longest time between two frames since _silent began
var _frame_at := 0


func _initialize() -> void:
	create_timer(200.0).timeout.connect(func() -> void:
		printerr("FAIL: test_http_call timed out")
		quit(1))
	process_frame.connect(func() -> void:
		var now := Time.get_ticks_msec()
		_longest = maxi(_longest, now - _frame_at)
		_frame_at = now)
	_run()


func _run() -> void:
	await process_frame
	office = FakeOffice.new()
	await _as_godot()
	await _broken_off()
	await _no_connection()
	for in_browser: bool in [false, true]:
		await _files(in_browser)
		await _silent(in_browser)
		await _leaves(in_browser)
		await _long_frame(in_browser)
		await _drop_by_drop(in_browser)
	await _browser()
	await _deaf()
	office.stop()
	await _https()
	print("test_http_call: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got).left(600), var_to_str(want).left(600)])


func _ok(cond: bool, what: String) -> void:
	_eq(cond, true, what)


## One request by `node`, with these properties set: its [result, status, headers, body].
func _ask(node: Node, url: String, set_up := {}, headers := PackedStringArray(), method := HTTPClient.METHOD_GET,
		body := "") -> Array:
	for k: String in set_up:
		node.set(k, set_up[k])
	root.add_child(node)
	var err: Error = node.request(url, headers, method, body)
	var r: Array = [err]
	if err == OK:
		r = await node.request_completed
	node.queue_free()
	return r


func _call(url: String, set_up := {}, headers := PackedStringArray(), method := HTTPClient.METHOD_GET, body := "") -> Array:
	return await _ask(HttpCall.new(), url, set_up, headers, method, body)


## As the app made its requests before.
func _godot(url: String, set_up := {}, headers := PackedStringArray(), method := HTTPClient.METHOD_GET, body := "") -> Array:
	return await _ask(HTTPRequest.new(), url, {"use_threads": true, "max_redirects": 0}.merged(set_up), headers, method, body)


## Waits until the office holds `n` connections, at most 5 s.
func _until_held(n: int) -> void:
	var until := Time.get_ticks_msec() + 5000
	while office.held() != n and Time.get_ticks_msec() < until:
		await process_frame


static func _head(status: String, more := "") -> String:
	return "HTTP/1.1 %s\r\nContent-Type: application/json\r\n%s\r\n" % [status, more]


static func _chunks(parts: Array, end := true) -> PackedByteArray:
	var out := PackedByteArray()
	for p: String in parts:
		out.append_array(("%x\r\n%s\r\n" % [p.to_utf8_buffer().size(), p]).to_utf8_buffer())
	return out + ("0\r\n\r\n".to_ascii_buffer() if end else PackedByteArray())


# --- as Godot's HTTPRequest ----------------------------------------------------------------------------------------

func _as_godot() -> void:
	var text := JSON.stringify({"who": "Zoë", "list": range(200)})
	var bytes := text.to_utf8_buffer()
	var length := "Content-Length: %d\r\n"
	var close := "Connection: close\r\n"
	var gzip := bytes.compress(FileAccess.COMPRESSION_GZIP)
	var deflate := bytes.compress(FileAccess.COMPRESSION_DEFLATE)
	var long := "a".repeat(5000)
	var long_gzip := long.to_ascii_buffer().compress(FileAccess.COMPRESSION_GZIP)
	var small := {"body_size_limit": 4096}
	var cases := {
		"with a length": [FakeOffice.plain(_head("200 OK", length % bytes.size()), bytes), {}],
		"in chunks": [FakeOffice.plain(_head("200 OK", "Transfer-Encoding: chunked\r\n"), _chunks(["{\"a\": ", "\"ö\"", "}"])), {}],
		"in chunks, empty": [FakeOffice.plain(_head("200 OK", "Transfer-Encoding: chunked\r\n"), _chunks([])), {}],
		"to the end of the connection": [FakeOffice.plain(_head("200 OK", close), bytes), {}],
		"empty": [FakeOffice.plain(_head("200 OK", length % 0)), {}],
		"no body": [FakeOffice.plain(_head("204 No Content")), {}],
		"nothing new": [FakeOffice.plain(_head("304 Not Modified", "ETag: \"c1\"\r\n")), {}],
		"refused, with words": [FakeOffice.plain(_head("403 Forbidden", length % bytes.size()), bytes), {}],
		"an error of the server's": [FakeOffice.plain(_head("500 Oops", length % 4), "oops".to_ascii_buffer()), {}],
		"moved": [FakeOffice.plain(_head("301 Moved", "Location: /v0/feed\r\n" + length % 0)), {}],
		"found elsewhere": [FakeOffice.plain(_head("302 Found", "Location: http://127.0.0.1:1/\r\n" + length % 2), "{}".to_ascii_buffer()), {}],
		"moved for now": [FakeOffice.plain(_head("307 Temporary", "Location: /v0/feed\r\n" + length % 0)), {}],
		"gzip": [FakeOffice.plain(_head("200 OK", "Content-Encoding: gzip\r\n" + length % gzip.size()), gzip), {}],
		"gzip to the end": [FakeOffice.plain(_head("200 OK", "content-encoding: GZIP\r\n" + close), gzip), {}],
		"deflate": [FakeOffice.plain(_head("200 OK", "Content-Encoding: deflate\r\n" + length % deflate.size()), deflate), {}],
		"gzip not asked for": [FakeOffice.plain(_head("200 OK", "Content-Encoding: gzip\r\n" + length % gzip.size()), gzip),
			{"accept_gzip": false}],
		"broken gzip": [FakeOffice.plain(_head("200 OK", "Content-Encoding: gzip\r\n" + length % bytes.size()), bytes), {}],
		"as long as it may be": [FakeOffice.plain(_head("200 OK", length % 4096), long.left(4096).to_ascii_buffer()), small],
		"too long by its length": [FakeOffice.plain(_head("200 OK", length % 5000), long.to_ascii_buffer()), small],
		"too long in chunks": [FakeOffice.plain(_head("200 OK", "Transfer-Encoding: chunked\r\n"), _chunks([long])), small],
		"too long once unpacked": [FakeOffice.plain(_head("200 OK", "Content-Encoding: gzip\r\n" + length % long_gzip.size()), long_gzip), small],
		"no headers": [FakeOffice.plain("HTTP/1.1 200 OK\r\n\r\n"), {}],
		"no answer": [FakeOffice.plain(""), {}],
	}
	for name: String in cases:
		office.answers("/as", cases[name][0])
		var want := await _godot(office.url + "/as", cases[name][1])
		_eq(await _call(office.url + "/as", cases[name][1]), want, "an answer %s" % name)
	# HTTPRequest waits for the body of that length, until its limit: none comes
	for status: String in ["204 No Content", "304 Not Modified"]:
		office.answers("/as", FakeOffice.plain(_head(status, "ETag: \"c1\"\r\nContent-Length: 10\r\n"), PackedByteArray(), FakeOffice.Then.HOLD))
		var r := await _call(office.url + "/as", {"timeout": 20.0})
		_eq([r[0], r[1], (r[3] as PackedByteArray).size(), office.gave_up()], [HTTPRequest.RESULT_SUCCESS, int(status), 0, 0],
			"%s with a length (a proxy's): there is no body to wait for" % status)
	# as the app asks (HttpJson); the length alone says that the body is too long: none comes here
	office.answers("/as", FakeOffice.plain(_head("200 OK", length % 5000), PackedByteArray(), FakeOffice.Then.HOLD))
	var much := await HttpJson.request(root, office.url + "/as", HTTPClient.METHOD_GET, PackedStringArray(), "", 5.0, 4096)
	_eq([much["ok"], much["result"], much["error"]], [false, HTTPRequest.RESULT_BODY_SIZE_LIMIT_EXCEEDED, "127.0.0.1 sent more than this app reads."],
		"more than the app reads")
	# the request on the wire
	var headers := PackedStringArray(["Authorization: Bearer t0ken", "Content-Type: application/json"])
	office.answers("/ask", FakeOffice.json({"ok": true}))
	var tries := [[office.url + "/ask?x=1&y=%20z#top", {}, headers, HTTPClient.METHOD_POST, text],
		[office.url + "/ask", {}, PackedStringArray(["Accept-Encoding: br"]), HTTPClient.METHOD_GET, ""],
		[office.url + "/ask", {"accept_gzip": false}, PackedStringArray(), HTTPClient.METHOD_DELETE, ""]]
	for t: Array in tries:
		await _godot.callv(t)
		var r: Array = await _call.callv(t)
		_eq([r[0], r[1]], [HTTPRequest.RESULT_SUCCESS, 200], "a request is answered: %s" % t[0])
		var asked := office.asked("/ask")
		_eq(asked[-1], asked[-2], "the request on the wire: %s" % t[0])
	_ok(office.asked("/ask")[1].ends_with(text), "a request's body, in UTF-8")


## The connection ends in the middle of the answer: no answer, whatever came before (a status of 0: the caller may try
## again). HTTPRequest says so in other words, or takes a half for the whole when it comes in chunks.
func _broken_off() -> void:
	var none := [HTTPRequest.RESULT_CONNECTION_ERROR, 0, PackedStringArray(), PackedByteArray()]
	office.answers("/half", FakeOffice.plain(_head("200 OK", "Content-Length: 100\r\n"), "{\"half\": ".to_ascii_buffer()))
	_eq(await _call(office.url + "/half"), none, "an answer that ends before its length")
	office.answers("/half", FakeOffice.plain(_head("200 OK", "Transfer-Encoding: chunked\r\n"), _chunks(["{}"], false)))
	_eq(await _call(office.url + "/half"), none, "an answer that ends between its chunks")
	office.answers("/half", FakeOffice.plain("HTTP/1.1 200 OK\r\nContent-Type: appl"))
	_eq(await _call(office.url + "/half"), none, "an answer that ends in its headers")


func _no_connection() -> void:
	var closed := TCPServer.new()
	closed.listen(0, "127.0.0.1")
	var url := "http://127.0.0.1:%d/" % closed.get_local_port()
	closed.stop()
	_eq(await _call(url), await _godot(url), "nobody listens")
	for name: String in ["%s.example", "my_packs.%s.example"]:
		url = "http://%s/" % (name % "a".repeat(64))   # no name can be this long: no lookup on the network
		_eq(await _call(url), await _godot(url), "an unknown name: %s" % name)
		_eq((await _call(url))[0], HTTPRequest.RESULT_CANT_RESOLVE, "an unknown name: %s: the result" % name)
	for bad: String in ["", "office.example.com", "ftp://office.example.com/", "ws://office.example.com/", "http://",
			office.url + "/as HTTP/1.1\r\nHost: other.example.com\r\n\r\n"]:
		_eq(await _call(bad), [ERR_INVALID_PARAMETER], "no web address: %s" % JSON.stringify(bad))
	# an IPv6 address has brackets in a URL, and none for the engine (which wants four letters or more: not ::1)
	var six := TCPServer.new()
	if six.listen(0, "::1") == OK:   # a computer without IPv6 has no such address
		var r := await _call("http://[0::1]:%d/" % six.get_local_port(), {"timeout": 0.5})
		_eq([r[0], six.is_connection_available()], [HTTPRequest.RESULT_TIMEOUT, true], "an IPv6 address is asked")
		six.stop()
	var loose := HttpCall.new()
	_eq(loose.request(office.url + "/as"), ERR_UNCONFIGURED, "a node outside the tree")
	root.add_child(loose)
	_eq([loose.request(office.url + "/as"), loose.request(office.url + "/as")], [OK, ERR_ALREADY_IN_USE], "one request a node")
	loose.free()


## A download into a file (the packs): whole, or no file.
func _files(in_browser: bool) -> void:
	var bytes := PackedByteArray()
	bytes.resize(3_000_000)
	for i in range(0, bytes.size(), 997):
		bytes[i] = i % 251
	var whole := FakeOffice.plain(_head("200 OK", "Content-Length: %d\r\n" % bytes.size()), bytes)
	var as_file := {"download_file": FILE, "accept_gzip": false, "in_browser": in_browser}
	office.answers("/pack", whole)
	var r := await _call(office.url + "/pack", as_file.merged({"body_size_limit": bytes.size()}))
	_eq([r[0], r[1], (r[3] as PackedByteArray).size()], [HTTPRequest.RESULT_SUCCESS, 200, 0], "a download")
	_ok(FileAccess.get_file_as_bytes(FILE) == bytes, "a download: the file has its bytes")
	r = await _call(office.url + "/pack", as_file.merged({"body_size_limit": bytes.size() - 1}))
	_eq([r[0], FileAccess.file_exists(FILE)], [HTTPRequest.RESULT_BODY_SIZE_LIMIT_EXCEEDED, false], "a download that is too large: no file")
	var gave_up := office.gave_up()
	office.answers("/pack", FakeOffice.silent(whole, 1_500_000))
	r = await _call(office.url + "/pack", as_file.merged({"quiet_timeout": 0.4 if not in_browser else 2.0}))
	_eq([r[0], r[1], FileAccess.file_exists(FILE), office.gave_up()], [HTTPRequest.RESULT_TIMEOUT, 0, false, gave_up],
		"a download that stops in the middle: no file")
	r = await _call(office.url + "/pack", as_file.merged({"download_file": "user://no-such-folder/x/y.part", "timeout": 5.0}, true))
	_eq(r[0], HTTPRequest.RESULT_DOWNLOAD_FILE_CANT_OPEN, "a download that cannot be kept")


# --- an office that goes silent -------------------------------------------------------------------------------------

## Each point at which it can go silent: the time limit ends the request, and the office still held the connection.
func _silent(in_browser: bool) -> void:
	var whole := FakeOffice.json({"a": "b".repeat(1000)})
	var chunked := FakeOffice.plain(_head("200 OK", "Transfer-Encoding: chunked\r\n"), _chunks(["b".repeat(1000)]))
	var cases := {
		"before its answer": FakeOffice.silent(),
		"in its headers": FakeOffice.silent(whole, 20),
		"after its headers": FakeOffice.silent(whole, (whole[0] as PackedByteArray).size() - 1000),
		"in the middle of its body": FakeOffice.silent(whole, (whole[0] as PackedByteArray).size() - 300),
		"in the middle of a chunk": FakeOffice.silent(chunked, (chunked[0] as PackedByteArray).size() - 300),
	}
	_longest = 0
	for name: String in cases:
		office.answers("/silent", cases[name])
		var before := office.gave_up()
		var r := await _call(office.url + "/silent", {"timeout": 0.4, "in_browser": in_browser})
		_eq([r[0], r[1], r[2], r[3], office.gave_up() - before],
			[HTTPRequest.RESULT_TIMEOUT, 0, PackedStringArray(), PackedByteArray(), 0],
			"silent %s%s: out of time, by the app's own doing" % [name, " (in a browser)" if in_browser else ""])
	# a frame that waits for the office waits for PATIENCE_MS, less the request's limit
	_ok(_longest < FakeOffice.PATIENCE_MS / 2, "silent: the app's frames go on (the longest took %d ms)" % _longest)
	office.answers("/silent", FakeOffice.silent(whole, 30, FakeOffice.Then.DRIP))
	var slow := await _call(office.url + "/silent", {"timeout": 0.6, "quiet_timeout": 0.3, "in_browser": in_browser})
	_eq(slow[0], HTTPRequest.RESULT_TIMEOUT, "an answer that comes drop by drop, without end: out of time")


## What asked leaves the tree while the request waits (Quit, a screen that closes): it is over at once, and nobody hears
## of it any more.
func _leaves(in_browser: bool) -> void:
	await _until_held(0)   # the request before: the office may not have seen its end yet
	office.answers("/silent", FakeOffice.silent())
	var before := office.gave_up()
	for how: String in ["leaves the tree", "is cancelled"]:
		var c := HttpCall.new()
		c.timeout = 30.0
		c.in_browser = in_browser
		root.add_child(c)
		var heard := [0]
		c.request_completed.connect(func(_r: int, _s: int, _h: PackedStringArray, _b: PackedByteArray) -> void: heard[0] += 1)
		c.request(office.url + "/silent")
		await _until_held(1)
		_eq(office.held(), 1, "a request that %s: the office holds it" % how)
		if not in_browser:
			var until := Time.get_ticks_msec() + FakeOffice.PATIENCE_MS / 2
			while c._job._rest_ms < HttpCall.REST_MS[1] and Time.get_ticks_msec() < until:
				await process_frame
			_eq(c._job._rest_ms, HttpCall.REST_MS[1], "a request that waits: its thread rests between its looks")
		if how == "is cancelled":
			c.cancel_request()
		else:
			root.remove_child(c)
		_eq(office.gave_up(), before, "a request that %s: the app does not wait for the office" % how)
		await _until_held(0)
		_eq([office.held(), office.gave_up(), heard[0]], [0, before, 0], "a request that %s: its connection ends, and nothing is heard of it" % how)
		c.free()
	# its answer came in the frame that cancels it
	office.answers("/quick", FakeOffice.json({"ok": true}))
	var late := HttpCall.new()
	late.in_browser = in_browser
	root.add_child(late)
	late.request_completed.connect(func(_r: int, _s: int, _h: PackedStringArray, _b: PackedByteArray) -> void:
		_ok(false, "an answer that came as the request was cancelled is not heard"))
	late.request(office.url + "/quick")
	OS.delay_msec(300)
	late.cancel_request()
	for i in 5:
		await process_frame
	late.free()


## The app is busy for longer than a request may take, in the frame that asks: before it asks (Link.open's next step,
## once an answer came) and then (the app's start, an office that is built). The office has its time all the same.
func _long_frame(in_browser: bool) -> void:
	office.answers("/busy", FakeOffice.json({"ok": true}))
	for ms: Array in [[1600, 0, 1.4], [0, 3200, 3.0]]:
		var c := HttpCall.new()
		c.in_browser = in_browser
		c.timeout = ms[2]
		root.add_child(c)
		OS.delay_msec(ms[0])
		c.request(office.url + "/busy")
		OS.delay_msec(ms[1])
		var r: Array = await c.request_completed
		_eq([r[0], r[1]], [HTTPRequest.RESULT_SUCCESS, 200], "a request of %.1f s in a frame of %.1f s is answered%s"
			% [ms[2], (ms[0] + ms[1]) / 1000.0, " (in a browser)" if in_browser else ""])
		c.queue_free()


## A download that is slow but goes on is not a silent one.
func _drop_by_drop(in_browser: bool) -> void:
	office.answers("/drops", FakeOffice.plain(_head("200 OK", "Content-Length: 60\r\n"), PackedByteArray(), FakeOffice.Then.DRIP))
	var r := await _call(office.url + "/drops", {"quiet_timeout": 1.5, "in_browser": in_browser})
	_eq([r[0], (r[3] as PackedByteArray).size()], [HTTPRequest.RESULT_SUCCESS, 60], "an answer drop by drop, never silent for long: it is in")


## A browser unpacks the answer itself and a page cannot change that, so the app does not ask for a packed one there.
func _browser() -> void:
	office.answers("/page", FakeOffice.json({"ok": true}))
	var r := await _call(office.url + "/page", {"in_browser": true, "timeout": 10.0, "body_size_limit": 4096})
	_eq([r[0], r[1], (r[3] as PackedByteArray).get_string_from_utf8()], [HTTPRequest.RESULT_SUCCESS, 200, "{\"ok\":true}"], "in a browser: an answer")
	await _call(office.url + "/page")
	var asked := office.asked("/page")
	_eq([asked[0].contains("Accept-Encoding"), asked[1].contains("Accept-Encoding: gzip, deflate")], [false, true],
		"a packed answer is asked for in the apps only")
	# the app pauses (a step a frame there): the request goes on
	var c := HttpCall.new()
	c.in_browser = true
	root.add_child(c)
	var got := []
	c.request_completed.connect(func(result: int, status: int, _h: PackedStringArray, _b: PackedByteArray) -> void: got.append([result, status]))
	paused = true
	c.request(office.url + "/page")
	var until := Time.get_ticks_msec() + 5000
	while got.is_empty() and Time.get_ticks_msec() < until:
		await process_frame
	paused = false
	_eq(got, [[HTTPRequest.RESULT_SUCCESS, 200]], "in a browser: an answer while the app is paused")
	c.free()


## An office that reads nothing: the request itself does not get out.
func _deaf() -> void:
	var deaf := FakeOffice.new("silent", null, true)
	var r := await _call(deaf.url + "/v0/actions", {"timeout": 0.6}, PackedStringArray(), HTTPClient.METHOD_POST, "x".repeat(8 << 20))
	_eq([r[0], deaf.gave_up()], [HTTPRequest.RESULT_TIMEOUT, 0], "an office that reads nothing: out of time, by the app's own doing")
	r = await _call(deaf.url.replace("http://", "https://") + "/", {"timeout": 0.6})
	_eq([r[0], deaf.gave_up()], [HTTPRequest.RESULT_TIMEOUT, 0], "https, silent before its certificate: out of time, by the app's own doing")
	deaf.stop()


func _https() -> void:
	var tls := FakeOffice.tls_pair()
	office = FakeOffice.new("silent", tls[0])
	var trusted := {"tls_options": tls[1], "timeout": 20.0}
	var r := await _call(office.url + "/v0/feed", trusted)
	_eq([r[0], r[1], office.asked("/v0/feed").size()], [HTTPRequest.RESULT_SUCCESS, 200, 1], "https: an answer")
	r = await _call(office.url + "/v0/feed", {"timeout": 20.0})
	_eq([r[0], office.asked("/v0/feed").size()], [HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR, 1],
		"https: a certificate nobody trusts is refused, before the request goes out")
	var whole := FakeOffice.json({"a": "b".repeat(1000)})
	for bytes: int in [0, (whole[0] as PackedByteArray).size() - 300]:
		office.answers("/silent", FakeOffice.silent(whole, bytes))
		var asked := office.asked("/silent").size()
		var got := []
		var ask := func() -> void: got.append(await _call(office.url + "/silent", trusted))
		ask.call()
		var c: HttpCall = root.get_child(-1)
		await _until_held(1)
		while got.is_empty():   # the office has the request: half a second is left (said in each frame: its thread counts it too)
			c._time._left_ms = minf(c._time._left_ms, 500.0)
			await process_frame
		await _until_held(0)
		_eq([got[0][0], got[0][1], office.asked("/silent").size() - asked, office.gave_up()], [HTTPRequest.RESULT_TIMEOUT, 0, 1, 0],
			"https, silent after %d bytes: out of time, by the app's own doing" % bytes)
	office.stop()
