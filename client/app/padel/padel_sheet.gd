class_name PadelSheet
extends Sheet
## The padel challenge panel (a tap on the court or its sign): your status (the clean-desk rule, your coins), your
## challenges (one to you: accept and play live, or the other's AI; yours: live once accepted, the ghost match once
## it opens), the opponents (🔒 waits on them, 🎾 in a challenge, ✓ clean desk, 💤 away), the bet (5, 10, 20, 40 or 80
## coins each, never more than either has), the pot, and Send. At the end, the practice game (no coins).

var pick := ""
var bet := 20
var _sending := false


func _init() -> void:
	place = Place.CENTER
	width = 460.0
	watch = PackedStringArray(["matches", "scores", "waits", "presence", "people"])
	refresh_every = 15.0


func setup(arg: String) -> void:
	pick = arg


func build() -> void:
	var r := PadelOffice.rules()
	var coin := Ui.coin_symbol()
	var me := OfficeActions.me()
	var my_n := PadelOffice.waits_on(me) if not me.is_empty() else 0
	var my_coins := int(Feed.score(me).get("coins", 0))
	set_titles("🎾  Padel challenge", "")
	body.add_child(Ui.label(WorldWords.of("Clean-desk rule: you can challenge, and be challenged, only while nobody is waiting on you. Winner takes the pot. The loser owes one review of the winner's PR within %dh (+%d %s when done).", [
		int(r.review_owed_hours), int(r.review_reward_coins), coin]), "Muted", true))
	body.add_child(_status(me, my_n, my_coins))
	# your challenges
	var mine := PadelOffice.challenges().filter(func(c: Dictionary) -> bool:
		return not me.is_empty() and (String(c.get("from", "")) == me or String(c.get("to", "")) == me))
	if not mine.is_empty():
		body.add_child(_caption("Your challenges"))
		for c: Dictionary in mine:
			body.add_child(_mine_row(c, me))
	# the opponents: clean desks first, then the richest
	body.add_child(_caption("Pick an opponent"))
	var people := opponents(me)
	if not pick.is_empty() and (not people.has(pick) or PadelOffice.waits_on(pick) > 0 or PadelOffice.busy(pick)):
		pick = ""
	for p: String in people:
		body.add_child(_opponent_row(p))
	if people.is_empty():
		body.add_child(Ui.label("Nobody else plays here yet.", "Muted"))
	# the bet
	body.add_child(_caption("Bet (coins each)"))
	var top := bet_cap(me, pick)
	if bet > top:
		bet = 0
		for b: int in bets():
			if b <= top:
				bet = b
	var bets := Ui.hbox(6)
	for b: int in bets():
		var bb := Ui.button(str(b), "", func() -> void:
			bet = b
			rebuild())
		bb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bb.custom_minimum_size.y = 36
		bb.disabled = b > top
		if b == bet:
			var on := Ui.box(Color(Ui.GOLD, 0.16), 10, Ui.GOLD, 2, Vector4(6, 6, 6, 6))
			bb.add_theme_stylebox_override("normal", on)
			bb.add_theme_stylebox_override("hover", on)
			bb.add_theme_color_override("font_color", Ui.GOLD)
		bets.add_child(bb)
	body.add_child(bets)
	var pot := "Pot %d %s" % [bet * 2, coin]
	if not pick.is_empty():
		pot += " · %s has %s" % [PadelOffice.who(pick), Ui.coins(int(Feed.score(pick).get("coins", 0)))]
	body.add_child(Ui.label(pot + " · the winner takes it all", "Muted"))
	# send
	var can_send := not me.is_empty() and my_n == 0 and not pick.is_empty() and bet > 0 and not PadelOffice.busy(me) \
		and OfficeActions.can("challenge")
	var label := "Send challenge to %s 🎾" % PadelOffice.who(pick) if not pick.is_empty() else \
		("Answer %s first" % PadelOffice.plural(my_n, "wait") if my_n > 0 else "Pick an opponent")
	# the game asked for while the people load (the office's or a club's) waits for them (main.gd): the sheet says so
	if hud != null and hud.game_waits:
		var waits := _note("⏳  " + Hud.GAME_WAITS, false)
		waits.name = "GameWaits"
		footer.add_child(waits)
	var go := Ui.button(label, "", _send)
	go.name = "Send"
	go.custom_minimum_size.y = 46
	go.disabled = not can_send or _sending
	PadelOffice._lime_button(go)
	footer.add_child(go)
	var practice := Ui.button("Practice (no coins): play the computer, two players, or watch a demo ›", "Link", func() -> void:
		_ask_game({"mode": "menu"}))
	practice.name = "Practice"
	footer.add_child(practice)


