extends Node
## The picture after a soccer match's final whistle (SoccerPlan.meeting, SoccerCamera's "joy", SoccerHud.beside_the_card):
##
## - The plan: the winners run together in front of the main stand, both sides after a draw; they are there in time, none
##   of them in another, nobody runs faster than a person can, and the others leave the middle to them. After a draw two of
##   the two sides greet each other at a time, face to face.
## - The player of the match (the server's): among the winners, in the middle of the front row; when the server's word comes
##   after the whistle, as in a live match, the others make room for them from then on (SoccerPlan.honour), and nothing
##   before changes; not once they all stand there. Their name has a gold star from the whistle on, and always shows; the
##   card names them, and says "you!" to the viewer, also with right-to-left names.
## - The picture, on computers, phones and a tablet, for small and big teams, from the moment the full-time card is up and for
##   as long as somebody reads it: all of them in the part that the card leaves free, over it on an upright screen and at its
##   left on a wide one, and nobody else in between.
## - The card: whole on the screen, clear of the controls and the score, its buttons in it.
## - After the plan's end the clock stands and the people go on; a pause holds them; a seek back and forth finds the same.
## After an import:
##   Godot --headless --path client res://tests/test_soccer_joy.tscn [-- --verbose]

const DT := 1.0 / 10.0
# [its size in points, its safe area's insets in points (left, top, right, bottom), a phone]
const SCREENS := {"a computer": [Vector2i(1440, 900), Vector4.ZERO, false],
	"a small computer": [Vector2i(1280, 720), Vector4.ZERO, false],
	"an upright tablet": [Vector2i(820, 1180), Vector4(0, 24, 0, 20), false],
	"an upright phone": [Vector2i(412, 915), Vector4.ZERO, true],
	"a notched upright phone": [Vector2i(390, 844), Vector4(0, 47, 0, 34), true],
	"a small upright phone": [Vector2i(360, 640), Vector4.ZERO, true],
	"a small phone held sideways": [Vector2i(640, 360), Vector4.ZERO, true],
	"a notched phone held sideways": [Vector2i(844, 390), Vector4(47, 0, 47, 21), true]}

# The stand-in's matches of so many a side (SoccerStandIn's seeds): four that somebody wins, two draws.
const MATCHES := {4: [1, 2, 3, 4, 10, 13], 5: [1, 2, 3, 6, 17, 19], 7: [1, 2, 3, 4, 17, 23], 11: [1, 2, 3, 4, 6, 9]}

var checks := 0
var failed := 0
var verbose := false


func _ready() -> void:
	verbose = OS.get_cmdline_user_args().has("--verbose")
	_ok(Feed.load_file("res://demo/soccer.json") == OK, "the soccer demo loads")
	var draws := 0
	for size: int in MATCHES:
		for seed_value: int in MATCHES[size]:
			draws += int(_plan(size, seed_value))
	_ok(draws == 8, "eight of these matches are draws (%d)" % draws)
	var starred := 0
	for size: int in MATCHES:
		for seed_value: int in MATCHES[size]:
			starred += int(_best(size, seed_value))
	_ok(starred >= 8, "in eight of these matches at least the player of the match is one of the winners (%d)" % starred)
	await get_tree().process_frame
	await _star_and_card()
	await get_tree().process_frame
	_losing_best()
	await get_tree().process_frame
	for screen: String in SCREENS:
		for game: Array in [[5, 2], [5, 17], [7, 1], [11, 4], [11, 6]]:
			_picture(screen, game[0], game[1])
			await get_tree().process_frame
	_on_and_on()
	await get_tree().process_frame
	Layout.insets = Vector4.ZERO
	Layout.force(false)
	print("test_soccer_joy: %d checks, %d failed" % [checks, failed])
	AppQuit.quit(get_tree(), 1 if failed > 0 else 0)


func _ok(good: bool, what: String) -> void:
	checks += 1
	if not good:
		failed += 1
		printerr("FAIL: " + what)
	elif verbose:
		print("ok: " + what)


func _eq(a: Variant, b: Variant, what: String) -> void:
	_ok(a == b, "%s (got %s, want %s)" % [what, a, b])


