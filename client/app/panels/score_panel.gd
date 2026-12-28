class_name ScorePanel
extends Sheet
## A person's score, as the web's "📜 My score": Paid (every line, open waits marked), Not paid (this week's work
## that earned nothing, and why), How coins work, and Ask why: the signed-in person asks about their own coins and
## XP, and the office answers from their data and its rules (300 characters, a few questions a day). Anyone can
## read another person's Paid and Not paid; only the person can ask about their own score.
## open_panel("score", arg): arg is "", a tab ("paid", "np", "how", "ask"), a person, or "<person>:<tab>".

const TABS := [["paid", "Paid"], ["np", "Not paid"], ["how", "How coins work"], ["ask", "Ask why"]]
const MAX_Q := 300
const PER_DAY := 5   ## when the feed does not say (asks_left)
const SENT := "⏳ Sent. The answer shows here in a minute or two."
const PLACEHOLDER := "Why didn't my merge of #123 pay?"

## Questions sent from this app that the feed does not show yet: {person, question, at}. Kept across panels, so
## closing the panel does not lose the "Sent" line.
static var _sent: Array = []

var person := ""
var _tab := "paid"
var _draft := ""
var _typing := false
var _stale := false
var _sending := false


func _init() -> void:
	place = Place.CENTER
	width = 600.0
	title = "My score"
	watch = PackedStringArray(["scores"])


## The tabs this office has: all four in an office (one that turns Ask why off still shows the tab, which says so); a
## sport world has Ask why only where it takes questions (has_ask_why).
static func shown_tabs() -> Array:
	var ask := has_ask_why()
	return TABS.filter(func(t: Array) -> bool: return ask or t[0] != "ask")


## True where the score has its Ask why tab: always in an office; in a sport world only where the club turns it on
## (office.features.ask_why: off by default, as the server's answers speak of work), as a client hides what is off.
static func has_ask_why() -> bool:
	return not WorldWords.is_club() or bool((Feed.office().get("features", {}) as Dictionary).get("ask_why", true))


## What the score holds, as the office's buttons name it: Ask why too where the score has the tab.
static func holds() -> String:
	return "paid · not paid · ask why" if has_ask_why() else "paid · not paid"


## The words of the buttons that open the score (the menu's, a person's card's): the viewer's own, or `name`'s (as a
## sentence has it: WorldWords.name_in). The office's name the tabs; in a club nobody knows those yet, so a club's say
## what is there: the coins, line by line.
static func button_words(name := "") -> String:
	return WorldWords.of("My score: %s", [holds()]) if name.is_empty() else WorldWords.of("%s's score: paid · not paid", [name])


func setup(arg: String) -> void:
	var a := arg.split(":", true, 1)
	var tabs := TABS.map(func(t: Array) -> String: return t[0])   # a tab the score hides opens Paid (build)
	if a.size() == 2:
		person = a[0]
		_tab = a[1] if a[1] in tabs else "paid"
	elif arg in tabs:
		_tab = arg
	else:
		person = arg


## Who the panel is about: the person it was opened on, else the viewer.
func who() -> String:
	return person if not person.is_empty() else OfficeActions.me()


func build() -> void:
	var me := OfficeActions.me()
	var p := who()
	if p.is_empty():
		set_titles(WorldWords.of("My score"), WorldWords.of("Sign in as a member of this office to see your score."))
		return
	var own := p == me
	var s := Feed.score(p)
	var hist: Array = s.get("history", [])
	var np := not_paid(s)
	set_titles(WorldWords.of("My score") if own else WorldWords.of("%s's score", [WorldWords.name_in(Words.name_of(p))]),
		Hebrew.say("%s · %s XP · %s · %d not paid this week") % [Ui.coins(int(s.get("coins", 0))),
			Ui.number(int(s.get("xp", 0))), (Hebrew.say("%d paid entries") % hist.size()) if Hebrew.enabled else Words.count(hist.size(), "paid line"), np.size()])
	if not shown_tabs().any(func(t: Array) -> bool: return t[0] == _tab):
		_tab = "paid"   # Ask why, turned off while open
	var tabs := Ui.hbox(4)
	for t: Array in shown_tabs():
		var b := Ui.button(t[1], "Tab")
		b.toggle_mode = true
		b.button_pressed = _tab == t[0]
		b.pressed.connect(func() -> void:
			_tab = t[0]
			rebuild())
		tabs.add_child(b)
	body.add_child(Ui.panel("Glass", tabs))
	match _tab:
		"paid":
			if hist.is_empty():
				body.add_child(Sheet.none("No coins or XP yet."))
			for h: Dictionary in hist:
				body.add_child(PersonCard.history_line(h))
			if not hist.is_empty():
				body.add_child(Ui.label(WorldWords.of("Newest first, the last %s. 🔒 = private work: only the rule and the amount show.",
					[Hebrew.say("%d lines") % hist.size() if Hebrew.enabled else Words.count(hist.size(), "line")]), "Small", true))
		"np":
			_not_paid_tab(p, own, s, np)
		"how":
			for line: String in [
				WorldWords.of("XP comes from work: merges, reviews, fast answers, finished tasks and more. The office's own rules say how much (❓ How coins work)."),
				WorldWords.of("Keeping someone waiting costs XP after a grace time, a little every hour, up to a limit."),
				WorldWords.of("Coins are your XP plus gifts (a welcome, the weekly gift, hellos, matches you win), minus what you spend in the shop."),
				"Spending never lowers your XP or your level."]:
				body.add_child(Ui.label("•  " + Hebrew.say(line), "", true))
			body.add_child(Ui.button(WorldWords.of("❓ The office's rules"), "Ghost", func() -> void: hud.open_panel("rules")))
		"ask":
			_ask_tab(p, own, s)


