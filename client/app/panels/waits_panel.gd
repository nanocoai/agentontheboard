class_name WaitsPanel
extends Sheet
## Who waits on whom: "WAITING ON YOU" (with Yes / No / Message right in the row when the office lets the viewer
## answer) and "YOU ARE WAITING ON". Eight rows a section, then "+N more". A row over a day old is marked; a click
## opens the whole ask. The viewer can look at another person's waits ("Viewing: Bob", "↩ Me"); a guest picks
## who they are first (kept on this device).

const ROWS := 8

var viewing := ""
var _all := {}       ## section -> true when "+N more" was opened


func _init() -> void:
	place = Place.LEFT
	width = 430.0
	title = "Waiting"
	watch = PackedStringArray(["waits", "people", "viewer", "presence"])
	refresh_every = 30.0   # the ages move on, as the web's list does


func setup(arg: String) -> void:
	viewing = arg


func build() -> void:
	var me := OfficeActions.me()
	if viewing.is_empty():
		viewing = me if not me.is_empty() else String(AppSettings.get_value("hud", "viewing", ""))
	if viewing.is_empty() or Feed.person(viewing).is_empty():
		_pick_person()
		return
	var on := Hud.waits_on(viewing).filter(func(w: Dictionary) -> bool: return not ReplyBar.hidden(w))
	var by := Feed.waits_by(viewing).filter(func(w: Dictionary) -> bool: return not ReplyBar.hidden(w))
	var you := viewing == me
	var who := Words.name_of(viewing)
	set_titles("Waiting", ("%d waiting on you · you wait on %d" if you else "%d waiting on " + who + " · " + who + " waits on %d") % [on.size(), by.size()])
	var bar := Ui.hbox(8)
	bar.add_child(Ui.label("Viewing:", "Muted"))
	var pick := OptionButton.new()
	pick.focus_mode = Control.FOCUS_NONE
	var ids := _people()
	for i in ids.size():
		pick.add_item(Words.full_name(ids[i]) + ("  (you)" if ids[i] == me else ""), i)
		if ids[i] == viewing:
			pick.select(i)
	pick.item_selected.connect(func(i: int) -> void:
		viewing = ids[i]
		if me.is_empty():
			AppSettings.set_value("hud", "viewing", viewing)
		rebuild())
	bar.add_child(pick)
	if not you and not me.is_empty():
		bar.add_child(Ui.button("↩ Me", "Ghost", func() -> void:
			viewing = me
			rebuild()))
	body.add_child(bar)
	_section("on", ("Waiting on you" if you else "Waiting on " + who) + " · %d" % on.size(), on, true, you)
	if on.is_empty():
		body.add_child(Sheet.none("✅  Nobody is waiting on you." if you else "✅  Nobody is waiting on %s." % who))
	_section("by", ("You are waiting on" if you else who + " is waiting on") + " · %d" % by.size(), by, false, false)
	if by.is_empty():
		body.add_child(Sheet.none("Nothing open." if you else "%s is not waiting on anyone." % who))


func _section(key: String, heading: String, list: Array, on_viewer: bool, can_answer: bool) -> void:
	if list.is_empty():
		body.add_child(Sheet.caption(heading))
		return
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return String(a.get("since", "")) < String(b.get("since", "")))
	body.add_child(Sheet.caption(heading))
	var n := list.size() if _all.get(key, false) else mini(list.size(), ROWS)
	for i in n:
		body.add_child(_row(list[i], on_viewer, can_answer))
	if list.size() > n:
		body.add_child(Ui.button("+%d more" % (list.size() - n), "Ghost", func() -> void:
			_all[key] = true
			rebuild()))


func _row(w: Dictionary, on_viewer: bool, can_answer: bool) -> Control:
	var hours := Words.hours_since(String(w.get("since", "")))
	var v := Ui.vbox(4)
	var top := Ui.hbox(6)
	top.add_child(Ui.label(Words.wait_icon(w), ""))
	var other: String
	if on_viewer:
		other = Words.name_of(String(w.get("from", "")))
	else:
		var names := PackedStringArray()
		for t in w.get("to", []):
			names.append(Words.name_of(String(t)))
		other = "→ " + ", ".join(names)
	var nl := Ui.label(other, "Heading")
	nl.add_theme_font_size_override("font_size", 14)
	top.add_child(nl)
	top.add_child(Ui.spacer())
	var age := Ui.label("waiting " + Words.since(String(w.get("since", ""))), "Coins")
	age.add_theme_font_size_override("font_size", 12)
	age.add_theme_color_override("font_color", Color("ff6b81") if hours > 48.0 else (Ui.GOLD if hours > 8.0 else Ui.MUTED))
	top.add_child(age)
	v.add_child(top)
	var t := Ui.label(Words.wait_title(w), "", true)
	t.max_lines_visible = 3
	t.add_theme_font_size_override("font_size", 13)
	v.add_child(t)
	var pen: Dictionary = w.get("penalty", {}) if typeof(w.get("penalty")) == TYPE_DICTIONARY else {}
	# the penalty, then the links at the right; on a phone they wrap under each other when the line is too short
	var foot: Container = HFlowContainer.new() if Layout.phone else Ui.hbox(8)
	foot.add_theme_constant_override("h_separation", 12)
	if int(pen.get("now", 0)) > 0:
		var pl := Ui.label("−%d XP so far" % int(pen.get("now", 0)), "RedLabel")
		pl.add_theme_font_size_override("font_size", 12)
		foot.add_child(pl)
	if not Layout.phone:
		foot.add_child(Ui.spacer())
	var id := String(w.get("id", ""))
	foot.add_child(Ui.button("Read the whole ask ›", "Link", func() -> void: hud.open_panel("wait", id)))
	var url := Words.wait_url(w)
	if not url.is_empty():   # every ask with a thread, answerable here or not (the web's)
		var thread_btn := Ui.button("Open thread ↗", "Link", func() -> void: OS.shell_open(url))
		thread_btn.name = "OpenThread"
		thread_btn.tooltip_text = url
		foot.add_child(thread_btn)
	v.add_child(foot)
	if can_answer and ReplyBar.can_reply(w):
		var bar := ReplyBar.make(hud, w)
		bar.thread_link = false   # the row has it
		v.add_child(bar)
	var box := Ui.panel("RowHot" if hours > 24.0 else "Row", v)
	return box


func _pick_person() -> void:
	set_titles("Waiting", "Who are you? Pick yourself to see who waits on you.")
	for id in _people():
		var p := Feed.person(id)
		body.add_child(Sheet.row([HexBadge.make(Ui.colour_of(p), Ui.first_name(p).left(1), 24), Ui.label(Words.full_name(id), "Heading")],
			false, func() -> void:
				viewing = id
				AppSettings.set_value("hud", "viewing", id)
				rebuild()))


func _people() -> Array[String]:
	var ids: Array[String] = []
	for p: Dictionary in Feed.shown_people():
		ids.append(String(p["id"]))
	ids.sort_custom(func(a: String, b: String) -> bool: return Words.full_name(a) < Words.full_name(b))
	return ids
