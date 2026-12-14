class_name SoccerE2E
extends Node
## End-to-end tests only (debug builds with --e2e-soccer; client/tests/e2e_soccer.mjs runs a real Office Server and
## starts a match there). In the soccer club: reads the HUD's match card (the server's next match), then waits for
## the match the server starts, and until it plays on the club's pitch by itself (SoccerLive). It watches that match
## live there, from the card's Watch button (and says what each player wears: the shop's match kit), until the full-time
## card shows the server's player of the match; closes it, and watches it again from the start, faster.
## Each step writes a milestone (Bench, --e2e-report), as do the watch's own soccer_open and soccer_moment;
## --quit-at=soccer_e2e_done ends the app after the last. A step that fails writes soccer_e2e_failed.

const STEP_S := 90.0
const LIVE_S := 420.0              ## a match plays in about 3 to 4 minutes, and its result comes a few seconds after
const AGAIN_SPEED := 12.0

var host: Node
var office: Node
var hud: Node


## Adds the driver to a HUD once, when the app runs with --e2e-soccer (a debug build). From SoccerWatch.hook.
static func install(on_host: Node, on_office: Node, on_hud: Node) -> void:
	if not Bench.args.has("e2e-soccer") or not OS.is_debug_build() or on_hud.get_node_or_null("SoccerE2E") != null:
		return
	var e := SoccerE2E.new()
	e.name = "SoccerE2E"
	e.host = on_host
	e.office = on_office
	e.hud = on_hud
	on_hud.add_child(e)


func _ready() -> void:
	_run()


func _run() -> void:
	var club_in := func() -> bool: return SoccerWatch.club_of(office) != null and bool(office.call("is_crowd_ready"))
	if not await _until(club_in, STEP_S):
		return _fail("club", "no soccer club here (the theme: %s)" % WorldTheme.kind_of(Feed.office()))
	var card := hud.get("match_card") as Control
	var button := hud.find_child("WatchMatch", true, false) as SoccerWatchButton
	var next_shown := func() -> bool: return card != null and card.visible and not WorldFeed.next_match().is_empty()
	if not await _until(next_shown, STEP_S):
		return _fail("card", "the match card shows no next match")
	var next := WorldFeed.next_match()
	Bench.milestone("soccer_e2e_card", {"head": _text("_match_head"), "when": _text("_match_when"), "teams": _teams(),
		"next": String(next.get("id", "")), "at": String(next.get("at", "")),
		"in_card": button != null and card.is_ancestor_of(button), "button": button != null and button.visible})
	# the test starts a match on the server now (play_now): the live socket brings it, and the button turns live
	if not await _until(func() -> bool: return button.visible and button.live, STEP_S):
		return _fail("live_button", "no live match to watch (%s)" % button.text)
	Bench.milestone("soccer_e2e_live_button", {"text": button.text, "id": button.match_id, "head": _text("_match_head"),
		"when": _text("_match_when"), "in_card": card.is_ancestor_of(button)})
	var live: SoccerLive = office.get("live_match")
	if not await _until(func() -> bool: return live.on and live.view.visible, STEP_S):
		return _fail("live_pitch", "the live match does not play on the club's pitch")
	Bench.milestone("soccer_e2e_pitch", {"id": live.tl.id, "players": live.view.rigs.size(), "t": snappedf(live.now(), 0.1),
		"held": live.plan.players.filter(func(p: SoccerPlan.PlayerPlan) -> bool: return office.crowd.is_held(p.id)).size()})
	var playing := live.view
	button.pressed.emit()
	var w := await _watch()
	if w == null:
		return _fail("live_open", "the watch did not open")
	var info := _info(w)
	info["same_players"] = w.view == playing
	info["kits"] = _kits(w)
	Bench.milestone("soccer_e2e_open", info)
	# live to the end: the full-time card, with the server's player of the match once the server has sent it
	if not await _until(func() -> bool: return w.card() == "end" and not w.tl.best.is_empty(), LIVE_S):
		return _fail("live_end", "no full time with the player of the match (at %.1f, %s)" % [w.t, w.card()])
	Bench.milestone("soccer_e2e_live_end", _info(w))
	w.close()
	if not await _until(func() -> bool: return _open_watch() == null and button.visible and not button.live, STEP_S):
		return _fail("again_button", "no played match to watch again (%s)" % button.text)
	Bench.milestone("soccer_e2e_again_button", {"text": button.text, "id": button.match_id, "head": _text("_match_head"),
		"when": _text("_match_when")})
	button.pressed.emit()
	w = await _watch()
	if w == null:
		return _fail("again_open", "the watch did not open")
	w.speed = AGAIN_SPEED
	Bench.milestone("soccer_e2e_again_open", _info(w))
	if not await _until(func() -> bool: return w.card() == "end", LIVE_S / AGAIN_SPEED + 60.0):
		return _fail("again_end", "the match did not end (at %.1f)" % w.t)
	Bench.milestone("soccer_e2e_again_end", _info(w))
	w.close()
	await _until(func() -> bool: return _open_watch() == null, STEP_S)
	Bench.milestone("soccer_e2e_done", {})


