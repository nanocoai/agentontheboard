class_name PersonCard
extends Sheet
## A person's card: who they are (an agent says whose it is; their wing, when the office's layout lists it), their
## level and XP to the next level, what they are doing, their coins and where the coins came from ("why?"), their last
## five lines of history, who waits on them, and buttons: follow them with the camera, open the shop, say hello
## (someone new), see the score (your own card). At its foot a message to them, where the office offers it
## (MessageBar).
## Opening a card makes the person wave.

var person := ""
var _why := false
var _held := false   ## a rebuild waits while someone writes a message here: it comes when the focus leaves the box


func _init() -> void:
	place = Place.LEFT
	phone_style = PhoneStyle.BOTTOM
	width = 350.0
	watch = PackedStringArray(["scores", "people", "presence", "waits", "viewer", "shop", "activity"])


func setup(arg: String) -> void:
	person = arg
	MessageBar.opened(hud, arg)


## The card is built again when the feed changes, but not under the fingers of someone writing a message on it (the
## box, and a phone's keyboard, would close): then once the focus leaves the box (MessageBar.typing_ended).
func rebuild() -> void:
	if MessageBar.typing_in(self):
		_held = true
		return
	_rebuild_now()


## Built again now, also while a message is being written (its text stays in the person's draft).
func _rebuild_now() -> void:
	_held = false
	super.rebuild()


