class_name PadelSheet
extends Sheet
## The padel challenge panel (a tap on the court or its sign): the rule's line (the office's clean-desk rule; a club says
## only what counts now: rule_text), your status (the clean-desk rule, your coins), your
## challenges (one to you: accept and play live, or the other's AI; yours: live once accepted, the ghost match once
## it opens), the opponents (🔒 waits on them, 🎾 in a challenge, ✓ clean desk, 💤 away), the bet (5, 10, 20, 40 or 80
## coins each, never more than either has), the pot, and Send. At the end, the practice game (no coins).
## A club has friendly games too (PadelOffice.friendly): the first choice of the bets is none, and it stands where
## either has too few coins for one, so two people who are new can play. There the computer is a button of its own, and
## the panel's main one while nobody else is in the club; somebody alone can invite friends from here too. On a phone
## held sideways it stands beside Send: one under the other, the two left the list a third of the screen.
## Where only one person can be challenged, that one is chosen when the panel opens. The viewer's last result stands
## under their status.

var pick := ""
var bet := 20
var _sending := false
var _sent := false         ## a challenge went out from here: nobody is chosen by itself any more
var _games: BoxContainer   ## Send, and the computer's button (_style)


func _init() -> void:
	place = Place.CENTER
	width = 460.0
	watch = PackedStringArray(["matches", "scores", "waits", "presence", "people"])
	refresh_every = 15.0


func setup(arg: String) -> void:
	pick = arg


func _style() -> void:
	super()
	_games.vertical = not (Layout.phone and Layout.landscape)


func build() -> void:
	var me := OfficeActions.me()
	var my_n := PadelOffice.waits_on(me) if not me.is_empty() else 0
	var my_coins := int(Feed.score(me).get("coins", 0))
	set_titles("🎾  Padel challenge", "")
	var rule := Ui.label("", "Muted", true)   # its words once the bet is known (rule_text)
	rule.name = "Rule"
	body.add_child(rule)
	body.add_child(_status(me, my_n, my_coins))
	var last := last_result(me)
	if not last.is_empty():
		var l := Ui.label(last, "Muted", true)
		l.name = "LastResult"
		body.add_child(l)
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
	if not pick.is_empty() and (not people.has(pick) or not can_play(pick)):
		pick = ""
	if pick.is_empty() and not _sent:
		pick = only_one(me)
	for p: String in people:
		body.add_child(_opponent_row(p))
	var club := WorldWords.is_club()
	if people.is_empty():
		body.add_child(Ui.label("Nobody else is here yet. Play the computer for now." if club else "Nobody else plays here yet.", "Muted", true))
		if club and hud != null and hud.invites():
			var invite := Ui.button("💌  Invite friends", "Ghost", func() -> void: hud.invite_friends())
			invite.name = "Invite"
			body.add_child(invite)
	var friendly := PadelOffice.friendly()
	var top := bet_cap(me, pick)
	if bet > top:
		bet = 0
		for b: int in bets():
			if b <= top:
				bet = b
	rule.text = rule_text(me, my_n, bet, people)
	rule.visible = not rule.text.is_empty()
	if not (club and people.is_empty()):
		_build_bets(top)
	# send
	var can_send := not me.is_empty() and my_n == 0 and not pick.is_empty() and (bet > 0 or friendly) and not PadelOffice.busy(me) \
		and OfficeActions.can("challenge")
	var label := WorldWords.sentence(Hebrew.say("Send challenge to %s 🎾") % WorldWords.name_in(PadelOffice.who(pick))) if not pick.is_empty() else \
		(Hebrew.say("Answer %s first") % PadelOffice.plural(my_n, "wait") if my_n > 0 else "Pick an opponent")
	# the game asked for while the people load (the office's or a club's) waits for them (main.gd): the sheet says so
	if hud != null and hud.game_waits:
		var waits := _note("⏳  " + Hud.GAME_WAITS, false)
		waits.name = "GameWaits"
		footer.add_child(waits)
	_games = BoxContainer.new()
	_games.add_theme_constant_override("separation", 8)
	footer.add_child(_games)
	var go := Ui.button(label, "", _send)
	go.name = "Send"
	go.custom_minimum_size.y = 46
	go.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	go.disabled = not can_send or _sending
	PadelOffice._lime_button(go)
	_games.add_child(go)
	if club:
		go.visible = not people.is_empty()
		var computer := Ui.button("🎮  Play the computer", "Ghost", func() -> void: _ask_game({"mode": "cpu"}))
		computer.name = "Computer"
		computer.custom_minimum_size.y = 42
		computer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if people.is_empty():   # nobody to send a challenge to: this is the game to play now
			PadelOffice._lime_button(computer)
		_games.add_child(computer)
	var practice := Ui.button("Two players on one screen, or watch a game ›" if club else
		"Practice (no coins): play the computer, two players, or watch a demo ›", "Link", func() -> void:
		_ask_game({"mode": "menu"}))
	practice.name = "Practice"
	if Layout.phone:   # its one line is wider than a phone, and made the whole panel so
		practice.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	footer.add_child(practice)


