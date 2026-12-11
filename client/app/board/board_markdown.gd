class_name BoardMarkdown
extends RefCounted
## The board's Markdown as BBCode for a RichTextLabel: the part the office's board page draws
## (server/src/board/markdown.ts): paragraphs and line breaks, headings, rules, quotes, lists, code (spans and fenced
## blocks), bold, italic, strikethrough, @-mentions and links.
##
## Everything a post holds is text. Its square brackets turn into private-use characters first and into [lb] and [rb]
## only at the very end, so no part of a post can open a tag (no [img], no [url], no fonts or colours): the only tags
## in the result are the ones this file writes, from more private-use characters that a post cannot hold (they become
## U+FFFD, as control characters do). Links go only to https and http addresses (WebLink.ok, with a host); a link to
## anything else (javascript:, mailto:, data:, a file) stays text, and an image becomes a link to its address, never
## a picture. In a link's address every character but letters, digits and URL_SAFE is percent-encoded, so no quote or
## bracket stays in its [url] tag (a quote there would hide the words after the link). Emphasis that crosses
## (**a _b** c_) is left out of its line, so every tag closes in the order it opened. The panel opens a link through
## WebLink (meta_clicked).
##
## Every pattern has one way to match (as the server's), so a long post costs its length, never its square; and
## to_bbcode reads at most `max_chars` of a post (the panel draws long posts in parts).

const MENTION := "8fd3ff"      ## someone else's @name
const MENTION_ME := "ffd166"   ## the viewer's own
const CODE := "ffd9a8"
const CODE_BG := "ffffff1a"
const QUOTE := "a9b8d6"
const MAX_QUOTE_DEPTH := 3
const URL_SAFE := "-._~:/?#@!$&()*+,;=%"   ## what a link's address keeps as it is, with ASCII letters and digits

## Private-use characters: the escaped brackets, held pieces and the tags this file writes.
const L := ""   ## a "[" from the post
const R := ""   ## a "]" from the post
const HOLD := ""
const HOLD_END := ""
const B := ""
const B_END := ""
const I := ""
const I_END := ""
const S := ""
const S_END := ""
const AT := ""
const AT_ME := ""
const AT_END := ""
const CODE_ON := ""
const CODE_OFF := ""
const H := ""
const H_END := ""
const Q := ""
const Q_END := ""
const FENCE_ON := ""
const FENCE_OFF := ""
const BR := ""
const HR := ""
const UL := ""
const UL_END := ""
const OL := ""
const OL_END := ""
const OPENS := {B_END: B, I_END: I, S_END: S}   ## each emphasis end, and its start

static var _tags := {}
static var _re := {}


## A post's Markdown (at most `max_chars` of it; 0: all) as BBCode. `me`: the viewer's id, whose @-mentions stand
## out.
static func to_bbcode(text: String, max_chars := 0, me := "") -> String:
	_compile()
	var src := clean(text)
	if max_chars > 0 and src.length() > max_chars:
		src = src.left(max_chars)
	src = src.replace("[", L).replace("]", R)
	var keep: Array[String] = []
	var out := _blocks(src, 0, keep, me.to_lower())
	return _finish(out, keep)


## The text as the board shows it: Windows line ends made plain, and every control character (but line ends and
## tabs) and every private-use character this file uses turned into U+FFFD.
static func clean(text: String) -> String:
	_compile()
	return (_re["bad"] as RegEx).sub(text.replace("\r\n", "\n").replace("\r", "\n"), "�", true)


## The characters of `text` that to_bbcode(text, max_chars) leaves out (0 when it draws all of it).
static func left_out(text: String, max_chars: int) -> int:
	var n := clean(text).length()
	return maxi(0, n - max_chars) if max_chars > 0 else 0


