class_name PadelLive
extends Node
## A live 1-vs-1 padel match: both people play, each on their own screen, through the office's live socket (match
## messages, which the server passes to the other player only; spec/docs/model.md, "Live padel over the socket").
## The challenger's screen (the host) runs the match and sends snapshots 20 times a second; the other screen (the
## guest) moves its own player at once, sends its inputs, and draws the host's snapshots with prediction and
## smoothing. Both screens show the host on the left. Only the host reports the result.
##
## The lobby waits for the other player (3 minutes by default), and up to 15 s for the office's socket; then, or when
## the person asks, or when the other leaves, or when the office refuses the room, the match is against the other's
## agent run by the computer (its result counts too). The host's computer plays for a guest who left the match, at once,
## and for one who sends nothing for 8 s, until they are back.
##
## The end (over): nobody needs the other screen any more, so neither says a word of a lost one, of the other's leaving
## or of the closed room. The guest sends nothing from then on, the host's last snapshots go out for END_SEND_MS. A
## guest whose host is gone before that takes the end from the feed, once the office has the match's result (result).

const HI_EVERY_MS := 1300
const DROP_MS := 8000
const BACK_MS := 1500
const LOST_MS := 8000
const END_SEND_MS := 4000          ## the host's snapshots after the end: the last effects, and a slow connection
const SLOW_MS := 250.0             ## a round trip longer than this is a slow connection (PadelGame.badge_text)
const SEND_GAP_MS := 34
const SNAP_MAX := 3800
const QUEUE_MAX := 30
const EV_MAX := 14
const LINK_WAIT_MS := 15000        ## the lobby waits this long for the office's live socket (just opened, reconnecting)
const LINK_SOON := ["connecting", "signing_in", "loading", "reconnecting", "polling"]
const NEXT_MS := 500               ## no word on the other's connection for this long: their next one counts (_hears)
const BESIDE_MS := 2000            ## two of their connections that both spoke for this long are two devices

var game: PadelGame
var transport: Callable            ## tests: where messages go instead of the office's socket ({match, seq, state})
var is_host := false
var match_id := ""
var me := ""
var peer := ""
var peer_conn := ""
var peer_seen := false
var peer_left := false
var _left := false                 ## this person left the match: nothing goes out after the goodbye (leave)
var rtt := 0.0
var sent := 0
var got := 0
var _lobby_until_ms := 0
var _hi_at_ms := -100000
var _sent_at_ms := -100000
var _seq := 0
var _frame := 0
var _queue: Array = []
# the host's side
var _input: Dictionary = {}
var _in_at_ms := 0
var _pt := 0.0
var _pt_rx_ms := 0
var _dropped := false
var _smash_seen := -1
var _end_ms := 0                   ## when the host's match ended (0: not yet)
# the guest's side
var _smashes := 0
var _send_now := false
var _snap_at_ms := 0
var _have_snap := false
var _opp := Vector2.ZERO
var _opp_v := Vector2.ZERO
var _host_view := Vector2.ZERO
var _ball: PadelSim.Ball
var _ball_err := Vector3.ZERO
var _held := false                 ## the host's last message told a hold of the ball (a smash, a power shot)
var _hold_new := false             ## and no frame has drawn that hold yet (after_draw)
var _rtts: Array[float] = []
var _ended_seen := false
var _lost := false
var _link_seen_ms := 0
var _conns := {}                   ## the other's connections: when each was first heard (_hears)
var _heard_ms := 0                 ## when their last message that counted came


## Into the lobby. host: the challenger (the office passes it); else the smaller id hosts.
func start(g: PadelGame, host: String, wait_min: float) -> void:
	game = g
	match_id = g.match_id
	me = g.me_id
	peer = g.vs_id
	if host != me and host != peer:
		host = me if me < peer else peer
	is_host = host == me
	g.mode = "live"
	g.screen = "lobby"
	g._idle_players()
	_lobby_until_ms = Time.get_ticks_msec() + int(clampf(wait_min, 0.1, 10.0) * 60000.0)
	_link_seen_ms = Time.get_ticks_msec()
	if not transport.is_valid():
		if OfficeActions.local or not (Link.state == "live" or Link.state in LINK_SOON):
			fallback(g.world_text("Live play isn't available here. You play %s's AI instead.", [WorldWords.name_in(String(g.agent_of(peer).name))]))
			return
		Link.match_message.connect(_on_message)
	g.hud.clear_ticker()
	g.hud.say(WorldWords.sentence(Hebrew.say("Live match! Waiting for %s to open the game…") % WorldWords.name_in(String(g.agent_of(peer).owner))))
	Bench.milestone("padel_lobby", {"match": match_id, "role": "host" if is_host else "guest", "peer": peer})
	_hi()


