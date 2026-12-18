extends Node
## Small words and places that made a new person stop for a second:
## - "just now", never "now ago", wherever a text says how long ago something was; no text puts an "ago" of its own
##   behind Ui.ago or Words.since.
## - "1 person", and no "1 people".
## - The way to a person's score, line by line: the office's words in an office, the coins' in a club and the school.
## - The proof form's example follows the kind: no sets in a soccer club.
## - An office without pull requests (its feed says so) speaks of a review of someone's work; any other office and every
##   club keep their words.
## - The shop's cards stand under each other in the whole list and fill its width, on a computer and on a phone. The
##   first press on a card's "Collect", which asks for a second one, moves nothing: no other card comes under the finger.
## - The office's signs stand on the floors that show: none of a floor that this build leaves out (the web's upper
##   floor), and no "Focus rooms ↑" at the stairs then.
## - A hosted world (its discovery names its hub): the menu's "My worlds" and "Invite friends" (_invites), its "Sign out"
##   in the app too (an office of its own has only "Another office" there), and "Report a
##   problem" in sight as the menu opens, on a phone and on a computer, without scrolling. When the world was deleted, the
##   app stops and says so, with the way to the person's other worlds, and a problem report says it too. An office whose
##   feed alone is missing is only offline.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_small_things.tscn      (TEST_VERBOSE=1 prints every check)

