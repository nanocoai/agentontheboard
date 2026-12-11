@tool
extends EditorExportPlugin
## The app's Android plugin in Android exports (Godot 4.7's v2 plugin form; the presets use the Gradle build):
## - the AAR that client/native/android/build.sh builds (Kotlin: Health Connect, the photo picker and the camera,
##   Custom Tabs, the links that open the app), and its Maven dependencies, pinned;
## - the links that open the app, as intent filters on Godot's activity (Godot puts them on its launcher alias, which
##   other apps may start):
##   - invite links, agentoffice://connect?office=<the office's address> (InviteLink; the /join page links them);
##   - the sign-in coming back from the browser, <package name>:/oauth/callback (a private-use scheme, RFC 8252
##     7.1; OidcClient uses it when the office's discovery says its provider takes it: auth.app_redirect);
##   - the /join pages of hosted worlds, https://<world>.<APP_LINK_HOSTS>/join (Android App Links). Android opens the
##     app for them only once it has verified the host: https://<the domain>/.well-known/assetlinks.json must name
##     the app's package and the SHA-256 of its signing certificate. Until then (and in debug builds, signed with
##     another key) they open in the browser, whose /join page links the app with agentoffice:.
##   The internal school app (the "Android school" preset: its package ends in SCHOOL_PACKAGE) takes only its own
##   sign-in's return: invite links and /join pages open the public app, so a phone with both apps does not ask which.
## The plugin's own manifest (client/native/android/plugin/src/main/AndroidManifest.xml) brings the rest: Health
## Connect's read permissions and privacy screen, the camera's file provider and the queries.
## And it raises the Android Gradle plugin of Godot's build template to the version Health Connect's client needs
## (GRADLE_PLUGIN), before Godot's Gradle build runs.

## The AAR, under res://addons/ (not in git: client/native/android/build.sh makes it).
const AAR := "agent_office_android/bin/agent-office-android.aar"
## Pinned, and the same as client/native/android/plugin/build.gradle.kts's implementation lines (build.sh checks).
const DEPENDENCIES := [
	"androidx.health.connect:connect-client:1.1.0",
	"androidx.activity:activity:1.8.1",
	"androidx.browser:browser:1.8.0",
	"org.jetbrains.kotlinx:kotlinx-coroutines-android:1.7.3",
]
## Hosts whose /join pages open the app once verified (Android App Links). A wildcard is verified at its domain.
const APP_LINK_HOSTS := ["*.agentontheboard.dev"]
## How the internal school app's package name ends (export_presets.cfg, "Android school"; docs/worlds.md, "The kids'
## gate"): that app opens no invite links and no /join pages.
const SCHOOL_PACKAGE := ".school"
## The Android Gradle plugin the app's Gradle build needs at least: Health Connect's client (connect-client 1.1.0)
## asks for 8.9.1, and Godot 4.7.2's build template has 8.6.1. Each Android export raises the installed template's
## version (its config.gradle) to this one; a later one stays. The template's Gradle (8.11.1) runs it, and
## client/native/android builds the plugin with the same version.
const GRADLE_PLUGIN := "8.9.1"


func _get_name() -> String:
	return "AgentOfficeAndroid"


func _supports_platform(platform: EditorExportPlatform) -> bool:
	return platform is EditorExportPlatformAndroid


func _export_begin(features: PackedStringArray, _is_debug: bool, _path: String, _flags: int) -> void:
	if not "android" in features or "ao_pack" in features:   # a content pack is no app
		return
	if not bool(get_option("gradle_build/use_gradle_build")):
		push_warning("Agent Office for Android: this preset does not use the Gradle build, so the app has no Android"
			+ " plugin (no Health Connect, proof photos, Custom Tabs or links).")
		return
	if not FileAccess.file_exists("res://addons/" + AAR):
		push_error("Agent Office for Android: res://addons/%s is missing. Build it first: client/native/android/build.sh" % AAR)
	var d := String(get_option("gradle_build/gradle_build_directory"))   # as Godot finds its build template
	var err := raise_gradle_plugin((d if not d.is_empty() else "res://android").path_join("build/config.gradle"), GRADLE_PLUGIN)
	if not err.is_empty():
		push_error("Agent Office for Android: " + err)


func _get_android_libraries(_platform: EditorExportPlatform, _debug: bool) -> PackedStringArray:
	return PackedStringArray([AAR])


func _get_android_dependencies(_platform: EditorExportPlatform, _debug: bool) -> PackedStringArray:
	return PackedStringArray(DEPENDENCIES)


func _get_android_manifest_activity_element_contents(_platform: EditorExportPlatform, _debug: bool) -> String:
	var school := get_export_preset() != null and String(get_option("package/unique_name")).ends_with(SCHOOL_PACKAGE)
	return activity_filters(APP_LINK_HOSTS, not school)


## The intent filters (tests read them): the sign-in's return, and with `invites` the invite links and the /join pages
## of `hosts`.
static func activity_filters(hosts: Array, invites := true) -> String:
	var view := ("            <action android:name=\"android.intent.action.VIEW\" />\n"
		+ "            <category android:name=\"android.intent.category.DEFAULT\" />\n"
		+ "            <category android:name=\"android.intent.category.BROWSABLE\" />\n")
	var out := ""
	if invites:
		out += ("        <intent-filter>\n" + view
			+ "            <data android:scheme=\"agentoffice\" android:host=\"connect\" />\n"
			+ "        </intent-filter>\n")
	out += ("        <intent-filter>\n" + view
		+ "            <data android:scheme=\"${applicationId}\" />\n"
		+ "        </intent-filter>\n")
	if invites and not hosts.is_empty():
		out += "        <intent-filter android:autoVerify=\"true\">\n" + view
		out += "            <data android:scheme=\"https\" />\n"
		for h: String in hosts:
			out += "            <data android:host=\"%s\" />\n" % h.xml_escape()
		out += "            <data android:path=\"/join\" />\n"
		out += "        </intent-filter>\n"
	return out


## Raises the Android Gradle plugin's version in the build template's config.gradle (`path`) to at least `want`.
## Answers "" when it is done or not needed, else what went wrong (tests call it).
static func raise_gradle_plugin(path: String, want: String) -> String:
	var text := FileAccess.get_file_as_string(path)
	if text.is_empty():
		return "%s is missing: install the Android build template (--install-android-build-template)." % path
	var m := RegEx.create_from_string("androidGradlePlugin\\s*:\\s*'([0-9][0-9.]*)'").search(text)
	if m == null:
		return "%s names no androidGradlePlugin version." % path
	if not version_less(m.get_string(1), want):
		return ""
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		return "%s cannot be written." % path
	f.store_string(text.substr(0, m.get_start(1)) + want + text.substr(m.get_end(1)))
	f.close()
	return ""


## True when version `a` (1.2.3) is older than `b`.
static func version_less(a: String, b: String) -> bool:
	var x := a.split(".")
	var y := b.split(".")
	for i in maxi(x.size(), y.size()):
		var p := x[i].to_int() if i < x.size() else 0
		var q := y[i].to_int() if i < y.size() else 0
		if p != q:
			return p < q
	return false
