class_name HudRoom
## The HUD around a framed room (CameraRig.frames_room: the padel club's match view, which frames the whole match
## court): where the middle's pills stand, the hello button put away, and the part of the screen the HUD leaves to
## the court.
##   On a phone held sideways the room's pill ("🔍 Centre court · Esc or tap outside to go back") stands at the top
##   of the short screen. The connection pill ("Reconnecting…") and the new-version banner stand in its place while
##   they show, and the room's pill waits (gives_way), so the court keeps its place as they come and go. Everywhere
##   else (other screens around a framed room, the office, a club's overview) they keep their own places under the
##   safe area's top (a notch on an upright phone, an iPad's status bar); with no safe area, exactly their own places.
##   But on a phone outside a framed room, where its own place would lie over the HUD's upper parts (on an upright
##   phone the world's name; the cards under it, the menu's and the hello button, and the banner where it shows), the
##   connection pill stands under those it would meet, in the middle as before, so that it and they both read
##   (keep_pill; over a match it stands under the score: SoccerWatch). Around a framed room its own place is in the top
##   band, which the room keeps off.
##   Everywhere else, and on that phone outside a framed room (the office, a follow), the middle's pills stand where the
##   web office has them (parity MD-06): above the bottom bar on the phone layout, under the top row on a desktop. In a
##   club on a phone held sideways they stand under the top edge too (Hud.pills_on_top): above the bar they would lie on
##   the club's people.
##   The hello button ("👋 Say hello to …") waits while a room is framed: it comes back with the overview (as the
##   padel court's sign does, PadelOffice).
##   On a phone held sideways (the phone layout at most SHORT points tall) the ticker shows one line while a room is
##   framed, so the court comes closer on the short screen; the overview shows two again. Lines come and go as ever.
##   While a room is framed the ticker's lines keep to its width (Ticker.fit): a long name or text is cut, so a new
##   line never reaches further than the room the court leaves it. On an upright phone they always do: the ticker runs
##   across the screen there, and a long line ends inside it. In a club they do everywhere (Hud.news_fits).
##   On a desktop the ticker keeps to the bottom left while a room is framed, beside the court, as on the phone layout.
##   The camera gets the screen inside its safe area (free_area) and the HUD's parts over it (parts): the court comes
##   as close as it can without running under one of them (CameraFit.frame). The parts are where things may show, not
##   only what shows now: a pill or a line that comes or goes never moves the camera.

## The court's room from the screen's edges: a share of the width (each side) and of the height.
const EDGE := Vector2(0.03, 0.03)
## The ticker's width on a desktop beside a framed court (points; its lines' words 170 less, for the tag, the name
## and the amount): 16 from the left, it ends before the court's near corner on a 16:9 screen (from 440 of 1600).
const DESK_TICKER := 400.0
## A phone held sideways is at most this tall (points: the web's short-screen rule, Layout); an iPad is taller.
const SHORT := 480.0
## The connection pill meets an upper part this close to it (points), and then stands this far under it (keep_pill),
## as over a match's score (SoccerWatch).
const PILL_NEAR := 4.0
const PILL_GAP := 8.0
## How many times the pill goes under what it met at most: once for each part it can meet on its way down the top.
const PILL_STEPS := 8


## True while the HUD's camera frames a room.
static func framed(hud: Hud) -> bool:
	return hud.office != null and hud.office.camera_rig != null and hud.office.camera_rig.frames_room()


## Places the middle's pills (the hello button and the follow or room pill), the connection pill and the banner for
## the layout and a framed room, and on a desktop the ticker beside a framed court; the ticker's lines keep to its
## width around a framed room and where Hud.news_fits (Hud._apply_layout, and when a room is framed or let go, or the
## connection pill or the banner comes or goes).
static func place(hud: Hud) -> void:
	var on := framed(hud)
	var phone := Layout.phone
	var side := on and phone and Layout.landscape
	var mid := hud._mid
	_slot(hud, side, _side_top())
	if phone and not side and not (Layout.landscape and hud.pills_on_top()):
		mid.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
		mid.offset_bottom = -(Layout.bar() + hud.pills_over_bar())
		mid.offset_top = mid.offset_bottom   # as high as the pills that show: it grows up from there
		mid.grow_vertical = Control.GROW_DIRECTION_BEGIN
	else:
		var top := (10.0 + Layout.insets.y) if phone else 58.0
		if not side:   # under the connection pill and the banner
			for c: Control in [hud.status_pill, hud._newv]:
				if c != null and c.is_visible_in_tree():
					top = maxf(top, c.get_global_rect().end.y + 6.0)
		mid.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
		mid.offset_top = top
		mid.grow_vertical = Control.GROW_DIRECTION_END
	mid.grow_horizontal = Control.GROW_DIRECTION_BOTH
	if side and hud.root.get_viewport_rect().size.y <= SHORT:
		hud.ticker.lines(1, hud.ticker.line_cap, true)
	if on and not phone:
		var t := hud.ticker
		t.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
		t.offset_left = 16.0
		t.offset_bottom = -18.0
		t.grow_horizontal = Control.GROW_DIRECTION_END
		t.grow_vertical = Control.GROW_DIRECTION_BEGIN
		t.custom_minimum_size.x = DESK_TICKER
		t.lines(Ticker.MAX, DESK_TICKER - 170.0, true)
	hud.ticker.fit = on or hud.news_fits()
	if hud.ticker.fit:
		hud.ticker.refit()


