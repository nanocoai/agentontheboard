# SPDX-License-Identifier: Apache-2.0
class_name KickoffMenu
extends KickoffInk
## The start, teams and short between-play choices. All buttons use the same pointer and key path.
## An offline visit never claims other people are present or joins a room without being asked.

var screen := "loading"
var primary := ""
var connected_world := false
var local_only := false  # The small native playtest has two pitches and no sign-in.
var can_join := false
var by_invite := false
var summit := false
var link: KickoffSession
var feedback: KickoffFeedback
var names: Array[String] = []
var progress := 0.0
var return_text := "Back to club"
var problem := ""
var by_controller := false
var nearby: KickoffNearby
var digits := ""


func _ready() -> void:
	setup_ink()


func _draw() -> void:
	if w < 1:
		return
	pad.areas.clear()
	primary = ""
	if screen == "loading":
		draw_rect(Rect2(Vector2.ZERO, size), DEEP)
		_title(Vector2(cx, cy - 54.0), 41.0 if tall else 70.0)
		var bar := centered(Vector2(cx, cy + 32), minf(w * 0.59, 338), 9)
		box(bar, Color("304261"), 5)
		bar.size.x *= clampf(progress, 0.05, 1.0)
		box(bar, MINT, 5)
		label("Warming up…", Vector2(cx, cy + 75), 20, PALE)
	else:
		match screen:
			"welcome": _home()
			"friends_choice", "knock", "near_error": _near_card()
			"digits": _number_pad()
			"joining", "room": _lobby()
			"help": _guide()
			"over": _results()
			"teams", "friends", "error", "pause": _card()
	var d := maxf(48.0 if small or tall else 55.0, 44.0 / u)
	var edge := 12.0 if small or tall else 19.0
	var left := inset.position + Vector2.ONE * (edge + d * 0.5)
	if local_only and screen == "welcome":
		var width := minf(inset.size.x - d * 2 - edge * 2 - 20, 167.0)
		var at := left + Vector2((width - d) * .5, 0.0)
		pill("pitch", at, width, d, "Day stadium" if summit else "Night stadium")
		icon("help", Vector2(inset.end.x - edge - d * 1.5 - 8, left.y), d)
	else:
		icon("back", left, d)
		if screen in ["welcome", "room"]:
			icon("help", left + Vector2(d + 8.0, 0.0), d)
	icon("sound", Vector2(inset.end.x - edge - d * 0.5, left.y), d)


func _title(center: Vector2, height: float) -> void:
	var pt := mini(roundi(height), floori((inset.size.x * 0.79) / heavy.get_string_size("KICKOFF!", HORIZONTAL_ALIGNMENT_LEFT, -1, 100).x * 100.0))
	var span := heavy.get_string_size("KICKOFF!", HORIZONTAL_ALIGNMENT_LEFT, -1, pt).x
	var half := span * 0.5
	draw_set_transform_matrix(Transform2D(0.0, Vector2.ONE, 0.126, center))
	var border := maxi(5, roundi(pt * .11))
	label("KICKOFF!", Vector2(0, pt * .09), pt, Color("2056cf"), heavy, 0, border + 3)
	label("KICKOFF!", Vector2.ZERO, pt, WHITE, heavy, 0, border)
	for s: float in [-1, 1]:
		var start := half + pt * .23
		star(Vector2(s*(start+.03*pt), -.08*pt), .183*pt, SUN, .13, 4)
		star(Vector2(s*(start+.25*pt), .14*pt), .101*pt, MINT, .02, 4)
	draw_set_transform_matrix(Transform2D.IDENTITY)


