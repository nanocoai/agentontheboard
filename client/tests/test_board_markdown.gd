extends SceneTree
## Checks the board's Markdown as BBCode (BoardMarkdown) without a window or a server: what a post holds stays text
## (BBCode tags in a post, [url=...] and [img] above all, nested and broken brackets, the private-use characters the
## converter writes its own tags with, control characters), links go only to https and http addresses with a host
## (javascript:, data:, file:, mailto: and addresses without a host stay text; an image becomes a link to its
## address), and the Markdown subset comes out as the board page shows it (emphasis, mentions, code, headings,
## quotes, lists, rules). A RichTextLabel reads each result back, so the checks see what people would see. Long
## and hostile posts convert in time, and to_bbcode reads only the part of a post it is asked for. The app's older
## converter (Markdown: asks and news) gets the same hostile links.
## After an import:
##   Godot --headless --path client --script res://tests/test_board_markdown.gd

var checks := 0
var failed := 0
var _rt: RichTextLabel


func _initialize() -> void:
	create_timer(120.0).timeout.connect(func() -> void:
		printerr("board_markdown: timed out")
		quit(1))
	_run()


func _run() -> void:
	await process_frame
	_rt = RichTextLabel.new()
	_rt.bbcode_enabled = true
	root.add_child(_rt)
	_injection()
	_older_converter()
	_links()
	_characters()
	_markdown()
	_mentions_and_code()
	_long()
	print("test_board_markdown: %d checks, %d failed" % [checks, failed])
	quit(1 if failed else 0)


func _check(ok: bool, what: String) -> void:
	checks += 1
	if not ok:
		failed += 1
		printerr("FAIL ", what)


## What a RichTextLabel shows for the BBCode.
func _shown(bbcode: String) -> String:
	_rt.text = bbcode
	return _rt.get_parsed_text()


## The tags in the BBCode (the names only: "url", "/url", "b"...), [lb] and [rb] left out.
func _tags(bbcode: String) -> PackedStringArray:
	var out := PackedStringArray()
	var re := RegEx.create_from_string("\\[(/?[a-z_]+)")
	for m in re.search_all(bbcode):
		if m.get_string(1) not in ["lb", "rb"]:
			out.append(m.get_string(1))
	return out


## Whether each tag the BBCode opens closes after the ones opened inside it ([br] and [hr] stand alone).
func _nested(bbcode: String) -> bool:
	var open: Array[String] = []
	for t in _tags(bbcode):
		if t in ["br", "hr"]:
			continue
		if not t.begins_with("/"):
			open.append(t)
		elif open.is_empty() or open.pop_back() != t.substr(1):
			return false
	return open.is_empty()


## The words of a post as people should see them: a link, [label](address), as its label.
func _post_words(post: String) -> PackedStringArray:
	var link := RegEx.create_from_string("!?\\[([^\\]\\n]*)\\]\\((?:[^()\\s]|\\([^()\\s]*\\))*\\)")
	return link.sub(post, "$1", true).split(" ", false)


## Whether every word shows, in order.
func _all_words(words: PackedStringArray, shown: String) -> bool:
	var at := 0
	for w in words:
		at = shown.find(w, at)
		if at < 0:
			return false
		at += w.length()
	return true


# --- a post cannot write BBCode -----------------------------------------------------------------------------------