func lobby_left() -> float:
	return maxf(0.0, (_lobby_until_ms - Time.get_ticks_msec()) / 1000.0)


## The guest's screen does not run the rules: it follows the host's snapshots.
func drives_sim() -> bool:
	return not is_host and game.screen == "match" and game.mode == "live"


## The match's ball: the host's on a guest's screen too, where the one drawn eases to it.
func ball() -> PadelSim.Ball:
	return _ball if drives_sim() and _ball != null else game.sim.ball


## Whether the match has ended on this screen.
func over() -> bool:
	return game.screen == "match" and game.sim.state == "end"


## This match's result as the office has it (the feed's matches.results), {} while it has none.
func result() -> Dictionary:
	var m: Variant = Feed.snapshot.get("matches")
	var all: Variant = (m as Dictionary).get("results") if m is Dictionary else null
	for r: Variant in all if all is Array else []:
		if r is Dictionary and String((r as Dictionary).get("match", "")) == match_id:
			return r
	return {}


func _send(state: Dictionary) -> void:
	if _left:
		return
	_seq += 1
	sent += 1
	var m := {"match": match_id, "seq": _seq, "state": state}
	if transport.is_valid():
		transport.call(m)
	else:
		Link.send_match(m)


func _hi() -> void:
	var now := Time.get_ticks_msec()
	if not _link_up():
		return
	if now - _hi_at_ms >= HI_EVERY_MS:
		_hi_at_ms = now
		_send({"k": "hi", "role": "h" if is_host else "g"})


## Whether a message on this connection of the other player counts. One connection does at a time: they may have the
## match open on two devices. But their app gets a new one in the middle of a match too: when it renews its sign-in (in
## a hosted world every nine minutes), after a lost line, after a sleep, or as their page is loaded again. The new one
## counts after NEXT_MS without a word on the old one: a screen that is there speaks 20 times a second. One that was
## there beside it is a second device, or the old one itself with a late message: it has to wait for DROP_MS.
func _hears(conn: String) -> bool:
	var now := Time.get_ticks_msec()
	var since: int = _conns.get_or_add(conn, now)
	if conn != peer_conn and not peer_conn.is_empty():
		var beside := _heard_ms - since >= BESIDE_MS
		if now - _heard_ms < (DROP_MS if beside else NEXT_MS):
			return false
		peer_conn = conn
		Bench.milestone("padel_next_conn", {"match": match_id, "role": "host" if is_host else "guest", "quiet_ms": now - _heard_ms})
	_heard_ms = now
	return true


func _on_message(m: Dictionary) -> void:
	if String(m.get("match", "")) != match_id:
		return
	if String(m.get("t", "")) == "error":
		if game.screen == "lobby":
			fallback(game.world_text("The live room is closed for you. You play %s's AI instead.", [WorldWords.name_in(String(game.agent_of(peer).name))]))
		elif not over():
			game.note = game.world_text("the office closed the live room")
		return
	if String(m.get("person", "")) != peer:
		return
	var conn := String(m.get("conn", ""))
	if not _hears(conn):
		return
	var d: Variant = m.get("state")
	if typeof(d) != TYPE_DICTIONARY:
		return
	got += 1
	var s := d as Dictionary
	match String(s.get("k", "")):
		"hi":
			if String(s.get("role", "")) != ("g" if is_host else "h"):
				return
			peer_conn = conn
			peer_seen = true
			if is_host and game.screen == "lobby":
				_go()
		"bye":
			peer_left = true
			if game.screen == "lobby":
				fallback(game.world_text("%s chose the AI match. You play %s's AI instead.", [WorldWords.name_in(String(game.agent_of(peer).owner)),
					WorldWords.name_in(String(game.agent_of(peer).name))]))
			elif not over():
				game.note = Hebrew.say("%s left the live match") % WorldWords.name_in(String(game.agent_of(peer).owner))
		"i":
			if is_host:
				_input = s
				var now := Time.get_ticks_msec()
				_in_at_ms = now
				_pt = float(s.get("t", 0.0))
				_pt_rx_ms = now
				if s.has("r"):
					rtt = float(s.r)
				if peer_left and not _dropped:
					game.note = ""   # they left, and are back before the computer took over
				peer_left = false
		"go":
			if not is_host:
				peer_conn = conn
				_guest_start()
		"s":
			if not is_host:
				if game.screen == "lobby" or peer_left:   # they left and play again, and their "go" did not get here
					peer_conn = conn
					_guest_start()
				_apply_snap(s)


