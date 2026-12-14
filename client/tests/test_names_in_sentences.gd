extends Node
## Names inside sentences (spec/docs/model.md, Names): a name the app puts into a sentence is isolated
## (WorldWords.name_in: FSI before it, PDI after it), and the sentence goes to its label through WorldWords.sentence or
## sentence_line, which balance the isolates and put the mark of the sentence's own direction in front where Godot
## needs one. Checked by laying the sentences out with Godot's text server (where each character shows, from left to
## right), as a label shows them:
## - the six shapes of the app's and the server's sentences, with a right-to-left (Hebrew, Arabic) winner, loser,
##   first word and last word, with "!" and digits in the names: the score is never reversed, a "!" stays where it
##   belongs (the sentence's after the name, a name's own on its left, as the name shows alone), an English sentence
##   stays left to right, and a sentence that starts with a right-to-left
##   name too (Godot's own direction reads the first letter of the whole text, also one inside an isolate: without
##   the mark, "<name> joined 2 days ago." showed from right to left as a whole, and "🏆 <name> won" too); a Hebrew
##   sentence that starts with a Latin name stays right to left;
## - before (names as they are, no isolate, no mark): the loser's score showed reversed, a name's own "!" at the end of
##   a sentence ("Ana and <name!>") on the other side of the name than when it shows alone, and a sentence that starts
##   with a right-to-left name from right to left;
## - name_in cleans a name of its own direction controls, so its isolate stays whole;
## - sentence and sentence_line: a PDI with no open isolate goes, an isolate still open at the end is closed, at most
##   ISOLATE_DEPTH one inside another, the other isolates and the embeddings go; a cut counts the isolates' ends and
##   the mark, and never leaves an isolate open; a sentence without an isolate stays as it is (no mark);
## - the office's own words (its theme's place and seat, its currency's symbol) in the app's sentences: a right-to-left
##   one is isolated (WorldWords.word_in), and the sentence reads from left to right, also one that starts with it.
## A scene (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_names_in_sentences.tscn      (TEST_VERBOSE=1 prints every check)

const FSI := "\u2068"
const PDI := "\u2069"
const LRM := "\u200e"
const RLM := "\u200f"
## Names: right-to-left ones (Hebrew, Arabic), with "!" or a digit at their end, and a Latin one
const DANA := "דנה"
const MACCABI := "מכבי 2"
const SARA := "سارة"
const DANA_BANG := "דנה!"
const ANA := "Ana"
const FLAG := "🇪🇺"

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"


