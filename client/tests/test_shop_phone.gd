extends Node
## Checks the shop on a phone (ShopPanel, TryStage).
## - The close button is in the top right corner, a 44-point square as in every other panel, and the stage's reset is on
##   its picture: upright, with a notch, held sideways, also for a person with a long name. Before, the corner held the
##   reset, and the close sign was in the middle of the screen. On a computer both stay where they were.
## - The person fills the height of the stage's picture, each kind of body the app has (a club's robot, a child and the
##   teacher of the class, an office robot, a pet). The tallest hat, the wings, a cape and a flag on its pole are in the
##   picture, standing and while they jump, and so is a celebration. The picture has the screen's own pixels. On a
##   computer the camera and the picture are as they were.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_shop_phone.tscn      (TEST_VERBOSE=1 prints every check)

const PackIndex := preload("res://app/office/pack_index.gd")
const LONG_NAME := "Maximiliana-Alexandra Featherstonehaugh"
## [what, size in points, held sideways, the safe area's insets (left, top, right, bottom)]
const SCREENS := [["a phone (412 x 915)", Vector2i(412, 915), false, Vector4.ZERO],
	["a phone with a notch (412 x 915)", Vector2i(412, 915), false, Vector4(0, 47, 0, 34)],
	["a small phone (360 x 780)", Vector2i(360, 780), false, Vector4.ZERO],
	["a phone held sideways (844 x 390)", Vector2i(844, 390), true, Vector4(47, 0, 47, 21)],
	["a small phone held sideways (780 x 360)", Vector2i(780, 360), true, Vector4.ZERO]]
const BODIES := ["athletes:player-bot", "classmates:student-bow", "classmates:teacher", "default:bot-sky", "default:corgi"]
## The stage's box on those screens (points), and how much of its height a standing person takes at least.
const BOXES := [[Vector2i(392, 156), 0.56], [Vector2i(340, 110), 0.56], [Vector2i(325, 229), 0.56]]
const DENSE := 2   ## the test's phone has two pixels a point

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _corners := {}   ## mesh: some of its corners (_some_of)
## The school's two packs (the classroom and the class) are not in every build: the open mirror leaves them out.
var _school := PackIndex.has_pack("school") and PackIndex.has_pack("classmates")
## BODIES of this build: the class's two only with the school (_school).
var _bodies: Array = BODIES.filter(func(c: String) -> bool: return _school or not c.begins_with("classmates:"))


