class_name RulesPanel
extends Sheet
## How people earn here, from the office's own rules (office.rules in the feed): what pays how much XP, what
## waiting costs, the gifts, the rooms (the ones this office has: who may use them, the focus rooms' rent, the cards
## that bring a room for good, the shield) and the levels. An office that does not send its rules gets the general
## words.

const ON_WORDS := {
	"merged": "a pull request of yours is merged", "approved": "you approve someone's change",
	"changes_requested": "you ask for changes on someone's change", "fast_answer": "you answer someone's ask fast",
	"task_done": "you finish a task", "doc_posted": "you post a doc", "design_approved": "a design of yours is approved",
	"fix_shipped": "a fix of yours ships", "answer": "you answer an ask", "reply": "you reply in a thread",
	"post": "you post", "review_requested": "you ask for a review", "task_created": "you open a task",
}
const DAYS := {"mon": "Monday", "tue": "Tuesday", "wed": "Wednesday", "thu": "Thursday", "fri": "Friday",
	"sat": "Saturday", "sun": "Sunday"}


func _init() -> void:
	place = Place.CENTER
	width = 640.0
	title = "How coins work here"
	watch = PackedStringArray(["office"])


func build() -> void:
	var r: Dictionary = Feed.office().get("rules", {}) if typeof(Feed.office().get("rules")) == TYPE_DICTIONARY else {}
	# a sport world pays for real activity (office.rules.sport), not for work events
	var sport: Dictionary = r.get("sport", {}) if typeof(r.get("sport")) == TYPE_DICTIONARY else {}
	var earns := "Work earns"
	if WorldWords.is_school():   # a class: its tasks
		earns = "Finished tasks earn"
	elif not sport.is_empty() or WorldWords.is_club():
		earns = "Moving earns"
	set_titles("How coins work here", earns + " XP. Coins are XP plus gifts, minus what you spend.")
	body.add_child(Sheet.caption("What earns XP"))
	var earn: Array = r.get("earn", []) if sport.is_empty() else []
	if earn.is_empty() and sport.is_empty():
		body.add_child(Ui.label(WorldWords.of("Merges, approvals, fast answers, finished tasks, docs and designs earn XP. Your office decides how much."), "", true))
	for line: Array in (sport_lines(sport) if not sport.is_empty() else []):
		if String(line[0]).is_empty():
			body.add_child(Ui.label(String(line[1]), "Muted", true))
			continue
		var sa := Ui.label(String(line[0]), "Coins")
		sa.custom_minimum_size.x = 92
		var st := Ui.label(String(line[1]), "", true)
		st.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		body.add_child(Sheet.row([sa, st]))
	var said := {}
	for e: Dictionary in earn:
		var xp: Variant = e.get("xp")
		var coins := int(e.get("coins", 0))
		var amount := "+%d XP" % int(xp) if xp != null else "+ XP"
		if coins != 0:
			amount += "  %s %s" % [Ui.signed(coins), Ui.coin_symbol()]
		var a := Ui.label(amount, "Coins")
		a.custom_minimum_size.x = 92
		var on := String(e.get("on", ""))
		var words := "When " + String(ON_WORDS.get(on, on.replace("_", " ")))
		if e.get("variable", false):
			words += ", as many as its source says"
		if int(e.get("max_per_day", 0)) > 0:
			words += " (up to %d a day)" % int(e.get("max_per_day", 0))
		if said.has(amount + words):   # two rules that read the same (a claim and its top-up) make one line
			continue
		said[amount + words] = true
		var t := Ui.label(words, "", true)
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		body.add_child(Sheet.row([a, t]))
	var w: Dictionary = r.get("waits", {})
	body.add_child(Sheet.caption("Waiting"))
	if w.is_empty():
		body.add_child(Ui.label("When someone waits on you for long, you lose a little XP every hour, up to a limit, until you answer.", "", true))
	else:
		var clock := WorldWords.of("work hours") if String(w.get("clock", "work_hours")) == "work_hours" else "hours"
		var line := "When someone waits on you, the first %s %s are free. Then you lose %s XP an hour, at most %d XP for one wait" % [
			_num(float(w.get("grace_hours", 0.0))), clock, _num(float(w.get("per_hour", 1.0))), int(w.get("cap", 0))]
		if w.has("cap_shared") and int(w.get("cap_shared", 0)) != int(w.get("cap", 0)):
			line += " (%d when the ask named %d people or more)" % [int(w.get("cap_shared", 0)), int(w.get("shared_from", 2))]
		line += ". Answer and it stops."
		if w.get("expire_hours") != null and float(w.get("expire_hours", 0.0)) > 0.0:
			line += " After %s counted hours a wait closes by itself." % _num(float(w.get("expire_hours", 0.0)))
		body.add_child(Ui.label(line, "", true))
	var g: Dictionary = r.get("gifts", {})
	if not g.is_empty():
		body.add_child(Sheet.caption("Gifts"))
		if int(g.get("welcome", 0)) > 0:
			body.add_child(Ui.label("%s %d to start with, for everyone new." % [Ui.coin_symbol(), int(g.get("welcome", 0))], "", true))
		if int(g.get("weekly", 0)) > 0:
			var day := String(DAYS.get(String(g.get("weekly_day", "")), ""))
			body.add_child(Ui.label("%s %d every week%s." % [Ui.coin_symbol(), int(g.get("weekly", 0)), (" (on %s)" % day) if not day.is_empty() else ""], "", true))
		var hello := "People can say hello to someone new"
		if int(g.get("new_days", 0)) > 0:
			hello += " (new for %d days)" % int(g.get("new_days", 0))
		hello += " and give some of their own coins"
		if int(g.get("hello_max", 0)) > 0:
			hello += ", up to %d" % int(g.get("hello_max", 0))
		body.add_child(Ui.label(hello + ".", "Muted", true))
	var o: Node = hud.office if hud != null and is_instance_valid(hud.office) else null
	if o != null and o.get("director") == null and not o.is_connected("on_screen", rebuild):
		o.connect("on_screen", rebuild, CONNECT_ONE_SHOT)   # opened while the office loads: its rooms come with it
	var rooms := room_lines(func(purpose: String) -> bool: return o != null and not (o.call("room", purpose) as Dictionary).is_empty())
	if not rooms.is_empty():
		body.add_child(Sheet.caption("Rooms"))
		body.add_child(Ui.label("Rooms change where people work, never how they earn XP.", "Muted", true))
		for line: Array in rooms:
			var sign := Ui.label(String(line[0]), "")
			sign.custom_minimum_size.x = 30
			sign.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			var t := Ui.label(String(line[1]), "", true)
			t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			body.add_child(Sheet.row([sign, t]))
	var levels: Array = Feed.office().get("levels", [])
	if not levels.is_empty():
		body.add_child(Sheet.caption("Levels"))
		var flow := HFlowContainer.new()
		flow.add_theme_constant_override("h_separation", 6)
		flow.add_theme_constant_override("v_separation", 6)
		for i in levels.size():
			var l: Dictionary = levels[i]
			flow.add_child(Ui.panel("Pill", Ui.label(WorldWords.sentence("Lv %d %s · %s XP" % [i + 1, WorldWords.name_in(String(l.get("name", ""))), Ui.number(int(l.get("xp", 0)))]), "")))
		body.add_child(flow)
	var row := Ui.hbox(8)
	row.alignment = BoxContainer.ALIGNMENT_END
	if hud != null and hud.office != null and hud.office.director != null:
		row.add_child(Ui.button("▶  Show me", "Ghost", func() -> void:
			close()
			if not await hud.office.director.show_rules():
				hud.toast("Nobody is free to show it right now.", "info")))
	row.add_child(Ui.button("Got it", "Mint", close))
	footer.add_child(row)


