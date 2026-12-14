class_name WaitSheet
extends Sheet
## One opened wait: "<Asker> asks: <title>", who waits on whom, where and for how long, the whole ask (safe
## markdown: bold, code, lists and links; nothing else from the source is run or shown), what the asker added later
## ("Later · 3 h ago"), its references (linked where the feed says they go), what the wait costs, and the big
## Yes / No / Message bar when the viewer may answer it.

var wait_id := ""


func _init() -> void:
	place = Place.CENTER
	width = 680.0
	watch = PackedStringArray(["waits"])


func setup(arg: String) -> void:
	wait_id = arg


func build() -> void:
	var w := _find()
	if w.is_empty():
		set_titles("This ask is closed", "It was answered or closed at its source.")
		body.add_child(Ui.button("Back to the waits", "Ghost", func() -> void: hud.open_panel("waits")))
		return
	var from := String(w.get("from", ""))
	var to := PackedStringArray()
	for t in w.get("to", []):
		to.append(WorldWords.name_in(Words.name_of(String(t))))   # in sentences only
	var sub: Dictionary = w.get("subject", {}) if typeof(w.get("subject")) == TYPE_DICTIONARY else {}
	var where := String(sub.get("ref", "")) if not w.get("redacted", false) else ""
	set_titles(WorldWords.sentence("%s asks: %s" % [WorldWords.name_in(Words.name_of(from)), Words.wait_title(w)]),
		WorldWords.sentence("%s → %s%s · waiting %s" % [WorldWords.name_in(Words.name_of(from)), ", ".join(to), (" · " + WorldWords.word_in(where)) if not where.is_empty() else "",
			Words.since(String(w.get("since", "")))]))
	if w.get("redacted", false):
		body.add_child(Sheet.none("This ask is private: only the people in it can read it at its source."))
	else:
		var text := String(w.get("full_text", w.get("text", ""))).strip_edges()
		if text.is_empty():
			text = String(sub.get("title", ""))
		if not text.is_empty() and WorldWords.sentence_line(text) != Words.wait_title(w):   # the title says it all already
			body.add_child(Ui.panel("Card", _markdown(text, 16)))
		for f in (w.get("follow_ups", []) if typeof(w.get("follow_ups")) == TYPE_ARRAY else []):
			if not (f is Dictionary) or String(f.get("text", "")).strip_edges().is_empty():
				continue
			var later := Ui.vbox(4)
			later.name = "FollowUp"
			var when := Ui.label("Later · " + Words.since_text(String(f.get("at", ""))), "Muted")
			when.add_theme_font_size_override("font_size", 12)
			later.add_child(when)
			later.add_child(_markdown(String(f.get("text", "")).strip_edges(), 15))
			body.add_child(Ui.panel("Card", later))
		var chips := HFlowContainer.new()
		chips.add_theme_constant_override("h_separation", 6)
		chips.add_theme_constant_override("v_separation", 6)
		var url := String(sub.get("url", ""))
		if not where.is_empty():
			chips.add_child(_chip(where, url))
		var links := {}
		for l in (w.get("links", []) if typeof(w.get("links")) == TYPE_ARRAY else []):
			if l is Dictionary and WebLink.ok(String(l.get("url", ""))):
				links[String(l.get("ref", ""))] = String(l["url"])
		for r in w.get("refs", []):
			var s := String(r)
			chips.add_child(_chip(s, String(links.get(s, s if s.begins_with("https://") else ""))))
		if chips.get_child_count() > 0:
			body.add_child(chips)
	var pen: Dictionary = w.get("penalty", {}) if typeof(w.get("penalty")) == TYPE_DICTIONARY else {}
	if not pen.is_empty():
		var grace_h := float(pen.get("grace_seconds", 0.0)) / 3600.0
		var per_h := float(((Feed.office().get("rules", {}) as Dictionary).get("waits", {}) as Dictionary).get("per_hour", 0.0))
		var line := "After %s of grace, this wait costs %s %s" % [_hours(grace_h), ", ".join(to),
			("%s XP an hour" % str(snappedf(per_h, 0.1)).trim_suffix(".0")) if per_h > 0.0 else "XP every hour"]
		if int(pen.get("cap", 0)) > 0:
			line += ", at most %d XP" % int(pen.get("cap", 0))
		line += ". So far: %s." % ("nothing" if int(pen.get("now", 0)) == 0 else "−%d XP" % int(pen.get("now", 0)))
		body.add_child(Ui.label(WorldWords.sentence(line), "Muted", true))
	if ReplyBar.can_reply(w) and _is_on_viewer(w):
		var bar := ReplyBar.make(hud, w, true)
		footer.add_child(bar)
		bar.drawn.connect(func() -> void: _fit.call_deferred())   # after its first drawing: rebuild fits that one
	else:
		var u := Words.wait_url(w)
		if not u.is_empty():
			footer.add_child(Ui.button("Open the thread ↗", "Ghost", func() -> void: WebLink.open(u)))
		elif _is_on_viewer(w):
			footer.add_child(Ui.label(WorldWords.of("Answer it where it was asked: the office sees it close there."), "Muted", true))


## Safe markdown (bold, code, lists, links), its links opened only when they are web addresses.
func _markdown(text: String, size: int) -> RichTextLabel:
	var rt := RichTextLabel.new()
	rt.bbcode_enabled = true
	rt.fit_content = true
	rt.scroll_active = false
	rt.selection_enabled = true
	rt.text = Markdown.to_bbcode(text)
	rt.add_theme_font_size_override("normal_font_size", size)
	rt.add_theme_font_size_override("bold_font_size", size)
	rt.add_theme_color_override("default_color", Color("e8eefb"))
	rt.meta_clicked.connect(func(meta: Variant) -> void: WebLink.open(String(meta)))
	return rt


func _find() -> Dictionary:
	for w: Dictionary in Feed.waits():
		if String(w.get("id", "")) == wait_id:
			return w
	return {}


func _is_on_viewer(w: Dictionary) -> bool:
	var me := OfficeActions.me()
	for t in w.get("to", []):
		if Feed.shown_for(String(t)) == me:
			return true
	return false


## A chip that opens `url` when it is a web address (WebLink; the subject's page comes from the office as it is).
func _chip(text: String, url: String) -> Button:
	var link := WebLink.ok(url)
	var b := Ui.button(text + (" ↗" if link else ""), "Chip")
	b.add_theme_font_size_override("font_size", 13)
	if link:
		b.tooltip_text = url
		b.pressed.connect(func() -> void: WebLink.open(url))
	return b


static func _hours(h: float) -> String:
	if h >= 1.0:
		return "%s hour%s" % [str(snappedf(h, 0.1)).trim_suffix(".0"), "" if is_equal_approx(h, 1.0) else "s"]
	return "%d minutes" % int(h * 60.0)
