class_name ShopPanel
extends Sheet
## The shop (feed sections shop, rooms and collectibles; actions buy, wear, unwear, show, hide, donate, rent_room
## and buy_collectible). Left: a try-on stage with a person's character. Right: the viewer's locker: tabs, item
## cards, and a dock with the chosen item and what can be done with it. On the phone layout (Layout) the shop fills
## the screen with the stage over the locker (34 / 66; side by side 40 / 60 on a phone turned sideways), the close
## button in the top right corner, as every panel's, and the stage's reset on its picture, the tabs in
## one row that scrolls sideways, two cards a row (three sideways) and the dock's buttons under the chosen item, as
## the web's. Anything can be tried on anyone (nothing
## is bought by trying); the viewer buys, wears and places only their own things. The office says what is on sale
## and what each thing costs; the server says yes or no.

const TAB_ICONS := {"all": "✨", "wear": "🎩", "headgear": "🎩", "back": "🎒", "outfit": "👔", "aura": "⚡",
	"desk": "🪴", "furniture": "🪑", "pets": "🐾", "smack": "🔨", "smoke": "🚬", "racket": "🎾", "office": "🏢",
	"cards": "🃏", "owned": "📦", "kit": "👕", "fans": "🧣", "trophies": "🏆", "moves": "🎉"}
## What a person can do in the demo office once "Acting as" them (the demo plays these locally).
const DEMO_CAN := ["buy", "wear", "unwear", "show", "hide", "donate", "buy_collectible", "rent_room", "hello", "clap",
	"reply", "request", "ask_why"]
const CARD_W := 152.0
const CARD_H := 206.0
const KIND_WORDS := {"hat": "headgear", "back": "back", "outfit": "outfit", "aura": "aura", "pet": "pet",
	"deskset": "desk set", "chair": "chair", "desk": "on the desk", "floor": "by the desk", "gear": "desk gear",
	"smoke": "smoke break", "racket": "racket", "shirt": "shirt", "feet": "shoes", "hands": "on the hands",
	"neck": "scarf", "celebration": "celebration", "shelf": "trophy"}
const DONATE := [10, 25, 50]

var _who := ""                 ## whose character the stage shows
var _want_who := ""            ## opened from someone's card: try things on them
var _tab := "all"
var _sel := ""                 ## the chosen catalogue item id, or "card:<id>", "upgrade:<id>", "room"
var _tried := {}               ## slot → catalogue id tried on the stage, not bought
var _sending := false
var _confirm := ""             ## a one-of-one card waiting for its second tap
var _stage: TryStage
var _people: OptionButton
var _people_ids: Array[String] = []
var _owner_lbl: Label             ## who buys here (the web's owner bar)
var _acting: OptionButton         ## the demo office: "Acting as" anyone in it
var _title_lbl: Label
var _coins_lbl: Label
var _tabs: Container              ## where the tab buttons go: _tabs_flow, or _tabs_row on the phone layout
var _tabs_flow: HFlowContainer
var _tabs_row: HBoxContainer
var _tabs_scroll: ScrollContainer
var _split: BoxContainer
var _left: Control
var _right: Control
var _left_top: HBoxContainer      ## each side's first row
var _right_top: HBoxContainer
var _reset: Button                ## the stage's view back to the front: in the left side's first row, or on a phone ...
var _corner: MarginContainer      ## ... in the corner of the stage's picture
var _hint: Label
var _info: Label
var _list: VBoxContainer
var _list_scroll: ScrollContainer
var _dock: PanelContainer
var _queued_refresh := false
var _shelf: SquishyShelf
var _sample := -1


func _init() -> void:
	place = Place.CENTER
	width = 1500.0


