class_name CardGrid
extends Container
## Cards in rows (the shop's things, its one-of-one cards): as many to a row as have room at `least` points each, all of
## one width, which fills the row; a row is as high as its highest card. A last row that is not full keeps the columns,
## and so do the other grids in the list: they all have room for the widest card among them, so the cards of the whole
## list stand under each other (a flow of cards, each as wide as its own words, does not).

const GAP := 10.0

var least := 100.0      ## a card's least width; one card that needs more gives its width to all
var _high := 0.0        ## all rows, at the width of the last layout
var _told := 0.0        ## the width this grid asked for then (_least): the other grids in the list count with it


func _init(least_width := 100.0) -> void:
	least = least_width


func _notification(what: int) -> void:
	if what == NOTIFICATION_SORT_CHILDREN:
		_place()


func _get_minimum_size() -> Vector2:
	return Vector2(_least(_cards()), _high)


func _place() -> void:
	var cards := _cards()
	var room := _least(cards)
	var others := _others()
	if not is_equal_approx(room, _told):
		_told = room
		for g: CardGrid in others:
			g.queue_sort()
	for g: CardGrid in others:
		room = maxf(room, g._least(g._cards()))
	var cols := maxi(1, floori((size.x + GAP) / (room + GAP)))
	var w := floorf((size.x - GAP * (cols - 1)) / cols)
	var y := 0.0
	for from in range(0, cards.size(), cols):
		var row := cards.slice(from, from + cols)
		var h := 0.0
		for c: Control in row:
			h = maxf(h, c.get_combined_minimum_size().y)
		for i in row.size():
			fit_child_in_rect(row[i] as Control, Rect2(i * (w + GAP), y, w, h))
		y += h + GAP
	var high := maxf(0.0, y - GAP)
	if not is_equal_approx(high, _high):   # the list takes its new height
		_high = high
		update_minimum_size()


## The other grids in the same list.
func _others() -> Array:
	return get_parent().get_children().filter(func(n: Node) -> bool: return n is CardGrid and n != self and (n as Control).visible)


func _cards() -> Array:
	return get_children().filter(func(c: Node) -> bool: return c is Control and (c as Control).visible and not (c as Control).top_level)


func _least(cards: Array) -> float:
	var w := least
	for c: Control in cards:
		w = maxf(w, c.get_combined_minimum_size().x)
	return w