const PackIndex := preload("res://app/office/pack_index.gd")
const LAYOUT := "res://packs/default/office/layout.json"
const HUB := "https://hub.example.com/"
const INVITE := "https://hub.example.com/w/lima#invite"   ## the world's own page there
const INVITE_ROW := "💌  Invite friends"

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	OfficeActions.local = true
	if not PackIndex.has_pack("school"):
		print("test_small_things: the school pack is not in this build (the open mirror leaves it out): the school's demo not checked")
	_times()
	await _counts()
	_score_words()
	await _proof_example()
	_reviews()
	await _shop_columns()
	await _collect()
	_signs()
	await _my_worlds()
	await _report_in_sight()
	await _invites()
	await _gone()
	print("test_small_things: %d checks, %d failed" % [_checks, _failed])
	AppQuit.quit(get_tree(), 1 if _failed else 0)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", what)
	elif _verbose:
		print("ok: ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


## The demos of `names` (res://demo/<name>.json) that this build has: the school's only with its pack.
static func _demos(names: Array) -> Array:
	return names.filter(func(n: String) -> bool: return n != "school" or PackIndex.has_pack("school"))


func _load(demo: String) -> void:
	_check(Feed.load_file("res://demo/%s.json" % demo) == OK, "the %s demo feed loads" % demo)


## The words of every label and button that shows in `n`.
static func _words(n: Node) -> PackedStringArray:
	var out := PackedStringArray()
	for c: Node in n.find_children("*", "Control", true, false):
		if (c is Label or c is Button) and (c as Control).is_visible_in_tree() and not String(c.get("text")).is_empty():
			out.append(String(c.get("text")))
	return out


static func _scripts(dir: String) -> PackedStringArray:
	var out := PackedStringArray()
	for f in DirAccess.get_files_at(dir):
		if f.ends_with(".gd"):
			out.append(dir.path_join(f))
	for d in DirAccess.get_directories_at(dir):
		out.append_array(_scripts(dir.path_join(d)))
	return out


# --- words -------------------------------------------------------------------------------------------------------

func _times() -> void:
	for c: Array in [[0.0, "just now"], [59.0, "just now"], [60.0, "1 min ago"], [3 * 3600.0, "3 h ago"], [3 * 86400.0, "3 d ago"]]:
		_check(Ui.ago_text(c[0]) == c[1], "%d seconds: \"%s\" (%s)" % [c[0], c[1], Ui.ago_text(c[0])])
	_check(Words.since_text("") == "", "no time, no words")
	var ours := RegEx.create_from_string("(Ui\\.ago|Words\\.since)\\(")
	var texts := RegEx.create_from_string("\"(?:[^\"\\\\]|\\\\.)*\"")
	var bad := PackedStringArray()
	for f in _scripts("res://app"):
		for line in FileAccess.get_file_as_string(f).split("\n"):
			if ours.search(line) != null and texts.search_all(line).any(func(m: RegExMatch) -> bool: return m.get_string().contains(" ago")):
				bad.append("%s: %s" % [f.get_file(), line.strip_edges().left(120)])
	_check(bad.is_empty(), "no \"ago\" behind Ui.ago and Words.since, which say \"now\" (%s)" % [bad])


func _counts() -> void:
	_check(Words.count(1, "person", "people") == "1 person" and Words.count(3, "person", "people") == "3 people"
		and Words.count(0, "line") == "0 lines" and Words.count(1, "line") == "1 line", "one and many")
	_load("feed")
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["people"] = (snap["people"] as Array).filter(func(p: Dictionary) -> bool: return String(p["id"]) == OfficeActions.me())
	(snap["people"][0] as Dictionary)["joined_at"] = Time.get_datetime_string_from_unix_time(int(Feed.now()) - 5) + "Z"
	Feed.apply_snapshot(snap)
	var hud := WorldTheme.hud(Feed.office())
	add_child(hud)
	await _frames(3)
	_check(String(hud._mark_sub.text).contains(" · 1 person · "), "an office of one: \"%s\"" % hud._mark_sub.text)
	hud.open_panel("hello", OfficeActions.me())
	await _frames(3)
	_check(" ".join(_words(hud)).contains(" joined just now. "), "a person who has just come joined just now")
	hud.queue_free()
	await _frames(2)


func _score_words() -> void:
	var lior := WorldWords.name_in("Lior")
	_load("feed")
	_check(ScorePanel.button_words(lior) == WorldWords.sentence("%s's score: paid · not paid" % lior)
		and ScorePanel.button_words().begins_with("My score: "), "the office keeps its words (%s, %s)" % [ScorePanel.button_words(lior), ScorePanel.button_words()])
	for demo: String in _demos(["soccer", "padel_feed", "school"]):
		_load(demo)
		_check(ScorePanel.button_words() == "My coins, line by line" and ScorePanel.button_words(lior) == WorldWords.sentence("%s's coins, line by line" % lior),
			"%s: the coins, line by line (%s, %s)" % [demo, ScorePanel.button_words(), ScorePanel.button_words(lior)])


func _proof_example() -> void:
	for c: Array in [["soccer", "Five-a-side with Sam"], ["padel_feed", "Two sets with Sam"]]:
		_load(c[0])
		var p := ProofPanel.new()
		add_child(p)
		await _frames(3)
		var note := p.find_child("Note", true, false) as LineEdit
		_check(note.placeholder_text == c[1], "%s: the note's example is \"%s\" (%s)" % [c[0], c[1], note.placeholder_text])
		var kinds := p.find_child("Kind", true, false) as OptionButton
		for i in kinds.item_count:
			if kinds.get_item_text(i).ends_with("Running"):
				kinds.select(i)
				kinds.item_selected.emit(i)
		_check(p.kind == "running" and not note.placeholder_text.contains("sets") and not note.placeholder_text.contains("side"),
			"%s, a run chosen: the example fits it (%s)" % [c[0], note.placeholder_text])
		p.queue_free()
		await _frames(1)


## The padel game of an office bets a review of a pull request. Where the office has none, it is a review of work.
func _reviews() -> void:
	var owes := "Loser's owner owes the winner's owner 1 PR review within 2h"
	var paid := "%s reviewed %s's PR"
	var names := [WorldWords.name_in("PR review bot"), WorldWords.name_in("Bo")]
	_load("feed")
	_check(WorldWords.of(owes) == owes and WorldWords.of(paid, names) == WorldWords.sentence(paid % names), "an office with pull requests keeps its words")
	_without_pull_requests()
	_check(WorldWords.of(owes) == owes.replace("PR review", "review"), "without them: \"%s\"" % WorldWords.of(owes))
	_check(WorldWords.of(paid, names) == WorldWords.sentence("%s reviewed %s's work" % names), "and a name keeps its own (%s)" % WorldWords.of(paid, names))
	var said := PackedStringArray([PadelSim.LINES["mp"][0]])
	for f in _scripts("res://app/padel"):
		for m in RegEx.create_from_string("(?:WorldWords\\.of|_w)\\(\"((?:[^\"\\\\]|\\\\.)*)\"").search_all(FileAccess.get_file_as_string(f)):
			said.append(m.get_string(1).c_unescape())
	var prs := Array(said).filter(func(t: String) -> bool: return t.contains("PR ") or t.ends_with("PR"))
	var left := prs.filter(func(t: String) -> bool: return WorldWords.of(t).contains("PR"))
	_check(prs.size() >= 8 and left.is_empty(), "no text of the game names one there (%d texts; %s)" % [prs.size(), left])
	_load("padel_feed")
	var club := WorldWords.of(owes)
	_without_pull_requests()
	_check(club == "The loser buys the winner a coffee ☕" and WorldWords.of(owes) == club, "a club has its own words (%s)" % club)


func _without_pull_requests() -> void:
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["office"]["features"] = {"pull_requests": false}
	Feed.apply_snapshot(snap)


# --- places ------------------------------------------------------------------------------------------------------

func _shop_columns() -> void:
	_load("feed")
	for s: Array in [["a computer", Vector2i(1600, 900), false, false], ["a small window", Vector2i(1180, 760), false, false],
			["a phone", Vector2i(390, 844), true, false], ["a phone held sideways", Vector2i(844, 390), true, true]]:
		var vp := SubViewport.new()
		vp.size = s[1] as Vector2i
		add_child(vp)
		Layout.force(bool(s[2]), bool(s[3]))
		var shop := ShopPanel.new()
		vp.add_child(shop)
		await _frames(4)
		for tab: String in ["all", "cards"]:
			shop._tab = tab
			shop._build_list()
			await _frames(4)
			_columns("%s, %s" % [s[0], tab], shop._list)
		shop.queue_free()
		vp.queue_free()
		await _frames(2)
	await _card_widths()
	Layout.force(false)


## The one-of-one cards of both seasons have one width on every phone, also when one season's cards need more room than
## the other's (a button with a long number), and nothing over them makes the shop wider than the phone.
func _card_widths() -> void:
	for dear: bool in [false, true]:
		if dear:
			var snap: Dictionary = Feed.snapshot.duplicate(true)
			for c: Dictionary in snap["collectibles"]["cards"]:
				c["price"] = 98765432
			Feed.apply_snapshot(snap)
		for size: Vector2i in [Vector2i(360, 780), Vector2i(390, 844), Vector2i(412, 915), Vector2i(667, 375), Vector2i(780, 360),
				Vector2i(844, 390), Vector2i(915, 412), Vector2i(932, 430)]:
			var vp := SubViewport.new()
			vp.size = size
			add_child(vp)
			Layout.force(true, size.x > size.y)
			var shop := ShopPanel.new()
			vp.add_child(shop)
			await _frames(4)
			shop._tab = "cards"
			shop._build_list()
			await _frames(4)
			var where := "a phone of %d x %d, %s" % [size.x, size.y, "dear cards" if dear else "cards"]
			_columns(where, shop._list)
			var grids := shop._list.find_children("*", "CardGrid", true, false)
			_check(grids.size() == 2 and shop.frame.size.x <= size.x + 0.5, "%s: two seasons, in the phone's width (%s)" % [where, shop.frame.size])
			_check(grids.all(func(g: Node) -> bool: return g.get_children().all(
				func(c: Control) -> bool: return c.size.x >= c.get_combined_minimum_size().x - 0.5)), "%s: each has the room it needs" % where)
			if not dear and size.x == 844:
				_check((grids[0].get_child(2) as Control).position.y < 1.0, "%s: three to a row" % where)
			shop.queue_free()
			vp.queue_free()
			await _frames(2)


func _columns(where: String, list: Control) -> void:
	var xs := {}       ## where a card begins -> how many do
	var widths := {}
	var ends := 0.0    ## where the last column ends
	var cards := 0
	for g: Node in list.find_children("*", "CardGrid", true, false):
		for c: Control in g.get_children():
			xs[roundi(c.position.x)] = true
			widths[roundi(c.size.x)] = true
			ends = maxf(ends, c.position.x + c.size.x)
			cards += 1
	var sorted := xs.keys()
	sorted.sort()
	var steps := {}
	for i in range(1, sorted.size()):
		steps[int(sorted[i]) - int(sorted[i - 1])] = true
	_check(cards > 2 and widths.size() == 1 and steps.size() <= 1,
		"%s: %d cards in %d columns, all one width (they begin at %s, widths %s)" % [where, cards, xs.size(), sorted, widths.keys()])
	_check(absf(list.size.x - ends) < 8.0, "%s: the rows fill the list (%.0f of %.0f points)" % [where, ends, list.size.x])


## The first press on a card's "Collect" in the shop, for a person with coins enough: where every button stands before it
## and after it.
func _collect() -> void:
	_load("feed")
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	(snap["scores"][OfficeActions.me()] as Dictionary)["coins"] = 100000
	Feed.apply_snapshot(snap)
	for s: Array in [["a computer", Vector2i(1600, 900), false, false], ["a phone", Vector2i(412, 915), true, false],
			["a small phone", Vector2i(360, 640), true, false], ["a phone held sideways", Vector2i(844, 390), true, true]]:
		var vp := SubViewport.new()
		vp.size = s[1] as Vector2i
		add_child(vp)
		Layout.force(bool(s[2]), bool(s[3]))
		var shop := ShopPanel.new()
		vp.add_child(shop)
		await _frames(4)
		shop._tab = "cards"
		shop._build_list()
		await _frames(4)
		var before := _buttons(shop._list)
		var free := before.values().filter(func(b: Array) -> bool: return b[0] == "Collect")
		_check(free.size() > 1, "%s: cards to collect (%d of %d buttons)" % [s[0], free.size(), before.size()])
		(free[0][1] as Button).pressed.emit()
		await _frames(4)
		var after := _buttons(shop._list)
		var asks := after.values().filter(func(b: Array) -> bool: return b[0] == "Tap again")
		_check(asks.size() == 1, "%s: the first press asks for a second one (%s)" % [s[0], after.values().map(func(b: Array) -> String: return b[0])])
		_check(after.keys() == before.keys(), "%s: and every button stands where it stood (%s, %s)" % [s[0], before.keys(), after.keys()])
		shop.queue_free()
		vp.queue_free()
		await _frames(2)
	Layout.force(false)


## The buttons in `list` by the place and size of each: [its words, the button].
func _buttons(list: Control) -> Dictionary:
	var out := {}
	for b: Button in list.find_children("*", "Button", true, false):
		if b.is_visible_in_tree():
			out[b.get_global_rect()] = [b.text, b]
	return out


func _signs() -> void:
	var layout: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(LAYOUT))
	var all := _signs_of(layout, {}, PackedStringArray())
	_check(all.has("focus_1_plate") and all.has("meeting_plate") and all.has("stairs_sign") and all.has("logo"), "every floor: every sign (%d)" % all.size())
	_check(_signs_of(layout, {}, PackedStringArray(["ground", "upper"])) == all, "both floors by name: the same")
	for c: Array in [["the feed names only the ground floor", {"layout": {"floors": ["ground"]}}, PackedStringArray()],
			["the feed names none, and this build has no upper floor", {}, PackedStringArray(["ground"])]]:
		var some := _signs_of(layout, c[1], c[2])
		var up := some.filter(func(id: String) -> bool: return id in ["stairs_sign", "meeting_tv_screen", "smoke_sign"] or id.begins_with("focus_") or id.begins_with("terrace_") or id.begins_with("meeting_"))
		_check(up.is_empty() and some.has("logo") and some.has("lounge_sign"), "%s: no sign of the floor above, and none that points there (%s)" % [c[0], up])


