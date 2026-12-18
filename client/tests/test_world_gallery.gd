# SPDX-License-Identifier: Apache-2.0
extends Node
## Godot --path client res://tests/test_world_gallery.tscn -- --gallery-tour --gallery-shots=/tmp/worlds --no-intro
## With --gallery-tour, play every new venue and leave through each world's own menu.

const Gallery := preload("res://app/worlds/world_gallery.gd")
const Library := preload("res://app/worlds/world_library.gd")
const Main := preload("res://app/main.tscn")
const NEW := ["skyline", "marina", "summit"]
var _checks := 0
var _failed := 0
var _app: Node
var _book: Library
var _photos := ""


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok: ", what)


func _ready() -> void:
	get_tree().create_timer(1400 if Bench.args.has("gallery-tour") else 220).timeout.connect(func() -> void:
		print("FAIL: timed out after ", _checks, " checks")
		get_tree().quit(1))
	_photos = Bench.args.get("gallery-shots", "")
	_book = Library.new("user://venues-" + Crypto.new().generate_random_bytes(10).hex_encode() + ".json")
	_data()
	await _sizes()
	await _loading_back()
	await _navigate()
	if _app != null:
		_app.queue_free()
		await _frames()
	if FileAccess.file_exists(_book.path):
		DirAccess.remove_absolute(_book.path)
	print("test_world_gallery: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _data() -> void:
	var features := WorldTheme.features_here
	WorldTheme.features_here = PackedStringArray()
	_check(not Library.available("school") and not Library.available("garden"), "school worlds stay private")
	_check(Library.make("school").is_empty() and Library.make("../skyline").is_empty(), "no custom paths")
	_check(_book.save({"kind": "office"}) == ERR_INVALID_DATA, "a malformed entry cannot be saved")
	for kind: String in NEW + ["office", "soccer", "padel"]:
		var entry := Library.make(kind, "  The Owls  ", "  Jazz ")
		_check(entry == {"kind": kind, "title": "The Owls", "player": "Jazz"}, "named local world " + kind)
		var data := Library.snapshot_for(entry)
		if data.is_empty():
			_check(false, "demo missing for " + kind)
			continue
		var name_ok := false
		for p: Dictionary in data.people:
			if p.id == data.viewer.person:
				name_ok = p.name == "Jazz" and p.avatar.name == "Jazz"
		_check(name_ok and data.office.name == "The Owls", "custom names reach the " + kind + " feed")
		_check(WorldTheme.kind_of(data.office) == Library.VENUES[kind].base, "uses its original game " + kind)
		if kind in NEW:
			_check(WorldTheme.layout_ref(data.office) == Library.VENUES[kind].ref, "uses its new layout " + kind)
		var hour := OfficeClock.hour(data.office, Time.get_unix_time_from_datetime_string(data.generated_at))
		_check(is_equal_approx(hour, 19.0 if kind in ["skyline", "summit"] else 10.0), "opening light for " + kind)
		_check(ResourceLoader.exists(Library.art(kind)), "has cover art " + kind)
	WorldTheme.features_here = features
	var world := Library.make("marina", "The Owls", "Jazz")
	_check(_book.save(world) == OK and _book.save(world) == OK, "save twice")
	_check(Library.new(_book.path).saved() == [world], "reopen with no duplicate")
	var file := FileAccess.open(_book.path, FileAccess.WRITE)
	file.store_string("interrupted")
	file.close()
	_check(_book.saved().is_empty() and _book.save(world) == ERR_FILE_CORRUPT, "never overwrite a broken library")
	_check(FileAccess.get_file_as_string(_book.path) == "interrupted", "bad file unchanged")
	DirAccess.remove_absolute(_book.path)
	var demo := Library.snapshot_for(Library.make("office"))
	demo.office.layout = {"ref": "default:studio", "preferred_ref": "default:skyline"}
	_check(Feed.apply_snapshot(demo) == OK and WorldTheme.layout_ref(Feed.office()) == "default:skyline", "a shared Skyline office")
	_check(WorldTheme.office_layout(Feed.office(), "default:studio") == "default:skyline", "shared office uses the new scene")
	_check(Feed.office().layout.ref == "default:studio", "feed input retains the fallback")
	var original: Dictionary = demo.office
	var replacement := original.duplicate(true)
	replacement.layout.preferred_ref = "school:classroom"
	Feed.apply_update({"replace": {"office": replacement}})
	_check(WorldTheme.layout_ref(Feed.office()) == "default:studio", "cannot redirect to other packs")
	Feed.apply_update({"replace": {"office": original}})
	_check(WorldTheme.layout_ref(Feed.office()) == "default:skyline", "layout survives a live change")
	Feed.clear()


func _sizes() -> void:
	var original := Layout.insets
	var vp := SubViewport.new()
	vp.size = Vector2i(568, 320)
	add_child(vp)
	var gallery := Gallery.new()
	gallery.book = _book
	vp.add_child(gallery)
	for viewport: Vector2i in [Vector2i(568, 320), Vector2i(320, 568), Vector2i(390, 844),
			Vector2i(667, 375), Vector2i(1280, 720), Vector2i(1600, 900)]:
		Layout.insets = Vector4(16, 0, 16, 6) if viewport.x > viewport.y else Vector4(0, 25, 0, 20)
		vp.size = viewport
		await _frames()
		var before := gallery._canvas.size
		await _frames()
		_check(before == gallery._canvas.size and before.x <= viewport.x, "stable width " + str(viewport))
		_check(gallery._cta.get_rect().end.y <= viewport.y - Layout.insets.w, "Play is visible " + str(viewport))
		_check(gallery._badge.position.y >= gallery._banner.get_rect().end.y, "heading fits " + str(viewport))
		_check(not gallery._angle.get_rect().intersects(gallery._title.get_rect()), "player toggle fits " + str(viewport))
		if viewport.x < viewport.y:
			_check(gallery._photo.get_rect().end.y <= gallery._title.position.y, "portrait picture clear " + str(viewport))
		for card: Dictionary in gallery._cards.values():
			_check(gallery._canvas.get_rect().encloses(card.button.get_rect()), "card in bounds " + str(viewport))
		gallery._create()
		await _frames()
		_check(gallery._dialog.size.x <= gallery._sheet.size.x, "create form fits " + str(viewport))
		gallery.go_back()
	vp.queue_free()
	Layout.insets = original
	await _frames()


func _loading_back() -> void:
	var office := Office.new()
	var cover := Gallery.new()
	var returns := []
	cover.opening = office
	cover.back.connect(func() -> void: returns.append(true))
	add_child(cover)
	var back := AppBack.new(get_window())
	_check(back.close_one() and returns.size() == 1, "Esc and Android Back leave a loading visit")
	cover._exit.disabled = true
	back.close_one()
	_check(returns.size() == 1, "a fading cover cannot close the new game")
	cover.queue_free()
	office.free()
	await _frames()


func _navigate() -> void:
	_app = Main.instantiate()
	_app.autostart = false
	_app._library = _book
	add_child(_app)
	await _frames()
	await _press("ExploreWorlds")
	_check(_app._gallery != null and not _app._screen.visible, "Explore opens on top of Connect")
	if _app._gallery == null:
		return
	await _shot("01-browse")
	for kind: String in NEW:
		await _press("Pick_" + kind)
		_check(_app._gallery.selected == kind and not _app._gallery._title.text.is_empty(), "selected " + kind)
		await _shot("select-" + kind)
		var wide: Texture2D = _app._gallery._photo.texture
		await _press("Detail")
		_check(_app._gallery._photo.texture != wide and _app._gallery.selected == kind, "close view of " + kind)
		await _shot("close-" + kind)
		await _press("Detail")
		_check(_app._gallery._photo.texture == wide, "back to wide view of " + kind)
	if Library.available("garden"):
		await _press("Pick_garden")
		await _press("Detail")
		await _shot("close-garden")
		await _press("Play")
		_check(_app._garden_home != null, "gardens keep their own library")
		if _app._garden_home != null:
			_app._garden_home.go_back()
		await _frames()
		_check(_app._gallery != null and _app._gallery.selected == "garden", "from garden back to gallery")
	await _press("Pick_skyline")
	await _press("Create")
	_app._on_back()
	_check(_app._gallery != null and _app._gallery._modal == null, "back closes the dialog first")
	_app._on_back()
	await _frames()
	_check(_app._gallery == null and _app._screen.visible, "back returns to Connect")
	_app.start({"worlds": "1"}, false)
	await _frames()
	_check(_app._gallery != null, "a direct start opens the gallery too")
	if Bench.args.has("menu-only"):
		await _press("Create")
		await _shot("02-create")
		return
	await _press("Create")
	_app._gallery._name_input.text = "Night Owls"
	_app._gallery._nick.text = "Jazz"
	await _shot("02-create")
	await _press("Confirm")
	if not Bench.args.has("no-intro") and _app._office != null and not _app._office.people_in():
		await _shot("opening")
	await _play("skyline")
	_check(_book.saved() == [Library.make("skyline", "Night Owls", "Jazz")], "custom office saved")
	if _app._gallery == null:
		return
	await _press("Saved")
	await _shot("03-saved")
	_check(_app._gallery.find_child("Visit_skyline", true, false) != null, "named office can reopen")
	if Bench.args.has("gallery-tour"):
		await _press("Visit_skyline")
		await _play("skyline")
		for kind: String in ["marina", "summit"]:
			await _press("Pick_" + kind)
			await _press("Play")
			await _play(kind)
	else:
		await _press("Close")
	_check(_book.saved().size() == 1, "Play now does not create unwanted entries")
	if _app._gallery != null:
		await _press("Saved")
		await _press("Forget_skyline")
		await _press("KeepWorld")
		_check(_book.saved().size() == 1, "cancelling removal keeps the visit")
		await _press("Forget_skyline")
		await _press("RemoveWorld")
		_check(_book.saved().is_empty() and not _app._gallery._saved.visible, "remove just the selected visit")
		ConnectScreen.peek_override = func(host: String) -> Dictionary:
			return OfficePeek.judge(host, {"result": HTTPRequest.RESULT_CANT_CONNECT})
		_app.on_link(InviteLink.app_link("https://example.org"))
		await _frames()
		_check(_app._gallery == null and _app._screen.visible, "an incoming link reveals Connect")
		ConnectScreen.peek_override = Callable()


func _play(kind: String) -> void:
	var until := Time.get_ticks_msec() + (330000 if Bench.args.has("gallery-tour") else 95000)
	while Time.get_ticks_msec() < until and _app._office != null and not _app._office.people_in():
		await get_tree().process_frame
	_check(_app._office != null and _app._office.people_in(), "opened " + kind)
	if _app._office == null:
		return
	_check(WorldTheme.layout_ref(Feed.office()) == Library.VENUES[kind].ref, "actual layout " + kind)
	_check(_app._hud.back_to_worlds and not _app._hud.live, "local visit " + kind)
	if kind == "skyline":
		_check(Feed.office().name == "Night Owls" and Feed.person(Feed.snapshot.viewer.person).name == "Jazz", "restored both names")
	if Bench.args.has("gallery-tour"):
		await get_tree().create_timer(2.4).timeout
		await _shot("world-" + kind)
		await _click(_app._hud._menu_btn)
		await get_tree().create_timer(0.6).timeout
		var back: Control
		for label: Label in _app._hud.find_children("*", "Label", true, false):
			if label.is_visible_in_tree() and "Back to worlds" in label.text:
				back = label.get_parent().get_parent()
				break
		_check(back != null, "menu returns from " + kind)
		if back != null:
			await _click(back)
		else:
			_app._leave_office()
	else:
		_app._leave_office()
	await _frames()
	_check(_app._gallery != null and _app._gallery.selected == kind, "return to " + kind)


func _press(id: String) -> void:
	await _frames()
	var b := _app.find_child(id, true, false) as Button
	_check(b != null and not b.disabled and b.is_visible_in_tree(), "can press " + id)
	if b != null and not b.disabled:
		if DisplayServer.get_name() == "headless" and not Bench.args.has("gallery-pointer"):
			b.pressed.emit()
		else:
			await _click(b)
	await _frames()


## Send real mouse events through the viewport, including hit-testing and scroll clipping.
## The moving targets are placed in _process, so aim after the layout pass.
func _click(b: Control) -> void:
	var parent := b.get_parent()
	while parent != null:
		if parent is ScrollContainer:
			parent.ensure_control_visible(b)
			await _frames()
		parent = parent.get_parent()
	var at := b.get_global_rect().get_center()
	var vp := get_viewport()
	var over := vp.get_visible_rect().has_point(at)
	_check(over, "%s centre %s is on screen %s" % [b.name, at, vp.get_visible_rect()])
	if not over:
		return
	var motion := InputEventMouseMotion.new()
	motion.position = at
	motion.global_position = at
	vp.push_input(motion, true)
	var hover := vp.gui_get_hovered_control()
	_check(hover == b or (hover != null and b.is_ancestor_of(hover)),
		"%s can receive clicks at %s (hovered %s)" % [b.name, at, hover])
	for down in [true, false]:
		var ev := InputEventMouseButton.new()
		ev.position = at
		ev.global_position = at
		ev.button_index = MOUSE_BUTTON_LEFT
		ev.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
		ev.pressed = down
		vp.push_input(ev, true)


func _frames() -> void:
	for j in 5:
		await get_tree().process_frame


func _shot(key: String) -> void:
	if _photos.is_empty() or DisplayServer.get_name() == "headless":
		return
	await _frames()
	await get_tree().create_timer(0.48).timeout
	RenderingServer.force_draw()
	var path := _photos + "-" + key + ".webp"
	var pic := get_viewport().get_texture().get_image()
	_check(pic.save_webp(path, true, 0.95) == OK, "capture " + key)