## The bets the office allows (the reference game's five, within the office's limits).
static func bets() -> Array:
	var r := PadelOffice.rules()
	return PadelOffice.BETS.filter(func(b: int) -> bool: return b >= int(r.stake_min) and b <= int(r.stake_max))


## The most a bet may be: what both players have.
static func bet_cap(me: String, other: String) -> int:
	var mine := int(Feed.score(me).get("coins", 0))
	return mini(mine, int(Feed.score(other).get("coins", 0))) if not other.is_empty() else mine


## Everyone who could be challenged (people, not agents, not the viewer): clean desks first, then the richest.
static func opponents(me: String) -> Array:
	var out: Array = []
	for p: Dictionary in Feed.shown_people():
		var id := String(p.get("id", ""))
		if id != me and String(p.get("kind", "human")) != "agent":
			out.append(id)
	out.sort_custom(func(a: String, b: String) -> bool:
		var wa := PadelOffice.waits_on(a)
		var wb := PadelOffice.waits_on(b)
		if wa != wb:
			return wa < wb
		return int(Feed.score(a).get("coins", 0)) > int(Feed.score(b).get("coins", 0)))
	return out


## An opponent's state: 🔒 waits, 🎾 in a challenge, or ✓ clean desk.
static func opponent_state(p: String) -> String:
	var n := PadelOffice.waits_on(p)
	if n > 0:
		return "🔒 answer %s to unlock" % PadelOffice.plural(n, "wait")
	if PadelOffice.busy(p):
		return "🎾 in a challenge"
	return WorldWords.of("✓ clean desk")


func _caption(text: String) -> Label:
	var l := Ui.label(text.to_upper(), "Caption")
	return l


func _status(me: String, my_n: int, my_coins: int) -> Control:
	if me.is_empty():
		return _note(WorldWords.of("Sign in as a member of this office to play padel for coins. Practice is open to everyone."), false)
	if my_n > 0:
		var b := Ui.button("🔒 Answer %s to unlock padel\nSee what is waiting on you ›" % PadelOffice.plural(my_n, "wait"), "", func() -> void:
			hud.open_panel("waits"))
		b.name = "Locked"
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		var st := Ui.box(Color("3a2a14"), 10, PadelOffice.LOCK, 1, Vector4(12, 8, 12, 8))
		b.add_theme_stylebox_override("normal", st)
		b.add_theme_stylebox_override("hover", Ui.box(Color("4a3416"), 10, PadelOffice.LOCK, 2, Vector4(12, 8, 12, 8)))
		b.add_theme_color_override("font_color", Color("ffd2a1"))
		b.add_theme_color_override("font_hover_color", Color("ffe2bd"))
		return b
	return _note(WorldWords.of("✅ %s · clean desk · %s", [PadelOffice.agent_name(me), Ui.coins(my_coins)]), true)


func _note(text: String, good: bool) -> Control:
	var l := Ui.label(text, "", true)
	l.add_theme_font_override("font", Ui.font(700, true))
	var p := Ui.panel("Row", l)
	p.add_theme_stylebox_override("panel", Ui.box(Color(Ui.MINT, 0.1) if good else Color(1, 1, 1, 0.05), 10,
		Color(Ui.MINT, 0.4) if good else Color(1, 1, 1, 0.12), 1, Vector4(12, 8, 12, 8)))
	return p