func _signs_of(layout: Dictionary, office: Dictionary, shown: PackedStringArray) -> Array:
	var d := OfficeDressing.new()
	add_child(d)
	d.build(layout, office, shown)
	var out := d.signs.keys()
	d.free()
	return out


# --- a hosted world and its hub ----------------------------------------------------------------------------------

func _my_worlds() -> void:
	_load("soccer")
	for c: Array in [["a hosted world", {"hub": HUB}, {"type": "oidc", "issuer": "https://hub.example.com"}, true],
			["an office that names no hub", {}, {"type": "oidc", "issuer": "https://login.example.com"}, false],
			["a hub at another address than the sign-in", {"hub": HUB}, {"type": "oidc", "issuer": "https://login.example.com"}, false],
			["a hub that is no web address", {"hub": "javascript:alert(1)"}, {"type": "oidc", "issuer": "https://hub.example.com"}, false]]:
		Link.discovery = c[1]
		Link._auth = c[2]
		_check(Link.hub() == (HUB if c[3] else ""), "%s: \"%s\"" % [c[0], Link.hub()])
		var menu := await _menu(true)
		_check(menu.has("🌍  My worlds") == c[3], "%s: the menu %s it" % [c[0], "has" if c[3] else "does not have"])
		_check(menu.has("🚪  Sign out") == c[3] and menu.has(WorldWords.of("🔌  Another office")),
			"%s: the app's menu %s Sign out, and has Another office (%s)" % [c[0], "has" if c[3] else "does not have", menu])
	Link.discovery = {"hub": HUB}
	Link._auth = {"type": "github", "issuer": "https://hub.example.com"}
	_check(Link.hub() == HUB and not (await _menu(true)).has("🚪  Sign out"),
		"a hub's page, and no sign-in of the app's own to end: no Sign out")
	Link._auth = {"type": "oidc", "issuer": "https://hub.example.com"}
	var demo := await _menu(false)
	_check(not demo.has("🌍  My worlds") and not demo.has("🚪  Sign out"), "the demo world does not have them")
	Link.discovery = {}
	Link._auth = {}


