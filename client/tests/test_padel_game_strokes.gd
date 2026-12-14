extends Node
## Checks that in the padel game a person plays in the padel club (main.gd's open_padel, as the club opens it; demo
## mode: the club's robots on both sides) no player's racket goes through their own body. A whole game, here on a
## computer's window, in test_padel_game_strokes_phone on a phone held sideways (`games`; the camera stands elsewhere
## there, and the racket's turn to the camera reads it; a file a game, as both took 141 s on CI's Mac), stepped as the
## game steps itself (60 steps a second: the game's sim and view, then each player's clips), each step drawn (the skeletons'
## own update, which the racket's turn to the camera reads), and on past the match point through the winner's dance. At
## every step, for both players: their racket as the game holds it (RACKET_SIZE times the club's: its rim, lines across
## its face, its throat and its grip, as test_padel_contacts models them) crosses none of their own parts (the robot's
## rigid parts on their bones and what they wear on them: a cap, headphones), their racket hand's forearm only with its
## rim and face. A stroke fades in over the club's fade at its own pace (the same share of its clip:
## Athletes.quickest_lead), and in a stroke and in the dance the racket is held as a stroke holds it
## (PadelView._hold_racket), in a backhand, a volley and a smash turned a little toward the camera about its handle
## (PadelView.STROKE_TURNS): at their hit its face shows at least as much as the hold's (but where it is rolling over to
## its other side then), and where the face passes edge-on the turn rolls over to its other side in a few steps, not in
## one (PadelView.TURN_RATE); at a smash's hit (paced by PadelView.GAME_SMASH_LEAD; its act as long as at the club's
## pace) the racket is in front of the player, not beside the ear. In a forehand, a backhand and a volley the ball
## leaves as the racket meets it: the step that draws the stroke's clip at its contact is the step the ball leaves at
## (the game starts a stroke ahead of its hit where the match foresees it: PadelView._sync_player), and started ahead
## it is the forehand or the backhand the ball's side picks at the hit, as one started then; a smash's and a power
## shot's hold keeps the ball for their stroke. The view draws the ball at the racket around a hit (PadelView.BALL_LET_GO:
## the clips meet it 0.6 to 0.8 m from where the match hits it): at the contact of every stroke that meets the ball (on
## time, or a ball the game holds) the drawn ball's centre is at the racket head as drawn, and the drawn ball never jumps
## (no step much longer than the ball's own at its speed then; its longest about the match's own longest). And the match
## is the one its seed plays with no view: what the view foresees and draws changes nothing of it (PadelSim.next_hit).
## A smash a person presses after the look cuts the stroke started ahead (PadelView.SMASH_CUT): the demo's robots never do,
## so before the first game each player's forehand, backhand and volley is cut by one at its hit (_late_smash).
## All are checked as the game plays them. The body is its
## clip's pose: each player's LifeModifier (the breath and the head turn on the body bone) is off, as
## test_padel_contacts' body model leaves it out. It runs on its own clock, the real time between two frames, and the
## racket's turn to the camera reads the hand as drawn: with it on, the result would depend on how fast the machine runs
## each step.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_game_strokes.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const MainScript := preload("res://app/main.gd")
## The club's racket test: its body parts and racket lines (static functions)
const Contacts := preload("res://tests/test_padel_contacts.gd")
const STEP := 1.0 / 60.0
const STROKES := ["forehand", "backhand", "volley", "smash"]
## At a smash's hit its racket head is at least this far in front of the player (along their facing; m): paced to its
## clip's own contact, it was beside the ear, 0.07 m in front, while the game's sim held the ball
const SMASH_AHEAD := 0.3
## The most the racket's turn toward the camera changes in a step (PadelView.TURN_RATE: 750 degrees a second)
const TURN_STEP := 12.5 * PI / 180.0
## A stroke's hit comes at most this many steps after the stroke starts (PadelView.FORESEE: 7, ahead of its hit)
const HIT_AFTER := 12
## A ball this near the player's middle at the hit (m, across their facing) may get either stroke when started ahead:
## its side is picked by the way the player turns to it then, the rig a little behind
const SIDE_TOSS := 0.05
## After the match point: the end's cheers and the winner's dance (from 0.6 s, for 2.6 s) to its end and the racket's
## way back, then the next game
const END_S := 4.0
## At a stroke's contact the drawn ball's centre is at most this far from the racket head (m): the frame nearest the
## contact draws it there (PadelView._posed)
const BALL_AT := 0.03
## A step of the drawn ball at most this much longer than the ball's own at its speed then (at a hit, the speed it comes
## at or leaves at; m): a longer one is a jump. Its bend into the racket and its way back to its path after add at most
## about 0.2 m (a ball pulled 1.3 m in 0.12 s)
const BALL_JUMP := 0.25
## In a smash that cuts a stroke, the racket head moves at most this far in a step (m): a flick out of a backhand moved
## it 1.01 m, cut at the hit (the smash's own swing: about 0.75 m, at the pace of one started at the hit)
const SMASH_STEP := 0.88
## The drawn ball's longest step at most this many times the match's own longest (the drawn ball on trunk): a smash let
## go from the racket head catches up with its path over 0.3 s, at most 15 % quicker
const BALL_MOST := 1.25

