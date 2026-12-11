class_name HudRoom
## The HUD around a framed room (CameraRig.frames_room: the padel club's match view, which frames the whole match
## court): where the middle's pills stand, the hello button put away, and the part of the screen the HUD leaves to
## the court.
##   On a phone held sideways the room's pill ("🔍 Centre court · Esc or tap outside to go back") stands at the top
##   of the short screen. The connection pill ("Reconnecting…") and the new-version banner stand in its place while
##   they show, and the room's pill waits (gives_way), so the court keeps its place as they come and go. Everywhere
##   else (other screens around a framed room, the office, a club's overview) they keep their own places under the
##   safe area's top (a notch on an upright phone, an iPad's status bar); with no safe area, exactly their own places.
##   Everywhere else, and on that phone outside a framed room (the office, the soccer club, a follow), the middle's
##   pills stand where the web office has them (parity MD-06): above the bottom bar on the phone layout, under the top
##   row on a desktop.
##   The hello button ("👋 Say hello to …") waits while a room is framed: it comes back with the overview (as the
##   padel court's sign does, PadelOffice).
##   On a phone held sideways (the phone layout at most SHORT points tall) the ticker shows one line while a room is
##   framed, so the court comes closer on the short screen; the overview shows two again. Lines come and go as ever.
##   While a room is framed the ticker's lines keep to its width (Ticker.fit): a long name or text is cut, so a new
##   line never reaches further than the room the court leaves it. On an upright phone they always do: the ticker runs
##   across the screen there, and a long line ends inside it.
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


## True while the HUD's camera frames a room.
static func framed(hud: Hud) -> bool:
	return hud.office != null and hud.office.camera_rig != null and hud.office.camera_rig.frames_room()


## Places the middle's pills (the hello button and the follow or room pill), the connection pill and the banner for
## the layout and a framed room, and on a desktop the ticker beside a framed court; the ticker's lines keep to its
## width around a framed room and on an upright phone (Hud._apply_layout, and when a room is framed or let go, or the
## connection pill or the banner comes or goes).
static func place(hud: Hud) -> void:
	var on := framed(hud)
	var phone := Layout.phone
	var side := on and phone and Layout.landscape
	var mid := hud._mid
	_slot(hud, side, 10.0 + Layout.insets.y)
	if phone and not side:
		mid.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
		mid.offset_bottom = -(Layout.bar() + 90.0)
		mid.grow_vertical = Control.GROW_DIRECTION_BEGIN
	else:
		var top := (10.0 + Layout.insets.y) if phone else 58.0
		if not side:   # a desktop: under the connection pill and the banner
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
	hud.ticker.fit = on or (phone and not Layout.landscape)   # an upright phone: its lines end inside the screen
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
		var y := top if side else float(c.get_meta("home")) + _under()
		c.offset_bottom += y - c.offset_top
		c.offset_top = y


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
	var out: Array = [top_band(hud)]
	var boxes: Array = [hud._top_left, hud._top_right]
	if not (Layout.phone and Layout.landscape):
		boxes.append(hud._mid)
	for box: Control in boxes:
		if box.is_visible_in_tree():
			for c in box.get_children():
				if c is Control and (c as Control).visible:
					out.append((c as Control).get_global_rect())
	for c: Control in [hud._help, hud._bottom_plate]:
		if c != null and c.is_visible_in_tree():
			out.append(c.get_global_rect())
	if hud.ticker.is_visible_in_tree():
		out.append(hud.ticker.reserved_rect())
	return out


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