## True while the room's pill waits on a phone held sideways around a framed room: the connection pill or the banner
## stands in its place (Hud._show_fol).
static func gives_way(hud: Hud) -> bool:
	if not (framed(hud) and Layout.phone and Layout.landscape):
		return false
	for c: Control in [hud.status_pill, hud._newv]:
		if c != null and c.visible:
			return true
	return false


## On a phone held sideways around a framed room the connection pill and the banner stand at `top`, in the room's
## pill's place; everywhere else at their own top (where main.gd and the HUD put them, kept as "home") under the safe
## area's top (_under).
static func _slot(hud: Hud, side: bool, top: float) -> void:
	for c: Control in [hud.status_pill, hud._newv]:
		if c == null:
			continue
		if not c.has_meta("home"):
			c.set_meta("home", c.offset_top)
		var home := float(c.get_meta("home")) + _under()
		var y := top if side else home
		if c == hud.status_pill:
			_put_pill(c, y if side else _pill_under(hud, home), home)
			continue
		c.offset_bottom += y - c.offset_top
		c.offset_top = y


## Keeps the connection pill where _slot places it while it shows (Hud._process, each frame): clear of the HUD's upper
## parts, which come and go (a card, the hello button, a longer name), and on a phone held sideways around a framed room
## in the room's pill's place. As the HUD hides (a match watched over it: SoccerWatch places the pill there), or the pill
## goes, it is back at its own place, once. Nothing new is made in it: it reads the parts where they are.
static func keep_pill(hud: Hud) -> void:
	var pill := hud.status_pill
	if pill == null or not pill.has_meta("home"):
		return
	var home := float(pill.get_meta("home")) + _under()
	var y := home
	if not hud.visible or not pill.visible:
		if not pill.get_meta("away", false):
			return
	elif Layout.phone and Layout.landscape and framed(hud):
		y = _side_top()
	else:
		y = _pill_under(hud, home)
	_put_pill(pill, y, home)


## The top of a phone held sideways around a framed room, under the safe area's top: the room's pill's place, which the
## connection pill and the banner take while they show (_slot).
static func _side_top() -> float:
	return 10.0 + Layout.insets.y


## The connection pill at `y`, and whether that is away from its own place (`home`): keep_pill takes it back there once
## the HUD hides.
static func _put_pill(pill: Control, y: float, home: float) -> void:
	var away := not is_equal_approx(y, home)
	if bool(pill.get_meta("away", false)) != away:
		pill.set_meta("away", away)
	if not is_equal_approx(pill.offset_top, y):
		pill.offset_bottom += y - pill.offset_top
		pill.offset_top = y


## The connection pill's top: `home`, or on a phone outside a framed room, where it would meet one of the HUD's upper
## parts there (the mark and the cards under it, the menu's and the hello button, the new version's banner), PILL_GAP
## under the lowest of those, and again under what it meets there, until it meets none.
static func _pill_under(hud: Hud, home: float) -> float:
	var pill := hud.status_pill
	if not Layout.phone or not pill.visible or framed(hud):
		return home
	var at := pill.get_global_rect()
	at.position.y = home
	for i in PILL_STEPS:
		var low := maxf(maxf(_under_parts(hud._top_left, at), _under_parts(hud._top_right, at)), _below(hud._newv, at))
		if low <= at.position.y:
			break
		at.position.y = low
	return at.position.y


## How far down `at` goes to be clear of the parts of `box` that it meets (_below), or its own top where it meets none.
static func _under_parts(box: Control, at: Rect2) -> float:
	var y := at.position.y
	if box == null or not box.is_visible_in_tree():
		return y
	for i in box.get_child_count():
		y = maxf(y, _below(box.get_child(i) as Control, at))
	return y


## Where `at` stands clear of a part that shows and that it meets (PILL_NEAR): PILL_GAP under it; else its own top.
static func _below(c: Control, at: Rect2) -> float:
	if c == null or not c.visible:
		return at.position.y
	var r := c.get_global_rect()
	return r.end.y + PILL_GAP if r.has_area() and r.intersects(at.grow(PILL_NEAR)) else at.position.y


