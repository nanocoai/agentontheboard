extends Node
## Checks the Android parts of the app on a computer, with a stand-in for the app's Android plugin (PhoneStandIn in
## PhoneKit's place) and a stand-in world (its activity API and board, in memory, as spec/docs/activity.md and
## spec/docs/board.md say): PhoneKit's calls and answers (late, never, unreadable), the links a phone opens the app
## with (an invite to main.gd, the sign-in coming back to the sign-in only), the sign-in's return link (OidcClient),
## the kinds and the body of an upload (ActivityApi: the server's limits), the world's date, the words for a proof's
## state; HealthSync (nothing read before the person says yes, connect, sync, sync again only after a while, a
## permission taken back, a world that does not count activity, Stop, Delete my activity; Health Connect's screen
## that does not open, access allowed in Health Connect itself, plain words for every failure); the activity panel
## (the consent screen, the card, Delete after a second tap, Health Connect's own page after Stop); the proof panel
## (a photo from the gallery, Post, the check's answer as it comes, the prepared photos removed), in a browser too (a
## photo from the browser's own chooser, with a stand-in for the page) and on a computer (a phone's photo from a file
## stands upright); a club's panels say "Add activity" and never "proof", and an office that counts activity keeps "Post
## proof"; the Android export plugin (the links' filters; its dependencies are the plugin's; the build
## template's Gradle plugin raised); and About's Android libraries (on Android only).
## A scene (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_phone.tscn

const OFFICE := "https://fc.example.com"
const CFG := "user://test_phone_activity.cfg"
const TODAY := "2030-01-08"

var _checks := 0
var _failed := 0
var _root: Control


## The world's activity API and board, in memory.
class FakeWorld:
	extends RefCounted
	var counts := true
	var posts: Array = []      ## [method, path, body]
	var deleted := false
	var proof_checks := 2      ## GETs that still answer "checking"
	var status := 200
	var offline := false       ## no answer at all
	var checker: Variant = {"by": "ai"}   ## the board's proof_checker (GET <board>)
	var info_reads := 0


	func send(method: int, path: String, body: Variant) -> Dictionary:
		posts.append([method, path, body])
		await (Engine.get_main_loop() as SceneTree).process_frame
		if offline:
			return BoardApi.result({"ok": false, "status": 0, "data": null})
		if not counts:
			return BoardApi.result({"ok": false, "status": 404, "data": {"error": {"code": "not_found",
				"message": "This world does not count activity."}}, "headers": PackedStringArray()})
		if status == 429:
			return BoardApi.result({"ok": false, "status": 429, "data": {"error": {"code": "rate_limited",
				"message": "Too many."}}, "headers": PackedStringArray(["Retry-After: 30"])})
		if method == HTTPClient.METHOD_DELETE:
			deleted = true
			return BoardApi.result({"ok": true, "status": 200, "data": {"deleted": {"days": 7, "photos": 1}}})
		var saved: Array = []
		for d: Dictionary in (body as Dictionary)["days"]:
			saved.append(d["date"])
		return BoardApi.result({"ok": true, "status": 200, "data": {"saved": saved, "skipped": [],
			"summary": {"today": {"date": TODAY, "minutes": 52, "counted": 52, "active": true, "xp": 52},
				"week": {"start": "2030-01-07", "minutes": 70, "counted": 70, "active_days": 2, "goal_days": 4, "bonus": false},
				"streak": {"days": 3, "weeks": 1}, "xp_today": 52}}})

	func board(method: int, path: String, body: Variant, _timeout_s: float) -> Dictionary:
		if method == HTTPClient.METHOD_GET and path.is_empty():
			info_reads += 1
			await (Engine.get_main_loop() as SceneTree).process_frame
			return BoardApi.result({"ok": true, "status": 200, "data": {"proof_checker": checker}})
		posts.append([method, path, body])
		await (Engine.get_main_loop() as SceneTree).process_frame
		var proof := {"person": "alice", "date": TODAY, "minutes": 45, "kind": "padel", "source": "photo",
			"state": "checking", "image": "/v0/board/proofs/t_1/image"}
		if method == HTTPClient.METHOD_POST:
			return BoardApi.result({"ok": true, "status": 201, "data": {"id": "t_1", "title": "45 min of padel, Tue 8 Jan",
				"proof": proof}})
		proof_checks -= 1
		if proof_checks <= 0:
			proof["state"] = "approved"
			proof["counted_minutes"] = 44
			proof["check"] = {"confidence": 0.91, "minutes": 44, "date": TODAY,
				"reasons": ["The watch shows 44:12 of padel on 8 January."]}
		return BoardApi.result({"ok": true, "status": 200, "data": {"id": "t_1", "title": "45 min of padel, Tue 8 Jan",
			"proof": proof}})


