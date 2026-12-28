class_name ActivityPanel
extends Sheet
## "My activity" in a sport world: first the consent screen (what the app reads from Health Connect, what it keeps
## and sends, and that the person can stop or delete it at any time), then the activity card: the phone's last 7
## days (active minutes a day, the sessions), when they were last sent, Sync now, Health Connect's own page, Stop and
## Delete my activity. Both lead on to the form for what the phone did not record ("Post proof", in a club "Add
## activity"), in their foot: the club's own "Add activity" opens this panel on a phone, so the way on is always in sight.
## HealthSync does the work; this only shows it. Where the app cannot read Health Connect (a computer, the web), the card
## says so and offers proof posts. In each of them, "Your proofs": where each of the last days' own proofs stands
## (ProofWaits), so that one that waits still says so; a press opens it on the board.

const CONFIRM_S := 5.0
const PROOFS := 4   ## own proofs shown at first; "+N more" opens the rest

var sync: HealthSync
var _confirm_delete := -1.0e6   ## when Delete was tapped (seconds): a second tap within CONFIRM_S deletes
var _consent_open := false     ## the consent screen, asked for again from the card
var _all_proofs := false


func _init() -> void:
	place = Place.CENTER
	phone_style = PhoneStyle.FULL
	width = 560.0
	title = "🏃  My activity"
	watch = PackedStringArray(["activity", "office"])
	refresh_every = 30.0


func _ready() -> void:
	sync = HealthSync.current
	if sync != null:
		sync.changed.connect(rebuild)
	super._ready()


func build() -> void:
	set_titles("🏃  My activity", String(Feed.office().get("name", "")))
	if sync == null or not ActivityApi.counts(Feed.office()):
		body.add_child(Sheet.none("This world does not count real activity."))
		return
	if not sync.kit.has_plugin():
		_no_phone()
	elif sync.status == "unavailable":
		_text(WorldWords.of("This phone has no Health Connect, so Agent Office cannot read your exercise here. You can still post proof on the board."))
		_buttons([_proof_button()])
		_proofs()
	elif sync.status == "update":
		_text("Health Connect needs to be installed or updated first. Then come back here.")
		_buttons([Ui.button("Get Health Connect", "Mint", sync.open_settings), _proof_button()])
		_proofs()
	elif sync.status == "none" or sync.busy == "status":
		body.add_child(Sheet.none("Checking Health Connect…"))
		_proofs()
	elif sync.consent() != "yes" or not sync.allowed() or _consent_open:
		_consent()
	else:
		_card()
	_footer_words()


## The consent screen: in plain words, before anything is read.
func _consent() -> void:
	var name := String(Feed.office().get("name", ""))
	var world := WorldWords.name_in(name) if not name.is_empty() else Hebrew.say("this world")   # in sentences only
	var head := Ui.label(WorldWords.sentence(Hebrew.say("Send your activity to %s?") % world), "Heading", true)
	head.add_theme_font_size_override("font_size", 18)
	body.add_child(head)
	_point("📖", "What the app reads", Hebrew.say("Your exercise sessions in Health Connect: their kind, start and end. If you allow it, also their distance and average heart rate%s.") % (
		Hebrew.say(", and your active time") if sync.intensity else ""))
	_point("🗂️", "What it keeps and sends", "One line a day for the last 7 days: your active minutes, and each session's kind, minutes, distance and heart rate. Never your health records.")
	_point("📤", "When", WorldWords.sentence(Hebrew.say("Only when you open the app or tap Sync now, and only to %s. Nothing runs in the background.") % world))
	_point("✋", "You decide", "Stop at any time, here or in Health Connect. Delete my activity removes all of it from the world.")
	var row := Ui.hbox(8)
	var go := Ui.button("Continue to Health Connect", "Mint", func() -> void:
		_consent_open = false
		sync.connect_health())
	go.name = "Connect"
	go.disabled = not sync.busy.is_empty()
	go.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(go)
	var later := Ui.button("Not now", "Ghost", func() -> void:
		if _consent_open:
			_consent_open = false
			rebuild()
		else:
			close())
	later.name = "NotNow"
	row.add_child(later)
	footer.add_child(row)
	footer.add_child(_proof_button())
	if sync.consent() == "yes" and not sync.allowed() and not _consent_open:
		var note := Ui.label("Health Connect no longer lets the app read your exercise. Connect again to send your days.", "Muted", true)
		body.add_child(note)
	if sync.consent() == "no" or not sync.ok:
		# after Stop (Android ends the app's access only when it closes), or when Health Connect's screen did not help:
		# Health Connect's own page for the app, to end or to allow its access there
		var hc := Ui.button("Open Health Connect", "Ghost", sync.open_settings)
		hc.name = "Settings"
		hc.tooltip_text = "What Agent Office may read, in Health Connect"
		hc.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		body.add_child(hc)
	body.add_child(_proof_line())
	_proofs()