# --- the host ------------------------------------------------------------------------------------------------------------

func _go() -> void:
	Bench.milestone("padel_go", {"match": match_id, "role": "host"})
	_send({"k": "go"})
	_queue.clear()
	_dropped = false
	_in_at_ms = Time.get_ticks_msec()
	_smash_seen = -1
	_end_ms = 0
	game.start("live")
	game.note = ""


## Before each step: the lobby's clock, hellos; on the host the remote player's move, drops; on the guest the input.
func before_step() -> void:
	_frame += 1
	var now := Time.get_ticks_msec()
	if game.screen == "lobby":
		if _link_up():
			_link_seen_ms = now
		elif now - _link_seen_ms >= LINK_WAIT_MS:
			fallback(game.world_text("The office's live room can't be reached. You play %s's AI instead.", [WorldWords.name_in(String(game.agent_of(peer).name))]))
			return
		_hi()
		var r := result()
		if not r.is_empty():
			game.too_late(r)
		elif now >= _lobby_until_ms:
			fallback(game.world_text("%s didn't show up. You play %s's AI instead.", [WorldWords.name_in(String(game.agent_of(peer).owner)),
				WorldWords.name_in(String(game.agent_of(peer).name))]))
		return
	if game.mode != "live" or over():
		return
	_hi()
	if is_host:
		_host_net(now)
	else:
		_guest_net(now)


## Messages can go out: a test's transport, or the office's socket while it is live.
func _link_up() -> bool:
	return transport.is_valid() or Link.state == "live"


func _host_net(now: int) -> void:
	var sim := game.sim
	var p := sim.players[1]
	if not _dropped and p.ai.is_empty() and (peer_left or now - _in_at_ms > DROP_MS):
		p.ai = PadelSim.mk_ai(game.ai_skill(peer, 0.8))   # their AI: sharp from practice in a club's friendly game
		p.remote = false
		_dropped = true
		var a := game.agent_of(peer)
		var who := [WorldWords.name_in(String(a.owner)), WorldWords.name_in(String(a.name))]
		if peer_left:
			game.hud.say(game.world_text("%s left. %s's AI takes over.", who))
			game.note = game.world_text("%s left · AI plays", [who[0]])
		else:
			game.hud.say(game.world_text("%s dropped. %s's AI takes over.", who))
			game.note = game.world_text("%s dropped · AI plays", [who[0]])
	elif _dropped and not peer_left and now - _in_at_ms < BACK_MS:
		p.ai = {}
		p.remote = true
		_dropped = false
		game.hud.say(WorldWords.sentence(Hebrew.say("%s is back!") % WorldWords.name_in(String(game.agent_of(peer).owner))))
		game.note = ""
	if p.remote:
		_remote_move(p, now)


## The guest's player on the host's screen: toward where the guest says it is (ahead by half the round trip).
func _remote_move(p: PadelSim.Player, now: int) -> void:
	var sim := game.sim
	if _input.is_empty():
		return
	if sim.state == "serve" and sim.server == p.side:
		return   # the host walks the server to the serve
	if sim.state == "point" and sim.pending_end != 0 or sim.state == "intro":
		return
	var dt := PadelSim.DT
	var age := minf(0.12, (now - _in_at_ms) / 1000.0 + rtt / 2000.0)
	var b := sim._bounds(p)
	var tx := clampf(float(_input.get("x", p.x)) + float(_input.get("vx", 0.0)) * age, b.position.x, b.end.x)
	var ty := clampf(float(_input.get("y", p.y)) + float(_input.get("vy", 0.0)) * age, b.position.y, b.end.y)
	var dx := tx - p.x
	var dy := ty - p.y
	var dd := sqrt(dx * dx + dy * dy)
	if dd > 220.0:
		p.x = tx
		p.y = ty
	elif dd > 0.01:
		var cap := p.speed * (1.45 if p.coffee > 0.0 else 1.0) * 1.4 * dt
		var k := minf(dd, maxf(cap * 0.25, minf(cap, dd * minf(1.0, 20.0 * dt))))
		p.x += dx / dd * k
		p.y += dy / dd * k
	p.vx = float(_input.get("vx", 0.0))
	p.vy = float(_input.get("vy", 0.0))
	p.step += sqrt(p.vx * p.vx + p.vy * p.vy) * dt * 0.09
	p.aim_in = clampf(float(_input.get("a", 0.0)), -1.0, 1.0)
	var sm := int(_input.get("sm", 0))
	if _smash_seen < 0:
		_smash_seen = sm
	elif sm != _smash_seen:
		_smash_seen = sm
		p.smash_buf = 0.3


