class_name SoccerWatch
extends Control
## "Watch the match": a world's soccer match, full screen over the office (main.gd hides the office while it plays,
## as for the padel game). Live at its time (the match clock is the server's clock minus the match's start), or as a
## replay later, with pause, skip to the next highlight, a time bar to seek, and back to live.
##
## The match is the feed's (matches.world: the live one, else the newest played one with its timeline; contract 5,
## spec/docs/matches.md) or, until the server sends matches, one from SoccerStandIn with the world's people.
## The timeline (SoccerTimeline) becomes the choreography (SoccerPlan) once; SoccerMatchView draws its players and ball
## at the match clock, and SoccerCamera films it. Where: in the soccer club (a world with the stadium's pitch anchor,
## SoccerWorld: `pitch`, `area`, `crowd`, `characters`; club_of) on its own pitch, with its stands, light and crowd
## (the players leave the crowd while the watch is open: crowd.hold and release). A live match is on that pitch already
## (SoccerLive): the watch takes it over as it is and gives it back when it closes. Anywhere else on a stand-in ground
## of the club's size in a world of its own (SoccerArena with its SoccerPitch). After each goal: the scorer up close (through
## their celebration), then the goal again in slow motion from two angles while the clock waits, then on to the kickoff (the
## walk back is skipped); a live match falls behind by the replay and wins it back a little faster than real time (never
## ahead of live). After the final whistle the winners, who come together, with the full-time card beside them, for as long
## as somebody looks. The score shown is always the timeline's at the clock.
##
## open(opts): match (a match in the contract's shape) or id (one of the feed's: when the feed no longer has it, the
## watch says so plainly); without either, the feed's match or else the stand-in with size (5, 7 or 11 a side),
## seed, and live (true: it started `at` seconds ago). at: start at this match time; evening (bool, else from the
## match's local hour); speed (1). The player of the match is the server's (`best`, sent once the match is done): a
## live match reads its match from the feed again at the end, and shows the line once the server has sent it.
##
## Keys: Space pause, Right or N skip to the next highlight, Left back 10 s, L live, Esc close.

signal finished

const REPLAY_SLOW := 0.45
const REPLAY_BEFORE := 3.0         ## the replay starts this long before the goal
const REPLAY_AFTER := 1.0
const GOAL_WIDE := GoalWord.LIFE   ## a goal stays in the wide view while "GOAL!" is over it, and then
const CELEBRATE := 3.2             ## the scorer is up close until this long after it (and then the replay), at least,
const CELEBRATE_MAX := 6.0         ## and to just after their celebration ends, at most
const CATCH_UP := 0.25             ## live, after a replay: this much faster than real time until back where it was
const BEFORE_KICKOFF := 1.6        ## after a replay the clock goes on from this long before the restart
const SAVE_CLOSE := 2.2            ## the keeper up close after a save
const JOY_AFTER := 0.9             ## this long after the final whistle the picture goes to who comes together
const MAX_FRAME := 0.1
const WARM_SLOW := 0.05            ## at the start, frames slower than this are still drawing things a first time

var office: Node
var match_dict: Dictionary = {}
var stand_in := false
var missing := false               ## the match asked for (by id) is not in the feed: nothing to show but that
var tl: SoccerTimeline
var plan: SoccerPlan
var live := false
var t := 0.0                       ## the match clock (the timeline's t)
var paused := false
var speed := 1.0
var behind := 0.0                  ## live: how far behind live the viewer is (chosen, or a replay's)
var catch := 0.0                   ## live: the part of `behind` that replays made, to win back
var replay: Dictionary = {}        ## the goal replay on screen: {goal (Moment), from, to, played (seconds of it shown)}
var shown := 0.0                   ## the time the 3D shows (the clock, or the replay's)
var longer := 0.0                  ## and how long it has gone on since the clock stands at the plan's end (s): who reads
                                   ## the full-time card still sees the people behind it move
var vp: SubViewport
var world: Node3D
var club: Node3D                   ## the soccer club the match is drawn in (its pitch, light and crowd), or null
var lender: SoccerLive             ## who has the club's pitch while no watch is open, or null
var _held: Array[String] = []      ## the club's people who play (taken from its crowd while the watch is open)
var _board_score := PackedInt32Array([-1, -1])   ## what the club's scoreboard shows (_show_board)
var _board_s := -1.0                              ## and of which second of the match (INF: it is over)
var cam: Camera3D
var arena: SoccerArena
var pitch_node: SoccerPitch
var view: SoccerMatchView
var director: SoccerCamera
var hud: SoccerHud
var tags: SoccerTags
var word: GoalWord                 ## "GOAL!" over the goal, as one falls
var captions: SoccerCaptions       ## the Game Master's lines for the match's moments, when it has them
var status_pill: Control           ## main.gd's connection pill ("Reconnecting…"; Hud.status_pill), or null: _keep_pill
var _pill_moved := false           ## it stands under the score now
var _pill_base := NAN              ## its own place where no HUD keeps it (HudRoom keeps it as the meta "home")
var _pill_score := Rect2()         ## the score's corner as _keep_pill read it last (SoccerHud.kept_clear), read again
var _pill_read_ms := -1            ## PILL_READ_MS after (-1: when the pill comes up), or at once when the match's size
var _pill_read_size := Vector2.ZERO ## or its card changes: so a frame that shows the pill makes no dictionary
var _pill_read_card := ""
var _pill_reads := 0               ## how often it was read (tests)
const PILL_READ_MS := 500
var _tex: TextureRect
var _opts: Dictionary = {}
var kick_heard := -INF             ## the plan's time of the last kick heard
var reached := -INF                ## the furthest the clock got since it was set (a seek): the moments up to it have
                                   ## fired, so a live clock that steps back (a new snapshot resets the feed's clock)
                                   ## fires none of them twice, and the score keeps them