## arg: a tab id, a person id (opened from their card: the stage shows them), or "try:<person>:<tab>:<item>" (back
## after "▶ Try the hit", on the same item).
func setup(arg: String) -> void:
	if OfficeActions.local and arg in ["sample:mochi", "sample:boba"]:
		_sample = 0 if arg == "sample:mochi" else 1
		_tab = "squishies"
		return
	if arg.begins_with("try:"):
		var parts := arg.split(":")
		if parts.size() >= 4:
			_want_who = parts[1]
			_tab = parts[2] if not parts[2].is_empty() else "all"
			_sel = ":".join(parts.slice(3))   # an item id, or "upgrade:<id>"
		return
	if not Feed.person(arg).is_empty():
		_want_who = arg
	elif not arg.is_empty():
		_tab = arg


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var dim := ColorRect.new()
	dim.color = Color(0.02, 0.035, 0.08, 0.72)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	dim.gui_input.connect(func(e: InputEvent) -> void:   # the dim edge round the shop closes it, as the web's backdrop
		if press_closes(e) and (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
			close())
	add_child(dim)
	frame = Ui.panel("Sheet")
	frame.mouse_filter = Control.MOUSE_FILTER_STOP
	frame.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	frame.offset_left = 18
	frame.offset_top = 18
	frame.offset_right = -18
	frame.offset_bottom = -18
	add_child(frame)
	_split = BoxContainer.new()
	frame.add_child(_split)
	_left = _build_left()
	_split.add_child(_left)
	_right = _build_right()
	_split.add_child(_right)
	_apply_layout(false)
	Layout.changed.connect(_apply_layout)
	Feed.changed.connect(_on_feed)
	get_viewport().disable_3d = true   # the shop covers the office: draw only the stage
	_refresh()
	_wait_for_people()
	frame.modulate.a = 0.0
	frame.pivot_offset = get_viewport_rect().size * 0.5
	var tw := create_tween()
	tw.tween_property(frame, "modulate:a", 1.0, 0.18)
	tw.tween_callback(_stage.start)
	_shopping(true)


func _exit_tree() -> void:
	if get_viewport() != null:
		get_viewport().disable_3d = false
	_shopping(false)


func foot() -> Control:
	return _shelf.action if _shelf != null and _shelf.visible else _dock


## The viewer's character walks to the shop while the shop is open (others see "🛍️ Shopping").
func _shopping(on: bool) -> void:
	if hud == null or not is_instance_valid(hud.office) or hud.office.director == null or OfficeActions.me().is_empty():
		return
	if hud.office.director.has_method("shopping"):
		hud.office.director.call("shopping", OfficeActions.me(), on)
	_tell(on)


## Tells the others in a live office that the shop is open or closed, or what is tried on.
func _tell(on: bool, item := "") -> void:
	if hud == null or not hud.live or not is_instance_valid(hud.office) or not hud.office.live:
		return
	var link := get_tree().root.get_node_or_null("Link")
	if link != null and link.has_method("send_shop"):
		link.call("send_shop", on, item)


# --- layout ------------------------------------------------------------------------------------------------------

func _build_left() -> Control:
	var left := Ui.vbox(10)
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left.size_flags_stretch_ratio = 0.62
	var top := Ui.hbox(8)
	top.add_child(Ui.label("Trying on", "Caption"))
	_people = OptionButton.new()
	_people.focus_mode = Control.FOCUS_NONE
	_people.item_selected.connect(func(i: int) -> void:
		_who = _people_ids[i]
		_tried.clear()
		_show_stage_person())
	top.add_child(_people)
	top.add_child(Ui.spacer())
	_reset = Ui.button("↺", "Close", func() -> void: _stage.reset_view())
	_reset.tooltip_text = "Turn back to the front (or double-click the stage)"
	top.add_child(_reset)
	_left_top = top
	left.add_child(top)
	_owner_lbl = Ui.label("", "Small")
	var own := Ui.panel("Pill", _owner_lbl)
	own.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	left.add_child(own)
	_stage = TryStage.new()
	_stage.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var mask := Ui.panel("Card", _stage)
	mask.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	mask.size_flags_vertical = Control.SIZE_EXPAND_FILL
	mask.add_theme_stylebox_override("panel", Ui.box(Color("0c1430"), 18))
	_corner = MarginContainer.new()
	_corner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_corner.size_flags_horizontal = Control.SIZE_SHRINK_END
	_corner.size_flags_vertical = Control.SIZE_SHRINK_END
	_corner.add_theme_constant_override("margin_right", 6)
	_corner.add_theme_constant_override("margin_bottom", 6)
	mask.add_child(_corner)
	left.add_child(mask)
	var emotes := Ui.hbox(6)
	emotes.alignment = BoxContainer.ALIGNMENT_CENTER
	for e: Array in [["pose", "🕺 Pose"], ["wave", "👋 Wave"], ["cheer", "🙌 Cheer"], ["dance", "💃 Dance"]]:
		emotes.add_child(Ui.button(e[1], "Chip", func() -> void: _stage.emote(e[0])))
	left.add_child(emotes)
	_hint = Ui.label("Drag to turn · scroll to come closer · trying on is free", "Small")
	left.add_child(_hint)
	return left


func _build_right() -> Control:
	var right := Ui.vbox(10)
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var top := Ui.hbox(10)
	_title_lbl = Ui.label("", "Title")
	_title_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_title_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_title_lbl.clip_text = true
	top.add_child(_title_lbl)
	_acting = OptionButton.new()
	_acting.name = "ActingAs"
	_acting.focus_mode = Control.FOCUS_NONE
	_acting.tooltip_text = WorldWords.of("The demo office: shop as anyone in it")
	_acting.visible = false
	_acting.item_selected.connect(func(i: int) -> void: _act_as(String(_acting.get_item_metadata(i))))
	top.add_child(_acting)
	_coins_lbl = Ui.label("", "Coins")
	_coins_lbl.add_theme_font_size_override("font_size", 17)
	top.add_child(Ui.panel("Pill", _coins_lbl))
	_x = Ui.button("×", "Close", close)
	_x.tooltip_text = "Close (Esc)"
	top.add_child(_x)
	_right_top = top
	right.add_child(top)
	# every tab in sight: they wrap to a second row in a narrow window; one row that scrolls sideways on a phone
	_tabs_flow = HFlowContainer.new()
	_tabs_flow.add_theme_constant_override("h_separation", 2)
	_tabs_flow.add_theme_constant_override("v_separation", 4)
	right.add_child(_tabs_flow)
	_tabs_scroll = SwipeList.new()
	_tabs_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	_tabs_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_tabs_row = Ui.hbox(8)
	_tabs_scroll.add_child(_tabs_row)
	right.add_child(_tabs_scroll)
	_tabs = _tabs_flow
	_info = Ui.label("", "Muted", true)
	right.add_child(_info)
	_list_scroll = SwipeList.new()
	_list_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_list_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_list = Ui.vbox(10)
	_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_list_scroll.add_child(_list)
	right.add_child(_list_scroll)
	_dock = Ui.panel("Glass")
	_dock.custom_minimum_size.y = 108
	right.add_child(_dock)
	return right


## The shop for the layout: full screen, stacked or side by side, the tabs' row, the hint (not on a phone), and the
## list again for the cards' width.
func _apply_layout(rebuild_list := true) -> void:
	var phone := Layout.phone
	var ins := Layout.insets
	var m := 0.0 if phone else 18.0
	frame.offset_left = m
	frame.offset_top = m
	frame.offset_right = -m
	frame.offset_bottom = -m
	if phone:
		frame.add_theme_stylebox_override("panel", Ui.box(Ui.FIELD, 0, Color(0, 0, 0, 0), 0,
			Vector4(10.0 + ins.x, 8.0 + ins.y, 10.0 + ins.z, 10.0 + ins.w)))
	else:
		frame.remove_theme_stylebox_override("panel")
	var stacked := phone and not Layout.landscape
	_split.vertical = stacked
	_split.add_theme_constant_override("separation", 10 if phone else 18)
	for c: Control in [_left, _right]:
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_left.size_flags_stretch_ratio = (0.34 if stacked else 0.4) if phone else 0.62
	_right.size_flags_stretch_ratio = (0.66 if stacked else 0.6) if phone else 1.0
	_put(_x, _left_top if stacked else _right_top)
	_put(_reset, _corner if phone else _left_top)
	for names: OptionButton in [_people, _acting]:   # a phone: a list takes what its row leaves, a long name ends in "…"
		names.fit_to_longest_item = not phone
		names.clip_text = phone
		names.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS if phone else TextServer.OVERRUN_NO_TRIMMING
		names.size_flags_horizontal = Control.SIZE_EXPAND_FILL if phone else Control.SIZE_FILL
	_owner_line()
	(_left_top.get_child(2) as Control).visible = not phone   # the space after it
	_hint.visible = not phone
	_tabs_scroll.visible = phone
	_tabs_flow.visible = not phone
	for c in (_tabs_flow if phone else _tabs_row).get_children():
		c.get_parent().remove_child(c)
		c.queue_free()
	_tabs = _tabs_row if phone else _tabs_flow
	if rebuild_list:
		_refresh()


## A card's least width (CardGrid fills the row from there): the desktop's, or on the phone layout two to a row (three on
## a phone turned sideways).
func _card_w() -> float:
	if not Layout.phone:
		return CARD_W
	var ins := Layout.insets
	var w := get_viewport_rect().size.x - 20.0 - ins.x - ins.z
	if Layout.landscape:
		w = (w - 10.0) * 0.6
	var cols := 3 if Layout.landscape else 2
	return floorf((w - 10.0 * (cols - 1) - 10.0) / cols)


## A small button to the end of its place in this layout, with the look it has there.
static func _put(b: Button, to: Container) -> void:
	if b.get_parent() != to:
		b.reparent(to, false)
	_square(b)


# --- feed ----------------------------------------------------------------------------------------------------------

func _on_feed(sections: PackedStringArray) -> void:
	if _closing or _queued_refresh:
		return
	for s in sections:
		if s in ["shop", "scores", "rooms", "collectibles", "people", "viewer"]:
			_queued_refresh = true
			_refresh_later.call_deferred()
			return


func _refresh_later() -> void:
	_queued_refresh = false
	if not _closing:
		_refresh()
		_dress_stage()


func _shop() -> Dictionary:
	var s: Variant = Feed.snapshot.get("shop")
	return s if typeof(s) == TYPE_DICTIONARY else {}


func _catalog() -> Dictionary:
	var out := {}
	for it: Dictionary in _shop().get("catalog", []):
		out[String(it.get("id", ""))] = it
	return out


func _inv(id: String) -> Dictionary:
	var inv: Variant = _shop().get("inventory")
	var me: Variant = (inv as Dictionary).get(id) if typeof(inv) == TYPE_DICTIONARY else null
	return me if typeof(me) == TYPE_DICTIONARY else {}


func _owned(item_id: String) -> bool:
	return (_inv(OfficeActions.me()).get("owned", []) as Array).has(item_id)


func _worn_of(id: String) -> Dictionary:
	var w: Variant = _inv(id).get("worn")
	return (w as Dictionary).duplicate() if typeof(w) == TYPE_DICTIONARY else {}


func _shown() -> Array:
	return _inv(OfficeActions.me()).get("shown", [])


func _coins() -> int:
	return int(Feed.score(OfficeActions.me()).get("coins", 0))


func _level() -> int:
	var l: Variant = Feed.score(OfficeActions.me()).get("level")
	return int((l as Dictionary).get("n", 1)) if typeof(l) == TYPE_DICTIONARY else 1


func _feature(f: String) -> bool:
	return bool((Feed.office().get("features", {}) as Dictionary).get(f, true))


# --- the stage -------------------------------------------------------------------------------------------------------

## The office's characters may still be coming in (the shop opened at once): the stage starts when they are here.
func _wait_for_people() -> void:
	for i in 40:
		if hud != null and hud.office != null and not hud.office.characters.is_empty():
			break
		await get_tree().create_timer(0.25).timeout
		if not is_inside_tree():
			return
	_fill_people()
	_who = _want_who if _people_ids.has(_want_who) else OfficeActions.me()
	if not _people_ids.has(_who):
		_who = _people_ids[0] if not _people_ids.is_empty() else ""
	_show_stage_person()
	_build_list_keep_scroll()   # now with the stage person ("▶ Try" needs them)
	_build_dock()
	var picked: Dictionary = _catalog().get(_sel, {})
	if not picked.is_empty():
		_stage.try_item(picked)   # back from "▶ Try the hit": the smacker in hand again
	if OS.is_debug_build() and Bench.args.has("zoom-card"):   # pictures: the big card
		for c: Dictionary in _cards():
			if String(c.get("id", "")) == String(Bench.args["zoom-card"]):
				_zoom(c)
	if OS.is_debug_build() and Bench.args.has("try-emotes"):   # pictures: --try-emotes=dance,wave for a clip
		_act_out(String(Bench.args["try-emotes"]).split(",", false))


## Pictures: the stage person acts out these emotes in turn (one every 3.5 s) while the shop is open.
func _act_out(emotes: PackedStringArray) -> void:
	if emotes.is_empty():
		return
	var timer := Timer.new()
	timer.wait_time = 3.5
	add_child(timer)
	var next := [0]
	timer.timeout.connect(func() -> void:
		_stage.emote(emotes[next[0] % emotes.size()])
		next[0] += 1)
	timer.start()


## The "Trying on" list: everyone drawn in the office, with ★ on the viewer and the viewer's agents.
func _fill_people() -> void:
	_people.clear()
	_people_ids.clear()
	for p: Dictionary in Feed.shown_people():
		var id := String(p.get("id", ""))
		if hud == null or hud.office == null or not hud.office.characters.has(id):
			continue
		_people_ids.append(id)
		var yours := id == OfficeActions.me() or (not OfficeActions.me().is_empty() and String(p.get("owner", "")) == OfficeActions.me())
		_people.add_item(WorldWords.sentence("★ " + WorldWords.name_in(Words.full_name(id)) + (Hebrew.say("  (you)") if id == OfficeActions.me() else ""))
			if yours else Words.full_name(id))


func _show_stage_person() -> void:
	var i := _people_ids.find(_who)
	if i >= 0:
		_people.select(i)
	_owner_line()
	_stage.show_person(_who, hud.office if hud != null else null, _stage_worn(), _catalog())


func _dress_stage() -> void:
	_stage.dress(_stage_worn(), _catalog())


## What the stage person wears: their own things, with what is being tried on top.
func _stage_worn() -> Dictionary:
	var w := _worn_of(_who)
	for slot: String in _tried:
		w[slot] = _tried[slot]
	return w


# --- the locker ----------------------------------------------------------------------------------------------------

func _show_squishies(on: bool) -> void:
	if on:
		_split.hide()
		frame.add_theme_stylebox_override("panel", Ui.box(SquishyShelf.SHELL, 0 if Layout.phone else 32))
		if _shelf == null:
			_shelf = SquishyShelf.new()
			_shelf.closed.connect(close)
			_shelf.back.connect(func() -> void:
				_tab = "all"
				_refresh())
			frame.add_child(_shelf)
			if _sample >= 0:
				_shelf.try_sample(_sample)
				_sample = -1
		else:
			_shelf.sync()
	elif _shelf != null:
		_shelf.hide()
		_shelf.queue_free()
		_shelf = null
		_split.show()
		_apply_layout(false)


func _refresh() -> void:
	if _tab == "squishies" and Squishies.available():
		_show_squishies(true)
		return
	_show_squishies(false)
	var me := OfficeActions.me()
	var p := Feed.person(me)
	if me.is_empty():
		_title_lbl.text = "🛍️  Shop"
		_coins_lbl.text = "👀 Guest"
	else:
		_title_lbl.text = WorldWords.sentence(Hebrew.say("🛍️  %s's Locker · Lv %d") % [WorldWords.name_in(Ui.first_name(p)), _level()])
		_coins_lbl.text = Ui.coins(_coins())
	_owner_line()
	_fill_acting()
	if not _tab_list().any(func(t: Array) -> bool: return t[0] == _tab):
		_tab = "all"   # the tab went (an office that changed its tabs, or nothing left in it)
	_build_tabs()
	_build_list()
	_build_dock()


## The tabs, each [id, name, icon]: All first; then the office's own tabs in its order, with its names and icons,
## leaving out a tab with nothing in it ("office" holds the upgrades and rooms, "cards" the collectibles; "all" and
## "owned" are the app's own, named as the office names them); then Cards when the office has no tab for them, and
## Owned for a member.
func _tab_list() -> Array:
	var feed_tabs: Array = _shop().get("tabs", []) if typeof(_shop().get("tabs")) == TYPE_ARRAY else []
	var named := {}
	for t: Variant in feed_tabs:
		if t is Dictionary:
			named[String((t as Dictionary).get("id", ""))] = t
	var cat: Array = _shop().get("catalog", [])
	var has_cards := _feature("collectibles") and not _cards().is_empty()
	var out := [_tab_entry("all", named.get("all", {}), "All")]
	if Squishies.available():
		out.append(_tab_entry("squishies", {"icon": "🎁"}, "Squishies"))
	var tab_ids: Array = []
	if feed_tabs.is_empty():   # an office that sends no tabs: the tabs its items name
		for it: Dictionary in cat:
			var tb := String(it.get("tab", ""))
			if not tb.is_empty() and not tab_ids.has(tb):
				tab_ids.append(tb)
	else:
		tab_ids = named.keys()
	for id: String in tab_ids:
		if id.is_empty() or id in ["all", "owned"]:
			continue
		var keep := false
		match id:
			"office":
				# upgrades or focus rooms to show (a world that is not an office has no rooms: packs.md, "Themes")
				var rooms := _feature("focus_rooms") and not _rooms().is_empty()
				keep = rooms or not (_shop().get("upgrades", []) as Array).is_empty()
			"cards":
				keep = has_cards
			_:
				keep = cat.any(func(it: Dictionary) -> bool: return String(it.get("tab", "")) == id)
		if keep:
			out.append(_tab_entry(id, named.get(id, {}), id.capitalize()))
	if has_cards and not named.has("cards"):
		out.append(_tab_entry("cards", {}, "Cards"))
	if not OfficeActions.me().is_empty():
		out.append(_tab_entry("owned", named.get("owned", {}), "Owned"))
	return out


func _tab_entry(id: String, t: Dictionary, name: String) -> Array:
	var icon := String(t.get("icon", ""))
	return [id, String(t.get("name", name)), icon if not icon.is_empty() else String(TAB_ICONS.get(id, "•"))]


func _build_tabs() -> void:
	for c in _tabs.get_children():
		_tabs.remove_child(c)
		c.queue_free()
	for t: Array in _tab_list():
		var id := String(t[0])
		var b := Ui.button("%s %s" % [t[2], Hebrew.say(String(t[1]))], "TabTight")
		b.add_theme_font_size_override("font_size", 14)
		b.toggle_mode = true
		b.button_pressed = _tab == id
		b.pressed.connect(func() -> void:
			_tab = id
			_confirm = ""
			_refresh()
			_list_scroll.scroll_vertical = 0)
		_tabs.add_child(b)


func _build_list() -> void:
	for c in _list.get_children():
		_list.remove_child(c)
		c.queue_free()
	var cat: Array = _shop().get("catalog", [])
	_info.visible = true
	match _tab:
		"office":
			_info.text = WorldWords.of("Things the whole office shares. Everyone can give coins; giving never lowers your XP.")
			if _feature("focus_rooms") and not _rooms().is_empty():
				_list.add_child(_room_card())
			_donors_line()
			for u: Dictionary in _shop().get("upgrades", []):
				_list.add_child(_upgrade_card(u))
		"cards":
			_cards_list()
		"owned":
			var mine := cat.filter(func(it: Dictionary) -> bool: return _owned(String(it.get("id", ""))) or int(it.get("price", 0)) == 0)
			_info.text = "פריטים שלך · %d %s" % [mine.size(), _desk_words()] if Hebrew.enabled else \
				"%s yours. %s" % [Words.count(mine.size(), "thing is", "things are"), _desk_words()]
			_section("", mine)
		"all":
			_info.text = Hebrew.say("Pick anything to try it on. ") + _desk_words()
			for t: Array in _tab_list():
				if t[0] in ["all", "office", "cards", "owned", "squishies"]:
					continue
				_section("%s %s" % [t[2], Hebrew.say(String(t[1]))], cat.filter(func(it: Dictionary) -> bool: return String(it.get("tab", "")) == t[0]))
		_:
			_info.text = _desk_words() if _tab == "desk" else (_shelf_words() if _tab == "trophies" else "")
			_info.visible = not _info.text.is_empty()
			_section("", cat.filter(func(it: Dictionary) -> bool: return String(it.get("tab", "")) == _tab))


func _section(title: String, items: Array) -> void:
	if items.is_empty():
		return
	if not title.is_empty():
		_list.add_child(Sheet.caption(title))
	var grid := CardGrid.new(_card_w())
	items.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a.get("price", 0)) < int(b.get("price", 0)))
	for it: Dictionary in items:
		grid.add_child(_item_card(it))
	_list.add_child(grid)