## [demo seed, window, what the window is, whether _late_smash runs before it]
var games := [[3, Vector2i(1600, 900), "a computer's window", true]]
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
		for gm: Array in games:
			get_tree().root.size = gm[1]
			await _game(m, int(gm[0]), String(gm[2]), bool(gm[3]))
	else:
		_check(false, "the club loads with its people")
	m.queue_free()
	await get_tree().process_frame
	var test := (get_script() as Script).resource_path.get_file().get_basename()
	print("%s: %d checks, %s" % [test, _checks, "ok" if _failed == 0 else "%d failed" % _failed])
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


## One demo game on `screen`, from its start to END_S after its match point, every player step checked; `late`: first
## _late_smash.
func _game(m: Node, seed: int, screen: String, late: bool) -> void:
	m.open_padel({"mode": "demo", "seed": seed})
	var open := await _until(func() -> bool: return m._padel != null and (m._padel as PadelGame).screen == "match", 30.0)
	_check(open, "seed %d: the game opens over the club, a demo match on %s" % [seed, screen])
	if not open:
		return
	var g: PadelGame = m._padel
	g.set_process(false)
	g.sim.skip_intro()
	var intro := g.sim.frame   # the steps the game ran before (the same match with no view: below)
	var players: Array[Dictionary] = []
	for d: Dictionary in g.view.players:
		var c: OfficeCharacter = d.char
		if c == null or d.racket == null or not bool(d.get("in_hand", false)):
			continue
		c.set_process(false)
		c.anim_tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
		if c.life != null:
			c.life.active = false   # the clip's pose, as the body model reads it (above)
		players.append({"char": c, "racket": d.racket, "view": d, "act": "", "act_t": 0.0, "fade": -1.0, "hit": true})
	_check(players.size() == 2 and players.all(func(p: Dictionary) -> bool: return Athletes.is_athlete(p["char"])),
		"seed %d: both players are the club's athletes, each with the racket in their racket hand" % seed)
	if players.size() != 2:
		return
	for i in 6:
		await _step(g, players)   # the racket sized in the hand (PadelView._size_racket)
	for p: Dictionary in players:
		p["parts"] = Contacts._parts(p["char"], p["racket"])
	var lines := Contacts._racket_lines()
	if late:
		await _late_smash(g, players, lines)
	var steps := 0
	var held := 0
	var bad := 0
	var through := {}    # "id: clip through part" -> steps
	var played := {}     # stroke -> times
	var fades := {}      # stroke -> its fade in at the game's pace, s
	var off_fades := PackedStringArray()   # strokes that fade in over another share of their clip than the club's
	var holds := 0       # strokes whose racket is held as the stroke holds it once it has faded in
	var hit_s := float(Athletes.OFFICE_STROKES["pong"][1])   # a stroke's hit, from its start (PadelView._stroke)
	var turned := 0      # backhands, volleys and smashes at their hit
	var faced := 0       # of them, the face showing at least as much as the hold's (no turn) would
	var rolling := 0     # of the others, the face rolling over to its other side at the hit (turned less than in full)
	var face := Vector2.ZERO   # their face's shares to the camera at the hit, summed: as drawn, held with no turn
	var forehands := 0   # forehands at their hit
	var fh_held := 0     # of them, held with no turn
	var smashes := 0     # smashes at their hit
	var ahead := 0       # of them, the racket's head SMASH_AHEAD in front of the player or more
	var nearest := INF   # the smashes' head nearest the player, along their facing
	var sm_long := 0     # smashes whose act lasts as long as at the club's pace
	var meets := 0       # forehands, backhands and volleys at a hit the ball leaves at (no power shot's hold)
	var met := 0         # of them, the clip at its contact at the step the ball leaves, or one from it
	var off_met := PackedStringArray()   # the others: "id act (kind): contact - leave, steps"
	var sided := 0       # forehands and backhands at the step the ball leaves them
	var picked := 0      # of them, the stroke the ball's side of the player picks then (Athletes.padel_stroke)
	var tossed := 0      # of the others, the ball within SIDE_TOSS of the player's middle
	var off_side := PackedStringArray()   # the others: "id act, the ball's side"
	var hits := g.sim.ball.hits
	var turn_steps := 0  # steps of a backhand, a volley and a smash held as the stroke holds it, after one held so
	var turn_fast := 0   # of them, the racket's turn toward the camera changing by more than TURN_STEP
	var turn_most := 0.0 # the most it changed in a step (radians)
	var danced := 0      # the winner's dance's steps once it has faded in
	var dance_holds := 0 # of them, with the racket held as a stroke holds it
	var balls := 0       # strokes that meet the ball at their contact (on time, or a ball the game holds)
	var at_head := 0     # of them, the drawn ball's centre at the racket head then
	var off_head := PackedStringArray()   # the others: "id act (kind): m"
	var gap_most := 0.0  # the furthest the drawn ball was from the racket head at such a contact (m)
	var prev_drawn := Vector3.INF
	var prev_mb := Vector3.INF
	var prev_speed := 0.0   # the ball's step at its speed in the step before (m)
	var drawn_most := 0.0   # the drawn ball's longest step (m)
	var mb_most := 0.0      # the match's ball's longest step (m: the drawn ball on trunk)
	var jumps := 0          # steps of the drawn ball BALL_JUMP longer than the ball's own at its speed then
	var jump_most := -INF   # the most a step was longer than that (m)
	var end_t := 0.0
	for guard in 60 * 300:
		await _step(g, players)
		steps += 1
		var hitter := -1   # the player whose hit the ball leaves at in this step
		if g.sim.ball.hits > hits:
			hitter = 0 if g.sim.ball.last == g.sim.players[0].side else 1
		hits = g.sim.ball.hits
		# the ball as drawn against the match's ball (a new rally's ball comes from elsewhere: not a step)
		var b := g.sim.ball
		var drawn: Vector3 = g.view._ball.global_position
		var mb := PadelView.at(b.x, b.y, b.z) + Vector3(0, PadelView.BALL_R, 0)
		var speed := Vector3(b.vx * PadelView.KX, b.vz * PadelView.KY, b.vy * PadelView.KZ).length() * PadelSim.DT * g.sim.slow
		if g.view._ball.visible and prev_drawn != Vector3.INF and mb.distance_to(prev_mb) < 1.0:
			var ds := drawn.distance_to(prev_drawn)
			var ms := mb.distance_to(prev_mb)
			var own := maxf(ms, maxf(speed, prev_speed))   # at a hit, as it comes or leaves; held, as it leaves
			drawn_most = maxf(drawn_most, ds)
			mb_most = maxf(mb_most, ms)
			jump_most = maxf(jump_most, ds - own)
			if ds - own > BALL_JUMP:
				jumps += 1
		prev_drawn = drawn if g.view._ball.visible else Vector3.INF
		prev_mb = mb
		prev_speed = speed
		for pi in players.size():
			var p: Dictionary = players[pi]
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
				p["hit"] = false
				p["meet"] = {"start": steps, "act": c.act, "pace": pace, "contact": -1, "leave": -1, "kind": "", "held": false}
				if c.act == "smash":
					# its act as long as the club's pace plays it (its quicker clip holds its finish for the rest)
					var sm: Array = Athletes.PADEL_STROKES["smash"]
					if is_equal_approx(c._act_dur, float(sm[0]) / (float(sm[1]) / hit_s)):
						sm_long += 1
			elif c.act in STROKES and float(p["fade"]) >= 0.0 and c._act_t > float(p["fade"]) + STEP * 0.5:
				# faded in (by its hit): the racket as the stroke holds it, in a backhand, a volley and a smash turned
				# a little about its handle
				if c.act in PadelView.STROKE_TURNS:
					if _turn_from_hold(rk.quaternion) <= float(PadelView.STROKE_TURNS[c.act]) + 0.001:
						holds += 1
				elif rk.quaternion.is_equal_approx(PadelView.stroke_hold()):
					holds += 1
				p["fade"] = -1.0
			if c.act in STROKES and not bool(p["hit"]) and c._act_t >= hit_s - STEP * 0.5:
				# its hit (the frame nearest): how much of the face shows, and where a smash's racket is
				p["hit"] = true
				var sh := _shares(rk, g.view.cam)
				if c.act in PadelView.STROKE_TURNS:
					turned += 1
					face += sh
					if sh.x >= sh.y - 0.01:
						faced += 1
					elif absf(_signed_turn(rk.quaternion)) < float(PadelView.STROKE_TURNS[c.act]) - 0.001:
						rolling += 1   # past edge-on, from one side to the other (PadelView.TURN_RATE): thin for a step
				else:
					forehands += 1
					if rk.quaternion.is_equal_approx(PadelView.stroke_hold()):
						fh_held += 1
				if c.act == "smash":
					smashes += 1
					var fr := Transform3D(c.global_transform.basis.orthonormalized(), c.global_position).affine_inverse()
					var z := (fr * (rk.global_transform * PadelRacket.HEAD)).z
					nearest = minf(nearest, z)
					if z >= SMASH_AHEAD:
						ahead += 1
			# the racket's turn toward the camera about its handle from the stroke's hold (once faded in), and its change
			# in the step
			var full := float((p["view"] as Dictionary).get("hold_w", 0.0)) >= 1.0
			var tn := _signed_turn(rk.quaternion) if c.act in PadelView.STROKE_TURNS and full else NAN
			if not is_nan(tn) and not is_nan(float(p.get("turn", NAN))):
				turn_steps += 1
				var dn := absf(tn - float(p["turn"]))
				turn_most = maxf(turn_most, dn)
				if dn > TURN_STEP + 0.0001:
					turn_fast += 1
			p["turn"] = tn
			var mt: Dictionary = p.get("meet", {})
			if not mt.is_empty() and c.act == String(mt["act"]):
				# the clip at its contact (its lead at its pace) as this step draws it (the frame nearest), and the
				# step the ball leaves at
				var clip_t := float(c.anim_tree.get("parameters/b_%s/current_position" % c.act))
				if int(mt["contact"]) < 0 and clip_t >= float(Athletes.PADEL_STROKES[c.act][1]) - float(mt["pace"]) * STEP * 0.5:
					mt["contact"] = steps
					mt["gap"] = drawn.distance_to(rk.global_transform * PadelRacket.HEAD) if g.view._ball.visible else INF
				if hitter == pi and int(mt["leave"]) < 0 and steps - int(mt["start"]) <= HIT_AFTER:
					mt["leave"] = steps
					mt["kind"] = g.sim.ball.kind
					mt["held"] = g.sim.hitstop > 0
				if int(mt["contact"]) >= 0 and int(mt["leave"]) >= 0:
					var gap := int(mt["contact"]) - int(mt["leave"])
					if c.act != "smash" and not bool(mt["held"]):
						meets += 1
						if absi(gap) <= 1:
							met += 1
						elif off_met.size() < 4:
							off_met.append("%s's %s (%s): %+d" % [c.person_id, c.act, String(mt["kind"]), gap])
					if bool(mt["held"]) or absi(gap) <= 1:
						# it meets the ball: the drawn ball at the racket head
						balls += 1
						gap_most = maxf(gap_most, float(mt["gap"]))
						if float(mt["gap"]) <= BALL_AT:
							at_head += 1
						elif off_head.size() < 4:
							off_head.append("%s's %s (%s): %.3f m" % [c.person_id, c.act, String(mt["kind"]), float(mt["gap"])])
					p.erase("meet")
			if hitter == pi and c.act in ["forehand", "backhand"]:
				# the ball's side of the player as a stroke started at this step picks it (PadelView._sync_player)
				var rig: Node3D = (p["view"] as Dictionary)["rig"]
				var side := (PadelView.at(g.sim.ball.x, g.sim.ball.y) - rig.position).dot(rig.transform.basis.x) \
						* Athletes.racket_side(c)
				sided += 1
				if (side >= 0.0) == (c.act == "forehand"):
					picked += 1
				elif absf(side) < SIDE_TOSS:
					tossed += 1
				elif off_side.size() < 4:
					off_side.append("%s's %s, %+.3f m" % [c.person_id, c.act, side])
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
		"seed %d: once a stroke has faded in (by its hit), its racket is held as the stroke holds it (PadelView.stroke_hold), not turned to the camera; in a backhand, a volley and a smash turned a little toward it about its handle, at most the stroke's PadelView.STROKE_TURNS (%d of %d strokes)"
		% [seed, holds, strokes])
	_check(turned > 0 and faced + rolling == turned and face.x >= face.y + 0.1 * turned and fh_held == forehands,
		"seed %d: at the hit of a backhand, a volley and a smash the racket's face shows to the camera at least as much as held with no turn (but where it rolls over to its other side then), and more on the whole (%d of %d strokes, %d rolling; share at the hit on average %.2f, with no turn %.2f); a forehand's is held with no turn (%d of %d)"
		% [seed, faced, turned, rolling, face.x / maxf(1.0, turned), face.y / maxf(1.0, turned), fh_held, forehands])
	_check(smashes > 0 and ahead == smashes and sm_long == int(played.get("smash", 0)),
		"seed %d: at a smash's hit (the sim holds the ball) the racket's head is in front of the player, %.2f m or more, not beside the ear (%d of %d smashes; the nearest %.2f m), and its act lasts as long as at the club's pace (%d of %d)"
		% [seed, SMASH_AHEAD, ahead, smashes, nearest, sm_long, int(played.get("smash", 0))])
	_check(turn_steps > 0 and turn_fast == 0,
		"seed %d: in a backhand, a volley and a smash the racket's turn toward the camera changes by at most %.1f degrees a step (750 a second), so where its face passes edge-on it rolls over to its other side in a few steps, not in one (the most in a step %.1f degrees; %d of %d steps more)"
		% [seed, rad_to_deg(TURN_STEP), rad_to_deg(turn_most), turn_fast, turn_steps])
	_check(meets > 0 and met == meets,
		"seed %d: in a forehand, a backhand and a volley the ball leaves as the racket meets it: the step that draws the stroke's clip at its contact (its lead at its pace: Athletes.PADEL_STROKES) is the step the ball leaves at, or one from it (%d of %d strokes%s)"
		% [seed, met, meets, "" if off_met.is_empty() else "; off, the contact's step less the ball's: %s" % ", ".join(off_met)])
	_check(balls > 0 and at_head == balls,
		"seed %d: at the contact of every forehand, backhand, volley and smash that meets the ball (on time, or a ball the game holds), the drawn ball's centre is at the racket head, within %.2f m (%d of %d strokes; the furthest %.3f m%s)"
		% [seed, BALL_AT, at_head, balls, gap_most, "" if off_head.is_empty() else "; off: " + ", ".join(off_head)])
	_check(drawn_most > 0.0 and jumps == 0 and drawn_most <= BALL_MOST * mb_most,
		"seed %d: the drawn ball never jumps: no step more than %.2f m longer than the ball's own at its speed then (the most %.3f m longer; %d steps more), and its longest step %.3f m, the match's own longest %.3f m (the drawn ball on trunk; at most %.2f times)"
		% [seed, BALL_JUMP, jump_most, jumps, drawn_most, mb_most, BALL_MOST])
	_check(sided > 0 and picked + tossed == sided,
		"seed %d: a forehand or a backhand is the one the ball's side of the player picks at the hit (Athletes.padel_stroke), as one started then, also when started ahead of its hit, but where the ball is within %.2f m of the player's middle (%d of %d strokes, %d near the middle%s)"
		% [seed, SIDE_TOSS, picked, sided, tossed, "" if off_side.is_empty() else "; off: " + ", ".join(off_side)])
	# the same seed with no view (so nothing foreseen): the sim alone, from where the game started its match
	var alone := PadelSim.new(seed)
	alone.lines = g.sim.lines
	alone.text_of = g.sim.text_of
	alone.ghost = g.sim.ghost
	alone.loaners = g.sim.loaners
	var sp := g.sim.players
	alone.new_match(g.sim.mode, sp[0].agent, sp[1].agent, sp[0].gear, sp[1].gear)
	alone.advance(intro)
	alone.skip_intro()
	while alone.state != "end" and alone.frame < g.sim.frame:
		alone.step()
	_check(str(alone.events) == str(g.sim.events),
		"seed %d: the game plays the match its seed plays with no view (what the view foresees changes nothing): the same points at the same steps, %s (%d points), and with no view %s (%d)"
		% [seed, g.sim.score_text(), g.sim.events.size(), alone.score_text(), alone.events.size()])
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


