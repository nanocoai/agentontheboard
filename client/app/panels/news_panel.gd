class_name NewsPanel
extends Sheet
## What's new in the office (feed whats_new): a club's MATCHES (a line for each that ended, the server's), NEW, FIXES,
## ROADMAP (NEXT before LATER), IDEAS (with their state: new, planned, building, shipped, not now) and NOTES, four a
## section until "Show everything (+N)". The menu counts what is new since this panel was last open (the web's: new
## things, fixes and other people's ideas; and matches; on a first visit, the last two days). Members can send an idea or
## a bug at its foot (IdeaBar, action request).

const SECTIONS := [["match", "Matches"], ["new", "New"], ["fix", "Fixes"], ["roadmap", "Roadmap"],
	["request", "Ideas from the office"], ["note", "Notes"]]
const STATES := {"open": "new", "planned": "planned", "building": "building", "done": "shipped", "declined": "not now"}
## The web's colours for an idea's state and for the roadmap's NEXT and LATER.
const STATE_COLOURS := {"open": Color("ffd166"), "planned": Color("b9acff"), "building": Color("3dd6ff"),
	"done": Color("5ff5d2"), "declined": Color("7d8aa6")}
const ROADMAP := Color("b9acff")
const COUNTED := ["match", "new", "fix", "request"]

var _all := false


func _init() -> void:
	place = Place.CENTER
	width = 640.0
	title = "✨  What's new"
	watch = PackedStringArray(["whats_new"])


## What's new opens: the idea box's old refusal goes (IdeaBar.opened).
func setup(_arg: String) -> void:
	IdeaBar.opened(hud)


## What is new since the last open on this device: matches, new things, fixes and other people's ideas (on a first
## visit, the last two days count).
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
		body.add_child(Sheet.none(WorldWords.of("Nothing here yet. The people who build this office post every change here.")))
	var more := 0
	for sec: Array in SECTIONS:
		var list := items.filter(func(it: Dictionary) -> bool: return String(it.get("kind", "")) == sec[0])
		if list.is_empty():
			continue
		if sec[0] == "roadmap":
			list = roadmap_order(list)
		body.add_child(Sheet.caption(WorldWords.of(sec[1])))
		for it: Dictionary in (list if _all else list.slice(0, 4)):
			body.add_child(_item(it))
		more += maxi(0, list.size() - 4)
	if more > 0 or _all:
		body.add_child(Ui.button("Show less" if _all else "Show everything (+%d)" % more, "Ghost", func() -> void:
			_all = not _all
			rebuild()))
	if OfficeActions.can("request") and hud != null:   # the idea box (its draft and its answer are the HUD's)
		var bar := IdeaBar.make(hud)
		footer.add_child(bar)
		bar.drawn.connect(func() -> void: _fit.call_deferred())   # after its first drawing: rebuild fits that one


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
	var t := Ui.label(WorldWords.sentence_line(String(it.get("title", ""))), "Heading", true)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(t)
	var kind := String(it.get("kind", ""))
	if kind == "request":
		var st := String(it.get("state", "open"))
		var chip := Ui.label(WorldWords.of(String(STATES.get(st, st)), [], "idea"), "Small")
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
		rt.meta_clicked.connect(func(meta: Variant) -> void: WebLink.open(String(meta)))
		v.add_child(rt)
	var by := String(it.get("by", ""))
	if bool(it.get("mine", false)):
		v.add_child(Ui.label("from you", "Small"))
	elif not by.is_empty():
		v.add_child(Ui.label(WorldWords.sentence("from " + WorldWords.name_in(Words.name_of(by))), "Small"))
	return Ui.panel("Row", v)

