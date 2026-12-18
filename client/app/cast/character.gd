class_name OfficeCharacter
extends Node3D
## One person in the office: a pack character (skinned glTF with one clip per move, plus a face atlas),
## blended moves (AnimationTree), a live face (expressions, blinks, talking), breathing and head turns,
## and walking between points.

signal arrived
signal said(text: String, seconds: float)
signal landed(first: bool)            ## the drop-in hit the floor hard (each bounce); first: the first bounce

## Which face goes with which move (the game can still override, e.g. "surprised" when coins land).
const MOVE_FACE := {
	"idle": "neutral", "walk": "neutral", "stype": "focus", "type": "focus", "sit": "neutral",
	"cheer": "happy", "dance": "happy", "wave": "wink", "complain": "grumpy", "sip": "content",
	"highfive": "excited", "talk": "talk",
}
## Office acts and the rig move each one plays (acts without a pose of their own keep the base move and use only
## the root layer below).
const ACT_MOVE := {
	"cheer": "cheer", "jump": "cheer", "dance": "dance", "wave": "wave", "grump": "complain", "sip": "sip", "five": "highfive",
	"talk": "talk", "pong": "pong", "hug": "hug", "smoke": "smoke", "smokeH": "smokeH", "smack": "smack",
	"forehand": "forehand", "backhand": "backhand", "volley": "volley", "smash": "smash",   # the athletes' padel strokes
	"desk": "desk", "write": "write", "read": "read", "raisehand": "raisehand", "clap": "clap", "paint": "paint",
	"water": "water", "petbunny": "petbunny", "starjump": "starjump",   # the classmates' school moves
}
## Clips whose speed the office changes while they play (the smack's wind-up is longer for heavier smackers; the
## padel game plays the athletes' strokes quicker).
const PACED := ["smack", "forehand", "backhand", "volley", "smash"]
const WALK_SPEED := 2.5            ## m/s, the web office's walking pace
## Moves that only use the arms and body, so they can play over walking or sitting.
const UPPER_BONES := ["body", "armS", "armE", "cardS", "cardE", "cards", "hand"]
const XFADE := 0.22
const FACE_SHADER := preload("res://app/cast/face.gdshader")

var person_id := ""
var display_name := ""
var def: Dictionary = {}
var pack_dir := ""                 ## the folder of the pack the character comes from
var model: Node3D
var skeleton: Skeleton3D
var anim_player: AnimationPlayer
var anim_tree: AnimationTree
var life: LifeModifier
var face_mesh: MeshInstance3D
var face_mat: ShaderMaterial
var face_info: Dictionary = {}
var info: Dictionary = {}            ## the character's bake info (face.json): clips, faces, office fit
var move_face: Dictionary = MOVE_FACE
var move := ""
var expression := ""
var mood := ""                       ## a face for the person's state (shopping, asleep, a long wait): set_mood
var mood_typing := false             ## the mood shows while typing at the desk too
var walk_speed := WALK_SPEED
var walk_move := "walk"            ## the move while walking ("smackwalk" while carrying a smacker)
var rush := 1.0                    ## walking speed factor (a smacker hurries: 1.8)
var moves: PackedStringArray = []
var worn_top := 0.0                ## the top of what is worn over the head (an athlete's hair), metres over the feet
var still := 0.0                   ## 0..1: how much of the idle bob (a doze's nod), the breath and the head turn to hold back (hold_still)

var _path: PackedVector3Array = []
## Root layer state (the web game's animBot: bob, hop, lean, spin and squash on top of the clips).
var base_move := "idle"            ## what presence wants when no act plays
var _usual_fade := -1.0             ## the base layer's own cross-fade, kept while a switch fades in its own time (play)
var act := ""
var asleep := false
var face_dir := 0.0                ## yaw to face when settled (desk direction)
var settle_turn := false
var _act_t := 0.0
var _act_dur := 0.0
var _act_fresh := false            ## an act started this frame `ago` in (do_act): this frame's time is in already
var _t := 0.0
var _smash_t := -1.0
var _smash_amp := 0.0
var _smash_hold := 0.35
var _knock: Dictionary = {}        ## after a smack: {t, dir, dist, spin, hop, dur}
var _hand := -2                    ## the free hand's bone index (-1: none; -2: not looked up yet)
var _lean_x := 0.0                 ## the eased forward lean (walk, acts, nodding off)
var _drop_v := 0.0
var _drop_sq := 0.0
var _dropping := false
var _drop_hit := false
var _drop_delay := 0.0
var at_desk := false               ## settled at the desk: every move but desk typing stands a step back
var _step_back := 0.0
var _shake_x := 0.0
var _blink_in := 2.0
var _blink_left := 0.0
var _talking := false
var _talk_t := 0.0
var _face_override_left := 0.0
var _upper_tile := 0
var _time_scales: Dictionary = {}
var _lower_tile := 0
var _kept: Array[Material] = []    ## the model's own materials while the character goes (_notification)
var _props: Dictionary = {}        ## a prop's node -> the moves it shows in (face.json looks.props): hidden otherwise
var _gest_move := ""               ## the move the gesture layer plays, for the props ("" when none)
var _xfade := XFADE                ## the base move's cross-fade (s)
var _props_in := 0.0               ## seconds until the base move's props show (its cross-fade is done)
var _gest_n := 0