func _menu(live: bool) -> PackedStringArray:
	var hud := WorldTheme.hud(Feed.office())
	hud.live = live
	add_child(hud)
	await _frames(2)
	hud.open_panel("menu")
	await _frames(3)
	var out := _words(hud)
	hud.queue_free()
	await _frames(2)
	return out


## The menu of a hosted world with a board, as it opens: "Report a problem" is all in sight.
func _report_in_sight() -> void:
	var asks := func(_method: int, _path: String, _body: Variant) -> Dictionary: return {"ok": false, "status": 0, "code": "", "message": "", "data": null}
	for demo: String in _demos(["soccer", "padel_feed", "school", "feed"]):
		_load(demo)
		Link.discovery = {"hub": HUB, "invite": INVITE}
		Link._auth = {"type": "oidc", "issuer": "https://hub.example.com"}
		for s: Array in [["a computer", Vector2i(1600, 900), false], ["a phone", Vector2i(412, 915), true], ["a small phone", Vector2i(360, 740), true]]:
			var vp := SubViewport.new()
			vp.size = s[1] as Vector2i
			add_child(vp)
			Layout.force(bool(s[2]))
			var hud := WorldTheme.hud(Feed.office())
			hud.live = true
			vp.add_child(hud)
			hud.set_board(BoardState.new(asks))
			await _frames(2)
			hud.open_panel("menu")
			await _frames(6)
			var menu := hud._panel as Sheet
			var rows := menu.body.get_children().filter(func(r: Node) -> bool: return _words(r).has("🐞  Report a problem"))
			var at := (rows[0] as Control).get_global_rect() if rows.size() == 1 else Rect2()
			var seen := menu._scroll.get_global_rect()
			_check(rows.size() == 1 and _words(menu).has("🌍  My worlds") and _words(menu).has(INVITE_ROW) and seen.encloses(at) and Rect2(Vector2.ZERO, Vector2(vp.size)).encloses(at),
				"%s on %s: \"Report a problem\" in sight as the menu opens (%s, the menu shows %s)" % [demo, s[0], at, seen])
			hud.queue_free()
			vp.queue_free()
			await _frames(2)
	Layout.force(false)
	Link.discovery = {}
	Link._auth = {}