## After each step: the host sends a snapshot every third frame, to END_SEND_MS after the end.
func after_step() -> void:
	if not is_host or game.mode != "live" or game.screen != "match":
		return
	if over():
		var now := Time.get_ticks_msec()
		if _end_ms == 0:
			_end_ms = now
		if now - _end_ms > END_SEND_MS:
			return
	if _frame % 3 == 0:
		_send(_snapshot())


## After each frame the game draws: a hold in it is seen now, and runs out from here (guest_step).
func after_draw() -> void:
	_hold_new = false


## An effect to pass on to the guest (the host's sounds, bubbles, sparks…).
func relay(e: Array) -> void:
	if not is_host or game.mode != "live":
		return
	var out := [e[0]]
	for i in range(1, e.size()):
		var v: Variant = e[i]
		out.append(snappedf(float(v), 0.1) if typeof(v) == TYPE_FLOAT else v)
	_queue.append(out)
	while _queue.size() > QUEUE_MAX:
		_queue.pop_front()


func _snapshot() -> Dictionary:
	var sim := game.sim
	var b := sim.ball
	var ps := []
	for p in sim.players:
		ps.append([snappedf(p.x, 0.1), snappedf(p.y, 0.1), roundi(p.vx), roundi(p.vy), p.score, p.mood, snappedf(p.swing, 0.01),
			p.swing_kind, roundi(p.jump), snappedf(p.faint, 0.01), snappedf(p.coffee, 0.1), 1 if p.ps_ready else 0,
			snappedf(p.ps_fx, 0.01), snappedf(p.squash, 0.01)])
	var ev := []
	while not _queue.is_empty() and ev.size() < EV_MAX:
		ev.append(_queue.pop_front())
	var now := Time.get_ticks_msec()
	var s := {"k": "s", "f": sim.frame, "st": sim.state, "sT": snappedf(sim.state_t, 0.01), "c": snappedf(sim.clock, 0.1),
		"gd": 1 if sim.golden else 0, "mp": 1 if sim.match_point else 0, "sl": snappedf(sim.slow, 0.01),
		"se": 1 if sim.slow_end > 0.0 else 0, "sv": sim.server, "sy": roundi(sim.serve_y), "pe": sim.pending_end,
		"b": [snappedf(b.x, 0.1), snappedf(b.y, 0.1), snappedf(b.z, 0.1), roundi(b.vx), roundi(b.vy), roundi(b.vz),
			1 if b.live else 0, 1 if b.fire else 0, b.bounces, b.glass, b.last, b.hits, 1 if b.ps else 0, 1 if b.netted else 0,
			1 if b.volley else 0],
		"p": ps, "mug": [roundi(float(sim.mug.x)), roundi(float(sim.mug.y)), snappedf(float(sim.mug.t), 0.01)] if not sim.mug.is_empty() else 0,
		"fx": [snappedf(sim.shake, 0.1), snappedf(sim.flash, 0.01), snappedf(float(sim.glass_fx[0]), 0.01), snappedf(float(sim.glass_fx[1]), 0.01),
			roundi(float(sim.glass_y[0])), roundi(float(sim.glass_y[1])), snappedf(sim.cheer, 0.01)],
		"w": sim.winner, "ev": ev, "pt": _pt, "ph": now - _pt_rx_ms if _pt > 0.0 else 0}
	if sim.hitstop > 0:
		s["hs"] = sim.hitstop   # the steps the match still holds the ball for a smash or a power shot
	if sim.state == "end":
		var st: Dictionary = sim.stats
		s["stats"] = {"max_rally": st.get("max_rally", 0), "smash": st.get("smash", 0), "glass": st.get("glass", 0),
			"power": st.get("power", 0), "sweet": st.get("sweet", 0), "carbon": st.get("carbon", 0)}
	while JSON.stringify(s).length() > SNAP_MAX and not (s.ev as Array).is_empty():
		(s.ev as Array).pop_back()
	return s