func _ready() -> void:
	get_tree().create_timer(120.0).timeout.connect(func() -> void:
		printerr("test_phone: timed out")
		get_tree().quit(1))
	_root = Control.new()
	_root.theme = Ui.theme()
	_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_root)
	DirAccess.remove_absolute(ProjectSettings.globalize_path(CFG))
	await get_tree().process_frame
	_world_feed()
	_kinds()
	_upload_body()
	_dates()
	_proof_words()
	_app_return()
	_export_plugin()
	_start_page()
	await _kit()
	await _links()
	await _sync()
	await _sync_failures()
	await _panels()
	await _proof_panel()
	await _proof_in_an_office()
	await _nobody_to_approve()
	await _newcomer()
	await _proof_in_browser()
	await _proof_from_file()
	await _proof_fits()
	await _about()
	PhoneKit.use(null)
	DirAccess.remove_absolute(ProjectSettings.globalize_path(CFG))
	print("test_phone: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL " + what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	_check(typeof(got) == typeof(want) and got == want, "%s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])


## The demo feed as a soccer world that counts activity.
func _world_feed() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	var s := Feed.snapshot.duplicate(true)
	var office: Dictionary = s["office"]
	office["name"] = "FC Friends"
	office["timezone"] = "Europe/Lisbon"
	office["utc_offset_minutes"] = 0
	office["world"] = {"theme": "soccer", "activity": true, "players": 7, "max_players": 12, "full": false}
	office["rules"] = {"sport": {"active_day_minutes": 20, "pay_days": 7}}
	Feed.apply_snapshot(s)


func _kinds() -> void:
	_eq(ActivityKinds.from_health_connect("running_treadmill"), "running", "a treadmill run is a run")
	_eq(ActivityKinds.from_health_connect("biking"), "cycling", "Health Connect's biking is cycling")
	_eq(ActivityKinds.from_health_connect("swimming_pool"), "swimming", "pool swimming")
	_eq(ActivityKinds.from_health_connect("strength_training"), "strength", "strength training")
	_eq(ActivityKinds.from_health_connect("soccer"), "soccer", "the server's own word")
	_eq(ActivityKinds.from_health_connect("Padel"), "padel", "any letter case")
	_eq(ActivityKinds.from_health_connect("guided_breathing"), "other", "a kind the world does not know")
	_eq(ActivityKinds.label("padel"), "🎾 Padel", "a kind's label")
	_eq(ActivityKinds.label("made_up", false), "Other", "an unknown kind shows as Other")
	_eq(ActivityKinds.for_theme("padel")[0], "padel", "a padel world offers padel first")
	_eq(ActivityKinds.for_theme("office")[0], "soccer", "an office: the list as it is")


func _upload_body() -> void:
	var days := [
		{"date": "2030-01-08", "active_minutes": 52, "sessions": [
			{"kind": "walking", "minutes": 20, "distance_m": 1800.4},
			{"kind": "biking_stationary", "minutes": 45, "avg_hr": 128.4},
			{"kind": "running", "minutes": 0},
			{"kind": "yoga", "minutes": 5, "distance_m": 900000, "avg_hr": 250}]},
		{"date": "2030-01-07", "active_minutes": 0, "sessions": []},
		{"date": "2030-01-07", "active_minutes": 99},
		{"date": "8 Jan", "active_minutes": 10},
		{"date": "2030-01-06", "active_minutes": 2000},
		"not a day",
	]
	var b := ActivityApi.body(days)
	_eq(b["source"], "health_connect", "the source")
	_eq((b["days"] as Array).size(), 3, "a date once, bad dates left out")
	_eq(b["days"][0], {"date": "2030-01-06", "active_minutes": 1440}, "oldest first; minutes at most 1440")
	_eq(b["days"][1], {"date": "2030-01-07", "active_minutes": 0}, "a day with no sessions sends none")
	_eq(b["days"][2], {"date": "2030-01-08", "active_minutes": 52, "sessions": [
		{"kind": "cycling", "minutes": 45, "avg_hr": 128},
		{"kind": "walking", "minutes": 20, "distance_m": 1800},
		{"kind": "yoga", "minutes": 5}]},
		"sessions: the world's kinds, longest first, under a minute and out-of-range values left out")
	var many: Array = []
	for i in 25:
		many.append({"kind": "walking", "minutes": i + 1})
	var lots: Array = []
	for i in 40:
		lots.append({"date": Time.get_date_string_from_unix_time(1893456000 + i * 86400), "active_minutes": i,
			"sessions": many if i == 39 else []})
	var big := ActivityApi.body(lots)
	_eq((big["days"] as Array).size(), 35, "at most 35 days")
	_eq(String(big["days"][0]["date"]), Time.get_date_string_from_unix_time(1893456000 + 5 * 86400), "the newest 35")
	_eq((big["days"][34]["sessions"] as Array).size(), 20, "at most 20 sessions a day")
	_eq(int(big["days"][34]["sessions"][0]["minutes"]), 25, "the longest ones")
	var p := ActivityApi.proof_body(TODAY, 500, "made_up", "  Two sets  ", PackedByteArray([1, 2, 3]))
	_eq(p, {"date": TODAY, "minutes": 300, "kind": "other", "text": "Two sets", "image": "AQID"}, "a proof's body")
	_eq(ActivityApi.proof_body(TODAY, 0, "padel", "", PackedByteArray()), {"date": TODAY, "minutes": 1, "kind": "padel"},
		"a proof without a photo or a note")


func _dates() -> void:
	var at := Time.get_unix_time_from_datetime_string("2030-01-08T23:30:00")
	_eq(ActivityApi.world_today({"utc_offset_minutes": 0}, at), "2030-01-08", "the world's date, UTC")
	_eq(ActivityApi.world_today({"utc_offset_minutes": 60}, at), "2030-01-09", "an hour east: the next day")
	_eq(ActivityApi.world_today({"utc_offset_minutes": 0, "utc_offset_change": {"at": "2030-01-08T23:00:00Z",
		"utc_offset_minutes": 60}}, at), "2030-01-09", "after the offset's change")
	var d := ActivityApi.proof_days(TODAY, {"sport": {"pay_days": 3}})
	_eq(d, PackedStringArray(["2030-01-08", "2030-01-07", "2030-01-06"]), "the days a proof may be for")
	_eq(ActivityApi.proof_days(TODAY, {}).size(), 7, "7 by default")
	# a newcomer's days start the day they joined
	var rules := {"sport": {"pay_days": 7}}
	_eq(ActivityApi.proof_days(TODAY, rules, "2030-01-06"), PackedStringArray(["2030-01-08", "2030-01-07", "2030-01-06"]), "none before they joined")
	_eq(ActivityApi.proof_days(TODAY, rules, TODAY), PackedStringArray([TODAY]), "joined today: today")
	_eq(ActivityApi.proof_days(TODAY, rules, "2030-01-02").size(), 7, "joined on the first day that pays: all of them")
	_eq(ActivityApi.joined_words(TODAY, rules, TODAY), "You joined today: activity counts from today on.", "the server's words")
	_eq(ActivityApi.joined_words(TODAY, rules, "2030-01-06"), "You joined on Sun 6 Jan: activity counts from that day on.", "and for another day")
	for long_ago in ["2030-01-02", "2029-03-01", ""]:
		_eq(ActivityApi.joined_words(TODAY, rules, long_ago), "", "nothing to explain (%s)" % long_ago)
	_eq(ActivityPanel._day_name("2030-01-08"), "Tue 8 Jan", "a day's name")


## The feed with this join time of the viewer's ("" none), in a world this many minutes east of UTC.
func _join(at: String, east := 0) -> void:
	var f := Feed.snapshot.duplicate(true)
	for who: Dictionary in f["people"]:
		if who["id"] == OfficeActions.me():
			who.erase("joined_at")
			if not at.is_empty():
				who["joined_at"] = at
	f["office"]["utc_offset_minutes"] = east
	Feed.apply_snapshot(f)


## A person who joined in the last days: no day before it pays. The form offers none and says why; the activity card says it
## of the days that their phone knows.
func _newcomer() -> void:
	_join("2030-01-05T23:30:00Z")
	_eq(ActivityApi.joined_day(TODAY), "2030-01-05", "the day they joined")
	_join("2030-01-05T23:30:00Z", 120)
	_eq(ActivityApi.joined_day(TODAY), "2030-01-06", "in the world's time")
	for at in ["2030-01-09T10:00:00Z", "soon", ""]:
		_join(at)
		_eq(ActivityApi.joined_day(TODAY), "", "after today, no time, none: the server decides (%s)" % at)
	var si := PhoneStandIn.new()
	var world := FakeWorld.new()
	var s := await _new_sync(si, world)
	var now := Time.get_unix_time_from_system()
	var today := ActivityApi.world_today(Feed.office(), now)
	for ago in [0, 2, 40]:
		_join(Time.get_datetime_string_from_unix_time(int(now) - ago * 86400) + "Z")
		var p := ProofPanel.new()
		_root.add_child(p)
		await get_tree().process_frame
		var days := _find(p, "Day") as OptionButton
		_eq([days.item_count, days.get_item_text(0), days.selected], [mini(ago + 1, 7), "Today", 0], "joined %d days ago: the days to choose" % ago)
		var said := _find(p, "Joined") as Label
		_eq(said.text if said != null else "", ActivityApi.joined_words(today, Feed.office()["rules"], ActivityApi.joined_day(today)),
			"and why (%s)" % (said.text if said != null else "nothing"))
		p.queue_free()
		# the card: the phone's last 7 days, each with minutes
		si.days = PhoneStandIn.sample_days(today)
		await s.connect_health()
		var c := ActivityPanel.new()
		_root.add_child(c)
		await get_tree().process_frame
		said = _find(c, "Joined") as Label
		var want: String = {0: "You joined today: the days before earn no points.", 2: "You joined on %s: the days before earn no points."
			% ActivityApi.day_name(ActivityApi.joined_day(today)), 40: ""}[ago]
		_eq(said.text if said != null else "", want, "the card, joined %d days ago" % ago)
		c.queue_free()
		await get_tree().process_frame
	_join("")
	s.queue_free()
	si.free()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(CFG))
	await get_tree().process_frame


func _proof_words() -> void:
	var w := ActivityApi.proof_state({"state": "approved", "minutes": 45, "counted_minutes": 44,
		"check": {"reasons": ["The watch shows 44:12."]}})
	_eq(w["title"], "Counts: 44 min", "approved: what counts")
	_eq(w["text"], "The check read it.\nThe watch shows 44:12.", "and why")
	w = ActivityApi.proof_state({"state": "approved", "minutes": 30, "approved_by": {"id": "bob", "name": "Bob"}})
	_eq(w["text"], WorldWords.name_in("Bob") + " approved it.", "approved by a teammate")
	w = ActivityApi.proof_state({"state": "held", "held_reason": "The check is unsure.", "reused": {"thread": "t_0", "date": "2030-01-02"}})
	_eq(w["title"], "Waiting for approval", "held")
	_eq(w["text"], "The check is unsure.", "held: why, in the server's words")
	w = ActivityApi.proof_state({"state": "held", "reused": {"thread": "t_0", "date": "2030-01-02"}})
	_eq(w["text"], "It counts when a teammate or an admin approves it. The photo looks like one posted on Wed 2 Jan.",
		"held, without the server's words")
	_eq(ActivityApi.proof_state({})["state"], "checking", "no state yet: checking")
	_eq(ActivityApi.proof_state({"state": "checking", "waits_for": {"by": "ai"}})["text"], "This takes a few seconds.",
		"the AI service: seconds")
	w = ActivityApi.proof_state({"state": "checking", "waits_for": {"by": "agent", "agent": "Rosa's Claude",
		"until": "2030-01-08T18:33:10Z"}})
	_eq(w["text"], WorldWords.name_in("Rosa's Claude") + ", an admin's own AI, checks it, mostly within 30 minutes.", "the world's manager: who and when")
	_check(not String(w["text"]).contains("agent"), "players are never told of agents")
	w = ActivityApi.proof_state({"state": "approved", "minutes": 45, "counted_minutes": 44,
		"checked_by": {"by": "agent", "agent": "Rosa's Claude"}, "check": {"reasons": ["The watch shows 44:12."]}})
	_eq(w["text"], "Checked by " + WorldWords.name_in("Rosa's Claude") + ".\nThe watch shows 44:12.", "read by the world's manager: its name")
	w = ActivityApi.proof_state({"state": "approved", "minutes": 45, "checked_by": {"by": "ai"}, "check": {"reasons": []}})
	_eq(w["text"], "The check read it.", "read by the AI service")
	_eq(ActivityApi.checker_words({"by": "agent", "agent": "Rosa's Claude"}, false),
		"Here an admin's own AI reads the photos and their text. It checks a photo mostly within 30 minutes. Without a photo, a teammate confirms it.",
		"the form, before a first photo to the world's manager")
	_eq(ActivityApi.checker_words({"by": "agent", "agent": "Rosa's Claude"}, true),
		"Here an admin's own AI reads the photos and their text. It checks a photo mostly within 30 minutes.", "with a photo")
	_eq(ActivityApi.checker_words(null, false), "A teammate or an admin approves it here.", "nobody checks, no photo yet")
	_eq(ActivityApi.checker_words(null, true), "A teammate or an admin approves it. The place the photo was taken is removed.",
		"nobody checks: people approve")
	_eq(ActivityApi.checker_words("unknown", false), "Without a photo, a teammate confirms it.", "not read yet: no checker named")
	_eq(ActivityApi.proof_state({"state": "rejected"})["title"], "Rejected: it does not count", "rejected")
	_eq(ActivityApi.failed_words({"code": "rate_limited", "retry_s": 30}), "Sent too often. Try again in 30 s.", "429")
	_eq(ActivityApi.failed_words({"code": "not_found"}), "This world does not count activity.", "404")
	_eq(ActivityApi.sent_words({"ok": true, "data": {"saved": ["a", "b"], "skipped": [{"date": "x", "why": "y"}]}}),
		"Sent 2 days. 1 skipped.", "what was sent")


func _app_return() -> void:
	var back := "dev.agentontheboard.client:/oauth/callback"
	var iss := "https://hub.example.com"
	_eq(OidcClient.app_return(back + "?code=abc&state=s1&iss=" + iss.uri_encode(), back, "s1", iss),
		{"ok": true, "error": "", "code": "abc"}, "the sign-in coming back")
	_check(OidcClient.app_return(back + "?code=abc&state=old", back, "s1", iss).get("other", false), "another sign-in's link is ignored")
	_check(OidcClient.app_return("agentoffice://connect?office=x", back, "s1", iss).get("other", false), "an invite is no sign-in")
	_check(not OidcClient.app_return(back + "?code=abc&state=s1&iss=https%3A%2F%2Fevil.example", back, "s1", iss)["ok"],
		"another provider's answer is refused")
	_eq(OidcClient.app_return(back + "?error=access_denied&error_description=This+world+is+full&state=s1", back, "s1", iss)["error"],
		"The sign-in did not go through: This world is full", "a refused sign-in says why")
	_eq(OidcClient.app_return(back + "?state=s1", back, "s1", iss)["error"], "The sign-in came back without a code. Try again.",
		"no code")


func _export_plugin() -> void:
	var ep: GDScript = load("res://addons/agent_office_android/export_plugin.gd")
	var f: String = ep.call("activity_filters", ["*.agentontheboard.dev"])
	_check(f.contains("android:scheme=\"agentoffice\" android:host=\"connect\""), "invite links open the app")
	_check(f.contains("android:scheme=\"${applicationId}\""), "the sign-in's return address is the app's package")
	_check(f.contains("android:autoVerify=\"true\"") and f.contains("android:host=\"*.agentontheboard.dev\"")
		and f.contains("android:path=\"/join\""), "hosted worlds' /join pages, verified")
	_check(not (ep.call("activity_filters", []) as String).contains("autoVerify"), "no hosts: no App Links")
	var school: String = ep.call("activity_filters", ["*.agentontheboard.dev"], false)
	_check(not school.contains("agentoffice") and not school.contains("autoVerify") and not school.contains("/join")
		and school.contains("android:scheme=\"${applicationId}\""),
		"the internal school app: only its sign-in's return (invites open the public app, without asking which app)")
	var ending := String(ep.get_script_constant_map().get("SCHOOL_PACKAGE", ""))
	var presets := ConfigFile.new()
	var schools := PackedStringArray()
	if not ending.is_empty() and presets.load("res://export_presets.cfg") == OK:
		for sec: String in presets.get_sections():
			var package := String(presets.get_value(sec, "package/unique_name", ""))
			if sec.ends_with(".options") and package.ends_with(ending):
				schools.append("%s (%s)" % [presets.get_value(sec.trim_suffix(".options"), "name", ""), package])
	_check(schools == PackedStringArray(["Android school (dev.agentontheboard.client.school)"]),
		"and that is the one app whose package ends in %s (%s)" % [ending, ", ".join(schools)])
	var gradle := FileAccess.get_file_as_string("res://native/android/plugin/build.gradle.kts")
	if gradle.is_empty():   # .gdignore keeps the folder out of res://: read it from the disk
		gradle = FileAccess.get_file_as_string(ProjectSettings.globalize_path("res://").path_join("native/android/plugin/build.gradle.kts"))
	var want: Array = []
	for line in gradle.split("\n"):
		var l := line.strip_edges()
		if l.begins_with("implementation(\""):
			want.append(l.get_slice("\"", 1))
	want.sort()
	var deps: Array = (ep.get_script_constant_map()["DEPENDENCIES"] as Array).duplicate()
	deps.sort()
	_check(not want.is_empty(), "the plugin's Gradle file names its dependencies")
	_eq(deps, want, "the export plugin adds the plugin's own dependencies")
	_check("androidx.health.connect:connect-client:1.1.0" in deps, "Health Connect's stable client")
	# Godot's build template has the Android Gradle plugin 8.6.1; Health Connect's client needs 8.9.1
	var cfg := ProjectSettings.globalize_path("user://test_phone_config.gradle")
	var fh := FileAccess.open(cfg, FileAccess.WRITE)
	fh.store_string("ext.versions = [\n    androidGradlePlugin: '8.6.1',\n    compileSdk         : 36,\n]\n")
	fh.close()
	_eq(ep.call("raise_gradle_plugin", cfg, "8.9.1"), "", "the template's Gradle plugin is raised")
	_eq(FileAccess.get_file_as_string(cfg), "ext.versions = [\n    androidGradlePlugin: '8.9.1',\n    compileSdk         : 36,\n]\n",
		"to 8.9.1, the rest as it was")
	fh = FileAccess.open(cfg, FileAccess.WRITE)
	fh.store_string("ext.versions = [ androidGradlePlugin: '8.13.2' ]\n")
	fh.close()
	_eq(ep.call("raise_gradle_plugin", cfg, "8.9.1"), "", "a later one")
	_eq(FileAccess.get_file_as_string(cfg), "ext.versions = [ androidGradlePlugin: '8.13.2' ]\n", "stays")
	DirAccess.remove_absolute(cfg)
	_check(String(ep.call("raise_gradle_plugin", cfg, "8.9.1")).contains("--install-android-build-template"),
		"no template: says how to install it")
	_check(ep.call("version_less", "8.6.1", "8.9.1") and ep.call("version_less", "8.9", "8.9.1")
		and not ep.call("version_less", "8.10.0", "8.9.1") and not ep.call("version_less", "8.9.1", "8.9.1"), "versions compare")


## The start page of the Android apps: Android's own one and the plugin's, which takes its place until the app runs, show
## the app's face on the dark blue that the engine and the first screen begin with. One of them another colour: a flash.
func _start_page() -> void:
	var blue: Color = ProjectSettings.get_setting("application/boot_splash/bg_color")
	var hex := "#" + blue.to_html(false)
	var picture := "res://native/android/plugin/src/main/res/drawable/agent_office_start_page.xml"
	var presets := ConfigFile.new()
	_eq(presets.load("res://export_presets.cfg"), OK, "the export's settings")
	var apps := 0
	for sec: String in presets.get_sections():
		var o := sec + ".options"
		if presets.get_value(sec, "platform", "") != "Android" or not presets.get_value(o, "gradle_build/use_gradle_build", false):
			continue   # not Android, or a pack without an app
		apps += 1
		var what := "%s: " % presets.get_value(sec, "name", sec)
		_eq(presets.get_value(o, "splash_screen/icon", ""), picture, what + "Android's start page has the plugin's picture")
		_check((presets.get_value(o, "splash_screen/background_color", Color()) as Color).is_equal_approx(blue)
			and (presets.get_value(o, "screen/background_color", Color()) as Color).is_equal_approx(blue),
			what + "on the engine's dark blue, as the app's window")
		_eq((presets.get_value(o, "gradle_build/custom_theme_attributes", {}) as Dictionary)
			.get("[splash]windowSplashScreenBackground", ""), hex, what + "and before Android 12")
	_eq(apps, 3, "the app, its tests and the school's app")
	var disk := ProjectSettings.globalize_path("res://").path_join("native/android/plugin/src/main")   # .gdignore
	var code := FileAccess.get_file_as_string(disk.path_join("java/dev/agentontheboard/android/AgentOfficePlugin.kt"))
	_check(code.contains("Color.parseColor(\"%s\")" % hex) and code.contains("R.drawable.agent_office_start_page"),
		"the plugin's page: the same picture on the same dark blue (%s)" % hex)
	var drawn := FileAccess.get_file_as_string(disk.path_join("res/drawable/agent_office_start_page.xml"))
	var icon := FileAccess.get_file_as_string("res://app/icon.svg")
	for line: String in ["M64 14 L107 39 L107 89 L64 114 L21 89 L21 39 Z", "M48 80 Q64 92 80 80"]:
		_check(drawn.contains("\"%s\"" % line) and icon.contains("\"%s\"" % line), "the picture is the app's face: %s" % line)


func _kit() -> void:
	var si := PhoneStandIn.new()
	var kit := PhoneKit.use(si)
	_check(kit.has_plugin(), "a kit with the plugin")
	_eq(kit.sign_in_return(), "dev.agentontheboard.client:/oauth/callback", "the sign-in's return address")
	_check(kit.is_sign_in_link("dev.agentontheboard.client:/oauth/callback?code=x"), "a sign-in link")
	_check(not kit.is_sign_in_link("dev.agentontheboard.client.evil:/oauth/callback?code=x"), "another app's scheme is not ours")
	var st := await kit.health_status()
	_eq(st["status"], "available", "Health Connect's status")
	_eq((st["granted"] as Array).size(), 0, "nothing granted yet")
	var r := await kit.health_read(7, "Europe/Lisbon")
	_eq(r, {"ok": false, "error": "not_allowed"}, "nothing read without the permission")
	var asked := await kit.health_ask()
	_check("android.permission.health.READ_EXERCISE" in asked["granted"], "the permission screen grants it")
	si.days = PhoneStandIn.sample_days(TODAY)
	r = await kit.health_read(7, "Europe/Lisbon")
	_check(r["ok"] and (r["days"] as Array).size() == 7, "7 days read")
	_eq(si.calls.back(), ["healthRead", 7, "Europe/Lisbon"], "in the world's time zone")
	var ph := await kit.photo("camera")
	_eq(ph, {"ok": false, "error": "cancelled"}, "a cancelled photo")
	_check(kit.open_tab("https://hub.example.com/authorize?x=1") and si.opened.size() == 1, "a page opens in a Custom Tab")
	_check(not kit.open_tab("javascript:alert(1)") and si.opened.size() == 1, "only web addresses")
	si.silent = true
	var t0 := Time.get_ticks_msec()
	var late: Dictionary = await kit._ask("healthStatus", [], 0.3)
	_eq(late, {"ok": false, "error": "timeout"}, "no answer: timeout")
	_check(Time.get_ticks_msec() - t0 < 3000, "in about the time given")
	si.silent = false
	kit._on_answer("x", "not json")
	_eq(kit._answers["x"]["ok"], false, "an answer that is not JSON")
	var none := PhoneKit.use(null)
	_check(not none.has_plugin(), "a computer: no plugin")
	_eq((await none.health_status())["status"], "none", "no plugin: no Health Connect")
	_eq(none.take_link(), "", "no plugin: no link")
	_eq((await none.photo("gallery"))["error"], "no_plugin", "no plugin: no photo picker")
	si.free()


func _links() -> void:
	var si := PhoneStandIn.new()
	var kit := PhoneKit.use(si)
	var got: Array = []
	var signed: Array = []
	var on_link := func(l: String) -> void: got.append(l)
	var on_sign := func(l: String) -> void: signed.append(l)
	Instance.link_received.connect(on_link)
	kit.sign_in_link.connect(on_sign)
	si.links = ["agentoffice://connect?office=https%3A%2F%2Ffc.example.com",
		"dev.agentontheboard.client:/oauth/callback?code=c&state=s", "", "https://fc.agentontheboard.dev/join"]
	for i in 4:
		Instance._notification(NOTIFICATION_APPLICATION_RESUMED)
	Instance.link_received.disconnect(on_link)
	kit.sign_in_link.disconnect(on_sign)
	_eq(got, ["agentoffice://connect?office=https%3A%2F%2Ffc.example.com", "https://fc.agentontheboard.dev/join"],
		"invite links go to the app's invite question")
	_eq(signed, ["dev.agentontheboard.client:/oauth/callback?code=c&state=s"], "the sign-in's link goes to the sign-in only")
	_eq(InviteLink.parse(got[1])["office"], "https://fc.agentontheboard.dev", "a hosted world's /join page names its world")
	si.free()


func _new_sync(si: PhoneStandIn, world: FakeWorld) -> HealthSync:
	PhoneKit.use(si)
	var s := HealthSync.new()
	s.office = OFFICE
	s.file = CFG
	s.send = world.send
	s.send_board = world.board
	add_child(s)
	await get_tree().process_frame
	await get_tree().process_frame
	return s


func _sync() -> void:
	var si := PhoneStandIn.new()
	si.days = PhoneStandIn.sample_days(TODAY)
	var world := FakeWorld.new()
	var s := await _new_sync(si, world)
	_check(s.usable(), "a sport world, with the plugin")
	_eq(s.status, "available", "the status at the start")
	_eq(s.consent(), "", "not asked yet")
	_eq(si.called("healthRead"), 0, "nothing read before the person says yes")
	_eq(world.posts.size(), 0, "nothing sent")
	await s.connect_health()
	_eq(s.consent(), "yes", "yes, once Health Connect allowed it")
	_eq(si.called("healthRead"), 1, "read once")
	_eq(world.posts.size(), 1, "sent once")
	_eq(world.posts[0][1], "/v0/activity", "to the activity API")
	_eq(world.posts[0][2], ActivityApi.body(si.days), "the days, as the server takes them")
	_eq((s.summary.get("streak", {}) as Dictionary).get("days"), 3, "the world's answer is kept")
	_check(s.ok and s.words == "Sent 7 days.", "says what happened (%s)" % s.words)
	await s.opened()
	_eq(world.posts.size(), 1, "opened again soon after: no new sync")
	s.synced_at -= HealthSync.AGAIN_S + 1.0
	await s.opened()
	_eq(world.posts.size(), 2, "opened again later: a new sync")
	await s.sync()
	_eq(world.posts.size(), 3, "Sync now always syncs")
	world.status = 429
	await s.sync()
	_check(not s.ok and s.words == "Sent too often. Try again in 30 s.", "a refusal says why (%s)" % s.words)
	world.status = 200
	si.granted = []
	await s.sync()
	_check(not s.ok and s.words.begins_with("Health Connect no longer lets"), "a permission taken back says so")
	_eq(world.posts.size(), 4, "and sends nothing")
	si.granted = si.wanted.duplicate()
	await s.refresh_status()
	await s.stop()
	_eq(s.consent(), "no", "Stop: the app asks again before it reads")
	_eq(si.called("healthStop"), 1, "Health Connect's permissions go back")
	await s.sync()
	_eq(si.called("healthRead"), 5, "stopped: nothing read")
	await s.delete_all()
	_check(world.deleted, "Delete my activity: the world deletes it")
	_eq(s.words, "Deleted: 7 days and 1 photo. What stays: your coins and XP, and your posts without their text and photo, "
		+ "with the time you posted them, any \"approved\" mark and other people's replies.", "says what went and what stays")
	_eq(si.called("photosClear"), 1, "the photos the app kept go too")
	var cf := ConfigFile.new()
	cf.load(CFG)
	_eq(cf.get_section_keys(OFFICE).has("days"), false, "the app keeps no days in its settings")
	s.queue_free()
	await get_tree().process_frame
	# a world that does not count activity
	world.counts = false
	DirAccess.remove_absolute(ProjectSettings.globalize_path(CFG))
	var s2 := await _new_sync(si, world)
	s2._keep("consent", "yes")
	si.granted = si.wanted.duplicate()
	await s2.sync()
	_eq(s2.words, "This world does not count activity.", "the server says the world counts no activity")
	s2.queue_free()
	si.free()
	await get_tree().process_frame


## Health Connect's failures: plain words, and what Health Connect allows still counts.
func _sync_failures() -> void:
	DirAccess.remove_absolute(ProjectSettings.globalize_path(CFG))
	var si := PhoneStandIn.new()
	si.days = PhoneStandIn.sample_days(TODAY)
	var world := FakeWorld.new()
	var s := await _new_sync(si, world)
	# Health Connect's screen does not open, and nothing is allowed
	si.ask_error = "no_screen"
	await s.connect_health()
	_eq(s.consent(), "", "no screen, nothing allowed: no consent kept")
	_eq(si.called("healthRead"), 0, "and nothing read")
	_eq(s.words, "Health Connect's screen did not open. Try again, or allow Agent Office in Health Connect itself.",
		"says what to do, in plain words")
	# the person allowed it in Health Connect itself: the consent screen lets them through
	si.granted = si.wanted.duplicate()
	await s.connect_health()
	_eq(s.consent(), "yes", "allowed in Health Connect itself: the consent is kept")
	_eq(world.posts.size(), 1, "and the days are sent")
	_check(s.ok and s.words == "Sent 7 days.", "says so (%s)" % s.words)
	# Health Connect fails while reading: no raw words
	si.read_error = "failed"
	await s.sync()
	_check(not s.ok and s.words == "Health Connect did not answer. Try again.", "a failed read, in plain words (%s)" % s.words)
	si.read_error = ""
	for code in ["timeout", "failed", "no_plugin", "an exception's text"]:
		_eq(HealthSync.failed_words({"ok": false, "error": code}), "Health Connect did not answer. Try again.",
			"%s: plain words" % code)
	_eq(HealthSync.failed_words({"error": "unavailable"}), "Health Connect is not on this phone, or it needs an update.",
		"unavailable")
	# Stop says what happens: this world at once, Health Connect's access when the app closes
	await s.stop()
	_check(s.words.begins_with("Stopped: Agent Office reads and sends nothing more for this world.")
		and s.words.contains("when you close the app, for all your worlds") and s.words.contains("open Health Connect"),
		"Stop says exactly what happens (%s)" % s.words)
	# Delete without a connection: nothing deleted, and it says so
	s._keep("consent", "yes")
	world.offline = true
	await s.delete_all()
	_check(not world.deleted and not s.ok, "offline: nothing deleted")
	_eq(s.words, "Not deleted. Check your connection and try again.", "Delete offline: its own words")
	_eq(s.consent(), "yes", "and nothing else changes")
	world.offline = false
	world.status = 429
	await s.delete_all()
	_eq(s.words, "Not deleted: too many tries. Try again in 30 s.", "Delete refused: its own words")
	world.status = 200
	s.queue_free()
	si.free()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(CFG))
	await get_tree().process_frame


