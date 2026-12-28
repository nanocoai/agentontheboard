class_name PadelPhone
extends RefCounted
## The padel game's 2D layer on a phone (the phone layout: Layout.phone), drawn with PadelHud: the screens (the menu,
## the pickers, the live room, the intro, the result, the question before leaving), the button that leaves, and on a
## phone held sideways the score bar, the ticker and the badge. The game's canvas (960 x 640) fit to a phone is a half to
## a third of its size: words of 5 to 8 points, buttons of 14 to 22, and Esc, the only way out of a match, has no key.
## Here a unit is a screen point (grown on a larger phone and a tablet: _scale), every word has PadelHud.UP_TEXT points at
## least, a button takes a touch over TOUCH x TOUCH points (its pill is PILL high) with APART between two of them, and all
## of it stays inside the safe area (Layout.insets). No text names a key.

const TOUCH := 44.0
const PILL := 36.0
const APART := 8.0
const EDGE := 8.0         ## from the safe area's sides
const LEAVE_W := 76.0
const BAR := 44.0         ## the height of the score bar of a phone held sideways: the button that leaves is in it
const TICKER := 26.0      ## and of its ticker, over the home bar
const RESULT_AT := 2.3   ## the result card starts to come up from the lower edge this long after the last point (s)
const RESULT_IN := 0.5   ## and stands this much later
const LEAST := PadelHud.UP_TEXT
const INK := PadelHud.INK
const CREAM := PadelHud.CREAM
const ACC := PadelHud.ACC
const BROWN := Color("7a634d")
const SAND := Color("e8d6bd")
const PAPER := Color("fff4d6")
const COINS := Color("a06d0c")
const LINE := Color("e4d1b4")
const QUIET := Color("a8957e")   ## the words of a button that waits (a Rematch asked)
const MARKS := "(marks)"   ## among the start's notes: the key to the marks on the court (PadelHud.mark_key)

var hud: PadelHud
var game: PadelGame
var w := 0.0              ## the safe area, in points (_points)
var h := 0.0
var page_size := 1        ## how many people a page of the picker shows (PadelGame.turn_page)
var _canvas := [Vector2.ZERO, 1.0]   ## the hud's own origin and scale while this draws (_points)
var _first := 0           ## the first button drawn since _points


func _init(for_hud: PadelHud) -> void:
	hud = for_hud


## A screen of this layer covers the whole phone now (every one but a match that is on and its result).
func covers() -> bool:
	return Layout.phone and (hud.game.screen != "match" or hud.game.sim.state == "intro")


## The result's card is up.
func result_up() -> bool:
	return hud.game.screen == "match" and hud.game.sim.state == "end" and hud.game.sim.state_t >= RESULT_AT


## All but the bar, the ticker and the badge of an upright phone (PadelHud._draw_up).
func draw(sim: PadelSim) -> void:
	game = hud.game
	if not covers() and not hud.upright():
		_sideways(sim)
	_points(_scale(), "screen")
	match game.screen:
		"menu":
			_menu()
		"pick_me", "pick_vs":
			_picker(game.screen == "pick_me")
		"lobby":
			_lobby()
		"match":
			if sim.state == "intro":
				_intro(sim)
			elif result_up():
				_result(sim)
	_canvas_again()
	if game.screen == "match" and not result_up():
		_leave()


## The button that leaves a match, also while it starts and after its last point: what Esc does on a computer
## (PadelGame.go_back). Under the court at the left on an upright phone, in the score bar at the right on one held
## sideways: away from a finger that plays.
func _leave() -> void:
	var at := leave_place()
	_points(at.size.y / TOUCH, "screen")
	_button("back", Rect2((at.position - hud._o) / hud._s + Vector2(0, (TOUCH - PILL) * 0.5), Vector2(LEAVE_W, PILL)), "Leave")
	_canvas_again()


## Where it takes a touch (the hud's units).
func leave_place() -> Rect2:
	var end := hud.size - Vector2(Layout.insets.z, Layout.insets.w)   # the safe area's
	if hud.upright():
		var k := _scale()
		return Rect2(Layout.insets.x + EDGE * k, end.y - (TOUCH + 4.0) * k, LEAVE_W * k, TOUCH * k)
	var b := _bar_scale()
	return Rect2(end.x - (EDGE + LEAVE_W) * b, Layout.insets.y + (_bar_height(b) - BAR) * b, LEAVE_W * b, TOUCH * b)


# --- drawing in points ---------------------------------------------------------------------------------------------

## Units a point of the screens: one, more where the screen has room for it (a tablet).
func _scale() -> float:
	var size := hud.size - Vector2(Layout.insets.x + Layout.insets.z, Layout.insets.y + Layout.insets.w)
	var base := Vector2(640, 320) if size.x > size.y else Vector2(360, 640)
	return clampf(minf(size.x / base.x, size.y / base.y), 1.0, 2.0)


## Draws from here on in points, `k` units each, from the safe area's top left.
func _points(k: float, where: String) -> void:
	_canvas = [hud._o, hud._s]
	_first = hud._buttons.size()
	hud._o = Vector2(Layout.insets.x, Layout.insets.y)
	hud._s = k
	hud._where = where
	w = (hud.size.x - Layout.insets.x - Layout.insets.z) / k
	h = (hud.size.y - Layout.insets.y - Layout.insets.w) / k
	_back()


## The hud's canvas again: the buttons drawn since _points are kept in its units (PadelHud.button_at).
func _canvas_again() -> void:
	var o: Vector2 = _canvas[0]
	var s: float = _canvas[1]
	for i in range(_first, hud._buttons.size()):
		for k: String in ["r", "pill"]:
			var r: Rect2 = hud._buttons[i][k]
			hud._buttons[i][k] = Rect2((hud._o + r.position * hud._s - o) / s, r.size * hud._s / s)
	hud._o = o
	hud._s = s
	hud._where = ""
	hud.draw_set_transform(o, 0.0, Vector2(s, s))


