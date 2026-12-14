extends Node
## Checks the score panel (app/panels/score_panel.gd) and the demo office's Ask why (DemoOffice, DemoWhy) on the
## demo feed: the four tabs, Not paid's lines, another person's score, the answers' words, the limits (300
## characters, the questions left today) and a question sent from the panel that comes back answered. An office that
## turns Ask why off keeps the tab, which says so, and the score button still names it (a sport world hides both:
## test_sport_words).
## A scene, not a --script run: the panel and the demo office use the app's autoloads (Feed).
## After an import:
##   Godot --headless --path client res://tests/test_score.tscn

var _checks := 0
var _failed := 0


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	OfficeActions.local = true
	# the answers, in an office server's words
	var a := DemoWhy.answer("alice", "Why did web#412 pay?")
	_check(a.contains("web#412 (Faster search)") and a.contains("An approval: it paid you +4 XP"), "a named item that paid: %s" % a)
	_check(a.contains("A merged pull request: it paid " + WorldWords.name_in("Bob") + ", not you (the rule pays the work's author)"), "a named item that paid someone else: %s" % a)
	a = DemoWhy.answer("alice", "How do waits cost me?")
	_check(a.contains("costs 1 XP an hour after 4 free work hours") and a.contains("Right now 1 open wait costs you 6 XP"),
		"the waits: %s" % a)
	a = DemoWhy.answer("alice", "How am I doing?")
	_check(a.begins_with("In the last 7 days you earned 21 XP (10 XP from posted docs, 5 XP from merged pull requests, 4 XP from approvals)"),
		"the week's summary: %s" % a)
	_check(DemoWhy.answer("alice", "and #999?").begins_with("I found nothing about #999"), "an item the office never read")
	_check(DemoWhy.answer("alice", "How many coins do I have?").begins_with("You have 140 coins: your 212 XP plus 100"), "the coins")
	# the panel: Not paid, another person's score, Ask why
	var sp := _panel("np")
	_check(_text(sp).contains("Approved web#409") and _text(sp).contains("🔒 Private work")
		and _text(sp).contains("12 other posts and replies this week"), "Not paid lists the week's unpaid work")
	_check(_text(sp).contains("STILL OPEN") and _text(sp).contains("Helpdesk is waiting on an answer"), "Not paid shows the open wait that still costs")
	sp.free()
	sp = _panel("bob:ask")
	_check(_text(sp).contains("Only " + WorldWords.name_in("Bob") + " can ask about " + WorldWords.name_in("Bob") + "'s score"), "only the person asks about their own score")
	_check(sp.title == WorldWords.name_in("Bob") + "'s score", "another person's score has their name (got %s)" % sp.title)
	sp.free()
	sp = _panel("ask")
	_check(sp.find_child("Question", true, false) is TextEdit, "Ask why has the question box")
	_check(_text(sp).contains("4 questions left today") and _text(sp).contains("Why didn't my approval of web#409 pay?"),
		"Ask why shows the questions left and the earlier answer")
	await sp._send("alice", "  Why did   web#412\npay?  ")
	var s := Feed.score("alice")
	var asks: Array = s.get("asks", [])
	_check(asks.size() == 2 and String(asks[1]["question"]) == "Why did web#412 pay?", "the question is sent, its spaces folded")
	_check(int(s.get("asks_left", -1)) == 3 and ScorePanel._sent.is_empty(), "three left, and nothing waits in the app")
	sp.rebuild()
	_check(_text(sp).contains("it paid you +4 XP"), "the answer shows in the panel")
	# the limits
	_check(String(DemoOffice.apply("ask_why", {"text": "x".repeat(301)}).get("error", "")) == "invalid", "301 characters are refused")
	for i in 3:
		DemoOffice.apply("ask_why", {"text": "Question %d?" % i})
	var no := DemoOffice.apply("ask_why", {"text": "One more?"})
	_check(String(no.get("error", "")) == "rate_limited", "the sixth question today is refused (got %s)" % no)
	_check((Feed.score("alice").get("asks", []) as Array).size() == 5, "the latest five questions are kept")
	sp.rebuild()
	var btn := sp.find_child("AskWhy", true, false) as Button
	_check(btn != null and btn.disabled and _text(sp).contains("No questions left today"), "no questions left: the button is off")
	sp.free()
	_ask_off()
	print("test_score: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


## An office that turns Ask why off (office.features.ask_why false, no ask_why in viewer.can): the four tabs still,
## the Ask why tab says the office takes no questions, and the score button (the menu's, your own card's) names it.
func _ask_off() -> void:
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var office: Dictionary = snap["office"]
	var feats: Dictionary = office.get("features", {}) if office.get("features") is Dictionary else {}
	feats["ask_why"] = false
	office["features"] = feats
	((snap["viewer"] as Dictionary)["can"] as Array).erase("ask_why")
	Feed.apply_snapshot(snap)
	_check(not WorldWords.is_club() and not OfficeActions.can("ask_why"), "the office has Ask why off")
	var tabs := ScorePanel.shown_tabs().map(func(t: Array) -> String: return t[1])
	_check(tabs == ["Paid", "Not paid", "How coins work", "Ask why"], "the office keeps the four tabs (got %s)" % [tabs])
	var sp := _panel("ask")
	_check(sp._tab == "ask" and _text(sp).contains("This office does not take questions about scores.")
		and sp.find_child("Question", true, false) == null, "its Ask why tab says the office takes no questions")
	sp.free()
	_check(ScorePanel.has_ask_why() and ScorePanel.holds() == "paid · not paid · ask why",
		"the score button names Ask why (got %s)" % ScorePanel.holds())


func _panel(arg: String) -> ScorePanel:
	var sp := ScorePanel.new()
	sp.setup(arg)
	add_child(sp)
	return sp


## Every label's and button's text in the panel, one per line.
func _text(n: Node) -> String:
	var out := PackedStringArray()
	for c in n.find_children("*", "", true, false):
		if c is Label:
			out.append((c as Label).text)
		elif c is Button:
			out.append((c as Button).text)
	return "\n".join(out)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL " + what)