## When the character goes, its model's own materials (the upgraded copies, an athlete's paint) stay till its mesh
## instances are gone. Godot frees a mesh instance's materials before its render instance, and a render update still
## pending then (always in a headless run, which never draws) reads them freed: "Parameter "material" is null".
func _notification(what: int) -> void:
	if what != NOTIFICATION_PREDELETE or model == null or not is_instance_valid(model):
		return
	for gi: GeometryInstance3D in model.find_children("*", "GeometryInstance3D", true, false):
		for m: Material in [gi.material_override, gi.material_overlay]:
			if m != null:
				_kept.append(m)
		if gi is MeshInstance3D:
			for s in (gi as MeshInstance3D).get_surface_override_material_count():
				var m := (gi as MeshInstance3D).get_surface_override_material(s)
				if m != null:
					_kept.append(m)


## `clean`: the model comes from a downloaded pack; PackSafety cleans it before it joins the tree.
func setup(person: Dictionary, char_def: Dictionary, pack_dir: String, scene: PackedScene = null,
		clean := false) -> bool:
	person_id = String(person.get("id", ""))
	display_name = String(person.get("avatar", {}).get("name", person.get("name", person_id)))
	def = char_def
	self.pack_dir = pack_dir
	name = "char_" + person_id.validate_node_name()
	if scene == null:
		scene = AppQuit.load_now(pack_dir.path_join(String(def["model"])), "PackedScene") as PackedScene
	if scene == null:
		push_error("character: cannot load %s" % def["model"])
		return false
	var inst := scene.instantiate()
	if clean:
		var r := PackSafety.clean(inst)
		if not r["ok"]:
			push_warning("character: %s is not used: %s" % [def["model"], ", ".join(r["removed"])])
			inst.free()
			return false
		if not (r["removed"] as PackedStringArray).is_empty():
			push_warning("character: took out of %s: %s" % [def["model"], ", ".join(r["removed"])])
	model = inst as Node3D
	if model == null:
		push_error("character: %s is not a 3D scene" % def["model"])
		inst.free()
		return false
	add_child(model)
	skeleton = model.find_children("*", "Skeleton3D", true, false).front() as Skeleton3D
	anim_player = model.find_children("*", "AnimationPlayer", true, false).front() as AnimationPlayer
	var info_path := ""
	if def.has("face"):
		info_path = pack_dir.path_join(String(def["face"]))
		info = bake_info(def, pack_dir)
	if info.has("moveFace"):
		move_face = info["moveFace"]
	if def.has("idle_face"):   # the pack's face for idle moments (a calm smile for a cheerful character)
		move_face = move_face.duplicate()
		move_face["idle"] = String(def["idle_face"])
	upgrade_materials(model, info)
	Athletes.dress(self, person)   # an athlete: their look and their kit (nothing for anyone else)
	Classmates.dress(self, person)   # a classmate: the class's look (nothing for anyone else)
	_setup_animation()
	_setup_props()
	if not info_path.is_empty():
		_setup_face(info_path)
	if skeleton:
		life = LifeModifier.new()
		life.name = "Life"
		skeleton.add_child(life)
	_blink_in = randf_range(1.0, 4.0)
	play("idle")
	return true


func _add_name_tag(height: float, colour: String) -> void:
	# A small name pill over the head: text with a soft dark outline in the character's colour.
	var l := Label3D.new()
	l.name = "NameTag"
	l.text = display_name
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.fixed_size = true
	l.pixel_size = 0.00042
	l.font_size = 26
	l.outline_size = 9
	l.modulate = Color(1, 1, 1, 0.96)
	l.outline_modulate = Color(Color.html(colour).darkened(0.7), 0.85)
	l.position = Vector3(0, height + 0.22, 0)
	l.render_priority = 2
	l.no_depth_test = false
	add_child(l)


## Upgrades a model's baked glTF materials: real PBR response instead of the web's flat look. Each is of the kind the
## character is drawn with from the start (drawn_materials): a surface that gets a material asks for its shader at once.
static func upgrade_materials(model: Node, bake: Dictionary) -> void:
	for mi: MeshInstance3D in model.find_children("*", "MeshInstance3D", true, false):
		if mi.name == "face":
			continue
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		for s in mi.get_surface_override_material_count():
			var mats := drawn_materials(mi.name, mi.mesh.surface_get_material(s), bake)
			if not mats.is_empty():
				mi.set_surface_override_material(s, mats[0])