## How far under their own places the connection pill and the banner stand: the safe area's top, so they keep clear
## of a notch or an iPad's status bar (on a screen without one, 0: exactly their own places).
static func _under() -> float:
	return Layout.insets.y


## The screen less EDGE, inside its safe area at the top and the sides (a notch): where a framed court may stand (the
## HUD's 2D units). The safe area's bottom is a phone's home bar, a thin line: the court's near corner may stand under
## it (the HUD's parts keep above it).
static func free_area(hud: Hud) -> Rect2:
	var vp := hud.root.get_viewport_rect().size
	var ins := Layout.insets
	var e := vp * EDGE
	var r := Rect2(e, vp - 2.0 * e)
	return r.intersection(Rect2(ins.x, ins.y, vp.x - ins.x - ins.z, vp.y - ins.y))


## The HUD's parts over the screen that a framed court keeps clear of (Rect2s, the HUD's 2D units): the top band
## (top_band), the mark and the world's cards under it, the menu (and on a desktop the coins, who watches and the
## leaderboard), the middle's pills (on a phone held sideways the top band holds them), the ticker as wide and as tall
## as its lines may get (Ticker.reserved_rect), the desktop's help line (it stands in the ticker's place while no line
## shows), and Shop, Clap and the view button. Toasts and a card that waits for an answer (a padel challenge) come
## and go: they are left out.
static func parts(hud: Hud) -> Array:
	var out: Array = []
	parts_into(hud, out)
	return out


## The same parts (parts), put into `out`, which is emptied first: for a caller in every frame, which keeps one array
## (PadelOffice: the court's sign), so that a frame makes no new array (no list of boxes, no children's list).
static func parts_into(hud: Hud, out: Array) -> void:
	out.clear()
	out.append(top_band(hud))
	_shown_into(hud._top_left, out)
	_shown_into(hud._top_right, out)
	if not (framed(hud) and Layout.phone and Layout.landscape):
		_shown_into(hud._mid, out)
	if hud._help != null and hud._help.is_visible_in_tree():
		out.append(hud._help.get_global_rect())
	if hud._bottom_plate != null and hud._bottom_plate.is_visible_in_tree():
		out.append(hud._bottom_plate.get_global_rect())
	if hud.ticker.is_visible_in_tree():
		out.append(hud.ticker.reserved_rect())


## The boxes of a box's children that show (Controls), into `out`, while the box shows.
static func _shown_into(box: Control, out: Array) -> void:
	if not box.is_visible_in_tree():
		return
	for i in box.get_child_count():
		var c := box.get_child(i) as Control
		if c != null and c.visible:
			out.append(c.get_global_rect())


## Where the short messages (Toasts) stand, in the middle of the screen: on a computer under the top row; on a phone off
## the cards, as these come and go. An upright one has them under the HUD's upper cards (and under the connection pill,
## which may stand there: keep_pill), and over a card that is open at the bottom; one held sideways beside the upper cards and before a card that is open at the right, or under the upper
## cards where that leaves too little room. Where an open panel covers that place (the shop, any full panel on a phone),
## they stand over the panel (_over_panel); on a phone the newest alone, as there is little room. Hud calls this while
## one shows.
static func place_toasts(hud: Hud) -> void:
	var t := hud.toasts
	var top := 58.0 + Layout.insets.y if Layout.phone else 104.0
	var aside := 0.0
	var need := t.get_combined_minimum_size()
	var size := hud.root.get_viewport_rect().size
	if Layout.phone:
		var cards := Vector2.ZERO   # how far the upper cards reach, to the right and down
		for c in hud._top_left.get_children():
			if c is Control and (c as Control).is_visible_in_tree():
				cards = cards.max((c as Control).get_global_rect().end)
		var open := _open_card(hud)
		var below := maxf(top, cards.y + 8.0)
		if hud.status_pill != null and hud.status_pill.visible:   # the connection pill may stand there (keep_pill): under it
			below = maxf(below, hud.status_pill.get_global_rect().end.y + 8.0)
		if Layout.landscape:
			if hud.pills_on_top() and hud._mid.is_visible_in_tree():   # under the pills at the top edge
				for c in hud._mid.get_children():
					if c is Control and (c as Control).visible:
						top = maxf(top, (c as Control).get_global_rect().end.y + 8.0)
				below = maxf(top, below)
			var left := cards.x + 8.0
			var right := (size.x - Layout.insets.z if open == null or open.position == Vector2.ZERO else open.position.x) - 8.0
			if right - left < need.x:
				left = 8.0 + Layout.insets.x
				top = below
			aside = clampf(size.x * 0.5, left + need.x * 0.5, maxf(left, right - need.x) + need.x * 0.5) - size.x * 0.5
		elif open == null or open.position == Vector2.ZERO:
			top = below
		else:
			top = clampf(below, top, maxf(top, open.position.y - 8.0 - need.y))
		top = minf(top, size.y - Layout.keyboard - 8.0 - need.y)   # a phone held sideways: not under its keyboard
	var panel := hud._panel
	if panel != null and not panel.is_closing():
		var ins := Layout.insets
		var screen := Rect2(ins.x, ins.y, size.x - ins.x - ins.z, size.y - ins.y - maxf(ins.w, Layout.keyboard))
		var shown := panel.frame.get_global_rect().intersection(screen)
		if shown.intersects(Rect2(size.x * 0.5 + aside - need.x * 0.5, top, need.x, need.y)):
			if Layout.phone:
				t.keep_newest()
				need = t.get_combined_minimum_size()
			var at := _over_panel(panel, shown, screen, need)
			top = at.y
			aside = at.x + need.x * 0.5 - size.x * 0.5
	t.offset_top = top
	t.offset_left = aside
	t.offset_right = aside