## "On your desk 2 of 3 · by the desk 0 of 2".
func _desk_words() -> String:
	if OfficeActions.me().is_empty() or WorldWords.is_club():   # a club has no desks
		return ""
	var d: Variant = _shop().get("desk")
	if typeof(d) != TYPE_DICTIONARY:
		return ""
	var cat := _catalog()
	var on_desk := 0
	var on_floor := 0
	for id: String in _shown():
		var sl := String((cat.get(id, {}) as Dictionary).get("slot", ""))
		on_desk += 1 if sl == "desk" else 0
		on_floor += 1 if sl == "floor" else 0
	return "On your desk %d of %d · by your desk %d of %d." % [on_desk, _desk_spots(), on_floor, int((d as Dictionary).get("floor_spots", 2))]


## "On the trophy shelf 1 of 3." (a sport world's trophies: place shelf).
func _shelf_words() -> String:
	if OfficeActions.me().is_empty():
		return ""
	var d: Variant = _shop().get("desk")
	var cat := _catalog()
	var on := 0
	for id: String in _shown():
		on += 1 if String((cat.get(id, {}) as Dictionary).get("slot", "")) == "shelf" else 0
	return Hebrew.say("On the trophy shelf %d of %d.") % [on, int((d as Dictionary).get("shelf_spots", 3)) if d is Dictionary else 3]


