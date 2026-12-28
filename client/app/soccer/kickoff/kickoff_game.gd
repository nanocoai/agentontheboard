# SPDX-License-Identifier: Apache-2.0
class_name KickoffGame
extends "res://app/soccer/kickoff/kickoff_play.gd"
## The gallery and club integration. The small invitation build loads the play
## surface directly and never links the club, login or other worlds.


static func matches_enabled() -> bool:
	return bool((Feed.office().get("features", {}) as Dictionary).get("matches", true))


## Keep this entry independent of the scheduled fixture. A club can exist without any timeline.
static func install(host: Node, club: SoccerWorld, hud: WorldHud, personal: bool) -> void:
	var button := Ui.button("⚽  Play 4v4", "Mint")
	button.name = "Play4v4"
	button.custom_minimum_size = Vector2(146, 44)
	button.size_flags_horizontal = SIZE_SHRINK_BEGIN
	button.tooltip_text = "Play soccer alone or with friends in this stadium"
	hud._top_left.add_child(button)
	hud._top_left.move_child(button, hud.match_card.get_index())
	button.disabled = not club.is_crowd_ready()
	if button.disabled:
		club.crowd_ready.connect(func() -> void:
			if is_instance_valid(button):
				button.disabled = false, CONNECT_ONE_SHOT)
	button.pressed.connect(func() -> void:
		open_over(host, club, hud, club.layout.get("id") == "summit", personal))


static func open_over(host: Node, under: Node, around: Node, at_summit: bool, personal: bool) -> KickoffGame:
	if under == null or not under.is_inside_tree() or host.has_node("KickoffLayer") or host.has_node("SoccerLayer") or host.has_node("PadelLayer"):
		return null
	var layer := CanvasLayer.new()
	layer.name = "KickoffLayer"
	layer.layer = 8
	host.add_child(layer)
	var game := KickoffGame.new()
	game.name = "Kickoff"
	game.from_gallery = around == null and personal
	game.direct = around == null and not personal
	game.connected_world = not personal
	game.summit = at_summit
	var old_mode := under.process_mode
	var disabled := host.get_viewport().disable_3d
	if around != null:
		around.call("close_panel")
		around.set("visible", false)
	under.set("visible", false)
	under.process_mode = Node.PROCESS_MODE_DISABLED
	host.get_viewport().disable_3d = true
	layer.add_child(game)
	var gone := func() -> void:
		if is_instance_valid(game):
			game.leave()
	under.tree_exiting.connect(gone)
	game.finished.connect(func(connect_requested: bool) -> void:
		if is_instance_valid(under) and under.tree_exiting.is_connected(gone):
			under.tree_exiting.disconnect(gone)
		if is_instance_valid(host) and host.is_inside_tree():
			host.get_viewport().disable_3d = disabled
		if is_instance_valid(under) and not under.is_queued_for_deletion():
			under.process_mode = old_mode
			under.set("visible", true)
		if is_instance_valid(around) and not around.is_queued_for_deletion():
			around.set("visible", true)
			around.call("refresh")
		layer.queue_free()
		Bench.milestone("kickoff_closed")
		if connect_requested and is_instance_valid(host):
			host.call_deferred("_kickoff_connect"))
	return game


func _ready() -> void:
	_economy = OS.has_feature("web") or Quality.level == "low"
	_record = Bench.milestone
	if connected_world:
		player = OfficeActions.me()
		_club_allowed = matches_enabled
		_club_join = _join_live
		_club_name = _member_name
		_club_recover = Link.recover_kickoff
	super()
	if connected_world:
		Link.kickoff_message.connect(_receive)
		Link.state_changed.connect(_connection)
		Link.welcomed.connect(_welcomed)
		Link.person_changed.connect(leave)
		Feed.changed.connect(_feed_changed)


func _join_live() -> void:
	session.join(player, _preferred, Link.send_kickoff, Link.state == "live")


func _member_name(person: String) -> String:
	var words := WorldWords.name_in(str(Feed.person(person).get("name", "Player"))).strip_edges()
	words = words.replace("\n", " ").replace("\r", " ").left(14)
	return "Player" if words.is_empty() else words


func _feed_changed(sections: PackedStringArray) -> void:
	if "people" in sections or sections.is_empty():
		_roster = -1
	if "office" in sections or sections.is_empty():
		menu.can_join = connected_world and not player.is_empty() and matches_enabled()
		if _online and not menu.can_join:
			session.problem = "disabled"


## A normal reconnect goes through state_changed. Renewing the sign-in replaces the socket
## while the UI remains live. Register on that new socket too, without losing the old role.
func _welcomed(who: String) -> void:
	if _online and not _leaving and session.joined and who == player:
		session.set_connected(false)
		session.set_connected(true)


func _connection(state: String, _msg: String) -> void:
	if _online:
		session.set_connected(state == "live")
