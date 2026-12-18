extends Node
## Checks the phone layout (Layout, parity MD-06) on the demo feed: the theme's phone sizes (15-point text, 44-point
## buttons) and back; where panels go (full screen with a 44-point close button, the menu under its button, a card
## over the bottom bar, a card at the right on a phone turned sideways); the HUD's phone parts (no coins chip, no
## help line, a 44-point menu button, Shop and Clap in a pill, two ticker lines across the screen) and back; and the
## shop stacked (34 / 66) with its tabs in one row and two cards a row, side by side (40 / 60) with three sideways;
## the connect screen's card inside a phone's screen, with a sign-in code showing too; and at the top of the HUD in
## the office, the soccer club and the padel club, on phones, iPads and a desktop: the connection pill and the
## new-version banner under the safe area's top (a notch, an iPad's status bar; before, they stood under it) and at
## their own places on a screen without one, but on the phone layout, where the pill's own place meets one of the
## HUD's upper parts (on an upright phone the world's name; the banner where it shows), it stands right under those it
## would meet (the mark, the cards, the menu, the banner), in the middle, clear of them all (before, "Reconnecting…" lay
## over the club's name, and over the banner's words); there it follows them as they come and go, a message comes under
## it, and it is back at its own place while the HUD hides (a match watched over it places it then) and while it is
## gone; the banner inside the screen, 8 points from each side, on two lines
## where one is wider (an upright phone; before, it ran 4 points past each side of a 390-point phone), one line as
## before elsewhere; on an upright phone a long ticker line ends inside the screen, its words cut (before, it ended
## 16 points past the right edge); a phone held sideways and a desktop keep their lines as before.
## Headless, the window is 1600 x 900 units; the phone layout is forced (Layout.force).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_layout.tscn      (TEST_VERBOSE=1 prints every check)

const BANNER := "✨  New version of the office · close and open the app to update"   ## the phone app's words
const LONG := "played a long match on court 2 against the club's best pair and won it in three close sets"
## [what, size (points), phone layout, landscape, safe area (left, top, right, bottom), the banner on two lines]
const TOP_SCREENS := [
	["a notched phone held upright", Vector2i(390, 844), true, false, Vector4(0, 47, 0, 34), true],
	["an island phone held upright", Vector2i(393, 852), true, false, Vector4(0, 59, 0, 34), true],
	["an upright iPad", Vector2i(820, 1180), true, false, Vector4(0, 24, 0, 20), false],
	["an iPad held sideways", Vector2i(1180, 820), true, true, Vector4(0, 24, 0, 20), false],
	["a notched phone held sideways", Vector2i(844, 390), true, true, Vector4(47, 0, 47, 21), false],
	["a phone held upright", Vector2i(390, 844), true, false, Vector4.ZERO, true],
	["a small Android phone held upright", Vector2i(360, 800), true, false, Vector4.ZERO, true],
	["a long phone held upright", Vector2i(412, 915), true, false, Vector4.ZERO, true],
	["an upright iPad without a safe area", Vector2i(820, 1180), true, false, Vector4.ZERO, false],
	["a desktop screen", Vector2i(1600, 900), false, true, Vector4.ZERO, false],
]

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
	for device in [[420, 1.35, 1.571667], [336, 1.08, 1.258]]:
		var upright := Layout.display_ratio(device[1], device[0], "Android", true)
		var sideways := Layout.display_ratio(device[2], device[0], "Android", true)
		check(is_equal_approx(upright, sideways) and is_equal_approx(upright * 160.0, float(device[0])),
			"Android uses the same density for touch controls in either orientation at %d dpi" % device[0])
	check(Layout.display_ratio(1.35, 0, "Android", true) == 1.35, "a missing Android density keeps the reported scale")
	check(Layout.display_ratio(3, 460, "iOS", true) == 3 and Layout.display_ratio(1, 144, "Windows", false) == 1.5,
		"an iPhone keeps its device scale and Windows its DPI fallback")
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
	await _top()
	await _pill_moves()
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
## code, its buttons and the link to report a problem showing.
func _connect_card() -> void:
	var vp := SubViewport.new()
	vp.size = Vector2i(390, 844)
	add_child(vp)
	var c := ConnectScreen.new()
	vp.add_child(c)
	await frames(3)
	var r: Rect2 = c._card.get_global_rect()
	check(r.position.x >= 8.0 and r.end.x <= 382.0, "phone: the connect card fits the screen (%s)" % r)
	c._set_busy(true)
	c._on_sign_in_code("WDJB-MJHT", "https://login.example.com/device")
	await frames(3)
	r = c._card.get_global_rect()
	check(c._code_box.visible and c._cancel_btn.visible and (c.find_child("Report", true, false) as Control).is_visible_in_tree()
		and r.position.x >= 8.0 and r.end.x <= 382.0 and r.position.y >= 0.0 and r.end.y <= 844.0,
		"phone: the card with a sign-in code still fits (%s)" % r)
	c._busy = false
	vp.queue_free()
	await frames(1)