func _find(n: Node, want: String) -> Node:
	return n.find_child(want, true, false)


func _text(n: Node) -> String:
	var out := PackedStringArray()
	for c in n.find_children("*", "Label", true, false):
		out.append((c as Label).text)
	for c in n.find_children("*", "Button", true, false):
		out.append((c as Button).text)
	return "\n".join(out)


func _panels() -> void:
	DirAccess.remove_absolute(ProjectSettings.globalize_path(CFG))
	var si := PhoneStandIn.new()
	si.days = PhoneStandIn.sample_days(TODAY)
	var world := FakeWorld.new()
	var s := await _new_sync(si, world)
	var p := ActivityPanel.new()
	_root.add_child(p)
	for i in 4:
		await get_tree().process_frame
	_check(_find(p, "Connect") != null, "first the consent screen")
	_check((_find(p, "Proof") as Button).text == "📸  Add activity" and p.footer.is_ancestor_of(_find(p, "Proof")),
		"which leads on to the form too, from the panel's foot: in sight on every phone")
	_no_proof(p, "the consent screen")
	var said := _text(p)
	for w in ["What the app reads", "What it keeps and sends", "Never your health records", "Nothing runs in the background",
			"Stop at any time", "Delete my activity removes all of it"]:
		_check(said.contains(w), "the consent screen says: %s" % w)
	(_find(p, "Connect") as Button).pressed.emit()
	for i in 10:
		await get_tree().process_frame
	_check(_find(p, "SyncNow") != null and _find(p, "Delete") != null, "then the activity card")
	_no_proof(p, "the activity card")
	_check((_find(p, "Proof") as Button).text == "📸  Add activity" and p.footer.is_ancestor_of(_find(p, "Proof")),
		"what the phone did not record: the lower bar's words, in sight too")
	said = _text(p)
	_check(said.contains("Sent just now.") or said.contains("Sent "), "it says when the days were sent")
	_check(said.contains("🎾 Padel") and said.contains("♥ 131") and said.contains("🚴 Cycling") and said.contains("14.8 km"),
		"the sessions, in the world's kinds")
	_check(said.contains("2 of 4") and said.contains("52 min"), "the world's numbers for the week and today")
	(_find(p, "Delete") as Button).pressed.emit()
	await get_tree().process_frame
	_eq((_find(p, "Delete") as Button).text, "Tap again to delete all", "Delete asks for a second tap")
	_check(not world.deleted, "nothing deleted after one tap")
	(_find(p, "Delete") as Button).pressed.emit()
	for i in 10:
		await get_tree().process_frame
	_check(world.deleted, "the second tap deletes")
	_check(_find(p, "Connect") != null, "and the consent screen is back")
	_check(_find(p, "Settings") != null, "after Stop, Health Connect's own page is offered (Android ends the access when the app closes)")
	(_find(p, "Settings") as Button).pressed.emit()
	_eq(si.called("healthSettings"), 1, "it opens Health Connect's page for the app")
	p.queue_free()
	# no plugin (a computer): proof only
	var s_none := s
	s_none.kit = PhoneKit.use(null)
	var q := ActivityPanel.new()
	_root.add_child(q)
	await get_tree().process_frame
	_check(_text(q).contains("Health Connect on an Android phone") and _find(q, "Proof") != null, "a computer: proof posts")
	_no_proof(q, "My activity on a computer")
	q.queue_free()
	s.queue_free()
	si.free()
	await get_tree().process_frame