func build() -> void:
	var p := Feed.person(person)
	if p.is_empty():
		set_titles("Not here", WorldWords.of("This person left the office."))
		return
	var me := OfficeActions.me()
	var s := Feed.score(person)
	var lvl: Dictionary = s.get("level", {})
	var owner := String(p.get("owner", ""))
	var kind_line := WorldWords.of("%s's agent", [WorldWords.name_in(Words.name_of(owner))]) if String(p.get("kind", "")) == "agent" and not owner.is_empty() \
		else (WorldWords.of("Agent") if String(p.get("kind", "")) == "agent" else "")
	set_titles("", "")
	# header: badge, name, level
	var top := Ui.hbox(12)
	top.add_child(HexBadge.make(Ui.colour_of(p), Ui.first_name(p).left(1), 46, true))
	var names := Ui.vbox(2)
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var n := Ui.label(WorldWords.sentence(WorldWords.name_in(String(p.get("name", person))) + Hebrew.say("  (you)")) if person == me else String(p.get("name", person)), "Title")
	n.add_theme_font_size_override("font_size", 19)
	n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	names.add_child(n)
	var sub := PackedStringArray()
	if not kind_line.is_empty():
		sub.append(kind_line)
	var wing := Words.wing_name(String(p.get("wing", "")))
	if not wing.is_empty():
		sub.append(WorldWords.name_in(wing))
	sub.append(Hebrew.say("Lv %d · %s") % [int(lvl.get("n", 1)), WorldWords.name_in(Hebrew.say(String(lvl.get("name", ""))))])
	if not String(p.get("title", "")).is_empty():
		sub.append(String(p.get("title", "")))
	names.add_child(Ui.label(WorldWords.sentence(" · ".join(sub)), "MintLabel", true))
	top.add_child(names)
	head.add_child(top)
	var tag := String(p.get("tagline", (p.get("avatar", {}) as Dictionary).get("tagline", "")))
	if not tag.is_empty():
		var tl := Ui.label("“%s”" % tag, "Muted", true)
		tl.add_theme_font_override("font", Ui.font(500))
		body.add_child(tl)
	# what they are doing
	var pr := Feed.presence(person)
	var state := String(pr.get("state", "around"))
	var says := {"working": WorldWords.of("Working"), "around": "Around", "away": Hebrew.pick("Away", "בהפסקה"), "offline": "Offline"}
	var doing := String(pr.get("activity", ""))
	var task := String((pr.get("task", {}) as Dictionary).get("title", "")) if typeof(pr.get("task")) == TYPE_DICTIONARY else ""
	var dot := Ui.label("●", "MintLabel" if state == "working" else "Small")
	if state == "around":
		dot.add_theme_color_override("font_color", Ui.GOLD)
	var pres := Ui.label(WorldWords.sentence(Hebrew.say(String(says.get(state, "Around"))) + ((" · " + doing) if not doing.is_empty() else "") \
		+ ((Hebrew.say(" · on: ") + task) if not task.is_empty() else "")), "", true)
	pres.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	pres.add_theme_font_size_override("font_size", 13)
	var prow := Ui.hbox(6)
	prow.add_child(dot)
	prow.add_child(pres)
	body.add_child(prow)
	# in a living club (the padel club's life; never the office): how sharp practice keeps them (ClubLife)
	var sharp := ClubLife.card_line(person)
	if not sharp.is_empty():
		var sl := Ui.label(sharp, "Muted", true)
		sl.name = "Sharpness"
		sl.add_theme_font_size_override("font_size", 13)
		body.add_child(sl)
	# XP
	var xp := int(s.get("xp", 0))
	var next: Variant = lvl.get("next_xp")
	var xp_line := Hebrew.say("%s XP") % Ui.number(xp)
	if next != null and int(next) > xp:
		var next_name := Hebrew.say(_level_name(int(lvl.get("n", 1)) + 1))
		xp_line = WorldWords.sentence(xp_line + Hebrew.say(" · %s to %s") % [Ui.number(int(next) - xp), WorldWords.name_in(next_name) if not next_name.is_empty() else Hebrew.say("the next level")])
	elif next == null:
		xp_line += Hebrew.say(" · top level")
	var xv := Ui.vbox(5)
	xv.add_child(Ui.label(xp_line, "Muted"))
	xv.add_child(Ui.xp_bar(float(lvl.get("progress", 0.0)), 9))
	body.add_child(xv)
	# coins and why
	var coins := int(s.get("coins", 0))
	var crow := Ui.hbox(8)
	var cl := Ui.label(Ui.coins(coins) + Hebrew.say(" coins"), "Coins")
	cl.add_theme_font_size_override("font_size", 17)
	crow.add_child(cl)
	crow.add_child(Ui.spacer())
	crow.add_child(Ui.button("why?" if not _why else "hide", "Link", func() -> void:
		_why = not _why
		_rebuild_now()))
	body.add_child(crow)
	if _why:
		body.add_child(_breakdown(s))
	# one-of-one cards (an agent shows its owner's) and the focus room they bring
	var cards_of := owner if String(p.get("kind", "")) == "agent" and not owner.is_empty() else person
	var cards := cards_of_person(cards_of)
	if not cards.is_empty():
		var flow := HFlowContainer.new()
		flow.add_theme_constant_override("h_separation", 5)
		flow.add_theme_constant_override("v_separation", 5)
		for c: Dictionary in cards:
			var chip := Ui.label(WorldWords.sentence("%s %s%s" % [Words.cards_icon(), WorldWords.name_in(String(c.get("name", c.get("id", "")))), ("  " + String(c.get("number", ""))) if c.has("number") else ""]), "Small")
			flow.add_child(Ui.panel("Pill", chip))
		body.add_child(flow)
		var progress := card_progress(cards_of, cards.size(), cards_of == me)
		if not progress.is_empty():
			body.add_child(Ui.label(progress, "MintLabel", true))
	# history
	var hist: Array = s.get("history", [])
	if not hist.is_empty():
		body.add_child(Sheet.caption("Lately"))
		for h: Dictionary in hist.slice(0, 5):
			body.add_child(_history_line(h))
	# waits (an agent's whole name, however long: the line wraps inside the card, as every line with a name does)
	var on := Hud.waits_on(person).size() + (ProofWaits.to_approve().size() if person == me else 0)
	var who := "you" if person == me else WorldWords.name_in(Words.name_of(person))
	var mine := Hebrew.enabled and person == me
	if on == 0:
		var free := Hebrew.say("✅  Nobody is waiting on you.") if mine else Hebrew.say("✅  Nobody is waiting on %s") % who
		body.add_child(Ui.label(WorldWords.sentence(free), "MintLabel", true))
	else:
		var summary := Hebrew.say("⏳  %d waiting on you · see them ›") % on if mine else Hebrew.say("⏳  %d waiting on %s · see them ›") % [on, who]
		var b := Ui.button(WorldWords.sentence(summary), "Ghost", func() -> void: hud.open_panel("waits", person))
		b.add_theme_color_override("font_color", Ui.GOLD)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		body.add_child(b)
	# buttons
	var row := Ui.hbox(6)
	var follow := Ui.button("🎥 Follow", "", func() -> void:
		var c: Node3D = hud.office.characters.get(person) if hud.office != null else null
		if c != null:
			hud.office.camera_rig.follow(c)
			close())
	follow.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(follow)
	if bool((Feed.office().get("features", {}) as Dictionary).get("shop", true)):
		var shop := Ui.button("🛍️ Shop", "Mint", func() -> void: hud.open_panel("shop", person))
		shop.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(shop)
	body.add_child(row)
	# the score, as the web's card: anyone's Paid and Not paid; your own also Ask why, where the score has it
	var own := person == me
	var sc := Ui.button("📜 " + ScorePanel.button_words("" if own else WorldWords.name_in(Ui.first_name(p))), "Ghost",
		func() -> void: hud.open_panel("score", "" if own else person))
	sc.name = "ScoreButton"
	sc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART   # a first name of one long word
	body.add_child(sc)
	var row2 := Ui.hbox(6)
	if not own and HelloSheet.is_new(p) and OfficeActions.can("hello") and not me.is_empty():
		var hb := Ui.button("👋 Say hello", "Pink", func() -> void: hud.open_panel("hello", person))
		hb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row2.add_child(hb)
	var rules := Ui.button("❓ How coins work", "Ghost", func() -> void: hud.open_panel("rules"))
	rules.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row2.add_child(rules)
	body.add_child(row2)
	# a message to them, where the office offers it: at the card's foot, which takes its new height with each step
	if MessageBar.can_message(person):
		var bar := MessageBar.make(hud, person)
		bar.typing_ended.connect(func() -> void:
			if _held:
				rebuild.call_deferred())
		footer.add_child(bar)
		bar.drawn.connect(func() -> void: _fit.call_deferred())   # after its first drawing: rebuild fits that one


