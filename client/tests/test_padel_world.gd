extends Node
## Checks the padel world (PadelWorld, docs/worlds.md). The office's feed still makes the office: its scene, its HUD,
## its version and padel on its court. A padel club whose theme becomes soccer: the restart banner. The padel club on
## its demo feed: the padel theme makes a PadelWorld, which loads with everyone in, its signs (court 2's board) and its
## life (the match court's match); a person's name pill says their name as the HUD does (Words.name_of); the sky's sun
## stands where the sun light comes from, in the soccer club too (WorldSky); the crowd's places (people around at the
## bar and in the lounge, people active now beside the courts, the rest on the terrace) and its lines in padel; the live
## match takes its players from the crowd; a click on court 2 opens the padel game, on the shop and the board theirs;
## the world's HUD: "Padel club · 8 players", my activity only when the world counts it, the match being played.
## People who come and go during the live match: a player who leaves and comes back (a new character) is taken by the
## match again, shows once and walks off the court after it; a player whose character changes while it still drops in;
## no match at all leaves an empty court; none of it stops a script with an error. The match court's racket meets the
## ball: each build's stroke reach measured again from the clips (from the ready stance and from a run), every hit of
## the demo match placed on it, and points replayed as drawn with the racket head on the ball at each hit; every ball
## over the net passes over its tape (the rallies of the demo match's seed and 40 more, and the ball as drawn); nobody
## glides in the ready stance; the board in the replays' line-up shows the replayed point's score; the office's
## characters keep the office's path. The padel game asked for in the app while the club's people load opens once
## they are in (main.gd's open_padel, decision 98), with no options too; the sheet's note says to keep it open, and
## the app says why the game will not open when the person closes it or opens another panel (not when they leave, not
## as it opens), in lines that fit an upright phone, for about 3 s, centred, naming the court that opens the sheet
## (court 2 in the club); the office's own does the same while the office's people load (decision 100), and with them
## in it opens at once, as before.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_world.tscn      (TEST_VERBOSE=1 prints every check)

const PackIndex := preload("res://app/office/pack_index.gd")
const MainScript := preload("res://app/main.gd")
const PADEL_DEMO := "res://demo/padel_feed.json"
const OFFICE_DEMO := "res://demo/feed.json"
## The narrowest upright phone of the HUD tests (test_padel_match_hud), in points: the app's line (main.gd's _say, one
## line, its own font size on every layout) must fit with 6 points to spare on each side. The padel sheet fills it on
## the phone layout (Sheet._style: 14-point edges); its note, inside 12-point padding, wraps at the phone's font size
## (Ui.set_phone).
const PHONE_W := 360.0
const PHONE_NOTE_W := PHONE_W - 2.0 * 14.0 - 2.0 * 12.0
const PHONE_FONT := 15

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _where := ""   ## before each check's name: where a test that runs in more than one place runs now