## Where a message of this size stands over a panel, of which `shown` is in sight: in its middle and right over its foot,
## near the button that it answers. The button pressed last and the field in use stay in sight: where one of them is
## there, the message goes over it, under it or beside it. Where there is no room for all of them (a phone held sideways
## with its keyboard open), the button gives way, not the field.
static func _over_panel(panel: Sheet, shown: Rect2, screen: Rect2, need: Vector2) -> Vector2:
	var foot := panel.foot()
	var end := minf(shown.end.y, foot.get_global_rect().position.y) if foot != null else shown.end.y
	var first := Vector2(clampf(shown.get_center().x - need.x * 0.5, screen.position.x, maxf(screen.position.x, screen.end.x - need.x)),
		maxf(end - 8.0 - need.y, shown.position.y))
	var used := panel.in_use()
	while not used.is_empty():
		var places: Array[Vector2] = [first]
		for r in used:
			var beside := r.get_center().y - need.y * 0.5
			places.append_array([Vector2(first.x, r.position.y - 8.0 - need.y), Vector2(first.x, r.end.y + 8.0),
				Vector2(r.position.x - 8.0 - need.x, beside), Vector2(r.end.x + 8.0, beside)])
		for at in places:
			var here := Rect2(at, need)
			if screen.encloses(here) and at.y >= shown.position.y and here.end.y <= shown.end.y \
					and not used.any(func(r: Rect2) -> bool: return r.intersects(here)):
				return at
		used.pop_front()
	return first


## Tells a world's camera what a followed person keeps off on a phone (WorldCamera): the HUD's parts, and the card that
## is open over the world. Until that has its place, the camera keeps what it knows.
static func around_person(hud: Hud) -> void:
	var taken := parts(hud)
	var card := _open_card(hud)
	if card != null:
		if card.position == Vector2.ZERO or Layout.keyboard > 0.0:   # a card over the keyboard goes back down soon
			return
		var at := Rect2(card.position, card.size)
		if not Layout.landscape:
			at.end.y = hud.root.get_viewport_rect().size.y   # it stands at the bottom: nothing under it is free
		taken.append(at)
	hud.office.camera_rig.hud_free = free_area(hud)
	hud.office.camera_rig.hud_parts = taken


## The frame of the card that is open over the world on a phone (a sheet at the bottom of an upright one, at the right of
## one held sideways), else null. It has its place two frames after it opens (Sheet._fit).
static func _open_card(hud: Hud) -> Control:
	var card := hud._panel
	if card == null or card.is_closing() or card.phone_style != Sheet.PhoneStyle.BOTTOM:
		return null
	return card.frame


## The top of the screen, across, down to where the connection pill and the banner reach whether they show or not (on
## a phone held sideways: the room's pill's place, which they take while they show; elsewhere their own place).
static func top_band(hud: Hud) -> Rect2:
	# the banner as tall as it is (on two lines where one is wider than the screen: Hud._fit_banner), and never less
	# than the room's pill (a pill of the same make on one line, in its place on a phone held sideways)
	var banner := maxf(hud._fol.get_combined_minimum_size().y, hud._newv.get_combined_minimum_size().y)
	var low := 0.0
	if Layout.phone and Layout.landscape:
		low = 10.0 + Layout.insets.y + banner
		if hud.status_pill != null:
			low = maxf(low, 10.0 + Layout.insets.y + hud.status_pill.get_combined_minimum_size().y)
	else:
		if hud.status_pill != null:
			low = float(hud.status_pill.get_meta("home", hud.status_pill.offset_top)) + _under() \
				+ hud.status_pill.get_combined_minimum_size().y
		low = maxf(low, float(hud._newv.get_meta("home", hud._newv.offset_top)) + _under() + banner)
	return Rect2(0.0, 0.0, hud.root.get_viewport_rect().size.x, low)
