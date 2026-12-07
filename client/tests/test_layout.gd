extends Node
## Checks the phone layout (Layout, parity MD-06) on the demo feed: the theme's phone sizes (15-point text, 44-point
## buttons) and back; where panels go (full screen with a 44-point close button, the menu under its button, a card
## over the bottom bar, a card at the right on a phone turned sideways); the HUD's phone parts (no coins chip, no
## help line, a 44-point menu button, Shop and Clap in a pill, two ticker lines across the screen) and back; and the
## shop stacked (34 / 66) with its tabs in one row and two cards a row, side by side (40 / 60) with three sideways;
## and the connect screen's card inside a phone's screen, with a sign-in code showing too.
## Headless, the window is 1600 x 900 units; the phone layout is forced (Layout.force).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_layout.tscn      (TEST_VERBOSE=1 prints every check)

var checks := 0
var failed := 0
var verbose := OS.get_environment("TEST_VERBOSE") == "1"


class _Panel extends Sheet:
	var rows := 3

	func _init(style: int) -> void:
		phone_style = style
		place = Place.CENTER
		width = 500.0
		title = "A panel"

	func build() -> void:
		for i in rows:
			body.add_child(Ui.label("Row %d" % i, ""))


func check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		print("FAIL: ", what)
	elif verbose:
		print("ok: ", what)


func frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _ready() -> void:
	check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	check(not Layout.phone, "headless at 1600 x 900: the desktop layout")
	var t := Ui.theme()
	var desk_top := t.get_stylebox("normal", "Button").content_margin_top
	check(t.default_font_size == 14, "desktop: 14-point text")
	Layout.force(true)
	check(Ui.phone and t.default_font_size == 15 and t.get_font_size("font_size", "LineEdit") == 16,
		"phone: 15-point text, 16-point fields")
	check(t.get_stylebox("normal", "Button").content_margin_top >= 13.0 and t.get_stylebox("normal", "Mint").content_margin_top >= 13.0,
		"phone: buttons grow to 44 points")
	await _panels()
	await _hud()
	await _shop()
	await _connect_card()
	Layout.force(false)
	check(not Ui.phone and t.default_font_size == 14 and is_equal_approx(t.get_stylebox("normal", "Button").content_margin_top, desk_top),
		"back on the desktop layout: the desktop sizes")
	print("test_layout: %d checks, %s" % [checks, "ok" if failed == 0 else "%d failed" % failed])
	get_tree().quit(1 if failed > 0 else 0)


func _panels() -> void:
	var vp := get_viewport().get_visible_rect().size
	var full := _Panel.new(Sheet.PhoneStyle.FULL)
	add_child(full)
	await frames(4)
	check(full.frame.position == Vector2.ZERO and is_equal_approx(full.frame.size.x, vp.x) and absf(full.frame.size.y - vp.y) < 2.0,
		"a panel fills the screen (got %s at %s)" % [full.frame.size, full.frame.position])
	check(full._x.custom_minimum_size == Vector2(44, 44), "its close button is 44 points")
	full.queue_free()
	var drop := _Panel.new(Sheet.PhoneStyle.DROPDOWN)
	drop.width = 330.0
	add_child(drop)
	await frames(4)
	check(is_equal_approx(drop.frame.size.x, 330.0) and is_equal_approx(drop.frame.position.x + drop.frame.size.x, vp.x - 8.0)
		and is_equal_approx(drop.frame.position.y, 58.0), "the menu drops down under its button (got %s at %s)" % [drop.frame.size, drop.frame.position])
	drop.queue_free()
	var card := _Panel.new(Sheet.PhoneStyle.BOTTOM)
	add_child(card)
	await frames(4)
	var bottom := card.frame.position.y + card.frame.size.y
	check(is_equal_approx(card.frame.position.x, 8.0) and is_equal_approx(card.frame.size.x, vp.x - 16.0)
		and absf(bottom - (vp.y - Layout.bar() - 8.0)) < 1.0, "a card rises from the bottom, over the bar (got %s at %s)" % [card.frame.size, card.frame.position])
	card.rows = 80
	card.rebuild()
	await frames(4)
	check(card.frame.size.y <= vp.y * 0.62 + 1.0, "a long card: at most 62 %% of the screen (got %.0f of %.0f)" % [card.frame.size.y, vp.y])
	card.width = 350.0
	Layout.force(true, true)
	await frames(4)
	check(is_equal_approx(card.frame.size.x, 350.0) and is_equal_approx(card.frame.position.y, 8.0)
		and is_equal_approx(card.frame.position.x + 350.0, vp.x - 8.0), "turned sideways: the card at the right, its own width (got %s at %s)" % [card.frame.size, card.frame.position])
	card.width = 200.0
	Layout.changed.emit()
	await frames(4)
	check(is_equal_approx(card.frame.size.x, 340.0), "turned sideways: a narrow card is 340 wide (got %s)" % card.frame.size)
	Layout.force(true, false)
	card.queue_free()
	await frames(1)


