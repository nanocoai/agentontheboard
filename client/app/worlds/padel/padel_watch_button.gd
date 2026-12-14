class_name PadelWatchButton
extends Button
## "Watch live": the padel club's button in the match card of its HUD, under the teams (PadelWorld.dress_hud,
## WorldHud.add_match_action), as the soccer club's is (SoccerWatchButton). The club plays its matches on its own match
## court, so the button brings the camera there (PadelClub.watch), as a press on the court does, and the HUD's pill says
## how to go back. It shows while the court has a match (ClubMatch.on_court) and says which: "Watch live" or, once it is over
## (LiveScore.is_on), "Watch the best points", which the court plays again. The words follow the feed, and the match's
## clock with the card they are in (WorldHud._refresh_match).

var world: PadelWorld
var live := false


func _init(for_world: PadelWorld = null) -> void:
	world = for_world
	name = "WatchMatch"
	size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	theme_type_variation = "Amber"
	focus_mode = Control.FOCUS_NONE
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	tooltip_text = "Go to the match court: the match that is on, or the best points of the last one"
	pressed.connect(watch)


func _ready() -> void:
	refresh()
	Feed.changed.connect(func(sections: PackedStringArray) -> void:
		if "matches" in sections or sections.is_empty():
			refresh())


## Shown when there is a match on the court, with its words.
func refresh() -> void:
	var m := ClubMatch.on_court(WorldFeed.world())
	visible = not m.is_empty()
	live = LiveScore.is_on(m)
	text = "🔴  Watch live" if live else "▶  Watch the best points"


func watch() -> void:
	if world != null and is_instance_valid(world) and world.club != null:   # null until the club's floors are in
		world.club.watch()
