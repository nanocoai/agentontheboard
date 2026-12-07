class_name PartyText
extends Control
## The arcade feel's big words, as the web's: the combo counter at the top right ("x3" over "COMBO!", tilted) while
## rewards keep coming less than 2.6 s apart, and "FEVER!" in the middle of the screen, pulsing, during a fever.
## Draws nothing and takes no input otherwise.

const YELLOW := Color("ffe03d")
const PINK := Color("ff3df0")
const CYAN := Color("3dd6ff")

var _combo: VBoxContainer
var _combo_n: Label
var _combo_tw: Tween
var _fever: Label
var _fever_tw: Tween
var _fever_pulse: Tween
var _fever_left := 0.0


func _ready() -> void:
	name = "PartyText"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_build_combo()
	_build_fever()
	set_process(false)
	resized.connect(_fit_fever)


func _build_combo() -> void:
	_combo = VBoxContainer.new()
	_combo.name = "Combo"
	_combo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_combo.add_theme_constant_override("separation", -6)
	_combo.alignment = BoxContainer.ALIGNMENT_CENTER
	_combo.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	_combo.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_combo.offset_top = 90
	_combo.offset_right = -24
	_combo_n = _word("x2", 52, YELLOW, 18)
	_combo.add_child(_combo_n)
	_combo.add_child(_word("COMBO!", 20, Color.WHITE, 18))
	_combo.modulate.a = 0.0
	_combo.visible = false
	_combo.rotation_degrees = -6.0
	add_child(_combo)


func _build_fever() -> void:
	_fever = _word("FEVER!", 110, Color.WHITE, 30)
	_fever.name = "Fever"
	_fever.add_theme_constant_override("outline_size", 26)
	_fever.add_theme_color_override("font_outline_color", Color(CYAN, 0.28))
	_fever.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_fever.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_fever.modulate.a = 0.0
	_fever.visible = false
	add_child(_fever)
	_fit_fever()


## A word in the heavy face with a soft coloured halo (the web's text-shadow glow).
func _word(text: String, size: int, colour: Color, halo: int) -> Label:
	var l := Label.new()
	l.text = text
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.add_theme_font_override("font", Ui.font(900, true))
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", colour)
	l.add_theme_color_override("font_shadow_color", Color(PINK, 0.55))
	l.add_theme_constant_override("shadow_offset_x", 0)
	l.add_theme_constant_override("shadow_offset_y", 0)
	l.add_theme_constant_override("shadow_outline_size", halo)
	return l


## "FEVER!" is 9 % of the window's width, 40 to 110 px, a little spaced, at 38 % of the height.
func _fit_fever() -> void:
	if _fever == null:
		return
	var px := int(clampf(size.x * 0.09, 40.0, 110.0))
	var fv := FontVariation.new()
	fv.base_font = Ui.font(900, true)
	fv.spacing_glyph = int(round(px * 0.08))
	_fever.add_theme_font_override("font", fv)
	_fever.add_theme_font_size_override("font_size", px)
	_fever.reset_size()
	var s := _fever.get_combined_minimum_size()
	_fever.size = s
	_fever.position = Vector2(size.x * 0.5, size.y * 0.38) - s * 0.5
	_fever.pivot_offset = s * 0.5


## The combo counter: shown from 2 on; it pops a little with each new reward.
func combo(n: int) -> void:
	if n <= 1:
		combo_off()
		return
	_combo_n.text = "x%d" % n
	_combo.reset_size()
	_combo.pivot_offset = _combo.get_combined_minimum_size() * 0.5
	if _combo_tw:
		_combo_tw.kill()
	var was := _combo.visible and _combo.modulate.a > 0.5
	_combo.visible = true
	_combo.scale = Vector2.ONE * (1.18 if was else 0.6)
	_combo_tw = create_tween().set_parallel(true).set_ignore_time_scale(true)
	_combo_tw.tween_property(_combo, "modulate:a", 1.0, 0.18)
	_combo_tw.tween_property(_combo, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func combo_off() -> void:
	if not _combo.visible:
		return
	if _combo_tw:
		_combo_tw.kill()
	_combo_tw = create_tween().set_parallel(true).set_ignore_time_scale(true)
	_combo_tw.tween_property(_combo, "modulate:a", 0.0, 0.18)
	_combo_tw.tween_property(_combo, "scale", Vector2.ONE * 0.6, 0.18)
	_combo_tw.chain().tween_callback(func() -> void: _combo.visible = false)


func combo_shown() -> bool:
	return _combo.visible and _combo.modulate.a > 0.0


## "FEVER!" for `seconds`: fades in over 0.25 s, pulses (a little bigger and tilted, 0.35 s each way), fades out.
func fever(seconds: float) -> void:
	_fever_left = maxf(_fever_left, seconds)
	set_process(true)
	if _fever.visible and _fever.modulate.a > 0.0 and _fever_pulse and _fever_pulse.is_valid():
		return
	_fit_fever()
	_fever.visible = true
	if _fever_tw:
		_fever_tw.kill()
	_fever_tw = create_tween().set_ignore_time_scale(true)
	_fever_tw.tween_property(_fever, "modulate:a", 1.0, 0.25)
	if _fever_pulse:
		_fever_pulse.kill()
	_fever.scale = Vector2.ONE
	_fever.rotation_degrees = 0.0
	_fever_pulse = create_tween().set_loops().set_ignore_time_scale(true)
	_fever_pulse.tween_property(_fever, "scale", Vector2.ONE * 1.08, 0.35).set_trans(Tween.TRANS_SINE)
	_fever_pulse.parallel().tween_property(_fever, "rotation_degrees", -3.0, 0.35).set_trans(Tween.TRANS_SINE)
	_fever_pulse.tween_property(_fever, "scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_SINE)
	_fever_pulse.parallel().tween_property(_fever, "rotation_degrees", 0.0, 0.35).set_trans(Tween.TRANS_SINE)


func fever_shown() -> bool:
	return _fever.visible and _fever.modulate.a > 0.0


func _process(delta: float) -> void:
	_fever_left -= delta
	if _fever_left > 0.0:
		return
	set_process(false)
	if _fever_tw:
		_fever_tw.kill()
	_fever_tw = create_tween().set_ignore_time_scale(true)
	_fever_tw.tween_property(_fever, "modulate:a", 0.0, 0.25)
	_fever_tw.tween_callback(func() -> void:
		_fever.visible = false
		if _fever_pulse:
			_fever_pulse.kill())
