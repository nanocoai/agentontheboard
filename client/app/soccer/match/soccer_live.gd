class_name SoccerLive
extends Node
## The match being played, on the soccer club's own pitch: while the feed has a live match with its timeline, everyone in
## the club sees their friends and themselves play it there, with nothing to press (docs/soccer-match.md, "Live in the
## club"). The same plan and the same drawing as the watch's (SoccerPlan, SoccerMatchView, under SoccerWorld.pitch), at
## the server's clock; no replays, no captions, no score of its own (the scoreboard's is LiveScore's).
##
## The players: their characters leave the crowd (WorldCrowd.hold) and stand where the pitch shows them, out of sight
## (`model`), so their name pill, a press on them and the camera's Follow work as anywhere in the club. At a goal, in
## the frame in which the ball is in: "GOAL!" over it (GoalWord), who watches jumps, and the crowd is heard.
##   a match starts while the club is open: everyone there cheers at once, and its players run on from where they stand
##       (SoccerRunOn) as soon as the next part of it is planned (READY) and the players are made, a little each frame
##       (MAKE_MS, one player a frame); the rest is planned while it plays (REST_MS). With a goal in its first seconds
##       they drop in at their places instead, so it is seen
##   the club opens during a match: they come in on the pitch, at their places (person_in: never first at the warm-up)
##   the match ends: the winners come together and cheer (SoccerPlan.meeting), and HOME_AFTER later everyone walks back
##       from where they are, in the match's kit until they are at their places; the same at once when the feed loses the
##       match
##   another match starts: it is taken at once; who plays in both runs on from where they are
##
## The watch (SoccerWatch) takes the pitch over while it is open (take_over: this match as it is, with nothing to build
## again) and gives it back (give_back), so there is never a second match on the pitch.
##
## It costs nothing while no match is on, and next to nothing while nobody can see the match (seen): then nothing is
## drawn and nobody is moved; the next frame that shows the pitch has everyone where the clock has them.
##
## Once the app quits (AppQuit.quitting), the match does nothing more in a frame: no player is made in the app's last
## frames, as in the padel club (ClubMatch).

const READY := 15.0                ## the match goes on to the pitch once its next 15 s are planned: its players and the
                                   ## ball take up to 12 to join it
const MAKE_SHARE := 0.3            ## until then the plan gets this share of each frame (SoccerPlan.work), so a slow device
const MAKE_MS := [4.0, 30.0]       ## does not wait long for it: at least and at most this much (ms),
const LOAD_MS := 100.0             ## and at most this while the club still loads: its frames are long then
const REST_MS := 2.0               ## while the match plays, the rest of the plan gets this much of a frame
const HOME_AFTER := 10.0           ## the players walk back this long after the end: the winners have come together
                                   ## (SoccerPlan.meeting) and been glad for a while
const CATCH_UP := 0.25             ## a clock that is behind goes this much faster until it is right
const JUMP := 2.0                  ## and jumps when it is further off than this (s)
const STAGGER := 0.09              ## the players set off one after the other, this far apart (s)
const CHEER_WITHIN := 2.0          ## a goal the clock passed longer ago than this (it jumped) is not cheered any more
const QUIET := 7.0                 ## after a goal nobody says "Zzz…" for this long at least (s)
const BALL_GOES := 0.3             ## the ball shrinks away in the last of the match's time on the pitch (s)
const ROOM := 3.0                  ## round the pitch and over it, for who runs out of it and who jumps (m)
const AHEAD := 1.1                 ## the camera hears of the ball this much before its time, as it takes about as long to
                                   ## come after it (WorldCamera.show_play; s)

var world: SoccerWorld
var tl: SoccerTimeline             ## the match on the pitch, or on its way there; null without one
var plan: SoccerPlan
var view: SoccerMatchView          ## its players and the ball (a child of the club's pitch), once they are being made
var on := false                    ## the match is on the pitch, and its players with it
var watch: Node                    ## the watch that has the pitch now, or null
var word: GoalWord                 ## "GOAL!" over a goal; made with the first match
var _clock := NAN                  ## the server's time less this device's ticks (s), as the match follows it
var _t := 0.0                      ## the plan's time of the last frame
var _frame_us := 0                 ## when that frame began (µs)
var _heard := 1                    ## the next of the match's moments whose whistle may come (_whistles; the first's apart)
var _ball_in := -INF               ## a run-on's: when its ball comes into play, and the first whistle with it (match time)
var _claimed: Dictionary = {}      ## a player's id -> the instance id of their character, held for the match
var _dressed: Dictionary = {}      ## an id -> [the instance id of a character in a match's kit (until they are back), that
                                   ## match's id]
