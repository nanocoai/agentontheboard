extends Node
## An office's own words for its place, its seats and its upgrades (office.theme: place, place_icon, seat and
## upgrades_label; WorldWords.OFFICE_WORDS), and its wings on a person's card (office.layout.wings, person.wing).
## - The texts: each OFFICE_WORDS text, with the office's own words in it, is its office text exactly, and names only
##   words the office has; each office text is still one in the app's code (outside WorldWords). The words: as a
##   sentence has them (a capital first letter small where the rest is small; capitals kept: "AI lab"; the capital
##   form keeps a word with a capital after a small letter: "iPad lab", "macOS lab"), the article before the place as
##   it sounds (an MBA, an X-ray, a utopia, a ukulele, an 8-ball; capitals said as a word or letter by letter: an UPPER
##   DECK, a EURO CORNER, an SUV, a SPA, an NCAA lounge, a UCLA lab; accents: an Élan; a list of 165 words and one of
##   104 more, most of them in capitals), each word on one line and at most the spec's length (a wing's name too): no
##   direction control (taken out; a wing's name with a right-to-left mark too), the cut after a whole sign (an emoji
##   group, a flag, an accent), the same characters as the spec's oneLine refuses; a sentence (sentence_line: an
##   event's text and speech, a beat's lines and topic) keeps the three direction marks and the isolate around a name
##   (FSI ... PDI, balanced), and cleans the same characters as the spec's sentenceLine refuses
##   (tests/test_names_in_sentences.gd: names in sentences); a word with "%" or "{seat}" in it, a theme with some of
##   the words.
## - The office without words of its own (its demo feed, whose theme names none): every OFFICE_WORDS text is the
##   office's, byte for byte (`text % args`), and so is every place that shows one.
## - A themed office (the demo as a lab: place "lab", place_icon "🧪", seat "bench", upgrades_label "Lab upgrades",
##   and two wings): every place says the office's own words: the HUD's mark and start line (a demo office's and a live
##   one's), a watcher's tooltip, the shop it has not, the new version's banner; the office's moments (a gift to an
##   upgrade, an upgrade done, the office's next level); a person's card and one who left; what's new, its idea box and
##   the note after an idea; how coins work and its focus rooms; a wait; the ticker's words; the padel game's start
##   (its rules, its way back, its racket line) and its challenge sheet. A person's card names their wing (none for a
##   wing the layout does not list), and a change of the wings is no new version.
## - The spec's longest words on a phone (412 x 915), an upright iPad (820 x 1180) and a computer (1600 x 900): the
##   start's name and line stay inside the screen (wrapped where they need it); the padel start's pill ends 10 px
##   before its note (24 wide letters too), the same size on both cards, and its rule lines stay inside the game; the
##   padel menu's way back keeps its 14 px with the longest place (and 24 wide letters), inside its button.
## - The clubs and the school (their demos with the same words in their themes): every text of theirs is as before.
##   The school's demo is not in the open mirror (the kids' gate: docs/worlds.md): there the school is skipped.
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_office_words.tscn      (TEST_VERBOSE=1 prints every check)

const SportWords := preload("res://tests/test_sport_words.gd")
const OFFICE_DEMO := "res://demo/feed.json"
const WORLD_DEMOS := {"padel": "res://demo/padel_feed.json", "soccer": "res://demo/soccer.json",
	"school": "res://demo/school.json"}
## The themed office's words: a lab with benches (made-up words, as the demo's people are)
const LAB := {"place": "lab", "place_icon": "🧪", "seat": "bench", "upgrades_label": "Lab upgrades"}
const WINGS := [{"id": "north", "name": "North wing"}, {"id": "south", "name": "South wing"}]
## The office's own words: with them, each OFFICE_WORDS text is its office text
const OFFICE := {"place": "office", "Place": "Office", "a/an": "an", "place_icon": "🏢", "seat": "desk",
	"upgrades_label": "Office upgrades"}
## The spec's longest words: a place and a seat of 24 characters, an icon of 3 code points, an upgrades label and a
## wing's name of 40
const LONG := {"place": "materials research floor", "place_icon": "👩‍🔬", "seat": "adjustable standing desk",
	"upgrades_label": "Materials research floor upgrades & kits"}
