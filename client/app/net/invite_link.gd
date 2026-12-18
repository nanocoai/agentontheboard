class_name InviteLink
extends RefCounted
## Invite links. An office's invite page (https://<office>/join) opens the app with
## agentoffice://connect?office=<the office's address, URL-encoded>. The app reads that link from the system (a
## click on it: macOS hands it over as --uri="<link>", Windows starts the app as LinkScheme registered it), and
## either form from a pasted address or the clipboard. A link only fills in the office: the app asks "Connect to
## <office>?" first and connects when the person says so, because a link can come from anyone.
## A hub (a service that hosts offices for people) has invites of its own: a page of the hub, where the person joins in
## the browser, and whose "Open in the app" is then an agentoffice: link to the office. The app knows such a page by its
## address (hub_page). It never takes it for an office: it shows the address, and opens it in the browser on a press.

const SCHEME := "agentoffice"
const ACTION := "connect"          ## agentoffice://connect?office=...
const JOIN := "/join"              ## the office's invite page: https://<office>/join
const PAGES := [JOIN, "/play", "/board", "/admin"]   ## the office's own pages (server/): typed() reads one as its office
## A hub's pages, by the path of their address: an invite, /i/<code>, and the page of an office there, /w/<name>.
const HUB_PAGE := "^/(i/[A-Za-z0-9_-]{1,64}|w/[a-z0-9-]{1,63})\\z"
const MAX_PAGE := 120              ## characters of a hub's page's address: a small phone's card shows all of them
const CLOSING := ".,;:!?)\"'"       ## a sentence's sign that a copy takes along at a link's end (_bare)
## A link in a longer text (inside), as far as its characters go. Ones that do not show count too, and the "…" that a
## chat puts for the rest of a link: parse then refuses a link that is not whole.
const LINK := "(?i)(https?://(\\[[0-9a-f:.]+\\])?|agentoffice:)[a-z0-9._~:/?#@$&+=%\\-" \
		+ "\\x{2026}\\x{AD}\\x{61C}\\x{200B}-\\x{200F}\\x{202A}-\\x{202E}\\x{2060}-\\x{206F}\\x{FEFF}]+"
const URI_ARG := "--uri="          ## how a link comes on the command line
const NOT_INVITE := "This is not an Agent Office invite link."
const TOO_LONG := "This invite link is too long."
const TWO_LINKS := "There is more than one link on your clipboard. Copy only the one you want, then tap Paste invite" \
		+ " link."
const MAX_LINK := 4096             ## bytes: no invite page makes a longer agentoffice: link (parse refuses one)
const MAX_SHORT := 60              ## characters of an office's address inside a sentence (short): a longer one is cut


## {office, page, error} for `text`: office is the office's address (OfficeUrl.from_input's base URL) when `text` is an
## invite link; page is the address to open in the browser when it is a hub's page (hub_page); error says in plain
## words why a link that looks like an invite cannot be used. All are "" when `text` is no invite link at all (an
## office's address, a word). Plain http stays for an office on this computer, as everywhere in the app; an address
## with a user name or password is no office address; parameters other than the office's are ignored. What a copy takes
## along around the link does not count (_bare). An agentoffice: link over MAX_LINK bytes (its --uri="…" included) is
## refused as too long: a second copy of the app hands a longer one over cut (cut), and the app never opens part of a
## link.
static func parse(text: String) -> Dictionary:
	var s := _trim(text)
	if s.begins_with(URI_ARG):
		s = _trim(s.substr(URI_ARG.length()))
	if text.to_utf8_buffer().size() > MAX_LINK and s.lstrip("\"'").to_lower().begins_with(SCHEME + ":"):
		return _bad(TOO_LONG)
	s = _bare(s)
	var lower := s.to_lower()
	if lower.begins_with(SCHEME + ":"):
		return _app_link(s.substr(SCHEME.length() + 1))
	if lower.begins_with("https://") or lower.begins_with("http://"):
		return _web_link(s)
	return _none()


