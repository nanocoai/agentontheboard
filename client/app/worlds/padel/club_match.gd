class_name ClubMatch
extends Node3D
## The world's padel matches on the club's match court (spec/docs/matches.md, contract 5): the live match drawn from
## its timeline at the server's time, its final score for a while after it ends; when none is on, replays of the last
## match's best points; else an empty court that waits for the next match. Four players (people with their own
## characters, bots with theirs), the ball, rallies that fit each point (PadelRally), cheers after points and games,
## and what the scoreboard shows (board_info). The people who play a live match leave the crowd for it (their place
## stays theirs: WorldCrowd.hold) and walk back to it when it is over (WorldCrowd.release). The club names its players as
## the world's HUD and name pills do (player_name). The players are athletes (Athletes.make: people and bots, in their
## padel club wear, their rackets in hand), who run to the ball, wait in the ready stance and play the stroke of each
## hit (Athletes.padel_stroke: a forehand or a backhand by the ball's side, a volley, a smash); without the athletes
## pack, as the office draws them. The racket meets the ball: each hitter stands their stroke's reach from the contact
## (Athletes.racket_reach, _meet_ball), planted there a moment before the stroke, square to the net and held still at
## the hit (_stroke_w), and the stroke's clip is at its contact as the ball arrives, whatever they did before it (the
## club steps the players' animations itself and fades them in quicker than a stroke reaches the ball: _animate, _swing,
## fit_fade). Players run until they are nearly planted, then wait in the ready stance (nobody glides in it). Every
## ball over the net passes over its tape (_meet_ball: the hitters' contacts are lower than the rally's).

const PackIndex := preload("res://app/office/pack_index.gd")
const MOVE_SPEED := 9.0          ## m/s: how fast a player closes on where the rally wants them
const REPLAY_GAP := 1.6          ## seconds between two replays
const FINAL_HOLD := 45.0         ## seconds a match's final score stays on the board after its end, before its replays
const BALL_R := 0.055
const APPROACH_S := 0.15         ## how long before a hit the ball's place says which side it comes to (_stroke)
const SQUARE_IN := 0.25          ## s before a stroke starts: the hitter is planted (when they can run there by then:
                                 ## _meet_ball), turning square to the net and holding still (_stroke_w), so the stroke
                                 ## starts as measured
const STILL_SPEED := 0.8         ## m/s: under it a player stands (the ready stance while the ball is in play), over it runs
const RUNS := ["padel_jog", "padel_sprint", "jog", "sprint", "walk"]
const SQUARE_OUT := 0.35         ## s after the hit: back to turning with the ball
const PLANT_SPEED := 8.0         ## m/s: the fastest a hitter runs to their place for a stroke (under MOVE_SPEED)
const ACT_GAP := 0.1             ## s: a stroke ends this long before the same player's next stroke starts, at the latest
const IN_LINES := 0.3            ## m: how far inside the side and back glass, and from the net, a hitter stands at least
const NET_CLEAR := 0.15          ## m: the least a ball over the net passes above its tape, its lowest point (_meet_ball)
const BOT_CASTS := ["bot-sky", "bot-coral", "bot-mint", "bot-violet", "bot-gold", "bot-blue"]
const LINES := {"winner": "%s: winner!", "smash": "%s: SMASH!", "volley": "%s: volley!", "error": "%s misses"}

var office: Office                ## the padel world (a SportWorld: its crowd lends the players)
var court: Dictionary = {}
var centre := Vector3.ZERO
var tl: PadelTimeline
var mode := "none"               ## live, final, replay, next, none
var match_id := ""
var _match: Dictionary = {}
var _at := 0.0                   ## the match's start, unix seconds (server clock)
var _players: Dictionary = {}    ## id -> {rig, tilt, char, racket, label, pos, base, side}
var _claimed: Dictionary = {}    ## id -> the instance id of their own character, hidden while they play
var _rallies: Dictionary = {}    ## moment index -> PadelRally
var _ball: MeshInstance3D
var _shadow: MeshInstance3D
var _prev_i := -1
var _prev_dt := 0.0
var _replay_list: Array[int] = []
var _replay_k := 0
var _replay_dt := 0.0
var _pick_in := 0.0
var _seed := 0
var _line := ""
var _next: Dictionary = {}


func setup(o: Office, c: Dictionary) -> void:
	office = o
	court = c
	var a: Array = c.get("centre", [0, 0, 0])
	centre = Vector3(float(a[0]), float(a[1]), float(a[2]))
	_ball = MeshInstance3D.new()
	_ball.name = "Ball"
	var sm := SphereMesh.new()
	sm.radius = BALL_R
	sm.height = BALL_R * 2.0
	sm.radial_segments = 14
	sm.rings = 8
	_ball.mesh = sm
	var m := StandardMaterial3D.new()
	m.albedo_color = Color("e4f23f")
	m.roughness = 0.55
	m.emission_enabled = true
	m.emission = Color("d8f03a")
	m.emission_energy_multiplier = 0.35
	_ball.material_override = m
	_ball.visible = false
	add_child(_ball)
	_shadow = MeshInstance3D.new()
	_shadow.name = "BallShadow"
	var q := QuadMesh.new()
	q.size = Vector2(0.16, 0.16)
	q.orientation = PlaneMesh.FACE_Y
	_shadow.mesh = q
	var sh := StandardMaterial3D.new()
	sh.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sh.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	sh.albedo_texture = _dot_texture()
	sh.albedo_color = Color(0, 0, 0, 0.55)
	_shadow.material_override = sh
	_shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_shadow.visible = false
	add_child(_shadow)