const LONG_WING := "North wing by the materials research lab"
## The direction controls the spec's oneLine refuses (and one_line takes out): U+202A to U+202E, U+2066 to U+2069,
## U+200E, U+200F and U+061C
const DIRECTION := [0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0x200e, 0x200f, 0x061c]
## The direction marks a sentence keeps (sentence_line), as the spec's sentenceLine takes them: U+200E, U+200F, U+061C
const MARKS := [0x200e, 0x200f, 0x061c]
## The isolate a sentence keeps around a name, as the spec's sentenceLine takes it: FSI (U+2068) and PDI (U+2069)
const ISOLATE := [0x2068, 0x2069]
## 165 words and the article each takes as it is said ("either" where both are said): initialisms, acronyms said as
## words, words with u, o and h, all capitals, numbers, accents
const ART := {
	"office": "an", "lab": "a", "atelier": "an", "studio": "a", "hub": "a", "unit": "a", "union hall": "a",
	"unicorn room": "a", "uniform store": "a", "unindexed archive": "an", "unimportant room": "an", "university lab": "a",
	"user lab": "a", "usability lab": "a", "utility room": "a", "utopia": "a", "ukulele room": "a", "umbrella stand": "an",
	"upper deck": "an", "urban farm": "an", "urn room": "an", "uranium lab": "a", "Uber lounge": "a", "Ubuntu lab": "an",
	"ufology club": "a", "usher desk": "an", "utter chaos room": "an", "Utah office": "a", "ultra lounge": "an",
	"euro corner": "a", "European hub": "a", "ewe barn": "a", "Ewok den": "an", "one-off room": "a", "one room": "a",
	"onion bar": "an", "only room": "an", "oneness lounge": "a", "Ouija room": "a",
	"hour room": "an", "hourglass room": "an", "honest corner": "an", "honor hall": "an", "honour hall": "an",
	"honorary lounge": "an", "heir room": "an", "heirloom room": "an", "honey bar": "a", "Honolulu lounge": "a",
	"hotel lobby": "a", "herb garden": "either", "history room": "a", "Honda garage": "a",
	"Xbox room": "an", "x-ray lab": "an", "X-ray lab": "an", "xylophone room": "a", "Xavier hall": "either",
	"e-bike shed": "an", "f-stop studio": "an", "A-frame": "an", "B-side room": "a", "T-shirt stand": "a",
	"U-turn bay": "a", "L-shaped room": "an", "s'mores bar": "a", "o'clock room": "an",
	"MBA lounge": "an", "HR room": "an", "SQL corner": "either", "SMS desk": "an", "NHS ward": "an", "RSVP desk": "an",
	"MRI room": "an", "HTML lab": "an", "NFT gallery": "an", "MVP room": "an", "SDK lab": "an", "SRE lounge": "an",
	"XML lab": "an", "HQ": "an", "FBI room": "an", "LLM lab": "an", "NLP lab": "an", "SUV garage": "an", "SEO room": "an",
	"HIV clinic": "an", "MIT lab": "an", "NYC office": "an", "LED room": "either", "FAQ corner": "either",
	"SAT room": "either", "NASA lab": "a", "FIFA lounge": "a", "NATO room": "a", "LAN room": "a", "RAM room": "a",
	"SIM lab": "a", "HUD room": "a", "MoMA room": "a", "AI lab": "an", "EU desk": "an", "IOU desk": "an",
	"OECD room": "an", "UN room": "a", "UX studio": "a", "UFO room": "a", "URL desk": "a", "USB desk": "a",
	"VR bench": "a", "QA lab": "a", "IT room": "an", "IBM room": "an", "ICU room": "an", "UK office": "a",
	"US office": "a", "R&D lab": "an", "Q&A room": "a", "PhD lounge": "a", "iPad lab": "an", "iOS lab": "an",
	"eBay room": "an", "UNICEF room": "a", "UNESCO room": "a",
	"OFFICE": "an", "UMBRELLA ROOM": "an", "UPPER DECK": "an", "HOUR ROOM": "an", "UNIT": "a", "LAB": "a",
	"EXAMPLE LAB": "an", "HONOR HALL": "an", "STUDIO": "a", "MAKERSPACE": "a", "ATELIER": "an", "ORBIT": "an",
	"ULTRA LOUNGE": "an", "EURO CORNER": "a",
	"8-ball room": "an", "8": "an", "80s lounge": "an", "800 club": "an", "11th floor": "an", "11": "an",
	"18-hole course": "an", "1800s parlour": "an", "110 club": "a", "3D lab": "a", "2024 room": "a", "1st floor": "a",
	"100% lab": "a", "11000 room": "an", "8.5 lounge": "an", "#1 lab": "a", "'90s room": "a",
	"Élan studio": "an", "Éclair bar": "an", "Île room": "an", "école": "an", "über lounge": "an",
	"e\u0301clair room": "an", "a": "an", "I": "an", "U": "a", "Z": "a",
}
## The words ART's rules still get wrong: each is written like a word said the other way (Ubuntu like Uber, Ewok like
## ewe). Rules on letters cannot tell them apart; a list of words would.
const ART_MISSES := ["Ubuntu lab", "Ewok den"]
## 104 more words, most in capitals, said as a word or letter by letter: short words (MY, SPA, SKY, LOO), initialisms
## whose start no English word has (NCAA, HVAC, LSAT), a U said "you" (UCLA, UKRAINE), Y as a vowel, accents
const ART2 := {
	"MY ROOM": "a", "NO NAME BAR": "a", "HI-FI ROOM": "a", "LO-FI LOUNGE": "a", "SPA": "a", "SKI LODGE": "a",
	"SEA VIEW": "a", "FLU CLINIC": "a", "FEE OFFICE": "a", "NEO LAB": "a", "HUE ROOM": "a", "LOO": "a", "RIO LOUNGE": "a",
	"SKY LOUNGE": "a", "FLY ZONE": "a", "SPY ROOM": "a", "SHY CORNER": "a", "SUN DECK": "a", "FUN ROOM": "a",
	"HOT DESK": "a", "MAP ROOM": "a", "NEW WING": "a", "HAY LOFT": "a", "MAIN HALL": "a", "STAR ROOM": "a",
	"SMALL HALL": "a", "SQUARE ROOM": "a", "ONE ROOM": "a", "ONEROUS ROOM": "an", "HOURLY ROOM": "an",
	"NIH lab": "an", "SOS room": "an", "MOT bay": "an", "MEP room": "an", "LAX lounge": "either", "SEC office": "either",
	"NCAA lounge": "an", "HVAC room": "an", "RSPCA desk": "an", "LSAT room": "an", "MPAA room": "an",
	"SFMOMA room": "an", "LGBTQIA lounge": "an", "NAACP office": "an", "NYPD desk": "an", "NYU lounge": "an",
	"NBA court": "an", "NFL room": "an", "HBO room": "an", "HMO desk": "an", "RPG room": "an", "LCD lab": "an",
	"FAANG desk": "a", "NASDAQ desk": "a", "HIPAA room": "a", "SCUBA room": "a", "NIMBY corner": "a", "LIDAR lab": "a",
	"SWAT room": "a", "MIDI studio": "a", "FIFO room": "a", "RADAR room": "a", "LASER lab": "a", "SNAFU room": "a",
	"IKEA corner": "an", "UEFA pitch": "a", "UCLA lab": "a", "USAF base": "a", "OPEC room": "an", "YMCA hall": "a",
	"OSHA room": "an", "IOWA room": "an", "EULA desk": "a", "UNIX lab": "a", "UTAH office": "a", "UGANDA desk": "a",
	"UKRAINE desk": "a", "UFC gym": "a", "UMAMI bar": "an", "UPS desk": "a", "USA room": "a", "UAE desk": "a",
	"M&A room": "an", "F1 garage": "an", "H2O bar": "an", "MP3 room": "an", "X1 room": "an", "4K studio": "a",
	"mRNA lab": "an", "pH lab": "a", "eSports arena": "an", "iMac room": "an", "macOS lab": "a", "LaTeX lab": "a",
	"YOGA room": "a", "Y-axis lab": "a", "YAML lab": "a", "Ångström lab": "an", "Øresund room": "an", "Œuvre room": "an",
	"ÉCOLE": "an", "ÉLAN STUDIO": "an", "ÜBER LOUNGE": "an", "ÎLE ROOM": "an",
}
## The word ART2's rules still get wrong: umami's U is not "you" (as in Uganda's).
const ART2_MISSES := ["UMAMI bar"]
const SCREENS := [["a phone (412 x 915)", Vector2i(412, 915), true],
	["an upright iPad (820 x 1180)", Vector2i(820, 1180), true],
	["a computer (1600 x 900)", Vector2i(1600, 900), false]]

var _checks := 0
var _failed := 0
var _verbose := OS.get_environment("TEST_VERBOSE") == "1"
var _noted: Array[String] = []


func _ready() -> void:
	OfficeActions.local = true
	Feed.noted.connect(func(n: Dictionary) -> void: _noted.append(String(n.get("text", ""))))
	_texts()
	_words()
	var plain := await _places(_feed({}))
	_plain(plain)
	var lab := await _places(_feed(LAB, true))
	_lab(lab)
	for s: Array in SCREENS:
		await _long_start(String(s[0]), s[1] as Vector2i, bool(s[2]))
	await _long_padel()
	for words: Dictionary in [LONG, {"place": "W".repeat(24), "seat": "drafting table"}, {"seat": "W".repeat(24)}]:
		await _padel_sizes(words)
	_worlds()
	print("test_office_words: %d checks, %s" % [_checks, "ok" if _failed == 0 else "%d failed" % _failed])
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