## The top of the HUD in the office, the soccer club and the padel club (their HUDs as the app makes them, with
## main.gd's connection pill) on each of TOP_SCREENS, with the connection pill, the banner (the phone app's words) and
## two ticker lines showing, a long one and a short one: where each stands.
func _top() -> void:
	for f: Array in [["the office", "res://demo/feed.json"], ["the soccer club", "res://demo/soccer.json"],
			["the padel club", "res://demo/padel_feed.json"]]:
		check(Feed.load_file(String(f[1])) == OK, "%s: the demo feed loads" % f[0])
		var vp := SubViewport.new()
		vp.size = Vector2i(1600, 900)
		add_child(vp)
		var layer := CanvasLayer.new()   # main.gd's StatusLayer, over the HUD
		layer.layer = 10
		vp.add_child(layer)
		var status := _status_pill()
		layer.add_child(status)
		var hud := WorldTheme.hud(Feed.office())
		hud.status_pill = status
		vp.add_child(hud)
		await frames(3)
		check((hud is WorldHud) == (String(f[0]) != "the office"), "%s: its own HUD" % f[0])
		for sc: Array in TOP_SCREENS:
			status.visible = true
			hud._newv.text = BANNER   # as the app shows it (Hud._check_version), then the screen comes
			hud._newv.visible = true
			Layout.insets = sc[4] as Vector4
			vp.size = sc[1] as Vector2i
			Layout.force(bool(sc[2]), bool(sc[3]))
			hud.ticker.add_line("demo", "ana", LONG, "+40 🪙", Color.WHITE)
			hud.ticker.add_line("demo", "ana", "won a close one", "+12 🪙", Color.WHITE)
			await frames(4)
			_top_checks("%s, %s" % [f[0], sc[0]], sc, hud, status)
			status.visible = false
			hud._newv.visible = false
			for c in hud.ticker.get_children():
				hud.ticker.remove_child(c)
				c.queue_free()
			await frames(2)
		hud.queue_free()
		vp.queue_free()
		await frames(2)
	Layout.insets = Vector4.ZERO
	check(Feed.load_file("res://demo/feed.json") == OK, "the office's demo feed again")