## The one-of-one cards this person owns, in the collection's order.
static func cards_of_person(id: String) -> Array:
	var out := []
	var col: Variant = Feed.snapshot.get("collectibles")
	if id.is_empty() or typeof(col) != TYPE_DICTIONARY:
		return out
	for c: Variant in (col as Dictionary).get("cards", []):
		if c is Dictionary and String((c as Dictionary).get("owner", "")) == id:
			out.append(c)
	return out


## Where this person's cards stand on the way to a focus room of their own (the office's room_for_cards; "" when
## the office has no such rule): "🃏 2 of 3 cards · 1 more for a focus room of their own", "… Focus Room 2 is
## theirs for good", or waiting for the next free room. The cards go by the office's name and sign for them.
static func card_progress(id: String, n: int, you: bool) -> String:
	var col: Variant = Feed.snapshot.get("collectibles")
	var need := int(((col as Dictionary).get("rules", {}) as Dictionary).get("room_for_cards", 0)) if typeof(col) == TYPE_DICTIONARY else 0
	if need <= 0:
		return ""
	var whose := "yours" if you else "theirs"
	var head := "%s %d of %d %s" % [Words.cards_icon(), n, need, WorldWords.name_in(Words.cards_name())]
	var k := 0
	for r: Variant in Feed.snapshot.get("rooms", []):
		if not r is Dictionary or not String((r as Dictionary).get("id", "")).begins_with("focus"):
			continue
		k += 1
		if String((r as Dictionary).get("holder", "")) == id and (r as Dictionary).get("permanent", false):
			var num := String((r as Dictionary).get("id", "")).get_slice("_", 1).to_int()   # focus_2: Focus Room 2
			return WorldWords.sentence("%s · Focus Room %d is %s for good" % [head, num if num > 0 else k, whose])
	if n >= need:
		return WorldWords.sentence("%s · the next focus room that frees up is %s, for good" % [head, whose])
	return WorldWords.sentence("%s · %d more for a focus room of %s own" % [head, need - n, "your" if you else "their"])


func _breakdown(s: Dictionary) -> Control:
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 16)
	g.add_theme_constant_override("v_separation", 4)
	var rank := Leaderboard.ranking().find(person) + 1
	var rows := [[WorldWords.of("Earned with work"), "+" + Ui.number(int(s.get("earned", 0))), Ui.UP],
		["Lost while others waited", "−" + Ui.number(absi(int(s.get("penalties", 0)))), Color("ff6b81")],
		["Gifts", "+" + Ui.number(int(s.get("gifts", 0))), Color("d4a8ff")],
		["Spent", "−" + Ui.number(absi(int(s.get("spent", 0)))), Ui.MUTED],
		["Rank", Hebrew.say("#%d of %d") % [rank, Leaderboard.ranking().size()] if rank > 0 else "—", Ui.BODY]]
	for r: Array in rows:
		g.add_child(Ui.label(r[0], "Muted"))
		var v := Ui.label(r[1], "Coins")
		v.add_theme_color_override("font_color", r[2])
		v.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		g.add_child(v)
	return Ui.panel("Card", g)


static func history_line(h: Dictionary) -> Control:
	var row := Ui.hbox(8)
	var coins := int(h.get("coins", 0))
	var xp := int(h.get("xp", 0))
	var amount := ("%s %s" % [Ui.signed(coins), Ui.coin_symbol()]) if coins != 0 else (Hebrew.say("%s XP") % Ui.signed(xp))
	var a := Ui.label(amount, "Coins")
	a.add_theme_font_size_override("font_size", 13)
	a.custom_minimum_size.x = 64
	a.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var gift := String(h.get("rule", "")) in Ticker.GIFT_RULES
	a.add_theme_color_override("font_color", Color("d4a8ff") if gift else (Ui.UP if coins + xp >= 0 else Color("ff6b81")))
	row.add_child(a)
	var text := String(h.get("text", "")) if not h.get("redacted", false) else WorldWords.of("Private work")
	if text.is_empty():
		text = String(h.get("rule", "")).replace("_", " ").capitalize()
	if h.get("rule", "") == "buy_squishy":
		text = Hebrew.say(text)
	var t := Ui.label(WorldWords.sentence(text + (Hebrew.say("  (still open)") if h.get("open", false) else "")), "", true)
	t.add_theme_font_size_override("font_size", 13)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(t)
	row.add_child(Ui.label(Words.since(String(h.get("at", ""))), "Small"))
	return row


func _history_line(h: Dictionary) -> Control:
	return PersonCard.history_line(h)


static func _level_name(n: int) -> String:
	var levels: Array = Feed.office().get("levels", [])
	return String((levels[n - 1] as Dictionary).get("name", "")) if n >= 1 and n <= levels.size() else ""
