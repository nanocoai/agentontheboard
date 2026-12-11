class_name InviteLink
extends RefCounted
## Invite links. An office's invite page (https://<office>/join) opens the app with
## agentoffice://connect?office=<the office's address, URL-encoded>. The app reads that link from the system (a
## click on it: macOS hands it over as --uri="<link>", Windows starts the app as LinkScheme registered it), and
## either form from a pasted address or the clipboard. A link only fills in the office: the app asks "Connect to
## <office>?" first and connects when the person says so, because a link can come from anyone.

const SCHEME := "agentoffice"
const ACTION := "connect"          ## agentoffice://connect?office=...
const JOIN := "/join"              ## the office's invite page: https://<office>/join
const URI_ARG := "--uri="          ## how a link comes on the command line
const NOT_INVITE := "This is not an Agent Office invite link."
const TOO_LONG := "This invite link is too long."
const MAX_LINK := 4096             ## bytes: no invite page makes a longer agentoffice: link (parse refuses one)
const MAX_SHORT := 60              ## characters of an office's address inside a sentence (short): a longer one is cut


## {office, error} for `text`: office is the office's address (OfficeUrl.from_input's base URL) when `text` is an
## invite link; error says in plain words why a link that looks like an invite cannot be used. Both are "" when
## `text` is no invite link at all (an office's address, a word). Plain http stays for an office on this computer,
## as everywhere in the app; an address with a user name or password is no office address; parameters other than
## the office's are ignored. An agentoffice: link over MAX_LINK bytes (its --uri="…" included) is refused as too
## long: a second copy of the app hands a longer one over cut (cut), and the app never opens part of a link.
static func parse(text: String) -> Dictionary:
	var s := text.strip_edges()
	if s.begins_with(URI_ARG):
		s = s.substr(URI_ARG.length())
	s = s.strip_edges()
	if text.to_utf8_buffer().size() > MAX_LINK and s.lstrip("\"'").to_lower().begins_with(SCHEME + ":"):
		return _bad(TOO_LONG)
	s = _unquote(s)
	var lower := s.to_lower()
	if lower.begins_with(SCHEME + ":"):
		return _app_link(s.substr(SCHEME.length() + 1))
	if lower.begins_with("https://") or lower.begins_with("http://"):
		return _join_page(s)
	return _none()


## The link the app was started with, if any: a "--uri=<link>" argument (macOS adds one for a link it opens the
## app with; LinkScheme registers the same on Windows) or a bare agentoffice: argument. "" when there is none.
static func from_args(args: PackedStringArray, user_args: PackedStringArray) -> String:
	for list: PackedStringArray in [args, user_args]:
		for a in list:
			if is_link_arg(a):
				return a.strip_edges()
	return ""


## `link` as a second copy of the app sends it (InstanceLink): whole up to MAX_LINK + 4 bytes, or cut there at the
## end of a character. A link that was cut is still over MAX_LINK, so parse refuses it as too long.
static func cut(link: String) -> String:
	var b := link.to_utf8_buffer()
	var n := MAX_LINK + 4
	if b.size() <= n:
		return link
	while (b[n] & 0xC0) == 0x80:   # b[n] goes on with a character begun before it: cut before that character
		n -= 1
	return b.slice(0, n).get_string_from_utf8()


## True for a command-line argument that carries a link (see from_args).
static func is_link_arg(arg: String) -> bool:
	var a := arg.strip_edges()
	return a.begins_with(URI_ARG) or _unquote(a).to_lower().begins_with(SCHEME + ":")


## What the app's start does (main.gd) when no --server, --feed or --demo says: "ask" about the link it was opened
## with (`invite`, parse's answer; a bad link says why), "reopen" the last office (`last`: {url, name} or {}; also
## when the link names that office, which the start opens anyway), or "none" (the connect screen). `connect_screen`:
## --connect, the connect screen even when a last office is kept.
static func start_step(invite: Dictionary, last: Dictionary, connect_screen: bool) -> String:
	var office := String(invite.get("office", ""))
	if not String(invite.get("error", "")).is_empty():
		return "ask"
	var reopen := not last.is_empty() and not connect_screen
	if not office.is_empty():
		return "reopen" if reopen and office == String(last["url"]) else "ask"
	return "reopen" if reopen else "none"


## What a link that comes while the app runs does (main.gd). While a question about a link is open (`asked`: the
## office it asks about, "" when none), a link for another office waits until it is answered ("wait": main.gd asks
## about the last one that waited then), so a later link never swaps the office under the person's click; a link
## for the same office is that question ("same"). With no question open: "ask" on the connect screen when no office
## is open (a bad link says why there), and over an open office: "say" a bad link's reason, "here" for the office
## that is open (`open_url`; "" for an office from a file), "ask_over" for another ("Leave … and connect to …?"),
## "none" for text that is no invite link.
static func link_step(invite: Dictionary, asked: String, office_open: bool, open_url: String) -> String:
	if not asked.is_empty():
		return "same" if String(invite.get("office", "")) == asked else "wait"
	if not office_open:
		return "ask"
	if not String(invite.get("error", "")).is_empty():
		return "say"
	var office := String(invite.get("office", ""))
	if office.is_empty():
		return "none"
	return "here" if office == open_url else "ask_over"