## The app's code: every .gd file under `root` but `skip`, joined.
static func _code(root: String, skip: String) -> String:
	var out := PackedStringArray()
	var dirs := [root]
	while not dirs.is_empty():
		var d: String = dirs.pop_back()
		for sub in DirAccess.get_directories_at(d):
			dirs.append(d.path_join(sub))
		for f in DirAccess.get_files_at(d):
			if f.ends_with(".gd") and d.path_join(f) != skip:
				out.append(FileAccess.get_file_as_string(d.path_join(f)))
	return "\n".join(out)


## Values for an office text's %s and %d, in order ("Ana", 3, ...).
static func _args(text: String) -> Array:
	var out := []
	var re := RegEx.create_from_string("%[-+ 0#]*[0-9]*(\\.[0-9]+)?([sd])")
	for m in re.search_all(text.replace("%%", "")):
		out.append(3 if m.get_string(2) == "d" else "Ana")
	return out


# --- the texts and the words ---------------------------------------------------------------------------------------

func _texts() -> void:
	var names := RegEx.create_from_string("\\{([^{}]*)\\}")
	var not_back := PackedStringArray()
	var unknown := PackedStringArray()
	var gone := PackedStringArray()
	var code := _code("res://app", "res://app/worlds/world_words.gd")
	for key: String in WorldWords.OFFICE_WORDS:
		var t := String(WorldWords.OFFICE_WORDS[key])
		if WorldWords.with_words(t, OFFICE) != key:
			not_back.append("%s -> %s" % [key, WorldWords.with_words(t, OFFICE)])
		for m in names.search_all(t):
			if not OFFICE.has(m.get_string(1)):
				unknown.append("%s ({%s})" % [t, m.get_string(1)])
		if not code.contains(SportWords._lit(key)):
			gone.append(key)
	_check(WorldWords.OFFICE_WORDS.size() >= 25, "the office's texts with its words (%d)" % WorldWords.OFFICE_WORDS.size())
	_check(not_back.is_empty(), "each text, with the office's own words, is its office text%s" % ("" if not_back.is_empty()
		else ": " + "; ".join(not_back)))
	_check(unknown.is_empty(), "each text names only the office's words%s" % ("" if unknown.is_empty() else ": " + "; ".join(unknown)))
	_check(gone.is_empty(), "each office text is still in the app's code%s" % ("" if gone.is_empty() else ": " + " | ".join(gone)))


