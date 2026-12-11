extends Node
## Checks the graphics levels (Quality) and Auto's rule (QualityAuto): steady frames, a busy computer's short stalls
## and 60 fps on a 120 Hz screen never step down; many missed frames step down after two bad windows, then again; a
## level that was too slow is not tried again for 5 minutes, and for twice as long each time it is too slow again;
## back up after 30 s of quiet, at most once a minute; a pause and the start's hold start afresh. Then what
## each level draws: the office's effects (EveningCycle's Environment, and on a change), anti-aliasing, the 3D scale
## per screen (and in a computer's browser), where Auto starts, depth of field in TV mode, the menu's words and the
## bench's report.
## A scene, not a --script run: it uses the app's autoloads (Bench, Quality). After an import:
##   Godot --headless --path client res://tests/test_quality.tscn      (TEST_VERBOSE=1 prints every check)

const HZ120 := 1000.0 / 120.0

var checks := 0
var failed := 0
var verbose := OS.get_environment("TEST_VERBOSE") == "1"


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)
	elif verbose:
		print("ok: ", what)


## Feeds `seconds` of frames from `t0`: `ms(i)` gives frame i's time. Returns [the time at the end, the changes
## as [time, level]].
func run(a: QualityAuto, t0: float, seconds: float, ms: Callable) -> Array:
	var t := t0
	var changes: Array = []
	var i := 0
	while t < t0 + seconds:
		var f: float = ms.call(i)
		t += f / 1000.0
		var to := a.feed(f, HZ120, t)
		if not to.is_empty():
			changes.append([t, to])
		i += 1
	return [t, changes]


