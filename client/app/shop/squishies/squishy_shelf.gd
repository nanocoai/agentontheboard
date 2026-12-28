# SPDX-License-Identifier: Apache-2.0
class_name SquishyShelf
extends Control
## A toy department inside Shop. Display only what the viewer owns. A purchase
## creates an unopened pack. The server chooses its contents on the second action.
signal back
signal closed

const Art := preload("res://app/shop/squishies/squishy_art.gd")
const GRAPE := Color("#60369d")
const NOTE := Color("#644f79")
const PINK := Color("#c43671")
const GOLD := Color("#ffc648")
const SHELL := Color("#fffaff")
var _shop: Button
var _dismiss: Button
var _title: Label
var _balance: Label
var _hero: Label
var _hint: Label
var action: Button
var _classroom: Button
var _zoom: Button
var _guide: Label
var _expanded := false
var _desks: DeskSquishies
var _collection: Label
var _count: Label
var _slots: Array[Art.Slot] = []
var _pictures: Texture2D
var _stage: SquishyStage
var _foil: Art.Foil
var _party: Art.Party
var _reveal: Tween
var _owner := ""
var _seen := -1
var _selected := -1
var _sample := -1
var _sealed := false
var _price := 0
var _coins := 0
var _pending := ""
var _receipt := 0
var _failure := ""
var _hero_rect := Rect2()
var _shelf_rect := Rect2()
var _track := Rect2()
var _badge := Rect2()
var _center := Vector2.ZERO
var _art_size := 0.0


func _ready() -> void:
	name = "SquishyShelf"
	layout_direction = Control.LAYOUT_DIRECTION_LTR
	mouse_filter = Control.MOUSE_FILTER_STOP
	clip_contents = true
	_shop = _button("BackToShop", _back)
	_shop.text_direction = Control.TEXT_DIRECTION_LTR
	_title = _label("Title", Art.INK)
	_balance = _label("Balance", Color("#734414"))
	_balance.text_direction = Control.TEXT_DIRECTION_LTR
	_dismiss = _button("Close", func() -> void: closed.emit())
	_dismiss.text = "×"
	_dismiss.tooltip_text = Hebrew.pick("Close", "סגירה")
	_foil = Art.Foil.new()
	_foil.name = "Wrapper"
	_foil.gui_input.connect(_tap_pack)
	add_child(_foil)
	_party = Art.Party.new()
	_party.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_party)
	_hero = _label("ToyName", Art.INK)
	_hint = _label("Hint", NOTE, 630)
	action = _button("Action", _press, true)
	_desks = get_tree().get_first_node_in_group(DeskSquishies.GROUP) as DeskSquishies
	_classroom = _button("PlayInClass", _bring, true)
	_classroom.text = Hebrew.pick("Play in class", "לשחק בכיתה")
	_classroom.hide()
	_zoom = _button("ZoomToy", _toggle_zoom)
	_zoom.draw.connect(_zoom_icon)
	_zoom.hide()
	_guide = _label("Gestures", NOTE, 620)
	_guide.hide()
	_collection = _label("Collection", Art.INK)
	_count = _label("Progress", GRAPE)
	_count.text_direction = Control.TEXT_DIRECTION_LTR
	for n in Squishies.COUNT:
		var slot := Art.Slot.new()
		slot.name = "Slot%d" % (n + 1)
		slot.index = n
		slot.pressed.connect(_show_toy.bind(n))
		add_child(slot)
		_slots.append(slot)
	resized.connect(_layout)
	sync()
	_layout()


func _label(id: String, color: Color, weight := 850) -> Label:
	var l := Ui.label("")
	l.name = id
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.add_theme_font_override("font", Ui.font(weight, true))
	l.add_theme_color_override("font_color", color)
	l.add_theme_constant_override("outline_size", 0)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.clip_text = true
	l.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	add_child(l)
	return l


func _button(id: String, cb: Callable, primary := false) -> Button:
	var b := Ui.button("", "", cb)
	b.name = id
	b.focus_mode = Control.FOCUS_ALL
	b.clip_text = true
	b.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	add_child(b)
	_tint(b, primary)
	return b


