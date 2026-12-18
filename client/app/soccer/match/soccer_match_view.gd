class_name SoccerMatchView
extends Node3D
## The match's players and ball, drawn from the plan (SoccerPlan) at any time: show_at(t) puts every player and the
## ball where the plan has them then, so a seek, a replay or slow motion is only another t.
##
## The players are athletes (Athletes: each person and each bot with their own look, as in the club), dressed by the
## shop's match kit (_dress, MatchKit.dress: the team's shirt with the player's number and name, the keeper's shirt
## and gloves in goal, the person's own boots, gloves or bands and headband; the rest off); SoccerTags draws their
## numbers and names over them. Their moves are the match's by name (SoccerMoves: jog, sprint, dribble, the keeper's
## ready stance, pass, shot, header, tackle, dive, catch...): a cast's clip of that name, else the nearest one it has
## (today's sport and office clips). Each player's own animation tree is driven from the plan's time, not the clock,
## through four clips at most (standing, jogging, sprinting, and the act of the moment) whose times are set every
## frame, so the foot meets the ball at the plan's time in any slow motion. Dives, headers and cheers also roll or lift
## the whole character. A scorer's own celebration plays through Celebrate, driven by the plan's time (it runs where
## the plan takes them); the clip under it is its base move.
##
## Frame: the match's (SoccerPitch): x along the pitch, y up, z across, +z the near side; metres.

const CHAR_SCALE := 1.15              ## the characters a little over their office size, to read at broadcast distance
                                      ## (on the stand-in ground; in the club, its people's own size: setup's char_size)
const PackIndex := preload("res://app/office/pack_index.gd")
const SPRINT_FROM := 4.4              ## a run starts to look like a sprint from this speed (m/s)
const SPRINT_FULL := 6.2              ## and is one from this speed
const TURN := 9.0                     ## how fast a player turns to where they face (the gap shrinks by e each 1/9 s)
const TURN_MAX := 15.7                ## and at most this fast (rad/s: about 15 degrees a frame at 60 frames a second)
const CELE_LEAD := 1.0                ## a scorer faces their celebration's way this long before it starts (slowing into
                                      ## it), so they do not turn to the ball and back round when it starts (s)
## A cast's cheer has the arms level, the left one lower: from where a match is watched, nobody sees any joy in that. So
## who cheers at a goal has both arms up beside their head: how far each bone turns up (rad; the shoulder, the elbow),
const ARMS_UP := {"armS": 0.85, "armE": 0.3, "cardS": -0.85, "cardE": -0.3}
const ARMS_BEAT := 0.14               ## this much further (a share) with each jump, and as much less between them;
const ARMS_IN := 0.15                 ## they go up, and down again, in this long (s)
const HOP := 0.3                      ## and they jump this high (m),
const HOP_EVERY := 0.8                ## at once and then every so often, in step with the cheer's own clip (s),
const HOP_AIR := 0.5                  ## in the air for this long (s)
const NEAR_SIDE := Vector2(0.0, 1.0)  ## where the cameras of a match stand, from the pitch: who stands and cheers turns half
                                      ## that way, so their face and both arms are to be seen

class Rig:
	var i := 0
	var root: Node3D
	var tilt: Node3D
	var c: OfficeCharacter
	var body: MeshInstance3D           ## the stand-in body when the cast cannot load
	var tree: AnimationTree
	var nodes: Array[AnimationNodeAnimation] = []   ## standing, jogging, sprinting, act
	var over: AnimationNodeBlend2      ## the act over the rest: over all of it, or (its filter on) the arms and the body
	var doing: SoccerPlan.Act          ## the act it was set for last
	var arms := {}                     ## the arms' bones (ARMS_UP) -> how each is turned at rest
	var up := 0.0                      ## how far the arms are up (0 to 1)
	var clips := PackedStringArray(["", "", "", ""])
	var cele: Celebrate                ## the scorer's own celebration, while one plays (driven by the plan's time)
	var lens := {}                     ## clip -> seconds
	var clip_of := {}                  ## move -> the clip it plays (SoccerMoves.clip, once for each move)
	var tag_h := 1.7                   ## the top of the player's head, a little over it: their tag goes above (m)
	var acts: Array[SoccerPlan.Act] = []
	var celes: Array[SoccerPlan.Act] = []   ## their celebrations (acts), to face each one's way before it starts
	var yaw := 0.0
	var run_phase := 0.0
	var face := ""
	var colour := Color.WHITE