func _words() -> void:
	_check(WorldWords.own_words(null).is_empty() and WorldWords.own_words("office").is_empty()
		and WorldWords.own_words({"sign_text": "EXAMPLE OFFICE", "accent": "#5ff5d2"}).is_empty()
		and WorldWords.own_words({"place": "  ", "seat": "", "place_icon": 7}).is_empty(),
		"a theme that names none of the words (none, a theme's name, its look only, blank or not text): none")
	var lab := WorldWords.own_words(LAB)
	_check(lab == {"place": "lab", "Place": "Lab", "a/an": "a", "place_icon": "🧪", "seat": "bench",
		"upgrades_label": "Lab upgrades"}, "a lab's words (%s)" % lab)
	var one := WorldWords.own_words({"place": " Atelier "})
	_check(one == {"place": "atelier", "Place": "Atelier", "a/an": "an", "place_icon": "🏢", "seat": "desk",
		"upgrades_label": "Atelier upgrades"}, "a place alone, as a sentence has it; the others the office's (%s)" % one)
	var caps := WorldWords.own_words({"place": "AI lab", "seat": "VR bench"})
	_check(caps == {"place": "AI lab", "Place": "AI lab", "a/an": "an", "place_icon": "🏢", "seat": "VR bench",
		"upgrades_label": "AI lab upgrades"}, "capitals stay as the office wrote them (%s)" % caps)
	var names := [WorldWords.own_words({"place": "Example Lab"})["place"], WorldWords.own_words({"place": "EXAMPLE LAB"})["place"],
		WorldWords.own_words({"place": "B2"})["place"], WorldWords.own_words({"seat": "Bench"})["seat"]]
	_check(names == ["Example Lab", "EXAMPLE LAB", "B2", "bench"],
		"a name keeps its capitals; a capital first letter goes small only where the rest is small (%s)" % [names])
	var lines := WorldWords.own_words({"place": "lab\nB", "seat": "\tbench\u2028C ", "place_icon": "🧪".repeat(10),
		"upgrades_label": "L".repeat(50)})
	var far := WorldWords.own_words({"place": "a materials research floor and more"})
	_check(lines["place"] == "lab B" and lines["seat"] == "bench C" and lines["place_icon"] == "🧪".repeat(8)
		and lines["upgrades_label"] == "L".repeat(40) and far["place"] == "a materials research flo",
		"each word on one line (a new line, a tab: a space) and at most the spec's length (%s | %s)" % [lines, far["place"]])
	# the cut after the last whole sign: an emoji group (three scientists, 9 code points, in an icon of 8), a flag (five
	# flags, 10 code points, cut to 9), a letter with its accent (cut between the e and its accent)
	var icons := WorldWords.own_words({"place_icon": "👩\u200D🔬".repeat(3)})
	var cuts := [icons["place_icon"], WorldWords.one_line("🇵🇹🇮🇱🇺🇸🇫🇷🇩🇪", 9), WorldWords.one_line("cafe\u0301", 4),
		WorldWords.one_line("👋🏽👋🏽", 3)]
	_check(cuts == ["👩\u200D🔬".repeat(2), "🇵🇹🇮🇱🇺🇸🇫🇷", "caf", "👋🏽"],
		"the cut never splits a sign: an emoji group, a flag, an accent, a skin tone (%s)" % [cuts])
	# a direction control turns the rest of a sentence around: taken out, each of them (invisible, so no space for it)
	var kept := PackedStringArray()
	for u: int in DIRECTION:
		var w := WorldWords.one_line("lab" + char(u) + "B", 24)
		if w != "labB":
			kept.append("U+%04X: %s" % [u, w.to_utf8_buffer().hex_encode()])
	var turned := WorldWords.own_words({"place": "\u202Elab", "seat": "\u2067bench\u2069", "upgrades_label": "\u200FLab\u061C upgrades"})
	_check(kept.is_empty() and turned["place"] == "lab" and turned["seat"] == "bench" and turned["upgrades_label"] == "Lab upgrades",
		"no direction control in a word: each taken out (%s | %s)" % [", ".join(kept), turned])
	# the app takes out or makes a space of exactly what the spec's oneLine refuses (spec/v0/feed.schema.json)
	var spec: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(
		ProjectSettings.globalize_path("res://").path_join("../spec/v0/feed.schema.json").simplify_path()))
	var pattern := String(spec["$defs"]["oneLine"]["pattern"])
	var re := RegEx.create_from_string(RegEx.create_from_string("\\\\u([0-9a-fA-F]{4})").sub(pattern, "\\x{$1}", true))
	var differ := PackedStringArray()
	for u: int in range(0, 0x3100) + [0xfeff, 0xfffc, 0x1f600, 0xe0001]:
		if u >= 0xd800 and u < 0xe000:
			continue
		var t := "a" + char(u) + "b"
		if (re.search(t) == null) != (WorldWords.one_line(t, 8) != t):
			differ.append("U+%04X" % u)
	_check(re.is_valid() and differ.is_empty(), "the app cleans what the spec's oneLine refuses, and only that (%s)"
		% ", ".join(differ.slice(0, 12)))
	# a sentence (an event's text and speech, a beat's lines and topic) keeps the three direction marks, which a Hebrew
	# or Arabic sentence with a Latin word in it often needs, and the isolate around a name (an FSI alone is closed at
	# the end, a PDI alone goes), and loses the other direction controls; it cleans exactly what the spec's
	# sentenceLine refuses
	var sentence := PackedStringArray()
	for u: int in DIRECTION:
		var t := "lab" + char(u) + "B"
		var w := WorldWords.sentence_line(t, 24)
		if w != (t if u in MARKS else t + char(0x2069) if u == 0x2068 else "labB"):
			sentence.append("U+%04X: %s" % [u, w.to_utf8_buffer().hex_encode()])
	_check(sentence.is_empty(), "a sentence keeps U+200E, U+200F and U+061C and an isolate (FSI ... PDI), and loses the other direction controls (%s)"
		% ", ".join(sentence))
	var text_re := RegEx.create_from_string(RegEx.create_from_string("\\\\u([0-9a-fA-F]{4})").sub(
		String(spec["$defs"]["sentenceLine"]["pattern"]), "\\x{$1}", true))
	var text_differ := PackedStringArray()
	for u: int in range(0, 0x3100) + [0xfeff, 0xfffc, 0x1f600, 0xe0001]:
		if u >= 0xd800 and u < 0xe000:
			continue
		var t := "a" + char(u) + "b"
		# FSI and PDI: the spec takes each, and the app keeps them in pairs (an FSI alone is closed, a PDI alone goes)
		var balanced := WorldWords.sentence_line(t, 8) == (t + char(0x2069) if u == 0x2068 else "ab" if u == 0x2069 else t)
		if (text_re.search(t) == null) == balanced or (u in ISOLATE and text_re.search(t) == null):
			text_differ.append("U+%04X" % u)
	_check(text_re.is_valid() and text_differ.is_empty(),
		"the app cleans what the spec's sentenceLine refuses, and only that (%s)" % ", ".join(text_differ.slice(0, 12)))
	var wing_feed := _feed({})
	((wing_feed["office"] as Dictionary)["layout"] as Dictionary)["wings"] = [{"id": "north", "name": "North\nwing"},
		{"id": "east", "name": "E".repeat(60)}, {"id": "west", "name": "\u0007"}, {"id": "south", "name": "\u200fדרום"}]
	Feed.apply_snapshot(wing_feed)
	var wing_names := [Words.wing_name("north"), Words.wing_name("east"), Words.wing_name("west"), Words.wing_name("south")]
	_check(wing_names == ["North wing", "E".repeat(40), "", "דרום"],
		"a wing's name on one line, at most 40 characters, none for a control character alone, no direction mark (%s)"
		% [wing_names])
	var small := [WorldWords.own_words({"place": "iPad lab"}), WorldWords.own_words({"place": "eBike shed"}),
		WorldWords.own_words({"place": "macOS lab"}), WorldWords.own_words({"place": "mRNA lab"})]
	_check(small[0]["Place"] == "iPad lab" and small[0]["upgrades_label"] == "iPad lab upgrades" and small[1]["Place"] == "eBike shed"
		and small[2]["Place"] == "macOS lab" and small[2]["upgrades_label"] == "macOS lab upgrades" and small[3]["Place"] == "mRNA lab"
		and WorldWords.own_words({"place": "lab"})["Place"] == "Lab" and WorldWords.own_words({"place": "école"})["Place"] == "École"
		and WorldWords.own_words({"place": "lab iPad"})["Place"] == "Lab iPad",
		"the capital form keeps a word with a capital after a small letter (%s)" % [small])
	var seat := WorldWords.own_words({"seat": "Bench"})
	_check(seat["place"] == "office" and seat["a/an"] == "an" and seat["seat"] == "bench" and seat["upgrades_label"] == "Office upgrades",
		"a seat alone: the office keeps its place (%s)" % seat)
	var sounds := {"office": "an", "lab": "a", "atelier": "an", "studio": "a", "unit": "a", "user space": "a",
		"hour room": "an", "Hub": "a", "observatory": "an", "euro corner": "a", "one-off room": "a", "heir's hall": "an",
		"umbrella stand": "an",
		# capitals by the first letter's name, or as a word; a letter on its own; a u that says "you"; numbers
		"MBA lounge": "an", "AI lab": "an", "EU desk": "an", "HR room": "an", "SQL corner": "an", "VR bench": "a",
		"UX studio": "a", "NASA lab": "a", "X-ray lab": "an", "x-ray lab": "an", "e-bike shed": "an", "T-shirt stand": "a",
		"Xbox room": "an", "utopia": "a", "ukulele room": "a", "8-ball room": "an", "11th floor": "an",
		"18-hole course": "an", "1800s parlour": "an", "3D lab": "a", "110 club": "a",
		# capitals said as a word (a vowel after the first letter) or letter by letter; Y as a vowel
		"USSR room": "a", "UNIX lab": "a", "IKEA corner": "an", "JSON desk": "a", "HTTP room": "an", "SYNC lab": "a"}
	var wrong := PackedStringArray()
	for w: String in sounds:
		if WorldWords.article(w) != sounds[w]:
			wrong.append("%s %s" % [WorldWords.article(w), w])
	_check(wrong.is_empty(), "the article, as the word sounds (%d words)%s" % [sounds.size(),
		"" if wrong.is_empty() else ": " + ", ".join(wrong)])
	wrong.clear()
	for w: String in ART:
		if ART[w] != "either" and not w in ART_MISSES and WorldWords.article(w) != ART[w]:
			wrong.append("%s %s" % [WorldWords.article(w), w])
	_check(wrong.is_empty(), "the article of %d words, said as words or letter by letter, with accents (%d wrong: %s)"
		% [ART.size(), wrong.size(), ", ".join(wrong)])
	wrong.clear()
	for w: String in ART2:
		if ART2[w] != "either" and not w in ART2_MISSES and WorldWords.article(w) != ART2[w]:
			wrong.append("%s %s" % [WorldWords.article(w), w])
	_check(wrong.is_empty(), "the article of %d more words, most in capitals (%d wrong: %s)" % [ART2.size(), wrong.size(),
		", ".join(wrong)])
	_check(WorldWords.with_words("{seat} {place} {x} {seat", {"seat": "{place}", "place": "50%"}) == "{place} 50% {x} {seat"
		and WorldWords.with_words("{place}", {"place": "50%"}, true) == "50%%",
		"each word once, as it is (a word that holds {place} stays), unknown names stay, %% doubled for values after")
	# the words in texts, without a feed's: a theme with some, and odd words
	Feed.apply_snapshot(_feed({"place": "50% lab", "seat": "{place}"}))
	_check(WorldWords.of("🎉 Unlocked %s for the office!", ["the 100% bar"]) == "🎉 Unlocked the 100% bar for the 50% lab!"
		and WorldWords.of("✓ clean desk") == "✓ clean {place}" and WorldWords.of("This office has no shop.") == "This 50% lab has no shop.",
		"a word's %% and braces stay as they are, with values and without (%s | %s)" % [
		WorldWords.of("🎉 Unlocked %s for the office!", ["the 100% bar"]), WorldWords.of("✓ clean desk")])
	Feed.apply_snapshot(_feed({"seat": "bench"}))
	_check(WorldWords.of("✓ clean desk") == "✓ clean bench" and WorldWords.of("This person left the office.") == "This person left the office."
		and Words.event_text({"kind": "donation"}) == "Gave to an office upgrade"
		and WorldWords.of("🏢 Office upgraded · level %d %s!", [2, "Garage"]) == "🏢 Office upgraded · level 2 Garage!",
		"a theme with a seat only: the seat's texts say it, the others stay the office's")
	Feed.apply_snapshot(_feed({"place": "Atelier"}))
	_check(Words.event_text({"kind": "donation"}) == "Gave to an atelier upgrade" and Words.event_text({"kind": "joined"}) == "Joined the atelier"
		and WorldWords.of("🏢 Office upgraded · level %d %s!", [2, "Garage"]) == "🏢 Atelier upgraded · level 2 Garage!"
		and WorldWords.of("Focus rooms: %s rent one for %d %s a day in the shop (Office upgrades). %d rooms, one renter each.",
			["From Lv 6", 40, "🪙", 3]) == "Focus rooms: From Lv 6 rent one for 40 🪙 a day in the shop (Atelier upgrades). 3 rooms, one renter each."
		and WorldWords.of("✓ clean desk") == "✓ clean desk", "a place alone: its article, its capital, its upgrades")


