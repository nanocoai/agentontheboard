class_name OidcClient
extends Node
## Sign-in with the office's identity provider: OpenID Connect, Authorization Code with PKCE (S256), as a public
## client (no secret), in the system browser (spec/docs/auth.md). On desktop the browser comes back to a loopback
## address this app listens on for the sign-in only (RFC 8252): http://127.0.0.1:<port>/callback. Phones sign in
## with a code instead (the device authorization grant, RFC 8628): nothing has to come back to the app.
##
## sign_in(), sign_in_with_code() and refresh() answer {ok, error, tokens}; tokens holds access_token, id_token,
## refresh_token, expires_at and refresh_at (Unix seconds, this computer's clock).

## A sign-in with a code has started: show `code` to the person. `page` is where they can type it on another device.
signal code_ready(code: String, page: String)

const CALLBACK_PATH := "/callback"
const WAIT_FOR_BROWSER_S := 300.0
## A request head from the browser larger than this is not a sign-in coming back.
const MAX_HEAD_BYTES := 16384
const DEVICE_GRANT := "urn:ietf:params:oauth:grant-type:device_code"
const DEFAULT_SCOPES := ["openid", "email", "profile", "offline_access"]
const CODE_RAN_OUT := "The code ran out before the sign-in was done. Try again."

## Opens a URL for the person to sign in: the system browser. Tests replace it.
var open_browser: Callable = func(url: String) -> void: OS.shell_open(url)

var _meta: Dictionary = {}       ## the provider's metadata (.well-known/openid-configuration)
var _meta_for := ""
var _server: TCPServer
var _cancelled := false
## The page of the sign-in with a code that is going on, with the code filled in ("" when none is): to open it again.
var code_page := ""


## The provider's metadata, checked: it names the same issuer, and its endpoints use https (or http on this
## computer). Answers {ok, error, meta}.
func metadata(issuer: String) -> Dictionary:
	if _meta_for == issuer and not _meta.is_empty():
		return {"ok": true, "error": "", "meta": _meta}
	if not _secure(issuer):
		return _fail("The office's sign-in provider (%s) does not use https." % issuer)
	var r: Dictionary = await HttpJson.request(self, issuer.trim_suffix("/") + "/.well-known/openid-configuration")
	if not r["ok"] or typeof(r["data"]) != TYPE_DICTIONARY:
		return _fail("Cannot read the sign-in provider's settings: %s" % (r["error"] if r["error"] else "no JSON."))
	var m: Dictionary = r["data"]
	if String(m.get("issuer", "")).trim_suffix("/") != issuer.trim_suffix("/"):
		return _fail("The sign-in provider names another issuer (%s)." % m.get("issuer", "none"))
	for k in ["authorization_endpoint", "token_endpoint"]:
		if not _secure(String(m.get(k, ""))):
			return _fail("The sign-in provider's %s is missing or not https." % k.replace("_", " "))
	var methods: Array = m.get("code_challenge_methods_supported", ["S256"])
	if not "S256" in methods:
		return _fail("The sign-in provider does not offer PKCE with S256.")
	_meta = m
	_meta_for = issuer
	return {"ok": true, "error": "", "meta": m}