func _exit_tree() -> void:
	_release(false)


# --- which match -------------------------------------------------------------------------------------------------

func _world() -> Dictionary:
	var m: Variant = Feed.snapshot.get("matches")
	if m is Dictionary and (m as Dictionary).get("world") is Dictionary:
		return (m as Dictionary)["world"]
	return {}


## A match's length in seconds: the one on the court's (its timeline's end), else the match's `duration`, else its
## timeline's.
func _duration(m: Dictionary) -> float:
	if tl != null and String(m.get("id", "")) == match_id:
		return tl.duration()
	var d := float(m.get("duration", 0.0))
	return d if d > 0.0 else PadelTimeline.from_match(m).duration()


static func _is_padel(m: Variant) -> bool:
	return m is Dictionary and String((m as Dictionary).get("sport", "padel")) == "padel" \
		and (m as Dictionary).get("timeline") is Array and not ((m as Dictionary)["timeline"] as Array).is_empty()


## Whether the world's live match is on now by its own times, read without a timeline (the board asks every frame while
## the court waits for the people): a padel match before the end its `duration` gives (without one: on).
func _live_now() -> bool:
	var live: Variant = _world().get("live")
	if not _is_padel(live):
		return false
	var d := float((live as Dictionary).get("duration", 0.0))
	return d <= 0.0 or Feed.now() - Feed.parse_time(String((live as Dictionary).get("at", ""))) <= d


## The match on the court, of the world's matches (matches.world): the live one, else the newest played one with its
## timeline, whose best points the court plays again; {} with neither.
static func on_court(w: Dictionary) -> Dictionary:
	if _is_padel(w.get("live")):
		return w["live"]
	var played: Variant = w.get("played")
	for p: Variant in played if played is Array else []:
		if _is_padel(p):
			return p
	return {}


## The live match while it plays; then its final score for FINAL_HOLD seconds after its end, by the match's own
## times, whatever the server's state (a server moves a match to `played` within seconds of its end); else the
## newest played match's best points, else the next match's time on the board.
func _pick() -> void:
	var w := _world()
	var pick := on_court(w)
	var want := "none"
	if not pick.is_empty():
		var t := Feed.now() - Feed.parse_time(String(pick.get("at", "")))
		var dur := _duration(pick)
		want = "final" if t <= dur + FINAL_HOLD else "replay"
		if t <= dur and is_same(pick, w.get("live")):
			want = "live"
	_next = w.get("next", {}) if w.get("next") is Dictionary else {}
	if pick.is_empty():
		want = "next" if not _next.is_empty() else "none"
	var id := String(pick.get("id", ""))
	if id != match_id or (pick.is_empty() and not _match.is_empty()):
		_set_match(pick)
	elif not pick.is_empty():
		_match = pick   # the same match, newer: done now, with its sets and winner
	if want == mode and mode == "live":
		_claim()   # people who came in since (the office drops them in after it is on screen)
	if want != mode:
		mode = want
		_replay_k = 0
		_replay_dt = -REPLAY_GAP if mode == "replay" else 0.0   # the replays start with everyone lining up
		_prev_i = -1
		if mode == "live":
			_claim()
		else:
			_release()


func _set_match(m: Dictionary) -> void:
	_release()
	for id: String in _players:
		(_players[id]["rig"] as Node3D).queue_free()
	_players.clear()
	_rallies.clear()
	_match = m
	match_id = String(m.get("id", ""))
	_at = Feed.parse_time(String(m.get("at", "")))
	_seed = match_id.hash()
	_prev_i = -1
	_line = ""
	tl = PadelTimeline.from_match(m) if not m.is_empty() else null
	if tl == null:
		_replay_list.clear()
		return
	_replay_list = tl.best_points(5)
	for id: String in tl.players:
		_add_player(id, tl.players[id])


## Whether the world's people are in (SportWorld.is_crowd_ready; yes for a court without a world). Until then the court
## waits, as a soccer match view does: no match, no players. Making a player loads their athlete's model on the main
## thread, and while a club starts for the first time (decision 98) its shaders are new. There
## Godot 4.7.2 holds one lock for all scene shaders while a new shader compiles on the worker threads, and the
## pipelines a model loaded on the main thread asks for take those threads, each waiting for that lock: the padel club
## froze on most first starts on the Android emulator, as its warm-up ran. Once the people are in, the athletes' models
## are loaded and their shaders built, so the players bring no new shader with them.
func _world_in() -> bool:
	var w := office as SportWorld
	return w == null or w.is_crowd_ready()