## The bake's info of a pack's character (its face.json: clips, faces, office fit, an athlete's looks); {} without one.
static func bake_info(char_def: Dictionary, dir: String) -> Dictionary:
	if not char_def.has("face"):
		return {}
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(dir.path_join(String(char_def["face"]))))
	return parsed if parsed is Dictionary else {}


## The materials a surface of a character's model is drawn with (`node`: its mesh node, `src`: its baked material,
## `bake`: bake_info): the face's, or its upgraded one as an athlete's clothes change it (Athletes.worn_materials: the
## first is the one everybody comes in); none when it keeps its baked one. They are of the right kind, their colours and
## pictures still to come: the office builds these materials' pipelines before the first character with the model appears
## (decision 81).
static func drawn_materials(node: StringName, src: Material, bake: Dictionary) -> Array[Material]:
	var m: Material = null
	if node != &"face":
		m = upgraded_material(src)
	elif not bake.is_empty():
		m = face_material()
	if m == null:
		return []
	return Athletes.worn_materials(m, bake.get("looks"))


## The upgraded copy of one baked material, or null when it is not upgraded (not a StandardMaterial3D).
static func upgraded_material(src: Material) -> StandardMaterial3D:
	if not (src is StandardMaterial3D):
		return null
	var m := (src as StandardMaterial3D).duplicate() as StandardMaterial3D
	m.roughness = clampf(m.roughness, 0.42, 0.7) if m.resource_name == "body" else m.roughness
	m.metallic = 0.0 if m.resource_name == "body" else m.metallic
	m.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	m.rim_enabled = true
	m.rim = 0.18
	m.rim_tint = 0.6
	m.clearcoat_enabled = m.resource_name == "body"
	m.clearcoat = 0.25
	m.clearcoat_roughness = 0.35
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m


func _setup_animation() -> void:
	if anim_player == null:
		return
	var lib := anim_player.get_animation_library(&"")
	if lib == null:
		return
	moves = PackedStringArray()
	var clips: Dictionary = info.get("clips", {})
	for n in lib.get_animation_list():
		if String(n) == "RESET":
			continue
		var c: Dictionary = clips.get(String(n), {})
		lib.get_animation(n).loop_mode = Animation.LOOP_LINEAR if bool(c.get("loop", true)) else Animation.LOOP_NONE
		moves.append(String(n))
	var xfade := float(info.get("office", {}).get("crossfade_s", XFADE))
	_xfade = xfade
	# base layer: one full-body move at a time, cross-faded; gesture layer: arms and body only, blended on top
	var bt := AnimationNodeBlendTree.new()
	var base := AnimationNodeTransition.new()
	base.xfade_time = xfade
	base.xfade_curve = _ease_curve()
	var gest := AnimationNodeTransition.new()
	gest.xfade_time = xfade
	for i in moves.size():
		var m := moves[i]
		var a := AnimationNodeAnimation.new()
		a.animation = StringName(m)
		bt.add_node("b_" + m, a, Vector2(0, i * 60))
		base.add_input(m)
		var g := AnimationNodeAnimation.new()
		g.animation = StringName(m)
		bt.add_node("g_" + m, g, Vector2(200, i * 60))
		gest.add_input(m)
	bt.add_node("base", base, Vector2(500, 0))
	bt.add_node("gest", gest, Vector2(500, 300))
	var blend := AnimationNodeBlend2.new()
	upper_only(blend)
	bt.add_node("layer", blend, Vector2(800, 100))
	for i in moves.size():
		var m := moves[i]
		var ts := float(clips.get(m, {}).get("timeScale", 1.0))
		if absf(ts - 1.0) > 0.001 or m in PACED:
			# office pace (e.g. walk at 1.75x so the stride matches the walking speed)
			var tsn := AnimationNodeTimeScale.new()
			bt.add_node("ts_" + m, tsn, Vector2(350, i * 60))
			bt.connect_node("ts_" + m, 0, "b_" + m)
			bt.connect_node("base", i, "ts_" + m)
			_time_scales["ts_" + m] = ts
		else:
			bt.connect_node("base", i, "b_" + m)
		bt.connect_node("gest", i, "g_" + m)
	bt.connect_node("layer", 0, "base")
	bt.connect_node("layer", 1, "gest")
	bt.connect_node("output", 0, "layer")
	anim_tree = AnimationTree.new()
	anim_tree.name = "AnimationTree"
	model.add_child(anim_tree)
	anim_tree.anim_player = anim_tree.get_path_to(anim_player)
	anim_tree.tree_root = bt
	anim_tree.active = true
	anim_tree.set("parameters/layer/blend_amount", 0.0)
	for k: String in _time_scales:
		anim_tree.set("parameters/%s/scale" % k, _time_scales[k])
	# packs without office info get a walking speed from the clip's stride, so feet do not slide
	if not info.has("office"):
		walk_speed = _stride_speed()