## An address a link may go to: https or http with a host, no spaces or control characters, at most 2,000
## characters (WebLink.ok); "" for anything else (a private-use character too: this file writes tags with them).
## Every character but ASCII letters, digits and URL_SAFE is percent-encoded (its UTF-8 bytes: ' is %27, " %22,
## [ %5B), so nothing in it can end the [url] tag or open a quoted value there.
static func safe_url(raw: String) -> String:
	var s := raw.strip_edges()
	if s.length() > 2000 or not WebLink.ok(s):
		return ""
	var at := s.find("://") + 3
	if at >= s.length() or s[at] in ["/", "?", "#"]:
		return ""
	var out := PackedStringArray()
	for i in s.length():
		var c := s.unicode_at(i)
		if c >= 0xe000 and c <= 0xf8ff:
			return ""
		if (c >= 0x30 and c <= 0x39) or (c >= 0x41 and c <= 0x5a) or (c >= 0x61 and c <= 0x7a) or URL_SAFE.contains(s[i]):
			out.append(s[i])
		else:
			for b in s[i].to_utf8_buffer():
				out.append("%%%02X" % b)
	return "".join(out)


static func _compile() -> void:
	if not _re.is_empty():
		return
	var rx := func(p: String) -> RegEx:
		var r := RegEx.create_from_string(p)
		assert(r.is_valid(), "BoardMarkdown: bad pattern " + p)
		return r
	# control characters (not \n or \t) and the private-use block this file writes with
	_re["bad"] = rx.call("[\\x{0}-\\x{8}\\x{b}-\\x{1f}\\x{7f}\\x{e000}-\\x{e0ff}]")
	_re["fence"] = rx.call("^\\s{0,3}(`{3,}|~{3,})")
	_re["heading"] = rx.call("^\\s{0,3}(#{1,6})\\s")
	_re["rule"] = rx.call("^\\s{0,3}([-*_])(?:\\s*\\1){2,}\\s*$")
	_re["quote"] = rx.call("^\\s{0,3}>")
	_re["quote_mark"] = rx.call("^\\s{0,3}>\\s?")
	_re["ul"] = rx.call("^\\s{0,3}[-*+]\\s+")
	_re["ol"] = rx.call("^\\s{0,3}\\d{1,9}[.)]\\s+")
	_re["indented"] = rx.call("^\\s{2,}")
	_re["code"] = rx.call("`([^`\\n]+)`")
	# [label](address) and ![alt](address): the address may hold one level of round brackets
	_re["link"] = rx.call("(!?)" + L + "([^" + R + "\\n]{0,300})" + R
		+ "\\(((?:[^()\\s\\x{e002}-\\x{e0ff}]|\\([^()\\s\\x{e002}-\\x{e0ff}]{0,200}\\)){1,2000})\\)")
	_re["bare"] = rx.call("(^|[\\s(])(https?://[^\\s<>\"'\\x{e002}-\\x{e0ff}]+)")
	_re["hold"] = rx.call(HOLD + "(\\d+)" + HOLD_END)
	_re["bold"] = rx.call("\\*\\*([^*\\n]+?)\\*\\*")
	_re["bold_"] = rx.call("(^|[^\\w])__([^_\\n]+?)__(?!\\w)")
	_re["em"] = rx.call("(^|[^*\\w])\\*([^*\\n]+?)\\*(?![*\\w])")
	_re["em_"] = rx.call("(^|[^\\w])_([^_\\n]+?)_(?!\\w)")
	_re["del"] = rx.call("~~([^~\\n]+?)~~")
	_re["emph"] = rx.call("[" + B + B_END + I + I_END + S + S_END + "]")
	_re["at"] = rx.call("(?i)(^|[^\\w@/.&-])@([a-z0-9][a-z0-9_-]*)(?![\\w-])")
	_tags = {
		L: "[lb]", R: "[rb]", B: "[b]", B_END: "[/b]", I: "[i]", I_END: "[/i]", S: "[s]", S_END: "[/s]",
		AT: "[color=#%s][b]" % MENTION, AT_ME: "[color=#%s][b]" % MENTION_ME, AT_END: "[/b][/color]",
		CODE_ON: "[bgcolor=#%s][color=#%s][code]" % [CODE_BG, CODE], CODE_OFF: "[/code][/color][/bgcolor]",
		H: "[font_size=17][b]", H_END: "[/b][/font_size]", Q: "[indent][color=#%s]" % QUOTE, Q_END: "[/color][/indent]",
		FENCE_ON: "[indent][color=#%s][code]" % CODE, FENCE_OFF: "[/code][/color][/indent]", BR: "[br]",
		HR: "[hr color=#ffffff2e height=1 width=100%]", UL: "[ul]", UL_END: "[/ul]", OL: "[ol type=1]", OL_END: "[/ol]",
	}


