extends Node
## Checks the shop's own logic: the tabs (the office's order, names and icons; All and Owned once; no empty tab;
## Cards under the office's name when it has a tab for them), the owner line (a guest, you, someone else, an agent),
## an item's description (the catalogue's, else its pack's), and the dock's words: an agent viewer, "Only P can
## buy", a level lock, a smoke item in the pack, and an upgrade's "🏢 Donate 25" (less when less is left; done:
## active; a guest cannot give). Also the cards in the office's own words (name and sign), the rules panel's rooms and
## a sport world's earnings.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_shop.tscn

var _checks := 0
var _failed := 0
var _base: Dictionary


func _ready() -> void:
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	_base = Feed.snapshot.duplicate(true)
	var shop := ShopPanel.new()
	add_child(shop)
	await get_tree().process_frame
	_tabs(shop)
	_owner(shop)
	_description()
	_kind_lines(shop)
	_dock(shop)
	_upgrades(shop)
	_cards_and_rooms()
	_sport_rules()
	_trying_on(shop)
	shop.queue_free()
	print("test_shop: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _reset() -> void:
	Feed.apply_snapshot(_base.duplicate(true))


func _ids(list: Array) -> Array:
	return list.map(func(t: Array) -> String: return String(t[0]))


func _tabs(shop: ShopPanel) -> void:
	_reset()
	var l := shop._tab_list()
	_check(_ids(l) == ["all", "wear", "desk", "furniture", "pets", "smack", "racket", "office", "cards", "owned"],
		"the demo office: its tabs in its order, then Cards and Owned (got %s)" % [_ids(l)])
	_check(l[3][1] == "Desks and chairs" and l[1][2] == "🎩", "the office's names; the app's icons when it sends none")
	# an office that lists All, Owned, Cards and tabs with nothing in them (the web's 14 tabs)
	Feed.snapshot["shop"]["tabs"] = [{"id": "all", "name": "All"}, {"id": "wear", "name": "Headgear", "icon": "🧢"},
		{"id": "smoke", "name": "Smoke Breaks", "icon": "🚬"}, {"id": "cards", "name": "Trading Cards", "icon": "🎴"},
		{"id": "racket", "name": "Padel Rackets", "icon": "🎾"}, {"id": "office", "name": "Office Upgrades", "icon": "🏛️"},
		{"id": "owned", "name": "Owned", "icon": "🎒"}]
	l = shop._tab_list()
	_check(_ids(l) == ["all", "wear", "cards", "racket", "office", "owned"],
		"All and Owned once, the cards where the office puts them, no empty tabs (got %s)" % [_ids(l)])
	_check(l[0] == ["all", "All", "✨"] and l[1] == ["wear", "Headgear", "🧢"] and l[2] == ["cards", "Trading Cards", "🎴"]
		and l[3] == ["racket", "Padel Rackets", "🎾"] and l[4][2] == "🏛️" and l[5] == ["owned", "Owned", "🎒"],
		"with the office's names and icons (got %s)" % [l])
	# no collectibles: no cards tab, whatever the office lists
	Feed.snapshot["office"]["features"]["collectibles"] = false
	_check(not _ids(shop._tab_list()).has("cards"), "collectibles off: no cards tab")
	# no tabs sent: the tabs the items name, in the catalogue's order
	_reset()
	Feed.snapshot["shop"].erase("tabs")
	_check(_ids(shop._tab_list()) == ["all", "wear", "desk", "furniture", "pets", "smack", "racket", "cards", "owned"],
		"no tabs from the office: the items' tabs (got %s)" % [_ids(shop._tab_list())])
	# a guest has nothing to own
	_reset()
	Feed.snapshot["viewer"] = null
	_check(not _ids(shop._tab_list()).has("owned"), "a guest gets no Owned tab")
	# a world that is not an office: no rooms and no upgrades, so no office tab, focus rooms on or not
	_reset()
	Feed.snapshot["rooms"] = []
	Feed.snapshot["shop"]["upgrades"] = []
	_check(not _ids(shop._tab_list()).has("office"), "no rooms and no upgrades: no office tab (got %s)" % [_ids(shop._tab_list())])
	Feed.snapshot["shop"]["upgrades"] = [{"id": "lounge", "goal": 100, "funded": 0}]
	_check(_ids(shop._tab_list()).has("office"), "upgrades without rooms: the office tab")
	_reset()
	Feed.snapshot["shop"]["upgrades"] = []
	_check(_ids(shop._tab_list()).has("office"), "rooms without upgrades: the office tab")
	_reset()


func _owner(shop: ShopPanel) -> void:
	_reset()
	shop._who = "alice"
	shop._owner_line()
	_check(shop._owner_lbl.text == "✓ You · buy and wear", "trying on yourself (got %s)" % shop._owner_lbl.text)
	shop._who = "bob"
	shop._owner_line()
	_check(shop._owner_lbl.text == "👀 Trying on " + WorldWords.name_in("Bob") + " · what you buy is yours",
		"trying on someone else (got %s)" % shop._owner_lbl.text)
	Feed.snapshot["viewer"] = null
	shop._owner_line()
	_check(shop._owner_lbl.text.begins_with("👀 Guest"), "a guest (got %s)" % shop._owner_lbl.text)
	Feed.snapshot["viewer"] = {"person": "helpdesk", "roles": ["member"], "can": ["wear", "clap"]}
	shop._owner_line()
	_check(shop._owner_lbl.text.begins_with("🤖 Agents watch"), "an agent (got %s)" % shop._owner_lbl.text)
	_reset()
	shop._who = "alice"


func _description() -> void:
	_check(ShopPanel.description({"item": "default:cap"}) == "A soft six-panel cap with a curved visor.",
		"an item's description comes from its pack (got %s)" % ShopPanel.description({"item": "default:cap"}))
	_check(ShopPanel.description({"item": "default:cap", "description": "Ours."}) == "Ours.", "the catalogue's own words first")
	_check(ShopPanel.description({"item": "default:nope"}).is_empty(), "no words: nothing")


## A card's small line: the rarity, and after the dot what the thing is, for every item of the demo office and the demo
## club (a racket has no slot in the feed: its line once ended with the dot, "Common ·").
func _kind_lines(shop: ShopPanel) -> void:
	_check(ShopPanel.kind_line({"tab": "racket", "rarity": "common"}) == "Common · racket", "a racket says so")
	_check(ShopPanel.kind_line({"tab": "wear", "slot": "hat", "rarity": "rare"}) == "Rare · headgear", "a hat, by its slot")
	_check(ShopPanel.kind_line({"rarity": "epic"}) == "Epic", "a thing of no known kind: no dot with nothing after it")
	for file: String in ["res://demo/feed.json", "res://demo/padel_feed.json"]:
		var feed: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(file))
		var items: Array = feed["shop"]["catalog"]
		var bare := items.filter(func(it: Dictionary) -> bool: return not RegEx.create_from_string("^[A-Z][a-z]+ · \\S").search(ShopPanel.kind_line(it)))
		_check(not items.is_empty() and bare.is_empty(), "%s: every item says what it is (not: %s)" % [file.get_file(), bare.map(func(it: Dictionary) -> String: return String(it["id"]))])
	_reset()
	shop._sel = "rk-basic"
	shop._build_dock()
	var words := shop._dock.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text)
	_check(words.has("Common · What you play padel with"), "a racket in the dock (got %s)" % [words])


