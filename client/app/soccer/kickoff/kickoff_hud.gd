# SPDX-License-Identifier: Apache-2.0
class_name KickoffHud
extends KickoffInk
## The scoreboard, thumb controls, player pointer and game feedback all use screen coordinates.
## Only the pitch resolution is adaptive. At 4v4 the only permanent name we need is "YOU".

const Sheet := preload("res://app/soccer/kickoff/kickoff_sheet.gd")
var _art := Sheet.new()
var stage: KickoffStage
var motion: KickoffMotion
var link: KickoffSession
var names: Array[String] = []
var feedback := KickoffFeedback.new()
var help_time := 0.0
var by_controller := false
var hints := true
var extra_motion := true
var _trail: Array[Vector3] = []
var _last_time := -1.0
var _story_id := -1
var _story_until := -1
var _story := ""
var _star := -1
const MOVES := {"kickoff": "kicks off", "shoot": "shoots!", "pass": "passes", "steal": "wins the ball!", "dash": "breaks away", "tackle": "slides in", "save": "makes the save!"}


func _ready() -> void:
	setup_ink()
	_art.attach(self)
	extra_motion = not Layout.less_motion.call()


func fit(view: Vector2, mobile: bool, edges: Vector4) -> void:
	super(view, mobile, edges)
	stage.thumb_zones.clear()
	if touch:
		var centers := _centers()
		for i in 3:
			var r := _radius(i)
			stage.thumb_zones.append(centered(centers[i] * u, 2.0 * r * u, 2.0 * r * u))


func _centers() -> PackedVector2Array:
	return PackedVector2Array([
		Vector2(inset.position.x + (80 if tall else 89), inset.end.y - (96 if tall else 79)),
		inset.end - Vector2(167 if tall else 190, 73 if tall else 62),
		inset.end - Vector2(63 if tall else 73, 119 if tall else 99),
	])


func _radius(i: int) -> float:
	if i == 0:
		return 62.0
	if i == 1:
		return 42.0 if tall else 43.0
	return 50.0 if tall else 52.0


func _draw() -> void:
	if w < 1 or link == null or link.slot < 0 or motion.pos.size() < 8:
		return
	pad.areas.clear()
	var sim := link.sim
	var goal := sim.phase == "goal"
	shade(122.0 if small else 181.0, 230.0 if tall else (141.0 if small else 155.0))
	if not stage.spotlight:
		_ball_trail()
		if not link.watching:
			_indicators()
	_strip()
	if goal:
		_celebrate()
	elif link.watching and sim.phase != "over":
		_watch()
	elif sim.phase != "over":
		if sim.phase == "ready" or (help_time > 0.0 and hints) or feedback.message != "":
			_coach()
		if touch:
			_touch_controls()
		else:
			_keys()
	if link.slow():
		var top := inset.position.y + (105.0 if small else 119.0)
		var p := Vector2(cx, top)
		box(centered(p, 176, 38), GLASS, 19)
		label("Reconnecting…", p, 17, SUN)


func _robot(i: int) -> String:
	return names[i] if i >= 0 and i < names.size() and not names[i].is_empty() else KickoffNearby.ROBOTS[i]


## Follow the ball, hold a short caption long enough to read, then show the carrier's skill.
## All of this comes from the same simulation as touches and goals.
func _watch() -> void:
	var sim := link.sim
	if sim.phase == "ready":
		_story_id = -1
		_story_until = -1
	if _story_id != sim.event_id:
		_story_id = sim.event_id
		if sim.event_slot >= 0 and MOVES.has(sim.event_kind) and (sim.tick >= _story_until - 15 or sim.event_kind in ["save", "shoot"]):
			_star = sim.event_slot
			_story = _robot(_star) + " " + String(MOVES[sim.event_kind])
			_story_until = sim.tick + 66
	var current := sim.owner
	var headline := "Skill + a little luck" if link.all_robots else "Robot on for you"
	if _story_until > sim.tick and _star >= 0:
		current = _star
		headline = _story
	elif current >= 0:
		headline = _robot(current) + ("  ·  " + KickoffSim.specialty(current) if link.all_robots else " has the ball")
	elif sim.phase != "ready":
		headline = "Who's got it?"
	if sim.owner >= 0 and sim.phase == "play":
		var p := _at(motion.pos[sim.owner], 2.18) - Vector2(0, 16)
		p.x = clampf(p.x, inset.position.x + 39, inset.end.x - 39)
		if p.y > inset.position.y + 92 and p.y < inset.end.y - 87:
			var jersey := "name_blue" if sim.owner < 4 else "name_red"
			_art.stamp(self, jersey, p, Vector2.ONE)
			label(_robot(sim.owner), p + Vector2(5, 0), 14, WHITE, bold, 57)
	var span := minf(560.0, inset.size.x - 22)
	var high := 66.0 if small or tall else 79.0
	var mid := Vector2(cx, inset.end.y - high * .5 - (16 if small or tall else 23))
	var block := centered(mid, span, high)
	box(block, Color("6787ac"), 21)
	box(block.grow(-1.5), GLASS, 20)
	var btn := minf(span * .39, 172)
	var left := mid - Vector2(btn * .5, 0.0)
	var room := span - btn - 28.0
	var y := high * .16
	disc(left - Vector2(52, y), 4.0, MINT)
	label("WATCHING", left + Vector2(6, -y), 14, MINT, heavy, room - 17)
	label(headline, left + Vector2(0, y), 21 if small or tall else 24, WHITE, heavy, room)
	pill("take", Vector2(block.end.x - btn * .5 - 9, mid.y - 1.5), btn, high - 18, "Take control", SUN)


