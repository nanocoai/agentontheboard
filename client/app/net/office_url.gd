class_name OfficeUrl
extends RefCounted
## Office addresses: what a person types becomes an office's base URL, and the endpoints an office lists resolve
## against it. Sign-in tokens only go to the office's own host, and plain http only to this computer.

## Hosts that are this computer: plain http is allowed for them only.
const LOOPBACK := ["127.0.0.1", "localhost", "[::1]"]
## The way on when an address is no office's: many people who type one hold an invite, and an invite is a page to open in
## the browser, whoever sent it.
const INVITE_HELP := "If someone sent you an invite link, open it in your browser first."
## Characters that do not show, or that change how the text around them reads (hidden_char): Unicode's format
## characters (Cf: the soft hyphen, zero-width ones, direction marks, embeddings, overrides and isolates, the byte
## order mark, tags, ...) and the line and paragraph separators (Zl, Zp), as ranges.
const HIDDEN := [
	[0x00AD, 0x00AD], [0x0600, 0x0605], [0x061C, 0x061C], [0x06DD, 0x06DD], [0x070F, 0x070F], [0x0890, 0x0891],
	[0x08E2, 0x08E2], [0x180E, 0x180E], [0x200B, 0x200F], [0x2028, 0x202E], [0x2060, 0x2064], [0x2066, 0x206F],
	[0xFEFF, 0xFEFF], [0xFFF9, 0xFFFB], [0x110BD, 0x110BD], [0x110CD, 0x110CD], [0x13430, 0x1343F],
	[0x1BCA0, 0x1BCA3], [0x1D173, 0x1D17A], [0xE0001, 0xE0001], [0xE0020, 0xE007F],
]
## Spaces other than the plain one (Unicode's Zs): an address has none of them either.
const SPACES := [0x00A0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009,
	0x200A, 0x202F, 0x205F, 0x3000]


## What a person typed ("office.example.com", "https://example.com/office/") as {url, error}: url is the base
## (scheme, host, port, path; no query, no trailing slash), error says in plain words why it cannot be an office.
static func from_input(text: String) -> Dictionary:
	var s := text.strip_edges()
	if s.is_empty():
		return _bad("Type your office's address.")
	for ch in s:
		var c := ch.unicode_at(0)
		if c <= 32 or c == 127 or c in SPACES:
			return _bad("An office address has no spaces. " + INVITE_HELP)
		if hidden_char(c):   # it could make the address read as another one
			return _bad("This address has a hidden character in it. Type the address, or copy it again.")
	if not s.contains("://"):
		s = "https://" + s
	var parts := parse(s)
	if parts.is_empty():
		return _bad("That is not a web address. " + INVITE_HELP)
	if parts["scheme"] != "https" and parts["scheme"] != "http":
		return _bad("An office address starts with https://. " + INVITE_HELP)
	if parts["scheme"] == "http" and not is_loopback(parts["host"]):
		return _bad("Use an https address. Plain http is only for an office on this computer.")
	var path := String(parts["path"])
	path = path.trim_suffix("/.well-known/agent-office")
	while path.ends_with("/"):
		path = path.left(-1)
	return {"url": origin_of(parts) + path, "error": ""}


