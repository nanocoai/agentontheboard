class_name VelocityPanel
extends Sheet
## The team's last days (feed section team): totals, a bar a day (messages, approvals, merges, asks), the hours
## people are busy, the office's level, the work queue, and everyone's level, XP and coins.

const SERIES := [["messages", "Messages", Color("5ff5d2")], ["approvals", "Approvals", Color("3dd6ff")],
	["merges", "Merges", Color("ffd166")], ["asks", "Asks", Color("ff7eb6")]]


func _init() -> void:
	place = Place.CENTER
	width = 820.0
	title = "Velocity"
	watch = PackedStringArray(["team", "scores"])


func build() -> void:
	var t: Dictionary = Feed.snapshot.get("team", {})
	var days := roundi(float(t.get("window_seconds", 7 * 86400)) / 86400.0)
	set_titles("📊  Velocity · last %d days" % days, String(Feed.office().get("name", "")))
	if t.is_empty():
		body.add_child(Sheet.none("This office does not share team numbers."))
		return
	var tot: Dictionary = t.get("totals", {})
	var tiles := Ui.hbox(8)
	for k: Array in [["messages", "messages"], ["approvals", "approvals"], ["merges", "merges"], ["asks", "asks"], ["people", "people"]]:
		tiles.add_child(_tile(Ui.number(int(tot.get(k[0], 0))), k[1]))
	var med: Variant = tot.get("median_first_answer_seconds")
	tiles.add_child(_tile(("< 1 min" if float(med) < 60.0 else Ui.ago(float(med))) if med != null else "—", "first answer (median)"))
	body.add_child(tiles)
	var daily: Array = t.get("daily", [])
	if not daily.is_empty():
		body.add_child(Sheet.caption("A day at a time"))
		var chart := BarChart.new()
		chart.days = daily
		chart.series = SERIES
		chart.custom_minimum_size = Vector2(0, 190)
		body.add_child(Ui.panel("Card", chart))
		var legend := Ui.hbox(14)
		for s: Array in SERIES:
			var l := Ui.label("■ " + String(s[1]), "Small")
			l.add_theme_color_override("font_color", s[2])
			legend.add_child(l)
		body.add_child(legend)
	var hourly: Array = t.get("hourly", [])
	if hourly.size() > 24:
		# messages an hour over the window, oldest first: a row a day, a column an hour (office time)
		body.add_child(Sheet.caption("Messages by the hour (office time)"))
		var heat := WeekHeat.new()
		heat.hours = hourly
		heat.offset_s = float(Feed.office().get("utc_offset_minutes", 0)) * 60.0
		heat.start = Feed.parse_time(String(Feed.snapshot.get("generated_at", ""))) - float(t.get("window_seconds", hourly.size() * 3600))
		if heat.start <= 0.0:
			heat.start = Feed.now() - hourly.size() * 3600.0
		heat.custom_minimum_size = Vector2(0, heat.rows() * 15.0 + 22.0)
		body.add_child(Ui.panel("Card", heat))
	elif hourly.size() == 24:
		body.add_child(Sheet.caption("Busy hours (office time)"))
		var strip := HourStrip.new()
		strip.hours = hourly
		strip.custom_minimum_size = Vector2(0, 54)
		body.add_child(Ui.panel("Card", strip))
	var lvl: Dictionary = t.get("office_level", {})
	var q: Dictionary = t.get("queue", {})
	if not lvl.is_empty() or not q.is_empty():
		var row := Ui.hbox(8)
		if not lvl.is_empty():
			row.add_child(_tile("Lv %d" % int(lvl.get("n", 1)), WorldWords.sentence("office level · " + WorldWords.name_in(String(lvl.get("name", ""))))))
		if not q.is_empty():
			row.add_child(_tile(Ui.number(int(q.get("open", 0))), "open in the queue"))
			row.add_child(_tile(Ui.number(int(q.get("done_today", 0))), "done today"))
			row.add_child(_tile(Ui.number(int(q.get("done_week", 0))), "done this week"))
		body.add_child(row)
		var ladder: Array = (Feed.office().get("rules", {}) as Dictionary).get("office_levels", []) if typeof(Feed.office().get("rules")) == TYPE_DICTIONARY else []
		if not ladder.is_empty():
			var flow := HFlowContainer.new()
			flow.add_theme_constant_override("h_separation", 6)
			for i in ladder.size():
				var here := i + 1 == int(lvl.get("n", 0))
				var chip := Ui.label(WorldWords.sentence("Lv %d %s" % [i + 1, WorldWords.name_in(String((ladder[i] as Dictionary).get("name", "")))]), "MintLabel" if here else "Small")
				flow.add_child(Ui.panel("Pill", chip))
			body.add_child(flow)
	body.add_child(Sheet.caption("People"))
	var g := GridContainer.new()
	g.columns = 4
	g.add_theme_constant_override("h_separation", 18)
	g.add_theme_constant_override("v_separation", 4)
	for h: String in ["Name", "Level", "XP", "Coins"]:
		g.add_child(Ui.label(h.to_upper(), "Caption"))
	var ids := Leaderboard.ranking()
	ids.sort_custom(func(a: String, b: String) -> bool: return int(Feed.score(a).get("xp", 0)) > int(Feed.score(b).get("xp", 0)))
	for id in ids:
		var s := Feed.score(id)
		var n := Ui.label(Words.full_name(id), "Heading")
		n.add_theme_font_size_override("font_size", 13)
		n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		g.add_child(n)
		var lv: Dictionary = s.get("level", {}) if typeof(s.get("level")) == TYPE_DICTIONARY else {}
		var lname := String(lv.get("name", ""))
		g.add_child(Ui.label(WorldWords.sentence("Lv %d" % int(lv.get("n", 1)) + ((" · " + WorldWords.name_in(lname)) if not lname.is_empty() else "")), "Muted"))
		g.add_child(Ui.label(Ui.number(int(s.get("xp", 0))), ""))
		g.add_child(Ui.label(Ui.number(int(s.get("coins", 0))), "Coins"))
	body.add_child(g)