func _button_texts(list: Array[Button]) -> Array:
	return list.map(func(b: Button) -> String: return b.text)


func _dock(shop: ShopPanel) -> void:
	_reset()
	var cap: Dictionary = shop._catalog()["cap"]
	Feed.snapshot["viewer"] = {"person": "helpdesk", "roles": ["member"], "can": ["wear", "clap"]}
	_check(_button_texts(shop._actions(cap)) == ["🤖 Agents watch · only people buy"],
		"an agent viewer cannot buy (got %s)" % [_button_texts(shop._actions(cap))])
	_reset()
	var only := {"id": "x-hat", "slot": "hat", "price": 10, "locked": true, "lock_reason": "Only for Bob", "level_min": 1}
	_check(_button_texts(shop._actions(only)) == ["🔒 Only Bob can buy"], "an item for someone else (got %s)" % [_button_texts(shop._actions(only))])
	var crown: Dictionary = shop._catalog()["crown"]
	_check(_button_texts(shop._actions(crown)) == ["Unlocks at level 4"], "a level lock (got %s)" % [_button_texts(shop._actions(crown))])
	var smoke := {"id": "x-cigar", "slot": "smoke", "price": 0}
	var sb := shop._actions(smoke)
	_check(_button_texts(sb) == ["✓ In your pack · for smoke breaks"] and sb[0].disabled, "a smoke item stays in the pack (no Use it)")
	# the dock shows the description
	shop._sel = "cap"
	shop._build_dock()
	var d := shop._dock.find_child("Description", true, false) as Label
	_check(d != null and d.text.begins_with("A soft six-panel cap"), "the dock shows what the item is")


