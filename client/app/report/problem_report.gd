class_name ProblemReport
extends RefCounted
## What "Report a problem" puts on the clipboard (ReportPanel): the person's own words, the facts about the app, the
## device and the connection, and the last lines of the app's log (ReportLog). The app sends it nowhere: the person
## reads it, copies it and pastes it into a chat.
## It names nobody: of an address only the host, no sign-in, no name, and no number that tells this device from another.

const SAID := 1000        ## the most letters of the person's own words
const VALUE := 80         ## the most letters of what the system says about itself
## The commit an exported app was made from (pack_export.gd); missing in one made without git.
const COMMIT := "res://build_commit.txt"
const STATES := {"live": "live", "polling": "updates every 15 s", "idle": "none", "error": "stopped"}
## Browsers by their mark in the user agent, the more exact first: most also say Chrome or Safari.
const BROWSERS := [["Edg/", "Edge"], ["EdgA/", "Edge"], ["EdgiOS/", "Edge"], ["OPR/", "Opera"],
	["SamsungBrowser/", "Samsung Internet"], ["FxiOS/", "Firefox"], ["Firefox/", "Firefox"], ["CriOS/", "Chrome"],
	["Chrome/", "Chrome"], ["Version/", "Safari"]]


## The report without the person's words, as it is now.
static func facts() -> String:
	var lines := PackedStringArray([
		"App: %s" % app(),
		"Device: %s" % device(),
		"Drawing: %s" % drawing(),
		"Screen: %s" % screen(),
		"Language: %s" % _clean(OS.get_locale()),
		"World: %s" % world(),
		"Connection: %s" % connection()])
	var log := ReportLog.current
	var problem := log.last_error() if log != null else ""
	if not problem.is_empty():
		lines.append("Last problem: %s" % problem)
	lines.append("Time: %s" % time(int(Time.get_unix_time_from_system()), int(Time.get_time_zone_from_system()["bias"])))
	lines.append("Open for: %s" % ReportLog.clock(Time.get_ticks_msec()))
	lines.append("")
	var last := log.lines() if log != null else PackedStringArray()
	lines.append("The app's log (each line with the time since the app's start):" if not last.is_empty() else "The app's log: empty")
	return "\n".join(lines + last)


## The whole text: what the person wrote, when they wrote something, then `facts` as the person saw them.
static func text(said: String, facts_then: String) -> String:
	var words := said.strip_edges().left(SAID)
	return facts_then if words.is_empty() else words + "\n\n" + facts_then


## Whether text() leaves the end of these words out.
static func too_long(said: String) -> bool:
	return said.strip_edges().length() > SAID


static func app() -> String:
	return "%s %s, build %s" % [ProjectSettings.get_setting("application/config/name"), AboutPanel.app_version(), build()]


## The build: the commit's first letters, or the export's own id (PipelineWarmer) in a build without one.
static func build(file := COMMIT) -> String:
	var commit := FileAccess.get_file_as_string(file).strip_edges() if FileAccess.file_exists(file) else ""
	return _clean(commit if not commit.is_empty() else PipelineWarmer._build_stamp())


## The device's model and system; in a browser its name, its version and the system.
static func device() -> String:
	if OS.has_feature("web"):
		var system := "an unknown system"
		for s: Array in [["android", "Android"], ["ios", "iOS"], ["macos", "macOS"], ["windows", "Windows"], ["linuxbsd", "Linux"]]:
			if OS.has_feature("web_" + String(s[0])):
				system = s[1]
		return "%s on %s" % [browser(str(JavaScriptBridge.get_interface("navigator").userAgent)), system]
	var parts := PackedStringArray([_clean("%s %s" % [OS.get_name(), OS.get_version_alias()]),
		_clean(OS.get_model_name().replace("GenericDevice", ""))])   # Godot's word where it knows no model (Windows, Linux)
	if OS.has_feature("pc"):
		parts.append(_clean(OS.get_processor_name()))
	return _list(parts)


## A browser's name and version out of its user agent: "Chrome 143", or "a browser".
static func browser(agent: String) -> String:
	for b: Array in BROWSERS:
		var at := agent.find(b[0])
		if at >= 0:
			return "%s %d" % [b[1], agent.substr(at + String(b[0]).length(), 8).get_slice(".", 0).to_int()]
	return "a browser"


## The renderer, the graphics chip, the graphics level and the frame rate.
static func drawing() -> String:
	return _list([_clean(RenderingServer.get_current_rendering_driver_name()), _clean(RenderingServer.get_current_rendering_method()),
		_clean(gpu()), "graphics " + Quality.describe(), "%d frames a second" % roundi(Engine.get_frames_per_second())])


## The graphics chip's name. A browser hides it from the engine ("WebKit WebGL"), but its page may ask for it.
static func gpu() -> String:
	var name := RenderingServer.get_video_adapter_name()
	if OS.has_feature("web"):
		var canvas: JavaScriptObject = JavaScriptBridge.get_interface("document").querySelector("canvas")
		var gl: JavaScriptObject = canvas.getContext("webgl2") if canvas != null else null
		if gl != null and gl.getExtension("WEBGL_debug_renderer_info") != null:
			name = str(gl.getParameter(0x9246))   # UNMASKED_RENDERER_WEBGL
	return name


static func screen() -> String:
	var all := DisplayServer.screen_get_size()
	var window := (Engine.get_main_loop() as SceneTree).root.size
	return "%d x %d, window %d x %d, %s pixels a point" % [all.x, all.y, window.x, window.y, String.num(Layout.ratio(), 2)]


## The world that is open, or that the person tried last: its host only, and what kind it is.
static func world() -> String:
	var open := Feed.office()
	var host := OfficeUrl.host_shown(Link.base)
	if open.is_empty():
		return host if not host.is_empty() else "none"
	return "%s (%s)" % ["the demo" if Link.state == "idle" or host.is_empty() else host, WorldTheme.kind_of(open)]


static func connection() -> String:
	var says := String(STATES.get(Link.state, Link.state.replace("_", " ")))
	var age := Feed.change_age() if Link.state != "idle" else -1.0
	return says if age < 0.0 else "%s, last change %s ago" % [says, ReportLog.clock(int(age * 1000.0))]


## The moment `unix` on the device's own clock, with its zone's offset in minutes, and in UTC.
static func time(unix: int, offset: int) -> String:
	return "%s %s%02d:%02d (%s UTC)" % [Time.get_datetime_string_from_unix_time(unix + offset * 60, true),
		"-" if offset < 0 else "+", absi(offset) / 60, absi(offset) % 60, Time.get_time_string_from_unix_time(unix)]


static func _list(parts: PackedStringArray) -> String:
	return ", ".join(Array(parts).filter(func(p: String) -> bool: return not p.is_empty()))


## What the system says, on one line and not too long.
static func _clean(text: String) -> String:
	var out := ""
	for ch in text.left(VALUE * 2):
		out += ch if not OfficeUrl.hidden_char(ch.unicode_at(0)) else " "
	return out.strip_edges().left(VALUE)