## A sport world's earnings (office.rules.sport, spec/docs/activity.md), [amount, words] each: the active minutes, the
## weekly bonus and the month's award, then what counts (amount "": a plain line).
static func sport_lines(s: Dictionary) -> Array:
	var pct: Dictionary = s.get("percent", {}) if typeof(s.get("percent")) == TYPE_DICTIONARY else {}
	var week: Dictionary = s.get("weekly", {}) if typeof(s.get("weekly")) == TYPE_DICTIONARY else {}
	var month: Dictionary = s.get("monthly", {}) if typeof(s.get("monthly")) == TYPE_DICTIONARY else {}
	var out: Array = [["+%d XP" % int(s.get("per_minute", 1)),
		"For each active minute (moderate effort or harder), up to %d minutes a day" % int(s.get("daily_cap_minutes", 90))]]
	if int(week.get("xp", 0)) > 0:
		out.append(["+%d XP" % int(week.get("xp", 0)), "When you have %d active days in a week (Monday to Sunday): days with %d active minutes or more" % [
			int(week.get("days", 4)), int(s.get("active_day_minutes", 20))]])
	if int(month.get("xp", 0)) > 0:
		out.append(["+%d XP" % int(month.get("xp", 0)), "For the most improved player of the month: the most minutes more than their own month before (at least %d more)" % int(month.get("min_gain_minutes", 0))])
	var photo := int(pct.get("photo", 70))
	var peer := int(pct.get("peer", 70))
	var phone := int(pct.get("health_connect", 100))
	var counts := WorldWords.of("Minutes on a proof photo or a teammate's word count %d %%", [photo]) if photo == peer \
		else WorldWords.of("Minutes on a proof photo count %d %%, a teammate's word %d %%", [photo, peer])
	counts += ". Your phone's minutes count %s. Only the last %d days can still earn XP, and no day before you joined." % ["in full" if phone >= 100 else "%d %%" % phone, int(s.get("pay_days", 7))]
	out.append(["", counts])
	return out