## The props the bake lists (face.json looks.props: {node: [moves]}, the classmates' pencil, book, brush, watering can
## and mug): each shows only while one of its moves plays, as the base move or as a gesture (_show_props).
func _setup_props() -> void:
	var looks: Variant = info.get("looks")
	var props: Variant = (looks as Dictionary).get("props") if looks is Dictionary else null
	if not (props is Dictionary) or model == null:
		return
	for k: Variant in props:
		var n := model.find_child(String(k), true, false) as Node3D
		var mv: Variant = (props as Dictionary)[k]
		if n != null and mv is Array:
			_props[n] = PackedStringArray(mv)
	_show_props()


## A gesture shows its own props only (a pencil leaves the hand that claps); the base move's props show once its
## cross-fade is done (_props_in: in the cross-fade the hand is on its way, and a prop there would go through the desk),
## and the last move's go at once.
func _show_props() -> void:
	for n: Variant in _props:
		if is_instance_valid(n):
			var mv: PackedStringArray = _props[n]
			(n as Node3D).visible = mv.has(_gest_move) if not _gest_move.is_empty() else (mv.has(move) and _props_in <= 0.0)


## The base move's props come once its cross-fade is done (_show_props).
func _tick_props(delta: float) -> void:
	if _props_in > 0.0:
		_props_in -= delta
		if _props_in <= 0.0:
			_show_props()


func _ease_curve() -> Curve:
	var c := Curve.new()
	c.add_point(Vector2(0, 0), 0, 0)
	c.add_point(Vector2(1, 1), 0, 0)
	c.set_point_right_tangent(0, 0.0)
	c.set_point_left_tangent(1, 0.0)
	return c


func _stride_speed() -> float:
	# Estimate how far a foot travels per walk cycle from the hip swing in the clip (legs swing about the hips).
	if skeleton == null or not moves.has("walk"):
		return 1.0
	var hip := skeleton.find_bone("hipL")
	var knee := skeleton.find_bone("kneeL")
	if hip < 0 or knee < 0:
		return 1.0
	var leg := skeleton.get_bone_rest(knee).origin.length() * 2.0 * model.scale.y
	var a := anim_player.get_animation(&"walk")
	var swing := 0.5   # radians either way, from the clip's hip track (bot-rig walk: 0.5 * sin)
	var cycle := (a.length if a else 0.9) / float(info.get("clips", {}).get("walk", {}).get("timeScale", 1.0))
	return clampf((2.0 * 2.0 * leg * sin(swing)) / cycle, 0.4, 2.2)


func _setup_face(json_path: String) -> void:
	face_mesh = model.find_child("face", true, false) as MeshInstance3D
	if face_mesh == null or info.is_empty():
		return
	# bake format: {"face": {atlas, columns, rows, split_v, map: {expr: {open, blink, talk1, talk2}}}}
	var f: Dictionary = info.get("face", info)
	face_info = {
		"atlas": f.get("atlas", "face_atlas.png"), "cols": f.get("columns", f.get("cols", 8)),
		"rows": f.get("rows", 5), "split_v": f.get("split_v", 0.55), "tiles": f.get("map", f.get("tiles", {})),
	}
	var atlas_path := json_path.get_base_dir().path_join(String(face_info.get("atlas", "face_atlas.png")))
	var tex := load(atlas_path) as Texture2D
	if tex == null:
		return
	face_mat = ShaderMaterial.new()
	face_mat.shader = FACE_SHADER
	face_mat.set_shader_parameter("atlas", tex)
	face_mat.set_shader_parameter("grid", Vector2(float(face_info.get("cols", 8)), float(face_info.get("rows", 5))))
	face_mat.set_shader_parameter("split_v", float(face_info.get("split_v", 0.55)))
	face_mesh.material_override = face_mat
	face_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	set_expression(String(f.get("start", "neutral")), true)


## A material with the face shader, as _setup_face makes (without its pictures, which no pipeline depends on).
static func face_material() -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = FACE_SHADER
	return m


func _tile(expr: String, state: String) -> int:
	var tiles: Dictionary = face_info.get("tiles", {})
	var e: Dictionary = tiles.get(expr, tiles.get("neutral", {}))
	return int(e.get(state, e.get("open", 0)))


## A blend of two moves takes only the arms and the body of the second one (UPPER_BONES), while its filter is on.
func upper_only(blend: AnimationNodeBlend2) -> void:
	blend.filter_enabled = true
	if skeleton:
		var sk_path := String(anim_player.get_node(anim_player.root_node).get_path_to(skeleton))
		for b in UPPER_BONES:
			if skeleton.find_bone(b) >= 0:
				blend.set_filter_path(NodePath("%s:%s" % [sk_path, b]), true)