# --- the office's places ---------------------------------------------------------------------------------------------

## The office's demo feed with these words in its theme; with `wings`, two wings (bob in the north one, carol in one
## the layout does not list); and what the places need: a second watcher, a wait on the viewer with no thread to open,
## and an idea.
func _feed(words: Dictionary, wings := false) -> Dictionary:
	var snap: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(OFFICE_DEMO))
	var o: Dictionary = snap["office"]
	var theme: Dictionary = o.get("theme", {}) if o.get("theme") is Dictionary else {}
	theme.merge(words, true)
	o["theme"] = theme
	if wings:
		(o["layout"] as Dictionary)["wings"] = WINGS.duplicate(true)
		for p: Dictionary in snap["people"]:
			if p["id"] == "bob":
				p["wing"] = "north"
			elif p["id"] == "carol":
				p["wing"] = "west"
	(snap["live"] as Dictionary)["watchers"] = ["alice", "bob"]
	(snap["waits"] as Array).append({"id": "w-words", "from": "bob", "to": ["alice"], "since": "2030-01-07T09:41:00Z",
		"kind": "question", "text": "Can you look at the floor plan?"})
	(snap["whats_new"] as Array).append({"id": "n-words", "at": "2030-01-07T08:00:00Z", "kind": "request",
		"title": "A quiet corner", "state": "open"})
	return snap


## What each place shows on this feed, as {place: text} (a place that shows nothing: "").
func _places(snap: Dictionary) -> Dictionary:
	var out := {}
	Feed.apply_snapshot(snap)
	_noted.clear()
	var hud := Hud.new()
	add_child(hud)
	await _frames(3)
	# the HUD: its mark and start line, a demo office's (the HUD's own start) and a live one's (a start in its place)
	out["mark"] = hud._mark_sub.text
	var starts := _texts_with(hud.root, "coins, XP")
	hud.live = true
	hud.refresh()
	out["mark, live"] = hud._mark_sub.text
	hud._intro()
	starts.append_array(_texts_with(hud.root, "coins, XP"))
	hud.live = false
	hud.refresh()
	starts.sort()
	out["start lines"] = " | ".join(starts)
	for c in hud._watchers.get_children():
		if c is Button:
			out["watcher"] = (c as Button).tooltip_text
	# a person's card: with a wing, with one the layout does not list, without; someone who left
	for id: String in ["bob", "carol", "alice", "nobody"]:
		hud.open_panel("card", id)
		await _frames(2)
		var card := SportWords.texts_of(hud._panel, PackedStringArray()) if hud._panel != null else PackedStringArray()
		out["card " + id] = " | ".join(card)
		var lines := Array(card).filter(func(t: String) -> bool: return t.contains("Lv "))
		out["under the name " + id] = String(lines[0]) if not lines.is_empty() else ""
	# what's new (an idea), and with nothing in it; how coins work with no earn rules; the focus rooms; a wait
	hud.open_panel("news")
	await _frames(2)
	out["news"] = " | ".join(SportWords.texts_of(hud._panel, PackedStringArray())) if hud._panel != null else ""
	# an idea from the idea box: the note that it went
	var edits: Array = (hud._panel.find_children("*", "LineEdit", true, false) if hud._panel != null else []).filter(
		func(e: Node) -> bool: return (e as LineEdit).placeholder_text.begins_with("Write it in a line"))
	var sends: Array = (hud._panel.find_children("*", "Button", true, false) if hud._panel != null else []).filter(
		func(b: Node) -> bool: return (b as Button).text == "Send")
	if not edits.is_empty() and not sends.is_empty():
		(edits[0] as LineEdit).text = "A quiet corner for calls"
		(sends[0] as Button).pressed.emit()
		await _frames(4)
	out["idea sent"] = " | ".join(Array(SportWords.texts_of(hud.toasts, PackedStringArray())).filter(
		func(t: String) -> bool: return t.contains("💡")))
	var room: Array = RulesPanel.room_lines(func(_r: String) -> bool: return true).filter(func(l: Array) -> bool: return l[0] == "🔑")
	out["focus rooms"] = String(room[0][1]) if not room.is_empty() else ""
	hud.open_panel("wait", "w-words")
	await _frames(2)
	out["wait"] = " | ".join(SportWords.texts_of(hud._panel, PackedStringArray())) if hud._panel != null else ""
	var bare := snap.duplicate(true)
	bare["whats_new"] = []
	((bare["office"] as Dictionary)["rules"] as Dictionary)["earn"] = []
	Feed.apply_snapshot(bare)
	hud.open_panel("news")
	await _frames(2)
	out["news, empty"] = " | ".join(SportWords.texts_of(hud._panel, PackedStringArray())) if hud._panel != null else ""
	hud.open_panel("rules")
	await _frames(2)
	out["rules, no earn rules"] = " | ".join(SportWords.texts_of(hud._panel, PackedStringArray())) if hud._panel != null else ""
	# the padel challenge: the viewer with waits, with none, and no viewer
	Feed.apply_snapshot(snap)
	hud.open_panel("padel")
	await _frames(2)
	out["padel"] = " | ".join(SportWords.texts_of(hud._panel, PackedStringArray())) if hud._panel != null else ""
	var free := snap.duplicate(true)
	free["waits"] = []
	Feed.apply_snapshot(free)
	hud.open_panel("padel")
	await _frames(2)
	out["padel, no waits"] = " | ".join(SportWords.texts_of(hud._panel, PackedStringArray())) if hud._panel != null else ""
	var guest := snap.duplicate(true)
	guest.erase("viewer")
	Feed.apply_snapshot(guest)
	hud.open_panel("padel")
	await _frames(2)
	out["padel, a guest"] = " | ".join(SportWords.texts_of(hud._panel, PackedStringArray())) if hud._panel != null else ""
	hud.close_panel()
	# a shop the office has not
	var no_shop := snap.duplicate(true)
	((no_shop["office"] as Dictionary)["features"] as Dictionary)["shop"] = false
	Feed.apply_snapshot(no_shop)
	hud.open_panel("shop")
	await _frames(2)
	out["toasts"] = " | ".join(SportWords.texts_of(hud.toasts, PackedStringArray()))
	# the new version's banner: not for other wings, then for another pack
	Feed.apply_snapshot(snap)
	var wings := snap.duplicate(true)
	((wings["office"] as Dictionary)["layout"] as Dictionary)["wings"] = [{"id": "east", "name": "East wing"}]
	Feed.apply_snapshot(wings)
	await _frames(1)
	out["banner, other wings"] = hud._newv.text if hud._newv.visible else ""
	var pack := snap.duplicate(true)
	((pack["office"] as Dictionary)["packs"] as Array).append({"id": "extra", "version": "2"})
	Feed.apply_snapshot(pack)
	await _frames(1)
	out["banner"] = hud._newv.text.replace("\n", " · ") if hud._newv.visible else ""
	# the ticker's words; a racket's line where the player has none of their own (no loaners)
	out["ticker"] = "%s | %s" % [Words.event_text({"kind": "donation"}), Words.event_text({"kind": "joined"})]
	out["no edge"] = PadelGear.effects_text({"rarity": "club"})
	hud.queue_free()
	await _frames(2)
	Feed.apply_snapshot(snap)
	await _moments(out)
	await _padel_game(out)
	return out


