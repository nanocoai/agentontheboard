extends Node
## No office or code words in a sport world (docs/worlds.md, WorldWords): a friends' padel or soccer club never sees
## the office's work words. A word list (WORDS: PR, merge, review, LGTM, ship, desk, office, task, bug, agent, commit,
## inbox, work and more; proof too, which a club calls activity) is checked against everything a person can see. So are
## the office's texts that have no listed word: a level of the office's after "Lv N" ("Lv 3 Dev"; a friend may be called
## Dev), a crowd sign of the office's ("0 waits!") and a commentary line of the office's ("The ball is ON FIRE. HR has
## been notified.").
## - The club's words for the office's texts (WorldWords.CLUB) and the padel game's club lines, signs and court words:
##   none has an office word; each club text takes only the values its office text has ({0} {1} ...); each office text
##   is still one in the app's code (a text that changed leaves no club text behind).
## - Each club on its demo feed (the padel club, the soccer club): the world and its HUD (cards, buttons, the help
##   line, the tooltips, the name pills' titles), the menu, every person's card, every panel the menu and the cards open
##   with each of their tabs (the shop, the score, how coins work, what's new, my activity, proof, the waits, a hello,
##   the leaderboard, the padel challenge), the toasts of a board and a shop the club does not have, the camera's
##   views; the office's own panels (velocity, the meeting room) do not open there. Ask why is off: the score has no
##   tab for it and its buttons do not name it (a club that turns it on has both). Court 2's coffees owed show their
##   time left and no coins (only a review pays a debt, and a club has none), and the demo's coffee ran out.
## - The padel game in the padel club: its menu (known or not), the pickers, the intro (a ghost match too), a match
##   with its commentary, the crowd's signs and the court's words, the result card, the live lobby, the leave
##   question, its badge and footer lines; and its commentary over whole matches (every line a club can hear).
## - The office keeps its own words.
## The app's name (Agent Office) and its licences (the About panel) are the app's own words, not the office's.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_sport_words.tscn      (TEST_VERBOSE=1 prints every check)

const PADEL_DEMO := "res://demo/padel_feed.json"
const SOCCER_DEMO := "res://demo/soccer.json"
const OFFICE_DEMO := "res://demo/feed.json"
const DEFAULT_PACK := "res://packs/default/pack.json"
## The office's and code's words. Some as they are written only: PR, LGTM, HR and AI in capitals (an away friend's
## stand-in is their ghost in a club), "dev" in small letters (a friend may be called Dev).
const WORDS_CASED := "\\b(PRs?|LGTM|HR|AI|devs?)\\b"
const WORDS := "(?i)\\b(proofs?|pull requests?|merg(e|es|ed|ing)|review(s|ed|er|ers|ing)?|ship(s|ped|ping)?|desks?|offices?|" \
	+ "tasks?|bugs?|agents?|commits?|branch(es)?|deploy\\w*|prod|staging|stand-?ups?|backlog|velocity|invoices?|code|" \
	+ "coding|repos?|rollback|force-push\\w*|hot ?fix(es)?|inbox|work|working|meetings?|intern)\\b"
## Phrases with such a word that are not about work (any case): the app's own name, something that did not work, how
## the coins work, the padel game's demo of two computer players (a game's own words: "Watch AI vs AI"), and who reads the
## photos in a club with a manager (the server's words too: a club never says "agent" to its players).
const ALLOWED := ["Agent Office", "did not work", "does not work", "didn't work", "how coins work", "AI vs AI", "AI demo", "an admin's own AI"]
## The server's answer to Ask why in an office (rules/why.ts): a sport world has Ask why off, so a club shows none of it.
const ASK_ANSWER := "In the last 7 days you earned 0 XP, and waiting cost you 0 XP this season.\n\nName one pull request or task (for example #123) and I will say what it paid, or why it did not."
## The panels a person opens in a club (the About panel is the app's own; the office's own do not open there).
const OFFICE_ONLY := ["velocity", "meeting"]

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _cased := RegEx.create_from_string(WORDS_CASED)
var _words := RegEx.create_from_string(WORDS)
var _allowed := RegEx.create_from_string("(?i)(" + "|".join(ALLOWED.map(func(a: String) -> String: return _re_quote(a))) + ")")
var _seen := 0   ## texts read in the clubs
var _office_level: RegEx            ## an office level after "Lv N" (the office demo's levels)
var _office_signs := {}             ## the office's crowd signs a club does not have (PadelCrowd), as keys
var _office_lines: Array[RegEx] = []   ## the office's commentary lines a club does not have (PadelSim.LINES)
var _twice := RegEx.create_from_string("\\b(\\w+) \\(\\1\\)")   ## a name and the same name in brackets ("Carol (Carol)")
var _read := {}       ## what each panel showed, all its tabs ("padel: news" -> the texts, joined)
var _others: Array = []   ## the club's people besides the viewer, for the states the test adds (_club_states)


func _ready() -> void:
	OfficeActions.local = true
	_office_texts()
	_club_texts()
	_ai_texts()
	await _club("padel", PADEL_DEMO)
	await _club("soccer", SOCCER_DEMO)
	await _padel_game()
	_padel_commentary()
	await _office_keeps()
	print("test_sport_words: %d checks, %s (%d texts read in the clubs)" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed, _seen])
	get_tree().quit(1 if _failed > 0 else 0)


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