func _tint(b: Button, primary: bool) -> void:
	b.add_theme_font_override("font", Ui.font(830, true))
	for key in ["font_color", "font_pressed_color", "font_hover_color", "font_focus_color", "font_disabled_color"]:
		b.add_theme_color_override(key, Color.WHITE if primary else GRAPE)
	for key in ["normal", "hover", "pressed", "disabled"]:
		var fill := Color("#7842c4") if primary else Color("#f0e7fb")
		var line := Color("#542590") if primary else Color("#ded0ee")
		if key == "disabled":
			fill = Color("#8c779d")
			line = fill
		elif key == "hover":
			fill = fill.lightened(0.08) if primary else Color("#e2d2fa")
		elif key == "pressed":
			fill = fill.darkened(0.08)
		var style := Ui.box(fill, 25 if primary else 20, line, 0)
		style.border_width_bottom = (5 if primary else 2) if key in ["normal", "hover"] else 1
		b.add_theme_stylebox_override(key, style)
	b.add_theme_stylebox_override("focus", Ui.box(Color.TRANSPARENT, 21, GOLD, 3))


func sync() -> void:
	var state := Squishies.shelf()
	if state.is_empty():
		return
	if _owner != OfficeActions.me():
		_stop_reveal()
		_owner = OfficeActions.me()
		_expanded = false
		_sample = -1
		_selected = -1
		_seen = -1
		_pending = ""
		_failure = ""
		_receipt += 1
	_coins = int(Feed.score(_owner).get("coins", 0))
	_price = int(state.price)
	_sealed = bool(state.sealed)
	var owned: Array = state.owned
	var opened := _seen >= 0 and owned.size() > _seen
	var celebrate := opened and _pending == "open_squishy"
	if opened or (_pending == "buy_squishy" and _sealed):
		_pending = ""
		_failure = ""
		_receipt += 1
	if opened or (_seen < 0 and owned.size() == Squishies.COUNT):
		_sample = -1
		_selected = int(owned.back())
	elif not _owns(owned, _selected) and _selected != _sample:
		_selected = -1
	_seen = owned.size()
	if _seen > 0 and _pictures == null:
		_pictures = load(Squishies.ART + "shelf.webp") as Texture2D
	for slot in _slots:
		var id := slot.index
		var have := _owns(owned, id)
		slot.disabled = not have
		slot.focus_mode = Control.FOCUS_ALL if have else Control.FOCUS_NONE
		slot.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if have else Control.CURSOR_ARROW
		slot.tooltip_text = _toy_name(id) if have else ""
		if have and slot.picture == null:
			slot.picture = Art.atlas(_pictures, Rect2(176 * (id % 6), 176 * floori(id / 6.0), 176, 176))
		if not have:
			slot.picture = null
	_display(celebrate)


static func _owns(owned: Array, id: int) -> bool:
	return id >= 0 and (owned.has(id) or owned.has(float(id)))


static func _toy_name(id: int) -> String:
	return String(Squishies.NAMES_HE[id] if Hebrew.enabled else Squishies.NAMES[id])


## An explicit local sample link runs the real toy and its trick, with no
## fake ownership. The shelf and the sealed bag still belong to the viewer.
func try_sample(id: int) -> void:
	if OfficeActions.local and id in DeskSquishies.SAMPLES and _seen >= 0:
		_sample = id if _slots[id].disabled else -1
		_selected = id
		_expanded = true
		_display()


func _show_toy(id: int) -> void:
	if not _pending.is_empty() or _slots[id].disabled:
		return
	_failure = ""
	if id == _selected and _stage != null:
		_stage.squeeze()
		return
	_stop_reveal()
	_sample = -1
	_selected = id
	_display()


func _back() -> void:
	if _expanded:
		_toggle_zoom()
	else:
		back.emit()


func _toggle_zoom() -> void:
	if _selected >= 0:
		_expanded = not _expanded
		_display()


func _zoom_icon() -> void:
	var r := _zoom.size.x
	var k := r * 0.149
	for v: Vector2 in [Vector2(1,1), Vector2(-1,1), Vector2(-1,-1), Vector2(1,-1)]:
		var tip := _zoom.size * 0.5 + v * r * (0.095 if _expanded else 0.232)
		var stem := v * k * (1 if _expanded else -1)
		_zoom.draw_polyline(PackedVector2Array([tip + Vector2(0,stem.y), tip, tip + Vector2(stem.x,0)]), GRAPE, r * 0.065, true)