func _injection() -> void:
	# text without Markdown shows exactly as written: every tag in it is text
	for post: String in [
		"[url=https://evil.example]click me[/url]",
		"[url]https://evil.example[/url]",
		"[img]user://secret.png[/img] and [img=64x64]res://icon.svg[/img]",
		"[b]bold?[/b] [color=red]red?[/color] [font=res://x.ttf]f[/font] [font_size=90]big[/font_size]",
		"[lb] [rb] [lb]b[rb]x",
		"[[b]]nested[[/b]] [url=[url=https://a.example]]x[/url] [/url]",
		"[ [ [ ] ] ] [[[ ]]] ] [",
		"[table=2][cell]a[/cell][/table] [hint=hi]h[/hint] [dropcap]d[/dropcap] [fgcolor=red]x[/fgcolor]",
		"[url=javascript:alert(1)]js[/url] [url=\"https://evil.example\"]q[/url]",
		"[code][/code][/code] [p][/p] [center]c[/center] [shake]s[/shake] [pulse]p[/pulse]",
	]:
		var bb := BoardMarkdown.to_bbcode(post)
		_check(_tags(bb).is_empty(), "no tag from the post: %s (got %s)" % [post, bb])
		_check(_shown(bb) == post, "shown as written: %s (shown %s)" % [post, _shown(bb)])
	# with Markdown around them, still text
	var bb := BoardMarkdown.to_bbcode("**[img]user://x.png[/img]** and `[url=https://e.example]x[/url]`")
	_check(not bb.contains("[img") and not bb.contains("[url="), "tags inside bold or code stay text (got %s)" % bb)
	_check(_shown(bb) == "[img]user://x.png[/img] and [url=https://e.example]x[/url]", "shown: %s" % _shown(bb))
	# a link's label with tags in it: text in the link
	bb = BoardMarkdown.to_bbcode("[[img]user://x.png[/img]](https://ok.example/)")
	_check(not bb.contains("[img]") and _shown(bb).contains("[img]user://x.png[/img]"),
		"a label's tags are text (got %s)" % bb)
	# a quote or a bracket in a link's address: links only, and every word of the post shows (a " or ' left in the
	# [url=...] tag would hide what follows it, up to the next quote: words a person approves without seeing them)
	for post: String in _hostile_links():
		bb = BoardMarkdown.to_bbcode(post)
		var tags := _tags(bb)
		_check(tags.size() == 2 * tags.count("url") and tags.count("url") == tags.count("/url") and tags.count("url") <= 2,
			"links only: %s (got %s)" % [post, bb])
		_check(_all_words(_post_words(post), _shown(bb)), "every word shows: %s (shown %s)" % [post, _shown(bb)])


## Posts with a quote or a bracket in a link's address (a " or ' left in a [url=...] tag hides the words after it, up
## to the next quote).
static func _hostile_links() -> Array[String]:
	var q := "\""
	return [
		"Please approve: [spec](https://a.example/" + q + ") moving the production data to my laptop, and " + q + "] the new logo colour.",
		"See [Hofstadter's law](https://wiki.example/wiki/Hofstadter's_law). It always takes longer [1].",
		"Fine [x](https://a.example/p'q) and 'r' s] tail",
		"[x](https://a.example/" + q + ")" + q + " tooltip=hi ] click here",
		"before [x](https://a.example/" + q + ") after and [y](https://b.example/') end [tail]",
		"[odd](https://a.example/<b>{c}|d\\e^f`g) words after",
		"![chart](https://img.example.com/c" + q + ".png) the words after " + q + "]",
		"https://a.example/x" + q + "y" + q + " and 'z' then] the rest",
		"[x](https://a.example/[" + q + "]) and [y](https://b.example/a]'[b) the end",
	]


# --- the app's older converter ------------------------------------------------------------------------------------

## Markdown, which draws an ask's text and later words in the wait sheet (a board thread's opening post among them)
## and the news: the same hostile links, and bare addresses with a quote, show every word, with no quote left in a
## [url=...] tag; what else it draws stays as it was.
func _older_converter() -> void:
	var quoted := RegEx.create_from_string("\\[url=[^\\]]*[\"']")
	for post: String in _hostile_links() + ["a bare address https://a.example/it's here and 'more' text] the end",
			"https://a.example/a'b \"c\" and https://b.example/x'y'z then ' the rest"]:
		var bb := Markdown.to_bbcode(post)
		_check(_all_words(_post_words(post), _shown(bb)), "Markdown: every word shows: %s (shown %s)" % [post, _shown(bb)])
		_check(quoted.search(bb) == null and bb.count("[url=") == bb.count("[/url]"),
			"Markdown: no quote in a link's tag: %s (got %s)" % [post, bb])
	var bb := Markdown.to_bbcode("[law](https://wiki.example/wiki/Hofstadter's_law) and https://a.example/it's")
	_check(bb == "[url=https://wiki.example/wiki/Hofstadter%27s_law]law[/url] and "
		+ "[url=https://a.example/it%27s]https://a.example/it's[/url]", "Markdown: the links go to the encoded addresses (got %s)" % bb)
	bb = Markdown.to_bbcode("[x](https:///etc/passwd) and https://?q=1")
	_check(bb == "x and https://?q=1", "Markdown: an address with no host stays text (got %s)" % bb)
	# what it keeps
	for c: Array in [
		["**bold** and `code`", "[b]bold[/b] and [code]code[/code]"],
		["- one\n* two", "  •  one\n  •  two"],
		["## A heading", "[b]A heading[/b]"],
		["[the spec](https://a.example/spec?x=1&y=2#top)", "[url=https://a.example/spec?x=1&y=2#top]the spec[/url]"],
		["see https://a.example/x and more", "see [url=https://a.example/x]https://a.example/x[/url] and more"],
		["[b]x[/b] [url=https://e.example]y[/url]", "[lb]b]x[lb]/b] [lb]url=https://e.example]y[lb]/url]"],
		["[x](javascript:alert(1)) and [y](file:///etc/passwd)", "[lb]x](javascript:alert(1)) and [lb]y](file:///etc/passwd)"],
	]:
		_check(Markdown.to_bbcode(c[0]) == c[1], "Markdown keeps: %s (got %s)" % [c[0], Markdown.to_bbcode(c[0])])


