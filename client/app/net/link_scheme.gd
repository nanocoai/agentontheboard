class_name LinkScheme
extends RefCounted
## Makes agentoffice: links open this app (InviteLink reads them).
##   macOS   the app's Info.plist claims the scheme (CFBundleURLTypes, export_presets.cfg); macOS hands a clicked
##           link over as --uri="<link>", and to a running app as a second copy of it (InstanceLink passes it on).
##   Windows the app registers itself for this person at start (exported builds; no installer and no
##           administrator): HKCU\Software\Classes\agentoffice, opened with "<the app>" -- "--uri=%1". The link
##           comes after "--", so nothing in it can reach Godot's own options, and the app follows no other user
##           argument when one is a link (Bench.parse_user_args), whatever a crafted link puts on the line.
##   iOS, Android: not registered. A link needs native code there (iOS: a scene delegate that hands the link to
##           the app; Android: an intent filter, which Godot's export adds only in Gradle builds). Until then an
##           invite reaches the app pasted: the connect screen's "Paste invite link".

const KEY := "HKEY_CURRENT_USER\\Software\\Classes\\" + InviteLink.SCHEME
const NAME := "URL:Agent Office"


## True where the app registers the scheme itself at start: Windows, exported builds (InstanceLink runs
## register_windows on a thread of its own, and waits for it when the app quits).
static func registers() -> bool:
	return OS.get_name() == "Windows" and OS.has_feature("template")


## The command Windows runs for a link: the app, then the link after "--".
static func windows_command(exe: String) -> String:
	return "\"%s\" -- \"%s%%1\"" % [exe, InviteLink.URI_ARG]


## The registration as a .reg file (reg import; written UTF-16 with a byte order mark). It removes an older
## registration of the scheme first, so nothing of another app's stays under the key.
static func windows_reg_file(exe: String) -> String:
	var lines := PackedStringArray([
		"Windows Registry Editor Version 5.00",
		"",
		"[-%s]" % KEY,
		"",
		"[%s]" % KEY,
		"@=%s" % _reg_string(NAME),
		"\"URL Protocol\"=\"\"",
		"",
		"[%s\\DefaultIcon]" % KEY,
		"@=%s" % _reg_string("\"%s\",0" % exe),
		"",
		"[%s\\shell\\open\\command]" % KEY,
		"@=%s" % _reg_string(windows_command(exe)),
		"",
	])
	return "\r\n".join(lines)


## The value in `reg query <key> /ve`'s output ("    (Default)    REG_SZ    <value>"), or "".
static func reg_value(query_output: String) -> String:
	for line in query_output.split("\n"):
		var at := line.find("REG_SZ")
		if at >= 0:
			return line.substr(at + "REG_SZ".length()).strip_edges()
	return ""


static func _reg_string(s: String) -> String:
	return "\"%s\"" % s.replace("\\", "\\\\").replace("\"", "\\\"")


## Registers this copy of the app for agentoffice: links, unless it is registered already (reg query first, so a
## start writes nothing when nothing changed). Blocks for a moment: run it off the main thread.
static func register_windows() -> void:
	var exe := OS.get_executable_path().replace("/", "\\")
	var reg := OS.get_environment("SystemRoot").path_join("System32").path_join("reg.exe").replace("/", "\\")
	if not FileAccess.file_exists(reg):
		reg = "C:\\Windows\\System32\\reg.exe"
	var out := []
	if OS.execute(reg, ["query", KEY + "\\shell\\open\\command", "/ve"], out, true) == 0 \
			and reg_value(String(out[0]) if not out.is_empty() else "") == windows_command(exe):
		return   # registered for this copy of the app already
	var path := OS.get_user_data_dir().path_join("agentoffice-link.reg")
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		push_warning("link scheme: cannot write %s" % path)
		return
	f.store_buffer(PackedByteArray([0xFF, 0xFE]))
	f.store_buffer(windows_reg_file(exe).to_utf16_buffer())
	f.close()
	out.clear()
	var code := OS.execute(reg, ["import", path.replace("/", "\\")], out, true)
	DirAccess.remove_absolute(path)
	if code != 0:
		push_warning("link scheme: reg import failed (%d): %s" % [code, String(out[0]) if not out.is_empty() else ""])
	else:
		print("[link] agentoffice: links open %s" % exe)