func _timeline(size: int, seed_value: int) -> SoccerTimeline:
	return SoccerTimeline.from_dict(SoccerWatch.stand_in_match({"size": size, "seed": seed_value}))


## Who comes together after the final whistle of a stand-in match, and how; true when it was a draw.
func _plan(size: int, seed_value: int) -> bool:
	var what := "%d a side, match %d" % [size, seed_value]
	var plan := SoccerPlan.new()
	plan.build(_timeline(size, seed_value))
	var score := plan.tl.score_at(plan.end_at)
	var draw := score[0] == score[1]
	_eq(plan.winner, -1 if draw else int(score[1] > score[0]), what + ": who has won")
	var want := range(plan.players.size()).filter(func(i: int) -> bool: return draw or plan.players[i].team == plan.winner)
	var who := Array(plan.meeting)
	who.sort()
	_eq(who, want, "%s (%d-%d): who comes together" % [what, score[0], score[1]])
	var there := plan.end_at + 6.0
	var late := 0.0
	var near := INF
	for i in plan.meeting:
		late = maxf(late, plan.pos(i, there).distance_to(plan.pos(i, plan.t1)))
		for k in plan.meeting:
			if k != i:
				near = minf(near, plan.pos(i, plan.t1).distance_to(plan.pos(k, plan.t1)))
	_ok(late < 0.5 and near > 0.75, "%s: six seconds after the whistle they are there (%.2f m to go), none in another (%.2f m)" % [what, late, near])
	var fastest := 0.0
	var inside := 0
	for i in plan.players.size():
		var at := plan.end_at
		while at < plan.end_at + 8.0:
			fastest = maxf(fastest, plan.vel(i, at).length())
			at += 0.1
		if not plan.meeting.has(i):
			var p := plan.pos(i, plan.end_at + 8.0)
			inside += int(absf(p.x) < SoccerPlan.ASIDE - 0.3 and p.y > plan.meet_front() - SoccerPlan.ROW * 4.0)
	_ok(fastest < 9.0 and inside == 0, "%s: at a run a person can do (%.1f m/s), the others out of the middle (%d in it)" % [what, fastest, inside])
	if draw:
		var five := plan.acts.filter(func(a: SoccerPlan.Act) -> bool: return a.kind == "five")
		var alone := 0
		for a: SoccerPlan.Act in five:
			alone += int(not five.any(func(b: SoccerPlan.Act) -> bool: return _greet(plan, a, b)))
		_ok(five.size() >= plan.players.size() and alone == 0, "%s: a draw: two and two of the two sides greet each other, face to face (%d of %d alone)" % [what, alone, five.size()])
	return draw