## The points' own transform again, after something turned or grown.
func _back() -> void:
	_at(Vector2.ZERO, 1.0)


func _at(p: Vector2, k: float) -> void:
	hud._xf = Transform2D(0.0, Vector2(hud._s, hud._s) * k, 0.0, hud._o + p * hud._s)
	hud.draw_set_transform(hud._xf.origin, 0.0, Vector2(hud._s, hud._s) * k)


## One line: smaller letters where it is wider than `room`, LEAST at least, and then cut.
func _t(text: String, x: float, y: float, px: float, weight: int, col: Color, align := 0, room := 0.0) -> float:
	return hud._txt(text, x, y, px, weight, col, align, 0.0, INK, room, LEAST)


## A text on up to `most` rows from y down; the y under it.
func _para(text: String, x: float, y: float, room: float, px: float, weight: int, col: Color, most := 2, align := 0) -> float:
	for row in hud._rows(text, px, weight, room, most):
		y += px * 0.7
		_t(WorldWords.sentence(row), x, y, px, weight, col, align)
		y += px * 0.7
	return y


func _para_h(text: String, room: float, px: float, weight: int, most := 2) -> float:
	return hud._rows(text, px, weight, room, most).size() * px * 1.4


func _title(text: String, x: float, y: float, px: float, room: float) -> void:
	hud._txt(text, x, y, px, 900, PAPER, 0, 5.0, ACC, room, 14.0)


## The first of these texts that fits; the last one, cut, where none does.
func _fit(texts: Array, px: float, weight: int, room: float) -> String:
	for t: String in texts:
		if hud._tw(t, px, weight) <= room:
			return t
	return texts.back()


## A button: its pill (`r`), and around it the place that takes a touch.
func _button(id: String, r: Rect2, title: String, sub := "", bg := CREAM, col := INK, sub_col := BROWN, border := LINE) -> void:
	hud._rr(r, minf(18.0, r.size.y * 0.5), bg, border, 2.0)
	var c := r.get_center()
	_t(title, c.x, c.y if sub.is_empty() else c.y - 9.0, 16.0 if r.size.y >= TOUCH else 15.0, 900, col, 0, r.size.x - 14.0)
	if not sub.is_empty():
		_t(sub, c.x, c.y + 11.0, 12.5, 600, sub_col, 0, r.size.x - 14.0)
	var more := (Vector2(TOUCH, TOUCH) - r.size).max(Vector2.ZERO) * 0.5
	hud._buttons.append({"id": id, "r": r.grow_individual(more.x, more.y, more.x, more.y), "pill": r})


func _shade() -> void:
	hud.draw_rect(Rect2(hud._left(), hud._top(), hud._right() - hud._left(), hud._bottom() - hud._top()), Color(hud.shade, 0.94))


## The office's text for a key, without it ("O · challenge someone else", "← Office (Esc)").
static func keyless(text: String) -> String:
	var t := text.trim_suffix(" (Esc)")
	var dot := t.find(" · ")
	if dot == 1:
		t = t.substr(4)
	return t.left(1).to_upper() + t.substr(1)


## The way back over a screen, at the top left, and the screen's title beside it, or under it where it would get small
## there. The y under both.
func _head(back: String, title: String) -> float:
	var bw := clampf(hud._tw(back, 15, 900) + 28.0, LEAVE_W, w * 0.4)
	_button("back", Rect2(EDGE, EDGE, bw, PILL), back)
	var from := EDGE + bw + 14.0
	if hud._tw(title, 19, 900) > w - EDGE - from:
		_title(title, w * 0.5, EDGE + TOUCH + 12.0, 24, w - 24.0)
		return EDGE + TOUCH + 28.0
	var tw := minf(hud._tw(title, 24, 900), w - EDGE - from)
	var x := maxf(w * 0.5, from + tw * 0.5)   # over the middle, unless the way back stands there
	_title(title, minf(x, w - EDGE - tw * 0.5), EDGE + PILL * 0.5, 24, tw)
	return EDGE + TOUCH


# --- people ----------------------------------------------------------------------------------------------------------

## Who owns a player and their level, as much as fits: a name cut short says less than one left out. A club's score bar
## (`bar`) names no owner, as a window's (WorldWords).
func standing(a: Dictionary, px: float, weight: int, room: float, bar := false) -> String:
	var lv: Dictionary = a.get("level", {})
	var n := int(lv.get("n", 1))
	var level := WorldWords.name_in(Hebrew.say(String(lv.get("name", ""))))
	if hud._owner(a).is_empty() or (bar and not hud.game.words.is_empty()):
		return WorldWords.sentence(_fit([Hebrew.say("Lv %d %s") % [n, level], Hebrew.say("Lv %d") % n], px, weight, room))
	var owner := WorldWords.name_in(hud._owner(a))
	return WorldWords.sentence(_fit([Hebrew.say("%s · Lv %d %s") % [owner, n, level], Hebrew.say("%s · Lv %d") % [owner, n], owner], px, weight, room))


## Coins and their number, ending at x (align 1) or starting there (-1).
func _coins(n: int, x: float, y: float, px: float, col: Color, align := -1) -> float:
	var t := Ui.number(n)
	var tw := hud._tw(t, px, 800)
	var from := x if align < 0 else x - tw - px * 1.2
	hud._coin(Vector2(from + px * 0.45, y), px * 0.45)
	_t(t, from + px * 1.2, y, px, 800, col, -1)
	return tw + px * 1.2


