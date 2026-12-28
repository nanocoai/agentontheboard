# SPDX-License-Identifier: Apache-2.0
extends Node
## Native, isolated, loopback-only lobby, admission and real input/frames through eight WebSockets.
const LAN := "127.0.0.1"
var _checks := 0
var _failed := 0
var peers: Array[KickoffNearby] = []
var players: Array[KickoffSession] = []


func _check(ok: bool, text: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", text)


func _ready() -> void:
	_check(KickoffNearby.destination("192.168.1.8", "040123456") == "192.168.1.40", "use our local address prefix")
	_check(KickoffNearby.destination("10.8.3.9", "121123456") == "10.8.3.121", "private Wi-Fi")
	for address: String in ["", "127.2.3.7", "::1", "0.0.0.0", "172.32.0.1", "198.51.100.5"]:
		_check(KickoffNearby.destination(address, "012345678") == "", "no other address")
	for code: String in ["0", "+12123456", "401222222", "255000000", "123abc456", "001897"]:
		_check(KickoffNearby.destination("192.168.0.2", code) == "", "bad code")
	var h := KickoffNearby.new()
	h.start(LAN)
	_check(h.slot == 0 and h.code.length() == 9, "host listens only when asked")
	if h.slot == 0:
		peers.append(h)
		_add_player(h)
		await _match(h)
	for s in players:
		s.close()
	for p in peers:
		p.close()
	if _failed == 0:
		await _ui()
	print("test_kickoff_nearby: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _match(h: KickoffNearby) -> void:
	var bad := KickoffNearby.new()
	var other := "001%06d" % ((int(h.code.right(6)) + 1) % 1000000)
	bad.join(LAN, other)
	peers.append(bad)
	await _until(func() -> bool: return not bad.problem.is_empty())
	_check(h.ticket() == 0 and players[0].players() == 1, "wrong code never makes a request")
	bad.close()
	peers.pop_back()
	var denied := KickoffNearby.new()
	denied.join(LAN, h.code)
	peers.append(denied)
	await _until(func() -> bool: return denied.ticket() != 0)
	_check(denied.ticket() == h.ticket() and denied.slot == -1, "compare before admission")
	h.answer(denied.ticket() + 1, true)
	_check(players[0].players() == 1, "old press cannot admit a different request")
	h.answer(h.ticket(), false)
	await _until(func() -> bool: return denied.problem != "")
	_check(players[0].players() == 1 and h.ticket() == 0, "decline")
	denied.close()
	peers.pop_back()
	var seats := [0]
	for i in range(1, 8):
		var p := KickoffNearby.new()
		p.join(LAN, h.code)
		peers.append(p)
		await _until(func() -> bool: return p.ticket() != 0)
		_check(p.ticket() > 0 and p.ticket() == h.ticket(), "guest sees the same number")
		h.answer(p.ticket(), true)
		await _until(func() -> bool: return p.slot >= 0)
		if p.slot < 0:
			_check(false, "guest admitted")
			return
		seats.append(p.slot)
		_add_player(p)
	await _until(func() -> bool: return players[7].joined and players[7].players() == 8)
	_check(seats == [0, 4, 1, 5, 2, 6, 3, 7], "even teams with eight different robots")
	h.lock()
	_check(not h._server.is_listening(), "kickoff closes the listener")
	_check(players[0].start_match(), "host starts")
	var at := players[0].sim.pos[4]
	for frame in 120:
		await _tick(1.0 / 60.0)
	_check(players[0].sim.pos[4].distance_to(at) > 1.0, "guest moves their player")
	for i in range(1, 8):
		_check(players[i].sim.tick > 81 and players[i].frame_count > 12 and players[i].players() == 8, "shared game")
	peers[6].close()
	await _until(func() -> bool: return players[0].players() == 7)
	_check(players[0].slots[3] == "" and players[0].slots[7] == "Maple", "leaving keeps everybody else's place")
	h.close()
	await _until(func() -> bool: return peers[1].problem == "ended")
	_check(peers[1].problem == "ended", "host leaving ends a nearby match")


func _add_player(p: KickoffNearby) -> void:
	var s := KickoffSession.new()
	players.append(s)
	p.message.connect(s.receive)
	s.join(KickoffNearby.ROBOTS[p.slot], -1, p.send)


func _until(condition: Callable) -> void:
	for i in 240:
		if condition.call():
			return
		await _tick(0.002)
	_check(false, "test room timed out")


func _tick(dt: float) -> void:
	for p in peers:
		p.poll()
	for i in players.size():
		players[i].advance(dt, Vector2.DOWN if i == 1 else Vector2.ZERO)
	await get_tree().process_frame


func _frames(n := 3) -> void:
	for i in n:
		await get_tree().process_frame


func _tap(game: KickoffGame, key: String) -> void:
	if not game.pad.areas.has(key):
		_check(false, "button " + key + " on " + game.page)
		return
	for down: bool in [true, false]:
		var press := InputEventScreenTouch.new()
		press.index = 0
		press.pressed = down
		press.position = game.pad.areas[key].get_center() * game.hud.u
		game.get_viewport().push_input(press, true)
	await _frames()


func _device(size: Vector2i, summit := false) -> KickoffGame:
	var view := SubViewport.new()
	view.size = size
	add_child(view)
	var game := KickoffGame.new()
	game.summit = summit
	game._nearby_enabled = true
	game._local_address = func() -> String: return LAN
	view.add_child(game)
	game._touch = true
	game._fit()
	return game


func _ui() -> void:
	var a := _device(Vector2i(812, 375), true)
	var b := _device(Vector2i(320, 568))
	b.menu.local_only = true
	var switched := [false]
	b.switch_pitch.connect(func() -> void: switched[0] = true)
	for i in 140:
		if a.page == "welcome" and b.page == "welcome":
			break
		await _frames(1)
	await _frames()
	_check("pitch" not in a.pad.areas and "pitch" in b.pad.areas, "only the soccer preview switches stadium here")
	_check(not (b.pad.areas.pitch as Rect2).intersects(b.pad.areas.help), "pitch and help separated")
	await _tap(b, "pitch")
	_check(switched[0], "switch the stadium from the start screen")
	_check(a.stage.at_summit and not b.stage.at_summit, "different stadiums before connecting")
	await _tap(a, "together")
	await _tap(b, "together")
	_check("club" in a.pad.areas and "club" not in b.pad.areas, "no sign-in in the small preview")
	await _tap(a, "host")
	await _tap(b, "digits")
	_check(a.page == "room" and b.page == "digits", "local play from both layouts")
	if a.page != "room" or b.page != "digits":
		return
	var code := a._nearby.code
	for layout: Vector2i in [Vector2i(320, 568), Vector2i(568, 320), Vector2i(411, 874)]:
		(b.get_viewport() as SubViewport).size = layout
		await _frames()
		for key: String in b.pad.areas:
			_check(b.menu.inset.encloses(b.pad.areas[key]), key + " within " + str(layout))
	await _tap(b, "key_7")
	await _tap(b, "erase")
	_check(b.menu.digits.is_empty(), "correct a typo")
	for digit in code:
		await _tap(b, "key_" + digit)
	_check(b.menu.digits == code and b._nearby == null, "typing does not connect")
	await _tap(b, "join")
	for i in 100:
		await _frames(1)
		if b._nearby != null and b._nearby.ticket() > 0:
			break
	await _frames()
	_check(a.session.players() == 1 and b.page == "knock" and b._nearby.ticket() > 0, "wait for the host")
	await _tap(a, "yes_%d" % a._nearby.ticket())
	for i in 120:
		if b.page == "room":
			break
		await _frames(1)
	_check(b.page == "room" and a.session.players() == 2 and b.session.slot == 4, "approved")
	_check(a.hud.names[4] == "Nova" and b.hud.names[0] == "Pip", "only local robot names")
	_check(b.stage.at_summit and b.stage.court.has_node("Floodlights"), "guest plays in the host stadium")
	await _tap(a, "start")
	for i in 100:
		if b.page == "play":
			break
		await _frames(1)
	_check(a.page == "play" and b.page == "play" and a._nearby.locked, "joined the game")
	a.leave()
	for i in 120:
		if b.page == "near_error":
			break
		await _frames(1)
	_check(b.page == "near_error" and b._nearby == null, "host ended the game")
	b.back()
	_check(not b.stage.at_summit and b.stage.court.has_node("AfternoonSun"), "return to the guest stadium")
	b.leave()
	a.get_viewport().queue_free()
	b.get_viewport().queue_free()
	await _frames()
