class_name PersonCard
extends Sheet
## A person's card: who they are (an agent says whose it is), their level and XP to the next level, what they are
## doing, their coins and where the coins came from ("why?"), their last five lines of history, who waits on them,
## and buttons: follow them with the camera, open the shop, say hello (someone new), see the score (your own card).
## Opening a card makes the person wave.

const MAX_MSG_CHARS := 1000

var person := ""
var _why := false
var _msg_draft := ""
var _msg_sending := false
var _msg_editing := false


func rebuild() -> void:
	if _msg_editing:
		return
	super.rebuild()


func _init() -> void:
	place = Place.LEFT
	phone_style = PhoneStyle.BOTTOM
	width = 350.0
	watch = PackedStringArray(["scores", "people", "presence", "waits", "viewer", "shop"])


func setup(arg: String) -> void:
	person = arg


func build() -> void:
	var p := Feed.person(person)
	if p.is_empty():
		set_titles("Not here", "This person left the office.")
		return
	var me := OfficeActions.me()
	var s := Feed.score(person)
	var lvl: Dictionary = s.get("level", {})
	var owner := String(p.get("owner", ""))
	var kind_line := "%s's agent" % Words.name_of(owner) if String(p.get("kind", "")) == "agent" and not owner.is_empty() \
		else ("Agent" if String(p.get("kind", "")) == "agent" else "")
	set_titles("", "")
	# header: badge, name, level
	var top := Ui.hbox(12)
	top.add_child(HexBadge.make(Ui.colour_of(p), Ui.first_name(p).left(1), 46, true))
	var names := Ui.vbox(2)
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var n := Ui.label(String(p.get("name", person)) + ("  (you)" if person == me else ""), "Title")
	n.add_theme_font_size_override("font_size", 19)
	n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	names.add_child(n)
	var sub := PackedStringArray()
	if not kind_line.is_empty():
		sub.append(kind_line)
	sub.append("Lv %d · %s" % [int(lvl.get("n", 1)), String(lvl.get("name", ""))])
	if not String(p.get("title", "")).is_empty():
		sub.append(String(p.get("title", "")))
	names.add_child(Ui.label(" · ".join(sub), "MintLabel", true))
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
	var says := {"working": "Working", "around": "Around", "away": "Away", "offline": "Offline"}
	var doing := String(pr.get("activity", ""))
	var task := String((pr.get("task", {}) as Dictionary).get("title", "")) if typeof(pr.get("task")) == TYPE_DICTIONARY else ""
	var dot := Ui.label("●", "MintLabel" if state == "working" else "Small")
	if state == "around":
		dot.add_theme_color_override("font_color", Ui.GOLD)
	var pres := Ui.label(String(says.get(state, "Around")) + ((" · " + doing) if not doing.is_empty() else "") \
		+ ((" · on: " + task) if not task.is_empty() else ""), "", true)
	pres.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	pres.add_theme_font_size_override("font_size", 13)
	var prow := Ui.hbox(6)
	prow.add_child(dot)
	prow.add_child(pres)
	body.add_child(prow)
	# XP
	var xp := int(s.get("xp", 0))
	var next: Variant = lvl.get("next_xp")
	var xp_line := "%s XP" % Ui.number(xp)
	if next != null and int(next) > xp:
		var next_name := _level_name(int(lvl.get("n", 1)) + 1)
		xp_line += " · %s to %s" % [Ui.number(int(next) - xp), next_name if not next_name.is_empty() else "the next level"]
	elif next == null:
		xp_line += " · top level"
	var xv := Ui.vbox(5)
	xv.add_child(Ui.label(xp_line, "Muted"))
	xv.add_child(Ui.xp_bar(float(lvl.get("progress", 0.0)), 9))
	body.add_child(xv)
	# coins and why
	var coins := int(s.get("coins", 0))
	var crow := Ui.hbox(8)
	var cl := Ui.label(Ui.coins(coins) + " coins", "Coins")
	cl.add_theme_font_size_override("font_size", 17)
	crow.add_child(cl)
	crow.add_child(Ui.spacer())
	crow.add_child(Ui.button("why?" if not _why else "hide", "Link", func() -> void:
		_why = not _why
		rebuild()))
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
			var chip := Ui.label("%s %s%s" % [Words.cards_icon(), String(c.get("name", c.get("id", ""))), ("  " + String(c.get("number", ""))) if c.has("number") else ""], "Small")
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
	# waits
	var on := Hud.waits_on(person)
	var who := "you" if person == me else Words.name_of(person)
	if on.is_empty():
		body.add_child(Ui.label("✅  Nobody is waiting on %s" % who, "MintLabel"))
	else:
		var b := Ui.button("⏳  %d waiting on %s · see them ›" % [on.size(), who], "Ghost", func() -> void: hud.open_panel("waits", person))
		b.add_theme_color_override("font_color", Ui.GOLD)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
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
	# the score, as the web's card: anyone's Paid and Not paid; your own also Ask why
	var own := person == me
	var sc := Ui.button("📜 My score: paid · not paid · ask why" if own else "📜 %s's score: paid · not paid" % Ui.first_name(p),
		"Ghost", func() -> void: hud.open_panel("score", "" if own else person))
	sc.name = "ScoreButton"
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
	if not own and OfficeActions.can("message") and not me.is_empty():
		_message_box(p)