var seen := -INF                   ## the furthest the picture has been at all: a seek back keeps it (bar_goals)
var play_again := ""   ## "Play again" was pressed: the level of the next practice match (MatchSheet asks for it)
var _closed := false
var _last_shown := -INF
var _dragging := false
var _replays_done := {}            ## goal t -> true (each goal's replay plays once)
var _built := false
var _warm := -1                    ## frames drawn since the match was built, while the clock waits for them; -1: runs
var _warm_fast := 0                ## fast frames in a row while warming
var _said_you := false             ## the viewer read which player is theirs (lines_for_you)
var _stats: SoccerStats = SoccerStats.new("watch") if Bench.args.has("soccer-stats") else null


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	focus_mode = Control.FOCUS_ALL
	vp = SubViewport.new()
	vp.handle_input_locally = false
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var root := get_tree().root
	Quality.apply_viewport(vp)
	vp.msaa_3d = root.msaa_3d
	vp.mesh_lod_threshold = root.mesh_lod_threshold
	vp.use_debanding = true
	add_child(vp)
	_tex = TextureRect.new()
	_tex.texture = vp.get_texture()
	_tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_tex.stretch_mode = TextureRect.STRETCH_SCALE
	_tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tex.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_tex)
	world = Node3D.new()
	world.name = "Stadium"
	vp.add_child(world)
	cam = Camera3D.new()
	cam.near = 0.2
	cam.far = 600.0
	world.add_child(cam)
	cam.current = true
	tags = SoccerTags.new()
	tags.name = "Tags"
	tags.watch = self
	add_child(tags)
	word = GoalWord.new()
	word.name = "GoalWord"
	word.camera = cam
	word.keep_off = _boxes
	word.names = _names
	add_child(word)
	captions = SoccerCaptions.new()
	captions.name = "Captions"
	captions.watch = self
	add_child(captions)
	hud = SoccerHud.new()
	hud.name = "Hud"
	hud.watch = self
	add_child(hud)
	_resize()
	get_viewport().size_changed.connect(_resize)
	grab_focus()


func _resize() -> void:
	var px := Vector2i(get_viewport().get_visible_rect().size * get_viewport().get_final_transform().get_scale())
	if px.x < 8 or px.y < 8:
		px = Vector2i(maxi(8, int(size.x)), maxi(8, int(size.y)))
	vp.size = px


## Opens the match (see the class notes). The 3D is built once the "getting ready" card is drawn (_build_soon); a match
## that is on the club's pitch already needs neither. build_now() does it at once (tests).
func open(opts: Dictionary) -> void:
	_opts = opts
	speed = float(opts.get("speed", 1.0))
	match_dict = opts.get("match", {}) if opts.get("match") is Dictionary else {}
	var id := String(opts.get("id", ""))
	if match_dict.is_empty():
		match_dict = find_match(id)
	if match_dict.is_empty() and id.is_empty():
		match_dict = stand_in_match(opts)
		stand_in = true
	# a match asked for by id that the feed no longer has (or has without its timeline) is not made up
	var moments: Variant = match_dict.get("timeline")
	missing = not (moments is Array) or (moments as Array).is_empty()
	if bool(opts.get("defer", true)) and not _on_the_pitch():
		_build_soon()
	else:
		build_now()


## Two frames, then the build: the "getting ready" card is on the screen by then, and the build, one long step, holds
## that picture still. (A deferred call comes before the frame is drawn.)
func _build_soon() -> void:
	var opened_at := Engine.get_process_frames()   # (this frame's process_frame may be still to come)
	while Engine.get_process_frames() < opened_at + 2:
		await get_tree().process_frame
		if not is_inside_tree() or _closed:
			return
	build_now()


## Whether the club's pitch has this match already, with everyone in it (SoccerLive).
func _on_the_pitch() -> bool:
	club = club_of(office)
	lender = club.get("live_match") as SoccerLive if club != null else null
	return lender != null and lender.on and lender.plays(match_dict)


## main.gd's hook, one line when the office is shown: the HUD's soccer_requested opens the watch over it, and the
## club's HUD (one with a match card: WorldHud) gets the "Watch the match" button in the card. With --e2e-soccer (a
## debug build), the end-to-end driver too (SoccerE2E).
static func hook(host: Node, office: Node, hud: Node) -> void:
	hud.connect("soccer_requested", func(o: Dictionary) -> void: open_over(host, office, hud, o))
	SoccerWatchButton.install(hud)
	SoccerE2E.install(host, office, hud)