## Switch the base move (cross-faded). A face follows the move unless one is forced with set_expression(hold).
## `fade` (seconds, 0 or more): this switch's cross-fade, not the base layer's own; the next switch without one fades
## in the layer's own time again (a quick stroke that blends in fast and back as ever: PadelView). Left out, as ever.
func play(move_name: String, fade := -1.0) -> void:
	if anim_tree == null or move_name == move:
		return
	if not moves.has(move_name):
		move_name = "idle" if moves.has("idle") else (moves[0] if moves.size() else "")
	move = move_name
	_fade_for(fade)
	anim_tree.set("parameters/base/transition_request", move_name)
	if not _props.is_empty():
		_props_in = fade if fade >= 0.0 else _xfade   # once this switch's own cross-fade is done
		_show_props()
	_talking = move_name == "talk"
	if _face_override_left <= 0.0:
		set_expression(rest_face())


## The base layer's cross-fade for the switch about to be asked: `fade` when it is 0 or more, else the layer's own
## (put back after a switch with a fade of its own). The transition reads its fade through the whole cross-fade, so it
## changes only as a switch is asked.
func _fade_for(fade: float) -> void:
	if fade < 0.0 and _usual_fade < 0.0:
		return   # the layer's own, as ever
	var bt := anim_tree.tree_root as AnimationNodeBlendTree
	var base := bt.get_node(&"base") as AnimationNodeTransition if bt != null and bt.has_node(&"base") else null
	if base == null:
		return
	if fade < 0.0:
		base.xfade_time = _usual_fade
		_usual_fade = -1.0
		return
	if _usual_fade < 0.0:
		_usual_fade = base.xfade_time
	base.xfade_time = fade


## The base layer's own cross-fade in seconds, the one a switch without a fade of its own takes (play), also while a
## switch with its own plays.
func usual_fade() -> float:
	if _usual_fade >= 0.0:
		return _usual_fade
	var bt := anim_tree.tree_root as AnimationNodeBlendTree if anim_tree != null else null
	var base := bt.get_node(&"base") as AnimationNodeTransition if bt != null and bt.has_node(&"base") else null
	return base.xfade_time if base != null else XFADE


## Set the move presence wants (typing at the desk, idle, asleep). Acts play over it and return to it.
func set_base(move_name: String) -> void:
	base_move = move_name
	if act.is_empty() and _path.is_empty():
		play(move_name)


## Play an office act for some seconds: its rig move (if any) plus the root layer, then back to the base move.
## `ago` (seconds, 0 or more) starts it now as if it had begun that long ago, its clip already that far in: an act timed
## to a moment that fell between two frames (a padel stroke meeting the ball: ClubMatch, which steps the tree itself).
## Left out, the act starts with the tree's next step, as ever. `fade`: the act's own cross-fade in (play), else the
## base layer's.
func do_act(a: String, seconds: float, ago := -1.0, fade := -1.0) -> void:
	Bench.trace("act %s %s" % [person_id, a])
	act = a
	_act_t = maxf(ago, 0.0)
	_act_dur = maxf(0.05, seconds)
	_act_fresh = ago >= 0.0
	var mv := _act_move(a)
	if not mv.is_empty() and _path.is_empty():
		if ago >= 0.0 and mv == move and anim_tree != null:
			play(base_move)          # the same clip still plays (a stroke right after the same stroke): it starts again
			anim_tree.advance(0.0)
		play(mv, fade)
		if ago >= 0.0 and anim_tree != null:
			anim_tree.advance(0.0)   # the change of clip now: the act's clip from its start
			if ago > 0.0:
				anim_tree.advance(ago)
				anim_tree.advance(0.0)   # a step's cross-fade weight is its start's: this brings it to `ago`


## Holds back the signs of life by `k` (0..1): the idle bob and squash (a doze's bob and nod too), the breath and the
## head turn (LifeModifier).
## At 1 the body is where its clip has it: a padel stroke's racket meets the ball where the clip meets it (ClubMatch).
func hold_still(k: float) -> void:
	still = clampf(k, 0.0, 1.0)
	if life:
		life.damp = still


## Lets the act playing now run at least `seconds` more (a padel stroke paced slower once started: PadelView).
func act_at_least(seconds: float) -> void:
	if not act.is_empty():
		_act_dur = maxf(_act_dur, _act_t + seconds)


## Ends the act now (a scene cut short), back to the base move.
func stop_act() -> void:
	act = ""
	_act_t = 0.0
	_act_fresh = false
	if _path.is_empty():
		play(base_move)


## The rig move for an act, or "" when this character has no such clip (older casts have no hug or smoke pose;
## the root layer still plays the act).
func _act_move(a: String) -> String:
	var mv := String(ACT_MOVE.get(a, ""))
	return mv if moves.has(mv) else ""


## Say something in a speech bubble over the head (the office's overlay draws it).
func say(text: String, seconds := 2.0) -> void:
	Bench.trace("say %s: %s" % [person_id, text])
	said.emit(text, seconds)