## A player's racket on two rows: its name, and its tier (or that it is lent).
func _racket(x: float, y: float, room: float, g: Dictionary) -> void:
	hud._racket_icon(Vector2(x + 10.0, y + 17.0), 0.95, g.get("face", Color("8a6a4a")), g.get("rim", Color("e8d6bd")))
	var tx := x + 26.0
	_t(String(g.get("name", "Club racket")), tx, y + 8.0, 13, 800, INK, -1, room - 26.0)
	var loan := bool(g.get("loan", false))
	var tier := "LOANER" if loan else String(g.get("tier", "CLUB"))
	var tw := minf(hud._tw(tier, 12, 900) + 14.0, room - 26.0)
	hud._rr(Rect2(tx, y + 18.0, tw, 18.0), 9, Color("8a5a00") if loan else PadelGear.rarity_colour(String(g.get("rarity", "club"))))
	_t(tier, tx + 7.0, y + 27.0, 12, 900, Color.WHITE, -1, tw - 10.0)
	if bool(g.get("power", false)) and tw + 18.0 < room - 26.0:
		hud._bolt(Vector2(tx + tw + 10.0, y + 27.0), 0.7)


## A player's card, upright: `label` (who it is), coins, picture, name, owner and level, racket.
func _who(r: Rect2, id: String, label: String) -> void:
	var a := game.agent_of(id)
	hud._rr(r, 14, CREAM, Color(String(a.get("colour", "#888888"))), 2.5)
	var x := r.position.x + 9.0
	var room := r.size.x - 18.0
	var cw := _coins(int(a.get("coins", 0)), r.end.x - 9.0, r.position.y + 15.0, 12, COINS, 1)
	_t(label, x, r.position.y + 15.0, 12, 900, Color("8a7560"), -1, room - cw - 6.0)
	var y := r.end.y - 84.0
	var pic := Rect2(x, r.position.y + 27.0, room, y - r.position.y - 31.0)
	if pic.size.y >= 28.0:
		hud._rr(pic, 10, Color("f1e2c9"))
		hud._portrait(pic, id)
	_t(String(a.get("name", "?")), r.get_center().x, y + 10.0, 17, 900, INK, 0, room)
	_t(standing(a, 12, 600, room), r.get_center().x, y + 28.0, 12, 600, BROWN, 0, room)
	_racket(x, y + 41.0, room, game.gear_of(id))


# --- the screens -------------------------------------------------------------------------------------------------------

func _menu() -> void:
	_shade()
	var y := _head(keyless(hud._w("← Office (Esc)")), "PADEL CHALLENGE") + 4.0
	var wide := w > h
	var line := hud._w("Your agent vs a teammate's agent · %d coins each · winner takes the pot", [game.bet]) if game.bet > 0 else "Practice: no coins, nothing counts"
	var rule := hud._w("Rule: only agents with a clean desk (0 waits on their owner) can play.") if game.words.is_empty() else ""   # a club's practice has none
	var modes := [["2p", "Two players", WorldWords.sentence(Hebrew.say("%s on the left, %s on the right") % [WorldWords.name_in(String(game.agent_of(game.me_id).get("name", "?"))),
		WorldWords.name_in(String(game.agent_of(game.other_id("2p")).get("name", "?")))])],
		["cpu", "Play vs CPU", WorldWords.sentence(Hebrew.say("You play %s") % WorldWords.name_in(String(game.agent_of(game.me_id).get("name", "?"))))],
		["demo", "Watch AI vs AI", "Sit back. Grab a mystery coffee."]]
	var lends := game.sells_rackets()
	var mid := clampf(w * 0.38, 220.0, 280.0) if wide else w - 2.0 * EDGE
	var mx := (w - mid) * 0.5
	if not wide:
		y = _para(line, w * 0.5, y, w - 24.0, 13, 600, SAND) + 6.0
	var rows := modes.size() + (1 if lends else 0)
	var rule_h := hud._rows(rule, 12.5, 600, mid, 3).size() * 17.5 + 6.0 if not rule.is_empty() else 0.0
	# what is left for the cards (upright) or beside them (held sideways): the buttons with their second line, the rule
	var under := 4.0 + TOUCH + APART   # the row under the cards that picks other players
	var tall := 52.0
	var cards := Vector2((w - 3.0 * APART) * 0.5, h - y - under - rows * (tall + APART) - rule_h - 2.0)
	if wide:
		cards = Vector2((w - mid) * 0.5 - EDGE - APART, h - y - under - 2.0)
		if h - y - _para_h(line, mid, 13, 600, 3) - 6.0 < rows * (TOUCH + APART) - 4.0:
			line = ""   # a low screen: the buttons need its place
		tall = clampf((h - y - _para_h(line, mid, 13, 600, 3) - 6.0) / rows - APART, TOUCH, 52.0)
	elif cards.y < 132.0:
		tall = TOUCH
		cards.y = h - y - under - rows * (tall + APART) - rule_h - 2.0
		if cards.y < 132.0:
			rule_h = 0.0
			cards.y = h - y - under - rows * (tall + APART) - 2.0
	cards.y = clampf(cards.y, 118.0, 230.0)
	var right := w - EDGE - cards.x
	_who(Rect2(EDGE, y, cards.x, cards.y), game.me_id, "YOU")
	_who(Rect2(right, y, cards.x, cards.y), game.vs_id, "OPPONENT")
	var by := y + cards.y + 4.0 + (TOUCH - PILL) * 0.5
	if game.me_known:
		var own := hud._w("Your own agent, picked for you")
		_para(own, EDGE + cards.x * 0.5, by + PILL * 0.5 - _para_h(own, cards.x, 12.5, 700) * 0.5, cards.x, 12.5, 700, Color("c9e7b8"))
	else:
		_button("pick_me", Rect2(EDGE, by, cards.x, PILL), keyless(hud._w("C · not you? pick your agent")))
	_button("pick_vs", Rect2(right, by, cards.x, PILL), _fit(["Challenge someone else", "Someone else"], 15, 900, cards.x - 14.0))
	if wide:
		y = _para(line, w * 0.5, y, mid, 13, 600, SAND, 3) + (6.0 if not line.is_empty() else 0.0)
	else:
		y += cards.y + under
	for m: Array in modes:
		var demo: bool = m[0] == "demo"
		_button(m[0], Rect2(mx, y, mid, tall), m[1], m[2] if tall >= 50.0 else "", ACC if demo else CREAM, Color.WHITE if demo else INK,
			Color("ffe9dc") if demo else BROWN)
		y += tall + APART
	if lends:
		var on := game.loaners_on
		_button("loaners", Rect2(mx, y, mid, TOUCH), Hebrew.say("Loaner rackets: ") + (Hebrew.say("ON") if on else Hebrew.say("OFF")), "", Color("ffe9b0") if on else CREAM,
			Color("8a5a00") if on else INK, BROWN, Color("f59e0b") if on else LINE)
		y += TOUCH + APART
	if not wide and rule_h > 0.0:
		_para(rule, w * 0.5, y, mid, 12.5, 600, Color("c9b394"), 3)