const NODES := ["a", "b", "c", "x"]   ## the tree's clips: standing, jogging, sprinting, the act
const SEEKS: Array[StringName] = [&"parameters/sa/seek_request", &"parameters/sb/seek_request",
	&"parameters/sc/seek_request", &"parameters/sx/seek_request"]   ## and their times (set every frame)
const LOCO := &"parameters/loco/blend_amount"   ## standing to running
const PACE := &"parameters/pace/blend_amount"   ## jogging to sprinting
const ACT := &"parameters/act/blend_amount"     ## the act over them

var plan: SoccerPlan
var pitch: SoccerPitch
var rigs: Array[Rig] = []
var ball: MeshInstance3D
var _ball_shadow: MeshInstance3D
var _ring: MeshInstance3D
var _ring_mat: StandardMaterial3D
var _ball_basis := Basis.IDENTITY
var _last_t := -INF
var carrier := -1                      ## the player on the ball at the time shown (-1: nobody)
var char_scale := CHAR_SCALE           ## the characters' size over their office size (setup's char_size)
var run_on: SoccerRunOn                ## the players' way on to the pitch while the match begins (SoccerLive), or null: until
                                       ## it is done it has the players on their way, and the ball, instead of the plan
var _office: Node
const SummitStadium := preload("res://app/soccer/summit/summit_stadium.gd")
var _summit: SummitStadium
var _contacts: MultiMesh


## Makes the players and the ball for the plan. `office`: the office, for its people's characters as it draws them.
## `char_size`: the characters' size over their office size (the club's people keep theirs on its pitch: 1).
func setup(p: SoccerPlan, office: Node, pitch_node: SoccerPitch = null, char_size := CHAR_SCALE) -> void:
	begin(p, office, pitch_node, char_size)
	while not make_next():
		pass


## The same, one player at a time, for a place that goes on meanwhile (SoccerLive): begin once, then make_next in each
## frame until it answers true.
func begin(p: SoccerPlan, office: Node, pitch_node: SoccerPitch = null, char_size := CHAR_SCALE) -> void:
	plan = p
	pitch = pitch_node
	char_scale = char_size
	name = "Match"
	_office = office
	_build_ball()
	if office is SoccerWorld and (office as SoccerWorld).summit != null:
		_summit = (office as SoccerWorld).summit
		_summit.start_match(self, plan, ball)
		_contacts = _summit.contact_shadows(self, plan.players.size(), _ball_shadow.material_override)


## Makes the next player; true when everyone is here already.
func make_next() -> bool:
	if rigs.size() >= plan.players.size():
		return true
	rigs.append(_make_rig(rigs.size(), _office))
	return false


## Only the ball and its marks on the grass, for a place that draws them before a match needs them (SoccerWorld).
func only_ball() -> void:
	name = "MatchBall"
	_build_ball()
	ball.position.y = SoccerPlan.BALL_R
	_ball_shadow.position.y = 0.03
	_ring.position.y = 0.025
	_ring.visible = true


## The ring under the one on the ball: on in the wide views, off up close and in replays, as on TV.
var labels := true