## Invite friends: the world's page with the link, as its discovery names it, opens in the browser, and the menu closes.
func _invites() -> void:
	_load("soccer")
	var here := {"type": "oidc", "issuer": "https://hub.example.com"}
	for c: Array in [["a hosted world", {"hub": HUB, "invite": INVITE}, here, true],
			["a hub that does not name the page", {"hub": HUB}, here, false],
			["an office on a server of its own", {}, {"type": "oidc", "issuer": "https://login.example.com"}, false],
			["a page at another address than the sign-in", {"invite": INVITE}, {"type": "oidc", "issuer": "https://login.example.com"}, false],
			["a page that is no web address", {"invite": "javascript:alert(1)"}, here, false]]:
		Link.discovery = c[1]
		Link._auth = c[2]
		_check(Link.invite_page() == (INVITE if c[3] else ""), "%s: \"%s\"" % [c[0], Link.invite_page()])
		_check((await _menu(true)).has(INVITE_ROW) == c[3], "%s: the menu %s the row" % [c[0], "has" if c[3] else "does not have"])
	Link.discovery = {"hub": HUB, "invite": INVITE}
	Link._auth = here
	_check(not (await _menu(false)).has(INVITE_ROW), "the demo world does not have it")
	var opened: Array[String] = []
	WebLink.stand_in = func(url: String) -> void: opened.append(url)
	var window := get_tree().root.size
	for phone: bool in [false, true]:
		Layout.force(phone)
		get_tree().root.content_scale_size = Vector2i(360, 740) if phone else Layout.DESKTOP_BASE
		get_tree().root.size = get_tree().root.content_scale_size
		var hud := WorldTheme.hud(Feed.office())
		hud.live = true
		add_child(hud)
		await _frames(2)
		hud.open_panel("menu")
		await _frames(3)
		var row := _row_of(hud, INVITE_ROW)
		var text := row.find_children("*", "Label", true, false)[0] as Label
		_check(row.get_global_rect().end.x <= get_tree().root.content_scale_size.x and text.get_global_rect().end.x <= row.get_global_rect().end.x
			and text.get_combined_minimum_size().x <= text.size.x, "%s: the row fits (%s in %s)" % [_device(phone), text.get_global_rect(), row.get_global_rect()])
		var down := InputEventMouseButton.new()
		down.button_index = MOUSE_BUTTON_LEFT
		down.pressed = true
		row.gui_input.emit(down)
		_check(hud._panel == null or hud._panel.is_closing(), "%s: a press closes the menu" % _device(phone))
		hud.queue_free()
		await _frames(2)
	_check(opened == ([INVITE, INVITE] as Array[String]), "and opens the page (%s)" % [opened])
	WebLink.stand_in = Callable()
	Layout.force(false)
	get_tree().root.content_scale_size = Layout.DESKTOP_BASE
	get_tree().root.size = window
	Link.discovery = {}
	Link._auth = {}