func _home() -> void:
	var s := inset.size
	var y := inset.position.y
	var foot := inset.end.y
	var short := small and s.y < 488
	shade(h * (0.53 if tall else 0.42), h * (0.49 if tall else 0.41))
	var top := y + (s.y * 0.212 if tall else (0.183 if short else 0.163) * s.y)
	var title_size := 59.0 if tall else (63.0 if short else 99.0)
	var where := "SUMMIT STADIUM" if summit else "SOCCER STADIUM"
	if not short:
		var chip := Vector2(cx, top - (54.0 if tall else 65.0))
		box(centered(chip, 207.0, 30.0), NAVY, 15.0)
		label(where + "    4v4", chip, 14, MINT, heavy)
	_title(Vector2(cx, top), title_size)
	var line := "3 minutes   •   First to 5 goals"
	var high := 57.0 if tall else (55.0 if short else 69.0)
	var row := foot - (maxf(60, s.y * 0.126) if tall else (52.0 if short else 84.0))
	if tall:
		row = foot - 111
	label(line, Vector2(cx, row - high * 0.5 - (20 if short else 29)), 18 if short else 21, WHITE, bold, s.x - 26.0, 5)
	var gap := 11.0 if tall else 15.0
	var full := minf(s.x - 26.0, 477 if short else 565)
	if not tall:
		var width := minf((s.x - 36.0 - gap * 2.0) / 3.0, 204 if short else 240)
		primary = "together" if can_join else "solo"
		pill(primary, Vector2(cx - width - gap, row), width, high, "Play together" if can_join else "Play now", SUN, true)
		pill("solo" if can_join else "together", Vector2(cx, row), width, high, "Play solo" if can_join else "Friends")
		pill("watch", Vector2(cx + width + gap, row), width, high, "Skip & watch")
		return
	var first := (full - gap) * (0.55 if can_join else 0.52)
	var second := full - gap - first
	primary = "together" if can_join else "solo"
	pill(primary, Vector2(cx - (second + gap) * 0.5, row), first, high, "Play together" if can_join else "Play now", SUN, true)
	pill("solo" if can_join else "together", Vector2(cx + (first + gap) * 0.5, row), second, high, "Play solo" if can_join else "Friends")
	pill("watch", Vector2(cx, row + 65), minf(244, full), 49, "Skip & watch")


func _lobby() -> void:
	shade(h * 0.51, h * 0.52)
	var center := Vector2(cx, inset.position.y + (124 if tall else (60 if small else 99)))
	if screen == "joining":
		box(centered(center, 315, 62), GLASS, 30)
		label("Reconnecting…" if not link.room.is_empty() else "Joining the game…", center, 24)
		return
	var host := link.is_captain()
	if nearby != null and host and nearby.ticket() != 0:
		_admit(nearby.ticket())
		return
	var title := "%d of 8 players" % link.players()
	if link.players() == 1:
		title = "You're first!"
	if nearby != null and host:
		title = KickoffNearby.display_code(nearby.code)
	if by_invite:
		var width := minf(266, inset.size.x - (24.0 if tall else 258.0))
		pill("invite", center, width, 51 if small or tall else 63, "Invite friends", MINT)
	else:
		label(title, center, 30 if tall or small else 43, WHITE, heavy, inset.size.x * .66, 7)
	var sub := "Robots fill empty spots" if host else "Waiting for %s to start" % _name(link.captain)
	if link.players() == 8 and host:
		sub = "All eight players are ready!"
	elif nearby != null and host:
		sub = "Share this code  ·  %d / 8 ready" % link.players()
	elif nearby != null:
		sub = "Waiting for your host to start"
	var sub_y := 38 if tall or small else 55
	var pt := 19 if tall or small else 23
	if by_invite:
		if link.players() == 8 and host:
			sub = "4 vs 4  ·  Both teams are ready!"
		else:
			sub = "%d / 8 ready  ·  " % link.players() + sub
		sub_y += 14
		# Keep the moving stadium signs out of the roster text.
		var tag_w := minf(inset.size.x - 18.0, bold.get_string_size(sub, HORIZONTAL_ALIGNMENT_LEFT, -1, pt).x + 28.0)
		box(centered(center + Vector2(0, sub_y), tag_w, pt + 14), GLASS, 19)
	label(sub, center + Vector2(0, sub_y), pt, WHITE, bold, inset.size.x - 38, 5)
	var row := inset.end.y - (57 if small else 73)
	# Leave room below the hint on phones that draw a gesture bar over the browser.
	if by_invite and tall and host:
		row -= 16
	var span := minf(inset.size.x - 18, 724)
	var gap := 8 if tall else 15
	var team_w := (span - gap) * 0.5
	var mid := row - (82 if small else (129 if tall else 123))
	for team in 2:
		var p := Vector2(cx + (team * 2 - 1) * (team_w + gap) * .5, mid)
		var ht := 68.0 if small else 131.0
		var panel := centered(p, team_w, ht)
		box(panel, Color("4398fa") if team == 0 else Color("f65b78"), 18)
		box(panel.grow(-1.7), NAVY, 16)
		var head := p + Vector2(0, -ht * 0.5 + 21)
		var my_team := link.slot >> 2 == team
		var text := "Blue" if team == 0 else "Red"
		if by_invite:
			var count := 0
			for i in 4:
				if link.slots[team * 4 + i] != "":
					count += 1
			text += "   %d / 4" % count
		elif my_team:
			text += " • You"
		var ta := bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x
		badge(head - Vector2(ta * .5 + 6, 0), team, 12)
		label(text, head + Vector2(13, 0), 17, MINT if my_team else WHITE)
		if small:
			var words := PackedStringArray()
			for i in 4:
				var slot := team * 4 + i
				if by_invite:
					words.append("You" if link.slot == slot else KickoffNearby.ROBOTS[slot])
				else:
					words.append(_role(slot))
			label("   ".join(words), p + Vector2(0, 12), 16, PALE, medium, team_w - 25)
		else:
			for i in 4:
				var slot := team * 4 + i
				var color := DIM if link.slots[slot] == "" else (MINT if slot == link.slot else WHITE)
				var spot := head + Vector2(0, 27 + i*21)
				if by_invite:
					var role: String = ["Striker", "Wing", "Passer", "Keeper"][i]
					var taken: bool = link.slots[slot] != ""
					var who: String = _name(slot) if taken else KickoffNearby.ROBOTS[slot]
					if taken:
						disc(Vector2(panel.position.x + 13, spot.y), 3.3, MINT)
					label(who + " · " + role, spot, 15, color, bold if taken else medium, team_w - 34)
				else:
					label(_role(slot), spot, 16, color, bold, team_w - 20)
	if host:
		primary = "start"
		var wide := minf(248.0, team_w)
		var offset := (wide + gap) * .5
		pill(primary, Vector2(cx - offset, row), wide, 56, "Start match", SUN, wide >= 210)
		pill("watch", Vector2(cx + offset, row), wide, 56, "Skip & watch")
		if not small:
			label("Skip lets the robots play with skill and luck.", Vector2(cx, row + 53), 15, PALE, medium, span - 12, 3)
	else:
		pill("cancel", Vector2(cx, row), 166, 54, "Leave")


