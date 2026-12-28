class_name PadelSim
extends RefCounted
## The padel game's rules, physics, computer players and commentary: the reference game's, step for step, at 60
## steps a second, with no drawing. The view and the HUD read its state and drain its effects (fx); a live match
## sends them to the other screen (PadelLive). Positions are the reference game's court units ("px"): x along the
## court (the left player's side is -1, the net at NX), y across it, z height.
##
## States: menu → (lobby) → intro → serve ⇄ play → point → (serve | end). First to 7 points; the 60 s clock runs only
## in play; when it runs out, the next point that leaves the scores apart ends the match, and a tie makes the next
## point golden.

const CX0 := 110.0
const CX1 := 850.0
const CY0 := 178.0
const CY1 := 466.0
const NX := 480.0
const MIDY := 322.0
const NET_H := 26.0
const G := 980.0
const DT := 1.0 / 60.0
const WIN_SCORE := 7
const CLOCK := 60.0
const INTRO_S := 4.8
const RUN_SPEED := 248.0
const REACH := 46.0      ## how far from the racket a player takes the ball (reach_of: a coffee and a better racket add to it)
const RACKET_AT := 14.0  ## the racket's place: this far in front of the player
const TOO_HIGH := 80.0   ## a ball over this passes over the racket
const SMASH_Z := 30.0    ## a ball over this can be smashed; a press under it is a power drive
const EPS := 0.000001

## Commentary lines (the reference game's). {W} point or match winner, {L} point loser, {S} server, {Q} catchphrase,
## {R} racket, {WO}/{LO} the owners.
const LINES := {
	"serve": ["{S} to serve. Clean desk, clean serve.", "{S} serves. The office holds its breath.", "{S} serving. Somebody mute the chat."],
	"win": ["{W} plays like a clean desk.", "{W}: 0 waits, 100% vibes.", "That point was reviewed AND approved.",
		"{W} with a one-line fix of a point.", "{W} ships it. No staging, straight to prod.", "{W} strikes back! The backlog fears it now."],
	"lose": ["{L} looks at the sky. The sky is a ceiling. It's an office.", "{L} requests changes. On itself.",
		"{L} blames the network. The ball has no network.", "{L} watched it bounce twice. Classic \"I'll look at it later\".",
		"{L} is still thinking about that last PR."],
	"power": ["POWER SHOT! {W} winds up the {R}. The glass is scared.", "{W} fires the {R} power shot. Legendary gear, legendary noise."],
	"sweet": ["Sweet spot! {W}'s {R} reaches what a club racket can't.", "{W} stretches… and the {R} finds it. Gear matters!"],
	"carbon": ["CARBON SMASH! The {R} hits harder."],
	"fire": ["The ball is ON FIRE. HR has been notified.", "5 hits! That ball has more commits than main."],
	"glass": ["Off the glass! Facilities will invoice that.", "GLASS! That's the padel signature, folks.", "Back wall rebound! Somebody frame that."],
	"smash": ["SMASH! Merged straight to main, no review!", "What a smash! The crowd force-pushed their coffee."],
	"out": ["Straight into the glass, no bounce. OUT. Like a PR without tests.", "OUT! Wrong branch, wrong wall."],
	"net": ["Into the net. Rollback! Rollback!", "Net! That one is blocked on review."],
	"back": ["Off the glass and back over the net. Nobody touched it. Point!"],
	"long": ["This rally needs its own standup."],
	"mug": ["A mystery coffee mug is sneaking across the court..."],
	"mug_got": ["{W} drinks the mystery coffee. Whose mug WAS that??"],
	"mug_gone": ["The mug escaped. Nobody saw anything."],
	"mp": ["MATCH POINT! Someone's PR review is on the line."],
	"mp_friendly": ["MATCH POINT!"],
	"golden": ["Time's up and it's tied. GOLDEN POINT!"],
}
const HIT_WORDS := ["BONK!", "PLOK!", "THWACK!", "POK!", "BOINK!", "TOK!"]
const SMASH_WORDS := ["SMASH!", "KA-POW!", "SMASH!"]
## Effect codes (also what a live match sends to the other screen): bubble, say, sound, sparks, ring, confetti, dust,
## steam, glass, coins.
const FX_CODES := ["b", "s", "x", "k", "r", "c", "d", "m", "g", "o"]


class Ball:
	var x := 0.0
	var y := 0.0
	var z := 0.0
	var vx := 0.0
	var vy := 0.0
	var vz := 0.0
	var live := false
	var fire := false
	var bounces := 0      ## bounces on the receiver's side since the last hit
	var glass := 0        ## 1 after a legal glass rebound
	var last := 0         ## side of the last hitter (-1 left, 1 right, 0 nobody)
	var hits := 0         ## hits in this rally
	var ps := false       ## a power shot is flying
	var netted := false
	var kind := ""        ## the last shot's kind
	var volley := false   ## the last shot took it out of the air (no bounce since the shot before, or the serve)
	var idle := 0.0       ## seconds since the last hit (a ball nobody can reach ends the point)

	func copy() -> Ball:
		var b := Ball.new()
		b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.live = live; b.fire = fire
		b.bounces = bounces; b.glass = glass; b.last = last; b.hits = hits; b.ps = ps; b.netted = netted; b.kind = kind; b.volley = volley
		return b


class Player:
	var side := -1
	var agent: Dictionary = {}     ## {id, name, owner, colour, line}
	var gear: Dictionary = {}
	var name := ""
	var x := 0.0
	var y := 0.0
	var vx := 0.0
	var vy := 0.0
	var speed := RUN_SPEED
	var swing := 0.0
	var swing_kind := ""
	var squash := 0.0
	var hit_cd := 0.0
	var mood := "ok"              ## ok | happy | sad
	var mood_t := 0.0
	var coffee := 0.0
	var score := 0
	var score_pop := 0.0
	var ai: Dictionary = {}       ## the computer plays this player when not empty
	var remote := false           ## a live guest moves this player (its inputs come over the socket)
	var faint := 0.0
	var step := 0.0
	var smash_buf := 0.0
	var aim_in := 0.0
	var jump := 0.0
	var ps_ready := false
	var ps_fx := 0.0
	var fx: Dictionary = PadelStats.NEUTRAL   ## the person's stats in the game (PadelStats)
	var said := false             ## the catchphrase was said in this match
	var sweet_at := -99.0
	## what the person at the keys (or the touch screen) wants: a direction, or a point to run to
	var in_dx := 0.0
	var in_dy := 0.0
	var in_touch := false
	var in_tx := 0.0
	var in_ty := 0.0

	func face() -> float:
		return -float(side)


var mode := "cpu"                 ## 2p | cpu | demo | live
var state := "menu"
var t := 0.0                      ## game time (slow motion makes it slower)
var real_t := 0.0
var state_t := 0.0
var frame := 0
var clock := CLOCK
var server := -1
var serve_y := MIDY + 55.0
var golden := false
var match_point := false
var winner := 0                   ## side of the match winner, 0 while it runs
var loser := 0
var slow := 1.0
var slow_end := 0.0
var shake := 0.0
var hitstop := 0
var flash := 0.0
var pending_end := 0
var mug: Dictionary = {}          ## {x, y, dir, t} while a coffee mug runs around
var mug_next := 10.0
var cheer := 0.0
var glass_fx := [0.0, 0.0]
var glass_y := [MIDY, MIDY]
var wave_x := -999.0
var stats: Dictionary = {}
var bet := 20
var ghost := false
var loaners := true
var lines: Dictionary = LINES       ## the commentary, by moment: the office's (LINES), or a club's (the game sets them)
var text_of := Callable()           ## the world's text for an office text and its values (the game's); none: as it is
var name_in := Callable()           ## a name in a line, isolated (the game's: WorldWords.name_in); none: as it is
var sentence_of := Callable()       ## a line with names in it, as the app shows it (the game's: WorldWords.sentence); none: as it is
var tells_why := false              ## a word over the player who was too late ("2 bounces"): the game sets it
var players: Array[Player] = []
var ball := Ball.new()
var fx: Array = []                ## effects since the last drain: [code, ...args]
var events: Array = []            ## what happened, for tests and the result: {f, type, score}
var seed_value := 0
var _seed := 0
static var _vars := {}           ## a script (the sim's, the ball's, the player's) -> its variables' names (_copy_vars)