## Draws the match at plan time t. `dt`: plan seconds since the last frame (0 when paused; a jump of more than a
## second, or back, is a seek: nothing smooths across it).
func show_at(t: float, dt: float) -> void:
	if run_on != null and run_on.done(t):
		run_on = null
	var seek := absf(t - _last_t) > 1.0 or t < _last_t - 0.001
	_last_t = t
	var b := _ball_place(t)
	ball.position = b
	ball.visible = run_on == null or run_on.ball_here(t)
	_ball_shadow.visible = ball.visible
	_ball_spin(t, dt, seek)
	_ball_shadow.position = Vector3(b.x, 0.03, b.z)
	var hgt := maxf(0.0, b.y - SoccerPlan.BALL_R)
	_ball_shadow.scale = Vector3.ONE * (1.0 + hgt * 0.25)
	(_ball_shadow.material_override as StandardMaterial3D).albedo_color.a = clampf(0.55 - hgt * 0.07, 0.12, 0.55)
	carrier = plan.carrier(t) if run_on == null else run_on.carrier(t, plan.carrier(t))
	for r in rigs:
		_pose(r, t, dt, seek, plan.eyes(r.i, t, b), carrier)
	_carrier_ring(carrier)
	_net(t)
	if _summit != null:
		_summit.place_shadows(_contacts, rigs)
		_summit.play_at(self, plan, t)


## Where the ball is at plan time t: the plan's place for it, or with the one who brings it on (run_on).
func _ball_place(t: float) -> Vector3:
	var b := plan.ball(t)
	return b if run_on == null else run_on.ball(t, b)


## Player i stands facing `yaw` (this node's frame) from plan time t on: the next show_at goes on from there, so someone
## who was here already turns to the match instead of jumping round (SoccerLive).
func start_from(i: int, yaw: float, t: float) -> void:
	rigs[i].yaw = yaw
	_last_t = t


## Where the ball is now, in this node's frame.
func ball_at() -> Vector3:
	return ball.position


## Where a player's tag goes (over their head), in the world.
func tag_point(r: Rig) -> Vector3:
	return r.root.to_global(Vector3(0.0, r.tag_h, 0.0))


# --- making the players --------------------------------------------------------------------------------------------------

func _make_rig(i: int, office: Node) -> Rig:
	var pp := plan.players[i]
	var r := Rig.new()
	r.i = i
	r.acts = plan.acts_of(i)
	for a in r.acts:
		if a.kind == "celebration":
			r.celes.append(a)
	r.root = Node3D.new()
	r.root.name = "P%d_%s" % [i, pp.id.validate_node_name()]
	add_child(r.root)
	r.tilt = Node3D.new()
	r.tilt.scale = Vector3.ONE * char_scale
	r.root.add_child(r.tilt)
	var tp := plan.tl.player(pp.id)
	if not Athletes.def_of(pp.id).is_empty():   # every player is an athlete (make_cast would stand a bot in for one)
		r.c = make_cast(Athletes.cast_of(pp.id), pp.id, pp.name, r.tilt)
	if r.c == null and not Feed.person(pp.id).is_empty():   # without the athletes pack: as the office draws them
		r.c = PadelView.make_character(pp.id, office, r.tilt)
	if r.c == null:
		r.c = make_cast(tp.cast if tp != null and not tp.cast.is_empty() else "default:bot-sky", pp.id, pp.name, r.tilt)
	_dress(r, pp)
	if r.c != null:
		_drive(r)
	r.tag_h = (r.c.head_top() if r.c != null else 1.5) * char_scale + 0.08
	return r


## The player's look in their side's kit (dress); a capsule in the side's colour (the keeper's for the keeper) when the
## cast cannot load.
func _dress(r: Rig, pp: SoccerPlan.PlayerPlan) -> void:
	var team := plan.tl.teams[pp.team]
	r.colour = team.keeper_colour if pp.keeper else team.colour
	if r.c == null:
		r.body = _stand_in_body(r.colour)
		r.tilt.add_child(r.body)
		return
	dress(r.c, r.i)