## The bets to pick from, the biggest both can pay chosen, and what it means.
func _build_bets(top: int) -> void:
	body.add_child(_caption("Bet (coins each)"))
	var row := Ui.hbox(6)
	for b: int in bets():
		var bb := Ui.button(str(b) if b > 0 else "Friendly", "", func() -> void:
			bet = b
			rebuild())
		bb.name = "Bet_%d" % b
		bb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bb.custom_minimum_size.y = 36
		bb.disabled = b > top
		if b == bet:
			var on := Ui.box(Color(Ui.GOLD, 0.16), 10, Ui.GOLD, 2, Vector4(6, 6, 6, 6))
			Ui.boxes(bb, on, on)   # one box: the theme's has no room for "Friendly"
			bb.add_theme_color_override("font_color", Ui.GOLD)
		row.add_child(bb)
	body.add_child(row)
	var says := Ui.label(bet_text(bet, pick), "Muted", true)
	says.name = "BetSays"
	body.add_child(says)


## The bets the office allows (the reference game's five, within the office's limits), after none where two people may
## play a friendly game.
static func bets() -> Array:
	var r := PadelOffice.rules()
	var out := PadelOffice.BETS.filter(func(b: int) -> bool: return b >= int(r.stake_min) and b <= int(r.stake_max))
	return [0] + out if PadelOffice.friendly() else out


## The smallest bet of coins.
static func least_bet() -> int:
	for b: int in bets():
		if b > 0:
			return b
	return 0


## What a bet means: its pot and what the other has. Without one (a friendly game, or a club where one of the two has
## too few coins): that nobody pays, and what a bet takes.
static func bet_text(coins: int, other: String) -> String:
	var them := WorldWords.name_in(PadelOffice.who(other)) if not other.is_empty() else ""
	var theirs := int(Feed.score(other).get("coins", 0))
	var friendly := PadelOffice.friendly()
	if coins > 0 or not (friendly or WorldWords.is_club()):
		var pot := Hebrew.say("Pot %d %s") % [coins * 2, Ui.coin_symbol()]
		if not other.is_empty():
			pot += Hebrew.say(" · %s has %s") % [them, Ui.coins(theirs)]
		return WorldWords.sentence(pot + Hebrew.say(" · the winner takes it all"))
	var says := Hebrew.say("A friendly game: nobody pays. ") if friendly else ""
	if int(Feed.score(OfficeActions.me()).get("coins", 0)) < least_bet():
		return says + Hebrew.say("Bets start at %s%s") % [Ui.coins(least_bet()), Hebrew.say(": your activity earns coins.") if WorldWords.is_club() else "."]
	if not other.is_empty() and theirs < least_bet():
		return WorldWords.sentence(says + Hebrew.say("%s has %s, too few for a bet.") % [them, Ui.coins(theirs)])
	return says + Hebrew.say("The result still counts.")


