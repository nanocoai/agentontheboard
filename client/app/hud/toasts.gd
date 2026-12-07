class_name Toasts
extends VBoxContainer
## Short messages under the top bar for 2.8 s: what an action did, or why the office refused it.

const SECONDS := 2.8
const MAX := 3


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	alignment = BoxContainer.ALIGNMENT_BEGIN
	add_theme_constant_override("separation", 6)


## kind: info, ok (mint), bad (red), coins (gold).
func show_toast(text: String, kind := "info") -> void:
	while get_child_count() >= MAX:
		var old := get_child(0)
		remove_child(old)
		old.queue_free()
	var l := Ui.label(text, "Heading")
	l.add_theme_font_size_override("font_size", 14)
	var colours := {"info": Ui.BODY, "ok": Ui.MINT, "bad": Color("ff8aa3"), "coins": Ui.GOLD}
	l.add_theme_color_override("font_color", colours.get(kind, Ui.BODY))
	var p := Ui.panel("Pill", l)
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(p)
	p.modulate.a = 0.0
	var tw := p.create_tween()
	tw.tween_property(p, "modulate:a", 1.0, 0.15)
	tw.tween_interval(SECONDS)
	tw.tween_property(p, "modulate:a", 0.0, 0.4)
	tw.tween_callback(p.queue_free)