## The activity card: the last 7 days, and what the person can do.
func _card() -> void:
	var days: Array = sync.days
	var rules: Dictionary = Feed.office().get("rules", {}) if typeof(Feed.office().get("rules")) == TYPE_DICTIONARY else {}
	var sport: Dictionary = rules.get("sport", {}) if typeof(rules.get("sport")) == TYPE_DICTIONARY else {}
	var threshold := int(sport.get("active_day_minutes", 20))
	var mine := _mine()
	var today: Dictionary = mine.get("today", {}) if typeof(mine.get("today")) == TYPE_DICTIONARY else {}
	var week: Dictionary = mine.get("week", {}) if typeof(mine.get("week")) == TYPE_DICTIONARY else {}
	var streak: Dictionary = mine.get("streak", {}) if typeof(mine.get("streak")) == TYPE_DICTIONARY else {}
	var tiles := Ui.hbox(8)
	var phone_today := int((days.back() as Dictionary).get("active_minutes", 0)) if not days.is_empty() else 0
	tiles.add_child(_tile(Hebrew.say("%d min") % int(today.get("minutes", phone_today)), "today"))
	var active := 0
	for d: Dictionary in days:
		if int(d.get("active_minutes", 0)) >= threshold:
			active += 1
	if not week.is_empty():
		tiles.add_child(_tile(Hebrew.say("%d of %d") % [int(week.get("active_days", 0)), int(week.get("goal_days", 4))], "active days this week"))
	else:
		tiles.add_child(_tile("%d" % active, "active days of 7"))
	tiles.add_child(_tile("%d" % int(streak.get("days", 0)) if not streak.is_empty() else "—", "days in a row"))
	body.add_child(tiles)
	_proofs()
	body.add_child(Sheet.caption("Active minutes, last 7 days"))
	if days.is_empty():
		body.add_child(Sheet.none("Nothing read yet. Tap Sync now." if sync.busy != "sync" else "Reading Health Connect…"))
	else:
		var bars := DayBars.new()
		bars.days = days
		bars.threshold = threshold
		bars.custom_minimum_size = Vector2(0, 150)
		body.add_child(Ui.panel("Card", bars))
		_before_joining(days)
		var shown := 0
		for i in range(days.size() - 1, -1, -1):
			var d: Dictionary = days[i]
			var sessions: Array = d.get("sessions", []) if typeof(d.get("sessions")) == TYPE_ARRAY else []
			if sessions.is_empty():
				continue
			if shown == 0:
				body.add_child(Sheet.caption("Sessions"))
			shown += 1
			body.add_child(_day_rows(d, sessions))
	var sync_row := Ui.hbox(8)
	var when := Ui.label(_synced_words(), "Muted", true)
	when.name = "Synced"
	when.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sync_row.add_child(when)
	var now := Ui.button("Syncing…" if sync.busy == "sync" else "🔄  Sync now", "Mint", sync.sync)
	now.name = "SyncNow"
	now.disabled = not sync.busy.is_empty()
	sync_row.add_child(now)
	footer.add_child(sync_row)
	footer.add_child(_proof_button())
	var hc := Ui.button("Health Connect", "Ghost", sync.open_settings)
	hc.name = "Settings"
	hc.tooltip_text = "What Agent Office may read, in Health Connect"
	hc.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	body.add_child(hc)
	body.add_child(HSeparator.new())
	var what := Ui.button("What is sent?", "Link", func() -> void:
		_consent_open = true
		rebuild())
	what.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	body.add_child(what)
	var stop_row := Ui.hbox(8)
	var stop := Ui.button("Stop sending", "Ghost", sync.stop)
	stop.name = "Stop"
	stop.disabled = not sync.busy.is_empty()
	stop_row.add_child(stop)
	var sure := Time.get_ticks_msec() / 1000.0 - _confirm_delete < CONFIRM_S
	var del := Ui.button("Tap again to delete all" if sure else "Delete my activity", "Bad", _delete)
	del.name = "Delete"
	del.disabled = not sync.busy.is_empty()
	del.tooltip_text = WorldWords.of("Removes all your days and proof photos from this world")
	stop_row.add_child(del)
	body.add_child(stop_row)


## A newcomer's phone knows days from before they joined: the bars and the week's active days show them, and they earn
## nothing. Said only where there is such a day.
func _before_joining(days: Array) -> void:
	var today := ActivityApi.world_today(Feed.office(), Time.get_unix_time_from_system())
	var joined := ActivityApi.joined_day(today)
	if days.any(func(d: Dictionary) -> bool: return String(d.get("date", "")) < joined and int(d.get("active_minutes", 0)) > 0):
		var l := Ui.label(Hebrew.say("You joined %s: the days before earn no points.") % ("today" if joined == today else "on " + ActivityApi.day_name(joined)), "Small", true)
		l.name = "Joined"
		body.add_child(l)