func _upgrades(shop: ShopPanel) -> void:
	_reset()
	shop._sel = "upgrade:espresso-bar"
	shop._build_dock()
	var b := shop._dock.find_child("DonateMain", true, false) as Button
	_check(b != null and b.text == "🏢 Donate 25 🪙" and not b.disabled, "an upgrade in the dock: Donate 25 (got %s)" % (b.text if b else "none"))
	for u: Dictionary in Feed.snapshot["shop"]["upgrades"]:
		if u["id"] == "espresso-bar":
			u["funded"] = 192
	shop._build_dock()
	b = shop._dock.find_child("DonateMain", true, false) as Button
	_check(b != null and b.text == "🏢 Donate 8 🪙", "less is left: the rest (got %s)" % (b.text if b else "none"))
	shop._sel = "upgrade:living-wall"
	shop._build_dock()
	b = shop._dock.find_child("DonateMain", true, false) as Button
	_check(b != null and b.text == "✓ Active in the office" and b.disabled, "a done upgrade is active (got %s)" % (b.text if b else "none"))
	Feed.snapshot["viewer"] = null
	shop._sel = "upgrade:snack-bar"
	shop._build_dock()
	b = shop._dock.find_child("DonateMain", true, false) as Button
	_check(b != null and b.text == "Only members can give" and b.disabled, "a guest cannot give (got %s)" % (b.text if b else "none"))
	_reset()


func _cards_and_rooms() -> void:
	_reset()
	_check(Words.cards_name() == "cards" and Words.cards_icon() == "🃏", "an office that does not name its cards: cards, 🃏")
	Feed.snapshot["collectibles"]["name"] = "Trading Cards"
	Feed.snapshot["collectibles"]["icon"] = "🎴"
	var p := PersonCard.card_progress("alice", 2, true)
	_check(p == "🎴 2 of 3 " + WorldWords.name_in("Trading Cards") + " · 1 more for a focus room of your own", "card progress in the office's words (got %s)" % p)
	var every := func(_purpose: String) -> bool: return true
	var lines := RulesPanel.room_lines(every)
	var signs := lines.map(func(l: Array) -> String: return String(l[0]))
	_check(signs == ["🗣️", "☀️", "🔑", "🎴", "🛡️"], "the rooms: meeting, terrace, focus rooms, cards, shield (got %s)" % [signs])
	_check(String(lines[1][1]) == "Roof terrace: " + WorldWords.name_in("Staff") + " and up (Lv 5, 750 XP). Others are stopped at the rope.",
		"the terrace's level, by the office's level names (got %s)" % lines[1][1])
	_check(String(lines[2][1]).begins_with("Focus rooms: " + WorldWords.name_in("Principal") + " and up (Lv 6, 1,200 XP) rent one for 40 🪙 a day")
		and String(lines[2][1]).ends_with("3 rooms, one renter each."), "the focus rooms' level, rent and number (got %s)" % lines[2][1])
	_check(String(lines[3][1]).begins_with("Collect 3 " + WorldWords.name_in("Trading Cards") + ": a focus room of your own, for good"), "cards for a room (got %s)" % lines[3][1])
	_check(RulesPanel.room_lines(func(purpose: String) -> bool: return purpose != "focus").size() == 2,
		"a layout with no focus rooms: no rent, cards or shield")
	_check(RulesPanel.room_lines(func(_purpose: String) -> bool: return false).is_empty(), "a layout with no rooms: no section")
	Feed.snapshot["office"]["features"]["collectibles"] = false
	_check(not RulesPanel.room_lines(every).any(func(l: Array) -> bool: return l[0] == "🎴"), "collectibles off: no cards line")
	_reset()


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL: " + what)
	elif OS.get_environment("TEST_VERBOSE") == "1":
		print("ok: " + what)