## The world's crowd, which lends the players (null without a world, or before its crowd is in).
func _crowd() -> WorldCrowd:
	var w := office as SportWorld
	return w.crowd if w != null and is_instance_valid(w.crowd) else null


## People who play the live match leave the crowd for the court: the crowd holds their character (WorldCrowd.hold), and
## it hides while it plays. People who come in later are taken at the next pick, and so is a new character of someone
## taken already (they left the world and came back during the match).
func _claim() -> void:
	var crowd := _crowd()
	if tl == null or crowd == null:
		return
	var ids: Array[String] = []
	for id: String in tl.players:
		var c: OfficeCharacter = office.characters.get(id)
		if c == null or _claimed.get(id, 0) == c.get_instance_id():
			continue
		ids.append(id)
		c.visible = false
		_claimed[id] = c.get_instance_id()
		if _players.has(id):
			(_players[id]["label"] as Label3D).visible = false   # their name pill follows them instead
	if not ids.is_empty():
		crowd.hold(ids)


## The match is over for the people who played it: they show again where they played and walk back to their places
## (WorldCrowd.release: the crowd walks them there, out through the court's side door). `walk_home` false (the club is
## going away with its world) only shows them again.
func _release(walk_home := true) -> void:
	for id: String in _claimed:
		var c: OfficeCharacter = office.characters.get(id) if office else null
		if c != null:
			c.visible = true
		if _players.has(id):
			(_players[id]["label"] as Label3D).visible = true
	var crowd := _crowd() if walk_home else null
	if crowd != null and not _claimed.is_empty():
		crowd.release(_claimed.keys())
	_claimed.clear()


# --- the players -------------------------------------------------------------------------------------------------

func _add_player(id: String, info: Dictionary) -> void:
	var rig := Node3D.new()
	rig.name = "Player_" + id.validate_node_name()
	add_child(rig)
	var tilt := Node3D.new()
	rig.add_child(tilt)
	var bot := bool(info.get("bot", false))
	var c: OfficeCharacter = Athletes.make(("bot:" + id.trim_prefix("bot:")) if bot else id, player_name(id, info), tilt)
	if c == null and not bot:
		c = PadelView.make_character(id, office, tilt)
	if c != null:
		c.display_name = player_name(id, info)   # named as the world names them, not by their avatar
	if c == null:
		c = _make_bot(id, info, tilt)
	var side := String(info.get("side", "home"))
	var colour := tl.side_colour(side)
	var d := {"rig": rig, "tilt": tilt, "char": c, "side": side, "base": "", "frames": 0, "sized": false}
	if c != null:
		c.position = Vector3.ZERO
		c.rotation = Vector3.ZERO
		c.set_base("idle")
		if c.anim_tree != null:
			c.anim_tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL   # _animate steps it
		d["fade"] = fit_fade(c)
		var rk := PadelRacket.make(colour.darkened(0.1), Color("f3efe6"))
		d["racket"] = rk
		d["in_hand"] = _hold(rk, c, tilt)
	var mine := not bot and id == OfficeActions.me()
	var label := Label3D.new()
	label.text = WorldWords.sentence(Hebrew.say("%s (you)") % WorldWords.name_in(player_name(id, info))) if mine else player_name(id, info)
	label.font_size = 44
	label.pixel_size = 0.0085   # 0.37 m letters: about a name pill's size in the club's overview
	label.outline_size = 12
	label.outline_modulate = Color(0.05, 0.06, 0.1, 0.85)
	label.modulate = colour.lightened(0.45)
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	label.position = Vector3(0, 1.95, 0)
	label.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if mine:   # found at once in a replay: the viewer's own name in their name pill's mint, over the others'
		label.modulate = NamePills.MINT
		label.render_priority = 2
		label.outline_render_priority = 1
	rig.add_child(label)
	d["label"] = label
	var p := centre + _rest_place(id)
	rig.position = p
	rig.rotation.y = PI if side == "home" else 0.0
	d["pos"] = p
	_players[id] = d


## A player as the club names them: a person by their name as the world's HUD and the name pills over people say it
## (Words.name_of, SportWorld.named: their first name), a bot by its own name. The board's pairs, its lines and the
## labels on the court all use it, so the board names the people on the court as everything else in the world does.
static func player_name(id: String, info: Dictionary) -> String:
	if not bool(info.get("bot", false)) and not Feed.person(id).is_empty():
		return Words.name_of(id)
	var bn := String(info.get("name", ""))
	return bn if not bn.is_empty() else id.trim_prefix("bot:").capitalize()