## Each player's forehand, backhand and volley, started ahead of its hit and cut by a smash at the hit (a press after the
## look: PadelView._sync_player), a smash's hold and a power shot's: through no part of their body, the racket head at
## most SMASH_STEP a step, the smash's clip at its contact as the match lets the ball go. The match stands still under it.
func _late_smash(g: PadelGame, players: Array[Dictionary], lines: Array) -> void:
	var v := g.view
	var ahead := PadelView.FORESEE_MIN + 1
	var cut := 0
	var through := PackedStringArray()
	var most := 0.0
	var off := PackedStringArray()   # cuts whose clip met the ball at another step than the hold's last
	for p: Dictionary in players:
		var c: OfficeCharacter = p["char"]
		var d: Dictionary = p["view"]
		for hold: int in [6, 7]:
			for act: String in ["forehand", "backhand", "volley"]:
				c.stop_act()
				for i in 20:
					await _stand(g, players)
				var side := Athletes.racket_side(c) * (-1.0 if act == "backhand" else 1.0)
				v._stroke(d, c, "volley" if act == "volley" else "drive", side, ahead, STEP)
				for i in ahead:
					await _stand(g, players)
				var was := v._head(d)
				v._stroke(d, c, "smash", side, 0, STEP, hold)
				cut += 1
				var met := -1
				for i in 30:
					await _stand(g, players)
					var head := v._head(d)
					most = maxf(most, head.distance_to(was))
					was = head
					if met < 0 and float(c.anim_tree.get("parameters/b_smash/current_position")) >= float(Athletes.PADEL_STROKES["smash"][1]) - 0.5 * STEP * PadelView._clip_pace(c, "smash"):
						met = i
					var part := _through(c, p["racket"], p["parts"], lines)
					if not part.is_empty():
						through.append("%s's %s (hold %d, step %d): %s" % ["near" if d.i == 0 else "far", act, hold, i, part])
				if met != hold:
					off.append("%s at step %d of %d" % [act, met, hold])
	_check(through.is_empty(), "%d smashes that cut a stroke at its hit: no racket goes through a body [%s]" % [cut, ", ".join(through)])
	_check(most <= SMASH_STEP, "and the racket head moves at most %.2f m a step (%.3f)" % [SMASH_STEP, most])
	_check(off.is_empty(), "and the smash meets the ball as the match lets it go [%s]" % ", ".join(off))
	for p: Dictionary in players:
		(p["char"] as OfficeCharacter).stop_act()
	for i in 20:
		await _stand(g, players)


