class_name HttpJson
extends RefCounted
## One HTTP request with a JSON answer, on an HTTPRequest node it adds under `parent` and frees again.
##
## Never follows a redirect: a request that carries a sign-in must not be sent on to another address, and an
## office that moved should be typed in again. The answer is
## {ok, status, data, text, error, headers, result}: ok when the request went through and the status is 2xx; data is
## the parsed JSON (null when the body is not JSON); error is a plain-language reason when it did not go through;
## result is HTTPRequest's result code (RESULT_SUCCESS when an answer came, whatever its status).

const MAX_BYTES := 16 * 1024 * 1024


static func request(parent: Node, url: String, method := HTTPClient.METHOD_GET, headers := PackedStringArray(),
		body := "", timeout_s := 20.0, max_bytes := MAX_BYTES) -> Dictionary:
	var req := node(timeout_s, max_bytes)
	parent.add_child(req)
	var err := req.request(url, headers, method, body)
	if err != OK:
		req.queue_free()
		return _result(false, 0, null, "", "Cannot reach %s (%s)." % [_host(url), error_string(err)], [],
			HTTPRequest.RESULT_CANT_CONNECT)
	var res: Array = await req.request_completed
	req.queue_free()
	var result: int = res[0]
	var status: int = res[1]
	var text := (res[3] as PackedByteArray).get_string_from_utf8()
	if result != HTTPRequest.RESULT_SUCCESS:
		return _result(false, status, null, text, _why(result, url), res[2], result)
	var data: Variant = null
	var json := JSON.new()   # quietly: an answer that is not JSON (a web page) is not an error in the log
	if not text.is_empty() and json.parse(text) == OK:
		data = json.data
	return _result(status >= 200 and status < 300, status, data, text, "" if status < 400 else
		"%s answered %d." % [_host(url), status], res[2], result)


## The HTTPRequest for one request, not in the tree yet. In a browser (in_browser), the browser asks for a packed
## answer and unpacks it itself, and a page cannot change that: Godot would unpack a gzip answer a second time and fail
## ("Cannot reach" the office). So there the unpacking is the browser's alone. An office's host, or a proxy in front of
## it, may well pack its JSON with gzip.
static func node(timeout_s: float, max_bytes: int, in_browser := OS.has_feature("web")) -> HTTPRequest:
	var req := HTTPRequest.new()
	req.timeout = timeout_s
	req.max_redirects = 0
	req.body_size_limit = max_bytes
	req.use_threads = true
	req.accept_gzip = not in_browser
	return req


## A JSON body.
static func json_body(data: Variant) -> String:
	return JSON.stringify(data)


## An application/x-www-form-urlencoded body.
static func form_body(fields: Dictionary) -> String:
	var parts := PackedStringArray()
	for k: String in fields:
		parts.append("%s=%s" % [k.uri_encode(), String(fields[k]).uri_encode()])
	return "&".join(parts)


## The value of a response header (case is ignored), or "".
static func header(headers: PackedStringArray, name: String) -> String:
	var want := name.to_lower() + ":"
	for h in headers:
		if h.to_lower().begins_with(want):
			return h.substr(want.length()).strip_edges()
	return ""


static func _result(ok: bool, status: int, data: Variant, text: String, error: String, headers: PackedStringArray,
		result: int) -> Dictionary:
	return {"ok": ok, "status": status, "data": data, "text": text, "error": error, "headers": headers, "result": result}


static func _why(result: int, url: String) -> String:
	var host := _host(url)
	match result:
		HTTPRequest.RESULT_CANT_RESOLVE:
			return "%s is not a known address." % host
		HTTPRequest.RESULT_CANT_CONNECT, HTTPRequest.RESULT_CONNECTION_ERROR:
			return "Cannot connect to %s." % host
		HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR:
			return "%s has no valid security certificate." % host
		HTTPRequest.RESULT_TIMEOUT:
			return "%s did not answer in time." % host
		HTTPRequest.RESULT_BODY_SIZE_LIMIT_EXCEEDED:
			return "%s sent more than this app reads." % host
		HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED:
			return "%s sent this app somewhere else." % host
		_:
			return "The request to %s failed (%d)." % [host, result]


static func _host(url: String) -> String:
	var p := OfficeUrl.parse(url)
	return url if p.is_empty() else String(p["host"])