func _display(celebrate := false) -> void:
	var is_toy := _selected >= 0
	if not is_toy:
		_expanded = false
	_collection.visible = not _expanded
	_count.visible = not _expanded
	_zoom.visible = is_toy
	_zoom.tooltip_text = Hebrew.pick("Back to collection", "חזרה לאוסף") if _expanded else Hebrew.pick("Bigger play area", "הגדלת אזור המשחק")
	_zoom.queue_redraw()
	_shop.text = Hebrew.pick("‹  Toys", "האוסף  ›") if _expanded else Hebrew.pick("‹  Shop", "חנות  ›")
	_title.text = Hebrew.pick("Playtime", "זמן משחק") if _expanded else Hebrew.say("Squishies")
	_guide.text = Hebrew.pick("Stretch, spin or hold", "מותחים, מסובבים או מחזיקים")
	if is_toy and _stage == null:
		_stage = SquishyStage.new()
		_stage.name = "Toy"
		_stage.hint_changed.connect(_cue)
		add_child(_stage)
		move_child(_stage, _foil.get_index())
	if _stage != null:
		if is_toy and (_stage.get_meta("id", -1) != _selected or celebrate):
			_stage.display(_selected, celebrate)
			_stage.set_meta("id", _selected)
		_stage.visible = is_toy
	if celebrate:
		Sfx.play("chime", 1.24)
		if not Layout.less_motion.call():
			_celebrate()
	if not is_toy or _reveal == null or not _reveal.is_running():
		_stop_reveal()
		_foil.visible = not is_toy
	# The wrapper is a second open target only. Touching a preview never spends coins.
	var can_open := _sealed and not is_toy and _pending.is_empty()
	_foil.mouse_filter = Control.MOUSE_FILTER_STOP if can_open else Control.MOUSE_FILTER_IGNORE
	_foil.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if can_open else Control.CURSOR_ARROW
	for slot in _slots:
		slot.visible = not _expanded
		slot.selected = _selected == slot.index and not slot.disabled
		slot.queue_redraw()
	_balance.text = Ui.number(_coins)
	_count.text = "%d / %d" % [_seen, Squishies.COUNT]
	_collection.text = Hebrew.pick("Collection complete!", "האוסף הושלם!") if _seen == Squishies.COUNT else Hebrew.pick("My collection", "האוסף שלי")
	action.disabled = not _pending.is_empty()
	var show_class := is_toy and is_instance_valid(_desks)
	if _classroom.visible != show_class:
		_classroom.visible = show_class
		_tint(action, not show_class)
	_classroom.disabled = action.disabled
	if is_toy:
		_hero.text = _toy_name(_selected)
		if _sample >= 0:
			_hero.text += Hebrew.pick(" · Sample", " · דוגמה")
		_hint.text = _stage.game.hint()
		if _seen == Squishies.COUNT:
			action.text = Hebrew.pick("Magic!", "קסם!")
		else:
			action.text = Hebrew.pick("My pack", "השקית שלי") if _sealed else Hebrew.pick("Next pack", "לשקית הבאה")
			if _sample >= 0 and not _sealed:
				action.text = Hebrew.pick("See packs", "לשקיות")
	elif _sealed:
		_hero.text = Hebrew.pick("Ready to open!", "מוכנה לפתיחה!")
		_hint.text = Hebrew.pick("Already paid · Open any time", "כבר שילמת · אפשר לפתוח מתי שרוצים")
		action.text = Hebrew.pick("Open pack", "לפתוח את השקית")
	else:
		_hero.text = Hebrew.pick("Mystery pack", "שקית הפתעה")
		_hint.text = Hebrew.pick("One new squishy inside · No repeats", "בכל שקית סקווישי חדש · בלי כפילויות")
		action.text = Hebrew.pick("Buy pack · %d coins", "לקנות ב־%d מטבעות") % _price
		if _coins < _price:
			action.disabled = true
			var missing := _price - _coins
			_hint.text = Hebrew.pick("Earn one more coin to buy a pack", "חסר עוד מטבע אחד לשקית") if missing == 1 \
				else Hebrew.pick("Earn %d more coins to buy a pack", "חסרים עוד %d מטבעות לשקית") % missing
	if not _pending.is_empty():
		action.text = Hebrew.pick("Opening…", "פותחים…") if _pending == "open_squishy" else Hebrew.pick("Buying…", "קונים…")
	if not _failure.is_empty():
		_hint.text = _failure
	_hint.add_theme_color_override("font_color", NOTE if _failure.is_empty() else PINK)
	_layout()


func _cue(words: String) -> void:
	if _selected >= 0 and _failure.is_empty() and _pending.is_empty():
		_hint.text = words
		_place_hero()
		queue_redraw()


func _stop_reveal() -> void:
	if _reveal != null:
		_reveal.kill()
		_reveal = null
	_party.amount = 0.0
	_foil.split = 0.0


