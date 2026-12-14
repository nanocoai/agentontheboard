class_name BarFace
extends VBoxContainer
## A phone's face for a button of the HUD's bar, as a phone's tab bar has them: an emoji over one small word, and a
## count in the corner. So a whole row of buttons fits an upright phone. The button keeps its name, its press and its
## colours, and its own text waits: it shows again when the face comes off (take_off).

const HEIGHT := 48.0
const EMOJI_PX := 19
const WORD_PX := 11
const OWN := &"own_text"   ## the button's meta: the text it has without the face

var _emoji := Ui.label("", "Heading")
var _word := Ui.label("", "Small")
var _count := Ui.label("", "Small")
var _badge := PanelContainer.new()


func _init() -> void:
	name = "Face"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	alignment = BoxContainer.ALIGNMENT_CENTER
	add_theme_constant_override("separation", -1)
	_emoji.add_theme_font_size_override("font_size", EMOJI_PX)
	_word.add_theme_font_override("font", Ui.font(700, true))
	_word.add_theme_font_size_override("font_size", WORD_PX)
	for l: Label in [_emoji, _word]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		add_child(l)
	_count.add_theme_font_override("font", Ui.font(850, true))
	_count.add_theme_font_size_override("font_size", 10)
	_count.add_theme_color_override("font_color", Ui.ON_AMBER)
	_badge.name = "Count"
	_badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_badge.add_theme_stylebox_override("panel", Ui.box(Ui.GOLD, 99, Color(0, 0, 0, 0), 0, Vector4(5, 0, 5, 1)))
	_badge.add_child(_count)


## Gives the button `b` this face: `emoji` over `word`, and `count` in the corner ("": none). It is `wide` points wide
## at least.
static func put(b: Button, emoji: String, word: String, count := "", wide := HEIGHT) -> void:
	var f := b.get_node_or_null("Face") as BarFace
	if f == null:
		f = BarFace.new()
		b.add_child(f)
		f.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		b.add_child(f._badge)
		f._badge.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
		f._badge.offset_top = 2.0
		f._badge.offset_right = -2.0
		f._badge.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	f.visible = true
	f._emoji.text = emoji
	f._word.text = word
	f._word.add_theme_color_override("font_color", b.get_theme_color("font_color"))
	f._count.text = count
	f._badge.visible = not count.is_empty()
	if not b.text.is_empty():
		b.set_meta(OWN, b.text)
		b.text = ""
	b.custom_minimum_size = Vector2(wide, HEIGHT)


## Takes the face off: the button shows its own text on one line again.
static func take_off(b: Button) -> void:
	var f := b.get_node_or_null("Face") as BarFace
	if f == null or not f.visible:
		return
	f.visible = false
	f._badge.visible = false
	b.custom_minimum_size = Vector2.ZERO
	if b.text.is_empty():
		b.text = String(b.get_meta(OWN, ""))