## The most a bet may be: what both players have.
static func bet_cap(me: String, other: String) -> int:
	var mine := maxi(0, int(Feed.score(me).get("coins", 0)))
	return mini(mine, maxi(0, int(Feed.score(other).get("coins", 0)))) if not other.is_empty() else mine


## The line at the panel's top. The office (and any world that is not a club) says its clean-desk rule, all of it. A club
## says only what counts now: while somebody waits on the viewer (`waits`, as the clean-desk rule counts them), whom to
## answer first, which is why Send is locked; else, with a bet of `coins` and somebody to play, what the winner and the
## loser get; else nothing (a friendly game has no pot, and somebody alone plays the computer).
static func rule_text(me: String, waits: int, coins: int, people: Array) -> String:
	if not WorldWords.is_club():
		var r := PadelOffice.rules()
		return WorldWords.of("Clean-desk rule: you can challenge, and be challenged, only while nobody is waiting on you. Winner takes the pot. The loser owes one review of the winner's PR within %dh (+%d %s when done).", [
			int(r.review_owed_hours), int(r.review_reward_coins), Ui.coin_symbol()])
	if waits > 0:
		return WorldWords.sentence(Hebrew.say("Answer %s first, then you can play.") % _askers(me))
	if coins > 0 and not people.is_empty():
		return "Winner takes the pot, and the loser buys the winner a coffee ☕"
	return ""


## Who waits on the viewer, by first name and each once: "Dana", "Dana and Sam", "Dana, Sam and 2 more"; "what is
## waiting on you" where no wait names its asker.
static func _askers(me: String) -> String:
	var names: Array[String] = []
	for w: Dictionary in Hud.waits_on(me):
		var from := String(w.get("from", ""))
		var n := WorldWords.name_in(PadelOffice.who(from)) if not from.is_empty() else ""
		if not n.is_empty() and not names.has(n):
			names.append(n)
	match names.size():
		0:
			return Hebrew.say("what is waiting on you")
		1:
			return names[0]
		2:
			return Hebrew.say("%s and %s") % [names[0], names[1]]
	return Hebrew.say("%s, %s and %d more") % [names[0], names[1], names.size() - 2]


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


## Whether a person can be challenged now: no wait on them (the clean-desk rule), and in no challenge yet.
static func can_play(p: String) -> bool:
	return PadelOffice.waits_on(p) == 0 and not PadelOffice.busy(p)


## The only person whom the viewer can challenge now, or "": nobody, or a choice. A viewer who can challenge nobody (a
## guest, or in a challenge already) has none.
static func only_one(me: String) -> String:
	if me.is_empty() or PadelOffice.busy(me):
		return ""
	var can := opponents(me).filter(can_play)
	return can[0] if can.size() == 1 else ""


## The viewer's last match here, in one line: "Your last match: you beat Bo 7-5 · 4 min ago". "" before the first.
static func last_result(me: String) -> String:
	for r: Variant in (PadelOffice.matches().get("results", []) as Array):
		if typeof(r) != TYPE_DICTIONARY or me.is_empty():
			continue
		var won := String((r as Dictionary).get("winner", "")) == me
		if not won and String((r as Dictionary).get("loser", "")) != me:
			continue
		var other := WorldWords.name_in(PadelOffice.who(String((r as Dictionary).get("loser" if won else "winner", ""))))
		var score := String((r as Dictionary).get("score", ""))
		return WorldWords.sentence(("Your last match: you beat %s%s · %s" if won else "Your last match: %s beat you%s · %s") % [other,
			" " + score if not score.is_empty() else "", PadelOffice.when(Feed.now() - Feed.parse_time(String((r as Dictionary).get("at", ""))))])
	return ""


## The whole minutes until the ghost match of the viewer's own challenge opens, as the other's card says them (PadelOffice's
## invite: "After 3 min"): rounded up, at least 1, and never more than the rule's minutes (a challenge's time comes from
## the server, and may be a moment ahead of this device's clock).
static func ghost_minutes(c: Dictionary) -> int:
	return clampi(ceili(PadelOffice.ghost_left(c) / 60.0), 1, maxi(1, int(PadelOffice.rules().ghost_after_minutes)))