## A bot's character, from its cast (bots carry it), else one of the default bots.
func _make_bot(id: String, info: Dictionary, parent: Node3D) -> OfficeCharacter:
	var cast := String(info.get("cast", ""))
	var cp := cast.split(":", true, 1)
	var def: Dictionary = WorldTheme.cast_def(cp[0], cp[1]) if cp.size() == 2 and PackIndex.has_pack(cp[0]) else {}
	if def.is_empty() or String(def.get("kind", "person")) == "pet":
		cp = PackedStringArray([Office.STAND_IN_PACK, String(BOT_CASTS[absi(id.hash()) % BOT_CASTS.size()])])
		def = PackIndex.character(cp[0], cp[1])
	if def.is_empty():
		return null
	var dir := PackIndex.pack_dir(cp[0])
	var scene := AppQuit.load_now(dir.path_join(String(def["model"])), "PackedScene") as PackedScene
	if scene == null:
		return null
	var c := OfficeCharacter.new()
	parent.add_child(c)
	var name := player_name(id, info)
	if not c.setup({"id": id, "name": name, "avatar": {"name": name}}, def, dir, scene, Packs.downloaded(cp[0])):
		c.queue_free()
		return null
	return c


## The racket in the racket hand (Athletes.racket_bone: an athlete's right, a bot's free hand), PadelView's way, else
## beside the body.
func _hold(rk: PadelRacket, c: OfficeCharacter, tilt: Node3D) -> bool:
	var bone := Athletes.racket_bone(c)
	if c.skeleton != null and c.skeleton.find_bone(bone) >= 0:
		var att := BoneAttachment3D.new()
		att.name = "RacketHand"
		att.bone_name = bone
		c.skeleton.add_child(att)
		att.add_child(rk)
		var s := 1.0 / maxf(0.001, c.skeleton.get_bone_global_rest(c.skeleton.find_bone(bone)).basis.get_scale().x)
		rk.scale = Vector3.ONE * s * PadelView._rig_scale(c)
		rk.position = Vector3(0, -0.02, 0) * s
		rk.rotation = Vector3(deg_to_rad(90), 0, 0)
		return true
	rk.position = Vector3(0.32, 0.5, 0.1)
	rk.rotation = Vector3(0.3, 0, -0.5)
	tilt.add_child(rk)
	return false


## Shortens a player's cross-fades to their quickest stroke's lead (Athletes.quickest_lead: a volley's, a pong's), so
## a stroke's clip is the pose alone when it meets the ball, whatever played before it (the ready stance, a run, idle):
## the racket head is where its reach was measured (Athletes.RACKET_REACH). For the club's own characters (_add_player).
## Returns the fade, in seconds.
static func fit_fade(c: OfficeCharacter) -> float:
	var bt := c.anim_tree.tree_root as AnimationNodeBlendTree if c.anim_tree != null else null
	if bt == null or not bt.has_node(&"base"):
		return 0.0
	var base := bt.get_node(&"base") as AnimationNodeTransition
	base.xfade_time = minf(base.xfade_time, Athletes.quickest_lead(c))
	return base.xfade_time


## Sizes the racket in the world once the hand has its pose (a few frames in): rigs differ in scale. An athlete's is
## the real size (it reads as a padel racket from the club's cameras); a stand-in bot's is smaller, as before. The
## player is held still until then (_move_players), so the breath does not change the size: every racket is the one
## its stroke's reach was measured with (Athletes.RACKET_REACH).
func _size_racket(d: Dictionary) -> void:
	if bool(d["sized"]) or d.get("racket") == null:
		return
	d["frames"] = int(d["frames"]) + 1
	if int(d["frames"]) < 3:
		return
	var rk := d["racket"] as PadelRacket
	var gs := rk.global_transform.basis.get_scale()
	var ts := (d["tilt"] as Node3D).global_transform.basis.get_scale()
	var k := (gs.x + gs.y + gs.z) / maxf(0.0001, ts.x + ts.y + ts.z)
	if k > 0.0001:
		rk.scale *= (1.0 if Athletes.is_athlete(d["char"]) else 0.62) / k
	d["sized"] = true


## Where a player waits between points: their side's half, their own half of it, a few metres from the net.
func _rest_place(id: String) -> Vector3:
	var info: Dictionary = tl.players.get(id, {}) if tl else {}
	var s := 1.0 if String(info.get("side", "home")) == "home" else -1.0
	var half := 1.0 if String(info.get("role", "right")) == "right" else -1.0
	var w := float(court.get("width", 8.7))
	return Vector3(s * half * w * 0.25, 0.0, s * 5.6)


# --- every frame -------------------------------------------------------------------------------------------------

func _process(dt: float) -> void:
	if AppQuit.quitting or not _world_in():
		return   # (once the app quits, a match that would start makes its players in the app's last frames)
	_animate(dt)
	_pick_in -= dt
	if _pick_in <= 0.0:
		_pick_in = 0.5
		_pick()
	if tl == null or mode in ["none", "next"]:
		_ball.visible = false
		_shadow.visible = false
		return
	match mode:
		"live":
			_draw(minf(Feed.now() - _at, tl.duration()), dt, false)   # at its end the `end` moment: the win
		"final":
			_draw(tl.duration(), dt, false)
		"replay":
			_play_replay(dt)