## Signs in in the browser. `auth` is the office's discovery "auth" section (issuer, client_id, scopes, audience).
func sign_in(auth: Dictionary) -> Dictionary:
	_cancelled = false
	var issuer := String(auth.get("issuer", ""))
	var client_id := String(auth.get("client_id", ""))
	if issuer.is_empty() or client_id.is_empty():
		return _fail("The office does not say how to sign in (no issuer or client id).")
	var md: Dictionary = await metadata(issuer)
	if not md["ok"]:
		return md
	var meta: Dictionary = md["meta"]
	var verifier := _random_b64url(64)
	var state := _random_b64url(24)
	var nonce := _random_b64url(24)
	if OS.has_feature("web"):
		return _fail("Browser builds cannot open a local sign-in callback. Enable sign-in with a code on the provider, or use the desktop app.")
	_server = TCPServer.new()
	if _server.listen(0, "127.0.0.1") != OK:
		return _fail("Cannot open a local address for the sign-in to come back to.")
	var redirect := "http://127.0.0.1:%d%s" % [_server.get_local_port(), CALLBACK_PATH]
	var scopes: Array = auth.get("scopes", DEFAULT_SCOPES)
	var q := {"response_type": "code", "client_id": client_id, "redirect_uri": redirect,
		"scope": " ".join(PackedStringArray(scopes)), "state": state, "nonce": nonce,
		"code_challenge": _b64url(_sha256(verifier.to_ascii_buffer())), "code_challenge_method": "S256"}
	if auth.has("audience"):
		q["audience"] = String(auth["audience"])
	var endpoint := String(meta["authorization_endpoint"])
	open_browser.call(endpoint + ("&" if endpoint.contains("?") else "?") + HttpJson.form_body(q))
	var back: Dictionary = await _wait_for_callback(state, issuer)
	_server.stop()
	_server = null
	if not back["ok"]:
		return back
	var r: Dictionary = await _post(String(meta["token_endpoint"]), {"grant_type": "authorization_code",
		"code": back["code"], "redirect_uri": redirect, "client_id": client_id, "code_verifier": verifier})
	return _tokens(r, issuer, client_id, nonce)


## True when the provider's metadata offers sign-in with a code.
static func offers_code(meta: Dictionary) -> bool:
	return _secure(String(meta.get("device_authorization_endpoint", "")))


## Signs in with a code (RFC 8628, the device authorization grant), for phones, where the browser cannot come back to
## the app: the provider's page opens in the browser with the code filled in, code_ready shows the code, and the
## app asks the provider every few seconds until the person has signed in there (on this device or another). Answers
## {ok, error, tokens}; refused is true when the provider does not let this app sign in with a code (the caller
## signs in in the browser instead).
func sign_in_with_code(auth: Dictionary) -> Dictionary:
	_cancelled = false
	code_page = ""
	var issuer := String(auth.get("issuer", ""))
	var client_id := String(auth.get("client_id", ""))
	if issuer.is_empty() or client_id.is_empty():
		return _fail("The office does not say how to sign in (no issuer or client id).")
	var md: Dictionary = await metadata(issuer)
	if not md["ok"]:
		return md
	var meta: Dictionary = md["meta"]
	if not offers_code(meta):
		var no := _fail("The sign-in provider does not offer sign-in with a code.")
		no["refused"] = true
		return no
	var q := {"client_id": client_id, "scope": " ".join(PackedStringArray(auth.get("scopes", DEFAULT_SCOPES)))}
	if auth.has("audience"):
		q["audience"] = String(auth["audience"])
	var start := _code_start(await _post(String(meta["device_authorization_endpoint"]), q))
	if not start["ok"] or _cancelled:
		return start if not _cancelled else _fail("Sign-in cancelled.")
	code_page = start["page"]
	code_ready.emit(start["code"], start["short_page"])
	open_browser.call(code_page)
	var interval: float = start["interval"]
	var until := Time.get_ticks_msec() + float(start["expires_in"]) * 1000.0
	while true:
		var next := Time.get_ticks_msec() + interval * 1000.0
		while Time.get_ticks_msec() < next:
			if _cancelled:
				code_page = ""
				return _fail("Sign-in cancelled.")
			await get_tree().process_frame
		if Time.get_ticks_msec() > until:
			code_page = ""
			return _fail(CODE_RAN_OUT)
		var r: Dictionary = await _post(String(meta["token_endpoint"]), {"grant_type": DEVICE_GRANT,
			"device_code": start["device_code"], "client_id": client_id})
		if _cancelled:
			code_page = ""
			return _fail("Sign-in cancelled.")
		var step := _code_step(r, interval)
		if step["next"] == "wait":
			interval = step["interval"]
			continue
		code_page = ""
		# no nonce: a sign-in with a code has none (the ID token's issuer and audience are still checked)
		return _tokens(r, issuer, client_id, "") if step["next"] == "done" else _fail(step["error"])
	return _fail("unreachable")