func _until(cond: Callable, seconds := 60.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000.0)
	while Time.get_ticks_msec() < end:
		if cond.call():
			return true
		await get_tree().process_frame
	return cond.call()


## The office or code word in a text ("" for none).
func office_word(text: String) -> String:
	var t := _allowed.sub(text, "", true)
	var m := _cased.search(t)
	if m == null:
		m = _words.search(t)
	if m == null:
		m = _office_level.search(t)
	if m == null:
		for re in _office_lines:
			m = re.search(t)
			if m != null:
				break
	if m == null and _office_signs.has(t.strip_edges()):
		return t.strip_edges()
	if m == null:
		m = _twice.search(t)   # a friend plays as themselves: their name once
	return m.get_string() if m != null else ""


static func _level_names(demo: String) -> Array:
	var doc: Variant = JSON.parse_string(FileAccess.get_file_as_string(demo))
	var out := []
	for l: Dictionary in ((doc as Dictionary).get("office", {}) as Dictionary).get("levels", []):
		out.append(String(l.get("name", "")))
	return out


## The office's texts with no listed word, and the levels of the office: built from the office demo and the code, so
## a new level, sign or line of the office's is checked too.
func _office_texts() -> void:
	var names := PackedStringArray()
	var clubs := []   # a level a club has too (Legend) is not the office's own
	for demo: String in [PADEL_DEMO, SOCCER_DEMO]:
		for l: String in _level_names(demo):
			if not l in clubs:
				clubs.append(l)
	for l: String in _level_names(OFFICE_DEMO):
		if not l in clubs:
			names.append(_re_quote(l))
	_check(names.size() >= 5 and "Dev" in names and "Rookie" in clubs,
		"the office's own levels, from its demo (%s; the clubs' %s)" % [", ".join(names), ", ".join(clubs)])
	_office_level = RegEx.create_from_string("\\bLv\\s*\\d+\\s*(·\\s*)?(" + "|".join(names) + ")\\b")
	var club := []
	for side: String in WorldWords.PADEL_SIGNS:
		club.append_array((WorldWords.PADEL_SIGNS[side] as Dictionary).values())
	for sign: String in PadelCrowd.TOP_SIGNS.values() + PadelCrowd.BOTTOM_SIGNS.values():
		if not sign in club:
			_office_signs[sign] = true
	club.clear()
	for k: String in WorldWords.PADEL_LINES:
		club.append_array(WorldWords.PADEL_LINES[k])
	for k: String in PadelSim.LINES:
		for line: String in PadelSim.LINES[k]:
			if not line in club:
				_office_lines.append(RegEx.create_from_string(_re_quote(line).replace("%s", ".+?").replace("%d", "\\d+")))
	_check(_office_signs.has("0 waits!") and _office_lines.size() > 10 and _office_level.search("Lv 3 Dev") != null
		and _office_level.search("Lv 3 Regular") == null and office_word("The ball is ON FIRE. HR has been notified.") != ""
		and office_word("Lv 3 · Dev") != "" and office_word("0 waits!") != "",
		"the office's own signs (%d), commentary lines (%d) and levels are office texts" % [_office_signs.size(), _office_lines.size()])


static func _re_quote(s: String) -> String:
	var out := ""
	for c in s:
		out += ("\\" + c) if c in "\\^$.|?*+()[]{}" else c
	return out


## A text as a string in the code ("..." with its escapes).
static func _lit(text: String) -> String:
	return "\"" + text.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\t", "\\t") + "\""


## Checks texts a person sees in a club: one failure for each text with an office word.
func _clean(where: String, texts: PackedStringArray) -> void:
	var bad := PackedStringArray()
	for t in texts:
		_seen += 1
		var w := office_word(t)
		if not w.is_empty():
			bad.append("\"%s\" (%s)" % [t.replace("\n", " ").left(140), w])
	_check(bad.is_empty(), "%s: no office words (%d texts)%s" % [where, texts.size(), "" if bad.is_empty() else ": " + "; ".join(bad)])


## The texts a person sees in a tree: labels, buttons and their menus, text boxes and what they hint, tooltips, the
## 3D labels; only what is visible.
static func texts_of(n: Node, out: PackedStringArray) -> PackedStringArray:
	if (n is CanvasItem and not (n as CanvasItem).is_visible_in_tree()) or (n is Node3D and not (n as Node3D).is_visible_in_tree()):
		return out
	if n is Label:
		out.append((n as Label).text)
	elif n is RichTextLabel:
		out.append((n as RichTextLabel).get_parsed_text())
	elif n is Button:
		out.append((n as Button).text)
		if n is OptionButton:
			for i in (n as OptionButton).item_count:
				out.append((n as OptionButton).get_item_text(i))
	elif n is LineEdit:
		out.append((n as LineEdit).text)
		out.append((n as LineEdit).placeholder_text)
	elif n is TextEdit:
		out.append((n as TextEdit).text)
		out.append((n as TextEdit).placeholder_text)
	elif n is Label3D:
		out.append((n as Label3D).text)
	if n is Control and not (n as Control).tooltip_text.is_empty():
		out.append((n as Control).tooltip_text)
	for c in n.get_children():
		texts_of(c, out)
	return out