# --- the guest ---------------------------------------------------------------------------------------------------------

func _guest_start() -> void:
	Bench.milestone("padel_go", {"match": match_id, "role": "guest"})
	game.start("live")
	game.note = ""
	peer_left = false
	_lost = false
	_smashes = 0
	_have_snap = false
	_ball_err = Vector3.ZERO
	_ball = PadelSim.Ball.new()
	_ended_seen = false
	_snap_at_ms = Time.get_ticks_msec()


func smash_pressed() -> void:
	if not is_host:
		_smashes += 1
		_send_now = true


func _guest_net(now: int) -> void:
	var p := game.sim.players[1]
	if (_frame % 3 == 0 or _send_now) and now - _sent_at_ms >= SEND_GAP_MS:
		_send_now = false
		_sent_at_ms = now
		_send({"k": "i", "x": snappedf(p.x, 0.1), "y": snappedf(p.y, 0.1), "vx": roundi(p.vx), "vy": roundi(p.vy),
			"a": snappedf(p.aim_in, 0.01), "sm": _smashes, "t": float(now), "r": roundi(rtt)})
	if _have_snap and now - _snap_at_ms > LOST_MS:
		if _end_by_result():
			return
		if not _lost:
			_lost = true
			if not peer_left:   # they left: the note says so already
				game.note = Hebrew.say("Lost %s's screen. Waiting…") % WorldWords.name_in(String(game.agent_of(peer).owner))
	elif _lost and now - _snap_at_ms < LOST_MS:
		_lost = false
		game.note = ""


## The guest's match stands still: the host left it, or their screen has been silent for long. (Where it is this screen's
## own line that is gone, the match goes on at theirs, and its result counts.)
func host_gone() -> bool:
	return not is_host and (peer_left or (_lost and _link_up()))


## The end without the host's last snapshots: the office has the match's result, so this screen ends as theirs did, with
## the result's winner and score ("7–4", the winner's points first). False while there is no result.
func _end_by_result() -> bool:
	var r := result()
	if r.is_empty():
		return false
	var sim := game.sim
	sim.state = "end"
	sim.state_t = 0.0
	sim.slow = 1.0
	_ended(-1 if String(r.get("winner", "")) == peer else 1)
	var points := RegEx.create_from_string("(\\d+)\\D+(\\d+)").search(String(r.get("score", "")))
	if points != null:
		sim.player_of(sim.winner).score = int(points.get_string(1))
		sim.player_of(sim.loser).score = int(points.get_string(2))
	return true


## The match's end on the guest's screen, won by this side.
func _ended(winner: int) -> void:
	_ended_seen = true
	game.sim.winner = winner
	game.sim.loser = -winner
	game.sim.wave_x = -120.0


