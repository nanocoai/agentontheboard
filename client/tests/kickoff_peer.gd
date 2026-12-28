# SPDX-License-Identifier: Apache-2.0
extends Node
## One app in e2e_kickoff.mjs. The first two open the actual club and press its button. The
## remaining apps use the same Link, game, inputs and identity on their own sockets without
## loading six additional copies of the clubhouse. All identities are local test fixtures.

const Main := preload("res://app/main.tscn")
var game: KickoffGame
var app: Node
var who := ""
var count := 8
var done := false
var started := false
var captain := false
var moved := false
var seen_goal := false
var shot := false
var initial := Vector2.ZERO
var distance := 0.0
var direct := false
var note := ""
var game_key := 0
var joined := false


func _ready() -> void:
	set_process(false)
	var args := Bench.parse_user_args()
	who = str(args.get("as", ""))
	var address := str(args.get("server", ""))
	if not address.begins_with("http://127.0.0.1:") or not address.get_slice(":", 2).is_valid_int() or who == "":
		_stop(1, "Expected a local test office and test fixture")
		return
	count = int(args.get("squad", 8))
	captain = who == "alice"
	direct = args.has("field-only")
	get_tree().create_timer(190).timeout.connect(func() -> void: _stop(2, "timeout " + note))
	if not direct:
		app = Main.instantiate()
		app.autostart = false
		add_child(app)
	note = "opening local club"
	var answer := await Link.open(address, {"as": who, "remember": false, "interactive": false})
	if not answer.ok or OfficeActions.me() != who:
		_stop(1, "test identity could not open the club")
		return
	while Link.state != "live":
		await get_tree().process_frame
	if not direct and args.has("quick"):
		note = "shortcut from Friends"
		app._field_requested = true
		app._show_office()
		game = app._direct_game
		if game == null or app._office != null or not game.direct:
			_stop(1, "the shortcut loaded the club")
			return
	elif not direct:
		note = "loading stadium"
		app._show_office()
		var club := app._office as SoccerWorld
		if club == null:
			_stop(1, "no soccer world")
			return
		var b := app._hud.find_child("Play4v4", true, false) as Button
		if b == null:
			_stop(1, "missing Play 4v4")
			return
		while not club.is_crowd_ready() or b.disabled:
			await get_tree().process_frame
		for i in 8:
			await get_tree().process_frame
		if not b.is_visible_in_tree():
			_stop(1, "hidden Play 4v4")
			return
		_click(b.get_global_rect().get_center())
		await get_tree().process_frame
		game = app.get_node_or_null("KickoffLayer/Kickoff") as KickoffGame
		if game == null:
			_stop(1, "press did not reach the game")
			return
	else:
		game = KickoffGame.new()
		game.connected_world = true
		game.summit = args.has("summit")
		add_child(game)
	if game.summit != args.has("summit") or not game.connected_world:
		_stop(1, "wrong stadium or mode")
		return
	note = "preparing the field"
	while game.page == "loading":
		await get_tree().process_frame
	if game.direct:
		if game.page != "teams":
			_stop(1, "the shortcut did not reach team selection")
			return
	else:
		game.choose("together")
	game.choose("blue" if captain else "auto")
	note = "joining the others"
	set_process(true)


func _click(p: Vector2) -> void:
	for down: bool in [true, false]:
		var event := InputEventMouseButton.new()
		event.pressed = down
		event.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
		event.position = p
		event.global_position = p
		event.button_index = MOUSE_BUTTON_LEFT
		get_viewport().push_input(event, true)


func _key(code: int, down: bool) -> void:
	var key := InputEventKey.new()
	key.pressed = down
	key.physical_keycode = code
	key.keycode = code
	get_viewport().push_input(key)


func _process(_delta: float) -> void:
	if done:
		return
	var s := game.session
	if game.page == "error":
		_stop(1, "room refused " + s.problem)
		return
	if not joined and s.joined:
		joined = true
		print("SEATED ", who, " ", s.slot)
	if game.page == "room" and s.players() == count and s.is_captain() and captain:
		game.choose("start")
	if game.page != "play":
		return
	var sim := s.sim
	if not started:
		started = true
		note = "receiving gameplay"
		if s.players() != count or s.slot < 0 or s.slots[s.slot] != who or s.captain != 0:
			_stop(1, "wrong people on the pitch")
			return
		initial = sim.pos[s.slot]
		# Send each guest to their own wing. Away players see a rotated pitch.
		# Crossing the path of the shot on purpose here makes a legal block, not a goal.
		game_key = KEY_RIGHT if captain else (KEY_UP if s.slot in [1, 6] else KEY_DOWN)
		_key(game_key, true)
	distance = maxf(distance, sim.pos[s.slot].distance_to(initial))
	if sim.tick >= 107 and not captain and not moved:
		_key(game_key, false)
		moved = true
	if captain and sim.tick >= 150 and not shot:
		_key(KEY_SPACE, true)
		_key(KEY_SPACE, false)
		_key(game_key, false)
		shot = true
	if sim.score[0] >= 1:
		seen_goal = true
	if (captain and sim.tick >= 274) or (not captain and sim.tick >= 393):
		var verified := distance > 0.48 and (captain or (s.players() == count - 1 and s.captain != 0 and s.frame_count >= 10))
		if count == 8:
			verified = verified and seen_goal
		var result := {"id": who, "moved": snappedf(distance, .01), "slot": s.slot, "captain": s.captain, "frames": s.frame_count,
			"goal": seen_goal, "tick": sim.tick, "players": s.players(), "verified": verified}
		print("RESULT ", JSON.stringify(result))
		_stop(0 if verified else 1, "gameplay, goal or captain handoff")


func _stop(status: int, reason: String) -> void:
	if done:
		return
	done = true
	if status:
		printerr("FAIL ", who, " ", reason)
	if status == 0 and not captain:
		await get_tree().create_timer(1.6).timeout
	if is_instance_valid(game):
		game.leave()
		if direct:
			game.queue_free()
		elif game.direct and (app._direct_game != null or not app._screen.visible or Link.state == "live"):
			printerr("FAIL ", who, " shortcut did not return to Connect")
			status = 1
	if is_instance_valid(app):
		app.queue_free()
	Link.close()
	for i in 4:
		await get_tree().process_frame
	get_tree().quit(status)
