extends Node
## Checks what people wear (Wear): an outfit goes on the body it is made for (the pack item's `fits`) and on no other;
## an outfit that names no one fits anyone; it sits at the body bone, moved by attach.offset; a head-covering outfit
## (`covers_head`) makes the hat step aside, also a hat put on after it, and the hat is back when the outfit comes off.
## The test adds three made-up outfits to the default pack's manifest (the cap's model stands in for theirs).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_wear.tscn

const PackIndex := preload("res://app/office/pack_index.gd")
const PACK := "default"

var _checks := 0
var _failed := 0


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	var items: Array = PackIndex.manifest(PACK)["items"]
	items.append({"id": "t-suit", "name": "Suit", "kind": "wearable", "slot": "outfit", "model": "items/cap.glb",
		"fits": ["bot-mint"], "covers_head": true, "attach": {"bone": "body", "offset": [0, -0.3, 0]}})
	items.append({"id": "t-robe", "name": "Robe", "kind": "wearable", "slot": "outfit", "model": "items/cap.glb",
		"fits": ["bot-gold"]})
	items.append({"id": "t-cape", "name": "Cape", "kind": "wearable", "slot": "outfit", "model": "items/cap.glb"})
	items.append({"id": "t-spinner", "name": "Spinner", "kind": "wearable", "slot": "hat", "model": "items/lava-lamp.glb",
		"motion": [{"node": "blob_big", "prop": "rotation.y", "wave": "line", "freq": 2.0}]})
	var cat := {"cap": {"item": "default:cap"}, "beanie": {"item": "default:beanie"}, "suit": {"item": "default:t-suit"},
		"robe": {"item": "default:t-robe"}, "cape": {"item": "default:t-cape"}}
	var mint := _char("alice", "bot-mint")
	var blue := _char("bob", "bot-blue")
	_check(mint.cast_ref() == "default:bot-mint", "a character knows its cast entry (got %s)" % mint.cast_ref())

	Wear.dress(mint, {"hat": "cap", "outfit": "suit"}, cat)
	_check(Wear.worn_ref(mint, "outfit") == "default:t-suit" and mint.has_meta("worn_outfit"),
		"an outfit goes on the body it is made for")
	var att := mint.get_meta("worn_outfit") as BoneAttachment3D
	var item := att.get_child(0) as Node3D if att != null and att.get_child_count() > 0 else null
	_check(att != null and att.bone_name == "body" and item != null and item.position.is_equal_approx(Vector3(0, -0.3, 0)),
		"it sits at the body bone, moved by attach.offset (got %s)" % (item.position if item else Vector3.INF))
	_check(not (mint.get_meta("worn_hat") as Node3D).visible, "a head-covering outfit: the hat steps aside")
	Wear.put(mint, "hat", "default:beanie")
	_check(not (mint.get_meta("worn_hat") as Node3D).visible, "a hat put on over it stays aside too")
	Wear.dress(mint, {"hat": "beanie"}, cat)
	_check(not mint.has_meta("worn_outfit") and (mint.get_meta("worn_hat") as Node3D).visible,
		"the outfit off: the hat is back")

	Wear.dress(blue, {"hat": "cap", "outfit": "suit"}, cat)
	_check(Wear.worn_ref(blue, "outfit").is_empty() and not blue.has_meta("worn_outfit"),
		"never on a body it is not made for")
	_check((blue.get_meta("worn_hat") as Node3D).visible, "so that person's hat stays on")
	_check(not Wear.fits(blue, "default:t-robe") and Wear.fits(blue, "default:t-cape"),
		"an outfit made for someone else does not fit; one that names no one fits anyone")
	Wear.dress(blue, {"hat": "cap", "outfit": "cape"}, cat)
	_check(blue.has_meta("worn_outfit") and (blue.get_meta("worn_hat") as Node3D).visible,
		"an outfit without its own headwear keeps the hat on")
	# a worn item with moving parts plays them on the wearer, in its own frame; one without has no player
	Wear.put(blue, "hat", "default:t-spinner")
	var spinner := (blue.get_meta("worn_hat") as Node3D).get_child(0) as Node3D
	var player := spinner.get_node_or_null("Motion") as ItemMotion
	_check(player != null and player.count() == 1, "a hat that moves gets its player")
	if player != null:
		player.apply(0.5)
		var blob := spinner.find_child("blob_big", true, false) as Node3D
		_check(blob != null and is_equal_approx(blob.rotation.y, 1.0), "its part turns with the clock (got %s)" % (blob.rotation.y if blob else NAN))
	Wear.put(blue, "hat", "default:cap")
	var cap := (blue.get_meta("worn_hat") as Node3D).get_child(0) as Node3D
	_check(cap.get_node_or_null("Motion") == null, "a hat that does not move gets none")
	var own_dir := mint.pack_dir
	mint.pack_dir = "res://packs/other"   # the same id in another pack is another body
	_check(not Wear.fits(mint, "default:t-suit"), "fits names cast entries of the item's own pack")
	mint.pack_dir = own_dir
	mint.queue_free()
	blue.queue_free()
	print("test_wear: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _char(id: String, cast: String) -> OfficeCharacter:
	var c := OfficeCharacter.new()
	add_child(c)
	c.set_process(false)
	var ok := c.setup({"id": id, "avatar": {"cast": "%s:%s" % [PACK, cast]}}, PackIndex.character(PACK, cast), PackIndex.pack_dir(PACK))
	_check(ok, "%s loads" % cast)
	return c


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL: " + what)
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok: " + what)