static func _m(key: String, s: String) -> RegExMatch:
	return (_re[key] as RegEx).search(s)


static func _block_start(l: String) -> bool:
	for k: String in ["fence", "heading", "rule", "quote", "ul", "ol"]:
		if _m(k, l) != null:
			return true
	return false


static func _blocks(src: String, depth: int, keep: Array[String], me: String) -> String:
	var lines := src.split("\n")
	var out := PackedStringArray()
	var i := 0
	while i < lines.size():
		var line := lines[i]
		if line.strip_edges().is_empty():
			i += 1
			continue
		var fence := _m("fence", line)
		if fence != null:
			var mark := fence.get_string(1)
			var body := PackedStringArray()
			i += 1
			while i < lines.size() and not lines[i].strip_edges(true, false).begins_with(mark):
				body.append(lines[i])
				i += 1
			i += 1
			out.append(FENCE_ON + "\n".join(body) + FENCE_OFF)
			continue
		var h := _m("heading", line)
		if h != null:
			out.append(H + _inline(heading_text(line.substr(h.get_end())), keep, me) + H_END)
			i += 1
			continue
		if _m("rule", line) != null:
			out.append(HR)
			i += 1
			continue
		if _m("quote", line) != null and depth < MAX_QUOTE_DEPTH:
			var q := PackedStringArray()
			while i < lines.size() and _m("quote", lines[i]) != null:
				q.append((_re["quote_mark"] as RegEx).sub(lines[i], ""))
				i += 1
			out.append(Q + _blocks("\n".join(q), depth + 1, keep, me) + Q_END)
			continue
		if _m("ul", line) != null or _m("ol", line) != null:
			var ordered := _m("ul", line) == null
			var key := "ol" if ordered else "ul"
			var items := PackedStringArray()
			while i < lines.size() and _m(key, lines[i]) != null:
				var item := PackedStringArray([_inline((_re[key] as RegEx).sub(lines[i], ""), keep, me)])
				i += 1
				while i < lines.size() and not lines[i].strip_edges().is_empty() and not _block_start(lines[i]) \
						and _m("indented", lines[i]) != null:
					item.append(_inline(lines[i].strip_edges(), keep, me))
					i += 1
				items.append(BR.join(item))
			out.append((OL if ordered else UL) + "\n".join(items) + (OL_END if ordered else UL_END))
			continue
		var para := PackedStringArray([_inline(line.strip_edges(), keep, me)])
		i += 1
		while i < lines.size() and not lines[i].strip_edges().is_empty() and not _block_start(lines[i]):
			para.append(_inline(lines[i].strip_edges(), keep, me))
			i += 1
		out.append("\n".join(para))
	return "\n\n".join(out)


## A heading's text: trimmed, without a closing run of #s that stands apart ("# Title ##" is "Title", "# C#" stays).
static func heading_text(rest: String) -> String:
	var t := rest.strip_edges()
	var e := t.length()
	while e > 0 and t[e - 1] == "#":
		e -= 1
	if e == 0:
		return ""
	if e < t.length() and t[e - 1] in [" ", "\t"]:
		return t.left(e).strip_edges(false, true)
	return t