## Opens a match over the office, as main.gd opens the padel game: an office waits hidden, paused and not drawn, and
## comes back as it was when the watch closes; the soccer club stays and the match plays on its pitch. Null when one
## is open already, and while a sport world still loads (it opens when the world's crowd is in).
static func open_over(host: Node, office: Node, hud: Node, opts: Dictionary) -> SoccerWatch:
	if office == null or host.get_node_or_null("SoccerLayer") != null:
		return null
	# a sport world still loading (--soccer at the start): the watch opens once its pitch and its people are in
	if office.has_method("is_crowd_ready") and not office.call("is_crowd_ready"):
		office.connect("crowd_ready", func() -> void: open_over(host, office, hud, opts), CONNECT_ONE_SHOT)
		return null
	var layer := CanvasLayer.new()
	layer.name = "SoccerLayer"
	layer.layer = 8
	host.add_child(layer)
	var w := SoccerWatch.new()
	w.name = "Soccer"
	w.office = office
	if hud != null and "status_pill" in hud:
		w.status_pill = hud.get("status_pill")
	layer.add_child(w)
	if hud != null:
		if hud.has_method("close_panel"):
			hud.call("close_panel")
		hud.set("visible", false)
	# in the soccer club the club stays (the watch draws the match on its pitch, with its own camera); an office waits
	# hidden and paused
	var in_club := club_of(office) != null
	if not in_club:
		office.set("visible", false)
		office.process_mode = Node.PROCESS_MODE_DISABLED
	host.get_viewport().disable_3d = true
	# leaving the office (signing out, a lost link, another world) closes the watch with it
	var gone := func() -> void:
		if is_instance_valid(w):
			w.close()
	office.tree_exiting.connect(gone)
	w.finished.connect(func() -> void:
		if is_instance_valid(office) and office.tree_exiting.is_connected(gone):
			office.tree_exiting.disconnect(gone)
		layer.queue_free()
		host.get_viewport().disable_3d = false
		if is_instance_valid(office) and not in_club:
			office.set("visible", true)
			office.process_mode = Node.PROCESS_MODE_INHERIT
		if is_instance_valid(hud):
			hud.set("visible", true)
			if hud.has_method("refresh"):
				hud.call("refresh")
			if not w.play_again.is_empty() and hud is Hud:
				MatchSheet.play_again(hud as Hud, w.play_again)
		Bench.milestone("soccer_closed", {}))
	w.open(opts)
	return w


## The watch's options from the command line (tests, pictures, the benchmark): --soccer[=live], --soccer-id (a
## feed match), --soccer-size (5, 7, 11) and --soccer-seed (the stand-in's), --soccer-at (start at this match time;
## live: it started this long ago), --soccer-pause, --soccer-pause-at (play, and pause when the clock gets to this
## match time: a picture of what plays up to it), --soccer-day or --soccer-evening, --soccer-speed.
static func args(a: Dictionary) -> Dictionary:
	var o := {"live": String(a.get("soccer", "")) == "live"}
	if a.has("soccer-id"):
		o["id"] = String(a["soccer-id"])
	for k: String in ["size", "seed"]:
		if a.has("soccer-" + k):
			o[k] = int(a["soccer-" + k])
	for k: String in ["at", "speed", "pause-at"]:
		if a.has("soccer-" + k):
			o[k] = float(a["soccer-" + k])
	if a.has("soccer-day") or a.has("soccer-evening"):
		o["evening"] = a.has("soccer-evening")
	o["pause"] = a.has("soccer-pause")
	return o


## The feed's match to watch: the one with this id, else the live one, else the newest played one that has its
## timeline; {} when there is none (or the feed has no world matches yet).
static func find_match(id := "") -> Dictionary:
	var ms: Variant = Feed.snapshot.get("matches", {})
	if typeof(ms) != TYPE_DICTIONARY:
		return {}
	var w: Variant = (ms as Dictionary).get("world", {})
	if typeof(w) != TYPE_DICTIONARY:
		return {}
	var all: Array = []
	if typeof(w.get("live")) == TYPE_DICTIONARY:
		all.append(w["live"])
	if typeof(w.get("played")) == TYPE_ARRAY:
		all.append_array(w["played"])
	for m: Variant in all:
		if typeof(m) != TYPE_DICTIONARY or String((m as Dictionary).get("sport", "soccer")) != "soccer":
			continue
		var md := m as Dictionary
		if not id.is_empty():
			if String(md.get("id", "")) == id:
				return md
			continue
		if (md.get("timeline", []) as Array).size() > 0:
			return md
	return {}


## Whether there is a soccer match to watch in the feed (the stadium's "Watch the match" button shows then).
static func available() -> bool:
	return not find_match().is_empty()


## The stand-in match (SoccerStandIn) with the world's people: opts size, seed, live (started `at` seconds ago). In a
## sport world (the feed has matches.world): its own teams and bots, and the people who are here play while the
## others watch from the stands.
static func stand_in_match(opts: Dictionary) -> Dictionary:
	var size := int(opts.get("size", 5))
	var o := {"people": SoccerStandIn.world_people(), "size": size, "seed": int(opts.get("seed", 7)), "kind": "practice"}
	if not WorldFeed.world().is_empty():
		o["people"] = SoccerStandIn.world_people(true)
		o["bots"] = WorldFeed.bots()
		if WorldFeed.world().get("teams") is Array and (WorldFeed.world()["teams"] as Array).size() >= 2:
			var sides := WorldFeed.sides_of({})
			o["teams"] = [[sides[0]["name"], "#" + (sides[0]["colour"] as Color).to_html(false)],
				[sides[1]["name"], "#" + (sides[1]["colour"] as Color).to_html(false)]]
	if bool(opts.get("live", false)):
		o["state"] = "live"
		o["at"] = Feed.now() - float(opts.get("at", 0.0))
	else:
		o["at"] = Feed.now() - 3600.0
	return SoccerStandIn.new().make(o)


