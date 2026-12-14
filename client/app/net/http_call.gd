class_name HttpCall
extends Node
## One HTTP request: every request of the app goes through here (HttpJson, PackStore), not through Godot's
## HTTPRequest, whose signal and result codes it has. With use_threads, HTTPRequest's thread looks at nothing but the
## network while it waits for the next byte, and at the time limit, or when the node leaves the tree (quitting), the
## main thread waits for that thread. So an office that went silent after it took a request, or a phone that lost its
## network, stopped the whole app until a byte came or the connection ended (Godot 4.7.2: HTTPRequest::cancel_request,
## HTTPClientTCP::_get_http_data).
##
## Here too the request has a thread of its own, so the name lookup, TLS and writing a large file never take the main
## thread's time. But this thread never waits for the network: it looks at the connection, then at the clock and whether
## the request is still wanted, and rests a moment when nothing came. So the time limit ends a request whatever the
## other side does, leaving the tree takes a moment, and a request that waits costs next to nothing (HTTPRequest's
## thread keeps a processor core busy all the while). One case is left to the engine: HTTPClient.poll() reads the head
## of an answer for as long as bytes are there, so a server that sends a head without end and without a pause holds the
## thread until it stops (as it holds HTTPRequest's).
##
## In a browser there are no threads, and Godot hands the request to the page (fetch), which nothing waits for: there
## an HTTPRequest takes it a step a frame, and this node ends it when its time is up.
##
## Never follows a redirect (RESULT_REDIRECT_LIMIT_REACHED): a request that carries a sign-in must not be sent on to
## another address. One node takes one request; free it after request_completed.

## As HTTPRequest's: `result` is one of its RESULT_ codes. `response_code` is 0 and `headers` are empty when no whole
## answer came (no connection, time out, the connection ended in the middle of the answer).
signal request_completed(result: int, response_code: int, headers: PackedStringArray, body: PackedByteArray)

const REST_MS := [1.0, 20.0]       ## the thread's rest after a look that found nothing new: the first one, the longest
const REST_GROWS := 1.1            ## each rest is this much longer than the one before, while nothing comes
const REDIRECTS := [301, 302, 303, 305, 307, 308]
const NO_BODY := [204, 304]        ## no body comes with these, also when a proxy gives them a length

static var limits := 1.0           ## tests shorten every time limit by this factor

var timeout := 0.0                 ## seconds the whole request may take (0: no limit)
var quiet_timeout := 0.0           ## seconds without more of the body that end it (0: no limit); a chunk counts once it is whole
var body_size_limit := -1          ## the most bytes of a body, unpacked (-1: no limit)
var accept_gzip := true            ## ask for a packed answer, and unpack it
var download_file := ""            ## the body goes into this file, which is removed when the request fails
var tls_options: TLSOptions        ## for https (null: TLSOptions.client(), the trusted authorities)
var in_browser := OS.has_feature("web")

var _job: Job
var _thread: Thread
var _page: HTTPRequest             ## in a browser: the page's request
var _page_bytes := 0
var _time: Clock
var _quiet: Clock
var _ended := false


func _ready() -> void:
	set_process(_page != null)


## Starts the request; request_completed says how it went. Anything but OK: it did not start (an address that is none).
func request(url: String, headers := PackedStringArray(), method := HTTPClient.METHOD_GET, body := "") -> Error:
	if not is_inside_tree():
		return ERR_UNCONFIGURED
	if _job != null or _page != null:
		return ERR_ALREADY_IN_USE
	_time = Clock.new(timeout * limits)
	_quiet = Clock.new(quiet_timeout * limits)
	if in_browser:
		return _ask_page(url, headers, method, body)
	var at := OfficeUrl.parse(url, "_")   # no office has one in its name, but a pack's server may
	if not at.get("scheme", "") in ["http", "https"]:
		return ERR_INVALID_PARAMETER
	_job = Job.new()
	_job.host = String(at["host"]).trim_prefix("[").trim_suffix("]")
	_job.port = int(at["port"]) if int(at["port"]) > 0 else -1   # -1: the scheme's own
	if at["scheme"] == "https":
		_job.tls = tls_options if tls_options != null else TLSOptions.client()
	_job.target = target_of(url)
	_job.method = method
	_job.headers = headers.duplicate()
	_job.body = body
	_job.unpacks = accept_gzip
	_job.max_bytes = body_size_limit
	_job.path = download_file
	_job.time = _time
	_job.quiet = _quiet
	_job.done = _finish
	_thread = Thread.new()
	return _thread.start(_job.run)


## Ends the request, with no request_completed.
func cancel_request() -> void:
	_end(HTTPRequest.RESULT_REQUEST_FAILED)


func _exit_tree() -> void:
	cancel_request()


