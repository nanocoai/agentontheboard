extends Node
## Checks the padel game's rules (PadelSim, PadelGear) against the reference game: the seeded random numbers, the
## rackets, the ball's rules (net, double bounce, out, glass), the clock and the golden point, the coffee mug, and
## whole matches between computer players that always end with a fair score.
## After an import:
##   Godot --headless --path client res://tests/test_padel.tscn

var checks := 0
var failed := 0

const A := {"id": "alice", "name": "Mint", "owner": "Alice", "colour": "#5ff5d2", "line": "Ship it."}
const B := {"id": "bob", "name": "Coral", "owner": "Bob", "colour": "#ff8a3d", "line": "One more test."}
const RACKETS := [
	{"id": "rk_basic", "name": "Basic One", "price": 30, "rarity": "common", "play": {"power": 4, "control": 6, "edge": 4}},
	{"id": "rk_soft", "name": "Soft Touch", "price": 55, "rarity": "common", "play": {"power": 5, "control": 7, "edge": 6}},
	{"id": "rk_ctl", "name": "Control Nine", "price": 95, "rarity": "rare", "play": {"power": 6, "control": 9, "edge": 9}},
	{"id": "rk_carbon", "name": "Carbon Bolt", "price": 140, "rarity": "rare", "play": {"power": 9, "control": 6, "edge": 11}},
	{"id": "rk_tour", "name": "Tour Pro", "price": 190, "rarity": "epic", "play": {"power": 8, "control": 8, "edge": 14}},
	{"id": "rk_gold", "name": "Golden Ace", "price": 260, "rarity": "legendary", "play": {"power": 10, "control": 8, "edge": 18}, "colors": {"face": "#101114", "rim": "#ff3b30"}},
	{"id": "cap", "name": "Cap", "price": 25},
]


func _ready() -> void:
	_random()
	_gear()
	_ball_rules()
	_clock_and_golden()
	_mug_and_intro()
	_matches()
	print("test_padel: %d checks, %d failed" % [checks, failed])
	get_tree().quit(1 if failed > 0 else 0)


func _random() -> void:
	var s := PadelSim.new(42)
	var close := true
	for want: float in [0.601103752, 0.448290559, 0.852465793, 0.669734041, 0.174813899]:
		close = close and absf(s.rand() - want) < 1e-8
	_ok(close, "the reference game's random numbers for seed 42")
	s.reseed(7)
	_ok(absf(s.rand() - 0.011704753) < 1e-8, "and for seed 7")


func _gear() -> void:
	var rk := PadelGear.catalog(RACKETS)
	_eq(rk.size(), 6, "rackets are the shop items with play stats")
	_eq(String(rk[0].id), "rk_gold", "best edge first")
	var club := PadelGear.build([], rk)
	_eq([club.tier, club.fx, club.reach, club.smash, club.spd], ["CLUB", "no edge: buy a racket in the office shop", 0.0, 1.0, 0.0], "nothing owned: the club racket")
	var table := {
		"rk_basic": ["BASIC", "normal play"],
		"rk_soft": ["BASIC", "sweet spot +2.5 px"],
		"rk_ctl": ["PRO", "sweet spot +7.5 px"],
		"rk_carbon": ["CARBON", "smash +9% · speed +3%"],
		"rk_tour": ["PRO CARBON", "sweet spot +5 px · smash +6% · speed +2%"],
		"rk_gold": ["LEGENDARY", "POWER SHOT 1×/point · sweet spot +5 px · smash +12% · speed +4%"],
	}
	for id: String in table:
		var g := PadelGear.build([id], rk)
		_eq([g.tier, g.fx], table[id], "%s plays as the reference table says" % id)
	var g2 := PadelGear.build(["rk_soft", "rk_tour", "cap"], rk)
	_eq(g2.id, "rk_tour", "the owned racket with the best edge")
	_eq(snappedf(float(g2.ctl_err), 0.0001), 0.012, "control 8: fewer errors")
	var lo := PadelGear.loaners(rk)
	_eq([lo[0].id, lo[1].id], ["rk_gold", "rk_ctl"], "loaners: the best edge on the left, the best control on the right")
	var loan := PadelGear.build([], rk, lo[0])
	_eq([loan.id, loan.loan, loan.power], ["rk_gold", true, true], "a loaner is marked")
	_eq(PadelGear.build(["rk_basic"], rk, lo[0]).id, "rk_basic", "an owned racket beats a loaner")
	_eq(PadelGear.loaners([]), [], "no rackets in the shop: no loaners")
	_eq(PadelGear.stats_line(RACKETS[5]), "⚡ Power 10/10 · 🎯 Control 8/10 · 🏆 +18% to win each point", "the shop's stat line")
	var gold := PadelGear.build(["rk_gold"], rk)
	_eq(gold.rim, Color("ff3b30"), "the racket's own colours")