func build_now() -> void:
	if _built:
		return
	_built = true
	if missing:
		Bench.milestone("soccer_open", {"match": String(_opts.get("id", "")), "missing": true})
		if Bench.args.has("soccer"):
			print("[soccer] open %s: not in the feed" % String(_opts.get("id", "")))
		return
	var drawn := _on_the_pitch()
	var lent := lender.take_over(self, match_dict) if lender != null else {}
	if lent.is_empty():
		tl = read(match_dict)
		plan = SoccerPlan.new()
		plan.build(tl, club.get("area") if club != null else {})
	else:
		tl = lent["tl"]
		plan = lent["plan"]
		view = lent["view"]
	live = tl.state == "live" and not over()   # from the final whistle on it is watched again, from its start
	var origin: Node3D
	if club != null:
		# the club's own pitch: its world drawn by this watch's camera (the office view waits), its crowd cheering
		vp.world_3d = club.get_world_3d()
		origin = club.get("pitch")
		if club.get("turf") is PitchTurf:
			(club.get("turf") as PitchTurf).follow(cam)   # its blades near this camera
		if club is SoccerWorld and (club as SoccerWorld).summit != null:
			(club as SoccerWorld).summit.follow(cam)
		_hold_players()
	else:
		vp.own_world_3d = true
		origin = Node3D.new()
		origin.name = "PitchAnchor"
		origin.transform = SoccerPitch.anchor({})
		world.add_child(origin)
		arena = SoccerArena.new()
		var watchers: Array[String] = []
		for id: Variant in SoccerStandIn.world_people():
			if not tl.has_player(String(id)):
				watchers.append(String(id))
		var evening: bool = bool(_opts["evening"]) if _opts.has("evening") else _is_evening()
		arena.setup(plan, watchers, office, evening)
		origin.add_child(arena)
		pitch_node = SoccerPitch.new()
		pitch_node.setup(plan, evening)
		origin.add_child(pitch_node)
	if view == null:
		view = SoccerMatchView.new()
		view.name = "SoccerMatch"
		origin.add_child(view)
		# in the club its people play at their own size (the same as in the stands); the stand-in ground's a little bigger
		view.setup(plan, office, pitch_node, 1.0 if club != null else SoccerMatchView.CHAR_SCALE)
	director = SoccerCamera.new(plan)
	director.still = Layout.less_motion.call()
	captions.set_lines(match_dict)
	if live:
		behind = maxf(0.0, -float(_opts.get("behind", 0.0)))
		t = _live_now()
	else:
		t = float(_opts.get("at", plan.t0))
	t = clampf(t, plan.t0, bar_to())
	if _opts.has("at") and not live:
		_skip_replays_before(t)
	shown = t
	reached = t
	seen = t
	paused = bool(_opts.get("pause", false))
	if tl.state == "live":
		Feed.changed.connect(_on_feed)
	_frame(0.0, true)
	word.warm(tl)
	# the first frames draw everything a first time (slow in a browser, which compiles the shaders then): the clock
	# waits for them under the "getting ready" card (not when the club has drawn the match already; and a headless run
	# draws nothing, so nothing to wait for)
	_warm = -1 if drawn or DisplayServer.get_name() == "headless" else 0
	Bench.milestone("soccer_open", {"match": tl.id, "live": live, "size": tl.size, "stand_in": stand_in,
		"build_ms": plan.build_ms, "in_club": club != null, "t": t})
	if Bench.args.has("soccer"):
		print("[soccer] open %s, %d a side, plan %d ms, %d players, %s" % [tl.id, tl.size, plan.build_ms,
			plan.players.size(), "in the club" if club != null else "%d fans" % arena.fans])


## A match of the feed as a timeline, with the names of its people and the shop's things they wear.
static func read(m: Dictionary) -> SoccerTimeline:
	var people := {}
	for p: Dictionary in Feed.snapshot.get("people", []):
		people[String(p.get("id", ""))] = p
	var shop: Variant = Feed.snapshot.get("shop", {})
	return SoccerTimeline.from_dict(m, people, shop if shop is Dictionary else {})


## The soccer club a host is, when it has the stadium's pitch anchor (SoccerWorld: the node `pitch` and the read
## match `area`, spec/docs/packs.md "The soccer ground layout"), else null.
static func club_of(host: Node) -> Node3D:
	if host is Node3D and host.get("pitch") is Node3D and host.get("area") is Dictionary:
		return host as Node3D
	return null


## The club's people who play leave its crowd (WorldCrowd.hold) while the watch is open, and their characters there
## wait hidden and still (no process, no animation): the match view draws them on the pitch.
func _hold_players() -> void:
	var chars: Dictionary = club.get("characters") if club.get("characters") is Dictionary else {}
	for side in tl.teams:
		for p in side.players:
			if chars.has(p.id):
				_held.append(p.id)
	var crowd: Object = club.get("crowd")
	if crowd != null and crowd.has_method("hold"):
		crowd.call("hold", _held)
	for id in _held:
		var c: Node3D = chars.get(id)
		if is_instance_valid(c):
			c.visible = false
			c.process_mode = Node.PROCESS_MODE_DISABLED


## The players go back to the crowd where they stand on the pitch (they walk to their places from there).
func _release_players() -> void:
	if club == null or not is_instance_valid(club):
		return
	var chars: Dictionary = club.get("characters") if club.get("characters") is Dictionary else {}
	for id in _held:
		var c: Node3D = chars.get(id)
		var i := plan.index_of(id) if plan != null else -1
		if is_instance_valid(c):
			if i >= 0 and view != null:
				var p := plan.pos(i, shown)
				c.global_position = (view.get_parent() as Node3D).global_transform * Vector3(p.x, 0.0, p.y)
			c.process_mode = Node.PROCESS_MODE_INHERIT
			c.visible = true
	var crowd: Object = club.get("crowd")
	if crowd != null and crowd.has_method("release"):
		crowd.call("release", _held)
	_held.clear()


## What "GOAL!" keeps clear of: the score, the controls, a card, the lines over the controls and the Game Master's caption.
func _boxes() -> Array[Rect2]:
	var out := hud.lines_px(PackedStringArray(hud.lines.map(func(l: Dictionary) -> String: return String(l.text))))
	for r: Rect2 in hud.kept_clear().values():
		out.append(r)
	var said := captions.caption()
	if not said.is_empty():
		out.append(said["rect"])
	return out