## The player of the match among who comes together: true when they are one of the winners.
func _best(size: int, seed_value: int) -> bool:
	var what := "%d a side, match %d" % [size, seed_value]
	var d := SoccerWatch.stand_in_match({"size": size, "seed": seed_value})
	var known := SoccerPlan.new()
	known.build(SoccerTimeline.from_dict(d))
	var best := known.index_of(known.tl.best)
	var won := best >= 0 and known.winner == known.players[best].team
	_eq(known.star, best if won else -1, what + ": the player of the match is the star of who comes together only when they won")
	var later := d.duplicate(true)
	later.erase("best")
	var plain := SoccerPlan.new()
	plain.build(SoccerTimeline.from_dict(later))
	_eq(plain.star, -1, what + ": no star before the server's word")
	if not won:
		return false
	# in the middle of the front row
	var xs := known.meeting.map(func(i: int) -> float: return (known._spots[i] as Vector2).x)
	xs.sort()
	var mine: Vector2 = known._spots[best]
	var front := known.meet_front()
	_ok(is_equal_approx(mine.x, xs[xs.size() / 2]) and absf(mine.y - front) < 0.1,
		"%s: the player of the match stands in the middle of the front row (%s, %s)" % [what, mine, xs])
	# heard a few seconds after the whistle: the others make room from then on, nothing before changes
	var heard := plain.end_at + 2.7
	var late := SoccerPlan.new()
	late.build(SoccerTimeline.from_dict(later))
	late.honour(known.tl.best, heard)
	var before := 0.0
	var at := late.end_at - 3.0
	while at <= heard:
		for i in late.players.size():
			before = maxf(before, late.pos(i, at).distance_to(plain.pos(i, at)))
		at += 0.1
	var places := 0.0
	var there := 0.0
	var step := 0.0
	var fastest := 0.0
	for i in late.meeting:
		places = maxf(places, (late._spots[i] as Vector2).distance_to(known._spots[i]))
		there = maxf(there, late.pos(i, late.end_at + 8.0).distance_to(late._spots[i]))
		at = heard - 1.0
		while at < late.end_at + 9.0:
			step = maxf(step, late.pos(i, at + 0.05).distance_to(late.pos(i, at)))
			fastest = maxf(fastest, late.vel(i, at).length())
			at += 0.05
	_ok(late.star == best and before < 0.001 and places < 0.001,
		"%s: heard 2.7 s after the whistle: the same places as with the word at once (%.3f m), nothing before it changes (%.4f m)" % [what, places, before])
	_ok(there < 0.4 and step < 0.45 and fastest < 9.0,
		"%s: and they are there 8 s after the whistle (%.2f m to go), with no jump (%.2f m in 0.05 s), at a run a person can do (%.1f m/s)" % [what, there, step, fastest])
	var stays := SoccerPlan.new()
	stays.build(SoccerTimeline.from_dict(later))
	stays.honour(known.tl.best, stays.end_at + SoccerPlan.HONOUR_BY + 0.5)
	var moved := 0.0
	for i in stays.meeting:
		moved = maxf(moved, stays.pos(i, stays.t1).distance_to(plain.pos(i, plain.t1)))
	_ok(stays.star == -1 and moved < 0.001, "%s: heard once they all stand: nobody moves (%.3f m)" % [what, moved])
	return true


## The star over the player of the match's name in the watch, and their line on the full-time card.
func _star_and_card() -> void:
	var was: Variant = Feed.snapshot.get("viewer")
	var w := _watch("an upright phone", 5, 2)
	var best := w.plan.index_of(w.tl.best)
	_ok(best >= 0 and w.plan.star == best, "the match for the star has a player of the match among the winners")
	w.seek(w.plan.end_at - 1.0)
	w._process(DT)
	_eq(w.tags.starred(), -1, "before the whistle nobody has the star (it would tell how it ends)")
	w.seek(w.plan.end_at + 7.0)
	for k in 10:
		w._process(DT)
	_eq(w.tags.starred(), best, "after the whistle the player of the match has it")
	var pills := w.tags.pills().filter(func(p: Dictionary) -> bool: return int(p.i) == best)
	var fs := w.tags.text_size()
	_ok(pills.size() == 1 and bool(pills[0].star) and float(pills[0].alpha) == 1.0 \
		and (pills[0].rect as Rect2).size.x > w.tags.pill_rect(Vector2.ZERO, String(pills[0].text), fs).size.x + fs,
		"their name shows, with room for the star after it (%s)" % [pills])
	var others := w.tags.pills().filter(func(p: Dictionary) -> bool: return int(p.i) != best and bool(p.star))
	_ok(others.is_empty(), "nobody else has a star (%d)" % others.size())
	w.seek(w.plan.end_at + 7.0)
	for k in 10:
		w._process(DT)
	_eq(w.card(), "end", "the full-time card is up")
	var name := w.tl.player(w.tl.best).name
	Feed.snapshot["viewer"] = {"person": "nobody_here"}
	_eq(w.hud._best(), WorldWords.sentence("★ Player of the match: " + WorldWords.name_in(name)), "the card names the player of the match")
	Feed.snapshot["viewer"] = {"person": w.tl.best}
	_eq(w.hud._best(), WorldWords.sentence("★ Player of the match: you!"), "and says \"you!\" to them")
	w.tl.player(w.tl.best).name = "דנה כהן"
	_eq(w.hud._best(), WorldWords.sentence("★ Player of the match: you!"), "also when their name is a right-to-left one")
	Feed.snapshot["viewer"] = {"person": "nobody_here"}
	_ok(w.hud._best().contains(WorldWords.name_in("דנה כהן")), "whose name the card isolates for another viewer (%s)" % w.hud._best().c_escape())
	w.tl.player(w.tl.best).name = name
	Feed.snapshot["viewer"] = was
	w.queue_free()