static func _device(phone: bool) -> String:
	return "a phone of 360 points" if phone else "a computer"


## The menu's row with these words.
static func _row_of(hud: Hud, words: String) -> Control:
	for l: Node in hud._panel.find_children("*", "Label", true, false):
		if (l as Label).text == words:
			return l.get_parent().get_parent() as Control
	return null


## A hosted world in a browser, on this computer (World, below), whose live socket does not open, so the app asks for its
## feed. At first the feed alone is missing, then the world is deleted.
func _gone() -> void:
	var world := World.new()
	add_child(world)
	var said: Array[String] = []
	var on_state := func(state: String, message: String) -> void: said.append("%s: %s" % [state, message])
	Link.state_changed.connect(on_state)
	var r: Dictionary = await Link.open(world.url, {"play": true, "interactive": false})
	_check(r["ok"] == true, "the world opens (%s)" % [r])
	world.missing = ["/v0/feed"]
	await _until(func() -> bool: return Link.state == "polling" and world.asked.count("/.well-known/agent-office") > 1)
	await _frames(20)
	_check(Link.state == "polling" and not Link.gone, "its feed alone is missing: it is offline, and the app goes on (%s)" % Link.state)
	world.missing = ["/v0/feed", "/.well-known/agent-office"]
	ReportLog.start()
	Link._poll_at = 0.0
	await _until(func() -> bool: return Link.state == "error")
	_check(Link.state == "error" and Link.message == "This world is gone." and Link.gone, "the world was deleted: the app stops and says so (%s)" % [said])
	_check(Link.hub() == world.url + "/", "and it still knows the way to the hub (%s)" % Link.hub())
	var told := ReportLog.current.lines()
	ReportLog.stop()
	_check(told.size() > 0 and told[-1].ends_with("  step error (gone): This world is gone."), "and a problem report says it (%s)" % [told])
	var opened: Array[String] = []
	ConnectScreen.page_opener = func(url: String) -> void: opened.append(url)
	var screen := ConnectScreen.new()
	add_child(screen)
	await _frames(2)
	screen.play_mode(world.url)
	screen.play_stopped(Link.message, false, Link.gone)
	_check(_words(screen).has("This world is gone.") and screen._action.text == "My worlds", "in a browser: the words and the button (%s)" % [_words(screen)])
	screen._action.pressed.emit()
	screen._play_home = ""
	screen.prefill(world.url, Link.message, true, "gone")
	var card := screen.card()
	_check(card["title"] == "Test World" and card["note"] == "This world is gone." and card["yes"] == "My worlds" and card["no"] == "Other office",
		"in an app: the world's card (%s)" % [card])
	_check(screen._invite_eyebrow.text == "Cannot open the world", "and it speaks of a world: it may be a club (%s)" % screen._invite_eyebrow.text)
	screen._invite_yes.pressed.emit()
	_check(opened == ([world.url + "/", world.url + "/"] as Array[String]), "each opens the hub's page (%s)" % [opened])
	ConnectScreen.page_opener = Callable()
	screen.queue_free()
	Link.state_changed.disconnect(on_state)
	Link.close()
	world.queue_free()
	await _frames(2)
	r = await Link.open("http://127.0.0.1:1", {"play": true})
	_check(not Link.gone and Link.hub().is_empty(), "the next office begins anew")
	Link.close()