## The tags of these players where they show now: names that "GOAL!" keeps clear of (GoalWord.names).
func _names(ids: PackedStringArray) -> Array[Rect2]:
	var out: Array[Rect2] = []
	for p: Dictionary in tags.drawn:
		var i := int(p.i)
		if plan != null and i < plan.players.size() and ids.has(plan.players[i].id):
			out.append(p.rect)
	return out


## A goal, or the final whistle: the stand-in stadium's fans jump and its people cheer; in the club, the people in its
## stands jump.
func _cheer(team: int) -> void:
	if arena != null:
		arena.cheer(team)
	if club != null:
		SoccerLive.cheer(club, _held, true)


func _exit_tree() -> void:
	if Feed.changed.is_connected(_on_feed):
		Feed.changed.disconnect(_on_feed)
	if _pill_moved and is_instance_valid(status_pill):
		_put_pill(_pill_home())
		_pill_moved = false
	if club != null and is_instance_valid(club) and club.has_method("show_on_board"):
		club.call("show_on_board", {})
	if is_instance_valid(lender) and lender.give_back(self, view):
		return   # the match goes on in the club, with its view and its players
	# in the club the match view is on the club's pitch, not under this watch
	if club != null and view != null and is_instance_valid(view):
		view.queue_free()
	_release_players()


## Day or evening from the hour at the office when the match starts: floodlights from 5 pm to 7 am.
func _is_evening() -> bool:
	var h := OfficeClock.hour(Feed.office(), tl.starts_at)
	return h >= 17.0 or h < 7.0


# --- the clock --------------------------------------------------------------------------------------------------------

func _live_now() -> float:
	return Feed.now() - tl.starts_at - behind


## The time bar: from before the kickoff to the end (live: to now).
func bar_from() -> float:
	return plan.t0 if plan != null else 0.0


func bar_to() -> float:
	if plan == null:
		return 1.0
	if live:
		return clampf(Feed.now() - tl.starts_at, plan.t0, plan.t1)
	return plan.t1


## The goals the time bar marks: all of a match that is over, to choose from; of a live one those the picture has been at,
## as the score. After a replay the picture is behind, and a mark before it would tell of the next goal.
func bar_goals() -> Array[SoccerTimeline.Moment]:
	return tl.goals(seen if live else bar_to())


func bar_full() -> float:
	return plan.t1 if plan != null else 1.0


## Whether the final whistle has gone, by the server's clock: from then on nothing is live any more, also while the picture
## is still behind.
func over() -> bool:
	return tl != null and tl.phase_at(Feed.now() - tl.starts_at) == "end"


## Whether the picture is at the match's end.
func at_end() -> bool:
	return tl != null and tl.phase_at(t) == "end"


## Whether the picture is live: with the match, and the match is on.
func at_live() -> bool:
	return live and behind < 1.5 and not paused and not at_end()


func in_replay() -> bool:
	return not replay.is_empty()


## Which card is up: "lineups" before the kickoff, "half" at half time, "end" after the final whistle, else "".
## The first frames after the build, while the clock waits for them (the "getting ready" card shows).
func warming() -> bool:
	return _warm >= 0


func card() -> String:
	return "" if in_replay() else card_at(t)


## The card up at match time `at` (outside a replay).
func card_at(at: float) -> String:
	if tl == null or tl.moments.is_empty():
		return "end" if tl != null else ""
	var k0 := tl.moments[0].t
	if at < k0 - 0.8:
		return "lineups"
	var ph := tl.phase_at(at)
	if ph == "half_time" and at > tl.half_s + 2.0 and at < tl.second_kickoff - 2.0:
		return "half"
	if ph == "end":
		var e := tl.moments[tl.moments.size() - 1].t
		if at > e + 2.5:
			return "end"
	return ""


func _process(delta: float) -> void:
	_keep_pill()
	if plan == null:
		hud.queue_redraw()
		return
	if not is_instance_valid(view):
		# the club's pitch went (and the match view on it): nothing left to draw
		close()
		return
	var t_us := Time.get_ticks_usec()
	plan.work(SoccerLive.REST_MS)   # the rest of a live match's, taken over as it began
	var dt := minf(delta, MAX_FRAME)
	if arena != null:
		arena.update(delta)
	if _warm >= 0:
		_warm += 1
		_warm_fast = _warm_fast + 1 if delta <= WARM_SLOW else 0
		if _warm_fast < 8 and _warm < 150:
			if live:
				behind += dt
				catch += dt
			_frame(0.0, false)
			return
		_warm = -1
	var before := t
	if in_replay():
		# the clock waits while the goal plays again
		if not paused:
			replay.played = float(replay.played) + dt
			if live:
				behind += dt
				catch += dt
		elif live:
			behind += dt
	elif live:
		if paused:
			behind += dt
		elif catch > 0.0:
			var win := minf(catch, minf(behind, dt * CATCH_UP))
			behind -= win
			catch -= win
		t = clampf(_live_now(), plan.t0, plan.t1)
	elif not paused:
		t = minf(t + dt * speed, plan.t1)
	var more := dt if t >= plan.t1 and not paused and not in_replay() else 0.0
	longer = longer + more if t >= plan.t1 else 0.0
	if _opts.has("pause-at") and t >= float(_opts["pause-at"]) and not in_replay():
		t = maxf(before, float(_opts["pause-at"]))
		paused = true
		_opts.erase("pause-at")
	word.step(0.0 if paused else dt)
	_frame(t - before + more, false)
	if not _said_you and card().is_empty() and hud.lines.is_empty():   # (a goal's line at this moment goes first)
		_said_you = true
		for l in lines_for_you():
			hud.say(l, NamePills.MINT)
	captions.step(dt)
	if _stats != null:
		if delta > 0.03:
			print("[soccer] slow frame: %.0f ms at %.1f (%s%s)" % [delta * 1000.0, t, director.shot, ", replay" if in_replay() else ""])
		_stats.frame(delta, Time.get_ticks_usec() - t_us)