## The team look, in one place: the shop's match kit (MatchKit.dress) puts on the side's shirt with player i's number
## (the keeper's shirt in goal), their own gear for soccer from what they wear in the world (the timeline's worn, from
## the feed's shop; a bot wears only the shirt) and takes the rest off.
func dress(c: OfficeCharacter, i: int) -> void:
	var tl := plan.tl
	var pp := plan.players[i]
	var tp := tl.player(pp.id)
	var worn := {} if tp == null or tp.bot else tl.worn_of(pp.id)
	MatchKit.dress(c, worn, tl.catalog, {"colour": tl.teams[pp.team].colour, "against": tl.teams[1 - pp.team].colour,
		"side": pp.team, "number": pp.number, "keeper": pp.keeper, "sport": "soccer", "name": pp.name})
	if _summit != null and c != null:
		var team := tl.teams[pp.team]
		_summit.team(c, team.keeper_colour if pp.keeper else team.colour)


## A character for a cast ref ("pack:id") with this name: the bots of a match, and anyone the office has no
## character for. Null when the cast cannot load.
static func make_cast(ref: String, id: String, display: String, parent: Node3D) -> OfficeCharacter:
	var cp := ref.split(":", true, 1)
	var pack := cp[0] if cp.size() > 1 else Office.STAND_IN_PACK
	var cid := cp[1] if cp.size() > 1 else cp[0]
	var def := WorldTheme.cast_def(pack, cid)
	if def.is_empty() or String(def.get("kind", "person")) == "pet":
		pack = Office.STAND_IN_PACK
		def = PackIndex.character(pack, "bot-sky")
	var dir := PackIndex.pack_dir(pack)
	if def.is_empty() or dir.is_empty():
		return null
	var scene := AppQuit.load_now(dir.path_join(String(def["model"])), "PackedScene") as PackedScene
	if scene == null:
		return null
	var c := OfficeCharacter.new()
	parent.add_child(c)
	var packs := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("Packs")
	var person := {"id": id, "name": display, "avatar": {"name": display, "cast": ref}}
	if not c.setup(person, def, dir, scene, packs != null and bool(packs.call("downloaded", pack))):
		c.queue_free()
		return null
	return c


func _stand_in_body(colour: Color) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cap := CapsuleMesh.new()
	cap.radius = 0.32
	cap.height = 1.4
	mi.mesh = cap
	var m := StandardMaterial3D.new()
	m.albedo_color = colour
	m.roughness = 0.5
	mi.material_override = m
	mi.position.y = 0.7
	return mi


## The character's own animation tree, driven from here: standing, jogging and sprinting blended by speed, and the
## act of the moment over them; each clip's time is set every frame (seek nodes), the tree only mixes.
func _drive(r: Rig) -> void:
	var tree := r.c.anim_tree
	if tree == null or r.c.anim_player == null:
		return
	var lib := r.c.anim_player.get_animation_library(&"")
	if lib != null:
		for n in lib.get_animation_list():
			if String(n) != "RESET":
				r.lens[String(n)] = lib.get_animation(n).length
	var bt := AnimationNodeBlendTree.new()
	for k in 4:
		var an := AnimationNodeAnimation.new()
		an.animation = &"idle"
		bt.add_node(NODES[k], an, Vector2(0, 120 * k))
		var sk := AnimationNodeTimeSeek.new()
		bt.add_node("s" + NODES[k], sk, Vector2(200, 120 * k))
		bt.connect_node("s" + NODES[k], 0, NODES[k])
		r.nodes.append(an)
		r.clips[k] = "idle"
	var pace := AnimationNodeBlend2.new()
	bt.add_node("pace", pace, Vector2(400, 180))
	bt.connect_node("pace", 0, "sb")
	bt.connect_node("pace", 1, "sc")
	var loco := AnimationNodeBlend2.new()
	bt.add_node("loco", loco, Vector2(600, 60))
	bt.connect_node("loco", 0, "sa")
	bt.connect_node("loco", 1, "pace")
	var act := AnimationNodeBlend2.new()
	r.c.upper_only(act)
	act.filter_enabled = false
	r.over = act
	for b: String in ARMS_UP if r.c.skeleton != null else {}:
		var k := r.c.skeleton.find_bone(b)
		if k >= 0:
			r.arms[k] = r.c.skeleton.get_bone_rest(k).basis.get_rotation_quaternion() * Quaternion(Vector3.BACK, float(ARMS_UP[b]))
	bt.add_node("act", act, Vector2(800, 120))
	bt.connect_node("act", 0, "loco")
	bt.connect_node("act", 1, "sx")
	bt.connect_node("output", 0, "act")
	tree.tree_root = bt
	tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	tree.active = true
	r.tree = tree


