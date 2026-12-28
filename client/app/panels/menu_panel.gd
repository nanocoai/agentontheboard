class_name MenuPanel
extends Sheet
## The ☰ menu: waits (red when someone waits on the viewer), the office board (with how many threads wait on the viewer),
## what's new (with how many are new), the leaderboard,
## velocity, rules, the viewer's score, the office's level, report a problem, Invite friends (in a hosted world: its page
## with the link for them, in the browser), light, sound, graphics (Auto, High, Medium, Low), TV mode, the person's other
## worlds (in a hosted one), another office (in the office in a browser: Sign out; also in the demo that the start
## opened by itself, Hud.start_demo, whose app has no other way to the connect screen), Sign out (in a hosted world, in
## an app too: an office of its own has none there), about and licences, and a footer that says whether the office is
## live.


var _foot: Label
var _foot_in := 1.0


func _init() -> void:
	place = Place.RIGHT
	phone_style = PhoneStyle.DROPDOWN
	width = 330.0
	title = "Menu"
	close_outside = true
	watch = PackedStringArray(["waits", "whats_new", "team", "scores", "viewer", "activity"])


func build() -> void:
	if Hebrew.active:
		_row(Hebrew.pick("🌐  עברית", "🌐  English"), "", func() -> void:
			Hebrew.choose(not Hebrew.enabled)
			hud.language_changed()
			rebuild())
	if Squishies.available():
		_row("🎁  " + Hebrew.say("Squishies"), "", func() -> void: hud.open_panel("shop", "squishies"))
	var me := OfficeActions.me()
	var on_me := Hud.waits_on(me).size() + ProofWaits.to_approve().size()
	var mine := Feed.waits_by(me).size() + ProofWaits.mine_held().size() if not me.is_empty() else 0
	var waits := Hebrew.say("⏳  Waiting") + (Hebrew.say("  ·  %d on you") % on_me if on_me > 0 else "") + (Hebrew.say("  ·  you wait on %d") % mine if mine > 0 else "")
	_row(waits, "W", func() -> void: hud.open_panel("waits"), on_me > 0)
	if hud.board != null:
		var c := hud.board.count_text()
		_row(Hebrew.say("📋  Board") + (Hebrew.say("  ·  %s waiting on you") % c if not c.is_empty() else ""), "O", func() -> void: hud.open_panel("board"),
			not c.is_empty())
	var unseen := NewsPanel.unseen()
	if _feature("whats_new") or not Feed.snapshot.get("whats_new", []).is_empty():
		_row(Hebrew.say("✨  What's new") + (Hebrew.say("  ·  %s new") % NewsPanel.count_text(unseen) if unseen > 0 else ""), "N", func() -> void: hud.open_panel("news"), unseen > 0)
	if Layout.phone:   # a phone: the leaderboard is a full-screen panel, as the web's
		_row("🏆  Leaderboard", "L", func() -> void: hud.open_panel("leaderboard"))
	else:
		_row(Hebrew.say("🏆  Leaderboard  ·  ") + (Hebrew.say("on") if hud.leaderboard.visible else Hebrew.say("off")), "L", func() -> void:
			hud.set_leaderboard(not hud.leaderboard.visible)
			rebuild())
	if ActivityApi.counts(Feed.office()):   # a sport world
		_row("🏃  My activity", "", func() -> void: hud.open_panel("activity"))
		_row(WorldWords.of("📸  Post proof"), "", func() -> void: hud.open_panel("proof"))
	if not WorldWords.is_club():   # a club has no work to count (WorldHud.OFFICE_PANELS)
		_row("📊  Velocity · last 7 days", "V", func() -> void: hud.open_panel("velocity"))
	_row("📜  How coins work", "R", func() -> void: hud.open_panel("rules"))
	if not me.is_empty():
		_row("📜  " + ScorePanel.button_words(), "", func() -> void: hud.open_panel("score"))
	var lvl: Dictionary = (Feed.snapshot.get("team", {}) as Dictionary).get("office_level", {})
	if not lvl.is_empty() and not WorldWords.is_club():
		_row(WorldWords.sentence("🏢  Office level %d · %s" % [int(lvl.get("n", 1)), WorldWords.name_in(String(lvl.get("name", "")))]), "", func() -> void: hud.open_panel("velocity"))
	body.add_child(HSeparator.new())
	_row("🐞  Report a problem", "", func() -> void: hud.open_panel("report"))   # in sight with no scrolling (a phone)
	if hud.invites():
		_row("💌  Invite friends", "", func() -> void:
			close()
			hud.invite_friends())
	var ev := hud.office.get_node_or_null("Evening") as EveningCycle if hud.office != null else null
	if ev != null:
		var says := {EveningCycle.Mode.AUTO: WorldWords.of("the office's own time"), EveningCycle.Mode.DAY: Hebrew.say("day"), EveningCycle.Mode.EVENING: Hebrew.say("evening")}
		_row(Hebrew.say("💡  Light: ") + String(says.get(ev.mode, "")), "E", func() -> void:
			hud.light_requested.emit()
			rebuild())
	_row(Hebrew.say("🔊  Sound: ") + (Hebrew.say("on") if Sfx.on else Hebrew.say("off")), "", func() -> void:
		Sfx.set_on(not Sfx.on)
		rebuild())
	_row(Hebrew.say("🖥️  Graphics: ") + Quality.describe(), "", func() -> void:
		Quality.choose(Quality.next_mode())
		rebuild())
	_row("📺  TV mode", "T", func() -> void:
		close()
		hud.tv_requested.emit())
	if hud.live and not Link.hub().is_empty():   # a hosted world: the person's others are at its hub, in the browser
		_row("🌍  My worlds", "", func() -> void:
			close()
			WebLink.open(Link.hub()))
	if hud.live and Link.play:
		if Link.signs_in():   # the office in a browser: its own office only, so the way out is to sign out
			_row("🚪  Sign out", "", func() -> void:
				close()
				hud.sign_out_requested.emit())
	elif hud.live or hud.start_demo:   # the start's own demo: else the connect screen is out of reach (the school app)
		_row("🌍  Back to worlds" if hud.back_to_worlds else WorldWords.of("🔌  Another office"), "", func() -> void:
			close()
			hud.leave_requested.emit())
		if Link.signs_in() and not Link.hub().is_empty():   # a hosted world: the way to sign in with another account
			_row("🚪  Sign out", "", func() -> void:
				close()
				hud.sign_out_requested.emit())
	_row("ℹ️  About and licences", "", func() -> void: hud.open_panel("about"))
	var foot := Ui.hbox(6)
	var dot := Ui.label("●", "MintLabel" if hud.live and Link.state == "live" else "Small")
	foot.add_child(dot)
	_foot = Ui.label(_status(), "Small")
	foot.add_child(_foot)
	footer.add_child(foot)