## One step on the guest's screen: its own player at once, the other player and the ball from the snapshots.
func guest_step() -> void:
	var sim := game.sim
	var dt := PadelSim.DT
	sim.frame += 1
	sim.real_t += dt
	var gdt := dt * sim.slow
	sim.t += gdt
	sim.state_t += gdt
	if sim.state == "play":
		sim.clock = maxf(0.0, sim.clock - gdt)
	sim._decay(gdt)
	var me_p := sim.players[1]
	var opp := sim.players[0]
	match sim.state:
		"intro":
			sim._stand(me_p, gdt)
		"serve":
			if sim.server == 1:
				sim._move_to(me_p, PadelSim.CX1 - 60.0, sim.serve_y, gdt, 1.3)
				_pull_to_host(me_p, gdt)
			else:
				_guest_control(me_p, gdt)
		"point":
			if sim.pending_end != 0:
				sim._move_to(me_p, PadelSim.NX + 170.0, PadelSim.MIDY - 36.0, gdt, 0.8)
				_pull_to_host(me_p, gdt)
			else:
				_guest_control(me_p, gdt)
		"end":
			if sim.state_t < 0.5:
				sim._move_to(me_p, PadelSim.NX + 170.0, PadelSim.MIDY - 36.0, gdt, 0.8)
				_pull_to_host(me_p, gdt)
			else:
				sim._drive(me_p, 0.0, 0.0, gdt)
		_:
			_guest_control(me_p, gdt)
	for p in sim.players:
		p.smash_buf = maxf(0.0, p.smash_buf - gdt)
	# the other player: toward the snapshot, ahead by its age
	if sim.state in ["serve", "play", "point"] and _have_snap:
		var age := minf(0.15, (Time.get_ticks_msec() - _snap_at_ms) / 1000.0 + rtt / 2000.0)
		var tx := _opp.x + _opp_v.x * age
		var ty := _opp.y + _opp_v.y * age
		var k := minf(1.0, 16.0 * dt)
		opp.x += (tx - opp.x) * k
		opp.y += (ty - opp.y) * k
		opp.vx = _opp_v.x
		opp.vy = _opp_v.y
		opp.step += _opp_v.length() * dt * 0.09
	elif _have_snap:
		opp.x += (_opp.x - opp.x) * minf(1.0, 8.0 * dt)
		opp.y += (_opp.y - opp.y) * minf(1.0, 8.0 * dt)
	# the ball: the toss as the host draws it; else its own physics from the last snapshot, the error easing out
	var b := sim.ball
	if sim.state == "serve" and not _ball.live:
		var s := sim.player_of(sim.server)
		var kk := clampf(sim.state_t / 0.85, 0.0, 1.0)
		b.x = s.x + s.face() * 16.0
		b.y = s.y + 2.0
		b.z = 22.0 + sin(kk * PI) * 46.0
		b.live = false
	elif _ball != null:
		if sim.hitstop > 0:
			if not _hold_new:
				sim.hitstop -= 1   # the host holds the ball
		elif _ball.live:
			sim._phys(_ball, gdt, false)
		_ball_err *= exp(-dt / 0.1)
		b.x = _ball.x + _ball_err.x
		b.y = _ball.y + _ball_err.y
		b.z = maxf(0.0, _ball.z + _ball_err.z)
		b.vx = _ball.vx
		b.vy = _ball.vy
		b.vz = _ball.vz
		b.live = _ball.live
		b.fire = _ball.fire
		b.ps = _ball.ps
		b.hits = _ball.hits
		b.last = _ball.last
		b.volley = _ball.volley
	if sim.wave_x > -999.0:
		sim.wave_x += 760.0 * gdt
		if sim.wave_x > 1120.0:
			sim.wave_x = -999.0


func _guest_control(p: PadelSim.Player, dt: float) -> void:
	if not p.ai.is_empty():
		game.sim._ai_move(p, dt)
	else:
		game.sim._human(p, dt)


func _pull_to_host(p: PadelSim.Player, dt: float) -> void:
	if _have_snap:
		p.x += (_host_view.x - p.x) * minf(1.0, 5.0 * dt)
		p.y += (_host_view.y - p.y) * minf(1.0, 5.0 * dt)


