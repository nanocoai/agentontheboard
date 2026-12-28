# SPDX-License-Identifier: Apache-2.0
extends Node
## Real classroom and garden casts, including an agent at a student desk.
const DEMO := "res://demo/school.json"
var _checks := 0
var _failed := 0


func _check(ok: bool, label: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: ", label)


func _ready() -> void:
	OfficeActions.local = true
	if FileAccess.file_exists(DEMO):
		await _exercise(false)
		await _exercise(true)
		for garden: bool in [false, true]:
			await _hosted(garden, true)
			await _hosted(garden, false)
	Feed.clear()
	print("test_desk_squishies: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed > 0 else 0)


## A new hosted class has no hand-picked seats. Its owner is the teacher and the first student is
## online ("around"), unlike the demo where the student is already busy with an assignment.
func _hosted(garden: bool, solo: bool) -> void:
	OfficeActions.local = false
	_check(Feed.load_file(DEMO) == OK, "hosted classroom data")
	var snap := Feed.snapshot.duplicate(true)
	if garden:
		snap.office.layout.ref = WorldTheme.GARDEN
	snap.office.features.idle_trips = false
	var teacher := String(snap.office.world.teacher)
	var student := String(snap.viewer.person)
	var me := teacher if solo else student
	snap.viewer.person = me
	var people := []
	for who: String in [teacher] if solo else [teacher, student]:
		var p: Dictionary = Feed.person(who).duplicate(true)
		p.erase("seat")
		people.append(p)
		snap.presence[who].state = "around"
	snap.people = people
	snap.shop.squishies.owned = [11.0]
	Feed.apply_snapshot(snap)
	var world := WorldTheme.instantiate(Feed.office()) as SchoolWorld
	world.live = true
	add_child(world)
	if not world.is_crowd_ready():
		await world.crowd_ready
	var crowd := world.crowd as SchoolCrowd
	var desks := crowd.desk_play
	var c := world.characters[me] as OfficeCharacter
	var end := Time.get_ticks_msec() + 12000
	while (c.dropping() or not c.act.is_empty()) and Time.get_ticks_msec() < end:
		await get_tree().process_frame
	_check(crowd._spot_id(teacher) == "teacher_desk", "the owner has the teacher's desk without a preset seat")
	_check(not desks._available(teacher), "a teacher is never selected for an automatic turn")
	if not solo:
		_check(crowd._spot_id(student) == "desk_1_1", "a lone student can use the first desk while online")
	_check(desks.invite(11) and desks.active.has(me), "the classroom owner or first student can show a toy")
	if desks.active.has(me):
		var prop: DeskToy = desks.active[me]
		desks.tick(0.85)
		_check(prop.toy.visible and prop.toy.global_position.y > (0.70 if solo else 0.315), "above the right desktop")
		desks.tick(12)
		_check(desks.active.is_empty() and c.act.is_empty(), "showing a toy finishes cleanly")
	_check(not desks.play_break(teacher), "a quiet beat never borrows a teacher's hands")
	world.queue_free()
	await get_tree().process_frame


func _exercise(garden: bool) -> void:
	_check(Feed.load_file(DEMO) == OK, "classroom data")
	var snap := Feed.snapshot.duplicate(true)
	if garden:
		snap.office.layout.ref = WorldTheme.GARDEN
	snap.office.features.idle_trips = false
	var bot := "ava"
	for person: Dictionary in snap.people:
		if person.id == bot:
			person.kind = "agent"
			snap.presence[bot].state = "working"
	Feed.apply_snapshot(snap)
	var me := OfficeActions.me()
	var world := WorldTheme.instantiate(Feed.office()) as SchoolWorld
	_check(world != null and world.garden == garden, "correct room")
	if world == null:
		return
	add_child(world)
	# Cached resources can make the room ready before add_child returns.
	if not world.is_crowd_ready():
		await world.crowd_ready
	var crowd := world.crowd as SchoolCrowd
	var desks := crowd.desk_play
	var end := Time.get_ticks_msec() + 15000
	while (not desks._available(me) or not desks._available(bot)) and Time.get_ticks_msec() < end:
		if desks.active.has(me) or desks.active.has(bot):
			desks.stop(me)
			desks.stop(bot)
		await get_tree().process_frame
	var shelf := Squishies.shelf()
	var before := int(Feed.score(me).coins)
	_check(desks._available(bot) and Feed.person(bot).kind == "agent", "the agent is at an active desk")
	_check(not desks._available(SchoolWorld.teacher()), "no teacher interruption")
	_check(not desks.invite(7) and not desks.invite(7, true), "no invite or sample for a locked design")
	var original := shelf.duplicate(true)
	var panel := ShopPanel.new()
	panel.setup("sample:mochi")
	add_child(panel)
	await get_tree().process_frame
	var shop := panel._shelf
	_check(shop != null and shop._sample == 0 and shop._classroom.visible, "local sample with a class button")
	shop.sync()
	_check(shop._selected == 0 and shop._slots[0].disabled and not shop._slots[0].selected, "sample leaves the locked slot alone")
	_check(shop._expanded and not shop._slots[1].visible, "direct example opens the large play area")
	shop._toggle_zoom()
	_check(not shop._expanded and shop._slots[1].visible and shop._selected == 0, "return to the shelf without losing the sample")
	shop._press()
	_check(shop._sample == -1 and shop._selected < 0 and shelf == original, "see packs is a preview")
	panel.queue_free()
	await get_tree().process_frame
	OfficeActions.local = false
	_check(not desks.invite(0, true), "never start a sample through a hosted shop")
	OfficeActions.local = true
	desks._break_in = 0
	desks._again.clear()
	crowd._beat(bot, world.characters[bot])
	_check(desks.active.has(bot), "a normal classroom beat can start a toy")
	if desks.active.has(bot):
		var prop: DeskToy = desks.active[bot]
		desks.tick(0.72)
		_check(prop.which in DeskSquishies.SAMPLES and prop.toy.visible and prop.actor.move == "desk", "agent borrows an example")
		_check(prop.toy.global_position.distance_to(prop.actor.to_global(DeskToy.CENTER)) < 0.087, "within hand reach")
		prop.press()
		desks.tick(0.18)
		_check(prop._pinch > 0.32, "desk squeeze responds to taps")
		crowd._react(bot, prop.actor, "hello")
		_check(not desks.active.has(bot) and not prop.toy.visible, "greeting interrupts the toy")
	_check(shelf == original and before == int(Feed.score(me).coins), "no spending or sample unlock")
	shelf.owned = [11.0]
	shelf.sealed = true
	_check(desks.invite(11), "bring a real owned toy while the next bag stays closed")
	_check(desks.active.has(me) and desks.active.size() <= DeskSquishies.LIMIT, "owner first and limited simultaneous props")
	if desks.active.has(me):
		var prop: DeskToy = desks.active[me]
		_check(prop.which == 11, "correct miniature")
		var actor := prop.actor
		actor.do_act("raisehand", 1.0)
		desks.tick(0.04)
		_check(not desks.active.has(me) and actor.act == "raisehand", "new action takes precedence")
		actor.stop_act()
		_check(desks.invite(11), "can play again")
		crowd.hold([me])
		_check(not desks.active.has(me) and not desks._available(me), "put away before walking")
		crowd.release([me])
	_check(shelf.owned == [11.0] and shelf.sealed and before == int(Feed.score(me).coins), "a real game preserves the unopened bag")
	shelf.owned.clear()
	Feed.changed.emit(PackedStringArray(["shop"]))
	_check(desks.shared == -1 and desks.active.is_empty(), "a change of viewer or shelf clears shared play")
	for person: String in world.characters:
		var c := world.characters[person] as OfficeCharacter
		if desks._available(person):
			desks._break_in = 0
			desks._again.clear()
			crowd._beat(person, c)
			var base := c.base_move
			desks.tick(DeskSquishies.TURN_SECONDS + 1)
			_check(desks.active.is_empty() and c.act.is_empty() and c.base_move == base, "returns to the class activity")
			break
	Feed.snapshot.office.features.shop = false
	_check(not desks.invite(1, true), "shop disabled")
	world.queue_free()
	await get_tree().process_frame
	await get_tree().process_frame
	_check(get_tree().get_first_node_in_group(DeskSquishies.GROUP) == null, "no session left over")