func _desk_spots() -> int:
	var d: Dictionary = _shop().get("desk", {}) if typeof(_shop().get("desk")) == TYPE_DICTIONARY else {}
	for b in d.get("big_desks", []):
		if _owned(String(b)):
			return int(d.get("big_spots", 5))
	return int(d.get("spots", 3))


func _item_card(it: Dictionary) -> Control:
	var id := String(it.get("id", ""))
	var slot := String(it.get("slot", ""))
	var rarity := String(it.get("rarity", "common"))
	var rc := ItemArt.rarity_colour(rarity)
	var selected := _sel == id
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(_card_w(), CARD_H)
	card.add_theme_stylebox_override("panel", Ui.box(Color(0.075, 0.105, 0.21, 0.95) if not selected else Color(0.1, 0.17, 0.3, 1.0),
		16, Ui.MINT if selected else Color(rc, 0.45), 2 if selected else 1, Vector4(8, 6, 8, 8)))
	var v := Ui.vbox(4)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var bar := ColorRect.new()
	bar.color = rc
	bar.custom_minimum_size = Vector2(0, 4)
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(bar)
	v.add_child(_art(String(it.get("item", "")), ItemArt.emoji(it), 96))
	var n := Ui.label(String(it.get("name", id)), "Heading", true)
	n.add_theme_font_size_override("font_size", 13)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	n.custom_minimum_size = Vector2(_card_w() - 16, 0)
	n.max_lines_visible = 2
	v.add_child(n)
	var kind := Ui.label(kind_line(it), "Small")
	kind.add_theme_font_size_override("font_size", 12)
	kind.add_theme_color_override("font_color", Color(rc, 0.9))
	kind.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	kind.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS   # long words make no card wider than the others
	v.add_child(kind)
	var foot := Ui.hbox(6)
	foot.alignment = BoxContainer.ALIGNMENT_CENTER
	foot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	foot.add_child(_badge(it))
	if slot == "smack" and _can_try_hit():
		var tr := Ui.button("▶ Try", "Chip", func() -> void: _try_hit(it))
		tr.name = "TryHit"
		tr.add_theme_font_size_override("font_size", 12)
		tr.tooltip_text = WorldWords.sentence("Watch %s whack someone with it. Just a demo: no coins." % WorldWords.name_in(Words.name_of(_who)))
		foot.add_child(tr)
	v.add_child(foot)
	card.add_child(v)
	if it.get("locked", false) and not _owned(id):
		v.modulate = Color(1, 1, 1, 0.55)
	on_tap(card, _pick.bind(it))
	card.tooltip_text = String(ItemArt.SLOT_WORDS.get(ItemArt.kind(it), ""))
	return card


## The card's small line (the web's): "Rare · smacker 💥💥💥" (one 💥 for each point of the smacker's weight), or the
## rarity and what kind of thing it is ("Common · racket").
static func kind_line(it: Dictionary) -> String:
	var kind := ItemArt.kind(it)
	var rarity := String(it.get("rarity", "common")).capitalize()
	if kind == "smack":
		var st: Variant = ItemArt.pack_item(String(it.get("item", ""))).get("stats")
		var heavy := clampi(int((st as Dictionary).get("weight", 1)) if st is Dictionary else 1, 1, 5)
		return "%s · smacker %s" % [rarity, "💥".repeat(heavy)]
	return _dotted(rarity, String(KIND_WORDS.get(kind, kind.replace("_", " "))))


## "Common · racket"; the first words alone when there are no others.
static func _dotted(first: String, more: String) -> String:
	return "%s · %s" % [Hebrew.say(first), Hebrew.say(more)] if not more.is_empty() else Hebrew.say(first)


## The item's picture: its pack icon, else a big emoji.
func _art(ref: String, emoji: String, px: float) -> Control:
	var tex := ItemArt.icon(ref)
	if tex != null:
		var r := TextureRect.new()
		r.texture = tex
		r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		r.custom_minimum_size = Vector2(px, px)
		r.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		return r
	var l := Ui.label(emoji, "")
	l.add_theme_font_size_override("font_size", int(px * 0.56))
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.custom_minimum_size = Vector2(px, px)
	l.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _badge(it: Dictionary) -> Control:
	var id := String(it.get("id", ""))
	var slot := String(it.get("slot", ""))
	var text := ""
	var variation := "Small"
	var colour := Ui.MUTED
	var worn := _worn_of(OfficeActions.me())
	if not OfficeActions.me().is_empty() and worn.get(slot, "") == id:
		text = "WEARING" if slot in ItemArt.WORN else "IN USE"
		colour = Ui.MINT
	elif _shown().has(id):
		text = "ON THE SHELF" if slot == "shelf" else WorldWords.of("ON YOUR DESK")
		colour = Ui.MINT
	elif _owned(id):
		text = "OWNED"
	elif int(it.get("price", 0)) == 0:
		text = "FREE"
		colour = Ui.MINT
	elif it.get("locked", false):
		text = Hebrew.say("🔒 Lv %d") % int(it.get("level_min", 1)) if String(it.get("lock_reason", "")).begins_with("Level") else "🔒"
		colour = Ui.DIM
	else:
		text = "%s %s" % [Ui.coin_symbol(), Ui.number(int(it.get("price", 0)))]
		variation = "Coins"
		colour = Ui.GOLD if int(it.get("price", 0)) <= _coins() else Color(Ui.GOLD, 0.55)
	var l := Ui.label(text, variation)
	l.add_theme_font_size_override("font_size", 12)
	l.add_theme_color_override("font_color", colour)
	var p := Ui.panel("Pill", l)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p