## The office's moments, from its director in the office itself: a gift to an upgrade (its pop), an upgrade done and
## the office's next level (the ticker's notes).
func _moments(out: Dictionary) -> void:
	var world := WorldTheme.instantiate(Feed.office())
	add_child(world)
	var all_in := await _until(func() -> bool: return world.characters.size() >= Feed.shown_people().size(), 90.0)
	_check(all_in and world.director != null, "the office comes in with its people and its director")
	if not all_in or world.director == null:
		world.queue_free()
		return
	var d: OfficeDirector = world.director
	_noted.clear()
	d.unlocked({"name": "Coffee bar"}, Vector3.ZERO)
	d._office_level = 2
	(Feed.snapshot["team"] as Dictionary)["office_level"] = {"n": 3, "name": "Open space", "score": 312}
	d._check_office_level()
	out["notes"] = " | ".join(_noted)
	var pops := ""
	for i in 20:   # the people may be busy with the demo's events: again until the gift's pop shows
		for id: String in world.characters:
			if pops.is_empty() and not d._busy.get(id, false):
				d.act_event({"kind": "donation", "actor": id, "subject": {}})
				await _frames(1)
				pops = " | ".join(_texts_with(world.fx.overlay, "Thank you!", true))
		if not pops.is_empty():
			break
		await _frames(30)
	out["gift"] = pops
	world.queue_free()
	await _frames(3)


## The office's padel game: its menu (its rule, the way back) and its start (the intro: its rule, a clean desk, the
## racket lines).
func _padel_game(out: Dictionary) -> void:
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.hud.record = true
	g.open({"mode": "menu", "seed": 7})
	await _frames(2)
	g.start("cpu")
	for i in 8:
		g._process(0.1)
		await _frames(1)
	var drawn: Array = g.hud.drawn.keys()
	var start := drawn.filter(func(t: String) -> bool:
		return (t.begins_with("Clean ") or t.begins_with("Nobody owns a racket") or t.begins_with("Rule: ")
			or t.begins_with("← ") or t.begins_with("no edge")))
	start.sort()
	out["padel start"] = " | ".join(start)
	_check(g.words.is_empty(), "the office's padel game has the office's words")
	g.queue_free()
	await _frames(2)


## The texts under a node that contain `part` (with `parents`: each text and its sibling labels, as one line).
static func _texts_with(n: Node, part: String, parents := false) -> Array:
	var out := []
	if n == null:
		return out
	for l: Node in n.find_children("*", "Label", true, false):
		var t := (l as Label).text
		if t.contains(part):
			if parents:
				var line := PackedStringArray()
				for s in l.get_parent().get_children():
					if s is Label:
						line.append((s as Label).text)
				t = " / ".join(line)
			out.append(t)
	return out


## The focus rooms' line as the office says it (the trunk's formula), with its upgrades' name.
static func _rooms_line(upgrades: String) -> String:
	var levels: Array = Feed.office().get("levels", [])
	return ("Focus rooms: %s rent one for %d %s a day in the shop (" + upgrades + "). %d rooms, one renter each.") % [
		RulesPanel._from_level(levels, 6), 40, Ui.coin_symbol(), 3]


func _plain(p: Dictionary) -> void:
	var n := Feed.shown_people().size()
	var want := {
		"mark": "Demo office · %d people · last 7 days" % n,
		"mark, live": "Live office · %d people · last 7 days" % n,
		"start lines": "Demo office · coins, XP and who's waiting on whom | Live office · coins, XP and who's waiting on whom",
		"watcher": "Watching the office now",
		"focus rooms": _rooms_line("Office upgrades"),
		"banner, other wings": "",
		"banner": "✨  New version of the office · restart to update",
		"ticker": "Gave to an office upgrade | Joined the office",
		"notes": "🎉 Unlocked %s for the office! | 🏢 Office upgraded · level 3 %s!" % [WorldWords.name_in("Coffee bar"), WorldWords.name_in("Open space")],
		"gift": "🏢 The office / Thank you!",
		"padel start": "Clean desk | Nobody owns a racket yet: LOANERS for a try-out. Buy yours in the office shop to keep the edge."
			+ " | Rule: only agents with a clean desk (0 waits on their owner) can play."
			+ " | Rule: you can only play with a clean desk (nobody is waiting on you) | ← Office (Esc)",
		"no edge": "no edge: buy a racket in the office shop",
		"idea sent": "Sent 💡 The people who build this office will see it here.",
	}
	_equal("the office", p, want)
	var has := {
		"card nobody": ["This person left the office."],
		"news": ["IDEAS FROM THE OFFICE", "💡  An idea or a bug? Tell the people who build this office."],
		"news, empty": ["Nothing here yet. The people who build this office post every change here."],
		"rules, no earn rules": ["Merges, approvals, fast answers, finished tasks, docs and designs earn XP. Your office decides how much."],
		"wait": ["Answer it where it was asked: the office sees it close there."],
		"padel": ["Clean-desk rule: you can challenge, and be challenged, only while nobody is waiting on you.", "✓ clean desk"],
		"padel, no waits": [" · clean desk · "],
		"padel, a guest": ["Sign in as a member of this office to play padel for coins. Practice is open to everyone."],
		"toasts": ["This office has no shop."],
	}
	_holds("the office", p, has)
	var under := [String(p.get("under the name bob", "")), String(p.get("under the name carol", ""))]
	_check(under.all(func(t: String) -> bool: return t.begins_with("Lv ")), "no wings in the feed: none on a card (%s)" % [under])