func _celebrate() -> void:
	_stop_reveal()
	_foil.show()
	_reveal = create_tween().set_parallel()
	_reveal.tween_property(_foil, "split", 1.0, 0.47).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT)
	_reveal.tween_property(_party, "amount", 1.0, 1.0).set_delay(0.12)
	_reveal.chain().tween_callback(_foil.hide)


func _tap_pack(event: InputEvent) -> void:
	if _sealed and _selected < 0 and event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT \
			and not event.pressed and Rect2(Vector2.ZERO, _foil.size).has_point(event.position):
		_press()


func _bring() -> void:
	if _selected < 0 or not _pending.is_empty() or _owner != OfficeActions.me() or not is_instance_valid(_desks):
		return
	if _desks.invite(_selected, _sample >= 0):
		closed.emit()
	else:
		_failure = Hebrew.pick("Everyone’s busy. Try again soon.", "כולם עסוקים. כדאי לנסות שוב עוד מעט.")
		_display()


func _press() -> void:
	if not _pending.is_empty() or action.disabled or not Squishies.available() or _owner != OfficeActions.me():
		return
	_failure = ""
	if _selected >= 0:
		if _seen == Squishies.COUNT:
			_stage.game.next()
			_stage.squeeze()
		else:
			_selected = -1
			_sample = -1
			_display()
		return
	_pending = "open_squishy" if _sealed else "buy_squishy"
	_receipt += 1
	var token := _receipt
	_display()
	var reply := await OfficeActions.send(_pending, {"pack": _seen + 1})
	if not is_inside_tree() or token != _receipt:
		return
	if not reply.get("ok", false):
		_failure = Hebrew.pick("Couldn’t save. Try again.", "השמירה נכשלה. אפשר לנסות שוב.") if reply.get("error") == "save" \
			else Hebrew.pick("Check your coins and try again.", "כדאי לבדוק את היתרה ולנסות שוב.")
		_pending = ""
	sync()
	if _pending.is_empty():
		return
	# A hosted action can be acknowledged before the new shelf reaches the device.
	# An old pack number can never spend the same coins twice.
	await get_tree().create_timer(8.0).timeout
	if is_inside_tree() and token == _receipt and not _pending.is_empty():
		_pending = ""
		_failure = Hebrew.pick("Still waiting. Check your connection.", "עדיין מחכים. כדאי לבדוק את החיבור.")
		sync()


static func _place(c: Control, x: float, y: float, w: float, h: float, font := 0.0) -> void:
	if font > 0:
		c.add_theme_font_size_override("font_size", roundi(font))
	c.position = Vector2(x, y).round()
	c.size = Vector2(maxf(0, w), maxf(0, h)).round()


static func _fit(c: Control, space: float, largest: float) -> float:
	var words := (c as Label).text if c is Label else (c as Button).text
	var f := c.get_theme_font("font")
	var extent := f.get_string_size(words, HORIZONTAL_ALIGNMENT_LEFT, -1, ceili(largest)).x
	return maxf(11.0, minf(largest, floorf(largest * space / maxf(1, extent))))