## No text of a club's panel has the word "proof": the button that opens it says "Add activity".
func _no_proof(n: Node, what: String) -> void:
	var said := _text(n)
	for c: Control in n.find_children("*", "Control", true, false):
		said += "\n" + c.tooltip_text
	_check(not said.to_lower().contains("proof") and said.length() > 20, "%s: no proof in it (%s)" % [what, said])


## An office that counts activity: "Post proof", as before.
func _proof_in_an_office() -> void:
	var club: Dictionary = Feed.snapshot.duplicate(true)
	var office := club.duplicate(true)
	office["office"]["world"]["theme"] = "office"
	Feed.apply_snapshot(office)
	var s := await _new_sync(null, FakeWorld.new())
	var p := ProofPanel.new()
	_root.add_child(p)
	await get_tree().process_frame
	_eq([p.title, p.subtitle, (_find(p, "Post") as Button).text],
		["📸  Post proof", "Activity your phone did not record. Your team sees it on the board.", "Post proof"], "an office's form")
	_eq(ActivityApi.checker_words({"by": "agent", "agent": "Rosa's Claude"}, true),
		"Here an admin's own AI reads proof photos and their text. It checks a photo mostly within 30 minutes.", "and who reads the photo")
	p.queue_free()
	s.queue_free()
	Feed.apply_snapshot(club)
	await get_tree().process_frame


