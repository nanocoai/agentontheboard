extends Node
## Checks the soccer match in the soccer club (docs/soccer-match.md, "In the club"; contract 6 in spec/docs/packs.md).
## On the club's demo feed: the HUD's match card holds the Watch button, at its foot on a computer and a phone, and the
## button opens the match there, live or again; with no match to come, the card stays for the button with the last
## match and its score. The watch plays it on the stadium's own pitch: the match view under the club's `pitch` node,
## the plan the size of the layout's match area, the ball and the players where the timeline's points are on that
## pitch, the players at the club's people's size, the camera on the play. The club's people who play leave the crowd
## (and wait still, hidden) and the others stay where they are; the scoreboard follows the match; everything goes back
## when the watch closes. The players wear the shop's match kit (MatchKit): their side's shirt with their
## number, the keepers in colours of their own, each person's own soccer gear (keeper's gloves in goal only), the rest
## off, the bots in the shirt only. A match asked for while a sport world still loads opens once its crowd is in. The
## stand-in match in a sport world takes its teams, its bots and the people who are here. The server's sample feed
## (spec/v0/examples/feed.soccer.sample.json) reads as the app needs it, its line-ups numbered as the match kit says.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_soccer_club.tscn      (TEST_VERBOSE=1 prints every check)

const PackIndex := preload("res://app/office/pack_index.gd")
const SOCCER_DEMO := "res://demo/soccer.json"
const SAMPLE := "../spec/v0/examples/feed.soccer.sample.json"
## The shop's things the club's players wear in the test (the default pack's items).
const GEAR := ["shirt-stripes", "shirt-hoops", "boots-gold", "boots-classic", "keeper-gloves", "wristbands", "headband",
	"cap", "flag-cape"]

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_sample()
	_check(Feed.load_file(SOCCER_DEMO) == OK, "the soccer demo feed loads")
	_life_off()
	_stand_in()
	await _waiting_open()
	await _club()
	print("test_soccer_club: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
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


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


# --- the server's sample feed ---------------------------------------------------------------------------------------

## What the server's engine sends (a match on, a Play now match played, the next weekly one) reads as the app needs.
func _sample() -> void:
	var path := ProjectSettings.globalize_path("res://").path_join(SAMPLE).simplify_path()
	_check(Feed.load_file(path) == OK, "the server's soccer sample loads")
	var w := WorldFeed.world()
	var live := WorldFeed.live_match()
	var last := WorldFeed.last_match()
	_check(SoccerWatch.find_match().get("id") == live.get("id") and String(live.get("state", "")) == "live",
		"the match to watch: the live one first")
	_check(SoccerWatch.find_match(String(last.get("id", ""))).get("state") == "done", "and the played one by its id")
	var sides := WorldFeed.sides_of(WorldFeed.next_match())
	_check(sides.size() == 2 and sides[0]["name"] == "Reds" and sides[1]["name"] == "Blues"
			and (sides[0]["players"] as Array).size() == 5,
		"the next match's sides, with their players (got %s)" % [sides.map(func(s: Dictionary) -> String: return s["name"])])
	_check(WorldFeed.bots().size() == (w.get("bots", []) as Array).size() and WorldFeed.bots().size() > 0, "the world's bots")
	var people := {}
	for p: Dictionary in Feed.snapshot.get("people", []):
		people[String(p["id"])] = p
	for m: Dictionary in [live, last]:
		var tl := SoccerTimeline.from_dict(m, people)
		var names := []
		for side in tl.teams:
			for p in side.players:
				names.append(p.name)
		var raw: Array = m.get("timeline", [])
		_check(tl.moments.size() == raw.size(), "%s: every moment reads (%d of %d)" % [tl.id, tl.moments.size(), raw.size()])
		_check(tl.teams[0].name == String(m["home"]["name"]) and tl.teams[1].colour == Color(String(m["away"]["colour"])),
			"%s: the sides' names and colours" % tl.id)
		_check(names.size() == 10 and not names.has("") and names.has("Doodle"),
			"%s: everyone has a name, the bots too (%s)" % [tl.id, names])
		_check(Array(tl.final_score) == Array(raw[-1]["score"]).map(func(x: Variant) -> int: return int(x)),
			"%s: the score is the timeline's (%s)" % [tl.id, tl.final_score])
		var plan := SoccerPlan.new()
		plan.build(tl, {})
		_check(plan.players.size() == 10 and plan.t1 > float(m.get("duration", 0.0)), "%s: the plan plays it" % tl.id)
	var done := SoccerTimeline.from_dict(last, people)
	_check(done.best == String(last["best"]) and Array(done.final_score) == [int(last["score"][0]), int(last["score"][1])],
		"the played match: the server's score and player of the match (%s, %s)" % [done.final_score, done.best])
	# the shirt numbers from the feed's line-up, in its order: eva and ana both wear the hooped shirt (7), eva comes
	# first; the keeper (a bot) has 1; everyone else the smallest free number from 2
	var shop := {"catalog": _gear_catalog(), "inventory": {"eva": {"worn": {"shirt": "shirt-hoops"}},
		"ana": {"worn": {"shirt": "shirt-hoops"}}}}
	var nt := SoccerTimeline.from_dict(live, people, shop)
	var got := {}
	for p in nt.teams[0].players:
		got[p.id] = p.number
	var want := {}
	var next := 2
	for pd: Dictionary in live["home"]["players"]:
		var id := String(pd["id"])
		want[id] = 7 if id == "eva" else (1 if String(pd.get("role", "")) == "gk" else -1)
	for pd: Dictionary in live["home"]["players"]:
		var id := String(pd["id"])
		if int(want[id]) < 0:
			want[id] = next
			next += 1
	_check(got == want, "the numbers: the feed's line-up in its order, as the match kit gives them (%s)" % got)


# --- the stand-in in a sport world ----------------------------------------------------------------------------------

func _stand_in() -> void:
	var m := SoccerWatch.stand_in_match({"size": 5, "seed": 5})
	var ids := []
	for side: String in ["home", "away"]:
		for p: Dictionary in m[side]["players"]:
			ids.append(String(p["id"]))
	_check(m["home"]["name"] == "Reds" and m["away"]["name"] == "Blues" and m["home"]["colour"] == "#d64541",
		"the stand-in plays as the world's own two teams (%s, %s)" % [m["home"]["name"], m["away"]["name"]])
	_check(ids.size() == 10 and ids.has("bot:nugget") and ids.has("bot:gizmo"), "with the world's bots (%s)" % [ids])
	_check(not ids.has("gus") and not ids.has("hana"), "and only the people who are here: the away and offline ones watch")


# --- a match asked for while a sport world still loads ----------------------------------------------------------------

class LoadingWorld extends Node3D:
	signal crowd_ready
	var in_now := false

	func is_crowd_ready() -> bool:
		return in_now


func _waiting_open() -> void:
	var w := LoadingWorld.new()
	add_child(w)
	_check(SoccerWatch.open_over(self, w, null, {"size": 3}) == null and get_node_or_null("SoccerLayer") == null,
		"a sport world still loading: the watch waits")
	w.in_now = true
	w.crowd_ready.emit()
	_check(get_node_or_null("SoccerLayer/Soccer") is SoccerWatch, "and opens once the world's crowd is in")
	var watch := get_node_or_null("SoccerLayer/Soccer") as SoccerWatch
	if watch != null:
		await _until(func() -> bool: return watch.plan != null, 30.0)
		watch.close()
	await _frames(3)
	w.queue_free()
	_check(get_node_or_null("SoccerLayer") == null and not get_viewport().disable_3d, "it closes as before")


# --- the club -------------------------------------------------------------------------------------------------------

func _club() -> void:
	var world := WorldTheme.instantiate(Feed.office()) as SoccerWorld
	if not _check_ok(world != null, "the soccer club's scene"):
		return
	add_child(world)
	if not _check_ok(await _until(func() -> bool: return world.is_crowd_ready(), 90.0), "the club loads with its people"):
		return
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	add_child(hud)
	SoccerWatch.hook(self, world, hud)
	await _frames(1)
	var b := hud.find_child("WatchMatch", true, false) as SoccerWatchButton
	var box := hud.match_card.get_child(0)
	_check(b != null and box.is_ancestor_of(b) and box.get_child(box.get_child_count() - 1).is_ancestor_of(b),
		"the Watch button is in the match card, at its foot")
	if b == null:
		return
	var demo_last := String(WorldFeed.last_match().get("id", ""))
	_check(b.visible and b.text.contains("last match") and b.match_id == demo_last and not demo_last.is_empty(),
		"the demo's last match (the match engine's, with its timeline): the button watches it again (%s)" % demo_last)
	# a played match with its timeline: the button watches it again
	var m := SoccerWatch.stand_in_match({"size": 5, "seed": 3})
	m["id"] = "wm_club_again"
	m["kind"] = "weekly"
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	(snap["matches"]["world"]["played"] as Array).push_front(m)
	snap["shop"] = _gear_shop(snap.get("shop", {}), m)
	Feed.apply_snapshot(snap)
	await _frames(1)
	_check(b.visible and b.text.contains("last match") and hud.match_card.visible and hud._match_head.text == "NEXT MATCH",
		"a played match to watch: the card shows the next match, its button the last one (%s)" % b.text)
	Layout.force(true)
	await _frames(1)
	_check(b.visible and hud._match_compact.visible and not (hud._team_rows[0]["name"] as Label).is_visible_in_tree(),
		"on a phone: the card's short line and the button")
	Layout.force(false)
	await _frames(1)
	_check(b.visible and not hud._match_compact.visible, "on a computer: the teams and the button")
	var gus := world.characters["gus"] as Node3D
	var gus_at := gus.global_position
	var gus_place := world.crowd.place_of("gus")
	b.pressed.emit()
	if not _check_ok(await _until(_watch_built, 30.0), "the button opens the match"):
		return
	var watch := get_node("SoccerLayer/Soccer") as SoccerWatch
	_check(watch.tl.id == "wm_club_again" and not watch.live and watch.club == world and not hud.visible,
		"the match asked for, in the club, over the hidden HUD")
	_on_the_pitch(world, watch)
	_kits(watch)
	# the club's people who play leave the crowd; the others stay where they are
	var players := []
	for side in watch.tl.teams:
		for p in side.players:
			players.append(p.id)
	var held_ok := true
	for id: String in players:
		if world.characters.has(id):
			held_ok = held_ok and world.crowd.place_of(id) == "held" and not (world.characters[id] as Node3D).visible
	var in_club := players.filter(func(id: String) -> bool: return world.characters.has(id))
	_check(held_ok and watch._held.size() == in_club.size(),
		"the club's people who play are taken from the crowd (%d)" % watch._held.size())
	var still := 0
	for id: String in in_club:
		var hc := world.characters[id] as OfficeCharacter
		if not hc.can_process() and (hc.anim_tree == null or not hc.anim_tree.can_process()):
			still += 1
	_check(still == in_club.size() and still > 0, "and wait still there: no process, no animation (%d)" % still)
	await _frames(2)
	_check(world.crowd.place_of("gus") == gus_place and gus.visible and gus.global_position.distance_to(gus_at) < 0.05,
		"the others stay where they are (gus, %s)" % gus_place)
	var stay := world.characters.keys().filter(func(id: Variant) -> bool: return not players.has(String(id)))
	_check(stay.size() == 2 and stay.all(func(id: Variant) -> bool:
			return (world.characters[id] as Node3D).visible and world.crowd.place_of(String(id)) != "held"),
		"the crowd stays in the club: the two who do not play (%s)" % [stay])
	# the scoreboard follows the match, never its result before its end
	watch.seek(watch.plan.t0)
	await _frames(1)
	var score := world._board["score"] as Label3D
	var teams := world._board["teams"] as Label3D
	var clock := world._board["clock"] as Label3D
	_check(teams.text.contains("REDS") and score.text == "0  –  0",
		"the scoreboard: this match, 0-0 at the start (%s)" % score.text)
	var first := watch.tl.goals()
	if not first.is_empty():
		watch.seek(first[0].t + 0.5)
		await _frames(1)
		var sc := watch.tl.score_at(first[0].t)
		_check(score.text == "%d  –  %d" % [sc[0], sc[1]], "and its score after the first goal (%s)" % score.text)
		_check(clock.text.ends_with("'") and absi(clock.text.to_int() - watch.tl.minute_at(watch.t)) <= 1,
			"with the watch's minute (%s, %d on its clock)" % [clock.text, watch.tl.minute_at(watch.t)])
	watch.close()
	await _frames(3)
	_check(get_node_or_null("SoccerLayer") == null and hud.visible and not get_viewport().disable_3d, "the watch closes")
	var back := true
	for id: String in players:
		if world.characters.has(id):
			var bc := world.characters[id] as Node3D
			back = back and world.crowd.place_of(id) != "held" and bc.visible and bc.can_process()
	_check(back, "its players go back to the crowd, moving again")
	var fb := WorldFeed.scoreboard()
	_check(score.text == "%d  –  %d" % [int(fb["score"][0]), int(fb["score"][1])] and score.modulate == Color("ffd166") and clock.text.is_empty(),
		"the scoreboard is the feed's again: the last result, no minute (%s %s)" % [score.text, clock.text])
	_check(world.pitch.get_node_or_null("SoccerMatch") == null, "the match view leaves the pitch")
	# a live match: the card and the stadium's board say so, and the button watches it live
	var lv := SoccerWatch.stand_in_match({"size": 5, "seed": 7, "live": true, "at": 30.0})
	lv["id"] = "wm_club_live"
	lv["kind"] = "now"
	snap = Feed.snapshot.duplicate(true)
	lv = _person_in_goal(lv, snap["shop"]["inventory"])
	snap["matches"]["world"]["live"] = lv
	Feed.apply_snapshot(snap)
	await _frames(1)
	_check(b.visible and b.live and b.text.contains("live") and hud._match_head.text == "LIVE NOW",
		"a live match: LIVE NOW on the card, and the button watches it live (%s)" % b.text)
	await _live_score(world, hud, lv)
	b.pressed.emit()
	if _check_ok(await _until(_watch_built, 30.0), "the button opens it"):
		watch = get_node("SoccerLayer/Soccer") as SoccerWatch
		var due := Feed.now() - Feed.parse_time(String(lv["at"]))
		_check(watch.tl.id == "wm_club_live" and watch.live and watch.club == world and absf(watch.t - due) < 3.0,
			"live, in the club, at the moment that is due (%.1f of %.1f)" % [watch.t, due])
		_check(world._board["score"].modulate == Color("ff5c6c"), "the scoreboard's score is red while it is live")
		_kits(watch)
		watch.close()
		await _frames(3)
	await _last_match(hud, b)
	hud.queue_free()
	world.queue_free()
	await _frames(4)


## A live match nobody watches: the stadium's board and the card have its score and its minute, and both change when a
## goal's moment comes, with no news from the feed. Before, the board stayed at 0 - 0 until somebody opened the watch.
## Each of the two reads the clock for itself (LiveScore): when one looks just before the moment and the other just
## after, the first has the goal one short wait later (LiveScore.wait_for's 0.05 s), so the card is given half a second.
func _live_score(world: SoccerWorld, hud: WorldHud, m: Dictionary) -> void:
	var tl := SoccerTimeline.from_dict(m)
	var goals := tl.goals()
	if not _check_ok(not goals.is_empty(), "the live match has a goal"):
		return
	var g := goals[0]
	var before := tl.score_at(g.t - 0.01)
	var after := tl.score_at(g.t)
	var score := world._board["score"] as Label3D
	var clock := world._board["clock"] as Label3D
	Feed._server_unix += (g.t - 1.0) - (Feed.now() - Feed.parse_time(String(m["at"])))
	Feed.changed.emit(PackedStringArray(["matches"]))
	_check(score.text == "%d  –  %d" % [before[0], before[1]] and score.modulate == Color("ff5c6c") and clock.text.ends_with("'"),
		"the board before the goal: the score so far, in red, and the minute (%s %s)" % [score.text, clock.text])
	_check(hud._match_when.text == "%d – %d · %s" % [before[0], before[1], clock.text], "the card says the same (%s)" % hud._match_when.text)
	var came := await _until(func() -> bool: return score.text == "%d  –  %d" % [after[0], after[1]], 5.0)
	var at := Feed.now() - Feed.parse_time(String(m["at"]))
	_check(came and at >= g.t and clock.text == "%d'" % g.minute, "the goal's moment: the board has it, with its minute, not before its time (%s %s, %.2f of %.2f)"
		% [score.text, clock.text, at, g.t])
	var card := "%d – %d · %d'" % [after[0], after[1], g.minute]
	var has_it := await _until(func() -> bool: return hud._match_when.text == card, 0.5)
	_check(has_it, "and so has the card, within half a second (%s)" % hud._match_when.text)


## A world with no match to come (one that plays only on Play now): the card stays for the button, with the last match,
## its score and its teams, on a computer and a phone; with nothing to watch either, no card and no button.
func _last_match(hud: WorldHud, b: SoccerWatchButton) -> void:
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var w: Dictionary = snap["matches"]["world"]
	w.erase("next")
	w.erase("live")
	Feed.apply_snapshot(snap)
	await _frames(2)
	var last := WorldFeed.last_match()
	var sc: Array = last.get("score", [])
	var home := (hud._team_rows[0]["name"] as Label).text
	var away := (hud._team_rows[1]["name"] as Label).text
	_check(String(last.get("id", "")) == "wm_club_again" and sc.size() == 2, "the feed: no match to come, the last one played")
	_check(b.visible and not b.live and b.match_id == "wm_club_again" and hud.match_card.visible,
		"no match to come: the card stays, with its button watching the last match (%s)" % b.text)
	_check(hud._match_head.text == "LAST MATCH" and hud._match_when.text == "%d – %d" % [int(sc[0]), int(sc[1])]
		and home == String(last["home"]["name"]) and away == String(last["away"]["name"]),
		"it says LAST MATCH, with its score and teams (%s %s: %s v %s)" % [hud._match_head.text, hud._match_when.text, home, away])
	Layout.force(true)
	await _frames(1)
	_check(b.is_visible_in_tree() and hud._match_compact.is_visible_in_tree()
		and hud._match_compact.text == "⚽ Last match · %s %d – %d %s" % [WorldWords.name_in(home), int(sc[0]), int(sc[1]), WorldWords.name_in(away)],
		"on a phone: its short line and the button (%s)" % hud._match_compact.text)
	Layout.force(false)
	await _frames(1)
	# only played matches without their timelines left: nothing to watch, so no card and no button
	snap = Feed.snapshot.duplicate(true)
	(snap["matches"]["world"]["played"] as Array).pop_front()
	for pm: Dictionary in snap["matches"]["world"]["played"]:
		pm.erase("timeline")
	Feed.apply_snapshot(snap)
	await _frames(2)
	_check(not b.visible and not hud.match_card.visible, "with nothing to watch either: no card and no button")


## The match on the stadium's pitch, in the right place and size, and the camera on it.
func _on_the_pitch(world: SoccerWorld, watch: SoccerWatch) -> void:
	var area := world.area
	var size: Vector2 = area["size"]
	var plan := watch.plan
	_check(watch.view.get_parent() == world.pitch and watch.arena == null and watch.pitch_node == null,
		"the match view is on the stadium's own pitch node, with no ground of its own")
	_check(is_equal_approx(plan.L * 2.0, size.x) and is_equal_approx(plan.W * 2.0, size.y),
		"the plan is the match area's size (%.0f x %.0f m)" % [plan.L * 2.0, plan.W * 2.0])
	var goal: Vector3 = area["goal"]
	_check(is_equal_approx(plan.goal_w * 2.0, goal.x) and is_equal_approx(plan.goal_h, goal.y)
			and is_equal_approx(plan.net_d, goal.z),
		"its goals are the stadium's (%.1f x %.1f m)" % [plan.goal_w * 2.0, plan.goal_h])
	_check((area["goal_b"] as Vector3).is_equal_approx(Vector3(plan.L, 0, 0)), "goal B's line is at the plan's +length/2")
	# the ball where each moment's point is on the stadium's pitch (contract 6's sums)
	var worst := 0.0
	var n := 0
	for mo in watch.tl.moments:
		if mo.kind in ["pass", "dribble", "shot"] and n < 40:
			n += 1
			var want := world.to_world(world.pitch_point(mo.at.x, mo.at.y))
			var got := world.pitch.global_transform * plan.ball(mo.t)
			worst = maxf(worst, Vector2(got.x - want.x, got.z - want.z).length())
	_check(n > 10 and worst < 0.05, "the ball starts each moment on its point of the stadium's pitch (worst %.3f m, %d)" % [worst, n])
	# the players where the plan has them, on the pitch, at the club's size
	watch.seek(watch.tl.moments[0].t + 12.0)
	watch._frame(0.0, true)
	var off := 0.0
	for r in watch.view.rigs:
		var p := plan.pos(r.i, watch.shown)
		var want := world.to_world(Vector3(p.x, 0, p.y))
		off = maxf(off, Vector2(r.root.global_position.x - want.x, r.root.global_position.z - want.z).length())
	_check(off < 0.05, "each player stands on their point of the stadium's pitch (worst %.3f m)" % off)
	var crowd_scale := (world.characters["gus"] as Node3D).global_transform.basis.get_scale().x
	var rig_scale := watch.view.rigs[0].tilt.global_transform.basis.get_scale().x
	_check(absf(rig_scale - crowd_scale) < 0.01, "the players are the club's people's size (%.2f, the crowd %.2f)" % [rig_scale, crowd_scale])
	# the camera on the ball, in every shot but a scorer's celebration up close (the ball is in the net then); the main
	# one high over the near touchline
	var seen := 0
	var looks := 0
	var wide := Vector3.ZERO
	var at := watch.tl.moments[0].t
	while at < watch.tl.moments[-1].t:
		watch.seek(at)
		watch._frame(0.0, true)
		var cel := plan.celebration_at(watch.shown)
		if not (watch.director.shot == "close" and not cel.is_empty() and int(cel.p) == watch.director.subject):
			var ball := world.pitch.global_transform * plan.ball(watch.shown)
			seen += 1 if watch.cam.is_position_in_frustum(ball) else 0
			looks += 1
		if watch.director.shot == "wide" and wide == Vector3.ZERO:
			wide = world.to_pitch(watch.cam.global_position)
		at += 7.0
	_check(looks > 20 and seen == looks, "the camera has the ball in the picture (%d of %d times)" % [seen, looks])
	_check(wide.y > 3.0 and wide.z > plan.W, "the main camera: high over the near touchline (%s)" % wide)
	# on a phone the main camera is 15 % closer (SoccerCamera.PHONE_NEAR: from the same place, a narrower lens), and the
	# ball stays in the picture: the phone's frames against a copy of its camera without it (SoccerCaptions._copy)
	var near := []
	var phone_seen := 0
	var phone_looks := 0
	Layout.force(true)
	at = watch.tl.moments[0].t
	while at < watch.tl.moments[-1].t:
		watch.seek(at)
		watch._frame(0.0, true)
		if watch.director.shot == "wide":
			var pc := SoccerCaptions._copy(watch.director)
			pc.near = 1.0
			var f: Dictionary = pc.frame(watch.shown, 0.0, float(watch.vp.size.x) / maxf(1.0, float(watch.vp.size.y)))
			var at_pc := (watch.view.get_parent() as Node3D).global_transform * (f.transform as Transform3D)
			near.append(snappedf(tan(deg_to_rad(watch.cam.fov) * 0.5) / tan(deg_to_rad(float(f.fov)) * 0.5), 0.001))
			near.append(snappedf(watch.cam.global_position.distance_to(at_pc.origin), 0.001))
			var ball := world.pitch.global_transform * plan.ball(watch.shown)
			phone_seen += 1 if watch.cam.is_position_in_frustum(ball) else 0
			phone_looks += 1
		at += 7.0
	Layout.force(false)
	var same := near.size() > 0
	for i in range(0, near.size(), 2):
		same = same and absf(float(near[i]) - SoccerCamera.PHONE_NEAR) < 0.002 and float(near[i + 1]) < 0.001
	_check(phone_looks > 10 and same and phone_seen == phone_looks,
		"on a phone the main camera is 15 %% closer, the ball in the picture (%d of %d times; lens and place: %s)"
		% [phone_seen, phone_looks, near.slice(0, 6)])
	_check(watch.cam.get_viewport() == watch.vp and watch.vp.world_3d == world.get_world_3d(), "in the club's own 3D world")


## The players in the shop's match kit (MatchKit; spec/docs/packs.md "Worn in a match"): their side's shirt with the
## number the timeline has for them (their own shirt's when nobody before them has it), the keepers in two colours of
## their own; each person's own soccer gear (boots, a headband; keeper's gloves in goal only, and in goal only those:
## a keeper in wristbands gets plain gloves), the rest off (a cap, a flag); a bot in the shirt only.
func _kits(watch: SoccerWatch) -> void:
	var tl := watch.tl
	var shirts := true
	var gear := true
	var bots := true
	var own_number := true
	var bad := []
	var people := 0
	var in_goal := 0
	for r in watch.view.rigs:
		var pp := watch.plan.players[r.i]
		var tp := tl.player(pp.id)
		var look := _shirt_look(r.c)
		var want := tl.teams[pp.team].keeper_colour if pp.keeper else tl.teams[pp.team].colour
		var ok := not look.is_empty() and Color(String(look["colours"][0])).is_equal_approx(want) and int(look["number"]) == pp.number
		shirts = shirts and ok
		var worn := tl.worn_of(pp.id)
		var hands := Wear.worn_ref(r.c, "hands")
		var off := Wear.worn_ref(r.c, "back").is_empty()
		if tp.bot:
			bots = bots and off and Wear.worn_ref(r.c, "feet").is_empty() and Wear.worn_ref(r.c, "hat").is_empty()
			bots = bots and (hands.begins_with("match:gloves") if pp.keeper else hands.is_empty())
			continue
		people += 1
		in_goal += 1 if pp.keeper else 0
		var want_hands := ""
		if pp.keeper:
			want_hands = "default:keeper-gloves" if worn.get("hands") == "keeper-gloves" else "match:gloves"
		elif worn.get("hands") == "wristbands":
			want_hands = "default:wristbands"
		var g := Wear.worn_ref(r.c, "feet") == "default:" + String(worn.get("feet", "")) and off
		g = g and Wear.worn_ref(r.c, "hat") == ("default:headband" if worn.get("hat") == "headband" else "")
		g = g and (hands.begins_with(want_hands) if pp.keeper and want_hands == "match:gloves" else hands == want_hands)
		if not g:
			bad.append("%s (%s, %s)" % [pp.id, worn, hands])
		gear = gear and g
		if worn.get("shirt") == "shirt-stripes":
			# the first in the side's line-up in the striped shirt keeps its 10
			var first := ""
			for q: Dictionary in tl.teams[pp.team].lineup:
				if tl.worn_of(String(q["id"])).get("shirt") == "shirt-stripes":
					first = String(q["id"])
					break
			own_number = own_number and (pp.number == 10) == (pp.id == first)
	_check(shirts, "every player in their side's shirt with their number, the keepers in their own colours")
	_check(gear and people >= 4, "each person's own soccer gear on the pitch, keeper's gloves in goal only, the rest off (%d people, %d in goal) %s"
		% [people, in_goal, bad])
	_check(bots, "the bots in the shirt only (a bot in goal: plain gloves)")
	_check(own_number, "a person keeps their own shirt's number when nobody before them in the line-up has it")
	_check(not tl.teams[0].keeper_colour.is_equal_approx(tl.teams[1].keeper_colour), "the two keepers in two colours")


## The match with a person in goal who wears keeper's gloves: they swap places with the home side's keeper (their role
## and kickoff spot in the line-up, and their parts in every moment).
func _person_in_goal(m: Dictionary, inv: Dictionary) -> Dictionary:
	var home: Array = m["home"]["players"]
	var gk: Dictionary = home.filter(func(p: Dictionary) -> bool: return p.get("role") == "gk")[0]
	var picks := home.filter(func(p: Dictionary) -> bool:
		return (inv.get(String(p["id"]), {}) as Dictionary).get("worn", {}).get("hands") == "keeper-gloves")
	if picks.is_empty() or picks[0] == gk:
		return m
	var who: Dictionary = picks[0]
	for k: String in ["role", "spot"]:
		var v: Variant = gk.get(k)
		gk[k] = who.get(k)
		who[k] = v
	var a := String(gk["id"])
	var b := String(who["id"])
	var txt := JSON.stringify(m["timeline"]).replace('"%s"' % a, '"#swap#"').replace('"%s"' % b, '"%s"' % a)
	m["timeline"] = JSON.parse_string(txt.replace('"#swap#"', '"%s"' % b))
	return m


## The match shirt a character wears (MatchKit's look: pattern, colours, number), {} without one.
static func _shirt_look(c: OfficeCharacter) -> Dictionary:
	var ref := Wear.worn_ref(c, "shirt") if c != null else ""
	if not ref.begins_with("match:"):
		return {}
	var look: Variant = JSON.parse_string(ref.trim_prefix("match:"))
	return look if look is Dictionary else {}


## The test's shop items, as the catalogue sends them.
func _gear_catalog() -> Array:
	var out := []
	for id: String in GEAR:
		var it := PackIndex.item("default", id)
		out.append({"id": id, "item": "default:" + id, "slot": String(it.get("slot", "")), "themes": it.get("themes", [])})
	return out


## The feed's shop with what the match's people wear: every other one in the striped shirt (10), golden boots, a
## headband, keeper's gloves and a flag; the others in classic boots, wristbands and a cap.
func _gear_shop(shop: Dictionary, m: Dictionary) -> Dictionary:
	var out := shop.duplicate(true)
	var cat: Array = out.get("catalog", [])
	cat.append_array(_gear_catalog())
	out["catalog"] = cat
	var inv: Dictionary = out.get("inventory", {})
	var k := 0
	for side: String in ["home", "away"]:
		for pd: Dictionary in m[side]["players"]:
			var id := String(pd["id"])
			if id.begins_with("bot:"):
				continue
			inv[id] = {"owned": [], "worn": {"shirt": "shirt-stripes", "feet": "boots-gold", "hat": "headband",
				"hands": "keeper-gloves", "back": "flag-cape"} if k % 2 == 0 else {"feet": "boots-classic",
				"hands": "wristbands", "hat": "cap"}}
			k += 1
	out["inventory"] = inv
	return out


## The club's life off (the feed's idle_trips false): everyone where presence puts them, as these checks expect
## (test_soccer_life has the life, with a match and the watch).
static func _life_off() -> void:
	var s: Dictionary = Feed.snapshot.duplicate(true)
	var f: Dictionary = s["office"].get("features", {})
	f["idle_trips"] = false
	s["office"]["features"] = f
	Feed.apply_snapshot(s)


## The watch is open and its match built.
func _watch_built() -> bool:
	var w := get_node_or_null("SoccerLayer/Soccer") as SoccerWatch
	return w != null and w.plan != null


func _check_ok(ok: bool, what: String) -> bool:
	_check(ok, what)
	return ok
