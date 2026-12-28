# SPDX-License-Identifier: Apache-2.0
extends Control
## Shared pitch, touch controls and match flow. The club adapter provides the
## optional live callbacks. An invite has its own transport and robot names.

signal finished(connect_requested: bool)
signal switch_pitch
signal invite_requested
signal stadium_built(venue: KickoffStage)

# A link game has its own temporary socket. It never connects the player to a club.
var invite_send: Callable

var connected_world := false
var from_gallery := false
var direct := false
var summit := false
var stage: KickoffStage
var hud: KickoffHud
var menu: KickoffMenu
var pad := KickoffPad.new()
var session := KickoffSession.new()
var motion := KickoffMotion.new()
var page := "loading"
var player := ""
var _leaving := false
var _preferred := -1
var _roster := -1
var _playing_round := 0
var _last_event := 0
var _online := false
var _nearby: KickoffNearby
var _nearby_enabled := KickoffNearby.available()
var _local_address := KickoffNearby.device_address
var _help_return := ""
var _touch := false
var _loading_started := 0
var _focus_lost := false
var _last_goal := -1
var _round_mark := ""


var _economy := true
var _record: Callable
var _club_allowed: Callable
var _club_name: Callable
var _club_join: Callable
var _club_recover: Callable


func _note(event: String, fields: Dictionary) -> void:
	if _record.is_valid():
		_record.call(event, fields)


func _ready() -> void:
	_loading_started = Time.get_ticks_msec()
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	focus_mode = Control.FOCUS_ALL
	grab_focus()
	if invite_send.is_valid():
		_nearby_enabled = false
	_touch = Layout.phone or DisplayServer.is_touchscreen_available()
	stage = KickoffStage.new()
	add_child(stage)
	hud = KickoffHud.new()
	hud.pad = pad
	hud.stage = stage
	hud.motion = motion
	add_child(hud)
	hud.hide()
	menu = KickoffMenu.new()
	menu.pad = pad
	menu.summit = summit
	menu.connected_world = connected_world
	menu.by_invite = invite_send.is_valid()
	menu.can_join = connected_world and not player.is_empty() and bool(_club_allowed.call())
	menu.return_text = "Leave club" if direct else ("Back to worlds" if from_gallery else "Back to club")
	add_child(menu)
	_fit()
	resized.connect(_fit)
	Layout.changed.connect(_fit)
	Input.joy_connection_changed.connect(_controller_changed)
	_prepare.call_deferred()


func _fit() -> void:
	if menu == null:
		return
	pad.reset()
	pad.areas.clear()
	var phone := Layout.phone or _touch
	menu.fit(size, phone, Layout.insets)
	hud.fit(size, phone, Layout.insets)


func _prepare() -> void:
	var toys := KickoffToys.new()
	var pieces := 0
	var frame := Time.get_ticks_usec()
	while not KickoffSquad.prepare_piece(toys):
		if not is_inside_tree() or _leaving:
			return
		pieces += 1
		menu.progress = pieces / 18.0
		if Time.get_ticks_usec() - frame > 5200:
			await get_tree().process_frame
			frame = Time.get_ticks_usec()
	if not is_inside_tree() or _leaving:
		return
	menu.progress = 0.84
	await get_tree().process_frame
	if not is_inside_tree() or _leaving:
		return
	stage.build(summit, _touch, _economy)
	stadium_built.emit(stage)
	menu.progress = 1.0
	for i in 2:
		if not is_inside_tree() or _leaving:
			return
		await get_tree().process_frame
	if is_inside_tree() and not _leaving:
		_show("teams" if direct and menu.can_join else "welcome")
		_note("kickoff_open", {"summit": summit, "mobile": _touch, "ms": Time.get_ticks_msec() - _loading_started})


func _controller_changed(_device: int, connected: bool) -> void:
	if not connected:
		pad.reset()
		menu.by_controller = false
		hud.by_controller = false


func _receive(m: Dictionary) -> void:
	if _online:
		session.receive(m)


func _exit_tree() -> void:
	_close_game()