func _pick(it: Dictionary) -> void:
	_sel = String(it.get("id", ""))
	_confirm = ""
	var slot := String(it.get("slot", ""))
	if slot in ItemArt.WORN:
		_tried[slot] = _sel
		_dress_stage()
	_stage.try_item(it)
	if _who == OfficeActions.me():
		_tell(true, _sel)
	Sfx.play("open", 1.25, -8.0)
	_build_list_keep_scroll()
	_build_dock()


func _build_list_keep_scroll() -> void:
	var y := _list_scroll.scroll_vertical
	_build_list()
	await get_tree().process_frame
	if is_instance_valid(_list_scroll):
		_list_scroll.scroll_vertical = y


# --- the dock --------------------------------------------------------------------------------------------------------

func _build_dock() -> void:
	for c in _dock.get_children():
		_dock.remove_child(c)
		c.queue_free()
	var h := Ui.hbox(14)
	_dock.add_child(h)
	_fill_dock(h)
	if Layout.phone:
		_stack_dock(h)


## The phone layout's dock: the chosen thing's picture and words on one line, its buttons across the dock under them.
func _stack_dock(h: HBoxContainer) -> void:
	if h.get_child_count() < 3:
		return   # only the hint
	var buttons := h.get_child(h.get_child_count() - 1) as VBoxContainer
	if buttons == null:
		return
	h.remove_child(buttons)
	var row := Ui.hbox(8)
	for b: Node in buttons.get_children():
		buttons.remove_child(b)
		(b as Control).custom_minimum_size = Vector2(0, 46)
		(b as Control).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(b)
	buttons.queue_free()
	(h.get_child(0) as Control).custom_minimum_size = Vector2(56, 56)
	_dock.remove_child(h)
	var v := Ui.vbox(8)
	v.add_child(h)
	v.add_child(row)
	_dock.add_child(v)


func _fill_dock(h: HBoxContainer) -> void:
	if _sel.begins_with("upgrade:"):
		_upgrade_dock(h, _sel.trim_prefix("upgrade:"))
		return
	var it: Dictionary = _catalog().get(_sel, {})
	if it.is_empty():
		var hint := Ui.label("Pick something to try it on. It is free to try; buying takes coins.", "Muted", true)
		hint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		hint.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		h.add_child(hint)
		return
	var id := String(it.get("id", ""))
	var slot := String(it.get("slot", ""))
	h.add_child(_art(String(it.get("item", "")), ItemArt.emoji(it), 80))
	var v := Ui.vbox(3)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	var name_l := Ui.label(String(it.get("name", id)), "Title")
	name_l.add_theme_font_size_override("font_size", 19)
	v.add_child(name_l)
	var rarity := String(it.get("rarity", "common"))
	var sub := Ui.label(_dotted(rarity.capitalize(), String(ItemArt.SLOT_WORDS.get(ItemArt.kind(it), ""))), "Small")
	sub.add_theme_color_override("font_color", ItemArt.rarity_colour(rarity))
	v.add_child(sub)
	var desc := description(it)
	if not desc.is_empty():
		var dl := Ui.label(desc, "", true)
		dl.name = "Description"
		dl.add_theme_font_size_override("font_size", 13)
		v.add_child(dl)
	var status := _status_line(it)
	if not status.is_empty():
		v.add_child(Ui.label(status, "Muted", true))
	h.add_child(v)
	var buttons := Ui.vbox(6)
	buttons.alignment = BoxContainer.ALIGNMENT_CENTER
	if slot == "smack" and _can_try_hit():
		var t := Ui.button("▶  Try the hit", "Ghost", func() -> void: _try_hit(it))
		t.tooltip_text = WorldWords.sentence("Watch %s whack someone with it. Just a demo: no coins." % WorldWords.name_in(Words.name_of(_who)))
		t.custom_minimum_size = Vector2(230, 40)
		buttons.add_child(t)
	for b: Button in _actions(it):
		b.custom_minimum_size = Vector2(230, 44)
		buttons.add_child(b)
	h.add_child(buttons)


func _status_line(it: Dictionary) -> String:
	var id := String(it.get("id", ""))
	if OfficeActions.me().is_empty():
		return WorldWords.of("Sign in as a member of this office to buy.")
	if _owned(id):
		return "Yours."
	if int(it.get("price", 0)) == 0:
		return "Free for everyone."
	if it.get("locked", false):
		return String(it.get("lock_reason", "Locked."))
	var short := int(it.get("price", 0)) - _coins()
	return Hebrew.say("You have %s.") % Ui.coins(_coins()) if short <= 0 else Hebrew.say("You need %s more.") % Ui.coins(short)


## Whether the viewer can buy something now: a thing for sale that is not theirs yet, not locked, and within their coins
## (one whose button says Buy: _actions).
static func can_buy() -> bool:
	var me := OfficeActions.me()
	var shop: Variant = Feed.snapshot.get("shop")
	if me.is_empty() or not OfficeActions.can("buy") or not shop is Dictionary:
		return false
	var inv: Variant = (shop as Dictionary).get("inventory")
	var mine: Variant = (inv as Dictionary).get(me) if inv is Dictionary else null
	var owned: Array = (mine as Dictionary).get("owned", []) if mine is Dictionary else []
	var coins := int(Feed.score(me).get("coins", 0))
	if Squishies.available():
		var state := Squishies.shelf()
		if not state.sealed and state.owned.size() < Squishies.COUNT and int(state.price) <= coins:
			return true
	for it: Dictionary in (shop as Dictionary).get("catalog", []):
		var price := int(it.get("price", 0))
		if price > 0 and price <= coins and not it.get("locked", false) and not owned.has(String(it.get("id", ""))):
			return true
	return false


## The dock's buttons for an item, in the state it is in for the viewer.
func _actions(it: Dictionary) -> Array[Button]:
	var out: Array[Button] = []
	var id := String(it.get("id", ""))
	var slot := String(it.get("slot", ""))
	var price := int(it.get("price", 0))
	var me := OfficeActions.me()
	if _sending:
		var b := Ui.button("In the bag…", "Mint")
		b.disabled = true
		out.append(b)
		return out
	if me.is_empty() or not OfficeActions.can("buy"):
		var b := Ui.button(WorldWords.of("🤖 Agents watch · only people buy") if String(Feed.person(me).get("kind", "")) == "agent"
			else "Only members can buy", "Ghost")
		b.disabled = true
		out.append(b)
		return out
	var mine := _owned(id) or price == 0
	if not mine:
		if it.get("locked", false):
			var lv := int(it.get("level_min", 1))
			var why := String(it.get("lock_reason", ""))
			var b := Ui.button(Hebrew.say("Unlocks at level %d") % lv if lv > _level() else (
				WorldWords.sentence(Hebrew.say("🔒 Only %s can buy") % why.trim_prefix("Only for ")) if why.begins_with("Only for ") else "🔒 Locked"), "Ghost")
			b.disabled = true
			out.append(b)
		elif price > _coins():
			var b := Ui.button(Hebrew.say("Need %s more") % Ui.coins(price - _coins()), "Ghost")
			b.disabled = true
			out.append(b)
		else:
			var verb := "Buy & wear" if slot in ItemArt.WORN or slot == "pet" else ("Buy & place" if slot in ["desk", "floor", "shelf"] else ("Buy & use" if slot == "celebration" else "Buy"))
			out.append(Ui.button("%s · %s" % [Hebrew.say(verb), Ui.coins(price)], "Mint", func() -> void: _buy(it)))
		return out
	if slot in ["desk", "floor", "shelf"]:
		if _shown().has(id):
			out.append(Ui.button("Put it away", "Ghost", func() -> void: _act("hide", {"item": id}, "Put away.")))
		elif slot == "shelf":
			out.append(Ui.button("Put it on the trophy shelf", "Mint",
				func() -> void: _act("show", {"item": id}, "On the trophy shelf now.")))
		else:
			out.append(Ui.button("Put it on your desk" if slot == "desk" else "Put it by your desk", "Mint",
				func() -> void: _act("show", {"item": id}, "On your desk now.")))
	elif slot == "gear":
		var b := Ui.button("Always at your desk", "Ghost")
		b.disabled = true
		out.append(b)
	elif slot == "smoke":   # the web's: always in the pack, for smoke breaks on the terrace
		var b := Ui.button("✓ In your pack · for smoke breaks", "Ghost")
		b.disabled = true
		out.append(b)
	elif not slot.is_empty():
		if _worn_of(me).get(slot, "") == id:
			var off := slot == "celebration"
			out.append(Ui.button("Stop using it" if off else "Take it off", "Ghost", func() -> void:
				_tried.erase(slot)
				_act("unwear", {"slot": slot}, "Not in use now." if off else "Taken off.")))
		else:
			out.append(Ui.button("Wear it" if slot in ItemArt.WORN or slot == "pet" else "Use it", "Mint", func() -> void:
				_tried.erase(slot)
				_act("wear", {"item": id, "slot": slot}, "")))
	return out