## On a computer or the web: no Health Connect here.
func _no_phone() -> void:
	_text(WorldWords.of("Your activity comes from Health Connect on an Android phone: open Agent Office there and connect it. Here you can post proof on the board."))
	_buttons([_proof_button()])
	_proofs()


## "Your proofs": the person's own of the last days, the last posted first, each with where it stands and, when it counts,
## how its minutes do ("Counts: 45 min at 70 %": the tiles above say what is left of them). Nothing without one.
func _proofs() -> void:
	var list := ProofWaits.mine()
	if list.is_empty():
		return
	body.add_child(Sheet.caption(WorldWords.of("Your proofs")))
	var n := list.size() if _all_proofs else mini(list.size(), PROOFS)
	for i in n:
		body.add_child(_proof_row(list[i]))
	if list.size() > n:
		var more := Ui.button(Hebrew.say("+%d more") % (list.size() - n), "Ghost", func() -> void:
			_all_proofs = true
			rebuild())
		more.name = "MoreProofs"
		more.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		body.add_child(more)


func _proof_row(p: Dictionary) -> Control:
	var thread := String(p["thread"])
	var said := ActivityApi.proof_state(p)
	var v := Ui.vbox(2)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var top := Ui.label(ProofWaits.what(p) + "  ·  " + ActivityApi.day_name(String(p["date"])), "Heading", true)
	top.add_theme_font_size_override("font_size", 14)
	v.add_child(top)
	var words := String(said["title"])
	if p.has("approved_by"):
		words = WorldWords.sentence(Hebrew.say("%s  ·  approved by %s") % [words, WorldWords.name_in(Words.name_of(String(p["approved_by"])))])
	var state := Ui.label(words, "", true)
	state.name = "State"
	state.add_theme_font_size_override("font_size", 13)
	state.add_theme_color_override("font_color", said["colour"])
	v.add_child(state)
	var go := Ui.label("›", "Muted")
	go.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var box := Sheet.row([v, go], p["state"] == "held")
	if hud != null and hud.board != null:
		Sheet.on_tap(box, func() -> void: hud.open_panel("board", thread))
		box.tooltip_text = WorldWords.of("Open the proof on the board")
	box.name = "Proof_" + thread
	return box


func _delete() -> void:
	var t := Time.get_ticks_msec() / 1000.0
	if t - _confirm_delete < CONFIRM_S:
		_confirm_delete = -1.0e6
		sync.delete_all()
		return
	_confirm_delete = t
	rebuild()
	get_tree().create_timer(CONFIRM_S).timeout.connect(func() -> void:
		if is_inside_tree():
			rebuild())


func _mine() -> Dictionary:
	if not sync.summary.is_empty():
		return sync.summary
	var all: Variant = Feed.snapshot.get("activity")
	var me := OfficeActions.me()
	if typeof(all) == TYPE_DICTIONARY and not me.is_empty() and typeof((all as Dictionary).get(me)) == TYPE_DICTIONARY:
		return (all as Dictionary)[me]
	return {}


func _synced_words() -> String:
	if sync.busy == "sync":
		return "Sending your days…"
	if sync.synced_at <= 0.0:
		return "Not sent yet."
	return Hebrew.say("Sent %s.") % Ui.ago_text(Time.get_unix_time_from_system() - sync.synced_at)


func _footer_words() -> void:
	if sync == null or sync.words.is_empty():
		return
	if sync.ok and sync.words.begins_with("Sent ") and not sync.words.contains("skipped"):
		return   # a sync that went well: the line beside Sync now says when
	var l := Ui.label(sync.words, "MintLabel" if sync.ok else "RedLabel", true)
	l.name = "Said"
	footer.add_child(l)
	footer.move_child(l, 0)


func _day_rows(d: Dictionary, sessions: Array) -> Control:
	var v := Ui.vbox(2)
	var head := Ui.hbox(6)
	var day_l := Ui.label(_day_name(String(d.get("date", ""))), "Heading")
	day_l.add_theme_font_size_override("font_size", 13)
	day_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(day_l)
	head.add_child(Ui.label(Hebrew.say("%d min active") % int(d.get("active_minutes", 0)), "MintLabel"))
	v.add_child(head)
	for s: Variant in sessions:
		if typeof(s) != TYPE_DICTIONARY:
			continue
		var kind := ActivityKinds.from_health_connect(String((s as Dictionary).get("kind", "")))
		var parts := PackedStringArray([Hebrew.say("%d min") % int((s as Dictionary).get("minutes", 0))])
		var dist: Variant = (s as Dictionary).get("distance_m")
		if dist != null and float(dist) > 0.0:
			parts.append((Hebrew.say("%.1f km") % (float(dist) / 1000.0)) if float(dist) >= 1000.0 else (Hebrew.say("%d m") % roundi(float(dist))))
		var hr: Variant = (s as Dictionary).get("avg_hr")
		if hr != null and float(hr) > 0.0:
			parts.append("♥ %d" % roundi(float(hr)))
		var line := Ui.hbox(8)
		var k := Ui.label(ActivityKinds.label(kind), "")
		k.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		line.add_child(k)
		line.add_child(Ui.label("  ·  ".join(parts), "Muted"))
		v.add_child(line)
	return Ui.panel("Row", v)