func _init(seed_in := -1) -> void:
	reseed(seed_in)


func reseed(seed_in := -1) -> void:
	seed_value = seed_in if seed_in >= 0 else randi()
	_seed = seed_value & 0xFFFFFFFF


# --- random numbers (the reference game's: seeded, the same match for the same seed) ------------------------------

func rand() -> float:
	_seed = (_seed + 0x6D2B79F5) & 0xFFFFFFFF
	var a := _imul(_seed ^ (_seed >> 15), 1 | _seed)
	a = ((a + _imul(a ^ (a >> 7), 61 | a)) & 0xFFFFFFFF) ^ a
	return float((a ^ (a >> 14)) & 0xFFFFFFFF) / 4294967296.0


static func _imul(a: int, b: int) -> int:
	a &= 0xFFFFFFFF
	b &= 0xFFFFFFFF
	return (a * (b & 0xFFFF) + (((a * (b >> 16)) & 0xFFFF) << 16)) & 0xFFFFFFFF


func R(lo: float, hi: float) -> float:
	return lo + (hi - lo) * rand()


func pick(list: Array) -> Variant:
	return list[mini(int(rand() * list.size()), list.size() - 1)]


static func ease_out(k: float) -> float:
	k = clampf(k, 0.0, 1.0)
	return 1.0 - pow(1.0 - k, 3.0)


static func ease_back(k: float) -> float:
	k = clampf(k, 0.0, 1.0)
	return 1.0 + 2.9 * pow(k - 1.0, 3.0) + 1.9 * pow(k - 1.0, 2.0)


static func mk_ai(skill: float) -> Dictionary:
	return {"skill": skill, "err": 0.06 + (1.0 - skill) * 0.3, "smash_p": 0.5, "glass_love": 0.55, "react": 0.0,
		"plan": {}, "plan_hits": -1, "jx": 0.0, "jy": 0.0}


## The computer that grows (grown), level by level: [skill (mk_ai's), pace (its shots' flight time, times), aim (-1 at
## the person, 0 anywhere as mk_ai's, 1 away from them: into the corner away from them, deep while they are at the
## net), miss (its misjudged balls and errors, times), smash_p (how often it smashes a high ball)].
## Set with a small model of a person (these rules only, 40 matches a level; test_padel_grows has a smaller one): who
## follows the ball only wins 70 % at level 1, 55 % at 2, 25 % at 3, 10 % at 4; who reads the marks (PadelMark) wins
## nearly every match up to level 4, and then, reacting in 0.7 s, 70 % at 5, 58 % at 6, 28 % at 7; in 0.5 s 80 % at 7,
## 62 % at 8, 15 % at 9; in 0.3 s 88 % at 9 and 42 % at 10. Each finds their own level, where they win about every second
## match.
const GROWN := [
	[0.5, 1.15, -0.6, 1.6, 0.2],
	[0.55, 1.12, -0.45, 1.48, 0.25],
	[0.63, 1.06, -0.25, 1.28, 0.33],
	[0.78, 0.94, 0.3, 0.88, 0.5],
	[0.82, 0.91, 0.4, 0.8, 0.55],
	[0.85, 0.89, 0.47, 0.73, 0.6],
	[0.88, 0.87, 0.54, 0.66, 0.63],
	[0.92, 0.85, 0.61, 0.6, 0.67],
	[0.96, 0.82, 0.7, 0.52, 0.72],
	[1.0, 0.79, 0.78, 0.45, 0.78],
]
const LEVELS := 10   ## GROWN's levels

## The computer of a club's practice at a level, 1 to LEVELS: it grows with the person who plays it (PadelGame). Level 1
## hits slowly, near the person, and misses often; each level hits a little faster, farther from the person, misses
## less and smashes more (GROWN). The office and the matches that count play mk_ai.
static func grown(level: int) -> Dictionary:
	var row: Array = GROWN[clampi(level, 1, LEVELS) - 1]
	var ai := mk_ai(float(row[0]))
	ai["pace"] = float(row[1])
	ai["aim"] = float(row[2])
	ai["miss"] = float(row[3])
	ai["smash_p"] = float(row[4])
	return ai


# --- a match -----------------------------------------------------------------------------------------------------

## A new match: a and b are the agents ({id, name, owner, colour, line}), ga and gb their gear (PadelGear.build).
## mode: 2p (two people at one keyboard), cpu (me vs the other's agent run by the computer), demo (computer vs
## computer), live (the right player is the other screen's; see PadelLive).
func new_match(mode_in: String, a: Dictionary, b: Dictionary, ga: Dictionary, gb: Dictionary) -> void:
	mode = mode_in
	players.clear()
	for i in 2:
		var p := Player.new()
		p.side = -1 if i == 0 else 1
		p.agent = a if i == 0 else b
		p.gear = ga if i == 0 else gb
		p.name = String(p.agent.get("name", "Player"))
		p.x = CX0 + 130.0 if i == 0 else CX1 - 130.0
		p.y = MIDY
		p.fx = PadelStats.effects(p.agent.get("stats"))
		p.speed = RUN_SPEED * (1.0 + float(p.gear.get("spd", 0.0))) * float(p.fx.speed)
		p.ps_ready = bool(p.gear.get("power", false))
		players.append(p)
	if mode == "demo":
		players[0].ai = mk_ai(0.9)
		players[1].ai = mk_ai(0.86)
	elif mode == "cpu":
		players[1].ai = mk_ai(0.8)
	elif mode == "live":
		players[1].remote = true
	_set_state("intro")
	t = 0.0
	frame = 0
	clock = CLOCK
	server = -1
	serve_y = MIDY + 55.0
	golden = false
	match_point = false
	winner = 0
	loser = 0
	slow = 1.0
	slow_end = 0.0
	shake = 0.0
	hitstop = 0
	flash = 0.0
	pending_end = 0
	mug = {}
	mug_next = R(9.0, 12.0)
	cheer = 0.0
	glass_fx = [0.0, 0.0]
	wave_x = -999.0
	stats = {"fire": 0, "glass": 0, "smash": 0, "coffee": 0, "max_rally": 0, "points": [], "power": 0, "sweet": 0, "carbon": 0}
	events.clear()
	ball = Ball.new()
	ball.x = NX
	ball.y = MIDY
	fx.clear()
	fx.append(["clear"])
	_say((_w("Ghost match!", []) + " " if ghost else "") + (_w("Welcome to the Agent Office Open! Pot: %d coins. Loser owes a PR review.", [bet * 2]) if bet > 0 else
		_w("Welcome! A friendly game: no coins, all fun.", [])))


func me() -> Player:
	return players[0]


func other() -> Player:
	return players[1]


func player_of(side: int) -> Player:
	return players[0] if side < 0 else players[1]


## A key or a tap in the intro, before the countdown: jump to it.
func skip_intro() -> void:
	if state == "intro" and state_t < 3.0:
		state_t = 3.0


## The smash button for one player (index 0 left, 1 right): a smash, or the power shot when it is lit.
func press_smash(i: int) -> void:
	if i >= 0 and i < players.size():
		players[i].smash_buf = 0.3