func _tile(big: String, small: String) -> Control:
	var v := Ui.vbox(0)
	var b := Ui.label(big, "Big")
	b.add_theme_font_size_override("font_size", 26)
	v.add_child(b)
	v.add_child(Ui.label(small, "Small"))
	var t := Ui.panel("Tile", v)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return t


## Bars a day, the series side by side, with the day's name under them.
class BarChart:
	extends Control
	var days: Array = []
	var series: Array = []

	func _draw() -> void:
		if days.is_empty():
			return
		var top := 0
		for d: Dictionary in days:
			for s: Array in series:
				top = maxi(top, int(d.get(s[0], 0)))
		top = maxi(top, 1)
		var f := Ui.font(600)
		var w := size.x / days.size()
		var bw := minf(14.0, (w - 18.0) / series.size())
		var base := size.y - 22.0
		for i in days.size():
			var d: Dictionary = days[i]
			var x0 := i * w + (w - bw * series.size()) * 0.5
			for k in series.size():
				var v := int(d.get(series[k][0], 0))
				var h := (base - 8.0) * float(v) / top
				var r := Rect2(x0 + k * bw + 1.0, base - h, bw - 2.0, h)
				if h > 0.5:
					draw_rect(r, series[k][2])
			var date := String(d.get("date", ""))
			var label := date.substr(5) if date.length() >= 10 else date
			var day := Time.get_datetime_dict_from_datetime_string(date + "T12:00:00", true)
			if day.has("weekday"):
				label = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][int(day["weekday"])]
			var tw := f.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x
			draw_string(f, Vector2(i * w + (w - tw) * 0.5, size.y - 4.0), label, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Ui.MUTED)
		draw_line(Vector2(0, base), Vector2(size.x, base), Color(1, 1, 1, 0.12), 1.0)


## 24 cells, brighter where people are busier.
class HourStrip:
	extends Control
	var hours: Array = []

	func _draw() -> void:
		var top := 1
		for h in hours:
			top = maxi(top, int(h))
		var w := size.x / 24.0
		var f := Ui.font(600)
		for i in 24:
			var a := float(int(hours[i])) / top
			draw_rect(Rect2(i * w + 1.0, 0.0, w - 2.0, size.y - 18.0), Color(Ui.MINT, 0.08 + 0.82 * a))
			if i % 3 == 0:
				draw_string(f, Vector2(i * w + 2.0, size.y - 3.0), "%02d" % i, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Ui.DIM)


## A week of hours: a row a day (oldest at the top), a column an hour of the office's day, brighter where more
## messages were.
class WeekHeat:
	extends Control
	var hours: Array = []
	var start := 0.0       ## unix time of the first hour
	var offset_s := 0.0    ## the office's UTC offset

	func _day(i: int) -> int:
		return floori((start + i * 3600.0 + offset_s) / 86400.0)

	func rows() -> int:
		return _day(hours.size() - 1) - _day(0) + 1 if not hours.is_empty() else 0

	func _draw() -> void:
		if hours.is_empty():
			return
		var top := 1
		for h in hours:
			top = maxi(top, int(h))
		var f := Ui.font(600)
		var left := 34.0
		var w := (size.x - left) / 24.0
		var rh := 15.0
		var d0 := _day(0)
		for r in rows():
			var day := Time.get_datetime_dict_from_unix_time(int((d0 + r) * 86400.0))
			var name: String = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][int(day["weekday"])]
			draw_string(f, Vector2(0, r * rh + 11.0), name, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Ui.DIM)
			for c in 24:
				draw_rect(Rect2(left + c * w + 1.0, r * rh + 1.0, w - 2.0, rh - 2.0), Color(1, 1, 1, 0.035))
		for i in hours.size():
			var local := start + i * 3600.0 + offset_s
			var r := _day(i) - d0
			var c := int(fposmod(local, 86400.0) / 3600.0)
			var a := float(int(hours[i])) / top
			if a > 0.0:
				draw_rect(Rect2(left + c * w + 1.0, r * rh + 1.0, w - 2.0, rh - 2.0), Color(Ui.MINT, 0.12 + 0.83 * a))
		for c in range(0, 24, 3):
			draw_string(f, Vector2(left + c * w + 2.0, rows() * rh + 14.0), "%02d" % c, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Ui.DIM)