func _strip() -> void:
	var d := maxf(46.0 if small or tall else 55.0, 44.0 / u)
	var gap := 10.0 if small or tall else 18.0
	var y := inset.position.y + gap + d * .5
	var tv := inset.size.x - 2.0 * (d + gap + 7.0)
	var span := minf(256 if small else 323, tv)
	var high := 46.0 if small or tall else 58.0
	var p := Vector2(cx, y)
	_art.stamp(self, "score", p, Vector2(span / 323.0, high / 58.0))
	var width := minf(107.0, span * .355)
	var secs := ceili(link.sim.clock)
	var time := "%d:%02d" % [floori(secs / 60.0), secs % 60]
	label(time, p, 24 if small or tall else 29, WHITE if secs > 20 else SUN, heavy, width - 12)
	for i in 2:
		var s := -1.0 if i == 0 else 1.0
		var team := i if link.slot < 4 else 1 - i
		var radius := minf(0.35 * high, span * .073)
		var at := p + Vector2(s * (0.5 * span - radius - 8.0), 0)
		_art.stamp(self, "blue" if team == 0 else "red", at, Vector2.ONE * (radius / 20.0))
		var score_x := (at.x - radius * s + cx + width * .5 * s) * .5
		label(str(link.sim.score[team]), Vector2(score_x, y), 29 if tall or small else 35, WHITE, heavy)
	_top_button("pause", Vector2(inset.position.x + gap + d * .5, y), d)
	_top_button("sound", Vector2(inset.end.x - gap - d * .5, y), d)
	if link.online:
		var mini := small or tall
		var here := Vector2(cx, y + high * .5 + 13.0) if mini else Vector2(inset.position.x + d + gap + 63, y)
		box(centered(here, 82 if mini else 104, 22 if mini else 32), GLASS, 15)
		disc(here - Vector2(24 if mini else 29, 0), 4, SUN if link.slow() else MINT)
		label("%d / 8" % link.players(), here + Vector2(7, 0), 14 if mini else 18)


func _top_button(id: String, p: Vector2, d: float) -> void:
	var shift := _available(id, centered(p, d, d))
	var sprite := "mute" if id == "sound" and not Sfx.on else id
	_art.stamp(self, sprite, p + Vector2(0, shift), Vector2.ONE * (d / 48.0))


func _at(p: Vector2, height := 0.0) -> Vector2:
	return stage.screen(p, height) / u


func _ball_trail() -> void:
	var sim := link.sim
	var p := motion.ball
	var at := _at(p, motion.height + KickoffSquad.BALL_R)
	var radius := maxf(4.0, stage.pixels_per_metre() * KickoffSquad.BALL_R / u)
	if sim.phase != "play" or sim.owner >= 0 or not extra_motion or sim.ball_v.length_squared() < 100.0:
		_trail.clear()
	else:
		if link.now - _last_time > 0.014:
			_last_time = link.now
			_trail.push_front(Vector3(p.x, motion.height + KickoffSquad.BALL_R, p.y))
			if _trail.size() > 8:
				_trail.pop_back()
		var prev := at
		for i in _trail.size():
			var xyz := _trail[i]
			var a := _at(Vector2(xyz.x, xyz.z), xyz.y)
			var k := 1.0 - i / 8.0
			if i > 0 and prev.distance_to(a) < 70.0 and a.distance_to(at) > radius:
				draw_line(prev, a, Color(SUN, 0.6 * k), maxf(1, radius * 1.23 * k))
			prev = a
	# A ball in the air should read over either kit, or over the painted white centre line.
	_art.stamp(self, "ball", at, Vector2.ONE * ((radius + 2.8) / 16.6))