## What the person moving a player wants (keys: a direction; touch: a point to run to).
func set_input(i: int, dx: float, dy: float, touch := false, tx := 0.0, ty := 0.0) -> void:
	if i < 0 or i >= players.size():
		return
	var p := players[i]
	p.in_dx = dx
	p.in_dy = dy
	p.in_touch = touch
	p.in_tx = tx
	p.in_ty = ty


func _set_state(s: String) -> void:
	state = s
	state_t = 0.0


## One step of 1/60 s (real time).
func step() -> void:
	frame += 1
	real_t += DT
	if state == "menu" or state == "lobby":
		_idle_players(DT)
		return
	if hitstop > 0:
		hitstop -= 1
		_decay(DT * 0.25)
		return
	if slow_end > 0.0:
		slow_end -= DT
		slow = 0.25
	else:
		slow = 0.7 if state == "play" and match_point else 1.0
	var dt := DT * slow
	t += dt
	state_t += dt
	_decay(dt)
	match state:
		"intro":
			if state_t >= INTRO_S:
				_set_state("serve")
				server = -1
				_bubble("GO!", NX, MIDY, 0.0, {"size": 1.6, "life": 1.1})
				_start_rally()
			for p in players:
				_stand(p, dt)
		"serve":
			_serve_step(dt)
		"play":
			clock = maxf(0.0, clock - dt)
			_move_players(dt)
			_try_hits()
			_mug_step(dt)
			if ball.live:
				ball.idle += dt
				_phys(ball, dt, true)
				if state == "play" and ball.idle > 8.0:
					# nobody can reach it any more: the point goes to whoever is not on the ball's side
					_point_to(1 if ball.x < NX else -1, "dead")
		"point":
			_move_players(dt)
			if ball.live:
				_phys(ball, dt, false)
			if state_t >= 1.5:
				if pending_end != 0:
					_end_match(pending_end)
				else:
					serve_y = MIDY - 55.0 if rand() < 0.5 else MIDY + 55.0
					_start_rally()
		"end":
			_end_step(dt)
	for p in players:
		p.hit_cd = maxf(0.0, p.hit_cd - dt)
		p.smash_buf = maxf(0.0, p.smash_buf - dt)
		p.coffee = maxf(0.0, p.coffee - dt)
		if p.mood_t > 0.0:
			p.mood_t -= dt
			if p.mood_t <= 0.0 and state != "end":
				p.mood = "ok"
	if wave_x > -999.0:
		wave_x += 760.0 * dt
		if wave_x > 1120.0:
			wave_x = -999.0


## Runs n steps (tests; also how a guest catches up).
func advance(n: int) -> void:
	for i in n:
		step()


func _decay(dt: float) -> void:
	shake = maxf(0.0, shake - 32.0 * dt)
	flash = maxf(0.0, flash - 3.0 * dt)
	glass_fx[0] = maxf(0.0, glass_fx[0] - 2.5 * dt)
	glass_fx[1] = maxf(0.0, glass_fx[1] - 2.5 * dt)
	cheer = maxf(0.0, cheer - dt)
	for p in players:
		p.score_pop = maxf(0.0, p.score_pop - 2.5 * dt)
		p.squash = maxf(0.0, p.squash - 5.0 * dt)
		p.swing = maxf(0.0, p.swing - 5.5 * dt)
		p.ps_fx = maxf(0.0, p.ps_fx - 1.5 * dt)


func _start_rally() -> void:
	_set_state("serve")
	for p in players:
		p.ps_ready = bool(p.gear.get("power", false))
	ball = Ball.new()
	ball.x = player_of(server).x
	ball.y = player_of(server).y
	fx.append(["trail"])
	match_point = golden or players[0].score == WIN_SCORE - 1 or players[1].score == WIN_SCORE - 1
	if match_point and not golden:
		_line("mp" if bet > 0 else "mp_friendly")   # one draw either way: a seed plays the same points with and without a bet
		_bubble("MATCH POINT", NX, MIDY, MIDY - 240.0, {"size": 1.15, "life": 1.4, "bg": "#ffd1c2", "col": "#b3261e"})
	elif not (stats.points as Array).is_empty() and rand() < 0.35:
		_line("serve", {"S": player_of(server).name})


func _serve_step(dt: float) -> void:
	var s := player_of(server)
	_move_to(s, CX0 + 60.0 if s.side < 0 else CX1 - 60.0, serve_y, dt, 1.3)
	for p in players:
		if p != s:
			_control(p, dt)
	var k := clampf(state_t / 0.85, 0.0, 1.0)
	ball.x = s.x + s.face() * 16.0
	ball.y = s.y + 2.0
	ball.z = 22.0 + sin(k * PI) * 46.0
	ball.live = false
	if state_t >= 0.9:
		ball.z = 34.0
		ball.live = true
		_hit(s, "serve")
		_set_state("play")
		serve_y = MIDY - 55.0 if serve_y > MIDY else MIDY + 55.0


# --- players -------------------------------------------------------------------------------------------------------

func _move_players(dt: float) -> void:
	for p in players:
		if state == "point" and pending_end != 0:
			_move_to(p, NX - 170.0 if p.side < 0 else NX + 170.0, MIDY - 36.0, dt, 0.8)
		else:
			_control(p, dt)


func _control(p: Player, dt: float) -> void:
	if not p.ai.is_empty():
		_ai_move(p, dt)
	elif p.remote:
		pass   # the live host moves a remote player from its inputs (PadelLive)
	else:
		_human(p, dt)


func _stand(p: Player, dt: float) -> void:
	_drive(p, 0.0, 0.0, dt)


func _idle_players(dt: float) -> void:
	for p in players:
		_stand(p, dt)


func _bounds(p: Player) -> Rect2:
	if p.side < 0:
		return Rect2(CX0 + 18.0, CY0 + 12.0, (NX - 24.0) - (CX0 + 18.0), (CY1 - 6.0) - (CY0 + 12.0))
	return Rect2(NX + 24.0, CY0 + 12.0, (CX1 - 18.0) - (NX + 24.0), (CY1 - 6.0) - (CY0 + 12.0))


func _drive(p: Player, dx: float, dy: float, dt: float, mag := 1.0) -> void:
	var l := sqrt(dx * dx + dy * dy)
	if l > 1.0:
		dx /= l
		dy /= l
	var spd := p.speed * (1.45 if p.coffee > 0.0 else 1.0) * mag * PadelStats.tired(p.fx, ball.hits)
	var k := minf(1.0, 14.0 * dt)
	p.vx += (dx * spd - p.vx) * k
	p.vy += (dy * spd - p.vy) * k
	var b := _bounds(p)
	p.x = clampf(p.x + p.vx * dt, b.position.x, b.end.x)
	p.y = clampf(p.y + p.vy * dt, b.position.y, b.end.y)
	p.step += sqrt(p.vx * p.vx + p.vy * p.vy) * dt * 0.09


func _move_to(p: Player, gx: float, gy: float, dt: float, boost := 1.0) -> void:
	var dx := gx - p.x
	var dy := gy - p.y
	var d := sqrt(dx * dx + dy * dy)
	if d < 3.0:
		_drive(p, 0.0, 0.0, dt)
		return
	_drive(p, dx / d, dy / d, dt, minf(1.0, d / 30.0) * boost)


## A person plays: keys give a direction (and aim the next shot up or down); a touch runs to the point.
func _human(p: Player, dt: float) -> void:
	if p.in_dx != 0.0 or p.in_dy != 0.0:
		p.aim_in = clampf(p.in_dy, -1.0, 1.0)
		_drive(p, p.in_dx, p.in_dy, dt)
	elif p.in_touch:
		p.aim_in = clampf((p.in_ty - MIDY) / 120.0, -1.0, 1.0)
		_move_to(p, p.in_tx, p.in_ty + 20.0, dt)
	else:
		_drive(p, 0.0, 0.0, dt)