## {office, page, error} for what a person typed or pasted as an address: an invite link (parse), here also without its
## https://, or an office's address. One of the office's own pages (PAGES) stands for the office: only the end of the
## path goes (_before), so the app asks the server that the person named and no other.
static func typed(text: String) -> Dictionary:
	var inv := parse(text)
	if inv != _none():
		return inv
	var u := OfficeUrl.from_input(_bare(text))
	if not String(u["error"]).is_empty():
		return _bad(u["error"])
	var url := String(u["url"])
	var page := hub_page(url)
	if not page.is_empty():
		return _page(page)
	var office := _before(url, PAGES)
	return {"office": url if office.is_empty() else office, "page": "", "error": ""}


## {office, page, error} for a `text` that may be longer than its link, such as a whole chat message (on a phone, Copy
## takes all of it): the one link in it that parse takes. Other links do not count, and the same one twice is one; with
## two that lead to different places the error asks for one of them (TWO_LINKS). With none in it: parse's answer for the
## whole text.
static func inside(text: String) -> Dictionary:
	var found := _none()
	for m in RegEx.create_from_string(LINK).search_all(text):
		var inv := parse(m.get_string())
		if target(inv).is_empty() or inv == found:
			continue
		if found != _none():
			return _bad(TWO_LINKS)
		found = inv
	return parse(text) if found == _none() else found


## What an invite link (parse's answer) is about: its office, or its page at a hub; "" for a bad link or none.
static func target(invite: Dictionary) -> String:
	var office := String(invite.get("office", ""))
	return office if not office.is_empty() else String(invite.get("page", ""))


## The address of the hub's page that `url` names (HUB_PAGE), or "" when it names none. It is put together again from
## its parts, so the address that the app shows is the one that the browser opens: https (plain http only on this
## computer), the host's own letters (no user name, no hidden or right-to-left letter, no other script), a port that is
## not the usual one, and the path; no query and no fragment, and at most MAX_PAGE characters. Nobody is asked whether
## there is a hub: an office that lives at exactly such an address opens by its /join link.
static func hub_page(url: String) -> String:
	var host := OfficeUrl.host_shown(url)
	if host.is_empty():
		return ""
	var parts := OfficeUrl.parse(url)
	if parts["scheme"] == "http" and not OfficeUrl.is_loopback(parts["host"]):
		return ""
	var path := String(parts["path"]).rstrip("/")
	var page := "%s://%s%s" % [parts["scheme"], host, path]
	return page if page.length() <= MAX_PAGE and RegEx.create_from_string(HUB_PAGE).search(path) != null else ""


## Whether a hub's page (hub_page) is an invite, where a person joins; the other kind is the page of an office there.
static func is_invite(page: String) -> bool:
	return page.contains("/i/")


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
## --connect, the connect screen even when a last office is kept. `demo`: the app opens a world's demo at a start
## with no world (--start-demo, the school app's classroom): "demo" in place of "none", unless --connect.
static func start_step(invite: Dictionary, last: Dictionary, connect_screen: bool, demo := false) -> String:
	var about := target(invite)
	if not String(invite.get("error", "")).is_empty():
		return "ask"
	var reopen := not last.is_empty() and not connect_screen
	if not about.is_empty():
		return "reopen" if reopen and about == String(last["url"]) else "ask"
	if reopen:
		return "reopen"
	return "demo" if demo and not connect_screen else "none"