func _play_replay(dt: float) -> void:
	if _replay_list.is_empty():
		_draw(tl.duration(), dt, false)
		return
	_replay_k = _replay_k % _replay_list.size()
	var i := _replay_list[_replay_k]
	var len := tl.moment_length(i)
	_replay_dt += dt
	if _replay_dt > len + REPLAY_GAP:
		_replay_dt = 0.0
		_replay_k = (_replay_k + 1) % _replay_list.size()
		_prev_i = -1
		i = _replay_list[_replay_k]
		len = tl.moment_length(i)
	if _replay_dt < 0.0:
		_draw_rest(dt, i)   # before the first replay: everyone to their places for it, no ball
		return
	if _replay_dt > len:
		# between replays: everyone to their places for the next one, no ball
		_draw_rest(dt, _replay_list[(_replay_k + 1) % _replay_list.size()])
		return
	_draw(float(tl.moments[i]["t"]) + _replay_dt, dt, true)


func _draw(t: float, dt: float, replay: bool) -> void:
	var st := tl.at(t)
	var i := int(st["i"])
	var mo: Dictionary = st["moment"]
	var kind := String(mo.get("kind", ""))
	var mdt := float(st["dt"])
	var targets := {}
	var ball: Variant = null
	var square := {}                 # id -> how square to the net and still they are for a stroke (_stroke_w)
	var soon := {}                   # id -> seconds until their next stroke starts
	if kind == "point":
		var r := _rally(i)
		if r.ok:
			for id: String in _players:
				var p: Variant = r.player_at(id, mdt)
				targets[id] = p if p != null else _rest_place(id)
			if mdt >= r.end_t:
				_line_up(_point_after(i, replay), targets)   # the point is over: to their places for the next
			ball = r.ball_at(mdt)
			# each stroke starts its lead before the hit, as far into its clip as this frame is past its start (a
			# point's first frame, or a club that opens mid-point, starts those under way)
			var from := _prev_dt if _prev_i == i else -INF
			for h: Dictionary in r.hits:
				var sw := _stroke(r, h)
				var ht := float(h["t"]) - float(sw.get("lead", 0.12))
				if from < ht and ht <= mdt and mdt < ht + float(sw.get("secs", 0.34)):
					_swing(String(h["by"]), sw, mdt - ht)
				var w := _stroke_w(mdt, float(h["t"]), ht)
				if w > float(square.get(h["by"], 0.0)):
					square[h["by"]] = w
				if ht > mdt:
					soon[h["by"]] = minf(float(soon.get(h["by"], INF)), ht - mdt)
			if _prev_i == i:
				if _prev_dt < r.end_t and r.end_t <= mdt:
					_point_won(mo, r)
			elif mdt < r.end_t:
				_line = Hebrew.say("Golden point") if bool(mo.get("golden", false)) else (Hebrew.say("Tie-break") if bool(mo.get("tiebreak", false)) and _line.is_empty() else _line)
	else:
		for id: String in _players:
			targets[id] = _rest_place(id)
		_line_up(_point_after(i, replay), targets)
		if _prev_i != i and kind in ["game", "set", "end"]:
			_cheer_side(String(mo.get("side", "")), kind)
	_prev_i = i
	_prev_dt = mdt
	_move_players(targets, dt, ball, square, soon)
	_draw_ball(ball)


## How square to the net and still a hitter is at `mdt` for a stroke that starts at `start` and meets the ball at `hit`
## (0..1): easing in over SQUARE_IN before it starts, 1 through its swing to the hit, easing out over SQUARE_OUT after.
static func _stroke_w(mdt: float, hit: float, start: float) -> float:
	if mdt < start:
		return smoothstep(start - SQUARE_IN, start, mdt)
	if mdt <= hit:
		return 1.0
	return 1.0 - smoothstep(hit, hit + SQUARE_OUT, mdt)


func _draw_rest(dt: float, next := -1) -> void:
	var targets := {}
	for id: String in _players:
		targets[id] = _rest_place(id)
	_line_up(next, targets)
	_move_players(targets, dt, null)
	_draw_ball(null)


## The point shown after moment `i`: the timeline's next moment (when it is a point), or in replays the next replay's.
func _point_after(i: int, replay: bool) -> int:
	if replay:
		return _replay_list[(_replay_k + 1) % _replay_list.size()] if not _replay_list.is_empty() else -1
	return i + 1


## Everyone to where point `next` starts them (`targets`, by id), the server to where they serve from, when it is a
## point: a serve comes half a second into its point, and the serve changes halves point by point, so the players line
## up for it in the time between (after a rally, between points, before a replay), not at their rest places.
func _line_up(next: int, targets: Dictionary) -> void:
	if tl == null or next < 0 or next >= tl.moments.size() or String(tl.moments[next].get("kind", "")) != "point":
		return
	var r := _rally(next)
	if not r.ok:
		return
	for id: String in _players:
		var p: Variant = r.player_at(id, 0.0)
		if p != null:
			targets[id] = p