## This week's work that earned nothing (the feed's not_paid).
static func not_paid(s: Dictionary) -> Array:
	var v: Variant = s.get("not_paid", [])
	return v if v is Array else []


func _not_paid_tab(p: String, own: bool, s: Dictionary, np: Array) -> void:
	if np.is_empty():
		body.add_child(Sheet.none("Nothing unpaid this week."))
	else:
		body.add_child(Ui.label(WorldWords.sentence(Hebrew.say("This week, things %s did that earned nothing, and why:") % (Hebrew.pick("you", "החשבון שלך") if own else WorldWords.name_in(Words.name_of(p)))),
			"Muted", true))
	for l: Dictionary in np:
		body.add_child(not_paid_line(l))
	var open := (s.get("history", []) as Array).filter(func(h: Dictionary) -> bool: return h.get("open", false))
	if not open.is_empty():
		body.add_child(Sheet.caption("Still open"))
		body.add_child(Ui.label("These count when they settle: a wait that is still open keeps costing until someone answers.",
			"Small", true))
		for h: Dictionary in open:
			body.add_child(PersonCard.history_line(h))


## One line of Not paid: when, what (🔒 for private work), and why in small words below.
static func not_paid_line(l: Dictionary) -> Control:
	var row := Ui.hbox(10)
	var when := Ui.label(Words.day_time(String(l.get("at", ""))) if l.has("at") else "This week", "Small")
	when.custom_minimum_size.x = 92
	row.add_child(when)
	var v := Ui.vbox(1)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var what := WorldWords.of("🔒 Private work") if l.get("redacted", false) else WorldWords.sentence_line(String(l.get("text", "")))
	if what.is_empty():
		what = String(l.get("rule", "")).replace("_", " ").capitalize()
	var t := Ui.label(what, "", true)
	t.add_theme_font_size_override("font_size", 13)
	v.add_child(t)
	v.add_child(Ui.label(WorldWords.sentence_line(String(l.get("why", ""))), "Small", true))
	row.add_child(v)
	return row


# --- Ask why ---------------------------------------------------------------------------------------------------------