func _proof_panel() -> void:
	var si := PhoneStandIn.new()
	var world := FakeWorld.new()
	var s := await _new_sync(si, world)
	var img := Image.create(64, 48, false, Image.FORMAT_RGB8)
	img.fill(Color(0.2, 0.6, 0.4))
	var path := ProjectSettings.globalize_path("user://test_phone_proof.jpg")
	img.save_jpg(path)
	si.photo_answer = {"ok": true, "path": path, "width": 64, "height": 48, "bytes": 1000, "source": "gallery"}
	var p := ProofPanel.new()
	_root.add_child(p)
	await get_tree().process_frame
	await get_tree().process_frame
	_eq(world.info_reads, 1, "the panel asks the board who checks photos")
	_eq([p.title, p.subtitle, (_find(p, "Post") as Button).text],
		["📸  Add activity", "What you did, and for how long. Your friends see it on the board.", "Add"], "a club's form has the words of the button that opens it")
	_no_proof(p, "the form")
	_eq((_find(p, "Checker") as Label).text, "A photo is checked in seconds. Without one, a teammate confirms it.",
		"the AI service checks: the form says so")
	_eq(p.kind, "soccer", "a soccer world: soccer first")
	_eq(p.day, ActivityApi.world_today(Feed.office(), Time.get_unix_time_from_system()), "today, in the world's time")
	(_find(p, "Gallery") as Button).pressed.emit()
	for i in 4:
		await get_tree().process_frame
	_check(_find(p, "Photo") != null and not p.photo.is_empty(), "the photo from the gallery shows")
	_eq((_find(p, "Checker") as Label).text, "The check reads the minutes on the photo. The place it was taken is removed.",
		"with a photo: what the check reads")
	p.minutes = 45
	p.kind = "padel"
	(_find(p, "Post") as Button).pressed.emit()
	for i in 4:
		await get_tree().process_frame
	_eq(world.posts[0][1], "/proofs", "the proof goes to the board")
	_eq(si.called("photosClear"), 1, "sent: the photos the plugin prepared go")
	var b: Dictionary = world.posts[0][2]
	_check(b["minutes"] == 45 and b["kind"] == "padel" and Marshalls.base64_to_raw(String(b["image"])) == p.photo,
		"with its minutes, kind and photo")
	_check((_find(p, "State") as Label).text == "Checking the photo…", "first: checking")
	_eq(p.title, "📸  Activity added", "sent")
	_no_proof(p, "what it says once it is sent")
	await get_tree().create_timer(ProofPanel.POLL_S * 2.0 + 1.0).timeout
	for i in 4:
		await get_tree().process_frame
	_eq((_find(p, "State") as Label).text, "Counts: 44 min", "then the check's answer")
	_check(_text(p).contains("The watch shows 44:12"), "with its reason")
	p.queue_free()
	await get_tree().process_frame
	_eq(si.called("photosClear"), 2, "and again when the panel closes")
	# a world with a manager (an admin's own AI): the form says so before the photo; a photo, then Cancel
	world.checker = {"by": "agent", "agent": "Rosa's Claude"}
	var c := ProofPanel.new()
	_root.add_child(c)
	await get_tree().process_frame
	await get_tree().process_frame
	_eq((_find(c, "Checker") as Label).text, "Here an admin's own AI reads the photos and their text. It checks a photo mostly within 30 minutes. Without a photo, a teammate confirms it.",
		"the world's manager: the line before a first photo")
	(_find(c, "Gallery") as Button).pressed.emit()
	for i in 4:
		await get_tree().process_frame
	_check(not c.photo.is_empty(), "a photo for a proof that is not sent")
	_eq((_find(c, "Checker") as Label).text, "Here an admin's own AI reads the photos and their text. It checks a photo mostly within 30 minutes.",
		"and with the photo")
	c.close()
	await get_tree().create_timer(0.5).timeout   # the sheet's closing animation
	await get_tree().process_frame
	_check(not is_instance_valid(c), "Cancel closes the panel")
	_eq(si.called("photosClear"), 3, "cancelled: the prepared photos go too")
	_eq(ProofPanel.photo_words({"ok": false, "error": "timeout"}), "The photo screen did not answer. Try again.",
		"no answer from the photo screen, in plain words")
	_eq(ProofPanel.photo_words({"ok": false, "error": "This phone has no camera app."}), "This phone has no camera app.",
		"the plugin's own words")
	s.queue_free()
	si.free()
	DirAccess.remove_absolute(path)
	await get_tree().process_frame


