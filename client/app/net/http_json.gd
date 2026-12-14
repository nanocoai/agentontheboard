class_name HttpJson
extends RefCounted
## One HTTP request with a JSON answer, on an HttpCall node it adds under `parent` and frees again: the time limit ends
## it whatever the other side does, and the app's frames go on meanwhile.
##
## Never follows a redirect (HttpCall): an office that moved should be typed in again. The answer is
## {ok, status, data, text, error, headers, result}: ok when the request went through and the status is 2xx; data is
## the parsed JSON (null when the body is not JSON); error is a plain-language reason when it did not go through;
## result is HTTPRequest's result code (RESULT_SUCCESS when an answer came, whatever its status). A request for a `file`
## (a photo) has its bytes in `bytes` when it is ok, and no text or data; a refusal is JSON as ever.

const MAX_BYTES := 16 * 1024 * 1024


static func request(parent: Node, url: String, method := HTTPClient.METHOD_GET, headers := PackedStringArray(),
		body := "", timeout_s := 20.0, max_bytes := MAX_BYTES, file := false) -> Dictionary:
	var req := HttpCall.new()
	req.timeout = timeout_s
	req.body_size_limit = max_bytes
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
	if file and result == HTTPRequest.RESULT_SUCCESS and status >= 200 and status < 300:
		var got := _result(true, status, null, "", "", res[2], result)
		got["bytes"] = res[3]
		return got
	var text := (res[3] as PackedByteArray).get_string_from_utf8() if not file or result == HTTPRequest.RESULT_SUCCESS else ""
	if result != HTTPRequest.RESULT_SUCCESS:
		return _result(false, status, null, text, _why(result, url), res[2], result)
	var data: Variant = null
	var json := JSON.new()   # quietly: an answer that is not JSON (a web page) is not an error in the log
	if not text.is_empty() and json.parse(text) == OK:
		data = json.data
	return _result(status >= 200 and status < 300, status, data, text, "" if status < 400 else
		"%s answered %d." % [_host(url), status], res[2], result)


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