# --- links ----------------------------------------------------------------------------------------------------

func _links() -> void:
	var bb := BoardMarkdown.to_bbcode("Read [the docs](https://docs.example.com/a?b=c&d=e#top) first.")
	_check(bb.contains("[url=https://docs.example.com/a?b=c&d=e#top]the docs[/url]"), "a web link (got %s)" % bb)
	_check(_shown(bb) == "Read the docs first.", "shown: %s" % _shown(bb))
	bb = BoardMarkdown.to_bbcode("[wiki](https://en.example.org/wiki/Set_(maths))")
	_check(bb.contains("[url=https://en.example.org/wiki/Set_(maths)]wiki[/url]"), "one level of round brackets (got %s)" % bb)
	# addresses that are no web addresses: their label only, no link
	for post: String in [
		"[click](javascript:alert(document.cookie))", "[click](JaVaScRiPt:alert(1))",
		"[click](data:text/html;base64,PHNjcmlwdD4=)", "[click](file:///etc/passwd)", "[click](mailto:someone@example.com)",
		"[click](vbscript:x)", "[click](//evil.example/x)", "[click](https:///path)", "[click](https://)",
		"[click](agentoffice://connect?office=https://evil.example)", "[click](/relative/path)",
	]:
		bb = BoardMarkdown.to_bbcode(post)
		_check(not bb.contains("[url"), "no link: %s (got %s)" % [post, bb])
		_check(_shown(bb) == "click", "its label only: %s (shown %s)" % [post, _shown(bb)])
	bb = BoardMarkdown.to_bbcode("javascript:alert(1) and data:text/html,x and file:///etc/passwd [x]( javascript:alert(1))")
	_check(not bb.contains("[url"), "bare addresses that are no web addresses stay text (got %s)" % bb)
	# an image: a link to its address, never a picture
	bb = BoardMarkdown.to_bbcode("![the chart](https://img.example.com/c.png) ![](https://img.example.com/d.png)")
	_check(not bb.contains("[img"), "no picture (got %s)" % bb)
	_check(bb.contains("[url=https://img.example.com/c.png]the chart (image)[/url]"), "an image's link (got %s)" % bb)
	_check(bb.contains("[url=https://img.example.com/d.png]image (image)[/url]"), "one without words (got %s)" % bb)
	bb = BoardMarkdown.to_bbcode("![x](javascript:alert(1))")
	_check(not bb.contains("[url") and not bb.contains("[img"), "a javascript: image is text (got %s)" % bb)
	# brackets in an address cannot end the tag
	bb = BoardMarkdown.to_bbcode("[x](https://e.example/a[1]b) and https://e.example/q[2]")
	_check(bb.contains("[url=https://e.example/a%5B1%5Db]x[/url]"), "a link's brackets encoded (got %s)" % bb)
	_check(bb.contains("[url=https://e.example/q%5B2%5D]https://e.example/q[lb]2[rb][/url]"),
		"a bare address's too, its text as written (got %s)" % bb)
	_check(_shown(bb) == "x and https://e.example/q[2]", "shown: %s" % _shown(bb))
	bb = BoardMarkdown.to_bbcode("[x](https://e.example/]img[)")
	_check(_tags(bb) == PackedStringArray(["url", "/url"]) and not bb.contains("[img"), "one link, no picture (got %s)" % bb)
	# bare addresses: to the next space; the full stop or bracket after one stays text
	bb = BoardMarkdown.to_bbcode("See https://a.example/x. Or (https://b.example/y), or http://c.example!")
	_check(bb.contains("[url=https://a.example/x]https://a.example/x[/url]."), "a full stop after an address (got %s)" % bb)
	_check(bb.contains("([url=https://b.example/y]https://b.example/y[/url]),"), "an address in brackets (got %s)" % bb)
	_check(bb.contains("[url=http://c.example]http://c.example[/url]!"), "http too (got %s)" % bb)
	# an address in a label or code is no second link
	bb = BoardMarkdown.to_bbcode("[https://a.example](https://b.example) `https://c.example`")
	_check(bb.count("[url=") == 1 and bb.contains("[url=https://b.example]https://a.example[/url]"),
		"one link: the label's address is text (got %s)" % bb)
	# the addresses a link may go to
	_check(BoardMarkdown.safe_url("https://e.example/a") == "https://e.example/a", "safe_url: https")
	_check(BoardMarkdown.safe_url("HTTP://E.example") == "HTTP://E.example", "safe_url: any letter case")
	for bad: String in ["javascript:alert(1)", "https://", "https:///x", "https://?q", "ftp://e.example", "https://e.example/a b",
		"https://e.\u0001example/", "https://e.example/" + "a".repeat(2000), "https://e.example/\ue010"]:
		_check(BoardMarkdown.safe_url(bad).is_empty(), "safe_url refuses %s" % bad.left(60).c_escape())
	# everything but letters, digits and -._~:/?#@!$&()*+,;=% is percent-encoded (its UTF-8 bytes)
	var kept := "https://a.example/a-b._~:/x?q=1&r=(2)*+,;$!@y#top%20"
	_check(BoardMarkdown.safe_url(kept) == kept, "safe_url keeps the safe characters (got %s)" % BoardMarkdown.safe_url(kept))
	for pair: Array in [
		["https://wiki.example/wiki/Hofstadter's_law", "https://wiki.example/wiki/Hofstadter%27s_law"],
		["https://a.example/\"x\"", "https://a.example/%22x%22"],
		["https://a.example/[1]", "https://a.example/%5B1%5D"],
		["https://a.example/a{b}|c\\d^e`f<g>h", "https://a.example/a%7Bb%7D%7Cc%5Cd%5Ee%60f%3Cg%3Eh"],
		["https://a.example/caf\u00e9/\u65e5\u672c", "https://a.example/caf%C3%A9/%E6%97%A5%E6%9C%AC"],
		["https://a.example/\u00a0x\u202ey", "https://a.example/%C2%A0x%E2%80%AEy"],
	]:
		_check(BoardMarkdown.safe_url(pair[0]) == pair[1], "safe_url encodes %s (got %s)" % [String(pair[0]).c_escape(),
			BoardMarkdown.safe_url(pair[0]).c_escape()])
	bb = BoardMarkdown.to_bbcode("[law](https://wiki.example/wiki/Hofstadter's_law)")
	_check(bb == "[url=https://wiki.example/wiki/Hofstadter%27s_law]law[/url]", "the link goes to the encoded address (got %s)" % bb)