func _rally(i: int) -> PadelRally:
	if not _rallies.has(i):
		var r := PadelRally.make(tl, i, court, _seed)
		_meet_ball(r)
		_rallies[i] = r
	return _rallies[i]


## Stands each hitter where their racket meets the ball (PadelRally.place_hit), hit by hit: square to the net at the
## hit (_move_players), their stroke's reach (Athletes.racket_reach: where its clip has the racket head at the ball, in
## their own frame) from the contact, on their own half inside the lines, planted there SQUARE_IN before the stroke
## starts when they can run there by then; the ball is met at the racket head (its centre at the reach's height). Each
## hit's stroke is chosen once, here (the hit's "stroke": _stroke), as the place follows from it. A player whose cast
## has no reach listed stays on the contact point, as before. Then every ball over the net passes NET_CLEAR above its
## tape (PadelRally.clear_net): a racket head lower than the rally's contact (a smash at the shoulder, a low volley)
## lifts its flight over the net, the contacts, times and bounces as they are.
func _meet_ball(r: PadelRally) -> void:
	if not r.ok:
		return
	for k in r.hits.size():
		var h: Dictionary = r.hits[k]
		var d: Dictionary = _players.get(String(h["by"]), {})
		var sw := _stroke(r, h)
		h["stroke"] = sw
		if sw.is_empty():
			continue
		var reach: Variant = Athletes.racket_reach(d["char"], String(sw["act"]))
		if not (reach is Vector3):
			continue
		var home := String(d["side"]) == "home"
		var rv := reach as Vector3
		var across := Vector3(-rv.x, 0.0, -rv.z) if home else Vector3(rv.x, 0.0, rv.z)   # a home player faces -z
		var stand := _on_half((h["at"] as Vector3) - across, home)
		var contact := stand + across + Vector3(0.0, rv.y - BALL_R, 0.0)
		r.place_hit(k, contact, stand, float(h["t"]) - float(sw["lead"]) - SQUARE_IN, PLANT_SPEED)
	# a stroke ends before the same player's next one starts (a quick rally, a second serve), so that one starts from
	# its own beginning (always after this one's contact)
	for k in r.hits.size():
		var sw: Dictionary = r.hits[k]["stroke"]
		if sw.is_empty():
			continue
		var start := float(r.hits[k]["t"]) - float(sw["lead"])
		for k2 in range(k + 1, r.hits.size()):
			var h2: Dictionary = r.hits[k2]
			if h2["by"] == r.hits[k]["by"]:
				var next := float(h2["t"]) - float((h2["stroke"] as Dictionary).get("lead", 0.0))
				sw["secs"] = clampf(next - start - ACT_GAP, float(sw["lead"]) + 0.02, float(sw["secs"]))
				break
	r.clear_net(NET_CLEAR)


## A place on a player's own half, IN_LINES inside the side and back glass and away from the net.
func _on_half(p: Vector3, home: bool) -> Vector3:
	var w := float(court.get("width", 8.7)) * 0.5 - IN_LINES
	var l := float(court.get("length", 17.4)) * 0.5 - IN_LINES
	var s := 1.0 if home else -1.0
	return Vector3(clampf(p.x, -w, w), 0.0, s * clampf(p.z * s, IN_LINES, l))


## Steps the players' animations (the club holds their trees: _add_player), first thing each frame, so a stroke started
## in this frame's drawing is where its clip should be when the frame is shown (_swing). A step's cross-fade weight is
## the one at the step's start, so a zero step after it brings the pose to the frame's own time: a volley meets the ball
## inside its cross-fade, where it would lag by a frame.
func _animate(dt: float) -> void:
	for id: String in _players:
		var c: OfficeCharacter = _players[id]["char"]
		if c != null and c.anim_tree != null:
			c.anim_tree.advance(dt)
			c.anim_tree.advance(0.0)


