extends Node
## Checks the office's small reactions: coins thrown up that fly into a person (the nearest, or the one named) and
## fall when there is nobody, the coin chime's limit (one every 45 ms), people landing all at once heard as a few (the
## landing sound at most once in 80 ms), the BONK! word, the ticker's hello lines (the
## newcomer's, with the gift), and a character's faces: the move's own, a mood for a state (idle only, or typing
## too), a reaction first, and a pack's idle face. Frames are stepped by hand (60 a second).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_reactions.tscn

const PackIndex := preload("res://app/office/pack_index.gd")
const PACK := "default"
const DT := 1.0 / 60.0

var _checks := 0
var _failed := 0


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	_coins()
	_chime()
	await _landings()
	_bonk()
	_hello_lines()
	_faces()
	print("test_reactions: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _coins() -> void:
	var fx := OfficeFx.new()
	add_child(fx)
	fx.set_process(false)
	var a := Node3D.new()
	var b := Node3D.new()
	add_child(a)
	add_child(b)
	a.global_position = Vector3(-4, 0, 0)
	b.global_position = Vector3(4, 0, 0)
	fx.people = {"a": a, "b": b}
	# a burst near b flies into b
	fx.coin_burst(Vector3(3.5, 1.0, 0), 12)
	_check(fx.coins_flying() == 12, "a burst throws its coins (got %d)" % fx.coins_flying())
	_check(fx._cto.all(func(t: Variant) -> bool: return t == b), "they go to the person nearest the burst")
	var closest := INF
	var steps := 0
	while fx.coins_flying() > 0 and steps < 240:
		fx._process(DT)
		steps += 1
		for p: Vector3 in fx._cp:
			closest = minf(closest, p.distance_to(b.global_position + Vector3(0, 1.0, 0)))
	_check(fx.coins_flying() == 0 and steps < 160, "all of them land within 2.7 s (took %d frames)" % steps)
	_check(closest < 0.6, "they reach the person's chest (closest %.2f m)" % closest)
	# one named person: a gift from a to b
	fx.coin_burst(a.global_position + Vector3(0, 0.9, 0), 5, b, 0.9)
	_check(fx._cto.all(func(t: Variant) -> bool: return t == b), "a gift's coins go to the one named, not the nearest")
	for i in 240:
		fx._process(DT)
	_check(fx.coins_flying() == 0, "the gift lands")
	# nobody to fly to: they fall and go
	fx.people = {}
	fx.coin_burst(Vector3(0, 1.0, 0), 6)
	_check(fx._cto.all(func(t: Variant) -> bool: return t == null), "with nobody in the office, coins have no one to go to")
	for i in 200:
		fx._process(DT)
	_check(fx.coins_flying() == 0, "they fall and fade")
	# a person who leaves mid-flight: their coins fall
	fx.people = {"b": b}
	fx.coin_burst(Vector3(3, 1.0, 0), 4)
	fx._process(DT)
	b.free()
	for i in 200:
		fx._process(DT)
	_check(fx.coins_flying() == 0, "coins for a person who left fall instead")
	# the most at once, and showers wait near it
	fx.people = {"a": a}
	fx.coin_burst(Vector3.ZERO, 400)
	_check(fx.coins_flying() == OfficeFx.MAX_COINS, "at most %d coins at once (got %d)" % [OfficeFx.MAX_COINS, fx.coins_flying()])
	fx.coin_rain(Vector3(0, 9, 0), 14)
	_check(fx.coins_flying() == OfficeFx.MAX_COINS, "a shower waits while the office is full of coins")
	fx.queue_free()
	a.queue_free()


func _chime() -> void:
	Sfx._last_chime = -1.0
	Sfx.chime()
	var first: float = Sfx._last_chime
	Sfx.chime()
	_check(first > 0.0 and is_equal_approx(Sfx._last_chime, first), "a second chime within 45 ms is skipped")


## Sixteen people who drop in together as a club opens: their landing is heard at most once in 80 ms, not sixteen
## times on top of each other (that was the loudest moment of a visit).
func _landings() -> void:
	var was := Sfx.on
	Sfx.on = true
	var heard: Array[String] = []
	var hear := func(n: String) -> void: heard.append(n)
	Sfx.played.connect(hear)
	await get_tree().create_timer(0.1).timeout
	for i in 16:
		Sfx.play("drop", randf_range(0.85, 1.15))
	_check(heard.size() == 1, "16 landings at once are heard once (%d)" % heard.size())
	await get_tree().create_timer(0.1).timeout
	Sfx.play("drop")
	Sfx.play("ok")
	Sfx.play("ok")
	_check(heard == ["drop", "drop", "ok", "ok"], "and again 80 ms later; other sounds as often as they come (%s)" % [heard])
	Sfx.played.disconnect(hear)
	Sfx.on = was
	for p in Sfx._players:   # (nothing kept at the end: the test quits without AppQuit)
		p.stop()
		p.stream = null
	Sfx._streams.clear()


func _bonk() -> void:
	var cam := Camera3D.new()
	add_child(cam)
	cam.position = Vector3(0, 2, 8)
	cam.current = true
	var who := Node3D.new()
	add_child(who)
	var ft := FloatText.new()
	add_child(ft)
	ft.bonk(who, 1.5)
	var it: Dictionary = ft._items.back()
	_check(String(it["kind"]) == "bonk" and is_equal_approx(float(it["life"]), 1.2), "BONK! lasts 1.2 s")
	var l := it["node"] as Label
	_check(l != null and l.text == "BONK!", "it says BONK!")
	ft._process(0.2)   # k = 1/6: swelling
	_check(l.scale.x > 1.4, "it swells in its first third (scale %.2f)" % l.scale.x)
	ft._process(0.5)
	_check(is_equal_approx(l.scale.x, 1.0), "then it is back to its size")
	ft._process(0.6)
	_check(ft._items.is_empty(), "and it goes")
	ft.queue_free()
	who.queue_free()
	cam.queue_free()


func _hello_lines() -> void:
	var t := Ticker.new()
	add_child(t)
	OfficeActions.local = true
	t.add_event({"kind": "hello", "actor": "alice", "targets": ["bob"], "at": "2030-01-07T09:00:00Z",
		"text": "Alice said hello to Bob", "score": {"person": "bob", "coins": 5, "rule": "hello"}}, true)
	var line := _text(t.get_child(0))
	_check(line.contains("Bob") and line.contains("👋 welcome gift from " + WorldWords.name_in("Alice")) and line.contains("+5"),
		"a hello with a gift: the newcomer's line, with the coins (got %s)" % line)
	t.add_event({"kind": "hello", "actor": "alice", "targets": ["bob"], "at": "2030-01-07T09:00:00Z",
		"text": "Alice said hello to Bob", "score": {"person": "bob", "coins": 0, "rule": "hello"}}, true)
	line = _text(t.get_child(1))
	_check(line.contains("Bob") and line.contains("👋 " + WorldWords.name_in("Alice") + " said hello") and not line.contains("+"),
		"a hello with no gift: \"said hello\", no coins (got %s)" % line)
	t.queue_free()


func _faces() -> void:
	var dir := PackIndex.pack_dir(PACK)
	var def := PackIndex.character(PACK, "bot-mint")
	var c := OfficeCharacter.new()
	add_child(c)
	c.set_process(false)
	_check(c.setup({"id": "alice", "avatar": {"cast": "default:bot-mint"}}, def, dir), "a character loads")
	c.play("idle")
	_check(c.expression == "neutral", "idle: the move's own face (got %s)" % c.expression)
	c.set_mood("happy")
	_check(c.expression == "happy", "a mood shows while idle (got %s)" % c.expression)
	c.play("stype")
	_check(c.expression == "focus", "typing: the move's face, not an idle mood (got %s)" % c.expression)
	c.set_mood("tired", true)
	_check(c.expression == "tired", "a long wait's mood shows while typing too (got %s)" % c.expression)
	c.play("idle")
	c.set_expression("surprised", true, 0.3)
	c.set_mood("happy")
	_check(c.expression == "surprised", "a reaction comes before the mood (got %s)" % c.expression)
	c._face(0.31)
	_check(c.expression == "happy", "after it, the mood again (got %s)" % c.expression)
	c.set_mood("")
	_check(c.expression == "neutral", "no mood: the move's face (got %s)" % c.expression)
	c.queue_free()
	# a pack's idle face
	var calm := def.duplicate()
	calm["idle_face"] = "content"
	var d := OfficeCharacter.new()
	add_child(d)
	d.set_process(false)
	d.setup({"id": "bob", "avatar": {"cast": "default:bot-mint"}}, calm, dir)
	d.play("walk")
	d.play("idle")
	_check(d.expression == "content", "a character with idle_face content smiles while idle (got %s)" % d.expression)
	_check(String(OfficeCharacter.MOVE_FACE["idle"]) == "neutral", "the default faces stay as they are")
	d.queue_free()


func _text(n: Node) -> String:
	var out := PackedStringArray()
	for l: Node in n.find_children("*", "Label", true, false):
		out.append((l as Label).text)
	return " ".join(out)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL: " + what)
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok: " + what)