## A player of the match on the losing side does not come together: their name and its star stay where they stand, when
## that is in the picture, while the others who do not come together have no names there. Seen in the first seconds after
## the camera begins to go to the winners (0.9 s after the whistle), while it still sees much of the pitch: on computers,
## for on an upright phone it soon sees only the winners. Only who stands well in the picture is asked for, in three
## matches, so that a small change of the camera's way does not leave nobody to look at.
func _losing_best() -> void:
	var seen := 0
	var starred := 0
	var named := 0
	for c: Array in [["a small computer", 5, 2], ["a computer", 7, 1], ["a small computer", 7, 1]]:
		var w := _watch(c[0], c[1], c[2])
		var keep := w.tl.best
		for after: float in [0.9, 1.3, 1.8]:
			w.seek(w.plan.end_at + after)
			for k in 3:
				w._process(DT)
			_eq(w.director.shot, "joy", "%.1f s after the whistle the camera goes to the winners (%s)" % [after, c])
			var inner := Rect2(Vector2.ZERO, Vector2(w.vp.size)).grow(-40.0)   # with room for the name over them
			for i in w.plan.players.size():
				if w.plan.meeting.has(i):
					continue
				var id := w.plan.players[i].id
				w.tl.best = ""
				w.tags._step(0.0)
				named += int(w.tags._tags.has(id))
				if not inner.encloses(_body(w, i)):
					continue
				seen += 1
				w.tl.best = id
				w.tags._step(0.0)
				starred += int(w.tags._tags.has(id) and bool(w.tags._tags[id].star))
		w.tl.best = keep
		w.queue_free()
	_ok(seen > 0 and starred == seen and named == 0,
		"on the losing side only the player of the match has a name in the picture, with its star (%d of the %d times one stands well in the picture; %d others named)"
		% [starred, seen, named])


## Whether these two are one greeting: at the same time, one of each side, beside each other, each towards the other.
func _greet(plan: SoccerPlan, a: SoccerPlan.Act, b: SoccerPlan.Act) -> bool:
	var way := plan.pos(b.p, a.t) - plan.pos(a.p, a.t)
	return a.t == b.t and plan.players[a.p].team != plan.players[b.p].team and way.length() < 1.3 \
		and a.dir.dot(way.normalized()) > 0.9 and b.dir.dot(-way.normalized()) > 0.9


func _watch(screen: String, size: int, seed_value: int) -> SoccerWatch:
	var s: Array = SCREENS[screen]
	var pts: Vector2i = s[0]
	Layout.insets = s[1]
	Layout.force(s[2], pts.x > pts.y)
	var w := SoccerWatch.new()
	add_child(w)
	w.vp.size = pts
	for c: Control in [w.hud, w.captions, w.tags]:
		c.set_anchors_preset(Control.PRESET_TOP_LEFT)
		c.size = Vector2(pts)
	w.open({"match": SoccerWatch.stand_in_match({"size": size, "seed": seed_value}), "defer": false})
	return w


