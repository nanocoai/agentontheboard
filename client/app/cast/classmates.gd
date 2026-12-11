class_name Classmates
extends RefCounted
## The classroom's people (packs/classmates): eight students and their teacher,
## small robots of the player robot's family in school clothes. A student is 1.0 m tall to the top of the head, the
## teacher 1.5 m. A character is a classmate when its bake's face.json `looks` has `school` (is_classmate); the
## athletes leave them out (Athletes.is_athlete).
##
## A class (students_of, student_of, cast_of): the children in the order they joined, each taking the student they like
## best (their own order, from their id) of those the fewest children before them have: up to eight all different,
## past eight the eight repeat evenly, and a child who joins changes nobody's. The adult who runs the class is the
## teacher. make() makes one, as Athletes.make makes a club's people.
##
## Their looks (dress; OfficeCharacter.setup calls it): the clothes, the accessories and the colours are the bake's own.
## The client keeps the top of what is over the head (the antenna's tip) for the name tags, and paints the shell in the
## class's shell look (SHELL): the bake's own pastels, or white like the club robots' (only the shell changes). The
## props a character holds in some moves (looks.props: a student's pencil, book, brush and watering can, the teacher's
## mug) show only while those moves play: OfficeCharacter does that for any cast that lists props.
##
## The seated moves (desk, write, read, raisehand) keep a character on its own place, the pelvis at its standing
## height: a room puts the chair and the desk round it as the seat contract says (seat_m), and the easel, the plant
## and the bunny where spots_m says.
##
## Their lines (lines): the pack's own, by moment (class, break, star, laugh, doze), the students' or the teacher's.

const PackIndex := preload("res://app/office/pack_index.gd")
const PACK := "classmates"
const STUDENTS := ["student-bow", "student-bunches", "student-cap", "student-flowers", "student-glasses",
	"student-star", "student-headband", "student-backpack"]
const TEACHER := "teacher"
## The shell looks: the bake's own pastels (""), or white like the club robots'.
const SHELLS := {"pastel": "", "white": "#f3f5f7"}
## The class's shell look (SHELLS).
const SHELL := "pastel"
## A student's walking pace, m/s: their short stride at the office's step rate, which keeps their feet as the office's
## bots' on the floor (at the office's pace, OfficeCharacter.WALK_SPEED, a student's feet would slide). The teacher
## walks at the office's pace.
const STUDENT_WALK := 1.5


## Whether a character is one of the classroom's (its bake's looks say `school`).
static func is_classmate(c: Node) -> bool:
	if not (c is OfficeCharacter):
		return false
	var looks: Variant = (c as OfficeCharacter).info.get("looks")
	return looks is Dictionary and bool((looks as Dictionary).get("school", false))


## A class's students, {id: student}. `class_ids`: the children in the order they joined, the same list on every
## device (the feed's people keep that order; a name twice counts once). Each child in turn takes, of the students the
## fewest children before them have, the one they like best (_likes: their own first). So:
##   the same list gives the same students on every device and platform;
##   a child who joins (comes last) changes nobody's student;
##   up to eight children all have different students; past eight the eight repeat evenly (as many of each, give or
##   take one: in a class of twelve, four twice and four once);
##   when a child leaves, only children who joined after them can change, most often none or one (one in a class of
##   eight on average, under two in a class of twelve).
## Until the server keeps each child's student, a child's student can still change when one who joined before them
## leaves, and when they leave and join again (they come last then).
static func students_of(class_ids: Array) -> Dictionary:
	var out := {}
	var have: Array[int] = []
	have.resize(STUDENTS.size())
	have.fill(0)
	for v: Variant in class_ids:
		var id := String(v)
		if out.has(id):
			continue
		var fewest: int = have.min()
		for i: int in _likes(id):
			if have[i] == fewest:
				have[i] += 1
				out[id] = STUDENTS[i]
				break
	return out


## The student for a person in a class (students_of; `class_ids` in the order they joined): a person not in the list
## comes last; alone, their own (_own). For a whole class, students_of once.
static func student_of(id: String, class_ids: Array = []) -> String:
	var ids: Array = []
	for v: Variant in class_ids:
		if String(v) == id:
			break
		ids.append(v)
	ids.append(id)
	return String(students_of(ids)[id])


## The classmates' character for a person, "classmates:<id>": the teacher for the adult who runs the class, else their
## student (student_of).
static func cast_of(id: String, teacher := false, class_ids: Array = []) -> String:
	return "%s:%s" % [PACK, TEACHER if teacher else student_of(id, class_ids)]


## The classmate for an id (a person's or a bot's: cast_of), named `display`, made under `parent`: a person as the
## feed has them, with that name. Null without the classmates pack.
static func make(id: String, display: String, parent: Node3D, teacher := false, class_ids: Array = []) -> OfficeCharacter:
	var cast := cast_of(id, teacher, class_ids)
	var def := PackIndex.character(PACK, cast.get_slice(":", 1))
	var dir := PackIndex.pack_dir(PACK)
	if def.is_empty() or dir.is_empty():
		return null
	var scene := ResourceLoader.load(dir.path_join(String(def["model"])), "PackedScene") as PackedScene
	if scene == null:
		return null
	var c := OfficeCharacter.new()
	parent.add_child(c)
	var packs := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("Packs")
	var fp := Feed.person(id)
	var person: Dictionary = fp.duplicate(true) if not fp.is_empty() else {"id": id}
	var av: Dictionary = (person.get("avatar", {}) as Dictionary).duplicate() if person.get("avatar") is Dictionary else {}
	av["name"] = display
	av["cast"] = cast
	person["name"] = display
	person["avatar"] = av
	if id.begins_with("bot:"):
		person["kind"] = "bot"
	if not c.setup(person, def, dir, scene, packs != null and bool(packs.call("downloaded", PACK))):
		c.queue_free()
		return null
	return c