func _end(result: int) -> void:
	if _ended or (_page == null and _job == null):
		return
	_ended = true
	set_process(false)
	if _page != null:
		_page.cancel_request()
	elif _thread.is_started():
		_job.stop()
		_thread.wait_to_finish()   # one rest of the thread's at most: it waits for nothing
	if result != HTTPRequest.RESULT_SUCCESS and not download_file.is_empty():
		DirAccess.remove_absolute(download_file)


func _finish(result: int, code: int, headers: PackedStringArray, body: PackedByteArray) -> void:
	if _ended:
		return                     # cancelled while this call was on its way
	_end(result)
	request_completed.emit(result, code, headers, body)


## What an http(s) URL asks its server for: the path and the query, without the fragment.
static func target_of(url: String) -> String:
	var rest := url.get_slice("#", 0)
	rest = rest.substr(rest.find("://") + 3)
	for i in rest.length():
		if rest[i] == "/":
			return rest.substr(i)
		if rest[i] == "?":
			return "/" + rest.substr(i)
	return "/"


# --- in a browser --------------------------------------------------------------------------------------------------

## The browser looks up the name, does TLS, follows redirects and unpacks the answer itself, and a page cannot change
## that. So accept_gzip is off: Godot would unpack a gzip answer a second time and fail ("Cannot reach" the office).
func _ask_page(url: String, headers: PackedStringArray, method: HTTPClient.Method, body: String) -> Error:
	process_mode = PROCESS_MODE_ALWAYS   # a frame's step, also while the tree or the parent is paused
	_page = HTTPRequest.new()
	_page.max_redirects = 0
	_page.accept_gzip = false
	_page.body_size_limit = body_size_limit
	_page.download_file = download_file
	_page.request_completed.connect(_finish)
	add_child(_page)
	set_process(true)
	return _page.request(url, headers, method, body)


func _process(_delta: float) -> void:
	if _page.get_downloaded_bytes() != _page_bytes:
		_page_bytes = _page.get_downloaded_bytes()
		_quiet.again()
	if _time.over() or _quiet.over():
		_finish(HTTPRequest.RESULT_TIMEOUT, 0, PackedStringArray(), PackedByteArray())


# --- the clock ------------------------------------------------------------------------------------------------------

## A time limit that counts the time between two looks (over()) for GAP_MS at most. A longer gap is the app's own
## standstill, not time the other side had: in a browser a frame that loads an office (the request takes a step a
## frame there, and the app's first frame is as long as its whole start), on a phone the time in the background.
class Clock:
	const GAP_MS := 1000

	var _all_ms: float
	var _left_ms: float
	var _seen_ms := Time.get_ticks_msec()

	func _init(seconds: float) -> void:
		_all_ms = seconds * 1000.0 if seconds > 0.0 else INF
		_left_ms = _all_ms

	func over() -> bool:
		var now := Time.get_ticks_msec()
		_left_ms -= mini(now - _seen_ms, GAP_MS)
		_seen_ms = now
		return _left_ms <= 0.0

	func again() -> void:
		_left_ms = _all_ms


# --- on the thread --------------------------------------------------------------------------------------------------