## The clip this character has for a move (SoccerMoves: the move's own, else the nearest it has).
func _clip(r: Rig, move: String) -> String:
	var c: Variant = r.clip_of.get(move)
	if c == null:
		c = SoccerMoves.clip(move, r.lens)
		r.clip_of[move] = c
	return c


## The tree's clip k: plays `clip` at time `at`, weighed by `w` in its blend (none for the standing clip); a clip
## weighed 0 is not played, so it is given no time.
func _set_clip(r: Rig, k: int, clip: String, at: float, blend: StringName, w: float) -> void:
	if not blend.is_empty():
		r.tree.set(blend, w)
		if w <= 0.0:
			return
	if clip.is_empty():
		return
	if r.clips[k] != clip:
		r.clips[k] = clip
		r.nodes[k].animation = StringName(clip)
	r.tree.set(SEEKS[k], clampf(at, 0.0, float(r.lens.get(clip, 1.0))))


# --- each frame -----------------------------------------------------------------------------------------------------------

func _pose(r: Rig, t: float, dt: float, seek: bool, b: Vector3, carrier: int) -> void:
	var pp := plan.players[r.i]
	# the plan's, or their own way on to the pitch as the match begins (run_on: nobody plays a ball that is not here)
	var coming := run_on != null and run_on.on_way(r.i, t)
	var p2 := plan.pos(r.i, t)
	r.root.position = Vector3(p2.x, 0.0, p2.y)
	if coming:
		r.root.position = run_on.place(r.i, t)
		p2 = Vector2(r.root.position.x, r.root.position.z)
	var v := run_on.vel(r.i, t) if coming else plan.vel(r.i, t)
	var sp := v.length()
	var act := _act_at(r, t)
	if act != null and run_on != null and (coming or not run_on.plays(act)):
		act = null
	var tau := t - act.t if act != null else 0.0
	# facing: the act's way, else where the player runs, else the ball; a scorer about to celebrate already faces its
	# way while slowing into it (CELE_LEAD). They turn to it (TURN, at most TURN_MAX), at once only after a seek.
	var dir := Vector2.ZERO
	if act != null and act.dir != Vector2.ZERO and not act.kind in SoccerMoves.FREE_FACING:
		dir = act.dir
	else:
		var next := _celebration_after(r, t)
		if next != null:
			dir = next.dir
		elif sp > 1.2:
			dir = v / sp
		else:
			dir = Vector2(b.x, b.z) - p2
			if act != null and act.arms:
				dir = dir.normalized() + NEAR_SIDE
	if dir.length() > 0.05:
		var want := atan2(dir.x, dir.y)
		if seek:
			r.yaw = want
		else:
			var most := TURN_MAX * absf(dt)
			r.yaw += clampf(angle_difference(r.yaw, want) * (1.0 - exp(-absf(dt) * TURN)), -most, most)
	r.root.rotation.y = r.yaw
	# the whole character: rolled into a dive, lifted off the ground, up for a header, a hop in a cheer
	var roll := 0.0
	var lift := 0.0
	if act != null:
		match act.kind:
			"dive":
				var k := tau / maxf(0.1, act.dur)
				roll = act.side * 1.3 * _ss(0.05, 0.2, k) * (1.0 - _ss(0.62, 0.9, k))
				lift = 0.35 * sin(PI * clampf((tau - 0.12) / 0.5, 0.0, 1.0))
			"header":
				lift = _jump(r, act) * sin(PI * clampf((tau - SoccerMoves.CONTACT["header"] + 0.3) / 0.6, 0.0, 1.0))
			"cheer":
				lift = HOP * _hop(tau) * (1.0 - _ss(0.5, 2.2, sp))
			"celebration":
				if act.style.is_empty():
					lift = HOP * _hop(tau)   # the plain one: the cheer's
	r.tilt.rotation = Vector3(0.0, 0.0, roll)
	r.tilt.position.y = lift
	_celebrate(r, act, tau)
	if r.tree == null:
		if r.body != null:
			r.body.rotation.x = clampf(sp * 0.04, 0.0, 0.3)
		return
	# standing (the keeper's ready stance near his goal, the ball in his hands) and running (jogging into sprinting),
	# by speed
	var stand := "idle"
	var hold := carrier == r.i and plan.leg_at(t) != null and plan.leg_at(t).kind == "held" \
		and (run_on == null or run_on.planned(t))
	if pp.keeper and t < plan.end_at:
		var own_goal := -plan.goal_of(pp.team, t).x
		stand = "hold" if hold else ("ready" if absf(b.x - own_goal) < plan.L * 1.1 else "idle")
	var on_ball := carrier == r.i and not hold
	var w_run := _ss(0.5, 2.2, sp)
	var w_sprint := 0.0 if on_ball else _ss(SPRINT_FROM, SPRINT_FULL, sp)
	var stride := clampf(1.5 + 0.12 * sp, 1.5, 2.4)
	if seek:
		r.run_phase = fmod(t * 1.37 + r.i * 0.29, 1.0)
	elif not r.c.dropping() and not (coming and run_on.in_air(r.i, t)):   # in the air the legs wait
		r.run_phase = fmod(r.run_phase + sp * dt / stride, 1.0)
	# the act of the moment over both: a move by its name, or a celebration's base move under Celebrate
	var w_act := 0.0
	var face := "focus" if sp > 3.0 or carrier == r.i else "neutral"
	var move := act.kind if act != null else ""
	var w_base := 1.0
	if move == "celebration":
		# its base move: running (the plan moves them) or a cheer, cross-faded where it changes
		face = "excited"
		w_base = _cheering(act, tau)
		move = "cheer" if w_base > 0.0 else ""
		w_run *= 1.0 - w_base
	var ca := _clip(r, stand)
	_set_clip(r, 0, ca, fmod(t + r.i * 0.37, float(r.lens.get(ca, 1.0))), &"", 0.0)
	var cb := _clip(r, "dribble" if on_ball else "jog")
	var cc := _clip(r, "dribble" if on_ball else "sprint")
	_set_clip(r, 1, cb, r.run_phase * float(r.lens.get(cb, 0.6)), LOCO, w_run)
	# sprinting over jogging when the cast has a clip of its own for it (today's casts run with the same clip for both:
	# then the sprint's stays off rather than play it twice)
	_set_clip(r, 2, cc, r.run_phase * float(r.lens.get(cc, 0.6)), PACE, w_sprint if cc != cb else 0.0)
	if act != r.doing:
		r.doing = act
		# the arms go up in the middle of a run: the legs run on
		r.over.filter_enabled = act != null and act.arms and plan.vel(r.i, act.t).length() > 0.5
	if not move.is_empty():
		var cx := _clip(r, move)
		var cl := float(r.lens.get(cx, 1.0))
		var at := tau
		match String(SoccerMoves.TIMING.get(move, "real")):
			"fit":
				at = tau / maxf(0.05, act.dur) * cl
			"loop":
				at = fmod(tau, cl)
		var ramp_in := 0.06 if move in ["pass", "shot", "header", "poke", "punt", "throw"] else 0.15
		w_act = _ss(0.0, ramp_in, tau) * (1.0 - _ss(act.dur - 0.22, act.dur, tau)) * w_base
		_set_clip(r, 3, cx, at, ACT, w_act)
		if act.kind != "celebration":
			face = String(SoccerMoves.FACE.get(move, face))
	else:
		_set_clip(r, 3, r.clips[3], 0.0, ACT, 0.0)
	r.tree.advance(0.0)
	var up := act != null and (act.arms or act.kind == "celebration" and act.style.is_empty())
	r.up = float(up) if seek else move_toward(r.up, float(up), absf(dt) / ARMS_IN)
	if r.up > 0.0:
		_arms_up(r, _ss(0.0, 1.0, r.up), _hop(tau) if up else 0.0)
	if face != r.face:
		r.face = face
		r.c.set_expression(face, false, 1.0e6)
	r.c.look_at_point(to_global(b), 0.7 if act == null else 0.3)