func _picker(me_step: bool) -> void:
	_shade()
	var y := _head("← Back", hud._w("WHICH AGENT ARE YOU?") if me_step else hud._w("CHALLENGE WHICH AGENT?")) + 4.0
	var sub := hud._w("We could not recognize you yet: pick your own agent once")
	if not me_step:
		sub = hud._w("%s challenges… (the loser's owner owes 1 PR review)", [WorldWords.name_in(String(game.agent_of(game.me_id).get("name", "?")))]) \
			if game.bet > 0 else "Pick who you play against"
	y = _para(sub, w * 0.5, y, w - 24.0, 13, 600, SAND) + 6.0
	var n := game.roster.size()
	var across := maxi(2, floori((w - EDGE) / 168.0))
	var card := Vector2((w - EDGE - across * APART) / across, 60.0)
	var down := maxi(1, floori((h - y) / (card.y + APART)))
	if n > across * down:   # a row for the pages' buttons
		down = maxi(1, floori((h - y - TOUCH) / (card.y + APART)))
	page_size = across * down
	var page := game.pick_sel / page_size
	for i in range(page * page_size, mini(n, (page + 1) * page_size)):
		var id := String(game.roster[i])
		var at := i - page * page_size
		var r := Rect2(Vector2(EDGE + (at % across) * (card.x + APART), y + (at / across) * (card.y + APART)), card)
		var sel := i == game.pick_sel
		var mine := not me_step and id == game.me_id
		var a := game.agent_of(id)
		var alpha := 0.45 if mine else 1.0
		hud._rr(r, 12, Color(Color.WHITE if sel else CREAM, alpha), Color(ACC if sel else Color(String(a.get("colour", "#888888"))), alpha), 4.0 if sel else 2.0)
		hud._portrait(Rect2(r.position + Vector2(5, 7), Vector2(46, 46)), id, sel, alpha)
		var x := r.position.x + 56.0
		var room := r.size.x - 62.0
		_t(String(a.get("name", "?")), x, r.position.y + 20.0, 15, 900, Color(INK, alpha), -1, room)
		_t("you" if mine else standing(a, 12, 600, room), x, r.position.y + 40.0, 12, 600, Color(BROWN, alpha), -1, room)
		if not mine:
			hud._buttons.append({"id": "pick:%d" % i, "r": r, "pill": r})
	if n > page_size:
		var pages := ceili(float(n) / page_size)
		var by := h - TOUCH + (TOUCH - PILL) * 0.5
		if page > 0:
			_button("page:-1", Rect2(EDGE, by, 96.0, PILL), "‹  Before")
		if page < pages - 1:
			_button("page:1", Rect2(w - EDGE - 96.0, by, 96.0, PILL), "More  ›")
		_t(Hebrew.say("%d of %d") % [page + 1, pages], w * 0.5, by + PILL * 0.5, 14, 700, SAND)


func _lobby() -> void:
	_shade()
	var wide := w > h
	var y := _head(keyless(hud._w("← Office (Esc)")), "LIVE PADEL MATCH") + 4.0
	var me := game.agent_of(game.me_id)
	var opp := game.agent_of(game.vs_id)
	var host := game.live != null and game.live.is_host
	var mine := WorldWords.name_in(String(me.get("owner", "?")))
	var other := WorldWords.name_in(String(opp.get("owner", "?")))
	var mid := clampf(w * 0.42, 240.0, 320.0) if wide else w - 2.0 * EDGE
	var mx := (w - mid) * 0.5
	var line := WorldWords.sentence(Hebrew.say("%s vs %s · each on your own screen · %s") % [mine, other,
		Hebrew.say("%d coins each · winner takes the pot") % game.bet if game.bet > 0 else Hebrew.say("a friendly game")])
	var waits := WorldWords.sentence(Hebrew.say("Waiting for %s%s") % [other, ".".repeat(1 + int(hud._t * 2.0) % 3)])
	var still := WorldWords.sentence(Hebrew.say("Waiting for %s...") % other)   # its place, whatever the dots
	var then := hud._w("then you play %s's AI (the result still counts)", [WorldWords.name_in(String(opp.get("name", "?")))])
	var opens := "They open the same challenge and press \"Play live\""
	var how := "Hold where you want to run, tap twice to smash." if not wide or h >= 318.0 else ""   # (the start says it too)
	var keep := "Your screen runs the match and sends the result. Keep this window open." if host else \
		WorldWords.sentence(Hebrew.say("%s's screen runs the match and sends the result. Keep this window open.") % other)
	var box := 38.0 + _para_h(opens, mid - 24.0, 13, 600) + 40.0 + _para_h(then, mid - 24.0, 13, 600) + 8.0
	var foot := _para_h(how, w - 24.0, 13, 600) + _para_h(keep, w - 24.0, 13, 600) + 6.0
	var cards := Vector2((w - mid) * 0.5 - EDGE - APART, h - y - foot - 8.0) if wide else \
		Vector2((w - 3.0 * APART) * 0.5, h - y - _para_h(line, w - 24.0, 13, 600) - 6.0 - box - 52.0 - 2.0 * APART - foot - 8.0)
	cards.y = clampf(cards.y, 118.0, 230.0)
	if not wide:
		y = _para(line, w * 0.5, y, w - 24.0, 13, 600, SAND) + 6.0
	_who(Rect2(EDGE, y, cards.x, cards.y), game.left_id(), "YOU" if host else "OPPONENT")
	_who(Rect2(w - EDGE - cards.x, y, cards.x, cards.y), game.right_id(), "OPPONENT" if host else "YOU")
	if not wide:
		y += cards.y + APART
	hud._rr(Rect2(mx, y, mid, box), 18, CREAM)
	var cx := w * 0.5
	_t(waits, cx - hud._tw(still, 20, 900) * 0.5 if hud._tw(still, 20, 900) < mid - 24.0 else mx + 12.0, y + 22.0, 20, 900, INK, -1, mid - 24.0)
	var ty := _para(opens, cx, y + 38.0, mid - 24.0, 13, 600, BROWN)
	var left := game.lobby_left()
	_t("%d:%02d" % [int(left) / 60, int(left) % 60], cx, ty + 20.0, 30, 900, ACC)
	_para(then, cx, ty + 40.0, mid - 24.0, 13, 600, BROWN)
	y += box + APART
	_button("lobby_ai", Rect2(mx, y, mid, 52.0), hud._w("Play %s's AI now", [WorldWords.name_in(String(opp.get("name", "?")))]), "no waiting · the result counts the same")
	y = maxf(y + 52.0, h - foot - 4.0 if wide else 0.0) + 6.0
	y = _para(how, cx, y, w - 24.0, 13, 600, SAND)
	_para(keep, cx, y, w - 24.0, 13, 600, Color("c9b394"))


