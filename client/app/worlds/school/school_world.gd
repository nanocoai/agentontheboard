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
##   the craft table and at the keyboard, and the teacher at their desk; while the class lives
##   (office.features.idle_trips, as in the clubs), what the class does through the day from LifePlan's school plan, and
##   what changes in the room from day to day (SchoolRoom: the easel's painting, the class's plant).
## A click on the whiteboard opens the board, a click on the treasure chest the shop (the layout's rooms "board" and
## "shop", as in every world). The children and the teacher are the classmates (Classmates: each child's student by the
## order the children joined, the feed's; the teacher for the person the world names); without the classmates pack, the
## athletes pack's robots stand in, in school clothes (school_kit).
##   --world=school           the school's demo (res://demo/school.json)
##   --view=desks             start in a view: overview, desks, reading, whiteboard

const GardenPlay := preload("res://app/worlds/school/garden_play.gd")
const GardenBook := preload("res://app/worlds/school/garden_book.gd")
const GardenCast := preload("res://app/worlds/school/garden_cast.gd")
const GardenRoom := preload("res://app/worlds/school/garden_room.gd")

## The children's lines, by place and moment (SchoolCrowd): at the desks (stands), in the reading corner and by the
## bunny (clubhouse), on the rug, at the craft table and at the keyboard (warmup); laugh and doze. In the class's life
## also: at the whiteboard (board), by the plant, the bunny and the keyboard, on the rug, in a talk of two (chat, and
## quietly after school: hush), on a trip (window, books, chest, cubby, and a question for the teacher: ask_teacher,
## with the teacher's answer: help), and a real event's (ask, answer, thanks).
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
	"board": ["Watch me! ✏️", "This is how it goes!", "Can everyone see?", "And that's a triangle!", "Now you try!"],
	"plant": ["Grow, little flower! 🌻", "It's getting so tall!", "Here's some water!"],
	"bunny": ["The bunny is eating! 🐰", "Can I hold Clover?", "Look at her ears!", "She likes carrots!"],
	"keys": ["Listen to my song 🎵", "La la la! 🎶", "I can play it!"],
	"rug": ["Jump, jump, jump!", "I'm a star! ⭐", "One more!"],
	"chat": ["Guess what?", "I like your drawing!", "Let's sit together!", "That's so cool!", "My cat has kittens!",
		"Can we read that again?"],
	"hush": ["Shh…", "Hehe", "Me too"],
	"window": ["Look, a bird! 🐦", "The sun is out! ☀️", "I can see the garden!"],
	"books": ["This one looks good! 📚", "I love this story!"],
	"chest": ["Ooh, stickers! ✨", "So many treasures!"],
	"cubby": ["Where's my pencil case?", "Found it!"],
	"ask_teacher": ["Can you help me?", "I have a question!"],
	"help": ["Good question!", "Let's look together", "You can do it!"],
	"ask": ["I have a question! ✋", "Can someone help me?", "Who knows this one?"],
	"answer": ["I know! 🙋", "I can help!", "Here's how!"],
	"thanks": ["Thank you! ⭐", "Yay, thanks!"],
}
## The class's life in the news line (SchoolCrowd.line_now): what a child does now, said after their name ("Mia · reads
## a book in the reading corner"), in the class's own words. {0} is who is with them (WorldWords.life_line: names
## isolated). Nothing counts, and nobody is put before anyone.
const LIFE_LINES := {
	"read": "reads a book in the reading corner",
	"write": "writes in their notebook",
	"explain": "explains something at the whiteboard",
	"paint": "paints a picture at the easel",
	"draw": "draws at the craft table",
	"draw_with": "draws with {0} at the craft table",
	"plant": "waters the class plant",
	"bunny": "pets the class bunny",
	"keys": "plays a song on the keyboard",
	"jumps": "does star jumps on the rug",
	"jumps_with": "does star jumps with {0} on the rug",
	"talk_front": "chats with {0} at the front",
	"talk_window": "chats with {0} by the window",
	"talk_art": "chats with {0} by the art corner",
	"alone_front": "waits for a friend at the front",
	"alone_window": "waits for a friend by the window",
	"alone_art": "waits for a friend by the art corner",
	"cubby": "gets something from their cubby",
	"chest": "peeks into the treasure chest",
	"window": "looks out at the garden",
	"books": "picks a book from the shelf",
	"teacher": "asks the teacher a question",
	"rest": "has a quiet moment at their desk",
	"night_rest": "sits quietly after school",
	"night_talk": "talks quietly with {0}",
}
## In the garden Clover is a classmate. The rabbit keeps its own place by the books.
const GARDEN_LINES := {
	"stands": ["My seed has two leaves!", "Can you see the blue wings?", "Let's paint together!",
		"I drew a tiny garden.", "What colour will it be?", "My flower is taller than my pencil!"],
	"clubhouse": ["A book about butterflies!", "The bunny twitched its nose!", "One more page!",
		"Shh, the bunny is asleep.", "Look at those ears!"],
	"warmup": ["A song for the flowers!", "I made a leaf print!", "Pass the yellow paint!",
		"I mixed blue and red.", "Look at my butterfly!"],
	"teacher": ["How many wings can you count?", "What helps a seed grow?", "Such lovely colours!",
		"Who made a new friend?", "Time to water the flowers!"],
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

var garden := false
var garden_page := {}
var garden_book: GardenBook
var garden_play: GardenPlay
var board: SchoolBoard   ## the whiteboard's and the star chart's words, once the floors are in
var day_room: SchoolRoom   ## what changes in the room from day to day while the class lives (SchoolCrowd shows it)
var _bubbles := {}       ## a speaker's instance id -> [the speaker, until (ms)]


func _first_view() -> String:
	if not garden:
		return ""
	# The office's long approach starts behind the roof and outside the garden's fog.
	# Come in from the open side. At the desk the lens stays on the two friends.
	var at_desk := not live and not Bench.args.has("view") and not Bench.args.has("tv")
	camera_rig.intro_distance = 3.35 if at_desk else 31.0
	camera_rig.intro_yaw = -0.19 if at_desk else 0.22
	return "" if live else "hero"


func _build_world() -> Node3D:
	crowd_ready.connect(_say_class, CONNECT_ONE_SHOT)
	var extras := Node3D.new()
	extras.name = "SchoolExtras"
	add_child(extras)
	board = SchoolBoard.new()
	board.name = "SchoolBoard"
	extras.add_child(board)
	board.build(layout)
	day_room = SchoolRoom.new()
	day_room.name = "SchoolRoom"
	extras.add_child(day_room)
	day_room.build(layout, floors_root)
	if ClubLife.lives():   # the class lives: today's room at once, so its look is built with the room's
		var p := ClubLife.plan()
		day_room.show_day(p.world_id, p.day_of(LifePlan.slot_at(Feed.now())))
	var evening := $Evening as EveningCycle
	evening.changed.connect(board.set_evening)
	evening.changed.connect(day_room.set_evening)
	board.set_evening(evening.m)
	day_room.set_evening(evening.m)
	if garden:
		GardenRoom.install(extras, evening, camera_rig.camera)
		garden_play = GardenPlay.new()
		garden_play.name = "Butterflies"
		extras.add_child(garden_play)
		garden_play.setup(self, garden_page, garden_book)
	return extras


func _on_picked(at: Vector2) -> void:
	if garden_play != null and garden_play.picked(at):
		return
	var classroom := crowd as SchoolCrowd
	if classroom != null and classroom.desk_play != null and classroom.desk_play.picked(at):
		return
	super(at)


func _new_crowd() -> WorldCrowd:
	return SchoolCrowd.new()


## Hosted classes have a teacher but no preassigned seats. Keep the tall desk for that
## person, including when a student joins later. Leave the shared feed untouched.
func _character_jobs(people: Array[Dictionary] = Feed.shown_people(), taken: Dictionary = {}) -> Array[Dictionary]:
	var owner := teacher()
	if not live or owner.is_empty() or not seats.has("teacher_desk"):
		return super(people, taken)
	var reserved := taken.duplicate()
	reserved["teacher_desk"] = owner
	var roster: Array[Dictionary] = []
	for person in people:
		if String(person["id"]) == owner:
			person = person.duplicate()
			person["seat"] = "teacher_desk"
		roster.append(person)
	return super(roster, reserved)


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
	if garden:
		def = GardenCast.definition(def, class_ids().find(id))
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
	if garden and c != null:
		GardenCast.dress(c)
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


## The class as the app drew it, once its people are in: the e2e report's "classroom" line (tests/e2e_classroom.mjs):
## the layout, the teacher, the children in the class's order, and each person's character (its pack and id).
func _say_class() -> void:
	var drawn := {}
	var garden_cast := {}
	for id: String in characters:
		var c: OfficeCharacter = characters[id]
		if is_instance_valid(c):
			drawn[id] = "%s:%s" % [c.pack_dir.get_file(), String(c.def.get("id", ""))]
			if garden and c.def.has("garden"):
				garden_cast[id] = c.def["garden"]
	Bench.milestone("classroom", {"layout": WorldTheme.layout_ref(Feed.office()), "teacher": teacher(),
		"children": class_ids(), "drawn": drawn, "garden_cast": garden_cast})


## As every world's chatter, and on a phone a bubble or two at a time.
func take_chatter(who: Node3D, secs: float, height: float) -> bool:
	if garden_play != null and garden_play.ready_to_play and who is OfficeCharacter:
		if not who.visible or (garden_play._close_up() and not garden_play.shows_name((who as OfficeCharacter).person_id)):
			return false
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
	if garden and GARDEN_LINES.has(place):
		return GARDEN_LINES[place]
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
