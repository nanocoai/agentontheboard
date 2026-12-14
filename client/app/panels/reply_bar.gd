class_name ReplyBar
extends VBoxContainer
## Answers a wait from the office (action reply): 👍 Yes ("Yes, go ahead."), 👎 No ("Not now.") or ✉️ a message,
## then sending, sent or the office's refusal. A wait the viewer answered stays out of the lists for 15 minutes
## (its source closes it, then the feed drops it). Only on waits the server offers a reply for (wait.reply), and
## only for a viewer who may reply.

const TEXTS := {"yes": "👍 Yes, go ahead.", "no": "👎 Not now."}
const MAX_CHARS := 1000
const HIDE_S := 15 * 60

signal drawn   ## the bar drew its state: the panel takes its new height (the box to write in is taller than the buttons)

static var answered := {}     ## wait id -> unix time until which the wait stays hidden

var hud: Hud
var wait: Dictionary
var big := false
var thread_link := true      ## the small bar's "Open thread ↗" (off where the row has its own)
var _state := "idle"         ## idle, writing, sending, sent
var _draft := ""
var _error := ""
var _sent_text := ""


static func can_reply(w: Dictionary) -> bool:
	var r: Variant = w.get("reply")
	return typeof(r) == TYPE_DICTIONARY and not ((r as Dictionary).get("options", []) as Array).is_empty() \
		and OfficeActions.can("reply")


static func hidden(w: Dictionary) -> bool:
	return float(answered.get(String(w.get("id", "")), 0.0)) > Time.get_unix_time_from_system()


static func make(h: Hud, w: Dictionary, large := false) -> ReplyBar:
	var b := ReplyBar.new()
	b.hud = h
	b.wait = w
	b.big = large
	return b


func _ready() -> void:
	add_theme_constant_override("separation", 8)
	_draw_state()


func _draw_state() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	var options: Array = (wait.get("reply", {}) as Dictionary).get("options", [])
	var url := String((wait.get("reply", {}) as Dictionary).get("thread_url", ""))
	if not WebLink.ok(url):
		url = ""   # web addresses only (WebLink)
	match _state:
		"sent":
			var l := Ui.label("✅  Sent: " + _sent_text, "MintLabel", true)
			l.add_theme_font_size_override("font_size", 15 if big else 13)
			add_child(l)
		"sending":
			add_child(Ui.label("Sending…", "Muted"))
		"writing":
			var t := TextEdit.new()
			t.placeholder_text = "Write your answer (1 to %s characters)" % Ui.number(MAX_CHARS)
			t.text = _draft
			t.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
			t.custom_minimum_size.y = 110 if big else 70
			t.add_theme_font_size_override("font_size", 15 if big else 13)
			add_child(t)
			var row := Ui.hbox(8)
			var count := Ui.label("", "Small")
			count.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			row.add_child(count)
			var cancel := Ui.button("Cancel", "Ghost", func() -> void:
				_draft = t.text
				_state = "idle"
				_draw_state())
			row.add_child(cancel)
			var send := Ui.button("Send", "Mint", func() -> void: _send("message", t.text.strip_edges()))
			row.add_child(send)
			add_child(row)
			var update := func() -> void:
				var n := t.text.strip_edges().length()
				count.text = "%s / %s" % [Ui.number(n), Ui.number(MAX_CHARS)]
				send.disabled = n == 0 or n > MAX_CHARS
			t.text_changed.connect(update)
			update.call()
			t.grab_focus.call_deferred()
		_:
			var row := Ui.hbox(8 if not big else 10)
			for o: String in ["yes", "no", "message"]:
				if o not in options:
					continue
				var label: String = {"yes": "👍  Yes", "no": "👎  No", "message": "✉️  Message"}[o]
				var b := Ui.button(label, {"yes": "Ok", "no": "Bad", "message": ""}[o])
				b.pressed.connect(func() -> void:
					if o == "message":
						_state = "writing"
						_draw_state()
					else:
						_send(o, ""))
				if big:
					b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
					b.custom_minimum_size.y = 50
					b.add_theme_font_size_override("font_size", 17)
				row.add_child(b)
			if not url.is_empty() and not big and thread_link:
				row.add_child(_open_link(url))
			add_child(row)
	if not _error.is_empty():
		var e := Ui.label(_error, "RedLabel", true)
		add_child(e)
	if big and not url.is_empty() and _state != "writing":
		add_child(_open_link(url))
	drawn.emit()


func _open_link(url: String) -> Button:
	var b := Ui.button("Open thread ↗", "Link", func() -> void: WebLink.open(url))
	b.tooltip_text = url
	b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER if big else Control.SIZE_SHRINK_BEGIN
	return b


func _send(choice: String, text: String) -> void:
	if _state == "sending":
		return
	if choice == "message":
		_draft = text
		if text.is_empty() or text.length() > MAX_CHARS:
			return
	_state = "sending"
	_error = ""
	_draw_state()
	var fields := {"wait": String(wait.get("id", "")), "choice": choice}
	if choice == "message":
		fields["text"] = text
	var res: Dictionary = await OfficeActions.send("reply", fields)
	if not is_inside_tree():
		return
	if res.get("ok", false):
		_state = "sent"
		_sent_text = String(TEXTS.get(choice, text))
		answered[String(wait.get("id", ""))] = Time.get_unix_time_from_system() + HIDE_S
		if hud != null:
			Sfx.play("ok")
	else:
		_state = "writing" if choice == "message" else "idle"
		_error = String(res.get("message", "The answer did not go through."))
		if hud != null:
			Sfx.play("no")
	_draw_state()