## The "Trying on" list: ★ on the viewer and their agents, "(you)" after the viewer. A right-to-left name there is
## isolated from the words around it (they showed on the name's other side); a name alone is as it is.
func _trying_on(shop: ShopPanel) -> void:
	_reset()
	var snap := _base.duplicate(true)
	var me := OfficeActions.me()
	var agent := ""
	for p: Dictionary in snap["people"]:
		if p["id"] == me:
			p["name"] = "שרה כהן"
		elif String(p.get("owner", "")) == me and p.get("shown", true):
			p["name"] = "רובי"
			agent = String(p["id"])
		elif p["id"] == "bob":
			p["name"] = "דנה לוי"
	Feed.apply_snapshot(snap)
	var hud := Hud.new()
	hud.office = Office.new()
	for p: Dictionary in Feed.shown_people():
		hud.office.characters[String(p["id"])] = null
	shop.hud = hud
	shop._fill_people()
	var items := {}
	for i in shop._people_ids.size():
		items[shop._people_ids[i]] = shop._people.get_item_text(i)
	_check(items.get(me) == WorldWords.sentence("★ " + WorldWords.name_in("שרה כהן") + "  (you)") and items.get("bob") == "דנה לוי"
		and (agent.is_empty() or not items.has(agent) or items[agent] == WorldWords.sentence("★ " + WorldWords.name_in("רובי"))),
		"the names in the list, isolated beside its words (got %s)" % [items.values().map(func(t: String) -> String: return t.c_escape())])
	shop.hud = null
	hud.office.free()
	hud.free()
	_reset()


func _sport_rules() -> void:
	var s := {"per_minute": 1, "daily_cap_minutes": 90, "percent": {"health_connect": 100, "photo": 70, "peer": 70},
		"active_day_minutes": 20, "weekly": {"days": 4, "xp": 50}, "monthly": {"xp": 150, "min_gain_minutes": 60}, "pay_days": 7}
	var lines := RulesPanel.sport_lines(s)
	_check(lines.size() == 4 and lines[0][0] == "+1 XP" and String(lines[0][1]).ends_with("up to 90 minutes a day"),
		"sport: XP for each active minute, up to the day's cap (got %s)" % [lines])
	_check(lines[1][0] == "+50 XP" and String(lines[1][1]).begins_with("When you have 4 active days in a week")
		and String(lines[1][1]).ends_with("days with 20 active minutes or more"), "sport: the weekly bonus")
	_check(lines[2][0] == "+150 XP" and String(lines[2][1]).ends_with("(at least 60 more)"), "sport: the month's award")
	_check(lines[3] == ["", "Minutes on a proof photo or a teammate's word count 70 %. Your phone's minutes count in full. Only the last 7 days can still earn XP, and no day before you joined."],
		"sport: what counts (got %s)" % [lines[3]])
	s["monthly"] = {"xp": 0, "min_gain_minutes": 60}
	s["percent"] = {"health_connect": 90, "photo": 60, "peer": 50}
	lines = RulesPanel.sport_lines(s)
	_check(lines.size() == 3 and String(lines[2][1]).begins_with("Minutes on a proof photo count 60 %, a teammate's word 50 %. Your phone's minutes count 90 %."),
		"sport: no award line at 0 XP; each source's percent (got %s)" % [lines])