func _process(delta: float) -> void:
	_foot_in -= delta
	if _foot_in <= 0.0 and _foot != null and is_instance_valid(_foot):
		_foot_in = 1.0
		_foot.text = _status()


func _row(text: String, key: String, click: Callable, hot := false) -> void:
	var l := Ui.label(text, "Heading")
	l.add_theme_font_size_override("font_size", 14)
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if hot:
		l.add_theme_color_override("font_color", Color("ff8aa3"))
	var parts: Array = [l]
	if not key.is_empty() and not Layout.phone:   # keys mean nothing on a phone
		var k := Ui.label(key, "Small")
		k.tooltip_text = "Key %s" % key
		parts.append(k)
	var r := Sheet.row(parts, hot, click)
	r.custom_minimum_size.y = 48 if Layout.phone else 40
	body.add_child(r)


func _status() -> String:
	if not hud.live:
		return WorldWords.of("Demo office · read from a file")
	var says := {"live": "LIVE", "polling": "LIVE · updates every 15 s", "reconnecting": "LIVE · reconnecting",
		"loading": "LIVE · loading", "connecting": "LIVE · joining"}
	var age := Feed.change_age()
	var last := ""
	if age >= 0.0:
		last = Hebrew.pick(" · last change %s ago", " · שינוי אחרון לפני %s") % (Hebrew.pick("%d s", "%d שנ׳") % roundi(age) if age < 60.0 else Hebrew.say("%d min") % roundi(age / 60.0)
			if age < 7200.0 else Hebrew.say("%d h") % roundi(age / 3600.0))
	return WorldWords.sentence("%s%s · %s" % [Hebrew.say(String(says.get(Link.state, "OFFLINE"))), last, WorldWords.name_in(String(Feed.office().get("name", "")))])


func _feature(f: String) -> bool:
	return bool((Feed.office().get("features", {}) as Dictionary).get(f, true))