func _ask_tab(p: String, own: bool, s: Dictionary) -> void:
	if not own:
		body.add_child(Sheet.none(WorldWords.sentence("Only %s can ask about %s's score, when signed in." % [WorldWords.name_in(Words.name_of(p)), WorldWords.name_in(Words.name_of(p))])))
		return
	if not OfficeActions.can("ask_why"):
		body.add_child(Sheet.none(WorldWords.of("This office does not take questions about scores.")))
		return
	body.add_child(Ui.label("Ask about your own coins and XP. The answer uses your data above and the rules.", "Muted", true))
	var te := TextEdit.new()
	te.name = "Question"
	te.placeholder_text = WorldWords.of(PLACEHOLDER)
	te.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	te.custom_minimum_size = Vector2(0, 78)
	te.add_theme_font_size_override("font_size", 16)
	te.text = _draft
	te.text_changed.connect(func() -> void:
		if te.text.length() > MAX_Q:
			te.text = te.text.left(MAX_Q)
			_caret_to_end(te)
		_draft = te.text)
	te.focus_entered.connect(func() -> void: _typing = true)
	te.focus_exited.connect(func() -> void:
		_typing = false
		if _stale:
			_stale = false
			_rebuild_later.call_deferred())
	body.add_child(te)
	var left := asks_left(p, s)
	var row := Ui.hbox(8)
	var n := Ui.label(("%d question%s left today" % [left, "" if left == 1 else "s"]) if left > 0
		else "No questions left today. Ask again tomorrow.", "Muted")
	n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(n)
	var send := Ui.button("Ask why", "Mint")
	send.name = "AskWhy"
	send.disabled = left <= 0 or _sending
	send.custom_minimum_size.y = 44
	row.add_child(send)
	body.add_child(row)
	var go := func() -> void: _send(p, te.text)
	send.pressed.connect(go)
	te.gui_input.connect(func(e: InputEvent) -> void:
		var k := e as InputEventKey
		if k != null and k.pressed and k.keycode in [KEY_ENTER, KEY_KP_ENTER] and (k.meta_pressed or k.ctrl_pressed):
			te.accept_event()
			go.call_deferred())   # not inside the box's own input: sending rebuilds the panel
	if _typing:
		te.grab_focus.call_deferred()
		_caret_to_end(te)
	for a: Dictionary in asks(p, s):
		body.add_child(_qa(a))


static func _caret_to_end(te: TextEdit) -> void:
	te.set_caret_line(te.get_line_count() - 1)
	te.set_caret_column(te.get_line(te.get_line_count() - 1).length())


## The questions to show, oldest first: the feed's, then this app's that the feed does not have yet (the last 5).
static func asks(p: String, s: Dictionary) -> Array:
	var v: Variant = s.get("asks", [])
	var fed: Array = v if v is Array else []
	var have := {}
	for a: Dictionary in fed:
		have[_norm(String(a.get("question", "")))] = true
	var now := Time.get_unix_time_from_system()
	_sent = _sent.filter(func(x: Dictionary) -> bool:
		return not (String(x["person"]) == p and have.has(_norm(String(x["question"])))) and now - float(x["at"]) < 86400.0)
	var out := fed.duplicate()
	for x: Dictionary in _sent:
		if String(x["person"]) == p:
			out.append({"question": x["question"], "state": "sent"})
	return out.slice(maxi(0, out.size() - 5))


## Questions left today: the feed's count, less the ones sent that the feed does not show yet.
static func asks_left(p: String, s: Dictionary) -> int:
	var n := int(s.get("asks_left", PER_DAY))
	for x: Dictionary in _sent:
		if String(x["person"]) == p:
			n -= 1
	return maxi(0, n)


func _qa(a: Dictionary) -> Control:
	var v := Ui.vbox(4)
	var q := Ui.label("“%s”" % String(a.get("question", "")), "Heading", true)
	q.add_theme_font_size_override("font_size", 14)
	v.add_child(q)
	var ans := String(a.get("answer", ""))
	if ans.is_empty():
		v.add_child(Ui.label(SENT if String(a.get("state", "")) == "sent" else
			WorldWords.of("⏳ Working on it: the answer shows here in a minute or two."), "Muted", true))
	else:
		for para: String in ans.split("\n\n", false):
			var l := Ui.label(WorldWords.sentence_lines(para), "", true)
			l.add_theme_font_size_override("font_size", 13)
			v.add_child(l)
	return Ui.panel("Row", v)


func _send(p: String, text: String) -> void:
	var q := _norm(text).left(MAX_Q)
	if q.is_empty() or _sending or asks_left(p, Feed.score(p)) <= 0:
		return
	_sending = true
	var mine := {"person": p, "question": q, "at": Time.get_unix_time_from_system()}
	_sent.append(mine)
	_draft = ""
	_typing = false
	rebuild()
	var res: Dictionary = await OfficeActions.send("ask_why", {"text": q})
	_sending = false
	if not res.get("ok", false):
		_sent.erase(mine)
		if _draft.is_empty():
			_draft = q
	if hud != null:
		hud.answer(res, "")
	if is_inside_tree() and not is_closing():
		rebuild()


## While the person types a question, a feed change waits for the box to lose focus (the web keeps the box too).
func _on_feed(sections: PackedStringArray) -> void:
	if _typing and _tab == "ask" and "scores" in sections:
		_stale = true
		return
	super._on_feed(sections)


static func _norm(s: String) -> String:
	return RegEx.create_from_string("\\s+").sub(s, " ", true).strip_edges()