func _ready() -> void:
	_rule()
	await _levels()
	print("test_quality: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)


func _rule() -> void:
	var steady := func(_i: int) -> float: return HZ120
	# a busy computer: one frame in a hundred takes 60 ms (the 1% lows of decision 31)
	var stalls := func(i: int) -> float: return 60.0 if i % 100 == 99 else HZ120
	var half := func(_i: int) -> float: return 1000.0 / 60.0   # 60 fps on a 120 Hz screen: no frame misses
	var slow := func(_i: int) -> float: return 1000.0 / 30.0   # 30 fps: every frame misses (over 25 ms)
	var a := QualityAuto.new("high")
	var r := run(a, 0.0, 300.0, steady)
	check((r[1] as Array).is_empty() and a.level == "high", "steady 120 fps for 5 minutes: high stays")
	a = QualityAuto.new("high")
	r = run(a, 0.0, 300.0, half)
	check((r[1] as Array).is_empty() and a.level == "high",
		"60 fps on a 120 Hz screen for 5 minutes: high stays (a faster screen counts as 60 Hz; got %s)" % [r[1]])
	a = QualityAuto.new("high")
	r = run(a, 0.0, 300.0, func(i: int) -> float: return 1000.0 / 45.0 if i % 2 == 0 else 1000.0 / 90.0)
	check((r[1] as Array).is_empty() and a.level == "high", "45 to 90 fps on a 120 Hz screen: high stays (got %s)" % [r[1]])
	a = QualityAuto.new("high")
	r = run(a, 0.0, 300.0, stalls)
	check((r[1] as Array).is_empty() and a.level == "high", "1 %% of frames at 60 ms for 5 minutes: high stays (got %s)" % [r[1]])

	# every frame misses: two bad windows (8 s) step down to medium, then 3 s to settle and 8 s more to low
	a = QualityAuto.new("high")
	r = run(a, 0.0, 60.0, slow)
	var ch: Array = r[1]
	check(ch.size() == 2, "30 fps on a 120 Hz screen: two steps down in a minute (got %s)" % [ch])
	if ch.size() == 2:
		check(ch[0][1] == "medium" and float(ch[0][0]) >= 8.0 and float(ch[0][0]) <= 9.0,
			"first step: medium after two 4 s windows (at %.2f s)" % ch[0][0])
		check(ch[1][1] == "low" and float(ch[1][0]) - float(ch[0][0]) >= 11.0 and float(ch[1][0]) - float(ch[0][0]) <= 12.5,
			"second step: low 3 s + 8 s later (%.2f s)" % (float(ch[1][0]) - float(ch[0][0])))
	check(a.level == "low", "still missing at low: low stays")
	# quiet again at low (from minute 1): up to medium only after its 5-minute block ends, then high a minute later
	var low_at := float(ch[1][0]) if ch.size() == 2 else 20.0
	var high_off := float(ch[0][0]) if ch.size() == 2 else 8.0
	r = run(a, float(r[0]), 600.0, steady)
	ch = r[1]
	check(ch.size() == 2, "quiet for 10 minutes: back up twice (got %s)" % [ch])
	if ch.size() == 2:
		check(ch[0][1] == "medium" and float(ch[0][0]) >= low_at + 300.0 and float(ch[0][0]) <= low_at + 305.0,
			"medium again when its 5-minute block ends (at %.1f s, blocked from %.1f s)" % [ch[0][0], low_at])
		check(ch[1][1] == "high" and float(ch[1][0]) >= high_off + 300.0 and float(ch[1][0]) - float(ch[0][0]) >= 60.0,
			"high a minute or more after medium (at %.1f s)" % ch[1][0])

	# one bad window, then good ones: no step (it takes two in a row)
	a = QualityAuto.new("high")
	var t := 0.0
	r = run(a, t, 4.6, slow)
	r = run(a, float(r[0]), 30.0, steady)
	check((r[1] as Array).is_empty() and a.level == "high", "a single bad window: no step")
	# a bad window, a pause (the window went to the back), a bad window: no step (the pause starts afresh)
	a = QualityAuto.new("high")
	r = run(a, 0.0, 4.6, slow)
	a.pause()
	r = run(a, float(r[0]) + 20.0, 4.6, slow)
	check((r[1] as Array).is_empty() and a.level == "high", "bad window, pause, bad window: no step")
	# a level the person sets: Auto goes on from it and waits 3 s
	a = QualityAuto.new("high")
	a.set_level("low", 10.0)
	check(a.level == "low", "set_level: low")
	r = run(a, 10.0, 2.5, slow)
	check((r[1] as Array).is_empty(), "the first 3 s after a change do not count")
	# up from low after 30 s of quiet (nothing blocked), not before
	a = QualityAuto.new("low")
	r = run(a, 0.0, 31.0, steady)
	check((r[1] as Array).is_empty(), "low: no step up in the first 31 s")
	r = run(a, float(r[0]), 4.0, steady)
	check((r[1] as Array).size() == 1 and a.level == "medium", "low: up to medium after 30 s of quiet (got %s)" % [r[1]])
	# the first 15 s after the office's people are in do not count (hold), then the rule goes on as usual
	a = QualityAuto.new("high")
	a.hold(15.0)
	r = run(a, 0.0, 14.5, slow)
	check((r[1] as Array).is_empty() and a.level == "high", "slow frames during the hold: no step (got %s)" % [r[1]])
	r = run(a, float(r[0]), 12.0, slow)
	var after_hold: Array = r[1]
	check(after_hold.size() == 1 and float(after_hold[0][0]) >= 23.0 and float(after_hold[0][0]) <= 24.5,
		"after the hold: medium two 4 s windows later (got %s)" % [after_hold])
	# a level too slow again waits twice as long: medium drops (5 minutes), comes back, drops again (10 minutes)
	a = QualityAuto.new("medium")
	r = run(a, 0.0, 12.0, slow)
	var first_drop: Array = r[1]
	r = run(a, float(r[0]), 330.0, steady)   # ends before medium could step on up to high
	var back: Array = r[1]
	check(first_drop.size() == 1 and back.size() == 1 and String(back[0][1]) == "medium"
		and float(back[0][0]) - float(first_drop[0][0]) <= 305.0, "medium back after its first 5-minute wait (got %s, %s)" % [first_drop, back])
	r = run(a, float(r[0]), 12.0, slow)
	var second_drop: Array = r[1]
	r = run(a, float(r[0]), 900.0, steady)
	var back2: Array = r[1]
	check(second_drop.size() == 1 and String(second_drop[0][1]) == "low", "medium too slow again: low (got %s)" % [second_drop])
	if second_drop.size() == 1 and back2.size() >= 1:
		var waited := float(back2[0][0]) - float(second_drop[0][0])
		check(String(back2[0][1]) == "medium" and waited >= 600.0 and waited <= 605.0,
			"the second time, medium waits 10 minutes (waited %.1f s)" % waited)
	else:
		check(false, "the second time, medium comes back after 10 minutes (got %s)" % [back2])
	# misses on a 60 Hz screen (a phone): 26 ms frames miss (over 1.5 intervals), 20 ms ones do not
	a = QualityAuto.new("high")
	var tt := 0.0
	var steps := ""
	for i in 1200:
		tt += 0.02
		steps += a.feed(20.0, 1000.0 / 60.0, tt)
	check(steps.is_empty(), "60 Hz screen, 20 ms frames (under 1.5 intervals): no step")
	for i in 1200:
		tt += 0.026
		steps += a.feed(26.0, 1000.0 / 60.0, tt)
	check(steps == "mediumlow", "60 Hz screen, 26 ms frames: down to medium, then low (got '%s')" % steps)

	# a computer's browser keeps Auto's blocks across visits: medium too slow at 100 s (Unix 1000 s), the next visit
	# starts at low 60 s later (Unix 1072 s, another clock) and does not try medium before its block ends
	a = QualityAuto.new("medium")
	a.hold(88.0)
	r = run(a, 88.0, 12.5, slow)
	var drop_at := float((r[1] as Array)[0][0]) if (r[1] as Array).size() == 1 else -1.0
	check(drop_at > 0.0 and a.level == "low", "a slow visit: medium down to low (got %s)" % [r[1]])
	var kept := a.saved_blocks(float(r[0]), 1000.0 + float(r[0]) - 100.0)
	var until_unix := float(kept.get("medium", [0.0, 0])[0])
	check(kept.has("medium") and int(kept["medium"][1]) == 1 and absf(until_unix - (1000.0 + drop_at - 100.0 + 300.0)) < 0.5,
		"saved: medium blocked for 5 minutes from the drop, one strike (got %s)" % [kept])
	var b := QualityAuto.new("low")
	b.restore_blocks(kept, 5.0, until_unix - 240.0)   # the next visit: 4 minutes of the block left
	r = run(b, 5.0, 200.0, steady)
	check((r[1] as Array).is_empty() and b.level == "low", "the next visit: no medium while its block lasts (got %s)" % [r[1]])
	r = run(b, float(r[0]), 60.0, steady)
	check((r[1] as Array).size() == 1 and b.level == "medium" and float((r[1] as Array)[0][0]) >= 245.0,
		"the next visit: medium when the saved block ends (got %s)" % [r[1]])
	r = run(b, float(r[0]), 12.5, slow)
	r = run(b, float(r[0]), 400.0, steady)
	check(b.level == "low", "the next visit: medium too slow again waits 10 minutes, the count kept (got %s)" % [r[1]])
	var c := QualityAuto.new("low")
	c.restore_blocks({"medium": [0.0, 1], "high": ["x", {}], 7: [1.0, 1], "low": [1.0], "x": 3}, 0.0, 5000.0)
	r = run(c, 0.0, 40.0, steady)
	check(c.level == "medium", "an ended block and broken entries block nothing (got %s)" % [r[1]])
	var d := QualityAuto.new("low")
	d.restore_blocks({"medium": [1e12, 1]}, 0.0, 5000.0)   # a clock far off: at most an hour
	r = run(d, 0.0, 3590.0, steady)
	check(d.level == "low", "a saved block lasts at most an hour")
	r = run(d, float(r[0]), 60.0, steady)
	check(d.level == "medium", "after an hour medium is tried again (got %s)" % [r[1]])


func _levels() -> void:
	check(Quality.mode in Quality.MODES, "the mode is one of the four (got %s)" % Quality.mode)
	check(Quality.level in QualityAuto.LEVELS, "the level is one of the three")
	var was := Quality.level
	# the scale per screen: pixels per point over the level's
	check(is_equal_approx(Quality.scale_for("high", 2.0), 1.0), "high on a Retina screen: full resolution")
	check(is_equal_approx(Quality.scale_for("medium", 2.0), 0.75), "medium on a Retina screen: 0.75")
	check(is_equal_approx(Quality.scale_for("low", 2.0), 0.5), "low on a Retina screen: 0.5 (1 pixel per point, as the web)")
	check(is_equal_approx(Quality.scale_for("high", 3.0), 2.0 / 3.0), "high on a 3x phone: 2 pixels per point")
	check(is_equal_approx(Quality.scale_for("low", 3.0), 0.4), "low on a 3x phone: no lower than 0.4")
	check(is_equal_approx(Quality.scale_for("low", 1.0), 1.0), "any level on a 1x screen: full resolution")
	# a computer's browser (decision 92): medium and high draw the screen's own pixels, low keeps 1 pixel per point
	check(is_equal_approx(Quality.scale_for("medium", 2.0, true), 1.0), "a browser, medium on a 2x screen: full resolution")
	check(is_equal_approx(Quality.scale_for("high", 2.0, true), 1.0), "a browser, high on a 2x screen: full resolution")
	check(is_equal_approx(Quality.scale_for("low", 2.0, true), 0.5), "a browser, low on a 2x screen: 0.5 (for a slow computer)")
	check(is_equal_approx(Quality.scale_for("medium", 1.5, true), 1.0), "a browser, medium on a 1.5x screen: full resolution")
	check(is_equal_approx(Quality.scale_for("medium", 3.0, true), 2.0 / 3.0), "a browser, medium on a 3x screen: 2 pixels per point")
	# MSAA by renderer: none on Forward+ (TAA) and at the Mobile renderer's low (FXAA); 4x at high, else 2x (the
	# browsers too: a computer's medium draws the screen's own pixels with 2x)
	var msaa := func(l: String, method: String) -> int: return Quality.msaa_for(l, method)
	check(msaa.call("high", "forward_plus") == Viewport.MSAA_DISABLED, "Forward+: no MSAA (TAA)")
	check(msaa.call("low", "mobile") == Viewport.MSAA_DISABLED and msaa.call("medium", "mobile") == Viewport.MSAA_2X
		and msaa.call("high", "mobile") == Viewport.MSAA_4X, "Mobile: none at low (FXAA), 2x at medium, 4x at high")
	check(msaa.call("low", "gl_compatibility") == Viewport.MSAA_2X and msaa.call("medium", "gl_compatibility")
		== Viewport.MSAA_2X and msaa.call("high", "gl_compatibility") == Viewport.MSAA_4X,
		"Compatibility (the browsers): 2x at low and medium, 4x at high")
	# where Auto starts without a saved level
	check(Quality.start_level(false, false, false) == "high", "Auto starts high on a computer")
	check(Quality.start_level(true, false, false) == "low", "Auto starts low on a phone")
	check(Quality.start_level(false, true, true) == "medium", "Auto starts medium in a computer's browser")
	check(Quality.start_level(false, true, false) == "low", "Auto starts low in a phone's browser")
	check(Quality.start_level(true, true, true) == "low", "Auto starts low with --phone in a browser")
	check(not Quality.web_computer(), "this run is not a browser")
	# a computer's browser, or a phone's or a tablet's: the user agent, a touchscreen and the client hints
	check(Quality.browser_is_computer("macos", false, "macOS"), "Chrome on a Mac: a computer")
	check(not Quality.browser_is_computer("macos", true, ""), "Safari on an iPad (a Mac's user agent, a touchscreen): a tablet")
	check(Quality.browser_is_computer("windows", true, "Windows"), "a Windows laptop with a touchscreen: a computer")
	check(Quality.browser_is_computer("linuxbsd", false, "Linux"), "Chrome on Linux: a computer")
	check(not Quality.browser_is_computer("linuxbsd", true, "Android"), "Chrome on a big Android tablet (a desktop user agent): a tablet")
	check(not Quality.browser_is_computer("linuxbsd", false, "mobile Linux"), "client hints that say mobile: not a computer")
	check(not Quality.browser_is_computer("android", false, ""), "Android: a phone")
	check(not Quality.browser_is_computer("ios", true, ""), "an iPhone: a phone")
	# what stops Auto's judging: in the apps a window in the back, in a browser only a hidden page
	check(Quality.pauses_auto(NOTIFICATION_APPLICATION_FOCUS_OUT, false), "the apps: a window in the back pauses Auto")
	check(not Quality.pauses_auto(NOTIFICATION_APPLICATION_FOCUS_OUT, true),
		"a browser: another window in front does not pause Auto (the page is still seen)")
	check(Quality.pauses_auto(NOTIFICATION_APPLICATION_PAUSED, true) and Quality.pauses_auto(NOTIFICATION_APPLICATION_PAUSED, false),
		"the app paused: Auto pauses everywhere")
	# judging(web, focused, visible, tv_mode, minimized)
	check(Quality.judging(true, false, true, false, false), "a browser: Auto judges a visible page without the focus")
	check(not Quality.judging(true, true, false, true, false), "a browser: a hidden page is not judged, TV mode or not")
	check(not Quality.judging(false, false, true, false, false) and Quality.judging(false, true, true, false, false),
		"the apps: Auto judges while the window has the focus")
	check(Quality.judging(false, false, true, true, false) and not Quality.judging(false, true, true, false, true),
		"the apps: TV mode judges without the focus; a minimized window is not judged")
	# the saved value: a level (the apps), or the level with Auto's blocks (a computer's browser)
	check(Quality.parse_saved("medium") == ["medium", {}], "saved: a level alone")
	check(Quality.parse_saved({"level": "low", "blocks": {"medium": [5.0, 1]}}) == ["low", {"medium": [5.0, 1]}],
		"saved: a level with Auto's blocks")
	check(Quality.parse_saved(3) == ["", {}] and Quality.parse_saved({"level": "low", "blocks": 4}) == ["low", {}],
		"saved: anything else is nothing")
	check(Quality.saved_key(false) == "auto_level_60", "computers, phones and phones' browsers keep Auto's saved level")
	check(Quality.saved_key(true) == "auto_level_web",
		"a computer's browser learns its level again under its own key (its medium changed)")
	# the menu's cycle and words
	var order: Array[String] = []
	var m0 := Quality.mode
	Quality.mode = "auto"
	check(Quality.describe() == "Auto · %s now" % Quality.level, "menu: Auto with the level now (got %s)" % Quality.describe())
	for i in 4:
		order.append(Quality.next_mode())
		Quality.mode = Quality.next_mode()
	check(order == ["high", "medium", "low", "auto"], "the menu cycles Auto, High, Medium, Low (got %s)" % [order])
	Quality.mode = "medium"
	check(Quality.describe() == "Medium", "menu: a fixed level by its name (got %s)" % Quality.describe())
	Quality.mode = m0

	# the office's evening with its environment, at each level and on a change
	var room := Node3D.new()
	var we := WorldEnvironment.new()
	we.name = "WorldEnvironment"
	room.add_child(we)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	room.add_child(sun)
	var ev := EveningCycle.new()
	ev.name = "Evening"
	room.add_child(ev)
	add_child(room)
	await get_tree().process_frame
	var forward := RenderingServer.get_current_rendering_method() == "forward_plus"
	var heard: Array[String] = []
	Quality.changed.connect(func(l: String) -> void: heard.append(l))
	Quality.set_level("high", "test")
	var e := ev.env
	check(e.ssao_enabled and e.glow_enabled, "high: SSAO and glow")
	check(e.ssil_enabled == forward and e.ssr_enabled == forward and e.volumetric_fog_enabled == forward,
		"high: SSIL, SSR and volumetric fog (Forward+)")
	var w := get_window()
	check(w.use_taa == forward and w.screen_space_aa == Viewport.SCREEN_SPACE_AA_DISABLED
		and w.msaa_3d == (Viewport.MSAA_DISABLED if forward else Viewport.MSAA_4X),
		"high: TAA on Forward+ (MSAA 4x on the phones' Mobile renderer), no FXAA")
	check(Quality.dof(), "high: depth of field in TV mode")
	Quality.set_level("medium", "test")
	check(e.ssao_enabled and e.glow_enabled and not e.ssil_enabled and not e.ssr_enabled and not e.volumetric_fog_enabled,
		"medium: SSAO and glow; no SSIL, SSR or volumetric fog (the office's environment follows the change)")
	check(w.use_taa == forward and w.msaa_3d == (Viewport.MSAA_DISABLED if forward else Viewport.MSAA_2X),
		"medium: TAA on Forward+ (MSAA 2x on Mobile)")
	Quality.set_level("low", "test")
	check(not e.ssao_enabled and e.glow_enabled and not e.ssil_enabled and not e.ssr_enabled and not e.volumetric_fog_enabled,
		"low: glow only (no ambient occlusion, as the web's light version)")
	check(get_window().use_taa == forward and get_window().screen_space_aa == (
		Viewport.SCREEN_SPACE_AA_DISABLED if forward else Viewport.SCREEN_SPACE_AA_FXAA),
		"low: TAA on Forward+ (no shimmer as the camera sways), FXAA on Mobile")
	check(not Quality.dof(), "low: no depth of field")
	check(is_equal_approx(get_window().scaling_3d_scale, Quality.scale_for("low", Quality.ratio())), "low: the window's 3D scale")
	check(w.msaa_3d == Viewport.MSAA_DISABLED, "low: no MSAA")
	check(get_window().scaling_3d_mode == (Viewport.SCALING_3D_MODE_FSR if forward and get_window().scaling_3d_scale < 0.999
		else Viewport.SCALING_3D_MODE_BILINEAR), "low: FSR only on Forward+ (the Mobile renderer has none)")
	check(heard == ["high", "medium", "low"] or heard == ["medium", "low"], "changed fires once per change (got %s)" % [heard])
	var rep := Quality.report()
	check(rep.get("level") == "low" and (rep.get("changes", []) as Array).size() >= 3, "the bench's report: level and changes")
	check(String(((rep["changes"] as Array)[-1] as Dictionary).get("why", "")) == "test", "a change says why")
	Quality.set_level("low", "test")
	check(heard.count("low") == 1, "the same level again: no change")
	Quality.set_level("ultra", "test")
	check(Quality.level == "low", "an unknown level is ignored")
	# a fresh Environment takes the level as it is now
	var e2 := Environment.new()
	Quality.apply_env(e2)
	check(not e2.ssao_enabled and e2.glow_enabled, "apply_env on a new environment: low's effects")
	Quality.set_level(was, "test")
	room.queue_free()
	await get_tree().process_frame