# --- the computer ----------------------------------------------------------------------------------------------------

func _ai_move(p: Player, dt: float) -> void:
	var ai := p.ai
	var face := p.face()
	var gx := CX0 + 125.0 if p.side < 0 else CX1 - 125.0
	var gy := lerpf(MIDY, ball.y, 0.3)
	if ball.live and ball.last != p.side and ball.bounces < 2 and state == "play":
		if int(ai.plan_hits) != ball.hits:
			ai.react = float(ai.react) - dt
			if float(ai.react) <= 0.0:
				_ai_plan(p)
				ai.plan_hits = ball.hits
		var plan: Dictionary = ai.plan
		if not plan.is_empty() and int(ai.plan_hits) == ball.hits:
			gx = float(plan.x) - 14.0 * face + float(ai.jx)
			gy = float(plan.y) + float(ai.jy)
	else:
		ai.react = 0.06 + (1.0 - float(ai.skill)) * 0.3 + R(0.0, 0.08)
		ai.plan = {}
		if not mug.is_empty() and state == "play" and (float(mug.x) < NX) == (p.side < 0):
			gx = float(mug.x)
			gy = float(mug.y)
	_move_to(p, gx, gy, dt)


func _ai_plan(p: Player) -> void:
	var ai := p.ai
	var face := p.face()
	var b := ball.copy()
	var cands: Array[Dictionary] = []
	var bx := _bounds(p)
	var run := p.speed * (1.45 if p.coffee > 0.0 else 1.0) * PadelStats.tired(p.fx, ball.hits)
	for i in 170:
		if _phys(b, DT, false) == "dead":
			break
		if (b.x < NX) == (p.side < 0) and b.z > 3.0 and b.z < 70.0:
			var tt := (i + 1) * DT
			var cx := clampf(b.x - 14.0 * face, bx.position.x, bx.end.x)
			var cy := clampf(b.y, bx.position.y, bx.end.y)
			var need := maxf(0.0, Vector2(cx - p.x, cy - p.y).length() - 28.0) / run
			cands.append({"t": tt, "x": b.x, "y": b.y, "z": b.z, "b": b.bounces, "g": b.glass, "need": need, "ok": need <= tt})
	var plan: Dictionary = {}
	var glassy := cands.filter(func(c: Dictionary) -> bool: return int(c.g) == 1 and c.ok)
	if not glassy.is_empty() and rand() < float(ai.glass_love):
		plan = glassy[mini(3, glassy.size() - 1)].duplicate()
		plan["wait_glass"] = true
	if plan.is_empty():
		var bounced := cands.filter(func(c: Dictionary) -> bool: return int(c.b) == 1 and int(c.g) == 0 and float(c.z) > 8.0 and float(c.z) < 56.0 and c.ok)
		if not bounced.is_empty() and rand() < 0.72:
			plan = bounced[int(bounced.size() * 0.35)]
	if plan.is_empty():
		for c in cands:
			if c.ok:
				plan = c
				break
	if plan.is_empty() and not cands.is_empty():
		var best := INF
		for c in cands:
			var late := float(c.need) - float(c.t)
			if late < best:
				best = late
				plan = c
	ai.plan = plan
	var err := float(ai.err)
	ai.jx = R(-1.0, 1.0) * err * 45.0
	ai.jy = R(-1.0, 1.0) * err * 60.0
	var whiff := 0.05 + (1.0 - float(ai.skill)) * 0.4 + mini(ball.hits, 14) * 0.012
	whiff += {"smash": 0.35, "power": 0.15, "ps": 0.3}.get(ball.kind, 0.0)
	whiff *= float(ai.get("miss", 1.0))
	if rand() < whiff:
		ai.jx = (-1.0 if rand() < 0.5 else 1.0) * R(55.0, 85.0)
		ai.jy = (-1.0 if rand() < 0.5 else 1.0) * R(55.0, 85.0)


# --- shots -----------------------------------------------------------------------------------------------------------

func _try_hits() -> void:
	if not ball.live:
		return
	for p in players:
		if ball.last == p.side or (ball.x < NX) != (p.side < 0) or ball.bounces >= 2 or p.hit_cd > 0.0:
			continue
		var face := p.face()
		var rx := p.x + face * RACKET_AT
		var d := Vector2(ball.x - rx, (ball.y - p.y) * 1.1).length()
		var reach := reach_of(p)
		if d > reach or ball.z > TOO_HIGH:
			continue
		var kind := "drive"
		if not p.ai.is_empty():
			var plan: Dictionary = p.ai.plan
			if plan.get("wait_glass", false) and ball.glass == 0:
				continue
			if p.ps_ready and ball.hits >= 2 and ball.z > 12.0 and rand() < 0.4:
				kind = "ps"
			elif ball.z > 46.0 and rand() < float(p.ai.smash_p):
				kind = "smash"
			elif rand() < 0.15:
				kind = "lob"
		elif p.smash_buf > 0.0:
			kind = "ps" if p.ps_ready else "smash" if ball.z > SMASH_Z else "power"
			p.smash_buf = 0.0
		if d > reach - float(p.gear.get("reach", 0.0)):
			_fx("r", rx + 10.0 * face, ball.y, ball.z, _hex(p.gear.get("rim", Color.WHITE)), 44.0)
			_fx("k", ball.x, ball.y, ball.z, "#bff3ff", 10, 200.0)
			if real_t - p.sweet_at > 3.5:
				p.sweet_at = real_t
				_bubble("SWEET SPOT!", p.x, p.y, 128.0, {"size": 0.78, "bg": "#dff6ff", "col": "#1b6fa8", "life": 1.0})
			stats.sweet = int(stats.sweet) + 1
			if int(stats.sweet) == 1 or rand() < 0.25:
				_line("sweet", {"W": p.name, "R": String(p.gear.get("name", "racket"))})
		_hit(p, kind)
		return


## When `p` hits the ball next, if within `steps` steps of the match from now: {steps (1: in the next step), kind (as
## _hit takes it: serve, drive, lob, power, smash, ps), the ball's bounces before it, the ball's place x, y at the end
## of that step (as it leaves: where the view sees it at the hit), its place hx, hy, hz as it is hit (before that
## step's flight) and its speed hvx, hvy, hvz as it came (a serve's none: tossed), and p's place px, py then}; empty if
## not. Played on
## ahead on a copy of the match (copy(): its dice with it), so nothing of the match changes and the same seed still
## plays the same match; a computer's choice of a smash, a lob or a power shot is known as the dice will make it. A
## person's keys or touch are taken to stay as they are now (a press of the smash button after now is not known), and
## a live guest's player to run on as it runs. A light run of the ball and p alone comes first (_hit_within): the copy
## only when that finds a hit. The view starts a stroke by it, so that its racket meets the ball as the ball leaves
## (PadelView._sync_player).
func next_hit(p: Player, steps: int) -> Dictionary:
	var i := players.find(p)
	if i < 0 or not _hit_within(p, steps):
		return {}
	var s := copy()
	var q := s.players[i]
	for n in range(1, steps + 1):
		var bounces := s.ball.bounces
		var h := s.ball.hits
		var at := Vector3(s.ball.x, s.ball.y, s.ball.z)   # a step hits the ball where the one before left it (_try_hits)
		var av := Vector3(s.ball.vx, s.ball.vy, s.ball.vz)   # and as fast as it came
		if q.remote:   # a live guest's player: the host moves it from its inputs (PadelLive); here it runs on
			var bx := s._bounds(q)
			q.x = clampf(q.x + q.vx * DT * s.slow, bx.position.x, bx.end.x)
			q.y = clampf(q.y + q.vy * DT * s.slow, bx.position.y, bx.end.y)
		s.step()
		if s.ball.hits > h and s.ball.last == q.side:
			if s.ball.kind == "serve":
				at = Vector3(s.ball.x, s.ball.y, s.ball.z)   # the serve's step tosses the ball, hits it and stays there
				av = Vector3.ZERO
			return {"steps": n, "kind": s.ball.kind, "bounces": bounces, "x": s.ball.x, "y": s.ball.y, "px": q.x, "py": q.y,
				"hx": at.x, "hy": at.y, "hz": at.z, "hvx": av.x, "hvy": av.y, "hvz": av.z}
		if not s.state in ["serve", "play"]:
			return {}
	return {}