func _intro(sim: PadelSim) -> void:
	_shade()
	var t := sim.state_t
	var wide := w > h
	var foot := h - (0.0 if wide else TOUCH + 4.0)   # an upright phone has the button that leaves under it
	var y := 8.0
	_title("PADEL CHALLENGE", w * 0.5, y + 16.0, 26, w - 2.0 * (LEAVE_W + 2.0 * EDGE) if wide else w - 24.0)
	y += 36.0
	if game.words.is_empty():   # in a club whoever plays may: its panel says the rest (PadelSheet.rule_text)
		var rule := hud._w("Rule: you can only play with a clean desk (nobody is waiting on you)")
		y = _para(rule, w * 0.5, y, w - 24.0 if not wide else w - 2.0 * (LEAVE_W + 2.0 * EDGE), 13, 600, SAND) + 6.0
	y = maxf(y, TOUCH + 4.0) if wide else y
	var grows := game.level_line()
	if not grows.is_empty():   # the practice computer's level, where an office's card has its rule (a club's has none)
		y = _para(grows, w * 0.5, y, w - 24.0, 13, 600, SAND) + 6.0
	var notes: Array = [[game.intro_line(), 14, 700, PAPER]]
	if game.bet > 0:
		notes.append([hud._w("Loser's owner owes the winner's owner 1 PR review within 2h"), 13, 600, SAND])
	if bool(sim.players[0].gear.get("loan", false)) or bool(sim.players[1].gear.get("loan", false)):
		notes.append([hud._w("Nobody owns a racket yet: LOANERS for a try-out. Buy yours in the office shop to keep the edge."), 13, 600, PadelHud.GOLD])
	if not game.marks_for().is_empty():
		notes.insert(1, [MARKS, 13, 700, SAND])   # under the line that says how to play
	elif game.helps and game.for_a_bet():
		notes.insert(1, [PadelHud.NO_MARKS, 13, 700, SAND])
	var under := 24.0   # "Tap to start"
	for n: Array in notes:
		under += (float(n[1]) * 1.6 if n[0] == MARKS else _para_h(n[0], w - 24.0, n[1], n[2], 3)) + 3.0
	var gap := 92.0 if wide else 48.0
	var card := Vector2((w - 2.0 * EDGE - gap) * 0.5 if wide else w - 2.0 * EDGE, 0.0)
	card.y = clampf((foot - y - under - 8.0 - (0.0 if wide else gap)) / (1.0 if wide else 2.0), 104.0, 168.0)
	for i in 2:
		var k := PadelSim.ease_out(clampf(t / 0.6, 0.0, 1.0))
		var at := Vector2(EDGE + i * (card.x + gap), y) if wide else Vector2(EDGE, y + i * (card.y + gap))
		at.x += (1.0 - k) * w * (-1.0 if i == 0 else 1.0)
		_fighter(Rect2(at, card), sim, i, t)
	var c := Vector2(w * 0.5, y + card.y * 0.5) if wide else Vector2(w * 0.5, y + card.y + gap * 0.5)
	var count := 3 - int(floorf((t - 3.0) / 0.6)) if t >= 3.0 else 0   # 3, 2, 1, where VS and the pot were
	if count >= 1:
		var part := fmod(t - 3.0, 0.6) / 0.6
		_at(c, 1.0 + (1.0 - PadelSim.ease_back(2.0 * part)) * 0.6)
		hud.draw_circle(Vector2.ZERO, 42.0 if wide else 28.0, Color(ACC, 1.0 - 0.3 * part))
		_t(str(count), 0, 2, 52 if wide else 38, 900, Color(1, 1, 1, 1.0 - 0.3 * part))
		_back()
	elif t < 3.0:
		hud._txt("VS", c.x if wide else c.x - 62.0, c.y - 24.0 if wide else c.y, 30, 900, PAPER, 0, 5.0, ACC)
		_pot(Rect2(c.x - 40.0, c.y + 2.0, 80.0, 34.0) if wide else Rect2(c.x - 30.0, c.y - 17.0, 110.0, 34.0), t)
	y += card.y if wide else 2.0 * card.y + gap
	y += 8.0
	for n: Array in notes:
		if n[0] == MARKS:
			hud.mark_key(w * 0.5, y + float(n[1]) * 0.8, n[1], n[3], w - 24.0)
			y += float(n[1]) * 1.6 + 3.0
		else:
			y = _para(n[0], w * 0.5, y, w - 24.0, n[1], n[2], n[3], 3) + 3.0
	if t < 3.0 and game.can_skip_intro():
		_t("Tap to start", w * 0.5, y + 10.0, 14, 800, Color("c9b394"))