func _indicators() -> void:
	var id := link.slot
	var sim := link.sim
	if sim.phase == "goal" or sim.phase == "over":
		return
	var px := stage.pixels_per_metre() / u
	var p := _at(motion.pos[id], 2.13)
	var top := inset.position.y + (85 if small or tall else 98)
	var at := p - Vector2(0, 21.0 + px * 0.18)
	if absf(at.x - cx) < 174.0 and at.y < top:
		at = _at(motion.pos[id]) + Vector2(0.0, px + 21.0)
	var below := at.y > p.y
	at.x = clampf(at.x, inset.position.x + 31.0, inset.end.x - 31.0)
	at.y = clampf(at.y, inset.position.y + 17, inset.end.y - 17)
	var wh := Vector2(49, 21) if small or tall else Vector2(60, 25)
	var mine := centered(at, wh.x, wh.y)
	_art.stamp(self, "below" if below else "above", at, wh / Vector2(60, 25))
	var occupied: Array[Rect2] = [mine.grow(7), centered(_at(motion.ball, motion.height + .4), 35, 35)]
	if link.online:
		# Don't put a name on a friend's face when two robots meet.
		for other in 8:
			occupied.append(centered(_at(motion.pos[other], 1.14), px * 1.16, px * 1.08))
	for i in 8:
		if i == id or link.slots[i] == "":
			continue
		var loc := _at(motion.pos[i], 2.1) - Vector2(0, 9.0 + px * .14)
		var name_plate := centered(loc, 76 if not tall else 64, 21)
		if loc.y < top or loc.y > inset.end.y - 69 or not inset.encloses(name_plate):
			continue
		var free := true
		for drawn in occupied:
			if drawn.intersects(name_plate):
				free = false
				break
		if free:
			occupied.append(name_plate)
			var asking := sim.calling(i) and (i >> 2) == (id >> 2)
			var plaque := "name_blue" if i < 4 else "name_red"
			_art.stamp(self, "callout" if asking else plaque, loc, Vector2(name_plate.size.x / 76, 1))
			if not asking:
				label(names[i], loc + Vector2(5, 0), 14, WHITE, bold, name_plate.size.x - 19)
	if sim.owner == id and sim.phase == "play":
		var who := sim.pass_target(id, stage.world_move(pad.direction()))
		if who >= 0 and who != id:
			var foot := _at(motion.pos[who])
			var r := maxf(10.0, 0.95 * px)
			_art.stamp(self, "receiver", foot, Vector2.ONE * r / 30.0)
		var end := (sim.aim(id, stage.world_move(pad.direction())) - motion.ball).normalized()
		var line := _at(motion.ball + end * 1.45, motion.height + .35)
		var dir := (line - _at(motion.ball, motion.height + .35)).normalized()
		draw_set_transform(line, dir.angle())
		_art.stamp(self, "aim", Vector2.ZERO, Vector2.ONE * clampf(px * .038, .74, 1.10))
		draw_set_transform_matrix(Transform2D.IDENTITY)
	elif sim.owner != -1 and (sim.owner < 4) == (id < 4):
		var foot := _at(motion.pos[sim.owner])
		disc(foot + Vector2(0, 0.94 * px), 3, SUN)


func _coach() -> void:
	if link.slow():
		return
	var y := inset.position.y + (91 if small or tall else 120) + (19 if link.online and (tall or small) else 0)
	var p := Vector2(cx, y)
	if feedback.message != "":
		var badge_rect := centered(p, 172, 36)
		# Leave the view clear when play reaches the top of a phone.
		if badge_rect.grow(24).has_point(_at(motion.ball, motion.height + .35)) \
				or badge_rect.grow(44).has_point(_at(motion.pos[link.slot], 1.4)):
			return
		box(badge_rect, GLASS, 18)
		star(p - Vector2(64, 0), 10, SUN, .11)
		label(feedback.message, p + Vector2(10, 0), 18, MINT, heavy, 120)
	elif link.slot % 4 == 3 and help_time > 0.0:
		box(centered(p, 280, 34), GLASS, 17)
		label("Keeper! Stay in goal to block shots.", p, 15, WHITE, bold, 260)
	else:
		_art.stamp(self, "up" if tall else "right", p)


func _caption() -> Array[String]:
	var i := link.slot
	var owner := link.sim.owner
	if owner == i:
		return ["Pass", "Shoot"]
	var friendly := owner >= 0 and (owner >> 2) == (i >> 2)
	if friendly:
		return ["Call", "Dash"]
	return ["Dash", "Shoot" if link.sim.can_first_time_shot(i) else "Tackle"]