## How far from p's racket p takes the ball now.
func reach_of(p: Player) -> float:
	return REACH + (10.0 if p.coffee > 0.0 else 0.0) + float(p.gear.get("reach", 0.0))


## Whether p may hit the ball within `steps` steps (next_hit's light run): the ball's flight (_phys) and p's run (its
## computer's plan, a person's keys or touch, a live guest's run) on copies, and the serve's toss, by the rules of
## step and _try_hits.
func _hit_within(p: Player, steps: int) -> bool:
	var hold := hitstop
	var dt := DT * slow
	var g := Player.new()   # what p's run and reach read
	g.side = p.side
	g.x = p.x
	g.y = p.y
	g.vx = p.vx
	g.vy = p.vy
	g.speed = p.speed
	g.coffee = p.coffee
	g.gear = p.gear
	g.hit_cd = p.hit_cd
	g.fx = p.fx
	g.in_dx = p.in_dx
	g.in_dy = p.in_dy
	g.in_touch = p.in_touch
	g.in_tx = p.in_tx
	g.in_ty = p.in_ty
	if state == "serve" and p == player_of(server) and not ball.live:
		var st := state_t
		for n in steps:
			if hold > 0:
				hold -= 1
			else:
				st += dt
				if st >= 0.9:
					return true
		return false
	if state != "play" or not ball.live or ball.last == p.side:
		return false
	var b := ball.copy()
	var glass_wait := not p.ai.is_empty() and bool((p.ai.plan as Dictionary).get("wait_glass", false))
	for n in steps:
		if hold > 0:
			hold -= 1
			continue
		if not p.ai.is_empty():
			var gx := CX0 + 125.0 if p.side < 0 else CX1 - 125.0
			var gy := lerpf(MIDY, b.y, 0.3)
			var plan: Dictionary = p.ai.plan
			if not plan.is_empty() and int(p.ai.plan_hits) == b.hits:
				gx = float(plan.x) - 14.0 * p.face() + float(p.ai.jx)
				gy = float(plan.y) + float(p.ai.jy)
			_move_to(g, gx, gy, dt)
		elif p.remote:
			var bx := _bounds(g)
			g.x = clampf(g.x + g.vx * dt, bx.position.x, bx.end.x)
			g.y = clampf(g.y + g.vy * dt, bx.position.y, bx.end.y)
		else:
			_human(g, dt)
		# the step's hit, as _try_hits takes it
		if (b.x < NX) == (p.side < 0) and b.bounces < 2 and g.hit_cd <= 0.0 and b.z <= TOO_HIGH and not (glass_wait and b.glass == 0):
			var d := Vector2(b.x - (g.x + p.face() * RACKET_AT), (b.y - g.y) * 1.1).length()
			if d <= reach_of(g):
				return true
		if _phys(b, dt, false) == "dead":
			return false
		g.hit_cd = maxf(0.0, g.hit_cd - dt)
		g.coffee = maxf(0.0, g.coffee - dt)
	return false


## A copy of the match as it stands, to play on ahead (next_hit): every variable of it, its ball and its players too
## (their computer's plans with them) and its dice where they stand; the commentary's lines shared (only read), and no
## effects or events yet.
func copy() -> PadelSim:
	var s := PadelSim.new(0)
	_copy_vars(self, s, ["players", "ball", "lines", "fx", "events"])
	s.lines = lines
	s.ball = Ball.new()
	_copy_vars(ball, s.ball)
	var ps: Array[Player] = []
	for p in players:
		var q := Player.new()
		_copy_vars(p, q)
		ps.append(q)
	s.players = ps
	return s


## Sets each variable of `to` to `from`'s (the same script's) but those in `skip`, an array or a dictionary copied (one
## that cannot change shared).
static func _copy_vars(from: Object, to: Object, skip: Array = []) -> void:
	var sc: Script = from.get_script()
	if not _vars.has(sc):
		var names := PackedStringArray()
		for v: Dictionary in from.get_property_list():
			if int(v["usage"]) & PROPERTY_USAGE_SCRIPT_VARIABLE:
				names.append(String(v["name"]))
		_vars[sc] = names
	for n: String in _vars[sc]:
		if skip.has(n):
			continue
		var x: Variant = from.get(n)
		if (x is Array and not (x as Array).is_read_only()) or (x is Dictionary and not (x as Dictionary).is_read_only()):
			x = x.duplicate(true)
		to.set(n, x)


## Across the court, where a computer with aim (grown) puts its ball: from `ty` (at random) towards the side away from the
## other player (aim > 0) or towards them (aim < 0).
func _aimed_y(p: Player, ty: float, aim: float) -> float:
	var o := players[1] if p == players[0] else players[0]
	if aim < 0.0:
		return lerpf(ty, clampf(o.y, CY0 + 36.0, CY1 - 36.0), -aim)
	return lerpf(ty, CY0 + 36.0 if o.y > MIDY else CY1 - 36.0, aim)


## How deep (0 at the net, 1 at the back) a ball goes away from the other player: deep while they stand nearer the net
## than the middle of their half, short while they stand behind it.
func _away_u(p: Player) -> float:
	var o := players[1] if p == players[0] else players[0]
	return 0.95 if absf(o.x - NX) < (NX - CX0) * 0.5 else 0.5


