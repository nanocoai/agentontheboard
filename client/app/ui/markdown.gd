class_name Markdown
extends RefCounted
## A small, safe part of markdown for text from tools (asks, news): **bold**, `code`, lists, headings and links,
## as BBCode for a RichTextLabel. Everything else is plain text: square brackets in the source are escaped first,
## so a source cannot add its own BBCode (no images, no colours, no tags). Links: http and https only.

static var _link: RegEx
static var _bold: RegEx
static var _code: RegEx
static var _url: RegEx


static func to_bbcode(text: String) -> String:
	if _link == null:
		_link = RegEx.create_from_string("\\[([^\\]\\n]{1,200})\\]\\((https?://[^)\\s]{1,2000})\\)")
		_bold = RegEx.create_from_string("\\*\\*([^*\\n]{1,500})\\*\\*")
		_code = RegEx.create_from_string("`([^`\\n]{1,500})`")
		_url = RegEx.create_from_string("(?<![=\\]\\w])(https?://[^\\s\\[\\]<>\"]{1,2000})")
	# 1. markdown links become placeholders, so escaping does not break them
	var links: Array = []
	for m in _link.search_all(text):
		links.append([m.get_string(1), m.get_string(2)])
	var i := 0
	for m in _link.search_all(text):
		text = text.replace(m.get_string(0), "\u0001%d\u0001" % i)
		i += 1
	# 2. no BBCode from the source
	text = text.replace("[", "\u0002")
	text = text.replace("\u0002", "[lb]")
	# 3. markdown we keep
	var lines := PackedStringArray()
	for line in text.split("\n"):
		var l := line
		var t := l.strip_edges(true, false)
		if t.begins_with("- ") or t.begins_with("* "):
			l = "  •  " + t.substr(2)
		elif t.begins_with("#"):
			l = "[b]" + t.lstrip("#").strip_edges() + "[/b]"
		lines.append(l)
	text = "\n".join(lines)
	text = _bold.sub(text, "[b]$1[/b]", true)
	text = _code.sub(text, "[code]$1[/code]", true)
	text = _url.sub(text, "[url=$1]$1[/url]", true)
	for k in links.size():
		var label := String(links[k][0]).replace("[", "[lb]")
		text = text.replace("\u0001%d\u0001" % k, "[url=%s]%s[/url]" % [String(links[k][1]).replace("]", "%5D"), label])
	return text