func _close_game() -> void:
	session.close()
	_online = false
	if _nearby != null:
		_nearby.close()
		_nearby = null
		menu.nearby = null


func leave(connect_requested := false) -> void:
	if _leaving:
		return
	_leaving = true
	pad.reset()
	_close_game()
	hide()
	set_process(false)
	set_process_input(false)
	finished.emit(connect_requested)


func _notification(what: int) -> void:
	if what in [NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_APPLICATION_FOCUS_OUT]:
		_focus_lost = true
		if pad != null:
			pad.reset()
		if page == "play" and not _online and what == NOTIFICATION_APPLICATION_PAUSED:
			_show("pause")
	elif what in [NOTIFICATION_APPLICATION_RESUMED, NOTIFICATION_APPLICATION_FOCUS_IN]:
		_focus_lost = false


func _show(next: String) -> void:
	if _leaving:
		return
	if next in ["welcome", "friends_choice"] and stage.ready_to_play:
		stage.use_stadium(summit)
	page = next
	pad.reset()
	pad.areas.clear()
	pad.running = next == "play" and not session.watching
	menu.primary = ""
	menu.screen = next
	menu.visible = next != "play"
	hud.visible = next == "play"
	menu.queue_redraw()
	hud.queue_redraw()
	mouse_default_cursor_shape = CURSOR_ARROW
	_note("kickoff_screen", {"page": next, "slot": session.slot, "online": _online})


func join_invite(person: String, preferred: int) -> void:
	if not invite_send.is_valid() or _leaving:
		return
	if _online:
		if person != player:
			session.problem = "forbidden"
		else:
			session.set_connected(true)
		return
	player = person
	_preferred = preferred
	_new_session(true)


func _new_session(online: bool, watch := false) -> void:
	session.close()
	_online = online
	session = KickoffSession.new()
	menu.link = session
	hud.link = session
	_playing_round = 0
	_roster = -1
	_round_mark = ""
	if online:
		_show("joining")
		if invite_send.is_valid():
			session.resume_invite = true
			session.join(player, _preferred, invite_send)
		elif _nearby != null:
			session.join(KickoffNearby.ROBOTS[_nearby.slot], -1, _nearby.send)
		elif _club_join.is_valid():
			_club_join.call()
		else:
			session.problem = "unavailable"
	else:
		session.practice()
		_names()
		_start(watch)


func _names() -> void:
	var labels: Array[String] = []
	for person: String in session.slots:
		var words := ""
		if invite_send.is_valid() and person != "":
			words = KickoffNearby.ROBOTS[labels.size()]
		elif _nearby != null:
			words = person
		elif _online and person != "" and _club_name.is_valid():
			words = _club_name.call(person)
		labels.append(words)
	hud.names = labels
	menu.names = labels
	_roster = session.revision


func _start(watch := false) -> void:
	if _nearby != null and _nearby.ticket() != 0:
		return
	if session.start_match(watch, randi_range(1, 2147483647)):
		if _nearby != null:
			_nearby.lock()
		_begin()


func _begin() -> void:
	_playing_round = session.round_id
	_round_mark = session.room
	_last_event = session.sim.event_id
	_last_goal = -1
	motion = KickoffMotion.new()
	hud.motion = motion
	hud.feedback.begin(session.sim)
	menu.feedback = hud.feedback
	hud.help_time = 3.9 if session.sim.phase == "ready" else 1.5
	hud.hints = _playing_round == 1
	stage.align_view(session.slot >= 4)
	_show("play")
	_note("kickoff_start", {"round": _playing_round, "slot": session.slot, "online": _online})


func _sound() -> void:
	var sim := session.sim
	if _last_event != sim.event_id:
		_last_event = sim.event_id
		match sim.event_kind:
			"pass", "shoot": Sfx.play("sc_kick", 1.04 if sim.event_kind == "pass" else 0.91, -3.0)
			"kickoff": Sfx.play("sc_whistle", 1.07, -5.0)
			"dash":
				if sim.event_slot == session.slot:
					Sfx.play("whoosh", 1.25, -8.0)
			"tackle", "steal", "save": Sfx.play("bounce", 1.14, -8.0)
	if sim.phase == "goal" and sim.event_id != _last_goal:
		_last_goal = sim.event_id
		stage.court.goal(sim.scorer >> 2)
		Sfx.play("sc_cheer", 1.0, -4.5)
		_note("kickoff_goal", {"goal": sim.scorer, "score": sim.score.duplicate()})