static func _day_name(date: String) -> String:
	return ActivityApi.day_name(date)


func _proof_button() -> Button:
	var b := Ui.button(WorldWords.of("📸  Post proof"), "Button", _open_proof)
	b.name = "Proof"
	b.tooltip_text = "Activity your phone did not record: a photo of a watch, a machine or a match sheet"
	return b


func _open_proof() -> void:
	if hud != null:
		hud.open_panel("proof")


func _proof_line() -> Control:
	var l := Ui.label(WorldWords.of("No phone data? Post proof on the board: a photo of a watch, a machine or a match sheet."), "Small", true)
	return l


func _point(icon: String, head: String, text: String) -> void:
	var h := Ui.hbox(10)
	var i := Ui.label(icon, "")
	i.add_theme_font_size_override("font_size", 22)
	i.custom_minimum_size.x = 30
	i.vertical_alignment = VERTICAL_ALIGNMENT_TOP
	h.add_child(i)
	var v := Ui.vbox(2)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_child(Ui.label(head, "Heading"))
	v.add_child(Ui.label(text, "", true))
	h.add_child(v)
	body.add_child(Ui.panel("Row", h))


func _text(t: String) -> void:
	body.add_child(Ui.label(t, "", true))


func _buttons(list: Array) -> void:
	var row := Ui.hbox(8)
	for b: Control in list:
		row.add_child(b)
	body.add_child(row)


func _tile(big: String, small: String) -> Control:
	var v := Ui.vbox(0)
	var b := Ui.label(big, "Big")
	b.add_theme_font_size_override("font_size", 22)
	v.add_child(b)
	v.add_child(Ui.label(small, "Small", true))
	var t := Ui.panel("Tile", v)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return t


## A bar a day (active minutes), today brightest, with the active day's line and each day's name.
class DayBars:
	extends Control
	var days: Array = []
	var threshold := 20

	func _draw() -> void:
		if days.is_empty():
			return
		var top := maxi(threshold + 10, 30)
		for d: Dictionary in days:
			top = maxi(top, int(d.get("active_minutes", 0)))
		var f := Ui.font(700, true)
		var small := Ui.font(600)
		var w := size.x / days.size()
		var bw := minf(34.0, w - 14.0)
		var base := size.y - 22.0
		var room := base - 20.0
		var line_y := base - room * float(threshold) / top
		var x := 0.0
		while x < size.x:   # the active day's line, dashed
			draw_line(Vector2(x, line_y), Vector2(minf(x + 6.0, size.x), line_y), Color(Ui.AMBER, 0.55), 1.0)
			x += 11.0
		for i in days.size():
			var d: Dictionary = days[i]
			var v := int(d.get("active_minutes", 0))
			var h := room * float(v) / top
			var cx := i * w + w * 0.5
			var last := i == days.size() - 1
			var c := Ui.MINT if last else (Ui.CYAN if v >= threshold else Color(Ui.CYAN, 0.45))
			if h > 0.5:
				var sb := StyleBoxFlat.new()
				sb.bg_color = c
				sb.set_corner_radius_all(int(minf(8.0, bw * 0.3)))
				sb.corner_radius_bottom_left = 2
				sb.corner_radius_bottom_right = 2
				draw_style_box(sb, Rect2(cx - bw * 0.5, base - h, bw, h))
			var label := str(v) if v > 0 else "–"
			var tw := f.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x
			draw_string(f, Vector2(cx - tw * 0.5, base - h - 5.0), label, HORIZONTAL_ALIGNMENT_LEFT, -1, 12,
				Color.WHITE if last else Ui.BODY)
			var day := Time.get_datetime_dict_from_datetime_string(String(d.get("date", "")) + "T12:00:00", true)
			var day_name: String = "Today" if last else (["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][int(day["weekday"])]
				if day.has("weekday") else "")
			var nw := small.get_string_size(day_name, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x
			draw_string(small, Vector2(cx - nw * 0.5, size.y - 4.0), day_name, HORIZONTAL_ALIGNMENT_LEFT, -1, 12,
				Ui.MINT if last else Ui.MUTED)
		draw_line(Vector2(0, base), Vector2(size.x, base), Color(1, 1, 1, 0.12), 1.0)
