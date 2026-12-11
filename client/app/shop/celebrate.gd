class_name Celebrate
extends SkeletonModifier3D
## A celebration (spec/docs/packs.md "Sport gear"): a person does the one they wear (slot `celebration`, its `act`)
## after they score in a soccer match or win a padel match, and on the try-on stage. It plays on the character's
## skeleton over its clips: the root bone carries the run, the slide, the turn and the flip; the arms open wide (their
## pose as made); the legs fold back for a knee slide. At the end the character keeps the place the run took it to
## (`keep_place`), and the clip goes back to its base move.
##
## knee-slide: a run and a slide on the knees, arms wide. airplane: a run in a curve with the arms out, banking (it
## comes back to where it began). backflip: a jump and a full turn backwards.
##
## A soccer match drives one (drive): its clock sets the time (slow motion, seeks, replays), the match moves the
## wearer over the ground along the run (travel), and the clip under it is the match's (base_move names it).

const ACTS := {"knee-slide": 2.9, "airplane": 3.0, "backflip": 1.7}
const CHEER := 1.9        ## the plain cheer's length: for no celebration, or one the client does not know
const ON_THE_SPOT := ["backflip"]   ## acts whose move over the ground is their own turn (round the body's middle)
const ARM_BONES := ["armS", "armE", "hand", "cardS", "cardE", "cards"]
const HIP_BONES := ["hipL", "hipR"]
## The knee slide: the run's length, then the slide's (metres, before `room`); how low the body goes on its knees.
const RUN := 1.0
const SLIDE := 1.4
const KNEEL := 0.24
const LOOP := 1.1         ## the airplane's turn: its radius
const FLIP_HIGH := 0.95   ## the backflip: how high it jumps
const FLIP_MID := 0.75    ## the backflip turns round the body's middle, this high

var act := ""
var dur := 1.0
var t := 0.0
var room := 1.0            ## how far the run goes (1: as made)
var keep_place := true
var driven := false        ## the caller sets `t` every frame and moves the wearer along the run (travel); the end
                           ## changes nothing (the caller takes it off)
var character: OfficeCharacter
var _root := -1
var _arms: Array[int] = []
var _hips: Array[int] = []
var _done := false


## Plays a celebration on a character; its length in seconds. An act the client does not know (or a character with
## no root bone) cheers instead. `room` scales how far the run goes (the try-on stage has less room than a pitch).
static func play(c: OfficeCharacter, a: String, room_k := 1.0, keep := true) -> float:
	if c == null:
		return 0.0
	stop(c)
	if not ACTS.has(a) or c.skeleton == null or c.skeleton.find_bone("root") < 0:
		c.do_act("cheer", CHEER)
		return CHEER
	var m := Celebrate.new()
	m.name = "Celebrate"
	m.act = a
	m.dur = float(ACTS[a])
	m.room = room_k
	m.keep_place = keep
	m.character = c
	c.skeleton.add_child(m)
	c.set_meta("celebrating", m)
	c.set_expression("excited", false, m.dur)
	return m.dur


## A celebration a caller drives (see driven), or null for an act the client does not know or a character with no
## root bone (the caller plays the plain cheer then). `room_k` as in play().
static func drive(c: OfficeCharacter, a: String, room_k := 1.0) -> Celebrate:
	if c == null or not ACTS.has(a) or c.skeleton == null or c.skeleton.find_bone("root") < 0:
		return null
	stop(c)
	var m := Celebrate.new()
	m.name = "Celebrate"
	m.act = a
	m.dur = float(ACTS[a])
	m.room = room_k
	m.keep_place = false
	m.driven = true
	m.character = c
	c.skeleton.add_child(m)
	c.set_meta("celebrating", m)
	return m


## How long an act plays (s): its own length, or the plain cheer's.
static func length_of(a: String) -> float:
	return float(ACTS.get(a, CHEER))