## One line: code spans, links, bare addresses, emphasis and mentions. Code, links and addresses are held (a
## private-use mark and their index in `keep`), so the patterns after them never reach into them.
static func _inline(raw: String, keep: Array[String], me: String) -> String:
	var s := _each(raw, "code", func(m: RegExMatch) -> String:
		return _hold(keep, CODE_ON + m.get_string(1) + CODE_OFF))
	s = _each(s, "link", func(m: RegExMatch) -> String:
		var img := not m.get_string(1).is_empty()
		var label := m.get_string(2)
		var href := m.get_string(3)   # holds nothing: the pattern leaves held pieces out of an address
		var url := safe_url(_plain(href))
		var text := label if not label.is_empty() else ("image" if img else href)
		if url.is_empty():
			return text   # not a web address: its text only (the patterns after this one still read it)
		return _hold(keep, "[url=%s]%s[/url]" % [url, _back(text, keep) + (" (image)" if img else "")]))
	# a bare address runs to the next space; the punctuation that ends it (a full stop, a closing bracket) stays text
	s = _each(s, "bare", func(m: RegExMatch) -> String:
		var pre := m.get_string(1)
		var whole := m.get_string(2)
		var end := whole.length()
		var min_end := whole.find("//") + 3
		while end > min_end and whole[end - 1] in [".", ",", ";", ":", "!", "?", ")"]:
			end -= 1
		var href := whole.left(end)
		var url := safe_url(_plain(href))
		if url.is_empty():
			return m.get_string(0)
		return pre + _hold(keep, "[url=%s]%s[/url]" % [url, href]) + whole.substr(end))
	return _emphasis(s, me)


static func _emphasis(s: String, me: String) -> String:
	s = (_re["bold"] as RegEx).sub(s, B + "$1" + B_END, true)
	s = (_re["bold_"] as RegEx).sub(s, "$1" + B + "$2" + B_END, true)
	s = (_re["em"] as RegEx).sub(s, "$1" + I + "$2" + I_END, true)
	s = (_re["em_"] as RegEx).sub(s, "$1" + I + "$2" + I_END, true)
	s = (_re["del"] as RegEx).sub(s, S + "$1" + S_END, true)
	if not _nested(s):
		s = (_re["emph"] as RegEx).sub(s, "", true)   # crossed (**a _b** c_): the line without its emphasis
	return _each(s, "at", func(m: RegExMatch) -> String:
		var who := m.get_string(2)
		return m.get_string(1) + (AT_ME if not me.is_empty() and who.to_lower() == me else AT) + "@" + who + AT_END)


## Whether the emphasis in a line closes in the order it opened: each end after the ends of what opened inside it.
static func _nested(s: String) -> bool:
	var open := PackedStringArray()
	for m in (_re["emph"] as RegEx).search_all(s):
		var c := m.get_string()
		if not OPENS.has(c):
			open.append(c)
		elif open.is_empty() or open[open.size() - 1] != OPENS[c]:
			return false
		else:
			open.remove_at(open.size() - 1)
	return open.is_empty()


## `s` with every match of the pattern `key` replaced by what `f` makes of it.
static func _each(s: String, key: String, f: Callable) -> String:
	var parts := PackedStringArray()
	var at := 0
	for m in (_re[key] as RegEx).search_all(s):
		parts.append(s.substr(at, m.get_start() - at))
		parts.append(String(f.call(m)))
		at = m.get_end()
	if at == 0:
		return s
	parts.append(s.substr(at))
	return "".join(parts)


static func _hold(keep: Array[String], bbcode: String) -> String:
	keep.append(bbcode)
	return HOLD + str(keep.size() - 1) + HOLD_END


## The held pieces in `s` put back (a held piece already holds its own).
static func _back(s: String, keep: Array[String]) -> String:
	if not s.contains(HOLD):
		return s
	return _each(s, "hold", func(m: RegExMatch) -> String:
		var k := int(m.get_string(1))
		return keep[k] if k < keep.size() else "")


## An address as the post wrote it: its escaped brackets and any held piece back as text.
static func _plain(s: String) -> String:
	return s.replace(L, "[").replace(R, "]")


static func _finish(s: String, keep: Array[String]) -> String:
	s = _back(s, keep)
	var parts := PackedStringArray()
	var run := 0
	for i in s.length():
		var c := s.unicode_at(i)
		if c >= 0xe000 and c <= 0xe0ff:
			parts.append(s.substr(run, i - run))
			parts.append(String(_tags.get(char(c), "�")))
			run = i + 1
	if run == 0:
		return s
	parts.append(s.substr(run))
	return "".join(parts)