## New tokens for a refresh token. Answers {ok, error, tokens}; error "expired" when the refresh token no longer
## works (sign in again).
func refresh(auth: Dictionary, refresh_token: String) -> Dictionary:
	var issuer := String(auth.get("issuer", ""))
	var client_id := String(auth.get("client_id", ""))
	var md: Dictionary = await metadata(issuer)
	if not md["ok"]:
		return md
	var r: Dictionary = await _post(String(md["meta"]["token_endpoint"]), {"grant_type": "refresh_token",
		"refresh_token": refresh_token, "client_id": client_id})
	if int(r["status"]) == 400 or int(r["status"]) == 401:
		return _fail("expired")
	var t: Dictionary = _tokens(r, issuer, client_id, "")
	if t["ok"] and String(t["tokens"].get("refresh_token", "")).is_empty():
		t["tokens"]["refresh_token"] = refresh_token   # providers that do not rotate it keep the old one valid
	return t


## Stops waiting for the browser (or for a sign-in with a code).
func cancel() -> void:
	_cancelled = true


func _post(url: String, fields: Dictionary) -> Dictionary:
	return await HttpJson.request(self, url, HTTPClient.METHOD_POST,
		PackedStringArray(["Content-Type: application/x-www-form-urlencoded", "Accept: application/json"]),
		HttpJson.form_body(fields))


## The provider's answer to starting a sign-in with a code (RFC 8628 3.2), checked: {ok, error, refused,
## device_code, code, page (with the code filled in, when the provider gives one), short_page, interval, expires_in}.
## refused: the provider answered with an error of its own (unauthorized_client, invalid_client, ...): this app may
## not sign in with a code there.
static func _code_start(r: Dictionary) -> Dictionary:
	var d: Dictionary = r["data"] if typeof(r["data"]) == TYPE_DICTIONARY else {}
	if not r["ok"]:
		var why := String(d.get("error_description", d.get("error", r["error"])))
		var f := _fail("The sign-in provider did not start a sign-in with a code: %s" % why.left(200))
		f["refused"] = int(r["status"]) >= 400 and int(r["status"]) < 500
		return f
	var code := String(d.get("user_code", "")).strip_edges()
	var device_code := String(d.get("device_code", ""))
	# verification_url: the older name some providers still send
	var short_page := String(d.get("verification_uri", d.get("verification_url", "")))
	var page := String(d.get("verification_uri_complete", short_page))
	if device_code.is_empty() or code.is_empty() or code.length() > 32 or not _plain(code):
		return _fail("The sign-in provider sent no usable code.")
	if not _secure(page) or not _secure(short_page):
		return _fail("The sign-in provider's page for the code is missing or not https.")
	return {"ok": true, "error": "", "device_code": device_code, "code": code, "page": page, "short_page": short_page,
		"interval": clampf(_number(d.get("interval"), 5.0), 1.0, 60.0),
		"expires_in": clampf(_number(d.get("expires_in"), 600.0), 30.0, 3600.0)}


## What to do after asking whether a sign-in with a code is done (RFC 8628 3.5): {next: done | wait | fail,
## interval, error}. authorization_pending asks again; slow_down asks 5 s less often; access_denied and
## expired_token end it. No answer (the phone offline for a moment, or the app in the background) or a busy
## provider (5xx, 429) asks again, until the code runs out.
static func _code_step(r: Dictionary, interval: float) -> Dictionary:
	if r["ok"]:
		return {"next": "done", "interval": interval, "error": ""}
	var d: Dictionary = r["data"] if typeof(r["data"]) == TYPE_DICTIONARY else {}
	var status := int(r["status"])
	match String(d.get("error", "")):
		"authorization_pending":
			return {"next": "wait", "interval": interval, "error": ""}
		"slow_down":
			return {"next": "wait", "interval": minf(interval + 5.0, 60.0), "error": ""}
		"access_denied":
			var why := String(d.get("error_description", "it was refused."))
			return {"next": "fail", "interval": interval, "error": "The sign-in did not go through: %s" % why.left(200)}
		"expired_token":
			return {"next": "fail", "interval": interval, "error": CODE_RAN_OUT}
	if status == 0 or status == 429 or status >= 500:
		return {"next": "wait", "interval": interval, "error": ""}
	var what := String(d.get("error_description", d.get("error", r["error"])))
	return {"next": "fail", "interval": interval, "error": "The sign-in provider refused: %s" % what.left(200)}