## Where the run has taken the wearer at k (0 to 1): flat, in the wearer's frame (+z ahead, +x to the wearer's left),
## in metres as made (times room_k), before the character's own size; zero for an act on the spot. A caller that
## drives a celebration moves the wearer along it.
static func travel(a: String, k: float, room_k := 1.0) -> Vector3:
	if not ACTS.has(a) or a in ON_THE_SPOT:
		return Vector3.ZERO
	var m := Celebrate.new()
	m.act = a
	m.room = room_k
	var at: Vector3 = m._pose(clampf(k, 0.0, 1.0))["at"]
	m.free()
	return at


## The move under a celebration at k (the office's move names): running for the runs, a cheer for the rest.
static func base_move(a: String, k: float) -> String:
	match a:
		"knee-slide":
			return "walk" if k < 0.25 else "cheer"
		"airplane":
			return "walk"
	return "cheer"


## Ends a celebration now (the body back as it was, where it began).
static func stop(c: OfficeCharacter) -> void:
	var m: Variant = c.get_meta("celebrating") if c != null and c.has_meta("celebrating") else null
	if m is Celebrate and is_instance_valid(m):
		(m as Celebrate)._done = true
		(m as Celebrate).queue_free()
	if c != null and c.has_meta("celebrating"):
		c.remove_meta("celebrating")


## Whether a character is celebrating now.
static func playing(c: OfficeCharacter) -> bool:
	var m: Variant = c.get_meta("celebrating") if c != null and c.has_meta("celebrating") else null
	return m is Celebrate and is_instance_valid(m) and not (m as Celebrate)._done


## The celebration a person wears: its act ("" for none: the plain cheer). `worn`: slot → catalogue item id;
## `catalog`: item id → catalogue entry (with its pack ref in "item").
static func act_of(worn: Dictionary, catalog: Dictionary) -> String:
	var id := String(worn.get("celebration", ""))
	var it: Dictionary = catalog.get(id, {})
	var a := String(it.get("act", ""))
	if a.is_empty():
		a = String(ItemArt.pack_item(String(it.get("item", ""))).get("act", ""))
	return a


func _ready() -> void:
	var sk := get_skeleton()
	if sk == null:
		return
	_root = sk.find_bone("root")
	for b: String in ARM_BONES:
		var i := sk.find_bone(b)
		if i >= 0:
			_arms.append(i)
	for b: String in HIP_BONES:
		var i := sk.find_bone(b)
		if i >= 0:
			_hips.append(i)


func _process_modification_with_delta(delta: float) -> void:
	var sk := get_skeleton()
	if sk == null or _root < 0 or _done:
		return
	if not driven:
		t += delta
	var k := clampf(t / dur, 0.0, 1.0)
	var pose := _pose(k)
	if t >= dur and not driven:
		_finish(pose)
		return
	if not driven:
		_clip(k)
	var root := sk.get_bone_pose(_root)
	var tr: Transform3D = pose["root"]
	if driven and not act in ON_THE_SPOT:
		tr.origin -= pose["at"] as Vector3   # the run over the ground is the caller's
	root = tr * root
	sk.set_bone_pose_position(_root, root.origin)
	sk.set_bone_pose_rotation(_root, root.basis.get_rotation_quaternion())
	var aw := float(pose["arms"])
	if aw > 0.001:
		for i in _arms:
			var rest := sk.get_bone_rest(i).basis.get_rotation_quaternion()
			sk.set_bone_pose_rotation(i, sk.get_bone_pose_rotation(i).slerp(rest, aw))
	var hw := float(pose["hips"])
	if hw > 0.001:
		for i in _hips:
			sk.set_bone_pose_rotation(i, Quaternion(Vector3.RIGHT, hw * PI * 0.5) * sk.get_bone_pose_rotation(i))