## What the item is, in its pack's words (the catalogue may say it too); in a club, in the club's (WorldWords).
static func description(it: Dictionary) -> String:
	var d := String(it.get("description", ""))
	if d.is_empty():
		d = String(ItemArt.pack_item(String(it.get("item", ""))).get("description", ""))
	return WorldWords.of(d)


func _can_try_hit() -> bool:
	return hud != null and is_instance_valid(hud.office) and hud.office.director != null and not _who.is_empty()


## Who buys here (the web's owner bar): the viewer buys for themselves, and trying on works on anyone.
func _owner_line() -> void:
	if _owner_lbl == null:
		return
	var me := OfficeActions.me()
	var colour := Ui.MUTED
	if me.is_empty():
		_owner_lbl.text = "👀 Guest · try anything on anyone; members buy"
	elif String(Feed.person(me).get("kind", "")) == "agent":
		_owner_lbl.text = WorldWords.of("🤖 Agents watch the office · only people buy")
	elif _who == me or _who.is_empty():
		_owner_lbl.text = "✓ You · buy and wear"
		colour = Ui.MINT
	else:
		_owner_lbl.text = WorldWords.sentence(Hebrew.say("👀 Trying on %s · what you buy is yours") % WorldWords.name_in(Words.name_of(_who)))
	_owner_lbl.add_theme_color_override("font_color", colour)
	# a phone: at most as wide as the stage under it, a long name ends in "…" (the row over it ends at the screen's edge)
	var wide := _owner_lbl.get_theme_font("font").get_string_size(_owner_lbl.text, HORIZONTAL_ALIGNMENT_LEFT, -1,
		_owner_lbl.get_theme_font_size("font_size")).x
	_owner_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS if Layout.phone else TextServer.OVERRUN_NO_TRIMMING
	_owner_lbl.custom_minimum_size.x = minf(ceilf(wide), _stage_w() - 24.0) if Layout.phone else 0.0


## How wide the stage is on the phone layout (points).
func _stage_w() -> float:
	var ins := Layout.insets
	var w := get_viewport_rect().size.x - 20.0 - ins.x - ins.z
	return (w - 10.0) * 0.4 if Layout.landscape else w


## The demo office (no sign-in): "Acting as" anyone in it, as the web's standalone shop.
func _fill_acting() -> void:
	if _acting == null:
		return
	_acting.visible = OfficeActions.local and not Squishies.save_to_garden.is_valid()
	if not _acting.visible:
		return
	_acting.clear()
	if OfficeActions.me().is_empty():   # a guest: nobody yet
		_acting.add_item("👀 Just looking")
		_acting.set_item_metadata(0, "")
		_acting.select(0)
	for p: Dictionary in Feed.shown_people():
		if String(p.get("kind", "human")) == "agent":
			continue
		var id := String(p.get("id", ""))
		_acting.add_item(WorldWords.sentence(Hebrew.say("Acting as %s") % WorldWords.name_in(Words.full_name(id))))
		_acting.set_item_metadata(_acting.item_count - 1, id)
		if id == OfficeActions.me():
			_acting.select(_acting.item_count - 1)


func _act_as(id: String) -> void:
	if not OfficeActions.local or Squishies.save_to_garden.is_valid() or id.is_empty() or id == OfficeActions.me():
		return
	var v := OfficeActions.viewer().duplicate(true)
	v["person"] = id
	if not v.has("can"):   # a guest becomes a member of the demo office
		v["roles"] = ["member"]
		v["can"] = DEMO_CAN.duplicate()
	_shopping(false)
	var updates := {"viewer": v}
	if WorldWords.is_school() and _shop().has("squishies"):
		updates["shop"] = _shop().duplicate(true)
		Squishies.restore(updates.shop, id)
	Feed.apply_update({"replace": updates})
	_want_who = id
	_who = id
	_tried.clear()
	_shopping(true)
	_fill_people()
	_show_stage_person()


## The dock for an office upgrade (the web's): its picture, how far it is, and "🏢 Donate 25" (less when less is
## left), or "✓ Active in the office" once it is done.
func _upgrade_dock(h: HBoxContainer, id: String) -> void:
	var u: Dictionary = {}
	for x: Variant in _shop().get("upgrades", []):
		if x is Dictionary and String((x as Dictionary).get("id", "")) == id:
			u = x
	if u.is_empty():
		return
	var goal := maxi(1, int(u.get("goal", 1)))
	var funded := int(u.get("funded", 0))
	var done: bool = u.get("done", false) or funded >= goal
	h.add_child(_art(String(u.get("item", "")), "🏢", 80))
	var v := Ui.vbox(3)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	var name_l := Ui.label(String(u.get("name", id)), "Title")
	name_l.add_theme_font_size_override("font_size", 19)
	v.add_child(name_l)
	v.add_child(Ui.label(WorldWords.of("Office upgrade · %s of %s", [Ui.number(funded), Ui.coins(goal)]), "Small"))
	var desc := String(ItemArt.pack_item(String(u.get("item", ""))).get("description", ""))
	v.add_child(Ui.label(desc if not desc.is_empty() else "Everyone can give coins; giving never lowers your XP.",
		"Muted", true))
	h.add_child(v)
	var amt := mini(25, goal - funded)
	var b: Button
	if done:
		b = Ui.button(WorldWords.of("✓ Active in the office"), "Ghost")
		b.disabled = true
	elif OfficeActions.me().is_empty() or not OfficeActions.can("donate"):
		b = Ui.button("Only members can give", "Ghost")
		b.disabled = true
	else:
		b = Ui.button("🏢 Donate %d %s" % [amt, Ui.coin_symbol()], "Mint", func() -> void:
			_act("donate", {"upgrade": id, "coins": amt}, WorldWords.sentence("💛 Thank you! %d coins to %s." % [amt, WorldWords.name_in(String(u.get("name", id)))])))
		b.disabled = _sending or amt > _coins()
	b.name = "DonateMain"
	b.custom_minimum_size = Vector2(230, 44)
	var buttons := Ui.vbox(6)
	buttons.alignment = BoxContainer.ALIGNMENT_CENTER
	buttons.add_child(b)
	h.add_child(buttons)


## "▶ Try the hit": the shop steps aside, the stage person whacks someone near them with this smacker (nothing is
## bought, no coins move), and the shop comes back on the same item.
func _try_hit(it: Dictionary) -> void:
	var o := hud.office
	o.director.smack.try_hit(_who, String(it.get("id", "")), hud.reopen_shop.bind(_who, _tab, String(it.get("id", ""))))
	close()