# --- the club's words ------------------------------------------------------------------------------------------------

func _club_texts() -> void:
	var src := _sources("res://app", ".gd") + "\n" + FileAccess.get_file_as_string(DEFAULT_PACK)
	var server := _sources(ProjectSettings.globalize_path("res://").path_join("../server/src").simplify_path(), ".ts")
	var office_vals := RegEx.create_from_string("%[-+ 0#]*[0-9]*(\\.[0-9]+)?[sdfxXc]")
	var club_vals := RegEx.create_from_string("\\{(\\d+)\\}")
	var bad_words := PackedStringArray()
	var bad_vals := PackedStringArray()
	var gone := PackedStringArray()
	for key: String in WorldWords.CLUB:
		var office := key.get_slice("|", 1) if key.contains("|") else key
		var w: Variant = WorldWords.CLUB[key]
		var texts: Array = (w as Dictionary).values() if w is Dictionary else [w]
		var n := office_vals.search_all(office.replace("%%", "")).size()
		for t: String in texts:
			if not office_word(t).is_empty():
				bad_words.append("%s -> %s (%s)" % [office, t, office_word(t)])
			for m in club_vals.search_all(t):
				if int(m.get_string(1)) >= n:
					bad_vals.append("%s -> %s ({%s}: the office's text has %d values)" % [office, t, m.get_string(1), n])
			if not office_vals.search_all(t.replace("%%", "")).is_empty():
				bad_vals.append("%s -> %s (a club's text takes its values as {0} {1} ...)" % [office, t])
		if not src.contains(_lit(office)) and not server.contains(office):
			gone.append(office)
	_check(bad_words.is_empty(), "the club's texts have no office words%s" % ("" if bad_words.is_empty() else ": " + "; ".join(bad_words)))
	_check(bad_vals.is_empty(), "each club text takes only its office text's values%s" % ("" if bad_vals.is_empty() else ": " + "; ".join(bad_vals)))
	_check(gone.is_empty(), "each office text with club words is still in the app's code%s" % ("" if gone.is_empty() else ": " + " | ".join(gone)))
	# the padel game's club lines: the office's moments, in padel words, with the names the office's lines have
	var lines := PackedStringArray()
	var keys_ok := true
	for kind: String in PadelSim.LINES:
		keys_ok = keys_ok and WorldWords.PADEL_LINES.has(kind) and not (WorldWords.PADEL_LINES[kind] as Array).is_empty()
	_check(keys_ok and WorldWords.PADEL_LINES.size() == PadelSim.LINES.size(), "a club's commentary has a line for each moment")
	var tokens := RegEx.create_from_string("\\{[A-Z]+\\}")
	var stray := PackedStringArray()
	for kind: String in WorldWords.PADEL_LINES:
		var have := {}
		for l: String in PadelSim.LINES.get(kind, []):
			for m in tokens.search_all(l):
				have[m.get_string()] = true
		for l: String in WorldWords.PADEL_LINES[kind]:
			lines.append(l)
			for m in tokens.search_all(l):
				if not have.has(m.get_string()):
					stray.append("%s: %s" % [kind, l])
	_check(stray.is_empty(), "a club's lines name only who the office's lines name%s" % ("" if stray.is_empty() else ": " + "; ".join(stray)))
	for side: String in WorldWords.PADEL_SIGNS:
		lines.append_array(PackedStringArray((WorldWords.PADEL_SIGNS[side] as Dictionary).values()))
	lines.append_array(PackedStringArray(WorldWords.PADEL_TURF))
	_clean("the padel game's club lines, signs and court words", lines)
	# the default pack's pets: their lines in each club
	var pack: Variant = JSON.parse_string(FileAccess.get_file_as_string(DEFAULT_PACK))
	var said := PackedStringArray()
	for c: Variant in ((pack as Dictionary).get("cast", []) if pack is Dictionary else []):
		var tricks: Variant = ((c as Dictionary).get("lines", {}) as Dictionary).get("trick", []) if c is Dictionary and (c as Dictionary).get("lines") is Dictionary else []
		for l: Variant in (tricks if tricks is Array else []):
			for k in ["padel", "soccer"]:
				said.append(WorldWords.club_of(String(l), k))
	_check(said.size() > 20, "the default pack's pets have lines (%d)" % said.size())
	_clean("the default pack's pets' lines, in the clubs", said)
	# the formatting itself
	_check(WorldWords.fill("{1} buys {0} a coffee", ["Ana", "Bo"]) == "Bo buys Ana a coffee", "a club's text says its values in its own order")
	_check(WorldWords.fill("{0} and {1}", ["{1}", "x"]) == "{1} and x", "a value is read once, as it is")
	_check(WorldWords.fill("{0} coins", [25.0]) == "25 coins", "a whole number reads as a whole number")


## The texts of a folder's files of one kind, to find the office's texts in: the app's code, the server's (its
## refusals, which the app shows).
static func _sources(root: String, ext: String) -> String:
	var out := PackedStringArray()
	var dirs := [root]
	while not dirs.is_empty():
		var d: String = dirs.pop_back()
		for sub in DirAccess.get_directories_at(d):
			dirs.append(d.path_join(sub))
		for f in DirAccess.get_files_at(d):
			if f.ends_with(ext):
				out.append(FileAccess.get_file_as_string(d.path_join(f)))
	return "\n".join(out)