func _keys() -> void:
	var words := _caption()
	var y := inset.end.y - 43
	var at := Vector2(inset.position.x + 122, y)
	box(centered(at, 206, 49), GLASS, 18)
	label("Left stick" if by_controller else "W A S D", at - Vector2(40,0), 18, MINT, heavy)
	label("Move", at + Vector2(51,0), 19)
	var x := inset.end.x - 18
	for j in 2:
		var i := 1 - j
		var wide := 134 if i == 0 else 178
		var p := Vector2(x - wide * .5, y)
		var key := (["X","A"] if by_controller else ["Z","Space"])[i] as String
		var rect := centered(p, wide, 52)
		var id := "pass" if i == 0 else "shoot"
		pad.areas[id] = rect
		var shift := Vector2(0, 2.5 if pad.flash_time[i] > 0.0 else 0.0)
		box(Rect2(rect.position + Vector2(0, 4), rect.size), DEEP, 17)
		box(Rect2(rect.position + shift, rect.size), MINT if i == 0 else SUN, 17)
		var kw := 35 if key.length() == 1 else 67
		box(centered(p + Vector2(-wide * .5 + 10 + kw*.5, 0) + shift, kw, 33), NAVY, 10)
		label(key, p + Vector2(-wide * .5 + 10 + kw*.5, 0) + shift, 17, WHITE, heavy)
		label(words[i], p + Vector2(kw * .5 + 2.5, 0) + shift, 20, NAVY, heavy)
		x -= wide + 12.0


func _touch_controls() -> void:
	var centers := _centers()
	var stick := centers[0]
	var r := _radius(0)
	pad.stick_at = stick
	pad.reach = r
	_art.stamp(self, "base", stick)
	var knob := stick + pad.direction() * r * .60
	_art.stamp(self, "knob", knob)
	var words := _caption()
	for i in 2:
		var cooldown := 0.0
		if words[i] == "Dash":
			cooldown = link.sim.dash_cooldown(link.slot) / KickoffSim.DASH_CD
		elif words[i] == "Tackle":
			cooldown = link.sim.tackle_cooldown(link.slot) / KickoffSim.TACKLE_CD
		_action_button(centers[i + 1], _radius(i + 1), i, words[i], cooldown)


func _action_button(at: Vector2, r: float, i: int, words: String, cooldown: float) -> void:
	var id := "pass" if i == 0 else "shoot"
	pad.areas[id] = centered(at, r * 2, r * 2)
	var down := pad.flash_time[i] > 0.0
	var p := at + Vector2(0, 3 if down else 0)
	var scale_by := r / (43.0 if i == 0 else 52.0)
	if pad.focus == id:
		stroke(at, r + 6, WHITE, 2.0)
	_art.stamp(self, "Run" if i == 1 and words == "Dash" else words, p, Vector2.ONE * scale_by)
	if cooldown > 0.0:
		draw_arc(p, r-4, -PI*.5, TAU*cooldown-PI*.5, 36, Color(NAVY,0.69), 4.0, true)


func _celebrate() -> void:
	var sim := link.sim
	var side := sim.scorer >> 2
	var sec := KickoffSim.GOAL_S - sim.pause_left
	var pt := 56.0 if tall or small else 88.0
	if extra_motion:
		pt *= 1.0 + sin(clampf(sec * 7.0, 0, PI)) * 0.14
	var center := Vector2(cx, cy - pt*.26)
	if stage.spotlight:
		pt = 51.0 if small else (64.0 if tall else 84.0)
		center.y = inset.position.y + maxf(109.0, inset.size.y * (0.275 if tall else 0.23))
	var ink := Color("6dc5ff") if side == 0 else Color("ff8195")
	if extra_motion:
		var confetti := PackedVector2Array()
		var colors := PackedColorArray()
		for i in 46:
			var progress := clampf((sec - (i%6) * .036) / 1.49, 0.0, 1.0)
			if progress <= 0.0 or progress >= 1.0:
				continue
			var x := (1.0 - pow(1.0 - progress, 2.0)) * (0.1 + fmod(0.147*i,0.49))
			var y := .78 - progress*(1.9 + (i%9)*0.20) + progress*progress*3.1
			var pos := Vector2(w * (x if i%2 == 0 else 1.0-x), h*y)
			var color: Color = [MINT, WHITE, SUN, ink][i%4]
			confetti.append(pos)
			confetti.append(pos + Vector2(9,1).rotated(sec*9.0 + i))
			colors.append(color)
		if not colors.is_empty():
			draw_multiline_colors(confetti, colors, 4.0)
	label("GOAL!", center + Vector2(0, 5), pt, ink, heavy, w * .85, 10)
	label("GOAL!", center, pt, WHITE, heavy, w * .85, 6)
	var who := "Blue scored!" if side == 0 else "Red scored!"
	if link.watching and sim.scorer >= 0:
		who = _robot(sim.scorer) + " scored!"
	elif sim.scorer == link.slot:
		who = "You scored!"
	elif sim.scorer >= 0 and not names[sim.scorer].is_empty():
		who = names[sim.scorer] + " scored!"
	var chip := center + Vector2(0, pt * .7 + 22)
	if stage.spotlight:
		chip.y = inset.position.y + inset.size.y * (0.79 if tall else 0.871)
	box(centered(chip, 245, 42), NAVY, 21)
	label(who, chip, 22, ink, heavy, 220)