## The arms up (ARMS_UP) over what the clips do with them, by `w` (0 to 1); `hop`: how far up their jump is (0 to 1).
func _arms_up(r: Rig, w: float, hop: float) -> void:
	var sk := r.c.skeleton
	for k: int in r.arms:
		var rest := sk.get_bone_rest(k).basis.get_rotation_quaternion()
		var to := rest.slerp(r.arms[k], 1.0 - ARMS_BEAT + 2.0 * ARMS_BEAT * hop)
		sk.set_bone_pose_rotation(k, sk.get_bone_pose_rotation(k).slerp(to, w))


## Who cheers jumps: how far up they are `tau` seconds into it (0 to 1).
static func _hop(tau: float) -> float:
	var u := fmod(tau, HOP_EVERY)
	return sin(PI * u / HOP_AIR) if u < HOP_AIR else 0.0


## A scorer's own celebration (an act "celebration" with its style): Celebrate plays it on the character, its time the
## plan's (any speed, seeks, replays); off again outside it. The plain one (no style) is the cheer under it only.
func _celebrate(r: Rig, act: SoccerPlan.Act, tau: float) -> void:
	var on := act != null and act.kind == "celebration" and not act.style.is_empty() and r.c != null
	if not on:
		if r.cele != null and is_instance_valid(r.cele):
			r.cele.active = false
		return
	if r.cele == null or not is_instance_valid(r.cele) or r.cele.act != act.style or not is_equal_approx(r.cele.room, act.room):
		if r.cele != null and is_instance_valid(r.cele):
			r.cele.queue_free()
		r.cele = Celebrate.drive(r.c, act.style, act.room)
		if r.cele == null:
			return
	r.cele.active = true
	r.cele.t = clampf(tau, 0.0, r.cele.dur)


