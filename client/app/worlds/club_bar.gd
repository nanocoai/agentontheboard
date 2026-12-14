class_name ClubBar
extends RefCounted
## The lower bar of a club's HUD (WorldHud). It is there for real activity first: "🏃  Add activity" is its first button
## and its loud one; the camera's view, Board, Shop and Clap are quiet. Shop is loud too (in the coins' yellow) while the
## viewer can buy something (ShopPanel.can_buy). Where nobody adds activity from here (the class, a guest, a world that
## counts none), the board is the loud one.
## On a phone all of them fit beside each other: the quiet ones wear a tab bar's face (BarFace), and the loud one keeps
## its words on one line where they fit. An upright phone has the bar across its screen, and the loud button takes what
## the others leave. Held sideways the bar stands beside the news (the ticker), and leaves it a whole line (NEWS) where it
## can; the loud button waits there while the camera frames a match's court (HudRoom), which needs the room. Where every
## button fits in its own words (a tablet), they keep them.

const TOUCH := 44.0      ## the least a finger needs (points)
const WIDE := 60.0       ## the widest a quiet button gets with its face
const LOUD := 72.0       ## the least of the loud one with its face: its word fits
const ACROSS := 600.0    ## an upright screen up to this wide has the bar across it
const EDGE := 8.0        ## between the bar and the screen's edge, and the ticker
const NEWS := 420.0      ## the ticker with a whole line of news, as most of them are
## Each button's face on a phone: its emoji and its word.
const FACES := {"MainButton": ["🏃", "Add activity"], "ViewButton": ["🎥", "View"], "BoardButton": ["📋", "Board"],
	"ShopButton": ["🛍️", "Shop"], "ClapButton": ["👏", "Clap"]}

var hud: WorldHud
var main: Button


func _init(for_hud: WorldHud) -> void:
	hud = for_hud
	main = Ui.button("🏃  Add activity", "Mint", hud.add_activity)
	main.name = "MainButton"
	main.tooltip_text = "Add what you did today: it gives you coins, keeps your streak and makes your player better"
	hud._bottom_right.add_child(main)
	hud._bottom_right.move_child(main, 0)


## The buttons as the layout, the feed and the viewer's coins have them now; then the news has its place beside them.
func dress() -> void:
	_dress()
	_measure()
	hud.place_news()


## The bar and its buttons in the sizes they have in the end. The engine measures a part at once when its colours or its
## style change, so also in the middle of a change here (a button with its long text for a moment), and not again when
## the part then needs no more than it did before the change.
func _measure() -> void:
	var plate := hud._bottom_plate
	var corner := Vector2(plate.offset_right, plate.offset_bottom)
	plate.set_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	plate.offset_right = corner.x
	plate.offset_bottom = corner.y
	hud._bottom_right.queue_sort()


func _dress() -> void:
	var adds := hud.adds_activity()
	main.visible = adds and not (Layout.phone and Layout.landscape and HudRoom.framed(hud))
	var board := hud._board_btn
	var loud: Button = main if adds else (board if board.visible else null)
	hud._view_btn.theme_type_variation = ""
	hud._clap_btn.theme_type_variation = ""
	hud._shop_btn.theme_type_variation = "Amber" if ShopPanel.can_buy() else ""
	board.theme_type_variation = "Mint" if board == loud else ""
	if board == loud:   # its count is no yellow text on mint
		for k: String in ["font_color", "font_hover_color", "font_focus_color"]:
			board.remove_theme_color_override(k)
	var plate := hud._bottom_plate
	plate.custom_minimum_size.x = 0.0
	var quiet: Array[Button] = []
	for c in hud._bottom_right.get_children():
		var b := c as Button
		if b == null:
			continue
		BarFace.take_off(b)
		b.custom_minimum_size.x = 0.0
		b.size_flags_horizontal = Control.SIZE_FILL
		if b.visible and b != loud and FACES.has(String(b.name)):
			quiet.append(b)
	var most := _room(hud.news_side())
	var good := most if HudRoom.framed(hud) else _room(maxf(NEWS, hud.news_side()))
	if not Layout.phone or plate.get_combined_minimum_size().x <= good:
		return
	for b in quiet:
		_face(b, TOUCH)
	if loud != null and loud.visible and plate.get_combined_minimum_size().x > most:
		_face(loud, LOUD)
	if not quiet.is_empty():
		var left := good - plate.get_combined_minimum_size().x
		var wide := clampf(TOUCH + floorf(left / quiet.size()), TOUCH, WIDE)
		for b in quiet:
			b.custom_minimum_size.x = wide
	if loud != null and not Layout.landscape and hud.root.get_viewport_rect().size.x <= ACROSS:
		loud.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		plate.custom_minimum_size.x = most


func _face(b: Button, wide: float) -> void:
	var f: Array = FACES[String(b.name)]
	BarFace.put(b, f[0], f[1], hud.board.count_text() if b == hud._board_btn and hud.board != null else "", wide)


## How wide the bar may be on a phone: the screen's width less its edges; held sideways, what is left beside `news`
## points for the ticker.
func _room(news: float) -> float:
	var all := hud.root.get_viewport_rect().size.x - Layout.insets.x - Layout.insets.z - 2.0 * EDGE
	return all - (news + EDGE if Layout.landscape else 0.0)