var _coming: Dictionary = {}       ## players who came in during the match and are not to be seen before it is on the pitch
var _stats: SoccerStats = SoccerStats.new("club") if Bench.args.has("soccer-stats") else null


func _init(of: SoccerWorld = null) -> void:
	world = of
	name = "Live"
	process_priority = -10         # before the camera and the name pills, which follow the players


func _ready() -> void:
	Feed.changed.connect(func(sections: PackedStringArray) -> void:
		if "matches" in sections:
			look())
	look()


## The feed's live soccer match, with its timeline, until it is over (LiveScore); {} without one.
static func match_now() -> Dictionary:
	var m := WorldFeed.live_match()
	var at := LiveScore.of(m) if String(m.get("sport", "soccer")) == "soccer" else {}
	return m if not at.is_empty() and not bool(at["over"]) else {}


## The feed's matches changed: the live one is taken to the pitch, and one the feed no longer has goes.
func look() -> void:
	if watch != null:
		return   # looked at again when the watch gives the pitch back
	var m := match_now()
	if tl != null:
		if String(m.get("id", "")) == tl.id or (m.is_empty() and _over()):
			_honour()
			return   # the same one; or it is over, and its players cheer a little longer (_process)
		_clear()
	if m.is_empty():
		return
	tl = SoccerWatch.read(m)
	if Feed.now() - tl.starts_at > tl.duration:
		tl = null   # its time is over, though it never says so
		return
	plan = SoccerPlan.new()
	plan.begin(tl, world.area)
	_heard = 1
	_ball_in = -INF
	_clock = NAN
	_t = now()
	_frame_us = Time.get_ticks_usec()
	set_process(true)
	if world.is_crowd_ready():
		cheer(world, [])   # in this very frame: on a slow device it takes a moment until the players come


## The server's player of the match, once the feed has the match done: they go to the middle of who comes together
## (SoccerPlan.honour), and the watch that takes the match over has them.
func _honour() -> void:
	if plan == null or not tl.best.is_empty():
		return
	var m := SoccerWatch.find_match(tl.id)
	var best := String(m.get("best", ""))
	if String(m.get("state", "")) == "done" and tl.has_player(best):
		tl.best = best
		plan.honour(best, now())


## The match's clock: the server's time since its start, in seconds (SoccerTimeline's t). Feed.now() can step back by up
## to a second when a whole snapshot comes (its time has whole seconds), never ahead of the server's; so the latest it
## has been is the nearest to it.
func now() -> float:
	return (Time.get_ticks_msec() / 1000.0 + _clock if not is_nan(_clock) else Feed.now()) - tl.starts_at


func _tick(delta: float) -> float:
	var at := Feed.now() - Time.get_ticks_msec() / 1000.0
	if is_nan(_clock) or absf(at - _clock) > JUMP:
		_clock = at
	else:
		_clock = maxf(_clock, minf(at, _clock + delta * CATCH_UP))
	return now()


func _over() -> bool:
	return tl.phase_at(maxf(now(), Feed.now() - tl.starts_at)) == "end"


func _process(_delta: float) -> void:
	if AppQuit.quitting:
		return   # (once the app quits, the match would make its players in the app's last frames)
	var t_us := Time.get_ticks_usec()
	var delta := (t_us - _frame_us) / 1000000.0   # how long the frame was: Godot's own says 0.13 s of any longer one
	_frame_us = t_us
	_change_back()
	if watch != null:
		return
	if tl == null:
		if _dressed.is_empty() and (world.camera_rig as WorldCamera).go_with(false):
			set_process(false)   # everyone is home
		return
	var was := _t
	_step(delta)
	if tl != null and on:
		_whistles(was, _t)
	if _stats != null:
		_stats.frame(delta, Time.get_ticks_usec() - t_us)