## The watch's picture from just before the final whistle until long after the card is up.
func _picture(screen: String, size: int, seed_value: int) -> void:
	var w := _watch(screen, size, seed_value)
	var what := "%s, %d a side, match %d" % [screen, size, seed_value]
	var px := Vector2(SCREENS[screen][0] as Vector2i)
	var end := w.plan.end_at
	w.seek(end - 0.5)
	var out: Array[String] = []
	var before: Array[String] = []
	var shots := {}
	while w.t + w.longer < end + 21.0:
		w._process(DT)
		var tau := w.t + w.longer - end
		shots[w.director.shot] = minf(float(shots.get(w.director.shot, INF)), tau)
		if tau < 5.5:
			continue
		var kept := w.hud.kept_clear()
		for i in w.plan.players.size():
			var body := _body(w, i)
			var mine := w.plan.meeting.has(i)
			if mine:
				if not Rect2(Vector2.ZERO, px).encloses(body):
					out.append("%s at +%.1f off the screen" % [w.plan.players[i].name, tau])
				for k: String in kept:
					if (kept[k] as Rect2).intersects(body):
						out.append("%s at +%.1f under the %s" % [w.plan.players[i].name, tau, k])
			elif _before(w, i, body):
				before.append("%s at +%.1f" % [w.plan.players[i].name, tau])
	_ok(shots.has("joy") and float(shots["joy"]) < 1.1 and not shots.has("high"), "%s: the camera goes to them at once (%s)" % [what, shots])
	_ok(out.is_empty(), "%s: from the card on all %d of them are in sight (%s)" % [what, w.plan.meeting.size(), out.slice(0, 3)])
	_ok(before.is_empty(), "%s: nobody else stands in front of them (%s)" % [what, before.slice(0, 3)])
	var card := w.hud.card_px("end")
	var controls: Rect2 = w.hud.kept_clear().controls
	var safe := Rect2(Vector2(Layout.insets.x, Layout.insets.y), px - Vector2(Layout.insets.x + Layout.insets.z, Layout.insets.y + Layout.insets.w))
	_ok(safe.grow(20.0).encloses(card) and not card.intersects(controls) and not card.intersects(w.hud.kept_clear().score),
		"%s: the card is whole on the screen, over the controls (%s)" % [what, card])
	w.queue_free()


## A player on the screen, from their feet to the top of their head, with their shoulders; no area when they are behind the
## camera or beside it.
func _body(w: SoccerWatch, i: int) -> Rect2:
	var r := w.view.rigs[i]
	var feet := r.root.global_position
	if w.cam.is_position_behind(feet + w.cam.global_basis.z * 1.2):
		return Rect2()
	var side := w.cam.global_basis.x * 0.25
	var box := Rect2(w.cam.unproject_position(feet), Vector2.ZERO)
	for p: Vector3 in [feet - side, feet + side, feet + Vector3.UP * r.tag_h - side, feet + Vector3.UP * r.tag_h + side]:
		box = box.expand(w.cam.unproject_position(p))
	return box


## Whether player i stands right at the camera, or between it and somebody who came together, over them in the picture.
func _before(w: SoccerWatch, i: int, body: Rect2) -> bool:
	var from := w.cam.global_position
	var far := from.distance_to(w.view.rigs[i].root.global_position)
	return far < 2.5 or w.plan.meeting.any(func(k: int) -> bool:
		return from.distance_to(w.view.rigs[k].root.global_position) > far and _body(w, k).intersects(body))


## At the plan's end the clock stands; the people behind the card go on, unless it is paused; and what shows follows from the
## time alone.
func _on_and_on() -> void:
	var w := _watch("a computer", 5, 2)
	w.seek(w.plan.t1 - 1.0)
	for k in 20:
		w._process(DT)
	_eq(w.t, w.plan.t1, "the clock stands at the plan's end")
	var moved := _moves(w)
	_ok(moved[0] > 20 and moved[1] > 0.01, "the people go on, and the camera (%d of 60 frames, %.3f m)" % moved)
	w.paused = true
	moved = _moves(w)
	_ok(moved[0] == 0 and moved[1] == 0.0, "a pause holds them (%d, %.3f m)" % moved)
	w.paused = false
	w.seek(w.plan.end_at + 7.0)
	_eq(w.longer, 0.0, "a seek goes back to the clock")
	var at := w.cam.global_transform
	w.seek(w.plan.end_at - 20.0)
	for k in 10:
		w._process(DT)
	w.seek(w.plan.end_at + 7.0)
	_ok(w.cam.global_transform.is_equal_approx(at), "and the same time has the same picture")
	w.queue_free()


## [in how many of 60 frames somebody who cheers moved, how far the camera went].
func _moves(w: SoccerWatch) -> Array:
	var frames := 0
	var from := w.cam.global_position
	var was: Array = []
	for k in 60:
		w._process(DT)
		var now := w.plan.meeting.map(func(i: int) -> float: return w.view.rigs[i].tilt.position.y)
		frames += int(k > 0 and now != was)
		was = now
	return [frames, from.distance_to(w.cam.global_position)]