## The padel game's texts that say AI for an away person's stand-in (some only a live match reaches: a peer who drops
## or does not come) go through a club's words where the code says them (world_text, WorldWords.of, _w), and each has
## a club text: a club says "ghost". The game's own demo of two computer players ("Watch AI vs AI") is a game's words.
func _ai_texts() -> void:
	var lit := RegEx.create_from_string("\"((?:[^\"\\\\]|\\\\.)*)\"")
	var ai := RegEx.create_from_string("\\bAI\\b")
	var wrap := RegEx.create_from_string("(world_text|WorldWords\\.of|_w)\\(\\s*$")
	var found := 0
	var bad := PackedStringArray()
	for f in DirAccess.get_files_at("res://app/padel"):
		if not f.ends_with(".gd"):
			continue
		var lines := FileAccess.get_file_as_string("res://app/padel/" + f).split("\n")
		for i in lines.size():
			if lines[i].strip_edges().begins_with("#"):
				continue
			for m in lit.search_all(lines[i]):
				var t := m.get_string(1).c_unescape()
				if ai.search(_allowed.sub(t, "", true)) == null:
					continue
				found += 1
				var keyed := WorldWords.CLUB.keys().any(func(k: String) -> bool: return k == t or k.ends_with("|" + t))
				if wrap.search(lines[i].left(m.get_start())) == null or not keyed:
					bad.append("%s:%d \"%s\"" % [f, i + 1, t])
	_check(found >= 10 and bad.is_empty(), "the padel game's AI texts (%d) go through a club's words%s" % [found,
		"" if bad.is_empty() else ": " + "; ".join(bad)])


# --- a club, on its demo feed ------------------------------------------------------------------------------------------