func _hit(p: Player, kind: String) -> void:
	var face := p.face()
	var near := NX + face * 70.0
	var far := CX1 - 34.0 if face > 0.0 else CX0 + 34.0
	var ty := 0.0
	var aim := float(p.ai.get("aim", 0.0))
	if not p.ai.is_empty():
		ty = R(CY0 + 36.0, CY1 - 36.0)
		if aim != 0.0:
			ty = _aimed_y(p, ty, aim)
	else:
		ty = clampf(MIDY + p.aim_in * 105.0 + R(-45.0, 45.0), CY0 + 34.0, CY1 - 34.0)
	var speed_up := 1.0 + mini(ball.hits, 12) * 0.022 + (0.1 if ball.fire else 0.0)
	var u := 0.0
	var T := 1.0
	match kind:
		"ps":
			u = R(0.62, 0.88)
			T = R(0.33, 0.38)
		"smash":
			u = R(0.5, 0.85)
			T = R(0.36, 0.46) / (float(p.gear.get("smash", 1.0)) * float(p.fx.power))
		"power":
			u = R(0.55, 0.9)
			T = R(0.55, 0.65) / speed_up
		"lob":
			u = R(0.86, 0.99)
			T = R(1.3, 1.5)
		"serve":
			u = R(0.4, 0.65)
			T = 1.0
			ty = R(MIDY + 30.0, CY1 - 40.0) if p.y < MIDY else R(CY0 + 40.0, MIDY - 30.0)
		_:
			u = R(0.45, 0.95)
			T = R(0.8, 1.02) / speed_up
	if not p.ai.is_empty() and kind != "serve":
		T *= float(p.ai.get("pace", 1.0))
		if aim > 0.0 and kind == "drive":
			u = lerpf(u, _away_u(p), aim)
	var into_net := false
	if not p.ai.is_empty() and kind != "serve" and kind != "ps":
		var ep := (maxf(0.02, float(p.ai.err) - float(p.gear.get("ctl_err", 0.0))) + mini(ball.hits, 14) * 0.011 + (0.05 if kind == "smash" else 0.0)) * float(p.fx.errors) * float(p.ai.get("miss", 1.0))
		if rand() < ep:
			if rand() < 0.55:
				u = R(1.12, 1.35)
			else:
				into_net = true
	var tx := near + (far - near) * u
	var b := ball
	_aim(b, tx, ty, T)
	if into_net:
		var tn := (NX - b.x) / b.vx if absf(b.vx) > 0.001 else 0.2
		tn = maxf(tn, 0.05)
		b.vz = (NET_H * 0.45 - b.z + 0.5 * G * tn * tn) / tn
	else:
		for i in 30:
			if absf(b.vx) < 0.001:
				break
			var tn := (NX - b.x) / b.vx
			if tn <= 0.0 or tn >= T:
				break
			var hz := b.z + b.vz * tn - 0.5 * G * tn * tn
			if hz > NET_H + 10.0:
				break
			T *= 1.06
			_aim(b, tx, ty, T)
	b.last = p.side
	b.volley = b.bounces == 0 and b.hits > 0
	b.bounces = 0
	b.glass = 0
	b.netted = false
	b.live = true
	b.kind = kind
	b.ps = kind == "ps"
	b.idle = 0.0
	b.hits += 1
	p.swing = 1.0
	p.swing_kind = kind
	p.squash = 1.0
	p.hit_cd = 0.25
	var by := b.z
	match kind:
		"ps":
			p.ps_ready = false
			p.ps_fx = 1.0
			shake = 11.0
			hitstop = 7
			flash = 0.7
			_fx("k", b.x, b.y, by, "#ffd23f", 34, 460.0)
			_fx("k", b.x, b.y, by, _hex(p.gear.get("rim", Color.WHITE)), 16, 300.0)
			_fx("r", b.x, b.y, by, "#ffd23f", 70.0)
			_bubble("POWER SHOT!", lerpf(b.x, NX, 0.55), b.y, -64.0 + maxf(0.0, by * 0.9), {"size": 1.3, "bg": "#ffd23f", "col": "#b3261e", "life": 1.3})
			stats.power = int(stats.power) + 1
			_line("power", {"W": p.name, "R": String(p.gear.get("name", "racket"))})
			_sfx("smash")
			cheer = maxf(cheer, 1.2)
		"smash":
			shake = 13.0
			hitstop = 6
			flash = 0.5
			_fx("k", b.x, b.y, by, "#fff36b", 22, 380.0)
			if float(p.gear.get("smash", 1.0)) > 1.0:
				_fx("k", b.x, b.y, by, _hex(p.gear.get("rim", Color.WHITE)), 18, 420.0)
				_bubble("CARBON SMASH!", b.x, b.y, 40.0 + by * 0.9, {"size": 1.2, "bg": "#2a2f38", "col": _hex(p.gear.get("rim", Color.WHITE))})
				stats.carbon = int(stats.carbon) + 1
				if int(stats.carbon) == 1 or rand() < 0.3:
					_line("carbon", {"R": String(p.gear.get("name", "racket"))})
			else:
				_bubble(String(pick(SMASH_WORDS)), b.x, b.y, 40.0 + by * 0.9, {"size": 1.25, "bg": "#ff9f5a", "col": "#ffffff"})
			stats.smash = int(stats.smash) + 1
			_sfx("smash")
			cheer = maxf(cheer, 1.0)
		"serve":
			_bubble("POK!", b.x, b.y, 34.0 + by * 0.9, {"size": 0.8})
			_sfx("hit")
		_:
			if kind == "power":
				shake = maxf(shake, 5.0)
			_bubble(String(pick(HIT_WORDS)), b.x + 10.0 * face, b.y, 36.0 + by * 0.9, {"size": 0.8 if kind == "lob" else 0.9})
			_sfx("hit")
			if kind == "lob":
				_bubble("lob~", b.x, b.y, 70.0 + by * 0.9, {"size": 0.7, "bg": "#fffaf2", "col": "#7a634d"})
	if b.hits == 5 and not b.fire:
		b.fire = true
		stats.fire = int(stats.fire) + 1
		_bubble("ON FIRE!", b.x, b.y, 70.0 + by * 0.9, {"bg": "#ff6a3d", "col": "#fff36b", "size": 1.15, "life": 1.3})
		_line("fire")
		wave_x = -120.0
	if b.hits == 9:
		_line("long")


## Sends the ball so it lands at (tx, ty) after T seconds.
func _aim(b: Ball, tx: float, ty: float, T: float) -> void:
	b.vx = (tx - b.x) / T
	b.vy = (ty - b.y) / T
	b.vz = (0.5 * G * T * T - b.z) / T


# --- the ball --------------------------------------------------------------------------------------------------------

## One physics step. With events: points and effects; without (the computer's look-ahead): "dead" when the rally
## would end there.
func _phys(b: Ball, dt: float, ev: bool) -> String:
	var px := b.x
	b.vz -= G * dt
	b.x += b.vx * dt
	b.y += b.vy * dt
	b.z += b.vz * dt
	# the net
	if not b.netted and (px - NX) * (b.x - NX) <= 0.0 and px != b.x and b.z < NET_H:
		b.x = px
		b.vx = -0.25 * b.vx
		b.vy *= 0.4
		b.netted = true
		if not ev:
			return "dead"
		if state == "play":
			_point_to(-b.last, "net")
		return "net"
	# the ground
	if b.z <= 0.0:
		b.z = 0.0
		if b.vz < 0.0:
			var sp := -b.vz
			b.vz = 0.62 * sp if sp > 60.0 else 0.0
			b.vx *= 0.88
			b.vy *= 0.88
			var on := -1 if b.x < NX else 1
			if on != b.last:
				b.bounces += 1
				if b.bounces >= 2:
					if not ev:
						return "dead"
					if state == "play":
						_point_to(b.last, "dbl")
					return "dbl"
			elif b.bounces >= 1 and b.last != 0:
				# it bounced on the other side, came back over the net and nobody touched it: the hitter's point
				if not ev:
					return "dead"
				if state == "play":
					_point_to(b.last, "back")
				return "back"
			if ev and sp > 60.0:
				if sp > 150.0:
					_fx("d", b.x, b.y, 4)
	# the back glass
	var wall := 0
	if b.x < CX0 + 6.0:
		b.x = CX0 + 6.0
		b.vx = absf(b.vx) * 0.75
		wall = -1
	elif b.x > CX1 - 6.0:
		b.x = CX1 - 6.0
		b.vx = -absf(b.vx) * 0.75
		wall = 1
	if wall != 0:
		var legit := false
		if wall != b.last:
			if b.bounces == 0:
				if not ev:
					return "dead"
				if state == "play":
					_point_to(wall, "out")
				return "out"
			b.glass = 1
			legit = true
		if ev:
			var wi := 0 if wall < 0 else 1
			glass_fx[wi] = 1.0
			glass_y[wi] = b.y
			_fx("g", wall, b.y, b.z)
			if legit and state == "play":
				stats.glass = int(stats.glass) + 1
				_sfx("glass")
				if int(stats.glass) <= 2 or rand() < 0.4:
					_line("glass")
	# the side walls
	if b.y < CY0 + 6.0:
		b.y = CY0 + 6.0
		b.vy = absf(b.vy) * 0.8
		if ev:
			_fx("k", b.x, b.y, b.z, "#ffffff", 4, 120.0)
	elif b.y > CY1 - 6.0:
		b.y = CY1 - 6.0
		b.vy = -absf(b.vy) * 0.8
		if ev:
			_fx("k", b.x, b.y, b.z, "#ffffff", 4, 120.0)
	return ""