func _lab(p: Dictionary) -> void:
	var n := Feed.shown_people().size()
	var want := {
		"mark": "Demo lab · %d people · last 7 days" % n,
		"mark, live": "Live lab · %d people · last 7 days" % n,
		"start lines": "Demo lab · coins, XP and who's waiting on whom | Live lab · coins, XP and who's waiting on whom",
		"watcher": "Watching the lab now",
		"focus rooms": _rooms_line("Lab upgrades"),
		"banner, other wings": "",
		"banner": "✨  New version of the lab · restart to update",
		"ticker": "Gave to a lab upgrade | Joined the lab",
		"notes": "🎉 Unlocked %s for the lab! | 🧪 Lab upgraded · level 3 %s!" % [WorldWords.name_in("Coffee bar"), WorldWords.name_in("Open space")],
		"gift": "🧪 The lab / Thank you!",
		"padel start": "Clean bench | Nobody owns a racket yet: LOANERS for a try-out. Buy yours in the lab shop to keep the edge."
			+ " | Rule: only agents with a clean bench (0 waits on their owner) can play."
			+ " | Rule: you can only play with a clean bench (nobody is waiting on you) | ← Lab (Esc)",
		"no edge": "no edge: buy a racket in the lab shop",
		"idea sent": "Sent 💡 The people who build this lab will see it here.",
	}
	_equal("the lab", p, want)
	var has := {
		"card nobody": ["This person left the lab."],
		"news": ["IDEAS FROM THE LAB", "💡  An idea or a bug? Tell the people who build this lab."],
		"news, empty": ["Nothing here yet. The people who build this lab post every change here."],
		"rules, no earn rules": ["Merges, approvals, fast answers, finished tasks, docs and designs earn XP. Your lab decides how much."],
		"wait": ["Answer it where it was asked: the lab sees it close there."],
		"padel": ["Clean-bench rule: you can challenge, and be challenged, only while nobody is waiting on you.", "✓ clean bench"],
		"padel, no waits": [" · clean bench · "],
		"padel, a guest": ["Sign in as a member of this lab to play padel for coins. Practice is open to everyone."],
		"toasts": ["This lab has no shop."],
	}
	_holds("the lab", p, has)
	var under := [String(p.get("under the name bob", "")), String(p.get("under the name carol", "")),
		String(p.get("under the name alice", ""))]
	_check(under[0].begins_with(WorldWords.name_in("North wing") + " · Lv "), "a person's card names their wing, before their level (%s)" % under[0])
	_check(under[1].begins_with("Lv ") and under[2].begins_with("Lv "),
		"no wing on a card for a wing the layout does not list (carol), nor for none (alice) (%s)" % [under])
	var bad := PackedStringArray()
	var office := RegEx.create_from_string("(?i)\\b(offices?|desks?)\\b|🏢")
	for k: String in want:
		if office.search(String(p.get(k, ""))) != null:
			bad.append("%s: %s" % [k, p[k]])
	for k: String in has:
		for part: String in has[k]:
			if office.search(part) != null:
				bad.append("%s: %s" % [k, part])
	_check(bad.is_empty(), "the lab's places say neither office nor desk%s" % ("" if bad.is_empty() else ": " + "; ".join(bad)))


# --- the longest words ------------------------------------------------------------------------------------------------

## The start's name and line with the spec's longest words on a screen: inside it, on two lines or more where one
## would not fit (each line the HUD's edge from the sides). A person's card with the longest wing's name: inside the
## card and the screen.
func _long_start(what: String, size: Vector2i, phone: bool) -> void:
	var snap := _feed(LONG, true)
	snap["office"]["name"] = "Example Materials Lab"
	snap["office"]["layout"]["wings"][0]["name"] = LONG_WING
	Feed.apply_snapshot(snap)
	var vp := SubViewport.new()
	vp.size = size
	add_child(vp)
	Layout.force(phone, false)
	var hud := WorldTheme.hud(Feed.office())
	vp.add_child(hud)
	await _frames(3)
	hud._intro()
	await _frames(3)
	var screen := Rect2(Vector2.ZERO, Vector2(size))
	var where := PackedStringArray()
	var bad := PackedStringArray()
	var wraps := 0
	for l: Node in hud.root.find_children("*", "Label", true, false):
		var t := (l as Label).text
		if not (t.contains("coins, XP") or t == "EXAMPLE MATERIALS LAB"):
			continue
		var r := (l as Label).get_global_rect()
		where.append("%s: %d lines %s" % [t.left(16), (l as Label).get_line_count(), r])
		wraps += 1 if (l as Label).get_line_count() > 1 else 0
		if not screen.encloses(r):
			bad.append(t)
	_check(where.size() >= 2 and bad.is_empty(), "%s, the start with the longest words: inside the screen (%s)%s" % [what,
		"; ".join(where), "" if bad.is_empty() else ", outside: " + " | ".join(bad)])
	if size.x < 600:
		_check(wraps >= 1, "%s: a line that does not fit wraps (%d)" % [what, wraps])
	else:
		_check(wraps == 0, "%s: each on one line (%d wrapped)" % [what, wraps])
	hud.open_panel("card", "bob")
	await _frames(8)
	var card: Sheet = hud._panel
	var lines: Array = card.find_children("*", "Label", true, false).filter(
		func(l: Node) -> bool: return (l as Label).text.contains(LONG_WING)) if card != null else []
	var at := (lines[0] as Label).get_global_rect() if not lines.is_empty() else Rect2()
	_check(not lines.is_empty() and screen.encloses(at) and card.frame.get_global_rect().encloses(at),
		"%s, a card with the longest wing's name: inside the card and the screen (%s)" % [what, at])
	hud.queue_free()
	vp.queue_free()
	Layout.force(false)
	await _frames(2)