func _process(delta: float) -> void:
	if _leaving:
		return
	if page == "loading":
		menu.queue_redraw()
		return
	if _nearby != null:
		_nearby.poll()
		if _nearby.problem != "":
			menu.problem = _nearby.problem
			_close_game()
			_show("near_error")
		elif not _online and _nearby.slot >= 0:
			stage.use_stadium(_nearby.summit)
			_new_session(true)
	if _online or page == "play":
		if _roster != session.revision or hud.names.is_empty():
			_names()
		var stick := Vector2.ZERO
		if page == "play" and session.slot >= 0 and not session.watching:
			stage.align_view(session.slot >= 4)
			var pos := motion.pos[session.slot] if motion.pos.size() == 8 else session.sim.pos[session.slot]
			pad.update(delta, stage, pos, hud.u)
			stick = stage.world_move(pad.direction())
		session.assist = _online and (_focus_lost or page in ["help", "pause"])
		session.advance(delta, stick, pad.take())
		if session.problem != "":
			menu.problem = session.problem
			var page_name := "near_error" if _nearby != null else "error"
			_close_game()
			_show(page_name)
		elif session.waiting():
			if session.missing_roster() and _club_recover.is_valid():
				_club_recover.call()
			if page != "joining":
				_show("joining")
		elif session.joined and session.round_id == 0:
			if page != "room" and page != "help":
				_show("room")
		elif session.joined:
			if _playing_round != session.round_id or _round_mark != session.room or page == "joining":
				_begin()
			motion.update(session, minf(delta, 0.1), stick)
			hud.feedback.update(session.sim, session.slot, page == "play" and not session.assist and not session.watching and not session.slow())
			_sound()
			if session.sim.phase == "over" and page != "over":
				Sfx.play("sc_whistle3", 1.0, -5.0)
				_show("over")
			if session.sim.phase == "play":
				hud.help_time -= delta
	if page == "over":
		stage.results(session, minf(delta, 0.08))
	elif page in ["play", "pause"] or (page == "help" and _help_return == "pause"):
		if not motion.pos.is_empty():
			stage.play(session, motion, delta if page == "play" or _online else 0.0)
	else:
		stage.lineup(minf(delta, 0.08))
	if page == "play":
		hud.queue_redraw()
	else:
		menu.queue_redraw()


func back() -> void:
	match page:
		"pause": _show("play")
		"play": _show("pause")
		"help": _show(_help_return)
		"digits", "near_error", "knock":
			_close_game()
			_show("friends_choice")
		"joining", "room", "teams", "friends", "friends_choice", "error":
			if invite_send.is_valid():
				leave()
				return
			if _nearby != null and _nearby.host and _nearby.ticket() > 0:
				_nearby.answer(_nearby.ticket(), false)
				return
			var local_room := _nearby != null or (page == "friends" and _nearby_enabled and not connected_world)
			_close_game()
			_show("friends_choice" if local_room else "welcome")
		_: leave()


func _near_action(which: String) -> void:
	if which == "club":
		_show("friends")
	elif which == "digits":
		menu.digits = ""
		_show("digits")
	elif page == "digits" and which == "erase":
		menu.digits = menu.digits.left(maxi(0, menu.digits.length() - 1))
	elif page == "digits" and which.begins_with("key_"):
		if menu.digits.length() < 9:
			menu.digits += which.right(1)
	elif _nearby != null and (which.begins_with("yes_") or which.begins_with("no_")):
		_nearby.answer(int(which.get_slice("_", 1)), which.begins_with("yes_"))
	elif (which == "host" and page == "friends_choice") or (which == "join" and page == "digits" and menu.digits.length() == 9):
		_close_game()
		_nearby = KickoffNearby.new()
		_nearby.message.connect(_receive)
		menu.nearby = _nearby
		if which == "host":
			_nearby.start(_local_address.call(), summit)
		else:
			_nearby.join(_local_address.call(), menu.digits)
			menu.digits = ""
		_show("knock")


