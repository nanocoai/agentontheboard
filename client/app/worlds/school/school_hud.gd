# SPDX-License-Identifier: Apache-2.0
class_name SchoolHud
extends WorldHud
## The school's HUD (docs/worlds.md): the world HUD's parts (WorldHud: the mark, the viewer's level and coins, the
## menu, the ticker, toasts, the panels, Board, Shop and Clap, the camera's view button) with the class's own cards in
## place of a club's:
##   the class's level under its name ("Classroom · Level 2 · Busy bees": SchoolFeed.class_level),
##   my stars: today, this week and my streak of days with a checked task (SchoolFeed.stars),
##   today's tasks: the tasks on the whiteboard, each with its stars and how mine stands: ✅ the teacher checked it,
##   ⏳ it waits for her check, ⬜ not done yet (SchoolFeed.tasks).
## On the phone layout each card is one line, as the clubs' cards are.

const HELP_SCHOOL := "Drag · scroll · C camera · click the whiteboard for the board, the chest for the shop · S shop · Esc"
const DAYS := ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS := ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

var _task_rows: Array[Dictionary] = []   ## [{row, mark, title, stars}]


func _ready() -> void:
	super()
	var help := _help.get_child(0) as Label
	help.text = HELP_SCHOOL
	_help.reset_size()
	_help.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT, Control.PRESET_MODE_MINSIZE, 16)
	if office is SchoolWorld:
		(office as SchoolWorld).school_hud = self   # its chatter's bubbles keep clear of the cards (boxes)


## The HUD's cards and buttons on screen now, as global boxes: the HUD draws over the world's speech bubbles, so a
## bubble of the class's chatter keeps clear of them (SchoolWorld.take_line).
func boxes() -> Array[Rect2]:
	var out: Array[Rect2] = []
	for n: Node in find_children("*", "PanelContainer", true, false) + find_children("*", "BaseButton", true, false):
		var c := n as Control
		if c.is_visible_in_tree() and c.modulate.a > 0.5 and c.size.x > 8.0 and c.size.y > 8.0:
			out.append(c.get_global_rect())
	return out


func kind_name() -> String:
	return "Classroom"


func _build_world_cards() -> void:
	# my stars: three numbers side by side, each with its word under it
	var row := Ui.hbox(18)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var cells := []
	for w: String in ["today", "this week", "streak"]:
		var cell := Ui.vbox(0)
		cell.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var n := Ui.label("–", "Heading")
		n.add_theme_font_override("font", Ui.font(900, true))
		n.add_theme_font_size_override("font_size", 19)
		cell.add_child(n)
		var l := Ui.label(w, "Small")
		l.add_theme_color_override("font_color", Ui.MUTED)
		cell.add_child(l)
		row.add_child(cell)
		cells.append(n)
	_act_today = cells[0]
	_act_week = cells[1]
	_act_streak = cells[2]
	_act_today.add_theme_color_override("font_color", Ui.GOLD)
	_act_streak.add_theme_color_override("font_color", Ui.AMBER)
	var act := Ui.vbox(6)
	act.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var head := Ui.label("MY STARS", "Small")
	head.add_theme_font_override("font", Ui.spaced(800, 2))
	head.add_theme_color_override("font_color", Ui.GOLD)
	act.add_child(head)
	act.add_child(row)
	_act_compact = Ui.label("", "Coins")
	_act_compact.add_theme_color_override("font_color", Ui.TEXT)
	_act_compact.visible = false
	act.add_child(_act_compact)
	activity_card = _card(act)
	activity_card.name = "StarsCard"
	activity_card.tooltip_text = "Your stars today and this week, and how many days in a row the teacher checked a task of yours"
	_top_left.add_child(activity_card)
	# today's tasks: the whiteboard's, each with its stars and how mine stands
	var mv := Ui.vbox(5)
	mv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var top := Ui.hbox(8)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_match_head = Ui.label("TODAY'S TASKS", "Small")
	_match_head.add_theme_font_override("font", Ui.spaced(800, 2))
	_match_head.add_theme_color_override("font_color", Ui.MINT)
	top.add_child(_match_head)
	_match_when = Ui.label("", "Small")
	_match_when.add_theme_color_override("font_color", Ui.BODY)
	top.add_child(_match_when)
	mv.add_child(top)
	for i in 3:
		var tr := Ui.hbox(8)
		tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var mark := Ui.label("", "Small")
		mark.add_theme_font_size_override("font_size", 13)
		tr.add_child(mark)
		var title := Ui.label("", "Heading")
		title.add_theme_font_size_override("font_size", 14)
		tr.add_child(title)
		var st := Ui.label("", "Small")
		st.add_theme_font_size_override("font_size", 11)
		st.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		tr.add_child(st)
		mv.add_child(tr)
		_task_rows.append({"row": tr, "mark": mark, "title": title, "stars": st})
	_match_compact = Ui.label("", "Small")
	_match_compact.add_theme_color_override("font_color", Ui.TEXT)
	_match_compact.add_theme_font_size_override("font_size", 12)
	_match_compact.visible = false
	mv.add_child(_match_compact)
	match_card = _card(mv)
	match_card.name = "TasksCard"
	match_card.tooltip_text = "Today's tasks on the whiteboard: ✅ checked by the teacher, ⏳ waiting for her check"
	_top_left.add_child(match_card)