static func _number(v: Variant, otherwise: float) -> float:
	if typeof(v) == TYPE_INT or typeof(v) == TYPE_FLOAT:
		return float(v)
	if typeof(v) == TYPE_STRING and (v as String).is_valid_float():
		return (v as String).to_float()
	return otherwise


## Letters, digits, spaces and dashes only: a code to show a person, never markup or control characters.
static func _plain(code: String) -> bool:
	for ch in code:
		var c := ch.unicode_at(0)
		if not (ch == "-" or ch == " " or (c >= 48 and c <= 57) or (c >= 65 and c <= 90) or (c >= 97 and c <= 122)):
			return false
	return true


func _wait_for_callback(state: String, issuer: String) -> Dictionary:
	var t0 := Time.get_ticks_msec()
	var conns: Array = []   # [StreamPeerTCP, PackedByteArray, started ms]
	while true:
		if _cancelled:
			return _fail("Sign-in cancelled.")
		if Time.get_ticks_msec() - t0 > WAIT_FOR_BROWSER_S * 1000.0:
			return _fail("The sign-in did not come back from the browser in %d minutes." % int(WAIT_FOR_BROWSER_S / 60.0))
		while _server.is_connection_available():
			conns.append([_server.take_connection(), PackedByteArray(), Time.get_ticks_msec()])
		for c: Array in conns.duplicate():
			var peer: StreamPeerTCP = c[0]
			peer.poll()
			var n := peer.get_available_bytes()
			if n > 0:
				c[1] = (c[1] as PackedByteArray) + (peer.get_partial_data(n)[1] as PackedByteArray)
			var head := (c[1] as PackedByteArray).get_string_from_ascii()
			var stale := Time.get_ticks_msec() - int(c[2]) > 10000
			if peer.get_status() != StreamPeerTCP.STATUS_CONNECTED or stale or (c[1] as PackedByteArray).size() > MAX_HEAD_BYTES:
				peer.disconnect_from_host()
				conns.erase(c)
				continue
			if not head.contains("\r\n\r\n"):
				continue
			conns.erase(c)
			var target := head.get_slice(" ", 1)
			if head.get_slice(" ", 0) != "GET" or target.get_slice("?", 0) != CALLBACK_PATH:
				_answer(peer, 404, "Not found.")
				continue
			var q := _query(target.get_slice("?", 1) if target.contains("?") else "")
			if String(q.get("state", "")) != state:
				# not our sign-in (an old tab, or someone else's request): keep waiting for ours
				_answer(peer, 400, "This sign-in is not the one Agent Office is waiting for. Go back to the app.")
				continue
			if q.has("iss") and String(q["iss"]).trim_suffix("/") != issuer.trim_suffix("/"):
				_answer(peer, 400, "The sign-in came back from another provider.")
				return _fail("The sign-in came back from another provider (%s)." % q["iss"])
			if q.has("error"):
				_answer(peer, 200, "The sign-in did not go through. You can close this tab.")
				var why := String(q.get("error_description", q["error"]))
				return _fail("The sign-in did not go through: %s" % why.left(200))
			if String(q.get("code", "")).is_empty():
				_answer(peer, 400, "The sign-in came back without a code.")
				return _fail("The sign-in came back without a code.")
			_answer(peer, 200, "You are signed in. You can close this tab and go back to Agent Office.")
			return {"ok": true, "error": "", "code": String(q["code"])}
		await get_tree().process_frame
	return _fail("unreachable")


func _answer(peer: StreamPeerTCP, status: int, text: String) -> void:
	var html := ("<!doctype html><meta charset=utf-8><title>Agent Office</title><body style=\"font: 16px system-ui;"
		+ " margin: 4em auto; max-width: 30em; color: #223\"><h2>Agent Office</h2><p>%s</p>") % text.xml_escape()
	var body := html.to_utf8_buffer()
	var reason := {200: "OK", 400: "Bad Request", 404: "Not Found"}.get(status, "OK") as String
	var head := ("HTTP/1.1 %d %s\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: %d\r\n"
		+ "Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n") % [status, reason, body.size()]
	peer.put_data(head.to_ascii_buffer() + body)
	peer.disconnect_from_host()