func _layout() -> void:
	if size.x < 130 or size.y < 155 or _slots.size() < Squishies.COUNT:
		return
	var ins := Layout.insets if Layout.phone else Vector4.ZERO
	var w := size.x - ins.x - ins.z
	var h := size.y - ins.y - ins.w
	var vertical := w < h * 0.96
	var narrow := w < 556
	var gap := clampf(minf(w, h) * 0.032, 8.0, 29.0)
	var inset := maxf(gap, (w - 1530) * 0.5)
	var left := ins.x + inset
	var usable := w - 2 * inset
	var right := left + usable
	var hh := clampf(h * 0.078, 41, 66) if not narrow else 42.0
	var hy := ins.y + gap * 0.72
	var close_w := clampf(hh * 0.9, 39, 54)
	var back_w := clampf(usable * 0.21, 58, 118)
	var bank_w := clampf(usable * 0.17, 59, 116)
	var bank_gap := gap * 0.54
	var bank_x := left + close_w + bank_gap if Hebrew.enabled else right - close_w - bank_gap - bank_w
	_place(_shop, right - back_w if Hebrew.enabled else left, hy, back_w, close_w, clampf(back_w * 0.21, 13, 21))
	_place(_dismiss, left if Hebrew.enabled else right - close_w, hy, close_w, close_w, close_w * 0.66)
	_badge = Rect2(bank_x, hy, bank_w, close_w)
	var token_side := minf(bank_w * 0.4, close_w * 0.76)
	var balance_w := bank_w - token_side - 5.0
	_place(_balance, bank_x + token_side + 2, hy, balance_w, close_w, _fit(_balance, balance_w - 3, clampf(close_w * 0.46, 16, 25)))
	var title_x := bank_x + bank_w if Hebrew.enabled else left + back_w
	var title_end := right - back_w if Hebrew.enabled else bank_x
	var title_w := title_end - title_x - 8
	if not narrow:
		title_w = 2.0 * minf(title_end - 0.5 * (left + right), 0.5 * (left + right) - title_x) - 8
		title_x = (left + right - title_w) * 0.5 - 4.0
	_place(_title, title_x + 4, hy + (close_w - hh) * 0.5, title_w, hh, _fit(_title, title_w, clampf(hh * 0.68, 24, 46)))
	var top := hy + close_w + gap * 0.91
	var remaining := h + ins.y - top - gap
	if vertical:
		var lower := minf(remaining * 0.435, usable * 0.75 + 42)
		_hero_rect = Rect2(left, top, usable, remaining - lower - gap)
		_shelf_rect = Rect2(left, top + remaining - lower, usable, lower)
	else:
		var hero_w := (usable - gap) * 0.446
		var slots_w := usable - gap - hero_w
		_hero_rect = Rect2(right - hero_w if Hebrew.enabled else left, top, hero_w, remaining)
		_shelf_rect = Rect2(left if Hebrew.enabled else right - slots_w, top, slots_w, remaining)
	if _expanded:
		_hero_rect = Rect2(left, top, usable, remaining)
		_shelf_rect = Rect2()
	_place_hero()
	if not _expanded:
		_place_slots()
	queue_redraw()


func _place_hero() -> void:
	var w := _hero_rect.size.x
	var h := _hero_rect.size.y
	var cx := _hero_rect.get_center().x
	var y := _hero_rect.position.y
	var margin := clampf(h * 0.04, 7, 32)
	var bh := clampf(h * 0.112, 42, 70)
	var bw := minf(w - 2 * margin, clampf(w * 0.74, 215, 383))
	var heading_h := clampf(h * 0.094, 28, 72)
	var caption_h := clampf(h * 0.063, 21, 46)
	var words_w := w - margin
	var by := _hero_rect.end.y - margin - bh
	var name_y := by - caption_h - heading_h - margin * 0.56
	var cap_y := name_y + heading_h - 2
	_place(_hero, cx - words_w * 0.5, name_y, words_w, heading_h, _fit(_hero, words_w - 6, heading_h * 0.71))
	_place(_hint, cx - words_w * 0.5, cap_y, words_w, caption_h, _fit(_hint, words_w - 6, clampf(caption_h * 0.61, 13, 22)))
	if _classroom.visible:
		var gap := clampf(w * 0.027, 6, 14)
		var each := minf((w - 2 * margin - gap) * 0.5, 224)
		var fs := minf(23, bh * 0.404)
		var a := cx - each - gap * 0.5
		var b := cx + gap * 0.5
		_place(action, b if Hebrew.enabled else a, by, each, bh, _fit(action, each - 10, fs))
		_place(_classroom, a if Hebrew.enabled else b, by, each, bh, _fit(_classroom, each - 10, fs))
	else:
		_place(action, cx - bw * 0.5, by, bw, bh, _fit(action, bw - 14, minf(24, bh * 0.415)))
	var tool := clampf(minf(w, h) * 0.147, 36, 52)
	var pad := clampf(minf(w, h) * 0.033, 6, 16)
	var zx := _hero_rect.position.x + pad if Hebrew.enabled else _hero_rect.end.x - pad - tool
	_place(_zoom, zx, y + pad, tool, tool)
	_guide.visible = _expanded and (name_y - y) > minf(w * 0.96, 720) + tool + pad
	if _guide.visible:
		var guide_w := w - 2 * (tool + 2 * pad)
		_place(_guide, cx - guide_w * 0.5, y + pad, guide_w, tool, _fit(_guide, guide_w - 6, 18))
		y += tool + pad
	var ah := maxf(0, name_y - y)
	_center = Vector2(cx, y + ah * 0.5)
	_art_size = minf(w * 0.82, ah * 0.9)
	var edge := _art_size if _selected < 0 else minf(w * 0.93, ah * 1.04)
	_place(_foil, cx - _art_size * 0.5, _center.y - _art_size * 0.5, _art_size, _art_size)
	_place(_party, cx - ah * 0.5, y, ah, ah)
	if _stage != null:
		_place(_stage, cx - edge * 0.5, _center.y - edge * 0.5, edge, edge)


