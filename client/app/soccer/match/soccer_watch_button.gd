class_name SoccerWatchButton
extends Button
## "Watch the match": the soccer club's button, in the match card of its HUD, under the teams (WorldHud.match_card,
## WorldHud.add_match_action; install, from SoccerWatch.hook in main.gd). It shows while the feed has a soccer match
## to watch (the live one, else the newest played one with its timeline: SoccerWatch.find_match) and says which:
## "Watch live" or, from the final whistle on (LiveScore.is_on), "Watch the last match". A click asks the HUD for the
## watch (Hud.soccer_requested, which main.gd opens with SoccerWatch.open_over). The words follow the feed, and the match's
## clock with the card they are in (WorldHud._refresh_match).

var hud: Node
var match_id := ""
var live := false


## Puts the button in the HUD's match card, at its foot; a HUD without one (the office's) gets none. The button, or
## null.
static func install(on_hud: Node) -> SoccerWatchButton:
	if on_hud.get("match_card") == null or not on_hud.has_method("add_match_action"):
		return null
	var b := SoccerWatchButton.new(on_hud)
	on_hud.call("add_match_action", b)
	return b


func _init(for_hud: Node = null) -> void:
	hud = for_hud
	name = "WatchMatch"
	size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	theme_type_variation = "Amber"
	focus_mode = Control.FOCUS_NONE
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	tooltip_text = "Watch the match: live, or again with skip and seek"
	pressed.connect(watch)


func _ready() -> void:
	refresh()
	Feed.changed.connect(func(sections: PackedStringArray) -> void:
		if "matches" in sections or sections.is_empty():
			refresh())


## Shown when there is a match to watch, with its words.
func refresh() -> void:
	var m := SoccerWatch.find_match()
	visible = not m.is_empty()
	match_id = String(m.get("id", ""))
	live = LiveScore.is_on(m)
	text = "🔴  Watch live" if live else "▶  Watch the last match"


func watch() -> void:
	if match_id.is_empty() or hud == null or not hud.has_signal("soccer_requested"):
		return
	hud.emit_signal("soccer_requested", {"id": match_id, "live": live})