## Knocked flat by a smack: pancake squash for `hold` seconds, then a wobble back.
func smash(amp := 0.7, hold := 0.35) -> void:
	_smash_t = 0.0
	_smash_amp = amp
	_smash_hold = hold


## Knocked back by a smack (the web's knockStep): shoved `dist` m along `dir` (flat, world) and slid back, spun
## round by `spin` radians, a hop, and a dazed bobblehead sway that fades out by `dur` seconds.
func knock(dir: Vector3, dist: float, spin: float, hop: float, dur: float) -> void:
	_knock = {"t": 0.0, "dir": Vector3(dir.x, 0.0, dir.z).normalized(), "dist": dist, "spin": spin, "hop": hop,
		"dur": maxf(dur, 0.8)}


## Still squashed by a smack (the daze ring sits lower meanwhile).
func smashed() -> bool:
	return _smash_t >= 0.0


## Plays a clip faster or slower than its office pace (only the PACED clips): 1 is the office pace.
func pace(move_name: String, k: float) -> void:
	var key := "ts_" + move_name
	if anim_tree and _time_scales.has(key):
		anim_tree.set("parameters/%s/scale" % key, float(_time_scales[key]) * k)


## Where the free hand is (world): a held smacker's grip. Without a hand bone, a point by the shoulder.
func hand_position() -> Vector3:
	if _hand == -2:
		_hand = skeleton.find_bone("hand") if skeleton else -1
	if _hand >= 0:
		return skeleton.global_transform * skeleton.get_bone_global_pose(_hand).origin
	return global_transform * Vector3(0.3, 1.0, 0.2)


## The top of the head above the feet in metres (the web's headTop), over an athlete's hair or a robot's antenna too,
## kept within 1.0-2.5 (the sport worlds' robots are 1.2 m tall; the office's bots 1.39-1.79 m).
func head_top() -> float:
	return clampf(maxf(float(info.get("bodyTop_m", def.get("height_m", 1.78))), worn_top), 1.0, 2.5)


## Fall in from above and bounce (first appearance).
func drop_in(height := 16.0, delay := 0.0) -> void:
	_dropping = true
	_drop_hit = false
	_drop_v = 0.0
	model.position.y = height
	_drop_delay = delay


## True while the character still falls in from above (its first appearance).
func dropping() -> bool:
	return _dropping


## Ends a drop-in: the character stands on the ground now (a match takes them as they come in).
func land() -> void:
	_dropping = false
	_drop_sq = 0.0
	if model != null:
		model.position.y = 0.0


## Play a gesture with the arms on top of the current move (e.g. wave while walking), for some seconds.
func gesture(move_name: String, seconds: float) -> void:
	if anim_tree == null or not moves.has(move_name):
		return
	anim_tree.set("parameters/gest/transition_request", move_name)
	var tw := create_tween()
	tw.tween_property(anim_tree, "parameters/layer/blend_amount", 1.0, XFADE)
	tw.tween_interval(maxf(0.0, seconds - XFADE * 2.0))
	tw.tween_property(anim_tree, "parameters/layer/blend_amount", 0.0, XFADE)
	if not _props.is_empty():   # a prop of the gesture's move shows while it plays
		_gest_move = move_name
		_gest_n += 1
		var n := _gest_n
		_show_props()
		var done := func() -> void:
			if n == _gest_n:
				_gest_move = ""
				_show_props()
		tw.tween_callback(done)


func set_expression(expr: String, instant := false, hold := 0.0) -> void:
	if expr != expression:
		Bench.trace("face %s %s" % [person_id, expr])
	if hold > 0.0:
		_face_override_left = hold
	if face_mat == null or (expr == expression and not instant):
		return
	expression = expr
	var up := _tile(expr, "open")
	var lo := _tile(expr, "open")
	_fade_half("upper", _upper_tile, up, instant)
	_fade_half("lower", _lower_tile, lo, instant)
	_upper_tile = up
	_lower_tile = lo


## A face for the person's state (the web's face layer): worn while idle, and while typing too with `typing`,
## in place of the move's own face. A reaction (set_expression with a hold) still comes first. "" clears it.
## The cast entry this character is, "<pack>:<id>" (its pack's folder and its id; a stand-in is its own).
func cast_ref() -> String:
	return "%s:%s" % [pack_dir.trim_suffix("/").get_file(), String(def.get("id", ""))]


func set_mood(face: String, typing := false) -> void:
	if face == mood and typing == mood_typing:
		return
	mood = face
	mood_typing = typing
	if _face_override_left <= 0.0:
		set_expression(rest_face())


## The face when no reaction holds: the mood (idle, or typing with mood_typing), else the move's own face.
func rest_face() -> String:
	if not mood.is_empty() and (move == "idle" or (mood_typing and move in ["stype", "type"])):
		return mood
	return String(move_face.get(move, "neutral"))


