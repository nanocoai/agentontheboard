# SPDX-License-Identifier: Apache-2.0
extends Node
## Godot --headless --path client res://tests/test_squishies.tscn
var _checks := 0
var _failed := 0
var _initial: Dictionary


func _check(value: bool, what: String) -> void:
	_checks += 1
	if not value:
		_failed += 1
		print("FAIL: ", what)


func _ready() -> void:
	const DEMO := "res://demo/school.json"
	if not FileAccess.file_exists(DEMO):
		_check(not Squishies.available(), "no shop without the classroom")
		_finish()
		return
	_check(Feed.load_file(DEMO) == OK, "school sample")
	_initial = Feed.snapshot.duplicate(true)
	OfficeActions.local = true
	_limits()
	_feed()
	await _shop()
	Feed.clear()
	_finish()


func _finish() -> void:
	print("test_squishies: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _limits() -> void:
	_check(Squishies.available(), "the local school can sell packs")
	_check(Squishies.NAMES.size() == Squishies.COUNT and Squishies.NAMES_HE.size() == Squishies.COUNT, "all toys have both names")
	for bad: Variant in [null, {}, {"owned": [], "sealed": 1}, {"owned": [1, 1.0], "sealed": false},
			{"owned": [24], "sealed": false}, {"owned": [-1], "sealed": false},
			{"owned": ["1"], "sealed": false}, {"owned": [0.5], "sealed": false},
			{"owned": range(24), "sealed": true}]:
		_check(not Squishies.valid(bad), "reject malformed collection %s" % str(bad))
	_check(Squishies.valid({"owned": [0.0, 3.0], "sealed": true}), "JSON round trip")
	Feed.snapshot.office.features.shop = false
	_check(not Squishies.available(), "respects disabled shops")
	Feed.snapshot.office.features.shop = true
	Feed.snapshot.viewer.can.erase("open_squishy")
	_check(not Squishies.available(), "respects older servers")
	Feed.apply_snapshot(_initial.duplicate(true))
	Feed.snapshot.viewer.erase("person")
	_check(not Squishies.available(), "guests cannot shop")
	Feed.load_file("res://demo/feed.json")
	Feed.snapshot.shop.squishies = Squishies.fresh()
	Feed.snapshot.viewer.can.append_array(["buy_squishy", "open_squishy"])
	_check(not Squishies.available(), "office has no packs even with the actions")
	Feed.apply_snapshot(_initial.duplicate(true))


func _buy(n: int) -> Dictionary:
	return DemoOffice.apply("buy_squishy", {"pack": n})


func _open(n: int) -> Dictionary:
	return DemoOffice.apply("open_squishy", {"pack": n})


func _coins() -> int:
	return int(Feed.score(OfficeActions.me()).coins)


func _feed() -> void:
	var me := OfficeActions.me()
	_check(not _open(1).ok, "cannot open an unpaid bag")
	_check(not _buy(2).ok and _coins() == 20, "no skipping")
	Feed.snapshot.scores[me].coins = 4
	_check(not _buy(1).ok and _coins() == 4, "no overdraft")
	Feed.snapshot.scores[me].coins = 5
	_check(_buy(1).ok and _coins() == 0, "pay once")
	_check(not _buy(1).ok and _coins() == 0, "no duplicate charge")
	var paid := Squishies.shelf()
	_check(paid.sealed and paid.owned.is_empty(), "no collectible selected for a sealed pack")
	_check(_open(1).ok and not Squishies.shelf().sealed and _coins() == 0, "open for free with an empty purse")
	var first: int = Squishies.shelf().owned[0]
	_check(not _open(1).ok, "no second opening")
	Feed.snapshot.scores[me].coins = 23 * 5
	_check(not _buy(1).ok and _coins() == 115, "late packets cannot buy the following bag")
	for n in range(2, 25):
		_check(_buy(n).ok and Squishies.shelf().sealed, "sealed pack %d" % n)
		_check(_open(n).ok and Squishies.shelf().owned.size() == n, "open pack %d" % n)
		_check(Squishies.valid(Squishies.shelf()), "unique design %d" % n)
	_check(Squishies.shelf().owned.front() == first, "earlier prizes stay")
	_check(_coins() == 0 and Squishies.paid(Squishies.shelf()) == 120, "all 24 for 120 earned coins")
	_check(Feed.score(me).xp == 420 and Feed.score(me).stars.today == 3, "leaves levels and stars alone")
	Feed.snapshot.scores[me].coins = 5
	_check(not _buy(25).ok and _coins() == 5, "no sale once complete")
	var shop: Dictionary = Feed.snapshot.shop
	Squishies.restore(shop, "ava")
	_check(shop.squishies.owned.is_empty(), "another student has an empty shelf")
	Squishies.restore(shop, me)
	_check(shop.squishies.owned.size() == 24, "the first student's collection comes back")
	Feed.apply_snapshot(_initial.duplicate(true))


func _shop() -> void:
	var panel := ShopPanel.new()
	panel.setup("squishies")
	add_child(panel)
	await get_tree().process_frame
	var shelf := panel._shelf
	_check(shelf != null and panel.foot() == shelf.action, "the department opens in Shop")
	_check(shelf._stage == null and shelf._foil.visible and _coins() == 20, "visiting never buys or gives a prize")
	var tap := InputEventMouseButton.new()
	tap.button_index = MOUSE_BUTTON_LEFT
	tap.position = shelf._foil.size * 0.5
	shelf._foil.gui_input.emit(tap)
	_check(_coins() == 20 and not shelf._sealed, "tapping an unpaid preview cannot spend")
	shelf._press()
	_check(_coins() == 15 and shelf._sealed and shelf._selected == -1, "buy button pays and keeps closed")
	_check(shelf._slots.all(func(s: Button) -> bool: return s.disabled and s.tooltip_text.is_empty()), "locked slots reveal no names")
	shelf.back.emit()
	_check(panel._split.visible and panel._shelf == null, "return to normal tabs")
	panel.setup("squishies")
	panel._refresh()
	await get_tree().process_frame  # let the container size the wrapper before tapping it
	shelf = panel._shelf
	_check(shelf._sealed and _coins() == 15, "a closed pack stays on the shelf")
	_check(shelf._foil.size.x > 0 and shelf._foil.mouse_filter == Control.MOUSE_FILTER_STOP, "can tap the paid wrapper")
	tap.position = shelf._foil.size * 0.5
	shelf._foil.gui_input.emit(tap)
	shelf._foil.gui_input.emit(tap)
	var id := shelf._selected
	_check(id >= 0 and shelf._stage != null and shelf._stage.visible and not shelf._sealed, "open shows the selected toy")
	_check(_coins() == 15 and not shelf._slots[id].disabled, "the new toy can be visited free")
	shelf._press()
	_check(not shelf._sealed and _coins() == 15 and shelf._selected < 0, "next pack is only a preview")
	shelf._slots[id].pressed.emit()
	_check(shelf._selected == id and _coins() == 15, "revisit from the shelf")
	shelf._stage.squeeze()
	shelf._stage._process(0.075)
	_check(shelf._stage.toy.scale.y < 0.96, "squeezing changes geometry")
	for i in 100:
		shelf._stage._process(0.05)
	_check(is_equal_approx(shelf._stage.toy.scale.y, 1.0) and not shelf._stage.is_processing(), "springs back and sleeps")
	panel.queue_free()
	await get_tree().process_frame
	var check := SquishyShelf.new()
	add_child(check)
	for bounds: Vector2 in [Vector2(320, 568), Vector2(390, 844), Vector2(844, 390), Vector2(1024, 768), Vector2(1600, 900)]:
		check.size = bounds
		check._layout()
		for c: Control in [check._dismiss, check._shop, check.action, check._hint, check._slots.back(), check._slots.front()]:
			_check(Rect2(-1, -1, bounds.x + 2, bounds.y + 2).encloses(c.get_rect()), "%s on screen at %s" % [c.name, bounds])
		_check(not check._slots.front().get_rect().intersects(check.action.get_rect()), "grid clears button")
		_check(check.action.size.y >= 40, "reachable primary button")
	Feed.snapshot.scores[OfficeActions.me()].coins = 4
	check.sync()
	_check(check.action.disabled and "one more coin" in check._hint.text, "one missing coin")
	Feed.snapshot.scores[OfficeActions.me()].coins = 15
	check.queue_free()
	await get_tree().process_frame