func _buy(it: Dictionary) -> void:
	var id := String(it.get("id", ""))
	var slot := String(it.get("slot", ""))
	_sending = true
	_build_dock()
	var res: Dictionary = await OfficeActions.send("buy", {"item": id})
	if res.get("ok", false) and slot in ["desk", "floor", "shelf"]:
		var placed: Dictionary = await OfficeActions.send("show", {"item": id})
		if not placed.get("ok", false) and is_inside_tree():
			hud.toast(WorldWords.sentence(String(placed.get("message", "")) + " It is in your locker."), "info")
	_sending = false
	if not is_inside_tree():
		return
	if res.get("ok", false):
		_tried.erase(slot)
		_stage.celebrate()
		Sfx.play("coin")
	hud.answer(res, WorldWords.sentence(Hebrew.say("🎉 %s is yours!") % WorldWords.name_in(Hebrew.say(String(it.get("name", id))))))
	_refresh()
	_dress_stage()


func _act(type: String, fields: Dictionary, ok_text: String) -> void:
	_sending = true
	_build_dock()
	var res: Dictionary = await OfficeActions.send(type, fields)
	_sending = false
	if not is_inside_tree():
		return
	hud.answer(res, ok_text)
	_refresh()
	_dress_stage()


# --- office: focus rooms and upgrades ------------------------------------------------------------------------------

func _rooms() -> Array:
	var r: Variant = Feed.snapshot.get("rooms")
	return r if typeof(r) == TYPE_ARRAY else []


func _room_free(r: Dictionary) -> bool:
	var holder := String(r.get("holder", ""))
	if holder.is_empty():
		return true
	if r.get("permanent", false):
		return false
	var until := Feed.parse_time(String(r.get("until", "")))
	return until > 0.0 and until < Feed.now()


func _room_card() -> Control:
	var rooms := _rooms()
	var me := OfficeActions.me()
	var free := rooms.filter(func(r: Dictionary) -> bool: return _room_free(r)).size()
	var price := int((rooms[0] as Dictionary).get("price_per_day", 40))
	var lv := int((rooms[0] as Dictionary).get("level_min", 1))
	var v := Ui.vbox(8)
	var t := Ui.label("🔒  Private focus room · Lv %d+ · %s a day · %d of %d free" % [lv, Ui.coins(price), free, rooms.size()], "Heading", true)
	v.add_child(t)
	v.add_child(Ui.label("A quiet room for heads-down work. Your character works there while the room is yours.", "Muted", true))
	var chips := HFlowContainer.new()
	chips.add_theme_constant_override("h_separation", 6)
	var mine: Dictionary = {}
	for r: Dictionary in rooms:
		var holder := String(r.get("holder", ""))
		if holder.is_empty() or _room_free(r):
			continue
		if holder == me:
			mine = r
		var when := "for good" if r.get("permanent", false) else "until " + Words.day_time(String(r.get("until", "")))
		chips.add_child(Ui.panel("Pill", Ui.label(WorldWords.sentence("%s · %s" % [WorldWords.name_in(Words.name_of(holder)), when]), "Small")))
	if chips.get_child_count() > 0:
		v.add_child(chips)
	var row := Ui.hbox(8)
	var days_max := int(_shop().get("room_days_max", 3))
	if me.is_empty() or not OfficeActions.can("rent_room"):
		row.add_child(Ui.label("Members can book a room.", "Small"))
	elif not mine.is_empty() and mine.get("permanent", false):
		row.add_child(Ui.label("%s This room is yours for good." % Words.cards_icon(), "MintLabel"))
	elif lv > _level():
		row.add_child(Ui.label("Focus rooms open at level %d. You are level %d." % [lv, _level()], "Small"))
	elif mine.is_empty() and free == 0:
		row.add_child(Ui.label("Every room is taken. Try again later.", "Small"))
	else:
		for d in range(1, mini(days_max, 3) + 1):
			var label := ("Extend +%d day%s" if not mine.is_empty() else "Book %d day%s") % [d, "" if d == 1 else "s"]
			var b := Ui.button("%s · %s" % [label, Ui.coins(price * d)], "Mint" if d == 1 else "Ghost", func() -> void:
				_act("rent_room", {"room": String(mine.get("id", "any")) if not mine.is_empty() else "any", "days": d}, "🔒 The room is yours. Heads down!"))
			b.disabled = _sending or price * d > _coins()
			row.add_child(b)
	v.add_child(row)
	return Ui.panel("Card", v)


func _donors_line() -> void:
	var total := {}
	for u: Dictionary in _shop().get("upgrades", []):
		var dn: Variant = u.get("donors")
		if typeof(dn) != TYPE_DICTIONARY:
			continue
		for p: String in dn:
			total[p] = int(total.get(p, 0)) + int((dn as Dictionary)[p])
	if total.is_empty():
		return
	var ids := total.keys()
	ids.sort_custom(func(a: String, b: String) -> bool: return int(total[a]) > int(total[b]))
	var parts := PackedStringArray()
	for p: String in ids.slice(0, 5):
		parts.append("%s %s" % [WorldWords.name_in(Words.name_of(p)), Ui.number(int(total[p]))])
	_list.add_child(Ui.label(WorldWords.sentence("💛  Top givers: " + " · ".join(parts)), "Small", true))


func _upgrade_card(u: Dictionary) -> Control:
	var id := String(u.get("id", ""))
	var goal := maxi(1, int(u.get("goal", 1)))
	var funded := int(u.get("funded", 0))
	var done: bool = u.get("done", false) or funded >= goal
	var h := Ui.hbox(14)
	h.add_child(_art(String(u.get("item", "")), "🏢", 72))
	var v := Ui.vbox(5)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var top := Ui.hbox(8)
	var n := Ui.label(String(u.get("name", id)), "Heading")
	n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(n)
	top.add_child(Ui.label(WorldWords.of("✅ In the office") if done else "%s of %s" % [Ui.number(funded), Ui.coins(goal)], "MintLabel" if done else "Coins"))
	v.add_child(top)
	v.add_child(Ui.xp_bar(float(funded) / goal, 10.0))
	var dn: Variant = u.get("donors")
	if typeof(dn) == TYPE_DICTIONARY and not (dn as Dictionary).is_empty():
		var ids := (dn as Dictionary).keys()
		ids.sort_custom(func(a: String, b: String) -> bool: return int(dn[a]) > int(dn[b]))
		var parts := PackedStringArray()
		for p: String in ids.slice(0, 4):
			parts.append("%s %d" % [WorldWords.name_in(Words.name_of(p)), int(dn[p])])
		v.add_child(Ui.label(WorldWords.sentence("Given by " + ", ".join(parts)), "Small", true))
	if not done and not OfficeActions.me().is_empty() and OfficeActions.can("donate"):
		var row := Ui.hbox(6)
		var left := goal - funded
		for a: int in DONATE:
			if a >= left:
				continue
			var b := Ui.button("+%d" % a, "Chip", func() -> void: _act("donate", {"upgrade": id, "coins": a}, WorldWords.sentence("💛 Thank you! %d coins to %s." % [a, WorldWords.name_in(String(u.get("name", id)))])))
			b.disabled = _sending or a > _coins()
			row.add_child(b)
		var fin := Ui.button("Finish it · %s" % Ui.coins(left), "Mint", func() -> void:
			_act("donate", {"upgrade": id, "coins": left}, WorldWords.of("🎉 %s is in the office!", [WorldWords.name_in(String(u.get("name", id)))])))
		fin.disabled = _sending or left > _coins()
		row.add_child(fin)
		v.add_child(row)
	h.add_child(v)
	var p := Ui.panel("Card", h)
	if _sel == "upgrade:" + id:
		p.add_theme_stylebox_override("panel", Ui.box(Color(0.1, 0.17, 0.3, 1.0), 16, Ui.MINT, 2, Vector4(14, 12, 14, 12)))
	on_tap(p, func() -> void:
		_sel = "upgrade:" + id
		_stage.try_item({"slot": "office", "item": String(u.get("item", ""))})
		_build_list_keep_scroll()
		_build_dock())
	return p


# --- collectible cards ---------------------------------------------------------------------------------------------

func _cards() -> Array:
	var c: Variant = Feed.snapshot.get("collectibles")
	if typeof(c) != TYPE_DICTIONARY:
		return []
	var cards: Variant = (c as Dictionary).get("cards")
	return cards if typeof(cards) == TYPE_ARRAY else []