func _role(slot: int) -> String:
	var label := _name(slot)
	return label + " · Keeper" if slot % 4 == 3 else label


func _name(i: int) -> String:
	if i == link.slot:
		if by_invite and i >= 0 and i < names.size() and names[i] != "":
			return "You (" + names[i] + ")"
		return "You"
	return names[i] if i >= 0 and i < names.size() and not names[i].is_empty() else "Robot"


func _base(height: float) -> Rect2:
	draw_rect(Rect2(Vector2.ZERO, size), Color("061128a0"))
	var width := minf(inset.size.x - 26, 532 if small else 545)
	var r := centered(Vector2(cx, cy + (10.0 if small else 0.0)), width, minf(height, inset.size.y - 36))
	box(Rect2(r.position + Vector2(0, 6), r.size), SHADOW, 30)
	box(r, Color("627bb0"), 30)
	box(r.grow(-1.6), Color("101e3c"), 29)
	return r


func _card() -> void:
	var r := _base(345 if small else 399)
	var title := ""
	var a := ""
	var b := ""
	var first := ""
	var other := "cancel"
	var second := "Back"
	var line := r.size.x - 40
	match screen:
		"teams":
			title = "Pick a team"
			a = "Everyone in this stadium plays together."
			b = "Robots fill any empty spots."
			first = "Pick for me"
			primary = "auto"
		"friends":
			title = "Play together"
			a = "Choose the same soccer club"
			b = "on each device, then pick your team."
			if connected_world:
				a = "Sign in as a player in this club"
				b = "to join your friends on the field."
				primary = "okay"
				first = "Got it"
			else:
				primary = "connect"
				first = "Connect"
		"error":
			title = "Can't join yet"
			first = "Try again"
			primary = "retry"
			second = "Play solo"
			other = "solo"
			match problem:
				"full":
					title = "All spots taken"
					a = "Eight friends are playing."
					b = "Try again when a spot opens."
				"duplicate":
					a = "Your player is already on the field."
					b = "Leave on the other device first."
				"disabled":
					title = "Solo games only"
					a = "This club has shared matches off."
					b = "You can still play with robots."
					primary = "solo"
					first = "Play solo"
					other = "cancel"
					second = "Back"
				"forbidden":
					a = "Sign in as a player in this club."
					b = "You can still play solo."
				_:
					a = "Check your connection and club."
					b = "This stadium needs live 4v4 support."
			if by_invite:
				first = "Back to kickoff"
				if problem == "forbidden":
					a = "This invite is no longer active."
					b = "Ask for a new match link."
				elif problem not in ["full", "duplicate"]:
					a = "The stadium lost your connection."
					b = "Try opening your invite again."
		"pause":
			title = "Game on" if link.online else "Time out"
			a = "The match keeps going." if link.online else "Ready to get back on the field?"
			b = "Your robot will help while you wait." if link.online else "The clock is paused."
			if link.watching:
				a = "Your robot is playing for you."
				b = "Good moves and a bit of luck decide the score."
			first = "Keep watching" if link.watching else "Resume"
			primary = "resume"
			second = "Leave match"
			other = "leave"
		_: return
	label(title, Vector2(cx, r.position.y + r.size.y*.165), 35 if small or tall else 42, WHITE, heavy, line)
	label(a, Vector2(cx, r.position.y + r.size.y*.331), 21, WHITE, bold, line)
	label(b, Vector2(cx, r.position.y + r.size.y*.428), 19, PALE, medium, line)
	var high := minf(r.size.y * .154, 60.0)
	if screen == "pause":
		var width := minf(line * .5 - 5, 206)
		var left := cx - width * .5 - 5
		var right := cx + width * .5 + 5
		var top := r.position.y + r.size.y*.634
		var low := r.position.y + r.size.y*.83
		var take := link.watching
		pill(primary, Vector2(left, top), width, high, first, SUN)
		pill("take" if take else "watch", Vector2(right, top), width, high, "Take control" if take else "Skip & watch")
		if by_invite and link.online:
			pill("invite", Vector2(left, low), width, high, "Invite friends")
			pill(other, Vector2(right, low), width, high, second)
		else:
			pill(other, Vector2(cx, low), minf(line, 302), high, second)
		var d := maxf(48.0, 44.0/u)
		icon("help", Vector2(cx, maxf(inset.position.y + .5 * d, r.position.y)), d)
		return
	pill(primary, Vector2(cx, r.position.y + r.size.y*.634), minf(line, 302), high, first, SUN, primary != "okay")
	var y := r.position.y + r.size.y*.83
	if screen == "teams":
		var width := minf(line * .47, 145)
		pill("blue", Vector2(cx-width*.5-6, y), width, high, "Blue", Color("1164c6"))
		pill("red", Vector2(cx+width*.5+6, y), width, high, "Red", Color("c82748"))
	elif primary != "okay":
		pill(other, Vector2(cx, y), minf(line, 302), high, second)


