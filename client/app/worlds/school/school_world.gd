# SPDX-License-Identifier: Apache-2.0
class_name SchoolWorld
extends SportWorld
## The school (docs/worlds.md): a classroom for a class of children and their teacher, from the school pack's layout
## `classroom` (packs/school). The classroom itself (three groups of four desks, the teacher's desk, the whiteboard, the
## star chart, the reading corner, the art corner, the bunny's hutch, the music corner, the rug, the garden outside the
## windows, and its baked light for the day and the evening) is the pack's floor scene; this adds what changes:
##   the whiteboard and the star chart (SchoolBoard): today's tasks from the feed with the day's date, and the
##   children's names on the chart;
##   the class's life (SchoolCrowd): the children at their desks, in the reading corner, by the bunny, on the rug, at
##   the craft table and at the keyboard, and the teacher at her desk.
## A click on the whiteboard opens the board, a click on the treasure chest the shop (the layout's rooms "board" and
## "shop", as in every world). The children and the teacher are the classmates (Classmates: each child's student by the
## order the children joined, the feed's; the teacher for the person the world names); without the classmates pack, the
## athletes pack's robots stand in, in school clothes (school_kit).
##   --world=school           the school's demo (res://demo/school.json)
##   --view=desks             start in a view: overview, desks, reading, whiteboard

## The children's lines, by place and moment (SchoolCrowd): at the desks (stands), in the reading corner and by the
## bunny (clubhouse), on the rug, at the craft table and at the keyboard (warmup); laugh and doze.
const LINES := {
	"stands": ["Done! ⭐", "How do you spell giraffe?", "Can I have the pink pencil?", "I finished my reading!",
		"Look, a bird outside!", "I love this one", "Is it time to paint?"],
	"clubhouse": ["This book is so good 📖", "The bunny is eating! 🐰", "One more page!", "Can I hold Clover?",
		"Shh, I'm reading", "Look at her ears!"],
	"warmup": ["Look at my painting! 🎨", "Listen to my song 🎵", "I made a rainbow 🌈", "Your turn!",
		"Pass me the glitter ✨", "It's a unicorn!"],
	"laugh": ["Hehe", "😂", "So funny!"],
	"teacher": ["Well done, everyone! ⭐", "Lovely writing!", "Who can tell me?", "Gold star for you!",
		"Nearly time to tidy up", "Good listening, class"],
	"doze": ["Zzz…"],
}
## The stand-ins' school clothes (school_kit): a polo shirt in the child's own colour with white trims, soft navy
## shorts, white socks and dark shoes.
## The class's heights (the classmates' cast: the children 1 m tall, the teacher 1.5 m); a stand-in (the athletes'
## robot, until the classmates come) is shrunk or grown to them, so the room's furniture fits it.
const CHILD_M := 1.0
const TEACHER_M := 1.5
## Speech bubbles of the class's chatter: at most this many at once on a phone (or a narrow window).
const PHONE_BUBBLES := 2
## The places a line's bubble tries in turn (take_line), as moves on screen from its place over the speaker's name pill,
## in bubbles (its own width and height, and BUBBLE_GAP): there, half a bubble left, half right, one bubble up, two up.
## A moved bubble has a tail down to its speaker's pill, or down beside it when it moved only sideways (FloatText.say,
## tip_for), so it still points at them; a sideways place whose tail would end on the next name is not taken.
const SPOTS: Array[Vector2] = [Vector2.ZERO, Vector2(-0.5, 0.0), Vector2(0.5, 0.0), Vector2(0.0, -1.0), Vector2(0.0, -2.0)]
## The room a bubble keeps from another person's name pill, and from another bubble (pixels)
const NAME_ROOM := 2.0
const BUBBLE_GAP := 6.0
const SHORTS := Color("#46557d")
const SHOES := Color("#3b3242")

var board: SchoolBoard   ## the whiteboard's and the star chart's words, once the floors are in
var school_hud: SchoolHud   ## the school's HUD, when it shows (it says so itself): a bubble keeps clear of its cards
var _bubbles := {}       ## a speaker's instance id -> [the speaker, until (ms)]
var _shifts := {}        ## a speaker's instance id -> where take_line put the bubble of the line they say next


func _build_world() -> Node3D:
	var extras := Node3D.new()
	extras.name = "SchoolExtras"
	add_child(extras)
	board = SchoolBoard.new()
	board.name = "SchoolBoard"
	extras.add_child(board)
	board.build(layout)
	var evening := $Evening as EveningCycle
	evening.changed.connect(board.set_evening)
	board.set_evening(evening.m)
	return extras


