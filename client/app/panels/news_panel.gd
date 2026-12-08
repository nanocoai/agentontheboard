class_name NewsPanel
extends Sheet
## What's new in the office (feed whats_new): NEW, FIXES, ROADMAP (NEXT before LATER), IDEAS (with their state:
## new, planned, building, shipped, not now) and NOTES, four a section until "Show everything (+N)". The menu counts
## what is new since this panel was last open (the web's: new things, fixes and other people's ideas; on a first
## visit, the last two days). Members can send an idea or a bug (action request).

const SECTIONS := [["new", "New"], ["fix", "Fixes"], ["roadmap", "Roadmap"], ["request", "Ideas from the office"], ["note", "Notes"]]
const STATES := {"open": "new", "planned": "planned", "building": "building", "done": "shipped", "declined": "not now"}
## The web's colours for an idea's state and for the roadmap's NEXT and LATER.
const STATE_COLOURS := {"open": Color("ffd166"), "planned": Color("b9acff"), "building": Color("3dd6ff"),
	"done": Color("5ff5d2"), "declined": Color("7d8aa6")}
const ROADMAP := Color("b9acff")
const COUNTED := ["new", "fix", "request"]
const MAX_CHARS := 280

var _all := false
var _draft := ""
var _kind := 0
var _sending := false


func _init() -> void:
	place = Place.CENTER
	width = 640.0
	title = "✨  What's new"
	watch = PackedStringArray(["whats_new"])


## What is new since the last open on this device: new things, fixes and other people's ideas (on a first visit,
## the last two days count).
static func unseen() -> int:
	var seen := Feed.parse_time(String(AppSettings.get_value("hud", "news_seen", "")))
	if seen <= 0.0:
		seen = Feed.now() - 2 * 86400.0
	var n := 0
	for it: Dictionary in Feed.snapshot.get("whats_new", []):
		if String(it.get("kind", "")) in COUNTED and not bool(it.get("mine", false)) \
				and Feed.parse_time(String(it.get("at", ""))) > seen:
			n += 1
	return n


## The menu's count: "3", "9+".
static func count_text(n: int) -> String:
	return "9+" if n > 9 else str(n)


func _ready() -> void:
	super._ready()
	var newest := ""
	for it: Dictionary in Feed.snapshot.get("whats_new", []):
		if String(it.get("at", "")) > newest:
			newest = String(it.get("at", ""))
	if not newest.is_empty():
		AppSettings.set_value("hud", "news_seen", newest)
	if hud != null:
		hud.refresh()


func build() -> void:
	var items: Array = Feed.snapshot.get("whats_new", []).duplicate()
	items.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return String(a.get("at", "")) > String(b.get("at", "")))
	if items.is_empty():
		body.add_child(Sheet.none("Nothing here yet. The people who build this %s post every change here." % Words.place()))
	var more := 0
	for sec: Array in SECTIONS:
		var sec_label: String = ("Ideas from the %s" % Words.place()) if sec[0] == "request" else String(sec[1])
		var list := items.filter(func(it: Dictionary) -> bool: return String(it.get("kind", "")) == sec[0])
		if list.is_empty():
			continue
		if sec[0] == "roadmap":
			list = roadmap_order(list)
		body.add_child(Sheet.caption(sec_label))
		for it: Dictionary in (list if _all else list.slice(0, 4)):
			body.add_child(_item(it))
		more += maxi(0, list.size() - 4)
	if more > 0 or _all:
		body.add_child(Ui.button("Show less" if _all else "Show everything (+%d)" % more, "Ghost", func() -> void:
			_all = not _all
			rebuild()))
	if OfficeActions.can("request"):
		_request_box()


## The roadmap: next first, then what has no horizon, then later; newest first within each.
static func roadmap_order(list: Array) -> Array:
	var rank := func(it: Dictionary) -> int: return int({"next": 0, "later": 2}.get(String(it.get("horizon", "")), 1))
	var out := list.duplicate()
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		var ra: int = rank.call(a)
		var rb: int = rank.call(b)
		return ra < rb if ra != rb else String(a.get("at", "")) > String(b.get("at", "")))
	return out


func _item(it: Dictionary) -> Control:
	var v := Ui.vbox(3)
	var top := Ui.hbox(8)
	var t := Ui.label(String(it.get("title", "")), "Heading", true)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(t)
	var kind := String(it.get("kind", ""))
	if kind == "request":
		var st := String(it.get("state", "open"))
		var chip := Ui.label(String(STATES.get(st, st)), "Small")
		chip.name = "State"
		chip.add_theme_color_override("font_color", STATE_COLOURS.get(st, Ui.MUTED))
		top.add_child(Ui.panel("Pill", chip))
	if kind == "roadmap":   # a plan: when it comes, not when it was written (the web's)
		var h := String(it.get("horizon", ""))
		if h in ["next", "later"]:
			var tag := Ui.label(h.to_upper(), "Small")
			tag.name = "Horizon"
			tag.add_theme_color_override("font_color", ROADMAP)
			top.add_child(Ui.panel("Pill", tag))
	else:
		top.add_child(Ui.label(Words.since(String(it.get("at", ""))), "Small"))
	v.add_child(top)
	var b := String(it.get("body", "")).strip_edges()
	if not b.is_empty() and b != String(it.get("title", "")):
		var rt := RichTextLabel.new()
		rt.bbcode_enabled = true
		rt.fit_content = true
		rt.scroll_active = false
		rt.text = Markdown.to_bbcode(b.left(1200))
		rt.add_theme_font_size_override("normal_font_size", 13)
		rt.add_theme_color_override("default_color", Ui.MUTED)
		rt.meta_clicked.connect(func(meta: Variant) -> void:
			var u := String(meta)
			if u.begins_with("https://") or u.begins_with("http://"):
				OS.shell_open(u))
		v.add_child(rt)
	var by := String(it.get("by", ""))
	if bool(it.get("mine", false)):
		v.add_child(Ui.label("from you", "Small"))
	elif not by.is_empty():
		v.add_child(Ui.label("from " + Words.name_of(by), "Small"))
	return Ui.panel("Row", v)


func _request_box() -> void:
	footer.add_child(Ui.label("💡  An idea or a bug? Tell the people who build this office.", "Muted"))
	var row := Ui.hbox(8)
	var kind := OptionButton.new()
	kind.focus_mode = Control.FOCUS_NONE
	for k: String in ["Idea", "Bug", "Other"]:
		kind.add_item(k)
	kind.select(_kind)
	kind.item_selected.connect(func(i: int) -> void: _kind = i)
	row.add_child(kind)
	var e := LineEdit.new()
	e.placeholder_text = "Write it in a line (up to %d characters)" % MAX_CHARS
	e.max_length = MAX_CHARS
	e.text = _draft
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	e.text_changed.connect(func(t: String) -> void: _draft = t)
	row.add_child(e)
	var send := Ui.button("Send", "Mint")
	var go := func() -> void:
		var text := e.text.strip_edges()
		if text.is_empty() or _sending:
			return
		_sending = true
		send.disabled = true
		var res: Dictionary = await OfficeActions.send("request", {"text": text, "kind": ["feature", "bug", "other"][_kind]})
		_sending = false
		if not is_inside_tree():
			return
		send.disabled = false
		if res.get("ok", false):
			_draft = ""
			e.text = ""
		hud.answer(res, "Sent 💡 The people who build this office will see it here.")
	send.pressed.connect(go)
	e.text_submitted.connect(func(_t: String) -> void: go.call())
	row.add_child(send)
	footer.add_child(row)