func _opponent_row(p: String) -> Control:
	var person := Feed.person(p)
	var locked := PadelOffice.waits_on(p) > 0 or PadelOffice.busy(p)
	var b := Button.new()
	b.name = "Opp_" + p
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size.y = 50
	b.disabled = locked
	var sel := p == pick
	var bg := Color("16213f") if not sel else Color(Ui.CYAN, 0.14)
	var border := Color(1, 1, 1, 0.08) if not sel else Ui.CYAN
	b.add_theme_stylebox_override("normal", Ui.box(bg, 10, border, 2 if sel else 1))
	b.add_theme_stylebox_override("hover", Ui.box(bg.lightened(0.06), 10, Ui.CYAN if not locked else border, 2 if sel else 1))
	b.add_theme_stylebox_override("pressed", Ui.box(bg, 10, Ui.CYAN, 2))
	b.add_theme_stylebox_override("disabled", Ui.box(Color(1, 1, 1, 0.03), 10, Color(1, 1, 1, 0.05), 1))
	b.pressed.connect(func() -> void:
		pick = p
		rebuild())
	var row := Ui.hbox(10)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	row.offset_left = 10
	row.offset_right = -10
	var hexb := HexBadge.make(Ui.colour_of(person), Ui.first_name(person).left(1), 24)
	hexb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hexb.modulate.a = 0.5 if locked else 1.0
	hexb.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(hexb)
	var words := Ui.vbox(0)
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	words.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var n := Ui.label(PadelOffice.agent_name(p), "Heading")
	n.add_theme_font_size_override("font_size", 14)
	words.add_child(n)
	var sub := WorldWords.of("%s's agent · %s", [PadelOffice.who(p), Ui.coins(int(Feed.score(p).get("coins", 0)))])
	if PadelOffice.away(p):
		sub += " · 💤 away"
	words.add_child(Ui.label(sub, "Small"))
	row.add_child(words)
	var st := Ui.label(opponent_state(p), "")
	st.add_theme_font_override("font", Ui.font(750, true))
	st.add_theme_font_size_override("font_size", 12)
	st.add_theme_color_override("font_color", PadelOffice.LOCK if locked else Ui.UP)
	st.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(st)
	for c in [words, n, st]:
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	if locked:
		words.modulate.a = 0.6
	b.add_child(row)
	return b