func choose(which: String) -> void:
	if _leaving or which.is_empty():
		return
	if which == "primary":
		which = menu.primary if menu.visible else ("take" if page == "play" and session.watching else "")
	match which:
		"back", "cancel", "okay": back()
		"sound":
			Sfx.set_on(not Sfx.on)
			Sfx.play("ok", 1.12, -6.0)
		"pitch":
			if menu.local_only and page == "welcome":
				switch_pitch.emit()
		"solo": _new_session(false)
		"invite":
			if invite_send.is_valid() and _online and page in ["room", "pause"]:
				invite_requested.emit()
		"watch":
			if page == "welcome":
				_new_session(false, true)
			elif page in ["room", "over"]:
				_start(true)
			elif page == "pause":
				session.set_watching(true)
				_show("play")
		"take":
			if page in ["play", "pause"] and session.watching:
				session.set_watching(false)
				hud.help_time = 2.1
				hud.hints = true
				_show("play")
		"together":
			if _nearby_enabled and not connected_world:
				_show("friends_choice")
			elif connected_world and not bool(_club_allowed.call()):
				menu.problem = "disabled"
				_show("error")
			else:
				_show("teams" if menu.can_join else "friends")
		"blue", "red", "auto", "retry":
			if invite_send.is_valid() and which == "retry":
				leave()
			elif menu.can_join:
				if which != "retry":
					_preferred = 0 if which == "blue" else (1 if which == "red" else -1)
				_new_session(true)
		"start": _start()
		"connect": leave(true)
		"leave": leave()
		"help":
			_help_return = page
			_show("help")
		"pause": _show("pause")
		"resume": _show("play")
		_:
			if _nearby_enabled and not connected_world:
				_near_action(which)


func _input(event: InputEvent) -> void:
	if _leaving or not is_visible_in_tree() or has_node("../../InviteAsk"):
		return
	if event is InputEventKey:
		var k := event as InputEventKey
		if k.meta_pressed or k.ctrl_pressed or k.alt_pressed:
			return
		if not k.echo:
			menu.by_controller = false
			hud.by_controller = false
			if page == "digits" and k.pressed and (k.unicode >= 48 and k.unicode <= 57):
				choose("key_" + String.chr(k.unicode))
			elif page == "digits" and k.pressed and k.keycode in [KEY_BACKSPACE, KEY_DELETE]:
				choose("erase")
			else:
				choose(pad.key(k.physical_keycode if k.physical_keycode else k.keycode, k.pressed, k.shift_pressed))
		get_viewport().set_input_as_handled()
	elif event is InputEventJoypadMotion or event is InputEventJoypadButton:
		menu.by_controller = true
		hud.by_controller = true
		choose(pad.controller(event))
		get_viewport().set_input_as_handled()


func _gui_input(event: InputEvent) -> void:
	if _leaving or (event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION):
		return
	var unit := hud.u
	var action := ""
	if event is InputEventScreenTouch:
		var st := event as InputEventScreenTouch
		action = pad.pointer(st.index, st.position / unit, st.pressed, st.canceled)
	elif event is InputEventScreenDrag:
		pad.drag(event.index, event.position / unit)
	elif event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_LEFT:
			action = pad.pointer(KickoffPad.MOUSE, event.position / unit, event.pressed, event.canceled)
		elif event.button_index == MOUSE_BUTTON_RIGHT and event.pressed and pad.running:
			pad.key(KEY_Z, true)
	elif event is InputEventMouseMotion:
		pad.drag(KickoffPad.MOUSE, event.position / unit)
		mouse_default_cursor_shape = CURSOR_POINTING_HAND if pad.hover != "" else CURSOR_ARROW
	else:
		return
	accept_event()
	choose(action)
