extends SceneTree
## Checks invite links without a window or a server: the links the app reads (InviteLink: the agentoffice: link an
## invite page opens, the invite page's own address, the forms the system hands over), the bad ones it refuses, the
## link among the command-line arguments, links too long for an invite and how a second copy cuts one
## (InviteLink.cut), the app's start with a link (InviteLink.start_step), a link while it runs (InviteLink.link_step),
## and the Windows registration's command and .reg file (LinkScheme).
## After an import:
##   Godot --headless --path client --script res://tests/test_invite_link.gd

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
	_eq(r, {"office": want, "error": ""}, "office of %s" % text)


func _error(text: String, want: String) -> void:
	var r := InviteLink.parse(text)
	_eq(r, {"office": "", "error": want}, "refused %s" % text)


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


# --- text that is no invite link: the connect screen reads it as an address -------------------------------------

func _not_invites() -> void:
	for text: String in ["", "   ", "office.example.com", "https://office.example.com", "https://office.example.com/",
			"https://office.example.com/rejoin", "https://office.example.com/join-us", "https://office.example.com/join/x",
			"https://office.example.com?go=/join", "ftp://office.example.com/join", "wss://office.example.com/join",
			"mailto:someone@example.com", "javascript:alert(1)", "hello", "agentofficeconnect", "https://user:pw@office.example.com/join"]:
		_eq(InviteLink.parse(text), {"office": "", "error": ""}, "no invite link: %s" % text)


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
	var too_long := {"office": "", "error": InviteLink.TOO_LONG}
	var pad := "agentoffice://connect?office=https%3A%2F%2Foffice.example.com&x="
	var at_most := pad + "a".repeat(InviteLink.MAX_LINK - pad.length())
	_eq(at_most.to_utf8_buffer().size(), InviteLink.MAX_LINK, "a link of MAX_LINK bytes")
	_eq(InviteLink.parse(at_most), {"office": "https://office.example.com", "error": ""}, "is taken")
	_eq(InviteLink.parse(at_most + "a"), too_long, "one byte more: too long")
	_eq(InviteLink.parse("--uri=\"%s\"" % at_most), too_long, "measured as the app gets it, with --uri=\"…\"")
	_eq(InviteLink.parse("--uri=\"" + at_most), too_long, "a cut one with no closing quote: too long, not no link")
	_eq(InviteLink.parse("'" + at_most), too_long, "a cut quoted one: the same")
	_eq(InviteLink.parse("hello ".repeat(1000)), {"office": "", "error": ""}, "long text that is no link: no invite link")
	_eq(InviteLink.parse("https://office.example.com/" + "a".repeat(5000)), {"office": "", "error": ""},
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
