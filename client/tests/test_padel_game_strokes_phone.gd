extends "res://tests/test_padel_game_strokes.gd"
## test_padel_game_strokes' checks in a whole game on a phone held sideways, where the camera stands nearest the court.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_padel_game_strokes_phone.tscn      (TEST_VERBOSE=1 prints every check)


func _init() -> void:
	games = [[7, Vector2i(844, 390), "a phone held sideways", false]]