func _message_box(p: Dictionary) -> void:
	var target_name := Ui.first_name(p)
	footer.add_child(Ui.label("💬  Message %s" % target_name, "Muted"))
	var row := Ui.hbox(8)
	var e := LineEdit.new()
	e.name = "MessageInput"
	e.placeholder_text = "Write a message to %s…" % target_name
	e.max_length = MAX_MSG_CHARS
	e.text = _msg_draft
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	e.text_changed.connect(func(t: String) -> void: _msg_draft = t)
	e.focus_entered.connect(func() -> void: _msg_editing = true)
	e.focus_exited.connect(func() -> void: _msg_editing = false)
	row.add_child(e)
	var send := Ui.button("Send", "Mint")
	send.name = "MessageSend"
	var go := func() -> void:
		var text := e.text.strip_edges()
		if text.is_empty() or _msg_sending:
			return
		_msg_sending = true
		send.disabled = true
		e.editable = false
		var res: Dictionary = await OfficeActions.send("message", {"person": person, "text": text})
		_msg_sending = false
		if not is_inside_tree():
			return
		send.disabled = false
		e.editable = true
		if res.get("ok", false):
			_msg_draft = ""
			e.text = ""
			_msg_editing = false
			e.release_focus()
		hud.answer(res, "Sent 💬 to %s." % target_name)
	send.pressed.connect(go)
	e.text_submitted.connect(func(_t: String) -> void: go.call())
	row.add_child(send)
	footer.add_child(row)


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
	var head := "%s %d of %d %s" % [Words.cards_icon(), n, need, Words.cards_name()]
	var k := 0
	for r: Variant in Feed.snapshot.get("rooms", []):
		if not r is Dictionary or not String((r as Dictionary).get("id", "")).begins_with("focus"):
			continue
		k += 1
		if String((r as Dictionary).get("holder", "")) == id and (r as Dictionary).get("permanent", false):
			var num := String((r as Dictionary).get("id", "")).get_slice("_", 1).to_int()   # focus_2: Focus Room 2
			return "%s · Focus Room %d is %s for good" % [head, num if num > 0 else k, whose]
	if n >= need:
		return "%s · the next focus room that frees up is %s, for good" % [head, whose]
	return "%s · %d more for a focus room of %s own" % [head, need - n, "your" if you else "their"]


func _breakdown(s: Dictionary) -> Control:
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 16)
	g.add_theme_constant_override("v_separation", 4)
	var rank := Leaderboard.ranking().find(person) + 1
	var rows := [["Earned with work", "+" + Ui.number(int(s.get("earned", 0))), Ui.UP],
		["Lost while others waited", "−" + Ui.number(absi(int(s.get("penalties", 0)))), Color("ff6b81")],
		["Gifts", "+" + Ui.number(int(s.get("gifts", 0))), Color("d4a8ff")],
		["Spent", "−" + Ui.number(absi(int(s.get("spent", 0)))), Ui.MUTED],
		["Rank", "#%d of %d" % [rank, Leaderboard.ranking().size()] if rank > 0 else "—", Ui.BODY]]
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
	var amount := ("%s %s" % [Ui.signed(coins), Ui.coin_symbol()]) if coins != 0 else ("%s XP" % Ui.signed(xp))
	var a := Ui.label(amount, "Coins")
	a.add_theme_font_size_override("font_size", 13)
	a.custom_minimum_size.x = 64
	a.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var gift := String(h.get("rule", "")) in Ticker.GIFT_RULES
	a.add_theme_color_override("font_color", Color("d4a8ff") if gift else (Ui.UP if coins + xp >= 0 else Color("ff6b81")))
	row.add_child(a)
	var text := String(h.get("text", "")) if not h.get("redacted", false) else "Private work"
	if text.is_empty():
		text = String(h.get("rule", "")).replace("_", " ").capitalize()
	var t := Ui.label(text + ("  (still open)" if h.get("open", false) else ""), "", true)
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
