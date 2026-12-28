# SPDX-License-Identifier: Apache-2.0
extends Node
## A menu switch changes visible text on the running world, including custom-drawn
## padel controls, with the same people, camera and wallet. Tests keep settings in memory.
const MainScript := preload("res://app/main.gd")
const Text := preload("res://app/ui/strings_he.gd")
var _checks := 0
var _failed := 0


func _check(value: bool, what: String) -> void:
	_checks += 1
	if not value:
		_failed += 1
		print("FAIL: ", what)


func _ready() -> void:
	OS.low_processor_usage_mode_sleep_usec = 0
	var initial := TranslationServer.get_locale()
	_check(WebPage.parse_query("?lang=he&world=garden&shop=squishies") == {"lang":"he","world":"garden","shop":"squishies"}, "valid local link")
	for toy: String in ["mochi", "boba"]:
		_check(WebPage.parse_query("?shop=" + toy) == {"shop": toy}, "free local example " + toy)
		_check(WebPage.parse_query("?shop=" + toy, true).is_empty(), "no sample link on hosted play")
	_check(WebPage.parse_query("?lang=xx&shop=buy").is_empty(), "unknown languages and actions are ignored")
	_check(WebPage.parse_query("?garden-home=1&lang=he") == {"garden-home":"1","lang":"he"}, "local save picker")
	var hosted := WebPage.parse_query("?lang=he&shop=squishies&world=school&garden-home=1", true)
	_check(hosted == {"lang":"he"} and WebPage.query_of(hosted) == "?lang=he", "a hosted link keeps only language")
	var patterns := RegEx.new()
	patterns.compile("\\{[0-9WLSR]+\\}|%[-.0-9]*[sdf]")
	for key: String in Text.TEXT:
		_check(_fields(patterns, key) == _fields(patterns, Text.TEXT[key]), "unchanged format fields in " + key)
	Bench.args["lang"] = "he"
	var has_school := FileAccess.file_exists("res://demo/school.json")
	if has_school:
		await _garden_start()
	for kind in ["school", "padel", "garden", "marina"]:
		if has_school or kind not in ["school", "garden"]:
			await _world(kind)
	_check(TranslationServer.get_locale() == initial, "leaving restores the original locale")
	for kind in ["soccer", "office"]:
		Hebrew.enter(kind)
		_check(not Hebrew.active and not Hebrew.enabled and TranslationServer.translate("Shop") == "Shop", "no changed screens in " + kind)
	print("test_world_hebrew: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _fields(re: RegEx, source: String) -> Array:
	var results := []
	for part in re.search_all(source):
		results.append(part.get_string())
	results.sort()
	return results


func _garden_start() -> void:
	var app: Node = MainScript.new()
	app.autostart = false
	add_child(app)
	await get_tree().process_frame
	app.start(WebPage.parse_query("?garden-home=1&lang=he"), true)
	_check(app._garden_home != null and Hebrew.enabled and app._office == null, "a local link can open the Hebrew garden picker")
	app._hide_gardens()
	app.queue_free()
	await get_tree().process_frame


func _padel_messages() -> void:
	var game := PadelGame.new()
	game.words = "padel"
	var sim := game.sim
	sim.text_of = game.world_text
	sim.bet = 0
	sim.ghost = true
	sim.new_match("cpu", {"name": "Olive"}, {"name": "Bob"}, {}, {})
	sim._end_match(-1)
	var display := PadelHud.new()
	for event: Array in sim.fx:
		display.play_fx(event)
	var hello := display._ticker_q[0]
	var result := display._ticker_q[1]
	_check(hello.contains("המחשב") and hello.contains("ידידות"), "computer opponent and friendly match greeting")
	_check(result.contains("Olive") and result.contains("Bob") and result.contains("כל הכבוד"), "winner and runner-up in a Hebrew sentence")
	_check(display.bubbles[0].text == "יששש!", "the celebration uses the current language")
	for word: String in PadelSim.HIT_WORDS + PadelSim.SMASH_WORDS + ["GO!", "MATCH POINT", "2 bounces", "lob~", "bye!", "CAFFEINE!!", "*faints*"]:
		display.play_fx(["b", word, 0, 0, 0])
		_check(WorldWords.is_rtl(display.bubbles.back().text), "court bubble " + word)
	display.free()
	game.free()


func _world(kind: String) -> void:
	var app: Node = MainScript.new()
	app.autostart = false
	add_child(app)
	await get_tree().process_frame
	app.start({"world":kind}, false)
	var until := Time.get_ticks_msec() + 135000
	while Time.get_ticks_msec() < until:
		await get_tree().process_frame
		if app._hud != null and app._office != null and app._office.people_in():
			break
	var hud: WorldHud = app._hud
	if hud == null:
		_check(false, "world opened " + kind)
		app.queue_free()
		return
	var school := kind in ["school", "garden"]
	for loading in ["Preparing the view…", "Meeting the team…", "First visit · Preparing graphics…",
			"Getting everyone ready…", "Getting the court ready…"]:
		_check(WorldWords.is_rtl(TranslationServer.translate(loading)), "loading, " + loading)
	var activities := SchoolWorld.LIFE_LINES if school else WorldWords.LIFE_LINES
	for key: String in activities:
		if not key.begins_with("soccer_"):
			var words := WorldWords.life_line(key, ["Lia", "מיה"], activities)
			_check(WorldWords.is_rtl(words) and not words.contains("{0}"), "local activity, " + key)
	if not school:
		for place in ["warmup", "clubhouse", "stands", "leave", "wake", "laugh", "doze"]:
			for words: String in Athletes.lines("padel", place):
				_check(words.to_lower() == words.to_upper() or Text.TEXT.has(words),
					"padel speech, " + words)
	_check(Hebrew.active and Hebrew.enabled and TranslationServer.get_locale() == "he", "Hebrew starts in " + kind)
	_check(TranslationServer.translate("Menu") == "תפריט" and TranslationServer.translate("Shop") == "חנות", "labels")
	_check(hud.root.layout_direction == Control.LAYOUT_DIRECTION_LTR, "projected targets retain their physical positions")
	if hud._menu_btn != null:
		_check(hud._menu_btn.get_global_rect().encloses(hud._menu_dot.get_global_rect()),
			"new activity dot on the menu in %s %s %s" % [kind, hud._menu_btn.get_global_rect(), hud._menu_dot.get_global_rect()])
	var viewer := OfficeActions.me()
	_check(Ui.ago_text(600) == "לפני 10 דק׳" or Ui.ago_text(600) == "לפני 10 דקות", "a relative time in Hebrew " + Ui.ago_text(600))
	_check(NamePills.state_words("offline").contains("לא מחובר"), "player availability")
	_check(WorldWords.is_rtl(ProofWaits.what({"minutes": 25, "kind": "padel"})), "exercise name and minutes")
	var message := hud._pill_words("🎥  Following %s · tap here to let go", "Lia")
	_check(message.contains("Lia") and message.contains("מעקב") and not message.contains("tap"), "following a player")
	var score := Feed.score(viewer).duplicate(true)
	var who := String(Feed.person(viewer).name)
	var world: Node = app._office
	var camera := hud._camera()
	_check(camera != null, "active world camera")
	if camera != null:
		for view in camera.views:
			_check(WorldWords.is_rtl(camera.view_name(view)), "Hebrew view label for %s in %s" % [view, kind])
	if school:
		_check(Squishies.available(), "squishies in both school rooms")
		_check(SchoolFeed.day_words().contains("יום") or SchoolFeed.day_words().begins_with("שבת"), "calendar on the board")
		_check(hud.kind_name() == ("גן הפרפרים" if kind == "garden" else "כיתה"), "room name")
		var tasks := SchoolFeed.tasks()
		_check(not tasks.is_empty() and WorldWords.is_rtl(tasks[0].title), "local tasks are Hebrew")
		OfficeActions.local = false
		var original := String(Feed.snapshot.tasks.today[0].title)
		_check(SchoolFeed.tasks()[0].title == original, "teacher-authored text is unchanged")
		OfficeActions.local = true
	else:
		_check(not Squishies.available(), "no school shelf in a sports club")
		var court := hud._pill_words("🔍  %s · tap here to go back", Hebrew.say("Centre court"))
		_check(court.contains("מגרש מרכזי") and court.contains("לחזרה"), "court close-up")
		var won := LiveScore._points(PadelTimeline.new(), 0, {"moment":{"kind":"point"}, "score":{"points":[4, 1]}})
		_check(won == "משחקון", "live point caption")
		_check(ClubLife.card_line(viewer).contains("חדות"), "player practice rating")
		_check(TranslationServer.translate("Pick an opponent") == "בחירת יריב", "padel challenge")
		_check(WorldWords.is_rtl(PadelGame.how_to_play(true, true)), "touch instruction")
		_check(WorldWords.is_rtl(PadelOffice.stake_text(5)) or PadelOffice.stake_text(5).contains("לכל צד"), "padel coins")
		_check(WorldWords.is_rtl(WorldFeed.minutes(68)), "activity minutes")
		_check(WorldWords.club_of("You chose %s's AI.", "padel", [WorldWords.name_in("Sally")]).contains("Sally"), "mixed player name in a club sentence")
		_padel_messages()
		for lines in WorldWords.PADEL_LINES.values():
			for line: String in lines:
				_check(Hebrew.say(line) != line, "match commentary " + line)
	hud.open_panel("menu")
	await get_tree().process_frame
	var menu := hud._panel as MenuPanel
	if menu != null:
		for use_he in [false, true]:
			var row := menu.body.get_child(0) as Control
			var down := InputEventMouseButton.new()
			down.button_index = MOUSE_BUTTON_LEFT
			down.pressed = true
			row.gui_input.emit(down)
			await get_tree().process_frame
			_check(Hebrew.enabled == use_he, "toggling from the first menu row in " + kind)
			_check(AppSettings.get_value("language", "school_and_padel", "") == ("he" if use_he else "en"), "device setting saved")
			_check(TranslationServer.translate("Menu") == ("תפריט" if use_he else "Menu"), "switch takes effect immediately")
			_check(app._office == world and Feed.score(viewer) == score and OfficeActions.me() == viewer and Feed.person(viewer).name == who, "same player and room")
	else:
		_check(false, "menu in " + kind)
	hud.close_panel()
	app._leave_office()
	if kind == "garden":
		_check(app._garden_home != null and Hebrew.enabled, "the garden library keeps the garden language")
		app._hide_gardens()
	app.queue_free()
	await get_tree().process_frame
	await get_tree().process_frame
	_check(not Hebrew.enabled and TranslationServer.translate("Menu") == "Menu", "other worlds use their own text")