## Moves the 3D to the clock (or the replay), fires the moments crossed since the last frame, picks the shot.
func _frame(clock_dt: float, jumped: bool) -> void:
	if jumped:
		reached = t
	elif t > reached:
		_cross(reached, t)
		reached = t
	# the goal replay: starts once the scorer has had the screen; then on from just before the restart
	if replay.is_empty() and not jumped and clock_dt > 0.0:
		_maybe_replay()
	var shot_dt := clock_dt
	if not replay.is_empty():
		var rt := float(replay.from) + float(replay.played) * REPLAY_SLOW
		if rt >= float(replay.to):
			_end_replay()
			jumped = true
		else:
			shot_dt = rt - shown
			shown = rt
	if replay.is_empty():
		shown = t
		var s := _shot_at(t)
		director.cut(String(s[0]), int(s[1]))
	if jumped:
		director.reset()
	# the ring under the one on the ball in the wide views (the tags choose their own: SoccerTags.mode)
	view.labels = replay.is_empty() and director.shot in ["wide", "high"]
	view.show_at(shown + longer, 0.0 if jumped else shot_dt)
	var aspect := float(vp.size.x) / maxf(1.0, float(vp.size.y))
	director.near = SoccerCamera.PHONE_NEAR if Layout.phone else 1.0   # a phone's wide shot: closer
	if t > tl.duration - SoccerCaptions.LOOK - 1.0:   # (the captions look ahead to it)
		director.free = hud.beside_the_card()
	var f := director.frame(shown + longer, 0.0 if jumped else shot_dt, aspect)
	cam.transform = (view.get_parent() as Node3D).global_transform * (f.transform as Transform3D)
	cam.fov = float(f.fov)
	_last_shown = shown
	seen = maxf(seen, t)
	_show_board()


## In the club, its scoreboard shows this match as the watch does: the teams, the score so far and the minute, never the
## result of a match watched again before its end (SoccerWorld.show_on_board; the feed's again once the watch closes).
func _show_board() -> void:
	if club == null or not is_instance_valid(club) or not club.has_method("show_on_board"):
		return
	var at := score_time()
	var sc := tl.score_at(at)
	var s := floorf(at) if tl.phase_at(at) != "end" else INF
	if sc == _board_score and s == _board_s:
		return
	_board_score = sc
	_board_s = s
	club.call("show_on_board", {"home": tl.teams[0].name, "away": tl.teams[1].name, "score": [sc[0], sc[1]],
		"live": live and s != INF, "clock": LiveScore.minute(tl, at)})


## The camera for the clock at t, outside replays: [shot, player].
func _shot_at(at: float) -> Array:
	if tl.moments.is_empty() or at < tl.moments[0].t - 1.5:
		return ["high", -1]
	var ph := plan.phase_kind(at)
	if ph == "half" and at > tl.half_s + 2.5:
		return ["high", -1]
	if ph == "end":
		if at > plan.end_at + JOY_AFTER:
			return ["joy", -1]
	for i in range(tl.moments.size() - 1, -1, -1):
		var m := tl.moments[i]
		if m.t > at:
			continue
		if at - m.t > CELEBRATE_MAX + 0.2:
			break
		if m.kind == "goal" and at - m.t >= GOAL_WIDE and at - m.t < close_for(m.t):
			return ["close", _plan_index(m.by)]
		if m.kind == "save" and at - m.t >= 0.4 and at - m.t < SAVE_CLOSE:
			return ["close", _plan_index(m.by)]
	return ["wide", -1]


## How long the scorer stays up close after the goal at tg: CELEBRATE, or to just after their celebration (the plan's)
## ends, at most CELEBRATE_MAX.
func close_for(tg: float) -> float:
	return clampf(plan.celebration_end(tg) - tg + 0.4, CELEBRATE, CELEBRATE_MAX) if plan != null else CELEBRATE


func _plan_index(id: String) -> int:
	for i in plan.players.size():
		if plan.players[i].id == id:
			return i
	return -1


func _maybe_replay() -> void:
	for m in tl.moments:
		if m.kind != "goal" or _replays_done.has(m.t):
			continue
		var close := close_for(m.t)
		if t >= m.t + close and t < m.t + close + 1.0:
			_replays_done[m.t] = true
			replay = {"goal": m, "from": m.t - REPLAY_BEFORE, "to": m.t + REPLAY_AFTER, "played": 0.0}
			director.set_replay(plan.goal_of(m.side, m.t), float(replay.from), float(replay.to))
			shown = float(replay.from)
			hud.say("Replay", SoccerHud.GOLD)
			return


## The replay is over: the clock goes on from just before the restart (the walk back is not worth watching), never
## past live.
func _end_replay() -> void:
	var g: SoccerTimeline.Moment = replay.goal
	replay = {}
	var on := maxf(t, _next_kickoff(g.t) - BEFORE_KICKOFF)
	if live:
		on = minf(on, Feed.now() - tl.starts_at)
		var gained := maxf(0.0, on - t)
		behind = maxf(0.0, behind - gained)
		catch = minf(maxf(0.0, catch - gained), behind)
	t = clampf(on, plan.t0, bar_to())
	reached = maxf(reached, t)
	shown = t
	director.cut("wide")


func _next_kickoff(after: float) -> float:
	for m in tl.moments:
		if m.t > after and m.kind in ["kickoff", "half_time", "end"]:
			return m.t
	return plan.t1