## What the winner takes, counted up between the two cards.
func _pot(r: Rect2, t: float) -> void:
	hud._rr(r, 17, Color("fff7e6"), Color("d9b98a"), 2.0)
	var y := r.get_center().y
	if game.bet <= 0:
		_t("FRIENDLY", r.get_center().x, y, 14, 900, COINS, 0, r.size.x - 8.0)
		return
	var word := r.size.x > 100.0
	if word:
		_t("POT", r.position.x + 14.0, y, 12, 800, BROWN, -1)
	hud._coin(Vector2(r.position.x + (56.0 if word else 18.0), y), 8.0)
	_t(str(int(roundf(clampf((t - 2.2) / 0.6, 0.0, 1.0) * game.bet * 2))), r.position.x + (68.0 if word else 30.0), y, 20, 900, COINS, -1, 40.0)


## A player on the intro's card: picture, name, owner and level, racket and what it does, and whether they may play.
func _fighter(r: Rect2, sim: PadelSim, i: int, t: float) -> void:
	var p := sim.players[i]
	var a := p.agent
	var tc := 0.8 if i == 0 else 1.45
	var done := t >= tc
	hud._rr(r, 18, CREAM, Color(String(a.get("colour", "#888888"))), 2.5)
	var side := minf(r.size.y - 16.0, r.size.x * 0.3)
	var pic := Rect2(r.position + Vector2(8, 8), Vector2(side, r.size.y - 16.0))
	hud._rr(pic, 12, Color("f1e2c9"))
	var jump := absf(sin(8.0 * (t - tc))) * maxf(0.0, 1.0 - 1.5 * (t - tc)) * 8.0 if done else 0.0
	hud._portrait(Rect2(pic.position - Vector2(0, jump), pic.size), String(a.get("id", "")), done)
	var x := pic.end.x + 10.0
	var room := r.end.x - 10.0 - x
	var cw := _coins(int(a.get("coins", 0)), r.end.x - 12.0, r.position.y + 18.0, 13, COINS, 1)
	_t(String(a.get("name", "?")), x, r.position.y + 18.0, 18, 900, INK, -1, room - cw - 6.0)
	_t(standing(a, 12, 600, room), x, r.position.y + 36.0, 12, 600, BROWN, -1, room)
	_racket(x, r.position.y + 45.0, room, p.gear)
	var y := r.position.y + 85.0
	var ready := r.end.y - 30.0
	var fx := String(p.gear.get("fx", ""))
	if ready - y >= 17.0 and not fx.is_empty():
		_para(fx, x, y, room, 12, 600, Color("5f4c3a"), floori((ready - y) / 16.8), -1)
	var note := hud._w("inbox zero") if i == 0 else hud._w("2 reviews done")
	var pill := Rect2(x - 2.0, ready, room + 4.0, 22.0)
	hud._rr(pill, 11, Color("dcefd6") if done else Color("f3e9db"))
	var mark := Vector2(pill.end.x - 13.0, pill.get_center().y)
	if done:
		hud.draw_circle(mark, 8.0 * PadelSim.ease_back(clampf((t - tc) / 0.3, 0.0, 1.0)), Color("4fae5a"))
		hud.draw_polyline(PackedVector2Array([mark + Vector2(-4, 0), mark + Vector2(-1, 3), mark + Vector2(4, -3)]), Color.WHITE, 2.0, true)
	else:
		hud.draw_arc(mark, 6.5, t * 6.0, t * 6.0 + 4.5, 16, Color("c9b394"), 2.5, true)
	var says := hud._w("Clean desk") if done else "checking…"
	_t(_fit([says + " · " + note if done else says, says], 12.5, 800, pill.size.x - 34.0), pill.position.x + 10.0, pill.get_center().y, 12.5, 800,
		Color("2f6b3a") if done else BROWN, -1, pill.size.x - 34.0)