## The page of the app in a browser (window.agentOffice in client/web/shell.html), in a test's hands.
class PageStandIn:
	extends RefCounted
	var cameras: Array = []   ## each chooser opened: whether it was the camera
	var said: Callable

	func shown(_what: String) -> void:
		pass

	func photo(camera: bool, _bytes: int, _side: int, _pixels: int, to: Callable) -> void:
		cameras.append(camera)
		said = to


## The form is no wider than a small phone, in each of its states: wider, the panel cuts its right edge and moves
## sideways under a finger.
func _proof_fits() -> void:
	var window := get_tree().root.size
	var img := Image.create(96, 128, false, Image.FORMAT_RGB8)
	img.fill(Color(0.2, 0.6, 0.4))
	var was: Variant = Quality._web_pc
	var si := PhoneStandIn.new()
	for screen: Vector2i in [Vector2i(360, 780), Vector2i(320, 568)]:
		get_tree().root.content_scale_size = screen
		get_tree().root.size = screen * 2
		Layout.force(true)
		for app: bool in [true, false]:   # the app, and a phone's browser
			PhoneKit.use(si if app else null)
			WebPage.use(null if app else PageStandIn.new())
			Quality._web_pc = false
			var p := ProofPanel.new()
			_root.add_child(p)
			var where := "%d points wide, %s" % [screen.x, "the app" if app else "a browser"]
			await _fits(p, where + ", no photo yet")
			_check(_find(p, "Camera") != null and _find(p, "Gallery" if app else "Add") != null, where + ": both ways to a photo")
			var chips := _find(p, "Quick").get_children()
			_check(chips.size() == ProofPanel.QUICK.size() and chips.all(func(c: Control) -> bool:
				return is_equal_approx(c.global_position.y, (chips[0] as Control).global_position.y) and c.size.x >= 44.0),
				where + ": the quick minutes on one line, wide enough for a thumb (%s)" % (chips[0] as Control).size)
			p.photo = img.save_jpg_to_buffer(0.85)
			p._preview = ImageTexture.create_from_image(img)
			p.error = "The photo screen did not answer. Try again."
			p.rebuild()
			await _fits(p, where + ", with a photo and an error")
			_check(_find(p, "Remove") != null and _find(p, "Error") != null, where + ": and Remove")
			p.thread = {"id": "t_1", "title": "90 min of padel, Tue 8 Jan", "proof": {"person": "alice", "date": TODAY, "minutes": 90,
				"kind": "padel", "source": "photo", "state": "held"}}
			p.view = "result"
			p.rebuild()
			await _fits(p, where + ", posted")
			p.queue_free()
			await get_tree().process_frame
	PhoneKit.use(null)
	WebPage.use(null)
	Quality._web_pc = was
	si.free()
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	get_tree().root.size = window