## After a seek: the replays of goals before the new time are done, and a goal after it gets its replay again.
func _skip_replays_before(at: float) -> void:
	for m in tl.moments:
		if m.kind != "goal":
			continue
		if m.t + close_for(m.t) < at:
			_replays_done[m.t] = true
		else:
			_replays_done.erase(m.t)


## The moments whose time came between two clock readings: the crowd, the lines over the controls and the captions; a
## pass's kick heard when the plan's player kicks it (a cross a little after its moment: the crosser takes it on first).
func _cross(a: float, b: float) -> void:
	captions.cross(a, b)
	for m in tl.moments:
		if m.t <= a:
			continue
		if m.t > b:
			break
		if m.kind == "pass" and plan.kick_at(m.t) == m.t:
			_kick(m.t)
		_moment(m)
	# the crosses the crosser takes on first: kicked after their moment
	for h in plan.headers:
		if float(h.kick) > float(h.pass) and float(h.kick) > a and float(h.kick) <= b:
			_kick(float(h.kick))


func _kick(at: float) -> void:
	Sfx.play("sc_kick", randf_range(0.92, 1.08), -3.0)
	kick_heard = at


## What the viewer whose own player is in this match reads once as it starts (over the controls, SoccerHud.say): that
## nobody steers, and which player is theirs, by the number and the colour on their tag; empty for any other viewer.
func lines_for_you() -> PackedStringArray:
	var i := plan.index_of(OfficeActions.me()) if plan != null else -1
	if i < 0:
		return PackedStringArray()
	var pp := plan.players[i]
	var colour := colour_word(view.rigs[i].colour)
	return PackedStringArray(["Your team plays by itself.",
		("You are the keeper, number %d in %s." if pp.keeper else "You are number %d in %s.") % [pp.number, colour]])


## A shirt's colour in a word.
static func colour_word(c: Color) -> String:
	if c.s < 0.16 or c.v < 0.16:
		return "white" if c.v > 0.82 else ("black" if c.v < 0.3 else "grey")
	var h := c.h * 360.0
	for to: Array in [[14.0, "red"], [38.0, "orange" if c.v > 0.62 else "brown"], [68.0, "yellow"], [165.0, "green"], [196.0, "turquoise"],
			[252.0, "blue"], [290.0, "purple"], [342.0, "pink"]]:
		if h < float(to[0]):
			return to[1]
	return "red"


## A moment's line over the controls (SoccerHud.say), as [text, colour]: a goal's, a save's, a wide shot's, half
## time's, the end's and the second half's kickoff's; ["", colour] for other moments, and for a moment the Game
## Master has a line for (its caption says it: SoccerCaptions).
func line_for(m: SoccerTimeline.Moment) -> Array:
	var none := ["", SoccerHud.CREAM]
	if captions.lines.has(m.index):
		return none
	var who := tl.player(m.by)
	var name := who.name if who != null else ""
	match m.kind:
		"goal":
			var sc := tl.score_at(m.t)
			return [WorldWords.sentence("Goal! %s  %d – %d" % [WorldWords.name_in(name), sc[0], sc[1]]), SoccerHud.GOLD]
		"save":
			return [WorldWords.sentence("Saved by %s" % WorldWords.name_in(name)), SoccerHud.CREAM]
		"shot":
			if m.result == "wide":
				return [WorldWords.sentence("Wide from %s" % WorldWords.name_in(name)), SoccerHud.CREAM]
		"half_time":
			return ["Half time", SoccerHud.CREAM]
		"end":
			return ["Full time", SoccerHud.CREAM]
		"kickoff":
			if m.t > 1.0 and absf(m.t - tl.second_kickoff) < 0.05:
				return ["Second half", SoccerHud.CREAM]
	return none


func _moment(m: SoccerTimeline.Moment) -> void:
	var line := line_for(m)
	if not String(line[0]).is_empty():
		hud.say(String(line[0]), line[1])
	match m.kind:
		"goal":
			if t - m.t < SoccerLive.CHEER_WITHIN:   # (not one that the clock jumped past: a tab that slept)
				_cheer(m.side)
				Sfx.play("sc_cheer")
			if GoalWord.fresh(t - m.t):
				word.say(tl, m, view.to_global(GoalWord.over(plan, m)))
		"shot":
			Sfx.play("sc_kick", 0.85)
		"half_time", "end":
			Sfx.play("sc_whistle3")
			if m.kind == "end" and t - m.t < SoccerLive.CHEER_WITHIN:
				_cheer(plan.winner)
				Sfx.play("sc_cheer")
		"kickoff":
			Sfx.play("sc_whistle")
	# live, `late`: how long after its time (the match's start + t, on the server's clock) the moment showed
	Bench.milestone("soccer_moment", {"match": tl.id, "live": live, "kind": m.kind, "t": m.t,
		"score": Array(tl.score_at(m.t)), "late": snappedf(Feed.now() - (tl.starts_at + m.t), 0.01) if live else 0.0})
	if Bench.args.has("soccer") and m.kind in ["goal", "half_time", "end"]:
		print("[soccer] %s at %.1f, %s" % [m.kind, m.t, tl.score_at(m.t)])


# --- control --------------------------------------------------------------------------------------------------------

## Seek the clock to match time `at` (live: never past now). Nothing in between fires; a replay stops.
func seek(at: float) -> void:
	if plan == null:
		return
	replay = {}
	catch = 0.0
	longer = 0.0
	var to := bar_to()
	var want := clampf(at, plan.t0, to)
	if live:
		behind = maxf(0.0, (Feed.now() - tl.starts_at) - want)
	t = want
	_skip_replays_before(t)
	word.clear()
	hud.clear_lines()
	captions.clear()
	_frame(0.0, true)