func _ready() -> void:
	_name_in()
	_direction()
	_strong()
	_shapes()
	_before()
	_balance()
	_cuts()
	_own_words()
	print("test_names_in_sentences: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _name_in() -> void:
	_eq(WorldWords.name_in(DANA), FSI + DANA + PDI, "a name in a sentence is isolated: FSI before it, PDI after it")
	# a name with direction controls of its own (an older server's): cleaned first, so its isolate stays whole
	_eq(WorldWords.name_in(RLM + DANA + "\u202ex" + FSI + PDI), FSI + DANA + "x" + PDI,
		"name_in takes the name's own direction controls out (a mark, an override, an isolate)")
	_eq(WorldWords.name_in(" Ana\n"), FSI + "Ana" + PDI, "name_in: the name on one line, without spaces at its ends")
	# a name alone needs nothing: a label shows it in its own direction
	_check(WorldWords.is_rtl(DANA_BANG) and not WorldWords.is_rtl(ANA), "a name alone keeps its own direction")


## WorldWords reads a text's direction character by character (its first strong one, WorldWords.STRONG: a letter or a
## sign of a right-to-left script or RLM, ALM: right to left; any other or LRM: left to right), not by laying the text
## out: the same direction as Godot's text server gives a label (auto direction), for each right-to-left script in use
## and for a text that starts with a digit, an emoji, punctuation, a mark, a name's isolate or a sign that counts as a
## letter (a flag, a Roman numeral, a Devanagari digit, a squared letter; the Hebrew maqaf, geresh and gershayim and
## the Arabic question mark before a Latin word), and a name of one rare letter (Han, Arabic).
func _direction() -> void:
	var syriac := char(0x072b) + char(0x0720) + char(0x0721) + char(0x0710)
	var thaana := char(0x078b) + char(0x07a8) + char(0x0788) + char(0x07ac)
	var nko := char(0x07d2) + char(0x07de) + char(0x07cf)
	var adlam := char(0x1e900) + char(0x1e923) + char(0x1e924)
	var samples := [ANA, DANA, SARA, syriac, thaana, nko, adlam, "2 " + DANA, "🏆 " + DANA, "!" + DANA, "(" + ANA + ")",
		LRM + DANA, RLM + ANA, char(0x061c) + ANA, FSI + DANA + PDI + " joined 2 days ago.", FSI + ANA + PDI + " " + DANA,
		"123", "🏆", "", "Ana " + DANA, DANA + " Ana", FLAG + " " + DANA, FLAG + " " + FSI + DANA + PDI, char(0x2163) + " " + DANA,
		char(0x0968) + " " + DANA, char(0x1f19a) + " " + DANA, char(0x05be) + ANA, char(0x05f3) + ANA,
		char(0x05f4) + ANA + char(0x05f4) + " " + DANA, char(0x061f) + " " + ANA, char(0x0663) + " " + ANA, char(0x02c8) + DANA,
		"1" + char(0xfe0f) + char(0x20e3) + " " + DANA, FSI + char(0x20bb7) + PDI + " " + DANA, FSI + char(0x088f) + PDI + " won"]
	for s: String in samples:
		var shown := bool(_layout(s)["rtl"]) if not s.is_empty() else false
		_check(WorldWords.is_rtl(s) == shown, "the direction read letter by letter is Godot's for \"%s\" (%s)" % [s.c_escape(),
			"right to left" if shown else "left to right"])


## The list of strong characters (WorldWords.STRONG) against Godot's own reading of each: every letter Godot knows (a name
## can be one rare Han letter), the first and the last of every range, and every character of the blocks a sentence of
## the office may start with beside its letters (Latin, the punctuation, currency signs, letterlike signs, Roman
## numerals, arrows, circled letters, shapes, emoji). Unicode has filled these blocks, so a newer Godot reads no new
## character in them; new letters of a newer Godot that the list does not have fail here.
func _strong() -> void:
	var other := PackedStringArray()
	var read := {}
	for r: String in WorldWords.STRONG.split(" "):
		read[r.get_slice("-", 0).hex_to_int()] = true
		read[r.get_slice("-", 1).hex_to_int()] = true
	_check(read.size() > 200 and read.has(0xaa) and not read.has(0), "the list's ranges are read (%d ends)" % read.size())
	for u: int in read:
		if WorldWords._first_strong(char(u), false).is_empty():
			other.append("%x: not strong" % u)
	for block: Array in [[0x20, 0x2ff], [0x2010, 0x2027], [0x20a0, 0x20c0], [0x2100, 0x218b], [0x2190, 0x23ff],
			[0x2460, 0x2b73], [0x1f300, 0x1f6d7], [0x1f900, 0x1fa53]]:
		for u in range(block[0], block[1] + 1):
			read[u] = true
	read.erase(0x85)   # a new line: the text server lays out the rest as a paragraph of its own
	var ts := TextServerManager.get_primary_interface()
	var letters := 0
	for u in range(0x41, 0x40000):
		if ts.is_valid_letter(u):
			read[u] = true
			letters += 1
	_check(letters > 100000 and ts.is_valid_letter(0x20bb7), "the text server knows the letters of every script (%d)" % letters)
	for u: int in read:
		var godot := "L" if not _rtl(char(u) + DANA) else ("R" if _rtl(char(u) + ANA) else "")
		var ours := WorldWords._first_strong(char(u), false)
		if godot != ours:
			other.append("%x: %s, Godot %s" % [u, ours, godot])
	_check(other.is_empty(), "%d characters read as Godot reads them (not: %s)" % [read.size(), other.slice(0, 12)])


## Whether Godot lays a text out from right to left (auto direction), in no font: only its direction is asked.
func _rtl(s: String) -> bool:
	var ts := TextServerManager.get_primary_interface()
	var rid := ts.create_shaped_text(TextServer.DIRECTION_AUTO)
	ts.shaped_text_add_string(rid, s, [], 16)
	ts.shaped_text_shape(rid)
	var rtl := ts.shaped_text_get_inferred_direction(rid) == TextServer.DIRECTION_RTL
	ts.free_rid(rid)
	return rtl


## The six shapes, each with a right-to-left name in every place and a Latin one: the score, the "!", the order of the
## words and the sentence's direction, as Godot lays them out.
func _shapes() -> void:
	for n: String in [DANA, MACCABI, SARA, DANA_BANG]:
		var name := WorldWords.name_in(n)
		var ana := WorldWords.name_in(ANA)
		# 1. the winner first: "<name> beat Ana 6–4" (actions.ts, matches): left to right, the name first, 6–4
		var s1 := WorldWords.sentence("%s beat %s 6–4" % [name, ana])
		var l1 := _layout(s1)
		_check(not l1["rtl"] and _x(l1, s1, n) < _x(l1, s1, "beat") and _x(l1, s1, "beat") < _x(l1, s1, "Ana")
			and _x(l1, s1, "6") < _x(l1, s1, "4"),
			"\"<%s> beat Ana 6–4\": left to right, the name first, the score 6–4 (%s)" % [n, _visual(l1, s1)])
		# 2. the loser: "Ana beat <name> 6–4": the score is not reversed
		var s2 := WorldWords.sentence("%s beat %s 6–4" % [ana, name])
		var l2 := _layout(s2)
		_check(not l2["rtl"] and _x(l2, s2, "Ana") < _x(l2, s2, "beat") and _x(l2, s2, "beat") < _x(l2, s2, n.left(1))
			and _x(l2, s2, "6") < _x(l2, s2, "4"),
			"\"Ana beat <%s> 6–4\": the score reads 6–4 (%s)" % [n, _visual(l2, s2)])
		# 3. the last word with the sentence's "!": "Ana and <name>!": the "!" after the name, on its right
		var s3 := WorldWords.sentence("%s and %s!" % [ana, name])
		var l3 := _layout(s3)
		var bang := s3.length() - 1
		_check(not l3["rtl"] and float(l3["xs"][bang]) > _right_of(l3, s3, n), "\"Ana and <%s>!\": the \"!\" stays after the name (%s)"
			% [n, _visual(l3, s3)])
		# the last word, a name that ends in "!" or a digit itself: "Ana and <name>": its "!" or digit where it shows
		# when the name is alone (on its left)
		var s3b := WorldWords.sentence("%s and %s" % [ana, name])
		var l3b := _layout(s3b)
		var own_end := s3b.length() - 2   # the name's last sign, before its PDI
		_check(not l3b["rtl"] and (float(l3b["xs"][own_end]) < _x(l3b, s3b, n.left(1))) == _ends_left(n),
			"\"Ana and <%s>\": the name's last sign on the side it has when the name is alone (%s)" % [n, _visual(l3b, s3b)])
		# 4. the first word of a sentence: "<name> joined 2 days ago.": left to right, the "." at its end
		var s4 := WorldWords.sentence("%s joined 2 days ago." % name)
		var l4 := _layout(s4)
		_check(s4.begins_with(LRM) and not l4["rtl"] and _x(l4, s4, n.left(1)) < _x(l4, s4, "joined")
			and float(l4["xs"][s4.length() - 1]) > _x(l4, s4, "ago"),
			"\"<%s> joined 2 days ago.\": left to right (an LRM in front), the \".\" at its end (%s)" % [n, _visual(l4, s4)])
		# 5. after an emoji: "🏆 <name> won": left to right
		var s5 := WorldWords.sentence("🏆 %s won" % name)
		var l5 := _layout(s5)
		_check(s5.begins_with(LRM) and not l5["rtl"] and _x(l5, s5, "🏆") < _x(l5, s5, n.left(1)) and _x(l5, s5, n.left(1)) < _x(l5, s5, "won"),
			"\"🏆 <%s> won\": left to right (%s)" % [n, _visual(l5, s5)])
		# 6. two names and a score: "<name> and Ana drew 3–1": left to right
		var s6 := WorldWords.sentence("%s and %s drew 3–1" % [name, ana])
		var l6 := _layout(s6)
		_check(not l6["rtl"] and _x(l6, s6, n.left(1)) < _x(l6, s6, "and") and _x(l6, s6, "3") < _x(l6, s6, "1"),
			"\"<%s> and Ana drew 3–1\": left to right, 3–1 (%s)" % [n, _visual(l6, s6)])
	# a Hebrew sentence that starts with a Latin name: right to left (an RLM in front), the name at its right end
	var he := WorldWords.sentence("%s אמרה שלום" % WorldWords.name_in(ANA))
	var lh := _layout(he)
	_check(he.begins_with(RLM) and lh["rtl"] and _x(lh, he, "Ana") > _x(lh, he, "אמרה"),
		"\"<Ana> אמרה שלום\": right to left (an RLM in front), the name first on the right (%s)" % _visual(lh, he))
	# an English sentence with no isolate, and one whose first letter is outside the isolates: as it is, no mark
	for plain: String in ["Ana beat Bob 6–4", "Ana beat %s 6–4" % WorldWords.name_in(DANA), "Merged 🚀"]:
		_eq(WorldWords.sentence(plain), plain, "no mark where none is needed: %s" % plain.c_escape())
	# the same with sentence_line (a sentence from the server, cleaned for one line)
	var server := "%s beat %s 6–4" % [WorldWords.name_in(DANA), WorldWords.name_in(ANA)]
	_eq(WorldWords.sentence_line(server, 140), LRM + server, "a server's sentence that starts with a right-to-left name gets its mark")
	_eq(WorldWords.sentence_line(LRM + server, 140), LRM + server, "and one that has it keeps it, once")


## Before: the names as they are (no isolate, no mark), the same shapes go wrong (the proof the shapes check something).
func _before() -> void:
	var loser := "Ana beat %s 6–4" % DANA
	var l := _layout(loser)
	_check(_x(l, loser, "6") > _x(l, loser, "4"), "before: \"Ana beat <Hebrew> 6–4\" read 4–6 (%s)" % _visual(l, loser))
	var end := "Ana and %s" % DANA_BANG
	var le := _layout(end)
	_check(float(le["xs"][end.length() - 1]) > _x(le, end, DANA.left(1)) and _ends_left(DANA_BANG),
		"before: a name's own \"!\" at a sentence's end showed on its right, where alone it shows on its left (%s)" % _visual(le, end))
	var first := "%s joined 2 days ago." % DANA
	_check(_layout(first)["rtl"], "before: a sentence that starts with a Hebrew name was laid out from right to left")
	var isolated := "%s joined 2 days ago." % WorldWords.name_in(DANA)
	_check(_layout(isolated)["rtl"], "with the isolate but no mark, Godot still laid it out from right to left (its first letter is in the name)")


func _balance() -> void:
	var cases := [
		["Thanks " + FSI + DANA, "Thanks " + FSI + DANA + PDI, "an isolate still open at the end is closed"],
		["Done" + PDI + " " + PDI + "!", "Done !", "a PDI with no open isolate goes"],
		[FSI.repeat(6) + "x" + PDI.repeat(6), FSI.repeat(4) + "x" + PDI.repeat(4), "at most four isolates one inside another"],
		[FSI + "a" + PDI + PDI + FSI + "b", FSI + "a" + PDI + FSI + "b" + PDI, "pairs kept, the rest made whole"],
	]
	for c: Array in cases:
		_eq(WorldWords.balanced(String(c[0])), String(c[1]), String(c[2]))
		_eq(WorldWords.sentence_line(String(c[0]), 140), String(c[1]), "sentence_line: " + String(c[2]))
	# the other direction controls go: the embeddings, the overrides, LRI and RLI (and the PDI each would close)
	_eq(WorldWords.sentence_line("\u202eEvil\u202c \u2066x\u2069 \u2067y\u2069 ok", 140), "Evil x y ok",
		"an override, an embedding, LRI and RLI go, and their PDIs with them")
	# a speech line with an open FSI shows balanced (the director's lines: OfficeDirector._clean_lines)
	var lines := OfficeDirector._clean_lines(["Thanks " + FSI + DANA, PDI + "ok"])
	_check(lines == PackedStringArray([WorldWords.sentence_line("Thanks " + FSI + DANA, 140), "ok"])
		and lines[0].ends_with(PDI), "an agent's speech line with an open FSI is closed; a PDI alone goes (%s)" % [lines])


func _cuts() -> void:
	var name := WorldWords.name_in("שרה כהן לוי")
	var long := "Ana beat %s 6–4" % name
	for most: int in range(6, long.length() + 2):
		var cut := WorldWords.sentence_line(long, most)
		var open := 0
		for c: String in cut:
			open += 1 if c == FSI else -1 if c == PDI else 0
		_check(cut.length() <= most and open == 0, "a cut at %d holds at most %d characters, no isolate left open (%s)"
			% [most, most, cut.c_escape()])
	# a cut in a sentence that starts with a name keeps its mark and closes the name
	var first := "%s joined 2 days ago." % WorldWords.name_in("שרה כהן")
	var cut2 := WorldWords.sentence_line(first, 8)
	_check(cut2.begins_with(LRM) and cut2.ends_with(PDI) and cut2.length() <= 8, "a cut sentence keeps its mark and closes its name (%s)" % cut2.c_escape())
	# a sentence without isolates is cut as before (after a whole sign)
	_eq(WorldWords.sentence_line("Merged the login fix today", 10), "Merged the", "a plain sentence is cut as before")


## The office's own words, right to left, in the app's sentences and beside its numbers: each sentence stays left to
## right with its words in order (as they were, one that starts with such a word, or has it before any other letter,
## turned around as a whole). A word without a right-to-left letter stays as it is.
func _own_words() -> void:
	for w: String in ["lab", "🪙", "€", "AI lab", "kr", ""]:
		_eq(WorldWords.word_in(w), w, "a word that reads as the app's sentences do stays as it is")
	_eq(WorldWords.word_in("מעבדה"), LRM + FSI + "מעבדה" + PDI, "a right-to-left one is isolated, with the mark in front")
	_check(Feed.load_file("res://demo/feed.json") == OK, "the demo feed loads")
	var snap: Dictionary = Feed.snapshot.duplicate(true)
	snap["office"]["theme"] = {"place": "מעבדה", "seat": "שולחן"}
	snap["office"]["currency"] = {"name": "coins", "symbol": "ש״ח"}
	Feed.apply_snapshot(snap)
	for c: Array in [["%s 40 to start with" % Ui.coin_symbol(), ["ש", "40", "to", "start"]], ["+40 %s" % Ui.coin_symbol(), ["+", "40", "ש"]],
			[Ui.coins(1250) + " of 40", ["ש", "1,250", "of", "40"]], [WorldWords.office_of("Clean desk"), ["Clean", "שולחן"]],
			[WorldWords.office_of("🏢 Office upgraded · level %d %s!", [4, WorldWords.name_in(DANA)]), ["מעבדה", "upgraded", "4", DANA, "!"]],
			[WorldWords.office_of("← Office (Esc)"), ["←", "מעבדה", "(", "Esc", ")"]]]:
		var t := String(c[0])
		var l := _layout(t)
		var plain := _layout(t.replace(LRM, "").replace(FSI, "").replace(PDI, ""))
		var xs := (c[1] as Array).map(func(part: String) -> float: return _x(l, t, part))
		var sorted_xs := xs.duplicate()
		sorted_xs.sort()
		_check(not l["rtl"] and xs == sorted_xs and not xs.has(-1.0),
			"\"%s\": left to right, its words in order (%s; %s)" % [t.c_escape(), _visual(l, t), xs])
		if not t.begins_with("Clean"):
			_check(plain["rtl"], "\"%s\" without the isolate: right to left as a whole (the check sees it)" % t.c_escape())


## Where Godot lays out each character of `s` (its glyph's left edge, from left to right) and the direction it gives
## the paragraph: {xs: {index: x}, rtl}. As a label lays out its text (auto direction).
func _layout(s: String) -> Dictionary:
	var ts := TextServerManager.get_primary_interface()
	var rid := ts.create_shaped_text(TextServer.DIRECTION_AUTO)
	ts.shaped_text_add_string(rid, s, ThemeDB.fallback_font.get_rids(), 16)
	ts.shaped_text_shape(rid)
	var xs := {}
	var x := 0.0
	for g: Dictionary in ts.shaped_text_get_glyphs(rid):
		for i in range(int(g["start"]), int(g["end"])):
			if not xs.has(i):
				xs[i] = x
		x += float(g["advance"]) * int(g.get("repeat", 1))
	var rtl := ts.shaped_text_get_inferred_direction(rid) == TextServer.DIRECTION_RTL
	ts.free_rid(rid)
	return {"xs": xs, "rtl": rtl}


## Whether a name's last sign shows on the left of its first letter when the name is alone (a right-to-left name).
func _ends_left(n: String) -> bool:
	var l := _layout(n)
	return float(l["xs"][n.length() - 1]) < float(l["xs"][0])


## The x of the first character of `part` in `s` (its first place).
func _x(l: Dictionary, s: String, part: String) -> float:
	return float(l["xs"].get(s.find(part), -1.0))


## The rightmost x of the characters of `part` in `s`.
func _right_of(l: Dictionary, s: String, part: String) -> float:
	var at := s.find(part)
	var most := -1.0
	for i in part.length():
		most = maxf(most, float(l["xs"].get(at + i, -1.0)))
	return most


## The characters of `s` from left to right as Godot lays them out (the controls shown by name), for a message.
func _visual(l: Dictionary, s: String) -> String:
	var order := (l["xs"] as Dictionary).keys()
	order.sort_custom(func(a: int, b: int) -> bool: return float(l["xs"][a]) < float(l["xs"][b]) or (float(l["xs"][a]) == float(l["xs"][b]) and a < b))
	var out := ""
	for i: int in order:
		out += s[i]
	return out.replace(FSI, "<FSI>").replace(PDI, "<PDI>").replace(LRM, "<LRM>").replace(RLM, "<RLM>")


func _eq(got: Variant, want: Variant, what: String) -> void:
	_check(got == want, "%s (got %s, want %s)" % [what, str(got).c_escape(), str(want).c_escape()])


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)
	elif _verbose:
		print("ok: " + what)
