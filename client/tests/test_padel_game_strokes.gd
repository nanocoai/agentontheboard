extends Node
## Checks that in the padel game a person plays in the padel club (main.gd's open_padel, as the club opens it; demo
## mode: the club's robots on both sides) no player's racket goes through their own body. A whole game for each of
## GAMES, each on its own screen (where the camera is: the racket's turn to the camera reads it), stepped as the game
## steps itself (60 steps a second: the game's sim and view, then each player's clips), each step drawn (the skeletons'
## own update, which the racket's turn to the camera reads), and on past the match point through the winner's dance. At
## every step, for both players: their racket as the game holds it (RACKET_SIZE times the club's: its rim, lines across
## its face, its throat and its grip, as test_padel_contacts models them) crosses none of their own parts (the robot's
## rigid parts on their bones and what they wear on them: a cap, headphones), their racket hand's forearm only with its
## rim and face. A stroke fades in over the club's fade at its own pace (the same share of its clip:
## Athletes.quickest_lead), and in a stroke and in the dance the racket is held as a stroke holds it
## (PadelView._hold_racket); both are checked as the game plays them. The body is its clip's pose: each player's
## LifeModifier (the breath and the head turn on the body bone) is off, as test_padel_contacts' body model leaves it
## out. It runs on its own clock, the real time between two frames, and the racket's turn to the camera reads the hand
## as drawn: with it on, the result would depend on how fast the machine runs each step.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_game_strokes.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const MainScript := preload("res://app/main.gd")
## The club's racket test: its body parts and racket lines (static functions)
const Contacts := preload("res://tests/test_padel_contacts.gd")
## [demo seed, window, what the window is]: a computer's, and a phone's held sideways (the camera nearest the court)
const GAMES := [[3, Vector2i(1600, 900), "a computer's window"], [7, Vector2i(844, 390), "a phone held sideways"]]
const STEP := 1.0 / 60.0
const STROKES := ["forehand", "backhand", "volley", "smash"]
## After the match point: the end's cheers and the winner's dance (from 0.6 s, for 2.6 s) to its end and the racket's
## way back, then the next game
const END_S := 4.0

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	var m: Node = MainScript.new()
	m.autostart = false
	add_child(m)
	await get_tree().process_frame
	m._open_file(PADEL_DEMO)
	var club := m._office as PadelWorld
	_check(club != null, "the padel demo opens the padel club")
	if club != null and await _until(func() -> bool: return club.is_crowd_ready(), 90.0):
		for gm: Array in GAMES:
			get_tree().root.size = gm[1]
			await _game(m, int(gm[0]), String(gm[2]))
	else:
		_check(false, "the club loads with its people")
	m.queue_free()
	await get_tree().process_frame
	print("test_padel_game_strokes: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
	get_tree().quit(1 if _failed > 0 else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## One demo game on `screen`, from its start to END_S after its match point, every player step checked.
func _game(m: Node, seed: int, screen: String) -> void:
	m.open_padel({"mode": "demo", "seed": seed})
	var open := await _until(func() -> bool: return m._padel != null and (m._padel as PadelGame).screen == "match", 30.0)
	_check(open, "seed %d: the game opens over the club, a demo match on %s" % [seed, screen])
	if not open:
		return
	var g: PadelGame = m._padel
	g.set_process(false)
	g.sim.skip_intro()
	var players: Array[Dictionary] = []
	for d: Dictionary in g.view.players:
		var c: OfficeCharacter = d.char
		if c == null or d.racket == null or not bool(d.get("in_hand", false)):
			continue
		c.set_process(false)
		c.anim_tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
		if c.life != null:
			c.life.active = false   # the clip's pose, as the body model reads it (above)
		players.append({"char": c, "racket": d.racket, "act": "", "act_t": 0.0, "fade": -1.0})
	_check(players.size() == 2 and players.all(func(p: Dictionary) -> bool: return Athletes.is_athlete(p["char"])),
		"seed %d: both players are the club's athletes, each with the racket in their racket hand" % seed)
	if players.size() != 2:
		return
	for i in 6:
		await _step(g, players)   # the racket sized in the hand (PadelView._size_racket)
	for p: Dictionary in players:
		p["parts"] = Contacts._parts(p["char"], p["racket"])
	var lines := Contacts._racket_lines()
	var steps := 0
	var held := 0
	var bad := 0
	var through := {}    # "id: clip through part" -> steps
	var played := {}     # stroke -> times
	var fades := {}      # stroke -> its fade in at the game's pace, s
	var off_fades := PackedStringArray()   # strokes that fade in over another share of their clip than the club's
	var holds := 0       # strokes whose racket is held as the stroke holds it once it has faded in
	var danced := 0      # the winner's dance's steps once it has faded in
	var dance_holds := 0 # of them, with the racket held as a stroke holds it
	var end_t := 0.0
	for guard in 60 * 300:
		await _step(g, players)
		steps += 1
		for p: Dictionary in players:
			var c: OfficeCharacter = p["char"]
			var rk: PadelRacket = p["racket"]
			if c.act in STROKES and (c.act != p["act"] or c._act_t < float(p["act_t"])):
				# a stroke starts: its fade in, at its pace and as a share of its clip
				played[c.act] = int(played.get(c.act, 0)) + 1
				var base := (c.anim_tree.tree_root as AnimationNodeBlendTree).get_node(&"base") as AnimationNodeTransition
				var pace := float(c.anim_tree.get("parameters/ts_%s/scale" % c.act))
				fades[c.act] = base.xfade_time
				if absf(base.xfade_time * pace - Athletes.quickest_lead(c)) > 0.001:
					off_fades.append("%s's %s, %.3f s of its clip" % [c.person_id, c.act, base.xfade_time * pace])
				p["fade"] = base.xfade_time
			elif c.act in STROKES and float(p["fade"]) >= 0.0 and c._act_t > float(p["fade"]) + STEP * 0.5:
				# faded in (by its hit): the racket as the stroke holds it
				if rk.quaternion.is_equal_approx(PadelView.stroke_hold()):
					holds += 1
				p["fade"] = -1.0
			p["act"] = c.act
			p["act_t"] = c._act_t
			if c.act == "dance" and c._act_t > c.usual_fade() + STEP * 1.5:
				# faded in (the layer's own fade; the dance is asked after the racket's turn in its first step)
				danced += 1
				if rk.quaternion.is_equal_approx(PadelView.stroke_hold()):
					dance_holds += 1
			if not rk.visible:
				continue
			held += 1
			var part := _through(c, rk, p["parts"], lines)
			if not part.is_empty():
				bad += 1
				var what := "%s: %s through %s" % [c.person_id, c.act if not c.act.is_empty() else c.move, part]
				through[what] = int(through.get(what, 0)) + 1
		if g.sim.state == "end":
			end_t += STEP
			if end_t > END_S:
				break
	var lead := Athletes.quickest_lead(players[0]["char"])
	_check(g.sim.state == "end" and STROKES.all(func(s: String) -> bool: return int(played.get(s, 0)) >= 3),
		"seed %d: the game is played to its end (%s, %d steps), every stroke several times (%s)"
		% [seed, g.sim.score_text(), steps, played])
	var paced := PackedStringArray()
	for s: String in fades:
		paced.append("%s %.3f s" % [s, float(fades[s])])
	_check(off_fades.is_empty() and fades.size() == STROKES.size(),
		"seed %d: each stroke fades in over %.2f s of its clip, as the club's do (Athletes.quickest_lead), at its own pace (%s)"
		% [seed, lead, ", ".join(paced) if off_fades.is_empty() else "off: " + ", ".join(off_fades.slice(0, 4))])
	var strokes := 0
	for s: String in played:
		strokes += int(played[s])
	_check(holds == strokes,
		"seed %d: once a stroke has faded in (by its hit), its racket is held as the stroke holds it (PadelView.stroke_hold), not turned to the camera (%d of %d strokes)"
		% [seed, holds, strokes])
	_check(danced > 0 and dance_holds == danced,
		"seed %d: once the winner's dance has faded in, the racket is held as a stroke holds it, not turned to the camera, which in the dance's spin turned its rim into the face (%d of %d steps)"
		% [seed, dance_holds, danced])
	var whats: Array = through.keys()
	whats.sort_custom(func(x: String, y: String) -> bool: return int(through[x]) > int(through[y]))
	var worst := PackedStringArray()
	for what: String in whats.slice(0, 6):
		worst.append("%s (%d steps)" % [what, int(through[what])])
	_check(held > steps and through.is_empty(),
		"seed %d: as played on %s, the winner's dance too, no racket goes through its own player's body (%d of %d player steps through%s)"
		% [seed, screen, bad, held, "" if through.is_empty() else ": " + ", ".join(worst)])
	for p: Dictionary in players:
		var c: OfficeCharacter = p["char"]
		c.set_process(true)
		if c.life != null:
			c.life.active = true
	m._close_padel()
	await get_tree().process_frame


## One step of the game as it steps itself: its sim and view, then each player's clips; then a frame, so the skeletons
## update as they are drawn (what the racket's turn to the camera reads).
func _step(g: PadelGame, players: Array[Dictionary]) -> void:
	g._process(STEP)
	for p: Dictionary in players:
		var c: OfficeCharacter = p["char"]
		c._process(STEP)
		c.anim_tree.advance(STEP)
	await get_tree().process_frame


## The first of the player's parts the racket goes through (test_padel_contacts' check: the racket's lines against each
## part's triangles; the throat and grip not against the racket hand and its forearm), else "".
static func _through(c: OfficeCharacter, rk: Node3D, parts: Array, lines: Array) -> String:
	var sk := c.skeleton
	var held := Contacts._racket_at(c, rk)
	var at := Contacts._posed(sk, parts)
	var hand := sk.find_bone((rk.get_parent() as BoneAttachment3D).bone_name) if rk.get_parent() is BoneAttachment3D else -1
	var grip := [hand, sk.get_bone_parent(hand)] if hand >= 0 else []
	var mid := held * Vector3(0, 0.23, 0)
	for pi in parts.size():
		var p: Dictionary = parts[pi]
		if (at[pi] * (p["mid"] as Vector3)).distance_to(mid) > float(p["r"]) + 0.3 * held.basis.get_scale().x:
			continue   # too far apart to touch
		var to_part := at[pi].affine_inverse() * held
		for ln: Array in lines:
			if String(ln[2]) in ["throat", "grip"] and grip.has(int(p["bone"])):
				continue
			if not (p["tm"] as TriangleMesh).intersect_segment(to_part * (ln[0] as Vector3), to_part * (ln[1] as Vector3)).is_empty():
				return String(p["name"])
	return ""