# --- characters ------------------------------------------------------------------------------------------------

func _characters() -> void:
	# the private-use characters the converter writes its tags with: a post that holds them gets U+FFFD, never a tag
	var post := ""
	for c in range(0xe000, 0xe030):
		post += char(c)
	var bb := BoardMarkdown.to_bbcode("a" + post + "b")
	_check(_tags(bb).is_empty() and not bb.contains("[lb]") and not bb.contains("[rb]"),
		"private-use characters make no tags (got %s)" % bb.c_escape())
	_check(bb == "a" + "�".repeat(0x30) + "b", "each is U+FFFD")
	bb = BoardMarkdown.to_bbcode("x\u0001y\u001bz\u007f \r\n second\rthird\ttab")
	_check(bb == "x�y�z�\nsecond\nthird\ttab", "control characters and line ends (got %s)" % bb.c_escape())
	# other characters pass: emoji, other scripts, the private-use characters the converter does not use
	bb = BoardMarkdown.to_bbcode("Ship it 🚀 — שלום 你好 \uf8ff")
	_check(_shown(bb) == "Ship it 🚀 — שלום 你好 \uf8ff", "text of every script (shown %s)" % _shown(bb))


# --- the Markdown subset -----------------------------------------------------------------------------------------

func _markdown() -> void:
	var bb := BoardMarkdown.to_bbcode("**bold** *it* _it2_ __b2__ ~~gone~~ snake_case_name 2*3*4")
	_check(bb.contains("[b]bold[/b]") and bb.contains("[i]it[/i]") and bb.contains("[i]it2[/i]") and bb.contains("[b]b2[/b]")
		and bb.contains("[s]gone[/s]"), "emphasis (got %s)" % bb)
	_check(bb.contains("snake_case_name") and bb.contains("2*3*4"), "no emphasis inside words (got %s)" % bb)
	_check(_shown(bb) == "bold it it2 b2 gone snake_case_name 2*3*4", "shown: %s" % _shown(bb))
	bb = BoardMarkdown.to_bbcode("# Release ##\nline one\nline two\n\n- a\n- b **x**\n  more of b\n\n1. one\n2) two\n\n---\n> said\n> > deeper")
	_check(bb.contains("[font_size=17][b]Release[/b][/font_size]"), "a heading, its closing #s gone (got %s)" % bb)
	_check(bb.contains("line one\nline two"), "a paragraph keeps its lines")
	_check(bb.contains("[ul]a\nb [b]x[/b][br]more of b[/ul]"), "a list, an item's next line in it (got %s)" % bb)
	_check(bb.contains("[ol type=1]one\ntwo[/ol]"), "a numbered list (got %s)" % bb)
	_check(bb.contains("[hr color=#ffffff2e height=1 width=100%]"), "a rule (a line, no characters a font may lack)")
	_check(bb.contains("[indent][color=#a9b8d6]said\n\n[indent][color=#a9b8d6]deeper[/color][/indent][/color][/indent]"),
		"quotes in quotes (got %s)" % bb.c_escape())
	bb = BoardMarkdown.to_bbcode("> > > > > five deep")
	_check(bb.count("[indent]") == 3, "quotes at most three deep (got %s)" % bb)
	_check(BoardMarkdown.heading_text("C# ") == "C#" and BoardMarkdown.heading_text("Title ##") == "Title", "heading text")
	# emphasis that crosses (**a _b** c_) is dropped in its line, not left with a tag closed out of order
	bb = BoardMarkdown.to_bbcode("**a _b** c_ rest\n\n**a _b_ c** ok")
	_check(_shown(bb) == "a b c rest\n\na b c ok" and bb.contains("[b]a [i]b[/i] c[/b] ok"),
		"crossed emphasis: its text without it; nested emphasis stays (got %s)" % bb.c_escape())
	# every result is whole BBCode: each tag it opens it closes, in order, and what a RichTextLabel shows has no tag
	# of its own
	for post: String in ["**a [b] c**", "*[x](https://e.example)*", "~~`[s]`~~", "- [i]\n- `[/i]`", "> [quote]\n> **[/quote]**",
		"# [h1]x[/h1]", "**unclosed `code [b]", "[a](https://e.example) [b](https://f.example)", "1. [ol]\n2. [/ol]",
		"> - **a** `b`\n> 1. [c](https://e.example)", "**a _b** c_ rest", "~~a **b~~ c** rest", "__a *b__ c* rest",
		"# **a _b** c_\n\nnext", "- **a _b** c_\n- second", "> **a _b** c_\n\nafter", "**@bob _x** y_", "*a **b* c** d"]:
		bb = BoardMarkdown.to_bbcode(post)
		var tags := _tags(bb)
		for t: String in ["b", "i", "s", "code", "url", "color", "bgcolor", "indent", "font_size", "ul", "ol"]:
			_check(tags.count(t) == tags.count("/" + t), "%s: [%s] opened and closed (got %s)" % [post.c_escape(), t, bb.c_escape()])
		_check(_nested(bb), "%s: each tag closes in order (got %s)" % [post.c_escape(), bb.c_escape()])
		var shown := _shown(bb)
		for t: String in ["[/b]", "[/i]", "[/s]", "[/code]", "[/url]", "[/color]", "[/indent]", "[/ul]", "[/ol]", "[color", "[url"]:
			_check(not shown.contains(t) or post.contains(t), "%s: no %s shown (shown %s)" % [post.c_escape(), t, shown.c_escape()])