## The rooms' lines, [sign, words], for the rooms the office has (has_room(purpose): its layout): the meeting room,
## the terrace (from its level), and the focus rooms when the office rents them (their level, rent and number; the
## cards that bring one for good; the shield). The words follow the feed: levels, rooms, collectibles.
static func room_lines(has_room: Callable) -> Array:
	var out: Array = []
	var levels: Array = Feed.office().get("levels", []) if typeof(Feed.office().get("levels")) == TYPE_ARRAY else []
	var feats: Dictionary = Feed.office().get("features", {}) if typeof(Feed.office().get("features")) == TYPE_DICTIONARY else {}
	if has_room.call("meeting"):
		out.append(["🗣️", "Meeting room: free for everyone. When someone has waited over a day, or two people wait on each "
			+ "other, both go up and talk it through."])
	if has_room.call("terrace"):
		out.append(["☀️", WorldWords.sentence("Roof terrace: %s. Others are stopped at the rope." % _from_level(levels, OfficeDirector.TERRACE_LEVEL))])
	var rooms: Array = Feed.snapshot.get("rooms", []) if typeof(Feed.snapshot.get("rooms")) == TYPE_ARRAY else []
	if not bool(feats.get("focus_rooms", true)) or rooms.is_empty() or not has_room.call("focus"):
		return out
	var r0: Dictionary = rooms[0] if rooms[0] is Dictionary else {}
	out.append(["🔑", WorldWords.of("Focus rooms: %s rent one for %d %s a day in the shop (Office upgrades). %d rooms, one renter each.", [
		_from_level(levels, int(r0.get("level_min", 1))), int(r0.get("price_per_day", 0)), Ui.coin_symbol(), rooms.size()])])
	var col: Variant = Feed.snapshot.get("collectibles")
	var need := int(((col as Dictionary).get("rules", {}) as Dictionary).get("room_for_cards", 0)) if typeof(col) == TYPE_DICTIONARY else 0
	if bool(feats.get("collectibles", true)) and need > 0:
		out.append([Words.cards_icon(), WorldWords.sentence("Collect %d %s: a focus room of your own, for good, no rent. No level needed. If every "
			% [need, WorldWords.name_in(Words.cards_name())] + "room is taken, the next one that frees up is yours.")])
	if bool(feats.get("smack", true)):
		out.append(["🛡️", "Inside a focus room you are shielded: a smack turns into a knock on the glass. Knocks wait until "
			+ "you come out. Coin penalties still count."])
	return out


## "Staff and up (Lv 5, 750 XP)", from the office's levels ("Lv 5 and up" when it has no such level); the level's name
## isolated (WorldWords.name_in), as it goes into a sentence.
static func _from_level(levels: Array, n: int) -> String:
	if n >= 1 and n <= levels.size() and levels[n - 1] is Dictionary:
		var l: Dictionary = levels[n - 1]
		return "%s and up (Lv %d, %s XP)" % [WorldWords.name_in(String(l.get("name", ""))), n, Ui.number(int(l.get("xp", 0)))]
	return "Lv %d and up" % n


static func _num(x: float) -> String:
	return str(snappedf(x, 0.1)).trim_suffix(".0")
