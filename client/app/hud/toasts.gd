class_name Toasts
extends VBoxContainer
## Short messages for 2.8 s: what an action did, or why the office refused it. They stand under the top bar, or over the
## panel that covers that place (HudRoom.place_toasts), and take no press: it goes to what is under them.

const SECONDS := 2.8
const MAX := 3


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	alignment = BoxContainer.ALIGNMENT_BEGIN
	add_theme_constant_override("separation", 6)


## kind: info, ok (mint), bad (red), coins (gold).
func show_toast(text: String, kind := "info") -> void:
	while get_child_count() >= MAX:
		_drop_oldest()
	var l := Ui.label(text, "Heading")
	l.add_theme_font_size_override("font_size", 14)
	var colours := {"info": Ui.BODY, "ok": Ui.MINT, "bad": Color("ff8aa3"), "coins": Ui.GOLD}
	l.add_theme_color_override("font_color", colours.get(kind, Ui.BODY))
	var p := Ui.panel("Pill", l)
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(p)
	_wrap(l, p)
	p.modulate.a = 0.0
	var tw := p.create_tween()
	tw.tween_property(p, "modulate:a", 1.0, 0.15)
	tw.tween_interval(SECONDS)
	tw.tween_property(p, "modulate:a", 0.0, 0.4)
	tw.tween_callback(p.queue_free)


## Takes all away but the newest (HudRoom.place_toasts: over a phone's panel there is room for one).
func keep_newest() -> void:
	while get_child_count() > 1:
		_drop_oldest()


func _drop_oldest() -> void:
	var old := get_child(0)
	remove_child(old)
	old.queue_free()


## A message wider than the screen (a phone's) goes on to a second line, inside the HUD's edges.
static func _wrap(l: Label, p: PanelContainer) -> void:
	var most := l.get_viewport_rect().size.x - Layout.insets.x - Layout.insets.z - 2.0 * (8.0 if Layout.phone else 16.0) \
		- p.get_theme_stylebox("panel").get_minimum_size().x
	if l.get_minimum_size().x > most:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = most
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