func _hud() -> void:
	var hud := Hud.new()
	add_child(hud)
	await frames(3)
	check(not hud._me_chip.visible and not hud._watchers.visible and not hud._mark_sub.visible, "phone: no coins chip, no watchers, no subtitle")
	check(not hud._help.visible and not hud.leaderboard.visible, "phone: no help line, no leaderboard box")
	check(hud._menu_btn.custom_minimum_size == Vector2(44, 44), "phone: the menu button is 44 points")
	check(hud._bottom_plate.get_theme_stylebox("panel") is StyleBoxFlat, "phone: Shop and Clap in a pill")
	check(hud.ticker.max_lines == 2 and hud.ticker.align_left, "phone: two ticker lines, at the left")
	var vp := get_viewport().get_visible_rect().size
	check(is_equal_approx(hud.ticker.custom_minimum_size.x, vp.x - 16.0), "phone: the ticker runs across the screen")
	hud.open_panel("leaderboard")
	await frames(3)
	check(hud.panel_kind() == "leaderboard", "phone: the leaderboard opens as a panel")
	var lb := hud._panel.body.get_child(0) as Leaderboard if hud._panel != null and hud._panel.body.get_child_count() > 0 else null
	check(lb != null and lb.max_rows == 99 and lb.width > 1000.0, "the panel's leaderboard: every row, the screen's width")
	hud.close_panel()
	Layout.force(false)
	await frames(3)
	check(hud._me_chip.visible and hud._mark_sub.visible and hud.ticker.max_lines == Ticker.MAX and not hud.ticker.align_left,
		"desktop again: the coins chip, the subtitle, four ticker lines in the middle")
	check(hud._bottom_plate.get_theme_stylebox("panel") is StyleBoxEmpty, "desktop again: no pill behind Shop and Clap")
	hud.open_panel("leaderboard")
	await frames(2)
	check(hud.panel_kind().is_empty() and hud.leaderboard.visible, "desktop: the leaderboard is the HUD's box again")
	hud.set_leaderboard(false)
	hud.queue_free()
	Layout.force(true)
	await frames(1)


func _shop() -> void:
	var shop := ShopPanel.new()
	add_child(shop)
	await frames(4)
	check(shop._split.vertical and is_equal_approx(shop._left.size_flags_stretch_ratio, 0.34), "phone: the stage over the locker, 34 / 66")
	check(shop._tabs == shop._tabs_row and shop._tabs_row.get_child_count() > 2 and shop._tabs_flow.get_child_count() == 0,
		"phone: the tabs in one row that scrolls")
	check(not shop._hint.visible, "phone: no drag hint")
	var cards := shop._list.find_children("*", "PanelContainer", true, false).filter(func(c: Node) -> bool:
		return is_equal_approx((c as Control).custom_minimum_size.y, ShopPanel.CARD_H))
	var vp := get_viewport().get_visible_rect().size
	var want := floorf((vp.x - 20.0 - 10.0 - 10.0) / 2.0)
	check(not cards.is_empty() and cards.all(func(c: Control) -> bool: return is_equal_approx(c.custom_minimum_size.x, want)),
		"phone: two cards a row (%d cards, %.0f wide)" % [cards.size(), want])
	Layout.force(true, true)
	await frames(2)
	check(not shop._split.vertical and is_equal_approx(shop._left.size_flags_stretch_ratio, 0.4), "sideways: side by side, 40 / 60")
	check(is_equal_approx(shop._card_w(), floorf(((vp.x - 20.0 - 10.0) * 0.6 - 20.0 - 10.0) / 3.0)), "sideways: three cards a row")
	Layout.force(false)
	await frames(2)
	check(not shop._split.vertical and shop._tabs == shop._tabs_flow and shop._hint.visible and is_equal_approx(shop._card_w(), ShopPanel.CARD_W),
		"desktop again: side by side, tabs that wrap, the hint, the desktop's cards")
	shop.queue_free()
	await frames(1)


## The connect screen on a phone (390 x 844 points): its card inside the screen with a margin, also with a sign-in
## code and its buttons showing.
func _connect_card() -> void:
	var vp := SubViewport.new()
	vp.size = Vector2i(390, 844)
	add_child(vp)
	var c := ConnectScreen.new()
	vp.add_child(c)
	await frames(3)
	var r: Rect2 = c._card.get_global_rect()
	check(r.position.x >= 8.0 and r.end.x <= 382.0, "phone: the connect card fits the screen (%s)" % r)
	c._busy = true
	c._on_sign_in_code("WDJB-MJHT", "https://login.example.com/device")
	await frames(3)
	r = c._card.get_global_rect()
	check(c._code_box.visible and r.position.x >= 8.0 and r.end.x <= 382.0 and r.end.y <= 844.0,
		"phone: the card with a sign-in code still fits (%s)" % r)
	c._busy = false
	vp.queue_free()
	await frames(1)