## One frame with the match standing still: the view and each player's clips.
func _stand(g: PadelGame, players: Array[Dictionary]) -> void:
	g.view.sync(g.sim, STEP, false)
	for p: Dictionary in players:
		var c: OfficeCharacter = p["char"]
		c._process(STEP)
		c.anim_tree.advance(STEP)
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


## The racket's turn from the stroke's hold (PadelView.stroke_hold) about its own handle, signed (radians), or NAN if it
## is turned any other way.
static func _signed_turn(q: Quaternion) -> float:
	var r := PadelView.stroke_hold().inverse() * q
	if absf(r.x) > 0.001 or absf(r.z) > 0.001:
		return NAN
	return wrapf(2.0 * atan2(r.y, r.w), -PI, PI)


## The racket's turn from the stroke's hold (PadelView.stroke_hold) about its own handle (radians), or INF if it is
## turned any other way.
static func _turn_from_hold(q: Quaternion) -> float:
	var r := PadelView.stroke_hold().inverse() * q
	if absf(r.x) > 0.001 or absf(r.z) > 0.001:
		return INF
	return absf(wrapf(2.0 * atan2(r.y, r.w), -PI, PI))


## How much of the racket's face shows to the camera (|cos| of its normal against the way from its head to the camera):
## as drawn (x), and held as the stroke holds it with no turn toward the camera (y; the same head: the turn is about
## the handle). Both through the hand as drawn, with the body's squash and stretch.
static func _shares(rk: PadelRacket, cam: Camera3D) -> Vector2:
	var to_cam := (cam.global_position - rk.global_transform * PadelRacket.HEAD).normalized()
	var plain := (rk.get_parent() as Node3D).global_transform.basis * Basis(PadelView.stroke_hold())
	return Vector2(absf(rk.global_transform.basis.z.normalized().dot(to_cam)), absf(plain.z.normalized().dot(to_cam)))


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