## A frame of the match: the start of its plan, then its players, one a frame; from then on everyone where the clock has
## them, and the rest of the plan.
func _step(delta: float) -> void:
	var t := _tick(delta)
	if t > tl.duration + HOME_AFTER:
		_clear()
		look()
		return
	# the club's people first: no new character is made while the club still builds its shaders (ClubMatch._world_in)
	var people_in := world.is_crowd_ready()
	if on:
		plan.work(REST_MS)
	elif plan.made_to < t + READY or not (people_in or plan.made):
		plan.work(clampf(delta * 1000.0 * MAKE_SHARE, MAKE_MS[0], MAKE_MS[1] if people_in else LOAD_MS))
	elif people_in and _make_next():
		_kick_off(t)
	if not on:
		return
	_claim()
	_dress_next()
	var rig := world.camera_rig as WorldCamera
	rig.show_play(PackedVector3Array([world.to_world(Vector3(-plan.L, 0.0, 0.0)), world.to_world(Vector3(plan.L, 0.0, 0.0))]),
		world.to_world(plan.ball(t + AHEAD) if t < plan.end_at else Vector3(0.0, 0.0, plan.meet_front())))
	if t < tl.duration:
		rig.go_with(true)
	if seen():
		if not view.visible:
			_show(true)
		view.show_at(t, t - _t)
		if view.carrier >= 0:
			world.pills.at_ball = plan.players[view.carrier].id
		var left := tl.duration + HOME_AFTER - t
		if left < BALL_GOES:
			view.ball.scale = Vector3.ONE * maxf(left / BALL_GOES, 0.01)   # the ball goes with the match
		_place()
	elif view.visible:
		_show(false)
	word.step(delta)
	for m in tl.goals(t):
		if m.t > _t and t - m.t < CHEER_WITHIN:
			cheer(world, _claimed.keys(), true)
			Sfx.play("sc_cheer")
			if view.visible and GoalWord.fresh(t - m.t):
				word.say(tl, m, view.to_global(GoalWord.over(plan, m)), GoalWord.sights(plan, m, view))
	if _t < plan.end_at and t >= plan.end_at and t - plan.end_at < CHEER_WITHIN:
		cheer(world, _claimed.keys(), true)
		Sfx.play("sc_cheer")
	_t = t


## The referee's whistles, heard in the club as in the watch (SoccerWatch._moment): one at a kickoff, three at half time
## and at the end, as the clock passes them from `a` to `b`. The first kickoff's comes as its ball comes into play after
## the run-on (SoccerRunOn.ball_t). None that the clock jumped past (CHEER_WITHIN: a tab that slept, a late start).
func _whistles(a: float, b: float) -> void:
	if tl.moments.is_empty():
		return
	var first := maxf(tl.moments[0].t, _ball_in)
	if first > a and first <= b and b - first < CHEER_WITHIN:
		Sfx.play("sc_whistle")
	while _heard < tl.moments.size() and tl.moments[_heard].t <= b:
		var m := tl.moments[_heard]
		_heard += 1
		if m.t <= a or b - m.t >= CHEER_WITHIN:
			continue
		match m.kind:
			"kickoff":
				Sfx.play("sc_whistle")
			"half_time", "end":
				Sfx.play("sc_whistle3")


# --- on to the pitch -------------------------------------------------------------------------------------------------

## The match's players and the ball, one player at a time, out of sight until everyone is here; true when they are.
func _make_next() -> bool:
	if view == null:
		view = SoccerMatchView.new()
		world.pitch.add_child(view)
		view.begin(plan, world, null, 1.0)   # the club's people at their own size, as in the stands
		_show(false)
	return view.make_next()


## The match goes on to the pitch, its players with it: `coming` says whether they are seen to come on (_come_on).
func _kick_off(t: float, coming := true) -> void:
	on = true
	_claim()
	if word == null:
		word = GoalWord.new()
		word.name = "GoalWord"
		word.keep_off = world.hud_boxes
		word.names = world.name_boxes
		world.float_text.add_sibling(word)   # over the names and the bubbles, under the HUD
	word.warm(tl)
	view.show_at(t, 0.0)
	if coming:
		_come_on(t)
	_place()
	_show_pills()
	world.pills.playing(plan.players.map(func(p: SoccerPlan.PlayerPlan) -> String: return p.id))
	_t = t