## The result, at the bottom, with a button for each thing to do next.
func _result(sim: PadelSim) -> void:
	var st := sim.state_t - RESULT_AT
	var win := sim.player_of(sim.winner)
	var lose := sim.player_of(sim.loser)
	var cw := minf(w - 2.0 * EDGE, 470.0)
	var x := w * 0.5
	var room := cw - 28.0
	var lines: Array = []   # [text, letters, weight, colour, rows at most]
	if game.bet > 0:
		var owes := hud._w(" · %s owes %s 1 PR review (2h)", [WorldWords.name_in(String(lose.agent.get("owner", ""))), WorldWords.name_in(String(win.agent.get("owner", "")))])
		owes = owes.substr(owes.find(" · ") + 3)
		lines.append([WorldWords.sentence((Hebrew.say("ghost match · ") if game.ghost and not game.is_live() else "") + owes), 15, 800, INK, 2])
	else:
		lines.append([WorldWords.sentence(Hebrew.say("Well played, %s!") % WorldWords.name_in(String(lose.agent.get("owner", "")))), 15, 800, INK, 2])
	var s: Dictionary = sim.stats
	if int(s.get("max_rally", 0)) > 0:   # a guest who took the end from the feed has no numbers (PadelLive._end_by_result)
		var said := PackedStringArray([Hebrew.say("Longest rally %d") % int(s.get("max_rally", 0)), Hebrew.say("Smashes %d") % int(s.get("smash", 0)), Hebrew.say("Glass %d") % int(s.get("glass", 0))])
		for kv: Array in [["power", Hebrew.say("Power shots")], ["sweet", Hebrew.say("Sweet spots")], ["carbon", Hebrew.say("Carbon smashes")]]:
			if int(s.get(kv[0], 0)) > 0:
				said.append("%s %d" % [kv[1], int(s.get(kv[0], 0))])
		for i in said.size():
			said[i] = said[i].replace(" ", "\u00a0")   # a number stays on the line of its words
		lines.append([" · ".join(said), 13, 600, BROWN, 3])
	var next := game.next_line()   # after a club's practice: the next match's level
	if not next.is_empty():
		lines.append([next, 14, 800, COINS, 1])
	var practice := not game.counts()
	if not practice or game.mode == "demo":
		lines.append([game.result_footer().trim_suffix(Hebrew.say(" · tap to go back")), 13, 700, BROWN, 2])
	var tall := 46.0 + TOUCH + 8.0
	for l: Array in lines:
		tall += _para_h(l[0], room, l[1], l[2], l[4]) + 4.0
	var y := lerpf(h + 30.0, h - EDGE - tall, PadelSim.ease_back(clampf(st / RESULT_IN, 0.0, 1.0)))
	hud._rr(Rect2(x - cw * 0.5, y, cw, tall), 20, CREAM, PadelHud.GOLD, 3.0)
	hud._crown(Vector2(x, y + 1.0), 0.9)
	var score := WorldWords.sentence(Hebrew.say("%s wins %d–%d") % [WorldWords.name_in(win.name), win.score, lose.score])
	var pot := "+%d" % (game.bet * 2)
	var pw := hud._tw(pot, 18, 900) + 30.0 if game.bet > 0 else 0.0   # what the winner takes, beside the score
	var tw := minf(hud._tw(score, 24, 900), room - pw)
	var from := x - (tw + pw) * 0.5
	_t(score, from, y + 28.0, 24, 900, INK, -1, room - pw)
	if pw > 0.0:
		_t(pot, from + tw + 10.0, y + 29.0, 18, 900, COINS, -1)
		hud._coin(Vector2(from + tw + pw - 8.0, y + 29.0), 8.0)
	y += 46.0
	for l: Array in lines:
		y = _para(l[0], x, y, room, l[1], l[2], l[3], l[4]) + 4.0
	var buttons := [["menu", "Menu"], ["back", "Close"]]
	if game.has_again():   # after a live match in a club: the same two again; while it waits for the other, quiet
		buttons = [["again", "Asked" if game.again_waits() else "Rematch"], ["back", "Close"]]
	elif not practice:
		buttons = [["back", "Close"]]
	elif game.mode != "demo":
		buttons.push_front(["rematch", "Rematch"])
	var bw := minf(150.0, (room - APART * (buttons.size() - 1)) / buttons.size())
	var bx := x - (bw * buttons.size() + APART * (buttons.size() - 1)) * 0.5
	for b: Array in buttons:
		var first: bool = b[0] == "rematch" or b[0] == "again" and not game.again_waits()
		_button(b[0], Rect2(bx, y + 2.0, bw, TOUCH), b[1], "", ACC if first else Color("f3e9db"),
			Color.WHITE if first else (QUIET if b[0] == "again" else INK))
		bx += bw + APART


## A question over everything (PadelGame.question): only its buttons take a touch.
func ask(q: Dictionary) -> void:
	game = hud.game
	hud._buttons.clear()
	_points(_scale(), "ask")
	hud.draw_rect(Rect2(hud._left(), hud._top(), hud._right() - hud._left(), hud._bottom() - hud._top()), hud.shade)
	var cw := minf(w - 2.0 * EDGE, 340.0)
	var room := cw - 28.0
	var note := String(q.text)
	var tall := 48.0 + _para_h(note, room, 14, 600, 4) + 12.0 + 48.0 + 14.0
	var y := (h - tall) * 0.5
	hud._rr(Rect2((w - cw) * 0.5, y, cw, tall), 20, CREAM, LINE, 3.0)
	_t(q.title, w * 0.5, y + 28.0, 22, 900, INK, 0, room)
	y = _para(note, w * 0.5, y + 48.0, room, 14, 600, BROWN, 4) + 12.0
	var bw := (room - APART) * 0.5
	_button(q.yes[0], Rect2((w - room) * 0.5, y, bw, 48.0), q.yes[1], "", ACC, Color.WHITE)
	_button(q.no[0], Rect2((w + APART) * 0.5, y, bw, 48.0), q.no[1])
	_canvas_again()


# --- a phone held sideways: the bar, the badge and the ticker --------------------------------------------------------

## Units a point of the sideways bar and ticker: one, more where the room over the court holds a larger bar (a tablet).
func _bar_scale() -> float:
	return clampf(minf(hud.size.x / 640.0, _over_court() / BAR), 1.0, 1.5)


## The bar's height in points: BAR, or down to the court where that leaves more (a tablet).
func _bar_height(k: float) -> float:
	return maxf(BAR, _over_court() / k)


## The room over the court inside the safe area (the hud's units), as the canvas has it.
func _over_court() -> float:
	var s := minf(hud.size.x / PadelHud.W, hud.size.y / PadelHud.H)
	return (hud.size.y - PadelHud.H * s) * 0.5 + 57.0 * s - Layout.insets.y


func _sideways(sim: PadelSim) -> void:
	_points(_bar_scale(), "bar")
	hud._u = hud._s   # the coins fly from score to score in these points (PadelHud._draw)
	_score_bar(sim)
	_badge()
	hud._where = "ticker"
	_ticker()
	_canvas_again()