func _move_players(targets: Dictionary, dt: float, ball: Variant, square: Dictionary = {}, soon: Dictionary = {}) -> void:
	for id: String in _players:
		var d: Dictionary = _players[id]
		var rig: Node3D = d["rig"]
		var want: Vector3 = centre + (targets.get(id, _rest_place(id)) as Vector3)
		var from: Vector3 = d["pos"]
		var to := from.move_toward(want, MOVE_SPEED * dt)
		var speed := from.distance_to(to) / maxf(dt, 0.0001)
		d["pos"] = to
		rig.position = to
		# face the net; turn toward the ball while it is in play; square to the net for a stroke, held still, so its
		# racket is where its clip has it at the hit
		var home := String(d["side"]) == "home"
		var net := PI if home else 0.0
		var yaw := net
		if ball != null:
			var bw := centre + (ball as Vector3)
			var dir := bw - to
			if Vector2(dir.x, dir.z).length() > 0.4:
				yaw = yaw + clampf(wrapf(atan2(dir.x, dir.z) - yaw, -PI, PI), -1.0, 1.0) * 0.8
		var free := lerp_angle(float(d.get("yaw", rig.rotation.y)), yaw, minf(1.0, dt * 10.0))
		d["yaw"] = free
		var sq := float(square.get(id, 0.0))
		rig.rotation.y = lerp_angle(free, net, sq)
		if d["char"] != null:
			(d["char"] as OfficeCharacter).hold_still(sq if bool(d["sized"]) else 1.0)   # sized held still: _size_racket
		if _claimed.has(id):
			# the person's own character waits hidden where they play, so their name pill is over them on court
			var oc: OfficeCharacter = office.characters.get(id)
			if oc != null and oc.get_instance_id() == _claimed[id]:
				oc.global_position = rig.global_position
		var c: OfficeCharacter = d["char"]
		if c == null:
			continue
		_size_racket(d)
		var mv := "idle"
		if speed > STILL_SPEED:
			# an athlete runs to the ball, the racket carried up in front: a sprint at full speed, else a jog (the
			# office's casts walk: Athletes.padel_run); the ready stance only once they are nearly planted, so nobody
			# glides in it
			mv = Athletes.padel_run(c, speed > 4.0)
		elif ball != null:
			mv = Athletes.padel_stance(c)
		var base := String(d["base"])
		if mv != base and not base.is_empty() and float(soon.get(id, INF)) < float(d.get("fade", 0.0)) \
				and (base in RUNS or speed <= STILL_SPEED):
			# their stroke starts before another clip could fade in: it fades in from the one that plays (a cross-fade
			# cut short drops the clip before it at once), unless they would glide in it
			mv = base
		if String(d["base"]) != mv:
			d["base"] = mv
			c.set_base(mv)
		if ball != null:
			c.look_at_point(centre + (ball as Vector3), 0.7)


func _draw_ball(ball: Variant) -> void:
	_ball.visible = ball != null
	_shadow.visible = ball != null
	if ball == null:
		return
	var p := centre + (ball as Vector3) + Vector3(0, BALL_R, 0)
	_ball.position = p
	_shadow.position = Vector3(p.x, centre.y + 0.026, p.z)
	var k := clampf(1.0 - (ball as Vector3).y / 4.0, 0.3, 1.0)
	_shadow.scale = Vector3.ONE * (0.6 + 0.6 * k)
	(_shadow.material_override as StandardMaterial3D).albedo_color.a = 0.55 * k


## The stroke a hit asks of its player (Athletes.padel_stroke): {act, secs, lead}, chosen once, when the club places the
## hit (_meet_ball keeps it in the hit). The ball's side is the side it comes from, as the player faces the net: where
## it is a moment before the hit (APPROACH_S), across from the contact point (where the hitter stands follows from the
## stroke, so it cannot say the side). {} without the character.
func _stroke(r: PadelRally, h: Dictionary) -> Dictionary:
	if h.has("stroke"):
		return h["stroke"]   # chosen once, as the club placed the hit (_meet_ball)
	var id := String(h["by"])
	var d: Dictionary = _players.get(id, {})
	var c: OfficeCharacter = d.get("char")
	if c == null:
		return {}
	return Athletes.padel_stroke(c, String(h["kind"]), approach_side(r, h, String(d["side"])))


## Where a hit's ball comes from across its hitter as they face the net (+: their +X, their left; Athletes.padel_stroke
## takes the forehand on the racket's side): the ball a moment before the hit (APPROACH_S) against the contact point; 0
## for the serve (the hitter tosses it up).
static func approach_side(r: PadelRally, h: Dictionary, side: String) -> float:
	var before: Variant = r.ball_at(float(h["t"]) - APPROACH_S)
	if String(h["kind"]) == "serve" or not (before is Vector3):
		return 0.0
	var dx := (before as Vector3).x - (h["at"] as Vector3).x
	return dx * (-1.0 if side == "home" else 1.0)   # a home player faces -z: their +X is the court's -x


## Starts a hit's stroke `ago` seconds into its clip (the frame came that long after the stroke's start: do_act), so
## the clip is at its contact as the ball arrives.
func _swing(id: String, sw: Dictionary, ago: float) -> void:
	var d: Dictionary = _players.get(id, {})
	var c: OfficeCharacter = d.get("char")
	if c == null or sw.is_empty():
		return
	c.do_act(String(sw["act"]), float(sw["secs"]), maxf(ago, 0.0))


