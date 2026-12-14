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
	"wake": ["Hello, everyone! 👋", "I'm here! 👋", "Hi! 👋"],
	"leave": ["Bye, everyone! 👋", "See you soon! 👋"],
}
## The stand-ins' school clothes (school_kit): a polo shirt in the child's own colour with white trims, soft navy
## shorts, white socks and dark shoes.
## The class's heights (the classmates' cast: the children 1 m tall, the teacher 1.5 m); a stand-in (the athletes'
## robot, until the classmates come) is shrunk or grown to them, so the room's furniture fits it.
const CHILD_M := 1.0
const TEACHER_M := 1.5
## Speech bubbles of the class's chatter: at most this many at once on a phone (or a narrow window).
const PHONE_BUBBLES := 2
const SHORTS := Color("#46557d")
const SHOES := Color("#3b3242")

var board: SchoolBoard   ## the whiteboard's and the star chart's words, once the floors are in
var _bubbles := {}       ## a speaker's instance id -> [the speaker, until (ms)]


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


## As every world's chatter, and on a phone a bubble or two at a time.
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