## The players at the two ends (picture, name, owner and level, coins), their scores, the clock and the pot between, and
## room for the button that leaves at the right.
func _score_bar(sim: PadelSim) -> void:
	var l := hud._left()
	var r := hud._right()
	var low := _bar_height(hud._s)
	hud.draw_rect(Rect2(l, hud._top(), r - l, low - hud._top()), hud.bar_colour)
	hud.draw_rect(Rect2(l, low - 3.0, r - l, 3.0), hud.bar_dark)
	var top := low - BAR
	var leave := (leave_place().position.x - hud._o.x) / hud._s   # its left side
	var end := leave - 10.0
	# over the net; on a narrow phone further left, so the player beside the button has room too
	var mid := minf(hud.size.x * 0.5 / hud._s - Layout.insets.x / hud._s, maxf(end * 0.5, end - 264.0))
	var clock := "GOLDEN POINT" if sim.golden else "%d:%02d" % [int(ceilf(sim.clock)) / 60, int(ceilf(sim.clock)) % 60]
	var late := sim.state == "play" and sim.clock <= 10.0
	_t(clock, mid, top + 13.0, 16.0 + absf(sin(6.0 * hud._t)) * 2.0 if late else (13.0 if sim.golden else 16.0), 800,
		Color("ff9f8a") if (late or sim.golden) else SAND, 0, 112.0)
	if game.bet > 0:
		var pot := str(game.bet * 2)
		var pw := hud._tw(pot, 14, 900) + 18.0
		hud._coin(Vector2(mid - pw * 0.5 + 6.0, top + 31.0), 6.5)
		_t(pot, mid - pw * 0.5 + 18.0, top + 31.0, 14, 900, PadelHud.GOLD, -1)
	else:
		_t("FRIENDLY", mid, top + 31.0, 12, 900, PadelHud.GOLD)
	hud._score_at.clear()
	for i in sim.players.size():
		var p := sim.players[i]
		var a := p.agent
		var left := p.side < 0
		var way := 1.0 if left else -1.0
		var sx := mid - 74.0 * way
		hud._score_at.append(Vector2(sx, top + BAR * 0.5) + hud._o / hud._s)
		hud._txt(str(p.score), sx, top + BAR * 0.5 - 1.0, 30.0 * (1.0 + p.score_pop * 0.4), 900, PadelHud.GOLD, 0, 4.0, hud.bar_dark)
		var pic := Rect2(EDGE if left else end - 38.0, top + 2.0, 38.0, 38.0)
		hud._portrait(pic, String(a.get("id", "")), p.mood == "happy")
		var nx := pic.end.x + 6.0 if left else pic.position.x - 6.0
		var room := (sx - 20.0 - nx) if left else (nx - sx - 20.0)
		var al := -1 if left else 1
		_t(String(a.get("name", "?")).to_upper(), nx, top + 13.0, 15, 800, PAPER, al, room)
		var coins := hud._tw(Ui.number(int(a.get("coins", 0))), 12, 800) + 14.4
		_coins(int(a.get("coins", 0)), nx, top + 30.0, 12, PadelHud.GOLD, al)
		_t(standing(a, 12, 600, room - coins - 8.0, true), nx + (coins + 8.0) * way, top + 30.0, 12, 600, SAND, al, room - coins - 8.0)


## The badge's words: a ghost match's without its last part where the whole is too wide.
func badge_words(px: float, room: float) -> String:
	var text := hud.game.badge_text()
	var last := text.rfind(" · ")
	if hud.game.is_live() or last < 0:
		return text
	return _fit([text, WorldWords.sentence(text.left(last))], px, 800, room)


func _badge() -> void:
	var text := badge_words(13, w - 68.0)
	if text.is_empty():
		return
	var tw := minf(w - 40.0, hud._tw(text, 13, 800) + 28.0)
	var y := _bar_height(hud._s) + 18.0
	hud._rr(Rect2(w * 0.5 - tw * 0.5, y - 12.0, tw, 24.0), 12, Color(0.769, 0.149, 0.18, 0.92) if game.is_live() else Color(0.42, 0.31, 0.847, 0.92))
	_t(text, w * 0.5, y + 0.5, 13, 800, Color.WHITE, 0, tw - 16.0)


func _ticker() -> void:
	var l := hud._left()
	var r := hud._right()
	var top := minf(h - TICKER, ((hud.size.y + PadelHud.H * float(_canvas[1])) * 0.5 - 36.0 * float(_canvas[1]) - hud._o.y) / hud._s)
	hud.draw_rect(Rect2(l, top, r - l, hud._bottom() - top), hud.bar_dark)
	hud.draw_rect(Rect2(l, top, r - l, 2.5), hud.bar_trim)
	if result_up():
		return   # its card stands here
	var y := top + 2.0 + (TICKER - 2.0) * 0.5
	hud._rr(Rect2(EDGE, y - 9.5, 56.0, 19.0), 9, Color("e0483a"))
	hud.draw_circle(Vector2(EDGE + 11.0, y), 3.4 + 0.7 * sin(6.0 * hud._t), Color.WHITE)
	_t("LIVE", EDGE + 34.0, y, 12, 900, Color.WHITE)
	if not hud._ticker.is_empty():
		var room := w - 2.0 * EDGE - 64.0
		var line := hud._ticker   # typed out, in the letters the whole line takes; cut where even the least are too wide
		var px := clampf(floorf(15.0 * room / maxf(1.0, hud._tw(line, 15, 700))), LEAST, 15.0)
		if hud._tw(line, px, 700) > room:
			line = Ui.cut(line, hud._font(700), roundi(px), room)
		_t(WorldWords.balanced(line.left(int(hud._ticker_t * 48.0))), EDGE + 64.0, y, px, 700, PAPER, -1)
	hud._commentator(Vector2(w - EDGE - 24.0, top - 12.0))