func _ready() -> void:
	OfficeActions.local = true
	if not _school:
		print("test_shop_phone: the school's packs are not in this build (the open mirror leaves them out): its feed and the class's two bodies not checked")
	await _buttons("res://demo/soccer.json", SCREENS)
	for feed: String in ["res://demo/padel_feed.json"] + (["res://demo/school.json"] if _school else []):
		await _buttons(feed, [SCREENS[2], SCREENS[4]])
	await _stage()
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	print("test_shop_phone: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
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


# --- the close button and the reset --------------------------------------------------------------------------------

func _buttons(feed: String, screens: Array) -> void:
	_check(Feed.load_file(feed) == OK, "%s loads" % feed)
	var office := Office.new()   # its people only: it is not in the tree
	var one := _person("athletes:player-bot", self)
	for p: Dictionary in Feed.snapshot["people"]:
		if String(p.get("kind", "human")) == "human":
			p["name"] = LONG_NAME
		office.characters[String(p["id"])] = one
	var me := OfficeActions.me()
	var other := ""
	for p: Dictionary in Feed.shown_people():
		if String(p["id"]) != me and String(p.get("kind", "human")) == "human" and other.is_empty():
			other = String(p["id"])
	var hud := Hud.new()
	hud.office = office
	for sc: Array in screens:
		for who: String in [me, other]:
			var what := "%s, %s, %s" % [feed.get_file().get_basename(), sc[0], "oneself" if who == me else "someone else"]
			var vp := SubViewport.new()
			vp.size = sc[1]
			add_child(vp)
			Layout.insets = sc[3]
			Layout.force(true, bool(sc[2]))
			var shop := ShopPanel.new()
			shop.hud = hud
			shop.setup(who)
			vp.add_child(shop)
			await _frames(4)
			_check(shop._who == who and shop._people.item_count > 1, "%s: the stage shows them" % what)
			_corner(what, shop, sc[1], sc[3])
			var turned := Vector2i((sc[1] as Vector2i).y, (sc[1] as Vector2i).x)
			vp.size = turned
			Layout.insets = Vector4.ZERO
			Layout.force(true, not bool(sc[2]))
			await _frames(4)
			_corner(what + ", turned", shop, turned, Vector4.ZERO)
			vp.queue_free()
			await _frames(1)
	hud.office = null
	hud.free()
	one.queue_free()
	office.free()


func _corner(what: String, shop: ShopPanel, size: Vector2i, ins: Vector4) -> void:
	var x := shop._x.get_global_rect()
	var corner := Vector2(size.x - ins.z, ins.y)
	_check(x.size.x >= 44.0 and x.size.y >= 44.0 and corner.x - x.end.x >= 0.0 and corner.x - x.end.x <= 14.0
		and x.position.y - corner.y >= 0.0 and x.position.y - corner.y <= 14.0,
		"%s: the close button is in the top right corner, 44 points or more (%s)" % [what, x])
	var other := Sheet.new()
	other._x = Button.new()
	Sheet._square(other._x)
	_check((shop._x.get_theme_stylebox("normal") as StyleBoxFlat).bg_color == (other._x.get_theme_stylebox("normal") as StyleBoxFlat).bg_color
		and shop._x.text == "×", "%s: it looks as in every panel" % what)
	other._x.free()
	other.free()
	var pic := shop._stage.get_global_rect()
	var reset := shop._reset.get_global_rect()
	_check(pic.encloses(reset) and reset.size.x >= 44.0 and reset.size.y >= 44.0 and reset.position.x > pic.get_center().x + 22.0,
		"%s: the reset is on the stage's picture, beside the person (%s in %s)" % [what, reset, pic])
	var over := shop.find_children("*", "BaseButton", true, false).filter(func(b: BaseButton) -> bool:
		return b != shop._x and b.is_visible_in_tree() and b.get_global_rect().intersects(x))
	_check(over.is_empty(), "%s: no other button under the close button (%s)" % [what, over])


# --- the stage's picture -------------------------------------------------------------------------------------------

## A character as the office has it, for the stage to copy.
func _person(cast: String, at: Node) -> OfficeCharacter:
	var pack := cast.get_slice(":", 0)
	var def := PackIndex.character(pack, cast.get_slice(":", 1))
	var dir := PackIndex.pack_dir(pack)
	var c := OfficeCharacter.new()
	at.add_child(c)
	c.setup({"id": cast, "name": "Somebody"}, def, dir, load(dir.path_join(String(def["model"]))) as PackedScene, false)
	return c


func _stage() -> void:
	_check(Feed.load_file("res://demo/soccer.json") == OK, "the soccer club's feed loads")
	Engine.time_scale = 5.0   # (an emote takes up to 3.2 s)
	var office := Office.new()
	for cast: String in _bodies:
		office.characters[cast] = _person(cast, self)
	for box: Array in BOXES:
		var points: Vector2i = box[0]
		var vp := SubViewport.new()
		vp.size = points * DENSE
		vp.size_2d_override = points
		vp.size_2d_override_stretch = true
		add_child(vp)
		Layout.force(true, points.x < 330)
		var stage := TryStage.new()
		vp.add_child(stage)
		stage.size = points
		await _frames(2)
		_check(stage._vp.size == points * DENSE, "%s points: the picture has the screen's pixels (%s)" % [points, stage._vp.size])
		for cast: String in _bodies if box == BOXES[0] else _bodies.slice(0, 1):
			await _fills(stage, office, cast, float(box[1]))
		vp.queue_free()
	Engine.time_scale = 1.0
	Layout.force(false)
	var flat := SubViewport.new()
	flat.size = Vector2i(800, 800)
	add_child(flat)
	var there := TryStage.new()
	flat.add_child(there)
	there.size = Vector2(540, 600)
	there.show_person(BODIES[0], office, {}, {})
	await _frames(3)
	var cam := there._cam
	_check(there._vp.size == Vector2i(540, 600) and cam.position.is_equal_approx(TryStage.CAM_TARGET + Vector3(0, 0.55, 1).normalized() * 5.6)
		and is_equal_approx(cam.fov, 32.0), "on a computer the camera and the picture are as they were (%s, %s)" % [cam.position, there._vp.size])
	flat.queue_free()
	for c: Node in office.characters.values():
		c.queue_free()
	office.free()
	await _frames(1)


const CATALOG := {"hat": {"item": "default:wizard-hat"}, "wings": {"item": "default:wings"}, "cape": {"item": "default:flag-cape"},
	"pole": {"item": "default:flag-pole"}}

func _fills(stage: TryStage, office: Office, cast: String, least: float) -> void:
	var what := "%s, %s points" % [cast.get_slice(":", 1), Vector2i(stage.size)]
	stage.show_person(cast, office, {}, CATALOG)
	await _rest(stage)
	var c := stage.character
	var body := _box(stage, [c.global_transform * Vector3.ZERO, c.global_transform * Vector3(0, c.head_top(), 0)])
	_check(cast.ends_with("corgi") or body.size.y / stage._vp.size.y >= least,
		"%s: they fill the picture's height (%.0f %% of it)" % [what, 100.0 * body.size.y / stage._vp.size.y])
	_inside(what + ", standing", stage, _points(c))
	for worn: Dictionary in [{"hat": "hat", "back": "wings"}, {"back": "cape"}, {"back": "pole"}]:
		stage.dress(worn, CATALOG)
		await _rest(stage)
		var dressed := "%s in %s" % [what, ", ".join(worn.values())]
		_inside(dressed, stage, _points(c))
		for e: String in ["cheer", "dance"] if worn.has("hat") else (["dance"] if worn["back"] == "pole" else []):
			stage.emote(e)
			var out := 0.0
			while stage._acts > 0.0:
				await _frames(1)
				out = maxf(out, _outside(stage, _points(c)))
			_check(out == 0.0, "%s: all in the picture while they %s (%.1f points outside)" % [dressed, e, out])
	stage.dress({}, CATALOG)
	stage.try_item({"item": "default:rk-basic"})   # a racket stands beside them
	await _rest(stage)
	var beside := PackedVector3Array()
	for m: MeshInstance3D in stage._side.find_children("*", "MeshInstance3D", true, false):
		for v in _some_of(m.mesh):
			beside.append(m.global_transform * v)
	_check(not beside.is_empty(), "%s: a racket stands beside them" % what)
	_inside(what + " and a racket", stage, beside)
	stage._set_side("")
	if cast == BODIES[0]:
		for act: String in Celebrate.ACTS:
			stage.celebrate_with(act)
			var out := 0.0
			while not stage._act.is_empty():
				await _frames(1)
				out = maxf(out, _outside(stage, _points(c)))
			_check(out == 0.0, "%s: all in the picture through the %s (%.1f points outside)" % [what, act, out])


func _rest(stage: TryStage) -> void:
	while stage._acts > 0.0:
		await _frames(1)
	for i in 400:
		await _frames(1)
		if absf(float(stage._from["dist"]) - float(stage._goal["dist"])) < 0.01:
			return


## What shows of a character now (global): the top of their head, and points all over what they wear (not what hangs
## through the stage's floor, as a cape made for tall people does on a short one).
func _points(c: OfficeCharacter) -> PackedVector3Array:
	var out := PackedVector3Array()
	var sk := c.skeleton
	var i := sk.find_bone("body")
	var rest := sk.get_bone_global_rest(i)
	out.append(sk.global_transform * (sk.get_bone_global_pose(i) * (rest.affine_inverse()
		* (Wear._chain(sk, c.model).affine_inverse() * Vector3(0, c.head_top(), 0)))))
	for slot: String in ["hat", "back"]:
		var n: Variant = c.get_meta("worn_" + slot) if c.has_meta("worn_" + slot) else null
		if n is Node3D:
			for m: MeshInstance3D in (n as Node3D).find_children("*", "MeshInstance3D", true, false):
				for v in _some_of(m.mesh):
					var at := m.global_transform * v
					if at.y > 0.0:
						out.append(at)
	return out


## Every seventh corner of a mesh's triangles.
func _some_of(mesh: Mesh) -> PackedVector3Array:
	if not _corners.has(mesh):
		var all := mesh.get_faces()
		var some := PackedVector3Array()
		for k in range(0, all.size(), 7):
			some.append(all[k])
		_corners[mesh] = some
	return _corners[mesh]


## How far the farthest of these points is outside the picture (points; a pixel does not count).
static func _outside(stage: TryStage, pts: PackedVector3Array) -> float:
	var screen := Rect2(Vector2.ZERO, stage._vp.size)
	var most := 0.0
	for p in pts:
		var at := stage._cam.unproject_position(p)
		most = maxf(most, at.distance_to(at.clamp(screen.position, screen.end)) - 1.0)
	return most / DENSE


func _inside(what: String, stage: TryStage, pts: PackedVector3Array) -> void:
	var out := _outside(stage, pts)
	_check(out == 0.0, "%s: all in the picture (%.1f points outside)" % [what, out])


static func _box(stage: TryStage, pts: Array) -> Rect2:
	var r := Rect2(stage._cam.unproject_position(pts[0]), Vector2.ZERO)
	for p: Vector3 in pts:
		r = r.expand(stage._cam.unproject_position(p))
	return r