func _new_crowd() -> WorldCrowd:
	return SchoolCrowd.new()


## The character for a person: a classmate (Classmates.cast_of: the teacher for the person the world names, else the
## child's student in the class, the children in the feed's order), with no pet; without the classmates pack, as in
## every sport world (a stand-in robot). `cast` stays the feed's, so a new character in the feed still changes theirs
## (sync_people), and a child keeps the student they were given while they are in the room.
func _job_for(p: Dictionary, stood_in: Dictionary) -> Dictionary:
	var id := String(p.get("id", ""))
	var dir := PackIndex.pack_dir(Classmates.PACK)
	var def := PackIndex.character(Classmates.PACK, Classmates.cast_of(id, id == teacher(), class_ids()).get_slice(":", 1))
	if def.is_empty():
		return super(p, stood_in)
	return {"person": p, "def": def, "dir": dir, "path": dir.path_join(String(def["model"])), "pack": Classmates.PACK,
		"cast": String((p.get("avatar", {}) as Dictionary).get("cast", "")), "pet": {}}


## The class: the world's people but the teacher, in the feed's order (the order they joined).
func class_ids() -> Array:
	var t := teacher()
	var out := []
	for p: Dictionary in world_people():
		if String(p["id"]) != t:
			out.append(String(p["id"]))
	return out


## A person joins as in every world; the stand-in robots wear the school's clothes.
func _spawn(job: Dictionary, i: int) -> OfficeCharacter:
	var c := super(job, i)
	if c != null and Athletes.is_athlete(c):
		var kit := school_kit(job["person"])
		c.set_meta("athlete_club", kit)
		c.set_meta("athlete_kit", {})
		Athletes.wear_kit(c, kit)
	if c != null and not c.moves.has("desk"):
		# a stand-in: at a child's height (the teacher's for the teacher), so it sits on the children's chairs
		var tall := TEACHER_M if String((job["person"] as Dictionary).get("id", "")) == teacher() else CHILD_M
		c.scale = Vector3.ONE * (tall / float(c.def.get("height_m", 1.2)))
	return c


## A line of the class's own chatter (SchoolCrowd's lines): as every world's (take_chatter), in the first free spot for
## its bubble (SPOTS, free_spot), and not said when no spot is free. In a small room full of names, a child's bubble
## over their own name pill covered a classmate's name most of the time on a phone; moved a little, most lines still
## show.
func take_line(who: Node3D, text: String, secs: float, height: float) -> bool:
	var shift: Variant = free_spot(who, text, height)
	if shift == null or not take_chatter(who, secs, height):
		return false
	_shifts[who.get_instance_id()] = shift
	return true


## Where the bubble of `who` saying `text` may go (FloatText.say's shift, in pixels), or null when no spot is free:
## the first of SPOTS where the bubble is whole on screen, clear of the HUD's cards and buttons and of the other
## bubbles and their tails, and touches no one else's name pill; and where its tail, when it is moved, runs under no
## other bubble and no card (a tail passes under a name: the name stays whole), and, when it moved only sideways (its
## tail ends beside its speaker's name, where the next name may be), does not end on another name.
func free_spot(who: Node3D, text: String, height: float) -> Variant:
	if float_text == null or pills == null:
		return Vector2.ZERO
	var id := String(who.get("person_id")) if "person_id" in who else ""
	var step := float_text.say_size(text) + Vector2(BUBBLE_GAP, BUBBLE_GAP)
	var boxes: Array[Rect2] = []
	var tails: Array[Rect2] = []
	var tips: Array[Vector2] = []
	for s: Vector2 in SPOTS:
		var box := float_text.say_box(who, text, height, s * step)
		var tip := float_text.say_tip(who, height, box) if s != Vector2.ZERO else Vector2.INF
		boxes.append(box)
		tails.append(FloatText.tail_box(box, tip) if s != Vector2.ZERO else Rect2())
		tips.append(tip if s.y == 0.0 else Vector2.INF)   # moved only sideways: the tail ends beside the name
	var screen := float_text.get_global_rect().grow(-2.0)
	var others := float_text.say_rects(id)
	others.append_array(float_text.tail_rects(id))
	var cards: Array[Rect2] = []
	if is_instance_valid(school_hud):
		cards = school_hud.boxes()
	var i := first_free(boxes, tails, screen, pills.shown_rects(), id, others, cards, tips)
	return SPOTS[i] * step if i >= 0 else null