# --- state from the feed -------------------------------------------------------------------------------------------

func refresh() -> void:
	super()
	var lv := SchoolFeed.class_level()
	_mark_sub.text = "%s · Level %d · %s" % [kind_name(), int(lv["n"]), lv["name"]] if int(lv["n"]) > 0 else kind_name()
	if activity_card == null:
		return
	var me := OfficeActions.me()
	var s := SchoolFeed.stars(me)
	_act_today.text = "⭐ %d" % int(s["today"])
	_act_week.text = "%d" % int(s["week"])
	_act_streak.text = "🔥 %d %s" % [int(s["streak"]), "day" if int(s["streak"]) == 1 else "days"]
	_act_compact.text = "⭐ %d today · %d this week · 🔥 %d" % [int(s["today"]), int(s["week"]), int(s["streak"])]
	activity_card.visible = not me.is_empty() and me != SchoolWorld.teacher() and not _tv


## The tasks card: today's tasks and how mine stand (in place of a club's match).
func _refresh_match() -> void:
	if match_card == null:
		return
	var tasks := SchoolFeed.tasks(_task_rows.size())
	match_card.visible = not tasks.is_empty()
	if tasks.is_empty():
		return
	_match_when.text = _short_day(SchoolFeed.day())
	var me := OfficeActions.me()
	var done := 0
	for i in _task_rows.size():
		var row: Dictionary = _task_rows[i]
		(row["row"] as Control).visible = i < tasks.size()
		if i >= tasks.size():
			continue
		var t: Dictionary = tasks[i]
		var checked := (t["checked"] as PackedStringArray).has(me)
		var sent := (t["sent"] as PackedStringArray).has(me)
		if checked:
			done += 1
		(row["mark"] as Label).text = "✅" if checked else ("⏳" if sent else "⬜")
		(row["title"] as Label).text = String(t["title"])
		(row["title"] as Label).add_theme_color_override("font_color", Ui.MUTED if checked else Ui.TEXT)
		(row["stars"] as Label).text = "⭐".repeat(int(t["stars"]))
	_match_compact.text = "📋 %d of %d tasks done today" % [done, tasks.size()] if not me.is_empty() \
		else "📋 %d tasks today" % tasks.size()


## "Mon 7 Jan" for YYYY-MM-DD ("" for anything else).
static func _short_day(d: String) -> String:
	var t := Time.get_unix_time_from_datetime_string(d + "T12:00:00") if d.length() == 10 else 0
	if t <= 0:
		return ""
	var dt := Time.get_datetime_dict_from_unix_time(int(t))
	return "%s %d %s" % [DAYS[int(dt["weekday"]) % 7], int(dt["day"]), MONTHS[(int(dt["month"]) - 1) % 12]]


func _intro() -> void:
	var box := Ui.vbox(4)
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	box.grow_horizontal = Control.GROW_DIRECTION_BOTH
	box.grow_vertical = Control.GROW_DIRECTION_BOTH
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var t := Ui.label(String(Feed.office().get("name", kind_name())).to_upper(), "Big")
	t.add_theme_font_size_override("font_size", 46)
	t.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.5))
	t.add_theme_constant_override("shadow_offset_y", 3)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(t)
	var sub := Ui.label("%s · learn, earn stars, grow the class" % kind_name(), "Heading")
	sub.add_theme_color_override("font_color", Ui.MINT)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(sub)
	root.add_child(box)
	box.modulate.a = 0.0
	var tw := box.create_tween()
	tw.tween_interval(0.6)
	tw.tween_property(box, "modulate:a", 1.0, 0.4)
	tw.tween_interval(2.0)
	tw.tween_property(box, "modulate:a", 0.0, 0.5)
	tw.tween_callback(func() -> void:
		box.queue_free()
		ticker.intro())