## The body at k (0 to 1): {root: the root bone's move (the model's frame), arms: how wide the arms are (0 to 1),
## hips: how far the legs fold back (0 to 1), at: where the run is (the model's frame, flat)}.
func _pose(k: float) -> Dictionary:
	var at := Vector3.ZERO
	var basis := Basis.IDENTITY
	var y := 0.0
	var arms := 0.0
	var hips := 0.0
	match act:
		"knee-slide":
			# run 0-0.25, drop to the knees 0.25-0.33, slide to a stop by 0.62, hold, get up 0.86-1
			var run := RUN * room
			var slide := SLIDE * room
			if k < 0.25:
				var u := k / 0.25
				at.z = run * u * u
				y = absf(sin(u * PI * 3.0)) * 0.05
			else:
				var u := clampf((k - 0.25) / 0.37, 0.0, 1.0)
				at.z = run + slide * (1.0 - (1.0 - u) * (1.0 - u))
			var down := _smooth(clampf((k - 0.25) / 0.08, 0.0, 1.0)) * (1.0 - _smooth(clampf((k - 0.86) / 0.14, 0.0, 1.0)))
			y -= KNEEL * down
			hips = down
			var shout := sin(clampf((k - 0.62) / 0.24, 0.0, 1.0) * PI * 3.0) * 0.04 * down
			basis = Basis(Vector3.RIGHT, -0.28 * down + shout)
			arms = _smooth(clampf((k - 0.22) / 0.12, 0.0, 1.0)) * (1.0 - _smooth(clampf((k - 0.86) / 0.12, 0.0, 1.0)))
		"airplane":
			# once round a circle to the wearer's left, leaning into the turn, and back where it began
			var r := LOOP * room
			var th := TAU * (k - sin(TAU * k) / TAU)
			at = Vector3(r - r * cos(th), 0.0, r * sin(th))
			var bank := 0.42 * (1.0 - cos(TAU * k)) * 0.5
			basis = Basis(Vector3.UP, th) * Basis(Vector3.BACK, -bank) * Basis(Vector3.RIGHT, 0.12 * bank)
			y = absf(sin(k * PI * 14.0)) * 0.04
			arms = _smooth(clampf(k / 0.08, 0.0, 1.0)) * (1.0 - _smooth(clampf((k - 0.92) / 0.08, 0.0, 1.0)))
		"backflip":
			# a dip 0-0.18, up and over backwards round the body's middle 0.18-0.76, land and stand 0.76-1
			var u := clampf((k - 0.18) / 0.58, 0.0, 1.0)
			var a := -TAU * _smooth(u)
			var dip := sin(clampf(k / 0.18, 0.0, 1.0) * PI)
			var land := sin(clampf((k - 0.76) / 0.24, 0.0, 1.0) * PI)
			var mid := Vector3(0.0, FLIP_MID, 0.0)
			var o := mid - Basis(Vector3.RIGHT, a) * mid
			basis = Basis(Vector3.RIGHT, a + 0.15 * dip)
			at = Vector3(0.0, 0.0, o.z)
			y = o.y + FLIP_HIGH * sin(u * PI) - 0.09 * dip - 0.07 * land
	return {"root": Transform3D(basis, Vector3(at.x, y, at.z)), "arms": arms, "hips": hips, "at": Vector3(at.x, 0.0, at.z)}


## The clip under the celebration: running for the runs, a cheer for the rest.
func _clip(k: float) -> void:
	if character == null:
		return
	character.play(base_move(act, k))


## The end: the character keeps the place the run took it to, and goes back to its base move.
func _finish(pose: Dictionary) -> void:
	_done = true
	if character != null and is_instance_valid(character):
		var at: Vector3 = pose["at"]
		if keep_place and at.length() > 0.001:
			character.position += character.transform.basis * at
		character.play(character.base_move)
		if character.has_meta("celebrating") and character.get_meta("celebrating") == self:
			character.remove_meta("celebrating")
	queue_free()


static func _smooth(x: float) -> float:
	return x * x * (3.0 - 2.0 * x)