## The request on its thread. The main thread fills the fields before the thread starts; from then on it only calls
## stop(), and the thread touches nothing but this object.
class Job:
	var host := ""
	var port := -1
	var tls: TLSOptions            ## null: http
	var target := "/"
	var method := HTTPClient.METHOD_GET
	var headers := PackedStringArray()
	var body := ""
	var unpacks := true
	var max_bytes := -1
	var path := ""
	var time: Clock
	var quiet: Clock
	var done: Callable             ## called on the main thread with HTTPRequest's four results, unless stopped
	var _lock := Mutex.new()
	var _stop := false
	var _rest_ms: float = REST_MS[0]

	## The request is not wanted any more: the thread ends at its next look, and says nothing. For the main thread.
	func stop() -> void:
		_lock.lock()
		_stop = true
		_lock.unlock()

	func _stopped() -> bool:
		_lock.lock()
		var out := _stop
		_lock.unlock()
		return out

	func run() -> void:
		var client := HTTPClient.new()
		var r := _ask(client)
		client.close()
		if not _stopped():
			done.call_deferred(r[0], r[1], r[2], r[3])

	## Each step of HTTPClient's returns at once (blocking mode stays off, writing the request too).
	func _ask(c: HTTPClient) -> Array:
		if unpacks and HttpJson.header(headers, "Accept-Encoding").is_empty():
			headers.append("Accept-Encoding: gzip, deflate")
		if c.connect_to_host(host, port, tls) != OK:
			return _none(HTTPRequest.RESULT_CANT_CONNECT)
		if not _past(c, [HTTPClient.STATUS_RESOLVING, HTTPClient.STATUS_CONNECTING]):
			return _none(HTTPRequest.RESULT_TIMEOUT)
		match c.get_status():
			HTTPClient.STATUS_CONNECTED:
				pass
			HTTPClient.STATUS_CANT_RESOLVE:
				return _none(HTTPRequest.RESULT_CANT_RESOLVE)
			HTTPClient.STATUS_TLS_HANDSHAKE_ERROR:
				return _none(HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR)
			_:
				return _none(HTTPRequest.RESULT_CANT_CONNECT)
		if c.request(method, target, headers, body) != OK:
			return _none(HTTPRequest.RESULT_CONNECTION_ERROR)
		if not _past(c, [HTTPClient.STATUS_REQUESTING]):
			return _none(HTTPRequest.RESULT_TIMEOUT)
		if not c.get_status() in [HTTPClient.STATUS_BODY, HTTPClient.STATUS_CONNECTED]:
			return _none(HTTPRequest.RESULT_CONNECTION_ERROR)
		if not c.has_response():
			return _none(HTTPRequest.RESULT_NO_RESPONSE)
		return _read(c, c.get_response_code(), c.get_response_headers())

	## The answer's body. Its length is known, or it comes in chunks, or it goes on to the end of the connection.
	func _read(c: HTTPClient, code: int, got: PackedStringArray) -> Array:
		var length := c.get_response_body_length()
		var to_the_end := length < 0 and not c.is_response_chunked()
		if code in REDIRECTS:
			return [HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED, code, got, PackedByteArray()]
		if code in NO_BODY:
			return [HTTPRequest.RESULT_SUCCESS, code, got, PackedByteArray()]
		if max_bytes >= 0 and length > max_bytes:
			return [HTTPRequest.RESULT_BODY_SIZE_LIMIT_EXCEEDED, code, got, PackedByteArray()]
		var packing := HttpJson.header(got, "Content-Encoding").to_lower() if unpacks else ""
		var gz: StreamPeerGZIP = null
		if packing == "gzip" or packing == "deflate":
			gz = StreamPeerGZIP.new()
			gz.start_decompression(packing == "deflate")
		var file: FileAccess = null
		if not path.is_empty():
			file = FileAccess.open(path, FileAccess.WRITE)
			if file == null:
				return [HTTPRequest.RESULT_DOWNLOAD_FILE_CANT_OPEN, code, got, PackedByteArray()]
		var out := PackedByteArray()
		var taken := 0
		while c.get_status() == HTTPClient.STATUS_BODY:
			if _over():
				return _none(HTTPRequest.RESULT_TIMEOUT)
			# no poll() before it: a poll that meets the end of the connection calls it an error, also where the end of
			# the connection is the end of the body
			var piece := c.read_response_body_chunk()
			if piece.is_empty():
				_rest()
				continue
			quiet.again()
			_rest_ms = REST_MS[0]
			while not piece.is_empty():
				var plain := piece
				if gz == null:
					piece = PackedByteArray()
				else:
					var put := gz.put_partial_data(piece)   # [Error, how many of its bytes it took]
					plain = gz.get_data(gz.get_available_bytes())[1]
					if put[0] != OK or (int(put[1]) == 0 and plain.is_empty()):
						return [HTTPRequest.RESULT_BODY_DECOMPRESS_FAILED, code, got, PackedByteArray()]
					piece = piece.slice(put[1])
				taken += plain.size()
				if max_bytes >= 0 and taken > max_bytes:
					return [HTTPRequest.RESULT_BODY_SIZE_LIMIT_EXCEEDED, code, got, PackedByteArray()]
				if file == null:
					out.append_array(plain)
				elif not file.store_buffer(plain):
					return [HTTPRequest.RESULT_DOWNLOAD_FILE_WRITE_ERROR, code, got, PackedByteArray()]
		if c.get_status() == HTTPClient.STATUS_CONNECTED or (to_the_end and c.get_status() == HTTPClient.STATUS_DISCONNECTED):
			return [HTTPRequest.RESULT_SUCCESS, code, got, out]
		return _none(HTTPRequest.RESULT_CONNECTION_ERROR)

	## Looks at the connection until it is past these states; false when the request ends before that.
	func _past(c: HTTPClient, states: Array) -> bool:
		while c.get_status() in states:
			if _over():
				return false
			c.poll()
			if c.get_status() in states:
				_rest()
		_rest_ms = REST_MS[0]
		return true

	## Nothing new came: a short rest at first, so that a quick answer is in at once, and longer ones the longer nothing
	## comes, so that a long wait costs next to nothing.
	func _rest() -> void:
		OS.delay_usec(int(_rest_ms * 1000.0))
		_rest_ms = minf(_rest_ms * REST_GROWS, REST_MS[1])

	func _over() -> bool:
		return _stopped() or time.over() or quiet.over()

	static func _none(result: int) -> Array:
		return [result, 0, PackedStringArray(), PackedByteArray()]