func _place_slots() -> void:
	var rect := _shelf_rect
	var gap := clampf(minf(rect.size.x, rect.size.y) * 0.022, 4, 15)
	var inset := 1.55 * gap
	var header := clampf(rect.size.y * 0.093, 26, 60)
	var line := clampf(header * 0.192, 5, 10)
	var total := header + line + gap * 1.7
	var max_w := rect.size.x - inset * 2
	var max_h := rect.size.y - total - inset * 2
	var cell := minf((max_w - 5 * gap) / 6.0, (max_h - 3 * gap) / 4.0)
	var sw := clampf(cell * 1.11, cell, (max_w - 5 * gap) / 6.0)
	var sh := clampf(cell * 1.08, cell, (max_h - 3 * gap) / 4.0)
	var gw := sw * 6 + 5 * gap
	var x := rect.get_center().x - gw * 0.5
	var y := rect.get_center().y - (4 * sh + 3 * gap + total) * 0.5
	var count_w := minf(gw * 0.29, clampf(header * 2.33, 68, 129))
	var lw := gw - count_w - gap
	var px := minf(30, header * 0.628)
	_collection.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT if Hebrew.enabled else HORIZONTAL_ALIGNMENT_LEFT
	_place(_collection, x + count_w + gap if Hebrew.enabled else x, y, lw, header, _fit(_collection, lw, px))
	_place(_count, x if Hebrew.enabled else x + gw - count_w, y, count_w, header, _fit(_count, count_w - 4, minf(24, px)))
	_track = Rect2(x, y + header + gap * 0.3, gw, line)
	for slot in _slots:
		var i := slot.index
		var col := 5 - i % 6 if Hebrew.enabled else i % 6
		_place(slot, x + col * (sw + gap), y + total + floorf(i / 6.0) * (sh + gap), sw, sh)


func _draw() -> void:
	if not _hero_rect.has_area():
		return
	var rad := clampi(roundi(_hero_rect.size.y * 0.078), 19, 38)
	draw_style_box(Ui.box(Color("#f2e4ff"), rad), _hero_rect)
	if not _expanded:
		draw_style_box(Ui.box(Color.WHITE, rad, Color("#eadff4"), 2), _shelf_rect)
	var r := _art_size * 0.5
	draw_circle(_center, 1.03 * r, Color("#f9f0ff"), true, -1, true)
	draw_circle(_center, 0.91 * r, Color("#fff7ee"), true, -1, true)
	var playing := _stage != null and _stage.visible and _stage.game != null and _stage.game.playing()
	for i in (0 if playing else 8):
		var a := PI * (0.13 + 0.22 * (i % 4)) + PI * floorf(i / 4.0)
		var p := _center + Vector2.UP.rotated(a) * r * (0.97 + 0.06 * (i % 3))
		Art.star(self, p, clampf(r * (0.055 + 0.027 * (i % 3)), 3, 19), Art.COLOURS[i % 4], 0.23 * i, 5 if i in [1, 6] else 4)
	draw_style_box(Ui.box(Color("#fff1c3"), 26, Color("#ffe092"), 1), _badge)
	var cr := minf(_badge.size.x * 0.18, _badge.size.y * 0.30)
	var cp := Vector2(_badge.position.x + cr + 6, _badge.get_center().y)
	draw_circle(cp, cr, GOLD, true, -1, true)
	draw_circle(cp, cr * 0.82, Color("#e79822"), false, 1.25, true)
	Art.star(self, cp, cr * 0.59, Color("#fff9ca"), 0, 5)
	if not _expanded:
		draw_style_box(Ui.box(Art.LILAC, 5), _track)
	if not _expanded and _seen > 0:
		var len := _track.size.x * _seen / Squishies.COUNT
		var start := _track.end.x - len if Hebrew.enabled else _track.position.x
		draw_style_box(Ui.box(Color("#a575df"), 5), Rect2(start, _track.position.y, len, _track.size.y))
	if _title.size.x > 302:
		var font := _title.get_theme_font("font")
		var extent := font.get_string_size(_title.text, HORIZONTAL_ALIGNMENT_LEFT, -1, _title.get_theme_font_size("font_size")).x
		var c := _title.get_rect().get_center()
		var sign := 1.0 if Hebrew.enabled else -1.0
		Art.jelly(self, c + Vector2((extent * 0.5 + 32) * sign, 0), _title.size.y * 0.33, Color("#ffacca"), true)