## Who was in the club runs on from where they stand (SoccerRunOn), the farthest first. Who came in during the match drops
## in at their place, as everyone does who comes in, and so does everyone when a goal falls too early for a run-on
## (SoccerRunOn.settle). A player who is not in the club is just there.
func _come_on(t: float) -> void:
	var far: Array = []   # who runs on: [how far, the player]
	for i in plan.players.size():
		var c: OfficeCharacter = world.characters.get(plan.players[i].id)
		if c != null and not _coming.has(c.person_id):
			far.append([c.global_position.distance_to(view.to_global(view.rigs[i].root.position)), i])
	far.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
	var run_on := SoccerRunOn.new(plan)
	for k in far.size():
		var i: int = far[k][1]
		run_on.send(i, world.ways_on((world.characters[plan.players[i].id] as OfficeCharacter).global_position), t + STAGGER * k)
	if not far.is_empty() and run_on.settle(t):
		view.run_on = run_on
		_ball_in = run_on.ball_t
	for i in plan.players.size():
		var c: OfficeCharacter = world.characters.get(plan.players[i].id)
		if c == null:
			continue
		if view.run_on != null and run_on.ways.has(i):
			view.start_from(i, c.rotation.y - world.pitch.rotation.y, t)
		elif view.rigs[i].c != null and seen() and not Bench.args.has("no-intro"):
			view.rigs[i].c.drop_in(16.0, 0.1 + (i % 4) * 0.12)


## Someone comes into the club (SoccerWorld._spawn). A player of the match is held at once: they come in on the pitch, as
## soon as it has the match; until then neither they nor their name pill are to be seen.
func person_in(id: String) -> void:
	if tl == null or not tl.has_player(id):
		return
	_hold(id)
	if not on:
		_coming[id] = true
		world.pills.remove(id)


func _show_pills() -> void:
	for id: String in _coming:
		if world.characters.has(id):
			world.pills.add(id)
	_coming.clear()


## The players' characters leave the crowd for the match: everyone's as it goes on to the pitch, and later a new one of
## someone who left the club and came back, or whom the watch gave back to the crowd.
func _claim() -> void:
	for p in plan.players:
		var c: OfficeCharacter = world.characters.get(p.id)
		if c != null and (int(_claimed.get(p.id, 0)) != c.get_instance_id() or not world.crowd.is_held(p.id)):
			_hold(p.id)


func _hold(id: String) -> void:
	var c: OfficeCharacter = world.characters[id]
	_claimed[id] = c.get_instance_id()
	world.crowd.hold([id])
	c.land()
	c.model.visible = false
	c.process_mode = Node.PROCESS_MODE_DISABLED


## The players' characters go where the pitch shows them.
func _place() -> void:
	for r in view.rigs:
		var c: OfficeCharacter = world.characters.get(plan.players[r.i].id)
		if c != null:
			c.global_position = view.to_global(r.root.position)
			c.rotation.y = world.pitch.rotation.y + r.yaw


## Everyone in the club cheers but those in `playing` (ids): a match begins. At a `goal`, and at the final whistle, they jump
## for joy, at once, but who dozes or is away sleeps on, and for a while nobody says "Zzz…".
static func cheer(club: Node, playing: Array, goal := false) -> void:
	var chars: Variant = club.get("characters")
	var crowd := club.get("crowd") as WorldCrowd
	for id: Variant in chars if chars is Dictionary else {}:
		var c: Variant = chars[id]
		if not is_instance_valid(c) or not c is OfficeCharacter or playing.has(String(id)):
			continue
		if not goal:
			(c as OfficeCharacter).do_act("cheer", randf_range(2.2, 3.4))
		elif crowd == null or crowd.awake(String(id)):
			(c as OfficeCharacter).do_act("jump", randf_range(2.6, 3.3))
	if goal and crowd != null:
		crowd.hush(QUIET)


# --- off it again ----------------------------------------------------------------------------------------------------

## The pitch is empty again: the players show where they are on it and walk back to their places from there.
func _clear() -> void:
	if on:
		if not view.visible:
			view.show_at(_t, 0.0)   # nobody saw the pitch: to where they are by now
		_place()
	for id: String in _claimed:
		var c: OfficeCharacter = world.characters.get(id)
		if c != null and c.get_instance_id() == int(_claimed[id]):
			c.visible = true
			c.model.visible = true
			c.process_mode = Node.PROCESS_MODE_INHERIT
	_show_pills()
	if is_instance_valid(word):
		word.clear()
	world.pills.playing([])
	world.pills.at_ball = ""
	(world.camera_rig as WorldCamera).show_play()
	var back := _claimed.keys()
	_claimed.clear()
	if view != null and is_instance_valid(view):
		view.queue_free()
	view = null
	plan = null
	tl = null
	on = false
	if world.crowd != null:
		world.crowd.release(back)


