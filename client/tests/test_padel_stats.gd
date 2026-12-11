extends SceneTree
## Checks the stats' limits in the padel game (PadelStats; spec/docs/matches.md, "In the games"): a stat of 50 or a
## missing or broken one changes nothing; no stat, however big or small, moves its part of the game by more than
## PadelStats.MAX; better stats help, never hurt; and in a match (PadelSim) the run speed, the smash and the
## computer's errors change only within those limits, so the best and the lowest stats stay close.
## After an import:
##   Godot --headless --path client --script res://tests/test_padel_stats.gd

var checks := 0
var failed := 0


func _initialize() -> void:
	var k := PadelStats.MAX
	_eq(PadelStats.effects(null), PadelStats.NEUTRAL, "no stats: nothing changes")
	_eq(PadelStats.effects({}), PadelStats.NEUTRAL, "empty stats: nothing changes")
	_eq(PadelStats.effects({"speed": 50, "power": 50, "form": 50, "stamina": 50}), PadelStats.NEUTRAL, "50 changes nothing")
	_eq(PadelStats.effects({"speed": "99", "power": [1], "form": null, "stamina": NAN}), PadelStats.NEUTRAL,
		"stats that are not numbers change nothing")
	var best := PadelStats.effects({"speed": 99, "power": 99, "form": 99, "stamina": 99})
	var low := PadelStats.effects({"speed": 1, "power": 1, "form": 1, "stamina": 1})
	_near(float(best["speed"]), 1.0 + k, "speed 99: +MAX")
	_near(float(low["speed"]), 1.0 - k, "speed 1: -MAX")
	_near(float(best["errors"]), 1.0 - k, "form 99: MAX fewer errors")
	_near(float(low["errors"]), 1.0 + k, "form 1: MAX more errors")
	# every value, even out of range, stays within the limit
	var inside := true
	var rising := true
	var last := -INF
	for v: float in [-INF, -1e9, -100.0, 0.0, 1.0, 15.0, 32.0, 49.0, 50.0, 51.0, 68.0, 90.0, 99.0, 100.0, 1e9, INF]:
		var fx := PadelStats.effects({"speed": v, "power": v, "form": v, "stamina": v})
		for key in ["speed", "power", "errors"]:
			if absf(float(fx[key]) - 1.0) > k + 1e-9:
				inside = false
		for hits in [0, 5, 14, 40, 1000]:
			var tr := PadelStats.tired(fx, hits)
			var run := float(fx["speed"]) * tr   # the speed stat and tiredness together
			if tr < 1.0 - k - 1e-9 or tr > 1.0 or run < 1.0 - k - 1e-9 or run > 1.0 + k + 1e-9:
				inside = false
		if float(fx["speed"]) < last:
			rising = false
		last = float(fx["speed"])
	_ok(inside, "no stat moves the game by more than MAX, whatever its value")
	_ok(rising, "a better stat never makes the player slower")
	_eq(PadelStats.tired(best, 100), 1.0, "high stamina: never tired")
	var tires := PadelStats.effects({"speed": 50, "stamina": 1})
	_near(PadelStats.tired(tires, 100), 1.0 - k, "the lowest stamina: MAX slower late in a long rally")
	_near(float(low["speed"]) * PadelStats.tired(low, 100), 1.0 - k,
		"speed 1 and stamina 1 together: MAX slower late in a long rally, not twice MAX")
	_near(float(low["speed"]) * PadelStats.tired(low, 0), 1.0 - k, "and MAX slower at its start")
	_eq(PadelStats.tired(low, 0), 1.0, "nobody is tired at the start of a rally")
	_sim()
	print("test_padel_stats: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


## In a match: the stats reach the players, and the best and the lowest stay within the limits.
func _sim() -> void:
	var sim := PadelSim.new(5)
	var a := {"id": "a", "name": "A", "stats": {"speed": 99, "power": 99, "form": 99, "stamina": 99}}
	var b := {"id": "b", "name": "B", "stats": {"speed": 1, "power": 1, "form": 1, "stamina": 1}}
	sim.new_match("demo", a, b, {}, {})
	var pa: PadelSim.Player = sim.players[0]
	var pb: PadelSim.Player = sim.players[1]
	_near(pa.speed, PadelSim.RUN_SPEED * (1.0 + PadelStats.MAX), "the fastest stats run MAX faster")
	_near(pb.speed, PadelSim.RUN_SPEED * (1.0 - PadelStats.MAX), "the slowest stats run MAX slower")
	_ok(pa.speed / pb.speed <= (1.0 + PadelStats.MAX) / (1.0 - PadelStats.MAX) + 1e-6, "the best and the lowest stay close")
	_near(pb.speed * PadelStats.tired(pb.fx, 100), PadelSim.RUN_SPEED * (1.0 - PadelStats.MAX),
		"the slowest stats late in a long rally: still only MAX slower")
	sim.new_match("demo", {"id": "c", "name": "C"}, {"id": "d", "name": "D", "stats": "junk"}, {"spd": 0.1}, {})
	_near(sim.players[0].speed, PadelSim.RUN_SPEED * 1.1, "no stats: the racket's speed alone")
	_near(sim.players[1].speed, PadelSim.RUN_SPEED, "broken stats: the plain speed")
	# a computer match with stats plays to its end
	sim.new_match("demo", a, b, {}, {})
	var frames := 0
	while sim.state != "end" and frames < 60 * 60 * 8:
		sim.step()
		frames += 1
	_ok(sim.state == "end", "a match with stats plays to its end (%d frames)" % frames)


func _near(got: float, want: float, what: String) -> void:
	checks += 1
	if absf(got - want) > 1e-6:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, got, want])


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, got, want])


func _ok(cond: bool, what: String) -> void:
	_eq(cond, true, what)