## The first of `boxes` (a bubble's places on screen, in the order it tries them; `tails`: each one's tail, or an empty
## box) that is whole on `screen`, touches none of the `names` (id -> box) but `own` (NAME_ROOM round each), none of
## the `bubbles` (the other bubbles and their tails: BUBBLE_GAP round each) and none of the HUD's `cards`, whose tail
## touches none of the bubbles and cards, and whose tail's end (`tips`: each one's, or Vector2.INF for one not to
## check) is on none of the names but `own` (NAME_ROOM round each), so it points at its speaker; -1 when none is.
static func first_free(boxes: Array[Rect2], tails: Array[Rect2], screen: Rect2, names: Dictionary, own: String,
		bubbles: Array[Rect2], cards: Array[Rect2], tips: Array[Vector2] = []) -> int:
	for i in boxes.size():
		var box := boxes[i]
		var tail := tails[i] if i < tails.size() else Rect2()
		var tip := tips[i] if i < tips.size() else Vector2.INF
		if box.has_area() and screen.encloses(box) and not _touches(box.grow(NAME_ROOM), names, own) \
				and not _touches(box.grow(BUBBLE_GAP), bubbles) and not _touches(box, cards) \
				and not (tail.has_area() and (_touches(tail, bubbles) or _touches(tail, cards))) \
				and not (tip.is_finite() and _touches(Rect2(tip, Vector2.ZERO).grow(NAME_ROOM), names, own)):
			return i
	return -1


## Whether `box` meets one of `others` (boxes, or id -> box but `own`'s).
static func _touches(box: Rect2, others: Variant, own := "") -> bool:
	if others is Dictionary:
		for id: String in others:
			if id != own and box.intersects((others as Dictionary)[id]):
				return true
		return false
	for o: Rect2 in others:
		if box.intersects(o):
			return true
	return false


## As every world's: a line shows only while its speaker is in view; a line of the class's chatter in the spot
## take_line found for its bubble.
func _say_seen(who: Node3D, text: String, secs: float, height: float) -> void:
	var shift: Vector2 = _shifts.get(who.get_instance_id(), Vector2.ZERO)
	_shifts.erase(who.get_instance_id())
	if in_view(who, height):
		float_text.say(who, text, secs, height, shift)


## As every world's, and on a phone a bubble or two at a time.
func take_chatter(who: Node3D, secs: float, height: float) -> bool:
	var now := Time.get_ticks_msec()
	for k: int in _bubbles.keys():
		if int(_bubbles[k][1]) <= now or not is_instance_valid(_bubbles[k][0]):
			_bubbles.erase(k)
	var vp := get_viewport().get_visible_rect().size
	if (Layout.phone or vp.x < vp.y * 1.2) and _bubbles.size() >= PHONE_BUBBLES and not _bubbles.has(who.get_instance_id()):
		return false
	if not super(who, secs, height):
		return false
	_bubbles[who.get_instance_id()] = [who, now + int(secs * 1000.0)]
	return true


## The children's own lines (LINES), never a club's.
func crowd_lines(place: String) -> Array:
	return LINES.get(place, [])


## The teacher: the person the world names (office.world.teacher), or "".
static func teacher() -> String:
	var w: Variant = Feed.office().get("world", null)
	return String((w as Dictionary).get("teacher", "")) if w is Dictionary else ""


## School clothes for a stand-in robot: the athletes' kit for the id (its shoes' trims and its band) with a polo
## shirt in the person's colour, white trims, soft navy shorts, white socks and dark shoes; no skirt (that waits for
## the children to choose their clothes).
static func school_kit(person: Dictionary) -> Dictionary:
	var kit := Athletes.club_kit(person)
	var av: Dictionary = person.get("avatar", {}) if person.get("avatar") is Dictionary else {}
	var own := String(av.get("colour", ""))
	var shirt: Color = Color.html(own) if Color.html_is_valid(own) else Color(kit["shirt"])
	var trim := Color.WHITE
	kit.merge({"shirt": shirt, "collar": trim, "sleeve_p": shirt, "sleeve_n": shirt, "cuff_p": trim, "cuff_n": trim,
		"shorts": SHORTS, "shorts_trim": SHORTS, "socks": Color.WHITE, "sock_trim": shirt, "ankle": Color.WHITE,
		"boots": SHOES, "soles": Color("#efe9e4"), "boot_trim": shirt, "skirt": false}, true)
	return kit
