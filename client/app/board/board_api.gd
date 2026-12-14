class_name BoardApi
extends RefCounted
## The office board's web API (spec/docs/board.md, spec/v0/board.schema.json) as the app uses it: the paths under the
## board's address (discovery endpoints.board), and what an answer means in plain words. Link.board() sends a request
## with the viewer's sign-in and answers result().

const PAGE := 30   ## threads a list page asks for


## A list page: `filter` (open, waiting, mentions, resolved, all), from `before` (the page before's next).
static func list_path(filter: String, before := "", limit := PAGE) -> String:
	var p := "/threads?filter=%s&limit=%d" % [filter.uri_encode(), clampi(limit, 1, 100)]
	return p + ("&before=" + before.uri_encode() if not before.is_empty() else "")


## A thread, or one of its actions: replies, resolve, reopen.
static func thread_path(id: String, action := "") -> String:
	return "/threads/" + id.uri_encode() + ("/" + action if not action.is_empty() else "")


## A proof's photo, for who may see it (spec/docs/board.md, Proof), and an admin's Reject of a proof.
static func photo_path(id: String) -> String:
	return "/proofs/" + id.uri_encode() + "/image"


static func reject_path(id: String) -> String:
	return "/proofs/" + id.uri_encode() + "/reject"


## A file's answer (HttpJson with `file`) as result(), with its `bytes`; an empty file is none.
static func file_result(r: Dictionary) -> Dictionary:
	var bytes: PackedByteArray = r["bytes"] if typeof(r.get("bytes")) == TYPE_PACKED_BYTE_ARRAY else PackedByteArray()
	if bool(r.get("ok", false)) and not bytes.is_empty():
		return {"ok": true, "status": int(r.get("status", 0)), "data": null, "bytes": bytes, "code": "", "message": "", "retry_s": 0}
	var out := result(r)
	out["bytes"] = PackedByteArray()
	return out


## An HttpJson answer as {ok, status, data, code, message, retry_s}: ok for a 2xx answer with a JSON object. code is
## the board's error code (unauthorized, forbidden, not_found, invalid, too_large, rate_limited, full) or "offline"
## when no answer came; message says what happened in plain words; retry_s is the office's Retry-After (0: none).
static func result(r: Dictionary) -> Dictionary:
	var status := int(r.get("status", 0))
	var data: Variant = r.get("data")
	if bool(r.get("ok", false)) and typeof(data) == TYPE_DICTIONARY:
		return {"ok": true, "status": status, "data": data, "code": "", "message": "", "retry_s": 0}
	var err: Dictionary = {}
	if typeof(data) == TYPE_DICTIONARY and typeof((data as Dictionary).get("error")) == TYPE_DICTIONARY:
		err = data["error"]
	var code := String(err.get("code", "")) if typeof(err.get("code")) == TYPE_STRING else ""
	var said := String(err.get("message", "")) if typeof(err.get("message")) == TYPE_STRING else ""
	var headers: Variant = r.get("headers", PackedStringArray())
	var retry := HttpJson.header(PackedStringArray(headers), "Retry-After").to_int() if headers is PackedStringArray else 0
	if code.is_empty():
		code = code_of(status)
	return {"ok": false, "status": status, "data": data, "code": code, "message": plain(status, said),
		"retry_s": maxi(0, retry)}


## The answer when the app does not ask at all: no board here, no connection to the office, or, with `why`, another
## reason in plain words.
static func refusal(code: String, why := "") -> Dictionary:
	var words := {"no_board": WorldWords.of("This office has no board."), "offline": plain(0, "")}
	return {"ok": false, "status": 0, "data": null, "code": code,
		"message": why if not why.is_empty() else String(words.get(code, plain(0, ""))), "retry_s": 0}


static func code_of(status: int) -> String:
	match status:
		0:
			return "offline"
		401:
			return "unauthorized"
		403:
			return "forbidden"
		404:
			return "not_found"
		409:
			return "full"
		413:
			return "too_large"
		429:
			return "rate_limited"
	return "invalid" if status >= 400 and status < 500 else "server_error"


## What an answer with this status means, for people. `said`: the office's own message (plain words too), used
## where it says more than the status (which rule, which limit); never longer than 300 characters.
static func plain(status: int, said: String) -> String:
	var s := said.strip_edges().left(300)
	match status:
		0:
			return WorldWords.of("Offline: the office did not answer. Check your connection and try again.")
		401:
			return WorldWords.of("You are signed out of this office. Sign in again to use the board.")
		403:
			return "Not allowed: " + (s if not s.is_empty() else "you cannot do that on this board.")
		404:
			return s if not s.is_empty() else "This thread is not here any more."
		409:
			return s if not s.is_empty() else "The board takes no more posts here."
		413:
			return "This is too long for the board."
		429:
			if s.is_empty():
				return "Too many requests: wait a moment and try again."
			return s if s.to_lower().begins_with("too many") else "Too many: " + s
	if status >= 500:
		return WorldWords.of("Something went wrong on the office server. Try again later.")
	return s if not s.is_empty() else WorldWords.of("The office could not read this (%d).", [status])
