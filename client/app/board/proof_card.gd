class_name ProofCard
extends PanelContainer
## A proof at the top of its thread (spec/docs/board.md, Proof), in the place of the thread's first post: the photo (a
## press shows it large), whose activity it is, how long, what and when, where it stands in plain words, what the check
## read, and the person's own words (`words`, drawn by the panel like every post's). Who may approve it reads what to
## look for and what Approve does; who may not see the photo reads why. The buttons are the panel's (BoardPanel).
##
## The proof comes from the board's answer: each field is read with BoardState's text_of and number_of, so one that is
## not as the spec says is left out.

signal look                        ## the photo was pressed: show it large
signal again                       ## load the photo again
signal open_earlier(thread: String)   ## the earlier proof with the same photo

const PHOTO := Vector2(300, 300)       ## the photo's frame on a computer
const TURNED := Vector2(230, 190)      ## on a phone held sideways
const PHONE_H := 280.0                 ## on a phone: as wide as the screen, this tall
const ONLY_FOR := "The photo shows to its author, admins, and teammates while it waits for approval."

var words: VBoxContainer
var _parts: BoxContainer
var _sig := ""


func _init() -> void:
	name = "Proof"
	theme_type_variation = "Card"
	mouse_filter = Control.MOUSE_FILTER_PASS
	var v := Ui.vbox(10)
	_parts = BoxContainer.new()
	_parts.add_theme_constant_override("separation", 14)
	v.add_child(_parts)
	words = Ui.vbox(4)
	words.name = "Text"
	words.visible = false
	v.add_child(words)
	add_child(v)


## Draws the proof as the thread and its photo are now (nothing when it shows that already). may: the viewer may approve
## it; byline: makes the line with who posted it and when.
func sync(thread: Dictionary, may: bool, photo: ProofPhoto, byline: Callable) -> void:
	var p := BoardState.proof_of(thread)
	var sig := JSON.stringify([p, may, photo.state, Layout.phone, Layout.landscape])
	if sig == _sig:
		return
	_sig = sig
	for c in _parts.get_children():
		_parts.remove_child(c)
		c.queue_free()
	_parts.vertical = Layout.phone and not Layout.landscape
	if not BoardState.text_of(p.get("image")).is_empty():
		_parts.add_child(_frame(photo))
	var facts := Ui.vbox(6)
	facts.name = "Facts"
	facts.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_parts.add_child(facts)
	facts.add_child(byline.call())
	_facts(facts, p, may, photo)


## What to look for, for who may approve the proof, and what Approve does: in a world where a minute of this source
## counts for less, also how much.
static func guide(p: Dictionary, photo: ProofPhoto) -> String:
	var pct := ActivityApi.percent(BoardState.text_of(p.get("source")))
	var date := BoardState.text_of(p.get("date"))
	var what := "%s on %s" % [ProofWaits.what(p), ActivityApi.day_name(date)]
	if not BoardState.text_of(p.get("image")).is_empty() and photo.state in ["loading", "ready", "failed", ""]:
		return "Does the photo show %s? Then approve it: the minutes count%s." % [what, "" if pct == 100 else " at %d %%, as a photo's do" % pct]
	return "There is no photo to look at. Approve it only if you know that it is right: the minutes then count%s." % ("" if pct == 100 else " at %d %%" % pct)


## "The photo check read 44 min on Sun 13 Dec (sure: 62 %).", as the board's web page says it; "" without a check.
static func check_words(p: Dictionary) -> String:
	if typeof(p.get("check")) != TYPE_DICTIONARY:
		return ""
	var c: Dictionary = p["check"]
	var reader := ActivityApi._agent_of(p.get("checked_by"))
	var minutes := BoardState.number_of(c.get("minutes"), -1)
	var day := BoardState.text_of(c.get("date"))
	var sure: Variant = c.get("confidence")
	return WorldWords.sentence("%s %s%s%s." % ["The photo check read" if reader.is_empty() else "Checked by %s: it read" % WorldWords.name_in(reader),
		"no minutes" if minutes < 0 else "%d min" % minutes, "" if day.is_empty() else " on " + ActivityApi.day_name(day),
		" (sure: %d %%)" % roundi(clampf(float(sure), 0.0, 1.0) * 100.0) if typeof(sure) == TYPE_FLOAT or typeof(sure) == TYPE_INT else ""])