## Waits until `done` says so, at most 12 seconds.
func _until(done: Callable) -> void:
	var until := Time.get_ticks_msec() + 12000
	while not bool(done.call()) and Time.get_ticks_msec() < until:
		await get_tree().process_frame


## A hosted world with its hub at one address (127.0.0.1): its discovery, the page's sign-in and its feed. What is in
## `missing`, and its live socket, answer 404.
class World extends Node:
	var url := ""
	var missing: Array = []
	var asked: Array[String] = []    ## the paths asked for, in order
	var _server := TCPServer.new()
	var _peers: Array = []           ## [peer, its request so far]

	func _init() -> void:
		_server.listen(0, "127.0.0.1")
		url = "http://127.0.0.1:%d" % _server.get_local_port()

	func _exit_tree() -> void:
		_server.stop()

	func _answer(path: String) -> Variant:
		match path:
			"/.well-known/agent-office":
				return {"spec_versions": ["agent-office-feed/0.1"], "office": {"name": "Test World"}, "hub": url + "/",
					"auth": {"type": "oidc", "issuer": url, "client_id": "test-app"},
					"endpoints": {"feed": "/v0/feed", "actions": "/v0/actions", "live": url.replace("http", "ws") + "/v0/live"}}
			"/play/token":
				return {"access_token": "t", "token_type": "Bearer", "expires_in": 600}
			"/v0/feed":
				return {"spec": "agent-office-feed/0.1", "cursor": "c1", "generated_at": "2026-01-01T00:00:00Z",
					"office": {"id": "test", "name": "Test World"}, "people": [], "events": []}
		return null

	func _process(_delta: float) -> void:
		while _server.is_connection_available():
			_peers.append([_server.take_connection(), ""])
		for c: Array in _peers.duplicate():
			var p: StreamPeerTCP = c[0]
			p.poll()
			if p.get_status() != StreamPeerTCP.STATUS_CONNECTED:
				_peers.erase(c)
				continue
			if p.get_available_bytes() > 0:
				c[1] = String(c[1]) + (p.get_partial_data(p.get_available_bytes())[1] as PackedByteArray).get_string_from_ascii()
			if not String(c[1]).contains("\r\n\r\n"):
				continue
			var path := String(c[1]).get_slice(" ", 1).get_slice("?", 0)
			asked.append(path)
			var data: Variant = _answer(path) if not path in missing else null
			var body := JSON.stringify(data if data != null else {"error": "There is no world here."}).to_utf8_buffer()
			p.put_data(("HTTP/1.1 %s\r\nContent-Type: application/json\r\nContent-Length: %d\r\nConnection: close\r\n\r\n"
				% ["200 OK" if data != null else "404 Not Found", body.size()]).to_ascii_buffer() + body)
			p.disconnect_from_host()
			_peers.erase(c)