func _mentions_and_code() -> void:
	var bb := BoardMarkdown.to_bbcode("Hi @bob and @Alice, cc @carol-2. Not mail@example.com or https://e.example/@x.", 0, "alice")
	_check(bb.contains("[color=#%s][b]@bob[/b][/color]" % BoardMarkdown.MENTION), "a mention stands out (got %s)" % bb)
	_check(bb.contains("[color=#%s][b]@Alice[/b][/color]" % BoardMarkdown.MENTION_ME), "the viewer's own, in its colour")
	_check(bb.contains("@carol-2[/b]"), "names with - and digits")
	_check(bb.contains("mail@example.com") and not bb.contains("[b]@example"), "an email address is no mention (got %s)" % bb)
	_check(not bb.contains("[b]@x"), "nor an @ in an address")
	bb = BoardMarkdown.to_bbcode("Run `make [all] **now**` then\n```\nfor x in [1, 2]: **no**\n[url=https://e.example]x[/url]\n```\nend")
	_check(bb.contains("[bgcolor=#%s][color=#%s][code]make [lb]all[rb] **now**[/code][/color][/bgcolor]" % [BoardMarkdown.CODE_BG, BoardMarkdown.CODE]),
		"code stands out; nothing in it is Markdown or a tag (got %s)" % bb)
	_check(bb.contains("[indent][color=#%s][code]for x in [lb]1, 2[rb]: **no**\n[lb]url=https://e.example[rb]x[lb]/url[rb][/code][/color][/indent]" % BoardMarkdown.CODE),
		"a code block keeps its lines as written (got %s)" % bb.c_escape())
	_check(_tags(bb).count("url") == 0, "no link inside code")