## The script errors while it is on (a function that stopped in the middle), as test_board's.
class ScriptErrors:
	extends Logger
	var _m := Mutex.new()
	var _seen := PackedStringArray()

	func _log_error(function: String, file: String, line: int, code: String, rationale: String, _editor_notify: bool,
			error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
		if error_type != ERROR_TYPE_SCRIPT:
			return
		_m.lock()
		_seen.append("%s (%s:%d, %s)" % [rationale if not rationale.is_empty() else code, file.get_file(), line, function])
		_m.unlock()

	func _log_message(_message: String, _error: bool) -> void:
		pass

	func seen() -> PackedStringArray:
		_m.lock()
		var out := _seen.duplicate()
		_m.unlock()
		return out


func _ready() -> void:
	_office_stays()
	await _banner()
	await _soccer_sky()
	await _world()
	await _comes_back()
	await _game_waits()
	await _game_waits_last_action()
	await _game_waits_last_action(OFFICE_DEMO)
	print("test_padel_world: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", _where + what)
	elif _verbose:
		print("ok: ", _where + what)


## Waits until `cond` holds, up to `seconds`.
func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## How many pets are anywhere under `root`.
static func _pets_under(root: Node) -> int:
	var n := 0
	for c: Node in root.find_children("*", "", true, false):
		if c is OfficePet:
			n += 1
	return n


# --- the office stays the office -------------------------------------------------------------------------------------

func _office_stays() -> void:
	_check(Feed.load_file(OFFICE_DEMO) == OK, "the office's demo feed loads")
	var o := Feed.office()
	_check(WorldTheme.kind_of(o) == "office" and WorldTheme.scene_path(o) == "res://app/office/office.tscn",
		"the office's feed: the office's scene")
	var w := WorldTheme.instantiate(o)
	_check(w != null and not (w is SportWorld), "the office is no sport world")
	_check(PadelOffice.plays_in(w), "the office keeps padel on its court (the court's sign, the bubbles, the invite card)")
	w.free()
	var hud := WorldTheme.hud(o)
	_check(not (hud is WorldHud), "the office keeps the office's HUD")
	hud.free()
	_check(Hud.version_of(o) == 'default@0.1.0#{"floors":["ground"],"ref":"default:studio"}',
		"the office's version is as before (got %s)" % Hud.version_of(o))
	var soccer := SoccerWorld.new()
	_check(not PadelOffice.plays_in(soccer), "the soccer club has no padel marks")
	soccer.free()
	var padel := PadelWorld.new()
	_check(PadelOffice.plays_in(padel), "the padel club has them")
	padel.free()


# --- the banner ------------------------------------------------------------------------------------------------------

func _banner() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the padel demo feed loads")
	_check(Hud.version_of(Feed.office()).ends_with("~padel"), "the padel club's version names its world (%s)"
		% Hud.version_of(Feed.office()))
	var hud := WorldHud.new()
	add_child(hud)
	await get_tree().process_frame
	_check(not hud._newv.visible, "the padel club's HUD: no banner")
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["office"]["name"] = "Padel Friends, renamed"
	Feed.apply_snapshot(snap)
	await get_tree().process_frame
	_check(not hud._newv.visible, "a change that keeps the world: no banner")
	snap = Feed.snapshot.duplicate(true)
	snap["office"]["world"]["theme"] = "soccer"
	Feed.apply_snapshot(snap)
	await get_tree().process_frame
	_check(WorldTheme.kind_of(Feed.office()) == "soccer", "the theme is soccer now")
	_check(hud._newv.visible, "the padel club becomes a soccer club: the restart banner")
	hud.queue_free()
	await get_tree().process_frame


# --- the sky ---------------------------------------------------------------------------------------------------------

## The picture's column the sky shader shows in the direction the sun light comes from (app/office/office_sky.gdshader):
## the light shines along its -Z, so its +Z points at the sun.
static func _sky_u_at_sun(evening: EveningCycle) -> float:
	var to_sun := evening.sun.global_transform.basis.z
	var turn := float(evening.sky_mat.get_shader_parameter("hdri_rotation"))
	return fposmod(atan2(to_sun.x, -to_sun.z) / TAU + 0.5 + turn / TAU, 1.0)


## The soccer club's sky (WorldSky turns every sport world's): an evening cycle set up with the soccer ground's layout.
func _soccer_sky() -> void:
	var root := Node3D.new()
	var env := WorldEnvironment.new()
	env.name = "WorldEnvironment"
	root.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	root.add_child(sun)
	var ev := EveningCycle.new()
	ev.name = "Evening"
	root.add_child(ev)
	var floors := Node3D.new()
	root.add_child(floors)
	add_child(root)
	await get_tree().process_frame
	var l := PackIndex.layout("soccer", "soccer_stadium")
	ev.setup(l, PackIndex.pack_dir("soccer"), floors)
	var t := WorldSky.turn(ev)
	var sun_u := float(l["environment"]["hdri"]["sun"][0])
	_check(not is_nan(t), "the soccer ground's layout says where its sky's sun is")
	_check(absf(_sky_u_at_sun(ev) - sun_u) < 0.002, "the soccer club's sky: its sun where the sun light comes from (%.3f, %.3f)"
		% [_sky_u_at_sun(ev), sun_u])
	root.queue_free()
	await get_tree().process_frame


# --- the padel club on its demo feed ---------------------------------------------------------------------------------

func _world() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the padel demo feed loads again")
	var snap0: Dictionary = Feed.snapshot.duplicate(true)   # alice has a pet in the office (her avatar's companion)
	for p: Dictionary in snap0["people"]:
		if String(p["id"]) == "alice":
			(p["avatar"] as Dictionary)["companion"] = "default:robo-pup"
	(snap0["office"]["features"] as Dictionary)["idle_trips"] = false   # the club's life off: places by presence (test_padel_life)
	Feed.apply_snapshot(snap0)
	var o := Feed.office()
	_check(WorldTheme.kind_of(o) == "padel", "its world is the padel club")
	var w := WorldTheme.instantiate(o)
	_check(w is PadelWorld, "the padel theme makes the padel club's world (PadelWorld)")
	if not (w is PadelWorld):
		if w != null:
			w.free()
		return
	var world := w as PadelWorld
	var ready := [false]
	world.crowd_ready.connect(func() -> void: ready[0] = true)
	add_child(world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the club loads with its people")
	if not ready[0]:
		return
	_check(world.characters.size() == 10, "everyone is in: 8 friends and the world's 2 bots (got %d)" % world.characters.size())
	for i in 30:   # a moment for a pet to load, if one came
		await get_tree().process_frame
	_check(world.companion_of(Feed.person("alice")) == "default:robo-pup" and world.pets.is_empty() and _pets_under(world) == 0,
		"no pets in the padel club: alice's stays in the office (got %d)" % _pets_under(world))
	for id in ["alice", "bob", "gil", "hana"]:
		var c: OfficeCharacter = world.characters.get(id)
		_check(c != null and c.display_name == Words.name_of(id), "%s's name pill says their name as the HUD does (%s)"
			% [id, c.display_name if c else "-"])
	var nova: OfficeCharacter = world.characters.get("bot:nova")
	_check(nova != null and nova.display_name == "🤖 Nova", "a bot keeps its own name, with a robot")
	# its signs and its life
	_check(world.dressing != null and world.find_children("PadelTv", "", true, false).size() == 1,
		"the club's signs, with court 2's board")
	_check(world.club != null and world.club.match_view != null, "the club's life: the match court and its match")
	# the sky
	var ev := world.get_node("Evening") as EveningCycle
	var sun_u := float(world.layout["environment"]["hdri"]["sun"][0])
	_check(absf(_sky_u_at_sun(ev) - sun_u) < 0.002, "the padel club's sky: its sun where the sun light comes from (%.3f, %.3f)"
		% [_sky_u_at_sun(ev), sun_u])
	# the clicks
	_check(world.click_of("court_2") == "padel", "a click on court 2 opens the padel game")
	_check(world.click_of("shop") == "shop" and world.click_of("board") == "board", "the shop and the board open theirs")
	_check(world.click_of("court_1") == "" and world.clickable(world.room_by_id("court_1")),
		"the match court is clicked, and opens nothing in the HUD (the club takes the camera there)")
	_check(not world.clickable(world.room_by_id("lounge")), "the lounge opens nothing")
	# the live match takes its players from the crowd; the others are where their presence puts them
	var crowd := world.crowd
	var players := ["alice", "carol", "drew", "hana"]
	_check(await _until(func() -> bool: return players.all(func(id: String) -> bool: return crowd.place_of(id) == "held"), 10.0),
		"the live match takes its four players from the crowd")
	_check(players.all(func(id: String) -> bool: return not (world.characters[id] as OfficeCharacter).visible),
		"their own characters hide while they play")
	_check(crowd.place_of("bot:pixel") == "warmup" and crowd.place_of("bot:nova") == "warmup",
		"the bots warm up beside the courts")
	for id in ["bob", "eli", "fay"]:
		_check(crowd.place_of(id) == "clubhouse", "%s (around) is at the clubhouse: the lounge or the bar (%s)"
			% [id, crowd.place_of(id)])
	_check(crowd.place_of("gil") == "stands", "gil (away) is on the terrace (%s)" % crowd.place_of("gil"))
	var lines := " ".join(world.crowd_lines("clubhouse") + world.crowd_lines("warmup") + world.crowd_lines("stands"))
	_check(not lines.to_lower().contains("goal") and not lines.to_lower().contains("pitch"), "the crowd talks padel")
	# the world's HUD
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	_check(hud != null, "the padel club's HUD is the world's")
	if hud == null:
		return
	hud.office = world
	add_child(hud)
	await get_tree().process_frame
	_check(hud._mark_sub.text == "Padel club · 8 players", "the header: %s" % hud._mark_sub.text)
	_check(hud.activity_card.visible and hud._act_today.text == "42 min",
		"my activity, in a world that counts it (today: %s)" % hud._act_today.text)
	# the match being played: the card has its games and points as the court's own board has them. Before, it said only
	# "on court"
	for at: float in [40.0, 75.0, 130.0]:
		Feed._server_unix += at - (Feed.now() - Feed.parse_time(String(WorldFeed.live_match()["at"])))
		hud.refresh()
		var info: Dictionary = world.club.match_view.board_info()
		var games: Array = info["sets"][0]
		var points := "%s–%s" % [info["points"][0], info["points"][1]]
		_check(hud.match_card.visible and hud._match_head.text == "LIVE NOW" and hud._match_when.text == "%d – %d · %s" % [games[0], games[1], points],
			"the match card, %d s into the match, as the court's board: %s %s (%s, %s)" % [int(at), games, points, hud._match_head.text, hud._match_when.text])
		_check(hud._match_compact.text == "🎾 Live · %s %d – %d %s · %s" % [WorldWords.name_in("Home"), games[0], games[1], WorldWords.name_in("Away"), points],
			"its short line is padel's (%s)" % hud._match_compact.text)
	# its Watch button brings the camera to the match court, where the HUD's pill says how to go back
	var watch := hud.find_child("WatchMatch", true, false) as PadelWatchButton
	_check(watch != null and hud.match_card.is_ancestor_of(watch) and watch.is_visible_in_tree() and watch.text == "🔴  Watch live",
		"the match card has the Watch button (%s)" % (watch.text if watch != null else "none"))
	if watch != null:
		watch.pressed.emit()
		for i in 3:
			await get_tree().process_frame
		_check(world.camera_rig.room_view == "room_court_1" and world.camera_rig.frames_room() and not watch.is_visible_in_tree(),
			"it takes the camera to the match court, and waits there (%s)" % world.camera_rig.room_view)
		world.camera_rig.view_room("")
		for i in 3:
			await get_tree().process_frame
		_check(watch.is_visible_in_tree(), "with the overview the button is back")
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["office"]["world"]["activity"] = false
	Feed.apply_snapshot(snap)
	await get_tree().process_frame
	hud.refresh()
	_check(not hud.activity_card.visible, "a world that counts no activity: no activity card")
	snap = Feed.snapshot.duplicate(true)
	(snap["matches"]["world"] as Dictionary).erase("live")
	Feed.apply_snapshot(snap)
	await get_tree().process_frame
	hud.refresh()
	_check(hud.match_card.visible and hud._match_head.text == "NEXT MATCH", "no match on: the next match (%s, %s)"
		% [hud._match_head.text, hud._match_when.text])
	_check(watch != null and watch.is_visible_in_tree() and watch.text == "▶  Watch the best points",
		"and the court plays the last one's best points: the button says so (%s)" % (watch.text if watch != null else "none"))
	hud.queue_free()
	await _padel_athletes(world)
	await _racket_meets_ball(world)
	world.queue_free()
	await get_tree().process_frame


# --- the athletes in padel wear ------------------------------------------------------------------------------------

## Everyone in the padel club is an athlete in padel wear (Athletes.padel_kit: a tee with a collar, shorts,
## bare legs over white ankle socks, court shoes with smooth soles, now and then wristbands and a sweatband or a visor);
## the match court's players too, bots as well, with their rackets; their stance and strokes are padel's.
func _padel_athletes(world: PadelWorld) -> void:
	var others := PackedStringArray()
	var wear_ok := true
	var skirts := 0
	var bands := 0
	for id: String in world.characters:
		var c: OfficeCharacter = world.characters[id]
		if not Athletes.is_athlete(c):
			others.append(id)
			continue
		var kit: Dictionary = c.get_meta("athlete_kit", {})
		var club: Dictionary = c.get_meta("athlete_club", {})
		var look: Dictionary = c.get_meta("athlete_look", {})
		var sk := c.model.find_child("skirt", true, false) as Node3D
		wear_ok = wear_ok and club.has("skirt") and kit.get("ankle") == Color(Athletes.WHITE) and kit.get("socks") == look.get("skin") \
			and kit.get("studs") == kit.get("soles") and sk != null and sk.visible == bool(club["skirt"])
		skirts += 1 if bool(club.get("skirt", false)) else 0
		var hw: Variant = club.get("headwear")
		var band: Variant = c.get_meta("athlete_headwear") if c.has_meta("athlete_headwear") else null
		wear_ok = wear_ok and ((hw is Dictionary) == (band is Node3D and is_instance_valid(band)) or not Wear.worn_ref(c, "hat").is_empty())
		bands += 1 if band is Node3D else 0
	_check(others.is_empty(), "everyone in the padel club is an athlete, the bots too (not: %s)" % ", ".join(others))
	_check(wear_ok and skirts == 0, "each in padel wear: shorts, ankle socks over bare legs, court shoes, and the sweatband or visor their kit has (%d skirts)" % skirts)
	# a kit that asks for the skirt (for when people choose their outfit) shows the pack's skirt, and shorts take it off
	var sample: OfficeCharacter = null
	for id: String in world.characters:
		if Athletes.is_athlete(world.characters[id]):
			sample = world.characters[id]
			break
	var skirt_ok := sample != null
	if sample != null:
		Athletes.wear_kit(sample, {"skirt": true})
		var node := sample.model.find_child("skirt", true, false) as Node3D
		skirt_ok = node != null and node.visible
		Athletes.wear_kit(sample, {"skirt": false})
		skirt_ok = skirt_ok and not node.visible
	_check(skirt_ok, "the pack's skirt is there for a kit that asks for it, and shorts are the default")
	# the kit, as made for ids: shorts for all and some headwear among many people, and a match's wear stays the club's
	var n_skirt := 0
	var n_visor := 0
	var n_band := 0
	var n_wrist := 0
	for i in 60:
		var k := Athletes.club_kit({"id": "p%03d" % i, "avatar": {"colour": "#2e6fd8"}}, "padel")
		n_skirt += 1 if bool(k["skirt"]) else 0
		n_wrist += 1 if k.has("wrists") else 0
		if k.get("headwear") is Dictionary:
			n_visor += 1 if String(k["headwear"]["kind"]) == "visor" else 0
			n_band += 1 if String(k["headwear"]["kind"]) == "band" else 0
	_check(n_skirt == 0 and n_visor >= 10 and n_band >= 4 and n_wrist >= 15 and n_wrist <= 45,
		"padel kits for 60 people: %d skirts, %d visors, %d sweatbands, %d with wristbands" % [n_skirt, n_visor, n_band, n_wrist])
	var soccer := Athletes.club_kit({"id": "p001"}, "soccer")
	_check(not soccer.has("skirt") and not soccer.has("headwear"), "the soccer club's training kit has neither")
	# a shop hat over a kit's visor: the visor steps aside, and comes back when the hat comes off
	var wearer: OfficeCharacter = null
	for id: String in world.characters:
		var c: OfficeCharacter = world.characters[id]
		if Athletes.is_athlete(c) and c.has_meta("athlete_headwear") and Wear.worn_ref(c, "hat").is_empty():
			wearer = c
			break
	if wearer != null:
		Wear.put(wearer, "hat", "default:cap")
		var under := wearer.has_meta("athlete_headwear")
		Wear.put(wearer, "hat", "")
		_check(not under and wearer.has_meta("athlete_headwear"), "a cap goes over the kit's band (it steps aside), and it comes back after")
	else:
		_check(n_band + n_visor > 0, "(nobody here wears a kit band without a hat)")
	# the match court: its players are athletes, bots too, rackets in hand; padel's stance and strokes
	var players: Dictionary = world.club.match_view._players
	var court_ok := not players.is_empty()
	for id: String in players:
		var c: OfficeCharacter = players[id]["char"]
		court_ok = court_ok and c != null and Athletes.is_athlete(c) and players[id].get("racket") != null and bool(players[id].get("in_hand", false))
	_check(court_ok, "the match court's %d players are athletes, rackets in hand" % players.size())
	# an athlete's racket is its real size on the court (sized once the hand has its pose, a few frames in). The court
	# picks its match again every 0.5 s, and since the HUD's check above took the live match from the feed, a pick swaps
	# in the practice match's players, whose rackets are sized a few frames later: so this waits for a sized racket
	# (5 s at most), not for a number of frames
	var one_sized := func() -> bool:
		for id: String in players:
			if bool(players[id].get("sized", false)):
				return true
		return false
	await _until(one_sized, 5.0)
	var sized := 0
	var real_size := true
	for id: String in players:
		var pd: Dictionary = players[id]
		if bool(pd.get("sized", false)) and pd.get("racket") != null:
			sized += 1
			var gs := (pd["racket"] as Node3D).global_transform.basis.get_scale()
			var ts := (pd["tilt"] as Node3D).global_transform.basis.get_scale()
			real_size = real_size and absf((gs.x + gs.y + gs.z) / (ts.x + ts.y + ts.z) - 1.0) < 0.05
	_check(sized > 0 and real_size, "an athlete's racket on the court is the real size (%d sized)" % sized)
	if not players.is_empty():
		var c: OfficeCharacter = players[players.keys()[0]]["char"]
		_check(Athletes.padel_stance(c) == "padel_ready", "the ready stance is the athletes' own")
		var fh := Athletes.padel_stroke(c, "drive", -1.0)
		var bh := Athletes.padel_stroke(c, "lob", 1.0)
		var vo := Athletes.padel_stroke(c, "volley", 1.0)
		var sm := Athletes.padel_stroke(c, "smash", -1.0)
		var sv := Athletes.padel_stroke(c, "serve", 0.0)
		_check(fh["act"] == "forehand" and bh["act"] == "backhand" and vo["act"] == "volley" and sm["act"] == "smash"
			and sv["act"] == "forehand" and is_equal_approx(float(fh["lead"]), 0.3) and is_equal_approx(float(sm["lead"]), 0.38),
			"strokes: a forehand on the racket's side (the right: -X), a backhand across, a volley, a smash, a serve a forehand, each started to meet the ball")
		var held: Array[String] = []
		for id: String in players:
			var rk: Variant = players[id].get("racket")
			var att := (rk as Node3D).get_parent() as BoneAttachment3D if rk is Node3D else null
			held.append(att.bone_name if att != null else "-")
		var reach: Dictionary = Athletes.RACKET_REACH["%s:%s" % [Athletes.PACK, Athletes.BUILD_CAST["mid"]]]
		_check(String(c.info.get("racketHand", "")) == "right" and Athletes.racket_bone(c) == "cards"
			and Athletes.racket_side(c) == -1.0 and not held.is_empty()
			and held.count("cards") == held.size() and (reach["forehand"] as Vector3).x < -0.2
			and (reach["backhand"] as Vector3).x > 0.2 and (reach["smash"] as Vector3).y > 1.0,
			("an athlete holds the racket in the right hand, as its bake says (face.json racketHand, the hand its racket "
			+ "moves are mirrored for; the prop arm's bone: %s): its forehand meets the ball on the right, its backhand on "
			+ "the left, its smash over the head") % ", ".join(held))
		var r: PadelRally = null
		for i in world.club.match_view.tl.moments.size():
			if String(world.club.match_view.tl.moments[i].get("kind", "")) == "point":
				r = world.club.match_view._rally(i)
				if r.ok and not r.hits.is_empty():
					break
		var strokes_ok := r != null and r.ok
		if strokes_ok:
			for h: Dictionary in r.hits:
				var sw: Dictionary = world.club.match_view._stroke(r, h)
				strokes_ok = strokes_ok and not sw.is_empty() and String(sw["act"]) in ["forehand", "backhand", "volley", "smash"]
		_check(strokes_ok, "every hit of a rally is one of the athletes' strokes")
		# the club's demo match, every rally: a forehand or a backhand by the side the ball comes from, so both
		var acts := {}
		var mv: ClubMatch = world.club.match_view
		for i in mv.tl.moments.size():
			if String(mv.tl.moments[i].get("kind", "")) != "point":
				continue
			var rr: PadelRally = mv._rally(i)
			if not rr.ok:
				continue
			for h: Dictionary in rr.hits:
				var a := String(mv._stroke(rr, h).get("act", "?"))
				acts[a] = int(acts.get(a, 0)) + 1
		var fhs := int(acts.get("forehand", 0))
		var bhs := int(acts.get("backhand", 0))
		_check(fhs + bhs > 100 and mini(fhs, bhs) >= (fhs + bhs) / 4 and int(acts.get("volley", 0)) > 0
			and int(acts.get("smash", 0)) > 0, "the demo match's strokes: forehands and backhands both, by where the ball comes from, and volleys and smashes (%s)" % acts)
	var holder := Node3D.new()
	world.add_child(holder)
	var ob := SoccerMatchView.make_cast("default:bot-sky", "bot:office", "Office", holder)
	var office_acts := {}
	if ob != null:
		for kind in ["serve", "drive", "lob", "volley", "smash", "ps"]:
			for side in [-1.0, 1.0]:
				office_acts[String(Athletes.padel_stroke(ob, kind, side)["act"])] = true
	_check(ob != null and Athletes.padel_stance(ob) == "pongready" and office_acts.keys() == ["pong"],
		"an office character keeps the office's stance and plays its pong for every hit, a smash too (got %s)" % [office_acts.keys()])
	# each stroke's clip meets the ball at the hit: the act plays the whole clip, and the racket reaches the ball inside it
	# (the padel game starts the stroke at the hit, paced so the ball is met as soon as the pong's would be)
	var meets: Array[String] = []
	if not players.is_empty() and ob != null:
		var ath: OfficeCharacter = players[players.keys()[0]]["char"]
		for who: OfficeCharacter in [ath, ob]:
			for kind in ["serve", "drive", "lob", "volley", "smash"]:
				for side in [-1.0, 1.0]:
					var sw := Athletes.padel_stroke(who, kind, side)
					var clip: Dictionary = (who.info.get("clips", {}) as Dictionary).get(String(sw["act"]), {})
					var length := float(clip.get("duration", 0.0)) / maxf(float(clip.get("timeScale", 1.0)), 0.01)
					var k := maxf(1.0, float(sw["lead"]) / float(Athletes.OFFICE_STROKES["pong"][1]))
					var ok := (who.moves.has(String(sw["act"])) and length > 0.0 and float(sw["secs"]) >= length - 0.02
						and float(sw["lead"]) < float(sw["secs"]) and is_equal_approx(float(sw["lead"]) / k, 0.12)
						and float(sw["secs"]) / k > float(sw["lead"]) / k)
					if not ok:
						meets.append("%s %s: %s (clip %.2f s)" % [who.person_id, kind, sw, length])
	_check(not players.is_empty() and ob != null and meets.is_empty(),
		"every stroke's clip meets the ball at the hit (%s)" % ("ok" if meets.is_empty() else "; ".join(meets)))
	# someone the club does not show (the game can open before the club's people are made): an athlete all the same, in
	# the padel game and in its cards' pictures (PadelView.make_character)
	var some_id: String = world.characters.keys()[0]
	var shown: OfficeCharacter = world.characters[some_id]
	world.characters.erase(some_id)
	var unseen := PadelView.make_character(some_id, world, holder)
	world.characters[some_id] = shown
	_check(unseen != null and Athletes.is_athlete(unseen), "the padel game draws a person the club does not show as an athlete too")
	holder.queue_free()
	# the padel game opened in the club: its two players are the club's athletes; they wait in their ready stance and
	# play their own strokes (the game swings at the hit, so a stroke plays quicker: its racket meets the ball on time)
	var g := PadelGame.new()
	g.office = world
	add_child(g)
	g.set_process(false)
	g.open({"mode": "demo", "seed": 3})
	var both := g.view.players.size() == 2
	for d: Dictionary in g.view.players:
		both = both and d.char != null and Athletes.is_athlete(d.char)
	_check(both, "the padel game's players are the club's athletes")
	var acts := {}
	var bases := {}
	var own_path := true   # the game's characters: never held still, their clips run by themselves (as the office's)
	g.sim.skip_intro()
	for i in 600:   # a minute of play, 0.1 s a step
		g._process(0.1)
		for d: Dictionary in g.view.players:
			var pc: OfficeCharacter = d.char
			if pc != null:
				if not pc.act.is_empty():
					acts[pc.act] = true
				bases[pc.base_move] = true
				own_path = own_path and pc.still == 0.0 and (pc.life == null or pc.life.damp == 0.0) \
					and pc.anim_tree.callback_mode_process != AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
		if i % 10 == 9:
			await get_tree().process_frame
		if acts.has("forehand") and acts.has("backhand") and bases.has("padel_ready"):
			break
	_check(bases.has("padel_ready"), "they wait in the athletes' ready stance (%s)" % ", ".join(bases.keys()))
	_check((acts.has("forehand") or acts.has("backhand")) and not acts.has("pong"),
		"they hit with forehands and backhands, not the office's pong (%s)" % ", ".join(acts.keys()))
	_check(own_path, "the padel game's players take the office's path: never held still, their clips run by themselves (the match court alone steps its players')")
	g.queue_free()
	await get_tree().process_frame


# --- the racket meets the ball on the match court ---------------------------------------------------------------------

const REACH_STEP := 1.0 / 300.0   ## every stroke's lead is a whole number of these steps

## The match court's hitters meet the ball with their racket (ClubMatch._meet_ball: each stands their stroke's reach
## from the contact, Athletes.RACKET_REACH): the reach measured again from the clips; every hit of the demo match as
## its rallies place it; points replayed as drawn, with the drawn racket head on the drawn ball; the ball over the net;
## the ready stance and the board as the replays play; and the office's path.
func _racket_meets_ball(world: PadelWorld) -> void:
	var mv: ClubMatch = world.club.match_view
	if mv.tl == null or mv._players.is_empty():
		_check(false, "the match court has a match to measure (%d players)" % mv._players.size())
		return
	await _reach_again(mv)
	_rallies_meet(mv)
	_rallies_over_net(mv)
	await _drawn_meets(mv)
	_drawn_over_net(mv)
	_office_path(world)


## Each of the pack's players' strokes (one character for every build: Athletes.BUILD_CAST), measured again from the
## clips as the club plays them: the club's racket in the hand (sized as the club sizes it, held still), its
## cross-fade (ClubMatch.fit_fade), the tree stepped as the club steps it (_animate), the stroke started in the step
## (_swing): the racket head at the stroke's lead, in the player's own frame, is the table's, from the ready stance and
## from a jog or a sprint (Athletes.padel_run) alike.
func _reach_again(mv: ClubMatch) -> void:
	var casts := {}
	for b: String in Athletes.BUILD_CAST:
		casts["%s:%s" % [Athletes.PACK, Athletes.BUILD_CAST[b]]] = true
	var rigs := {}   # cast -> the player's parts, as the club keeps a player's
	for k in 400:
		var id := "reach%d" % k
		var b := Athletes.cast_of(id)
		if rigs.has(b):
			continue
		var rig := Node3D.new()
		mv.add_child(rig)
		rig.position = mv.centre + Vector3(0, 0, 40.0)   # off the court
		var tilt := Node3D.new()
		rig.add_child(tilt)
		var c := Athletes.make(id, id, tilt)
		if c == null:
			rig.queue_free()
			break
		c.set_base("idle")
		c.anim_tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
		ClubMatch.fit_fade(c)
		c.hold_still(1.0)
		var rk := PadelRacket.make(Color.RED, Color.WHITE)
		var d := {"rig": rig, "tilt": tilt, "char": c, "racket": rk, "sized": false, "frames": 0}
		d["in_hand"] = mv._hold(rk, c, tilt)
		rigs[b] = d
		if rigs.size() == casts.size():
			break
	for f in 6:
		await get_tree().process_frame
		for b: String in rigs:
			(rigs[b]["char"] as OfficeCharacter).anim_tree.advance(1.0 / 60.0)
			mv._size_racket(rigs[b])
	var off: Array[String] = []
	var n := 0
	for b: String in rigs:
		var d: Dictionary = rigs[b]
		for act: String in Athletes.PADEL_STROKES:
			var s: Array = Athletes.PADEL_STROKES[act]
			var want: Variant = Athletes.racket_reach(d["char"], act)
			for from: String in [Athletes.padel_stance(d["char"]), Athletes.padel_run(d["char"], false),
					Athletes.padel_run(d["char"], true)]:
				var got := _reach_of(d, act, float(s[0]), float(s[1]), from)
				n += 1
				if not (want is Vector3) or got.distance_to(want) > 0.005:
					off.append("%s %s from %s: %s, the table %s" % [b, act, from, str(got.snapped(Vector3.ONE * 0.001)), str(want)])
		(d["rig"] as Node3D).queue_free()
	_check(rigs.size() == casts.size() and n == 12 * casts.size() and off.is_empty(),
		"each player's stroke has its racket head where the club stands it to the ball, from the ready stance, a jog and a sprint (Athletes.RACKET_REACH, within 5 mm: %s, %d strokes%s)"
		% [", ".join(rigs.keys()), n, "" if off.is_empty() else "; off: " + "; ".join(off)])


## The racket head `lead` into stroke `act` (its clip `secs` long), in the player's own frame, played as the club plays
## it: a second of move `from` (the ready stance, a run), then each step the tree first, the stroke started in the
## first, the character's own step (its root layer).
func _reach_of(d: Dictionary, act: String, secs: float, lead: float, from: String) -> Vector3:
	var c: OfficeCharacter = d["char"]
	var at := c.anim_tree
	c.stop_act()
	c.set_base(from)
	at.advance(0.0)
	at.advance(1.0)
	for i in 120:
		c._process(REACH_STEP)   # the root layer settles: no lean, no bob
	for f in int(round(lead / REACH_STEP)) + 1:
		at.advance(REACH_STEP)
		at.advance(0.0)
		if f == 0:
			c.do_act(act, secs, 0.0)
		c._process(REACH_STEP)
	var rk: Node3D = d["racket"]
	var w := rk.global_transform * Vector3(0, 0.30, 0)
	if bool(d.get("in_hand", false)):
		var sk := c.skeleton
		var bone := (rk.get_parent() as BoneAttachment3D).bone_name   # the racket hand's (ClubMatch._hold)
		w = sk.global_transform * sk.get_bone_global_pose(sk.find_bone(bone)) * rk.transform * Vector3(0, 0.30, 0)
	c.stop_act()
	return (d["rig"] as Node3D).global_transform.affine_inverse() * w


## Every hit of the demo match as its rallies have it: the hitter's racket head (their stroke's reach from where the
## rally stands them, square to the net) on the ball, and the hitter on their own half, inside the lines.
func _rallies_meet(mv: ClubMatch) -> void:
	var w := float(mv.court.get("width", 8.7)) * 0.5 - ClubMatch.IN_LINES + 0.001
	var l := float(mv.court.get("length", 17.4)) * 0.5 - ClubMatch.IN_LINES + 0.001
	var hits := 0
	var worst := 0.0
	var outside: Array[String] = []
	var missing: Array[String] = []
	var acts := {}
	for i in mv.tl.moments.size():
		if String(mv.tl.moments[i].get("kind", "")) != "point":
			continue
		var r: PadelRally = mv._rally(i)
		if not r.ok:
			continue
		for h: Dictionary in r.hits:
			var id := String(h["by"])
			var d: Dictionary = mv._players.get(id, {})
			var act := String(mv._stroke(r, h).get("act", ""))
			var reach: Variant = Athletes.racket_reach(d.get("char"), act)
			var t := float(h["t"])
			var stand: Variant = r.player_at(id, t)
			var ball: Variant = r.ball_at(t)
			if not (reach is Vector3 and stand is Vector3 and ball is Vector3):
				missing.append("%s at %.2f s of moment %d" % [id, t, i])
				continue
			var rv := reach as Vector3
			var home := String(d["side"]) == "home"
			var s := stand as Vector3
			var head := s + (Vector3(-rv.x, rv.y, -rv.z) if home else rv)   # a home player faces -z
			worst = maxf(worst, head.distance_to((ball as Vector3) + Vector3(0, ClubMatch.BALL_R, 0)))
			hits += 1
			acts[act] = int(acts.get(act, 0)) + 1
			var z := s.z if home else -s.z
			if absf(s.x) > w or z < ClubMatch.IN_LINES - 0.001 or z > l:
				outside.append("%s at %s" % [id, str(s)])
	_check(hits > 50 and missing.is_empty() and worst < 0.005 and acts.size() == 4,
		"every hit of the demo match stands its hitter with the racket head of their stroke on the ball (%d hits %s, at most %.4f m off%s)"
		% [hits, acts, worst, "" if missing.is_empty() else "; no reach or place: " + ", ".join(missing.slice(0, 5))])
	_check(outside.is_empty(), "every hitter stands on their own half, inside the lines (%s)" % ("ok" if outside.is_empty() else ", ".join(outside.slice(0, 5))))


## The ball passes over the net, never through it: every flight from one half to the other in the club's rallies
## (ClubMatch._rally: PadelRally.make, then _meet_ball), for the demo match's seed and 40 more, read where the ball is
## over the net (the flight's own path, Arc.at): its lowest point above the court's tape, for every kind of shot.
func _rallies_over_net(mv: ClubMatch) -> void:
	var net_h := float(mv.court.get("net_height", 0.77))
	var demo_seed := mv._seed
	var lowest := {}     # the shot -> the lowest the ball passed over the net, m
	var under: Array[String] = []
	var n := 0
	for k in 41:
		mv._seed = demo_seed if k == 0 else hash("over the net %d" % k)
		mv._rallies.clear()
		for i in mv.tl.moments.size():
			if String(mv.tl.moments[i].get("kind", "")) != "point":
				continue
			var r: PadelRally = mv._rally(i)
			for arc: PadelRally.Arc in r.arcs:
				if signf(arc.a.z) * signf(arc.b.z) >= 0.0:
					continue   # on one half, or into the net
				var lo := arc.t0
				var hi := arc.t1
				for it in 40:
					var mid := (lo + hi) * 0.5
					if signf(arc.at(mid).z) == signf(arc.a.z):
						lo = mid
					else:
						hi = mid
				var y := arc.at((lo + hi) * 0.5).y
				var shot := "?"
				for h: Dictionary in r.hits:
					if (h["at"] as Vector3).is_equal_approx(arc.a):
						shot = String(h["kind"])
				n += 1
				lowest[shot] = minf(float(lowest.get(shot, INF)), y)
				if y <= net_h and under.size() < 4:
					under.append("%s %.3f m (seed %d, moment %d)" % [shot, y, k, i])
	mv._seed = demo_seed
	mv._rallies.clear()
	var ok := n > 1000 and under.is_empty()
	var by := PackedStringArray()
	for shot: String in ["serve", "drive", "lob", "volley", "smash", "error"]:
		ok = ok and float(lowest.get(shot, -1.0)) > net_h
		by.append("%s %.3f" % [shot, float(lowest.get(shot, NAN))])
	_check(ok, "every ball over the net passes over its tape (%.3f m) with its lowest point, for every kind of shot (%d flights over the net in the rallies of the demo match's seed and 40 more; the lowest by shot: %s m%s)"
		% [net_h, n, ", ".join(by), "" if under.is_empty() else "; under: " + ", ".join(under)])


## Points of the demo match replayed as the club draws them, stepped like frames (the club's own step and its
## players') with a step landing on each hit, until every stroke has met the ball: at each hit, after the frame's
## skeleton update, the drawn racket head on the drawn ball and the hitter where the rally has them; at each step,
## nobody faster than the club's players run (MOVE_SPEED: no jumps), all on the court and their own half.
func _drawn_meets(mv: ClubMatch) -> void:
	# the points to replay (six at most): until each stroke is in three hits, the rarest stroke first
	var points: Array[int] = []
	var count := {}
	for want: String in ["smash", "volley", "backhand", "forehand"]:
		for i in mv.tl.moments.size():
			if int(count.get(want, 0)) >= 3 or points.size() >= 6:
				break
			if String(mv.tl.moments[i].get("kind", "")) != "point" or points.has(i):
				continue
			var r: PadelRally = mv._rally(i)
			var kinds := {}
			for h: Dictionary in r.hits:
				var a := String(mv._stroke(r, h).get("act", ""))
				kinds[a] = int(kinds.get(a, 0)) + 1
			if kinds.has(want):
				points.append(i)
				for a: String in kinds:
					count[a] = int(count.get(a, 0)) + int(kinds[a])
	const STEP := 1.0 / 60.0
	mv.set_process(false)
	var chars: Array[OfficeCharacter] = []
	for id: String in mv._players:
		var c: OfficeCharacter = mv._players[id]["char"]
		if c != null:
			c.set_process(false)
			chars.append(c)
	mv.mode = "replay"
	mv._replay_list = points
	mv._replay_k = 0
	mv._replay_dt = -ClubMatch.REPLAY_GAP   # as the club starts its replays: everyone to their places first
	mv._prev_i = -1
	var w := float(mv.court.get("width", 8.7)) * 0.5
	var l := float(mv.court.get("length", 17.4)) * 0.5
	var met := {}        # act -> the farthest its racket head was from the ball at a hit
	var met_n := {}      # act -> hits measured
	var stood := 0.0
	var fastest := 0.0
	var off_court := 0
	var last := {}
	var k_last := -1
	for guard in 20000:
		mv._pick_in = 1e9
		var k := mv._replay_k
		if k < k_last or points.is_empty():
			break   # back to the first point: each played once
		k_last = k
		var i := points[k]
		var r: PadelRally = mv._rally(i)
		var step := STEP
		for h: Dictionary in r.hits:
			var to_hit := float(h["t"]) - mv._replay_dt
			if to_hit > 1e-6 and to_hit <= step + 1e-9:
				step = to_hit
		mv._process(step)
		for c in chars:
			c._process(step)
		var at_hit: Array[Dictionary] = []
		if mv._replay_k == k and mv._prev_i == i:
			for h: Dictionary in r.hits:
				if absf(float(h["t"]) - mv._replay_dt) < 1e-6:
					at_hit.append(h)
		if not at_hit.is_empty():
			await get_tree().process_frame   # the skeleton's update: the racket on the hand
			await get_tree().process_frame
		for h: Dictionary in at_hit:
			var d: Dictionary = mv._players[String(h["by"])]
			var head: Vector3 = (d["racket"] as Node3D).global_transform * Vector3(0, 0.30, 0)
			var act := (d["char"] as OfficeCharacter).act
			met[act] = maxf(float(met.get(act, 0.0)), head.distance_to(mv.to_global(mv._ball.position)))
			met_n[act] = int(met_n.get(act, 0)) + 1
			var place: Vector3 = r.player_at(String(h["by"]), float(h["t"]))
			var drawn := (d["rig"] as Node3D).position - mv.centre
			stood = maxf(stood, Vector2(drawn.x - place.x, drawn.z - place.z).length())
		for id: String in mv._players:
			var d: Dictionary = mv._players[id]
			var p := (d["rig"] as Node3D).position - mv.centre
			if last.has(id) and step > 1e-4:
				fastest = maxf(fastest, p.distance_to(last[id]) / step)
			last[id] = p
			var z := p.z if String(d["side"]) == "home" else -p.z
			if mv._ball.visible and (absf(p.x) > w or absf(p.z) > l or z < -0.001):
				off_court += 1
	mv.set_process(true)
	for c in chars:
		c.set_process(true)
	mv._pick_in = 0.0
	var all_met := met.size() == 4
	for a: String in met:
		all_met = all_met and float(met[a]) <= 0.03
	var far := PackedStringArray()
	for a: String in met:
		far.append("%s %.3f m (%d hits)" % [a, float(met[a]), int(met_n[a])])
	_check(all_met, "replayed as drawn, each stroke's racket head meets the ball at the hit (within 3 cm; the farthest: %s; %d points)" % [", ".join(far), points.size()])
	_check(stood < 0.02, "each hitter is where the rally stands them at the hit, not running past it (%.3f m at most)" % stood)
	_check(fastest <= ClubMatch.MOVE_SPEED + 0.01 and off_court == 0,
		"nobody jumps: at most %.2f m/s (the club's players run at %.1f m/s at most), all on the court and their own half (%d steps off)" % [fastest, ClubMatch.MOVE_SPEED, off_court])


## Every point of the demo match replayed as the club draws it (its own _process and its players', 60 fps), from the
## replays' line-up: each time the drawn ball passes the net, its lowest point above the tape; nobody in the ready stance
## while they move (faster than a small speed: a glide; the stance waits until they are nearly planted); and the board
## in the line-up (before the first replay: _replay_dt under 0) shows the replayed point's own score, the one its replay
## starts with, as drawn and for each of the club's best points as the first replay.
func _drawn_over_net(mv: ClubMatch) -> void:
	const STEP := 1.0 / 60.0
	const SLOW := 0.8   # m/s: in the ready stance faster than this is a glide
	var net_h := float(mv.court.get("net_height", 0.77))
	var points: Array[int] = []
	for i in mv.tl.moments.size():
		if String(mv.tl.moments[i].get("kind", "")) == "point":
			points.append(i)
	# from the club's first best point, as its replays start (the match's first point has no score before it)
	var at := maxi(0, points.find(mv.tl.best_points(5)[0]))
	var order: Array[int] = []
	for j in points.size():
		order.append(points[(at + j) % points.size()])
	points = order
	mv.set_process(false)
	var chars := {}
	for id: String in mv._players:
		var c: OfficeCharacter = mv._players[id]["char"]
		if c != null:
			c.set_process(false)
			chars[id] = c
	mv.mode = "replay"
	mv._replay_list = points
	mv._replay_k = 0
	mv._replay_dt = -ClubMatch.REPLAY_GAP   # as the club starts its replays: everyone to their places first
	mv._prev_i = -1
	var over := 0
	var lowest := {}            # the shot the ball is on -> the lowest it passed over the net, m
	var low := INF
	var low_ex := ""
	var glides := 0
	var glide_max := 0.0
	var glide_ex := ""
	var line_up: Array = []     # the board's [points, sets] in the line-up (each one once)
	var first: Variant = null   # ... and as the first replay starts
	var seen := {}              # the replayed points
	var prev: Variant = null
	var prev_key := ""
	var last := {}
	var k_last := -1
	for guard in 400000:
		mv._pick_in = 1e9
		var k := mv._replay_k
		if k < k_last:
			break   # back to the first point: each replayed once
		k_last = k
		seen[k] = true
		if k == 0 and first == null:
			var bi := mv.board_info()
			var shown := [bi.get("points"), bi.get("sets")]
			if mv._replay_dt >= 0.0:
				first = shown
			elif not line_up.has(shown):
				line_up.append(shown)
		mv._process(STEP)
		for id: String in chars:
			(chars[id] as OfficeCharacter)._process(STEP)
		# the drawn ball over the net, between two frames of one point
		var key := "%d %d" % [mv._replay_k, mv._prev_i]
		var ball: Variant = (mv._ball.position - mv.centre) if mv._ball.visible else null
		if ball != null and prev != null and key == prev_key:
			var a: Vector3 = prev
			var b: Vector3 = ball
			if a.z * b.z < 0.0 and a.distance_to(b) < 2.0:
				var y := lerpf(a.y, b.y, a.z / (a.z - b.z)) - ClubMatch.BALL_R
				var shot := "?"
				for h: Dictionary in mv._rally(mv._prev_i).hits:
					if float(h["t"]) <= mv._prev_dt:
						shot = String(h["kind"])
				over += 1
				lowest[shot] = minf(float(lowest.get(shot, INF)), y)
				if y < low:
					low = y
					low_ex = "%s in moment %d at %.2f s" % [shot, mv._prev_i, mv._prev_dt]
		prev = ball
		prev_key = key
		# the ready stance once they are nearly planted
		for id: String in chars:
			var c: OfficeCharacter = chars[id]
			var p := (mv._players[id]["rig"] as Node3D).position
			if last.has(id):
				var sp := p.distance_to(last[id]) / STEP
				if c.act.is_empty() and c.move == Athletes.padel_stance(c) and sp > SLOW:
					glides += 1
					if sp > glide_max:
						glide_max = sp
						glide_ex = "; the fastest %s in moment %d at %.2f s" % [id, mv._prev_i, mv._prev_dt]
			last[id] = p
	# each best point as the first replay: the board through its line-up, against the board as its replay starts
	var older: Array[String] = []
	for i: int in mv.tl.best_points(5):
		var one: Array[int] = [i]
		mv._replay_list = one
		mv._replay_k = 0
		mv._replay_dt = 0.0
		var bi := mv.board_info()
		var want := [bi.get("points"), bi.get("sets")]
		for dt: float in [-ClubMatch.REPLAY_GAP, -1.2, -0.8, -0.4, -0.05]:
			mv._replay_dt = dt
			bi = mv.board_info()
			if [bi.get("points"), bi.get("sets")] != want and older.size() < 3:
				older.append("moment %d at %.2f s: %s, then %s" % [i, dt, str(bi.get("points")), str(want[0])])
	mv._replay_list = points
	mv._replay_k = 0
	mv._replay_dt = -ClubMatch.REPLAY_GAP
	mv._prev_i = -1
	mv.set_process(true)
	for id: String in chars:
		(chars[id] as OfficeCharacter).set_process(true)
	mv._pick_in = 0.0
	var by := PackedStringArray()
	for shot: String in lowest:
		by.append("%s %.3f" % [shot, float(lowest[shot])])
	_check(seen.size() == points.size() and over > 100 and low > net_h and lowest.has("serve") and lowest.has("drive")
			and lowest.has("volley") and lowest.has("smash"),
		"replayed as drawn, the ball passes over the net's tape (%.3f m) each time, its lowest point (%d times over the net, %d of the demo match's %d points; the lowest %.3f m, %s; by shot: %s m)"
		% [net_h, over, seen.size(), points.size(), low, low_ex, ", ".join(by)])
	_check(glides == 0, "nobody glides in the ready stance: it shows once they are nearly planted (%d player-frames in it faster than %.1f m/s, up to %.2f m/s%s)"
		% [glides, SLOW, glide_max, glide_ex])
	for shown: Array in line_up:
		if first != null and shown != first and older.size() < 4:
			older.append("drawn, moment %d: %s, then %s" % [points[0], str(shown[0]), str((first as Array)[0])])
	_check(first != null and not line_up.is_empty() and older.is_empty(),
		"the board in the replays' line-up shows the replayed point's own score, the one its replay starts with (as drawn: %s in the line-up, %s as it starts; and each of the club's 5 best points as the first replay%s)"
		% [str(line_up), str(first), "" if older.is_empty() else "; another score first: " + "; ".join(older)])


## The office keeps its own path through what the club changed: an office character is never held still (its bob, its
## breath and its head turn as ever), and an act started without `ago` counts its first frame, as it always did; a
## stroke the club starts `ago` into its clip has that frame in already.
func _office_path(world: PadelWorld) -> void:
	var holder := Node3D.new()
	world.add_child(holder)
	var ob := SoccerMatchView.make_cast("default:bot-sky", "bot:office", "Office", holder)
	if ob == null:
		_check(false, "an office character to check the office's path with")
		holder.queue_free()
		return
	_check(ob.still == 0.0 and ob.life != null and ob.life.damp == 0.0
		and ob.anim_tree.callback_mode_process != AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL,
		"an office character is not held still (bob, breath and head turn as ever) and its clips run by themselves")
	ob.do_act("pong", 0.34)
	var t0 := ob._act_t
	ob._process(0.05)
	var t1 := ob._act_t
	_check(t0 == 0.0 and is_equal_approx(t1, 0.05), "an act started without `ago` counts its first frame, as ever (%.3f, %.3f)" % [t0, t1])
	ob.do_act("pong", 0.34, 0.02)
	var c0 := ob._act_t
	ob._process(0.05)
	var c1 := ob._act_t
	ob._process(0.05)
	var c2 := ob._act_t
	_check(is_equal_approx(c0, 0.02) and is_equal_approx(c1, 0.02) and is_equal_approx(c2, 0.07),
		"a stroke started `ago` into its clip has that frame in already (%.3f, %.3f, %.3f)" % [c0, c1, c2])
	holder.queue_free()


# --- the padel game waits for the club's people -----------------------------------------------------------------------

## In the app (main.gd), the padel game asked for while the club's people load (court 2's sheet, Play) opens once they
## are in, with the last ask's options, and the app says so meanwhile: the game's arena and players are made on the
## main thread, which can freeze a first start while the club's loads fill the worker threads (decision 98). The
## office's own game waits so for the office's people too (decision 100); with them in, it opens at once, as it always
## has. A headless club or office loads all at once, in the frame it is added in: the asks come from its on_screen
## signal, after it is on screen and before its people are made.
func _game_waits() -> void:
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await get_tree().process_frame
	var asked := {}   # what the asks saw: whether everyone was in, a game, the app's note
	var hook := func(n: Node) -> void:
		if n is PadelWorld:
			(n as PadelWorld).on_screen.connect(func() -> void:
				asked["ready"] = (n as SportWorld).is_crowd_ready()
				m.open_padel({"mode": "menu"})
				m.open_padel({"mode": "demo", "seed": 3})   # asked again: the last ask counts
				asked["game"] = m._padel != null or m.get_node_or_null("PadelLayer") != null
				asked["said"] = m._said.text if m._said != null else "", CONNECT_ONE_SHOT)
	get_tree().node_added.connect(hook)
	m._open_file(PADEL_DEMO)
	get_tree().node_added.disconnect(hook)
	var world := m._office as PadelWorld
	_check(world != null and asked.get("ready") == false,
		"the padel club is on screen before its people are in: a tap can ask for the game then")
	_check(asked.get("game") == false and m._padel == null,
		"the padel game asked for then waits: no game and no players while the club's people load")
	_check(asked.get("said") == MainScript.WORLD_WAIT_SAYS, "and the app says it opens once everyone is in (%s)" % asked.get("said"))
	_check(_waits_note(m._hud), "and the padel sheet opens to say so (%s)" % m._hud.panel_kind())
	_check(await _until(func() -> bool: return m._padel != null, 5.0) and world != null and world.is_crowd_ready(),
		"once the club's people are in, the game opens by itself")
	var g: PadelGame = m._padel
	if g != null:
		_check(g.mode == "demo" and g.screen == "match", "with the last ask's options: one game (%s, %s)" % [g.mode, g.screen])
		_check(m._hud.panel_kind() == "" and not m._hud.game_waits, "and the sheet goes with its note")
		_check(m._said.modulate.a == 0.0, "and the app's line goes too: the game draws its own there")
		_check(m.find_children("PadelLayer", "", false, false).size() == 1, "one game layer")
		var athletes := g.view.players.size() == 2
		for d: Dictionary in g.view.players:
			athletes = athletes and d.char != null and Athletes.is_athlete(d.char)
		_check(athletes, "its players are the club's athletes")
		m._close_padel()
	m.queue_free()
	await get_tree().process_frame
	# the office: its own game waits for the office's people the same way; with them in, it opens at once
	var o: Node = MainScript.new()
	o.autostart = false
	add_child(o)
	await get_tree().process_frame
	var oasked := {}
	var ohook := func(n: Node) -> void:
		if n is Office:
			(n as Office).on_screen.connect(func() -> void:
				oasked["in"] = (n as Office).people_in()
				o.open_padel({"mode": "menu"})
				o.open_padel({"mode": "demo", "seed": 3})   # asked again: the last ask counts
				oasked["game"] = o._padel != null or o.get_node_or_null("PadelLayer") != null
				oasked["said"] = o._said.text if o._said != null else "", CONNECT_ONE_SHOT)
	get_tree().node_added.connect(ohook)
	o._open_file(OFFICE_DEMO)
	get_tree().node_added.disconnect(ohook)
	_check(o._office != null and not (o._office is SportWorld), "the office opens in the app")
	_check(oasked.get("in") == false and oasked.get("game") == false and o._padel == null,
		"the office's own padel game asked for before the office's people are in waits for them: no game")
	_check(oasked.get("said") == MainScript.WORLD_WAIT_SAYS and _waits_note(o._hud),
		"and the app says so, and the office's padel sheet opens to say so (%s)" % o._hud.panel_kind())
	_check(await _until(func() -> bool: return o._padel != null, 5.0) and o._office != null and o._office.people_in(),
		"once the office's people are in, the game opens by itself")
	var og: PadelGame = o._padel
	if og != null:
		_check(og.mode == "demo" and og.screen == "match" and og.view.players.size() == 2
			and o.find_children("PadelLayer", "", false, false).size() == 1,
			"with the last ask's options: one game, with its two players (%s, %s)" % [og.mode, og.screen])
		_check(o._hud.panel_kind() == "" and not o._hud.game_waits, "and the sheet goes with its note")
		o._close_padel()
	o.open_padel({"mode": "menu"})
	_check(o._padel != null and o._padel.view.players.size() == 2,
		"the office's people in: its own padel game opens at once, as always")
	if o._padel != null:
		o._close_padel()
	o._hud.open_panel("padel")
	var sheet := o._hud._panel as PadelSheet
	if sheet != null:
		(sheet.footer.get_node("Practice") as Button).pressed.emit()
	_check(sheet != null and sheet.is_closing() and o._said.text == MainScript.PADEL_SAYS
		and sheet.footer.get_node_or_null("GameWaits") == null,
		"the office's padel sheet: Practice closes it, and the app says that the game comes")
	_check(await _until(func() -> bool: return o._padel != null, 5.0), "and the game opens")
	if o._padel != null:
		o._close_padel()
	o.queue_free()
	await get_tree().process_frame


## The person's last action wins over a padel game that waits for the people, in the padel club and in the office
## (decision 100). Each is made to wait again here (its people "not in": headless, they come in the frame it is added
## in), and its waits are called as its own last loading step calls them (Office.when_in; a club's after
## crowd_ready). The sheet's own Practice keeps it open, and its note says to keep it open, past the app's line (1.6 s,
## as ever); another panel, the sheet closed (its x) or leaving drops the wait, and no game opens by itself later; on
## a close or another panel the app says, once, that the game will not open now and how to ask again (by the court
## that opens the sheet: court 2 in the club, where court 1 is the match court), in two centred lines for about 3 s;
## on leaving it says nothing. The sheet opened again by the court keeps it, a new ask's options replace the last, an
## ask with no options waits too and opens with the game's defaults, and the game opens without a word. With the people
## in, the sheet's Practice closes it and opens the game. Every line fits an upright phone.
func _game_waits_last_action(feed := PADEL_DEMO) -> void:
	var place := "office" if feed == OFFICE_DEMO else "club"
	_where = "the office: " if feed == OFFICE_DEMO else ""
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await get_tree().process_frame
	m._open_file(feed)
	var world: Office = m._office
	var hud: Hud = m._hud
	await get_tree().process_frame
	_check(world != null and hud != null and world.people_in() and m._padel == null and hud.panel_kind() == ""
		and (world is PadelWorld) == (feed == PADEL_DEMO),
		"%s, its people in, no game and no panel" % ("the padel club" if place == "club" else "open"))
	if world == null or hud == null:
		m.queue_free()
		_where = ""
		return
	var hold := func() -> void:   # the people "not in" again: an ask for the game waits
		world._built = false
	var come_in := func() -> void:   # they are in: the waits are called (as the office's last loading step calls them)
		world._built = true
		var calls: Array = world._when_in.values()
		world._when_in.clear()
		for c: Callable in calls:
			c.call()
	# the app's line when the wait is dropped, in the place's words: the court that opens the padel sheet
	var dropped := "The game won't open now.\nTap %s to ask again." % ("court 2" if place == "club" else "the court")
	# the sheet's Practice while the people load: the sheet stays open and says that the game waits, and to keep it open
	hold.call()
	hud.open_panel("padel")
	var sheet := hud._panel as PadelSheet
	(sheet.footer.get_node("Practice") as Button).pressed.emit()
	_check(m._padel == null and not sheet.is_closing() and hud.panel_kind() == "padel" and _waits_note(hud)
		and m._padel_waiting and m._padel_wait_opts.get("mode") == "menu",
		"Practice while the %s's people load: no game, the sheet stays and says it waits" % place)
	var note := _note_label(hud)
	_check(note != null and note.text == "⏳  Keep this open: the game opens once everyone is in",
		"the note says to keep the sheet open (%s)" % (note.text if note != null else "no note"))
	var lines := _lines_at(note, PHONE_NOTE_W, PHONE_FONT) if note != null else 0
	_check(note != null and note.autowrap_mode != TextServer.AUTOWRAP_OFF and lines > 0 and lines <= 2,
		"the note wraps: on an upright phone %d points wide it takes %d lines (2 at most)" % [PHONE_W, lines])
	_check(m._said.text == MainScript.WORLD_WAIT_SAYS and _said_fits(m),
		"the app's line (%s) fits an upright phone %d points wide (%d points)" % [m._said.text, PHONE_W, _said_w(m)])
	var says_s: float = await _shown_for(m)
	var gone := await _until(func() -> bool: return m._said.modulate.a == 0.0, 4.0)
	_check(gone and _waits_note(hud) and m._padel == null, "its note lasts after the app's 2 s line is gone")
	_check(says_s >= 1.599 and says_s < 2.2,
		"that line shows %.2f s before it fades, as the app's lines always have (1.6 s)" % says_s)
	# another panel while the game waits: the app's next frame drops the wait and says why, once
	var said: Tween = m._said_tween
	hud.open_panel("menu")
	await get_tree().process_frame
	_check(m._padel == null and not m._padel_waiting and not hud.game_waits and hud.panel_kind() == "menu"
		and m._said_tween != said and m._said.text == dropped,
		"another panel while the game waits drops it, and the app says that the game will not open now and how to ask "
		+ "again (%s)" % m._said.text.replace("\n", " "))
	_check(_said_fits(m) and m._said.text.count("\n") == 1,
		"that line fits an upright phone %d points wide, on two lines (%d points)" % [PHONE_W, _said_w(m)])
	_check(m._said.horizontal_alignment == HORIZONTAL_ALIGNMENT_CENTER, "its two lines stand centred in the app's pill")
	var dropped_s: float = await _shown_for(m)
	_check(dropped_s >= 2.999 and dropped_s < 3.6,
		"it shows %.2f s before it fades, long enough to read both lines (other lines: 1.6 s)" % dropped_s)
	said = m._said_tween
	come_in.call()
	await get_tree().process_frame
	_check(m._padel == null and m._said_tween == said and hud.panel_kind() == "menu",
		"the people in: no game over the other panel, and nothing more is said")
	# another panel in the very frame the people come in (before the app's next frame could see it): the same
	hold.call()
	hud.open_panel("padel")
	sheet = hud._panel as PadelSheet
	(sheet.footer.get_node("Practice") as Button).pressed.emit()
	hud.open_panel("menu")
	said = m._said_tween
	come_in.call()
	await get_tree().process_frame
	_check(m._padel == null and not m._padel_waiting and not hud.game_waits and hud.panel_kind() == "menu"
		and m._said_tween != said and m._said.text == dropped,
		"another panel in the frame the people come in: no game over it, and the app says why (%s)" % hud.panel_kind())
	said = m._said_tween
	await get_tree().process_frame
	_check(m._said_tween == said, "and says it once")
	# an ask from elsewhere (an invite's Accept): the sheet opens to say so; closed by its x, the wait is dropped
	hold.call()
	m.open_padel({"mode": "demo", "seed": 3})
	_check(hud.panel_kind() == "padel" and _waits_note(hud) and m._padel == null,
		"asked from elsewhere: the padel sheet opens in the menu's place to say the game waits")
	said = m._said_tween
	(hud._panel as Sheet).close()
	await get_tree().process_frame
	_check(not m._padel_waiting and not hud.game_waits and m._said_tween != said and m._said.text == dropped,
		"the sheet closed while the game waits drops it, and the app says that the game will not open now and how to "
		+ "ask again")
	said = m._said_tween
	come_in.call()
	await get_tree().process_frame
	_check(m._padel == null and m._said_tween == said,
		"and when the people are in, no game opens, and nothing more is said")
	# the sheet opened again by the court keeps the wait; the last ask's options count; in, the game opens, without a
	# word
	hold.call()
	m.open_padel({"mode": "menu"})
	hud.open_panel("padel")
	await get_tree().process_frame
	await get_tree().process_frame
	_check(m._padel_waiting and m._padel_wait_opts.get("mode") == "menu" and _waits_note(hud),
		"the padel sheet opened again: the game still waits, and it says so")
	m.open_padel({"mode": "demo", "seed": 3})
	said = m._said_tween
	come_in.call()
	await get_tree().process_frame
	await get_tree().process_frame   # the sheet the game closed: its frame too
	var g: PadelGame = m._padel
	_check(g != null and g.mode == "demo" and hud.panel_kind() == "" and not hud.game_waits,
		"the people in: the game opens with the last ask's options, and the sheet goes")
	_check(m._said_tween == said, "the app says nothing as the game opens")
	if g != null:
		m._close_padel()
	# an ask with no options waits too, and opens with the game's own defaults (its menu), as the office's does
	hold.call()
	m.open_padel({})
	_check(m._padel == null and m._padel_waiting and m._padel_wait_opts.is_empty() and _waits_note(hud),
		"an ask with no options waits too, and the sheet says so")
	come_in.call()
	await get_tree().process_frame
	g = m._padel
	_check(g != null and g.screen == "menu" and not m._padel_waiting and hud.panel_kind() == "",
		"the people in: it opens with the game's own defaults (%s)" % (g.screen if g != null else "no game"))
	if g != null:
		m._close_padel()
	# the people in: the sheet's Practice closes it, the app says that the game comes, and it opens (test_said_first)
	hud.open_panel("padel")
	sheet = hud._panel as PadelSheet
	(sheet.footer.get_node("Practice") as Button).pressed.emit()
	_check(sheet.is_closing() and m._said.text == MainScript.PADEL_SAYS and not m._padel_waiting,
		"the people in: Practice closes the sheet, and the app says that the game comes")
	_check(await _until(func() -> bool: return m._padel != null, 5.0), "and the game opens")
	if m._padel != null:
		m._close_padel()
	# leaving the club while the game waits drops it, and the app says nothing about it
	hold.call()
	m.open_padel({"mode": "menu"})
	var waits: Array = world._when_in.values()
	_check(_waits_note(hud) and waits.size() == 1, "asked again while the people load: it waits")
	said = m._said_tween
	m._leave_office()
	_check(not m._padel_waiting and not m._padel_note and m._office == null and m._screen != null,
		"leaving the %s while the game waits drops the wait with it: the connect screen" % place)
	for c: Callable in waits:   # the club's people would come in now
		c.call()
	await get_tree().process_frame
	_check(m._padel == null and m._said_tween == said, "and no game opens, and the app says nothing about it")
	m.queue_free()
	await get_tree().process_frame
	_where = ""


## Whether the open panel is the padel sheet that says the game waits for the people.
static func _waits_note(hud: Hud) -> bool:
	var l := _note_label(hud)
	return l != null and l.text.contains(Hud.GAME_WAITS)


## The open padel sheet's note that the game waits, or null.
static func _note_label(hud: Hud) -> Label:
	var s := hud._panel as PadelSheet if hud != null else null
	if s == null or s.is_closing():
		return null
	var n := s.footer.get_node_or_null("GameWaits")
	var ls: Array[Node] = n.find_children("*", "Label", true, false) if n != null else []
	return ls[0] as Label if not ls.is_empty() else null


## How many lines a wrapping label's text takes at a width and a font size (its font, as its autowrap breaks).
static func _lines_at(l: Label, width: float, font_size: int) -> int:
	var p := TextParagraph.new()
	p.add_string(l.text, l.get_theme_font("font"), font_size)
	p.break_flags = TextServer.BREAK_MANDATORY | TextServer.BREAK_WORD_BOUND | TextServer.BREAK_ADAPTIVE
	p.width = width
	return p.get_line_count()


## The width of the app's line (main.gd's _say) with its padding, in points.
static func _said_w(m: Node) -> float:
	return (m._said as Label).get_combined_minimum_size().x if m._said != null else INF


## Whether the app's line fits an upright phone PHONE_W points wide, with 6 points to spare on each side.
static func _said_fits(m: Node) -> bool:
	return _said_w(m) <= PHONE_W - 12.0


## How long the app's line stays whole, in seconds of its own fade's clock (main.gd's tween): that clock at the first
## frame whose fade has begun (10 s at most; -1 when it never does). Not the time from now: the frame the line came in
## may have been a long one, which the tween counts too.
func _shown_for(m: Node) -> float:
	var tw: Tween = m._said_tween
	var began: bool = await _until(func() -> bool: return m._said.modulate.a < 1.0 or not tw.is_valid(), 10.0)
	return tw.get_total_elapsed_time() if began and tw.is_valid() else -1.0


# --- people who come and go during the live match ---------------------------------------------------------------------

func _comes_back() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the padel demo feed loads for the comings and goings")
	var world := WorldTheme.instantiate(Feed.office()) as PadelWorld
	var ready := [false]
	world.crowd_ready.connect(func() -> void: ready[0] = true)
	add_child(world)
	_check(await _until(func() -> bool: return ready[0], 90.0), "the club loads again")
	if not ready[0]:
		world.queue_free()
		return
	var crowd := world.crowd
	var cm := world.club.match_view
	var players := ["alice", "carol", "drew", "hana"]
	_check(await _until(func() -> bool: return players.all(func(id: String) -> bool: return crowd.place_of(id) == "held"), 10.0),
		"the live match has its four players")
	var errors := ScriptErrors.new()
	OS.add_logger(errors)
	var base: Dictionary = Feed.snapshot.duplicate(true)
	# carol leaves the world during the match, and comes back: a new character
	var old := (world.characters["carol"] as OfficeCharacter).get_instance_id()
	Feed.apply_snapshot(_without(base, "carol"))
	_check(await _until(func() -> bool: return not world.characters.has("carol"), 10.0), "carol leaves during the match")
	Feed.apply_snapshot(base.duplicate(true))
	_check(await _until(func() -> bool: return world.characters.has("carol"), 20.0), "carol comes back")
	var c: OfficeCharacter = world.characters.get("carol")
	_check(c.get_instance_id() != old, "she comes back as a new character")
	_check(await _until(func() -> bool: return crowd.place_of("carol") == "held" and not c.visible, 5.0),
		"the match takes her new character: held, and hidden while she plays (place %s, visible %s)"
		% [crowd.place_of("carol"), c.visible])
	_check(cm.mode == "live" and _shown(world, "carol") == 1, "she shows once, on the court (%s, %d shown)"
		% [cm.mode, _shown(world, "carol")])
	# drew leaves and comes back, and his character changes while it still drops in (the crowd waits to wave)
	Feed.apply_snapshot(_without(base, "drew"))
	await _until(func() -> bool: return not world.characters.has("drew"), 10.0)
	Feed.apply_snapshot(base.duplicate(true))
	_check(await _until(func() -> bool: return world.characters.has("drew"), 20.0), "drew comes back")
	var first := (world.characters["drew"] as OfficeCharacter).get_instance_id()
	var cast := base.duplicate(true)
	_person(cast, "drew")["avatar"]["cast"] = "default:bot-sky"
	Feed.apply_snapshot(cast)
	_check(await _until(func() -> bool:
		var d: OfficeCharacter = world.characters.get("drew")
		return d != null and d.get_instance_id() != first and crowd.place_of("drew") == "held" and not d.visible, 20.0),
		"his newest character is taken by the match too (place %s)" % crowd.place_of("drew"))
	await get_tree().create_timer(2.0).timeout   # the first one's wave was due meanwhile
	_check(_shown(world, "drew") == 1, "drew shows once (%d)" % _shown(world, "drew"))
	# the match ends: the four come off the court (the feed's clock starts again at its generated_at)
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var live: Dictionary = snap["matches"]["world"]["live"]
	var end := Feed.parse_time(String(snap["generated_at"])) - cm._duration(live) - 2.0
	live["at"] = Time.get_datetime_string_from_unix_time(int(end)) + "Z"
	Feed.apply_snapshot(snap)
	_check(await _until(func() -> bool: return cm.mode == "final", 5.0), "the match is over (%s)" % cm.mode)
	_check(players.all(func(id: String) -> bool: return crowd.place_of(id) != "held" and (world.characters[id] as OfficeCharacter).visible),
		"the players are given back to the crowd, and show")
	_check(await _until(func() -> bool: return players.all(func(id: String) -> bool: return not crowd._walking.has(id)), 30.0),
		"they reach their places")
	var court: Array = world.room_by_id("court_1")["bounds"]
	for id: String in players:
		var at := (world.characters[id] as OfficeCharacter).global_position
		var on := at.x > float(court[0][0]) and at.x < float(court[1][0]) and at.z > float(court[0][2]) and at.z < float(court[1][2])
		_check(not on, "%s is off the court (%s, %s)" % [id, at, crowd.place_of(id)])   # the court's copies show the replays
	# no match at all: an empty court
	snap = Feed.snapshot.duplicate(true)
	for k in ["live", "played", "next"]:
		(snap["matches"]["world"] as Dictionary).erase(k)
	Feed.apply_snapshot(snap)
	_check(await _until(func() -> bool: return cm.mode == "none" and cm._players.is_empty(), 5.0),
		"no match: an empty court (%s)" % cm.mode)
	await get_tree().process_frame
	OS.remove_logger(errors)
	_check(errors.seen().is_empty(), "no script error meanwhile: %s" % "; ".join(errors.seen()))
	world.queue_free()
	await get_tree().process_frame


static func _without(snap: Dictionary, id: String) -> Dictionary:
	var out := snap.duplicate(true)
	out["people"] = (out["people"] as Array).filter(func(p: Dictionary) -> bool: return String(p["id"]) != id)
	return out


static func _person(snap: Dictionary, id: String) -> Dictionary:
	for p: Dictionary in snap["people"]:
		if String(p["id"]) == id:
			return p
	return {}


## How many of a person's characters show: their own, and the match court's copy of them.
static func _shown(world: PadelWorld, id: String) -> int:
	var n := 0
	var own: OfficeCharacter = world.characters.get(id)
	if own != null and own.is_visible_in_tree():
		n += 1
	var players: Dictionary = world.club.match_view._players
	if players.has(id):
		var copy: OfficeCharacter = players[id]["char"]
		if copy != null and is_instance_valid(copy) and copy.is_visible_in_tree():
			n += 1
	return n