## How far a celebration's base move is a cheer at tau (0 running, 1 cheering), over 0.2 s where it changes.
static func _cheering(act: SoccerPlan.Act, tau: float) -> float:
	var on := 0.0
	for i in 5:
		var k := (tau - 0.05 * float(i)) / maxf(0.05, act.dur)
		if k < 0.0 or Celebrate.base_move(act.style, k) != "cheer":
			break
		on = 0.05 * float(i)
	if Celebrate.base_move(act.style, tau / maxf(0.05, act.dur)) != "cheer":
		return 0.0
	return 1.0 if tau < 0.2 else _ss(0.0, 0.2, on)


## How high a header's jump goes: the head up to the ball (its height when it meets it, the plan's), a little at least.
func _jump(r: Rig, act: SoccerPlan.Act) -> float:
	var head := r.tag_h - 0.08
	var ball_y := plan.ball(act.t + float(SoccerMoves.CONTACT["header"])).y
	return clampf(ball_y - head + 0.12, 0.1, 0.6)


## The celebration player r starts within CELE_LEAD after t, or null.
func _celebration_after(r: Rig, t: float) -> SoccerPlan.Act:
	for a in r.celes:
		if a.t > t and a.t - t <= CELE_LEAD:
			return a
	return null


## The act player r is in at t (the latest one started that has not ended), or null.
func _act_at(r: Rig, t: float) -> SoccerPlan.Act:
	var lo := 0
	var hi := r.acts.size() - 1
	var found := -1
	while lo <= hi:
		var mid := (lo + hi) >> 1
		if r.acts[mid].t <= t:
			found = mid
			lo = mid + 1
		else:
			hi = mid - 1
	for k in range(found, maxi(-1, found - 3), -1):
		var a := r.acts[k]
		if t < a.t + a.dur:
			return a
	return null