# --- what comes next (a view may ask in each frame: worked out from the steps the ball will take, nothing changes) -------

## How slow the match's next steps run (as step sets it: slower at match point, and after the last point).
func next_slow() -> float:
	return 0.25 if slow_end > 0.0 else (0.7 if state == "play" and match_point else 1.0)


## Where a ball in the air comes down first: {x, y, t: the match's seconds until then}. {} if that is not on the half it
## flies to (the net takes it, or the back glass before the ground: it is out), or if it has come down already. A new
## Dictionary each time: what asks in each frame asks landing_into.
func landing(b: Ball) -> Dictionary:
	var out := {}
	return out if landing_into(b, out) else {}


## landing, into `out` (its x, y and t), which the one who asks keeps: nothing new is made. False if the ball does not
## come down on the half it flies to (out as it was).
func landing_into(b: Ball, out: Dictionary) -> bool:
	if not b.live or b.netted or b.last == 0 or b.bounces > 0:
		return false
	var dt := DT * next_slow()
	var t := _falls_to(b, 0.0)
	var before := b.x + b.vx * (ceilf(t / dt - EPS) - 1.0) * dt   # in the step before it comes down
	if signf(before - NX) == float(b.last) or before < CX0 + 6.0 or before > CX1 - 6.0:
		return false
	if _netted(b):
		return false
	t += 0.5 * dt   # it comes down with a step of the match: half a step later on average
	out["x"] = clampf(b.x + b.vx * t, CX0 + 6.0, CX1 - 6.0)
	out["y"] = _across(b, t / dt).x
	out["t"] = t
	return true


## The step in which a ball in the air comes to p's racket if they stand at (x, y), and how high it is then, as _try_hits
## takes it: {t: the match's seconds until then, z}; {} if it comes down first. A new Dictionary each time: what asks in
## each frame asks meets_into.
func meets(b: Ball, p: Player, x: float, y: float) -> Dictionary:
	var out := {}
	return out if meets_into(b, p, x, y, out) else {}


## meets, into `out` (its t and z), which the one who asks keeps: nothing new is made. False if the ball comes down first.
func meets_into(b: Ball, p: Player, x: float, y: float, out: Dictionary) -> bool:
	if _netted(b) or not _meets(b, p, x, y, reach_of(p), out):
		return false
	if p.coffee > 0.0 and float(out.t) >= p.coffee - EPS:   # the coffee is gone by then
		return _meets(b, p, x, y, reach_of(p) - 10.0, out)
	return true


func _meets(b: Ball, p: Player, x: float, y: float, reach: float, out: Dictionary) -> bool:
	var dt := DT * next_slow()
	var rx := x + p.face() * RACKET_AT
	var down := ceilf(_falls_to(b, 0.0) / dt - EPS)   # the step that brings it down
	var mine := ceilf(p.hit_cd / dt - EPS)   # the first step p may hit in, on p's half
	if (b.x < NX) != (p.side < 0):
		if absf(b.vx) < 0.001 or (NX - b.x) / b.vx < 0.0:
			return false
		var s := (NX - b.x) / (b.vx * dt)
		mine = maxf(mine, floorf(s + EPS) + 1.0 if p.side < 0 else ceilf(s - EPS))
	var low := ceilf(_falls_to(b, TOO_HIGH) / dt - EPS)   # the first step under TOO_HIGH as it falls
	# along the side glass, which turns it back: from step `from` on it goes on from y0 at the speed vy
	var from := 0.0
	var y0 := b.y
	var vy := b.vy
	for part in 4:
		var wall := CY0 + 6.0 if vy < 0.0 else CY1 - 6.0
		var at_wall := from + floorf((wall - y0) / (vy * dt)) + 1.0 if absf(vy) > 0.001 else INF
		# the steps of this part in which the racket reaches it: |off + v k| <= reach, k steps after `from`
		var off := Vector2(b.x + b.vx * from * dt - rx, (y0 - y) * 1.1)
		var v := Vector2(b.vx, vy * 1.1) * dt
		var a := v.length_squared()
		var h := off.dot(v)
		var d := h * h - a * (off.length_squared() - reach * reach)
		if a > 0.0 and d >= 0.0:
			var k := maxf(from + maxf(0.0, ceilf((-h - sqrt(d)) / a - EPS)), mine)
			if _height(b, k * dt) > TOO_HIGH:
				k = maxf(k, low)
			if k <= minf(from + floorf((-h + sqrt(d)) / a + EPS), at_wall - 1.0) and k < down:
				out["t"] = k * dt
				out["z"] = _height(b, k * dt)
				return true
		if at_wall >= down:
			break
		y0 = wall
		vy = -vy * 0.8
		from = at_wall
	return false


## Whether the net takes a ball in the air: it is still before it, and too low in the step that takes it over.
func _netted(b: Ball) -> bool:
	if b.netted:
		return true
	if absf(b.vx) < 0.001 or (NX - b.x) / b.vx <= 0.0:
		return false
	return _height(b, ceilf((NX - b.x) / (b.vx * DT * next_slow()) - EPS) * DT * next_slow()) < NET_H


## Where a ball in the air is across the court `k` steps of the match from now (a part of a step too), and how fast it goes
## across then: the side glass turns it back a little slower, as _phys does.
func _across(b: Ball, k: float) -> Vector2:
	var y := b.y
	var vy := b.vy
	var dt := DT * next_slow()
	for i in 4:
		if absf(vy) < 0.001:
			break
		var wall := CY0 + 6.0 if vy < 0.0 else CY1 - 6.0
		var at := floorf((wall - y) / (vy * dt)) + 1.0   # the step that would take it past the glass: _phys stops it there
		if at > k:
			break
		y = wall
		vy = -vy * 0.8
		k -= at
	return Vector2(y + vy * dt * k, vy)


## How high a ball in the air is `t` seconds of the match from now (_phys adds the fall to the speed before it moves).
func _height(b: Ball, t: float) -> float:
	return b.z + b.vz * t - 0.5 * G * t * (t + DT * next_slow())


## When it comes down to the height z.
func _falls_to(b: Ball, z: float) -> float:
	var up := b.vz - 0.5 * G * DT * next_slow()
	return (up + sqrt(maxf(0.0, up * up + 2.0 * G * (b.z - z)))) / G


## When it is over the net; 0 if it has passed it.
func _over_net(b: Ball) -> float:
	return maxf(0.0, (NX - b.x) / b.vx) if absf(b.vx) > 0.001 else 0.0


# --- points and the end ----------------------------------------------------------------------------------------------

func _point_to(side: int, why: String) -> void:
	if state != "play":
		return
	var w := player_of(side)
	var l := player_of(-side)
	w.score += 1
	w.score_pop = 1.0
	w.mood = "happy"
	w.mood_t = 1.6
	l.mood = "sad"
	l.mood_t = 1.6
	_set_state("point")
	cheer = maxf(cheer, 1.3)
	(stats.points as Array).append({"w": side, "why": why, "rally": ball.hits, "f": frame})
	stats.max_rally = maxi(int(stats.max_rally), ball.hits)
	events.append({"f": frame, "type": why, "score": [players[0].score, players[1].score]})
	var names := {"W": w.name, "L": l.name}
	if why == "net":
		_line("net")
	elif why == "out":
		_line("out")
	elif why == "back":
		_line("back")
	elif ball.kind == "smash" and ball.last == side:
		_line("smash")
	elif not w.said and not String(w.agent.get("line", "")).is_empty():
		w.said = true
		_say(_sentence("%s: \"%s\"" % [_name(w.name), _name(String(w.agent.get("line", "")))]))
	elif rand() < 0.45:
		_line("lose", names)
	else:
		_line("win", names)
	_bubble(_sentence("+1 " + _name(w.name)), w.x, w.y, 118.0, {"bg": "#dcefd6", "col": "#2f6b3a", "size": 0.8, "life": 1.1})
	if tells_why and why == "dbl":
		_bubble("2 bounces", l.x, l.y, 118.0, {"bg": "#fffaf2", "col": "#7a634d", "size": 0.8, "life": 1.5})
	var ended := golden or w.score >= WIN_SCORE or (clock <= 0.0 and players[0].score != players[1].score)
	if ended:
		var a := players[0].score
		var b := players[1].score
		pending_end = side if a == b else (-1 if a > b else 1)
		slow_end = 1.3
	elif clock <= 0.0:
		golden = true
		_line("golden")
	server = -side
	_sfx("point")