func _top_checks(what: String, sc: Array, hud: Hud, status: Label) -> void:
	var size := Vector2(sc[1] as Vector2i)
	var phone := bool(sc[2])
	var upright := phone and not bool(sc[3])
	var ins := sc[4] as Vector4
	var edge := 8.0 if phone else 16.0
	var pill := status.get_global_rect()
	var banner := hud._newv.get_global_rect()
	check(is_equal_approx(banner.position.y, 14.0 + ins.y),
		"%s: the banner at its own place, under the safe area's top (%d): at %.0f" % [what, ins.y, banner.position.y])
	var home := Rect2(pill.position.x, 16.0 + ins.y, pill.size.x, pill.size.y)
	if upright and size.x < 600.0:
		check(home.intersects(hud._mark_name.get_global_rect()), "%s: the connection pill's own place lies over the world's name (%s, %s)"
			% [what, home, hud._mark_name.get_global_rect()])
	if phone:
		_check_pill_under(what, hud, status)
	else:
		check(is_equal_approx(pill.position.y, 16.0 + ins.y),
			"%s: the connection pill at its own place, under the safe area's top (%d): at %.0f" % [what, ins.y, pill.position.y])
	check(banner.position.x >= ins.x + edge - 0.01 and banner.end.x <= size.x - ins.z - edge + 0.01,
		"%s: the banner inside the screen, %d points from each side (%s)" % [what, edge, banner])
	var two := hud._newv.text.contains("\n")
	check(two == bool(sc[5]) and hud._newv.text.replace("\n", " · ") == BANNER,
		"%s: the banner on %s, every word (%s)" % [what, "two lines" if bool(sc[5]) else "one line",
			hud._newv.text.c_escape()])
	if not two:
		check(is_equal_approx(banner.size.x, 398.0), "%s: one line, as wide as before (%.0f)" % [what, banner.size.x])
	var lines := hud.ticker.get_children()
	check(lines.size() == 2, "%s: the ticker's two lines show (%d)" % [what, lines.size()])
	for p: Node in lines:
		var r := (p as Control).get_global_rect()
		var words := p.find_child("What", true, false) as Label
		var who := p.find_child("Who", true, false) as Label
		var long := words.text.contains(LONG)
		if upright:
			check(r.end.x <= size.x - ins.z - edge + 0.01 and not who.clip_text,
				"%s: the %s ticker line ends inside the screen, the name whole (%s)" % [what,
					"long" if long else "short", r])
			if long:
				check(words.custom_minimum_size.x < hud.ticker.line_cap,
					"%s: the long line's words cut to fit (%.0f of %.0f)" % [what, words.custom_minimum_size.x,
						hud.ticker.line_cap])
		elif hud is WorldHud:   # a club's bar has more buttons: its news ends before them on every screen
			var bar := hud._bottom_plate.get_global_rect()
			check(not r.grow(7.0).intersects(bar) and r.position.x >= ins.x + 8.0 - 0.01 and not who.clip_text,
				"%s: the %s ticker line ends before the bar, the name whole (%s, %s)" % [what,
					"long" if long else "short", r, bar])
		elif long:
			check(is_equal_approx(words.custom_minimum_size.x, hud.ticker.line_cap) and not who.clip_text,
				"%s: the long line as before, its words at the ticker's %.0f points, the name whole (%.0f)" % [what,
					hud.ticker.line_cap, words.custom_minimum_size.x])


## On the phone layout: the connection pill at its own place (in the middle, 16 points under the safe area's top) where
## that meets none of the HUD's upper parts; else right under those it would meet there, in the middle, clear of them
## all, the world's name too (an upright phone: there its own place lies over the name; the banner, where it shows).
func _check_pill_under(what: String, hud: Hud, status: Label) -> void:
	var pill := status.get_global_rect()
	var home := Rect2(pill.position.x, 16.0 + Layout.insets.y, pill.size.x, pill.size.y)
	var upper := _upper(hud)
	var at_home := upper.filter(func(r: Rect2) -> bool: return r.intersects(home.grow(HudRoom.PILL_NEAR)))
	if at_home.is_empty():
		check(is_equal_approx(pill.position.y, home.position.y), "%s: the connection pill at its own place, clear of the upper parts (%s)"
			% [what, pill])
		return
	var met := upper.filter(func(r: Rect2) -> bool: return r.intersects(pill.grow(HudRoom.PILL_NEAR - 0.01)))
	var right_under := upper.any(func(r: Rect2) -> bool: return is_equal_approx(pill.position.y, r.end.y + HudRoom.PILL_GAP))
	check(pill.position.y > home.position.y and met.is_empty() and right_under and not pill.intersects(hud._mark_name.get_global_rect())
		and is_equal_approx(pill.get_center().x, hud.root.get_viewport_rect().size.x * 0.5),
		"%s: its own place meets %d of the upper parts: the connection pill stands right under those, in the middle, clear of them all and of the name (%s%s)"
		% [what, at_home.size(), pill, "" if met.is_empty() else "; it meets " + str(met)])