## A rally is over: the winners cheer (the one who won it most), the others grumble; the board's line says how.
func _point_won(mo: Dictionary, r: PadelRally) -> void:
	var by := r.by
	var name := player_name(by, tl.players.get(by, {}))
	if r.how == "error" and int(mo.get("shots", 1)) <= 1:
		_line = Hebrew.say("Double fault")
	else:
		_line = WorldWords.sentence(Hebrew.say(String(LINES.get(r.how, "%s wins it"))) % WorldWords.name_in(name))
	for id: String in _players:
		var c: OfficeCharacter = _players[id]["char"]
		if c == null:
			continue
		if String(_players[id]["side"]) == r.winner_side:
			if id == by or r.how == "error" or bool(mo.get("highlight", false)):
				c.do_act("cheer", 0.9)
			c.set_expression("happy", false, 1.5)
		else:
			if id == by or bool(mo.get("highlight", false)):
				c.do_act("grump", 0.8)
			c.set_expression("grumpy", false, 1.2)


## A game, a set or the match won: the side's players cheer (dance at the end), the others are sad.
func _cheer_side(side: String, kind: String) -> void:
	var team := tl.side_name(side) if side in ["home", "away"] else ""
	match kind:
		"game":
			_line = WorldWords.sentence(Hebrew.say("Game: %s") % _pair_name(side, true)) if not team.is_empty() else _line
		"set":
			_line = WorldWords.sentence(Hebrew.say("Set: %s") % _pair_name(side, true))
		"end":
			_line = WorldWords.sentence(Hebrew.say("%s win!") % _pair_name(side, true))
	for id: String in _players:
		var c: OfficeCharacter = _players[id]["char"]
		if c == null:
			continue
		if String(_players[id]["side"]) == side:
			c.do_act("dance" if kind == "end" else "cheer", 2.4 if kind == "end" else 1.2)
			c.set_expression("excited" if kind == "end" else "happy", false, 2.0)
		elif kind != "game":
			c.do_act("grump", 1.0)
			c.set_expression("tired", false, 2.0)


## A side as the board names it: its players as the court shows them ("Patch & Nova"), else its team name. In a
## sentence (`in_sentence`, the board's line), each name isolated (WorldWords.name_in).
func _pair_name(side: String, in_sentence := false) -> String:
	var names := PackedStringArray()
	for id in tl.side_players(side):
		var n := player_name(id, tl.players[id])
		names.append(WorldWords.name_in(n) if in_sentence else n)
	if not names.is_empty():
		return " & ".join(names)
	return WorldWords.name_in(tl.side_name(side)) if in_sentence else tl.side_name(side)


# --- the scoreboard ----------------------------------------------------------------------------------------------

## What the scoreboard shows now: state (live, final, replay, next, starting, none), info (top right), the sides' names
## and colours, the games of each set, the points of the game, and a line about the last point. While the court waits
## for the world's people (_world_in), a match that is on now is starting: the court is still empty.
func board_info() -> Dictionary:
	if not _world_in() and _live_now():
		return {"state": "starting", "info": "", "names": ["", ""], "line": Hebrew.say("A match is starting")}
	match mode:
		"next":
			var at := String(_next.get("at", ""))
			return {"state": "next", "info": Words.day_time(at) if not at.is_empty() else "", "names": ["", ""],
				"line": Hebrew.say("The next match plays here")}
		"none":
			return {"state": "none", "info": "", "names": ["", ""], "line": Hebrew.say("Matches play here")}
	if tl == null:
		return {"state": "none"}
	var t := 0.0
	match mode:
		"live":
			t = minf(Feed.now() - _at, tl.duration())
		"final":
			t = tl.duration()
		"replay":
			if _replay_list.is_empty():
				t = tl.duration()
			else:
				# the replayed point's own score from its line-up (_replay_dt under 0) to its end
				var i := _replay_list[_replay_k % _replay_list.size()]
				t = float(tl.moments[i]["t"]) + clampf(_replay_dt, 0.0, tl.moment_length(i) - 0.01)
	var st := tl.at(t)
	var score: Dictionary = st["score"]
	var mo: Dictionary = st["moment"]
	var tb := bool(mo.get("tiebreak", false))
	var pts := PadelTimeline.point_text(score.get("points", [0, 0]) as Array, tb, tl.golden())
	var info := ""
	match mode:
		"live":
			if String(mo.get("kind", "")) == "point":
				info = (Hebrew.say("SET %d · TIE-BREAK") % int(mo.get("set", 1))) if tb else (Hebrew.say("SET %d · GAME %d") % [int(mo.get("set", 1)), int(mo.get("game", 1))])
			else:
				info = String(mo.get("kind", "")).to_upper()
		"final":
			pts = ["", ""]
			info = Hebrew.say("GAME, SET AND MATCH")
		"replay":
			info = Hebrew.say("BEST POINTS %d/%d") % [_replay_k % maxi(1, _replay_list.size()) + 1, _replay_list.size()]
	var cols := tl.set_columns(int(st["i"]))
	if mode == "final" and _match.get("sets") is Array:
		cols = _match["sets"]
	return {"state": mode, "info": info, "names": [_pair_name("home"), _pair_name("away")],
		"colours": [tl.side_colour("home"), tl.side_colour("away")], "sets": cols, "points": pts, "line": _line}


static func _dot_texture() -> Texture2D:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = 32
	t.height = 32
	return t