func _fade_half(half: String, from_tile: int, to_tile: int, instant: bool) -> void:
	face_mat.set_shader_parameter(half + "_from", float(from_tile))
	face_mat.set_shader_parameter(half + "_to", float(to_tile))
	if instant:
		face_mat.set_shader_parameter(half + "_mix", 1.0)
		return
	face_mat.set_shader_parameter(half + "_mix", 0.0)
	var tw := create_tween()
	tw.tween_method(func(v: float) -> void: face_mat.set_shader_parameter(half + "_mix", v), 0.0, 1.0, 0.12)


func look_at_point(p: Vector3, weight := 1.0) -> void:
	if life:
		life.look_target = p
		life.look_weight = weight


func walk_to(points: PackedVector3Array) -> void:
	_path = points
	if not _path.is_empty():
		var mv := walk_move if moves.has(walk_move) else "walk"
		play(mv)
		if anim_tree and _time_scales.has("ts_" + mv):
			# a hurried walk steps faster too, so the feet keep up
			anim_tree.set("parameters/ts_%s/scale" % mv, float(_time_scales["ts_" + mv]) * rush)
	else:
		play(base_move)


func is_walking() -> bool:
	return not _path.is_empty()


func _process(delta: float) -> void:
	_t += delta
	_tick_props(delta)
	_walk(delta)
	_root_layer(delta)
	_face(delta)


func _root_layer(delta: float) -> void:
	# Port of the web game's animBot root offsets. Model space: the character faces +Z, so lean is a rotation
	# about X (positive leans forward), spin about Y.
	if model == null:
		return
	var bob := 0.0
	var hop := 0.0
	var lean := 0.0
	var spin := 0.0
	var sq := 1.0
	var shake := 0.0
	if not _path.is_empty():
		var ph := _t * 12.0
		bob = absf(sin(ph)) * 0.035
		lean = 0.12
		sq = 1.0 + cos(ph * 2.0) * 0.03
	else:
		bob = sin(_t * 2.1) * 0.012 * (1.0 - still)
		sq = 1.0 + sin(_t * 2.1) * 0.012 * (1.0 - still)
		if asleep:
			bob = sin(_t * 1.1) * 0.02 * (1.0 - still)
		if settle_turn:
			rotation.y = lerp_angle(rotation.y, face_dir, minf(1.0, delta * 5.0))
	if not act.is_empty():
		if _act_fresh:
			_act_fresh = false   # started in this frame, `ago` in: its clock is this frame's already
		else:
			_act_t += delta
		var k := _act_t / _act_dur
		if k >= 1.0:
			act = ""
			if _path.is_empty():
				play(base_move)
		else:
			match act:
				"cheer":
					hop = absf(sin(k * PI * 2.0)) * 0.45
					sq = 1.0 + sin(k * PI * 4.0) * 0.08
				"jump":   # for joy (a goal): five quick jumps, each a little lower
					hop = absf(sin(k * PI * 5.0)) * 0.45 * (1.0 - 0.5 * k)
					sq = 1.0 + sin(k * PI * 10.0) * 0.08
				"dance":
					hop = absf(sin(k * PI * 6.0)) * 0.35
					spin = _ease(k) * PI * 4.0
					lean = sin(_act_t * 9.0) * 0.2
				"wave":
					hop = sin(clampf(k * 3.0, 0.0, 1.0) * PI) * 0.15
				"grump":
					shake = sin(_act_t * 40.0) * 0.025
					sq = 0.94
				"five":
					hop = sin(clampf((k - 0.3) * 2.5, 0.0, 1.0) * PI) * 0.3
					lean = -0.1
				"pong":
					lean = 0.12 + 0.08 * sin(k * PI)
				"hug":
					var u := sin(clampf(k * 1.25, 0.0, 1.0) * PI * 0.5 + ((k - 0.8) * 7.8 if k > 0.8 else 0.0))
					lean = 0.16 * u
					shake = sin(_act_t * 5.0) * 0.03 * u
					sq = 1.0 - 0.05 * u
				"smoke":
					lean = -0.04 * clampf(sin(k * PI) * 1.6, 0.0, 1.0)
	# drop-in: gravity 38, bounce, squash on landing
	var y := bob + hop
	if _dropping:
		if _drop_delay <= 0.0:
			_drop_v -= 38.0 * delta
			model.position.y += _drop_v * delta
			if model.position.y <= 0.0:
				model.position.y = 0.0
				if _drop_v < -6.0:
					landed.emit(not _drop_hit)
					if not _drop_hit:
						_drop_hit = true
						Sfx.play("drop", randf_range(0.85, 1.15))   # the web: 220-300 Hz, once
					_drop_v *= -0.32
					_drop_sq = 0.3
				else:
					_dropping = false
		else:
			_drop_delay -= delta
		y = model.position.y
	if _drop_sq > 0.001:
		sq *= 1.0 - _drop_sq
		_drop_sq *= exp(-delta * 9.0)
	if _smash_t >= 0.0:
		_smash_t += delta
		var hold := _smash_hold
		var u2 := minf(1.0, _smash_t / 0.05)
		var tt := maxf(0.0, _smash_t - hold)
		sq *= maxf(0.25, 1.0 - _smash_amp * (u2 if _smash_t < hold else exp(-tt * 4.2) * cos(tt * 21.0)))
		if tt > 1.4:
			_smash_t = -1.0
	var nod := (0.13 + sin(_t * 1.1) * 0.03) * (1.0 - still) if (asleep and act.is_empty() and _path.is_empty()) else 0.0
	var back := float(info.get("office", {}).get("deskStepBack_m", 0.28)) if (at_desk and move != "stype" and _path.is_empty()) else 0.0
	_step_back = lerpf(_step_back, back, minf(1.0, delta * 6.0))
	# knocked back by a smack: out fast, hold, slide back; one turn (two for heavy smackers); a hop; a dazed sway
	var kp := Vector3.ZERO
	var kr := Vector3.ZERO
	if not _knock.is_empty():
		var kt := float(_knock["t"]) + delta
		_knock["t"] = kt
		var out := _ease(kt / 0.14) if kt < 0.14 else (1.0 if kt < 0.7 else 1.0 - _ease(minf(1.0, (kt - 0.7) / 0.9)))
		kp = (_knock["dir"] as Vector3).rotated(Vector3.UP, -rotation.y) * float(_knock["dist"]) * out
		kr.y = float(_knock["spin"]) * _ease(clampf((kt - 0.12) / 0.75, 0.0, 1.0))
		if kt > 0.3 and kt < 0.75:
			kp.y = sin((kt - 0.3) / 0.45 * PI) * float(_knock["hop"])
		var dur := float(_knock["dur"])
		var w := minf(1.0, kt / 0.4) * (1.0 - kt / dur) if kt < dur else 0.0
		kr.z = sin(kt * 6.5) * 0.24 * w
		kr.x = sin(kt * 4.1 + 1.0) * 0.12 * w
		if kt >= dur:
			_knock = {}
	model.position = Vector3(shake, y, -_step_back) + kp
	_lean_x = lerpf(_lean_x, lean + nod, minf(1.0, delta * 8.0))
	model.rotation = Vector3(_lean_x + kr.x, spin + kr.y, kr.z)
	var side := 1.0 / sqrt(maxf(sq, 0.05))
	model.scale = Vector3(side, sq, side)