## Always put the viewer's team on the same side as the in-game score strip.
func _results() -> void:
	shade(h * .46, h * .48)
	var score := link.sim.score
	var side := link.slot >> 2
	var diff: int = score[side] - score[1 - side]
	var won := "Blue wins!" if score[0] > score[1] else "Red wins!"
	var title := "It's a draw!" if diff == 0 else ("You won!" if diff > 0 and not link.watching else won)
	var top := inset.position.y
	var foot := inset.end.y
	var span := minf(544, inset.size.x - 24)
	var at := Vector2(cx, top + (119.0 if tall else (42.0 if small else 70.0)))
	var pt := 43.0 if tall else (41.0 if small else 62.0)
	label(title, at + Vector2(0, 4), pt, Color("2166e8"), heavy, span - 48, 10)
	label(title, at, pt, WHITE, heavy, span - 48, 5)
	for sign_x: float in [-1, 1]:
		star(at + Vector2(sign_x * (span - 15) * .47, 0), pt * .26, SUN, sign_x * .11, 4)
	var mid := at + Vector2(0, 72 if tall else (53 if small else 80))
	var r := 19.0 if small else 24.0
	var wide := 230 if small else 266
	box(centered(mid, wide, 2*r + 14), GLASS, r+7)
	badge(mid - Vector2(wide*.5 - r - 8, 0), side, r)
	badge(mid + Vector2(wide*.5 - r - 8, 0), 1 - side, r)
	label("%d  –  %d" % [score[side], score[1 - side]], mid, 32 if small else 41, WHITE, heavy)
	var high := 55 if tall or small else 65
	var row := foot - (116.0 if tall else (51.0 if small else 78.0))
	var caption := "Skill and a little luck" if link.watching and link.all_robots else "Great team play!"
	if not link.watching and feedback != null and not feedback.highlight.is_empty():
		caption = feedback.highlight
	if not link.is_captain():
		caption = "Waiting for %s to start again" % _name(link.captain)
	if tall or not small or not link.is_captain():
		label(caption, Vector2(cx, row - high * .5 - 31), 21, MINT, bold, span - 10, 5)
	if link.is_captain():
		primary = "start"
		var width := (span - 12) * .5 if tall else minf(221, (inset.size.x - 54) / 3.0)
		var first := cx - (width + 12) * (.5 if tall else 1.0)
		pill("start", Vector2(first, row), width, high, "Play again", SUN)
		pill("watch", Vector2(first + width + 12, row), width, high, "Skip & watch")
		if tall:
			pill("leave", Vector2(cx, row + 65), minf(span, 230), 49, return_text)
		else:
			pill("leave", Vector2(cx + width + 12, row), width, high, return_text)
	else:
		pill("leave", Vector2(cx, row), minf(span, 230), high, return_text)