## A match in play with the ball placed by hand: the rules of a point.
func _rally(seed_in := 3) -> PadelSim:
	var s := PadelSim.new(seed_in)
	s.new_match("2p", A, B, PadelGear.build([], []), PadelGear.build([], []))
	s.state = "play"
	s.state_t = 0.0
	s.ball.live = true
	return s


func _ball_rules() -> void:
	# a ball from the left that does not clear the net: the right player's point
	var s := _rally()
	s.ball.x = 400.0; s.ball.y = 322.0; s.ball.z = 10.0; s.ball.vx = 300.0; s.ball.vy = 0.0; s.ball.vz = 0.0; s.ball.last = -1
	_run_until_point(s)
	_eq([s.players[0].score, s.players[1].score, s.events.back().type], [0, 1, "net"], "into the net: the other side's point")
	# two bounces on the right side: the hitter's point
	s = _rally()
	s.ball.x = 700.0; s.ball.y = 300.0; s.ball.z = 30.0; s.ball.vx = 40.0; s.ball.vy = 0.0; s.ball.vz = 0.0; s.ball.last = -1
	s.players[1].x = 504.0   # far from the ball: no hit
	s.players[1].y = 190.0
	_run_until_point(s)
	_eq([s.players[0].score, s.players[1].score, s.events.back().type], [1, 0, "dbl"], "two bounces: the hitter's point")
	# into the back glass with no bounce: out, the receiver's point
	s = _rally()
	s.ball.x = 800.0; s.ball.y = 322.0; s.ball.z = 60.0; s.ball.vx = 600.0; s.ball.vy = 0.0; s.ball.vz = 100.0; s.ball.last = -1
	s.players[1].y = 190.0
	_run_until_point(s)
	_eq([s.players[0].score, s.players[1].score, s.events.back().type], [0, 1, "out"], "the glass before a bounce: out")
	# a bounce, then the glass: a legal rebound (the rally goes on)
	s = _rally()
	s.ball.x = 780.0; s.ball.y = 400.0; s.ball.z = 5.0; s.ball.vx = 400.0; s.ball.vy = 0.0; s.ball.vz = -50.0; s.ball.last = -1
	s.players[1].x = 504.0
	s.players[1].y = 190.0
	var glass := false
	for i in 30:
		s.step()
		if s.ball.glass == 1:
			glass = true
			break
	_ok(glass and s.state == "play", "a bounce, then the glass: the rally goes on")
	_eq(int(s.stats.glass), 1, "the glass rebound is counted")
	# a drive from the left lands in the right half
	s = _rally(11)
	s.players[0].x = 300.0; s.players[0].y = 322.0
	s.ball.x = 314.0; s.ball.y = 322.0; s.ball.z = 30.0; s.ball.last = 1; s.ball.vz = 0.0
	s._hit(s.players[0], "drive")
	var landed := -1.0
	for i in 200:
		var z0 := s.ball.z
		s._phys(s.ball, PadelSim.DT, false)
		if z0 > 0.0 and s.ball.z <= 0.0:
			landed = s.ball.x
			break
	_ok(landed > PadelSim.NX and landed < PadelSim.CX1, "a drive from the left lands in the right half (%.0f)" % landed)


func _run_until_point(s: PadelSim) -> void:
	for i in 600:
		s.step()
		if s.state != "play":
			return


func _clock_and_golden() -> void:
	var s := _rally()
	s.clock = 0.0
	s.players[0].score = 3
	s.players[1].score = 4
	s._point_to(-1, "dbl")
	_ok(s.golden and s.pending_end == 0, "time is up and the point ties the score: the next point is golden")
	s.state = "play"
	s._point_to(-1, "dbl")
	_eq(s.pending_end, -1, "the golden point ends it")
	for i in 200:
		s.step()
	_eq([s.state, s.winner, s.loser, s.score_text()], ["end", -1, 1, "5–4"], "the golden point's winner wins")
	s = _rally()
	s.clock = 0.0
	s.players[0].score = 5
	s.players[1].score = 2
	s._point_to(1, "dbl")
	_eq(s.pending_end, -1, "time is up: the next point ends the match, the leader wins")
	_ok(s.slow_end > 0.0, "the end comes in slow motion")
	s = _rally()
	s.players[1].score = 6
	s._start_rally()
	_ok(s.match_point, "6 points: match point")
	s.state = "play"
	s.slow_end = 0.0
	s.step()
	_eq(s.slow, 0.7, "match point plays a little slower")
	s = _rally()
	s.players[0].score = 6
	s._point_to(-1, "dbl")
	_eq(s.pending_end, -1, "7 points win")