## To the next highlight (a little before its shot); during a replay, out of it.
func skip() -> void:
	if plan == null:
		return
	if in_replay():
		_end_replay()
		captions.clear()
		_frame(0.0, true)
		return
	seek(tl.next_highlight(t))


func go_live() -> void:
	if plan == null:
		return
	paused = false
	behind = 0.0
	seek(Feed.now() - tl.starts_at)


func toggle_pause() -> void:
	paused = not paused


func watch_again() -> void:
	if plan == null:
		return
	paused = false
	_replays_done.clear()
	seek(plan.t0)


## The connection pill ("Reconnecting…", "Offline: updates every 15 s") stands in the middle at the top (main.gd). Where
## the score's corner reaches it there (an upright phone), it stands under the score and its clock while it shows; at its
## own place again once the score goes (a card over the match), and when the watch closes (_exit_tree).
func _keep_pill() -> void:
	if status_pill == null or not is_instance_valid(status_pill) or hud == null:
		return
	var home := _pill_home()
	var y := home
	if not status_pill.visible:
		_pill_read_ms = -1
	else:
		var now := Time.get_ticks_msec()
		var up := card()
		if _pill_read_ms < 0 or now - _pill_read_ms >= PILL_READ_MS or hud.size != _pill_read_size or up != _pill_read_card:
			_pill_score = hud.kept_clear().score
			_pill_read_ms = now
			_pill_read_size = hud.size
			_pill_read_card = up
			_pill_reads += 1
		var score := _pill_score
		var r := status_pill.get_global_rect()
		r.position.y = home
		if score.has_area() and r.intersects(score.grow(4.0)):
			y = score.end.y + 8.0
	if _pill_moved or not is_equal_approx(y, home):
		_put_pill(y)
		_pill_moved = not is_equal_approx(y, home)


## The pill's own top: where the HUD keeps it (HudRoom: its "home" under the safe area's top), else where it was.
func _pill_home() -> float:
	if status_pill.has_meta("home"):
		return float(status_pill.get_meta("home")) + Layout.insets.y
	if is_nan(_pill_base):
		_pill_base = status_pill.offset_top
	return _pill_base


func _put_pill(y: float) -> void:
	if not is_equal_approx(status_pill.offset_top, y):
		status_pill.offset_bottom += y - status_pill.offset_top
		status_pill.offset_top = y


func close() -> void:
	if _closed:
		return
	_closed = true
	finished.emit()


## The time the score is shown at: the furthest the clock got (a live clock stepping back keeps its goals).
func score_time() -> float:
	return maxf(t, reached)


## Live: once the match is over, the feed's match again (by its id), for the server's result: the player of the
## match shows when the server has sent it (spec/docs/matches.md `best`, sent once the match is done). And the Game
## Master's lines, which may change while it plays (SoccerCaptions.set_lines).
func _on_feed(sections: PackedStringArray) -> void:
	read_result()
	if tl != null and not stand_in and sections.has("matches"):
		var m := find_match(tl.id)
		if not m.is_empty():
			captions.set_lines(m)


func read_result() -> void:
	if tl == null or stand_in or not tl.best.is_empty():
		return
	var m := find_match(tl.id)
	if String(m.get("state", "")) != "done":
		return
	var best := String(m.get("best", ""))
	if tl.has_player(best):
		tl.best = best
		if plan != null:
			plan.honour(best, t)   # to the middle of who comes together


## Whether the full-time card offers another practice match: after one that the viewer played in, where they may start one.
func can_play_again() -> bool:
	return tl != null and tl.kind == "practice" and tl.has_player(OfficeActions.me()) and MatchSheet.can_practise()


func _on_button(id: String) -> void:
	match id:
		"play":
			play_again = MatchSheet.level_of(find_match(tl.id))
			close()
		"pause":
			toggle_pause()
		"next":
			skip()
		"live":
			go_live()
		"again":
			watch_again()
		"close":
			close()


func _gui_input(event: InputEvent) -> void:
	# a tap on a touch screen also comes as an emulated mouse click (and a click as an emulated touch, when that is
	# on): each acts once, from its own device only
	if event.device == InputEvent.DEVICE_ID_EMULATION and (event is InputEventMouse or event is InputEventScreenTouch
			or event is InputEventScreenDrag):
		accept_event()
		return
	if event is InputEventMouseButton and (event as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		var mb := event as InputEventMouseButton
		_press(mb.position, mb.pressed)
		accept_event()
	elif event is InputEventMouseMotion and _dragging:
		seek(hud.seek_time((event as InputEventMouseMotion).position, true))
		accept_event()
	elif event is InputEventScreenTouch:
		var st := event as InputEventScreenTouch
		_press(st.position, st.pressed)
		accept_event()
	elif event is InputEventScreenDrag and _dragging:
		seek(hud.seek_time((event as InputEventScreenDrag).position, true))
		accept_event()


## A press (or its release) at a point: a button acts, the time bar seeks and follows a drag until the release.
func _press(at: Vector2, pressed: bool) -> void:
	if not pressed:
		_dragging = false
		return
	var id := hud.button_at(at)
	if id == "seek":
		_dragging = true
		seek(hud.seek_time(at, true))
	elif not id.is_empty():
		_on_button(id)


func _input(event: InputEvent) -> void:
	# every key belongs to the match while it is open (the office under it must not act on them)
	if not (event is InputEventKey):
		return
	get_viewport().set_input_as_handled()
	var k := event as InputEventKey
	if not k.pressed or k.echo:
		return
	match k.physical_keycode:
		KEY_SPACE:
			toggle_pause()
		KEY_RIGHT, KEY_N:
			skip()
		KEY_LEFT:
			seek(t - 10.0)
		KEY_L:
			if live and not over():
				go_live()
		KEY_ESCAPE:
			close()