func _ease(k: float) -> float:
	return k * k * (3.0 - 2.0 * k)


func _walk(delta: float) -> void:
	if _path.is_empty():
		return
	var target := _path[0]
	var pos := global_position
	var to := Vector3(target.x - pos.x, 0.0, target.z - pos.z)
	var d := to.length()
	var step := walk_speed * rush * delta
	if d <= step:
		global_position = Vector3(target.x, target.y, target.z)
		_path.remove_at(0)
		if _path.is_empty():
			play(_act_move(act) if not act.is_empty() and not _act_move(act).is_empty() else base_move)
			arrived.emit()
		return
	var dir := to / d
	global_position += dir * step
	global_position.y = lerpf(pos.y, target.y, minf(1.0, step / maxf(d, 0.001)))
	# turn smoothly toward the walking direction (model faces +Z)
	var want := atan2(dir.x, dir.z)
	rotation.y = lerp_angle(rotation.y, want, minf(1.0, delta * 10.0))


func _face(delta: float) -> void:
	if face_mat == null:
		return
	if _face_override_left > 0.0:
		_face_override_left -= delta
		if _face_override_left <= 0.0:
			set_expression(rest_face())
	# blinks (closed-eye expressions do not blink; their open tile is already shut)
	_blink_in -= delta
	if _blink_left > 0.0:
		_blink_left -= delta
		if _blink_left <= 0.0:
			face_mat.set_shader_parameter("upper_from", float(_upper_tile))
			face_mat.set_shader_parameter("upper_to", float(_upper_tile))
	elif _blink_in <= 0.0:
		_blink_in = randf_range(2.0, 5.5)
		if randf() < 0.15:
			_blink_in = 0.25   # sometimes a double blink
		_blink_left = 0.13
		var bt := _tile(expression, "blink")
		face_mat.set_shader_parameter("upper_from", float(bt))
		face_mat.set_shader_parameter("upper_to", float(bt))
		face_mat.set_shader_parameter("upper_mix", 1.0)
	# talking mouth
	if _talking:
		_talk_t += delta
		var v := absf(sin(_talk_t * 11.0)) * 0.55 + absf(sin(_talk_t * 4.3)) * 0.25 - 0.35
		var st := "open" if v < 0.05 else ("talk1" if v < 0.3 else "talk2")
		var t := _tile(expression, st)
		face_mat.set_shader_parameter("lower_from", float(t))
		face_mat.set_shader_parameter("lower_to", float(t))
		face_mat.set_shader_parameter("lower_mix", 1.0)