func _club(kind: String, demo: String) -> void:
	_check(Feed.load_file(demo) == OK, "%s: the demo feed loads" % kind)
	_check(WorldWords.sport() == kind and WorldWords.is_club(), "%s: the world is a club (%s)" % [kind, WorldWords.sport()])
	_check(WorldWords.of("This office has no shop.") == "This club has no shop.", "%s: a club's words for an office text" % kind)
	var w := WorldTheme.instantiate(Feed.office())
	var world := w as SportWorld
	_check(world != null, "%s: a sport world" % kind)
	if world == null:
		if w != null:
			w.free()
		return
	add_child(world)
	_check(await _until(func() -> bool: return world.is_crowd_ready(), 120.0), "%s: the club loads with its people" % kind)
	var hud := WorldTheme.hud(Feed.office()) as WorldHud
	hud.office = world
	add_child(hud)
	await _frames(3)
	_clean("%s: the world (its signs, boards and name pills)" % kind, texts_of(world, PackedStringArray()))
	_clean("%s: the HUD" % kind, texts_of(hud, PackedStringArray()))
	if world is PadelWorld:   # the demo's coffee owed ran out, as a club's does: only a review pays a debt
		var states: Array = []
		for o: Variant in PadelOffice.matches().get("owes", []):
			states.append(String((o as Dictionary).get("state", "")) if o is Dictionary else "?")
		_check(states == ["lapsed"], "%s: the demo's coffee owed ran out, unpaid (%s)" % [kind, states])
	_club_states(kind)
	await _frames(3)
	_check(not OfficeActions.can("ask_why") and not bool((Feed.office().get("features", {}) as Dictionary).get("ask_why", true)),
		"%s: Ask why is off, as a sport world's server has it (its answers speak of work)" % kind)
	if world is PadelWorld:
		var tv_lines := PackedStringArray()
		for l: Dictionary in PadelOffice.tv_lines():
			tv_lines.append("%s %s" % [l.get("text", ""), l.get("sub", "")])
		_clean("%s: court 2's board lines (a ghost match, coffees owed)" % kind, tv_lines)
		_check(" | ".join(tv_lines).contains("ghost match vs %s ·" % WorldWords.name_in(Words.name_of(_others[0]))),
			"%s: court 2's board has the ghost match (%s)" % [kind, " | ".join(tv_lines)])
		var tv := world.find_children("*", "PadelTv", true, false)
		_check(tv.size() == 1 and (tv[0] as PadelTv).text().begins_with("🎾 PADEL · CLUB LEAGUE"), "%s: court 2's board is the club's" % kind)
		if not tv.is_empty():
			_clean("%s: court 2's board" % kind, PackedStringArray([(tv[0] as PadelTv).text()]))
		await _debts(kind)
	# the pets in the club (the soccer demo's Ana has one): what they say
	var pet_lines := PackedStringArray()
	for id: String in world.pets:
		var pet: OfficePet = world.pets[id]
		if is_instance_valid(pet):
			pet_lines.append_array(pet.lines)
	_clean("%s: the pets' lines (%d pets)" % [kind, world.pets.size()], pet_lines)
	# what the shop says each thing is
	var descs := PackedStringArray()
	for it: Dictionary in Feed.snapshot.get("shop", {}).get("catalog", []):
		descs.append(ShopPanel.description(it))
	_clean("%s: what the shop says each thing is" % kind, descs)
	# on a phone: the world's cards are one line each
	Layout.force(true)
	await _frames(2)
	_clean("%s: the HUD on a phone" % kind, texts_of(hud, PackedStringArray()))
	Layout.force(false)
	await _frames(2)
	# the name pills' titles, for everyone
	var titles := PackedStringArray()
	for p: Dictionary in Feed.shown_people():
		titles.append(NamePills.state_words(String(Feed.presence(String(p["id"])).get("state", "around"))))
	for st in ["working", "around", "away", "offline"]:
		titles.append(NamePills.state_words(st))
	_clean("%s: the name pills' titles" % kind, titles)
	# the panels, the cards, the tabs
	await _panel(hud, kind, "menu")
	for p: Dictionary in Feed.shown_people():
		await _panel(hud, kind, "card", String(p["id"]))
	await _panel(hud, kind, "card", "bot:nova")   # someone not in the feed: the card says they left
	for k: String in ["shop", "score", "rules", "news", "activity", "proof", "waits", "leaderboard", "match"]:
		await _panel(hud, kind, k)
	hud.open_panel("score", "ask")
	await _frames(3)
	var score_tabs := _tabs(hud._panel).map(func(b: Button) -> String: return b.text.strip_edges())
	_check(hud._panel is ScorePanel and (hud._panel as ScorePanel)._tab == "paid" and score_tabs.size() == 3
		and not "Ask why" in score_tabs and (hud._panel as ScorePanel).who() == OfficeActions.me(),
		"%s: the score panel has no Ask why tab; asked for it, it shows your own Paid (%s)" % [kind, ", ".join(score_tabs)])
	hud.close_panel()
	var menu_read := String(_read.get("%s: menu" % kind, ""))
	var card_read := String(_read.get("%s: card %s" % [kind, OfficeActions.me()], ""))
	_check(menu_read.contains("📜  My coins, line by line") and card_read.contains("📜 My coins, line by line")
		and not (menu_read + card_read).contains("paid ·"), "%s: the menu's and your card's way to the score speaks of your coins" % kind)
	await _ask_on(hud, kind)
	await _frames(2)
	var score := String(_read.get("%s: score" % kind, ""))
	_check(not score.is_empty() and not score.contains("Why didn't Sunday's padel count?"),
		"%s: nothing shows the questions or their answers" % kind)
	var news := String(_read.get("%s: news" % kind, ""))
	_check(news.contains("Idea done | done |") and news.contains("Idea planned") and news.contains("A plan")
		and news.contains("A fix"), "%s: what's new shows the ideas (a built one is done), the roadmap and a fix" % kind)
	# each thing in the shop, picked: its words and buttons
	var me := OfficeActions.me()
	for it: Dictionary in Feed.snapshot.get("shop", {}).get("catalog", []):
		hud.open_panel("shop", "try:%s:%s:%s" % [me, String(it.get("tab", "")), String(it["id"])])
		await _frames(2)
		_clean("%s: the shop, on %s" % [kind, it["id"]], texts_of(hud, PackedStringArray()))
	hud.close_panel()
	await _frames(2)
	var other := String((Feed.shown_people()[1] as Dictionary)["id"])
	await _panel(hud, kind, "score", other)
	await _panel(hud, kind, "hello", other)
	if kind == "padel":
		await _panel(hud, kind, "padel")
		var sheet := String(_read.get("%s: padel" % kind, ""))
		var bob := WorldWords.name_in(Words.name_of(_others[0]))   # names in sentences come isolated
		var carol := WorldWords.name_in(Words.name_of(_others[1]))
		_check(sheet.contains("or play %s's ghost" % bob) and sheet.contains("🎾 You challenged %s · 20" % carol)
			and sheet.contains("Play %s's ghost now: the result counts." % carol) and sheet.contains("👻 Ghost match vs %s" % carol),
			"%s: the challenge sheet: an accepted challenge, one not answered (a ghost match), one to answer" % kind)
	for k: String in OFFICE_ONLY:
		hud.open_panel(k)
		await _frames(2)
		_check(hud._panel == null, "%s: the office's %s panel does not open in a club" % [kind, k])
		hud.close_panel()
	# the toasts: a board the club does not have, a shop it turns off, the camera's views; the menu's light words
	hud.open_panel("board")
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var feats: Dictionary = snap["office"].get("features", {})
	feats["shop"] = false
	snap["office"]["features"] = feats
	Feed.apply_snapshot(snap)
	hud.open_panel("shop")
	hud.next_view()
	await _frames(3)
	var toasts := texts_of(hud.toasts, PackedStringArray())
	_check(toasts.has("This club has no shop.") and toasts.has("This club has no board."), "%s: the club's toasts (%s)" % [kind, " | ".join(toasts)])
	_clean("%s: the toasts" % kind, toasts)
	_clean("%s: the light's words" % kind, PackedStringArray([WorldWords.of("Light: the office's own time"),
		WorldWords.of("TV mode follows the office's own time")]))
	hud.queue_free()
	world.queue_free()
	await _frames(3)