## What a link that comes while the app runs does (main.gd). While a question about a link is open (`asked`: the
## office or the hub's page it asks about, "" when none), a link for another one waits until it is answered ("wait":
## main.gd asks about the last one that waited then), so a later link never swaps the office under the person's click;
## a link for the same one is that question ("same"). A question about a hub's page sends the person to the browser for
## an office's link: such a link answers it ("done"), also when they went there without its button. With no question
## open: "ask" on the connect screen when no office is open (a bad link says why there), and over an open office: "say"
## a bad link's reason, "here" for the office that is open (`open_url`; "" for an office from a file), "ask_over" for
## another ("Leave … and connect to …?") and for a hub's page, "none" for text that is no invite link.
static func link_step(invite: Dictionary, asked: String, office_open: bool, open_url: String) -> String:
	var about := target(invite)
	if not asked.is_empty():
		if about == asked:
			return "same"
		return "done" if not hub_page(asked).is_empty() and not String(invite.get("office", "")).is_empty() else "wait"
	if not office_open:
		return "ask"
	if not String(invite.get("error", "")).is_empty():
		return "say"
	if about.is_empty():
		return "none"
	return "here" if about == open_url else "ask_over"


## The office as the app shows it in "Connect to …?": the address without https:// (plain http stays visible).
static func display(office: String) -> String:
	return office.trim_prefix("https://")


## The office as the app's own sentences name it ("This version of Agent Office is too old for …"): display(), cut
## to MAX_SHORT characters with "…", so a long address leaves the rest of the sentence in sight. The office's name
## is its own text: it shows on a line of its own, never inside the app's words, where it could pass for them.
static func short(office: String) -> String:
	var s := display(office)
	return s if s.length() <= MAX_SHORT else s.left(MAX_SHORT - 1) + "…"


## agentoffice://connect?office=<office> for an office's address (the form an invite page links; tests), or for a hub's
## page (the app's own way to ask about one again).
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
	var inv := _office(office)
	var page := hub_page(inv["office"])   # a hub links its offices; someone else may have put its invite in the app's link
	return inv if page.is_empty() else _page(page)


# A hub's page, or https://<office>/join: the office is the address before /join
static func _web_link(s: String) -> Dictionary:
	var page := hub_page(s)
	if not page.is_empty():
		return _page(page)
	var office := _before(s, [JOIN])
	return _none() if office.is_empty() else _office(office)


# The address before one of `pages` at the end of `url`'s path (a trailing slash, a query and a fragment allowed), or ""
# when the path ends in none. The scheme, the host and the port stay: it is an address of the same server.
static func _before(url: String, pages: Array) -> String:
	var parts := OfficeUrl.parse(url)
	if parts.is_empty() or not parts["scheme"] in ["http", "https"]:
		return ""
	var path := String(parts["path"]).rstrip("/")
	for page: String in pages:
		if path.to_lower().ends_with(page):
			return OfficeUrl.origin_of(parts) + path.left(-page.length())
	return ""


static func _office(text: String) -> Dictionary:
	var u := OfficeUrl.from_input(text)
	if String(u["error"]).is_empty():
		return {"office": u["url"], "page": "", "error": ""}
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


# A link without what a copy takes along: what does not show around it (_trim), quotes, one sign at its end (CLOSING)
static func _bare(text: String) -> String:
	var s := _unquote(_trim(text))
	if not s.is_empty() and CLOSING.contains(s.right(1)):
		s = _unquote(_trim(s.left(-1)))
	return s


# `text` without the spaces and hidden characters at its two ends: a right-to-left chat puts direction marks around a
# link. One inside an address stays, and the address is refused.
static func _trim(text: String) -> String:
	var a := 0
	var b := text.length()
	while a < b and _is_blank(text.unicode_at(a)):
		a += 1
	while b > a and _is_blank(text.unicode_at(b - 1)):
		b -= 1
	return text.substr(a, b - a)


static func _is_blank(c: int) -> bool:
	return c == 0x20 or c in OfficeUrl.SPACES or OfficeUrl.hidden_char(c)


static func _unquote(s: String) -> String:
	for q in ["\"", "'"]:
		if s.length() >= 2 and s.begins_with(q) and s.ends_with(q):
			return s.substr(1, s.length() - 2)
	return s


static func _none() -> Dictionary:
	return {"office": "", "page": "", "error": ""}


static func _page(page: String) -> Dictionary:
	return {"office": "", "page": page, "error": ""}


static func _bad(why: String) -> Dictionary:
	return {"office": "", "page": "", "error": why}