func _fits(p: Sheet, what: String) -> void:
	for i in 12:
		await get_tree().process_frame
	_check(p.frame.size.x == get_viewport().get_visible_rect().size.x and p.body.size.x <= p._scroll.size.x and p.footer.get_combined_minimum_size().x <= p._scroll.size.x,
		"%s: nothing is cut at the right edge (%d, %d of %d points)" % [what, p.body.size.x, p.footer.get_combined_minimum_size().x, p._scroll.size.x])


## The form in a browser: the browser's own chooser gives the photo, made to fit by the page.
func _proof_in_browser() -> void:
	PhoneKit.use(null)
	var world := FakeWorld.new()
	var s := await _new_sync(null, world)
	var page := PageStandIn.new()
	WebPage.use(page)
	var was: Variant = Quality._web_pc
	Quality._web_pc = true
	var p := ProofPanel.new()
	_root.add_child(p)
	await get_tree().process_frame
	await get_tree().process_frame
	_check(_text(p).contains("No photo yet"), "a computer's browser: no photo yet")
	_check(_find(p, "Camera") == null and _find(p, "File") == null and _find(p, "Gallery") == null, "one way to add one")
	for c: Control in _find(p, "Quick").get_children():
		_check(c.size.x >= c.size.y + 4.0, "a quick minute's button is wider than it is high: a round one is drawn with a line down its middle (%s)" % c.size)
	var add := _find(p, "Add") as Button
	_eq(add.text, "🖼️  Add a photo", "Add a photo")
	add.pressed.emit()
	_eq(page.cameras, [false], "the browser's chooser opens within the click")
	await get_tree().process_frame
	_check(not (_find(p, "Post") as Button).disabled and not (_find(p, "Add") as Button).disabled,
		"a person who cancels the chooser finds the form as it was")
	(_find(p, "Add") as Button).pressed.emit()
	page.said.call(["working"])
	await get_tree().process_frame
	_check(_text(p).contains("Making the photo smaller…"), "a photo was chosen: a short word")
	_check((_find(p, "Post") as Button).disabled and (_find(p, "Add") as Button).disabled, "and the buttons wait")
	var img := Image.create(96, 128, false, Image.FORMAT_RGB8)
	img.fill(Color(0.2, 0.6, 0.4))
	var jpeg := img.save_jpg_to_buffer(0.85)
	page.said.call([jpeg])
	await get_tree().process_frame
	_check(_find(p, "Photo") != null and p.photo == jpeg, "the photo shows, and stays as the page made it")
	_check(not (_find(p, "Post") as Button).disabled and _find(p, "Remove") != null, "it can be sent, or removed")
	# another file that is no photo: the one before stays, with a word
	(_find(p, "Add") as Button).pressed.emit()
	page.said.call(["working"])
	await get_tree().process_frame
	_check(_text(p).contains("Making the photo smaller…"), "a word for the second one too")
	page.said.call(["unreadable"])
	await get_tree().process_frame
	_eq((_find(p, "Error") as Label).text, "This file is not a photo the app can read (JPEG or PNG).", "a file that is no photo")
	_check(p.photo == jpeg and _find(p, "Photo") != null, "the photo before it is still there")
	# a small PNG goes as it is
	var png := img.save_png_to_buffer()
	page.said.call([png])
	await get_tree().process_frame
	_check(p.photo == png and _find(p, "Error") == null, "a PNG that fits stays a PNG, and the word goes")
	(_find(p, "Post") as Button).pressed.emit()
	for i in 4:
		await get_tree().process_frame
	_check(Marshalls.base64_to_raw(String((world.posts[0][2] as Dictionary)["image"])) == png, "it goes to the board as in the other apps")
	p.queue_free()
	await get_tree().process_frame
	# a phone's browser: the camera too (Chrome's chooser on Android shows photos, and no camera); closed meanwhile
	Quality._web_pc = false
	var q := ProofPanel.new()
	_root.add_child(q)
	await get_tree().process_frame
	(_find(q, "Camera") as Button).pressed.emit()
	_eq(page.cameras.back(), true, "a phone's browser: its camera")
	_check(_find(q, "Add") != null, "and its photos")
	q.queue_free()
	await get_tree().process_frame
	page.said.call([jpeg])
	await get_tree().process_frame
	_check(not is_instance_valid(q), "a photo that comes after the panel closed goes nowhere")
	Quality._web_pc = was
	WebPage.use(null)
	s.queue_free()
	await get_tree().process_frame