func _cards_list() -> void:
	var cards := _cards()
	var me := OfficeActions.me()
	var mine := cards.filter(func(c: Dictionary) -> bool: return String(c.get("owner", "")) == me and not me.is_empty()).size()
	var need := int(((Feed.snapshot.get("collectibles", {}) as Dictionary).get("rules", {}) as Dictionary).get("room_for_cards", 0)) \
		if typeof(Feed.snapshot.get("collectibles")) == TYPE_DICTIONARY else 0
	var info := "One of one: each card has one owner, ever."
	if need > 0:
		info += " Collect %d %s and a focus room is yours for good (you have %d)." % [need, WorldWords.name_in(Words.cards_name()), mine]
	_info.text = WorldWords.sentence(info)
	var seasons := {}
	for c: Dictionary in cards:
		var s := int(c.get("season", 1))
		if not seasons.has(s):
			seasons[s] = []
		(seasons[s] as Array).append(c)
	var keys := seasons.keys()
	keys.sort()
	for s: int in keys:
		var list: Array = seasons[s]
		var owned := list.filter(func(c: Dictionary) -> bool: return not String(c.get("owner", "")).is_empty()).size()
		var locked := list.any(func(c: Dictionary) -> bool: return c.get("locked", false))
		var head_l := "Season %d · %d of %d collected" % [s, owned, list.size()]
		if locked:
			head_l += " · 🔒 opens when every card of season %d has an owner" % (s - 1)
		var says := Sheet.caption(head_l)
		says.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART   # in one line it is wider than a phone, and made the shop so
		_list.add_child(says)
		var grid := CardGrid.new(_card_w())
		for c: Dictionary in list:
			grid.add_child(_collectible(c))
		_list.add_child(grid)


func _collectible(c: Dictionary) -> Control:
	var id := String(c.get("id", ""))
	var owner := String(c.get("owner", ""))
	var locked: bool = c.get("locked", false)
	var me := OfficeActions.me()
	var box := PanelContainer.new()
	box.custom_minimum_size = Vector2(150, 262)
	var sel := _sel == "card:" + id
	box.add_theme_stylebox_override("panel", Ui.box(Color(0.075, 0.105, 0.21, 0.95), 14, Ui.MINT if sel else Color(Ui.GOLD, 0.35), 2 if sel else 1, Vector4(7, 7, 7, 8)))
	var v := Ui.vbox(5)
	var face := _face(c, Vector2(136, 176))
	face.tooltip_text = "See the card"
	on_tap(face, _zoom.bind(c))
	v.add_child(face)
	var n := Ui.label(String(c.get("name", id)), "Heading", true)
	n.add_theme_font_size_override("font_size", 13)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(n)
	var line := ""
	if not owner.is_empty():
		line = WorldWords.sentence("Collected by " + ("you" if owner == me else WorldWords.name_in(Words.name_of(owner))))
	elif locked:
		line = "🔒 Season %d" % int(c.get("season", 1))
	else:
		line = "%s %s · 1 OF 1" % [Ui.coin_symbol(), Ui.number(int(c.get("price", 0)))]
	var l := Ui.label(line, "Coins" if owner.is_empty() and not locked else "Small")
	l.add_theme_font_size_override("font_size", 12)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(l)
	if owner.is_empty() and not locked and not me.is_empty() and OfficeActions.can("buy_collectible"):
		var price := int(c.get("price", 0))
		var ask := _confirm == id
		var b := Ui.button("Tap again" if ask else "Collect", "Mint" if ask else "Ghost", func() -> void:
			if _confirm != id:
				_confirm = id
				_sel = "card:" + id
				_build_list_keep_scroll()
				return
			_confirm = ""
			_collect(c))
		b.disabled = _sending or price > _coins()
		if price > _coins():
			b.text = Hebrew.say("Need %s more") % Ui.number(price - _coins())
			b.add_theme_font_size_override("font_size", 13)   # as wide as the card's face: three to a row on a phone held sideways
		v.add_child(b)
	box.add_child(v)
	if locked and owner.is_empty():
		v.modulate = Color(1, 1, 1, 0.45)
	return box


## A card's face: its pack picture, else a plain face in the season's colours.
func _face(c: Dictionary, px: Vector2) -> Control:
	var face := ItemArt.card_face(String(c.get("item", "")))
	if face != null:
		var r := TextureRect.new()
		r.texture = face
		r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		r.custom_minimum_size = px
		return r
	var art := CardFace.new()
	art.title = String(c.get("name", c.get("id", "")))
	art.number = String(c.get("number", ""))
	art.season = int(c.get("season", 1))
	art.custom_minimum_size = px
	return art


## The big card (the web's 🔍): the face as large as the window allows, its name and number; a tap anywhere (or
## Esc) closes it.
func _zoom(c: Dictionary) -> void:
	if has_node("CardZoom"):
		get_node("CardZoom").queue_free()
	var o := Control.new()
	o.name = "CardZoom"
	o.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	o.mouse_filter = Control.MOUSE_FILTER_STOP
	var dim := ColorRect.new()
	dim.color = Color(0.01, 0.02, 0.05, 0.85)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	o.add_child(dim)
	var v := Ui.vbox(10)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var h := clampf(get_viewport_rect().size.y * 0.7, 260.0, 640.0)
	var pic := ItemArt.card_face(String(c.get("item", "")))
	var aspect := float(pic.get_width()) / float(pic.get_height()) if pic != null and pic.get_height() > 0 else 136.0 / 176.0
	var face := _face(c, Vector2(h * aspect, h))
	face.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	face.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(face)
	var n := Ui.label(WorldWords.sentence(WorldWords.name_in(String(c.get("name", c.get("id", "")))) + "  ·  " + String(c.get("number", ""))) if c.has("number") else String(c.get("name", c.get("id", ""))), "Title")
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(n)
	var t := Ui.label("Tap anywhere to close", "Small")
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t)
	o.add_child(v)
	o.gui_input.connect(func(e: InputEvent) -> void:
		if press_closes(e):
			o.queue_free())
	add_child(o)


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and (event as InputEventKey).pressed and (event as InputEventKey).keycode == KEY_ESCAPE \
			and has_node("CardZoom"):
		get_node("CardZoom").queue_free()
		get_viewport().set_input_as_handled()


func _collect(c: Dictionary) -> void:
	_sending = true
	_build_list_keep_scroll()
	var res: Dictionary = await OfficeActions.send("buy_collectible", {"card": String(c.get("id", ""))})
	_sending = false
	if not is_inside_tree():
		return
	if res.get("ok", false):
		_stage.celebrate()
	elif String(res.get("error", "")) == "sold_out":
		res["message"] = "🃏 Too late! Someone collected it first. No coins spent."
	hud.answer(res, WorldWords.sentence("🃏 %s is yours. One of one!" % WorldWords.name_in(String(c.get("name", "")))))
	_refresh()


## A plain card face for cards whose pack has no picture: the season's colours, the number, the name.
class CardFace:
	extends Control
	var title := ""
	var number := ""
	var season := 1

	func _draw() -> void:
		var cols: Array = [[Color("1d3b8f"), Color("5ff5d2")], [Color("5b1f7a"), Color("ffc83d")], [Color("7a1f3b"), Color("7cc7ff")]]
		var pair: Array = cols[(season - 1) % cols.size()]
		var r := Rect2(Vector2.ZERO, size)
		draw_style_box(Ui.box(pair[0], 10, Color(pair[1], 0.8), 2), r)
		var f := Ui.font(800, true)
		draw_string(f, Vector2(10, 22), number, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, pair[1])
		draw_string(f, Vector2(0, size.y * 0.5 + 8), "🃏", HORIZONTAL_ALIGNMENT_CENTER, size.x, 40, Color.WHITE)
		draw_string(f, Vector2(0, size.y - 14), "1 OF 1", HORIZONTAL_ALIGNMENT_CENTER, size.x, 11, Color(1, 1, 1, 0.7))
