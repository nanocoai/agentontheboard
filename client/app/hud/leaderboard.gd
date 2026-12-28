class_name Leaderboard
extends PanelContainer
## Who has the most coins (then XP): a crown on the first, the viewer's own row in mint, the lower rows quieter.
## A click on a row opens that person's card. Rows slide to their new place when the order changes, and a row that
## earns flashes while its number counts up.

signal person_clicked(id: String)
signal rules_clicked

const ROW_H := 36.0
const WIDTH := 290.0
const MAX_ROWS := 12

var width := WIDTH       ## the box's width (the phone layout's leaderboard panel is wider)
var max_rows := MAX_ROWS ## rows shown before the list scrolls
var in_panel := false    ## in a panel of its own (LeaderboardSheet), which has the title and no padding
var _rows := {}          ## person id -> {root, rank, coins, lv, shown}
var _list: Control
var _scroll: ScrollContainer


func _ready() -> void:
	theme_type_variation = "Glass"
	custom_minimum_size.x = width
	mouse_filter = Control.MOUSE_FILTER_STOP
	var v := Ui.vbox(6)
	add_child(v)
	var head := Ui.hbox(6)
	if not in_panel:
		head.add_child(Ui.label("LEADERBOARD", "Caption"))
	head.add_child(Ui.spacer())
	var how := Ui.button("❓ How to earn", "Link", func() -> void: rules_clicked.emit())
	how.add_theme_font_size_override("font_size", 12)
	head.add_child(how)
	v.add_child(head)
	_scroll = SwipeList.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	v.add_child(_scroll)
	_list = Control.new()
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_list.mouse_filter = Control.MOUSE_FILTER_PASS
	_scroll.add_child(_list)
	Feed.changed.connect(func(s: PackedStringArray) -> void:
		if "scores" in s or "people" in s or "viewer" in s:
			refresh())
	refresh()


## The people who play, best first.
static func ranking() -> Array[String]:
	var ids: Array[String] = []
	for p: Dictionary in Feed.shown_people():
		ids.append(String(p["id"]))
	ids.sort_custom(func(a: String, b: String) -> bool:
		var sa := Feed.score(a)
		var sb := Feed.score(b)
		if int(sa.get("coins", 0)) != int(sb.get("coins", 0)):
			return int(sa.get("coins", 0)) > int(sb.get("coins", 0))
		if int(sa.get("xp", 0)) != int(sb.get("xp", 0)):
			return int(sa.get("xp", 0)) > int(sb.get("xp", 0))
		return a < b)
	return ids


func refresh() -> void:
	var ids := ranking()
	for id: String in _rows.keys():
		if id not in ids:
			(_rows[id]["root"] as Control).queue_free()
			_rows.erase(id)
	var me := OfficeActions.me()
	for i in ids.size():
		var id := ids[i]
		if not _rows.has(id):
			_rows[id] = _make_row(id)
			(_rows[id]["root"] as Control).position.y = i * ROW_H
		var r: Dictionary = _rows[id]
		var root := r["root"] as Button
		var s := Feed.score(id)
		var coins := int(s.get("coins", 0))
		# a new club, where nobody has a coin yet, has no champion
		(r["rank"] as Label).text = "👑" if i == 0 and (coins > 0 or not WorldWords.is_club()) else str(i + 1)
		(r["lv"] as Label).text = Hebrew.say("Lv %d") % int((s.get("level", {}) as Dictionary).get("n", 1))
		if coins != int(r["target"]):
			if coins > int(r["target"]) and int(r["target"]) >= 0:
				_flash(root)
			r["target"] = coins
			var tw := root.create_tween()
			tw.tween_method(func(x: float) -> void:
				r["shown"] = x
				(r["coins"] as Label).text = Ui.number(roundi(x)), float(r["shown"]), float(coins), 0.8) \
				.set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		root.modulate.a = 1.0 if i < 5 or id == me else 0.72
		root.add_theme_stylebox_override("normal", Ui.box(Color(Ui.MINT, 0.12) if id == me else Color(0, 0, 0, 0), 10))
		var y := i * ROW_H
		if absf(root.position.y - y) > 0.5:
			var tw2 := root.create_tween()
			tw2.tween_property(root, "position:y", y, 0.6).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_list.custom_minimum_size.y = ids.size() * ROW_H
	_scroll.custom_minimum_size.y = minf(ids.size(), max_rows) * ROW_H


## Where a person's coin count is on screen (flying coins go there), or Vector2.INF.
func coins_at(id: String) -> Vector2:
	if not visible or not _rows.has(id):
		return Vector2.INF
	var l := _rows[id]["coins"] as Label
	return l.get_global_rect().get_center()


func pulse(id: String) -> void:
	if _rows.has(id):
		_flash(_rows[id]["root"] as Control)


func _make_row(id: String) -> Dictionary:
	var b := Button.new()
	b.flat = false
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.size = Vector2(width - (10.0 if in_panel else 24.0), ROW_H - 4.0)
	b.custom_minimum_size = b.size
	for state: String in ["hover", "pressed", "hover_pressed"]:
		b.add_theme_stylebox_override(state, Ui.box(Color(Ui.MINT, 0.1), 10))
	b.pressed.connect(func() -> void: person_clicked.emit(id))
	var h := Ui.hbox(8)
	h.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	h.offset_left = 6
	h.offset_right = -6
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(h)
	var rank := Ui.label("", "Small")
	rank.custom_minimum_size.x = 18
	rank.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	rank.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(rank)
	var p := Feed.person(id)
	h.add_child(HexBadge.make(Ui.colour_of(p), Ui.first_name(p).left(1), 22))
	var n := Ui.label(Ui.first_name(p), "Heading")
	n.add_theme_font_size_override("font_size", 14)
	n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	n.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	n.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	n.clip_text = true
	h.add_child(n)
	var lv := Ui.label("", "MintLabel")
	lv.add_theme_font_size_override("font_size", 11)
	var lvp := PanelContainer.new()
	lvp.add_theme_stylebox_override("panel", Ui.box(Color(Ui.MINT, 0.12), 6, Color(Ui.MINT, 0.35), 1, Vector4(5, 0, 5, 1)))
	lvp.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	lvp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	lvp.add_child(lv)
	h.add_child(lvp)
	var coins := Ui.label("0", "Coins")
	coins.custom_minimum_size.x = 56
	coins.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	coins.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(coins)
	_list.add_child(b)
	return {"root": b, "rank": rank, "coins": coins, "lv": lv, "shown": 0.0, "target": -1}


func _flash(c: Control) -> void:
	var tw := c.create_tween()
	tw.tween_property(c, "self_modulate", Color(1.6, 1.35, 0.7), 0.12)
	tw.tween_property(c, "self_modulate", Color.WHITE, 0.7)