## An opponent's state: 🔒 waits, 🎾 in a challenge, too few coins (in a club without friendly games), or ✓ clean desk.
static func opponent_state(p: String) -> String:
	var n := PadelOffice.waits_on(p)
	if n > 0:
		return Hebrew.say("🔒 answer %s to unlock") % PadelOffice.plural(n, "wait")
	if PadelOffice.busy(p):
		return Hebrew.say("🎾 in a challenge")
	if too_poor(p):
		return Hebrew.say("too few coins for a bet")
	return WorldWords.of("✓ clean desk")


## Whether a person of a club cannot pay the smallest bet, where a game has one always (no friendly games).
static func too_poor(p: String) -> bool:
	return WorldWords.is_club() and not PadelOffice.friendly() and int(Feed.score(p).get("coins", 0)) < least_bet()


func _caption(text: String) -> Label:
	var l := Ui.label(Hebrew.say(text).to_upper(), "Caption")
	return l


func _status(me: String, my_n: int, my_coins: int) -> Control:
	if me.is_empty():
		return _note(WorldWords.of("Sign in as a member of this office to play padel for coins. Practice is open to everyone."), false)
	if my_n > 0:
		var b := Ui.button(Hebrew.say("🔒 Answer %s to unlock padel\nSee what is waiting on you ›") % PadelOffice.plural(my_n, "wait"), "", func() -> void:
			hud.open_panel("waits"))
		b.name = "Locked"
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		Ui.boxes(b, Ui.box(Color("3a2a14"), 10, PadelOffice.LOCK, 1, Vector4(12, 8, 12, 8)),
			Ui.box(Color("4a3416"), 10, PadelOffice.LOCK, 2, Vector4(12, 8, 12, 8)))
		b.add_theme_color_override("font_color", Color("ffd2a1"))
		b.add_theme_color_override("font_hover_color", Color("ffe2bd"))
		return b
	return _note(WorldWords.of("✅ %s · clean desk · %s", [WorldWords.name_in(PadelOffice.agent_name(me)), Ui.coins(my_coins)]), true)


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
	var sub := WorldWords.of("%s's agent · %s", [WorldWords.name_in(PadelOffice.who(p)), Ui.coins(int(Feed.score(p).get("coins", 0)))])
	if PadelOffice.away(p):
		sub += Hebrew.say(" · 💤 away")
	words.add_child(Ui.label(sub, "Small"))
	row.add_child(words)
	var st := Ui.label(opponent_state(p), "")
	st.add_theme_font_override("font", Ui.font(750, true))
	st.add_theme_font_size_override("font_size", 12)
	st.add_theme_color_override("font_color", PadelOffice.LOCK if locked else (Ui.MUTED if too_poor(p) else Ui.UP))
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
	var out := String(c.get("from", "")) == me
	var other := String(c.get("to", "")) if out else String(c.get("from", ""))
	var stake := PadelOffice.stake_text(int(c.get("stake", 0)))
	var accepted := String(c.get("state", "")) == "accepted"
	var v := Ui.vbox(6)
	var line: String
	var sub := ""
	var buttons: Array = []
	if not out:
		line = WorldWords.sentence(Hebrew.say("🎾 %s challenged you · %s") % [WorldWords.name_in(PadelOffice.who(other)), stake])
		if accepted:
			sub = "Accepted: the match is on."
			buttons.append([WorldWords.sentence(Hebrew.say("🔴 Play live vs %s") % WorldWords.name_in(PadelOffice.who(other))), "live", c])
			buttons.append([WorldWords.of("or play %s's AI", [WorldWords.name_in(PadelOffice.agent_name(other))]), "ai", c])
		else:
			buttons.append(["Accept & play live", "accept", c])
			buttons.append(["Not now", "decline", c])
	else:
		var waited := Feed.now() - Feed.parse_time(String(c.get("at", "")))
		var state := Hebrew.pick("accepted", "אושר") if accepted else Hebrew.say("sent ") + PadelOffice.when(waited)
		if PadelOffice.agent_name(other) == PadelOffice.who(other):   # no agent of their own yet: one name
			line = WorldWords.sentence(Hebrew.say("🎾 You challenged %s · %s · %s") % [WorldWords.name_in(PadelOffice.who(other)), stake, state])
		else:
			line = WorldWords.of("🎾 You challenged %s (%s) · %s · %s", [WorldWords.name_in(PadelOffice.who(other)),
				WorldWords.name_in(PadelOffice.agent_name(other)), stake, state])
		if PadelOffice.ghost_ok(c):
			sub = WorldWords.of("%s Play %s's AI now: the result counts.", [
				("%s is away." if PadelOffice.away(other) else "%s has not answered.") % WorldWords.name_in(PadelOffice.who(other)), WorldWords.name_in(PadelOffice.agent_name(other))])
			buttons.append([WorldWords.sentence(Hebrew.say("👻 Ghost match vs %s") % WorldWords.name_in(PadelOffice.agent_name(other))), "ghost", c])
		elif accepted:
			sub = WorldWords.sentence(Hebrew.say("%s accepted. Play each other live, each on your own screen:") % WorldWords.name_in(PadelOffice.who(other)))
			buttons.append([WorldWords.sentence(Hebrew.say("🔴 Play live vs %s") % WorldWords.name_in(PadelOffice.who(other))), "live", c])
		else:
			sub = WorldWords.of("No answer from %s in %d min? Then you can play %s's AI in a ghost match: the result counts.", [
				WorldWords.name_in(PadelOffice.who(other)), ghost_minutes(c), WorldWords.name_in(PadelOffice.agent_name(other))])
	var l := Ui.label(line, "", true)
	l.add_theme_font_override("font", Ui.font(700, true))
	v.add_child(l)
	if not sub.is_empty():
		v.add_child(Ui.label(sub, "Muted", true))
	if not buttons.is_empty():
		var row := HFlowContainer.new()   # two that do not fit beside each other (a small phone, a long name) go on two lines
		row.add_theme_constant_override("h_separation", 8)
		row.add_theme_constant_override("v_separation", 6)
		for spec: Array in buttons:
			var how := String(spec[1])
			var b := Ui.button(String(spec[0]), "Link" if how == "ai" else ("Ghost" if how == "decline" else ""), func() -> void: _play(spec[2], how))
			b.name = "Do_" + how
			if how == "accept":   # the invite card's lime: the one step that answers
				PadelOffice._lime_button(b)
			elif how == "live":
				Ui.boxes(b, Ui.box(Color("c4262e"), 9, Color(0, 0, 0, 0), 0, Vector4(11, 6, 11, 6)),
					Ui.box(Color("d8343c"), 9, Color(0, 0, 0, 0), 0, Vector4(11, 6, 11, 6)))
				b.add_theme_color_override("font_color", Color.WHITE)
			elif how == "ghost":
				Ui.boxes(b, Ui.box(Color("6b4fd8"), 9, Color(0, 0, 0, 0), 0, Vector4(11, 6, 11, 6)),
					Ui.box(Color("7d63e6"), 9, Color(0, 0, 0, 0), 0, Vector4(11, 6, 11, 6)))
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
				hud.answer(res, WorldWords.sentence(Hebrew.say("Not now: %s hears it.") % WorldWords.name_in(PadelOffice.who(String(c.get("from", ""))))))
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
	var what := PadelOffice.stake_text(stake)
	hud.answer(res, WorldWords.sentence(Hebrew.say("Challenge sent to %s: %s.") % [WorldWords.name_in(PadelOffice.who(vs)), what]))
	if res.get("ok", false):
		pick = ""
		_sent = true
		var office: Office = hud.office
		if office != null and office.characters.has(vs) and office.float_text != null:
			office.float_text.pop(office.characters[vs], "🎾 Challenged!", WorldWords.sentence("%s · %s" % [WorldWords.name_in(PadelOffice.who(OfficeActions.me())), what]), "up", 2.4)
	rebuild()