## The watch the button opened, once its match is built.
func _watch() -> SoccerWatch:
	if not await _until(func() -> bool: return _open_watch() != null and _open_watch().plan != null, STEP_S):
		return null
	return _open_watch()


func _open_watch() -> SoccerWatch:
	return host.get_node_or_null("SoccerLayer/Soccer") as SoccerWatch


## What the watch shows: its match, where it plays, and the score and the player of the match on screen.
func _info(w: SoccerWatch) -> Dictionary:
	var sc := w.tl.score_at(w.score_time())
	return {"id": w.tl.id, "live": w.live, "state": w.tl.state, "in_club": w.club != null,
		"on_pitch": w.view != null and w.view.get_parent() == office.get("pitch"), "size": w.tl.size,
		"teams": [w.tl.teams[0].name, w.tl.teams[1].name], "held": w._held.size(), "t": snappedf(w.t, 0.1),
		"score": [sc[0], sc[1]], "best": w.tl.best, "card": w.card(), "speed": w.speed}


## What each player wears on the pitch (MatchKit): {id: {side, keeper, number and colour (the shirt's), feet, hands,
## hat, back (the worn item refs; "" for none)}}.
func _kits(w: SoccerWatch) -> Dictionary:
	var out := {}
	for r in w.view.rigs:
		var pp := w.plan.players[r.i]
		var k := {"side": pp.team, "keeper": pp.keeper, "number": -1, "colour": ""}
		if r.c != null:
			var ref := Wear.worn_ref(r.c, "shirt")
			var look: Variant = JSON.parse_string(ref.trim_prefix("match:")) if ref.begins_with("match:") else null
			if look is Dictionary:
				k["number"] = int((look as Dictionary).get("number", -1))
				k["colour"] = String(((look as Dictionary).get("colours", [""]) as Array)[0])
			for slot: String in ["feet", "hands", "hat", "back"]:
				k[slot] = Wear.worn_ref(r.c, slot)
		out[pp.id] = k
	return out


func _text(field: String) -> String:
	var l: Variant = hud.get(field)
	return (l as Label).text if l is Label else ""


func _teams() -> Array:
	var out := []
	for r: Variant in hud.get("_team_rows") if hud.get("_team_rows") is Array else []:
		out.append(((r as Dictionary)["name"] as Label).text)
	return out


func _fail(step: String, why: String) -> void:
	Bench.milestone("soccer_e2e_failed", {"step": step, "error": why})


func _until(cond: Callable, limit_s: float) -> bool:
	var until := Time.get_ticks_msec() + int(limit_s * 1000.0)
	while not cond.call():
		if Time.get_ticks_msec() > until or not is_inside_tree():
			return false
		await get_tree().create_timer(0.1).timeout
	return true
