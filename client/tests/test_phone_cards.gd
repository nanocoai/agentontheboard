extends Node
## Checks what a person with a phone has to see beside the cards.
## - A person the camera follows stands in the middle of the part of the screen that the HUD's cards and an open card
##   leave free (WorldCamera._person_frame, HudRoom.around_person, CameraFit.clearing and stand): in the soccer club, the
##   padel club and the class, with their card open, grown ("why?") and closed (Follow), on an upright phone and a small
##   one, on a phone held sideways and in a narrow window, where the card stands at the side. Before, they stood in the
##   middle of the whole screen, and on an upright phone their own card hid them. On a phone 320 wide the lower bar leaves
##   a place beside it: that is under the card too.
## - A short message keeps off the HUD's upper cards, its menu button and an open card (HudRoom.place_toasts), and the
##   view's name is no message where the view button shows it (WorldHud.say_view). Before, "Broadcast" lay over the
##   minutes of today. The app's own line (main.gd, _say) stands above the HUD's lower bar.
## The worlds' people and grounds are left out (Stage): the camera, the HUD, the cards and one person are the app's.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_phone_cards.tscn      (TEST_VERBOSE=1 prints every check)

const MainScript := preload("res://app/main.gd")
const PackIndex := preload("res://app/office/pack_index.gd")
const WORLDS := {"soccer": "res://demo/soccer.json", "padel": "res://demo/padel_feed.json", "school": "res://demo/school.json"}
## [what, size in points, held sideways, the safe area's insets (left, top, right, bottom)]
const SCREENS := [["a phone (412 x 915)", Vector2i(412, 915), false, Vector4.ZERO],
	["a phone with a notch (412 x 915)", Vector2i(412, 915), false, Vector4(0, 47, 0, 34)],
	["a small phone (360 x 780)", Vector2i(360, 780), false, Vector4.ZERO],
	["a phone held sideways (844 x 390)", Vector2i(844, 390), true, Vector4.ZERO],
	["a small phone held sideways (780 x 360)", Vector2i(780, 360), true, Vector4.ZERO],
	["a narrow window (600 x 520)", Vector2i(600, 520), true, Vector4.ZERO]]
const PILL := 26.0   ## a name pill's height (points)

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


## A sport world without its ground and its crowd.
class Stage:
	extends SportWorld

	func _ready() -> void:
		pass