## The office as the app shows it in "Connect to …?": the address without https:// (plain http stays visible).
static func display(office: String) -> String:
	return office.trim_prefix("https://")


## The office as the app's own sentences name it ("This version of Agent Office is too old for …"): display(), cut
## to MAX_SHORT characters with "…", so a long address leaves the rest of the sentence in sight. The office's name
## is its own text: it shows on a line of its own, never inside the app's words, where it could pass for them.
static func short(office: String) -> String:
	var s := display(office)
	return s if s.length() <= MAX_SHORT else s.left(MAX_SHORT - 1) + "…"


## agentoffice://connect?office=<office> for an office's address (the form an invite page links; tests).
static func app_link(office: String) -> String:
	return "%s://%s?office=%s" % [SCHEME, ACTION, office.uri_encode()]


# agentoffice:<rest>: only //connect, with exactly one office parameter
static func _app_link(rest: String) -> Dictionary:
	if not rest.begins_with("//"):
		return _bad(NOT_INVITE)
	rest = rest.substr(2)
	var cut := rest.find("#")
	if cut >= 0:
		rest = rest.left(cut)
	var q := rest.find("?")
	var target := rest if q < 0 else rest.left(q)
	if target.trim_suffix("/").to_lower() != ACTION:
		return _bad(NOT_INVITE)
	var offices: Array[String] = []
	if q >= 0:
		for pair in rest.substr(q + 1).split("&", false):
			var kv := pair.split("=", true, 1)
			if kv[0] == "office":
				offices.append(kv[1] if kv.size() > 1 else "")
	if offices.size() > 1:
		return _bad("This invite link names more than one office.")
	if offices.is_empty() or offices[0].is_empty():
		return _bad("This invite link has no office address.")
	var office: Variant = _percent_decode(offices[0])
	if office == null:
		return _bad("This invite link is damaged. Copy it again from the invite.")
	return _office(office)


# https://<office>/join (a trailing slash, a query and a fragment allowed): the office is the address before /join
static func _join_page(s: String) -> Dictionary:
	var parts := OfficeUrl.parse(s)
	if parts.is_empty() or not parts["scheme"] in ["http", "https"]:
		return _none()
	var path := String(parts["path"])
	while path.ends_with("/"):
		path = path.left(-1)
	if not path.to_lower().ends_with(JOIN):
		return _none()
	return _office(OfficeUrl.origin_of(parts) + path.left(-JOIN.length()))


static func _office(text: String) -> Dictionary:
	var u := OfficeUrl.from_input(text)
	if String(u["error"]).is_empty():
		return {"office": u["url"], "error": ""}
	if text.strip_edges().to_lower().begins_with("http://") and not OfficeUrl.parse(text.strip_edges()).is_empty():
		return _bad("This invite link uses plain http, which is only for an office on this computer.")
	return _bad("This invite link has no valid office address.")


# %XX in either case becomes the byte, + a space (a query's form); a lone % or anything past ASCII is refused (an
# office's address is ASCII: a name in another script comes as xn--)
static func _percent_decode(s: String) -> Variant:
	var src := s.to_utf8_buffer()
	var out := PackedByteArray()
	var i := 0
	while i < src.size():
		var c := src[i]
		if c == 0x25:   # %
			if i + 2 >= src.size():
				return null
			var hi := _hex(src[i + 1])
			var lo := _hex(src[i + 2])
			if hi < 0 or lo < 0:
				return null
			c = hi * 16 + lo
			i += 3
		else:
			if c == 0x2B:   # +
				c = 0x20
			i += 1
		if c >= 0x80:
			return null
		out.append(c)
	return out.get_string_from_ascii()


static func _hex(c: int) -> int:
	if c >= 0x30 and c <= 0x39:
		return c - 0x30
	if c >= 0x41 and c <= 0x46:
		return c - 0x41 + 10
	if c >= 0x61 and c <= 0x66:
		return c - 0x61 + 10
	return -1


static func _unquote(s: String) -> String:
	for q in ["\"", "'"]:
		if s.length() >= 2 and s.begins_with(q) and s.ends_with(q):
			return s.substr(1, s.length() - 2)
	return s


static func _none() -> Dictionary:
	return {"office": "", "error": ""}


static func _bad(why: String) -> Dictionary:
	return {"office": "", "error": why}