func _guide() -> void:
	var r := _base(372 if small else 491)
	var left := r.position.x + 23.0
	var width := r.size.x - 46.0
	label("How to play", Vector2(cx, r.position.y + r.size.y * .116), 31 if small else 36, WHITE, heavy)
	var pass_key := "X" if by_controller else ("Pass" if touch else "Z")
	var shot_key := "A" if by_controller else ("Shoot" if touch else "Space")
	var move_tip := "Drag the stick or tap the grass." if touch else "Arrows, WASD or click the grass."
	var rows := [
		["Move", "Use the left stick or arrows." if by_controller else move_tip],
		["Pass  ·  " + pass_key if pass_key != "Pass" else "Pass", "Call asks a friend for the ball."],
		["Shoot  ·  " + shot_key if shot_key != "Shoot" else "Shoot", "Your robot helps you aim."],
		["Dash and tackle", "Run faster or steal the ball."],
	]
	for i in rows.size():
		var p := Vector2(left + 22, r.position.y + r.size.y * (.240 + i * .154))
		var ink: Color = [BLUE, MINT, SUN, RED][i]
		disc(p, 22, ink)
		if i == 0:
			disc(p, 10, WHITE)
			stroke(p, 15, WHITE, 1)
		elif i == 1:
			chevron(p + Vector2(-4, 0), Vector2.RIGHT, 8, NAVY, 3.2)
			chevron(p + Vector2(5, 0), Vector2.RIGHT, 8, NAVY, 3.2)
		elif i == 2:
			soccer_ball(p, 14, NAVY, WHITE)
		else:
			bolt(p, 15, WHITE)
		var x := left + 63
		var words: Array = rows[i]
		var tw := bold.get_string_size(words[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 21).x
		label(words[0], Vector2(x + tw * .5, p.y - 10), 21, WHITE, bold)
		var size_pt := mini(19, floori((width - 63) * 19 / medium.get_string_size(words[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x))
		var dw := medium.get_string_size(words[1], HORIZONTAL_ALIGNMENT_LEFT, -1, size_pt).x
		label(words[1], Vector2(x + dw * .5, p.y + 13), size_pt, PALE, medium)
	primary = "okay"
	pill("okay", Vector2(cx, r.position.y + r.size.y * .869), minf(224, width), 52, "Got it", MINT)


## No text chat or player names. The code only exists until the lobby closes.
func _near_card() -> void:
	var r := _base(355 if small else 423)
	var y := r.position.y
	var width := minf(r.size.x - 38, 310)
	var high := 54 if small else 60
	var line := r.size.x - 39
	var title := "Play with friends"
	var a := "Connect to the same home Wi-Fi."
	var b := "One player hosts a game."
	if screen == "knock":
		title = "Joining…"
		a = "Finding your game on Wi-Fi."
		b = "Keep both games open."
		if nearby != null and nearby.ticket() > 0:
			title = "Show your host"
			a = "Ask them to check this number."
			b = ""
	elif screen == "near_error":
		title = "Can't join yet"
		a = "Check the code and your Wi-Fi."
		b = "Join before the game starts."
		match problem:
			"busy", "wifi":
				title = "Check your Wi-Fi"
				a = "Use the same home network."
				b = "Allow local network access."
			"expired":
				title = "Time for a new code"
				a = "The lobby closed after 5 minutes."
				b = "Host again for a fresh code."
			"ended":
				title = "Game closed"
				a = "The host left or Wi-Fi stopped."
				b = "Your friends can start a new game."
	label(title, Vector2(cx, y + r.size.y * .145), 36 if not small else 30, WHITE, heavy, line)
	label(a, Vector2(cx, y + r.size.y * .278), 20, WHITE, bold, line)
	label(b, Vector2(cx, y + r.size.y * .36), 18, PALE, medium, line)
	if screen == "friends_choice":
		# No Enter shortcut here. Hosting is always an explicit choice.
		pill("host", Vector2(cx, y + r.size.y * .515), width, high, "Host a game", SUN, true)
		pill("digits", Vector2(cx, y + r.size.y * .698), width, high, "Join with code", MINT)
		pill("cancel" if local_only else "club", Vector2(cx, y + r.size.y * .876), width, high, "Back" if local_only else "Shared club")
	else:
		if screen == "knock" and nearby != null and nearby.ticket() > 0:
			label(str(nearby.ticket()), Vector2(cx, y + r.size.y * .531), 72, SUN, heavy, line)
		elif screen == "near_error":
			pill("digits", Vector2(cx, y + r.size.y * .604), width, high, "Enter code", SUN)
		pill("cancel", Vector2(cx, y + r.size.y * .817), width, high, "Back")


func _admit(n: int) -> void:
	var r := _base(315 if small else 373)
	var y := r.position.y
	var line := r.size.x - 38
	label("Check their number", Vector2(cx, y + r.size.y * .174), 31, WHITE, heavy, line)
	label(str(n), Vector2(cx, y + r.size.y * .38), 65, SUN, heavy)
	label("Only let in a friend showing this number.", Vector2(cx, y + r.size.y * .592), 18, PALE, bold, line)
	var width := minf(175.0, (line - 14) * .5)
	var at := Vector2(cx, y + r.size.y * .804)
	pill("no_%d" % n, at - Vector2(width * .5 + 7, 0), width, 57, "No")
	pill("yes_%d" % n, at + Vector2(width * .5 + 7, 0), width, 57, "Let in", MINT)


func _number_pad() -> void:
	var r := _base(368 if small else 502)
	var y := r.position.y
	var center := cx - (r.size.x * .243 if small else 0.0)
	var line := r.size.x * (.42 if small else .86)
	label("Join with code", Vector2(center, y + r.size.y * (.266 if small else .105)), 30, WHITE, heavy, line)
	label("Ask your host for 9 digits.", Vector2(center, y + r.size.y * (.388 if small else .20)), 18, PALE, medium, line)
	label(KickoffNearby.display_code(digits), Vector2(center, y + r.size.y * (.595 if small else .318)), 35, SUN, heavy, line)
	var pad_center := cx + (r.size.x * .22 if small else 0.0)
	var width := (r.size.x * .45 if small else minf(335, r.size.x * .79)) / 3
	var gap := r.size.y * (.206 if small else .143)
	var start := y + r.size.y * (.194 if small else .477)
	var high := minf(60.0, gap - 9.0)
	for i in 12:
		var p := Vector2(pad_center + (i % 3 - 1) * width, start + floorf(i / 3.0) * gap)
		if i == 9:
			pill("erase", p, width - 8, high, "Undo")
		elif i == 11:
			if digits.length() == 9:
				pill("join", p, width - 8, high, "Join", SUN)
				primary = "join"
			else:
				box(centered(p, width - 8, high), GLASS, 24)
				label("Join", p, 20, DIM, bold, width-23)
		else:
			var digit := str(0 if i == 10 else i + 1)
			pill("key_" + digit, p, width - 8, high, digit)