## Court 2's board with only the coffees owed (_club_states: one open, one paid): their time left or "debt paid", and
## no coins (a debt's coins come with a review, and a club has none).
func _debts(kind: String) -> void:
	var was: Dictionary = Feed.snapshot
	var only: Dictionary = was.duplicate(true)
	(only["matches"] as Dictionary)["challenges"] = []
	(only["matches"] as Dictionary)["results"] = []
	Feed.apply_snapshot(only)
	var lines := PackedStringArray()
	for l: Dictionary in PadelOffice.tv_lines():
		lines.append("%s · %s" % [l.text, l.sub])
	var me := Words.name_of(OfficeActions.me())
	_check(lines == PackedStringArray(["%s owes %s a coffee ☕ · 1h left" % [WorldWords.name_in(Words.name_of(_others[0])), WorldWords.name_in(me)],
		"%s bought %s a coffee ☕ · debt paid" % [WorldWords.name_in(Words.name_of(_others[1])), WorldWords.name_in(me)]]),
		"%s: court 2's board: the coffees owed name no coins (%s)" % [kind, " | ".join(lines)])
	_clean("%s: court 2's board, the coffees owed" % kind, lines)
	Feed.apply_snapshot(was)
	await _frames(2)


## A club that turns Ask why on (its office.yaml): the score has the tab, and the menu and your card have their words as
## ever.
func _ask_on(hud: WorldHud, kind: String) -> void:
	var was: Dictionary = Feed.snapshot
	var on: Dictionary = was.duplicate(true)
	var on_feats: Dictionary = (on["office"] as Dictionary).get("features", {})
	on_feats["ask_why"] = true
	(on["office"] as Dictionary)["features"] = on_feats
	((on["viewer"] as Dictionary)["can"] as Array).append("ask_why")
	Feed.apply_snapshot(on)
	await _frames(2)
	var read := {}
	for k: String in ["score", "menu", "card"]:
		hud.open_panel(k, OfficeActions.me() if k == "card" else "")
		await _frames(3)
		read[k] = " | ".join(texts_of(hud, PackedStringArray()))
		if k == "score":
			read["tabs"] = ", ".join(_tabs(hud._panel).map(func(b: Button) -> String: return b.text.strip_edges()))
		hud.close_panel()
		await _frames(2)
	_check(String(read["tabs"]) == "Paid, Not paid, How coins work, Ask why"
		and String(read["menu"]).contains("📜  My coins, line by line") and String(read["card"]).contains("📜 My coins, line by line"),
		"%s: a club that turns Ask why on has the tab (%s)" % [kind, read["tabs"]])
	Feed.apply_snapshot(was)
	await _frames(2)


## The states a club's demo feed does not have: ideas in every state, the roadmap and a fix in what's new; an answered
## question, as the server answers in an office; and in the padel club, challenges (one accepted, one sent long ago
## and not answered, one to answer), a ghost match's result and coffees owed.
func _club_states(kind: String) -> void:
	var me := OfficeActions.me()
	_others.clear()
	for p: Dictionary in Feed.shown_people():
		if String(p["id"]) != me and String(p.get("kind", "human")) == "human":
			_others.append(String(p["id"]))
	var now := Feed.now()
	var at := func(t: float) -> String: return Time.get_datetime_string_from_unix_time(int(t)) + "Z"
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	var wn: Array = snap.get("whats_new", []) if snap.get("whats_new") is Array else []
	for st: String in ["open", "planned", "building", "done", "declined"]:
		wn.append({"id": "r-" + st, "at": at.call(now - 3600), "kind": "request", "title": "Idea " + st, "by": _others[0],
			"state": st})
	wn.append({"id": "rm-1", "at": at.call(now - 7200), "kind": "roadmap", "title": "A plan", "body": "Soon", "horizon": "next"})
	wn.append({"id": "fx-1", "at": at.call(now - 7200), "kind": "fix", "title": "A fix", "body": "Fixed"})
	snap["whats_new"] = wn
	(snap["scores"][me] as Dictionary)["asks"] = [{"id": "wy:1", "at": at.call(now - 600),
		"question": "Why didn't Sunday's padel count?", "state": "answered", "answer": ASK_ANSWER, "answered_at": at.call(now - 590)}]
	if kind == "padel":
		var mt: Dictionary = snap.get("matches", {}) if snap.get("matches") is Dictionary else {}
		mt["challenges"] = [
			{"id": "c-acc", "from": _others[0], "to": me, "stake": 20, "at": at.call(now - 60), "state": "accepted"},
			{"id": "c-out", "from": me, "to": _others[1], "stake": 20, "at": at.call(now - 7200), "state": "open"},
			{"id": "c-in", "from": _others[2], "to": me, "stake": 15, "at": at.call(now - 30), "state": "open"},
			{"id": "c-fr", "from": _others[3], "to": me, "stake": 0, "at": at.call(now - 40), "state": "open"}]
		mt["results"] = [{"winner": me, "loser": _others[0], "stake": 20, "ghost": true, "score": "6-4", "at": at.call(now - 3600)}]
		mt["owes"] = [{"person": _others[0], "to": me, "until": at.call(now + 3600), "state": "open"},
			{"person": _others[1], "to": me, "until": at.call(now - 3600), "state": "paid"}]
		snap["matches"] = mt
	Feed.apply_snapshot(snap)