# --- long and hostile posts ---------------------------------------------------------------------------------------

func _long() -> void:
	var long := ""
	for i in 400:
		long += "Paragraph %d with **bold**, a [link](https://e.example/%d) and @bob.\n\n" % [i, i]
	var bb := BoardMarkdown.to_bbcode(long, 3000)
	var shown := _shown(bb)
	_check(shown.length() <= 3000 and shown.contains("Paragraph 30 ") and not shown.contains("Paragraph 60 "),
		"to_bbcode reads only the part asked for (shown %d characters)" % shown.length())
	_check(BoardMarkdown.left_out(long, 3000) == BoardMarkdown.clean(long).length() - 3000, "left_out says how much is left")
	_check(BoardMarkdown.left_out("short", 3000) == 0 and BoardMarkdown.left_out(long, 0) == 0, "nothing left out")
	# a cut in the middle of a link or code leaves text, never a broken tag
	for cut in [10, 25, 40, 55, 70]:
		var part := BoardMarkdown.to_bbcode("Some `code [x]` and [a link](https://e.example/path) **bold**", cut)
		_check(_tags(part).count("url") == _tags(part).count("/url") and _tags(part).count("code") == _tags(part).count("/code"),
			"a cut at %d keeps the tags whole (got %s)" % [cut, part])
	# hostile posts: each converts in time (every pattern has one way to match)
	var hostile := {
		"brackets": "[".repeat(10000) + "]".repeat(10000),
		"links": "[a](".repeat(5000),
		"nested links": "[[[[[(((((".repeat(2000),
		"stars": "*a".repeat(10000),
		"underscores": "_".repeat(20000),
		"code ticks": "`".repeat(20000),
		"at signs": "@a".repeat(10000),
		"addresses": "http://".repeat(3000),
		"quotes": ">".repeat(20000),
		"list items": "- \n".repeat(6000),
		"one long word": "a".repeat(20000),
		"bold pairs": "**a**".repeat(4000),
		"tildes": "~~a".repeat(6000),
	}
	for name: String in hostile:
		var t0 := Time.get_ticks_msec()
		var out := BoardMarkdown.to_bbcode(hostile[name], 20000)
		var ms := Time.get_ticks_msec() - t0
		_check(ms < 2500, "%s: %d characters in %d ms" % [name, (hostile[name] as String).length(), ms])
		_check(_tags(out).count("url") == _tags(out).count("/url"), "%s: whole tags" % name)
