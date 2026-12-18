extends SceneTree
## Checks invite links without a window or a server: the links the app reads (InviteLink: the agentoffice: link an
## invite page opens, the invite page's own address, the forms the system hands over), a hub's pages, which open in the
## browser, and the addresses that must not pass for one (InviteLink.hub_page), what a copy takes along around a link,
## the one link in a longer text (InviteLink.inside), what a person types (InviteLink.typed), the bad links it refuses, the
## link among the command-line arguments, links too long for an invite and how a second copy cuts one (InviteLink.cut),
## the app's start with a link (InviteLink.start_step), a link while it runs (InviteLink.link_step), and the Windows
## registration's command and .reg file (LinkScheme).
## After an import:
##   Godot --headless --path client --script res://tests/test_invite_link.gd

const NONE := {"office": "", "page": "", "error": ""}   ## InviteLink.parse's answer for text that is no invite link

var checks := 0
var failed := 0


func _initialize() -> void:
	create_timer(60.0).timeout.connect(func() -> void:
		printerr("invite_link: timed out")
		quit(1))
	_run()


func _run() -> void:
	await process_frame
	_good()
	_hub()
	_not_hub()
	_copied()
	_inside()
	_typed()
	_not_invites()
	_bad()
	_args()
	_long()
	_start()
	_windows()
	print("test_invite_link: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])


func _office(text: String, want: String) -> void:
	var r := InviteLink.parse(text)
	_eq(r, {"office": want, "page": "", "error": ""}, "office of %s" % text)


func _page(text: String, want: String) -> void:
	_eq(InviteLink.parse(text), {"office": "", "page": want, "error": ""}, "page of %s" % text)


func _error(text: String, want: String) -> void:
	var r := InviteLink.parse(text)
	_eq(r, {"office": "", "page": "", "error": want}, "refused %s" % text)


# --- links the app takes ----------------------------------------------------------------------------------------

func _good() -> void:
	var enc := "https%3A%2F%2Foffice.example.com"
	_office("agentoffice://connect?office=" + enc, "https://office.example.com")
	# the scheme and the host in any case, a slash after the host, lowercase hex, no encoding at all
	_office("AgentOffice://CONNECT?office=" + enc, "https://office.example.com")
	_office("agentoffice://connect/?office=" + enc, "https://office.example.com")
	_office("agentoffice://connect?office=https%3a%2f%2foffice.example.com", "https://office.example.com")
	_office("agentoffice://connect?office=https://office.example.com", "https://office.example.com")
	# the office's address as an address: a path, a port, its default port, a trailing slash, the discovery path
	_office("agentoffice://connect?office=https%3A%2F%2Fexample.com%2Foffice%2F", "https://example.com/office")
	_office("agentoffice://connect?office=https%3A%2F%2FOffice.Example.com%3A8443", "https://office.example.com:8443")
	_office("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%3A443", "https://office.example.com")
	_office("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%2F.well-known%2Fagent-office",
		"https://office.example.com")
	_office("agentoffice://connect?office=office.example.com", "https://office.example.com")
	# plain http for an office on this computer
	_office("agentoffice://connect?office=http%3A%2F%2F127.0.0.1%3A8480", "http://127.0.0.1:8480")
	_office("agentoffice://connect?office=http%3A%2F%2Flocalhost%3A8480", "http://localhost:8480")
	_office("agentoffice://connect?office=http%3A%2F%2F%5B%3A%3A1%5D%3A8480", "http://[::1]:8480")
	# other parameters and a fragment are ignored
	_office("agentoffice://connect?invite=abc&office=" + enc + "&utm_source=mail#top", "https://office.example.com")
	_office("agentoffice://connect?office=" + enc + "&office_name=Acme", "https://office.example.com")
	# as the system hands it over: macOS --uri="<link>", Windows --uri=<link>, quoted, with spaces around
	_office("--uri=\"agentoffice://connect?office=" + enc + "\"", "https://office.example.com")
	_office("--uri=agentoffice://connect?office=" + enc, "https://office.example.com")
	_office("  \"agentoffice://connect?office=" + enc + "\"  ", "https://office.example.com")
	_office("'agentoffice://connect?office=" + enc + "'", "https://office.example.com")
	# the invite page's own address (pasted): the office is the address before /join
	_office("https://office.example.com/join", "https://office.example.com")
	_office("https://office.example.com/join/", "https://office.example.com")
	_office("https://Office.Example.com/join?invite=abc#welcome", "https://office.example.com")
	_office("https://office.example.com/JOIN", "https://office.example.com")
	_office("https://example.com/office/join", "https://example.com/office")
	_office("https://office.example.com:8443/join", "https://office.example.com:8443")
	_office("http://127.0.0.1:8480/join", "http://127.0.0.1:8480")
	_office("http://localhost:8480/join?x=1", "http://localhost:8480")
	_office("--uri=https://office.example.com/join", "https://office.example.com")
	# the link an invite page makes, read back
	_office(InviteLink.app_link("https://example.com/office"), "https://example.com/office")
	_eq(InviteLink.app_link("https://office.example.com"), "agentoffice://connect?office=" + enc, "the app link's form")
	_eq(InviteLink.display("https://office.example.com"), "office.example.com", "shown without https://")
	_eq(InviteLink.display("https://example.com/office"), "example.com/office", "shown with its path")
	_eq(InviteLink.display("http://127.0.0.1:8480"), "http://127.0.0.1:8480", "plain http shown as it is")


# --- a hub's pages: an invite, and the page of an office there ------------------------------------------------------

func _hub() -> void:
	var invite := "https://hub.example.com/i/AbCd-1234_5678xy"
	_page(invite, invite)
	_page("https://hub.example.com/w/north-club-2", "https://hub.example.com/w/north-club-2")
	# a slash at the end, a query, a fragment: dropped; the host in any case; the code keeps its own
	_page(invite + "/", invite)
	_page(invite + "?next=https://evil.example.com#top", invite)
	_page("HTTPS://Hub.Example.COM/i/AbCd-1234_5678xy", invite)
	# a port shows, but for the usual one
	_page("https://hub.example.com:8443/i/abc", "https://hub.example.com:8443/i/abc")
	_page("https://hub.example.com:443/i/abc", "https://hub.example.com/i/abc")
	# a name in another script comes as xn--, as the browser shows it too
	_page("https://xn--hb-lka.example.com/i/abc", "https://xn--hb-lka.example.com/i/abc")
	# plain http for a hub on this computer
	_page("http://localhost:8788/i/abc", "http://localhost:8788/i/abc")
	_page("http://127.0.0.1:8788/w/acme", "http://127.0.0.1:8788/w/acme")
	# as the system hands a link over, quoted, with spaces around
	_page("--uri=\"%s\"" % invite, invite)
	_page("  '%s'\n" % invite, invite)
	# in the app's own link, with and without its https://
	_page(InviteLink.app_link(invite), invite)
	_page("--uri=\"%s\"" % InviteLink.app_link("https://hub.example.com/w/acme"), "https://hub.example.com/w/acme")
	_page("agentoffice://connect?office=hub.example.com%2Fi%2Fabc", "https://hub.example.com/i/abc")
	_eq([InviteLink.is_invite(invite), InviteLink.is_invite("https://hub.example.com/w/acme"),
		InviteLink.is_invite("https://hub.example.com/w/i")], [true, false, false], "which of them is an invite")
	# an office whose own address looks like one: its /join link still names the office
	_office("https://example.com/w/acme/join", "https://example.com/w/acme")
	# the longest code, and the longest address that the card shows whole
	_page("https://hub.example.com/i/" + "a".repeat(64), "https://hub.example.com/i/" + "a".repeat(64))
	var host := "a".repeat(InviteLink.MAX_PAGE - "https:///i/abc".length())
	_page("https://%s/i/abc" % host, "https://%s/i/abc" % host)
	_eq(InviteLink.parse("https://%sa/i/abc" % host), NONE, "one character more: no hub's page")


## Addresses that look like a hub's page but could lead a person somewhere else than they read, or are another page.
func _not_hub() -> void:
	for text: String in [
			# a user name hides the real host; a backslash, which a browser reads as a slash, too
			"https://hub.example.com@evil.example.com/i/abc", "https://user:pw@hub.example.com/i/abc",
			"https://evil.example.com\\@hub.example.com/i/abc", "https://evil.example.com\\.hub.example.com/i/abc",
			# other schemes, and plain http to another computer
			"javascript:alert(1)//hub.example.com/i/abc", "file:///i/abc", "ftp://hub.example.com/i/abc",
			"intent://hub.example.com/i/abc", "wss://hub.example.com/i/abc", "http://hub.example.com/i/abc",
			"http://localhost.evil.example.com/i/abc",
			# letters that turn the text around, that do not show, or of another script (a Cyrillic a; Hebrew)
			"https://hub.example.com/i/ab\u202ec", "https://hub.example.com/i/\u2066abc", "https://hub.example.com/i/ab\u200bc",
			"https://\u202ehub.example.com/i/abc", "https://hub.ex\u0430mple.com/i/abc", "https://\u05d0\u05d1.example.com/i/abc",
			"https://[\u202e::1]/i/abc",
			# escapes and more path
			"https://hub.example.com/i/%2e%2e%2fadmin", "https://hub.example.com/i/abc%0A", "https://hub.example.com/i/abc\nx",
			"https://hub.example.com/i/abc/more", "https://hub.example.com/i/", "https://hub.example.com/i", "https://hub.example.com//i/abc",
			"https://hub.example.com/x/i/abc", "https://hub.example.com/I/abc", "https://hub.example.com/i/" + "a".repeat(65),
			"https://hub.example.com/w/", "https://hub.example.com/w/Acme", "https://hub.example.com/w/acme/settings",
			"https://hub.example.com/w/" + "a".repeat(64),
			# a port that is none
			"https://hub.example.com:99999/i/abc", "https://hub.example.com:80x/i/abc", "https://hub.example.com:1:2/i/abc"]:
		_eq([InviteLink.parse(text), InviteLink.hub_page(text)], [NONE, ""], "no hub's page: %s" % text.c_escape())
	_eq(InviteLink.hub_page(""), "", "no text: no page")
	_eq(InviteLink.hub_page("https://hub.example.com/i/abc\u202e"), "", "no such letter at the end of an address either")


# --- what a copy takes along ------------------------------------------------------------------------------------------

func _copied() -> void:
	var invite := "https://hub.example.com/i/AbCd-1234_5678xy"
	var join := "https://office.example.com/join"
	var link := InviteLink.app_link("https://office.example.com")
	for l: String in [invite, join, link]:
		var alone := InviteLink.parse(l)
		_eq(InviteLink.target(alone).is_empty(), false, "a link: %s" % l)
		# the sign that ends its sentence, in and after quotes
		for text: String in [l + ".", l + ",", l + ";", l + ":", l + "!", l + "?", l + ")", l + "\"", l + "'",
				"\"%s.\"" % l, "\"%s\"." % l, " %s. \n" % l]:
			_eq(InviteLink.parse(text), alone, "with what stands around it: %s" % text.c_escape())
		# the marks that a right-to-left chat puts around a link, and other letters that do not show
		for around: Array in [["\u200f", "\u200f"], ["\u200e", "\u200e"], ["\u202a", "\u202c"], ["\u202b", "\u202c"],
				["\u2066", "\u2069"], ["\u2068", "\u2069"], ["\u061c", ""], ["\ufeff", "\u200b"], ["\u00a0\u200f ", " \u2069\u200e"]]:
			var text: String = around[0] + l + around[1]
			_eq(InviteLink.parse(text), alone, "with marks around it: %s" % text.c_escape())
		_eq(InviteLink.parse("\u2068%s\u2069.\u200f" % l), alone, "marks and the sign: %s" % l)
	# one sign only: more than one may stand for the rest of a link that a chat shortened
	for text: String in [invite + "..", invite + "...", join + "..."]:
		_eq(InviteLink.parse(text), NONE, "more than one sign: no link (%s)" % text)
	_eq(InviteLink.parse("."), NONE, "a sign alone")


# --- the one link in a longer text --------------------------------------------------------------------------------------

func _inside() -> void:
	var invite := "https://hub.example.com/i/AbCd-1234_5678xy"
	var page := InviteLink.parse(invite)
	var world := "https://hub.example.com/w/north-club"
	var join := "https://office.example.com/join"
	var office := {"office": "https://office.example.com", "page": "", "error": ""}
	# a whole chat message: other signs around the link, Hebrew with direction marks, Japanese without spaces, the link
	# twice, and the link alone
	for text: String in ["Join us: %s", "%s see you there", "Hi!\nCome to my world:\n%s\n\nSee you", "Come in (%s).",
			"Here: <%s>", "<%s|Join>", "[Join](%s)", "[%s](%s)", "**%s**", "Is it %s?", "It is \"%s\".", "Join:%s, then press Open",
			"\u05d1\u05d5\u05d0\u05d5: \u2068%s\u2069 \u05d4\u05d9\u05d5\u05dd", "\u05d1\u05d5\u05d0\u05d5\n\u200f%s\u200f", "\u53c2\u52a0\uff1a%s\u3092\u3069\u3046\u305e",
			"%s\n%s", "%s twice, %s", "%s", "%s."]:
		for l: Array in [[invite, page], [world, InviteLink.parse(world)], [join, office],
				[InviteLink.app_link(office["office"]), office]]:
			var t := text.replace("%s", l[0])
			_eq(InviteLink.inside(t), l[1], "in a message: %s" % t.c_escape())
	# the office's two links are the same invite
	_eq(InviteLink.inside("%s or %s" % [join, InviteLink.app_link(office["office"])]), office,
		"an office's page and the app's link to it: one invite")
	# other links do not count
	_eq(InviteLink.inside("1. Get the app: https://example.com/download 2. Open %s 3. Help: https://example.com/help." % invite),
		page, "other links around it")
	# two that lead to different places: the person says which one
	var two := {"office": "", "page": "", "error": InviteLink.TWO_LINKS}
	for other: String in ["https://hub.example.com/i/another", world, join, "https://other.example.com/i/AbCd-1234_5678xy"]:
		_eq(InviteLink.inside("%s or %s" % [invite, other]), two, "two links: %s and %s" % [invite, other])
	_eq(InviteLink.inside("%s,https://hub.example.com/i/another" % invite), two, "two with only a comma between them")
	# none, or not a whole one: one that the chat shortened, one with a letter in it that does not show, more path, a link
	# in another link, a user name in front of the host, plain http to another computer, an office's address, words
	for text: String in ["Join: https://hub.example.com/i/AbCd\u2026", "Join: https://hub.example.com/i/AbCd... now",
			"Join: https://hub.example.com/i/Ab\u200bCd now", "Join: https://hub.example.com/i/AbCd/more",
			"See https://example.com/?next=https://hub.example.com/i/AbCd", "See https://example.com/https://hub.example.com/i/AbCd",
			"Join: https://hub.example.com@evil.example.com/i/AbCd", "Join: https://evil.example.com\\@hub.example.com/i/AbCd",
			"Join: http://office.example.com/join", "Our office: https://office.example.com", "hub.example.com/i/AbCd",
			"see you there", ""]:
		_eq(InviteLink.inside(text), NONE, "no link in: %s" % text.c_escape())
	# a bad one alone: why
	for text: String in [" http://office.example.com/join ", "agentoffice://evil", "agentoffice://connect"]:
		_eq(InviteLink.inside(text), InviteLink.parse(text), "alone: %s" % text)


# --- what a person types or pastes in the address box -----------------------------------------------------------------

func _typed() -> void:
	var at := func(text: String) -> Variant: return InviteLink.typed(text)["office"]
	var office := "https://office.example.com"
	# an office's address, as OfficeUrl reads it
	for text: String in ["office.example.com", "  https://office.example.com/ ", "https://office.example.com?x=1"]:
		_eq(InviteLink.typed(text), {"office": office, "page": "", "error": ""}, "typed: %s" % text)
	# one of its own pages: the office, at the same scheme, host and port
	for text: String in ["office.example.com/join", "office.example.com/play", "https://office.example.com/play/",
			"https://office.example.com/play?tv=1#x", "https://Office.Example.com/PLAY", "https://office.example.com/board",
			"https://office.example.com/admin"]:
		_eq(at.call(text), office, "typed, the office's own page: %s" % text)
	_eq(at.call("https://office.example.com:8443/board"), "https://office.example.com:8443", "typed: the port stays")
	_eq(at.call("http://127.0.0.1:8480/play"), "http://127.0.0.1:8480", "typed: plain http on this computer stays")
	_eq(at.call("https://example.com/office/admin"), "https://example.com/office", "typed: an office under a path")
	# nothing else is cut
	for text: String in ["https://office.example.com/playground", "https://office.example.com/play/x", "https://office.example.com/board/t/abc",
			"https://office.example.com/my-board", "https://play", "https://office.example.com/administrator"]:
		_eq(at.call(text), text, "typed: stays as it is: %s" % text)
	# what a copy takes along
	for text: String in ["office.example.com.", "https://office.example.com/play, ", "\u200foffice.example.com\u200f",
			"\"office.example.com\""]:
		_eq(InviteLink.typed(text), {"office": office, "page": "", "error": ""}, "typed, as copied: %s" % text.c_escape())
	# invite links, as parse reads them, and a hub's page also without its https://
	var invite := "https://hub.example.com/i/AbCd-1234_5678xy"
	for text: String in [invite, "hub.example.com/i/AbCd-1234_5678xy", " Hub.example.com/i/AbCd-1234_5678xy/ ",
			InviteLink.app_link(invite), invite + ".", "hub.example.com/i/AbCd-1234_5678xy.", "\u2068%s\u2069" % invite]:
		_eq(InviteLink.typed(text), {"office": "", "page": invite, "error": ""}, "typed, a hub's invite: %s" % text)
	_eq(at.call(InviteLink.app_link(office)), office, "typed: the app's own link")
	_eq(InviteLink.typed("agentoffice://evil")["error"], InviteLink.NOT_INVITE, "typed: a bad link says why")
	# what is no address says why, as before
	_eq(InviteLink.typed("")["error"], "Type your office's address.", "typed: nothing")
	var first := " If someone sent you an invite link, open it in your browser first."
	_eq(InviteLink.typed("Join us: https://hub.example.com/i/abc")["error"], "An office address has no spaces." + first, "typed: a whole message")
	_eq(InviteLink.typed("ws://office.example.com")["error"], "An office address starts with https://." + first, "typed: another scheme")
	for text: String in ["http://office.example.com/play", "http://hub.example.com/i/abc"]:
		_eq(InviteLink.typed(text), {"office": "", "page": "", "error": "Use an https address. Plain http is only for an office on this computer."},
			"typed: plain http to another computer: %s" % text)
	for text: String in ["https://hub.example.com@evil.example.com/i/abc", "https://evil.example.com\\@hub.example.com/i/abc"]:
		_eq(InviteLink.typed(text), {"office": "", "page": "", "error": "That is not a web address." + first}, "typed, a user name: %s" % text)
	_eq(InviteLink.typed("https://hub.example.com/i/ab\u202ec")["error"].begins_with("This address has a hidden character in it."), true,
		"typed: a letter that turns the text around")


# --- text that is no invite link: the connect screen reads it as an address -------------------------------------

func _not_invites() -> void:
	for text: String in ["", "   ", "office.example.com", "https://office.example.com", "https://office.example.com/",
			"https://office.example.com/rejoin", "https://office.example.com/join-us", "https://office.example.com/join/x",
			"https://office.example.com?go=/join", "ftp://office.example.com/join", "wss://office.example.com/join",
			"mailto:someone@example.com", "javascript:alert(1)", "hello", "agentofficeconnect", "https://user:pw@office.example.com/join",
			"https://office.example.com/play", "https://office.example.com/board", "https://office.example.com/admin"]:
		_eq(InviteLink.parse(text), NONE, "no invite link: %s" % text)


# --- invite links the app refuses ---------------------------------------------------------------------------------

func _bad() -> void:
	var not_invite := InviteLink.NOT_INVITE
	var no_office := "This invite link has no office address."
	var bad_office := "This invite link has no valid office address."
	var http := "This invite link uses plain http, which is only for an office on this computer."
	var damaged := "This invite link is damaged. Copy it again from the invite."
	var enc := "https%3A%2F%2Foffice.example.com"
	# wrong forms of the app's own scheme
	_error("agentoffice://evil?office=" + enc, not_invite)
	_error("agentoffice://connect.evil.com?office=" + enc, not_invite)
	_error("agentoffice://?office=" + enc, not_invite)
	_error("agentoffice:connect?office=" + enc, not_invite)
	_error("agentoffice:/connect?office=" + enc, not_invite)
	_error("agentoffice://connect/more?office=" + enc, not_invite)
	_error("--uri=\"agentoffice://open?office=" + enc + "\"", not_invite)
	# no office, or more than one
	_error("agentoffice://connect", no_office)
	_error("agentoffice://connect?", no_office)
	_error("agentoffice://connect?office=", no_office)
	_error("agentoffice://connect?office", no_office)
	_error("agentoffice://connect?Office=" + enc, no_office)
	_error("agentoffice://connect?office=https%3A%2F%2Fa.example.com&office=https%3A%2F%2Fb.example.com",
		"This invite link names more than one office.")
	# plain http on another computer: refused, from the link and from the invite page's address
	_error("agentoffice://connect?office=http%3A%2F%2Foffice.example.com", http)
	_error("agentoffice://connect?office=http%3A%2F%2F192.168.1.20%3A8480", http)
	_error("agentoffice://connect?office=http%3A%2F%2F127.0.0.1.evil.com", http)
	_error("http://office.example.com/join", http)
	_error("http://10.0.0.5:8480/join", http)
	# wrong host forms: a user name (it would hide the real host), an empty host, letters a host has not, a bad port
	_error("agentoffice://connect?office=https%3A%2F%2Fuser%40evil.example.com", bad_office)
	_error("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%40evil.example.com", bad_office)
	_error("agentoffice://connect?office=https%3A%2F%2Fevil.example.com%5C%40office.example.com", bad_office)
	_error("agentoffice://connect?office=https%3A%2F%2F", bad_office)
	_error("agentoffice://connect?office=https%3A%2F%2Foffice_example.com", bad_office)
	_error("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%3A99999", bad_office)
	_error("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%3Ahttp", bad_office)
	_error("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%20x", bad_office)
	_error("agentoffice://connect?office=https://office+example.com", bad_office)
	_error("agentoffice://connect?office=office.example.com%0Aevil", bad_office)
	# other schemes for the office
	_error("agentoffice://connect?office=ftp%3A%2F%2Foffice.example.com", bad_office)
	_error("agentoffice://connect?office=wss%3A%2F%2Foffice.example.com", bad_office)
	_error("agentoffice://connect?office=file%3A%2F%2F%2Fetc%2Fpasswd", bad_office)
	_error("agentoffice://connect?office=javascript%3Aalert(1)", bad_office)
	# damaged encoding, and anything past ASCII (a name in another script comes as xn--)
	_error("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%2", damaged)
	_error("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%", damaged)
	_error("agentoffice://connect?office=%ZZoffice.example.com", damaged)
	_error("agentoffice://connect?office=https%3A%2F%2F%C3%A9xample.com", damaged)
	_office("agentoffice://connect?office=https%3A%2F%2Fxn--xample-9ua.com", "https://xn--xample-9ua.com")


# --- the link among the command-line arguments ----------------------------------------------------------------------

func _args() -> void:
	var link := "agentoffice://connect?office=https%3A%2F%2Foffice.example.com"
	var mac := "--uri=\"%s\"" % link
	_eq(InviteLink.from_args(PackedStringArray([mac]), PackedStringArray()), mac, "macOS: the link as an engine argument")
	_eq(InviteLink.from_args(PackedStringArray(), PackedStringArray(["--uri=" + link])), "--uri=" + link,
		"Windows: the link after --")
	_eq(InviteLink.from_args(PackedStringArray(["--path", "client"]), PackedStringArray([link])), link, "a bare link")
	_eq(InviteLink.from_args(PackedStringArray(["--headless"]), PackedStringArray(["--demo", "--server=x"])), "",
		"no link")
	_eq(InviteLink.is_link_arg("--uri=\"" + link + "\""), true, "--uri= is a link argument")
	_eq(InviteLink.is_link_arg("\"" + link + "\""), true, "a quoted link is one")
	_eq(InviteLink.is_link_arg("--server=https://office.example.com"), false, "--server= is not one")
	_eq(InviteLink.is_link_arg("--demo"), false, "--demo is not one")


# --- links too long for an invite ----------------------------------------------------------------------------------

func _long() -> void:
	var too_long := {"office": "", "page": "", "error": InviteLink.TOO_LONG}
	var pad := "agentoffice://connect?office=https%3A%2F%2Foffice.example.com&x="
	var at_most := pad + "a".repeat(InviteLink.MAX_LINK - pad.length())
	_eq(at_most.to_utf8_buffer().size(), InviteLink.MAX_LINK, "a link of MAX_LINK bytes")
	_eq(InviteLink.parse(at_most), {"office": "https://office.example.com", "page": "", "error": ""}, "is taken")
	_eq(InviteLink.parse(at_most + "a"), too_long, "one byte more: too long")
	_eq(InviteLink.parse("--uri=\"%s\"" % at_most), too_long, "measured as the app gets it, with --uri=\"…\"")
	_eq(InviteLink.parse("--uri=\"" + at_most), too_long, "a cut one with no closing quote: too long, not no link")
	_eq(InviteLink.parse("'" + at_most), too_long, "a cut quoted one: the same")
	_eq(InviteLink.parse("hello ".repeat(1000)), NONE, "long text that is no link: no invite link")
	_eq(InviteLink.parse("https://office.example.com/" + "a".repeat(5000)), NONE,
		"a long address that is no invite page: no invite link")
	# a second copy cuts a longer link to MAX_LINK + 4 bytes at the end of a character: still too long
	_eq(InviteLink.cut(at_most), at_most, "a link the app takes goes whole")
	var cut := InviteLink.cut(pad + "a".repeat(10000))
	_eq(cut.to_utf8_buffer().size(), InviteLink.MAX_LINK + 4, "a longer one is cut to MAX_LINK + 4 bytes")
	_eq((pad + "a".repeat(10000)).begins_with(cut), true, "from its start")
	_eq(InviteLink.parse(cut), too_long, "and the app refuses the cut one as too long")
	var cjk := pad + String.chr(0x65E5).repeat(3000)   # 3 bytes each: the cut falls inside one
	cut = InviteLink.cut(cjk)
	_eq([cjk.begins_with(cut), cut.to_utf8_buffer().size()], [true, InviteLink.MAX_LINK + 3],
		"wide characters: cut before the one the limit falls in")
	var emoji := pad + "b" + String.chr(0x1F600).repeat(2000)   # 4 bytes each: the limit falls on its last byte
	cut = InviteLink.cut(emoji)
	_eq([emoji.begins_with(cut), cut.to_utf8_buffer().size()], [true, InviteLink.MAX_LINK + 1],
		"4-byte characters: the same, and still over MAX_LINK")
	_eq(InviteLink.parse(cut), too_long, "so the app refuses it too")
	var mac := "--uri=\"%s\"" % (pad + "a".repeat(10000))
	_eq(InviteLink.parse(InviteLink.cut(mac)), too_long, "a macOS link argument, cut: too long")


# --- the app's start with a link (main.gd) ------------------------------------------------------------------------

func _start() -> void:
	var last := {"url": "https://office.example.com", "name": "Acme"}
	var other := InviteLink.parse("agentoffice://connect?office=https%3A%2F%2Fother.example.com")
	var same := InviteLink.parse("agentoffice://connect?office=https%3A%2F%2Foffice.example.com%2F")
	var bad := InviteLink.parse("agentoffice://connect?office=http%3A%2F%2Fevil.example.com")
	var none := InviteLink.parse("")
	_eq(InviteLink.start_step(other, last, false), "ask", "a link to another office asks, and does not reopen the last")
	_eq(InviteLink.start_step(other, {}, false), "ask", "a link with no last office asks")
	_eq(InviteLink.start_step(same, last, false), "reopen", "a link to the last office opens it, as the start would")
	_eq(InviteLink.start_step(same, last, true), "ask", "with --connect even that asks")
	_eq(InviteLink.start_step(bad, last, false), "ask", "a bad link says why, and does not reopen the last office")
	_eq(InviteLink.start_step(none, last, false), "reopen", "no link: the last office reopens")
	_eq(InviteLink.start_step(none, last, true), "none", "no link, --connect: the connect screen")
	_eq(InviteLink.start_step(none, {}, false), "none", "no link, no last office: the connect screen")
	var page := InviteLink.parse(InviteLink.app_link("https://hub.example.com/i/AbCd-1234_5678xy"))
	_eq(InviteLink.start_step(page, last, false), "ask", "a hub's invite in the app's link asks, and does not reopen the last")
	_eq(InviteLink.start_step(page, {}, false), "ask", "and with no last office")
	# an app that opens a world's demo at a start with no world (--start-demo: the owner's school app, the classroom's)
	_eq(InviteLink.start_step(none, {}, false, true), "demo", "--start-demo, no link, no last office: the demo")
	_eq(InviteLink.start_step(none, last, false, true), "reopen", "--start-demo with a last office: it reopens, no demo")
	_eq(InviteLink.start_step(other, {}, false, true), "ask", "--start-demo with an invite link: the link asks, no demo")
	_eq(InviteLink.start_step(bad, {}, false, true), "ask", "--start-demo with a bad link: it says why, no demo")
	_eq(InviteLink.start_step(none, {}, true, true), "none", "--start-demo with --connect: the connect screen")
	# a link while the app runs (main.gd on_link)
	var here := "https://office.example.com"
	var asked := "https://other.example.com"   # the office an open question asks about
	_eq(InviteLink.link_step(same, asked, false, ""), "wait",
		"a question is open (connect screen): a link for another office waits")
	_eq(InviteLink.link_step(same, asked, true, here), "wait", "a question is open (over the office): the same")
	_eq(InviteLink.link_step(bad, asked, true, here), "wait", "a bad link waits too: nothing touches an open question")
	_eq(InviteLink.link_step(none, asked, false, ""), "wait", "and so does text that is no invite link")
	_eq(InviteLink.link_step(other, asked, false, ""), "same",
		"a link for the office the question asks about: that question")
	_eq(InviteLink.link_step(other, asked, true, here), "same", "over the office too")
	_eq(InviteLink.link_step(other, "", false, ""), "ask", "no question, no office open: the connect screen asks")
	_eq(InviteLink.link_step(bad, "", false, ""), "ask", "and says why for a bad link")
	_eq(InviteLink.link_step(other, "", true, here), "ask_over", "another office over an open one: asks before it leaves")
	_eq(InviteLink.link_step(same, "", true, here), "here", "the office that is open: says so")
	_eq(InviteLink.link_step(same, "", true, ""), "ask_over", "an office from a file is never the link's office")
	_eq(InviteLink.link_step(bad, "", true, here), "say", "a bad link over an office: says why")
	_eq(InviteLink.link_step(none, "", true, here), "none", "no invite link: nothing")
	# a hub's page: a question of its own, and never the office that is open
	_eq(InviteLink.target(page), "https://hub.example.com/i/AbCd-1234_5678xy", "a hub's page is what such a link is about")
	_eq(InviteLink.link_step(page, asked, false, ""), "wait", "a hub's page waits while another question is open")
	_eq(InviteLink.link_step(page, InviteLink.target(page), false, ""), "same", "the same page: that question")
	_eq(InviteLink.link_step(other, InviteLink.target(page), false, ""), "done", "an office's link is the answer to a page's question")
	_eq(InviteLink.link_step(other, InviteLink.target(page), true, here), "done", "over an office too")
	_eq(InviteLink.link_step(same, InviteLink.target(page), true, here), "done", "also for the office that is open")
	var page2 := InviteLink.parse("https://hub.example.com/i/another")
	for l: Array in [[page2, "another page"], [bad, "a bad link"], [none, "no invite link"]]:
		_eq(InviteLink.link_step(l[0], InviteLink.target(page), false, ""), "wait", "a page's question is open: %s waits" % l[1])
	_eq(InviteLink.link_step(page, "", false, ""), "ask", "no question open: the connect screen asks")
	_eq(InviteLink.link_step(page, "", true, here), "ask_over", "over an office: it asks there")


# --- Windows: the registration --------------------------------------------------------------------------------------

func _windows() -> void:
	var exe := "C:\\Games\\Agent Office\\Agent Office.exe"
	var cmd := LinkScheme.windows_command(exe)
	_eq(cmd, "\"C:\\Games\\Agent Office\\Agent Office.exe\" -- \"--uri=%1\"", "the command: the app, then the link after --")
	# what Windows runs for a link reads back as the link
	var link := "agentoffice://connect?office=https%3A%2F%2Foffice.example.com"
	_eq(InviteLink.parse(cmd.get_slice("-- ", 1).replace("%1", link).trim_prefix("\"").trim_suffix("\""))["office"],
		"https://office.example.com", "the command's argument reads as the link")
	var reg := LinkScheme.windows_reg_file(exe)
	var lines := reg.split("\r\n")
	_eq(lines[0], "Windows Registry Editor Version 5.00", "a .reg file")
	_eq(lines[2], "[-HKEY_CURRENT_USER\\Software\\Classes\\agentoffice]", "an older registration goes first")
	_eq(reg.contains("[HKEY_CURRENT_USER\\Software\\Classes\\agentoffice]\r\n@=\"URL:Agent Office\"\r\n\"URL Protocol\"=\"\"\r\n"), true,
		"the scheme's key: a URL protocol")
	_eq(reg.contains("[HKEY_CURRENT_USER\\Software\\Classes\\agentoffice\\DefaultIcon]\r\n@=\"\\\"C:\\\\Games\\\\Agent Office\\\\Agent Office.exe\\\",0\"\r\n"), true,
		"the icon: the app's own")
	_eq(reg.contains("[HKEY_CURRENT_USER\\Software\\Classes\\agentoffice\\shell\\open\\command]\r\n@=\"\\\"C:\\\\Games\\\\Agent Office\\\\Agent Office.exe\\\" -- \\\"--uri=%1\\\"\"\r\n"), true,
		"the command, with \\ and \" escaped")
	_eq(reg.contains("HKEY_LOCAL_MACHINE"), false, "this person only: no administrator")
	var query := "\r\nHKEY_CURRENT_USER\\Software\\Classes\\agentoffice\\shell\\open\\command\r\n    (Default)    REG_SZ    %s\r\n\r\n" % cmd
	_eq(LinkScheme.reg_value(query), cmd, "reg query's value read back (registered already: no new write)")
	_eq(LinkScheme.reg_value("ERROR: The system was unable to find the specified registry key or value.\r\n"), "",
		"no value when there is no key")