## Opens a panel, reads it, then each of its tabs in turn (its toggle buttons), and closes it.
func _panel(hud: WorldHud, kind: String, panel: String, arg := "") -> void:
	if panel != "leaderboard":
		hud.open_panel(panel, arg)
		await _frames(3)
	var name := "%s: %s%s" % [kind, panel, (" " + arg) if not arg.is_empty() else ""]
	if panel == "leaderboard":   # the HUD's box (set without keeping the setting), and the phone's sheet
		hud.leaderboard.visible = true
		await _frames(2)
		_clean(name, texts_of(hud.leaderboard, PackedStringArray()))
		hud.leaderboard.visible = false
		var lb: Sheet = Hud.PANELS["leaderboard"].new()
		lb.hud = hud
		hud.root.add_child(lb)
		await _frames(3)
		_clean(name + " (a phone's)", texts_of(lb, PackedStringArray()))
		lb.queue_free()
		await _frames(2)
		return
	var sheet := hud._panel
	_check(sheet != null, "%s opens" % name)
	if sheet == null:
		return
	var all := texts_of(hud, PackedStringArray())
	_clean(name, all)
	var n := _tabs(sheet).size()
	for i in n:
		var tabs := _tabs(hud._panel) if hud._panel != null else []
		if i >= tabs.size():
			break
		var b: Button = tabs[i]
		var tab := b.text.strip_edges()
		b.button_pressed = true
		b.pressed.emit()
		await _frames(3)
		var t := texts_of(hud, PackedStringArray())
		_clean("%s, tab %s" % [name, tab], t)
		all.append_array(t)
	_read[name] = " | ".join(all)
	hud.close_panel()
	await _frames(2)


static func _tabs(n: Node) -> Array:
	if n == null:
		return []
	return n.find_children("*", "Button", true, false).filter(func(b: Button) -> bool:
		return b.toggle_mode and b.is_visible_in_tree() and not b.disabled)


# --- the padel game in the padel club ----------------------------------------------------------------------------------

func _padel_game() -> void:
	_check(Feed.load_file(PADEL_DEMO) == OK, "the padel club's demo feed loads for the padel game")
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.hud.record = true
	g.open({"mode": "menu", "seed": 7, "bet": 20})
	_check(g.words == "padel" and g.sim.lines == WorldWords.PADEL_LINES and g.sim.text_of.is_valid(),
		"the padel game in a club has the club's words")
	var a := g.agent_of(g.me_id)
	_check(String(a["name"]) == "Alice", "a friend plays as themselves (%s)" % a["name"])
	await _frames(3)
	g.me_known = false
	g.show_menu()
	await _frames(3)
	g.me_known = true
	for screen in ["pick_me", "pick_vs"]:
		g.screen = screen
		await _frames(3)
	g.confirm_leave = true
	await _frames(3)
	g.confirm_leave = false
	g.screen = "lobby"
	await _frames(3)
	var said := PackedStringArray()
	for mode in ["cpu", "demo"]:
		g.start(mode)
		said.append(g.intro_line())
		for i in 600 * 8:
			g._process(0.1)
			if i % 20 == 19:
				await get_tree().process_frame
			if g.sim.state == "end" and g.sim.state_t > 3.0:
				break
		await _frames(3)
		said.append(g.result_footer())
		said.append(g.leave_note())
	_clean("the padel game's Label3D (the crowd's signs, the court's words)", texts_of(g, PackedStringArray()))
	var drawn := PackedStringArray(g.hud.drawn.keys())
	# a phone held upright: its menu and a start card (PadelPhone)
	g.hud.drawn.clear()
	Layout.force(true)
	g.show_menu()
	await _frames(3)
	g.start("cpu")
	await _frames(3)
	var on_phone := PackedStringArray(g.hud.drawn.keys())
	Layout.force(false)
	g.queue_free()
	await _frames(2)
	# a ghost match, and a challenge's match
	var gh := PadelGame.new()
	add_child(gh)
	gh.set_process(false)
	gh.hud.record = true
	gh.open({"mode": "cpu", "ghost": true, "match": "c-demo", "seed": 3})
	await _frames(3)
	said.append(gh.intro_line())
	said.append(gh.badge_text())
	said.append(gh.result_footer())
	gh.report_state = "refused"
	said.append(gh.result_footer())
	said.append(gh.leave_note())
	said.append(gh.world_text("The office's live room can't be reached. You play %s's AI instead.", ["Bob"]))
	said.append(PadelGear.effects_text({"rarity": "club"}))
	drawn.append_array(PackedStringArray(gh.hud.drawn.keys()))
	_check(drawn.size() > 40, "the padel game drew its screens (%d texts)" % drawn.size())
	for t in ["You vs a friend · 20 coins each · winner takes the pot", "← Club (Esc)", "WHICH ONE IS YOU?", "CHALLENGE WHO?"]:
		_check(drawn.has(t), "the padel game says \"%s\"" % t)
	# a club has no rule to say there: whoever plays may (the panel says who waits on the viewer: PadelSheet.rule_text)
	var rules := Array(drawn + on_phone).filter(func(t: String) -> bool: return t.begins_with("Rule") or t.contains("waiting on you"))
	_check(Array(on_phone).has("Two players") and Array(on_phone).has("PADEL CHALLENGE") and rules.is_empty(),
		"the menu and the start card say no rule, on a computer and on a phone (got %s; the phone drew %d texts)" % [rules, on_phone.size()])
	_check(Array(drawn).any(func(t: String) -> bool: return t.contains(" buys ") and t.contains("a coffee ☕")),
		"the result card says who buys the coffee")
	_clean("the padel game's screens, as drawn", drawn)
	_clean("the padel game's lines", said)
	gh.queue_free()
	await _frames(2)
	await _padel_friendly()


