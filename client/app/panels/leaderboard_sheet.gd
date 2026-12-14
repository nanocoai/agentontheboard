class_name LeaderboardSheet
extends Sheet
## The leaderboard as a panel: the phone layout's (the web's full-screen leaderboard on a phone), where the HUD has no
## room for its box. The same rows as the HUD's (Leaderboard) for every person: a click opens their card, and "How
## to earn" opens the rules.


func _init() -> void:
	place = Place.CENTER
	width = 420.0
	title = "Leaderboard"


func build() -> void:
	var lb := Leaderboard.new()
	lb.in_panel = true
	var ins := Layout.insets if Layout.phone else Vector4.ZERO
	lb.width = (get_viewport_rect().size.x - 28.0 - ins.x - ins.z) if Layout.phone else width - 44.0
	lb.max_rows = 99
	lb.person_clicked.connect(func(id: String) -> void: hud.open_panel("card", id))
	lb.rules_clicked.connect(func() -> void: hud.open_panel("rules"))
	body.add_child(lb)
	lb.add_theme_stylebox_override("panel", StyleBoxEmpty.new())