## The players' own characters get the match's kit while nobody sees them, one a frame, so they walk back in it.
func _dress_next() -> void:
	for i in plan.players.size():
		var id := plan.players[i].id
		var kit: Array = [_claimed.get(id), tl.id]
		if _claimed.has(id) and _dressed.get(id) != kit:
			_dressed[id] = kit
			view.dress(world.characters.get(id), i)
			return


## Who is back at their place wears the club's own kit again (nobody in a sport world wears the shop's things, but in a
## match).
func _change_back() -> void:
	for id: String in _dressed.keys():
		var c: OfficeCharacter = world.characters.get(id)
		if c == null or c.get_instance_id() != int(_dressed[id][0]):
			_dressed.erase(id)
		elif not world.crowd.is_held(id) and not c.is_walking():
			_dressed.erase(id)
			MatchKit.undress(c, {}, {})
			if world.summit != null:
				world.summit.club(c)


# --- the watch -------------------------------------------------------------------------------------------------------

## Whether the match `m` is the one here.
func plays(m: Dictionary) -> bool:
	return tl != null and String(m.get("id", "")) == tl.id and String(m.get("state", "")) == tl.state \
		and is_equal_approx(SoccerTimeline.start_of(m), tl.starts_at)


## The watch opens on the club's pitch with the match `m`: the pitch is its own until give_back. The match here, when it
## is that one: {tl, plan, view}, with everyone in their places (the plan may still be in the making: SoccerPlan.work);
## else {}: this one waits out of sight, or goes when it is over (also when `m` is that same match, done: it is watched
## again from its start).
func take_over(by: Node, m: Dictionary) -> Dictionary:
	watch = by
	if tl == null:
		return {}
	if not plays(m):
		if _over():
			_clear()
		elif view != null:
			_show(false)
		return {}
	plan.need(now())
	while not _make_next():
		pass
	if not on:
		_kick_off(_tick(0.0), false)
	word.clear()   # the watch has its own
	view.run_on = null
	_show(true)
	return {"tl": tl, "plan": plan, "view": view}


## The watch closes. True when the match it showed is the one here: it goes on at the clock (or is over, and its players
## walk back from where the watch showed them). False when it was another one: the watch takes its own off the pitch.
func give_back(by: Node, shown: SoccerMatchView) -> bool:
	if watch != by:
		return false
	watch = null
	set_process(true)
	var same := tl != null and is_instance_valid(view) and shown == view
	if same:
		for id: String in _claimed:
			var c: OfficeCharacter = world.characters.get(id)
			if c != null:
				c.visible = true
		view.labels = true
		_t = _tick(0.0)
		if match_now().is_empty():
			_clear()
	look()
	return same


# --- what is to be seen ----------------------------------------------------------------------------------------------

## Whether anyone can see the match now: not while a full-screen panel (the shop, the watch, a panel on a phone) covers
## the world, nor while the camera has none of the pitch in view; but always while its players are on their way there,
## and while the camera follows one of them.
func seen() -> bool:
	if get_viewport().disable_3d or Sheet.covers_all(get_tree()):
		return false
	if view != null and view.run_on != null:
		return true
	var followed := world.camera_rig.following
	return (followed != null and _claimed.values().has(followed.get_instance_id())) or _pitch_in_view()


func _pitch_in_view() -> bool:
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return true
	var half: Vector2 = (world.area["size"] as Vector2) * 0.5 + Vector2(ROOM, ROOM)
	var box := world.pitch.global_transform * AABB(Vector3(-half.x, 0.0, -half.y), Vector3(half.x * 2.0, ROOM, half.y * 2.0))
	for side: Plane in cam.get_frustum():
		if range(8).all(func(k: int) -> bool: return side.is_point_over(box.get_endpoint(k))):
			return false
	return true


func _show(yes: bool) -> void:
	view.visible = yes
	view.process_mode = Node.PROCESS_MODE_INHERIT if yes else Node.PROCESS_MODE_DISABLED
