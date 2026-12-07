extends SceneTree
## Draws every part of the UI kit (Ui) on the office's ink background and saves a picture of it: a visual check
## of the kit, for people (the PR's pictures), not a pass or fail test. Needs a window (not --headless):
##   Godot --path client --resolution 1600x900 --script res://tests/ui_gallery.gd -- --out=/path/gallery.png


func _initialize() -> void:
	_run()


func _run() -> void:
	var out := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			out = a.substr(6)
	var bg := ColorRect.new()
	bg.color = Ui.INK
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(bg)
	var page := MarginContainer.new()
	page.theme = Ui.theme()
	page.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for side: String in ["left", "top", "right", "bottom"]:
		page.add_theme_constant_override("margin_" + side, 36)
	root.add_child(page)
	var cols := Ui.hbox(28)
	page.add_child(cols)

	# 1. a glass panel: the leaderboard's look
	var lb := Ui.vbox(6)
	lb.add_child(Ui.label("LEADERBOARD", "Caption"))
	var people := [["Alice", "5ff5d2", 1240, 7], ["Bob", "ff6a5c", 980, 6], ["Carol", "ffc83d", 715, 5], ["Dave", "b388ff", 402, 4]]
	for i in people.size():
		var p: Array = people[i]
		var row := Ui.hbox(8)
		row.add_child(Ui.label("👑" if i == 0 else str(i + 1), "Small"))
		row.add_child(HexBadge.make(Color(p[1]), String(p[0]).left(1), 22))
		var n := Ui.label(p[0], "Heading")
		n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(n)
		row.add_child(Ui.panel("Pill", Ui.label("Lv %d" % p[3], "MintLabel")))
		row.add_child(Ui.label(Ui.number(p[2]), "Coins"))
		lb.add_child(Ui.panel("Row", row))
	var glass := Ui.panel("Glass", lb)
	glass.custom_minimum_size.x = 300
	var c1 := Ui.vbox(18)
	c1.add_child(glass)

	# 2. pills and chips
	var chips := Ui.hbox(8)
	chips.add_child(Ui.panel("Pill", Ui.label("● LIVE", "MintLabel")))
	chips.add_child(Ui.button("👀 Alice", "Chip"))
	chips.add_child(Ui.button("🤖 Helpdesk", "Chip"))
	c1.add_child(chips)
	var xp := Ui.vbox(4)
	xp.add_child(Ui.label("Lv 3 · Dev · 212 / 400 XP", "Muted"))
	xp.add_child(Ui.xp_bar(0.53))
	c1.add_child(Ui.panel("Card", xp))
	cols.add_child(c1)

	# 3. buttons
	var c2 := Ui.vbox(12)
	c2.add_child(Ui.label("Buttons", "Title"))
	for v: Array in [["🛍️ Shop", "Mint"], ["👏 Clap", "Amber"], ["Close", ""], ["Show everything", "Ghost"],
			["👍 Yes", "Ok"], ["👎 No", "Bad"], ["👋 Say hello", "Pink"], ["Open thread ↗", "Link"]]:
		c2.add_child(Ui.button(v[0], v[1]))
	var dis := Ui.button("Need 40 more coins", "Mint")
	dis.disabled = true
	c2.add_child(dis)
	var tabs := Ui.hbox(4)
	for t: String in ["All", "Wear", "Desk", "Pets"]:
		var b := Ui.button(t, "Tab")
		b.toggle_mode = true
		b.button_pressed = t == "Wear"
		tabs.add_child(b)
	c2.add_child(Ui.panel("Glass", tabs))
	cols.add_child(c2)

	# 4. a sheet: an opened wait
	var sheet_box := Ui.vbox(10)
	var head := Ui.hbox(8)
	var title := Ui.label("Bob asks: can you review the lobby PR?", "Title", true)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(title)
	head.add_child(Ui.button("×", "Close"))
	sheet_box.add_child(head)
	sheet_box.add_child(Ui.label("Tempo → Alice · web · waiting 3 h", "Muted"))
	sheet_box.add_child(Ui.label("The lobby is brighter now. I changed the lamps and the glass. Can you look before the demo at 4?", "", true))
	var reply := Ui.hbox(10)
	for v: Array in [["👍 Yes", "Ok"], ["👎 No", "Bad"], ["✉️ Message", ""]]:
		var b := Ui.button(v[0], v[1])
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		reply.add_child(b)
	sheet_box.add_child(reply)
	var edit := LineEdit.new()
	edit.placeholder_text = "Write a reply (1 to 1,000 characters)"
	sheet_box.add_child(edit)
	var tiles := Ui.hbox(8)
	for t: Array in [["341", "messages"], ["28", "approvals"], ["19", "merges"]]:
		var tv := Ui.vbox(0)
		tv.add_child(Ui.label(t[0], "Big"))
		tv.add_child(Ui.label(t[1], "Small"))
		var tile := Ui.panel("Tile", tv)
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tiles.add_child(tile)
	sheet_box.add_child(tiles)
	var sheet := Ui.panel("Sheet", sheet_box)
	sheet.custom_minimum_size.x = 520
	cols.add_child(sheet)

	for i in 4:
		await process_frame
	if not out.is_empty():
		var img := root.get_texture().get_image()
		img.save_png(out)
		print("gallery: saved ", out, " ", img.get_size())
	quit()