## The HUD's upper parts that show, which the connection pill keeps clear of on a phone: the mark and the cards under it,
## the menu's bar and the hello button, the new version's banner.
func _upper(hud: Hud) -> Array[Rect2]:
	var out: Array[Rect2] = []
	for box: Control in [hud._top_left, hud._top_right]:
		for c in box.get_children():
			if c is Control and (c as Control).visible and (c as Control).get_global_rect().has_area():
				out.append((c as Control).get_global_rect())
	if hud._newv.visible:
		out.append(hud._newv.get_global_rect())
	return out


## The connection pill on an upright phone in the soccer club, where it stands under the upper parts (_check_pill_under): it
## follows them as a card goes and comes, a message comes under it, and it is back at its own place while the HUD hides
## (a match watched over the club places it then: the HUD leaves it there) and while it is gone.
func _pill_moves() -> void:
	check(Feed.load_file("res://demo/soccer.json") == OK, "the soccer club's demo feed")
	var vp := SubViewport.new()
	vp.size = Vector2i(360, 800)
	add_child(vp)
	var layer := CanvasLayer.new()
	layer.layer = 10
	vp.add_child(layer)
	var status := _status_pill()
	layer.add_child(status)
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.status_pill = status
	vp.add_child(hud)
	Layout.insets = Vector4.ZERO
	Layout.force(true, false)
	await frames(3)
	status.visible = true
	await frames(3)
	var what := "the soccer club on a small upright phone"
	_check_pill_under(what, hud, status)
	var low := status.get_global_rect().position.y
	check(hud.match_card.visible and is_equal_approx(low, hud.match_card.get_global_rect().end.y + HudRoom.PILL_GAP),
		"%s: under the match card, the lowest card (%.0f)" % [what, low])
	hud.match_card.visible = false
	await frames(3)
	_check_pill_under(what + ", the match card gone", hud, status)
	check(status.get_global_rect().position.y < low, "%s: the match card goes: the pill comes up after it (%.0f)" % [what,
		status.get_global_rect().position.y])
	hud.match_card.visible = true
	await frames(3)
	check(is_equal_approx(status.get_global_rect().position.y, low), "%s: the match card back: the pill under it again" % what)
	hud.toast("Saved")
	await frames(3)
	var toast := hud.toasts.get_global_rect()
	var pill := status.get_global_rect()
	check(hud.toasts.get_child_count() > 0 and toast.has_area() and toast.position.y >= pill.end.y and not toast.intersects(pill),
		"%s: a message comes under the pill, not under it (%s, %s)" % [what, toast, pill])
	for t in hud.toasts.get_children():
		t.queue_free()
	hud.visible = false   # a match watched over the club (SoccerWatch)
	await frames(2)
	check(is_equal_approx(status.offset_top, 16.0), "%s: the HUD hides: the pill is back at its own place (%.0f)" % [what,
		status.offset_top])
	status.offset_bottom += 300.0 - status.offset_top   # where the match places it
	status.offset_top = 300.0
	await frames(3)
	check(is_equal_approx(status.offset_top, 300.0), "%s: while the HUD hides, it leaves the pill where the match has it" % what)
	hud.visible = true
	await frames(3)
	check(is_equal_approx(status.get_global_rect().position.y, low), "%s: the HUD back: the pill under the cards again" % what)
	status.visible = false
	await frames(2)
	check(is_equal_approx(status.offset_top, 16.0), "%s: the pill gone: back at its own place" % what)
	status.visible = true
	await frames(3)
	check(is_equal_approx(status.get_global_rect().position.y, low), "%s: and under the cards when it comes again" % what)
	hud.queue_free()
	vp.queue_free()
	await frames(2)
	check(Feed.load_file("res://demo/feed.json") == OK, "the office's demo feed again")


## main.gd's connection pill (_status_pill), showing "Reconnecting…".
func _status_pill() -> Label:
	var l := Label.new()
	l.visible = false
	l.add_theme_font_size_override("font_size", 16)
	var sb := StyleBoxFlat.new()
	sb.set_corner_radius_all(14)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	l.add_theme_stylebox_override("normal", sb)
	l.text = "Reconnecting…"
	l.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE, 16)
	l.grow_horizontal = Control.GROW_DIRECTION_BOTH
	return l