## {scheme, host, port, path} of an absolute http(s) or ws(s) URL, or {} when it is not one. The host is
## lowercase (an IPv6 address keeps its brackets); port is 0 when the URL gives none. A URL with a user name or
## password is refused (it could hide the real host from a person), and so is one with a line break (a request would
## say more than its address). A host has letters, digits, dots, hyphens and the characters of `also`.
static func parse(url: String, also := "") -> Dictionary:
	var i := url.find("://")
	if i <= 0 or url.contains("\n") or url.contains("\r"):
		return {}
	var scheme := url.left(i).to_lower()
	if not scheme in ["http", "https", "ws", "wss"]:
		return {}
	var rest := url.substr(i + 3)
	for cut in ["?", "#"]:
		var c := rest.find(cut)
		if c >= 0:
			rest = rest.left(c)
	var slash := rest.find("/")
	var authority := rest if slash < 0 else rest.left(slash)
	var path := "" if slash < 0 else rest.substr(slash)
	if authority.is_empty() or authority.contains("@") or authority.contains("\\"):
		return {}
	var host := authority
	var port := 0
	if authority.begins_with("["):
		var close := authority.find("]")
		if close < 0:
			return {}
		host = authority.left(close + 1)
		var after := authority.substr(close + 1)
		if not after.is_empty():
			if not after.begins_with(":") or not after.substr(1).is_valid_int():
				return {}
			port = after.substr(1).to_int()
	elif authority.contains(":"):
		host = authority.get_slice(":", 0)
		var p := authority.get_slice(":", 1)
		if authority.count(":") != 1 or not p.is_valid_int():
			return {}
		port = p.to_int()
	host = host.to_lower()
	if host.is_empty() or port < 0 or port > 65535:
		return {}
	if not host.begins_with("["):
		for ch in host:
			if not (ch in "abcdefghijklmnopqrstuvwxyz0123456789.-" + also):
				return {}
	return {"scheme": scheme, "host": host, "port": port, "path": path}


static func is_loopback(host: String) -> bool:
	return host in LOOPBACK


## True for a character that does not show or that changes how the text around it reads: a control (C0, DEL, C1),
## a format character (Cf) or a line or paragraph separator (Zl, Zp). Office addresses never have one (from_input
## refuses them); an office's name loses them (OfficePeek.clean_name).
static func hidden_char(c: int) -> bool:
	if c < 0x20 or (c >= 0x7F and c <= 0x9F):
		return true
	for r: Array in HIDDEN:
		if c >= int(r[0]) and c <= int(r[1]):
			return true
	return false


## The host of `url` as the app's sentences name it (with its port when it is not the scheme's default), or "" when
## `url` is no http(s) address or its host has anything but letters, digits, dots, hyphens (and an IPv6 address's
## colons in brackets).
static func host_shown(url: String) -> String:
	var p := parse(url)
	if p.is_empty() or not p["scheme"] in ["http", "https"]:
		return ""
	var host := String(p["host"])
	if host.begins_with("["):
		for ch in host.substr(1, host.length() - 2):
			if not (ch in "0123456789abcdef:."):
				return ""
	return origin_of(p).substr(String(p["scheme"]).length() + 3)


## scheme://host[:port] of parsed parts, without a port that is the scheme's default.
static func origin_of(parts: Dictionary) -> String:
	var scheme := String(parts["scheme"])
	var port := int(parts["port"])
	var default_port := 443 if scheme in ["https", "wss"] else 80
	return "%s://%s%s" % [scheme, parts["host"], "" if port == 0 or port == default_port else ":%d" % port]


## The origin (scheme://host[:port]) of a URL, or "".
static func origin(url: String) -> String:
	var p := parse(url)
	return "" if p.is_empty() else origin_of(p)


## An endpoint the office lists (absolute, or a path on the office's server) as an absolute URL. `ws` turns an
## http(s) result into ws(s), for the live socket.
static func resolve(base: String, ref: String, ws := false) -> String:
	var url := ref
	if not ref.contains("://"):
		var o := origin(base)
		url = o + ref if ref.begins_with("/") else base + "/" + ref
	if ws:
		if url.begins_with("https://"):
			url = "wss://" + url.substr(8)
		elif url.begins_with("http://"):
			url = "ws://" + url.substr(7)
	return url


## True when `url` may carry the office's sign-in: the same host as the base, over https or wss (or plain http
## and ws for an office on this computer). Another host never gets a token.
static func may_carry_token(base: String, url: String) -> bool:
	var b := parse(base)
	var u := parse(url)
	if b.is_empty() or u.is_empty() or b["host"] != u["host"]:
		return false
	if u["scheme"] in ["https", "wss"]:
		return true
	return is_loopback(String(u["host"]))


static func _bad(why: String) -> Dictionary:
	return {"url": "", "error": why}