## A challenge of the viewer's: what it is, and how to play it now.
func _mine_row(c: Dictionary, me: String) -> Control:
	var coin := Ui.coin_symbol()
	var out := String(c.get("from", "")) == me
	var other := String(c.get("to", "")) if out else String(c.get("from", ""))
	var stake := int(c.get("stake", 0))
	var accepted := String(c.get("state", "")) == "accepted"
	var v := Ui.vbox(6)
	var line: String
	var sub := ""
	var buttons: Array = []
	if not out:
		line = "🎾 %s challenged you · %d %s each" % [PadelOffice.who(other), stake, coin]
		if accepted:
			sub = "Accepted: the match is on."
			buttons.append(["🔴 Play live vs %s" % PadelOffice.who(other), "live", c])
			buttons.append([WorldWords.of("or play %s's AI", [PadelOffice.agent_name(other)]), "ai", c])
		else:
			buttons.append(["Accept & play live", "accept", c])
			buttons.append(["Not now", "decline", c])
	else:
		var waited := Feed.now() - Feed.parse_time(String(c.get("at", "")))
		line = WorldWords.of("🎾 You challenged %s (%s) · %d %s each · %s", [PadelOffice.who(other), PadelOffice.agent_name(other),
			stake, coin, "accepted" if accepted else "sent %s ago" % PadelOffice.ago(waited)])
		if PadelOffice.ghost_ok(c):
			sub = WorldWords.of("%s Play %s's AI now: the result counts.", [
				("%s is away." if PadelOffice.away(other) else "%s has not answered.") % PadelOffice.who(other), PadelOffice.agent_name(other)])
			buttons.append(["👻 Ghost match vs %s" % PadelOffice.agent_name(other), "ghost", c])
		elif accepted:
			sub = "%s accepted. Play each other live, each on your own screen:" % PadelOffice.who(other)
			buttons.append(["🔴 Play live vs %s" % PadelOffice.who(other), "live", c])
		else:
			sub = "Ghost match unlocks in %d min if %s does not answer." % [ceili(PadelOffice.ghost_left(c) / 60.0), PadelOffice.who(other)]
	var l := Ui.label(line, "", true)
	l.add_theme_font_override("font", Ui.font(700, true))
	v.add_child(l)
	if not sub.is_empty():
		v.add_child(Ui.label(sub, "Muted", true))
	if not buttons.is_empty():
		var row := Ui.hbox(8)
		for spec: Array in buttons:
			var how := String(spec[1])
			var b := Ui.button(String(spec[0]), "Link" if how == "ai" else ("Ghost" if how == "decline" else ""), func() -> void: _play(spec[2], how))
			b.name = "Do_" + how
			if how == "accept":   # the invite card's lime: the one step that answers
				PadelOffice._lime_button(b)
			elif how == "live":
				var red := Ui.box(Color("c4262e"), 9, Color(0, 0, 0, 0), 0, Vector4(11, 6, 11, 6))
				b.add_theme_stylebox_override("normal", red)
				b.add_theme_stylebox_override("hover", Ui.box(Color("d8343c"), 9, Color(0, 0, 0, 0), 0, Vector4(11, 6, 11, 6)))
				b.add_theme_color_override("font_color", Color.WHITE)
			elif how == "ghost":
				var vio := Ui.box(Color("6b4fd8"), 9, Color(0, 0, 0, 0), 0, Vector4(11, 6, 11, 6))
				b.add_theme_stylebox_override("normal", vio)
				b.add_theme_stylebox_override("hover", Ui.box(Color("7d63e6"), 9, Color(0, 0, 0, 0), 0, Vector4(11, 6, 11, 6)))
				b.add_theme_color_override("font_color", Color.WHITE)
			row.add_child(b)
		v.add_child(row)
	var p := Ui.panel("Row", v)
	p.add_theme_stylebox_override("panel", Ui.box(Color(1, 1, 1, 0.05), 10, Color(1, 1, 1, 0.1), 1, Vector4(12, 9, 12, 9)))
	return p


## Plays (or answers) a challenge: live and AI open the game; accept answers, then plays live; decline answers.
func _play(c: Dictionary, how: String) -> void:
	var me := OfficeActions.me()
	var id := String(c.get("id", ""))
	match how:
		"accept":
			var res: Dictionary = await OfficeActions.send("accept", {"challenge": id})
			if not is_inside_tree():
				return
			if not res.get("ok", false):
				hud.answer(res, "")
				return
			_ask_game(PadelOffice.game_opts(c, me, "live"))
		"decline":
			var res: Dictionary = await OfficeActions.send("decline", {"challenge": id})
			if is_inside_tree():
				hud.answer(res, "Not now: %s hears it." % PadelOffice.who(String(c.get("from", ""))))
		_:
			_ask_game(PadelOffice.game_opts(c, me, how))


## Asks for the game (main.gd's open_padel). The sheet closes first, as it always has, except while the people (the
## office's or a club's: Office.people_in) are not in yet: then the game waits for them, and the sheet stays open to
## say so (Hud.show_game_waits).
func _ask_game(opts: Dictionary) -> void:
	if hud.office == null or hud.office.people_in():
		close()
	hud.padel_requested.emit(opts)


func _send() -> void:
	if _sending or pick.is_empty():
		return
	_sending = true
	var vs := pick
	var stake := bet
	var res: Dictionary = await OfficeActions.send("challenge", {"person": vs, "stake": stake})
	_sending = false
	if not is_inside_tree():
		return
	hud.answer(res, "Challenge sent to %s: %d %s each." % [PadelOffice.who(vs), stake, Ui.coin_symbol()])
	if res.get("ok", false):
		pick = ""
		var office: Office = hud.office
		if office != null and office.characters.has(vs) and office.float_text != null:
			office.float_text.pop(office.characters[vs], "🎾 Challenged!", "%s · %d %s each" % [PadelOffice.who(OfficeActions.me()), stake,
				Ui.coin_symbol()], "up", 2.4)
	rebuild()