## A club's practice and a friendly game have no bet: no screen says a word of coins to win, of a pot or of a coffee.
func _padel_friendly() -> void:
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.hud.record = true
	g.open({"mode": "menu", "seed": 7})
	await _frames(3)
	_check(g.bet == 0 and g.hud.drawn.has("Practice: no coins, nothing counts"), "a club's practice has no bet (%d)" % g.bet)
	g.screen = "pick_vs"
	await _frames(3)
	g.screen = "lobby"
	await _frames(3)
	g.start("cpu")
	var said := {}
	for i in 600 * 8:
		g._process(0.1)
		said[g.hud._ticker] = true
		if i % 20 == 19:
			await get_tree().process_frame
		if g.sim.state == "end" and g.sim.state_t > 3.0:
			break
	await _frames(3)
	var drawn := PackedStringArray(g.hud.drawn.keys())
	_check(drawn.has("FRIENDLY") and Array(drawn).any(func(t: String) -> bool: return t.contains("Well played, ")),
		"the score bar and the result say a friendly game")
	var stakes := RegEx.create_from_string("(?i)coins each|coffee ☕|\\bpot\\b|on the line")
	var bad := Array(drawn + PackedStringArray(said.keys())).filter(func(t: String) -> bool: return stakes.search(t) != null)
	_check(bad.is_empty(), "and nothing of a pot, a bet or a coffee (%s)" % [bad])
	_clean("the friendly padel game", drawn + PackedStringArray(said.keys()))
	g.queue_free()
	await _frames(2)


## Whole matches with a club's words: everything the commentary says.
func _padel_commentary() -> void:
	var said := {}
	for seed in 12:
		var sim := PadelSim.new()
		sim.lines = WorldWords.PADEL_LINES
		sim.text_of = func(text: String, args: Array) -> String: return WorldWords.club_of(text, "padel", args)
		sim.reseed(seed + 1)
		var a := {"id": "ana", "name": "Ana", "owner": "Ana", "colour": "#3ddc84", "line": ""}
		var b := {"id": "bo", "name": "Bo", "owner": "Bo", "colour": "#4a6cff", "line": ""}
		sim.new_match("demo", a, b, {}, {})
		for i in 60 * 200:
			sim.step()
			for e: Array in sim.drain_fx():
				if e[0] == "s":
					said[String(e[1])] = true
			if sim.state == "end" and sim.state_t > 3.0:
				break
	var lines := PackedStringArray(said.keys())
	_check(lines.size() > 20, "whole matches say many lines (%d)" % lines.size())
	_check(lines.has("Welcome to the Club Open! Pot: 40 coins. Loser buys the coffee ☕"), "the club's welcome")
	_check(Array(lines).any(func(l: String) -> bool: return l.ends_with("a coffee ☕") and l.contains(" wins! ")),
		"the club's stake at the end")
	_clean("a club's padel commentary over whole matches", lines)


# --- the office keeps its words ---------------------------------------------------------------------------------------

func _office_keeps() -> void:
	_check(Feed.load_file(OFFICE_DEMO) == OK, "the office's demo feed loads")
	_check(not WorldWords.is_club() and WorldWords.of("This office has no shop.") == "This office has no shop."
		and WorldWords.of("%s's agent", ["Bob"]) == "Bob's agent", "the office keeps its texts")
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.hud.record = true
	g.open({"mode": "menu"})
	await _frames(3)
	_check(g.words.is_empty() and g.hud.drawn.has("Your agent vs a teammate's agent · 20 coins each · winner takes the pot"),
		"the office's padel game keeps its words")
	var signs := texts_of(g, PackedStringArray())
	_check(signs.has("LGTM") and signs.has("AGENT"), "and its crowd's signs and court words")
	g.queue_free()
	await _frames(2)
	# a person with no avatar name plays as an agent with their own first name (every office that setup makes): the
	# office still names the owner ("Alice's agent" on the menu card, "Alice · Alice" over the player, the pickers)
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	for p: Dictionary in snap.get("people", []):
		if p.get("avatar") is Dictionary:
			(p["avatar"] as Dictionary).erase("name")
	Feed.apply_snapshot(snap)
	var g2 := PadelGame.new()
	add_child(g2)
	g2.set_process(false)
	g2.hud.record = true
	g2.open({"mode": "menu"})
	await _frames(3)
	var a := g2.agent_of(g2.me_id)
	var owner := String(a["owner"])
	_check(not owner.is_empty() and String(a["name"]) == owner and g2.hud._owner(a) == owner
		and g2.hud.drawn.has("%s's agent" % WorldWords.name_in(owner)), "the office's padel game names an agent's owner, also when the agent has its person's name (%s's agent, %s · %s)" % [owner, a["name"], g2.hud._owner(a)])
	g2.queue_free()
	await _frames(2)