func _ready() -> void:
	OfficeActions.local = true
	_clearing()
	_stand()
	for kind: String in WORLDS:
		if kind == "school" and not PackIndex.has_pack("school"):
			print("test_phone_cards: the school pack is not in this build (the open mirror leaves it out): the school not checked")
			continue
		await _world(kind)
	print("test_phone_cards: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


# --- the free part of a screen -------------------------------------------------------------------------------------

func _clearing() -> void:
	var screen := Rect2(0, 0, 400, 900)
	var tall := Vector2(80, 180)
	_check(CameraFit.clearing(screen, [], tall) == screen, "nothing in the way: the whole screen")
	var cards := [Rect2(0, 0, 250, 200), Rect2(0, 450, 400, 450)]
	_check(CameraFit.clearing(screen, cards, tall) == Rect2(0, 200, 400, 250), "between the upper cards and an open card")
	_check(CameraFit.clearing(screen, cards, tall, 5.0) == Rect2(0, 205, 400, 240), "and away from both")
	_check(CameraFit.clearing(screen, [cards[0], Rect2(0, 320, 400, 580)], tall) == Rect2(250, 0, 150, 320),
		"too low there: beside the upper cards")
	_check(CameraFit.clearing(screen, [cards[0], Rect2(0, 320, 400, 580)], Vector2(200, 180)) == Rect2(250, 0, 150, 320),
		"nowhere room enough: where the most of it fits")
	_check(CameraFit.clearing(Rect2(0, 0, 800, 400), [Rect2(450, 10, 350, 380), Rect2(0, 0, 200, 100)], tall) == Rect2(0, 100, 450, 300),
		"a card at the side: what it leaves, under the upper cards")
	_check(CameraFit.clearing(screen, [screen], tall) == screen, "nothing free: the screen itself")


func _stand() -> void:
	var dir := Vector3(0.2, 0.6, 0.77).normalized()
	for win: Rect2 in [Rect2(-0.9, 0.1, 1.8, 0.6), Rect2(0.2, -0.8, 0.7, 1.5), Rect2(-1, -1, 2, 2)]:
		for tall: float in [1.2, 2.2, 9.0]:
			var pts := CameraFit.corners([[-0.4, 0, -0.4], [0.4, tall, 0.4]])
			var to := CameraFit.stand(pts, dir, 42.0, 0.46, Vector3(0, 1, 0), 15.0, win)
			var s := CameraFit.span(pts, to, 15.0, dir, 42.0, 0.46)
			var fits := float(s["ey"]) <= win.size.y * 0.5
			var at := absf(float(s["cy"]) - win.get_center().y) if fits else absf(float(s["y1"]) - win.end.y)
			_check(absf(float(s["cx"]) - win.get_center().x) < 0.01 and at < 0.01, "%.1f m tall, in %s: %s (%s)"
				% [tall, win, "its middle" if fits else "too tall for it, so from its top down", s])


# --- a followed person and their card ------------------------------------------------------------------------------

func _world(kind: String) -> void:
	_check(Feed.load_file(WORLDS[kind]) == OK, "%s: the demo feed loads" % kind)
	var world := (load("res://app/worlds/sport_world.tscn") as PackedScene).instantiate() as Node3D
	world.set_script(Stage)
	var vp := SubViewport.new()
	add_child(vp)
	vp.add_child(world)
	var stage := world as Stage
	stage.world_kind = WorldTheme.kind_of(Feed.office())
	stage._resolve_layout(WorldTheme.layout_ref(Feed.office()))
	var who := ""
	for p: Dictionary in Feed.shown_people():
		if String(p["id"]) != OfficeActions.me() and String(p.get("kind", "human")) != "agent":
			who = String(p["id"])
			break
	var c := Athletes.make(who, Words.name_of(who), stage.people_root)
	_check(c != null, "%s: somebody to follow (%s)" % [kind, who])
	if c == null:
		vp.queue_free()
		return
	c.global_position = Vector3(3.0, 0.2, -2.0)
	stage.characters[who] = c
	var rig := stage.camera_rig
	for sc: Array in SCREENS:
		var what := "%s, %s" % [kind, sc[0]]
		vp.size = sc[1]
		Layout.insets = sc[3]
		Layout.force(true, bool(sc[2]))
		var hud := WorldTheme.hud(Feed.office())
		hud.office = stage
		vp.add_child(hud)
		rig.following = null
		rig.setup(stage.layout, stage.floors_root)
		rig._intro = 0.0
		rig._hold = true
		await _frames(3)
		rig.follow(c)
		await _frames(2)
		rig._place(0.0)
		var alone := _stands(what + ", followed", hud, rig, c, [])
		hud.open_panel("card", who)
		var card := hud._panel as PersonCard
		await _frames(1)
		_check(rig.hud_parts.size() > 0 and card.frame.position == Vector2.ZERO, "%s: the card has no place yet, the camera waits for it" % what)
		await _frames(6)
		rig._place(0.0)
		var open := _stands(what + ", their card open", hud, rig, c, [_rect(card)])
		_check(open.get_center().distance_to(alone.get_center()) > 10.0, "%s: the card moves them aside" % what)
		var low := card.frame.size.y
		card._why = true
		card._rebuild_now()
		await _frames(6)
		rig._place(0.0)
		_stands(what + ", the card %.0f points taller" % (card.frame.size.y - low), hud, rig, c, [_rect(card)])
		hud.close_panel()
		await _frames(2)
		rig._place(0.0)
		var back := _stands(what + ", the card closed", hud, rig, c, [])
		_check(back.get_center().distance_to(alone.get_center()) < 1.0, "%s: back where they stood without it" % what)
		await _messages(what, hud as WorldHud, who)
		hud.queue_free()
		await _frames(1)
	await _over_the_card("%s, a very small phone (320 x 693)" % kind, vp, stage, c)
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	vp.size = Vector2i(1440, 900)
	await _computer("%s, a computer (1440 x 900)" % kind, vp, stage, c)
	vp.queue_free()
	await _frames(1)


## On the smallest phones a person with their card open stands over it, and not in the place that the lower bar leaves.
func _over_the_card(what: String, vp: SubViewport, stage: Stage, c: OfficeCharacter) -> void:
	vp.size = Vector2i(320, 693)
	Layout.insets = Vector4.ZERO
	Layout.force(true, false)
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = stage
	vp.add_child(hud)
	var rig := stage.camera_rig
	rig.following = null
	rig.setup(stage.layout, stage.floors_root)
	rig._intro = 0.0
	rig._hold = true
	await _frames(3)
	rig.follow(c)
	hud.open_panel("card", String(c.person_id))
	await _frames(8)
	rig._place(0.0)
	var at := _box(rig, c)
	var card := _rect(hud._panel as Sheet)
	_check(Rect2(Vector2.ZERO, Vector2(vp.size)).encloses(at) and at.end.y <= card.position.y, "%s: the person over their card (%s, the card %s)"
		% [what, at, card])
	hud.queue_free()
	await _frames(1)


## A computer, as it was: the person in the middle of the screen at the layout's distance, whatever is open; a message
## under the top row, in the middle; and the view's name said beside its button.
func _computer(what: String, vp: SubViewport, stage: Stage, c: OfficeCharacter) -> void:
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = stage
	vp.add_child(hud)
	var rig := stage.camera_rig
	rig.following = null
	rig.setup(stage.layout, stage.floors_root)
	rig._intro = 0.0
	rig._hold = true
	await _frames(3)
	rig.follow(c)
	hud.open_panel("card", String(c.person_id))
	await _frames(6)
	rig._place(0.0)
	var rule: Dictionary = rig._rules.get("follow", {})
	var off: Array = rule.get("target_offset", [0, 0.9, 0])
	_check(rig._cam_t.distance_to(c.global_position + Vector3(off[0], off[1], off[2])) < 0.01
		and absf(rig.camera.global_position.distance_to(rig._cam_t) - float(rule.get("dist", 15.0))) < 0.01,
		"%s: a followed person stands in the middle of the screen, as before" % what)
	hud.close_panel()
	await _until_closed(hud)
	rig.follow(null)
	var cam := hud._camera()
	if cam.views.size() > 1:
		hud.next_view()
		await _frames(3)
		_check(hud.toasts.get_child_count() == 1, "%s: a message says the view's name" % what)
		_at_the_top(what, hud)
		cam.view("default")
	else:
		hud.toast(MESSAGES[0])
		await _frames(3)
		_at_the_top(what, hud)
	hud.queue_free()
	await _frames(1)


func _at_the_top(what: String, hud: Hud) -> void:
	var at := (hud.toasts.get_child(0) as Control).get_global_rect()
	_check(absf(at.position.y - 104.0) < 1.0 and absf(at.get_center().x - 720.0) < 1.0,
		"%s: a message stands under the top row, in the middle (%s)" % [what, at])


# --- short messages ------------------------------------------------------------------------------------------------

const MESSAGES := ["👏  Clap", "Nobody is free to show it right now."]

func _messages(what: String, hud: WorldHud, who: String) -> void:
	hud.office.camera_rig.follow(null)
	await _until_closed(hud)
	var cam := hud._camera()
	if cam.views.size() > 1:   # the padel club has one view, and no button for it
		hud.next_view()
		var shows := hud._view_btn.text.ends_with(cam.view_name())
		_check(hud.toasts.get_child_count() == (0 if shows else 1), "%s: the view button shows %s%s, and a message says it only then"
			% [what, cam.view_name(), "" if shows else " no name"])
		for t in hud.toasts.get_children():
			t.free()
		for face: String in ["🎥  View", "🎥  " + cam.view_name()]:
			hud._view_btn.text = face
			hud.say_view()
			_check(hud.toasts.get_child_count() == (1 if face == "🎥  View" else 0), "%s: the button says \"%s\": said or not" % [what, face])
			for t in hud.toasts.get_children():
				t.free()
		cam.view("default")
	for text: String in MESSAGES:
		await _says(what, hud, text, [])
	hud.open_panel("card", who)
	await _frames(6)
	var card := hud._panel as Sheet
	var left := card.frame.position.x if Layout.landscape else INF   # what a card at the side leaves
	for text: String in MESSAGES:
		if left > 290.0 or text == MESSAGES[0]:   # (a narrow window leaves too little for the long one)
			await _says(what + ", a card open", hud, text, [_rect(card)])
	hud.close_panel()
	await _until_closed(hud)
	var app: Node = MainScript.new()
	app.autostart = false
	hud.get_parent().add_child(app)
	app._hud = hud
	app._say("The game won't open now.\nTap the court to ask again.")
	await _frames(2)
	var line := (app._said as Label).get_global_rect()
	var bar := hud._bottom_plate.get_global_rect()
	_check(Rect2(Vector2.ZERO, hud.root.get_viewport_rect().size).encloses(line) and line.end.y <= bar.position.y,
		"%s: the app's own line stands above the lower bar (%s, the bar %s)" % [what, line, bar])
	app._hud = null
	app.queue_free()


func _until_closed(hud: Hud) -> void:
	for i in 120:
		if hud._panel == null:
			return
		await _frames(1)


## One message: in sight, off the upper cards, the menu button and `cards`.
func _says(what: String, hud: Hud, text: String, cards: Array) -> void:
	for c in hud.toasts.get_children():
		c.free()
	hud.toast(text)
	await _frames(3)
	var at := (hud.toasts.get_child(0) as Control).get_global_rect()
	var taken := cards.duplicate()
	for box: Control in [hud._top_left, hud._top_right, hud._bottom_right]:
		for c in box.get_children():
			if (c as Control).is_visible_in_tree():
				taken.append((c as Control).get_global_rect())
	var under := taken.filter(func(r: Rect2) -> bool: return r.intersects(at))
	_check(Rect2(Vector2.ZERO, hud.root.get_viewport_rect().size).encloses(at) and under.is_empty(),
		"%s: \"%s\" is in sight and off the cards (%s%s)" % [what, text, at, "" if under.is_empty() else ", over " + str(under)])


static func _rect(card: Sheet) -> Rect2:
	return Rect2(card.frame.position, card.frame.size)


## The followed person on the screen, from their feet to the top of their name pill: clear of the HUD and of the cards.
func _stands(what: String, hud: Hud, rig: CameraRig, c: OfficeCharacter, cards: Array) -> Rect2:
	var box := _box(rig, c)
	var screen := Rect2(Vector2.ZERO, hud.root.get_viewport_rect().size)
	var under := (HudRoom.parts(hud) + cards).filter(func(r: Rect2) -> bool: return r.intersects(box))
	_check(screen.encloses(box) and under.is_empty(), "%s: in sight from head to feet (%s%s)" % [what, box,
		"" if under.is_empty() else ", under " + str(under)])
	var d := rig.camera.global_position.distance_to(rig._cam_t)
	_check(d <= 1.8 * 15.0 + 0.1, "%s: and near (%.1f m)" % [what, d])
	return box


static func _box(rig: CameraRig, c: OfficeCharacter) -> Rect2:
	var at := c.global_position
	var h := float(c.def["height_m"])
	var box := Rect2(rig.camera.unproject_position(at), Vector2.ZERO)
	for x: float in [-0.3, 0.3]:
		for z: float in [-0.3, 0.3]:
			box = box.expand(rig.camera.unproject_position(at + Vector3(x, 0.0, z)))
			box = box.expand(rig.camera.unproject_position(at + Vector3(x, h, z)))
	return box.expand(rig.camera.unproject_position(at + Vector3(0, h + 0.25, 0)) - Vector2(0, PILL))