func _tokens(r: Dictionary, issuer: String, client_id: String, nonce: String) -> Dictionary:
	if typeof(r["data"]) != TYPE_DICTIONARY:
		return _fail("The sign-in provider did not answer with tokens: %s" % (r["error"] if r["error"] else "no JSON."))
	var d: Dictionary = r["data"]
	if not r["ok"]:
		return _fail("The sign-in provider refused: %s" % String(d.get("error_description", d.get("error", r["status"]))).left(200))
	var access := String(d.get("access_token", ""))
	var id_token := String(d.get("id_token", ""))
	if access.is_empty() and id_token.is_empty():
		return _fail("The sign-in provider sent no token.")
	if not id_token.is_empty():
		var claims := jwt_claims(id_token)
		var aud: Variant = claims.get("aud", "")
		var auds: Array = aud if typeof(aud) == TYPE_ARRAY else [aud]
		if String(claims.get("iss", "")).trim_suffix("/") != issuer.trim_suffix("/") or not client_id in auds:
			return _fail("The sign-in provider sent an ID token for someone else.")
		if not nonce.is_empty() and String(claims.get("nonce", "")) != nonce:
			return _fail("The sign-in provider sent an ID token from another sign-in.")
	var now := Time.get_unix_time_from_system()
	var life := float(d.get("expires_in", 3600.0))
	if not id_token.is_empty():
		# offices may take the ID token as the bearer: its own lifetime counts too when it is shorter. exp - iat, so a
		# clock difference between this computer and the provider does not matter.
		var c := jwt_claims(id_token)
		if typeof(c.get("exp")) == TYPE_FLOAT and typeof(c.get("iat")) == TYPE_FLOAT:
			life = minf(life, float(c["exp"]) - float(c["iat"]))
	life = maxf(life, 10.0)
	return {"ok": true, "error": "", "tokens": {"access_token": access, "id_token": id_token,
		"refresh_token": String(d.get("refresh_token", "")), "expires_at": now + life,
		# a minute before the end, or at three quarters of a short lifetime
		"refresh_at": now + maxf(life * 0.75, life - 60.0)}}


## The claims of a JWT, decoded (not checked: the office server checks the signature).
static func jwt_claims(jwt: String) -> Dictionary:
	var parts := jwt.split(".")
	if parts.size() != 3:
		return {}
	var b64 := parts[1].replace("-", "+").replace("_", "/")
	while b64.length() % 4 != 0:
		b64 += "="
	var data: Variant = JSON.parse_string(Marshalls.base64_to_raw(b64).get_string_from_utf8())
	return data if typeof(data) == TYPE_DICTIONARY else {}


static func _query(s: String) -> Dictionary:
	var out := {}
	for pair in s.split("&", false):
		# a form-encoded "+" is a space (in an error description, say); codes and states never hold one
		var k := pair.get_slice("=", 0).replace("+", " ").uri_decode()
		var v := pair.substr(pair.find("=") + 1).replace("+", " ").uri_decode() if pair.contains("=") else ""
		if not out.has(k):
			out[k] = v
	return out


static func _secure(url: String) -> bool:
	var p := OfficeUrl.parse(url)
	if p.is_empty():
		return false
	return p["scheme"] == "https" or (p["scheme"] == "http" and OfficeUrl.is_loopback(String(p["host"])))


static func _random_b64url(n: int) -> String:
	return _b64url(Crypto.new().generate_random_bytes(n))


static func _b64url(bytes: PackedByteArray) -> String:
	return Marshalls.raw_to_base64(bytes).replace("+", "-").replace("/", "_").replace("=", "")


static func _sha256(bytes: PackedByteArray) -> PackedByteArray:
	var h := HashingContext.new()
	h.start(HashingContext.HASH_SHA256)
	h.update(bytes)
	return h.finish()


static func _fail(why: String) -> Dictionary:
	return {"ok": false, "error": why}