func _apply_snap(d: Dictionary) -> void:
	var sim := game.sim
	var now := Time.get_ticks_msec()
	var pt := float(d.get("pt", 0.0))
	if pt > 0.0:
		var r := float(now) - pt - float(d.get("ph", 0.0))
		if r >= 0.0 and r < 5000.0:
			_rtts.append(r)
			if _rtts.size() > 600:
				_rtts.pop_front()
			rtt = 0.8 * rtt + 0.2 * r if rtt > 0.0 else r
	var age := minf(0.25, rtt / 2000.0)
	_snap_at_ms = now
	_have_snap = true
	var st := String(d.get("st", sim.state))
	var st_t := float(d.get("sT", 0.0)) + age
	if st != sim.state:
		sim.state = st
		sim.state_t = st_t
	elif absf(sim.state_t - st_t) > 0.15:
		sim.state_t = st_t
	sim.clock = float(d.get("c", sim.clock))
	sim.golden = int(d.get("gd", 0)) == 1
	sim.match_point = int(d.get("mp", 0)) == 1
	sim.slow = float(d.get("sl", 1.0))
	sim.slow_end = 1.0 if int(d.get("se", 0)) == 1 else 0.0
	# the host holds the ball for a tenth of a second. A slow device's frame can be longer, and the hold was over before a
	# frame drew it: it begins with the first frame that draws it, late rather than not at all
	var hold := int(d.get("hs", 0))   # an older app's host does not say: the ball flies on
	_hold_new = _hold_new or hold > 0 and not _held
	_held = hold > 0
	sim.hitstop = maxi(hold, 1) if _hold_new else hold
	sim.server = int(d.get("sv", -1))
	sim.serve_y = float(d.get("sy", sim.serve_y))
	sim.pending_end = int(d.get("pe", 0))
	var mug: Variant = d.get("mug", 0)
	if typeof(mug) == TYPE_ARRAY and (mug as Array).size() == 3:
		sim.mug = {"x": float(mug[0]), "y": float(mug[1]), "t": float(mug[2]), "dir": float(sim.mug.get("dir", 0.0))}
	else:
		sim.mug = {}
	var fx: Array = d.get("fx", [])
	if fx.size() == 7:
		sim.shake = float(fx[0])
		sim.flash = float(fx[1])
		sim.glass_fx = [float(fx[2]), float(fx[3])]
		sim.glass_y = [float(fx[4]), float(fx[5])]
		sim.cheer = float(fx[6])
	var pl: Array = d.get("p", [])
	for i in mini(2, pl.size()):
		var a: Array = pl[i]
		if a.size() < 14:
			continue
		var p := sim.players[i]
		var sc := int(a[4])
		if sc > p.score:
			p.score_pop = 1.0
		p.score = sc
		p.mood = String(a[5])
		var sw := float(a[6])
		if sw > p.swing + 0.05 or String(a[7]) != p.swing_kind:
			p.swing = sw
			p.swing_kind = String(a[7])
		p.jump = float(a[8])
		p.faint = float(a[9])
		p.coffee = float(a[10])
		p.ps_ready = int(a[11]) == 1
		p.ps_fx = maxf(p.ps_fx, float(a[12]))
		p.squash = maxf(p.squash, float(a[13]))
		if i == 0:
			_opp = Vector2(float(a[0]), float(a[1]))
			_opp_v = Vector2(float(a[2]), float(a[3]))
		else:
			_host_view = Vector2(float(a[0]), float(a[1]))
	var bb: Array = d.get("b", [])
	if bb.size() >= 14:
		var nb := PadelSim.Ball.new()
		nb.x = float(bb[0]); nb.y = float(bb[1]); nb.z = float(bb[2])
		nb.vx = float(bb[3]); nb.vy = float(bb[4]); nb.vz = float(bb[5])
		nb.live = int(bb[6]) == 1
		nb.fire = int(bb[7]) == 1
		nb.bounces = int(bb[8]); nb.glass = int(bb[9]); nb.last = int(bb[10]); nb.hits = int(bb[11])
		nb.ps = int(bb[12]) == 1
		nb.netted = int(bb[13]) == 1
		nb.volley = bb.size() > 14 and int(bb[14]) == 1   # an older app's host does not say
		if nb.live and hold == 0:
			sim._phys(nb, age, false)
		var drawn := Vector3(sim.ball.x, sim.ball.y, sim.ball.z)
		var err := drawn - Vector3(nb.x, nb.y, nb.z)
		if not _ball.live or not nb.live or err.length() > 120.0:
			_ball_err = Vector3.ZERO
		else:
			_ball_err = err
		if nb.hits == 0 and _ball.hits > 0:
			game.play_effect(["trail"])
		_ball = nb
	for e: Variant in d.get("ev", []):
		if typeof(e) == TYPE_ARRAY and not (e as Array).is_empty():
			game.play_effect(e)
	var w := int(d.get("w", 0))
	if st == "end" and not _ended_seen and w != 0:
		_ended(w)
	if d.has("stats"):
		(sim.stats as Dictionary).merge(d.stats, true)


# --- falling back, leaving -----------------------------------------------------------------------------------------------

## No live match after all: the other's agent run by the computer instead (its result counts as well).
func fallback(why: String) -> void:
	Bench.milestone("padel_fallback", {"match": match_id, "why": why})
	if peer_seen or Link.state == "live" or transport.is_valid():
		_send({"k": "bye"})
	_disconnect()
	var g := game
	g.live = null
	g.hud.clear_ticker()
	g.start("cpu")
	g.hud.say(why)
	queue_free()


func leave() -> void:
	if game.screen == "lobby" or game.mode == "live" and not over():
		_send({"k": "bye"})
	_left = true   # this screen still has the rest of the frame: an input after the goodbye would say that they are back
	_disconnect()


func _disconnect() -> void:
	if Link.match_message.is_connected(_on_message):
		Link.match_message.disconnect(_on_message)