## A posted activity that waits for somebody's Approve: who is alone in the club reads how to get one, and nobody else does.
func _nobody_to_approve() -> void:
	var all: Dictionary = Feed.snapshot.duplicate(true)
	var alone := all.duplicate(true)
	alone["people"] = (all["people"] as Array).filter(func(x: Dictionary) -> bool:
		return String(x["id"]) == OfficeActions.me() or String(x.get("kind", "human")) == "agent")
	for c: Array in [["alone", alone, "held", true], ["with others", all, "held", false], ["alone", alone, "approved", false]]:
		Feed.apply_snapshot((c[1] as Dictionary).duplicate(true))
		var p := ProofPanel.new()
		p.view = "result"
		p.thread = {"title": "45 min of padel", "proof": {"state": c[2], "minutes": 45, "held_reason": "No photo: it counts when a teammate approves it."}}
		_root.add_child(p)
		await get_tree().process_frame
		_eq(_text(p).contains("Invite a friend, and they can approve it."), c[3], "%s, %s: the words to invite a friend" % [c[0], c[2]])
		p.queue_free()
		await get_tree().process_frame
	Feed.apply_snapshot(all)


## A phone's photo from a file on a computer: it stands upright, however the phone was held (EXIF, 1 to 8).
func _proof_from_file() -> void:
	var up := Image.create(6, 4, false, Image.FORMAT_RGB8)   # the picture as a person sees it: every pixel its own colour
	for y in 4:
		for x in 6:
			up.set_pixel(x, y, Color8(x * 40, y * 60, 7))
	# where the phone stores the pixel a person sees at (x, y), by the EXIF standard
	var stored := {
		1: func(x: int, y: int) -> Vector2i: return Vector2i(x, y), 2: func(x: int, y: int) -> Vector2i: return Vector2i(5 - x, y),
		3: func(x: int, y: int) -> Vector2i: return Vector2i(5 - x, 3 - y), 4: func(x: int, y: int) -> Vector2i: return Vector2i(x, 3 - y),
		5: func(x: int, y: int) -> Vector2i: return Vector2i(y, x), 6: func(x: int, y: int) -> Vector2i: return Vector2i(y, 5 - x),
		7: func(x: int, y: int) -> Vector2i: return Vector2i(3 - y, 5 - x), 8: func(x: int, y: int) -> Vector2i: return Vector2i(3 - y, x),
	}
	for held: int in stored:
		var img := Image.create(6 if held < 5 else 4, 4 if held < 5 else 6, false, Image.FORMAT_RGB8)
		for y in 4:
			for x in 6:
				img.set_pixelv((stored[held] as Callable).call(x, y), up.get_pixel(x, y))
		ProofPhoto.upright(img, held)
		_check(img.get_size() == up.get_size() and img.get_data() == up.get_data(), "orientation %d stands upright" % held)
	var photo := Image.create(64, 48, false, Image.FORMAT_RGB8)
	photo.fill(Color(0.2, 0.6, 0.4))
	var jpeg := photo.save_jpg_to_buffer(0.85)
	_eq(ProofPhoto.orientation(jpeg), 1, "no EXIF: as it is stored")
	_eq(ProofPhoto.orientation("a text".to_utf8_buffer()), 1, "no JPEG at all")
	for held in range(1, 9):
		_eq([ProofPhoto.orientation(_with_exif(jpeg, held, false)), ProofPhoto.orientation(_with_exif(jpeg, held, true))],
			[held, held], "EXIF in both byte orders: %d" % held)
	var whole := _with_exif(jpeg, 6, false)
	for cut in [8, 14, 20, 24, 30, 40]:   # a file that breaks off in its EXIF
		_check(ProofPhoto.orientation(whole.slice(0, cut)) == 1, "cut after %d bytes" % cut)
	var p := ProofPanel.new()
	_root.add_child(p)
	await get_tree().process_frame
	p._take(whole, "file")
	var sent := Image.new()
	_check(sent.load_jpg_from_buffer(p.photo) == OK and sent.get_size() == Vector2i(48, 64), "a photo held upright is sent upright")
	_eq(ProofPhoto.orientation(p.photo), 1, "and without EXIF")
	p.queue_free()
	await get_tree().process_frame


## `jpeg` with a camera's EXIF: its maker and how the phone was held.
static func _with_exif(jpeg: PackedByteArray, held: int, little: bool) -> PackedByteArray:
	var t := StreamPeerBuffer.new()
	t.big_endian = not little
	t.put_data((("II" if little else "MM")).to_ascii_buffer())
	t.put_u16(42)
	t.put_u32(8)
	t.put_u16(2)
	t.put_u16(0x010f)   # the maker, 4 bytes in place
	t.put_u16(2)
	t.put_u32(4)
	t.put_data("Cam1".to_ascii_buffer())
	t.put_u16(0x0112)   # the orientation
	t.put_u16(3)
	t.put_u32(1)
	t.put_u16(held)
	t.put_u16(0)
	t.put_u32(0)
	var exif := "Exif".to_ascii_buffer() + PackedByteArray([0, 0]) + t.data_array
	return jpeg.slice(0, 2) + PackedByteArray([0xff, 0xe1, (exif.size() + 2) >> 8, (exif.size() + 2) & 0xff]) + exif + jpeg.slice(2)


## About on Android: the plugin's libraries and their licences.
func _about() -> void:
	var si := PhoneStandIn.new()
	PhoneKit.use(si)
	var about := AboutPanel.new()
	_root.add_child(about)
	await get_tree().process_frame
	_check(_text(about).contains("Android libraries"), "About lists the Android libraries on Android")
	about.queue_free()
	var text := FileAccess.get_file_as_string(AboutPanel.ANDROID_LICENCES)
	_check(text.contains("Health Connect") and text.contains("BSD 3-Clause") and text.contains("MIT License"),
		"with their licences")
	PhoneKit.use(null)
	var plain := AboutPanel.new()
	_root.add_child(plain)
	await get_tree().process_frame
	_check(not _text(plain).contains("Android libraries"), "not on a computer")
	plain.queue_free()
	si.free()
	await get_tree().process_frame