func _end_match(side: int) -> void:
	_set_state("end")
	winner = side
	loser = -side
	var w := player_of(side)
	var l := player_of(-side)
	w.mood = "happy"
	l.mood = "sad"
	w.mood_t = 0.0
	l.mood_t = 0.0
	_fx("c", w.x, w.y, 67.0, 70, 520.0)
	wave_x = -120.0
	cheer = 4.0
	_bubble("YESSS!", w.x, w.y, 120.0, {"size": 1.2, "life": 1.5})
	var wo := String(w.agent.get("owner", w.name))
	var lo := String(l.agent.get("owner", l.name))
	_say(_w("%s wins! %s owes %s 1 PR review. Clock starts now: 2 hours.", [_name(w.name), _name(lo), _name(wo)]) if bet > 0 else
		_w("%s wins! Well played, %s.", [_name(w.name), _name(lo)]))
	events.append({"f": frame, "type": "end", "score": [players[0].score, players[1].score]})
	_sfx("win")


func _end_step(dt: float) -> void:
	if ball.live:
		_phys(ball, dt, false)
	var w := player_of(winner)
	var l := player_of(loser)
	for p in players:
		if state_t < 0.5:
			_move_to(p, NX - 170.0 if p.side < 0 else NX + 170.0, MIDY - 36.0, dt, 0.8)
		else:
			_drive(p, 0.0, 0.0, dt)
	w.jump = absf(sin(7.0 * state_t)) * (18.0 if state_t < 4.0 else 8.0)
	var f0 := l.faint
	l.faint = clampf((state_t - 0.4) / 0.45, 0.0, 1.0)
	if f0 < 1.0 and state_t >= 0.85 and state_t - dt < 0.85:
		_bubble("*faints*", l.x + 40.0 * l.side, l.y, 40.0, {"bg": "#fffaf2", "col": "#7a634d", "size": 0.8, "life": 1.6})
		shake = 6.0
		_fx("d", l.x, l.y, 10)
	if mode == "demo" and state_t > 11.0:
		new_match(mode, players[0].agent, players[1].agent, players[0].gear, players[1].gear)


## The score as the result says it: winner first, an en dash.
func score_text() -> String:
	if winner == 0:
		return "%d–%d" % [players[0].score, players[1].score]
	return "%d–%d" % [player_of(winner).score, player_of(loser).score]


# --- the coffee mug --------------------------------------------------------------------------------------------------

func _mug_step(dt: float) -> void:
	if mug.is_empty():
		mug_next -= dt
		if mug_next <= 0.0:
			var left := rand() < 0.5
			mug = {"x": R(CX0 + 70.0, NX - 90.0) if left else R(NX + 90.0, CX1 - 70.0), "y": R(CY0 + 50.0, CY1 - 40.0), "dir": R(0.0, 6.28), "t": 0.0}
			_line("mug")
			_bubble("?!", float(mug.x), float(mug.y), 40.0, {"size": 0.8, "bg": "#fffaf2", "col": "#c9643a"})
		return
	mug.t = float(mug.t) + dt
	mug.dir = float(mug.dir) + R(-1.0, 1.0) * dt * 3.0
	var nx := float(mug.x) + cos(float(mug.dir)) * 42.0 * dt
	var ny := float(mug.y) + sin(float(mug.dir)) * 42.0 * dt
	var lo := CX0 + 30.0 if float(mug.x) < NX else NX + 40.0
	var hi := NX - 40.0 if float(mug.x) < NX else CX1 - 30.0
	if nx < lo or nx > hi:
		mug.dir = PI - float(mug.dir)
		nx = clampf(nx, lo, hi)
	if ny < CY0 + 30.0 or ny > CY1 - 20.0:
		mug.dir = -float(mug.dir)
		ny = clampf(ny, CY0 + 30.0, CY1 - 20.0)
	mug.x = nx
	mug.y = ny
	for p in players:
		if Vector2(p.x - nx, p.y - ny).length() < 30.0:
			p.coffee = 6.0
			stats.coffee = int(stats.coffee) + 1
			_bubble("CAFFEINE!!", p.x, p.y, 110.0, {"bg": "#c89464", "col": "#ffffff", "size": 1.05, "life": 1.3})
			_line("mug_got", {"W": p.name})
			_sfx("coffee")
			_fx("m", p.x, p.y, 12)
			mug = {}
			mug_next = R(12.0, 17.0)
			return
	if float(mug.t) > 8.5:
		_bubble("bye!", nx, ny, 30.0, {"size": 0.7, "bg": "#fffaf2", "col": "#7a634d"})
		_line("mug_gone")
		mug = {}
		mug_next = R(11.0, 15.0)


# --- effects ---------------------------------------------------------------------------------------------------------

## Effects since the last call (the view and the HUD play them; a live host also sends them).
func drain_fx() -> Array:
	var out := fx
	fx = []
	return out


func _fx(code: String, a0: Variant = null, a1: Variant = null, a2: Variant = null, a3: Variant = null, a4: Variant = null, a5: Variant = null) -> void:
	var e := [code]
	for a: Variant in [a0, a1, a2, a3, a4, a5]:
		if a == null:
			break
		e.append(a)
	fx.append(e)


## A comic burst over the court at (x, y), h court units up. opts: size, life, bg, col.
func _bubble(text: String, x: float, y: float, h: float, opts: Dictionary = {}) -> void:
	fx.append(["b", text, x, y, h, opts])


func _say(text: String) -> void:
	fx.append(["s", text])


## The match's words for a text: the world's (text_of: the office's or a club's), or the text with its values in a sim
## on its own; a sentence, its names isolated (_name, _sentence).
func _w(text: String, args: Array) -> String:
	if text_of.is_valid():
		return String(text_of.call(text, args))
	return text if args.is_empty() else _sentence(text % args)


## A name in a line: isolated (name_in), so that a right-to-left name does not turn the words and the score around it;
## as it is in a sim on its own (tests/test_padel_stats runs one without the app's autoloads, where WorldWords
## cannot load: the sim does not name it).
func _name(n: String) -> String:
	return String(name_in.call(n)) if name_in.is_valid() else n


## A line with names in it, as the app shows it (sentence_of: its isolates balanced and a direction mark in front
## where it needs one); as it is in a sim on its own.
func _sentence(text: String) -> String:
	return String(sentence_of.call(text)) if sentence_of.is_valid() else text


func _sfx(name: String) -> void:
	fx.append(["x", name])


func _line(kind: String, names: Dictionary = {}) -> void:
	var list: Array = lines.get(kind, [])
	if list.is_empty():
		return
	var s := String(pick(list))
	if text_of.is_valid():
		s = String(text_of.call(s, []))
	for k: String in names:   # a player's or a racket's name, isolated: the line keeps its own direction
		s = s.replace("{" + k + "}", _name(String(names[k])))
	_say(_sentence(s))


static func _hex(c: Variant) -> String:
	return "#" + (c as Color).to_html(false) if typeof(c) == TYPE_COLOR else String(c)