static func _ss(a: float, b: float, x: float) -> float:
	var k := clampf((x - a) / maxf(0.0001, b - a), 0.0, 1.0)
	return k * k * (3.0 - 2.0 * k)


# --- the ball ---------------------------------------------------------------------------------------------------------------

func _build_ball() -> void:
	ball = MeshInstance3D.new()
	ball.name = "Ball"
	var sp := SphereMesh.new()
	sp.radius = SoccerPlan.BALL_R
	sp.height = SoccerPlan.BALL_R * 2.0
	sp.radial_segments = 24
	sp.rings = 12
	ball.mesh = sp
	var m := ShaderMaterial.new()
	m.shader = preload("res://app/soccer/match/soccer_ball.gdshader")
	ball.material_override = m
	add_child(ball)
	_ball_shadow = MeshInstance3D.new()
	var q := PlaneMesh.new()
	q.size = Vector2(0.55, 0.55)
	_ball_shadow.mesh = q
	_ball_shadow.material_override = _blob(Color(0.02, 0.05, 0.02, 0.55))
	_ball_shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_ball_shadow)
	_ring = MeshInstance3D.new()
	var rq := PlaneMesh.new()
	rq.size = Vector2(1.5, 1.5)
	_ring.mesh = rq
	_ring_mat = _blob(Color(1, 1, 1, 0.8), true)
	_ring.material_override = _ring_mat
	_ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_ring.visible = false
	add_child(_ring)


## A soft round mark on the grass (the ball's shadow), or a ring (under the player on the ball).
func _blob(c: Color, ring := false) -> StandardMaterial3D:
	var g := Gradient.new()
	if ring:
		g.offsets = PackedFloat32Array([0.0, 0.62, 0.72, 0.86, 1.0])
		g.colors = PackedColorArray([Color(1, 1, 1, 0), Color(1, 1, 1, 0), Color(1, 1, 1, 1), Color(1, 1, 1, 0.9), Color(1, 1, 1, 0)])
	else:
		g.set_color(0, Color(1, 1, 1, 1))
		g.set_color(1, Color(1, 1, 1, 0))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5)
	gt.fill_to = Vector2(1.0, 0.5)
	gt.width = 64
	gt.height = 64
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_texture = gt
	m.albedo_color = c
	m.render_priority = 1
	return m


## The ball turns as it rolls (and keeps turning in the air), by the distance it moved.
func _ball_spin(t: float, dt: float, seek: bool) -> void:
	if seek or dt == 0.0:
		ball.basis = _ball_basis
		return
	var a := _ball_place(t - absf(dt))
	var d := Vector3(ball.position.x - a.x, 0.0, ball.position.z - a.z)
	var moved := d.length()
	if moved > 0.0005:
		var axis := Vector3.UP.cross(d / moved).normalized()
		_ball_basis = Basis(axis, moved / SoccerPlan.BALL_R * signf(dt)) * _ball_basis
		_ball_basis = _ball_basis.orthonormalized()
	ball.basis = _ball_basis


func _carrier_ring(on_ball: int) -> void:
	_ring.visible = on_ball >= 0 and on_ball < rigs.size() and labels and ball.visible
	if not _ring.visible:
		return
	var r := rigs[on_ball]
	_ring.position = Vector3(r.root.position.x, 0.025, r.root.position.z)
	_ring_mat.albedo_color = Color(r.colour.lightened(0.2), 0.85)


## The net bulges for a moment where a goal went in.
func _net(t: float) -> void:
	if pitch == null:
		return
	var lg := plan.leg_at(t)
	if lg != null and lg.kind == "net" and t >= lg.t0:
		var tau := t - lg.t0
		var amount := 0.32 * _ss(0.05, 0.22, tau) * exp(-maxf(0.0, tau - 0.22) * 2.2)
		pitch.hit_net(signf(lg.b.x), lg.b, amount)
	else:
		pitch.hit_net(-1.0, Vector3.ZERO, 0.0)
		pitch.hit_net(1.0, Vector3.ZERO, 0.0)