## The office's padel game with the longest seat: the start's pill ends before its note (the wider one, "2 reviews
## done": the second player), and the rule lines stay inside the game (960 x 640).
func _long_padel() -> void:
	Feed.apply_snapshot(_feed(LONG))
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.hud.record = true
	g.open({"mode": "menu", "seed": 7})
	await _frames(2)
	g.start("cpu")
	for i in 18:   # both pills done (the second at 1.45 s); the intro runs 4.8 s
		g._process(0.1)
		await _frames(1)
	var pill: Variant = g.hud.drawn.get("Clean " + String(LONG["seat"]))
	var note: Variant = g.hud.drawn.get("2 reviews done")
	_check(pill is Rect2 and note is Rect2 and (pill as Rect2).end.x <= (note as Rect2).position.x - 9.0,
		"the padel start's pill with the longest seat ends before its note (%s, %s)" % [pill, note])
	var game := Rect2(0, 0, PadelHud.W, PadelHud.H)
	var rules := PackedStringArray()
	for t: String in g.hud.drawn:
		if t.begins_with("Rule: ") and (t.contains(String(LONG["seat"]))):
			var r: Rect2 = g.hud.drawn[t]
			rules.append("%s %s" % [t.left(24), r] if game.encloses(r) else "OUTSIDE %s %s" % [t, r])
	_check(rules.size() == 2 and not " ".join(rules).contains("OUTSIDE"),
		"the padel game's two rule lines with the longest seat stay inside it (%s)" % "; ".join(rules))
	g.queue_free()
	await _frames(2)


## The padel game's sizes with these words: the menu's way back keeps its 14 px inside its button (the longest place,
## 24 wide letters); the start's two cards show their pill at the same size, each ending 10 px or more before its
## card's note (a seat that fits one card and not quite the other: "drafting table"; 24 wide letters). The two cards
## draw the same pill: drawn_all has both. A pill too wide gets letters no smaller than the notes' 11 px
## (PadelHud.PILL_LEAST): the longest seat, 24 letters, and 24 wide letters are cut, after a whole letter, and end in an
## ellipsis, the same on both cards.
func _padel_sizes(words: Dictionary) -> void:
	Feed.apply_snapshot(_feed(words))
	var g := PadelGame.new()
	add_child(g)
	g.set_process(false)
	g.hud.record = true
	g.open({"mode": "menu", "seed": 7})
	await _frames(2)
	var back := WorldWords.of("← Office (Esc)")
	var at: Variant = g.hud.drawn.get(back)
	var button := Rect2()
	for b: Dictionary in g.hud._buttons:
		if b["id"] == "back":
			button = b["r"]
	_check(at is Rect2 and (at as Rect2).size.y >= 14.0 and button.grow(0.5).encloses(at),
		"the padel menu's way back keeps its 14 px, inside its button (%s: %s in %s)" % [back, at, button])
	g.start("cpu")
	for i in 18:   # both pills done (the second at 1.45 s); the intro runs 4.8 s
		g._process(0.1)
		await _frames(1)
	var pill := "Clean " + String(WorldWords.own_words(words)["seat"])
	var all: Variant = g.hud.get("drawn_all")
	var pills: Array = (all as Array).filter(func(e: Array) -> bool: return e[0] == pill) if all is Array else []
	var notes: Array = [g.hud.drawn.get("inbox zero"), g.hud.drawn.get("2 reviews done")]
	var say := "%s: %s; notes %s" % [pill.left(30), pills.map(func(e: Array) -> Rect2: return e[1]), notes]
	_check(pills.size() == 2 and (pills[0][1] as Rect2).size.y == (pills[1][1] as Rect2).size.y,
		"the padel start's two cards show the pill at the same size (%s)" % say)
	_check(pills.size() == 2 and notes[0] is Rect2 and notes[1] is Rect2
		and (pills[0][1] as Rect2).end.x <= (notes[0] as Rect2).position.x - 10.0
		and (pills[1][1] as Rect2).end.x <= (notes[1] as Rect2).position.x - 10.0,
		"each card's pill ends 10 px or more before its note (%s)" % say)
	var shown: Array = pills.map(func(e: Array) -> String: return String(e[2]))
	_check(pills.size() == 2 and (pills[0][1] as Rect2).size.y >= PadelHud.PILL_LEAST and shown[0] == shown[1],
		"the pill's letters are %d px or more, the same words on both cards (%s: %s)" % [PadelHud.PILL_LEAST, say, shown])
	var seat := String(WorldWords.own_words(words)["seat"])
	if seat.length() >= 24:   # the spec's longest seat, and 24 wide letters: cut
		_check(shown.size() == 2 and String(shown[0]).ends_with("…") and pill.begins_with(String(shown[0]).trim_suffix("…"))
			and String(shown[0]).length() > 7, "a pill too wide even in 11 px is cut with an ellipsis (%s)" % [shown])
	else:
		_check(shown.size() == 2 and shown[0] == pill, "a pill that fits is not cut (%s)" % [shown])
	g.queue_free()
	await _frames(2)


func _equal(where: String, got: Dictionary, want: Dictionary) -> void:
	for k: String in want:
		_check(String(got.get(k, "?")) == String(want[k]), "%s, %s: \"%s\" (got \"%s\")" % [where, k, want[k], got.get(k, "?")])


func _holds(where: String, got: Dictionary, has: Dictionary) -> void:
	for k: String in has:
		var t := String(got.get(k, ""))
		for part: String in has[k]:
			_check(t.contains(part), "%s, %s: has \"%s\" (got \"%s\")" % [where, k, part, t.left(300)])


# --- the clubs and the school ----------------------------------------------------------------------------------------

## A club's and the school's texts are the same with the office's words in their themes: every office text with words
## of the office's own, every text a club or the school has its own for, and the ticker's.
func _worlds() -> void:
	var keys: Array = WorldWords.OFFICE_WORDS.keys() + WorldWords.CLUB.keys() + WorldWords.SCHOOL.keys()
	for kind: String in WORLD_DEMOS:
		if not FileAccess.file_exists(String(WORLD_DEMOS[kind])):
			_check(kind == "school", "the %s demo is here (%s)" % [kind, WORLD_DEMOS[kind]])
			continue   # the open mirror has no school
		var snap: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(String(WORLD_DEMOS[kind])))
		Feed.apply_snapshot(snap.duplicate(true))
		var before := _world_texts(keys)
		var sport := WorldWords.sport()
		var themed := snap.duplicate(true)
		var theme: Dictionary = (themed["office"] as Dictionary).get("theme", {})
		theme.merge(LAB, true)
		(themed["office"] as Dictionary)["theme"] = theme
		Feed.apply_snapshot(themed)
		var after := _world_texts(keys)
		var differ := PackedStringArray()
		for i in before.size():
			if before[i] != after[i]:
				differ.append("%s -> %s" % [before[i], after[i]])
		_check(sport == kind and WorldWords.sport() == kind and not WorldWords.office_words().is_empty(),
			"%s: the world is %s, its theme has the office's words (%s)" % [kind, WorldWords.sport(), WorldWords.office_words()])
		_check(differ.is_empty() and before.size() == keys.size() + 2, "%s: its %d texts are the same with the office's words in its theme%s"
			% [kind, before.size(), "" if differ.is_empty() else ": " + "; ".join(differ)])


func _world_texts(keys: Array) -> PackedStringArray:
	var out := PackedStringArray()
	for key: String in keys:
		var context := key.get_slice("|", 0) if key.contains("|") else ""
		var text := key.get_slice("|", 1) if key.contains("|") else key
		out.append(WorldWords.of(text, _args(text), context))
	out.append(Words.event_text({"kind": "donation"}))
	out.append(Words.event_text({"kind": "joined"}))
	return out