func _mug_and_intro() -> void:
	var s := PadelSim.new(5)
	s.new_match("cpu", A, B, PadelGear.build([], []), PadelGear.build([], []))
	_eq(s.state, "intro", "a match opens with the intro")
	s.skip_intro()
	_eq(s.state_t, 3.0, "a key in the intro jumps to the countdown")
	s.advance(130)
	_eq(s.state, "serve", "then the serve")
	s = _rally()
	s.mug_next = 0.01
	s.ball.live = false
	s.step()
	_ok(not s.mug.is_empty(), "a coffee mug appears")
	s.mug.x = s.players[0].x + 5.0
	s.mug.y = s.players[0].y
	s.players[0].in_dx = 0.0
	s.step()
	_ok(s.mug.is_empty() and s.players[0].coffee > 5.9, "running into it gives 6 s of coffee")
	_eq(int(s.stats.coffee), 1, "counted")


## Whole matches between computer players: they end, the score is fair, the rally lengths look like padel.
func _matches() -> void:
	var rk := PadelGear.catalog(RACKETS)
	var ends := 0
	var rallies := 0
	var longest := 0
	var glass := 0
	var smashes := 0
	var steps_max := 0
	var why := {}
	for seed_in in 20:
		var s := PadelSim.new(1000 + seed_in)
		var gear_a := PadelGear.build(["rk_gold"], rk) if seed_in % 2 == 0 else PadelGear.build([], rk)
		s.new_match("demo", A, B, gear_a, PadelGear.build([], rk))
		var n := 0
		while s.state != "end" and n < 60 * 240:
			s.step()
			n += 1
		steps_max = maxi(steps_max, n)
		if s.state != "end":
			_ok(false, "seed %d: the match did not end (%s, %d–%d, clock %.1f)" % [seed_in, s.state, s.players[0].score, s.players[1].score, s.clock])
			continue
		ends += 1
		var w := s.player_of(s.winner)
		var l := s.player_of(s.loser)
		var pts: Array = s.stats.points
		var total := s.players[0].score + s.players[1].score
		if pts.size() != total or w.score <= l.score and not s.golden or w.score < l.score:
			_ok(false, "seed %d: the points add up and the winner leads (%d–%d, %d points)" % [seed_in, w.score, l.score, pts.size()])
		for p: Dictionary in pts:
			rallies += int(p.rally)
			why[p.why] = int(why.get(p.why, 0)) + 1
		longest = maxi(longest, int(s.stats.max_rally))
		glass += int(s.stats.glass)
		smashes += int(s.stats.smash)
	_eq(ends, 20, "20 matches between computer players all end")
	_ok(steps_max < 60 * 200, "each within 200 s (the longest took %.0f s)" % (steps_max / 60.0))
	_ok(longest >= 6, "rallies get long (the longest had %d hits)" % longest)
	_ok(glass > 10, "the glass is played (%d rebounds)" % glass)
	_ok(smashes > 5, "smashes happen (%d)" % smashes)
	_ok(why.has("dbl") and why.has("net") and why.has("out"), "points end in every way: %s" % str(why))
	# the same seed plays the same match
	var a := PadelSim.new(77)
	var b := PadelSim.new(77)
	for s: PadelSim in [a, b]:
		s.new_match("demo", A, B, PadelGear.build([], rk), PadelGear.build([], rk))
		s.advance(60 * 40)
	_eq([a.players[0].score, a.players[1].score, a.frame, a.ball.x], [b.players[0].score, b.players[1].score, b.frame, b.ball.x], "the same seed: the same match")


func _ok(cond: bool, what: String) -> void:
	checks += 1
	if not cond:
		failed += 1
		push_error("FAIL: " + what)
		print("FAIL: " + what)


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) and not (typeof(got) in [TYPE_INT, TYPE_FLOAT] and typeof(want) in [TYPE_INT, TYPE_FLOAT]) or got != want:
		failed += 1
		var msg := "FAIL: %s: got %s, want %s" % [what, str(got), str(want)]
		push_error(msg)
		print(msg)