func _facts(v: VBoxContainer, p: Dictionary, may: bool, photo: ProofPhoto) -> void:
	var state := BoardState.text_of(p.get("state"), "checking")
	var said := ActivityApi.proof_state(p, false)
	var peer := BoardState.text_of(p.get("source")) == "peer"
	if state != "deleted":   # a deleted one keeps nothing of the activity
		_line(v, "What", ProofWaits.what(p), 22, Color.WHITE, 800)
		var kind := BoardState.text_of(p.get("kind"))
		_line(v, "Day", "%s  %s%s" % [ActivityKinds.ICONS.get(kind, ActivityKinds.ICONS["other"]),
			ActivityApi.day_name(BoardState.text_of(p.get("date"))), "  ·  without a photo" if peer and state != "held" else ""], 14)
	var icon: String = {"approved": "✅", "rejected": "🚫", "deleted": "🗑️"}.get(state, "⏳")
	_line(v, "State", icon + "  " + ("Waits for your approval" if may and state == "held" else String(said["title"])), 16, said["colour"], 800)
	if may:
		var g := Ui.label(guide(p, photo), "", true)
		g.name = "Guide"
		g.add_theme_color_override("font_color", Ui.TEXT)
		v.add_child(Ui.panel("RowHot", g))
	var check := check_words(p)
	var by_check := state == "approved" and typeof(p.get("approved_by")) != TYPE_DICTIONARY and not check.is_empty()   # the next line says so
	_line(v, "Why", ActivityApi.why_percent(BoardState.text_of(p.get("source"))) if by_check else String(said["said"]), 13,
		Ui.BODY if state in ["approved", "rejected"] else Ui.MUTED)
	_line(v, "Check", check, 13, Ui.MUTED)
	_line(v, "Reasons", String(said["why"]), 13, Ui.MUTED)
	if BoardState.text_of(p.get("image")).is_empty() and BoardState.text_of(p.get("source")) == "photo" and state != "deleted":
		_line(v, "NoPhoto", ONLY_FOR, 13, Ui.MUTED)
	var reused: Variant = p.get("reused")
	var earlier := BoardState.text_of((reused as Dictionary).get("thread")) if typeof(reused) == TYPE_DICTIONARY else ""
	if not earlier.is_empty():
		var b := Ui.button(WorldWords.of("Look at the earlier proof ›"), "Link", func() -> void: open_earlier.emit(earlier))
		b.name = "Earlier"
		b.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		v.add_child(b)


## A line of text in `v`, unless it says nothing.
func _line(v: VBoxContainer, called: String, text: String, px: int, colour := Ui.BODY, weight := 500) -> void:
	if text.is_empty():
		return
	var l := Ui.label(text, "", true)
	l.name = called
	l.add_theme_font_override("font", Ui.font(weight, weight > 700))
	l.add_theme_font_size_override("font_size", px + (1 if Layout.phone and px < 16 else 0))
	l.add_theme_color_override("font_color", colour)
	v.add_child(l)


## The photo in its frame, whole; a press shows it large. Until it is here, or when it cannot be, the frame says so.
func _frame(photo: ProofPhoto) -> Control:
	var box := Ui.panel("Tile")
	box.name = "PhotoFrame"
	box.add_theme_stylebox_override("panel", Ui.box(Ui.FIELD, 12, Color(1, 1, 1, 0.1), 1, Vector4(5, 5, 5, 5)))
	box.custom_minimum_size = Vector2(0, PHONE_H) if _parts.vertical else (TURNED if Layout.phone else PHOTO)
	box.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	if photo.state == "ready":
		var tr := TextureRect.new()
		tr.name = "Photo"
		tr.texture = photo.texture
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		tr.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
		tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_child(tr)
		var hint := Ui.panel("Pill", Ui.label("🔍  Look closer", "Small"))
		hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
		hint.size_flags_horizontal = Control.SIZE_SHRINK_END
		hint.size_flags_vertical = Control.SIZE_SHRINK_END
		(hint.get_child(0) as Label).add_theme_color_override("font_color", Color.WHITE)
		box.add_child(hint)
		box.tooltip_text = "Show the photo large"
		Sheet.on_tap(box, func() -> void: look.emit())
		return box
	var v := Ui.vbox(8)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var l := Ui.label("📷  Loading the photo…" if photo.words.is_empty() else photo.words, "Muted", true)
	l.name = "PhotoSays"
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(l)
	if photo.state == "failed":
		var b := Ui.button("Try again", "Ghost", func() -> void: again.emit())
		b.name = "PhotoAgain"
		b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		v.add_child(b)
	box.add_child(v)
	return box