## Puts the class's look on a classmate (OfficeCharacter.setup calls it): the shell in the class's shell look (SHELL),
## the top of what is over the head (the antenna's tip: face.json items, top_m) for the name tags, a student's
## walking pace (STUDENT_WALK), and the little extras (ClassmateFx: the antenna's spring, the hearts and the
## sparkles of some moves). Nothing for anyone else.
static func dress(c: OfficeCharacter, _person: Dictionary) -> void:
	if not is_classmate(c):
		return
	var looks: Dictionary = c.info["looks"]
	var shell := String(SHELLS.get(SHELL, ""))
	if not shell.is_empty():
		var own: Dictionary = looks["shell"] if looks.get("shell") is Dictionary else {}
		for m in Athletes.materials(c, String(own.get("material", "body"))):
			m.albedo_color = Color(shell)
	var antenna := String(looks.get("antenna", ""))
	for it: Variant in c.info.get("items", []):
		if it is Dictionary and not antenna.is_empty() and String((it as Dictionary).get("node", "")) == antenna:
			c.worn_top = float((it as Dictionary).get("top_m", 0.0))
	if String(c.def.get("id", "")) != TEACHER:
		c.walk_speed = STUDENT_WALK
	if c.get_node_or_null("ClassmateFx") == null:
		var fx := ClassmateFx.new()
		fx.name = "ClassmateFx"
		c.add_child(fx)
		fx.setup(c)


## A classmate's little extras (ClassmateFx), or null.
static func fx_of(c: Node) -> ClassmateFx:
	return c.get_node_or_null("ClassmateFx") as ClassmateFx if c != null else null


## The seat contract of the seated moves (desk, write, read, raisehand) for a student (any student's id: they share one
## body) or the teacher, in metres (face.json looks.seat_m): the chair's seat top (`seat`) and where the seat must be
## (`seat_span`: from behind to in front of the character's own place), the desk's top (`desk`) and its near edge in
## front (`desk_edge`), the room the knees need under the desk (`knees`: `reach` in front, `top` high), how high the
## feet hang (`feet`). {} without the pack. A room builds its chairs and desks from it.
static func seat_m(id := "student-bow") -> Dictionary:
	var s: Variant = _looks_of(id).get("seat_m", {})
	return s if s is Dictionary else {}


## Where a room's things go for a student's moves (face.json looks.spots_m), in metres from the student's place (+x in
## front, +z to its right): the easel's canvas in front and its middle's height (paint), the plant and its leaves' top
## (water), the bunny (petbunny). {} for the teacher or without the pack.
static func spots_m(id := "student-bow") -> Dictionary:
	var s: Variant = _looks_of(id).get("spots_m", {})
	return s if s is Dictionary else {}


## The classmates' lines for a moment (class, break, star, laugh, doze): the students' (all of them together), or the
## teacher's; [] when the pack is not here.
static func lines(moment: String, teacher := false) -> Array:
	var out := []
	for d: Dictionary in PackIndex.manifest(PACK).get("cast", []):
		if (String(d.get("id", "")) == TEACHER) != teacher:
			continue
		var own: Variant = d.get("lines", {})
		var some: Variant = (own as Dictionary).get(moment, []) if own is Dictionary else []
		for l: Variant in some if some is Array else []:
			var t := String(l).strip_edges().left(80) if l is String else ""
			if not t.is_empty() and not out.has(t):
				out.append(t)
	return out


## A person's own student, 0..7, from their id: MD5, as Athletes._pick (the same on every platform).
static func _own(id: String) -> int:
	return ("%s#student" % id).md5_text().left(8).hex_to_int() % STUDENTS.size()


## A person's order of the eight students, the one they like best first: their own (_own), then the others by an MD5 of
## the id and the student's (the same on every platform; each child's order is their own, so two children seldom want
## the same next one, and a leave moves few others).
static func _likes(id: String) -> Array[int]:
	var own := _own(id)
	var rest: Array = []
	for i in STUDENTS.size():
		if i != own:
			rest.append([("%s#%s" % [id, STUDENTS[i]]).md5_text().left(8).hex_to_int(), i])
	rest.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0] or (a[0] == b[0] and a[1] < b[1]))
	var out: Array[int] = [own]
	for r: Array in rest:
		out.append(int(r[1]))
	return out


## A classmate's face.json `looks`, read from the pack ({} without it).
static func _looks_of(id: String) -> Dictionary:
	var d := PackIndex.character(PACK, id)
	var dir := PackIndex.pack_dir(PACK)
	if d.is_empty() or dir.is_empty() or not d.has("face"):
		return {}
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir.path_join(String(d["face"]))))
	var looks: Variant = (parsed as Dictionary).get("looks") if parsed is Dictionary else null
	return looks if looks is Dictionary else {}
